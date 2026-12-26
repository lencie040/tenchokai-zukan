/* 天鳥界キャラクター図鑑 — 天空ミュージアム（画面）
 * 案内のページと、中を歩く3Dの画面。展示室の場所は museum.js が決める。
 * 3Dには three.js（MITライセンス）を使い、入館したときにだけ読みこむ。
 */
const MuseumView = (() => {
  'use strict';
  const LIB = 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.min.js';
  const { SETTING, PLAZA, SPOTS, WAYS, plan, floor, nearest, path, length } = Museum;
  const TALL = 2.8, WIDE = 2.6, STAND = 0.5, EYE = 1.72; // 立ち絵の高さと幅の上限、台の高さ、目の高さ
  const FAMILY = '"M PLUS Rounded 1c", "Hiragino Maru Gothic ProN", "Hiragino Sans", "Yu Gothic UI", "Meiryo", sans-serif';
  const INK = '#352d5e', INK2 = '#62578f';
  // 空のようす。lamp = 灯りの強さ
  const SKIES = {
    day: { name: '昼', top: '#4a8ee8', mid: '#a5d2ff', low: '#fdf1ec', fog: '#dcebfb', sun: '#fff6e0', power: 2.1, up: '#eef4ff', down: '#d3c6ea', fill: 2.5, cloud: '#ffffff', stars: 0, lamp: 0.15, orb: '#fffbe0', from: [0.5, 0.75, 0.35] },
    dusk: { name: '夕', top: '#5a58b4', mid: '#b39fe0', low: '#ffd0bd', fog: '#e3b9d8', sun: '#ffd2a8', power: 2.2, up: '#efe2ff', down: '#d9a9c4', fill: 2.3, cloud: '#ffe6e2', stars: 0.35, lamp: 0.7, orb: '#ffe9b8', from: [0.75, 0.42, -0.3] },
    night: { name: '夜', top: '#0e1240', mid: '#37357c', low: '#8c6bb0', fog: '#4b4488', sun: '#b9c4ff', power: 1.3, up: '#c3bff5', down: '#8a78b8', fill: 2.3, cloud: '#8d84c6', stars: 1, lamp: 1, orb: '#fff6cf', from: [-0.45, 0.7, 0.4] },
  };
  // ランクごとの台のふちの色（.rank と同じ系統）
  const RIM = { Z: '#f2b544', SSS: '#e58ab8', SS: '#a06be0', S: '#e8793c', A: '#4c8be6', B: '#3fae76', C: '#46a0a8', D: '#8c94bd', E: '#9a94b4' };
  const ORDER = Object.keys(RIM);
  const MOTE = { 氷: '#e4f6ff', 飛: '#ffffff', 電: '#fff07a', 草: '#9df0b4', 火: '#ffa06a', 水: '#8fd0ff', 光: '#fff6c0', 闇: '#a78cff', 聖夜: '#ffffff' };

  let ui = null, inside = null, lib = null;
  const save = { data: null, load() { this.data = { by: 'country', sky: 'auto', seen: [], flipX: false, flipY: false, ...ui.store.get('museum') }; if (!WAYS[this.data.by]) this.data.by = 'country'; return this.data; }, keep() { ui.store.set('museum', this.data); } };
  const best3 = () => ui.list().filter((c) => c.a).sort((a, b) => b.a.total - a.a.total || a.id - b.id).slice(0, 3);
  const building = () => plan(ui.list(), { by: save.data.by, ranks: ORDER, best: best3() });
  const seenOf = (works) => works.filter((w) => save.data.seen.includes(w.c.id)).length;
  const skyNow = () => { if (SKIES[save.data.sky]) return save.data.sky; const t = new Date().getHours(); return t >= 6 && t < 16 ? 'day' : t >= 16 && t < 19 ? 'dusk' : 'night'; };
  const dice = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const smooth = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };

  // ---- 案内のページと館内図 ----
  // 館内図。中で開いたときは go で歩いて行き、案内のページではリンクになる
  function guide(p, go, now = -1) {
    const { h, art, tint } = ui;
    return h('div', { class: 'mu-halls' }, go && h('section', { class: now === 0 ? 'here' : '' }, h('h3', {}, '天空の広場', now === 0 && h('em', {}, 'いまここ')), h('p', { class: 'mu-jump' }, p.halls[0].spots.map((q) => h('button', { type: 'button', onclick: () => go(q) }, q.name)))), p.halls.slice(1).map((r) => h('section', { class: r.i === now ? 'here' : '' },
      h('h3', {}, r.name, h('small', {}, `${seenOf(r.works)} / ${r.works.length}`), r.i === now && h('em', {}, 'いまここ')),
      h('ul', {}, r.works.map((w) => {
        const seen = save.data.seen.includes(w.c.id), kids = [h('span', { class: 'mini' }, art(w.c, 'thumb')), h('span', { class: 'nm' }, w.c.twin && h('small', {}, w.c.title), w.c.name), seen && h('i', { class: 'seen', role: 'img', 'aria-label': '見た' })];
        return h('li', {}, go ? h('button', { type: 'button', style: tint(w.c), onclick: () => go(w) }, kids) : h('a', { href: `#museum-${w.c.no}`, style: tint(w.c) }, kids));
      })))));
  }
  function lobby() {
    const { h, art, tint } = ui, p = building(), n = seenOf(p.works), stars = best3();
    const pick = h('select', { 'aria-label': '展示の順番', onchange: (e) => { save.data.by = e.target.value; save.keep(); ui.refresh(); } }, Object.entries(WAYS).map(([k, w]) => h('option', { value: k }, w.name)));
    pick.value = save.data.by;
    return h('section', { class: 'museum' },
      h('header', { class: 'mu-hero' },
        h('div', { class: 'mu-row', 'aria-hidden': 'true' }, [stars[1], stars[0], stars[2]].filter(Boolean).map((c) => h('span', { style: tint(c) }, art(c, 'thumb', { loading: 'eager' })))),
        h('div', { class: 'mu-title' }, h('h1', {}, '天空ミュージアム'),
          h('p', {}, '浮島の展示室を歩いて、キャラの立ち絵と解説を見て回れます。'),
          h('p', { class: 'acts' }, h('a', { class: 'btn go', href: '#museum-in' }, '入館する')))),
      h('div', { class: 'panel mu-map' },
        h('div', { class: 'top' }, h('h2', {}, '館内図', h('small', {}, n === p.works.length && n ? 'ぜんぶ見ました' : `見た作品 ${n} / ${p.works.length}`)), h('label', { class: 'pick' }, h('span', {}, '展示の順番'), pick)),
        h('div', { class: 'mu-halls' }, h('section', {}, h('h3', {}, '天空の広場', h('small', {}, '施設')), h('ul', { class: 'mu-spots' }, SPOTS.map((q) => h('li', {}, h('a', { href: `#museum-${q.key}` }, h('b', {}, q.name), h('span', {}, q.note))))))),
        guide(p)));
  }

  // ---- 解説（文字の部分） ----
  function label(c) {
    const { h, tint, elementIcon } = ui, el = [...c.elements, c.aura].filter(Boolean);
    return [h('div', { class: 'mu-name', style: tint(c) }, h('p', { class: 'meta' }, h('span', { class: 'no' }, 'No.' + c.no), c.rank && h('b', { class: 'rank', 'data-r': c.rank }, c.rank), el.map((e) => h('span', { class: 'ico' }, elementIcon(e), h('span', { class: 'sr' }, e)))),
      h('h2', {}, c.title && h('small', {}, c.title), c.name)),
    h('p', { class: c.about ? 'mu-about' : 'mu-about none' }, c.about || '解説は準備中です。'),
    h('p', { class: 'mu-from' }, [c.country && `${[c.planet, c.country].filter(Boolean).join('・')}の出身`, c.date && `${c.date.replaceAll('-', '/')} 登場`].filter(Boolean).join('　'))];
  }

  // ---- 中を歩く ----
  function enter(spot) {
    leave();
    const { h, calm: still, toast } = ui, calm = still();
    const $ = (s, from = root) => from.querySelector(s);
    const btn = (text, onclick, props) => h('button', { type: 'button', onclick, ...props }, text);
    const place = h('b', {}, '天空ミュージアム'), tally = h('small'), card = h('section', { class: 'mu-card', 'aria-live': 'polite', hidden: true }), hint = h('p', { class: 'mu-hint' });
    const tourBtn = btn('おまかせ', () => tour(!touring), { 'aria-pressed': 'false', 'aria-label': 'おまかせ見学' });
    const glass = h('div', { class: 'mu-scope', hidden: true }, h('p', {}, h('span', {}, 'さがしています'), h('b', {})), h('div', {}, btn('−', () => zoom(1.35), { 'aria-label': '広く見る' }), btn('＋', () => zoom(0.74), { 'aria-label': '大きく見る' }), btn('のぞくのをやめる', () => scope(false))));
    const prev = btn('← 前', () => { tour(false); step(-1); }, { class: 'mu-step', 'aria-label': '前の作品へ' }), next = btn('次の作品へ →', () => { tour(false); step(1); }, { class: 'mu-step next' });
    const stick = h('div', { class: 'mu-stick', 'aria-hidden': 'true' }, h('i')), map = h('div', { class: 'cover mu-cover', hidden: true }), veil = h('div', { class: 'mu-veil', role: 'status' }, h('p', {}, '開館の準備をしています…'));
    const canvas = h('canvas', { 'aria-label': '天空ミュージアムの中。矢印キーで歩けます', role: 'img' });
    const root = h('div', { class: 'mu', tabindex: -1, role: 'dialog', 'aria-modal': 'true', 'aria-label': '天空ミュージアム' }, canvas,
      h('div', { class: 'mu-top' }, h('p', { class: 'mu-place' }, place, tally), h('div', { class: 'keys2' }, tourBtn, btn('写真', () => shoot(), { 'aria-label': '写真をとる' }), btn('館内図', () => chart(true)), btn('設定', () => options()), btn('出る', () => ui.visit('#museum')))),
      stick, h('div', { class: 'mu-foot' }, card, hint, h('div', { class: 'mu-steps' }, prev, next)), glass, veil, map);
    document.body.append(root); document.documentElement.classList.add('fighting'); root.focus({ preventScroll: true });

    const p = building(), all = p.works, bin = [], places = p.halls[0].spots;
    let T, R, scene, cam, garden, spots = null, seat = null, lens = 0, low = 0, raf = 0, last = 0, now = 0, dead = false, ready = false, dress = () => {};
    let focus = null, touring = false, wait = 0, walk = null, shown = null, held = null, order = -1;
    const me = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, sway: 0 }, push = { x: 0, y: 0 }, keysOn = new Set(), shift = { x: 0, y: 0 };
    const own = (x) => { bin.push(x); return x; };

    // 作品の前の立ち位置と、向き
    function view(w) {
      const r = p.halls[w.hall], fx = -Math.cos(w.a), fz = -Math.sin(w.a), wideView = innerWidth > 760, half = Math.tan(cam.fov * Math.PI / 360);
      if (w.spot) { const d = w.look * (wideView ? 1 : 1.12); return { x: w.x + fx * d, z: w.z + fz * d, yaw: Math.atan2(fx, fz), pitch: 0.03 }; }
      const tall = wideView ? 5.05 : 4.3 / 0.62, need = Math.max(tall / 2 / half, 3.3 / 2 / (half * cam.aspect * (wideView ? 0.66 : 1))), d = w.place === 1 ? Math.max(6.6, Math.min(need * 1.15, 9)) : r.plaza ? Math.min(need, 7) : Math.min(need, r.ring * 1.55);
      return { x: w.x + fx * d, z: w.z + fz * d, yaw: Math.atan2(fx, fz), pitch: Math.atan2(2.0 + (w.place === 1 ? 0.45 : 0) - EYE, d) };
    }
    function put(x, z, yaw, pitch = 0) { me.x = x; me.z = z; me.yaw = yaw; me.pitch = pitch; me.y = floor(p, x, z) ?? p.halls[nearest(p, x, z)].y; }
    function blink(change) { // 遠くへは、まばたきの間に移る
      if (calm) { change(); return; }
      veil.replaceChildren(); veil.classList.remove('off'); setTimeout(() => { if (dead) return; change(); setTimeout(() => veil.classList.add('off'), 120); }, 260);
    }
    function visitWork(w) {
      const v = view(w), pts = path(p, me, v), len = length(pts);
      focus = w; seat = null; if (w.c && !w.place) order = all.indexOf(w); show(null); mark(w);
      if (calm || len > 110) { walk = null; blink(() => { put(v.x, v.z, v.yaw, v.pitch); arrive(); }); return; }
      stroll(pts, v);
    }
    function stroll(pts, v) {
      const len = length(pts);
      if (len < 0.15 && v.yaw === undefined) return;
      let yaw = v.yaw; if (yaw !== undefined) { while (yaw - me.yaw > Math.PI) yaw -= Math.PI * 2; while (yaw - me.yaw < -Math.PI) yaw += Math.PI * 2; }
      walk = { pts, len, t: 0, time: Math.max(0.7, Math.min(9, len / 5.2 + 0.5)), yaw, pitch: v.pitch ?? 0, yaw0: me.yaw, pitch0: me.pitch };
    }
    const spotOn = (pts, s) => { for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z); if (s <= d || i === pts.length - 1) { const t = d ? Math.min(1, s / d) : 1; return { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * t, z: pts[i - 1].z + (pts[i].z - pts[i - 1].z) * t }; } s -= d; } return pts[0]; };
    function arrive() { if (focus) { show(focus); wait = 6 + Math.min(14, (focus.c?.about.length || 0) * 0.13); } }
    function step(way) { const at = order < 0 ? (way > 0 ? 0 : all.length - 1) : order + way; if (all[at]) visitWork(all[at]); }
    function tour(on) {
      if (on === touring) return;
      touring = on; tourBtn.setAttribute('aria-pressed', on);
      if (on) { if (order >= all.length - 1) order = -1; if (!shown) step(1); else wait = 5; }
    }
    function mark(w) { try { history.replaceState(history.state, '', `#museum-${w.spot ? w.key : w.c.no}`); ui.moved(); } catch { /* 住所らんは変えられなくてもよい */ } }
    function show(w) {
      if (shown === w) return;
      shown = w; card.hidden = !w; root.classList.toggle('reading', !!w);
      if (!w) return;
      card.classList.toggle('spot', !!w.spot);
      if (w.spot) { redraw(); card.scrollTop = 0; return; }
      card.replaceChildren(...label(w.c).filter(Boolean), h('a', { class: 'btn', href: '#' + w.c.no }, '図鑑でくわしく見る'));
      card.scrollTop = 0;
      if (w.place) { $('.meta', card).append(h('b', { class: 'mu-place3' }, `査定 ${w.place}位`)); return; } // 広場の像は、作品には数えない
      order = all.indexOf(w); foot();
      if (save.data.seen.includes(w.c.id)) return;
      save.data.seen.push(w.c.id); save.keep(); count();
      if (seenOf(all) === all.length) toast('すべての作品を見ました！');
    }
    const redraw = () => { if (shown?.spot && spots) { const y = card.scrollTop, at = [...card.querySelectorAll('button, select')].indexOf(document.activeElement); card.replaceChildren(...spots.panel(shown).flat(3).filter(Boolean)); card.scrollTop = y; if (at >= 0) [...card.querySelectorAll('button, select')][at]?.focus({ preventScroll: true }); } };
    function sit(q) { // カフェの席。外の雲を見る向き
      if (seat) return; tour(false); focus = q; seat = q; const x = q.seat.x + q.fx * 2.15, z = q.seat.z + q.fz * 2.15; stroll(path(p, me, { x, z }), { yaw: Math.atan2(q.fx, q.fz), pitch: -0.13 });
    }
    function scope(on) {
      if (!!lens === on) return; tour(false); keysOn.clear(); glass.hidden = !on; root.classList.toggle('scoping', on); lens = on ? 17 : 0; spots.clear(on);
      if (on) { walk = null; me.yaw = spots.outward; me.pitch = 0.1; peek(); } else { me.pitch = 0; if (focus?.spot) me.yaw = Math.atan2(focus.fx, focus.fz); redraw(); }
    }
    const zoom = (k) => { lens = Math.max(7, Math.min(32, lens * k)); };
    const peek = () => { $('b', glass).textContent = `見つけた ${spots.found()} / ${spots.beasts.length}`; if (spots.found() === spots.beasts.length) $('span', glass).textContent = 'ぜんぶ見つけた！'; };
    // 写真。文字やボタンは写さず、白いふちをつける
    function shoot() {
      if (!T || !scene) return; tour(false); const seen = ring.visible, W = canvas.width, H = canvas.height; ring.visible = false; const old = cam.view && { ...cam.view }; if (old?.enabled) cam.clearViewOffset(); R.render(scene, cam);
      const k = Math.max(W, H) / 1400, e = Math.round(26 * k), b = Math.round(92 * k), day = new Date().toLocaleDateString('ja-JP'), c = document.createElement('canvas'); c.width = W + e * 2; c.height = H + e + b; const g = c.getContext('2d');
      g.fillStyle = '#fffdfb'; g.fillRect(0, 0, c.width, c.height); g.drawImage(canvas, e, e); g.fillStyle = INK; g.textBaseline = 'middle'; g.font = `900 ${Math.round(38 * k)}px ${FAMILY}`; g.fillText('天空ミュージアム', e * 1.4, e + H + b / 2); g.textAlign = 'right'; g.fillStyle = INK2; g.font = `700 ${Math.round(27 * k)}px ${FAMILY}`; g.fillText(`${place.textContent}　${day}`, c.width - e * 1.4, e + H + b / 2);
      if (old?.enabled) cam.setViewOffset(old.fullWidth, old.fullHeight, old.offsetX, old.offsetY, old.width, old.height); ring.visible = seen;
      ui.picture({ title: '記念写真', name: `天空ミュージアム_${day.replaceAll('/', '-')}.png`, alt: `${place.textContent}でとった写真`, make: async () => c });
    }
    // 設定：空とカメラ
    function options() {
      tour(false); keysOn.clear(); map.hidden = false;
      const d = save.data, set = (k, v) => { d[k] = v; save.keep(); }, sky = h('div', { class: 'seg', role: 'group', 'aria-label': '空のようす' }, [['auto', '時刻に合わせる'], ...Object.entries(SKIES).map(([k, v]) => [k, v.name])].map(([k, name]) => h('button', { type: 'button', 'aria-pressed': String(d.sky === k), onclick: (e) => { set('sky', k); dress(); for (const b of e.currentTarget.parentNode.children) b.setAttribute('aria-pressed', String(b === e.currentTarget)); } }, name)));
      const flip = (k, name) => { const box = h('input', { type: 'checkbox', onchange: (e) => set(k, e.target.checked) }); box.checked = !!d[k]; return h('label', { class: 'mu-check' }, box, name); };
      map.replaceChildren(h('div', { class: 'note2 mu-sheet mu-options' }, h('div', { class: 'top' }, h('h2', {}, '設定'), btn('とじる', () => chart(false), { class: 'link' })), h('h3', {}, '空のようす'), sky, h('h3', {}, 'カメラの反転'), flip('flipX', '左右を反転する'), flip('flipY', '上下を反転する'), h('p', { class: 'mu-from' }, '画面をなぞったときに、向きが変わる方向を逆にします。')));
      $('.link', map).focus({ preventScroll: true });
    }
    const count = () => { tally.textContent = `見た作品 ${seenOf(all)} / ${all.length}`; };
    const foot = () => { prev.disabled = order <= 0; next.disabled = order >= all.length - 1; next.textContent = order < 0 ? '最初の作品へ →' : '次の作品へ →'; };
    function chart(on) {
      map.hidden = !on; if (!on) { root.focus({ preventScroll: true }); return; }
      tour(false); keysOn.clear(); push.x = push.y = 0;
      map.replaceChildren(h('div', { class: 'note2 mu-sheet' }, h('div', { class: 'top' }, h('h2', {}, '館内図'), btn('とじる', () => chart(false), { class: 'link' })), guide(p, (w) => { chart(false); visitWork(w); }, nearest(p, me.x, me.z))));
      $('.link', map).focus({ preventScroll: true });
    }
    function sorry(text) { veil.classList.remove('off'); veil.replaceChildren(h('p', {}, text), h('p', { class: 'acts' }, h('a', { class: 'btn', href: '#museum' }, '館内図にもどる'))); }

    // ---- 部品の絵 ----
    const paint = (w, hh, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = hh; draw(c.getContext('2d'), w, hh); return c; };
    const tex = (c, opt = {}) => { const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; Object.assign(t, opt); return t; };
    const glowArt = (stops) => paint(128, 128, (g) => { const s = g.createRadialGradient(64, 64, 0, 64, 64, 64); for (const [o, c] of stops) s.addColorStop(o, c); g.fillStyle = s; g.fillRect(0, 0, 128, 128); });
    const fitText = (g, text, weight, size, width) => { g.font = `${weight} ${size}px ${FAMILY}`; const w = g.measureText(text).width; if (w > width) g.font = `${weight} ${Math.floor(size * width / w)}px ${FAMILY}`; };
    const floorArt = () => paint(2048, 2048, (g) => { // 展示室の床：大理石に、月と羅針盤
      g.scale(2, 2); g.translate(512, 512); g.fillStyle = '#f6f1fb'; g.beginPath(); g.arc(0, 0, 512, 0, 7); g.fill();
      const roll = dice(23), ring = (r, w, c) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); };
      for (const [r0, r1, n] of [[330, 486, 32], [160, 330, 24]]) for (let k = 0; k < n; k++) { g.fillStyle = ['#f7f2fb', '#efe7f7', '#fbf8fd', '#eae0f4'][(k + (r0 > 200 ? 0 : 1)) % 2 * 2 + Math.floor(roll() * 2)]; g.beginPath(); g.arc(0, 0, r1, k * Math.PI * 2 / n, (k + 1) * Math.PI * 2 / n); g.arc(0, 0, r0, (k + 1) * Math.PI * 2 / n, k * Math.PI * 2 / n, true); g.closePath(); g.fill(); g.strokeStyle = '#c3b4dc'; g.lineWidth = 1.6; g.stroke(); }
      g.save(); g.translate(-512, -512); garden.veins(g, 1024, roll, 110, '#a896c8'); g.restore();
      ring(499, 26, '#cbbde6'); ring(484, 5, '#e3b862'); ring(332, 4, '#cdbde8'); ring(320, 10, '#d3c4ee'); ring(154, 6, '#e3b862');
      for (let k = 0; k < 16; k++) { g.save(); g.rotate(k * Math.PI / 8); const l = k % 4 === 0 ? 300 : k % 2 === 0 ? 235 : 190, w = k % 4 === 0 ? 34 : 20; g.fillStyle = k % 4 === 0 ? '#b9a6e2' : '#d5c8ee'; g.beginPath(); g.moveTo(0, 150); g.lineTo(-w, 165); g.lineTo(0, l); g.fill(); g.fillStyle = k % 4 === 0 ? '#9d88d0' : '#c5b5e6'; g.beginPath(); g.moveTo(0, 150); g.lineTo(w, 165); g.lineTo(0, l); g.fill(); g.restore(); }
      g.fillStyle = '#8f86d6'; g.beginPath(); g.arc(0, 0, 140, 0, 7); g.fill(); g.fillStyle = '#ffe6a6'; g.beginPath(); g.arc(0, 0, 96, 0, 7); g.fill(); g.fillStyle = '#8f86d6'; g.beginPath(); g.arc(38, -22, 84, 0, 7); g.fill();
      g.fillStyle = '#fff3cf'; for (const [x, y, r] of [[62, -34, 9], [30, 14, 6], [84, 22, 5]]) { g.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, q = i % 2 ? r * 0.4 : r * 1.6; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.fill(); }
    });
    const moonArt = (a, b) => paint(512, 512, (g) => { // 立ち絵のうしろの月。図鑑の月と同じ色
      const s = g.createLinearGradient(70, 40, 430, 480); s.addColorStop(0, '#ffffff'); s.addColorStop(0.45, a); s.addColorStop(1, b);
      const o = g.createRadialGradient(256, 256, 190, 256, 256, 256); o.addColorStop(0, `${a}cc`); o.addColorStop(1, `${a}00`); g.fillStyle = o; g.fillRect(0, 0, 512, 512);
      g.fillStyle = '#ffffff8c'; g.beginPath(); g.arc(256, 256, 216, 0, 7); g.fill(); g.fillStyle = s; g.beginPath(); g.arc(256, 256, 203, 0, 7); g.fill();
    });
    const plateArt = (c) => paint(768, 176, (g) => { // 台の名札
      g.fillStyle = '#fffdfb'; g.beginPath(); g.roundRect(4, 4, 760, 168, 30); g.fill(); g.strokeStyle = RIM[c.rank] || '#9a94b4'; g.lineWidth = 8; g.stroke();
      g.textAlign = 'center'; g.fillStyle = INK2; if (c.title) { fitText(g, c.title, 700, 36, 690); g.fillText(c.title, 384, 56); }
      g.fillStyle = INK; fitText(g, c.name, 900, 80, 690); g.fillText(c.name, 384, c.title ? 138 : 116);
    });
    const boardArt = (c) => paint(1024, 720, (g) => { // 解説の札
      g.fillStyle = '#fffdfb'; g.fillRect(0, 0, 1024, 720); g.fillStyle = ui.elementOf(c.elements[0] || '').base; g.fillRect(0, 0, 1024, 26);
      g.fillStyle = INK2; g.font = `700 38px ${FAMILY}`; g.fillText(`No.${c.no}　ランク${c.rank || '—'}　${[...c.elements, c.aura].filter(Boolean).join('・')}`, 60, 108);
      if (c.title) { fitText(g, c.title, 700, 44, 900); g.fillText(c.title, 60, 176); } g.fillStyle = INK; fitText(g, c.name, 900, 84, 900); g.fillText(c.name, 60, 268);
      g.fillStyle = '#e0d8f5'; g.fillRect(60, 304, 904, 4);
      let size = 50, lines; const words = (c.about || '解説は準備中です。').split('\n');
      do { g.font = `700 ${size}px ${FAMILY}`; lines = words.flatMap((t) => Card.wrap(g, t, 904)); size -= 3; } while (lines.length * (size + 3) * 1.55 > 380 && size > 20);
      size += 3; g.fillStyle = c.about ? INK : INK2; lines.forEach((t, i) => g.fillText(t, 60, 310 + (i + 1) * size * 1.55 - size * 0.1));
    });
    const signArt = (text, small) => paint(1024, 192, (g) => { // 門の看板
      const s = g.createLinearGradient(0, 0, 0, 192); s.addColorStop(0, '#4f4a98'); s.addColorStop(1, '#3a3675'); g.fillStyle = s; g.beginPath(); g.roundRect(6, 6, 1012, 180, 44); g.fill(); g.strokeStyle = '#e6bd6a'; g.lineWidth = 9; g.stroke();
      g.textAlign = 'center'; g.fillStyle = '#fffbef';
      if (small) { g.font = `800 40px ${FAMILY}`; g.fillStyle = '#d9d4ff'; g.fillText(small, 512, 62); g.fillStyle = '#fffbef'; fitText(g, text, 900, 80, 900); g.fillText(text, 512, 148); } else { fitText(g, text, 900, 104, 900); g.fillText(text, 512, 134); }
    });
    const cloudArt = () => paint(1024, 1024, (g) => { // つなぎ目のない雲の海
      const roll = dice(5); g.fillStyle = '#ffffff';
      for (let i = 0; i < 260; i++) { const x = roll() * 1024, y = roll() * 1024, r = 30 + roll() * 90; g.globalAlpha = 0.16; for (const dx of [-1024, 0, 1024]) for (const dy of [-1024, 0, 1024]) { if (x + dx + r < 0 || x + dx - r > 1024 || y + dy + r < 0 || y + dy - r > 1024) continue; const s = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r); s.addColorStop(0, '#ffffffff'); s.addColorStop(0.55, '#ffffffb0'); s.addColorStop(1, '#ffffff00'); g.fillStyle = s; g.beginPath(); g.arc(x + dx, y + dy, r, 0, 7); g.fill(); } }
    });
    const puffArt = () => paint(512, 256, (g) => {
      const roll = dice(9);
      for (let i = 0; i < 46; i++) { const t = roll(), x = 70 + t * 372, tall = Math.sin(t * Math.PI), y = 176 - roll() * 88 * tall, r = 26 + 40 * tall * roll() + 16; const s = g.createRadialGradient(x, y - r * 0.2, 0, x, y, r); s.addColorStop(0, '#ffffffd0'); s.addColorStop(0.6, '#ffffff70'); s.addColorStop(1, '#ffffff00'); g.fillStyle = s; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
    });

    // ---- 建てる ----
    const lively = []; // 毎コマ動かすもの
    const rooms = new Map(); // いま中身を出している展示室
    let sun, sunAim, hemi, dome, stars, orb, seas, puffs, lampMat, lampGlow, motes, ring, shared, coarse = matchMedia('(pointer: coarse)').matches;
    const mix = {}, clock = { value: 0 }, puppets = new Set();
    function build() {
      const C = (x) => new T.Color(x), M4 = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), V = (x, y, z) => new T.Vector3(x, y, z);
      const at = (x, y, z, ry = 0, sx = 1, sy = sx, sz = sx, rx = 0) => M4.compose(V(x, y, z), Q.setFromEuler(E.set(rx, ry, 0, 'YXZ')), V(sx, sy, sz)).clone();
      const many = (geo, mat, items, { cast = true, take = true } = {}) => { // 同じ形はまとめて描く。items = [場所, 色]
        if (!items.length) return null;
        const areas = new Map(); // 場所ごとに分けておくと、見えていない部屋の分を描かずにすむ
        for (const it of items) { const e = it[0].elements, key = `${Math.round(e[12] / 60)},${Math.round(e[14] / 60)}`; areas.set(key, [...(areas.get(key) || []), it]); }
        for (const part of areas.values()) { const m = own(new T.InstancedMesh(geo, mat, part.length)); part.forEach(([mm, color], i) => { m.setMatrixAt(i, mm); if (color) m.setColorAt(i, C(color)); }); m.castShadow = cast; m.receiveShadow = take; m.computeBoundingSphere(); scene.add(m); }
      };
      const lam = (o) => own(new T.MeshLambertMaterial(o)), roll = dice(77);
      garden = MuseumGarden.grow(T, { own, paint, tex, clock }); const { mats, trees } = garden;

      // 空
      dome = { top: { value: C('#fff') }, mid: { value: C('#fff') }, low: { value: C('#fff') } };
      const sky = new T.Mesh(own(new T.SphereGeometry(600, 32, 20)), own(new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms: dome, vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'uniform vec3 top, mid, low; varying vec3 d; void main(){ float t = normalize(d).y; gl_FragColor = vec4(t < .22 ? mix(low, mid, smoothstep(-.06, .22, t)) : mix(mid, top, smoothstep(.16, .85, t)), 1.); \n#include <colorspace_fragment>\n }' })));
      sky.renderOrder = -10; scene.add(sky);
      const dots = []; for (let i = 0; i < 700; i++) { const a = roll() * 7, y = 0.08 + roll() * 0.92, r = Math.sqrt(1 - y * y); dots.push(Math.cos(a) * r * 560, y * 560, Math.sin(a) * r * 560); }
      stars = new T.Points(own(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(dots, 3))), own(new T.PointsMaterial({ color: '#fff', size: 2.2, sizeAttenuation: false, transparent: true, depthWrite: false, fog: false })));
      stars.renderOrder = -9; scene.add(stars);
      const soft = own(tex(glowArt([[0, '#fff'], [0.18, '#ffffffc0'], [0.5, '#ffffff38'], [1, '#ffffff00']])));
      orb = new T.Sprite(own(new T.SpriteMaterial({ map: own(tex(glowArt([[0, '#fff'], [0.3, '#fff'], [0.34, '#ffffff70'], [0.6, '#ffffff22'], [1, '#ffffff00']]))), depthWrite: false, fog: false, transparent: true }))); orb.scale.setScalar(150); orb.renderOrder = -8; scene.add(orb);
      lively.push(() => { for (const o of [sky, stars]) o.position.copy(cam.position); });

      // 光
      hemi = new T.HemisphereLight('#fff', '#fff', 1); sun = new T.DirectionalLight('#fff', 1); sunAim = sun.target; scene.add(hemi, sun, sunAim);
      sun.castShadow = true; sun.shadow.mapSize.setScalar(coarse ? 1024 : 2048); Object.assign(sun.shadow.camera, { left: -27, right: 27, top: 27, bottom: -27, near: 1, far: 110 }); sun.shadow.normalBias = 0.04; sun.shadow.bias = -0.0006;

      // 雲の海
      const sea = own(tex(cloudArt(), { wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping }));
      seas = [[-27, 5, 1], [-22, 3.4, 0.75]].map(([y, rep, op], i) => { const t = own(sea.clone()); t.repeat.setScalar(rep); const m = new T.Mesh(own(new T.PlaneGeometry(1100, 1100)), own(new T.MeshBasicMaterial({ map: t, transparent: true, opacity: op, depthWrite: false }))); m.rotation.x = -Math.PI / 2; m.position.y = y; m.renderOrder = -7 + i; scene.add(m); lively.push((_, time) => { m.position.x = cam.position.x; m.position.z = cam.position.z; t.offset.set(cam.position.x / 1100 * rep + time * 0.0011 * (i + 1), -cam.position.z / 1100 * rep + time * 0.0006); }); return m; });
      const puff = own(tex(puffArt()));
      puffs = own(new T.SpriteMaterial({ map: puff, transparent: true, depthWrite: false, opacity: 0.9 }));
      const reach = Math.max(...p.halls.map((r) => Math.hypot(r.x, r.z))) + 60;
      for (let i = 0; i < Math.min(90, 26 + p.halls.length * 4); i++) { // 島のまわりに浮かぶ雲
        const s = new T.Sprite(puffs), a = roll() * 7, d = Math.sqrt(roll()) * reach, x = Math.cos(a) * d, z = Math.sin(a) * d, k = 12 + roll() * 20;
        const close = p.halls.some((r) => Math.hypot(x - r.x, z - r.z) < r.r + k * 0.6);
        s.position.set(x, close ? -13 - roll() * 5 : -10 + roll() * 6 + (roll() < 0.25 ? 26 : 0), z); s.scale.set(k, k / 2, 1); scene.add(s);
        lively.push((_, time) => { s.position.x = x + Math.sin(time * 0.05 + i) * 3; });
      }

      // 島
      const isles = p.halls.map((r) => ({ ...r }));
      for (let i = 0; i < 14; i++) { const a = roll() * 7, d = reach * (0.55 + roll() * 0.6), x = Math.cos(a) * d, z = Math.sin(a) * d, r = 2.4 + roll() * 4; if (p.halls.every((o) => Math.hypot(o.x - x, o.z - z) > o.r + r + 12)) isles.push({ x, z, r, y: -5 + roll() * 16, far: true }); } // 遠くの小さな島
      isles.forEach((r, i) => { r.turn = i * 1.3; });
      many(garden.turf, mats.lawn, isles.map((r) => [at(r.x, r.y - 0.03, r.z, r.turn, r.r, r.far ? 0.7 : 1.15, r.r)]));
      for (const k of [0, 1]) many(garden.bluff[k], mats.rock, isles.filter((_, i) => i % 2 === k).map((r) => [at(r.x, r.y - 0.22, r.z, r.turn, r.r, r.r * (r.plaza ? 0.72 : 1.1 + roll() * 0.3), r.r)]), { cast: false });
      many(garden.ivy(11.5), mats.vine, isles.filter((r) => !r.plaza && !r.far).map((r) => [at(r.x, r.y, r.z, r.turn, r.r / 11.5, 1, r.r / 11.5)]), { cast: false });
      many(garden.ivy(PLAZA.r), mats.vine, [[at(0, 0, 0, isles[0].turn)]], { cast: false });
      const disc = own(new T.CylinderGeometry(1, 1, 0.16, 96));
      many(disc, lam({ color: '#fff' }), p.halls.map((r) => [at(r.x, r.y - 0.075, r.z, 0, r.floor + 0.2, 1, r.floor + 0.2), '#d9cdec']));
      many(own(new T.CircleGeometry(1, 80).rotateX(-Math.PI / 2)), lam({ map: own(tex(floorArt())), color: '#dcd3e6' }), p.halls.filter((r) => !r.plaza).map((r) => [at(r.x, r.y + 0.012, r.z, -(r.exit ?? r.entry), r.floor, 1, r.floor)]), { cast: false });
      many(own(new T.CircleGeometry(PLAZA.floor, 96).rotateX(-Math.PI / 2)), mats.pave, [[at(0, 0.012, 0)]], { cast: false });
      many(own(new T.RingGeometry(0.985, 1, 128).rotateX(-Math.PI / 2)), lam({ color: '#fff' }), [[8.7, '#e3b862'], [9.15, '#b9a6e2'], [20.35, '#e3b862'], [4.7, '#b9a6e2']].map(([k, c], i) => [at(0, 0.02 + i * 0.001, 0, 0, k), c]), { cast: false });

      // 橋：板を1枚ずつ、手すりは細い柱
      const wood = [], rail = [], bars = [], posts = [], lamps = [], under = [];
      for (const b of p.bridges) {
        const A = p.halls[b.a], B = p.halls[b.b], n = b.to - b.from, rise = B.y - A.y, slope = Math.atan2(rise, n), long = Math.hypot(rise, n), ry = Math.atan2(b.dx, b.dz), mid = (b.from + b.to) / 2, ym = (A.y + B.y) / 2;
        const on = (s, side) => [A.x + b.dx * s + b.dz * side, A.z + b.dz * s - b.dx * side], up = (s) => A.y + rise * (s - b.from) / n;
        const planks = Math.round(n / 0.36); for (let i = 0; i < planks; i++) { const s = b.from + n * (i + 0.5) / planks, [x, z] = on(s, 0); wood.push([at(x, up(s) - 0.05, z, ry + (roll() - 0.5) * 0.012, 2.94 + roll() * 0.08, 0.1, n / planks * 0.93, -slope), ['#c9a07c', '#d8b18c', '#bd9270', '#d0a986', '#dcb996'][Math.floor(roll() * 5)]]); }
        for (const side of [-1.3, 0, 1.3]) { const [x, z] = on(mid, side); under.push([at(x, ym - 0.2, z, ry, 0.16, 0.22, long + 0.2, -slope), '#8a6a5e']); }
        for (const side of [-1.45, 1.45]) {
          const [x, z] = on(mid, side); rail.push([at(x, ym + 0.87, z, ry, 0.15, 0.09, long + 0.1, -slope), '#f0c877'], [at(x, ym + 0.1, z, ry, 0.12, 0.08, long, -slope), '#fff6ea']);
          const k = Math.max(2, Math.round(n / 3)), m = k * 5;
          for (let i = 0; i <= m; i++) { const s = b.from + n * i / m, [px, pz] = on(s, side), y = up(s); if (i % 5) { bars.push([at(px, y + 0.12, pz)]); continue; } posts.push([at(px, y + 0.46, pz, ry, 0.2, 1.02, 0.2), '#fffaf4'], [at(px, y + 0.99, pz, ry, 0.27, 0.07, 0.27), '#f0c877']); if (i % 10 === 0) lamps.push([px, y + 1.17, pz]); }
        }
      }
      const cube = own(new T.BoxGeometry(1, 1, 1)), stone = lam({ color: '#fff' });
      many(cube, stone, [...wood, ...rail, ...posts, ...under]); many(garden.baluster, mats.plain, bars);

      // 柱と輪、作品の場所、庭
      const pillars = [], hoops = [], arches = [], stands = [], rims = [], feet = [], beams = [], woods = { oak: [], cherry: [], cypress: [], bush: [], bloom: [] }, stones = [];
      const colorOf = (key) => { const e = ui.elementOf(key || '旅'); return p.by === 'element' ? e.base : p.by === 'rank' ? RIM[key] || '#c9bde6' : ['#ffb7d2', '#ffd9ec', '#ffc9b0', '#fff0c4', '#d9c4ff', '#ffa9bd', '#fbd3f0'][[...(key || '旅')].reduce((t, c) => (t * 31 + c.codePointAt(0)) % 997, 7) % 7]; };
      const GREEN = ['#8fd06a', '#7cc46a', '#a6d873', '#6fbb74'], angle = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
      const plant = (kind, x, y, z, k, color, fat = 1) => woods[kind].push([at(x, y - 0.04, z, roll() * 7, k * fat, k, k * fat), color]);
      for (const r of p.halls) {
        const out = r.ring + 1.3, gates = [r.entry, r.exit].filter((a) => a !== null), side = Math.atan2(SETTING.gate, out), rows = []; r.accent = r.plaza ? '#ffbcd6' : colorOf(r.key); r.gates = gates;
        for (const g of gates) rows.push(g - side, g + side);
        if (r.plaza) for (const g of gates) { const x = Math.cos(g) * out, z = Math.sin(g) * out; beams.push([at(x, 5.36, z, -g, 0.62, 0.3, SETTING.gate * 2 + 1.1), '#fffaf6'], [at(x, 5.55, z, -g, 0.78, 0.1, SETTING.gate * 2 + 1.4), '#f0c877']); } else {
          const cut = [...r.works.map((w) => w.a), ...gates].map((a) => ((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)).sort((a, b) => a - b);
          cut.forEach((a, i) => { const b = i + 1 < cut.length ? cut[i + 1] : cut[0] + Math.PI * 2, m = (a + b) / 2; if (rows.every((g) => angle(g, m) * out > 1.1)) rows.push(m); }); // 作品と作品の間
          hoops.push([at(r.x, r.y, r.z, 0, out, 1, out), '#fffaf6']);
        }
        for (const a of rows) { const x = r.x + Math.cos(a) * out, z = r.z + Math.sin(a) * out; pillars.push([at(x, r.y, z, -a)]); lamps.push([x - Math.cos(a) * 0.42, r.y + 4.3, z - Math.sin(a) * 0.42]); }
        for (const w of r.works) {
          const fx = -Math.cos(w.a), fz = -Math.sin(w.a), ry = Math.atan2(fx, fz), up = w.place ? [0.75, 0.25, 0][w.place - 1] : 0; w.ry = ry; w.up = up; w.fx = fx; w.fz = fz;
          if (w.place !== 1) arches.push([at(w.x - fx * 0.95, w.y, w.z - fz * 0.95, ry)]);
          stands.push([at(w.x, w.y, w.z, ry, 1, (STAND + up) / 0.5, 1)]); rims.push([at(w.x, w.y + STAND + up - 0.035, w.z, ry), w.place ? ['#f2b544', '#c9cbe0', '#d69a6a'][w.place - 1] : RIM[w.c.rank] || RIM.E]);
          if (!w.place) feet.push([at(w.x + fx * 0.75 - fz * 1.58, w.y + 0.45, w.z + fz * 0.75 + fx * 1.58, ry), '#8f86d6']);
        }
        // 木は奥、低い木と花は手前に。橋・滝・望遠鏡の前はあける
        const sit0 = r.plaza && places.find((q) => q.seat), open = (x, z) => { if (!sit0) return true; const u = x - sit0.seat.x, v = z - sit0.seat.z; return -(u * sit0.fx + v * sit0.fz) < 0 || Math.abs(u * sit0.fz - v * sit0.fx) > 3.6; }; // 席の前は、木を植えず雲を見せる
        const clear = (a, d) => gates.every((g) => angle(g, a) * d > 2.7) && (!r.plaza || (angle(places.find((q) => q.key === 'deck').a, a) > 0.42 && [100, -98].every((q) => angle(r.exit + q * Math.PI / 180, a) * d > 1.9)));
        const n = Math.round(r.r * (r.plaza ? 1.5 : 1.35)), room = r.r * 0.955 - r.floor;
        for (let i = 0; i < n; i++) {
          const a = (i + roll() * 0.5) / n * Math.PI * 2, d = r.floor + room * (0.5 + roll() * 0.22), x = r.x + Math.cos(a) * d, z = r.z + Math.sin(a) * d; if (!clear(a, d) || !open(x, z)) continue;
          const t = (i + r.i) % 4, k = (r.plaza ? 1.25 : 1) * (0.85 + roll() * 0.4);
          if (t === 0) plant('cherry', x, r.y, z, k, r.accent); else if (t === 2) plant('oak', x, r.y, z, k * 0.95, GREEN[Math.floor(roll() * 4)]); else if (t === 3) plant('cypress', x, r.y, z, k * 1.05, roll() < 0.5 ? '#6db080' : '#7fbf86'); else for (let j = 0; j < 2; j++) plant('bush', x + (roll() - 0.5) * 1.6, r.y, z + (roll() - 0.5) * 1.6, k * 0.9, GREEN[j]);
        }
        const m = Math.round(r.floor * (r.plaza ? 4.4 : 3.2)); // 床のふちの生けがき
        for (let i = 0; i < m; i++) { const a = i / m * Math.PI * 2 + roll() * 0.05, d = r.floor + 0.62 + roll() * 0.22; if (!clear(a, d) || roll() < 0.12) continue; const x = r.x + Math.cos(a) * d, z = r.z + Math.sin(a) * d; if (roll() < 0.36) plant('bloom', x, r.y, z, 0.62 + roll() * 0.3, [r.accent, '#ffffff', '#ffe39a', r.accent][Math.floor(roll() * 4)]); else plant('bush', x, r.y, z, 0.6 + roll() * 0.3, GREEN[Math.floor(roll() * 4)]); }
        for (let i = 0; i < r.r * 1.6; i++) { const a = roll() * 7, d = r.floor + 0.5 + roll() * (room - 0.6); if (clear(a, d)) stones.push([at(r.x + Math.cos(a) * d, r.y + 0.02, r.z + Math.sin(a) * d, roll() * 7, 0.08 + roll() ** 3 * 0.42)]); }
      }
      for (const r of isles.filter((r) => r.far)) { for (let i = 0; i < 4; i++) { const a = i * 1.7, q = r.r * (0.2 + i * 0.14); plant(['oak', 'cherry', 'cypress', 'oak'][i], r.x + Math.cos(a) * q, r.y, r.z + Math.sin(a) * q, 0.7 + r.r * 0.12, ['#8fd06a', '#ffc4da', '#74b684', '#a6d873'][i]); } }
      many(garden.column, mats.plain, pillars); many(garden.frieze, stone, hoops); many(cube, stone, beams); many(garden.alcove, mats.plain, arches); many(garden.plinth, mats.plain, stands); many(garden.rim, stone, rims); many(own(new T.CylinderGeometry(0.045, 0.06, 0.95, 10)), stone, feet); many(garden.pebble, mats.plain, stones);
      for (const [kind, items] of Object.entries(woods)) { if (trees[kind].trunk) many(trees[kind].trunk, mats.plain, items.map(([mm]) => [mm])); many(trees[kind].crown, trees[kind].mat, items); }

      // 広場の街灯とベンチ、滝
      const lampPost = garden.fuse([[garden.lathe([[0.2, 0], [0.2, 0.1], [0.1, 0.2], [0.05, 0.5], [0.045, 2.7], [0.1, 2.76], [0.02, 2.86]], 14), '#7f77cc'], [new T.TorusGeometry(0.2, 0.022, 6, 24), '#f0c877', at(0, 3.02, 0)], [new T.ConeGeometry(0.2, 0.16, 18), '#7f77cc', at(0, 3.32, 0)]]);
      const bench = garden.fuse([...[-0.17, 0, 0.17].map((z) => [new T.BoxGeometry(1.7, 0.05, 0.14), '#d0a47e', at(0, 0.46, z)]), ...[0.64, 0.82].map((y, i) => [new T.BoxGeometry(1.7, 0.13, 0.045), '#d9b08a', at(0, y, -0.27 - i * 0.05, 0, 1, 1, 1, -0.2)]), ...[-0.72, 0.72].flatMap((x) => [[new T.BoxGeometry(0.07, 0.46, 0.5), '#7f77cc', at(x, 0.23, 0)], [new T.BoxGeometry(0.06, 0.5, 0.05), '#7f77cc', at(x, 0.68, -0.32, 0, 1, 1, 1, -0.2)], [new T.TorusGeometry(0.16, 0.03, 6, 16, Math.PI), '#f0c877', at(x, 0.6, 0.02, Math.PI / 2)]])]);
      const around = (list, d) => list.map((q) => { const a = p.halls[0].exit === null ? q : p.halls[0].exit + q * Math.PI / 180; return [a, Math.cos(a) * d, Math.sin(a) * d]; });
      many(lampPost, mats.plain, around([14, -14, 50, -50, 113, -110, 142, -142, 168, -168], 19.9).map(([, x, z]) => { lamps.push([x, 3.03, z]); return [at(x, 0, z)]; }));
      many(bench, mats.plain, around([22, -22, 32, -32, 107, -105], 19.8).map(([a, x, z]) => [at(x, 0, z, Math.atan2(-Math.cos(a), -Math.sin(a)))]));
      const fallArt = own(tex(paint(256, 512, (g) => { g.fillStyle = '#a9ddf6b0'; g.fillRect(0, 0, 256, 512); const q = dice(12); for (let i = 0; i < 260; i++) { const x = q() * 256, y = q() * 512, l = 60 + q() * 190; for (const dy of [-512, 0]) { const s = g.createLinearGradient(0, y + dy, 0, y + dy + l); s.addColorStop(0, '#ffffff00'); s.addColorStop(0.5, q() < 0.65 ? '#ffffffb0' : '#7fc0ea90'); s.addColorStop(1, '#ffffff00'); g.fillStyle = s; g.fillRect(x, y + dy, 1.5 + q() * 6, l); } } }), { wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping }));
      const sheet = own(new T.PlaneGeometry(1.9, 1, 8, 40)), sp = sheet.attributes.position, fade = []; for (let i = 0; i < sp.count; i++) { const t = 0.5 - sp.getY(i), x = sp.getX(i); sp.setXYZ(i, x * (1 + t * 0.7), -Math.max(0, t - 0.05) * 25, 0.3 + Math.min(1, t * 7) ** 0.6 * 0.75 + Math.sin(x * 3) * 0.08); fade.push(1, 1, 1, Math.min(1, (1 - t) * 1.8)); }
      sheet.setAttribute('color', new T.Float32BufferAttribute(fade, 4)); sheet.computeVertexNormals(); const fallMat = own(new T.MeshBasicMaterial({ map: fallArt, transparent: true, vertexColors: true, side: T.DoubleSide, depthWrite: false })), brook = own(tex(paint(8, 8, (g) => { g.fillStyle = '#8fd0f0'; g.fillRect(0, 0, 8, 8); })));
      for (const [a] of around([100, -98], 1)) {
        const rim = PLAZA.r * 1.0, g = new T.Group(); g.rotation.y = Math.atan2(Math.cos(a), Math.sin(a)); g.position.set(Math.cos(a) * rim, 0, Math.sin(a) * rim); scene.add(g);
        const m = new T.Mesh(sheet, fallMat); m.position.y = 0.05; m.renderOrder = 1; g.add(m); const l = rim - PLAZA.floor + 0.45, w = new T.Mesh(own(new T.PlaneGeometry(1.8, l).rotateX(-Math.PI / 2)), own(new T.MeshLambertMaterial({ map: brook }))); w.position.set(0, 0.06, -l / 2 + 0.4); g.add(w);
        many(garden.pebble, mats.plain, Array.from({ length: 26 }, (_, i) => { const s = i % 2 ? 1 : -1, d = PLAZA.floor + 0.4 + (i / 26) * (l - 0.7), q = s * (0.98 + roll() * 0.2); return [at(Math.cos(a) * d + Math.sin(a) * q, 0.05, Math.sin(a) * d - Math.cos(a) * q, roll() * 7, 0.2 + roll() * 0.16)]; }));
        const mist = new T.Sprite(own(new T.SpriteMaterial({ map: puff, transparent: true, opacity: 0.8, depthWrite: false }))); mist.position.set(0, -22, 2); mist.scale.set(17, 9, 1); g.add(mist);
      }
      lively.push((_, time) => { clock.value = time; fallArt.offset.y = time * 0.55; });
      lampMat = new T.MeshBasicMaterial({ color: '#fff' }); own(lampMat); many(own(new T.SphereGeometry(0.13, 14, 10)), lampMat, lamps.map(([x, y, z]) => [at(x, y, z)]), { cast: false, take: false });
      lampGlow = own(new T.PointsMaterial({ map: soft, color: '#ffd98a', size: 1.9, transparent: true, depthWrite: false, blending: T.AdditiveBlending })); scene.add(new T.Points(own(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(lamps.flat(), 3))), lampGlow));

      // 看板。門ごとに、外から見る名前と、中から見る行き先
      for (const r of p.halls) for (const [g, name, small, to] of [[r.entry, r.name, '', 0], r.i && [r.entry, p.halls[r.i - 1].name, '← 前の展示室', 1], r.exit !== null && [r.exit, p.halls[r.i + 1]?.name, '次の展示室 →', 1]].filter(Boolean)) {
        const board = new T.Mesh(own(new T.PlaneGeometry(4.2, 0.79)), own(new T.MeshBasicMaterial({ map: own(tex(signArt(r.i || to ? name : '天空ミュージアム', small))), transparent: true, alphaTest: 0.4 }))), d = r.ring + 1.3 + (to ? -0.12 : 0.12);
        board.position.set(r.x + Math.cos(g) * d, r.y + 4.62, r.z + Math.sin(g) * d); board.rotation.y = Math.atan2(Math.cos(g), Math.sin(g)) + (to ? Math.PI : 0); scene.add(board);
      }
      // 広場の上に浮かぶ月
      const moon = new T.Mesh(own(new T.SphereGeometry(1.5, 40, 28)), own(new T.MeshBasicMaterial({ color: '#fff0bd' }))), halo = new T.Sprite(own(new T.SpriteMaterial({ map: soft, color: '#ffe19a', transparent: true, depthWrite: false, opacity: 0.75 }))), band = new T.Mesh(own(new T.TorusGeometry(2.35, 0.05, 10, 80)), own(lam({ color: '#f2b544' })));
      halo.scale.setScalar(9); const mobile = new T.Group(); mobile.add(moon, halo, band); mobile.position.set(0, 10.5, 0); scene.add(mobile);
      lively.push((_, time) => { mobile.position.y = 10.5 + Math.sin(time * 0.5) * 0.25; band.rotation.set(1.2 + Math.sin(time * 0.3) * 0.15, time * 0.25, 0); });
      // 鳥
      const wing = own(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute([0, 0, 0.35, 0, 0, -0.3, 1.25, 0.05, -0.35], 3))); wing.computeVertexNormals(); const white = own(new T.MeshBasicMaterial({ color: '#fff', side: T.DoubleSide }));
      for (let i = 0; i < 9; i++) {
        const bird = new T.Group(), L = new T.Mesh(wing, white), Rr = new T.Mesh(wing, white); Rr.scale.x = -1; bird.add(L, Rr); bird.scale.setScalar(0.8 + roll() * 0.5); scene.add(bird);
        const r = p.halls[i % p.halls.length], d = r.r + 9 + roll() * 16, y = r.y + 9 + roll() * 9, v = 0.13 + roll() * 0.07, a0 = i * 0.4;
        lively.push((_, time) => { const a = a0 + time * v; bird.position.set(r.x + Math.cos(a) * d, y + Math.sin(time * 0.7 + i) * 0.8, r.z + Math.sin(a) * d); bird.rotation.set(0, -a, -0.2, 'YXZ'); const f = Math.sin(time * 7 + i) * (Math.sin(time * 0.6 + i * 2) > -0.2 ? 0.55 : 0.08) + 0.15; L.rotation.z = f; Rr.rotation.z = -f; });
      }
      // 属性の光のつぶ
      const N = 150, mp = new T.BufferGeometry(); mp.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(N * 3).fill(-999), 3)); mp.setAttribute('color', new T.Float32BufferAttribute(new Float32Array(N * 3), 3)); own(mp);
      motes = { n: N, geo: mp, hall: -1, seed: Array.from({ length: N }, () => [roll(), roll(), roll(), roll()]) }; const mm = new T.Points(mp, own(new T.PointsMaterial({ map: soft, size: 0.2, vertexColors: true, transparent: true, depthWrite: false }))); mm.frustumCulled = false; scene.add(mm);
      // 行き先の印
      ring = new T.Mesh(own(new T.RingGeometry(0.3, 0.42, 40).rotateX(-Math.PI / 2)), own(new T.MeshBasicMaterial({ color: '#cf3679', transparent: true, opacity: 0.8, depthWrite: false }))); ring.visible = false; scene.add(ring);
      shared = { plane: own(new T.PlaneGeometry(1, 1)), dark: own(new T.MeshBasicMaterial({ map: own(tex(glowArt([[0, '#1d184099'], [0.5, '#1d184055'], [1, '#1d184000']]))), transparent: true, depthWrite: false })), post: lam({ color: '#fff' }), moons: new Map(), soft };
      shared.shade = shared.plane;
      spots = MuseumSpots.open({ T, own, paint, tex, scene, garden, p, ui, save, signArt, puppet, lively, FAMILY, soft, calm, chart: () => chart(true), sit, seated: () => !!seat, visit: visitWork, visitChar: (c) => { const w = all.find((q) => q.c === c); if (w) visitWork(w); }, scope, shoot, redraw, dead: () => dead });
    }
    // 展示室の芝生と花。近い部屋の分だけ植える
    function sow(r, group, trash) {
      const roll = dice(r.i * 97 + 13), M4 = new T.Matrix4(), Q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), room = r.r * 0.95 - r.floor - 0.35, area = Math.PI * ((r.r * 0.95) ** 2 - (r.floor + 0.35) ** 2), c = new T.Color();
      const strips = [...r.gates.map((a) => [a, 1.75]), ...(r.plaza ? [100, -98].map((q) => [r.exit + q * Math.PI / 180, 1.25]) : [])], bare = (a, d) => strips.some(([q, w]) => Math.cos(a - q) > 0 && Math.abs(Math.sin(a - q)) * d < w); // 橋と小川の上には生やさない
      const bed = (geo, mat, n, size, color) => { const m = new T.InstancedMesh(geo, mat, n); for (let i = 0; i < n; i++) { let a, d; do { a = roll() * Math.PI * 2; d = r.floor + 0.35 + Math.sqrt(roll()) * room; } while (bare(a, d)); const k = size * (0.75 + roll() * 0.6); m.setMatrixAt(i, M4.compose(new T.Vector3(r.x + Math.cos(a) * d, r.y - 0.03, r.z + Math.sin(a) * d), Q.setFromAxisAngle(up, roll() * 7), new T.Vector3(k, k, k))); m.setColorAt(i, c.set(color(roll))); } m.receiveShadow = true; m.frustumCulled = false; group.add(m); trash.push(m); return m; };
      r.grass = bed(garden.tuft, garden.mats.grass, Math.round(area * (coarse ? 6 : 13)), 1.15, (q) => ['#8fd06a', '#7fc562', '#a3da78', '#93cf74'][Math.floor(q() * 4)]);
      r.grass.visible = slow.level < 2;
      bed(garden.flower, garden.mats.grass, Math.round(area * (coarse ? 0.8 : 1.3)), 1.15, (q) => [r.accent, '#ffffff', '#ffe08a', '#c9b6ff', r.accent][Math.floor(q() * 5)]);
    }
    // 立ち絵を1枚立てる。walk = 歩く来館者
    function puppet(c, o) {
      const keep = o.keep || own, g = new T.Group(), mat = keep(new T.MeshBasicMaterial({ transparent: true, alphaTest: 0.08, side: T.DoubleSide })), fig = new T.Mesh(shared.plane, mat); g.position.set(o.x, o.y, o.z); g.rotation.y = o.ry; (o.group || scene).add(g); g.add(fig); fig.visible = false; fig.renderOrder = 2; fig.castShadow = true;
      if (o.shade) { const m = new T.Mesh(shared.shade, shared.dark); m.rotation.x = -Math.PI / 2; m.position.y = 0.035; m.scale.set(o.wide * 0.6, o.wide * 0.36, 1); g.add(m); }
      const it = { c, g, fig, o, fly: !o.still && !o.walk && c.elements.includes('飛') ? 0.14 * o.tall / TALL : 0, hop: 0, h: 1, wd: 1, gone: false, big: false, step: 0, phase: c.id * 1.7 };
      it.set = (img, big) => {
        if (it.gone || (it.big && !big)) return;
        const t = keep(new T.Texture(img)); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true;
        const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height, k = Math.min(o.tall / ih, o.wide / iw); it.h = ih * k; it.wd = iw * k;
        if (mat.map) mat.map.dispose(); mat.map = t; mat.needsUpdate = true; it.big = big; fig.visible = true; it.base = o.chest ? Math.max(0, o.chest - it.h * 0.42) : 0;
      };
      picture(ui.artTries(c, 'thumb')).then((img) => it.set(img, false));
      it.sharpen = () => { if (it.asked || o.still || o.walk) return; it.asked = true; picture(ui.artTries(c)).then((img) => it.set(img, true)); };
      it.move = (x, z, step) => { g.position.x = x; g.position.z = z; it.step = step; };
      it.drop = () => { it.gone = true; puppets.delete(it); g.removeFromParent(); };
      puppets.add(it); return it;
    }

    // ---- 作品。近い展示室の分だけ出す ----
    async function picture(srcs) {
      for (const src of srcs) try { const img = new Image(); img.crossOrigin = 'anonymous'; img.src = src; await img.decode(); return img; } catch { /* つぎの置き場所をためす */ }
      return paint(400, 560, (g) => { g.fillStyle = '#ffffffd9'; g.font = `900 380px ${FAMILY}`; g.textAlign = 'center'; g.fillText('？', 200, 430); });
    }
    function hangWork(w, group, trash) {
      const keep = (x) => { trash.push(x); return x; }, c = w.c, [e1, e2] = [c.elements[0], c.elements[1] || c.elements[0]].map((e) => ui.elementOf(e || '').base), g = new T.Group();
      const hex = (v) => { const x = document.createElement('canvas').getContext('2d'); x.fillStyle = v; return x.fillStyle; };
      g.position.set(w.x, w.y, w.z); g.rotation.y = w.ry; group.add(g);
      const key = e1 + e2; if (!shared.moons.has(key)) shared.moons.set(key, own(new T.MeshBasicMaterial({ map: own(tex(moonArt(hex(e1), hex(e2)))), transparent: true, depthWrite: false })));
      const flat = (mat, sx, sy, x, y, z) => { const m = new T.Mesh(shared.plane, mat); m.scale.set(sx, sy, 1); m.position.set(x, y, z); g.add(m); return m; };
      const base = STAND + w.up;
      { const m = flat(shared.moons.get(key), 3.05, 3.05, 0, base + 1.55, w.place === 1 ? -0.5 : -0.84); m.renderOrder = 1; if (w.place === 1) { const back = flat(shared.moons.get(key), 3.05, 3.05, 0, base + 1.55, -0.52); back.rotation.y = Math.PI; } }
      const shade = flat(shared.dark, 1.7, 1.1, 0, base + 0.03, 0); shade.rotation.x = -Math.PI / 2;
      flat(keep(new T.MeshBasicMaterial({ map: keep(tex(plateArt(c))), transparent: true })), 1.24, 0.284, 0, 0.25 + w.up * 0.4, 1.07);
      if (!w.place) { const b = new T.Mesh(keep(new T.BoxGeometry(1.12, 0.79, 0.04)), [0, 1, 2, 3, 4, 5].map((i) => (i === 4 ? keep(new T.MeshBasicMaterial({ map: keep(tex(boardArt(c))) })) : shared.post))); b.position.set(-1.58, 1.06, 0.78); b.rotation.set(-0.62, 0.32, 0, 'YXZ'); b.castShadow = true; g.add(b); }
      const it = puppet(c, { x: w.x, y: w.y + base, z: w.z, ry: w.ry, tall: TALL, wide: WIDE, keep, group }); it.w = w;
      return it;
    }
    function stream() {
      const want = new Set(p.halls.filter((r) => Math.hypot(r.x - me.x, r.z - me.z) < 62).map((r) => r.i));
      for (const [i, r] of rooms) if (!want.has(i) && Math.hypot(p.halls[i].x - me.x, p.halls[i].z - me.z) > 74) { r.items.forEach((x) => x.drop()); scene.remove(r.group); r.trash.forEach((x) => x.dispose()); rooms.delete(i); }
      for (const i of want) if (!rooms.has(i)) { const group = new T.Group(), trash = []; scene.add(group); sow(p.halls[i], group, trash); rooms.set(i, { group, trash, items: p.halls[i].works.map((w) => hangWork(w, group, trash)) }); return; } // 1コマに1部屋ずつ
    }
    function sparkle(dt, time) {
      const i = nearest(p, me.x, me.z), works = p.halls[i].works, pos = motes.geo.attributes.position, col = motes.geo.attributes.color;
      if (motes.hall !== i) { motes.hall = i; const c = new T.Color(); for (let k = 0; k < motes.n; k++) { const w = works[k % works.length], e = w && (k % 3 === 2 ? w.c.aura || w.c.elements[1] : w.c.elements[0]) || (w && w.c.elements[0]); c.set(e ? MOTE[e] || ui.elementOf(e).base : '#fff'); col.setXYZ(k, c.r, c.g, c.b); } col.needsUpdate = true; }
      if (!works.length) return;
      for (let k = 0; k < motes.n; k++) { const w = works[k % works.length], [a, b, c, d] = motes.seed[k], t = (time * (0.05 + b * 0.06) + a) % 1, down = w.c.elements[0] === '氷' || w.c.aura === '聖夜', s = (c - 0.5) * 3 + Math.sin(time * 0.8 + a * 40) * 0.15, f = -0.5 + d * 1.5; pos.setXYZ(k, w.x + w.fx * f + w.fz * s, w.y + 0.5 + (down ? 1 - t : t) * 3.6, w.z + w.fz * f - w.fx * s); }
      pos.needsUpdate = true;
    }

    // ---- 空の色 ----
    const HUES = ['top', 'mid', 'low', 'fog', 'sun', 'up', 'down', 'cloud', 'orb'], NUMS = ['power', 'fill', 'stars', 'lamp'];
    function paintSky(k) { // k = 1 ならすぐ変える
      const to = SKIES[mix.key];
      for (const n of HUES) { const c = new T.Color(to[n]); mix[n] = mix[n] ? mix[n].lerp(c, k) : c; }
      for (const n of NUMS) mix[n] = mix[n] === undefined ? to[n] : mix[n] + (to[n] - mix[n]) * k;
      mix.from = (mix.from || new T.Vector3(...to.from)).lerp(new T.Vector3(...to.from), k);
      dome.top.value.copy(mix.top); dome.mid.value.copy(mix.mid); dome.low.value.copy(mix.low); scene.fog.color.copy(mix.fog); hemi.color.copy(mix.up); hemi.groundColor.copy(mix.down); hemi.intensity = mix.fill; sun.color.copy(mix.sun); sun.intensity = mix.power;
      stars.material.opacity = mix.stars; seas.forEach((m) => m.material.color.copy(mix.cloud)); puffs.color.copy(mix.cloud); orb.material.color.copy(mix.orb); lampGlow.opacity = mix.lamp * 0.8; lampMat.color.set('#fff3cf').lerp(new T.Color('#ffe08a'), mix.lamp);
    }

    // ---- 動く ----
    const turnTo = (a, b, k) => { const d = Math.atan2(Math.sin(b - a), Math.cos(b - a)); return a + d * k; };
    let slow = { n: 0, t: 0, level: 0 }, checked = 0, view0 = 52;
    function frame(ms) {
      raf = requestAnimationFrame(frame);
      const real = (ms - last) / 1000 || 0, dt = Math.min(0.05, real); last = ms; now += dt;
      move(dt); stream(); sparkle(dt, calm ? 0 : now); paintSky(Math.min(1, dt * 2.2));
      for (const f of lively) f(dt, calm ? 0 : now);
      for (const it of puppets) { // 立ち絵は、見ている人のほうへ少し向く
        const { g, o } = it, dx = cam.position.x - g.position.x, dz = cam.position.z - g.position.z, near = Math.hypot(dx, dz), a = Math.atan2(dx, dz) - g.rotation.y, turn = Math.atan2(Math.sin(a), Math.cos(a));
        if (o.walk) it.fig.rotation.y = turn; else if (!o.still) it.fig.rotation.y += (Math.max(-0.5, Math.min(0.5, turn)) - it.fig.rotation.y) * Math.min(1, dt * 4);
        if (near < 10) it.sharpen();
        it.hop = Math.max(0, it.hop - dt * 1.6); const t = calm || o.still ? 0 : now * 1.5 + it.phase, b = 1 + Math.sin(t) * 0.008, jump = Math.sin(it.hop * Math.PI) * 0.09 * o.tall + (it.step && !calm ? Math.abs(Math.sin(now * 5.5 + it.phase)) * 0.09 : 0);
        it.fig.scale.set(it.wd / b, it.h * b, 1); it.fig.position.y = it.fly * (1 + Math.sin(t * 0.8) * 0.45) + jump + it.base + it.h * b / 2; if (o.walk) it.fig.rotation.z = it.step && !calm ? Math.sin(now * 5.5 + it.phase) * 0.05 : 0;
      }
      const want = lens || view0; if (Math.abs(cam.fov - want) > 0.05) { cam.fov += (want - cam.fov) * (calm ? 1 : Math.min(1, dt * 7)); cam.updateProjectionMatrix(); }
      if (lens) { const b = spots.spy(cam, dt); $('span', glass).textContent = b ? `${b.name}を見つけた！` : $('span', glass).textContent; if (b) { peek(); clearTimeout(scope.t); scope.t = setTimeout(() => { $('span', glass).textContent = spots.found() === spots.beasts.length ? 'ぜんぶ見つけた！' : 'さがしています'; }, 2600); } }
      sun.position.set(me.x + mix.from.x * 50, me.y + mix.from.y * 50, me.z + mix.from.z * 50); sunAim.position.set(me.x, me.y, me.z); orb.position.copy(cam.position).addScaledVector(mix.from.clone().normalize(), 520);
      R.render(scene, cam);
      if (!document.hidden && real < 0.5 && now > 2) { // 重い機械では、少しずつ軽くする
        slow.n++; slow.t += real;
        if (slow.n >= 50) { if (slow.t / slow.n > 0.03 && slow.level < 3) { slow.level++; if (slow.level === 2) { sun.castShadow = false; for (const i of rooms.keys()) if (p.halls[i].grass) p.halls[i].grass.visible = false; } else R.setPixelRatio(R.getPixelRatio() * 0.72); fit(); } slow.n = slow.t = 0; }
      }
    }
    function move(dt) {
      const k = (...c) => c.some((x) => keysOn.has(x));
      const go = (k('KeyW', 'ArrowUp') ? 1 : 0) - (k('KeyS', 'ArrowDown') ? 1 : 0) - push.y, side = (k('KeyD') ? 1 : 0) - (k('KeyA') ? 1 : 0) + push.x, spin = (k('ArrowLeft', 'KeyQ') ? 1 : 0) - (k('ArrowRight', 'KeyE') ? 1 : 0);
      if (lens) { me.yaw += (spin - side) * dt * 0.02 * cam.fov; me.pitch = Math.max(-0.5, Math.min(1.1, me.pitch + go * dt * 0.02 * cam.fov)); low = 0; stand(dt); return; }
      if (go || side || spin) { if (touring) tour(false); walk = null; ring.visible = false; focus = null; seat = null; }
      low += ((seat && !walk ? 0.5 : 0) - low) * (calm ? 1 : Math.min(1, dt * 3));
      if (walk) {
        walk.t = Math.min(1, walk.t + dt / walk.time);
        const e = smooth(walk.t), s = e * walk.len, q = spotOn(walk.pts, s), ahead = spotOn(walk.pts, Math.min(walk.len, s + 2.5));
        me.x = q.x; me.z = q.z; me.sway += dt * 8;
        const end = smooth((e - (walk.len > 9 ? 0.72 : 0.15)) / (walk.len > 9 ? 0.28 : 0.85));
        if (walk.yaw !== undefined && end > 0) { me.yaw = turnTo(me.yaw, walk.yaw, Math.min(1, end * end * 0.5 + (walk.t >= 1 ? 1 : 0) + dt * 5 * end)); me.pitch += (walk.pitch - me.pitch) * Math.min(1, end * 0.4); }
        else if (walk.len - s > 1.5) { me.yaw = turnTo(me.yaw, Math.atan2(-(ahead.x - q.x), -(ahead.z - q.z)), Math.min(1, dt * 3.4)); me.pitch += (0 - me.pitch) * Math.min(1, dt * 2); }
        if (walk.t >= 1) { walk = null; ring.visible = false; arrive(); }
      } else if (go || side || spin) {
        me.yaw += spin * dt * 1.7;
        const n = Math.max(1, Math.hypot(go, side)), v = (keysOn.has('ShiftLeft') || keysOn.has('ShiftRight') ? 8.5 : 4.8) * dt / n, dx = (-Math.sin(me.yaw) * go + Math.cos(me.yaw) * side) * v, dz = (-Math.cos(me.yaw) * go - Math.sin(me.yaw) * side) * v;
        const h0 = p.halls[nearest(p, me.x, me.z)]; // 台にぶつかったら、横へすべる
        if (floor(p, me.x + dx, me.z + dz) !== null) { me.x += dx; me.z += dz; }
        else if (floor(p, me.x + dx, me.z) !== null) me.x += dx; else if (floor(p, me.x, me.z + dz) !== null) me.z += dz;
        else if (floor(p, me.x, me.z) === null) { const a = Math.atan2(h0.z - me.z, h0.x - me.x); me.x += Math.cos(a) * 3 * dt; me.z += Math.sin(a) * 3 * dt; } // はずれたら、まん中へもどす
        if (go || side) me.sway += dt * 9;
      }
      stand(dt);
    }
    function stand(dt) {
      const y = floor(p, me.x, me.z) ?? floor(p, me.x, me.z, true); if (y !== null) me.y += (y - me.y) * Math.min(1, dt * 9);
      if (!focus && !walk && !lens && (checked += dt) > 0.15) { // 近づいた作品の解説を出す
        checked = 0; let hit = null, bestD = 4.6;
        const room = p.halls[nearest(p, me.x, me.z)]; for (const w of [...room.works, ...room.spots]) { const dx = w.x - me.x, dz = w.z - me.z, d = Math.hypot(dx, dz), off = Math.abs(Math.atan2(Math.sin(Math.atan2(-dx, -dz) - me.yaw), Math.cos(Math.atan2(-dx, -dz) - me.yaw))); if (off < (w === shown ? 0.75 : 0.5) && d - (w.spot ? w.look - 3.4 : w.place === 1 ? 3.4 : 0) < bestD + (w === shown ? 0.6 : 0)) { hit = w; bestD = d - (w.spot ? w.look - 3.4 : w.place === 1 ? 3.4 : 0); } }
        show(hit); if (hit && !hit.place) mark(hit);
      }
      if (touring && !walk && shown && (wait -= dt) <= 0) { if (order < all.length - 1) step(1); else { tour(false); toast('見学はここまでです'); } }
      const r = p.halls[nearest(p, me.x, me.z)]; if (place.textContent !== r.name) place.textContent = r.name;
      // 解説に重ならないよう、絵を横（スマホは上）へよせる
      const wide = innerWidth > 760, W = canvas.clientWidth, H = canvas.clientHeight, on = focus && !walk && shown && !lens;
      const tx = on && wide ? Math.min(190, W * 0.125) : 0, ty = on && !wide ? H * 0.19 : 0, q = calm ? 1 : Math.min(1, dt * 4); shift.x += (tx - shift.x) * q; shift.y += (ty - shift.y) * q;
      if (Math.abs(shift.x) + Math.abs(shift.y) > 0.5) cam.setViewOffset(W, H, shift.x, shift.y, W, H); else if (cam.view) cam.clearViewOffset();
      cam.position.set(me.x, me.y + EYE - low + (calm ? 0 : Math.sin(me.sway) * 0.018), me.z); cam.rotation.set(me.pitch, me.yaw, 0, 'YXZ');
    }
    function fit() {
      const W = root.clientWidth, H = root.clientHeight; if (!W || !H) return;
      R.setSize(W, H, false); cam.aspect = W / H; view0 = cam.aspect > 1 ? 52 : Math.min(74, 52 + (1 - cam.aspect) * 36); if (!lens) cam.fov = view0; cam.updateProjectionMatrix();
      if (focus && !walk && !seat && !lens) { const v = view(focus); put(v.x, v.z, v.yaw, v.pitch); }
    }

    // ---- さわる ----
    function pick(e) { // 画面の点が、作品か床のどこに当たるか
      const box = canvas.getBoundingClientRect(), v = new T.Vector3((e.clientX - box.left) / box.width * 2 - 1, 1 - (e.clientY - box.top) / box.height * 2, 0.5).unproject(cam).sub(cam.position).normalize(), o = cam.position;
      let hit = null, far = 60;
      if (lens) return null;
      const things = [...[...rooms.values()].flatMap((r) => r.items.map((it) => ({ w: it.w, x: it.w.x, y: it.w.y, z: it.w.z, r: 1.25, up: 3.8 + it.w.up }))), ...places.map((w) => ({ w, x: w.x, y: 0, z: w.z, r: w.key === 'dome' ? 4.2 : 2.3, up: 4.4 })), ...spots.guests.map((g) => ({ guest: g, x: g.it.g.position.x, y: 0, z: g.it.g.position.z, r: 0.6, up: 1.7 }))];
      for (const w of things) { // 台や建物を囲む筒
        const a = v.x * v.x + v.z * v.z, t = ((w.x - o.x) * v.x + (w.z - o.z) * v.z) / a, y = o.y + v.y * t - w.y; if (t < 0.5 || t > far || y < 0 || y > w.up) continue;
        if (Math.hypot(o.x + v.x * t - w.x, o.z + v.z * t - w.z) < w.r) { hit = w; far = t; }
      }
      if (hit) return hit;
      for (let t = 1; t < 60; t += 0.2) { const x = o.x + v.x * t, z = o.z + v.z * t, y = floor(p, x, z); if (y !== null && o.y + v.y * t <= y) return { x, z, y }; }
      return null;
    }
    const down = (e) => { if (e.button) return; held = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, moved: false }; try { canvas.setPointerCapture(e.pointerId); } catch { /* なくても動く */ } root.focus({ preventScroll: true }); };
    const drag = (e) => {
      if (!held || held.id !== e.pointerId) { if (e.pointerType === 'mouse' && spots) { const q = pick(e); canvas.style.cursor = q?.w || q?.guest ? 'pointer' : 'grab'; } return; }
      if (!held.moved && Math.hypot(e.clientX - held.x0, e.clientY - held.y0) < 7) return;
      if (!held.moved) { held.moved = true; canvas.style.cursor = 'grabbing'; tour(false); if (walk) { walk = null; ring.visible = false; if (seat) seat = null; } if (!seat && !lens) focus = null; }
      const k = cam.fov / 52 * (e.pointerType === 'mouse' ? 0.0032 : 0.0052); me.yaw += (e.clientX - held.x) * k * (save.data.flipX ? -1 : 1); me.pitch = Math.max(-1, Math.min(1.1, me.pitch + (e.clientY - held.y) * k * (save.data.flipY ? -1 : 1))); held.x = e.clientX; held.y = e.clientY;
    };
    const up = (e) => {
      if (!held || held.id !== e.pointerId) return; const tap = !held.moved; held = null; canvas.style.cursor = 'grab';
      if (!tap || !spots || e.type === 'pointercancel') return;
      const hit = pick(e); if (!hit) return; tour(false);
      if (hit.guest) { hit.guest.it.hop = 1; hit.guest.rest = 3; toast(`${hit.guest.c.call}が見学に来ています`); return; }
      if (hit.w) { const it = [...rooms.values()].flatMap((r) => r.items).find((x) => x.w === hit.w); if (it) it.hop = 1; if (shown !== hit.w || !focus) visitWork(hit.w); } else { focus = null; seat = null; show(null); ring.position.set(hit.x, hit.y + 0.04, hit.z); ring.visible = true; stroll(path(p, me, hit), {}); }
    };
    canvas.addEventListener('pointerdown', down); canvas.addEventListener('pointermove', drag); canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
    const nub = stick.firstChild, lean = (e) => { const b = stick.getBoundingClientRect(), x = (e.clientX - b.left - b.width / 2) / (b.width / 2), y = (e.clientY - b.top - b.height / 2) / (b.height / 2), n = Math.max(1, Math.hypot(x, y)); push.x = x / n; push.y = y / n; nub.style.translate = `${push.x * 34}px ${push.y * 34}px`; };
    stick.addEventListener('pointerdown', (e) => { stick.setPointerCapture(e.pointerId); lean(e); }); stick.addEventListener('pointermove', (e) => { if (stick.hasPointerCapture(e.pointerId)) lean(e); });
    for (const t of ['pointerup', 'pointercancel']) stick.addEventListener(t, () => { push.x = push.y = 0; nub.style.translate = ''; });
    const MOVE = /^(Key[WASDQE]|Arrow(Up|Down|Left|Right)|Shift(Left|Right))$/;
    const keydown = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open]') || /SELECT/.test(e.target.tagName)) return;
      if (e.key === 'Tab') { const able = [...(map.hidden ? root : map).querySelectorAll('button:not(:disabled), a[href], select, input')].filter((x) => x.offsetParent), i = able.indexOf(document.activeElement); if (able.length && (e.shiftKey ? i <= 0 : i === able.length - 1)) { e.preventDefault(); able.at(e.shiftKey ? -1 : 0).focus(); } return; }
      if (e.code === 'Escape') { if (lens) scope(false); else if (!map.hidden) chart(false); return; }
      if (!map.hidden) return;
      if (MOVE.test(e.code)) { keysOn.add(e.code); e.preventDefault(); } else if (e.code === 'KeyN') { tour(false); step(1); } else if (e.code === 'KeyB') { tour(false); step(-1); } else if (e.code === 'KeyM') chart(true);
    };
    const keyup = (e) => keysOn.delete(e.code), blur = () => keysOn.clear();
    addEventListener('keydown', keydown); addEventListener('keyup', keyup); addEventListener('blur', blur);
    const watch = new ResizeObserver(() => { if (R) fit(); });

    inside = { root, get p() { return p; }, me, get info() { return R?.info; }, get spots() { return spots; }, get state() { return { shown: shown?.c?.no || shown?.key, seat: !!seat, lens, order, walking: !!walk, touring, rooms: [...rooms.keys()], level: slow.level }; }, spot: () => (!ready ? spot : { x: me.x, z: me.z, yaw: me.yaw, pitch: me.pitch, no: focus && !focus.place && focus.c ? focus.c.id : 0, key: focus?.key, hall: p.halls[nearest(p, me.x, me.z)].name }),
      stop() {
        dead = true; cancelAnimationFrame(raf); watch.disconnect(); removeEventListener('keydown', keydown); removeEventListener('keyup', keyup); removeEventListener('blur', blur);
        for (const r of rooms.values()) { r.items.forEach((x) => { x.gone = true; }); r.trash.forEach((x) => x.dispose()); } bin.forEach((x) => x.dispose?.()); R?.dispose(); R?.forceContextLoss?.();
        root.remove(); document.documentElement.classList.remove('fighting');
      } };
    count(); foot(); hint.textContent = coarse ? '画面をなぞると向きが変わり、床や作品をタップするとそこへ歩きます。' : '矢印キーかWASDで歩く。ドラッグで向きを変え、床や作品をクリックするとそこへ歩きます。';
    setTimeout(() => hint.classList.add('off'), 12000);

    const words = [...new Set(ui.list().map((c) => c.full + c.about).join('') + p.halls.map((r) => r.name).join('') + SPOTS.map((q) => q.name).join('') + ui.list().map((c) => c.system + c.planet).join('') + MuseumSpots.MENU.map((m) => m[1]).join('') + 'きょうのお品書きカプセルトイどこかの空まだ見ぬ星天空ミュージアム解説は準備中です。前次の展示室へNoランク0123456789←→・')].join('');
    const fonts = Promise.race([Promise.all([700, 800, 900].map((w) => document.fonts.load(`${w} 40px ${FAMILY}`, words))).catch(() => {}), new Promise((r) => setTimeout(r, 4000))]);
    (async () => {
      try { [T] = await Promise.all([lib || (lib = import(LIB)), fonts]); } catch { lib = null; if (!dead) sorry('3Dの部品を読みこめませんでした。通信を確かめて、もう一度入館してください。'); return; }
      if (dead) return;
      try { R = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); } catch { sorry('このブラウザでは3Dを表示できませんでした。'); return; }
      R.setPixelRatio(Math.min(devicePixelRatio || 1, coarse ? 1.75 : 2)); R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap;
      canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (!dead) { cancelAnimationFrame(raf); sorry('表示が止まりました。もう一度入館してください。'); } });
      scene = new T.Scene(); scene.fog = new T.Fog('#fff', 45, 210); cam = new T.PerspectiveCamera(52, 1, 0.1, 1400);
      build(); dress = () => { mix.key = skyNow(); }; dress(); paintSky(1); fit();
      const plaza = p.halls[0], w = all.find((x) => x.c.id === (spot?.no || 0)) || places.find((x) => x.key === spot?.key);
      if (w) { const v = view(w); put(v.x, v.z, v.yaw, v.pitch); focus = w; } else if (spot?.hall && p.halls.some((r) => r.name === spot.hall) && floor(p, spot.x, spot.z) !== null) put(spot.x, spot.z, spot.yaw, spot.pitch);
      else { const a = plaza.entry; put(Math.cos(a) * 17.8, Math.sin(a) * 17.8, Math.atan2(Math.cos(a), Math.sin(a)), 0.06); } // 入口の門の下から、広場を見わたす
      ready = true; watch.observe(root); if (w) { move(0); arrive(); }
      for (let i = 0; i < 3; i++) stream();
      raf = requestAnimationFrame((ms) => { last = ms; frame(ms); veil.classList.add('off'); });
    })();
  }
  function leave() { inside?.stop(); inside = null; }

  // app.js から呼ぶ。sub = in か、キャラの番号（#museum-0006）
  function page(tools, sub) {
    ui = tools; leave(); save.load();
    const c = /^\d+$/.test(sub || '') && ui.list().find((x) => x.id === Number(sub));
    return { el: lobby(), title: '天空ミュージアム', open: sub === 'in' || c ? () => enter(c ? { no: c.id } : null) : SPOTS.some((q) => q.key === sub) ? () => enter({ key: sub }) : null };
  }
  // シートが変わったとき、いまの場所のまま建て直す
  function rebuild() { if (inside) { const s = inside.spot(); enter(s); } }
  return { page, leave, rebuild, busy: () => !!inside, get inside() { return inside; } };
})();
