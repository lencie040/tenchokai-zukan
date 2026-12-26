/* 天鳥界キャラクター図鑑 — 画面 */
(() => {
  'use strict';
  const CFG = window.ZUKAN;
  const { RULE, PARTS, SLOTS, assess, worth, rankBy, splitSkill } = Satei;

  const RANKS = ['Z', 'SSS', 'SS', 'S', 'A', 'B', 'C', 'D', 'E'];
  const STATS = [['hp', '体力'], ['atk', '攻撃力'], ['def', '防御力'], ['com', 'コミュ力'], ['spd', '素早さ'], ['int', '知能']];
  // base = 月やチップの色、deep = 白い紙の上で使う濃い色
  const ELEMENTS = {
    氷: { base: '#8ed3ff', deep: '#2a7fc4', icon: 'koori' }, 飛: { base: '#d3c6ff', deep: '#7259c8', icon: 'hi' },
    電: { base: '#ffe26a', deep: '#a87a00', icon: 'den' }, 草: { base: '#8be3aa', deep: '#1f8a55', icon: 'kusa' },
    火: { base: '#ffa288', deep: '#c9432a', icon: 'hono' }, 水: { base: '#84bdff', deep: '#1f67c4', icon: 'mizu' },
    光: { base: '#fff1a6', deep: '#9c7a10', icon: 'hikari' }, 闇: { base: '#8f79e6', deep: '#5a3fbf', icon: 'yami' },
    聖夜: { base: '#ffb3bd', deep: '#b3304a', icon: 'seiya' }, // 特殊属性
  };
  const ELEMENT_ORDER = Object.keys(ELEMENTS);
  const METRICS = [
    { key: 'total', name: '総合', get: (c) => c.a?.total },
    ...PARTS.map((p) => ({ key: p.key, name: p.name, note: p.note, part: true, get: (c) => c.a?.parts[p.key] })),
    ...STATS.map(([k, name]) => ({ key: k, name, sheet: true, get: (c) => c.stats[k] ?? undefined })),
    { key: 'sum', name: '合計', sheet: true, get: (c) => c.sum ?? undefined },
  ];
  const metricOf = (key) => METRICS.find((m) => m.key === key);

  // ---- 小さな道具 ----
  const $ = (sel, root = document) => root.querySelector(sel);
  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style') for (const [p, x] of Object.entries(v)) el.style.setProperty(p, x);
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    el.append(...kids.flat(4).filter((x) => x !== null && x !== undefined && x !== false && x !== ''));
    return el;
  }
  const fmt = (n) => (Number.isFinite(n) ? n.toLocaleString('ja-JP') : '—');
  const ymd = (d) => (d ? d.replaceAll('-', '/') : '');
  const hm = (d) => new Date(d).toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  const clock = (d) => new Date(d).toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' });
  // かな・カナ・全角半角のちがいを無視して探す
  const plain = (s) => s.normalize('NFKC').toLowerCase().replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60)).replace(/\s+/g, '');
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem('tenchokai-zukan:' + k)); } catch { return null; } },
    set(k, v) { try { localStorage.setItem('tenchokai-zukan:' + k, JSON.stringify(v)); } catch { /* 保存できなくても動く */ } },
  };
  function elementOf(name) {
    if (ELEMENTS[name]) return ELEMENTS[name];
    // 知らない属性が出てきても、名前から決まった色をつける
    const hue = [...name].reduce((t, c) => (t * 31 + c.codePointAt(0)) % 360, 7);
    return { base: `hsl(${hue} 75% 80%)`, deep: `hsl(${hue} 55% 38%)`, icon: null };
  }
  const order = (list, all) => [...all].sort((a, b) => ((list.indexOf(a) + 1) || 99) - ((list.indexOf(b) + 1) || 99) || a.localeCompare(b, 'ja'));
  const tint = (c) => {
    const [a, b] = c.elements.map(elementOf);
    const none = { base: '#e4def5', deep: '#6a5fa0' };
    return { '--a': (a || none).base, '--b': (b || a || none).base, '--deep': (a || none).deep };
  };

  // ---- データ ----
  let list = [], raw = '', crowd = null, places = {}, average = {}, statMax = 200, dataAt = null, first = true;
  const bouts = new Map(); // 計算ずみの対戦予想
  const state = {
    q: '', els: new Set(), ranks: new Set(), home: '', aura: '', sort: 'no', flip: false, group: 'auto',
    view: store.get('view') || 'stand', size: store.get('size') || 'auto', metric: 'total', open: false, more: 0,
  };

  function use(csv) {
    list = Sheet.toCharacters(csv);
    raw = JSON.stringify(list);
    const names = list.map((c) => c.name);
    const edges = Satei.matchups(list); // 属性の相性は、いまいるキャラの顔ぶれで決まる
    crowd = Satei.census(list); // 希少性も同じ
    for (const c of list) {
      c.twin = names.filter((n) => n === c.name).length > 1 && !!c.title; // 衣装違いなど、同じ名前のキャラがいる
      c.call = c.twin ? c.full : c.name; // 文の中での呼び名
      c.edge = edges.get(c.id);
      c.a = assess(c, c.edge, crowd);
      c.find = plain([c.no, c.full, c.titleKana, c.kana, c.rank, c.galaxy, c.system, c.planet, c.country, c.about, ...kinds(c), ...Object.values(c.skills)].join(' '));
    }
    places = {}; average = {};
    for (const m of METRICS) {
      const r = rankBy(list, m.get);
      places[m.key] = new Map(r.map((x) => [x.item.id, x.place]));
      average[m.key] = r.length ? r.reduce((t, x) => t + x.value, 0) / r.length : 0;
    }
    statMax = Math.max(200, ...list.flatMap((c) => Object.values(c.stats).map((v) => v || 0)));
    bouts.clear(); ideas = null;
  }

  const inScope = (c) => (!state.els.size || c.elements.some((e) => state.els.has(e))) && (!state.aura || c.aura === state.aura)
    && (!state.ranks.size || state.ranks.has(c.rank)) && (!state.home || homeKey(c) === state.home);
  const hits = (c) => !state.q || c.find.includes(plain(state.q));
  const homeKey = (c) => [c.galaxy, c.system, c.planet, c.country].join('/');
  const filtering = () => state.q || state.els.size || state.ranks.size || state.home || state.aura;

  function sorted(items) {
    const m = metricOf(state.sort);
    const value = m ? m.get : { cost: (c) => c.cost ?? undefined }[state.sort];
    const by = value
      ? (a, b) => (value(b) ?? -Infinity) - (value(a) ?? -Infinity) || a.id - b.id
      : { new: (a, b) => b.date.localeCompare(a.date) || b.id - a.id,
        name: (a, b) => (a.kana || a.name).localeCompare(b.kana || b.name, 'ja') || a.id - b.id,
        rank: (a, b) => ((RANKS.indexOf(a.rank) + 1) || 99) - ((RANKS.indexOf(b.rank) + 1) || 99) || a.id - b.id,
      }[state.sort] || ((a, b) => a.id - b.id);
    const out = [...items].sort(by);
    return state.flip ? out.reverse() : out;
  }

  const newest = () => list.reduce((d, c) => (c.date > d ? c.date : d), '');
  const recent = () => list.filter((c) => c.date && c.date === newest()).slice(-4);
  const isNew = (c) => c.date && c.date === newest() && Date.now() - new Date(c.date + 'T00:00:00+09:00') < 8 * 864e5;

  // ---- 部品 ----
  const second = (c) => c.twin && h('span', { class: 'second' }, c.title); // 同じ名前のキャラを見分けるための二つ名
  const rankTag = (r) => r && h('b', { class: 'rank', 'data-r': r }, r);
  const elementIcon = (e) => {
    const { icon, base } = elementOf(e);
    return icon ? h('img', { src: `images/el/${icon}.svg`, alt: '', width: 20, height: 20 }) : h('i', { class: 'dot', style: { background: base } });
  };
  const kinds = (c) => [...c.elements, c.aura].filter(Boolean); // 特殊属性もふくめた属性
  const elementChips = (c) => kinds(c).map((e) => h('span', { class: 'el', style: { '--c': elementOf(e).base } }, elementIcon(e), e));

  // 軽い絵のURL。描き直すと印（mark）が変わるので、前の絵がブラウザに残っていても新しいほうが出る
  const light = (c, kind) => {
    const mark = SNAPSHOT.images[c.no];
    return mark && `images/${kind === 'thumb' ? 'thumb/' : ''}${c.no}.webp?${mark}`;
  };
  // 絵：軽い絵 → images/ のPNG → ゲームのイラスト置き場 → 「？」の順にためす
  const artTries = (c, kind) => [light(c, kind), `images/${c.no}.png`, `${CFG.artFolder}${c.no}.png`].filter(Boolean);
  function art(c, kind, props = {}) {
    const tries = artTries(c, kind);
    const img = h('img', { class: 'art', alt: '', decoding: 'async', loading: kind === 'thumb' ? 'lazy' : false, draggable: 'false', ...props });
    img.addEventListener('error', () => {
      if (tries.length) img.src = tries.shift();
      else img.replaceWith(h('span', { class: 'art noart', 'aria-hidden': 'true' }, '？'));
    });
    img.src = tries.shift();
    return img;
  }

  function bar(c, max, only) {
    const el = h('span', { class: 'parts', 'aria-hidden': 'true' });
    for (const p of PARTS) {
      const v = c.a?.parts[p.key] || 0;
      if (v && (!only || only === p.key)) el.append(h('i', { class: 'p-' + p.key, style: { width: v / max * 100 + '%' }, 'data-tip': `${fmt(v)}\n${p.name}` }));
    }
    return el;
  }

  // ---- しぼりこみ ----
  function toolbar(page) {
    const box = h('section', { class: 'tools', 'aria-label': 'さがす・しぼりこむ' });
    const redraw = () => { state.more = 0; draw(); };
    const search = h('input', {
      type: 'search', placeholder: '名前やスキルでさがす', 'aria-label': '名前やスキルでさがす', autocomplete: 'off', enterkeyhint: 'search',
      oninput: (e) => { state.q = e.target.value; redraw(); },
    });
    search.value = state.q;

    const opener = h('button', { class: 'opener', type: 'button', 'aria-controls': 'filters', onclick: () => { state.open = !state.open; draw(); } });
    const pick = (label, value, options, set) => {
      const sel = h('select', { 'aria-label': label, onchange: (e) => { set(e.target.value); redraw(); } });
      const add = (to, [v, name]) => to.append(h('option', { value: v }, name));
      for (const o of options) {
        if (o.items) { const g = h('optgroup', { label: o.name }); o.items.forEach((x) => add(g, x)); sel.append(g); } else add(sel, o);
      }
      sel.value = value;
      return h('label', { class: 'pick' }, h('span', {}, label), sel);
    };
    const row = h('div', { class: 'tools-row' }, search, opener);
    if (page === 'shelf') {
      row.append(
        pick('ならび', state.sort, [
          ['no', '番号順'], ['new', '新しい順'], ['name', '名前順'],
          { name: '査定が高い順', items: METRICS.filter((m) => !m.sheet).map((m) => [m.key, m.key === 'total' ? '総合査定' : m.name]) },
          { name: 'シートの数値が高い順', items: [...METRICS.filter((m) => m.sheet).map((m) => [m.key, m.name]), ['cost', 'コスト']] },
        ], (v) => { state.sort = v; state.flip = false; }),
        h('div', { class: 'seg', role: 'group', 'aria-label': '表示のしかた' },
          [['stand', '立ち絵'], ['table', '数値']].map(([v, name]) => h('button', { type: 'button', 'data-view': v, onclick: () => { state.view = v; store.set('view', v); redraw(); } }, name))),
        h('div', { class: 'seg sizes', role: 'group', 'aria-label': '立ち絵の大きさ' },
          [['L', '大'], ['M', '中'], ['S', '小']].map(([v, name]) => h('button', { type: 'button', 'data-size': v, onclick: () => { state.size = v; store.set('size', v); redraw(); } }, name))),
      );
    }

    const toggle = (set, v) => () => { set.has(v) ? set.delete(v) : set.add(v); redraw(); };
    const count = (fn) => list.filter(fn).length;
    const els = order(ELEMENT_ORDER, new Set(list.flatMap((c) => c.elements)));
    const ranks = order(RANKS, new Set(list.map((c) => c.rank).filter(Boolean)));
    const auras = order(ELEMENT_ORDER, new Set(list.map((c) => c.aura).filter(Boolean)));
    const homes = new Map();
    for (const c of list) {
      const land = [c.galaxy, c.system, c.planet].filter(Boolean).join(' › ');
      if (!c.country) continue;
      if (!homes.has(land)) homes.set(land, new Map());
      homes.get(land).set(homeKey(c), c.country);
    }
    const filters = h('div', { class: 'filters', id: 'filters' },
      h('div', { class: 'chips', role: 'group', 'aria-label': '属性' }, h('span', { class: 'lead' }, '属性'),
        els.map((e) => h('button', { type: 'button', class: 'chip', 'data-el': e, onclick: toggle(state.els, e) }, elementIcon(e), e, h('small', {}, count((c) => c.elements.includes(e)))))),
      h('div', { class: 'chips', role: 'group', 'aria-label': 'ランク' }, h('span', { class: 'lead' }, 'ランク'),
        ranks.map((r) => h('button', { type: 'button', class: 'chip', 'data-rank': r, onclick: toggle(state.ranks, r) }, r, h('small', {}, count((c) => c.rank === r))))),
      h('div', { class: 'picks' }, pick('出身', state.home, [['', 'すべての国'], ...[...homes].map(([land, cs]) => ({
        name: land, items: [...cs].map(([key, country]) => [key, `${country}（${count((c) => homeKey(c) === key)}）`]),
      }))], (v) => { state.home = v; }),
      auras.length > 0 && pick('特殊属性', state.aura, [['', 'すべて'], ...auras.map((a) => [a, `${a}（${count((c) => c.aura === a)}）`])], (v) => { state.aura = v; }),
      page === 'shelf' && pick('見出し', groupNow(), [['none', 'なし'], ['month', '登場した月'], ['home', '国'], ['element', '属性'], ['rank', 'ランク']], (v) => { state.group = v; })),
    );
    box.append(row, filters);

    box.update = () => {
      const n = state.els.size + state.ranks.size + (state.home ? 1 : 0) + (state.aura ? 1 : 0);
      opener.textContent = n ? `しぼりこみ（${n}）` : 'しぼりこみ';
      opener.setAttribute('aria-expanded', state.open);
      box.classList.toggle('open', state.open);
      const press = (sel, key, on) => box.querySelectorAll(sel).forEach((b) => b.setAttribute('aria-pressed', on(b.dataset[key])));
      press('[data-el]', 'el', (v) => state.els.has(v));
      press('[data-rank]', 'rank', (v) => state.ranks.has(v));
      press('[data-view]', 'view', (v) => state.view === v);
      press('[data-size]', 'size', (v) => sizeNow() === v);
      box.classList.toggle('is-table', state.view === 'table');
      if (document.activeElement !== search) search.value = state.q;
      const value = { ならび: state.sort === 'rank' ? 'no' : state.sort, 出身: state.home, 特殊属性: state.aura, 見出し: groupNow() };
      box.querySelectorAll('select').forEach((s) => { s.value = value[s.getAttribute('aria-label')]; });
    };
    return box;
  }
  const clear = () => { state.q = ''; state.els.clear(); state.ranks.clear(); state.home = ''; state.aura = ''; state.more = 0; draw(); };
  const nobody = () => h('div', { class: 'nobody' }, h('p', {}, 'あてはまるキャラがいません。'), h('button', { type: 'button', class: 'btn', onclick: clear }, '条件をぜんぶはずす'));
  function counter(n) {
    return h('p', { class: 'count', role: 'status' },
      h('b', {}, fmt(n)), filtering() ? `体（全${fmt(list.length)}体）` : '体',
      filtering() ? h('button', { type: 'button', class: 'link', onclick: clear }, '条件をはずす')
        : newest() && h('span', {}, `最新 ${ymd(newest())} `, recent().map((c) => h('a', { href: '#' + c.no }, c.call))));
  }

  // ---- 図鑑（雲の棚） ----
  // 人数が増えるほど小さく並べる。ボタンで選んだらそれを優先
  const FEW = 12;
  const sizeNow = () => (state.size !== 'auto' ? state.size : list.length <= FEW ? 'L' : list.length <= 60 ? 'M' : 'S');
  const groupNow = () => (state.group !== 'auto' ? state.group : list.length > 60 && new Set(list.map((c) => c.date.slice(0, 7))).size > 1 ? 'month' : 'none');

  function cell(c, i) {
    const m = metricOf(state.sort), value = m ? m.get(c) : state.sort === 'cost' ? c.cost : null;
    return h('li', { class: 'cell', style: tint(c) },
      h('a', { class: 'who', href: '#' + c.no },
        h('span', { class: 'moon' }),
        art(c, 'thumb', i < 12 ? { loading: 'eager' } : {}),
        h('span', { class: 'cap' },
          h('span', { class: 'meta' }, h('span', { class: 'no' }, 'No.' + c.no), rankTag(c.rank), isNew(c) && h('span', { class: 'new' }, 'NEW')),
          c.title && h('span', { class: 'ttl' }, c.title),
          h('strong', { class: 'nm' }, c.name),
          h('span', { class: 'under' },
            value !== null && value !== undefined
              ? h('span', { class: 'val' }, m ? (m.key === 'total' ? '査定' : m.name) : 'コスト', h('b', {}, m ? fmt(value) : c.costText))
              : elementChips(c)))));
  }

  function groups(items) {
    const how = {
      month: (c) => [c.date ? `${c.date.slice(0, 4)}年${Number(c.date.slice(5, 7))}月` : '登場日なし', ''],
      home: (c) => [c.country || '出身不明', [c.galaxy, c.system, c.planet].filter(Boolean).join(' › ')],
      element: (c) => [c.elements[0] ? c.elements[0] + '属性' : '属性なし', ''],
      rank: (c) => [c.rank ? c.rank + 'ランク' : 'ランクなし', ''],
    }[groupNow()];
    if (!how) return [{ items }];
    const map = new Map();
    for (const c of items) {
      const [name, sub] = how(c), key = name + sub;
      if (!map.has(key)) map.set(key, { name, sub, items: [] });
      map.get(key).items.push(c);
    }
    const out = [...map.values()];
    if (groupNow() === 'rank') out.sort((a, b) => order(RANKS, [a.items[0].rank, b.items[0].rank])[0] === a.items[0].rank ? -1 : 1);
    if (groupNow() === 'element') out.sort((a, b) => order(ELEMENT_ORDER, [a.items[0].elements[0] || '', b.items[0].elements[0] || ''])[0] === (a.items[0].elements[0] || '') ? -1 : 1);
    return out;
  }

  const glint = (x, y, r) => `<path transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${(r / 9).toFixed(2)})" d="M0-9Q.9-.9 9 0 .9.9 0 9-.9.9-9 0-.9-.9 0-9" fill="#fff9dc"/>`;
  // もくもくの輪郭：点を順に、外へふくらむ弧でつなぐ
  const puffs = (pts) => pts.map(([x, y], i) => {
    if (!i) return `M${x.toFixed(1)} ${y.toFixed(1)}`;
    const r = (Math.hypot(x - pts[i - 1][0], y - pts[i - 1][1]) * 0.57).toFixed(1);
    return `A${r} ${r} 0 0 1 ${x.toFixed(1)} ${y.toFixed(1)}`;
  }).join('');
  // 入道雲。となり合う段の高さを、ひとつの雲でつなぐ。表彰台では順位、対戦予想では勝率が高いほど高い
  function thunderhead(box) {
    const floor = $('.podium, .duel', box), css = getComputedStyle(floor), px = (k) => parseFloat(css.getPropertyValue(k));
    const W = box.clientWidth, cap = px('--cap'), steps = [...box.querySelectorAll('.step')];
    const up = (el) => el.offsetHeight - px('--stage') - cap;
    const spans = floor.matches('.duel') // 左から順に [幅, 雲の高さ]
      ? [...floor.children].map((el) => [el.offsetWidth, el.matches('.step') ? cap + up(el) + 6 : cap * 0.66])
      : [1, 0, 2].map((i) => [steps[0].offsetWidth, steps[i] ? cap + up(steps[i]) - 16 : cap * 0.45]);
    const H = Math.max(...spans.map(([, y]) => y)) + 76, wide = spans[0][0] > 160, side = wide ? 74 : 9, last = spans.length - 1;
    let x0 = (W - spans.reduce((t, [w]) => t + w, 0)) / 2;
    const pts = [[x0 - side, H + 20]];
    if (wide) pts.push([x0 - side * 0.72, H - cap * 0.36], [x0 - side * 0.3, H - cap * 0.68]);
    spans.forEach(([w, high], i) => {
      const from = x0 + (i ? w * 0.03 : wide ? 0 : -4), to = x0 + w - (i < last ? w * 0.03 : wide ? 0 : -4), k = Math.max(2, Math.round(w / (wide ? 62 : 40)));
      for (let j = 0; j <= k; j++) pts.push([from + (to - from) * j / k, H - high + (j === 0 || j === k ? 5 : j % 2 ? -3 : 1)]);
      x0 += w;
    });
    if (wide) pts.push([W - pts[2][0], H - cap * 0.68 + 6], [W - pts[1][0], H - cap * 0.36 + 6]);
    pts.push([x0 + side, H + 20]);
    const back = pts.map(([x, y], i) => [x + (i % 2 ? 9 : -9), y - (i && i < pts.length - 1 ? 15 : 0)]);
    let sky = '';
    if (wide) [[0.06, 250, 7], [0.13, 130, 4], [0.24, 330, 5], [0.77, 300, 8], [0.88, 170, 5], [0.95, 290, 4]].forEach(([x, y, r]) => { sky += glint(W * x, H - y, r); });
    $('.thunderhead', box)?.remove();
    box.insertAdjacentHTML('afterbegin', `<svg class="thunderhead" aria-hidden="true" width="${W}" height="${H}"><linearGradient id="th" gradientUnits="userSpaceOnUse" x2="0" y2="${H}"><stop offset=".4" stop-color="#fffdfb"/><stop offset="${1 - 44 / H}" stop-color="#eee6fc"/><stop offset="1" stop-color="#eee6fc" stop-opacity="0"/></linearGradient>${sky}<path d="${puffs(back)}Z" fill="url(#th)" opacity=".45"/><path d="${puffs(pts)}Z" fill="url(#th)"/></svg>`);
  }
  // 立ち絵が乗る小さな雲
  const perch = () => {
    const pts = [...Array(12)].map((_, i) => { const t = Math.PI * (1 + i / 6) + 0.16; return [200 + Math.cos(t) * 168, 46 + Math.sin(t) * (i % 2 ? 19 : 23)]; });
    const el = h('span', { class: 'perch', 'aria-hidden': 'true' });
    el.innerHTML = `<svg viewBox="0 0 400 96"><path d="${puffs([...pts, pts[0]])}" transform="translate(0 7)" fill="#d8caf3"/><path d="${puffs([...pts, pts[0]])}" fill="#fffdfb"/></svg>`;
    return el;
  };

  // 棚の雲。段ごとに形の違う雲を描いて、背景として縦横にくり返す
  function cloudTile(stage, cap) {
    const W = 900, rows = 3, R = stage + cap, seam = 40;
    let seed = 11;
    const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const edge = (y, low, high) => {
      let x = 0, d = `M-4 ${y}H0`; // 両はしをタイルの外まで伸ばして、つなぎ目に線が出ないようにする
      while (x < W) {
        let w = low + rnd() * (high - low);
        if (W - x - w < low) w = W - x;
        const up = (w * (0.24 + rnd() * 0.1)).toFixed(1);
        d += `c${(w * 0.04).toFixed(1)} ${-up} ${(w * 0.96).toFixed(1)} ${-up} ${w.toFixed(1)} 0`;
        x += w;
      }
      return `${d}H${W + 4}`;
    };
    let art = '';
    for (let i = 0; i < rows; i++) {
      const top = i * R + stage, end = (i + 1) * R;
      art += `<path d="${edge(top - 6, 90, 170)}V${top + 30}H-4Z" fill="#fff" opacity=".5"/>`
        + `<path d="${edge(top + 8, 60, 130)}V${end - seam}H-4Z" fill="#fffdfb"/>`
        + `<rect x="-4" y="${end - seam - 0.5}" width="${W + 8}" height="${seam + 0.5}" fill="url(#g)"/>`;
      for (let k = 0; k < 6; k++) art += glint(W * (k + 0.15 + rnd() * 0.7) / 6, top - stage * (0.5 + rnd() * 0.42), 3 + rnd() * 6);
    }
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${R * rows}"><linearGradient id="g" x2="0" y2="1"><stop stop-color="#fffdfb"/><stop offset="1" stop-color="#fffdfb" stop-opacity="0"/></linearGradient>${art}</svg>`;
    return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  }
  // 幅に合わせて列を決める。大きく並べる少人数のうちは、どの段もなるべく同じ数に分けて、まん中にそろえる
  const fit = new ResizeObserver((entries) => entries.forEach(({ target }) => {
    if (target.isConnected && target.clientWidth) (target.matches('.shelf') ? arrange : target.matches('.chart') ? hpChart : thunderhead)(target);
  }));
  function arrange(ul) {
    const css = getComputedStyle(ul), px = (k) => parseFloat(css.getPropertyValue(k));
    const room = ul.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight);
    const most = Math.max(1, Math.floor(room / px('--cell'))), n = ul.childElementCount;
    const few = n <= most || (n <= FEW && ul.closest('[data-size=L]'));
    const cols = few ? Math.ceil(n / Math.ceil(n / most)) : most, rest = n % cols;
    // 半分の幅の列を2つずつ使うと、数の足りない最後の段もまん中に置ける
    ul.style.gridTemplateColumns = few ? `repeat(${cols * 2}, minmax(0, ${px('--wide') / 2}px))` : `repeat(${cols}, 1fr)`;
    [...ul.children].forEach((li, i) => { li.style.gridColumn = !few ? '' : rest && i === n - rest ? `${cols - rest + 1} / span 2` : 'span 2'; });
    const size = `${px('--stage')}/${px('--cap')}`;
    if (ul.dataset.cloud === size) return;
    ul.dataset.cloud = size;
    ul.style.setProperty('--clouds', cloudTile(px('--stage'), px('--cap')));
  }

  let spy = { disconnect() {} };
  function shelf(items) {
    const gs = groups(items);
    const many = gs.length > 3;
    const out = h('div', { class: 'shelves' + (first ? ' rise' : ''), 'data-size': sizeNow() });
    first = false; // 月がのぼるのは、最初にひらいたときだけ
    const jump = many && h('nav', { class: 'jump', 'aria-label': '見出しへ移動' }, gs.map((g, i) => h('button', {
      type: 'button', onclick: () => $(`[data-g="${i}"]`)?.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth', block: 'start' }),
    }, g.name, h('small', {}, g.items.length))));
    spy.disconnect();
    if (jump) {
      out.append(jump);
      spy = new IntersectionObserver((seen) => {
        const top = seen.filter((x) => x.isIntersecting).at(-1);
        if (!top) return;
        [...jump.children].forEach((b, i) => b.setAttribute('aria-current', String(i) === top.target.dataset.g));
        const b = jump.children[top.target.dataset.g];
        jump.scrollTo({ left: b.offsetLeft - (jump.clientWidth - b.offsetWidth) / 2, behavior: calm() ? 'auto' : 'smooth' });
      }, { rootMargin: '-160px 0px -70% 0px' });
    }
    gs.forEach((g, i) => {
      const ul = h('ul', { class: 'shelf' }, g.items.map((c, k) => cell(c, i ? 99 : k)));
      if (i === 0) [...ul.children].forEach((li, k) => li.style.setProperty('--i', Math.min(k, 14)));
      out.append(h('section', { 'data-g': i }, g.name && h('h2', { class: 'ghead' }, g.name, h('small', {}, `${g.items.length}体`), g.sub && h('span', {}, g.sub)), ul));
      fit.observe(ul);
      if (jump) spy.observe(out.lastChild);
    });
    return out;
  }

  // ---- 図鑑（数値の表） ----
  function table(items) {
    const cols = [
      { key: 'no', name: 'No.', cell: (c) => c.no, asc: true },
      { key: 'name', name: '名前', asc: true, head: true, cell: (c) => h('a', { href: '#' + c.no }, h('span', { class: 'mini', style: tint(c) }, art(c, 'thumb')), h('span', {}, c.title && h('small', {}, c.title), c.name)) },
      { key: 'rank', name: 'ランク', asc: true, cell: (c) => rankTag(c.rank) },
      { name: '属性', cell: (c) => elementChips(c) },
      { name: '国', cell: (c) => c.country },
      { key: 'total', name: '査定', cell: (c) => h('b', {}, fmt(c.a?.total)), num: true, strong: true },
      ...PARTS.map((p) => ({ key: p.key, name: p.name, num: true, cell: (c) => fmt(c.a?.parts[p.key]) })),
      ...STATS.map(([k, name]) => ({ key: k, name, num: true, cell: (c) => fmt(c.stats[k] ?? undefined) })),
      { key: 'sum', name: '合計', num: true, cell: (c) => fmt(c.sum ?? undefined) },
      { key: 'cost', name: 'コスト', num: true, cell: (c) => c.costText || '—' },
    ];
    const sortBy = (key) => () => { state.flip = state.sort === key ? !state.flip : false; state.sort = key; draw(); };
    return h('div', { class: 'panel wide' }, h('div', { class: 'scroll', tabindex: 0, role: 'region', 'aria-label': 'キャラの数値の表' },
      h('table', { class: 'grid' },
        h('thead', {}, h('tr', {}, cols.map((k) => {
          const on = k.key && state.sort === k.key, up = on && (k.asc ? !state.flip : state.flip);
          return h('th', { scope: 'col', class: k.num && 'num', 'aria-sort': on ? (up ? 'ascending' : 'descending') : false },
            k.key ? h('button', { type: 'button', onclick: sortBy(k.key) }, k.name, h('i', { 'aria-hidden': 'true' }, on ? (up ? '▲' : '▼') : '')) : k.name);
        }))),
        h('tbody', {}, items.map((c) => h('tr', {}, cols.map((k) => h(k.head ? 'th' : 'td', { scope: k.head && 'row', class: [k.num && 'num', k.key && state.sort === k.key && 'on'].filter(Boolean).join(' ') || false }, k.cell(c)))))))));
  }

  // ---- ランキング ----
  function ranking() {
    const m = metricOf(state.metric);
    const scope = rankBy(list.filter(inScope), m.get);
    const rows = scope.filter((x) => hits(x.item));
    const max = scope[0]?.value || 1;
    const out = h('div', { class: 'ranks' });
    if (!rows.length) return [nobody()];

    const top = scope.filter((x) => x.value > 0).slice(0, 3); // 0点は順位をつけない
    if (!state.q && top.length) {
      const box = h('div', { class: 'stand' }, h('ol', { class: 'podium' }, top.map(({ item: c, place, value }, i) => h('li', { class: 'step s' + (i + 1), 'data-place': place, style: tint(c) },
        h('a', { class: 'who', href: '#' + c.no }, h('span', { class: 'moon' }), art(c, 'thumb', { loading: 'eager' }),
          h('span', { class: 'cap' }, h('span', { class: 'place' }, h('b', {}, place), '位'), second(c), h('strong', { class: 'nm' }, c.name), h('span', { class: 'score' }, fmt(value))))))));
      out.append(box);
      fit.observe(box);
    }

    const step = 100, shown = rows.slice(0, step * (state.more + 1));
    const legend = !m.sheet && h('ul', { class: 'legend' }, PARTS.filter((p) => m.key === 'total' || p.key === m.key).map((p) => h('li', {}, h('i', { class: 'p-' + p.key }), h('b', {}, p.name), h('span', {}, p.note))));
    out.append(h('div', { class: 'panel' }, legend,
      h('ol', { class: 'rows' }, shown.map(({ item: c, place, value }) => {
        const whole = places[m.key].get(c.id);
        return h('li', {}, h('a', { class: 'row', href: '#' + c.no, style: tint(c) },
          h('span', { class: 'place' + (value > 0 && place <= 3 ? ' top' : '') }, h('b', {}, value > 0 ? place : '—'), value > 0 && h('span', { class: 'sr' }, '位')),
          h('span', { class: 'mini' }, art(c, 'thumb')),
          h('span', { class: 'rname' }, h('span', { class: 'ttl' }, c.title), h('strong', {}, c.name, rankTag(c.rank)),
            (state.els.size || state.ranks.size || state.home || state.aura) && value > 0 && h('small', {}, `全体では${whole}位`)),
          m.sheet ? h('span', { class: 'parts', 'aria-hidden': 'true' }, h('i', { class: 'p-sheet', style: { width: value / max * 100 + '%' } })) : bar(c, max, m.key === 'total' ? null : m.key),
          h('span', { class: 'score' }, fmt(value)),
          m.key === 'total' && h('span', { class: 'sr' }, '内訳は' + PARTS.map((p) => `${p.name}${c.a.parts[p.key]}`).join('、'))));
      })),
      rows.length > shown.length && h('button', { type: 'button', class: 'btn more', onclick: () => { state.more++; draw(); } }, `つづきを見る（あと${fmt(rows.length - shown.length)}体）`)));
    const waiting = list.filter((c) => inScope(c) && hits(c) && !c.a);
    if (!m.sheet && waiting.length) out.append(h('p', { class: 'note' }, `数値がそろっていないため、まだ査定していないキャラ：${waiting.map((c) => c.call).join('、')}`));
    return [out];
  }

  function metricTabs() {
    const tab = (m) => h('button', { type: 'button', 'data-metric': m.key, 'aria-pressed': state.metric === m.key, onclick: () => {
      state.metric = m.key; state.more = 0;
      history.replaceState(history.state, '', '#ranking' + (m.key === 'total' ? '' : '-' + m.key)); // 項目ごとにURLを分けて、共有できるようにする
      current = location.hash;
      draw();
    } }, m.name);
    return h('div', { class: 'metrics' },
      h('div', { role: 'group', 'aria-label': '査定のランキング' }, h('span', { class: 'lead' }, '査定'), METRICS.filter((m) => !m.sheet).map(tab)),
      h('div', { role: 'group', 'aria-label': 'シートの数値のランキング' }, h('span', { class: 'lead' }, 'シートの数値'), METRICS.filter((m) => m.sheet).map(tab)));
  }

  // ---- キャラのページ ----
  function detail(c) {
    const row = sorted(list.filter((x) => inScope(x) && hits(x)));
    const line = row.includes(c) ? row : list, at = line.indexOf(c);
    const side = (x, rel, mark) => x ? h('a', { href: '#' + x.no, rel, class: rel, 'aria-label': `${rel === 'prev' ? '前' : '次'}のキャラ ${x.call}` }, h('span', { 'aria-hidden': 'true' }, mark), h('span', {}, h('small', {}, 'No.' + x.no), second(x), x.name)) : h('span', { class: rel });
    const a = c.a, w = worth(c, c.edge, crowd), place = (key) => places[key].get(c.id);
    const plus = (n) => h('span', { class: 'plus' }, n > 0 ? '+' + fmt(n) : '0');

    const thumb = art(c, 'thumb', { loading: 'eager' });
    const stage = h('div', { class: 'stage', style: tint(c) }, h('div', { class: 'dial', 'aria-hidden': 'true' }), h('span', { class: 'moon' }), perch(), thumb);
    if (light(c)) { // まず小さい絵を出し、大きい絵が届いたら入れ替える
      const full = new Image();
      full.src = light(c);
      full.decode().then(() => { thumb.src = full.src; }, () => {});
    }

    const home = [c.world, c.galaxy, c.system, c.planet, c.country].filter(Boolean);
    const intro = h('header', { class: 'intro' },
      h('p', { class: 'meta' }, h('span', { class: 'no' }, 'No.' + c.no), rankTag(c.rank), isNew(c) && h('span', { class: 'new' }, 'NEW')),
      h('h1', {}, c.title && h('span', {}, c.title), c.name),
      (c.titleKana || c.kana) && h('p', { class: 'kana' }, `${c.titleKana} ${c.kana}`.trim()),
      h('p', { class: 'els' }, elementChips(c)),
      c.about && h('p', { class: 'lore' }, c.about),
      h('dl', { class: 'facts' },
        home.length > 0 && [h('dt', {}, '出身'), h('dd', {}, home.join(' › '))],
        c.date && [h('dt', {}, '登場日'), h('dd', {}, ymd(c.date))],
        c.costText && [h('dt', {}, 'コスト'), h('dd', {}, c.costText)]));

    const print = h('button', { class: 'btn line', type: 'button', 'aria-haspopup': 'dialog', onclick: () => showCard(c) }, 'カード画像にする');
    const seal = a && h('section', { class: 'verdict' },
      h('div', { class: 'big' }, h('h2', {}, '査定値'), h('strong', {}, fmt(a.total)), h('p', {}, h('b', {}, `${place('total')}位`), ` / ${places.total.size}体`)),
      h('ul', { class: 'meters' }, PARTS.map((p) => {
        const best = Math.max(...list.map((x) => x.a?.parts[p.key] || 0), 1);
        return h('li', {}, h('span', {}, p.name), h('span', { class: 'track' }, h('i', { class: 'p-' + p.key, style: { width: a.parts[p.key] / best * 100 + '%' } })),
          h('b', {}, fmt(a.parts[p.key])), h('small', {}, a.parts[p.key] ? `${place(p.key)}位` : '—'));
      })),
      h('p', { class: 'acts' }, list.filter((x) => x.a).length > 1 && h('a', { class: 'btn', href: '#battle-' + c.no }, 'このキャラで対戦予想'),
        h('a', { class: 'btn line', href: '#museum-' + c.no }, 'ミュージアムで見る'), print));

    const stats = h('section', { class: 'block' }, h('h2', {}, 'ステータス', w && h('small', {}, '右端は査定への効き')),
      h('ul', { class: 'stats' }, STATS.map(([k, name]) => {
        const v = c.stats[k];
        return h('li', {}, h('span', {}, name), h('b', {}, fmt(v ?? undefined)),
          h('span', { class: 'track' }, h('i', { style: { width: (v || 0) / statMax * 100 + '%' } }), h('em', { style: { left: average[k] / statMax * 100 + '%' }, 'data-tip': `${Math.round(average[k])}\n全キャラの平均` })),
          h('small', {}, v === null ? '' : `${place(k)}位`), w && plus(w.stats[k]));
      })),
      h('p', { class: 'sum' }, '合計', h('b', {}, fmt(c.sum ?? undefined)), c.sum !== null && h('small', {}, `${place('sum')}位`), h('span', {}, '｜ は全キャラの平均')));

    const skills = h('section', { class: 'block' }, h('h2', {}, 'スキル', w && h('small', {}, '右端は査定への効き')),
      h('ul', { class: 'skills' }, SLOTS.map(({ key, name }) => {
        const s = splitSkill(c.skills[key]);
        if (!s && key === 'aura') return null; // 持っているキャラのほうが少ない
        if (!s) return h('li', { class: 'none' }, h('span', { class: 'slot' }, name), h('p', {}, 'なし'));
        const fx = Satei.readSkill(c.skills[key]);
        return h('li', {}, h('span', { class: 'slot' }, name),
          h('div', {}, s.name && h('h3', {}, `「${s.name}」`), h('p', {}, s.desc)),
          w && (fx.effects.grant && !w.skills[key] ? h('span', { class: 'plus soft' }, '武器を入手') : fx.unread ? h('span', { class: 'plus soft' }, '数値なし') : plus(w.skills[key])));
      })));

    const sheet = a && h('section', { class: 'block slip' }, h('h2', {}, '査定書', h('small', {}, `標準の敵と${RULE.time}秒戦ったときの計算`)),
      PARTS.map((p) => {
        const ls = a.lines.filter((l) => l.part === p.key);
        return h('div', { class: 'part' }, h('h3', {}, h('i', { class: 'p-' + p.key }), p.name, h('small', {}, p.note), h('b', {}, fmt(a.parts[p.key]))),
          ls.length ? h('ul', {}, ls.map((l) => h('li', {}, h('span', {}, l.label), h('small', {}, l.how), h('b', {}, l.from === 'element' ? (l.value > 0 ? '+' : '−') + fmt(Math.abs(l.value)) : fmt(l.value))))) : h('p', {}, p.key === 'rare' ? 'ほかのキャラと重ならない能力はありません' : 'この効果を持つスキルはありません'));
      }),
      h('p', { class: 'grand' }, '査定値', h('b', {}, fmt(a.total))),
      h('p', { class: 'note' }, `かわした1秒・止めた1秒は${RULE.foe}ダメージと数えます。`, a.haste > 1.005 && `知能${c.stats.int}なので、スキルは${Math.round(a.haste * 100) / 100}倍の速さで使えます。`, 'くわしい決まりは', h('a', { href: '#satei' }, '査定のしくみ'), 'へ。'));

    return h('article', { class: 'chara', style: tint(c) },
      h('div', { class: 'left' }, h('a', { class: 'back', href: from.hash || '#' }, `← ${{ '#ranking': 'ランキング', '#battle': '対戦予想', '#gaps': '空き枠さがし', '#island': '浮島防衛', '#museum': 'ミュージアム' }[from.hash.split('-')[0]] || '図鑑'}へもどる`), stage,
        h('nav', { class: 'pager', 'aria-label': '前後のキャラ' }, side(line[at - 1], 'prev', '←'), side(line[at + 1], 'next', '→'))),
      h('div', { class: 'panel sheet' }, intro, seal || [h('p', { class: 'note' }, 'ステータスの数値がそろうと、査定が表示されます。'), h('p', { class: 'acts' }, print)], stats, skills, sheet));
  }

  // ---- カード画像 ----
  // 画像を1枚作って、保存・コピー・送るボタンといっしょに出す
  async function showPicture({ title, label = title, wait = '写真を用意しています…', name, alt, make }) {
    const holder = h('div', { class: 'print', role: 'status' }, h('p', {}, wait)), acts = h('div', { class: 'acts' });
    const box = h('dialog', { class: 'picker carding', 'aria-label': label, onclick: (e) => { if (e.target === box) box.close(); }, onclose: () => { box.remove(); URL.revokeObjectURL(url); } },
      h('div', { class: 'picker-head' }, h('h2', {}, title), h('button', { class: 'link', type: 'button', onclick: () => box.close() }, 'とじる')), holder, acts);
    let url = '';
    document.body.append(box); box.showModal();
    try {
      const canvas = await make();
      const blob = await new Promise((done, fail) => canvas.toBlob((b) => (b ? done(b) : fail(new Error('画像にできません'))), 'image/png'));
      if (!box.open) return; // 作っているあいだに閉じた
      url = URL.createObjectURL(blob);
      const file = new File([blob], name, { type: 'image/png' });
      const say = (b, text) => { const old = b.textContent; b.textContent = text; setTimeout(() => { b.textContent = old; }, 2500); };
      holder.replaceChildren(h('img', { src: url, width: canvas.width, height: canvas.height, alt }));
      acts.append(...[
        h('a', { class: 'btn', href: url, download: name }, '保存する'),
        window.ClipboardItem && navigator.clipboard?.write && h('button', { class: 'btn line', type: 'button', onclick: async (e) => {
          const b = e.currentTarget;
          try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]); say(b, 'コピーしました'); } catch { say(b, 'コピーできませんでした'); }
        } }, 'コピーする'),
        navigator.canShare?.({ files: [file] }) && h('button', { class: 'btn line', type: 'button', onclick: () => navigator.share({ files: [file] }).catch(() => { /* やめたとき */ }) }, '送る'),
      ].filter(Boolean));
    } catch {
      holder.replaceChildren(h('p', {}, '画像を作れませんでした。通信を確かめて、もう一度ためしてください。'));
    }
  }
  const showCard = (c) => showPicture({
    title: 'カード画像', label: `${c.call}のカード画像`, wait: 'カードを作っています…', name: `${c.no}_${c.full.replace(/[\\/:*?"<>|\s]+/g, '_')}.png`, alt: `${c.full}のカード。ランク${c.rank}${c.a ? `、査定値${fmt(c.a.total)}` : ''}`,
    make: () => Card.draw({
      no: c.no, title: c.title, name: c.name, rank: c.rank, cost: c.costText,
      elements: kinds(c).map((name) => { const e = elementOf(name); return { name, base: e.base, deep: e.deep, icon: e.icon && `images/el/${e.icon}.svg` }; }),
      total: c.a ? c.a.total : null, place: places.total.get(c.id), count: places.total.size,
      stats: STATS.map(([k, name]) => [name, c.stats[k]]),
      skills: SLOTS.map(({ key, name }) => { const s = splitSkill(c.skills[key]); return s && { slot: name, name: s.name && `「${s.name}」`, desc: s.desc }; }).filter(Boolean),
      art: artTries(c), date: new Date().toLocaleDateString('ja-JP'),
    }),
  });

  const chartText = () => Object.entries(Satei.CHART).map(([from, to]) => `${from}→${to.join('・')}`).join('、');

  // ---- 対戦予想 ----
  const CORNERS = [['red', '赤コーナー'], ['blue', '青コーナー']];
  const bout = (a, b) => `#battle-${a.no}-${b.no}`;
  const percent = (rate) => (rate < 0.01 ? '1%未満' : rate > 0.99 ? '99%以上' : `${Math.round(rate * 100)}%`);
  const nameOf = (c, key) => { const s = splitSkill(c.skills[key]); return s?.name ? `「${s.name}」` : SLOTS.find((x) => x.key === key).name; };

  // URLの番号から2体を決める。1体だけなら査定の近い相手を、どちらも無ければランキングの上から2体を選ぶ
  function match(one, two) {
    const able = list.filter((c) => c.a), find = (no) => able.find((c) => c.id === Number(no));
    if (able.length < 2) return null;
    const rival = (c) => able.filter((x) => x !== c).sort((x, y) => Math.abs(x.a.total - c.a.total) - Math.abs(y.a.total - c.a.total) || x.id - y.id)[0];
    const a = find(one), b = find(two);
    if (!a && !b) return rankBy(able, (c) => c.a.total).slice(0, 2).map((x) => x.item);
    return a && b && a !== b ? [a, b] : a ? [a, rival(a)] : [rival(b), b];
  }
  function lottery(pair) {
    const able = list.filter((c) => c.a), draw = (not) => { const l = able.filter((c) => !not.includes(c)); return l[Math.floor(Math.random() * l.length)]; };
    const a = able.length > 2 ? draw([pair[0]]) : pair[1];
    return [a, draw(able.length > 2 && a !== pair[1] ? [a, pair[1]] : [a])];
  }

  // キャラを選ぶ窓。相手側にいるキャラを選んだら、左右が入れ替わる
  function choose(pair, i) {
    const items = h('ul', { class: 'roster' });
    const fill = (q) => {
      const found = list.filter((c) => c.a && (!q || c.find.includes(plain(q))));
      items.replaceChildren(...found.map((c) => {
        const next = [...pair];
        if (c === pair[1 - i]) next.reverse(); else next[i] = c;
        return h('li', {}, h('a', { href: bout(...next), style: tint(c), 'aria-current': c === pair[i] && 'true' }, h('span', { class: 'mini' }, art(c, 'thumb')), h('span', {}, h('small', {}, 'No.' + c.no), second(c), c.name)));
      }));
      if (!found.length) items.append(h('li', { class: 'note' }, 'あてはまるキャラがいません。'));
    };
    const box = h('dialog', { class: 'picker', 'aria-label': `${CORNERS[i][1]}のキャラを選ぶ`, onclick: (e) => { if (e.target === box) box.close(); }, onclose: () => box.remove() },
      h('div', { class: 'picker-head' }, h('h2', {}, h('i', { class: CORNERS[i][0] }), `${CORNERS[i][1]}のキャラを選ぶ`), h('button', { type: 'button', class: 'link', onclick: () => box.close() }, '閉じる'),
        h('input', { type: 'search', placeholder: '名前やスキルでさがす', 'aria-label': '名前やスキルでさがす', autocomplete: 'off', enterkeyhint: 'search', autofocus: matchMedia('(hover: hover)').matches, oninput: (e) => fill(e.target.value) })),
      items);
    fill('');
    document.body.append(box);
    box.showModal();
    box.style.height = box.offsetHeight + 'px'; // 文字を打って人数がへっても、窓の大きさを変えない
    $('[aria-current]', items)?.scrollIntoView({ block: 'nearest' });
  }

  // できごと1つを文にする
  function sayMove(line, pair) {
    const me = pair[line.who];
    if (line.key === 'revive') return ['復活', `HP${fmt(Math.round(line.heal))}で立ち上がった`];
    const e = Satei.readSkill(me.skills[line.key]).effects, out = [];
    if (line.shots) out.push(line.hits ? (line.damage < 1 ? '防がれた' : `${fmt(Math.round(line.damage))}ダメージ`) + (line.shots > 1 ? `（${line.shots}発中${line.hits}発）` : '') : 'はずれ');
    if (e.reflect && line.hits) out.push(line.damage < 1 ? '防がれた' : `${fmt(Math.round(line.damage))}ダメージを返した`);
    if (e.poison && !line.shots) out.push(line.miss ? 'はずれ' : `${e.poison}秒の毒${line.damage >= 1 ? `で${fmt(Math.round(line.damage))}ダメージ` : ''}`);
    if (e.control) { if (line.stop) out.push(`${e.controlSec}秒の${e.controlName}`); else if (!line.shots) out.push('はずれ'); }
    if (line.wall) out.push(`壁で相手を${line.wall.toFixed(1)}秒止めた`);
    if (line.heal >= 1) out.push(`HP${fmt(Math.round(line.heal))}回復`);
    if (e.grant) out.push(`${me.skills.weapon ? nameOf(me, 'weapon') : '専用武器'}を手に入れた`);
    if (e.speed) out.push(`移動速度${e.speed}倍`);
    if (e.attack) out.push(`攻撃力${e.attack}倍`);
    if (e.rapid) out.push(`攻撃速度${e.rapid}倍`);
    if (e.armor) out.push(`防御力${e.armor}倍`);
    if (e.cut) out.push(`受けるダメージ${e.cut}%減`);
    if (e.shield) out.push(`シールド${e.shield}`);
    if (e.immune) out.push(`${e.immune}秒ダメージを受けない`);
    if (e.revive) out.push(`復活の予約（HP${Math.round(e.revive * 100)}%）`);
    return [nameOf(me, line.key) + (line.again ? 'をもう1回' : ''), out.join('、')];
  }

  // 1戦のHPの移り変わり。点は、スキルが当たったところ
  function hpChart(box) {
    const { show, pair } = box, W = box.clientWidth, H = W > 560 ? 250 : 210, m = { l: 42, r: 80, t: 12, b: 26 };
    const end = show.curve.at(-1)[0], x = (t) => m.l + t / end * (W - m.l - m.r), y = (v) => m.t + (1 - v) * (H - m.t - m.b), at = (t) => show.curve.find((p) => p[0] >= t - 1e-6) || show.curve.at(-1);
    const gap = [0.5, 1, 2, 5, 10, 15, 30].find((s) => end / s <= 6.5) || 30;
    const grid = [0, 0.5, 1].map((v) => `<path class="grid-line" d="M${m.l} ${y(v)}H${W - m.r}"/><text x="${m.l - 8}" y="${y(v) + 4}" text-anchor="end">${v * 100}%</text>`).join('')
      + [...Array(Math.floor(end / gap) + 1)].map((_, i) => `<text x="${x(i * gap)}" y="${H - 6}" text-anchor="middle">${i * gap}${i ? '' : '秒'}</text>`).join('');
    const line = (i) => `<path class="hp ${CORNERS[i][0]}" d="M${show.curve.map((p) => `${x(p[0]).toFixed(1)} ${y(p[1 + i]).toFixed(1)}`).join('L')}"/>`;
    const dots = show.lines.filter((l) => l.at !== undefined && (l.damage > 1 || l.stop)).map((l) => `<circle class="${CORNERS[l.who][0]}" r="5" cx="${x(l.at).toFixed(1)}" cy="${y(at(l.at)[2 - l.who]).toFixed(1)}"/>`).join('');
    const rest = show.curve.at(-1).slice(1), tag = (i) => { // 線のはしに、残りHPを書く
      const near = Math.abs(rest[0] - rest[1]) * (H - m.t - m.b) < 18, down = rest[i] <= 0;
      return `<circle class="${CORNERS[i][0]}" r="5" cx="${x(end)}" cy="${y(rest[i])}"/><text class="end" x="${x(end) + 11}" y="${y(rest[i]) + (near ? (down || rest[i] < rest[1 - i] ? 8 : -6) : 5)}">${down ? 'KO' : `残り${Math.max(1, Math.round(rest[i] * 100))}%`}</text>`;
    };
    box.innerHTML = `<svg width="${W}" height="${H}" role="img" aria-label="2体のHPの移り変わり">${grid}${line(0)}${line(1)}${dots}${tag(0)}${tag(1)}<path class="hair" d="M0 ${m.t}V${H - m.b}"/><rect class="hit" data-tip="" x="${m.l}" y="0" width="${W - m.l - m.r}" height="${H - m.b}"/></svg>`;
    const hair = $('.hair', box), hit = $('.hit', box);
    const read = (e) => {
      const p = at((e.clientX - box.getBoundingClientRect().left - m.l) / (W - m.l - m.r) * end), move = show.lines.find((l) => l.at !== undefined && Math.abs(l.at - p[0]) < end / 80);
      hair.setAttribute('transform', `translate(${x(p[0])})`); hair.classList.add('on');
      hit.dataset.tip = `${pair.map((c, i) => `${c.call} ${Math.ceil(p[1 + i] * 100)}%`).join('　')}\n${p[0].toFixed(1)}秒${move ? ` ${sayMove(move, pair).join('')}` : ''}`;
    };
    hit.addEventListener('pointerdown', read);
    hit.addEventListener('pointermove', read);
  }

  // 決め手。計算に少しかかるので、画面を止めないように1つずつ進める
  async function explain(box, pair, r) {
    r.keys ??= [];
    const todo = r.todo ??= Battle.factors(...pair, r);
    while (todo.length) {
      await new Promise((done) => { setTimeout(done); });
      if (!box.isConnected) return;
      const f = todo.shift();
      if (f) r.keys.push({ ...f, now: f.measure() });
    }
    const what = ({ who, kind, key }) => {
      const me = pair[who], foe = pair[1 - who];
      if (kind === 'skill') return [nameOf(me, key), SLOTS.find((s) => s.key === key).name];
      if (kind === 'element') return ['属性の相性', `${me.elements[0]}の攻撃が${Battle.element(me.elements, foe.elements)}倍`];
      const [, name] = STATS.find(([k]) => k === key);
      return [`${name}の差`, `${me.stats[key]} 対 ${foe.stats[key]}`];
    };
    box.replaceChildren(...pair.map((c, who) => {
      const top = r.keys.filter((f) => f.who === who && f.was - f.now >= 0.02).sort((a, b) => a.now - b.now).slice(0, 3), was = who ? 1 - r.rate : r.rate;
      return h('div', { class: CORNERS[who][0] }, h('h3', {}, h('i', {}), c.call),
        top.length ? h('ul', {}, top.map((f) => {
          const [name, note] = what(f);
          return h('li', {}, h('span', {}, h('b', {}, name), h('small', {}, note)), h('span', { class: 'fall' }, `${percent(f.was)} → `, h('b', {}, percent(f.now))),
            h('span', { class: 'track', 'aria-hidden': 'true' }, h('i', { class: 'was', style: { width: f.was * 100 + '%' } }), h('i', { style: { width: f.now * 100 + '%' } })));
        })) : h('p', { class: 'note' }, was > 0.9 ? 'どれか1つが無くても、勝率はほとんど変わりません。' : was < 0.1 ? '勝ち目をつくっているものは、見つかりませんでした。' : '飛びぬけた決め手はありません。'));
    }));
  }

  function battle(pair) {
    if (!pair) return h('div', { class: 'nobody' }, h('p', {}, '数値のそろったキャラが2体になると、予想できます。'), h('a', { class: 'btn', href: '#' }, '図鑑を見る'));
    const [a, b] = pair, D = Battle.DUEL, key = bout(a, b);
    if (!bouts.has(key)) { const r = Battle.predict(a, b); bouts.set(key, Object.assign(r, { show: r.replay() })); }
    const r = bouts.get(key), left = Math.min(99, Math.max(1, Math.round(r.rate * 100))), odds = [left, 100 - left];
    const lead = Math.max(...odds), win = pair[odds[0] >= odds[1] ? 0 : 1];
    const call = lead < 55 ? 'ほぼ互角' : `${win.call}が${lead < 65 ? 'やや' : lead < 80 ? '' : lead < 95 ? 'かなり' : '圧倒的に'}有利`;
    const long = [...r.all].sort((x, y) => x.t - y.t)[r.all.length >> 1];

    const fighter = (c, i) => h('div', { class: `step ${CORNERS[i][0]}`, style: { ...tint(c), '--k': Math.max(0, odds[i] - 50) / 49 } },
      h('a', { class: 'who', href: '#' + c.no, 'aria-label': c.full + 'のページ' }, h('span', { class: 'moon' }), art(c, 'thumb', { loading: 'eager' })),
      h('div', { class: 'cap' },
        h('span', { class: 'meta' }, h('span', { class: 'no' }, 'No.' + c.no), rankTag(c.rank)),
        h('button', { type: 'button', class: 'chosen', 'aria-haspopup': 'dialog', title: 'キャラを変える', onclick: () => choose(pair, i) }, h('span', { class: 'sr' }, `${CORNERS[i][1]}のキャラを変える。いまは`), h('span', {}, second(c), c.name)),
        h('span', { class: 'under' }, elementChips(c))));
    const edge = (me, foe) => h('span', {}, me.elements[0] ? [elementIcon(me.elements[0]), h('span', { class: 'sr' }, me.elements[0]), h('i', { 'aria-hidden': 'true' }, '→'), foe.elements.map((e) => [elementIcon(e), h('span', { class: 'sr' }, e)])] : '属性なし', h('b', {}, `${Math.round(Battle.element(me.elements, foe.elements) * 100) / 100}倍`));

    const chart = Object.assign(h('div', { class: 'chart' }), { show: r.show, pair });
    const moves = r.show.lines.filter((l) => !l.shots || l.hits + l.miss > 0).map((l) => [l, ...sayMove(l, pair)]);
    const log = h('ol', { class: 'moves' }, moves.map(([l, name, text]) => h('li', { class: CORNERS[l.who][0] }, h('time', {}, l.t.toFixed(1) + '秒'), h('div', {}, h('span', { class: 'sr' }, pair[l.who].call), h('b', {}, name), text && h('span', {}, text)))),
      h('li', { class: 'over' }, r.show.over ? `${D.time}秒で決着がつかず、残りHPの多い${pair[r.show.win].call}の勝ち` : `${r.show.t.toFixed(1)}秒、${pair[1 - r.show.win].call}が倒れて${pair[r.show.win].call}の勝ち`));

    const both = (name, get, max) => { const v = pair.map(get); return h('li', {}, h('b', { class: v[0] > v[1] && 'win' }, fmt(v[0])), h('span', { class: 'track' }, h('i', { class: 'red', style: { width: v[0] / max * 100 + '%' } })), h('span', {}, name), h('span', { class: 'track' }, h('i', { class: 'blue', style: { width: v[1] / max * 100 + '%' } })), h('b', { class: v[1] > v[0] && 'win' }, fmt(v[1]))); };
    const top = Math.max(...pair.flatMap((c) => Object.values(c.a.parts)));
    const keys = h('div', { class: 'keys' }, h('p', { class: 'note' }, '計算しています…'));
    setTimeout(() => explain(keys, pair, r));

    return h('div', { class: 'battle' },
      h('header', { class: 'head' }, h('h1', {}, '対戦予想'), h('p', {}, `2体が1対1で決闘したら、どちらが勝つか。${fmt(D.fights)}回戦わせて勝率を出します。`),
        h('button', { type: 'button', class: 'btn', onclick: () => visit(bout(...lottery(pair))) }, 'おまかせで選ぶ')),
      h('div', { class: 'arena' }, h('div', { class: 'duel' }, fighter(a, 0), h('b', { class: 'versus', 'aria-hidden': 'true' }, 'VS'), fighter(b, 1))),
      h('div', { class: 'panel' },
        h('section', { class: 'odds', 'aria-label': '予想' },
          h('strong', {}, odds[0], h('small', {}, '%')), h('h2', {}, call, h('small', {}, long.over ? `${D.time}秒でも決着がつきにくい` : `決着まで${Math.max(1, Math.round(long.t))}秒くらい`)), h('strong', {}, odds[1], h('small', {}, '%')),
          h('div', { class: 'split', role: 'img', 'aria-label': `勝率は${a.call}が${odds[0]}%、${b.call}が${odds[1]}%` }, h('i', { class: 'red', style: { 'flex-grow': odds[0] } }), h('i', { class: 'blue', style: { 'flex-grow': odds[1] } })),
          h('p', { class: 'edges' }, edge(a, b), h('span', {}, '属性の相性'), edge(b, a))),
        h('section', { class: 'block' }, h('h2', {}, '決め手', h('small', {}, 'もしそれが無かったら、勝率はどうなるか')), keys),
        h('section', { class: 'block' }, h('h2', {}, '戦いのようす', h('small', {}, 'いちばんありそうな1戦のHP')),
          h('ul', { class: 'legend' }, pair.map((c, i) => h('li', {}, h('i', { class: CORNERS[i][0] }), h('b', {}, c.call))), h('li', {}, h('i', { class: 'spot' }), h('span', {}, 'スキルが当たったところ'))), chart,
          h('details', { open: moves.length <= 12 }, h('summary', {}, `スキルの流れ（${moves.length}回）`), log)),
        h('section', { class: 'block' }, h('h2', {}, '数値くらべ'), h('div', { class: 'facing' },
          h('ul', {}, STATS.map(([k, name]) => both(name, (c) => c.stats[k], statMax))),
          h('ul', {}, both('査定値', (c) => c.a.total, Math.max(a.a.total, b.a.total)), PARTS.map((p) => both(p.name, (c) => c.a.parts[p.key], top))))),
        h('section', { class: 'block' }, h('h2', {}, '予想の決まり'),
          h('dl', { class: 'rules' }, [
            ['ダメージ', `査定と同じ計算に、決闘の${D.damage}倍と属性の相性をかける。1発ごとに±${D.spread * 100}%、腕前や調子の差として1戦ごとに±${D.luck * 100}%変わる`],
            ['属性の相性', `攻撃に乗るのは1つ目の属性だけ。得意な相手には${RULE.strong}倍（${chartText()}）、同じ属性には${RULE.same}倍`],
            ['扇形の弾幕', '近いほどたくさん当たる。半分くらい当たる近さになってから使う'],
            ['ダメージ返し', `受けたダメージを、属性や防御力に関係なくそのまま返す。通常攻撃は射程${D.reach}mの攻撃とみなす。倒された一撃は返せない`],
            ['壁', '相手は、横幅の半分だけ横へ動いて回りこむまで、近づけず攻撃もできない。自分の攻撃は通る。触れたときのダメージは、書かれていなければ無し'],
            ['毒', `1秒ごとに威力${RULE.poison}のダメージ。防御力と属性の相性は効くが、「攻撃を受けた時」のスキルは出ない`],
            ['フィールド', '壊れたときに中にいれば、かならず当たる。相手は外へ逃げず、戦いつづけるとする'],
            ['重なる強化', '使うたびに1段階上がる。書かれた秒数のあいだ使わないと、1段階下がる'],
            ['復活', '「戦闘開始時」の復活予約は1戦に1回'],
            ['スキル', `はじめからぜんぶ使える。使い直せるまで、アクティブは${RULE.cooldown.active}秒、スペシャルは${RULE.cooldown.special}秒（知能が高いほど早い）`],
            ['当たりやすさ', `通常攻撃はかならず当たる。スキルは${D.miss * 100}%はずれ、相手のほうが毎秒1m速いごとに、さらに${RULE.dodge * 100}%はずれる`],
            ['間合い', `${D.start}m離れて始める。射程の短いほうは、相手の攻撃を受けながら近づく`],
            ['時間切れ', `${D.time}秒で決着がつかなければ、残りHPの割合が多いほうの勝ち`],
          ].map(([k, v]) => [h('dt', {}, k), h('dd', {}, v)])),
          h('p', { class: 'note' }, 'シートの数値で計算しています。ゲームの中の数値とちがうキャラは、実際の決闘の結果も変わります。属性ごとの効果（「氷」の鈍足など）、回復薬、コミュ力、希少性は入れていません。'))));
  }

  // ---- 査定のしくみ ----
  // ---- 空き枠さがし ----
  let ideas = null; // いま出ているヒント。ほかのページから戻っても、同じものを出す
  function gaps() {
    const s = Gaps.survey(list, RANKS);
    const free = () => h('b', { class: 'free' }, '空き');
    const label = (els) => els.map((e) => h('span', { class: 'el', style: { '--c': elementOf(e).base } }, elementIcon(e), e));
    const faces = (cs) => h('span', { class: 'faces' }, cs.map((c) => h('a', { href: '#' + c.no, title: c.call, 'aria-label': c.call, style: tint(c) }, h('span', { class: 'mini' }, art(c, 'thumb')))));
    const statName = (k) => STATS.find(([key]) => key === k)[1];

    // 次の1体のヒント
    const cards = h('ul', { class: 'ideas', 'aria-live': 'polite' });
    const deal = (els) => {
      ideas = Gaps.hints(s, 3, { els });
      show();
    };
    const show = () => cards.replaceChildren(...ideas.map((x) => {
      const none = [!x.rank.owners.length && `${x.rank.rank}ランク`, `${x.elements.join('・')}${x.elements.length > 1 ? 'の組み合わせ' : 'だけの属性'}`, !x.power.owners.length && x.power.name].filter(Boolean);
      return h('li', { style: tint({ elements: x.elements }) },
        h('div', { class: 'who-is', 'aria-hidden': 'true' }, h('span', {}, '？')),
        h('p', { class: 'meta' }, rankTag(x.rank.rank), x.cost !== null && h('span', { class: 'no' }, `コスト${x.cost.toFixed(1)}くらい`)),
        h('p', { class: 'els' }, label(x.elements)),
        h('h3', {}, `「${x.power.name}」の使い手`),
        h('dl', {},
          h('dt', {}, '持ち味'), h('dd', {}, `${statName(x.stat.key)}が高め`),
          x.total !== null && [h('dt', {}, '査定の目安'), h('dd', {}, fmt(x.total))],
          h('dt', {}, 'スキル文の例'), h('dd', {}, x.power.example)),
        h('p', { class: 'why' }, `まだいない：${none.join('、')}`));
    }));
    if (ideas) show(); else deal();
    const top = h('section', { class: 'panel' }, h('div', { class: 'top' }, h('h2', {}, '次の1体のヒント'), h('button', { class: 'btn', type: 'button', onclick: () => deal() }, 'ほかのヒント')), cards,
      h('p', { class: 'note' }, 'まだ少ないものほど出やすくしています。', Gaps.TASTE.rest.length > 0 && `${Gaps.TASTE.rest.join('・')}ランクは特別枠なので出しません。`, 'スキル文の例は、そのままシートに書けば図鑑が読み取れます（数字は自由に変えられます）。ゲームでも使えるかどうかは別です。'));

    // 属性の組み合わせ
    const told = h('div', { class: 'told', role: 'status' }, h('p', {}, 'マスを押すと、だれがいるかが出ます。空いているマスからは、ヒントも作れます。'));
    const cells = [];
    const cell = (a, b) => {
      const els = a === b ? [a] : [a, b], cs = s.pairs.get(Gaps.pairKey(a, b)) || [], name = els.length > 1 ? els.join('・') : `${a}だけ`;
      const button = h('button', { type: 'button', class: cs.length ? 'full' : 'empty', style: tint({ elements: els }), 'aria-pressed': 'false', 'aria-label': `${name} ${cs.length}体`, onclick: () => {
        cells.forEach((x) => x.setAttribute('aria-pressed', x === button));
        told.replaceChildren(h('p', { class: 'els' }, label(els), h('b', {}, cs.length ? `${cs.length}体` : 'まだいません')),
          cs.length ? h('p', { class: 'names' }, cs.map((c) => h('a', { href: '#' + c.no }, c.call)))
            : h('button', { class: 'btn', type: 'button', onclick: () => { deal(els); top.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth', block: 'start' }); } }, 'この属性でヒントを作る'));
      } }, cs.length > 0 && [art(cs[0], 'thumb'), cs.length > 1 && h('b', {}, cs.length)]);
      cells.push(button);
      return h('td', {}, button);
    };
    const kindHead = (e, scope) => h('th', { scope }, elementIcon(e), h('span', {}, e));
    const filled = [...s.pairs.keys()].length, all = s.kinds.length ** 2;
    const pairs = h('section', { class: 'panel' }, h('h2', {}, '属性の組み合わせ', h('small', {}, `${all}マスのうち${all - filled}マスが空き`)),
      h('p', { class: 'note' }, '攻撃の相性に使うのは1番めの属性だけなので、順番が逆なら別の組み合わせです。ななめのマスは、その属性だけのキャラです。'),
      h('table', { class: 'pairs' }, h('thead', {}, h('tr', {}, h('td', {}, h('span', {}, '1番め↓'), h('span', {}, '2番め→')), s.kinds.map((e) => kindHead(e, 'col')))),
        h('tbody', {}, s.kinds.map((a) => h('tr', {}, kindHead(a, 'row'), s.kinds.map((b) => cell(a, b)))))), told);

    // ランクと持ち味
    const span = (r) => (r.owners.length && Number.isFinite(r.low) ? `コスト${r.low === r.high ? r.low.toFixed(1) : `${r.low.toFixed(1)}〜${r.high.toFixed(1)}`}` : r.cost !== null ? `コスト${r.cost.toFixed(1)}くらい` : '');
    const ranks = h('section', { class: 'panel' }, h('h2', {}, 'ランク'), h('ul', { class: 'counts' }, s.ranks.map((r) => h('li', {}, h('span', { class: 'key' }, rankTag(r.rank)), h('b', {}, `${r.owners.length}体`),
      r.owners.length ? faces(r.owners) : h('span', {}, free()), h('small', {}, span(r))))));
    const stats = h('section', { class: 'panel' }, h('h2', {}, '持ち味', h('small', {}, '平均とくらべて、いちばん高いステータス')), h('ul', { class: 'counts' }, s.stats.map((x) => h('li', {}, h('span', { class: 'key' }, statName(x.key)), h('b', {}, `${x.owners.length}体`),
      x.owners.length ? faces(x.owners) : h('span', {}, free())))));

    // 能力。少ないものから並べる
    const groups = [...Gaps.GROUPS, 'そのほか'].map((g) => [g, s.abilities.filter((x) => x.group === g).sort((x, y) => x.owners.length - y.owners.length)]).filter(([, xs]) => xs.length);
    const powers = h('section', { class: 'panel' }, h('h2', {}, '能力', h('small', {}, `${s.abilities.length}種類のうち${s.abilities.filter((x) => !x.owners.length).length}種類が空き`)),
      h('div', { class: 'powers' }, groups.map(([g, xs]) => h('section', {}, h('h3', {}, g), h('ul', {}, xs.map((x) => h('li', { class: !x.owners.length && 'empty' },
        h('p', {}, h('b', {}, x.name), x.owners.length ? h('small', {}, `${x.owners.length}体`) : free()),
        x.owners.length ? faces(x.owners) : h('p', { class: 'eg' }, x.example))))))));

    return h('div', { class: 'gaps' }, h('header', { class: 'head' }, h('h1', {}, '空き枠さがし'), h('p', {}, `いまいる${s.size}体を数えて、まだ少ないところを見つけます。`)),
      top, pairs, h('div', { class: 'halves' }, ranks, stats), powers);
  }

  function about() {
    const cd = RULE.cooldown, total = RULE.foe * RULE.time;
    const rows = (items) => h('dl', { class: 'rules' }, items.map(([k, v]) => [h('dt', {}, k), h('dd', {}, v)]));
    return h('article', { class: 'panel doc' },
      h('h1', {}, '査定のしくみ'),
      h('p', { class: 'big-lead' }, `毎秒${RULE.foe}ダメージを与えてくる「標準の敵」と、1対1で${RULE.time}秒戦ったらどうなるか。`),
      h('p', {}, '与えるダメージ、耐えられるダメージ、かわせるダメージ、止められるダメージを計算し、ぜんぶ同じ「ダメージの量」として足したものが査定値です。最後に、いまいるほかのキャラとくらべて、属性の相性と希少性を入れます。シートに書かれたことだけで決まるので、新しいキャラも同じ決まりで自動的に査定されます。'),
      h('h2', {}, `${PARTS.length}つの項目`),
      h('dl', { class: 'rules parts-list' }, PARTS.map((p) => [h('dt', {}, h('i', { class: 'p-' + p.key }), p.name), h('dd', {}, {
        attack: '通常攻撃とスキルで、敵に与えるダメージ。攻撃力・素早さ・スキルの威力で決まります。',
        guard: '倒れるまでに耐えられるダメージ。体力と防御力に、回復・復活・無敵のぶんを足します。',
        move: '動きでかわせるダメージ。素早さ、ジャンプや突進の距離、移動速度アップ、射程の長さで決まります。',
        control: '敵を止めて防げるダメージ。スタンや暗闇の秒数で決まります。',
        team: '仲間の力を引き出すぶん。コミュ力で決まります。',
        rare: `ほかのキャラが持っていない能力や属性のぶん。${RULE.rare}点が満点です。`,
      }[p.key])])),
      h('h2', {}, 'ステータスの換算'),
      h('p', {}, '天鳥界オンラインで実際に使われている計算式と同じです。'),
      rows([
        ['体力', '最大HP ＝ 200 ＋ 体力 × 6'],
        ['攻撃力', '与えるダメージ ＝ 威力 ×（0.6 ＋ 攻撃力 ÷ 100）'],
        ['防御力', '100で2倍、200で3倍のダメージに耐えられる'],
        ['素早さ', '移動速度 ＝ 4 ＋ 素早さ ÷ 40（m/秒）。通常攻撃の間隔 ＝ 1.6 − 素早さ ÷ 250（秒）'],
        ['知能', '高いほどスキルを早く使い直せる。400で2倍'],
        ['コミュ力', '仲間1人の力を コミュ力 ÷（コミュ力 ＋ 200）だけ引き出す'],
      ]),
      h('h2', {}, 'スキルの文章の読みかた'),
      rows([
        ['威力', `書かれた数字 × 当たる回数 × 使える回数。「弾幕」は1回で${RULE.barrage}発、「◯秒間放つ」は${RULE.tick}秒ごとに当たる計算`],
        ['使える回数', `アクティブは${cd.active}秒、スペシャルは${cd.special}秒に1回（シートに再使用時間がないため、ゲームの標準の長さ）。専用武器は手に入れた数だけ`],
        ['パッシブの回数', `「攻撃ヒット時」は通常攻撃の回数、「攻撃を受けた時」は${RULE.hitInterval}秒に1回、「スキル発動時」はそのスキルを使った回数だけ出る。効果時間のあいだにまた出たら、時間だけが延びて倍率は重ならない`],
        ['扇形の弾幕', `「扇形-横幅◯m」に広がる弾は、${RULE.foeRange}m先の敵に当たる数だけ。1体の幅は${RULE.body}mとする`],
        ['ダメージ返し', `受けたダメージと同じ量を火力に入れる。返せるのは、${RULE.time}秒か、倒れるまでに受けるぶんまで。通常攻撃も射程${RULE.foeRange}mの攻撃として返せる`],
        ['壁', `敵が横幅の半分だけ横へ動いて回りこむ時間（毎秒${RULE.foeSpeed}m）を、攻撃されない時間として妨害に入れる。触れたときのダメージは、書かれていなければ数えない`],
        ['毒', `1秒ごとに威力${RULE.poison}のダメージ。もう一度当たると、時間だけが延びる。「毎秒◯ダメージ」と書かれていれば、そちらを使う`],
        ['フィールド', '「◯秒後に壊れ、中にいた敵にダメージ」は、壊れるまでの時間を引いて数える'],
        ['開始時の回復', '1対1では満タンから始まるので、数えない'],
        ['重なる強化', '「*1.1,*1.2,...*1.5」のように重なる効果は、いちばん下と上の真ん中（1.3倍）で計算する'],
        ['特殊属性', '「備考」に書かれた効果を読む。相性の倍率には関係しない。「戦闘開始時」の効果は1戦に1回'],
        ['チャージ・硬直', 'そのあいだは通常攻撃ができない'],
        ['回復', `「攻撃が当たるたび」などの条件も数える。${RULE.time}秒で受ける${total}ダメージより多くは数えない`],
        ['スタン・暗闇', `敵が攻撃できない秒数 × ${RULE.foe}ダメージ`],
        ['移動', `${RULE.safeMeters}m動くごとに、1秒ぶんの攻撃をかわせる。ほかの動きと合わせて${RULE.dodgeMax * 100}%まで`],
        ['射程', `敵の射程${RULE.foeRange}mより長いぶん、近づかれるまで先に攻撃できる（敵は毎秒${RULE.foeSpeed}m近づく）`],
        ['効果の長さ', `秒数が書かれていないフィールドやバフは${RULE.lasting}秒とする`],
      ]),
      h('h2', {}, '属性の相性'),
      h('p', {}, 'ほかのキャラ全員と1回ずつ当たるとして、与えるダメージと受けるダメージが平均で何倍になるかを出し、火力と耐久にかけます。いまの属性の偏りがそのまま出るので、有利な相手が多い属性ほど高くなります。'),
      rows([
        ['倍率', `攻撃に乗るのは1つ目の属性だけ。得意な相手には${RULE.strong}倍（${chartText()}）、同じ属性には${RULE.same}倍（ゲームと同じ）`],
        ['力の差', `差が大きい相手とは、相性が良くても悪くても勝敗が変わらないので、数えない。弱いほうの査定値（相性と希少性ぬき）が強いほうの${Math.round(RULE.close * 100)}%以上ならぜんぶ数え、そこから少しずつ減らして、${Math.round(RULE.apart * 100)}%以下なら0にする`],
        ['顔ぶれ', 'キャラが増えると顔ぶれが変わるので、前からいるキャラの査定値も少し動く'],
      ]),
      h('h2', {}, '希少性'),
      h('p', {}, '替えのきかないキャラほど高くなります。復活、無敵、スタンのような能力の種類と属性ごとに、いま何体が持っているかを数えます。'),
      rows([
        ['珍しさ', `持っているのが1体だけなら満点、全員なら0点。いまの${crowd.size}体なら、${[2, 5].filter((n) => n < crowd.size).map((n) => `${n}体で${Math.round((1 - Math.log(n) / Math.log(crowd.size)) * 100)}%`).join('、')}`],
        ['足しかた', `珍しいものから順に${RULE.rareSteps.length}つまで。${RULE.rareSteps.map((k, i) => `${i + 1}つめは${k * 100}%`).join('、')}で足す。能力の数が多いだけでは高くならない`],
        ['属性', `能力の${RULE.rareElement * 100}%の重さで数える。2つ目の属性も入れる`],
        ['大きさ', `3つとも1体だけの能力なら${RULE.rare}点。順位が近いキャラどうしは入れかわるが、強さの差が大きいキャラはひっくり返らない`],
        ['顔ぶれ', '同じ能力のキャラが増えると下がる'],
      ]),
      h('h2', {}, '入れていないもの'),
      h('ul', {}, h('li', {}, 'コストとランク'), h('li', {}, '属性ごとの効果（ゲームで「飛」につく移動速度+8%など。シートに数字が書かれていないため）'), h('li', {}, '一度に何体も当てられる強さ（1対1で計算するため）'), h('li', {}, 'レベルと覚醒')),
      h('p', { class: 'note' }, '決まりの数字を少し変えるだけで、差が小さいキャラどうしの順位は入れかわります。数十点の差は「ほぼ同じ強さ」と見てください。'),
      h('p', {}, h('a', { class: 'btn', href: '#ranking' }, 'ランキングを見る')));
  }

  // ---- 画面の切り替え ----
  const main = $('#main');
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  let page = null, tools = null, body = null, current = null;

  function draw() { // しぼりこみの結果だけを書き直す（入力中の文字は消さない）
    if (!body) return;
    fit.disconnect();
    tools?.update();
    if (page === 'shelf') {
      const items = sorted(list.filter((c) => inScope(c) && hits(c)));
      body.replaceChildren(counter(items.length), items.length ? (state.view === 'table' ? table(items) : shelf(items)) : nobody());
      body.querySelectorAll('.shelf').forEach(arrange); // スクロール位置をもどす前に、段組みを決めておく
    } else if (page === 'ranking') {
      body.replaceChildren(...ranking());
      document.querySelectorAll('[data-metric]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.metric === state.metric));
      const m = metricOf(state.metric), title = m.key === 'total' ? '強さランキング' : `${m.name}ランキング`;
      $('.head h1').textContent = title;
      document.title = `${title} | 天鳥界キャラクター図鑑`;
    }
  }

  function route() {
    let hash = '';
    try { hash = decodeURIComponent(location.hash.slice(1)); } catch { /* こわれたURLなら図鑑を出す */ }
    if (hash === 'main') { main.focus(); return; }
    const c = /^\d+$/.test(hash) && list.find((x) => x.id === Number(hash));
    const [name, sub, other] = hash.split('-');
    page = c ? 'chara' : { ranking: 'ranking', battle: 'battle', satei: 'about', gaps: 'gaps', island: 'island', museum: 'museum' }[name] || 'shelf';
    if (page === 'ranking') state.metric = metricOf(sub) ? sub : 'total';
    tools = body = null;
    $('dialog')?.close(); // キャラを選ぶ窓を開いたまま「戻る」を押したとき
    untip();
    IslandView.leave(); MuseumView.leave();
    document.body.dataset.page = page;
    document.querySelectorAll('.bar nav a').forEach((a) => (a.dataset.page === page ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
    if (page === 'chara') {
      main.replaceChildren(detail(c));
      document.title = `${c.full} | 天鳥界キャラクター図鑑`;
    } else if (page === 'battle') {
      const pair = match(sub, other);
      if (pair) history.replaceState(history.state, '', bout(...pair)); // だれとだれの予想か、URLで分かるようにする
      main.replaceChildren(battle(pair));
      main.querySelectorAll('.arena, .chart').forEach((el) => { fit.observe(el); });
      document.title = `${pair ? `${pair[0].call} 対 ${pair[1].call}の予想` : '対戦予想'} | 天鳥界キャラクター図鑑`;
    } else if (page === 'gaps') {
      main.replaceChildren(gaps());
      document.title = '空き枠さがし | 天鳥界キャラクター図鑑';
    } else if (page === 'island') {
      const { el, title } = IslandView.page({ h, art, tint, elementOf, elementIcon, store, calm, toast, visit, refresh: route, list: () => list }, sub);
      main.replaceChildren(el);
      document.title = `${title} | 天鳥界キャラクター図鑑`;
    } else if (page === 'museum') {
      const { el, title, open } = MuseumView.page({ h, art, artTries, tint, elementOf, elementIcon, store, calm, toast, visit, picture: showPicture, refresh: route, moved: () => { current = location.hash; }, list: () => list }, sub);
      main.replaceChildren(el);
      document.title = `${title} | 天鳥界キャラクター図鑑`;
      open?.();
    } else if (page === 'about') {
      main.replaceChildren(about());
      document.title = '査定のしくみ | 天鳥界キャラクター図鑑';
    } else {
      tools = toolbar(page);
      body = h('div', { class: 'body' });
      if (page === 'ranking') {
        main.replaceChildren(
          h('header', { class: 'head' }, h('h1'),
            h('p', {}, 'ステータスとスキルの数値から出した独自の査定です。コストとランクは使いません。', h('a', { href: '#satei' }, '査定のしくみ'))),
          metricTabs(), tools, body);
      } else {
        main.replaceChildren(h('h1', { class: 'sr' }, '天鳥界キャラクター図鑑'), tools, body);
        document.title = '天鳥界キャラクター図鑑';
      }
      draw();
    }
    current = location.hash;
    scrollTo(0, history.state?.y || 0);
  }

  // もどったときに、見ていた場所へもどす
  history.scrollRestoration = 'manual';
  const from = { hash: '', y: 0 }; // キャラを開く前に見ていた一覧
  const keep = () => {
    history.replaceState({ y: Math.round(scrollY) }, '');
    if (page !== 'chara' && page !== 'about') Object.assign(from, { hash: location.hash, y: Math.round(scrollY) });
  };
  let timer = 0;
  addEventListener('scroll', () => { untip(); clearTimeout(timer); timer = setTimeout(keep, 200); }, { passive: true });

  // 一覧とキャラのページを行き来するとき、同じ絵がそのまま動く
  const pictureOf = (no) => $(`.who[href="#${no}"] .art, .row[href="#${no}"] .art`, main);
  function turn(change, picture) {
    if (!document.startViewTransition || calm()) return change();
    const opened = page === 'chara' && location.hash.slice(1);
    if (picture) picture.style.viewTransitionName = 'chara';
    const move = document.startViewTransition(() => {
      if (picture) picture.style.viewTransitionName = '';
      change();
      const back = opened && page !== 'chara' && pictureOf(opened);
      if (back) { back.style.viewTransitionName = 'chara'; move.finished.finally(() => { back.style.viewTransitionName = ''; }); }
    });
    move.ready.catch(() => {});
    move.finished.catch(() => {});
  }
  addEventListener('popstate', () => { clearTimeout(timer); if (location.hash !== current) route(); });
  function visit(href, state = null, picture = null) {
    clearTimeout(timer); keep();
    turn(() => { history.pushState(state, '', href); route(); }, picture);
  }
  document.addEventListener('click', (e) => {
    const link = e.target.closest('a[href^="#"]');
    if (!link || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const href = link.getAttribute('href');
    if (href === '#main') return;
    e.preventDefault();
    link.closest('dialog')?.close();
    if (href === (location.hash || '#')) return;
    visit(href, link.matches('.back') ? { y: from.y } : null, /^#\d+$/.test(href) && page !== 'chara' ? $('.art', link) : null);
  });
  addEventListener('keydown', (e) => {
    if (page !== 'chara' || e.metaKey || e.ctrlKey || e.altKey || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
    const go = { ArrowLeft: '.pager .prev', ArrowRight: '.pager .next' }[e.key];
    if (go) $(go + '[href]')?.click();
  });

  // グラフにふれたときの数字。HPのグラフでは、線をかくさないように上に出す
  const tip = $('#tip');
  function untip() { tip.classList.remove('on'); $('.hair.on')?.classList.remove('on'); }
  const point = (e) => {
    const t = e.target.closest?.(e.pointerType === 'touch' ? '.hit' : '[data-tip]');
    if (!t) { untip(); return; }
    tip.classList.add('on');
    const top = t.matches('.hit') ? t.getBoundingClientRect().top + 4 : e.clientY - 14;
    const [value, name] = t.dataset.tip.split('\n');
    tip.replaceChildren(h('b', {}, value), name);
    tip.style.transform = `translate(${Math.min(innerWidth - tip.offsetWidth - 8, Math.max(8, e.clientX - tip.offsetWidth / 2))}px, ${Math.max(8, top - tip.offsetHeight)}px)`;
  };
  document.addEventListener('pointerdown', point);
  document.addEventListener('pointermove', point);
  document.addEventListener('pointercancel', untip);
  document.documentElement.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'touch') untip(); });

  let hide = 0;
  function toast(text) {
    const t = $('#toast');
    t.textContent = text; t.classList.add('on');
    clearTimeout(hide); hide = setTimeout(() => t.classList.remove('on'), 5000);
  }

  // ---- シートとの同期 ----
  async function fetchSheet() {
    const base = `https://docs.google.com/spreadsheets/d/${CFG.sheet}`;
    for (const url of [`${base}/export?format=csv&gid=${CFG.gid}`, `${base}/gviz/tq?tqx=out:csv&gid=${CFG.gid}`]) {
      try {
        const res = await fetch(url, { signal: AbortSignal.timeout(9000), cache: 'no-store' });
        const csv = res.ok ? await res.text() : '';
        if (csv && Sheet.toCharacters(csv).length) return csv;
      } catch { /* つぎの方法をためす */ }
    }
    return null;
  }
  async function sync() {
    const csv = await fetchSheet(), note = $('#sync');
    if (!csv) { note.textContent = `スプレッドシートを読めなかったので、${hm(dataAt)} の控えを表示しています。`; return; }
    const same = JSON.stringify(Sheet.toCharacters(csv)) === raw;
    dataAt = new Date().toISOString();
    store.set('sheet', { at: dataAt, csv });
    note.textContent = `スプレッドシートと同期ずみ（${clock(dataAt)}）`;
    if (same) return;
    const before = new Set(list.map((c) => c.id));
    use(csv);
    const added = list.filter((c) => !before.has(c.id));
    if (MuseumView.busy()) { MuseumView.rebuild(); return; }
    if (IslandView.busy()) return; // 戦っているあいだは画面を作り直さない。戦いが終わると新しい数値になる
    const y = scrollY;
    if (body && document.activeElement?.type === 'search') draw(); else route(); // 文字を打っているあいだは、入力らんを作り直さない
    scrollTo(0, y);
    if (!fresh) return; // 増えたお知らせは、前にも来た人にだけ出す
    toast(added.length ? `${added.map((c) => c.call).slice(0, 3).join('、')}${added.length > 3 ? `ほか${added.length - 3}体` : ''}が増えました` : 'シートの変更を反映しました');
  }

  // ---- はじめる ----
  document.querySelectorAll('[data-game]').forEach((a) => { a.href = CFG.game; });
  const saved = store.get('sheet');
  const fresh = saved?.csv && saved.at > SNAPSHOT.at;
  try { use(fresh ? saved.csv : SNAPSHOT.csv); dataAt = fresh ? saved.at : SNAPSHOT.at; } catch { use(SNAPSHOT.csv); dataAt = SNAPSHOT.at; }
  route();
  sync();
})();
