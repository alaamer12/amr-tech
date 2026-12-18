import type { APIContext, GetStaticPaths } from 'astro';
import { readFile } from 'node:fs/promises';
import { collectMirrors } from '../../lib/md-mirrors.mjs';

export const getStaticPaths: GetStaticPaths = async () => {
  const mirrors = await collectMirrors();
  const paths = [];

  for (const { file, targets } of mirrors) {
    for (const target of targets) {
      // Strip trailing `.md` because the filename `[...slug].md.ts` supplies `.md`
      const slug = target.replace(/\.md$/i, '');
      paths.push({
        params: { slug },
        props: { file },
      });
    }
  }

  return paths;
};

export async function GET({ props }: APIContext) {
  const { file } = props as { file: string };
  const content = await readFile(file, 'utf-8');
  return new Response(content, {
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
    },
  });
}

