import { brandPaths } from './brands.js'

// Single-stroke artwork stays local even for sites the user hasn't visited.
const paths = {
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  chat: 'M3 4h18v13H9l-6 4zM8 9h8M8 13h5',
  cake: 'M3 20v-8q0-2 2-2h14q2 0 2 2v8zM3 14q3 4 6 0 3 4 6 0 3 4 6 0M7 10V7m5 3V7m5 3V7M7 4v-1m5 1V2m5 2V3',
  settings:
    'M10 2h4l.6 2.6 2 .9 2.4-1.2 2.6 3.5L20 10v3l1.6 2.4-2.6 3.8-2.6-.9-2 1L14 22h-4l-.7-2.7-2-1-2.4.9-2.5-3.8L4 13v-3L2.4 7.8 5 4.3l2.4 1.2 2-.9zM12 8.5a3.5 3.5 0 1 0 .01 0',
  search: 'M10 3a7 7 0 1 0 .01 0M15 15l6 6',
  arrow: 'M3 12h18m-7-7 7 7-7 7',
  globe: 'M12 2a10 10 0 1 0 .01 0M2 12h20M12 2q-9 10 0 20 9-10 0-20',
  check: 'm4 12 5 5L20 6',
  list: 'M11 5h10m-10 7h10m-10 7h10M3 5l1 1 3-3m-4 9 1 1 3-3m-4 9 1 1 3-3',
  plus: 'M4 12h16M12 4v16',
  folder: 'M2 5h7l2 3h11v11H2z',
  pen: 'M3 21l5-1L21 7l-4-4L4 16zM14 6l4 4M4 16l4 4',
  close: 'M5 5l14 14M5 19L19 5',
  up: 'M6 14l6-6 6 6',
  down: 'M6 10l6 6 6-6',
  bow: 'M11 11Q1 0 2 11T11 11M13 11Q23 0 22 11T13 11M12 10a2 2 0 1 0 .01 0M11 13l-4 7m6-7 4 7',
  home: 'M2 11 12 3l10 8M5 9v12h5v-7h4v7h5V9',
  bookmark: 'M5 3h14v18l-7-5-7 5z',
  'github.com':
    'M8 21C-1 18 0 2 12 2s13 16 4 19v-3q0-2-1-2c6-1 5-7 4-8V5l-4 1h-6L5 5v3c-2 3-1 7 4 8q-1 0-1 2-2 1-4-2M8 18v3',
  'reddit.com':
    'M4 13C0 11 3 6 6 9Q12 6 18 9C21 6 24 11 20 13Q20 20 12 20T4 13M12 8l2-5 4 1m2-1a1.5 1.5 0 1 0 .01 0M8 13h1m6 0h1m-7 3q3 2 6 0',
  'wikipedia.org': 'M1 5h5m12 0h5M3 5l6 14 6-14M9 5l6 14 6-14M8 5h8',
  mail: 'M2 5h20v14H2zM2 5l10 8 10-8',
  'mail.google.com': 'M2 19V5l10 7 10-7v14h-4v-7l-6 4-6-4v7z',
  'drive.google.com': 'M9 3h6l7 12-3 5H5l-3-5zM9 3l7 12m6 0H8M5 20l7-12',
  'calendar.google.com': 'M3 5h18v16H3zM3 9h18M8 3v4m8-4v4M7 13h3v4H7m1-2h2m3-1 2-1v4',
  'maps.google.com': 'M12 22S4 14 4 10a8 8 0 1 1 16 0c0 4-8 12-8 12zM12 7a3 3 0 1 0 .01 0',
  mikandash:
    'M12 7.5C7.9 4.9 4.1 9.4 4.9 14.3c.4 3.7 3.7 5.6 7.1 7.5 3.4-1.9 6.7-3.8 7.1-7.5.8-4.9-3-9.4-7.1-6.8ZM12 7.9c-.8-4.1 2.2-5.6 5.3-6-.4 3-2.3 5.2-5.3 6ZM7.9 11.6l1.9 5.6M16.1 11.6l-1.9 5.6M12 10.9v7.5M5.3 3l1.1 1.9-1.1 1.9-1.2-1.9L5.3 3ZM20.3 5.6l1.1 1.9-1.1 1.9-1.2-1.9 1.2-1.9Z',
  deerbrowse:
    'M9 10C9 7 5 7 5 2M5 5 2.5 3M7.5 8 9 4M15 10c0-3 4-3 4-8M19 5l2.5-2M16.5 8 15 4M8.5 12C6 9 3 9 3 9c0 3 2 5 5 5M15.5 12C18 9 21 9 21 9c0 3-2 5-5 5M8 13c0-2 2-3 4-3s4 1 4 3l-1 5-3 3-3-3-1-5ZM10 14h.01M14 14h.01M11 18h2l-1 1-1-1Z',
  moonrandom: 'M20.5 14A9 9 0 0 1 10 3.5 9 9 0 1 0 20.5 14Z',
  goofish:
    'M3 12c3-5.5 9-7 14-3l4-3v12l-4-3c-5 4-11 2.5-14-3ZM14 7.3c-2 2.8-2 6.6 0 9.4M7.5 11h.01M8 7l3-3 4 3M8 17l3 3 4-3',
  workout:
    'M3.5 8.5h.5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1h-.5a1 1 0 0 1-1-1v-5a1 1 0 0 1 1-1ZM7 6h.5a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1ZM16.5 6h.5a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-.5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1ZM20 8.5h.5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H20a1 1 0 0 1-1-1v-5a1 1 0 0 1 1-1ZM8.5 12h7M5 12h1M18 12h1',
  rpchat:
    'M12 3a9.5 8.5 0 1 1-2.6 16.7L4 21l1.2-4.5A9.5 8.5 0 0 1 12 3ZM12 6q.8 4.7 5.5 5.5Q12.8 12.3 12 17q-.8-4.7-5.5-5.5Q11.2 10.7 12 6Z',
  t3: 'M2 6.8h9.6v2.3H8v8.4H5.6V9.1H2ZM13 6.8h8.2v2l-3.4 2.6c2.4.3 4.2 1.5 4.2 3.4 0 2.2-2.1 3.6-5.1 3.6-1.7 0-3.1-.5-4-1.3l1.3-1.8c.7.6 1.6.9 2.7.9 1.6 0 2.6-.6 2.6-1.5s-1-1.4-2.5-1.4h-1.4v-1.7l3.1-2.5H13Z',
  postingdesk: 'M3 11L21 3l-7 18-3-7-8-3ZM11 14 21 3',
  clash: 'M3 9h17l-5-5M21 15H4l5 5',
  'docs.google.com': 'M5 2h9l5 5v15H5zM14 2v6h5M8 12h8M8 16h8M8 19h5',
  'outlook.live.com':
    'M10 6V3h11v14h-8M13 9l4 3 4-3M2 7h11v14H2zM10 14a2.5 3.5 0 1 1-5 0 2.5 3.5 0 1 1 5 0',
  'translate.google.com': 'M2 6h12M8 3v3M11 6q-1 7-8 11M5 9l6 6M12 21l5-12 5 12M14 17h6',
  'speedtest.net': 'M4 19a10 10 0 1 1 16 0M12 14l5-6M13 15a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0',
  'taobao.com': 'M5 8h14l2 13H3L5 8ZM8 9V6a4 4 0 0 1 8 0v3M8 13q4 5 8 0',
}

export function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('aria-hidden', 'true')
  const path = document.createElementNS(svg.namespaceURI, 'path')
  if (Object.hasOwn(brandPaths, name)) {
    svg.classList.add('brand')
    path.setAttribute('d', brandPaths[name])
  } else path.setAttribute('d', Object.hasOwn(paths, name) ? paths[name] : paths.globe)
  svg.append(path)
  return svg
}

const brands = {
  'wikipedia.org': 'wikipedia.org',
  'taobao.com': 'taobao.com',
  'youtube.com': 'youtube',
  'youtu.be': 'youtube',
  'bilibili.com': 'bilibili',
  'xiaohongshu.com': 'xiaohongshu',
  'douyin.com': 'tiktok',
  'tiktok.com': 'tiktok',
  'instagram.com': 'instagram',
  'weibo.com': 'sinaweibo',
  'x.com': 'x',
  'twitter.com': 'x',
  'kimi.com': 'kimi',
  'deepseek.com': 'deepseek',
  'goofish.com': 'goofish',
}

// A single Mac serves unrelated apps on different paths and ports.
function isAppHost(host) {
  return (
    host.endsWith('.ts.net') ||
    host === 'localhost' ||
    /^(127\.|192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host)
  )
}

export function artworkFor(url, name) {
  const host = url.hostname.replace(/^www\./, '')
  if (isAppHost(host)) {
    const route = url.pathname.split('/')[1].toLowerCase()
    if (['postingdesk', 'moonrandom', 'deerbrowse', 'workout', 'clash'].includes(route))
      return route
    if (url.port === '8444') return 't3'
    if (url.port === '8446' || url.port === '8787') return 'rpchat'
    if (route === 'dash' || url.port === '4180' || name === 'MikanDash') return 'mikandash'
  }
  if (host.includes('.') && Object.hasOwn(paths, host)) return host
  if (host.startsWith('mail.')) return 'mail'
  for (const [domain, key] of Object.entries(brands))
    if (host === domain || host.endsWith('.' + domain)) return key
  return 'globe'
}

// Chromium returns a successful image even for a cache miss. Compare against
// this browser's placeholder instead of assuming a particular size or color.
const cache = new Map()
let placeholder
async function loadIcon(page) {
  const src = new URL(chrome.runtime.getURL('_favicon/'))
  src.searchParams.set('pageUrl', page)
  src.searchParams.set('size', '32')
  const img = new Image()
  img.alt = ''
  img.draggable = false
  img.src = src.href
  await img.decode()
  return img
}

function pixels(img) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 32
  const ctx = canvas.getContext('2d')
  ctx.drawImage(img, 0, 0, 32, 32)
  return ctx.getImageData(0, 0, 32, 32)
}

// Preserve transparent silhouettes and use differences in brightness to cut
// lettering and other details out of opaque icons. Cache only the mask so
// changing themes can recolor it without another favicon lookup.
export function faviconMask(image) {
  const { data } = image
  let min = 255,
    max = 0,
    sum = 0,
    count = 0
  for (let i = 0; i < data.length; i += 4) {
    const light = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2])
    data[i] = light
    if (data[i + 3] < 128) continue
    min = Math.min(min, light)
    max = Math.max(max, light)
    sum += light
    count++
  }
  if (!count) return null
  const solid = count >= image.width * image.height * 0.65
  if (max - min < 24) return count === image.width * image.height ? null : image
  const lightBackground = solid && sum / count > (min + max) / 2
  const floor = solid ? 0.15 : 0.5
  for (let i = 0; i < data.length; i += 4) {
    const tone = (data[i] - min) / (max - min)
    const ink = lightBackground ? 1 - tone : tone
    data[i + 3] *= floor + (1 - floor) * Math.max(0, Math.min(1, ink))
  }
  return image
}

function paintIcon(holder, mask) {
  const canvas = document.createElement('canvas')
  canvas.width = mask.width
  canvas.height = mask.height
  const ctx = canvas.getContext('2d')
  ctx.putImageData(mask, 0, 0)
  ctx.globalCompositeOperation = 'source-in'
  ctx.fillStyle = getComputedStyle(holder).color
  ctx.fillRect(0, 0, mask.width, mask.height)
  holder.replaceChildren(canvas)
}

function cachedIcon(page) {
  if (!cache.has(page)) {
    if (cache.size >= 512) cache.delete(cache.keys().next().value)
    placeholder ??= loadIcon('https://missing-favicon.invalid/').then(pixels)
    const pending = Promise.all([loadIcon(page), placeholder])
      .then(([img, empty]) => {
        const image = pixels(img)
        return image.data.some((value, i) => value !== empty.data[i]) ? faviconMask(image) : null
      })
      .catch(() => null)
    cache.set(page, pending)
  }
  return cache.get(page)
}

export function siteIcon(link) {
  const url = new URL(link.url)
  const artwork = artworkFor(url, link.name)
  const holder = document.createElement('i')
  holder.className = 'siteIcon'
  holder.setAttribute('aria-hidden', 'true')
  holder.append(icon(artwork))
  if (artwork !== 'globe') return holder

  cachedIcon(url.href).then(async (mask) => {
    if (!holder.isConnected) return
    // Private apps can share a hostname but have different icons.
    const home = url.origin + '/'
    if (!mask && !isAppHost(url.hostname) && url.href !== home) mask = await cachedIcon(home)
    if (mask && holder.isConnected) paintIcon(holder, mask)
  })
  return holder
}
