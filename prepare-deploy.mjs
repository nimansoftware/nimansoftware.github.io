import { copyFileSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'fs'
import { dirname, join } from 'path'

const output = '.deploy'
const site = 'https://nimansoftware.com/'
const extraFiles = ['404.html', 'robots.txt', 'sitemap.xml']

function publicPaths() {
  const xml = readFileSync('sitemap.xml', 'utf8')
  return [...xml.matchAll(/<loc>https:\/\/nimansoftware\.com\/([^<]*)<\/loc>/g)].map((match) => match[1] || 'index.html')
}

function assertPublicFile(path) {
  if (!path || path.startsWith('/') || path.includes('..') || path.includes('\\')) throw new Error(`unsafe public artifact path: ${path}`)
  if (!statSync(path, { throwIfNoEntry: false })?.isFile()) throw new Error(`missing public artifact: ${path}`)
}

function copyPublicFile(path) {
  assertPublicFile(path)
  const target = join(output, path)
  mkdirSync(dirname(target), { recursive: true })
  copyFileSync(path, target)
}

function countFiles(directory) {
  let count = 0
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name)
    count += entry.isDirectory() ? countFiles(path) : 1
  }
  return count
}

function listFiles(directory) {
  const files = []
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name)
    if (entry.isDirectory()) files.push(...listFiles(path))
    else files.push(path)
  }
  return files.sort()
}

function publicAssetManifest() {
  const assets = readFileSync('public-assets.txt', 'utf8')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'))
  const duplicates = assets.filter((path, index) => assets.indexOf(path) !== index)
  if (duplicates.length) throw new Error(`duplicate public asset manifest entries: ${[...new Set(duplicates)].join(', ')}`)
  for (const path of assets) {
    if (!path.startsWith('assets/') || path.startsWith('/') || path.includes('..') || path.includes('\\')) throw new Error(`unsafe public asset manifest path: ${path}`)
  }

  const diskAssets = listFiles('assets')
  const manifestSet = new Set(assets)
  const diskSet = new Set(diskAssets)
  const unlisted = diskAssets.filter((path) => !manifestSet.has(path))
  const missing = assets.filter((path) => !diskSet.has(path))
  if (unlisted.length || missing.length) {
    const problems = []
    if (unlisted.length) problems.push(`files under assets/ missing from public-assets.txt:\n${unlisted.map((path) => `  ${path}`).join('\n')}`)
    if (missing.length) problems.push(`public-assets.txt entries missing on disk:\n${missing.map((path) => `  ${path}`).join('\n')}`)
    throw new Error(`public asset manifest is not exact. Every file under assets/ is public; move draft assets outside assets/ or intentionally list them for publication.\n${problems.join('\n')}`)
  }
  return assets
}

rmSync(output, { recursive: true, force: true })
mkdirSync(output, { recursive: true })

const pages = publicPaths()
for (const path of new Set([...pages, ...extraFiles])) copyPublicFile(path)
for (const path of publicAssetManifest()) copyPublicFile(path)

const files = countFiles(output)
if (!statSync(join(output, 'index.html'), { throwIfNoEntry: false })?.isFile()) throw new Error('deploy artifact is missing index.html')
if (!statSync(join(output, '404.html'), { throwIfNoEntry: false })?.isFile()) throw new Error('deploy artifact is missing 404.html')
if (statSync(join(output, 'CNAME'), { throwIfNoEntry: false })) throw new Error('deploy artifact contains GitHub Pages CNAME file')
if (statSync(join(output, 'README.md'), { throwIfNoEntry: false })) throw new Error('deploy artifact contains README.md')
console.log(`prepared ${files} public files in ${output} from ${site}`)
