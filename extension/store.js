import { initial, upgradeDashboard, validate } from './model.js'

export async function read() {
  const { dashboard } = await chrome.storage.local.get('dashboard')
  return dashboard ? upgradeDashboard(dashboard) : initial()
}

export function subscribe(update) {
  chrome.storage.local.onChanged.addListener(({ dashboard }) => {
    if (dashboard?.newValue) update(upgradeDashboard(dashboard.newValue))
  })
}

// Serialize changes from different tabs before reading the latest snapshot.
export function change(mutate) {
  return navigator.locks.request('dashboard', async () => {
    const data = await read()
    mutate(data)
    await chrome.storage.local.set({ dashboard: validate(data) })
  })
}
