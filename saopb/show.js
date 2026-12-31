// =========================================================================
// show.js（p0.33）: 見せ場の作り。決着（当たり・外れ）の瞬間、レバブル、リーチのカット割り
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
    glow(); $('lcd').classList.add('lead'); flash(); rumble('rb', 700); winFx(); FX.burst('fx_pfla', speed()); FX.shake($('cab'), 15, 520);
    const d = fx(`${pic('tx_keep', '上乗せ継続！')}<span class="a">${numHTML('+' + pay)}</span><span class="s"><small>合計</small>${numHTML('+' + sum)}</span>`, 'upN'); await wait(1250); d.remove(); winEnd();
  }
  async function fall(name, pay, sum) {
    scene('b_lose').innerHTML = `<div class="cutp mono2">${$('bg').innerHTML}</div>`; S('end');
    const d = fx(`${FX.ok(VSLOGO[Object.keys(NAME).find(k => NAME[k] === name)]) ? `<img class="tx" src="${FX.img(VSLOGO[Object.keys(NAME).find(k => NAME[k] === name)])}" alt="${name}">` : ''}${pic('tx_over', '終了')}<span class="s"><small>上乗せ合計</small>${numHTML('+' + sum)}</span><i>最後の払い出し ${pay}個</i>`, 'upN fallN'); await wait(1900); d.remove(); clearFx();
  }

  // ---- ジ・エンド昇格（最上位の上乗せ特化に入る時だけ）。約6秒 ----
  //   当たった瞬間から直に入る（ふだんの「上乗せ継続」は出さない）。昇格が決まってから出すので、当たり外れの示唆にはならない
  //   暗転と赤い目 → シノンが狙う → 3発撃ち込んでひびが増える → デス・ガンが砕け散る → IT'S SHOW TIME → 虹の中に THE・END を叩きつける。液晶を押すと題まで飛ぶ。full＝false は題だけ（同じ LT で2回目から）
  const HITS = [[34, 30], [68, 52], [48, 38]];
  async function theEnd(full = true) {
    const l = $('lcd').classList, im = (n, c) => FX.ok(n) ? `<img class="${c}" src="${FX.img(n)}" alt="">` : '', dg = im('st_death', 'art');
    let cut = !full; const w = async (ms) => { if (cut) return; const t = performance.now(); await wait(ms); if (performance.now() - t < ms / speed() - 60) cut = true; };
    clearFx(); aura(); if (full) flash('dark'); const d = fx(full ? `<div class="eyeE">${dg}</div>` : '', 'full endU'); skippable = true;
    if (!cut) { S('heart'); buzz([60]); } await w(600); if (!cut) { S('heart'); buzz([60]); } await w(600);
    if (!cut) { d.innerHTML = im('cut_aim', 'art aimE'); flash('soft'); SX('cut', 'slash'); await w(600); }
    const g = im('fx_glass', 'gl');
    if (!cut) {
      d.innerHTML = `<div class="hitE">${dg}</div>`; const h = d.firstChild;
      for (const [i, [x, y]] of HITS.entries()) { if (cut) break; S('shot'); SX('glass', 'gashan'); h.style.setProperty('--k', 1 + .1 * (i + 1)); h.insertAdjacentHTML('beforeend', `<i style="left:${x}%;top:${y}%">${g}</i>`); FX.shake($('cab'), 7 + i * 4, 300); buzz([70]); await w(360); }
    }
    if (!cut) {
      const s = document.createElement('div'); s.className = 'shat hotE'; s.innerHTML = CUT.map(([c]) => `<i style="clip-path:polygon(${c})">${dg}${g}</i>`).join(''); $('ovl').appendChild(s); if (!matchMedia('(prefers-reduced-motion:reduce)').matches) fly(s); setTimeout(() => s.remove(), 800 / speed());
      aura('rb', false); d.innerHTML = im('bg_sp2', 'art showE'); flash(); S('hit', true); GS.play('impact'); rumble('rb', 1400); FX.burst('fx_boom_green', speed()); FX.shake($('cab'), 18, 620); buzz([400, 60, 200]); await w(1250);
    }
    aura('rb', false); glow(); l.add('lead'); d.innerHTML = `${im('ch_death', 'dgE')}${im('tx_theend_1', 'e1')}`; flash('soft'); SX('slam', 'gashan'); FX.shake($('cab'), 10); buzz([120]); await wait(420);
    d.insertAdjacentHTML('beforeend', im('tx_theend_2', 'e2')); flash(); S('hit', true); SX('slam', 'gashan'); winFx(); FX.shake($('cab'), 18, 620); buzz([300, 50, 300]); await wait(480);
    d.insertAdjacentHTML('beforeend', im('lg_vs_end', 'e3')); S('fanfare'); FX.burst('fx_pfla', speed()); await wait(1450);
    skippable = false; winEnd(); d.remove(); flash();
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
  return { result, resultHTML, rumble, glow, sinon, aim, win, winEnd, miss, hole, film, big, up, fall, theEnd };
})();
