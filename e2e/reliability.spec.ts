import { expect, test } from './fixtures';

const MIN = 60_000;

test('a session finishes on time after Chrome has stopped the service worker', async ({ ext }) => {
  await ext.send({ type: 'timer.start', minutes: 25, label: 'Physics' });
  const { timer } = await ext.state();
  await ext.patch({ timer: { ...timer, startedAt: Date.now() - 25 * MIN, endsAt: Date.now() + 5_000 } });
  await ext.send({ type: 'sync' });

  const page = ext.context.pages()[0]!;
  const cdp = await ext.context.newCDPSession(page);
  await cdp.send('ServiceWorker.enable');
  await cdp.send('ServiceWorker.stopAllWorkers');
  // `state` only reads storage, so nothing here wakes the worker except its own alarm.
  await expect.poll(async () => (await ext.state()).history.length, { timeout: 15_000 }).toBe(1);
  const after = await ext.state();
  expect(after.history[0]).toMatchObject({ label: 'Physics', completed: true, focusedMs: 25 * MIN });
  expect(after.timer).toMatchObject({ phase: 'shortBreak', status: 'running' });
});

test('a running session and its blocking survive a browser restart', async ({ ext }) => {
  const [list] = (await ext.state()).blocklists;
  await ext.send({ type: 'site.add', listId: list!.id, input: 'video.test' });
  await ext.send({ type: 'task.add', title: 'Still here' });
  await ext.send({ type: 'timer.start', minutes: 25 });
  const { endsAt } = (await ext.state()).timer;
  await ext.restart();
  const state = await ext.state();
  expect(state.timer).toMatchObject({ status: 'running', endsAt });
  expect(state.tasks[0]!.title).toBe('Still here');
  const page = await ext.context.newPage();
  await expect(page.goto(ext.site('video.test'))).rejects.toThrow('ERR_BLOCKED_BY_CLIENT');
});

test('a session that ended while Chrome was closed is recorded and unblocks', async ({ ext }) => {
  const [list] = (await ext.state()).blocklists;
  await ext.send({ type: 'site.add', listId: list!.id, input: 'video.test' });
  await ext.send({ type: 'timer.start', minutes: 25 });
  const { timer } = await ext.state();
  const endsAt = Date.now() - 10 * MIN;
  await ext.patch({ timer: { ...timer, startedAt: endsAt - 25 * MIN, endsAt } });
  await ext.restart();
  await expect.poll(async () => (await ext.state()).history).toEqual([expect.objectContaining({ endedAt: endsAt, completed: true })]);
  expect((await ext.state()).timer.status).toBe('idle');
  const page = await ext.context.newPage();
  await page.goto(ext.site('video.test'));
  await expect(page.getByText('Real page')).toBeVisible();
});

test('damaged settings are reset without losing anything else', async ({ ext }) => {
  await ext.send({ type: 'task.add', title: 'Keep me' });
  await ext.patch({ settings: { focusMinutes: 'broken' } as never });
  const page = await ext.open('newtab');
  await expect(page.getByText('Keep me')).toBeVisible();
  const stored = await ext.state();
  expect(stored.settings.focusMinutes).toBe(25);
  expect(Object.keys(stored).some((k) => k.startsWith('damaged.settings'))).toBe(true);
});

test.describe('usage tracking', () => {
  test.use({ grant: { permissions: ['tabs'] } });
  test('counts nothing until switched on, then only host names', async ({ ext }) => {
    const page = await ext.context.newPage();
    await page.goto(`${ext.site('wiki.test')}private?q=secret`);
    await page.bringToFront();
    await page.waitForTimeout(1200);
    await ext.send({ type: 'sync' });
    expect((await ext.state()).usage).toEqual({});

    await ext.send({ type: 'settings.update', patch: { trackUsage: true } });
    await page.goto(`${ext.site('wiki.test')}other`);
    await page.waitForTimeout(1500);
    await page.goto(ext.site('news.test'));
    await expect.poll(async () => Object.values((await ext.state()).usage).flatMap((d) => Object.keys(d))).toContain('wiki.test');
    expect(JSON.stringify((await ext.state()).usage)).not.toMatch(/secret|private|other/);
  });
});
