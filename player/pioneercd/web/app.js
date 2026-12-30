// Pioneer Pickup's touch screen. It draws the player's state (sent over
// /api/events whenever it changes) and posts what is touched to /api/do. The
// player decides; the page only shows. See ../web.py and ../app.py.

const $ = (sel, el = document) => el.querySelector(sel);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

let state = null;       // the player's state, as last sent
let tab = "home";       // home, now, cd, radio, library or bluetooth
let drawn = "";         // what the view was last drawn from: drawn again only when that changes
// The library is a stack of pages: the first is its ways in, the others lists fetched from the player.
const library = [{ title: "Bibliotek" }];

// Line icons, 24×24 with round ends, most of them Pioneer TV's (its extension/content/icons.js).
const PATHS = {
  home: '<path d="M4 11l8-7 8 7"/><path d="M6 10v10h12V10"/><path d="M10 20v-6h4v6"/>',
  power: '<path d="M12 4v8"/><path d="M7.5 7.5a6.5 6.5 0 1 0 9 0"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  play: '<path d="M8 6v12l10-6z"/>',
  pause: '<path d="M9 6v12M15 6v12"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="1.5"/>',
  next: '<path d="M6 6v12l9-6z"/><path d="M18 6v12"/>',
  repeat: '<path d="M17 3l3 3-3 3"/><path d="M4 11V9a3 3 0 0 1 3-3h13"/><path d="M7 21l-3-3 3-3"/><path d="M20 13v2a3 3 0 0 1-3 3H4"/>',
  shuffle: '<path d="M3 7h3.5c2 0 3.2 1 4.3 2.6l2.4 4.8c1.1 1.6 2.3 2.6 4.3 2.6H21"/><path d="M3 17h3.5c1.4 0 2.4-.5 3.2-1.3M14.3 8.3C15.1 7.5 16.1 7 17.5 7H21"/><path d="M18.5 4.5L21 7l-2.5 2.5M18.5 14.5L21 17l-2.5 2.5"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  radio: '<rect x="3" y="9" width="18" height="11" rx="2"/><path d="M7 9l10-5"/><circle cx="15.5" cy="14.5" r="2.5"/><path d="M6.5 13h4M6.5 16h4"/>',
  disc: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="2.2"/><path d="M12 6a6 6 0 0 0-6 6"/>',
  vinyl: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="2.5"/><path d="M12 5.5a6.5 6.5 0 0 1 6.5 6.5"/>',
  playlist: '<path d="M4 6.5h11M4 11h11M4 15.5h6"/><path d="M17 18.5V9.5l3.5-1"/><circle cx="15.2" cy="18.5" r="1.8"/>',
  person: '<circle cx="12" cy="8" r="3.8"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/>',
  back: '<path d="M10 6l-6 6 6 6"/><path d="M4 12h16"/>',
  spark: '<path d="M10.5 3.5c.6 4.4 2.3 6.1 6.7 6.7-4.4.6-6.1 2.3-6.7 6.7-.6-4.4-2.3-6.1-6.7-6.7 4.4-.6 6.1-2.3 6.7-6.7z"/><path d="M18 14.5c.3 1.9 1 2.6 2.9 2.9-1.9.3-2.6 1-2.9 2.9-.3-1.9-1-2.6-2.9-2.9 1.9-.3 2.6-1 2.9-2.9z"/>',
  heart: '<path d="M12 19.5S3.5 14.5 3.5 9a4.3 4.3 0 0 1 8.5-1 4.3 4.3 0 0 1 8.5 1c0 5.5-8.5 10.5-8.5 10.5z"/>',
  prev: '<path d="M18 6v12l-9-6z"/><path d="M6 6v12"/>',
  star: '<path d="M12 3.8l2.5 5.3 5.7.7-4.2 4 1.1 5.7L12 16.7l-5.1 2.8L8 13.8l-4.2-4 5.7-.7z"/>',
  bluetooth: '<path d="M7 7.5l10 9-5 4.5V3l5 4.5-10 9"/>',
};
const icon = (name, filled) => `<svg class="icon" viewBox="0 0 24 24"${filled ? ' style="fill:currentColor"' : ""}>${PATHS[name]}</svg>`;

function send(action, args = {}) {
  return fetch("/api/do", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, ...args }) });
}

function go(to) {
  if (to === tab) return;
  if (tab === "bluetooth") send("pairing", { on: false });
  tab = to;
  if (tab === "bluetooth") send("pairing");      // visible to phones while this page is open
  draw();
}
setInterval(() => tab === "bluetooth" && state && !state.asleep && send("pairing"), 30000);

// ---------------------------------------------------------------- the pieces

// A picture, over what stands in for it when there is none: a drawn disc, or the name's first letter.
function cover(src, name) {
  const under = name == null ? icon("vinyl") : `<span class="initial">${esc(name.slice(0, 1).toUpperCase())}</span>`;
  return `<div class="cover">${under}${src ? `<img src="${esc(src)}" alt="" loading="lazy" onerror="this.remove()">` : ""}</div>`;
}

function message(sentence, hint = "", extra = "", fel = false) {
  return `<div class="message${fel ? " fel" : ""}"><p class="sentence">${esc(sentence)}</p>${hint ? `<p class="hint">${esc(hint)}</p>` : ""}${extra}</div>`;
}

const SOURCES = { radio: "Radio", library: "Bibliotek", cd: "CD", bluetooth: "Blåtand" };

// ---------------------------------------------------------------- the views

function viewHome() {
  const p = state.playing, d = state.cd, b = state.bluetooth;
  let playing = `<div class="card off playing"><p class="nothing">Inget spelas</p></div>`;
  if (p) {
    const word = p.live ? (p.paused ? "Stoppad" : "Direkt") : (p.paused ? "Pausad" : "Spelar");
    playing = `<button class="card on playing" data-tab="now">
      ${cover(p.cover)}
      <span class="label${p.live && !p.paused ? " live" : ""}">${word} · ${esc(SOURCES[p.source])}</span>
      <span class="name">${esc(p.title)}</span>
      <span class="by">${esc(p.subtitle)}</span>
      ${p.duration ? `<span class="bar"><span></span></span>` : ""}
    </button>`;
  }
  const tile = (id, name, symbol, note, off) => off
    ? `<div class="card tile off">${icon(symbol)}<span class="name">${name}</span><span class="label">${esc(note)}</span></div>`
    : `<button class="card tile${p && p.source === id ? " on" : ""}" data-tab="${id}">${icon(symbol)}<span class="name">${name}</span><span class="label">${esc(note)}</span></button>`;
  const html = `<div class="home">${playing}<div class="tiles">
    ${tile("cd", "CD", "disc", d ? (d.title || "Läser skivan") : "Ingen skiva", !d)}
    ${tile("radio", "Radio", "radio", `${state.radio.channels.length} kanaler`)}
    ${tile("library", "Bibliotek", "vinyl", state.library ? "" : "Inte inställd")}
    ${tile("bluetooth", "Blåtand", "bluetooth", b.available ? (b.device || "") : "Saknas", !b.available)}
  </div></div>`;
  return {
    key: JSON.stringify([p && { ...p, position: 0 }, d && d.title, b, state.library]), html,
    update() { if (p && p.duration) $(".playing .bar span").style.width = `${Math.min(100, (100 * p.position) / p.duration)}%`; },
  };
}

function viewNow() {
  const p = state.playing, o = state.options;
  if (!p) return { key: "nothing", html: message("Inget spelas", "Välj en källa på startsidan, eller lägg i en skiva.") };
  const can = (what) => p.can.includes(what);
  const waiting = p.waiting ? (p.source === "cd" ? "läser" : "laddar") : "";
  const state_ = p.live ? (p.paused ? "stoppad" : "direkt") : (p.paused ? "pausad" : "");
  const eyebrow = [SOURCES[p.source], p.label, waiting || state_].filter(Boolean).join(" · ");
  const main = p.paused ? "play" : p.live ? "stop" : "pause";
  const foot = p.live ? `<img class="perf" src="perforering-gles.svg" alt="">`
    : p.duration ? `<div class="seek"${can("seek") ? " data-seek" : ""}><div class="bar"><span></span></div></div><div class="times"><span id="pos"></span><span id="dur"></span></div>` : "";
  const repeat = { no: "Upprepa", track: "Låten", list: p.source === "cd" ? "Skivan" : "Listan" }[o.repeat];
  const html = `<section class="now">
    <div class="panel">
      ${cover(p.cover)}
      <div class="text">
        <div class="eyebrow">${esc(eyebrow)}</div>
        <h1>${esc(p.title)}</h1>
        <div class="by">${esc(p.subtitle)}</div>
        <div class="line">${esc(p.line)}</div>
        ${foot}
      </div>
    </div>
    <div class="transport">
      <button class="round" data-do="step" data-args='{"delta":-1}' aria-label="Föregående">${icon("prev", true)}</button>
      <button class="round main" data-do="toggle" aria-label="Spela eller pausa">${icon(main, main !== "pause")}</button>
      <button class="round" data-do="step" data-args='{"delta":1}' aria-label="Nästa">${icon("next", true)}</button>
      <span class="space"></span>
      <button class="round${p.liked ? " on" : ""}" data-do="like" aria-label="Minns">${icon("star", p.liked)}</button>
      ${can("shuffle") ? `<button class="knapp${o.shuffle ? " on" : ""}" data-do="shuffle">${icon("shuffle")}${o.shuffle ? "Blandar" : "Blanda"}</button>` : ""}
      ${can("repeat") ? `<button class="knapp${o.repeat !== "no" ? " on" : ""}" data-do="repeat">${icon("repeat")}${repeat}</button>` : ""}
      <button class="knapp${o.timer ? " on" : ""}" data-do="timer">${icon("clock")}${o.timer ? `${o.timer} min` : "Sovtimer"}</button>
    </div>
  </section>`;
  // Drawn anew when anything but the time changes; the time only moves the line.
  return {
    key: JSON.stringify([{ ...p, position: 0 }, o]), html, update() {
      if (p.live || !p.duration) return;
      $("#pos").textContent = clock(p.position);
      $("#dur").textContent = clock(p.duration);
      $(".seek .bar span").style.width = `${Math.min(100, (100 * p.position) / p.duration)}%`;
    },
  };
}

function viewRadio() {
  const r = state.radio;
  const html = `<div class="page">
    <div class="head"><div class="titles"><h2>Radio</h2></div></div>
    <div class="scroll"><div class="grid">${r.channels.map((ch, i) => `
      <button class="card channel${i === r.channel ? " on" : ""}" data-do="radio" data-args='{"index":${i}}' data-then="now">
        <span class="label live">${i === r.channel ? "Spelar" : "Direkt"}</span>
        <span class="name">${esc(ch.name)}</span>
        <span class="air">${esc(ch.now)}</span>
      </button>`).join("")}</div></div>
  </div>`;
  return { key: JSON.stringify(r), html };
}

function viewCd() {
  const d = state.cd;
  if (d.error) return { key: "error", html: message("Skivan gick inte att läsa", "Fel: ta ut den och prova igen.", "", true) };
  if (d.reading) return { key: "reading", html: message("Läser skivan", "Hämtar spårnamnen.") };
  const saving = d.saving;
  const save = saving === "sparad" ? `<button class="knapp" disabled>Sparad</button>`
    : saving === "fel" ? `<button class="knapp" data-do="save">Fel: spara igen</button>`
      : saving ? `<button class="knapp" disabled>Sparar: ${esc(saving)}</button>`
        : `<button class="knapp primar" data-do="save">Spara skivan</button>`;
  const html = `<div class="page">
    <div class="head">${cover(d.cover + "?w=120")}
      <div class="titles"><h2>${esc(d.title)}</h2><div class="sub">${esc([d.artist, d.year].filter(Boolean).join(" · "))}</div></div>${save}</div>
    <div class="scroll"><div class="rows">${d.tracks.map((t, i) => `
      <button class="row${i === d.track ? " on" : ""}" data-do="cd" data-args='{"index":${i}}' data-then="now">
        ${i === d.track ? `<span class="hole"></span>` : `<span class="num">${t.number}</span>`}
        <span class="text"><div class="title">${esc(t.title)}</div></span>
        <span class="value">${i === d.track ? "SPELAR · " : ""}${t.time}</span>
      </button>`).join("")}</div></div>
  </div>`;
  return { key: JSON.stringify(d), html };
}

const WAYS = [
  ["playlists", "Spellistor", "playlist", ""], ["albums", "Album", "vinyl", ""], ["artists", "Artister", "person", ""],
  ["most", "Ofta spelade", "heart", "Förslag"], ["recent", "Nyligen spelade", "clock", "Förslag"], ["added", "Nyinkommet", "spark", "Förslag"],
];

function viewLibrary() {
  if (!state.library) return { key: "unset", html: message("Biblioteket är inte inställt", "Jellyfins API-nyckel saknas.") };
  const page = library[library.length - 1];
  if (library.length === 1) {
    return {
      key: "ways", html: `<div class="page"><div class="head"><div class="titles"><h2>Bibliotek</h2></div></div><div class="ways">${WAYS.map(([path, name, symbol, label]) =>
        `<button class="card way" data-open="${path}" data-title="${esc(name)}">${icon(symbol)}<span class="label">${label}</span><span class="name">${esc(name)}</span></button>`).join("")}</div></div>`,
    };
  }
  const head = `<div class="head"><button class="round" data-back aria-label="Tillbaka">${icon("back")}</button><div class="titles"><h2>${esc(page.title)}</h2></div></div>`;
  if (page.error) {
    return { key: "error" + page.path, html: `<div class="page">${head}${message("Servern svarar inte", "Fel: Jellyfin gick inte att nå.", `<button class="knapp" data-retry>Försök igen</button>`, true)}</div>` };
  }
  if (!page.rows) return { key: "loading" + page.path, html: `<div class="page">${head}${message("Laddar")}</div>` };
  if (!page.rows.length) return { key: "empty" + page.path, html: `<div class="page">${head}${message("Här finns inget")}</div>` };
  // A long list in order of name gets its letters down the side, to jump by.
  const letters = page.rows.length > 30 && page.sorted
    ? [...new Set(page.rows.map((r) => r.label.slice(0, 1).toUpperCase()))] : [];
  const rows = page.rows.map((r, i) => `
    <button class="row" ${r.open ? `data-open="${esc(r.open)}" data-title="${esc(r.label)}"` : `data-do="play" data-args='${esc(JSON.stringify({ list: page.play, index: i }))}' data-then="now"`} data-letter="${esc(r.label.slice(0, 1).toUpperCase())}">
      ${r.num != null ? `<span class="num">${r.num}</span>` : r.cover ? cover(r.cover, r.label) : ""}
      <span class="text"><div class="title">${esc(r.label)}</div>${r.sub ? `<div class="by">${esc(r.sub)}</div>` : ""}</span>
      ${r.value ? `<span class="value">${esc(r.value)}</span>` : ""}${r.open ? `<span class="more">${icon("back")}</span>` : ""}
    </button>`).join("");
  const strip = letters.length ? `<div class="letters">${letters.map((l) => `<span>${esc(l)}</span>`).join("")}</div>` : "";
  return {
    key: "list" + page.path, html: `<div class="page${letters.length ? " lettered" : ""}">${head}<div class="scroll"><div class="rows">${rows}</div></div>${strip}</div>`,
    after() { $(".scroll").scrollTop = page.scroll || 0; },
  };
}

function viewBluetooth() {
  const b = state.bluetooth;
  const html = b.device ? message(`${b.device} är ansluten`, "Spela något på telefonen.")
    : message(`Synlig som ${b.name}`, "Anslut från telefonens Blåtandsinställningar.");
  return { key: JSON.stringify(b), html };
}

const VIEWS = { home: viewHome, now: viewNow, radio: viewRadio, cd: viewCd, library: viewLibrary, bluetooth: viewBluetooth };

function draw() {
  if (!state) return;
  document.documentElement.dataset.theme = state.theme || "paper";
  $("#sleep").hidden = !state.asleep;
  if (tab === "cd" && !state.cd) tab = "home";     // the disc was taken out
  $("#home").classList.toggle("on", tab === "home");
  $("#level").textContent = state.volume.level;
  $("#level").classList.toggle("muted", state.volume.muted);
  const view = VIEWS[tab]();
  if (tab + view.key !== drawn) {
    drawn = tab + view.key;
    $("#view").innerHTML = view.html;
    view.after?.();
  }
  view.update?.();
}

// ---------------------------------------------------------------- the library's pages

async function load(page) {
  delete page.error;
  draw();
  try {
    const r = await fetch("/api/library/" + page.path);
    if (!r.ok) throw new Error(r.status);
    Object.assign(page, await r.json());
  } catch (e) {
    page.error = true;
  }
  drawn = "";
  draw();
}

function open(path, title) {
  const top = library[library.length - 1];
  if ($(".scroll")) top.scroll = $(".scroll").scrollTop;       // where the list was, for coming back
  const page = { path, title, sorted: ["albums", "artists", "playlists"].includes(path) };
  library.push(page);
  load(page);
}

// ---------------------------------------------------------------- touches

// The column at the left: home, the volume (a touch is one step, held it keeps
// going; the number mutes) and the screen's light.
$("#rail").innerHTML = `
  <div class="group"><button class="round" id="home" data-tab="home" aria-label="Hem">${icon("home")}</button></div>
  <div class="group">
    <button class="round" id="up" aria-label="Högre">${icon("plus")}</button>
    <button id="level" aria-label="Tyst">–</button>
    <button class="round" id="down" aria-label="Lägre">${icon("minus")}</button>
  </div>
  <div class="group"><button class="round" data-do="sleep" aria-label="Släck skärmen">${icon("power")}</button></div>`;

function hold(button, delta) {
  let timer = null;
  const stop = () => { clearTimeout(timer); timer = null; };
  const step = (wait) => { send("volume", { delta }); timer = setTimeout(step, wait, 110); };
  button.addEventListener("pointerdown", (e) => { e.preventDefault(); stop(); step(450); });
  for (const name of ["pointerup", "pointerleave", "pointercancel"]) button.addEventListener(name, stop);
}
hold($("#up"), 1);
hold($("#down"), -1);
$("#level").addEventListener("click", () => send("mute"));

document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-tab],[data-do],[data-open],[data-back],[data-retry]");
  if (!el) return;
  if (el.dataset.tab) {
    if (el.dataset.tab === "home") library.length = 1;      // home starts the library over
    go(el.dataset.tab);
  } else if (el.dataset.do) {
    send(el.dataset.do, JSON.parse(el.dataset.args || "{}"));
    if (el.dataset.then) go(el.dataset.then);
  } else if (el.dataset.open) {
    open(el.dataset.open, el.dataset.title);
  } else if ("back" in el.dataset) {
    library.pop();
    drawn = "";
    draw();
  } else if ("retry" in el.dataset) {
    load(library[library.length - 1]);
  }
});

// A touch on the line under what plays goes to that place in the track.
document.addEventListener("pointerdown", (e) => {
  const seek = e.target.closest("[data-seek]");
  if (seek) {
    const box = seek.getBoundingClientRect();
    send("seek", { fraction: (e.clientX - box.left) / box.width });
  }
});

// The letters down the side of a long list: a finger on one, or drawn along them, jumps there.
function letterAt(e) {
  const strip = $(".letters");
  const spans = [...strip.children];
  const box = strip.getBoundingClientRect();
  const i = Math.max(0, Math.min(spans.length - 1, Math.floor(((e.clientY - box.top) / box.height) * spans.length)));
  const letter = spans[i].textContent;
  const row = $(`.row[data-letter="${CSS.escape(letter)}"]`);
  if (row) $(".scroll").scrollTop = row.offsetTop;
  let bubble = $(".bubble");
  if (!bubble) { bubble = document.createElement("div"); bubble.className = "bubble"; $(".page").append(bubble); }
  bubble.textContent = letter;
}
document.addEventListener("pointerdown", (e) => { if (e.target.closest(".letters")) { e.target.closest(".letters").setPointerCapture(e.pointerId); letterAt(e); } });
document.addEventListener("pointermove", (e) => { if (e.buttons && e.target.closest(".letters")) letterAt(e); });
document.addEventListener("pointerup", () => $(".bubble")?.remove());

// Asleep, the first touch only lights the screen. Awake, any touch keeps it lit.
$("#sleep").addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); send("touch"); });
let touched = 0;
document.addEventListener("pointerdown", () => {
  if (Date.now() - touched > 5000) { touched = Date.now(); send("touch"); }
}, true);
document.addEventListener("contextmenu", (e) => e.preventDefault());

// ---------------------------------------------------------------- the player's state

const events = new EventSource("/api/events");
events.onmessage = (e) => {
  const next = JSON.parse(e.data);
  const turn = state && next.show !== state.show;   // a disc was put in, or a phone began to play
  state = next;
  if (turn) go("now");
  draw();
};
