// La salle contact : le jardin (blender/jardin.py), où une grappe d'écrans descend du ciel et flotte, accrochée à rien.
// Trois couches rendues séparément, le jardin, la grappe et son halo ; ici on les anime ensemble, avec le reflet dans l'eau.
export async function creerJardin({ THREE, APP, gsap, uAsp, uGros }) {
  const base = `plaques/${APP}-`, ch = new THREE.TextureLoader();
  const image = (f, pre) => new Promise((ok, non) => ch.load(f, t => { t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.premultiplyAlpha = !!pre; t.needsUpdate = true; ok(t); }, undefined, non));
  const [J, fond, grappe, halo, ecrans, masque] = await Promise.all([fetch(base + 'jardin.json').then(r => r.json()), image(base + 'jardin.webp'), image(base + 'grappe.webp', true), image(base + 'grappe-halo.webp'), image(base + 'grappe-ecrans.webp'), image(base + 'jardin-masque.webp')]);
  ecrans.magFilter = ecrans.minFilter = THREE.NearestFilter;
  const u = { uFond: { value: fond }, uGrappe: { value: grappe }, uHalo: { value: halo }, uEcrans: { value: ecrans }, uMasque: { value: masque }, uAsp, uGros, uT: { value: 0 }, uForce: { value: 1 }, uHaut: { value: 1.2 }, uLum: { value: 0 }, uEau: { value: J.eau }, uCentre: { value: J.centre } };
  const scene = new THREE.Scene(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: u,
    vertexShader: 'varying vec2 vUv; uniform float uAsp, uGros; void main(){ vUv = vec2(.5 + (uv.x - .5) * uAsp, .5 + (uv.y - .5) / uGros); gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `varying vec2 vUv; uniform sampler2D uFond, uGrappe, uHalo, uEcrans, uMasque; uniform float uT, uForce, uHaut, uLum, uEau, uCentre;
      float h1(float n){ return fract(sin(n * 91.345) * 47453.5453); }
      float dans(vec2 q){ vec2 a = step(0., q) * step(q, vec2(1.)); return a.x * a.y; }
      // où lire la grappe : elle flotte, se balance à peine, et ses câbles ondulent en bas et en haut
      vec2 place(vec2 q){
        q.y -= uHaut + .007 * sin(uT * .55);
        float bas = smoothstep(.36, .0, q.y), haut = smoothstep(.86, 1.05, q.y);
        q.x += (q.y - .6) * .010 * sin(uT * .37);
        q.x += bas * .0050 * sin(uT * .9 + q.y * 16. + q.x * 24.) + haut * .0035 * sin(uT * .8 + q.y * 14. + q.x * 30.);
        return q; }
      vec4 lire(vec2 q){
        vec4 g = texture2D(uGrappe, q) * dans(q); float n = floor(texture2D(uEcrans, q).r * 31.875 + .5);
        if (n > .5) {          // chaque écran vit sa vie : une respiration, et de temps en temps un sursaut
          float s = .90 + .10 * sin(uT * (.5 + h1(n)) + n * 2.), c = floor(uT * 7.), e = step(.965, h1(n * 7. + c)); s *= 1. - .45 * e;
          float l = exp(-60. * abs(fract(q.y * 3. + uT * .11 + h1(n)) - .5)); g.rgb *= s * uLum + l * .22 * uLum; }
        else g.rgb *= mix(.35, 1., uLum);
        return g; }
      void main(){
        vec2 q = clamp(vUv, .002, .998), m = texture2D(uMasque, q).rg, v = q + vec2(sin(q.x * 31. + q.y * 17. + uT * .9), .5 * sin(q.x * 47. + uT * 1.2)) * .0011 * m.g;
        vec3 c = texture2D(uFond, v).rgb;
        float eau = m.r;                                       // l'eau seule ondule, pas la pierre ni les nénuphars
        vec2 on = vec2(sin(q.y * 95. + uT * 1.1) + .6 * sin(q.y * 210. - uT * 1.6 + q.x * 12.), 0.) * .0022 * eau;
        vec2 qo = clamp(q + on * 1.2, .002, .998); c = mix(c, texture2D(uFond, qo).rgb, eau * smoothstep(.6, .95, texture2D(uMasque, qo).r));
        float pres = 1. - smoothstep(.0, .7, uHaut); c *= mix(.62, 1., pres * uLum);          // elle éclaire le jardin en approchant
        // le reflet
        vec2 r = place(vec2(q.x, 2. * uEau - q.y) + on * 2.2); vec4 gr = lire(r); vec3 hr = texture2D(uHalo, clamp(r, 0., 1.)).rgb * dans(r) * uLum;
        c = mix(c, c * (1. - gr.a * .5) + gr.rgb * .42 + hr * .30, eau * smoothstep(uEau + .02, uEau - .03, q.y));
        vec2 p = place(q); vec4 g = lire(p); c = c * (1. - g.a) + g.rgb;
        vec3 h = texture2D(uHalo, clamp(p, 0., 1.)).rgb * dans(p) * uLum * (.94 + .06 * sin(uT * .8)); c = 1. - (1. - c) * (1. - min(h, .85));
        vec2 hb = max(max(-vUv, vUv - 1.), 0.);
        gl_FragColor = vec4(c * (1. - smoothstep(0., .05, max(hb.x, hb.y))) * uForce, 1.); }` })); quad.frustumCulled = false; scene.add(quad);
  return {
    u,
    // elle tombe du ciel, éteinte, ralentit au-dessus de l'eau, puis s'allume
    entrer() { gsap.killTweensOf([u.uHaut, u.uLum]); u.uHaut.value = 1.15; u.uLum.value = 0; gsap.to(u.uHaut, { value: 0, duration: 3.4, delay: .5, ease: 'back.out(1.05)' }); gsap.to(u.uLum, { value: 1, duration: 1.8, delay: 1.5, ease: 'power2.inOut' }); },
    // avec le film, la grappe remonte d'abord : le film montre le jardin sans elle
    sortir(film) { gsap.killTweensOf([u.uHaut, u.uLum]); gsap.to(u.uLum, { value: 0, duration: .5 }); return film ? gsap.to(u.uHaut, { value: 1.15, duration: 1.1, ease: 'power2.in' }).then(() => {}) : null; },
    dessiner(renderer, camera, force, dt, t) { u.uForce.value = force; u.uT.value = t; renderer.render(scene, camera); }
  };
}
