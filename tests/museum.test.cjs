// 天空ミュージアムの建物の決まり
const test = require('node:test');
const assert = require('node:assert/strict');
const Museum = require('../js/museum.js');
const Sheet = require('../js/data.js');
const list = Sheet.toCharacters(require('../data/snapshot.js').csv);
const crowd = (n) => Array.from({ length: n }, (_, i) => ({ id: i + 1, country: `国${(i * i) % 9}`, elements: [['火', '水', '氷'][i % 3]], rank: ['S', 'A', 'Z'][i % 3] }));
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

test('シートの「キャラ説明」を読む', () => {
  const [a, b] = Sheet.toCharacters('キャラID,キャラ名,キャラ説明\n1,甲,"空の、城のお姫様。\n二行め"\n2,乙,');
  assert.equal(a.about, '空の、城のお姫様。\n二行め');
  assert.equal(b.about, '');
  assert.equal(Sheet.toCharacters('キャラID,キャラ名\n1,甲')[0].about, ''); // 列が無くても読める
});

test('どの分け方でも、全員を1回ずつ飾る', () => {
  for (const chars of [list, crowd(1), crowd(7), crowd(200), crowd(600)]) for (const by of Object.keys(Museum.WAYS)) {
    const p = Museum.plan(chars, { by, best: chars.slice(0, 3) });
    assert.deepEqual(p.works.map((w) => w.c.id).sort((a, b) => a - b), chars.map((c) => c.id));
    assert.ok(p.halls.every((h) => h.works.length <= Museum.SETTING.room));
  }
});

test('国ごとの部屋は人数で分かれ、ランクは強い順に並ぶ', () => {
  const many = Array.from({ length: 13 }, (_, i) => ({ id: i + 1, country: 'レー国', elements: [], rank: i % 2 ? 'Z' : 'D' }));
  assert.deepEqual(Museum.rooms(many, 'country').map((r) => [r.name, r.works.length]), [['レー国の間 その1', 4], ['レー国の間 その2', 5], ['レー国の間 その3', 4]]);
  assert.deepEqual(Museum.rooms(many, 'rank', ['Z', 'D']).map((r) => r.key), ['Z', 'D', 'D']);
  assert.deepEqual(Museum.rooms(many, 'no').map((r) => r.name), ['第1展示室', '第2展示室', '第3展示室']);
});

test('作品どうしも島どうしも重ならず、出入り口をふさがない', () => {
  for (const n of [1, 2, 5, 6, 14, 60, 300]) {
    const p = Museum.plan(crowd(n), { best: crowd(3) });
    for (const h of p.halls) {
      for (const [i, a] of h.works.entries()) for (const b of h.works.slice(i + 1)) assert.ok(far(a, b) > 3.4, `${n}人 作品の間が${far(a, b)}`);
      for (const w of h.works) for (const g of [h.entry, h.exit]) if (g !== null) assert.ok(Math.hypot(h.x + Math.cos(g) * h.ring - w.x, h.z + Math.sin(g) * h.ring - w.z) > 3, `${n}人 出入り口`);
      for (const o of p.halls.slice(h.i + 1)) assert.ok(far(h, o) > h.r + o.r + 4, `${n}人 島${h.i}と${o.i}が${far(h, o) - h.r - o.r}`);
    }
  }
});

test('入口からすべての作品の前まで、床の上だけを歩いて行ける', () => {
  for (const n of [1, 14, 90]) {
    const p = Museum.plan(crowd(n), { best: crowd(3) }), start = { x: Math.cos(p.halls[0].entry) * 17.5, z: Math.sin(p.halls[0].entry) * 17.5 };
    for (const w of p.works) {
      const h = p.halls[w.hall], pts = Museum.path(p, start, { x: h.x + (w.x - h.x) * 0.4, z: h.z + (w.z - h.z) * 0.4 });
      let old = null;
      for (let i = 1; i < pts.length; i++) for (let t = 0; t <= 1; t += 0.05) {
        const y = Museum.floor(p, pts[i - 1].x + (pts[i].x - pts[i - 1].x) * t, pts[i - 1].z + (pts[i].z - pts[i - 1].z) * t);
        assert.notEqual(y, null, `${n}人 ${w.c.id}番への道に床がない`);
        if (old !== null) assert.ok(Math.abs(y - old) < 0.75, '床に段がある');
        old = y;
      }
    }
  }
});

test('橋の上から先へ進むとき、いちどもどらない', () => {
  const p = Museum.plan(crowd(14)), b = p.bridges[1], A = p.halls[b.a], mid = { x: A.x + b.dx * b.len / 2, z: A.z + b.dz * b.len / 2 }, goal = p.halls[2];
  const back = p.halls[1];
  for (const to of [goal, back]) assert.ok(Museum.length(Museum.path(p, mid, to)) < b.len / 2 + 0.01);
});

test('床の外と台の上には立てない', () => {
  const p = Museum.plan(crowd(14)), w = p.works[0];
  assert.equal(Museum.floor(p, 9999, 0), null);
  assert.equal(Museum.floor(p, w.x, w.z), null);
  assert.equal(Museum.floor(p, p.halls[1].x, p.halls[1].z), p.halls[1].y);
});

test('広場では、施設も像もふさがらず、どこからどこへでも、よけて歩いて行ける', () => {
  const p = Museum.plan(crowd(14), { best: crowd(3) }), home = p.halls[0];
  const goals = [...home.spots.map((s) => ({ key: s.key, x: s.x + s.fx * s.look, z: s.z + s.fz * s.look })), ...home.spots.filter((s) => s.seat).map((s) => ({ key: '席', x: s.seat.x + s.fx * 1.9, z: s.seat.z + s.fz * 1.9 })),
    ...home.works.map((w) => { const d = w.place === 1 ? 7 : 5; return { key: `${w.place}位`, x: w.x - Math.cos(w.a) * d, z: w.z - Math.sin(w.a) * d }; }),
    { key: '入口', x: Math.cos(home.entry) * 17.5, z: Math.sin(home.entry) * 17.5 }, { key: '橋', x: Math.cos(home.exit) * 17.5, z: Math.sin(home.exit) * 17.5 }];
  for (const a of goals) for (const b of goals) {
    const pts = Museum.path(p, a, b);
    for (let i = 1; i < pts.length; i++) for (let t = 0; t <= 1; t += 0.04) assert.notEqual(Museum.floor(p, pts[i - 1].x + (pts[i].x - pts[i - 1].x) * t, pts[i - 1].z + (pts[i].z - pts[i - 1].z) * t), null, `${a.key}→${b.key}`);
    assert.ok(Museum.length(pts) < far(a, b) * 1.75 + 3, `${a.key}→${b.key} 遠まわり`);
  }
});
