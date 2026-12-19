/* Kit livre d'or : un livre que l'on feuillette, un message par page.
   Utilisation :
     <link rel="stylesheet" href="/livre-or/livre-or.css">
     <div id="livre-or"></div>
     <script>window.LIVRE_OR={ titre:'Livre d’or', page:{ avant:'en mémoire de', nom:'Prénom NOM' } }</script>
     <script src="/livre-or/livre-or.js" defer></script>
   Les réglages de ce site sont dans assets/js/livre-or.js. */
(()=>{
const U=window.LIVRE_OR||{};
const C=Object.assign({
 api:'/api/livre-or',
 conteneur:'livre-or',
 stockage:'lo',
 titre:'Livre d’or',
 intro:'Un souvenir, un mot, un message.',
 invitation:'Laissez à votre tour un message.',
 champLien:{label:'Votre lien',aide:'facultatif'},
 vide:['Aucun message publié pour le moment.','Le premier message écrit ci-dessous prendra place sur cette page.']
},U);
C.page=Object.assign({titre:'Livre d’or',avant:'',nom:'',mention:'',dates:'',note:'Les messages y figurent dans l’ordre où ils ont été écrits.'},U.page||{});
const LV=document.getElementById(C.conteneur);if(!LV)return;

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const $=id=>document.getElementById('lo-'+id);
const local=(k,v)=>{k=C.stockage+'-'+k;try{if(v===undefined)return localStorage.getItem(k);localStorage.setItem(k,v)}catch(e){return null}};
const jget=async u=>{const r=await fetch(u);if(!r.ok)throw 0;return r.json()};
const jpost=async(u,d)=>{let r;try{r=await fetch(u,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(d)})}catch(e){throw new Error('Connexion impossible. Vérifiez votre accès à internet, puis réessayez.')}const j=await r.json().catch(()=>({}));if(!r.ok){const e=new Error(j.error||'');e.fin=!!j.fin;throw e}return j};

/* Réglages du serveur, connus au premier chargement */
let SRV={publication:'auto',delaiMinutes:1,moderateur:'l’équipe du site'};
const MOTS=['','une','deux','trois','quatre','cinq','six','sept','huit','neuf','dix'];
const attenteTxt=()=>{const n=Math.ceil(SRV.delaiMinutes)+1;return 'environ '+(MOTS[n]||n)+' minute'+(n>1?'s':'')};
const infoForm=()=>SRV.publication==='moderation'?`Votre message sera publié après relecture par ${SRV.moderateur}. Vous pourrez le modifier ou le supprimer pendant 24 heures depuis cet appareil.`:`Votre message apparaît dans le livre ${attenteTxt()} après son envoi. Vous pourrez le modifier ou le supprimer pendant 24 heures depuis cet appareil.`;
const merci=(j,modif)=>{const debut=modif?'Modification enregistrée.':'Merci.',sujet=modif?'elle':'votre message',Sujet=modif?'Elle':'Votre message';
 if(j&&j.raison==='lien')return `${debut} Comme ${modif?'elle':'votre message'} contient un lien ou une adresse e-mail, ${modif?'elle':'il'} sera ${modif?'publiée':'publié'} après relecture par ${SRV.moderateur}.`;
 if(j&&j.relecture)return `${debut} ${Sujet} sera ${modif?'publiée':'publié'} après relecture par ${SRV.moderateur}.`;
 return `${debut} ${Sujet} apparaîtra dans le livre dans ${attenteTxt()}.`};

/* Structure */
const lien=C.champLien?`<label>${esc(C.champLien.label)}${C.champLien.aide?` <span>${esc(C.champLien.aide)}</span>`:''}<input id="lo-q" maxlength="80"></label>`:'<input id="lo-q" type="hidden" value="">';
LV.classList.add('livre-or','l-ferme');
LV.innerHTML=`<div class="lo-intro"><h2>${esc(C.titre)}</h2>${C.intro?`<p>${esc(C.intro)}</p>`:''}<p class="lo-ecr-haut"><a href="#lo-ecrire">Écrire un message</a></p></div>
<div class="messages"><h3 id="lo-wt">Messages</h3><div id="lo-l"><p class="vide">Chargement des messages…</p></div>
<div class="l-ecrire"><p>${esc(C.invitation)}</p><a class="btn plein" href="#lo-ecrire" id="lo-ecr" aria-controls="lo-ecrire">Écrire un message</a></div></div>
<div class="l-form" id="lo-ecrire"><h3>Écrire un message</h3><p class="l-form-info" id="lo-info">${esc(infoForm())}</p>
<form id="lo-f" novalidate>
<div class="identite-f"><label>Vos prénoms<input id="lo-pn" maxlength="60" autocomplete="given-name" required aria-required="true"></label>
<label>Votre nom<input id="lo-n" maxlength="60" autocomplete="family-name" required aria-required="true"></label></div>
${lien}
<label>Votre message<textarea id="lo-m" maxlength="2000" aria-describedby="lo-mc"></textarea></label>
<p id="lo-mc" class="compte">2 000 caractères au maximum.</p>
<div class="apercu" id="lo-ap" hidden><p class="ap-titre">Aperçu, rien n’est encore envoyé.</p><div class="ap-page" aria-hidden="true"></div><p class="ap-info" id="lo-api"></p></div>
<div class="piege" aria-hidden="true"><label>Site web<input id="lo-site" name="site" tabindex="-1" autocomplete="off"></label></div>
<div class="f-btns"><button class="btn plein" id="lo-b" type="submit">Envoyer mon message</button><button class="btn trait" id="lo-annul" type="button" hidden>Annuler la modification</button></div>
<p id="lo-s" class="lo-statut" role="status"></p>
</form><div class="mes" id="lo-mes" hidden></div></div>`;

/* Le livre */
const W=$('l'),F=$('f'),S=$('s'),B=$('b');let rows=[],pages=[],vue=0,busy=false;
const fmt=t=>{try{return new Date(t).toLocaleDateString('fr-FR',{day:'numeric',month:'long',year:'numeric'})}catch(e){return ''}};
const mq=matchMedia('(max-width:759px)'),calme=matchMedia('(prefers-reduced-motion: reduce)');
const per=()=>mq.matches?1:2;
const nbVues=()=>Math.ceil(pages.length/per());
const P=C.page;
const P_TITRE=`<div class="p-titre"><p class="lo">${esc(P.titre)}</p><span class="losange" aria-hidden="true"></span>${P.avant?`<p class="em">${esc(P.avant)}</p>`:''}${P.nom?`<p class="nm">${esc(P.nom)}</p>`:''}${P.mention?`<p class="vz">${esc(P.mention)}</p>`:''}${P.dates?`<p class="an">${esc(P.dates)}</p>`:''}${P.note?`<p class="nb">${esc(P.note)}</p>`:''}</div>`;
const P_VIDE=`<div class="p-vide">${C.vide.map(t=>`<p>${esc(t)}</p>`).join('')}</div>`;
const msgHTML=(r,txt,fin,suite)=>`<div class="p-msg${suite?' p-suite':''}"><p class="p-texte">${esc(txt)}</p>${fin?`<p class="p-sig">${esc(r.nom)}</p>${r.lien?`<p class="p-lien">${esc(r.lien)}</p>`:''}${r.date?`<p class="p-date">${esc(fmt(r.date))}</p>`:''}`:'<p class="p-tourne">Suite page suivante</p>'}</div>`;
/* Un long message se poursuit sur les pages suivantes : on le découpe en mesurant une page invisible. */
let MESURE=null;
const tient=html=>{MESURE.innerHTML=html;const t=MESURE.querySelector('.p-texte');return t.scrollHeight<=t.clientHeight+1};
const decouper=(r,mi)=>{let toks=String(r.message||'').split(/(\s+)/),out=[],suite=false;
 for(let n=0;n<60;n++){const txt=toks.join('').replace(/^\s+/,'');
  if(tient(msgHTML(r,txt,true,suite))){out.push({h:msgHTML(r,txt,true,suite),mi});break}
  let lo=1,hi=toks.length-1,best=0;
  while(lo<=hi){const k=(lo+hi)>>1;if(tient(msgHTML(r,toks.slice(0,k).join('').replace(/^\s+/,'').replace(/\s+$/,''),false,suite))){best=k;lo=k+1}else hi=k-1}
  if(!best){const w=toks[0];let a=1,z=w.length-1,c=1;while(a<=z){const k=(a+z)>>1;if(tient(msgHTML(r,w.slice(0,k),false,suite))){c=k;a=k+1}else z=k-1}toks=[w.slice(0,c),w.slice(c),...toks.slice(1)];best=1}
  {const reste=toks.length-best;if(reste>0&&reste<30&&best>60&&tient(msgHTML(r,toks.slice(best).join('').trim(),true,true)))best-=30-reste}
  out.push({h:msgHTML(r,toks.slice(0,best).join('').replace(/^\s+/,'').replace(/\s+$/,''),false,suite),mi});
  toks=toks.slice(best);suite=true;if(!toks.join('').trim())break}
 return out};
let cle='',dernier=0;
const avecMesure=fn=>{const cs=getComputedStyle(G);MESURE=document.createElement('div');MESURE.className='l-page';MESURE.setAttribute('aria-hidden','true');MESURE.style.cssText='position:absolute;left:-9999px;top:0;visibility:hidden;pointer-events:none;width:'+cs.width+';height:'+cs.height;LV.appendChild(MESURE);try{return fn()}finally{MESURE.remove();MESURE=null}};
const paginer=()=>{if(!G)return;const cs=getComputedStyle(G);cle=cs.width+'x'+cs.height;
 avecMesure(()=>{const chrono=rows.slice().reverse();pages=[{h:P_TITRE,mi:-1}];chrono.forEach((r,i)=>pages.push(...decouper(r,i)));if(!chrono.length)pages.push({h:P_VIDE,mi:0})});
 let i=pages.findIndex(p=>p.mi>=dernier);if(i<0)i=0;if(dernier<0)i=0;vue=Math.min(Math.floor(i/per()),nbVues()-1);poser()};
const ajuster=()=>{W.querySelectorAll('.p-texte').forEach(t=>{t.style.fontSize='';t.classList.remove('defile');let fs=parseFloat(getComputedStyle(t).fontSize);while(t.scrollHeight>t.clientHeight+1&&fs>16){fs-=.5;t.style.fontSize=fs+'px'}if(t.scrollHeight>t.clientHeight+1)t.classList.add('defile')})};
new MutationObserver(ajuster).observe(W,{childList:true,subtree:true});addEventListener('resize',()=>requestAnimationFrame(ajuster));
const pageHTML=i=>i>=pages.length?'':pages[i].h+(i>0?`<span class="p-num" aria-hidden="true">${i+1}</span>`:'');
let G,D,PR_,SU,POS,FIN,gen=0;
const majNav=()=>{const p=per(),a=vue*p+1,b=Math.min(a+p-1,pages.length),N=pages.length;
 POS.textContent=p===2&&b>a?`Pages ${a} et ${b} sur ${N}`:`Page ${a} sur ${N}`;
 PR_.disabled=vue===0;SU.disabled=vue>=nbVues()-1;FIN.hidden=nbVues()<=2||vue>=nbVues()-1};
const poser=()=>{const p=per();dernier=(pages[vue*p]||{mi:-1}).mi;G.innerHTML=pageHTML(vue*p);if(p===2)D.innerHTML=pageHTML(vue*p+1);majNav()};
/* Une page qui tourne : t va de 0 (à plat) à 1 (tournée). Sur téléphone, la page se soulève
   par son bord droit et part vers la gauche ; en arrière, la page précédente revient. */
let TP=null;
const regler=(c,t)=>{c.t=t;const r=c.m===2?(c.dir>0?-180*t:180*t):(c.dir>0?-95*t:-95*(1-t));
 c.f.style.setProperty('--r',r.toFixed(2)+'deg');c.f.style.setProperty('--o',(c.m===1&&c.dir<0?1-t:t).toFixed(3))};
const ouvrirFeuillet=nv=>{const m=per(),dir=nv>vue?1:-1,f=document.createElement('div');f.setAttribute('aria-hidden','true');
 if(m===2){f.className='feuillet glisse '+(dir>0?'vers-g':'vers-d');
  if(dir>0){f.innerHTML=`<div class="face av l-page d">${pageHTML(vue*2+1)}</div><div class="face ar l-page g">${pageHTML(nv*2)}</div>`;D.innerHTML=pageHTML(nv*2+1)}
  else{f.innerHTML=`<div class="face av l-page g">${pageHTML(vue*2)}</div><div class="face ar l-page d">${pageHTML(nv*2+1)}</div>`;G.innerHTML=pageHTML(nv*2)}}
 else{f.className='feuillet glisse seul';
  f.innerHTML=`<div class="face av l-page g">${pageHTML(dir>0?vue:nv)}</div><div class="face ar l-page g"></div>`;if(dir>0)G.innerHTML=pageHTML(nv)}
 G.parentNode.appendChild(f);TP={f,dir,nv,m,t:0,g:gen};regler(TP,0);return TP};
const conclure=ok=>{const c=TP;if(!c)return;const f=c.f,but=ok?1:0,reste=Math.abs(but-c.t),duree=c.m===2?.25+.65*reste:.2+.45*reste;
 let fini=false;const done=()=>{if(fini)return;fini=true;f.remove();if(TP===c)TP=null;if(c.g!==gen)return;const i=(ok?c.nv:vue)*c.m;vue=Math.min(Math.floor(i/per()),Math.max(0,nbVues()-1));poser();busy=false};
 if(reste<.01){done();return}
 f.style.transitionDuration=duree.toFixed(2)+'s';f.classList.remove('glisse');void f.offsetWidth;regler(c,but);
 f.addEventListener('transitionend',e=>{if(e.target===f&&e.propertyName==='transform')done()});setTimeout(done,duree*1000+400)};
const tourner=nv=>{if(busy||nv<0||nv>=nbVues()||nv===vue)return;
 if(calme.matches){vue=nv;poser();return}
 busy=true;ouvrirFeuillet(nv);void TP.f.offsetWidth;conclure(true)};
const render=()=>{gen++;busy=false;TP=null;$('wt').textContent=rows.length?(rows.length===1?'Un message':rows.length+' messages'):'Messages';
 W.innerHTML='<div class="livre" role="region" aria-roledescription="livre" aria-label="Messages publiés"><div class="l-vue"><div class="l-page g"></div><div class="l-page d"></div></div><div class="l-nav"><button class="btn trait" id="lo-prec" type="button">Page précédente</button><p id="lo-pos" class="l-pos" aria-live="polite"></p><button class="btn trait" id="lo-suiv" type="button">Page suivante</button></div><button class="l-fin" id="lo-fin" type="button" hidden>Aller aux messages les plus récents</button></div>';
 G=W.querySelector('.l-page.g');D=W.querySelector('.l-page.d');PR_=$('prec');SU=$('suiv');POS=$('pos');FIN=$('fin');
 PR_.addEventListener('click',()=>tourner(vue-1));SU.addEventListener('click',()=>tourner(vue+1));FIN.addEventListener('click',()=>tourner(nbVues()-1));
 const L=W.querySelector('.livre');
 L.addEventListener('keydown',e=>{if(e.target.closest('button')===null&&e.target!==L)return;if(e.key==='ArrowRight'){e.preventDefault();tourner(vue+1)}else if(e.key==='ArrowLeft'){e.preventDefault();tourner(vue-1)}});
 /* Feuilleter à la main : la page suit le doigt ou la souris, puis finit de tourner ou retombe.
    À la souris, on saisit la page par son bord extérieur, pour laisser le texte sélectionnable ;
    un clic sur ce bord, ou un appui près du bord sur téléphone, tourne aussi la page. */
 const V_=W.querySelector('.l-vue');let ptr=null;
 const bord=x=>{const r=V_.getBoundingClientRect(),w=Math.min(per()===2?52:72,r.width*(per()===2?.09:.2));return x>r.right-w?1:x<r.left+w?-1:0};
 const possible=d=>!busy&&vue+d>=0&&vue+d<nbVues();
 V_.addEventListener('pointerdown',e=>{if(e.button!==0||busy)return;const z=bord(e.clientX);if(e.pointerType==='mouse'){if(!z||!possible(z))return;e.preventDefault()}
  ptr={id:e.pointerId,x0:e.clientX,y0:e.clientY,z,souris:e.pointerType==='mouse',drag:false,lx:e.clientX,lt:performance.now(),v:0};
  try{V_.setPointerCapture(e.pointerId)}catch(_){}});
 V_.addEventListener('pointermove',e=>{
  if(!ptr){if(e.pointerType==='mouse'&&!busy){const z=bord(e.clientX),d=z&&possible(z)?z:0;V_.classList.toggle('coin-d',d>0);V_.classList.toggle('coin-g',d<0)}return}
  if(e.pointerId!==ptr.id)return;if(ptr.souris&&!(e.buttons&1)){lacher(e);return}const dx=e.clientX-ptr.x0,dy=e.clientY-ptr.y0;
  if(!ptr.drag){if(Math.abs(dy)>10&&Math.abs(dy)>Math.abs(dx)){ptr=null;return}if(Math.abs(dx)<8)return;
   const d=dx<0?1:-1;if((ptr.souris&&ptr.z!==d)||!possible(d)){ptr=null;return}
   if(calme.matches){ptr.calme=d;return}
   busy=true;ouvrirFeuillet(vue+d);ptr.drag=true;V_.classList.remove('coin-d','coin-g');V_.classList.add('saisi')}
  if(ptr.drag&&TP){const w=V_.getBoundingClientRect().width,now=performance.now();
   ptr.v=(e.clientX-ptr.lx)/Math.max(1,now-ptr.lt);ptr.lx=e.clientX;ptr.lt=now;
   regler(TP,Math.max(0,Math.min(1,(TP.dir>0?-dx:dx)/(w*(TP.m===2?.8:.85)))))}});
 const lacher=e=>{if(!ptr||e.pointerId!==ptr.id)return;const p=ptr;ptr=null;V_.classList.remove('saisi');
  if(p.drag){if(TP){const vit=performance.now()-p.lt>120?0:(TP.dir>0?-p.v:p.v);conclure(e.type==='pointerup'&&(TP.t>.4||(vit>.45&&TP.t>.04)))}return}
  if(e.type!=='pointerup')return;const dx=e.clientX-p.x0;
  if(p.calme){if(Math.abs(dx)>50)tourner(vue+p.calme);return}
  /* Un doigt resté posé (lecture, sélection de texte) ne tourne pas la page. */
  if(p.z&&(p.souris||performance.now()-p.lt<500)&&Math.abs(dx)<8&&Math.abs(e.clientY-p.y0)<8){V_.classList.remove('coin-d','coin-g');tourner(vue+p.z)}};
 V_.addEventListener('pointerup',lacher);V_.addEventListener('pointercancel',lacher);
 V_.addEventListener('lostpointercapture',e=>{if(ptr&&e.pointerId===ptr.id)lacher(Object.assign(new Event('pointercancel'),{pointerId:e.pointerId,clientX:e.clientX,clientY:e.clientY}))});
 V_.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse'&&!ptr)V_.classList.remove('coin-d','coin-g')});
 dernier=-1;pages=[];(document.fonts?document.fonts.ready:Promise.resolve()).then(paginer)};
let attente=0;const verifier=()=>{if(!G)return;if(busy){clearTimeout(attente);attente=setTimeout(verifier,400);return}const cs=getComputedStyle(G);if(cs.width+'x'+cs.height!==cle)paginer()};
if(document.fonts)document.fonts.addEventListener('loadingdone',()=>{if(G&&pages.length){cle='';clearTimeout(attente);attente=setTimeout(verifier,100)}});
mq.addEventListener('change',()=>{clearTimeout(attente);attente=setTimeout(verifier,50)});addEventListener('resize',()=>{clearTimeout(attente);attente=setTimeout(verifier,250)});
const lire=r=>{if(r&&!Array.isArray(r)){SRV={...SRV,...r};$('info').textContent=infoForm();return Array.isArray(r.messages)?r.messages:[]}return Array.isArray(r)?r:[]};
jget(C.api).then(r=>{rows=lire(r);render()}).catch(()=>{W.innerHTML='<p class="vide">Les messages ne peuvent pas être affichés pour le moment. Réessayez dans quelques instants.</p>'});

/* Formulaire */
const MC=$('mc'),compter=()=>{const r=2000-$('m').value.length;MC.textContent=$('m').value.length?(r>1?'Il reste '+r.toLocaleString('fr-FR')+' caractères.':r===1?'Il reste 1 caractère.':'Vous avez atteint la limite de 2 000 caractères.'):'2 000 caractères au maximum.';MC.classList.toggle('bientot',r<=80)};$('m').addEventListener('input',compter);F.addEventListener('reset',()=>setTimeout(compter));
/* Signature telle que le serveur l'affichera */
const prenomsAff=v=>{v=v.trim().replace(/\s+/g,' ');return v===v.toLocaleLowerCase('fr-FR')||v===v.toLocaleUpperCase('fr-FR')?v.toLocaleLowerCase('fr-FR').replace(/(^|[\s'’-])(\p{L})/gu,(m,a,c)=>a+c.toLocaleUpperCase('fr-FR')):v};
const saisie=()=>({prenoms:$('pn').value.trim(),nom:$('n').value.trim(),lien:$('q').value.trim(),message:$('m').value.trim()});
/* Aperçu en direct */
const AP=$('ap'),APP=AP.querySelector('.ap-page'),API=$('api');let tAp=0;
const apercu=()=>{const d=saisie();if(!d.message&&!d.prenoms&&!d.nom){AP.hidden=true;return}AP.hidden=false;
 const r={nom:(prenomsAff(d.prenoms)+' '+d.nom.toLocaleUpperCase('fr-FR')).trim()||' ',lien:d.lien,message:d.message,date:Date.now()};
 APP.innerHTML=d.message?msgHTML(r,d.message,true,false):`<p class="p-vide-ap">Votre message s’affichera ici.</p>${msgHTML(r,'',true,false).replace('<p class="p-texte"></p>','')}`;
 let n=0;if(d.message&&G){try{n=avecMesure(()=>decouper(r,0).length)}catch(e){n=0}}
 API.textContent=n>1?`Dans le livre, votre message occupera ${n} pages.`:n===1?'Dans le livre, votre message tiendra sur une page.':''};
const CH=['pn','n','q','m'];
CH.forEach(k=>$(k).addEventListener('input',()=>{clearTimeout(tAp);tAp=setTimeout(apercu,200)}));
/* Messages de l'auteur, modifiables 24 heures depuis cet appareil */
const JOUR=24*3600*1000;
const mesLire=()=>{try{return JSON.parse(local('mes')||'[]').filter(x=>x&&x.id&&x.cle&&Date.now()-x.t<JOUR)}catch(e){return[]}};
const mesEcrire=a=>local('mes',JSON.stringify(a));
let enCours=null;const MES=$('mes'),ANN=$('annul');
const hm=t=>new Date(t).toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'}).replace(':',' h ');
const mesAfficher=()=>{const a=mesLire();mesEcrire(a);MES.hidden=!a.length;if(!a.length){MES.innerHTML='';return}
 MES.innerHTML='<h3>'+(a.length>1?'Vos messages':'Votre message')+'</h3>'+a.map(x=>`<div class="un"><p>${esc(x.message.length>140?x.message.slice(0,140)+'…':x.message)}</p><small>Modifiable jusqu’à demain à ${esc(hm(x.t+JOUR))}, depuis cet appareil.</small><div class="act"><button class="btn trait" type="button" data-mod="${esc(x.id)}">Modifier</button><button class="btn trait" type="button" data-sup="${esc(x.id)}">Supprimer</button></div></div>`).join('')};
const finEdition=()=>{enCours=null;B.textContent='Envoyer mon message';ANN.hidden=true};
MES.addEventListener('click',async e=>{const m=e.target.dataset.mod,su=e.target.dataset.sup;const a=mesLire();
 if(m){const x=a.find(y=>y.id===m);if(!x)return;enCours=x;$('pn').value=x.prenoms;$('n').value=x.nom;$('q').value=x.lien||'';$('m').value=x.message;compter();apercu();B.textContent='Enregistrer la modification';ANN.hidden=false;S.textContent='Modifiez votre message, puis enregistrez.';$('m').focus();F.scrollIntoView({behavior:'smooth',block:'start'})}
 if(su){const x=a.find(y=>y.id===su);if(!x||!confirm('Supprimer votre message ? Il disparaîtra du livre d’or.'))return;
  try{await jpost(C.api,{action:'supprimer',id:x.id,cle:x.cle});mesEcrire(a.filter(y=>y.id!==x.id));if(enCours&&enCours.id===x.id){F.reset();finEdition()}S.textContent='Votre message a été supprimé. Il disparaîtra du livre d’ici une minute.';rafraichir(0)}
  catch(err){if(err.fin)mesEcrire(a.filter(y=>y.id!==x.id));S.textContent=err.message||'Suppression impossible. Réessayez dans quelques instants.'}
  mesAfficher()}});
ANN.addEventListener('click',()=>{F.reset();finEdition();S.textContent='';AP.hidden=true});
/* Recharge le livre pour montrer le message une fois publié */
let tRf=[];const rafraichir=fin=>{tRf.forEach(clearTimeout);const d=Math.round(SRV.delaiMinutes*60);if(d>600)return;
 tRf=[d+10,d+40,d+80].map(sec=>setTimeout(()=>jget(C.api+(C.api.includes('?')?'&':'?')+'t='+Date.now()).then(r=>{r=lire(r);if(JSON.stringify(r)===JSON.stringify(rows))return;rows=r;W.innerHTML='';render();if(fin)setTimeout(()=>{if(nbVues())tourner(nbVues()-1)},400)}).catch(()=>{}),sec*1000))};
F.addEventListener('submit',async ev=>{
 ev.preventDefault();
 const d=saisie();let envoi=null;
 if(!d.prenoms||!d.nom||!d.message){S.textContent='Indiquez vos prénoms, votre nom et votre message pour l’envoyer.';(!d.prenoms?$('pn'):!d.nom?$('n'):$('m')).focus();return}
 B.disabled=true;S.textContent=enCours?'Enregistrement en cours…':'Envoi en cours…';
 try{
  if(enCours){const x=enCours;envoi=x;const j=await jpost(C.api,{action:'modifier',id:x.id,cle:x.cle,...d});
   mesEcrire(mesLire().map(y=>y.id===x.id?{...y,...d}:y));if(enCours&&enCours.id===x.id){F.reset();finEdition();AP.hidden=true}
   S.textContent=merci(j,true);if(!(j&&j.relecture))rafraichir(1)}
  else{const j=await jpost(C.api,{...d,site:$('site').value});
   let garde=false;if(j&&j.id&&j.cle){const a=mesLire();a.push({id:j.id,cle:j.cle,t:Date.now(),...d});mesEcrire(a);garde=mesLire().some(y=>y.id===j.id)}
   F.reset();AP.hidden=true;
   S.textContent=merci(j,false)+(garde||!(j&&j.id)?'':' Ce navigateur ne permet pas de le modifier ensuite.');if(!(j&&j.relecture))rafraichir(1)}
 }catch(e){if(e.fin&&envoi){mesEcrire(mesLire().filter(y=>y.id!==envoi.id));if(enCours&&enCours.id===envoi.id){F.reset();finEdition();AP.hidden=true}}S.textContent=e.message||'Message non envoyé. Réessayez dans quelques instants.'}
 B.disabled=false;mesAfficher();
});
/* Formulaire replié : s'ouvre à la demande, ouvert d'office quand c'est utile */
const ECR=$('ecr'),BR='brouillon';
const estOuvert=()=>!LV.classList.contains('l-ferme');
const ouvrirForm=(aller,foc)=>{LV.classList.remove('l-ferme');ECR.setAttribute('aria-expanded','true');ECR.textContent='Fermer';
 if(G&&pages.length){cle='';clearTimeout(attente);attente=setTimeout(verifier,50)}
 if(aller)requestAnimationFrame(()=>$('ecrire').scrollIntoView({behavior:calme.matches?'auto':'smooth',block:'start'}));
 if(foc)setTimeout(()=>$('pn').focus({preventScroll:true}),aller?450:0)};
const fermerForm=()=>{LV.classList.add('l-ferme');ECR.setAttribute('aria-expanded','false');ECR.textContent='Écrire un message'};
ECR.setAttribute('role','button');ECR.setAttribute('aria-expanded','false');
ECR.addEventListener('click',e=>{e.preventDefault();estOuvert()?fermerForm():ouvrirForm(true,true)});
document.querySelectorAll('a[href="#lo-ecrire"]:not(#lo-ecr)').forEach(a=>a.addEventListener('click',e=>{e.preventDefault();ouvrirForm(true,true);history.replaceState(null,'','#lo-ecrire')}));
addEventListener('hashchange',()=>{if(location.hash==='#lo-ecrire')ouvrirForm(true,false)});
/* Brouillon gardé sur l'appareil */
const brouillon=()=>{if(enCours)return;const d={};CH.forEach(k=>d[k]=$(k).value);local(BR,Object.values(d).some(v=>v.trim())?JSON.stringify(d):'')};
CH.forEach(k=>$(k).addEventListener('input',brouillon));
F.addEventListener('reset',()=>{if(!enCours)local(BR,'')});
let brl=null;try{brl=JSON.parse(local(BR)||'null')}catch(e){}
if(brl){CH.forEach(k=>{if(typeof brl[k]==='string')$(k).value=brl[k]});compter();apercu()}
if(location.hash==='#lo-ecrire'||mesLire().length||(brl&&Object.values(brl).some(v=>String(v).trim())))ouvrirForm(location.hash==='#lo-ecrire',false);
mesAfficher();
/* Pour les tests automatiques */
window.__livreOr={render,etat:()=>({vue,busy,pages:pages.length,TP:!!TP})};
})();

/* Facultatif : la bougie. <div id="lo-bougie" data-api="/api/bougies"></div> */
(()=>{const E=document.getElementById('lo-bougie');if(!E)return;
const api=E.dataset.api||'/api/bougies',pre=(window.LIVRE_OR&&window.LIVRE_OR.stockage)||'lo';
const local=(k,v)=>{k=pre+'-'+k;try{if(v===undefined)return localStorage.getItem(k);localStorage.setItem(k,v)}catch(e){return null}};
const id=()=>local('id')||(()=>{const r='v'+Math.random().toString(36).slice(2,10)+Date.now().toString(36);local('id',r);return r})();
E.classList.add('lo-bougie');E.innerHTML='<p role="status"><span class="lo-b-n">…</span><span class="lo-b-l">bougies allumées</span></p><button class="btn" type="button" aria-pressed="false">Allumer une bougie</button>';
const N=E.querySelector('.lo-b-n'),L=E.querySelector('.lo-b-l'),Bt=E.querySelector('button');
const montrer=n=>{N.textContent=Number(n).toLocaleString('fr-FR');L.textContent=n>1?'bougies allumées':'bougie allumée'};
const allumee=()=>{Bt.setAttribute('aria-pressed','true');Bt.textContent='Votre bougie est allumée';Bt.disabled=true};
if(local('ok'))allumee();
fetch(api).then(r=>r.json()).then(j=>montrer(j.count)).catch(()=>{N.textContent='';L.textContent=''});
Bt.addEventListener('click',async()=>{allumee();try{const r=await fetch(api,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({id:id()})});const j=await r.json();if(r.ok){local('ok','1');montrer(j.count)}}catch(e){}});
})();
