/* Administration du livre d'or, protégée par ADMIN_PASSWORD (en-tête x-admin-password). */
import { redis, K, ip, sha, parse, limited, body, checkAdmin, estPublic, autoOk, delaiMs, publication } from '../lib/livre-or.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    /* Après 10 essais manqués en 15 minutes, tout est refusé, même le bon mot de passe. */
    const r = redis(), KEY = K.msgs();
    const cleEssais = K.limite('admin', sha(ip(req)).slice(0, 24));
    if ((Number(await r.get(cleEssais)) || 0) >= 10) return res.status(429).json({ error: 'Trop de tentatives. Réessayez dans 15 minutes.' });
    if (!checkAdmin(req)) {
      await limited(cleEssais, 10, 900);
      return res.status(401).json({ error: 'Mot de passe incorrect.' });
    }
    if (req.method === 'GET') {
      const now = Date.now();
      const messages = Object.values((await r.hgetall(KEY)) || {}).map(parse).sort((a, b) => b.date - a.date)
        .map(({ cle, ...m }) => ({ ...m, visible: estPublic(m, now), publieA: m.status === 'pending' && autoOk(m) ? (m.modifie || m.date) + delaiMs() : null }));
      return res.status(200).json({ messages, publication: publication() });
    }
    if (req.method === 'POST') {
      const { id, action, v } = body(req);
      const raw = await r.hget(KEY, String(id));
      if (!raw) return res.status(404).json({ error: 'Message introuvable.' });
      if (action === 'delete') await r.hdel(KEY, String(id));
      else if (action === 'approve' || action === 'reject') {
        const m = parse(raw);
        if (action === 'approve' && v != null && Number(v) !== (m.modifie || m.date)) return res.status(409).json({ error: 'Ce message vient d’être modifié par son auteur. Relisez la nouvelle version avant de la publier.' });
        m.status = action === 'approve' ? 'approved' : 'rejected';
        await r.hset(KEY, { [m.id]: JSON.stringify(m) });
      } else return res.status(400).json({ error: 'Action inconnue.' });
      return res.status(200).json({ ok: true });
    }
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).end();
  } catch (e) {
    return res.status(500).json({ error: 'Erreur serveur.' });
  }
}
