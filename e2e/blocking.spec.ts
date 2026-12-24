import { expect, test, type Extension } from './fixtures';

/** Each visit gets its own tab, because Chrome's error page arrives late and would interrupt the next visit. */
async function visit(ext: Extension, host: string): Promise<string> {
  const page = await ext.context.newPage();
  const result = await page.goto(ext.site(host)).then(() => 'loaded', (e: Error) => (e.message.includes('ERR_BLOCKED_BY_CLIENT') ? 'blocked' : e.message));
  await page.close();
  return result;
}

async function addSite(ext: Extension, input: string) {
  const [list] = (await ext.state()).blocklists;
  await ext.send({ type: 'site.add', listId: list!.id, input });
}

test('blocks listed sites only while focusing, with no site access needed', async ({ ext }) => {
  await addSite(ext, 'video.test');
  expect(await visit(ext, 'video.test')).toBe('loaded');

  await ext.send({ type: 'timer.start', minutes: 25 });
  expect(await visit(ext, 'video.test')).toBe('blocked');
  expect(await visit(ext, 'm.video.test')).toBe('blocked');
  expect(await visit(ext, 'notvideo.test')).toBe('loaded');

  await ext.send({ type: 'timer.pause' });
  expect(await visit(ext, 'video.test')).toBe('loaded');
});

test('an always-on list blocks without a session, and switching it off unblocks', async ({ ext }) => {
  await addSite(ext, 'games.test');
  const id = (await ext.state()).blocklists[0]!.id;
  await ext.send({ type: 'list.update', id, mode: 'always' });
  expect(await visit(ext, 'games.test')).toBe('blocked');
  await ext.send({ type: 'list.update', id, mode: 'off' });
  expect(await visit(ext, 'games.test')).toBe('loaded');
});

test.describe('with access to the site', () => {
  test.use({ grant: { hosts: ['*://*.video.test/*'] } });
  test('shows the time left, moves open tabs, and offers the way back', async ({ ext }) => {
    await addSite(ext, 'video.test');
    const page = await ext.context.newPage();
    await page.goto(ext.site('video.test'));
    await ext.send({ type: 'timer.start', minutes: 25, label: 'Essay' });
    await expect(page.getByRole('heading')).toHaveText('video.test is on your blocklist');
    await expect(page.getByRole('timer')).toHaveText(/^2[45]:\d\d$/);
    await expect(page.getByText('left in this focus session: Essay')).toBeVisible();

    const fresh = await ext.context.newPage();
    await fresh.goto(ext.site('video.test'));
    await expect(fresh.getByRole('heading')).toHaveText('video.test is on your blocklist');

    await ext.send({ type: 'timer.stop' });
    await expect(page.getByRole('heading')).toHaveText('video.test is open again');
  });
});
