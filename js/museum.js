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

  /* list = キャラ、best = 広場に飾る上位（1位から順に） */
  function plan(list, { by = 'country', ranks, best = [] } = {}) {
    const sets = [{ key: 'plaza', name: '天空の広場', works: best, plaza: true }, ...rooms(list, by, ranks)];
    let th = -0.6;
    const at = sets.map((_, i) => { // 広場のまわりを、うずまきに回りながら外へ
      if (!i) return [0, 0];
      const r = SETTING.step + SETTING.pitch * (th + 0.6) / TURN, p = [Math.cos(th) * r, Math.sin(th) * r];
      th += 2 * Math.asin(SETTING.step / 2 / r) * 1.0;
      return p;
    });
    const halls = sets.map((s, i) => {
      const [x, z] = at[i], toward = (j) => Math.atan2(at[j][1] - z, at[j][0] - x);
      const exit = i + 1 < sets.length ? toward(i + 1) : null;
      const entry = i ? toward(i - 1) : (exit ?? 0) + 1.9; // 広場の入口は、さいしょの橋の横
      const { ring, angles } = hang(s.works.length, [entry, ...(exit === null ? [] : [exit])]);
      const y = i ? Math.sin(i * 1.7) * 1.5 + 0.6 : 0;
      let order = s.works;
      if (s.plaza && order.length === 3) order = [order[1], order[0], order[2]]; // 1位をまん中に
      // 入口から時計まわりに見て回れるように並べる
      const sorted = angles.map((a) => turn(a - entry)).sort((a, b) => a - b).map((a) => a + entry);
      return {
        i, key: s.key, name: s.name, plaza: !!s.plaza, x, z, y, ring, floor: ring + 1.8, r: ring + 4.4, entry, exit,
        works: order.map((c, k) => ({ c, hall: i, a: sorted[k], x: x + Math.cos(sorted[k]) * ring, z: z + Math.sin(sorted[k]) * ring, y, place: s.plaza ? best.indexOf(c) + 1 : 0 })),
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
        if (!wide && h.works.some((w) => Math.hypot(x - w.x, z - w.z) < SETTING.plinth)) return null;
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
  // 歩く道すじ。橋を1つずつわたる
  function path(p, from, to) {
    const i = nearest(p, from.x, from.z), j = nearest(p, to.x, to.z), out = [{ x: from.x, z: from.z }], way = Math.sign(j - i);
    for (let k = i; k !== j; k += way) {
      const b = p.bridges[way > 0 ? k : k - 1], A = p.halls[b.a], on = (s) => ({ x: A.x + b.dx * s, z: A.z + b.dz * s });
      const inner = [A.ring * 0.5, b.len - p.halls[b.b].ring * 0.5];
      const s0 = (from.x - A.x) * b.dx + (from.z - A.z) * b.dz, side = Math.abs((from.x - A.x) * b.dz - (from.z - A.z) * b.dx);
      const onBridge = k === i && side <= SETTING.bridge + 0.1 && s0 > inner[0] && s0 < inner[1]; // もう橋の上にいるなら、もどらない
      if (way > 0) { if (!onBridge) out.push(on(inner[0])); out.push(on(inner[1])); } else { if (!onBridge) out.push(on(inner[1])); out.push(on(inner[0])); }
    }
    out.push({ x: to.x, z: to.z });
    return out;
  }
  const length = (pts) => pts.slice(1).reduce((t, q, i) => t + Math.hypot(q.x - pts[i].x, q.z - pts[i].z), 0);

  return { SETTING, WAYS, rooms, plan, floor, nearest, path, length };
});
