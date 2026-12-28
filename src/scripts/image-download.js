// Lightbox modal with zoom/pan/download toolbox for all blog images and Mermaid diagrams.
// Pre-rendered diagram assets are fetched from /stash/diagrams/ (with inline SVG fallback).

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 4;
const ZOOM_STEP = 0.25;

let modalState = null;
let modalKeydownBound = false;

function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function downloadFileFromUrl(url, filename) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const blob = await res.blob();
  triggerBlobDownload(blob, filename);
}

async function downloadDiagram(diagramContainer) {
  const diagramId = diagramContainer.getAttribute('data-diagram-id');
  const base = document.documentElement.getAttribute('data-site-base') || '/amr-tech/';
  const cleanBase = base.endsWith('/') ? base : `${base}/`;
  const isDark =
    document.documentElement.getAttribute('data-theme') === 'dark' ||
    (!document.documentElement.getAttribute('data-theme') &&
      window.matchMedia('(prefers-color-scheme: dark)').matches);
  const themeSuffix = isDark ? '-dark' : '-light';

  if (diagramId) {
    for (const candidate of [`${diagramId}${themeSuffix}.svg`, `${diagramId}.svg`]) {
      try {
        const res = await fetch(`${cleanBase}stash/diagrams/${candidate}`);
        if (res.ok) {
          triggerBlobDownload(await res.blob(), candidate);
          return;
        }
      } catch {
        // Fall through to inline SVG serialization
      }
    }
  }

  const svgEl = diagramContainer.querySelector('svg');
  if (!svgEl) throw new Error('No SVG element found in diagram');

  const serializer = new XMLSerializer();
  let svgString = serializer.serializeToString(svgEl);
  if (!svgString.match(/^<svg[^>]+xmlns="http:\/\/www\.w3\.org\/2000\/svg"/)) {
    svgString = svgString.replace(/^<svg/, '<svg xmlns="http://www.w3.org/2000/svg"');
  }

  const bgColor = isDark ? '#141414' : '#fffefb';
  const viewBox = svgEl.getAttribute('viewBox') || '0 0 1000 800';
  const [, , vbW, vbH] = viewBox.split(/\s+/).map(Number);
  const bgRect = `<rect width="${vbW || '100%'}" height="${vbH || '100%'}" fill="${bgColor}" rx="8" />`;

  let existingStyle = '';
  const styleMatch = svgString.match(/<svg\b[^>]*?\sstyle="([^"]*)"/);
  if (styleMatch) existingStyle = styleMatch[1].replace(/;?$/, ';');
  const mergedStyle = `${existingStyle}background-color:${bgColor};`;

  svgString = svgString.replace(/(<svg\b[^>]*?)\sstyle="[^"]*"/g, '$1');
  svgString = svgString.replace(/(<svg\b)/, `$1 style="${mergedStyle}"`);
  svgString = svgString.replace(/(<svg\b[^>]*>)/, `$1\n  ${bgRect}`);

  const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  triggerBlobDownload(blob, `${diagramId || 'diagram'}${themeSuffix}.svg`);
}

function ensureModal() {
  if (modalState && document.body.contains(modalState.root)) {
    return modalState;
  }

  const root = document.createElement('div');
  root.className = 'img-modal';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', 'Image viewer');
  root.innerHTML = `
    <div class="img-modal__toolbox" role="toolbar" aria-label="Image tools">
      <button type="button" class="img-modal__tool" data-action="zoom-out" aria-label="Zoom out" title="Zoom out">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <circle cx="11" cy="11" r="8"></circle>
          <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
          <line x1="8" y1="11" x2="14" y2="11"></line>
        </svg>
      </button>
      <button type="button" class="img-modal__zoom-readout" data-action="zoom-reset" title="Reset zoom (100%)">100%</button>
      <button type="button" class="img-modal__tool" data-action="zoom-in" aria-label="Zoom in" title="Zoom in">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <circle cx="11" cy="11" r="8"></circle>
          <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
          <line x1="11" y1="8" x2="11" y2="14"></line>
          <line x1="8" y1="11" x2="14" y2="11"></line>
        </svg>
      </button>
      <span class="img-modal__divider" aria-hidden="true"></span>
      <button type="button" class="img-modal__tool img-modal__tool--download" data-action="download" aria-label="Download image" title="Download">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
          <polyline points="7 10 12 15 17 10"></polyline>
          <line x1="12" y1="15" x2="12" y2="3"></line>
        </svg>
      </button>
      <button type="button" class="img-modal__tool img-modal__tool--close" data-action="close" aria-label="Close viewer" title="Close (Esc)">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <line x1="18" y1="6" x2="6" y2="18"></line>
          <line x1="6" y1="6" x2="18" y2="18"></line>
        </svg>
      </button>
    </div>
    <div class="img-modal__stage">
      <div class="img-modal__viewport"></div>
    </div>
    <div class="img-modal__caption"></div>
  `;

  document.body.appendChild(root);

  const state = {
    root,
    toolbox: root.querySelector('.img-modal__toolbox'),
    viewport: root.querySelector('.img-modal__viewport'),
    stage: root.querySelector('.img-modal__stage'),
    caption: root.querySelector('.img-modal__caption'),
    zoomReadout: root.querySelector('[data-action="zoom-readout"], [data-action="zoom-reset"]'),
    zoomInBtn: root.querySelector('[data-action="zoom-in"]'),
    zoomOutBtn: root.querySelector('[data-action="zoom-out"]'),
    downloadBtn: root.querySelector('[data-action="download"]'),
    closeBtn: root.querySelector('[data-action="close"]'),
    zoom: 1,
    panX: 0,
    panY: 0,
    dragging: false,
    dragStartX: 0,
    dragStartY: 0,
    onDownload: null,
    lastFocused: null,
  };

  function applyTransform() {
    if (state.zoom <= 1) {
      state.panX = 0;
      state.panY = 0;
    }
    state.viewport.style.transform = `translate3d(${state.panX}px, ${state.panY}px, 0) scale(${state.zoom})`;
    state.viewport.classList.toggle('is-zoomed', state.zoom > 1);
    state.zoomReadout.textContent = `${Math.round(state.zoom * 100)}%`;
    state.zoomOutBtn.disabled = state.zoom <= MIN_ZOOM;
    state.zoomInBtn.disabled = state.zoom >= MAX_ZOOM;
  }

  function setZoom(next) {
    state.zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(next * 100) / 100));
    applyTransform();
  }

  function closeModal() {
    root.classList.remove('is-open');
    document.body.style.overflow = '';
    if (state.lastFocused && typeof state.lastFocused.focus === 'function') {
      state.lastFocused.focus();
    }
    state.lastFocused = null;
  }

  state.setZoom = setZoom;
  state.close = closeModal;

  state.zoomInBtn.addEventListener('click', () => setZoom(state.zoom + ZOOM_STEP));
  state.zoomOutBtn.addEventListener('click', () => setZoom(state.zoom - ZOOM_STEP));
  state.zoomReadout.addEventListener('click', () => setZoom(1));
  state.closeBtn.addEventListener('click', closeModal);

  state.downloadBtn.addEventListener('click', async () => {
    if (!state.onDownload) return;
    state.downloadBtn.disabled = true;
    try {
      await state.onDownload();
      state.downloadBtn.classList.add('is-saved');
      setTimeout(() => state.downloadBtn.classList.remove('is-saved'), 1400);
    } catch (err) {
      console.error('Download failed:', err);
    } finally {
      state.downloadBtn.disabled = false;
    }
  });

  // Backdrop click closes (unless clicking inside toolbox or panning)
  root.addEventListener('click', (e) => {
    if (e.target === root || e.target === state.stage) {
      closeModal();
    }
  });

  // Double-click viewport toggles 1x <-> 2x
  state.stage.addEventListener('dblclick', (e) => {
    e.stopPropagation();
    setZoom(state.zoom > 1 ? 1 : 2);
  });

  // Mouse wheel zoom
  root.addEventListener(
    'wheel',
    (e) => {
      if (!root.classList.contains('is-open')) return;
      e.preventDefault();
      const delta = e.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP;
      setZoom(state.zoom + delta);
    },
    { passive: false },
  );

  // Drag-to-pan when zoomed in
  state.viewport.addEventListener('pointerdown', (e) => {
    if (state.zoom <= 1) return;
    state.dragging = true;
    state.dragStartX = e.clientX - state.panX;
    state.dragStartY = e.clientY - state.panY;
    state.viewport.classList.add('is-dragging');
    state.viewport.setPointerCapture(e.pointerId);
  });

  state.viewport.addEventListener('pointermove', (e) => {
    if (!state.dragging) return;
    state.panX = e.clientX - state.dragStartX;
    state.panY = e.clientY - state.dragStartY;
    applyTransform();
  });

  const endDrag = () => {
    if (!state.dragging) return;
    state.dragging = false;
    state.viewport.classList.remove('is-dragging');
  };
  state.viewport.addEventListener('pointerup', endDrag);
  state.viewport.addEventListener('pointercancel', endDrag);

  // Keyboard shortcuts (bind once globally so ClientRouter body swaps never stack listeners)
  if (!modalKeydownBound) {
    modalKeydownBound = true;
    document.addEventListener('keydown', (e) => {
      const active = modalState;
      if (!active || !active.root.classList.contains('is-open')) return;
      if (e.key === 'Escape') active.close();
      else if (e.key === '+' || e.key === '=') active.setZoom(active.zoom + ZOOM_STEP);
      else if (e.key === '-') active.setZoom(active.zoom - ZOOM_STEP);
      else if (e.key === '0') active.setZoom(1);
    });
  }

  modalState = state;
  return state;
}

function openImageModal({ contentNode, captionText, onDownload }) {
  const modal = ensureModal();
  modal.lastFocused = document.activeElement;
  modal.viewport.innerHTML = '';
  modal.viewport.appendChild(contentNode);
  modal.caption.textContent = captionText || '';
  modal.onDownload = onDownload;
  modal.panX = 0;
  modal.panY = 0;
  modal.setZoom(1);
  document.body.style.overflow = 'hidden';

  // Trigger CSS transition on next frame
  requestAnimationFrame(() => {
    modal.root.classList.add('is-open');
    modal.closeBtn.focus();
  });
}

function bindImage(img) {
  if (img.dataset.hasModal) return;
  img.dataset.hasModal = 'true';
  img.classList.add('img-zoomable');

  img.addEventListener('click', (e) => {
    e.preventDefault();
    const src = img.currentSrc || img.src;
    const cleanSrc = src.split('?')[0].split('#')[0];
    const name = cleanSrc.substring(cleanSrc.lastIndexOf('/') + 1) || 'image.png';
    const filename = name.includes('.') ? name : `${name}.png`;

    const clone = document.createElement('img');
    clone.src = src;
    clone.alt = img.alt || '';

    openImageModal({
      contentNode: clone,
      captionText: img.alt || '',
      onDownload: () => downloadFileFromUrl(src, filename),
    });
  });
}

function bindDiagram(diagramContainer) {
  if (diagramContainer.dataset.hasModal) return;
  const svgEl = diagramContainer.querySelector('svg');
  if (!svgEl) return;

  diagramContainer.dataset.hasModal = 'true';
  diagramContainer.classList.add('img-zoomable');

  diagramContainer.addEventListener('click', (e) => {
    e.preventDefault();
    const clone = svgEl.cloneNode(true);
    openImageModal({
      contentNode: clone,
      captionText: svgEl.getAttribute('aria-label') || '',
      onDownload: () => downloadDiagram(diagramContainer),
    });
  });
}

function init() {
  const postBody = document.querySelector('.post-body');
  if (!postBody) return;

  postBody.querySelectorAll('img').forEach(bindImage);

  const coverImg = document.querySelector('.post-cover__image');
  if (coverImg) bindImage(coverImg);

  postBody.querySelectorAll('.pele').forEach(bindDiagram);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
document.addEventListener('astro:page-load', init);
