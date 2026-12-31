// =========================================================================
// theend.js（p0.33）: 最上位の上乗せ特化「Phantom BREAK ジ・エンド」の見せ方
//   ・見せ方だけ。続くか・何個かは spec.js で決まった後に受け取る。くじは vrnd（抽選と別の乱数）
//   ・rise＝昇格（VSデス・ガンで昇格を引いた時）、judge＝滞在中の継続ジャッジ1回、over＝終わって VSデス・ガンへ戻る画面
//   ・場面は VIEW に1つずつある。絵は全部画像で、動きは index.html の .te。絵がそろっていない時（ok() が false）は、ほかの上乗せ特化と同じ見せ方になる
// =========================================================================
'use strict';
const TheEnd = (() => {
  const NEED = ['bg_sp2', 'st_death', 'tx_br_1', 'tx_br_2', 'tx_br_3', 'tx_br_4', 'tx_br_5', 'cut_the_end_moon', 'fx_slash_red', 'fx_ring_red', 'tx_the_end_flash', 'bg_the_end', 'tx_the_end', 'yk_sinon_gun', 'tx_warn_1', 'tx_warn_2', 'tx_warn_3', 'cut_aim', 'tx_shoot_r', 'tx_shoot_g'];
  const ok = () => NEED.every(FX.ok), LINES = 5, WARN = 700;
  const im = (n, c = '', alt = '') => FX.ok(n) ? `<img class="${c}" src="${FX.img(n)}" alt="${alt}">` : '', num = (n) => numHTML(n);
  let d = null;
  const put = (c, html) => { if (!d || !d.isConnected) d = fx('', ''); d.className = 'fx full te ' + c; d.innerHTML = html; return d; };
  const VIEW = {
    show: () => put('teShow', im('bg_sp2', 'art', "IT'S SHOW TIME")),
    line: (i) => put('teLine l' + i, im(i % 2 ? 'ch_death' : 'st_death', 'art') + im('tx_br_' + (i + 1), 'br')),
    moon: () => put('teMoon', im('cut_the_end_moon', 'art')),
    flash: (k) => put('teFlash k' + k, im('bg_the_end', 'art') + im('tx_the_end_flash', 'lo', 'THE END')),
    title: () => put('teTitle', im('bg_the_end', 'art') + im('tx_the_end', 'lo', 'Phantom BREAK ジ・エンド')),
    start: (pay) => put('teStart', im('bg_the_end', 'art') + im('tx_the_end', 'lo') + DROP() + `<span class="n">${num('+' + pay)}</span>`),
    warn: (i) => put('teWarn w' + i, im('bg_the_end', 'art') + im('tx_warn_' + (i + 1), 'wa', ['DANGER', 'DEAD OR ALIVE', 'JUDGEMENT'][i])),
    shoot: (gold) => put('teShoot' + (gold ? ' gold' : ''), im('cut_aim', 'art') + im(gold ? 'tx_shoot_g' : 'tx_shoot_r', 'sh', '撃ち込め')),
    drop: () => put('teDrop', DROP()),
    over: (got, total) => put('teOver', im('bg_the_end', 'art') + `<div class="g">${im('tx_now', 'tn', '今回の獲得')}<span>${num('+' + got)}</span></div><div class="g to">${im('tx_total', 'tt', 'TOTAL')}<span>${numHTML(total, 'ng')}</span></div>`),
    next: () => { d.insertAdjacentHTML('beforeend', `<div class="nx">${im('tx_next', 'ne', 'next')}${im('tx_pbreak', 'pb', 'Phantom BREAK')}${im('lg_vs_death', 'vd', 'VS デス・ガン')}</div>`); return d; }
  };
  // 役物：シノンが銃を構えて落ちてくる。銃だけの絵（yk_hecate）は、2丁に見えるので重ねない
  const DROP = () => `<div class="si">${Art.SINON()}</div>`;
  const bang = (px) => { SX('slam', 'gashan'); FX.shake($('cab'), px, 320); buzz([80]); };

  // ---- 昇格。約8秒。昇格が決まってから出すので、当たり外れの示唆にはならない ----
  //   IT'S SHOW TIME → 毛筆のセリフ5つ → 満月と赤い一閃 → THE END を3段で叩きつける → 題 → 役物と +1500
  //   full＝false は、題から（同じ LT で2回目から）。液晶を押しても題まで飛ぶ
  async function rise(pay = 1500, full = true) {
    let cut = !full; const w = async (ms) => { if (cut) return; const t = performance.now(); await wait(ms); if (performance.now() - t < ms / speed() - 60) cut = true; };
    clearFx(); d = null; Show.winEnd(); aura('hot'); skippable = true;
    if (!cut) { VIEW.show(); flash(); S('hit', true); GS.play('impact'); FX.shake($('cab'), 16, 560); buzz([300]); await w(1000); }
    for (let i = 0; i < LINES && !cut; i++) { VIEW.line(i); bang(i === LINES - 1 ? 15 : 7); await w(i === LINES - 1 ? 620 : 400); }
    if (!cut) { VIEW.moon(); S('heart'); await w(750); }
    if (!cut) { d.classList.add('cutd'); FX.burst('fx_slash_red', speed()); SX('cut', 'slash'); S('shot'); FX.shake($('lcd'), 9, 260); await w(480); }
    for (let k = 0; k < 3 && !cut; k++) { VIEW.flash(k); if (k !== 1) flash('soft'); bang(10 + k * 4); if (k === 2) { FX.burst('fx_ring_red', speed()); GS.play('impact'); buzz([260]); } await w(k === 2 ? 700 : 380); }
    skippable = false; VIEW.title(); flash(); S('fanfare'); bang(12); FX.burst('fx_ring_red', speed()); await wait(950);
    VIEW.start(pay); aura('hot', true); Show.rumble('r', 700); SX('slam', 'gashan'); FX.shake($('cab'), 14, 420); await wait(650);
    aura('rb', true); Show.rumble('rb', 1200); S('hit', true); FX.burst('fx_pfla', speed()); flash('soft'); await wait(1150);
    clearFx(); d = null; flash('soft');
  }

  // ---- 継続ジャッジ ----
  //   警告の帯3枚（この間に連打すると命中率が見える）→「撃ち込め」→ 押すか、少し待つと撃つ → シノンの役物が落ちれば継続
  //   v＝その回転の命中率。帯の色と金の文字は v だけで決める（70%以上で金、100% だけ震える）。on＝続くか
  //   まれに、割れて暗くなってから役物が落ちてくる（復活）。暗くなる所までは、外れと絵も長さも同じ。100% と出した時は、復活にしない
  const WAIT = 2500;
  let force = [];                                                  // テスト用。true＝復活にする、false＝しない
  async function judge(v, on) {
    const f = force.length ? force.shift() : null, rev = on && (f != null ? f : v < 1 && vrnd() < RATE.endRev), gold = (v = f && v >= 1 ? .5 : v) >= HOT; let run = true;      // テストで復活を選んだ時は、100% と出さない
    clearFx(); d = null; VIEW.warn(0); const g = gauge(true), p = openRate(v, WARN * 3, shown(g)).then(() => { run = false; });
    for (let i = 0; i < 3 && run; i++) { if (i) VIEW.warn(i); SX('cut', 'vin'); S('heart'); FX.shake($('lcd'), 6, 240); await Promise.race([wait(WARN), p]); } await p;
    VIEW.shoot(gold); SX('slam', 'gashan'); FX.shake($('lcd'), 10); if (v >= 1) { aura('rb', true); Show.rumble('r', 1000); } else aura('hot', gold); await wait(450); await waitPush(false, rushAuto ? 900 : WAIT);      // LTオートの間は、待つのを短くする
    S('shot'); if (on && !rev) return drop(1000);      // 続く時は、押した瞬間に役物が落ちて虹になる
    FX.burst('fx_slash_red', speed()); await wait(90); { await Show.miss(2, () => { clearFx(); fx('', 'full blk'); }); await wait(700); }
    clearFx(); d = null; if (!on) return;
    S('puchun'); await drop(1000);
  }
  // 上乗せ特化で続いた瞬間（VSキリト・VSデス・ガンも同じ）：虹の背景に、シノンの役物が落ちる。割れたように見えるので、破片（fx_shards）は出さない。虹は次の Show.up が消す
  async function drop(ms) { clearFx(); d = null; Show.glow(); VIEW.drop(); aura('rb', true); Show.rumble('rb', 1000); flash(); S('hit', true); GS.play('impact'); FX.burst('fx_pfla', speed()); FX.shake($('cab'), 17, 560); buzz([400, 60, 200]); await wait(ms); clearFx(); d = null; }

  // ---- 終わり。祝う光と音は出さない。今回の獲得と TOTAL → 次は VSデス・ガン ----
  async function over(got, total) { clearFx(); d = null; aura(); S('end'); VIEW.over(got, total); await wait(1500); VIEW.next(); SX('cut', 'slash'); FX.shake($('lcd'), 6, 240); await wait(1500); clearFx(); d = null; }
  return { ok, rise, judge, drop, over, VIEW, NEED, force: (a) => { force = a; } };
})();
