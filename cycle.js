// No-repeat cycle: every painting is shown once (in a shuffled order) before any repeats.
// The cookie holds only "seed.total.cursor"; the order is rebuilt from the seed on each load.
window.ArtCycle = (() => {
  const COOKIE = 'art_cycle';
  const MAX_AGE = 60 * 60 * 24 * 365; // one year

  function read() {
    const m = document.cookie.match(new RegExp(`(?:^|; )${COOKIE}=([^;]*)`));
    if (!m) return null;
    const [seed, total, cursor] = decodeURIComponent(m[1]).split('.').map(Number);
    if (![seed, total, cursor].every(Number.isInteger) || total <= 0) return null;
    return { seed, total, cursor };
  }

  function write(state) {
    const v = `${state.seed}.${state.total}.${state.cursor}`;
    document.cookie = `${COOKIE}=${v}; Max-Age=${MAX_AGE}; Path=/; SameSite=Lax`;
  }

  function fresh(total) {
    return { seed: Math.floor(Math.random() * 2 ** 31), total, cursor: 0 };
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

  let state = null;
  let perm = null;

  // Make sure the cycle matches the current number of paintings; restart if it changed.
  function sync(total) {
    state = read();
    if (!state || state.total !== total || state.cursor >= total) state = fresh(total);
    perm = order(state.seed, state.total);
    write(state);
  }

  // Position (0-based, in id order) of the next painting to show.
  function peek() {
    return perm[state.cursor];
  }

  // Mark the current position as seen; start a new shuffled cycle once all are seen.
  function advance() {
    state.cursor += 1;
    if (state.cursor >= state.total) {
      state = fresh(state.total);
      perm = order(state.seed, state.total);
    }
    write(state);
  }

  return { read, sync, peek, advance };
})();
