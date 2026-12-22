// シートの控え（data/snapshot.js）と、イラストの軽量版（images/）をまとめて更新します。
//   実行:            node tools/update.mjs
//   絵も作り直す:    node tools/update.mjs --all
// 絵の変換には cwebp（brew install webp）を使います。ffmpeg があれば、まわりの余白と、背景を消したあとに残る薄いノイズも取ります。
import { execFile, execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import vm from 'node:vm';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const { toCharacters } = createRequire(import.meta.url)('../js/data.js');
const box = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(root, 'js/config.js'), 'utf8'), box);
const config = box.window.ZUKAN;
const all = process.argv.includes('--all');
const works = (cmd, arg) => { try { execFileSync(cmd, [arg], { stdio: 'ignore' }); return true; } catch { return false; } };

const res = await fetch(`https://docs.google.com/spreadsheets/d/${config.sheet}/export?format=csv&gid=${config.gid}`);
if (!res.ok) throw new Error(`シートを読めませんでした（${res.status}）。共有設定を確かめてください。`);
const csv = await res.text();
const list = toCharacters(csv);
if (!list.length) throw new Error('キャラが1体も見つかりませんでした。控えは書き換えていません。');

const canWebp = works('cwebp', '-version'), canCrop = works('ffmpeg', '-version');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'zukan-'));
const run = promisify(execFile);
const size = (png) => [png.readUInt32BE(16), png.readUInt32BE(20)];

async function convert(no, png) {
  let file = path.join(tmp, `${no}.png`);
  fs.writeFileSync(file, png);
  const [W, H] = size(png);
  let [x, y, w, h] = [0, 0, W, H];
  if (canCrop) {
    // 目に見えないほど薄いノイズは消し、ほぼ不透明なところは不透明にする（残すと2割ほど重くなる）
    const clean = path.join(tmp, `${no}-clean.png`);
    await run('ffmpeg', ['-v', 'error', '-i', file, '-vf', "format=rgba,lutrgb=a='if(lte(val,6),0,if(gte(val,245),255,val))'", clean]);
    file = clean;
    // 透明でないところを1ピクセルずつ調べて囲む（細い毛先も切らない）
    const { stdout: alpha } = await run('ffmpeg', ['-v', 'error', '-i', file, '-vf', 'format=rgba,alphaextract', '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], { maxBuffer: 2 ** 29, encoding: 'buffer' });
    let [left, top, right, bottom] = [W, H, -1, -1];
    for (let i = 0; i < alpha.length; i++) {
      if (alpha[i] <= 20) continue;
      const px = i % W, py = (i - px) / W;
      if (px < left) left = px;
      if (px > right) right = px;
      if (py < top) top = py;
      bottom = py;
    }
    if (right >= 0) {
      const pad = 8;
      x = Math.max(0, left - pad); y = Math.max(0, top - pad);
      w = Math.min(W, right + 1 + pad) - x; h = bottom + 1 - y; // 足もとは余白なし
    }
  }
  await Promise.all([['images', 1400, 88], ['images/thumb', 620, 84]].map(([dir, max, q]) => run('cwebp',
    ['-quiet', '-mt', '-crop', x, y, w, h, '-resize', 0, Math.min(max, h), '-q', q, '-alpha_q', 100, '-m', 5, file, '-o', path.join(root, dir, `${no}.webp`)].map(String))));
}

async function picture(c) { // 軽量版があれば true
  const done = ['images', 'images/thumb'].every((d) => fs.existsSync(path.join(root, d, `${c.no}.webp`)));
  if (done && !all) return true;
  const local = path.join(root, 'images', `${c.no}.png`);
  let png = fs.existsSync(local) ? fs.readFileSync(local) : null;
  if (!png) {
    const r = await fetch(config.artFolder + c.no + '.png');
    if (r.ok) png = Buffer.from(await r.arrayBuffer());
  }
  if (!png || png.length < 24 || png.readUInt32BE(0) !== 0x89504e47) { console.log(`${c.no} ${c.name}: 絵がまだありません`); return done; }
  if (!canWebp) { console.log(`${c.no} ${c.name}: cwebp が無いので軽量化できません（原寸のPNGで表示されます）`); return done; }
  await convert(c.no, png);
  console.log(`${c.no} ${c.name}: 絵を軽くしました`);
  return true;
}
const images = [];
for (let i = 0; i < list.length; i += 4) { // 4体ずつ同時に
  const part = list.slice(i, i + 4), ok = await Promise.all(part.map(picture));
  part.forEach((c, k) => { if (ok[k]) images.push(c.no); });
}
fs.rmSync(tmp, { recursive: true, force: true });

const snapshot = { at: new Date().toISOString(), images, csv };
fs.writeFileSync(path.join(root, 'data/snapshot.js'),
  `/* シートの控え。tools/update.mjs が作ります。シートを読めないときに表示します。 */\nconst SNAPSHOT = ${JSON.stringify(snapshot, null, 1)};\nif (typeof module === 'object') module.exports = SNAPSHOT;\n`);
console.log(`${list.length}体の控えを保存しました（軽量版の絵 ${images.length}体）`);
