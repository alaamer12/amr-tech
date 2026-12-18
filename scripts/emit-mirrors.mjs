import { mkdir, copyFile } from 'node:fs/promises';
import path from 'node:path';
import { collectMirrors } from '../src/lib/md-mirrors.mjs';

const ROOT = process.cwd();
const CONTENT_DIR = path.join(ROOT, 'src', 'content', 'blogs');
const DIST_BLOGS = path.join(ROOT, 'dist', 'blogs');

const mirrors = await collectMirrors(CONTENT_DIR);
await mkdir(DIST_BLOGS, { recursive: true });

let count = 0;
for (const { file, targets } of mirrors) {
  for (const t of targets) {
    const dest = path.join(DIST_BLOGS, t);
    await mkdir(path.dirname(dest), { recursive: true });
    await copyFile(file, dest);
    count++;
  }
}

console.log(`emit-mirrors: wrote ${count} raw .md mirror(s)`);
