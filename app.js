// Random public-domain painting from the Art Institute of Chicago API.
// API docs: https://api.artic.edu/docs/
(() => {
  const SEARCH_URL = 'https://api.artic.edu/api/v1/artworks/search';
  const IIIF_BASE = 'https://www.artic.edu/iiif/2';
  const WIDTH = 1686; // largest width AIC serves for public-domain works
  const WINDOW = 1000; // the API refuses offsets past this many results
  const FIELDS = ['id', 'title', 'artist_display', 'date_display', 'image_id', 'thumbnail'];

  // Cached copy of artwork 90048, shown when the API or image server can't be reached.
  const FALLBACK = {
    id: 90048,
    title: 'Distant View of Niagara Falls',
    artist_display: 'Thomas Cole (American, born England, 1801–1848)',
    date_display: '1830',
    image: 'fallback.jpg',
    alt: 'Painting of a vast autumn scene with two very small figures in Indigenous clothing standing on a cliff overlooking a massive waterfall in the distance.',
    pageUrl: 'https://www.artic.edu/artworks/90048',
  };

  const QUERY = { bool: { filter: [
    { term: { is_public_domain: true } },
    { exists: { field: 'image_id' } },
    { term: { 'artwork_type_title.keyword': 'Painting' } },
    { range: { 'thumbnail.width': { gte: 2000 } } },
  ] } };

  const $ = (id) => document.getElementById(id);
  const bg = $('bg');
  const nextBtn = $('next');
  let controller = null;
  let hasArt = false;
  let total = null;

  // GET with ?params= keeps this a simple CORS request (the API rejects preflights).
  async function search(params, signal) {
    const url = `${SEARCH_URL}?params=${encodeURIComponent(JSON.stringify({ query: QUERY, ...params }))}`;
    const res = await fetch(url, { signal });
    if (!res.ok) throw new Error(`AIC API responded ${res.status}`);
    return res.json();
  }

  async function fetchTotal(signal) {
    const d = await search({ fields: ['id'], limit: 1, page: 1 }, signal);
    return d.pagination.total;
  }

  // Fetch the painting at a fixed position in id order. Positions past the API's
  // 1,000-result window are reached by counting from the other end (id descending).
  async function fetchAt(pos, signal) {
    const fromEnd = pos >= WINDOW;
    const page = 1 + (fromEnd ? total - 1 - pos : pos);
    const d = await search({
      sort: [{ id: fromEnd ? 'desc' : 'asc' }],
      fields: FIELDS,
      limit: 1,
      page,
    }, signal);
    const art = d.data && d.data[0];
    if (!art) throw new Error(`No artwork at position ${pos}`);
    const iiif = (d.config && d.config.iiif_url) || IIIF_BASE;
    return {
      ...art,
      total: d.pagination.total,
      image: `${iiif}/${art.image_id}/full/${WIDTH},/0/default.jpg`,
      placeholder: art.thumbnail && art.thumbnail.lqip,
      alt: (art.thumbnail && art.thumbnail.alt_text) || art.title,
      pageUrl: `https://www.artic.edu/artworks/${art.id}`,
    };
  }

  function preload(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve();
      img.onerror = () => reject(new Error(`Failed to load ${src}`));
      img.src = src;
    });
  }

  function showImage(art) {
    const img = document.createElement('img');
    img.src = art.image;
    img.alt = art.alt || art.title;
    if (art.placeholder) img.style.backgroundImage = `url(${art.placeholder})`;
    bg.appendChild(img);
    requestAnimationFrame(() => requestAnimationFrame(() => img.classList.add('on')));
    // Keep only the previous image underneath for the crossfade.
    while (bg.children.length > 2) bg.firstElementChild.remove();
  }

  function showCaption(art) {
    $('status').hidden = true;
    $('body').hidden = false;
    $('title').textContent = art.title;
    $('meta').textContent = [art.artist_display, art.date_display].filter(Boolean).join(' · ');
    $('link').href = art.pageUrl;
  }

  // Load the next unseen painting. A painting whose image fails is skipped (counted as seen).
  async function loadNext(signal) {
    if (total === null) {
      total = await fetchTotal(signal); // on failure total stays null, so the next click retries
      ArtCycle.sync(total);
    }
    for (let attempt = 0; attempt < 3; attempt++) {
      const art = await fetchAt(ArtCycle.peek(), signal);
      if (art.total !== total) { // collection changed: restart the cycle
        total = art.total;
        ArtCycle.sync(total);
        continue;
      }
      try {
        await preload(art.image);
      } catch (e) {
        ArtCycle.advance();
        continue;
      }
      ArtCycle.advance();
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
      const art = await loadNext(ctrl.signal);
      if (ctrl.signal.aborted) return;
      showImage(art);
      showCaption(art);
      hasArt = true;
    } catch (err) {
      if (ctrl.signal.aborted) return;
      console.warn('Artwork unavailable, using cached fallback:', err);
      if (!hasArt) {
        showImage(FALLBACK);
        showCaption(FALLBACK);
        hasArt = true;
      }
    } finally {
      if (controller === ctrl) nextBtn.disabled = false;
    }
  }

  nextBtn.addEventListener('click', next);
  next();
})();
