/* Kit livre d'or : outils partagés par les routes API.
   Réglages par variables d'environnement : LIVRE_PREFIXE, LIVRE_PUBLICATION, LIVRE_DELAI_MINUTES, LIVRE_MODERATEUR. */
import { Redis } from '@upstash/redis';
import crypto from 'node:crypto';

let _r;
export const redis = () => (_r ||= new Redis({
  url: process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL,
  token: process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN,
}));
/* Pour les tests et le serveur de démonstration uniquement. */
export const _setRedis = c => { _r = c; };

/* Préfixe des clés Redis : indispensable si la base est partagée avec d'autres sites. */
export const prefixe = () => {
  const p = String(process.env.LIVRE_PREFIXE || 'lo').trim().toLowerCase().replace(/:+$/, '');
  return (/^[a-z0-9_-]{1,24}$/.test(p) ? p : 'lo') + ':';
};
export const K = {
  msgs: () => prefixe() + 'gb:msgs',
  bougies: () => prefixe() + 'bougies',
  limite: (quoi, h) => prefixe() + 'rl:' + quoi + ':' + h,
};

/* « auto » : un message paraît seul après le délai, sauf s'il contient un lien ou une adresse e-mail.
   « moderation » : rien ne paraît sans validation dans la page d'administration. */
export const publication = () => (String(process.env.LIVRE_PUBLICATION || 'auto').trim() === 'moderation' ? 'moderation' : 'auto');
export const delaiMs = () => {
  const n = Number(process.env.LIVRE_DELAI_MINUTES);
  return (Number.isFinite(n) && n >= 0 && n <= 1440 ? n : 1) * 60 * 1000;
};
export const moderateur = () => String(process.env.LIVRE_MODERATEUR || 'l’équipe du site').trim().slice(0, 60);
export const AUTEUR_MS = 24 * 3600 * 1000; // l'auteur peut modifier ou supprimer son message pendant 24 heures
export const MAX_MESSAGE = 2000;

export const autoOk = m => publication() === 'auto' && m.auto === true;
export const estPublic = (m, now = Date.now()) =>
  m.status === 'approved' || (m.status === 'pending' && autoOk(m) && now - (m.modifie || m.date) >= delaiMs());

/* Les liens et les adresses e-mail retiennent un message : c'est la marque des arnaques et du spam. */
const SUSPECT = [
  /https?:\/\/|www\.|\b(wa\.me|t\.me|bit\.ly|tinyurl|wa\.link)\b|\b[a-z0-9-]+\s?(\.|\[\.\]|\(\.\)|\s(point|dot)\s)\s?(com|net|org|info|bj|fr|io|xyz|me|ly|co|app|site|online|link|shop|top|biz|tk|ml)\b|\b[a-z0-9-]+\.[a-z]{2,}\/\S/i,
  /[^\s@]+@[^\s@]+\.[a-z]{2,}/i,
];
export const suspect = (...t) => SUSPECT.some(re => re.test(t.join(' ')));

export const ip = req => String(req.headers['x-vercel-forwarded-for'] || req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'x').split(',')[0].trim();
export const sha = v => crypto.createHash('sha256').update(String(v)).digest('hex');
export const parse = v => (typeof v === 'string' ? JSON.parse(v) : v);

/* Limite fixe par fenêtre : retourne true si dépassée. */
export async function limited(key, max, windowSec) {
  const r = redis();
  const n = await r.incr(key);
  if (n === 1) await r.expire(key, windowSec);
  return n > max;
}

export const body = req => {
  let b;
  try { b = req.body; } catch { return {}; } /* JSON mal formé : Vercel lève une erreur à la lecture */
  if (b && typeof b === 'object') return b;
  try { return JSON.parse(b || '{}'); } catch { return {}; }
};

export function checkAdmin(req) {
  const pw = process.env.ADMIN_PASSWORD || '';
  const got = String(req.headers['x-admin-password'] || '');
  if (!pw || !got) return false;
  const a = crypto.createHash('sha256').update(got).digest();
  const b = crypto.createHash('sha256').update(pw).digest();
  return crypto.timingSafeEqual(a, b);
}
