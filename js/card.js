/* 天鳥界キャラクター図鑑 — カード画像
 *
 * キャラ1体を、Discordなどに貼れる1枚のPNGにします。
 * 下の雲はスキルの長さに合わせて高さが変わり、のこりの空を立ち絵が使います。
 * 大きさや色を変えたいときは SIZE と FRAME だけを書き換えてください。
 */
(() => {
  'use strict';
  const SIZE = { w: 1000, h: 1400, scale: 1.2, edge: 24, foot: 56, pad: 58 }; // scale = 書き出すときの倍率、edge と foot = 枠の太さ、pad = 文字の左右の余白
  // ランクごとの枠の色（css/style.css の .rank と同じ）
  const FRAME = {
    Z: ['#1d2a5c', '#8c2347', '#a8620a'], SSS: ['#b87400', '#c93a83', '#3d6fd0'], SS: ['#cb4590', '#7a41c6'], S: ['#cc6417', '#bd4023'],
    A: ['#2f6fce', '#245bb0'], B: ['#1f824f', '#17693f'], C: ['#2f757c', '#245d63'], D: ['#626a94', '#4e5579'],
  };
  const OTHER = ['#726b93', '#5b5579'];
  const INK = '#352d5e', INK2 = '#62578f', LINE = '#e0d8f5', CLOUD = '#fffdfb';
  const FAMILY = '"M PLUS Rounded 1c", "Hiragino Maru Gothic ProN", "Hiragino Sans", "Yu Gothic UI", "Meiryo", sans-serif';
  const font = (weight, size) => `${weight} ${size}px ${FAMILY}`;

  // ---- 文字 ----
  const NO_HEAD = /[、。，．,.」』）)】〕!！?？：:；;・ーぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮ々〜~…%％]/;
  const NO_TAIL = /[「『（(【〔]/;
  // 改行の位置を決める。行の頭に「、」や「。」、行の終わりに「（」を置かず、数字と単位は切り離さない
  function wrap(ctx, text, width) {
    const bits = text.match(/[0-9０-９.*×+]+(?:cm|km|m|%|％|秒|発|倍|回|段階)?|[A-Za-z]+|\s+|[^]/gu) || [];
    const units = [];
    for (const b of bits) {
      if (units.length && (NO_HEAD.test(b[0]) || NO_TAIL.test(units.at(-1).at(-1)))) units[units.length - 1] += b;
      else units.push(b);
    }
    const fill = (limit) => {
      const lines = [''];
      for (const u of units) {
        if (lines.at(-1) && ctx.measureText(lines.at(-1) + u).width > limit) lines.push(u.trimStart());
        else lines[lines.length - 1] += u;
      }
      return lines;
    };
    let lines = fill(width);
    // 最後の行に数文字だけ残るときは、行の幅を少しつめてならす
    for (let w = width - 24; lines.length > 1 && lines.at(-1).length < 6 && w > width * 0.7; w -= 24) {
      const next = fill(w);
      if (next.length > lines.length) break;
      lines = next;
    }
    return lines;
  }
  // 幅に入る大きさまで文字を小さくする
  function fit(ctx, text, weight, size, width) {
    ctx.font = font(weight, size);
    const w = ctx.measureText(text).width;
    if (w > width) ctx.font = font(weight, Math.floor(size * width / w));
  }

  // ---- 絵 ----
  const load = async (src) => { const img = new Image(); img.crossOrigin = 'anonymous'; img.src = src; await img.decode(); return img; };
  async function firstOf(srcs) {
    for (const src of srcs) { try { return await load(src); } catch { /* つぎの置き場所をためす */ } }
    return null;
  }
  // SVGは大きさを書いておかないと、canvasに描けないブラウザがある
  async function icon(src) {
    try {
      const svg = await (await fetch(src)).text();
      return await load('data:image/svg+xml,' + encodeURIComponent(svg.replace('<svg ', '<svg width="128" height="128" ')));
    } catch { return null; }
  }

  // card = { no, title, name, rank, cost, elements: [{ name, base, deep, icon }], total, place, count, stats: [[名前, 数値]], skills: [{ slot, name, desc }], art: [URL], date }
  async function draw(card) {
    const { w: W, h: H, scale, edge, foot, pad } = SIZE;
    const words = JSON.stringify(card) + '天鳥界キャラクター図鑑No.査定値位体コスト時点/,0123456789';
    const [art, ...icons] = await Promise.all([
      firstOf(card.art), ...card.elements.map((e) => (e.icon ? icon(e.icon) : null)),
      ...[500, 700, 800, 900].map((weight) => Promise.race([document.fonts.load(font(weight, 40), words), new Promise((r) => setTimeout(r, 6000))]).catch(() => {})),
    ]);

    const canvas = document.createElement('canvas');
    canvas.width = W * scale; canvas.height = H * scale;
    const ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);
    ctx.textBaseline = 'alphabetic';
    const box = (x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };
    const line = (x0, y0, x1, y1, colors) => {
      const g = ctx.createLinearGradient(x0, y0, x1, y1);
      colors.forEach((c, i) => g.addColorStop(Array.isArray(c) ? c[1] : i / (colors.length - 1), Array.isArray(c) ? c[0] : c));
      return g;
    };
    const text = (s, x, y, color, align = 'left') => { ctx.fillStyle = color; ctx.textAlign = align; ctx.fillText(s, x, y); };
    const first = card.elements[0] || { base: '#e4def5', deep: '#6a5fa0' }, next = card.elements[1] || first;
    const inner = W - edge * 2, wide = W - pad * 2, floor = H - foot;

    // ---- 雲の高さを決める ----
    const head = card.total === null ? 100 : 118; // 査定値とステータスの行
    let size = 23, step, skills, bank; // bank = 雲の上のはし
    do { // 文章が長くて立ち絵の場所が足りないときは、文字を小さくする
      step = Math.round(size * 1.4);
      ctx.font = font(500, size);
      skills = card.skills.map((s) => ({ ...s, lines: wrap(ctx, s.desc, wide) }));
      bank = floor - 26 - head - skills.reduce((t, s) => t + 60 + s.lines.length * step, 0);
    } while (bank < 560 && --size > 14);

    // ---- 枠と空 ----
    const frame = line(0, 0, W, H, FRAME[card.rank] || OTHER);
    box(0, 0, W, H, 54); ctx.fillStyle = frame; ctx.fill();
    ctx.save();
    box(edge, edge, inner, H - edge - foot, 34); ctx.clip();
    ctx.fillStyle = line(0, edge, 0, bank + 60, ['#5b57b0', '#8f90dc', '#b7aeea', '#e8c2e2', '#ffd6c6']); ctx.fillRect(0, 0, W, H);
    const tone = line(0, edge, W * 0.35, bank + 60, [[first.base, 0.3], [next.base, 1]]); // 上は夜の色のまま、下へ行くほど属性の色にする
    const veil = document.createElement('canvas'); veil.width = W; veil.height = H;
    const v = veil.getContext('2d');
    v.fillStyle = tone; v.fillRect(0, 0, W, H);
    v.globalCompositeOperation = 'destination-in'; v.fillStyle = line(0, edge, 0, bank, ['#00000000', ['#0000008c', 0.6], ['#000000b3', 1]].map((c, i) => (i ? c : [c, 0]))); v.fillRect(0, 0, W, H);
    ctx.drawImage(veil, 0, 0);

    // ---- 月と目もり ----
    const top = 196, room = bank + 30 - top, r = Math.min(355, room * 0.47), cx = W / 2, cy = bank + 6 - r * 0.96;
    const glow = ctx.createRadialGradient(cx, cy, r * 0.9, cx, cy, r * 1.45);
    glow.addColorStop(0, '#ffffff66'); glow.addColorStop(1, '#ffffff00');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
    ctx.beginPath(); ctx.arc(cx, cy, r + 9, 0, 7); ctx.fillStyle = '#ffffff4d'; ctx.fill();
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fillStyle = line(cx - r * 0.7, cy - r, cx + r * 0.6, cy + r, ['#ffffff', [first.base, 0.45], [next.base, 1]].map((c, i) => (i ? c : [c, 0]))); ctx.fill();
    ctx.strokeStyle = '#fffbe0cc'; ctx.lineWidth = 3;
    for (let i = 0; i < 60; i++) {
      const a = i * Math.PI / 30, from = r + 30, to = from + (i % 5 ? 10 : 20);
      ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * from, cy + Math.sin(a) * from); ctx.lineTo(cx + Math.cos(a) * to, cy + Math.sin(a) * to); ctx.stroke();
    }

    // ---- 雲 ----
    const puffs = (y, color, shift, size) => {
      ctx.fillStyle = color; ctx.beginPath();
      for (let x = -40, i = shift; x < W + 80; i++) {
        const q = size * (0.72 + 0.38 * Math.abs(Math.sin(i * 2.4)));
        ctx.moveTo(x + q, y + size); ctx.arc(x, y + size * 0.9, q, 0, 7);
        x += q * 1.25;
      }
      ctx.rect(0, y + size * 0.9, W, H); ctx.fill();
    };
    puffs(bank - 46, '#ffffff80', 3, 62);
    puffs(bank - 18, CLOUD, 8, 56);

    // ---- 立ち絵 ----
    if (art) {
      const k = Math.min(room / art.naturalHeight, (inner - 40) / art.naturalWidth), w = art.naturalWidth * k, h2 = art.naturalHeight * k;
      ctx.save(); ctx.translate(cx, bank + 26); ctx.scale(1, 0.13);
      const shade = ctx.createRadialGradient(0, 0, 0, 0, 0, Math.min(220, w * 0.42));
      shade.addColorStop(0, '#5a438366'); shade.addColorStop(1, '#5a438300');
      ctx.fillStyle = shade; ctx.fillRect(-300, -300, 600, 600); ctx.restore();
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(art, cx - w / 2, bank + 30 - h2, w, h2);
    } else { ctx.font = font(900, 300); text('？', cx, bank - 120, '#ffffffd9', 'center'); }

    // ---- 名前と属性 ----
    const ribbon = card.rank || card.cost ? 178 : 0, side = W - pad - ribbon - 24 - pad;
    const logo = (s, x, y, lift) => { text(s, x, y + lift * 2, '#ffc798'); text(s, x, y + lift, '#6a4fae'); text(s, x, y, '#fffef4'); };
    let y = 88;
    ctx.save(); ctx.shadowColor = '#2f2a6e99'; ctx.shadowBlur = 14;
    if (card.title) { fit(ctx, card.title, 800, 32, side); text(card.title, pad, y, '#fffef4'); }
    ctx.restore();
    y += card.title ? 86 : 50;
    fit(ctx, card.name, 900, 82, side); logo(card.name, pad, y, 3.5);
    y += 30;
    let x = pad;
    card.elements.forEach((e, i) => {
      ctx.font = font(800, 26);
      const w = ctx.measureText(e.name).width + (icons[i] ? 70 : 36);
      box(x, y, w, 46, 23); ctx.fillStyle = '#fffdfbe6'; ctx.fill();
      if (icons[i]) ctx.drawImage(icons[i], x + 12, y + 6, 34, 34);
      text(e.name, x + (icons[i] ? 52 : 18), y + 33, INK);
      x += w + 10;
    });

    // ---- 枠から下がるランクの札 ----
    if (ribbon) {
      const left = W - edge - 26 - ribbon, high = card.rank && card.cost ? 158 : 112;
      box(left, -40, ribbon, high + edge + 40, 26); ctx.fillStyle = frame; ctx.fill();
      if (card.rank) { fit(ctx, card.rank, 900, 84, ribbon - 30); text(card.rank, left + ribbon / 2, 112, '#fff', 'center'); }
      if (card.cost) { ctx.font = font(800, 27); text(`コスト ${card.cost}`, left + ribbon / 2, card.rank ? 158 : 84, '#fff', 'center'); }
    }

    // ---- 査定値とステータス ----
    y = bank + 60;
    let start = pad;
    if (card.total !== null) {
      const total = card.total.toLocaleString('ja-JP');
      ctx.font = font(800, 21); text('査定値', pad, y + 14, INK2);
      const gap = ctx.measureText('査定値').width + 12;
      ctx.font = font(900, 21); text(`${card.place}位`, pad + gap, y + 14, INK);
      const n = ctx.measureText(`${card.place}位`).width;
      ctx.font = font(700, 18); text(`/${card.count}体`, pad + gap + n + 4, y + 14, INK2);
      ctx.font = font(900, 66); text(total, pad - 3, y + 74, INK);
      start = pad + Math.max(ctx.measureText(total).width, 190) + 34;
    }
    const cell = (W - pad - start) / card.stats.length;
    card.stats.forEach(([name, value], i) => {
      const at = start + cell * (i + 0.5);
      if (i || card.total !== null) { ctx.fillStyle = LINE; ctx.fillRect(start + cell * i - 1, y + 4, 2, 62); }
      fit(ctx, name, 700, 19, cell - 8); text(name, at, y + 22, INK2, 'center');
      ctx.font = font(900, 36); text(value === null ? '—' : String(value), at, y + 62, INK, 'center');
    });

    // ---- スキル ----
    y = bank + 26 + head;
    for (const s of skills) {
      ctx.fillStyle = LINE; ctx.fillRect(pad, y, wide, 2);
      ctx.font = font(800, 18);
      const w = ctx.measureText(s.slot).width;
      text(s.slot, W - pad, y + 38, first.deep, 'right');
      fit(ctx, s.name || s.slot, 900, 26, wide - w - 20); text(s.name || s.slot, pad, y + 40, INK);
      ctx.font = font(500, size);
      s.lines.forEach((l, i) => text(l, pad, y + 51 + size + i * step, INK));
      y += 60 + s.lines.length * step;
    }
    ctx.restore();

    // ---- 枠の下 ----
    ctx.font = font(800, 22); text(`No.${card.no}`, pad, H - 20, '#fff');
    text('天鳥界キャラクター図鑑', cx, H - 20, '#fff', 'center');
    ctx.font = font(700, 19); text(`${card.date} 時点`, W - pad, H - 20, '#ffffffd9', 'right');
    return canvas;
  }

  window.Card = { draw, wrap, SIZE };
})();
