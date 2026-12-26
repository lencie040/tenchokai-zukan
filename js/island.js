/* 天鳥界キャラクター図鑑 — 浮島防衛（戦いの計算）
 *
 * 右から来る敵から、左の灯台を守ります。画面には関係しない計算だけを置いています（画面は island-view.js）。
 * ステータスの換算、スキルの読みかた、属性の相性は査定（satei.js）と同じものを使うので、
 * シートに新しいキャラを足すと、そのまま戦えます。
 * 難しさを変えたいときは PLAY、FOES、STAGES だけを書き換えてください。
 */
(function (root, make) {
  const node = typeof module === 'object' && module.exports;
  const api = make(node ? require('./satei.js') : root.Satei);
  if (node) module.exports = api;
  else root.Island = api;
})(typeof self !== 'undefined' ? self : this, function (Satei) {
  'use strict';
  const { RULE, STATS, SLOTS, element, splitSkill, readSkill, convert, detour } = Satei;

  const PLAY = {
    step: 1 / 30,       // 計算の細かさ（秒）
    length: 44,         // 島の長さ（m）。敵はここから出てくる
    light: 2.5,         // 灯台の場所（m）
    camp: 9,            // 灯台からここまでが「休める場所」
    front: 0.68,        // 味方が進むのは、島のこの割合まで
    lightHp: 1000,      // 灯台の体力
    team: 5,            // 連れていける人数
    // SP
    sp: 45,             // はじめのSP
    spRate: 4.2,        // 1秒にたまるSP
    spStep: 0.32,       // 灯力アップ1回で増える割合
    spMax: [90, 25],    // たまる上限と、灯力アップ1回で増える量
    lampMax: 6,         // 灯力の上限
    lampCost: [22, 13], // 灯力アップに使うSPと、1回ごとに増える量
    spKill: 2.2,        // 敵を1体おいはらうともらえるSP
    call: 8,            // 呼ぶのに使うSP（コスト1あたり）
    // はげます
    cheerMax: 5,
    cheerCost: [5, 2.6],  // はげますのに使うSP（一律と、コスト1あたり。回数ぶん増える）
    cheerAttack: 0.22, cheerHp: 0.15, cheerHeal: 0.4,
    // 下がる
    retreat: 1.7,       // 下がるときの速さ（倍）
    rest: 0.055,        // 休める場所で1秒に回復する割合
    again: 7,           // たおれた味方を呼び直せるまで（秒）
    ready: 0.5,         // 必殺技が、呼んだときにたまっている割合
    pace: 0.5,          // 味方の速さ（ゲームの移動速度にかける）
    reach: { front: 3, mid: 7, back: 11 }, // 立ち位置ごとの、攻撃が届く距離（m）
    bond: 0.22,         // コミュ力で、近くの味方の攻撃が上がる割合の上限
    bondRange: 9,
    // 仲間救援
    help: [42, 0.8, 24], // 助けが来る間隔（秒）、図鑑のキャラ1体ごとに短くなる秒数、いちばん短い間隔
    helpStay: 7,
    goal: { light: 0.8, falls: 2 }, // 星の条件。灯台の残りと、たおれた味方の数
    // 敵
    foeHp: 235, foeAtk: 34, foePace: 0.36, foeInterval: 1.7,
    grow: 0.36,         // レベル1つごとに増える強さ
    bossResist: 0.35,   // ボスは、止められる時間がこの割合になる
    waveGap: 24, waveRest: 2.5, // 次の波まで（秒）。全部おいはらうと早く来る
  };

  // 敵。名前・属性・強さの割合は天鳥界オンラインと同じ。reach が無ければ体当たり
  const FOES = {
    kumopoko: { name: 'くもぽこ', el: ['氷'], look: 'cloud', color: '#ffffff', accent: '#9fd2ff', size: 1.1, hp: 1, atk: 1, spd: 2.6 },
    kotorin: { name: 'ことりん', el: ['飛'], look: 'bird', color: '#ffd27a', accent: '#ff9cc8', size: 1, hp: 0.8, atk: 0.9, spd: 3.2, ai: 'shot', reach: 7 },
    hoshimushi: { name: 'ほしむし', el: ['草'], look: 'bug', color: '#9be37f', accent: '#fff27a', size: 1, hp: 1.2, atk: 1, spd: 2.8 },
    nemutake: { name: 'ねむたけ', el: ['草'], look: 'mushroom', color: '#f5a3c7', accent: '#fff', size: 1.2, hp: 1.5, atk: 1.1, spd: 1.9, ai: 'lob', reach: 6 },
    hyorin: { name: 'ひょうりん', el: ['氷'], look: 'fox', color: '#cdeeff', accent: '#7cc8ff', size: 1.3, hp: 1.3, atk: 1.25, spd: 3.6 },
    yukidaman: { name: 'ゆきだまん', el: ['氷'], look: 'snowman', color: '#f4fbff', accent: '#ff9cc8', size: 1.4, hp: 1.6, atk: 1.2, spd: 1.8, ai: 'lob', reach: 8 },
    denden: { name: 'でんでん', el: ['電'], look: 'spark', color: '#fff07a', accent: '#ffb02e', size: 1, hp: 1.1, atk: 1.15, spd: 3 },
    happara: { name: 'はっぱら', el: ['草'], look: 'leaf', color: '#6fd39b', accent: '#c7ff9a', size: 1.1, hp: 1, atk: 1.1, spd: 2.6, ai: 'shot', reach: 8 },
    raicho: { name: 'らいちょう', el: ['電', '飛'], look: 'bird', color: '#fff3a6', accent: '#7aa8ff', size: 1.3, hp: 1.2, atk: 1.3, spd: 3.4, ai: 'line', reach: 8 },
    shogolem: { name: 'しょうゴーレム', el: ['草', '電'], look: 'golem', color: '#7fe3b8', accent: '#3fbf8a', size: 1.8, hp: 2.6, atk: 1.5, spd: 1.7, ai: 'lob', reach: 3.5 },
    yoibane: { name: 'よいばね', el: ['飛'], look: 'moth', color: '#b099ff', accent: '#fff1a7', size: 1.1, hp: 0.9, atk: 0.9, spd: 2.8, ai: 'shot', reach: 7 },
    tomoribi: { name: 'ともりび', el: ['光'], look: 'lantern', color: '#ff986e', accent: '#fff3a0', size: 1.25, hp: 1.3, atk: 1.15, spd: 2.2, ai: 'lob', reach: 7 },
    akabane: { name: 'あかばね', el: ['火', '飛'], look: 'moth', color: '#fb567c', accent: '#ffd593', size: 1.6, hp: 1.8, atk: 1.45, spd: 3.4, ai: 'line', reach: 8 },
    kyokuko: { name: 'きょくこ', el: ['光', '氷'], look: 'fox', color: '#bff7e2', accent: '#a48bff', size: 1.45, hp: 1.7, atk: 1.4, spd: 3.8 },
    yukifuku: { name: 'ゆきふく', el: ['飛', '氷'], look: 'owl', color: '#eaf4ff', accent: '#7f9be8', size: 1.4, hp: 1.4, atk: 1.35, spd: 3, ai: 'shot', reach: 9 },
    tsukikurage: { name: 'つきくらげ', el: ['水', '光'], look: 'jelly', color: '#a9d8ff', accent: '#ffb3e2', size: 1.5, hp: 1.7, atk: 1.4, spd: 2, ai: 'lob', reach: 8 },
    hoshitatsu: { name: 'ほしたつ', el: ['水'], look: 'seahorse', color: '#6fd6cf', accent: '#ffe08a', size: 1.6, hp: 1.9, atk: 1.5, spd: 3.3, ai: 'line', reach: 8 },
    okibin: { name: 'おきびん', el: ['火'], look: 'coal', color: '#6a4152', accent: '#ff9a3d', size: 1.25, hp: 1.5, atk: 1.45, spd: 3.1 },
    homurage: { name: 'ほむらげ', el: ['火'], look: 'lizard', color: '#ff7a4d', accent: '#ffd36b', size: 1.5, hp: 1.8, atk: 1.5, spd: 3.2, ai: 'shot', reach: 8 },
    // ボス。trick = 予告してから出す大技（下がるとよけられる）
    oogumo: { name: 'おおぐもドリ', el: ['飛', '氷'], look: 'bird', color: '#ffffff', accent: '#9fd2ff', size: 3.4, hp: 15, atk: 1.6, spd: 1.8, ai: 'line', reach: 7, boss: true, summon: 'kumopoko', trick: { name: '大つばさのあらし', span: 13, power: 5.5, push: 7 } },
    raishoking: { name: '雷晶キング', el: ['電', '草'], look: 'golem', color: '#9ff0c8', accent: '#ffd93b', size: 3.6, hp: 17, atk: 1.9, spd: 1.5, ai: 'lob', reach: 5, boss: true, summon: 'denden', trick: { name: '翠晶らいげき', span: 11, power: 6, stun: 2.5 } },
    nox: { name: '仮面公ノクス', el: ['飛', '闇'], look: 'moth', color: '#7533ac', accent: '#ffbf83', size: 3.5, hp: 17, atk: 1.7, spd: 1.7, ai: 'shot', reach: 9, boss: true, summon: 'yoibane', trick: { name: '終わらない夜会', span: 16, power: 5.5, stun: 1.5 } },
    fenix: { name: '緋冠のフェネクス', el: ['火', '飛'], look: 'phoenix', color: '#ff6a3d', accent: '#ffd45e', size: 3.8, hp: 20, atk: 1.9, spd: 1.8, ai: 'line', reach: 9, boss: true, summon: 'okibin', trick: { name: '緋冠のほのお', span: 15, power: 7, push: 4 } },
  };
  // 波の最後に出る「ぬし」。ふつうの敵を大きくしたもの
  const LORD = { hp: 6.5, atk: 1.7, size: 1.9, spd: 0.7, trick: { name: 'どっすん', span: 7, power: 4, push: 4 } };

  // 島。waves = 波ごとの [敵, 数]。cap = 編成できるコストの合計
  const STAGES = [
    { key: 'cotton', name: '雲わたの草原', land: 'フルリーア国', theme: 'hanyo', lv: 1.5, cap: 11, waves: [[['kumopoko', 3]], [['kumopoko', 3], ['kotorin', 1]], [['kotorin', 3], ['kumopoko', 2]], [['kumopoko', 4], ['kumopoko*', 1]]] },
    { key: 'forest', name: '星屑の森', land: 'フルリーア国', theme: 'forest', lv: 3.5, cap: 13, waves: [[['hoshimushi', 3], ['kotorin', 1]], [['hoshimushi', 3], ['nemutake', 1]], [['kotorin', 4], ['nemutake', 1]], [['hoshimushi', 5], ['nemutake', 2]], [['kotorin', 3], ['nemutake*', 1]]] },
    { key: 'ice', name: '氷晶の丘', land: 'フルリーア国', theme: 'glacier', lv: 4.5, cap: 14, waves: [[['kumopoko', 4], ['hyorin', 1]], [['hyorin', 3], ['yukidaman', 1]], [['yukidaman', 3], ['kumopoko', 3]], [['hyorin', 4], ['yukidaman', 2]], [['kumopoko', 3], ['oogumo', 1]]] },
    { key: 'lantern', name: '灯籠の森', land: 'レー国', theme: 'lantern', lv: 6, cap: 15, waves: [[['yoibane', 4]], [['tomoribi', 2], ['yoibane', 3]], [['nemutake', 3], ['tomoribi', 2]], [['yoibane', 6], ['nemutake', 1]], [['tomoribi', 2], ['yoibane', 3], ['tomoribi*', 1]]] },
    { key: 'jade', name: '翠晶の谷', land: 'バボ国', theme: 'kurone', lv: 6.5, cap: 16, waves: [[['denden', 4], ['happara', 1]], [['happara', 4], ['denden', 2]], [['shogolem', 1], ['denden', 4]], [['happara', 4], ['shogolem', 1]], [['denden', 4], ['happara', 2], ['shogolem*', 1]]] },
    { key: 'thunder', name: '雷鳴の荒野', land: 'バボ国', theme: 'wilds', lv: 6, cap: 17, waves: [[['raicho', 3], ['denden', 2]], [['shogolem', 2], ['denden', 3]], [['raicho', 5]], [['denden', 6], ['shogolem', 1]], [['raicho', 3], ['shogolem', 2]], [['denden', 3], ['raishoking', 1]]] },
    { key: 'ball', name: '真宵の舞踏宮', land: 'レー国', theme: 'ballroom', lv: 7.3, cap: 18, waves: [[['yoibane', 5], ['tomoribi', 1]], [['akabane', 2], ['tomoribi', 2]], [['yoibane', 7]], [['akabane', 3], ['shogolem', 1]], [['tomoribi', 4], ['akabane', 2]], [['yoibane', 4], ['nox', 1]]] },
    { key: 'aurora', name: '極光の庭', land: 'フルリーア国', theme: 'aurora', lv: 9.5, cap: 19, waves: [[['kyokuko', 3], ['yukidaman', 1]], [['yukifuku', 4]], [['yukidaman', 3], ['kyokuko', 3]], [['yukifuku', 3], ['kyokuko', 3]], [['yukidaman', 2], ['yukifuku', 3], ['kyokuko', 2]], [['kyokuko', 3], ['yukifuku*', 1]]] },
    { key: 'reef', name: '沈月の珊瑚原', land: 'レー国', theme: 'reef', lv: 9.3, cap: 20, waves: [[['tsukikurage', 3], ['yoibane', 2]], [['hoshitatsu', 3]], [['tsukikurage', 4], ['hoshitatsu', 1]], [['yoibane', 6], ['hoshitatsu', 2]], [['hoshitatsu', 4], ['tsukikurage', 2]], [['tsukikurage', 3], ['hoshitatsu*', 1]]] },
    { key: 'crater', name: '緋冠の火口', land: 'バボ国', theme: 'crater', lv: 7.7, cap: 21, waves: [[['okibin', 5]], [['homurage', 3], ['okibin', 2]], [['okibin', 4], ['shogolem', 2]], [['homurage', 5]], [['okibin', 4], ['homurage', 3]], [['homurage', 2], ['okibin', 3], ['fenix', 1]]] },
  ];
  // はてしない空：波がずっと続く。何波まで守れたかを競う
  const ENDLESS = { key: 'endless', name: 'はてしない空', land: 'どこかの空', theme: 'moon', lv: 2, cap: 20, endless: true };
  const COMMON = Object.keys(FOES).filter((k) => !FOES[k].boss), BOSSES = Object.keys(FOES).filter((k) => FOES[k].boss);
  function endlessWave(n, roll) { // n は1から
    const open = COMMON.slice(0, Math.min(COMMON.length, 4 + n)), pick = () => open[Math.floor(roll() * open.length)];
    const wave = [[pick(), 2 + Math.floor(n / 3)], [pick(), 1 + Math.floor(n / 4)]];
    if (n % 10 === 0) wave.push([BOSSES[(n / 10 - 1) % BOSSES.length], 1]);
    else if (n % 5 === 0) wave.push([`${pick()}*`, 1]);
    return wave;
  }

  const dice = (seed) => () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };

  // スキルが当たる範囲。line = 射程の中ぜんぶ、blast = 落ちた場所のまわり、one = 1体ずつ
  function shape(text, e) {
    const s = String(text || '').normalize('NFKC').replace(/^「[^」]*」/, '');
    const radius = Number(s.match(/半径(\d+(?:\.\d+)?)m/)?.[1]);
    if (e.field) return { kind: 'field', radius: e.range };
    if (e.go === 'ride' || e.go === 'dash' || /ビーム|列車|貫|斬|周囲|先までに|雷を|扇形|前方\d+(?:\.\d+)?m(?:に|以内)/.test(s) && !(e.hits > 1 && !e.stream)) return { kind: 'line' };
    if (radius) return { kind: 'blast', radius };
    return { kind: e.hits > 1 ? 'shots' : 'one' };
  }

  // 1体ぶんの準備。数値がそろっていないキャラは出られない
  function prepare(c) {
    const st = c?.stats || {};
    if (STATS.some((k) => !Number.isFinite(st[k]))) return null;
    const fx = {};
    for (const { key } of SLOTS) {
      const r = readSkill(c.skills?.[key]);
      if (r) fx[key] = { key, name: r.name || '', e: r.effects, shape: shape(c.skills[key], r.effects) };
    }
    const body = convert(st, fx.passive?.e.faster);
    const kit = [fx.active, fx.special, fx.weapon].filter(Boolean).map((f) => f.e);
    const far = kit.filter((e) => e.power || e.control || e.poison).map((e) => Math.min(20, e.range || e.travel || 10));
    const likes = far.length ? far.reduce((a, b) => a + b, 0) / far.length : 10;
    // 立ち位置：かたくて射程の短いキャラほど前
    const bold = body.maxHp * body.tough / 1150 - (likes - 10) / 15 + (kit.some((e) => e.go === 'dash') ? 0.3 : 0) + (kit.concat(fx.passive?.e || []).some((e) => e.reflect) ? 0.7 : 0);
    const role = bold >= 1 ? 'front' : bold >= 0.45 ? 'mid' : 'back';
    // 専用武器は、手に入れるスキルといっしょに出す
    const giver = ['special', 'active'].find((k) => fx[k]?.e.grant && fx.weapon);
    const move = (key) => (fx[key] ? (giver === key ? { ...fx.weapon, title: fx[key].name, times: fx[key].e.grant } : { ...fx[key], title: fx[key].name, times: 1 }) : null);
    return {
      id: c.id, c, elements: c.elements || [], role, reach: PLAY.reach[role], ...body,
      cost: Math.max(5, Math.round((c.cost || 1) * PLAY.call)), com: st.com,
      active: move('active'), special: move('special') || (fx.weapon && !giver ? { ...fx.weapon, title: fx.weapon.name, times: 1 } : null),
      innate: ['passive', 'aura'].filter((k) => fx[k]).map((k) => fx[k]),
      cool: { active: RULE.cooldown.active / body.haste, special: RULE.cooldown.special / body.haste },
    };
  }
  const teamCost = (team) => Math.round(team.reduce((t, c) => t + (c.cost || 0), 0) * 10) / 10;

  const BOOSTS = ['attack', 'rapid', 'speed', 'armor', 'cut', 'reflect'];
  const LASTING = RULE.lasting;

  /* 1回の戦い。team と roster はキャラの配列（図鑑のデータのまま）。
   * step(秒) で進め、できごとは events にたまる（画面が読んで空にする） */
  function create({ team, stage, roster = team, seed = 1 }) {
    const roll = dice(seed), L = PLAY.length, LINE = L * PLAY.front;
    const g = {
      t: 0, stage, over: null, light: PLAY.lightHp, lightMax: PLAY.lightHp, sp: PLAY.sp, lamp: 1, wave: 0, waves: stage.endless ? Infinity : stage.waves.length,
      units: [], foes: [], shots: [], walls: [], fields: [], zones: [], events: [], kills: 0, falls: 0, nextWave: 1.5, queue: [], helper: null,
      cards: team.map((c) => ({ c, p: prepare(c), unit: null, wait: 0 })),
    };
    const say = (type, data) => g.events.push({ type, t: g.t, ...data });
    let uid = 0;
    const others = roster.filter((c) => !team.includes(c)).map(prepare).filter(Boolean);
    const helpEvery = Math.max(PLAY.help[2], PLAY.help[0] - PLAY.help[1] * roster.length);
    let helpAt = helpEvery;

    g.spMax = () => PLAY.spMax[0] + PLAY.spMax[1] * (g.lamp - 1);
    g.spRate = () => PLAY.spRate * (1 + PLAY.spStep * (g.lamp - 1));
    g.lampCost = () => (g.lamp >= PLAY.lampMax ? null : PLAY.lampCost[0] + PLAY.lampCost[1] * (g.lamp - 1));
    g.cheerCost = (u) => (u.cheer >= PLAY.cheerMax ? null : Math.round((PLAY.cheerCost[0] + PLAY.cheerCost[1] * (u.p.c.cost || 1)) * (1 + 0.5 * u.cheer)));

    // ---- 味方 ----
    const maxHp = (u) => u.p.maxHp * (1 + PLAY.cheerHp * u.cheer);
    g.maxHp = maxHp;
    // 効いている強化をかけ合わせる
    const boost = (u, stat) => {
      let m = 1;
      for (const b of u.boosts) {
        if (!b.e[stat] || g.t >= b.end || (b.e.pinch && u.hp > maxHp(u) * b.e.pinchAt)) continue;
        m *= stat === 'cut' ? 1 - Math.min(90, b.e.cut) / 100 : b.e.climb?.stat === stat && b.e.when ? Math.min(b.e.climb.to, 1 + (b.e.climb.from - 1) * Math.min(5, u.casts)) : b.e[stat];
      }
      return m;
    };
    const heal = (u, v) => {
      const real = Math.min(maxHp(u) - u.hp, v);
      if (real <= 0 || u.hp <= 0) return;
      u.hp += real; u.healed += real;
      if (u.healed > maxHp(u) * 0.05) { say('heal', { id: u.id, x: u.x, v: u.healed }); u.healed = 0; }
    };
    // 自分にかかる効果
    const apply = (u, e, innate, key) => {
      const long = e.lasts ?? (innate && !e.when ? Infinity : innate ? Infinity : LASTING), one = e.heal && (e.healRate ? maxHp(u) * e.heal / 100 : e.heal);
      if (e.healWhen === 'use' || (e.healWhen === 'hit' && innate)) heal(u, one);
      if (e.healWhen === 'second' || e.healWhen === 'every') { u.mend = one / (e.healEach || 1); u.mendEnd = g.t + long; }
      if (BOOSTS.some((k) => e[k] && k !== 'reflect')) {
        const old = u.boosts.find((b) => b.key === key);
        if (old) old.end = g.t + long; else u.boosts.push({ key, e, end: g.t + long });
      }
      if (e.reflect && !innate) u.mirror = g.t + 6;
      if (e.immune) u.safe = Math.max(u.safe, g.t + e.immune);
      if (e.shield || e.body > 1) u.shield = Math.max(u.shield, (e.shield || 0) + maxHp(u) * ((e.body || 1) - 1));
      if (e.revive) u.revive = e.revive;
      if (e.wall) {
        g.walls.push({ x: Math.min(L - 4, u.x + Math.min(e.range || 6, u.p.reach + 2)), e, end: g.t + e.wall.sec, id: ++uid, held: new Set() });
        say('wall', { x: g.walls.at(-1).x });
      }
    };
    const chance = (u, e) => !(e.chance && roll() >= e.chance) && !(e.pinch && u.hp > maxHp(u) * e.pinchAt);
    // パッシブと特殊属性のきっかけ
    const spark = (u, when, foe) => {
      for (const f of u.p.innate) {
        const e = f.e;
        if (e.when !== when && !(e.when === 'skill' && (when === 'active' || when === 'special'))) continue;
        if (!chance(u, e)) continue;
        if (e.power && when !== 'hit') cast(u, f, true);
        else if (e.power && foe) hurtFoe(u, foe, e.power, 'skill');
        if (e.control && foe) hold(foe, e.control, e.controlName);
        if (e.poison && foe) sicken(u, foe, e.poison);
        apply(u, e, true, f.key);
      }
    };
    const enter = (p, card, x = PLAY.light + 1.5) => {
      const u = {
        id: ++uid, p, card, x, hp: p.maxHp, shield: 0, cheer: 0, mode: 'go', boosts: [], casts: 0, mend: 0, mendEnd: 0, healed: 0, revive: 0, mirror: 0,
        next: 0.3, busy: 0, stop: 0, safe: g.t + 0.6, ready: { active: g.t + 1.5, special: g.t + p.cool.special * (1 - PLAY.ready) }, act: 'walk', slot: roll(), leave: Infinity,
      };
      g.units.push(u);
      for (const f of p.innate) if (!f.e.when) apply(u, f.e, true, f.key);
      return u;
    };

    // ---- ダメージ ----
    const powerOf = (u) => {
      let bond = 0;
      for (const o of g.units) if (o !== u && o.hp > 0 && Math.abs(o.x - u.x) < PLAY.bondRange) bond += o.p.com / (o.p.com + 200) * PLAY.bond;
      return u.p.atkF * boost(u, 'attack') * (1 + PLAY.cheerAttack * u.cheer) * (1 + bond);
    };
    const hurtFoe = (u, f, power, kind) => {
      if (f.hp <= 0) return;
      const m = element(u.p.elements, f.el), v = power * powerOf(u) * m * (0.94 + roll() * 0.12);
      damageFoe(f, v, kind, m, u);
      if (u.hp > 0) {
        const drain = u.p.innate.find((x) => x.e.drain)?.e.drain;
        if (drain) heal(u, v * drain / 100);
      }
    };
    const damageFoe = (f, v, kind, m = 1, u = null) => {
      if (f.hp <= 0) return;
      f.hp -= v; f.flash = g.t;
      say('hurt', { id: f.id, x: f.x, v, kind, m, foe: true });
      if (!f.boss && v > f.maxHp * 0.3 && f.hp > 0) f.x = Math.min(L, f.x + 1.1);
      if (f.hp <= 0) {
        g.kills++; g.sp = Math.min(g.spMax(), g.sp + PLAY.spKill * (f.boss ? 6 : 1));
        say('gone', { id: f.id, x: f.x, boss: f.boss });
        if (u && u.hp > 0) for (const x of u.p.innate) if (x.e.healWhen === 'once') heal(u, x.e.healRate ? maxHp(u) * x.e.heal / 100 : x.e.heal);
      }
    };
    const hold = (f, sec, name) => {
      if (f.hp <= 0) return;
      const real = f.boss ? sec * PLAY.bossResist * (g.t < f.tired ? 0.3 : 1) : sec;
      if (f.boss) f.tired = g.t + 8;
      f.stop = Math.max(f.stop, g.t + real);
      say('stop', { id: f.id, x: f.x, v: real, name });
    };
    const sicken = (u, f, sec) => { f.venom = { next: g.t + 1, ...f.venom, end: g.t + sec, u }; };
    const hurtUnit = (u, v, f, reach) => {
      if (u.hp <= 0) return;
      if (g.t < u.safe) { say('guard', { id: u.id, x: u.x }); return; }
      const m = f ? element(f.el, u.p.elements) : 1;
      let d = v * m * (0.94 + roll() * 0.12) / (1 + (u.p.tough - 1) * boost(u, 'armor')) * boost(u, 'cut');
      const back = d, mirror = u.p.innate.find((x) => x.e.reflect && x.e.when === 'damage')?.e;
      const held = Math.min(u.shield, d);
      u.shield -= held; d -= held; u.hp -= d; u.flash = g.t;
      say('hurt', { id: u.id, x: u.x, v: back, m });
      if (f && f.hp > 0 && ((mirror && reach <= (mirror.within ?? Infinity)) || g.t < u.mirror)) damageFoe(f, back * (mirror?.reflect ?? 1) * (g.t < u.mirror ? 2.5 : 1), 'mirror');
      if (u.hp > 0) { spark(u, 'damage', f); return; }
      if (u.revive) {
        u.hp = maxHp(u) * u.revive; u.revive = 0; u.safe = g.t + 1;
        say('revive', { id: u.id, x: u.x });
        return;
      }
      u.hp = 0; g.falls += u.leave === Infinity ? 1 : 0;
      say('fall', { id: u.id, x: u.x, name: u.p.c.name });
      if (u.card) { u.card.unit = null; u.card.wait = g.t + PLAY.again; }
    };
    const hurtLight = (v) => { g.light = Math.max(0, g.light - v); g.lightFlash = g.t; say('light', { v }); };

    // ---- 技 ----
    const ahead = (u, range) => g.foes.filter((f) => f.hp > 0 && f.x >= u.x - 1.5 && f.x - f.wide <= u.x + range).sort((a, b) => a.x - b.x);
    const rangeOf = (u, { e, shape: s }) => (e.range ?? e.travel ?? u.p.reach) + (s.kind === 'blast' ? s.radius * 0.6 : 0);
    const aims = (e) => e.power || e.control || e.poison;
    function cast(u, f, innate) {
      const { e, shape: s } = f, range = rangeOf(u, f), start = g.t + (innate ? 0 : e.charge || 0), kind = f.key;
      if (e.power) {
        if (s.kind === 'field') { g.fields.push({ x: u.x + 4, radius: s.radius, end: g.t + e.delay, born: g.t, u, e, id: ++uid }); say('field', { x: u.x + 4, radius: s.radius }); }
        else for (let i = 0; i < e.hits; i++) g.shots.push({ at: start + (e.delay || 0) + 0.12 + i * (e.stream ? RULE.tick : 0.07), u, f, range, from: u.x, id: ++uid, i });
      } else if (e.control || e.poison) g.shots.push({ at: start + 0.15, u, f, range, from: u.x, id: ++uid, i: 0 });
      apply(u, e, innate, kind);
      if (innate) return;
      if (e.go === 'dash' && !e.back) { const t = ahead(u, e.travel)[0]; u.x = Math.min(LINE + 4, t ? Math.max(u.x, Math.min(t.x - 1.5, u.x + e.travel)) : u.x); }
      if (e.go === 'back') u.x = Math.max(PLAY.light + 2, u.x - e.travel * 0.4);
      if (e.go === 'ride') u.safe = Math.max(u.safe, g.t + 0.8);
      u.busy = Math.max(u.busy, start + Math.max(0.45, e.selfLock || 0));
    }
    const land = (shot) => {
      const { u, f, range, from } = shot, { e, shape: s } = f;
      const all = g.foes.filter((x) => x.hp > 0 && x.x >= from - 2 && x.x - x.wide <= from + range).sort((a, b) => a.x - b.x);
      let hit = [];
      if (s.kind === 'line') hit = all;
      else if (s.kind === 'blast') { const c = all[0]; if (c) { hit = g.foes.filter((x) => x.hp > 0 && Math.abs(x.x - c.x) - x.wide <= s.radius * 0.6); say('blast', { x: c.x, radius: s.radius * 0.6, el: u.p.elements[0] }); } } else hit = all.slice(0, 1);
      if (s.kind === 'line' && shot.i === 0) say('line', { x: from, range, el: u.p.elements[0], ride: e.go === 'ride' || /列車/.test(f.name + (u.p.c.skills[f.key] || '')) });
      if ((s.kind === 'shots' || s.kind === 'one') && hit[0]) say('shot', { x: from, to: hit[0].x, el: u.p.elements[0] });
      for (const x of hit) {
        if (e.power) hurtFoe(u, x, e.power, 'skill');
        if (shot.i === 0 && e.control) hold(x, e.control, e.controlName);
        if (shot.i === 0 && e.poison) sicken(u, x, e.poison);
        if (e.power && u.hp > 0) {
          spark(u, 'hit', x);
          if (e.healWhen === 'hit') heal(u, e.healRate ? maxHp(u) * e.heal / 100 : e.heal);
        }
      }
    };
    // 使って意味があるか
    const useful = (u, f) => {
      const { e } = f;
      if (aims(e) && ahead(u, rangeOf(u, f) * (e.field ? 0.7 : 1)).length) return true;
      if (aims(e)) return false;
      const near = ahead(u, Math.max(u.p.reach + 3, 6)).length > 0;
      if (e.heal && e.healWhen !== 'hit') return u.hp < maxHp(u) * 0.85;
      return near;
    };
    const fire = (u, f, kind) => {
      u.ready[kind] = g.t + u.p.cool[kind]; u.casts++;
      say('skill', { id: u.id, x: u.x, name: f.title, kind });
      for (let i = 0; i < f.times; i++) cast(u, f);
      spark(u, kind);
      if (kind === 'active') {
        const again = u.p.innate.find((x) => x.e.again)?.e.again;
        if (again && roll() < again) { say('skill', { id: u.id, x: u.x, name: f.title, kind, again: true }); cast(u, f); }
      }
    };

    // ---- 遊ぶ人の操作 ----
    g.call = (i) => {
      const card = g.cards[i];
      if (g.over || !card?.p || card.unit || g.t < card.wait || g.sp < card.p.cost) return false;
      g.sp -= card.p.cost; card.unit = enter(card.p, card);
      say('enter', { id: card.unit.id, x: card.unit.x });
      return true;
    };
    g.cheer = (i) => {
      const u = g.cards[i]?.unit, cost = u && g.cheerCost(u);
      if (g.over || !cost || g.sp < cost) return false;
      g.sp -= cost; u.cheer++; heal(u, maxHp(u) * PLAY.cheerHeal);
      say('cheer', { id: u.id, x: u.x });
      return true;
    };
    g.turn = (i, mode) => {
      const u = g.cards[i]?.unit;
      if (g.over || !u) return false;
      u.mode = mode || (u.mode === 'go' ? 'back' : 'go');
      return true;
    };
    g.special = (i) => {
      const u = g.cards[i]?.unit;
      if (g.over || !u?.p.special || g.t < u.ready.special || g.t < u.busy || g.t < u.stop) return false;
      if (u.mode === 'back') u.mode = 'go';
      fire(u, u.p.special, 'special');
      return true;
    };
    g.brighten = () => {
      const cost = g.lampCost();
      if (g.over || cost === null || g.sp < cost) return false;
      g.sp -= cost; g.lamp++; say('lamp', {});
      return true;
    };

    // ---- 敵 ----
    const level = () => (stage.endless ? stage.lv + (g.wave - 1) * 0.9 : stage.lv);
    function appear(key) {
      const lord = key.endsWith('*'), d = FOES[key.replace('*', '')], k = 1 + PLAY.grow * (level() - 1), boss = lord || !!d.boss;
      const hp = PLAY.foeHp * d.hp * k * (lord ? LORD.hp : 1);
      const f = {
        id: ++uid, key: key.replace('*', ''), d, name: lord ? `${d.name}のぬし` : d.name, el: d.el, boss, lord, hp, maxHp: hp, atk: PLAY.foeAtk * d.atk * k * (lord ? LORD.atk : 1),
        x: L + 1 + roll(), size: d.size * (lord ? LORD.size : 1), spd: d.spd * PLAY.foePace * (lord ? LORD.spd : 1), reach: d.reach || 1.8, ai: d.ai || 'melee',
        trick: lord ? LORD.trick : d.trick, nextTrick: g.t + 14, summon: d.summon, nextSummon: g.t + 18, next: g.t + 1, stop: 0, venom: null, slot: roll(), tired: 0, cast: 0, held: 0,
      };
      f.wide = f.size * 0.45; f.reach += f.wide;
      g.foes.push(f);
      say('appear', { id: f.id, boss, name: f.name });
    }
    function startWave() {
      g.wave++;
      const wave = stage.endless ? endlessWave(g.wave, roll) : stage.waves[g.wave - 1];
      let at = g.t + 0.5;
      const line = wave.flatMap(([key, n]) => Array.from({ length: n }, () => key));
      line.sort((a, b) => /\*/.test(a) - /\*/.test(b) || !!FOES[a.replace('*', '')].boss - !!FOES[b.replace('*', '')].boss || roll() - 0.5);
      for (const key of line) { g.queue.push({ at, key }); at += 1.1 + roll() * 0.9; }
      g.nextWave = at + PLAY.waveGap;
      say('wave', { n: g.wave, last: g.wave === g.waves });
    }
    const target = (f) => g.units.filter((u) => u.hp > 0 && u.x <= f.x + 1 && u.x >= f.x - f.reach).sort((a, b) => b.x - a.x);
    function foeActs(f, dt) {
      if (f.venom && g.t >= f.venom.next) {
        const { u } = f.venom;
        damageFoe(f, RULE.poison * powerOf(u) * element(u.p.elements, f.el), 'venom', 1, u);
        f.venom.next += 1;
        if (f.venom && f.venom.next > f.venom.end + 0.01) f.venom = null;
        if (f.hp <= 0) return;
      }
      if (g.t < f.stop) { if (f.cast && f.cast > g.t) f.cast += dt; return; }
      if (f.cast) return; // 大技の予告中は動かない
      const near = target(f), light = f.x - f.reach <= PLAY.light;
      if (f.trick && g.t >= f.nextTrick && (near.length || light || g.units.some((u) => u.x > f.x - f.trick.span))) {
        f.cast = g.t + 2.3; f.nextTrick = g.t + 13;
        g.zones.push({ f, x0: f.x - f.trick.span, x1: f.x + 1, at: f.cast, from: g.t, id: ++uid });
        say('trick', { id: f.id, name: f.trick.name, x: f.x });
        return;
      }
      if (f.summon && g.t >= f.nextSummon) { f.nextSummon = g.t + 16; g.queue.push({ at: g.t + 0.3, key: f.summon }, { at: g.t + 1.2, key: f.summon }); }
      if (near.length || light) {
        f.act = 'fight';
        if (g.t < f.next) return;
        f.next = g.t + PLAY.foeInterval * (0.9 + roll() * 0.2); f.hitAt = g.t;
        if (near.length) {
          const first = near[0];
          say('strike', { id: f.id, x: f.x, to: first.x, ai: f.ai });
          if (f.ai === 'lob') for (const u of g.units.filter((u) => u.hp > 0 && Math.abs(u.x - first.x) < 2.2)) hurtUnit(u, f.atk * (u === first ? 1 : 0.6), f, f.reach);
          else if (f.ai === 'line') near.forEach((u, i) => hurtUnit(u, f.atk * (i ? 0.7 : 1), f, f.reach));
          else hurtUnit(first, f.atk, f, f.reach);
        } else { say('strike', { id: f.id, x: f.x, to: PLAY.light, ai: f.ai }); hurtLight(f.atk * (f.boss ? 1.6 : 1)); }
        return;
      }
      f.act = 'walk';
      // 壁。回りこむ時間だけ止まる
      for (const w of g.walls) {
        if (f.x > w.x && f.x - f.spd * dt - f.wide <= w.x && !w.held.has(f.id)) { w.held.add(f.id); f.held = g.t + Math.min(w.end - g.t, detour(w.e, f.d.spd * PLAY.foePace)) * (f.boss ? 0.5 : 1); }
      }
      if (g.t < f.held) { f.act = 'wait'; return; }
      f.x -= f.spd * dt;
    }

    // ---- 味方の動き ----
    function unitActs(u, dt) {
      if (g.t < u.mendEnd) heal(u, u.mend * dt);
      if (g.t >= u.leave) { u.x -= 7 * dt; u.act = 'back'; if (u.x < -3) u.hp = 0; return; }
      if (g.t < u.stop) { u.act = 'stop'; return; }
      if (g.t < u.busy) { u.act = 'cast'; return; }
      const pace = u.p.speed * boost(u, 'speed') * PLAY.pace;
      if (u.mode === 'back') {
        const to = PLAY.light + 2 + u.slot * 2;
        u.act = u.x > to + 0.1 ? 'back' : 'rest';
        u.x = Math.max(Math.min(u.x, to), u.x - pace * PLAY.retreat * dt);
        if (u.x < PLAY.camp) heal(u, maxHp(u) * PLAY.rest * dt);
        return;
      }
      const near = ahead(u, u.p.reach);
      if (u.p.active && g.t >= u.ready.active && useful(u, u.p.active)) { fire(u, u.p.active, 'active'); return; }
      if (u.leave !== Infinity && u.p.special && !u.done && useful(u, u.p.special)) { u.done = true; fire(u, u.p.special, 'special'); return; } // 助けに来た仲間は、必殺技を1回出す
      if (near.length) {
        u.act = 'fight';
        if (g.t >= u.next) {
          u.next = g.t + u.p.interval / boost(u, 'rapid'); u.hitAt = g.t;
          say('shot', { x: u.x, to: near[0].x, el: u.p.elements[0], id: u.id, basic: true });
          hurtFoe(u, near[0], RULE.basicPower, 'basic');
          spark(u, 'hit', near[0]);
        }
        return;
      }
      const to = LINE - (u.p.role === 'front' ? 0 : u.p.role === 'mid' ? 3 : 6) - u.slot * 2.2;
      u.act = u.x < to - 0.1 ? 'walk' : 'idle';
      u.x = u.x > to ? u.x : Math.min(to, u.x + pace * dt);
    }

    function tick(dt) {
      g.t += dt;
      g.sp = Math.min(g.spMax(), g.sp + g.spRate() * dt);
      // 波
      const left = g.foes.length + g.queue.length;
      if (g.wave < g.waves && (g.t >= g.nextWave || (!left && g.wave > 0 && g.t >= (g.calm ??= g.t + PLAY.waveRest)))) { g.calm = undefined; startWave(); }
      if (left) g.calm = undefined;
      g.queue = g.queue.filter((q) => { if (g.t < q.at) return true; appear(q.key); return false; });
      // 仲間救援
      if (others.length && g.t >= helpAt && g.foes.length) {
        helpAt = g.t + helpEvery;
        const u = enter(others[Math.floor(roll() * others.length)], null, 0);
        u.leave = g.t + PLAY.helpStay; u.ready.active = g.t; u.x = PLAY.light;
        const lead = Math.min(...g.foes.map((f) => f.x));
        u.x = Math.max(PLAY.light, Math.min(LINE, lead) - u.p.reach - 2);
        say('help', { id: u.id, x: u.x, name: u.p.c.name });
      }
      for (const u of g.units) if (u.hp > 0) unitActs(u, dt);
      for (const f of g.foes) if (f.hp > 0) foeActs(f, dt);
      g.shots = g.shots.filter((s) => { if (g.t < s.at) return true; land(s); return false; });
      g.fields = g.fields.filter((d) => {
        if (g.t < d.end) return true;
        say('blast', { x: d.x, radius: d.radius, el: d.u.p.elements[0] });
        for (const f of g.foes) if (f.hp > 0 && Math.abs(f.x - d.x) - f.wide <= d.radius) hurtFoe(d.u, f, d.e.power, 'skill');
        return false;
      });
      g.zones = g.zones.filter((z) => {
        if (z.f.hp <= 0) return false;
        z.at = z.f.cast;
        if (g.t < z.at) return true;
        z.f.cast = 0; z.f.next = g.t + 1;
        const { trick } = z.f;
        say('boom', { x0: z.x0, x1: z.x1 });
        for (const u of g.units) {
          if (u.hp <= 0 || u.x < z.x0 || u.x > z.x1) continue;
          hurtUnit(u, z.f.atk * trick.power, z.f, 99);
          if (u.hp > 0 && trick.push) u.x = Math.max(PLAY.light + 1, u.x - trick.push);
          if (u.hp > 0 && trick.stun && !u.p.innate.some((x) => /スタン|デバフ/.test(x.e.resist || ''))) u.stop = g.t + trick.stun;
        }
        if (z.x0 <= PLAY.light) hurtLight(z.f.atk * trick.power * 0.6);
        return false;
      });
      g.walls = g.walls.filter((w) => g.t < w.end);
      g.foes = g.foes.filter((f) => f.hp > 0);
      g.units = g.units.filter((u) => u.hp > 0);
      if (g.light <= 0) finish(false);
      else if (g.wave >= g.waves && !g.foes.length && !g.queue.length) finish(true);
    }
    function finish(win) {
      const rest = g.light / g.lightMax, goals = [win, win && rest >= PLAY.goal.light, win && g.falls <= PLAY.goal.falls];
      g.over = { win, goals, stars: goals.filter(Boolean).length, rest, wave: g.wave, kills: g.kills, falls: g.falls, t: g.t };
      say('over', g.over);
    }
    g.step = (sec) => { for (let n = Math.round(sec / PLAY.step); n > 0 && !g.over; n--) tick(PLAY.step); };
    return g;
  }

  /* おまかせ操作。0.2秒くらいごとに呼ぶ。dodge を付けると、敵の大技もよける（強さを測るときだけ使う） */
  const ORDER = { front: 0, mid: 1, back: 2 };
  function pilot(g, dodge) {
    const out = g.cards.filter((c) => c.unit).length, goal = g.t < 25 ? 3 : 5;
    if (g.lamp < goal && (out || g.t < 4) && g.sp >= g.lampCost()) g.brighten();
    const line = g.cards.map((card, i) => ({ card, i })).filter((x) => x.card.p).sort((a, b) => ORDER[a.card.p.role] - ORDER[b.card.p.role]);
    for (const { card, i } of line) {
      const u = card.unit;
      if (!u) { g.call(i); continue; }
      const hp = u.hp / g.maxHp(u), danger = dodge && g.zones.some((z) => u.x > z.x0 && z.at - g.t < 2.1);
      if (u.mode === 'go' && g.foes.some((f) => f.x - u.x < 14)) g.special(i);
      if (danger || (u.mode === 'go' && hp < (dodge ? 0.35 : 0.22))) g.turn(i, 'back');
      else if (u.mode === 'back' && hp > 0.8) g.turn(i, 'go');
      if (out === line.length && hp < 0.7 && g.sp > g.spMax() * 0.6) g.cheer(i);
    }
  }
  function rehearse(team, stage, { roster = team, seed = 1, dodge = false, limit = 700 } = {}) {
    const g = create({ team, stage, roster, seed });
    while (!g.over && g.t < limit) { g.step(0.2); g.events.length = 0; pilot(g, dodge); }
    return g;
  }

  /* おまかせ編成。査定と属性の相性からよさそうな組をいくつか作り、頭の中で1回ずつ戦わせて、いちばん良かった組を選ぶ。
   * keep は必ず入れるキャラ */
  function suggest(list, stage, keep = []) {
    const foes = stage.endless ? [] : [...new Set(stage.waves.flat().map(([k]) => FOES[k.replace('*', '')]))];
    const worth = (c) => (c.a?.total || 2000) / 1000 * (foes.length ? foes.reduce((t, f) => t + element(c.elements, f.el) / Math.sqrt(element(f.el, c.elements)), 0) / foes.length : 1);
    const pool = list.filter((c) => prepare(c) && !keep.includes(c)).map((c) => ({ c, w: worth(c) })).sort((a, b) => b.w - a.w);
    const roll = dice(7), tries = new Map();
    for (let n = 0; n < 60 && tries.size < 12; n++) {
      const team = [...keep];
      for (const { c } of n ? pool.map((x) => ({ ...x, w: x.w * (0.5 + roll()) })).sort((a, b) => b.w - a.w) : pool) {
        if (team.length < PLAY.team && teamCost([...team, c]) <= stage.cap) team.push(c);
      }
      tries.set(team.map((c) => c.id).sort().join(), team);
    }
    let best = keep, score = -Infinity;
    for (const team of tries.values()) {
      if (!team.length) continue;
      const g = rehearse(team, stage, { seed: 3, dodge: true, limit: 420 });
      const s = (g.over?.win ? 100 + g.over.stars * 10 : 0) + g.wave * 5 + g.light / g.lightMax * 10 - g.falls - g.t / 100 * (g.over?.win ? 1 : 0);
      if (s > score) { score = s; best = team; }
    }
    return best;
  }

  return { PLAY, FOES, STAGES, ENDLESS, create, prepare, pilot, rehearse, suggest, teamCost };
});
