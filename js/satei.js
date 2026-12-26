/* 天鳥界キャラクター図鑑 — 査定
 *
 * 「標準の敵と1対1で30秒戦ったら」を計算し、結果をぜんぶダメージの量に直して足します。
 * ステータスの換算式は天鳥界オンライン（tenchokai/js/game.js の calcStats）と同じです。
 * 最後に、いまいるほかのキャラとの属性の相性を火力と耐久にかけ、能力と属性の珍しさを足します。
 * コストとランクは使いません。数字を調整したいときは RULE だけを書き換えてください。
 */
(function (root, make) {
  const api = make();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Satei = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const RULE = {
    time: 30,         // 戦う時間（秒）
    foe: 30,          // 標準の敵が1秒に与えるダメージ。ゲームのLv10の敵と同じくらい
    hitInterval: 1,   // 標準の敵が攻撃してくる間隔（秒）。「攻撃を受けた時」の効果が出る回数に使う
    foeRange: 10,     // 標準の敵の射程（m）
    foeSpeed: 5.5,    // 標準の敵の移動速度（m/秒）。素早さ60のキャラと同じ
    foeStun: 2,       // 標準の敵が30秒のあいだに使うスタンの長さ（秒）
    basicPower: 20,   // 通常攻撃の威力
    cooldown: { active: 8, special: 18 }, // 再使用時間（秒）。シートに無いのでゲームの標準値
    barrage: 3,       // 数が書かれていない「弾幕」が1回で当たる数
    tick: 0.4,        // 「◯秒間放つ」攻撃が当たる間隔（秒）
    lasting: 9,       // 効果時間が書かれていないフィールドやバフの長さ（秒）
    poison: 10,       // 毒が1秒ごとに与えるダメージの威力。シートに数字が無いときに使う
    wall: 5,          // 横幅が書かれていない壁の横幅（m）
    body: 2,          // 扇形に広がる弾が、1体に当たる幅（m）。ゲームの弾と体の大きさ
    dodge: 0.1,       // 移動速度が1m/秒速いごとに、攻撃をかわせる割合
    dodgeMax: 0.9,    // どんなに動いても、かわせるのはこの割合まで
    safeMeters: 10,   // この距離（m）を一気に動くと、1秒ぶんの攻撃をかわせる
    // 属性の相性。倍率はゲームと同じ
    strong: 1.5,      // 得意な属性へのダメージ
    same: 0.85,       // 同じ属性へのダメージ
    // 強さが離れた相手とは、相性が良くても悪くても勝敗が変わらないので、数えない。
    // 弱いほうの査定値（相性ぬき）が強いほうの何割あるかで決める。対戦予想で勝率の動きを測って合わせた数字
    close: 0.85,      // ここまでなら、相性をぜんぶ数える
    apart: 0.55,      // ここまで離れたら、まったく数えない。あいだは少しずつ減らす
    // 希少性。能力や属性の珍しさは、持っているのが1体だけなら1、全員なら0
    rare: 150,        // 希少性の満点。査定値の平均の5%くらい
    rareSteps: [1, 0.5, 0.25], // 珍しいものから順に、この割合で足す（4つめからは数えない）
    rareElement: 0.5, // 属性の珍しさは、能力の珍しさのこの割合で数える
  };

  const PARTS = [
    { key: 'attack', name: '火力', note: '与えるダメージ' },
    { key: 'guard', name: '耐久', note: '耐えられるダメージ' },
    { key: 'move', name: '立ち回り', note: 'かわせるダメージ' },
    { key: 'control', name: '妨害', note: '止めて防ぐダメージ' },
    { key: 'team', name: '連携', note: '仲間から引き出す力' },
    { key: 'rare', name: '希少性', note: 'ほかにいない珍しさ' },
  ];

  // 敵を止める効果。1 = その間いっさい攻撃されない
  const CONTROL = [
    [/スタン|気絶/, 'スタン', 1], [/暗闇|盲目/, '暗闇', 1], [/凍結|氷漬け/, '凍結', 1],
    [/石化/, '石化', 1], [/睡眠|眠ら/, '睡眠', 1], [/麻痺|まひ/, '麻痺', 0.7],
    [/混乱/, '混乱', 0.5], [/恐怖|魅了/, '恐怖・魅了', 0.7], [/沈黙/, '沈黙', 0.4],
    [/拘束|束縛|足止め/, '拘束', 0.4], [/スロー|スロウ|鈍足|減速/, '鈍足', 0.25],
  ];

  // 攻める側の属性 → 得意な相手の属性。ゲームの ELEMENT_CHART と同じ
  const CHART = { 氷: ['草', '飛'], 電: ['飛', '水'], 草: ['電', '水'], 飛: ['草'], 火: ['氷', '草'], 水: ['火'], 光: ['闇'], 闇: ['光'] };
  // 属性によるダメージの倍率。攻撃に乗るのは1つ目の属性だけ（ゲームと同じ）
  const element = (from = [], to = []) => to.reduce((m, d) => m * (from[0] === d ? RULE.same : CHART[from[0]]?.includes(d) ? RULE.strong : 1), 1);

  const N = '(\\d+(?:\\.\\d+)?)';
  const find = (s, re) => { const m = s.match(new RegExp(re)); return m ? Number(m[1]) : null; };
  const every = (s, re) => [...s.matchAll(new RegExp(re, 'g'))].map((m) => Number(m[1]));
  const seconds = (s) => find(s, N + '秒');

  // 「スキル名」説明 → { name, desc }
  function splitSkill(text) {
    const raw = String(text || '').trim();
    if (!raw || /^[-ー－—なし]+$/.test(raw)) return null;
    const m = raw.match(/^「([^」]*)」\s*([\s\S]*)$/);
    return m ? { name: m[1], desc: m[2].trim() } : { name: '', desc: raw };
  }

  // 説明文に書かれた数値を読み取る
  function readSkill(text) {
    const skill = splitSkill(text);
    if (!skill) return null;
    // 全角の数字や記号をそろえ、「」の中（武器の名前など）は数値として読まない
    // 「1/3」「3分の1」「半分」は % に直す
    const percent = (a, b) => (Number(b) ? `${Math.round(a / b * 1e6) / 1e4}%` : '');
    const s = skill.desc.normalize('NFKC').replace(/「[^」]*」/g, '').replace(/\s+/g, '')
      .replace(/(\d+)[/\u2044](\d+)(?![\d倍])/g, (_, a, b) => percent(a, b)).replace(/(\d+)分の(\d+)(?![\d倍])/g, (_, b, a) => percent(a, b)).replace(/半分/g, '50%').replace(/全回復|全快/g, '100%回復');
    const lines = s.split(/[。\n]/).filter(Boolean);
    const e = {};

    // 威力と当たる回数
    const powers = every(s, '威力' + N);
    if (!powers.length) powers.push(...every(s, N + '(?:の)?ダメージ(?:を与|$|。)'));
    if (powers.length) {
      e.power = powers.reduce((a, b) => a + b, 0);
      const count = find(s, '弾幕?を?' + N + '(?:つ|個|発)') ?? find(s, N + '(?:発|連射|連撃|連続|ヒット|回攻撃|回ヒット)');
      const stream = find(s, N + '秒(?:の)?間?(?:放|照射|浴びせ|撃ち続け|攻撃し続け|発射)') ?? find(s, N + '秒(?:の)?間[^。]*?(?:照射|(?:放ち|撃ち|浴びせ|攻撃し|発射し)続け)');
      e.hits = count ?? (/弾幕/.test(s) ? RULE.barrage : stream ? Math.floor(stream / RULE.tick + 1e-9) : 1);
      e.hitsWhy = count ? '' : /弾幕/.test(s) ? '弾幕' : stream ? stream + '秒間' : '';
      if (stream) e.stream = stream;
      if (e.hits > 1) e.fan = find(s, '扇形[^。]*?横幅' + N + 'm') ?? undefined; // いちばん遠くでの広がり（m）
    }
    const dot = find(s, '毎秒' + N + '(?:の)?ダメージ');
    if (dot) { e.power = dot; e.hits = seconds(s.replace(/毎秒/g, '')) || RULE.lasting; e.hitsWhy = '毎秒'; }

    // 毒。数字が書かれていれば、上の「毎秒◯ダメージ」で読む
    const sick = !dot && lines.find((l) => /毒(?:状態|デバフ)?(?:に(?:する|し|なる|なり|させ)|を[^。]{0,8}?(?:付与|与え|かけ|負わせ))/.test(l));
    if (sick) e.poison = seconds(sick) ?? RULE.lasting;

    // 届く距離
    const reach = [...every(s, '(?:前方|周囲|半径|射程|最大)' + N + 'm'), ...every(s, N + 'm(?:先|以内)')];
    if (reach.length) e.range = Math.max(...reach);

    // 自分が動く距離
    const go = '(?:ジャンプ|突進|ダッシュ|後退|回避|移動|跳|滑走|瞬間移動|テレポート|ワープ)';
    const moves = [...s.matchAll(new RegExp('(後方|後ろ)?(?:へ|に)?' + N + 'm(?:先)?(?:へ|に|まで|を)?(?:、)?(' + go + ')', 'g'))].map((m) => ({ back: !!m[1] || m[3] === '後退', m: Number(m[2]) }));
    e.travel = moves[0]?.m ?? find(s, '(?:搭乗|乗っ)[^。]*?' + N + 'm') ?? undefined;
    if (e.travel) e.go = /後方|後ろ|後退/.test(s) ? 'back' : /搭乗|乗っ|乗り/.test(s) ? 'ride' : 'dash'; // 離れる・乗って通りぬける・つめる
    if (moves.length > 1 && !moves[0].back && moves[1].back) { e.go = 'dash'; e.back = moves[1].m; } // つめてから離れる

    // 回復・復活
    const heal = s.match(new RegExp(N + '(%?)(?:ずつ|ほど|だけ|ぶん|分)?(?:を)?回復'));
    if (heal && !/ダメージの\d+(?:\.\d+)?%/.test(s)) {
      e.heal = Number(heal[1]); e.healRate = heal[2] === '%';
      e.healWhen = /戦闘開始時/.test(s) ? 'start' : /毎秒/.test(s) ? 'second' // 「攻撃ヒット時、3秒の間、毎秒…」も、きっかけは when で見る
        : /(?:攻撃|スキル|弾)[^。]*?(?:ヒット|命中|当て|当た)/.test(s) ? 'hit'
          : /資源|採取|素材|撃破|倒す|倒し/.test(s) ? 'once' : 'use';
      const each = find(s, N + '秒(?:ごと|おき|毎)');
      if (each) { e.healWhen = 'every'; e.healEach = each; }
    }
    e.drain = find(s, 'ダメージの' + N + '%(?:を|ぶん|分)?[^。]*?(?:回復|吸収)') ?? undefined;
    const revive = find(s, '(?:復活|蘇生|よみがえ)[^。]*?' + N + '%');
    if (revive || /復活|蘇生/.test(s)) e.revive = (revive ?? 50) / 100;

    // 受けたダメージを返す。within = 返せる攻撃の射程（m）
    const back = find(s, '受け(?:た|る)ダメージの' + N + '%(?:を|ぶん|分)[^。]*?(?:相手|敵)[^。]*?(?:与え|返)');
    if (back || /ダメージを[^。]*?(?:跳ね返|はね返|反射)/.test(s)) {
      e.reflect = (back ?? 100) / 100;
      e.within = find(s, '射程(?:距離)?(?:が|は)?' + N + 'm(?:以下|以内|まで)') ?? undefined;
    }

    // 壁。相手は、横幅の半分だけ横へ動いて回りこむ
    if (/壁を?[^。、]{0,4}?(?:作|張|出|生成|設置|展開|召喚|立て)/.test(s)) e.wall = { width: find(s, '(?:横)?幅' + N + 'm') ?? RULE.wall, sec: seconds(s) ?? RULE.lasting };

    // 守り
    if (/ダメージを受けない|無敵|ダメージ無効|ダメージを無効/.test(s)) e.immune = seconds(s) ?? RULE.lasting;
    e.cut = find(s, '(?:被ダメージ|受けるダメージ)(?:を|が)?' + N + '%') ?? undefined;
    e.shield = find(s, N + '(?:ぶん)?(?:の)?(?:シールド|バリア)') ?? find(s, '(?:シールド|バリア)[^。]*?' + N + '(?![\\d.]*(?:秒|m|%|倍))') ?? undefined;

    // 強化
    const boost = (stat) => {
      const m = s.match(new RegExp('(?:' + stat + ')(?:を|が|バフ[(]?)?' + N + '(倍|%(?=アップ|上昇|増|上が|上げ|UP))'));
      return m ? (m[2] === '倍' ? Number(m[1]) : 1 + Number(m[1]) / 100) : undefined;
    };
    e.speed = boost('移動速度|素早さ|スピード');
    e.armor = boost('防御力');
    e.body = boost('最大HP|最大体力|体力');
    e.rapid = boost('攻撃速度');
    e.attack = boost('攻撃力|与えるダメージ|与ダメージ');
    const rising = /攻撃力(?!デバフ)/.test(s) && !e.attack ? 'attack' : /移動速度|素早さ/.test(s) && !e.speed ? 'speed' : null;
    if (rising) {
      const steps = every(s, '[*x×]' + N).concat(every(s, N + '倍'));
      if (steps.length) e[rising] = r2((Math.min(...steps) + Math.max(...steps)) / 2); // だんだん上がるものは真ん中の値
      if (steps.length > 1) e.climb = { stat: rising, from: Math.min(...steps), to: Math.max(...steps), fade: find(s, N + '秒(?:の)?間[^。]*?(?:ない|なければ)[^。]*?段階') ?? undefined }; // fade = 使わないと1段階下がる秒数
    }
    if (e.speed || e.attack || e.cut || e.armor || e.body || e.rapid || e.healWhen === 'second') {
      e.lasts = find(s, N + '秒(?:の)?間(?!アクティブ|スキル|攻撃し|使)') ?? undefined;
    }
    // 何をきっかけに出る効果か。スキルは active / special / skill（どちらでも）
    const cue = s.match(/(アクティブ|スペシャル)?スキル[^。]{0,4}?(?:発動|使|打|撃)[^。]{0,3}?(?:時|とき|たび|際|と)/);
    e.when = /(?:攻撃|ダメージ)を受け(?:た|る)(?:時|とき|際|ら|たび|と)|被弾/.test(s) ? 'damage'
      : /(?:攻撃|弾)[^。]{0,6}?(?:ヒット|命中|当た|当て)[^。]{0,3}?(?:時|とき|たび|際|と)|攻撃(?:する|した)?(?:時|とき|たび|際)/.test(s) ? 'hit'
        : cue ? { アクティブ: 'active', スペシャル: 'special' }[cue[1]] || 'skill' : undefined;
    if (e.power) e.charge = find(s, N + '秒(?:の)?間?(?:[^。、「」0-9]+を)?(?:溜め|貯め|ため|蓄え|チャージ)') ?? undefined;
    if (e.power) e.delay = find(s, N + '秒(?:かけて|後に?|遅れて)[^。]*?(?:落と|落ち|降|着弾|爆発|壊れ|消え)') ?? undefined; // 当たるまでの間（対戦予想で使う）
    if (e.power && e.delay && /フィールドの?(?:中|内)/.test(s)) e.field = true; // 終わったときに中にいる敵へのダメージ
    const again = find(s, N + '%の確率で[^。]*?(?:もう一回|もう1回|再度|再び|連続で)');
    if (again) e.again = again / 100;
    const chance = again ? null : find(s, N + '%の確率');
    if (chance) e.chance = Math.min(1, chance / 100);
    if (/(?:HP|体力)[^。]*?(?:以下|未満)/.test(s)) { e.pinch = true; e.pinchAt = (find(s, '(?:HP|体力)[^。]*?' + N + '%(?:以下|未満)') ?? 50) / 100; } // ピンチのときだけ効くもの
    const faster = find(s, '(?:再使用時間|クールタイム|クールダウン|CT)(?:を|が)?' + N + '%');
    if (faster) e.faster = faster / 100;

    // 敵を止める・自分が止まる・受けない
    for (const line of lines) {
      const self = /自身|自分/.test(line) && /硬直|動けな/.test(line);
      if (self) { e.selfLock = seconds(line) ?? 1; continue; }
      const hit = CONTROL.find(([re]) => re.test(line));
      const refuse = /受けない|無効|効かない|ならない/.test(line) && !/ダメージを受けない/.test(line);
      if (refuse && (hit || /デバフ|状態異常|妨害/.test(line))) { e.resist = hit ? hit[1] : 'デバフ'; continue; }
      const sec = seconds(line);
      if (hit && sec) {
        e.control = sec * hit[2]; e.controlName = hit[1]; e.controlSec = sec;
      }
    }
    const weak = find(s, '(?:敵|相手)の攻撃力(?:を|が)?' + N + '%'), times = find(s, '攻撃力デバフ[(]?' + N + '倍');
    const down = weak ?? (times !== null && times < 1 ? Math.round((1 - times) * 100) : 0);
    if (down) { e.control = (e.control || 0) + (seconds(s) ?? RULE.lasting) * down / 100; e.controlName ??= '攻撃力ダウン'; e.controlSec ??= seconds(s) ?? RULE.lasting; }

    // 専用武器を手に入れる
    if (/武器/.test(s) && /手に|獲得|入手/.test(s)) e.grant = find(s, N + '(?:つ|個|本|枚)') ?? 1;

    for (const k of Object.keys(e)) if (e[k] === undefined || e[k] === null || e[k] === false) delete e[k];
    return { ...skill, effects: e, unread: !Object.keys(e).some((k) => !['chance', 'pinch', 'range', 'when'].includes(k)) };
  }

  const SLOTS = [
    { key: 'active', name: 'アクティブ' }, { key: 'passive', name: 'パッシブ' },
    { key: 'special', name: 'スペシャル' }, { key: 'weapon', name: '専用武器' },
    { key: 'aura', name: '特殊属性' },
  ];
  const INNATE = ['passive', 'aura']; // 使わなくても効いているもの
  // 扇形に広がる攻撃が、d メートル先の1体に当たる数
  const landed = (e, d) => (e.fan ? Math.max(1, Math.round(e.hits * Math.min(1, RULE.body / (e.fan * d / (e.range || d))))) : e.hits);
  // 壁を回りこむのにかかる時間（秒）。壁が消えれば、そこで終わり
  const detour = (e, speed) => Math.min(e.wall.sec, e.wall.width / 2 / speed);
  const STATS = ['hp', 'atk', 'def', 'com', 'spd', 'int'];
  const r1 = (n) => Math.round(n * 10) / 10;
  const r2 = (n) => Math.round(n * 100) / 100;

  // ステータス → ゲームの中での強さ。faster はパッシブの再使用短縮（0.2 = 20%）
  const convert = (st, faster = 0) => ({
    maxHp: 200 + st.hp * 6,
    tough: 1 + st.def / 100,                       // 何倍のダメージに耐えられるか
    speed: 4 + st.spd / 40,                        // 移動速度（m/秒）
    interval: Math.max(0.55, 1.6 - st.spd / 250),  // 通常攻撃の間隔（秒）
    haste: (1 + st.int / 400) / (1 - Math.min(0.8, faster)), // スキルを使い直せる速さ
    atkF: 0.6 + st.atk / 100,                      // 威力にかける倍率
  });

  // 能力の種類。希少性で「同じ能力を持つキャラが何体いるか」を数えるのに使う
  const ABILITIES = [
    ['復活', (e) => e.revive], ['無敵', (e) => e.immune], ['回復', (e) => e.heal || e.drain], ['シールド', (e) => e.shield],
    ['攻撃力アップ', (e) => e.attack > 1], ['攻撃速度アップ', (e) => e.rapid > 1], ['防御力アップ', (e) => e.armor > 1], ['ダメージ軽減', (e) => e.cut], ['ダメージ返し', (e) => e.reflect],
    ['最大HPアップ', (e) => e.body > 1], ['移動速度アップ', (e) => e.speed > 1], ['スキルの再発動', (e) => e.again], ['再使用の短縮', (e) => e.faster],
    ['突進', (e) => e.go === 'dash'], ['後方への回避', (e) => e.go === 'back' || e.back], ['乗り物', (e) => e.go === 'ride'], ['壁', (e) => e.wall], ['毒', (e) => e.poison],
  ];
  const ABILITY_NAMES = [...ABILITIES.map(([name]) => name), ...CONTROL.map(([, name]) => name), '攻撃力ダウン'];
  // そのキャラが持つ能力と属性 → [{ name, from, scale }]。同じものは1回だけ
  function traits(c) {
    const out = new Map(), put = (name, from, scale) => { if (!out.has(name)) out.set(name, { name, from, scale }); };
    for (const { key } of SLOTS) {
      const e = readSkill(c.skills?.[key])?.effects;
      if (!e) continue;
      for (const [name, has] of ABILITIES) if (has(e)) put(name, key, 1);
      if (e.control) put(e.controlName, key, 1);
      if (e.resist) put(`${e.resist}無効`, key, 1);
    }
    for (const el of c.elements || []) put(`${el}属性`, 'elements', RULE.rareElement);
    if (c.aura) put(`${c.aura}属性`, 'elements', RULE.rareElement);
    return [...out.values()];
  }
  // いまいるキャラの能力と属性を数える → { size, owners: Map(名前 → 持っている数) }
  function census(list) {
    const able = list.filter((c) => assess(c)), owners = new Map();
    for (const c of able) for (const { name } of traits(c)) owners.set(name, (owners.get(name) || 0) + 1);
    return { size: able.length, owners };
  }

  // c.stats = {hp, atk, def, com, spd, int}、c.skills = {active, passive, special, weapon}（文章のまま）
  // edge = matchups() で出した相性、crowd = census() で数えた顔ぶれ。渡さなければ、それぬきで査定する
  function assess(c, edge, crowd) {
    const st = c.stats || {};
    if (STATS.some((k) => !Number.isFinite(st[k]))) return null; // 数値がそろうまでは査定しない

    const T = RULE.time, foeTotal = RULE.foe * T;
    const skill = {};
    for (const { key } of SLOTS) skill[key] = readSkill(c.skills?.[key]);
    const fx = (k) => skill[k]?.effects || {};
    const title = (k) => (skill[k].name ? `「${skill[k].name}」` : SLOTS.find((s) => s.key === k).name);

    const { maxHp, tough, speed, interval, haste, ...base } = convert(st, fx('passive').faster);

    // 30秒で使える回数
    const uses = {
      active: skill.active ? (T * haste / RULE.cooldown.active) * (1 + (fx('passive').again || 0)) : 0,
      special: skill.special ? T * haste / RULE.cooldown.special : 0,
      passive: 1, aura: 1,
    };
    // 専用武器は、手に入れた数だけ使える。手に入れるスキルが無ければスペシャルと同じ間隔
    const giver = ['special', 'active'].find((k) => fx(k).grant);
    uses.weapon = skill.weapon ? (giver ? uses[giver] * fx(giver).grant : T * haste / RULE.cooldown.special) : 0;

    // パッシブと特殊属性は、きっかけの回数だけ出る。ほかは使った回数
    const fires = (key) => ({ hit: T / interval, damage: T / RULE.hitInterval, active: uses.active, special: uses.special, skill: uses.active + uses.special })[fx(key).when] ?? 1;
    const count = (key) => (INNATE.includes(key) ? fires(key) : uses[key]);

    // 敵の攻撃を止める効果が「攻撃を受けた時」に出るなら、止めているあいだは次のきっかけが来ない
    const stops = (key, sec) => (INNATE.includes(key) && fx(key).when === 'damage'
      ? T / (RULE.hitInterval / odds(key) + sec) : count(key) * odds(key));

    // 効果が30秒のうちどれだけ続くか。確率やピンチのときだけの効果は、そのぶん減らす
    const odds = (key) => (fx(key).chance ?? 1) * (fx(key).pinch ? 0.5 : 1);
    const share = (key) => (INNATE.includes(key) && !fx(key).lasts ? odds(key) // 続けて出たら残り時間だけが延び、倍率は重ならない
      : Math.min(fx(key).pinch ? 0.5 : 1, count(key) * odds(key) * (fx(key).lasts || RULE.lasting) / T));

    // 攻撃力と攻撃速度の上乗せ（効いている時間でならす）
    let atkF = base.atkF, rapid = 1;
    const boosts = [];
    for (const { key } of SLOTS) {
      const { attack, rapid: quick } = fx(key);
      if (attack) { atkF *= 1 + (attack - 1) * share(key); boosts.push(`${title(key)}で攻撃力${r2(1 + (attack - 1) * share(key))}倍`); }
      if (quick) { rapid *= 1 + (quick - 1) * share(key); boosts.push(`${title(key)}で攻撃速度${r2(1 + (quick - 1) * share(key))}倍`); }
    }

    const lines = [];
    const add = (part, from, label, how, value, timed) => { if (value > 0.5) lines.push({ part, from, label, how, value, ...(timed && { timed }) }); }; // timed = 時間で防ぐものと、返したダメージ。属性の倍率に左右されない

    // ---- 火力 ----
    const rests = [['硬直', 'selfLock'], ['チャージ', 'charge']] // 通常攻撃ができない時間
      .map(([name, k]) => [name, SLOTS.reduce((t, { key }) => t + (fx(key)[k] || 0) * uses[key], 0)]).filter(([, sec]) => sec > 0);
    const locked = rests.reduce((t, [, sec]) => t + sec, 0);
    const swings = Math.max(0, T - locked) / interval * rapid;
    add('attack', 'stat', '通常攻撃',
      `攻撃力${st.atk}・素早さ${st.spd} → 1回${r1(RULE.basicPower * atkF)}ダメージを${r1(swings)}回${rests.length ? `（${rests.map(([name, sec]) => name + r1(sec) + '秒').join('と')}を引く）` : ''}${boosts.length ? '。' + boosts.join('、') : ''}`,
      RULE.basicPower * atkF * swings);
    let hits = swings;
    let dealt = RULE.basicPower * atkF * swings;
    for (const { key } of SLOTS) {
      const e = fx(key);
      if (!e.power) continue;
      const n = Math.min(count(key) * (e.field ? Math.max(0, 1 - e.delay / T) : 1), T / (e.stream || 1e-9)); // 終わりぎわに出したフィールドは、時間内に壊れない。 長く放つ攻撃は、合わせて30秒ぶんまで
      const each = landed(e, Math.min(RULE.foeRange, e.range || RULE.foeRange));
      const v = e.power * each * atkF * n * odds(key);
      hits += each * n; dealt += v;
      add('attack', key, title(key),
        `威力${e.power} → ${r1(e.power * atkF)}ダメージ${e.hits > 1 ? ` × ${each}ヒット${e.fan ? `（扇形に広がる${e.hits}発のうち、${RULE.foeRange}m先の敵に当たるぶん）` : e.hitsWhy ? `（${e.hitsWhy}）` : ''}` : ''} × ${r1(n)}回${e.field ? `（壊れるまでの${e.delay}秒を引く）` : ''}`, v);
    }
    for (const { key } of SLOTS) {
      const e = fx(key);
      if (!e.poison) continue;
      const sec = Math.min(T, e.poison * count(key) * odds(key)), v = RULE.poison * atkF * sec; // 続けて当たっても、時間が延びるだけ
      dealt += v;
      add('attack', key, title(key), `${e.poison}秒の毒 → 毎秒${r1(RULE.poison * atkF)}ダメージを、${T}秒のうち${r1(sec)}秒`, v);
    }

    // ---- 耐久 ----
    add('guard', 'stat', '体力と防御力', `体力${st.hp} → HP${maxHp}、防御力${st.def} → ${r2(tough)}倍かたい`, maxHp * tough);
    // 防御アップと被ダメージ減。このかたさは、回復した体力やシールドにも効く
    let solid = tough;
    const renew = (key) => {
      const { lasts, when } = fx(key);
      return INNATE.includes(key) && lasts && when ? `${{ damage: '攻撃を受ける', hit: '攻撃が当たる', active: 'アクティブを使う', special: 'スペシャルを使う', skill: 'スキルを使う' }[when]}たびに${lasts}秒間` : '';
    };
    const span = (key) => (share(key) < 1 ? `（${T}秒のうち${r1(share(key) * T)}秒ぶん）` : '');
    for (const { key } of SLOTS) {
      const { armor } = fx(key);
      if (!(armor > 1)) continue;
      const up = st.def * (armor - 1) / 100 * share(key);
      add('guard', key, title(key), `防御力${r2(armor)}倍${renew(key) && `（${renew(key)}）`}${span(key)}`, maxHp * up);
      solid += up;
    }
    for (const { key } of SLOTS) {
      if (!fx(key).cut) continue;
      const k = 1 / (1 - Math.min(90, fx(key).cut) / 100 * share(key));
      add('guard', key, title(key), `受けるダメージ${fx(key).cut}%減${span(key)}`, maxHp * solid * (k - 1));
      solid *= k;
    }
    const firm = `かたさ${r2(solid)}倍${solid > tough ? '（守りの強化こみ）' : ''}`;
    for (const { key } of SLOTS) {
      const e = fx(key), n = count(key);
      if (e.heal && e.healWhen !== 'start') { // はじめは満タンなので、開始時の回復は効かない
        const one = e.healRate ? maxHp * e.heal / 100 : e.heal;
        const times = e.healWhen === 'hit' ? hits : e.healWhen === 'once' ? 1
          : e.healWhen === 'second' ? T * share(key)
            : e.healWhen === 'every' ? T / e.healEach : n;
        const raw = one * times * (e.healWhen === 'second' ? 1 : odds(key)) * solid, capped = Math.min(raw, foeTotal);
        const when = { hit: '攻撃が当たるたび', once: '条件つきなので30秒に1回', second: `${renew(key) && `${renew(key)}、`}毎秒${times < T ? `、${T}秒のうち${r1(times)}秒` : ''}`, every: `${e.healEach}秒ごと`, use: `${r1(n)}回${e.chance ? `のうち${Math.round(e.chance * 100)}%` : ''}` }[e.healWhen];
        add('guard', key, title(key), `HP${r1(one)}回復（${when}）${capped < raw ? `。${T}秒で受ける${foeTotal}ダメージぶんまで` : ` × ${firm}`}`, capped);
      }
      if (e.drain) add('guard', key, title(key), `与えたダメージの${e.drain}%を回復`, Math.min(foeTotal, dealt * e.drain / 100 * solid));
      if (e.revive) add('guard', key, title(key), `HP${Math.round(e.revive * 100)}%（${Math.round(maxHp * e.revive)}）で1回復活 × ${firm}`, maxHp * e.revive * solid);
      if (e.immune) add('guard', key, title(key), `${e.immune}秒ダメージを受けない × ${r1(stops(key, e.immune))}回`, Math.min(T, e.immune * stops(key, e.immune)) * RULE.foe, true);
      if (e.body > 1) add('guard', key, title(key), `最大HP${r2(e.body)}倍${span(key)}`, maxHp * (e.body - 1) * solid * share(key));
      if (e.shield) add('guard', key, title(key), `${e.shield}ぶんのシールド × ${r1(n * odds(key))}回 × ${firm}`, Math.min(foeTotal, e.shield * n * odds(key) * solid));
      if (e.resist) add('guard', key, title(key), `${e.resist}を受けない（標準の敵の${RULE.foeStun}秒スタンを防ぐ）`, RULE.foeStun * RULE.foe, true);
    }

    // ---- 受けたダメージを返す（火力に入れる） ----
    // 返せるのは自分が受けたぶんだけなので、30秒で受けるダメージと、倒れるまでに受けられるダメージの小さいほうまで
    const taken = Math.min(foeTotal, lines.filter((l) => l.part === 'guard' && !l.timed).reduce((t, l) => t + l.value, 0)) / solid;
    for (const { key } of SLOTS) {
      const e = fx(key);
      if (!e.reflect || (e.within ?? Infinity) < RULE.foeRange) continue;
      const each = RULE.foe * RULE.hitInterval / solid, all = INNATE.includes(key) && e.when === 'damage';
      add('attack', key, title(key), all ? `受けたダメージの${Math.round(e.reflect * 100)}%を返す（${T}秒か、倒れるまでに受ける${Math.round(taken)}ダメージぶん）`
        : `前に受けた${r1(each)}ダメージの${Math.round(e.reflect * 100)}%を返す × ${r1(count(key) * odds(key))}回`, (all ? taken * odds(key) : each * count(key) * odds(key)) * e.reflect, true);
    }

    // ---- 立ち回り ----
    let dodged = 0; // ぜんぶの動きを合わせても、かわせるのは dodgeMax まで
    const evade = (from, label, how, value) => {
      const v = Math.min(value, RULE.dodgeMax * foeTotal - dodged);
      dodged += v;
      add('move', from, label, how + (v < value - 0.5 ? `。合わせて${RULE.dodgeMax * 100}%まで` : ''), v);
    };
    evade('stat', '素早さ', `素早さ${st.spd} → 移動速度${r1(speed)}m/秒、攻撃の${Math.round((speed - 4) * RULE.dodge * 100)}%をかわす`,
      Math.min(RULE.dodgeMax, (speed - 4) * RULE.dodge) * foeTotal);
    for (const { key } of SLOTS) {
      const e = fx(key), n = uses[key];
      if (e.travel) evade(key, title(key), `${e.back ? `${e.travel}mつめて${e.back}m離れる` : `${e.travel}m動く`} × ${r1(n)}回`, (e.travel + (e.back || 0)) / RULE.safeMeters * n * RULE.foe);
      if (e.speed > 1) {
        evade(key, title(key), `移動速度${r2(e.speed)}倍${e.climb ? `（${e.climb.from}〜${e.climb.to}倍の真ん中）` : ''}（30秒のうち${r1(share(key) * T)}秒）`,
          Math.min(RULE.dodgeMax, (e.speed - 1) * speed * RULE.dodge) * share(key) * foeTotal);
      }
    }
    const longest = SLOTS.map(({ key }) => ({ key, range: (fx(key).power || fx(key).control || fx(key).poison) ? fx(key).range || 0 : 0 }))
      .reduce((a, b) => (b.range > a.range ? b : a), { range: 0 });
    if (longest.range > RULE.foeRange) {
      const lead = Math.min(T, (longest.range - RULE.foeRange) / RULE.foeSpeed);
      evade(longest.key, title(longest.key), `射程${longest.range}m。敵が近づくまで${r1(lead)}秒、先に攻撃できる`, lead * RULE.foe);
    }

    // ---- 妨害 ----
    let stopped = 0;
    for (const { key } of SLOTS) {
      const e = fx(key);
      if (!e.control) continue;
      const times = INNATE.includes(key) && e.when === 'hit' ? hits * odds(key) : stops(key, e.controlSec);
      const v = Math.min(foeTotal - stopped, e.control * times * RULE.foe);
      stopped += v;
      add('control', key, title(key), `${e.controlSec}秒の${e.controlName} × ${r1(times)}回`, v);
    }

    for (const { key } of SLOTS) {
      const e = fx(key);
      if (!e.wall) continue;
      const sec = detour(e, RULE.foeSpeed), times = count(key) * odds(key), v = Math.min(foeTotal - stopped, sec * times * RULE.foe);
      stopped += v;
      add('control', key, title(key), `横幅${e.wall.width}mの壁を敵が回りこむ${r1(sec)}秒 × ${r1(times)}回`, v);
    }

    // ---- 連携 ----
    add('team', 'stat', 'コミュ力', `コミュ力${st.com} → 仲間1人の力を${Math.round(st.com / (st.com + 200) * 100)}%引き出す`, st.com / (st.com + 200) * foeTotal);

    // ---- 属性の相性 ----
    if (edge) {
      const sum = (part) => lines.filter((l) => l.part === part && !l.timed).reduce((t, l) => t + l.value, 0);
      const tell = (list, good, bad) => {
        const up = list.filter((m) => m.rate > 1).length, down = list.filter((m) => m.rate < 1).length, far = list.filter((m) => m.rate !== 1 && m.weight < 1).length;
        return `ほかの${list.length}体のうち、${[up && good + up + '体', down && bad + down + '体'].filter(Boolean).join('、')}${far ? `（力の差が大きい${far}体は割り引く）` : ''}`;
      };
      const put = (part, how, value) => { if (Math.abs(value) > 0.5) lines.push({ part, from: 'element', label: '属性の相性', how, value }); };
      put('attack', `${tell(edge.give, `${c.elements[0]}が得意な相手`, '同じ属性で効きにくい相手')} → 与えるダメージは平均${r2(edge.attack)}倍`, sum('attack') * (edge.attack - 1));
      put('guard', `${tell(edge.take, '弱点を突いてくる相手', '攻撃が効きにくい相手')} → 受けるダメージは平均${r2(edge.guard)}倍`, sum('guard') * (1 / edge.guard - 1));
    }

    // ---- 希少性 ----
    if (crowd?.size > 1) {
      const full = RULE.rare / RULE.rareSteps.reduce((a, b) => a + b, 0);
      traits(c).map((t) => {
        const n = Math.max(1, crowd.owners.get(t.name) || 0);
        return { ...t, n, rate: Math.max(0, 1 - Math.log(n) / Math.log(crowd.size)) * t.scale };
      }).sort((a, b) => b.rate - a.rate).slice(0, RULE.rareSteps.length)
        .forEach((t, i) => add('rare', t.from, t.name, `${crowd.size}体のうち${t.n}体${t.n === 1 ? 'だけ' : ''}${t.scale < 1 ? `。属性なので${t.scale * 100}%` : ''}${i ? `。${i + 1}番めなので${RULE.rareSteps[i] * 100}%` : ''}`, full * RULE.rareSteps[i] * t.rate));
    }

    for (const l of lines) l.value = Math.round(l.value);
    const parts = Object.fromEntries(PARTS.map(({ key }) => [key, lines.filter((l) => l.part === key).reduce((t, l) => t + l.value, 0)]));
    return {
      total: Object.values(parts).reduce((a, b) => a + b, 0),
      parts, lines, haste, uses,
      unread: SLOTS.filter(({ key }) => skill[key]?.unread).map(({ key }) => key),
    };
  }

  // いまいるキャラどうしの相性。キャラごとに、ほかの全員との倍率を平均する → Map(id → edge)
  function matchups(list) {
    const able = list.map((c) => ({ c, base: assess(c)?.total })).filter((x) => x.base), out = new Map();
    if (able.length < 2) return out;
    for (const me of able) {
      const give = [], take = [];
      for (const foe of able) {
        if (foe === me) continue;
        const near = Math.min(me.base, foe.base) / Math.max(me.base, foe.base);
        const weight = Math.max(0, Math.min(1, (near - RULE.apart) / (RULE.close - RULE.apart)));
        give.push({ id: foe.c.id, rate: element(me.c.elements, foe.c.elements), weight });
        take.push({ id: foe.c.id, rate: element(foe.c.elements, me.c.elements), weight });
      }
      const mean = (l) => l.reduce((t, m) => t + 1 + (m.rate - 1) * m.weight, 0) / l.length;
      out.set(me.c.id, { give, take, attack: mean(give), guard: mean(take) });
    }
    return out;
  }

  // それぞれの数値が査定値を何点押し上げているか（その数値が無かったときとの差）
  function worth(c, edge, crowd) {
    const base = assess(c, edge, crowd);
    if (!base) return null;
    const without = (patch) => base.total - assess({ ...c, ...patch }, edge, crowd).total;
    const out = { stats: {}, skills: {} };
    for (const k of STATS) out.stats[k] = without({ stats: { ...c.stats, [k]: 0 } });
    for (const { key } of SLOTS) if (splitSkill(c.skills?.[key])) out.skills[key] = without({ skills: { ...c.skills, [key]: '' } });
    return out;
  }

  // 大きい順の順位。同じ値は同じ順位
  function rankBy(list, value) {
    const sorted = list.map((item) => ({ item, value: value(item) })).filter((x) => Number.isFinite(x.value))
      .sort((a, b) => b.value - a.value || a.item.id - b.item.id);
    sorted.forEach((x, i) => { x.place = i && sorted[i - 1].value === x.value ? sorted[i - 1].place : i + 1; });
    return sorted;
  }

  return { RULE, PARTS, SLOTS, ABILITY_NAMES, INNATE, landed, detour, STATS, CHART, element, matchups, traits, census, splitSkill, readSkill, convert, assess, worth, rankBy };
});
