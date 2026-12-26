/* 天鳥界キャラクター図鑑 — 空き枠さがし
 *
 * いまいるキャラを数えて、まだ少ないランク・属性・能力・持ち味を見つけ、次の1体のヒントを作ります。
 * 能力の見分けかたとコストの目安は、査定（satei.js）の結果をそのまま使います。
 * ヒントの出かたを変えたいときは TASTE だけを書き換えてください。
 */
(function (root, make) {
  const node = typeof module === 'object' && module.exports;
  const api = make(node ? require('./satei.js') : root.Satei);
  if (node) module.exports = api;
  else root.Gaps = api;
})(typeof self !== 'undefined' ? self : this, function (Satei) {
  'use strict';
  const { CHART, STATS, ABILITY_NAMES, traits } = Satei;

  const TASTE = {
    rest: ['Z'],      // ヒントに出さないランク（特別枠）
    world: '飛',      // 天鳥界なので、多くても出しつづける属性
    worldWeight: 0.4, // その属性の出やすさ（だれも持っていない属性が1）
    single: 0.3,      // 属性を1つだけにする割合
  };

  // 能力 → [分類, スキル文の例]。例は、そのまま書けば図鑑が読み取れる（tests/gaps.test.cjs で確かめている）
  const BOOK = {
    回復: ['守る', '攻撃ヒット時、自身のHPを即座に10回復'],
    シールド: ['守る', '戦闘開始時、自身にシールド(HP100)を付与する'],
    復活: ['守る', '戦闘開始時、自身に復活予約(30%)を付与する'],
    無敵: ['守る', '宙に2秒間浮く。浮いている間はダメージを受けない'],
    ダメージ軽減: ['守る', '6秒間、受けるダメージを30%減らす'],
    防御力アップ: ['守る', '攻撃を受けた時、7秒の間防御力が1.5倍になる'],
    最大HPアップ: ['守る', '最大HPが1.3倍になる'],
    妨害を受けない: ['守る', 'スタンを受けない'],
    攻撃力アップ: ['攻める', '常時攻撃力1.2倍'],
    攻撃速度アップ: ['攻める', '8秒間、攻撃速度が1.5倍になる'],
    スキルの再発動: ['攻める', 'アクティブスキル発動時、30%の確率でもう一回発動する'],
    再使用の短縮: ['攻める', 'スキルの再使用時間を20%短縮する'],
    毒: ['攻める', '前方8mの敵を5秒の間、毒状態にする'],
    ダメージ返し: ['攻める', '前回受けたダメージの50%を相手に与える'],
    突進: ['動く', '前方15mへ突進し、当たった敵は威力20のダメージ'],
    後方への回避: ['動く', '前方15mへ威力20の弾幕を放ち、後方へ10mジャンプ'],
    乗り物: ['動く', '大きな鳥に搭乗し、30m先まで飛ぶ。当たった敵は威力40のダメージ'],
    移動速度アップ: ['動く', '8秒間、移動速度1.5倍'],
    壁: ['止める', '前方10mに横幅6mの壁を作り出す。壁は8秒間持続する'],
    スタン: ['止める', '前方6mの敵を1.5秒スタンさせる'],
    暗闇: ['止める', '周囲7mの敵に暗闇を3秒間付与する'],
    凍結: ['止める', '前方8mの敵を2秒凍結させる'],
    石化: ['止める', '前方5mの敵を2秒石化させる'],
    睡眠: ['止める', '周囲6mの敵を2秒睡眠状態にする'],
    麻痺: ['止める', '攻撃ヒット時、20%の確率で1秒麻痺させる'],
    混乱: ['止める', '前方8mの敵を3秒混乱させる'],
    '恐怖・魅了': ['止める', '前方8mの敵を2秒魅了する'],
    沈黙: ['止める', '周囲8mの敵を4秒沈黙させる'],
    拘束: ['止める', '前方10mの敵を3秒拘束する'],
    鈍足: ['止める', '前方12mへ威力20の玉を放つ。当たった敵を4秒鈍足にする'],
    攻撃力ダウン: ['止める', '周囲8mの敵の攻撃力を20%下げる。効果は5秒間続く'],
  };
  const NAMES = [...new Set([...Object.keys(BOOK), ...ABILITY_NAMES])];
  const GROUPS = [...new Set(Object.values(BOOK).map(([g]) => g))];
  // 「スタン無効」「デバフ無効」などは、まとめて1つに数える
  const powers = (c) => new Set(traits(c).filter((t) => t.from !== 'elements').map((t) => (/.無効$/.test(t.name) ? '妨害を受けない' : t.name)));

  const mean = (a) => a.reduce((t, x) => t + x, 0) / a.length;
  const pairKey = (a, b) => (b && b !== a ? `${a}・${b}` : a);

  // 顔ぶれを数える。list の c.a は査定の結果
  function survey(list, order) {
    const kinds = Object.keys(CHART);
    for (const c of list) for (const e of c.elements) if (!kinds.includes(e)) kinds.push(e);
    const pairs = new Map();
    for (const c of list) {
      if (!c.elements.length) continue;
      const key = pairKey(...c.elements);
      pairs.set(key, [...(pairs.get(key) || []), c]);
    }
    const own = new Map(list.map((c) => [c, powers(c)]));
    const names = [...new Set([...NAMES, ...[...own.values()].flatMap((s) => [...s])])];
    const abilities = names.map((name) => ({ name, group: BOOK[name]?.[0] || 'そのほか', example: BOOK[name]?.[1] || '', owners: list.filter((c) => own.get(c).has(name)) }));

    // ランクごとのコスト。いないランクは、となりのランクから見当をつける
    const ranks = [...order, ...new Set(list.map((c) => c.rank).filter((r) => r && !order.includes(r)))].map((rank) => {
      const owners = list.filter((c) => c.rank === rank), costs = owners.map((c) => c.cost).filter(Number.isFinite);
      return { rank, owners, low: Math.min(...costs), high: Math.max(...costs), cost: costs.length ? mean(costs) : null };
    });
    const known = ranks.map((r, i) => ({ i, cost: r.cost })).filter((r) => r.cost !== null);
    ranks.forEach((r, i) => {
      if (r.cost !== null || known.length < 2) return;
      const up = known.filter((k) => k.i < i).slice(-2), down = known.filter((k) => k.i > i).slice(0, 2);
      const [a, b] = up.length && down.length ? [up.at(-1), down[0]] : up.length ? up : down;
      r.cost = Math.max(0.5, a.cost + (b.cost - a.cost) * (i - a.i) / (b.i - a.i));
    });

    // 持ち味：全キャラの平均とくらべて、いちばん高いステータス
    const full = list.filter((c) => STATS.every((k) => Number.isFinite(c.stats[k])));
    const usual = Object.fromEntries(STATS.map((k) => [k, mean(full.map((c) => c.stats[k])) || 1]));
    const best = (c) => STATS.reduce((a, b) => (c.stats[b] / usual[b] > c.stats[a] / usual[a] ? b : a));
    const stats = STATS.map((key) => ({ key, owners: full.filter((c) => best(c) === key) }));

    // コスト → 査定値の目安。いまいるキャラの真ん中を通る直線
    const dots = list.filter((c) => c.a && Number.isFinite(c.cost)), mx = mean(dots.map((c) => c.cost)), my = mean(dots.map((c) => c.a.total));
    const wide = dots.reduce((t, c) => t + (c.cost - mx) ** 2, 0), slope = dots.reduce((t, c) => t + (c.cost - mx) * (c.a.total - my), 0) / wide;
    const guide = (cost) => (dots.length > 2 && wide > 0 ? Math.round((my + slope * (cost - mx)) / 10) * 10 : null);

    return { size: list.length, kinds, pairs, abilities, ranks, stats, guide };
  }

  // 次の1体のヒントを count 個。少ないものほど出やすい。els で属性を決めておける（1つめのヒントだけ）
  function hints(s, count = 3, { roll = Math.random, els = null } = {}) {
    const used = { rank: new Set(), kind: new Set(), power: new Set(), stat: new Set() };
    const pick = (items, weight, seen) => {
      const fresh = items.filter((x) => weight(x) > 0), left = seen ? fresh.filter((x) => !seen.has(x)) : fresh, from = left.length ? left : fresh;
      let at = roll() * from.reduce((t, x) => t + weight(x), 0);
      const got = from.find((x) => (at -= weight(x)) < 0) ?? from.at(-1);
      seen?.add(got);
      return got;
    };
    const few = (n) => 1 / (1 + n) ** 2;
    const leads = (e) => [...s.pairs].reduce((t, [, cs]) => t + cs.filter((c) => c.elements[0] === e).length, 0);
    const holds = (e) => [...s.pairs].reduce((t, [, cs]) => t + cs.filter((c) => c.elements.includes(e)).length, 0);
    const mates = (a) => s.kinds.filter((b) => b !== a && !s.pairs.has(pairKey(a, b)));
    return Array.from({ length: count }, (_, i) => {
      const rank = pick(s.ranks, (r) => (TASTE.rest.includes(r.rank) ? 0 : few(r.owners.length)), used.rank);
      let pair = i === 0 && els;
      if (!pair) {
        const a = pick(s.kinds, (e) => (mates(e).length || !s.pairs.has(e) ? few(leads(e)) : 0), used.kind);
        const alone = !s.pairs.has(a) && (roll() < TASTE.single || !mates(a).length);
        pair = !a ? [] : alone ? [a] : [a, pick(mates(a), (e) => (e === TASTE.world ? TASTE.worldWeight : few(holds(e))))];
      } else used.kind.add(pair[0]);
      const power = pick(s.abilities.filter((x) => x.example), (x) => few(x.owners.length) ** 1.5, used.power);
      const stat = pick(s.stats, (x) => few(x.owners.length), used.stat);
      const cost = rank.cost === null ? null : Math.round(rank.cost * 10) / 10;
      return { rank, elements: pair, power, stat, cost, total: cost === null ? null : s.guide(cost) };
    });
  }

  return { TASTE, BOOK, GROUPS, survey, hints, pairKey };
});
