// Les silhouettes en nuage de points, communes au plateau et au bureau (points calculés par blender/plateau_points.py).
// Trois couches : une ombre très douce, le corps en grains flous, et une brume de particules qui s'en échappe sans arrêt.
const BRUME = 2.4;          // particules de brume pour un point du corps
export function creerPoints({ THREE, infos, brut, MOBILE }) {
  const n0 = infos.n, pos0 = new Uint16Array(brut, 0, n0 * 3), col0 = new Uint8Array(brut, n0 * 6, n0 * 4), corps = [], masse = [];
  for (let i = 0; i < n0; i++) (col0[i * 4 + 2] > 127 ? masse : corps).push(i);
  const nb = Math.round(corps.length * BRUME), n = n0 + nb, pos = new Uint16Array(n * 3), col = new Uint8Array(n * 4), al = new Float32Array(n * 4), dif = new Float32Array(n * 4);
  const normal = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(6.2832 * Math.random());
  let k = 0;
  const poser = (i, etale) => {
    pos.set(pos0.subarray(i * 3, i * 3 + 3), k * 3); col.set(col0.subarray(i * 4, i * 4 + 4), k * 4);
    for (let j = 0; j < 4; j++) al[k * 4 + j] = Math.random();
    dif.set([normal(), normal(), normal(), etale], k * 4); k++;
  };
  // dif.w : 0 = ombre, négatif = corps (léger flou), positif = brume (distance parcourue, en mètres)
  for (const i of masse) poser(i, 0);
  for (let j = 0; j < nb; j++) poser(corps[Math.random() * corps.length | 0], .04 + .12 * -Math.log(1 - Math.random() * .97));
  for (const i of corps) poser(i, -(.006 + .034 * Math.random() ** 2));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3, true)); g.setAttribute('aCol', new THREE.BufferAttribute(col, 4, true));
  g.setAttribute('aAl', new THREE.BufferAttribute(al, 4)); g.setAttribute('aDif', new THREE.BufferAttribute(dif, 4));
  const oeil = new THREE.Vector3(...infos.cam[0]);
  const u = { uMin: { value: new THREE.Vector3(...infos.min) }, uMax: { value: new THREE.Vector3(...infos.max) }, uForme: { value: 0 }, uPix: { value: 1 }, uMini: { value: 1 }, uTan: { value: Math.tan(infos.cam[2] * Math.PI / 360) }, uTemps: { value: 0 }, uSombre: { value: 1 }, uCou: { value: new THREE.Vector3(0, 99, 0) }, uTete: { value: new THREE.Vector2() }, uVoix: { value: 0 }, uFond: { value: .13 }, uPeu: { value: 1 }, uOeil: { value: oeil }, uAxe: { value: new THREE.Vector3(...infos.cam[1]).sub(oeil).normalize() } };
  const points = new THREE.Points(g, new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, uniforms: u,
    vertexShader: `attribute vec4 aCol, aAl, aDif; uniform vec3 uMin, uMax, uOeil, uAxe, uCou; uniform vec2 uTete; uniform float uVoix, uFond, uPeu; uniform float uForme, uPix, uMini, uTemps, uTan; varying vec3 vC; varying float vA;
      void main(){
        float masse = step(.5, aCol.b), brume = step(.0001, aDif.w);
        vec3 p = mix(uMin, uMax, position);
        // la tête tourne autour du cou, les épaules respirent (accueil seulement : ailleurs uCou est hors d'atteinte)
        float hautCorps = smoothstep(-.42, .0, p.y - uCou.y), tete = smoothstep(-.03, .08, p.y - uCou.y);
        vec3 r = p - uCou; float ay = uTete.x * tete, ax = -uTete.y * tete;
        r = vec3(r.x * cos(ay) + r.z * sin(ay), r.y, r.z * cos(ay) - r.x * sin(ay)); r = vec3(r.x, r.y * cos(ax) - r.z * sin(ax), r.y * sin(ax) + r.z * cos(ax));
        p = uCou + r + vec3(0., .0045, .003) * sin(uTemps * 1.35) * hautCorps;
        float e = clamp(uForme * 1.7 - aAl.x * .7, 0., 1.); e = 1. - pow(1. - e, 3.);
        // la brume quitte le corps, monte un peu, s'efface, recommence
        float vie = fract(uTemps * (.035 + .05 * aAl.y) + aAl.z);
        vec3 onde = vec3(sin(p.y * 5. + uTemps * .5 + aAl.w * 6.3), .7 * sin(p.x * 6. + uTemps * .4 + aAl.y * 6.3), cos(p.y * 4. - uTemps * .45 + aAl.w * 6.3));
        vec3 q = p + aDif.xyz * abs(aDif.w) * mix(1., vie, brume) + brume * (onde * .035 + vec3(.09, .17, 0.)) * vie * (.4 + aDif.w * 5.) + (1. - brume) * (1. - masse) * onde * .004;
        vec3 loin = p + (aAl.yzw - vec3(.5, .15, .5)) * vec3(2.6, 2.4, 2.6);
        vec4 mv = modelViewMatrix * vec4(mix(loin, q, e), 1.);
        gl_Position = projectionMatrix * mv;
        float ech = dot(p - uOeil, uAxe) / max(.3, -mv.z), u1 = uPix * uTan * ech;
        float grain = max(uMini * 1.7, u1 * (.0040 + .0034 * aAl.y * aAl.y)) * mix(1., .75 + .8 * vie, brume) * mix(1., uPeu, 1. - masse);
        gl_PointSize = mix(grain, u1 * .060, masse);
        vec3 c = mix(vec3(.80, .88, 1.), vec3(1., .85, .67), aCol.g) * (aCol.r * 1.18 + .05);
        vC = mix(c * (.93 + .07 * sin(uTemps * 1.6 + aAl.z * 40.)), c * .22 + vec3(.012, .014, .017), masse);
        vC *= 1. + uVoix * hautCorps * (.22 + .22 * sin(uTemps * 9. - p.y * 16.));
        float a = mix(.36 + .40 * aAl.w, .60 * smoothstep(0., .12, vie) * pow(1. - vie, 1.4), brume);
        vA = mix(e * a * mix(1., .8, step(uPeu, .99)), e * e * e * e * uFond, masse);
      }`,
    fragmentShader: `varying vec3 vC; varying float vA; uniform float uSombre;
      void main(){ float d = length(gl_PointCoord - .5) * 2.; if (d > 1.) discard; float f = 1. - d * d; gl_FragColor = vec4(vC * uSombre, vA * f * f); }`
  }));
  points.frustumCulled = false; points.renderOrder = 5;
  return {
    points, u,
    taille(h, ratioPixels) { u.uPix.value = h * ratioPixels / 2 / Math.tan(infos.cam[2] * Math.PI / 360); u.uMini.value = (MOBILE ? 1.15 : 1) * ratioPixels; },
    // forme : la silhouette se rassemble quand on arrive, se disperse quand on repart
    vivre(forme, dt, t, sombre) { u.uTemps.value = t; u.uForme.value += ((forme ? 1 : 0) - u.uForme.value) * Math.min(1, dt * (forme ? 1.9 : 6)); u.uSombre.value = sombre; }
  };
}
