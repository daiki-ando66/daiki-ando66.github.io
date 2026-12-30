// =========================================================================
// art.js（p0.23）: 絵の一覧。絵が届くまでは、番号と名前を書いた「仮の枠」を出す
//   ・絵が届いたら img/ に置いて、その行に file を足す（例：file: 'sinon_ice.webp'）。ほかは直さなくてよい
//   ・size：bg＝縦長で液晶いっぱい、cut＝縦長の一枚絵、logo＝背景が透明の文字やロゴ、part＝部品
// =========================================================================
'use strict';
const ART = [
  { id: 'st_normal', bg: 'bg_normal', name: '通常時のステージ', size: 'bg', use: 'ふだんの背景' },
  { id: 'st_yosen', bg: 'bg_bob_y', name: 'BoB予選の背景', size: 'bg', use: 'LT中' },
  { id: 'st_kirito', bg: 'st_kirito', name: 'Phantom BREAK VSキリト', size: 'bg', use: '特化ZONE' },
  { id: 'st_finals', bg: 'bg_bob_f', name: 'BoB FINALS の背景', size: 'bg', use: '上位LT中' },
  { id: 'st_death', bg: 'st_death', name: 'Phantom BREAK VSデス・ガン', size: 'bg', use: '上位特化ZONE' },
  { id: 'st_end', name: 'Phantom BREAK ジ・エンド', size: 'bg', use: '最上位特化ZONE' },
  { id: 'r_weapon', name: 'キリト：新たなる武器', size: 'cut', use: 'リーチ' },
  { id: 'r_cowboy', pic: 'r_cowboy', cap: 'レッツチャレンジ', name: 'キリト：レッツチャレンジ', size: 'cut', use: 'リーチ' },
  { id: 'r_photon', name: 'キリト：フォトンソードとの出会い', size: 'cut', use: 'リーチ' },
  { id: 'r_truth', pic: 'r_truth', cap: '真実の探求者', name: 'キリト：真実の探求者', size: 'cut', use: 'リーチ' },
  { id: 'r_dungeon', name: 'シノン：地下ダンジョン', size: 'cut', use: 'リーチ' },
  { id: 'r_long', bg: 'bg_sp1', name: 'シノン：集団戦ロングレンジ', size: 'cut', use: 'リーチ' },
  { id: 'r_ice', bg: 'bg_sp1', name: 'シノン：氷の狙撃手', size: 'cut', use: 'リーチ' },
  { id: 'r_short', name: 'シノン：集団戦ショートレンジ', size: 'cut', use: 'リーチ' },
  { id: 'r_death', name: 'デス・ガン：死銃', size: 'cut', use: 'リーチ' },
  { id: 'r_world', name: '銃の世界', size: 'cut', use: 'リーチ' },
  { id: 'r_check6', name: 'CHECK-SIX', size: 'cut', use: '出たら当たり' },
  { id: 'r_crimson', name: '紅の記憶', size: 'cut', use: 'リーチ（当たればLT）' },
  { id: 'r_entry', name: 'BoBエントリーリーチ', size: 'cut', use: 'リーチ（当たればLT）' },
  { id: 'r_trauma', name: 'トラウマ全回転', size: 'cut', use: 'EPILOGUE BONUS' },
  { id: 'y_next', name: '入賞時次回予告', size: 'cut', use: '予告' },
  { id: 'y_target', name: '狙われるシノン', size: 'cut', use: '予告' },
  { id: 'y_strong', name: '最強の証明', size: 'cut', use: '予告' },
  { id: 'y_scope', name: 'スコープ（赤）', size: 'cut', use: '予告' },
  { id: 'y_kill', name: '全員殺してやるムービー', size: 'cut', use: '予告' },
  { id: 'y_one', name: '残り1％ムービー', size: 'cut', use: '予告' },
  { id: 'y_dive', name: 'DIVE', size: 'cut', use: '予告' },
  { id: 'b_epi', name: 'EPILOGUE BONUS', size: 'logo', use: '1500個の当たり' },
  { id: 'b_bob', logo: 'b_bob', bg: 'bg_normal', name: 'BoB BONUS', size: 'logo', use: '300個か450個の当たり' },
  { id: 'b_phantom', name: 'PHANTOM BONUS', size: 'logo', use: 'FINALSへ直行する当たり' },
  { id: 'b_judge', pic: 'b_judge', name: 'BoB JUDGE', size: 'cut', use: 'LTに入るかの勝負' },
  { id: 'b_win', pic: 'b_win', cap: 'LT突入', name: 'JUDGE 成功', size: 'cut', use: 'LT突入' },
  { id: 'b_lose', name: 'JUDGE 失敗', size: 'cut', use: '通常時へ' },
  { id: 'b_big', name: 'BIG BONUS', size: 'logo', use: 'LT中の1500個' },
  { id: 'b_small', name: 'LT中の300個', size: 'logo', use: 'LT中の300個' },
  { id: 's_aim', see: 2, name: '弾丸を撃つ構え', size: 'cut', use: 'LT中の1発' },
  { id: 's_hit', see: 1, name: '命中', size: 'cut', use: 'LT中の当たり' },
  { id: 's_miss', see: 1, name: '外れ', size: 'cut', use: 'LT中のハズレ' },
  { id: 's_revive', name: '復活（シノンの顔アップ）', size: 'cut', use: '3発目のあとの復活' },
  { id: 'e_result', pic: 'res_01_sk1', bg: 'bg_result', name: 'リザルト：シノン＆キリト①', size: 'cut', use: 'LTの終わり（設定示唆）' },
  { id: 'p_frame', name: '筐体の枠と役物', size: 'part', use: '画面のまわり' },
  { id: 'p_logo', name: '台のロゴ', size: 'logo', use: '上の帯とホール' },
  { id: 'p_digit', name: '図柄 1〜8', size: 'part', use: '今はグール999の数字を借用' },
  { id: 'p_hold', name: '保留 8種類', size: 'part', use: '今はグール999の宝石を借用' },
  { id: 'e_res2', pic: 'res_02_sk2', bg: 'bg_result', name: 'リザルト：シノン＆キリト②', size: 'cut', use: 'LTの終わり（設定示唆）' },
  { id: 'e_res3', pic: 'res_03_sinon', bg: 'bg_result', name: 'リザルト：シノン', size: 'cut', use: 'LTの終わり（設定示唆）' },
  { id: 'e_res4', pic: 'res_04_shino', bg: 'bg_result', name: 'リザルト：詩乃', size: 'cut', use: 'LTの終わり（設定示唆）' },
  { id: 'e_res5', pic: 'res_05_rest', bg: 'bg_result', name: 'リザルト：休息', size: 'cut', use: 'LTの終わり（設定示唆）' },
  { id: 'e_res6', pic: 'res_06_asuna', bg: 'bg_result', name: 'リザルト：明日奈', size: 'cut', use: 'LTの終わり（設定示唆）' },
  { id: 'e_res7', pic: 'res_07_festival', bg: 'bg_result', name: 'リザルト：夏祭り', size: 'cut', use: 'LTの終わり（設定示唆）' }
];
const Art = (() => {
  const by = {}; ART.forEach((a, i) => { a.no = i + 1; by[a.id] = a; });
  // pic がある場面は、その絵があれば絵だけを出す。cap があれば、場面の名前を重ねる
  // logo がある場面は、透明のロゴを、暗くした bg の上に出す
  // see がある場面（LT の1発ごと）は、背景の絵が見えるように枠を敷かない。2＝名前も出さない
  // bg がある場面は、専用の絵が届くまでSP背景の上に番号と名前だけを重ねる
  const html = (id) => { const a = by[id]; if (a.see && FX.ok('bg_bob_y')) return `<div class="ph on">${a.see === 2 ? '' : `<b>${a.name}</b>`}</div>`; if (a.pic && FX.ok(a.pic)) return `<img class="art top" src="${FX.img(a.pic)}" alt="${a.name}">${a.cap ? `<b class="cap ${id}">${a.cap}</b>` : ''}`; if (a.logo && FX.ok(a.logo)) return `${FX.ok(a.bg) ? `<img class="art dim" src="${FX.img(a.bg)}" alt="">` : ''}<img class="bLogo" src="${FX.img(a.logo)}" alt="${a.name}">`; if (a.size === 'bg' && a.bg && FX.ok(a.bg)) return `<img class="art" src="${FX.img(a.bg)}" alt="${a.name}">`; if (!a.file && a.bg && FX.ok(a.bg)) return `<img class="art" src="${FX.img(a.bg)}" alt=""><div class="ph on"><small>仮の枠 No.${a.no}</small><b>${a.name}</b></div>`; return a.file ? `<img class="art" src="img/${a.file}" alt="${a.name}">` : `<div class="ph ${a.size}"><small>仮の枠 No.${a.no}</small><b>${a.name}</b></div>`; };
  return { by, html, missing: () => ART.filter(a => !a.file) };
})();

const BULLET = 'ui_ic_1_h';                               // LT の残り弾数に使う絵（弾数パネルの下に3本重ねる）
// ---- 部品の画像（img/ に置いた静的な WebP）。[ ] の1つ＝1組。組の全部が読めた時だけ使い、欠けていれば今までの表示のまま ----
const seq = (p, a, b) => Array.from({ length: b - a + 1 }, (_, i) => p + (a + i));
//   まだ読まない絵（使う時にここへ足す）：sym_9（使わない）、ui_ic_1・ui_ic_1_v（弾の斜め・縦向き）、ui_meter_full（枠とゲージ量が空の絵と合わない）
//   読む順番（段）：0＝開いてすぐ、1＝通常時の予告・リーチ、2＝当たり、3＝LT、4＝リザルト。当たったら 2・3 を急いで読む（fx.js の boost）
//   まだ無い絵も書いてある。置いたら自動で有効になり、無い間は何も描かない（README の表）
const one = (t) => t.split(' ').map(n => [n]);
// 設定示唆の絵。並びは spec.js の HINT.trophy・HINT.coin と同じ
const TROPHY = ['', 'trophy_bronze', 'trophy_silver', 'trophy_gold', 'trophy_zebra', 'trophy_rainbow'], COIN = ['coin_white', 'coin_blue', 'coin_green', 'coin_purple', 'coin_red', 'coin_black', 'coin_gold'];
const PARTS = [
  [seq('sym_', 1, 8), ...one('hold_sinon hold_base ui_meter_empty ui_meter_bar bg_normal frame_main yk_sinon_idle'), ['btn_wing_l', 'btn_core', 'btn_wing_r']],
  [...one('hold_run hold_photon hold_kirito hold_glock hold_behe hold_ghost hold_hecate lamp_rb frame_blue frame_red'), ['frame_rb0', 'frame_rb1', 'frame_rb2'], ...one('ui_ic_10 nc_pct bg_sp1 ui_btn_ex cu_glock cu_white cu_red cu_rb cu_lock cu_50 cu_get fx_pfla ui_mash_btn r_cowboy r_truth'), seq('nc_', 0, 9), ['tx_go'], [...seq('tx_fin_', 1, 4), 'tx_fin_all'],
    ...one('ui_meter_base fx_beam_wipe fx_lines_warm fx_lines_purple fx_band_red fx_flare_red')],
  // 役物（yaku.js）の11枚は名前の頭が ch_・yk_・lg_
  [seq('nr_', 0, 9), ...one('ch_eye_g ch_eye_r yk_sinon yk_sinon_p yk_sinon_m yk_sinon_r yk_hecate yk_hecate_p yk_hecate_m lg_judge lg_judge_f fx_flare_purple ui_clock'), ...one('fx_boom_green fx_shards_green b_bob b_judge b_win'), ['tx_end_t', 'tx_end_b', 'tx_end_all']],
  [...one('ui_lt_reels ui_bullet_rack ui_bullet_3pack ui_open_unit ui_cnt_panel ui_rem_base ui_stage_tag ui_gren ui_scope fx_smoke'), [BULLET], ...one('bg_bob_y bg_bob_f frame_gold frame_purple tx_reload tx_start tx_last fx_flare_green bg_sp2 bg_result hint_rb hint_zebra tx_ready tx_right tx_finals tx_cont tx_pbreak st_kirito st_death'), ...one(COIN.join(' ')), ...one(TROPHY.slice(1).join(' '))],
  // 4＝リザルトの絵。大きいので最後に読む
  one('res_01_sk1 res_02_sk2 res_03_sinon res_04_shino res_05_rest res_06_asuna res_07_festival')
];
// 数字なしの台に数字を重ねる位置（台の画像に対する%。x・y＝数字の中心、h＝数字の高さ）。絵に合わせてここだけ直す
const PLATE = { ui_cnt_panel: { x: 50, y: 56, h: 46 }, ui_rem_base: { x: 54.5, y: 22, h: 36 } };
// 分割文字：part を順に出してから all にまとめる（row＝横並び、col＝上下、ms＝まとめた後の長さ）
//   fin＝「決めろ！」決着ボタン・最後の弾の直前、go＝「撃ち抜け」押し込み・射撃の瞬間、gg＝「GG」LT突入が決まった時
const TX = { go: { part: [], all: 'tx_go', ms: 700 }, fin: { part: seq('tx_fin_', 1, 4), all: 'tx_fin_all', dir: 'row', ms: 700 }, gg: { part: ['tx_end_t', 'tx_end_b'], all: 'tx_end_all', dir: 'col', ms: 900 } };
