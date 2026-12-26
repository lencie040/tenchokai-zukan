/* 天鳥界キャラクター図鑑 — 天空ミュージアム（広場の施設）
 * 総合案内・カフェ・ショップ・星めぐりのドーム・展望台・記念写真。建物と、そこでできること。
 * 場所は museum.js の SPOTS、歩く・見るしくみは museum-view.js にある。
 */
const MuseumSpots = (() => {
  'use strict';
  const MENU = [ // カフェの品書き。属性ごとに1つ
    ['氷', 'ゆきどけソーダ', 'glass'], ['飛', '雲のメレンゲ', 'cake'], ['電', 'ぱちぱちレモネード', 'glass'], ['草', 'わかばの抹茶ラテ', 'glass'],
    ['火', '火口のチリショコラ', 'cake'], ['水', 'しずくのゼリー', 'jelly'], ['光', 'ひだまりのパンケーキ', 'cake'], ['闇', '宵やみのコーヒーゼリー', 'jelly'],
  ];
  const SKY = [ // 望遠鏡で見つかるもの [敵のキー, 向き（度）, 高さ（度）, 距離, 大きさ]
    ['kumopoko', -14, 7, 150, 15], ['kotorin', 27, 15, 170, 9], ['raicho', -38, 19, 210, 14], ['yoibane', 9, 26, 180, 9],
    ['tsukikurage', 44, 5, 190, 16], ['hoshitatsu', -27, 3, 240, 17], ['kyokuko', 18, 4, 290, 14], ['oogumo', -3, 13, 420, 34],
  ];
  const day = () => Math.floor(Date.now() / 864e5 + 0.375);
  const goodsOf = (save) => save.data.goods || {}, foundOf = (save) => save.data.found || [], tastedOf = (save) => save.data.tasted || [];

  // 受け持ちは、シートの説明と数値から決める。当てはまらなければ、日がわり
  function staff(list) {
    const left = list.filter((c) => c.sum !== null), out = {};
    const take = (key, c) => { if (!c) c = left[(day() * 7 + key.length) % left.length]; if (c) { out[key] = c; left.splice(left.indexOf(c), 1); } };
    const word = (re) => left.find((c) => re.test(c.full)) || left.find((c) => re.test(c.about)), most = (k) => [...left].sort((a, b) => b.stats[k] - a.stats[k] || a.id - b.id)[0];
    take('cafe', word(/パティシエ|料理|シェフ|カフェ/)); take('desk', word(/車掌|案内|ガイド/) || most('com')); take('dome', most('int')); take('shop', null);
    return out;
  }

  function open(x) {
    const { T, own, paint, tex, scene, garden, p, ui, save, signArt, puppet, lively, FAMILY } = x, { h } = ui, { fuse } = garden;
    const home = p.halls[0], crew = staff(ui.list()), V = (a, b, c) => new T.Vector3(a, b, c), TAU = Math.PI * 2;
    const at = (px, py, pz, ry = 0, rx = 0, rz = 0) => new T.Matrix4().compose(V(px, py, pz), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz, 'YXZ')), V(1, 1, 1));
    const box = (w, hh, d, px, py, pz, color, rx = 0, ry = 0, rz = 0) => [new T.BoxGeometry(w, hh, d), color, at(px, py, pz, ry, rx, rz)];
    const rod = (r0, r1, hh, px, py, pz, color, n = 16, rx = 0, rz = 0) => [new T.CylinderGeometry(r0, r1, hh, n), color, at(px, py, pz, 0, rx, rz)];
    const ball = (r, px, py, pz, color) => [new T.SphereGeometry(r, 18, 12), color, at(px, py, pz)];
    const basic = (map, o = {}) => own(new T.MeshBasicMaterial({ map, transparent: true, ...o }));
    const base = {}; // 施設ごとの、置き場所の基準
    for (const s of home.spots) { const g = new T.Group(); g.position.set(s.x, 0, s.z); g.rotation.y = Math.atan2(s.fx, s.fz); s.ry = g.rotation.y; scene.add(g); base[s.key] = g; }
    const put = (key, parts) => { const m = new T.Mesh(fuse(parts), garden.mats.plain); m.castShadow = m.receiveShadow = true; base[key].add(m); return m; };
    const card = (key, mat, w, hh, px, py, pz, ry = 0, rx = 0) => { const m = new T.Mesh(own(new T.PlaneGeometry(w, hh)), mat); m.position.set(px, py, pz); m.rotation.set(rx, ry, 0, 'YXZ'); base[key].add(m); return m; };
    const board = (key, text, small, y, z, w = 4.4) => card(key, basic(own(tex(signArt(text, small))), { alphaTest: 0.4 }), w, w * 0.1875, 0, y, z);
    const person = (key, c, px, py, pz, tall, more) => { if (!c) return null; const s = home.spots.find((q) => q.key === key), q = s.at(px, pz); return puppet(c, { x: q.x, y: py, z: q.z, ry: s.ry, tall, wide: tall * 1.45, ...more }); };

    // ---- 店のつくり（カフェとショップで同じ） ----
    function kiosk(key, name, small, c) {
      const parts = [box(7.8, 0.12, 4.6, 0, 0.06, -0.1, c.floor), box(7.3, 3.3, 0.2, 0, 1.7, -2, c.wall), box(0.2, 3.3, 2.5, -3.55, 1.7, -0.8, c.wall), box(0.2, 3.3, 2.5, 3.55, 1.7, -0.8, c.wall), box(7.3, 0.9, 0.06, 0, 0.6, -1.87, c.panel),
        box(5.6, 0.98, 0.66, 0, 0.62, 1.15, c.counter), box(5.9, 0.1, 0.92, 0, 1.16, 1.15, c.top), box(5.6, 0.12, 0.7, 0, 0.18, 1.15, c.dark)];
      for (let i = 0; i < 8; i++) parts.push(box(0.05, 0.74, 0.03, -2.45 + i * 0.7, 0.66, 1.49, c.dark));
      for (const px of [-3.5, 3.5]) { parts.push(rod(0.07, 0.08, 2.9, px, 1.55, 2.0, '#fffaf4')); parts.push(ball(0.11, px, 3.04, 2.0, '#f0c877')); }
      const n = 13, w = 7.8 / n; // しまのひさし
      for (let i = 0; i < n; i++) { const px = -3.9 + w * (i + 0.5), col = i % 2 ? '#fffdf8' : c.stripe; parts.push(box(w, 0.05, 4.5, px, 3.16, 0.15, col, 0.13)); parts.push([new T.CylinderGeometry(w / 2, w / 2, 0.05, 14, 1, false, -Math.PI / 2, Math.PI), col, at(px, 2.87, 2.36, 0, Math.PI / 2)]); }
      for (const px of [-1.7, 1.7]) parts.push(rod(0.05, 0.05, 0.6, px, 3.32, 1.5, '#f0c877'));
      put(key, parts); board(key, name, small, 3.92, 1.52, 5); board(key, name, '', 2.35, -2.12, 3.4).rotation.y = Math.PI;
      for (const px of [-2.6, -0.1, 2.5]) lamp(key, px, 2.55, 1.2);
    }
    function lamp(key, px, py, pz) { put(key, [rod(0.012, 0.012, 0.5, px, py + 0.32, pz, '#8a7a9a', 6), [new T.ConeGeometry(0.2, 0.17, 20, 1, true), '#f0c877', at(px, py + 0.05, pz)]]); const m = new T.Mesh(own(new T.SphereGeometry(0.075, 12, 8)), own(new T.MeshBasicMaterial({ color: '#fff0c0' }))); m.position.set(px, py - 0.02, pz); base[key].add(m); }

    // ---- カフェ ----
    kiosk('cafe', '雲の上カフェ', '', { floor: '#e6cdb2', wall: '#fff5ea', panel: '#e9c9ac', counter: '#c8967a', top: '#fbf0e0', dark: '#a87860', stripe: '#f4a3b8' });
    {
      const parts = [box(3.2, 0.06, 0.34, -1.6, 1.75, -1.72, '#b98a70'), box(3.2, 0.06, 0.34, -1.6, 2.35, -1.72, '#b98a70')], tones = ['#ffffff', '#ffd3df', '#cfe8ff', '#fff0b8', '#d9f2cf'];
      for (let i = 0; i < 8; i++) parts.push([new T.CylinderGeometry(0.1, 0.07, 0.15, 14), tones[i % 5], at(-2.95 + i * 0.38, 1.86, -1.7)]);
      for (let i = 0; i < 7; i++) { const c = ['#a8c8a0', '#d9a878', '#c8a0d0', '#e8b8a0'][i % 4]; parts.push([new T.CylinderGeometry(0.11, 0.11, 0.26, 14), c, at(-2.9 + i * 0.43, 2.51, -1.7)], [new T.CylinderGeometry(0.115, 0.115, 0.04, 14), '#fff6ea', at(-2.9 + i * 0.43, 2.66, -1.7)]); }
      parts.push(box(0.6, 0.5, 0.45, 2.4, 1.46, 1.1, '#cfc8dc'), box(0.62, 0.08, 0.5, 2.4, 1.74, 1.1, '#f0c877'), rod(0.04, 0.04, 0.22, 2.28, 1.32, 1.4, '#8a7a9a'), rod(0.04, 0.04, 0.22, 2.52, 1.32, 1.4, '#8a7a9a')); // コーヒーの機械
      for (let i = 0; i < 4; i++) { const px = -2.3 + i * 0.52, col = ['#ffc4d4', '#fff0c0', '#cdb4f0', '#c4ecd0'][i]; parts.push(rod(0.2, 0.2, 0.03, px, 1.23, 1.2, '#ffffff', 24), rod(0.14, 0.14, 0.13, px, 1.31, 1.2, col, 24), rod(0.145, 0.145, 0.035, px, 1.385, 1.2, '#fffdf8', 24), ball(0.042, px, 1.43, 1.2, '#e0405a')); }
      put('cafe', parts);
      card('cafe', basic(own(tex(paint(640, 768, (g) => { g.fillStyle = '#a87860'; g.beginPath(); g.roundRect(0, 0, 640, 768, 26); g.fill(); g.fillStyle = '#3f3550'; g.beginPath(); g.roundRect(22, 22, 596, 724, 14); g.fill(); g.textAlign = 'center'; g.fillStyle = '#ffe9b8'; g.font = `900 58px ${FAMILY}`; g.fillText('きょうのお品書き', 320, 98); g.textAlign = 'left'; MENU.forEach(([el, name], i) => { g.fillStyle = ui.elementOf(el).base; g.beginPath(); g.arc(70, 160 + i * 74, 13, 0, 7); g.fill(); g.fillStyle = '#fffbef'; g.font = `800 40px ${FAMILY}`; g.fillText(name, 102, 175 + i * 74, 500); }); })))), 1.5, 1.8, 1.3, 2.12, -1.86);
      person('cafe', crew.cafe, -0.5, 0.12, 0.15, 2.0, { chest: 1.1 });
      for (const side of [-5.4, 5.4]) {
        const t = [rod(0.66, 0.66, 0.05, side, 0.76, 1.1, '#fffaf4', 36), rod(0.68, 0.68, 0.02, side, 0.73, 1.1, '#f0c877', 36), rod(0.045, 0.045, 2.5, side, 1.25, 1.1, '#fff3e4'), rod(0.34, 0.4, 0.06, side, 0.03, 1.1, '#e3d3ea', 28), ball(0.07, side, 2.98, 1.1, '#f0c877')];
        t.push([new T.ConeGeometry(1.65, 0.62, 16, 1, true), (v) => new T.Color(Math.floor((Math.atan2(v.z, v.x) + Math.PI + 0.001) / TAU * 16) % 2 ? '#fffdf8' : '#f4a3b8'), at(side, 2.66, 1.1)]);
        for (const a of [2.6, 0.55]) { const cx = side + Math.cos(a) * 1.05, cz = 1.1 - Math.sin(a) * 1.05 * 0.6; t.push(rod(0.24, 0.22, 0.06, cx, 0.46, cz, '#d9b093', 20), ...[0, 1, 2, 3].map((k) => rod(0.018, 0.018, 0.46, cx + Math.cos(k * 1.57 + 0.8) * 0.17, 0.23, cz + Math.sin(k * 1.57 + 0.8) * 0.17, '#a87860', 6)), [new T.TorusGeometry(0.24, 0.022, 6, 18, Math.PI), '#a87860', at(cx, 0.52, cz + (Math.cos(a) > 0 ? 0 : 0), Math.cos(a) > 0 ? -1.2 : 1.2)]); }
        put('cafe', t);
      }
    }
    const table = new T.Group(); table.position.set(5.12, 0.79, 1.42); base.cafe.add(table); // 注文したものが出てくる席
    let dish = null, ordered = '';
    function serve([el, , kind]) {
      const c = ui.elementOf(el).base, tint = new T.Color(c).offsetHSL(0, 0.12, -0.05), g = new T.Group(), solid = [rod(0.2, 0.15, 0.025, 0, 0.012, 0, '#ffffff', 32), rod(0.205, 0.2, 0.01, 0, 0.026, 0, '#f0c877', 32)], pale = tint.clone().lerp(new T.Color('#fff'), 0.55);
      if (kind === 'glass') { const glass = own(new T.MeshLambertMaterial({ color: tint, transparent: true, opacity: 0.88 })), cup = new T.Mesh(own(new T.CylinderGeometry(0.085, 0.06, 0.24, 28)), glass), rim = new T.Mesh(own(new T.CylinderGeometry(0.095, 0.066, 0.29, 28, 1, true)), own(new T.MeshLambertMaterial({ color: '#fff', transparent: true, opacity: 0.32, side: T.DoubleSide }))); cup.position.y = 0.15; rim.position.y = 0.175; g.add(cup, rim); solid.push([new T.SphereGeometry(0.066, 18, 12), pale, at(0, 0.29, 0)], ball(0.022, 0.02, 0.36, 0, '#e0405a'), rod(0.009, 0.009, 0.32, 0.055, 0.32, 0, '#cf3679', 8, 0, -0.25), box(0.05, 0.05, 0.05, -0.03, 0.27, 0.035, '#ffffff', 0.4, 0.5)); } else if (kind === 'cake') for (const [i, r] of [0.13, 0.13, 0.13].entries()) solid.push(rod(r, r, 0.045, 0, 0.055 + i * 0.062, 0, tint, 32), rod(r * 1.03, r * 1.03, 0.018, 0, 0.087 + i * 0.062, 0, '#fffaf0', 32)); else { const m = new T.Mesh(own(new T.SphereGeometry(0.12, 28, 14, 0, TAU, 0, Math.PI / 2)), own(new T.MeshLambertMaterial({ color: tint.clone().lerp(new T.Color('#2f2853'), el === '闇' ? 0.45 : 0), transparent: true, opacity: 0.82 }))); m.position.y = 0.028; m.scale.y = 1.15; g.add(m); solid.push(ball(0.035, 0, 0.175, 0, '#fffaf0'), ball(0.018, 0, 0.212, 0, '#e0405a')); }
      if (kind === 'cake') { for (let i = 0; i < 6; i++) solid.push(ball(0.024, Math.cos(i * 1.047) * 0.085, 0.235, Math.sin(i * 1.047) * 0.085, i % 2 ? '#fffaf0' : pale)); solid.push(ball(0.032, 0, 0.245, 0, '#e0405a')); }
      const m = new T.Mesh(fuse(solid), garden.mats.plain); m.castShadow = true; g.add(m); if (dish) table.remove(dish); dish = g; g.userData.t = 0; g.scale.setScalar(1.5); table.add(g);
    }
    lively.push((dt) => { if (dish && dish.userData.t < 1) { dish.userData.t = Math.min(1, dish.userData.t + dt * 1.8); const t = dish.userData.t; dish.position.y = (1 - t) ** 2 * 0.6; dish.scale.setScalar(1.5 * (1 + Math.sin(t * Math.PI) * 0.12)); } });

    // ---- ショップ ----
    kiosk('shop', 'ミュージアムショップ', '', { floor: '#d9cbe8', wall: '#f4f2ff', panel: '#c9c0ea', counter: '#8f86d6', top: '#fbf6ff', dark: '#6f66b8', stripe: '#8fbdf2' });
    const tiers = [1.35, 1.98, 2.6], slots = []; let stands = [];
    { const parts = []; for (const y of tiers) { parts.push(box(6.4, 0.07, 0.5, 0, y, -1.62, '#a99fe0')); for (let i = 0; i < 9; i++) slots.push([-2.8 + i * 0.7, y + 0.04, -1.52]); }
      for (let i = 0; i < 6; i++) parts.push(box(0.22, 0.3, 0.02, -2.4 + i * 0.26, 1.37, 1.1 + (i % 2) * 0.05, ['#ffd3df', '#cfe8ff', '#fff0b8', '#d9f2cf', '#e3d6ff', '#ffe0c8'][i], -0.25)); // 絵はがき
      for (const [i, px] of [4.25, 5.15].entries()) { const c = ['#f07fa0', '#7fb0f0'][i]; parts.push(box(0.78, 0.86, 0.66, px, 0.45, 1, c), box(0.84, 0.06, 0.72, px, 0.9, 1, '#fffaf4'), box(0.84, 0.1, 0.72, px, 1.62, 1, c), box(0.3, 0.22, 0.05, px, 0.24, 1.34, '#3f3b7e'), [new T.CylinderGeometry(0.11, 0.11, 0.07, 24), '#fffaf4', at(px, 0.62, 1.36, 0, Math.PI / 2)], box(0.17, 0.045, 0.04, px, 0.62, 1.41, '#f0c877')); }
      put('shop', parts);
      const balls = [], roll = ((s) => () => (s = s * 16807 % 2147483647) / 2147483647)(7); for (const px of [4.25, 5.15]) for (let i = 0; i < 26; i++) balls.push(ball(0.085, px - 0.27 + roll() * 0.54, 1.0 + roll() * 0.34, 0.77 + roll() * 0.46, ['#ff9ab8', '#8fc8ff', '#ffe07a', '#a8e8b0', '#d0b0ff', '#ffffff'][i % 6])); put('shop', balls);
      const pane = own(new T.MeshLambertMaterial({ color: '#e8f4ff', transparent: true, opacity: 0.22, depthWrite: false })); for (const px of [4.25, 5.15]) { const m = new T.Mesh(own(new T.BoxGeometry(0.76, 0.66, 0.64)), pane); m.position.set(px, 1.25, 1); base.shop.add(m); }
      card('shop', basic(own(tex(signArt('カプセルトイ', ''))), { alphaTest: 0.4 }), 1.7, 0.32, 4.7, 1.92, 1.05);
      person('shop', crew.shop, 0.3, 0.12, 0.15, 1.9, { chest: 1.1 }); }
    function shelve() { // 手に入れたものを、棚に並べる
      const s = home.spots.find((q) => q.key === 'shop'), have = Object.keys(goodsOf(save)).map(Number), list = ui.list().filter((c) => have.includes(c.id)).slice(-slots.length);
      for (const c of list) { if (stands.some((q) => q.c === c) || stands.length >= slots.length) continue; const [px, py, pz] = slots[stands.length], q = s.at(px, pz); stands.push({ c, it: puppet(c, { x: q.x, y: py + 0.035, z: q.z, ry: s.ry, tall: 0.46, wide: 0.5, still: true }) }); const m = new T.Mesh(shelve.foot || (shelve.foot = own(new T.CylinderGeometry(0.17, 0.17, 0.035, 24))), shelve.mat || (shelve.mat = own(new T.MeshLambertMaterial({ color: '#dff0ff', transparent: true, opacity: 0.8 })))); m.position.set(px, py + 0.018, pz); base.shop.add(m); }
    }
    shelve();

    // ---- 星めぐりのドーム ----
    const worlds = []; // 銀河・星系 → 惑星 → 国 → キャラ
    for (const c of ui.list()) { const key = [c.galaxy, c.system].filter(Boolean).join(' ') || 'どこかの空'; let s = worlds.find((w) => w.key === key); if (!s) worlds.push(s = { key, galaxy: c.galaxy, name: c.system || key, planets: [] }); let q = s.planets.find((w) => w.name === (c.planet || 'まだ見ぬ星')); if (!q) s.planets.push(q = { name: c.planet || 'まだ見ぬ星', lands: [] }); let l = q.lands.find((w) => w.name === (c.country || '旅人')); if (!l) q.lands.push(l = { name: c.country || '旅人', who: [] }); l.who.push(c); }
    {
      const g = base.dome, spots = Array.from({ length: 8 }, (_, i) => Math.PI / 8 + i * Math.PI / 4), k = 0.8;
      for (const a of spots) { const m = new T.Mesh(garden.column, garden.mats.plain); m.scale.setScalar(k); m.position.set(Math.sin(a) * 4.1, 0, Math.cos(a) * 4.1); m.castShadow = true; g.add(m); }
      const ringTop = new T.Mesh(garden.frieze, garden.mats.white); ringTop.scale.set(4.1, k, 4.1); g.add(ringTop);
      const night = own(tex(paint(1024, 512, (c) => { const s = c.createLinearGradient(0, 0, 0, 512); s.addColorStop(0, '#171a4c'); s.addColorStop(1, '#4a3f8e'); c.fillStyle = s; c.fillRect(0, 0, 1024, 512); let seed = 9; const roll = () => (seed = seed * 16807 % 2147483647) / 2147483647; for (let i = 0; i < 420; i++) { c.fillStyle = `rgba(255,${230 + roll() * 25 | 0},${200 + roll() * 55 | 0},${0.4 + roll() * 0.6})`; c.beginPath(); c.arc(roll() * 1024, 40 + roll() * 460, 0.8 + roll() * 2, 0, 7); c.fill(); } c.strokeStyle = '#ffffff40'; c.lineWidth = 1.5; for (let i = 0; i < 9; i++) { let x0 = roll() * 1024, y0 = 150 + roll() * 300; c.beginPath(); c.moveTo(x0, y0); for (let j = 0; j < 4; j++) { x0 += 20 + roll() * 40; y0 += (roll() - 0.5) * 70; c.lineTo(x0, y0); c.fillStyle = '#fff6d0'; c.fillRect(x0 - 2.5, y0 - 2.5, 5, 5); } c.stroke(); } })));
      const half = own(new T.SphereGeometry(4.25, 48, 18, 0, TAU, 0, Math.PI / 2)), out = new T.Mesh(half, own(new T.MeshLambertMaterial({ color: '#6f7fd6' }))), inn = new T.Mesh(half, own(new T.MeshBasicMaterial({ map: night, side: T.BackSide }))); out.position.y = inn.position.y = 4.42; out.castShadow = true; g.add(out, inn);
      const ribs = spots.slice(0, 4).map((a) => [new T.TorusGeometry(4.28, 0.05, 6, 48, Math.PI), '#f0c877', at(0, 4.42, 0, a)]); put('dome', [...ribs, ball(0.26, 0, 8.8, 0, '#f0c877'), rod(0.5, 0.9, 0.16, 0, 8.66, 0, '#f0c877', 24), rod(4.7, 4.8, 0.14, 0, 0.07, 0, '#cfc2e8', 48), rod(0.5, 0.85, 0.9, 0, 0.55, 0, '#fffaf6', 24), rod(0.72, 0.72, 0.08, 0, 1.02, 0, '#f0c877', 24), rod(0.03, 0.05, 1.1, 0, 1.5, 0, '#f0c877', 10)]);
      board('dome', '星めぐりのドーム', '', 3.72, 4.25, 3.4);
      const sky = new T.Group(); sky.position.y = 2.35; g.add(sky); const lines = own(new T.MeshBasicMaterial({ color: '#c9a860', transparent: true, opacity: 0.8 }));
      const orbit = (r) => { const m = new T.Mesh(own(new T.TorusGeometry(r, 0.008, 5, 90)), lines); m.rotation.x = Math.PI / 2; return m; };
      const orb = (r, c, lit) => new T.Mesh(own(new T.SphereGeometry(r, 26, 18)), own(lit ? new T.MeshBasicMaterial({ color: c }) : new T.MeshLambertMaterial({ color: c, emissive: c, emissiveIntensity: 0.25 })));
      const tag = (text, w, big) => { const s = new T.Sprite(own(new T.SpriteMaterial({ map: own(tex(paint(512, 112, (c) => { c.font = `900 ${big ? 60 : 52}px ${FAMILY}`; c.textAlign = 'center'; const l = Math.min(500, c.measureText(text).width + 56); c.fillStyle = big ? '#2f2853e0' : '#fffdfbe0'; c.beginPath(); c.roundRect(256 - l / 2, 8, l, 96, 48); c.fill(); c.fillStyle = big ? '#ffe9b8' : '#352d5e'; c.fillText(text, 256, 76, 450); }))), transparent: true, depthWrite: false }))); s.scale.set(w, w * 0.22, 1); s.renderOrder = 4; return s; };
      const HUE = ['#8fc8ff', '#ffb0c8', '#a8e0a8', '#ffd890', '#c8b0ff', '#ffb890', '#90e0d8'];
      sky.add(orb(0.13, '#fff0b8', true)); sky.scale.setScalar(3.4 / (1.55 + Math.min(2, worlds.length - 1) * 0.62 + 0.55 + Math.max(0, ...worlds.map((w) => w.planets.length - 1)) * 0.24));
      worlds.forEach((s, i) => {
        const r = 1.55 + (i % 3) * 0.62, arm = new T.Group(), node = new T.Group(); if (worlds.length < 24) sky.add(orbit(r)); arm.rotation.y = i * 2.4; node.position.x = r; arm.add(node); sky.add(arm); node.add(orb(0.15, '#ffe08a', true)); const name = tag(s.name, 0.95, true); name.position.y = 0.52; node.add(name);
        const turns = [];
        s.planets.forEach((q, j) => { const d = 0.46 + j * 0.24, a2 = new T.Group(), n2 = new T.Group(); node.add(orbit(d)); a2.rotation.y = j * 2.1 + i; n2.position.x = d; a2.add(n2); node.add(a2); n2.add(orb(0.105, HUE[(i * 2 + j) % 7])); const t = tag(q.name, 0.62); t.position.y = -0.2; n2.add(t); q.lands.forEach((l, k2) => { const m = orb(0.022 + Math.min(0.03, l.who.length * 0.004), HUE[(k2 + 3) % 7]); n2.add(m); turns.push([m, 0.17 + (k2 % 4) * 0.028, k2 * 2.2, 0.9 - (k2 % 4) * 0.12]); }); turns.push([a2, 0, 0, 0.12]); });
        lively.push((dt, time) => { arm.rotation.y = i * 2.4 + time * 0.045; for (const [m, d, a0, v] of turns) if (d) m.position.set(Math.cos(a0 + time * v) * d, Math.sin(a0 + time * v) * 0.04, Math.sin(a0 + time * v) * d); else m.rotation.y = i + time * v; });
      });
      person('dome', crew.dome, -1.0, 0.14, 2.3, 1.7);
    }

    // ---- 展望台 ----
    {
      const parts = [rod(3.1, 3.2, 0.14, 0, 0.07, -0.4, '#d9b896', 40), rod(3.25, 3.3, 0.08, 0, 0.04, -0.4, '#f0c877', 40)];
      for (let i = 0; i <= 14; i++) { const a = Math.PI + (i / 14) * Math.PI, px = Math.cos(a) * 2.95, pz = -0.4 + Math.sin(a) * 2.95; parts.push(rod(0.035, 0.035, 0.95, px, 0.6, pz, '#fffaf4', 8)); }
      for (const y of [0.62, 1.08]) parts.push([new T.TorusGeometry(2.95, y > 1 ? 0.055 : 0.03, 8, 40, Math.PI), '#f0c877', at(0, y, -0.4, 0, -Math.PI / 2)]);
      for (const px of [-0.75, 0.75]) { const c = px < 0 ? '#7f77cc' : '#e58ab0'; parts.push(rod(0.07, 0.2, 1.15, px, 0.7, -0.5, c), ball(0.13, px, 1.32, -0.5, '#f0c877'), rod(0.12, 0.17, 0.95, px, 1.5, -0.72, c, 20, -1.45), rod(0.19, 0.19, 0.12, px, 1.555, -1.18, '#f0c877', 20, -1.45), rod(0.085, 0.085, 0.16, px, 1.43, -0.19, '#3f3b7e', 16, -1.45)); }
      parts.push(rod(0.05, 0.06, 3.3, -1.25, 1.65, -3.2, '#fffaf4'), rod(0.05, 0.06, 3.3, 1.25, 1.65, -3.2, '#fffaf4'), ball(0.09, -1.25, 3.34, -3.2, '#f0c877'), ball(0.09, 1.25, 3.34, -3.2, '#f0c877')); put('deck', parts);
      const s = card('deck', basic(own(tex(signArt('展望台', ''))), { alphaTest: 0.4 }), 2.4, 0.45, 0, 2.95, -3.12); s.renderOrder = 1;
    }
    const deck = home.spots.find((s) => s.key === 'deck'), out0 = Math.atan2(-deck.fz, -deck.fx); // 外の向き
    const beasts = SKY.filter(([k]) => Island.FOES[k]).map(([key, turn, up, far, size], i) => {
      const def = Island.FOES[key], s = new T.Sprite(own(new T.SpriteMaterial({ map: own(tex(FoeArt.sprite(key, def, false, 256))), transparent: true, depthWrite: false, fog: false }))), a = out0 + turn * Math.PI / 180, e = up * Math.PI / 180;
      const x0 = deck.x + Math.cos(a) * Math.cos(e) * far, z0 = deck.z + Math.sin(a) * Math.cos(e) * far, y0 = 1.7 + Math.sin(e) * far; s.scale.setScalar(size * 0.55); scene.add(s);
      lively.push((_, time) => { const t = time * 0.12 + i * 2; s.position.set(x0 - Math.sin(a) * Math.sin(t) * far * 0.035, y0 + Math.sin(t * 2.3) * size * 0.1, z0 + Math.cos(a) * Math.sin(t) * far * 0.035); });
      return { key, name: def.name, sprite: s, art: FoeArt.sprite(key, def, false, 256), size: size * 0.55, far, held: 0 };
    });
    // 望遠鏡のまん中にしばらく入れると「見つけた」になる
    function spy(cam, dt) {
      const dir = cam.getWorldDirection(V(0, 0, 0)), v = V(0, 0, 0);
      for (const b of beasts) { v.copy(b.sprite.position).sub(cam.position).normalize(); const off = v.angleTo(dir), near = off < Math.max(Math.atan(b.size / b.far) * 0.5, cam.fov * Math.PI / 180 * 0.13); b.held = near && cam.fov < 24 ? b.held + dt : 0; if (b.held > 0.6 && !foundOf(save).includes(b.key)) { save.data.found = [...foundOf(save), b.key]; save.keep(); return b; } }
      return null;
    }

    // ---- 総合案内 ----
    {
      const parts = [[new T.CylinderGeometry(1.75, 1.75, 1.0, 40, 1, false, -1.25, 2.5), '#8f86d6', at(0, 0.56, -0.55)], [new T.CylinderGeometry(1.92, 1.92, 0.09, 40, 1, false, -1.3, 2.6), '#fffaf4', at(0, 1.1, -0.55)], [new T.CylinderGeometry(1.8, 1.8, 0.12, 40, 1, false, -1.27, 2.54), '#f0c877', at(0, 0.12, -0.55)], rod(2.3, 2.35, 0.08, 0, 0.04, -0.3, '#cfc2e8', 48)];
      for (const px of [-1.55, 1.55]) parts.push(rod(0.055, 0.065, 3, px, 1.5, -0.7, '#fffaf4'), ball(0.1, px, 3.06, -0.7, '#f0c877'));
      for (let i = 0; i < 5; i++) parts.push(box(0.2, 0.3, 0.02, -1.1 + i * 0.22, 1.27, 0.93 - Math.abs(i - 2) * 0.03, ['#ffd3df', '#cfe8ff', '#fff0b8', '#d9f2cf', '#e3d6ff'][i], -0.35)); parts.push(ball(0.09, 0.95, 1.2, 0.7, '#f0c877')); put('desk', parts); board('desk', '総合案内', '', 2.72, -0.68, 3); person('desk', crew.desk, 0, 0.08, -0.6, 1.95, { chest: 1.05 });
    }

    // ---- 記念写真 ----
    let model = null, posed = null;
    {
      const wall = paint(1024, 1024, (g) => { const s = g.createLinearGradient(0, 0, 0, 1024); s.addColorStop(0, '#6d8fe8'); s.addColorStop(0.55, '#c3b8f4'); s.addColorStop(1, '#ffd9d2'); g.fillStyle = s; g.fillRect(0, 0, 1024, 1024); const m = g.createRadialGradient(512, 430, 60, 512, 430, 400); m.addColorStop(0, '#fffbe0'); m.addColorStop(0.62, '#fff3c4'); m.addColorStop(0.65, '#fff3c466'); m.addColorStop(1, '#fff3c400'); g.fillStyle = m; g.fillRect(0, 0, 1024, 1024); let seed = 5; const roll = () => (seed = seed * 16807 % 2147483647) / 2147483647; g.fillStyle = '#fff'; for (let i = 0; i < 60; i++) { g.globalAlpha = 0.5 + roll() * 0.5; g.beginPath(); g.arc(roll() * 1024, roll() * 520, 1.5 + roll() * 3, 0, 7); g.fill(); } g.globalAlpha = 1; for (const [n, y, c] of [[9, 800, '#e6dcfa'], [8, 890, '#f6effd'], [9, 990, '#ffffff']]) for (let i = 0; i <= n; i++) { g.fillStyle = c; g.beginPath(); g.arc(i / n * 1024 + (roll() - 0.5) * 50, y + roll() * 30, 74 + roll() * 46, 0, 7); g.fill(); g.fillRect(0, y + 60, 1024, 400); } });
      card('photo', own(new T.MeshBasicMaterial({ map: own(tex(wall)) })), 4.1, 3.7, 0, 2.05, -0.42);
      const f = '#f0c877', parts = [box(4.7, 0.3, 0.34, 0, 3.95, -0.3, f), box(4.7, 0.24, 0.5, 0, 0.12, -0.2, f), box(0.3, 4, 0.34, -2.2, 2, -0.3, f), box(0.3, 4, 0.34, 2.2, 2, -0.3, f), box(4.3, 3.8, 0.08, 0, 2, -0.52, '#efe6f7'), rod(1.25, 1.3, 0.1, 0, 0.27, 0.1, '#b9a6e2', 40), box(1.7, 0.03, 3.4, 0, 0.03, 1.6, '#c25a86')];
      for (const px of [-2.2, 2.2]) for (const y of [0.2, 3.95]) parts.push(ball(0.24, px, y, -0.22, f)); for (let i = -4; i <= 4; i++) parts.push(ball(0.07, i * 0.48, 3.95, -0.1, '#fff6dc')); parts.push(ball(0.2, 0, 4.2, -0.25, f)); put('photo', parts); // 額ぶち
      put('photo', [...[0, 2.1, 4.2].map((a) => [new T.CylinderGeometry(0.02, 0.03, 1.3, 8), '#6f5f7f', at(2.9 + Math.cos(a) * 0.22, 0.62, 2.6 + Math.sin(a) * 0.22, 0, -Math.sin(a) * 0.3, Math.cos(a) * 0.3)]), box(0.4, 0.28, 0.24, 2.9, 1.36, 2.6, '#4a4384', 0, 0.75), [new T.CylinderGeometry(0.09, 0.09, 0.18, 18).rotateX(Math.PI / 2), '#2f2853', at(2.79, 1.36, 2.48, 0.75)]]);
      board('photo', '記念写真', '', 4.78, -0.25, 2.6);
    }
    function pose(c) { if (posed === c) return; if (model) model.drop(); posed = c; model = person('photo', c, 0, 0.32, 0.1, 2.75); if (model) model.hop = 1; }
    pose([...ui.list()].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)[0]);

    // ---- 噴水 ----
    {
      const pool = new T.Mesh(fuse([[garden.lathe([[4.1, 0], [4.1, 0.12], [3.98, 0.16], [3.9, 0.42], [4.05, 0.5], [4.05, 0.58], [3.6, 0.58], [3.55, 0.5], [3.55, 0.1], [0, 0.1]], 72), '#fbf5fd'], [garden.lathe([[1.75, 0.1], [1.7, 0.3], [1.45, 0.42], [1.4, 0.62], [1.62, 0.76], [1.62, 0.84], [1.42, 0.84], [1.3, 0.72], [0, 0.72]], 56), '#f1e8f8']]), garden.mats.plain); pool.castShadow = pool.receiveShadow = true; scene.add(pool);
      const wave = own(tex(paint(512, 512, (g) => { g.fillStyle = '#7fc4ee'; g.fillRect(0, 0, 512, 512); let seed = 77; const roll = () => (seed = seed * 16807 % 2147483647) / 2147483647; for (let i = 0; i < 130; i++) { const cx = roll() * 512, cy = roll() * 512, r = 14 + roll() * 34; for (const dx of [-512, 0, 512]) for (const dy of [-512, 0, 512]) { g.strokeStyle = i % 3 ? '#d8f3ff66' : '#4f9fdc4d'; g.lineWidth = 2 + roll() * 3; g.beginPath(); g.ellipse(cx + dx, cy + dy, r, r * (0.55 + (i % 5) * 0.08), i, 0, 7); g.stroke(); } } }), { wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping })), water = own(new T.MeshLambertMaterial({ map: wave, transparent: true, opacity: 0.9 })); wave.repeat.set(3, 3);
      const disc = new T.Mesh(own(new T.CircleGeometry(3.6, 60).rotateX(-Math.PI / 2)), water); disc.position.y = 0.44; disc.receiveShadow = true; const top = new T.Mesh(own(new T.CircleGeometry(1.44, 48).rotateX(-Math.PI / 2)), water); top.position.y = 0.79; scene.add(disc, top);
      lively.push((_, time) => { wave.offset.set(Math.sin(time * 0.13) * 0.2 + time * 0.012, time * 0.02); });
      const n = 420, geo = own(new T.BufferGeometry()), P = new T.Float32BufferAttribute(new Float32Array(n * 3), 3); geo.setAttribute('position', P); const spray = new T.Points(geo, own(new T.PointsMaterial({ map: x.soft, color: '#eefaff', size: 0.16, transparent: true, opacity: 0.85, depthWrite: false }))); spray.frustumCulled = false; scene.add(spray);
      lively.push((_, time) => { for (let i = 0; i < n; i++) { const jet = i % 14, a = jet / 14 * TAU, t = (time * 0.75 + i / n * 14 * 0.618 + jet * 0.1) % 1, r = 3.35 - t * 1.75, j = Math.sin(i * 12.9) * 0.05; P.setXYZ(i, Math.cos(a + j * 0.4) * r, 0.5 + 4.6 * t * (1 - t) * 1.05 + t * 0.32 + j * t, Math.sin(a + j * 0.4) * r); } P.needsUpdate = true; });
    }

    // ---- 来館者。噴水のまわりを散歩する ----
    const crowd = (() => { const used = [...home.works.map((w) => w.c), ...Object.values(crew), posed], left = ui.list().filter((c) => !used.includes(c)), n = Math.min(5, left.length), out = []; for (let i = 0; i < n; i++) out.push(left[(day() * 3 + i * Math.max(1, Math.floor(left.length / n))) % left.length]); return [...new Set(out)]; })();
    const guests = crowd.map((c, i) => { const g = { c, a: i * TAU / crowd.length + 0.4, way: i % 2 ? 1 : -1, r: 6.2 + (i % 3) * 0.75, go: 2 + i, rest: 0, it: null }; g.it = puppet(c, { x: 0, y: 0, z: 0, ry: 0, tall: 1.45, wide: 1.6, walk: true, shade: true }); return g; });
    lively.push((dt, time) => { for (const g of guests) { if (g.rest > 0) { g.rest -= dt; if (g.rest <= 0) { g.go = 4 + (g.c.id * 7 % 5); if (g.c.id % 3 === 0) g.way *= -1; } } else if (dt && time) { g.a += g.way * dt * 0.75 / g.r; g.go -= dt; if (g.go <= 0) g.rest = 2.5 + g.c.id % 4; } g.it.move(Math.cos(g.a) * g.r, Math.sin(g.a) * g.r, g.rest > 0 ? 0 : 1); } });

    // ---- 解説のらんに出すもの ----
    const button = (text, onclick, cls = 'btn') => h('button', { type: 'button', class: cls, onclick }, text);
    const head = (s, who, role) => [h('h2', {}, s.name), who && h('p', { class: 'mu-from' }, `${role}：${who.c.call}`)];
    let capsule = null, spinning = false;
    const tally = () => { const n = ui.list().length; return [['見た作品', `${p.works.filter((w) => save.data.seen.includes(w.c.id)).length} / ${n}`], ['アクリルスタンド', `${ui.list().filter((c) => goodsOf(save)[c.id]).length} / ${n}`], ['見つけた空の生きもの', `${foundOf(save).length} / ${beasts.length}`], ['カフェで頼んだもの', `${tastedOf(save).length} / ${MENU.length}`]]; };
    const panels = {
      desk: (s) => [...head(s, crew.desk && { c: crew.desk }, 'きょうの案内係'), h('dl', { class: 'mu-tally' }, tally().map(([a, b]) => [h('dt', {}, a), h('dd', {}, b)])), h('p', { class: 'acts' }, button('館内図をひらく', () => x.chart()))],
      cafe: (s) => {
        const order = (m) => { ordered = m[1]; serve(m); if (!tastedOf(save).includes(m[1])) { save.data.tasted = [...tastedOf(save), m[1]]; save.keep(); } x.sit(s); x.redraw(); };
        return [...head(s, crew.cafe && { c: crew.cafe }, 'きょうの店員'), ordered && h('p', { class: 'mu-about' }, `「${ordered}」をどうぞ。`), h('ul', { class: 'mu-menu' }, MENU.map((m) => h('li', {}, h('button', { type: 'button', 'aria-pressed': m[1] === ordered, onclick: () => order(m) }, ui.elementIcon(m[0]), m[1])))),
          h('p', { class: 'acts' }, x.seated() ? button('席を立つ', () => x.visit(s), 'btn line') : button('席にすわる', () => { x.sit(s); }, 'btn line'))];
      },
      shop: (s) => {
        const goods = goodsOf(save), all = ui.list();
        const spin = () => {
          if (spinning) return; spinning = true; capsule = { wait: true }; x.redraw();
          setTimeout(() => { const c = all[Math.floor(Math.random() * all.length)], n = (goodsOf(save)[c.id] || 0) + 1; save.data.goods = { ...goodsOf(save), [c.id]: n }; save.keep(); spinning = false; capsule = { c, n }; if (x.dead()) return; shelve(); x.redraw(); }, x.calm ? 100 : 1100);
        };
        return [...head(s, crew.shop && { c: crew.shop }, 'きょうの店員'),
          h('div', { class: 'mu-capsule', role: 'status' }, !capsule ? h('p', {}, 'カプセルトイは何回でも無料。出たものは棚に並びます。') : capsule.wait ? h('i', { class: 'ball', 'aria-label': 'まわしています' }) : h('div', { class: 'got', style: ui.tint(capsule.c) }, ui.art(capsule.c, 'thumb', { loading: 'eager' }), h('p', {}, h('b', {}, capsule.c.call), capsule.n === 1 ? 'はじめて出た！' : `${capsule.n}個め`))),
          h('p', { class: 'acts' }, h('button', { type: 'button', class: 'btn', onclick: spin, disabled: spinning }, 'カプセルトイをまわす')),
          h('h3', {}, '集めたアクリルスタンド', h('small', {}, `${all.filter((c) => goods[c.id]).length} / ${all.length}`)),
          h('ul', { class: 'mu-goods' }, all.map((c) => h('li', { class: goods[c.id] ? '' : 'none', style: ui.tint(c) }, ui.art(c, 'thumb'), goods[c.id] > 1 && h('small', {}, `×${goods[c.id]}`), h('span', { class: 'sr' }, goods[c.id] ? c.call : 'まだ'))))];
      },
      dome: (s) => [...head(s, crew.dome && { c: crew.dome }, 'きょうの解説員'), h('ul', { class: 'mu-worlds' }, worlds.map((w) => h('li', {}, h('h3', {}, w.galaxy && w.galaxy !== w.name && h('small', {}, w.galaxy), w.name), w.planets.map((q) => h('div', {}, h('h4', {}, q.name), q.lands.map((l) => h('div', { class: 'land' }, h('p', {}, l.name, h('small', {}, `${l.who.length}人`)), h('p', { class: 'whos' }, l.who.map((c) => h('button', { type: 'button', style: ui.tint(c), 'aria-label': `${c.call}の作品へ`, title: c.call, onclick: () => x.visitChar(c) }, h('span', { class: 'mini' }, ui.art(c, 'thumb')))))))))))) ],
      deck: (s) => [...head(s), h('p', { class: 'mu-about' }, '遠くの空に、生きものがうかんでいます。望遠鏡のまん中に入れると見つかります。'), h('p', { class: 'acts' }, button('望遠鏡をのぞく', () => x.scope(true))), h('ul', { class: 'mu-beasts' }, beasts.map((b) => { const seen = foundOf(save).includes(b.key), c = h('canvas', { width: 128, height: 128, 'aria-hidden': 'true' }); c.getContext('2d').drawImage(b.art, 0, 0, 128, 128); return h('li', { class: seen ? '' : 'none' }, c, h('span', {}, seen ? b.name : '？')); }))],
      photo: (s) => {
        const sel = h('select', { 'aria-label': '写真に入るキャラ', onchange: (e) => { pose(ui.list().find((c) => c.id === Number(e.target.value))); } }, ui.list().map((c) => h('option', { value: c.id }, c.call))); sel.value = posed?.id;
        return [...head(s), h('label', { class: 'pick' }, h('span', {}, 'キャラ'), sel), h('p', { class: 'acts' }, button('写真をとる', () => x.shoot()))];
      },
    };
    return { panel: (s) => panels[s.key](s), guests, beasts, spy, outward: Math.atan2(-Math.cos(out0), -Math.sin(out0)), found: () => foundOf(save).length, clear: (on) => { base.deck.visible = !on; } };
  }
  return { open, staff, MENU };
})();
