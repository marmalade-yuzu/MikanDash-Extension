export const engines = {
  Google: 'https://www.google.com/search?q={q}',
  Bing: 'https://www.bing.com/search?q={q}',
  DuckDuckGo: 'https://duckduckgo.com/?q={q}',
  Brave: 'https://search.brave.com/search?q={q}',
  Baidu: 'https://www.baidu.com/s?wd={q}',
}
export const themes = ['Plum', 'Midnight', 'Forest', 'Rose', 'Office', 'OLED']
export const defaults = {
  title: 'MikanDash',
  theme: 'Plum',
  language: 'zh-CN',
  font: 'classic',
  engine: 'Google',
  template: '',
  newTab: false,
  keys: true,
  pattern: true,
  clock24: true,
  notebook: true,
}

export function initial() {
  const sites = [
    ['YouTube', 'youtube.com'],
    ['GitHub', 'github.com'],
    ['Reddit', 'reddit.com'],
    ['Wikipedia', 'wikipedia.org'],
    ['Gmail', 'mail.google.com'],
    ['Drive', 'drive.google.com'],
    ['Calendar', 'calendar.google.com'],
    ['Maps', 'maps.google.com'],
    ['Docs', 'docs.google.com'],
    ['Outlook', 'outlook.live.com'],
    ['Translate', 'translate.google.com'],
    ['Speedtest', 'speedtest.net'],
  ]
  return {
    version: 2,
    settings: { ...defaults },
    tasks: [],
    notes: '',
    birthdays: [],
    links: sites.map(([name, host], i) => ({
      id: 'starter-' + i,
      name,
      url: 'https://' + host + '/',
      folder: '',
    })),
  }
}

// Only move untouched starter shortcuts. User-created folders may have the same names.
export function upgradeDashboard(data) {
  if (
    (data?.version === 1 || data?.version === 2) &&
    data.settings &&
    typeof data.settings === 'object'
  ) {
    if (data.settings.language === undefined) data.settings.language = defaults.language
    if (data.settings.font === undefined) data.settings.font = defaults.font
  }
  if (data?.version !== 1 || !Array.isArray(data.links)) return data
  const starters = initial().links
  const oldFolders = ['Work', 'Work', 'Tools', 'Tools']
  for (const [index, folder] of oldFolders.entries()) {
    const starter = starters[index + 8]
    const link = data.links.find((item) => item?.id === starter.id)
    if (link?.folder === folder && link.name === starter.name && link.url === starter.url)
      link.folder = ''
  }
  data.version = 2
  return data
}

export class ValidationError extends Error {}

function check(condition, message = 'MikanDash 数据格式不正确。') {
  if (!condition) throw new ValidationError(message)
}

export function siteURL(value) {
  const input = value.trim()
  const explicit = /^[a-z][\w+.-]*:/i.test(input) && !/^[\w.-]+:\d+(?:[/?#]|$)/.test(input)
  const url = URL.parse(explicit ? input : 'https://' + input)
  check(
    input &&
      url &&
      ['http:', 'https:'].includes(url.protocol) &&
      !url.username &&
      !url.password &&
      url.href.length <= 4096,
    '请输入不含用户名和密码的 HTTP 或 HTTPS 网址。',
  )
  return url.href
}

export function searchURL({ engine, template }, text) {
  const pattern = engine === 'Custom' ? template : engines[engine]
  check(
    typeof pattern === 'string' && /^https?:\/\/[^/?#]+[/?#].*\{q\}/i.test(pattern),
    '请输入完整的搜索网址，并在路径或查询参数中加入 {q}。',
  )
  siteURL(pattern.replaceAll('{q}', 'test'))
  return new URL(pattern.replaceAll('{q}', encodeURIComponent(text))).href
}

export function daysUntil({ month, day }, today = new Date()) {
  // Calendar days, independent of daylight saving. Leap day is observed on Feb 28.
  const year = today.getFullYear()
  const start = Date.UTC(year, today.getMonth(), today.getDate())
  const occurrence = (y) => Math.min(Date.UTC(y, month - 1, day), Date.UTC(y, month, 0))
  const next = occurrence(year)
  return ((next < start ? occurrence(year + 1) : next) - start) / 86400000
}

export function validDay(month, day) {
  return (
    Number.isInteger(month) &&
    Number.isInteger(day) &&
    month >= 1 &&
    month <= 12 &&
    day >= 1 &&
    day <= new Date(2000, month, 0).getDate()
  )
}

const maxItems = 2000

export function validate(data) {
  upgradeDashboard(data)
  check(data?.version === 2 && data.settings)
  const s = data.settings
  const string = (v, max, empty = false) =>
    typeof v === 'string' && v.length <= max && (empty || v.trim().length > 0)
  check(['zh-CN', 'en'].includes(s.language) && ['classic', 'cute'].includes(s.font))
  if (s.layout !== undefined) {
    check([3, 4, 5].includes(s.layout?.columns) && [2, 3, 4, 5].includes(s.layout?.rows))
  }
  check(string(s.title, 32) && themes.includes(s.theme) && string(s.template, 2048, true))
  for (const key of Object.keys(defaults)) check(typeof s[key] === typeof defaults[key])
  searchURL(s, 'test')
  check(string(data.notes, 50000, true))
  for (const list of [data.links, data.tasks, data.birthdays]) {
    check(
      Array.isArray(list) &&
        list.length <= maxItems &&
        new Set(list.map((item) => item.id)).size === list.length,
    )
    for (const item of list) check(string(item.id, 80))
  }
  for (const item of data.links) {
    check(string(item.name, 60) && string(item.folder, 512, true) && string(item.url, 4096))
    item.url = siteURL(item.url)
  }
  for (const item of data.tasks) check(string(item.text, 300) && typeof item.done === 'boolean')
  for (const item of data.birthdays)
    check(string(item.name, 60) && validDay(item.month, item.day), '请检查生日的月份和日期。')
  return data
}

export function matching(links, query) {
  const terms = query.toLowerCase().trim().split(/\s+/)
  return links.filter((link) => {
    const label = [link.name, new URL(link.url).hostname, link.folder].join(' ').toLowerCase()
    return terms.every((term) => label.includes(term))
  })
}
