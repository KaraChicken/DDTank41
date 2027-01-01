import { createHash } from 'node:crypto'
import { createServer } from 'node:http'
import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises'
import { extname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const scriptDir = resolve(fileURLToPath(new URL('.', import.meta.url)))
const repoRoot = resolve(scriptDir, '..', '..')
const flashRoot = join(repoRoot, 'Source Flash', 'FlashSV1')
const outputDir = join(repoRoot, 'Nuxt', 'test-results')
const reportPath = join(outputDir, 'ruffle-swf-load-report.json')
const ruffleScriptUrl = 'https://unpkg.com/@ruffle-rs/ruffle@0.8.0'
const perFileTimeoutMs = Number(process.env.RUFFLE_FILE_TIMEOUT_MS || 15000)

async function walk(directory) {
  const entries = await readdir(directory, { withFileTypes: true })
  const files = []
  for (const entry of entries) {
    const fullPath = join(directory, entry.name)
    if (entry.isDirectory()) files.push(...await walk(fullPath))
    else if (entry.isFile() && extname(entry.name).toLowerCase() === '.swf') files.push(fullPath)
  }
  return files
}

const paths = (await walk(flashRoot)).sort()
const uniqueByHash = new Map()
for (const fullPath of paths) {
  const bytes = await readFile(fullPath)
  const hash = createHash('sha256').update(bytes).digest('hex')
  if (!uniqueByHash.has(hash)) {
    uniqueByHash.set(hash, {
      path: relative(flashRoot, fullPath).split(sep).join('/'),
      aliases: [],
      hash,
      bytes: bytes.length,
      signature: bytes.subarray(0, 3).toString('ascii'),
    })
  } else {
    uniqueByHash.get(hash).aliases.push(relative(flashRoot, fullPath).split(sep).join('/'))
  }
}
const targets = [...uniqueByHash.values()]

const server = createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url, 'http://127.0.0.1').pathname
    if (pathname === '/') {
      response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
      response.end('<!doctype html><html><head><meta charset="utf-8"></head><body style="margin:0;background:#111"></body></html>')
      return
    }
    if (!pathname.startsWith('/swf/')) {
      response.writeHead(404).end('Not found')
      return
    }
    const relativePath = decodeURIComponent(pathname.slice('/swf/'.length))
    const fullPath = resolve(flashRoot, relativePath)
    if (!fullPath.startsWith(flashRoot + sep)) {
      response.writeHead(400).end('Invalid path')
      return
    }
    const bytes = await readFile(fullPath)
    response.writeHead(200, {
      'content-type': 'application/x-shockwave-flash',
      'content-length': bytes.length,
      'cache-control': 'no-store',
      'access-control-allow-origin': '*',
    })
    response.end(bytes)
  } catch (error) {
    response.writeHead(404).end(error instanceof Error ? error.message : 'Not found')
  }
})

await new Promise((resolveListen, reject) => {
  server.once('error', reject)
  server.listen(0, '127.0.0.1', resolveListen)
})
const address = server.address()
const baseUrl = `http://127.0.0.1:${address.port}`

let browser
const results = []
try {
  browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] })
  const page = await browser.newPage()
  page.setDefaultTimeout(perFileTimeoutMs)
  await page.goto(baseUrl)
  await page.addScriptTag({ url: ruffleScriptUrl })
  await page.waitForFunction(() => Boolean(window.RufflePlayer?.newest), { timeout: 30000 })

  for (let index = 0; index < targets.length; index++) {
    const target = targets[index]
    const consoleErrors = []
    const pageErrors = []
    const onConsole = message => {
      if (message.type() === 'error') consoleErrors.push(message.text())
    }
    const onPageError = error => pageErrors.push(error.message)
    page.on('console', onConsole)
    page.on('pageerror', onPageError)

    let status = 'loaded'
    let error = null
    let player = null
    try {
      player = await page.evaluate(() => {
        const instance = window.RufflePlayer.newest().createPlayer()
        instance.style.width = '800px'
        instance.style.height = '600px'
        document.body.replaceChildren(instance)
        return true
      })
      if (!player) throw new Error('Ruffle player creation failed')
      await page.evaluate(async ({ url, timeoutMs }) => {
        const element = document.querySelector('ruffle-player')
        if (!element) throw new Error('Ruffle player element was not created')
        let loadTimeout
        try {
          await Promise.race([
            element.ruffle().load({ url, autoplay: 'off', allowScriptAccess: false }),
            new Promise((_, reject) => {
              loadTimeout = setTimeout(() => reject(new Error('Load timeout after ' + timeoutMs + 'ms')), timeoutMs)
            }),
          ])
        } finally {
          clearTimeout(loadTimeout)
        }
      }, { url: baseUrl + '/swf/' + encodeURIComponent(target.path), timeoutMs: perFileTimeoutMs })
      await page.waitForTimeout(250)
      if (pageErrors.length || consoleErrors.length) {
        status = 'loaded-with-runtime-errors'
        error = [
          ...pageErrors.map(message => `page: ${message}`),
          ...consoleErrors.map(message => `console: ${message}`),
        ].join(' | ')
      }
    } catch (caught) {
      status = 'failed'
      error = caught instanceof Error ? caught.message : String(caught)
    } finally {
      await page.evaluate(() => document.body.replaceChildren()).catch(() => {})
      page.off('console', onConsole)
      page.off('pageerror', onPageError)
    }

    results.push({
      index: index + 1,
      path: target.path,
      aliases: target.aliases,
      sha256: target.hash,
      bytes: target.bytes,
      signature: target.signature,
      status,
      error,
      consoleErrors: consoleErrors.slice(0, 10),
    })
    console.log(`[${index + 1}/${targets.length}] ${status}: ${target.path}${error ? ' — ' + error : ''}`)
  }
} finally {
  if (browser) await browser.close()
  await new Promise(resolveClose => server.close(resolveClose))
}

await mkdir(outputDir, { recursive: true })
const summary = {
  testedAt: new Date().toISOString(),
  ruffleScriptUrl,
  sourceRoot: 'Source Flash/FlashSV1',
  totalSwfPaths: paths.length,
  uniqueSwfBinariesTested: targets.length,
  duplicatePathsSkipped: paths.length - targets.length,
  passed: results.filter(item => item.status === 'loaded').length,
  loadedWithRuntimeErrors: results.filter(item => item.status === 'loaded-with-runtime-errors').length,
  failed: results.filter(item => item.status === 'failed').length,
  results,
}
await writeFile(reportPath, JSON.stringify(summary, null, 2) + '\n')
console.log(JSON.stringify({ ...summary, results: undefined, reportPath }, null, 2))

if (summary.failed > 0 || summary.loadedWithRuntimeErrors > 0) {
  process.exitCode = 1
}
