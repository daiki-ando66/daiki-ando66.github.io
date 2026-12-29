// =========================================================================
// spec.js（g0.1）: グール999 の抽選だけを集めたファイル（画面には触らない）
//   ・内部の当たりを先に決め、そのあと「どう見せるか」を別に抽選する
//   ・数値の出典：nana-press・p-town・ちょんぼりすた・P-WORLD（元は HAZUSE の解析）。2026-12-21 調査
//   ・信頼度は解析の値。出現率（当たりのうち、その演出が出る割合）は解析に無いので（推定）
//     ハズレで出る割合は「信頼度が解析の値になる」ように逆算する
//   ・「当たり」は図柄揃い（HYPER喰種BONUS）のこと。喰種CHARGE は演出の信頼度に数えない
// =========================================================================
'use strict';
const GSpec = (() => {
  const SPEC = {
    ZORO: 1 / 999.0,          // 図柄揃い（ヘソ）
    CHARGE: 1 / 538.8,        // 喰種CHARGE（アイコン停止）。合算 約1/349.9
    JUDGE_OK: 0.50,           // 図柄揃い → ジャッジメント成功で 7500個＋RUSH、失敗で 3000個
    CHARGE_UP: 0.005,         // CHARGE が 7500個＋RUSH に昇格
    RUSH: 1 / 7.7, ST: 5,     // HYPER喰種RUSH：5回転のST（継続 約50%）
    LOOP: 0.50,               // RUSH中の当たり：3000個のあと 50% で 3000個上乗せをくり返す（喰MAXループ）
    SHUKU: 0.05,              // ボーナス開始時の「6000祝福」（当たり全体の約5%）
    // 表示の出玉（約）。持ち玉に入るのは 10R＝1400、2R＝280（打ち込んだ分を引く）
    PAY: { BONUS3000: 3000, BONUS7500: 7500, CHARGE: 300, RUSH3000: 3000, UP3000: 3000 },
    NET: 14 / 15,
    BALLS_PER_1K: 250, YEN_PER_BALL: 4,
    BORDER: 30.3              // 等価ボーダー（1,000円あたり）
  };
  const Z = SPEC.ZORO, C = SPEC.CHARGE, QZ = 1 - Z, QM = 1 - Z - C;

  // ---- 演出の表：r＝信頼度（解析）、w＝当たりのうち出る割合（推定）、only＝その当たりだけで出る ----
  // 保留（入賞した時に色が決まる）
  const HOLD = [
    { id: 'h_flash',  name: '点滅保留', r: 0.02, w: 0.03 },
    { id: 'h_blue',   name: '青保留',   r: 0.05, w: 0.08 },
    { id: 'h_green',  name: '緑保留',   r: 0.10, w: 0.10 },
    { id: 'h_purple', name: '紫保留',   r: 0.21, w: 0.14 },
    { id: 'h_red',    name: '赤保留',   r: 0.88, w: 0.25 },
    { id: 'h_gold',   name: '金保留',   r: 1.00, w: 0.08 },
    { id: 'h_rb',     name: '虹保留',   r: 1.00, w: 0.02, only: 'rush', note: 'RUSH突入濃厚' }
  ];
  // 予告（それぞれ別に抽選。1回転に重なって出ることもある）
  const YOKOKU = [
    { id: 'y_kaneki',  name: '金木保留変化（鎖が切れない）', r: 0.05, w: 0.03, group: '金木保留変化', gr: 0.21 },
    { id: 'y_kaneki2', name: '金木保留変化（鎖が切れる）',   r: 1.00, w: 0.12, group: '金木保留変化', gr: 0.21 },
    { id: 'y_lize',    name: '誘惑のリゼ予告',               r: 0.80, w: 0.15 },
    { id: 'y_hand',    name: '喰MAXハンド落下',              r: 0.71, w: 0.20, group: '喰MAXハンド落下', gr: 0.72 },
    { id: 'y_hand2',   name: '喰MAXハンド落下（落下音・低音）', r: 1.00, w: 0.02, group: '喰MAXハンド落下', gr: 0.72 },
    { id: 'y_mask',    name: '決意のマスク予告（僕はもう迷わない）', r: 0.79, w: 0.12, group: '決意のマスク予告', gr: 0.81 },
    { id: 'y_mask2',   name: '決意のマスク予告（僕は喰種だ）', r: 1.00, w: 0.01, group: '決意のマスク予告', gr: 0.81 }
  ];
  // リーチ（当たりは必ずどれか1つ。合計 w＝1）。sp＝長い演出
  //   ru＝当たった時に RUSH になる割合（daiki の決め：長く作り込んだリーチほど高い）。w×ru の合計は必ず 0.5 にする（RUSH に入る確率は変えない）
  const REACH = [
    { id: 'r_normal',   name: 'ノーマルリーチ',           r: 0.001, w: 0.07, ru: .10, note: '約0.1%（推定）' },
    { id: 'r_katto',    name: 'ロングリーチ（葛藤）',      r: 0.35, w: 0.05, ru: .2375 },
    { id: 'r_ue',       name: 'ロングリーチ（餓え）',      r: 0.45, w: 0.08, ru: .2375 },
    { id: 'r_tencho',   name: 'キャラリーチ（店長）',      r: 0.33, w: 0.055, ru: .2375 },
    { id: 'r_touka',    name: 'キャラリーチ（董香）',      r: 0.33, w: 0.055, ru: .2375 },
    { id: 'r_scrapper', name: 'バトルSP（スクラッパー）',  r: 0.12, w: 0.03, ru: .31, sp: 1 },
    { id: 'r_tsukiyama',name: 'バトルSP（月山）',          r: 0.13, w: 0.03, ru: .31, sp: 1 },
    { id: 'r_nishio',   name: 'バトルSP（西尾）',          r: 0.18, w: 0.04, ru: .31, sp: 1 },
    { id: 'r_family',   name: 'エピソードリーチ（家族）',  r: 0.51, w: 0.12, ru: .39, sp: 2 },
    { id: 'r_kyoteki',  name: 'エピソードリーチ（強敵）',  r: 0.92, w: 0.10, ru: .50, sp: 2, note: '90%以上' },
    { id: 'r_yamori',   name: '喰種クライマックスSP（ヤモリ）', r: 0.73, w: 0.11, ru: .80, sp: 2 },
    { id: 'r_amon',     name: '喰種クライマックスSP（亜門）',   r: 0.92, w: 0.08, ru: .80, sp: 2, note: '90%以上' },
    { id: 'r_hankaku',  name: '半赫者SP',                  r: 0.81, w: 0.10, ru: .86, sp: 2 },
    { id: 'r_fukoroshi',name: '不殺の梟',                  r: 0.80, w: 0.07, ru: .86, sp: 2 },
    { id: 'r_zenkai',   name: '全回転リーチ',              r: 1.00, w: 0.01, ru: 1, sp: 2 }
  ];
  // ジャッジメントバトル（図柄揃いのあと。RUSHに入るかを決める）。f＝出る割合（推定）
  const JUDGE = [
    { id: 'j_shachi', name: 'ジャッジメント（鯱）',         r: 0.25, f: 0.35 },
    { id: 'j_yamori', name: 'ジャッジメント（ヤモリ）',     r: 0.40, f: 0.35 },
    { id: 'j_ayato',  name: 'ジャッジメント（絢都）',       r: 0.75, f: 0.20 },
    { id: 'j_kurona', name: 'ジャッジメント（クロナ＆ナシロ）', r: 1.00, f: 0.10 }
  ];
  const JUDGE_PREM = [   // 出たら RUSH突入濃厚
    { id: 'jp_vcon',  name: 'デバイスがV-コン' },
    { id: 'jp_rl',    name: 'ルーレットが右→左' },
    { id: 'jp_lamp',  name: '赫眼ランプ点灯' },
    { id: 'jp_all',   name: 'ルーレットが全部クロナ＆ナシロ' }
  ];
  // RUSH中（1回転ごと）
  const R = SPEC.RUSH, QR = 1 - R;
  const RHOLD = [
    { id: 'rh_red', name: 'RUSH 赤保留', r: 0.90, w: 0.12, note: '90%以上' },
    { id: 'rh_rb',  name: 'RUSH 虹保留', r: 1.00, w: 0.03 }
  ];
  //   RUSH中：リーチになったらチャンス。daiki の希望で、弱いリーチも半分前後は当たるように上げてある（解析は 直撃24・鯱15・ヤモリ20・絢都34・VSヤモリ32・救出29%）。
  //   変わるのはハズレの時にリーチになる割合だけで、当たる確率（1/7.7）は同じ
  const RREACH = [
    { id: 'rr_direct',  name: '直撃当り（赫眼あおり）',     r: 0.50, w: 0.25 },
    { id: 'rr_shachi',  name: '瞬間決着SP（鯱）',           r: 0.45, w: 0.08 },
    { id: 'rr_yamori',  name: '瞬間決着SP（ヤモリ）',       r: 0.50, w: 0.08 },
    { id: 'rr_ayato',   name: '瞬間決着SP（絢都）',         r: 0.55, w: 0.10 },
    { id: 'rr_kurona',  name: '瞬間決着SP（クロナ＆ナシロ）', r: 0.95, w: 0.06, note: '90%以上' },
    { id: 'rr_byamori', name: '喰種バトルSP（ヤモリ）',     r: 0.50, w: 0.10, sp: 1 },
    { id: 'rr_bayato',  name: '喰種バトルSP（絢都）',       r: 0.67, w: 0.10, sp: 1 },
    { id: 'rr_amon',    name: '亜門決戦リーチ',             r: 0.70, w: 0.07, sp: 1 },
    { id: 'rr_kyushutsu', name: '救出リーチ',               r: 0.50, w: 0.05, sp: 1 },
    { id: 'rr_ookui',   name: '大食いの気まぐれ',           r: 0.85, w: 0.02, sp: 1 },
    { id: 'rr_hoshoku', name: '捕食リーチ',                 r: 0.88, w: 0.02, sp: 1 },
    { id: 'rr_ranbu',   name: '乱舞リーチ',                 r: 0.60, w: 0.06, sp: 1 },
    { id: 'rr_zenkai',  name: 'RUSH 全回転リーチ',          r: 1.00, w: 0.01, sp: 1 }
  ];

  // ハズレで出る割合（1回転あたり）
  const missRate = (p, q, e, share) => e.r >= 1 ? 0 : p * e.w * (share || 1) * (1 - e.r) / e.r / q;
  HOLD.forEach(e => e.miss = missRate(Z, QZ, e, e.only === 'rush' ? SPEC.JUDGE_OK : 1));
  YOKOKU.forEach(e => e.miss = missRate(Z, QZ, e));
  REACH.forEach(e => e.miss = missRate(Z, QM, e));
  RHOLD.forEach(e => e.miss = missRate(R, QR, e));
  RREACH.forEach(e => e.miss = missRate(R, QR, e));
  // ジャッジメント：成功率の合計が 50% になるように「濃厚パターン」の割合 π を決める（クロナ＆ナシロは daiki の決めで RUSH確定。解析は90%以上）
  const jBase = JUDGE.reduce((a, j) => a + j.f * j.r, 0);
  const PI = (SPEC.JUDGE_OK - jBase) / (1 - jBase);             // 約4.3%
  const okW = JUDGE.map(j => (1 - PI) * j.f * j.r / SPEC.JUDGE_OK);
  const ngW = JUDGE.map(j => (1 - PI) * j.f * (1 - j.r) / (1 - SPEC.JUDGE_OK));

  const RE_RUSH = REACH.map(e => e.w * e.ru / SPEC.JUDGE_OK), RE_3000 = REACH.map(e => e.w * (1 - e.ru) / (1 - SPEC.JUDGE_OK));      // RUSH の当たり／3000 の当たりで、どのリーチが出るか
  const pickIdx = (ws, rnd) => { let r = rnd(), i = 0; for (; i < ws.length; i++) { r -= ws[i]; if (r < 0) return i; } return -1; };
  const pickMiss = (list, rnd) => { let r = rnd(); for (const e of list) { r -= e.miss; if (r < 0) return e; } return null; };
  // 図柄は 1〜8（見た目だけ。当たりの確率には関係なし）
  const digit = (rnd, not) => { let d; do { d = 1 + Math.floor(rnd() * 8); } while (d === not); return d; };

  // ---- 通常時の1回転（入賞した時に全部決める＝先読みできる） ----
  //   戻り値 { k:'miss'|'zoro'|'charge', rush, up, hold, yokoku:[], reach, tenpai, digits:[l,c,r], judge }
  function drawNormal(rnd, force) {
    const s = { k: 'miss', yokoku: [] };
    const r0 = rnd();
    if (force) s.k = force; else if (r0 < Z) s.k = 'zoro'; else if (r0 < Z + C) s.k = 'charge';
    if (s.k === 'zoro') {
      s.rush = rnd() < SPEC.JUDGE_OK;
      // 保留
      let i = pickIdx(HOLD.map(e => e.w), rnd); let h = HOLD[i];
      if (h && h.only === 'rush' && !s.rush) h = null;                  // 虹はRUSHの時だけ（RUSHにならない当たりでは保留変化なし）
      s.hold = h ? h.id : null;
      YOKOKU.forEach(e => { if (rnd() < e.w) s.yokoku.push(e.id); });
      // 同じグループの予告は1つだけ（強い方）
      dedupeGroups(s);
      // RUSH かどうかは先に決まっている。RUSH の当たりには長いリーチ、3000 の当たりには短いリーチを多めに振り分ける（全回転は RUSH だけ）。当たり全体での出る割合は、どのリーチも w のまま
      s.reach = REACH[Math.max(0, pickIdx(s.rush ? RE_RUSH : RE_3000, rnd))].id;
      s.tenpai = s.reach === 'r_zenkai' || (s.rush && rnd() < 0.10) ? 7 : digit(rnd, 7);       // 7テンパイ＝RUSH当り濃厚（当たりの約5%、推定）
      s.digits = [s.tenpai, s.tenpai, s.tenpai];
      s.judge = drawJudge(s.rush, rnd);
    } else {
      const h = pickMiss(HOLD, rnd); s.hold = h ? h.id : null;
      YOKOKU.forEach(e => { if (rnd() < e.miss) s.yokoku.push(e.id); });
      dedupeGroups(s);
      if (s.k === 'charge') {
        s.up = rnd() < SPEC.CHARGE_UP; s.rush = s.up;
        const a = digit(rnd), b = digit(rnd, a); s.digits = [a, b, digit(rnd)];   // アイコン停止（バラケ目）
      } else {
        const re = pickMiss(REACH, rnd);
        if (re) { s.reach = re.id; s.tenpai = digit(rnd, 7); s.digits = [s.tenpai, digit(rnd, s.tenpai), s.tenpai]; }
        else { const a = digit(rnd), b = digit(rnd, a); s.digits = [a, digit(rnd), b]; }
      }
    }
    return s;
  }
  function dedupeGroups(s) {
    const seen = {};
    s.yokoku = s.yokoku.filter(id => { const e = Y[id]; if (!e.group) return true; if (seen[e.group]) return false; seen[e.group] = 1; return true; });
  }
  function drawJudge(rush, rnd) {
    if (rush && rnd() < PI / SPEC.JUDGE_OK) {
      const p = JUDGE_PREM[Math.floor(rnd() * JUDGE_PREM.length)];
      return { prem: p.id, op: JUDGE[3 - Math.floor(rnd() * 2)].id };   // 濃厚パターンの相手は絢都かクロナ＆ナシロ
    }
    const ws = rush ? okW : ngW, tot = ws.reduce((a, b) => a + b, 0);
    const i = pickIdx(ws.map(w => w / tot), rnd);
    return { op: JUDGE[Math.max(0, i)].id };
  }

  // ---- RUSH中の1回転 ----
  function drawRush(rnd, force) {
    const s = { hit: force != null ? !!force : rnd() < R };
    if (s.hit) {
      const i = pickIdx(RHOLD.map(e => e.w), rnd); s.hold = i >= 0 ? RHOLD[i].id : null;
      s.reach = RREACH[Math.max(0, pickIdx(RREACH.map(e => e.w), rnd))].id;
      const d = digit(rnd); s.digits = [d, d, d];
    } else {
      const h = pickMiss(RHOLD, rnd); s.hold = h ? h.id : null;
      const re = pickMiss(RREACH, rnd); s.reach = re ? re.id : null;
      const a = digit(rnd); s.digits = s.reach ? [a, digit(rnd, a), a] : [a, digit(rnd, a), digit(rnd)];
    }
    return s;
  }
  // RUSH中の当たりの出玉：3000個＋喰MAXループ（50%で3000個ずつ）
  function drawRushPay(rnd) {
    let loops = 0; while (rnd() < SPEC.LOOP) loops++;
    const shuku = loops > 0 && rnd() < SPEC.SHUKU / SPEC.LOOP;      // 上乗せの一部は開始時の「6000祝福」で見せる
    return { loops, shuku, disp: SPEC.PAY.RUSH3000 + loops * SPEC.PAY.UP3000 };
  }

  // ---- 名前の一覧（画面・データ用） ----
  const Y = {}; YOKOKU.forEach(e => Y[e.id] = e);
  const ALL = {};
  [HOLD, YOKOKU, REACH, JUDGE, RHOLD, RREACH].forEach(list => list.forEach(e => ALL[e.id] = e));
  JUDGE_PREM.forEach(e => ALL[e.id] = Object.assign({ r: 1, note: 'RUSH突入濃厚' }, e));
  const GROUPS = [
    { id: 'hold', title: '保留（通常時）', list: HOLD },
    { id: 'yokoku', title: '予告（通常時）', list: YOKOKU },
    { id: 'reach', title: 'リーチ（通常時）', list: REACH },
    { id: 'judge', title: 'ジャッジメント（RUSH突入の成否）', list: JUDGE.concat(JUDGE_PREM.map(e => ALL[e.id])), judge: true },
    { id: 'rhold', title: '保留（RUSH中）', list: RHOLD },
    { id: 'rreach', title: 'リーチ・予告（RUSH中）', list: RREACH }
  ];

  // ---- 理論値（試算用） ----
  const P_HIT = Z + C;                                       // 初当たり（CHARGE込み）
  const P_RUSH_IN = Z * SPEC.JUDGE_OK + C * SPEC.CHARGE_UP;  // 1回転あたり RUSH に入る確率
  const KEEP = 1 - Math.pow(QR, SPEC.ST);                    // RUSH継続率 約49.9%
  const RUSH_HIT_AVG = SPEC.PAY.RUSH3000 + SPEC.PAY.UP3000 * SPEC.LOOP / (1 - SPEC.LOOP);   // 1回 平均6000個
  const RUSH_AVG = SPEC.PAY.BONUS7500 + RUSH_HIT_AVG * KEEP / (1 - KEEP);                    // RUSH込みの平均（7500＋RUSH）
  const THEORY = { P_HIT, P_RUSH_IN, KEEP, RUSH_HIT_AVG, RUSH_AVG, PI };

  return { SPEC, HOLD, YOKOKU, REACH, JUDGE, JUDGE_PREM, RHOLD, RREACH, ALL, GROUPS, THEORY, drawNormal, drawRush, drawRushPay };
})();
if (typeof module !== 'undefined') module.exports = GSpec;
