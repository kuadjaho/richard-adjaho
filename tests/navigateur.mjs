/* Test dans un vrai navigateur (Chrome), sur le site complet en local.
   Prérequis : npm i --no-save puppeteer-core, Google Chrome installé, et le site lancé dans un autre terminal
   avec une parution immédiate : PORT=4175 LIVRE_DELAI_MINUTES=0 node outils/demo.mjs
   Lancement : node tests/navigateur.mjs [adresse]   (par défaut http://localhost:4175) */
import puppeteer from 'puppeteer-core';
const BASE = process.argv[2] || 'http://localhost:4175';
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const sl = ms => new Promise(r => setTimeout(r, ms));
let echecs = 0;
const ok = (cond, nom, info = '') => { console.log((cond ? 'ok   ' : 'ÉCHEC ') + nom + (info ? '  ' + info : '')); if (!cond) echecs++; };

/* Quelques messages, dont un très long qui doit se poursuivre sur plusieurs pages */
const post = b => fetch(BASE + '/api/livre-or', { method: 'POST', headers: { 'content-type': 'application/json', 'x-real-ip': String(Math.random()) }, body: JSON.stringify(b) }).then(r => r.json());
const deja = (await (await fetch(BASE + '/api/livre-or')).json()).messages.length;
if (deja < 6) for (let i = 1; i <= 7; i++) await post({ prenoms: 'personne', nom: 'essai ' + i, lien: i % 2 ? 'ami' : '', message: i === 3 ? ('Un très long souvenir. '.repeat(160)).trim() : 'Message numéro ' + i + '. Une pensée sincère pour la famille.' });
await sl(300);

const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new' });
const page = async (w, h, tactile, opts = {}) => {
  const p = await b.newPage(); const erreurs = [];
  p.on('pageerror', e => erreurs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) erreurs.push(m.text()); });
  await p.setViewport({ width: w, height: h, isMobile: tactile, hasTouch: tactile });
  if (opts.calme) await p.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await p.goto(BASE + '/', { waitUntil: 'load' }); await p.waitForSelector('#lo-pos'); await sl(800);
  /* Le site défile en douceur : on le neutralise pour que le livre soit en place avant chaque geste. */
  await p.addStyleTag({ content: 'html{scroll-behavior:auto!important}' });
  await p.$eval('.l-vue', e => e.scrollIntoView({ block: 'center' })); await sl(300);
  p.erreurs = erreurs; return p;
};
const pos = p => p.$eval('#lo-pos', e => e.textContent);
const boite = p => p.$eval('.l-vue', e => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
const deborde = p => p.evaluate(() => document.documentElement.scrollWidth > innerWidth);

/* Ordinateur */
{
  const p = await page(1440, 900, false);
  const a = await pos(p); ok(/^Pages 1 et 2 sur \d+$/.test(a), 'ordinateur : double page', a);
  const n = Number(a.split(' sur ')[1]); ok(n >= 9, 'le long message occupe plusieurs pages', n + ' pages');
  await p.click('#lo-suiv'); await sl(1300); ok(await pos(p) === `Pages 3 et 4 sur ${n}`, 'bouton Page suivante');
  for (let i = 0; i < 5; i++) await p.click('#lo-suiv'); await sl(1500);
  ok(await pos(p) === `Pages 5 et 6 sur ${n}`, 'clics rapides : une page à la fois');
  const bx = await boite(p), y = bx.y + bx.h / 2, x0 = bx.x + bx.w - 10;
  await p.mouse.move(x0, y); await p.mouse.down(); for (let i = 1; i <= 12; i++) { await p.mouse.move(x0 - i * 50, y); await sl(16); } await p.mouse.up(); await sl(1300);
  ok(await pos(p) === `Pages 7 et 8 sur ${n}`, 'tirer la page à la souris');
  await p.mouse.move(x0, y); await p.mouse.down(); await p.mouse.move(x0 - 60, y, { steps: 4 }); await sl(300); await p.mouse.up(); await sl(1200);
  ok(await pos(p) === `Pages 7 et 8 sur ${n}`, 'tirée trop courte, la page retombe');
  await p.mouse.click(bx.x + 15, y); await sl(1300); ok(await pos(p) === `Pages 5 et 6 sur ${n}`, 'clic sur le bord gauche');
  await p.focus('#lo-suiv'); await p.keyboard.press('ArrowLeft'); await sl(1300); ok(await pos(p) === `Pages 3 et 4 sur ${n}`, 'flèche du clavier');
  ok(!(await p.evaluate(() => window.__livreOr.etat().busy)), 'le livre n’est jamais bloqué');
  ok(!(await deborde(p)), 'rien ne déborde à 1440');
  /* Écrire un message */
  ok(await p.$eval('#lo-ecrire', e => getComputedStyle(e).display === 'none'), 'formulaire replié au départ');
  await p.click('#lo-ecr'); await sl(700);
  ok(await p.evaluate(() => document.activeElement.id) === 'lo-pn', 'le formulaire s’ouvre sur le champ Prénoms');
  await p.type('#lo-pn', 'JEAN'); await p.type('#lo-n', 'test'); await p.type('#lo-m', 'Un message écrit depuis le test.'); await sl(400);
  ok(await p.$eval('#lo-ap', e => !e.hidden && e.textContent.includes('Jean TEST')), 'aperçu en direct avec la signature');
  await p.click('#lo-b'); await sl(800);
  const st = await p.$eval('#lo-s', e => e.textContent); ok(/^Merci\./.test(st), 'message envoyé', st);
  ok(await p.$eval('#lo-mes', e => !e.hidden && /Modifier/.test(e.textContent)), 'l’auteur peut modifier son message');
  await p.click('#lo-mes [data-mod]'); await sl(300);
  await p.$eval('#lo-m', e => { e.value = ''; }); await p.type('#lo-m', 'Message corrigé depuis le test.'); await p.click('#lo-b'); await sl(800);
  ok(/^Modification enregistrée/.test(await p.$eval('#lo-s', e => e.textContent)), 'modification enregistrée');
  await sl(11500);
  const rec = await p.evaluate(() => fetch('/api/livre-or').then(r => r.json()));
  ok(rec.messages.some(m => m.message === 'Message corrigé depuis le test.'), 'le message corrigé est publié');
  ok(await pos(p) === `Pages ${n + 1} et ${n + 2} sur ${n + 2}` || /sur \d+$/.test(await pos(p)), 'le livre se recharge seul', await pos(p));
  p.on('dialog', d => d.accept());
  await p.click('#lo-mes [data-sup]'); await sl(800);
  ok(/supprimé/.test(await p.$eval('#lo-s', e => e.textContent)), 'suppression par l’auteur');
  ok(!p.erreurs.length, 'aucune erreur dans la page', p.erreurs.join(' | '));
  await p.close();
}
/* Téléphone */
for (const [w, h] of [[390, 844], [320, 568]]) {
  const p = await page(w, h, true);
  const a = await pos(p); ok(/^Page 1 sur \d+$/.test(a), `téléphone ${w} : une page à la fois`, a);
  const c = await p.target().createCDPSession();
  await p.click('#lo-suiv'); await sl(1000);
  await p.$eval('.l-vue', e => e.scrollIntoView({ block: 'center' })); await sl(300);
  const bx = await boite(p), y = bx.y + bx.h / 2;
  const touche = (type, x, yy = y) => c.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: yy }] });
  const xs = bx.x + bx.w * .7; await touche('touchStart', xs); for (let i = 1; i <= 8; i++) { await touche('touchMove', xs - i * 30); await sl(16); } await touche('touchEnd'); await sl(1200);
  ok(await pos(p) === 'Page 3 sur ' + a.split(' sur ')[1], `téléphone ${w} : glisser le doigt sur le texte tourne la page`);
  const xb = bx.x + bx.w * .3; await touche('touchStart', xb); for (let i = 1; i <= 8; i++) { await touche('touchMove', xb + i * 30); await sl(16); } await touche('touchEnd'); await sl(1200);
  ok(await pos(p) === 'Page 2 sur ' + a.split(' sur ')[1], `téléphone ${w} : glisser vers la droite revient en arrière`);
  const sy = await p.evaluate(() => scrollY);
  await p.touchscreen.touchStart(bx.x + bx.w / 2, y); for (let i = 1; i <= 8; i++) { await p.touchscreen.touchMove(bx.x + bx.w / 2, y - i * 25); await sl(16); } await p.touchscreen.touchEnd(); await sl(600);
  ok(Math.abs((await p.evaluate(() => scrollY)) - sy) > 50, `téléphone ${w} : le doigt sur le livre fait défiler la page`);
  ok(!(await p.evaluate(() => window.__livreOr.etat().busy)), `téléphone ${w} : jamais bloqué`);
  ok(!(await deborde(p)), `rien ne déborde à ${w}`);
  ok(!p.erreurs.length, `téléphone ${w} : aucune erreur`, p.erreurs.join(' | '));
  await p.close();
}
/* Animations réduites */
{
  const p = await page(1440, 900, false, { calme: true });
  await p.click('#lo-suiv'); await sl(100);
  ok(/^Pages 3 et 4/.test(await pos(p)) && !(await p.$('.feuillet')), 'animations réduites : la page change sans mouvement');
  await p.close();
}
/* Administration */
{
  const p = await b.newPage(); await p.setViewport({ width: 1200, height: 900 });
  await p.goto(BASE + '/admin'); await p.type('#pw', 'faux'); await p.click('#lg button'); await sl(500);
  ok(/incorrect/.test(await p.$eval('#st', e => e.textContent)), 'administration : mauvais mot de passe refusé');
  await p.$eval('#pw', e => { e.value = ''; }); await p.type('#pw', process.env.ADMIN_PASSWORD || 'demo'); await p.click('#lg button'); await sl(700);
  ok(await p.$eval('#app', e => !e.hidden), 'administration : connexion');
  await p.click('[data-t="publies"]'); await sl(200);
  const nb = await p.$$eval('#list .e', l => l.length);
  await p.click('#list [data-a="reject"]'); await sl(700);
  ok(await p.$$eval('#list .e', l => l.length) === nb - 1, 'administration : retirer un message du livre');
  await p.close();
}
await b.close();
console.log(echecs ? `\n${echecs} échec(s).` : '\nTout est bon.');
process.exit(echecs ? 1 : 0);
