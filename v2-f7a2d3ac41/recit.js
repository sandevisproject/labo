// La salle des réels raconte une histoire avec une seule ligne, en 3D dans la salle :
// elle vibre comme un son, s'aplatit à « 0 stream », remonte à chaque contenu publié, s'envole, puis sort par la porte vers la salle suivante.
// Les phrases sont dans index.html (section « reels »). L'histoire avance seule jusqu'aux travaux ; molette, glissé ou clic la font avancer ou reculer.
export function creerRecit({ THREE, REELS, cam, esc, lire, partir }) {
  const $ = s => document.querySelector(s), R = $('#reels'), temps = [...R.querySelectorAll('.temps')], suite = $('#avancer2'), compteur = $('#compteur'), direct = $('#direct'), ecoute = $('#ecouter');
  const TRAVAUX = 5, FIN = temps.length - 1, N = 960, ONDE = REELS.son.onde, toutes = ['basic', 'avance'].flatMap(k => REELS[k].videos.slice(0, 3).map((v, i) => ({ k, i, v })));   // les images posées sur la courbe : les trois premiers réels de chaque rang
  const borne = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lis = x => { x = borne(x); return x * x * (3 - 2 * x); }, mel = (a, b, k) => a + (b - a) * k;
  const LUMIERE = [.5, .15, .36, .62, 1.12, .26, .4, .38], VIF = [1, 0, .55, 1, 1, .8, 1, 1], FORCE = [1, .8, 1, 1, 1, .5, 1, 1], TETE = [1, .8, .93, .95, 1, 1, 1, .99], VOLUME = [1, .18, .45, .8, 1, .4, .55, .7];
  const DUREE = [1.3, 3.4, 2.6, 1.5, 1.2, 1.9, 2.4], PAUSE = [2.3, 2.6, 1.9, 2.2, 2.3];
  let n = 0, p = 0, vie = 0, dedans = false, seul = false, attente = 0, trajet = null, tel = false, asp = 1.7, L = innerWidth, H = innerHeight, u0 = 0;

  /* les huit formes de la ligne : x et y à l'écran (−1 à 1), et la distance à la caméra */
  // sur un écran très large, tout ce qui se lit reste dans une bande centrale (bande : 1 = tout l'écran) ; seule la ligne va d'un bord à l'autre
  let bande = 1; const large = x => .5 + (x - .5) * bande;
  const POSTS = () => (tel ? [.11, .39, .67] : [.13, .29, .45, .61, .77]).map(large), marches = s => POSTS().reduce((a, x, j) => a + lis((s - x + .015 * bande) / (.05 * bande)) * (.5 + j * .16), 0) / (tel ? 1.98 : 4.1);
  const pic = (s, t) => { const i = s * (ONDE.length - 1) * .5 + t; const a = Math.floor(i), k = i - a, h = j => ONDE[((j % ONDE.length) + ONDE.length) % ONDE.length] / 100; return mel(h(a), h(a + 1), lis(k)); };
  const FORMES = [
    (s, t) => [mel(-1.05, 1.05, s), -.2 + Math.pow(Math.sin(Math.PI * s), .7) * .36 * pic(s, son.paused ? t * 3 : son.currentTime * ONDE.length / 29.5) * Math.sin(s * (tel ? 95 : 190) - t * 6), mel(8, 4.6, s)],
    (s, t) => [mel(-1.05, 1.05, s), -.46 + .003 * Math.sin(s * 60 + t * 2), mel(9, 4.6, s)],
    (s, t) => [mel(-1.05, 1.05, s), -.6 + .3 * marches(s) + .004 * Math.sin(s * 40 - t * 2), mel(9, 4.4, s)],
    (s, t) => [mel(-1.05, 1.05, s), -.62 + .3 * marches(s) + (tel ? .42 : .55) * Math.pow(s, 2.6) + .012 * Math.sin(s * 34 - t * 2.4) * s, mel(9, 3.8, s)],
    s => [mel(-1.05, .86 * bande, s), -.72 + .22 * s + 2.6 * Math.pow(s, 6), mel(10, 2.4, s * s)],
    (s, t) => [mel(-1.05, 1.05, s), -.9 + .02 * Math.sin(s * 9 - t), mel(7, 4.4, s)],
    s => tel ? [-.86, mel(.44, -.5, s), 4.6] : [mel(-1.05, 1.05, s), -.56 + .27 * [.25, .5, .75].reduce((a, x) => a + lis((s - large(x) + .022 * bande) / (.044 * bande)), 0), mel(7, 4.2, s)],
    // elle traverse le sol et sort par la porte du fond, vers la salle suivante
    (s, t) => [mel(-1.05, tel ? .05 : .035, s) + (tel ? .8 : .72) * Math.sin(Math.PI * Math.pow(s, .9)), mel(tel ? -.5 : -.72, tel ? .06 : .04, 1 - Math.pow(1 - s, 1.7)) + .006 * Math.sin(s * 22 - t * 2), mel(3.6, 13, s * s)]
  ];
  const ou = new Float32Array(N * 3);      // x, y, distance
  function former(t) {
    const k = Math.min(FIN - 1, Math.floor(p)), f = p - k, A = FORMES[k], B = FORMES[k + 1];
    for (let i = 0; i < N; i++) { const s = i / (N - 1), w = f <= 0 ? 0 : f >= 1 ? 1 : lis(f * 1.6 - .6 * s), a = A(s, t, i), b = w > 0 ? B(s, t, i) : a; for (let c = 0; c < 3; c++) ou[i * 3 + c] = mel(a[c], b[c], w); }
  }
  const entre = T => { const k = Math.min(FIN - 1, Math.floor(p)); return mel(T[k], T[k + 1], lis(p - k)); };
  const auPoint = s => { const x = borne(s) * (N - 1), i = Math.min(N - 2, Math.floor(x)), k = x - i; return [0, 1, 2].map(c => mel(ou[i * 3 + c], ou[i * 3 + 3 + c], k)); };

  /* la matière : un ruban toujours face à la caméra, éclairé comme un tube, avec son halo */
  const scene = new THREE.Scene(), pos = new Float32Array(N * 6), sa = new Float32Array(N * 2), ca = new Float32Array(N * 2), biais = new Float32Array(N * 6), ind = [];
  for (let i = 0; i < N; i++) { sa[i * 2] = sa[i * 2 + 1] = i / (N - 1); ca[i * 2] = -1; ca[i * 2 + 1] = 1; if (i < N - 1) { const a = i * 2; ind.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
  const ruban = new THREE.BufferGeometry(); for (const [k, v, d] of [['position', pos, 3], ['s', sa, 1], ['c', ca, 1], ['biais', biais, 3]]) ruban.setAttribute(k, new THREE.BufferAttribute(v, d)); ruban.setIndex(ind);
  const uni = { uTete: { value: 1 }, uA: { value: 1 }, uCoul: { value: new THREE.Color() }, uVue: { value: new THREE.Vector3() }, uT: { value: 0 }, uR: { value: .02 } };
  const couche = (frag, plus, ordre, large) => { const m = new THREE.Mesh(ruban, new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: plus ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: uni,
    vertexShader: 'uniform float uR; attribute float s, c; attribute vec3 biais; varying float vS, vC; varying vec3 vB, vP; void main(){ vS = s; vC = c; vB = biais; vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position + biais * c * uR * ' + large.toFixed(2) + ', 1.); }',
    fragmentShader: `uniform float uTete, uA; uniform vec3 uCoul, uVue; varying float vS, vC; varying vec3 vB, vP; void main(){ float a = uA * (1. - smoothstep(uTete - .001, uTete + .001, vS)); ${frag} }` })); m.frustumCulled = false; m.renderOrder = ordre; scene.add(m); };
  couche('float d = abs(vC); gl_FragColor = vec4(uCoul * (exp(-d * 4.2) - .015) * .34 * a, 1.);', true, 10, 7);
  couche(`float d = vC * 1.35, w = fwidth(d) + .001; a *= 1. - smoothstep(1. - w, 1. + w * .3, abs(d)); if (a < .004) discard; d = clamp(d, -1., 1.); vec3 v = normalize(uVue - vP), n = normalize(vB * d + v * sqrt(1. - d * d)); gl_FragColor = vec4(uCoul * (.42 + .68 * max(dot(n, normalize(v + vec3(-.2, .7, .1))), 0.)) + vec3(1., .9, .75) * pow(max(dot(n, normalize(v + vec3(-.25, .9, .1))), 0.), 22.) * .5, a);`, false, 11, 1.35);
  /* le point vif au bout de la ligne */
  const bout = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthTest: false, blending: THREE.AdditiveBlending, uniforms: uni, vertexShader: 'varying vec2 vU; void main(){ vU = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'uniform vec3 uCoul; uniform float uA, uT; varying vec2 vU; void main(){ float d = length(vU); gl_FragColor = vec4((vec3(1., .95, .88) * smoothstep(.16, .1, d) + uCoul * (exp(-d * 5.) - .0067) * (.8 + .3 * sin(uT * 4.))) * uA, 1.); }' }));
  bout.renderOrder = 20; bout.frustumCulled = false; scene.add(bout);
  /* les contenus publiés : de vraies images de réels posées sur la courbe */
  const charge = new THREE.TextureLoader(), posts = toutes.map(({ v }) => { const t = charge.load(v.affiche); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 9 / 16), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthTest: false, toneMapped: false, opacity: 0 })); m.renderOrder = 15; m.visible = false; scene.add(m); return m; });

  const av = new THREE.Vector3(), dr = new THREE.Vector3(), ht = new THREE.Vector3(), P = Array.from({ length: N }, () => new THREE.Vector3()), T = new THREE.Vector3(), V = new THREE.Vector3(), A = new THREE.Vector3(), tourne = new THREE.Quaternion(), axe = new THREE.Vector3(0, 1, 0);
  const dans = (x, y, d, w) => { const h = Math.tan(cam.fov * Math.PI / 360) / cam.zoom * d; return w.copy(cam.position).addScaledVector(av, d).addScaledVector(dr, x * h * asp).addScaledVector(ht, y * h); };
  function batir() {
    cam.updateMatrixWorld(); dr.setFromMatrixColumn(cam.matrixWorld, 0); ht.setFromMatrixColumn(cam.matrixWorld, 1); av.setFromMatrixColumn(cam.matrixWorld, 2).negate();
    for (let i = 0; i < N; i++) dans(ou[i * 3], ou[i * 3 + 1], ou[i * 3 + 2], P[i]);
    uni.uR.value = tel ? .015 : .02;
    for (let i = 0; i < N; i++) {
      T.copy(P[Math.min(N - 1, i + 1)]).sub(P[Math.max(0, i - 1)]).normalize(); V.copy(cam.position).sub(P[i]).normalize(); A.crossVectors(T, V).normalize();
      for (let c = 0; c < 2; c++) { const q = (i * 2 + c) * 3; for (let k = 0; k < 3; k++) { pos[q + k] = P[i].getComponent(k); biais[q + k] = A.getComponent(k); } }
    }
    ruban.attributes.position.needsUpdate = ruban.attributes.biais.needsUpdate = true;
  }

  /* la page : phrases, compteur, travaux */
  temps.forEach(e => e.querySelectorAll('[data-mots]').forEach(h => { let i = 0; h.innerHTML = h.textContent.trim().split(/\s+/).map(m => `<span class="mot" style="--i:${i++}">${esc(m)}</span>`).join(' '); }));
  $('#travaux').innerHTML = ['basic', 'avance'].map(k => `<div class="rang"><h3>${esc(REELS[k].titre)}</h3><div class="rang-vues">${REELS[k].videos.map((v, i) => `<button type="button" data-k="${k}" data-v="${i}" aria-label="Regarder ${esc(v.titre)}, ${esc(v.pour)}"><video muted loop playsinline preload="none" poster="${esc(v.affiche)}" data-src="${esc(v.apercu)}"></video><span>${esc(v.titre)}</span></button>`).join('')}</div></div>`).join('');
  let mesure = 0; const sous = temps.map(() => 0);
  const mesurer = () => temps.forEach((e, i) => { const h = e.querySelector('h2'); if (h) sous[i] = h.offsetTop + h.offsetHeight; const q = e.querySelector('.pas-que'); if (q) q.style.top = sous[i] + h.offsetHeight / Math.max(1, Math.round(h.offsetHeight / parseFloat(getComputedStyle(h).fontSize))) * .35 + 'px'; });
  document.fonts && document.fonts.ready.then(() => { mesurer(); mesure = 0; });
  // sur grand écran, on choisit le nombre de colonnes qui donne les plus grandes vignettes, quel que soit le nombre de réels
  const ranger = () => { const T = $('#travaux'), g = getComputedStyle(T), e = Math.min(20, Math.max(10, L * .011)), tete = Math.min(190, Math.max(110, L * .1)), W = T.clientWidth - tete, A = T.clientHeight - (parseFloat(g.rowGap) || 24); let mieux = 0;
    for (let c = 3; c < 7; c++) { const l = ['basic', 'avance'].reduce((a, k) => a + Math.ceil(REELS[k].videos.length / c), 0), w = Math.min((W - (c - 1) * e) / c, (A - (l - 2) * e) / l * 16 / 9); if (w > mieux + 1) { mieux = w; T.style.setProperty('--c', c); T.style.setProperty('--w', Math.floor(w) + 'px'); } } };
  const vues = [...R.querySelectorAll('#travaux video')], etapesDe = [...R.querySelectorAll('.chemin span')];
  $('#travaux').addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (b) { son.pause(); vues.forEach(v => v.pause()); lire(b.dataset.k, +b.dataset.v); } });
  let joue = false; const aLEcran = new Set(), jouer = v => { if (joue && aLEcran.has(v)) { if (!v.src) v.src = v.dataset.src; v.play().catch(() => {}); } else v.pause(); };
  const jouerVues = oui => { joue = oui; vues.forEach(jouer); };
  const guet = new IntersectionObserver(L => L.forEach(e => { aLEcran[e.isIntersecting ? 'add' : 'delete'](e.target); jouer(e.target); }), { threshold: .2 }); vues.forEach(v => guet.observe(v));   // seules les vidéos visibles tournent

  /* le son, seulement si on le demande ; il baisse et remonte avec l'histoire */
  const son = new Audio(); son.preload = 'none'; son.src = REELS.son.media; son.loop = true;
  ecoute.onclick = () => { son.paused ? son.play().catch(() => {}) : son.pause(); }; for (const e of ['play', 'pause']) son.addEventListener(e, () => { ecoute.firstElementChild.textContent = son.paused ? 'Écouter' : 'Couper'; });

  function montrer() {
    temps.forEach((e, i) => { e.classList.toggle('la', dedans && i === n); e.inert = !(dedans && i === n); });
    direct.classList.toggle('passe', n >= TRAVAUX); direct.inert = n >= TRAVAUX;
    suite.firstElementChild.textContent = n < TRAVAUX ? 'Continuer l’histoire' : n < FIN ? 'Continuer' : 'Découvrir mes travaux';
    jouerVues(dedans && n === TRAVAUX);
  }
  function aller(i, auto) {
    i = borne(i, 0, FIN); if (i === n && !trajet) return; if (!auto) seul = false;
    const d = Math.abs(i - p), pas = i > n && i - n === 1 && d <= 1.001; trajet = { de: p, a: i, t: 0, d: pas ? DUREE[n] * Math.max(.35, d) : Math.min(1.7, .75 + d * .2) }; n = i; attente = 0; montrer();
  }
  const pas = d => { if (!dedans) return false; if (d < 0 ? n <= 0 : n >= FIN) return false; aller(n + d); return true; };
  suite.onclick = () => { n < FIN ? pas(1) : partir(2); }; direct.onclick = () => aller(TRAVAUX);   // lire l'histoire à son rythme, ou passer tout de suite aux vidéos

  const nb = new Intl.NumberFormat('fr-FR');
  const X = {
    get dedans() { return dedans; }, get temps() { return n; }, get p() { return p; }, get lumiere() { return mel(1, entre(LUMIERE), vie); }, pas, aller, son,
    entrer() { dedans = true; n = 0; p = 0; trajet = null; seul = true; attente = -.6; u0 = 0; montrer(); },
    sortir() { if (!dedans) return; dedans = false; son.pause(); montrer(); return new Promise(o => setTimeout(o, 420)); },
    reprendre() { if (dedans && n === TRAVAUX) jouerVues(true); },
    taille(l, h) { L = l; H = h; asp = l / h; tel = asp < 1; bande = tel ? 1 : Math.min(1, (h < 480 ? 2.3 : 1.72) / asp); mesurer(); ranger(); if (tel && mesure) { mesure = 0; etapesDe.forEach(e => { e.firstElementChild.style.cssText = ''; }); } },
    dessiner(renderer, dt, t, bloque) {
      dt = Math.min(dt, .1); vie += ((dedans ? 1 : 0) - vie) * (1 - Math.exp(-dt * (dedans ? 2.4 : 9))); if (vie < .004 && !dedans) return;
      if (trajet) { trajet.t += dt / trajet.d; const e = borne(trajet.t), k = e < .5 ? 2 * e * e : 1 - (2 - 2 * e) ** 2 / 2; p = mel(trajet.de, trajet.a, k); if (e >= 1) { p = trajet.a; trajet = null; } }
      else if (seul && dedans && !bloque) { attente += dt; if (attente > PAUSE[n]) { if (n < TRAVAUX) aller(n + 1, true); if (n >= TRAVAUX) seul = false; } }
      former(t); batir();
      uni.uT.value = t; uni.uA.value = vie * entre(FORCE); uni.uTete.value = entre(TETE); uni.uVue.value.copy(cam.position); const c = entre(VIF); uni.uCoul.value.setRGB(mel(.80, .918, c), mel(.80, .541, c), mel(.78, .227, c));
      const tete = entre(TETE), q = auPoint(tete); dans(q[0], q[1], q[2], bout.position); bout.quaternion.copy(cam.quaternion); bout.scale.setScalar(.075 * q[2]); bout.visible = tete < .995;
      // les contenus tombent l'un après l'autre sur la courbe
      const ici = POSTS(); posts.forEach((m, j) => {
        const f = j < ici.length ? lis((p - 1 - .1 - j * .72 / ici.length) / .16) * (1 - lis((p - 3.05 - j * .03) / .3)) : 0; m.visible = f > .002 && vie > .02; if (!m.visible) return;
        const b = auPoint(ici[j] + .05 * bande), l = tel ? .46 : .27 * bande, hy = l * asp * 9 / 32, parti = lis((p - 3.05 - j * .03) / .3);
        dans(b[0], b[1] + hy + .05 + (1 - f) * (parti ? 1.1 : .5), b[2] - .02, m.position); const h = Math.tan(cam.fov * Math.PI / 360) / cam.zoom * b[2]; m.scale.setScalar(l * h * asp * (.85 + .15 * f)); m.quaternion.copy(cam.quaternion).multiply(tourne.setFromAxisAngle(axe, .28 - .06 * j)); m.material.opacity = f * vie;
      });
      renderer.render(scene, cam);
      // le compteur se lit juste sous la phrase, jamais dessus
      const vu = lis((p - .72) / .2) * (1 - lis((p - 3.1) / .25)) * vie; compteur.style.opacity = vu; compteur.style.visibility = vu > .01 ? 'visible' : 'hidden';
      if (vu > .01) { if (p >= 3) u0 += dt; else u0 = 0; const e = p <= 1.05 ? 0 : p < 2 ? 1.6 * (p - 1.05) / .95 : 1.6 + 2.5 * lis(Math.min(1, p - 2)), v = p <= 1.05 ? 0 : Math.round(10 ** e * (1 + u0 * .035)); compteur.firstElementChild.textContent = nb.format(v); compteur.lastElementChild.textContent = v > 1 ? 'streams' : 'stream'; const k = Math.min(FIN - 1, Math.floor(p)); compteur.style.transform = `translate(${tel ? 0 : '-50%'},${mel(sous[k], sous[k + 1], lis(p - k))}px)`; }
      if (p > 5.2 && p < 6.8 && !tel && mesure !== L) {        // chaque phrase tient sur sa marche, sans toucher la montée suivante
        mesure = L; const mots = etapesDe.map(e => e.firstElementChild); mots.forEach(b => { b.style.fontSize = ''; b.style.whiteSpace = 'nowrap'; b.style.maxWidth = 'none'; });
        const place = L * 1.05 * bande * (.206 - .009 - .012), k = Math.min(1, ...mots.map(b => place / b.offsetWidth)); if (k < 1) mots.forEach(b => { b.style.fontSize = k.toFixed(3) + 'em'; });
      }
      if (p > 5.2 && p < 6.8) etapesDe.forEach((e, j) => { const g = auPoint(tel ? .06 + j * .29 : large(j ? .031 + j * .25 : .051)); e.style.transform = `translate(${(g[0] + 1) / 2 * L}px,${(1 - g[1]) / 2 * H}px)`; e.style.setProperty('--v', lis((p - 5.35 - j * .14) / .16) * (1 - lis((p - 6.05) / .15))); });
      if (!son.paused) son.volume = borne(son.volume + (entre(VOLUME) - son.volume) * Math.min(1, dt * 3));
    }
  };
  montrer(); return X;
}
