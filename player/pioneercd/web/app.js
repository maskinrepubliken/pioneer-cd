// The touch screen. It draws the player's state (sent over /api/events whenever
// it changes) and posts what is touched to /api/do. The player decides; the
// page only shows. See ../web.py and ../app.py.

const $ = (sel, el = document) => el.querySelector(sel);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

let state = null;       // the player's state, as last sent
let tab = "now";        // now, cd, radio, library or bluetooth
let drawn = "";         // what the view was last drawn from: drawn again only when that changes
// The library is a stack of pages: the first is the tiles, the others lists fetched from the player.
const library = [{ title: "Bibliotek" }];

const ICONS = {
  play: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M7 4v16l13-8z"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>',
  stop: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M5 5h14v14H5z"/></svg>',
  prev: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M5 4h3v16H5zM20 4v16L9 12z"/></svg>',
  next: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M16 4h3v16h-3zM4 4v16l11-8z"/></svg>',
  star: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 2l2.9 6.6 7.1.7-5.4 4.8 1.6 7L12 17.4 5.800 21.100l1.600-7L2 9.300l7.100-.7z"/></svg>',
  starEmpty: '<svg viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" d="M12 3.500l2.500 5.700 6.200.6-4.700 4.200 1.400 6.100L12 16.900l-5.400 3.200 1.400-6.100L3.300 9.800l6.200-.6z"/></svg>',
  disc: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="1.4"/><circle cx="12" cy="12" r="3.200" fill="none" stroke="currentColor" stroke-width="1.4"/><circle cx="12" cy="12" r=".9" fill="currentColor"/></svg>',
};

function send(action, args = {}) {
  return fetch("/api/do", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, ...args }) });
}

function go(to) {
  if (to === tab) return;
  if (tab === "bluetooth") send("pairing", { on: false });
  tab = to;
  if (tab === "bluetooth") send("pairing");      // visible to phones while this tab is open
  draw();
}
setInterval(() => tab === "bluetooth" && state && !state.asleep && send("pairing"), 30000);

// ---------------------------------------------------------------- the views

function cover(src, cls = "cover") {
  // The picture over a drawn disc, which shows when there is no picture.
  const img = src ? `<img src="${esc(src)}" alt="" onerror="this.remove()">` : "";
  return `<div class="${cls}">${cls === "cover" ? ICONS.disc : ""}${img}</div>`;
}

function thumb(src, name) {
  if (!src) return `<div class="thumb letter">${esc((name || "").slice(0, 1).toUpperCase())}</div>`;
  return `<div class="thumb"><img src="${esc(src)}" alt="" loading="lazy" onerror="this.remove()"></div>`;
}

function message(title, text = "", extra = "", error = false) {
  return `<div class="message${error ? " error" : ""}"><h1>${esc(title)}</h1>${text ? `<p>${esc(text)}</p>` : ""}${extra}</div>`;
}

const SOURCES = { radio: "Radio", library: "Bibliotek", cd: "CD", bluetooth: "Blåtand" };

function viewNow() {
  const p = state.playing, o = state.options;
  if (!p) {
    return { key: "nothing", html: message("Inget spelas", state.cd ? "Välj CD, Radio, Bibliotek eller Blåtand." : "Välj Radio, Bibliotek eller Blåtand, eller lägg i en skiva.") };
  }
  const can = (what) => p.can.includes(what);
  const waiting = p.waiting ? (p.source === "cd" ? "Läser…" : "Laddar…") : "";
  const label = [SOURCES[p.source], p.label, waiting].filter(Boolean).join(" · ");
  const main = p.live ? (p.paused ? ICONS.play : ICONS.stop) : (p.paused ? ICONS.play : ICONS.pause);
  const progress = p.live
    ? `<span class="live">${p.paused ? "STOPPAD" : "DIREKT"}</span><div class="track"></div>`
    : p.duration
      ? `<span id="pos"></span><div class="track"${can("seek") ? " data-seek" : ""}><div class="rail"><div class="fill"></div></div></div><span id="dur"></span>`
      : `<div class="track"></div>`;
  const repeat = { no: "Upprepa", track: "Upprepar låten", list: p.source === "cd" ? "Upprepar skivan" : "Upprepar listan" }[o.repeat];
  const chips = [
    `<button class="chip${p.liked ? " on" : ""}" data-do="like">${p.liked ? ICONS.star : ICONS.starEmpty}Minns</button>`,
    can("shuffle") ? `<button class="chip${o.shuffle ? " on" : ""}" data-do="shuffle">${o.shuffle ? "Blandar" : "Blanda"}</button>` : "",
    can("repeat") ? `<button class="chip${o.repeat !== "no" ? " on" : ""}" data-do="repeat">${repeat}</button>` : "",
    `<button class="chip${o.timer ? " on" : ""}" data-do="timer">${o.timer ? `Sover ${o.timer} min` : "Sovtimer"}</button>`,
    `<button class="chip" data-do="sleep">Släck skärmen</button>`,
  ].join("");
  const html = `<section class="now">
    ${cover(p.cover)}
    <div class="meta">
      <div class="label">${esc(label)}</div>
      <h1>${esc(p.title)}</h1>
      <div class="sub">${esc(p.subtitle)}</div>
      <div class="line">${esc(p.line)}</div>
      <div class="transport">
        <button data-do="step" data-args='{"delta":-1}' aria-label="Föregående">${ICONS.prev}</button>
        <button class="main" data-do="toggle" aria-label="Spela eller pausa">${main}</button>
        <button data-do="step" data-args='{"delta":1}' aria-label="Nästa">${ICONS.next}</button>
      </div>
    </div>
    <div class="progress">${progress}</div>
    <div class="chips">${chips}</div>
  </section>`;
  // Drawn anew when anything but the time changes; the time only moves the bar.
  const key = JSON.stringify([{ ...p, position: 0 }, o]);
  return {
    key, html, update() {
      if (p.live || !p.duration) return;
      $("#pos").textContent = clock(p.position);
      $("#dur").textContent = clock(p.duration);
      $(".fill").style.width = `${Math.min(100, (100 * p.position) / p.duration)}%`;
    },
  };
}

function viewRadio() {
  const r = state.radio;
  const html = `<div class="channels">${r.channels.map((ch, i) => `
    <button class="channel${i === r.channel ? " on" : ""}" data-do="radio" data-args='{"index":${i}}' data-then="now">
      ${thumb(ch.cover, ch.name)}
      <div class="text"><div class="label">${esc(ch.name)}</div><div class="sub">${esc(ch.now)}</div></div>
    </button>`).join("")}</div>`;
  return { key: JSON.stringify(r), html };
}

function viewCd() {
  const d = state.cd;
  if (d.error) return { key: "error", html: message("Skivan gick inte att läsa", "Ta ut den och prova igen.", "", true) };
  if (d.reading) return { key: "reading", html: message("Läser skivan", "Hämtar spårnamnen.") };
  const saving = d.saving;
  const save = saving === "sparad" ? `<button class="button" disabled>Sparad</button>`
    : saving === "fel" ? `<button class="button" data-do="save">Fel: spara igen</button>`
      : saving ? `<button class="button" disabled>Sparar: ${esc(saving)}</button>`
        : `<button class="button" data-do="save">Spara skivan</button>`;
  const by = [d.artist, d.year].filter(Boolean).join(" · ");
  const html = `<div class="page">
    <div class="head">${thumb(d.cover + "?w=120", d.title)}<h2>${esc(d.title)}<span class="sub">${esc(by)}</span></h2>${save}</div>
    <div class="rows">${d.tracks.map((t, i) => `
      <button class="row${i === d.track ? " on" : ""}" data-do="cd" data-args='{"index":${i}}' data-then="now">
        <span class="num">${t.number}</span><span class="text"><div class="label">${esc(t.title)}</div></span><span class="value">${t.time}</span>
      </button>`).join("")}</div>
  </div>`;
  return { key: JSON.stringify(d), html };
}

const TILES = [
  ["playlists", "Spellistor", ""], ["albums", "Album", ""], ["artists", "Artister", ""],
  ["most", "Ofta spelade", "FÖRSLAG"], ["recent", "Nyligen spelade", "FÖRSLAG"], ["added", "Nyinkommet", "FÖRSLAG"],
];

function viewLibrary() {
  if (!state.library) return { key: "unset", html: message("Inte inställd", "Jellyfins API-nyckel saknas.") };
  const page = library[library.length - 1];
  if (library.length === 1) {
    return {
      key: "tiles", html: `<div class="page"><div class="tiles">${TILES.map(([path, name, small]) =>
        `<button class="tile" data-open="${path}" data-title="${esc(name)}"><small>${small}</small>${esc(name)}</button>`).join("")}</div></div>`,
    };
  }
  const head = `<div class="head"><button class="back" data-back aria-label="Tillbaka">‹</button><h2>${esc(page.title)}</h2></div>`;
  if (page.error) {
    return { key: "error" + page.path, html: `<div class="page">${head}${message("Servern svarar inte", "Jellyfin gick inte att nå.", `<button class="button" data-retry>Försök igen</button>`, true)}</div>` };
  }
  if (!page.rows) return { key: "loading" + page.path, html: `<div class="page">${head}${message("Laddar")}</div>` };
  if (!page.rows.length) return { key: "empty" + page.path, html: `<div class="page">${head}${message("Tomt")}</div>` };
  // A long list in order of name gets its letters down the side, to jump by.
  const letters = page.rows.length > 30 && page.sorted
    ? [...new Set(page.rows.map((r) => r.label.slice(0, 1).toUpperCase()))] : [];
  const rows = page.rows.map((r, i) => `
    <button class="row" ${r.open ? `data-open="${esc(r.open)}" data-title="${esc(r.label)}"` : `data-do="play" data-args='${esc(JSON.stringify({ list: page.play, index: i }))}' data-then="now"`} data-letter="${esc(r.label.slice(0, 1).toUpperCase())}">
      ${r.num != null ? `<span class="num">${r.num}</span>` : r.cover ? thumb(r.cover, r.label) : ""}
      <span class="text"><div class="label">${esc(r.label)}</div>${r.sub ? `<div class="sub">${esc(r.sub)}</div>` : ""}</span>
      ${r.value ? `<span class="value">${esc(r.value)}</span>` : ""}${r.open ? `<span class="more">›</span>` : ""}
    </button>`).join("");
  const strip = letters.length ? `<div class="letters">${letters.map((l) => `<span>${esc(l)}</span>`).join("")}</div>` : "";
  return {
    key: "list" + page.path, html: `<div class="page${letters.length ? " lettered" : ""}">${head}<div class="rows">${rows}</div>${strip}</div>`,
    after() { $(".rows").scrollTop = page.scroll || 0; },
  };
}

function viewBluetooth() {
  const b = state.bluetooth;
  const html = !b.available ? message("Blåtand saknas", "", "", true)
    : b.device ? message(`${b.device} är ansluten`, "Spela något på telefonen.")
      : message(`Synlig som ${b.name}`, "Anslut från telefonens Blåtandsinställningar.");
  return { key: JSON.stringify(b), html };
}

const VIEWS = { now: viewNow, radio: viewRadio, cd: viewCd, library: viewLibrary, bluetooth: viewBluetooth };

function draw() {
  if (!state) return;
  document.documentElement.dataset.theme = state.theme || "paper";
  $("#sleep").hidden = !state.asleep;
  if (tab === "cd" && !state.cd) tab = "now";      // the disc was taken out
  const tabs = [["now", "Spelas nu"], ...(state.cd ? [["cd", "CD"]] : []), ["radio", "Radio"], ["library", "Bibliotek"], ["bluetooth", "Blåtand"]];
  const bar = tabs.map(([id, name]) => `<button data-tab="${id}"${id === tab ? ' class="on"' : ""}>${name}${id === "now" && state.playing && !state.playing.paused && tab !== "now" ? '<span class="dot"></span>' : ""}</button>`).join("");
  if ($("#tabs").innerHTML !== bar) $("#tabs").innerHTML = bar;
  const v = state.volume;
  $("#vol-level").textContent = v.level;
  $("#vol-level").classList.toggle("muted", v.muted);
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
  if ($(".rows")) top.scroll = $(".rows").scrollTop;       // where the list was, for coming back
  const page = { path, title, sorted: ["albums", "artists", "playlists"].includes(path) };
  library.push(page);
  load(page);
}

// ---------------------------------------------------------------- touches

document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-tab],[data-do],[data-open],[data-back],[data-retry]");
  if (!el) return;
  if (el.dataset.tab) {
    if (el.dataset.tab === "library" && tab === "library" && library.length > 1) { library.length = 1; drawn = ""; draw(); }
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

// A touch on the bar under the time goes to that place in the track.
document.addEventListener("pointerdown", (e) => {
  const track = e.target.closest("[data-seek]");
  if (track) {
    const box = track.getBoundingClientRect();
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
  if (row) $(".rows").scrollTop = row.offsetTop;
  let bubble = $(".bubble");
  if (!bubble) { bubble = document.createElement("div"); bubble.className = "bubble"; $(".page").append(bubble); }
  bubble.textContent = letter;
}
document.addEventListener("pointerdown", (e) => { if (e.target.closest(".letters")) { e.target.closest(".letters").setPointerCapture(e.pointerId); letterAt(e); } });
document.addEventListener("pointermove", (e) => { if (e.buttons && e.target.closest(".letters")) letterAt(e); });
document.addEventListener("pointerup", () => $(".bubble")?.remove());

// The volume: a touch is one step, held it keeps going. The number in the middle mutes.
function hold(button, delta) {
  let timer = null;
  const stop = () => { clearTimeout(timer); timer = null; };
  const step = (wait) => { send("volume", { delta }); timer = setTimeout(step, wait, 110); };
  button.addEventListener("pointerdown", (e) => { e.preventDefault(); stop(); step(450); });
  for (const name of ["pointerup", "pointerleave", "pointercancel"]) button.addEventListener(name, stop);
}
hold($("#vol-up"), 1);
hold($("#vol-down"), -1);
$("#vol-level").addEventListener("click", () => send("mute"));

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
