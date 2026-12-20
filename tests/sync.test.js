import { test } from 'node:test'
import assert from 'node:assert/strict'
import { merge, notebook, pairing } from '../extension/sync.js'

const task = { id: '1', text: 'plan', done: false }
const birthday = { id: '2', name: 'A', month: 2, day: 29 }
const base = { tasks: [task], birthdays: [birthday], notes: 'old' }

test('only notebook data is projected, never browser data or credentials', () => {
  const extra = { links: [{ url: 'secret' }], token: 'secret', settings: {} }
  assert.deepEqual(notebook({ ...base, ...extra, tasks: [{ ...task, ...extra }] }), base)
})

test('pairing only accepts private IPv4 and tailnet hosts', () => {
  const ok = 'mikan1|192.168.3.77|mini.test.ts.net|' + 'a'.repeat(43)
  assert.equal(pairing(ok).lan, '192.168.3.77')
  for (const ip of [
    '192.168.999.1',
    '10.0.0.1/',
    '172.32.0.1',
    '127.0.0.1',
    '8.8.8.8',
    '10.02.0.1',
  ])
    assert.throws(() => pairing(ok.replace('192.168.3.77', ip)))
  assert.throws(() => pairing(ok.replace('ts.net', 'ts.net.example.org')))
  assert.throws(() => pairing(ok + '|extra'))
})

test('first pairing preserves both notebooks and deduplicates birthdays', () => {
  const local = { ...base, birthdays: [{ ...birthday, id: '3' }], notes: '' }
  const remote = { ...base, tasks: [{ ...task, id: '4' }] }
  const result = merge(null, local, remote)
  assert.deepEqual(result.data, { ...base, tasks: [...remote.tasks, task] })
  assert.deepEqual(result.conflicts, [])
})

test('independent fields, additions and deletions merge offline', () => {
  const local = { ...base, tasks: [{ ...task, done: true }], birthdays: [] }
  const remote = {
    ...base,
    tasks: [
      { ...task, text: 'go' },
      { ...task, id: '3' },
    ],
    notes: 'remote',
  }
  const { data, conflicts } = merge(base, local, remote)
  assert.deepEqual(data, {
    ...remote,
    tasks: [{ ...task, text: 'go', done: true }, remote.tasks[1]],
    birthdays: [],
  })
  assert.deepEqual(conflicts, [])
  assert.deepEqual(merge(remote, data, data), { data, conflicts: [] })
  assert.deepEqual(merge(base, base, local).data, local)
})

test('competing edits, delete vs edit and incompatible dates require review', () => {
  const local = { notes: 'draft', tasks: [], birthdays: [{ ...birthday, day: 20 }] }
  const remote = {
    notes: 'another',
    tasks: [{ ...task, text: 'edited' }],
    birthdays: [{ ...birthday, month: 3 }],
  }
  assert.equal(merge(base, local, remote).conflicts.length, 3)
  assert.deepEqual(merge(base, local, remote, 'local').data, local)
  assert.deepEqual(merge(base, local, remote, 'server').data, remote)
})
