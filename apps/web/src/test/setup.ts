import '@testing-library/jest-dom/vitest'
import { vi } from 'vitest'

/* jsdom has no wasm fetch and no 2D canvas, so pages that mount a Rive moment
   get a runtime that never finishes loading and keep their fallbacks. Tests of
   the moment hooks mock the loader themselves */
vi.mock('@/lib/rive/runtime', () => ({
  Rive: class {
    cleanup() {}
  },
  Layout: class {},
  Fit: { Contain: 'contain', Cover: 'cover' },
}))
