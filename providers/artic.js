// Art Institute of Chicago: public-domain paintings. API docs: https://api.artic.edu/docs/
(window.Providers = window.Providers || {}).artic = (() => {
  const SEARCH_URL = 'https://api.artic.edu/api/v1/artworks/search';
  const IIIF_BASE = 'https://www.artic.edu/iiif/2';
  const WIDTH = 1686; // largest width AIC serves for public-domain works
  const WINDOW = 1000; // the API refuses offsets past this many results
  const FIELDS = ['id', 'title', 'artist_display', 'date_display', 'image_id', 'thumbnail'];

  const QUERY = { bool: { filter: [
    { term: { is_public_domain: true } },
    { exists: { field: 'image_id' } },
    { term: { 'artwork_type_title.keyword': 'Painting' } },
    { range: { 'thumbnail.width': { gte: 2000 } } },
  ] } };

  // GET with ?params= keeps this a simple CORS request (the API rejects preflights).
  async function search(params, signal) {
    const url = `${SEARCH_URL}?params=${encodeURIComponent(JSON.stringify({ query: QUERY, ...params }))}`;
    const res = await fetch(url, { signal });
    if (!res.ok) throw new Error(`AIC API responded ${res.status}`);
    return res.json();
  }

  async function count(signal) {
    const d = await search({ fields: ['id'], limit: 1, page: 1 }, signal);
    return d.pagination.total;
  }

  // Painting at a fixed position in id order. Positions past the 1,000-result
  // window are reached by counting from the other end (id descending).
  async function fetchAt(pos, total, signal) {
    const fromEnd = pos >= WINDOW;
    const d = await search({
      sort: [{ id: fromEnd ? 'desc' : 'asc' }],
      fields: FIELDS,
      limit: 1,
      page: 1 + (fromEnd ? total - 1 - pos : pos),
    }, signal);
    const art = d.data && d.data[0];
    if (!art) throw new Error(`No artwork at position ${pos}`);
    const iiif = (d.config && d.config.iiif_url) || IIIF_BASE;
    const image = `${iiif}/${art.image_id}/full/${WIDTH},/0/default.jpg`;
    return {
      total: d.pagination.total,
      title: art.title,
      meta: [art.artist_display, art.date_display],
      image,
      preload: image,
      placeholder: art.thumbnail && art.thumbnail.lqip,
      alt: (art.thumbnail && art.thumbnail.alt_text) || art.title,
      pageUrl: `https://www.artic.edu/artworks/${art.id}`,
    };
  }

  return { id: 'artic', label: 'Chicago', fullName: 'Art Institute of Chicago', count, fetchAt };
})();
