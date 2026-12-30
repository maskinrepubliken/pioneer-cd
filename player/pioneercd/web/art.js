// Pioneer Pickup's illustrations, drawn as Pioneer TV's are (its
// extension/launcher/shared/art.js): soft objects lit from the top left, an
// ink line around them, standing on a cast shadow. One for each way in on the
// home page; the same one stands in for a cover that is missing. The
// turntable is Pioneer TV's own, for its music.
//
//   art("radio") → an <svg> as a string, 160×110
const art = (() => {
  const INK = "#2b2419";
  const IVORY = "#e9e2d2";
  const RUST = "#a8533a";
  const OCHRE = "#f5cf5a";
  let n = 0;      // the same drawing can be on the page twice: its gradients get a name of their own each time

  function wrap(defs, body) {
    const u = `a${++n}`;
    return `<svg class="art" viewBox="0 0 160 110" aria-hidden="true">
      <defs>
        <filter id="shadow-${u}" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="3" stdDeviation="2.2" flood-color="${INK}" flood-opacity="0.28"/></filter>
        <radialGradient id="ground-${u}" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="${INK}" stop-opacity="0.22"/><stop offset="1" stop-color="${INK}" stop-opacity="0"/></radialGradient>
        ${defs.replace(/U/g, u)}
      </defs>
      <ellipse cx="80" cy="100" rx="58" ry="7" fill="url(#ground-${u})"/>
      <g filter="url(#shadow-${u})" stroke-linejoin="round" stroke-linecap="round">${body.replace(/U/g, u)}</g>
    </svg>`;
  }
  const grad = (id, from, to, dir = 'x1="0" y1="0" x2="0" y2="1"') =>
    `<linearGradient id="${id}-U" ${dir}><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient>`;

  const ART = {
    // A disc half out of its case, the light breaking on it.
    cd: () => wrap(`
      ${grad("case", "#f3efe6", "#c9c1b0")}
      <linearGradient id="disc-U" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f3efe6"/><stop offset="0.3" stop-color="#bfdde3"/><stop offset="0.5" stop-color="#e9c6d6"/><stop offset="0.7" stop-color="#f1e2a8"/><stop offset="1" stop-color="#b9d3b4"/></linearGradient>`, `
      <g transform="rotate(-7 80 56)">
        <rect x="26" y="20" width="78" height="72" rx="4" fill="url(#case-U)" stroke="${INK}" stroke-width="1.4"/>
        <rect x="26" y="20" width="9" height="72" rx="3" fill="#a79f8f" stroke="${INK}" stroke-width="1.2"/>
        <path d="M42 30h50M42 38h34" stroke="${INK}" stroke-width="1.6" opacity="0.35"/>
        <circle cx="100" cy="58" r="35" fill="url(#disc-U)" stroke="${INK}" stroke-width="1.4"/>
        <path d="M76 38a31 31 0 0 1 40-6" stroke="#fff" stroke-width="3" opacity="0.6" fill="none"/>
        <circle cx="100" cy="58" r="12" fill="#f3efe6" opacity="0.75" stroke="${INK}" stroke-width="0.9"/>
        <circle cx="100" cy="58" r="4.500" fill="#3a332b" stroke="${INK}" stroke-width="0.9"/>
      </g>`),

    // Often played: a heart, worn smooth.
    most: () => wrap(`
      <linearGradient id="heart-U" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d98a70"/><stop offset="0.55" stop-color="${RUST}"/><stop offset="1" stop-color="#7a3a28"/></linearGradient>`, `
      <path d="M80 94C42 68 30 46 44 30c12-12 30-6 36 8 6-14 24-20 36-8 14 16 2 38-36 64z" fill="url(#heart-U)" stroke="${INK}" stroke-width="1.4"/>
      <path d="M49 38c3-7 10-9 16-6" stroke="#fff" stroke-width="3.200" opacity="0.45" fill="none"/>`),

    // Recently played: a clock for the mantelpiece.
    recent: () => wrap(`
      ${grad("wood", "#c79a6a", "#8a5f38")}
      <radialGradient id="face-U" cx="40%" cy="35%" r="75%"><stop offset="0" stop-color="#fbf8f1"/><stop offset="1" stop-color="#d9d0bc"/></radialGradient>`, `
      <rect x="44" y="90" width="12" height="6" rx="2" fill="#5c3c22" stroke="${INK}" stroke-width="1.2"/>
      <rect x="104" y="90" width="12" height="6" rx="2" fill="#5c3c22" stroke="${INK}" stroke-width="1.2"/>
      <path d="M36 92V50a44 44 0 0 1 88 0v42z" fill="url(#wood-U)" stroke="${INK}" stroke-width="1.4"/>
      <path d="M42 50a38 38 0 0 1 30-37" stroke="#fff" stroke-width="1.400" opacity="0.35" fill="none"/>
      <circle cx="80" cy="54" r="29" fill="url(#face-U)" stroke="${INK}" stroke-width="1.4"/>
      <path d="M80 29v5M80 74v5M55 54h5M100 54h5" stroke="${INK}" stroke-width="2"/>
      <path d="M80 54V37" stroke="${INK}" stroke-width="3"/>
      <path d="M80 54l13 8" stroke="${INK}" stroke-width="3.400"/>
      <circle cx="80" cy="54" r="3" fill="${RUST}" stroke="${INK}" stroke-width="1"/>`),

    // Albums: Pioneer TV's turntable.
    albums: () => wrap(`
      ${grad("plinth", "#c79a6a", "#8a5f38")}
      ${grad("plinthfront", "#7a5232", "#5c3c22")}
      <radialGradient id="vinyl-U" cx="40%" cy="35%" r="70%"><stop offset="0" stop-color="#4a423a"/><stop offset="0.6" stop-color="#221d18"/><stop offset="1" stop-color="#14110e"/></radialGradient>
      <radialGradient id="label-U" cx="40%" cy="35%" r="70%"><stop offset="0" stop-color="#cf9482"/><stop offset="1" stop-color="#9a4c36"/></radialGradient>
      ${grad("arm", "#f3efe6", "#a7a094", 'x1="0" y1="0" x2="1" y2="1"')}`, `
      <path d="M22 44 L138 44 L148 82 L12 82 Z" fill="url(#plinth-U)" stroke="${INK}" stroke-width="1.4"/>
      <path d="M12 82 L148 82 L148 92 Q148 94 146 94 L14 94 Q12 94 12 92 Z" fill="url(#plinthfront-U)" stroke="${INK}" stroke-width="1.4"/>
      <path d="M24 46 L136 46" stroke="#ffffff" stroke-width="1" opacity="0.35"/>
      <ellipse cx="70" cy="64" rx="46" ry="15" fill="${INK}" opacity="0.25"/>
      <ellipse cx="70" cy="62" rx="46" ry="15" fill="url(#vinyl-U)" stroke="${INK}" stroke-width="1.2"/>
      <ellipse cx="70" cy="62" rx="36" ry="11.600" fill="none" stroke="#ffffff" stroke-width="0.6" opacity="0.16"/>
      <ellipse cx="70" cy="62" rx="28" ry="9" fill="none" stroke="#ffffff" stroke-width="0.6" opacity="0.12"/>
      <path d="M38 56 Q 58 49 86 51" stroke="#ffffff" stroke-width="1.6" opacity="0.22" fill="none"/>
      <ellipse cx="70" cy="62" rx="13" ry="4.400" fill="url(#label-U)" stroke="${INK}" stroke-width="0.8"/>
      <ellipse cx="70" cy="62" rx="1.6" ry="0.7" fill="${INK}"/>
      <circle cx="128" cy="52" r="6" fill="url(#arm-U)" stroke="${INK}" stroke-width="1.2"/>
      <path d="M128 52 L118 66 L96 68" stroke="${INK}" stroke-width="4.200" fill="none"/>
      <path d="M128 52 L118 66 L96 68" stroke="url(#arm-U)" stroke-width="2.4" fill="none"/>
      <rect x="89" y="65" width="9" height="5" rx="1.2" fill="#8a4630" stroke="${INK}" stroke-width="1"/>
      <circle cx="126" cy="88" r="2.4" fill="${IVORY}" stroke="${INK}" stroke-width="0.9"/>
      <circle cx="136" cy="88" r="2.4" fill="${RUST}" stroke="${INK}" stroke-width="0.9"/>`),

    // Artists: a microphone, leaning.
    artists: () => wrap(`
      <radialGradient id="head-U" cx="35%" cy="30%" r="80%"><stop offset="0" stop-color="#f3efe6"/><stop offset="0.6" stop-color="#b5ad9f"/><stop offset="1" stop-color="#7d766b"/></radialGradient>
      ${grad("grip", "#4a423a", "#221d18", 'x1="0" y1="0" x2="1" y2="0"')}`, `
      <g transform="rotate(24 80 58)">
        <path d="M71 52l4 46h10l4-46z" fill="url(#grip-U)" stroke="${INK}" stroke-width="1.4"/>
        <rect x="77" y="66" width="6" height="11" rx="2" fill="${RUST}" stroke="${INK}" stroke-width="0.9"/>
        <rect x="68" y="46" width="24" height="9" rx="3" fill="${OCHRE}" stroke="${INK}" stroke-width="1.3"/>
        <ellipse cx="80" cy="30" rx="19" ry="21" fill="url(#head-U)" stroke="${INK}" stroke-width="1.4"/>
        <path d="M63 24h34M61.500 31h37M63 38h34M68 17h24" stroke="${INK}" stroke-width="1" opacity="0.4"/>
        <path d="M72 11.500v36M80 9.500v40M88 11.500v36" stroke="${INK}" stroke-width="1" opacity="0.4"/>
        <path d="M68 18c3-5 8-7 13-7" stroke="#fff" stroke-width="2.400" opacity="0.6" fill="none"/>
      </g>`),

    // Playlists: a tape someone has put together.
    playlists: () => wrap(`
      ${grad("shell", "#c9705a", "#8a4630")}
      ${grad("paper", "#fbf8f1", "#ddd4c0")}`, `
      <rect x="22" y="24" width="116" height="70" rx="7" fill="url(#shell-U)" stroke="${INK}" stroke-width="1.4"/>
      <path d="M46 94l8-15h52l8 15z" fill="#6e3625" stroke="${INK}" stroke-width="1.3"/>
      <rect x="31" y="31" width="98" height="42" rx="3" fill="url(#paper-U)" stroke="${INK}" stroke-width="1.2"/>
      <path d="M38 38h60" stroke="${INK}" stroke-width="1.5" opacity="0.4"/>
      <rect x="52" y="45" width="56" height="20" rx="10" fill="#2b2419" stroke="${INK}" stroke-width="1.2"/>
      <circle cx="64" cy="55" r="7" fill="${IVORY}" stroke="${INK}" stroke-width="1"/>
      <circle cx="96" cy="55" r="7" fill="${IVORY}" stroke="${INK}" stroke-width="1"/>
      <path d="M64 51v8M60.500 53l7 4M60.500 57l7-4M96 51v8M92.500 53l7 4M92.500 57l7-4" stroke="${INK}" stroke-width="1"/>
      <rect x="73" y="51" width="14" height="8" fill="#7a5232" stroke="${INK}" stroke-width="0.8"/>
      <circle cx="30" cy="87" r="1.800" fill="${INK}"/><circle cx="130" cy="87" r="1.800" fill="${INK}"/>
      <path d="M26 30c2-3 5-4 9-4h40" stroke="#fff" stroke-width="1.400" opacity="0.4" fill="none"/>`),

    // New in the library: a parcel, just arrived.
    added: () => wrap(`
      ${grad("top", "#e0bb8c", "#c79a6a")}
      ${grad("left", "#b98a5a", "#946a40")}
      ${grad("right", "#8f6238", "#6b4626")}`, `
      <path d="M80 54L32 40v40l48 16z" fill="url(#left-U)" stroke="${INK}" stroke-width="1.4"/>
      <path d="M80 54l48-14v40L80 96z" fill="url(#right-U)" stroke="${INK}" stroke-width="1.4"/>
      <path d="M80 26L32 40l48 14 48-14z" fill="url(#top-U)" stroke="${INK}" stroke-width="1.4"/>
      <path d="M52 34.200l48 14v17l8-2.300v-17L60 31.900z" fill="${IVORY}" stroke="${INK}" stroke-width="1.1"/>
      <path d="M124 6c1.200 8 4 10.800 12 12-8 1.200-10.800 4-12 12-1.200-8-4-10.800-12-12 8-1.200 10.800-4 12-12z" fill="${OCHRE}" stroke="${INK}" stroke-width="1.2"/>
      <path d="M38 14c.6 4 2 5.400 6 6-4 .6-5.400 2-6 6-.6-4-2-5.400-6-6 4-.6 5.400-2 6-6z" fill="${OCHRE}" stroke="${INK}" stroke-width="1"/>`),

    // Blåtand: a phone, playing.
    bluetooth: () => wrap(`
      ${grad("body", "#4a423a", "#221d18", 'x1="0" y1="0" x2="1" y2="1"')}
      ${grad("glass", "#3f6a4c", "#22382a")}`, `
      <g transform="rotate(-9 74 56)">
        <rect x="48" y="12" width="50" height="86" rx="9" fill="url(#body-U)" stroke="${INK}" stroke-width="1.4"/>
        <rect x="53" y="21" width="40" height="64" rx="3" fill="url(#glass-U)" stroke="${INK}" stroke-width="1"/>
        <path d="M65 44l15 12-7.500 6V36l7.500 6-15 12" stroke="${IVORY}" stroke-width="2.600" fill="none"/>
        <circle cx="73" cy="91.500" r="2.600" fill="#7d766b"/>
        <path d="M56 24l10-1" stroke="#fff" stroke-width="1.400" opacity="0.35"/>
      </g>
      <path d="M112 40q9 14 0 28" stroke="${OCHRE}" stroke-width="3.400" fill="none"/>
      <path d="M122 31q15 23 0 46" stroke="${OCHRE}" stroke-width="3.400" fill="none"/>`),

    // Radio: a wooden set, cloth over its speaker, a dial of black glass.
    radio: () => wrap(`
      ${grad("teak", "#b9794f", "#7a4a2e")}
      ${grad("front", "#d6c8b2", "#b3a28b")}
      ${grad("cloth", "#cdbcae", "#a8958a")}
      <radialGradient id="knob-U" cx="35%" cy="30%" r="80%"><stop offset="0" stop-color="#fbf8f1"/><stop offset="1" stop-color="#a59a82"/></radialGradient>`, `
      <path d="M22 94V34a12 12 0 0 1 12-12h92a12 12 0 0 1 12 12v60z" fill="url(#teak-U)" stroke="${INK}" stroke-width="1.4"/>
      <rect x="29" y="29" width="102" height="62" rx="5" fill="url(#front-U)" stroke="${INK}" stroke-width="1.2"/>
      <rect x="34" y="34" width="92" height="27" rx="2" fill="url(#cloth-U)" stroke="${INK}" stroke-width="1"/>
      <path d="M36 40h88M36 46h88M36 52h88M36 58h88" stroke="${INK}" stroke-width="0.6" opacity="0.25" stroke-dasharray="1.500 2.500"/>
      <rect x="34" y="64" width="92" height="17" rx="2" fill="#191717" stroke="${INK}" stroke-width="1"/>
      <path d="M58 68.500h18M80 68.500h22M60 72.500h12M76 72.500h26M58 76.500h44" stroke="#e4d3aa" stroke-width="1.200" stroke-dasharray="5 3"/>
      <path d="M87 65.500v14" stroke="#d9513d" stroke-width="1.600"/>
      <circle cx="45" cy="72.500" r="6" fill="url(#knob-U)" stroke="${INK}" stroke-width="1.1"/>
      <circle cx="115" cy="72.500" r="6" fill="url(#knob-U)" stroke="${INK}" stroke-width="1.1"/>
      <path d="M62 84h36v6.500H62z" fill="${IVORY}" stroke="${INK}" stroke-width="1"/>
      <path d="M69.200 84v6.500M76.400 84v6.500M83.600 84v6.500M90.800 84v6.500" stroke="${INK}" stroke-width="0.9"/>
      <path d="M27 36a8 8 0 0 1 8-9h30" stroke="#fff" stroke-width="1.400" opacity="0.3" fill="none"/>`),
  };

  return (id) => (ART[id] || ART.albums)();
})();
