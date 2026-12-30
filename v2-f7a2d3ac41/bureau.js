// La salle communication : un bureau face à une grande fenêtre (blender/bureau.py).
// Ce qui vit ici : la silhouette en points, le jardin qui bouge derrière la vitre, et l'histoire de l'accompagnement (suivi.js).
import { creerPoints } from './points.js?v=1228a';
import { creerSuivi } from './suivi.js?v=1228a';
export async function creerBureau({ THREE, APP, MOBILE, uAsp, uGros, missions, esc, partir }) {
  const base = `plaques/${APP}-bureau`, json = f => fetch(f).then(r => r.json()), tex = new THREE.TextureLoader();
  const image = f => new Promise((ok, non) => tex.load(f, t => { t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; ok(t); }, undefined, non));
  const [J, infos, brut, fixe, masque] = await Promise.all([json(base + '.json'), json(base + '-points.json'), fetch(base + '-points.bin').then(r => r.arrayBuffer()), image(base + '.webp'), image(base + '-masque.webp')]);
  const cam = new THREE.PerspectiveCamera(J.cam[2], 1, .1, 60); cam.position.set(...J.cam[0]); cam.lookAt(...J.cam[1]); cam.updateMatrixWorld();
  const nuage = creerPoints({ THREE, infos, brut, MOBILE }), scenePoints = new THREE.Scene(); scenePoints.add(nuage.points);
  const u = { uMap: { value: fixe }, uMasque: { value: masque }, uAsp, uGros, uT: { value: 0 }, uForce: { value: 1 }, uVoile: { value: 0 } };
  const scene = new THREE.Scene(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: u,
    vertexShader: 'varying vec2 vUv, vE; uniform float uAsp, uGros; void main(){ vE = uv; vUv = vec2(.5 + (uv.x - .5) * uAsp, .5 + (uv.y - .5) / uGros); gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `varying vec2 vUv, vE; uniform sampler2D uMap, uMasque; uniform float uForce, uT, uVoile;
      void main(){
        vec2 q = clamp(vUv, .002, .998); float j = texture2D(uMasque, q).r;
        // le vent dans le jardin : seulement derrière la vitre, sans jamais tirer sur ce qui est devant
        vec2 vent = vec2(sin(q.x * 31. + q.y * 17. + uT * .9) + .6 * sin(q.x * 73. - q.y * 41. + uT * 1.7), .5 * sin(q.x * 47. + uT * 1.2)) * vec2(.0011, .0014) * (.4 + .6 * sin(uT * .31 + q.x * 5.));
        vec2 d = q + vent * j; d = mix(q, d, smoothstep(.6, 1., texture2D(uMasque, d).r));
        vec2 hb = max(max(-vUv, vUv - 1.), 0.); vec3 c = texture2D(uMap, d).rgb * (1. - smoothstep(0., .05, max(hb.x, hb.y)));
        c *= 1. - uVoile * .62 * smoothstep(.36, .74, vE.y);      // le haut s'assombrit sous les phrases, jamais la ligne ni la silhouette
        gl_FragColor = vec4(c * uForce, 1.); }` })); quad.frustumCulled = false; scene.add(quad);

  let forme = false; const suivi = creerSuivi({ THREE, cam, missions, esc, partir });
  return {
    cam, u, suivi, nuage,
    taille(l, h, ratioPixels) {
      cam.aspect = l / h; cam.updateProjectionMatrix(); nuage.taille(h * cam.zoom, ratioPixels);
      suivi.taille(l, h);
    },
    entrer() { forme = true; suivi.entrer(); }, sortir() { forme = false; suivi.sortir(); },
    dessiner(renderer, camera, force, dt, t) { u.uForce.value = force; u.uT.value = t; u.uVoile.value += ((forme ? 1 : 0) - u.uVoile.value) * Math.min(1, dt * (forme ? 1.6 : 6)); renderer.render(scene, camera); suivi.dessiner(renderer, dt, t, force); nuage.vivre(forme, dt, t, force); renderer.render(scenePoints, cam); }
  };
}
