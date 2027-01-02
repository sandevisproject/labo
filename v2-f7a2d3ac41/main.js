// Le labo V2 : un tunnel de panneaux autour du λ, sous des aurores.
// Tout le contenu vient de projets.json.
// three.js et GSAP ne sont chargés que pour la 3D : la grille de secours marche sans eux
let THREE, SVGLoader, gsap;

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// les images « téléphone » sont cadrées en hauteur : un téléphone tenu à l'horizontale reçoit celles de l'ordinateur
const enHauteur = () => matchMedia('(max-width: 760px), (pointer: coarse) and (max-width: 1024px)').matches && innerWidth < innerHeight;
const MOBILE = enHauteur();
if (matchMedia('(pointer: coarse)').matches) {          // on tourne le téléphone : la salle se recharge au bon cadrage, jamais pendant une vidéo
  let attente = 0; const verifier = () => { clearTimeout(attente); attente = setTimeout(() => { if (enHauteur() === MOBILE) return; if (document.fullscreenElement || document.querySelector('.lecteur.ouvert')) verifier(); else location.reload(); }, 500); };
  addEventListener('resize', verifier);
}
const CALME = matchMedia('(prefers-reduced-motion: reduce)').matches;
const CAT = { video: 'Vidéo', graphisme: 'Graphisme' };
const vignette = p => 'vignettes/' + p.vignette.split('/').pop().replace(/\.[^.]+$/, '') + '.webp';
const estVideo = p => /\.(mp4|webm|mov)$/i.test(p.media);

const DATA = await fetch('projets.json').then(r => r.json());
// un champ encore à remplir (entre crochets dans projets.json) ne s'affiche pas
for (const p of DATA.projets) for (const k of ['annee', 'description']) if (/^\s*\[/.test(p[k] || '')) p[k] = '';
const S = DATA.site, P = DATA.projets.filter(p => p.mur !== false);
const REELS = await fetch('reels.json').then(r => r.json());
const MISSIONS = await fetch('missions.json').then(r => r.json());
const LOGO_D = (await fetch('logo.svg').then(r => r.text())).match(/ d="([^"]+)"/)[1];

$('#nom').innerHTML = `${esc(S.nom)} <i>${esc(S.prenom)}</i>`;
$('#accroche').textContent = S.accroche; $('#ouvreNom').textContent = `${S.nom} ${S.prenom}`; $('#ouvrePhrase').innerHTML = S.accroche.split(/(?<=,)\s+/).map(m => `<span>${esc(m)}</span>`).join(' ');
const nomLu = Promise.race([document.fonts.ready, new Promise(o => setTimeout(o, 4000))]).then(() => performance.now());   // à partir de quand le nom est lisible
$('#lienInsta').href = S.instagram;
// les coordonnées viennent de projets.json (« site ») ; un champ vide ne s'affiche pas
const COORD = [S.mail && `<a href="mailto:${esc(S.mail)}">${esc(S.mail)}</a>`, S.instagram && `<a href="${esc(S.instagram)}" target="_blank" rel="noopener">@${esc(S.instagram.replace(/\/+$/, '').split('/').pop())}</a>`].filter(Boolean).join('');
$('#coordonnees').innerHTML = COORD;
$('#chargePath').setAttribute('d', LOGO_D); $('#marquePath').setAttribute('d', LOGO_D);

function webgl() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
}
const MODE_3D = !CALME && webgl() && location.hash !== '#grille';

/* ---------- la fiche (commune à la 3D et à la grille) ---------- */
const fiche = $('#fiche');
let surFermeture = null;
function remplirFiche(p, avecMedia) {
  $('#ficheCat').textContent = [p.pour, CAT[p.categorie].toLowerCase(), p.annee].filter(Boolean).join(', ');
  $('#ficheTitre').textContent = p.titre;
  $('#ficheTexte').textContent = p.description || '';
  const m = $('#ficheMedia');
  m.innerHTML = !avecMedia ? '' : estVideo(p)
    ? `<video src="${esc(p.media)}" poster="${esc(p.vignette)}" controls playsinline preload="metadata"></video>`
    : `<img src="${esc(p.media)}" alt="${esc(p.titre)}">`;
  $('#ficheActions').innerHTML = p.lien ? `<a class="bouton" href="${esc(p.lien.url)}" target="_blank" rel="noopener">${esc(p.lien.texte)} ↗</a>` : '';
}
function montrerFiche() { fiche.classList.add('ouverte'); fiche.setAttribute('aria-hidden', 'false'); $('#fermer').focus({ preventScroll: true }); }
function cacherFiche() {
  fiche.classList.remove('ouverte'); fiche.setAttribute('aria-hidden', 'true');
  fiche.querySelectorAll('video').forEach(v => v.pause());
}
$('#fermer').addEventListener('click', () => surFermeture && surFermeture());
addEventListener('keydown', e => { if (e.key === 'Escape' && fiche.classList.contains('ouverte') && surFermeture) surFermeture(); });

/* ---------- la lecture des réels, en grand ---------- */
const lecteur = $('#lecteur');
let lecture = null, apresLecture = null;
function lire(k, i = 0) {
  const R_ = REELS[k], n = R_.videos.length; i = (i + n) % n; const v = R_.videos[i]; lecture = { k, i };
  $('#lecteurCat').textContent = `${R_.titre}, ${i + 1} sur ${n}`;
  $('#lecteurTitre').textContent = v.titre; $('#lecteurPour').textContent = v.pour || '';
  lecteur.classList.toggle('vertical', !!v.vertical);
  $('#lecteurVideo').innerHTML = `<video src="${esc(v.media)}" poster="${esc(v.affiche)}" controls playsinline autoplay></video>`;
  if (!lecteur.classList.contains('ouvert')) { lecteur.classList.add('ouvert'); lecteur.setAttribute('aria-hidden', 'false'); $('#lecteurFermer').focus({ preventScroll: true }); }
}
function fermerLecteur() {
  if (!lecture) return; lecture = null; $('#lecteurVideo').innerHTML = ''; lecteur.classList.remove('ouvert'); lecteur.setAttribute('aria-hidden', 'true'); apresLecture && apresLecture();
}
$('#lecteurFermer').onclick = fermerLecteur;
$('#lecteurAvant').onclick = () => lire(lecture.k, lecture.i - 1);
$('#lecteurApres').onclick = () => lire(lecture.k, lecture.i + 1);
lecteur.addEventListener('click', e => { if (e.target === lecteur) fermerLecteur(); });
addEventListener('keydown', e => { if (e.key === 'Escape') fermerLecteur(); });

/* ---------- la grille de secours ---------- */
function grille() {
  document.body.classList.add('mode-grille');
  $('#chargement').hidden = true;
  const g = $('#grille'); g.hidden = false;
  g.innerHTML = `<header><h1 class="nom">${esc(S.nom)} <i>${esc(S.prenom)}</i></h1><p class="accroche">${esc(S.accroche)}</p></header>
    <div class="liste">${P.map((p, i) => `<figure><button type="button" data-i="${i}">
      <img src="${esc(vignette(p))}" alt="${esc(p.titre)}" loading="lazy">
      <figcaption><b>${esc(p.titre)}</b><span>${esc([p.pour, CAT[p.categorie].toLowerCase()].filter(Boolean).join(', '))}</span></figcaption>
    </button></figure>`).join('')}</div>` + ['basic', 'avance'].map(k => `<h2 class="fiche-titre grille-titre">Réels, ${esc(REELS[k].titre.toLowerCase())}</h2>
    <div class="liste">${REELS[k].videos.map((v, i) => `<figure><button type="button" data-k="${k}" data-v="${i}"><img src="${esc(v.affiche)}" alt="${esc(v.titre)}" loading="lazy">
      <figcaption><b>${esc(v.titre)}</b><span>${esc(v.pour)}</span></figcaption></button></figure>`).join('')}</div>`).join('') + `<h2 class="fiche-titre grille-titre">Communication</h2><ul class="grille-liste">${MISSIONS.communication.map(m => `<li>${esc(m.nom)}</li>`).join('')}</ul><h2 class="fiche-titre grille-titre">Contact</h2><p class="coordonnees">${COORD}</p>`;
  $('#btnAccueil').onclick = () => { location.hash = ''; location.reload(); }; for (const b of ['#btnReels', '#btnGraph', '#btnBureau', '#btnContact']) $(b).hidden = true;
  let dernier = null;
  g.addEventListener('click', e => {
    const r = e.target.closest('button[data-k]'); if (r) { apresLecture = () => r.focus(); lire(r.dataset.k, +r.dataset.v); return; }
    const b = e.target.closest('button[data-i]'); if (!b) return;
    dernier = b; remplirFiche(P[+b.dataset.i], true); montrerFiche();
  });
  surFermeture = () => { cacherFiche(); dernier && dernier.focus(); };
  $('#fermer').textContent = 'Revenir aux projets';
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
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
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
  const plaque = (nom, couleur = true) => { const t = tex.load(`plaques/${APP}-${nom}.webp`); if (couleur) t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; return t; };
  const fondTex = plaque('fond'), lambdaTex = plaque('avant'), lumTex = plaque('lumiere', false);
  const ecran = { uRes: { value: new THREE.Vector2(1, 1) }, uLum: { value: lumTex }, uAsp: { value: 1 }, uGros: { value: 1 } };   // uAsp : largeur du cadre / largeur de l'image ; uGros : agrandissement quand la fenêtre est plus large que l'image
  const allume = { value: 0 }, assombri = { value: 1 };
  const coucheCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const couche = (t, libre = false, centre = .5) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false,
      uniforms: { uMap: { value: t }, uAsp: ecran.uAsp, uGros: ecran.uGros, uAllume: libre ? { value: 1 } : allume, uSombre: libre ? { value: 1 } : assombri, uZoom: { value: 1 }, uForce: { value: 1 }, uAlpha: { value: 1 }, uCentre: { value: centre }, uDec: { value: 0 } },
      vertexShader: `varying vec2 vUv; uniform float uAsp, uGros, uZoom, uCentre, uDec; void main(){ vUv = vec2(.5 + uDec + (uv.x - .5) * uAsp / uZoom, uCentre + (.5 + (uv.y - .5) / uGros - uCentre) / uZoom); gl_Position = vec4(position.xy, 0., 1.); }`,
      fragmentShader: `varying vec2 vUv; uniform sampler2D uMap; uniform float uAllume, uSombre, uForce, uAlpha;
        void main(){ vec4 c = texture2D(uMap, clamp(vUv, 0., 1.)); vec2 hb = max(max(-vUv, vUv - 1.), 0.); c.rgb *= uAllume * uSombre * uForce * (1. - smoothstep(0., .05, max(hb.x, hb.y))); c.a *= uAlpha; gl_FragColor = c;
        #include <colorspace_fragment>
      }`
    }));
    m.frustumCulled = false; const sc_ = new THREE.Scene(); sc_.add(m); sc_.userData.u = m.material.uniforms; return sc_;
  };
  const coucheFond = couche(fondTex), coucheLambda = couche(lambdaTex);
  const RAPPORT = MOBILE ? 1440 / 1400 : 2700 / 1150;   // proportions des images rendues
  // les panneaux prennent la lumière de Blender : on lit l'image « lumière » à leur place à l'écran
  function eclairer(mat) {
    mat.userData.lumF = { value: 1 };
    mat.onBeforeCompile = sh => {
      sh.uniforms.uLum = ecran.uLum; sh.uniforms.uRes = ecran.uRes; sh.uniforms.uAsp = ecran.uAsp; sh.uniforms.uGros = ecran.uGros; sh.uniforms.uLumF = mat.userData.lumF;
      sh.fragmentShader = 'uniform sampler2D uLum; uniform vec2 uRes; uniform float uAsp, uGros, uLumF;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        vec2 q = gl_FragCoord.xy / uRes; q = .5 + (q - .5) * vec2(uAsp, 1. / uGros);
        float lum = texture2D(uLum, clamp(q, 0., 1.)).r;
        diffuseColor.rgb *= mix(1., .28 + lum * 1.45, uLumF);`);
    };
  }

  /* le mur de panneaux */
  const mur = new THREE.Group(); scene.add(mur);
  const panneaux = [];
  const geo = new THREE.PlaneGeometry(1, 1);
  const videos = [];   // sur ordinateur, les vidéos jouent en boucle, sans le son, dans leur panneau
  // au mur : une version légère (medias/mur) ; la vraie vidéo n'est chargée que lorsqu'on ouvre le projet
  const mural = p => p.media.replace('medias/', 'medias/mur/');
  function textureVideo(p) {
    const v = document.createElement('video');
    Object.assign(v, { src: mural(p), muted: true, loop: true, playsInline: true, crossOrigin: 'anonymous', preload: 'auto' });
    v.setAttribute('playsinline', ''); v.setAttribute('muted', '');
    const t = new THREE.VideoTexture(v); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = Math.min(4, maxAniso);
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
        const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: textures[i], toneMapped: false, transparent: true })); eclairer(m.material);     // toujours « transparent » : changer en route recompilerait l'effet et ferait saccader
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
  // défiler fait avancer dans le bâtiment ; glisser sur le côté fait tourner le mur
  let elan = 0, dernierCran = 0;
  addEventListener('wheel', e => {
    if (bloque(e)) return;
    e.preventDefault();
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) { if (salle === 2 && atelier) atelier.glisser(-e.deltaX * .6); else vit = THREE.MathUtils.clamp(vit + e.deltaX * .00008, -.07, .07); return; }
    const t = performance.now(); if (t - dernierCran > 260) elan = 0; dernierCran = t;
    if (enRoute || t < repos) return;
    elan += e.deltaY; if (Math.abs(elan) > 90) { avancer(elan > 0 ? 1 : -1); elan = 0; }
  }, { passive: false });

  /* d'une salle à l'autre */
  let atelier = null, atelierPret = null;
  const films = {}, filmsPrets = {};      // passages 2 (plateau ↔ atelier), 3 (atelier ↔ bureau), 4 (bureau ↔ jardin)
  function chargerFilm(k) {
    if (!filmsPrets[k]) { filmsPrets[k] = import('./traversee.js?v=0102b').then(m => m.creerTraversee({ THREE, APP, suite: k })).then(p => { films[k] = p; taille(); if (window.__labo) window.__labo['traversee' + k] = p; }); filmsPrets[k].catch(err => { console.warn('passage indisponible', k, err); filmsPrets[k] = null; }); }
    return filmsPrets[k];
  }
  // toutes les créations, à plat : le ruban reste un décor, la galerie flotte devant la salle
  let galerie = null;
  const galeriePrete = import('./galerie.js?v=0102b').then(g => { galerie = g.creerGalerie({ projets: DATA.projets.filter(p => p.categorie === 'graphisme' || p.galerie), artistes: DATA.artistes, estVideo, vignette, esc, calme: CALME }); if (window.__labo) window.__labo.galerie = galerie; });
  galeriePrete.catch(err => console.warn('galerie indisponible', err));
  let besoins = null; const besoinsPrets = import('./besoins.js?v=0102b').then(m => { besoins = m.creerBesoins({ THREE, mobile: MOBILE, esc }); if (window.__labo) window.__labo.besoins = besoins; });
  besoinsPrets.catch(err => console.warn('suite du récit indisponible', err));
  function ouvrirGalerie(seule) { if (besoins) besoins.arreter(); if (salle !== 2 || enRoute || !galerie || galerie.ouverte) return; montrerEtiquette(null); canvas.classList.remove('survol'); atelier.effleurer(false); galerie.ouvrir(() => { pointeur.set(9, 9); repos = performance.now() + 400; }, seule === true); }
  $('#btnGalerie').onclick = () => ouvrirGalerie();
  // les réels : une histoire racontée par une ligne en 3D dans la salle
  let recit = null;
  const occupe = () => ouvert || (galerie && galerie.ouverte);
  const bloque = e => !pret || lecture || ouvert || (galerie && galerie.ouverte && !galerie.passe(e.target));
  // chaque salle est dessinée une fois, sans être vue, pendant qu'on est à l'arrêt : images et effets sont prêts avant de partir
  const aChauffer = [];
  function chauffer() {
    if (!aChauffer.length || enRoute || !pret || ouvert) return;
    const f = aChauffer.shift(); try { if (f() === false) aChauffer.push(f); } catch (err) { console.warn('préparation', err); }
  }
  let plateau = null, traversee = null, avancee = 0, salle = 0, enRoute = false, repos = 0, minuteur = 0;
  let etape = '', imageF = 0, voile = 0, nuit = 1, noirDe = 0, part = 0, dansPlateau = false;   // état du passage
  const oeilT = new THREE.Vector3(), viseT = new THREE.Vector3(), posM = new THREE.Vector3();
  const HASH = ['', '#reels', '#graphisme', '#communication', '#contact'], avancer = d => { if (!enRoute && salle === 1 && recit && recit.pas(d)) { repos = performance.now() + 750; return; } if (!enRoute && salle === 2 && besoins && besoins.pas(d)) { repos = performance.now() + 750; return; } if (!enRoute && salle === 3 && bureau && bureau.suivi.pas(d)) { repos = performance.now() + 750; return; } aller(Math.max(0, Math.min(4, salle + d))); };
  // celui qui accueille, assis au pied du λ
  let hote = null, dejaVenu = false;
  function accueillir() { if (!hote || salle || !pret) return; hote.dire(dejaVenu ? 'retour' : 'debut'); dejaVenu = true; $('#parole').classList.add('vu'); }
  // un clic et il se tait : ses réponses s'effacent, l'histoire commence
  function partirDe(n) { if (enRoute || ouvert || !pret) return; $('#parole').classList.remove('vu'); aller(n).then(() => { if (!salle) accueillir(); }); }
  import('./hote.js?v=0102b').then(m => m.creerHote({ THREE, APP, MOBILE, camera, boite: $('#parole'), esc, agir(r) { if (r.grille) $('#btnGrille').click(); else partirDe(r.salle); } }))
    .then(h => { hote = h; taille(); if (window.__labo) window.__labo.hote = h; if (pret) accueillir(); }).catch(err => console.warn('accueil indisponible', err));
  let jardin = null, jardinPret = null;
  function chargerJardin() {
    if (!jardinPret) { jardinPret = import('./jardin.js?v=0102b').then(m => m.creerJardin({ THREE, APP, gsap, uAsp: ecran.uAsp, uGros: ecran.uGros })).then(j => { jardin = j; aChauffer.push(() => { j.dessiner(renderer, coucheCam, 1, 0, 0); }); if (window.__labo) window.__labo.jardin = j; }); jardinPret.catch(err => { console.warn('jardin indisponible', err); jardinPret = null; }); }
    return jardinPret;
  }
  let bureau = null, bureauPret = null;
  function chargerBureau() {
    if (!bureauPret) { bureauPret = import('./bureau.js?v=0102b').then(m => m.creerBureau({ THREE, APP, MOBILE, uAsp: ecran.uAsp, uGros: ecran.uGros, missions: MISSIONS, esc, partir: () => aller(4) })).then(m => { bureau = m; taille(); aChauffer.push(() => { m.dessiner(renderer, coucheCam, 1, 0, 0); }); if (window.__labo) window.__labo.bureau = m; }); bureauPret.catch(err => { console.warn('bureau indisponible', err); bureauPret = null; }); }
    return bureauPret;
  }
  // l'atelier est lourd : on ne le charge que lorsqu'on approche
  function chargerAtelier() {
    if (!atelierPret) {
      atelierPret = import('./atelier.js?v=0102b').then(m => m.creerAtelier({ THREE, APP, MOBILE, gsap, tex: new THREE.TextureLoader(), couche: t => couche(t, true), uAsp: ecran.uAsp, uGros: ecran.uGros }))
        .then(a => { atelier = a; taille(); aChauffer.push(() => { a.dessiner(renderer, coucheCam, 1, 0, 0); }); if (window.__labo) window.__labo.atelier = a; });
      atelierPret.catch(err => { console.warn('atelier indisponible', err); atelierPret = null; });
      chargerFilm('2').catch(() => {});
    }
    return atelierPret;
  }
  let coupure = null; import('./coupure.js?v=0102b').then(m => { coupure = m.creerCoupure({ THREE, renderer }); if (window.__labo) window.__labo.coupure = coupure; }).catch(err => console.warn('coupure indisponible', err));      // sans film, la caméra « lâche »
  async function aller(n) {
    if (enRoute || n === salle || ouvert || !pret) return; if (galerie && galerie.ouverte) galerie.fermer(); if (besoins) besoins.arreter();
    const de = salle, sens = n > de ? 1 : 0, proche = Math.abs(n - de) === 1, suite = proche && Math.min(de, n) > 0 ? String(Math.min(de, n) + 1) : ''; enRoute = true; montrerEtiquette(null); canvas.classList.remove('survol');
    try { await plateauPret; if (n === 2) await chargerAtelier(); if (n === 3) await chargerBureau(); if (n === 4) await chargerJardin(); } catch (err) { console.warn('salle indisponible', err); enRoute = false; return; }
    salle = n; document.body.classList.toggle('en-salle', !!n); document.body.classList.toggle('en-graph', n === 2); clearTimeout(minuteur);
    $('#accueil').classList.toggle('cache', !!n); $('#reels').classList.remove('vu'); $('#graphisme').classList.remove('vu'); $('#communication').classList.remove('vu'); $('#contact').classList.remove('vu');
    [['#btnAccueil', 0], ['#btnReels', 1], ['#btnGraph', 2], ['#btnBureau', 3], ['#btnContact', 4]].forEach(([b, i]) => { if (i === n) $(b).setAttribute('aria-current', 'page'); else $(b).removeAttribute('aria-current'); });
    try { history.replaceState(null, '', n ? HASH[n] : location.pathname + location.search); } catch {}
    $('#parole').classList.remove('vu'); if (n) videos.forEach(v => v.pause()); if (de === 1) { plateau.sortir(); if (recit) await recit.sortir(); }
        // la vraie traversée ; si la vidéo ne part pas (téléphone en économie d'énergie…), un simple passage au noir
    const calme = matchMedia('(prefers-reduced-motion: reduce)').matches, film = proche && !calme ? (suite ? films[suite] : traversee) : null;
    if (de === 2) { const c = atelier.calmer(); if (film || !coupure || calme) await c; } if (de === 3) { bureau.sortir(); if (film) await gsap.to({}, { duration: .9 }); } if (n === 3 && !film) bureau.entrer(); if (de === 4) await jardin.sortir(film);
    imageF = sens ? 0 : 1e3; voile = 0; plateau.regarder(); if (film) etape = (sens ? 'aller' : 'retour') + suite;
    try {
      if (!film) throw new Error('sans film');
      await film.jouer(sens, (f, debut) => { imageF = f; voile = Math.min(1, debut); });
      // la vidéo reste sur sa dernière image pendant que l'image fixe, plus fine, la remplace
      const o = { v: 1 }; etape = 'pose' + suite; if (n === 3) bureau.entrer(); if (n === 4) jardin.entrer(); await gsap.to(o, { v: 0, duration: .5, ease: 'none', onUpdate: () => { voile = o.v; } });
    } catch (err) {
      const o = { v: 1 }, c = calme ? null : coupure; etape = 'noir'; noirDe = de; voile = 0;
      if (c) {
        await c.couper(); noirDe = n; if (n === 3) bureau.entrer(); if (n === 4) jardin.entrer();
        await new Promise(oui => requestAnimationFrame(() => requestAnimationFrame(oui))); await c.baver();
      } else {
      await gsap.to(o, { v: 0, duration: .5, onUpdate: () => { nuit = o.v; } }); noirDe = n; if (n === 3) bureau.entrer(); if (n === 4) jardin.entrer();
      await gsap.to(o, { v: 1, duration: .8, onUpdate: () => { nuit = o.v; } });
      }
    }
    etape = ''; avancee = n; nuit = 1; voile = 0; plateau.regarder(); enRoute = false; repos = performance.now() + 500;
    if (!n) { videos.forEach(v => v.play().catch(() => {})); accueillir(); }
    if (n === 1) { plateau.entrer(); traversee && traversee.preparerRetour(); $('#reels').classList.add('vu'); recit && recit.entrer(); chargerAtelier().catch(() => {}); }
    if (n === 2) { films[2] && films[2].preparerRetour(); atelier.entrer(); $('#graphisme').classList.add('vu'); { const vite = new Promise(oui => setTimeout(oui, 2600)); Promise.all([besoinsPrets.then(() => besoins.raconter(de === 1)), galeriePrete.then(() => Promise.race([galerie.charger(), vite]))]).then(([oui]) => { if (oui) ouvrirGalerie(true); }).catch(() => {}); } chargerBureau().catch(() => {}); chargerFilm('3').catch(() => {}); }
    if (n === 3) { $('#communication').classList.add('vu'); films[3] && films[3].preparerRetour(); chargerJardin().catch(() => {}); chargerFilm('4').catch(() => {}); }
    if (n === 4) { films[4] && films[4].preparerRetour(); $('#contact').classList.add('vu'); }
  }
  $('#btnAccueil').onclick = $('#retourAccueil').onclick = () => aller(0); $('#btnReels').onclick = () => aller(1); $('#btnGraph').onclick = () => aller(2); $('#btnContact').onclick = () => aller(4); $('#btnBureau').onclick = $('#avancer3').onclick = $('#galSortie').onclick = () => aller(3);
  apresLecture = () => { if (salle === 1) { plateau.entrer(); recit && recit.reprendre(); canvas.focus && canvas.focus(); } };
  function lireEcran(k, i = 0) { plateau.sortir(); lire(k, i); }
  // les deux boucles que montre le moniteur de la caméra
  const videosPage = {};
  for (const k of ['basic', 'avance']) { const v = videosPage[k] = document.createElement('video'); v.muted = v.loop = v.playsInline = true; v.preload = 'none'; v.src = REELS[k].boucle; }
  canvas.addEventListener('pointerdown', e => {
    if (ouvert) { fermer(); return; }   // toucher la scène autour du panneau ouvert le remet au mur
    tire = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now() }; deplace = 0;
    canvas.setPointerCapture(e.pointerId); canvas.classList.add('tire');
  });
  canvas.addEventListener('pointermove', e => {
    pointeur.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    const et = $('#etiquette'); et.style.left = e.clientX + 'px'; et.style.top = e.clientY + 'px';
    if (!tire || !pret) return;
    const dx = e.clientX - tire.x, dy = e.clientY - tire.y; tire.x = e.clientX; tire.y = e.clientY;
    deplace += Math.abs(dx) + Math.abs(dy);
    if (salle === 2 && !enRoute && atelier) { if (e.pointerType !== 'mouse' || deplace > 6) atelier.glisser(dx); return; }
    if (salle || enRoute) return;
    const d = -dx * (MOBILE ? .0044 : .0030);
    rot += d; vit = d * .9;
  });
  const lacher = e => {
    if (!tire) return;
    canvas.classList.remove('tire');
    const clic = deplace < (MOBILE ? 14 : 7), gx = e.clientX - tire.x0, gy = e.clientY - tire.y0;
    tire = null;
    // glisser vers le haut : on avance ; vers le bas : on revient
    if (!clic && pret && Math.abs(gy) > 60 && Math.abs(gy) > Math.abs(gx) * 1.4) { avancer(gy < 0 ? 1 : -1); return; }
    if (salle === 2 && clic && !enRoute && besoins && besoins.actif) { besoins.pas(1); return; }
    if (salle === 2 && clic && !enRoute && !occupe()) { pointeur.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); if (atelier.viser(pointeur)) ouvrirGalerie(); return; }
    if (salle === 1 && clic && !enRoute && recit && recit.temps < 5) { recit.pas(1); return; }
    if (salle) return;
    if (clic && pret && !ouvert && !enRoute) {
      pointeur.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
      if (hote && hote.touche(pointeur)) { partirDe(1); return; }
      const m = viser(); if (m) ouvrir(m);
    }
  };
  canvas.addEventListener('pointerup', lacher);
  canvas.addEventListener('pointercancel', () => { tire = null; canvas.classList.remove('tire'); });
  canvas.addEventListener('pointerleave', () => { if (!tire) pointeur.set(9, 9); });
  addEventListener('keydown', e => {
    if (bloque(e)) return;
    if (e.key === 'ArrowDown' || e.key === 'PageDown') avancer(1);
    if (e.key === 'ArrowUp' || e.key === 'PageUp') avancer(-1);
    if (salle === 2 && atelier) { if (e.key === 'ArrowLeft') atelier.glisser(40); if (e.key === 'ArrowRight') atelier.glisser(-40); return; }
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
    const vh = 2 * dist * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / camera.zoom, vw = vh * camera.aspect;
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
    remplirFiche(p, false); $('#fermer').firstChild.textContent = 'Remettre au mur ';
    const act = $('#ficheActions');
    if (estVideo(p)) {
      if (MOBILE) {
        // téléphone : pas de vidéo en texture, on la lit dans la fiche
        const b = document.createElement('button'); b.type = 'button'; b.className = 'bouton'; b.textContent = 'Lire la vidéo';
        b.onclick = () => { $('#ficheMedia').style.display = 'block'; $('#ficheMedia').innerHTML = `<video src="${esc(p.media)}" controls playsinline autoplay></video>`; b.remove(); };
        act.prepend(b);
      } else {
        const vv = vidParProjet.get(p.id);
        if (vv) {
          videoOuverte = vv.v; vv.v.src = p.media; vv.v.muted = false; vv.v.play().catch(() => {});
          const b = document.createElement('button'); b.type = 'button'; b.className = 'bouton'; b.textContent = 'Couper le son';
          b.onclick = () => { vv.v.muted = !vv.v.muted; b.textContent = vv.v.muted ? 'Mettre le son' : 'Couper le son'; };
          const b2 = document.createElement('button'); b2.type = 'button'; b2.className = 'bouton'; b2.textContent = 'Pause';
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
        const vv = vidParProjet.get(m.userData.p.id); if (vv) { vv.v.src = mural(m.userData.p); vv.v.muted = true; vv.v.play().catch(() => {}); }
        m.material.map = vv && vv.ok ? vv.t : textures[m.userData.i]; m.material.needsUpdate = true;
        m.userData.retour = false; ouvert = null;
        canvas.focus && canvas.focus();
      }
    });
  }

  function montrerEtiquette(m) {
    const et = $('#etiquette');
    if (!m || MOBILE) { et.classList.remove('vu'); return; }
    const p = m.userData.p, sp = document.createElement('span'); sp.textContent = p.pour || CAT[p.categorie]; et.replaceChildren(p.titre, sp);
    et.classList.add('vu');
  }

  /* boucle */
  const sombre = { v: 1 };
  const horloge = new THREE.Clock();
  function taille() {
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    // fenêtre plus large que l'image : on agrandit un peu, décor et 3D ensemble, au lieu de laisser des bords vides
    const gros = camera.zoom = ecran.uGros.value = Math.max(1, Math.min(1.4, camera.aspect / RAPPORT)); camera.updateProjectionMatrix();
    renderer.getDrawingBufferSize(ecran.uRes.value);
    ecran.uAsp.value = camera.aspect / RAPPORT / gros;
    if (plateau) { plateau.cam.zoom = gros; plateau.taille(innerWidth, innerHeight, renderer.getPixelRatio()); } if (recit) recit.taille(innerWidth, innerHeight);
    if (traversee) traversee.taille(camera.aspect);
    Object.values(films).forEach(f => f.taille(camera.aspect));
    if (hote) hote.taille(innerHeight * gros, renderer.getPixelRatio());
    if (atelier) { atelier.cam.zoom = gros; atelier.taille(innerWidth, innerHeight); }
    if (bureau) { bureau.cam.zoom = gros; bureau.taille(innerWidth, innerHeight, renderer.getPixelRatio()); }
  }
  addEventListener('resize', taille); taille();
  let plateauPret = new Promise(() => {});

  // trajectoire de l'intro : la caméra plonge dans le tunnel puis se pose face au λ
  camera.position.copy(CAM); camera.lookAt(VISE);

  function image() { rendre(); if (coupure && coupure.active) coupure.dessiner(); }
  function rendre() {
    const dt = Math.min(horloge.getDelta(), .05), t = horloge.elapsedTime;
    ciel.material.uniforms.uTime.value = t;
    allume.value = Math.min(1, Math.max(0, (intro - .05) / .5)) * (.94 + .06 * Math.sin(t * 9) * (intro < .6 ? 1 : 0));

    // le mur tourne avec inertie
    if (!tire) { rot += vit; vit *= Math.pow(.93, dt * 60); }
    if (Math.abs(vit) < 1e-5) vit = 0;
    const spin = (1 - intro_e()) * Math.PI * 2.2;
    mur.rotation.y = rot + spin;

    // survol
    if (pret && !salle && !enRoute && !ouvert && !tire && !MOBILE) {
      const lui = hote && hote.touche(pointeur), m = lui ? null : viser();
      if (m !== survole) { survole = m; montrerEtiquette(m); }
      canvas.classList.toggle('survol', !!m || !!lui);
    }
    if (salle === 2 && atelier && !enRoute) {
      atelier.tenu = !!tire;
      if (!MOBILE && !tire && !occupe()) { if (pointeur.x < 5) atelier.suivre(pointeur.x); const z = pointeur.x < 5 && atelier.viser(pointeur); atelier.effleurer(z); canvas.classList.toggle('survol', z); }
    }
    const e = intro_e();
    for (const m of panneaux) {
      if (m === ouvert) continue;
      const u = m.userData;
      u.avance += ((m === survole ? 1 : 0) - u.avance) * Math.min(1, dt * 10);
      placer(m, e);
      let c = (.8 + .2 * u.avance) * sombre.v * nuit, o = 1;
      if (part > 0) {          // pendant la traversée, les panneaux devant l'ouverture s'effacent pour laisser passer
        m.getWorldPosition(posM); const devant = posM.z < 0 ? 1 - Math.min(1, Math.max(0, (Math.abs(posM.x) - 3.4) / 1.2)) : 0;
        o = 1 - devant * Math.min(1, Math.max(0, (part - .10) / .16)); o *= 1 - Math.min(1, Math.max(0, (part - .50) / .10));
      }
      if (m.material.userData.lumF) m.material.userData.lumF.value = 1 - Math.min(1, part / .08);
      m.visible = o > .01; m.material.opacity = o;
      m.material.color.setScalar(c);
    }

    // particules qui montent doucement
    const pa = pg.attributes.position.array;
    for (let i = 1; i < pa.length; i += 3) { pa[i] += dt * .16; if (pa[i] > HAUT + 6) pa[i] = 0; }
    pg.attributes.position.needsUpdate = true;

    // les couches : ciel et panneaux en 3D, décor et λ rendus dans Blender
    chauffer();
    renderer.clear();
    // où en est la caméra : grande salle, traversée filmée, ou plateau
    const lieu = etape === 'noir' ? noirDe : etape.startsWith('pose') ? salle : etape ? -1 : avancee;
    const passage = /^(aller|retour)([234])$/.exec(etape), couche2 = films[etape.slice(-1)];
    if (passage) {          // plateau ↔ atelier ↔ bureau ↔ jardin : la salle quittée, puis la vraie prise de vue
      const k = +passage[2], vers = passage[1] === 'aller', quittee = vers ? k - 1 : k; part = 1; couche2.u.uAlpha.value = voile;
      if (voile < 1) { if (quittee === 1) plateau.decor(renderer, coucheCam, 1, 1); else [0, 0, atelier, bureau, jardin][quittee].dessiner(renderer, coucheCam, 1, dt, t); }
      if (voile > 0) renderer.render(couche2.fond, coucheCam);
      if (k === 2) { const g = Math.min(imageF, couche2.N - 1); couche2.pose(g, oeilT, viseT); if (oeilT.z > -5) { plateau.regarder(oeilT, viseT); plateau.points3D(renderer, !vers && g < couche2.N * .26, dt, t, 1); } }
      qualite(dt); requestAnimationFrame(image); return;
    }
    const finPose = () => { if (voile > 0 && couche2 && etape.startsWith('pose')) { couche2.u.uAlpha.value = voile; renderer.render(couche2.fond, coucheCam); } };
    if (lieu === 4) { part = 1; jardin.dessiner(renderer, coucheCam, nuit, dt, t); finPose(); qualite(dt); requestAnimationFrame(image); return; }
    if (lieu === 3) { part = 1; bureau.dessiner(renderer, coucheCam, nuit, dt, t); finPose(); qualite(dt); requestAnimationFrame(image); return; }
    if (lieu === 2) {
      part = 1; atelier.dessiner(renderer, coucheCam, nuit, dt, t);
      finPose();
      qualite(dt); requestAnimationFrame(image); return;
    }
    const tv = etape.endsWith('2') ? films[2] : traversee;
    const f = etape === 'aller' || etape === 'retour' ? imageF : 0, film = voile > 0 && tv && etape !== 'noir', chezReels = lieu === 1 ? 1 : 0;
    if (traversee && (etape === 'aller' || etape === 'retour')) {
      const g = Math.min(f, traversee.N - 1); traversee.pose(g, oeilT, viseT); camera.position.copy(oeilT); camera.lookAt(viseT); part = g / (traversee.N - 1);
      if (plateau) { oeilT.z -= traversee.C.decalage; viseT.z -= traversee.C.decalage; plateau.regarder(oeilT, viseT); dansPlateau = oeilT.z < 8.6; }
    } else { camera.position.copy(CAM); camera.lookAt(VISE); part = chezReels ? 1 : 0; dansPlateau = !!chezReels; if (plateau) plateau.regarder(); }
    coucheFond.userData.u.uForce.value = coucheLambda.userData.u.uForce.value = nuit;
    const formes = etape === 'retour' ? false : etape === 'aller' ? part > .78 : !!chezReels;
    if (film) { tv.u.uAlpha.value = voile; }
    if (plateau && (chezReels || (film && voile >= 1 && dansPlateau) || (etape === 'retour' && dansPlateau))) {
      const jour = nuit * (recit && chezReels ? recit.lumiere : 1); if (voile < 1) plateau.decor(renderer, coucheCam, 1, jour);
      if (film) renderer.render(tv.fond, coucheCam);
      plateau.points3D(renderer, formes, dt, t, jour); if (recit && chezReels && voile < 1) recit.dessiner(renderer, dt, t, !!lecture || enRoute);
      qualite(dt); requestAnimationFrame(image); return;
    }
    camera.layers.set(0);
    if (CIEL) renderer.render(cielScene, camera);
    if (!film || voile < 1) renderer.render(coucheFond, coucheCam);
    if (film) renderer.render(tv.fond, coucheCam);
    renderer.clearDepth();
    renderer.render(scene, camera);
    if (!film || voile < 1) renderer.render(coucheLambda, coucheCam);
    if (film) renderer.render(tv.devant, coucheCam);
    camera.layers.set(1);
    renderer.render(scene, camera);
    camera.layers.set(0); if (hote && !film) hote.dessiner(renderer, pret && !salle && !ouvert, pointeur, dt, t, nuit);
    qualite(dt);
    requestAnimationFrame(image);
  }
  const intro_e = () => intro;

  // qualité adaptative : si l'appareil peine vraiment (moins de ~36 images/s), on allège par paliers.
  // On laisse passer le chargement, on touche d'abord aux effets, et la netteté garde toujours un plancher.
  let niveau = 0, echant = [], attente = 5;
  const nettete = r => renderer.setPixelRatio(Math.min(renderer.getPixelRatio(), r));
  function qualite(dt) {
    if (!pret || niveau >= 3 || location.search.includes('debug')) return;
    if (enRoute) { attente = 2; echant = []; return; }           // une salle se charge ou se traverse : mesure faussée
    if (attente > 0) { attente -= Math.min(dt, .1); return; }
    echant.push(dt);
    if (echant.length < 120) return;
    const med = echant.sort((a, b) => a - b)[60]; echant = [];    // la médiane ignore les à-coups isolés
    if (med < 1 / 36) { attente = 8; return; }
    niveau++; attente = 2;
    if (niveau === 1) { ciel.material.defines.STEPS = 3; ciel.material.defines.OCT = 2; ciel.material.needsUpdate = true; particules.visible = false; }
    if (niveau === 2) nettete(1.6);
    if (niveau === 3) nettete(1.3);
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
    manager.onLoad = () => {};
    // la salle suivante se charge pendant qu'on regarde celle-ci
    plateauPret = import('./plateau.js?v=0102b').then(m => m.creerPlateau({ THREE, APP, MOBILE, videosPage, tex: new THREE.TextureLoader(), couche: t => couche(t, true) })).then(async p => { plateau = p; try { recit = (await import('./recit.js?v=0102b')).creerRecit({ THREE, REELS, cam: p.cam, esc, lire: lireEcran, partir: n => aller(n) }); } catch (err) { console.warn('récit indisponible', err); } taille(); aChauffer.push(() => p.pret() && void (p.decor(renderer, coucheCam, 1, 1), p.points3D(renderer, false, 0, 0, 1))); if (window.__labo) { window.__labo.plateau = p; window.__labo.recit = recit; } });
    plateauPret.catch(() => {});
    import('./traversee.js?v=0102b').then(m => m.creerTraversee({ THREE, APP })).then(p => { traversee = p; taille(); aChauffer.push(() => { renderer.render(p.fond, coucheCam); renderer.render(p.devant, coucheCam); }); if (window.__labo) window.__labo.traversee = p; }).catch(err => console.warn('traversée indisponible', err));
    const anim = { e: 0 };
    const tl = gsap.to(anim, {
      e: 1, duration: 4.2, paused: true, ease: 'power2.inOut', onUpdate: () => { intro = anim.e; },
      onComplete: () => { intro = 1; pret = true; accueillir(); const i = HASH.indexOf(location.hash); if (i > 0) aller(i); }
    });
    // l'écran d'ouverture porte le nom et la phrase : on laisse le temps de les lire, puis la salle s'ouvre
    let leve = false; const lever = () => { if (leve) return; leve = true; $('#chargement').classList.add('fini'); tl.play(); setTimeout(() => $('#accueil').classList.remove('cache'), 2600); };
    nomLu.then(t => setTimeout(lever, location.hash ? 0 : Math.max(0, t + 2600 - performance.now())));
    // un clic ou un défilement pendant l'intro l'accélère
    const presser = () => { lever(); tl.timeScale(3.5); };
    addEventListener('pointerdown', presser, { once: true });
    addEventListener('wheel', presser, { once: true, passive: true });
  };
  if (location.search.includes('debug')) (gsap.ticker.lagSmoothing(0), window.__labo = { camera, scene, renderer, ciel, panneaux, videos, particules, allume, aller, get avancee() { return avancee; }, set avancee(v) { avancee = v; }, get etat() { return { etape, imageF, voile, part, dansPlateau, salle, enRoute }; } });
  requestAnimationFrame(image);
}
