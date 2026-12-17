import { defineMdastPlugin } from 'satteri';

const PRESETS = new Set([
  'whatsapp',
  'terracotta',
  'sage',
  'slate',
  'amber',
  'purple',
  'android',
  'ios',
  'firebase',
  'telegram',
]);

const VARIANTS = new Set(['soft', 'text', 'underline', 'solid', 'glow', 'gradient']);

const FONTS = new Set([
  'chrome',
  'sans',
  'title',
  'display',
  'body',
  'serif',
  'mono',
  'logo',
  'verse',
  'editorial',
]);

// Matches ==highlighted text== optionally followed by {attr="value" ...} or {preset variant font}.
// Escaped \== is ignored by checking the preceding character.
const HIGHLIGHT_RE = /(?<!\\)==([^=\n]+?)==(?:\{([^}\n]*)\})?/g;

/**
 * Parse `{preset="whatsapp" variant="text" font="chrome" weight="800" color="#..." darkColor="#..."}`
 * or shorthand `{whatsapp text chrome}` into hProperties for `<mark class="hl">`.
 */
function parseHighlightAttrs(rawAttrs = '') {
  const props = { className: ['hl'] };
  const styles = [];
  const trimmed = rawAttrs.trim();
  if (!trimmed) return props;

  // Extract key="val", key='val', curly-quoted, or unquoted key=val pairs first, leaving bare tokens.
  const kvRe = /([a-zA-Z][\w-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|\u201c([^\u201d]*)\u201d|\u2018([^\u2019]*)\u2019|([^\s}]+))/g;
  const consumed = [];
  let m;
  while ((m = kvRe.exec(trimmed)) !== null) {
    consumed.push([m.index, m.index + m[0].length]);
    const key = m[1].toLowerCase();
    const rawVal = m[2] ?? m[3] ?? m[4] ?? m[5] ?? m[6] ?? '';
    const val = rawVal.replace(/^["'\u201c\u2018]+|["'\u201d\u2019]+$/g, '');
    applyOption(key, val, props, styles);
  }

  // Remaining bare tokens (e.g. `{whatsapp text mono}`)
  let rest = '';
  let cursor = 0;
  for (const [start, end] of consumed) {
    rest += trimmed.slice(cursor, start) + ' ';
    cursor = end;
  }
  rest += trimmed.slice(cursor);

  for (const token of rest.split(/\s+/).filter(Boolean)) {
    const clean = token.replace(/^\./, '').toLowerCase();
    if (PRESETS.has(clean)) props['data-hl'] = clean;
    else if (VARIANTS.has(clean)) props['data-hl-variant'] = clean;
    else if (FONTS.has(clean)) props['data-hl-font'] = clean;
    else if (clean === 'bold') styles.push('--hl-weight: 800');
    else if (/^[3-9]00$/.test(clean)) styles.push(`--hl-weight: ${clean}`);
  }

  if (styles.length > 0) {
    props.style = styles.join('; ');
  }
  return props;
}

function applyOption(key, val, props, styles) {
  switch (key) {
    case 'preset':
    case 'brand':
      props['data-hl'] = val.toLowerCase();
      break;
    case 'variant':
    case 'style':
      props['data-hl-variant'] = val.toLowerCase();
      break;
    case 'font':
      props['data-hl-font'] = val.toLowerCase();
      break;
    case 'weight':
      styles.push(`--hl-weight: ${val}`);
      break;
    case 'color':
    case 'fg':
      styles.push(`--hl-fg: ${val}`);
      break;
    case 'darkcolor':
    case 'dark-color':
    case 'darkfg':
      styles.push(`--hl-fg-dark: ${val}`);
      break;
    case 'bg':
      styles.push(`--hl-bg: ${val}`);
      break;
    case 'darkbg':
    case 'dark-bg':
      styles.push(`--hl-bg-dark: ${val}`);
      break;
    case 'border':
      styles.push(`--hl-border: ${val}`);
      break;
    case 'darkborder':
    case 'dark-border':
      styles.push(`--hl-border-dark: ${val}`);
      break;
    case 'radius':
      styles.push(`--hl-radius: ${val}`);
      break;
    case 'color2':
    case 'fg2':
      styles.push(`--hl-fg-2: ${val}`);
      break;
    case 'class':
      props.className.push(...val.split(/\s+/).filter(Boolean));
      break;
  }
}

function splitTextNode(textNode) {
  const value = textNode.value;
  if (!value || !value.includes('==')) return null;

  HIGHLIGHT_RE.lastIndex = 0;
  const out = [];
  let lastIndex = 0;
  let match;

  while ((match = HIGHLIGHT_RE.exec(value)) !== null) {
    const [full, inner, rawAttrs] = match;
    if (match.index > lastIndex) {
      out.push({ type: 'text', value: value.slice(lastIndex, match.index).replaceAll('\\==', '==') });
    }
    const hProperties = parseHighlightAttrs(rawAttrs);
    out.push({
      type: 'emphasis',
      data: { hName: 'mark', hProperties },
      children: [{ type: 'text', value: inner }],
    });
    lastIndex = match.index + full.length;
  }

  if (lastIndex === 0) return null;
  if (lastIndex < value.length) {
    out.push({ type: 'text', value: value.slice(lastIndex).replaceAll('\\==', '==') });
  }
  return out;
}

function transformChildren(node, ctx) {
  const children = node.children;
  if (!Array.isArray(children) || children.length === 0) return;

  let changed = false;
  const next = [];
  for (const child of children) {
    if (child.type === 'text') {
      const replacement = splitTextNode(child);
      if (replacement) {
        next.push(...replacement);
        changed = true;
        continue;
      }
    }
    next.push(child);
  }

  if (changed) {
    ctx.setProperty(node, 'children', next);
  }
}

/**
 * Transforms `==word==` and `==word=={preset="whatsapp" variant="text" font="chrome"}`
 * inside markdown prose, headings, lists, blockquotes, and tables into `<mark class="hl">`.
 */
export const amrHighlight = defineMdastPlugin({
  name: 'amr-highlight',
  paragraph(node, ctx) {
    transformChildren(node, ctx);
  },
  heading(node, ctx) {
    transformChildren(node, ctx);
  },
  blockquote(node, ctx) {
    transformChildren(node, ctx);
  },
  listItem(node, ctx) {
    transformChildren(node, ctx);
  },
  tableCell(node, ctx) {
    transformChildren(node, ctx);
  },
  strong(node, ctx) {
    transformChildren(node, ctx);
  },
  emphasis(node, ctx) {
    transformChildren(node, ctx);
  },
  link(node, ctx) {
    transformChildren(node, ctx);
  },
});

