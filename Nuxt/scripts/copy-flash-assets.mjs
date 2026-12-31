import { cpSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const scriptDirectory = dirname(fileURLToPath(import.meta.url))
const repositoryRoot = resolve(scriptDirectory, '..', '..')
const sourceDirectory = resolve(repositoryRoot, 'Source Flash', 'FlashSV1')
const destinationDirectory = resolve(scriptDirectory, '..', 'public', 'flash')

if (!existsSync(join(sourceDirectory, 'Loading.swf'))) {
  throw new Error(`Original Flash asset directory is missing or incomplete: ${sourceDirectory}`)
}

mkdirSync(dirname(destinationDirectory), { recursive: true })
rmSync(destinationDirectory, { recursive: true, force: true })

cpSync(sourceDirectory, destinationDirectory, {
  recursive: true,
  filter(sourcePath) {
    const relativePath = relative(sourceDirectory, sourcePath).split(sep).join('/')
    if (!relativePath) return true

    // The checked-in config.xml contains localhost development URLs.
    // The runtime config must be supplied separately through NUXT_GAME_CONFIG_URL.
    if (relativePath === 'config.xml' || relativePath === 'config.xml.bak') return false
    if (relativePath.split('/').some((segment) => segment.endsWith('.bak'))) return false
    return true
  },
})

const requiredAssets = [
  'Loading.swf',
  'DDT_Loading.swf',
  'Launcher.swf',
  'ui/vietnam/xml/xml.png',
]
for (const asset of requiredAssets) {
  if (!existsSync(join(destinationDirectory, asset))) {
    throw new Error(`Required original Flash asset was not copied: ${asset}`)
  }
}

function countFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).reduce((count, entry) => {
    const path = join(directory, entry.name)
    return count + (entry.isDirectory() ? countFiles(path) : 1)
  }, 0)
}

console.log(`Copied ${countFiles(destinationDirectory)} original Flash assets to Nuxt/public/flash (runtime config.xml excluded).`)
