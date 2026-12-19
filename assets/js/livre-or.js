// livre-or.js : ce qui entoure le livre d'or feuilletable (livre-or/livre-or.js) :
// ses réglages pour ce site, l'invitation à partager et la lecture des messages à la suite.
// Doit être chargé avant livre-or/livre-or.js.
(() => {
  "use strict";

  const API = "/api/livre-or";
  window.LIVRE_OR = {
    api: API,
    conteneur: "livre-or-livre",
    stockage: "ra-livre",
    titre: "Livre d'or",
    intro: "",
    page: { titre: "Livre d'or", avant: "en mémoire de", nom: "Richard Kokou Adjaho", dates: "1949 – 2009" },
    champLien: { label: "Votre lien avec lui", aide: "facultatif" },
  };

  // Les appels « Signer le livre d'or » ouvrent directement le formulaire.
  // Sans JavaScript, ils mènent simplement à la section.
  document.querySelectorAll("a[data-lo-ecrire]").forEach((a) => a.setAttribute("href", "#lo-ecrire"));

  // On partage toujours l'adresse officielle du site, même depuis une version d'essai.
  const officielle = document.querySelector('link[rel="canonical"]')?.href;
  // /livre-d-or porte l'image de partage du livre, puis mène à la section.
  const ADRESSE = new URL("/livre-d-or", officielle || location.origin).href;
  const INVITATION = "Livre d'or en mémoire de Richard Kokou Adjaho (1949–2009). Vous pouvez y laisser un mot : " + ADRESSE;

  // Crée un élément. Le texte passe toujours par textContent : rien de ce qu'écrit un visiteur n'est interprété.
  function el(nom, attributs = {}, ...enfants) {
    const e = document.createElement(nom);
    for (const [k, v] of Object.entries(attributs)) {
      if (k === "texte") e.textContent = v;
      else if (v === true) e.setAttribute(k, "");
      else if (v !== false && v != null) e.setAttribute(k, v);
    }
    e.append(...enfants.filter(Boolean));
    return e;
  }
  const dateLongue = (t) => {
    try { return new Date(t).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }); }
    catch { return ""; }
  };

  // ---------- Invitation à signer ----------
  function partage() {
    const zone = document.getElementById("lo-partage");
    if (!zone) return;
    const copie = el("button", { type: "button", class: "lo-btn-2", texte: "Copier le lien" });
    copie.addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(ADRESSE); copie.textContent = "Lien copié"; }
      catch { copie.textContent = "Copie impossible"; }
      setTimeout(() => (copie.textContent = "Copier le lien"), 2500);
    });
    zone.replaceChildren(
      el("p", { class: "lo-partage-titre", texte: "Quelqu'un l'a connu ? Invitez-le à signer." }),
      el("div", { class: "lo-partage-btns" },
        el("a", { class: "lo-btn-2", href: "https://wa.me/?text=" + encodeURIComponent(INVITATION), target: "_blank", rel: "noopener", texte: "Inviter par WhatsApp" }),
        copie));
  }

  // ---------- Lire tous les messages à la suite ----------
  // Le livre montre un message par page et coupe les plus longs. Cette liste, repliée par défaut,
  // les donne en entier, sans tourner les pages.
  function suite(livre) {
    const pages = document.getElementById("lo-l"), compte = document.getElementById("lo-wt");
    if (!pages || !compte) return;
    const bouton = el("button", { type: "button", class: "lo-suite-btn", "aria-expanded": "false", "aria-controls": "lo-suite-liste", texte: "Lire tous les messages à la suite" });
    const liste = el("div", { id: "lo-suite-liste", class: "lo-suite-liste", hidden: true });
    const bloc = el("div", { class: "lo-suite", hidden: true }, bouton, liste);
    pages.after(bloc);

    // Le bouton n'apparaît que s'il y a des messages : le livre l'annonce dans son intertitre.
    const voir = () => {
      const vide = !/\d|^Un /.test(compte.textContent);
      bloc.hidden = vide;
      if (vide) fermer();
    };
    new MutationObserver(voir).observe(compte, { childList: true, characterData: true, subtree: true });
    voir();

    function fermer() {
      liste.hidden = true;
      bouton.setAttribute("aria-expanded", "false");
      bouton.textContent = "Lire tous les messages à la suite";
    }
    async function ouvrir() {
      bouton.setAttribute("aria-expanded", "true");
      bouton.textContent = "Replier la liste";
      liste.hidden = false;
      if (!liste.childElementCount) liste.replaceChildren(el("p", { class: "lo-suite-note", role: "status", texte: "Chargement des messages…" }));
      let messages;
      try {
        const r = await fetch(API, { cache: "no-store" });
        if (!r.ok) throw new Error(String(r.status));
        const j = await r.json();
        messages = Array.isArray(j) ? j : Array.isArray(j.messages) ? j.messages : [];
      } catch {
        liste.replaceChildren(el("p", { class: "lo-suite-note", role: "status", texte: "Les messages ne peuvent pas être affichés pour le moment. Réessayez dans quelques instants." }));
        return;
      }
      if (!messages.length) {
        liste.replaceChildren(el("p", { class: "lo-suite-note", texte: "Aucun message publié pour le moment." }));
        return;
      }
      liste.replaceChildren(...[
        messages.length > 1 && el("p", { class: "lo-suite-note", texte: "Du plus récent au plus ancien." }),
        ...messages.map((m) => {
          const meta = [m.lien, m.date ? dateLongue(m.date) : ""].filter(Boolean).join(", ");
          return el("article", { class: "lo-suite-msg" },
            el("p", { class: "lo-suite-texte", texte: String(m.message || "") }),
            el("p", { class: "lo-suite-sig", texte: String(m.nom || "") }),
            meta && el("p", { class: "lo-suite-meta", texte: meta }));
        })].filter(Boolean));
    }
    bouton.addEventListener("click", () => (liste.hidden ? ouvrir() : fermer()));
    // Quand le livre se recharge (un message vient de paraître ou d'être retiré), la liste ouverte suit.
    new MutationObserver(() => { if (!liste.hidden && !bloc.hidden) ouvrir(); }).observe(pages, { childList: true });
  }

  // ---------- Comment tourner les pages ----------
  // Une phrase au-dessus du livre, et le coin de la page qui se soulève une fois quand le livre
  // arrive à l'écran. La phrase s'efface dès que le visiteur a tourné une page.
  function modeEmploi() {
    const pages = document.getElementById("lo-l");
    if (!pages) return;
    const tactile = matchMedia("(pointer: coarse)").matches;
    const calme = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const aide = el("p", { class: "lo-aide", hidden: true, texte: tactile
      ? "Tournez les pages du doigt, comme dans un livre."
      : "Cliquez sur le bord d'une page pour la tourner." });
    pages.before(aide);

    let compris = false, montre = false, guet = null;
    const soulever = (vue) => {
      montre = true;
      vue.classList.add("lo-geste", "coin-d");
      setTimeout(() => vue.classList.remove("coin-d"), 1500);
      setTimeout(() => vue.classList.remove("lo-geste"), 2300);
    };
    const suivre = () => {
      const suivante = document.getElementById("lo-suiv"), position = document.getElementById("lo-pos");
      const page = Number((position?.textContent.match(/\d+/) || [])[0] || 1);
      if (page > 1) compris = true;
      // Rien à expliquer tant que le livre n'a qu'une page à montrer.
      if (aide.hidden && !compris && suivante && !suivante.disabled) aide.hidden = false;
      aide.classList.toggle("lo-aide-lue", compris);
      const vue = pages.querySelector(".l-vue");
      guet?.disconnect();
      if (!vue || aide.hidden || compris || montre || calme) return;
      guet = new IntersectionObserver((e) => {
        if (!e.some((x) => x.isIntersecting)) return;
        guet.disconnect();
        setTimeout(() => { if (!compris && !montre && vue.isConnected) soulever(vue); }, 600);
      }, { threshold: 0.6 });
      guet.observe(vue);
    };
    // La position (« Page 2 sur 9 ») change à chaque page tournée, et le livre se redessine quand un message paraît.
    new MutationObserver((m) => {
      if (m.some((x) => x.target === pages || x.target.id === "lo-pos" || x.target.parentNode?.id === "lo-pos")) suivre();
    }).observe(pages, { childList: true, characterData: true, subtree: true });
    suivre();
  }

  // Après le chargement du livre (ce fichier passe avant lui).
  document.addEventListener("DOMContentLoaded", () => {
    const livre = document.getElementById("livre-or-livre");
    if (!livre) return;
    if (!livre.classList.contains("livre-or")) {
      livre.replaceChildren(el("p", { class: "panne-section", texte: "Le livre d'or n'a pas pu s'afficher. Rechargez la page pour réessayer." }));
      return;
    }
    try { partage(); } catch (err) { console.error("Livre d'or, partage :", err); }
    try { modeEmploi(); } catch (err) { console.error("Livre d'or, mode d'emploi :", err); }
    try { suite(livre); } catch (err) { console.error("Livre d'or, lecture à la suite :", err); }
  });
})();
