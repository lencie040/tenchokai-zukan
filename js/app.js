/* 天鳥界キャラクター図鑑 — 画面 */
(() => {
  'use strict';
  const CFG = window.ZUKAN;
  const { RULE, PARTS, SLOTS, assess, worth, rankBy, splitSkill } = Satei;

  const RANKS = ['SSS', 'SS', 'S', 'A', 'B', 'C', 'D', 'E'];
  const STATS = [['hp', '体力'], ['atk', '攻撃力'], ['def', '防御力'], ['com', 'コミュ力'], ['spd', '素早さ'], ['int', '知能']];
  // base = 月やチップの色、deep = 白い紙の上で使う濃い色
  const ELEMENTS = {
    氷: { base: '#8ed3ff', deep: '#2a7fc4', icon: 'koori' }, 飛: { base: '#d3c6ff', deep: '#7259c8', icon: 'hi' },
    電: { base: '#ffe26a', deep: '#a87a00', icon: 'den' }, 草: { base: '#8be3aa', deep: '#1f8a55', icon: 'kusa' },
    火: { base: '#ffa288', deep: '#c9432a', icon: 'hono' }, 水: { base: '#84bdff', deep: '#1f67c4', icon: 'mizu' },
    光: { base: '#fff1a6', deep: '#9c7a10', icon: 'hikari' }, 闇: { base: '#8f79e6', deep: '#5a3fbf', icon: 'yami' },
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
  let list = [], places = {}, average = {}, statMax = 200, dataAt = null, first = true;
  const state = {
    q: '', els: new Set(), ranks: new Set(), home: '', sort: 'no', flip: false, group: 'auto',
    view: store.get('view') || 'stand', size: store.get('size') || 'auto', metric: 'total', open: false, more: 0,
  };

  function use(csv) {
    list = Sheet.toCharacters(csv);
    for (const c of list) {
      c.a = assess(c);
      c.find = plain([c.no, c.full, c.titleKana, c.kana, c.rank, c.galaxy, c.system, c.planet, c.country, ...c.elements, ...Object.values(c.skills)].join(' '));
    }
    places = {}; average = {};
    for (const m of METRICS) {
      const r = rankBy(list, m.get);
      places[m.key] = new Map(r.map((x) => [x.item.id, x.place]));
      average[m.key] = r.length ? r.reduce((t, x) => t + x.value, 0) / r.length : 0;
    }
    statMax = Math.max(200, ...list.flatMap((c) => Object.values(c.stats).map((v) => v || 0)));
  }

  const inScope = (c) => (!state.els.size || c.elements.some((e) => state.els.has(e)))
    && (!state.ranks.size || state.ranks.has(c.rank)) && (!state.home || homeKey(c) === state.home);
  const hits = (c) => !state.q || c.find.includes(plain(state.q));
  const homeKey = (c) => [c.galaxy, c.system, c.planet, c.country].join('/');
  const filtering = () => state.q || state.els.size || state.ranks.size || state.home;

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
  const rankTag = (r) => r && h('b', { class: 'rank', 'data-r': r }, r);
  const elementIcon = (e) => {
    const { icon, base } = elementOf(e);
    return icon ? h('img', { src: `images/el/${icon}.svg`, alt: '', width: 20, height: 20 }) : h('i', { class: 'dot', style: { background: base } });
  };
  const elementChips = (c) => c.elements.map((e) => h('span', { class: 'el', style: { '--c': elementOf(e).base } }, elementIcon(e), e));

  // 軽い絵のURL。描き直すと印（mark）が変わるので、前の絵がブラウザに残っていても新しいほうが出る
  const light = (c, kind) => {
    const mark = SNAPSHOT.images[c.no];
    return mark && `images/${kind === 'thumb' ? 'thumb/' : ''}${c.no}.webp?${mark}`;
  };
  // 絵：軽い絵 → images/ のPNG → ゲームのイラスト置き場 → 「？」の順にためす
  function art(c, kind, props = {}) {
    const tries = [light(c, kind), `images/${c.no}.png`, `${CFG.artFolder}${c.no}.png`].filter(Boolean);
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
      pick('出身', state.home, [['', 'すべての国'], ...[...homes].map(([land, cs]) => ({
        name: land, items: [...cs].map(([key, country]) => [key, `${country}（${count((c) => homeKey(c) === key)}）`]),
      }))], (v) => { state.home = v; }),
      page === 'shelf' && pick('見出し', groupNow(), [['none', 'なし'], ['month', '登場した月'], ['home', '国'], ['element', '属性'], ['rank', 'ランク']], (v) => { state.group = v; }),
    );
    box.append(row, filters);

    box.update = () => {
      const n = state.els.size + state.ranks.size + (state.home ? 1 : 0);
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
      const value = { ならび: state.sort === 'rank' ? 'no' : state.sort, 出身: state.home, 見出し: groupNow() };
      box.querySelectorAll('select').forEach((s) => { s.value = value[s.getAttribute('aria-label')]; });
    };
    return box;
  }
  const clear = () => { state.q = ''; state.els.clear(); state.ranks.clear(); state.home = ''; state.more = 0; draw(); };
  const nobody = () => h('div', { class: 'nobody' }, h('p', {}, 'あてはまるキャラがいません。'), h('button', { type: 'button', class: 'btn', onclick: clear }, '条件をぜんぶはずす'));
  function counter(n) {
    return h('p', { class: 'count', role: 'status' },
      h('b', {}, fmt(n)), filtering() ? `体（全${fmt(list.length)}体）` : '体',
      filtering() ? h('button', { type: 'button', class: 'link', onclick: clear }, '条件をはずす')
        : newest() && h('span', {}, `最新 ${ymd(newest())} `, recent().map((c) => h('a', { href: '#' + c.no }, c.name))));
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
  // 表彰台は入道雲。左・まん中・右の高さをひとつの雲でつなぐ。同じ順位なら同じ高さ
  function thunderhead(box) {
    const css = getComputedStyle($('.podium', box)), px = (k) => parseFloat(css.getPropertyValue(k));
    const W = box.clientWidth, w = $('.step', box).offsetWidth;
    const ups = [...box.querySelectorAll('.step')].map((li) => ({ 1: px('--up1'), 2: px('--up2') }[li.dataset.place] || 0));
    const cap = px('--cap'), H = cap + px('--up1') + 60, x0 = (W - w * 3) / 2, wide = w > 160;
    const tops = [1, 0, 2].map((i) => (i < ups.length ? H - cap - ups[i] + 16 : H - cap * 0.45));
    const side = wide ? 74 : 9, pts = [[x0 - side, H + 20]];
    if (wide) pts.push([x0 - side * 0.72, H - cap * 0.36], [x0 - side * 0.3, H - cap * 0.68]);
    tops.forEach((y, i) => {
      const from = x0 + w * i + (i ? w * 0.03 : wide ? 0 : -4), to = x0 + w * (i + 1) - (i < 2 ? w * 0.03 : wide ? 0 : -4), k = wide ? 4 : 3;
      for (let j = 0; j <= k; j++) pts.push([from + (to - from) * j / k, y + (j === 0 || j === k ? 5 : j % 2 ? -3 : 1)]);
    });
    if (wide) pts.push([W - pts[2][0], H - cap * 0.68 + 6], [W - pts[1][0], H - cap * 0.36 + 6]);
    pts.push([W - x0 + side, H + 20]);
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
    if (target.isConnected && target.clientWidth) (target.matches('.shelf') ? arrange : thunderhead)(target);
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
          h('span', { class: 'cap' }, h('span', { class: 'place' }, h('b', {}, place), '位'), h('strong', { class: 'nm' }, c.name), h('span', { class: 'score' }, fmt(value))))))));
      out.append(box);
      fit.observe(box);
    }

    const step = 100, shown = rows.slice(0, step * (state.more + 1));
    const legend = !m.sheet && h('ul', { class: 'legend' }, PARTS.filter((p) => m.key === 'total' || p.key === m.key).map((p) => h('li', {}, h('i', { class: 'p-' + p.key }), h('b', {}, p.name), h('span', {}, p.note))));
    out.append(h('div', { class: 'panel' }, legend,
      h('ol', { class: 'rows' }, shown.map(({ item: c, place, value }) => {
        const whole = places[m.key].get(c.id);
        const moved = m.key === 'total' ? places.sum.get(c.id) - whole : 0;
        return h('li', {}, h('a', { class: 'row', href: '#' + c.no, style: tint(c) },
          h('span', { class: 'place' + (value > 0 && place <= 3 ? ' top' : '') }, h('b', {}, value > 0 ? place : '—'), value > 0 && h('span', { class: 'sr' }, '位')),
          h('span', { class: 'mini' }, art(c, 'thumb')),
          h('span', { class: 'rname' }, h('span', { class: 'ttl' }, c.title), h('strong', {}, c.name, rankTag(c.rank)),
            state.els.size || state.ranks.size || state.home ? value > 0 && h('small', {}, `全体では${whole}位`)
              : moved ? h('small', {}, `シートの合計では${places.sum.get(c.id)}位`) : ''),
          m.sheet ? h('span', { class: 'parts', 'aria-hidden': 'true' }, h('i', { class: 'p-sheet', style: { width: value / max * 100 + '%' } })) : bar(c, max, m.key === 'total' ? null : m.key),
          h('span', { class: 'score' }, fmt(value)),
          m.key === 'total' && h('span', { class: 'sr' }, '内訳は' + PARTS.map((p) => `${p.name}${c.a.parts[p.key]}`).join('、'))));
      })),
      rows.length > shown.length && h('button', { type: 'button', class: 'btn more', onclick: () => { state.more++; draw(); } }, `つづきを見る（あと${fmt(rows.length - shown.length)}体）`)));
    const waiting = list.filter((c) => inScope(c) && hits(c) && !c.a);
    if (!m.sheet && waiting.length) out.append(h('p', { class: 'note' }, `数値がそろっていないため、まだ査定していないキャラ：${waiting.map((c) => c.name).join('、')}`));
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
    const side = (x, rel, mark) => x ? h('a', { href: '#' + x.no, rel, class: rel, 'aria-label': `${rel === 'prev' ? '前' : '次'}のキャラ ${x.name}` }, h('span', { 'aria-hidden': 'true' }, mark), h('span', {}, h('small', {}, 'No.' + x.no), x.name)) : h('span', { class: rel });
    const a = c.a, w = worth(c), place = (key) => places[key].get(c.id);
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
      h('dl', { class: 'facts' },
        home.length > 0 && [h('dt', {}, '出身'), h('dd', {}, home.join(' › '))],
        c.date && [h('dt', {}, '登場日'), h('dd', {}, ymd(c.date))],
        c.costText && [h('dt', {}, 'コスト'), h('dd', {}, c.costText)]));

    const seal = a && h('section', { class: 'verdict' },
      h('div', { class: 'big' }, h('h2', {}, '査定値'), h('strong', {}, fmt(a.total)), h('p', {}, h('b', {}, `${place('total')}位`), ` / ${places.total.size}体`)),
      h('ul', { class: 'meters' }, PARTS.map((p) => {
        const best = Math.max(...list.map((x) => x.a?.parts[p.key] || 0), 1);
        return h('li', {}, h('span', {}, p.name), h('span', { class: 'track' }, h('i', { class: 'p-' + p.key, style: { width: a.parts[p.key] / best * 100 + '%' } })),
          h('b', {}, fmt(a.parts[p.key])), h('small', {}, a.parts[p.key] ? `${place(p.key)}位` : '—'));
      })));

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
          ls.length ? h('ul', {}, ls.map((l) => h('li', {}, h('span', {}, l.label), h('small', {}, l.how), h('b', {}, fmt(l.value))))) : h('p', {}, 'この効果を持つスキルはありません'));
      }),
      h('p', { class: 'grand' }, '査定値', h('b', {}, fmt(a.total))),
      h('p', { class: 'note' }, `かわした1秒・止めた1秒は${RULE.foe}ダメージと数えます。`, a.haste > 1.005 && `知能${c.stats.int}なので、スキルは${Math.round(a.haste * 100) / 100}倍の速さで使えます。`, 'くわしい決まりは', h('a', { href: '#satei' }, '査定のしくみ'), 'へ。'));

    return h('article', { class: 'chara', style: tint(c) },
      h('div', { class: 'left' }, h('a', { class: 'back', href: from.hash || '#' }, `← ${from.hash.startsWith('#ranking') ? 'ランキング' : '図鑑'}へもどる`), stage,
        h('nav', { class: 'pager', 'aria-label': '前後のキャラ' }, side(line[at - 1], 'prev', '←'), side(line[at + 1], 'next', '→'))),
      h('div', { class: 'panel sheet' }, intro, seal || h('p', { class: 'note' }, 'ステータスの数値がそろうと、査定が表示されます。'), stats, skills, sheet));
  }

  // ---- 査定のしくみ ----
  function about() {
    const cd = RULE.cooldown, total = RULE.foe * RULE.time;
    const rows = (items) => h('dl', { class: 'rules' }, items.map(([k, v]) => [h('dt', {}, k), h('dd', {}, v)]));
    return h('article', { class: 'panel doc' },
      h('h1', {}, '査定のしくみ'),
      h('p', { class: 'big-lead' }, `毎秒${RULE.foe}ダメージを与えてくる「標準の敵」と、1対1で${RULE.time}秒戦ったらどうなるか。`),
      h('p', {}, '与えるダメージ、耐えられるダメージ、かわせるダメージ、止められるダメージを計算し、ぜんぶ同じ「ダメージの量」として足したものが査定値です。シートに書かれたステータスと、スキルの文章にある数字だけで決まるので、新しいキャラも同じ決まりで自動的に査定されます。'),
      h('h2', {}, '5つの項目'),
      h('dl', { class: 'rules parts-list' }, PARTS.map((p) => [h('dt', {}, h('i', { class: 'p-' + p.key }), p.name), h('dd', {}, {
        attack: '通常攻撃とスキルで、敵に与えるダメージ。攻撃力・素早さ・スキルの威力で決まります。',
        guard: '倒れるまでに耐えられるダメージ。体力と防御力に、回復・復活・無敵のぶんを足します。',
        move: '動きでかわせるダメージ。素早さ、ジャンプや突進の距離、移動速度アップ、射程の長さで決まります。',
        control: '敵を止めて防げるダメージ。スタンや暗闇の秒数で決まります。',
        team: '仲間の力を引き出すぶん。コミュ力で決まります。',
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
        ['パッシブの回数', `「攻撃ヒット時」は通常攻撃の回数、「攻撃を受けた時」は${RULE.hitInterval}秒に1回、「スキル発動時」はアクティブの回数だけ出る。効果時間のあいだにまた出たら、時間だけが延びて倍率は重ならない`],
        ['チャージ・硬直', 'そのあいだは通常攻撃ができない'],
        ['回復', `「攻撃が当たるたび」などの条件も数える。${RULE.time}秒で受ける${total}ダメージより多くは数えない`],
        ['スタン・暗闇', `敵が攻撃できない秒数 × ${RULE.foe}ダメージ`],
        ['移動', `${RULE.safeMeters}m動くごとに、1秒ぶんの攻撃をかわせる`],
        ['射程', `敵の射程${RULE.foeRange}mより長いぶん、近づかれるまで先に攻撃できる（敵は毎秒${RULE.foeSpeed}m近づく）`],
        ['効果の長さ', `秒数が書かれていないフィールドやバフは${RULE.lasting}秒とする`],
      ]),
      h('h2', {}, '入れていないもの'),
      h('ul', {}, h('li', {}, 'コストとランク'), h('li', {}, '属性の相性（相手しだいで変わるため）'), h('li', {}, '属性ごとの効果（ゲームで「飛」につく移動速度+8%など。シートに数字が書かれていないため）'), h('li', {}, '一度に何体も当てられる強さ（1対1で計算するため）'), h('li', {}, 'レベルと覚醒')),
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
    const [name, sub] = hash.split('-');
    page = c ? 'chara' : name === 'ranking' ? 'ranking' : name === 'satei' ? 'about' : 'shelf';
    if (page === 'ranking') state.metric = metricOf(sub) ? sub : 'total';
    tools = body = null;
    document.body.dataset.page = page;
    document.querySelectorAll('.bar nav a').forEach((a) => (a.dataset.page === page ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
    if (page === 'chara') {
      main.replaceChildren(detail(c));
      document.title = `${c.full} | 天鳥界キャラクター図鑑`;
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
    if (page === 'shelf' || page === 'ranking') Object.assign(from, { hash: location.hash, y: Math.round(scrollY) });
  };
  let timer = 0;
  addEventListener('scroll', () => { clearTimeout(timer); timer = setTimeout(keep, 200); }, { passive: true });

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
  document.addEventListener('click', (e) => {
    const link = e.target.closest('a[href^="#"]');
    if (!link || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    clearTimeout(timer); keep();
    const href = link.getAttribute('href'), back = link.matches('.back');
    if (href === '#main' || href === (location.hash || '#')) return;
    e.preventDefault();
    turn(() => { history.pushState(back ? { y: from.y } : null, '', href); route(); }, /^#\d+$/.test(href) && page !== 'chara' ? $('.art', link) : null);
  });
  addEventListener('keydown', (e) => {
    if (page !== 'chara' || e.metaKey || e.ctrlKey || e.altKey || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
    const go = { ArrowLeft: '.pager .prev', ArrowRight: '.pager .next' }[e.key];
    if (go) $(go + '[href]')?.click();
  });

  // グラフにふれたときの数字
  const tip = $('#tip');
  document.addEventListener('pointermove', (e) => {
    const t = e.pointerType !== 'touch' && e.target.closest?.('[data-tip]');
    tip.classList.toggle('on', !!t);
    if (!t) return;
    const [value, name] = t.dataset.tip.split('\n');
    tip.replaceChildren(h('b', {}, value), name);
    tip.style.transform = `translate(${Math.min(innerWidth - tip.offsetWidth - 8, Math.max(8, e.clientX - tip.offsetWidth / 2))}px, ${Math.max(8, e.clientY - tip.offsetHeight - 14)}px)`;
  });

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
    const same = JSON.stringify(Sheet.toCharacters(csv)) === JSON.stringify(list.map(({ a, find, ...c }) => c));
    dataAt = new Date().toISOString();
    store.set('sheet', { at: dataAt, csv });
    note.textContent = `スプレッドシートと同期ずみ（${clock(dataAt)}）`;
    if (same) return;
    const before = new Set(list.map((c) => c.id));
    use(csv);
    const added = list.filter((c) => !before.has(c.id));
    const y = scrollY;
    if (body && document.activeElement?.type === 'search') draw(); else route(); // 文字を打っているあいだは、入力らんを作り直さない
    scrollTo(0, y);
    if (!fresh) return; // 増えたお知らせは、前にも来た人にだけ出す
    toast(added.length ? `${added.map((c) => c.name).slice(0, 3).join('、')}${added.length > 3 ? `ほか${added.length - 3}体` : ''}が増えました` : 'シートの変更を反映しました');
  }

  // ---- はじめる ----
  document.querySelectorAll('[data-game]').forEach((a) => { a.href = CFG.game; });
  const saved = store.get('sheet');
  const fresh = saved?.csv && saved.at > SNAPSHOT.at;
  try { use(fresh ? saved.csv : SNAPSHOT.csv); dataAt = fresh ? saved.at : SNAPSHOT.at; } catch { use(SNAPSHOT.csv); dataAt = SNAPSHOT.at; }
  route();
  sync();
})();
