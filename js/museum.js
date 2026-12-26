/* 天鳥界キャラクター図鑑 — 天空ミュージアム（建物のつくり）
 * キャラの人数から、浮島の展示室と橋の場所を決める。絵は museum-view.js が描く。
 * 長さの単位は m。角度 a の向きは (cos a, sin a) で、x が東、z が南。
 */
(function (root, make) {
  const api = make();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Museum = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const SETTING = {
    room: 6,      // 1つの展示室に飾る人数。これをこえると、展示室を分ける
    apart: 4.5,   // 作品どうしの間かく
    gate: 2.7,    // 出入り口の広さ（半分）
    small: 6.6,   // いちばん小さい展示室の、作品までの距離
    step: 37,     // となりの島までの距離
    pitch: 42,    // うずまきの、内と外の距離
    bridge: 1.35, // 橋の広さ（半分）
    plinth: 1.9,  // 台のまわりの、入れないところ
  };
  // 入口の広場。a = 出口の橋から見た角度（度）、far = まん中からの距離、look = 見るときに立つ距離
  // block = 入れないところ [横, 手前, 半径]
  const PLAZA = { ring: 19, floor: 20.6, r: 27.5, step: 49, pool: 4.5, statue: [38, 11.5] };
  const SPOTS = [
    { key: 'desk', name: '総合案内', note: '館内図と、これまでの記録', a: 157, far: 14.6, look: 4.8, block: [[0, 0, 1.9]] },
    { key: 'cafe', name: '雲の上カフェ', note: '属性ごとのお菓子と飲みもの。席でひと休み', a: 74, far: 17, look: 8.4, block: [[-2, 0, 2], [0, 0, 2], [2, 0, 2], [-5.4, 1.1, 1.3], [5.4, 1.1, 1.3]], seat: [5.4, 1.1] },
    { key: 'shop', name: 'ミュージアムショップ', note: 'カプセルトイで、全員のアクリルスタンドを集める', a: -74, far: 17, look: 8.4, block: [[-2, 0, 2], [0, 0, 2], [2, 0, 2], [4.7, 1, 1.4]] },
    { key: 'dome', name: '星めぐりのドーム', note: '銀河・星・国と、そこの出身者', a: 122, far: 15.2, look: 9, block: [[0, 0, 4.5]] },
    { key: 'deck', name: '展望台', note: '望遠鏡で、空の生きものをさがす', a: -122, far: 17.2, look: 4.6, block: [[0, 0, 1.3]] },
    { key: 'photo', name: '記念写真', note: '好きなキャラと写真をとる', a: -157, far: 14.6, look: 6.6, block: [[0, 0, 2]] },
  ];
  // 展示の順番。key で分けて、出てきた順に並べる
  const WAYS = {
    country: { name: '国ごと', key: (c) => c.country || '', title: (k) => (k ? `${k}の間` : '旅人の間') },
    no: { name: '番号順', key: () => 'all', title: () => '展示室', numbered: true },
    element: { name: '属性ごと', key: (c) => c.elements[0] || '', title: (k) => (k ? `${k}の間` : '無属性の間') },
    rank: { name: 'ランクごと', key: (c) => c.rank || '', title: (k) => (k ? `ランク${k}の間` : 'ランクなしの間') },
  };
  const TURN = Math.PI * 2, turn = (a) => ((a % TURN) + TURN) % TURN;

  // 6人をこえる組は、なるべく同じ人数の部屋に分ける
  function share(items, room) {
    const n = Math.ceil(items.length / room), out = [];
    for (let i = 0; i < n; i++) out.push(items.slice(Math.round(i * items.length / n), Math.round((i + 1) * items.length / n)));
    return out;
  }
  function rooms(list, by, ranks = []) {
    const way = WAYS[by] || WAYS.country, sets = new Map();
    for (const c of [...list].sort((a, b) => a.id - b.id)) { const k = way.key(c); if (!sets.has(k)) sets.set(k, []); sets.get(k).push(c); }
    let keys = [...sets.keys()];
    if (by === 'rank') keys = keys.sort((a, b) => ((ranks.indexOf(a) + 1) || 99) - ((ranks.indexOf(b) + 1) || 99));
    return keys.flatMap((k) => share(sets.get(k), SETTING.room).map((works, i, all) => ({
      key: k, works, name: way.numbered ? `第${i + 1}展示室` : way.title(k) + (all.length > 1 ? ` その${i + 1}` : ''),
    })));
  }

  // 出入り口をさけて、壁ぎわに作品を並べる。入りきらなければ部屋を広げる
  function hang(n, gates) {
    for (let ring = SETTING.small; ; ring += 0.2) {
      const gap = (SETTING.gate + 1.1) / ring, cuts = gates.map(turn).sort((a, b) => a - b);
      const arcs = (cuts.length ? cuts : [0]).map((a, i, all) => { const end = i + 1 < all.length ? all[i + 1] : all[0] + TURN; return { from: a + gap, len: Math.max(0, end - a - gap * 2), n: 0 }; });
      const holds = arcs.map((x) => Math.floor(x.len * ring / SETTING.apart + (x.len * ring >= 0.5 ? 0.5 : 0)));
      if (holds.reduce((a, b) => a + b, 0) < n) continue;
      for (let i = 0; i < n; i++) { // 広いところから1つずつ
        const at = arcs.map((x, j) => (x.n < holds[j] ? x.len / (x.n + 1) : -1));
        arcs[at.indexOf(Math.max(...at))].n++;
      }
      return { ring, angles: arcs.flatMap((x) => Array.from({ length: x.n }, (_, i) => x.from + x.len * (i + 0.5) / x.n)) };
    }
  }

  // 広場のまわりに施設を、まん中と奥に上位3体の像を置く
  function square(best, exit) {
    const rad = (d) => exit + d * Math.PI / 180;
    const works = best.slice(0, 3).map((c, i) => { const a = rad([0, PLAZA.statue[0], -PLAZA.statue[0]][i]), d = i ? PLAZA.statue[1] : 0; return { c, hall: 0, a, x: Math.cos(a) * d, z: Math.sin(a) * d, y: 0, place: i + 1 }; });
    const spots = SPOTS.map((s) => {
      const a = rad(s.a), fx = -Math.cos(a), fz = -Math.sin(a), x = -fx * s.far, z = -fz * s.far, at = (l, m) => ({ x: x + fz * l + fx * m, z: z - fx * l + fz * m });
      return { ...s, spot: true, hall: 0, a, x, z, y: 0, fx, fz, at, seat: s.seat && at(...s.seat), blocks: s.block.map(([l, m, r]) => ({ ...at(l, m), r })) };
    });
    return { works, spots, blocks: [{ x: 0, z: 0, r: PLAZA.pool }, ...works.slice(1).map((w) => ({ x: w.x, z: w.z, r: SETTING.plinth })), ...spots.flatMap((s) => s.blocks)] };
  }

  /* list = キャラ、best = 広場に飾る上位（1位から順に） */
  function plan(list, { by = 'country', ranks, best = [] } = {}) {
    const sets = [{ key: 'plaza', name: '天空の広場', works: best, plaza: true }, ...rooms(list, by, ranks)];
    let th = -0.6;
    const at = sets.map((_, i) => { // 広場のまわりを、うずまきに回りながら外へ
      if (!i) return [0, 0];
      const r = PLAZA.step + SETTING.pitch * (th + 0.6) / TURN, p = [Math.cos(th) * r, Math.sin(th) * r];
      th += 2 * Math.asin(SETTING.step / 2 / r);
      return p;
    });
    const halls = sets.map((s, i) => {
      const [x, z] = at[i], toward = (j) => Math.atan2(at[j][1] - z, at[j][0] - x);
      const exit = i + 1 < sets.length ? toward(i + 1) : null;
      if (!i) return { i, key: s.key, name: s.name, plaza: true, x, z, y: 0, ring: PLAZA.ring, floor: PLAZA.floor, r: PLAZA.r, entry: (exit ?? 0) + Math.PI, exit, ...square(best, exit ?? 0) };
      const entry = toward(i - 1);
      const { ring, angles } = hang(s.works.length, [entry, ...(exit === null ? [] : [exit])]);
      const y = Math.sin(i * 1.7) * 1.5 + 0.6;
      // 入口から時計まわりに見て回れるように並べる
      const sorted = angles.map((a) => turn(a - entry)).sort((a, b) => a - b).map((a) => a + entry);
      return {
        i, key: s.key, name: s.name, plaza: false, x, z, y, ring, floor: ring + 1.8, r: ring + 4.4, entry, exit,
        blocks: [], spots: [], works: s.works.map((c, k) => ({ c, hall: i, a: sorted[k], x: x + Math.cos(sorted[k]) * ring, z: z + Math.sin(sorted[k]) * ring, y, place: 0 })),
      };
    });
    const bridges = halls.slice(1).map((b, i) => {
      const a = halls[i], len = Math.hypot(b.x - a.x, b.z - a.z);
      return { a: i, b: i + 1, len, from: a.floor - 0.3, to: len - b.floor + 0.3, dx: (b.x - a.x) / len, dz: (b.z - a.z) / len };
    });
    return { by, halls, bridges, works: halls.slice(1).flatMap((h) => h.works) };
  }

  // その場所の床の高さ。歩けない場所なら null
  function floor(p, x, z, wide = false) {
    for (const h of p.halls) {
      const d = Math.hypot(x - h.x, z - h.z);
      if (d < (wide ? h.floor : h.ring + 0.4)) {
        if (!wide && (h.works.some((w) => Math.hypot(x - w.x, z - w.z) < SETTING.plinth) || h.blocks.some((b) => Math.hypot(x - b.x, z - b.z) < b.r))) return null;
        return h.y;
      }
    }
    for (const b of p.bridges) {
      const A = p.halls[b.a], B = p.halls[b.b], s = (x - A.x) * b.dx + (z - A.z) * b.dz, side = Math.abs((x - A.x) * b.dz - (z - A.z) * b.dx);
      if (s < 0 || s > b.len || side > SETTING.bridge) continue;
      return A.y + (B.y - A.y) * Math.max(0, Math.min(1, (s - b.from) / (b.to - b.from)));
    }
    return null;
  }
  // いちばん近い展示室の番号
  function nearest(p, x, z) {
    let best = 0, far = Infinity;
    for (const h of p.halls) { const d = Math.hypot(x - h.x, z - h.z) - h.floor; if (d < far) { far = d; best = h.i; } }
    return best;
  }
  // 広場の噴水や像をよけて、まっすぐな道を曲げる
  function dodge(blocks, a, b, deep = 0) {
    const dx = b.x - a.x, dz = b.z - a.z, len = dx * dx + dz * dz;
    if (deep > 5 || len < 0.01) return [];
    let hit = null, first = 2;
    for (const o of blocks) {
      const t = ((o.x - a.x) * dx + (o.z - a.z) * dz) / len, px = a.x + dx * t - o.x, pz = a.z + dz * t - o.z, d = Math.hypot(px, pz);
      if (t <= 0.02 || t >= 0.98 || d >= o.r + 0.3 || t > first) continue;
      const ux = d > 0.05 ? px / d : -dz / Math.sqrt(len), uz = d > 0.05 ? pz / d : dx / Math.sqrt(len), k = o.r + 1.1;
      hit = { x: o.x + ux * k, z: o.z + uz * k }; first = t;
    }
    return hit ? [...dodge(blocks, a, hit, deep + 1), hit, ...dodge(blocks, hit, b, deep + 1)] : [];
  }
  // 歩く道すじ。橋を1つずつわたる
  function path(p, from, to) {
    const i = nearest(p, from.x, from.z), j = nearest(p, to.x, to.z), out = [{ x: from.x, z: from.z }], way = Math.sign(j - i);
    for (let k = i; k !== j; k += way) {
      const b = p.bridges[way > 0 ? k : k - 1], A = p.halls[b.a], on = (s) => ({ x: A.x + b.dx * s, z: A.z + b.dz * s });
      const inner = [A.plaza ? A.ring - 3 : A.ring * 0.5, b.len - p.halls[b.b].ring * 0.5];
      const s0 = (from.x - A.x) * b.dx + (from.z - A.z) * b.dz, side = Math.abs((from.x - A.x) * b.dz - (from.z - A.z) * b.dx);
      const onBridge = k === i && side <= SETTING.bridge + 0.1 && s0 > inner[0] && s0 < inner[1]; // もう橋の上にいるなら、もどらない
      if (way > 0) { if (!onBridge) out.push(on(inner[0])); out.push(on(inner[1])); } else { if (!onBridge) out.push(on(inner[1])); out.push(on(inner[0])); }
    }
    out.push({ x: to.x, z: to.z });
    const { blocks } = p.halls[0], home = (q) => Math.hypot(q.x, q.z) < PLAZA.floor + 1;
    return out.flatMap((q, k) => (k && home(q) && home(out[k - 1]) ? [...dodge(blocks, out[k - 1], q), q] : [q]));
  }
  const length = (pts) => pts.slice(1).reduce((t, q, i) => t + Math.hypot(q.x - pts[i].x, q.z - pts[i].z), 0);

  return { SETTING, PLAZA, SPOTS, WAYS, rooms, plan, floor, nearest, path, length };
});
