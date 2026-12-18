import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { buildMirrorRouteMap } from '../src/lib/md-mirrors.mjs';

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

function parseUrlArg() {
  const arg = process.argv.find((a) => a.startsWith('--url='));
  if (arg) return arg.slice('--url='.length).replace(/\/$/, '');
  const idx = process.argv.indexOf('--url');
  if (idx !== -1 && process.argv[idx + 1]) return process.argv[idx + 1].replace(/\/$/, '');
  return null;
}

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
  const liveOrigin = parseUrlArg();
  let server = null;
  let origin = liveOrigin;

  if (!origin) {
    if (!fs.existsSync(DIST_DIR)) {
      console.error('dist/ not found. Run `bun run build` first, or pass --url=http://localhost:4321.');
      process.exit(1);
    }
    const started = await startStaticServer();
    server = started.server;
    origin = started.origin;
  }

  try {
    // Map targetUrl -> Set<source>
    const urlSources = new Map();
    const addTarget = (target, source) => {
      if (!urlSources.has(target)) urlSources.set(target, new Set());
      urlSources.get(target).add(source);
    };

    // 1. Every raw .md mirror route expected by the site
    const mirrorMap = await buildMirrorRouteMap(BASE);
    for (const mirrorPath of mirrorMap.keys()) {
      addTarget(mirrorPath, 'md-mirror-manifest');
    }

    // 2. Core site endpoints
    for (const core of [`${BASE}/blogs/`, `${BASE}/llms.txt`, `${BASE}/rss.xml`, `${BASE}/robots.txt`]) {
      addTarget(core, 'core-routes');
    }

    // 3. Crawl every HTML page from dist/ (if built) and check all internal links
    let htmlPageCount = 0;
    if (fs.existsSync(DIST_DIR)) {
      const htmlFiles = collectHtmlFiles(DIST_DIR);
      htmlPageCount = htmlFiles.length;
      for (const file of htmlFiles) {
        const rel = path.relative(DIST_DIR, file).replace(/\\/g, '/');
        if (rel === '404.html') continue;
        const pageUrlPath = `${BASE}/${rel.replace(/index\.html$/, '')}`;
        addTarget(pageUrlPath, 'dist-page');
        // Also verify non-trailing-slash variant (e.g. /amr-tech/blogs/.../page) does not 404
        if (pageUrlPath.endsWith('/') && pageUrlPath !== `${BASE}/`) {
          addTarget(pageUrlPath.slice(0, -1), 'no-trailing-slash-variant');
        }
        const html = fs.readFileSync(file, 'utf8');
        for (const target of extractInternalLinks(html, pageUrlPath)) {
          if (target.endsWith('.md') && target.startsWith(`${BASE}/blogs/`)) {
            addTarget(`UNREWRITTEN:${target}`, pageUrlPath);
          } else {
            addTarget(target, pageUrlPath);
          }
        }
      }
    }

    const broken = [];
    const targets = [...urlSources.keys()];

    for (const target of targets) {
      if (target.startsWith('UNREWRITTEN:')) {
        broken.push({
          status: 'UNREWRITTEN_MD_LINK',
          target: target.slice('UNREWRITTEN:'.length),
          sources: [...urlSources.get(target)].slice(0, 3),
        });
        continue;
      }

      const encodedPath = target
        .split('/')
        .map((seg) => encodeURIComponent(decodeURIComponent(seg)))
        .join('/');
      const res = await fetch(`${origin}${encodedPath}`);
      if (res.status !== 200) {
        broken.push({
          status: res.status,
          target,
          sources: [...urlSources.get(target)].slice(0, 3),
        });
      }
    }

    if (broken.length > 0) {
      console.error(`\n[e2e-links] FAIL (${origin}): ${broken.length} broken URL(s) out of ${targets.length} checked:\n`);
      for (const item of broken.slice(0, 20)) {
        console.error(`  ${item.status} ${item.target}`);
        for (const src of item.sources) {
          console.error(`      <- ${src}`);
        }
      }
      if (broken.length > 20) {
        console.error(`  ... and ${broken.length - 20} more.`);
      }
      process.exitCode = 1;
    } else {
      console.log(
        `[e2e-links] PASS (${origin}): all ${targets.length} URLs (HTML routes, internal links, and ${mirrorMap.size} .md mirrors across ${htmlPageCount} pages) returned 200 OK.`,
      );
    }
  } finally {
    if (server) server.close();
  }
}

main();
