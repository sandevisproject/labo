// Le labo V2 : un tunnel de panneaux autour du λ, sous des aurores.
// Tout le contenu vient de projets.json.
// three.js et GSAP ne sont chargés que pour la 3D : la grille de secours marche sans eux
let THREE, SVGLoader, gsap;

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MOBILE = matchMedia('(max-width: 760px), (pointer: coarse) and (max-width: 1024px)').matches;
const CALME = matchMedia('(prefers-reduced-motion: reduce)').matches;
const CAT = { video: 'Vidéo', graphisme: 'Graphisme' };
const vignette = p => 'vignettes/' + p.vignette.split('/').pop().replace(/\.[^.]+$/, '') + '.webp';
const estVideo = p => /\.(mp4|webm|mov)$/i.test(p.media);

const DATA = await fetch('projets.json').then(r => r.json());
const S = DATA.site, P = DATA.projets;
const LOGO_D = (await fetch('logo.svg').then(r => r.text())).match(/ d="([^"]+)"/)[1];

$('#nom').innerHTML = `${esc(S.nom)} <i>${esc(S.prenom)}</i>`;
$('#accroche').textContent = S.accroche; if (MOBILE) $('#aide').textContent = 'Fais tourner le mur · touche un projet';
$('#lienInsta').href = S.instagram;
$('#chargePath').setAttribute('d', LOGO_D);

function webgl() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
}
const MODE_3D = !CALME && webgl() && location.hash !== '#grille';

/* ---------- la fiche (commune à la 3D et à la grille) ---------- */
const fiche = $('#fiche');
let surFermeture = null;
function remplirFiche(p, avecMedia) {
  $('#ficheCat').textContent = [CAT[p.categorie], p.pour, p.annee].filter(Boolean).join(' · ');
  $('#ficheTitre').textContent = p.titre;
  $('#ficheTexte').textContent = p.description || '';
  const m = $('#ficheMedia');
  m.innerHTML = !avecMedia ? '' : estVideo(p)
    ? `<video src="${esc(p.media)}" poster="${esc(p.vignette)}" controls playsinline preload="metadata"></video>`
    : `<img src="${esc(p.media)}" alt="${esc(p.titre)}">`;
  $('#ficheActions').innerHTML = p.lien ? `<a href="${esc(p.lien.url)}" target="_blank" rel="noopener">${esc(p.lien.texte)} ↗</a>` : '';
}
function montrerFiche() { fiche.classList.add('ouverte'); fiche.setAttribute('aria-hidden', 'false'); $('#fermer').focus({ preventScroll: true }); }
function cacherFiche() {
  fiche.classList.remove('ouverte'); fiche.setAttribute('aria-hidden', 'true');
  fiche.querySelectorAll('video').forEach(v => v.pause());
}
$('#fermer').addEventListener('click', () => surFermeture && surFermeture());
addEventListener('keydown', e => { if (e.key === 'Escape' && fiche.classList.contains('ouverte') && surFermeture) surFermeture(); });

/* ---------- la grille de secours ---------- */
function grille() {
  document.body.classList.add('mode-grille');
  $('#chargement').hidden = true;
  const g = $('#grille'); g.hidden = false;
  g.innerHTML = `<header><h1 class="nom">${esc(S.nom)} <i>${esc(S.prenom)}</i></h1><p class="accroche">${esc(S.accroche)}</p></header>
    <div class="liste">${P.map((p, i) => `<figure><button type="button" data-i="${i}">
      <img src="${esc(vignette(p))}" alt="${esc(p.titre)}" loading="lazy">
      <figcaption><b>${esc(p.titre)}</b><span class="mono">${esc(CAT[p.categorie])}${estVideo(p) ? ' · lire' : ''} · ${esc(p.pour || '')}</span></figcaption>
    </button></figure>`).join('')}</div>`;
  let dernier = null;
  g.addEventListener('click', e => {
    const b = e.target.closest('button[data-i]'); if (!b) return;
    dernier = b; remplirFiche(P[+b.dataset.i], true); montrerFiche();
  });
  surFermeture = () => { cacherFiche(); dernier && dernier.focus(); };
  const btn = $('#btnGrille');
  if (!CALME && webgl()) { btn.textContent = 'Voir en 3D'; btn.onclick = () => { location.hash = ''; location.reload(); }; }
  else btn.hidden = true;
}

if (!MODE_3D) grille();
else {
  try {
    [THREE, { SVGLoader }, { gsap }] = await Promise.all([import('three'), import('three/addons/loaders/SVGLoader.js'), import('gsap')]);
    scene3d();
  } catch (err) {
    console.warn('3D indisponible, passage en grille', err);
    grille();
  }
}

/* ---------- la scène ---------- */
function scene3d() {
  $('#btnGrille').onclick = () => { location.hash = 'grille'; location.reload(); };

  const canvas = $('#scene');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !MOBILE || devicePixelRatio < 2, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, MOBILE ? 1.5 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.autoClear = false;   // on dessine en plusieurs couches : ciel, décor, panneaux, λ
  // si le téléphone perd la 3D (mémoire), on bascule sur la grille
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); location.hash = 'grille'; location.reload(); });

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(MOBILE ? 60 : 50, innerWidth / innerHeight, 0.1, 600);

  // dimensions du tunnel
  const R = 15.4, ROWS = 2, PH = 2.5, GAP_Y = 0.42, Y0 = 1.45, GAP = 0.75;   // les projets sont accrochés sur le grand mur courbe
  const rowY = r => Y0 + PH / 2 + r * (PH + GAP_Y);
  const HAUT = Y0 + ROWS * (PH + GAP_Y);
  const CAM = MOBILE ? new THREE.Vector3(0, 2.5, 8.4) : new THREE.Vector3(0, 2.3, 6.3);
  const VISE = location.search.includes('ciel') ? new THREE.Vector3(0, 30, -20) : MOBILE ? new THREE.Vector3(0, 1.25, 0) : new THREE.Vector3(0, 1.95, 0);

  /* chargement */
  const manager = new THREE.LoadingManager();
  const chPath = $('#chargePath');
  const L = chPath.getTotalLength ? chPath.getTotalLength() : 20000;
  chPath.style.setProperty('--l', L); chPath.style.setProperty('--o', L);
  manager.onProgress = (_, n, t) => { $('#chargePct').textContent = Math.round(n / t * 100); chPath.style.setProperty('--o', L * (1 - n / t)); };
  const tex = new THREE.TextureLoader(manager);
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const textures = P.map(p => {
    const t = tex.load(vignette(p));
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(4, maxAniso);
    return t;
  });

  // remplit le panneau sans déformer l'image (recadrage centré seulement si le ratio diffère)
  function ajuster(t, ratioPanneau) {
    const img = t.image; if (!img) return;
    const ri = (img.videoWidth || img.width) / (img.videoHeight || img.height);
    if (!ri) return;
    if (ri > ratioPanneau) { t.repeat.set(ratioPanneau / ri, 1); t.offset.set((1 - ratioPanneau / ri) / 2, 0); }
    else { t.repeat.set(1, ri / ratioPanneau); t.offset.set(0, (1 - ri / ratioPanneau) / 2); }
  }

  /* le ciel : aurores boréales et étoiles */
  const ciel = new THREE.Mesh(new THREE.SphereGeometry(300, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    defines: { STEPS: MOBILE ? 5 : 14, OCT: MOBILE ? 3 : 4 },
    uniforms: { uTime: { value: 0 } },
    vertexShader: `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
    fragmentShader: `
      varying vec3 vDir; uniform float uTime;
      float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      float bruit(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.-2.*f);
        return mix(mix(h21(i),h21(i+vec2(1,0)),u.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),u.x), u.y); }
      float fbm(vec2 p){ float v=0., a=.5; for(int i=0;i<OCT;i++){ v+=a*bruit(p); p=p*2.02+vec2(3.1,1.7); a*=.5; } return v; }
      void main(){
        vec3 d = normalize(vDir);
        vec3 col = mix(vec3(.010,.014,.035), vec3(.002,.003,.010), clamp(d.y*1.4,0.,1.));
        if (d.y > 0.) {
          // étoiles
          vec2 sp = d.xz / (d.y + 1.) * 420.;
          float e = h21(floor(sp)); float st = step(.996, e) * smoothstep(.32, .0, length(fract(sp) - .5)) * (.55 + .45 * sin(uTime * (1.5 + e * 3.) + e * 60.));
          col += vec3(st) * smoothstep(.05, .35, d.y);
          // rideaux d'aurore : on traverse plusieurs couches de hauteur
          vec3 a = vec3(0.);
          for (int i = 0; i < STEPS; i++) {
            float fi = float(i) / float(STEPS);
            float h = 1. + fi * 1.1;
            vec2 p = d.xz / max(d.y, .06) * h * .55;
            p += vec2(uTime * .012, -uTime * .006);
            float w = fbm(p * .7 + vec2(0., uTime * .02));
            float ligne = abs(sin(p.x * 1.9 + p.y * .8 + w * 7.));
            float rideau = pow(1. - ligne, 5.) * smoothstep(.22, .55, fbm(p * .6 + 5. + uTime * .01));
            vec3 c = mix(vec3(.12, 1., .48), vec3(.62, .22, 1.), smoothstep(.25, .9, fi));
            c = mix(c, vec3(1., .16, .22), smoothstep(.45, .75, bruit(p * .35 + 11.)) * smoothstep(.4, 1., fi));
            a += c * rideau * (1. - fi * .6);
          }
          a *= 7.5 / float(STEPS) * smoothstep(.0, .25, d.y);
          col += a;
        }
        gl_FragColor = vec4(col, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }));
  const cielScene = new THREE.Scene(); cielScene.add(ciel);
  const CIEL = false;   // la salle a un plafond : le ciel d'aurores n'est plus dessiné (et le téléphone respire)

  /* les particules */
  const NP = MOBILE ? 220 : 650;
  const pp = new Float32Array(NP * 3);
  for (let i = 0; i < NP; i++) {
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * 8;
    pp.set([Math.cos(a) * r, Math.random() * (HAUT + 6), Math.sin(a) * r], i * 3);
  }
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pp, 3));
  const rond = document.createElement('canvas'); rond.width = rond.height = 32;
  { const g = rond.getContext('2d'), gr = g.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, '#fff'); gr.addColorStop(.4, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 32, 32); }
  const particules = new THREE.Points(pg, new THREE.PointsMaterial({ map: new THREE.CanvasTexture(rond), size: MOBILE ? .09 : .07, color: 0xa9c4ff, transparent: true, opacity: .55, depthWrite: false, blending: THREE.AdditiveBlending }));
  particules.layers.set(1); scene.add(particules);

  /* le décor : rendu dans Blender (blender/tunnel.py), exactement depuis la caméra du site.
     Trois images : le fond (béton, herbe, lierre, projecteurs ; le ciel est transparent),
     le λ seul (posé par-dessus les panneaux) et la lumière que reçoivent les panneaux. */
  const APP = MOBILE ? 'tel' : 'ordi';
  const plaque = (nom, couleur = true) => { const t = tex.load(`plaques/${APP}-${nom}.webp?v=salle1`); if (couleur) t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; return t; };
  const fondTex = plaque('fond'), lambdaTex = plaque('avant'), lumTex = plaque('lumiere', false);
  const ecran = { uRes: { value: new THREE.Vector2(1, 1) }, uLum: { value: lumTex }, uAsp: { value: 1 } };   // uAsp : largeur du cadre / largeur de l'image
  const allume = { value: 0 }, assombri = { value: 1 };
  const coucheCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const couche = (t) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false,
      uniforms: { uMap: { value: t }, uAsp: ecran.uAsp, uAllume: allume, uSombre: assombri },
      vertexShader: `varying vec2 vUv; uniform float uAsp; void main(){ vUv = vec2(.5 + (uv.x - .5) * uAsp, uv.y); gl_Position = vec4(position.xy, 0., 1.); }`,
      fragmentShader: `varying vec2 vUv; uniform sampler2D uMap; uniform float uAllume, uSombre;
        void main(){ vec4 c = texture2D(uMap, clamp(vUv, 0., 1.)); c.rgb *= uAllume * uSombre; gl_FragColor = c;
        #include <colorspace_fragment>
      }`
    }));
    m.frustumCulled = false; const sc_ = new THREE.Scene(); sc_.add(m); return sc_;
  };
  const coucheFond = couche(fondTex), coucheLambda = couche(lambdaTex);
  const RAPPORT = MOBILE ? 1440 / 1400 : 2700 / 1150;   // proportions des images rendues
  // les panneaux prennent la lumière de Blender : on lit l'image « lumière » à leur place à l'écran
  function eclairer(mat) {
    mat.userData.lumF = { value: 1 };
    mat.onBeforeCompile = sh => {
      sh.uniforms.uLum = ecran.uLum; sh.uniforms.uRes = ecran.uRes; sh.uniforms.uAsp = ecran.uAsp; sh.uniforms.uLumF = mat.userData.lumF;
      sh.fragmentShader = 'uniform sampler2D uLum; uniform vec2 uRes; uniform float uAsp, uLumF;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        vec2 q = gl_FragCoord.xy / uRes; q.x = .5 + (q.x - .5) * uAsp;
        float lum = texture2D(uLum, clamp(q, 0., 1.)).r;
        diffuseColor.rgb *= mix(1., .28 + lum * 1.45, uLumF);`);
    };
  }

  /* le mur de panneaux */
  const mur = new THREE.Group(); scene.add(mur);
  const panneaux = [];
  const geo = new THREE.PlaneGeometry(1, 1);
  const videos = [];   // sur ordinateur, les vidéos jouent en boucle, sans le son, dans leur panneau
  function textureVideo(p) {
    const v = document.createElement('video');
    Object.assign(v, { src: p.media, muted: true, loop: true, playsInline: true, crossOrigin: 'anonymous', preload: 'auto' });
    v.setAttribute('playsinline', ''); v.setAttribute('muted', '');
    const t = new THREE.VideoTexture(v); t.colorSpace = THREE.SRGBColorSpace;
    videos.push(v);
    return { v, t };
  }
  const vidParProjet = new Map();

  // les proportions réelles des vignettes, connues une fois chargées
  const RATIOS = new Map();
  function ratio(p) { return p.ratio || RATIOS.get(p.vignette) || 1; }
  function largeur(p) { return Math.min(PH * ratio(p), PH * 1.9); }
  function hauteur(p) { return largeur(p) / ratio(p); }

  function construireMur() {
    const tour = 2 * Math.PI * R;
    for (let r = 0; r < ROWS; r++) {
      // une rangée : on aligne les projets jusqu'à faire le tour, en décalant le départ à chaque rangée
      const rangee = []; let total = 0, k = r * 7;
      while (rangee.length < P.length * 3) {
        const i = k % P.length, w = largeur(P[i]);
        if (total + w + GAP > tour) break;
        rangee.push(i); total += w + GAP; k++;
      }
      const somme = rangee.reduce((s, i) => s + largeur(P[i]), 0);
      const ecart = (tour - somme) / rangee.length;
      let pos = r * 1.1;  // décalage pour que les colonnes ne s'alignent pas
      for (const i of rangee) {
        const p = P[i], w = largeur(p), h = hauteur(p);
        ajuster(textures[i], w / h);
        const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: textures[i], toneMapped: false })); eclairer(m.material);
        m.scale.set(w, h, 1);
        m.userData = { p, i, a: (pos + w / 2) / R, r, y: rowY(r), w, h, avance: 0 };
        mur.add(m); panneaux.push(m);
        pos += w + ecart;
      }
    }
  }

  // placement d'un panneau : e = 0 en spirale (intro), e = 1 rangé dans le mur
  const tmp = new THREE.Vector3();
  function placer(m, e) {
    const u = m.userData;
    const spirale = u.y + 9 + (u.a / (Math.PI * 2)) * 16 + u.r * 2.2;
    const y = THREE.MathUtils.lerp(spirale, u.y, e);
    const rr = R - u.avance * .55;
    m.position.set(Math.sin(u.a) * rr, y, Math.cos(u.a) * rr);
    m.lookAt(tmp.set(0, y, 0));
  }

  /* contrôle : défilement et glisser, avec inertie */
  let rot = 0, vit = 0, intro = 1, pret = false, ouvert = null, survole = null;
  let tire = null, deplace = 0;
  const pointeur = new THREE.Vector2(9, 9), ray = new THREE.Raycaster();
  addEventListener('wheel', e => {
    if (ouvert || !pret) return;
    e.preventDefault();
    vit += (e.deltaY + e.deltaX) * .00008;
    vit = THREE.MathUtils.clamp(vit, -.07, .07);
  }, { passive: false });
  canvas.addEventListener('pointerdown', e => {
    if (ouvert) { fermer(); return; }   // toucher la scène autour du panneau ouvert le remet au mur
    tire = { x: e.clientX, y: e.clientY, t: performance.now() }; deplace = 0;
    canvas.setPointerCapture(e.pointerId); canvas.classList.add('tire');
  });
  canvas.addEventListener('pointermove', e => {
    pointeur.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    const et = $('#etiquette'); et.style.left = e.clientX + 'px'; et.style.top = e.clientY + 'px';
    if (!tire || !pret) return;
    const dx = e.clientX - tire.x, dy = e.clientY - tire.y; tire.x = e.clientX; tire.y = e.clientY;
    deplace += Math.abs(dx) + Math.abs(dy);
    // sur téléphone, glisser vers le haut ou le bas fait aussi tourner le mur (comme un défilement)
    const m_ = MOBILE && Math.abs(dy) > Math.abs(dx) ? -dy * .8 : -dx;
    const d = m_ * (MOBILE ? .0044 : .0030);
    rot += d; vit = d * .9;
  });
  const lacher = e => {
    if (!tire) return;
    canvas.classList.remove('tire');
    const clic = deplace < (MOBILE ? 14 : 7);
    tire = null;
    if (clic && pret && !ouvert) {
      pointeur.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
      const m = viser(); if (m) ouvrir(m);
    }
  };
  canvas.addEventListener('pointerup', lacher);
  canvas.addEventListener('pointercancel', () => { tire = null; canvas.classList.remove('tire'); });
  canvas.addEventListener('pointerleave', () => { if (!tire) pointeur.set(9, 9); });
  addEventListener('keydown', e => {
    if (ouvert || !pret) return;
    if (e.key === 'ArrowLeft') vit -= .02;
    if (e.key === 'ArrowRight') vit += .02;
  });
  function viser() {
    ray.setFromCamera(pointeur, camera);
    const h = ray.intersectObjects(panneaux, false)[0];
    return h ? h.object : null;
  }

  /* ouvrir un panneau : il se décroche et flotte devant la caméra */
  const plein = new Map();   // images en grand, chargées à la demande
  let videoOuverte = null;
  function ouvrir(m) {
    ouvert = m; survole = null; montrerEtiquette(null);
    const p = m.userData.p;
    m.userData.maison = { pos: m.position.clone(), quat: m.quaternion.clone(), scale: m.scale.clone() };
    scene.attach(m);
    m.renderOrder = 10; m.material.depthTest = false; m.layers.set(1);
    gsap.to(m.material.userData.lumF, { value: 0, duration: .8 });

    // où il doit flotter
    const dist = MOBILE ? 3.1 : 3.3;
    const vh = 2 * dist * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), vw = vh * camera.aspect;
    const boite = MOBILE ? [vw * .86, vh * .4] : [vw * .46, vh * .74];
    const k = Math.min(boite[0] / m.userData.w, boite[1] / m.userData.h);
    const avant = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    const droite = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
    const hautV = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
    const but = camera.position.clone().addScaledVector(avant, dist)
      .addScaledVector(droite, MOBILE ? 0 : -vw * .17).addScaledVector(hautV, MOBILE ? vh * .2 : 0);
    const q0 = m.quaternion.clone(), etat = { t: 0 };
    gsap.to(m.position, { x: but.x, y: but.y, z: but.z, duration: .95, ease: 'power3.inOut' });
    gsap.to(m.scale, { x: m.userData.w * k, y: m.userData.h * k, duration: .95, ease: 'power3.inOut' });
    gsap.to(etat, { t: 1, duration: .95, ease: 'power3.inOut', onUpdate: () => m.quaternion.slerpQuaternions(q0, camera.quaternion, etat.t) });
    gsap.to(sombre, { v: .22, duration: .8 }); gsap.to(assombri, { value: .35, duration: .8 });
    $('#accueil').classList.add('cache');

    // la fiche
    remplirFiche(p, false);
    const act = $('#ficheActions');
    if (estVideo(p)) {
      if (MOBILE) {
        // téléphone : pas de vidéo en texture, on la lit dans la fiche
        const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Lire la vidéo ▸';
        b.onclick = () => { $('#ficheMedia').style.display = 'block'; $('#ficheMedia').innerHTML = `<video src="${esc(p.media)}" controls playsinline autoplay></video>`; b.remove(); };
        act.prepend(b);
      } else {
        const vv = vidParProjet.get(p.id);
        if (vv) {
          videoOuverte = vv.v; vv.v.currentTime = 0; vv.v.muted = false; vv.v.play().catch(() => {});
          const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Couper le son';
          b.onclick = () => { vv.v.muted = !vv.v.muted; b.textContent = vv.v.muted ? 'Mettre le son' : 'Couper le son'; };
          const b2 = document.createElement('button'); b2.type = 'button'; b2.textContent = 'Pause';
          b2.onclick = () => { if (vv.v.paused) { vv.v.play(); b2.textContent = 'Pause'; } else { vv.v.pause(); b2.textContent = 'Lecture'; } };
          act.prepend(b, b2);
        }
      }
    } else {
      // l'image en grand remplace la vignette
      const charger = plein.get(p.media) || new Promise(ok => new THREE.TextureLoader().load(p.media, t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso; ok(t); }));
      plein.set(p.media, charger);
      charger.then(t => { if (ouvert === m) { ajuster(t, m.userData.w / m.userData.h); m.material.map = t; m.material.needsUpdate = true; } });
    }
    setTimeout(() => { if (ouvert === m) montrerFiche(); }, 550);
    surFermeture = fermer;
  }

  function fermer() {
    const m = ouvert; if (!m || m.userData.retour) return;
    m.userData.retour = true;
    cacherFiche();
    if (videoOuverte) { videoOuverte.muted = true; videoOuverte = null; }
    $('#accueil').classList.remove('cache');
    gsap.to(sombre, { v: 1, duration: .8 }); gsap.to(assombri, { value: 1, duration: .8 });
    gsap.to(m.material.userData.lumF, { value: 1, duration: .85 });
    // la place du panneau dans le mur, en coordonnées du monde
    const h = m.userData.maison;
    const pos = mur.localToWorld(h.pos.clone());
    const quat = mur.getWorldQuaternion(new THREE.Quaternion()).multiply(h.quat);
    const q0 = m.quaternion.clone(), etat = { t: 0 };
    gsap.to(m.position, { x: pos.x, y: pos.y, z: pos.z, duration: .85, ease: 'power3.inOut' });
    gsap.to(m.scale, { x: h.scale.x, y: h.scale.y, duration: .85, ease: 'power3.inOut' });
    gsap.to(etat, {
      t: 1, duration: .85, ease: 'power3.inOut', onUpdate: () => m.quaternion.slerpQuaternions(q0, quat, etat.t),
      onComplete: () => {
        mur.attach(m); m.position.copy(h.pos); m.quaternion.copy(h.quat); m.scale.copy(h.scale);
        m.renderOrder = 0; m.material.depthTest = true; m.layers.set(0);
        const vv = vidParProjet.get(m.userData.p.id);
        m.material.map = vv && vv.ok ? vv.t : textures[m.userData.i]; m.material.needsUpdate = true;
        m.userData.retour = false; ouvert = null;
        canvas.focus && canvas.focus();
      }
    });
  }

  function montrerEtiquette(m) {
    const et = $('#etiquette');
    if (!m || MOBILE) { et.classList.remove('vu'); return; }
    et.textContent = `${m.userData.p.titre} · ${CAT[m.userData.p.categorie]}`;
    et.classList.add('vu');
  }

  /* boucle */
  const sombre = { v: 1 };
  const horloge = new THREE.Clock();
  function taille() {
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    renderer.getDrawingBufferSize(ecran.uRes.value);
    ecran.uAsp.value = camera.aspect / RAPPORT;
  }
  addEventListener('resize', taille); taille();

  // trajectoire de l'intro : la caméra plonge dans le tunnel puis se pose face au λ
  camera.position.copy(CAM); camera.lookAt(VISE);

  function image() {
    const dt = Math.min(horloge.getDelta(), .05), t = horloge.elapsedTime;
    ciel.material.uniforms.uTime.value = t;
    allume.value = Math.min(1, Math.max(0, (intro - .05) / .5)) * (.94 + .06 * Math.sin(t * 9) * (intro < .6 ? 1 : 0));

    // le mur tourne avec inertie
    if (!tire) { rot += vit; vit *= Math.pow(.93, dt * 60); }
    if (Math.abs(vit) < 1e-5) vit = 0;
    const spin = (1 - intro_e()) * Math.PI * 2.2;
    mur.rotation.y = rot + spin;

    // survol
    if (pret && !ouvert && !tire && !MOBILE) {
      const m = viser();
      if (m !== survole) { survole = m; montrerEtiquette(m); canvas.classList.toggle('survol', !!m); }
    }
    const e = intro_e();
    for (const m of panneaux) {
      if (m === ouvert) continue;
      const u = m.userData;
      u.avance += ((m === survole ? 1 : 0) - u.avance) * Math.min(1, dt * 10);
      placer(m, e);
      const c = (.8 + .2 * u.avance) * sombre.v;
      m.material.color.setScalar(c);
    }

    // particules qui montent doucement
    const pa = pg.attributes.position.array;
    for (let i = 1; i < pa.length; i += 3) { pa[i] += dt * .16; if (pa[i] > HAUT + 6) pa[i] = 0; }
    pg.attributes.position.needsUpdate = true;

    // les couches : ciel et panneaux en 3D, décor et λ rendus dans Blender
    renderer.clear();
    camera.layers.set(0);
    if (CIEL) renderer.render(cielScene, camera);
    renderer.render(coucheFond, coucheCam);
    renderer.clearDepth();
    renderer.render(scene, camera);
    renderer.render(coucheLambda, coucheCam);
    camera.layers.set(1);
    renderer.render(scene, camera);
    qualite(dt);
    requestAnimationFrame(image);
  }
  const intro_e = () => intro;

  // qualité adaptative : si l'appareil peine (moins de ~40 images/s), on allège par paliers
  let niveau = 0, echant = [], attente = 0;
  function qualite(dt) {
    if (!pret || niveau >= 3 || location.search.includes('debug')) return;
    if (attente > 0) { attente -= dt; return; }
    echant.push(dt);
    if (echant.length < 90) return;
    const moy = echant.reduce((a, b) => a + b, 0) / echant.length; echant = [];
    if (moy < 1 / 42) { niveau = 3; return; }          // ça tourne bien : on ne touche plus à rien
    niveau++; attente = 1;
    if (niveau === 1) renderer.setPixelRatio(Math.min(renderer.getPixelRatio(), 1.25));
    if (niveau === 2) { ciel.material.defines.STEPS = 3; ciel.material.defines.OCT = 2; ciel.material.needsUpdate = true; particules.visible = false; }
    if (niveau === 3) renderer.setPixelRatio(1);
    taille();
  }

  /* départ : quand les vignettes sont là */
  manager.onLoad = () => {
    // les vraies proportions des vignettes
    P.forEach((p, i) => { const im = textures[i].image; if (im) RATIOS.set(p.vignette, im.width / im.height); });
    construireMur();
    // vidéos en texture, sur ordinateur seulement
    if (!MOBILE) for (const p of P.filter(estVideo)) {
      const vv = textureVideo(p); vidParProjet.set(p.id, vv);
      vv.v.addEventListener('playing', () => {
        if (vv.ok) return; vv.ok = true;
        ajuster(vv.t, largeur(p) / hauteur(p));
        for (const m of panneaux) if (m.userData.p === p && m !== ouvert) { m.material.map = vv.t; m.material.needsUpdate = true; }
      });
      vv.v.play().catch(() => {});
    }
    $('#chargement').classList.add('fini');
    const anim = { e: 0 };
    const tl = gsap.to(anim, {
      e: 1, duration: 4.2, ease: 'power2.inOut', onUpdate: () => { intro = anim.e; },
      onComplete: () => { intro = 1; pret = true; }
    });
    // un clic ou un défilement pendant l'intro l'accélère
    const presser = () => tl.timeScale(3.5);
    addEventListener('pointerdown', presser, { once: true });
    addEventListener('wheel', presser, { once: true, passive: true });
    setTimeout(() => $('#accueil').classList.remove('cache'), 2600);
  };
  if (location.search.includes('debug')) (gsap.ticker.lagSmoothing(0), window.__labo = { camera, scene, renderer, ciel, panneaux, videos, particules, allume });
  requestAnimationFrame(image);
}
