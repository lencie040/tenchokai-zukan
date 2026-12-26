/* 天鳥界キャラクター図鑑 — 浮島防衛（画面）
 * 島をえらぶ → 編成 → 戦い。戦いの決まりは island.js にある。
 */
const IslandView = (() => {
  'use strict';
  const { PLAY, FOES, STAGES, ENDLESS, create, prepare, pilot, suggest, teamCost } = Island;
  const LAND = [...STAGES, ENDLESS];
  const ROLE = { front: '前', mid: '中', back: '後' };
  const LINE = '#3d3566', INK = '#352d5e', FONT = '"M PLUS Rounded 1c", "Hiragino Maru Gothic ProN", "Hiragino Sans", sans-serif';
  // 島の色。天鳥界オンラインの島に合わせている。grove = 生えているもの
  const THEMES = {
    hanyo: { sky: ['#7fbaff', '#ffe6f3'], ground: ['#a6de98', '#d9f2b2'], cliff: ['#b8a8dc', '#8a7bbf'], sea: '#ffffff', trees: ['#ffffff', '#ffd9ec', '#d8ecff'], grove: 'puff' },
    forest: { sky: ['#6f7fe0', '#ffd6ea'], ground: ['#8fd1a0', '#bfe6b0'], cliff: ['#8f86c4', '#5f5799'], sea: '#eef0ff', trees: ['#4fb7a0', '#3f9fa8', '#6fcfa8'], grove: 'cone' },
    glacier: { sky: ['#7cc4ff', '#eaf6ff'], ground: ['#bcdcf5', '#e6f3fd'], cliff: ['#9fc6ea', '#6f97c4'], sea: '#f4faff', trees: ['#bfe9ff', '#e6f6ff', '#9fd8ff'], grove: 'crystal' },
    lantern: { sky: ['#13294e', '#89c5ba'], ground: ['#2c697d', '#75afa3'], cliff: ['#3f5f86', '#22365f'], sea: '#7fb0b4', trees: ['#59c8bb', '#6198ce', '#5cafa1'], grove: 'lamp', night: true },
    kurone: { sky: ['#8fa4ff', '#fff6c8'], ground: ['#b8eed6', '#e6fbe9'], cliff: ['#8aa3b8', '#5c7489'], sea: '#f4f6ff', trees: ['#5fe3a8', '#8ff0c4', '#3fcf96'], grove: 'crystal' },
    wilds: { sky: ['#5f6aa8', '#d9d2f0'], ground: ['#9cc4ad', '#c9e3c6'], cliff: ['#6f7f99', '#46526b'], sea: '#d4d8ee', trees: ['#3fbf8a', '#5fd3a3', '#2f9f78'], grove: 'crystal' },
    ballroom: { sky: ['#1d123b', '#a0568f'], ground: ['#402955', '#8a4a80'], cliff: ['#5a3d74', '#2c1c44'], sea: '#7d5590', trees: ['#a573b0', '#c88a9f', '#7f5cae'], grove: 'spire', night: true },
    aurora: { sky: ['#101a4a', '#6fe3c0'], ground: ['#5f86bd', '#bfe3ea'], cliff: ['#7f9bd0', '#2f3a72'], sea: '#8fc3d8', trees: ['#b4ffe6', '#c3b4ff', '#e0f8ff'], grove: 'cone', night: true },
    reef: { sky: ['#12285f', '#6fd0dc'], ground: ['#2f7f93', '#8fd0b8'], cliff: ['#5f8fae', '#22365f'], sea: '#6fc0d0', trees: ['#ff8fae', '#ffb97e', '#b495ff'], grove: 'coral', night: true },
    crater: { sky: ['#1c0a18', '#c4502e'], ground: ['#4a2c3c', '#91605a'], cliff: ['#5a3038', '#1f0f1e'], sea: '#a84a36', trees: ['#ff8f42', '#ffc04d', '#f0623c'], grove: 'spire', night: true },
    moon: { sky: ['#1b1f55', '#c79ad0'], ground: ['#586baf', '#ce89bd'], cliff: ['#6a6bb0', '#39366f'], sea: '#c6b2e6', trees: ['#fff1a6', '#c9b6ff', '#9fe7ff'], grove: 'cone', night: true },
  };
  const FOES_IN = (st) => (st.endless ? [] : [...new Set(st.waves.flat().map(([k]) => k))]);
  const dice = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

  let ui = null;      // app.js からもらう道具
  let playing = null; // いまの戦い
  const save = { data: null, load() { this.data = { goals: {}, wave: 0, team: [], fast: 1, auto: false, ...ui.store.get('island') }; return this.data; }, keep() { ui.store.set('island', this.data); } };
  const starsOf = (key) => (save.data.goals[key] || []).filter(Boolean).length;
  const opened = (i) => i === 0 || !!save.data.goals[LAND[i].endless ? STAGES[2].key : STAGES[i - 1].key]?.[0];

  // ---- 島の絵 ----
  function cloud(g, x, y, r, color, alpha = 1) {
    g.save(); g.globalAlpha *= alpha; g.fillStyle = color; g.beginPath();
    for (const [dx, dy, k] of [[-1.3, 0.1, 0.62], [-0.45, -0.28, 0.9], [0.55, -0.12, 0.78], [1.35, 0.14, 0.5]]) { g.moveTo(x + dx * r + k * r, y + dy * r); g.arc(x + dx * r, y + dy * r, k * r, 0, 7); }
    g.fill(); g.restore();
  }
  function plant(g, th, x, y, k, color) { // k = 高さ（px）
    g.save(); g.translate(x, y); g.lineJoin = 'round';
    const trunk = th.night ? '#3b3160' : '#9a86b8', w = k * 0.09;
    if (th.grove === 'puff' || th.grove === 'lamp') {
      g.fillStyle = trunk; g.fillRect(-w / 2, -k * 0.55, w, k * 0.55);
      g.fillStyle = color; g.beginPath(); for (const [dx, dy, r] of [[-0.2, -0.6, 0.22], [0.2, -0.6, 0.22], [0, -0.78, 0.26]]) { g.moveTo(dx * k + r * k, dy * k); g.arc(dx * k, dy * k, r * k, 0, 7); } g.fill();
      if (th.grove === 'lamp') for (const dx of [-0.24, 0.06, 0.28]) { g.fillStyle = '#ffe79a'; g.shadowColor = '#ffd36e'; g.shadowBlur = k * 0.14; g.beginPath(); g.arc(dx * k, -k * 0.42, k * 0.055, 0, 7); g.fill(); }
    } else if (th.grove === 'cone') {
      g.fillStyle = trunk; g.fillRect(-w / 2, -k * 0.2, w, k * 0.2); g.fillStyle = color;
      for (const [b, s] of [[0.12, 0.34], [0.36, 0.27], [0.6, 0.19]]) { g.beginPath(); g.moveTo(-s * k, -b * k); g.quadraticCurveTo(0, -(b - 0.05) * k, s * k, -b * k); g.lineTo(0, -(b + 0.4) * k); g.closePath(); g.fill(); }
    } else if (th.grove === 'crystal') {
      for (const [dx, h, t] of [[-0.17, 0.55, -0.22], [0.17, 0.46, 0.26], [0, 0.85, 0.04]]) {
        g.save(); g.translate(dx * k, 0); g.rotate(t); const q = h * k * 0.16;
        g.fillStyle = color; g.beginPath(); g.moveTo(-q, 0); g.lineTo(-q, -h * k * 0.72); g.lineTo(0, -h * k); g.lineTo(q, -h * k * 0.72); g.lineTo(q, 0); g.fill();
        g.fillStyle = '#ffffff66'; g.beginPath(); g.moveTo(-q, 0); g.lineTo(-q, -h * k * 0.72); g.lineTo(0, -h * k); g.lineTo(-q * 0.2, 0); g.fill(); g.restore();
      }
    } else if (th.grove === 'coral') {
      g.strokeStyle = color; g.lineCap = 'round';
      const twig = (px, py, a, l, lw) => { const qx = px + Math.cos(a) * l, qy = py + Math.sin(a) * l; g.lineWidth = lw; g.beginPath(); g.moveTo(px, py); g.lineTo(qx, qy); g.stroke(); if (l > k * 0.13) { twig(qx, qy, a - 0.5, l * 0.68, lw * 0.8); twig(qx, qy, a + 0.45, l * 0.62, lw * 0.8); } };
      twig(0, 0, -1.57, k * 0.34, k * 0.09);
    } else {
      g.fillStyle = color; g.globalAlpha *= 0.85;
      for (const [dx, h] of [[-0.18, 0.55], [0.17, 0.66], [0, 1]]) { g.beginPath(); g.moveTo((dx - 0.09) * k, 0); g.quadraticCurveTo(dx * k - 0.03 * k, -h * k * 0.5, dx * k, -h * k); g.quadraticCurveTo(dx * k + 0.03 * k, -h * k * 0.5, (dx + 0.09) * k, 0); g.fill(); }
    }
    g.restore();
  }
  // 浮いている島を1つ。x0〜x1 が地面、depth が下の岩の深さ
  function isle(g, th, x0, x1, y, depth, seed, rim = 10) {
    const w = x1 - x0, roll = dice(seed), rock = g.createLinearGradient(0, y, 0, y + depth);
    rock.addColorStop(0, th.cliff[0]); rock.addColorStop(1, th.cliff[1]);
    g.fillStyle = rock; g.beginPath(); g.moveTo(x0, y);
    const n = Math.max(6, Math.round(w / (depth * 0.45)));
    for (let i = 0; i <= n; i++) { const t = i / n, deep = Math.sin(t * Math.PI) ** 0.55 * depth; g.lineTo(x0 + w * t, y + rim + deep * (i % 2 ? 1 : 0.66) * (0.8 + roll() * 0.2)); }
    g.lineTo(x1, y); g.closePath(); g.fill();
    const grass = g.createLinearGradient(0, y - rim, 0, y + rim * 2.2);
    grass.addColorStop(0, th.ground[1]); grass.addColorStop(1, th.ground[0]);
    g.fillStyle = grass; g.beginPath(); g.moveTo(x0 - rim * 0.6, y);
    g.quadraticCurveTo(x0, y - rim, x0 + rim * 2, y - rim); g.lineTo(x1 - rim * 2, y - rim); g.quadraticCurveTo(x1, y - rim, x1 + rim * 0.6, y);
    const m = Math.max(4, Math.round(w / (rim * 3))), s = (w + rim * 1.2) / m;
    for (let i = 0; i < m; i++) g.quadraticCurveTo(x1 + rim * 0.6 - s * (i + 0.5), y + rim * (2 + (i % 3) * 0.7), x1 + rim * 0.6 - s * (i + 1), y + rim * 0.4);
    g.closePath(); g.fill();
  }
  function tower(g, x, y, k, lit = 1, t = 0) { // 灯台。k = 高さ
    g.save(); g.translate(x, y); g.lineJoin = 'round'; g.lineWidth = Math.max(1.5, k * 0.014); g.strokeStyle = LINE;
    const glow = g.createRadialGradient(0, -k * 0.84, 0, 0, -k * 0.84, k * 0.75);
    glow.addColorStop(0, `rgba(255,240,170,${0.75 * lit})`); glow.addColorStop(1, 'rgba(255,225,130,0)');
    g.fillStyle = glow; g.beginPath(); g.arc(0, -k * 0.84, k * 0.75, 0, 7); g.fill();
    const wall = g.createLinearGradient(-k * 0.16, 0, k * 0.16, 0); wall.addColorStop(0, '#ffffff'); wall.addColorStop(1, '#d9cff5');
    g.fillStyle = wall; g.beginPath(); g.moveTo(-k * 0.17, 0); g.lineTo(-k * 0.11, -k * 0.7); g.lineTo(k * 0.11, -k * 0.7); g.lineTo(k * 0.17, 0); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#8161bd'; for (const [a, b] of [[0.14, 0.27], [0.42, 0.55]]) { const q = (h) => k * (0.17 - 0.06 * h / 0.7); g.beginPath(); g.moveTo(-q(a), -k * a); g.lineTo(-q(b), -k * b); g.lineTo(q(b), -k * b); g.lineTo(q(a), -k * a); g.fill(); }
    g.fillStyle = '#3f3b7e'; g.beginPath(); g.roundRect(-k * 0.05, -k * 0.12, k * 0.1, k * 0.12, [k * 0.05, k * 0.05, 0, 0]); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.roundRect(-k * 0.16, -k * 0.735, k * 0.32, k * 0.05, k * 0.02); g.fill(); g.stroke();
    g.fillStyle = lit > 0 ? `rgb(255,${Math.round(214 + 26 * lit)},${Math.round(120 + 40 * lit)})` : '#8a86a8'; g.beginPath(); g.roundRect(-k * 0.095, -k * 0.9, k * 0.19, k * 0.17, k * 0.02); g.fill(); g.stroke();
    if (lit > 0) { g.fillStyle = '#fff'; g.beginPath(); g.arc(0, -k * 0.815, k * (0.045 + Math.sin(t * 3) * 0.006), 0, 7); g.fill(); }
    g.fillStyle = '#cf3679'; g.beginPath(); g.moveTo(-k * 0.13, -k * 0.9); g.quadraticCurveTo(0, -k * 1.09, k * 0.13, -k * 0.9); g.closePath(); g.fill(); g.stroke();
    g.restore();
  }
  function sky(g, th, w, h) {
    const s = g.createLinearGradient(0, 0, 0, h);
    s.addColorStop(0, th.sky[0]); s.addColorStop(0.85, th.sky[1]);
    g.fillStyle = s; g.fillRect(0, 0, w, h);
    if (!th.night) return;
    const roll = dice(77);
    g.fillStyle = '#fff'; for (let i = 0; i < w / 14; i++) { g.globalAlpha = 0.25 + roll() * 0.6; g.beginPath(); g.arc(roll() * w, roll() * h * 0.55, 0.6 + roll() * 1.1, 0, 7); g.fill(); }
    g.globalAlpha = 1;
  }
  // えらぶ画面の、小さな島
  function postcard(st) {
    const th = THEMES[st.theme], canvas = ui.h('canvas', { width: 480, height: 280, 'aria-hidden': 'true' }), g = canvas.getContext('2d'), roll = dice(st.lv * 31 + 5);
    sky(g, th, 480, 280);
    cloud(g, 90, 70, 26, '#fff', th.night ? 0.18 : 0.8); cloud(g, 400, 100, 20, '#fff', th.night ? 0.15 : 0.7);
    for (let i = 0; i < 5; i++) plant(g, th, 175 + i * 52 + roll() * 16, 170, 46 + roll() * 34, th.trees[i % 3]);
    isle(g, th, 70, 410, 178, 74, st.lv * 91 + 3, 11);
    tower(g, 122, 172, 92, 1);
    const boss = st.endless ? 'oogumo' : st.waves.at(-1).at(-1)[0], key = boss.replace('*', '');
    if (st.endless) for (const [i, k] of ['kumopoko', 'yoibane', 'kyokuko', 'homurage'].entries()) g.drawImage(FoeArt.sprite(k, FOES[k], false), 185 + i * 52, 112 - (i % 2) * 12, 62, 62);
    else g.drawImage(FoeArt.sprite(key, FOES[key], boss.endsWith('*')), 268, 58, 118, 118);
    cloud(g, 60, 272, 44, th.sea, 0.9); cloud(g, 230, 284, 52, th.sea, 0.95); cloud(g, 420, 274, 46, th.sea, 0.9);
    return canvas;
  }
  const foeIcon = (key) => {
    const k = key.replace('*', ''), d = FOES[k], big = key.endsWith('*') || d.boss, img = FoeArt.sprite(k, d, key.endsWith('*'));
    const c = ui.h('canvas', { width: 112, height: 112, 'aria-hidden': 'true' });
    c.getContext('2d').drawImage(img, 0, 0, 112, 112);
    return ui.h('li', { class: big ? 'big' : '' }, c, ui.h('span', {}, d.name + (key.endsWith('*') ? 'のぬし' : '')), ui.h('small', {}, d.el.map((e) => ui.elementIcon(e)), ui.h('span', { class: 'sr' }, d.el.join('・'))));
  };
  const star = (on) => ui.h('i', { class: on ? 'on' : '' });
  const starRow = (n) => ui.h('span', { class: 'stars', role: 'img', 'aria-label': `星${n}つ` }, [0, 1, 2].map((i) => star(i < n)));

  // ---- 島をえらぶ ----
  function chooser() {
    const { h } = ui, total = STAGES.reduce((t, s) => t + starsOf(s.key), 0);
    return h('section', { class: 'island' },
      h('header', { class: 'head' }, h('h1', {}, '浮島防衛', h('b', { class: 'sum' }, `★ ${total} / ${STAGES.length * 3}`)), h('p', {}, '5体までのチームで、右から来る敵から灯台を守ります。')),
      h('ul', { class: 'lands' }, LAND.map((st, i) => {
        const open = opened(i), n = starsOf(st.key);
        const inside = [h('div', { class: 'view' }, postcard(st)), h('div', { class: 'about' },
          h('small', {}, st.endless ? '波がずっと続く' : `${i + 1}つめの島・${st.land}`), h('strong', {}, st.name),
          !open ? h('span', { class: 'shut' }, st.endless ? `「${STAGES[2].name}」を守ると行けます` : '前の島を守ると行けます')
            : st.endless ? h('span', { class: 'record' }, save.data.wave ? `さいこう ${save.data.wave}波` : 'まだ記録なし') : starRow(n))];
        return h('li', { class: open ? '' : 'closed' }, open ? h('a', { href: `#island-${st.key}` }, inside) : h('div', {}, inside));
      })),
      howto());
  }
  function howto() {
    const { h } = ui, row = (a, b) => [h('dt', {}, a), h('dd', {}, b)];
    return h('section', { class: 'panel how' }, h('h2', {}, 'あそびかた'), h('dl', { class: 'rules' },
      row('呼ぶ', '時間でたまるSPを使って、キャラを島に呼びます。コストが高いキャラほど、SPをたくさん使います。'),
      row('灯力アップ', 'SPのたまる速さと、ためられる量が増えます。はじめのうちに2〜3回上げておくと楽です。'),
      row('必殺', 'スペシャルスキルです。たまったら好きなときに出せます。アクティブとパッシブは自分で使います。'),
      row('はげます', 'SPを使って元気づけます。攻撃と最大HPが上がり、HPも回復します。たおれると元にもどります。'),
      row('下がる', '灯台の近くまで戻ります。休んでいるあいだはHPが回復します。ボスの大技は、赤い場所から下がればよけられます。'),
      row('立ち位置', '「前」は敵を止める役、「後」は遠くから攻撃する役です。HPと防御力、スキルの射程で決まります。'),
      row('仲間救援', '連れてきていないキャラが、ときどき助けに来ます。必殺技を1回出して帰ります。'),
      row('そのほか', 'ステータス、スキル、属性の相性は図鑑のとおりに効きます。コミュ力が高いと、近くの味方の攻撃が上がります。')));
  }

  // ---- 編成 ----
  function former(st) {
    const { h } = ui, list = ui.list();
    let team = save.data.team.map((id) => list.find((c) => c.id === id && prepare(c))).filter(Boolean);
    while (teamCost(team) > st.cap) team.pop();
    const slots = h('ul', { class: 'slots' }), meter = h('div', { class: 'meter' }), roster = h('ul', { class: 'mates' });
    const go = h('button', { class: 'btn go', type: 'button', onclick: () => fight(st, team) }, 'この島を守る');
    const face = (c) => h('span', { class: 'mini', style: ui.tint(c) }, ui.art(c, 'thumb'));
    const buttons = new Map();
    const flip = (c) => {
      if (team.includes(c)) team = team.filter((x) => x !== c);
      else if (team.length >= PLAY.team) { ui.toast(`連れていけるのは${PLAY.team}体までです`); return; }
      else if (teamCost([...team, c]) > st.cap) { ui.toast('コストの上限をこえてしまいます'); return; }
      else team = [...team, c];
      show();
    };
    const show = () => {
      save.data.team = team.map((c) => c.id); save.keep();
      const cost = teamCost(team);
      slots.replaceChildren(...Array.from({ length: PLAY.team }, (_, i) => {
        const c = team[i];
        return h('li', {}, c ? h('button', { type: 'button', style: ui.tint(c), 'aria-label': `${c.call}を外す`, onclick: () => flip(c) }, ui.art(c, 'thumb', { loading: false }), h('b', { class: 'role', 'data-role': prepare(c).role }, ROLE[prepare(c).role]), h('span', {}, c.name)) : h('span', { class: 'none' }, '空き'));
      }));
      meter.replaceChildren(h('span', {}, 'コスト'), h('i', {}, h('i', { style: { width: `${Math.min(100, cost / st.cap * 100)}%` } })), h('b', {}, cost.toFixed(1)), h('span', {}, `/ ${st.cap}`));
      for (const [c, b] of buttons) { const on = team.includes(c); b.setAttribute('aria-pressed', on); b.classList.toggle('over', !on && (team.length >= PLAY.team || teamCost([...team, c]) > st.cap)); }
      go.disabled = !team.length;
    };
    for (const c of list) {
      const p = prepare(c), b = h('button', { type: 'button', disabled: !p, onclick: () => flip(c) }, face(c),
        h('span', { class: 'who2' }, h('strong', {}, c.name, c.twin && h('small', {}, c.title)), h('span', { class: 'line' }, p && h('b', { class: 'role', 'data-role': p.role }, ROLE[p.role]), c.elements.map((e) => ui.elementIcon(e)), h('small', {}, p ? [h('span', {}, 'コスト'), c.cost] : '数値がまだありません'))));
      if (p) buttons.set(c, b);
      roster.append(h('li', {}, b));
    }
    const auto = h('button', { class: 'btn line', type: 'button', onclick: () => {
      auto.disabled = true; auto.textContent = '考えています…';
      setTimeout(() => { team = suggest(list, st); auto.disabled = false; auto.textContent = 'おまかせ編成'; show(); }, 30);
    } }, 'おまかせ編成');
    show();
    const got = save.data.goals[st.key] || [];
    return h('section', { class: 'island' }, h('header', { class: 'head' }, h('a', { class: 'btn line small', href: '#island' }, '← 島をえらぶ'), h('h1', {}, st.name)),
      h('div', { class: 'plan' },
        h('section', { class: 'panel mission' }, h('div', { class: 'view' }, postcard(st)),
          st.endless ? h('div', {}, h('h2', {}, 'どこまで守れるか'), h('p', {}, '波がずっと続き、だんだん強くなります。5波ごとに「ぬし」、10波ごとにボスが来ます。'), h('p', { class: 'record' }, save.data.wave ? `さいこう ${save.data.wave}波` : 'まだ記録なし'))
            : h('div', {}, h('h2', {}, '星の条件'), h('ul', { class: 'goals' }, goalNames().map((t, i) => h('li', { class: got[i] ? 'on' : '' }, star(got[i]), t))), h('h2', {}, '出てくる敵'), h('ul', { class: 'foes' }, FOES_IN(st).map(foeIcon)))),
        h('section', { class: 'panel crew' }, h('div', { class: 'top' }, h('h2', {}, '連れていくキャラ'), auto), slots, h('div', { class: 'launch' }, meter, go), roster)));
  }
  const goalNames = () => ['灯台を守りきる', `灯台の体力を${PLAY.goal.light * 100}%以上のこす`, `たおれた味方を${PLAY.goal.falls}体までにする`];

  // ---- 戦い ----
  function fight(st, team) {
    leave();
    const { h } = ui, list = ui.list(), calm = ui.calm(), th = THEMES[st.theme];
    const g = create({ team, stage: st, roster: list, seed: (Date.now() % 2147483000) + 1 });
    const art = new Map(); // キャラの絵。読めないときは「？」の丸で出す
    const picture = (c) => { if (!art.has(c)) { const img = ui.art(c, 'thumb', { loading: 'eager' }); art.set(c, img); } return art.get(c); };
    list.forEach(picture);

    // 画面の部品
    const canvas = h('canvas', { role: 'img', 'aria-label': `${st.name}の戦い` }), ctx = canvas.getContext('2d');
    const wave = h('b', {}, ''), lamp = h('i'), lampText = h('span', {}, ''), map = h('div', { class: 'radar', 'aria-hidden': 'true' });
    const news = h('div', { class: 'news', role: 'status' });
    const spBar = h('i'), spText = h('b', {}, ''), up = h('button', { class: 'lampup', type: 'button', onclick: () => g.brighten() }, h('span', {}, '灯力アップ'), h('small', {}, ''));
    const fast = h('button', { type: 'button', onclick: () => { save.data.fast = save.data.fast % 3 + 1; save.keep(); label(); } });
    const auto = h('button', { type: 'button', onclick: () => { save.data.auto = !save.data.auto; save.keep(); label(); } }, 'おまかせ');
    const stop = h('button', { type: 'button', onclick: () => pause(true) }, '一時停止');
    const label = () => { fast.textContent = `${save.data.fast}倍速`; fast.setAttribute('aria-label', `速さ ${save.data.fast}倍`); auto.setAttribute('aria-pressed', !!save.data.auto); };
    label();
    const cards = g.cards.map((card, i) => {
      const { c, p } = card, hp = h('i'), text = h('span', { class: 'do' }, ''), cost = h('small', {}, ''), cheers = h('span', { class: 'cheers', 'aria-hidden': 'true' });
      const main = h('button', { class: 'face', type: 'button', style: ui.tint(c), onclick: () => { if (card.unit) g.special(i); else g.call(i); } }, ui.art(c, 'thumb', { loading: 'eager' }), h('span', { class: 'veil' }), h('kbd', {}, i + 1), cheers, text);
      const cheer = h('button', { class: 'cheer', type: 'button', onclick: () => g.cheer(i) }, 'はげます', cost);
      const back = h('button', { class: 'turn', type: 'button', onclick: () => g.turn(i) }, '下がる');
      return { card, p, main, text, cost, cheer, back, hp, cheers, el: h('li', {}, h('span', { class: 'nm' }, c.name), main, h('span', { class: 'hp' }, hp), h('div', {}, cheer, back)) };
    });
    const sheet = h('div', { class: 'cover', hidden: true });
    const stageBox = h('div', { class: 'scene' }, canvas,
      h('div', { class: 'hud' }, h('div', { class: 'status' }, h('div', { class: 'light' }, h('span', {}, '灯台'), h('span', { class: 'gauge' }, lamp), lampText), h('div', { class: 'wv' }, h('span', {}, '波'), wave)), h('div', { class: 'keys2' }, auto, fast, stop)),
      map, news);
    const root = h('section', { class: 'fight', role: 'dialog', 'aria-modal': 'true', 'aria-label': `浮島防衛 ${st.name}`, tabindex: '-1' }, stageBox,
      h('div', { class: 'deck' }, h('div', { class: 'spline' }, h('span', { class: 'sp' }, 'SP', spText), h('span', { class: 'gauge' }, spBar), up), h('ul', { class: 'cards' }, cards.map((x) => x.el))), sheet);

    // ---- 画面の大きさと、動かない絵 ----
    let W = 0, H = 0, M = 20, ground = 0, cam = 0, drag = 0, land = null, back = null, dpr = 1;
    const X = (x) => (x - cam) * M;
    function fitScene() {
      dpr = Math.min(2, devicePixelRatio || 1);
      W = canvas.clientWidth; H = canvas.clientHeight;
      if (!W || !H) return;
      canvas.width = W * dpr; canvas.height = H * dpr;
      ground = H * 0.79;
      M = Math.max(W / 50, Math.min(H / 13, W / 18.5)); // 1mが何pxか。せまい画面では、島の一部だけを写す
      back = document.createElement('canvas'); back.width = W * dpr; back.height = H * dpr;
      const b = back.getContext('2d'); b.scale(dpr, dpr); sky(b, th, W, H);
      const lw = 52 * M, q = Math.min(dpr, 3800 / lw);
      land = document.createElement('canvas'); land.width = lw * q; land.height = H * q;
      const l = land.getContext('2d'), roll = dice(st.lv * 53 + 7); l.scale(q, q); l.translate(3 * M, 0);
      for (let i = 0; i < 17; i++) plant(l, th, (4.5 + i * 2.45 + roll() * 1.4) * M, ground - M * 0.35, M * (2 + roll() * 2.3), th.trees[i % 3]);
      isle(l, th, -1 * M, 47.5 * M, ground, H * 0.2, st.lv * 91 + 3, M * 0.55);
      l.globalAlpha = 0.35; l.fillStyle = th.ground[0];
      for (let i = 0; i < 40; i++) { l.beginPath(); l.ellipse((roll() * 46) * M, ground - M * 0.3 + roll() * M * 0.5, M * (0.2 + roll() * 0.5), M * 0.06, 0, 0, 7); l.fill(); }
    }

    // ---- できごと → 演出 ----
    const fx = [], look = new Map(); // look = 体ごとの、なめらかに動かす値
    let shake = 0, cut = null;
    const color = (el) => ui.elementOf(el || '光').base;
    const headline = (text, kind) => { const el = h('p', { class: kind || '' }, text); news.replaceChildren(el); setTimeout(() => el.remove(), 2400); };
    const add = (kind, life, data) => { if (fx.length < 260) fx.push({ kind, t: 0, life, ...data }); };
    const lift = (id) => { const f = g.foes.find((x) => x.id === id); return f ? f.size * 1.5 : 3; };
    function happen(e) {
      if (e.type === 'hurt') {
        // 続けて当たったぶんは、1つの数字にまとめる
        const same = fx.find((x) => x.of === e.id && x.t < 0.3), v = e.v + (same?.v || 0), big = e.foe ? v >= 90 : v >= 60;
        if (same) fx.splice(fx.indexOf(same), 1);
        add('num', 0.8, { of: e.id, v, x: same?.x ?? e.x + (Math.random() - 0.5) * 1.6, y: (e.foe ? lift(e.id) : 3.1) + Math.random() * 0.3, text: Math.max(1, Math.round(v)), color: e.foe ? (e.kind === 'venom' ? '#d79bff' : e.m > 1.05 ? '#ffd84a' : '#ffffff') : '#ff9aa8', size: big ? 1.35 : 0.9 });
      } else if (e.type === 'heal') add('num', 0.9, { x: e.x, y: 3.5, text: `+${Math.round(e.v)}`, color: '#8dffb5', size: 0.9 });
      else if (e.type === 'shot') { if (Math.abs(e.to - e.x) > 2.2) add('bolt', 0.16, { x: e.x, to: e.to, color: color(e.el) }); else add('hit', 0.22, { x: e.to, color: color(e.el) }); }
      else if (e.type === 'strike') { if (e.ai !== 'melee') add('bolt', 0.2, { x: e.x, to: e.to, color: '#ff8f9f', arc: e.ai === 'lob' }); else add('hit', 0.22, { x: e.to, color: '#ffb3bd' }); }
      else if (e.type === 'line') add(e.ride ? 'train' : 'beam', e.ride ? 0.6 : 0.4, { x: e.x, range: Math.min(e.range, 48 - e.x), color: color(e.el) });
      else if (e.type === 'blast') { add('ring', 0.5, { x: e.x, r: e.radius, color: color(e.el) }); shake = Math.max(shake, 0.25); }
      else if (e.type === 'boom') { add('boom', 0.5, { x: e.x0, to: e.x1 }); shake = 0.7; }
      else if (e.type === 'stop') add('num', 1, { x: e.x, y: lift(e.id) + 0.7, text: e.name || 'スタン', color: '#fff3a0', size: 0.85 });
      else if (e.type === 'gone') { for (let i = 0; i < (e.boss ? 22 : 8); i++) add('spark', 0.7 + Math.random() * 0.6, { x: e.x + Math.random() - 0.5, y: 0.5 + Math.random() * 2, vx: (Math.random() - 0.5) * 4, vy: 2 + Math.random() * 3, color: i % 2 ? '#fff1a6' : '#ffb3d1' }); if (e.boss) shake = 0.8; }
      else if (e.type === 'enter' || e.type === 'revive' || e.type === 'cheer') { add('ring', 0.5, { x: e.x, r: 1.8, color: '#fff1a6' }); if (e.type === 'cheer') add('num', 0.9, { x: e.x, y: 3.7, text: 'げんき！', color: '#ffd84a', size: 1 }); if (e.type === 'revive') add('num', 1.1, { x: e.x, y: 3.7, text: 'ふっかつ！', color: '#ffd84a', size: 1.1 }); }
      else if (e.type === 'guard') add('num', 0.5, { x: e.x, y: 3.1, text: 'むてき', color: '#bfe9ff', size: 0.8 });
      else if (e.type === 'fall') { add('ring', 0.6, { x: e.x, r: 1.4, color: '#c9c2e8' }); if (e.name && g.cards.some((c) => c.c.name === e.name)) headline(`${e.name}が休けい中`, 'bad'); }
      else if (e.type === 'light') shake = Math.max(shake, 0.4);
      else if (e.type === 'wave') headline(e.last && !st.endless ? 'さいごの波' : `${e.n}波目`);
      else if (e.type === 'appear' && e.boss) { headline(`${e.name}があらわれた！`, 'boss'); shake = 0.5; }
      else if (e.type === 'trick') headline(`${e.name}が来る！　赤い場所から下がって`, 'bad');
      else if (e.type === 'help') headline(`${e.name}が助けに来た！`, 'good');
      else if (e.type === 'lamp') headline(`灯力が${g.lamp}に上がった`, 'good');
      else if (e.type === 'skill') {
        const u = g.units.find((x) => x.id === e.id);
        if (e.kind === 'special' && u) cut = { t: 0, c: u.p.c, name: e.name, el: u.p.elements[0] };
        else if (e.name) add('name', 1, { x: e.x, y: 4, text: e.name });
      } else if (e.type === 'over') finish(e);
    }

    // ---- 描く ----
    const smooth = (id, x, dt) => { let s = look.get(id); if (!s) look.set(id, s = { x, dir: 1 }); const k = 1 - Math.exp(-dt * 14); const d = x - s.x; s.x += Math.abs(d) > 9 ? d : d * k; s.dx = d; return s; };
    const text = (s, x, y, size, fill, weight = 900) => { ctx.font = `${weight} ${size}px ${FONT}`; ctx.lineWidth = size * 0.24; ctx.strokeStyle = '#2f2853'; ctx.lineJoin = 'round'; ctx.textAlign = 'center'; ctx.strokeText(s, x, y); ctx.fillStyle = fill; ctx.fillText(s, x, y); };
    const gauge = (x, y, w, rate, fill, hgt = 5) => { ctx.fillStyle = '#2f2853'; ctx.beginPath(); ctx.roundRect(x - w / 2 - 1.5, y - 1.5, w + 3, hgt + 3, 5); ctx.fill(); ctx.fillStyle = fill; ctx.beginPath(); ctx.roundRect(x - w / 2, y, Math.max(0, w * rate), hgt, 3); ctx.fill(); };
    const shadow = (x, y, r) => { ctx.fillStyle = '#2a214c3d'; ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.24, 0, 0, 7); ctx.fill(); };
    function drawUnit(u, dt) {
      const s = smooth(u.id, u.x, dt), t = g.t, moving = u.act === 'walk' || u.act === 'back', x = X(s.x), y = ground + (u.slot - 0.5) * M * 0.5;
      const img = picture(u.p.c), ready = img.naturalWidth > 0, hh = M * 3.1, ww = ready ? hh * Math.min(1.15, img.naturalWidth / img.naturalHeight) : hh * 0.7, tall = ready ? ww * img.naturalHeight / img.naturalWidth : hh;
      const hop = calm ? 0 : moving ? Math.abs(Math.sin(t * 9 + u.id)) * M * 0.28 : u.act === 'idle' || u.act === 'rest' ? Math.sin(t * 2.6 + u.id) * M * 0.05 : 0;
      const since = t - (u.hitAt ?? -9), lunge = since < 0.22 ? Math.sin(since / 0.22 * Math.PI) * M * 0.5 : 0, hurt = t - (u.flash ?? -9) < 0.14;
      shadow(x, y, M * 0.85);
      if (u.revive || t < u.mendEnd) { ctx.strokeStyle = u.revive ? '#ffd84a99' : '#8dffb599'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(x, y, M * (1 + Math.sin(t * 4) * 0.08), M * 0.28, 0, 0, 7); ctx.stroke(); }
      ctx.save(); ctx.translate(x + lunge + (hurt && !calm ? Math.sin(t * 90) * 2 : 0), y - hop);
      ctx.rotate(calm ? 0 : moving ? Math.sin(t * 9 + u.id) * 0.06 : u.act === 'cast' ? -0.07 : u.act === 'stop' ? 0.12 : lunge ? 0.1 : 0);
      if (u.act === 'cast') { ctx.shadowColor = color(u.p.elements[0]); ctx.shadowBlur = 24 * dpr; }
      if (u.leave !== Infinity) ctx.globalAlpha = 0.9;
      if (hurt) ctx.filter = 'brightness(1.5) saturate(.6)';
      if (ready) ctx.drawImage(img, -ww / 2, -tall, ww, tall);
      else { ctx.fillStyle = color(u.p.elements[0]); ctx.beginPath(); ctx.arc(0, -hh * 0.42, hh * 0.38, 0, 7); ctx.fill(); text('？', 0, -hh * 0.3, hh * 0.4, '#fff'); }
      ctx.restore();
      if (t < u.safe && t > 1) { ctx.strokeStyle = '#ffffffb0'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(x, y - tall / 2, ww * 0.62, tall * 0.58, 0, 0, 7); ctx.stroke(); }
      const top = y - tall - hop - 11, full = g.maxHp(u);
      gauge(x, top, M * 2, u.hp / full, u.hp / full > 0.5 ? '#6fe08f' : u.hp / full > 0.25 ? '#ffc94a' : '#ff6b7f');
      if (u.shield > 0) { ctx.fillStyle = '#8ed3ff'; ctx.fillRect(x - M, top - 4, Math.min(1, u.shield / full) * M * 2, 3); }
      if (u.leave !== Infinity) text('助っ人', x, top - 6, Math.max(11, M * 0.55), '#ffe79a');
    }
    function drawFoe(f, dt) {
      const s = smooth(f.id, f.x, dt), t = g.t, x = X(s.x), size = f.size * M * 1.75, y = ground + (f.slot - 0.5) * M * (f.boss ? 0.2 : 0.6), held = t < f.stop;
      if (x < -size || x > W + size) return;
      const air = /bird|moth|owl|phoenix|jelly/.test(f.d.look) ? size * 0.12 + (calm ? 0 : Math.sin(t * 3 + f.id) * size * 0.05) : 0, hop = !calm && !held && !f.cast && f.act === 'walk' && !air ? Math.abs(Math.sin(t * 7 + f.id)) * size * 0.08 : 0;
      const since = t - (f.hitAt ?? -9), lunge = since < 0.25 ? -Math.sin(since / 0.25 * Math.PI) * M * 0.6 : 0, hurt = t - (f.flash ?? -9) < 0.1;
      shadow(x, y, size * 0.34);
      ctx.save(); ctx.translate(x + lunge, y - air - hop);
      const squash = calm ? 0 : f.cast ? 0.08 + Math.sin(t * 22) * 0.02 : Math.sin(t * 4 + f.id) * 0.02; ctx.scale(1 + squash, 1 - squash);
      if (hurt) ctx.filter = 'brightness(1.35)';
      ctx.drawImage(FoeArt.sprite(f.key, f.d, f.lord, f.boss ? 512 : 256), -size / 2, -size * 0.985, size, size);
      ctx.restore();
      if (f.venom) for (let i = 0; i < 3; i++) { const k = (t * 0.7 + i / 3) % 1; ctx.globalAlpha = 1 - k; ctx.fillStyle = '#b06be0'; ctx.beginPath(); ctx.arc(x + Math.sin(i * 2.4 + t) * size * 0.25, y - size * (0.3 + k * 0.6), 2 + i, 0, 7); ctx.fill(); } ctx.globalAlpha = 1;
      if (held) for (let i = 0; i < 3; i++) { const a = t * 4 + i * 2.1; ctx.fillStyle = '#ffe04a'; ctx.beginPath(); ctx.arc(x + Math.cos(a) * size * 0.28, y - size - air + Math.sin(a) * size * 0.07, 3, 0, 7); ctx.fill(); }
      if (!f.boss) { if (f.hp < f.maxHp) gauge(x, y - size - air - 8, size * 0.7, f.hp / f.maxHp, '#ff8f7a', 4); }
      else { gauge(x, y - size - air - 14, size * 0.9, f.hp / f.maxHp, '#ff6b7f', 7); text(f.name, x, y - size - air - 20, Math.max(12, M * 0.62), '#fff'); }
    }
    function drawFx(e) {
      const k = e.t / e.life, x = X(e.x), y = ground - M * 1.3;
      ctx.save(); ctx.globalAlpha = Math.min(1, (1 - k) * 2);
      if (e.kind === 'num') text(e.text, x, ground - e.y * M - k * M * 1.1, Math.max(12, M * 0.78) * e.size, e.color);
      else if (e.kind === 'name') text(e.text, Math.max(70, Math.min(W - 70, x)), ground - e.y * M - k * 8, Math.max(12, M * 0.62), '#fffbe6', 800);
      else if (e.kind === 'bolt') { const to = X(e.to), a = Math.max(0, k * 1.3 - 0.3), b = Math.min(1, k * 1.3), dy = e.arc ? (q) => -Math.sin(q * Math.PI) * M * 2.4 : () => 0; ctx.strokeStyle = e.color; ctx.lineCap = 'round'; ctx.lineWidth = M * 0.32; ctx.beginPath(); ctx.moveTo(x + (to - x) * a, y + dy(a)); ctx.lineTo(x + (to - x) * b, y + dy(b)); ctx.stroke(); ctx.strokeStyle = '#fff'; ctx.lineWidth = M * 0.12; ctx.stroke(); }
      else if (e.kind === 'hit') { ctx.strokeStyle = e.color; ctx.lineWidth = 3; for (let i = 0; i < 6; i++) { const a = i * 1.05 + e.x; ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * M * (0.3 + k), y + Math.sin(a) * M * (0.3 + k)); ctx.lineTo(x + Math.cos(a) * M * (0.6 + k * 1.2), y + Math.sin(a) * M * (0.6 + k * 1.2)); ctx.stroke(); } }
      else if (e.kind === 'beam') { const w = e.range * M * Math.min(1, k * 3), r = ctx.createLinearGradient(0, y - M, 0, y + M); r.addColorStop(0, e.color + '00'); r.addColorStop(0.5, '#ffffff'); r.addColorStop(1, e.color + '00'); ctx.fillStyle = r; ctx.fillRect(x + M * 0.6, y - M * (1 - k * 0.6), w, M * 2 * (1 - k * 0.6)); }
      else if (e.kind === 'train') { const at = x + (e.range + 6) * M * k; for (let i = 0; i < 4; i++) { const q = at - i * M * 2.6; ctx.fillStyle = i ? '#fff4d6' : '#ffd36e'; ctx.strokeStyle = LINE; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(q, y - M * 0.9, M * 2.4, M * 1.7, M * 0.4); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#8ed3ff'; ctx.fillRect(q + M * 0.4, y - M * 0.55, M * 0.6, M * 0.6); ctx.fillRect(q + M * 1.35, y - M * 0.55, M * 0.6, M * 0.6); } }
      else if (e.kind === 'ring') { ctx.strokeStyle = e.color; ctx.lineWidth = M * 0.35 * (1 - k); ctx.beginPath(); ctx.ellipse(x, ground, e.r * M * Math.sqrt(k), e.r * M * 0.34 * Math.sqrt(k), 0, 0, 7); ctx.stroke(); ctx.globalAlpha *= 0.4; ctx.fillStyle = e.color; ctx.beginPath(); ctx.ellipse(x, ground - M, e.r * M * 0.8 * Math.sqrt(k), M * 1.8 * Math.sqrt(k), 0, 0, 7); ctx.fill(); }
      else if (e.kind === 'boom') { const r = ctx.createLinearGradient(0, ground - M * 6, 0, ground); r.addColorStop(0, '#ff8f4a00'); r.addColorStop(1, '#fff0a8'); ctx.fillStyle = r; ctx.fillRect(x, ground - M * 6, X(e.to) - x, M * 6); }
      else if (e.kind === 'spark') { const px = X(e.x + e.vx * e.t), py = ground - (e.y + e.vy * e.t) * M; ctx.fillStyle = e.color; ctx.translate(px, py); ctx.rotate(e.t * 5); const r = M * 0.24; ctx.beginPath(); for (let i = 0; i < 8; i++) ctx.lineTo(Math.cos(i * 0.785) * (i % 2 ? r * 0.4 : r), Math.sin(i * 0.785) * (i % 2 ? r * 0.4 : r)); ctx.fill(); }
      ctx.restore();
    }
    function draw(dt) {
      if (!W) return;
      const span = W / M, lead = Math.min(...g.foes.map((f) => f.x), 60), mine = Math.max(...g.units.filter((u) => u.mode === 'go').map((u) => u.x), 4);
      const want = drag || Math.max(-2.5, Math.min(47.5 - span, (lead < 60 ? (mine * 1.1 + Math.min(lead, mine + span * 0.7)) / 2.1 : mine + 3) - span / 2));
      cam = span >= 50 ? (45 - span) / 2 : cam + (want - cam) * (1 - Math.exp(-dt * 3));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.drawImage(back, 0, 0, W, H);
      // 遠くの島と雲
      for (let i = 0; i < 4; i++) { const w = M * (3 + i % 2 * 2), x = ((i * 0.31 + 0.08) * W * 1.25 - cam * M * 0.14), y = H * (0.3 + (i % 3) * 0.09) + (calm ? 0 : Math.sin(g.t * 0.5 + i) * 4); ctx.globalAlpha = th.night ? 0.4 : 0.5; isle(ctx, th, x, x + w, y, w * 0.4, i * 17 + 5, w * 0.06); ctx.globalAlpha = 1; }
      for (let i = 0; i < 6; i++) { const r = M * (0.7 + (i * 7 % 5) * 0.2), x = ((i * 0.23 * W * 1.4 + (calm ? 0 : g.t * (4 + i)) - cam * M * 0.25) % (W + r * 6) + W + r * 6) % (W + r * 6) - r * 3; cloud(ctx, x, H * (0.14 + (i * 3 % 5) * 0.08), r, '#fff', th.night ? 0.16 : 0.65); }
      ctx.save();
      if (shake > 0 && !calm) ctx.translate((Math.random() - 0.5) * shake * 14, (Math.random() - 0.5) * shake * 10);
      ctx.drawImage(land, X(-3), 0, 52 * M, H);
      // 敵が出てくる雲の門
      for (let i = 0; i < 3; i++) cloud(ctx, X(45.6 + (i % 2) * 0.8), ground - M * (0.9 + i * 1.7), M * (1.5 - i * 0.2), th.night ? '#6a5f9e' : '#cfc3ee', 0.85);
      tower(ctx, X(PLAY.light - 1.2), ground, M * 7, g.light / g.lightMax * (0.55 + g.lamp * 0.075), g.t);
      for (const z of g.zones) { const k = Math.min(1, (g.t - z.from) / (z.at - z.from)), x = X(z.x0), w = X(z.x1) - x; ctx.fillStyle = `rgba(255,50,80,${0.22 + (calm ? 0 : Math.sin(g.t * 14) * 0.06)})`; ctx.fillRect(x, ground - M * 0.9, w, M * 1.5); ctx.fillStyle = '#ff3355a0'; ctx.fillRect(x + w * (1 - k), ground - M * 0.9, w * k, M * 1.5); ctx.strokeStyle = '#ff3355'; ctx.lineWidth = 2; ctx.strokeRect(x, ground - M * 0.9, w, M * 1.5); }
      for (const d of g.fields) { const k = (g.t - d.born) / (d.end - d.born), c = color(d.u.p.elements[0]); ctx.globalAlpha = 0.2 + k * 0.3; ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(X(d.x), ground, d.radius * M, M * 4.6, 0, Math.PI, 0); ctx.fill(); ctx.globalAlpha = 0.9; ctx.strokeStyle = c; ctx.lineWidth = 2; ctx.stroke(); ctx.globalAlpha = 1; text(Math.ceil(d.end - g.t), X(d.x), ground - M * 4.9, M * 1.1, '#fff'); }
      for (const w of g.walls) { const x = X(w.x), r = ctx.createLinearGradient(x - M * 0.5, 0, x + M * 0.5, 0); r.addColorStop(0, '#ffe26a00'); r.addColorStop(0.5, '#fff6c2dd'); r.addColorStop(1, '#ffe26a00'); ctx.fillStyle = r; ctx.fillRect(x - M * 0.5, ground - M * 4.4, M, M * 4.6); ctx.strokeStyle = '#ffe26a'; ctx.lineWidth = 2; ctx.beginPath(); for (let i = 0; i <= 8; i++) ctx.lineTo(x + ((i + Math.floor(g.t * 12)) % 2 ? 1 : -1) * M * 0.25, ground - M * 0.55 * i); ctx.stroke(); }
      const all = [...g.foes.map((f) => [f.boss ? -1 : f.slot, () => drawFoe(f, dt)]), ...g.units.map((u) => [u.slot, () => drawUnit(u, dt)])].sort((a, b) => a[0] - b[0]);
      for (const [, f] of all) f();
      for (const e of fx) drawFx(e);
      ctx.restore();
      for (let i = 0; i < 7; i++) cloud(ctx, ((i * 0.19 * W * 1.3 - (calm ? 0 : g.t * 7) - cam * M * 1.2) % (W * 1.3) + W * 1.3) % (W * 1.3) - W * 0.12, H * 1.01, M * 1.9, th.sea, 0.92);
      if (cut) { // 必殺技の名前と絵
        const k = cut.t / 1.05, inn = Math.min(1, k * 6), out = Math.max(0, k * 5 - 4), hh = Math.min(120, H * 0.27), y = H * 0.27, img = picture(cut.c);
        ctx.save(); ctx.globalAlpha = Math.min(inn, 1 - out); ctx.fillStyle = '#2f2853d9'; ctx.fillRect(0, y, W * inn, hh); ctx.fillStyle = color(cut.el); ctx.fillRect(0, y, W * inn, 4); ctx.fillRect(0, y + hh - 4, W * inn, 4);
        const iw = img.naturalWidth ? hh * 1.9 * img.naturalWidth / img.naturalHeight : 0, ix = Math.min(W * 0.2, 150) - (1 - inn) * 60;
        if (iw) { ctx.save(); ctx.beginPath(); ctx.rect(0, y - 24, W, hh + 20); ctx.clip(); ctx.drawImage(img, ix - iw / 2, y - 18, iw, hh * 1.9); ctx.restore(); }
        const room = W - ix - iw / 2 - 20; let size = Math.min(34, hh * 0.3); ctx.font = `900 ${size}px ${FONT}`; const long = ctx.measureText(cut.name).width; if (long > room) size *= room / long;
        text(cut.name, ix + iw / 2 + 6 + room / 2, y + hh * 0.62, Math.max(12, size), '#fffbe6'); text(cut.c.name, ix + iw / 2 + 6 + room / 2, y + hh * 0.27, 13, color(cut.el), 800); ctx.restore();
      }
    }

    // ---- 下のカードと上の数字 ----
    const set = (el, value) => { if (el.textContent !== value) el.textContent = value; };
    const width = (el, rate) => { const v = `${Math.round(Math.max(0, Math.min(1, rate)) * 200) / 2}%`; if (el.style.width !== v) el.style.width = v; };
    const cls = (el, name, on) => { if (el.classList.contains(name) !== on) el.classList.toggle(name, on); };
    function panel() {
      width(lamp, g.light / g.lightMax); set(lampText, `${Math.ceil(g.light / g.lightMax * 100)}%`);
      set(wave, st.endless ? `${g.wave}` : `${g.wave} / ${g.waves}`);
      width(spBar, g.sp / g.spMax()); set(spText, `${Math.floor(g.sp)}`);
      const next = g.lampCost(); set(up.lastChild, next === null ? '最大' : `SP ${next}`); up.disabled = next === null; cls(up, 'can', next !== null && g.sp >= next);
      for (const { card, p, main, text: word, cost, cheer, back: turn, hp, cheers, el } of cards) {
        const u = card.unit;
        cls(el, 'out', !!u);
        width(hp, u ? u.hp / g.maxHp(u) : 0);
        const wait = u ? Math.max(0, u.ready.special - g.t) : Math.max(0, card.wait - g.t), can = u ? !wait && !!p.special : !wait && g.sp >= p.cost;
        set(word, u ? (wait ? '必殺' : '必殺！') : wait ? `あと${Math.ceil(wait)}` : `呼ぶ ${p.cost}`);
        cls(main, 'can', can); cls(main, 'special', !!u);
        main.style.setProperty('--wait', `${Math.round((u ? wait / p.cool.special : wait ? wait / PLAY.again : 1 - Math.min(1, g.sp / p.cost)) * 50) * 2}%`);
        const name = `${card.c.call}${u ? 'の必殺技' : 'を呼ぶ'}`; if (main.getAttribute('aria-label') !== name) main.setAttribute('aria-label', name);
        const price = u && g.cheerCost(u); set(cost, !u ? '' : price === null ? '最大' : `SP ${price}`);
        cheer.disabled = !u || price === null; cls(cheer, 'can', !!u && price !== null && g.sp >= price);
        turn.disabled = !u; set(turn, u?.mode === 'back' ? '進む' : '下がる'); cls(turn, 'on', u?.mode === 'back');
        set(cheers, u ? '★'.repeat(u.cheer) : '');
      }
    }
    const dots = new Map();
    function radar() { // 島のどこに、だれがいるか
      const seen = new Set();
      for (const x of [...g.units, ...g.foes]) {
        let el = dots.get(x.id); if (!el) { el = h('i', { class: x.d ? (x.boss ? 'boss' : 'foe') : 'mate' }); dots.set(x.id, el); map.append(el); }
        el.style.left = `${Math.max(0, Math.min(100, x.x / 45 * 100)).toFixed(1)}%`; seen.add(x.id);
      }
      for (const [id, el] of dots) if (!seen.has(id)) { el.remove(); dots.delete(id); look.delete(id); }
      map.style.setProperty('--from', `${Math.max(0, cam / 45 * 100)}%`); map.style.setProperty('--wide', `${Math.min(100, W / M / 45 * 100)}%`);
      cls(map, 'part', W / M < 44);
    }

    // ---- 進める ----
    let paused = false, last = 0, raf = 0, think = 0, owe = 0;
    function frame(now) {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.1, (now - last) / 1000 || 0); last = now;
      if (paused) return;
      if (!g.over) {
        owe += dt * save.data.fast;
        const n = Math.floor(owe / PLAY.step); owe -= n * PLAY.step;
        for (let i = 0; i < n && !g.over; i++) { g.step(PLAY.step); think += PLAY.step; if (save.data.auto && think >= 0.2) { think = 0; pilot(g); } }
      }
      for (const e of g.events.splice(0)) happen(e);
      for (const e of fx) e.t += dt * Math.min(1.6, save.data.fast);
      for (let i = fx.length - 1; i >= 0; i--) if (fx[i].t >= fx[i].life) fx.splice(i, 1);
      if (cut && (cut.t += dt * Math.min(1.6, save.data.fast)) > 1.05) cut = null;
      shake = Math.max(0, shake - dt * 1.6);
      draw(dt); panel(); radar();
    }
    function cover(...kids) { sheet.replaceChildren(h('div', { class: 'note2' }, ...kids)); sheet.hidden = false; $('button', sheet)?.focus({ preventScroll: true }); }
    const $ = (sel, from) => from.querySelector(sel);
    function pause(on) {
      if (g.over) return;
      paused = on; sheet.hidden = !on;
      if (on) cover(h('h2', {}, '一時停止中'), h('div', { class: 'acts' }, h('button', { class: 'btn', type: 'button', onclick: () => pause(false) }, 'つづける'), h('button', { class: 'btn line', type: 'button', onclick: () => fight(st, team) }, 'さいしょから'), h('button', { class: 'btn line', type: 'button', onclick: quit }, 'やめる')),
        h('p', { class: 'keysnote' }, 'キーボード：1〜5で呼ぶ・必殺、Shiftといっしょに押すと下がる・進む、Qで灯力アップ、スペースで一時停止'));
      else root.focus({ preventScroll: true });
    }
    function quit() { leave(); ui.refresh(); }
    function finish(o) {
      const d = save.data, at = LAND.indexOf(st), record = st.endless && o.wave - 1 > d.wave, kept = st.endless ? o.wave - 1 : 0;
      const before = opened(at + 1 < LAND.length ? at + 1 : at);
      if (st.endless) d.wave = Math.max(d.wave, kept);
      else if (o.win) d.goals[st.key] = goalNames().map((_, i) => !!(o.goals[i] || d.goals[st.key]?.[i]));
      save.keep();
      const next = !st.endless && o.win && STAGES[at + 1];
      setTimeout(() => {
        if (playing?.root !== root) return;
        cover(h('h2', {}, st.endless ? `${kept}波まで守った` : o.win ? '灯台を守りきった！' : '灯台の灯が消えてしまった…'),
          st.endless ? h('p', { class: 'record' }, record ? '新記録！' : `さいこう ${d.wave}波`) : o.win ? h('ul', { class: 'goals' }, goalNames().map((t, i) => h('li', { class: o.goals[i] ? 'on' : '' }, star(o.goals[i]), t))) : h('p', {}, '灯力アップを早めに上げたり、敵の属性に強いキャラを連れていくと、守りやすくなります。'),
          h('p', { class: 'tally' }, [`時間 ${clock(o.t)}`, `おいはらった敵 ${o.kills}体`, `たおれた味方 ${o.falls}体`].map((x) => h('span', {}, x))),
          next && !before && h('p', { class: 'record' }, `「${next.name}」へ行けるようになった！`),
          h('div', { class: 'acts' }, next && h('button', { class: 'btn', type: 'button', onclick: () => { leave(); ui.visit(`#island-${next.key}`); } }, '次の島へ'), h('button', { class: `btn ${next ? 'line' : ''}`, type: 'button', onclick: () => fight(st, team) }, 'もう一度'), h('button', { class: 'btn line', type: 'button', onclick: quit }, '編成にもどる')));
      }, calm ? 200 : 1300);
    }

    // ---- 操作 ----
    const keys = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const n = /^(?:Digit|Numpad)([1-5])$/.exec(e.code)?.[1];
      if (n && !paused && cards[n - 1]) { e.preventDefault(); if (e.shiftKey) g.turn(n - 1); else if (g.cards[n - 1].unit) g.special(n - 1); else g.call(n - 1); }
      else if (e.code === 'KeyQ' && !paused) g.brighten();
      else if ((e.code === 'Space' && !/BUTTON/.test(e.target.tagName)) || e.code === 'Escape') { e.preventDefault(); pause(!paused); }
      else if (e.key === 'Tab') { // 後ろのページへ出ていかないようにする
        const able = [...(sheet.hidden ? root : sheet).querySelectorAll('button:not(:disabled)')], i = able.indexOf(document.activeElement);
        if (able.length && (e.shiftKey ? i <= 0 : i === able.length - 1)) { e.preventDefault(); able.at(e.shiftKey ? -1 : 0).focus(); }
      }
    };
    const hidden = () => { if (document.hidden) pause(true); };
    let grip = null;
    canvas.addEventListener('pointerdown', (e) => { grip = { x: e.clientX, cam }; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', (e) => { if (grip && Math.abs(e.clientX - grip.x) > 6 && W / M < 50) { drag = Math.max(-2.5, Math.min(47.5 - W / M, grip.cam - (e.clientX - grip.x) / M)) || 0.01; cam = drag; } });
    for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, () => { grip = null; setTimeout(() => { if (!grip) drag = 0; }, 1500); });
    addEventListener('keydown', keys); document.addEventListener('visibilitychange', hidden);
    const watch = new ResizeObserver(() => { fitScene(); if (paused || g.over) draw(0); });

    document.body.append(root); document.documentElement.classList.add('fighting');
    fitScene(); watch.observe(stageBox); root.focus({ preventScroll: true });
    raf = requestAnimationFrame((now) => { last = now; frame(now); });
    playing = { root, g, stop() { cancelAnimationFrame(raf); watch.disconnect(); removeEventListener('keydown', keys); document.removeEventListener('visibilitychange', hidden); root.remove(); document.documentElement.classList.remove('fighting'); } };
  }
  function leave() { playing?.stop(); playing = null; }

  // app.js から呼ぶ。sub = 島の名前（#island-cotton など）
  function page(tools, sub) {
    ui = tools; leave(); save.load();
    const st = LAND.find((s, i) => s.key === sub && opened(i));
    return { el: st ? former(st) : chooser(), title: st ? st.name : '浮島防衛' };
  }
  return { page, leave, busy: () => !!playing, get game() { return playing?.g; } };
})();
