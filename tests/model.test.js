import { bookmarkView, serverApps } from '../extension/bookmarks.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  initial,
  siteURL,
  searchURL,
  matching,
  validate,
  daysUntil,
  validDay,
} from '../extension/model.js'
test('shortcuts accept bare domains, explicit HTTP and ports but no active content or credentials', () => {
  assert.equal(siteURL(' example.org '), 'https://example.org/')
  assert.equal(siteURL('localhost:4180/path'), 'https://localhost:4180/path')
  assert.equal(siteURL('http://localhost:80'), 'http://localhost/')
  for (const bad of [
    'javascript:alert(1)',
    'data:text/plain,hello',
    'file:///etc',
    'chrome://settings',
    'https://user:pass@example.org',
    '',
  ])
    assert.throws(() => siteURL(bad))
})
test('search substitutes encoded queries only after the host', () => {
  assert.equal(
    searchURL(initial().settings, '& /猫'),
    'https://www.google.com/search?q=%26%20%2F%E7%8C%AB',
  )
  for (const template of [
    'https://{q}.example.org',
    'https://example.org',
    'javascript:{q}',
    'file:///{q}',
  ]) {
    assert.throws(() => searchURL({ engine: 'Custom', template }, 'abc'))
  }
  assert.equal(
    searchURL({ engine: 'Custom', template: 'https://example.org/s/{q}' }, 'a&b'),
    'https://example.org/s/a%26b',
  )
})
test('starter shortcuts are ungrouped, including untouched items in older backups', () => {
  const data = initial()
  assert.equal(data.links.length, 12)
  assert(data.links.every((link) => link.folder === ''))
  data.version = 1
  data.links[8].folder = 'Work'
  data.links[9].folder = 'Personal'
  data.links[10].folder = 'Tools'
  data.links[10].name = 'Edited'
  data.links.push({ ...data.links[8], id: 'user' })
  validate(data)
  assert.equal(data.links[8].folder, '')
  assert.equal(data.links[9].folder, 'Personal')
  assert.equal(data.links[10].folder, 'Tools')
  assert.equal(data.links.at(-1).folder, 'Work')
})
test('live bookmarks keep distinct parent IDs, nested paths, empty folders and read-only items', () => {
  const view = bookmarkView([
    {
      children: [
        {
          id: 'bar',
          folderType: 'bookmarks-bar',
          title: 'Favorites bar',
          children: [
            {
              id: 'a',
              title: 'Work',
              children: [
                {
                  id: 'b',
                  title: '资料',
                  children: [{ id: '1', title: 'Inbox', url: 'https://mail.example.org' }],
                },
                { id: '2', title: 'Bad', url: 'javascript:alert(0)' },
              ],
            },
            { id: 'c', title: 'Work', children: [] },
            { id: '3', title: '', url: 'https://example.org' },
          ],
        },
        {
          id: 'managed',
          unmodifiable: 'managed',
          title: 'Managed',
          children: [{ id: '4', title: 'Read only', url: 'https://example.org' }],
        },
      ],
    },
  ])
  assert.equal(view.defaultParent, 'bar')
  assert.equal(view.barId, 'bar')
  assert.deepEqual(
    [...view.folders],
    [
      ['a', 'Work'],
      ['b', 'Work / 资料'],
      ['c', 'Work'],
    ],
  )
  assert.deepEqual(
    view.links.map((link) => link.group),
    ['b', '', ''],
  )
  assert.equal(view.links[1].name, 'example.org')
  assert.equal(view.links[2].readOnly, true)
  assert(!view.destinations.has('managed'))
  assert.equal(matching(view.links, 'WORK mail inb').length, 1)
  assert.deepEqual(matching(view.links, 'unrelated'), [])
})
test('calendar arithmetic handles year rollover, DST and leap birthdays', () => {
  assert(validDay(2, 29))
  assert(!validDay(2, 30))
  assert(!validDay(4, 31))
  assert.equal(daysUntil({ month: 1, day: 1 }, new Date(2026, 11, 31, 23)), 1)
  assert.equal(daysUntil({ month: 2, day: 29 }, new Date(2027, 1, 28)), 0)
  assert.equal(daysUntil({ month: 2, day: 29 }, new Date(2028, 1, 28)), 1)
  assert.equal(daysUntil({ month: 3, day: 10 }, new Date(2026, 2, 7)), 3)
})
test('reject damaged or unsafe backups before saving', () => {
  const d = initial()
  assert.deepEqual(validate(structuredClone(d)), d)
  for (const patch of [
    { version: 3 },
    { links: [d.links[0], d.links[0]] },
    { notes: 42 },
    { settings: { ...d.settings, theme: 'unknown' } },
    { links: [{ ...d.links[0], url: 'javascript:bad()' }] },
    { birthdays: [{ id: '1', name: 'A', month: 11, day: 31 }] },
  ])
    assert.throws(() => validate({ ...d, ...patch }))
})
test('Mac apps use the paired Tailscale host only and keep separate paths and ports', () => {
  const host = 'mini.test.ts.net'
  const base = 'https://' + host
  const urls = [
    base + '/app/',
    base + ':8444/',
    base + '/app/',
    'http://' + host,
    base + '.attacker.invalid/',
    'https://user:password@' + host + '/',
    base + '/?token=abc',
    base + '/#key',
    'javascript:alert(1)',
    null,
  ]
  assert.deepEqual(
    serverApps(
      urls.map((url, i) => ({ name: 'App ' + i, url })),
      host,
    ),
    [
      { name: 'App 0', url: base + '/app/' },
      { name: 'App 1', url: base + ':8444/' },
    ],
  )
})

test('grid preferences support old backups and reject invalid dimensions', () => {
  const dashboard = initial()
  assert.equal(validate(dashboard).settings.layout, undefined)
  for (const layout of [
    null,
    { columns: 0, rows: 2 },
    { columns: 3, rows: 10 },
    { columns: '4', rows: 3 },
  ]) {
    dashboard.settings.layout = layout
    assert.throws(() => validate(dashboard))
  }
  dashboard.settings.layout = { columns: 5, rows: 2 }
  assert.equal(validate(dashboard).settings.layout.columns, 5)
})

test('known Mac server apps sharing one hostname have distinct artwork', async () => {
  const { artworkFor } = await import('../extension/icons.js')
  const path = (route) => artworkFor(new URL('https://mini.test.ts.net' + route), 'Renamed')
  const apps = [
    '/postingdesk/',
    '/deerbrowse/',
    '/moonrandom/',
    '/clash/',
    '/workout/',
    ':8444/',
    ':8446/',
  ].map(path)
  assert.equal(new Set(apps).size, 7)
  assert(!apps.includes('globe'))
  assert.equal(path('/deerbrowse/search'), 'deerbrowse')
  assert.equal(artworkFor(new URL('https://t.bilibili.com/')), 'bilibili')
  assert.equal(artworkFor(new URL('https://en.wikipedia.org/wiki/Test')), 'wikipedia.org')
  assert.equal(artworkFor(new URL('https://item.taobao.com/')), 'taobao.com')
  assert.equal(artworkFor(new URL('https://example.com/workout/')), 'globe')
})

test('favicon masks preserve silhouettes and contrast on light and dark backgrounds', async () => {
  const { faviconMask } = await import('../extension/icons.js')
  const mask = (...pixels) => {
    const data = new Uint8ClampedArray(pixels.flat())
    return faviconMask({ data, width: pixels.length, height: 1 })?.data.filter(
      (_, i) => i % 4 === 3,
    )
  }
  const light = [255, 255, 255, 255]
  const dark = [0, 0, 130, 255]
  const clear = [0, 0, 0, 0]
  assert.deepEqual([...mask(clear, dark, clear)], [0, 255, 0])
  assert.deepEqual([...mask(light, dark, light)], [38, 255, 38])
  assert.deepEqual([...mask(dark, light, dark)], [38, 255, 38])
  assert.equal(mask(clear, clear), undefined)
  assert.equal(mask(light, light), undefined)
})

test('language and font default independently in older backups and reject unsupported values', () => {
  const old = initial()
  delete old.settings.language
  delete old.settings.font
  const settings = validate(old).settings
  assert.equal(settings.language, 'zh-CN')
  assert.equal(settings.font, 'classic')
  for (const language of ['en', 'zh-CN']) {
    for (const font of ['cute', 'classic']) {
      const saved = { ...settings, language, font }
      assert.deepEqual(validate({ ...old, settings: saved }).settings, saved)
    }
  }
  for (const bad of [{ language: 'unsupported' }, { font: 42 }])
    assert.throws(() => validate({ ...old, settings: { ...settings, ...bad } }))
})
