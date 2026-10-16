# Landing hero: the contract for the hand-drawn file

The landing hero is drawn and animated by hand in the Rive editor (ADR-016). The
app is built against this contract, so the file can land at any time and play
without code changes. Until it lands, the card shows a placeholder that is plainly
a placeholder, never a generated option.

## Where it plays

`pages/landing/components/Hero.tsx`, inside the tilted trading-card frame that
holds the shoe scene today: `aspect-[6/5]`, up to 576px wide, `bg-card`, a 2px ink
border and an 8px hard ink shadow. The file replaces the scene inside the frame;
the frame, the tape and the title stay HTML.

## The file

| | |
|---|---|
| Artboard | `Hero`, 960 x 800 (6:5, the card's ratio) |
| Fit | Contain, centred |
| State machine | `Hero` |
| View model | `HeroVM`, bound to the artboard |
| Drop path | `design/rive/hero/hero.riv`, with the `.rev` beside it; the app serves a copy at `apps/web/public/rive/hero.riv` |
| Size | Under 50 KB |
| Scripts | None. A Luau script would need a signed `--publish` build to run on the web |
| Text | None. The title and copy stay in HTML so they translate |

## Inputs

| Name | Type | What the app does with it | What the file must do |
|---|---|---|---|
| `enter` | trigger | Fires once when the card scrolls into view, unless reduced motion is on | Play the build-up into the finished picture, in 1.2s or less |
| `hover` | boolean | True while the pointer is over the card | A small lift, at most 3% scale or 6px of travel, eased over 200ms both ways |
| `reduceMotion` | boolean | Follows the system setting live | Show the finished picture and keep it still: no `enter`, no hover travel, no idle loop |

The resting state is the finished picture. Before `enter` fires, and with
`reduceMotion` on, the card must look complete: the page is judged by its first
still frame. An idle loop is allowed only if it stops under `reduceMotion` and stays
below 2% of the artboard in travel.

## Sizes and grounds

- Smallest size: 342px wide, on a 390px phone after the page gutters and the
  card's inset. At that size the artboard draws at 0.36x, so strokes need 6
  artboard units or more to stay at 2px, and the smallest shape that must read
  should be 40 units or more.
- Light page: the card is `#F6F0E4`. Dark page: the card is `#31586E`. The file
  cannot know which, so it carries its own plate or uses ink `#183F57` only on
  light fills. Anything that must be seen needs 3:1 against both cards, or sits on
  a plate of its own.
- Palette: ink `#183F57`, cream `#FAF3E7`, paper `#F6F0E4`, sand `#E8D5B7`, steel
  `#214F6B`, sky `#B5D9EC`, and the hold colours from `lib/colors.ts` (jug
  `#25E712`, crimp `#C1121C`, sloper `#2874B2`, pinch `#E75B12`, pocket `#904684`,
  volume `#7D7F7D`).
- Motion: durations and easing from the motion tokens (ADR-017): 150, 200, 350 and
  700ms, `cubic-bezier(0.4, 0, 0.2, 1)` in and `cubic-bezier(0.11, 0, 0.5, 0)` out.
  No spring that visibly wobbles.

## Generated options

`gen_moments.py` builds three hero options to this same contract (HeroRoute,
HeroStickers, HeroProfile), so the hand-drawn file can be judged beside them in the
options page. They are for comparison only.
