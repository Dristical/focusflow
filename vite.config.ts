import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

const pages = ['popup', 'newtab', 'options', 'blocked'];

export default defineConfig({
  plugins: [react()],
  build: {
    target: 'chrome123',
    modulePreload: false,
    rolldownOptions: {
      input: { ...Object.fromEntries(pages.map((p) => [p, `${p}.html`])), background: 'src/background/index.ts' },
      output: {
        // The manifest needs a fixed name for the service worker.
        entryFileNames: (chunk) => (chunk.name === 'background' ? 'background.js' : 'assets/[name]-[hash].js'),
      },
    },
  },
  test: { include: ['tests/**/*.test.ts'] },
});
