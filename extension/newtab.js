import { read } from './store.js'

// Chromium keeps focus in the address bar on the new-tab override. A real
// navigation moves it to the page. Replace the entry so Back skips the override.
// Let the dashboard handle storage errors and show its usual error message.
if (!location.search && (await read().catch(() => null))?.settings.keys) {
  location.replace('?keys')
} else {
  await import('./app.js')
}
