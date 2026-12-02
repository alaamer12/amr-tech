import { defineMdastPlugin } from 'satteri';
import { statSync } from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

// Standalone document links (a link alone in its paragraph) render as a
// download card instead of an inline anchor. Inline links are untouched.
const DOC_TYPES = {
  pdf: { badge: 'PDF', kind: 'PDF document' },
  doc: { badge: 'DOC', kind: 'Word document' },
  docx: { badge: 'DOCX', kind: 'Word document' },
  xls: { badge: 'XLS', kind: 'Excel spreadsheet' },
  xlsx: { badge: 'XLSX', kind: 'Excel spreadsheet' },
  ppt: { badge: 'PPT', kind: 'PowerPoint presentation' },
  pptx: { badge: 'PPTX', kind: 'PowerPoint presentation' },
  odt: { badge: 'ODT', kind: 'Text document' },
  ods: { badge: 'ODS', kind: 'Spreadsheet' },
  odp: { badge: 'ODP', kind: 'Presentation' },
  rtf: { badge: 'RTF', kind: 'Rich text document' },
  txt: { badge: 'TXT', kind: 'Text file' },
  csv: { badge: 'CSV', kind: 'CSV data' },
  epub: { badge: 'EPUB', kind: 'eBook' },
  zip: { badge: 'ZIP', kind: 'Archive' },
};

const escapeHtml = (s) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const humanSize = (bytes) => {
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB'];
  let value = bytes / 1024;
  let i = 0;
  while (value >= 1024 && i < units.length - 1) {
    value /= 1024;
    i++;
  }
  return `${value >= 10 ? Math.round(value) : value.toFixed(1)} ${units[i]}`;
};

// Maps an author-facing href to its "/media/..." form, or null when the link
// does not point at self-hosted media. Accepts both "/media/..." (the hast
// media-base convention) and the already base-prefixed "<base>/media/..."
// the asset resolver writes into posts.
function mediaRef(url, base) {
  if (url.startsWith(`${base}/media/`)) return url.slice(base.length);
  if (url.startsWith('/media/')) return url;
  return null;
}

const DOWNLOAD_ICON =
  '<svg class="file-card__icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>';

export const createAttachmentPlugin = (base) =>
  defineMdastPlugin({
    name: 'amr-attachments',
    paragraph(node, ctx) {
      const kids = node.children ?? [];
      if (kids.length !== 1 || kids[0].type !== 'link') return;
      const link = kids[0];
      // Only plain-text links become cards; a linked image keeps its render.
      if (!link.children?.every((c) => c.type === 'text')) return;

      const cleanUrl = link.url.split(/[?#]/)[0];
      const ext = cleanUrl.split('.').pop().toLowerCase();
      const type = DOC_TYPES[ext];
      if (!type) return;

      const ref = mediaRef(link.url, base);
      if (!ref) return;
      const fileAbs = path.join(ROOT, 'public', ref.slice(1));

      const file = ctx.fileURL ? decodeURIComponent(ctx.fileURL.pathname).replace(/^\/[A-Za-z]:/, '') : 'unknown file';
      let size;
      try {
        size = statSync(fileAbs).size;
      } catch {
        throw new Error(
          `ATTACHMENT NOT FOUND — ${file}\nLink "${link.url}" points at ${path.relative(ROOT, fileAbs)}, which does not exist in public/.`,
        );
      }

      const filename = decodeURIComponent(path.basename(cleanUrl));
      const label = link.children.map((c) => c.value).join('').trim() || filename;
      const finalHref = base + ref;
      const meta = [type.kind, humanSize(size), ...(label !== filename ? [filename] : [])].join(' · ');

      ctx.replaceNode(node, {
        raw: `<div class="file-card">
  <a class="file-card__main" href="${escapeHtml(finalHref)}">
    <span class="file-card__badge" aria-hidden="true">${type.badge}</span>
    <span class="file-card__text">
      <span class="file-card__name" dir="auto">${escapeHtml(label)}</span>
      <span class="file-card__meta" dir="ltr">${escapeHtml(meta)}</span>
    </span>
  </a>
  <a class="file-card__download" href="${escapeHtml(finalHref)}" download="${escapeHtml(filename)}" aria-label="Download ${escapeHtml(filename)}" title="Download">${DOWNLOAD_ICON}</a>
</div>`,
        mdxExpressions: false,
      });
    },
  });
