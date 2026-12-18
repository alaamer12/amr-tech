import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';

export function isDraft(text) {
  const fm = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  return fm ? /^draft:\s*true\s*$/m.test(fm[1]) : false;
}

async function walkMd(dir, rel) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const abs = path.join(dir, e.name);
    const r = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) out.push(...(await walkMd(abs, r)));
    else if (e.name.endsWith('.md')) out.push({ file: abs, rel: r });
  }
  return out;
}

/**
 * Collects all non-draft raw Markdown mirror mappings under `contentDir`.
 * Returns `Array<{ file: string, targets: string[] }>` where each target is
 * a POSIX path relative to `/blogs/` (e.g. `my-post.md`, `tree/page.md`).
 */
export async function collectMirrors(contentDir = path.join(process.cwd(), 'src', 'content', 'blogs')) {
  const mirrors = [];
  const entries = await readdir(contentDir, { withFileTypes: true });

  for (const e of entries) {
    if (e.isFile() && e.name.endsWith('.md')) {
      const file = path.join(contentDir, e.name);
      if (!isDraft(await readFile(file, 'utf-8'))) {
        mirrors.push({ file, targets: [e.name] });
      }
    } else if (e.isDirectory()) {
      const dirAbs = path.join(contentDir, e.name);
      const files = await readdir(dirAbs);
      const rootIdx = files.find((f) => /^(index|readme)\.md$/i.test(f));

      if (rootIdx) {
        const all = await walkMd(dirAbs, '');
        for (const { file, rel } of all) {
          if (isDraft(await readFile(file, 'utf-8'))) continue;
          const targets = [path.posix.join(e.name, rel)];
          if (rel === rootIdx) targets.push(`${e.name}.md`);
          mirrors.push({ file, targets });
        }
        continue;
      }

      const versions = [];
      for (const f of files) {
        const m = f.match(/^v(\d+)\.md$/i);
        if (m) versions.push({ file: path.join(dirAbs, f), version: Number(m[1]) });
      }
      if (versions.length > 0) {
        versions.sort((a, b) => a.version - b.version);
        const latest = versions[versions.length - 1];
        for (const { file, version } of versions) {
          if (isDraft(await readFile(file, 'utf-8'))) continue;
          const targets =
            version === latest.version
              ? [`${e.name}.md`]
              : [path.posix.join(e.name, `v${version}.md`)];
          mirrors.push({ file, targets });
        }
      }
    }
  }

  return mirrors;
}

/**
 * Builds a Map from URL path (e.g. `/amr-tech/blogs/foo/bar.md`) to absolute file path.
 */
export async function buildMirrorRouteMap(base = '/amr-tech', contentDir) {
  const cleanBase = base.replace(/\/$/, '');
  const mirrors = await collectMirrors(contentDir);
  const map = new Map();
  for (const { file, targets } of mirrors) {
    for (const t of targets) {
      map.set(`${cleanBase}/blogs/${t}`, file);
    }
  }
  return map;
}
