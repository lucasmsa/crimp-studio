import fs from 'node:fs'
import path from 'node:path'
import * as THREE from 'three'
import { vi } from 'vitest'

const PUBLIC = path.resolve(__dirname, '../../../../../../public'), ORIGIN = 'http://models.test'

/** Lets the app's own loader read public/models, since no server runs under the tests */
export function serveModelsFromDisk() {
  THREE.DefaultLoadingManager.setURLModifier((url) => url.startsWith('/') ? ORIGIN + url : url)
  vi.stubGlobal('fetch', async (request: Request | string) => new Response(fs.readFileSync(PUBLIC + new URL(typeof request === 'string' ? request : request.url).pathname)))
}
