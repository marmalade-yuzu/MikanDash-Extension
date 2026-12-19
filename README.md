# MikanDash for Chrome and Edge

A gothic new-tab launcher and notebook. It runs entirely in your browser profile. No account, background service, or personal server is required.

![MikanDash showing the default shortcuts and empty notebook](dashboard.png)

## Install

1. Extract **MikanDash-extension.zip** into a folder you plan to keep. If you have the source checkout, use its **extension** folder directly.
2. Open `chrome://extensions` in Chrome or `edge://extensions` in Microsoft Edge.
3. Enable **Developer mode**, choose **Load unpacked**, and select the folder containing **manifest.json**.
4. Open a new tab. Keep the change if prompted. If Edge disables the extension, enable MikanDash on the Extensions page. Disable other new-tab replacements if they conflict.

Keep that folder in place. To update, export a backup, replace the files in the same folder, then click **Reload** on the Extensions page. Removing the extension deletes its local data.

## Make it yours

- Choose **Add shortcut** and enter a name and address. Leave the folder blank for the main grid, or enter a new or existing folder name. Choose a folder again to return home.
- Hover over a shortcut or use **All sites** to edit or delete it. Use the arrows in **All sites** to reorder shortcuts within a folder.
- **Settings** controls the title, four color themes, wallpaper, clock, notebook, keyboard shortcuts, link behavior, and search provider. A custom search address needs a `{q}` placeholder, for example `https://example.com/search?q={q}`.
- To include your browser bookmarks, choose **Settings → Browser bookmarks → Connect** and grant access. In **All sites → Bookmarks**, use **+** to copy a bookmark into a shortcut. Disconnecting leaves those copies in place.
- Choose **Todo** below the search box to add tasks or type directly in the notebook. Click task text to edit, press Enter to save or Esc to cancel. **Notes** saves as you type. A note edited in two tabs keeps the last saved text.
- **Birthdays** shows the next birthday when you open the dashboard. February 29 is observed on February 28 in non-leap years.

The browser initially focuses its address bar. With focus on the page and outside a text field, use **Q** or **/** for Web, **W** for Sites, **E** for Todo and **1–9** for visible shortcuts. Enter in the site filter opens the first match. Shift+Enter opens a web search or matched site in a new tab.

## Privacy and limits

Dashboard data stays in extension-local storage. **Settings → Export backup** saves a plain JSON file with your shortcuts, settings, tasks, notes and birthdays. Keep it private. Restore replaces the current dashboard. Browser bookmarks and permission grants are excluded.

The only required permission is storage. Browser bookmark access is optional and the extension only reads bookmarks. Fonts, icons and wallpaper are bundled. Searches go to your chosen provider on submission. There are no analytics, external scripts or server integrations. The original dashboard’s process controls, system sensors, Clash socket and T3 session are outside this extension.

## Development

Use Node.js 22 or later. No build step is required for loading the extension folder.

```sh
npm ci
npm test
npx playwright install chromium --no-shell
npm run test:browser
BROWSER=msedge npm run test:browser  # with Microsoft Edge installed
npm run package
```

Browser tests load the ZIP contents in isolated, temporary profiles. The bookmark test uses a separate fixture that pre-grants access, bypassing the native prompt. The distributable ZIP is **dist/MikanDash-extension.zip**.

Nunito and Pirata One are distributed under the [SIL Open Font License](extension/assets/OFL.txt).
