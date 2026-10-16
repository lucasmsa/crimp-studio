# ADR-017: Motion runs on one token set beside the colours

## Status
Accepted; implemented on `motion/tokens` (2026-10-16).

## Context

The motion audit (`docs/features/motion-and-usability-audit.md`) counted three
spring settings, one exponential camera ease, a per-frame cord damping, three CSS
curves and one easeInQuad, each chosen where it was written. Two of sixteen
animations honoured reduced motion. The hold spring overshot 22%, the camera took
3.8s to settle, and rotation and a refused drop jumped in one frame.

## Decision

- Every duration, easing and spring lives in `apps/web/src/lib/motion.ts`, next
  to `colors.ts`, because the landing page, dialogs and the theme store use them
  as well as the editor. `CAMERA_EASE` in the editor's constants is gone rather
  than kept alongside.
- CSS reads the same easings from `index.css` (`--ease-standard`,
  `--ease-exit`, and the 200ms theme cross-fade). A test fails if the two
  disagree, and another fails any spring under a 0.72 damping ratio.
- Values: durations 150/200/350/700ms; spring.hold 300/26, spring.panel 90/18,
  spring.camera 220/32. The camera spring was picked from rendered options over
  the audit's 120/24.
- JS-driven springs share one integrator, `stepSpring`, substepped at 1/240s so a
  long frame cannot overshoot and 60 and 120 Hz move the same.
- Reduced motion is one hook, `usePrefersReducedMotion`. Under it travel stops
  (springs land at once, the camera jumps, the cord hangs straight) and colour
  that carries meaning stays (seam flash, blocking red, fades).
- The theme switch cross-fades the whole page through a view transition, with
  control transitions off until it lands, so no frame mixes the two themes.

## Consequences

New motion picks a token instead of a literal, and a fresh spring has to pass the
damping test to land. The CSS mirror is hand-kept, guarded by the test rather than
generated. Pages that animate in JS must read the reduced-motion hook themselves;
CSS-only motion uses Tailwind's `motion-reduce:` variant.
