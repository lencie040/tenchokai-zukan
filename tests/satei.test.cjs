// 実行: node --test "tests/*.cjs"
const test = require('node:test');
const assert = require('node:assert/strict');
const Satei = require('../js/satei.js');
const Sheet = require('../js/data.js');

const { csv } = require('../data/snapshot.js');
const list = Sheet.toCharacters(csv); // いまのシートの控え。数値は変わるので、ここでは決まりごとだけを確かめる
const read = (text) => Satei.readSkill(text).effects;
const has = (text, want) => {
  const got = read(text);
  for (const [k, v] of Object.entries(want)) assert.deepEqual(got[k], v, `${text} の ${k}: ${JSON.stringify(got)}`);
};
const chara = (stats, skills) => ({ stats: { hp: 50, atk: 50, def: 50, com: 50, spd: 50, int: 0, ...stats }, skills });
const line = (c, part, from) => Satei.assess(c).lines.find((l) => l.part === part && l.from === from)?.value ?? 0;
const near = (got, want, note) => assert.ok(Math.abs(got - want) <= 1, `${note || ''} ${got} ≠ ${want}`);

test('2026年12月22日の6体のスキル文を正しく読む', () => {
  has('「ふえぇぇぇ」前方20mへ威力30の弾幕を放ち、後方へ9mジャンプ', { power: 30, hits: 3, range: 20, travel: 9 });
  has('「はわわ...」攻撃ヒット時、自身のHPを即座に30回復', { heal: 30, healWhen: 'hit' });
  has('「なのです！」専用武器「なにするのです！？」を1つ手にいれる', { grant: 1, power: undefined });
  has('「なにするのです！？」移動速度1.7倍と復活予約(30%)を付与するフィールドを展開する', { speed: 1.7, revive: 0.3, chance: undefined });
  has('「301」威力20の雷を前方10mに2秒間放つ。自身は2秒間硬直する。', { power: 20, hits: 5, range: 10, selfLock: 2, control: undefined });
  has('「ネメシス」アクティブスキル発動時、30%の確率でもう一回発動する', { again: 0.3, chance: undefined });
  has('「ホライゾン」前方4m(扇形-横幅3m)の相手を2秒スタンさせる', { control: 2, controlName: 'スタン', range: 4 });
  has('「暗がりの城」自身の周囲7mの敵に暗闇デバフを4秒間付与する', { control: 4, controlName: '暗闇', range: 7 });
  has('「真宵の深度」アクティブスキルを打つたび攻撃力バフを手にいれる。スタックは*1.1,*1.2,...*1.5まで。10秒間アクティブスキルを撃たないと1段階減る。', { attack: 1.3, lasts: undefined });
  has('「御伽噺の闇」前方13mへ威力40の大きな弾幕を4つ放つ', { power: 40, hits: 4, range: 13 });
  has('「おきみこ」前方15mへ突進し、当たった敵は威力15のダメージ', { power: 15, hits: 1, range: 15, travel: 15 });
  has('「ごみごーみ」資源を入手すると自身のHPを即座に45回復', { heal: 45, healWhen: 'once' });
  has('「浮黄身」宙に2秒間浮く。浮いている間はダメージを受けない。妨害効果はそのまま受ける。', { immune: 2, resist: undefined, heal: undefined, when: undefined });
  has('「しゅっぱーつ！」前方50mへ夢の列車を発進させる。当たった敵は威力80のダメージ', { power: 80, range: 50, travel: undefined });
  has('「ふあぁぁ...」一部のデバフ(現状はスタンのみ)を受けない', { resist: 'スタン', control: undefined, immune: undefined });
  has('「ポッポー！」夢の列車へ搭乗し、50m先まで発進させる。当たった敵は威力120のダメージ', { power: 120, range: 50, travel: 50 });
  has('「ﾋｬｲｯ」自身のHPを5秒の間、毎秒即座に5ずつ回復する', { heal: 5, healWhen: 'second', lasts: 5 });
  has('「ｳﾆｬｯ」攻撃を受けた時、7秒の間自身に防御力バフ(1.5倍,スタックなし)をかける', { armor: 1.5, lasts: 7, when: 'damage' });
  has('「ｷﾞｬｯ」2秒の間光を溜めチャージし、自身の20m先に半径7mの威力99の光の球を落とす。', { power: 99, hits: 1, range: 20, charge: 2 });
});

test('2026年12月23日に増えた2体のスキル文を正しく読む', () => {
  has('「レンシェー♪」自身の周囲5mの敵をスタン(2秒)させ、後方へ20mジャンプ', { control: 2, controlName: 'スタン', range: 5, travel: 20, go: 'back' });
  has('「レシェ？」スペシャルスキル発動時、25%の確率で自身のHPを最大HPの1/3回復', { heal: 33.3333, healRate: true, healWhen: 'use', when: 'special', chance: 0.25 });
  has('「ひどいレシェ...！」2秒間木のハンマーの力を貯めチャージし、自身から5m先までに威力50のダメージ', { power: 50, hits: 1, range: 5, charge: 2 });
  has('「おんににーに」2秒間力を溜めチャージし、自身の17m先に半径9mの威力30の氷の球を落とす。', { power: 30, hits: 1, range: 17, charge: 2 });
  has('「あんにょ」攻撃ヒット時、自身のHPを3秒の間、毎秒即座に7ずつ回復する', { heal: 7, healRate: undefined, healWhen: 'second', lasts: 3, when: 'hit' });
  has('「だおんに」2.5秒間力を溜めチャージし、自身の13m先に半径12mの威力75の氷の球を落とす。', { power: 75, hits: 1, range: 13, charge: 2.5 });
});

test('フィレイシェーのスキル文を正しく読む', () => {
  has('「くらいなさい！」お菓子の双剣で斬る。前方5mに威力50のダメージ', { power: 50, hits: 1, range: 5, delay: undefined });
  has('「いくわよ！」常時攻撃力1.3倍', { attack: 1.3, lasts: undefined, when: undefined });
  has('「わたしが世界を守るの！」半径25mの大きなチョコの隕石を自身から30m先に5秒かけて落とす。当たった敵は威力99のダメージ', { power: 99, hits: 1, range: 30, delay: 5, charge: undefined, travel: undefined });
});

test('シェリアのスキル文を正しく読む', () => {
  has('「貫く光」1秒間光の力を貯め、自身から17m先までに威力50の光のビームを放つ。', { power: 50, hits: 1, range: 17, charge: 1, stream: undefined });
  has('「ディバインセレスティア」戦闘開始時、自身にシールド(HP50)を付与する。', { shield: 50, heal: undefined, body: undefined, when: undefined });
  has('「成敗」1.5秒光の力を貯め、自身から18m先に威力99の半径10mの光の隕石を落とす。', { power: 99, hits: 1, range: 18, charge: 1.5, delay: undefined });
});

test('属性の別の書き方は、ゲームと同じ名前にそろえる', () => {
  const [c] = Sheet.toCharacters('キャラID,キャラ名,属性1,属性2\n1,テスト,炎,雷');
  assert.deepEqual(c.elements, ['火', '電']);
});

test('これから出てきそうな書き方も読む', () => {
  has('「祈り」最大HPの4分の1を回復', { heal: 25, healRate: true });
  has('「祈り」自身のHPを半分回復', { heal: 50, healRate: true });
  has('「逆境」HPが1/4以下のとき攻撃力が2倍になる', { pinch: true, pinchAt: 0.25 });
  has('「調子」スキル発動時、5秒の間攻撃力が1.2倍になる', { when: 'skill', lasts: 5 });
  has('「調子」アクティブスキル発動時、HPを20回復', { when: 'active', heal: 20 });
  has('「紅蓮」威力40の炎を前方12mに3発放つ', { power: 40, hits: 3, range: 12 });
  has('「連撃」威力１２の斬撃を5回ヒットさせる', { power: 12, hits: 5 });
  has('「隕石」威力80の隕石を前方30mに落とす。当たった敵を1秒スタンさせる', { power: 80, range: 30, control: 1 });
  has('「毒霧」前方6mに毒をまき、5秒間毎秒8ダメージを与える', { power: 8, hits: 5 });
  has('「絶対零度」周囲8mの敵を3秒間凍結させる', { control: 3, controlName: '凍結', range: 8 });
  has('「しびれ」攻撃ヒット時、20%の確率で1秒スタンさせる', { control: 1, chance: 0.2, when: 'hit' });
  has('「風」味方全員のHPを50回復', { heal: 50, healWhen: 'use' });
  has('「芽吹き」10秒ごとにHPを40回復', { heal: 40, healWhen: 'every', healEach: 10 });
  has('「泉」自身のHPを毎秒5回復', { heal: 5, healWhen: 'second' });
  has('「吸血」与えたダメージの20%を回復', { drain: 20, heal: undefined });
  has('「鉄壁」5秒間、被ダメージを40%軽減', { cut: 40, lasts: 5 });
  has('「盾」100のシールドを獲得', { shield: 100 });
  has('「盾」シールド120を8秒間付与', { shield: 120 });
  has('「気合」攻撃力を1.5倍にする(10秒間)', { attack: 1.5, lasts: 10 });
  has('「逆境」HPが50%以下のとき攻撃力が2倍になる', { attack: 2, pinch: true });
  has('「かたい」防御力が1.5倍になる', { armor: 1.5 });
  has('「神速」移動速度が30%アップする', { speed: 1.3 });
  has('「転移」前方へ10m瞬間移動する', { travel: 10 });
  has('「時短」再使用時間を20%短縮', { faster: 0.2 });
  has('「弱体」敵の攻撃力を30%下げる(6秒間)', { control: 1.8 });
  has('「弱体」周囲5mの敵に攻撃力デバフ(0.7倍)を6秒の間かける', { control: 1.8, attack: undefined });
  has('「ノリノリ」攻撃ヒット時、5秒の間自身に攻撃力バフ(1.2倍,スタックなし)をかける', { attack: 1.2, lasts: 5, when: 'hit' });
  has('「逃げ足」攻撃を受けた時、3秒の間自身に移動速度バフ(1.4倍)をかける', { speed: 1.4, lasts: 3, when: 'damage' });
  has('「光線」3秒の間、前方15mへ威力8の光線を放ち続ける', { power: 8, hits: 7, range: 15 });
  has('「ため斬り」1秒溜めてから、前方3mに威力60の斬撃を放つ', { power: 60, hits: 1, charge: 1 });
  has('「おかえし」攻撃を受けた時、30%の確率で威力20の弾を1つ放つ', { power: 20, hits: 1, chance: 0.3, when: 'damage' });
});

test('数値のない文章は「読み取れない」として知らせる', () => {
  assert.equal(Satei.readSkill('「なぞ」よくわからないことがおきる').unread, true);
  assert.equal(Satei.readSkill(''), null);
  assert.equal(Satei.readSkill('-'), null);
});

test('属性の相性が、火力と耐久にかかる', () => {
  const team = (...els) => els.map((elements, i) => ({ ...chara({}, {}), id: i + 1, name: `テスト${i + 1}`, elements }));
  const all = team(['火'], ['草'], ['氷'], ['光']), edges = Satei.matchups(all), [fire, grass] = all;
  const base = Satei.assess(fire), a = Satei.assess(fire, edges.get(1)), g = Satei.assess(grass, edges.get(2));
  near(a.parts.attack, base.parts.attack * (1.5 + 1.5 + 1) / 3, '火は3体中2体が得意');
  near(a.parts.guard, base.parts.guard, '火の弱点を突く相手はいない');
  near(g.parts.guard, base.parts.guard / ((1.5 + 1.5 + 1) / 3), '草は火と氷に弱い');
  for (const k of ['move', 'control', 'team']) assert.equal(a.parts[k], base.parts[k]);
  assert.equal(Satei.matchups(all.slice(0, 1)).size, 0); // 1体だけなら相性は無い
  assert.deepEqual(Satei.matchups([...all, { id: 9, stats: { hp: null }, skills: {}, elements: ['水'] }]).get(1), edges.get(1)); // 数値のないキャラは数えない
});

test('時間で防ぐもの（無敵など）は、相性の倍率に左右されない', () => {
  const c = { ...chara({}, { active: '「浮」2秒間ダメージを受けない' }), id: 1, elements: ['草'] };
  const a = Satei.assess(c, { give: [], take: [], attack: 1, guard: 2 }), hp = line(c, 'guard', 'stat');
  near(a.parts.guard, Satei.assess(c).parts.guard - hp / 2);
});

test('力の差が大きい相手との相性は数えない', () => {
  const { close, apart } = Satei.RULE, me = { ...chara({}, {}), id: 1, elements: ['火'] };
  const total = Satei.assess(me).total;
  const weight = (k) => { // 査定値が k 倍の相手をつくって、数える割合を見る
    let lo = 0, hi = 20;
    const foe = (m) => ({ ...chara({ hp: 50 * m, atk: 50 * m, def: 50 * m, com: 50, spd: 50 }, {}), id: 2, elements: ['草'] });
    for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (Satei.assess(foe(m)).total < total * k) lo = m; else hi = m; }
    return Satei.matchups([me, foe(hi)]).get(1).give[0].weight;
  };
  assert.equal(weight(1 / (close + 0.03)), 1);
  assert.equal(weight(1 / (apart - 0.03)), 0);
  assert.ok(Math.abs(weight(2 / (close + apart)) - 0.5) < 0.01);
});

test('2026年12月24日のルミフィア（聖夜）を正しく読む', () => {
  has('「いっくよ〜！」前方25mへ突進し、当たった敵は威力30のダメージ。その後、後方へ25mジャンプ', { power: 30, hits: 1, travel: 25, go: 'dash', back: 25 });
  has('「あたしの本気よ！」前方25m(扇形-横幅10m)へ均等に威力30の弾幕を計10発放つ', { power: 30, hits: 10, range: 25, fan: 10 });
  has('「聖夜」戦闘開始時、自身に復活予約(100%)を付与する(CT50s)', { revive: 1, when: undefined, faster: undefined, chance: undefined });
  has('「ふえぇぇぇ」前方20mへ威力30の弾幕を放ち、後方へ9mジャンプ', { travel: 9, go: 'back', back: undefined, fan: undefined });
  const fan = read('「扇」前方25m(扇形-横幅10m)へ威力30の弾幕を計10発放つ');
  assert.deepEqual([25, 10, 5, 1].map((d) => Satei.landed(fan, d)), [2, 5, 10, 10]); // 近いほどたくさん当たる
  const c = chara({}, { aura: '「聖夜」戦闘開始時、自身に復活予約(100%)を付与する(CT50s)' });
  near(line(c, 'guard', 'aura'), line(c, 'guard', 'stat'), '復活100%は、体力がもう1本');
});

test('もちのーのダメージ返しを正しく読み、受けるぶんまでを火力に入れる', () => {
  const near10 = '「もぢ〜」攻撃を受けた時、相手からの攻撃を受けたスキルの射程距離が10m以下なら受けたダメージの100%を相手に即座に与える';
  const last15 = '「跳ね返しの極み」前回、相手からの攻撃を受けたスキルの射程距離が15m以下なら受けたダメージの100%を相手に即座に与える';
  has(near10, { reflect: 1, within: 10, when: 'damage', range: undefined, power: undefined, drain: undefined });
  has(last15, { reflect: 1, within: 15, when: undefined, range: undefined });
  has('「吸」与えたダメージの30%を回復', { drain: 30, reflect: undefined });
  const weak = chara({ hp: 5, def: 40 }, { passive: near10 }), tank = chara({ hp: 200, def: 100 }, { passive: near10 });
  near(line(weak, 'attack', 'passive'), 230, '自分のHPまで');
  near(line(tank, 'attack', 'passive'), 450, '30秒で受けるぶんまで');
  assert.equal(line(chara({}, { passive: near10.replace('10m', '3m') }), 'attack', 'passive'), 0); // 標準の敵の攻撃には届かない
});

test('特殊属性の効果を「備考」から読む。ほかの行に書いてあってもよい', () => {
  const [a, b, c] = Sheet.toCharacters('キャラID,キャラ名,属性1,属性2,特殊属性,備考\n1,甲,光,飛,聖夜,\n2,乙,火,-,聖夜,メモ 特殊属性「聖夜」：自身に復活予約(100%)を付与する\n3,丙,火,-,-,ただのメモ');
  assert.deepEqual([a.aura, a.skills.aura, a.elements], ['聖夜', '「聖夜」自身に復活予約(100%)を付与する', ['光', '飛']]);
  assert.equal(b.skills.aura, a.skills.aura);
  assert.deepEqual([c.aura, c.skills.aura], ['', '']);
  assert.equal(Satei.readSkill('「謎」').unread, true); // 効果が書かれていなければ「数値なし」と出る
});

test('どんなに動いても、かわせる量には上限がある', () => {
  const a = Satei.assess(chara({ spd: 200, int: 400 }, { active: '「走」前方50mへ突進し、当たった敵は威力30のダメージ。その後、後方へ50mジャンプ' }));
  near(a.parts.move, Satei.RULE.dodgeMax * Satei.RULE.foe * Satei.RULE.time);
});

test('希少性は、持っているキャラが少ない能力ほど高い', () => {
  const heal = '「癒」自身のHPを10回復', stun = '「止」前方4mの相手を2秒スタンさせる', float = '「浮」2秒間ダメージを受けない';
  const make = (...skills) => skills.map((active, i) => ({ ...chara({}, { active }), id: i + 1, elements: ['火'] })); // 属性は全員同じなので0点
  const rare = (all, i) => Satei.assess(all[i], undefined, Satei.census(all)).parts.rare;
  const all = make(float, heal, heal, heal, ''), top = Satei.RULE.rare / Satei.RULE.rareSteps.reduce((a, b) => a + b, 0);
  near(rare(all, 0), top, '1体だけ');
  near(rare(all, 1), top * (1 - Math.log(3) / Math.log(5)), '5体中3体');
  assert.equal(rare(all, 4), 0);
  assert.equal(rare(make(heal, heal, heal), 0), 0); // 全員が持っていれば0点
  assert.ok(rare(make(float, heal, heal, heal, float), 0) < rare(all, 0)); // 仲間が増えると下がる
  assert.deepEqual(Satei.assess(all[0], undefined, Satei.census(all.slice(0, 1))), Satei.assess(all[0])); // 1体だけならくらべられない
  const el = make(heal, heal, heal); el[0].elements = ['火', '水'];
  near(rare(el, 0), top * Satei.RULE.rareElement, '属性は半分');
  assert.equal(Satei.census([...all, { stats: { hp: null }, skills: { active: stun }, elements: [] }]).owners.has('スタン'), false); // 数値のないキャラは数えない
});

test('希少性は満点をこえず、能力の種類を正しく数える', () => {
  const crowd = Satei.census(list), names = (skill, el = []) => Satei.traits({ skills: { active: skill }, elements: el }).map((t) => t.name);
  for (const c of list) assert.ok(Satei.assess(c, undefined, crowd).parts.rare <= Satei.RULE.rare + 1, c.name);
  assert.deepEqual(names('「ふあぁぁ...」一部のデバフ(現状はスタンのみ)を受けない'), ['スタン無効']);
  assert.deepEqual(names('「レンシェー♪」自身の周囲5mの敵をスタン(2秒)させ、後方へ10mジャンプ', ['草', '飛']), ['後方への回避', 'スタン', '草属性', '飛属性']);
  assert.deepEqual(names('「なにするのです！？」移動速度1.7倍と復活予約(30%)を付与するフィールドを展開する'), ['復活', '移動速度アップ']);
});

test('属性と希少性を入れても、内訳の合計が合い、ステータスとスキルの効きは逆にならない', () => {
  const edges = Satei.matchups(list), crowd = Satei.census(list);
  assert.equal(edges.size, list.length);
  for (const c of list) {
    const edge = edges.get(c.id), a = Satei.assess(c, edge, crowd), w = Satei.worth(c, edge, crowd);
    assert.equal(a.lines.reduce((t, l) => t + l.value, 0), a.total);
    assert.ok(Object.values(a.parts).every((v) => v >= 0));
    assert.ok([...Object.values(w.stats), ...Object.values(w.skills)].every((v) => v >= 0), c.name);
  }
});

test('内訳の合計が査定値と一致し、コストとランクは結果に影響しない', () => {
  for (const c of list) {
    const a = Satei.assess(c);
    assert.equal(a.lines.reduce((t, l) => t + l.value, 0), a.total);
    assert.ok(a.lines.every((l) => Number.isFinite(l.value) && l.value > 0));
    assert.deepEqual(Satei.assess({ ...c, cost: 99, rank: 'E' }), a);
  }
});

test('どのステータスも、上がれば査定が上がる', () => {
  for (const c of list) for (const k of Satei.STATS) {
    const up = Satei.assess({ ...c, stats: { ...c.stats, [k]: c.stats[k] + 40 } });
    assert.ok(up.total > Satei.assess(c).total, `${c.name} の ${k}`);
  }
});

test('スキルを持っていて査定が下がることはない', () => {
  for (const c of list) for (const [k, v] of Object.entries(Satei.worth(c).skills)) assert.ok(v >= 0, `${c.name} の ${k}: ${v}`);
});

test('ほかのスキルを強めるパッシブにも点がつく', () => {
  const blast = '「爆発」前方10mに威力50の爆発を起こす';
  assert.ok(Satei.worth(chara({}, { active: blast, passive: '「連発」アクティブスキル発動時、30%の確率でもう一回発動する' })).skills.passive > 50);
  assert.ok(Satei.worth(chara({}, { active: blast, passive: '「強化」攻撃力が1.3倍になる' })).skills.passive > 50);
});

test('パッシブは、きっかけの回数だけ効く', () => {
  const { time: T, hitInterval, foe } = Satei.RULE;
  const speed = 1.6 - 50 / 250, atk = 0.6 + 50 / 100, hp = 200 + 50 * 6;
  near(line(chara({}, { passive: '「追撃」攻撃ヒット時、威力10の追加ダメージ' }), 'attack', 'passive'), 10 * atk * T / speed, '攻撃ヒット時');
  near(line(chara({}, { passive: '「おかえし」攻撃を受けた時、30%の確率で威力20の弾を1つ放つ' }), 'attack', 'passive'), 20 * atk * 0.3 * T / hitInterval, '攻撃を受けた時');
  near(line(chara({}, { passive: '「甲羅」攻撃を受けた時、7秒の間防御力バフ(1.5倍)をかける' }), 'guard', 'passive'), hp * 0.5 * 0.5, '切れる前にかけ直される');
  near(line(chara({}, { passive: '「泉」攻撃ヒット時、自身のHPを3秒の間、毎秒5ずつ回復する' }), 'guard', 'passive'), 5 * T * 1.5, '切れる前に続けて当たる');
  const n = T / Satei.RULE.cooldown.special, bang = '「爆発」前方10mに威力50の爆発を起こす', pray = '「祈り」スペシャルスキル発動時、25%の確率で最大HPの1/3回復';
  near(line(chara({}, { special: bang, passive: pray }), 'guard', 'passive'), hp / 3 * 1.5 * 0.25 * n, 'スペシャルを使った回数だけ');
  near(line(chara({}, { active: bang, passive: pray }), 'guard', 'passive'), 0, 'アクティブでは出ない');
  near(line(chara({}, { passive: '「しびれ肌」攻撃を受けた時、敵を1秒スタンさせる' }), 'control', 'passive'), foe * T / (hitInterval + 1), '止めているあいだは次のきっかけが来ない');
});

test('回復した体力には、防御力アップと被ダメージ減も効く', () => {
  const heal = '「泉」自身のHPを5秒の間、毎秒5ずつ回復する', n = Satei.RULE.time / Satei.RULE.cooldown.active;
  near(line(chara({}, { active: heal }), 'guard', 'active'), 25 * n * 1.5);
  near(line(chara({}, { active: heal, passive: '「甲羅」防御力が2倍になる' }), 'guard', 'active'), 25 * n * 2);
  near(line(chara({}, { active: heal, passive: '「ふわふわ」受けるダメージを50%減らす' }), 'guard', 'active'), 25 * n * 1.5 * 2);
});

test('壁は回りこむ時間、だんだん上がる移動速度は真ん中の値で数える', () => {
  const R = Satei.RULE, wall = (w, s) => `「壁」前方12mに横幅${w}mの電気の壁を作り出す。電気の壁は${s}秒間持続する。`, n = R.time / R.cooldown.active;
  near(line(chara({}, { active: wall(10, 10) }), 'control', 'active'), 5 / R.foeSpeed * n * R.foe);
  near(line(chara({}, { active: wall(100, 1) }), 'control', 'active'), 1 * n * R.foe, '壁が先に消える');
  const e = Satei.readSkill('「速」アクティブスキルを打つたび移動速度バフを手にいれる。スタックは*1.1,*1.2,...*1.5まで。10秒間アクティブスキルを撃たないと1段階減る。').effects;
  assert.equal(e.speed, 1.3);
  assert.deepEqual([e.climb, e.when, e.attack, e.lasts], [{ stat: 'speed', from: 1.1, to: 1.5, fade: 10 }, 'active', undefined, undefined]);
  assert.equal(Satei.readSkill('「攻」アクティブスキルを打つたび攻撃力バフを手にいれる。スタックは*1.1,*1.2,...*1.5まで。').effects.climb.stat, 'attack');
});

test('毒は秒数ぶん、壊れるフィールドは壊れるまでを引いて、開始時の回復は数えない', () => {
  const R = Satei.RULE, n = R.time / R.cooldown.active, atk = 0.6 + 50 / 100;
  const spray = '「霧」前方10m(扇形-横幅6m)の範囲にスプレーを噴射する。当たった敵は4秒の間、毒状態になる。';
  near(line(chara({}, { active: spray }), 'attack', 'active'), R.poison * atk * 4 * n);
  near(line(chara({}, { active: spray.replace('4秒', '20秒') }), 'attack', 'active'), R.poison * atk * R.time, '重ならない');
  assert.equal(Satei.readSkill('「耐」毒状態にならない').effects.poison, undefined);
  assert.equal(Satei.readSkill('「毒霧」前方6mに毒をまき、5秒間毎秒8ダメージを与える').effects.poison, undefined);
  const field = '「庭」半径15mのフィールドを展開する。15秒後、フィールドは壊れるが、フィールドの中に居た敵に威力99のダメージ';
  near(line(chara({}, { special: field }), 'attack', 'special'), 99 * atk * R.time / R.cooldown.special / 2);
  const start = chara({}, { passive: '「癒」戦闘開始時、自身のHPを全回復する' });
  near(line(start, 'guard', 'passive'), 0);
  assert.deepEqual(Satei.assess(start).unread, []);
  near(line(chara({}, { special: '「癒」自身のHPを全回復する' }), 'guard', 'special'), 500 * 1.5 * R.time / R.cooldown.special > 900 ? 900 : 500 * 1.5 * R.time / R.cooldown.special);
});

test('チャージと硬直のあいだは通常攻撃ができない', () => {
  const T = Satei.RULE.time, n = T / Satei.RULE.cooldown.special, base = line(chara({}, {}), 'attack', 'stat');
  const c = chara({}, { special: '「大砲」2秒チャージし、前方20mに威力90の弾を1つ放つ。自身は1秒間硬直する。' });
  near(line(c, 'attack', 'stat'), base * (T - 3 * n) / T);
});

test('ステータスが空のキャラは査定しない', () => {
  assert.equal(Satei.assess({ stats: { hp: 1, atk: null }, skills: {} }), null);
});

test('同点は同じ順位になる', () => {
  const r = Satei.rankBy([{ id: 1, v: 5 }, { id: 2, v: 9 }, { id: 3, v: 5 }, { id: 4, v: 1 }], (x) => x.v);
  assert.deepEqual(r.map((x) => [x.item.id, x.place]), [[2, 1], [1, 2], [3, 2], [4, 4]]);
});

test('登場日が未定か、IDが「???」のキャラは、まだ無いものとして読む', () => {
  const out = Sheet.toCharacters('キャラID,キャラ名,登場日,特殊属性,備考\n1,甲,2026/12/24,聖夜,特殊属性「聖夜」：回復する\n2,乙,(未定),聖夜,特殊属性「聖夜」：ひみつ\n???,丙,2027/1/1,-,\n？？？,丁,,-,\n5,戊,,-,');
  assert.deepEqual(out.map((c) => c.full), ['甲', '戊']); // 登場日が空なだけのキャラは出す
  assert.equal(out[0].skills.aura, '「聖夜」回復する');
});

test('シートの列を並べ替えても、余分な行があっても読める', () => {
  const out = Sheet.toCharacters('メモ,キャラ名,キャラID,体力,属性1,属性2\r\n"a,""b""\nc",朝焼けの騎士　テスト,12,80,火,-\r\n,,,,,\r\n,IDなし,,1,,');
  assert.equal(out.length, 1);
  assert.deepEqual([out[0].no, out[0].title, out[0].name, out[0].stats.hp, out[0].elements, out[0].sum], ['0012', '朝焼けの騎士', 'テスト', 80, ['火'], null]);
  assert.throws(() => Sheet.toCharacters('<html>ログイン</html>'));
});
