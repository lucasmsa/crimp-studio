/**
 * The Rive runtime, reached only through loadRiveRuntime's dynamic import so
 * no page pays for it until a moment appears (ADR-016). The wasm is bundled as
 * a hashed asset and served by the app, not fetched from Rive's CDN.
 */
import { Fit, Layout, Rive, RuntimeLoader } from '@rive-app/canvas'
import wasmUrl from '@rive-app/canvas/rive.wasm?url'

RuntimeLoader.setWasmUrl(wasmUrl)

export { Fit, Layout, Rive }
