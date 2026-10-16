// Puts the Satoshi and Clash Display webfonts in apps/web/public/fonts/fontshare/ before dev and build.
//
// The ITF Free Font License allows self-hosting for our own site ("You may self-host the Font
// Software on your own servers or infrastructure for use on your own websites and applications")
// but not distributing the files "through another font website, font library, marketplace,
// repository", and this repository is public. So the files are fetched from Fontshare's own kit
// and git-ignored, never committed. The files are used exactly as shipped: the license forbids
// subsetting and format conversion.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const DEST = path.join(ROOT, 'apps/web/public/fonts/fontshare')

const KITS = [
  { slug: 'satoshi', dir: 'Satoshi_Complete', files: ['Satoshi-Regular.woff2', 'Satoshi-Medium.woff2', 'Satoshi-Bold.woff2'] },
  { slug: 'clash-display', dir: 'ClashDisplay_Complete', files: ['ClashDisplay-Medium.woff2', 'ClashDisplay-Semibold.woff2', 'ClashDisplay-Bold.woff2'] },
]

async function fetchKit(kit) {
  const res = await fetch(`https://api.fontshare.com/v2/fonts/download/${kit.slug}`)
  if (!res.ok) throw new Error(`Fontshare answered ${res.status} for ${kit.slug}`)
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), `fontshare-${kit.slug}-`))
  const zip = path.join(tmp, 'kit.zip')
  fs.writeFileSync(zip, Buffer.from(await res.arrayBuffer()))
  const entries = kit.files.map((f) => `${kit.dir}/Fonts/WEB/fonts/${f}`)
  execFileSync('unzip', ['-o', '-j', '-q', zip, ...entries, `${kit.dir}/License/FFL.txt`, '-d', tmp])
  for (const f of kit.files) fs.copyFileSync(path.join(tmp, f), path.join(DEST, f))
  fs.copyFileSync(path.join(tmp, 'FFL.txt'), path.join(DEST, 'FFL.txt'))
  fs.rmSync(tmp, { recursive: true, force: true })
}

fs.mkdirSync(DEST, { recursive: true })
const missing = KITS.filter((kit) => kit.files.some((f) => !fs.existsSync(path.join(DEST, f))))
for (const kit of missing) {
  await fetchKit(kit)
  console.log(`fonts: fetched ${kit.files.join(', ')}`)
}
