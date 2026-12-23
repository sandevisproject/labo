// Les cinq besoins en volume, à peine gonflés : cover, photo, affiche, dossier de presse, graphisme. Modèles faits dans Blender (blender/objets.py), deux couleurs, le crème et l'orange.
// Ils tournent en rond et passent les uns devant les autres ; chacun arrive devant quand on dit son nom, et le nom le suit.
export function creerObjets({ THREE, toile, piste, noms, mobile, modeles }) {
  const R = new THREE.WebGLRenderer({ canvas: toile, alpha: true, antialias: true, powerPreference: 'low-power' });
  R.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75)); R.setClearColor(0, 0); R.toneMapping = THREE.NeutralToneMapping; R.toneMappingExposure = .92;
  R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; 
  const PI = Math.PI, jeter = [];
  /* la lumière : un studio fait de panneaux, qui donne de vrais reflets */
  const studio = new THREE.Scene(); studio.background = new THREE.Color(.045, .045, .05);
  for (const [x, y, z, l, h, f] of [[-4, 3.5, 3, 3.4, 4.4, 9], [5, 1, 1.5, 1.3, 6, 7], [0, 6, -1, 6, 3, 4], [-1, -4, 3, 6, 2, .7], [2, 1, -6, 5, 2.4, 3], [1.5, .5, 7, 5, 5, 1.5]]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(l, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(f, f, f), side: 2 })); p.position.set(x, y, z); p.lookAt(0, 0, 0); studio.add(p); }
  const pm = new THREE.PMREMGenerator(R), env = pm.fromScene(studio, .03); pm.dispose();
  const scene = new THREE.Scene(); scene.environment = env.texture; scene.environmentIntensity = .7;
  const soleil = new THREE.DirectionalLight(0xffffff, 2.1); soleil.position.set(-4, 7, 9.6); soleil.castShadow = true; soleil.shadow.mapSize.setScalar(mobile ? 1024 : 2048); soleil.shadow.radius = 5; soleil.shadow.normalBias = .025; soleil.shadow.bias = -.0015;
  Object.assign(soleil.shadow.camera, { left: -5.2, right: 5.2, top: 4.4, bottom: -4.4, near: 3, far: 22 }); scene.add(soleil);
  const cam = new THREE.PerspectiveCamera(40, 1, 1, 60), RAYON = mobile ? 1.75 : 3.1, PENTE = mobile ? .46 : .19, PAS = PI * 2 / 5; cam.position.set(0, 3, 12); cam.lookAt(0, 0, 0);

  /* deux couleurs, une matière satinée et le verre ; les ombres douces sont calculées d'avance et portées par les sommets */
  const m = (c, r, o = {}) => new THREE.MeshPhysicalMaterial({ color: c, roughness: r, vertexColors: true, clearcoat: .3, clearcoatRoughness: .22, ...o });
  const matieres = [m('#efe8da', .46), m('#f26a14', .42), m('#7a2c04', .08, { clearcoat: 1, clearcoatRoughness: .02 })];
  const lire = (t, T) => { const b = atob(t), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new T(u.buffer); };
  const objets = modeles.map(M => {
    const g = new THREE.BufferGeometry(), a = lire(M.a, Uint8Array), c = new Uint8Array(a.length * 3);
    // le creux garde un peu de la chaleur de l'objet au lieu de virer au gris
    for (let i = 0; i < a.length; i++) { const v = .30 + .70 * a[i] / 255; c[i * 3] = 255 * Math.pow(v, .8); c[i * 3 + 1] = 255 * v; c[i * 3 + 2] = 255 * Math.pow(v, 1.12); }
    g.setAttribute('position', new THREE.BufferAttribute(lire(M.p, Int16Array), 3, true)); g.setAttribute('normal', new THREE.BufferAttribute(lire(M.n, Int8Array), 3, true)); g.setAttribute('color', new THREE.BufferAttribute(c, 3, true)); g.setIndex(new THREE.BufferAttribute(lire(M.f, Uint16Array), 1));
    M.g.forEach(q => g.addGroup(...q)); jeter.push(g); const q = new THREE.Mesh(g, matieres), o = new THREE.Group(); q.scale.setScalar(M.k); q.castShadow = q.receiveShadow = true; o.add(q); o.visible = false; o.userData = { n: -1 }; scene.add(o); return o;
  });
  let marche = 0, avant = 0, phase = 0, vitesse = 0, dits = 0, reste = 0, cadre = '', dire = null, fin = null; const P = new THREE.Vector3();
  const doux = t => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 4), lis = t => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
  function cadrer() {            // la ronde tient toujours dans la place que lui laisse la page
    const T = toile.getBoundingClientRect(), c = piste.getBoundingClientRect(), pr = R.getPixelRatio();
    if (toile.width !== Math.floor(T.width * pr) || toile.height !== Math.floor(T.height * pr)) R.setSize(T.width, T.height, false);
    const l = c.width, h = c.height, cle = l + '/' + h;
    if (cle !== cadre) {         // au plus près, sans que l'objet de devant ni son nom ne sortent
      cadre = cle; cam.clearViewOffset(); cam.aspect = l / h; let mieux = 1e9, vu = 0;
      const poser = (d, y) => { cam.position.set(0, y + Math.sin(PENTE) * d, Math.cos(PENTE) * d); cam.lookAt(0, y, 0); cam.updateMatrixWorld(); cam.updateProjectionMatrix(); }, X = l < 700 ? .98 : .94, B = -1 + 2 * 62 / h;
      const tient = () => P.set(0, -1.3, RAYON).project(cam).y > B && P.set(.8, 1.2, RAYON).project(cam).y < 1 && P.set(0, 1.1, -RAYON).project(cam).y < 1 && P.set(RAYON + .85, 0, RAYON * .35).project(cam).x < X;
      for (let y = -1.6; y <= .8; y += .1) for (let d = RAYON + 2.5; d < Math.min(mieux, 40); d += .1) { poser(d, y); if (tient()) { mieux = d; vu = y; break; } }
      poser(Math.min(mieux, 40), vu);
    }
    // l'image couvre tout l'écran, mais son centre est celui de la place prévue
    cam.setViewOffset(c.width, c.height, T.left - c.left, T.top - c.top, T.width, T.height); cam.updateMatrixWorld(); return T;
  }
  /* tout est préparé d'avance, pour que rien n'accroche au moment d'apparaître */
  cadrer(); objets.forEach(o => { o.visible = true; }); R.compile(scene, cam); R.render(scene, cam); objets.forEach(o => { o.visible = false; }); R.clear();
  function image(ms) {
    marche = requestAnimationFrame(image); const dt = Math.max(0, Math.min(.1, (ms - avant) / 1000 || 0)); avant = ms; const T = cadrer();
    const v = dits < 5 ? 1.12 : .66; vitesse += (v - vitesse) * Math.min(1, dt * 1.6); phase += vitesse * dt;
    while (dits < 5 && phase >= dits * PAS - .95) { objets[dits].userData.n = 0; dire && dire(dits); dits++; }
    if (dits === 5 && fin && (reste -= dt) < 0) { const f = fin; fin = null; f(); }
    objets.forEach((o, i) => {
      const u = o.userData; if (!(o.visible = u.n >= 0)) { noms[i].style.opacity = 0; return; } u.n += dt; const k = doux(u.n / 1.2), a = phase - i * PAS, f = Math.cos(a);
      o.position.set(-Math.sin(a) * RAYON, -.9 * (1 - k) + .05 * Math.sin(u.n * 1.7 + i), f * RAYON); o.rotation.y = -a * 1 - .38 - 2.6 * (1 - k); o.rotation.x = .04; o.scale.setScalar(.2 + .8 * k);
      P.set(o.position.x, -1.36, o.position.z).project(cam); const p = lis((f - (mobile ? .80 : .5)) / (mobile ? .14 : .32)) * lis(u.n / .5);
      noms[i].style.opacity = p.toFixed(3); noms[i].style.transform = `translate(-50%,0) translate(${((P.x + 1) / 2 * T.width).toFixed(1)}px,${((1 - P.y) / 2 * T.height).toFixed(1)}px) scale(${(.72 + .28 * lis((f + .2) / 1.2)).toFixed(3)})`;
    });
    R.render(scene, cam);
  }
  return {
    // lance la ronde : `quand(i)` à chaque nom, puis `apres()` une fois que tout le monde a tourné
    tourner(quand, apres) { dire = quand; fin = apres; phase = -.95; vitesse = 1.12; dits = 0; reste = 5.6; avant = performance.now(); if (!marche) marche = requestAnimationFrame(image); },
    // l'histoire ne se raconte qu'une fois : on rend la mémoire
    jeter() { cancelAnimationFrame(marche); marche = 0; fin = dire = null; jeter.forEach(g => g.dispose()); env.dispose(); R.dispose(); R.forceContextLoss(); }
  };
}
