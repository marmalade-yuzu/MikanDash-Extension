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
async function launcherLayout(page) {
  return page.evaluate(() =>
    ['#search', '#links', '#folders', '#addLink', 'aside'].map((selector) => {
      const { x, y, width, height } = document.querySelector(selector).getBoundingClientRect()
      return [x, y, width, height]
    }),
  )
}
async function checkHeading(page, singleLine = true) {
  const metrics = await page.evaluate(async () => {
    await document.fonts.ready
    const title = document.querySelector('#title')
    const style = getComputedStyle(title)
    const [left, right] = [...document.querySelectorAll('h1 img')].map((img) =>
      img.getBoundingClientRect(),
    )
    const box = title.getBoundingClientRect()
    return {
      lines: Math.round(box.height / parseFloat(style.lineHeight)),
      fits:
        title.scrollWidth <= title.clientWidth + 1 &&
        left.right < box.left &&
        box.right < right.left,
      centered: Math.abs(left.width - right.width) < 1 && left.width > 0,
      size: parseFloat(style.fontSize),
    }
  })
  assert(metrics.fits && metrics.centered && metrics.size >= 20, JSON.stringify(metrics))
  if (singleLine)
    assert.equal(metrics.lines, 1, 'Title wrapped at ' + page.viewportSize().width + 'px')
}

async function dashboard(keys = true) {
  const worker = ctx.serviceWorkers()[0] || (await ctx.waitForEvent('serviceworker'))
  const [p] = await Promise.all([
    ctx.waitForEvent('page'),
    worker.evaluate(() => chrome.tabs.create({})),
  ])
  p.setDefaultTimeout(5000)
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  await p.waitForSelector('#links a')
  assert.match(await p.evaluate(() => location.href), /^chrome-extension:/)
  // Playwright normally reports page focus even when the address bar has it.
  const session = await ctx.newCDPSession(p)
  await session.send('Emulation.setFocusEmulationEnabled', { enabled: false })
  assert.equal(await p.evaluate(() => document.hasFocus()), keys)
  assert.equal(await p.evaluate(() => history.length), 1)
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
  assert.equal(await page.getAttribute('html', 'lang'), 'zh-CN')
  const fonts = await page.evaluate(() =>
    Array.from(document.fonts, (font) => [font.family.replaceAll('"', ''), font.status]),
  )
  assert(fonts.some(([family, status]) => family === 'Mikan SC' && status === 'loaded'))
  assert.equal(await page.locator('#links a').count(), 12)
  assert(await page.isHidden('#tilePager'))
  assert.equal(await page.locator('#links kbd, .monogram').count(), 0)
  assert.equal(await page.locator('#links .siteIcon svg').count(), 12)
  assert.equal(
    await page
      .locator('#links .siteIcon .brand')
      .first()
      .evaluate((svg) => getComputedStyle(svg).fill),
    'rgb(213, 179, 241)',
  )
  await key('w')
  assert.equal(await page.getAttribute('[data-mode=sites]', 'aria-pressed'), 'true')
  assert(await page.locator('#query').evaluate((input) => input === document.activeElement))
  assert.equal(await page.inputValue('#query'), '')
  await key('Escape')
  await key('q')
  assert.equal(await page.getAttribute('[data-mode=web]', 'aria-pressed'), 'true')
  await key('Escape')
  const tabURL = page.url()
  for (const digit of '0123456789') await key(digit)
  assert.equal(page.url(), tabURL)
  await fill('#query', '1234567890')
  assert.equal(await page.inputValue('#query'), '1234567890')
  await key('Escape')
  assert.deepEqual(await page.locator('#folders button').allTextContents(), ['全部', '未分组'])
  assert.equal(
    await page.evaluate(() => chrome.permissions.contains({ permissions: ['bookmarks'] })),
    false,
  )
  assert(await page.isHidden('[data-mode=chat]'))
  await key('r')
  assert.equal(await page.getAttribute('[data-mode=web]', 'aria-pressed'), 'true')
  await page.screenshot({ path: 'dist/dashboard.png' })
  for (const theme of ['Office', 'OLED']) {
    await click('#settings')
    await page.selectOption('[name=theme]', theme)
    assert(await page.isHidden('[name=pattern]'))
    await click('#preferences .primary')
    await wait(`body[data-theme=${theme}]`)
    await page.reload()
    await wait(`body[data-theme=${theme}] #links a`)
    assert(await page.isHidden('h1 img'))
    const colors = await page.evaluate(() => {
      const style = (selector) => getComputedStyle(document.querySelector(selector))
      return {
        pattern: getComputedStyle(document.body, '::before').content,
        wallpaper: style('body').backgroundImage,
        schemes: ['body', 'aside', '#options'].map((s) => style(s).colorScheme),
        surfaces: ['#search', '#links a', '.paper', '#options'].map(
          (s) => style(s).backgroundColor,
        ),
        base: style('body').backgroundColor,
        icon: style('#links .siteIcon').color,
      }
    })
    assert.equal(colors.pattern, 'none')
    assert.equal(colors.wallpaper, 'none')
    const office = theme === 'Office'
    assert.deepEqual(colors.schemes, Array(3).fill(office ? 'light' : 'dark'))
    assert.deepEqual(colors.surfaces, Array(4).fill(office ? 'rgb(255, 255, 255)' : 'rgb(0, 0, 0)'))
    if (!office) {
      assert.equal(colors.base, 'rgb(0, 0, 0)')
      assert.equal(colors.icon, 'rgb(243, 168, 200)')
    }
    await page.screenshot({ path: `dist/${theme}.png` })
  }
  await click('#settings')
  await page.selectOption('[name=theme]', 'Plum')
  assert(await page.isVisible('[name=pattern]'))
  assert(await page.isChecked('[name=pattern]'))
  await click('#preferences .primary')
  await wait('body.pattern[data-theme=Plum]')
  async function setTitle(name) {
    await click('#settings')
    await fill('[name=title]', name)
    await click('#preferences .primary')
    await page.waitForFunction((value) => document.title === value, name)
  }
  await setTitle('1Van？！')
  assert.equal(await page.textContent('#title'), '1Van?!')
  await checkHeading(page)
  await setTitle('MikanDash')
  await click('#settings')
  assert.equal(await page.inputValue('[name=language]'), 'zh-CN')
  assert.equal(await page.inputValue('[name=font]'), 'classic')
  await page.selectOption('[name=language]', 'en')
  await page.selectOption('[name=font]', 'cute')
  await click('#preferences .primary')
  await wait('html[lang=en] body[data-font=cute]')
  await page.reload()
  await wait('html[lang=en] body[data-font=cute]')
  assert.equal(await page.getAttribute('#query', 'placeholder'), 'Search Google…')
  assert.equal(await page.getAttribute('#settings', 'aria-label'), 'Settings')
  assert.equal(await page.textContent('#addLink'), 'Add shortcut')
  for (const width of [320, 600, 966, 1366, 1440, 1920]) {
    await page.setViewportSize({ width, height: 820 })
    await checkHeading(page)
    assert.equal(await page.textContent('#title em'), 'Dash')
  }
  await setTitle('1Van？！')
  await checkHeading(page)
  assert.equal(await page.textContent('#title'), '1Van?!')
  await click('#settings')
  assert.equal(await page.inputValue('[name=title]'), '1Van？！')
  await key('Escape')
  await setTitle('欢迎回来，Mikan！')
  await checkHeading(page)
  await page.setViewportSize({ width: 320, height: 820 })
  await checkHeading(page)
  await setTitle('W'.repeat(32))
  await checkHeading(page, false)
  assert.equal(await page.textContent('#title'), 'W'.repeat(32))
  await setTitle('MikanDash')
  await page.setViewportSize({ width: 1366, height: 820 })
  // The language switcher includes native names in both locales.
  const chinese = await page.evaluate(() =>
    [...document.body.querySelectorAll('*:not(script)')].flatMap((node) => {
      if (node.closest('[lang=zh-CN],label:has([name=language])')) return []
      return [...node.childNodes]
        .filter((n) => n.nodeType === Node.TEXT_NODE)
        .map((n) => n.data)
        .concat(['aria-label', 'title', 'placeholder'].map((a) => node.getAttribute(a)))
        .filter((s) => s && /[\p{Script=Han}]/u.test(s))
    }),
  )
  assert.deepEqual(chinese, [])
  await click('#all')
  await wait('#results [aria-label="Edit YouTube"]')
  await key('Escape')
  await click('#settings')
  await page.selectOption('[name=language]', 'zh-CN')
  await click('#preferences .primary')
  await wait('html[lang=zh-CN] body[data-font=cute]')
  assert.deepEqual(
    await page.evaluate(async () => {
      await document.fonts.ready
      return ['Baloo', 'KuaiLe'].map((name) =>
        [...document.fonts].some((f) => f.family === name && f.status === 'loaded'),
      )
    }),
    [true, true],
  )
  assert.equal(await page.textContent('#addLink'), '添加快捷方式')
  await click('#settings')
  await page.selectOption('[name=font]', 'classic')
  await click('#preferences .primary')
  await wait('body[data-font=classic]')
  for (const width of [320, 390, 768, 970, 1100, 1440, 1920]) {
    await page.setViewportSize({ width, height: 850 })
    assert(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      'Overflow ' + width,
    )
    if (width === 390) {
      await page.waitForSelector('#nextTiles:enabled')
      assert.equal(await page.locator('#links a').count(), 6)
      await click('#nextTiles')
      assert.equal(await page.textContent('#tilePage'), '2 / 2')
      assert.equal(
        await page.locator('#links a').first().getAttribute('href'),
        'https://calendar.google.com/',
      )
      await click('#prevTiles')
      await page.locator('#task').scrollIntoViewIfNeeded()
      await page.screenshot({ path: 'dist/narrow.png' })
      await page.evaluate(() => scrollTo(0, 0))
    }
  }
  await page.setViewportSize({ width: 1280, height: 800 })
  // Moving a tile inserts it in the target slot without swapping away its neighbors.
  await click('#arrange')
  const tiles = page.locator('.layoutTile')
  const tileNames = () => tiles.locator('span').allTextContents()
  const original = await tileNames()
  await key('1')
  await key('3')
  assert.equal(await page.locator('.layoutTile[aria-pressed=true]').count(), 0)
  assert.equal(await page.locator('.layoutTile .siteIcon').count(), 12)
  await tiles.first().dragTo(tiles.nth(3))
  await wait('.layoutTile:nth-child(4)[title^=YouTube]')
  assert.deepEqual((await tileNames()).slice(0, 4), ['GitHub', 'Reddit', 'Wikipedia', 'YouTube'])
  await page.selectOption('#columns', '3')
  await page.selectOption('#rows', '2')
  await page.waitForFunction(() => document.querySelectorAll('.layoutTile').length === 6)
  await tiles.nth(3).click()
  await click('#nextTiles')
  await tiles.nth(2).click()
  await wait('.layoutTile:nth-child(3)[title^=YouTube]')
  await click('#finishLayout')
  await page.reload()
  await wait('#links a')
  assert.equal(await page.locator('#links a').count(), 6)
  await click('#arrange')
  await click('#nextTiles')
  await tiles.nth(2).click()
  await click('#prevTiles')
  await tiles.first().click()
  await wait('.layoutTile:first-child[title^=YouTube]')
  await page.selectOption('#columns', '4')
  await page.selectOption('#rows', '3')
  await wait('.layoutTile:nth-child(12)')
  assert.deepEqual(await tileNames(), original)
  await tiles.first().click()
  await key('Escape')
  assert.equal(await page.locator('.layoutTile[aria-pressed=true]').count(), 0)
  await key('Escape')
  await wait('#links a')
  await click('#addLink')
  await fill('#linkName', 'Example')
  await fill('#url', 'example.org/a')
  await fill('#folder', 'Test')
  await click('#linkForm .primary')
  await wait('#links a[href="https://example.org/a"]')
  const smallGroup = await launcherLayout(page)
  const singleTile = await page.locator('#links a').first().boundingBox()
  await click('#folders [aria-label="全部"]')
  assert.deepEqual(await launcherLayout(page), smallGroup)
  assert.deepEqual(await page.locator('#links a').first().boundingBox(), singleTile)
  assert.equal(await page.textContent('#tilePage'), '1 / 2')
  await key('d')
  assert.equal(await page.textContent('#tilePage'), '2 / 2')
  await key('a')
  assert.equal(await page.textContent('#tilePage'), '1 / 2')
  await click('#query')
  await key('d')
  await key('a')
  assert.equal(await page.inputValue('#query'), 'da')
  assert.equal(await page.textContent('#tilePage'), '1 / 2')
  await key('Escape')
  await key('ArrowRight')
  assert.equal(await page.locator('#links a').count(), 1)
  assert.equal(await page.locator('#links a').first().getAttribute('href'), 'https://example.org/a')
  assert.deepEqual(await launcherLayout(page), smallGroup)
  await click('#folders [aria-label="未分组"]')
  assert(await page.isHidden('#tilePager'))
  assert.deepEqual(await launcherLayout(page), smallGroup)
  await click('#folders [aria-label="全部"]')
  assert.equal(await page.textContent('#tilePage'), '1 / 2')
  await click('#all')
  await key('d')
  assert.equal(await page.textContent('#tilePage'), '1 / 2')
  await fill('#filter', '')
  await click('#results [aria-label="下移 YouTube"]')
  await wait('#results li:first-child a[title^=GitHub]')
  await fill('#filter', 'test example')
  assert.equal(await page.locator('#results li').count(), 1)
  await click('#results button[aria-label="编辑 Example"]')
  await fill('#linkName', 'Updated')
  await click('#linkForm .primary')
  await wait('#results a[title^=Updated]')
  await click('#editSites')
  await click('#newSite')
  await fill('#linkName', '新网站')
  await fill('#url', 'example.org/another')
  await fill('#folder', '常用')
  await click('#saveAnother')
  await page.waitForFunction(() => document.querySelector('#linkName').value === '')
  assert.equal(await page.inputValue('#folder'), '常用')
  await fill('#linkName', '第二个网站')
  await fill('#url', 'example.org/more')
  await click('#linkForm .primary')
  await wait('#links a[href="https://example.org/more"]')
  assert.equal(await page.locator('#links a').count(), 2)
  await key('Escape')
  await click('#launcher h1')
  await key('e')
  await fill('#query', 'Draft')
  await key('Enter')
  await click('#taskList button[aria-label=Draft]')
  await fill('#taskList input[aria-label="编辑待办"]', 'Done soon')
  await key('Enter')
  await click('#taskList [type=checkbox]')
  await click('#clear')
  await wait('#empty')
  await click('[data-page=notes]')
  await fill('#memo', 'Local only')
  await page.waitForFunction(() => document.querySelector('#saved').textContent === '已保存到本地')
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
  await page.uncheck('[name=keys]')
  await page.selectOption('[name=engine]', 'DuckDuckGo')
  await click('#preferences .primary')
  await wait('body[data-theme=Forest]')
  await click('#folders [aria-label="全部"]')
  await key('d')
  assert.equal(await page.textContent('#tilePage'), '1 / 2')
  assert(await page.isHidden('#nextTiles kbd'))
  const withoutKeys = await dashboard(false)
  await withoutKeys.close()
  await click('#settings')
  await page.check('[name=keys]')
  await click('#preferences .primary')
  await wait('#nextTiles kbd')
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
  await second.route('https://example.org/a', (route) => route.fulfill({ body: 'Page 2' }))
  await second.click('#nextTiles')
  await second.keyboard.press('1')
  assert.equal(second.url(), tabURL)
  await second.click('#links a[href="https://example.org/a"]')
  await second.waitForURL('https://example.org/a')
  await second.close()

  // Seed the browser's actual favicon cache with a page served by a test route.
  const fixtureURL = 'http://127.0.0.1:65533/test-page'
  const seed = await ctx.newPage()
  const png = Buffer.from(files['assets/icon48.png']).toString('base64')
  await seed.route(fixtureURL, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body:
        '<html><head><link rel="icon" href="data:image/png;base64,' +
        png +
        '"></head><body>Local favicon fixture</body></html>',
    }),
  )
  await seed.goto(fixtureURL)
  await seed.waitForFunction(() => document.readyState === 'complete')
  await page.bringToFront()
  await click('#addLink')
  await fill('#linkName', 'Icon test')
  await fill('#url', fixtureURL)
  await click('#saveLink')
  const iconTile = '#links a[title^="Icon test"] .siteIcon canvas'
  const checkTint = async (selector, rgb) => {
    await wait(selector)
    const tinted = await page
      .locator(selector)
      .first()
      .evaluate((canvas, color) => {
        const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height)
        let painted = 0
        for (let i = 0; i < data.length; i += 4) {
          if (data[i + 3] < 100) continue
          if (color.some((c, j) => Math.abs(c - data[i + j]) > 2)) return false
          painted++
        }
        return painted > 10
      }, rgb)
    assert(tinted, 'Expected only the theme accent on ' + selector)
  }
  await checkTint(iconTile, [171, 227, 192])
  // The same browser cache entry must adapt when the theme changes.
  await click('#settings')
  await page.selectOption('[name=theme]', 'Plum')
  await click('#preferences .primary')
  await wait('body[data-theme=Plum]')
  const lavender = [213, 179, 241]
  await checkTint(iconTile, lavender)
  // A matching built-in icon wins even when the exact page has a cached favicon.
  assert(
    await page.evaluate(async (url) => {
      const { siteIcon } = await import(chrome.runtime.getURL('icons.js'))
      const known = siteIcon({ url, name: 'MikanDash' })
      document.body.append(known)
      await new Promise(requestAnimationFrame)
      const vector = !!known.querySelector('svg')
      known.remove()
      return vector
    }, fixtureURL),
  )
  await click('#all')
  await checkTint('#results a[title^="Icon test"] .siteIcon canvas', lavender)
  await click('#editSites')
  await checkTint('#results label .siteIcon canvas', lavender)
  await key('Escape')
  await click('#arrange')
  await checkTint('.layoutTile[title^="Icon test"] .siteIcon canvas', lavender)
  await click('#finishLayout')
  await seed.close()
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
manifest.host_permissions = ['https://192.168.0.17/*', 'https://mini.test.ts.net/*']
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
  await page.waitForSelector('#bookmarkStatus')
  assert(await page.isHidden('#importApps'))
  assert(await page.isHidden('[data-page=chat]'))
  assert.equal(await page.locator('#links a[href="https://github.com/"]').count(), 0)
  const fixture = await page.evaluate(async () => {
    const loose = await chrome.bookmarks.create({
      title: 'Fixture',
      url: 'https://example.com/fixture',
    })
    const folder = await chrome.bookmarks.create({ title: 'Reading' })
    for (let i = 0; i < 65; i++)
      await chrome.bookmarks.create({
        parentId: folder.id,
        title: 'Article ' + i,
        url: 'https://example.org/' + i,
      })
    return { loose, folder }
  })
  const browserItems = () =>
    page.evaluate(async () => (await chrome.bookmarks.search('Article')).length)
  const getNode = (id) => page.evaluate(async (id) => (await chrome.bookmarks.get(id))[0], id)
  // Edge may provision region-specific favorites after the first tab opens.
  const count = (n) =>
    page.waitForFunction(
      (n) => document.querySelectorAll('#links a[href^="https://example."]').length === n,
      n,
    )
  await page.waitForFunction(() => document.querySelector('#tilePage').textContent === '1 / 6')
  assert.equal(await page.locator('#importBookmarks').count(), 0)
  const other = await session.newPage()
  await other.goto('chrome://newtab/')
  await other.waitForSelector('#links a[title^=Fixture]')
  await other.click('#folders [aria-label=未分组]')
  await page.bringToFront()
  const allLayout = await launcherLayout(page)
  await page.click('#folders [aria-label=Reading]')
  await count(12)
  const articlesInEdge = () =>
    page.evaluate(
      async (parentId) => (await chrome.bookmarks.getChildren(parentId)).map((b) => b.title),
      fixture.folder.id,
    )
  await page.click('#arrange')
  const layout = page.locator('.layoutTile')
  await layout.first().dragTo(layout.nth(4))
  await page.waitForSelector('.layoutTile:nth-child(5)[title^="Article 0 "]')
  assert.deepEqual((await articlesInEdge()).slice(0, 5), [
    'Article 1',
    'Article 2',
    'Article 3',
    'Article 4',
    'Article 0',
  ])
  await layout.nth(4).click()
  await page.click('#nextTiles')
  await layout.first().click()
  await page.waitForSelector('.layoutTile:first-child[title^="Article 0 "]')
  assert.equal((await articlesInEdge())[12], 'Article 0')
  await layout.first().click()
  await page.click('#prevTiles')
  await layout.first().click()
  await page.waitForSelector('.layoutTile:first-child[title^="Article 0 "]')
  assert.equal((await articlesInEdge())[0], 'Article 0')
  await layout.first().click()
  await page.click('#folders [aria-label=未分组]')
  page.once('dialog', (d) => d.dismiss())
  await page.click('.layoutTile[title^="Fixture "]')
  assert.equal((await articlesInEdge()).length, 65)
  await page.click('#folders [aria-label=Reading]')
  await page.click('#finishLayout')
  await page.keyboard.press('Shift+D')
  assert.equal(await page.textContent('#tilePage'), '2 / 6')
  await page.keyboard.press('Shift+A')
  assert.equal(await page.textContent('#tilePage'), '1 / 6')
  const articles = []
  for (let i = 1; i <= 6; i++) {
    assert.equal(await page.textContent('#tilePage'), i + ' / 6')
    articles.push(
      ...(await page.locator('#links a').evaluateAll((links) => links.map((a) => a.href))),
    )
    if (i < 6) await page.click('#nextTiles')
  }
  assert.deepEqual(
    articles,
    Array.from({ length: 65 }, (_, i) => 'https://example.org/' + i),
  )
  assert(await page.isDisabled('#nextTiles'))
  assert.deepEqual(await launcherLayout(page), allLayout)
  await page.click('#folders [aria-label=未分组]')
  await count(1)
  assert.deepEqual(await launcherLayout(page), allLayout)
  await page.click('#links [aria-label="编辑 Fixture"]')
  await other.evaluate((id) => chrome.bookmarks.update(id, { title: 'Updated' }), fixture.loose.id)
  await page.fill('#linkName', 'Stale')
  await page.click('#saveLink')
  await page.waitForSelector('#shortcut #notice')
  assert.match(await page.textContent('#notice'), /已在别处更改/)
  assert.equal((await getNode(fixture.loose.id)).title, 'Updated')
  await page.keyboard.press('Escape')
  await page.waitForSelector('#links a[title^=Updated]')
  await page.evaluate(
    ({ loose, folder }) => chrome.bookmarks.move(loose.id, { parentId: folder.id }),
    fixture,
  )
  await count(0)
  assert.deepEqual(await launcherLayout(page), allLayout)
  await page.click('#folders [aria-label=Reading]')
  await count(12)
  for (let i = 0; i < 5; i++) await page.click('#nextTiles')
  await count(6)
  await page.click('#links [aria-label="编辑 Updated"]')
  await page.fill('#linkName', 'Changed')
  await page.fill('#url', 'example.com/changed')
  await page.selectOption('#parentFolder', fixture.loose.parentId)
  await page.click('#saveLink')
  await page.waitForSelector('#links a[title^=Changed]')
  const changed = await getNode(fixture.loose.id)
  assert.equal(changed.title, 'Changed')
  assert.equal(changed.url, 'https://example.com/changed')
  assert.equal(changed.parentId, fixture.loose.parentId)
  await other.bringToFront()
  await other.waitForSelector('#links a[title^=Changed]')
  await other.close()
  await page.click('#addLink')
  await page.fill('#linkName', 'New bookmark')
  await page.fill('#url', 'example.net')
  await page.fill('#newFolder', '资料')
  await page.click('#saveLink')
  await page.waitForSelector('#folders [aria-label=资料]')
  const added = await page.evaluate(
    async () => (await chrome.bookmarks.search({ title: 'New bookmark' }))[0],
  )
  assert.equal((await getNode(added.parentId)).title, '资料')
  await page.click('#links [aria-label="编辑 New bookmark"]')
  page.once('dialog', (d) => d.accept())
  await page.click('#removeLink')
  await count(0)
  assert.equal(
    await page.evaluate(
      async () => (await chrome.bookmarks.search({ title: 'New bookmark' })).length,
    ),
    0,
  )
  await page.click('#folders [aria-label=Reading]')
  for (let i = 0; i < 5; i++) await page.click('#nextTiles')
  await count(5)
  await page.click('#all')
  await page.selectOption('#folderFilter', { label: 'Reading' })
  await page.click('#results [aria-label="下移 Article 0"]')
  await page.waitForFunction(() =>
    document.querySelector('#results a').title.startsWith('Article 1 '),
  )
  const first = await page.evaluate(
    async (id) => (await chrome.bookmarks.getChildren(id))[0],
    fixture.folder.id,
  )
  assert.equal(first.title, 'Article 1')
  await page.click('#results [aria-label="上移 Article 0"]')
  await page.waitForFunction(() =>
    document.querySelector('#results a').title.startsWith('Article 0 '),
  )
  await page.click('#editSites')
  assert.equal(await page.locator('#results label').count(), 60)
  await page.click('#results [aria-label="下移 Article 0"]')
  await page.waitForSelector('#results li:first-child [aria-label="编辑 Article 1"]')
  assert.equal((await articlesInEdge())[1], 'Article 0')
  await page.click('#results [aria-label="上移 Article 0"]')
  await page.waitForSelector('#results li:first-child [aria-label="编辑 Article 0"]')
  const rows = page.locator('#results li')
  await rows.first().dragTo(rows.nth(3))
  await page.waitForSelector('#results li:nth-child(4) [aria-label="编辑 Article 0"]')
  assert.equal((await articlesInEdge())[3], 'Article 0')
  await rows.nth(3).dragTo(rows.first())
  await page.waitForSelector('#results li:first-child [aria-label="编辑 Article 0"]')
  await page.check('#selectAll')
  await page.click('#more')
  assert.equal(await page.locator('#results :checked').count(), 65)
  await page.uncheck('#results li:last-child input')
  assert(await page.locator('#selectAll').evaluate((box) => box.indeterminate))
  await page.setViewportSize({ width: 320, height: 710 })
  assert(await page.locator('#library').evaluate((node) => node.scrollWidth <= node.clientWidth))
  page.once('dialog', async (d) => {
    assert.match(d.message(), /浏览器/)
    await d.dismiss()
  })
  await page.click('#deleteSelected')
  assert.equal(await browserItems(), 65)
  page.once('dialog', (d) => d.accept())
  await page.click('#deleteSelected')
  await page.waitForFunction(() => document.querySelectorAll('#results label').length === 1)
  assert.equal(await browserItems(), 1)
  await count(1)
  assert.equal(await page.textContent('#tilePage'), '1 / 1')
  assert(await page.isHidden('#tilePager'))
  await page.evaluate((id) => chrome.bookmarks.update(id, { title: 'Moved' }), fixture.folder.id)
  await page.waitForSelector('#folders [aria-label=Moved]', { state: 'attached' })
  await page.evaluate((id) => chrome.bookmarks.remove(id), fixture.loose.id)
  await page.selectOption('#folderFilter', { label: '全部' })
  await page.waitForFunction(
    () => !document.querySelector('#results').textContent.includes('Changed'),
  )
  await page.reload()
  await count(1)
  assert.equal(
    await page.locator('#links a[href^="https://example."]').getAttribute('href'),
    'https://example.org/64',
  )
  assert.deepEqual(await page.evaluate(() => chrome.storage.local.get(null)), {})
  await page.fill('#task', 'Local task')
  await page.press('#task', 'Enter')
  await page.waitForSelector('#taskList li')
  const stored = await page.evaluate(
    async () => (await chrome.storage.local.get('dashboard')).dashboard,
  )
  assert.equal(stored.links.length, 12)
  assert(stored.links.every((link) => link.id.startsWith('starter-')))
  await count(1)
  // The fixture's mandatory grant can't be revoked. Simulate only the permission
  // boundary to exercise switching views without changing either collection.
  await page.evaluate(() => {
    let granted = true
    chrome.permissions.contains = async () => granted
    chrome.permissions.remove = async () => {
      granted = false
      return true
    }
    chrome.permissions.request = async () => {
      granted = true
      return true
    }
  })
  await page.click('#settings')
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.click('#connect')
  await page.waitForSelector('#links a[title^=GitHub]', { state: 'attached' })
  assert.equal(await page.locator('#links a').count(), 12)
  assert.equal(await browserItems(), 1)
  await page.click('#connect')
  await count(1)
  assert.equal(await page.locator('#links a[title^=GitHub]').count(), 0)
  assert.deepEqual(
    await page.evaluate(async () => (await chrome.storage.local.get('dashboard')).dashboard),
    stored,
  )
  console.log(
    'Live browser bookmark changes, direct edits, folders, reordering and confirmed deletion passed',
  )

  await page.keyboard.press('Escape')
  // Exercise the packaged service worker with a disposable notebook. Never
  // send a test write to a real dashboard, even on machines running one.
  const worker = session.serviceWorkers()[0] || (await session.waitForEvent('serviceworker'))
  await worker.evaluate(() => {
    self.mode = 'tail'
    self.version = 1
    self.data = {
      settings: { theme: 'Office' },
      tasks: [],
      birthdays: [{ id: 'birthday', name: 'Lee', month: 6, day: 7 }],
      notes: '',
    }
    self.fetch = async (url, opts) => {
      if (self.mode === 'offline' || (self.mode === 'tail' && url.startsWith('https://192.')))
        throw Error('Offline')
      if (url.endsWith('/pair')) return Response.json({ token: 'a'.repeat(43) })
      if (url.endsWith('/disconnect')) return Response.json({})
      const body = JSON.parse(opts.body)
      if (body.data) {
        if (body.revision !== self.version) return Response.json({}, { status: 409 })
        self.version++
        self.data = body.data
      }
      return Response.json({ data: self.data, revision: self.version })
    }
  })
  await page.click('#settings')
  await page.selectOption('[name=theme]', 'OLED')
  await page.click('#preferences .primary')
  await page.waitForSelector('body[data-theme=OLED]')
  await page.click('#settings')
  await page.click('#syncSetup')
  await page.fill('#syncCode', 'mikan1|192.168.0.17|mini.test.ts.net|' + 'x'.repeat(43))
  await page.click('#syncPair button')
  await page.waitForFunction(() =>
    document.querySelector('#syncState').textContent.includes('已通过 Tailscale 同步'),
  )
  assert.match(await page.textContent('#upcoming'), /Lee/)
  assert.equal(await page.getAttribute('body', 'data-theme'), 'OLED')
  await page.keyboard.press('Escape')
  await worker.evaluate(() => {
    self.mode = 'offline'
  })
  await page.fill('#task', 'offline todo')
  await page.press('#task', 'Enter')
  await page.click('[data-page=notes]')
  await page.fill('#memo', 'draft')
  await page.waitForFunction(() =>
    document.querySelector('#syncState').textContent.includes('离线'),
  )
  await worker.evaluate(() => {
    self.mode = 'lan'
    self.version++
    self.data.notes = 'other device'
    self.data.birthdays = []
  })
  await page.click('#settings')
  await page.click('#syncNow')
  await page.waitForSelector('#syncReview')
  assert.match(await page.textContent('#syncDiff'), /other device/)
  await page.click('#keepLocal')
  await page.waitForFunction(() =>
    document.querySelector('#syncState').textContent.includes('已通过局域网同步'),
  )
  const snapshot = await worker.evaluate(() => self.data)
  assert.deepEqual(Object.keys(snapshot).sort(), ['birthdays', 'notes', 'tasks'])
  assert.deepEqual(
    snapshot.tasks.map((row) => row.text),
    ['Local task', 'offline todo'],
  )
  assert.equal(snapshot.notes, 'draft')
  assert.deepEqual(snapshot.birthdays, [])
  assert.equal(await page.textContent('#upcoming'), '生日提醒')
  assert.equal(await browserItems(), 1)
  console.log('Pairing, LAN fallback, offline edits, review and reconnect passed')
  await page.keyboard.press('Escape')
  const host = 'mini.test.ts.net'
  const appURL = 'https://' + host + ':8446/'
  const otherURL = 'https://' + host + '/workout/'
  const bar = await page.evaluate(async () => {
    const [root] = await chrome.bookmarks.getTree()
    return root.children.find((b) => b.folderType === 'bookmarks-bar' || b.id === '1').id
  })
  const barLinks = () => page.evaluate((id) => chrome.bookmarks.getChildren(id), bar)
  const before = await barLinks()
  await page.route('https://' + host + '/api/status', (route) => {
    assert(!route.request().headers().authorization)
    return route.fulfill({
      json: {
        checks: [
          { name: 'RP Chat', url: appURL },
          { name: 'Workout', url: otherURL },
          { name: 'Outside', url: 'https://example.org/' },
        ],
      },
    })
  })
  await page.click('#bookmarkStatus')
  await page.click('#importApps')
  await page.waitForSelector('#appPicker[open]')
  assert.equal(await page.locator('#appChoices input:checked').count(), 2)
  await page.click('#cancelApps')
  assert.deepEqual(await barLinks(), before)
  await page.setViewportSize({ width: 320, height: 720 })
  await page.click('#importApps')
  await page.waitForSelector('#appPicker[open]')
  for (const id of ['#library', '#appPicker'])
    assert(await page.locator(id).evaluate((n) => n.scrollWidth <= n.clientWidth))
  await page.uncheck('#appChoices li:last-child input')
  await page.click('#addApps')
  await page.waitForSelector('#results [aria-label="编辑 RP Chat"]')
  const after = await barLinks()
  assert.equal(after.length, before.length + 1)
  const target = after.find((b) => b.url === appURL)
  assert(target)
  await page.click('#results [aria-label="编辑 RP Chat"]')
  await page.fill('#linkName', 'My chat')
  await page.click('#saveLink')
  await page.waitForSelector('#results [aria-label="编辑 My chat"]')
  assert.equal((await getNode(target.id)).title, 'My chat')
  await page.click('#importApps')
  await page.waitForSelector('#appChoices li:first-child input:disabled')
  assert.equal(await page.locator('#appChoices input:checked').count(), 1)
  // An Edge sync update arrives while the picker is open.
  await page.evaluate(
    ({ bar, otherURL }) =>
      chrome.bookmarks.create({ parentId: bar, title: 'Training', url: otherURL }),
    { bar, otherURL },
  )
  await page.click('#addApps')
  await page.waitForSelector('#appPicker', { state: 'hidden' })
  const final = await barLinks()
  assert.equal(final.length, before.length + 2)
  assert.equal(final.find((b) => b.url === appURL).title, 'My chat')
  assert.equal(final.find((b) => b.url === otherURL).title, 'Training')
  assert.equal(await browserItems(), 1)
  console.log('Tailscale favorites preview, selection, direct editing and deduplication passed')

  await page.keyboard.press('Escape')
  await page.setViewportSize({ width: 1366, height: 820 })
  await page.bringToFront()
  const chatTab = '[data-page=chat]'
  const chatMode = '[data-mode=chat]'
  const { promise: lanProbe, resolve: releaseProbe } = Promise.withResolvers()
  const calls = []
  let paired = false
  let lanOnly = false
  let turns = 0
  let checks = 0
  const threadPath = '/test/thread'
  const messages = []
  await session.addCookies([
    {
      name: 't3_session_local',
      value: 'fixture',
      url: 'https://' + host + ':8444/',
      secure: true,
      httpOnly: true,
      sameSite: 'None',
    },
  ])
  await page.route('https://*/api/sync/t3', async (route) => {
    const req = route.request()
    const headers = await req.allHeaders()
    const body = req.postDataJSON()
    calls.push({
      origin: headers.origin,
      cookie: headers.cookie,
      auth: headers.authorization,
      body,
      host: new URL(req.url()).hostname,
    })
    if (new URL(req.url()).hostname !== (lanOnly ? '192.168.0.17' : host)) return route.abort()
    if (!paired)
      return route.fulfill({ status: 401, json: { message: 'Pair this browser with T3' } })
    if (body.message) {
      turns++
      if (body.message === 'lost') return route.abort()
      messages.push({ role: 'user', text: body.message })
      return route.fulfill({ json: { chat: 'handle', path: threadPath } })
    }
    if (!body.chat) {
      if (lanOnly) await lanProbe
      return route.fulfill({ json: { ready: true } })
    }
    checks++
    if (checks === 1) return route.fulfill({ json: { messages, state: 'running' } })
    if (turns === 1) messages.push({ role: 'assistant', text: '<b>Hello</b> from T3' })
    return route.fulfill({ json: { messages, state: turns === 1 ? 'completed' : 'waiting' } })
  })
  assert.equal(await page.locator('#pages button:visible').count(), 3)
  assert(await page.isVisible(chatMode))
  await page.fill('#query', 'web draft')
  await page.click('h1')
  await page.keyboard.press('r')
  assert.equal(await page.getAttribute(chatMode, 'aria-pressed'), 'true')
  assert.equal(await page.inputValue('#query'), '')
  assert.equal(await page.getAttribute('#query', 'maxlength'), '4000')
  assert(await page.locator('#query').evaluate((el) => el === document.activeElement))
  await page.waitForSelector('#chatRetry')
  assert.match(await page.textContent('#chatStatus'), /配对/)
  assert.equal(await page.getAttribute('#chatOpen', 'href'), 'https://' + host + ':8444/')
  assert.match(calls[0].origin, /^chrome-extension:\/\/[a-p]{32}$/)
  assert.equal(calls[0].cookie, 't3_session_local=fixture')
  assert.equal(calls[0].auth, 'Bearer ' + 'a'.repeat(43))
  assert.equal(calls[1].host, '192.168.0.17')
  assert(await page.isDisabled('#chatSend'))
  paired = true
  await page.click('#chatRetry')
  await page.waitForFunction(() =>
    document.querySelector('#chatStatus').textContent.includes('已连接'),
  )
  const bounds = await page.locator('aside').boundingBox()
  await page.screenshot({
    path: 'dist/' + channel + '-chat.png',
    clip: {
      x: bounds.x - 22,
      y: bounds.y - 10,
      width: bounds.width + 75,
      height: bounds.height + 25,
    },
  })
  await page.fill('#chatInput', 'hello')
  await page.waitForSelector('#chatSend:enabled')
  await page.fill('#query', 'continue')
  await page.press('#query', 'Enter')
  assert.equal(await page.inputValue('#query'), 'continue')
  assert.equal(turns, 0)
  await page.click('[data-mode=web]')
  assert.equal(await page.inputValue('#query'), 'web draft')
  await page.click(chatMode)
  assert.equal(await page.inputValue('#query'), 'continue')
  await page.click('[data-page=notes]')
  assert.equal(await page.inputValue('#memo'), 'draft')
  await page.click(chatTab)
  assert.equal(await page.inputValue('#chatInput'), 'hello')
  await page.press('#chatInput', 'Shift+Enter')
  await page.press('#chatInput', 'Enter')
  await page.waitForSelector('#chatLog .outgoing')
  assert.equal(
    await page.getAttribute('#chatOpen', 'href'),
    'https://' + host + ':8444/' + threadPath.slice(1),
  )
  await page.click('[data-page=tasks]')
  await page.waitForTimeout(650)
  assert.equal(checks, 0)
  await page.click(chatTab)
  await page.waitForSelector('#chatLog p:nth-child(2)')
  assert.equal(await page.textContent('#chatLog p:last-child'), '<b>Hello</b> from T3')
  assert.equal(await page.locator('#chatLog b').count(), 0)
  await page.click('[data-page=notes]')
  await page.click('#search button')
  assert(await page.isVisible('#chat'))
  assert.equal(await page.inputValue('#query'), '')
  await page.waitForSelector('#chatRetry')
  assert.match(await page.textContent('#chatStatus'), /确认/)
  assert.deepEqual(
    calls.filter((c) => c.body.message).map((c) => c.body),
    [{ message: 'hello' }, { chat: 'handle', message: 'continue' }],
  )
  await page.setViewportSize({ width: 320, height: 720 })
  assert(
    await page
      .locator('#chat')
      .evaluate((n) => n.scrollWidth <= n.clientWidth && n.scrollHeight <= n.clientHeight),
  )
  await page.click('#settings')
  await page.selectOption('[name=language]', 'en')
  await page.selectOption('[name=font]', 'cute')
  await page.uncheck('[name=notebook]')
  await page.click('#preferences .primary')
  await page.waitForSelector('html[lang=en] body[data-font=cute]')
  assert.match(await page.textContent('#chatStatus'), /confirm/)
  assert.equal(await page.getAttribute('#query', 'placeholder'), 'Ask T3 Code…')
  await page.click('[data-mode=web]')
  assert(await page.isHidden('aside'))
  assert.equal(await page.locator('#modes button:visible').count(), 3)
  await page.click(chatMode)
  assert(await page.isVisible('aside'))
  await page.click('#settings')
  await page.check('[name=notebook]')
  await page.click('#preferences .primary')
  await page.waitForSelector('[data-mode=todo]')
  await page.evaluate(() => document.fonts.ready)
  assert.equal(
    await page
      .locator('#modes button')
      .evaluateAll((els) => new Set(els.map((el) => el.offsetTop)).size),
    1,
  )
  assert(
    await page
      .locator('h1')
      .evaluate((el) => el.clientHeight < 2 * parseFloat(getComputedStyle(el).fontSize)),
  )
  lanOnly = true
  await page.click('#chatNew')
  await page.fill('#query', 'lost')
  await page.press('#query', 'Enter')
  await page.waitForSelector('#chatSend:disabled')
  assert.equal(await page.inputValue('#chatInput'), 'lost')
  assert.equal(await page.inputValue('#query'), '')
  assert.equal(turns, 2)
  releaseProbe()
  await page.waitForSelector('#chatRetry')
  assert.equal(await page.getAttribute('#chatOpen', 'href'), 'https://192.168.0.17:8444/')
  assert.equal(await page.inputValue('#chatInput'), 'lost')
  assert.equal(calls.filter((c) => c.body.message === 'lost').length, 1)
  await page.fill('#query', 'private prompt')
  await page.evaluate(() => chrome.storage.local.remove('syncDevice'))
  await page.waitForSelector(chatTab, { state: 'hidden' })
  assert(await page.isHidden(chatMode))
  assert.equal(await page.getAttribute('[data-mode=web]', 'aria-pressed'), 'true')
  assert.equal(await page.inputValue('#query'), 'web draft')
  assert(await page.isVisible('#tasks'))
  assert.equal(await page.inputValue('#chatInput'), '')
  console.log('T3 session, chat, follow-ups, pause, errors and disconnect passed')
} finally {
  await session.close()
  rmSync(granted, { recursive: true, force: true })
}
