# ADR-005: App-wide THPS 1-2 art direction

## Status
Accepted

### Design iteration, 2026-09-15

The next design pass covers the whole app: landing, editor, About and Scan.
Compare app-wide hierarchy, navigation and responsive controls within the existing
climbing/skate identity.

App study A, Gym poster, is the selected direction: expressive framing, poster type
and tactile controls across the app. Color studies kept layout, typography and scene
colors fixed so the palette could be judged on its own.
Cream paper is the selected palette: matching cream pages and surfaces, deep blue
text and actions. Use the light theme for new visitors and preserve saved theme
preferences. Keep dark and system choices available across the app.

Surface refinement, 2026-09-17: choose B, Matching cream, replacing the pale blue
control panels with the page's cream. Keep blue text and selected controls.

Acceptance criteria for the rollout:

- Landing, About and Scan share navigation and a reachable theme control. The
  editor keeps compact navigation suited to the canvas.
- Preserve the poster type, hard borders, shoe scene and asset credits.
- Use the same semantic colors on every page. Selected tools use the action color;
  material swatches remain distinct from selection.
- On narrow screens, editor actions, tools and selection controls remain reachable
  without horizontal page scrolling or covering the entire wall.
- Keep save/load, placement, shaping and undo behavior working through the restyle.
- Describe generation and Scan as future work; do not present dead actions as
  available tools.
- Verify both themes, keyboard navigation and saved theme preference in the browser.

Implemented 2026-09-17 across the four pages, with shared navigation and compact
mobile editor controls. UI colors and scene lighting now have separate tokens.
Browser validation covered saved theme choice, mobile file-menu keyboard access,
wall save/reload and failed-save retry, plus bend undo/redo and reload.
This palette supersedes the earlier dark-first chrome decisions below.

Wall study B now supplies thin dark panel contours, a pink selected edge and a
sky depth cue from the original section to its shaped front. This treatment is
implemented alongside local prows and recesses (ADR-014).

Amended 2026-09-25: the sky depth cue is removed. On a selected prow or recess
it read as a stray line across the panel rather than as depth.

## Context

The /scan teaser piloted a Tony Hawk's Pro Skater-inspired treatment (Anton poster
type with hard offset shadows, sticker cards, tape crosses, ticker tape) and it fits
the product: climbing gym culture and early-2000s skate culture share the same visual
language. The rest of the app still has the quieter Resend-like look from V0. Decided
2026-08-11: the whole app adopts the direction.

## Decision

THPS 1-2 grunge is the app-wide art direction. Concretely:

- **Reference**: stickers, climbing tape, spray stencils, torn paper, condensed poster
  type with hard offset shadows. Not THPS 3/4 neon-chrome, not THUG graffiti.
- **Themes**: both palettes stay, dark-first. Poster-on-black dark, zine-paper light.
- **Type**: Anton for posters and stamps, Clash Display for UI headings (replaces
  Space Grotesk), Satoshi for body, JetBrains Mono for data.
- **Palette** (amended 2026-08-17 evening, final): the deep-water blue set is
  restored and the accents become pastels. Two detours are recorded below and
  both are rejected: graphite chrome read as bleak, and a white/silver posh
  direction fought the THPS language on every other page, which is what made
  the app stop looking like one product. The art direction itself was never the
  problem. Sky `#87CEFA` leads interaction and marks the selected state, pink
  `#FFB6C1` marks attention, mint `#98FB98` means success; on deep-water blue
  each clears 5.5-9:1 as text and 12-15.6:1 as a fill carrying ink text, so one
  set covers both jobs. Borders lift to `#6B8EAB` for 3.35:1 against the
  background. On the light theme the same three need their deep siblings
  (`#C2185B`, `#0B6FB4`, `#1B7F4B`), since pastels on white are 1.3-1.7:1.
- **Palette** (rejected detour, 2026-08-17): graphite chrome with a chalk primary. Deep-water blue behind a sand-coloured
  wall read as sea and beach once the wall filled the viewport, and the beige
  primary never read as "selected" because it looked like another material
  sample. New roles: `#14161A` graphite background, `#1E2229` surfaces,
  `#6B7480` borders, `#9BA5B0` muted text, `#FAFAFA` chalk primary with ink
  text; light theme is `#F5F4F2` paper with an ink primary. The wall itself
  moves from `#E8D5B7` sand to `#CFC5B4` birch, which is closer to real
  plywood. Full matrix passes AA: chalk on graphite 17.35:1, muted on graphite
  7.25:1, ink on chalk 18.97:1, muted on paper 5.47:1.
- **Palette** (amended 2026-08-12, superseded by the graphite set above): an
  industrial set replaces hot orange after a day of use showed the orange caused
  eye strain, and corrected contrast math put orange display text on light at
  2.97:1, under the 3:1 large-text bar. New roles: `#1B3C53` deep-water background
  (dark), `#234C6A` steel surfaces, `#456882` slate accents and borders, `#D2C1B6`
  chalk-beige primary with ink text on dark; light theme flips primary to
  deep-water with white text on `#F2EDE7` paper. Full matrix passes 4.5:1.
- **Palette (original, superseded)**: primary becomes a hot orange. WCAG AA
  constraint: orange is a fill with near-black text on it, or large display type
  on dark backgrounds. It never colors body text and never carries small text on
  light backgrounds.
- **Primitives**: Button, inputs, and panels are restyled directly (2px borders,
  hard offset shadows, condensed labels) so every surface inherits.
- **Editor**: full treatment on the chrome. In-canvas THPS is HUD feedback plus,
  since the 2026-08-12 scene spike, an optional cel-shaded render style: toon
  materials with hard luminance bands and inverted-hull ink outlines on holds and
  wall, No More Heroes-style. `SCENE_STYLE` in `sceneStyleConfig.ts` flips between
  'toon' (default) and 'standard' (PBR three-point rig) in one line. This
  supersedes the original wall-stays-realistic note; the Scan pillar's detection
  quality never depended on the editor's render style. The planned "BLOCKED" stamp
  on collision was dropped 2026-08-14: the holds already turn red on a rejected
  placement, and a slam-in stamp on every refused click wears out fast. A banner on
  route generation stays planned for when generation exists.
- **Texture and motion**: static print texture (grain, halftone, torn edges). Motion
  only at entrances, hovers, and HUD stamps; prefers-reduced-motion respected; no
  ambient animation competing with the editor's frame budget.
- **Copy**: light climbing/skate voice at key moments (headlines, CTAs, stamps) in
  all three locales; body copy stays plain.
- **Landing**: the shoe scene stays; the poster treatment happens around it.
- **Rollout**: tokens and primitives first with WCAG checks on both themes, then
  landing, about, editor, and HUD as separate browser-verified increments.

Out of scope: a points/combo scoring system (a rules feature, needs its own shaping
session before any "+50" style feedback exists), spray-paint marks on the wall
texture, THPS 3/4 chrome elements.

## Consequences

- The Space Grotesk heading font is retired, which also resolves the standing
  design-hook finding against it.
- The app looks mixed for a short stretch of commits during the page-by-page rollout.
- The hot orange primary constrains component design: any small text sits on
  neutral surfaces, orange works as blocks and stamps.
- Collision and generation feedback gain a HUD layer; score-like feedback stays
  blocked on the future points shaping.
- The /scan teaser stops being a special case and becomes the reference
  implementation for the rest of the app.

## Amendment, 2026-08-20: the gym look

Tried at the request that the editor read like a real gym rather than a blue void,
and that the plywood tone show up beyond the wall. Recorded here to be judged
rather than settled: it is one browser pass, not a decision.

- **The scene backdrop is a room per theme**, a gradient top to bottom: deep
  water in the dark theme, a gym's white wall fading to its floor in the light
  one. The wall keeps its silhouette against either through the ink outline
  rather than through a contrasting backdrop. Both ends live in `colors.ts`
  keyed by theme, because the scene has no stylesheet to read a token from, and
  the fade an unfocused panel takes reads from the same pair.
- **Panels start painted**, a warm white (#F6F4F0), rather than raw plywood. Most
  gyms paint every panel; plywood stays a swatch away.
- **Sand is a token** (`--sand`, the plywood tone, ink text on it at 13.9:1) and
  the editor's selected chip uses it, so the chrome is warm where the wall is.
- **Tone mapping is off** and the cel ramp's floor is raised (95 to 165 of 255).
  Both follow from painting the panels white: the filmic curve rolls the top of
  the range off, and on the old ramp a lit white wall landed in the middle band,
  which is grey. The rig's fill and key came down to match (0.62/2.0 to
  0.45/1.1).

### Settled, 2026-08-21: the wall is the brightest thing in frame

Both halves, as the amendment guessed. A flat panel now renders #E3E1DE against a
room running #BBC0C5 to #9CA3AA, so the wall reads as the white surface and the
room as the space around it.

Measuring it first is what made the fix small. Painting the panel pure red came
back flat red with no white in it, which says the front face gets essentially
nothing from the key: it is raked off the panel normal so that holds cast shadows
across the wall instead of under themselves. So the fill is the wall's light, and
raising it (0.45 to 1.7, the response being compressive) is what paints the wall.
The cel ramp is not the lever it looked like: moving its floor from 165 to 205
changed the wall by two values, because the front face is not shaded by the ramp.

The room's light theme comes down to meet it (#FCFCFB to #D9DCDF at the top,
#AEB4BA to #99A1A8 at the floor), which is what keeps the separation at the top
edge where the wall meets the brightest part of the backdrop.

The cost, as expected: a panel's angle no longer reads from its own shading, since
a fill that bright flattens the bands across the whole wall. What still says
"overhang" is the cast shadow, the seam's ink line, and perspective. A hold's own
shading and its contact shadow survive (a cast shadow lands 28 values below the
panel it falls on). The focus dim still separates panels, checked on a two-panel
wall at 30 degrees.
