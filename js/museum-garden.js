/* 天鳥界キャラクター図鑑 — 天空ミュージアム（木・草・岩・石の部品）
 * 形も模様もここで計算して作る。色は、置くときに1つずつ変えられる。
 */
const MuseumGarden = (() => {
  'use strict';
  const dice = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const TAU = Math.PI * 2;

  // T = three.js、own = 片づける物の登録、paint = 絵を描く、tex = 絵を模様にする
  function grow(T, { own, paint, tex, clock }) {
    const C = (x) => new T.Color(x), V = (x, y, z) => new T.Vector3(x, y, z);

    // いくつかの形を1つにまとめる。list = [形, 色か、場所から色を決める関数, 置きかた]
    function fuse(list) {
      const out = { position: [], normal: [], uv: [], color: [] }, v = V(0, 0, 0), n = V(0, 0, 0), m3 = new T.Matrix3();
      for (const [geo, color = '#fff', matrix] of list) {
        const g = geo.index ? geo.toNonIndexed() : geo, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, flat = typeof color === 'function' ? null : C(color);
        if (matrix) m3.getNormalMatrix(matrix);
        for (let i = 0; i < P.count; i++) {
          v.fromBufferAttribute(P, i); n.fromBufferAttribute(N, i); const c = flat || color(v, n);
          if (matrix) { v.applyMatrix4(matrix); n.applyMatrix3(m3).normalize(); }
          out.position.push(v.x, v.y, v.z); out.normal.push(n.x, n.y, n.z); out.uv.push(U ? U.getX(i) : 0, U ? U.getY(i) : 0); out.color.push(c.r, c.g, c.b);
        }
        if (g !== geo) g.dispose(); geo.dispose();
      }
      const g = new T.BufferGeometry(); for (const [k, size] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]]) g.setAttribute(k, new T.Float32BufferAttribute(out[k], size));
      return own(g);
    }

    // ---- 模様 ----
    const wrapped = (w, draw) => paint(w, w, (g) => draw(g, (x, y, r, f) => { for (const dx of [-w, 0, w]) for (const dy of [-w, 0, w]) if (x + dx + r > 0 && x + dx - r < w && y + dy + r > 0 && y + dy - r < w) f(x + dx, y + dy); }));
    const tile = (c) => own(tex(c, { wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping }));
    const lawnArt = wrapped(512, (g, at) => { // 芝生
      const roll = dice(31); g.fillStyle = '#8fcf74'; g.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 90; i++) { const r = 26 + roll() * 70, c = ['#7cc067', '#a4dc82', '#86c96c', '#b4e08a'][i % 4]; at(roll() * 512, roll() * 512, r, (x, y) => { const s = g.createRadialGradient(x, y, 0, x, y, r); s.addColorStop(0, c + '80'); s.addColorStop(1, c + '00'); g.fillStyle = s; g.fillRect(x - r, y - r, r * 2, r * 2); }); }
      g.lineCap = 'round'; for (let i = 0; i < 5200; i++) { const a = -1.57 + (roll() - 0.5) * 1.5, l = 5 + roll() * 11, c = ['#5fa851', '#74ba5e', '#a9e085', '#c4ec9b', '#8ccc70'][i % 5]; at(roll() * 512, roll() * 512, 18, (x, y) => { g.strokeStyle = c + 'b0'; g.lineWidth = 1 + roll() * 1.1; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }); }
    });
    const rockArt = wrapped(512, (g, at) => { // 岩肌（明るさだけ。色は形のほうにつける）
      const roll = dice(8); g.fillStyle = '#d2d2d2'; g.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 240; i++) { const r = 14 + roll() * 60, c = roll() < 0.5 ? '#ffffff' : '#8d8d8d'; at(roll() * 512, roll() * 512, r, (x, y) => { const s = g.createRadialGradient(x, y, 0, x, y, r); s.addColorStop(0, c + '40'); s.addColorStop(1, c + '00'); g.fillStyle = s; g.fillRect(x - r, y - r, r * 2, r * 2); }); }
      for (let i = 0; i < 46; i++) { let a = roll() * TAU; const pts = [[0, 0]]; for (let k = 0; k < 7; k++) { a += (roll() - 0.5) * 1.3; const q = pts.at(-1); pts.push([q[0] + Math.cos(a) * 17, q[1] + Math.sin(a) * 10]); } at(roll() * 512, roll() * 512, 120, (x, y) => { for (const [d, c] of [[0, '#6a6a6a70'], [1.6, '#ffffff66']]) { g.strokeStyle = c; g.lineWidth = 1.5; g.beginPath(); pts.forEach(([px, py], j) => g[j ? 'lineTo' : 'moveTo'](x + px, y + py + d)); g.stroke(); } }); }
    });
    const paveArt = wrapped(1024, (g, at) => { // 広場の石だたみ
      const roll = dice(19), n = 8, s = 128; g.fillStyle = '#c9bcdc'; g.fillRect(0, 0, 1024, 1024);
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const dx = (x + (y % 2) * 0.5) * s, c = ['#f4eef8', '#eee6f5', '#f8f3fa', '#e9e0f2', '#f3ebf3'][Math.floor(roll() * 5)]; at(dx + s / 2, y * s + s / 2, s / 2, (cx, cy) => { g.fillStyle = c; g.beginPath(); g.roundRect(cx - s / 2 + 2.5, cy - s / 2 + 2.5, s - 5, s - 5, 9); g.fill(); g.strokeStyle = '#ffffffb0'; g.lineWidth = 2; g.beginPath(); g.moveTo(cx - s / 2 + 10, cy - s / 2 + 5); g.lineTo(cx + s / 2 - 10, cy - s / 2 + 5); g.stroke(); }); }
      veins(g, 1024, roll, 46, '#b9a9d2');
      for (let i = 0; i < 2600; i++) { g.fillStyle = roll() < 0.5 ? '#ffffff4d' : '#a897c433'; g.fillRect(roll() * 1024, roll() * 1024, 1.5 + roll() * 2, 1.5 + roll() * 2); }
    });
    function veins(g, w, roll, n, c) { for (let i = 0; i < n; i++) { let x = roll() * w, y = roll() * w, a = roll() * TAU; g.strokeStyle = c + '55'; g.lineWidth = 0.7 + roll() * 1.4; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 12; k++) { a += (roll() - 0.5) * 0.9; x += Math.cos(a) * 16; y += Math.sin(a) * 16; g.lineTo(x, y); } g.stroke(); } }
    // 葉の集まり。すきまの色も近い色にして、ふちが黒くならないようにする
    const sprig = (kind) => paint(256, 256, (g) => {
      const roll = dice({ leaf: 3, petal: 14, needle: 27, vine: 41 }[kind]); g.fillStyle = 'rgba(200,200,200,.02)'; g.fillRect(0, 0, 256, 256);
      const n = { leaf: 54, petal: 44, needle: 90, vine: 46 }[kind];
      for (let i = 0; i < n; i++) {
        const t = i / n, a = roll() * TAU, d = Math.sqrt(roll()) * (kind === 'needle' ? 78 : 92), x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d, v = Math.round(150 + t * 90 + roll() * 15);
        g.save(); g.translate(kind === 'vine' ? 128 + Math.sin(t * 9) * 22 + (roll() - 0.5) * 54 * (1.15 - t) : x, kind === 'vine' ? 14 + t * 224 : y); g.rotate(kind === 'vine' ? 1.57 + (roll() - 0.5) * 2.2 : a + (roll() - 0.5) * 1.6);
        if (kind === 'petal') { for (let k = 0; k < 5; k++) { g.rotate(TAU / 5); g.fillStyle = `rgb(${v + 14},${v + 8},${v + 10})`; g.beginPath(); g.ellipse(10, 0, 11, 7.5, 0, 0, TAU); g.fill(); } g.fillStyle = `rgb(${v},${v - 20},${v - 40})`; g.beginPath(); g.arc(0, 0, 4, 0, TAU); g.fill(); } else if (kind === 'needle') { g.fillStyle = `rgb(${v},${v},${v})`; g.beginPath(); g.ellipse(14, 0, 30, 4.6, 0, 0, TAU); g.fill(); } else {
          const l = kind === 'vine' ? 17 : 23; g.fillStyle = `rgb(${v},${v},${v})`; g.beginPath(); g.moveTo(-l * 0.7, 0); g.quadraticCurveTo(0, -l * 0.62, l, 0); g.quadraticCurveTo(0, l * 0.62, -l * 0.7, 0); g.fill(); g.strokeStyle = `rgba(${v - 45},${v - 45},${v - 45},.6)`; g.lineWidth = 1.4; g.beginPath(); g.moveTo(-l * 0.7, 0); g.lineTo(l * 0.8, 0); g.stroke();
        }
        g.restore();
      }
    });

    // ---- 材質 ----
    const worldUV = (scale, how) => (s) => { s.vertexShader = s.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>\n vec4 wp = vec4(position, 1.);\n #ifdef USE_INSTANCING\n wp = instanceMatrix * wp;\n #endif\n wp = modelMatrix * wp; vMapUv = ${how} * ${scale.toFixed(3)};`); };
    const lawn = own(new T.MeshLambertMaterial({ map: tile(lawnArt), vertexColors: true })); lawn.onBeforeCompile = worldUV(0.16, 'wp.xz');
    const rock = own(new T.MeshLambertMaterial({ map: tile(rockArt), vertexColors: true, flatShading: true })); rock.onBeforeCompile = worldUV(0.13, 'vec2(wp.x + wp.z * .7, wp.y)');
    const pave = own(new T.MeshLambertMaterial({ map: tile(paveArt), color: '#d8cfe2' })); pave.onBeforeCompile = worldUV(0.12, 'wp.xz');
    const plain = own(new T.MeshLambertMaterial({ vertexColors: true })), white = own(new T.MeshLambertMaterial({ color: '#fff' }));
    // 葉は、裏から見ても暗くならず、風で少しゆれる
    const leafy = (kind, sway) => {
      const m = own(new T.MeshLambertMaterial({ map: kind ? own(tex(sprig(kind))) : null, vertexColors: true, color: new T.Color().setScalar({ leaf: 1.22, petal: 1.55, needle: 1.35 }[kind] || 1), side: T.DoubleSide, alphaTest: kind ? 0.42 : 0 }));
      m.onBeforeCompile = (s) => {
        s.uniforms.uTime = clock; s.vertexShader = 'uniform float uTime;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n #ifdef USE_INSTANCING\n float ph = uTime * 1.25 + (instanceMatrix[3].x + instanceMatrix[3].z) * .32; float up = max(position.y, 0.); transformed.x += (sin(ph + position.z * .9) + .4 * sin(ph * 2.7 + position.x * 3.)) * ${sway.toFixed(3)} * up; transformed.z += cos(ph * .8 + position.x) * ${(sway * 0.6).toFixed(3)} * up;\n #endif`);
        s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
      };
      return m;
    };
    const leaf = leafy('leaf', 0.016), petal = leafy('petal', 0.016), needle = leafy('needle', 0.008), vine = leafy('vine', 0), grass = leafy('', 0.16);

    // ---- 木 ----
    // blobs = 葉のかたまり [x, y, z, 半径, 枚数]。外がわほど、上ほど明るい
    function canopy(blobs, size, seed, flat = 0.8) {
      const roll = dice(seed), out = { position: [], normal: [], uv: [], color: [] }, mid = V(0, 0, 0), low = Math.min(...blobs.map((b) => b[1] - b[3])), high = Math.max(...blobs.map((b) => b[1] + b[3]));
      blobs.forEach((b) => mid.add(V(b[0], b[1], b[2]))); mid.divideScalar(blobs.length);
      for (const [bx, by, bz, r, count] of blobs) for (let i = 0; i < count; i++) {
        const y = 1 - 2 * (i + 0.5) / count, a = i * 2.39996 + roll() * 0.5, q = Math.sqrt(1 - y * y), d = V(Math.cos(a) * q, y * flat, Math.sin(a) * q), at = V(bx, by, bz).addScaledVector(d, r * (0.68 + roll() * 0.3));
        const face = d.clone().add(V(roll() - 0.5, roll() - 0.3, roll() - 0.5).multiplyScalar(1.3)).normalize(), side = V(0, 1, 0).cross(face).normalize().applyAxisAngle(face, roll() * TAU), up = face.clone().cross(side), s = size * (0.8 + roll() * 0.5);
        const n = at.clone().sub(mid).normalize().multiplyScalar(0.7).add(d).add(V(0, 0.35, 0)).normalize(), t = (at.y - low) / (high - low), k = 0.6 + t * 0.36 + roll() * 0.1, c = [k * 0.98, k, k * (0.92 + (1 - t) * 0.14)];
        for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { const p = at.clone().addScaledVector(side, (u - 0.5) * s).addScaledVector(up, (v - 0.5) * s); out.position.push(p.x, p.y, p.z); out.normal.push(n.x, n.y, n.z); out.uv.push(u, v); out.color.push(...c); }
      }
      const g = new T.BufferGeometry(); for (const [k, z] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]]) g.setAttribute(k, new T.Float32BufferAttribute(out[k], z));
      return own(g);
    }
    const bark = (a, b) => (v) => C(a).lerp(C(b), 0.5 + 0.5 * Math.sin(v.y * 7 + Math.sin(v.x * 21 + v.z * 17) * 2));
    // 幹と枝。先へ行くほど細くする
    function limb(pts, r0, r1, seg = 6) {
      const curve = new T.CatmullRomCurve3(pts.map((p) => V(...p))), g = new T.TubeGeometry(curve, seg, 1, 7), P = g.attributes.position, c = V(0, 0, 0);
      for (let i = 0; i <= seg; i++) { curve.getPointAt(i / seg, c); const r = r0 + (r1 - r0) * (i / seg) ** 0.8 + (i === 0 ? r0 * 0.35 : 0); for (let j = 0; j <= 7; j++) { const k = i * 8 + j; P.setXYZ(k, c.x + (P.getX(k) - c.x) * r, c.y + (P.getY(k) - c.y) * r, c.z + (P.getZ(k) - c.z) * r); } }
      g.computeVertexNormals(); return g;
    }
    const oakBark = bark('#8a6a5e', '#b0917f'), cherryBark = bark('#7a5a5e', '#a08088');
    const trees = {
      oak: { mat: leaf, trunk: fuse([[limb([[0, -0.1, 0], [0.06, 0.7, 0.04], [-0.04, 1.4, 0], [0.05, 2.3, 0.03]], 0.17, 0.05), oakBark], [limb([[0.02, 1.05, 0], [0.4, 1.5, 0.12], [0.75, 1.95, 0.2]], 0.075, 0.025, 4), oakBark], [limb([[-0.02, 1.2, 0], [-0.38, 1.65, -0.15], [-0.72, 2.0, -0.18]], 0.07, 0.025, 4), oakBark], [limb([[0, 1.35, 0], [0.1, 1.8, -0.4], [0.12, 2.2, -0.65]], 0.06, 0.02, 4), oakBark]]),
        crown: canopy([[0, 2.75, 0, 0.85, 40], [0.74, 2.2, 0.2, 0.62, 26], [-0.74, 2.25, -0.16, 0.64, 26], [0.12, 2.3, -0.7, 0.6, 24], [-0.1, 2.25, 0.68, 0.6, 24], [0.3, 3.2, -0.1, 0.5, 16]], 0.86, 101) },
      cherry: { mat: petal, trunk: fuse([[limb([[0, -0.1, 0], [-0.1, 0.5, 0.05], [0.08, 1.0, 0]], 0.18, 0.11, 5), cherryBark], [limb([[0.06, 0.92, 0], [0.45, 1.45, 0.15], [1.05, 1.85, 0.25]], 0.1, 0.03, 5), cherryBark], [limb([[0.04, 0.9, 0], [-0.4, 1.4, -0.1], [-0.95, 1.95, -0.3]], 0.1, 0.03, 5), cherryBark], [limb([[0.05, 0.95, 0], [0.05, 1.6, -0.35], [0.1, 2.15, -0.75]], 0.08, 0.025, 5), cherryBark], [limb([[0.05, 0.95, 0], [-0.05, 1.6, 0.35], [-0.1, 2.05, 0.8]], 0.08, 0.025, 5), cherryBark]]),
        crown: canopy([[1.05, 1.95, 0.25, 0.68, 28], [-0.95, 2.05, -0.3, 0.7, 28], [0.1, 2.25, -0.8, 0.66, 26], [-0.1, 2.15, 0.85, 0.66, 26], [0.05, 2.62, 0, 0.8, 34], [0.6, 2.4, -0.45, 0.5, 14], [-0.55, 2.4, 0.4, 0.5, 14]], 0.8, 202, 0.62) },
      cypress: { mat: needle, trunk: fuse([[limb([[0, -0.1, 0], [0, 0.5, 0], [0.02, 1.2, 0]], 0.1, 0.06, 3), oakBark]]),
        crown: canopy(Array.from({ length: 9 }, (_, i) => { const t = i / 8; return [Math.sin(i * 2) * 0.04, 0.55 + t * 3.1, Math.cos(i * 3) * 0.04, 0.5 * Math.sin((0.2 + t * 0.78) * Math.PI) ** 0.7 + 0.1, 15 - i]; }), 0.62, 303, 1) },
      bush: { mat: leaf, crown: canopy([[0, 0.3, 0, 0.5, 26], [0.42, 0.22, 0.12, 0.36, 15], [-0.4, 0.24, -0.1, 0.38, 15]], 0.52, 404, 0.75) },
      bloom: { mat: petal, crown: canopy([[0, 0.28, 0, 0.44, 22], [0.34, 0.2, 0.1, 0.32, 13], [-0.33, 0.22, 0.05, 0.32, 13]], 0.44, 505, 0.75) },
    };

    // ---- 草と花 ----
    const tuft = (() => { // 草ひとかぶ。下は濃く、先は明るい
      const roll = dice(66), P = [], N = [], K = [], n = 9;
      for (let i = 0; i < n; i++) { const a = roll() * TAU, d = roll() * 0.13, x = Math.cos(a) * d, z = Math.sin(a) * d, h = 0.16 + roll() * 0.2, w = 0.016 + roll() * 0.012, b = roll() * TAU, lean = 0.05 + roll() * 0.12, cx = Math.cos(b), cz = Math.sin(b), rows = [[0, 1, 0.55], [0.55, 0.75, 0.82], [1, 0, 1.12]].map(([t, q, k]) => [[x + cx * lean * t * t - cz * w * q, h * t, z + cz * lean * t * t + cx * w * q, k], [x + cx * lean * t * t + cz * w * q, h * t, z + cz * lean * t * t - cx * w * q, k]]);
        for (const [A, B, D] of [[rows[0][0], rows[0][1], rows[1][0]], [rows[0][1], rows[1][1], rows[1][0]], [rows[1][0], rows[1][1], rows[2][0]]]) for (const q of [A, B, D]) { P.push(q[0], q[1], q[2]); N.push(0, 1, 0); K.push(q[3] * 0.96, q[3], q[3] * 0.86); } }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('color', new T.Float32BufferAttribute(K, 3)); return own(g);
    })();
    const flower = (() => { // 5枚の花びら
      const P = [], N = [], K = [], add = (pts, c) => { for (const q of pts) { P.push(...q); N.push(0, 1, 0); K.push(...c); } };
      for (let k = 0; k < 5; k++) { const a = k * TAU / 5, at = (r, d, y) => [Math.cos(a + d) * r, 0.3 + y, Math.sin(a + d) * r]; const o = [0, 0.3, 0], l = at(0.07, -0.45, 0.025), m = at(0.105, 0, 0.012), r = at(0.07, 0.45, 0.025); add([o, l, m], [1, 1, 1]); add([o, m, r], [0.93, 0.93, 0.95]); }
      for (let k = 0; k < 6; k++) { const a = k * TAU / 6, b = a + TAU / 6; add([[0, 0.325, 0], [Math.cos(a) * 0.026, 0.312, Math.sin(a) * 0.026], [Math.cos(b) * 0.026, 0.312, Math.sin(b) * 0.026]], [1, 0.82, 0.3]); }
      add([[-0.007, 0, 0], [0.007, 0, 0], [0, 0.3, 0]], [0.35, 0.6, 0.3]); add([[0, 0, -0.007], [0, 0, 0.007], [0, 0.3, 0]], [0.35, 0.6, 0.3]);
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('color', new T.Float32BufferAttribute(K, 3)); return own(g);
    })();
    const pebble = (() => { const g = new T.IcosahedronGeometry(1, 1), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = 1 + Math.sin(x * 5 + y * 3) * 0.12 + Math.sin(z * 6) * 0.1; P.setXYZ(i, x * k, y * k * 0.62, z * k); } g.computeVertexNormals(); return fuse([[g, (v) => C('#a79bb8').lerp(C('#e6deee'), 0.5 + v.y * 0.6)]]); })();

    // ---- 島 ----
    const edge = (a) => 1 + 0.022 * Math.sin(a * 3 + 1) + 0.016 * Math.sin(a * 5 + 2) + 0.01 * Math.sin(a * 11); // ふちの出入り
    function rings(rows, seg, color) { // rows = [半径(a), 高さ(a)]。輪をつないだ形
      const P = [], K = [], I = [];
      rows.forEach((row, i) => { for (let j = 0; j <= seg; j++) { const a = (j % seg) / seg * TAU, r = row[0](a), y = row[1](a), c = color(i / (rows.length - 1), a, y, i); P.push(Math.cos(a) * r, y, Math.sin(a) * r); K.push(c.r, c.g, c.b); } });
      for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j < seg; j++) { const a = i * (seg + 1) + j, b = a + seg + 1; I.push(a, a + 1, b, a + 1, b + 1, b); }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('color', new T.Float32BufferAttribute(K, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); g.setIndex(I); g.computeVertexNormals(); return own(g);
    }
    const turf = rings([[0, 0], [0.4, 0], [0.7, 0], [0.9, 0], [0.965, -0.015], [0.995, -0.1], [1.006, -0.28], [0.985, -0.5], [0.94, -0.56]].map(([r, y], i) => [(a) => r * (i > 2 ? edge(a) : 1) * (i > 5 ? 1 + 0.012 * Math.sin(a * 23) : 1), (a) => y - (i > 5 ? Math.abs(Math.sin(a * 17 + Math.sin(a * 5))) * 0.26 : 0)]), 120, (t, a, y, i) => (i < 4 ? C('#ffffff') : C('#f2ffe6').lerp(C('#8fae86'), (i - 4) / 4)));
    const SHAPE = [[0.965, -0.02], [0.95, -0.08], [0.88, -0.13], [0.9, -0.19], [0.78, -0.27], [0.74, -0.35], [0.76, -0.4], [0.6, -0.5], [0.5, -0.6], [0.42, -0.72], [0.26, -0.84], [0.14, -0.94], [0.01, -1.04]];
    const bluff = [3, 11].map((seed) => rings(SHAPE.map(([r, y], i) => [(a) => { const k = i / 12; return r * (edge(a) * (1 - k) + k) * (1 + (0.07 + k * 0.16) * Math.sin(a * 5 + seed + i * 0.7) + (0.04 + k * 0.07) * Math.sin(a * 9 - i * 1.3 + seed) + 0.035 * Math.sin(a * 19 + i * 2.1)); }, (a) => y - (i > 5 ? 0.06 : 0.012) * Math.sin(a * 4 + seed * 2 + i)]), 64, (t, a, y, i) => { const c = C('#c9b49c').lerp(C('#75628f'), Math.min(1, t * 1.15)); return c.multiplyScalar([1, 0.86, 1.06, 0.92][i % 4] * (0.95 + 0.07 * Math.sin(a * 7 + i))); }));
    // ふちから垂れるつる。R = 島の半径
    const ivy = (R) => { const roll = dice(Math.round(R * 91)), P = [], N = [], U = [], K = [], n = Math.round(R * 4.6); for (let i = 0; i < n; i++) { const a = (i + roll() * 0.8) / n * TAU, r = R * 1.004 * edge(a), l = 0.7 + roll() ** 2 * 2.6, w = 1.0 + roll() * 0.7, x = Math.cos(a), z = Math.sin(a), k = 0.75 + roll() * 0.3; for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { const q = r - (1 - v) * 0.12 + 0.03, s = (u - 0.5) * w; P.push(x * q - z * s, -0.2 - (1 - v) * l, z * q + x * s); N.push(x * 0.8, 0.5, z * 0.8); U.push(u, v); K.push(k * 0.5, k * 0.9, k * 0.42); } } const g = new T.BufferGeometry(); for (const [kk, d, s] of [['position', P, 3], ['normal', N, 3], ['uv', U, 2], ['color', K, 3]]) g.setAttribute(kk, new T.Float32BufferAttribute(d, s)); return own(g); };

    // ---- 石づくり ----
    const lathe = (pts, seg = 32) => new T.LatheGeometry(pts.map(([x, y]) => new T.Vector2(x, y)), seg);
    const shaft = (() => { const g = new T.CylinderGeometry(0.215, 0.265, 4.5, 60, 1, true), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const a = Math.atan2(P.getZ(i), P.getX(i)), k = 1 - 0.085 * Math.abs(Math.cos(a * 7.5)) ** 3; P.setXYZ(i, P.getX(i) * k, P.getY(i), P.getZ(i) * k); } g.computeVertexNormals(); return g; })();
    const M = (x, y, z, s = 1) => new T.Matrix4().compose(V(x, y, z), new T.Quaternion(), V(s, s, s));
    const column = fuse([[shaft, '#ffffff', M(0, 2.62, 0)], [lathe([[0.4, 0], [0.4, 0.12], [0.36, 0.14], [0.37, 0.2], [0.33, 0.27], [0.28, 0.29], [0.31, 0.34], [0.26, 0.4]]), '#efe6f7'], [lathe([[0.21, 4.84], [0.26, 4.87], [0.23, 4.92], [0.27, 5.0], [0.37, 5.08]]), '#f6d99b'], [new T.BoxGeometry(0.8, 0.14, 0.8), '#f1e9f8', M(0, 5.15, 0)]]);
    const frieze = own(new T.LatheGeometry([[0.965, 5.22], [1.035, 5.22], [1.035, 5.34], [1.047, 5.36], [1.047, 5.48], [1.03, 5.5], [1.03, 5.56], [0.97, 5.56], [0.97, 5.5], [0.953, 5.48], [0.953, 5.36], [0.965, 5.34], [0.965, 5.22]].map(([x, y]) => new T.Vector2(x, y)), 96));
    const alcove = (() => {
      const shape = new T.Shape(); shape.moveTo(-1.62, 0); shape.lineTo(-1.62, 3.05); shape.absarc(0, 3.05, 1.62, Math.PI, 0, true); shape.lineTo(1.62, 0); shape.closePath();
      const line = [V(-1.5, 0.2, 0.02), V(-1.5, 1.6, 0.02), ...Array.from({ length: 13 }, (_, i) => V(-Math.cos(i * Math.PI / 12) * 1.5, 3.05 + Math.sin(i * Math.PI / 12) * 1.5, 0.02)), V(1.5, 1.6, 0.02), V(1.5, 0.2, 0.02)];
      return fuse([[new T.ExtrudeGeometry(shape, { depth: 0.22, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 2, curveSegments: 20 }), '#fdf8ff', M(0, 0, -0.22)], [new T.TubeGeometry(new T.CatmullRomCurve3(line), 80, 0.045, 7), '#f0c877', M(0, 0, 0.05)], [new T.BoxGeometry(3.7, 0.22, 0.52), '#ece2f6', M(0, 0.11, -0.05)], [new T.SphereGeometry(0.17, 14, 10), '#f0c877', M(0, 4.8, -0.05)]]);
    })();
    const plinth = fuse([[lathe([[1.12, 0], [1.12, 0.07], [1.06, 0.1], [1.03, 0.13], [0.97, 0.15], [0.96, 0.4], [1.0, 0.43], [1.04, 0.45], [1.04, 0.5], [0, 0.5]], 48), '#fffaf6']]);
    const baluster = fuse([[lathe([[0.06, 0], [0.06, 0.06], [0.03, 0.1], [0.055, 0.25], [0.06, 0.34], [0.028, 0.52], [0.045, 0.62], [0.045, 0.7]], 10), '#fffaf6']]);
    const rim = own(new T.TorusGeometry(1.045, 0.045, 8, 56).rotateX(Math.PI / 2));

    return { fuse, trees, tuft, flower, pebble, turf, bluff, ivy, column, frieze, alcove, plinth, baluster, rim, lathe, limb, veins, mats: { lawn, rock, pave, plain, white, grass, vine, leaf, petal } };
  }
  return { grow };
})();
