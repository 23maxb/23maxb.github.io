// Random public-domain painting from the Art Institute of Chicago API.
// API docs: https://api.artic.edu/docs/
(() => {
  const SEARCH_URL = 'https://api.artic.edu/api/v1/artworks/search';
  const IIIF_BASE = 'https://www.artic.edu/iiif/2';
  const WIDTH = 1686; // largest width AIC serves for public-domain works
  const PAGE_SIZE = 12;
  const MAX_PAGE = 110; // ~1,350 matching paintings

  const FIELDS = [
    'id', 'title', 'artist_display', 'date_display', 'medium_display',
    'dimensions', 'place_of_origin', 'style_title', 'image_id', 'thumbnail',
  ];

  // Used when the API or image server can't be reached.
  const FALLBACK = {
    id: 121377,
    title: 'Boats at Rest',
    artist_display: 'Arthur Wesley Dow (American, 1857–1922)',
    date_display: 'c. 1895',
    medium_display: 'Oil on canvas',
    dimensions: '66 × 91.4 cm (26 × 36 in.)',
    place_of_origin: 'Ipswich',
    style_title: 'Impressionism',
    image: 'fallback.jpg',
  };

  const $ = (id) => document.getElementById(id);
  const bg = $('bg');
  const nextBtn = $('next');
  const moreBtn = $('more');
  let controller = null;
  let hasArt = false;

  function params(page) {
    return {
      query: { bool: { filter: [
        { term: { is_public_domain: true } },
        { exists: { field: 'image_id' } },
        { term: { 'artwork_type_title.keyword': 'Painting' } },
        { range: { 'thumbnail.width': { gte: 2000 } } },
      ] } },
      fields: FIELDS,
      limit: PAGE_SIZE,
      page,
    };
  }

  // GET with ?params= keeps this a simple CORS request (the API rejects preflights).
  async function search(page, signal) {
    const url = `${SEARCH_URL}?params=${encodeURIComponent(JSON.stringify(params(page)))}`;
    const res = await fetch(url, { signal });
    if (!res.ok) throw new Error(`AIC API responded ${res.status}`);
    return res.json();
  }

  // Prefer a painting whose shape matches the window, so cropping is gentle.
  function pickBestFit(items) {
    const landscape = window.innerWidth >= window.innerHeight;
    const fits = (a) => {
      const { width, height } = a.thumbnail || {};
      if (!width || !height) return false;
      const r = width / height;
      return landscape ? r >= 1.15 : r <= 0.95;
    };
    return items.find(fits) || items[0];
  }

  async function fetchRandom(signal) {
    const page = 1 + Math.floor(Math.random() * MAX_PAGE);
    let { data, config } = await search(page, signal);
    if (!data || !data.length) ({ data, config } = await search(1, signal));
    if (!data || !data.length) throw new Error('No artworks returned');
    data = [...data].sort(() => Math.random() - 0.5);
    const art = pickBestFit(data);
    const iiif = (config && config.iiif_url) || IIIF_BASE;
    return {
      ...art,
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

    const rows = [
      ['Medium', art.medium_display],
      ['Style', art.style_title],
      ['Origin', art.place_of_origin],
      ['Size', art.dimensions && art.dimensions.split(';')[0]],
    ].filter(([, v]) => v);
    const dl = $('details');
    dl.replaceChildren();
    for (const [k, v] of rows) {
      const dt = document.createElement('dt');
      const dd = document.createElement('dd');
      dt.textContent = k;
      dd.textContent = v;
      dl.append(dt, dd);
    }

    const link = $('link');
    link.href = art.pageUrl || `https://www.artic.edu/artworks/${art.id}`;
  }

  async function next() {
    if (controller) controller.abort();
    const ctrl = new AbortController();
    controller = ctrl;
    nextBtn.disabled = true;
    try {
      const art = await fetchRandom(ctrl.signal);
      await preload(art.image);
      if (ctrl.signal.aborted) return;
      showImage(art);
      showCaption(art);
      hasArt = true;
    } catch (err) {
      if (ctrl.signal.aborted) return;
      console.warn('Artwork unavailable, using fallback:', err);
      if (!hasArt) {
        showImage(FALLBACK);
        showCaption(FALLBACK);
        hasArt = true;
      }
    } finally {
      if (controller === ctrl) nextBtn.disabled = false;
    }
  }

  moreBtn.addEventListener('click', () => {
    const dl = $('details');
    dl.hidden = !dl.hidden;
    moreBtn.setAttribute('aria-expanded', String(!dl.hidden));
    moreBtn.textContent = dl.hidden ? 'Details' : 'Less';
  });
  nextBtn.addEventListener('click', next);

  next();
})();
