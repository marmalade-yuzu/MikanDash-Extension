import { t } from './i18n.js'
// Only probe a second origin before starting a thread. T3 binds the handle to
// one browser session, and retrying an ambiguous send could create two turns.
async function request(device, host, body, signal) {
  const origin = 'https://' + host
  if (!(await chrome.permissions.contains({ origins: [origin + '/*'] })))
    throw Error('请允许扩展访问 Mac 的地址。')
  const response = await fetch(origin + '/api/sync/t3', {
    method: 'POST',
    credentials: 'include',
    cache: 'no-store',
    redirect: 'error',
    headers: { Authorization: 'Bearer ' + device.token, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.any([
      signal,
      AbortSignal.timeout(body.chat || body.message ? 23000 : 4500),
    ]),
  })
  if (!response.headers.get('content-type')?.includes('application/json'))
    throw Error('请更新 Mac 上的 MikanDash。')
  const result = await response.json()
  if (response.ok) return result
  if (response.status === 401) {
    if (result.error) throw Error('请在设置中重新配对 Mac。')
    throw Error('请打开 T3 完成浏览器配对，再重试。')
  }
  if (response.status === 409) throw Error('对话已过期。请打开 T3 继续，或新建对话。')
  throw Error(result.message || '无法连接 T3 Code。')
}

export function notebookChat() {
  const $ = (selector) => document.querySelector(selector)
  const form = $('#chatForm')
  const input = $('#chatInput')
  const send = $('#chatSend')
  const retry = $('#chatRetry')
  const fresh = $('#chatNew')
  const open = $('#chatOpen')
  const log = $('#chatLog')
  const status = $('#chatStatus')
  let device, host, handle, timer, controller, connecting
  let state = 'idle',
    statusKey = ''
  const visible = () => !document.hidden && !$('#chat').hidden && !$('aside').hidden

  function controls() {
    send.disabled = state !== 'ready' || !input.value.trim()
    input.readOnly = state === 'sending'
    retry.hidden = state !== 'error'
    retry.textContent = t(handle ? '检查回复' : '重试')
    fresh.hidden = !handle
    fresh.disabled = state === 'sending'
  }
  function update(next, text) {
    state = next
    statusKey = text
    localize()
  }
  function localize() {
    status.textContent = t(statusKey)
    controls()
  }
  function link(hostname, path = '/') {
    const url = new URL('https://' + hostname + ':8444/')
    url.pathname = path
    open.href = url.href
  }
  function reset() {
    controller?.abort()
    controller = new AbortController()
    clearTimeout(timer)
    handle = host = null
    log.replaceChildren()
    input.value = ''
    if (device) link(device.tail)
    else open.removeAttribute('href')
    update('idle', '')
    refresh()
  }

  async function probe(signal) {
    update('connecting', '正在连接 T3 Code…')
    let failure
    for (const candidate of [device.tail, device.lan]) {
      if (signal.aborted) return
      try {
        const result = await request(device, candidate, {}, signal)
        if (signal.aborted) return
        if (!result.ready) throw Error('请更新 Mac 上的 MikanDash。')
        host = candidate
        link(host)
        update('ready', host === device.tail ? '已连接 · Tailscale' : '已连接 · 局域网')
        return
      } catch (error) {
        // Offer the first reachable host for browser pairing.
        if (!failure && !signal.aborted && error.name === 'Error') {
          failure = error
          link(candidate)
        }
      }
    }
    if (signal.aborted) return
    if (!failure) link(device.tail)
    update('error', failure?.message || '无法连接 Mac。请检查局域网或 Tailscale。')
  }

  function bubble(role, text) {
    const line = document.createElement('p')
    if (role === 'user') line.className = 'outgoing'
    line.textContent = text
    return line
  }
  function wait(delay) {
    update('pending', '思考中…')
    if (visible()) timer = setTimeout(refresh, delay)
  }
  async function turn(signal, message) {
    const body = handle ? { chat: handle } : {}
    if (message) body.message = message
    update(message ? 'sending' : 'reading', message ? '发送中…' : '思考中…')
    try {
      const result = await request(device, host, body, signal)
      if (signal.aborted) return
      if (message) {
        if (!result.chat || !result.path) throw Error('请在 T3 中检查发送状态。')
        handle = result.chat
        link(host, result.path)
        log.append(bubble('user', message))
        log.scrollTop = log.scrollHeight
        input.value = ''
        wait(500)
        return
      }
      if (result.messages.length) {
        const follow = log.scrollHeight - log.scrollTop - log.clientHeight < 30
        log.replaceChildren(...result.messages.map((m) => bubble(m.role, m.text)))
        if (follow) log.scrollTop = log.scrollHeight
      }
      if (['pending', 'queued', 'running', 'starting', 'preparing'].includes(result.state))
        wait(1300)
      else if (result.state === 'completed') update('ready', '')
      else if (result.state === 'waiting') update('error', '需要确认，请打开 T3 继续。')
      else update('error', '对话已暂停，请在 T3 中查看。')
    } catch (error) {
      if (signal.aborted) return
      const fallback = message ? '发送状态未知，请先在 T3 中查看。' : '无法读取回复。'
      update('error', error.name === 'Error' ? error.message : fallback)
    }
  }

  function refresh() {
    clearTimeout(timer)
    if (!device || !visible()) return
    if (state === 'idle') connecting = probe(controller.signal)
    else if (state === 'pending') turn(controller.signal)
  }
  function connect(next) {
    if (device?.token === next?.token) return
    device = next
    reset()
  }
  // Hand off to the same composer and session. Only a fresh submission can
  // wait for the initial connection. Retry never sends a pending draft.
  function fromBar(text) {
    if (!device || !visible()) return '请先配对 Mac。'
    if (input.value) return '请先处理记事本中的草稿。新消息仍在搜索栏中。'
    if (state !== 'ready' && state !== 'connecting' && state !== 'error')
      return '请等待 T3 回复后再发送。'
    input.value = text
    controls()
    const signal = controller.signal
    const submit = () => {
      if (!signal.aborted && input.value === text && !send.disabled) form.requestSubmit()
    }
    if (state === 'connecting') connecting.then(submit)
    else submit()
  }
  document.addEventListener('visibilitychange', refresh)
  retry.onclick = () => {
    if (handle) turn(controller.signal)
    else connecting = probe(controller.signal)
  }
  fresh.onclick = reset
  input.oninput = controls
  input.onkeydown = (event) => {
    if (event.key !== 'Enter' || event.isComposing || event.shiftKey) return
    event.preventDefault()
    if (!send.disabled) form.requestSubmit()
  }
  form.onsubmit = (event) => {
    event.preventDefault()
    if (!send.disabled && device) turn(controller.signal, input.value.trim())
  }
  return { connect, refresh, fromBar, localize }
}
