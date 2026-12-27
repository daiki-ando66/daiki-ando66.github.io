// =========================================================================
// game.js（p0.4）: ファントム・バレットの本体（回転・当たり・LT・画面）
//   ・抽選は spec.js（SaoSpec）。ここでは当たる確率・LTに入る割合・出玉を変えない
//   ・絵は art.js の番号つきの仮の枠。絵が届いたら art.js に file を足すだけで入れ替わる
//   ・変数の名前（G・phase・spinning・testMode・isIdle）はグール999と同じ。ホールとのつなぎ（hall-link.js・records.js）は、
//     台を作ると決まってから足す。今の記録はこのブラウザの中だけ（saopb:save）で、どこにも送らない
// =========================================================================
'use strict';
const APP_VERSION = 'p0.4';
const SP = SaoSpec.SPEC, ALL = SaoSpec.ALL;
const $ = (id) => document.getElementById(id);
const fmt = (n) => Math.round(n).toLocaleString();
const sign = (v) => `${v > 0 ? '+' : v < 0 ? '−' : '±'}${fmt(Math.abs(v))}`;
const S = (fn, ...a) => { try { LySound[fn](...a); } catch (e) {} };
const rnd = Math.random;
const NAME = { YOSEN: 'BoB予選', KIRITO: 'VSキリト', FINALS: 'BoB FINALS', DEATH: 'VSデス・ガン', END: 'ジ・エンド' };
const STAGE = { YOSEN: 'st_yosen', KIRITO: 'st_kirito', FINALS: 'st_finals', DEATH: 'st_death', END: 'st_end' };
const KIND = { EPILOGUE: 'EPILOGUE BONUS', PHANTOM: 'PHANTOM BONUS', BOB: 'BoB BONUS', JUDGE: 'BoB JUDGE' };

const zero = () => ({ balls: 0, invest: 0, spins: 0, cur: 0, hits: 0, lts: 0, phantom: false, best: 0, chain: 0, hist: [], pts: [0] });
let G = zero(), M = SaoSpec.make(1);
let phase = 'NORMAL', spinning = false, testMode = false, testSpeed = 1;      // phase：NORMAL / BONUS / RUSH / RESULT
let autoMode = null, rushAuto = false, autoPush = 0;                          // autoMode：HOLD（長押し）／SB（先バレ）／HIT（当たり）
let forceSpin = null, forceShot = [], lastD = [7, 5, 3], costAcc = 0, purple = false, snap = null;
let skipNow = null, pushDone = null, shotDone = null, skippable = false;
let openLT = null;                                                            // 当たりの途中の控え。途中で閉じても、次に開いた時に履歴へ残す
const isIdle = () => phase === 'NORMAL' && !spinning;

// ---- 時間とボタン ----
const speed = () => testMode ? testSpeed : 1;
function wait(ms) { return new Promise(res => { const done = () => { clearTimeout(t); if (skipNow === done) skipNow = null; res(); }; const t = setTimeout(done, ms / speed()); skipNow = done; }); }
function waitPush() {
  $('push').classList.add('on'); const b = fx('<img src="img/btn_push.webp" alt="PUSH">', 'lbtn'); S('pushWait');
  return new Promise(res => {
    let t = null; const done = () => { clearTimeout(t); pushDone = null; $('push').classList.remove('on'); b.remove(); res(); };
    pushDone = done; const ms = autoPush || (rushAuto && phase === 'RUSH' ? 1000 : 0); if (ms) t = setTimeout(done, ms / speed());
  });
}
function waitShot() {
  if (rushAuto) return wait(500);
  drawCtl(true); return new Promise(res => { shotDone = () => { shotDone = null; drawCtl(); res(); }; });
}

// ---- 液晶 ----
const numHTML = (t) => String(t).replace(/,/g, '').split('').map(c => `<img src="img/ng_${c === '+' ? 'plus' : c}.webp" alt="${c}">`).join('');
function fx(html, cls) { const d = document.createElement('div'); d.className = 'fx ' + (cls || ''); d.innerHTML = html; $('fxl').appendChild(d); return d; }
const clearFx = () => { $('fxl').innerHTML = ''; };
const scene = (id) => { clearFx(); return fx(Art.html(id), 'full'); };
const stage = (id) => { $('bg').innerHTML = Art.html(id); };
function flash() { const f = $('flash'); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go'); }
function setReel(i, d) { const r = $('r' + i); r.classList.remove('roll'); r.innerHTML = `<img src="img/ng_${d}.webp" alt="${d}">`; }
let rollT = null;
function roll(list) { clearInterval(rollT); list.forEach(i => $('r' + i).classList.add('roll')); rollT = setInterval(() => { const l = [0, 1, 2].filter(i => $('r' + i).classList.contains('roll')); if (!l.length) return clearInterval(rollT); l.forEach(i => { $('r' + i).innerHTML = `<img src="img/ng_${1 + Math.floor(rnd() * 8)}.webp" alt="">`; }); }, 70); }
function lamp(id) { const l = $('lamp'), e = id && ALL[id]; l.className = e ? 'on' + (e.col === 'rb' ? ' rb' : '') : ''; l.style.setProperty('--c', e && e.col !== 'rb' ? e.col : '#fff'); }
function hold(id) { $('hold').innerHTML = `<img src="img/hold_${id ? ALL[id].col : 'white'}.webp" alt="${id ? ALL[id].name : '保留'}">`; }

// ---- 玉とお金 ----
function spend() {
  const rate = SP.RATE + (rnd() - .5) * 2; costAcc += SP.BALLS_PER_1K / rate; const c = Math.floor(costAcc); costAcc -= c;
  while (G.balls < c) { G.balls += 125; G.invest += 500; }
  G.balls -= c;
}
const profit = () => G.balls - G.invest / SP.YEN_PER_BALL;
function point() { G.pts.push(Math.round(profit())); if (G.pts.length > 600) G.pts = G.pts.filter((_, i) => i % 2 === 0 || i === G.pts.length - 1); }
async function payout(n, base, chain = 0, up = 0) {   // up＝上乗せ特化の時の、上乗せ合計（この当たりより前）。0から数えず「+1500」と見せる          // n＝払い出し。持ち玉には実獲得を足す
  const box = fx(up === 0 ? '<span></span>' : '<b class="upT">上乗せ</b><span></span>', 'pay' + (up === 0 ? '' : ' up')), el = box.lastChild, step = 12;
  for (let i = 1; i <= step; i++) { el.innerHTML = up === 0 ? numHTML(base + Math.round(n * i / step)) : numHTML('+' + n); if (i % 3 === 0) S('coin', 2); await wait(60); }
  G.balls += Math.round(n * SP.NET); if (openLT) { openLT.total = base + n; openLT.chain = chain; } point(); save(); draw(); await wait(700); box.remove();
}

// ---- 通常時 ----
// 見えている演出だけで決める。s.hit を見ると、当たりの時だけ間が変わって結果が先に分かってしまう
const WEAK = ['h_run', 'l_white', 'l_blue', 'r_normal'];
const isShow = (s) => s.yokoku.length > 0 || [s.hold, s.lamp, s.reach].some(id => id && !WEAK.includes(id));
function take() {                                                // 1回転ぶんの抽選と玉の計算（画面には触らない）
  const f = forceSpin; forceSpin = null; const s = f ? f() : M.drawNormal(rnd, G.phantom);
  spend(); G.spins++; G.cur++; lastD = s.digits;
  if (G.phantom && !purple && rnd() < 1 / 60) purple = true;       // カウンターが紫＝PHANTOMモード濃厚（出る割合は推定）
  if (G.spins % 10 === 0) point();
  return s;
}
function settle() { if (spinning || autoMode || phase !== 'NORMAL') return; clearInterval(rollT); lastD.forEach((d, i) => setReel(i, d)); }
async function present(s) {
  spinning = true; draw(); await playSpin(s); clearFx(); lamp(null); hold(null); draw();
  if (s.hit) { stopAuto(); await bonus(s); }
  spinning = false; phase = 'NORMAL'; draw(); if (autoMode) runAuto();
}
async function oneSpin() {
  if (!isIdle()) return; if (autoMode) stopAuto(); S('unlock');
  const s = take(); if (s.hit || s.reach || s.lamp || s.hold || s.yokoku.length) return present(s);
  roll([0, 1, 2]); drawCnt(); await new Promise(res => setTimeout(res, TAP_MS)); settle(); if (isIdle() && !autoMode) draw();
}
async function playSpin(s) {
  skippable = true; const quick = !isShow(s);
  hold(s.hold); if (s.hold && s.hold !== 'h_run') { S('holdUp', ALL[s.hold].col); await wait(700); }
  roll([0, 1, 2]); lamp(s.lamp); if (s.lamp && !quick) S('lamp', 'red');
  await wait(quick ? 250 : 600);
  for (const id of s.yokoku) { scene(id); flash(); S('chance'); await wait(1300); clearFx(); }
  setReel(0, s.digits[0]); S('tick'); await wait(quick ? 120 : 300);
  setReel(2, s.digits[2]); S('tick'); await wait(quick ? 120 : 300);
  if (s.reach && s.reach !== 'r_normal') {
    S('reach'); await wait(700); scene(s.reach); flash(); S('heart'); await wait(1900);
    $('lcd').classList.add('hot'); await waitPush(); $('lcd').classList.remove('hot'); skippable = false; clearFx();
  } else if (s.reach) { S('reach'); await wait(1400); }
  skippable = false; clearInterval(rollT); setReel(1, s.digits[1]);
  if (s.hit) { flash(); S('hit', !!s.next); $('reels').classList.add('win'); await wait(1500); $('reels').classList.remove('win'); }
  else if (s.reach) { S('pushNg'); await wait(700); } else S('tick');
}

// ---- 初当たり ----
async function bonus(s) {
  phase = 'BONUS'; draw(); G.hits++; const at = G.cur; G.cur = 0; purple = false; openLT = { at, kind: s.kind, total: 0, chain: 0 };
  let kind = s.kind;
  if (kind === 'JUDGE') {
    scene('b_judge'); S('judge'); await payout(s.pay, 0); await wait(500); await waitPush();
    scene(s.next ? 'b_win' : 'b_lose'); flash(); S(s.next ? 'pushOk' : 'pushNg'); await wait(1700);
  } else {
    scene(kind === 'EPILOGUE' ? 'b_epi' : kind === 'PHANTOM' ? 'b_phantom' : 'b_bob'); flash(); S('jingle'); await wait(900); await payout(s.pay, 0); await wait(500);
  }
  clearFx();
  if (s.next) await rush(s.next, s.pay, at, kind);
  else { G.hist.unshift({ at, kind, total: s.pay, chain: 0 }); G.phantom = M.drawPhantom(rnd, false); openLT = null; save(); }
}

// ---- LT（右打ち） ----
async function rush(mode, total, at, kind) {
  phase = 'RUSH'; G.lts++; let chain = 1, add = 0;                       // add＝今の上乗せ特化で乗せた合計
  const isZone = () => !SP.MODES[mode].hit;
  openLT.chain = 1; save(); const hud = (n) => { $('rMode').textContent = NAME[mode]; $('rLeft').innerHTML = isZone() ? numHTML('+' + add) : numHTML(3 - n); $('rLeftT').textContent = isZone() ? '上乗せ合計' : '残り'; $('rBox').classList.toggle('zone', isZone()); $('rTotal').innerHTML = numHTML(total); $('rChain').textContent = chain + '連'; };
  S('rushStart'); stage(STAGE[mode]); $('lcd').classList.add('rush'); hud(0); draw(); await banner(isZone() ? '上乗せ特化 ' + NAME[mode] : NAME[mode] + ' 突入');
  for (;;) {
    const n = SP.MODES[mode].hit ? 3 : 1; let b = null, k = 0;
    for (; k < n; k++) {
      hud(k); if (!isZone()) await waitShot();                   // 上乗せ特化は撃つ操作なし。PUSH だけで次々に乗せる
      const f = forceShot.length ? forceShot.shift() : undefined; b = M.drawBullet(rnd, mode, k, f);
      await playShot(b, mode, k); if (b.hit) break;
    }
    hud(Math.min(k + 1, 3));
    if (!b.hit) break;
    chain++; const zone = isZone(), big = b.pay === 1500; scene(big ? 'b_big' : 'b_small'); flash(); S(big ? 'j3000' : 'stHit'); await wait(big ? 900 : 500);
    await payout(b.pay, total, chain, zone ? 1 : 0); total += b.pay; if (zone) add += b.pay; clearFx(); hud(0);
    if (zone && b.next === 'FINALS') await banner(`上乗せ終了 合計 +${fmt(add)}`);
    if (b.next === 'FINALS' || b.next === 'YOSEN') add = 0;
    if (b.next !== mode) { const up = b.next !== 'FINALS' || mode === 'KIRITO'; mode = b.next; if (up) { flash(); S('fanfare'); } stage(STAGE[mode]); hud(0); await banner(isZone() ? '上乗せ特化 ' + NAME[mode] : NAME[mode] + ' 突入'); }
  }
  phase = 'RESULT'; draw(); scene('e_result'); S('result');
  fx(`<small>TOTAL</small><span>${numHTML(total)}</span><em>${chain}連</em>`, 'result');
  G.hist.unshift({ at, kind, total, chain }); G.best = Math.max(G.best, total); G.chain = Math.max(G.chain, chain); G.phantom = M.drawPhantom(rnd, true); openLT = null; save(); draw();
  rushAuto = false; await new Promise(res => { $('next').hidden = false; $('next').onclick = () => { $('next').hidden = true; res(); }; });
  clearFx(); $('lcd').classList.remove('rush'); stage('st_normal');
}
async function banner(t) { const d = fx(`<b>${t}</b>`, 'banner'); await wait(1300); d.remove(); }
const REVIVE = 0.2;                       // 3発目の当たりを、外れたと見せてから復活で見せる割合（見せ方だけ）
async function playShot(b, mode, k) {
  scene('s_aim'); S('pushWait'); await wait(700);
  const zone = !SP.MODES[mode].hit;
  if (zone || (b.hit ? rnd() < .5 : rnd() < .25)) await waitPush();
  S('shot'); flash(); await wait(150);
  if (!b.hit) { scene('s_miss'); S('pushNg'); await wait(700); clearFx(); return; }
  if (!zone && k === 2 && rnd() < REVIVE) { scene('s_miss'); S('puchun'); await wait(1500); scene('s_revive'); flash(); await wait(1200); }
  scene('s_hit'); flash(); S('pushOk'); await wait(700); clearFx();
}

// ---- オート ----
//   速さはリゼロ・リコリコ・グール999 と同じ：1タップ0.11秒、長押しは60msごとに1回転、
//   先バレオートは36msごとに5回転、当りオートは36msごとに14回転。弱い演出（白・青ランプ、ノーマルリーチなど）のハズレは、連続で回す時は見せない
const TAP_MS = 110, HOLD_DELAY = 260, AUTO = { HOLD: [60, 1], SB: [36, 5], HIT: [36, 14] };
let autoT = null, autoN = 0;
function startAuto(m) { if (!isIdle()) return; if (autoMode) stopAuto(); autoMode = m; draw(); runAuto(); }
function stopAuto() { autoMode = null; clearInterval(autoT); settle(); save(); draw(); }
function runAuto() {
  clearInterval(autoT); roll([0, 1, 2]);
  autoT = setInterval(() => {
    if (!autoMode || !isIdle()) return;
    for (let i = 0; i < AUTO[autoMode][1]; i++) { const s = take(); if (s.hit || (autoMode !== 'HIT' && isShow(s))) { clearInterval(autoT); present(s); return; } }
    if (++autoN % 15) drawCnt(); else draw();
  }, AUTO[autoMode][0]);
}

// ---- 画面の数字 ----
function drawCnt() { $('cnt').textContent = G.cur; $('dCur').textContent = fmt(G.cur); $('cntBox').classList.toggle('purple', purple); }
function draw() {
  document.body.dataset.phase = phase; document.body.classList.toggle('testing', testMode);
  $('cnt').textContent = G.cur; $('cntBox').classList.toggle('purple', purple);
  $('dCur').textContent = fmt(G.cur); $('dTot').textContent = `総 ${fmt(G.spins)}`; $('dBalls').textContent = fmt(G.balls) + '発'; $('dInv').textContent = fmt(G.invest) + '円';
  const y = profit() * SP.YEN_PER_BALL; $('dBal').textContent = sign(y) + '円'; $('dBal').className = y > 0 ? 'pos' : y < 0 ? 'neg' : '';
  $('dHit').textContent = `${G.hits}回`; $('dLt').textContent = `${G.lts}回`; $('dBest').textContent = fmt(G.best) + '個'; $('dChain').textContent = G.chain ? G.chain + '連' : '—';
  $('hist').innerHTML = G.hist.length ? G.hist.slice(0, 30).map(h => `<li><span>${fmt(h.at)}回転</span><b>${KIND[h.kind]}</b><span>${h.chain ? `LT ${h.chain}連` : 'LTなし'}${h.cut ? '（途中）' : ''}</span><b class="n">${fmt(h.total)}</b></li>`).join('') : '<li class="none">まだ大当たりがありません</li>';
  drawCtl(!!shotDone); drawGraph();
}
function drawCtl(shot) {
  const r = phase === 'RUSH', h = $('handle'); h.innerHTML = r ? '弾丸を撃つ' : 'ハンドル<small>タップで1回転、長押しで連続</small>'; h.classList.toggle('shot', !!shot); h.disabled = phase === 'BONUS' || phase === 'RESULT' || (r && !shot);
  $('aSb').hidden = $('aHit').hidden = r; $('aRush').hidden = !r; $('aRush').textContent = rushAuto ? 'LTオート停止' : 'LTオート'; $('aRush').classList.toggle('on', rushAuto);
  $('aSb').classList.toggle('on', autoMode === 'SB'); $('aHit').classList.toggle('on', autoMode === 'HIT');
  $('aSb').disabled = $('aHit').disabled = phase !== 'NORMAL';
}
function drawGraph() {
  const c = $('graph'), w = c.clientWidth, h = c.clientHeight, k = devicePixelRatio || 1; if (!w) return; if (c.width !== Math.round(w * k)) { c.width = Math.round(w * k); c.height = Math.round(h * k); }
  const x = c.getContext('2d'), m = Math.max(500, ...G.pts.map(Math.abs)) * 1.1, n = Math.max(1, G.pts.length - 1); x.setTransform(k, 0, 0, k, 0, 0); x.clearRect(0, 0, w, h);
  x.strokeStyle = '#5b5148'; x.beginPath(); x.moveTo(0, h / 2); x.lineTo(w, h / 2); x.stroke();
  x.strokeStyle = '#ff9c40'; x.lineWidth = 2; x.beginPath(); G.pts.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](i / n * w, h / 2 - p / m * h / 2)); x.stroke();
  $('gTop').textContent = sign(profit()) + '発';
}

// ---- 保存（このブラウザの中だけ。テスト中は一切書かない） ----
const KEY = 'saopb:save';
function save() { if (testMode) return; try { localStorage.setItem(KEY, JSON.stringify({ v: 1, G, set: M.setting, autoPush, open: openLT })); } catch (e) {} }
function load() {
  let d = null; try { d = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
  if (!d || d.v !== 1 || !d.G) return;
  G = Object.assign(zero(), d.G); if (SaoSpec.SETTINGS[d.set]) M = SaoSpec.make(d.set); autoPush = +d.autoPush || 0;
  const o = d.open; if (!o || !o.total) return;
  G.hist.unshift(Object.assign(o, { cut: 1 })); if (o.chain) { G.best = Math.max(G.best, o.total); G.chain = Math.max(G.chain, o.chain); }
  G.phantom = false; save();
}
let wipeT = 0;
function wipe() {
  if (testMode || !isIdle()) return toast('テストを終えて、回転が止まってから押してください');
  if (Date.now() - wipeT > 4000) { wipeT = Date.now(); return toast('もう一度押すと、記録を全部消します'); }
  wipeT = 0; stopAuto(); G = zero(); purple = false; costAcc = 0; save(); draw(); toast('記録を消しました');
}

// ---- 設定・テスト ----
function toast(t) { const e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 2200); }
function setTest(on) {
  if (!isIdle()) return toast('当たりが終わってから切り替えてください');
  if (on === testMode) return; stopAuto();
  if (on) { save(); snap = JSON.stringify({ G, set: M.setting }); G.pts = [Math.round(profit())]; } else { const o = JSON.parse(snap); G = o.G; M = SaoSpec.make(o.set); forceSpin = null; forceShot = []; testSpeed = 1; purple = false; }
  testMode = on; drawSet(); draw();
}
const tries = (fn, ok) => { for (let i = 0; i < 1e6; i++) { const s = fn(); if (ok(s)) return s; } return fn(); };
const TEST = [
  ['当たりの種類', [
    ['BoB JUDGE 成功', () => { forceSpin = () => tries(() => M.drawNormal(rnd, false, 'lt'), s => s.kind === 'JUDGE'); }], ['BoB JUDGE 失敗', () => { forceSpin = () => M.drawNormal(rnd, false, 'ng'); }],
    ['BoB BONUS 450個', () => { forceSpin = () => M.drawNormal(rnd, false, 'mid'); }], ['PHANTOM BONUS', () => { forceSpin = () => M.drawNormal(rnd, true, 'mid'); }], ['EPILOGUE BONUS', () => { forceSpin = () => M.drawNormal(rnd, false, 'big'); }]]],
  ['LTの流れ（当たりから続けて出す）', [
    ['3発とも外れて終わる', () => plan('YOSEN', ['miss', 'miss', 'miss'])], ['3発目で当たる', () => plan('YOSEN', ['miss', 'miss', 2])], ['VSキリトから FINALS へ', () => plan('YOSEN', [0, 0, 2])],
    ['VSデス・ガンへ', () => plan('FINALS', [0, 1])], ['ジ・エンドへ', () => plan('FINALS', [0, 0, 0])]]],
  ['リーチ（当たりとハズレは半々）', SaoSpec.REACH.filter(e => e.sp && !e.only).map(e => [e.name, () => reachTest(e.id)]).concat([['紅の記憶', () => reachTest('r_crimson')], ['BoBエントリーリーチ', () => reachTest('r_entry')]])],
  ['予告', SaoSpec.YOKOKU.map(e => [e.name, () => { forceSpin = () => { const s = M.drawNormal(rnd, false, rnd() < .5 ? 'hit' : 'miss'); if (!s.yokoku.includes(e.id)) s.yokoku.push(e.id); return s; }; }])]
];
function plan(to, shots) { forceSpin = () => tries(() => M.drawNormal(rnd, to === 'FINALS', to === 'FINALS' ? 'mid' : 'lt'), s => s.kind !== 'JUDGE'); forceShot = shots.slice(); }
function reachTest(id) { const only = ALL[id].only, w = ALL[id].r >= 1 || rnd() < .5; forceSpin = () => { const s = M.drawNormal(rnd, false, w ? (only ? 'lt' : 'hit') : 'miss'); if (s.reach === 'r_trauma') return s; s.reach = id; if (!w) { const a = s.digits[0]; s.digits = [a, a % 8 + 1, a]; } return s; }; }
function drawSet() {
  document.querySelectorAll('[data-auto]').forEach(b => b.classList.toggle('on', +b.dataset.auto === autoPush)); document.querySelectorAll('[data-sp]').forEach(b => b.classList.toggle('on', +b.dataset.sp === testSpeed));
  document.querySelectorAll('[data-setting]').forEach(b => b.classList.toggle('on', +b.dataset.setting === M.setting));
  $('tOn').textContent = testMode ? 'テストモードを終わる' : 'テストモードにする'; $('tBody').hidden = !testMode; $('mute').textContent = LySound.muted ? '音を出す' : '音を消す'; $('vol').value = LySound.volume;
  const T = M.THEORY, S1 = M.S; $('setInfo').textContent = `当たり 1/${(1 / T.P).toFixed(1)}、LTに入る割合 ${(T.LT * 100).toFixed(1)}%、ボーダー 約${T.BORDER.toFixed(1)}回転（計算）`;
}
function drawHow() {
  const T = M.THEORY, row = (a, b) => `<tr><th>${a}</th><td>${b}</td></tr>`, p = (v) => (v * 100).toFixed(1) + '%';
  $('specT').innerHTML = row('当たり', `1/${(1 / T.P).toFixed(1)}（設定${M.setting}）`) + row('LTに入る割合', p(T.LT)) + row('BoB予選', `3発（1/2.5、1/2.5、1/6.0）継続 約${p(T.KEEP_YOSEN)}`) + row('BoB FINALS', `3発（1/1.9、1/1.9、1/6.0）継続 約${p(T.KEEP_FINALS)}`) + row('上乗せ特化', '継続61%（1500個で継続60%、300個で継続1%）。終わる時も300個') + row('上乗せの場所', 'FINALS の手前の VSキリト、FINALS の途中の VSデス・ガン、その上のジ・エンド') + row('PHANTOMモード', 'LTなしの当たりのあと40%、LTのあと12.5%');
  $('relT').innerHTML = [['保留', SaoSpec.HOLD], ['BoBランプ', SaoSpec.LAMP], ['予告', SaoSpec.YOKOKU], ['リーチ', SaoSpec.REACH.filter(e => !e.est)]].map(([t, l]) => `<tr><th colspan="2" class="g">${t}</th></tr>` + l.map(e => `<tr><td>${e.name}</td><td class="n">${e.r >= 1 ? '濃厚' : p(e.r)}</td></tr>`).join('')).join('');
}
function drawArt() { const z = { bg: '縦長で液晶いっぱい', cut: '縦長の一枚絵', logo: '背景が透明', part: '背景が透明' }; $('artT').innerHTML = ART.map(a => `<tr><td class="n">${a.no}</td><td><b>${a.name}</b><small>${a.use}、${z[a.size]}</small></td><td>${a.file ? '入った' : 'まだ'}</td></tr>`).join(''); }

function bind() {
  const h = $('handle'); let t = null;
  const press = () => { S('unlock'); if (!isIdle()) return; oneSpin(); clearTimeout(t); t = setTimeout(() => startAuto('HOLD'), HOLD_DELAY); };   // 押した瞬間に1回転、押し続けると連続
  const up = () => { clearTimeout(t); if (autoMode === 'HOLD') stopAuto(); };
  h.onpointerdown = (e) => { e.preventDefault(); press(); }; h.onpointerup = up; h.onpointerleave = up; h.onpointercancel = up;
  h.onclick = (e) => { if (shotDone) shotDone(); else if (e.detail === 0) oneSpin(); };
  h.oncontextmenu = (e) => e.preventDefault();
  $('aSb').onclick = () => autoMode ? stopAuto() : startAuto('SB'); $('aHit').onclick = () => autoMode ? stopAuto() : startAuto('HIT');
  $('aRush').onclick = () => { rushAuto = !rushAuto; draw(); if (rushAuto) { if (shotDone) shotDone(); else if (pushDone) pushDone(); } };
  $('push').onclick = () => { if (pushDone) pushDone(); }; $('lcd').onclick = () => { if (pushDone) pushDone(); else if (skippable && skipNow) skipNow(); };
  document.onkeydown = (e) => { if (e.code !== 'Space' || e.repeat || document.querySelector('.modal.on')) return; e.preventDefault(); if (pushDone) pushDone(); else if (shotDone) shotDone(); else press(); };
  document.onkeyup = (e) => { if (e.code === 'Space') up(); };
  document.querySelectorAll('[data-open]').forEach(b => b.onclick = () => { drawSet(); drawHow(); drawArt(); document.querySelectorAll('.modal').forEach(m => m.classList.remove('on')); $(b.dataset.open).classList.add('on'); });
  document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => b.closest('.modal').classList.remove('on'));
  document.querySelectorAll('[data-auto]').forEach(b => b.onclick = () => { autoPush = +b.dataset.auto; save(); drawSet(); }); document.querySelectorAll('[data-sp]').forEach(b => b.onclick = () => { testSpeed = +b.dataset.sp; drawSet(); });
  document.querySelectorAll('[data-setting]').forEach(b => b.onclick = () => { if (!isIdle()) return toast('当たりが終わってから変えてください'); M = SaoSpec.make(b.dataset.setting); save(); drawSet(); });
  $('tOn').onclick = () => setTest(!testMode); $('mute').onclick = () => { LySound.toggleMute(); drawSet(); }; $('vol').oninput = () => LySound.setVolume($('vol').value);
  $('tList').innerHTML = TEST.map(([n, l], i) => `<h4>${n}</h4><div class="tg">${l.map((x, j) => `<button data-t="${i}.${j}">${x[0]}</button>`).join('')}</div>`).join('');
  $('tList').onclick = (e) => { const k = e.target.dataset.t; if (!k) return; if (!isIdle()) return toast('回転が終わってから押してください'); const [i, j] = k.split('.'); forceShot = []; TEST[i][1][j][1](); $('mSet').classList.remove('on'); oneSpin(); };
  $('wipe').onclick = wipe; addEventListener('pagehide', save); document.addEventListener('visibilitychange', () => { if (document.hidden) { up(); save(); } });
  addEventListener('resize', drawGraph);
}
$('ver').textContent = APP_VERSION; load(); stage('st_normal'); [7, 5, 3].forEach((d, i) => setReel(i, d)); hold(null); bind(); draw();
