# Contributing to FocusFlow

Thank you for helping. Small, focused changes are the easiest to review.

1. For anything bigger than a small fix, open an issue first so we can agree on the approach.
2. Fork, then: `npm install`, `npx playwright install chromium --no-shell`.
3. Make the change, with a test that fails without it.
4. Run `npm run check`, then `npm run build && npm run test:e2e`.
5. Open a pull request.

## Ground rules

- Logic goes in `src/core`, which never touches the page or browser APIs. That is what makes it easy to test.
- Anything from outside (messages, files, web pages) is validated before use.
- New permissions, network requests and dependencies need a good reason.
- Interface text is plain and short, and every control works from the keyboard.

`docs/ARCHITECTURE.md` explains how the pieces fit together.
