# MikanDash for Chrome and Edge

A gothic new-tab launcher and notebook. Use it locally in one browser profile, or pair MikanSync to share the notebook over LAN and Tailscale.

![MikanDash showing the default shortcuts and empty notebook](dashboard.png)

## Install

1. Extract **MikanDash-extension.zip** into a folder you plan to keep. If you have the source checkout, use its **extension** folder directly.
2. Open `chrome://extensions` in Chrome or `edge://extensions` in Microsoft Edge.
3. Enable **Developer mode**, choose **Load unpacked**, and select the folder containing **manifest.json**.
4. Open a new tab. Keep the change if prompted. If Edge disables the extension, enable MikanDash on the Extensions page. Disable other new-tab replacements if they conflict.

Keep that folder in place. To update, export a backup, replace the files in the same folder, then click **Reload** on the Extensions page. Removing the extension deletes its local data.

## Language, font and theme

Open **设置 → 语言 / Language**, select **English** or **简体中文**, then save. Choose **Classic** (经典) or **Cute & rounded** (可爱圆体) separately under **Font** (字体). Both fonts work offline. Existing profiles start with Simplified Chinese and Classic. These preferences are local to each browser profile and included in backups.

In **Settings → Theme (this device)**, choose **Office** for a light background with blue accents or **OLED Black** for a pure black dashboard and notebook with pink accents. Both hide the wallpaper pattern. Switching back restores your pattern preference. Each browser profile keeps its own theme, even when paired with MikanSync.

## 使用指南

- 在 **设置 → 浏览器书签** 中点击 **连接** 并授权。主页和网站搜索会直接使用当前浏览器配置中的书签。浏览器中的更改会自动显示在主页上，无需导入。连接本身不会改动书签。
- **全部** 显示所有支持的网页书签，**未分组** 显示直接放在书签栏、其他书签等浏览器内置目录中的网站。点击文件夹可查看其中的网站，嵌套目录会显示为「工作 / 资料」这样的路径。
- 点击主页下方的 **调整布局**，拖动卡片到目标位置，或先点选一张卡片，翻页后再点目标卡片。其他卡片会依次顺移。按 Esc 取消选中，再按一次退出。更改自动保存，点击 **完成** 返回浏览模式。
- 主页默认每页 4 列、3 行。调整布局时可选 3–5 列、2–5 行，窄屏固定 2 列。行列设置保存在当前浏览器配置中。点击下方的翻页按钮，或按 **A / ←** 查看上一页、按 **D / →** 查看下一页。切换分组后从第一页开始。
- **添加书签** 可选择保存位置，也可以新建子文件夹。通过 **管理浏览器书签 → 添加书签 → 保存并继续添加** 可连续录入。点击铅笔可编辑或移动书签，在 **全部网站** 中可用箭头调整同一文件夹内的顺序。
- 连接浏览器书签并配对 MikanSync 后，打开 **管理浏览器书签 → 导入 Mac 应用**。保持 Tailscale 在线，核对网址后点击 **添加到书签栏**。扩展只在点击导入时读取 Mac 上的应用列表，跳过书签栏里已有的相同网址。导入后可以点击铅笔修改名称、网址和位置。Edge 在同一账户开启收藏夹同步后会将这些更改同步到其他设备。
- 在 **管理浏览器书签** 中可直接拖动书签，或用上下箭头调整同一文件夹内的顺序。连接浏览器后，在主页和管理窗口调整顺序都会更改真实书签。拖到其他文件夹的书签上会先询问是否移动。未连接时只调整本地快捷方式。
- 在 **管理浏览器书签** 中按关键词或文件夹筛选，勾选后可批量删除。**全选** 包括尚未展开的匹配结果。切换筛选条件会保留选择，**清空选择** 可取消全部勾选。**确认删除会直接删除浏览器中的书签。**
- **断开连接** 后，主页恢复显示本地快捷方式，包括以前保存的副本。未连接时的编辑只影响本地快捷方式。初始的 12 个网站不会自动写入浏览器书签。
- 在 **设置** 中可以选择简体中文或英文界面，并在经典和可爱圆体之间切换。还可以更改标题、主题、背景、时钟、记事本和搜索引擎。自定义搜索网址需要包含 `{q}`，例如 `https://example.com/search?q={q}`。
- 在 **设置 → 主题（仅本机）** 中，**办公** 采用浅灰底和蓝色点缀，**OLED 纯黑** 采用纯黑底和粉色点缀。两款主题都隐藏背景图案，切回原主题时会恢复之前的图案设置。主题保存在当前浏览器配置中，不参与 MikanSync 同步。
- 在 **待办** 中点击文字即可编辑，按 Enter 保存，按 Esc 取消。**笔记** 自动保存，多标签页同时编辑时以最后保存的内容为准。
- **生日提醒** 显示最近的生日。2 月 29 日的生日在平年按 2 月 28 日提醒。
- 默认打开新标签页就能按 **Q** 或 **/** 搜索网页、按 **W** 查找网站、按 **E** 添加待办，配对后还可按 **R** 询问 T3。地址栏会显示扩展网址。按 **Ctrl+L**（Mac 上按 **⌘L**）可直接输入网址。关闭 **设置 → 键盘快捷键** 后，新标签页会默认聚焦地址栏。

With keyboard shortcuts enabled, new tabs focus the dashboard and show the extension URL. Press **Ctrl+L** (**⌘L** on Mac) to use the address bar, or turn off **Settings → Keyboard shortcuts** to focus it by default. Outside a text field, use **Q** or **/** for Web, **W** for Sites, **E** for Todo and **R** for T3 after pairing your Mac. Enter in the site filter opens the first match. Shift+Enter opens a web search or matched site in a new tab.

## T3 Code

Once paired, select **T3** below the search bar or press **R**. Enter or the arrow sends your prompt to the same conversation as the notebook. If the notebook is hidden, T3 mode shows it temporarily. Web searches and T3 prompts keep separate drafts. If the notebook already has a draft, the new text stays in the search bar. If delivery fails, check the notebook and T3 before resending.

配对 MikanSync 后，记事本的 **待办** 和 **笔记** 下方会出现第三个标签 **T3 Code**。请使用支持 `/api/sync/t3` 的新版 Mac 面板。打开该页时，扩展先检查 Tailscale，再尝试局域网。如果提示配对，点击 **打开 T3 ↗**，在同一浏览器配置中完成 T3 配对，返回后点击 **重试**。

- 在主页搜索框下选择 **T3** 或按 **R**，输入消息后按 Enter 或点击箭头。回复会显示在记事本中。搜索词和 T3 草稿分开保留。如果记事本已有草稿，新消息会留在搜索框中。
- 在记事本中按 Enter 发送文字，Shift+Enter 换行。第一条消息使用 Mac 上 T3 的默认模型和权限创建新对话。后续消息在同一对话中继续。点击 **打开 T3 ↗** 查看完整记录或处理确认请求。
- 切换记事本分页时会保留草稿和对话。点击 **新对话** 或重新加载页面可重新开始。T3 保留已发送的对话，扩展不会将聊天记录加入备份或记事本同步。
- 对话绑定到首次发送时的 T3 浏览器会话和地址。如果网络中断，扩展不会自动重发消息。请先在 T3 中检查发送状态。

## MikanSync

1. 在 Mac mini 上打开[本机面板](http://127.0.0.1:4180/)，点击 **System → Copy MikanSync code**。配对码仅可使用一次，五分钟内有效，请勿分享。
2. 在扩展的 **设置 → MikanSync → 配对 Mac** 中粘贴配对码，点击 **配对并同步**，允许访问两个指定的 HTTPS 地址。扩展优先使用局域网，连接失败时尝试 Tailscale。局域网连接需要浏览器信任 Mac 的 HTTPS 证书。
3. 在 **设置 → MikanSync** 查看上次同步时间，或点击 **立即同步**。

待办和生日与原版面板共享，笔记在已配对的扩展之间同步。首次配对会合并两端列表，姓名和日期相同的生日只保留一条。浏览器自行同步书签，MikanSync 不上传书签、文件夹、本地快捷方式或设置。

编辑先在本地保存，停顿后自动同步。打开新标签页或浏览器运行期间约每分钟检查一次，离线时稍后重试。如果两台设备对同一处做了不同修改，请在设置中对比两份内容。选择将应用到本次显示的所有冲突，其他改动自动合并。

在线断开配对时会撤销设备授权，保留本地副本。请先断开配对再恢复备份。重新配对会重新合并，旧备份中的已删除条目可能重新出现。

## Privacy and limits

Pairing sends only todos, birthdays and notes to your configured Mac. Device credentials stay out of backups. **设置 → 导出备份** saves a plain JSON file with your shortcuts, settings, tasks, notes and birthdays. Keep it private. Restore replaces the current dashboard. Browser bookmarks and permission grants are excluded. Version 1 backups are upgraded on load. New version 2 backups require this release or later.

The extension uses storage, alarms and the browser’s favicon permission. Tiles and bookmark lists use the theme accent (lavender in Plum). Known sites and Mac apps use bundled artwork. Other sites use a monochrome version of the browser’s saved favicon, or a globe if no usable icon is available. No bookmark URLs are sent to an external icon service. It requests optional site access for the two configured hosts when you pair. Optional bookmark access lets MikanDash read and edit the current browser profile’s bookmarks directly. The connected view keeps no persistent bookmark copy. It displays HTTP and HTTPS bookmarks without embedded credentials, up to 4096 characters. Managed bookmarks are read-only. Device sync follows your browser settings. Fonts, theme icons and wallpaper are bundled. Searches go to your chosen provider on submission. There are no analytics or external scripts.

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

Browser tests load the ZIP contents in isolated, temporary profiles. The bookmark and sync fixtures pre-grant access, bypassing the native prompt. Sync tests use a simulated notebook and never write to a real server. The distributable ZIP is **dist/MikanDash-extension.zip**.

The [bundled brand paths](extension/brands.js) use Simple Icons under [CC0](extension/assets/ICON-LICENSE.md). Nunito, Pirata One, [Baloo 2](https://github.com/google/fonts/tree/main/ofl/baloo2), [ZCOOL KuaiLe](https://github.com/google/fonts/tree/main/ofl/zcoolkuaile) and a [Noto Sans SC](https://github.com/google/fonts/tree/main/ofl/notosanssc) subset for the Chinese interface are bundled under the [SIL Open Font License](extension/assets/OFL.txt). Characters outside the subset use installed fonts.
