const test = require('node:test');
const assert = require('node:assert');
const Island = require('../js/island.js');
const Satei = require('../js/satei.js');
const { toCharacters } = require('../js/data.js');

const list = toCharacters(require('../data/snapshot.js').csv);
const by = (name) => list.find((c) => c.name === name);
const [first] = Island.STAGES;
const stats = { hp: 100, atk: 100, def: 100, spd: 100, int: 100, com: 100 };
const make = (skills, more) => ({ id: 900, name: 'ためし', elements: ['水'], cost: 3, stats, skills, ...more });
// 敵を1体だけ置いた、静かな島
const quiet = (c, foes = 1) => {
  const g = Island.create({ team: [c], stage: { ...first, waves: [[['kumopoko', foes]]] }, seed: 4 });
  g.sp = 90; g.call(0);
  return g;
};
const until = (g, type, sec = 60) => {
  for (let t = 0; t < sec; t += 0.1) { g.step(0.1); const e = g.events.find((x) => x.type === type); if (e) return e; }
  return null;
};

test('シートのキャラは、みんなそのまま戦える', () => {
  for (const c of list) {
    const p = Island.prepare(c);
    assert.ok(p, `${c.name} が出られない`);
    assert.ok(p.active && p.special, `${c.name} の技が足りない`);
    assert.ok(p.cost >= 5 && p.cost <= Island.PLAY.spMax[0], `${c.name} を呼べない`);
  }
});

test('数値がないキャラは出られないが、止まらない', () => {
  const g = Island.create({ team: [make({}, { stats: { ...stats, hp: null } })], stage: first });
  assert.equal(g.call(0), false);
  g.step(5);
  assert.equal(g.units.length, 0);
});

test('同じ種なら、同じ結果になる', () => {
  const run = () => { const g = Island.rehearse(list.slice(0, 4), first, { seed: 9 }); return [g.t, g.kills, g.light, g.sp]; };
  assert.deepEqual(run(), run());
});

test('だれも呼ばないと、灯台の灯が消える', () => {
  const g = Island.create({ team: list.slice(0, 3), stage: first });
  g.step(400);
  assert.equal(g.over.win, false);
  assert.equal(g.over.stars, 0);
});

test('SPが足りないと呼べず、呼ぶとコストのぶん減る', () => {
  const c = by('シェリア'), g = Island.create({ team: [c], stage: first }), { cost } = g.cards[0].p;
  g.sp = cost - 1;
  assert.equal(g.call(0), false);
  g.sp = cost;
  assert.equal(g.call(0), true);
  assert.equal(g.sp, 0);
  assert.equal(g.call(0), false, '同じキャラは2体出せない');
});

test('灯力アップで、SPのたまる速さと上限が増える', () => {
  const g = Island.create({ team: list.slice(0, 1), stage: first }), before = [g.spRate(), g.spMax()];
  g.sp = 90;
  assert.ok(g.brighten());
  assert.ok(g.spRate() > before[0] && g.spMax() > before[1]);
});

test('はげますと、回復して最大HPも増える', () => {
  const g = quiet(make({})), u = g.units[0], max = g.maxHp(u);
  g.sp = 90; u.hp = 10;
  assert.ok(g.cheer(0));
  assert.ok(g.maxHp(u) > max && u.hp > 10);
});

test('下がらせると休める場所まで戻って回復する', () => {
  const g = quiet(make({})), u = g.units[0];
  g.step(3); u.hp = 50; u.x = 20;
  g.turn(0, 'back'); g.step(8);
  assert.ok(u.x < Island.PLAY.camp && u.hp > 50);
});

test('毒は、当てたあとも1秒ごとに効く', () => {
  const g = quiet(make({ active: '範囲30m先の敵を5秒間毒状態にする' }));
  g.foes.forEach((f) => { f.hp = f.maxHp = 9999; });
  for (let t = 0; t < 30; t += 0.1) { g.step(0.1); g.foes.forEach((f) => { f.hp = 9999; }); }
  assert.ok(g.events.filter((e) => e.kind === 'venom').length >= 5);
});

test('スタンさせると、敵が止まる。ボスには短い', () => {
  const stop = (key) => {
    const g = Island.create({ team: [make({ active: '30m先までの敵を4秒間スタンさせる' })], stage: { ...first, waves: [[[key, 1]]] } });
    g.sp = 90; g.call(0);
    return until(g, 'stop')?.v;
  };
  assert.equal(stop('kumopoko'), 4);
  assert.ok(stop('oogumo') < 2);
});

test('壁は、敵を1回だけ足止めする', () => {
  const reach = (skills) => {
    const g = quiet(make(skills, { stats: { ...stats, atk: 0 } }));
    g.turn(0, 'back');
    g.step(4);
    if (skills.special) { g.walls.push({ x: 30, e: Satei.readSkill(skills.special).effects, end: g.t + 60, id: 1, held: new Set() }); }
    g.step(14);
    return g.foes[0].x;
  };
  assert.ok(reach({ special: '高さ5m横10mの壁を10秒間設置する' }) > reach({}));
});

test('復活の予約があると、1回だけ起きあがる', () => {
  const g = Island.create({ team: [by('フルリーア')], stage: first });
  g.sp = 90; g.call(0);
  const u = g.units[0];
  u.revive = 0.3; u.hp = 0.001; u.x = 30; u.safe = 0; u.next = 1e9; u.ready.active = 1e9;
  assert.ok(until(g, 'revive', 60));
});

test('大技は予告があり、下がればよけられる', () => {
  const boss = { ...first, lv: 1, waves: [[['oogumo', 1]]] };
  const run = (dodge) => {
    const g = Island.create({ team: [make({}, { stats: { ...stats, hp: 9999, atk: 0 } })], stage: boss });
    g.sp = 90; g.call(0);
    while (!g.zones.length && g.t < 90) g.step(0.1);
    assert.ok(g.zones[0].at - g.t > 1.5);
    const u = g.units[0], hp = u.hp;
    if (dodge) u.x = g.zones[0].x0 - 1, g.turn(0, 'back');
    while (g.zones.length) g.step(0.1);
    return hp - u.hp;
  };
  assert.ok(run(true) < run(false));
});

test('連れていないキャラが、助けに来る', () => {
  const g = Island.create({ team: [make({}, { stats: { ...stats, atk: 0, def: 999 } })], roster: list, stage: { ...first, waves: [[['shogolem', 3]]] } });
  g.sp = 90; g.call(0);
  assert.ok(until(g, 'help', 80));
});

test('おまかせ編成は、コストと人数を守る', () => {
  for (const st of [...Island.STAGES, Island.ENDLESS]) {
    const team = Island.suggest(list, st);
    assert.ok(team.length && team.length <= Island.PLAY.team && Island.teamCost(team) <= st.cap, st.name);
    assert.equal(new Set(team).size, team.length);
  }
  const keep = by('もちのー');
  assert.ok(Island.suggest(list, first, [keep]).includes(keep));
});

test('難しさ：最初の島は何もしなくても守れて、どの島もうまくやれば守れる', () => {
  const lazy = Island.create({ team: Island.suggest(list, first), stage: first });
  while (!lazy.over && lazy.t < 600) { lazy.step(0.2); lazy.cards.forEach((c, i) => lazy.call(i)); }
  assert.ok(lazy.over.win);
  for (const st of Island.STAGES) {
    const team = Island.suggest(list, st);
    assert.ok([1, 2, 3, 4].some((seed) => Island.rehearse(team, st, { roster: list, seed, dodge: true }).over?.win), st.name);
  }
});

test('はてしない空は、いつか必ず終わる', () => {
  const g = Island.rehearse(Island.suggest(list, Island.ENDLESS), Island.ENDLESS, { roster: list, dodge: true, limit: 3000 });
  assert.ok(g.over && !g.over.win && g.wave > 5);
});
