// La salle communication et management : un bureau face à une grande fenêtre (blender/bureau.py).
// Ce qui vit ici : la silhouette en points, le jardin qui bouge derrière la vitre, les noms posés sur les objets.
// Les missions se changent dans missions.json, sans refaire d'image.
import { creerPoints } from './points.js?v=1226b';
export async function creerBureau({ THREE, APP, MOBILE, gsap, uAsp, uGros, boite, missions }) {
  const base = `plaques/${APP}-bureau`, json = f => fetch(f).then(r => r.json()), tex = new THREE.TextureLoader();
  const image = f => new Promise((ok, non) => tex.load(f, t => { t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; ok(t); }, undefined, non));
  const [J, infos, brut, fixe, masque] = await Promise.all([json(base + '.json'), json(base + '-points.json'), fetch(base + '-points.bin').then(r => r.arrayBuffer()), image(base + '.webp'), image(base + '-masque.webp')]);
  const cam = new THREE.PerspectiveCamera(J.cam[2], 1, .1, 60); cam.position.set(...J.cam[0]); cam.lookAt(...J.cam[1]); cam.updateMatrixWorld();
  const nuage = creerPoints({ THREE, infos, brut, MOBILE }), scenePoints = new THREE.Scene(); scenePoints.add(nuage.points);
  const u = { uMap: { value: fixe }, uMasque: { value: masque }, uAsp, uGros, uT: { value: 0 }, uForce: { value: 1 }, uC: { value: new THREE.Vector4(0, 0, 1, 1) }, uK: { value: 0 } };
  const scene = new THREE.Scene(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: u,
    vertexShader: 'varying vec2 vUv, vE; uniform float uAsp, uGros; void main(){ vE = uv; vUv = vec2(.5 + (uv.x - .5) * uAsp, .5 + (uv.y - .5) / uGros); gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `varying vec2 vUv, vE; uniform sampler2D uMap, uMasque; uniform float uForce, uK, uT, uAsp; uniform vec4 uC;
      void main(){
        vec2 q = clamp(vUv, .002, .998); float j = texture2D(uMasque, q).r;
        // le vent dans le jardin : seulement derrière la vitre, sans jamais tirer sur ce qui est devant
        vec2 vent = vec2(sin(q.x * 31. + q.y * 17. + uT * .9) + .6 * sin(q.x * 73. - q.y * 41. + uT * 1.7), .5 * sin(q.x * 47. + uT * 1.2)) * vec2(.0011, .0014) * (.4 + .6 * sin(uT * .31 + q.x * 5.));
        vec2 d = q + vent * j; d = mix(q, d, smoothstep(.6, 1., texture2D(uMasque, d).r));
        vec2 hb = max(max(-vUv, vUv - 1.), 0.); vec3 c = texture2D(uMap, d).rgb * (1. - smoothstep(0., .05, max(hb.x, hb.y)));
        float r = length((vE - uC.xy) / uC.zw); c *= mix(1., mix(1.25, .50, smoothstep(.75, 1.7, r)), uK);      // l'objet choisi reste éclairé
        gl_FragColor = vec4(c * uForce, 1.); }` })); quad.frustumCulled = false; scene.add(quad);

  /* les noms : un fil part de chaque objet */
  const noms = [...missions.communication.map(m => ({ ...m, com: true })), missions.management].map((m, i) => {
    const e = document.createElement(m.com ? 'button' : 'p'); if (m.com) e.type = 'button'; e.className = 'fil' + (m.com ? '' : ' muet'); e.style.setProperty('--i', i);
    const s = document.createElement('span'); s.textContent = m.nom; e.append(s); boite.append(e); return { m, e, o: J.objets[m.objet] };
  });
  let choisi = null, forme = false; const v = new THREE.Vector3();
  const ecran = p => { v.set(...p).project(cam); return [(v.x + 1) / 2, (v.y + 1) / 2]; };
  function choisir(n) {
    if (n === choisi) return; choisi = n; noms.forEach(o => o.e.classList.toggle('choisi', o === n));
    if (n) { const [p, l] = n.o, c = ecran([p[0], p[1] - l * .45, p[2]]), b = ecran([p[0] + l, p[1] - l * .45, p[2]]), r = Math.abs(b[0] - c[0]); u.uC.value.set(c[0], c[1], r, r * cam.aspect); }
    gsap.to(u.uK, { value: n ? 1 : 0, duration: .5, overwrite: true });
  }
  for (const n of noms) if (n.m.com) {
    n.e.onpointerenter = e => { if (e.pointerType === 'mouse') choisir(n); }; n.e.onpointerleave = e => { if (e.pointerType === 'mouse') choisir(null); };
    n.e.onfocus = () => { if (n.e.matches(':focus-visible')) choisir(n); }; n.e.onblur = () => choisir(null); n.e.onclick = e => choisir(choisi === n && e.pointerType === 'touch' ? null : n);
  }
  return {
    cam, u, noms, choisir, nuage,
    taille(l, h, ratioPixels) {
      cam.aspect = l / h; cam.updateProjectionMatrix(); nuage.taille(h * cam.zoom, ratioPixels);
      // les noms montent en escalier vers la droite, texte à gauche du fil : aucun fil ne traverse un nom
      // un nom trop long pour la place qui reste à gauche de son fil est écrit un peu plus petit, tous de la même taille
      noms.forEach(n => { n.e.style.fontSize = ''; }); const bord = parseFloat(getComputedStyle(boite.parentElement.querySelector('.reels-texte')).left) || 18, serre = Math.min(1, ...noms.map(n => (ecran(n.o[0])[0] * l - bord) / n.e.offsetWidth)); if (serre < 1) noms.forEach(n => { n.e.style.fontSize = Math.max(15, parseFloat(getComputedStyle(n.e).fontSize) * serre) + 'px'; });
      const places = noms.map(n => ecran(n.o[0])), haut = Math.min(...places.map(p => 1 - p[1])) * h;
      // l'escalier se resserre s'il touchait le menu
      const lig = noms[0].e.firstChild.offsetHeight, libre = haut - 66 - lig, pied = Math.min(h * (MOBILE ? .11 : .14), Math.max(h * .02, libre - (noms.length - 1) * lig * 1.35)), marche = Math.min(lig * 1.35, Math.max(lig, (libre - pied) / (noms.length - 1)));
      noms.forEach((n, i) => { const [x, y] = places[i], top = (1 - y) * h; n.e.style.left = `${x * l}px`; n.e.style.top = `${top}px`; n.e.style.setProperty('--h', `${top - haut + pied + i * marche}px`); });
      const c = choisi; choisi = null; if (c) choisir(c);
    },
    entrer() { forme = true; }, sortir() { forme = false; choisir(null); },
    dessiner(renderer, camera, force, dt, t) { u.uForce.value = force; u.uT.value = t; renderer.render(scene, camera); nuage.vivre(forme, dt, t, force * (1 - .35 * u.uK.value)); renderer.render(scenePoints, cam); }
  };
}
