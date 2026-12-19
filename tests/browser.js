import { chromium } from 'playwright'
import { resolve, join } from 'node:path'
import { mkdtempSync, readFileSync, writeFileSync, rmSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { unzipSync } from 'fflate'
import assert from 'node:assert/strict'

const root = mkdtempSync(join(tmpdir(), 'mikandash-'))
const path = resolve(root, 'unpacked')
const files = unzipSync(readFileSync('dist/MikanDash-extension.zip'))
mkdirSync(join(path, 'assets'), { recursive: true })
for (const [file, bytes] of Object.entries(files)) writeFileSync(join(path, file), bytes)
const channel = process.env.BROWSER || 'chromium'
const ctx = await chromium.launchPersistentContext('', {
  channel,
  headless: true,
  args: ['--disable-extensions-except=' + path, '--load-extension=' + path],
  viewport: { width: 1366, height: 820 },
})
const errors = []
async function dashboard() {
  const p = await ctx.newPage()
  p.setDefaultTimeout(5000)
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  await p.goto('chrome://newtab/')
  await p.waitForSelector('#links a')
  assert.match(await p.evaluate(() => location.href), /^chrome-extension:/)
  await p.evaluate(() => document.fonts.ready)
  return p
}

try {
  const page = await dashboard()
  const click = (s) => page.locator(s).click()
  const fill = (s, t) => page.locator(s).fill(t)
  const wait = (s) => page.waitForSelector(s)
  const key = (k) => page.keyboard.press(k)
  assert.equal(await page.title(), 'MikanDash')
  assert.equal(
    await page.evaluate(() => chrome.permissions.contains({ permissions: ['bookmarks'] })),
    false,
  )
  await page.screenshot({ path: 'dist/dashboard.png' })
  for (const width of [320, 390, 768, 970, 1100, 1440, 1920]) {
    await page.setViewportSize({ width, height: 850 })
    assert(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      'Overflow ' + width,
    )
    if (width === 390) {
      await page.locator('#task').scrollIntoViewIfNeeded()
      await page.screenshot({ path: 'dist/narrow.png' })
      await page.evaluate(() => scrollTo(0, 0))
    }
  }
  await page.setViewportSize({ width: 1280, height: 800 })
  await click('#addLink')
  await fill('#linkName', 'Example')
  await fill('#url', 'example.org/a')
  await fill('#folder', 'Test')
  await click('#linkForm .primary')
  await wait('#links a[href="https://example.org/a"]')
  await click('#folders [aria-label="Home"]')
  await click('#all')
  await click('#results [aria-label="Move YouTube down"]')
  await wait('#results li:first-child a[title^=GitHub]')
  await fill('#filter', 'test example')
  assert.equal(await page.locator('#results li').count(), 1)
  await click('#results button[aria-label="Edit Example"]')
  await fill('#linkName', 'Updated')
  await click('#linkForm .primary')
  await wait('#results a[title^=Updated]')
  await key('Escape')
  await click('#launcher h1')
  await key('e')
  await fill('#query', 'Draft')
  await key('Enter')
  await click('#taskList button[aria-label=Draft]')
  await fill('#taskList input[aria-label="Edit todo"]', 'Done soon')
  await key('Enter')
  await click('#taskList [type=checkbox]')
  await click('#clear')
  await wait('#empty')
  await click('[data-page=notes]')
  await fill('#memo', 'Local only')
  await page.waitForFunction(() => document.querySelector('#saved').textContent === 'Saved locally')
  await click('#birth')
  await fill('#person', 'Friend')
  await fill('#mm', '2')
  await fill('#dd', '29')
  await click('#saveDay')
  await wait('#dates li')
  await key('Escape')
  await click('#settings')
  await page.screenshot({ path: 'dist/settings.png' })
  await fill('[name=title]', 'TestDash')
  await page.selectOption('[name=theme]', 'Forest')
  await page.selectOption('[name=engine]', 'DuckDuckGo')
  await click('#preferences .primary')
  await wait('body[data-theme=Forest]')
  await page.reload()
  await wait('#links a')
  assert.equal(await page.title(), 'TestDash')
  assert.equal(await page.inputValue('#memo'), 'Local only')
  assert.match(await page.textContent('#upcoming'), /Friend/)
  const second = await dashboard()
  await Promise.all(
    [page, second].map(async (p, i) => {
      await p.fill('#task', 'Concurrent ' + i)
      await p.press('#task', 'Enter')
    }),
  )
  for (const p of [page, second]) await p.waitForSelector('#taskList li:nth-child(2)')
  await second.close()
  await click('#settings')
  const [download] = await Promise.all([page.waitForEvent('download'), click('#backup')])
  const backup = await download.path()
  assert.equal(JSON.parse(readFileSync(backup)).tasks.length, 2)
  await key('Escape')
  await click('#taskList li:first-child button:last-child')
  await page.waitForFunction(() => document.querySelectorAll('#taskList li').length === 1)
  await click('#settings')
  page.once('dialog', (dialog) => dialog.accept())
  await page.setInputFiles('#file', backup)
  await wait('#taskList li:nth-child(2)')
  const searches = []
  await page.route('https://duckduckgo.com/**', (route) => {
    searches.push(route.request().url())
    return route.fulfill({ body: 'Test search' })
  })
  await fill('#query', 'hello & world')
  await page.press('#query', 'Enter')
  await page.waitForURL('https://duckduckgo.com/**')
  assert.equal(searches[0], 'https://duckduckgo.com/?q=hello%20%26%20world')
  assert.deepEqual(errors, [])
  console.log(
    channel +
      ' new tab, storage, responsive layout, search, shortcuts, birthdays, notebook, concurrency and backups passed',
  )
} finally {
  if (errors.length) console.log(errors)
  await ctx.close()
  rmSync(root, { recursive: true, force: true })
}

// Simulate an already granted optional permission in a disposable profile.
// Browser-native permission prompts are outside the page automation surface.
const granted = mkdtempSync(join(tmpdir(), 'mikandash-bookmarks-'))
const manifest = JSON.parse(new TextDecoder().decode(files['manifest.json']))
manifest.permissions.push(...manifest.optional_permissions)
delete manifest.optional_permissions
mkdirSync(join(granted, 'assets'))
for (const [file, bytes] of Object.entries(files)) writeFileSync(join(granted, file), bytes)
writeFileSync(join(granted, 'manifest.json'), JSON.stringify(manifest))
const session = await chromium.launchPersistentContext('', {
  channel,
  headless: true,
  args: ['--disable-extensions-except=' + granted, '--load-extension=' + granted],
})
try {
  const page = await session.newPage()
  page.setDefaultTimeout(5000)
  await page.goto('chrome://newtab/')
  await page.waitForSelector('#links a')
  await page.evaluate(() =>
    chrome.bookmarks.create({ title: 'Fixture', url: 'https://example.com/fixture' }),
  )
  await page.reload()
  await page.click('#folders [aria-label=Bookmarks]')
  await page.click('#results [aria-label="Pin Fixture"]')
  await page.click('#linkForm .primary')
  await page.waitForSelector('#links a[title^=Fixture]')
  assert.equal(
    await page.evaluate(async () => (await chrome.bookmarks.search({ title: 'Fixture' })).length),
    1,
  )
  console.log('Read and pin from browser bookmarks passed')
} finally {
  await session.close()
  rmSync(granted, { recursive: true, force: true })
}
