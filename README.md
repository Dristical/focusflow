# FocusFlow

A Chrome extension for getting work done: focus sessions, website blocking, a short daily task list, and honest time stats. No account, no server, no tracking. Everything stays in your browser.

![The FocusFlow dashboard with a day ribbon, timer, tasks and weekly chart](docs/screenshots/newtab-light.png)

<img src="docs/screenshots/popup-light.png" width="300" alt="FocusFlow popup, light theme"> <img src="docs/screenshots/popup-dark.png" width="300" alt="FocusFlow popup, dark theme">

Screenshots use sample data.

## Features

- **Focus sessions** of any length from 1 to 240 minutes, with short and long breaks. The timer keeps going when the popup closes, when Chrome stops the extension's service worker, and when the browser restarts.
- **Website blocking** with as many lists as you like. Each list blocks during focus, always, or not at all.
- **New tab dashboard** with a ribbon that shows your whole day: sessions done, sessions planned, and now.
- **Daily tasks and goals.** Unfinished tasks carry over.
- **Schedules** that start a session for you on the days you choose.
- **History and statistics** from your own sessions.
- **Website time**, off unless you turn it on. It keeps site names and minutes only.
- Light and dark themes, backups, full keyboard use.

## Install

FocusFlow is not in the Chrome Web Store yet.

1. Install [Node.js](https://nodejs.org) 22 or newer.
2. Run `npm install`, then `npm run build`.
3. Open `chrome://extensions`, switch on **Developer mode**, choose **Load unpacked** and pick the `dist` folder.

It needs Chrome 123 or newer. The popup opens with <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>F</kbd>.

## Permissions

| Permission | Why |
|---|---|
| `storage` | Keep your settings, tasks and history |
| `alarms` | End sessions on time |
| `declarativeNetRequest` | Block websites, without seeing what you visit |
| `idle` | Stop counting website time when you step away |
| `activeTab` | Offer "Block this site" when you open the popup |

Asked for only when you switch on the feature: `notifications`, `tabs` (website time), and access to the sites on your own blocklist (a nicer blocked page).

## Limits

- Without site access, Chrome shows its own "blocked" screen, and tabs that were already open stay usable until they reload.
- If Chrome is closed during a session, the session still counts when its time is up. FocusFlow cannot tell whether you were working.
- Website time is measured to about a minute.
- It is a helper, not parental control. You can always turn it off.

## Development

```
npm run dev        rebuild on every change
npm run check      types, lint, unit tests, build
npm run test:e2e   browser tests on the built extension (first: npx playwright install chromium --no-shell)
```

Built with TypeScript, React, Vite, Zod, Vitest and Playwright. [How it works](docs/ARCHITECTURE.md).

Unit tests cover the logic. Browser tests load the real extension in Chromium and check blocking, a stopped service worker, a full browser restart, damaged data, backups, keyboard use, narrow screens and accessibility in both themes. Chrome's own permission prompts cannot be clicked by a test, so tests pre-grant those permissions.

## Roadmap

- Chrome Web Store release
- Translations
- Firefox support

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) and the [code of conduct](CODE_OF_CONDUCT.md).

Developed with AI assistance (Claude Code). [MIT license](LICENSE). The bundled Schibsted Grotesk font uses the SIL Open Font License.
