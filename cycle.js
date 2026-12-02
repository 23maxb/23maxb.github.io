// No-repeat cycle: every painting is shown once (in a shuffled order) before any repeats.
// Each provider gets its own cookie holding only "seed.total.cursor"; the order is
// rebuilt from the seed on each load.
window.ArtCycle = (() => {
  const MAX_AGE = 60 * 60 * 24 * 365; // one year

  function getCookie(name) {
    const m = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
    return m ? decodeURIComponent(m[1]) : null;
  }

  function setCookie(name, value) {
    document.cookie = `${name}=${encodeURIComponent(value)}; Max-Age=${MAX_AGE}; Path=/; SameSite=Lax`;
  }

  // Small seeded PRNG (mulberry32), so the same seed always gives the same order.
  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function order(seed, total) {
    const rand = rng(seed);
    const a = Array.from({ length: total }, (_, i) => i);
    for (let i = total - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function create(key) {
    const name = `art_cycle_${key}`;
    let state = null;
    let perm = null;

    function read() {
      const v = getCookie(name);
      if (!v) return null;
      const [seed, total, cursor] = v.split('.').map(Number);
      if (![seed, total, cursor].every(Number.isInteger) || total <= 0) return null;
      return { seed, total, cursor };
    }

    function save() {
      setCookie(name, `${state.seed}.${state.total}.${state.cursor}`);
    }

    function restart(total) {
      state = { seed: Math.floor(Math.random() * 2 ** 31), total, cursor: 0 };
      perm = order(state.seed, total);
    }

    // Total remembered from a previous visit, so the first painting needs no count request.
    function savedTotal() {
      const s = read();
      return s ? s.total : null;
    }

    // Match the cycle to the current number of paintings; restart if it changed.
    function sync(total) {
      state = read();
      if (!state || state.total !== total || state.cursor >= total) restart(total);
      else perm = order(state.seed, state.total);
      save();
    }

    // Position (0-based) of the next painting to show.
    function peek() {
      return perm[state.cursor];
    }

    // Mark the current position as seen; start a new shuffled cycle once all are seen.
    function advance() {
      state.cursor += 1;
      if (state.cursor >= state.total) restart(state.total);
      save();
    }

    return {
      savedTotal, sync, peek, advance,
      synced: () => state !== null,
      get total() { return state && state.total; },
    };
  }

  return { create, getCookie, setCookie };
})();
