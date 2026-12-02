// Random public-domain painting from a chosen museum (see providers/), without repeats.
(() => {
  const PROVIDERS = window.Providers;
  const DEFAULT_PROVIDER = 'met';
  const PROVIDER_COOKIE = 'art_provider';
  const MAX_ATTEMPTS = 6; // positions to try before giving up (some objects have no public image)

  // Cached copy of AIC artwork 90048, shown when a museum's API or images can't be reached.
  const FALLBACK = {
    title: 'Distant View of Niagara Falls',
    meta: ['Thomas Cole (American, born England, 1801–1848)', '1830'],
    image: 'fallback.jpg',
    alt: 'Painting of a vast autumn scene with two very small figures in Indigenous clothing standing on a cliff overlooking a massive waterfall in the distance.',
    pageUrl: 'https://www.artic.edu/artworks/90048',
  };

  const $ = (id) => document.getElementById(id);
  const bg = $('bg');
  const nextBtn = $('next');
  const cycles = {};
  let provider = PROVIDERS[ArtCycle.getCookie(PROVIDER_COOKIE)] || PROVIDERS[DEFAULT_PROVIDER];
  let controller = null;
  let hasArt = false;

  function cycleFor(p) {
    if (!cycles[p.id]) cycles[p.id] = ArtCycle.create(p.id);
    return cycles[p.id];
  }

  function preload(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve();
      img.onerror = () => reject(Object.assign(new Error(`Failed to load ${src}`), { skip: true }));
      img.src = src;
    });
  }

  function showImage(art) {
    const img = document.createElement('img');
    img.src = art.image;
    img.alt = art.alt || art.title;
    if (art.placeholder) img.style.backgroundImage = `url("${art.placeholder}")`;
    bg.appendChild(img);
    requestAnimationFrame(() => requestAnimationFrame(() => img.classList.add('on')));
    // Keep only the previous image underneath for the crossfade.
    while (bg.children.length > 2) bg.firstElementChild.remove();
  }

  function showCaption(art) {
    $('status').hidden = true;
    $('body').hidden = false;
    $('title').textContent = art.title;
    $('meta').textContent = art.meta.filter(Boolean).join(' · ');
    $('link').href = art.pageUrl;
  }

  // Next unseen painting from provider p. Positions that fail to load are counted as seen.
  async function loadNext(p, signal) {
    const cycle = cycleFor(p);
    if (!cycle.synced()) cycle.sync(cycle.savedTotal() || (await p.count(signal)));
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      let art;
      try {
        art = await p.fetchAt(cycle.peek(), cycle.total, signal);
        if (art.total !== cycle.total) { // collection changed: restart the cycle
          cycle.sync(art.total);
          continue;
        }
        await preload(art.preload);
      } catch (e) {
        if (!e.skip) throw e; // network / API failure: stop and fall back
        cycle.advance();
        continue;
      }
      cycle.advance();
      return art;
    }
    throw new Error('Could not load an artwork');
  }

  async function next() {
    if (controller) controller.abort();
    const ctrl = new AbortController();
    controller = ctrl;
    nextBtn.disabled = true;
    try {
      const art = await loadNext(provider, ctrl.signal);
      if (ctrl.signal.aborted) return;
      showImage(art);
      showCaption(art);
      hasArt = true;
    } catch (err) {
      if (ctrl.signal.aborted) return;
      console.warn(`${provider.fullName} unavailable, using cached fallback:`, err);
      if (!hasArt) {
        showImage(FALLBACK);
        showCaption(FALLBACK);
        hasArt = true;
      }
    } finally {
      if (controller === ctrl) nextBtn.disabled = false;
    }
  }

  function renderSwitcher() {
    const nav = $('switcher');
    nav.replaceChildren();
    for (const p of Object.values(PROVIDERS)) {
      const b = document.createElement('button');
      b.textContent = p.label;
      b.title = p.fullName;
      b.setAttribute('aria-pressed', String(p === provider));
      b.addEventListener('click', () => {
        if (p === provider) return;
        provider = p;
        ArtCycle.setCookie(PROVIDER_COOKIE, p.id);
        renderSwitcher();
        next();
      });
      nav.appendChild(b);
    }
  }

  nextBtn.addEventListener('click', next);
  renderSwitcher();
  next();
})();
