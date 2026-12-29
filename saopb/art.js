// =========================================================================
// art.js（p0.7）: 絵の一覧。絵が届くまでは、番号と名前を書いた「仮の枠」を出す
//   ・絵が届いたら img/ に置いて、その行に file を足す（例：file: 'sinon_ice.webp'）。ほかは直さなくてよい
//   ・size：bg＝縦長で液晶いっぱい、cut＝縦長の一枚絵、logo＝背景が透明の文字やロゴ、part＝部品
// =========================================================================
'use strict';
const ART = [
  { id: 'st_normal', name: '通常時のステージ', size: 'bg', use: 'ふだんの背景' },
  { id: 'st_yosen', name: 'BoB予選の背景', size: 'bg', use: 'LT中' },
  { id: 'st_kirito', name: 'Phantom BREAK VSキリト', size: 'bg', use: '特化ZONE' },
  { id: 'st_finals', name: 'BoB FINALS の背景', size: 'bg', use: '上位LT中' },
  { id: 'st_death', name: 'Phantom BREAK VSデス・ガン', size: 'bg', use: '上位特化ZONE' },
  { id: 'st_end', name: 'Phantom BREAK ジ・エンド', size: 'bg', use: '最上位特化ZONE' },
  { id: 'r_weapon', name: 'キリト：新たなる武器', size: 'cut', use: 'リーチ' },
  { id: 'r_cowboy', name: 'キリト：レッツチャレンジ', size: 'cut', use: 'リーチ' },
  { id: 'r_photon', name: 'キリト：フォトンソードとの出会い', size: 'cut', use: 'リーチ' },
  { id: 'r_truth', name: 'キリト：真実の探求者', size: 'cut', use: 'リーチ' },
  { id: 'r_dungeon', name: 'シノン：地下ダンジョン', size: 'cut', use: 'リーチ' },
  { id: 'r_long', name: 'シノン：集団戦ロングレンジ', size: 'cut', use: 'リーチ' },
  { id: 'r_ice', name: 'シノン：氷の狙撃手', size: 'cut', use: 'リーチ' },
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
  { id: 'b_bob', name: 'BoB BONUS', size: 'logo', use: '300個か450個の当たり' },
  { id: 'b_phantom', name: 'PHANTOM BONUS', size: 'logo', use: 'FINALSへ直行する当たり' },
  { id: 'b_judge', name: 'BoB JUDGE', size: 'cut', use: 'LTに入るかの勝負' },
  { id: 'b_win', name: 'JUDGE 成功', size: 'cut', use: 'LT突入' },
  { id: 'b_lose', name: 'JUDGE 失敗', size: 'cut', use: '通常時へ' },
  { id: 'b_big', name: 'BIG BONUS', size: 'logo', use: 'LT中の1500個' },
  { id: 'b_small', name: 'LT中の300個', size: 'logo', use: 'LT中の300個' },
  { id: 's_aim', name: '弾丸を撃つ構え', size: 'cut', use: 'LT中の1発' },
  { id: 's_hit', name: '命中', size: 'cut', use: 'LT中の当たり' },
  { id: 's_miss', name: '外れ', size: 'cut', use: 'LT中のハズレ' },
  { id: 's_revive', name: '復活（シノンの顔アップ）', size: 'cut', use: '3発目のあとの復活' },
  { id: 'e_result', name: 'リザルト：シノン＆キリト①', size: 'cut', use: 'LTの終わり（設定示唆）' },
  { id: 'p_frame', name: '筐体の枠と役物', size: 'part', use: '画面のまわり' },
  { id: 'p_logo', name: '台のロゴ', size: 'logo', use: '上の帯とホール' },
  { id: 'p_digit', name: '図柄 1〜8', size: 'part', use: '今はグール999の数字を借用' },
  { id: 'p_hold', name: '保留 8種類', size: 'part', use: '今はグール999の宝石を借用' },
  { id: 'e_res2', name: 'リザルト：シノン＆キリト②', size: 'cut', use: 'LTの終わり（設定示唆）' },
  { id: 'e_res3', name: 'リザルト：シノン', size: 'cut', use: 'LTの終わり（設定示唆）' },
  { id: 'e_res4', name: 'リザルト：詩乃', size: 'cut', use: 'LTの終わり（設定示唆）' },
  { id: 'e_res5', name: 'リザルト：休息', size: 'cut', use: 'LTの終わり（設定示唆）' },
  { id: 'e_res6', name: 'リザルト：明日奈', size: 'cut', use: 'LTの終わり（設定示唆）' },
  { id: 'e_res7', name: 'リザルト：夏祭り', size: 'cut', use: 'LTの終わり（設定示唆）' }
];
const Art = (() => {
  const by = {}; ART.forEach((a, i) => { a.no = i + 1; by[a.id] = a; });
  const html = (id) => { const a = by[id]; return a.file ? `<img class="art" src="img/${a.file}" alt="${a.name}">` : `<div class="ph ${a.size}"><small>仮の枠 No.${a.no}</small><b>${a.name}</b></div>`; };
  return { by, html, missing: () => ART.filter(a => !a.file) };
})();
