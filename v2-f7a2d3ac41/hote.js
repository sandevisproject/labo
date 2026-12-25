// Celui qui accueille : une silhouette en points assise au pied du λ (blender/accueil_corps.py).
// Il respire, suit la souris des yeux, et propose la visite. Ses phrases sont dans accueil.json.
import { creerPoints } from './points.js?v=1225b';
export async function creerHote({ THREE, APP, MOBILE, camera, boite, esc, agir }) {
  const base = `plaques/${APP}-accueil-points`;
  const [infos, brut, D] = await Promise.all([fetch(base + '.json').then(r => r.json()), fetch(base + '.bin').then(r => r.arrayBuffer()), fetch('accueil.json').then(r => r.json())]);
  const nuage = creerPoints({ THREE, infos, brut, MOBILE }), { u } = nuage, scene = new THREE.Scene(); scene.add(nuage.points);
  const cou = new THREE.Vector3(...infos.cou), tete = cou.clone().add(new THREE.Vector3(.02, .16, .08)), v = new THREE.Vector3(); u.uCou.value.copy(cou); u.uFond.value = .42; u.uPeu.value = MOBILE ? .5 : .72;
  const dit = boite.querySelector('.parole-dit'), rep = boite.querySelector('.parole-reponses');
  let voix = 0, x = 0, y = 0, present = false, etape = '';

  function dire(nom, viser) {
    const e = D[nom], tel = innerWidth <= innerHeight; etape = nom; let i = 0;
    dit.innerHTML = (tel && e.dit_tel || e.dit).map(l => `<span class="ligne">${l.split(' ').map(m => `<span class="mot" style="--i:${i++}">${esc(m)}</span>`).join(' ')}</span>`).join(' ');
    rep.innerHTML = e.reponses.map((r, j) => tel && r.ordi ? '' : `<button type="button" class="reponse${r.fort ? ' forte' : ''}" data-j="${j}" style="--i:${i + 3 + j * 2}"><span>${esc(r.texte)}</span></button>`).join('');
    voix = 1; setTimeout(() => { voix = 0; }, i * 70 + 300); H.placer(); if (viser) rep.firstChild.focus({ preventScroll: true });
  }
  rep.addEventListener('click', e => { const b = e.target.closest('[data-j]'); if (!b) return; const r = D[etape].reponses[b.dataset.j]; if (r.vers) dire(r.vers, true); else agir(r); });

  const H = {
    u, dire, get etape() { return etape; },
    taille(h, ratio) { nuage.taille(h, ratio); H.placer(); },
    // la conversation se tient à côté de sa tête ; sur téléphone elle est en bas, sous le nom
    placer() {
      if (innerWidth <= innerHeight) { boite.style.left = boite.style.top = ''; return; }
      v.copy(tete).project(camera); const px = (v.x + 1) / 2 * innerWidth, py = (1 - v.y) / 2 * innerHeight, l = boite.offsetWidth, h = boite.offsetHeight;
      boite.style.left = Math.min(innerWidth - l - innerWidth * .034, px + Math.max(innerHeight < 480 ? 90 : 150, innerHeight * .25)) + 'px'; boite.style.top = Math.min(innerHeight - h - Math.max(20, innerHeight * .04), py - 26) + 'px';
    },
    touche(pt) { v.copy(tete).project(camera); const dx = (pt.x - v.x) * camera.aspect, dy = pt.y - v.y; return present && u.uForme.value > .6 && Math.abs(dx) < .17 && dy < .09 && dy > -.52; },
    dessiner(renderer, la, pointeur, dt, t, sombre) {
      present = la; if (!la && u.uForme.value < .01) return;
      const suit = pointeur.x < 5; v.copy(tete).project(camera);
      const bx = suit ? Math.max(-.42, Math.min(.42, (pointeur.x - v.x) * .5)) : .16 * Math.sin(t * .37) + .08 * Math.sin(t * .91), by = suit ? Math.max(-.16, Math.min(.2, (pointeur.y - v.y) * .16)) : .03 * Math.sin(t * .53);
      x += (bx - x) * Math.min(1, dt * 3); y += (by - y) * Math.min(1, dt * 3); u.uTete.value.set(x, y + voix * .022 * Math.sin(t * 7)); u.uVoix.value += (voix - u.uVoix.value) * Math.min(1, dt * 5);
      nuage.vivre(la, dt, t, sombre * (MOBILE ? 1 : 1.34)); renderer.clearDepth(); renderer.render(scene, camera);
    }
  };
  return H;
}
