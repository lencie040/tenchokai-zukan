/* 天鳥界キャラクター図鑑 — シートの読み込み
 * 列は見出しの名前で探すので、シートの列を並べ替えたり足したりしても大丈夫です。
 */
(function (root, make) {
  const api = make();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Sheet = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function parseCSV(text) {
    const rows = [[]];
    let cell = '', quoted = false;
    const s = String(text).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (quoted) {
        if (c !== '"') cell += c;
        else if (s[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
      } else if (c === '"') quoted = true;
      else if (c === ',') { rows.at(-1).push(cell); cell = ''; }
      else if (c === '\n') { rows.at(-1).push(cell); cell = ''; rows.push([]); }
      else cell += c;
    }
    rows.at(-1).push(cell);
    return rows.filter((r) => r.some((v) => v.trim() !== ''));
  }

  const blank = (v) => !v || /^[-ー－—]$/.test(v);
  const number = (v) => {
    const t = String(v ?? '').normalize('NFKC').replace(/,/g, '').trim();
    return t && Number.isFinite(Number(t)) ? Number(t) : null;
  };
  // 「二つ名 名前」を分ける。空白が無ければぜんぶ名前
  const split = (v) => {
    const m = v.match(/^(.+)[\s\u3000]+(\S+)$/);
    return m ? [m[1].trim(), m[2]] : ['', v];
  };
  const day = (v) => {
    const m = v.normalize('NFKC').match(/(\d{4})\D+(\d{1,2})\D+(\d{1,2})/);
    return m ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}` : '';
  };

  // 属性の別の書き方は、ゲームと同じ名前にそろえる
  const ALIAS = { 炎: '火', 雷: '電', 電気: '電' };
  const element = (v) => ALIAS[v] || v;

  // 特殊属性の効果は「備考」に「特殊属性「聖夜」：…」の形で書かれている。同じ属性なら、どのキャラの行に書いてあってもよい
  const auras = (notes) => new Map(notes.flatMap((v) => [...v.matchAll(/特殊属性\s*「([^」]+)」\s*[：:]\s*([\s\S]*?)(?=特殊属性\s*「|$)/g)].map((m) => [m[1].trim(), m[2].trim()])));

  function toCharacters(csv) {
    const [head, ...all] = parseCSV(csv);
    if (!head || !head.some((h) => h.trim() === 'キャラ名')) throw new Error('「キャラ名」の列が見つかりません');
    const at = Object.fromEntries(head.map((h, i) => [h.trim(), i]));
    // まだ出さないキャラ（登場日が「未定」か、IDが「???」）の行は、無いものとして読む
    const later = (row) => /未定/.test(row[at['登場日']] ?? '') || /[?？]/.test(row[at['キャラID']] ?? '');
    const rows = all.filter((row) => !later(row));
    const seen = new Set(), effect = auras(rows.map((row) => row[at['備考']] ?? ''));
    return rows.map((row) => {
      const get = (name) => (at[name] === undefined ? '' : (row[at[name]] ?? '').trim());
      const id = number(get('キャラID')), full = get('キャラ名');
      if (!Number.isInteger(id) || id < 1 || !full || seen.has(id)) return null;
      seen.add(id);
      const [title, name] = split(full);
      const [titleKana, kana] = split(get('キャラ読み'));
      const aura = blank(get('特殊属性')) ? '' : get('特殊属性');
      const stats = {
        hp: number(get('体力')), atk: number(get('攻撃力')), def: number(get('防御力')),
        com: number(get('コミュ力')), spd: number(get('素早さ')), int: number(get('知能')),
      };
      const filled = Object.values(stats).every((v) => v !== null);
      return {
        id, no: String(id).padStart(4, '0'), full, title, name, titleKana, kana,
        rank: blank(get('ランク')) ? '' : get('ランク').normalize('NFKC').toUpperCase(),
        cost: number(get('コスト')), costText: get('コスト'), date: day(get('登場日')),
        world: get('世界線'), galaxy: get('銀河'), system: get('星系'), planet: get('惑星'), country: get('国'),
        stats, sum: filled ? Object.values(stats).reduce((a, b) => a + b, 0) : null,
        elements: [get('属性1'), get('属性2')].map(element).filter((v, i, a) => !blank(v) && a.indexOf(v) === i),
        about: get('キャラ説明'),
        aura, // 特殊属性。相性には関係せず、効果だけを持つ
        skills: {
          active: get('アクティブスキル'), passive: get('パッシブスキル'),
          special: get('スペシャルスキル'), weapon: get('専用武器'),
          aura: aura && `「${aura}」${effect.get(aura) || ''}`,
        },
      };
    }).filter(Boolean).sort((a, b) => a.id - b.id);
  }

  return { parseCSV, toCharacters };
});
