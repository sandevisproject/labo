// La salle des réels : un plateau de tournage. Le décor vient de Blender (blender/plateau.py) ;
// ici on ajoute ce qui vit : les deux silhouettes en nuage de points et l'image du moniteur de la caméra.
import { creerPoints } from './points.js?v=0102b';
export async function creerPlateau({ THREE, APP, MOBILE, REELS, videosPage, couche, tex }) {
  const base = `plaques/${APP}-`;
  const [infos, brut] = await Promise.all([fetch(base + 'points.json').then(r => r.json()), fetch(base + 'points.bin').then(r => r.arrayBuffer())]);
  const image = nom => { const t = tex.load(`${base}${nom}.webp`); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; return t; };
  const fond = couche(image('plateau'));
  const [oeil, vise, fov] = infos.cam;
  const cam = new THREE.PerspectiveCamera(fov, 1, .1, 60); cam.position.set(...oeil); cam.lookAt(...vise);
  const scene = new THREE.Scene();

  /* le moniteur de la caméra montre la vidéo de la fenêtre regardée (les vidéos vivent dans la page) */
  const quad = c => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([...c[0], ...c[1], ...c[2], ...c[3]], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2)); g.setIndex([0, 3, 2, 0, 2, 1]); return g;
  };
  const vids = {};
  for (const k of ['basic', 'avance']) {
    const v = videosPage[k], t = new THREE.VideoTexture(v); t.colorSpace = THREE.SRGBColorSpace; vids[k] = { v, t, vit: false };
    v.addEventListener('playing', () => { vids[k].vit = true; });
  }
  const moniteur = new THREE.Mesh(quad(infos.moniteur), new THREE.MeshBasicMaterial({ map: vids.basic.t, toneMapped: false, depthTest: false, transparent: true, opacity: 0 }));
  moniteur.userData.k = 'basic'; moniteur.frustumCulled = false; scene.add(moniteur);

  const nuage = creerPoints({ THREE, infos, brut, MOBILE }), { points, u } = nuage; scene.add(points);

  let dedans = false;
  const P = {
    pret: () => { const i = fond.userData.u.uMap.value.image; return !!(i && (i.complete ?? true) && i.width); },
    cam, scene, points, vids, u,
    taille(l, h, ratioPixels) { cam.aspect = l / h; cam.updateProjectionMatrix(); nuage.taille(h * cam.zoom, ratioPixels); },
    entrer() { if (dedans) return; dedans = true; for (const k in vids) vids[k].v.play().catch(() => {}); },
    sortir() { dedans = false; for (const k in vids) vids[k].v.pause(); },
    survoler(k) { moniteur.material.map = vids[k].t; moniteur.userData.k = k; },
    points3D(renderer, forme, dt, t, sombre) {
      nuage.vivre(forme, dt, t, sombre);
      const mm = moniteur.material; mm.opacity += ((vids[moniteur.userData.k].vit ? 1 : 0) - mm.opacity) * Math.min(1, dt * 3); mm.color.setScalar(sombre);
      renderer.render(scene, cam);
    },
    decor(renderer, coucheCam, alpha, sombre) { fond.userData.u.uAlpha.value = alpha; fond.userData.u.uForce.value = sombre; renderer.render(fond, coucheCam); },
    regarder(p, v) { if (p) { cam.position.copy(p); cam.lookAt(v); } else { cam.position.set(...oeil); cam.lookAt(...vise); } }
  };
  return P;
}
