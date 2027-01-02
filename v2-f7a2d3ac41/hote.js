// Celui qui accueille : une silhouette en points assise au pied du λ (blender/accueil_corps.py).
// Il respire, suit la souris des yeux, et propose la visite. Ses phrases sont dans accueil.json.
import { creerPoints } from './points.js?v=0102a';
export async function creerHote({ THREE, APP, MOBILE, camera, boite, esc, agir }) {
  const base = `plaques/${APP}-accueil-points`;
  const [infos, brut, D] = await Promise.all([fetch(base + '.json').then(r => r.json()), fetch(base + '.bin').then(r => r.arrayBuffer()), fetch('accueil.json').then(r => r.json())]);
  const nuage = creerPoints({ THREE, infos, brut, MOBILE }), { u } = nuage, scene = new THREE.Scene(); scene.add(nuage.points);
  const cou = new THREE.Vector3(...infos.cou), tete = cou.clone().add(new THREE.Vector3(.02, .16, .08)), v = new THREE.Vector3(); u.uCou.value.copy(cou); u.uFond.value = .42; u.uPeu.value = MOBILE ? .5 : .72;
  const dit = boite.querySelector('.parole-dit'), rep = boite.querySelector('.parole-reponses');
  let voix = 0, regard = 0, veille = 0, x = 0, y = 0, present = false, etape = '';

  function dire(nom, viser) {
    const e = D[nom], tel = innerWidth <= innerHeight; etape = nom; let i = 0;
    dit.innerHTML = (tel && e.dit_tel || e.dit).map(l => `<span class="ligne">${l.split(' ').map(m => `<span class="mot" style="--i:${i++}">${esc(m)}</span>`).join(' ')}</span>`).join(' ');
    rep.innerHTML = e.reponses.map((r, j) => tel && r.ordi ? '' : `<button type="button" class="reponse${r.fort ? ' forte' : ''}" data-j="${j}" style="--i:${i + 3 + j * 2}"><span>${esc(r.texte)}${r.fort ? '<svg class="vers" viewBox="0 0 64 24" aria-hidden="true"><path d="M1 12h60M51 3l10 9-10 9"/></svg>' : ''}</span></button>`).join('');
    voix = 1; veille = 0; regard = 0; setTimeout(() => { voix = 0; }, i * 70 + 300); H.placer(); if (viser) rep.firstChild.focus({ preventScroll: true });
  }
  rep.addEventListener('click', e => { const b = e.target.closest('[data-j]'); if (!b) return; const r = D[etape].reponses[b.dataset.j]; if (r.vers) dire(r.vers, true); else agir(r); });
  // de temps en temps, il tourne la tête vers le bouton, qui se repeint : c'est là qu'on clique
  const PREMIER = 2.6, TOUS = 5.5, TIENT = 1.7;
  function appeler(dt) {
    const avant = veille; veille += dt; const b = rep.querySelector('.forte'); if (!b) return;
    const tour = x => x < PREMIER ? -1 : Math.floor((x - PREMIER) / TOUS);
    if (tour(veille) !== tour(avant) && !b.matches(':hover')) { b.classList.add('appel'); regard = TIENT; }
    if (regard > 0 && (regard -= dt) <= 0) b.classList.remove('appel');
  }

  const H = {
    u, dire, get etape() { return etape; },
    taille(h, ratio) { nuage.taille(h, ratio); H.placer(); },
    // la conversation se tient à côté de sa tête ; sur téléphone elle est en bas, sous le nom
    placer() {
      if (innerWidth <= innerHeight) { boite.style.left = boite.style.top = ''; return; }
      v.copy(tete).project(camera); const px = (v.x + 1) / 2 * innerWidth, py = (1 - v.y) / 2 * innerHeight, f = rep.querySelector('.forte span'), h = boite.offsetHeight, l = Math.max(boite.offsetWidth, f ? f.offsetWidth + 2 * parseFloat(getComputedStyle(f).fontSize) : 0);   // le coup de pinceau dépasse du texte : il compte dans la largeur
     
      boite.style.left = Math.min(innerWidth - l - (innerHeight < 480 ? 6 : innerWidth * .034), px + Math.max(innerHeight < 480 ? 90 : 150, innerHeight * .25)) + 'px'; boite.style.top = Math.min(innerHeight - h - Math.max(20, innerHeight * .04), py - 26) + 'px';
    },
    touche(pt) { v.copy(tete).project(camera); const dx = (pt.x - v.x) * camera.aspect, dy = pt.y - v.y; return present && u.uForme.value > .6 && Math.abs(dx) < .17 && dy < .09 && dy > -.52; },
    dessiner(renderer, la, pointeur, dt, t, sombre) {
      present = la; if (la) appeler(dt); if (!la && u.uForme.value < .01) return;
      const suit = pointeur.x < 5; v.copy(tete).project(camera);
      const bx = suit ? Math.max(-.42, Math.min(.42, (pointeur.x - v.x) * .5)) : .16 * Math.sin(t * .37) + .08 * Math.sin(t * .91), by = suit ? Math.max(-.16, Math.min(.2, (pointeur.y - v.y) * .16)) : .03 * Math.sin(t * .53);
      const vise = regard > 0, tel = innerWidth <= innerHeight, cx = vise ? (tel ? 0 : .42) : bx, cy = vise ? -.16 : by;
      x += (cx - x) * Math.min(1, dt * 3); y += (cy - y) * Math.min(1, dt * 3); u.uTete.value.set(x, y + voix * .022 * Math.sin(t * 7)); u.uVoix.value += (voix - u.uVoix.value) * Math.min(1, dt * 5);
      nuage.vivre(la, dt, t, sombre * (MOBILE ? 1 : 1.34)); renderer.clearDepth(); renderer.render(scene, camera);
    }
  };
  return H;
}
