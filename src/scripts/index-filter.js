const PAGE_SIZE = 12;
let filterController = null;

function bindIndexFilter() {
  filterController?.abort();
  filterController = new AbortController();
  const { signal } = filterController;

  // Combined index filtering: category chips + Pagefind search both narrow the
  // visible cards in place. No dropdown, no navigation.
  const input = document.querySelector('[data-search-input]');
  const clearBtn = document.querySelector('[data-search-clear]');
  const chips = [...document.querySelectorAll('[data-chip]')];
  const moreBtn = document.querySelector('[data-index-more]');
  const status = document.querySelector('[data-filter-status]');
  const base = document.documentElement.dataset.base ?? '/';

  const norm = (u) => {
    if (!u) return u;
    try {
      let p = new URL(u, location.origin).pathname;
      if (p.startsWith(base)) p = p.slice(base.length - 1);
      return p.replace(/^(\/blogs\/.+?)\/v\d+\/$/, '$1/');
    } catch {
      return u;
    }
  };

  const cardMeta = [...document.querySelectorAll('.card[data-category]')].map((el) => ({
    el,
    category: el.dataset.category ?? '',
    tags: (el.dataset.tags ?? '').split('|').filter(Boolean),
    normHref: norm(el.querySelector('.card__title')?.getAttribute('href')),
  }));

  let category = '';
  const tag = new URLSearchParams(location.search).get('tag') ?? '';
  let matchingUrls = null;
  let pagefind = null;
  let limit = PAGE_SIZE;

  function apply() {
    let matchedCount = 0;
    for (const card of cardMeta) {
      const catOk = !category || card.category === category;
      const tagOk = !tag || card.tags.includes(tag);
      const queryOk = !matchingUrls || (card.normHref && matchingUrls.has(card.normHref));
      const matched = catOk && tagOk && queryOk;
      if (matched) matchedCount++;
      card.el.style.display = matched && matchedCount <= limit ? '' : 'none';
    }
    if (moreBtn) {
      const remaining = matchedCount - limit;
      moreBtn.hidden = remaining <= 0;
      if (remaining > 0) {
        moreBtn.textContent = `Show more posts (${remaining} remaining)`;
      }
    }
    if (status) {
      status.textContent = matchingUrls
        ? `${matchedCount} post${matchedCount === 1 ? '' : 's'} match`
        : '';
    }
  }

  async function loadIndex() {
    if (pagefind) return pagefind;
    pagefind = await import(/* @vite-ignore */ `${base}pagefind/pagefind.js`);
    await pagefind.options({
      baseUrl: base,
      excerptLength: 10,
      ranking: { pageLength: 0.6, termFrequency: 0.9 },
    });
    return pagefind;
  }

  let debounceId;
  async function runSearch(term) {
    limit = PAGE_SIZE;
    if (!term.trim()) {
      matchingUrls = null;
      apply();
      return;
    }
    const pf = await loadIndex();
    let search;
    try {
      search = await pf.search(term);
    } catch (err) {
      console.warn('pagefind search failed:', err);
      return;
    }
    const results = search ? search.results.slice(0, 100) : [];
    const datas = await Promise.all(results.map((r) => r.data()));
    matchingUrls = new Set(datas.map((d) => norm(d.url)));
    apply();
  }

  function syncClearButton() {
    if (clearBtn) clearBtn.hidden = !input.value;
  }

  moreBtn?.addEventListener('click', () => {
    limit += PAGE_SIZE;
    apply();
  });

  input?.addEventListener('input', () => {
    syncClearButton();
    clearTimeout(debounceId);
    const term = input.value;
    debounceId = setTimeout(() => runSearch(term), 150);
  });

  clearBtn?.addEventListener('click', () => {
    input.value = '';
    syncClearButton();
    runSearch('');
    input.focus();
  });

  input?.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      input.value = '';
      syncClearButton();
      runSearch('');
      input.blur();
    }
  });

  for (const chip of chips) {
    chip.addEventListener('click', () => {
      for (const c of chips) {
        c.classList.remove('chip--active');
        c.removeAttribute('aria-current');
      }
      chip.classList.add('chip--active');
      chip.setAttribute('aria-current', 'true');
      category = chip.dataset.chip ?? '';
      limit = PAGE_SIZE;
      apply();
    });
  }

  document.addEventListener(
    'keydown',
    (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        input?.focus();
        input?.select();
      }
    },
    { signal },
  );

  apply();
}
if (!window.__bindIndexFilter_bound) {
  window.__bindIndexFilter_bound = true;
  document.addEventListener('astro:page-load', bindIndexFilter);
}
