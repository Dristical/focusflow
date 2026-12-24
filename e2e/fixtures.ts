import { test as base, chromium, type BrowserContext, type Page } from '@playwright/test';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Command } from '../src/core/commands';
import type { State } from '../src/core/schema';

export interface Extension {
  context: BrowserContext;
  open: (page: 'popup' | 'newtab' | 'options') => Promise<Page>;
  site: (host: string) => string;
  state: () => Promise<State>;
  send: (command: Command) => Promise<void>;
  /** Writes stored data directly, to set up a situation that would take hours to reach. */
  patch: (data: Partial<State>) => Promise<void>;
  /** Closes the whole browser and opens it again with the same profile. */
  restart: () => Promise<void>;
}

/**
 * Runs the built extension in real Chromium against a local web server.
 * `grant` puts optional permissions into a copy of the manifest, because Chrome's own
 * permission prompt cannot be clicked by a test.
 */
export const test = base.extend<{ grant: { permissions?: string[]; hosts?: string[] }; ext: Extension }>({
  grant: [{}, { option: true }],
  ext: async ({ grant }, use) => {
    // The system temp folder is usually on the fastest disk, and browser profiles are thousands of small files.
    const temp = await mkdtemp(join(tmpdir(), 'focusflow-'));
    const dist = join(temp, 'extension');
    await cp('dist', dist, { recursive: true });
    const manifest = JSON.parse(await readFile(`${dist}/manifest.json`, 'utf8')) as Record<string, unknown> & { permissions: string[] };
    await writeFile(`${dist}/manifest.json`, JSON.stringify({ ...manifest, permissions: [...manifest.permissions, ...(grant.permissions ?? [])], host_permissions: grant.hosts ?? [] }));

    const server = createServer((req, res) => res.setHeader('content-type', 'text/html').end(`<title>${req.headers.host}</title><h1>Real page</h1>`));
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    const port = (server.address() as AddressInfo).port;

    const launch = () => chromium.launchPersistentContext(join(temp, 'profile'), {
      channel: 'chromium',
      viewport: { width: 1280, height: 900 },
      acceptDownloads: true,
      args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`, '--host-resolver-rules=MAP *.test 127.0.0.1'],
    });
    let context = await launch();
    let id = '';
    let control: Page;
    const connect = async () => {
      const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
      id = new URL(worker.url()).host;
      control = context.pages()[0] ?? (await context.newPage());
      await control.goto(`chrome-extension://${id}/manifest.json`);
      // manifest.json has no extension APIs, so control the extension from one of its own pages.
      await control.goto(`chrome-extension://${id}/blocked.html`);
    };
    await connect();

    const ext: Extension = {
      get context() { return context; },
      open: async (name) => {
        const page = await context.newPage();
        if (name === 'popup') await page.setViewportSize({ width: 348, height: 600 });
        await page.goto(`chrome-extension://${id}/${name}.html`);
        return page;
      },
      site: (host) => `http://${host}:${port}/`,
      state: () => control.evaluate(() => chrome.storage.local.get<State>()),
      send: async (command) => {
        const reply = await control.evaluate((c) => chrome.runtime.sendMessage<Command, { ok: boolean; error?: string }>(c), command);
        if (!reply.ok) throw new Error(reply.error);
      },
      patch: (data) => control.evaluate((d) => chrome.storage.local.set(d), data),
      restart: async () => {
        await context.close();
        context = await launch();
        await connect();
      },
    };
    // Finishes first-run setup. Not repeated after restart(), so tests see what Chrome does by itself.
    await ext.send({ type: 'sync' });
    await use(ext);
    await context.close();
    server.close();
    await rm(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  },
});
export { expect } from '@playwright/test';
