// La galerie de la salle graphisme : les créations flottent devant la salle, qu'on continue de voir. Elle s'ouvre seule à l'arrivée.
// À gauche le menu des créations, à droite toute la planche, ou une création en grand. Tout vient de projets.json.
export function creerGalerie({ projets, artistes = [], estVideo, vignette, esc, calme }) {
  const $ = s => document.querySelector(s), G = $('#galerie'), planche = $('#galPlanche'), menu = $('#galMenu'), vue = $('#galVue'), grande = $('#galImage');
  // une bande par artiste, dans l'ordre de projets.json (« artistes »)
  const groupes = [...new Set([...artistes, ...projets.map(p => p.pour)])].filter(a => projets.some(p => p.pour === a)).map(pour => ({ pour, l: projets.filter(p => p.pour === pour) })), P = groupes.flatMap(g => g.l), n = P.length;
  menu.innerHTML = groupes.map(g => `<h3>${esc(g.pour)}</h3><ul>${g.l.map(p => `<li><button type="button" data-i="${P.indexOf(p)}"><span>${esc(p.titre)}</span></button></li>`).join('')}</ul>`).join('');
  planche.innerHTML = groupes.map(g => `<h3 class="gal-artiste">${esc(g.pour)}</h3>`).join('') + P.map((p, i) => `<button type="button" class="vignette${estVideo(p) ? ' film' : ''}" style="--i:${i}" data-i="${i}" aria-label="${esc(p.titre)}, ${esc(p.pour)}${estVideo(p) ? ', vidéo' : ''}"><img alt="" decoding="async"><span class="vignette-nom" aria-hidden="true">${esc(p.titre)}</span></button>`).join('');
  const cases = [...planche.querySelectorAll('.vignette')], tetes = [...planche.querySelectorAll('.gal-artiste')], noms = [...menu.querySelectorAll('button')];
  let images = null, rapports = P.map(() => 1), choisie = -1, ouverte = false, fin = null, depuis = null;

  // les vignettes ne se chargent qu'en arrivant dans la salle
  const charger = () => images ||= Promise.all(cases.map((c, i) => { const im = c.firstChild; im.src = vignette(P[i]); return im.decode().then(() => { rapports[i] = im.naturalWidth / im.naturalHeight; }, () => {}); })).then(ranger);

  // la planche : une bande par artiste, rien n'est recadré ; sur ordinateur tout tient d'un coup d'œil, à la même hauteur
  function ranger() {
    if (!ouverte) return;
    const W = planche.clientWidth, H = planche.clientHeight, large = matchMedia('(min-width: 900px) and (min-height: 500px)').matches, esp = large ? 14 : 12, bas = large ? 0 : 48, tete = large ? Math.min(40, Math.max(28, H * .06)) : 40, entre = large ? Math.max(8, H * .028) : 18;
    let debut = 0; const bandes = groupes.map(g => { const l = g.l.map((_, k) => debut + k); debut += g.l.length; return l; });
    const couper = (l, h) => { const L = [[]]; let x = 0; for (const i of l) { const w = rapports[i] * h; if (x && x + w > W + .5) { L.push([]); x = 0; } L.at(-1).push(i); x += w + esp; } return L.map(i => ({ i, h })); };
    // téléphone : des rangées pleines ; ordinateur : la plus grande hauteur commune qui fait tout tenir
    const remplir = l => { const total = l.reduce((a, i) => a + rapports[i], 0), nb = Math.max(1, Math.round(total * 170 / W)), L = [[]]; let s = 0; for (const i of l) { if (s + rapports[i] / 2 > total / nb * L.length && L.length < nb && L.at(-1).length) L.push([]); L.at(-1).push(i); s += rapports[i]; } return L.map(i => ({ i, h: Math.min(240, (W - esp * (i.length - 1)) / i.reduce((a, k) => a + rapports[k], 0)) })); };
    let plan;
    if (large) { const haut = p => p.reduce((a, L) => a + tete + L.reduce((b, l) => b + l.h + esp, -esp), entre * (p.length - 1)); let a = 40, b = H; for (let k = 0; k < 22; k++) { const m = (a + b) / 2, large_ = Math.max(...rapports) * m <= W; if (large_ && haut(bandes.map(l => couper(l, m))) <= H) a = m; else b = m; } plan = bandes.map(l => couper(l, a)); }
    else plan = bandes.map(remplir);
    let y = 0;
    plan.forEach((L, g) => { tetes[g].style.top = y + 'px'; y += tete; for (const { i: l, h } of L) { let x = 0; for (const i of l) { const w = rapports[i] * h; Object.assign(cases[i].style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + bas + 'px' }); cases[i].firstChild.style.height = h + 'px'; x += w + esp; } y += h + bas + esp; } y += entre - esp; });
    planche.style.setProperty('--h', y + 'px');
  }
  const marquer = i => { noms.forEach((b, j) => { if (j === i) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); }); };
  const survoler = i => { cases.forEach((c, j) => c.classList.toggle('loin', i >= 0 && j !== i)); if (choisie < 0) noms.forEach((b, j) => b.classList.toggle('vise', j === i)); };

  function voir(i, sens) {
    i = (i + n) % n; const p = P[i], avant = choisie < 0 ? cases[i].firstChild.getBoundingClientRect() : null; choisie = i; survoler(-1); noms.forEach(b => b.classList.remove('vise')); marquer(i);
    G.classList.add('detail'); planche.inert = true; vue.inert = false; vue.scrollTop = 0; G.scrollTop = 0;
    $('#galTitre').textContent = p.titre; $('#galPour').textContent = [p.pour, p.annee].filter(Boolean).join(', '); $('#galTexte').textContent = p.description || '';
    $('#galLien').innerHTML = p.lien ? `<a class="bouton" href="${esc(p.lien.url)}" target="_blank" rel="noopener">${esc(p.lien.texte)}</a>` : '';
    // la vignette tient la place, l'image fine la remplace dès qu'elle est prête
    grande.style.setProperty('--r', rapports[i]); grande.innerHTML = estVideo(p) ? `<video src="${esc(p.media)}" poster="${esc(vignette(p))}" aria-label="${esc(p.titre)}" controls playsinline autoplay></video>` : `<img alt="${esc(p.titre)}" src="${esc(vignette(p))}">`; const im = grande.firstChild;
    if (!estVideo(p)) { const fine = new Image(); fine.src = p.media; fine.decode().then(() => { if (choisie === i) im.src = p.media; }, () => {}); }
    for (const j of [i + 1, i - 1]) { const v = P[(j + n) % n]; if (!estVideo(v)) new Image().src = v.media; }
    if (calme) return;
    const b = im.getBoundingClientRect();
    if (avant && avant.width && b.width) im.animate([{ transformOrigin: '0 0', transform: `translate(${avant.left - b.left}px,${avant.top - b.top}px) scale(${avant.width / b.width},${avant.height / b.height})` }, { transformOrigin: '0 0', transform: 'none' }], { duration: 520, easing: 'cubic-bezier(.3,.7,.1,1)' });
    else im.animate([{ opacity: 0, transform: `translateX(${sens * 28}px)` }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }
  const taire = () => { const v = grande.querySelector('video'); if (v) grande.innerHTML = ''; };      // quitter une vidéo l'arrête
  function toutVoir() { const i = choisie; choisie = -1; taire(); marquer(-1); G.classList.remove('detail'); planche.inert = false; vue.inert = true; ranger(); if (i >= 0) cases[i].focus({ preventScroll: matchMedia('(min-width: 900px) and (min-height: 500px)').matches }); }

  const autres = ['#graphisme', '#scene'].map($), large = matchMedia('(min-width: 900px) and (min-height: 500px)');
  function ouvrir(apres, seule) {
    if (ouverte) return; ouverte = true; fin = apres; depuis = document.activeElement; choisie = -1; marquer(-1); G.classList.remove('detail'); planche.inert = false; vue.inert = true; G.scrollTop = 0;
    G.inert = false; G.classList.add('ouverte'); autres.forEach(a => { a.inert = true; }); ranger(); charger().then(ranger); if (!seule) $('#galFermer').focus({ preventScroll: true });
  }
  function fermer() { if (!ouverte) return; ouverte = false; taire(); G.classList.remove('ouverte'); G.inert = true; autres.forEach(a => { a.inert = false; }); survoler(-1); depuis && depuis.focus && depuis.focus({ preventScroll: true }); fin && fin(); }

  const indice = e => { const b = e.target.closest('[data-i]'); return b ? +b.dataset.i : -1; };
  for (const z of [menu, planche]) { z.addEventListener('click', e => { const i = indice(e); if (i >= 0 && i !== choisie) voir(i, i > choisie ? 1 : -1); }); }
  if (matchMedia('(hover: hover)').matches) for (const z of [menu, planche]) { z.addEventListener('pointerover', e => survoler(choisie < 0 ? indice(e) : -1)); z.addEventListener('pointerleave', () => survoler(-1)); }
  G.addEventListener('click', e => { if (large.matches && [G, planche, vue, grande, G.querySelector('.gal-page')].includes(e.target)) choisie < 0 ? fermer() : toutVoir(); });      // cliquer à côté
  $('#galAvant').onclick = () => voir(choisie - 1, -1); $('#galApres').onclick = () => voir(choisie + 1, 1); $('#galTout').onclick = toutVoir; $('#galFermer').onclick = fermer;
  addEventListener('keydown', e => { if (!ouverte) return; if (e.key === 'Escape') { choisie < 0 ? fermer() : toutVoir(); } if (choisie >= 0 && e.key === 'ArrowRight') voir(choisie + 1, 1); if (choisie >= 0 && e.key === 'ArrowLeft') voir(choisie - 1, -1); });
  let gx = null; vue.addEventListener('touchstart', e => { gx = e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
  vue.addEventListener('touchend', e => { if (!gx) return; const dx = e.changedTouches[0].clientX - gx[0], dy = e.changedTouches[0].clientY - gx[1]; gx = null; if (Math.abs(dx) > 50 && Math.abs(dx) > 1.6 * Math.abs(dy)) voir(choisie + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1); }, { passive: true });
  addEventListener('resize', ranger);
  // à plat et tout visible, la molette peut continuer la visite
  return { ouvrir, fermer, charger, get ouverte() { return ouverte; }, passe(cible) { const m = cible && cible.closest && cible.closest('.gal-menu'); return ouverte && choisie < 0 && large.matches && !(m && m.scrollHeight > m.clientHeight + 1); } };
}
