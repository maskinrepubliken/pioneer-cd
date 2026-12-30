// Pioneer Pickup's touch screen. It draws the player's state (sent over
// /api/events whenever it changes) and posts what is touched to /api/do. The
// player decides; the page only shows. See ../web.py and ../app.py.

const $ = (sel, el = document) => el.querySelector(sel);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

let state = null;       // the player's state, as last sent
let drawn = "";         // what the view was last drawn from: drawn again only when that changes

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
  gear: '<path d="M18.5 13.1L20.0 14.5L18.1 17.7L16.2 17.1L14.3 18.2L13.9 20.2L10.1 20.2L9.7 18.2L7.8 17.1L5.9 17.7L4.0 14.5L5.5 13.1L5.5 10.9L4.0 9.5L5.9 6.3L7.8 6.9L9.7 5.8L10.1 3.8L13.9 3.8L14.3 5.8L16.2 6.9L18.1 6.3L20.0 9.5L18.5 10.9z"/><circle cx="12" cy="12" r="2.5"/>',
  left: '<path d="M19 12H5"/><path d="M11 6l-6 6 6 6"/>',
  right: '<path d="M5 12h14"/><path d="M13 6l6 6-6 6"/>',
  eject: '<path d="M6 14l6-8 6 8z"/><path d="M6 18.500h12"/>',
  shift: '<path d="M12 4l7 8h-4v7H9v-7H5z"/>',
  erase: '<path d="M8 6h12v12H8l-5-6z"/><path d="M12 10l4 4M16 10l-4 4"/>',
  // Synk: a cloud, and two arrows going round it (they turn while a sync runs).
  sync: '<g class="turn"><path d="M2.98 8.72A9.6 9.6 0 0 1 20.31 7.20M20.31 7.20L17.54 5.60M20.31 7.20L20.31 4.00M21.02 15.28A9.6 9.6 0 0 1 3.69 16.80M3.69 16.80L6.46 18.40M3.69 16.80L3.69 20.00"/></g><path d="M9.300 15a2.300 2.300 0 0 1-.25-4.590 3.100 3.100 0 0 1 6 .55A2.050 2.050 0 0 1 14.900 15z"/>',
  bluetooth: '<path d="M7 7.5l10 9-5 4.5V3l5 4.5-10 9"/>',
};
const icon = (name, filled) => `<svg class="icon" viewBox="0 0 24 24"${filled ? ' style="fill:currentColor"' : ""}>${PATHS[name]}</svg>`;

function send(action, args = {}) {
  return fetch("/api/do", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, ...args }) });
}

// ---------------------------------------------------------------- where we are

// The trail from home to the page that shows: back goes one step, and a step
// is a page (home, now, settings, radio, cd, bluetooth) or one of the
// library's lists ({view: "library", path, title} and, once fetched, its rows).
const trail = [{ view: "home" }];
const here = () => trail[trail.length - 1];
// The way in on the home page that the list showing was reached by (albums, artists, …):
// sent along when something is played, so the home page can mark that way.
const via = () => trail.find((step) => step.view === "library")?.path || "";

function arrive(from) {
  // Visible to phones only while the Blåtand page shows.
  if (from.view === "bluetooth" && here().view !== "bluetooth") send("pairing", { on: false });
  if (here().view === "bluetooth" && from.view !== "bluetooth") send("pairing");
  drawn = "";
  draw();
}
setInterval(() => here().view === "bluetooth" && state && !state.asleep && send("pairing"), 30000);

function keepScroll() {
  if ($(".scroll")) here().scroll = $(".scroll").scrollTop;      // where the list was, for coming back
}

function go(view) {
  const from = here();
  if (from.view === view) return;
  keepScroll();
  const at = trail.findIndex((step) => step.view === view);
  if (view === "home") trail.length = 1;
  else if (at > 0) trail.length = at + 1;        // already on the trail: back to it
  else trail.push({ view });
  if (view === "settings") settingsPart = "wifi";     // the settings open on Wifi: networks are what is wanted in a hurry
  arrive(from);
}

function back() {
  if (trail.length === 1) return;
  const from = trail.pop();
  arrive(from);
}

// ---------------------------------------------------------------- the pieces

// The letter a name is found under in a long list: its first, or # for a number or a sign.
const letterOf = (name) => { const c = name.slice(0, 1).toUpperCase(); return /\p{L}/u.test(c) ? c : "#"; };

// A picture, over what stands in for it when there is none: the drawing of where
// it plays from (art.js, as on the home page), or in a list the name's first letter.
const ART_OF = { cd: "cd", radio: "radio", bluetooth: "bluetooth", library: "albums" };
function cover(src, name, source) {
  const under = name == null ? art(ART_OF[source] || "albums", state.theme === "philips") : `<span class="initial">${esc(name.slice(0, 1).toUpperCase())}</span>`;
  return `<div class="cover">${under}${src ? `<img src="${esc(picture(src))}" data-src="${esc(src)}" alt="" onerror="lost(this)">` : ""}</div>`;
}

// The pictures the player did not have: Spelas nu and the resting screen are
// set without a cover then, not with a stand-in.
const missing = new Set();
function lost(img) {
  const src = img.dataset.src.split("?")[0];
  img.remove();
  if (missing.has(src)) return;
  missing.add(src);
  // Only what plays is set differently without its cover. A row of a list just
  // keeps its letter: drawing the whole list anew for every picture that was not
  // there is what made a long one crawl.
  if (state.playing && state.playing.cover === src) { drawn = restDrawn = ""; draw(); }
}
const hasCover = (p) => !!p.cover && !missing.has(p.cover);

// Pictures come through a door of their own, the port after the page's: a
// browser asks one address for six things at a time, and a list's pictures
// took all six while a touch, or the next list, waited behind them.
// The player's own screen is this page opened on the Pi itself. Opened from another
// device it is a remote: the pointer shows, and the picture is not turned with the screen's.
const KIOSK = ["127.0.0.1", "localhost"].includes(location.hostname);
document.documentElement.classList.toggle("kiosk", KIOSK);
const flipped = () => KIOSK && !!state.flipped;
const PICTURES = `${location.protocol}//${location.hostname}:${Number(location.port || 80) + 1}`;
const picture = (src) => PICTURES + src;

function message(sentence, hint = "", extra = "", fel = false, above = "") {
  return `<div class="message${fel ? " fel" : ""}">${above}<p class="sentence">${esc(sentence)}</p>${hint ? `<p class="hint">${esc(hint)}</p>` : ""}${extra}</div>`;
}

const SOURCES = { radio: "Radio", library: "Bibliotek", cd: "CD", bluetooth: "Blåtand" };
let asked = 0;      // when something was last asked to play, until it does
// What the big button does now: play, pause, or (the radio is live) stop.
const mainIcon = (p) => (p.paused ? "play" : p.live ? "stop" : "pause");

// ---------------------------------------------------------------- the column at the left

// Back (home, when that is where back goes; held, it always goes home; on the
// home page itself it does nothing, and looks it), with
// the settings under it on the home page (marked when there is no internet) and,
// while the server answers, Synk; then what plays: its picture, which
// At the foot what plays: its picture, which opens Spelas nu, and pause or
// play (not on Spelas nu itself, which has both), and under them the power button.
// The first letter (or digit) of a name, for where there is no cover to show.
const initial = (name) => ((name || "").match(/[\p{L}\p{N}]/u) || ["♪"])[0].toUpperCase();

function rail() {
  const p = state.playing;
  const atHome = trail.length === 1;
  const now = here().view === "now";
  // The button stops what plays (pause, or stop for the live radio), or starts what waits.
  const main = p && mainIcon(p);
  return `
    <div class="group">
      <button class="round${atHome ? " off" : ""}" id="back" aria-label="${trail.length <= 2 ? "Hem" : "Tillbaka"}">${icon(trail.length <= 2 ? "home" : "back")}</button>
      ${atHome ? `<button class="round${state.online ? "" : " offline"}" data-go="settings" aria-label="${state.online ? "Inställningar" : "Inställningar: inget internet"}">${icon("gear")}</button>` : ""}
      ${atHome && state.server ? `<button class="round${state.sync.running ? " working" : ""}" data-go="sync" aria-label="${state.sync.running ? "Synk pågår" : "Synk"}">${icon("sync")}</button>` : ""}
    </div>
    <div class="group">
      ${now ? "" : p ? `<button class="round art" data-go="now" aria-label="Spelas nu"><span class="initial">${esc(initial(p.title))}</span>${p.cover ? `<img src="${esc(picture(p.cover))}?w=120" alt="" onerror="this.remove()">` : ""}</button>
             <button class="round${p.paused ? "" : " on"}" data-do="toggle" aria-label="${p.paused ? "Spela" : "Pausa"}">${icon(main, main !== "pause")}</button>`
      : `<span class="round off">${icon("vinyl")}</span><span class="round off">${icon("play", true)}</span>`}
      <button class="round" data-do="sleep" aria-label="Släck skärmen">${icon("power")}</button>
    </div>`;
}

// ---------------------------------------------------------------- the views

// Home: every way in, one touch away: the disc, the library's lists, a phone, the radio.
const WAYS = [
  ["playlists", "Spellistor", "playlist", ""], ["albums", "Album", "vinyl", ""], ["artists", "Artister", "person", ""],
  ["most", "Ofta spelade", "heart", "Förslag"], ["recent", "Nyligen spelade", "clock", "Förslag"], ["added", "Nyinkommet", "spark", "Förslag"],
];

function viewHome() {
  const p = state.playing, d = state.cd, b = state.bluetooth;
  const tile = (attr, name, symbol, note, off, on) => off
    ? `<div class="card tile off">${art(symbol, state.theme === "philips")}<span class="label">${esc(note)}</span><span class="name">${name}</span></div>`
    : `<button class="card tile${on ? " on" : ""}" data-lamp="${on ? "on" : "off"}" data-lamp-id="tile:${symbol}" ${attr}>${art(symbol, state.theme === "philips")}<span class="label">${esc(note)}</span><span class="name">${name}</span></button>`;
  const playing = (id) => p && p.source === id;
  const shown = state.shown;
  const way = (path) => {
    const [, name, , label] = WAYS.find((w) => w[0] === path);
    return shown.library && tile(`data-open="${path}" data-title="${esc(name)}"`, name, path, state.library ? label : state.online ? "Inte inställt" : "Inget internet", !state.library, playing("library") && p.via === path);
  };
  const tiles = [
    // With no disc in, a touch on CD opens the tray at once.
    shown.cd && tile(!d && state.drive === "empty" ? 'data-do="eject"' : 'data-go="cd"', "CD", "cd", d ? (playing("cd") ? "Spelar" : d.title || "Läser skivan")
      : state.drive === "open" ? "Luckan öppen" : state.drive ? "Ingen skiva" : "Ingen läsare", !state.drive, playing("cd")),
    way("most"), way("recent"), way("albums"), way("artists"), way("playlists"), way("added"),
    shown.bluetooth && tile('data-go="bluetooth"', "Blåtand", "bluetooth", b.available ? (b.device || "") : "Saknas", !b.available, playing("bluetooth")),
    shown.radio && tile('data-go="radio"', "Radio", "radio", !state.online ? "Inget internet" : playing("radio") ? state.radio.channels[state.radio.channel].name : "", !state.online, playing("radio")),
  ].filter(Boolean);
  const html = tiles.length ? `<div class="home">${tiles.join("")}</div>`
    : message("Hemskärmen är tom", "Välj vad som ska visas under Inställningar, Konfiguration.");
  return { key: JSON.stringify([p && [p.source, p.via, p.paused, state.radio.channel], d && d.title, state.drive, b, state.library, state.online, shown, state.theme]), html };
}

function viewNow() {
  const p = state.playing, o = state.options;
  if (!p) {
    // Something was just asked for and is on its way: never "Inget spelas" then.
    if (Date.now() - asked < 20000) return { key: "asked", html: message("Laddar") };
    return { key: "nothing", html: message("Inget spelas", "Välj något på startsidan, eller lägg i en skiva.") };
  }
  asked = 0;
  const can = (what) => p.can.includes(what);
  const waiting = p.waiting ? (p.source === "cd" ? "läser" : "laddar") : "";
  const word = p.live ? (p.paused ? "stoppad" : "direkt") : (p.paused ? "pausad" : "");
  const eyebrow = [SOURCES[p.source], p.label, waiting || word].filter(Boolean).join(" · ");
  // What comes after: the next songs, or the radio's next programme.
  const queue = (p.queue || []).length
    ? `<div class="after"><span class="label">Sedan</span>${p.queue.map((q) => `<p><b>${esc(q.title)}</b>${q.by && q.by !== p.subtitle ? `<i>${esc(q.by)}</i>` : ""}</p>`).join("")}</div>`
    : p.next ? `<div class="after"><span class="label">Sedan</span><p><b>${esc(p.next)}</b></p></div>` : "";
  const foot = p.live ? `<img class="perf" src="perforering-gles.svg" alt="">`
    : p.duration ? (can("seek")
        ? `<div class="skip"><button class="round" data-hold="skip" data-every="300" data-args='{"seconds":-10}' aria-label="Tio sekunder bakåt">−10</button>
            <div class="middle"><div class="seek" data-seek><div class="bar"><span></span></div></div><div class="times"><span id="pos"></span><span id="dur"></span></div></div>
            <button class="round" data-hold="skip" data-every="300" data-args='{"seconds":10}' aria-label="Tio sekunder framåt">+10</button></div>`
        : `<div class="seek"><div class="bar"><span></span></div></div><div class="times"><span id="pos"></span><span id="dur"></span></div>`) : "";
  const repeat = { no: "Upprepa", track: "Låten", list: p.source === "cd" ? "Skivan" : "Listan" }[o.repeat];
  const transport = `<div class="transport">
        <button class="round" data-do="step" data-args='{"delta":-1}' aria-label="Föregående">${icon("prev", true)}</button>
        <button class="round main" data-do="toggle" aria-label="Spela eller pausa">${icon(mainIcon(p), mainIcon(p) !== "pause")}</button>
        <button class="round" data-do="step" data-args='{"delta":1}' aria-label="Nästa">${icon("next", true)}</button>
      </div>`;
  // With no cover there is no picture standing in for it: the words are set in the
  // middle, the buttons under them. With little to say (the radio), they sit mid-height.
  const bare = !hasCover(p);
  const html = `<section class="now${bare ? " bare" : ""}${p.live || (!queue && !p.duration) ? " sparse" : ""}" data-theme="${state.theme === "philips" ? "philips" : "ink"}">
    ${bare ? "" : `<div class="left">${cover(p.cover, null, p.source)}${transport}</div>`}
    <div class="text">
      <div class="eyebrow">${esc(eyebrow)}</div>
      <h1>${esc(p.title)}</h1>
      <div class="by">${esc(p.subtitle)}</div>
      <div class="line">${esc(p.line)}</div>
      ${queue}
      <div class="foot">${foot}</div>
    </div>
    ${bare ? transport : ""}
    <div class="modes">
      <button class="knapp${p.liked ? " on" : ""}" data-do="like" data-off>${icon("star", p.liked)}Minns</button>
      ${can("shuffle") ? `<button class="knapp${o.shuffle ? " on" : ""}" data-do="shuffle" data-off>${icon("shuffle")}${o.shuffle ? "Blandar" : "Blanda"}</button>` : ""}
      ${can("repeat") ? `<button class="knapp${o.repeat !== "no" ? " on" : ""}" data-do="repeat" data-off>${icon("repeat")}${repeat}</button>` : ""}
      <button class="knapp${o.timer ? " on" : ""}" data-do="timer" data-off>${icon("clock")}${o.timer ? `${o.timer} min` : "Sovtimer"}</button>
    </div>
  </section>`;
  // Drawn anew when anything but the time changes; the time only moves the line.
  return {
    key: JSON.stringify([{ ...p, position: 0 }, o, state.theme, bare]), html, update() {
      if (p.live || !p.duration || seeking) return;
      $("#pos").textContent = clock(p.position);
      $("#dur").textContent = clock(p.duration);
      $(".seek .bar span").style.width = `${Math.min(100, (100 * p.position) / p.duration)}%`;
    },
  };
}

function viewRadio() {
  const r = state.radio;
  const html = `<div class="page">
    <div class="scroll"><div class="head"><div class="titles"><h2>Radio</h2></div></div>
    <div class="grid">${r.channels.map((ch, i) => `
      <button class="card channel${i === r.channel ? " on" : ""}" data-lamp="${i === r.channel ? "on" : "off"}" data-lamp-id="channel:${i}" data-do="radio" data-args='{"index":${i}}' data-then="now">
        <span class="label live">${i === r.channel ? "Spelar" : "Direkt"}</span>
        <span class="name">${esc(ch.name)}</span>
        <span class="air">${esc(ch.now)}</span>
      </button>`).join("")}</div></div>
  </div>`;
  return { key: JSON.stringify(r), html };
}

function viewCd() {
  const d = state.cd;
  if (!d) {
    const open = `<button class="knapp" data-do="eject">${icon("eject")}Öppna luckan</button>`;
    if (state.drive === "open") return { key: "open", html: message("Luckan är öppen", "Lägg i en skiva och stäng luckan, så börjar den spela.") };
    if (state.drive === "data") return { key: "data", html: message("Skivan har ingen musik", "", open) };
    return { key: "none", html: message("Ingen skiva", "Lägg i en skiva, så börjar den spela.", open) };
  }
  if (d.error) return { key: "error", html: message("Skivan gick inte att läsa", "Fel: ta ut den och prova igen.", `<button class="knapp" data-do="eject">${icon("eject")}Mata ut</button>`, true) };
  if (d.reading) return { key: "reading", html: message("Läser skivan", "Hämtar spårnamnen.") };
  const saving = d.saving;
  const save = saving === "skickad" ? `<button class="knapp" disabled>Sparad och skickad</button>`
    : saving === "sparad" ? `<button class="knapp" disabled>Sparad</button>`
    : saving === "fel" ? `<button class="knapp" data-do="save">Fel: spara igen</button>`
      : saving ? `<button class="knapp" disabled>Sparar: ${esc(saving)}</button>`
        : `<button class="knapp primar" data-do="save">Spara skivan</button>`;
  const html = `<div class="page">
    <div class="head">${cover(d.cover + "?w=120", null, "cd")}
      <div class="titles"><h2>${esc(d.title)}</h2><div class="sub">${esc([d.artist, d.year].filter(Boolean).join(" · "))}</div></div>${save}
      <button class="round" data-do="eject" aria-label="Mata ut skivan">${icon("eject")}</button></div>
    <div class="scroll"><div class="rows">${d.tracks.map((t, i) => `
      <button class="row${i === d.track ? " on" : ""}" data-lamp="${i === d.track ? "on" : "off"}" data-lamp-id="track:${i}" data-do="cd" data-args='{"index":${i}}' data-then="now">
        ${i === d.track ? `<span class="hole"></span>` : `<span class="num">${t.number}</span>`}
        <span class="text"><div class="title">${esc(t.title)}</div></span>
        <span class="value">${i === d.track ? "SPELAR · " : ""}${t.time}</span>
      </button>`).join("")}</div></div>
  </div>`;
  return { key: JSON.stringify(d), html };
}

const ROW = 64;     // a row of a long list, in pixels (style.css: .windowed .row)

// One of the library's lists: fetched from the player when its step is first shown.
function viewLibrary() {
  const page = here();
  const head = `<div class="head"><div class="titles"><h2>${esc(page.title)}</h2></div></div>`;
  if (page.error) {
    return { key: "error" + page.path, html: `<div class="page">${head}${message("Servern svarar inte", "Fel: Jellyfin gick inte att nå.", `<button class="knapp" data-retry>Försök igen</button>`, true)}</div>` };
  }
  if (!page.rows) return { key: "loading" + page.path, html: `<div class="page">${head}${message("Laddar")}</div>` };
  if (!page.rows.length) return { key: "empty" + page.path, html: `<div class="page">${head}${message("Här finns inget")}</div>` };
  // A long list in order of name gets its letters down the side, to jump by.
  const letters = page.rows.length > 30 && page.sorted
    ? [...new Set(page.rows.map((r) => letterOf(r.label)))] : [];
  // A row opens what it names (or plays it, if it is a song). An album, a playlist
  // or all of an artist can also be played straight from here, from the start or shuffled.
  const playable = (r) => r.open && /^(album|playlist|artist)\//.test(r.open);
  const row = (r, i) => `
    <div class="row">
      <button class="main" ${r.open ? `data-open="${esc(r.open)}" data-title="${esc(r.label)}"` : `data-do="play" data-args='${esc(JSON.stringify({ list: page.play, index: i, title: page.title, via: via() }))}' data-then="now"`}>
        ${r.num != null ? `<span class="num">${r.num}</span>` : r.cover ? cover(r.cover, r.label) : ""}
        <span class="text"><div class="title">${esc(r.label)}</div>${r.sub ? `<div class="by">${esc(r.sub)}</div>` : ""}</span>
        ${r.value ? `<span class="value">${esc(r.value)}</span>` : ""}${r.open && !playable(r) ? `<span class="more">${icon("back")}</span>` : ""}
      </button>
      ${playable(r) ? `<button class="round" data-playitem="${esc(r.open)}" data-title="${esc(r.label)}" aria-label="Spela">${icon("play", true)}</button>
        <button class="round" data-playitem="${esc(r.open)}" data-title="${esc(r.label)}" data-shuffle aria-label="Blanda">${icon("shuffle")}</button>` : ""}
    </div>`;
  const strip = letters.length ? `<div class="letters">${letters.map((l) => `<span>${esc(l)}</span>`).join("")}</div>` : "";
  return {
    key: "list" + page.path, html: `<div class="page${letters.length ? " lettered" : ""}">${head}<div class="scroll"><div class="rows windowed"></div></div>${strip}</div>`,
    // A list can be two thousand rows, each with a picture. All of them on the
    // page froze it, and asking for all their pictures held up everything else
    // the page asked the player for. So only the rows in sight are on the page,
    // and a few on either side: the list is as tall as all of them, and what
    // is on it changes as it is scrolled: a row that leaves is taken off, one
    // that comes is made, the others stay as they are. Every row is ROW pixels high.
    after() {
      const rows = $(".rows"), scroll = $(".scroll");
      rows.style.height = `${page.rows.length * ROW}px`;
      const shown = new Map();      // the rows on the page, by their place in the list
      let waiting = false;
      const show = () => {
        waiting = false;
        if (!rows.isConnected) return;
        const first = Math.max(0, Math.floor(scroll.scrollTop / ROW) - 8);
        const last = Math.min(page.rows.length, first + Math.ceil(scroll.clientHeight / ROW) + 16);
        for (const [i, el] of shown) if (i < first || i >= last) { el.remove(); shown.delete(i); }
        let html = "";
        const made = [];
        for (let i = first; i < last; i++) if (!shown.has(i)) { html += row(page.rows[i], i); made.push(i); }
        if (!made.length) return;
        const holder = document.createElement("div");
        holder.innerHTML = html;
        made.forEach((i, k) => { const el = holder.children[0]; el.style.top = `${i * ROW}px`; rows.append(el); shown.set(i, el); });
      };
      // Once a frame at most, however fast the list is flung.
      scroll.addEventListener("scroll", () => { if (!waiting) { waiting = true; requestAnimationFrame(show); } }, { passive: true });
      scroll.scrollTop = page.scroll || 0;      // back where the list was left
      show();
    },
  };
}

function viewBluetooth() {
  const b = state.bluetooth;
  const sign = `<div class="sign">${art("bluetooth", true)}</div>`;
  const html = b.device ? message(`${b.device} är ansluten`, "Spela något på telefonen.", "", false, sign)
    : message(`Synlig som ${b.name}`, "Anslut från telefonens Blåtandsinställningar.", "", false, sign);
  return { key: JSON.stringify(b), html };
}

// Inställningar, in three parts (the third, System, is below). Wifi, first: the networks in reach, and joining
// one (its password typed on the page's keys, below). Konfiguration: the volume
// out to the amplifier, the screen's light, when it goes dark, which way up
// the picture is, and which functions are on. A touch on − or + is one
// step; held, it keeps going.
let settingsPart = "wifi";
const wifi = { networks: null, error: false, joining: "", failed: "" };

async function loadWifi(rescan) {
  try {
    const r = await fetch("/api/wifi" + (rescan ? "?rescan" : ""));
    if (!r.ok) throw new Error(r.status);
    wifi.networks = (await r.json()).networks;
    wifi.error = false;
  } catch (e) {
    wifi.error = true;
  }
  wifi.searching = false;
  draw();
}

// While the list shows it is searched anew now and then: a phone's hotspot turned on shows up by itself.
setInterval(() => {
  if (state && !state.asleep && here().view === "settings" && settingsPart === "wifi" && !wifi.searching && !wifi.joining) loadWifi(true);
}, 12000);

function searchWifi() {
  wifi.searching = true;
  draw();
  loadWifi(true);
}

// Opening the Wifi part looks for networks at once and, if none is joined,
// joins a known one in reach: a phone's hotspot is one touch away.
async function autoWifi() {
  wifi.searching = true;
  draw();
  try {
    const r = await fetch("/api/wifi", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ auto: true }) });
    if (r.ok) { wifi.networks = (await r.json()).networks; wifi.error = false; }
  } catch (e) { /* the network changed under the page: the list tells */ }
  wifi.searching = false;
  draw();
}

async function join(ssid, password, step) {
  wifi.joining = ssid;
  wifi.failed = "";
  if (step) { step.busy = "Ansluter"; step.failed = ""; }
  draw();
  let ok = false;
  try {
    const r = await fetch("/api/wifi", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ssid, password }) });
    ok = r.ok && (await r.json()).ok;
  } catch (e) { /* the network changed under the page: the list tells */ }
  wifi.joining = "";
  if (step) step.busy = "";
  if (ok) {
    if (step && here() === step) back();
  } else {
    wifi.failed = ssid;
    if (step) step.failed = "Fel: gick inte att ansluta. Kontrollera lösenordet.";
  }
  draw();
  loadWifi(false);
}

// How strong: four holes, filled from the left.
const holes = (signal) => `<span class="holes">${[20, 45, 65, 85].map((at) => `<i${signal >= at ? ' class="in"' : ""}></i>`).join("")}</span>`;

function viewWifi() {
  if (wifi.error) return message("Det gick inte att söka", "Fel: nätverken kunde inte läsas.", `<button class="knapp" data-search>Försök igen</button>`, true);
  if (!wifi.networks) return message("Söker nätverk");
  const rows = wifi.networks.map((n) => {
    const word = wifi.joining === n.ssid ? "Ansluter" : n.active ? "Ansluten" : wifi.failed === n.ssid ? "Fel: gick inte att ansluta"
      : n.saved ? "Sparat" : n.secure ? "Lösenord krävs" : "Öppet";
    return `<button class="row${n.active ? " on" : ""}" data-lamp="${n.active ? "on" : "off"}" data-lamp-id="wifi:${esc(n.ssid)}" data-join="${esc(n.ssid)}"${n.secure && !n.saved ? " data-secure" : ""}>
      ${n.active ? `<span class="hole"></span>` : ""}
      <span class="text"><div class="title">${esc(n.ssid)}</div></span>
      <span class="value">${word.toUpperCase()}</span>${holes(n.signal)}
    </button>`;
  }).join("");
  // At the bottom: where the server is and whether it answers, and the player's own addresses.
  const a = state.addresses, ts = a.tailscale;
  const told = [
    a.server && ["Servern", `${a.server} · ${state.server ? "svarar" : state.online ? "svarar inte" : "inget internet"}`],
    ["Spelaren", a.lan || "inget nätverk"],
    ["Tailscale", ts ? `${ts.address} · ${ts.on ? "ansluten" : "inte ansluten"}` : "finns inte"],
  ].filter(Boolean).map(([name, word]) => `<span><b>${name}</b>${esc(word)}</span>`).join("");
  return `<div class="scroll"><div class="rows">${rows || `<div class="row"><span class="text">Inga nätverk hittades</span></div>`}</div>
    <div class="under"><button class="knapp" data-search${wifi.searching ? " disabled" : ""}>${wifi.searching ? "Söker" : "Sök igen"}</button></div></div>
    <div class="addresses">${told}</div>`;
}

function viewConfig() {
  const v = state.volume, after = state.sleep_seconds;
  const stepper = (action, down, up, value) => `
    <button class="round" data-hold="${action}" data-args='${JSON.stringify(down)}' aria-label="Mindre">${icon("minus")}</button>
    <span class="value">${value}</span>
    <button class="round" data-hold="${action}" data-args='${JSON.stringify(up)}' aria-label="Mer">${icon("plus")}</button>`;
  const names = { cd: "CD", radio: "Radio", bluetooth: "Blåtand", library: "Bibliotek" };
  return `<div class="scroll"><div class="settings">
    <div class="card setting">
      <div class="what"><span class="name">Volym ut</span><span class="label">Högst ${v.cap}</span></div>
      <button class="knapp${v.muted ? " on" : ""}" data-do="mute">${v.muted ? "Tyst" : "Tysta"}</button>
      ${stepper("volume", { delta: -1 }, { delta: 1 }, `<span${v.muted ? ' class="muted"' : ""}>${v.level}</span>`)}
    </div>
    <div class="card setting">
      <div class="what"><span class="name">Mono-ljud</span><span class="label">${state.mono ? "Vänster och höger blandas" : "Stereo"}</span></div>
      <button class="knapp${state.mono ? " on" : ""}" data-do="mono"><i class="hole${state.mono ? " in" : ""}"></i>Mono</button>
    </div>
    <div class="card setting">
      <div class="what"><span class="name">Skärmens ljus</span><span class="label">Procent</span></div>
      ${stepper("brightness", { delta: -10 }, { delta: 10 }, state.brightness)}
    </div>
    <div class="card setting">
      <div class="what"><span class="name">Släcks efter</span><span class="label">${!after ? "Släcks inte själv" : after < 60 ? "Sekunder utan tryck" : "Minuter utan tryck"}</span></div>
      ${stepper("sleep_after", { delta: -1 }, { delta: 1 }, !after ? "–" : after < 60 ? after : after / 60)}
    </div>
    <div class="card setting">
      <div class="what"><span class="name">Skärmens håll</span><span class="label">${state.flipped ? "Vänd" : "Rak"}</span></div>
      <button class="knapp" data-do="flip">Vänd</button>
    </div>
    <div class="card setting">
      <div class="what"><span class="name">Utseende</span><span class="label">${{ paper: "Papper", ink: "Bläck", philips: "Philips" }[state.theme]}</span></div>
      <button class="knapp" data-do="theme">Byt</button>
    </div>
    <div class="card setting">
      <div class="what"><span class="name">Blåtandsnamn</span><span class="label">${esc(state.bluetooth.name)}</span></div>
      <button class="knapp" data-name>Ändra</button>
    </div>
    <div class="card setting shown">
      <div class="what"><span class="name">Funktioner</span><span class="label">På eller av</span></div>
      <div class="choices">${Object.entries(names).map(([id, name]) =>
        `<button class="knapp${state.shown[id] ? " on" : ""}" data-do="show" data-args='{"source":"${id}"}'><i class="hole${state.shown[id] ? " in" : ""}"></i>${name}</button>`).join("")}</div>
    </div>
  </div></div>`;
}

// Synk: the library on the player's own disk, and bringing it up to date. A
// sync sends what waits here (plays counted and discs saved with no network)
// and fetches what is new on the server. It is asked first what it would
// fetch, and how much: over a phone's network that matters.
const size = (bytes) => bytes >= 1e9 ? `${(bytes / 1e9).toFixed(1).replace(".", ",")} GB` : `${Math.max(1, Math.round(bytes / 1e6))} MB`;
const when = (t) => t ? new Date(t * 1000).toLocaleString("sv-SE", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "";

function viewSync() {
  const d = state.disk, s = state.sync;
  const head = `<div class="head"><div class="titles"><h2>Synk</h2></div></div>`;
  if (!d.there) {
    return { key: "nodisk", html: `<div class="page">${head}${message("Ingen disk", "Anslut disken som heter PICKUP, så kan biblioteket kopieras dit.")}</div>` };
  }
  const waits = [s.discs ? `${s.discs} ${s.discs === 1 ? "skiva" : "skivor"} att skicka` : "", s.plays ? `${s.plays} spelningar att räkna` : ""].filter(Boolean).join(" · ");
  const c = s.checked;
  let word, button;
  if (s.running) {
    const part = s.bytes_total ? `${size(s.bytes)} av ${size(s.bytes_total)}` : s.total ? `${s.done} av ${s.total}` : s.done ? `${s.done}` : "";
    word = [s.phase, part].filter(Boolean).join(" · ");
    button = `<button class="knapp" data-do="sync" data-args='{"what":"stop"}'>Avbryt</button>`;
  } else if (s.error) {
    word = `Fel: ${s.error}`;
    button = `<button class="knapp" data-do="sync" data-args='{"what":"check"}'>Försök igen</button>`;
  } else if (c && (c.tracks || waits)) {
    word = c.tracks ? `${c.tracks} låtar att hämta · ${size(c.bytes)}` : "Inget nytt att hämta";
    button = `<button class="knapp primar" data-do="sync" data-args='{"what":"start"}'>Synka nu</button>`;
  } else if (c) {
    word = "Allt är hämtat";
    button = `<button class="knapp" data-do="sync" data-args='{"what":"check"}'>Sök igen</button>`;
  } else {
    word = d.synced ? `Senast synkad ${when(d.synced)}` : "Aldrig synkad";
    button = `<button class="knapp primar" data-do="sync" data-args='{"what":"check"}'>Se vad som är nytt</button>`;
  }
  const bar = s.running && s.bytes_total ? `<div class="bar"><span style="width:${Math.min(100, (100 * s.bytes) / s.bytes_total)}%"></span></div>` : "";
  const html = `<div class="page">${head}<div class="scroll"><div class="settings">
    <div class="card setting sync">
      <div class="what"><span class="name">Biblioteket</span><span class="label">${esc(word)}</span>${bar}</div>
      ${state.server ? button : ""}
    </div>
    <div class="card setting">
      <div class="what"><span class="name">På disken</span><span class="label">${d.tracks ? `${d.have} av ${d.tracks} låtar` : "Inget än"} · ${size(d.total - d.free)} av ${size(d.total)} använt</span></div>
    </div>
    <div class="card setting">
      <div class="what"><span class="name">Väntar på att skickas</span><span class="label">${waits || "Inget"}</span></div>
    </div>
  </div></div></div>`;
  return { key: JSON.stringify([d, s, state.server]), html };
}

// System: which version runs, updating it from GitHub, and restarting the
// screen's browser or the whole Pi. The Pi is only restarted on a second touch.
const box = { status: null, checking: false, asked: "", askedAt: 0, sure: 0 };

async function loadBox(check) {
  box.checking = !!check;
  draw();
  try {
    const r = await fetch("/api/system" + (check ? "?check" : ""));
    if (r.ok) box.status = await r.json();
  } catch (e) { /* the player is restarting: asked again in a moment */ }
  box.checking = false;
  draw();
}
setInterval(() => {         // while an update runs, and after it: how it goes
  if (state && here().view === "settings" && settingsPart === "system" && (box.asked === "update" || box.status?.updating)) loadBox(false);
}, 3000);

async function boxDo(action) {
  box.asked = action;
  box.askedAt = Date.now();
  draw();
  try { await fetch("/api/system", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action }) }); } catch (e) { /* restarting */ }
  if (action !== "update") setTimeout(() => { box.asked = ""; draw(); }, 8000);
}

function viewSystem() {
  const st = box.status;
  if (!st) return message("Läser version");
  // Asked for, and not yet told how it went: the update's word is newer than the asking when it is done.
  const updating = st.updating || (box.asked === "update" && !(st.last && st.last.time * 1000 > box.askedAt - 5000));
  if (!updating && box.asked === "update") box.asked = "";
  const last = st.last ? `${st.last.status === "ok" ? "" : "Fel: "}${st.last.message}` : "";
  const word = updating ? "Uppdaterar, spelaren startar om" : box.checking ? "Söker" : st.fetched === false ? "Fel: GitHub gick inte att nå"
    : st.behind ? `${st.behind} nya ändringar finns` : st.fetched ? "Senaste versionen" : last || "Version";
  const sure = Date.now() - box.sure < 4000;
  return `<div class="scroll"><div class="settings">
    <div class="card setting">
      <div class="what"><span class="name">${esc(st.commit)} · ${esc(st.date)}</span><span class="label">${esc(word)}</span></div>
      ${st.behind && !updating ? `<button class="knapp primar" data-box="update">Uppdatera</button>` : `<button class="knapp" data-box="check"${updating || box.checking ? " disabled" : ""}>Sök uppdatering</button>`}
    </div>
    <div class="card setting">
      <div class="what"><span class="name">Internet</span><span class="label">${state.online ? (state.server ? "Anslutet, och servern svarar" : "Anslutet, men servern svarar inte") : "Inget internet"}${state.sync.plays || state.sync.discs ? ` · väntar: ${[state.sync.discs ? `${state.sync.discs} skivor` : "", state.sync.plays ? `${state.sync.plays} spelningar` : ""].filter(Boolean).join(", ")}` : ""}</span></div>
    </div>
    <div class="card setting">
      <div class="what"><span class="name">Skärmen</span><span class="label">${box.asked === "screen" ? "Startar om" : "Webbläsaren som visar sidan"}</span></div>
      <button class="knapp" data-box="screen">Starta om</button>
    </div>
    <div class="card setting">
      <div class="what"><span class="name">Spelaren</span><span class="label">${box.asked === "reboot" ? "Startar om" : sure ? "Tryck igen för att starta om" : "Hela Pi:n"}</span></div>
      <button class="knapp${sure ? " primar" : ""}" data-box="reboot">${sure ? "Säker?" : "Starta om"}</button>
    </div>
  </div></div>`;
}

function viewSettings() {
  if (settingsPart === "wifi" && here().wifi !== true) {      // each time the settings are opened on Wifi
    here().wifi = true;
    loadWifi(false).then(autoWifi);     // what is known at once, then a fresh search, and a known network joined
  }
  const part = (id, name) => `<button class="knapp${settingsPart === id ? " on" : ""}" data-part="${id}">${name}</button>`;
  const html = `<div class="page">
    <div class="head"><div class="titles"><h2>Inställningar</h2></div>${part("wifi", "Wifi")}${part("config", "Konfiguration")}${part("system", "System")}</div>
    ${settingsPart === "wifi" ? viewWifi() : settingsPart === "system" ? viewSystem() : viewConfig()}
  </div>`;
  const key = settingsPart === "wifi" ? [wifi, state.server, state.online, state.addresses] : settingsPart === "system" ? [box, Date.now() - box.sure < 4000, state.online, state.server, state.sync.plays, state.sync.discs] : [state.volume, state.brightness, state.flipped, state.sleep_seconds, state.shown, state.bluetooth.name, state.theme, state.mono];
  return { key: JSON.stringify([settingsPart, key]), html, after() { if ($(".scroll")) $(".scroll").scrollTop = here().scroll || 0; } };
}

// Typing: a line of text on the page's own keys, which are Pioneer TV's
// (its extension/content/keyboard.js): letters and signs, a capital for one
// letter, the caret moved with the arrows, OK when done. A step on the trail,
// {view: "entry", label, text, least, done(text)}, so back leaves it. What is
// typed shows, a password too: it is hard to get right blind.
const LAYERS = {
  letters: [
    ["q", "w", "e", "r", "t", "y", "u", "i", "o", "p", "å"],
    ["a", "s", "d", "f", "g", "h", "j", "k", "l", "ö", "ä"],
    [{ k: "shift", icon: "shift", w: 1.5 }, "z", "x", "c", "v", "b", "n", "m", ",", ".", { k: "erase", icon: "erase", w: 1.5 }],
    [{ k: "layer", label: "?123", w: 2 }, { k: " ", label: "MELLANSLAG", w: 6 }, { k: "left", icon: "left", w: 1 }, { k: "right", icon: "right", w: 1 }, { k: "done", label: "OK", w: 2, accent: true }],
  ],
  signs: [
    ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0", "="],
    ["@", "#", "&", "_", "-", "+", "(", ")", "/", "'", '"'],
    [{ k: "shift", icon: "shift", w: 1.5 }, "!", "?", ":", ";", "*", "%", "$", "€", "~", { k: "erase", icon: "erase", w: 1.5 }],
    [{ k: "layer", label: "ABC", w: 2 }, { k: " ", label: "MELLANSLAG", w: 6 }, { k: "left", icon: "left", w: 1 }, { k: "right", icon: "right", w: 1 }, { k: "done", label: "OK", w: 2, accent: true }],
  ],
};

function type(label, text, least, done) {
  const from = here();
  keepScroll();
  trail.push({ view: "entry", label, text, caret: text.length, least, done });
  arrive(from);
}

function viewEntry() {
  const step = here();
  const layer = step.layer || "letters";
  const ready = step.text.trim().length >= step.least && !step.busy;
  const key = (def) => {
    const d = typeof def === "string" ? { k: def } : def;
    const shown = d.icon ? icon(d.icon) : d.label || (step.shift && /\p{L}/u.test(d.k) ? d.k.toUpperCase() : d.k);
    const cls = ["key", d.accent ? "accent" : "", d.k === "shift" && step.shift ? "on" : "", d.label ? "word" : ""].filter(Boolean).join(" ");
    return `<button class="${cls}" style="flex-grow:${d.w || 1}" data-key="${esc(d.k)}"${d.k === "done" && !ready ? " disabled" : ""}>${d.icon || d.label ? shown : esc(shown)}</button>`;
  };
  const html = `<div class="page entry">
    <div class="keytop">
      <span class="label${step.failed ? " fel" : ""}">${esc(step.busy || step.failed || step.label)}</span>
      <div class="keyfield">${esc(step.text.slice(0, step.caret))}<i></i>${esc(step.text.slice(step.caret))}</div>
    </div>
    <div class="keys">${LAYERS[layer].map((row) => `<div class="keyrow">${row.map(key).join("")}</div>`).join("")}</div>
  </div>`;
  return { key: JSON.stringify([step.label, step.text, step.caret, layer, step.shift, step.busy, step.failed]), html };
}

function press(k) {
  const step = here();
  const put = (text, caret) => { step.text = text; step.caret = caret; step.failed = ""; };
  if (k === "shift") step.shift = !step.shift;
  else if (k === "layer") step.layer = step.layer === "signs" ? "letters" : "signs";
  else if (k === "left") step.caret = Math.max(0, step.caret - 1);
  else if (k === "right") step.caret = Math.min(step.text.length, step.caret + 1);
  else if (k === "erase") { if (step.caret) put(step.text.slice(0, step.caret - 1) + step.text.slice(step.caret), step.caret - 1); }
  else if (k === "done") step.done(step.text.trim(), step);
  else {
    const ch = step.shift ? k.toUpperCase() : k;
    put(step.text.slice(0, step.caret) + ch + step.text.slice(step.caret), step.caret + 1);
    step.shift = false;         // a capital is for one letter
  }
  draw();
}

const VIEWS = { home: viewHome, now: viewNow, radio: viewRadio, cd: viewCd, library: viewLibrary, bluetooth: viewBluetooth, settings: viewSettings, entry: viewEntry, sync: viewSync };

// Resting: nothing was touched for a while, but it plays. On black, the cover,
// and under it the player's name between lines stepped as on a 1930s radio. A
// touch turns the cover over: on its back is what plays, a row a thing. After
// a while it turns back by itself; a touch more, anywhere, and the page is
// back. With no cover there is nothing to turn: what plays is all there is.
const REST_TOLD = 12000;
let restDrawn = "", restTold = 0;
const DECO = [150, 110, 70].map((w, i) => `<i style="width:${w}px;top:${6 + i * 9}px"></i>`).join("");

function told(p) {
  const rows = p.source === "radio"
    ? [["Kanal", p.label], ["Program", p.title !== p.label ? p.title : ""], ["Tid", p.subtitle], ["Sedan", p.next]]
    : [["Titel", p.title], ["Artist", p.subtitle], ["Album", p.line],
       ["Från", [SOURCES[p.source], p.list && p.list !== p.line ? p.list : ""].filter(Boolean).join(" · ")],
       [p.source === "bluetooth" ? "Telefon" : "Spår", p.label], ["Sedan", (p.queue || [])[0]?.title]];
  return rows.filter(([, value]) => value).map(([name, value], i) =>
    `<div class="fact${i ? "" : " first"}"><span>${name}</span><b>${esc(value)}</b></div>`).join("");
}

function drawRest(p) {
  const rest = $("#rest");
  rest.hidden = !state.resting || !p;
  if (rest.hidden) { restDrawn = ""; restTold = 0; rest.className = ""; return; }
  const bare = !hasCover(p);
  const facts = told(p);
  const key = JSON.stringify([bare, p.cover, state.bluetooth.name]);
  if (key !== restDrawn) {
    restDrawn = key;
    rest.innerHTML = `${bare ? `<div class="what"></div>` : `<div class="turn"><div class="faces">${cover(p.cover, null, p.source)}<div class="what"></div></div></div>`}
      <div class="dial"><span class="deco left">${DECO}</span><span class="name">${esc(state.bluetooth.name)}</span><span class="deco right">${DECO}</span></div>`;
  }
  if ($(".what", rest).innerHTML !== facts) $(".what", rest).innerHTML = facts;
  rest.className = bare ? "bare" : Date.now() - restTold < REST_TOLD ? "told" : "";
}
setInterval(() => state && state.resting && draw(), 500);      // the cover turns back by itself

// What is chosen has a lamp behind it in the Philips look (philips.css). It
// comes on and goes out slowly: the page is drawn anew when anything changes,
// so what was lit is remembered, and what has just changed is told to fade.
const lit = new Set();
function lamps() {
  for (const el of document.querySelectorAll("[data-lamp]")) {
    const id = el.dataset.lampId, on = el.dataset.lamp === "on";
    if (on && !lit.has(id)) el.classList.add("in");
    if (!on && lit.has(id)) el.classList.add("out");
    on ? lit.add(id) : lit.delete(id);
  }
}

let railDrawn = "";
function draw() {
  if (!state) return;
  document.documentElement.dataset.theme = state.theme || "paper";
  document.body.classList.toggle("flipped", flipped());
  // The lamp behind the dial (philips.css): lit while Spelas nu shows something that sounds.
  document.body.classList.toggle("lit", here().view === "now" && !!state.playing && !state.playing.paused);
  $("#sleep").hidden = !state.asleep;
  const p = state.playing;
  drawRest(p);
  const railKey = JSON.stringify([trail.length, here().view, p && [p.cover, p.paused, p.live, initial(p.title)], state.online, state.server, state.sync.running]);
  if (railKey !== railDrawn) {
    railDrawn = railKey;
    $("#rail").innerHTML = rail();
  }
  const view = VIEWS[here().view]();
  if (here().view + view.key !== drawn) {
    drawn = here().view + view.key;
    $("#view").innerHTML = view.html;
    view.after?.();
    lamps();
  }
  view.update?.();
}

// ---------------------------------------------------------------- the library's lists

// A list shown once is kept by the page too, and shown at once the next time;
// the player is asked again behind it, for the time after that.
const keptLists = new Map();

async function load(page) {
  delete page.error;
  const kept = keptLists.get(page.path);
  if (kept) Object.assign(page, kept);
  draw();
  try {
    const r = await fetch("/api/library/" + page.path);
    if (!r.ok) throw new Error(r.status);
    const fresh = await r.json();
    keptLists.set(page.path, fresh);
    if (kept) return;               // what shows stays as it is, under the finger
    Object.assign(page, fresh);
  } catch (e) {
    if (kept) return;
    page.error = true;
  }
  drawn = "";
  draw();
}

function open(path, title) {
  const from = here();
  keepScroll();
  const page = { view: "library", path, title, sorted: ["albums", "artists", "playlists"].includes(path) };
  trail.push(page);
  arrive(from);
  load(page);
}

// ---------------------------------------------------------------- touches

// Back: a touch goes one step back, held it goes home.
let held = null, wentHome = false;
document.addEventListener("pointerdown", (e) => {
  if (!e.target.closest("#back")) return;
  wentHome = false;
  held = setTimeout(() => { wentHome = true; go("home"); }, 600);
});
for (const name of ["pointerup", "pointercancel"]) document.addEventListener(name, () => clearTimeout(held));

document.addEventListener("click", (e) => {
  const el = e.target.closest("#back,[data-go],[data-do],[data-open],[data-retry],[data-part],[data-join],[data-search],[data-key],[data-name],[data-playitem],[data-box]");
  if (!el || el.disabled) return;
  if (el.dataset.key != null) return press(el.dataset.key);
  if (el.dataset.part) { settingsPart = el.dataset.part; here().scroll = 0; here().wifi = false; if (settingsPart === "system") loadBox(false); return draw(); }
  if (el.dataset.box) {
    const what = el.dataset.box;
    if (what === "check") return loadBox(true);
    if (what === "reboot" && Date.now() - box.sure > 4000) { box.sure = Date.now(); setTimeout(draw, 4100); return draw(); }
    return boxDo(what);
  }
  if ("search" in el.dataset) return searchWifi();
  if (el.dataset.playitem) {
    fetch("/api/play", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ path: el.dataset.playitem, shuffle: "shuffle" in el.dataset, title: el.dataset.title, via: via() }) });
    asked = Date.now();
    setTimeout(draw, 20100);
    return go("now");
  }
  if ("name" in el.dataset) return type("Blåtandsnamn: så heter spelaren för telefoner", state.bluetooth.name, 1, (text) => { send("bluetooth_name", { name: text }); back(); });
  if (el.dataset.join != null) {
    const ssid = el.dataset.join;
    if (wifi.joining || turnedOff) return;       // held: it was left already
    if ("secure" in el.dataset) { wifi.failed = ""; return type(`Lösenord till ${ssid}`, "", 8, (text, step) => join(ssid, text, step)); }
    return join(ssid);      // saved, or open: no password to ask for
  }
  if (el.id === "back") {
    if (!wentHome) back();
  } else if (el.dataset.go) {
    go(el.dataset.go);
  } else if (el.dataset.do) {
    if ("off" in el.dataset && turnedOff) return;       // it was held: turned off already
    send(el.dataset.do, JSON.parse(el.dataset.args || "{}"));
    if (el.dataset.then === "now") { asked = Date.now(); setTimeout(draw, 20100); }
    if (el.dataset.then) go(el.dataset.then);
  } else if (el.dataset.open) {
    open(el.dataset.open, el.dataset.title);
  } else if ("retry" in el.dataset) {
    load(here());
  }
});

// Minns, Blanda, Upprepa and Sovtimer: held, each is turned off, whatever it was at.
let offTimer = null, turnedOff = false;
document.addEventListener("pointerdown", (e) => {
  const el = e.target.closest("[data-off]");
  turnedOff = false;
  if (el) offTimer = setTimeout(() => { turnedOff = true; send(el.dataset.do, { off: true }); }, 600);
  // The Wi-Fi that is joined, held: it is left, to try the player with no network.
  const net = e.target.closest(".row.on[data-join]");
  if (net) offTimer = setTimeout(async () => {
    turnedOff = true;
    try { await fetch("/api/wifi", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ leave: true }) }); } catch { /* the page is told by the list */ }
    loadWifi(false);
  }, 900);
});
for (const name of ["pointerup", "pointercancel"]) document.addEventListener(name, () => clearTimeout(offTimer));

// A stepper's button: a touch is one step, held it keeps going.
let stepping = null;
document.addEventListener("pointerdown", (e) => {
  const el = e.target.closest("[data-hold]");
  if (!el) return;
  e.preventDefault();
  clearTimeout(stepping);
  const every = Number(el.dataset.every) || 110;
  const step = (wait) => { send(el.dataset.hold, JSON.parse(el.dataset.args)); stepping = setTimeout(step, wait, every); };
  step(450);
});
for (const name of ["pointerup", "pointercancel", "pointerleave"]) document.addEventListener(name, () => clearTimeout(stepping), true);

// The line under what plays: a touch goes to that place in the track, and a
// finger drawn along it moves the line with it and goes there when it lifts.
let seeking = null;
const seekAt = (e) => {
  const box = seeking.getBoundingClientRect();
  // With the picture turned upside down (Skärmens håll) the line starts at its right end.
  const along = (e.clientX - box.left) / box.width;
  const fraction = Math.max(0, Math.min(1, flipped() ? 1 - along : along));
  $(".bar span", seeking).style.width = `${100 * fraction}%`;
  if (state.playing) $("#pos").textContent = clock(fraction * state.playing.duration);
  return fraction;
};
document.addEventListener("pointerdown", (e) => {
  seeking = e.target.closest("[data-seek]");
  if (seeking) { seeking.setPointerCapture(e.pointerId); seekAt(e); }
});
document.addEventListener("pointermove", (e) => { if (seeking) seekAt(e); });
document.addEventListener("pointerup", (e) => {
  if (!seeking) return;
  send("seek", { fraction: seekAt(e) });
  seeking = null;
});
document.addEventListener("pointercancel", () => { seeking = null; });

// The letters down the side of a long list: a finger on one, or drawn along them, jumps there.
function letterAt(e) {
  const spans = [...$(".letters").children];
  // The strip as it lies on the glass: turned upside down, its first letter is at the bottom.
  const first = spans[0].getBoundingClientRect(), last = spans[spans.length - 1].getBoundingClientRect();
  const top = Math.min(first.top, last.top), bottom = Math.max(first.bottom, last.bottom);
  const down = (e.clientY - top) / (bottom - top);
  const i = Math.max(0, Math.min(spans.length - 1, Math.floor((flipped() ? 1 - down : down) * spans.length)));
  const letter = spans[i].textContent;
  const at = here().rows.findIndex((r) => letterOf(r.label) === letter);
  if (at >= 0) $(".scroll").scrollTop = at * ROW;
  let bubble = $(".bubble");
  if (!bubble) { bubble = document.createElement("div"); bubble.className = "bubble"; $(".page").append(bubble); }
  bubble.textContent = letter;
}
document.addEventListener("pointerdown", (e) => { if (e.target.closest(".letters")) { e.target.closest(".letters").setPointerCapture(e.pointerId); letterAt(e); } });
document.addEventListener("pointermove", (e) => { if (e.buttons && e.target.closest(".letters")) letterAt(e); });
document.addEventListener("pointerup", () => $(".bubble")?.remove());

// Asleep or resting, the first touch only lights the screen. Awake, any touch keeps it lit.
// The touch that lights the screen, or answers the resting one, does nothing
// more: the page under it comes back while the finger is still down, and
// would get the tap when it lifts. Until a moment after it has lifted, clicks
// and the starts of touches are swallowed.
let swallow = 0;
const over = (e) => { e.preventDefault(); e.stopPropagation(); swallow = Infinity; };
$("#sleep").addEventListener("pointerdown", (e) => { over(e); send("touch"); });
$("#rest").addEventListener("pointerdown", (e) => {
  over(e);
  // The second touch, or the first when there is no cover to turn over: back to the page.
  if (Date.now() - restTold < REST_TOLD || $("#rest").className === "bare") return send("touch");
  restTold = Date.now();
  draw();
});
for (const name of ["pointerup", "pointercancel"]) window.addEventListener(name, () => { if (swallow === Infinity) swallow = Date.now() + 500; }, true);
for (const name of ["click", "pointerdown"]) window.addEventListener(name, (e) => {
  if (Date.now() < swallow && !e.target.closest("#sleep,#rest")) { e.preventDefault(); e.stopImmediatePropagation(); }
}, true);
let touched = 0;
document.addEventListener("pointerdown", (e) => {
  // Not on the dark or the resting screen: there a touch is the screen's own to answer, and
  // this one, sent first, woke the page before the resting screen could tell what plays.
  if (e.target.closest("#sleep,#rest")) return;
  if (Date.now() - touched > 5000) { touched = Date.now(); send("touch"); }
}, true);
document.addEventListener("contextmenu", (e) => e.preventDefault());

// ---------------------------------------------------------------- the player's state

const events = new EventSource("/api/events");
events.onmessage = (e) => {
  const next = JSON.parse(e.data);
  const turn = state && next.show !== state.show;   // a disc was put in, or a phone began to play
  state = next;
  if (!state.drive && trail.some((step) => step.view === "cd")) {     // the drive was unplugged
    const from = here();
    trail.length = trail.findIndex((step) => step.view === "cd");
    arrive(from);
  }
  if (turn) go("now");
  draw();
};
