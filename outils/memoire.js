/* Base Redis en mémoire, pour la démonstration et les tests (aucune donnée n'est gardée). */
export function redisMemoire() {
  const kv = new Map(), h = new Map(), s = new Map();
  return {
    async hgetall(k) { const m = h.get(k); return m && m.size ? Object.fromEntries(m) : null; },
    async hget(k, f) { return h.get(k)?.get(f) ?? null; },
    async hset(k, o) { if (!h.has(k)) h.set(k, new Map()); for (const [f, v] of Object.entries(o)) h.get(k).set(f, v); return 1; },
    async hdel(k, f) { return h.get(k)?.delete(f) ? 1 : 0; },
    async incr(k) { const n = (Number(kv.get(k)) || 0) + 1; kv.set(k, n); return n; },
    async expire() { return 1; },
    async get(k) { return kv.get(k) ?? null; },
    async sadd(k, v) { if (!s.has(k)) s.set(k, new Set()); s.get(k).add(v); return 1; },
    async scard(k) { return s.get(k)?.size || 0; },
  };
}
