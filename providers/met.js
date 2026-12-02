// The Metropolitan Museum of Art: European Paintings department.
// API docs: https://metmuseum.github.io/  (v1/search was retired 2026-10-01; v1.1/search is paginated)
(window.Providers = window.Providers || {}).met = (() => {
  const BASE = 'https://collectionapi.metmuseum.org/public/collection';
  const FILTER = 'q=*&hasImages=true&departmentId=11'; // 11 = European Paintings
  const WINDOW = 10000; // the API returns nothing past this offset

  async function getJSON(url, signal) {
    const res = await fetch(url, { signal });
    // The search index still lists some objects that /objects says are "Not a valid object" (404).
    // Those are skipped like paintings without an image; other errors mean the API is unreachable.
    if (!res.ok) throw Object.assign(new Error(`Met API responded ${res.status}`), { skip: res.status === 404 });
    return res.json();
  }

  async function search(offset, signal) {
    return getJSON(`${BASE}/v1.1/search?${FILTER}&limit=1&offset=${offset}`, signal);
  }

  async function count(signal) {
    const d = await search(0, signal);
    return Math.min(d.total, WINDOW);
  }

  // Painting at a fixed position in the search results (stable, ordered by object id).
  async function fetchAt(pos, total, signal) {
    const d = await search(pos, signal);
    const id = d.objectIDs && d.objectIDs[0];
    if (!id) throw new Error(`No object at position ${pos}`);
    const o = await getJSON(`${BASE}/v1/objects/${id}`, signal);
    // Objects without a public image (rights-restricted) are skipped by the caller.
    if (!o.primaryImage || !o.isPublicDomain) throw Object.assign(new Error(`Object ${id} has no public image`), { skip: true });
    const artist = [o.artistDisplayName, o.artistDisplayBio && `(${o.artistDisplayBio})`].filter(Boolean).join(' ');
    return {
      total: Math.min(d.total, WINDOW),
      title: o.title,
      meta: [artist, o.objectDate],
      // The original can be several MB, so the small web image shows underneath until it arrives.
      image: o.primaryImage,
      preload: o.primaryImageSmall || o.primaryImage,
      placeholder: o.primaryImageSmall,
      alt: o.title,
      pageUrl: o.objectURL || `https://www.metmuseum.org/art/collection/search/${id}`,
    };
  }

  return { id: 'met', label: 'The Met', fullName: 'The Metropolitan Museum of Art', count, fetchAt };
})();
