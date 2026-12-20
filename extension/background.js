import { read } from './store.js'
import { validate } from './model.js'
import { merge, notebook, pairing, same } from './sync.js'

const storage = chrome.storage.local
const status = (syncStatus) => storage.set({ syncStatus })
const locked = (fn) => navigator.locks.request('dashboard', fn)
const alarm = 'mikansync'
const origin = (host) => 'https://' + host
let timer
let lastAttempt = 0

async function request(device, path = '', body = {}) {
  for (const host of [device.lan, device.tail]) {
    if (!(await chrome.permissions.contains({ origins: [origin(host) + '/*'] }))) continue
    let response
    try {
      response = await fetch(origin(host) + '/api/sync' + path, {
        method: 'POST',
        redirect: 'error',
        credentials: 'omit',
        cache: 'no-store',
        headers: { Authorization: 'Bearer ' + device.token, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(host === device.lan ? 2000 : 9000),
      })
    } catch {
      continue
    }
    if (response.status === 401)
      throw Error(
        path === '/pair' ? '配对码已过期或已使用，请重新获取。' : '授权失效，请断开后重新配对。',
      )
    if (response.status === 409) return null
    if (response.status === 400) throw Error('请检查记事本容量和内容后重试。')
    if (!response.ok || !response.headers.get('content-type')?.includes('application/json'))
      continue
    return { ...(await response.json()), host }
  }
  throw Error('离线 · 已保存到本机。请检查局域网、Tailscale 或网站权限。')
}

async function sync(device, resolution) {
  lastAttempt = Date.now()
  for (let attempt = 0; attempt < 3; attempt++) {
    const { data, revision, host } = await request(device)
    const remote = notebook(data)
    const next = await locked(async () => {
      const dashboard = await read()
      const { syncBase, syncStatus } = await storage.get(['syncBase', 'syncStatus'])
      const local = notebook(dashboard)
      const choice =
        resolution &&
        resolution.id === syncStatus?.id &&
        syncStatus.revision === revision &&
        same(notebook(syncStatus.local), local)
          ? resolution.choice
          : null
      const result = merge(syncBase && notebook(syncBase), local, remote, choice)
      if (result.conflicts.length && !choice) {
        await status({
          message: '有修改冲突，请选择保留的版本。',
          id: crypto.randomUUID(),
          revision,
          local,
          conflicts: result.conflicts,
        })
        return
      }
      // Persist the merged draft before upload. A dropped response is safe to retry.
      const merged = notebook(result.data)
      const update = {}
      if (!same(local, merged)) update.dashboard = validate({ ...dashboard, ...merged })
      if (!syncBase || !same(notebook(syncBase), remote)) update.syncBase = remote
      if (Object.keys(update).length) await storage.set(update)
      return merged
    })
    if (!next) return
    let connection = host
    if (!same(next, remote)) {
      const saved = await request(device, '', { revision, data: next })
      if (!saved) continue
      connection = saved.host
      await locked(async () => {
        const dashboard = await read()
        const syncBase = notebook(saved.data)
        // Preserve edits made while the upload was in flight.
        const update = { syncBase }
        if (!same(syncBase, next) && same(notebook(dashboard), next))
          update.dashboard = validate({ ...dashboard, ...syncBase })
        await storage.set(update)
      })
    }
    await status({ message: connection === device.lan ? 'LAN' : 'Tailscale', at: Date.now() })
    return
  }
  throw Error('同步期间内容有变化，稍后重试。')
}

function releaseAccess(device) {
  return chrome.permissions.remove({
    origins: [device.lan, device.tail].map((h) => origin(h) + '/*'),
  })
}

async function run(message) {
  let { syncDevice: device } = await storage.get('syncDevice')
  if (message.type === 'pair' && !device) {
    const invite = pairing(message.code)
    let token
    try {
      token = (await request(invite, '/pair')).token
    } catch (error) {
      await releaseAccess(invite)
      throw error
    }
    if (!/^[\w-]{43}$/.test(token)) throw Error('配对响应无效。')
    device = { ...invite, token }
    await storage.set({ syncDevice: device })
    await chrome.alarms.create(alarm, { periodInMinutes: 1 })
  }
  if (!device) return
  if (message.type === 'clash') return openClash()
  if (message.type === 'disconnect') {
    let revoked = true
    try {
      await request(device, '/disconnect')
    } catch {
      revoked = false
    }
    await storage.remove(['syncDevice', 'syncBase', 'syncStatus'])
    await chrome.alarms.clear(alarm)
    await releaseAccess(device)
    return revoked ? '' : '本机已断开。无法连接服务器撤销授权。'
  }
  if (message.type === 'wake' && Date.now() - lastAttempt < 15000) return
  await sync(device, message.resolution)
}

let queue = Promise.resolve()
function enqueue(message) {
  queue = queue
    .then(() => run(message))
    .catch(async (error) => {
      await status({ message: error.message })
      return error.message
    })
  return queue
}
chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.id !== chrome.runtime.id) return
  enqueue(message).then(reply)
  return true
})
chrome.storage.local.onChanged.addListener(({ dashboard }) => {
  if (!dashboard?.newValue) return
  const draft = notebook(dashboard.newValue)
  if (dashboard.oldValue && same(draft, notebook(dashboard.oldValue))) return
  clearTimeout(timer)
  timer = setTimeout(async () => {
    const { syncDevice, syncBase } = await storage.get(['syncDevice', 'syncBase'])
    if (syncDevice && (!syncBase || !same(draft, notebook(syncBase)))) enqueue({ type: 'edit' })
  }, 900)
})
chrome.alarms.onAlarm.addListener((a) => {
  if (a.name === alarm) enqueue({ type: 'wake' })
})
async function startup() {
  if ((await storage.get('syncDevice')).syncDevice) {
    await chrome.alarms.create(alarm, { periodInMinutes: 1 })
    enqueue({ type: 'wake' })
  }
}
chrome.runtime.onStartup.addListener(startup)
chrome.runtime.onInstalled.addListener(startup)

// The console keeps its own login. Never attach the notebook credential.
chrome.action.onClicked.addListener(openClash)
async function openClash() {
  const { syncDevice: device } = await storage.get('syncDevice')
  if (!device) return chrome.tabs.create({ url: chrome.runtime.getURL('index.html#sync') })
  let url = origin(device.tail) + '/clash/'
  try {
    const lan = origin(device.lan) + '/clash/'
    const r = await fetch(lan, {
      credentials: 'omit',
      redirect: 'error',
      signal: AbortSignal.timeout(1500),
    })
    if (r.ok || r.status === 401) url = lan
  } catch {
    /* Away from home */
  }
  await chrome.windows.create({ type: 'popup', url, width: 560, height: 760 })
}
