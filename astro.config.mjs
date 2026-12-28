import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { satteri } from '@astrojs/markdown-satteri';
import { transformerMetaHighlight, transformerMetaWordHighlight } from '@shikijs/transformers';
import { transformerMetaTitle, transformerMetaDiff } from './src/lib/shiki-meta.mjs';
import { amrDerivedTitle } from './src/lib/remark/derived-title.mjs';
import { amrHighlight } from './src/lib/remark/highlight.mjs';
import { arabicBlockDirection } from './src/lib/remark/arabic-direction.mjs';
import { createTreeLinksPlugin } from './src/lib/remark/tree-links.mjs';
import { createAttachmentPlugin } from './src/lib/remark/attachments.mjs';
import { amrMermaid } from './src/lib/remark/mermaid.mjs';
import { createMediaBasePlugin, taskListLabels } from './src/lib/hast/media-base.mjs';
import { readdirSync, existsSync } from 'node:fs';
import path from 'node:path';

export const SITE_BASE = '/amr-tech';

// Redirect stubs (noindex) must not appear in the sitemap: root + latest-version aliases.
function noindexStubs() {
  const dir = './src/content/blogs';
  const stubs = ['/'];
  if (existsSync(dir)) {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (!e.isDirectory()) continue;
      const vs = readdirSync(path.join(dir, e.name))
        .filter((f) => /^v\d+\.md$/i.test(f))
        .map((f) => Number(f.slice(1).match(/^\d+/)[0]));
      if (vs.length > 1) stubs.push(`/blogs/${e.name}/v${Math.max(...vs)}/`);
    }
  }
  return stubs;
}
const STUBS = noindexStubs();

export default defineConfig({
  site: 'https://alaamer12.github.io',
  base: `${SITE_BASE}/`,
  trailingSlash: 'ignore',
  prefetch: {
    prefetchAll: true,
    defaultStrategy: 'hover',
  },
  integrations: [
    {
      name: 'amr-dev-root-redirect',
      hooks: {
        'astro:server:setup': ({ server }) => {
          const httpServer = server.httpServer;
          if (!httpServer) return;
          const origListeners = httpServer.listeners('request');
          httpServer.removeAllListeners('request');
          httpServer.on('request', (req, res) => {
            const pathOnly = (req.url || '/').split('?')[0];
            if ((req.method === 'GET' || req.method === 'HEAD') && (pathOnly === '/' || pathOnly === '')) {
              res.statusCode = 302;
              res.setHeader('Location', `${SITE_BASE}/blogs/`);
              res.end();
              return;
            }
            for (const fn of origListeners) fn.call(httpServer, req, res);
          });
        },
      },
    },
    sitemap({
      filter: (page) => {
        if (page.endsWith('.md')) return false;
        const rel = page.slice('https://alaamer12.github.io'.length + SITE_BASE.length) || '/';
        // noindex alias stubs: /blogs/<anything>/index/ redirects to its folder URL
        if (rel.endsWith('index/')) return false;
        return !STUBS.includes(rel.endsWith('/') ? rel : `${rel}/`);
      },
    }),
  ],
  image: {
    layout: 'constrained',
    responsiveStyles: true,
  },
  markdown: {
    shikiConfig: {
      themes: { light: 'github-light', dark: 'github-dark' },
      defaultColor: false,
      transformers: [
        transformerMetaHighlight(),
        transformerMetaWordHighlight(),
        transformerMetaTitle(),
        transformerMetaDiff(),
      ],
    },
    processor: satteri({
      mdastPlugins: [amrDerivedTitle, amrHighlight, amrMermaid, arabicBlockDirection, createTreeLinksPlugin(`${SITE_BASE}/`), createAttachmentPlugin(SITE_BASE)],
      hastPlugins: [createMediaBasePlugin(SITE_BASE), taskListLabels],
    }),
  },
});
