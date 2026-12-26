// La salle graphisme : l'atelier et son ruban de papier. Le décor et la lumière viennent de Blender (blender/atelier.py) ;
// ici le ruban est une vraie surface 3D qui ondule. Il fait partie du décor : les créations se regardent dans la galerie (galerie.js).
export async function creerAtelier({ THREE, APP, MOBILE, gsap, tex, couche, uAsp, uGros }) {
  const base = `plaques/${APP}-atelier`;
  const J = await fetch(base + '.json').then(r => r.json());
  const charge = nom => new Promise((ok, non) => tex.load(nom, t => { t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; ok(t); }, undefined, non));
  const [tFond, tRuban] = await Promise.all([charge(base + '.webp'), charge(base + '-ruban.webp')]);
  const fond = couche(tFond), [oeil, vise, fov] = J.cam;
  const cam = new THREE.PerspectiveCamera(fov, 1, .1, 80); cam.position.set(...oeil); cam.lookAt(...vise); cam.updateMatrixWorld();
  const scene = new THREE.Scene();

  /* le ruban, repris point par point de Blender */
  const [ni, nj] = J.ruban.n, S = J.ruban.s, g = new THREE.BufferGeometry(), idx = [], lat = [], cen = [], uv = [];
  for (let i = 0; i < ni; i++) for (let j = 0; j < nj; j++) {
    lat.push(...J.ruban.l.slice(i * 3, i * 3 + 3)); uv.push(S[i], j / (nj - 1));
    const m = (i * nj + (nj - 1) / 2) * 3; cen.push(J.ruban.p[m], J.ruban.p[m + 1], J.ruban.p[m + 2]);
    if (i < ni - 1 && j < nj - 1) { const a = i * nj + j; idx.push(a, a + nj, a + 1, a + 1, a + nj, a + nj + 1); }
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(J.ruban.p, 3)); g.setAttribute('aLat', new THREE.Float32BufferAttribute(lat, 3));
  g.setAttribute('aCen', new THREE.Float32BufferAttribute(cen, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  const camImage = new THREE.PerspectiveCamera(fov, J.rapport, .1, 80); camImage.position.copy(cam.position); camImage.quaternion.copy(cam.quaternion); camImage.updateMatrixWorld(); camImage.updateProjectionMatrix();
  const u = { uMap: { value: tRuban }, uImage: { value: new THREE.Matrix4().multiplyMatrices(camImage.projectionMatrix, camImage.matrixWorldInverse) }, uTemps: { value: 0 }, uAmp: { value: 0 }, uForce: { value: 1 }, uDoigt: { value: -99 }, uDoigtF: { value: 0 } };
  const ruban = new THREE.Mesh(g, new THREE.ShaderMaterial({
    side: THREE.DoubleSide, transparent: true, uniforms: u,
    vertexShader: `attribute vec3 aLat, aCen; uniform mat4 uImage; uniform float uTemps, uAmp, uDoigt, uDoigtF; varying vec4 vI; varying vec2 vUv; varying float vO;
      void main(){ vUv = uv; float s = uv.x, k = smoothstep(.2, 2.6, s) * uAmp, h = uv.y - .5;
        float a = s * 1.05 - uTemps * .75, b = s * 2.2 - uTemps * 1.25 + h * 1.6;
        float o = (.075 * sin(a) + .030 * sin(b)) * k + .10 * uDoigtF * exp(-pow((s - uDoigt) / .75, 2.)) * k; vO = (.075 * cos(a) + .05 * cos(b)) * k;
        vec3 p = position + aLat * o + vec3(0., .028 * sin(s * .8 - uTemps * .6) * k, 0.);
        vI = uImage * vec4(mix(aCen, position, .985), 1.); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`,
    fragmentShader: `uniform sampler2D uMap; uniform float uForce; varying vec4 vI; varying vec2 vUv; varying float vO;
      void main(){ vec2 q = vI.xy / vI.w * .5 + .5; vec3 c = texture2D(uMap, clamp(q, 0., 1.)).rgb * (1. + vO * 1.1);
        c *= uForce;
        float bord = min(vUv.y, 1. - vUv.y); float a = smoothstep(0., fwidth(vUv.y) * 1.4, bord);
        gl_FragColor = vec4(c, a);
        #include <colorspace_fragment>
      }`
  }));
  ruban.frustumCulled = false; scene.add(ruban);

  const ray = new THREE.Raycaster(), proj = new THREE.Matrix4(); let decal = 0, vise_ = 0, large = 1, touche = false, glisse = 0;
  const maxi = () => Math.max(0, .5 - Math.min(1, uAsp.value) / 2);
  function cadrer() {          // décale l'image de côté sans la déformer : la caméra regarde plus à gauche ou plus à droite
    decal = Math.max(-maxi(), Math.min(maxi(), decal)); fond.userData.u.uDec.value = decal;
    cam.updateProjectionMatrix(); cam.projectionMatrix.elements[8] += 2 * decal / uAsp.value; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  }
  const T = {
    J, u, cam,
    get decal() { return decal; }, set decal(v) { decal = v; glisse = 0; },
    taille(l, h) { large = l; cam.aspect = l / h; cadrer(); },
    entrer() { decal = 0; glisse = 0; T.doux = false; gsap.killTweensOf(u.uAmp); gsap.to(u.uAmp, { value: 1, duration: 2.6, ease: 'power1.inOut' });
      if (MOBILE) { const o = { d: 0 }; T.glissement = gsap.to(o, { d: -maxi() * .72, delay: .7, duration: 2.2, ease: 'power2.inOut', onUpdate: () => { decal = o.d; } }); } },
    // avant de repartir : le papier s'immobilise, le cadre revient au centre
    calmer() { T.glissement && T.glissement.kill(); T.effleurer(false); const o = { d: decal }; glisse = 0; T.doux = false; gsap.killTweensOf(u.uAmp); gsap.to(u.uAmp, { value: 0, duration: .6 }); return gsap.to(o, { d: 0, duration: .6, ease: 'power2.inOut', onUpdate: () => { decal = o.d; } }).then(() => {}); },
    glisser(dx) { T.glissement && T.glissement.kill(); T.doux = false; const d = -dx / large * uAsp.value; decal += d; glisse = d; },
    suivre(x) { if (!MOBILE && !(T.glissement && T.glissement.isActive())) { vise_ = x * maxi() * .85; T.doux = true; } },
    viser(pt) { ray.setFromCamera(pt, cam); const h = ray.intersectObject(ruban, false)[0]; if (h) u.uDoigt.value = h.uv.x; return !!h; },
    // le papier se soulève un peu sous la souris
    effleurer(oui) { if (oui === touche) return; touche = oui; gsap.to(u.uDoigtF, { value: oui ? 1 : 0, duration: .8, overwrite: true }); },
    dessiner(renderer, coucheCam, force, dt, t) {
      if (T.doux) decal += (vise_ - decal) * Math.min(1, dt * 2.2); else if (Math.abs(glisse) > 1e-5 && !T.tenu) { decal += glisse; glisse *= Math.pow(.92, dt * 60); }
      cadrer(); u.uTemps.value = t; u.uForce.value = force; fond.userData.u.uForce.value = force;
      renderer.render(fond, coucheCam); renderer.clearDepth(); renderer.render(scene, cam);
    }
  };
  return T;
}
