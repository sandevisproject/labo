// La coupure : quand on change de salle sans passage filmé, la caméra « lâche ». L'image part en fausses couleurs,
// se fige, puis bave vers le bas et laisse voir la salle suivante, qui retrouve ses vraies couleurs.
export function creerCoupure({ THREE, renderer }) {
  const LACHE = .42, BAVE = 1.75;      // durées, en secondes
  const u = { uImage: { value: null }, uAvant: { value: null }, uT: { value: 0 }, uP: { value: 0 }, uFaux: { value: 0 }, uDt: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) }, uGraine: { value: 0 } };
  const commun = `precision highp float; varying vec2 vUv; uniform sampler2D uImage, uAvant; uniform float uT, uP, uFaux, uDt, uGraine; uniform vec2 uRes;
    float h1(float x){ return fract(sin(x * 91.17 + uGraine) * 43758.5453); }
    float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7)) + uGraine) * 43758.5453); }
    float lisse(float x){ float i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(h1(i), h1(i + 1.), f); }
    float lum(vec3 c){ return dot(c, vec3(.3, .59, .11)); }
    vec3 faux(vec3 c, float k){
      float l = 1. - exp(-1.75 * lum(c)); l = clamp(l + .22 * (c.r - c.b), 0., 1.);
      vec3 p = mix(vec3(.03, .02, .13), vec3(.13, .08, .86), smoothstep(.04, .26, l)); p = mix(p, vec3(.95, .06, .50), smoothstep(.24, .48, l));
      p = mix(p, vec3(1., .46, .08), smoothstep(.48, .68, l)); p = mix(p, vec3(.88, 1., .30), smoothstep(.74, .90, l)); p = mix(p, vec3(.75, 1., .98), smoothstep(.92, 1., l));
      return mix(c, p, k); }
    float colonne(float x){ float a = x * uRes.x / uRes.y; return .50 * lisse(a * 7.) + .32 * lisse(a * 31. + 9.) + .18 * lisse(a * 140. + 40.); }
    float cede(vec2 q){ float b = h2(floor(q * uRes / (uRes.y / 34.))); return smoothstep(0., .025, uP * 1.28 - (.62 * colonne(q.x) + .44 * (1. - q.y) + .10 * b)); }`;
  const passe = corps => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: u,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: commun + corps }));
    m.frustumCulled = false; const s = new THREE.Scene(); s.add(m); return s;
  };
  // 1. la caméra lâche : bandes décalées, couleurs séparées, puis fausses couleurs
  const lache = passe(`void main(){
      float g = floor(uT * 14.), b = floor(vUv.y * (7. + 9. * h1(g))), d = (h2(vec2(b, g)) - .5) * step(.62, h2(vec2(b, g + 5.))) * .14 * uFaux; vec2 q = vec2(fract(vUv.x + d), vUv.y); float e = .007 * uFaux;
      vec3 c = vec3(texture2D(uImage, q + vec2(e, 0.)).r, texture2D(uImage, q).g, texture2D(uImage, q - vec2(e, 0.)).b);
      gl_FragColor = vec4(faux(c, uFaux) * (1. - .10 * uFaux * step(.5, fract(vUv.y * 170.))), 1.); }`);
  // 2. la bave : chaque image repart de la précédente, les blocs glissent et les clairs coulent sur les sombres
  const bave = passe(`void main(){
      vec2 t = vec2(uRes.y / 26.) / uRes, b = (floor(vUv / t) + .5) * t; float n = h2(floor(vUv / t) + floor(uT * 5.));
      vec2 gr = vec2(lum(texture2D(uImage, b + vec2(t.x, 0.)).rgb) - lum(texture2D(uImage, b - vec2(t.x, 0.)).rgb), lum(texture2D(uImage, b + vec2(0., t.y)).rgb) - lum(texture2D(uImage, b - vec2(0., t.y)).rgb));
      vec2 q = clamp(vUv - uDt * step(.45, n) * (gr * .55 + vec2((n - .72) * .22, 0.)), 0., 1.); vec3 c = texture2D(uAvant, q).rgb;
      float v = uDt * (.05 + 1.15 * pow(1. - colonne(vUv.x), 3.)) * smoothstep(0., .25, uT); float l = lum(c), sg = step(.46, lisse(vUv.x * uRes.x / uRes.y * 11. + 70.)) * 2. - 1.;      // selon la colonne, ce sont les clairs ou les sombres qui coulent
      for (int i = 1; i <= 6; i++) { vec3 s = texture2D(uAvant, vec2(q.x, min(1., q.y + v * float(i) / 6.))).rgb; float ls = lum(s); if ((ls - l) * sg > -.012) { c = s; l = ls; } }
      gl_FragColor = vec4(c, 1.); }`);
  // 3. à l'écran : ce qui a coulé découvre la nouvelle salle
  const ecran = passe(`void main(){
      float k = cede(vUv), bord = k * (1. - cede(vUv + vec2(0., -.03))); vec2 q = vec2(vUv.x, min(1., vUv.y + .05 * bord));
      vec3 n = faux(texture2D(uImage, q).rgb, uFaux), a = texture2D(uAvant, vUv).rgb; gl_FragColor = vec4(mix(a, n, k), 1.); }`);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), v2 = new THREE.Vector2(), zero = new THREE.Vector2();
  let etat = '', t = 0, avant = 0, fini = null, copie = null, A = null, B = null, noir = false;
  const preparer = () => {
    renderer.getDrawingBufferSize(v2); if (copie && copie.image.width === v2.x && copie.image.height === v2.y) return;
    liberer(); copie = new THREE.FramebufferTexture(v2.x, v2.y); copie.minFilter = copie.magFilter = THREE.LinearFilter; copie.generateMipmaps = false;
    const k = Math.min(1, 1500 / Math.max(v2.x, v2.y)), o = { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false };
    A = new THREE.WebGLRenderTarget(Math.round(v2.x * k), Math.round(v2.y * k), o); B = A.clone(); u.uRes.value.copy(v2);
  };
  const liberer = () => { [copie, A, B].forEach(x => x && x.dispose()); copie = A = B = null; };
  const capturer = () => { if (+THREE.REVISION >= 165) renderer.copyFramebufferToTexture(copie, zero); else renderer.copyFramebufferToTexture(zero, copie); u.uImage.value = copie; };
  const vers = (cible, scene) => { renderer.setRenderTarget(cible); renderer.render(scene, cam); renderer.setRenderTarget(null); };
  const lancer = e => new Promise(oui => { etat = e; t = 0; avant = performance.now(); fini = oui; });
  return {
    get active() { return !!etat; }, get etat() { return etat; },
    // la salle quittée lâche ; la promesse se termine quand l'image est figée
    couper() { u.uGraine.value = Math.random() * 60; return lancer('lache'); },
    // la nouvelle salle est en place dessous : l'ancienne coule
    baver() { return lancer('bave'); },
    arreter() { etat = ''; liberer(); },
    // à appeler après chaque image du site, tant que l'effet est actif
    dessiner() {
      if (!etat) return; const m = performance.now(), dt = Math.min(.05, (m - avant) / 1e3); avant = m;      // un accroc ne fait pas sauter l'effet
      if (etat === 'figee') { u.uP.value = 0; u.uFaux.value = 1; renderer.render(ecran, cam); return; }
      t += dt; u.uT.value = t; u.uDt.value = dt; preparer(); capturer();
      if (etat === 'lache') {
        u.uFaux.value = Math.min(1, t / .16) ** 2; renderer.render(lache, cam);
        if (t >= LACHE) { vers(A, lache); u.uAvant.value = A.texture; etat = 'figee'; fini(); }
        return;
      }
      vers(B, bave); [A, B] = [B, A]; u.uAvant.value = A.texture;
      const p = Math.min(1, t / BAVE), r = Math.max(0, Math.min(1, (p - .10) / .66)); u.uP.value = r * r * (3 - 2 * r); const f = Math.max(0, Math.min(1, (p - .50) / .50)); u.uFaux.value = 1 - f * f * (3 - 2 * f);
      renderer.render(ecran, cam); if (p >= 1) { etat = ''; liberer(); fini(); }
    }
  };
}
