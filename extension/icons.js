// Single-stroke artwork stays local even for sites the user hasn't visited.
const paths = {
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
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
  'youtube.com': 'M2 8Q2 5 6 5h12q4 0 4 3v8q0 3-4 3H6q-4 0-4-3zM10 9l5 3-5 3z',
  'github.com':
    'M8 21C-1 18 0 2 12 2s13 16 4 19v-3q0-2-1-2c6-1 5-7 4-8V5l-4 1h-6L5 5v3c-2 3-1 7 4 8q-1 0-1 2-2 1-4-2M8 18v3',
  'reddit.com':
    'M4 13C0 11 3 6 6 9Q12 6 18 9C21 6 24 11 20 13Q20 20 12 20T4 13M12 8l2-5 4 1m2-1a1.5 1.5 0 1 0 .01 0M8 13h1m6 0h1m-7 3q3 2 6 0',
  'wikipedia.org': 'M1 5h5m12 0h5M3 5l6 14 6-14M9 5l6 14 6-14M8 5h8',
  'mail.google.com': 'M2 19V5l10 7 10-7v14h-4v-7l-6 4-6-4v7z',
  'drive.google.com': 'M9 3h6l7 12-3 5H5l-3-5zM9 3l7 12m6 0H8M5 20l7-12',
  'calendar.google.com': 'M3 5h18v16H3zM3 9h18M8 3v4m8-4v4M7 13h3v4H7m1-2h2m3-1 2-1v4',
  'maps.google.com': 'M12 22S4 14 4 10a8 8 0 1 1 16 0c0 4-8 12-8 12zM12 7a3 3 0 1 0 .01 0',
}

export function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('aria-hidden', 'true')
  const path = document.createElementNS(svg.namespaceURI, 'path')
  path.setAttribute('d', paths[name] || paths.globe)
  svg.append(path)
  return svg
}

export function siteIcon(link) {
  const host = new URL(link.url).hostname.replace(/^www\./, '')
  if (Object.hasOwn(paths, host)) return icon(host)
  const letter = document.createElement('b')
  letter.className = 'monogram'
  letter.textContent = Array.from(link.name.trim())[0]?.toUpperCase() || '✦'
  return letter
}
