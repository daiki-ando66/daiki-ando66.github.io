// =========================================================================
// show.js（p0.37）: 見せ場の作り。決着（当たり・外れ）の瞬間、レバブル、リーチのカット割り
//   ・見せ方だけ。抽選（spec.js）で決まった結果を受け取って見せる。結果が出る前の動き・長さは、当たりでも外れでも同じにする
//   ・当たり＝押した（引き切った）瞬間に、光・虹・音・揺れ・役物を全部同時に出す。間に何もはさまない
//   ・外れ＝押した瞬間に画面が割れ、色が抜け、破片になって落ちる
//   ・使うのは画像と transform・opacity・filter・clip-path だけ。絵が無い物は出さない
// =========================================================================
'use strict';
const Show = (() => {
  // ---- レバブル：ボタンの震え・音・スマホの振動を、必ずそろえて出す ----
  //   震えるのは激アツだけ。w＝白（信頼度70%以上の先バレ・予告・リーチ。custom.js の HOT）、r＝赤（当たり濃厚）。BoB JUDGE・LT・上乗せ特化では w を使わず、震えたら必ず当たり、rb＝虹（当たりの告知・復活）
  let rT = 0;
  function rumble(col = 'w', ms = 900) {
    const p = $('push'); p.dataset.v = col; p.classList.add('vibe'); GS.lever(col, ms / 1000 / speed());
    buzz(col === 'w' ? [120, 50, 160] : [200, 60, 200, 60, 400]); clearTimeout(rT); rT = setTimeout(() => p.classList.remove('vibe'), ms / speed());
  }

  // ---- 当たり ----
  //   0秒：光・虹・音・揺れ。左下にのぞいていたシノンが、銃を持って画面の真ん中へ飛び出す → 0.9秒：そろった図柄を叩きつける
  //   reels＝false は、図柄を出さない場面（BoB JUDGE の成功）
  const LEAP = 900, SLAM = 2100;
  const glow = () => { $('rb').innerHTML = FX.ok('fx_pfla') ? `<img src="${FX.img('fx_pfla')}" alt="">` : ''; $('lcd').classList.add('dopa'); aura('rb', false); };      // 虹の背景
  const sinon = () => { if (FX.ok('yk_sinon_gun')) fx(Art.SINON(), 'leap'); };      // 左下から真ん中へ飛び出すシノン
  const aim = () => { if (FX.ok('yk_sinon_gun')) fx(Art.SINON(), 'full aimW'); };                  // 左上から銃を構えて出るシノン。銃口の先（Yaku.target）にスコープが落ちる
  async function win(reels = true) {
    const l = $('lcd').classList; Scope.fire(true); clearFx(); clearInterval(rollT); l.remove('small', 'hot', 'mono'); glow(); l.add('lead'); lamp('l_rb'); flash(); S('hit', true); GS.play('impact'); buzz([400, 60, 120, 40, 120, 40, 700]);
    FX.shake($('cab'), 16, 560); FX.burst('tx_go', speed()); FX.burst('fx_boom_green', speed()); FX.burst('fx_shards_green', speed());
    sinon();
    skippable = true; await wait(LEAP);
    if (reels) { l.remove('lead'); [0, 1, 2].forEach(i => setReel(i, lastD[i])); $('reels').classList.add('win'); flash('soft'); FX.shake($('cab'), 11); SX('slam', 'gashan'); buzz([180]); await wait(SLAM); $('reels').classList.remove('win'); } else await wait(500);
    skippable = false;
  }
  const winEnd = () => { $('lcd').classList.remove('dopa', 'lead'); $('rb').innerHTML = ''; lamp(null); };

  // ---- 外れ ----
  //   今出ている場面を7つに割って落とす。lv＝1：ふつう、2：激熱や大事な勝負（割れてから落ちるまでが長い）
  const CUT = [['0 0,38% 0,50% 44%,0 30%', -26, -7], ['38% 0,78% 0,50% 44%', 6, 9], ['78% 0,100% 0,100% 38%,50% 44%', 30, 12], ['0 30%,50% 44%,22% 72%,0 66%', -34, -13], ['100% 38%,100% 80%,64% 74%,50% 44%', 34, 10], ['0 66%,22% 72%,50% 44%,46% 100%,0 100%', -14, -8], ['50% 44%,64% 74%,100% 80%,100% 100%,46% 100%', 16, 14]];
  async function miss(lv = 1, after = () => {}) {
    Scope.fire(false); const still = matchMedia('(prefers-reduced-motion:reduce)').matches, src = [...$('fxl').querySelectorAll(':scope > .full')].filter(e => e.querySelector('img')).pop() || $('bg');
    flash('soft'); SX('glass', 'gashan'); buzz([90, 30, 140]); FX.shake($('cab'), lv > 1 ? 14 : 9, 420); $('fxl').querySelectorAll(':scope > :not(.full)').forEach(e => e.remove());
    const g = FX.ok('fx_glass') ? `<img class="gl" src="${FX.img('fx_glass')}" alt="">` : '', d = document.createElement('div'); d.className = 'shat'; const pic = src.innerHTML; d.innerHTML = CUT.map(([c]) => `<i style="clip-path:polygon(${c})">${pic}${g}</i>`).join(''); $('ovl').appendChild(d);
    await wait(lv > 1 ? 620 : 360); after();
    if (!still) fly(d);
    S('pushNg'); await wait(still ? 60 : 700); d.remove();
  }
  // 割れた7つを、回しながら落とす
  const fly = (d) => [...d.children].forEach((e, i) => { const [, x, r] = CUT[i], t = (620 + i % 3 * 70) / speed(); e.animate([{ transform: 'none', opacity: 1 }, { opacity: 1, offset: .75 }, { transform: `translate(${x}%,${96 + i % 3 * 12}%) rotate(${r * 2}deg) scale(.92)`, opacity: 0 }], { duration: t, easing: 'cubic-bezier(.5,0,.9,.6)', fill: 'both' }); });
  // 弾が1発外れた時：割れた跡だけを短く残す。p＝スコープが狙っていた所（3発目は miss(2) で全部割る）
  async function hole(p) {
    flash('soft'); SX('glass', 'gashan'); buzz([60]); FX.shake($('lcd'), 7, 260);
    const d = FX.ok('fx_glass') ? fx(`<img src="${FX.img('fx_glass')}" alt="">`, 'hole') : null; if (d) { d.style.left = (p ? p[0] - 31 : 10 + vrnd() * 22) + 'cqw'; d.style.top = p ? `calc(${p[1]}cqh - 31cqw)` : 12 + vrnd() * 20 + 'cqh'; } await wait(620); if (d) d.remove();
  }

  // ---- リーチ：同じ1枚の絵を、目元の帯 → 寄り → 全身 の3カットで見せる（index.html の .film） ----
  const CUTS = [.22, .48];                                       // 2・3カット目に入る所。@keyframes film と同じ割合
  async function film(id, ms) {
    const d = scene(id); d.classList.add('film'); d.style.setProperty('--ms', ms / speed() + 'ms'); $('lcd').classList.add('small'); flash(); SX('cut', 'slash');
    await wait(ms * CUTS[0]); flash('soft'); SX('cut', 'slash'); FX.shake($('lcd'), 5, 240); await wait(ms * (CUTS[1] - CUTS[0])); flash('soft'); S('heart'); FX.shake($('lcd'), 9);
    return ms * (1 - CUTS[1]);                                   // 残りの長さ
  }

  // ---- 上乗せ特化 ----
  //   up＝1500個で継続：虹の背景に「+1500」を叩きつけ、下に合計。fall＝300個で転落：色を抜いて静かに締める（祝う音も光も出さない）
  async function up(pay, sum) {
    glow(); $('lcd').classList.add('lead'); flash(); rumble('rb', 700); FX.burst('fx_pfla', speed()); FX.shake($('cab'), 15, 520);
    const d = fx(`${pic('tx_keep', '上乗せ継続！')}<span class="a">${numHTML('+' + pay)}</span><span class="s"><small>合計</small>${numHTML('+' + sum)}</span>`, 'upN'); await wait(1250); d.remove(); winEnd();
  }
  //   ms＝見せる長さ。復活する時は、途中で切り上げる
  async function fall(name, pay, sum, ms = 1900) {
    scene('b_lose').innerHTML = `<div class="cutp mono2">${$('bg').innerHTML}</div>`; S('end');
    const d = fx(`${FX.ok(VSLOGO[Object.keys(NAME).find(k => NAME[k] === name)]) ? `<img class="tx" src="${FX.img(VSLOGO[Object.keys(NAME).find(k => NAME[k] === name)])}" alt="${name}">` : ''}${pic('tx_over', '終了')}<span class="s"><small>上乗せ合計</small>${numHTML('+' + sum)}</span><i>最後の払い出し ${pay}個</i>`, 'upN fallN'); await wait(ms); d.remove(); clearFx();
  }

  // ---- 上位に上がった時の題（VSキリト・VSデス・ガン・BoB FINALS） ----
  //   人物や景色の絵を大きく見せる → ロゴを叩きつける → 相手の名前を叩きつける。LTオートの間も縮めない。again＝同じ LT で2回目からは、絵の間を省いて短くする。液晶を押すと1段ずつ先へ
  const ENTRY = { KIRITO: ['st_kirito', 'tx_pbreak', 'lg_vs_kirito'], DEATH: ['st_death', 'tx_pbreak', 'lg_vs_death'], FINALS: ['bg_bob_f', 'tx_finals'] };
  async function entry(mode, again = false) {
    const [bg, a, b] = ENTRY[mode] || []; if (!bg || ![bg, a, b || a].every(FX.ok)) return false;
    const im = (n, c, t = '') => `<img class="${c}" src="${FX.img(n)}" alt="${t}">`, d = fx(im(bg, 'art'), `full te en en-${mode}`), hit = (px) => { SX('slam', 'gashan'); FX.shake($('cab'), px, 320); buzz([90]); }; skippable = true;
    if (!again) { flash('soft'); SX('cut', 'slash'); S('heart'); FX.shake($('lcd'), 7, 260); await wait(1000); }
    d.classList.add('t1'); d.insertAdjacentHTML('beforeend', im(a, 'e1', NAME[mode])); flash('soft'); hit(12); FX.burst(b ? 'fx_lines_purple' : 'fx_lines_warm', speed()); if (!b) S('fanfare');
    if (b) { await wait(again ? 450 : 700); d.insertAdjacentHTML('beforeend', im(b, 'e2', NAME[mode])); S('fanfare'); hit(15); }
    await wait(again ? 1100 : b ? 1500 : 1700); skippable = false; d.remove(); flash('soft'); return true;
  }

  // ---- 突然の暗転 → CHECK-SIX。出れば当たり ----
  //   全部の光と絵を消して、間を置いてから紋章を叩きつける。このあと、すぐ当たりの場面へ
  async function blackout() {
    Scope.clear(); clearFx(); lamp(null); aura(); $('lcd').classList.remove('small', 'hot'); const d = fx('', 'full te bk'); GS.hush(true); S('puchun'); buzz([40]); await wait(750);
    d.innerHTML = `<img class="bo" src="${FX.img('fx_bolt')}" alt=""><img class="em" src="${FX.img('ui_check6')}" alt="CHECK SIX">`; aura('rb', true); flash(); rumble('rb', 1100); S('hit', true); GS.play('impact'); FX.shake($('cab'), 17, 560); buzz([300, 60, 200]); await wait(950);
  }
  const canBlack = () => FX.ok('fx_bolt') && FX.ok('ui_check6');
  // ---- 復活：外れの画面をひっくり返して、シノンの目へ ----
  async function revive(ms = 1100) { clearFx(); S('puchun'); scene('s_revive'); aura('rb', true); rumble('rb', 1100); flash(); FX.burst('fx_pfla', speed()); GS.play('impact'); FX.shake($('cab'), 16, 520); buzz([200, 60, 300]); await wait(ms); clearFx(); }
  // ---- 押せないボタン：案内は出ているのに、押しても何も返ってこない → 光が全部消える → 役物。出れば1500個で継続 ----
  async function dead(ms = 1500) {
    const c = $('push').classList, g = gauge(true); if (g) g.el.classList.add('hid'); c.add('opt'); guide('mash'); pushDone = () => {}; await wait(ms); pushDone = null; c.remove('opt'); guide(); GS.hush(true); aura(); const d = fx('', 'full te bk'); await wait(520); d.remove(); await TheEnd.drop(900);
  }

  // ---- LT の当たり ----
  //   300個＝数字を叩きつける。1500個＝虹と、TOTAL が増えていくシノンの絵（s_total）
  async function big(total, pay) {
    const d = scene('b_big'), n = d.querySelector('.tot'); aura('rb', false); FX.burst('fx_pfla', speed()); winFx(); FX.shake($('cab'), 12); if (!n) return wait(900);
    for (let i = 1; i <= 14; i++) { n.innerHTML = numHTML(total + Math.round(pay * i / 14)); if (i % 3 === 0) S('coin', 2); await wait(45); } n.classList.add('end'); await wait(650);
  }
  // ---- リザルト（実機の並び） ----
  //   人物の絵 → 上乗せ特化の札が1枚ずつ → 多い時は & MORE → BONUS ×回数 → TOTAL を数え上げて叩きつける。液晶を押すと先へ進める
  //   札のロゴ（lg_vs_*）が無い間は、特化の背景の絵を帯に切り抜いて名前を重ねる
  const RUN = { KIRITO: ['lg_vs_kirito', 'st_kirito', 'VS キリト'], DEATH: ['lg_vs_death', 'st_death', 'VS デス・ガン'], END: ['lg_vs_end', 'st_death', 'ジ・エンド'] }, ROW = 3, MAX = 6;
  const pic = (n, t) => FX.ok(n) ? `<img class="tx" src="${FX.img(n)}" alt="${t}">` : `<b>${t}</b>`, gold = (n) => numHTML(n, 'ng');
  const runHTML = ({ m, n }) => { const [lg, bg, name] = RUN[m]; return `<div class="run r-${m}">${FX.ok(lg) ? `<img class="lg" src="${FX.img(lg)}" alt="${name}">` : `<i>${FX.ok(bg) ? `<img src="${FX.img(bg)}" alt="">` : ''}</i><b>${name}</b>`}<span>${gold(String(n).padStart(5, '0'))}<small>Hits</small></span></div>`; };
  const resultHTML = (chain, total, runs) => `<div class="runs" style="--n:${Math.min(ROW, runs.length)}">${runs.slice(0, MAX).map(runHTML).join('')}${runs.length > MAX ? `<div class="more">${pic('tx_more', '& MORE')}</div>` : ''}</div><div class="ln bo">${pic('tx_bonus', 'BONUS')}<em>×</em><span>${gold(chain)}</span></div><div class="ln to">${pic('tx_total', 'TOTAL')}<span class="n">${gold(total)}</span><small>Hits</small></div>`;
  async function result(chain, total, runs) {
    if (total >= 10000) aura('finals');                             // 1万個を超えたら金の枠
    S('result'); skippable = true; await wait(900); const d = fx(resultHTML(chain, total, runs), 'result go'), n = d.querySelector('.n'), on = (e) => e.classList.add('on'), step = runs.length > 3 ? 190 : 330;
    for (const e of d.querySelectorAll('.run')) { on(e); SX('cut', 'slash'); FX.shake($('lcd'), 5, 160); await wait(step); }
    const m = d.querySelector('.more'); if (m) { on(m); SX('slam', 'gashan'); flash('soft'); FX.shake($('lcd'), 11); await wait(600); }
    on(d.querySelector('.bo')); SX('cut', 'slash'); await wait(380); n.innerHTML = gold(0); on(d.querySelector('.to'));
    for (let i = 1; i <= 20; i++) { n.innerHTML = gold(Math.round(total * i / 20)); if (i % 3 === 0) S('coin', 2); await wait(45); }
    n.classList.add('hit'); SX('slam', 'gashan'); flash('soft'); FX.shake($('cab'), 10); buzz([140]); await wait(500); skippable = false;
  }
  return { result, resultHTML, rumble, glow, sinon, aim, win, winEnd, miss, hole, film, big, up, fall, entry, blackout, canBlack, revive, dead };
})();
