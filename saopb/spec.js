// =========================================================================
// spec.js（p0.6）: e ソードアート・オンライン ファントム・バレットの抽選だけを集めたファイル（画面には触らない）
//   ・当たりを先に決め、そのあと「どう見せるか」を別に抽選する
//   ・数値の出典：ちょんぼりすた・なな徹・1geki・パチセブン・DMMぱちタウン（2026-12-27 調査。導入 12/21 なので暫定値を含む）
//   ・r＝信頼度（解析の値）。w＝当たりのうちその演出が出る割合（解析に無いので推定）
//     ハズレで出る割合は、信頼度が解析の値になるように逆算する
//   ・「弾丸」＝LT中の1回転。LTは3発、特化ZONEは当たるまで
// =========================================================================
'use strict';
const SaoSpec = (() => {
  // 設定ごとの値。big＝1500個（EPILOGUE BONUS）、mid＝450個、lt＝300個でLT突入。残りは300個でLT非突入
  const SETTINGS = {
    1: { p: 1 / 229.9, big: 0.010, mid: 0.090, lt: 0.400, out: 97.5, border: 18.4 },
    2: { p: 1 / 225.2, big: 0.015, mid: 0.100, lt: 0.393, out: 100.1, border: 17.6 },
    4: { p: 1 / 219.1, big: 0.020, mid: 0.120, lt: 0.382, out: 107.2, border: 16.5 },
    5: { p: 1 / 208.0, big: 0.030, mid: 0.150, lt: 0.364, out: 114.9, border: 14.8 },
    6: { p: 1 / 189.8, big: 0.050, mid: 0.185, lt: 0.340, out: 133.3, border: 12.5 }
  };
  // FINALS の1・2発目は「約1/1.9」と書かれるが、1/1.9 だと継続は81.3%。公表の80.2%になる 1/1.951 を使う（ボーダーも全設定で解析と合う）
  const F12 = 1 - Math.sqrt((1 - 0.802) / (1 - 1 / 6));
  const SPEC = {
    PAY: { BIG: 1500, MID: 450, SMALL: 300 },
    NET: 14 / 15,                       // 払い出し1500・450・300 → 実獲得1400・420・280
    BALLS_PER_1K: 250, YEN_PER_BALL: 4,
    RATE: 18,                           // フェアスタート：250玉で約18回転
    PHANTOM_NG: 0.40,                   // LT非突入の当たりのあと、PHANTOMモードに入る割合
    PHANTOM_END: 0.125,                 // LT終了のあと、PHANTOMモードに入る割合
    BOB_DIRECT: 0.25,                   // 300個でLTに入る当たりを、ジャッジなしの BoB BONUS で見せる割合（推定）
    // 右打ち中。hit＝弾丸ごとの当たる確率（null＝当たるまで続く）、tbl＝[割合, 出玉, 次のモード]
    MODES: {
      YOSEN:  { hit: [1 / 2.5, 1 / 2.5, 1 / 6], tbl: [[0.30, 1500, 'KIRITO'], [0.30, 1500, 'YOSEN'], [0.40, 300, 'YOSEN']] },
      KIRITO: { hit: null, tbl: [[0.60, 1500, 'KIRITO'], [0.01, 300, 'KIRITO'], [0.39, 300, 'FINALS']] },
      FINALS: { hit: [F12, F12, 1 / 6], tbl: [[0.30, 1500, 'DEATH'], [0.30, 1500, 'FINALS'], [0.40, 300, 'FINALS']] },
      DEATH:  { hit: null, tbl: [[0.10, 1500, 'END'], [0.50, 1500, 'DEATH'], [0.01, 300, 'DEATH'], [0.39, 300, 'FINALS']] },
      END:    { hit: null, tbl: [[0.60, 1500, 'END'], [0.01, 300, 'END'], [0.39, 300, 'DEATH']] }
    }
  };

  // ---- 設定示唆・モード示唆。src：'解析'＝設定ごとの出現率が公表されている、'推定'＝意味だけが公表で、割合はこちらで決めた ----
  //   k＝意味（five＝設定5寄り、even＝偶数寄り、hi＝高設定寄り・弱、HI＝高設定寄り・強、g2＝2以上、g4＝4以上、g5＝5以上、six＝6、n4＝4ではない）
  const MEAN = { base: '基本', five: '設定5の示唆（弱）', even: '偶数設定の示唆（弱）', hi: '高設定の示唆（弱）', HI: '高設定の示唆（強）', g2: '設定2以上 濃厚', g4: '設定4以上 濃厚', g5: '設定5以上 濃厚', six: '設定6 濃厚', n4: '設定4ではない 濃厚', ph: 'PHANTOMモードの示唆', PH: 'PHANTOMモード 濃厚', PHI: 'PHANTOMモード 濃厚＋高設定の示唆', ch: '設定変更 濃厚' };
  // 並び：シノン＆キリト①・②・シノン・詩乃・休息・明日奈・夏祭り（%）
  const RES = {
    YOSEN:  { 1: [40, 40, 15, 5, 0, 0, 0], 2: [30, 45, 15, 5, 5, 0, 0], 4: [25, 37, 20, 10, 5, 3, 0], 5: [37, 25, 20, 10, 5, 3, 0], 6: [24, 36, 20, 10, 5, 3, 2] },
    FINALS: { 1: [40, 40, 15, 5, 0, 0, 0], 2: [29, 44, 15, 5, 7, 0, 0], 4: [23, 35, 20, 10, 7, 5, 0], 5: [35, 23, 20, 10, 7, 5, 0], 6: [22, 33, 20, 10, 7, 5, 3] }
  };
  const HINT = {
    result: { name: 'LT終了のリザルト', src: '解析', list: [['シノン＆キリト①', 'five'], ['シノン＆キリト②', 'even'], ['シノン', 'hi'], ['詩乃', 'HI'], ['休息', 'g2'], ['明日奈', 'g4'], ['夏祭り', 'six']] },
    six33:  { name: '朝イチ33回転目のCHECK-SIXランプ', src: '解析', list: [['白', 'base', '#e8edf2'], ['緑', 'ch', '#39d98a'], ['赤', 'g2', '#ff3b3b']] },
    trophy: { name: 'トロフィー（リザルトとLTなしの当たりのあと）', src: '推定', list: [['なし', 'base'], ['銅', 'g2', '#c9804a'], ['銀', 'g4', '#cfd6dd'], ['金', 'g4', '#ffd257'], ['ゼブラ', 'g5', '#ffffff'], ['レインボー', 'six', 'rb']] },
    first:  { name: '初回BONUSの履歴キャラ', src: '推定', list: [['なし', 'base'], ['シノン', 'even'], ['キリト', 'five'], ['デス・ガン', 'n4'], ['和人', 'g2'], ['詩乃', 'g4'], ['明日奈', 'six']] },
    coin:   { name: 'LT中のコイン（500個ごと）', src: '推定', list: [['白', 'base', '#e8edf2'], ['青', 'five', '#4aa3ff'], ['緑', 'even', '#39d98a'], ['紫', 'hi', '#b46bff'], ['赤', 'HI', '#ff3b3b'], ['黒', 'g2', '#000000'], ['金', 'g4', '#ffd257']] },
    ura:    { name: '裏ボタンのCHECK-SIXランプ', src: '推定', list: [['青', 'base', '#4aa3ff'], ['黄', 'five', '#ffe14a'], ['緑', 'even', '#39d98a'], ['紫', 'hi', '#b46bff'], ['赤', 'HI', '#ff3b3b'], ['虹', 'six', 'rb']] },
    title:  { name: 'BoB予選のタイトル', src: '推定', list: [['通常', 'base'], ['赤', 'HI', '#ff3b3b']] },
    omi:    { name: 'おみくじ（約2,500発ごと）', src: '推定', list: [['キリト', 'five'], ['シノン', 'even'], ['和人', 'hi'], ['詩乃', 'HI'], ['明日奈', 'HI'], ['和人＆明日奈', 'g2'], ['キリトの仲間', 'g4'], ['ユイ＆アスナ', 'six'], ['シノン＆キリト', 'ph'], ['デス・ガン', 'PH']] },
    win:    { name: '小ウィンドウ（LTなしの当たりのあと）', src: '推定', list: [['詩乃の机', 'base'], ['デス・ガンの刺青', 'ph'], ['SBCグロッケン', 'PH'], ['アインクラッド', 'PHI']] }
  };
  // 推定の表は、公表されているリザルトの割合（RES.YOSEN）を土台にし、合わない設定では必ず0にする。c＝{ mode, changed, phantom }
  function hintW(kind, set, c) {
    const [a, b, h, H, g2, g4, g6] = RES.YOSEN[set], hi = set >= 4, mix = (base, l) => { const t = l.reduce((x, y) => x + y, 0); return [100 - base].flatMap(r => l.map(v => v / t * r)); };
    const Q = 0.2;                                             // おみくじは出る回数が多いので、濃厚だけ2割に絞る（1日で答えが分かりすぎないように）
    switch (kind) {
      case 'result': return RES[c.mode][set];
      case 'six33': { const r = set > 1 ? 3 : 0, g = c.changed ? 25 : 0; return [100 - r - g, g, r]; }
      case 'trophy': { const l = [{ 1: 0, 2: 4, 4: 5.5, 5: 6, 6: 6.5 }[set], hi ? 1.5 : 0, hi ? .5 : 0, set >= 5 ? .3 : 0, set === 6 ? .3 : 0];      /* 実機のスマスロのトロフィー（1回5〜9%）に合わせた */ return [100 - l.reduce((x, y) => x + y, 0), ...l]; }
      case 'first': { const l = [b * .4, a * .4, set === 4 ? 0 : 6, g2 * .8, g4, g6 * 1.5]; return [100 - l.reduce((x, y) => x + y, 0), ...l]; }
      case 'coin': { const n = { 1: 10, 2: 12, 4: 15, 5: 16, 6: 18 }[set], k = { 1: 0, 2: .4, 4: .4, 5: .4, 6: .5 }[set], g = { 1: 0, 2: 0, 4: .25, 5: .3, 6: .4 }[set]; return [100 - n, ...mix(100 - n + k + g, [a, b, h, H]), k, g]; }      // 白以外は設定が高いほど増える
      case 'ura': return [50, ...mix(50, [a, b, h, H + g2 + g4, g6])];
      case 'title': return set === 6 ? [88, 12] : hi ? [92, 8] : [97, 3];
      case 'omi': { const p = c.phantom ? [20, 8] : [10, 0]; return [...mix(p[0] + p[1], [a, b, h, H / 2, H / 2, g2 * Q, g4 * Q, g6 * Q]), ...p]; }
      case 'win': { const l = c.phantom ? [20, 6, hi ? 4 : 2] : [40 / 3, 0, 0]; return [100 - l[0] - l[1] - l[2], ...l]; }   // 刺青は、出た時のPHANTOM滞在が50%になる割合
    }
  }

  // ---- 演出の表（only:'lt'＝LTに入る当たりだけで出る） ----
  const HOLD = [
    { id: 'h_run',    name: '疾走保留',         r: 0.062, w: 0.05, col: 'white' },
    { id: 'h_photon', name: 'フォトンソード保留', r: 0.301, w: 0.07, col: 'blue' },
    { id: 'h_kirito', name: 'キリト保留',       r: 0.326, w: 0.07, col: 'blue' },
    { id: 'h_sinon',  name: 'シノン保留',       r: 0.358, w: 0.07, col: 'green' },
    { id: 'h_glock',  name: 'グロック銃弾保留', r: 0.359, w: 0.07, col: 'green' },
    { id: 'h_behe',   name: 'ベヒモス保留',     r: 0.520, w: 0.10, col: 'purple' },
    { id: 'h_ghost',  name: '幻影保留',         r: 0.682, w: 0.10, col: 'purple' },
    { id: 'h_hecate', name: 'ヘカートⅡ銃弾保留', r: 0.830, w: 0.15, col: 'red' }
  ];
  const LAMP = [
    { id: 'l_white',  name: 'BoBランプ 白', r: 0.030, w: 0.05, col: '#e8edf2' },
    { id: 'l_blue',   name: 'BoBランプ 青', r: 0.122, w: 0.08, col: '#4aa3ff' },
    { id: 'l_green',  name: 'BoBランプ 緑', r: 0.263, w: 0.12, col: '#39d98a' },
    { id: 'l_purple', name: 'BoBランプ 紫', r: 0.534, w: 0.18, col: '#b46bff' },
    { id: 'l_red',    name: 'BoBランプ 赤', r: 0.740, w: 0.22, col: '#ff3b3b' },
    { id: 'l_rb',     name: 'BoBランプ 虹', r: 1.000, w: 0.05, col: 'rb', only: 'lt' }
  ];
  const YOKOKU = [
    { id: 'y_next',   name: '入賞時次回予告',       r: 0.885, w: 0.08 },
    { id: 'y_target', name: '狙われるシノン',       r: 0.637, w: 0.12 },
    { id: 'y_strong', name: '最強の証明予告',       r: 0.803, w: 0.08 },
    { id: 'y_scope',  name: 'スコープ予告（赤）',   r: 0.835, w: 0.08 },
    { id: 'y_kill',   name: '全員殺してやるムービー', r: 0.855, w: 0.08 },
    { id: 'y_one',    name: '残り1％ムービー',      r: 0.852, w: 0.06 },
    { id: 'y_dive',   name: 'DIVE',                 r: 0.920, w: 0.10 }
  ];
  // 当たりは必ずどれか1つ。only でないものの w は、合計が1になるように下でそろえる
  const REACH = [
    { id: 'r_normal',  name: 'ノーマルリーチ',               r: 0.005, w: 0.02, est: 1 },
    { id: 'r_weapon',  name: 'キリト：新たなる武器',         r: 0.124, w: 0.03, sp: 1 },
    { id: 'r_cowboy',  name: 'キリト：レッツチャレンジ',     r: 0.248, w: 0.04, sp: 1 },
    { id: 'r_photon',  name: 'キリト：フォトンソードとの出会い', r: 0.360, w: 0.06, sp: 1 },
    { id: 'r_truth',   name: 'キリト：真実の探求者',         r: 0.728, w: 0.16, sp: 1 },
    { id: 'r_dungeon', name: 'シノン：地下ダンジョン',       r: 0.295, w: 0.05, sp: 1 },
    { id: 'r_long',    name: 'シノン：集団戦ロングレンジ',   r: 0.405, w: 0.08, sp: 1 },
    { id: 'r_ice',     name: 'シノン：氷の狙撃手',           r: 0.577, w: 0.13, sp: 1 },
    { id: 'r_short',   name: 'シノン：集団戦ショートレンジ', r: 0.751, w: 0.18, sp: 1 },
    { id: 'r_death',   name: 'デス・ガン：死銃',             r: 0.673, w: 0.15, sp: 1 },
    { id: 'r_world',   name: '銃の世界',                     r: 0.522, w: 0.07, sp: 1 },
    { id: 'r_check6',  name: 'CHECK-SIX',                    r: 1.000, w: 0.03, sp: 1 },
    { id: 'r_crimson', name: '紅の記憶',                     r: 0.528, w: 0.05, sp: 1, only: 'lt' },
    { id: 'r_entry',   name: 'BoBエントリーリーチ',          r: 0.129, w: 0.04, sp: 1, only: 'lt' },
    { id: 'r_trauma',  name: 'トラウマ全回転',               r: 1.000, w: 0, sp: 1, only: 'big' }
  ];
  const ALL = {}; [HOLD, LAMP, YOKOKU, REACH].forEach(l => l.forEach(e => ALL[e.id] = e));
  const WN = REACH.filter(e => !e.only).reduce((a, e) => a + e.w, 0); REACH.forEach(e => { if (!e.only) e.w /= WN; });
  const W_LT = REACH.filter(e => e.only === 'lt').reduce((a, e) => a + e.w, 0);

  const pick = (ws, rnd) => { let r = rnd(); for (let i = 0; i < ws.length; i++) { r -= ws[i]; if (r < 0) return i; } return -1; };
  const digit = (rnd, not) => { let d; do { d = 1 + Math.floor(rnd() * 8); } while (d === not); return d; };

  function make(setting) {
    const S = SETTINGS[setting], ltRate = S.big + S.mid + S.lt, q = 1 - S.p;
    // その演出が、当たり全体の何割で出るか → 信頼度に合うハズレの割合
    const lt3 = S.mid + S.lt;                                  // EPILOGUE 以外でLTに入る当たり
    const shareReach = (e) => e.only === 'big' ? S.big : e.only === 'lt' ? lt3 * e.w : e.w * (lt3 * (1 - W_LT) + (1 - ltRate));
    const share = (e) => e.only === 'lt' ? ltRate * e.w : e.w;
    const missOf = (e, sh) => e.r >= 1 ? 0 : S.p * sh * (1 - e.r) / e.r / q;
    const miss = {};
    [HOLD, LAMP, YOKOKU].forEach(l => l.forEach(e => miss[e.id] = missOf(e, share(e)))); REACH.forEach(e => miss[e.id] = missOf(e, shareReach(e)));
    const pickMiss = (list, rnd) => list[pick(list.map(e => miss[e.id]), rnd)] || null;

    // 通常時の1回転。戻り値 { hit, kind:'EPILOGUE'|'PHANTOM'|'BOB'|'JUDGE', pay, next:null|'YOSEN'|'KIRITO'|'FINALS', hold, lamp, yokoku[], reach, digits }
    function drawNormal(rnd, phantom, force) {
      const s = { hit: false, yokoku: [], next: null };
      if (force ? force !== 'miss' : rnd() < S.p) {
        s.hit = true; const r = rnd(), k = force && force !== 'hit' ? force : r < S.big ? 'big' : r < S.big + S.mid ? 'mid' : r < ltRate ? 'lt' : 'ng';
        if (k === 'big') { s.kind = 'EPILOGUE'; s.pay = 1500; s.next = 'KIRITO'; }
        else if (k === 'mid') { s.kind = phantom ? 'PHANTOM' : 'BOB'; s.pay = 450; s.next = phantom ? 'FINALS' : 'YOSEN'; }
        else if (k === 'lt') { s.kind = rnd() < SPEC.BOB_DIRECT ? 'BOB' : 'JUDGE'; s.pay = 300; s.next = 'YOSEN'; }
        else { s.kind = 'JUDGE'; s.pay = 300; }
        const lt = !!s.next, ok = (e) => !e.only || lt;
        const h = HOLD[pick(HOLD.map(e => e.w), rnd)], l = LAMP[pick(LAMP.map(e => ok(e) ? e.w : 0), rnd)];
        s.hold = h ? h.id : null; s.lamp = l ? l.id : null;
        YOKOKU.forEach(e => { if (rnd() < e.w) s.yokoku.push(e.id); });
        if (k === 'big') s.reach = 'r_trauma';
        else { const c = REACH.filter(e => e.only !== 'big'); s.reach = c[Math.max(0, pick(c.map(e => e.only ? (lt ? e.w : 0) : e.w * (lt ? 1 - W_LT : 1)), rnd))].id; }
        const d = lt && rnd() < 0.2 ? 7 : digit(rnd, 7); s.digits = [d, d, d];          // 7揃いはLTに入る時だけ（割合は推定）
      } else {
        const h = pickMiss(HOLD, rnd), l = pickMiss(LAMP, rnd), re = pickMiss(REACH, rnd);
        s.hold = h ? h.id : null; s.lamp = l ? l.id : null; s.reach = re ? re.id : null;
        YOKOKU.forEach(e => { if (rnd() < miss[e.id]) s.yokoku.push(e.id); });
        const a = digit(rnd, 7); s.digits = re ? [a, digit(rnd, a), a] : [a, digit(rnd), digit(rnd, a)];
      }
      return s;
    }
    const hint = (kind, rnd, c) => { const w = hintW(kind, +setting, c || {}); let r = rnd() * w.reduce((a, b) => a + b, 0); for (let i = 0; i < w.length; i++) { r -= w[i]; if (r < 0) return i; } return 0; };
    const drawPhantom = (rnd, afterLT) => rnd() < (afterLT ? SPEC.PHANTOM_END : SPEC.PHANTOM_NG);
    // 右打ち中の1発。n＝何発目か（0〜2）。戻り値 { hit, pay, next }
    function drawBullet(rnd, mode, n, force) {
      const M = SPEC.MODES[mode], p = M.hit ? M.hit[n] : 1;
      if (force === 'miss' && M.hit) return { hit: false };
      if (force === undefined && rnd() >= p) return { hit: false };
      const i = typeof force === 'number' ? force : pick(M.tbl.map(x => x[0]), rnd), t = M.tbl[i < 0 ? M.tbl.length - 1 : i];
      return { hit: true, pay: t[1], next: t[2] };
    }

    // ---- 計算上の値 ----
    const keep = (m) => 1 - SPEC.MODES[m].hit.reduce((a, x) => a * (1 - x), 1);
    const V = { YOSEN: 0, KIRITO: 0, FINALS: 0, DEATH: 0, END: 0 };      // そのモードに入ってから終わるまでの平均の払い出し
    for (let k = 0; k < 3000; k++) Object.keys(V).forEach(m => { const M = SPEC.MODES[m]; V[m] = (M.hit ? keep(m) : 1) * M.tbl.reduce((a, [w, pay, nx]) => a + w * (pay + V[nx]), 0); });
    // PHANTOMモードで次の当たりを迎える割合（当たり1回ごとの行き来が落ち着いた所）
    const ph = ltRate * SPEC.PHANTOM_END + (1 - ltRate) * SPEC.PHANTOM_NG;
    const perHit = S.big * (1500 + V.KIRITO) + S.mid * (450 + (1 - ph) * V.YOSEN + ph * V.FINALS) + S.lt * (300 + V.YOSEN) + (1 - ltRate) * 300;
    const THEORY = { P: S.p, LT: ltRate, KEEP_YOSEN: keep('YOSEN'), KEEP_FINALS: keep('FINALS'), VALUE: V, PHANTOM: ph, PER_HIT: perHit, BORDER: SPEC.BALLS_PER_1K / (S.p * perHit * SPEC.NET) };
    return { setting: +setting, S, miss, THEORY, drawNormal, drawPhantom, drawBullet, hint };
  }
  return { SPEC, SETTINGS, HINT, MEAN, hintW, HOLD, LAMP, YOKOKU, REACH, ALL, make };
})();
if (typeof module !== 'undefined') module.exports = SaoSpec;
