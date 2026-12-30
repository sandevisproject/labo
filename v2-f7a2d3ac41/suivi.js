// L'accompagnement, raconté dans la salle communication : une ligne vibre entre les enceintes, se calme, puis passe par les étapes.
// Les phrases sont dans index.html (section « communication ») et dans missions.json. Racontée une seule fois par visite ; un clic, la molette ou un glissé avance ou recule.
export function creerSuivi({ THREE, cam, missions, esc, partir }) {
  const S = document.querySelector('#communication'), $ = s => S.querySelector(s), liste = missions.communication, boite = $('#etapes'), suite = $('#suite3'), direct = $('#avancer4');
  const lis = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); }, mel = (a, b, k) => a + (b - a) * k;
  const mots = (t, i = 0) => t.split(/\s+/).map(m => `<span class="mot" style="--i:${i++}">${esc(m)}</span>`).join(' ');
  S.querySelectorAll('[data-mots]').forEach(h => { h.innerHTML = mots(h.textContent.trim()); });
  const fin = S.querySelector('.temps.bout');
  for (const m of liste) {
    const e = document.createElement('div'), [a, b, c] = m.dit.split('*'), n = a.trim().split(/\s+/).length; e.className = 'temps etape';
    e.innerHTML = `<h2>${mots(a.trim())} <span class="mot cle" style="--i:${n}"><em>${esc(b)}</em>${esc(c || '')}</span></h2><p style="--i:${n + 5}">${esc(m.detail)}</p>`; fin.before(e);
  }
  const temps = [...S.querySelectorAll('.temps')], DEBUT = temps.length - 1 - liste.length, FIN = temps.length - 1, DUREE = i => i < DEBUT ? 3300 : 4600;
  const noms = liste.map((m, i) => { const b = document.createElement('button'); b.type = 'button'; b.innerHTML = `<span>${esc(m.nom)}</span>`; b.onclick = () => montrer(DEBUT + i, true); boite.append(b); return b; });
  let n = -1, minuteur = 0, deja = false, calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function montrer(i, arret = false) {
    clearTimeout(minuteur); n = i; const e = i - DEBUT; if (i === FIN) deja = true;
    temps.forEach((t, j) => t.classList.toggle('la', j === i)); S.classList.toggle('marche', i >= DEBUT); S.classList.toggle('fini', i === FIN);
    noms.forEach((b, j) => { b.classList.toggle('su', deja || j <= e); b.classList.toggle('ici', j === e); b.inert = !(deja || j <= e); });
    suite.firstChild.textContent = i === FIN ? 'Me contacter' : deja ? 'Continuer' : 'Continuer l’histoire'; direct.classList.toggle('passe', i === FIN);
    if (i >= 0 && i < FIN && !arret && !deja) minuteur = setTimeout(() => montrer(i + 1), DUREE(i));
  }
  suite.onclick = () => n >= FIN ? partir() : montrer(n + 1, deja); direct.onclick = partir;

  /* la ligne : un ruban toujours face à la caméra, avec son halo */
  const N = 420, scene = new THREE.Scene(), pos = new Float32Array(N * 6), bia = new Float32Array(N * 6), sa = new Float32Array(N * 2), ca = new Float32Array(N * 2), ind = [];
  for (let i = 0; i < N; i++) { sa[i * 2] = sa[i * 2 + 1] = i / (N - 1); ca[i * 2] = -1; ca[i * 2 + 1] = 1; if (i < N - 1) { const a = i * 2; ind.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
  const g = new THREE.BufferGeometry(); for (const [k, v, d] of [['position', pos, 3], ['biais', bia, 3], ['s', sa, 1], ['c', ca, 1]]) g.setAttribute(k, new THREE.BufferAttribute(v, d)); g.setIndex(ind);
  const u = { uA: { value: 0 }, uTete: { value: 0 }, uR: { value: .0095 }, uBords: { value: 0 }, uOr: { value: new THREE.Color(.96, .53, .17) } };
  const couche = (large, plus, corps) => { const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: plus ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: u,
    vertexShader: `uniform float uR; attribute float s, c; attribute vec3 biais; varying float vS, vC; void main(){ vS = s; vC = c; gl_Position = projectionMatrix * viewMatrix * vec4(position + biais * c * uR * ${large.toFixed(1)}, 1.); }`,
    fragmentShader: `uniform float uA, uTete, uBords; uniform vec3 uOr; varying float vS, vC; void main(){ float d = abs(vC), k = mix(.22, 1., 1. - smoothstep(uTete - .004, uTete + .004, vS)), a = uA * mix(1., smoothstep(0., .1, vS) * smoothstep(1., .9, vS), uBords); ${corps} }` })); m.frustumCulled = false; scene.add(m); };
  couche(9, true, 'gl_FragColor = vec4(uOr * (exp(-d * 4.) - .018) * .6 * a * k, 1.);');
  couche(1.3, false, 'float w = fwidth(vC) + .001; a *= (1. - smoothstep(1. - w, 1., d)) * mix(.45, 1., k); gl_FragColor = vec4(mix(vec3(.62, .60, .56), uOr * (1.12 - .35 * d) + .10 * (1. - d), smoothstep(.22, 1., k)), a);');
  /* les points de passage */
  const pts = noms.map(() => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthTest: false, blending: THREE.AdditiveBlending, uniforms: { uOr: u.uOr, uL: { value: 0 }, uA: { value: 0 } }, vertexShader: 'varying vec2 v; void main(){ v = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'uniform vec3 uOr; uniform float uL, uA; varying vec2 v; void main(){ float d = length(v); gl_FragColor = vec4((mix(vec3(.5), vec3(1., .93, .84), uL) * smoothstep(.17, .12, d) + uOr * uL * pow(max(1. - d, 0.), 3.) * .8) * uA, 1.); }' })); m.frustumCulled = false; scene.add(m); return m; });
  let asp = 2, tel = false, forme = [0, 0, 0], tete = 0, vis = 0, bords = 0; const Z = -.1, HAUT = () => tel ? 1.60 : 1.70, A = new THREE.Vector3(), B = new THREE.Vector3(), V = new THREE.Vector3(), P = new THREE.Vector3();
  const demi = () => Math.tan(cam.fov * Math.PI / 360) / cam.zoom * (cam.position.z - Z) * asp, ecart = () => Math.min(1.7, demi() * (tel ? .74 : .70)), place = i => [mel(-1, 1, i / Math.max(1, liste.length - 1)) * ecart(), 0], bout = () => tel ? demi() * 1.05 : Math.max(demi() * 1.05, 2);
  const chemin = (x, t) => HAUT() + (tel ? .05 : .055) * Math.sin(x * 1.5 + .5) + .006 * Math.sin(x * 5 - t * 1.1), S_ = x => (x / bout() + 1) / 2;
  function former(t) {
    const L = bout(), ench = tel ? .76 : 1.02, [a, b, c] = forme;      // a : des publications régulières, b : le son, c : le chemin
    for (let i = 0; i < N; i++) {
      const s = i / (N - 1), x = mel(-1, 1, s), xe = x * ench * .86, env = Math.pow(Math.max(0, Math.cos(x * Math.PI / 2)), .6);
      const batt = ((s * (tel ? 4 : 6) - t * .32) % 1 + 1) % 1, pouls = .15 * Math.exp(-Math.pow((batt - .5) * 6.5, 2)), son = .15 * (.35 + .65 * Math.pow(Math.abs(Math.sin(s * 9.4 + t * 1.3) * Math.sin(s * 23 - t * 2.1)), .8)) * Math.sin(s * (tel ? 62 : 92) - t * 7) * env;
      const X = mel(xe, x * L, c), Y = mel(1.06 + a * pouls * env + b * son, chemin(x * L, t), c); P.set(X, Y, Z); pos.set([X, Y, Z, X, Y, Z], i * 6);
    }
    for (let i = 0; i < N; i++) { const j = Math.max(0, i - 1) * 6, k = Math.min(N - 1, i + 1) * 6; A.set(pos[k] - pos[j], pos[k + 1] - pos[j + 1], 0).normalize(); B.set(-A.y, A.x, 0); bia.set([B.x, B.y, 0, B.x, B.y, 0], i * 6); }
    g.attributes.position.needsUpdate = g.attributes.biais.needsUpdate = true;
  }
  return {
    temps, get n() { return n; }, montrer,
    taille(l, h) {
      asp = l / h; tel = asp < 1; const y = X => { V.set(X, chemin(X, 0), Z).project(cam); return [(V.x + 1) / 2 * l, (1 - V.y) / 2 * h]; }, pas = tel ? 0 : y(place(1)[0])[0] - y(place(0)[0])[0];
      noms.forEach((b, i) => { if (tel) { b.style.cssText = ''; return; } const [x, Y] = y(place(i)[0]); b.style.left = x + 'px'; b.style.top = Y + 'px'; b.style.maxWidth = pas * .92 + 'px'; });
    },
    entrer() { montrer(deja || calme ? FIN : 0); }, sortir() { montrer(-1); },
    pas(d) { if (n < 0) return false; if (d > 0) { if (n >= FIN) return false; montrer(n + 1, deja); return true; } if (deja || n === 0) return false; montrer(n - 1); return true; },
    dessiner(renderer, dt, t, force) {
      const e = n - DEBUT, but = [n === 0 ? 1 : 0, n === 1 ? 1 : 0, n >= DEBUT - 1 ? 1 : 0], v = Math.min(1, dt * 2.6); forme = forme.map((x, i) => n < 0 ? x : x + (but[i] - x) * v);
      tete += ((n < DEBUT - 1 ? 1.05 : n === DEBUT - 1 ? 0 : n >= FIN ? 1.05 : S_(place(Math.max(0, e))[0]) + .002) - tete) * Math.min(1, dt * (n < DEBUT ? 5 : 2.2)); vis += ((n < 0 ? 0 : 1) - vis) * Math.min(1, dt * (n < 0 ? 7 : 1.6)); bords += ((n >= DEBUT - 1 ? 0 : 1) - bords) * v;
      u.uA.value = vis * force; u.uTete.value = tete; u.uBords.value = bords; if (vis < .004) return; former(t);
      pts.forEach((m, i) => { const x = place(i)[0], q = m.material.uniforms, ici = e === i; m.position.set(x, chemin(x, t), Z); m.quaternion.copy(cam.quaternion); const l = tete > S_(x) - .02 && n >= DEBUT ? 1 : 0; q.uL.value += (l - q.uL.value) * Math.min(1, dt * 6); q.uA.value = vis * force * lis(forme[2] * 1.6 - .6); m.scale.setScalar((tel ? .15 : .17) * (1 + .35 * q.uL.value + (ici ? .12 * Math.sin(t * 3) : 0))); });
      renderer.render(scene, cam);
    }
  };
}
