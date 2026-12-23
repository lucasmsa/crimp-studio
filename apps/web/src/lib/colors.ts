/**
 * Design tokens for use in JavaScript/TypeScript contexts
 * (Three.js lights, inline styles, etc.)
 *
 * These mirror the CSS variables in index.css.
 * For Tailwind classes, always use semantic classes like `bg-primary`.
 */

export const colors = {
  // Cream paper chrome. These are the dark-theme accent values;
  // DOM controls resolve their theme through CSS.
  primary: '#B5D9EC',
  secondary: '#E8D8B8',
  accent: '#E8D8B8',

  success: '#98FB98',
  error: '#EF4444',

  dark: {
    background: '#24475C',
    surface: '#31586E',
    border: '#9BB0BD',
    text: '#FAF3E7',
    textMuted: '#C4D4DB',
  },

  light: {
    background: '#F6F0E4',
    surface: '#F6F0E4',
    border: '#71848F',
    text: '#183F57',
    textMuted: '#4E6978',
  },

  // Hold types - for wall editor
  /* What a hold is painted before anyone paints it. Every one of these is a
     value from HOLD_SWATCHES, so an unpainted hold always lights up a swatch and
     the rail's legend dot matches what is on the wall (ADR-008). The test in
     lib/__tests__/colors.test.ts is what keeps the two in step */
  holds: {
    jug: '#25E712',    // green
    crimp: '#C1121C',  // red
    sloper: '#2874B2', // blue
    pinch: '#E75B12',  // orange
    pocket: '#904684', // purple
    volume: '#7D7F7D', // grey
  },

  /* A problem shown on the wall: its holds take the problem's colour, every
     other hold this grey, which read as stepped back in the rendered layouts
     (2026-12-07). Tape is off-white masking tape with an ink outline */
  problem: {
    dimmedHold: '#5B6268',
    tape: '#F3EEE2',
    ink: '#183F57',
    /* The ring round the hold the climber figure reaches for next */
    nextHold: '#FFB6C1',
  },

  /* Fills for the hold card's family and finish glyphs. Each starts from its
     swatch (grey, blue, beech) and moves only in lightness until the glyph's
     outline clears 3:1 against it in every colour the outline takes: ink and
     cream text, on idle and selected buttons, in both themes. Only a narrow
     band of mid-tones clears both ink and cream, hence the shift */
  glyphs: {
    volume: '#878987', // grey swatch #7D7F7D
    hold: '#3A8ED3',   // blue swatch #2874B2
    wood: '#BA7B3A',   // beech swatch #D2A16E
  },

  // Wall editor canvas
  wall: {
    /* Panels start painted rather than raw: most gyms paint every panel, and
       plywood stays a swatch away */
    surface: '#F6F4F0',
    /* Scene lighting stays decoupled from brand tokens: the wall must look
       physically real regardless of art direction (ADR-005) */
    warmLight: '#FFDAB3',
  },

  // 3D scene (toon spike)
  scene: {
    // Keep the established scene lighting independent of the chrome palette.
    lighting: {
      key: '#87CEFA',
      fill: '#FFFFFF',
      rim: '#FFB6C1',
      ground: '#6B8EAB',
    },
    /* The editor wall's two-tone light (ADR-022): a warm key, and a cool fill of
       ambient plus a blue sky over a grey floor, so shade reads cool */
    wallLight: {
      key: '#FFE7C4',
      ambient: '#C9DCF2',
      sky: '#BCD3EF',
      ground: '#D8E0EA',
    },
    hinge: '#87CEFA',
    selection: '#FFB6C1',
    /* The room the wall stands in, per theme: deep water in the dark one, a
       gym's white wall fading to its floor in the light one. Both the canvas
       gradient and the fade an unfocused panel takes read from here */
    room: {
      dark: { top: '#23506E', bottom: '#102532' },
      light: { top: '#D9DCDF', bottom: '#99A1A8' },
    },
    outline: '#14242F', // ink outline hull for cel-shaded meshes
    /* A resize handle's face: white reads against every hold colour and volume
       finish, with the ink edge carrying it on the white wall (ADR-019) */
    handle: '#FFFFFF',
  },
} as const

// Type for color values
export type ColorToken = typeof colors
