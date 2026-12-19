import { siteURL, ValidationError } from './model.js'

// Derived from getTree() for this page only. Browser IDs, not folder names,
// identify destinations, including folders with identical names.
export function bookmarkView([root]) {
  const links = []
  const folders = new Map()
  const destinations = new Map()
  const rootLabels = { 'bookmarks-bar': '书签栏', other: '其他书签', mobile: '移动设备书签' }
  let defaultParent

  function visit(node, path, rootName, locked) {
    const readOnly = locked || !!node.unmodifiable
    const group = path ? node.id : ''
    if (path) folders.set(group, path)
    if (!readOnly) destinations.set(node.id, [rootName, path].filter(Boolean).join(' / '))
    for (const child of node.children) {
      if (child.children) {
        const name = child.title.trim() || '未命名文件夹'
        visit(child, [path, name].filter(Boolean).join(' / '), rootName, readOnly)
        continue
      }
      if (!/^https?:\/\//i.test(child.url)) continue
      let url
      try {
        url = siteURL(child.url)
      } catch {
        continue
      }
      links.push({
        id: child.id,
        parentId: node.id,
        name: child.title.trim() || new URL(url).hostname,
        url,
        folder: path,
        group,
        readOnly: readOnly || !!child.unmodifiable,
      })
    }
  }
  for (const container of root.children) {
    if (!container.children) continue
    const bar =
      container.folderType === 'bookmarks-bar' || (!container.folderType && container.id === '1')
    if (!container.unmodifiable && (!defaultParent || bar)) defaultParent = container.id
    const label = rootLabels[container.folderType] || (bar ? '书签栏' : container.title)
    visit(container, '', label, false)
  }
  return { links, folders, destinations, defaultParent }
}

// Don't overwrite or delete a bookmark modified outside the open editor.
async function checkCurrent(link) {
  const [node] = await chrome.bookmarks.get(link.id).catch(() => [])
  if (
    !node?.url ||
    node.parentId !== link.parentId ||
    node.unmodifiable ||
    siteURL(node.url) !== link.url ||
    (node.title.trim() || new URL(node.url).hostname) !== link.name
  )
    throw new ValidationError('书签已在别处更改，请刷新后再试。')
}

export async function saveBookmark(link, name, url, parentId, newFolder) {
  if (!parentId) throw new ValidationError('请选择可写入的书签文件夹。')
  if (link) await checkCurrent(link)
  if (newFolder) {
    const folder = await chrome.bookmarks.create({ parentId, title: newFolder })
    parentId = folder.id
  }
  if (!link) return chrome.bookmarks.create({ parentId, title: name, url })
  if (link.parentId !== parentId) await chrome.bookmarks.move(link.id, { parentId })
  if (link.name !== name || link.url !== url)
    await chrome.bookmarks.update(link.id, { title: name, url })
  return { id: link.id, parentId }
}

export async function reorderBookmark(link, neighbor, offset) {
  const children = await chrome.bookmarks.getChildren(link.parentId)
  const index = children.findIndex((item) => item.id === neighbor.id)
  const current = children.findIndex((item) => item.id === link.id)
  if (current < 0 || index < 0 || Math.sign(index - current) !== offset) return
  // The insertion index refers to the list before the original is removed.
  await chrome.bookmarks.move(link.id, {
    parentId: link.parentId,
    index: index + (offset > 0 ? 1 : 0),
  })
}

export async function removeBookmarks(items) {
  let removed = 0
  for (const link of items) {
    try {
      await checkCurrent(link)
      await chrome.bookmarks.remove(link.id)
      removed++
    } catch {
      // Sync, a managed item or a permission change can invalidate a selection.
    }
  }
  return removed
}
