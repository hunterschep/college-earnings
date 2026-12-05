import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'astro/config';
import preact from '@astrojs/preact';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';

// Build id appended to client data requests (lib/load.ts) so browsers never use a cached copy
// of JSON from an older build. It hashes what that JSON is made from, the pipeline output and the
// code that shapes it, so an unrelated change leaves every page's script, and so every page, as is.
const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const filesIn = (dir) =>
  readdirSync(here(dir), { recursive: true, withFileTypes: true })
    .filter((d) => d.isFile())
    .map((d) => join(d.parentPath, d.name));
const jsonSources = [...filesIn('../data/build/'), ...filesIn('src/pages/data/'), here('src/lib/data.ts'), here('src/lib/rows.ts')].sort();
const buildId = createHash('sha256')
  .update(jsonSources.map((f) => readFileSync(f)).join('\0'))
  .digest('base64url')
  .slice(0, 10);

export default defineConfig({
  site: process.env.SITE_URL ?? 'https://college-earnings.example',
  // The embed page is noindex: it's a widget for other sites, not a page to land on.
  integrations: [preact(), sitemap({ filter: (page) => !/^\/(embed|account|list)\//.test(new URL(page).pathname) })],
  vite: { plugins: [tailwindcss()], define: { __BUILD_ID__: JSON.stringify(buildId) } },
  build: { format: 'directory', concurrency: 8 },
  devToolbar: { enabled: false },
  prefetch: { prefetchAll: false, defaultStrategy: 'hover' },
});
