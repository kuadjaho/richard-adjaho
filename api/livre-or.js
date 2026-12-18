/* Livre d'or public : lire les messages publiés, en écrire, modifier ou supprimer le sien (24 heures). */
import crypto from 'node:crypto';
import { redis, K, ip, sha, parse, limited, body, estPublic, suspect, publication, delaiMs, moderateur, AUTEUR_MS, MAX_MESSAGE } from '../lib/livre-or.js';

/* Caractères invisibles ou d'inversion de sens d'écriture : retirés pour éviter les textes trompeurs. */
const INVIS = /[​‎‏‪-‮⁦-⁩﻿]/g;
const clean = (v, n) => String(v ?? '').replace(INVIS, '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);

/* Prénoms : majuscule initiale si tout est saisi en minuscules ou en capitales. Nom : en capitales. */
function champs(b) {
  let prenoms = clean(b.prenoms, 60);
  if (prenoms === prenoms.toLocaleLowerCase('fr-FR') || prenoms === prenoms.toLocaleUpperCase('fr-FR'))
    prenoms = prenoms.toLocaleLowerCase('fr-FR').replace(/(^|[\s'’-])(\p{L})/gu, (m, a, c) => a + c.toLocaleUpperCase('fr-FR'));
  const famille = clean(b.nom, 60).toLocaleUpperCase('fr-FR');
  const nom = (prenoms + ' ' + famille).trim(), lien = clean(b.lien, 80);
  const message = String(b.message ?? '').replace(INVIS, '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim().slice(0, MAX_MESSAGE);
  return { prenoms, famille, nom, lien, message };
}
const retenue = c => (publication() === 'moderation' ? 'moderation' : suspect(c.nom, c.lien, c.message) ? 'lien' : null);

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const r = redis(), KEY = K.msgs();
    if (req.method === 'GET') {
      const now = Date.now();
      const messages = Object.values((await r.hgetall(KEY)) || {}).map(parse).filter(m => estPublic(m, now)).sort((a, b) => b.date - a.date)
        .map(({ nom, lien, message, date }) => ({ nom, lien, message, date }));
      res.setHeader('Cache-Control', 'public, s-maxage=15, stale-while-revalidate=30');
      return res.status(200).json({ messages, publication: publication(), delaiMinutes: delaiMs() / 60000, moderateur: moderateur() });
    }
    if (req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); return res.status(405).end(); }

    const b = body(req);
    if (b.site) return res.status(200).json({ ok: true }); // champ piège rempli par un robot : on fait semblant
    const h = sha(ip(req)).slice(0, 24);
    const retire = `Ce message a été retiré par ${moderateur()}.`;

    if (b.action === 'modifier' || b.action === 'supprimer') {
      if (await limited(K.limite('ed', h), 60, 3600)) return res.status(429).json({ error: 'Trop de modifications. Réessayez plus tard.' });
      const raw = await r.hget(KEY, String(b.id || ''));
      if (!raw) return res.status(404).json({ error: 'Ce message n’existe plus.', fin: true });
      const m = parse(raw);
      const ok = m.cle && typeof b.cle === 'string' && crypto.timingSafeEqual(Buffer.from(sha(b.cle)), Buffer.from(m.cle));
      if (!ok) return res.status(403).json({ error: b.action === 'supprimer' ? 'Ce message ne peut pas être supprimé depuis cet appareil.' : 'Ce message ne peut pas être modifié depuis cet appareil.', fin: true });
      if (m.status === 'rejected') return res.status(403).json({ error: retire, fin: true });
      if (Date.now() - m.date > AUTEUR_MS) return res.status(403).json({ error: 'Le délai de 24 heures pour modifier ce message est passé.', fin: true });
      if (b.action === 'supprimer') { await r.hdel(KEY, m.id); return res.status(200).json({ ok: true }); }
      const c = champs(b);
      if (!c.prenoms || !c.famille || !c.message) return res.status(400).json({ error: 'Indiquez vos prénoms, votre nom et votre message.' });
      const raison = retenue(c);
      const actuel = parse(await r.hget(KEY, m.id) || 'null');
      if (!actuel || actuel.status === 'rejected') return res.status(403).json({ error: retire, fin: true });
      Object.assign(m, actuel, c, { modifie: Date.now(), auto: !suspect(c.nom, c.lien, c.message), status: 'pending' });
      await r.hset(KEY, { [m.id]: JSON.stringify(m) });
      return res.status(200).json({ ok: true, relecture: !!raison, raison });
    }

    const c = champs(b);
    if (!c.prenoms || !c.famille || !c.message) return res.status(400).json({ error: 'Indiquez vos prénoms, votre nom et votre message.' });
    if (await limited(K.limite('gb', h), 30, 3600)) return res.status(429).json({ error: 'Trop de dépôts. Réessayez plus tard.' });
    const raison = retenue(c);
    const id = Date.now().toString(36) + crypto.randomBytes(4).toString('hex');
    const cle = crypto.randomBytes(18).toString('base64url');
    await r.hset(KEY, { [id]: JSON.stringify({ id, ...c, date: Date.now(), status: 'pending', auto: !suspect(c.nom, c.lien, c.message), cle: sha(cle) }) });
    return res.status(200).json({ ok: true, relecture: !!raison, raison, id, cle });
  } catch (e) {
    return res.status(500).json({ error: 'Erreur serveur.' });
  }
}
