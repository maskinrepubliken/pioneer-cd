// Pioneer Pickup's illustrations, drawn as Pioneer TV's are (its
// extension/launcher/shared/art.js): soft objects lit from the top left, an
// ink line around them, standing on a cast shadow. One for each way in on the
// home page; the same one stands in for a cover that is missing. The
// turntable is Pioneer TV's own, for its music.
//
//   art("radio") → an <svg> as a string, 160×110
//   art("radio", true) → its silhouette, where there is one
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

  // The same ways in as silhouettes, for the Philips look: one colour, the
  // page's own (currentColor), cut out of it what is drawn in the ground's.
  // Each is the inside of a mask: white shows, black is cut away.
  const PLAIN = {
    // Artists: a trio: a double bass, a singer at the microphone, a guitar.
    artists: '<circle cx="32" cy="29" r="7"/><path d="M22 40q10-5 20 0l-3 30h-14z"/><path d="M28 68L26 101M36 68L38 101" fill="none" stroke-width="6"/><path d="M24 44L48 40M40 44l10 22" fill="none" stroke-width="5"/><g transform="translate(-6 0)"><path d="M56 28v34" fill="none" stroke="#000" stroke-width="7"/><ellipse cx="56" cy="64" rx="13" ry="12" fill="#000" stroke="#000"/><ellipse cx="56" cy="84" rx="17" ry="16" fill="#000" stroke="#000"/><path d="M56 26v36" fill="none" stroke-width="3"/><circle cx="56" cy="25" r="3.400"/><ellipse cx="56" cy="64" rx="10" ry="9.500"/><ellipse cx="56" cy="84" rx="14" ry="13.500"/><path d="M56 97v6" fill="none" stroke-width="2"/><path d="M50 78q-2 5 0 10M62 78q2 5 0 10" fill="none" stroke="#000" stroke-width="1.500"/><path d="M56 56v32" fill="none" stroke="#000" stroke-width="1"/></g><circle cx="92" cy="33" r="7"/><path d="M82 44q10-5 20 0l-3 30h-14z"/><path d="M88 72L86 101M96 72L98 101" fill="none" stroke-width="6"/><path d="M84 48l-6 16M100 48l8 4" fill="none" stroke-width="5"/><path d="M108 101V46" fill="none" stroke-width="2.500"/><ellipse cx="108" cy="102" rx="9" ry="2.500"/><rect x="100" y="36" width="9" height="15" rx="4.500" transform="rotate(-28 104 44)"/><circle cx="128" cy="31" r="7"/><path d="M118 42q10-5 20 0l-3 30h-14z"/><path d="M124 70L122 101M132 70L134 101" fill="none" stroke-width="6"/><g transform="translate(-7 2) rotate(-24 132 68)"><rect x="108" y="56" width="62" height="24" fill="#000" stroke="#000" opacity="0"/><ellipse cx="124" cy="68" rx="15" ry="11.500" fill="#000" stroke="#000"/><path d="M134 68h30" fill="none" stroke="#000" stroke-width="7"/><ellipse cx="124" cy="68" rx="12.500" ry="9"/><path d="M134 68h29" fill="none" stroke-width="3.200"/><rect x="161" y="64.500" width="7" height="7" rx="1.500"/><circle cx="126" cy="68" r="3.400" fill="#000" stroke="#000"/></g><path d="M120 46l-8 18M136 46l10 4" fill="none" stroke-width="5"/>',
    // Often played: the ones you dance to.
    most: '<circle cx="60" cy="27" r="7"/><path d="M50 40q10-6 20 0l-2 28H54z"/><path d="M57 66L48 101M65 66l10 35" fill="none" stroke-width="6"/><path d="M68 42l12-14M52 44l8 16 26 4" fill="none" stroke-width="5"/><circle cx="100" cy="30" r="6.500"/><path d="M95 22c-6 2-7 9-2 15" fill="none" stroke-width="3.500"/><path d="M92 42q8-5 16 0l-2 18H94z"/><path d="M94 58h12l16 28q-22 8-44 0z"/><path d="M94 88l-2 13M108 88l6 12" fill="none" stroke-width="4"/><path d="M93 44L80 28M107 44l14 12" fill="none" stroke-width="4.500"/><path d="M128 22c0-4 5-5 6-1 1-4 6-3 6 1 0 4-6 8-6 8s-6-4-6-8z"/><path d="M30 30v-12l8-2v11" fill="none" stroke-width="2.200"/><circle cx="27.500" cy="30" r="3"/><circle cx="35.500" cy="27.500" r="3"/>',
    // A disc, the light breaking on it in two wedges.
    cd: '<circle cx="80" cy="55" r="46"/><path d="M65.3 46.5L42.8 33.5A43 43 0 0 1 63.9 15.1L73.6 39.2A17 17 0 0 0 65.3 46.5z" fill="#000" stroke="#000"/><path d="M94.7 63.5L117.2 76.5A43 43 0 0 1 96.1 94.9L86.4 70.8A17 17 0 0 0 94.7 63.5z" fill="#000" stroke="#000"/><circle cx="80" cy="55" r="14" fill="#000" stroke="#000"/><circle cx="80" cy="55" r="11.500"/><circle cx="80" cy="55" r="5" fill="#000" stroke="#000"/>',
    // Albums: a record half out of its sleeve.
    albums: '<circle cx="96" cy="55" r="40"/><circle cx="96" cy="55" r="20" fill="none" stroke="#000" stroke-width="0.900"/><circle cx="96" cy="55" r="25" fill="none" stroke="#000" stroke-width="0.900"/><circle cx="96" cy="55" r="30" fill="none" stroke="#000" stroke-width="0.900"/><circle cx="96" cy="55" r="35" fill="none" stroke="#000" stroke-width="0.900"/><circle cx="96" cy="55" r="13" fill="#000" stroke="#000"/><circle cx="96" cy="55" r="10.500"/><circle cx="96" cy="55" r="2.200" fill="#000" stroke="#000"/><rect x="14" y="12" width="88" height="86" rx="3" fill="#000" stroke="#000"/><rect x="17" y="15" width="80" height="80" rx="2"/><circle cx="57" cy="50" r="19" fill="#000" stroke="#000"/><circle cx="57" cy="50" r="12"/><circle cx="57" cy="50" r="5" fill="#000" stroke="#000"/><path d="M26 80h44M26 87h28" fill="none" stroke="#000" stroke-width="2.600"/>',
    // Playlists: a list written down, a note for each line.
    playlists: '<rect x="30" y="12" width="100" height="88" rx="5"/><rect x="62" y="6" width="36" height="13" rx="4" fill="#000" stroke="#000"/><rect x="65" y="8" width="30" height="9" rx="3"/><circle cx="46" cy="40" r="4.200" fill="#000" stroke="#000"/><path d="M50 40v-13l7-2v4" fill="none" stroke="#000" stroke-width="2.200"/><path d="M66 36h50" fill="none" stroke="#000" stroke-width="3.400"/><circle cx="46" cy="60" r="4.200" fill="#000" stroke="#000"/><path d="M50 60v-13l7-2v4" fill="none" stroke="#000" stroke-width="2.200"/><path d="M66 56h38" fill="none" stroke="#000" stroke-width="3.400"/><circle cx="46" cy="80" r="4.200" fill="#000" stroke="#000"/><path d="M50 80v-13l7-2v4" fill="none" stroke="#000" stroke-width="2.200"/><path d="M66 76h46" fill="none" stroke="#000" stroke-width="3.400"/>',
    // Radio: the set itself: cloth, dial, knobs, keys.
    radio: '<path d="M14 98V26a10 10 0 0 1 10-10h112a10 10 0 0 1 10 10v72z"/><rect x="24" y="24" width="112" height="36" rx="3" fill="#000" stroke="#000"/><path d="M28 29h104" fill="none" stroke-width="1.600" stroke-dasharray="2.200 2.800"/><path d="M28 34h104" fill="none" stroke-width="1.600" stroke-dasharray="2.200 2.800"/><path d="M28 39h104" fill="none" stroke-width="1.600" stroke-dasharray="2.200 2.800"/><path d="M28 44h104" fill="none" stroke-width="1.600" stroke-dasharray="2.200 2.800"/><path d="M28 49h104" fill="none" stroke-width="1.600" stroke-dasharray="2.200 2.800"/><path d="M28 54h104" fill="none" stroke-width="1.600" stroke-dasharray="2.200 2.800"/><path d="M28 59h104" fill="none" stroke-width="1.600" stroke-dasharray="2.200 2.800"/><rect x="24" y="64" width="112" height="22" rx="2" fill="#000" stroke="#000"/><path d="M60 70h14" fill="none" stroke-width="1.800"/><path d="M78 70h22" fill="none" stroke-width="1.800"/><path d="M104 70h10" fill="none" stroke-width="1.800"/><path d="M62 75h20" fill="none" stroke-width="1.800"/><path d="M86 75h12" fill="none" stroke-width="1.800"/><path d="M60 80h10" fill="none" stroke-width="1.800"/><path d="M74 80h26" fill="none" stroke-width="1.800"/><path d="M104 80h8" fill="none" stroke-width="1.800"/><path d="M96 66v18" fill="none" stroke-width="2.200"/><circle cx="40" cy="75" r="8"/><circle cx="40" cy="75" r="2.600" fill="#000" stroke="#000"/><circle cx="126" cy="75" r="8"/><circle cx="126" cy="75" r="2.600" fill="#000" stroke="#000"/><path d="M58 90h44v8H58z" fill="#000" stroke="#000"/><rect x="59.5" y="91" width="7.200" height="7"/><rect x="68.2" y="91" width="7.200" height="7"/><rect x="76.9" y="91" width="7.200" height="7"/><rect x="85.6" y="91" width="7.200" height="7"/><rect x="94.3" y="91" width="7.200" height="7"/>',
    // Recently played: a clock.
    recent: '<circle cx="80" cy="46" r="38"/><circle cx="80" cy="46" r="31.500" fill="#000" stroke="#000"/><path d="M80 46V23M80 46l17 10" fill="none" stroke-width="4.500"/><circle cx="80" cy="46" r="3.400"/><path d="M80 18v5M80 69v5M52 46h5M103 46h5" fill="none" stroke-width="3.200"/><path d="M80 84v18M56 104h48" fill="none" stroke-width="5"/>',
    // New in the library: someone carrying a pile of records home.
    added: '<circle cx="60" cy="31" r="7"/><path d="M50 42q10-5 20 0l-3 30h-14z"/><path d="M56 70L54 101M64 70L66 101" fill="none" stroke-width="6"/><path d="M52 46l-4 20 30 8M68 46l14 26" fill="none" stroke-width="5"/><rect x="84" y="66" width="40" height="6" rx="1.500"/><rect x="87" y="59" width="40" height="6" rx="1.500"/><rect x="84" y="52" width="40" height="6" rx="1.500"/><rect x="87" y="45" width="40" height="6" rx="1.500"/><rect x="84" y="38" width="40" height="6" rx="1.500"/><rect x="82" y="73" width="46" height="5" rx="1.500"/><path d="M134 12c1.2 6.6 3.4 8.8 10 10-6.6 1.2-8.8 3.4-10 10-1.2-6.6-3.4-8.8-10-10 6.6-1.2 8.8-3.4 10-10z"/><path d="M116 7.5c0.5 3.0 1.5 4.0 4.5 4.5-3.0 0.5-4.0 1.5-4.5 4.5-0.5-3.0-1.5-4.0-4.5-4.5 3.0-0.5 4.0-1.5 4.5-4.5z"/>',
    // Blåtand: its sign.
    bluetooth: '<path d="M56 34l48 42-24 22V12l24 22-48 42" fill="none" stroke-width="8"/>',
  };
  function plain(body) {
    const u = `p${++n}`;
    return `<svg class="art plain" viewBox="0 0 160 110" aria-hidden="true"><defs><mask id="${u}" maskUnits="userSpaceOnUse" x="0" y="0" width="160" height="110">
      <g fill="#fff" stroke="#fff" stroke-linecap="round" stroke-linejoin="round" stroke-width="0">${body}</g></mask></defs>
      <rect width="160" height="110" fill="currentColor" mask="url(#${u})"/></svg>`;
  }

  // silhouettes: whether the look wants them.
  return (id, silhouettes) => (silhouettes && PLAIN[id] ? plain(PLAIN[id]) : (ART[id] || ART.albums)());
})();
