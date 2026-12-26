// =========================================================================
// fx.js（g1.0）: 液晶の演出（見せ方だけ。抽選・出玉には関わらない）
//   ・Fx.bg       ：液晶の背景を切り替える（画像の名前 or null＝通常時のステージ。Fx.setNormal で変える）
//   ・Fx.slam     ：画像を大きく叩きつける（光と揺れつき）
//   ・Fx.band     ：横長の画像を帯で出す（上下は同じ絵をぼかして敷く）
//   ・Fx.slide    ：キャラを横から乗り出させる
//   ・Fx.glass    ：画面が割れる
//   ・Fx.bloom    ：彼岸花が下から咲く ／ Fx.higan：液晶の下の彼岸花の役物を光らせる
//   ・Fx.flash・Fx.shake・Fx.clear
// =========================================================================
'use strict';
const Fx = (() => {
  const $ = (id) => document.getElementById(id);
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const layer = () => $('fxl');
  const IMG = (n) => `img/${n}.webp`;
  // 画像を先に読んでおく（初めて出す時に白くならないように）。一度に全部は読まず、使う順に少しずつ
  //   0＝開いてすぐ／1＝通常時の予告・リーチ／2＝当たり・ジャッジメント／3＝RUSH。当たったら boost() で残りを急いで読む
  const PRE = [
    'bg_bar btn_push btn_lever fx_glass c_lize_glass hold_purple hold_red hold_kaneki2 frame_red',
    'hold_white hold_blue hold_green hold_gold hold_rb bg_mask_close bg_mask_open t_mask_line t_boku t_ha t_ghoul c_lize_hit fx_chain cut_kaneki_eye c_eyeclose bg_tunnel bg_cafe bg_bar_touka bg_kaigi c_nishio c_vs_tsuki c_vs_scrap c_hinami c_unknown_blond t_climax c_clx_mono c_clx_col c_clx_col_m c_tooru c_amon_dame c_vs_amon c_hankaku_t c_hankaku c_fukuro c_lize c_kakugo c_charge',
    'bg_rainbow bg_higanbana c_bokuha c_kuishu bg_fire n_3000 c_judgement c_judge4 c_shachi c_yamori_cut c_ayato_cut c_kurona_cut c_7500 btn_push_chain btn_lever_kagune n_4500 n_6000 logo_7500 c_omedeto c_plus1500 c_bonus_end c_kaneki_win c_boku_card c_hitowo c_miushinawanai bg_kakugan c_kakusei c_kk_eyeglass c_kk_yuki c_kk_mouth bg_red c_kk_redeye c_kk_redhair c_kk_hair c_kk_white c_kk_kuishuda c_kk_vs1 c_kk_vs2 c_kk_kuwarete c_kk_shikata c_kaneki_neon lz_eye_g lz_eye_b lz_eye_r lz_white lz_rb1 lz_rb2 c_lize_rb',
    'c_migiuchi bg_road logo_rush5 hud_mode_def hud_nokori hud_gem hud_total hud_card_def hud_card_totsu hud_card_lize c_kaneki_mono c_kaneki_line bg_genko c_uwa_title c_uwa_bg cnt3 cnt2 cnt1 t_last_neon t_last c_soredeii bg_space1 premium_frame c_result c_rush_hall bg_blood c_minna c_mamoru_p c_mamoru_g c_ayato bg_space2 c_ranbu c_tsuki_mono c_tsuki_rb d1 d2 d3 ' + [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => 'ng_' + n + ' nr_' + n).join(' ') + ' ng_plus'
  ].map(t => t.split(' '));
  const got = {}, queue = []; let lanes = 0, maxLanes = 3;
  const load = (n) => got[n] || (got[n] = new Promise(r => { const i = new Image(); i.onload = i.onerror = () => r(); i.src = IMG(n); }));
  function pump() { while (lanes < maxLanes && queue.length) { const n = queue.shift(); if (got[n]) continue; lanes++; load(n).then(() => { lanes--; pump(); }); } }
  function preload() {
    const opened = new Promise(r => document.readyState === 'complete' ? r() : window.addEventListener('load', r, { once: true }));      // 画面が開ききるのを待ってから
    Promise.all(PRE[0].map(load).concat(opened)).then(() => { maxLanes = Math.min(maxLanes, 2); queue.push(...PRE[1], ...PRE[2]); pump(); });
    setTimeout(() => { queue.push(...PRE[3]); pump(); }, 60000);      // RUSH の絵は、当たった時か1分後
  }
  function boost() { maxLanes = 6; queue.unshift(...PRE[2].concat(PRE[3]).filter(n => !got[n])); pump(); }   // 当たった：当たりと RUSH の絵を先に
  // これから使う絵がそろうまで待つ（読み終わっていれば待たない。遅い回線でも ms で打ち切る）
  const need = (names, ms = 1500) => { const p = names.filter(n => n); return Promise.race([Promise.all(p.map(load)), sleep(ms)]); };

  let bgNow = null, normal = 'bg_bar';
  function setNormal(n) { const was = bgNow === normal; normal = n; if (was) bg(null); }
  // 上の方に顔や文字がある絵は、役物を避けて少し多めに下げる（%）
  const LOWER = { c_kuishu: 9, c_bokuha: 7, c_soredeii: 8, c_amon_dame: 8, c_minna: 6, c_uwa_title: 7, c_yamori_cut: 6, c_ayato_cut: 5, c_bonus_end: 5, c_kurona_cut: 4 };
  const SHRINK = { c_boku_card: 84, c_hitowo: 84, c_miushinawanai: 84, c_tooru: 84, c_amon_dame: 86, c_minna: 80, c_soredeii: 80 };
  function bg(name) {
    name = name || normal;              // null＝通常時の背景（ステージ）
    if (name === bgNow) return;
    bgNow = name;
    const a = $('bgA'), b = $('bgB');
    // 文字が上や端で見切れる絵は、少し小さくして下に寄せる（周りは同じ絵を暗くして埋める）
    if (name && SHRINK[name]) { const k = SHRINK[name]; b.style.backgroundImage = `url(${IMG(name)}), linear-gradient(rgba(0,0,0,.62),rgba(0,0,0,.62)), url(${IMG(name)})`; b.style.backgroundSize = `${k}% auto, cover, cover`; b.style.backgroundPosition = '50% 100%, center, center'; b.style.backgroundRepeat = 'no-repeat'; }
    else { b.style.backgroundImage = name ? `url(${IMG(name)})` : ''; b.style.backgroundSize = /^c_clx_/.test(name || '') ? '100% 100%' : ''; b.style.backgroundPosition = ''; b.style.backgroundRepeat = ''; }   // クライマックスは目の重ねと同じ伸ばし方にする（ずれないように）
    b.classList.toggle('def', !name); b.style.filter = (name === normal && /^bg_(bar|kaigi|cafe)/.test(name)) ? 'brightness(.8)' : name === 'bg_fire' ? 'brightness(.6)' : '';      // 炎は暗めにして、金の数字を浮かせる
    b.style.opacity = 1;
    setTimeout(() => { a.style.backgroundImage = b.style.backgroundImage; a.classList.toggle('def', !name); a.style.filter = b.style.filter; a.style.backgroundSize = b.style.backgroundSize; a.style.backgroundPosition = b.style.backgroundPosition; a.style.backgroundRepeat = b.style.backgroundRepeat; b.style.opacity = 0; }, 260);
  }
  function add(html, cls) { const d = document.createElement('div'); d.className = 'fx ' + (cls || ''); d.innerHTML = html || ''; layer().appendChild(d); return d; }
  function clear(keep) { [...layer().children].forEach(c => { if (!keep || !c.matches(keep)) c.remove(); }); }
  const soft = () => document.body.classList.contains('soft');      // 設定「光と揺れ：ひかえめ」
  function flash(col = '#fff', ms = 260, op = .85) {
    if (soft()) { op *= .3; ms = Math.max(ms, 450); }
    const f = $('flash'); f.style.transition = 'none'; f.style.background = col; f.style.opacity = op;
    requestAnimationFrame(() => { f.style.transition = `opacity ${ms}ms ease-out`; f.style.opacity = 0; });
  }
  function shake(power = 1) { if (soft()) return; const l = $('lcdIn'); l.classList.remove('shk', 'shk2'); void l.offsetWidth; l.classList.add(power > 1 ? 'shk2' : 'shk'); }
  // 画像を叩きつける。w は液晶の幅に対する％、y は中心の高さ（％）
  function slam(name, o = {}) {
    const w = o.w || 100, y = o.y == null ? 50 : o.y;
    const d = add(`<img src="${IMG(name)}" alt="">`, 'slam ' + (o.cls || ''));
    d.style.cssText = `left:${(o.x == null ? 50 : o.x) - w / 2}%;width:${w}%;top:${y + 4}%`;   // 役物で上が隠れるので、重心を下に   // x：横の中心（%）
    if (o.flash !== false) flash(o.col || '#fff', 300, .9);
    if (o.shake !== false) shake(o.power || 1);
    if (typeof GS !== 'undefined' && o.snd !== false) { if ((o.power || 1) > 1) GS.slam(); else GS.don(); }
    return d;
  }
  function band(name, o = {}) {
    const d = add(`<div class="bandBg" style="background-image:url(${IMG(name)})"></div><img src="${IMG(name)}" alt="">`, 'band ' + (o.cls || ''));
    flash('#fff', 260, .6);
    return d;
  }
  function slide(name, o = {}) {
    const d = add(`<img src="${IMG(name)}" alt="">`, 'slide ' + (o.from === 'left' ? 'fromL' : 'fromR') + ' ' + (o.cls || ''));
    return d;
  }
  function glass(quiet) {          // quiet：音を出さない（先バレの手落ちで割れる時は、先バレ音だけを聞かせる）
    const d = add('', 'glass'); d.style.backgroundImage = `url(${IMG('fx_glass')})`; d.style.mixBlendMode = 'normal';
    flash('#fff', 200, 1); shake(2);
    if (typeof GS !== 'undefined' && !quiet) GS.glass();
    return d;
  }
  // 鎖が切れる：鎖の絵を6つに割って、外へ飛ばす
  const SHARDS = [['0 0,55% 0,42% 34%,0 28%', -70, -40, -28], ['55% 0,100% 0,100% 36%,42% 34%', 70, -44, 24], ['0 28%,42% 34%,50% 58%,0 66%', -90, 6, -20], ['42% 34%,100% 36%,100% 62%,50% 58%', 90, 2, 22], ['0 66%,50% 58%,58% 100%,0 100%', -64, 60, 26], ['50% 58%,100% 62%,100% 100%,58% 100%', 66, 64, -30]];
  function chainBreak() {
    shake(2);
    return add(SHARDS.map(([c, x, y, r]) => `<i style="clip-path:polygon(${c});--x:${x}%;--y:${y}%;--r:${r}deg"></i>`).join(''), 'chainBrk');
  }
  function bloom() { return null; }      // 彼岸花が上から出る演出はやめた（邪魔なので）
  // 彼岸花の役物：0＝消灯、1＝点灯（テンパイ）、2＝少し開く（SP・VS）、3＝液晶の下からせり上がって満開（図柄揃い）。col 'rb'＝虹
  function higan(lv, col) {
    const h = $('higan'); if (!h) return; lv = lv === true ? 1 : +lv || 0;
    h.classList.toggle('on', lv > 0); h.classList.toggle('l2', lv === 2); h.classList.toggle('l3', lv === 3); h.classList.toggle('rb', lv > 0 && col === 'rb');
    if (!lv) petals(false);
  }
  // 彼岸花の背景：図柄の後ろに、下から咲いて花びらが舞う（おめでたい場面だけ）
  function petals(on) { const p = $('petals'); if (p) p.classList.toggle('on', !!on); }
  // 数字の表示（出玉のカウントなど）
  function count(el, from, to, ms, skip) {      // skip()：true を返したら最後の数字まで飛ばす
    return new Promise(res => {
      const t0 = performance.now();
      const step = () => { const t = (skip && skip()) ? 1 : Math.min(1, (performance.now() - t0) / ms); el.textContent = Math.round(from + (to - from) * t).toLocaleString(); if (t < 1) requestAnimationFrame(step); else res(); };
      step();
    });
  }
  return { preload, boost, need, soft, bg, setNormal, get normal() { return normal; }, add, clear, flash, shake, slam, band, slide, chainBreak, glass, bloom, higan, petals, count, sleep };
})();
