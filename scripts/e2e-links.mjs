import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';

const DIST_DIR = path.resolve(process.cwd(), 'dist');
const BASE = '/amr-tech';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.pdf': 'application/pdf',
  '.xml': 'application/xml',
  '.txt': 'text/plain; charset=utf-8',
  '.json': 'application/json',
  '.woff2': 'font/woff2',
};

function startStaticServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0].split('#')[0]);
      if (!urlPath.startsWith(BASE)) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }

      const rel = urlPath.slice(BASE.length).replace(/^\/+/, '');
      let filePath = path.join(DIST_DIR, rel);

      if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
        filePath = path.join(filePath, 'index.html');
      } else if (!fs.existsSync(filePath) && fs.existsSync(`${filePath}.html`)) {
        filePath = `${filePath}.html`;
      }

      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        res.writeHead(404);
        res.end('404 Not Found');
        return;
      }

      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    });

    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, origin: `http://127.0.0.1:${port}` });
    });
  });
}

function collectHtmlFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) results.push(...collectHtmlFiles(abs));
    else if (entry.name.endsWith('.html')) results.push(abs);
  }
  return results;
}

function extractInternalLinks(html, pageUrlPath) {
  const links = [];
  const hrefRe = /<a\b[^>]*?\shref\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
  let m;
  while ((m = hrefRe.exec(html)) !== null) {
    const raw = (m[1] ?? m[2] ?? '').trim();
    if (!raw || raw.startsWith('#') || raw.startsWith('mailto:') || raw.startsWith('tel:') || raw.startsWith('javascript:')) {
      continue;
    }
    if (/^https?:\/\//i.test(raw)) continue;

    let resolved;
    if (raw.startsWith('/')) {
      resolved = raw.split('#')[0].split('?')[0];
    } else {
      const baseDir = pageUrlPath.endsWith('/') ? pageUrlPath : path.posix.dirname(pageUrlPath) + '/';
      resolved = path.posix.normalize(path.posix.join(baseDir, raw.split('#')[0].split('?')[0]));
    }

    if (resolved.startsWith(BASE)) {
      links.push(resolved);
    }
  }
  return links;
}

async function main() {
  if (!fs.existsSync(DIST_DIR)) {
    console.error('dist/ not found. Run `bun run build` first.');
    process.exit(1);
  }

  const { server, origin } = await startStaticServer();
  try {
    const htmlFiles = collectHtmlFiles(DIST_DIR);
    // Map targetUrl -> Set<sourcePage>
    const urlSources = new Map();

    for (const file of htmlFiles) {
      const rel = path.relative(DIST_DIR, file).replace(/\\/g, '/');
      if (rel === '404.html') continue;
      const pageUrlPath = `${BASE}/${rel.replace(/index\.html$/, '')}`;
      const html = fs.readFileSync(file, 'utf8');

      for (const target of extractInternalLinks(html, pageUrlPath)) {
        if (!urlSources.has(target)) urlSources.set(target, new Set());
        urlSources.get(target).add(pageUrlPath);
      }
    }

    const broken = [];
    const targets = [...urlSources.keys()];

    for (const target of targets) {
      if (target.endsWith('.md') && target.startsWith(`${BASE}/blogs/`)) {
        broken.push({
          status: 'UNREWRITTEN_MD_LINK',
          target,
          sources: [...urlSources.get(target)].slice(0, 3),
        });
        continue;
      }
      const res = await fetch(`${origin}${target}`);
      if (res.status !== 200) {
        broken.push({
          status: res.status,
          target,
          sources: [...urlSources.get(target)].slice(0, 3),
        });
      }
    }

    if (broken.length > 0) {
      console.error(`\n[e2e-links] FAIL: ${broken.length} broken internal URL(s) out of ${targets.length} checked:\n`);
      for (const item of broken) {
        console.error(`  ${item.status} ${item.target}`);
        for (const src of item.sources) {
          console.error(`      <- linked from ${src}`);
        }
      }
      process.exitCode = 1;
    } else {
      console.log(`[e2e-links] PASS: all ${targets.length} internal URLs returned 200 OK across ${htmlFiles.length} HTML pages.`);
    }
  } finally {
    server.close();
  }
}

main();
