import type { Session, Task } from '../src/core/schema';
import { expect, test } from './fixtures';

// Pictures for the README, made with sample data: SCREENSHOTS=1 npx playwright test screenshots
test.skip(!process.env.SCREENSHOTS, 'only when asked');

test('screenshots', async ({ ext }) => {
  const MIN = 60_000;
  const midnight = new Date().setHours(0, 0, 0, 0);
  const session = (day: number, minute: number, length: number, label: string, planned = length): Session => {
    const startedAt = midnight - day * 1440 * MIN + minute * MIN;
    return { id: crypto.randomUUID(), startedAt, endedAt: startedAt + length * MIN, plannedMs: planned * MIN, focusedMs: length * MIN, completed: length === planned, label };
  };
  const now = Date.now();
  const task = (title: string, done = false): Task => ({ id: crypto.randomUUID(), title, day: new Date(now).toLocaleDateString('sv'), createdAt: now, doneAt: done ? now : null });
  await ext.patch({
    history: [
      session(6, 960, 50, 'History essay'), session(5, 965, 50, 'Chemistry notes'), session(5, 1030, 50, 'Maths problem set'), session(5, 1100, 25, 'Maths problem set'),
      session(4, 970, 25, 'Reading'), session(3, 960, 50, 'Physics lab report'), session(3, 1025, 50, 'Physics lab report'), session(3, 1090, 25, 'Reading'),
      session(2, 975, 50, 'History essay'), session(2, 1040, 50, 'History essay'), session(2, 1100, 30, 'Spanish'), session(1, 960, 50, 'Maths problem set'),
      session(1, 1020, 12, 'Reading', 25), session(0, 510, 50, 'History essay'), session(0, 570, 50, 'Chemistry notes'),
    ],
    tasks: [task('Finish history essay introduction'), task('Revise chemistry, unit 4'), task('Email Ms Carter about lab time'), task('Maths problem set, questions 1 to 12', true)],
  });
  await ext.send({ type: 'site.add', listId: (await ext.state()).blocklists[0]!.id, input: 'youtube.com reddit.com tiktok.com x.com' });
  for (const theme of ['light', 'dark'] as const) {
    await ext.send({ type: 'settings.update', patch: { theme } });
    for (const name of ['newtab', 'popup', 'options'] as const) {
      const page = await ext.open(name);
      await expect(page.locator('.skeleton')).toHaveCount(0);
      await page.waitForTimeout(400);
      await page.screenshot({ path: `docs/screenshots/${name}-${theme}.png`, fullPage: name === 'popup' });
      await page.close();
    }
  }
});
