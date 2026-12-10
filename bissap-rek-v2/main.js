/* Bissap Rek — interactions sobres : apparitions, filets dorés, gravures,
   menu mobile, carte cliquable, formulaire de réservation. */
(function () {
  'use strict';

  var racine = document.documentElement;
  racine.classList.add('js');
  var mouvementReduit = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var NS = 'http://www.w3.org/2000/svg';
  var aIO = 'IntersectionObserver' in window;

  function surVisible(elements, rappel, options) {
    if (!aIO) { elements.forEach(function (el) { rappel(el); }); return; }
    var obs = new IntersectionObserver(function (entrees) {
      var lot = 0;
      entrees.forEach(function (e) {
        if (e.isIntersecting) { rappel(e.target, lot++); obs.unobserve(e.target); }
      });
    }, options || { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
    elements.forEach(function (el) { obs.observe(el); });
  }

  /* ---------- En-tête ---------- */
  var entete = document.getElementById('entete');
  function majEntete() { entete.classList.toggle('defile', window.scrollY > 8); }
  window.addEventListener('scroll', majEntete, { passive: true });
  majEntete();

  /* ---------- Menu mobile ---------- */
  var boutonMenu = document.querySelector('.menu-bouton');
  var menu = document.getElementById('menu-mobile');
  var texteMenu = boutonMenu.querySelector('.menu-bouton__texte');
  var minuterieMenu;

  function ouvrirMenu() {
    clearTimeout(minuterieMenu);
    menu.hidden = false;
    requestAnimationFrame(function () { menu.classList.add('ouvert'); });
    boutonMenu.setAttribute('aria-expanded', 'true');
    texteMenu.textContent = 'Fermer';
    document.body.style.overflow = 'hidden';
    var premier = menu.querySelector('a');
    if (premier) premier.focus({ preventScroll: true });
  }
  function fermerMenu(rendreFocus) {
    if (menu.hidden) return;
    menu.classList.remove('ouvert');
    boutonMenu.setAttribute('aria-expanded', 'false');
    texteMenu.textContent = 'Menu';
    document.body.style.overflow = '';
    minuterieMenu = setTimeout(function () { menu.hidden = true; }, mouvementReduit ? 0 : 350);
    if (rendreFocus) boutonMenu.focus();
  }
  boutonMenu.addEventListener('click', function () {
    if (boutonMenu.getAttribute('aria-expanded') === 'true') fermerMenu(true); else ouvrirMenu();
  });
  menu.addEventListener('click', function (e) { if (e.target.closest('a')) fermerMenu(false); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && boutonMenu.getAttribute('aria-expanded') === 'true') fermerMenu(true);
  });
  window.matchMedia('(min-width: 1024px)').addEventListener('change', function (m) { if (m.matches) fermerMenu(false); });

  /* ---------- Apparitions au défilement ---------- */
  surVisible(Array.prototype.slice.call(document.querySelectorAll('.reveal')), function (el, rang) {
    if (rang && !mouvementReduit) el.style.transitionDelay = Math.min(rang * 90, 360) + 'ms';
    el.classList.add('visible');
  });

  /* ---------- Cadres à double filet doré ---------- */
  var COIN = 'M26 .5H6.5Q.5 .5 .5 6.5V26M26 4.5H10.5V10.5H4.5V26' +
    'M12.5 12.5C18.5 13.3 23.3 18.1 24.4 24.4C18.1 23.3 13.3 18.5 12.5 12.5Z' +
    'M14.8 8.6C19.8 8.4 23.6 10.6 23.2 14C23 15.8 21 16.2 20.2 14.8' +
    'M8.6 14.8C8.4 19.8 10.6 23.6 14 23.2C15.8 23 16.2 21 14.8 20.2';

  function creer(nom, attributs) {
    var el = document.createElementNS(NS, nom);
    for (var cle in attributs) el.setAttribute(cle, attributs[cle]);
    return el;
  }

  function dessinerCadre(cadre) {
    var l = cadre.offsetWidth, h = cadre.offsetHeight;
    if (!l || !h) return;
    if (cadre._taille === l + 'x' + h) return;
    cadre._taille = l + 'x' + h;
    var ancien = cadre.querySelector(':scope > .cadre__svg');
    if (ancien) ancien.remove();
    var svg = creer('svg', { 'class': 'cadre__svg', viewBox: '0 0 ' + l + ' ' + h, 'aria-hidden': 'true', focusable: 'false' });
    var m = 26;
    [[0.5, 1], [4.5, 0.5]].forEach(function (f) {
      var a = f[0];
      svg.appendChild(creer('path', {
        'class': 'cadre__filet', 'stroke-width': f[1], pathLength: 1,
        d: 'M' + m + ' ' + a + 'H' + (l - m) + 'M' + (l - a) + ' ' + m + 'V' + (h - m) +
           'M' + (l - m) + ' ' + (h - a) + 'H' + m + 'M' + a + ' ' + (h - m) + 'V' + m
      }));
    });
    [[0, 0, 1, 1], [l, 0, -1, 1], [l, h, -1, -1], [0, h, 1, -1]].forEach(function (c) {
      svg.appendChild(creer('path', { 'class': 'cadre__coin', d: COIN, transform: 'translate(' + c[0] + ' ' + c[1] + ') scale(' + c[2] + ' ' + c[3] + ')' }));
      svg.appendChild(creer('circle', { 'class': 'cadre__point', cx: c[0] + c[2] * 6.5, cy: c[1] + c[3] * 6.5, r: 1.3 }));
    });
    cadre.appendChild(svg);
    cadre.classList.add('cadre--svg');
  }

  var cadres = Array.prototype.slice.call(document.querySelectorAll('.cadre'));
  cadres.forEach(dessinerCadre);
  if ('ResizeObserver' in window) {
    var ro = new ResizeObserver(function (entrees) { entrees.forEach(function (e) { dessinerCadre(e.target); }); });
    cadres.forEach(function (c) { ro.observe(c); });
  }
  surVisible(cadres, function (c) { c.classList.add('trace'); }, { threshold: 0.2 });

  /* ---------- Gravures : insérées dans la page, puis dessinées trait par trait ---------- */
  var cacheGravures = {};
  function chargerGravure(url) {
    if (!cacheGravures[url]) {
      cacheGravures[url] = fetch(url).then(function (r) {
        if (!r.ok) throw new Error('gravure');
        return r.text();
      });
    }
    return cacheGravures[url];
  }

  function preparerTraits(svg) {
    var ic = 0, iv = 0, ih = 0;
    Array.prototype.forEach.call(svg.querySelectorAll('path:not(.g-p), circle'), function (t) {
      t.setAttribute('pathLength', '1');
      var delai, duree;
      if (t.classList.contains('g-h')) { delai = 1.05 + ih++ * 0.006; duree = 0.55; }
      else if (t.classList.contains('g-v')) { delai = 0.6 + iv++ * 0.009; duree = 0.75; }
      else { delai = ic++ * 0.045; duree = 1.05; }
      t.style.setProperty('--delai', Math.min(delai, 2.6).toFixed(3) + 's');
      t.style.setProperty('--duree', duree + 's');
    });
  }

  var gravures = Array.prototype.slice.call(document.querySelectorAll('img.gravure'));
  var aTracer = [];
  gravures.forEach(function (img) {
    if (!window.fetch || !window.DOMParser) return;
    img.setAttribute('data-attente', '');
    chargerGravure(img.getAttribute('src')).then(function (texte) {
      var doc = new DOMParser().parseFromString(texte, 'image/svg+xml');
      var svg = doc.documentElement;
      if (!svg || svg.nodeName.toLowerCase() !== 'svg') throw new Error('gravure');
      svg = document.importNode(svg, true);
      var style = svg.querySelector('style');
      if (style) style.remove();
      svg.removeAttribute('role');
      svg.removeAttribute('aria-label');
      svg.setAttribute('aria-hidden', 'true');
      svg.setAttribute('focusable', 'false');
      svg.setAttribute('class', img.className);
      preparerTraits(svg);
      img.replaceWith(svg);
      surVisible([svg], function (s) { s.classList.add('trace'); }, { threshold: 0.3 });
    }).catch(function () { img.removeAttribute('data-attente'); });
  });

  /* ---------- Formulaire : onglets, préremplissage, envoi ---------- */
  var formulaire = document.getElementById('formulaire');
  var blocFormulaire = document.getElementById('reserver');
  var onglets = Array.prototype.slice.call(document.querySelectorAll('.onglet'));
  var champsPro = formulaire.querySelector('.champs-pro');
  var selectProduit = formulaire.elements.produit;
  var statut = formulaire.querySelector('.formulaire__statut');
  var typeActuel = 'particulier';

  function choisirOnglet(type, donnerFocus) {
    typeActuel = type;
    var pro = type === 'professionnel';
    onglets.forEach(function (o) {
      var actif = o.getAttribute('data-type') === type;
      o.setAttribute('aria-selected', actif ? 'true' : 'false');
      o.tabIndex = actif ? 0 : -1;
      if (actif && donnerFocus) o.focus();
    });
    formulaire.setAttribute('aria-labelledby', 'onglet-' + type);
    champsPro.hidden = !pro;
    Array.prototype.forEach.call(champsPro.querySelectorAll('input'), function (i) { i.disabled = !pro; });
    formulaire.elements['type-client'].value = pro ? 'Professionnel' : 'Particulier';
    formulaire.querySelector('.texte-particulier').hidden = pro;
    formulaire.querySelector('.texte-professionnel').hidden = !pro;
  }

  onglets.forEach(function (o, i) {
    o.addEventListener('click', function () { choisirOnglet(o.getAttribute('data-type')); });
    o.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' && e.key !== 'Home' && e.key !== 'End') return;
      e.preventDefault();
      var suivant = e.key === 'Home' ? 0 : e.key === 'End' ? onglets.length - 1 :
        (i + (e.key === 'ArrowRight' ? 1 : -1) + onglets.length) % onglets.length;
      choisirOnglet(onglets[suivant].getAttribute('data-type'), true);
    });
  });

  function allerAuFormulaire(champ) {
    blocFormulaire.scrollIntoView({ behavior: mouvementReduit ? 'auto' : 'smooth', block: 'start' });
    if (champ) setTimeout(function () { champ.focus({ preventScroll: true }); }, mouvementReduit ? 0 : 650);
  }

  // Lignes de La Carte : préremplissent le produit
  Array.prototype.forEach.call(document.querySelectorAll('.ligne[data-produit]'), function (ligne) {
    ligne.addEventListener('click', function () {
      choisirOnglet('particulier');
      selectProduit.value = ligne.getAttribute('data-produit');
      selectProduit.closest('.champ').classList.remove('champ--erreur');
      allerAuFormulaire(formulaire.elements.prenom);
    });
  });

  // Liens vers le formulaire (devis professionnel, Cercle Rek)
  Array.prototype.forEach.call(document.querySelectorAll('a[data-onglet], a[data-produit]'), function (lien) {
    lien.addEventListener('click', function () {
      if (lien.hasAttribute('data-onglet')) {
        choisirOnglet(lien.getAttribute('data-onglet'));
        if (lien.getAttribute('data-onglet') === 'professionnel') {
          selectProduit.value = 'Devis ou plusieurs produits';
        }
      }
      if (lien.hasAttribute('data-produit')) {
        choisirOnglet('particulier');
        selectProduit.value = lien.getAttribute('data-produit');
      }
    });
  });

  // Date souhaitée : pas avant aujourd’hui
  var champDate = formulaire.elements['date-souhaitee'];
  if (champDate) {
    var j = new Date();
    champDate.min = j.getFullYear() + '-' + String(j.getMonth() + 1).padStart(2, '0') + '-' + String(j.getDate()).padStart(2, '0');
  }

  Array.prototype.forEach.call(formulaire.querySelectorAll('input, select, textarea'), function (c) {
    c.addEventListener('input', function () {
      var bloc = c.closest('.champ');
      if (bloc && c.validity.valid) bloc.classList.remove('champ--erreur');
    });
  });

  formulaire.addEventListener('submit', function (e) {
    e.preventDefault();
    var invalides = Array.prototype.filter.call(formulaire.querySelectorAll('input, select, textarea'), function (c) {
      return !c.disabled && c.type !== 'hidden' && !c.closest('.piege') && !c.validity.valid;
    });
    Array.prototype.forEach.call(formulaire.querySelectorAll('.champ'), function (b) { b.classList.remove('champ--erreur'); });
    if (invalides.length) {
      invalides.forEach(function (c) { c.closest('.champ').classList.add('champ--erreur'); });
      statut.textContent = 'Merci de compléter les champs indiqués en rouge.';
      invalides[0].focus();
      return;
    }
    var bouton = formulaire.querySelector('[type="submit"]');
    bouton.disabled = true;
    statut.textContent = 'Envoi en cours…';
    var donnees = new URLSearchParams(new FormData(formulaire)).toString();
    fetch('/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: donnees
    }).then(function (r) {
      if (!r.ok) throw new Error('envoi');
      formulaire.reset();
      choisirOnglet(typeActuel);
      statut.textContent = 'Merci ! Votre demande est bien envoyée. Nous vous recontactons sous 24 h.';
    }).catch(function () {
      statut.textContent = 'L’envoi n’a pas abouti. Vous pouvez réessayer, ou nous écrire sur WhatsApp au 07 82 68 28 49.';
    }).then(function () { bouton.disabled = false; });
  });

  /* ---------- Avis : pastilles du défilement mobile ---------- */
  var defilement = document.querySelector('.avis__defilement');
  var pastilles = document.querySelectorAll('.avis__pastilles span');
  if (defilement && pastilles.length) {
    var cartes = defilement.querySelectorAll('.note');
    defilement.addEventListener('scroll', function () {
      var centre = defilement.scrollLeft + defilement.clientWidth / 2;
      var proche = 0, ecart = Infinity;
      Array.prototype.forEach.call(cartes, function (c, i) {
        var d = Math.abs(c.offsetLeft + c.offsetWidth / 2 - centre);
        if (d < ecart) { ecart = d; proche = i; }
      });
      Array.prototype.forEach.call(pastilles, function (p, i) { p.classList.toggle('actif', i === proche); });
    }, { passive: true });
  }

  /* ---------- Barre d’accès rapide (mobile) ---------- */
  var barre = document.querySelector('.barre-mobile');
  if (barre && aIO) {
    var etat = { accueil: true, contact: false };
    var obsBarre = new IntersectionObserver(function (entrees) {
      entrees.forEach(function (e) { etat[e.target.id] = e.isIntersecting; });
      barre.classList.toggle('visible', !etat.accueil && !etat.contact);
    }, { threshold: 0 });
    obsBarre.observe(document.getElementById('accueil'));
    obsBarre.observe(document.getElementById('contact'));
  }
})();
