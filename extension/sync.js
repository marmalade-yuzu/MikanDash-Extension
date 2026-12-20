// The only fields allowed across the network, including after a backup import.
export function notebook({ tasks, birthdays, notes }) {
  return {
    tasks: tasks.map(({ id, text, done }) => ({ id, text, done })),
    birthdays: birthdays.map(({ id, name, month, day }) => ({ id, name, month, day })),
    notes,
  }
}

export function pairing(value) {
  const [version, lan, tail, token, ...extra] = value.trim().split('|')
  if (
    version !== 'mikan1' ||
    extra.length ||
    !/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(lan) ||
    !/^\d{1,3}(\.\d{1,3}){3}$/.test(lan) ||
    lan.split('.').some((n) => +n > 255 || String(+n) !== n) ||
    !/^[a-z0-9-]+\.[a-z0-9-]+\.ts\.net$/.test(tail) ||
    !/^[a-zA-Z0-9_-]{43}$/.test(token)
  )
    throw Error('请从 Mac 上的 MikanDash 复制有效的配对码。')
  return { lan, tail, token }
}

export const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const index = (rows) => new Map(rows.map((row) => [row.id, row]))

// Absence relative to the last shared version means deletion. No device clocks.
export function merge(base, local, remote, choice) {
  const conflicts = []
  function resolve(label, old, here, there) {
    if (same(here, there) || same(there, old)) return here
    if (same(here, old)) return there
    conflicts.push({ label, here, there })
    return choice === 'server' ? there : here
  }
  function rows(key) {
    const old = index(base?.[key] || []),
      here = index(local[key]),
      there = index(remote[key])
    const merged = []
    for (const id of new Set([...there.keys(), ...here.keys()])) {
      const a = here.get(id),
        b = there.get(id),
        prior = old.get(id)
      const label = key === 'tasks' ? '待办' : '生日'
      let item
      if (prior && a && b) {
        item = { id }
        for (const k of Object.keys(prior)) {
          if (k === 'id' || k === 'day') continue
          if (k === 'month') {
            const date = (r) => ({ month: r.month, day: r.day })
            Object.assign(item, resolve(a.name, date(prior), date(a), date(b)))
          } else item[k] = resolve(label, prior[k], a[k], b[k])
        }
      } else item = resolve(label, prior, a, b)
      if (!item) continue
      // An existing birthday may have been entered independently before pairing.
      if (
        !base &&
        key === 'birthdays' &&
        !b &&
        remote.birthdays.some(
          (r) => r.name === item.name && r.month === item.month && r.day === item.day,
        )
      )
        continue
      merged.push(item)
    }
    return merged
  }
  const data = {
    tasks: rows('tasks'),
    birthdays: rows('birthdays'),
    notes: resolve('笔记', base?.notes ?? '', local.notes, remote.notes),
  }
  return { data, conflicts }
}
