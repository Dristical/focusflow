import { AxeBuilder } from '@axe-core/playwright';
import { readFile } from 'node:fs/promises';
import { expect, test } from './fixtures';

test('popup: start with the keyboard, close it, and the time keeps going', async ({ ext }) => {
  let popup = await ext.open('popup');
  await expect(popup.getByTestId('clock')).toHaveText('25:00');
  await popup.getByLabel('Custom length in minutes').fill('0');
  await expect(popup.getByText('whole number from 1 to 240')).toBeVisible();
  await expect(popup.getByRole('button', { name: 'Start focus' })).toBeDisabled();
  await popup.getByLabel('Custom length in minutes').fill('40');
  await popup.getByRole('button', { name: 'Start focus' }).focus();
  await popup.keyboard.press('Enter');
  await expect(popup.getByTestId('clock')).toHaveText(/^39:5\d$/);
  await popup.close();
  popup = await ext.open('popup');
  await expect(popup.getByTestId('clock')).toHaveText(/^39:[0-5]\d$/);
  await popup.getByRole('button', { name: 'Pause' }).click();
  const paused = await popup.getByTestId('clock').textContent();
  await popup.waitForTimeout(1300);
  await expect(popup.getByTestId('clock')).toHaveText(paused!);
  await popup.getByRole('button', { name: 'Resume' }).click();
  await popup.getByRole('button', { name: 'Stop' }).click();
  await expect(popup.getByTestId('clock')).toHaveText('25:00');
});

test('dashboard: tasks count towards the daily goal', async ({ ext }) => {
  const page = await ext.open('newtab');
  await page.getByLabel('New task').fill('Read chapter 3');
  await page.keyboard.press('Enter');
  await page.getByRole('checkbox', { name: 'Read chapter 3' }).click();
  await expect(page.getByText('1 of 3')).toBeVisible();
  await page.getByRole('button', { name: 'Delete Read chapter 3' }).click();
  await expect(page.getByText('Nothing planned yet')).toBeVisible();
  await page.getByRole('button', { name: 'History' }).click();
  await expect(page.getByText('This is off.')).toBeVisible();
});

test('settings: blocklists, lengths and schedules', async ({ ext }) => {
  const page = await ext.open('options');
  await page.getByLabel('Add websites to Distractions').fill('not_a_site');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('is not a website');
  await page.getByLabel('Add websites to Distractions').fill('https://www.youtube.com/feed, reddit.com');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Remove youtube.com' })).toBeVisible();
  await page.getByRole('button', { name: 'Remove reddit.com' }).click();
  await expect(page.getByRole('button', { name: 'Remove reddit.com' })).toHaveCount(0);

  await page.getByLabel('Focus, in minutes').fill('45');
  await page.keyboard.press('Enter');
  await page.getByLabel('Short break, in minutes').fill('999');
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Short break, in minutes')).toHaveValue('5');

  await page.getByRole('button', { name: 'Add a schedule' }).click();
  await page.getByLabel('Name', { exact: true }).fill('Homework');
  await page.getByLabel('Starts at').fill('16:30');
  await page.getByLabel('Friday').uncheck();
  await page.getByRole('button', { name: 'Save schedule' }).click();
  await expect(page.getByText('Mon, Tue, Wed, Thu at 16:30 for 50 min')).toBeVisible();
  await page.getByLabel('Homework is on').click();
  await expect.poll(async () => (await ext.state()).schedules[0]!.enabled).toBe(false);
  expect((await ext.state()).settings.focusMinutes).toBe(45);
});

test('backup: save, change, restore, and refuse a wrong file', async ({ ext }) => {
  await ext.send({ type: 'task.add', title: 'In the backup' });
  const page = await ext.open('options');
  page.on('dialog', (d) => void d.accept());
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save a backup' }).click();
  const path = await (await downloading).path();
  expect(await readFile(path, 'utf8')).toContain('In the backup');
  await ext.send({ type: 'task.remove', id: (await ext.state()).tasks[0]!.id });

  await page.getByLabel('Backup file').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"nope":1}') });
  await expect(page.getByRole('alert')).toContainText('not a FocusFlow backup');
  expect((await ext.state()).tasks).toEqual([]);
  await page.getByLabel('Backup file').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: await readFile(path) });
  await expect(page.getByText('Backup restored.')).toBeVisible();
  expect((await ext.state()).tasks[0]!.title).toBe('In the backup');
});

for (const scheme of ['light', 'dark'] as const) {
  test(`every page is accessible and fits narrow screens in ${scheme}`, async ({ ext }) => {
    await ext.send({ type: 'task.add', title: 'A task' });
    await ext.send({ type: 'site.add', listId: (await ext.state()).blocklists[0]!.id, input: 'youtube.com' });
    await ext.send({ type: 'settings.update', patch: { theme: scheme } });
    for (const name of ['popup', 'newtab', 'options'] as const) {
      const page = await ext.open(name);
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await expect(page.getByText(name === 'options' ? 'Blocked page' : 'A task').first()).toBeVisible();
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations.map((v) => `${name}: ${v.id}: ${v.nodes.map((x) => x.target.join(' ')).join(', ')}`)).toEqual([]);
      if (name !== 'popup') await page.setViewportSize({ width: 360, height: 740 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), name).toBeLessThanOrEqual(0);
      expect(await page.evaluate(() => getComputedStyle(document.body).font)).toMatch(/^15px.*Schibsted/);
      expect(errors).toEqual([]);
      await page.close();
    }
  });
}
