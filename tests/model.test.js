import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  initial,
  siteURL,
  searchURL,
  flattenBookmarks,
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
test('bookmark paths and multi-term matching', () => {
  const list = flattenBookmarks([
    {
      title: 'Bar',
      children: [
        {
          title: 'Work',
          children: [
            { title: 'Inbox', url: 'https://mail.example.org' },
            { title: 'Bad', url: 'javascript:alert(0)' },
          ],
        },
      ],
    },
  ])
  assert.equal(list.length, 1)
  assert.equal(list[0].folder, 'Bar / Work')
  assert.equal(matching(list, 'WORK mail inb').length, 1)
  assert.deepEqual(matching(list, 'unrelated'), [])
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
    { version: 2 },
    { links: [d.links[0], d.links[0]] },
    { notes: 42 },
    { settings: { ...d.settings, theme: 'unknown' } },
    { links: [{ ...d.links[0], url: 'javascript:bad()' }] },
    { birthdays: [{ id: '1', name: 'A', month: 11, day: 31 }] },
  ])
    assert.throws(() => validate({ ...d, ...patch }))
})
