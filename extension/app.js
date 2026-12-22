import { bindLanguage, locale, t } from './i18n.js'
import { notebookChat } from './chat.js'
import { pairing } from './sync.js'
import {
  daysUntil,
  defaults,
  engines,
  matching,
  searchURL,
  siteURL,
  themes,
  validate,
  ValidationError,
} from './model.js'
import {
  addAppBookmarks,
  bookmarkView,
  listServerApps,
  removeBookmarks,
  reorderBookmark,
  saveBookmark,
} from './bookmarks.js'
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
  notify(e.reason instanceof ValidationError ? t(e.reason.message) : t('操作失败，请稍后重试。')),
)
for (const field of all('input[required]')) {
  field.addEventListener('invalid', () => {
    if (field.validity.valueMissing) field.setCustomValidity(t('请填写此项。'))
    else if (field.type === 'number')
      field.setCustomValidity(t('请输入 {0} 到 {1} 之间的整数。', field.min, field.max))
  })
  field.addEventListener('input', () => field.setCustomValidity(''))
}
for (const placeholder of all('[data-icon]'))
  placeholder.replaceWith(icon(placeholder.dataset.icon))
for (const dialog of all('dialog')) {
  const close = button(t('关闭'), 'close', () => dialog.close())
  close.className = 'close'
  dialog.prepend(close)
  dialog.onclose = () => {
    for (const field of dialog.querySelectorAll('input[required]')) field.setCustomValidity('')
    if (dialog.contains($('#notice'))) document.body.append($('#notice'))
  }
  dialog.onclick = (e) => {
    if (e.target !== dialog) return
    const { left, top, right, bottom } = dialog.getBoundingClientRect()
    if (e.clientX < left || e.clientX > right || e.clientY < top || e.clientY > bottom)
      dialog.close()
  }
}

const applyLanguage = bindLanguage(document.body)
let data
try {
  data = await read()
} catch {
  notify(t('无法访问本地存储。请允许浏览器存储数据后重新打开此页。'))
  clearTimeout(timer)
  throw new Error('Local storage unavailable')
}
let mode = 'web',
  folder = null,
  browserView = null
const query = $('#query')
const sites = () => browserView?.links ?? data.links
const folders = () =>
  browserView?.folders ??
  new Map(data.links.filter((l) => l.folder).map((l) => [l.folder, l.folder]))
// null means all, '' means loose links across the browser's built-in containers.
const groupsFor = () => new Map([[null, t('全部')], ['', t('未分组')], ...folders()])
const inGroup = (group) =>
  group === null ? sites() : sites().filter((link) => (link.group ?? link.folder) === group)
const itemType = () => (browserView ? t('书签') : t('快捷方式'))
const openNew = (e) => data.settings.newTab || e.shiftKey || e.ctrlKey || e.metaKey
function go(url, event) {
  if (openNew(event)) window.open(url, '_blank', 'noopener,noreferrer')
  else location.assign(url)
}
function anchor(link, label = el('span', link.name)) {
  const a = el('a')
  a.href = link.url
  a.title = link.name + ' · ' + new URL(link.url).hostname
  a.rel = 'noopener noreferrer'
  if (data.settings.newTab) a.target = '_blank'
  a.append(siteIcon(link), label)
  return a
}
const chatMode = $('[data-mode=chat]')
let barDraft = ''
function selectMode(next, focus = true) {
  if (next === 'chat' && chatMode.hidden) return
  // Keep private prompts separate from web searches, including on disconnect.
  if ((mode === 'chat') !== (next === 'chat')) {
    const previous = query.value
    query.value = barDraft
    barDraft = previous
  }
  mode = next
  for (const b of all('[data-mode]')) b.setAttribute('aria-pressed', b.dataset.mode === mode)
  const hints = {
    web:
      data.settings.engine === 'Custom'
        ? t('搜索网页')
        : t('使用{0}搜索', engineLabel(data.settings.engine)),
    sites: browserView ? t('查找浏览器书签') : t('查找快捷方式'),
    todo: t('添加待办'),
    chat: t('问问 T3 Code'),
  }
  query.placeholder = hints[mode] + '…'
  query.setAttribute('aria-label', hints[mode])
  query.setCustomValidity('')
  $('#search button').setAttribute('aria-label', hints[mode])
  query.maxLength = mode === 'chat' ? $('#chatInput').maxLength : mode === 'todo' ? 300 : 2048
  query.enterKeyHint = mode === 'chat' ? 'send' : mode === 'todo' ? 'go' : 'search'
  $('#search > svg').replaceWith(icon(mode === 'chat' ? 'chat' : 'search'))
  $('aside').hidden = !data.settings.notebook && mode !== 'chat'
  if (mode === 'chat' && focus) showPage('chat')
  else chat.refresh()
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
  if (mode === 'chat') {
    if (chatMode.hidden) return
    showPage('chat')
    $('#chat').scrollIntoView({ block: 'nearest' })
    const warning = chat.fromBar(text)
    if (warning) notify(t(warning))
    else query.value = ''
    return
  }
  if (text.length > 300) return notify(t('待办内容不能超过 300 个字符。'))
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

function gridCapacity() {
  const style = getComputedStyle($('#links'))
  return Number(style.getPropertyValue('--columns')) * Number(style.getPropertyValue('--rows'))
}
let pageSize = gridCapacity()
let tilePage = 0

// Layout changes are local. Tile moves use the same backing store as the library.
let arranging = false
let picked = null
let dragging = null

function setArranging(enabled) {
  arranging = enabled
  picked = dragging = null
  $('#layoutTools').hidden = !enabled
  $('#linkActions').hidden = enabled
  renderTiles(tilePage)
  $(enabled ? '#finishLayout' : '#arrange').focus({ preventScroll: true })
}
$('#arrange').onclick = () => setArranging(true)
$('#finishLayout').onclick = () => setArranging(false)
for (const field of [$('#columns'), $('#rows')]) {
  field.onchange = () => {
    const layout = { columns: Number($('#columns').value), rows: Number($('#rows').value) }
    return change((d) => {
      d.settings.layout = layout
    })
  }
}

function updateMoveHint() {
  if (picked && !sites().some((item) => item.id === picked.id)) picked = null
  for (const tile of all('#links .layoutTile'))
    tile.setAttribute('aria-pressed', tile.dataset.id === picked?.id)
  $('#moveHint').textContent = picked
    ? t('已选「{0}」，点击目标位置，可先翻页。按 Esc 取消。', picked.name)
    : t('拖动卡片，或依次点击两张卡片。') +
      (browserView ? t('顺序会写入浏览器书签。') : t('更改自动保存。'))
}

async function placeTile(source, target) {
  picked = null
  updateMoveHint()
  if (source.id === target.id || writingBookmarks) return
  const items = sites()
  const from = items.findIndex((item) => item.id === source.id)
  const to = items.findIndex((item) => item.id === target.id)
  if (from < 0 || to < 0 || source.readOnly || target.readOnly) return
  if ((source.parentId ?? source.folder) !== (target.parentId ?? target.folder)) {
    const destination = browserView
      ? browserView.destinations.get(target.parentId)
      : target.folder || t('未分组')
    if (!destination || !confirm(t('将「{0}」移到「{1}」中吗？', source.name, destination))) return
  }
  await move(source, target, Math.sign(to - from))
  if (arranging) {
    renderTiles(tilePage, source.id)
    all('#links .layoutTile')
      .find((tile) => tile.dataset.id === source.id)
      ?.focus({ preventScroll: true })
  }
}

function layoutTile(link) {
  const tile = el('button')
  tile.className = 'layoutTile'
  tile.dataset.id = link.id
  tile.title = link.name + ' · ' + (link.folder || t('未分组'))
  tile.append(siteIcon(link), el('span', link.name))
  if (link.readOnly) {
    tile.disabled = true
    tile.title += ' · ' + t('只读')
    return tile
  }
  tile.onclick = () => {
    if (picked) return placeTile(picked, link)
    picked = link
    updateMoveHint()
  }
  enableDrag(tile, link)
  return tile
}

function enableDrag(tile, link) {
  tile.draggable = true
  tile.ondragstart = (e) => {
    dragging = link
    picked = null
    updateMoveHint()
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('application/x-mikandash-tile', link.id)
    tile.classList.add('dragging')
  }
  tile.ondragover = (e) => {
    if (!dragging || dragging.id === link.id) return
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    tile.classList.add('dropTarget')
  }
  tile.ondragleave = (e) => {
    if (!tile.contains(e.relatedTarget)) tile.classList.remove('dropTarget')
  }
  tile.ondragend = () => {
    dragging = null
    tile.classList.remove('dragging')
    for (const target of all('.dropTarget')) target.classList.remove('dropTarget')
  }
  tile.ondrop = (e) => {
    e.preventDefault()
    tile.classList.remove('dropTarget')
    const source = dragging
    dragging = null
    if (source && e.dataTransfer.getData('application/x-mikandash-tile') === source.id)
      return placeTile(source, link)
  }
}

function renderTiles(page, revealId) {
  const active = inGroup(folder)
  const pages = Math.max(1, Math.ceil(active.length / pageSize))
  const index = revealId ? active.findIndex((link) => link.id === revealId) : -1
  tilePage = index >= 0 ? Math.floor(index / pageSize) : Math.max(0, Math.min(page, pages - 1))
  const start = tilePage * pageSize
  const visibleTiles = active.slice(start, start + pageSize)
  $('#prevTiles').disabled = tilePage === 0
  $('#nextTiles').disabled = tilePage === pages - 1
  $('#tilePager').setAttribute('aria-hidden', pages === 1)
  $('#tilePage').textContent = `${tilePage + 1} / ${pages}`
  $('#links').replaceChildren(
    ...visibleTiles.map((link) => {
      if (arranging) return layoutTile(link)
      const card = el('div')
      card.append(anchor(link))
      if (!link.readOnly) card.append(button(t('编辑 {0}', link.name), 'pen', () => showLink(link)))
      return card
    }),
  )
  if (arranging) updateMoveHint()
  if (!active.length)
    $('#links').append(el('small', browserView ? t('这里还没有书签。') : t('这里还没有快捷方式。')))
}
$('#prevTiles').onclick = () => renderTiles(tilePage - 1)
$('#nextTiles').onclick = () => renderTiles(tilePage + 1)

function renderLinks(revealId) {
  const groups = groupsFor()
  if (!groups.has(folder)) {
    folder = null
    tilePage = 0
  }
  renderTiles(tilePage, revealId)
  const tabs = [...groups].map(([key, name]) => {
    const b = button(name, null, () => {
      if (folder === key) return
      folder = key
      $('#folders [aria-pressed=true]').setAttribute('aria-pressed', 'false')
      b.setAttribute('aria-pressed', 'true')
      renderTiles(0)
    })
    b.prepend(icon(key === null ? 'grid' : key ? 'folder' : 'list'))
    b.setAttribute('aria-pressed', folder === key)
    return b
  })
  $('#folders').replaceChildren(...tabs)
  for (const b of [$('#addLink'), $('#newSite')]) {
    b.replaceChildren(icon('plus'), t('添加{0}', itemType()))
    b.disabled = !!browserView && !browserView.defaultParent
  }
}

let editing
function showLink(link) {
  editing = link
  $('#linkTitle').textContent = editing ? t('编辑{0}', itemType()) : t('添加{0}', itemType())
  $('#saveLink').textContent = t('保存{0}', itemType())
  $('#linkName').maxLength = browserView ? Math.max(1024, link?.name.length ?? 0) : 60
  $('#linkName').value = link?.name || ''
  $('#url').value = link?.url || ''
  $('#localFolder').hidden = !!browserView
  $('#browserFolder').hidden = $('#createFolder').hidden = $('#writeNotice').hidden = !browserView
  const current = $('#library').open ? libraryFolder : folder
  if (browserView) {
    const { destinations, defaultParent } = browserView
    $('#parentFolder').replaceChildren(
      ...[...destinations].map(([id, name]) => new Option(name, id)),
    )
    $('#parentFolder').value =
      link?.parentId ?? (destinations.has(current) ? current : defaultParent)
    $('#newFolder').value = ''
  } else {
    $('#folderNames').replaceChildren(
      ...[...folders().keys()].map((name) => new Option(name, name)),
    )
    $('#folder').value = link?.folder ?? current ?? ''
  }
  $('#removeLink').hidden = !editing
  $('#saveAnother').hidden = !!link || !$('#library').open || !editSites
  $('#shortcut').showModal()
}
$('#addLink').onclick = $('#newSite').onclick = () => showLink()
$('#linkForm').onsubmit = async (e) => {
  e.preventDefault()
  const name = $('#linkName').value.trim()
  if (!name) return notify(t('请输入{0}名称。', itemType()))
  const url = siteURL($('#url').value)
  let savedId
  if (browserView) {
    const parentId = $('#parentFolder').value
    const newFolder = $('#newFolder').value.trim()
    const saved = await writeBookmarks(() => saveBookmark(editing, name, url, parentId, newFolder))
    if (!saved || !browserView) return
    savedId = saved.id
    const group = browserView.folders.has(saved.parentId) ? saved.parentId : ''
    if (folder !== null || group) folder = group
    if (newFolder) {
      $('#parentFolder').add(
        new Option(browserView.destinations.get(saved.parentId) ?? newFolder, saved.parentId),
      )
      $('#parentFolder').value = saved.parentId
      $('#newFolder').value = ''
    }
  } else {
    const item = {
      id: editing?.id || crypto.randomUUID(),
      name,
      url,
      folder: $('#folder').value.trim(),
    }
    await change((d) => {
      if (!editing) d.links.push(item)
      else d.links = d.links.map((link) => (link.id === item.id ? item : link))
    })
    savedId = item.id
    if (folder !== null || item.folder) folder = item.folder
  }
  renderLinks(savedId)
  if (e.submitter === $('#saveAnother')) {
    $('#linkName').value = ''
    $('#url').value = ''
    $('#linkName').focus()
    notify(t('已保存，可继续添加。'))
    return
  }
  $('#shortcut').close()
}
$('#removeLink').onclick = async () => {
  if (await deleteItems([editing])) $('#shortcut').close()
}

let editSites = false,
  libraryFolder = null,
  limit = 60
const selected = new Set()
function showSites(text = '', edit = false) {
  editSites = edit
  libraryFolder = null
  selected.clear()
  $('#filter').value = text
  limit = 60
  renderSites()
  $('#library').showModal()
  $('#filter').select()
}
$('#all').onclick = () => showSites()
$('#bookmarkStatus').onclick = () => showSites('', true)
$('#editSites').onclick = () => {
  editSites = !editSites
  selected.clear()
  renderSites()
}
$('#filter').oninput = () => {
  limit = 60
  $('#results').scrollTop = 0
  renderSites()
}
$('#more').onclick = () => {
  limit += 60
  renderSites()
}
function filtered() {
  return matching(inGroup(libraryFolder), $('#filter').value)
}
$('#folderFilter').onchange = (e) => {
  libraryFolder = [...groupsFor().keys()][e.target.selectedIndex]
  $('#filter').oninput()
}
$('#filter').onkeydown = (e) => {
  if (editSites || e.key !== 'Enter' || e.isComposing) return
  const first = filtered()[0]
  if (first) go(first.url, e)
}
function updateSelection(matches) {
  const count = matches.reduce((n, item) => n + Number(selected.has(item.id)), 0)
  const toggle = $('#selectAll')
  toggle.disabled = !matches.length
  toggle.checked = count > 0 && count === matches.length
  toggle.indeterminate = count > 0 && count < matches.length
  $('#selectLabel').textContent = t('全选（{0}）', matches.length)
  $('#selectedCount').textContent = t('已选 {0} 项', selected.size)
  for (const action of all('#clearSelection, #deleteSelected'))
    action.disabled = !selected.size || writingBookmarks
}
$('#selectAll').onchange = (e) => {
  for (const { id, readOnly } of filtered()) {
    if (readOnly) continue
    if (e.target.checked) selected.add(id)
    else selected.delete(id)
  }
  renderSites()
}
$('#clearSelection').onclick = () => {
  selected.clear()
  renderSites()
}
async function deleteItems(items) {
  if (browserView) {
    const what = items.length === 1 ? t('「{0}」', items[0].name) : t('{0} 个书签', items.length)
    if (!confirm(t('确定从浏览器中删除{0}吗？这会直接删除浏览器收藏夹中的书签。', what)))
      return false
    const count = await writeBookmarks(() => removeBookmarks(items))
    if (count === undefined) return false
    notify(
      t('已删除 {0} 个浏览器书签。', count) +
        (count < items.length ? t('部分书签已更改或无法删除。') : ''),
    )
    return count === items.length
  }
  if (
    editSites &&
    $('#library').open &&
    !confirm(t('确定要删除选中的 {0} 个本地快捷方式吗？', items.length))
  )
    return false
  const ids = new Set(items.map((item) => item.id))
  await change((d) => {
    d.links = d.links.filter((link) => !ids.has(link.id))
  })
  return true
}
$('#deleteSelected').onclick = async () => {
  const items = sites().filter((link) => selected.has(link.id) && !link.readOnly)
  if (items.length && (await deleteItems(items))) {
    selected.clear()
    renderSites()
    if (!browserView) notify(t('已删除所选快捷方式。'))
  }
}
function move(link, neighbor, offset) {
  if (browserView) return writeBookmarks(() => reorderBookmark(link, neighbor, offset))
  return change((d) => {
    const i = d.links.findIndex((l) => l.id === link.id)
    const j = d.links.findIndex((l) => l.id === neighbor.id)
    if (
      i < 0 ||
      j < 0 ||
      Math.sign(j - i) !== offset ||
      d.links[i].folder !== link.folder ||
      d.links[j].folder !== neighbor.folder
    )
      throw new ValidationError(t('快捷方式已在别处更改，请重试。'))
    const [moved] = d.links.splice(i, 1)
    moved.folder = neighbor.folder
    d.links.splice(j, 0, moved)
  })
}
function renderSites() {
  $('#editSites').textContent = editSites ? t('完成') : t('编辑')
  $('#libTitle').textContent = browserView ? t('浏览器书签') : t('全部网站')
  $('#editSites').setAttribute('aria-pressed', editSites)
  $('#selection').hidden = $('#deleteSelected').hidden = !editSites
  $('#deleteSelected').textContent = browserView ? t('删除所选书签') : t('删除所选项')
  $('#liveNotice').hidden = !browserView && !editSites
  $('#liveNotice').textContent = editSites
    ? browserView
      ? t('拖动排序，直接更改浏览器书签')
      : t('拖动快捷方式调整顺序')
    : t('更改会直接写入浏览器书签')
  const picker = $('#folderFilter')
  picker.hidden = !editSites && !browserView
  if (picker.hidden) libraryFolder = null
  const groups = groupsFor()
  if (!groups.has(libraryFolder)) libraryFolder = null
  picker.replaceChildren(...[...groups.values()].map((name) => new Option(name)))
  picker.selectedIndex = [...groups.keys()].indexOf(libraryFolder)
  const matches = filtered()
  const editable = matches.filter((link) => !link.readOnly)
  const siblings = new Map()
  if (editSites) {
    const available = new Set(
      sites()
        .filter((l) => !l.readOnly)
        .map((item) => item.id),
    )
    for (const id of selected) if (!available.has(id)) selected.delete(id)
    updateSelection(editable)
  }
  for (const link of matches) {
    const key = link.parentId ?? link.folder
    if (!siblings.has(key)) siblings.set(key, [])
    siblings.get(key).push(link)
  }
  const rows = matches.slice(0, limit).map((link) => {
    const row = el('li')
    const text = el('span', link.name)
    text.append(el('small', (link.folder || t('未分组')) + ' · ' + new URL(link.url).hostname))
    if (editSites) {
      const label = el('label')
      const box = el('input')
      box.type = 'checkbox'
      box.disabled = !!link.readOnly
      box.checked = selected.has(link.id)
      box.onchange = () => {
        if (box.checked) selected.add(link.id)
        else selected.delete(link.id)
        updateSelection(editable)
      }
      label.append(box, siteIcon(link), text)
      row.append(label)
      if (!link.readOnly) enableDrag(row, link)
    } else row.append(anchor(link, text))
    if (link.readOnly) {
      row.append(el('small', t('只读')))
    } else {
      const group = siblings.get(link.parentId ?? link.folder)
      const pos = group.indexOf(link)
      for (const offset of [-1, 1]) {
        const neighbor = group[pos + offset]
        const dir = offset === 1 ? 'down' : 'up'
        const b = button(
          offset === 1 ? t('下移 {0}', link.name) : t('上移 {0}', link.name),
          dir,
          () => move(link, neighbor, offset),
        )
        b.disabled = !neighbor || neighbor.readOnly || writingBookmarks
        row.append(b)
      }
      row.append(button(t('编辑 {0}', link.name), 'pen', () => showLink(link)))
    }
    return row
  })
  $('#results').replaceChildren(...rows)
  if (!rows.length) $('#results').append(el('p', t('未找到相关网站。')))
  $('#more').hidden = matches.length <= limit
}
let pairedHost
const picker = $('#appPicker')
const addApps = $('#addApps')
function updateImportButton() {
  $('#importApps').hidden = !browserView || !pairedHost
  if (!browserView || !pairedHost) picker.close()
}
$('#cancelApps').onclick = () => picker.close()
$('#importApps').onclick = async () => {
  const host = pairedHost
  const bar = browserView?.barId
  if (!bar) return notify(t('找不到可写入的书签栏。'))
  const trigger = $('#importApps')
  trigger.disabled = true
  trigger.textContent = t('正在读取…')
  try {
    const apps = await listServerApps(host)
    if (!$('#library').open || bar !== browserView?.barId || host !== pairedHost) return
    if (!apps.length) return notify(t('没有可导入的 Mac 应用。'))
    const existing = new Set(
      browserView.links.filter((link) => link.parentId === bar).map((link) => link.url),
    )
    const choices = new Map()
    const selectedApps = () => apps.filter((app) => choices.get(app).checked)
    function updateCount() {
      const count = selectedApps().length
      addApps.disabled = count === 0
      addApps.textContent = t('添加到书签栏（{0}）', count)
    }
    $('#appChoices').replaceChildren(
      ...apps.map((app) => {
        const box = el('input')
        box.type = 'checkbox'
        box.disabled = existing.has(app.url)
        box.checked = !box.disabled
        box.onchange = updateCount
        choices.set(app, box)
        const label = el('label')
        const text = el('span', app.name + (box.disabled ? t(' · 已在书签栏') : ''))
        text.append(el('small', app.url))
        label.append(box, text)
        const row = el('li')
        row.append(label)
        return row
      }),
    )
    updateCount()
    addApps.onclick = async () => {
      if (host !== pairedHost || bar !== browserView?.barId) return picker.close()
      addApps.disabled = true
      try {
        const result = await writeBookmarks(() => addAppBookmarks(bar, selectedApps()))
        if (!result) return
        picker.close()
        $('#filter').value = host
        libraryFolder = null
        limit = 60
        selected.clear()
        renderSites()
        notify(
          t('已添加 {0} 个书签。', result.added) +
            (result.failed ? t('{0} 个未能写入，请重试。', result.failed) : ''),
        )
      } finally {
        updateCount()
      }
    }
    picker.showModal()
  } finally {
    trigger.disabled = false
    trigger.textContent = t('导入 Mac 应用')
  }
}
let writingBookmarks = false
let pendingRefresh
let generation = 0
let watched = []
function scheduleRefresh() {
  if (writingBookmarks) return
  clearTimeout(pendingRefresh)
  pendingRefresh = setTimeout(refreshBookmarks, 50)
}
function watchBookmarks(granted) {
  if (!granted) {
    for (const event of watched) event.removeListener(scheduleRefresh)
    watched = []
  } else if (!watched.length) {
    const api = chrome.bookmarks
    watched = [
      api.onCreated,
      api.onRemoved,
      api.onChanged,
      api.onMoved,
      api.onChildrenReordered,
      api.onImportEnded,
    ]
    for (const event of watched) event.addListener(scheduleRefresh)
  }
}
async function refreshBookmarks() {
  const request = ++generation
  const granted = await chrome.permissions.contains({ permissions: ['bookmarks'] })
  if (request !== generation) return
  watchBookmarks(granted)
  const next = granted ? bookmarkView(await chrome.bookmarks.getTree()) : null
  if (request !== generation) return
  const switched = granted !== !!browserView
  if (switched) {
    if (arranging) setArranging(false)
    $('#shortcut').close()
    selected.clear()
    folder = libraryFolder = null
    tilePage = 0
    editSites = false
  }
  browserView = next
  updateImportButton()
  $('#bookmarkStatus').hidden = !granted
  $('#connect').textContent = granted ? t('断开连接') : t('连接')
  if (mode === 'sites') selectMode(mode, false)
  if (switched || granted) {
    renderLinks()
    if ($('#library').open) renderSites()
  }
}
async function writeBookmarks(action) {
  if (writingBookmarks) return
  writingBookmarks = true
  clearTimeout(pendingRefresh)
  const controls = all('#linkForm button, #deleteSelected')
  for (const control of controls) control.disabled = true
  try {
    return await action()
  } finally {
    writingBookmarks = false
    for (const control of controls) control.disabled = false
    await refreshBookmarks()
  }
}
$('#connect').onclick = async () => {
  const permission = { permissions: ['bookmarks'] }
  if (browserView) await chrome.permissions.remove(permission)
  else if (!(await chrome.permissions.request(permission))) notify(t('未连接浏览器书签。'))
  await refreshBookmarks()
}
// Bookmark events keep open tabs current. A restored tab may have missed events.
window.addEventListener('pageshow', (event) => {
  if (event.persisted) scheduleRefresh()
})
chrome.permissions.onRemoved.addListener(refreshBookmarks)
chrome.permissions.onAdded.addListener(refreshBookmarks)

// Notebook
const chat = notebookChat()
function showPage(page) {
  for (const b of all('[data-page]')) {
    const active = page === b.dataset.page
    b.setAttribute('aria-pressed', active)
    $('#' + b.dataset.page).hidden = !active
  }
  chat.refresh()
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
  input.setAttribute('aria-label', t('编辑待办'))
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
  $('#count').textContent = t('{0} 项待办', tasks.length - done)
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
      toggle.setAttribute('aria-label', t('完成 {0}', item.text))
      toggle.onchange = () =>
        change((d) => {
          const task = d.tasks.find((t) => t.id === item.id)
          if (task) task.done = toggle.checked
        })
      const label = button(item.text, null, () => editTask(label, item))
      const remove = button(t('删除 {0}', item.text), 'close', () =>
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
  $('#saved').textContent = t('正在保存…')
  try {
    await change((d) => {
      d.notes = text
    })
    if (writing === 1) $('#saved').textContent = t('已保存到本地')
  } catch (error) {
    $('#saved').textContent = t('保存失败')
    throw error
  } finally {
    writing--
  }
}

// Dates
let birthdayId
function birthdayForm(item) {
  for (const field of all('#birthdayForm input')) field.setCustomValidity('')
  birthdayId = item?.id
  $('#person').value = item?.name || ''
  $('#mm').value = item?.month || ''
  $('#dd').value = item?.day || ''
  $('#saveDay').textContent = item ? t('保存生日') : t('添加生日')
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
  if (!item.name) return notify(t('请输入姓名。'))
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
  const when = (b) => (b.days === 0 ? t('今天') : b.days === 1 ? t('明天') : t('{0} 天后', b.days))
  const next = upcoming[0]
  $('#upcoming').textContent = next ? next.name + ' · ' + when(next) : t('生日提醒')
  $('#dates').replaceChildren(
    ...upcoming.map((b) => {
      const li = el('li')
      const name = el('span', b.name)
      const date = new Date(2000, b.month - 1, b.day).toLocaleDateString(locale, {
        month: 'short',
        day: 'numeric',
      })
      name.append(el('small', date + ' · ' + when(b)))
      li.append(
        name,
        button(t('编辑 {0}', b.name), 'pen', () => birthdayForm(b)),
        button(t('删除 {0}', b.name), 'close', async () => {
          await change((d) => {
            d.birthdays = d.birthdays.filter((item) => item.id !== b.id)
          })
          if (birthdayId === b.id) birthdayForm()
        }),
      )
      return li
    }),
  )
  if (!next) $('#dates').append(el('p', t('添加生日后，这里会显示最近的生日。')))
}
let lastDay
function tick() {
  const now = new Date()
  $('#clock').textContent = now.toLocaleTimeString(locale, {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: data.settings.clock24 ? 'h23' : 'h12',
  })
  if (now.toDateString() === lastDay) return
  lastDay = now.toDateString()
  $('#weekday').textContent = now.toLocaleDateString(locale, { weekday: 'long' })
  $('#month').textContent = now.toLocaleDateString(locale, { month: 'long' })
  $('#day').textContent = now.getDate()
  renderDates()
}
setInterval(tick, 5000)
document.addEventListener('visibilitychange', tick)

// Preferences and backups
const fields = $('#preferences').elements
const themeLabels = {
  Plum: '梅紫',
  Midnight: '午夜',
  Forest: '森林',
  Rose: '玫瑰',
  Office: '办公',
  OLED: 'OLED 纯黑',
}
const supportsPattern = (theme) => theme !== 'Office' && theme !== 'OLED'
function engineLabel(name) {
  return { Google: t('谷歌'), Bing: t('必应'), Baidu: t('百度'), Custom: t('自定义') }[name] || name
}
function localizeOptions() {
  fields.theme.replaceChildren(...themes.map((name) => new Option(t(themeLabels[name]), name)))
  fields.engine.replaceChildren(
    ...[...Object.keys(engines), 'Custom'].map((name) => new Option(engineLabel(name), name)),
  )
}
fields.engine.onchange = () => {
  $('#custom').hidden = fields.engine.value !== 'Custom'
}
fields.theme.onchange = () => {
  fields.pattern.closest('label').hidden = !supportsPattern(fields.theme.value)
}
$('#settings').onclick = () => {
  for (const key of Object.keys(defaults)) {
    const field = fields.namedItem(key)
    field[field.type === 'checkbox' ? 'checked' : 'value'] = data.settings[key]
  }
  fields.engine.onchange()
  fields.theme.onchange()
  $('#options').showModal()
}
$('#preferences').onsubmit = async (e) => {
  e.preventDefault()
  const settings = {}
  for (const key of Object.keys(defaults)) {
    const field = fields.namedItem(key)
    settings[key] = field.type === 'checkbox' ? field.checked : field.value.trim()
  }
  if (!settings.title) return notify(t('请输入主页标题。'))
  searchURL(settings, 'test')
  await change((d) => {
    Object.assign(d.settings, settings)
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
  if (file.size > 8 * 1024 * 1024) return notify(t('备份文件不能超过 8 MB。'))
  let backup
  try {
    backup = validate(JSON.parse(await file.text()))
  } catch {
    return notify(t('MikanDash 备份无效，现有数据未更改。'))
  }
  if ((await chrome.storage.local.get('syncDevice')).syncDevice)
    return notify(t('恢复本地备份前，请先断开 MikanSync。'))
  if (!confirm(t('确定用这份备份覆盖 MikanDash 的全部本地数据吗？'))) return
  await change((d) => {
    for (const key of Object.keys(d)) d[key] = backup[key]
  })
  $('#options').close()
  notify(t('已恢复备份。'))
}

// Measure the actual glyphs once per font or title change. CSS uses this
// width in em to fit the available space as the launcher resizes.
const heading = $('#title')
function measureTitle() {
  heading.style.maxWidth = 'none'
  heading.style.fontSize = '100px'
  const width = heading.getBoundingClientRect().width / 100
  heading.style.removeProperty('font-size')
  heading.style.removeProperty('max-width')
  heading.style.setProperty('--title-ems', Math.max(1, width))
}
document.fonts.addEventListener('loadingdone', measureTitle)

function renderSettings() {
  const s = data.settings
  const { columns, rows } = s.layout ?? { columns: 4, rows: 3 }
  $('#links').classList.toggle('compactTiles', columns === 5)
  $('#columns').value = columns
  $('#rows').value = rows
  $('#links').style.setProperty('--desktop-columns', columns)
  $('#links').style.setProperty('--rows', rows)
  updateCapacity()
  document.title = s.title
  document.body.dataset.theme = s.theme
  document.body.dataset.font = s.font
  // Use the display font’s compact punctuation without changing the saved title.
  const display = s.title.replaceAll('？', '?').replaceAll('！', '!')
  const split = display.match(/^(.+?)([A-Z][a-z]+)$/)
  heading.replaceChildren(split ? split[1] : display, el('em', split?.[2] || ''))
  measureTitle()
  document.body.classList.toggle('pattern', s.pattern && supportsPattern(s.theme))
  document.body.classList.toggle('keys', s.keys)
  $('[data-mode="todo"]').hidden = !s.notebook
  selectMode(mode === 'todo' && !s.notebook ? 'web' : mode, false)
  tick()
}
document.onkeydown = (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing || $('dialog[open]')) return
  if (arranging && e.key === 'Escape') {
    if (picked) {
      picked = null
      updateMoveHint()
    } else setArranging(false)
    return
  }
  if (e.key === 'Escape' && e.target === query) {
    e.preventDefault()
    query.value = ''
    query.blur()
    return
  }
  if (
    e.target.matches('input,textarea,select') ||
    e.target.isContentEditable ||
    !data.settings.keys
  )
    return
  if (e.key === 'Escape' && (folder !== null || tilePage)) {
    folder = null
    tilePage = 0
    renderLinks()
  }
  const key = e.key.toLowerCase()
  if (key === 'arrowleft' || key === 'a') $('#prevTiles').click()
  if (key === 'arrowright' || key === 'd') $('#nextTiles').click()
  const next = { '/': 'web', q: 'web', w: 'sites', e: 'todo', r: 'chat' }[key]
  if (next && !$('[data-mode=' + next + ']').hidden) {
    e.preventDefault()
    selectMode(next)
  }
}

function render(next, previous = {}) {
  data = next
  const changed = (key) => JSON.stringify(next[key]) !== JSON.stringify(previous[key])
  const languageChanged = previous.settings?.language !== next.settings.language
  if (languageChanged) {
    applyLanguage(next.settings.language)
    localizeOptions()
    lastDay = null
    $('#saved').textContent = ''
    chat.localize()
    if (previous.settings) {
      refreshBookmarks()
      renderSync()
    }
  }
  if (changed('settings')) renderSettings()
  if (changed('links') || changed('settings')) {
    renderLinks()
    if ($('#library').open) renderSites()
  }
  if (languageChanged || changed('tasks')) renderTasks()
  if (changed('birthdays')) renderDates()
  if (!writing && changed('notes') && memo.value !== data.notes) memo.value = data.notes
}
applyLanguage(data.settings.language)
subscribe((next) => render(next, data))
try {
  await refreshBookmarks()
} finally {
  render(data)
}
function updateCapacity() {
  const capacity = gridCapacity()
  if (capacity === pageSize) return
  const first = tilePage * pageSize
  pageSize = capacity
  renderTiles(Math.floor(first / pageSize))
}
new ResizeObserver(updateCapacity).observe($('#links'))

// MikanSync is optional. The device credential lives outside dashboard backups.
let reviewId
async function renderSync() {
  const { syncDevice, syncStatus: s } = await chrome.storage.local.get(['syncDevice', 'syncStatus'])
  $('#syncSetup').hidden = !!syncDevice
  $('#syncNow').hidden = $('#syncControls').hidden = !syncDevice
  chatMode.hidden = !syncDevice
  if (!syncDevice) {
    if (mode === 'chat') selectMode('web', false)
    barDraft = ''
    if (!$('#chat').hidden) showPage('tasks')
  }
  $('[data-page=chat]').hidden = !syncDevice
  chat.connect(syncDevice)
  pairedHost = syncDevice?.tail
  updateImportButton()
  if (syncDevice) $('#syncPair').hidden = true
  $('#syncState').textContent = s?.at
    ? (s.message === 'LAN' ? t('已通过局域网同步') : t('已通过 Tailscale 同步')) +
      ' · ' +
      new Date(s.at).toLocaleString(locale)
    : t(s?.message) || t('通过局域网或 Tailscale 同步待办、笔记和生日。')
  $('#syncReview').hidden = !s?.conflicts
  $('#settings').classList.toggle('needsReview', !!s?.conflicts)
  reviewId = s?.id
  const show = (v) => (typeof v === 'string' ? v : (JSON.stringify(v) ?? t('（已删除）')))
  $('#syncDiff').textContent =
    s?.conflicts
      ?.map(
        (c) =>
          (c.here?.month ? c.label : t(c.label)) +
          '\n' +
          t('本机') +
          ' · ' +
          show(c.here) +
          '\n' +
          t('服务器') +
          ' · ' +
          show(c.there),
      )
      .join('\n\n') || ''
}
chrome.storage.local.onChanged.addListener((changes) => {
  if (changes.syncDevice || changes.syncStatus) renderSync()
})
async function sendSync(type, options = {}) {
  const message = await chrome.runtime.sendMessage({ type, ...options })
  if (message) notify(t(message))
}
$('#syncSetup').onclick = () => {
  $('#syncPair').hidden = !$('#syncPair').hidden
  if (!$('#syncPair').hidden) $('#syncCode').focus()
}
$('#syncPair').onsubmit = async (e) => {
  e.preventDefault()
  const code = $('#syncCode').value
  let invite
  try {
    invite = pairing(code)
  } catch (error) {
    return notify(t(error.message))
  }
  const { lan, tail } = invite
  const origins = [lan, tail].map((h) => 'https://' + h + '/*')
  if (!(await chrome.permissions.request({ origins })))
    return notify(t('请允许访问这两个地址以完成配对。'))
  $('#syncCode').value = ''
  const button = $('#syncPair button')
  button.disabled = true
  button.textContent = t('正在配对…')
  try {
    await sendSync('pair', { code })
  } finally {
    button.disabled = false
    button.textContent = t('配对并同步')
  }
}
$('#syncNow').onclick = () => sendSync('now')
$('#unpair').onclick = () => {
  if (confirm(t('确定断开同步吗？本机将保留记事本副本。'))) sendSync('disconnect')
}
$('#keepLocal').onclick = () => sendSync('now', { resolution: { id: reviewId, choice: 'local' } })
$('#keepServer').onclick = () => sendSync('now', { resolution: { id: reviewId, choice: 'server' } })
await renderSync()
chrome.runtime.sendMessage({ type: 'wake' })
window.addEventListener('online', () => chrome.runtime.sendMessage({ type: 'now' }))
