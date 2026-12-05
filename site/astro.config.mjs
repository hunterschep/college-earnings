import { defineConfig } from 'astro/config';
import preact from '@astrojs/preact';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  site: process.env.SITE_URL ?? 'https://college-earnings.example',
  // The embed page is noindex: it's a widget for other sites, not a page to land on.
  integrations: [preact(), sitemap({ filter: (page) => !/^\/(embed|account|list)\//.test(new URL(page).pathname) })],
  // Build id appended to client data requests so each deploy bypasses stale browser caches.
  vite: { plugins: [tailwindcss()], define: { __BUILD_ID__: JSON.stringify(Date.now().toString(36)) } },
  build: { format: 'directory', concurrency: 8 },
  devToolbar: { enabled: false },
  prefetch: { prefetchAll: false, defaultStrategy: 'hover' },
});
