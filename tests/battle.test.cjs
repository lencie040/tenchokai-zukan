// 実行: node --test "tests/*.cjs"
const test = require('node:test');
const assert = require('node:assert/strict');
const Battle = require('../js/battle.js');
const Sheet = require('../js/data.js');

const { csv } = require('../data/snapshot.js');
const list = Sheet.toCharacters(csv);
const chara = (id, stats, skills, elements = []) => ({ id, name: `テスト${id}`, elements, skills: skills || {}, stats: { hp: 60, atk: 60, def: 60, com: 60, spd: 60, int: 60, ...stats } });
const rate = (a, b, options) => Battle.predict(a, b, options).rate;
const pairs = list.flatMap((a) => list.filter((b) => b.id > a.id).map((b) => [a, b]));

test('属性の倍率はゲームと同じ（攻撃に乗るのは1つ目の属性だけ）', () => {
  const near = (got, want) => assert.ok(Math.abs(got - want) < 1e-9, `${got} ≠ ${want}`);
  near(Battle.element(['氷', '飛'], ['電', '草']), 1.5);
  near(Battle.element(['電', '草'], ['氷', '飛']), 1.5);
  near(Battle.element(['草'], ['電', '水']), 2.25);
  near(Battle.element(['光', '飛'], ['闇', '飛']), 1.5);
  near(Battle.element(['飛', '氷'], ['飛']), 0.85);
  near(Battle.element(['闇'], ['草']), 1);
  near(Battle.element([], ['草']), 1);
  near(Battle.element(['岩'], ['砂']), 1); // まだ知らない属性
});

test('左右を入れ替えても、何度計算しても、同じ予想になる', () => {
  for (const [a, b] of pairs) {
    const one = Battle.predict(a, b, { fights: 200 }), two = Battle.predict(b, a, { fights: 200 });
    assert.ok(Math.abs(one.rate + two.rate - 1) < 1e-9);
    assert.equal(one.rate, rate(a, b, { fights: 200 }));
    const x = one.replay(), y = two.replay();
    assert.equal(x.t, y.t);
    if (one.rate !== 0.5) assert.deepEqual(x.curve.at(-1), [y.curve.at(-1)[0], y.curve.at(-1)[2], y.curve.at(-1)[1]]);
  }
});

test('同じ強さなら五分五分になる', () => {
  const kit = { active: '「弾」前方12mに威力40の弾を1つ放つ', special: '「しびれ」前方10mの敵を2秒スタンさせる' };
  assert.ok(Math.abs(rate(chara(1, {}), chara(2, {})) - 0.5) < 0.06);
  assert.ok(Math.abs(rate(chara(1, {}, kit), chara(2, {}, kit)) - 0.5) < 0.06);
});

test('ステータスが上がれば勝ちやすくなり、コミュ力は1対1では関係ない', () => {
  const kit = { active: '「弾」前方12mに威力40の弾を1つ放つ' }, foe = chara(2, {}, kit), base = rate(chara(1, {}, kit), foe);
  for (const k of ['hp', 'atk', 'def', 'spd', 'int']) assert.ok(rate(chara(1, { [k]: 110 }, kit), foe) > base + 0.03, k);
  assert.equal(rate(chara(1, { com: 200 }, kit), foe), base);
});

test('得意な属性なら勝ちやすく、同じ属性なら受けるダメージが減る', () => {
  const plain = rate(chara(1, {}), chara(2, {}));
  assert.ok(rate(chara(1, {}, {}, ['火']), chara(2, {}, {}, ['草'])) > plain + 0.15);
  assert.ok(rate(chara(1, {}, {}, ['草']), chara(2, {}, {}, ['草', '火'])) < plain); // 0.85倍の攻撃しかできない
  assert.equal(rate(chara(1, {}, {}, ['火']), chara(2, {}, {}, ['草']), { even: [true, false] }), plain); // 相性だけを外した計算
});

test('スキルは、書かれたとおりに効く', () => {
  const foe = chara(2, {}, { active: '「しびれ」前方10mの敵を3秒スタンさせる' }), alone = rate(chara(1, {}), foe);
  assert.ok(rate(chara(1, {}, { passive: '「平気」スタンを受けない' }), foe) > alone + 0.15, 'スタンを受けない');
  assert.ok(rate(chara(1, {}, { passive: '「平気」暗闇を受けない' }), foe) === alone, 'ちがう効果は防げない');
  const other = chara(2, {}), base = rate(chara(1, {}), other);
  for (const [name, skills] of Object.entries({
    威力: { active: '「弾」前方12mに威力40の弾を1つ放つ' }, 回復: { active: '「癒」自身のHPを80回復' }, 吸収: { passive: '「吸血」与えたダメージの30%を回復' },
    かたさ: { passive: '「甲羅」防御力が1.5倍になる' }, 軽減: { active: '「鉄壁」6秒間、被ダメージを50%軽減' }, 盾: { active: '「盾」100のシールドを獲得' },
    無敵: { active: '「浮」2秒間ダメージを受けない' }, 復活: { passive: '「不屈」倒れたとき、HP30%で復活する' }, 逆境: { passive: '「逆境」HPが50%以下のとき攻撃力が2倍になる' },
    反撃: { passive: '「おかえし」攻撃を受けた時、威力20の弾を1つ放つ' }, 再生: { passive: '「泉」自身のHPを毎秒8回復' }, 速さ: { active: '「加速」10秒間、攻撃速度が1.5倍になる' },
  })) assert.ok(rate(chara(1, {}, skills), other) > base + 0.05, name);
});

test('スペシャルをきっかけに出るパッシブは、スペシャルのときだけ効く', () => {
  const bang = '「弾」前方12mに威力40の弾を1つ放つ', pray = '「祈り」スペシャルスキル発動時、最大HPの1/3回復', foe = chara(3, {});
  assert.ok(rate(chara(1, {}, { special: bang, passive: pray }), foe) > rate(chara(1, {}, { special: bang }), foe));
  assert.equal(rate(chara(1, {}, { active: bang, passive: pray }), foe), rate(chara(1, {}, { active: bang }), foe));
  assert.ok(rate(chara(1, {}, { passive: '「泉」攻撃ヒット時、自身のHPを3秒の間、毎秒7ずつ回復する' }), foe) > rate(chara(1, {}), foe) + 0.05);
});

test('時間をかけて落ちる攻撃は、そのぶん遅れて当たる', () => {
  const lines = Battle.predict(chara(1, {}, { special: '「隕石」30m先に隕石を5秒かけて落とす。当たった敵は威力99のダメージ' }), chara(2, { hp: 200 }), { fights: 50 }).replay().lines;
  const first = lines.find((l) => l.key === 'special' && l.hits);
  assert.ok(first.at - first.t >= 4.9 && first.at - first.t <= 5.2, `${first.at - first.t}秒`);
});

test('専用武器は、手に入れた数だけ使える', () => {
  const weapon = '「大砲」前方15mへ威力50の弾を1つ放つ', foe = chara(2, { hp: 200 });
  const lines = Battle.predict(chara(1, {}, { special: '「補給」専用武器「大砲」を2つ手にいれる', weapon }), foe, { fights: 50 }).replay().lines;
  const uses = (key) => lines.filter((l) => l.key === key).length;
  assert.ok(uses('special') >= 1);
  assert.ok(uses('weapon') <= uses('special') * 2 && uses('weapon') >= uses('special') * 2 - 2, `${uses('special')}回の補給で${uses('weapon')}回`);
});

test('いまのキャラどうしの戦いは、どれも決着がついて、ようすを見られる', () => {
  for (const [a, b] of pairs) {
    const r = Battle.predict(a, b, { fights: 200 }), p = r.replay();
    assert.ok(r.rate >= 0 && r.rate <= 1);
    assert.ok(r.all.every((f) => f.t >= 0 && f.t <= Battle.DUEL.time && f.rest >= 0 && f.rest <= 1));
    assert.equal(p.win, r.rate >= 0.5 ? 0 : 1);
    assert.ok(p.curve.every(([t, x, y]) => t >= 0 && x >= 0 && x <= 1 && y >= 0 && y <= 1));
    if (!p.over) assert.equal(p.curve.at(-1)[2 - p.win], 0, '負けたほうのHPは0で終わる');
    assert.ok(p.lines.every((l) => !l.shots || l.hits + l.miss <= l.shots));
  }
});

test('決め手は、抜くと勝率が下がるものから分かる', () => {
  const strong = chara(1, { hp: 60 }, { active: '「必殺」前方12mに威力90の弾を1つ放つ' }, ['火']), foe = chara(2, { hp: 90 }, {}, ['草']);
  const r = Battle.predict(strong, foe), list = Battle.factors(strong, foe, r).map((f) => ({ ...f, now: f.measure() }));
  const skill = list.find((f) => f.who === 0 && f.kind === 'skill'), el = list.find((f) => f.who === 0 && f.kind === 'element'), hp = list.find((f) => f.who === 1 && f.key === 'hp');
  assert.ok(skill.now < skill.was - 0.1);
  assert.ok(el.now < el.was - 0.1);
  assert.ok(Math.abs(hp.was - (1 - r.rate)) < 1e-9 && hp.now < hp.was);
  assert.ok(list.every((f) => f.now >= 0 && f.now <= 1));
});

test('数値がそろっていないキャラは予想しない', () => {
  assert.equal(Battle.predict(chara(1, { hp: null }), chara(2, {})), null);
  assert.equal(Battle.predict(chara(3, {}), chara(2, { atk: undefined })), null);
});

test('どんなスキル文が来ても、止まらずに予想できる', () => {
  const texts = ['「なぞ」よくわからないことがおきる', '-', '「無限」攻撃ヒット時、威力10の追加ダメージ', '「連鎖」攻撃を受けた時、威力10の弾を3つ放つ', '「全部」威力10の弾を5つ放ち、自身のHPを10%回復し、敵を1秒凍結させる',
    '「転移」前方へ10m瞬間移動する', '「遠出」後方へ30m跳ぶ', '「毒霧」前方6mに毒をまき、5秒間毎秒8ダメージを与える', '「永遠」ダメージを受けない', '「ため」5秒溜めてから、前方3mに威力60の斬撃を放つ。自身は3秒間硬直する。', '「連射」攻撃速度が3倍になる', '「補給」専用武器を3つ手にいれる'];
  for (const t of texts) for (const key of ['active', 'passive', 'special', 'weapon']) {
    const r = Battle.predict(chara(1, {}, { [key]: t }), chara(2, {}, { [key]: t }), { fights: 20 });
    assert.ok(Number.isFinite(r.rate) && r.replay().curve.length > 1, `${key} ${t}`);
  }
});

test('特殊属性の復活と、扇形の弾幕・つめて離れる技が、戦いに反映される', () => {
  const kit = { active: '「弾」前方12mに威力40の弾を1つ放つ' }, foe = chara(2, {}, kit), base = rate(chara(1, {}, kit), foe);
  const holy = { ...kit, aura: '「聖夜」戦闘開始時、自身に復活予約(100%)を付与する(CT50s)' };
  assert.ok(rate(chara(1, {}, holy), foe) > base + 0.3);
  const show = Battle.predict(chara(1, {}, holy), chara(2, { atk: 200 }, kit)).replay();
  assert.ok(show.lines.filter((l) => l.key === 'revive').length <= 1); // 1戦に1回だけ
  const fan = (width) => ({ active: `「扇」前方25m(扇形-横幅${width}m)へ威力30の弾幕を計10発放つ` });
  assert.ok(rate(chara(1, {}, fan(4)), chara(2, { hp: 200 })) >= rate(chara(1, {}, fan(40)), chara(2, { hp: 200 }))); // 広がるほど、1体には当たりにくい
  const move = Battle.prepare(chara(1, {}, { active: '「往復」前方25mへ突進し、当たった敵は威力30のダメージ。その後、後方へ25mジャンプ' }), foe);
  const gaps = [];
  Battle.fight(move, Battle.prepare(foe, chara(1, {})), 7919, (e) => { if (e.type === 'hp') gaps.push(e.gap); });
  assert.ok(Math.max(...gaps) > 20); // 離れてから、また近づく
});

test('受けたダメージを返す。射程の長い攻撃は返せず、返されて倒れることもある', () => {
  const mirror = (m) => ({ passive: `「返」攻撃を受けた時、相手からの攻撃を受けたスキルの射程距離が${m}m以下なら受けたダメージの100%を相手に即座に与える` });
  const foe = chara(2, {}), base = rate(chara(1, {}), foe);
  assert.ok(rate(chara(1, {}, mirror(10)), foe) > base + 0.3);
  assert.equal(rate(chara(1, {}, mirror(5)), foe), base); // 通常攻撃は射程10m
  const wall = chara(1, { hp: 300, atk: 0, spd: 0 }, mirror(10)), glass = chara(2, { hp: 0, atk: 300, def: 0 });
  assert.ok(rate(wall, glass) > 0.9);
  const show = Battle.predict(chara(1, { hp: 200 }, { special: '「極」前回、相手からの攻撃を受けたスキルの射程距離が15m以下なら受けたダメージの100%を相手に即座に与える' }), foe).replay();
  assert.ok(show.lines.some((l) => l.key === 'special' && l.damage > 0));
});

test('壁は相手を止め、広いほど長い。だんだん上がる移動速度も効く', () => {
  const wall = (w) => ({ active: `「壁」前方12mに横幅${w}mの電気の壁を作り出す。電気の壁は10秒間持続する。` }), foe = chara(2, {}), base = rate(chara(1, {}), foe);
  assert.ok(rate(chara(1, {}, wall(10)), foe) > base);
  assert.ok(rate(chara(1, {}, wall(30)), foe) > rate(chara(1, {}, wall(10)), foe));
  const show = Battle.predict(chara(1, {}, wall(10)), foe).replay();
  assert.ok(show.lines.some((l) => l.key === 'active' && l.wall > 0.5 && l.wall < 2));
  const up = { ...wall(10), passive: '「速」アクティブスキルを打つたび移動速度バフを手にいれる。スタックは*1.1,*1.2,...*1.5まで。10秒間アクティブスキルを撃たないと1段階減る。' };
  const shooter = chara(2, { atk: 100 }, { active: '「弾」前方12mに威力60の弾を1つ放つ' });
  assert.ok(rate(chara(1, { spd: 200 }, up), shooter) > rate(chara(1, { spd: 200 }, wall(10)), shooter));
});

test('毒は1秒ごとに効き、フィールドは壊れたときに中の敵へ当たる', () => {
  const spray = { active: '「霧」前方10mにスプレーを噴射する。当たった敵は7秒の間、毒状態になる。' }, foe = chara(2, { hp: 200, atk: 0 }), base = rate(chara(1, {}), chara(2, {}));
  assert.ok(rate(chara(1, {}, spray), chara(2, {})) > base + 0.1);
  const show = Battle.predict(chara(1, {}, spray), foe).replay(), poisoned = show.lines.filter((l) => l.key === 'active' && !l.miss);
  assert.ok(poisoned.some((l) => l.hits >= 6 && l.hits <= 14 && l.damage > 0));
  const field = { special: '「庭」半径15mのフィールドを展開する。15秒後、フィールドは壊れるが、フィールドの中に居た敵に威力99のダメージ' };
  const burst = Battle.predict(chara(1, {}, field), foe).replay().lines.find((l) => l.key === 'special' && l.hits);
  assert.ok(burst.at - burst.t >= 14.9 && burst.damage > 0);
});
