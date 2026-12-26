// La traversée entre la grande salle et le plateau : un vrai mouvement de caméra calculé dans Blender (blender/traversee.py).
// La vidéo porte l'image en haut et, en bas, le masque de ce qui passe devant les panneaux.
export async function creerTraversee({ THREE, APP, suite = '' }) {
  const base = `plaques/${APP}-`;
  const C = await fetch(`${base}traversee${suite}.json`).then(r => r.json());
  const N = C.n, TETE = C.tete, IPS = C.ips;
  const film = async nom => {
    const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.setAttribute('muted', ''); v.preload = 'auto';
    v.src = URL.createObjectURL(await fetch(`${base}${nom}${suite}.mp4`, { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error(nom); return r.blob(); })); v.load();
    const t = new THREE.VideoTexture(v); t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.colorSpace = THREE.NoColorSpace;
    return { v, t };
  };
  const u = { uDemi: { value: C.masque === false ? 0 : .5 }, uMap: { value: null }, uAsp: { value: 1 }, uGros: { value: 1 }, uAlpha: { value: 0 } };
  const quad = masque => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, uniforms: u,
      vertexShader: 'varying vec2 vUv; uniform float uAsp, uGros; void main(){ vUv = vec2(.5 + (uv.x - .5) * uAsp, .5 + (uv.y - .5) / uGros); gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `varying vec2 vUv; uniform sampler2D uMap; uniform float uAlpha, uDemi;
        void main(){ vec2 q = clamp(vUv, 0.002, .998); vec2 hb = max(max(-vUv, vUv - 1.), 0.); float bord = 1. - smoothstep(0., .05, max(hb.x, hb.y));
          vec3 c = texture2D(uMap, vec2(q.x, uDemi + q.y * (1. - uDemi))).rgb * bord;
          ${masque ? 'float a = smoothstep(.08, .92, texture2D(uMap, vec2(q.x, q.y * .5)).r);' : 'float a = 1.;'}
          gl_FragColor = vec4(c, a * uAlpha); }`
    }));
    m.frustumCulled = false; const s = new THREE.Scene(); s.add(m); return s;
  };
  const fond = quad(false), devant = quad(true);
  const films = { aller: film('aller'), retour: null };
  films.aller.catch(() => {});
  const interp = (L, f, w) => { const i = Math.max(0, Math.min(N - 1, Math.floor(f))), j = Math.min(N - 1, i + 1), k = Math.max(0, Math.min(1, f - i)); return w.set(...[0, 1, 2].map(n => L[i][n] + (L[j][n] - L[i][n]) * k)); };
  const T = {
    C, N, u, fond, devant, actif: null,
    taille(aspect) { u.uGros.value = C.rapport < 1.5 ? 1 : Math.max(1, Math.min(1.4, aspect / C.rapport)); u.uAsp.value = aspect / C.rapport / u.uGros.value; },
    preparerRetour() { if (!films.retour) { films.retour = film('retour'); films.retour.catch(() => { films.retour = null; }); } },
    pose(f, p, v) { interp(C.pos, f, p); interp(C.vise, f, v); },
    // sens : 1 aller, 0 retour ; suivre(f) reçoit l'image montrée ; se termine à la fin, échoue si la vidéo ne part pas
    async jouer(sens, suivre) {
      if (!sens) T.preparerRetour();
      const limite = new Promise((_, non) => setTimeout(() => non(new Error('vidéo trop lente')), 2500));
      const { v, t } = await Promise.race([sens ? films.aller : films.retour, limite]);
      v.currentTime = 0; await Promise.race([v.play(), limite]);
      return new Promise((oui, non) => {
        let vue = -1, garde = performance.now(), fini = false;
        const image = temps => { const k = Math.round(temps * IPS) - TETE, f = Math.max(0, Math.min(N - 1, k)); u.uMap.value = t; T.actif = v; if (temps !== vue) { vue = temps; garde = performance.now(); } suivre(sens ? f : N - 1 - f, temps * IPS / TETE); };
        const fin = err => { if (fini) return; fini = true; clearInterval(veille); err ? non(err) : oui(); };
        const veille = setInterval(() => { if (v.ended) { image(v.duration); fin(); } else if (performance.now() - garde > 1800 && !document.hidden) fin(new Error('vidéo figée')); else if (document.hidden) garde = performance.now(); else if (v.paused) v.play().catch(() => {}); }, 60);
        if (v.requestVideoFrameCallback) { const pas = (_, m) => { if (fini) return; image(m.mediaTime); v.requestVideoFrameCallback(pas); }; v.requestVideoFrameCallback(pas); }
        else { const pas = () => { if (fini) return; if (v.readyState >= 2) image(v.currentTime); requestAnimationFrame(pas); }; pas(); }
      });
    }
  };
  return T;
}
