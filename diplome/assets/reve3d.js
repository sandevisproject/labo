/* Gar\u00e7on Printemps \u2013 sc\u00e8ne 3D \u00ab r\u00eave am\u00e9ricain \u00bb (rue de banlieue au coucher du soleil)
   Tout est g\u00e9n\u00e9r\u00e9 en code : aucune ressource externe. Rendu optimis\u00e9 mobile :
   - g\u00e9om\u00e9tries fusionn\u00e9es par mat\u00e9riau (une vingtaine d'appels de dessin au total)
   - ciel calcul\u00e9 une seule fois dans une texture, puis r\u00e9utilis\u00e9 pour les reflets
   - ombres calcul\u00e9es une seule fois (la sc\u00e8ne est statique)
   - r\u00e9solution adaptative selon la fluidit\u00e9 mesur\u00e9e */
(function () {
  'use strict';

  function start(canvas, opts) {
    var T = window.THREE;
    opts = opts || {};
    if (!T || !canvas) return null;
    if (T.ColorManagement) T.ColorManagement.legacyMode = false;

    var W = opts.width || canvas.clientWidth || 390;
    var H = opts.height || canvas.clientHeight || 844;
    // t\u00e9l\u00e9phone : on plafonne la r\u00e9solution (un \u00e9cran 3x en plein cadre est trop lourd)
    var coarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    var maxDpr = Math.min(window.devicePixelRatio || 1, opts.maxDpr || (coarse ? 1.25 : 2));
    var dpr = maxDpr;

    var renderer = new T.WebGLRenderer({ canvas: canvas, antialias: true, powerPreference: 'high-performance', stencil: true });
    renderer.setPixelRatio(dpr);
    renderer.setSize(W, H, false);
    renderer.outputEncoding = T.sRGBEncoding;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = coarse ? T.PCFShadowMap : T.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;

    var scene = new T.Scene();
    var SUN = new T.Vector3(0.62, 0.035, -0.78).normalize();
    var HAZE = new T.Color(0xe7a888);
    scene.fog = new T.FogExp2(HAZE, 0.0085);

    // ---------- petits outils ----------
    var seed = 12345;
    function rnd() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
    function rr(a, b) { return a + (b - a) * rnd(); }
    function hash3(x, y, z) { var s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453; return s - Math.floor(s); }

    function canvasTex(w, h, draw, repeat) {
      var c = document.createElement('canvas'); c.width = w; c.height = h;
      var g = c.getContext('2d'); draw(g, w, h);
      var t = new T.CanvasTexture(c);
      t.encoding = T.sRGBEncoding;
      t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      if (repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; }
      return t;
    }
    function speckle(g, w, h, base, cols, n, size) {
      g.fillStyle = base; g.fillRect(0, 0, w, h);
      for (var i = 0; i < n; i++) {
        g.fillStyle = cols[(Math.random() * cols.length) | 0];
        g.globalAlpha = Math.random() * 0.5 + 0.15;
        var s = Math.random() * size + 0.6;
        g.fillRect(Math.random() * w, Math.random() * h, s, s);
      }
      g.globalAlpha = 1;
    }

    // ---------- fusion des g\u00e9om\u00e9tries par mat\u00e9riau ----------
    var batches = {};
    var tmpM = new T.Matrix4(), tmpQ = new T.Quaternion(), tmpE = new T.Euler(), tmpS = new T.Vector3(), tmpP = new T.Vector3();
    function mat4(x, y, z, rx, ry, rz, sx, sy, sz) {
      tmpE.set(rx || 0, ry || 0, rz || 0); tmpQ.setFromEuler(tmpE);
      tmpP.set(x, y, z); tmpS.set(sx == null ? 1 : sx, sy == null ? 1 : sy, sz == null ? 1 : sz);
      return new T.Matrix4().compose(tmpP, tmpQ, tmpS);
    }
    function put(key, geo, m, color) {
      var g = geo.index ? geo.toNonIndexed() : geo.clone();
      g.applyMatrix4(m);
      if (!g.attributes.uv) g.setAttribute('uv', new T.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      if (!g.attributes.normal) g.computeVertexNormals();
      if (color) {
        var n = g.attributes.position.count, arr = new Float32Array(n * 3);
        for (var i = 0; i < n; i++) { arr[i * 3] = color.r; arr[i * 3 + 1] = color.g; arr[i * 3 + 2] = color.b; }
        g.setAttribute('color', new T.BufferAttribute(arr, 3));
      }
      (batches[key] = batches[key] || []).push(g);
    }
    function merge(list, withColor) {
      var count = 0, i, j;
      for (i = 0; i < list.length; i++) count += list[i].attributes.position.count;
      var pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), uv = new Float32Array(count * 2);
      var col = withColor ? new Float32Array(count * 3) : null;
      var o = 0;
      for (i = 0; i < list.length; i++) {
        var g = list[i], n = g.attributes.position.count;
        pos.set(g.attributes.position.array, o * 3);
        nor.set(g.attributes.normal.array, o * 3);
        uv.set(g.attributes.uv.array, o * 2);
        if (col) {
          if (g.attributes.color) col.set(g.attributes.color.array, o * 3);
          else for (j = 0; j < n * 3; j++) col[o * 3 + j] = 1;
        }
        o += n;
        g.dispose();
      }
      var out = new T.BufferGeometry();
      out.setAttribute('position', new T.BufferAttribute(pos, 3));
      out.setAttribute('normal', new T.BufferAttribute(nor, 3));
      out.setAttribute('uv', new T.BufferAttribute(uv, 2));
      if (col) out.setAttribute('color', new T.BufferAttribute(col, 3));
      out.computeBoundingSphere();
      return out;
    }

    // ---------- ciel : calcul\u00e9 une fois dans une texture \u00e9quirectangulaire ----------
    var skyRT = new T.WebGLRenderTarget(2048, 1024, { type: (renderer.capabilities.isWebGL2 && !opts.debugSky) ? T.HalfFloatType : T.UnsignedByteType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter });
    (function bakeSky() {
      var q = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
        uniforms: { uSun: { value: SUN } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
        fragmentShader: [
          'precision highp float; varying vec2 vUv; uniform vec3 uSun;',
          'float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }',
          'float n(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),u.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),u.x), u.y); }',
          'float fbm(vec2 p){ float v=0.0, a=0.5; mat2 r = mat2(0.8,-0.6,0.6,0.8); for(int k=0;k<7;k++){ v+=a*n(p); p=r*p*2.02+vec2(1.7,9.2); a*=0.5; } return v; }',
          'void main(){',
          '  float lon = (vUv.x - 0.5) * 6.2831853; float lat = (vUv.y - 0.5) * 3.1415926;',
          '  vec3 d = vec3(cos(lat)*sin(lon), sin(lat), -cos(lat)*cos(lon));',
          '  float y = d.y; float yy = max(y, 0.0);',
          '  vec3 sh = normalize(vec3(uSun.x, 0.0, uSun.z));',
          '  float sunAmt = max(dot(normalize(vec3(d.x, 0.0, d.z) + 1e-5), sh), 0.0);',
          '  vec3 zen = vec3(0.16, 0.32, 0.66);',
          '  vec3 midc = vec3(0.42, 0.55, 0.82);',
          '  vec3 lav = vec3(0.80, 0.62, 0.72);',
          '  vec3 hor = mix(vec3(0.98, 0.52, 0.42), vec3(1.0, 0.50, 0.18), pow(sunAmt, 2.0));',
          '  vec3 col = mix(hor, lav, smoothstep(0.0, 0.14, yy));',
          '  col = mix(col, midc, smoothstep(0.12, 0.40, yy));',
          '  col = mix(col, zen, smoothstep(0.40, 1.0, yy));',
          '  col += vec3(1.0, 0.45, 0.12) * pow(sunAmt, 8.0) * (1.0 - smoothstep(0.0, 0.25, yy)) * 0.7;',
          '  if (y > 0.0) {',
          '    vec2 uv = d.xz / (y + 0.12) * 0.75;',
          '    vec2 w = vec2(fbm(uv * 0.6 + 3.1), fbm(uv * 0.6 + 7.7));',
          '    float c = fbm(uv * 0.85 + w * 1.8);',
          '    float c2 = fbm(uv * 3.2 + w * 0.9 + 11.0);',
          '    float f = c * 0.8 + c2 * 0.28;',
          '    float dens = smoothstep(0.40, 0.60, f) * smoothstep(0.012, 0.07, y);',
          '    float thick = smoothstep(0.52, 0.78, f);',
          '    float toward = pow(max(dot(d, normalize(uSun + vec3(0.0, 0.05, 0.0))), 0.0), 3.0);',
          '    float low = 1.0 - smoothstep(0.04, 0.5, y);',
          '    vec3 under = mix(vec3(0.46, 0.44, 0.60), vec3(0.72, 0.50, 0.58), low);',
          '    vec3 gold = mix(vec3(1.0, 0.86, 0.58), vec3(1.0, 0.58, 0.30), low);',
          '    float edge = (1.0 - thick);',
          '    float lit = clamp(edge * (0.45 + 0.55 * toward) + low * 0.55 + toward * 0.35, 0.0, 1.0);',
          '    vec3 cc = mix(under, gold, lit);',
          '    cc = mix(cc, vec3(0.86, 0.84, 0.90), (1.0 - low) * edge * 0.25 * (1.0 - toward));',
          '    col = mix(col, cc, dens * 0.97);',
          '  } else {',
          '    col = mix(hor * 0.7, vec3(0.16, 0.18, 0.13), smoothstep(0.0, -0.12, y));',
          '  }',
          '  gl_FragColor = vec4(col, 1.0);',
          '}'
        ].join('\n'),
        depthTest: false, depthWrite: false
      }));
      var s = new T.Scene(); s.add(q);
      var cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      var prevTM = renderer.toneMapping, prevEnc = renderer.outputEncoding;
      renderer.toneMapping = T.NoToneMapping; renderer.outputEncoding = T.LinearEncoding;
      renderer.setRenderTarget(skyRT); renderer.render(s, cam); renderer.setRenderTarget(null);
      renderer.toneMapping = prevTM; renderer.outputEncoding = prevEnc;
      q.geometry.dispose(); q.material.dispose();
    })();
    var skyTex = skyRT.texture;
    if (opts.debugSky) { var px = new Uint8Array(2048 * 1024 * 4); renderer.readRenderTargetPixels(skyRT, 0, 0, 2048, 1024, px); window.__skyPixels = px; }
    var skyMat = new T.ShaderMaterial({
      uniforms: { map: { value: skyTex }, uRot: { value: 0 } },
      vertexShader: 'varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }',
      fragmentShader: [
        'uniform sampler2D map; uniform float uRot; varying vec3 vDir;',
        'void main(){ vec3 d = normalize(vDir); float lon = atan(d.x, -d.z) + uRot; float lat = asin(clamp(d.y,-1.0,1.0));',
        ' vec2 uv = vec2(lon / 6.2831853 + 0.5, lat / 3.1415926 + 0.5);',
        ' gl_FragColor = texture2D(map, uv);',
        ' #include <encodings_fragment>',
        '}'
      ].join('\n'),
      side: T.BackSide, depthWrite: false
    });
    var sky = new T.Mesh(new T.SphereGeometry(400, 48, 24), skyMat);
    sky.renderOrder = -1;
    scene.add(sky);

    // reflets : environnement tir\u00e9 du ciel
    skyTex.mapping = T.EquirectangularReflectionMapping;
    var pmrem = new T.PMREMGenerator(renderer);
    var env = pmrem.fromEquirectangular(skyTex).texture;
    pmrem.dispose();
    scene.environment = env;
    skyTex.mapping = T.UVMapping;

    // ---------- lumi\u00e8res ----------
    var hemi = new T.HemisphereLight(0xb8b6d8, 0x2a2620, 0.42);
    scene.add(hemi);
    var sun = new T.DirectionalLight(0xffa868, 2.4);
    sun.position.copy(SUN).multiplyScalar(120).add(new T.Vector3(0, 14, 0));
    sun.castShadow = true;
    var smSize = (opts.lowShadow || coarse ? 1024 : 2048);
    sun.shadow.mapSize.set(smSize, smSize);
    var sc = sun.shadow.camera; sc.left = -70; sc.right = 70; sc.top = 70; sc.bottom = -70; sc.near = 1; sc.far = 320;
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;
    sun.target.position.set(10, 0, -45);
    scene.add(sun); scene.add(sun.target);
    var fill = new T.DirectionalLight(0xffc8a8, 0.22);
    fill.position.set(-8, 10, 40);
    scene.add(fill);

    // ---------- textures ----------
    var texAsphalt = canvasTex(512, 512, function (g, w, h) {
      speckle(g, w, h, '#4a4747', ['#5d5958', '#3a3838', '#6b6662', '#2f2d2d'], 26000, 1.8);
      g.globalAlpha = 0.18; g.strokeStyle = '#1f1e1e'; g.lineWidth = 1.2;
      for (var i = 0; i < 7; i++) { g.beginPath(); var x = Math.random() * w, y = Math.random() * h; g.moveTo(x, y); for (var k = 0; k < 6; k++) { x += (Math.random() - 0.5) * 60; y += Math.random() * 50; g.lineTo(x, y); } g.stroke(); }
      g.globalAlpha = 0.12; g.fillStyle = '#6e6a66'; for (i = 0; i < 10; i++) g.fillRect(Math.random() * w, Math.random() * h, 40 + Math.random() * 90, 20 + Math.random() * 60);
      g.globalAlpha = 1;
    }, true);
    var texConcrete = canvasTex(256, 256, function (g, w, h) {
      speckle(g, w, h, '#b3ada3', ['#c4beb4', '#9c968c', '#a8a298'], 9000, 1.5);
      g.fillStyle = 'rgba(60,55,50,0.55)'; g.fillRect(0, 0, w, 3); g.fillRect(0, h / 2, w, 2);
    }, true);
    var texGrass = canvasTex(512, 512, function (g, w, h) {
      speckle(g, w, h, '#4f5e2e', ['#5f6d33', '#3f4c25', '#6b7239', '#4a5a2c', '#7a7440'], 60000, 2.2);
      for (var i = 0; i < 18; i++) { g.globalAlpha = 0.08; g.fillStyle = Math.random() < 0.5 ? '#2f3a1c' : '#7f7b45'; g.beginPath(); g.arc(Math.random() * w, Math.random() * h, 30 + Math.random() * 70, 0, 6.3); g.fill(); }
      g.globalAlpha = 1;
    }, true);
    var texSiding = canvasTex(256, 256, function (g, w, h) {
      g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
      for (var y = 0; y < h; y += 16) { g.fillStyle = 'rgba(0,0,0,0.16)'; g.fillRect(0, y + 13, w, 3); g.fillStyle = 'rgba(255,255,255,0.4)'; g.fillRect(0, y, w, 2); }
    }, true);
    var texShingle = canvasTex(256, 256, function (g, w, h) {
      speckle(g, w, h, '#3c3b3f', ['#48474c', '#2d2c30', '#55535a'], 9000, 2);
      for (var y = 0; y < h; y += 16) { g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, y, w, 2); for (var x = (y / 16 % 2) * 12; x < w; x += 24) g.fillRect(x, y, 2, 16); }
    }, true);
    var texGarage = canvasTex(256, 192, function (g, w, h) {
      g.fillStyle = '#ece8df'; g.fillRect(0, 0, w, h);
      for (var r = 0; r < 4; r++) for (var c = 0; c < 4; c++) { var x = 8 + c * 61, y = 8 + r * 45; g.fillStyle = 'rgba(0,0,0,0.10)'; g.fillRect(x, y, 55, 39); g.fillStyle = 'rgba(255,255,255,0.6)'; g.fillRect(x + 3, y + 3, 49, 33); }
      g.fillStyle = 'rgba(0,0,0,0.15)'; for (r = 1; r < 4; r++) g.fillRect(0, r * 45 + 3, w, 3);
    }, false);
    var texBrick = canvasTex(128, 128, function (g, w, h) {
      g.fillStyle = '#7a4a3a'; g.fillRect(0, 0, w, h);
      for (var y = 0; y < h; y += 10) { g.fillStyle = '#b8a89a'; g.fillRect(0, y, w, 2); for (var x = (y / 10 % 2) * 12; x < w; x += 24) g.fillRect(x, y, 2, 10); }
    }, true);

    // ---------- logo officiel Gar\u00e7on Printemps (SVG), dessin\u00e9 dans les textures une fois charg\u00e9 ----------
    var LOGO_SVG = "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"50 710 2900 1230\"><g fill=\"FILL\"><path d=\"M837.71,719.88c67.16,2.44,117.95,50.15,126.59,116.69,10.76,82.95-85.12,137.62-138.49,71.27-12.82-15.94-25.19-46.63-50.48-36.83-31.18,12.09-63.7,84.99-75.6,115.36-18.37,46.89-60.58,177.38,40.57,141.3,18.49-6.59,65.91-32.35,66.6-54.31.81-25.76-32.17-12.88-46.48-11.92-13.66.92-28.64-2.15-32.44-17.44-5.92-23.79,15.89-48.71,35.17-59.47,48.5-27.08,168.65-30.5,201.06,22.9,32.04,52.78,17.84,188.83-26.16,233.49-57.12,57.97-125.87.88-191.04,8.6-32.59,3.86-61.71,24.66-91.03,37.58-70.63,31.13-146.54,30.92-164.5-58.5-21.05-104.84,46.91-239.93,101.06-327.3,52.39-84.54,121.99-176.6,230.76-181.42h14.4Z\"/><path d=\"M60.24,1824.25v-14.39c2.8-5.11,2.69-12.43,4.12-18.43,11-46.01,52.16-81.35,69.96-124.84,22.08-53.96,8.7-107.25-10.97-159.21-20.57-54.32-93.12-189.23,6.74-206.75,48.88-8.58,69.42,35.43,105.2,33.2,26.27-1.64,58.95-30.77,82.5-43.22,56.68-29.94,125.99-38.75,165.18,22.31,64.49,100.5,12.67,321.91-127.54,325.22-20.35.48-35.92-6.08-55.03-9.35-78.43-13.42-44.53,68.22-37.12,110.02,7.57,42.68-.68,92.9-26.22,128.34-48.7,67.57-152.13,65.6-172.69-23.54-1.48-6.42-1.53-13.64-4.14-19.37ZM353.74,1395.62c-48.3,5.45-104.68,53.9-109.08,103.96-1.15,13.01-1.68,37.15,16.69,36.88,18.63-.27,54.35-29.16,69.07-41.34,17.01-14.08,55.66-46.65,57.98-68.7,2.77-26.35-9.93-33.59-34.65-30.8Z\"/><path d=\"M2939.76,1395.36v23.03c-1.28,5.06-1.3,10.18-2.39,15.36-4.43,21.14-18.38,42.23-37.28,52.93-23.72,13.42-55.03,12.34-72.47-10.4-11.29-14.72-14.28-43.82-40.78-27.97-20.37,12.18-43.07,70.09-44.79,93.39-4.78,64.66,51.13,32.57,87.94,28.42,89.3-10.08,116.48,67.17,89.88,140.7-34.47,95.29-160.77,188.61-257.67,210.65l-38.22,6.41c-6.57-.39-13.67.53-20.16,0-86.07-7.03-84.39-102.53-20.17-138.66,39.18-22.05,116.68-25.59,139.69-65.69,13.03-22.71,1.8-31.48-20.44-35.25-14.74-2.5-27.5-1.02-41.83-7.12-20.94-8.91-37.3-30.53-42.57-52.44-8.4-34.92,8.04-46.61,19.63-75.76,8.42-21.16,17-52.95,18.47-75.57,1.12-17.31-3.79-37.68,3.38-53.23,25.22-54.63,118.8-122.83,179.49-125.7,55.56-2.62,96.65,43.79,100.29,96.9Z\"/><path d=\"M2371.39,1060.34c6.07-11.95,1.62-27.57-1.28-40.16-13.12-56.9-55.53-143.3-40.12-200.31,14.61-54.06,77.54-49.15,113.98-19.37,51.98,42.47,104.83,158.5,78.99,223.78-9.1,22.99-18.51,21.25-37.24,30.89-22.14,11.4-12.97,43.73-6.96,62.68,14.75,46.5,62.35,127.75,34.38,173.91-23.9,39.44-76.44,31.3-110.92,11.98-71.75-40.2-88.14-119.74-140.6-177.02-11.77,9.02-5.78,27.22-1.71,39.11,8.06,23.6,25.51,43.29,33.89,66.87,37.2,104.8-110.44,105.4-141.15,15.4-21.12-61.89,10.72-114.25,21.81-173.05,11.17-59.24,8.19-126.45-7.65-184.6-7.9-29-36.01-81.47-5.4-105.73s61.42,16,74.95,39.09c42.43,72.44,59.39,167.8,121.24,229.01,2.52,2.49,10.13,9.79,13.79,7.51Z\"/><path d=\"M2140,1377.39c44.31-5.14,81.18,68.78,98.62,101.42,27.07,50.66,52.94,104.29,76.46,156.73,24.3,54.19,62.23,132.42,38.69,191.57-22.95,57.67-90.44,56.69-113.59.36-15.02-36.55-3.35-76.85-7.93-114.88-2.3-19.11-12.94-52.34-24.04-68.08-14.52-20.6-17.54,2.73-18.12,16.1-1.71,39.02,24.28,93.93-2.85,127.64-25.09,31.16-62.11,15.27-79.46-14.56-22.8-39.2-20.15-93.79-55.38-125.96-9.88,9.07-7.6,23.66-5.78,35.5,6.79,44.26,39.64,84.43,33.02,130.83-11.57,81.18-130.93,69.03-142.77-7.69-4.46-28.93,6.63-38.44,13.03-63.47,5.91-23.11,3.8-46.13,4.12-69.76l10.59-141.01c.94-29.29-5.76-94.36,11.48-117.1,10.97-14.46,31.81-15.6,46.37-6.06,33.87,22.2,54.86,110.61,75.99,148.56,2.21,3.97,17.05,28.52,20.16,27.8,4.96-10.59,1.92-25.99.04-37.44-7.17-43.51-41.6-135.6,5.93-164.82,4.51-2.78,10.15-5.07,15.44-5.68Z\"/><path d=\"M1226.25,1367.81c32.46-3.44,62.8,23.36,79.3,48.73,49,75.37,14.01,154.35,31.57,237.09,9.88,46.54,46.69,115.55,34.74,161.02-8.76,33.36-46.78,42.61-76.01,30.87-59.57-23.94-100.26-114.13-135.82-164.55-3.24-4.6-19.93-28.66-25.17-27.46-12,15.28-.89,39,5.17,55.13,14.32,38.12,32.08,62.85,28.85,106.52-6.02,81.26-120.15,64.52-131.42-14.55-7.04-49.36,6.31-108.54,3.76-160.16-3.25-66.06-43.68-195.37-10.15-251.86,26.35-44.39,66.55-5.21,83.22,24.34,29.15,51.67,57.54,156.93,103.04,191.56,17.47,13.29,8.85-20.02,6.89-28-10.44-42.54-35.74-80.49-40.87-125.13-3.75-32.62,2.36-79.26,42.88-83.55Z\"/><path d=\"M611,1338.07c95.97-7.85,208.82,72.71,178.98,177.95-13.79,48.63-53.21,73.26-95.18,95.79-12.82,14.15-1.72,30.94,6.61,44.06,29.32,46.23,66.25,47.72,104.54,77.8,68.8,54.04,41.36,143.13-52.73,124.67-27.93-5.48-58.71-22.17-79.65-41.28-36.52-33.33-51.39-82-72.45-125.21-9.24,26.44-16.02,53.92-30.07,78.34-12.61,21.92-31.83,41.09-55.19,51.33-53.79,23.6-94.95.67-82.89-60.79,10.44-53.23,49.82-101.11,68.82-151.88,18.77-50.16,27.41-102.79,25.94-156.45-.72-26.43-6.67-52.03,7.83-76.53s49.49-35.68,75.45-37.8ZM634.97,1432.08c-22.26,2.72-26.68,27.7-27.66,46.23-.65,12.26-.66,44.33,3.69,54.92,8.03,19.53,32.22,1.03,41.92-7.41,18.5-16.1,39.76-44.25,31.91-70.23-5.34-17.69-33.44-25.51-49.86-23.51Z\"/><path d=\"M1369.45,1126.7c-3.79-2.73-5.59,12.06-5.73,13.92-2.79,36.21,5.02,67.7-17.07,100.95-12.09,18.2-39.96,30.37-56.87,11.32-11.53-13-3.07-24.27-1.91-38.41,5.3-64.72-12.18-161.17-24.28-226.12-17.17-92.15-69.78-230.75,75.66-239.68,80.03-4.92,168.86,53.19,191.73,130.71,15.11,51.2-3.94,103.26-47.95,132.96-19.61,13.23-50.67,18.89-38.55,49.46,17.7,44.67,50.29,48.23,90.29,59.42,40.75,11.4,70.44,47.12,61.9,91.07-11.41,58.69-81.19,57.11-125.14,38.35-55.13-23.53-78.5-72.39-102.07-123.94ZM1365.43,846.81c-18.1,1.23-23.57,13.52-24.75,29.96-1.05,14.57,5.96,69.73,13.97,81,14.53,20.42,44.31-13.95,52.62-25.95,27.02-39.02,7.54-88.38-41.84-85.02Z\"/><path d=\"M1991.25,785.41c89.81-7.34,145.71,76.43,161.16,154.95,21.4,108.72-14.09,275.48-126.73,322.75-148.89,62.48-191.4-156.43-180.13-258.74,8.62-78.25,52.13-211.32,145.69-218.97ZM1979.74,929.27c-24.8,1.77-36.8,52.58-39.86,72.5-3.72,24.18-2.55,57.02,6.94,79.82,11.04,26.54,32.62,30.95,50.21,7.05,24.38-33.11,27.02-98.29,10.89-135.29-5.05-11.58-13.7-25.11-28.18-24.08Z\"/><path d=\"M1842.47,1398.52c27.82-2.17,55.98,2.31,75.55,23.69,25.64,28.01,32.62,86.55-4.04,108.25-36.19,21.42-51.37-16.03-80.9-24.3-31.8-8.91-78.43,9.52-96.03,37.41-6.75,10.69-14.81,32.82,4.34,35.05,25.88,3.01,56.5-25.32,81.6-27.82,72.37-7.21,74.39,75.23,15.08,93.75-32.51,10.15-75.29-8.27-97.92,30.68-21.38,36.8,14,53.06,46.35,50.17,46.47-4.15,78.08-60.16,113.29-63.3,47.7-4.25,41.75,58.7,29.72,88.24-40.84,100.32-196.34,129.06-274.03,55.2-87.16-82.87-59.5-234.38,14.88-316.18,37.27-40.99,116.48-86.51,172.11-90.85Z\"/><path d=\"M2520.12,1358.22c174.67-15.45,131.9,276.04-7.96,277.07-13.28.1-33.7-4.07-45.74,3.15-19.47,11.67-1.1,50.81,5.73,66.51,19.21,44.15,49.08,89.39,29.7,139.69-16.61,43.1-71,56.54-108.36,31.05-38.35-26.16-17.26-52.52-15.24-88.41,3.45-61.29-12.62-163.6-33.83-221.39-15.67-42.72-47.64-99-42.83-145,4.54-43.5,56.26-53.68,90.75-38.18,22.2,9.98,25.21,20.7,52.49,9.62,27.09-11,43.1-31.27,75.29-34.12ZM2507.6,1449.34c-40.88,5.62-79.35,58.98-70.57,99.79,2.6,12.08,9.87,16.58,21.82,12.68,22.13-7.23,66.94-59.79,74.68-81.75,6.84-19.42-5.92-33.47-25.93-30.72Z\"/><path d=\"M1392.33,1353.37c31.92-.39,57.12,22.73,88.91,24.75,40.92,2.61,77.48-24.47,119.11-22.15,95.14,5.29,84.3,141.12-4.83,133.4-13.48-1.17-34.75-14.55-40.86,3.33-8.47,24.8.24,79.61,5.15,106.25,9.57,51.99,33.56,122.29,18.41,173.48-16.07,54.3-69.15,87.63-125.03,69.34-84.43-27.63-30.73-148.91-14.15-206.55,9.69-33.66,22.36-101.87,16.54-135.5-5.29-30.56-32.43-14.11-52.17-12.38-80.82,7.1-102.96-132.86-11.08-133.97Z\"/><path d=\"M1082.26,841.04c39.63-4.47,63.21,37.49,79.42,66.88,25.89,46.93,51.27,98.36,71.94,147.81,17.78,42.54,44.91,110.91,38.78,156.72-10.44,78.02-101.47,82.52-123.71,9.73-5.95-19.47-6.34-59.97-24.04-71.91-8.39-5.66-18.57-3.85-24.87,3.8-11.86,14.41-7.2,41.88-9.63,59.45-6.06,43.82-58.26,89.66-100.27,57.08-33.79-26.2-10.45-54.34-1.53-85.93,20.73-73.41,11.11-145.25,15.42-219.66,2.52-43.5,27.11-118.18,78.5-123.98ZM1141.73,1059.28c3.01-2.85,2.5-16.84,2.05-21.21-1.52-14.5-19.57-54.55-29.24-65.76-15.55-18.03-23.13,10.29-25.84,21.97-2.9,12.49-7.59,40-3.55,51.59,3.45,9.9,22.19,6.11,30.33,7.06,6.4.75,22.07,10.32,26.25,6.35Z\"/><path d=\"M1675.66,1238.96c0-2.48.15-6.83-1.65-8.69-3.32-3.44-22.21-11.31-28.04-14.9-31.48-19.37-25.59-30.87-40.56-59.24-11.17-21.17-25.34-29.05-31.2-55.16-21.88-97.5,40.89-228.34,140.59-256.09,72.53-20.18,132.88,20.92,122.94,98.91-3.99,31.33-23.35,66.18-60.56,56.95-22.68-5.63-34.74-45.54-63.44-26.42-32.95,21.95-43.56,121.86-5.15,142,28.86,15.13,51.47-20.92,75.98-29.94,27.82-10.24,47.37,8.16,54.5,33.83,10.58,38.09-10.94,74.15-41.98,94.79-23.08,15.34-50.15,22.3-77.77,22.95-4.61,11.91,1.63,10.24,9.04,15,53.43,34.34,8.08,94.24-41.69,97.3-23.62,1.45-64.09-13.19-73.88-36.46-10.61-25.21,9.28-43.21,33.75-31.82,10.2,4.75,31.15,24.51,41.59,12.17,10.66-12.6-11.28-13.07-18.45-15.15-26.63-7.72-20.45-41.07,5.97-40.02Z\"/><path d=\"M898.95,1465.69c29.27-2.73,60.68,8.33,73.3,36.49,13.75,30.67-1.31,63.78-3.03,95.16-3.47,63.1,56.32,101.67,43.7,167.45-11.52,60.01-79.44,71.35-127.23,45.56-28.57-15.42-23.04-25.48-34.67-50.74-5.27-11.43-20.46-25.15-21.83-36.7-4.8-40.41,26.83-72.29,29.64-110.25s-24.1-80.04-7.85-116.27c8.24-18.37,28.47-28.89,47.98-30.71Z\"/></g></svg>";
    var LOGO_AR = 2900 / 1230;
    function withLogo(tex, color, draw) {
      var img = new Image();
      img.onload = function () { draw(tex.image.getContext('2d'), img, tex.image.width, tex.image.height); tex.needsUpdate = true; };
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(LOGO_SVG.replace('FILL', color));
    }
    function textTex(txt, w, h, font, color, bg, border) {
      return canvasTex(w, h, function (g) {
        if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); } else g.clearRect(0, 0, w, h);
        if (border) { g.strokeStyle = border; g.lineWidth = h * 0.08; g.strokeRect(g.lineWidth / 2, g.lineWidth / 2, w - g.lineWidth, h - g.lineWidth); }
        g.fillStyle = color; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, w / 2, h / 2 + h * 0.04);
      }, false);
    }

    // ---------- mat\u00e9riaux ----------
    var M = {};
    function std(key, o) { M[key] = new T.MeshStandardMaterial(o); return M[key]; }
    std('asphalt', { map: texAsphalt, roughness: 0.92, color: 0xb8b4b4 });
    std('concrete', { map: texConcrete, roughness: 0.9 });
    std('curb', { color: 0xa39d93, roughness: 0.85 });
    std('grass', { map: texGrass, roughness: 1.0 });
    std('roof', { map: texShingle, roughness: 0.9 });
    std('trim', { color: 0xf3efe6, roughness: 0.6 });
    std('bench', { color: 0x6b4a2e, roughness: 0.75 });
    std('hedge', { color: 0x2f3d22, roughness: 1 });
    std('mailBlack', { color: 0x1c1c1c, roughness: 0.5, metalness: 0.4 });
    std('mailRed', { color: 0xb3241b, roughness: 0.5 });
    std('picket', { map: canvasTex(256, 160, function (g, w, h) {
      g.clearRect(0, 0, w, h); g.fillStyle = '#efebe2';
      for (var i = 0; i < 6; i++) { var x = i * w / 6 + 6; g.beginPath(); g.moveTo(x, h); g.lineTo(x, 28); g.lineTo(x + 14, 10); g.lineTo(x + 28, 28); g.lineTo(x + 28, h); g.fill(); }
      g.fillRect(0, 52, w, 14); g.fillRect(0, h - 40, w, 14);
    }, true), transparent: true, alphaTest: 0.5, roughness: 0.7, side: T.DoubleSide });
    std('garage', { map: texGarage, roughness: 0.7 });
    std('brick', { map: texBrick, roughness: 0.95 });
    std('doorRed', { color: 0x5a2622, roughness: 0.5 });
    std('shutter', { color: 0x283038, roughness: 0.7 });
    std('winLit', { color: 0x2a1e12, emissive: 0xffb469, emissiveIntensity: 1.25, roughness: 0.3 });
    std('winDark', { color: 0x0e1218, roughness: 0.05, metalness: 0.9, envMapIntensity: 1.2 });
    var sidingCols = [0xc9c3b8, 0x7f8c9b, 0xb3a184, 0x93a08c, 0x66737f, 0xbdb5a6];
    sidingCols.forEach(function (c, i) { std('siding' + i, { map: texSiding, color: c, roughness: 0.85 }); });
    std('bark', { color: 0x3a2b20, roughness: 1 });
    std('leaf', { vertexColors: true, roughness: 0.95 });
    std('pole', { color: 0x30302f, roughness: 0.5, metalness: 0.4 });
    std('lampHead', { color: 0x222222, emissive: 0xffc27a, emissiveIntensity: 2.2 });
    // bus
    std('paint', { color: 0xf2a400, roughness: 0.32, metalness: 0.0, envMapIntensity: 0.9 });
    std('black', { color: 0x121212, roughness: 0.55 });
    std('rubber', { color: 0x1a1a1a, roughness: 0.9 });
    std('chrome', { color: 0xb8b8b8, roughness: 0.3, metalness: 0.8, envMapIntensity: 1.2 });
    std('glass', { color: 0x0b1016, roughness: 0.04, metalness: 0.92, envMapIntensity: 1.35 });
    std('cabGlass', { color: 0x0b1016, roughness: 0.05, metalness: 0.85, envMapIntensity: 1.2, transparent: true, opacity: 0.42, depthWrite: false });
    std('doorLit', { color: 0x2a1a0e, emissive: 0xffbf80, emissiveIntensity: 0.38, roughness: 0.15, metalness: 0.3 });
    std('doorIn', { map: canvasTex(256, 512, function (g, w, h) {
      var gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#ffd9a0'); gr.addColorStop(0.55, '#c77a35'); gr.addColorStop(1, '#3a1d0c');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      // marches
      for (var i = 0; i < 3; i++) { var y = h - 70 - i * 62; g.fillStyle = 'rgba(30,14,6,0.75)'; g.fillRect(0, y, w, 14); g.fillStyle = 'rgba(255,220,170,0.35)'; g.fillRect(0, y - 4, w, 4); }
      // main courante
      g.strokeStyle = 'rgba(230,230,230,0.9)'; g.lineWidth = 8; g.beginPath(); g.moveTo(40, h - 40); g.lineTo(40, 140); g.lineTo(150, 110); g.stroke();
      // halo plafonnier
      var hl = g.createRadialGradient(w / 2, 40, 0, w / 2, 40, 160); hl.addColorStop(0, 'rgba(255,245,220,0.9)'); hl.addColorStop(1, 'rgba(255,245,220,0)'); g.fillStyle = hl; g.fillRect(0, 0, w, 200);
    }, false), emissive: 0xffffff, emissiveIntensity: 0.75, roughness: 0.6 });
    M.doorIn.emissiveMap = M.doorIn.map;
    std('lampW', { color: 0xfff6e0, emissive: 0xfff0cc, emissiveIntensity: 1.8 });
    std('lampR', { color: 0x8a0d08, emissive: 0xff2a14, emissiveIntensity: 1.4 });
    std('lampA', { color: 0x8a4a00, emissive: 0xff8c1a, emissiveIntensity: 1.2 });
    std('sign', { map: textTex('SCHOOL BUS', 512, 112, '900 74px Arial Black, Arial, sans-serif', '#111', '#f2a400', '#111'), roughness: 0.4 });
    std('side', { map: canvasTex(1024, 160, function (g, w, h) {
      g.clearRect(0, 0, w, h); g.fillStyle = '#111'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = '900 40px Arial Black, Arial, sans-serif'; g.textAlign = 'left'; g.fillText('TOUR 2026\u20132027', 492, 84);
    }, false), transparent: true, alphaTest: 0.4, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -2 });
    withLogo(M.side.map, '#D6281E', function (g, img, w, h) { var lh = 148, lw = lh * LOGO_AR; g.drawImage(img, 112, (h - lh) / 2, lw, lh); });
    std('dest', { map: textTex('GAR\u00c7ON PRINTEMPS TOUR', 1024, 144, '700 70px Arial, Helvetica, sans-serif', '#ffb21a', '#0d0d0d'), emissive: 0xffffff, emissiveIntensity: 0.9, roughness: 0.4 });
    M.dest.emissiveMap = M.dest.map;
    std('num', { map: textTex('2026', 256, 96, '900 70px Arial Black, Arial, sans-serif', '#111', null), transparent: true, alphaTest: 0.4, polygonOffset: true, polygonOffsetFactor: -2 });
    std('plate', { map: textTex('GP\u00b72026', 256, 128, '700 54px Arial, sans-serif', '#1b2a5a', '#f4f1e8', '#333'), roughness: 0.5 });
    std('stop', { map: textTex('STOP', 128, 128, '900 40px Arial, sans-serif', '#fff', '#b3120b'), roughness: 0.5 });
    M.stop.map.center.set(0.5, 0.5); M.stop.map.rotation = -Math.PI / 8;
    std('grilleBack', { color: 0x1a1a1a, roughness: 0.8 });

    // ---------- outils partag\u00e9s par les deux sc\u00e8nes ----------
    var CER = opts.scene === 'ceremonie';
    var FOOT = [];
    var cx = function (s) { return s > 26 ? -0.0055 * (s - 26) * (s - 26) : 0; };
    var boxG = new T.BoxGeometry(1, 1, 1), planeG = new T.PlaneGeometry(1, 1);
    var DOOR_LEAVES = [], DOOR = new T.Vector3(), SPOTS = [], BULBS = [], WIRES = [], SEATS = [], lampPos = [], porchLights = [], BUS_LIGHTS = null, BUS = null;
    var bz = 0, SZ0 = 0, SH = 0, TH = 0, TZ = 0;
    // ---------- arbres : silhouettes peintes (cartes tourn\u00e9es vers la cam\u00e9ra) ----------
    // Au coucher du soleil, les arbres sont \u00e0 contre-jour : une silhouette d\u00e9taill\u00e9e est plus juste
    // (et bien plus l\u00e9g\u00e8re) qu'un volume en polygones.
    var CAMPOS = new T.Vector3(0.8, 1.4, 3.0);
    var ATLAS = 4;
    var texTrees = (function () {
      var S = 512, c = document.createElement('canvas'); c.width = S * ATLAS; c.height = S;
      var g = c.getContext('2d');
      function branch(x, y, ang, len, wid, depth) {
        if (depth <= 0 || len < 6) return;
        var x2 = x + Math.cos(ang) * len, y2 = y - Math.sin(ang) * len;
        g.strokeStyle = '#1e1813'; g.lineWidth = wid; g.lineCap = 'round';
        g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke();
        var n = 2 + ((Math.random() * 2) | 0);
        for (var i = 0; i < n; i++) branch(x2, y2, ang + (Math.random() - 0.5) * 1.3, len * (0.62 + Math.random() * 0.2), wid * 0.62, depth - 1);
      }
      for (var v = 0; v < ATLAS; v++) {
        var ox = v * S;
        g.save(); g.beginPath(); g.rect(ox, 0, S, S); g.clip();
        if (v === 3) {
          // conif\u00e8re
          g.fillStyle = '#1d1a14'; g.fillRect(ox + S / 2 - 6, S * 0.78, 12, S * 0.22);
          for (var i = 0; i < 2600; i++) {
            var ty = Math.pow(Math.random(), 0.9) * S * 0.86 + S * 0.04;
            var half = (ty / S) * S * 0.36 * (0.75 + 0.25 * Math.sin(ty * 0.09));
            var tx = ox + S / 2 + (Math.random() * 2 - 1) * half;
            g.fillStyle = ['#1a2016', '#202619', '#262a1b', '#15190f'][(Math.random() * 4) | 0];
            g.beginPath(); g.ellipse(tx, ty, 3 + Math.random() * 7, 2 + Math.random() * 4, (Math.random() - 0.5) * 0.6, 0, 6.3); g.fill();
          }
        } else {
          // feuillu : tronc, branches puis masse de feuilles
          var tx0 = ox + S / 2 + (Math.random() - 0.5) * 20;
          g.fillStyle = '#1e1813';
          g.beginPath(); g.moveTo(tx0 - 13, S); g.lineTo(tx0 - 6, S * 0.5); g.lineTo(tx0 + 6, S * 0.5); g.lineTo(tx0 + 13, S); g.fill();
          for (var b = 0; b < 5; b++) branch(tx0, S * (0.5 + Math.random() * 0.12), Math.PI / 2 + (Math.random() - 0.5) * 1.3, 45 + Math.random() * 30, 8, 3);
          var blobs = [];
          var nb = 6 + ((Math.random() * 4) | 0);
          for (var k = 0; k < nb; k++) blobs.push([ox + S / 2 + (Math.random() - 0.5) * S * 0.5, S * (0.22 + Math.random() * 0.32), S * (0.13 + Math.random() * 0.12)]);
          var pal = v === 1 ? ['#2a2618', '#33301c', '#3a2a18', '#241f14'] : ['#1f2617', '#283019', '#2e2c19', '#1b2013'];
          for (i = 0; i < 6500; i++) {
            var bl = blobs[(Math.random() * blobs.length) | 0];
            var a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * bl[2];
            var lx = bl[0] + Math.cos(a) * r, ly = bl[1] + Math.sin(a) * r * 0.85;
            var edge = r / bl[2];
            if (edge > 0.85 && Math.random() < 0.5) continue;
            g.fillStyle = pal[(Math.random() * pal.length) | 0];
            g.beginPath(); g.ellipse(lx, ly, 2.5 + Math.random() * 5, 1.8 + Math.random() * 3.5, Math.random() * 3, 0, 6.3); g.fill();
          }
          // liser\u00e9 dor\u00e9 c\u00f4t\u00e9 soleil (droite, en haut)
          for (i = 0; i < 700; i++) {
            bl = blobs[(Math.random() * blobs.length) | 0];
            a = -Math.PI / 2 + (Math.random() - 0.2) * 1.6; r = bl[2] * (0.8 + Math.random() * 0.18);
            g.fillStyle = Math.random() < 0.5 ? 'rgba(214,140,60,0.55)' : 'rgba(170,120,60,0.5)';
            g.beginPath(); g.ellipse(bl[0] + Math.cos(a) * r, bl[1] + Math.sin(a) * r * 0.85, 1.5 + Math.random() * 3, 1.2 + Math.random() * 2, Math.random() * 3, 0, 6.3); g.fill();
          }
        }
        g.restore();
      }
      var t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 4; return t;
    })();
    std('treeCard', { map: texTrees, alphaTest: 0.5, vertexColors: true, roughness: 1, side: T.DoubleSide });
    function clearOfHouses(x, z, hw) {
      for (var it = 0; it < 6; it++) {
        var hit = false;
        for (var f = 0; f < FOOT.length; f++) {
          var nx = CAMPOS.x - x, nz = CAMPOS.z - z, nl = Math.hypot(nx, nz); nx /= nl; nz /= nl;
          var tx = -nz, tz = nx, dmin = 1e9, dmax = -1e9, lmin = 1e9, lmax = -1e9;
          FOOT[f].forEach(function (c) {
            var dx = c.x - x, dz = c.z - z, dd = dx * nx + dz * nz, ll = dx * tx + dz * tz;
            dmin = Math.min(dmin, dd); dmax = Math.max(dmax, dd); lmin = Math.min(lmin, ll); lmax = Math.max(lmax, ll);
          });
          if (dmin < 0.3 && dmax > -0.3 && lmax > -hw && lmin < hw) {
            // le plan de l'arbre traverse la maison : on recule l'arbre derri\u00e8re elle
            // d'abord devant la maison (jardin), sinon derri\u00e8re
            var fx = x + nx * (dmax + 0.6), fz2 = z + nz * (dmax + 0.6);
            if (Math.abs(fx - cx(-fz2)) > 9.2) { x = fx; z = fz2; }
            else { var push = -dmin + 0.8; x -= nx * push; z -= nz * push; }
            hit = true;
          }
        }
        if (!hit) break;
      }
      return [x, z];
    }
    function card(x, z, w, h, variant, tint) {
      var cz = clearOfHouses(x, z, w * 0.42); x = cz[0]; z = cz[1];
      var g = new T.PlaneGeometry(w, h); g.translate(0, h / 2 - 0.15, 0);
      var uv = g.attributes.uv.array;
      for (var i = 0; i < uv.length; i += 2) uv[i] = (uv[i] + variant) / ATLAS;
      var yaw = Math.atan2(CAMPOS.x - x, CAMPOS.z - z);
      put('treeCard', g, mat4(x, 0, z, 0, yaw, 0), tint || new T.Color(1, 1, 1));
    }
    function tree(x, z, sc) {
      var v = (rnd() * 3) | 0, k = rr(0.85, 1.15);
      card(x, z, 11 * sc * k, 11 * sc, v, new T.Color().setHSL(0.1, 0.15, rr(0.75, 1.0)));
    }
    function pine(x, z, sc) { card(x, z, 6 * sc, 12 * sc, 3, new T.Color().setHSL(0.1, 0.1, rr(0.8, 1.0))); }
    if (!CER) {
    // ---------- route (l\u00e9g\u00e8re courbe vers la droite, comme sur la photo) ----------
    function frame(s) {
      var p = new T.Vector3(cx(s), 0, -s);
      var d = new T.Vector3(cx(s + 0.5) - cx(s - 0.5), 0, -1).normalize();
      var r = new T.Vector3(-d.z, 0, d.x);
      return { p: p, d: d, r: r };
    }
    function worldAt(s, lat, y) { var f = frame(s); return new T.Vector3(f.p.x + f.r.x * lat, y || 0, f.p.z + f.r.z * lat); }
    function headingAt(s) { var f = frame(s); return Math.atan2(f.d.x, f.d.z); }
    var S0 = -40, S1 = 330, STEP = 2;
    function ribbon(key, latA, latB, yA, yB, uScale, vScale) {
      var pos = [], uv = [], nor = [];
      for (var s = S0; s < S1; s += STEP) {
        var a = worldAt(s, latA, yA), b = worldAt(s, latB, yB), c = worldAt(s + STEP, latA, yA), d = worldAt(s + STEP, latB, yB);
        var v0 = s / vScale, v1 = (s + STEP) / vScale, u0 = latA / uScale, u1 = latB / uScale;
        pos.push(a.x, a.y, a.z, c.x, c.y, c.z, b.x, b.y, b.z, b.x, b.y, b.z, c.x, c.y, c.z, d.x, d.y, d.z);
        uv.push(u0, v0, u0, v1, u1, v0, u1, v0, u0, v1, u1, v1);
      }
      var g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      g.computeVertexNormals();
      // orientation : on veut les normales vers le haut
      var n = g.attributes.normal.array; var flip = 0; for (var i = 1; i < n.length; i += 3) flip += n[i];
      if (flip < 0) { for (i = 0; i < n.length; i++) n[i] = -n[i]; var p = g.attributes.position.array; for (i = 0; i < p.length; i += 9) { for (var k = 0; k < 3; k++) { var t = p[i + 3 + k]; p[i + 3 + k] = p[i + 6 + k]; p[i + 6 + k] = t; } } var u = g.attributes.uv.array; for (i = 0; i < u.length; i += 6) { for (k = 0; k < 2; k++) { t = u[i + 2 + k]; u[i + 2 + k] = u[i + 4 + k]; u[i + 4 + k] = t; } } g.computeVertexNormals(); }
      put(key, g, new T.Matrix4());
    }
    ribbon('asphalt', -4.6, 4.6, 0.02, 0.02, 9.2, 9.2);
    // double ligne jaune centrale + marquage \u00ab SCHOOL \u00bb au sol (zone scolaire)
    std('lineY', { color: 0xd9a531, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -1 });
    ribbon('lineY', -0.17, -0.07, 0.025, 0.025, 1, 1);
    ribbon('lineY', 0.07, 0.17, 0.025, 0.025, 1, 1);
    std('roadPaint', { map: canvasTex(256, 1024, function (g, w, h) {
      g.clearRect(0, 0, w, h); g.fillStyle = '#f1efe8';
      g.save(); g.scale(1, 3.4); g.font = '900 64px Arial Black, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('SCHOOL', w / 2, (h / 3.4) * 0.55); g.restore();
      g.fillRect(0, h - 40, w, 26);
    }, false), transparent: true, alphaTest: 0.35, roughness: 0.75, polygonOffset: true, polygonOffsetFactor: -2 });
    [-1, 1].forEach(function (sd) {
      ribbon('curb', sd * 4.6, sd * 4.6, 0, 0.16, 1, 1); // face verticale
      ribbon('curb', sd * 4.6, sd * 4.85, 0.16, 0.16, 1, 1);
      ribbon('grass', sd * 4.85, sd * 6.6, 0.16, 0.16, 6, 6);
      ribbon('concrete', sd * 6.6, sd * 8.1, 0.17, 0.17, 1.5, 1.5);
      ribbon('grass', sd * 8.1, sd * 40, 0.17, 0.45, 6, 6);
    });
    var bigGround = new T.PlaneGeometry(1400, 1400); bigGround.rotateX(-Math.PI / 2);
    put('grass', bigGround, mat4(0, -0.06, -300));

    // ---------- maisons ----------
    function gable(w, d, h, over) {
      var sh = new T.Shape();
      sh.moveTo(-d / 2 - over, 0); sh.lineTo(d / 2 + over, 0); sh.lineTo(0, h); sh.lineTo(-d / 2 - over, 0);
      var g = new T.ExtrudeGeometry(sh, { depth: w + over * 2, bevelEnabled: false });
      g.translate(0, 0, -(w + over * 2) / 2);
      g.rotateY(Math.PI / 2);
      // UV monde pour les bardeaux
      var p = g.attributes.position.array, uv = g.attributes.uv.array;
      for (var i = 0, j = 0; i < p.length; i += 3, j += 2) { uv[j] = p[i] / 2.5; uv[j + 1] = (p[i + 1] + p[i + 2]) / 2.5; }
      return g;
    }
    function house(s, side, k) {
      var two = rnd() < 0.35;
      var w = rr(11, 15), d = rr(8.5, 10), hw = two ? 5.8 : 3.1;
      var lat = side * (side > 0 ? rr(16.0, 16.8) : rr(17.5, 19.5));
      var base = worldAt(s, lat, 0.3);
      var yaw = headingAt(s) + (side > 0 ? -Math.PI / 2 : Math.PI / 2) + Math.PI;
      // rep\u00e8re maison : x le long de la fa\u00e7ade, z vers la rue
      var H = mat4(base.x, base.y, base.z, 0, yaw + rr(-0.12, 0.12), 0);
      function P(key, geo, x, y, z, sx, sy, sz, ry) { put(key, geo, new T.Matrix4().multiplyMatrices(H, mat4(x, y, z, 0, ry || 0, 0, sx, sy, sz))); }
      var sid = 'siding' + (k % sidingCols.length);
      P(sid, boxG, 0, hw / 2, 0, w, hw, d);
      P('trim', boxG, 0, 0.15, 0, w + 0.2, 0.3, d + 0.2);
      var rg = gable(w, d, two ? 2.4 : 2.0, 0.45);
      P('roof', rg, 0, hw, 0, 1, 1, 1);
      // garage attenant
      var gw = 6.6, gx = side * 0 + (w / 2 + gw / 2 - 0.2) * (k % 2 ? 1 : -1);
      P(sid, boxG, gx, 1.45, 0.6, gw, 2.9, d - 1.2);
      P('roof', gable(gw, d - 1.2, 1.5, 0.35), gx, 2.9, 0.6, 1, 1, 1);
      P('garage', planeG, gx, 1.15, 0.6 + (d - 1.2) / 2 + 0.02, 5.0, 2.3, 1);
      P('trim', boxG, gx, 2.38, 0.6 + (d - 1.2) / 2 + 0.03, 5.3, 0.14, 0.06);
      // all\u00e9e
      // fen\u00eatres fa\u00e7ade
      var fz = d / 2 + 0.02, rows = two ? [1.6, 4.2] : [1.6];
      var lit = rnd();
      rows.forEach(function (wy) {
        for (var i = 0; i < 3; i++) {
          var wx = -w / 2 + 1.8 + i * ((w - 3.6) / 2);
          if (Math.abs(wx - (-0.8)) < 1.0 && wy < 3) continue;
          var on = rnd() < (lit > 0.4 ? 0.6 : 0.25);
          P('trim', boxG, wx, wy, fz, 1.6, 1.5, 0.08);
          P(on ? 'winLit' : 'winDark', planeG, wx, wy, fz + 0.05, 1.3, 1.2, 1);
          P('trim', boxG, wx, wy, fz + 0.07, 1.3, 0.05, 0.03);
          P('shutter', boxG, wx - 1.0, wy, fz + 0.02, 0.38, 1.5, 0.05);
          P('shutter', boxG, wx + 1.0, wy, fz + 0.02, 0.38, 1.5, 0.05);
        }
      });
      // porte, porche
      P('trim', boxG, -0.8, 1.15, fz, 1.25, 2.4, 0.08);
      P('doorRed', planeG, -0.8, 1.1, fz + 0.05, 1.0, 2.15, 1);
      P('winLit', planeG, -0.15, 2.35, fz + 0.07, 0.14, 0.2, 1);
      P('concrete', boxG, -0.8, 0.15, fz + 1.0, 3.2, 0.3, 2.0);
      P('trim', boxG, -2.2, 1.5, fz + 1.8, 0.16, 2.7, 0.16);
      P('trim', boxG, 0.6, 1.5, fz + 1.8, 0.16, 2.7, 0.16);
      P('roof', boxG, -0.8, 2.9, fz + 1.0, 3.6, 0.15, 2.3);
      // chemin\u00e9e
      if (rnd() < 0.6) P('brick', boxG, w / 2 - 1.6, hw + 1.6, -1.0, 0.9, 2.6, 0.9);
      // all\u00e9e en b\u00e9ton vers la rue
      var yardZ = Math.abs(lat) - 8.45;
      if (yardZ - fz - 2.0 > 0.2) P("concrete", boxG, -0.8, 0.02, (fz + 2.0 + yardZ) / 2, 1.3, 0.06, yardZ - fz - 2.0);
      P('concrete', boxG, gx, 0.02, (0.6 + (d - 1.2) / 2 + yardZ) / 2, 4.6, 0.06, yardZ - 0.6 - (d - 1.2) / 2);
      var fenceType = k % 3;
      var fx0 = -w / 2 - 5, fx1 = gx > 0 ? gx - 2.6 : -1.6, fx2 = gx > 0 ? -0.0 : gx + 2.6, fx3 = w / 2 + 5;
      if (gx < 0) { fx1 = gx - 2.6; fx2 = gx + 2.6; }
      function fenceRun(a, b) {
        if (b - a < 0.5) return;
        if (fenceType === 2) { P('hedge', boxG, (a + b) / 2, 0.5, yardZ, b - a, 1.0, 0.8); return; }
        var pg = new T.PlaneGeometry(b - a, 1.0); var uv = pg.attributes.uv.array; for (var i = 0; i < uv.length; i += 2) uv[i] *= (b - a) / 1.6;
        P('picket', pg, (a + b) / 2, 0.5, yardZ, 1, 1, 1);
      }
      if (gx > 0) { fenceRun(fx0, -1.6); fenceRun(0.0, gx - 2.6); fenceRun(gx + 2.6, fx3); }
      else { fenceRun(fx0, gx - 2.6); fenceRun(gx + 2.6, -1.6); fenceRun(0.0, fx3); }
      // bo\u00eete aux lettres
      P('pole', boxG, 0.45, 0.55, yardZ + 0.35, 0.08, 1.1, 0.08);
      P(k % 2 ? 'mailRed' : 'mailBlack', boxG, 0.45, 1.15, yardZ + 0.35, 0.28, 0.26, 0.5);
      P('mailRed', boxG, 0.62, 1.32, yardZ + 0.25, 0.03, 0.22, 0.06);
      // arbustes devant la fa\u00e7ade
      for (var hb = 0; hb < 4; hb++) P('hedge', new T.SphereGeometry(0.6, 8, 6), -w / 2 + 1.2 + hb * 1.6 * (hb > 1 ? 2.2 : 1), 0.4, fz + 0.6, 1, 0.75, 1);
      var xa = Math.min(-w / 2, gx - gw / 2) - 0.6, xb = Math.max(w / 2, gx + gw / 2) + 0.6, za = -d / 2 - 0.6, zb = fz + 2.6;
      FOOT.push([[xa, za], [xb, za], [xb, zb], [xa, zb]].map(function (c) { return new T.Vector3(c[0], 0, c[1]).applyMatrix4(H); }));
      return { glow: new T.Vector3(-0.15, 2.35, fz + 0.3).applyMatrix4(H) };
    }
    var porchLights = [];
    var k = 0;
    for (var s = -6; s < 300; s += rr(20, 23)) { porchLights.push(house(s, 1, k++).glow); }
    for (s = -2; s < 300; s += rr(21, 25)) { porchLights.push(house(s, -1, k++).glow); }

    // gros arbres derri\u00e8re le bus (gauche) et sur la droite
    var bigTrees = [[-13, 30, 1.6], [-19, 44, 1.8], [-11.5, 60, 1.4], [-24, 22, 1.5], [14, 74, 1.5], [7.5, 31, 1.35], [24, 50, 1.6]];
    bigTrees.forEach(function (t) { var w = worldAt(t[1], t[0], 0); tree(w.x, w.z, t[2], true); });
    pine.apply(null, (function () { var w = worldAt(26, -36, 0); return [w.x, w.z, 1.7]; })());
    pine.apply(null, (function () { var w = worldAt(36, -32, 0); return [w.x, w.z, 1.4]; })());
    for (s = 20; s < 300; s += rr(14, 22)) {
      if (s > 26) { var w1 = worldAt(s, rr(5.4, 6.2), 0); tree(w1.x, w1.z, rr(0.9, 1.3), s < 90); }
      if (s > 34 && rnd() < 0.7) { var w2 = worldAt(s + rr(-6, 6), -rr(5.2, 6.2), 0); tree(w2.x, w2.z, rr(0.9, 1.3), s < 90); }
      if (rnd() < 0.6) { var w3 = worldAt(s + rr(-8, 8), (rnd() < 0.5 ? -1 : 1) * rr(30, 40), 0); tree(w3.x, w3.z, rr(1.3, 1.9), false); }
    }
    // rideau d'arbres au loin
    for (var i = 0; i < 90; i++) {
      var ss = rr(60, 330), lat = (rnd() < 0.5 ? -1 : 1) * rr(45, 140);
      var wf = worldAt(ss, lat, 0);
      if (rnd() < 0.3) pine(wf.x, wf.z, rr(1.6, 2.4)); else tree(wf.x, wf.z, rr(1.6, 2.6), false);
    }

    // ---------- lampadaires ----------
    var lampPos = [];
    [22, 44, 92, 140, 190, 240].forEach(function (s) {
      var b = worldAt(s, 6.0, 0.17), yaw = headingAt(s);
      var L = mat4(b.x, b.y, b.z, 0, yaw, 0);
      function P(key, geo, x, y, z, sx, sy, sz, rz) { put(key, geo, new T.Matrix4().multiplyMatrices(L, mat4(x, y, z, 0, 0, rz || 0, sx, sy, sz))); }
      P('pole', new T.CylinderGeometry(0.07, 0.11, 5.6, 8), 0, 2.8, 0);
      P('pole', boxG, -0.6, 5.55, 0, 1.3, 0.07, 0.07);
      P('lampHead', new T.CylinderGeometry(0.22, 0.32, 0.22, 10), -1.2, 5.45, 0);
      lampPos.push(new T.Vector3(-1.2, 5.32, 0).applyMatrix4(L));
    });

    // ---------- arr\u00eat de bus scolaire (panneau jaune, trottoir gauche) ----------
    std('busStopSign', { map: canvasTex(256, 320, function (g, w, h) {
      g.fillStyle = '#f2c200'; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#111'; g.lineWidth = 10; g.strokeRect(9, 9, w - 18, h - 18);
      g.fillStyle = '#111'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = '900 52px Arial Black, Arial, sans-serif'; g.fillText('SCHOOL', w / 2, 52);
      g.font = '900 60px Arial Black, Arial, sans-serif'; g.fillText('BUS', w / 2, 112);
      // pictogramme bus
      g.fillRect(44, 160, 168, 74); g.fillStyle = '#f2c200';
      for (var i = 0; i < 4; i++) g.fillRect(54 + i * 38, 170, 28, 24);
      g.fillStyle = '#111'; g.beginPath(); g.arc(80, 238, 16, 0, 6.3); g.arc(176, 238, 16, 0, 6.3); g.fill();
      g.font = '900 52px Arial Black, Arial, sans-serif'; g.fillText('STOP', w / 2, 284);
    }, false), roughness: 0.45, side: T.DoubleSide });
    (function () {
      var sStop = 10.2, b = worldAt(sStop, -5.15, 0.16);
      var yaw = Math.atan2(CAMPOS.x - b.x, CAMPOS.z - b.z);
      var S = mat4(b.x, b.y, b.z, 0, yaw, 0);
      function P(key, geo, x, y, z, sx, sy, sz) { put(key, geo, new T.Matrix4().multiplyMatrices(S, mat4(x, y, z, 0, 0, 0, sx || 1, sy || 1, sz || 1))); }
      P('pole', new T.CylinderGeometry(0.045, 0.045, 3.2, 8), 0, 1.6, -0.03);
      P('busStopSign', planeG, 0, 2.6, 0.03, 0.76, 0.95, 1);
      P('pole', boxG, 0, 2.6, -0.005, 0.8, 0.99, 0.03);
      P('pole', boxG, 0, 2.6, 0.0, 0.8, 0.99, 0.03);
      // banc
      // banc sur le trottoir, face \u00e0 la rue (dossier c\u00f4t\u00e9 maisons)
      var bb = worldAt(sStop + 2.2, -7.35, 0.17), BB = mat4(bb.x, bb.y, bb.z, 0, headingAt(sStop) - Math.PI / 2, 0);
      function Q(key, x, y, z, sx, sy, sz) { put(key, boxG, new T.Matrix4().multiplyMatrices(BB, mat4(x, y, z, 0, 0, 0, sx, sy, sz))); }
      [-0.75, 0.75].forEach(function (lx) {
        Q('pole', lx, 0.22, 0.16, 0.05, 0.44, 0.05); Q('pole', lx, 0.42, -0.18, 0.05, 0.84, 0.05);
        Q('pole', lx, 0.62, 0.0, 0.05, 0.04, 0.42);
      });
      Q('bench', 0, 0.46, 0.0, 1.8, 0.045, 0.44);
      Q('bench', 0, 0.68, -0.2, 1.8, 0.11, 0.035); Q('bench', 0, 0.84, -0.2, 1.8, 0.11, 0.035);
    })();

    // ---------- le school bus (gar\u00e9 le long du trottoir gauche, face \u00e0 la cam\u00e9ra) ----------
    var busBase = worldAt(13.5, -2.95, 0);
    DOOR.set(busBase.x - 1.22, 1.75, busBase.z + 2.05);
    var BUS = mat4(busBase.x, 0, busBase.z, 0, -Math.PI / 2, 0);
    // le bus est regroup\u00e9 \u00e0 part pour pouvoir le faire vibrer (moteur au ralenti)
    var BUSG = new T.Group(); scene.add(BUSG);
    var WARN = [], STOP_ARM = null;
    function B(key, geo, x, y, z, sx, sy, sz, rx, ry, rz) { put('bus_' + key, geo, new T.Matrix4().multiplyMatrices(BUS, mat4(x, y, z, rx, ry, rz, sx, sy, sz))); }
    var BUS_LIGHTS = { head: [[4.37, 1.3, 0.78], [4.37, 1.3, -0.78]], top: [[2.64, 3.0, 1.02], [2.64, 3.0, -1.02], [2.64, 3.0, 0.83], [2.64, 3.0, -0.83]] };
    (function buildBus() {
      // rep\u00e8re : x vers l'avant, y vers le haut, z vers la droite du bus (c\u00f4t\u00e9 porte)
      var HW = 1.22, Y0 = 0.95, Y1 = 3.15, XR = -5.4, XF = 2.6;
      function rounded(w, y0, y1, rt) {
        var sh = new T.Shape(), hw = w / 2;
        sh.moveTo(-hw, y0); sh.lineTo(hw, y0); sh.lineTo(hw, y1 - rt); sh.quadraticCurveTo(hw, y1, hw - rt, y1);
        sh.lineTo(-hw + rt, y1); sh.quadraticCurveTo(-hw, y1, -hw, y1 - rt); sh.lineTo(-hw, y0);
        return sh;
      }
      function extrudeX(shape, x0, x1) {
        var g = new T.ExtrudeGeometry(shape, { depth: x1 - x0, bevelEnabled: false, curveSegments: 10 });
        g.rotateY(Math.PI / 2); g.translate(x0, 0, 0); return g; // rotateY(+90) : z d'extrusion -> +x, x du profil -> -z (profil sym\u00e9trique)
      }
      // caisse
      B('paint', extrudeX(rounded(2 * HW, Y0, Y1, 0.42), XR, XF), 0, 0, 0);
      // capot + ailes
      B('paint', extrudeX(rounded(1.9, Y0, 1.92, 0.32), XF, 4.32), 0, 0, 0);
      // ailes avant noires arrondies au-dessus des roues + passages de roue arri\u00e8re
      function arch(cx, cy, r0, r1, a0, a1, z0, depth, key) {
        var sh = new T.Shape();
        sh.absarc(cx, cy, r1, a0, a1, false); sh.absarc(cx, cy, r0, a1, a0, true);
        var g = new T.ExtrudeGeometry(sh, { depth: depth, bevelEnabled: false, curveSegments: 18 });
        g.translate(0, 0, z0); B(key, g, 0, 0, 0);
      }
      [1, -1].forEach(function (sd) {
        var z0 = sd > 0 ? 0.9 : -1.3;
        arch(3.45, 0.5, 0.56, 0.7, 0.05, Math.PI - 0.05, z0, 0.4, 'black');
        // marchepied entre l'aile et la caisse
        B('black', boxG, 2.72, 0.56, sd * 1.1, 0.12, 0.08, 0.4);
        // passage de roue arri\u00e8re d\u00e9coup\u00e9 dans la caisse
        arch(-3.0, 0.5, 0.54, 0.64, 0.0, Math.PI, sd > 0 ? HW - 0.02 : -HW - 0.01, 0.03, 'black');
      });
      // jupe noire + ch\u00e2ssis
      B('black', boxG, -4.5, 0.72, 0, 1.7, 0.46, 2.34);
      B('black', boxG, 0.2, 0.72, 0, 4.4, 0.46, 2.34);
      B('black', boxG, -1.4, 0.6, 0, 9.0, 0.2, 1.4);
      B('black', boxG, -1.0, 0.95, 0, 8.8, 0.05, 2 * HW + 0.03);
      // bandes noires
      // bandes noires (c\u00f4t\u00e9 porte : elles s'arr\u00eatent avant la porte)
      [1.22, 2.0].forEach(function (y) {
        [1, -1].forEach(function (sd) {
          var x1 = sd > 0 ? 1.56 : XF;
          B('black', planeG, (XR + x1) / 2, y, sd * (HW + 0.03), x1 - XR, 0.055, 1, 0, sd > 0 ? 0 : Math.PI, 0);
        });
        B('black', planeG, XR - 0.012, y, 0, 2 * HW, 0.055, 1, 0, -Math.PI / 2, 0);
      });
      [1, -1].forEach(function (sd) {
        var zf = sd * (HW + 0.008), ry = sd > 0 ? 0 : Math.PI;
        // vitres lat\u00e9rales : joint noir + verre, montants jaunes entre chaque vitre
        for (var i = 0; i < 9; i++) {
          var x = -4.85 + i * 0.78;
          if (sd > 0 && x > 1.5) continue;
          B('black', planeG, x, 2.48, zf, 0.68, 0.84, 1, 0, ry, 0);
          B('glass', planeG, x, 2.48, sd * (HW + 0.018), 0.6, 0.76, 1, 0, ry, 0);
          B('black', planeG, x, 2.5, sd * (HW + 0.026), 0.6, 0.025, 1, 0, ry, 0);
        }
        // marquage
        B('side', planeG, -1.55, 1.6, sd * (HW + 0.014), 6.1, 0.72, 1, 0, ry, 0);
        // feux lat\u00e9raux
        B('lampA', planeG, 2.4, 1.1, sd * (HW + 0.01), 0.14, 0.08, 1, 0, ry, 0);
        B('lampR', planeG, -5.25, 1.1, sd * (HW + 0.01), 0.14, 0.08, 1, 0, ry, 0);
      });
      // porte (c\u00f4t\u00e9 droit, \u00e0 l'avant)
      B('black', planeG, 2.05, 1.95, HW + 0.006, 0.96, 2.0, 1);
      // ---- int\u00e9rieur du bus, visible uniquement \u00e0 travers l'ouverture de la porte (portail au stencil)
      (function interior() {
        var X0 = -5.25, X1 = 2.5, FY = 1.32, CY = 3.1, ZW = 1.19;
        var portalG = new T.PlaneGeometry(0.86, 1.92);
        function portalMat(pass) {
          if (pass === 1) return new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false, stencilWrite: true, stencilRef: 1, stencilFunc: T.AlwaysStencilFunc, stencilZPass: T.ReplaceStencilOp });
          // 2e passe : on remet la profondeur au fond l\u00e0 o\u00f9 la porte est visible
          return new T.ShaderMaterial({ vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w * 0.99999; }',
            fragmentShader: 'void main(){ gl_FragColor = vec4(0.0); }', colorWrite: false, depthWrite: true, depthFunc: T.AlwaysDepth,
            stencilWrite: true, stencilRef: 1, stencilFunc: T.EqualStencilFunc, stencilFail: T.KeepStencilOp, stencilZFail: T.KeepStencilOp, stencilZPass: T.KeepStencilOp });
        }
        var pm = new T.Matrix4().multiplyMatrices(BUS, mat4(2.05, 1.93, HW + 0.012, 0, 0, 0));
        [1, 2].forEach(function (pass) {
          var m = new T.Mesh(portalG, portalMat(pass)); m.matrixAutoUpdate = false; m.matrix.copy(pm); m.renderOrder = pass; m.frustumCulled = false; BUSG.add(m);
        });
        // le pare-brise est aussi une fen\u00eatre sur l'int\u00e9rieur : on voit le conducteur depuis la rue
        var wsG = new T.PlaneGeometry(1.04, 0.9);
        [0.56, -0.56].forEach(function (wz) {
          var wm = new T.Matrix4().multiplyMatrices(BUS, mat4(XF + 0.009, 2.42, wz, 0, Math.PI / 2, 0));
          [1, 2].forEach(function (pass) {
            var m = new T.Mesh(wsG, portalMat(pass)); m.matrixAutoUpdate = false; m.matrix.copy(wm); m.renderOrder = pass; m.frustumCulled = false; BUSG.add(m);
          });
        });
        function im(key, o) {
          var mm = new T.MeshStandardMaterial(Object.assign({ roughness: 0.75 }, o));
          mm.stencilWrite = true; mm.stencilRef = 1; mm.stencilFunc = T.EqualStencilFunc;
          mm.stencilFail = T.KeepStencilOp; mm.stencilZFail = T.KeepStencilOp; mm.stencilZPass = T.KeepStencilOp;
          M[key] = mm;
        }
        var warm = 0xffc98a;
        im('in_wall', { color: 0xeee5d2, emissive: warm, emissiveIntensity: 0.5, side: T.BackSide });
        im('in_floor', { color: 0x3b3a38, emissive: 0x2a1a0c, emissiveIntensity: 0.3, roughness: 0.9 });
        im('in_aisle', { color: 0x262524, emissive: 0x1a1008, emissiveIntensity: 0.3, roughness: 0.95 });
        im('in_step', { color: 0x4a4744, emissive: 0x2a1a0c, emissiveIntensity: 0.3 });
        im('in_nose', { color: 0xf2c200, emissive: 0x6a4a00, emissiveIntensity: 0.5 });
        im('in_seat', { color: 0x3f7a4c, emissive: 0x10301a, emissiveIntensity: 0.55, roughness: 0.6 });
        im('in_seatTop', { color: 0x2e5c39, emissive: 0x0c2414, emissiveIntensity: 0.5, roughness: 0.55 });
        im('in_chrome', { color: 0xd8d8d8, metalness: 0.6, roughness: 0.25, emissive: 0x6a5a48, emissiveIntensity: 0.35 });
        im('in_black', { color: 0x161616, roughness: 0.6, emissive: 0x100a06, emissiveIntensity: 0.4 });
        im('in_light', { color: 0xfff4dc, emissive: 0xfff0d0, emissiveIntensity: 1.6 });
        im('in_win', { map: canvasTex(64, 256, function (g, w, h) {
          var gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#6f86c4'); gr.addColorStop(0.45, '#d8a2b4'); gr.addColorStop(0.72, '#f4a964'); gr.addColorStop(0.8, '#2a2a22'); gr.addColorStop(1, '#1f2219');
          g.fillStyle = gr; g.fillRect(0, 0, w, h);
        }, false), emissive: 0xffffff, emissiveIntensity: 0.9, roughness: 0.2 });
        M.in_win.emissiveMap = M.in_win.map;
        im('in_sign', { map: textTex('GAR\u00c7ON PRINTEMPS TOUR \u00b7 2026\u20132027', 1024, 96, '700 52px Arial, Helvetica, sans-serif', '#ffb21a', '#0d0d0d'), emissive: 0xffffff, emissiveIntensity: 0.9 });
        M.in_sign.emissiveMap = M.in_sign.map;
        function IB(key, x0, x1, y0, y1, z0, z1) { B(key, boxG, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0); }
        // coque (vue de l'int\u00e9rieur)
        IB('in_wall', X0, X1, 0.95, CY, -ZW, ZW);
        // plancher + marches
        IB('in_floor', X0, 1.6, 0.95, FY, -ZW, ZW);
        IB('in_floor', 1.6, X1, 0.95, FY, -ZW, 0.62);
        IB('in_aisle', X0, 1.55, FY, FY + 0.006, -0.28, 0.28);
        IB('in_step', 1.6, X1, 0.95, 1.1, 0.9, ZW);
        IB('in_step', 1.6, X1, 0.95, 1.21, 0.76, 0.9);
        IB('in_step', 1.6, X1, 0.95, FY - 0.005, 0.62, 0.76);
        [[1.1, 0.9], [1.21, 0.76], [FY, 0.62]].forEach(function (st) { IB('in_nose', 1.6, X1, st[0] - 0.012, st[0] + 0.004, st[1], st[1] + 0.035); });
        // fen\u00eatres vues de l'int\u00e9rieur (coucher de soleil)
        for (var i = 0; i < 9; i++) {
          var x = -4.85 + i * 0.78;
          B('in_win', planeG, x, 2.48, -ZW + 0.01, 0.6, 0.76, 1);
          if (x < 1.5) B('in_win', planeG, x, 2.48, ZW - 0.01, 0.6, 0.76, 1, 0, Math.PI, 0);
        }
        B('in_win', planeG, X1 - 0.01, 2.45, 0, 2.1, 0.9, 1, 0, -Math.PI / 2, 0);
        // bandeau lumineux \u00ab GAR\u00c7ON PRINTEMPS TOUR \u00bb au-dessus du pare-brise
        B('in_sign', planeG, X1 - 0.012, 2.97, 0, 1.9, 0.16, 1, 0, -Math.PI / 2, 0);
        // r\u00e9glettes au plafond
        [-0.55, 0.55].forEach(function (z) { IB('in_light', X0 + 0.2, X1 - 0.2, CY - 0.03, CY, z - 0.05, z + 0.05); });
        im('in_frame', { color: 0x2a2b2d, metalness: 0.4, roughness: 0.45, emissive: 0x140c06, emissiveIntensity: 0.4 });
        im('in_panel', { color: 0x8a8f94, roughness: 0.5, emissive: 0x3a2c1e, emissiveIntensity: 0.35 });
        im('in_drvSeat', { color: 0x2b2f36, roughness: 0.7, emissive: 0x120c08, emissiveIntensity: 0.4 });
        im('in_dash', { color: 0x232426, roughness: 0.8, emissive: 0x120c08, emissiveIntensity: 0.35 });
        im('in_gauge', { color: 0x101010, emissive: 0xffb45a, emissiveIntensity: 0.55, roughness: 0.3 });
        im('in_skin', { color: 0xf0c4a4, roughness: 0.65, emissive: 0x5a2e18, emissiveIntensity: 0.32 });
        im('in_hair', { color: 0xc2471a, roughness: 0.8, emissive: 0x6a1c06, emissiveIntensity: 0.45 });
        im('in_shirt', { color: 0x9db8d8, roughness: 0.8, emissive: 0x2a2a30, emissiveIntensity: 0.35 });
        im('in_pants', { color: 0x2c3140, roughness: 0.85, emissive: 0x0e0c10, emissiveIntensity: 0.35 });
        im('in_shoe', { color: 0x1a1512, roughness: 0.6, emissive: 0x0a0604, emissiveIntensity: 0.3 });
        im('in_eye', { color: 0x16120f, roughness: 0.4 });
        var UP = new T.Vector3(0, 1, 0);
        function BQ(key, geo, x, y, z, q, sx, sy, sz) {
          var mm = new T.Matrix4().compose(new T.Vector3(x, y, z), q, new T.Vector3(sx == null ? 1 : sx, sy == null ? 1 : sy, sz == null ? 1 : sz));
          put('bus_' + key, geo, new T.Matrix4().multiplyMatrices(BUS, mm));
        }
        // segment cylindrique de a vers b (bras, jambes, tubes)
        function limb(key, a, b, r0, r1, seg) {
          var d = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length();
          var q = new T.Quaternion().setFromUnitVectors(UP, d.clone().normalize());
          BQ(key, new T.CylinderGeometry(r1 == null ? r0 : r1, r0, L, seg || 8), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, q);
        }
        var sph = new T.SphereGeometry(1, 14, 10);
        function sphere(key, x, y, z, r) { BQ(key, sph, x, y, z, new T.Quaternion(), r, r, r); }
        // banquettes vertes (deux par rang\u00e9e, all\u00e9e au milieu) : pied tubulaire c\u00f4t\u00e9 all\u00e9e, ferrure c\u00f4t\u00e9 paroi
        for (var r = 0; r < 8; r++) {
          var sx = 0.95 - r * 0.78;
          [[-1.1, -0.3], [0.3, 1.1]].forEach(function (zz, side) {
            if (side === 1 && sx > 1.2) return;
            var zc = (zz[0] + zz[1]) / 2, w = zz[1] - zz[0];
            var za = side ? zz[0] + 0.06 : zz[1] - 0.06, zwall = side ? zz[1] : zz[0];
            IB('in_seat', sx - 0.2, sx + 0.22, 1.56, 1.7, zz[0], zz[1]);
            IB('in_frame', sx - 0.16, sx + 0.18, 1.5, 1.56, zz[0] + 0.04, zz[1] - 0.04);
            // pied en U c\u00f4t\u00e9 all\u00e9e + platine au sol
            limb('in_frame', [sx - 0.12, FY, za], [sx - 0.08, 1.52, za], 0.022);
            limb('in_frame', [sx + 0.16, FY, za], [sx + 0.12, 1.52, za], 0.022);
            IB('in_frame', sx - 0.16, sx + 0.2, FY, FY + 0.025, za - 0.04, za + 0.04);
            // ferrure murale
            IB('in_frame', sx - 0.1, sx + 0.1, 1.38, 1.52, side ? zwall - 0.05 : zwall, side ? zwall : zwall + 0.05);
            B('in_seat', boxG, sx - 0.27, 1.99, zc, 0.11, 0.8, w, 0, 0, -0.1);
            B('in_seatTop', boxG, sx - 0.31, 2.4, zc, 0.14, 0.07, w + 0.01, 0, 0, -0.1);
            // poign\u00e9e chrom\u00e9e en haut du dossier, c\u00f4t\u00e9 all\u00e9e
            B('in_chrome', new T.CylinderGeometry(0.016, 0.016, 0.2, 8), sx - 0.3, 2.47, side ? zz[0] + 0.16 : zz[1] - 0.16, 1, 1, 1, Math.PI / 2, 0, 0);
          });
        }
        // ---------- poste de conduite ----------
        var DZ = -0.7;
        // tableau de bord : bloc bas + pupitre inclin\u00e9 + casquette des compteurs
        IB('in_dash', 2.3, X1, FY, 1.86, -ZW, 0.52);
        B('in_dash', boxG, 2.36, 1.92, -0.33, 0.32, 0.08, 1.7, 0, 0, 0.35);
        B('in_dash', boxG, 2.27, 2.05, DZ, 0.16, 0.12, 0.52, 0, 0, 0.5);
        var gq = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), new T.Vector3(-0.88, 0.48, 0));
        [-0.16, 0, 0.16].forEach(function (dz) { BQ('in_gauge', new T.CircleGeometry(0.045, 16), 2.185, 2.03, DZ + dz, gq); });
        // volant de bus, large et presque \u00e0 plat, sur sa colonne
        var WC = [2.08, 2.06, DZ], wq = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), new T.Vector3(-0.6, 0.8, 0));
        BQ('in_black', new T.TorusGeometry(0.21, 0.022, 8, 28), WC[0], WC[1], WC[2], wq);
        limb('in_black', [WC[0], WC[1], DZ - 0.2], [WC[0], WC[1], DZ + 0.2], 0.014);
        limb('in_black', WC, [2.34, 1.72, DZ], 0.035, 0.045);
        BQ('in_black', new T.CylinderGeometry(0.05, 0.05, 0.03, 12), WC[0] + 0.012, WC[1] + 0.016, DZ, new T.Quaternion().setFromUnitVectors(UP, new T.Vector3(-0.6, 0.8, 0)));
        // si\u00e8ge conducteur sur son pi\u00e9destal (plus rien ne flotte)
        IB('in_frame', 1.66, 1.96, FY, FY + 0.03, DZ - 0.2, DZ + 0.2);
        limb('in_frame', [1.8, FY, DZ], [1.8, 1.56, DZ], 0.07, 0.06, 12);
        IB('in_frame', 1.64, 1.98, 1.54, 1.59, DZ - 0.22, DZ + 0.22);
        IB('in_drvSeat', 1.58, 2.02, 1.59, 1.73, DZ - 0.27, DZ + 0.27);
        B('in_drvSeat', boxG, 1.58, 2.08, DZ, 0.12, 0.72, 0.52, 0, 0, -0.14);
        B('in_drvSeat', boxG, 1.52, 2.53, DZ, 0.1, 0.2, 0.3, 0, 0, -0.14);
        limb('in_frame', [1.55, 2.42, DZ - 0.08], [1.535, 2.47, DZ - 0.08], 0.01);
        limb('in_frame', [1.55, 2.42, DZ + 0.08], [1.535, 2.47, DZ + 0.08], 0.01);
        // ---------- le conducteur, roux ----------
        var HZ = [-0.11, 0.11];
        // jambes
        HZ.forEach(function (dz, li) {
          var z = DZ + dz, kx = 2.1, ky = 1.83;
          limb('in_pants', [1.74, 1.8, z], [kx, ky, z], 0.085, 0.075, 10);
          sphere('in_pants', kx, ky, z, 0.075);
          var fx = 2.2 + li * 0.04, fy = FY + 0.08;
          limb('in_pants', [kx, ky, z], [fx, fy + 0.04, z], 0.065, 0.055, 10);
          IB('in_shoe', fx - 0.05, fx + 0.16, FY, FY + 0.09, z - 0.05, z + 0.05);
        });
        IB('in_pants', 1.62, 1.86, 1.72, 1.86, DZ - 0.19, DZ + 0.19);
        // buste l\u00e9g\u00e8rement pench\u00e9 en arri\u00e8re (chemise bleu ciel)
        var hip = [1.74, 1.82, DZ], sh = [1.7, 2.36, DZ];
        BQ('in_shirt', new T.CylinderGeometry(0.21, 0.19, 0.58, 14), (hip[0] + sh[0]) / 2, (hip[1] + sh[1]) / 2, DZ,
          new T.Quaternion().setFromUnitVectors(UP, new T.Vector3(sh[0] - hip[0], sh[1] - hip[1], 0).normalize()), 0.72, 1, 1.12);
        BQ('in_shirt', sph, sh[0], sh[1] - 0.02, DZ, new T.Quaternion(), 0.15, 0.08, 0.24);
        // bras jusqu'au volant
        HZ.forEach(function (dz, li) {
          var s = li ? 1 : -1, z0 = DZ + s * 0.24;
          var el = [1.84, 2.06, DZ + s * 0.27], hd = [WC[0] - 0.02, WC[1] + 0.09, DZ + s * 0.19];
          sphere('in_shirt', sh[0], sh[1] - 0.04, z0, 0.075);
          limb('in_shirt', [sh[0], sh[1] - 0.04, z0], el, 0.07, 0.06, 10);
          limb('in_skin', el, hd, 0.045, 0.038, 8);
          sphere('in_skin', hd[0], hd[1], hd[2], 0.05);
        });
        // cou + t\u00eate tourn\u00e9e vers la porte (il regarde ceux qui montent)
        limb('in_skin', [1.71, 2.38, DZ], [1.72, 2.5, DZ], 0.055, 0.05, 10);
        var HC = [1.73, 2.6, DZ], ha = 0.75, fdx = Math.cos(ha), fdz = Math.sin(ha);
        var hq = new T.Quaternion().setFromAxisAngle(UP, -ha);
        BQ('in_skin', sph, HC[0], HC[1], HC[2], hq, 0.11, 0.135, 0.1);
        // nez, yeux, oreilles
        BQ('in_skin', sph, HC[0] + fdx * 0.1, HC[1] - 0.005, HC[2] + fdz * 0.1, hq, 0.025, 0.035, 0.022);
        [-1, 1].forEach(function (e) {
          var ex = HC[0] + fdx * 0.092 - fdz * e * 0.04, ez = HC[2] + fdz * 0.092 + fdx * e * 0.04;
          sphere('in_eye', ex, HC[1] + 0.025, ez, 0.0105);
          BQ('in_skin', sph, HC[0] - fdz * e * 0.1, HC[1], HC[2] + fdx * e * 0.1, hq, 0.02, 0.035, 0.02);
        });
        // cheveux roux (calotte + nuque + m\u00e8che) et barbe rousse
        BQ('in_hair', new T.SphereGeometry(1, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.52), HC[0] - fdx * 0.02, HC[1] + 0.055, HC[2] - fdz * 0.02, hq, 0.122, 0.13, 0.115);
        BQ('in_hair', sph, HC[0] - fdx * 0.045, HC[1] - 0.02, HC[2] - fdz * 0.045, hq, 0.09, 0.1, 0.1);
        BQ('in_hair', sph, HC[0] + fdx * 0.04, HC[1] - 0.075, HC[2] + fdz * 0.04, hq, 0.08, 0.065, 0.088);
        BQ('in_hair', sph, HC[0] + fdx * 0.098, HC[1] - 0.04, HC[2] + fdz * 0.098, hq, 0.018, 0.016, 0.045);
        [-1, 1].forEach(function (e) { BQ('in_hair', sph, HC[0] + fdx * 0.02 - fdz * e * 0.088, HC[1] - 0.03, HC[2] + fdz * 0.02 + fdx * e * 0.088, hq, 0.04, 0.06, 0.025); });
        // barre de s\u00e9paration derri\u00e8re le conducteur (panneau + tube)
        IB('in_panel', 1.34, 1.38, FY + 0.12, 1.92, -1.14, -0.34);
        limb('in_chrome', [1.36, FY, -0.32], [1.36, 3.08, -0.32], 0.022);
        limb('in_chrome', [1.36, 1.95, -1.17], [1.36, 1.95, -0.32], 0.022);
        // grand r\u00e9tro int\u00e9rieur au-dessus du pare-brise
        IB('in_frame', X1 - 0.12, X1 - 0.08, 2.86, 2.95, -0.35, 0.35);
        // barre de maintien et rampe d'escalier
        B('in_chrome', new T.CylinderGeometry(0.02, 0.02, 1.0, 10), 2.45, 1.6, 0.8, 1, 1, 1, 0.55, 0, 0);
        B('in_chrome', new T.CylinderGeometry(0.018, 0.018, 0.4, 8), 1.57, 2.2, 0.95, 1, 1, 1, Math.PI / 2, 0, 0);
      })();
      // deux vantaux mobiles (ils s'ouvrent quand on monte)
      (function () {
        var root = new T.Group(); root.matrixAutoUpdate = false; root.matrix.copy(BUS); BUSG.add(root);
        var frameG = new T.BoxGeometry(0.43, 1.9, 0.035);
        [[1.62, 1], [2.48, -1]].forEach(function (d) {
          var pivot = new T.Group(); pivot.position.set(d[0], 1.93, HW + 0.03); root.add(pivot);
          var leaf = new T.Group(); leaf.position.x = d[1] * 0.215; pivot.add(leaf);
          leaf.add(new T.Mesh(frameG, M.black)); leaf.children[0].renderOrder = 4;
          var top = new T.Mesh(planeG, M.doorLit); top.renderOrder = 4; top.position.set(0, 0.4, 0.02); top.scale.set(0.35, 0.92, 1); leaf.add(top);
          var bot = new T.Mesh(planeG, M.doorLit); bot.renderOrder = 4; bot.position.set(0, -0.5, 0.02); bot.scale.set(0.35, 0.62, 1); leaf.add(bot);
          DOOR_LEAVES.push({ pivot: pivot, dir: d[1] });
        });
      })();
      B('chrome', boxG, 1.52, 1.95, HW + 0.05, 0.03, 1.1, 0.03);
      // vitre conducteur (c\u00f4t\u00e9 gauche) + bras STOP repli\u00e9
      B('black', planeG, 2.1, 2.48, -(HW + 0.006), 0.8, 0.84, 1, 0, Math.PI, 0);
      B('glass', planeG, 2.1, 2.48, -(HW + 0.012), 0.72, 0.76, 1, 0, Math.PI, 0);
      (function () {
        var root = new T.Group(); root.matrixAutoUpdate = false; root.matrix.copy(BUS); BUSG.add(root);
        var pivot = new T.Group(); pivot.position.set(2.45, 1.62, -(HW + 0.05)); root.add(pivot);
        var arm = new T.Mesh(new T.BoxGeometry(0.06, 0.03, 0.02), M.black); arm.position.set(-0.03, 0, 0); pivot.add(arm);
        var sgn = new T.Mesh(new T.CylinderGeometry(0.24, 0.24, 0.03, 8), M.stop); sgn.rotation.set(-Math.PI / 2, Math.PI / 8 - Math.PI / 2, 0); sgn.position.set(-0.3, 0, 0); pivot.add(sgn);
        var back = new T.Mesh(new T.CylinderGeometry(0.245, 0.245, 0.02, 8), M.stop); back.rotation.set(Math.PI / 2, Math.PI / 8, 0); back.position.set(-0.3, 0, 0.012); pivot.add(back);
        sgn.castShadow = back.castShadow = true;
        STOP_ARM = pivot;
      })();
      // face avant : pare-brise, panneau de destination, feux
      var fx = XF + 0.006;
      B('black', planeG, fx, 2.42, 0, 2.3, 1.02, 1, 0, Math.PI / 2, 0);
      B('cabGlass', planeG, fx + 0.006, 2.42, 0.56, 1.04, 0.9, 1, 0, Math.PI / 2, 0);
      B('cabGlass', planeG, fx + 0.006, 2.42, -0.56, 1.04, 0.9, 1, 0, Math.PI / 2, 0);
      B('black', planeG, fx, 3.0, 0, 1.36, 0.26, 1, 0, Math.PI / 2, 0);
      B('dest', planeG, fx + 0.006, 3.0, 0, 1.28, 0.19, 1, 0, Math.PI / 2, 0);
      BUS_LIGHTS.top.forEach(function (l, i) {
        B('black', planeG, fx, l[1], l[2], 0.18, 0.2, 1, 0, Math.PI / 2, 0);
        var wk = (i < 2 ? 'warnR' : 'warnA') + (l[2] > 0 ? 'L' : 'R');
        if (!M[wk]) { M[wk] = (i < 2 ? M.lampR : M.lampA).clone(); WARN.push({ key: wk, red: i < 2, left: l[2] > 0, base: M[wk].emissiveIntensity }); }
        B(wk, new T.CylinderGeometry(0.075, 0.075, 0.03, 16), fx + 0.02, l[1], l[2], 1, 1, 1, 0, 0, Math.PI / 2);
      });
      // calandre
      var gx = 4.32 + 0.006;
      B('grilleBack', planeG, gx, 1.38, 0, 1.0, 0.58, 1, 0, Math.PI / 2, 0);
      for (var i = 0; i < 6; i++) B('chrome', boxG, gx + 0.015, 1.15 + i * 0.09, 0, 0.02, 0.025, 0.96);
      B('chrome', boxG, gx + 0.01, 1.38, 0.51, 0.03, 0.64, 0.04);
      B('chrome', boxG, gx + 0.01, 1.38, -0.51, 0.03, 0.64, 0.04);
      B('chrome', boxG, gx + 0.01, 1.69, 0, 0.03, 0.04, 1.06);
      B('chrome', boxG, gx + 0.01, 1.07, 0, 0.03, 0.04, 1.06);
      // phares
      BUS_LIGHTS.head.forEach(function (l) {
        B('chrome', boxG, l[0] - 0.02, l[1], l[2], 0.04, 0.24, 0.3);
        B('lampW', planeG, l[0] + 0.004, l[1], l[2], 0.24, 0.16, 1, 0, Math.PI / 2, 0);
      });
      // pare-chocs + plaque
      B('black', boxG, 4.46, 0.78, 0, 0.26, 0.32, 2.46);
      B('plate', planeG, 4.596, 0.78, 0, 0.5, 0.25, 1, 0, Math.PI / 2, 0);
      // r\u00e9troviseurs (bras + miroir, fix\u00e9s au montant du pare-brise)
      [1, -1].forEach(function (sd) {
        B('black', boxG, 2.75, 2.25, sd * 1.42, 0.05, 0.05, 0.45);
        B('black', boxG, 2.78, 2.15, sd * 1.66, 0.08, 0.42, 0.2);
      });
      // arri\u00e8re
      B('black', planeG, XR - 0.006, 2.3, 0, 0.9, 1.6, 1, 0, -Math.PI / 2, 0);
      B('glass', planeG, XR - 0.012, 2.55, 0, 0.75, 0.7, 1, 0, -Math.PI / 2, 0);
      B('lampR', planeG, XR - 0.012, 1.15, 0.85, 0.22, 0.22, 1, 0, -Math.PI / 2, 0);
      B('lampR', planeG, XR - 0.012, 1.15, -0.85, 0.22, 0.22, 1, 0, -Math.PI / 2, 0);
      // roues (pneus + jantes), arri\u00e8re jumel\u00e9es
      var tire = new T.CylinderGeometry(0.5, 0.5, 0.3, 32);
      var rim = new T.CylinderGeometry(0.21, 0.21, 0.31, 24);
      var nut = new T.CylinderGeometry(0.022, 0.022, 0.33, 6);
      [[3.45, 1.02, true], [3.45, -1.02, true], [-3.0, 1.04, true], [-3.0, -1.04, true], [-3.0, 0.74, false], [-3.0, -0.74, false]].forEach(function (w) {
        B('rubber', tire, w[0], 0.5, w[1], 1, 1, 1, Math.PI / 2, 0, 0);
        if (w[2]) {
          B('chrome', rim, w[0], 0.5, w[1], 1, 1, 1, Math.PI / 2, 0, 0);
          for (var n = 0; n < 8; n++) { var a = n / 8 * 6.283; B('chrome', nut, w[0] + Math.cos(a) * 0.13, 0.5 + Math.sin(a) * 0.13, w[1], 1, 1, 1, Math.PI / 2, 0, 0); }
        }
      });
    })();

    } else {
      // --- mat\u00e9riaux propres \u00e0 la c\u00e9r\u00e9monie
      var GRADV = 4;
      std('grad', { map: canvasTex(256 * GRADV, 448, function (g, w, h) {
        g.clearRect(0, 0, w, h);
        var hairs = ['#2a1c14', '#8a5f34', '#151110', '#5e3018'];
        for (var v = 0; v < GRADV; v++) {
          var o = v * 256, cxh = o + 128 + (v % 2 ? 4 : -3), longHair = v === 1 || v === 3;
          g.save(); g.beginPath(); g.rect(o, 0, 256, h); g.clip();
          // toge
          var gr = g.createLinearGradient(0, 180, 0, h); gr.addColorStop(0, '#a3221a'); gr.addColorStop(1, '#5e110c');
          g.fillStyle = gr;
          g.beginPath(); g.moveTo(o + 34, h); g.bezierCurveTo(o + 30, 300, o + 26, 222, cxh - 70, 206);
          g.quadraticCurveTo(cxh, 176, cxh + 70, 206); g.bezierCurveTo(o + 230, 222, o + 226, 300, o + 222, h); g.closePath(); g.fill();
          g.strokeStyle = 'rgba(40,5,3,0.45)'; g.lineWidth = 4;
          for (var f = 0; f < 5; f++) { var fx = o + 70 + f * 29 + (v * 7 % 11); g.beginPath(); g.moveTo(fx, 250 + f * 6); g.quadraticCurveTo(fx + 6, 340, fx - 4, h); g.stroke(); }
          // cheveux longs sur les \u00e9paules
          g.fillStyle = hairs[v];
          if (longHair) { g.beginPath(); g.moveTo(cxh - 46, 140); g.quadraticCurveTo(cxh - 58, 250, cxh - 30, 268); g.lineTo(cxh + 30, 268); g.quadraticCurveTo(cxh + 58, 250, cxh + 46, 140); g.fill(); }
          // \u00e9tole dor\u00e9e
          g.strokeStyle = '#d9a531'; g.lineWidth = 16; g.beginPath(); g.moveTo(cxh - 62, 214); g.quadraticCurveTo(cxh, 190, cxh + 62, 214); g.stroke();
          // nuque + t\u00eate
          g.fillStyle = '#7a5040'; g.fillRect(cxh - 15, 172, 30, 22);
          g.fillStyle = hairs[v]; g.beginPath(); g.ellipse(cxh, 140, 37, 44, 0, 0, 6.3); g.fill();
          g.fillStyle = 'rgba(255,255,255,0.08)'; g.beginPath(); g.ellipse(cxh + 12, 122, 20, 26, 0.3, 0, 6.3); g.fill();
          // toque : calotte + plateau vu de derri\u00e8re
          g.fillStyle = '#111'; g.fillRect(cxh - 34, 96, 68, 20);
          var tilt = (v - 1.5) * 3;
          g.beginPath(); g.moveTo(cxh - 80, 96 + tilt); g.lineTo(cxh, 78); g.lineTo(cxh + 80, 96 - tilt); g.lineTo(cxh, 112); g.closePath(); g.fill();
          g.strokeStyle = 'rgba(255,255,255,0.18)'; g.lineWidth = 2; g.beginPath(); g.moveTo(cxh - 80, 96 + tilt); g.lineTo(cxh, 78); g.lineTo(cxh + 80, 96 - tilt); g.stroke();
          // pompon
          var side = v % 2 ? -1 : 1;
          g.strokeStyle = '#f0c040'; g.lineWidth = 3; g.beginPath(); g.moveTo(cxh, 94); g.lineTo(cxh + side * 60, 99); g.lineTo(cxh + side * 63, 140); g.stroke();
          g.fillStyle = '#f0c040'; g.fillRect(cxh + side * 63 - 4, 136, 8, 24);
          g.restore();
        }
      }, false), alphaTest: 0.5, vertexColors: true, roughness: 0.9, side: T.DoubleSide });
      std('carpet', { color: 0x701712, roughness: 0.95 });
      std('clock', { map: canvasTex(256, 256, function (g, w, h) {
        g.clearRect(0, 0, w, h);
        g.fillStyle = '#1b2340'; g.beginPath(); g.arc(128, 128, 126, 0, 6.3); g.fill();
        g.fillStyle = '#f6f1e4'; g.beginPath(); g.arc(128, 128, 112, 0, 6.3); g.fill();
        g.fillStyle = '#1b2340';
        for (var i = 0; i < 12; i++) { var a = i / 12 * Math.PI * 2; g.save(); g.translate(128 + Math.sin(a) * 96, 128 - Math.cos(a) * 96); g.rotate(a); g.fillRect(-3, -10, 6, 20); g.restore(); }
        g.lineCap = 'round'; g.strokeStyle = '#1b2340';
        g.lineWidth = 9; g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + 52, 128 + 20); g.stroke();   // ~ 7 h 55
        g.lineWidth = 6; g.beginPath(); g.moveTo(128, 128); g.lineTo(128 - 18, 128 - 82); g.stroke();
      }, false), transparent: true, alphaTest: 0.4, roughness: 0.6 });
      std('schoolName', { map: canvasTex(1024, 80, function (g, w, h) {
        g.fillStyle = '#f3efe6'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#1b2340'; g.font = '700 46px Georgia, Times New Roman, serif'; g.textAlign = 'left'; g.textBaseline = 'middle';
        if ('letterSpacing' in g) g.letterSpacing = '4px'; g.fillText('HIGH SCHOOL', 520, h / 2 + 3);
      }, false), roughness: 0.6 });
      withLogo(M.schoolName.map, '#1b2340', function (g, img, w, h) { var lh = 70, lw = lh * LOGO_AR; g.drawImage(img, 500 - lw, (h - lh) / 2, lw, lh); });
      function gridWin(lit) {
        return canvasTex(128, 192, function (g, w, h) {
          if (lit) { var gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#ffcf8a'); gr.addColorStop(1, '#e98d45'); g.fillStyle = gr; }
          else { gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#3b4a66'); gr.addColorStop(0.5, '#141b28'); gr.addColorStop(1, '#253247'); g.fillStyle = gr; }
          g.fillRect(0, 0, w, h);
          g.fillStyle = '#efe9dc';
          for (var i = 1; i < 3; i++) g.fillRect(i * w / 3 - 2, 0, 4, h);
          for (i = 1; i < 4; i++) g.fillRect(0, i * h / 4 - 2, w, 4);
          g.fillRect(0, h / 2 - 4, w, 8);
        }, false);
      }
      var gl1 = gridWin(true), gl0 = gridWin(false);
      std('winLitGrid', { map: gl1, emissiveMap: gl1, emissive: 0xffffff, emissiveIntensity: 0.85, roughness: 0.4 });
      std('winDarkGrid', { map: gl0, roughness: 0.1, metalness: 0.6 });
      std('stageTop', { color: 0x5e4330, roughness: 0.65 });
      std('skirt', { color: 0x161e36, roughness: 1 });
      std('skirtFront', { map: canvasTex(512, 64, function (g, w, h) {
        for (var x = 0; x < w; x += 16) { var gr = g.createLinearGradient(x, 0, x + 16, 0); gr.addColorStop(0, '#0f1528'); gr.addColorStop(0.5, '#233056'); gr.addColorStop(1, '#0f1528'); g.fillStyle = gr; g.fillRect(x, 0, 16, h); }
      }, false), roughness: 1 });
      std('chairW', { color: 0xf0ece4, roughness: 0.5 });
      std('chairLeg', { color: 0xcfcac2, roughness: 0.35, metalness: 0.5 });
      std('seal', { map: canvasTex(256, 256, function (g, w, h) {
        g.clearRect(0, 0, w, h);
        g.fillStyle = '#d6281e'; g.beginPath(); g.arc(128, 128, 124, 0, 6.3); g.fill();
        g.strokeStyle = '#f6f1e4'; g.lineWidth = 4; g.beginPath(); g.arc(128, 128, 112, 0, 6.3); g.stroke(); g.beginPath(); g.arc(128, 128, 76, 0, 6.3); g.stroke();
        g.fillStyle = '#f6f1e4'; g.font = '900 72px Arial Black, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('GP', 128, 132);
        var txt = 'GAR\u00c7ON PRINTEMPS \u2022 CLASS OF 2026\u20132027 \u2022 ';
        g.font = '700 17px Arial, sans-serif';
        for (var i = 0; i < txt.length; i++) { var a = i / txt.length * Math.PI * 2; g.save(); g.translate(128 + Math.sin(a) * 94, 128 - Math.cos(a) * 94); g.rotate(a); g.fillText(txt[i], 0, 0); g.restore(); }
      }, false), transparent: true, alphaTest: 0.4, roughness: 0.5 });
      std('scroll', { color: 0xf4efe3, roughness: 0.8 });
      std('ribbon', { color: 0xb3241b, roughness: 0.6 });
      std('speaker', { color: 0x151515, roughness: 0.6 });
      std('speakerFace', { map: canvasTex(128, 256, function (g, w, h) {
        g.fillStyle = '#1a1a1a'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#0a0a0a'; g.beginPath(); g.arc(64, 170, 50, 0, 6.3); g.fill(); g.beginPath(); g.arc(64, 60, 26, 0, 6.3); g.fill();
        g.strokeStyle = '#333'; g.lineWidth = 3; g.beginPath(); g.arc(64, 170, 50, 0, 6.3); g.stroke(); g.beginPath(); g.arc(64, 60, 26, 0, 6.3); g.stroke();
      }, false), roughness: 0.7 });
      std('truss', { color: 0xbfc2c6, roughness: 0.35, metalness: 0.8 });
      std('banner', { map: canvasTex(1024, 146, function (g, w, h) {
        g.fillStyle = '#d6281e'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#f6f1e4'; g.textAlign = 'center'; g.textBaseline = 'middle';
        if ('letterSpacing' in g) g.letterSpacing = '1px';
        var fs = 70; do { g.font = '900 ' + fs + 'px Arial Black, Arial, sans-serif'; fs -= 2; } while (g.measureText('CLASS OF 2026\u20132027').width > w - 360 && fs > 30);
        g.textAlign = 'left'; g.fillText('CLASS OF 2026\u20132027', 340, h / 2 + 4);
      }, false), roughness: 0.8, side: T.FrontSide });
      withLogo(M.banner.map, '#f6f1e4', function (g, img, w, h) { var lh = 118, lw = lh * LOGO_AR; g.drawImage(img, 312 - lw, (h - lh) / 2, lw, lh); });
      std('bannerBack', { color: 0x9e1f18, roughness: 0.9 });
      std('wood', { color: 0x4a3626, roughness: 1 });
      // =====================================================================
      // C\u00c9R\u00c9MONIE : remise des dipl\u00f4mes en plein air devant le lyc\u00e9e
      // =====================================================================
      CAMPOS.set(0, 1.8, -1.5);
      // soleil un peu plus haut et de c\u00f4t\u00e9 : sinon l'ombre du lyc\u00e9e couvrirait toute la c\u00e9r\u00e9monie
      sun.position.set(0.95, 0.26, -0.18).normalize().multiplyScalar(120);
      sun.target.position.set(0, 0, -22);
      fill.intensity = 0.5; fill.position.set(0, 9, 30);
      hemi.intensity = 0.5;
      var bz = -40; // fa\u00e7ade du lyc\u00e9e
      function Bx(key, x, y, z, sx, sy, sz, ry) { put(key, boxG, mat4(x, y, z, 0, ry || 0, 0, sx, sy, sz)); }
      function Pl(key, x, y, z, sx, sy, ry, rx) { put(key, planeG, mat4(x, y, z, rx || 0, ry || 0, 0, sx, sy, 1)); }

      // --- sol
      var ground = new T.PlaneGeometry(400, 400); ground.rotateX(-Math.PI / 2);
      var gu = ground.attributes.uv.array; for (var gi = 0; gi < gu.length; gi++) gu[gi] *= 60;
      put('grass', ground, mat4(0, 0, -60));
      // all\u00e9e rouge jusqu'aux marches
      Bx('carpet', 0, 0.015, -7.6, 1.6, 0.03, 27);
      // all\u00e9e b\u00e9ton devant le lyc\u00e9e
      var pathG = new T.PlaneGeometry(16, 9); pathG.rotateX(-Math.PI / 2);
      var pu = pathG.attributes.uv.array; for (gi = 0; gi < pu.length; gi += 2) { pu[gi] *= 10; pu[gi + 1] *= 6; }
      put('concrete', pathG, mat4(0, 0.02, -34.5));

      // --- lyc\u00e9e en brique
      var brickF = texBrick.clone(); brickF.needsUpdate = true; brickF.repeat.set(50, 9);
      std('brickF', { map: brickF, roughness: 0.95, color: 0xd8b8a8 });
      var brickP = texBrick.clone(); brickP.needsUpdate = true; brickP.repeat.set(12, 11);
      std('brickP', { map: brickP, roughness: 0.95, color: 0xd8b8a8 });
      Bx('brickF', 0, 5, bz - 7, 64, 10, 14);
      Bx('trim', 0, 10.15, bz - 0.05, 64.4, 0.3, 0.5);          // corniche
      Bx('trim', 0, 0.35, bz + 0.03, 64.2, 0.7, 0.2);           // soubassement
      Bx('trim', 0, 4.15, bz + 0.03, 64.0, 0.18, 0.12);         // bandeau d'\u00e9tage
      // pavillon central
      Bx('brickP', 0, 6, bz + 1.0, 15, 12, 4);
      Bx('trim', 0, 12.1, bz + 2.6, 15.6, 0.35, 1.2);
      var ped = new T.Shape(); ped.moveTo(-8, 0); ped.lineTo(8, 0); ped.lineTo(0, 3.1); ped.lineTo(-8, 0);
      var pedG = new T.ExtrudeGeometry(ped, { depth: 0.8, bevelEnabled: false });
      put('trim', pedG, mat4(0, 12.25, bz + 2.4));
      Pl('clock', 0, 13.45, bz + 3.22, 1.6, 1.6);
      // portique : colonnes blanches + entablement avec le nom
      for (var ci = 0; ci < 4; ci++) {
        var cxp = -4.5 + ci * 3;
        put('trim', new T.CylinderGeometry(0.3, 0.34, 7.0, 14), mat4(cxp, 3.9, bz + 4.6));
        Bx('trim', cxp, 0.25, bz + 4.6, 0.9, 0.5, 0.9);
        Bx('trim', cxp, 7.5, bz + 4.6, 0.85, 0.3, 0.85);
      }
      Bx('trim', 0, 8.1, bz + 4.4, 11.0, 1.0, 1.2);
      Pl('schoolName', 0, 8.1, bz + 5.02, 10.4, 0.8);
      Bx('trim', 0, 0.2, bz + 4.0, 11.0, 0.4, 3.0);              // perron
      // portes ouvertes, \u00e9clair\u00e9es de l'int\u00e9rieur
      Bx('trim', 0, 1.9, bz + 3.02, 3.4, 3.4, 0.1);
      Pl('winLit', 0, 1.8, bz + 3.09, 2.8, 3.0);
      Bx('trim', 0, 1.8, bz + 3.1, 0.08, 3.0, 0.04);
      // fen\u00eatres (2 \u00e9tages) en ann\u00e9es 30 \u00e0 petits carreaux
      function win(x, y, z, lit) {
        Bx('trim', x, y, z + 0.02, 1.7, 2.4, 0.1);
        Pl(lit ? 'winLitGrid' : 'winDarkGrid', x, y, z + 0.08, 1.45, 2.15);
        Bx('trim', x, y - 1.3, z + 0.12, 1.9, 0.14, 0.24);
      }
      for (var wx = -30; wx <= 30.1; wx += 3) {
        if (Math.abs(wx) < 8.5) continue;
        win(wx, 2.3, bz, rnd() < 0.42); win(wx, 6.6, bz, rnd() < 0.35);
      }
      [-6, 6].forEach(function (x) { win(x, 2.3, bz + 3.0, true); win(x, 6.6, bz + 3.0, rnd() < 0.5); win(x, 10.0, bz + 3.0, false); });
      // coupole
      Bx('trim', 0, 15.9, bz - 1, 3.4, 1.6, 3.4);
      put('trim', new T.CylinderGeometry(1.25, 1.25, 2.4, 8), mat4(0, 17.9, bz - 1));
      for (var oi = 0; oi < 8; oi++) { var oa = oi / 8 * Math.PI * 2 + Math.PI / 8; Pl('winLit', Math.sin(oa) * 1.15, 18.0, bz - 1 + Math.cos(oa) * 1.15, 0.55, 1.3, oa); }
      put('roof', new T.ConeGeometry(1.55, 2.0, 8), mat4(0, 20.1, bz - 1));
      put('pole', new T.CylinderGeometry(0.03, 0.05, 1.6, 6), mat4(0, 21.8, bz - 1));
      FOOT.push([[-33, bz - 15], [33, bz - 15], [33, bz + 6], [-33, bz + 6]].map(function (c) { return new T.Vector3(c[0], 0, c[1]); }));

      // --- estrade
      var SZ0 = -21.5, SZ1 = -28, SW = 6.6, SH = 1.1;
      Bx('stageTop', 0, SH - 0.04, (SZ0 + SZ1) / 2, SW * 2, 0.08, SZ0 - SZ1);
      Bx('skirt', 0, (SH - 0.08) / 2, (SZ0 + SZ1) / 2 + 0.03, SW * 2 - 0.06, SH - 0.08, SZ0 - SZ1 - 0.04);
      Pl('skirtFront', 0, (SH - 0.08) / 2, SZ0 + 0.012, SW * 2 - 0.06, SH - 0.08);
      for (var st = 0; st < 3; st++) Bx('stageTop', 0, (st + 1) * SH / 3 / 2, SZ0 + 0.95 - st * 0.33, 2.8, (st + 1) * SH / 3, 0.33);
      FOOT.push([[-SW - 1, SZ1 - 1], [SW + 1, SZ1 - 1], [SW + 1, SZ0 + 1.2], [-SW - 1, SZ0 + 1.2]].map(function (c) { return new T.Vector3(c[0], 0, c[1]); }));
      // chaises des profs sur l'estrade (face au public)
      function chair(x, z, face, onStage) {
        var y0 = onStage ? SH : 0;
        var C = mat4(x, y0, z, 0, face, 0);
        function Cb(key, px, py, pz, sx, sy, sz) { put(key, boxG, new T.Matrix4().multiplyMatrices(C, mat4(px, py, pz, 0, 0, 0, sx, sy, sz))); }
        Cb('chairW', 0, 0.46, 0, 0.46, 0.04, 0.44);
        Cb('chairW', 0, 0.84, 0.21, 0.46, 0.3, 0.03);
        Cb('chairLeg', -0.2, 0.23, -0.19, 0.025, 0.46, 0.025); Cb('chairLeg', 0.2, 0.23, -0.19, 0.025, 0.46, 0.025);
        Cb('chairLeg', -0.2, 0.5, 0.21, 0.025, 1.0, 0.025); Cb('chairLeg', 0.2, 0.5, 0.21, 0.025, 1.0, 0.025);
      }
      for (var sc2 = 0; sc2 < 6; sc2++) chair(-4.2 + sc2 * 1.0 + (sc2 > 2 ? 2.4 : 0), -27.0, Math.PI, true);
      // pupitre avec le sceau GP
      Bx('skirt', 2.6, SH + 0.6, SZ0 - 1.2, 0.9, 1.2, 0.6);
      Bx('stageTop', 2.6, SH + 1.22, SZ0 - 1.25, 1.0, 0.06, 0.72);
      Pl('seal', 2.6, SH + 0.68, SZ0 - 0.895, 0.62, 0.62);
      put('pole', new T.CylinderGeometry(0.012, 0.012, 0.45, 6), mat4(2.6, SH + 1.45, SZ0 - 1.05, 0.5, 0, 0));
      // table des dipl\u00f4mes
      Bx('trim', -2.9, SH + 0.38, SZ0 - 1.3, 2.4, 0.76, 0.8);
      for (var di = 0; di < 16; di++) {
        var dx = -3.85 + (di % 8) * 0.27, dy = SH + 0.8 + (di < 8 ? 0 : 0.08), dz = SZ0 - 1.3 + (di < 8 ? 0 : 0.0) + (rnd() - 0.5) * 0.1;
        if (di >= 8) dx += 0.13;
        put('scroll', new T.CylinderGeometry(0.04, 0.04, 0.42, 10), mat4(dx, dy, dz, Math.PI / 2, 0, 0));
        put('ribbon', new T.CylinderGeometry(0.043, 0.043, 0.05, 10), mat4(dx, dy, dz, Math.PI / 2, 0, 0));
      }
      // enceintes (c'est aussi un concert)
      [-1, 1].forEach(function (sd) {
        Bx('speaker', sd * 5.7, SH + 0.8, SZ0 - 0.9, 0.85, 1.6, 0.7);
        Pl('speakerFace', sd * 5.7, SH + 0.8, SZ0 - 0.545, 0.75, 1.5);
        Bx('speaker', sd * 5.7, SH + 2.15, SZ0 - 0.9, 0.85, 1.1, 0.7);
        Pl('speakerFace', sd * 5.7, SH + 2.15, SZ0 - 0.545, 0.75, 1.0);
      });
      // portique de lumi\u00e8re + banni\u00e8re
      var TX = 7.4, TH = 7.2, TZ = SZ0 - 0.6;
      function truss(x0, y0, z0, x1, y1, z1) {
        var a = new T.Vector3(x0, y0, z0), b = new T.Vector3(x1, y1, z1), len = a.distanceTo(b);
        var mid = a.clone().add(b).multiplyScalar(0.5), dir = b.clone().sub(a).normalize();
        var q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), dir);
        [[-0.15, -0.15], [0.15, -0.15], [0.15, 0.15], [-0.15, 0.15]].forEach(function (o) {
          var g = new T.CylinderGeometry(0.025, 0.025, len, 5);
          g.translate(o[0], 0, o[1]);
          put('truss', g, new T.Matrix4().compose(mid, q, new T.Vector3(1, 1, 1)));
        });
        var n = Math.floor(len / 0.6);
        for (var i = 0; i < n; i++) {
          var g2 = new T.CylinderGeometry(0.012, 0.012, 0.42, 4); g2.rotateZ(0.8); g2.translate(0, -len / 2 + (i + 0.5) * len / n, 0.15);
          put('truss', g2, new T.Matrix4().compose(mid, q, new T.Vector3(1, 1, 1)));
          var g3 = g2.clone(); g3.translate(0, 0, -0.3);
          put('truss', g3, new T.Matrix4().compose(mid, q, new T.Vector3(1, 1, 1)));
        }
      }
      truss(-TX, 0, TZ, -TX, TH, TZ); truss(TX, 0, TZ, TX, TH, TZ); truss(-TX, TH, TZ, TX, TH, TZ);
      [-1, 1].forEach(function (sd) { Bx('speaker', sd * TX, 0.05, TZ, 0.8, 0.1, 0.8); });
      Pl('banner', 0, TH - 1.15, TZ + 0.2, 10.2, 1.45);
      Pl('bannerBack', 0, TH - 1.15, TZ + 0.18, 10.2, 1.45, Math.PI);
      for (var bi = 0; bi < 2; bi++) put('pole', new T.CylinderGeometry(0.008, 0.008, 0.45, 4), mat4(bi ? 4.9 : -4.9, TH - 0.2, TZ + 0.2));
      var SPOTS = [];
      [-5.5, -3.2, 3.2, 5.5].forEach(function (x) {
        put('speaker', new T.CylinderGeometry(0.16, 0.2, 0.42, 10), mat4(x, TH - 0.32, TZ + 0.35, 0.7, 0, 0));
        SPOTS.push(new T.Vector3(x, TH - 0.45, TZ + 0.58));
      });

      // --- chaises du public et dipl\u00f4m\u00e9s (vus de dos)
      var SEATS = [];
      for (var row = 0; row < 13; row++) {
        var rz = -18.6 + row * 1.15;
        for (var sdd = -1; sdd <= 1; sdd += 2) {
          for (var ch = 0; ch < 8; ch++) {
            var x = sdd * (1.25 + ch * 0.62);
            chair(x, rz, 0, false);
            var full = row < 9 ? 0.86 : 0.35;
            if (rnd() < full) SEATS.push([x, rz]);
          }
        }
      }
      SEATS.forEach(function (s) {
        var v = (rnd() * GRADV) | 0, h = rr(1.08, 1.2);
        var g = new T.PlaneGeometry(0.66, h); g.translate(0, h / 2 + 0.36, 0);
        var uv = g.attributes.uv.array; for (var i = 0; i < uv.length; i += 2) uv[i] = (uv[i] + v) / GRADV;
        var yaw = Math.atan2(CAMPOS.x - s[0], CAMPOS.z - s[1]);
        put('grad', g, mat4(s[0] + rr(-0.03, 0.03), 0, s[1] - 0.05, 0, yaw, 0), new T.Color().setHSL(0.02, 0.2, rr(0.85, 1.0)));
      });
      // dipl\u00f4m\u00e9s debout pr\u00e8s des marches (file d'attente)
      // poteaux et guirlandes
      var BULBS = [], WIRES = [];
      var poleZ = [-19.6, -13.2, -6.8, -0.4];
      poleZ.forEach(function (z) { [-1, 1].forEach(function (sd) { put('wood', new T.CylinderGeometry(0.07, 0.09, 4.8, 6), mat4(sd * 7.0, 2.4, z)); }); });
      function strand(a, b, sag, n) {
        var prev = null;
        for (var i = 0; i <= n; i++) {
          var t = i / n, p = a.clone().lerp(b, t); p.y -= Math.sin(t * Math.PI) * sag;
          if (i > 0 && i < n) BULBS.push(p.x, p.y - 0.06, p.z);
          if (prev) WIRES.push(prev.x, prev.y, prev.z, p.x, p.y, p.z);
          prev = p;
        }
      }
      for (var pz = 0; pz < poleZ.length; pz++) {
        strand(new T.Vector3(-7, 4.7, poleZ[pz]), new T.Vector3(7, 4.7, poleZ[pz]), 0.9, 26);
        if (pz < poleZ.length - 1) {
          strand(new T.Vector3(-7, 4.7, poleZ[pz]), new T.Vector3(7, 4.7, poleZ[pz + 1]), 1.0, 30);
          [-7, 7].forEach(function (x) { strand(new T.Vector3(x, 4.7, poleZ[pz]), new T.Vector3(x, 4.7, poleZ[pz + 1]), 0.5, 12); });
        }
      }
      // guirlande jusqu'au portique
      [-1, 1].forEach(function (sd) { strand(new T.Vector3(sd * 7, 4.7, poleZ[0]), new T.Vector3(sd * TX, TH - 0.2, TZ), 0.4, 6); });

      // --- arbres autour et derri\u00e8re le lyc\u00e9e
      for (var ti = 0; ti < 26; ti++) {
        var tx = rr(-75, 75), tz = rr(-70, -50);
        tree(tx, tz, rr(1.9, 2.6));
      }
      for (ti = 0; ti < 14; ti++) {
        var sd3 = ti % 2 ? 1 : -1;
        tree(sd3 * rr(13, 30), rr(-36, -2), rr(1.2, 1.7));
      }
      for (ti = 0; ti < 6; ti++) pine((ti % 2 ? 1 : -1) * rr(36, 55), rr(-45, -25), rr(1.4, 1.9));
      for (ti = 0; ti < 50; ti++) { var fa = rr(-1, 1); tree(fa * rr(80, 160), rr(-160, -60), rr(2, 3)); }
    }
    // ---------- construction des maillages fusionn\u00e9s ----------
    var stats = { calls: 0, tris: 0 };
    Object.keys(batches).forEach(function (key) {
      var geo = merge(batches[key], key === 'leaf' || key === 'grad');
      var onBus = key.indexOf('bus_') === 0, mk = onBus ? key.slice(4) : key;
      var mesh = new T.Mesh(geo, M[mk]);
      mesh.matrixAutoUpdate = false;
      var noCast = { asphalt: 1, grass: 1, concrete: 1, curb: 1, winLit: 1, winDark: 1, garage: 1, side: 1, num: 1, plate: 1, sign: 1, lampW: 1, carpet: 1, winLitGrid: 1, winDarkGrid: 1, schoolName: 1, clock: 1, seal: 1, skirtFront: 1, speakerFace: 1 };
      var inside = mk.indexOf('in_') === 0;
      mesh.castShadow = !noCast[mk] && !inside;
      mesh.receiveShadow = !inside;
      if (inside) mesh.renderOrder = 3;
      if (mk === 'cabGlass') mesh.renderOrder = 5;
      (onBus ? BUSG : scene).add(mesh);
    });
    batches = null;

    // ---------- halos lumineux (sprites, pas de vraies lumi\u00e8res : l\u00e9ger pour le mobile) ----------
    var glowTex = canvasTex(128, 128, function (g, w, h) {
      var gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      gr.addColorStop(0, 'rgba(255,240,210,1)'); gr.addColorStop(0.18, 'rgba(255,200,130,0.55)'); gr.addColorStop(0.5, 'rgba(255,160,80,0.12)'); gr.addColorStop(1, 'rgba(255,140,60,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    }, false);
    function glow(p, size, op) {
      var sm = new T.SpriteMaterial({ map: glowTex, color: 0xffffff, transparent: true, opacity: op, depthWrite: false, blending: T.AdditiveBlending, fog: true });
      var sp = new T.Sprite(sm); sp.position.copy(p); sp.scale.set(size, size, 1); scene.add(sp); return sp;
    }
    var EXTRA = []; // objets anim\u00e9s de la c\u00e9r\u00e9monie
    if (!CER) {
      lampPos.forEach(function (p) { glow(p, 3.2, 0.9); });
      porchLights.forEach(function (p) { glow(p, 1.4, 0.8); });
      BUS_LIGHTS.head.forEach(function (l) { glow(new T.Vector3(l[0] + 0.12, l[1], l[2]).applyMatrix4(BUS), 1.1, 0.75); });
      BUS_LIGHTS.top.forEach(function (l, i) { if (WARN[i]) WARN[i].glow = glow(new T.Vector3(l[0] + 0.1, l[1], l[2]).applyMatrix4(BUS), 0.75, 0); });
    } else {
      SPOTS.forEach(function (p) { glow(p, 2.2, 0.85); });
      glow(new T.Vector3(0, 1.9, bz + 3.6), 5.5, 0.45);
      // ampoules des guirlandes : un seul appel de dessin
      var bg = new T.BufferGeometry(); bg.setAttribute('position', new T.Float32BufferAttribute(BULBS, 3));
      scene.add(new T.Points(bg, new T.PointsMaterial({ map: glowTex, size: 0.36, sizeAttenuation: true, transparent: true, depthWrite: false, blending: T.AdditiveBlending, color: 0xffd9a0 })));
      var bg2 = new T.BufferGeometry(); bg2.setAttribute('position', new T.Float32BufferAttribute(BULBS, 3));
      scene.add(new T.Points(bg2, new T.PointsMaterial({ color: 0xfff1d0, size: 0.07, sizeAttenuation: true })));
      var wg = new T.BufferGeometry(); wg.setAttribute('position', new T.Float32BufferAttribute(WIRES, 3));
      scene.add(new T.LineSegments(wg, new T.LineBasicMaterial({ color: 0x1a1612 })));
      // projecteurs sur l'estrade (sans ombres)
      [-3.2, 3.2].forEach(function (x) {
        var sp = new T.SpotLight(0xffd6a6, 2.2, 22, 0.55, 0.6, 1);
        sp.position.set(x, TH - 0.5, TZ + 0.6); sp.target.position.set(x * 0.3, SH, SZ0 - 2.5);
        scene.add(sp); scene.add(sp.target);
      });
      // toques lanc\u00e9es en l'air
      var capG = (function () {
        var a = new T.BoxGeometry(0.34, 0.018, 0.34).toNonIndexed(), b = new T.CylinderGeometry(0.1, 0.11, 0.08, 10).toNonIndexed();
        b.translate(0, -0.045, 0);
        var g = new T.BufferGeometry();
        ['position', 'normal'].forEach(function (k) { var arr = new Float32Array(a.attributes[k].array.length + b.attributes[k].array.length); arr.set(a.attributes[k].array); arr.set(b.attributes[k].array, a.attributes[k].array.length); g.setAttribute(k, new T.BufferAttribute(arr, 3)); });
        return g;
      })();
      var NC = 22;
      var caps = new T.InstancedMesh(capG, new T.MeshStandardMaterial({ color: 0x141414, roughness: 0.5 }), NC);
      caps.instanceMatrix.setUsage(T.DynamicDrawUsage); caps.frustumCulled = false;
      scene.add(caps);
      var capState = [];
      for (var cI = 0; cI < NC; cI++) {
        var FR = SEATS.filter(function (q) { return q[1] < -11; }); var s0 = FR[(cI * 5) % Math.max(1, FR.length)] || [0, -14];
        capState.push({ x: s0[0], z: s0[1], vx: rr(-0.8, 0.8), vz: rr(-0.6, 0.6), vy: rr(6.5, 9), delay: rr(0, 0.7), sx: rr(-6, 6), sy: rr(-4, 4) });
      }
      var hidden = new T.Matrix4().makeScale(0, 0, 0), cm = new T.Matrix4(), cq = new T.Quaternion(), ce = new T.Euler(), cp = new T.Vector3(), cs = new T.Vector3(1, 1, 1);
      EXTRA.push(function (t) {
        // une vol\u00e9e de toques toutes les 9 s, la premi\u00e8re \u00e0 la fin de l'arriv\u00e9e
        var tt = t - 4.6; var k = tt < 0 ? -1 : tt % 9;
        for (var i = 0; i < NC; i++) {
          var c = capState[i], u = k - c.delay;
          if (k < 0 || u < 0 || u > 2.2) { caps.setMatrixAt(i, hidden); continue; }
          var y = 1.4 + c.vy * u - 4.9 * u * u;
          if (y < 0.1) { caps.setMatrixAt(i, hidden); continue; }
          cp.set(c.x + c.vx * u, y, c.z + c.vz * u); ce.set(c.sx * u, c.sy * u, c.sx * 0.5 * u); cq.setFromEuler(ce);
          caps.setMatrixAt(i, cm.compose(cp, cq, cs));
        }
        caps.instanceMatrix.needsUpdate = true;
      });
    }
    // halo du soleil couchant \u00e0 l'horizon
    var sunGlow = glow(SUN.clone().multiplyScalar(300).add(new T.Vector3(0, 6, 0)), 260, 0.55);
    sunGlow.material.fog = false;

    // ---------- cam\u00e9ra ----------
    var camera = new T.PerspectiveCamera(70, W / H, 0.1, 900);
    var camBase = CER ? new T.Vector3(0, 1.8, -2.2) : new T.Vector3(0.8, 1.4, 3.0);
    var look = new T.Vector3();
    var yaw = 0, targetYaw = 0, pitch = 0, targetPitch = 0, dragging = false, lx = 0, ly = 0;
    function onDown(e) { dragging = true; lx = e.clientX; ly = e.clientY; }
    function onUp() { dragging = false; }
    function onMove(e) {
      if (!dragging || board) return;
      targetYaw = Math.max(-0.45, Math.min(0.45, targetYaw - (e.clientX - lx) * 0.0035));
      targetPitch = Math.max(-0.08, Math.min(0.18, targetPitch + (e.clientY - ly) * 0.002));
      lx = e.clientX; ly = e.clientY;
    }
    canvas.addEventListener('pointerdown', onDown);
    window.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointermove', onMove);

    // ombres calcul\u00e9es une seule fois
    renderer.shadowMap.needsUpdate = true;

    // mont\u00e9e dans le bus : on contourne l'avant du bus jusqu'\u00e0 la porte
    var board = null;
    function smooth(a, b, x) { var u = Math.max(0, Math.min(1, (x - a) / (b - a))); return u * u * (3 - 2 * u); }
    function ease(x) { return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }
    function bez(a, b, c, d, t) { var u = 1 - t; return a.clone().multiplyScalar(u * u * u).add(b.clone().multiplyScalar(3 * u * u * t)).add(c.clone().multiplyScalar(3 * u * t * t)).add(d.clone().multiplyScalar(t * t * t)); }

    // ---------- boucle + qualit\u00e9 adaptative ----------
    var raf = 0, last = 0, frames = 0, acc = 0, probeDone = false, t0 = performance.now(), pendingSize = null, pendingDpr = 0;
    var info = { fps: 0, dpr: dpr, calls: 0, tris: 0, settled: false };
    window.__gpReveStats = info;
    var ARR = 5.0; // dur\u00e9e de l'arriv\u00e9e dans l'all\u00e9e
    function frameFn(now) {
      var dt = last ? now - last : 16.7; last = now;
      var t = (now - t0) / 1000;
      if (opts.time != null) t = opts.time;
      yaw += (targetYaw - yaw) * 0.06; pitch += (targetPitch - pitch) * 0.06;
      if (CER) {
        var a = ease(Math.min(1, t / ARR));
        var drift = Math.min(1, t / ARR);
        camera.position.set(camBase.x + Math.sin(t * 0.16) * 0.15 * drift, camBase.y + 0.5 * (1 - a) + Math.sin(t * 0.23) * 0.02, camBase.z + 11 * (1 - a));
        var cy = Math.sin(t * 0.09) * 0.012 * drift + yaw, cpch = 0.075 + 0.05 * (1 - a) + pitch;
        look.set(camera.position.x + Math.sin(cy) * 100, camera.position.y + Math.tan(cpch) * 100, camera.position.z - Math.cos(cy) * 100);
        camera.lookAt(look);
      } else {
        camera.position.set(camBase.x + Math.sin(t * 0.16) * 0.2, camBase.y + Math.sin(t * 0.23) * 0.03, camBase.z - Math.sin(t * 0.11) * 0.4);
        var baseYaw = -0.235 + Math.sin(t * 0.09) * 0.015 + yaw;
        var basePitch = 0.2 + pitch;
        look.set(camera.position.x + Math.sin(baseYaw) * -100 * -1, camera.position.y + Math.tan(basePitch) * 100, camera.position.z - Math.cos(baseYaw) * 100);
        if (board) {
          if (!board.p0) { board.p0 = camera.position.clone(); board.l0 = look.clone(); board.t0 = t; }
          var bt = opts.boardT != null ? opts.boardT : Math.min(1, (t - board.t0) / board.dur);
          // 1) on marche jusqu'au trottoir, face \u00e0 la porte (0 -> 0.62)
          var wa = Math.min(1, bt / 0.6), we = ease(wa);
          camera.position.copy(bez(board.p0, board.p1, board.p2, board.p3, we));
          var walkAmp = Math.sin(Math.PI * wa) * (bt < 0.6 ? 1 : 0);
          camera.position.y += Math.abs(Math.sin(wa * 9.5)) * 0.045 * walkAmp;
          // on tourne la t\u00eate vers la porte (interpolation de direction, pas de point)
          var dA = board.l0.clone().sub(board.p0).normalize(), dB = board.lt.clone().sub(camera.position).normalize();
          var dir = dA.lerp(dB, smooth(0.3, 0.58, bt)).normalize();
          // 2) la porte s'ouvre (0.48 -> 0.64)
          var op = smooth(0.48, 0.64, bt);
          for (var di = 0; di < DOOR_LEAVES.length; di++) { var DL = DOOR_LEAVES[di]; DL.pivot.rotation.y = -DL.dir * op * 1.25; DL.pivot.scale.x = 1 - 0.68 * op; }
          // 3) on monte les marches et on entre dans l'all\u00e9e (0.62 -> 1)
          var cl = smooth(0.62, 1.0, bt);
          if (cl > 0) {
            camera.position.copy(bez(board.p3, board.q1, board.q2, board.p4, ease(cl)));
            camera.position.y += Math.abs(Math.sin(cl * 9.4)) * 0.035 * (1 - cl);
            var dR = board.lr.clone().sub(camera.position).normalize();
            dir.lerp(dR, smooth(0.8, 0.97, bt)).normalize();
          }
          look.copy(camera.position).add(dir.multiplyScalar(10));
          // une fois pass\u00e9 la porte, l'int\u00e9rieur n'est plus limit\u00e9 au cadre de la porte
          // pr\u00e8s de la porte, plan de coupe tr\u00e8s proche pour ne pas couper le cadre en le traversant
          var nearW = cl > 0.25 && cl < 0.8 ? 0.01 : 0.1;
          // plan proche r\u00e9duit => plan lointain r\u00e9duit aussi, sinon la pr\u00e9cision de profondeur des mobiles s'effondre (scintillement)
          if (camera.near !== nearW) { camera.near = nearW; camera.far = nearW < 0.05 ? 120 : 900; camera.updateProjectionMatrix(); }
          var inside = camera.position.x > DOOR.x - 0.006;
          if (inside !== board.inside) {
            board.inside = inside;
            Object.keys(M).forEach(function (k) { if (k.indexOf('in_') === 0) M[k].stencilFunc = inside ? T.AlwaysStencilFunc : T.EqualStencilFunc; });
          }
          if (bt >= 1 && !board.done) { board.done = true; if (board.cb) setTimeout(board.cb, 0); }
        }
        camera.lookAt(look);
        // le bus vit : moteur au ralenti, feux qui clignotent, bras STOP qui sort quand la porte s'ouvre
        var bph = board && board.t0 != null ? (opts.boardT != null ? opts.boardT : Math.min(1, (t - board.t0) / board.dur)) : 0;
        BUSG.position.y = Math.sin(t * 38) * 0.0035 + Math.sin(t * 23.7) * 0.002;
        BUSG.position.x = Math.sin(t * 29.3) * 0.0012;
        var redMode = bph > 0.42, ph = Math.sin(t * Math.PI * 2 * (redMode ? 1.6 : 1.2)) > 0;
        for (var wi = 0; wi < WARN.length; wi++) {
          var w = WARN[wi], lit = (w.red === redMode) && (w.left === ph);
          M[w.key].emissiveIntensity = lit ? w.base * 1.7 : 0.12;
          if (w.glow) w.glow.material.opacity = lit ? 0.85 : 0;
        }
        if (STOP_ARM) STOP_ARM.rotation.y = -Math.PI / 2 * smooth(0.44, 0.6, bph);
      }
      if (opts.cam) { camera.position.fromArray(opts.cam.p); camera.lookAt(new T.Vector3().fromArray(opts.cam.t)); }
      for (var ei = 0; ei < EXTRA.length; ei++) EXTRA[ei](t);
      skyMat.uniforms.uRot.value = t * 0.0015;
      // changements de taille appliqu\u00e9s juste avant le rendu : jamais d'image vide affich\u00e9e (pas de clignotement)
      if (pendingDpr) { dpr = pendingDpr; pendingDpr = 0; renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); info.dpr = dpr; }
      if (pendingSize) { W = pendingSize[0]; H = pendingSize[1]; pendingSize = null; renderer.setSize(W, H, false); camera.aspect = W / H; camera.updateProjectionMatrix(); }
      renderer.render(scene, camera);
      info.calls = renderer.info.render.calls; info.tris = renderer.info.render.triangles;
      // sonde de fluidit\u00e9 : on baisse la r\u00e9solution si besoin
      // une seule mesure, tout au d\u00e9but (la page attend info.settled avant de montrer la 3D) :
      // changer la taille du canvas plus tard fait clignoter l'image sur iPhone
      frames++; if (frames > 8) acc += dt;
      if (!probeDone && frames === 32) {
        var avg = acc / 24; info.fps = Math.round(1000 / avg);
        if (avg > 19 && dpr > 0.75) pendingDpr = Math.max(0.75, Math.round(dpr * Math.sqrt(16.7 / avg) * 4) / 4);
        probeDone = true;
      } else if (probeDone && !info.settled && !pendingDpr) info.settled = true;
      if (probeDone && frames % 120 === 0) { info.fps = Math.round(1000 / (acc / (frames - 8))); }
      raf = requestAnimationFrame(frameFn);
    }
    raf = requestAnimationFrame(frameFn);

    return {
      // mont\u00e9e dans le bus (accueil) : cb appel\u00e9 \u00e0 l'arriv\u00e9e devant la porte
      board: function (cb, dur) {
        if (CER || board) return;
        targetYaw = 0; targetPitch = 0;
        board = { cb: cb, dur: dur || 5.4, p1: new T.Vector3(-2.5, 1.6, -4.6), p2: new T.Vector3(-6.6, 1.62, -7.9), p3: new T.Vector3(-7.2, 1.64, -11.05),
          q1: new T.Vector3(DOOR.x - 1.0, 1.85, DOOR.z - 0.05), q2: new T.Vector3(DOOR.x + 0.2, 2.35, DOOR.z - 0.1),
          p4: new T.Vector3(DOOR.x + 1.22, 2.6, DOOR.z - 0.8), lt: new T.Vector3(DOOR.x + 2, 1.95, DOOR.z - 0.05),
          lr: new T.Vector3(DOOR.x + 1.22, 2.2, DOOR.z - 9) };
      },
      resize: function (w, h) {
        if (!w || !h) return;
        // la barre d'adresse mobile change la hauteur sans arr\u00eat : on ignore les petits \u00e9carts
        if (w === W && Math.abs(h - H) < 140) return;
        pendingSize = [w, h];
      },
      stop: function () {
        cancelAnimationFrame(raf);
        canvas.removeEventListener('pointerdown', onDown);
        window.removeEventListener('pointerup', onUp);
        canvas.removeEventListener('pointermove', onMove);
        renderer.dispose();
        if (renderer.forceContextLoss) renderer.forceContextLoss();
      },
      stats: info
    };
  }

  window.GPReve = { start: start };
})();
