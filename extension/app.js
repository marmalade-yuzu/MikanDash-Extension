import {
  daysUntil,
  defaults,
  engines,
  flattenBookmarks,
  matching,
  searchURL,
  siteURL,
  themes,
  validate,
} from './model.js'
import { change, read, subscribe } from './store.js'
import { icon, siteIcon } from './icons.js'

const $ = (selector) => document.querySelector(selector)
const all = (selector) => [...document.querySelectorAll(selector)]
function el(tag, text = '') {
  const element = document.createElement(tag)
  element.textContent = text
  return element
}
function button(label, symbol, action) {
  const b = el('button')
  b.type = 'button'
  if (symbol) b.append(icon(symbol))
  else b.textContent = label
  b.title = label
  b.setAttribute('aria-label', label)
  b.onclick = action
  return b
}
let timer
function notify(text) {
  const target = all('dialog[open]').at(-1) || document.body
  target.append($('#notice'))
  $('#notice').textContent = text
  $('#notice').hidden = false
  clearTimeout(timer)
  timer = setTimeout(() => ($('#notice').hidden = true), 3500)
}
window.addEventListener('unhandledrejection', (e) =>
  notify(e.reason.message || 'Could not save changes.'),
)
for (const placeholder of all('[data-icon]'))
  placeholder.replaceWith(icon(placeholder.dataset.icon))
for (const dialog of all('dialog')) {
  const close = button('Close', 'close', () => dialog.close())
  close.className = 'close'
  dialog.prepend(close)
  dialog.onclose = () => {
    if (dialog.contains($('#notice'))) document.body.append($('#notice'))
  }
  dialog.onclick = (e) => {
    if (e.target !== dialog) return
    const { left, top, right, bottom } = dialog.getBoundingClientRect()
    if (e.clientX < left || e.clientX > right || e.clientY < top || e.clientY > bottom)
      dialog.close()
  }
}

let data
try {
  data = await read()
} catch {
  notify('Storage is unavailable. Allow browser storage and reopen this page.')
  clearTimeout(timer)
  throw new Error('Storage unavailable')
}
let mode = 'web',
  folder = '',
  bookmarks = [],
  connected = false
const query = $('#query')
const folders = () => [...new Set(data.links.map((link) => link.folder).filter(Boolean))]
const pinned = () => data.links.filter((link) => link.folder === folder)
const sites = () => data.links.concat(bookmarks)
const openNew = (e) => data.settings.newTab || e.shiftKey || e.ctrlKey || e.metaKey
function go(url, event) {
  if (openNew(event)) window.open(url, '_blank', 'noopener,noreferrer')
  else location.assign(url)
}
function anchor(link) {
  const a = el('a')
  a.href = link.url
  a.title = link.name + ' · ' + new URL(link.url).hostname
  a.rel = 'noopener noreferrer'
  if (data.settings.newTab) a.target = '_blank'
  a.append(siteIcon(link), el('span', link.name))
  return a
}
function selectMode(next, focus = true) {
  mode = next
  for (const b of all('[data-mode]')) b.setAttribute('aria-pressed', b.dataset.mode === mode)
  const hints = {
    web: 'Search ' + data.settings.engine,
    sites: connected ? 'Find a shortcut or bookmark' : 'Find a shortcut',
    todo: 'Add a todo',
  }
  query.placeholder = hints[mode] + '…'
  query.setAttribute('aria-label', hints[mode])
  query.maxLength = mode === 'todo' ? 300 : 2048
  query.required = mode !== 'sites'
  if (focus) query.focus()
}
for (const b of all('[data-mode]')) b.onclick = () => selectMode(b.dataset.mode)
$('#search').onsubmit = async (e) => {
  e.preventDefault()
  const text = query.value.trim()
  if (mode === 'sites') {
    showSites(text)
    return
  }
  if (!text) return
  if (mode === 'web') {
    go(searchURL(data.settings, text), e)
    return
  }
  if (text.length > 300) return notify('Use 300 characters or fewer.')
  await addTask(text)
  if (query.value.trim() === text) query.value = ''
  showPage('tasks')
}
query.onkeydown = (e) => {
  if (e.key === 'Enter' && e.shiftKey && mode === 'web' && query.value.trim()) {
    e.preventDefault()
    go(searchURL(data.settings, query.value.trim()), e)
  }
}

function renderLinks() {
  if (!folders().includes(folder)) folder = ''
  const active = pinned()
  $('#links').replaceChildren(
    ...active.map((link, index) => {
      const card = el('div')
      const a = anchor(link)
      if (index < 9) a.append(el('kbd', index + 1))
      const edit = button('Edit ' + link.name, 'pen', () => showLink(link))
      card.append(a, edit)
      return card
    }),
  )
  if (!active.length) $('#links').append(el('small', 'Add a shortcut to pin it here.'))
  const tabs = folders().map((name) => {
    const b = button(name, null, () => {
      folder = folder === name ? '' : name
      renderLinks()
    })
    b.prepend(icon('folder'))
    b.setAttribute('aria-pressed', folder === name)
    return b
  })
  if (folder)
    tabs.unshift(
      button('Home', 'home', () => {
        folder = ''
        renderLinks()
      }),
    )
  if (connected) {
    const b = button('Bookmarks', null, () => showSites('', true))
    b.prepend(icon('bookmark'))
    tabs.push(b)
  }
  $('#folders').replaceChildren(...tabs)
  $('#folderNames').replaceChildren(...folders().map((name) => new Option(name, name)))
}

let editing
function showLink(link) {
  editing = link?.id
  $('#linkTitle').textContent = editing ? 'Edit shortcut' : 'Add shortcut'
  $('#linkName').value = link?.name || ''
  $('#url').value = link?.url || ''
  $('#folder').value = link?.folder ?? folder
  $('#removeLink').hidden = !editing
  $('#shortcut').showModal()
}
$('#addLink').onclick = $('#newSite').onclick = () => showLink()
$('#linkForm').onsubmit = async (e) => {
  e.preventDefault()
  const name = $('#linkName').value.trim()
  if (!name) return notify('Enter a shortcut name.')
  const item = {
    id: editing || crypto.randomUUID(),
    name,
    url: siteURL($('#url').value),
    folder: $('#folder').value.trim(),
  }
  await change((d) => {
    if (!editing) d.links.push(item)
    else d.links = d.links.map((link) => (link.id === editing ? item : link))
  })
  folder = item.folder
  renderLinks()
  $('#shortcut').close()
}
$('#removeLink').onclick = async () => {
  await change((d) => {
    d.links = d.links.filter((link) => link.id !== editing)
  })
  $('#shortcut').close()
}

let onlyBookmarks = false,
  limit = 60
function showSites(text = '', only = false) {
  onlyBookmarks = only
  $('#filter').value = text
  limit = 60
  renderSites()
  $('#library').showModal()
  $('#filter').select()
}
$('#all').onclick = () => showSites()
$('#filter').oninput = () => {
  limit = 60
  renderSites()
}
$('#more').onclick = () => {
  limit += 60
  renderSites()
}
function filtered() {
  return matching(onlyBookmarks ? bookmarks : sites(), $('#filter').value)
}
$('#filter').onkeydown = (e) => {
  if (e.key === 'Enter' && !e.isComposing && filtered().length) go(filtered()[0].url, e)
}
function move(link, offset) {
  return change((d) => {
    const siblings = d.links.filter((item) => item.folder === link.folder)
    const current = siblings.findIndex((item) => item.id === link.id)
    if (current < 0 || !siblings[current + offset]) return
    const i = d.links.indexOf(siblings[current]),
      j = d.links.indexOf(siblings[current + offset])
    ;[d.links[i], d.links[j]] = [d.links[j], d.links[i]]
  })
}
function renderSites() {
  if (!connected) onlyBookmarks = false
  const groups = connected ? ['All sites', 'Bookmarks'] : []
  $('#groups').replaceChildren(
    ...groups.map((name, index) => {
      const b = button(name, null, () => {
        onlyBookmarks = !!index
        limit = 60
        renderSites()
      })
      b.setAttribute('aria-pressed', onlyBookmarks === !!index)
      return b
    }),
  )
  const matches = filtered()
  const rows = matches.slice(0, limit).map((link) => {
    const row = el('li')
    const a = anchor(link)
    a.lastChild.append(el('small', (link.folder || 'Pinned') + ' · ' + new URL(link.url).hostname))
    row.append(a)
    if (link.bookmark) {
      row.append(
        icon('bookmark'),
        button('Pin ' + link.name, 'plus', () =>
          showLink({
            name: link.name.slice(0, 60),
            url: link.url,
            folder: '',
          }),
        ),
      )
    } else {
      const siblings = data.links.filter((item) => item.folder === link.folder)
      for (const offset of [-1, 1]) {
        const dir = offset === 1 ? 'down' : 'up'
        const b = button('Move ' + link.name + ' ' + dir, dir, () => move(link, offset))
        b.disabled = !siblings[siblings.indexOf(link) + offset]
        row.append(b)
      }
      row.append(button('Edit ' + link.name, 'pen', () => showLink(link)))
    }
    return row
  })
  $('#results').replaceChildren(...rows)
  if (!rows.length) $('#results').append(el('p', 'No sites found.'))
  $('#more').hidden = matches.length <= limit
}
async function refreshBookmarks() {
  connected = await chrome.permissions.contains({ permissions: ['bookmarks'] })
  bookmarks = connected ? flattenBookmarks(await chrome.bookmarks.getTree()) : []
  $('#connect').textContent = connected ? 'Disconnect' : 'Connect'
  if (mode === 'sites') selectMode(mode, false)
  renderLinks()
  if ($('#library').open) renderSites()
}
$('#connect').onclick = async () => {
  const permission = { permissions: ['bookmarks'] }
  if (connected) await chrome.permissions.remove(permission)
  else if (!(await chrome.permissions.request(permission))) notify('Bookmarks remain disconnected.')
  await refreshBookmarks()
}
window.addEventListener('focus', refreshBookmarks)
chrome.permissions.onRemoved.addListener(refreshBookmarks)
chrome.permissions.onAdded.addListener(refreshBookmarks)

// Notebook
function showPage(page) {
  for (const b of all('[data-page]')) {
    const active = page === b.dataset.page
    b.setAttribute('aria-pressed', active)
    $('#' + b.dataset.page).hidden = !active
  }
}
for (const b of all('[data-page]')) b.onclick = () => showPage(b.dataset.page)
function addTask(text) {
  return change((d) => d.tasks.push({ id: crypto.randomUUID(), text, done: false }))
}
$('#addTask').onsubmit = async (e) => {
  e.preventDefault()
  const field = $('#task')
  const text = field.value.trim()
  if (!text) return
  await addTask(text)
  if (field.value.trim() === text) field.value = ''
  field.focus()
}
function editTask(b, item) {
  const input = el('input')
  input.value = item.text
  input.maxLength = 300
  input.setAttribute('aria-label', 'Edit todo')
  b.replaceWith(input)
  input.select()
  input.onblur = () => {
    const text = input.value.trim()
    input.replaceWith(b)
    if (text && text !== item.text)
      change((d) => {
        const task = d.tasks.find((t) => t.id === item.id)
        if (task) task.text = text
      })
  }
  input.onkeydown = (e) => {
    if (e.isComposing) return
    if (e.key === 'Escape') input.value = item.text
    if (['Escape', 'Enter'].includes(e.key)) input.blur()
  }
}
function renderTasks() {
  const tasks = data.tasks.toSorted((a, b) => a.done - b.done)
  const done = tasks.filter((item) => item.done).length
  $('#count').textContent = tasks.length - done + ' open'
  $('progress').max = tasks.length || 1
  $('progress').value = done
  $('#clear').hidden = !done
  $('#empty').hidden = !!tasks.length
  $('#taskList').replaceChildren(
    ...tasks.map((item) => {
      const li = el('li')
      const toggle = el('input')
      toggle.type = 'checkbox'
      toggle.checked = item.done
      toggle.setAttribute('aria-label', 'Complete ' + item.text)
      toggle.onchange = () =>
        change((d) => {
          const task = d.tasks.find((t) => t.id === item.id)
          if (task) task.done = toggle.checked
        })
      const label = button(item.text, null, () => editTask(label, item))
      const remove = button('Delete ' + item.text, 'close', () =>
        change((d) => {
          d.tasks = d.tasks.filter((t) => t.id !== item.id)
        }),
      )
      li.append(toggle, label, remove)
      return li
    }),
  )
}
$('#clear').onclick = () =>
  change((d) => {
    d.tasks = d.tasks.filter((t) => !t.done)
  })
const memo = $('#memo')
let writing = 0
memo.oninput = async () => {
  const text = memo.value
  writing++
  $('#saved').textContent = 'Saving…'
  try {
    await change((d) => {
      d.notes = text
    })
    if (writing === 1) $('#saved').textContent = 'Saved locally'
  } catch (error) {
    $('#saved').textContent = 'Save failed'
    throw error
  } finally {
    writing--
  }
}

// Dates
let birthdayId
function birthdayForm(item) {
  birthdayId = item?.id
  $('#person').value = item?.name || ''
  $('#mm').value = item?.month || ''
  $('#dd').value = item?.day || ''
  $('#saveDay').textContent = item ? 'Save birthday' : 'Add birthday'
  $('#cancelEdit').hidden = !item
  $('#person').focus()
}
$('#birth').onclick = () => {
  birthdayForm()
  $('#birthdays').showModal()
}
$('#cancelEdit').onclick = () => birthdayForm()
$('#birthdayForm').onsubmit = async (e) => {
  e.preventDefault()
  const item = {
    id: birthdayId || crypto.randomUUID(),
    name: $('#person').value.trim(),
    month: +$('#mm').value,
    day: +$('#dd').value,
  }
  if (!item.name) return notify('Enter a name.')
  await change((d) => {
    d.birthdays = d.birthdays.filter((b) => b.id !== item.id)
    d.birthdays.push(item)
  })
  birthdayForm()
}
function renderDates() {
  const upcoming = data.birthdays
    .map((b) => ({ ...b, days: daysUntil(b) }))
    .sort((a, b) => a.days - b.days)
  const when = (b) =>
    b.days === 0 ? 'Today' : b.days === 1 ? 'Tomorrow' : 'in ' + b.days + ' days'
  const next = upcoming[0]
  $('#upcoming').textContent = next ? next.name + ' · ' + when(next) : 'Birthdays'
  $('#dates').replaceChildren(
    ...upcoming.map((b) => {
      const li = el('li')
      const name = el('span', b.name)
      const date = new Date(2000, b.month - 1, b.day).toLocaleDateString('en', {
        month: 'short',
        day: 'numeric',
      })
      name.append(el('small', date + ' · ' + when(b)))
      li.append(
        name,
        button('Edit ' + b.name, 'pen', () => birthdayForm(b)),
        button('Delete ' + b.name, 'close', async () => {
          await change((d) => {
            d.birthdays = d.birthdays.filter((item) => item.id !== b.id)
          })
          if (birthdayId === b.id) birthdayForm()
        }),
      )
      return li
    }),
  )
  if (!next) $('#dates').append(el('p', 'Add a birthday to see the next one here.'))
}
let lastDay
function tick() {
  const now = new Date()
  $('#clock').textContent = now.toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: data.settings.clock24 ? 'h23' : 'h12',
  })
  if (now.toDateString() === lastDay) return
  lastDay = now.toDateString()
  $('#weekday').textContent = now.toLocaleDateString('en', { weekday: 'long' })
  $('#month').textContent = now.toLocaleDateString('en', { month: 'long' })
  $('#day').textContent = now.getDate()
  renderDates()
}
setInterval(tick, 5000)
document.addEventListener('visibilitychange', tick)

// Preferences and backups
const fields = $('#preferences').elements
for (const name of themes) fields.theme.add(new Option(name))
for (const name of [...Object.keys(engines), 'Custom']) fields.engine.add(new Option(name))
fields.engine.onchange = () => {
  $('#custom').hidden = fields.engine.value !== 'Custom'
}
$('#settings').onclick = () => {
  for (const key of Object.keys(defaults)) {
    const field = fields.namedItem(key)
    field[field.type === 'checkbox' ? 'checked' : 'value'] = data.settings[key]
  }
  fields.engine.onchange()
  $('#options').showModal()
}
$('#preferences').onsubmit = async (e) => {
  e.preventDefault()
  const settings = {}
  for (const key of Object.keys(defaults)) {
    const field = fields.namedItem(key)
    settings[key] = field.type === 'checkbox' ? field.checked : field.value.trim()
  }
  if (!settings.title) return notify('Enter a dashboard title.')
  searchURL(settings, 'test')
  await change((d) => {
    d.settings = settings
  })
  $('#options').close()
}
$('#backup').onclick = async () => {
  const blob = new Blob([JSON.stringify(await read(), null, 2)], { type: 'application/json' })
  const a = el('a')
  a.href = URL.createObjectURL(blob)
  a.download = 'MikanDash-' + new Date().toISOString().slice(0, 10) + '.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 10000)
}
$('#restore').onclick = () => $('#file').click()
$('#file').onchange = async (e) => {
  const [file] = e.target.files
  if (!file) return
  e.target.value = ''
  if (file.size > 8 * 1024 * 1024) return notify('Backup exceeds 8 MB.')
  let backup
  try {
    backup = validate(JSON.parse(await file.text()))
  } catch {
    return notify('Invalid MikanDash backup. Nothing changed.')
  }
  if (!confirm('Replace all local dashboard data with this backup?')) return
  await change((d) => {
    for (const key of Object.keys(d)) d[key] = backup[key]
  })
  $('#options').close()
  notify('Backup restored.')
}

function renderSettings() {
  const s = data.settings
  document.title = s.title
  const split = s.title.match(/^(.+?)([A-Z][a-z]+)$/)
  $('#title').replaceChildren(split ? split[1] : s.title, el('em', split?.[2] || ''))
  document.body.dataset.theme = s.theme
  document.body.classList.toggle('pattern', s.pattern)
  document.body.classList.toggle('keys', s.keys)
  $('aside').hidden = !s.notebook
  $('[data-mode="todo"]').hidden = !s.notebook
  selectMode(mode === 'todo' && !s.notebook ? 'web' : mode, false)
  tick()
}
document.onkeydown = (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing || $('dialog[open]')) return
  if (e.key === 'Escape' && e.target === query) {
    e.preventDefault()
    query.value = ''
    query.blur()
    return
  }
  if (e.target.matches('input,textarea,select') || !data.settings.keys) return
  if (e.key === 'Escape' && folder) {
    folder = ''
    renderLinks()
  }
  const next = { '/': 'web', q: 'web', w: 'sites', e: 'todo' }[e.key.toLowerCase()]
  if (next && (next !== 'todo' || data.settings.notebook)) {
    e.preventDefault()
    selectMode(next)
  }
  if (/^[1-9]$/.test(e.key) && pinned()[e.key - 1]) go(pinned()[e.key - 1].url, e)
}

function render(next, previous = {}) {
  data = next
  const changed = (key) => JSON.stringify(next[key]) !== JSON.stringify(previous[key])
  if (changed('settings')) renderSettings()
  if (changed('links') || changed('settings')) {
    renderLinks()
    if ($('#library').open) renderSites()
  }
  if (changed('tasks')) renderTasks()
  if (changed('birthdays')) renderDates()
  if (!writing && changed('notes') && memo.value !== data.notes) memo.value = data.notes
}
subscribe((next) => render(next, data))
render(data)
await refreshBookmarks()
