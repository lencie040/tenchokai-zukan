/* 天鳥界キャラクター図鑑 — 対戦予想
 *
 * 2体を1対1で何度も戦わせて、勝率を出します。
 * ステータスの換算とスキルの読みかた、属性の相性は査定（satei.js）と同じものを使います。
 * 属性の相性と「決闘のダメージは2倍」は、天鳥界オンラインの決まりに合わせています。
 * 数字を調整したいときは DUEL だけを書き換えてください。
 */
(function (root, make) {
  const node = typeof module === 'object' && module.exports;
  const api = make(node ? require('./satei.js') : root.Satei);
  if (node) module.exports = api;
  else root.Battle = api;
})(typeof self !== 'undefined' ? self : this, function (Satei) {
  'use strict';
  const { RULE, SLOTS, INNATE, STATS, landed, detour, CHART, element, splitSkill, readSkill, convert } = Satei;

  const DUEL = {
    fights: 1000,  // 何回戦わせて勝率を出すか
    luck: 0.5,     // 腕前や調子の差。1戦ごとに、与えるダメージがここまで上下する
    time: 90,      // これより長引いたら、残りHPの割合で決める（秒）
    start: 20,     // はじめの間合い（m）
    reach: 10,     // 通常攻撃の射程（m）
    cast: 0.5,     // スキルを1回出すのにかかる時間（秒）。そのあいだ、ほかの攻撃はできない
    flight: 25,    // 攻撃が飛んでいく速さ（m/秒）。ゲームの弾や列車とほぼ同じ
    miss: 0.1,     // 同じ速さの相手でも、スキルはこの割合ではずれる
    // ここから下はゲームの決闘と同じ
    damage: 2,     // 決闘ではダメージが2倍
    spread: 0.1,   // 1発ごとのダメージのばらつき
    step: 0.1,     // 計算の細かさ（秒）
  };
  const PIN = /スタン|凍結|石化|睡眠|麻痺|拘束/; // 歩けなくなり、攻撃もかわせなくなる効果
  const BOOSTS = ['attack', 'rapid', 'speed', 'armor', 'cut'];

  // いつも同じ結果になる乱数
  const dice = (seed) => () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };

  // 戦う前の準備。数値がそろっていないキャラは戦えない
  function prepare(c, foe, plain) {
    const st = c?.stats || {};
    if (STATS.some((k) => !Number.isFinite(st[k]))) return null;
    const fx = Object.fromEntries(SLOTS.map(({ key }) => [key, readSkill(c.skills?.[key])?.effects]));
    const passive = fx.passive || {}, body = convert(st, passive.faster);
    const giver = ['special', 'active'].find((k) => fx[k]?.grant);
    const kit = ['weapon', 'special', 'active'].filter((k) => fx[k]).map((key) => {
      const e = fx[key];
      return {
        key, e, aims: !!(e.power || e.control || e.poison), owned: key === 'weapon' && !!giver, // owned = 手に入れた数だけ使える
        // 扇形に広がる攻撃は、半分くらい当たる近さまで待ってから使う
        range: e.fan ? Math.min(e.range, 2 * RULE.body * e.range / e.fan) : e.range ?? Math.max(DUEL.reach, e.travel || 0),
        wait: RULE.cooldown[key === 'active' ? 'active' : 'special'] / body.haste,
        beat: e.hitsWhy === '毎秒' ? 1 : e.stream ? RULE.tick : 0, // 続けて当たる間隔（秒）
      };
    });
    const ranges = kit.filter((s) => s.aims).map((s) => s.range);
    return {
      ...body, def: st.def, passive, kit, innate: INNATE.filter((k) => fx[k]).map((key) => ({ key, e: fx[key] })), edge: plain ? 1 : element(c.elements, foe.elements),
      reach: Math.max(DUEL.reach, ...ranges), near: Math.min(DUEL.reach, ...ranges), // いちばん遠くから届く距離と、近づきたい距離（m）
      boosts: SLOTS.filter(({ key }) => fx[key] && BOOSTS.some((k) => fx[key][k])).map(({ key }) => ({ key, e: fx[key] })),
    };
  }

  // 1戦。tell を渡すと、できごとを順番に知らせる
  function fight(a, b, seed, tell) {
    const roll = dice(seed);
    const two = [a, b].map((p, i) => ({
      i, p, hp: p.maxHp, shield: 0, shots: [], until: {}, level: 0, stock: 0,
      tone: 1 + (roll() * 2 - 1) * DUEL.luck, next: roll() * p.interval,
      ready: { active: 0, special: 0, weapon: 0 }, busy: 0, lock: 0, stop: 0, pin: 0, block: 0, raised: 0, venom: null, safe: 0, last: null, mend: 0, mendEnd: 0, echo: null, revive: 0,
    }));
    two[0].foe = two[1]; two[1].foe = two[0];
    let t = 0, gap = DUEL.start, casts = 0;

    // だんだん上がる強化が、いま何段階か。しばらく使わないと下がる
    const steps = (me, { climb: c }) => Math.max(0, me.level - (c.fade ? Math.floor((t - me.raised) / c.fade + 1e-9) : 0));
    // 効いている強化をかけ合わせる
    const boost = (me, stat) => {
      let m = 1;
      for (const { key, e } of me.p.boosts) {
        if (!e[stat] || t >= (me.until[key] ?? 0) || (e.pinch && me.hp > me.p.maxHp * e.pinchAt)) continue;
        m *= stat === 'cut' ? 1 - Math.min(90, e.cut) / 100
          : e.climb?.stat === stat && e.when ? Math.min(e.climb.to, 1 + (e.climb.from - 1) * steps(me, e)) : e[stat];
      }
      return m;
    };
    const heal = (me, v, cast) => {
      const real = Math.min(me.p.maxHp - me.hp, v);
      if (real > 0) { me.hp += real; tell?.({ t, who: me.i, type: 'heal', cast, value: real }); }
    };
    // 自分にかかる効果
    const apply = (me, e, key, cast) => {
      const one = e.heal && (e.healRate ? me.p.maxHp * e.heal / 100 : e.heal), long = e.lasts ?? (INNATE.includes(key) ? Infinity : RULE.lasting);
      if (e.healWhen === 'use' || (e.healWhen === 'hit' && INNATE.includes(key))) heal(me, one, cast);
      if (e.healWhen === 'second' || e.healWhen === 'every') { me.mend = one / (e.healEach || 1); me.mendEnd = t + long; me.mendCast = cast; }
      if (BOOSTS.some((k) => e[k])) me.until[key] = t + long;
      if (e.climb) { me.level = Math.min(Math.round((e.climb.to - 1) / (e.climb.from - 1)), steps(me, e) + 1); me.raised = t; }
      if (e.wall) { // 相手は、回りこむまで近づけず、攻撃もできない
        const sec = detour(e, me.foe.p.speed * boost(me.foe, 'speed'));
        me.foe.block = Math.max(me.foe.block, t + sec);
        tell?.({ t, who: me.i, type: 'wall', cast, value: sec });
      }
      if (e.immune) me.safe = Math.max(me.safe, t + e.immune);
      if (e.shield || e.body > 1) me.shield = Math.max(me.shield, (e.shield || 0) + me.p.maxHp * ((e.body || 1) - 1));
      if (e.revive) me.revive = e.revive;
      if (e.grant) me.stock += e.grant;
    };
    const stops = (me, e) => e.control && !me.p.innate.some(({ e: x }) => x.resist === e.controlName || x.resist === 'デバフ');
    const hold = (me, e, key, cast) => { // me を止める
      if (!stops(me, e)) return;
      me.stop = Math.max(me.stop, t + e.control);
      if (PIN.test(e.controlName)) me.pin = me.stop;
      tell?.({ t, who: 1 - me.i, type: 'stop', key, cast, value: e.control });
    };
    // 倒れたときに、復活の予約があれば立ち上がる
    const fall = (x) => {
      if (x.hp > 0 || !x.revive) return;
      x.hp = x.p.maxHp * x.revive; x.revive = 0;
      tell?.({ t, who: x.i, type: 'revive', value: x.hp });
    };
    const hurt = (x, v) => { const held = Math.min(x.shield, v); x.shield -= held; x.hp -= v - held; };
    // 前に受けたダメージを、そのまま相手に返す。属性や防御力は関係しない
    const returns = (me, e) => e.reflect && me.last && me.last.range <= (e.within ?? Infinity);
    const reflect = (me, e, key, cast) => {
      const v = t < me.foe.safe ? 0 : me.last.v * e.reflect;
      hurt(me.foe, v);
      tell?.({ t, who: me.i, type: 'hit', key, cast, value: v });
      fall(me.foe);
    };
    // 毒。1秒ごとにダメージ。もう一度かかると、時間が延びる
    const sicken = (me, e, key, cast) => { me.foe.venom = { next: t + 1, ...me.foe.venom, end: t + e.poison, key, cast }; };
    const sting = (me) => {
      const { p, foe } = me, v = foe.venom;
      if (!v || t < v.next - 1e-9) return;
      const d = t < foe.safe ? 0 : RULE.poison * p.atkF * boost(me, 'attack') * p.edge * DUEL.damage * me.tone / (1 + foe.p.def / 100 * boost(foe, 'armor')) * boost(foe, 'cut');
      hurt(foe, d);
      tell?.({ t, who: me.i, type: 'hit', key: v.key, cast: v.cast, value: d });
      v.next += 1;
      if (v.next > v.end + 1e-9) foe.venom = null;
      fall(foe);
    };
    // パッシブと特殊属性のきっかけ
    const spark = (me, when) => { for (const { key, e } of me.p.innate) if (e.when === when) trigger(me, e, key); };
    const trigger = (me, e, key) => {
      if ((e.chance && roll() >= e.chance) || (e.pinch && me.hp > me.p.maxHp * e.pinchAt)) return;
      if (e.power) for (let i = 0; i < e.hits; i++) me.shots.push({ at: t + DUEL.step, e, key, cast: 0 });
      else if (e.control) hold(me.foe, e, key);
      if (e.poison) sicken(me, e, key);
      if (returns(me, e)) reflect(me, e, key);
      apply(me, e, key);
    };
    const strike = (me, { e, key, cast }) => {
      const { p, foe } = me;
      const faster = foe.p.speed * boost(foe, 'speed') - p.speed * boost(me, 'speed'); // 相手より速いほど、かわしやすい
      // 通常攻撃は相手を追いかけるので、かならず当たる（ゲームと同じ）。動けない相手には、スキルもかならず当たる
      if (e.field && gap > e.range) { tell?.({ t, who: me.i, type: 'miss', key, cast }); return; } // 中にいなければ当たらず、いればかならず当たる
      if (key !== 'basic' && !e.field && t >= foe.pin && t >= foe.lock && roll() < Math.min(0.9, DUEL.miss + faster * RULE.dodge)) { tell?.({ t, who: me.i, type: 'miss', key, cast }); return; }
      if (e.power) {
        const raw = e.power * p.atkF * boost(me, 'attack') * p.edge * DUEL.damage * me.tone * (1 + (roll() * 2 - 1) * DUEL.spread);
        const v = t < foe.safe ? 0 : raw / (1 + foe.p.def / 100 * boost(foe, 'armor')) * boost(foe, 'cut');
        hurt(foe, v);
        // 通常攻撃も、射程10mの攻撃として返せる
        if (v > 0) foe.last = { v, range: key === 'basic' ? DUEL.reach : e.range ?? e.travel ?? DUEL.reach };
        tell?.({ t, who: me.i, type: 'hit', key, cast, value: v });
        if (v > 0) {
          if (e.drain || p.passive.drain) heal(me, v * (e.drain || p.passive.drain) / 100, e.drain && cast);
          if (e.healWhen === 'hit' && !INNATE.includes(key)) heal(me, e.healRate ? p.maxHp * e.heal / 100 : e.heal, cast);
          if (!INNATE.includes(key)) spark(me, 'hit'); // 追加ダメージが、また追加ダメージを呼ぶことはない
          if (foe.hp > 0) spark(foe, 'damage');
        }
      }
      if (e.control) hold(foe, e, key, cast);
      if (e.poison) sicken(me, e, key, cast);
      fall(foe);
    };

    const useful = (me, { key, e, aims, range, owned }) => {
      const { p, foe } = me, near = gap <= foe.p.reach;
      if (owned ? !me.stock : t < me.ready[key]) return false;
      if (aims && t < me.block) return false;
      if (aims && gap > (e.go === 'ride' ? Math.min(range, e.travel / 2) : range)) return false; // 乗る技は、近づかれてから使って通りぬける
      if (e.wall && !aims) return near && t >= foe.block && foe.next <= t + 2 * DUEL.step; // 相手が攻撃してくる直前に出す
      return e.power || e.poison || e.grant || (returns(me, e) && t >= foe.safe) || (e.control && t >= foe.stop && stops(foe, e))
        || (e.heal && e.healWhen !== 'hit' && e.healWhen !== 'start' && p.maxHp - me.hp >= (e.healRate ? p.maxHp * e.heal / 100 : e.heal) * (e.healWhen === 'second' ? e.lasts ?? RULE.lasting : 1))
        || (BOOSTS.some((k) => e[k]) && t >= (me.until[key] ?? 0)) || (e.immune && near) || ((e.shield || e.body) && !me.shield)
        || (e.revive && !me.revive) || (e.travel && !aims && near) || ([key, 'skill'].includes(p.passive.when) && near);
    };
    const use = (me, s, again) => {
      const { key, e } = s, { p } = me, cast = ++casts, from = t + (e.charge || 0), end = from + (e.selfLock || 0);
      if (!again) { if (s.owned) me.stock--; else me.ready[key] = t + s.wait; }
      tell?.({ t, who: me.i, type: 'use', key, cast, again, shots: e.power ? e.hits : 0 });
      me.lock = end; me.busy = Math.max(end, t + DUEL.cast); me.next += me.busy - t; // 溜めと硬直のあいだは、動けない
      const land = from + (e.delay || gap / DUEL.flight);
      if (e.power) for (let i = 0, n = landed(e, Math.max(1, gap)); i < n; i++) me.shots.push({ at: land + i * s.beat, e, key, cast });
      else if (e.control || e.poison) me.shots.push({ at: land, e, key, cast });
      if (returns(me, e)) reflect(me, e, key, cast);
      apply(me, e, key, cast);
      if (e.back) gap = Math.max(1, gap - e.travel) + e.back;
      else if (e.go) gap = e.go === 'back' ? gap + e.travel : e.go === 'ride' ? Math.abs(e.travel - gap) : Math.max(1, gap - e.travel);
      if (key === 'weapon' || again) return;
      spark(me, p.passive.when === 'skill' ? 'skill' : key);
      if (key === 'active' && p.passive.again && roll() < p.passive.again) me.echo = s;
    };
    const basic = { e: { power: RULE.basicPower }, key: 'basic', cast: 0 };
    const act = (me) => {
      const { p } = me;
      if (t < me.mendEnd) heal(me, me.mend * DUEL.step, me.mendCast);
      if (t < me.busy || t < me.stop) return;
      if (me.echo) { const s = me.echo; me.echo = null; use(me, s, true); return; }
      const s = p.kit.find((k) => useful(me, k));
      if (s) use(me, s);
      else if (t >= me.next && t >= me.block && gap <= DUEL.reach) { me.next = t + p.interval / boost(me, 'rapid'); me.shots.push({ ...basic, at: t + gap / DUEL.flight }); }
    };

    const end = (win, over) => ({ win: win.i, t, over, rest: Math.max(0, win.hp / win.p.maxHp), left: two.map((x) => Math.max(0, x.hp / x.p.maxHp)) });
    for (const me of two) for (const { key, e } of me.p.innate) if (!e.when) apply(me, e, key); // いつも効いているもの・はじめから付いているもの
    for (let n = 0; n * DUEL.step < DUEL.time; n++) {
      t = n * DUEL.step;
      let walk = 0; // 射程の短いほうが近づく。届く距離に入ったら、長いほうも自分の間合いまで寄る
      for (const { p, foe, lock, pin, block } of two) if (t >= lock && t >= pin && t >= block && gap > p.near && (p.reach <= foe.p.reach || gap <= foe.p.reach)) walk += p.speed * boost(foe.foe, 'speed') * DUEL.step;
      gap = Math.max(Math.min(gap, 1), gap - walk);
      const lead = roll() < 0.5 ? 0 : 1; // 同じ瞬間にどちらが先に動くかは、そのつど五分五分
      for (const me of [two[lead], two[1 - lead]]) {
        act(me);
        sting(me);
        for (let k = 0; k < me.shots.length && me.foe.hp > 0 && me.hp > 0; k++) {
          if (me.shots[k].at > t + 1e-9) continue;
          strike(me, me.shots[k]); me.shots.splice(k--, 1);
        }
        if (me.foe.hp <= 0) return end(me);
        if (me.hp <= 0) return end(me.foe); // 自分の攻撃を返されて倒れた
      }
      if (tell && n % 2 === 0) tell({ t, type: 'hp', hp: two.map((x) => Math.max(0, x.hp / x.p.maxHp)), gap });
    }
    const d = two[0].hp / a.maxHp - two[1].hp / b.maxHp;
    return end(two[d ? (d > 0 ? 0 : 1) : roll() < 0.5 ? 0 : 1], true);
  }

  // 何度も戦わせて、one の勝率を出す。even は、属性の相性を無しにする側（[one, two]）
  function predict(one, two, { fights = DUEL.fights, even = [] } = {}) {
    // 左右を入れ替えても同じ結果になるように、いつも番号順で戦わせる
    const flip = one.id > two.id, side = (i) => (flip ? 1 - i : i);
    const ready = [prepare(one, two, even[0]), prepare(two, one, even[1])];
    if (!ready[0] || !ready[1]) return null;
    const [a, b] = flip ? [ready[1], ready[0]] : ready;
    const all = [];
    for (let i = 1; i <= fights; i++) {
      const f = fight(a, b, i * 7919);
      all.push({ seed: i * 7919, win: side(f.win), t: f.t, rest: f.rest, over: f.over });
    }
    const rate = all.filter((f) => !f.win).length / fights;
    return { rate, all, replay: () => replay(a, b, flip, all, rate > 0.5 || (rate === 0.5 && !flip) ? 0 : 1) }; // ちょうど五分なら、番号の小さいほうが勝つ1戦を見せる
  }

  const middle = (list) => [...list].sort((x, y) => x - y)[list.length >> 1];
  // いちばんありそうな1戦のようす：予想どおりに終わった戦いのうち、長さと残りHPがまん中に近いもの
  function replay(a, b, flip, all, winner) {
    const won = all.filter((f) => f.win === winner), t = middle(won.map((f) => f.t)), rest = middle(won.map((f) => f.rest));
    const far = (f) => Math.abs(f.t - t) / t + Math.abs(f.rest - rest);
    const pick = won.reduce((x, y) => (far(y) < far(x) ? y : x));
    const curve = [], lines = [], casts = new Map(), who = (i) => (flip ? 1 - i : i);
    const end = fight(a, b, pick.seed, (e) => {
      if (e.type === 'hp') { curve.push([e.t, ...(flip ? [e.hp[1], e.hp[0]] : e.hp)]); return; }
      if (e.type === 'use') {
        const line = { t: e.t, who: who(e.who), key: e.key, again: e.again, shots: e.shots, hits: 0, miss: 0, damage: 0, heal: 0 };
        casts.set(e.cast, line); lines.push(line);
      } else if (e.type === 'revive') lines.push({ t: e.t, who: who(e.who), key: 'revive', heal: e.value });
      const line = casts.get(e.cast);
      if (!line) return;
      if (e.type === 'hit') { line.hits++; line.damage += e.value; line.at ??= e.t; }
      if (e.type === 'miss') line.miss++;
      if (e.type === 'stop') { line.stop = e.value; line.at ??= e.t; }
      if (e.type === 'wall') line.wall = e.value;
      if (e.type === 'heal') line.heal += e.value;
    });
    const last = end.left.map((x) => x);
    curve.push([end.t, ...(flip ? last.reverse() : last)]);
    return { win: winner, t: end.t, over: !!end.over, rest: end.rest, curve, lines };
  }

  // 勝敗を分けているもの。1つずつ抜いて（ステータスは相手と同じにして）戦わせると、勝率がどれだけ下がるかを見る
  function factors(one, two, result, fights = 400) {
    const pair = [one, two], base = result.all.slice(0, fights).filter((f) => !f.win).length / fights;
    const chance = (i, rate) => (i ? 1 - rate : rate);
    return pair.flatMap((me, i) => {
      const foe = pair[1 - i], list = [];
      const swap = (patch) => { const next = [...pair]; next[i] = { ...me, ...patch }; return next; };
      const add = (kind, key, next, options) => list.push({
        who: i, kind, key, was: chance(i, result.rate),
        // 抜いたときの勝率。同じ組み合わせの戦いどうしでくらべる
        measure: () => Math.max(0, Math.min(1, chance(i, result.rate) + chance(i, predict(...next, { fights, ...options }).rate) - chance(i, base))),
      });
      const giver = ['special', 'active'].find((k) => readSkill(me.skills?.[k])?.effects.grant);
      for (const { key } of SLOTS) {
        if (!splitSkill(me.skills?.[key]) || (giver && key === giver && splitSkill(me.skills.weapon))) continue;
        add('skill', key, swap({ skills: { ...me.skills, [key]: '', ...(giver && key === 'weapon' && { [giver]: '' }) } })); // 武器は、手に入れるスキルと合わせて1つ
      }
      if (element(me.elements, foe.elements) > 1) add('element', '', pair, { even: [!i, !!i] });
      for (const k of STATS) if (k !== 'com' && me.stats[k] > foe.stats[k]) add('stat', k, swap({ stats: { ...me.stats, [k]: foe.stats[k] } }));
      return list;
    });
  }

  return { DUEL, CHART, element, prepare, fight, predict, factors };
});
