import type { SketchArtwork } from '../../types';

/**
 * Shared paper base, aged edge wash, subtle charcoal border, and splatter
 * flecks so every page feels torn from the same spiral-bound sketchbook.
 */
function frameSketch(
  id: string,
  body: string,
  splatterPoints: Array<[number, number, number, string?]>,
): string {
  const splatters = splatterPoints
    .map(
      ([cx, cy, r, fill = '#1f1a1d']) =>
        `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" fill-opacity="0.48" />`,
    )
    .join('\n    ');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 260" width="100%" height="100%" role="img" aria-label="${id}">
  <defs>
    <radialGradient id="paper-${id}" cx="50%" cy="46%" r="68%">
      <stop offset="0%" stop-color="#f7f0e2" />
      <stop offset="72%" stop-color="#f3ead8" />
      <stop offset="100%" stop-color="#e2d3b8" />
    </radialGradient>
    <linearGradient id="smudge-${id}" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#2c2427" stop-opacity="0.08" />
      <stop offset="50%" stop-color="#2c2427" stop-opacity="0.01" />
      <stop offset="100%" stop-color="#8b422e" stop-opacity="0.07" />
    </linearGradient>
  </defs>
  <rect width="360" height="260" fill="url(#paper-${id})" />
  <rect width="360" height="260" fill="url(#smudge-${id})" />
  <g stroke="#2a2224" stroke-opacity="0.14" stroke-width="0.9" fill="none">
    <path d="M12,14 Q180,10 348,15 M11,246 Q178,249 349,244" />
    <path d="M14,13 Q11,130 15,247 M346,14 Q349,132 345,246" />
    <path d="M24,22 L42,16 M318,243 L338,236" stroke-opacity="0.22" />
  </g>
  ${body}
  <g>
    ${splatters}
  </g>
</svg>`;
}

export const SKETCH_CATALOG: SketchArtwork[] = [
  {
    id: 'sketch_people_always_leave',
    act: 1,
    title: 'People Always Leave',
    subtitle: 'Bedroom Wall Charcoal Mural — Cracked Vinyl Heart',
    peytonNote:
      'Started drawing this the week Mom’s turntable stopped spinning. Added the wings the night Mara stopped answering my texts. If I put it in charcoal first, maybe it hurts less when it happens in real life.',
    svgMarkup: frameSketch(
      'people-always-leave',
      `
  <g stroke="#231d20" stroke-linecap="round" fill="none">
    <!-- Left charcoal wing feathers -->
    <path d="M148,118 C112,92 66,60 32,52" stroke-width="5.5" stroke-opacity="0.72" />
    <path d="M146,125 C104,106 58,82 26,80" stroke-width="4.8" stroke-opacity="0.68" />
    <path d="M147,133 C108,122 64,108 34,110" stroke-width="4.2" stroke-opacity="0.62" />
    <path d="M150,141 C116,138 78,132 48,138" stroke-width="3.4" stroke-opacity="0.54" />
    <path d="M156,149 C128,152 94,154 68,162" stroke-width="2.8" stroke-opacity="0.46" />
    <path d="M140,113 C95,84 58,54 39,46" stroke-width="1.4" stroke-opacity="0.45" />
    <!-- Right charcoal wing feathers -->
    <path d="M212,118 C248,92 294,60 328,52" stroke-width="5.5" stroke-opacity="0.72" />
    <path d="M214,125 C256,106 302,82 334,80" stroke-width="4.8" stroke-opacity="0.68" />
    <path d="M213,133 C252,122 296,108 326,110" stroke-width="4.2" stroke-opacity="0.62" />
    <path d="M210,141 C244,138 282,132 312,138" stroke-width="3.4" stroke-opacity="0.54" />
    <path d="M204,149 C232,152 266,154 292,162" stroke-width="2.8" stroke-opacity="0.46" />
    <path d="M220,113 C265,84 302,54 321,46" stroke-width="1.4" stroke-opacity="0.45" />
  </g>
  <!-- Central vinyl heart silhouette -->
  <path d="M180,180 C116,144 114,80 152,78 C170,77 177,90 180,100 C183,90 190,77 208,78 C246,80 244,144 180,180 Z"
        fill="#1c181a" fill-opacity="0.9" stroke="#141113" stroke-width="2.2" />
  <!-- Vinyl groove arcs inside heart -->
  <g stroke="#f3ead8" stroke-opacity="0.28" stroke-width="1" fill="none">
    <path d="M138,108 A44,44 0 0,1 222,108" />
    <path d="M145,116 A36,36 0 0,1 215,116" />
    <path d="M153,122 A28,28 0 0,1 207,122" />
    <path d="M150,148 A38,38 0 0,0 210,148" />
  </g>
  <!-- Crimson label & center spindle -->
  <circle cx="180" cy="122" r="13" fill="#a83238" fill-opacity="0.82" />
  <circle cx="180" cy="122" r="3.2" fill="#f3ead8" />
  <!-- Lightning crack through the heart -->
  <path d="M177,98 L186,115 L172,131 L185,150 L178,180"
        fill="none" stroke="#f3ead8" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" />
  <path d="M179,98 L187,115 L174,131 L186,150 L179,180"
        fill="none" stroke="#a83238" stroke-width="0.9" stroke-opacity="0.7" />
  <!-- Cross-hatching shadow drips -->
  <g stroke="#2a2225" stroke-opacity="0.34" stroke-width="1.1">
    <path d="M168,182 L168,200 M174,186 L174,196 M187,183 L187,204 M194,178 L194,191" />
  </g>
  <!-- Scrawled lettering -->
  <text x="180" y="220" text-anchor="middle" fill="#1c1719" font-family="Courier New, monospace" font-size="18" font-weight="bold" letter-spacing="2.2" transform="rotate(-1.8 180 220)">PEOPLE ALWAYS LEAVE</text>
  <path d="M74,228 Q180,235 286,225" stroke="#a83238" stroke-width="2" stroke-opacity="0.78" fill="none" />
  <path d="M88,233 Q182,238 270,230" stroke="#1f1a1c" stroke-width="1" stroke-opacity="0.45" fill="none" />
      `,
      [
        [44, 48, 1.8],
        [56, 174, 2.2, '#a83238'],
        [312, 62, 1.5],
        [302, 175, 2.1],
        [124, 206, 1.3, '#a83238'],
        [242, 204, 1.7],
      ],
    ),
  },
  {
    id: 'sketch_1963_comet',
    act: 1,
    title: "1963 Mercury Comet",
    subtitle: 'Gray Harbor Driveway — Golden Hour Chrome & Rust',
    peytonNote:
      'Mom bought this convertible the summer she toured the coast. The floorboards rattle above fifty-five, the heater only blows cold, and sitting in the driveway with my guitar case still feels like stealing back time.',
    svgMarkup: frameSketch(
      '1963-comet',
      `
  <!-- Golden hour sun & distant motel roofline -->
  <circle cx="288" cy="64" r="24" fill="#d98a2b" fill-opacity="0.32" />
  <circle cx="288" cy="64" r="16" fill="none" stroke="#d98a2b" stroke-width="1.3" stroke-dasharray="4 3" />
  <path d="M24,116 L128,116 L136,102 L222,102 L222,118 L336,118" stroke="#3c3336" stroke-opacity="0.45" stroke-width="1.3" fill="none" />
  <path d="M52,116 L52,146 M92,116 L92,146 M146,102 L146,146 M212,102 L212,146" stroke="#3c3336" stroke-opacity="0.28" stroke-width="1" />
  <!-- Asphalt shadow & parking lines -->
  <ellipse cx="180" cy="194" rx="126" ry="12" fill="#231e21" fill-opacity="0.24" />
  <path d="M36,216 L96,192 M268,192 L328,216" stroke="#2c2427" stroke-opacity="0.35" stroke-width="1.4" />
  <!-- 1963 Comet convertible crimson body -->
  <path d="M62,158 L76,136 L142,135 L154,114 L182,112 L192,136 L292,136 L305,148 L302,168 L58,169 Z"
        fill="#a83238" fill-opacity="0.28" stroke="#1b1618" stroke-width="2.2" stroke-linejoin="round" />
  <!-- Windshield & open cabin silhouette -->
  <path d="M148,135 L164,112 L176,113 L166,135" fill="#d98a2b" fill-opacity="0.22" stroke="#1b1618" stroke-width="1.7" />
  <!-- Guitar case & seat headrests peeking above door -->
  <path d="M188,136 L195,123 L218,125 L222,136" fill="#2b2427" fill-opacity="0.72" />
  <path d="M234,136 L252,126 L268,129 L264,136" fill="#5e3e29" fill-opacity="0.65" />
  <!-- Sculpted side trim & tailfin ridge -->
  <path d="M62,149 L298,148" stroke="#1b1618" stroke-width="1.8" />
  <path d="M68,154 L294,154" stroke="#d98a2b" stroke-width="1.2" stroke-opacity="0.8" />
  <!-- Chrome bumpers -->
  <path d="M52,164 L74,164 L74,172 L52,172 Z" fill="#dcd3c2" stroke="#1b1618" stroke-width="1.6" />
  <path d="M286,163 L310,163 L309,171 L286,171 Z" fill="#dcd3c2" stroke="#1b1618" stroke-width="1.6" />
  <!-- Front & rear wheels with hubcaps -->
  <g>
    <circle cx="114" cy="174" r="21" fill="#1b1618" />
    <circle cx="114" cy="174" r="13" fill="#e9dfc9" stroke="#1b1618" stroke-width="1.4" />
    <circle cx="114" cy="174" r="6" fill="#a83238" fill-opacity="0.7" />
    <circle cx="256" cy="174" r="21" fill="#1b1618" />
    <circle cx="256" cy="174" r="13" fill="#e9dfc9" stroke="#1b1618" stroke-width="1.4" />
    <circle cx="256" cy="174" r="6" fill="#a83238" fill-opacity="0.7" />
  </g>
  <!-- Cross-hatch ground shading -->
  <g stroke="#1b1618" stroke-opacity="0.28" stroke-width="1">
    <path d="M84,202 L106,195 M114,204 L142,196 M168,205 L200,196 M226,204 L256,196" />
  </g>
  <text x="34" y="42" fill="#231c1e" font-family="Courier New, monospace" font-size="11" letter-spacing="1.4">ROUTE 101 // MILE 47</text>
      `,
      [
        [34, 198, 1.5],
        [324, 92, 1.9, '#d98a2b'],
        [146, 224, 1.4],
        [278, 222, 1.8, '#a83238'],
      ],
    ),
  },
  {
    id: 'sketch_broken_vinyl',
    act: 1,
    title: 'Shattered Seven-Inch',
    subtitle: 'Gray Harbor Driveway — Elena Mercer (1989 Portland Press)',
    peytonNote:
      'One elbow bump in the driveway and Mom’s 1989 seven-inch hit the gravel in pieces—unless you catch the tape before it lands. Three hundred pressed in Portland, and somebody still wants Side B buried.',
    svgMarkup: frameSketch(
      'broken-vinyl',
      `
  <!-- Turntable corner & tonearm shadow -->
  <rect x="44" y="34" width="272" height="192" rx="4" fill="none" stroke="#2c2427" stroke-opacity="0.3" stroke-width="1.3" stroke-dasharray="8 4" />
  <!-- Left large vinyl half -->
  <path d="M172,56 A76,76 0 1,0 162,204 L176,162 L161,134 L179,108 Z"
        fill="#1a1618" fill-opacity="0.92" stroke="#110e10" stroke-width="1.8" />
  <!-- Right shifted vinyl half -->
  <path d="M192,62 A76,76 0 0,1 186,208 L194,164 L178,136 L196,110 Z"
        fill="#221d20" fill-opacity="0.88" stroke="#110e10" stroke-width="1.8" />
  <!-- Loose triangle shard bottom right -->
  <path d="M236,194 L274,182 L262,216 Z" fill="#1a1618" fill-opacity="0.85" stroke="#110e10" stroke-width="1.4" />
  <!-- Etched groove rings -->
  <g stroke="#f3ead8" stroke-opacity="0.24" stroke-width="0.9" fill="none">
    <path d="M126,90 A56,56 0 0,0 124,174" />
    <path d="M134,98 A46,46 0 0,0 132,166" />
    <path d="M226,88 A56,56 0 0,1 228,176" />
    <path d="M218,98 A46,46 0 0,1 220,168" />
  </g>
  <!-- Split crimson center label -->
  <path d="M174,104 A28,28 0 0,0 170,158 L176,144 L166,130 L178,116 Z" fill="#a83238" fill-opacity="0.85" />
  <path d="M192,107 A28,28 0 0,1 188,160 L192,146 L181,132 L194,118 Z" fill="#a83238" fill-opacity="0.75" />
  <circle cx="170" cy="131" r="4" fill="#f3ead8" />
  <!-- Tonearm stylus reaching from top right -->
  <path d="M294,48 L244,116 L232,126" stroke="#2c2427" stroke-width="4" stroke-linecap="round" fill="none" />
  <rect x="284" y="38" width="22" height="18" rx="2" fill="#3a3134" />
  <path d="M232,126 L225,134" stroke="#d98a2b" stroke-width="2" />
  <!-- Ink stress lines along crack -->
  <g stroke="#a83238" stroke-opacity="0.65" stroke-width="1.1">
    <path d="M178,76 L188,70 M176,182 L189,188 M168,144 L158,148" />
  </g>
  <text x="180" y="238" text-anchor="middle" fill="#231c1e" font-family="Courier New, monospace" font-size="11" letter-spacing="1.2">SIDE B — CEDAR &amp; GOLD (SNAPPED)</text>
      `,
      [
        [182, 92, 1.8, '#a83238'],
        [186, 170, 2.2],
        [248, 174, 1.5],
        [92, 72, 1.4],
        [292, 206, 1.9, '#a83238'],
      ],
    ),
  },
  {
    id: 'sketch_jude_amp',
    act: 1,
    title: "Jude's Ampeg B-15",
    subtitle: 'Tidewater Pawn Tag ($340) & Glowing 6L6 Valves',
    peytonNote:
      'Jude plays like he’s trying to outrun whatever debt is chasing him. One corner’s held together with silver gaffer tape, and the Tidewater Pawn receipt for $340 is still knotted around his heart.',
    svgMarkup: frameSketch(
      'jude-amp',
      `
  <!-- Amp cabinet -->
  <rect x="78" y="64" width="204" height="142" rx="6" fill="#231e20" fill-opacity="0.88" stroke="#120f11" stroke-width="2.4" />
  <!-- Speaker grill cloth with diagonal cross-hatching -->
  <rect x="92" y="102" width="176" height="90" rx="3" fill="#d8cbb3" fill-opacity="0.32" stroke="#151214" stroke-width="1.5" />
  <g stroke="#1b1618" stroke-opacity="0.38" stroke-width="1">
    <path d="M96,112 L264,112 M96,124 L264,124 M96,136 L264,136 M96,148 L264,148 M96,160 L264,160 M96,172 L264,172 M96,184 L264,184" />
    <path d="M114,104 L114,190 M138,104 L138,190 M162,104 L162,190 M186,104 L186,190 M210,104 L210,190 M234,104 L234,190 M258,104 L258,190" />
  </g>
  <!-- Dual speaker cones behind grill -->
  <circle cx="140" cy="147" r="32" fill="none" stroke="#181316" stroke-width="2" stroke-opacity="0.7" />
  <circle cx="140" cy="147" r="10" fill="#181316" fill-opacity="0.55" />
  <circle cx="220" cy="147" r="32" fill="none" stroke="#181316" stroke-width="2" stroke-opacity="0.7" />
  <circle cx="220" cy="147" r="10" fill="#181316" fill-opacity="0.55" />
  <!-- Control panel & glowing amber pilot light / tubes -->
  <rect x="92" y="74" width="176" height="22" fill="#d98a2b" fill-opacity="0.28" stroke="#f3ead8" stroke-opacity="0.4" stroke-width="1" />
  <circle cx="110" cy="85" r="4.5" fill="#a83238" />
  <circle cx="132" cy="85" r="4" fill="#e9dfc9" />
  <circle cx="152" cy="85" r="4" fill="#e9dfc9" />
  <circle cx="172" cy="85" r="4" fill="#e9dfc9" />
  <circle cx="192" cy="85" r="4" fill="#e9dfc9" />
  <circle cx="238" cy="85" r="5" fill="#e8a23e" />
  <circle cx="238" cy="85" r="10" fill="#e8a23e" fill-opacity="0.26" />
  <!-- Top leather handle & dangling pawn ticket -->
  <path d="M148,64 C148,50 212,50 212,64" fill="none" stroke="#151214" stroke-width="4" />
  <path d="M214,61 L232,82" stroke="#151214" stroke-width="1.2" />
  <rect x="228" y="80" width="26" height="38" rx="2" fill="#f5e6c4" stroke="#a83238" stroke-width="1.3" transform="rotate(-12 241 99)" />
  <path d="M233,92 L248,89 M234,99 L246,96" stroke="#a83238" stroke-width="1.1" />
  <!-- Gaffer tape patch on top-left corner -->
  <path d="M72,72 L96,58 L102,68 L78,82 Z" fill="#9a958d" fill-opacity="0.82" stroke="#1c181a" stroke-width="1" />
  <!-- Coiled patch cable on floor -->
  <path d="M108,86 C54,96 42,188 70,214 C94,236 164,228 212,222 C242,218 268,236 306,222"
        fill="none" stroke="#1c1719" stroke-width="2.6" stroke-linecap="round" />
      `,
      [
        [52, 74, 1.7],
        [308, 178, 1.8, '#d98a2b'],
        [152, 238, 1.5],
        [296, 60, 1.3],
      ],
    ),
  },
  {
    id: 'sketch_static_room_neon',
    act: 2,
    title: 'The Static Room',
    subtitle: 'Wet Brick Alley & Buzzing Neon Marquee',
    peytonNote:
      'Half the neon tubes flicker like a dying heartbeat, the bouncer knows everyone by their worst mistake, and yet the basement floor still feels safer than home.',
    svgMarkup: frameSketch(
      'static-room-neon',
      `
  <!-- Alley brick walls & perspective lines -->
  <path d="M24,22 L92,56 L92,208 L24,238" fill="#231d21" fill-opacity="0.16" stroke="#1b1619" stroke-width="1.8" />
  <path d="M336,22 L268,56 L268,208 L336,238" fill="#231d21" fill-opacity="0.16" stroke="#1b1619" stroke-width="1.8" />
  <rect x="92" y="56" width="176" height="152" fill="#1d181c" fill-opacity="0.14" stroke="#1b1619" stroke-width="1.6" />
  <!-- Fire escape silhouette -->
  <g stroke="#211b1e" stroke-width="1.5" fill="none">
    <path d="M36,78 L84,78 M36,128 L84,128 M42,78 L78,128 M78,78 L42,128" />
  </g>
  <!-- Neon marquee box -->
  <rect x="108" y="70" width="144" height="44" rx="4" fill="#171317" stroke="#2f7f8c" stroke-width="2.4" />
  <rect x="112" y="74" width="136" height="36" rx="2" fill="none" stroke="#a83238" stroke-width="1.4" stroke-opacity="0.85" />
  <text x="180" y="96" text-anchor="middle" fill="#5bc0cb" font-family="Courier New, monospace" font-size="14" font-weight="bold" letter-spacing="1.6">STATIC ROOM</text>
  <!-- Neon halo rays -->
  <path d="M114,62 L106,52 M246,62 L254,52 M180,62 L180,48" stroke="#5bc0cb" stroke-width="1.4" stroke-opacity="0.7" />
  <!-- Club doorway & stage steps -->
  <rect x="150" y="132" width="60" height="76" fill="#1a1518" fill-opacity="0.88" stroke="#120e10" stroke-width="2" />
  <path d="M158,140 L202,140 L202,208" stroke="#d98a2b" stroke-width="1.3" stroke-opacity="0.6" fill="none" />
  <!-- Wet puddle reflections on cobblestones -->
  <ellipse cx="180" cy="224" rx="82" ry="12" fill="#2f7f8c" fill-opacity="0.2" stroke="#1d181a" stroke-width="1" stroke-dasharray="10 5" />
  <path d="M142,222 L218,222 M156,228 L204,228" stroke="#a83238" stroke-opacity="0.55" stroke-width="1.6" />
  <!-- Brick cross-hatching -->
  <g stroke="#231c1e" stroke-opacity="0.34" stroke-width="1">
    <path d="M104,148 L128,148 M112,158 L136,158 M224,144 L252,144 M230,156 L256,156" />
  </g>
      `,
      [
        [62, 186, 1.8],
        [296, 168, 2.0, '#5bc0cb'],
        [124, 240, 1.5, '#a83238'],
        [244, 42, 1.4],
      ],
    ),
  },
  {
    id: 'sketch_girls_with_guitars',
    act: 2,
    title: 'Girls With Guitars',
    subtitle: 'Club Stage — Feedback Waves & Two Silhouettes',
    peytonNote:
      'Sloane counts us in with two drumstick clicks on her amp, and suddenly nobody in this town owns us anymore. Just six strings, bent wood, and a wall of glorious noise.',
    svgMarkup: frameSketch(
      'girls-with-guitars',
      `
  <!-- Stage spotlight beams -->
  <polygon points="104,22 52,214 164,214" fill="#d98a2b" fill-opacity="0.14" />
  <polygon points="256,22 196,214 308,214" fill="#5bc0cb" fill-opacity="0.14" />
  <!-- Feedback sound ripples behind performers -->
  <g stroke="#a83238" stroke-opacity="0.35" stroke-width="1.4" fill="none">
    <path d="M40,94 Q100,72 160,94 T280,94 T334,94" />
    <path d="M32,114 Q100,136 168,114 T290,114 T336,114" stroke="#2f7f8c" />
  </g>
  <!-- Left guitarist silhouette (Peyton) -->
  <g fill="#1c1719" stroke="#141012" stroke-width="1.5">
    <circle cx="116" cy="84" r="14" />
    <path d="M102,78 C96,94 98,108 104,116 M130,78 C134,92 132,106 126,114" fill="none" stroke="#d98a2b" stroke-width="2" />
    <path d="M98,106 L134,106 L140,164 L92,164 Z" />
    <path d="M100,164 L94,214 M128,164 L134,214" stroke-width="6" stroke-linecap="round" />
    <!-- Electric guitar tilted upward -->
    <path d="M84,146 C78,134 94,122 110,130 L158,92 L164,98 L118,138 C120,152 102,162 84,146 Z" fill="#a83238" fill-opacity="0.85" />
  </g>
  <!-- Right guitarist silhouette (Sloane) -->
  <g fill="#1c1719" stroke="#141012" stroke-width="1.5">
    <circle cx="242" cy="82" r="14" />
    <path d="M224,104 L260,104 L264,162 L218,162 Z" />
    <path d="M226,162 L222,214 M254,162 L260,214" stroke-width="6" stroke-linecap="round" />
    <!-- Jazzmaster tilted left -->
    <path d="M276,144 C282,130 264,120 248,130 L198,98 L192,105 L240,140 C240,154 260,162 276,144 Z" fill="#d98a2b" fill-opacity="0.82" />
  </g>
  <!-- Center mic stand & stage wedge monitor -->
  <path d="M180,106 L180,214 M164,214 L196,214" stroke="#1b1618" stroke-width="2.2" />
  <ellipse cx="180" cy="104" rx="5" ry="7" fill="#2c2427" />
  <polygon points="154,214 206,214 198,198 162,198" fill="#2b2326" />
  <path d="M40,216 L320,216" stroke="#1b1618" stroke-width="2" />
      `,
      [
        [72, 62, 1.8, '#d98a2b'],
        [288, 56, 1.8, '#5bc0cb'],
        [180, 74, 1.4, '#a83238'],
        [54, 228, 1.5],
        [306, 232, 1.6],
      ],
    ),
  },
  {
    id: 'sketch_sloane_headphones',
    act: 2,
    title: "Sloane at the Board",
    subtitle: 'Crooked Studio Cans & Mustard Jacket',
    peytonNote:
      'Sloane hears the truth in a mix before anyone says it out loud. One ear on the room, one ear buried in static, catching the ghost harmonies nobody else believes are there.',
    svgMarkup: frameSketch(
      'sloane-headphones',
      `
  <!-- Warm amber studio backdrop wash -->
  <circle cx="176" cy="112" r="76" fill="#d98a2b" fill-opacity="0.14" />
  <!-- Sloane portrait bust in charcoal -->
  <path d="M114,224 C118,176 138,158 176,158 C214,158 236,176 242,224 Z" fill="#c98d26" fill-opacity="0.34" stroke="#1b1618" stroke-width="2.2" />
  <!-- Jacket collar & lapels -->
  <path d="M150,158 L164,188 L176,172 L188,188 L202,158" fill="none" stroke="#1b1618" stroke-width="2" />
  <!-- Neck & face contour -->
  <path d="M164,136 L164,160 M188,136 L188,160" stroke="#1b1618" stroke-width="1.8" />
  <path d="M148,96 C148,132 162,146 176,146 C190,146 204,132 204,96 C204,70 190,60 176,60 C162,60 148,70 148,96 Z" fill="#f3ead8" stroke="#1b1618" stroke-width="2.1" />
  <!-- Messy auburn hair strokes -->
  <path d="M144,104 C138,72 156,48 182,50 C208,52 218,76 210,110 C208,86 196,74 176,74 C156,74 148,88 144,104 Z" fill="#7d2f21" fill-opacity="0.72" stroke="#1b1618" stroke-width="1.7" />
  <!-- Facial expression: focused eyes & wry half-smile -->
  <path d="M158,98 L169,97 M184,97 L195,98" stroke="#1b1618" stroke-width="2" stroke-linecap="round" />
  <path d="M168,124 Q178,127 186,122" stroke="#1b1618" stroke-width="1.7" fill="none" stroke-linecap="round" />
  <!-- Over-ear studio headphones (one shifted behind ear) -->
  <path d="M140,94 C138,52 214,48 214,94" fill="none" stroke="#181416" stroke-width="4.5" />
  <rect x="131" y="84" width="16" height="32" rx="6" fill="#231d20" stroke="#d98a2b" stroke-width="1.4" />
  <rect x="205" y="92" width="15" height="30" rx="6" fill="#231d20" stroke="#d98a2b" stroke-width="1.4" transform="rotate(14 212 107)" />
  <!-- Coiled headphone cord & mixer faders at bottom -->
  <path d="M138,116 C126,156 142,196 122,226" fill="none" stroke="#1b1618" stroke-width="2" stroke-dasharray="4 3" />
  <g stroke="#1b1618" stroke-width="1.5">
    <path d="M254,196 L254,232 M274,196 L274,232 M294,196 L294,232" />
    <rect x="248" y="206" width="12" height="6" fill="#a83238" />
    <rect x="268" y="218" width="12" height="6" fill="#1b1618" />
    <rect x="288" y="200" width="12" height="6" fill="#d98a2b" />
  </g>
      `,
      [
        [84, 72, 1.5, '#d98a2b'],
        [278, 86, 1.8],
        [98, 214, 1.6],
        [296, 174, 1.4, '#a83238'],
      ],
    ),
  },
  {
    id: 'sketch_pier_rain',
    act: 3,
    title: 'Pinehaven Pier in the Rain',
    subtitle: 'Sodium Streetlamp & Rotted Rail Over Black Water',
    peytonNote:
      'Rain turns every memory along Pier 4 into ink bleeding through wet paper. Twelve feet below these splintered boards, the surf waits—and the truth about Tuesday night refuses to stay drowned.',
    svgMarkup: frameSketch(
      'pier-rain',
      `
  <!-- Distant horizon & indigo coastal wash -->
  <rect x="18" y="136" width="324" height="104" fill="#284654" fill-opacity="0.16" />
  <path d="M20,136 L340,136" stroke="#1e2830" stroke-width="1.4" stroke-opacity="0.55" />
  <!-- Perspective wooden pier deck & pilings -->
  <polygon points="62,242 152,138 208,138 298,242" fill="#2a2324" fill-opacity="0.22" stroke="#1b1618" stroke-width="2" />
  <g stroke="#1b1618" stroke-opacity="0.52" stroke-width="1.2">
    <path d="M78,224 L282,224 M94,206 L266,206 M108,190 L252,190 M122,175 L238,175 M134,161 L226,161 M144,149 L216,149" />
  </g>
  <!-- Left & right railing posts -->
  <g stroke="#1b1618" stroke-width="2.6" stroke-linecap="round">
    <path d="M84,230 L84,186 M112,196 L112,162 M136,168 L136,142" />
    <path d="M276,230 L276,186 M248,196 L248,162 M224,168 L224,142" />
    <path d="M84,192 L152,136 M276,192 L208,136" stroke-width="1.6" />
  </g>
  <!-- Sodium pier lamp & halo -->
  <path d="M236,178 L236,84 L214,84" fill="none" stroke="#1b1618" stroke-width="2.6" />
  <circle cx="214" cy="90" r="18" fill="#d98a2b" fill-opacity="0.32" />
  <circle cx="214" cy="90" r="5" fill="#f7e2a8" stroke="#1b1618" stroke-width="1.2" />
  <!-- Puddle ripples on pier planks -->
  <ellipse cx="174" cy="204" rx="34" ry="7" fill="#5bc0cb" fill-opacity="0.22" stroke="#1f2c33" stroke-width="1" />
  <ellipse cx="174" cy="204" rx="18" ry="3.5" fill="none" stroke="#d98a2b" stroke-opacity="0.55" stroke-width="1" />
  <!-- Diagonal charcoal rain streaks -->
  <g stroke="#2a353d" stroke-opacity="0.45" stroke-width="1.1" stroke-linecap="round">
    <path d="M54,32 L40,76 M96,26 L80,74 M142,40 L128,84 M186,28 L172,72 M254,36 L240,80 M302,28 L286,78 M322,74 L306,120 M62,102 L48,144" />
  </g>
      `,
      [
        [46, 168, 1.5, '#2f7f8c'],
        [292, 118, 1.8],
        [154, 232, 1.6, '#d98a2b'],
        [218, 128, 1.3],
      ],
    ),
  },
  {
    id: 'sketch_maras_van',
    act: 3,
    title: "Mara's '88 Teal Van",
    subtitle: 'Pier 4 Wheel Stop — Salt Streaks & Hazard Blinkers',
    peytonNote:
      'Her "TRUST ANALOG, NOT LANDLORDS" bumper sticker is peeling in the rain, and a Tascam 4-track is bolted beneath the steering column. Finding her van abandoned on Pier 4 made my stomach drop through the planks.',
    svgMarkup: frameSketch(
      'maras-van',
      `
  <!-- Coastal fog & curb line -->
  <path d="M22,196 L338,196" stroke="#1b1618" stroke-width="1.8" />
  <ellipse cx="180" cy="196" rx="120" ry="10" fill="#1c1719" fill-opacity="0.22" />
  <!-- Panel van silhouette -->
  <path d="M62,174 L62,104 C62,90 74,84 94,84 L224,84 C248,84 268,108 286,128 L298,136 L298,174 Z"
        fill="#578c96" fill-opacity="0.34" stroke="#1b1618" stroke-width="2.3" stroke-linejoin="round" />
  <!-- Roof rack & cargo box -->
  <path d="M84,84 L84,74 L214,74 L214,84" fill="none" stroke="#1b1618" stroke-width="1.8" />
  <path d="M104,74 L104,84 M150,74 L150,84 M192,74 L192,84" stroke="#1b1618" stroke-width="1.5" />
  <!-- Front & side windows -->
  <polygon points="222,92 256,96 276,126 222,126" fill="#d9d2c2" fill-opacity="0.55" stroke="#1b1618" stroke-width="1.6" />
  <rect x="166" y="94" width="46" height="32" rx="2" fill="#d9d2c2" fill-opacity="0.45" stroke="#1b1618" stroke-width="1.5" />
  <!-- Panel ribs & coastal decal stripe -->
  <path d="M72,140 L292,140" stroke="#1b1618" stroke-width="1.6" />
  <path d="M72,146 L210,146" stroke="#d98a2b" stroke-width="2" stroke-opacity="0.72" />
  <path d="M76,112 L152,112 M76,122 L152,122" stroke="#1b1618" stroke-opacity="0.35" stroke-width="1.2" />
  <!-- Glowing amber hazard blinkers -->
  <circle cx="64" cy="154" r="5" fill="#d98a2b" />
  <circle cx="64" cy="154" r="12" fill="#d98a2b" fill-opacity="0.28" />
  <circle cx="295" cy="152" r="5" fill="#d98a2b" />
  <circle cx="295" cy="152" r="12" fill="#d98a2b" fill-opacity="0.28" />
  <!-- Wheels -->
  <g>
    <circle cx="114" cy="178" r="20" fill="#181416" />
    <circle cx="114" cy="178" r="10" fill="#dcd2bf" />
    <circle cx="246" cy="178" r="20" fill="#181416" />
    <circle cx="246" cy="178" r="10" fill="#dcd2bf" />
  </g>
  <!-- Torn missing-flyer corner pinned at top right -->
  <path d="M294,28 L334,28 L334,76 L300,76 L294,68 Z" fill="#f7eedb" stroke="#a83238" stroke-width="1.3" />
  <circle cx="314" cy="34" r="2.2" fill="#a83238" />
  <path d="M302,46 L326,46 M302,54 L322,54 M302,62 L318,62" stroke="#1b1618" stroke-width="1.2" />
      `,
      [
        [46, 148, 1.8, '#d98a2b'],
        [312, 162, 1.9, '#d98a2b'],
        [152, 224, 1.6],
        [242, 54, 1.4, '#578c96'],
      ],
    ),
  },
  {
    id: 'sketch_lighthouse_beam',
    act: 3,
    title: 'Point Break Lighthouse',
    subtitle: 'Red & Cream Tower Cutting Through Storm Fog',
    peytonNote:
      'Every kid born on this coast learns to time their secrets by the sweep of that lantern—three seconds of gold, seven seconds of dark.',
    svgMarkup: frameSketch(
      'lighthouse-beam',
      `
  <!-- Sweeping pale golden beam across sky -->
  <polygon points="154,66 26,34 26,112" fill="#d98a2b" fill-opacity="0.22" />
  <polygon points="168,66 338,44 338,94" fill="#d98a2b" fill-opacity="0.16" />
  <!-- Storm clouds & cross-hatched sky -->
  <path d="M30,44 Q64,30 96,44 Q124,34 150,48" fill="none" stroke="#2c2528" stroke-opacity="0.4" stroke-width="1.8" />
  <path d="M214,46 Q252,30 288,46 Q314,38 336,52" fill="none" stroke="#2c2528" stroke-opacity="0.4" stroke-width="1.8" />
  <!-- Rocky headland cliff -->
  <path d="M108,236 L124,186 L196,184 L218,214 L256,236 Z" fill="#2b2426" fill-opacity="0.65" stroke="#151214" stroke-width="2" />
  <!-- Lighthouse striped tower -->
  <polygon points="146,186 154,84 178,84 186,186" fill="#f3ead8" stroke="#151214" stroke-width="2.1" />
  <polygon points="150,148 182,148 184,168 148,168" fill="#a83238" fill-opacity="0.82" />
  <polygon points="152,108 180,108 181,128 151,128" fill="#a83238" fill-opacity="0.82" />
  <!-- Gallery rail & lantern room -->
  <rect x="148" y="78" width="36" height="6" fill="#1b1618" />
  <rect x="154" y="58" width="24" height="20" fill="#f7e2a8" fill-opacity="0.72" stroke="#1b1618" stroke-width="1.8" />
  <polygon points="150,58 166,42 182,58" fill="#1b1618" />
  <!-- Churning dark waves at base -->
  <g stroke="#1f2f38" stroke-width="1.8" fill="none" stroke-linecap="round">
    <path d="M24,218 Q54,206 84,218 T144,218" />
    <path d="M222,222 Q256,210 290,222 T340,222" />
    <path d="M36,232 Q74,222 112,232" stroke-opacity="0.6" />
  </g>
      `,
      [
        [68, 72, 1.8, '#d98a2b'],
        [292, 74, 1.6, '#d98a2b'],
        [98, 204, 1.7],
        [264, 208, 1.5],
      ],
    ),
  },
  {
    id: 'sketch_red_darkroom',
    act: 4,
    title: 'KPINE 91.7 Red Darkroom',
    subtitle: 'Safelight Glow, Contact Sheets & Julian Cross’s Vault',
    peytonNote:
      'Everything in Julian Cross’s back studio is bathed in darkroom crimson so you forget how long you’ve been breathing chemical air. Hanging from that twine were unprinted shots of Mom’s 1989 session—never credited, never released.',
    svgMarkup: frameSketch(
      'red-darkroom',
      `
  <!-- Crimson safelight wash -->
  <rect x="20" y="20" width="320" height="220" fill="#a83238" fill-opacity="0.14" />
  <circle cx="180" cy="54" r="54" fill="#a83238" fill-opacity="0.22" />
  <!-- Hanging safelight bulb -->
  <path d="M180,16 L180,44" stroke="#1b1618" stroke-width="2" />
  <circle cx="180" cy="54" r="10" fill="#c93b42" stroke="#1b1618" stroke-width="1.6" />
  <!-- Clothesline twine across room -->
  <path d="M26,96 Q180,118 334,92" fill="none" stroke="#1b1618" stroke-width="1.7" />
  <!-- 4 hanging darkroom prints / negative strips -->
  <g stroke="#1b1618" stroke-width="1.6">
    <rect x="58" y="100" width="44" height="56" fill="#2a1c1e" transform="rotate(-4 80 128)" />
    <rect x="64" y="106" width="32" height="36" fill="#d98a2b" fill-opacity="0.28" transform="rotate(-4 80 128)" />
    <rect x="122" y="106" width="44" height="56" fill="#2a1c1e" transform="rotate(2 144 134)" />
    <path d="M132,148 L144,118 L156,148" fill="none" stroke="#f3ead8" stroke-opacity="0.6" />
    <rect x="192" y="106" width="44" height="56" fill="#2a1c1e" transform="rotate(-2 214 134)" />
    <circle cx="214" cy="128" r="11" fill="none" stroke="#a83238" stroke-width="1.5" />
    <rect x="258" y="96" width="44" height="56" fill="#2a1c1e" transform="rotate(5 280 124)" />
    <path d="M266,112 L294,132 M266,132 L294,112" stroke="#a83238" stroke-width="1.8" />
  </g>
  <!-- Darkroom developing trays on counter -->
  <path d="M36,204 L324,204" stroke="#1b1618" stroke-width="2.2" />
  <polygon points="56,204 70,188 148,188 158,204" fill="#231c1e" fill-opacity="0.72" stroke="#151214" stroke-width="1.5" />
  <polygon points="196,204 208,188 288,188 298,204" fill="#a83238" fill-opacity="0.45" stroke="#151214" stroke-width="1.5" />
  <!-- Cross-hatching shadows underneath table -->
  <g stroke="#1b1618" stroke-opacity="0.32" stroke-width="1">
    <path d="M46,214 L314,214 M58,224 L302,224 M74,234 L286,234" />
  </g>
      `,
      [
        [108, 72, 1.8, '#a83238'],
        [252, 68, 1.6, '#a83238'],
        [176, 178, 2.0, '#a83238'],
        [44, 224, 1.5],
      ],
    ),
  },
  {
    id: 'sketch_cassette_ribbons',
    act: 4,
    title: 'Spliced Cassette Ribbons',
    subtitle: 'Unspooled Magnetic Tape & Razor Block',
    peytonNote:
      'A tenth of a millimeter of brown magnetic ribbon holds an entire dead woman’s voice. One wrong cut and it’s static forever; one steady splice and you hear what they buried.',
    svgMarkup: frameSketch(
      'cassette-ribbons',
      `
  <!-- Cassette shell tilted center-left -->
  <g transform="rotate(-8 134 118)">
    <rect x="64" y="76" width="140" height="86" rx="6" fill="#231d20" fill-opacity="0.9" stroke="#120f11" stroke-width="2" />
    <rect x="78" y="86" width="112" height="44" rx="2" fill="#f1e4ca" stroke="#1b1618" stroke-width="1.2" />
    <path d="M84,96 L184,96" stroke="#a83238" stroke-width="2.2" />
    <text x="134" y="94" text-anchor="middle" fill="#1b1618" font-family="Courier New, monospace" font-size="8" font-weight="bold">OCT 14 // MASTER</text>
    <!-- Cassette spools -->
    <rect x="94" y="104" width="80" height="20" rx="10" fill="#191517" />
    <circle cx="110" cy="114" r="7" fill="#f3ead8" stroke="#191517" stroke-width="1.5" />
    <circle cx="158" cy="114" r="7" fill="#f3ead8" stroke="#191517" stroke-width="1.5" />
    <polygon points="84,162 94,146 174,146 184,162" fill="#151214" />
  </g>
  <!-- Flowing unspooled magnetic tape loops -->
  <path d="M138,162 C132,208 214,224 246,184 C272,152 214,124 252,90 C282,64 324,84 316,128 C308,170 258,204 316,226"
        fill="none" stroke="#422a23" stroke-width="2.6" stroke-linecap="round" />
  <path d="M126,163 C112,220 202,240 254,196 C294,162 232,126 268,94"
        fill="none" stroke="#1b1618" stroke-width="1.4" stroke-opacity="0.65" />
  <!-- Splice block & angled tape scissors -->
  <rect x="242" y="168" width="48" height="16" rx="2" fill="#d98a2b" fill-opacity="0.45" stroke="#1b1618" stroke-width="1.5" />
  <path d="M266,164 L266,188" stroke="#a83238" stroke-width="2" />
  <g stroke="#1b1618" stroke-width="2" fill="none">
    <circle cx="294" cy="54" r="7" />
    <circle cx="312" cy="64" r="7" />
    <path d="M298,60 L268,86 M306,66 L262,74" />
  </g>
      `,
      [
        [44, 184, 1.8],
        [208, 60, 1.5, '#a83238'],
        [292, 212, 1.9, '#d98a2b'],
        [98, 224, 1.4],
      ],
    ),
  },
  {
    id: 'sketch_memory_corridor',
    act: 5,
    title: 'The Memory Corridor',
    subtitle: 'Floating Tape Reels & Amber Doorways Between Times',
    peytonNote:
      'Every time I hit rewind, the hallway grows another door. Behind some of them Mara is still laughing on the pier; behind others Mom is counting four beats before the tape stops.',
    svgMarkup: frameSketch(
      'memory-corridor',
      `
  <!-- Converging perspective corridor frames -->
  <g stroke="#1c1719" fill="none">
    <rect x="36" y="28" width="288" height="204" stroke-width="1.6" stroke-opacity="0.5" />
    <rect x="74" y="52" width="212" height="156" stroke-width="1.8" stroke-opacity="0.65" />
    <rect x="112" y="76" width="136" height="108" stroke-width="2" stroke-opacity="0.82" />
    <rect x="148" y="98" width="64" height="64" fill="#d98a2b" fill-opacity="0.22" stroke-width="2.2" />
    <!-- Perspective lines -->
    <path d="M36,28 L148,98 M324,28 L212,98 M36,232 L148,162 M324,232 L212,162" stroke-opacity="0.48" stroke-width="1.3" />
  </g>
  <!-- Floating reel-to-reel spools along corridor -->
  <g stroke="#1b1618" stroke-width="1.5">
    <circle cx="94" cy="96" r="14" fill="#231d20" fill-opacity="0.72" />
    <circle cx="94" cy="96" r="4" fill="#f3ead8" />
    <circle cx="268" cy="144" r="16" fill="#231d20" fill-opacity="0.72" />
    <circle cx="268" cy="144" r="5" fill="#f3ead8" />
    <circle cx="128" cy="176" r="10" fill="#a83238" fill-opacity="0.7" />
  </g>
  <!-- Glowing cyan rewind spiral & amber dust motes -->
  <path d="M180,116 A16,16 0 1,1 166,136" fill="none" stroke="#5bc0cb" stroke-width="2.2" />
  <polygon points="164,132 162,142 172,139" fill="#5bc0cb" />
  <circle cx="174" cy="108" r="2.2" fill="#d98a2b" />
  <circle cx="192" cy="144" r="2" fill="#d98a2b" />
  <circle cx="144" cy="130" r="2.4" fill="#5bc0cb" />
  <circle cx="222" cy="116" r="2" fill="#d98a2b" />
  <!-- Footsteps silhouette heading toward light -->
  <path d="M166,222 L176,192 L184,192 L194,222" fill="#1b1618" fill-opacity="0.45" />
      `,
      [
        [56, 134, 1.5, '#5bc0cb'],
        [304, 88, 1.8, '#d98a2b'],
        [180, 74, 1.4],
        [244, 212, 1.6],
      ],
    ),
  },
  {
    id: 'sketch_rooftop_storm',
    act: 5,
    title: 'The Static Room Rooftop',
    subtitle: 'FM Repeater Mast, Jagged Lightning & Coastal Squall',
    peytonNote:
      'Up on the tar-paper roof above Pinehaven Harbor, the wind tastes like pine needles and ozone. One lever cuts the signal to dead air; the other throws our B-side across forty miles of car stereos.',
    svgMarkup: frameSketch(
      'rooftop-storm',
      `
  <!-- Storm sky wash & lightning bolts -->
  <rect x="18" y="20" width="324" height="172" fill="#232c36" fill-opacity="0.16" />
  <path d="M84,24 L68,66 L86,70 L60,118" fill="none" stroke="#5bc0cb" stroke-width="2.4" stroke-linejoin="round" />
  <path d="M276,22 L292,58 L274,64 L298,104" fill="none" stroke="#d98a2b" stroke-width="2.2" stroke-linejoin="round" />
  <!-- Radio transmitter lattice tower -->
  <g stroke="#1b1618" stroke-width="2" fill="none">
    <path d="M180,34 L152,192 M180,34 L208,192" />
    <path d="M172,72 L188,72 M166,106 L194,106 M160,142 L200,142 M154,176 L206,176" />
    <path d="M172,72 L194,106 M188,72 L166,106 M166,106 L200,142 M194,106 L160,142 M160,142 L206,176 M200,142 L154,176" stroke-width="1.3" />
  </g>
  <!-- Red beacon & broadcast waves -->
  <circle cx="180" cy="32" r="5" fill="#a83238" />
  <circle cx="180" cy="32" r="12" fill="#a83238" fill-opacity="0.28" />
  <g stroke="#a83238" stroke-opacity="0.6" stroke-width="1.4" fill="none">
    <path d="M158,24 A24,24 0 0,0 158,44" />
    <path d="M202,24 A24,24 0 0,1 202,44" />
    <path d="M146,16 A36,36 0 0,0 146,52" stroke-opacity="0.38" />
    <path d="M214,16 A36,36 0 0,1 214,52" stroke-opacity="0.38" />
  </g>
  <!-- Rooftop parapet & wet gravel -->
  <rect x="28" y="192" width="304" height="36" fill="#231e21" fill-opacity="0.72" stroke="#120f11" stroke-width="2" />
  <path d="M44,192 L44,174 L118,174 L118,192" fill="#2c2528" fill-opacity="0.55" stroke="#151214" stroke-width="1.6" />
  <!-- Rain slashes -->
  <g stroke="#293842" stroke-opacity="0.45" stroke-width="1.1">
    <path d="M42,56 L30,92 M122,48 L110,84 M236,52 L224,90 M322,68 L310,104" />
  </g>
      `,
      [
        [104, 146, 1.8, '#5bc0cb'],
        [258, 152, 1.8, '#d98a2b'],
        [180, 212, 1.6],
        [48, 128, 1.4],
      ],
    ),
  },
  {
    id: 'sketch_b_side_forever',
    act: 5,
    title: 'Play the B-Side',
    subtitle: 'Dawn Turntable, Dropped Needle & Open Horizon',
    peytonNote:
      'People leave. Tapes wear thin. But some songs were never meant to stay locked inside a bedroom wall. Drop the needle, let the B-side spin, and see who’s still listening at sunrise.',
    svgMarkup: frameSketch(
      'b-side-forever',
      `
  <!-- Dawn horizon wash & rising sun arcs -->
  <path d="M24,132 L336,132" stroke="#1b1618" stroke-opacity="0.55" stroke-width="1.5" />
  <circle cx="180" cy="132" r="56" fill="#d98a2b" fill-opacity="0.24" />
  <path d="M112,132 A68,68 0 0,1 248,132" fill="none" stroke="#d98a2b" stroke-width="1.5" stroke-dasharray="5 4" />
  <!-- Open-air turntable deck in foreground -->
  <rect x="66" y="138" width="228" height="86" rx="5" fill="#e6d7bd" stroke="#1b1618" stroke-width="2.2" />
  <!-- Spinning vinyl record -->
  <circle cx="158" cy="181" r="54" fill="#1b1618" stroke="#100d0f" stroke-width="2" />
  <circle cx="158" cy="181" r="42" fill="none" stroke="#f3ead8" stroke-opacity="0.22" stroke-width="1" />
  <circle cx="158" cy="181" r="32" fill="none" stroke="#f3ead8" stroke-opacity="0.22" stroke-width="1" />
  <circle cx="158" cy="181" r="18" fill="#a83238" fill-opacity="0.88" />
  <circle cx="158" cy="181" r="4" fill="#f3ead8" />
  <!-- Tonearm dropped onto the B-side -->
  <circle cx="258" cy="158" r="11" fill="#322b2e" stroke="#1b1618" stroke-width="1.5" />
  <path d="M258,158 L224,196 L198,196" fill="none" stroke="#1b1618" stroke-width="3.6" stroke-linecap="round" />
  <circle cx="196" cy="196" r="3" fill="#d98a2b" />
  <!-- Delicate charcoal wings lifting above turntable -->
  <g stroke="#231c1f" stroke-opacity="0.55" stroke-linecap="round" fill="none">
    <path d="M126,96 C98,74 72,64 52,66" stroke-width="3" />
    <path d="M132,104 C104,88 80,84 62,88" stroke-width="2.2" />
    <path d="M234,96 C262,74 288,64 308,66" stroke-width="3" />
    <path d="M228,104 C256,88 280,84 298,88" stroke-width="2.2" />
  </g>
  <text x="180" y="242" text-anchor="middle" fill="#1e1719" font-family="Courier New, monospace" font-size="11" letter-spacing="1.8">SIDE B // PLAY IT THROUGH</text>
      `,
      [
        [92, 54, 1.6, '#d98a2b'],
        [268, 52, 1.6, '#d98a2b'],
        [52, 206, 1.7],
        [308, 204, 1.7, '#a83238'],
      ],
    ),
  },
];
