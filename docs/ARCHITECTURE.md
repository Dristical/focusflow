# How FocusFlow works

```
popup, new tab, settings, blocked page
        |  commands                ^  storage changes
        v                          |
service worker  ->  core (pure)  ->  chrome.storage.local
        |
        v
blocking rules, alarms, badge, notifications
```

- `src/core`: all rules, as pure functions. No browser APIs, no clock: `now` is always passed in.
- `src/background`: the only code that writes. Each event loads state, runs `advance` (what did the clock change?), then `apply` (what did the person ask for?), saves, and re-applies side effects.
- `src/ui` and the page folders: React. Pages read storage and send commands.

## Decisions

**Deadlines, not ticks.** Chrome stops service workers after about 30 seconds. The timer stores when it ends and an alarm wakes the worker. If the alarm is late, the session is still recorded at its real end time.

**One writer and a queue.** Two events handled at once could read the same state and lose a change, so jobs run one after another.

**Block first, redirect when allowed.** The first version used redirect rules for every site. Unit tests passed, but in a real browser nothing was blocked: Chrome silently ignores redirect rules on sites the extension has no access to. `block` rules need no access, so they are the default. The friendly page is used only for sites the person allows.

**No sessions out of thin air.** With automatic breaks and focus both on, waking up after a night could have "completed" dozens of sessions. The next phase only starts by itself if the last one ended within two minutes.

**Optional permissions.** Usage tracking, notifications and site access are requested when switched on. Backups never switch them on.

**Damaged data is kept.** Each part of storage is validated alone. An unreadable part is reset, its original is saved under a `damaged.` key, and everything else is untouched.
