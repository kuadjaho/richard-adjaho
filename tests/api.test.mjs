/* Tests des routes API, sans réseau ni base : node --test tests/ */
import test from 'node:test';
import assert from 'node:assert/strict';
import { _setRedis } from '../lib/livre-or.js';
import { redisMemoire } from '../outils/memoire.js';
import livre from '../api/livre-or.js';
import admin from '../api/livre-or-admin.js';

const appel = async (h, { method = 'GET', body, headers = {}, ip = '1.2.3.4' } = {}) => {
  const req = { method, body: body ? JSON.stringify(body) : undefined, headers: { 'x-real-ip': ip, ...headers }, query: {} };
  let code = 200, json;
  const res = { setHeader() {}, status(c) { code = c; return res; }, json(o) { json = o; return res; }, end() { return res; } };
  await h(req, res);
  return { code, json };
};
const neuf = (env = {}) => {
  _setRedis(redisMemoire());
  for (const k of ['LIVRE_PUBLICATION', 'LIVRE_DELAI_MINUTES', 'LIVRE_PREFIXE', 'LIVRE_MODERATEUR']) delete process.env[k];
  Object.assign(process.env, { ADMIN_PASSWORD: 'secret-de-test', ...env });
};
const msg = { prenoms: 'marie-claire', nom: 'dupont', message: 'Un beau souvenir.' };

test('publication automatique après le délai', async () => {
  neuf({ LIVRE_DELAI_MINUTES: '0' });
  const p = await appel(livre, { method: 'POST', body: msg });
  assert.equal(p.code, 200); assert.equal(p.json.relecture, false); assert.ok(p.json.id && p.json.cle);
  const g = await appel(livre);
  assert.equal(g.json.messages.length, 1);
  assert.equal(g.json.messages[0].nom, 'Marie-Claire DUPONT');
  assert.equal(g.json.messages[0].cle, undefined, 'la clé de l’auteur ne doit jamais sortir');
});

test('délai : le message attend avant de paraître', async () => {
  neuf({ LIVRE_DELAI_MINUTES: '5' });
  await appel(livre, { method: 'POST', body: msg });
  assert.equal((await appel(livre)).json.messages.length, 0);
});

test('un lien ou une adresse e-mail retient le message', async () => {
  neuf({ LIVRE_DELAI_MINUTES: '0' });
  const p = await appel(livre, { method: 'POST', body: { ...msg, message: 'Écrivez-moi : a@b.com' } });
  assert.equal(p.json.relecture, true); assert.equal(p.json.raison, 'lien');
  assert.equal((await appel(livre)).json.messages.length, 0);
  const p2 = await appel(livre, { method: 'POST', body: { ...msg, message: 'Voir www.exemple.com' } });
  assert.equal(p2.json.raison, 'lien');
});

test('mode modération : rien ne paraît sans validation', async () => {
  neuf({ LIVRE_PUBLICATION: 'moderation', LIVRE_DELAI_MINUTES: '0', LIVRE_MODERATEUR: 'la famille' });
  const p = await appel(livre, { method: 'POST', body: msg });
  assert.equal(p.json.raison, 'moderation');
  const g = await appel(livre);
  assert.equal(g.json.messages.length, 0); assert.equal(g.json.publication, 'moderation'); assert.equal(g.json.moderateur, 'la famille');
  const h = { 'x-admin-password': 'secret-de-test' };
  const a = await appel(admin, { headers: h });
  assert.equal(a.json.messages[0].publieA, null);
  await appel(admin, { method: 'POST', headers: h, body: { id: p.json.id, action: 'approve' } });
  assert.equal((await appel(livre)).json.messages.length, 1);
});

test('champ piège : un robot croit avoir réussi, rien n’est enregistré', async () => {
  neuf({ LIVRE_DELAI_MINUTES: '0' });
  const p = await appel(livre, { method: 'POST', body: { ...msg, site: 'http://spam' } });
  assert.equal(p.code, 200);
  assert.equal((await appel(livre)).json.messages.length, 0);
});

test('limite de 30 dépôts par heure et par adresse IP', async () => {
  neuf();
  for (let i = 0; i < 30; i++) assert.equal((await appel(livre, { method: 'POST', body: msg })).code, 200);
  assert.equal((await appel(livre, { method: 'POST', body: msg })).code, 429);
  assert.equal((await appel(livre, { method: 'POST', body: msg, ip: '9.9.9.9' })).code, 200);
});

test('champs obligatoires et longueur maximale', async () => {
  neuf({ LIVRE_DELAI_MINUTES: '0' });
  assert.equal((await appel(livre, { method: 'POST', body: { prenoms: 'A', nom: '', message: 'x' } })).code, 400);
  await appel(livre, { method: 'POST', body: { ...msg, message: 'x'.repeat(5000) } });
  assert.equal((await appel(livre)).json.messages[0].message.length, 2000);
});

test('l’auteur modifie puis supprime son message avec sa clé, pas sans', async () => {
  neuf({ LIVRE_DELAI_MINUTES: '0' });
  const { json: { id, cle } } = await appel(livre, { method: 'POST', body: msg });
  assert.equal((await appel(livre, { method: 'POST', body: { ...msg, action: 'modifier', id, cle: 'mauvaise' } })).code, 403);
  const m = await appel(livre, { method: 'POST', body: { ...msg, message: 'Texte corrigé.', action: 'modifier', id, cle } });
  assert.equal(m.code, 200);
  assert.equal((await appel(livre)).json.messages[0].message, 'Texte corrigé.');
  assert.equal((await appel(livre, { method: 'POST', body: { action: 'supprimer', id, cle } })).code, 200);
  assert.equal((await appel(livre)).json.messages.length, 0);
});

test('administration : mot de passe, rejet, suppression, blocage après 10 essais', async () => {
  neuf({ LIVRE_DELAI_MINUTES: '0' });
  const { json: { id } } = await appel(livre, { method: 'POST', body: msg });
  assert.equal((await appel(admin, { headers: { 'x-admin-password': 'faux' } })).code, 401);
  const h = { 'x-admin-password': 'secret-de-test' };
  await appel(admin, { method: 'POST', headers: h, body: { id, action: 'reject' } });
  assert.equal((await appel(livre)).json.messages.length, 0);
  await appel(admin, { method: 'POST', headers: h, body: { id, action: 'delete' } });
  assert.equal((await appel(admin, { headers: h })).json.messages.length, 0);
  for (let i = 0; i < 10; i++) await appel(admin, { headers: { 'x-admin-password': 'faux' }, ip: '5.5.5.5' });
  assert.equal((await appel(admin, { headers: h, ip: '5.5.5.5' })).code, 429);
});

test('sans mot de passe configuré, l’administration reste fermée', async () => {
  neuf(); delete process.env.ADMIN_PASSWORD;
  assert.equal((await appel(admin, { headers: { 'x-admin-password': '' } })).code, 401);
});

test('préfixe : deux sites sur la même base ne se mélangent pas', async () => {
  const base = redisMemoire();
  neuf({ LIVRE_DELAI_MINUTES: '0', LIVRE_PREFIXE: 'site1' }); _setRedis(base);
  await appel(livre, { method: 'POST', body: msg });
  process.env.LIVRE_PREFIXE = 'site2';
  assert.equal((await appel(livre)).json.messages.length, 0);
  process.env.LIVRE_PREFIXE = 'site1';
  assert.equal((await appel(livre)).json.messages.length, 1);
});
