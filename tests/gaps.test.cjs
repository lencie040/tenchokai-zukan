const test = require('node:test');
const assert = require('node:assert/strict');
const Satei = require('../js/satei.js');
const Gaps = require('../js/gaps.js');
const Sheet = require('../js/data.js');

const ORDER = ['Z', 'SSS', 'SS', 'S', 'A', 'B', 'C', 'D', 'E'];
const make = (id, rank, cost, elements, skills = {}, stats = {}) => ({ id, no: String(id), rank, cost, elements, skills, stats: { hp: 50, atk: 50, def: 50, com: 50, spd: 50, int: 50, ...stats }, a: { total: 1800 + 300 * cost } });
const dice = (n) => () => { n = (n * 48271) % 2147483647; return n / 2147483647; };

test('スキル文の例は、書いてある能力として読める', () => {
  for (const name of Satei.ABILITY_NAMES) assert.ok(Gaps.BOOK[name], `${name} の例が無い`);
  for (const [name, [, text]] of Object.entries(Gaps.BOOK)) {
    const got = Satei.traits({ elements: [], skills: { active: `「例」${text}` } }).map((t) => t.name);
    assert.ok(got.includes(name === '妨害を受けない' ? 'スタン無効' : name), `${name}: ${text} → ${got}`);
    assert.equal(Satei.readSkill(`「例」${text}`).unread, false, name);
  }
});

test('ランク・属性・能力・持ち味を数える', () => {
  const s = Gaps.survey([
    make(1, 'S', 4, ['氷', '飛'], { active: '「あ」前方6mの敵を2秒スタンさせる' }, { hp: 90 }),
    make(2, 'S', 3.8, ['飛', '氷'], { passive: '「い」スタンを受けない' }, { spd: 90 }),
    make(3, 'C', 1.7, ['草'], {}, { hp: 80 }),
  ], ORDER);
  assert.equal(s.ranks.find((r) => r.rank === 'S').owners.length, 2);
  assert.deepEqual([...s.pairs.keys()], ['氷・飛', '飛・氷', '草']); // 1番めと2番めが逆なら、別の組み合わせ
  const of = (name) => s.abilities.find((x) => x.name === name).owners.map((c) => c.id);
  assert.deepEqual([of('スタン'), of('妨害を受けない'), of('凍結')], [[1], [2], []]);
  assert.deepEqual(s.stats.find((x) => x.key === 'hp').owners.map((c) => c.id), [1, 3]);
});

test('いないランクのコストは、となりのランクから見当をつける', () => {
  const s = Gaps.survey([make(1, 'B', 2.4, ['氷']), make(2, 'D', 1.4, ['草']), make(3, 'A', 3.2, ['火'])], ORDER);
  const cost = (r) => Math.round(s.ranks.find((x) => x.rank === r).cost * 100) / 100;
  assert.equal(cost('C'), 1.9);
  assert.equal(cost('E'), 0.9);
  assert.equal(cost('S'), 4);
  assert.equal(s.guide(2), 2400);
});

test('ヒントは空いている組み合わせだけを出し、特別枠のランクは出さない', () => {
  const list = Sheet.toCharacters(require('../data/snapshot.js').csv);
  for (const c of list) c.a = Satei.assess(c);
  const s = Gaps.survey(list, ORDER);
  for (let seed = 1; seed <= 300; seed++) {
    const got = Gaps.hints(s, 3, { roll: dice(seed) });
    assert.equal(new Set(got.map((x) => x.rank.rank)).size, 3);
    assert.equal(new Set(got.map((x) => x.power.name)).size, 3);
    for (const x of got) {
      assert.notEqual(x.rank.rank, 'Z');
      assert.ok(!s.pairs.has(Gaps.pairKey(...x.elements)), x.elements.join());
      assert.ok(x.elements.every(Boolean) && x.cost > 0 && x.total > 0);
    }
  }
  const [one] = Gaps.hints(s, 3, { roll: dice(5), els: ['水', '草'] });
  assert.deepEqual(one.elements, ['水', '草']);
});

test('キャラがいなくても、組み合わせが全部うまっても止まらない', () => {
  assert.equal(Gaps.hints(Gaps.survey([], ORDER), 3, { roll: dice(1) }).length, 3);
  const kinds = Object.keys(Satei.CHART), list = kinds.flatMap((a, i) => kinds.map((b, j) => make(i * 8 + j + 1, 'E', 1 + i / 10, a === b ? [a] : [a, b])));
  assert.equal(Gaps.hints(Gaps.survey(list, ORDER), 3, { roll: dice(1) }).length, 3);
});
