// 立ち絵の軽量版（images/）と、シートの控え（data/snapshot.js）を新しくします。
// images/ にPNGを置いて main に入れると、GitHubがこれを自動で実行します（.github/workflows/light-images.yml）。
//   手元で実行:         node tools/update.mjs
//   絵をぜんぶ作り直す: node tools/update.mjs --all
// 絵の変換には cwebp（brew install webp）を使います。ffmpeg があれば、まわりの余白と、背景を消したあとに残る薄いノイズも取ります。
import { execFile, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import vm from 'node:vm';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const { toCharacters } = require('../js/data.js');
const old = require('../data/snapshot.js');
const box = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(root, 'js/config.js'), 'utf8'), box);
const config = box.window.ZUKAN;
const all = process.argv.includes('--all');
const works = (cmd, arg) => { try { execFileSync(cmd, [arg], { stdio: 'ignore' }); return true; } catch { return false; } };
const canWebp = works('cwebp', '-version'), canCrop = works('ffmpeg', '-version');
const run = promisify(execFile);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'zukan-'));

// ---- シート ----
async function readSheet() {
  for (let i = 0; i < 3; i++) {
    try {
      const res = await fetch(`https://docs.google.com/spreadsheets/d/${config.sheet}/export?format=csv&gid=${config.gid}`, { signal: AbortSignal.timeout(20000) });
      const csv = res.ok ? await res.text() : '';
      if (csv && toCharacters(csv).length) return csv;
    } catch { /* もう一度ためす */ }
    await new Promise((r) => setTimeout(r, 2000));
  }
  console.log('シートを読めませんでした。控えは前のまま、絵だけを新しくします。');
  return old.csv;
}
const csv = await readSheet();
const names = new Map(toCharacters(csv).map((c) => [c.no, c.name]));

// ---- 絵 ----
const size = (png) => [png.readUInt32BE(16), png.readUInt32BE(20)];
const markOf = (bytes) => createHash('sha1').update(bytes).digest('hex').slice(0, 8);

async function convert(no, bytes) {
  let file = path.join(tmp, `${no}.png`);
  fs.writeFileSync(file, bytes);
  if (canCrop) { // 目に見えないほど薄いノイズは消し、ほぼ不透明なところは不透明にする（残すと2割ほど重くなる）
    const clean = path.join(tmp, `${no}-clean.png`);
    await run('ffmpeg', ['-v', 'error', '-i', file, '-frames:v', '1', '-vf', "format=rgba,lutrgb=a='if(lte(val,6),0,if(gte(val,245),255,val))'", clean]);
    file = clean;
  }
  const png = fs.readFileSync(file);
  if (png.length < 24 || png.readUInt32BE(0) !== 0x89504e47) throw new Error('PNGではありません');
  const [W, H] = size(png);
  let [x, y, w, h] = [0, 0, W, H];
  if (canCrop) { // 透明でないところを1ピクセルずつ調べて囲む（細い毛先も切らない）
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

// もとの絵は、このリポジトリの images/ を先に、無ければゲームのイラスト置き場を見る
const local = new Map(fs.readdirSync(path.join(root, 'images')).map((f) => [f.match(/^(\d{4,})\.png$/i)?.[1], f]).filter(([no]) => no));
const images = {}, made = [], broken = [];
async function picture(no) {
  const label = [no, names.get(no)].filter(Boolean).join(' ');
  const webp = ['images', 'images/thumb'].map((d) => path.join(root, d, `${no}.webp`));
  const light = webp.every((f) => fs.existsSync(f));
  const before = light ? old.images[no] : undefined; // いまの軽い絵が、どの絵から作られたか
  const keep = () => { if (light) images[no] = before || markOf(fs.readFileSync(webp[0])); };
  let bytes = null;
  if (local.has(no)) bytes = fs.readFileSync(path.join(root, 'images', local.get(no)));
  else if (all || !before) {
    const res = await fetch(`${config.artFolder}${no}.png`).catch(() => null);
    if (res?.ok) bytes = Buffer.from(await res.arrayBuffer());
    else if (!light) console.log(`${label}: 絵がまだありません`);
  }
  if (!bytes) return keep();
  const mark = markOf(bytes); // 描き直した絵に気づくための印
  if (mark === before && !all) return keep();
  if (!canWebp) { console.log(`${label}: cwebp が無いので軽くできません（もとのPNGで表示されます）`); return keep(); }
  try {
    await convert(no, bytes);
    images[no] = mark; made.push(no);
    console.log(`${label}: 絵を軽くしました`);
  } catch {
    keep(); broken.push(no);
    const why = `${label}: 絵を読めませんでした。PNGで書き出して、置き直してください。`;
    console.log(process.env.GITHUB_ACTIONS ? `::error file=images/${local.get(no) || no + '.png'}::${why}` : why);
  }
}
const todo = [...new Set([...names.keys(), ...local.keys()])].sort((a, b) => a - b); // シートに行を足す前に置かれた絵も、軽くしておく
for (let i = 0; i < todo.length; i += 4) await Promise.all(todo.slice(i, i + 4).map(picture)); // 4体ずつ同時に
fs.rmSync(tmp, { recursive: true, force: true });

// ---- 控え ----
const lights = Object.fromEntries(todo.filter((no) => images[no]).map((no) => [no, images[no]]));
if (csv !== old.csv || JSON.stringify(lights) !== JSON.stringify(old.images)) {
  fs.writeFileSync(path.join(root, 'data/snapshot.js'),
    `/* シートの控え。tools/update.mjs が作ります。シートを読めないときに表示します。\n * images は、軽い絵があるキャラと、もとの絵の印（描き直すと変わる）。 */\nconst SNAPSHOT = ${JSON.stringify({ at: new Date().toISOString(), images: lights, csv }, null, 1)};\nif (typeof module === 'object') module.exports = SNAPSHOT;\n`);
  console.log(`${names.size}体の控えを保存しました（軽い絵 ${Object.keys(lights).length}体）`);
} else console.log('新しくするものはありませんでした');
if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `made=${made.sort((a, b) => a - b).join('、')}\n`);
if (broken.length) process.exitCode = 1;
