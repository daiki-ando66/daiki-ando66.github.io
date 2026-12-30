// =========================================================================
// game.js（g1.0）: グール999 シミュレーターの本体（遊び方・見せ方・記録）
//   ・抽選は spec.js（GSpec）。数値は g0.1 から変えていない（2,000万回転で解析の値になることを確認済み）
//   ・見せ方は fx.js（液晶）と yaku.js（金木の役物）。演出を足しても、当たる確率・RUSHに入る確率・出玉は変えない
//   ・強い演出は当たりでしか出さない：役物の「全部落下」・7テンパイ・V-コン・赫眼ランプ・虹 など
//   ・ホールとのつなぎは hall-link.js（このファイルの G・R・phase・testMode などをそのまま使う）
//   ・g1.0（2026-12-22）：リコリコの作りを土台に画面を作り直し。役物・素材の画像・効果音・テストメニュー
//     何も起きない回転は一瞬（リコリコと同じ）。先バレ（予告・リーチ・色つきの保留・手の落下）と当たりだけじっくり見せる。手は玉が入った瞬間に落ちる
// =========================================================================
'use strict';
const APP_VERSION = 'g3.12';
const CHANGELOG = [
  { v: 'g3.12', d: '2026-12-30', items: ['RUSHのモードを、レバーや左下の札で選べなくなっていたのを直しました'] },
  { v: 'g3.11', d: '2026-12-30', items: ['1月1日から「1日10万円勝負」が始まります。全員同じ10万円分で、その日の収支を競います。残りは画面に出ます'] },
  { v: 'g3.10', d: '2026-12-30', items: ['回転率は、台の画面の数字パネルの上に出るようになりました（今日その台で自分が打った分の実測）'] },
  { v: 'g3.0', d: '2026-12-26', items: ['東京喰種（グール999）、開店しました'] }
];
const SPEC = GSpec.SPEC, TH = GSpec.THEORY, ALL = GSpec.ALL;
const $ = (id) => document.getElementById(id);
const fmt = (n) => Math.round(n).toLocaleString();
const yen = (v) => `${v > 0 ? '+' : v < 0 ? '−' : '±'}${Math.abs(Math.round(v)).toLocaleString()}`;
const pct = (v, d = 1) => (v * 100).toFixed(d) + '%';
const pad = (n) => String(n).padStart(2, '0');
function jstKey(t) { const d = new Date((t == null ? Date.now() : t) + 9 * 3600e3); return { d: `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}`, m: `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}` }; }
const S = (fn, ...a) => { try { if (typeof LySound !== 'undefined') LySound[fn](...a); } catch (e) {} };   // 効果音（無くても動く）

// 記録（R・SOLO・blank）は records.js

// ---- 台の状態 ----
let G = { balls: 0, invest: 0, sit: 0, spins: 0, cur: 0, hits: 0, zh: 0, rushes: 0, maxOne: 0, used: 0, sb: 0, sbw: 0, sday: '', dayOut: 0, outDay: '' };
let phase = 'NORMAL';           // NORMAL / BONUS / RUSH / RESULT / END
let testMode = false;
let resultClose = false;
let holds = [], spinning = false, acc = 0, rateNow = SPEC.BORDER + 1, rateBase = SPEC.BORDER + 1, rateBalls = 0;
let pushWaiter = null, skipNow = null, curHold = null, costAcc = 0, forceNext = null;
const rnd = Math.random;

// ---- 回転率（g0.1 と同じ） ----
const RATE_MIN = 23.0, RATE_MAX = 45.0;
function gauss() { let u = rnd(); if (u < 1e-12) u = 1e-12; return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rnd()); }
function newDayRate() {
  rateBase = SPEC.BORDER + 1;
  try { const hb = window.KA && KA.unit ? KA.rateBase() : null; if (hb != null && Number.isFinite(+hb)) rateBase = Math.min(RATE_MAX, Math.max(RATE_MIN, +hb)); } catch (e) {}
  rateNow = rateBase; const w = hallWobble(); if (w != null) rateNow = w;     // 最初の1,000円から揺らす（元の値がそのまま見えないように）
}
function hallWobble() { try { return window.KA && KA.unit && KA.rateWobble ? KA.rateWobble(rateBase) : null; } catch (e) { return null; } }     // g3.10：2027/1/1から、揺れは共通部品で決める
function wobble() { const w = hallWobble(); rateNow = w != null ? w : Math.min(RATE_MAX, Math.max(RATE_MIN, rateBase + gauss() * 1.2)); }

// ---- 時間（速度・早送り・ボタン待ち） ----
let testSpeed = 1;                              // 早送りはテストモードの時だけ
const speed = () => (testMode ? testSpeed : 1);
const autoMs = () => { const a = R.data.set.autoPush; return a ? (+a === 1000 ? 1000 : 3000) : 0; };     // ボタンを自動で押すまで（0＝自分で押す）
function wait(ms) {
  return new Promise(res => {
    const t = setTimeout(done, ms / speed());
    function done() { clearTimeout(t); if (skipNow === done) skipNow = null; res(); }
    skipNow = done;
  });
}
function waitPush(opt = {}) {
  const b = $('btnWrap'), lv = $('lever');
  if (opt.lever) lv.classList.add('ready'); else { b.classList.add('push'); if (opt.vcon) b.classList.add('vcon'); }
  const img = opt.noImg ? null : (opt.img || (opt.vcon ? null : opt.lever ? 'btn_lever' : 'btn_push'));
  const lb = img ? Fx.add(`<img src="img/${img}.webp" alt="">`, 'lbtn ' + (/lever/.test(img) ? 'lv' : '')) : null;
  gs('beat');                     // ボタンが出た合図（中立の音。当たりの音は結果が出てから）
  return new Promise(res => {
    let t = null;
    const done = () => { clearTimeout(t); pushWaiter = null; leverWaiter = null; if (lb) lb.remove(); b.classList.remove('push', 'vcon'); lv.classList.remove('ready'); document.body.classList.remove('leverOn'); res(); };
    if (opt.lever) { leverWaiter = done; document.body.classList.add('leverOn'); } else pushWaiter = done;
    const ms = autoMs() || (rushAuto && phase === 'RUSH' ? 1000 : 0);         // RUSHオートは、自分で押す設定でも1秒で押す
    if (ms && !opt.manual) t = setTimeout(done, ms / speed());
  });
}

// ---- 画面の部品 ----
let rollTimer = null;
const reelEl = (i) => $('r' + i);
function setReel(i, d, snd = true) { const el = reelEl(i); el.classList.remove('roll', 'tenpai'); el.dataset.d = d; el.classList.toggle('d7', d === 7); el.classList.remove('stop'); void el.offsetWidth; el.classList.add('stop'); if (snd) S('stop'); }
function roll(which) {
  clearInterval(rollTimer);
  which.forEach(i => { const el = reelEl(i); el.classList.add('roll'); el.classList.remove('d7', 'tenpai', 'stop'); });
  rollTimer = setInterval(() => which.forEach(i => { const el = reelEl(i); if (el.classList.contains('roll')) el.dataset.d = 1 + Math.floor(rnd() * 8); }), 60);
}
function stopRoll() { clearInterval(rollTimer); rollTimer = null; }
function lcdMode(m) { const l = $('lcd'); l.classList.remove('rush', 'bonus'); if (m) l.classList.add(m); }
function lcdStatus(a, b) { $('stTitle').textContent = a || ''; $('stSub').textContent = b || ''; $('lcdStatus').classList.toggle('off', !a); }
function smallReels(on) { $('lcd').classList.toggle('small', !!on); }
function bigFx(on) { document.body.classList.toggle('bigfx', !!on); }
function reachHit(big) { Fx.flash('#fff', 260, .7); if (big) Fx.shake(1); }      // リーチの決め：名前は出さず、絵と光と揺れで見せる
// 場面の切り替えの間（暗転はしない。前の絵のまま一拍おいて、次の絵と光でつなぐ）
const cut = (n = 2, on = 70, off = 60) => wait(n * (on + off));
// 暗転をくり返す：意図して見せる所だけ（開眼の瞬間、虹 → 僕は → 喰種だ）。画像の切り替えには使わない
async function blink(n = 2, on = 70, off = 60) { if (Fx.soft()) { const d = Fx.add('', 'blk'); await wait(n * (on + off)); d.remove(); return; } const y = Yaku.state !== 'up'; if (y) yakuTone('dark'); for (let i = 0; i < n; i++) { const d = Fx.add('', 'blk'); await wait(on); d.remove(); if (y && i === n - 1) yakuTone(rbOn ? 'bright' : null); await wait(off); } }      // 役物はチカチカさせない。落ちて画面にかぶっている時だけ、暗転の間ずっと暗くする
// 数字の素材：'ng' 金（0〜9・＋）、'nr' 虹（0〜9）
function numHTML(t, set = 'ng') { return String(t).replace(/,/g, '').split('').map(ch => ch === '+' ? `<img src="img/${set}_plus.webp" alt="+">` : /\d/.test(ch) ? `<img src="img/${set}_${ch}.webp" alt="${ch}">` : '').join(''); }
function setNum(el, v, set = 'ng') { const t = String(v); if (el.dataset.v === t) return; el.dataset.v = t; el.innerHTML = numHTML(t, set); }
// 大きな数字を一瞬出す（cls：'rnum' 残り回数・'jnum' ジャッジのカウント・'pnum' ＋1500・'pay' 払い出し）
function bigNum(t, cls = 'rnum') { return Fx.add(`<span class="ni">${numHTML(t)}</span>`, 'bnum ' + cls); }
// ○回目（原稿用紙）
function nthCard(n) { Fx.bg('bg_genko'); return Fx.add(`<span>${n}</span>`, 'genko'); }
// PREMIUM ○○○○ BONUS（虹の数字）
function premium(total) {
  const d = Fx.add(`<img class="pf" src="img/premium_frame.webp" alt=""><span class="pn" style="opacity:0">${numHTML(total, 'nr')}</span>`, 'premium');
  const pn = d.querySelector('.pn');
  rainbowNum(String(total)).then(url => { if (url) pn.innerHTML = `<img class="rbn" src="${url}" alt="${total}">`; pn.style.opacity = 1; });   // 虹をかけ終わってから出す（元の色の数字は見せない）
  return d;
}
const imgCache = {};
const loadImg = (src) => imgCache[src] || (imgCache[src] = new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; }));
async function rainbowNum(t) {     // 数字の絵を並べて、左から右へ1本の虹をかける（明るさは元の絵のまま）
  const ims = await Promise.all(t.split('').map(ch => loadImg(`img/nr_${ch}.webp`)));
  if (ims.some(x => !x)) return null;
  const H = 200, ov = 0.06, ws = ims.map(i => i.width * H / i.height), W = Math.round(ws.reduce((a, b) => a + b, 0) * (1 - ov) + ws[ws.length - 1] * ov);
  const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  let px = 0; x.filter = 'grayscale(1) contrast(1.25) brightness(1.25)'; ims.forEach((im, k) => { x.drawImage(im, px, 0, ws[k], H); px += ws[k] * (1 - ov); }); x.filter = 'none';
  const mask = document.createElement('canvas'); mask.width = W; mask.height = H; mask.getContext('2d').drawImage(c, 0, 0);
  const g = x.createLinearGradient(0, H * .15, W, H * .85);     // 全体に1本の斜めの虹（1つの数字の中でも色が変わる）
  ['#ff2a4a', '#ff8a1a', '#ffe14a', '#3dff7a', '#22d3ff', '#3b5bff', '#c44dff'].forEach((col, k, a) => g.addColorStop(k / (a.length - 1), col));
  x.filter = 'none';
  x.globalCompositeOperation = 'color'; x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.globalCompositeOperation = 'destination-in'; x.drawImage(mask, 0, 0);          // 数字の形で切り抜く
  x.globalCompositeOperation = 'source-atop'; x.globalAlpha = .28; x.fillStyle = g; x.fillRect(0, 0, W, H); x.globalAlpha = 1;   // 色をもう一段のせて鮮やかに
  const c2 = document.createElement('canvas'); c2.width = W; c2.height = H; const x2 = c2.getContext('2d'); x2.filter = 'saturate(1.7) brightness(1.12) contrast(1.08)'; x2.drawImage(c, 0, 0);
  return c2.toDataURL('image/png');
}
// プチュン：画面・役物・筐体のランプを一度ぜんぶ落とす
async function starRevive() {      // 失敗…と思いきや：真っ暗 → 星が一瞬光る → 間 → 手が落ちる
  const d = Fx.add('', 'blk'); $('cab').classList.add('allDark'); yakuTone('dark'); S('puchun'); await wait(500);
  const st = Fx.add('', 'star'); gs('glint'); await wait(500); st.remove(); await wait(900);
  d.remove(); $('cab').classList.remove('allDark'); yakuTone(null);
  await yakuDrop('hand', { col: '#fff', low: 1, omedeto: true }); Fx.add('', 'rbf'); gs('rainbow'); await wait(700);   // 復活は「おめでとう」で見せる（上乗せ・LAST も同じ）
}
async function judgeLoseScreen() {   // 外れ（と、復活の前）：同じ見た目にする。割れる → BONUS 終了。文字で区別がつかないように
  await breakMiss(); gs('judgeLose');
  clean(true); Fx.bg('c_bonus_end'); Fx.flash('#fff', 200, .6); gs('don');
  Fx.add(`<span class="ni">${numHTML(3000)}</span><em>pt 獲得</em>`, 'bnum endpt'); await wait(1900); Fx.clear();   // 獲得ポイント
}
async function rushGet() {        // 復活・昇格のあと：「おめでとう」の絵で取れたことをはっきり見せてから、7500 への払い出しへ進む
  Fx.clear(); await cut(1, 120, 40); clean(true); hideReels(true); cabRb(true); Fx.higan(1);
  Fx.bg('c_omedeto'); kira().classList.add('thin'); Fx.flash('#fff', 300, .9); Fx.shake(2); gs('slam'); S('fanfare'); await wait(2300);
  Fx.clear(); Fx.higan(false); cabRb(false); Fx.bg('bg_fire'); await wait(700);          // 筐体の虹を消して、ひと呼吸
}
async function lizeFlash() {      // 凸リゼ：目のフラッシュ → 目が光る → 一瞬の暗転（無音の間）→ 白飛び → 虹色のリゼ（長め）
  for (let i = 0; i < 6; i++) { Fx.bg(i % 2 && !Fx.soft() ? 'lz_eye_b' : 'lz_eye_g'); if (i === 0) gs('lizeHit'); await wait(90); }   // いきなり鳴らす。音が切れて響きだけになる所（約0.9秒）で暗転
  Fx.bg('lz_eye_r'); await wait(380);
  const d = Fx.add('', 'blk'); yakuTone('dark'); await wait(650); d.remove(); yakuTone(null);
  Fx.bg('lz_white'); Fx.flash('#fff', 260, 1); Fx.shake(2); await wait(220);
  gs('rainbow'); const RB = ['lz_rb1', 'lz_rb2', 'c_lize_rb']; for (let i = 0; i < 21; i++) { Fx.bg(RB[Fx.soft() ? Math.floor(i / 7) : i % 3]); await wait(95); }
}
// 連打のゲージ：押す（ボタン・液晶）と1回で20%。「自分で押す」の時は、押さないと進まない。自動・RUSHオートの時は ms で満タンになる
function rendaGauge(red, ms = 2500) {
  const byHand = () => !autoMs() && !(rushAuto && phase === 'RUSH'); if (autoMs()) ms = Math.min(ms, autoMs());
  ms /= speed();
  const g = Fx.add('<i></i><img src="img/btn_push.webp" alt="">', 'rgauge' + (red ? ' red' : '')), bar = g.querySelector('i'); $('btnWrap').classList.add('push');
  return new Promise(res => {
    let v = 0, last = performance.now(), done = false;
    const set = () => { bar.style.width = Math.min(100, v) + '%'; };
    const fin = () => { if (done) return; done = true; clearInterval(iv); pushWaiter = null; $('btnWrap').classList.remove('push'); g.remove(); res(); };
    const tap = () => { if (done) return; v += 20; gs('rTick'); Fx.shake(1); set(); if (v >= 100) fin(); else pushWaiter = tap; };
    pushWaiter = tap;
    const iv = setInterval(() => { const t = performance.now(); if (!byHand()) v += Math.max(0, t - last) / ms * 100; last = t; set(); if (v >= 100) fin(); }, 30);   // 画面の描き直しが止まっても必ず進む
  });
}
async function breakMiss() {        // ハズレ：押した瞬間に画面が割れて、暗く落ちる
  Fx.glass(); Fx.shake(3); await wait(420);
  const d = Fx.add('', 'blk'); d.style.opacity = '.7'; await wait(280); Fx.clear();
}
// プチュン：意図して全部消す所だけ（RUSH の頭の告知）。リーチの入りには使わない
const spIn = () => { Fx.flash('#fff', 320, .95); Fx.shake(1); return wait(140); };      // SP の入り：白い光でつなぐ
async function lcdDark(ms) { const d = Fx.add('', 'blk'); await wait(ms); d.remove(); }      // 液晶だけ暗くする（梟・半赫者の台詞の前の間）
async function puchun(ms = 450) { const d = Fx.add('', 'blk'); $('cab').classList.add('allDark'); yakuTone('dark'); S('puchun'); await wait(ms); d.remove(); $('cab').classList.remove('allDark'); yakuTone(rbOn ? 'bright' : null); }
// 当たりの見せ場：手と筐体のランプが一緒に色を変え続ける（手だけ光らせない）
let rbOn = null;
function cabRb(on) { $('cab').classList.toggle('cabRb', !!on); }      // 筐体の虹（図柄の当たりの見せ場だけ）
const RBC = ['#ff2a4a', '#ff8a1a', '#2aff6a', '#ff3ad0', '#2ab8ff'];
function rbCycle(on) {
  clearInterval(rbOn); rbOn = null; cabRb(on);
  const h = document.querySelector('.ykHand'); if (!h) return;
  if (!on) { h.style.filter = ''; return; }
  let i = 0; const step = () => { const c = RBC[i++ % RBC.length]; h.style.filter = `drop-shadow(0 0 10px ${c}) drop-shadow(0 0 22px ${c}) brightness(1.15)`; };
  step(); rbOn = setInterval(step, Fx.soft() ? 1500 : 450);
}
// 役物の明るさ（落ちている間に暗くする・明るく光らせる）
function yakuTone(t) { document.querySelectorAll('.ykBox, .ykRest').forEach(e => e.style.filter = t === 'dark' ? 'brightness(.12) saturate(.4)' : t === 'bright' ? 'brightness(1.3) contrast(1.05)' : ''); }
function hideReels(on) { $('lcd').classList.toggle('hideReels', !!on); }
function focus(on) { $('lcd').classList.toggle('focus', !!on); }   // 大きな演出の間：保留・回転数・RUSHの表示をどける（図柄は残す）
function clean(on) { $('lcd').classList.toggle('clean', !!on); }      // 絵だけ見せる（図柄・保留・数字・RUSHの表示を消す）
function toast(t) { const el = $('toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), 2200); }
function setBusy() { document.body.classList.toggle('busy', phase === 'BONUS' || phase === 'RUSH' || phase === 'RESULT'); }
// 保留（宝石の絵）：色つきの保留の回転だけ、液晶の左下に出す
const HOLD_IMG = { h_flash: 'white', h_blue: 'blue', h_green: 'green', h_purple: 'purple', h_red: 'red', h_gold: 'gold', h_rb: 'rb', rh_red: 'red', rh_rb: 'rb', kaneki: 'kaneki2' };
function drawHolds() {
  const h = $('holds'), k = spinning && phase === 'NORMAL' ? HOLD_IMG[curHold] : null, v = k ? k + (curHold === 'h_flash' ? ' fl' : '') : '';
  if (h.dataset.v === v) return; h.dataset.v = v; h.innerHTML = k ? `<img class="${v}" src="img/hold_${k}.webp" alt="">` : '';
}
const sessionDiff = () => Math.round(G.balls - (G.sit || 0) - G.invest * SPEC.BALLS_PER_1K / 1000);
// 差玉グラフ・収支・総投資は「今日の合計」で見せる：座った時点までの今日の分（DAY）＋座ってからの増減。座り直しても0に戻らない
const DAY = { diff: 0, inv: 0 };
const dayDiff = () => DAY.diff + sessionDiff();
// ---- 大当たり履歴・差玉グラフ（履歴と今日のグラフの点は records.js が残す） ----
const HIST = [], PTS = [0]; let ptSpin = 0, ptStep = 5, hitSpin = 0;
function addHist(kind, total, chains) { const h = { spin: hitSpin, kind, total, chains, at: Date.now() }; HIST.unshift(h); R.pushHist(h); if (HIST.length > 200) HIST.pop(); drawHist(); graphPoint(true); }
const HIST_N = 10; let histN = HIST_N;      // 大当たり履歴：はじめに出す件数（「もっと見る」で20件ずつ増える）
function drawHist() {
  const el = $('histMini'); if (!el) return;
  if (!HIST.length) { el.innerHTML = '<div class="empty">まだ大当たりがありません</div>'; return; }
  const hide = !!R.data.set.noCharge, L = hide ? HIST.filter(h => h.kind !== 'charge') : HIST, left = L.length - histN;
  $('histF').textContent = hide ? 'CHARGEも出す' : 'CHARGEを隠す';
  el.innerHTML = (L.length ? '' : '<div class="empty">CHARGEのほかは、まだありません</div>') + L.slice(0, histN).map(h => `<div class="hr ${h.kind}"><span class="num">${fmt(h.spin)}回転</span><b>${{ rush: 'RUSH', b3000: 'BONUS', charge: 'CHARGE', up: 'CHARGE→RUSH' }[h.kind]}</b><span class="num">${h.chains ? h.chains + '連 ' : ''}${fmt(h.total)}個</span></div>`).join('')
    + (left > 0 ? `<button class="hmore" id="histMore">もっと見る（あと${left}件）</button>` : histN > HIST_N ? '<button class="hmore" id="histLess">たたむ</button>' : '');
  if ($('histMore')) $('histMore').onclick = () => { histN += 20; drawHist(); }; if ($('histLess')) $('histLess').onclick = () => { histN = HIST_N; drawHist(); };
}
function graphPoint(force) {
  if (!force && G.spins - ptSpin < ptStep) return; ptSpin = G.spins;
  const v = dayDiff(); if (PTS[PTS.length - 1] !== v || force) { PTS.push(v); if (PTS.length > 500) { for (let i = PTS.length - 2; i > 0; i -= 2) PTS.splice(i, 1); ptStep *= 2; } }     // 多くなったら全体を1つおきに間引く（形は残る）
  liveKick();
}
// 座った時：今日の分を記録から読み、グラフの点も続きから。点が無い時（この版の前の分）は、収支の線から作る
function loadDay() {
  const t = R.buckets()[1], g = R.data.graph, d = R.dayOf(), ok = g.day === d;
  DAY.diff = Math.round((t.profit || 0) / SPEC.YEN_PER_BALL); DAY.inv = t.invest || 0;
  const own = ok && g.bd === d && Array.isArray(g.b) && g.b.length, a = own ? g.b : ok ? g.p.map(x => Math.round(x[1] / SPEC.YEN_PER_BALL)) : [];
  ptStep = own && g.bs >= 5 ? g.bs : 5; ptSpin = G.spins; LV.b = null; LV.ms = 0;
  PTS.length = 0; PTS.push(...(a.length ? a : [0])); if (PTS[PTS.length - 1] !== DAY.diff) PTS.push(DAY.diff);
  drawGraph();
}
function clearDay() { DAY.diff = DAY.inv = 0; PTS.length = 0; PTS.push(0); ptStep = 5; ptSpin = G.spins; }      // 日付が変わった時
// 収支・持ち玉・グラフの先を、本当の値まで滑らかに動かす。変わっている間だけ動き、止まれば何もしない（グラフの描き直しは1秒に約12回まで）
const LV = { on: false, b: null, d: 0, fb: 0, fd: 0, tb: 0, td: 0, t0: 0, ms: 0, g: 0 };
const setTxt = (id, t) => { const el = $(id); if (el.textContent !== t) el.textContent = t; };
function liveKick() { if (!LV.on) { LV.on = true; requestAnimationFrame(liveStep); } }
function liveStep(now) {
  LV.on = false;
  const tb = G.balls, td = dayDiff();
  if (LV.b === null) { LV.b = LV.tb = tb; LV.d = LV.td = td; }
  if (tb !== LV.tb || td !== LV.td) { LV.fb = LV.b; LV.fd = LV.d; LV.tb = tb; LV.td = td; LV.t0 = now; LV.ms = Math.min(1400, Math.max(200, Math.abs(td - LV.d) * .6)); }
  const k = LV.ms ? Math.min(1, Math.max(0, (now - LV.t0) / LV.ms)) : 1;
  LV.b = k < 1 ? LV.fb + (tb - LV.fb) * k : tb; LV.d = k < 1 ? LV.fd + (td - LV.fd) * k : td;
  const p = Math.round(LV.d) * SPEC.YEN_PER_BALL, c = 'num ' + (p > 0 ? 'pos' : p < 0 ? 'neg' : '');
  setTxt('dBal', yen(p) + '円'); if ($('dBal').className !== c) $('dBal').className = c;
  setTxt('dBalls', fmt(Math.round(LV.b)) + '発'); setTxt('dInv', fmt(DAY.inv + G.invest) + '円');
  if (k < 1) { if (now - LV.g > 80) { LV.g = now; drawGraph(); } liveKick(); }
  else if (LV.ms) { LV.ms = 0; LV.g = now; drawGraph(); }
}
let graphQ = false;
function drawGraph() {
  if (graphQ) return; graphQ = true;
  requestAnimationFrame(() => {
    graphQ = false;
    const cv = $('slump'); if (!cv) return; const cur = LV.b === null ? dayDiff() : Math.round(LV.d), pts = PTS.slice(); if (LV.ms && pts.length > 1 && pts[pts.length - 1] === LV.td) pts.pop(); if (pts[pts.length - 1] !== cur) pts.push(cur);
    const peak = Math.max(0, ...pts), bottom = Math.min(0, ...pts);
    $('slDiff').textContent = `${cur >= 0 ? '+' : ''}${fmt(cur)}発`; $('slDiff').style.color = cur > 0 ? '#3ee69a' : cur < 0 ? '#ff6b8a' : '#fff';
    $('slPeak').textContent = `最高 ${peak >= 0 ? '+' : ''}${fmt(peak)} / 最低 ${fmt(bottom)}`;
    const rect = cv.parentElement.getBoundingClientRect(); if (rect.width < 20) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2); const cW = Math.round(rect.width * dpr), cH = Math.round(rect.height * dpr); if (cv.width !== cW) cv.width = cW; if (cv.height !== cH) cv.height = cH;
    const x = cv.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0);
    const w = rect.width, h = rect.height, pL = 40, pR = 8, pT = 10, pB = 10, cw = w - pL - pR, ch = h - pT - pB;
    const span = Math.max(5000, peak - bottom), yMin = bottom - span * .12, yMax = peak + span * .12;
    const toX = (i) => pL + (i / Math.max(1, pts.length - 1)) * cw, toY = (v) => pT + ((yMax - v) / Math.max(1, yMax - yMin)) * ch;
    x.clearRect(0, 0, w, h); x.font = '9px system-ui,sans-serif'; x.textAlign = 'right'; x.lineWidth = 1;
    [yMax, 0, yMin].forEach(v => { const y = toY(v); x.strokeStyle = 'rgba(255,180,200,.12)'; x.beginPath(); x.moveTo(pL, y); x.lineTo(w - pR, y); x.stroke(); x.fillStyle = '#c9a0b4'; const k = Math.round(v / 100) / 10; x.fillText(v === 0 ? '0' : `${k > 0 ? '+' : ''}${k}k`, pL - 4, y + 3); });
    x.strokeStyle = 'rgba(255,255,255,.45)'; x.setLineDash([4, 3]); x.beginPath(); x.moveTo(pL, toY(0)); x.lineTo(w - pR, toY(0)); x.stroke(); x.setLineDash([]);
    x.lineWidth = 2;
    for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i]; x.strokeStyle = (a >= 0 && b >= 0) ? '#facc15' : (a < 0 && b < 0) ? '#f43f5e' : '#fb923c'; x.beginPath(); x.moveTo(toX(i - 1), toY(a)); x.lineTo(toX(i), toY(b)); x.stroke(); }
    x.fillStyle = cur >= 0 ? '#fef08a' : '#fda4af'; x.beginPath(); x.arc(toX(pts.length - 1), toY(cur), 3, 0, Math.PI * 2); x.fill();
  });
}
window.addEventListener('resize', () => drawGraph());
function drawStats() {
  graphPoint(false); setTxt('slTop', `最大 ${G.maxChain || 0}連 / ${fmt(G.maxOne || 0)}個`);
  $('dCur').textContent = fmt(G.cur); $('dTot').textContent = '総 ' + fmt(G.spins);
  liveKick();
  $('hudSpin').textContent = fmt(G.cur);
  drawCtrl();
  if (phase === 'NORMAL' && !spinning && !autoMode) lcdStatus(G.spins ? '' : 'STANDBY', G.spins ? '' : '長押しハンドルかオートで開始');
  else lcdStatus('');
  setBusy();
  const hb = $('bHome'); $('bHomeD').style.display = hb && hb.style.display !== 'none' && window.KA ? '' : 'none';
}
function drawAll() { drawStats(); drawHolds(); if (curTab === 'data' && $('mData').classList.contains('open')) renderTab(); }

// ---- 玉の出入り（g0.1 と同じ） ----
function pay(disp) {
  const gain = Math.round(disp * SPEC.NET);
  G.balls += gain; G.dayOut += disp;
  R.add('profit', gain * SPEC.YEN_PER_BALL); R.add('disp', disp);
  graphPoint(true);
}
function spend(cost) {
  if (window.KA && KA.daySpend) KA.daySpend(cost, G.balls, G.invest);      // 10万円勝負（玉を減らす前に）
  costAcc += cost; cost = Math.floor(costAcc); costAcc -= cost;
  while (G.balls < cost) { G.invest += 500; G.balls += 125; R.add('invest', 500); }
  G.balls -= cost; G.used += cost; R.add('used', cost);
  R.add('profit', -cost * SPEC.YEN_PER_BALL);
  rateBalls += cost; if (rateBalls >= SPEC.BALLS_PER_1K) { rateBalls -= SPEC.BALLS_PER_1K; wobble(); }
  liveKick();
}
// ---- テンパイの図柄（実機の「図柄の法則」）。当たり・RUSH・リーチは spec.js で決まったあとなので、確率は変わらない ----
//   1 店長：不殺の梟で80%／2 西尾：西尾SPで当たればRUSH濃厚／3 董香・5 雛実：家族で80%（3は月山SPでも）／4 絢都：当たればRUSH 35%
//   6 月山：月山SPで当たればRUSH濃厚／7 金木：RUSH濃厚（spec.js）／8 ヤモリ：喰種クライマックスならRUSH濃厚
//   rh＝RUSHの当たり・nh＝3000の当たり・m＝ハズレの時に、その図柄が出る割合。書いていない図柄は残りを等分する
const TP_N = {
  r_tencho: { rh: { 1: .5 }, nh: { 1: .5 }, m: { 1: .5 } }, r_touka: { rh: { 3: .5 }, nh: { 3: .5 }, m: { 3: .5 } },
  r_nishio: { rh: { 2: .5 }, nh: { 2: 0 }, m: { 2: .21 } }, r_fukoroshi: { rh: { 1: .35 }, nh: { 1: .35 }, m: { 1: .34 } },
  r_tsukiyama: { rh: { 6: .4, 3: .3 }, nh: { 6: 0, 3: .3 }, m: { 6: .18, 3: .0106 } }, r_family: { rh: { 3: .3, 5: .3 }, nh: { 3: .3, 5: .3 }, m: { 3: .074, 5: .074 } },
  r_yamori: { rh: { 8: .45 }, nh: { 8: 0 }, m: { 8: 0 } }, r_amon: { rh: { 8: .45 }, nh: { 8: 0 }, m: { 8: 0 } }
};
const TP_AYATO = { rh: .0957, nh: .16 };            // 4 絢都：当たりのうちRUSHが35%になる出方
function pickDigit(ds, fix) {                       // fix：{図柄: 割合}。残りは等分
  const rest = ds.filter(d => fix[d] == null), left = 1 - ds.reduce((a, d) => a + (fix[d] || 0), 0); let u = rnd();
  for (const d of ds) { u -= fix[d] == null ? left / rest.length : fix[d]; if (u < 0) return d; } return rest[rest.length - 1];
}
const otherDigit = (d) => { let x; do { x = 1 + Math.floor(rnd() * 8); } while (x === d); return x; };
function tuneDigits(s) {
  if (!s.reach || s.tenpai === 7) return s;
  const hit = s.k === 'zoro', k = hit ? (s.rush ? 'rh' : 'nh') : 'm', fix = Object.assign({}, hit ? { 4: TP_AYATO[k] } : null, (TP_N[s.reach] || {})[k]);
  const d = s.tenpai = pickDigit([1, 2, 3, 4, 5, 6, 8], fix); s.digits = [d, hit ? d : otherDigit(d), d]; return s;
}
//   RUSH中：3・7 は濃厚（ハズレでは出ない）。ほかは期待度の高い順を解析に合わせる（1・5 ＞ 8 ＞ 4 ＞ 2・6）。絢都の4・ヤモリの8は大チャンス
const TP_R = { h: { 1: .16, 2: .10, 3: .12, 4: .11, 5: .16, 6: .10, 7: .12, 8: .13 }, m: { 1: .093, 2: .221, 3: 0, 4: .197, 5: .093, 6: .220, 7: 0, 8: .176 } };
const TP_RS = { rr_ayato: [4, .35, .014], rr_bayato: [4, .35, .053], rr_yamori: [8, .35, .019], rr_byamori: [8, .35, .036] };
function rushDigit(hit, reach) {
  const w = Object.assign({}, TP_R[hit ? 'h' : 'm']), sp = TP_RS[reach];
  if (sp) { const p = sp[hit ? 1 : 2], o = w[sp[0]]; Object.keys(w).forEach(d => w[d] *= (1 - p) / (1 - o)); w[sp[0]] = p; }
  return pickDigit([1, 2, 3, 4, 5, 6, 7, 8], w);
}
// ---- 1回転を引く（リコリコと同じく、何も起きない回転は一瞬で終わる） ----
function drawSpin() {
  if (G.outDay !== R.dayOf()) { G.outDay = R.dayOf(); G.dayOut = 0; }
  spend(SPEC.BALLS_PER_1K / rateNow);
  let s = null; if (forceNext) { s = forceNext(); forceNext = null; }
  s = tuneDigits(s || GSpec.drawNormal(rnd));
  G.spins++; G.cur++; R.add('spins', 1); R.max('maxHama', G.cur);      // ハマりは、まだ当たっていない今の分も数える（ランキング）
  const hit = s.k === 'zoro';                       // 演出の記録は、見せなかった回転（当りオートで飛ばした分）も数える
  if (s.hold) R.stat('play', s.hold, hit);
  s.yokoku.forEach(id => R.stat('play', id, hit));
  if (s.reach) R.stat('play', s.reach, hit);
  if (s.tenpai === 7) R.stat('play', 't7', hit);
  if (s.drop == null) s.drop = decideDrop(s);
  if (s.dropSnd === undefined) s.dropSnd = dropSound(s);
  if (s.tease === undefined) s.tease = decideTease(s);
  if (s.drop) R.stat('play', 'drop_p50', hit);
  if (s.tease) R.stat('play', 'tz_' + s.tease, s.drop);         // 前ぶれの「当たり」は手が落ちたかどうか
  if (s.dropSnd === 'hi') R.stat('play', 'snd_hi', hit);
  if (s.dropSnd === 'lo') R.stat('play', 'snd_lo', hit);
  if (s.drop) { G.sb++; R.add('sb', 1); if (hit) { G.sbw++; R.add('sbw', 1); } }   // 先バレ勝率＝手が落ちた回数のうち図柄揃いになった回数（理論値50%）
  if (hit && !s.drop) R.stat('play', 'suri', s.rush);   // すり抜け（手が落ちない図柄揃い）→ RUSH
  return s;
}
// ---- 先役物落下（保留入賞時＝玉が入った瞬間に手が落ちる）。実機の「通常時 先役物落下カスタム」 ----
//   解析（超デカ超一撃ver）：OFF／25%／50%／99%／EX（RUSH突入大当り濃厚）。信頼度＝落ちたときに図柄揃いになる割合
//   図柄揃いはほぼ手が落ちる（97%）。落ちない「すり抜け」は 3% だけで、すり抜けは RUSH 確定（作者の決め）
//     → RUSH なしの図柄揃いは必ず落ちる、RUSH ありは 94% で落ちる（0.5×100% + 0.5×94% = 97%）
//   ハズレで落ちる割合は「信頼度が解析の値になる」ように逆算する
//   喰種CHARGE では落とさない。見せ方だけの抽選なので、当たる確率・RUSH・出玉は変わらない
const DROP_R = 0.50;                                // 信頼度は50%に固定（作者の決め。カスタムは無くした）
const DROP_SHARE = 0.97, SURI_RUSH = 0.06;          // 図柄揃いで落ちる割合／RUSH の当たりで落ちない割合
function decideDrop(s) {
  if (s.k === 'charge') return false;
  if (s.k === 'zoro') return !s.rush || rnd() >= SURI_RUSH;
  return rnd() < SPEC.ZORO * DROP_SHARE * (1 - DROP_R) / DROP_R / (1 - SPEC.ZORO - SPEC.CHARGE);
}
const dropRate = () => SPEC.ZORO * DROP_SHARE / DROP_R;   // 1回転あたり手が落ちる確率（約1/515）
// ---- 落下音（g1.1）：低音＝図柄揃いだけ（濃厚）、高音＝信頼度 約75%（推定）、ほかは通常のガシャーン ----
const SND_LO = 0.25, SND_HI = 0.25, R_HI = 0.75;
function dropSound(s) {
  if (!s.drop) return null;
  if (s.k === 'zoro') { const u = rnd(); return u < SND_LO ? 'lo' : u < SND_LO + SND_HI ? 'hi' : 'n'; }
  const missDrop = dropRate() - SPEC.ZORO * DROP_SHARE;   // ハズレで落ちる割合（1回転あたり）
  if (missDrop <= 0) return 'n';
  return rnd() < Math.min(1, SPEC.ZORO * DROP_SHARE * SND_HI * (1 - R_HI) / R_HI / missDrop) ? 'hi' : 'n';
}
// ---- 落下の前ぶれ（g1.1）：r＝前ぶれのあと手が落ちる割合、t＝落ちるときに前ぶれがつく割合（推定） ----
//   解析（チャンス示唆カスタム）：手の点滅 約25%・金属音 約50%。弱落下は前作の値（約66%）を借りる
const TEASE = { flash: { r: 0.25, t: 0.12, name: '手の点滅' }, clank: { r: 0.50, t: 0.18, name: '金属音' }, twitch: { r: 0.66, t: 0.12, name: '弱落下' } };
function decideTease(s) {
  if (s.k === 'charge') return null;
  const D = dropRate(); if (!D) return null;
  if (s.drop) { let u = rnd(); for (const k in TEASE) { if (u < TEASE[k].t) return k; u -= TEASE[k].t; } return null; }
  if (s.k === 'zoro') return null;                          // すり抜けは前ぶれも無し
  let u = rnd(); for (const k in TEASE) { const p = D * TEASE[k].t * (1 - TEASE[k].r) / TEASE[k].r / (1 - D); if (u < p) return k; u -= p; } return null;
}
// 見せる回転（先バレオートで止まる）：当たり・先役物落下・落下の前ぶれ・予告・ノーマル以外のリーチ・紫以上の保留
const WEAK_HOLD = { h_flash: 1, h_blue: 1, h_green: 1 };
const isSb = (s) => !!s.drop || !!s.tease || s.yokoku.length > 0 || (s.reach && s.reach !== 'r_normal') || (!!s.hold && !WEAK_HOLD[s.hold]);
const isShow = (s) => s.k !== 'miss' || isSb(s);
let autoMode = null, autoTimer = null, holdTimer = null;   // autoMode：HOLD（長押し）／SB（先バレオート）／HIT（当りオート）
function randomMiss() { const p = [1, 2, 3, 4, 5, 6, 8].sort(() => rnd() - .5); setReel(0, p[0], false); setReel(1, p[1], false); setReel(2, p[2], false); }   // 3つとも違う・7 なし（そろって見えない）
function spinVisual(on) { if (on) roll([0, 1, 2]); else stopRoll(); }
function startAuto(mode) {
  if (phase !== 'NORMAL' || spinning) return;
  clearInterval(autoTimer); autoMode = mode; spinVisual(true); lcdStatus(''); drawStats();
  autoTimer = setInterval(() => {
    if (phase !== 'NORMAL' || spinning) return;
    const n = mode === 'HIT' ? 14 : mode === 'SB' ? 5 : 2;
    for (let i = 0; i < n; i++) {
      const s = drawSpin();
      if (s.k !== 'miss' || (mode !== 'HIT' && isShow(s))) {
        clearInterval(autoTimer); autoTimer = null; stopRoll();
        const goOn = mode === 'HIT' && s.k === 'charge' && !s.up;   // CHARGE（昇格なし）では当りオートを止めない
        if (s.k !== 'miss' && mode !== 'HOLD' && !goOn) autoMode = null;        // 当たったらオートは止める
        spinNormal(s).then(() => { drawAll(); if (autoMode === mode && phase === 'NORMAL') startAuto(mode); else if (!spinning) { spinVisual(false); randomMiss(); } });
        return;
      }
    }
    $('hudSpin').textContent = fmt(G.cur); $('dCur').textContent = fmt(G.cur);
  }, mode === 'HOLD' ? 60 : 36);
}
async function oneSpin() {
  if (phase !== 'NORMAL' || spinning) return;
  if (autoMode) stopAuto();
  const s = drawSpin();
  if (isShow(s)) { await spinNormal(s); drawAll(); return; }
  spinVisual(true); await new Promise(r => setTimeout(r, 110)); spinVisual(false); randomMiss(); drawAll();
}

// =========================================================================
// 役物
// =========================================================================
//   opt.snd（n・hi・lo）：先バレの「ドドパーン」。「パ」を着地に合わせる（lo＝濃厚は低い音）
//   opt.first：図柄揃いの初当たり。シュー（落ちる間）→ バン（着地）→ 虹の背景の音
const FIRST_FALL = 360, FIRST_RB = 2700, EDM_MS = 4690;   // 初当たりの落ちる時間／最初の虹の長さ（着地から）／EDM の長さ（最後の小節の終わりまで）
let firstAt = 0;
async function yakuDrop(mode, opt = {}) {
  let own = false;                    // 専用の音を予約できたか（だめなら今までの合成の音）
  const pre = (fall) => { if (typeof GS === 'undefined') return; own = opt.rush ? GS.rushFall(fall) : opt.first ? GS.firstFall(fall) : (mode === 'hand' && opt.snd) ? GS.saki(opt.snd, fall) : GS.teochi(mode, fall); };
  await Yaku.drop(mode, () => {
    if (opt.first) { firstAt = performance.now(); gs('firstLand'); }
    if (opt.rb) { cabRb(true); Fx.higan(2, 'rb'); Fx.bg('bg_rainbow'); Fx.clear(); clean(true); }        // 全落ち：着地の瞬間に虹（宇宙）の背景だけ（図柄も数字も消す）
    if (opt.omedeto) { Fx.bg('c_omedeto'); Fx.clear(); clean(true); }    // RUSH の手落ち：「おめでとう」だけ（手が上がるまで）
    if (opt.glass) Fx.glass(!!opt.snd);               // 手が落ちて画面が割れる
    if (own) { /* 音は予約済み */ } else if (typeof GS !== 'undefined') { if (mode === 'all') GS.dropAll(); else GS.drop(opt.snd || (opt.low ? 'lo' : 'n')); } else S('gashan');
    Fx.flash(opt.snd === 'lo' || opt.low ? '#ff0000' : (opt.col || '#ff3030'), 320, .75); Fx.shake(2);
    if (opt.snd === 'lo' || opt.low) setTimeout(() => Fx.flash('#ff0000', 600, .45), 260);
  }, pre, mode === 'all' ? FIRST_FALL : undefined);
}

// =========================================================================
// 通常時の1回転
// =========================================================================
const isHot = (e) => e && e.r >= .7;
const gs = (fn, ...a) => { try { if (typeof GS !== 'undefined') GS[fn](...a); } catch (e) {} };
async function tease(k) {
  if (k === 'flash') { Yaku.tint('red'); gs('glint'); await wait(220); Yaku.tint(null); await wait(140); Yaku.tint('red'); await wait(220); Yaku.tint(null); }
  else if (k === 'clank') { gs('clank'); Yaku.jolt(); Fx.shake(1); await wait(500); }
  else if (k === 'twitch') { gs('twitch'); await Yaku.twitch(); }
  await wait(320);
}
async function entryDrop(s) {
  await yakuDrop('hand', { snd: s.dropSnd || 'n', glass: 1 });
  await wait(250); Fx.clear(); Fx.bg('c_lize_glass'); await wait(s.dropSnd === 'lo' ? 1300 : 1000);   // ガラスの向こうにリゼ
  await Yaku.rise(350); await wait(600); Fx.bg(null);
}
const YK_ART = { y_lize: ['c_lize_hit'], y_kaneki2: ['fx_chain'], y_mask: ['bg_mask_close', 'bg_mask_open', 't_mask_line'], y_mask2: ['bg_mask_close', 'bg_mask_open', 't_boku', 't_ha', 't_ghoul'] };   // 予告で使う絵
// ---- インパクトフラッシュ（インフラ）：いつもの演出の裏で、専用の音を2回鳴らす。鳴り終わってから当たりの演出へ進む ----
//   通常時はRUSH突入の当たりだけ、RUSH中は当たりだけ、上乗せジャッジは成功だけで出る（解析の「濃厚」）。割合は推定。見せ方だけで、確率は変わらない
//   場所：in＝RUSHの回り始め／vs＝バトルの入り／push＝ボタンが出た時／judge＝ジャッジメントのボタンが出た時
const INFRA_N = 0.07, INFRA_S = 0.25, INFRA_R = 0.20;               // RUSH突入の当たりのうち（ふつうのリーチ／短いSP。合わせて約1割で、めったに聞けない）／RUSH中の当たりのうち（たまに聞ける）。daiki の決め
let infraEnd = 0;
const pickOne = (a) => a[Math.floor(rnd() * a.length)];
function infraStart() {
  const ms = typeof GS !== 'undefined' ? GS.INFRA_MS : 6800; gs('infra'); infraEnd = performance.now() + ms;
  clearTimeout(infraStart.t); infraStart.t = setTimeout(() => $('cab').classList.remove('infra'), ms);
  cabRb(true); $('cab').classList.add('infra'); Fx.flash('#fff', 420, 1); R.stat('play', phase === 'RUSH' ? 'infra_r' : 'infra', true);
}
async function infraWait() {        // 鳴り終わるまで待つ。残りが長い時は、金木の目から白く明るくなっていく「溜め」を見せる
  const real = (ms) => new Promise(r => setTimeout(r, ms)), rest = infraEnd - performance.now(); if (!infraEnd) return;
  infraEnd = 0;
  if (rest > 700) {
    const l = $('lcd').classList, had = l.contains('hideReels'), ld = $('lcd').classList.contains('focus');
    Fx.clear(); hideReels(true); focus(true); Fx.bg('c_kaneki_line'); Fx.flash('#fff', 200, .6);
    const g = Fx.add('', 'ihold'); g.style.animationDuration = rest + 'ms';
    await real(rest * .55); Fx.bg('c_kaneki_neon'); await real(rest * .45);
    g.remove(); hideReels(had); focus(ld);
  } else if (rest > 0) await real(rest);
  $('cab').classList.remove('infra'); cabRb(false);
}
let skipOK = false, HIST_UP = false;   // 演出を飛ばせるのは、通常時のハズレの回転だけ
async function spinNormal(s) {
  const loud = !!s.drop;                       // 先バレ（手の落下）までは静かに：図柄の停止音は鳴らさず、リーチも小さく
  skipOK = !(s.k === 'zoro' || s.k === 'charge');
  spinning = true; curHold = s.hold; drawHolds(); lcdStatus(''); rim(s.hold === 'h_rb');
  Fx.clear(); Fx.bg(null); smallReels(false);
  if (s.k === 'zoro' || s.up) Fx.boost();      // 当たり：このあと使う絵を急いで読む
  await Fx.need(s.yokoku.flatMap(id => YK_ART[id] || []).concat(Object.values(SP_ART[s.reach] || {}).filter(v => typeof v === 'string'), s.drop || s.k === 'zoro' ? ['fx_glass', 'c_lize_glass'] : [], s.k === 'charge' ? ['c_charge'] : [], s.reach === 'r_amon' ? ['c_tooru', 'c_amon_dame', 'c_vs_amon'] : s.reach === 'r_yamori' ? ['c_clx_mono', 'c_clx_col'] : []));
  // 玉が入った瞬間：前ぶれ（点滅・金属音・弱落下）→ 一瞬止まって → 手が落ちる（先役物落下）
  if (s.drop) await entryDrop(s);              // 前ぶれ（点滅・金属音・弱落下）はなし。いきなり落ちる
  roll([0, 1, 2]);
  const base = 1400;
  let dropped = false;
  for (const id of s.yokoku) { const d = await yokoku(id, s); if (d) dropped = true; }
  if (s.k === 'charge') {
    await wait(base * 0.5); setReel(0, s.digits[0], false); await wait(260); setReel(2, s.digits[2], false); await wait(260); setReel(1, s.digits[1], false);
    await wait(300);
  } else if (s.reach) {
    await wait(base * 0.35); setReel(0, s.digits[0], loud); await wait(300); setReel(2, s.digits[2], loud);
    if (s.tenpai === 7) { reelEl(0).classList.add('tenpai'); reelEl(2).classList.add('tenpai'); }
    Fx.higan(1); if (loud) S('reach'); else gs('softReach'); await wait(800);      // テンパイ：彼岸花が点灯
    // 確定の予告（鎖が切れる・僕は喰種だ・落下音の低音）が出た当たりは、長い煽りをせずにそのまま全部落とす
    const sure = s.k === 'zoro' && (s.yokoku.some(id => ALL[id] && ALL[id].r >= 1) || s.dropSnd === 'lo');
    if (s._inf === undefined) s._inf = s.k === 'zoro' && s.rush && !s._kak && !testJRevive && !testRush && rnd() < (!sure && SHORT[s.reach] && ALL[s.reach].sp ? INFRA_S : INFRA_N) ? pickOne(!sure && ALL[s.reach].sp && s.reach !== 'r_zenkai' ? (SHORT[s.reach] ? ['vs', 'push'] : ['vs', 'push', 'judge']) : ['judge']) : null;
    if (sure) { await wait(400); await yakuDrop('all', { col: '#fff', rb: 1, first: 1 }); dropped = true; }
    else if (s.k === 'zoro' && (s._kak || (!s._dev && s._inf !== 'vs' && s._inf !== 'push' && rnd() < KAKUSEI_RATE[s.rush ? 'rush' : 'b3000']))) { await kakuseiFlow(s); }   // 覚醒 → 喰種クライマックス（このあと全落ち）
    else { if (s.k === 'zoro' && (s._dev || (ALL[s.reach].sp && !SHORT[s.reach] && rnd() < DEV_RATE[s.rush ? 'rush' : 'b3000']))) await devFlow(s); dropped = (await reach(s)) || dropped; }
  } else {
    await wait(base * 0.55); setReel(0, s.digits[0], false); await wait(base * 0.15); setReel(2, s.digits[2], false); await wait(base * 0.18); setReel(1, s.digits[1], false); if (loud) S('stop');
  }
  rim(false); stopRoll(); Fx.clear(); if (s.k !== 'zoro') { Fx.bg(null); Fx.higan(false); } smallReels(false); bigFx(false);   // 当たりは虹の背景のまま BONUS へ
  spinning = false;
  if (s.k === 'zoro') await bonusZoro(s, dropped);
  else if (s.k === 'charge') await bonusCharge(s);
  if (Yaku.state !== 'up') await Yaku.rise();
  Yaku.tint(null);
  drawAll(); R.flush();
}

// ---- 予告（返り値：役物が全部落ちたら true） ----
async function yokoku(id, s) {
  const hit = s.k === 'zoro';
  if (id === 'y_kaneki' || id === 'y_kaneki2') {
    const kn = Fx.add('<img src="img/hold_kaneki2.webp" alt=""><i></i>', 'hkn'); gs('chain', .35);      // 金木保留：鎖が巻きつく → 切れれば当たり濃厚
    await wait(1300);
    if (id === 'y_kaneki2') { Fx.add('', 'chain'); gs('chain', .5); await wait(450); gs('chainBreak'); Fx.flash('#ff2a2a', 300, .7); Fx.clear('.hkn'); kn.classList.add('free'); Fx.chainBreak(); await wait(1100); }
    Fx.clear(); curHold = 'kaneki'; drawHolds(); return false;
  }
  if (id === 'y_lize') {
    bigFx(true); focus(true); gs('lize');
    Fx.bg('c_lize_hit'); Fx.flash('#c026d3', 260, .5);     // リゼ予告（結晶を割るリゼ）
    await wait(1500); Fx.clear(); Fx.bg(null); bigFx(false); focus(false); return false;
  }
  if (id === 'y_hand' || id === 'y_hand2') {        // 変動中の喰MAXハンド落下（約72%。落下音・低音は濃厚）
    if (s.drop || s._hand) return false;             // この回転でもう手が落ちていたら、もう一度は落とさない
    s._hand = true;
    await wait(500); Yaku.tint('red');
    await yakuDrop('hand', { snd: id === 'y_hand2' ? 'lo' : 'n' });
    await wait(700); await Yaku.rise(320); Yaku.tint(null); return false;
  }
  if (id === 'y_mask' || id === 'y_mask2') {
    bigFx(true); focus(true); hideReels(true); Fx.bg('bg_mask_close'); S('puchun'); await wait(900);
    if (id === 'y_mask') {
      Fx.slam('t_mask_line', { w: 46, x: 74, y: 50, flash: false, power: 1 }); await wait(1500); Fx.clear();   // 文字は顔に重ねず、右の空いている所
    } else {
      Fx.slam('t_boku', { w: 52, y: 32 }); await wait(650);
      Fx.slam('t_ha', { w: 40, y: 66 }); await wait(650); Fx.clear();
      Fx.bg('bg_fire'); Fx.slam('t_ghoul', { w: 92, y: 50, col: '#ff2a2a', power: 2, snd: false }); gs('kuishu'); await wait(1300); Fx.clear();
    }
    Fx.bg('bg_mask_open'); Fx.flash('#ff2a2a', 300, .6); gs('eye'); await wait(1000);
    Fx.bg(null); bigFx(false); focus(false); hideReels(false); return false;
  }
  return false;
}

const KAKUSEI_RATE = { rush: 0.145, b3000: 0.015 };  // 図柄揃いのうち「覚醒 → 喰種クライマックス」で見せる割合（見せ方だけ。平均8%）。いちばん長いので、めったに出さず、出れば RUSH は約90%
async function kakuseiFlow(s) {   // 約17秒。当たりの時だけ。衝撃音は 手落ち・白髪の開眼・喰種だ・VS だけにして、間は低い持続音と鼓動でつなぐ
  bigFx(true); focus(true); hideReels(true); clean(true);
  const sh = async (img, ms, o = {}) => { if (o.cut !== false) await cut(1, 60, 30); Fx.clear(); Fx.bg(img); if (o.fl) Fx.flash(o.fl, 220, .8); if (o.sk) Fx.shake(o.sk); if (o.snd) gs(o.snd); await wait(ms); };
  await yakuDrop('hand', { col: '#fff' }); Fx.glass(); await wait(300);
  await sh('c_kk_eyeglass', 800, { cut: false, fl: '#ff1a3c', sk: 2 }); gs('tension', true); await Yaku.rise(400); await wait(300);   // 割れた画面の奥の赤い目
  await sh('c_kk_yuki', 1700, { fl: '#fff' });                                      // 雪原（見せ場）
  await sh('c_kk_mouth', 1100, { fl: '#fff', snd: 'beat' });                        // 口の中のリゼ → 噛んで真っ赤
  await sh('bg_red', 400, { cut: false, fl: '#ff0000', sk: 2 });
  await sh('c_kk_redeye', 800, { cut: false });                                     // 暗い中の赤い目
  await sh('c_kk_redhair', 800, { snd: 'beat' });                                   // 赤く染まる
  await sh('c_kk_hair', 600, { cut: false, fl: '#fff', sk: 2 });                    // 白くなる髪
  gs('tension', false);
  await sh('c_kk_white', 1500, { cut: false, fl: '#ff1a3c', snd: 'eye' });          // 白髪・片目が赤い（開眼）
  await sh('c_kk_kuishuda', 1500, { sk: 1, snd: 'kuishu' });                        // 喰種だ（見せ場）
  await sh('c_kk_vs1', 1100, { cut: false, fl: '#ff1a3c', sk: 2, snd: 'slam' });                // 喰種クライマックス VSヤモリ
  await sh('c_kk_vs2', 900, { cut: false, fl: '#fff', sk: 2 });
  await sh('c_clx_mono', 500, { cut: false });                                                      // 白黒の金木 → 目が赤く
  Fx.add('', 'colr eyeR'); gs('beat'); await wait(900);
  await sh('c_kk_kuwarete', 1000, { fl: '#ff0000' });
  await sh('c_kk_shikata', 1200);                                                   // 仕方ないよね…（無音の間 → 全落ち）
  Fx.flash('#fff', 500, 1); Fx.shake(3); await wait(400);
  s._win = 'c_kaneki_win';
  [0, 1, 2].forEach(k => setReel(k, s.digits[k], false));
  R.stat('play', 'kakusei', true);
}
const DEV_RATE = { rush: 0.28, b3000: 0.10 };    // 長いSP（ヤモリ・亜門・半赫者・梟・全回転）で当たる時、その前に発展演出が付く割合（見せ方だけ）。長くなる分、RUSH の当たりに多め。短いリーチには付けない（長く見せて RUSH 率が低い、を作らない）
async function devFlow(s) {
  bigFx(true); focus(true); smallReels(true);
  Fx.bg('bg_tunnel'); $('lcd').classList.add('panL'); await wait(700);
  for (const c of ['c_boku_card', 'c_hitowo', 'c_miushinawanai']) { await cut(1, 50, 30); Fx.bg(c); Fx.flash('#fff', 150, .5); gs('rTick'); await wait(620); }
  Fx.bg('bg_tunnel'); $('lcd').classList.remove('panL'); $('lcd').classList.add('panR'); await wait(900); $('lcd').classList.remove('panR');
  await cut(1); Fx.bg('c_eyeclose'); S('puchun'); gs('beat'); await wait(1100);
  await blink(3, 60, 50);                                                   // 開眼：暗転をくり返して
  Fx.bg('bg_kakugan'); Fx.flash('#ff1a3c', 200, .9); Fx.shake(2); gs('eye'); await wait(800);
  await cut(1, 50, 30); Fx.bg('c_kakusei'); Fx.flash('#ff1a3c', 240, .8); Fx.shake(2); await wait(900);
  await cut(2, 50, 40);
  Fx.bg('c_kakugo'); Fx.flash('#fff', 260, 1); Fx.shake(2); gs('slam'); await wait(1300);
  R.stat('play', 'dev', true);
}
const LAMPS = [[15.1, 20.0], [19.3, 19.9], [23.3, 19.9], [27.3, 19.8]];   // 白黒の絵の上の位置
// 喰種クライマックスの入り：暗転させず、前の場面から白い光でそのままロゴへ。次の絵はロゴの裏で先に替えておく
async function climaxIn(next, ms) {
  Fx.flash('#fff', 320, .95); hideReels(true); Fx.band('t_climax'); Fx.shake(2); gs('slam'); await wait(500);
  Fx.bg(next); await wait(ms - 500); Fx.clear(); Fx.flash('#fff', 240, .7);
}
async function climaxYamori(hit, mid) {       // mid＝突激：指が光っている途中で手が落ちる（true を返す）
  Fx.bg('c_clx_mono'); hideReels(true); await wait(600);
  const n = hit ? 4 : 1 + Math.floor(rnd() * 3);
  for (let i = 0; i < n; i++) { const d = Fx.add('', 'colr'); d.style.cssText = `-webkit-mask-image:radial-gradient(circle at ${LAMPS[i][0]}% ${LAMPS[i][1]}%,#000 2.3%,transparent 2.9%);mask-image:radial-gradient(circle at ${LAMPS[i][0]}% ${LAMPS[i][1]}%,#000 2.3%,transparent 2.9%)`; gs('rTick'); Fx.flash('#ff1a3c', 120, .25); await wait(380); if (mid && (i === 2 || rnd() < 0.34)) return true; }
  if (hit) {   // 目だけ赤く光る（違和感：当たりの時だけ）→ カラー（暗転はしない）
    await wait(300); const e = Fx.add('', 'colr eyeR'); gs('eye'); await wait(1100);
    Fx.clear(); Fx.bg('c_clx_col'); Fx.flash('#ff1a3c', 300, .95); Fx.shake(2); await wait(900);
  } else await wait(700);
  hideReels(false);
}
// 全回転：図柄が3つ揃ったまま下で送られ、その上で金木の場面が次々に変わる（最後は虹の線の金木）
const ZENKAI = ['c_eyeclose', 'c_lize', 'c_kakugo', 'c_kk_redhair', 'c_kk_white', 'c_hankaku', 'c_kaneki_neon'], ZENKAI_R = ['c_vs_amon', 'c_ayato', 'c_hankaku', 'c_kaneki_neon'];
async function zenkai(list, ms, digits) {
  const l = $('lcd').classList; l.add('zenkai'); rim(true); let d = 0;
  for (const c of list) {
    Fx.bg(c); Fx.flash('#fff', 200, .75); gs('cutin');
    for (let i = 0; i < 4; i++) { d = d % 8 + 1; [0, 1, 2].forEach(k => setReel(k, d, false)); await wait(ms / 4); }
  }
  [0, 1, 2].forEach(k => setReel(k, digits[k], false)); Fx.flash('#fff', 260, .9); Fx.shake(2); gs('slam'); await wait(600);
  l.remove('zenkai');
}
// ---- リーチ（返り値：役物が全部落ちたら true） ----
const SP_ART = {          // リーチの見せ方：背景・入り方（eye＝横長の目のカットイン・face＝図柄を消して顔を見せる）
  r_katto: { face: 'c_eyeclose' }, r_ue: { eye: 'cut_kaneki_eye' }, r_tencho: { bg: 'bg_cafe' }, r_touka: { bg: 'bg_bar_touka' },
  r_yamori: { band: 't_climax' }, r_amon: { band: 't_climax' },
  r_hankaku: { glass: 1 }, r_fukoroshi: { bg: 'c_fukuro' },
  r_tsukiyama: { cut: 'c_vs_tsuki', bg: 'c_vs_tsuki' }, r_scrapper: { cut: 'c_vs_scrap', bg: 'c_vs_scrap' },
  r_nishio: { cut: 'c_nishio', bg: 'c_nishio' },
  r_family: { cut: 'c_hinami', bg: 'c_hinami' }, r_kyoteki: { glass: 1, bg: 'c_unknown_blond' }
};
// 不殺の梟：実機の流れを短くしたもの。彼岸花が満開 → 真っ暗 → 台詞が途切れ途切れに出る → 静かになって、白飛びで梟の顔（台詞の「私は悪だ」は絵に入っている）
// 文字の色：SP の間の台詞・「連打」「一撃」「押せ」が、赤ならチャンス、金なら当たり濃厚（解析。出る割合は推定）
const TONE = { hit: { g: 0.08, r: 0.30 }, miss: { g: 0, r: 0.12 } };
let testTone = null;
function setTone(hit) {
  const t = TONE[hit ? 'hit' : 'miss'], u = rnd(), k = testTone === 'g' && !hit ? 'r' : testTone || (u < t.g ? 'g' : u < t.g + t.r ? 'r' : 'w');      // ハズレで金は出さない
  const c = $('fxl').classList; c.toggle('tG', k === 'g'); c.toggle('tR', k === 'r');
}
const clearTone = () => $('fxl').classList.remove('tG', 'tR');
const filmLine = (h, c) => Fx.add(`<p>${h}</p>`, 'fkt ' + (c || ''));      // 台詞だけの場面の文字
async function fukuroFilm() {
  hideReels(true); Fx.higan(3); Fx.petals(true); gs('cutin'); await wait(900); Fx.petals(false); Fx.higan(0); await lcdDark(350);
  const ln = filmLine;
  Fx.add('', 'blk'); ln('<b>命</b>とは'); gs('beat'); await wait(950);
  Fx.clear(); Fx.bg('bg_fire'); ln('<b class="r">罪</b>を犯し続けるもの'); Fx.flash('#fff', 260, .9); Fx.shake(1); gs('slam'); await wait(1250);
  Fx.clear(); Fx.add('', 'blk'); ln('<b>命</b>とは'); gs('beat'); await wait(550);
  Fx.clear(); ln('悪', 'big'); Fx.flash('#ff1a3c', 160, .5); Fx.shake(2); gs('don'); await wait(420);
  Fx.clear(); Fx.add('', 'blk'); ln('<b class="r">悪</b>そのもの'); await wait(850);
  Fx.clear(); Fx.add('', 'blk'); ln('私は自覚する', 'dim'); await wait(1150);                 // ここは無音のため
  Fx.clear(); hideReels(false); Fx.bg('c_fukuro'); smallReels(true); gs('slam');
}
// 半赫者SP：実機の流れを短くしたもの。うつむいた金木 → 叫び → 題字 → 画面が割れて相手の台詞 → ぶつかり合い → 手を伸ばす半赫者
async function hankakuFilm() {
  hideReels(true); await lcdDark(300);
  Fx.bg('c_kk_hair'); gs('beat'); await wait(850);
  Fx.bg('c_kk_redeye'); gs('beat'); await wait(650);
  Fx.bg('bg_kakugan'); filmLine('ぐぁああああ！！', 'cry'); Fx.flash('#ff1a3c', 200, .7); Fx.shake(3); gs('cutin'); await wait(700);
  await cut(1); Fx.clear(); Fx.bg('c_hankaku_t'); Fx.flash('#fff', 260, .9); Fx.shake(2); gs('slam'); await wait(1500);
  Fx.glass(); await wait(380);
  Fx.clear(); Fx.add('', 'blk'); filmLine('まさか…<b class="r">赫者</b>'); await wait(950);
  Fx.clear(); for (const [c, f] of [['bg_break', '#fff'], ['bg_kakugan', '#ff1a3c'], ['bg_break', '#b46bff']]) { Fx.bg(c); Fx.flash(f, 160, .6); Fx.shake(1); gs('cutin'); await wait(300); }
  Fx.add('', 'blk'); filmLine('速い…しかも<br>なんて<b class="r">赫子</b>だ…'); await wait(1050);
  Fx.clear(); hideReels(false); Fx.bg('c_hankaku'); smallReels(true); gs('slam');
}
const FILM = { r_fukoroshi: fukuroFilm, r_hankaku: hankakuFilm };      // 専用の流れがあるリーチ。最後は「押せ」（実機に合わせて連打か一撃かの煽りは出さない）
async function reach(s) {
  const re = ALL[s.reach], hit = s.k === 'zoro', id = s.reach;
  if (id === 'r_normal') { await wait(1800); setReel(1, s.digits[1], hit || !!s.drop); return false; }
  if (id === 'r_zenkai') {
    bigFx(true); focus(true); await zenkai(ZENKAI, 720, s.digits); await yakuDrop('all', { col: '#fff', rb: 1, first: 1 }); await wait(600); return true;
  }
  const art = SP_ART[id] || {}, hot = hotMix(s), lampOff = () => $('cab').classList.remove('lampRed');
  if (!re.sp) {            // ロング・キャラ：誰のリーチかを絵で見せる
    const lc = $('lcd').classList;
    if (art.eye) { Fx.band(art.eye); gs('cutin'); await wait(900); Fx.clear(); }
    if (art.face) { hideReels(true); Fx.bg(art.face); Fx.flash('#fff', 220, .6); gs('cutin'); await wait(1100); hideReels(false); }
    Fx.bg(art.bg || 'bg_tunnel'); reachHit(); lc.add('panL');      // 絵が無いものは地下通路（RUSH の渦は RUSH だけで使う）。今のステージと同じ絵でも変わったと分かるように寄る
    { const T = art.eye || art.face ? 1500 : 2400; if (hot.lamp) $('cab').classList.add('lampRed'); await wait(T - 1000); if (hot.lb) leverOver(hot.lb); await wait(1000); lampOff(); } lc.remove('panL'); Fx.clear();
  } else {                 // SP：入りの演出 → 小さい図柄 → 決着
    setTone(hit); if (!art.band && !art.cut) await spIn(); bigFx(true); focus(true); if (s._inf === 'vs' && !FILM[id]) infraStart();
    if (art.band) await climaxIn(id === 'r_yamori' ? 'c_clx_mono' : 'c_tooru', id === 'r_yamori' ? 1300 : 1600);
    else if ((re.sp === 1 || art.glass) && !s.drop && !s._hand) { await yakuDrop('hand', { glass: 1 }); await wait(550); Fx.clear(); Yaku.rise(300); }   // 先に手が落ちた回転では、SP の入りでもう一度落とさない
    if (art.cut) { hideReels(true); Fx.bg(art.cut); Fx.flash('#fff', 220, .8); gs('cutin'); await wait(1400); hideReels(false); }      // 絵の顔や文字に図柄を重ねない
    if (id === 'r_yamori') { Fx.clear(); await climaxYamori(hit); smallReels(true); }   // クライマックスのカラーの絵のまま
    else if (id === 'r_amon') { hideReels(true); for (const [c, ms] of [['c_tooru', 1300], ['c_amon_dame', 1200]]) { Fx.clear(); Fx.bg(c); Fx.flash('#fff', 220, .7); gs('cutin'); await wait(ms); }   // 通ってもいいですか → ああ、駄目だ → 橋で対決
      Fx.clear(); Fx.bg('c_vs_amon'); Fx.flash('#ff1a3c', 260, .8); Fx.shake(2); gs('slam'); hideReels(false); smallReels(true); }
    else if (FILM[id]) { await FILM[id](); if (s._inf === 'vs') infraStart(); }      // 台詞の間を静かにしたいので、インフラは最後の絵が出てから
    else { Fx.bg(art.bg || 'c_kakugo'); smallReels(true); }
    if (hot.lamp) $('cab').classList.add('lampRed');
    reachHit(true); Fx.higan(2);        // SP：彼岸花が開いて脈打つ
    if (id !== 'r_yamori') S('judge');           // ヤモリ戦は衝撃音が続きすぎないように、ここは静かにして短く
    await wait(id === 'r_yamori' ? 900 : id === 'r_hankaku' ? 1500 : re.sp === 2 ? 2500 : 1500); Fx.clear();
    if (FILM[id]) { Fx.flash('#ff1a3c', 420, .9); Fx.shake(3); gs('don'); await wait(260); }
    await vsFinal(hit, { osu: !!FILM[id], lb: hot.lb, onShow: () => { if (s._inf === 'push') infraStart(); } });
    clearTone(); lampOff();
  }
  if (hit) {
    // 当たり：全部落下で告知（当たりでしか出ない）
    if (infraEnd) { await infraWait(); clean(true); }
    await yakuDrop('all', { col: '#fff', rb: 1, first: 1 });
    if (id === 'r_yamori') s._win = 'c_kaneki_win'; if (id === 'r_hankaku') s._win = 'c_hankaku';           // 全落ちのあと、手が戻ってから「勝った金木」の上で揃える
    smallReels(false); setReel(1, s.digits[1]); await wait(800);
    return true;
  }
  smallReels(false); setReel(1, s.digits[1], !!re.sp); if (re.sp) S('pushNg'); Fx.flash('#000', 500, .6); await wait(700); Fx.clear(); Fx.bg(null); bigFx(false); focus(false);
  return false;
}
// レバブル：白＝約75%、赤＝当たり濃厚（解析）。出る割合は推定
const LEVER_RB = 0.04;      // 虹レバブル＝RUSH確定（RUSH に入る当たりの4%。RUSH中と上乗せは leverCol で決める）
const leverCol = (rb, r) => { const u = rnd(); return u < rb ? 'rb' : u < rb + r ? 'r' : 'w'; };
function leverBlur(s) { if (s.k === 'zoro' && s.rush && rnd() < LEVER_RB) return 'rb'; const u = rnd(); if (s.k === 'zoro') return u < 0.10 ? 'r' : u < 0.40 ? 'w' : null; return u < 0.08 ? 'w' : null; }
// 短いリーチ（絵が1〜2枚）：出番を減らした代わりに、白レバブルと筐体の赤点滅を重ねやすくする（どちらも信頼度 約75%。もともと熱いリーチではそれ以上）
const SHORT = { r_katto: 1, r_ue: 1, r_tencho: 1, r_touka: 1, r_scrapper: 1, r_tsukiyama: 1, r_nishio: 1, r_family: 1, r_kyoteki: 1, rr_hoshoku: 1, rr_ookui: 1 };
const HOT = { red: 0.12, lb: 0.50, lamp: 0.40, T: 0.75 };
function hotMix(s) {
  if (!SHORT[s.reach]) return { lb: leverBlur(s), lamp: false };
  const hit = s.k === 'zoro', r = ALL[s.reach].r, p = (h) => (hit ? h : Math.min(h, h * r / (1 - r) * (1 - HOT.T) / HOT.T));
  return { lb: hit && s.rush && rnd() < LEVER_RB ? 'rb' : hit && rnd() < HOT.red ? 'r' : rnd() < p(HOT.lb) ? 'w' : null, lamp: rnd() < p(HOT.lamp) };
}
let leverWaiter = null;
const LEVER_HIT = 0.30, LEVER_MISS = 0.03;      // ボタンの場面がレバーになる割合（当たり／ハズレ。見せ方だけ）
const useLever = (hit) => rnd() < (hit ? LEVER_HIT : LEVER_MISS);
// レバブルは別枠：ほかの演出を止めずに、裏でレバーだけ震わせる
let leverT = null;
function leverOver(col) {
  const b = $('lever'); clearTimeout(leverT); b.classList.remove(...BLUR); b.classList.add(col === 'rb' ? 'blurRB' : col === 'r' ? 'blurR' : 'blurW'); gs('lever', col === 'rb' ? 'r' : col);
  if (col === 'r') Fx.flash('#ff0000', 500, .5);
  if (col === 'rb') { Fx.flash('#fff', 400, .7); gs('rainbow'); }
  leverT = setTimeout(() => b.classList.remove(...BLUR), (col === 'rb' ? 2200 : col === 'r' ? 1500 : 950) / speed());
  btnGlow(col);
}
// 赤・虹のレバブルの時は、右下のボタンも同じ色に光る。ボタンやレバーを待っている間は、押すまで光ったまま
const BLUR = ['blurR', 'blurW', 'blurRB'];
let glowT = null;
function btnGlow(col) {
  const b = $('btnWrap'); clearTimeout(glowT); b.classList.remove('glowR', 'glowRB'); if (col !== 'r' && col !== 'rb') return;
  b.classList.add(col === 'rb' ? 'glowRB' : 'glowR');
  const off = () => { if (pushWaiter || leverWaiter) glowT = setTimeout(off, 150); else b.classList.remove('glowR', 'glowRB'); };
  glowT = setTimeout(off, (col === 'rb' ? 3200 : 2400) / speed());
}
const LB_R = [0.10, 0.30], LB_U = [0.15, 0.40];      // RUSH中／上乗せのレバブルの色：[虹, 赤]（残りは白）
const LEVER_R = 0.20, LEVER_U = 0.15;      // RUSH中の当たり／上乗せ成功のうち、レバブルが重なる割合（どちらも当たりだけ＝濃厚。推定）
// VS の最後：「連打」と「一撃」が交互に光り、だんだん遅くなって止まる（実機の最終デバイス煽り）
//   一撃（レバー）＝激アツ（通常時は濃厚）、連打は赤ボタンならチャンス（解析）。出る割合は推定で、当たる確率は変わらない
const AORI_B = { hit: { ichi: 0.25, red: 0.35 }, miss: { ichi: 0, red: 0.15 }, missR: { ichi: 0.02, red: 0.15 } };
let testAori = null;
async function vsFinal(hit, o = {}) {       // o：{ rush, lb（レバブル）, onShow（ボタンが出た時） }
  const r = AORI_B[hit ? 'hit' : o.rush ? 'missR' : 'miss'], u = rnd(), kind = testAori || (u < r.ichi ? 'ichi' : u < r.ichi + r.red ? 'red' : 'renda'), end = kind === 'ichi' ? 1 : 0;
  if (o.osu) {            // 専用の流れがあるリーチ：「押せ」（一撃なら赫子レバーの「引け」）が画面いっぱいに出る。赤ボタンはチャンス
    const lv = kind === 'ichi'; if (o.lb) leverOver(o.lb);
    Fx.add(lv ? '<span>引</span><img class="lv" src="img/btn_lever_kagune.webp" alt=""><span>け</span>' : '<span>押</span><img src="img/btn_push.webp" alt=""><span>せ</span>', 'osu' + (kind === 'red' ? ' red' : ''));
    Fx.flash('#fff', 260, .9); Fx.shake(lv ? 3 : 1); gs(lv ? 'slam' : 'cutin'); if (o.onShow) o.onShow();
    await waitPush({ lever: lv, noImg: true }); Fx.clear(); return;
  }
  const d = Fx.add('<div><img src="img/btn_push.webp" alt=""><span>連打</span></div><div><img src="img/btn_lever_kagune.webp" alt=""><span>一撃</span></div>', 'bAori'), im = d.children;
  const ST = Fx.soft() ? [320, 400, 500] : [70, 70, 80, 90, 110, 140, 180, 240, 300];
  if (o.lb) leverOver(o.lb);
  for (let i = 0; i < ST.length; i++) { const on = (end + ST.length - 1 - i) % 2; im[on].classList.add('on'); im[1 - on].classList.remove('on'); gs('rTick'); await wait(ST[i]); }
  if (kind === 'ichi') { Fx.flash('#ff1a3c', 300, .8); Fx.shake(2); gs('slam'); await wait(450); }
  else if (kind === 'red') { im[0].classList.add('red'); Fx.flash('#ff1a3c', 200, .4); gs('cutin'); await wait(350); }
  d.remove(); if (o.onShow) o.onShow();
  if (kind === 'ichi') await waitPush({ lever: true, img: 'btn_lever_kagune' }); else await rendaGauge(kind === 'red', 1800);
  Fx.clear();
}
function firstHit(charge) { hitSpin = G.cur; G.hits++; if (!charge) G.zh = (G.zh || 0) + 1; R.add(charge ? 'charges' : 'hits', 1); if (!charge) { R.max('maxHama', G.cur); G.cur = 0; } if (typeof Hall !== 'undefined') Hall.hit(); }   // CHARGE では回転数を戻さない

// =========================================================================
// 図柄揃い：HYPER喰種BONUS（3000）→ 途中でジャッジメント → 勝てば 7500＋RUSH
// =========================================================================
async function bonusCounter(from, to, ms, skip) { await Fx.count($('bonusNow'), from, to, ms / speed(), skip); }
// 喰種CHARGE を飛ばす：液晶をタップ。昇格の時は 300 の払い出しだけ飛ばして、昇格は見せる
let chargeSkip = false;
// 図柄揃い：彼岸花の役物がせり上がって満開 → 白黒に反転 → 次の場面へ（実機の流れ）。left()＝終わりまでの残り（ms）
const ZOROME = 2300;
async function zorome(left, o = {}) {
  const l = $('lcd'); l.classList.add('bigReels', 'zoro'); Fx.flash('#fff', 260, .8); Fx.higan(3); Fx.petals(!o.noPetals); if (o.snd) gs('slam');
  await wait(Math.max(500, left() - 650));
  l.classList.add('inv'); Fx.flash('#fff', 160, 1); Fx.shake(2); if (o.snd) gs('cutin');
  await wait(Math.max(300, left()));
  l.classList.remove('bigReels', 'zoro', 'inv'); Fx.higan(0);
}
async function bonusZoro(s, dropped) {
  phase = 'BONUS'; firstHit(false); setBusy(); drawHolds();
  if (!dropped) await yakuDrop('all', { col: '#fff', rb: 1, first: 1 });
  // 初当たり：全部落ち（虹の背景）→ 僕は → 喰種 → 虹の背景 → 役物が戻る
  Fx.flash('#fff', 400, 1); await wait(Math.max(800, FIRST_RB - (performance.now() - firstAt) * speed()));   // プチュンプチュンキュインチャリリンが鳴り終わるまで虹
  await blink(2);
  cabRb(false); Fx.bg('c_bokuha'); yakuTone('dark'); S('puchun'); await wait(1100);               // 僕は：役物は暗いシルエット
  await blink(1, 90, 40);
  Fx.bg('c_kuishu'); yakuTone('bright'); Yaku.eye(1600); Fx.flash('#ff1a3c', 260, .7); Fx.shake(2); gs('kuishu'); await wait(1300);   // 喰種：役物が光って目が赤く
  yakuTone(null); Fx.clear();
  // 虹の背景：EDM が鳴り終わる所で「3000」を叩きつける（弱起＋3小節、テンポ160）
  const edm0 = performance.now(), edmLeft = (keep) => Math.max(0, EDM_MS - keep - (performance.now() - edm0) * speed()); gs('edm');
  cabRb(true); Fx.bg('bg_rainbow'); Fx.flash('#fff', 300, .8); const han = s._win === 'c_hankaku' ? 1300 : 0;      // 半赫者に勝った時は、揃う前に台詞を出す
  await wait(Math.max(han ? 560 : 700, edmLeft(520 * speed() + ZOROME + han)));
  await Yaku.rise(520);
  if (han) { Fx.bg('c_hankaku'); const a = filmLine('ははは', 'win'); await wait(450); a.remove(); filmLine('せんひく…ななは？', 'win'); await wait(850); Fx.clear(); }
  smallReels(false); hideReels(false); clean(false);
  if (s._win) Fx.bg(s._win);                 // ヤモリに勝った時は、勝った金木の上に揃った図柄
  [0, 1, 2].forEach(k => setReel(k, s.digits[k], false)); S('stop');
  { const z0 = performance.now(), end = edmLeft(0) || ZOROME; await zorome(() => end - (performance.now() - z0) * speed(), { noPetals: !!s._win }); }   // 揃った図柄を大きく＋彼岸花が満開
  cabRb(false); lcdMode('bonus'); bigFx(true); $('bonusMax').textContent = '3000'; $('bonusNow').textContent = '0';
  if (speed() > 1) gs('hush');                       // 早送りの時は、曲を途中で消す
  Fx.bg('bg_fire'); Fx.slam('n_3000', { w: 118, y: 46, power: 2 }); S('fanfare');
  pay(1500); await bonusCounter(0, 1500, 700); await wait(250); Fx.clear();   // 3000 を出したまま払い出し（炎だけの時間を作らない）
  // ---- ジャッジメント ----
  const j = s.judge, op = ALL[j.op];
  Fx.bg('c_judgement'); Fx.flash('#fff', 300, .8); Fx.shake(2); gs('judgeIn'); await wait(2000); Fx.clear(); gs('tension', true);
  Fx.bg('c_judge4'); Fx.flash('#fff', 200, .7); gs('cutin');
  const prem = j.prem;
  if (prem === 'jp_lamp') { $('cab').classList.add('lampRed'); S('alarm'); }
  await wait(800);
  await judgeRoulette(j.op, prem);
  const OPC = { j_shachi: 'c_shachi', j_yamori: 'c_yamori_cut', j_ayato: 'c_ayato_cut', j_kurona: 'c_kurona_cut' }[j.op];
  if (OPC) { await cut(1); Fx.clear(); Fx.bg(OPC); Fx.flash('#fff', 220, .9); Fx.shake(2); gs('slam'); if (j.op === 'j_kurona') { kira(); await wait(500); } await wait(1400); }
  else { await wait(500); }
  // 7500 を鎖で縛って PUSH
  await cut(1); Fx.clear(); Fx.bg('c_7500'); if (j.op === 'j_kurona' || prem === 'jp_vcon') kira(); const ch = Fx.add('', 'chain'); gs('don'); gs('chain', 1.2); await wait(700);
  if (prem === 'jp_vcon') gs('vcon');
  if (s._inf === 'judge') infraStart();
  const jl = prem !== 'jp_vcon' && useLever(s.rush);
  await waitPush({ vcon: prem === 'jp_vcon', lever: jl, img: prem === 'jp_vcon' ? null : jl ? 'btn_lever_kagune' : 'btn_push_chain' });
  ch.remove(); await infraWait();
  $('cab').classList.remove('lampRed'); Fx.clear(); gs('tension', false);
  R.stat('play', j.op, s.rush); if (prem) R.stat('play', prem, s.rush);
  if (s.rush && !s._inf && j.op !== 'j_kurona' && s.reach !== 'r_zenkai' && (testJRevive || rnd() < JUDGE_REVIVE)) {   // クロナ＆ナシロと全回転は RUSH確定なので、失敗に見せない          // ジャッジ失敗…と思いきや（見せ方だけ）
    testJRevive = false; await judgeLoseScreen();
    if (rnd() < 0.5) { Fx.clear(); await lizeFlash(); Fx.clear(); }                   // 凸リゼで復活
    else { await yakuDrop('all', { col: '#fff', rb: 1 }); Fx.add('', 'rbf'); gs('rainbow'); await wait(1700); }   // 全落ちで復活（虹のまま、しっかり見せる）
    if (Yaku.state !== 'up') await Yaku.rise(700); await wait(350);
    await rushGet(); clean(false);
  }
  if (s.rush) {
    // 勝ち：手落ち（ガラス）→ ガラスのリゼ → ＋1500 → 4500 → … → 7500
    gs('judgeWin'); $('bonusMax').textContent = '7500'; rbCycle(true);
    const STEP = [['n_4500', 4500], ['n_6000', 6000], ['logo_7500', 7500]];
    let cnt = 1500;
    for (let i = 0; i < STEP.length; i++) {
      const [num, to] = STEP[i], fin = i === STEP.length - 1;
      await yakuDrop('hand', { col: '#fff', glass: 1 }); await wait(250);
      Fx.clear(); Fx.bg('c_lize_hit'); await wait(700);                                    // 結晶を割るリゼ（リゼの音は凸リゼだけ。ここは手落ちの音の響き）
      await Yaku.rise(650); await wait(250);
      await cut(1, 50, 20); Fx.clear(); Fx.bg('c_plus1500'); Fx.flash('#fff', 220, .8); Fx.shake(2); S('plus'); await wait(750);   // ＋1500
      await cut(1, 50, 20); Fx.clear(); Fx.bg(fin ? 'bg_rainbow' : 'bg_fire');
      if (fin) { Fx.higan(2); Fx.petals(true); }
      Fx.slam(num, { w: fin ? 150 : 140, y: 54, power: 2 }); S(fin ? 'ud' : 'plus');   // 画面いっぱいに
      pay(to - cnt); await bonusCounter(cnt, to, fin ? 900 : 500); cnt = to; await wait(fin ? 1500 : 500);
      Fx.clear();
    }
    rbCycle(false);
    Fx.clear(); Fx.higan(false);
    G.rushes++; R.add('rushes', 1);
    await rush(SPEC.PAY.BONUS7500, 1);
  } else {
    await judgeLoseScreen(); pay(1500); $('bonusNow').textContent = '3000'; addHist('b3000', 3000, 0); if (typeof Hall !== 'undefined') Hall.single(); await wait(600);
    Fx.clear(); Fx.bg(null); lcdMode(null); bigFx(false); afterBonus();
  }
}
// 4人の帯（斜め）を順に光らせて、相手で止める。止まったら他の3人を暗くする
//   座標は絵（c_judge4）の中の光る区切り線を測ったもの。帯は絵と同じ大きさの箱（.j4box）に置くので、画面の縦横比が変わってもずれない
const J4 = { j_shachi: '0% 0%,17.2% 0%,31.4% 100%,0% 100%', j_yamori: '17.2% 0%,62.1% 0%,41.7% 100%,31.4% 100%', j_ayato: '62.1% 0%,99.4% 0%,60.8% 100%,41.7% 100%', j_kurona: '99.4% 0%,100% 0%,100% 100%,60.8% 100%' };
// 虹のふち：RUSH確定（RUSH中は当たり確定）の場面だけ。kira＝その場面だけ（Fx.clear で消える）／rim＝場面が切り替わっても出し続ける
const rim = (on) => $('rim').classList.toggle('on', !!on);
const kira = (clip) => { const d = Fx.add('', clip ? 'kira j4box' : 'kira'); if (clip) d.style.clipPath = `polygon(${clip})`; return d; };      // 虹の絵を重ねて光らせ続ける
let jrSkip = false, jrActive = false;
async function judgeRoulette(op, prem) {
  const ks = Object.keys(J4), lit = Fx.add('', 'j4lit j4box');
  const show = (k) => { lit.style.clipPath = `polygon(${J4[k]})`; S('tick'); };
  const order = prem === 'jp_rl' ? [...ks].reverse() : ks;
  let i = 0, steps = 10 + ks.length * 2 + ((order.indexOf(op) - (10 + ks.length * 2) % ks.length + ks.length * 4) % ks.length);
  jrSkip = false; jrActive = true; const hint = null;
  for (let n = 0; n < steps && !jrSkip; n++) { show(order[i % ks.length]); i++; await wait(60 + n * n * 1.4); }
  jrActive = false;
  show(op); Fx.flash('#fff', 160, .6);
  lit.remove();
  ks.filter(k => k !== op).forEach(k => { const d = Fx.add('', 'j4dark j4box'); d.style.clipPath = `polygon(${J4[k]})`; });
  if (op === 'j_kurona') {               // クロナ＆ナシロ＝RUSH確定：止まった瞬間から、絵の光と筐体の虹でずっと光らせる
    kira(J4[op]); rbCycle(true); Fx.shake(2); gs('rainbow'); await wait(1500); return;
  }
  gs('cutin'); await wait(1000);          // 相手が決まった音（勝ち負けはまだ）
}
// ---- 喰種CHARGE：2R 300個。0.5%で 7500＋RUSH に昇格 ----
async function bonusCharge(s) {
  phase = 'BONUS'; firstHit(true); setBusy(); drawHolds();
  lcdMode('bonus'); bigFx(true); $('bonusMax').textContent = '300'; $('bonusNow').textContent = '0';
  chargeSkip = false;
  const prev = skipNow; skipNow = () => { chargeSkip = true; };
  hideReels(true); Fx.bg('c_charge'); Fx.flash('#fff', 300, .8); gs('charin');
  Fx.add(`<span class="ni">${numHTML('+300')}</span>`, 'bnum pnum chg');
  const hint = null;
  pay(300); $('bonusNow').textContent = '300'; await wait(chargeSkip ? 200 : 900);
  skipNow = prev; hint && hint.remove && hint.remove();
  R.stat('play', 'c_up', s.up); if (s.up) HIST_UP = true; else addHist('charge', 300, 0);
  if (s.up) {
    Fx.clear(); await yakuDrop('all', { col: '#fff', rb: 1, glass: 1 }); gs('rainbow'); await wait(1500);
    if (Yaku.state !== 'up') await Yaku.rise(700); await wait(350); await rushGet();
    // 約11万回転に1回なので、取れたものをはっきり見せる：「7500」の絵を画面いっぱいに → 虹の背景で 300 から 7500 まで数える
    cabRb(true); Fx.bg('c_7500'); kira().classList.add('thin'); Fx.flash('#fff', 360, 1); Fx.shake(3); gs('slam'); S('fanfare'); await wait(2400); Fx.clear();
    clean(false); Fx.bg('bg_rainbow'); Fx.flash('#fff', 300, .8); Fx.higan(2); Fx.petals(true); Fx.slam('logo_7500', { w: 150, y: 54, power: 2 }); S('ud'); $('bonusMax').textContent = '7500';
    for (let i = 0; i < 5; i++) { pay(i < 4 ? 1500 : 1200); }
    await bonusCounter(300, 7500, 2400); await wait(1500); Fx.clear(); Fx.higan(false); Fx.petals(false); cabRb(false);
    G.rushes++; R.add('rushes', 1);
    await rush(SPEC.PAY.BONUS7500, 1);
  } else { if (!chargeSkip) await wait(600); Fx.clear(); Fx.bg(null); lcdMode(null); bigFx(false); afterBonus(); }
}
function afterBonus() {
  rim(false); infraEnd = 0; $('cab').classList.remove('infra'); rbCycle(false); cabRb(false); clean(false); focus(false); hideReels(false); smallReels(false); bigFx(false); Fx.clear(); randomMiss();          // 当たりのあと、揃った図柄を残さない
  const ST = ['bg_bar', 'bg_bar_touka', 'bg_kaigi', 'bg_cafe']; Fx.setNormal(ST[(ST.indexOf(Fx.normal) + 1) % ST.length]);   // ステージチェンジ（当たりのたびに順番に。信頼度には関係なし）
  phase = 'NORMAL';
  Yaku.tint(null); setBusy(); drawAll(); R.flush();
}

// =========================================================================
// HYPER喰種RUSH：5回転のST。当たりは 3000個＋喰MAXループ
// =========================================================================
const RS = { left: 0, chains: 0, total: 0, loops: 0, best: 0 };      // best：1回の当たりの最大（10万円勝負の一撃王の内訳）
// RUSH の途中で閉じても記録を残す：ここまでの獲得を控えておき（毎秒の保存に入る）、次に開いた時に履歴・ランキングへ入れる
//   閉じる瞬間の知らせが来ない端末でも残るように、閉じる時ではなく開いた時に入れる
function keepRush(disp, chains, loops) { if (!testMode && !SOLO) R.data.openRush = { total: disp, chains, loops, kind: HIST_UP ? 'up' : 'rush', spin: hitSpin, at: Date.now(), no: KA.unit }; }
function commitOpenRush() {
  const o = R.data.openRush; if (!o || SOLO) return; delete R.data.openRush;
  if (!(o.total > 0)) return;
  R.pushHist({ spin: o.spin, kind: o.kind, total: o.total, chains: o.chains, at: o.at, no: o.no });
  Hall.rushLate(o); R.flush(true);
  toast(`前回のRUSH（${o.chains}連・${fmt(o.total)}個）を記録しました`);
}
// =========================================================================
// RUSH のモード（実機どおり選択式）。見せ方だけで、当たる確率は変わらない
//   デフォルト：金木の赫眼がフラッシュすれば当たり
//   突激　　　：喰MAXハンド落下で一発告知（ハズレでは落ちない）。回転の頭だけでなく、バトルやリーチの途中でも突然落ちる
//   リゼ襲来　：保留が入った瞬間にリゼが出て一発告知することがある
//   月山絶叫　：絶叫のあとボタン。虹フラッシュなら当たり（絶叫の信頼度 約12%＝解析）
//   ※ 告知の出方（何%を回転の頭で告知するか）は推定
// =========================================================================
const MAMORU_G_HIT = 0.45, MAMORU_G_MISS = 0.05;   // 守りたい：当たりの45%・ハズレの5%で金（推定）
const RMODES = { def: 'デフォルト', totsu: '突激', lize: 'リゼ襲来' };
const rmode = () => (RMODES[R.data.set.rmode] ? R.data.set.rmode : 'def');       // 選んでいるモード（初めはデフォルト）
// デフォルトは「ミックス」の役：目が光る告知を中心に、ときどき手落ち・リゼ・月山絶叫も混ざる
const DEF_MIX = [['def', 0.60], ['totsu', 0.20], ['lize', 0.20]];
const spinMode = () => { const m = rmode(); if (m !== 'def') return m; let u = rnd(); for (const [k, w] of DEF_MIX) { if (u < w) return k; u -= w; } return 'def'; };   // この回転の告知の形
const EARLY = { def: 0.30, totsu: 0.60, lize: 0.45, tsuki: 0 };     // 当たりのうち回転の頭で告知する割合（推定）
const EARLY_SEL = { totsu: 0.35, lize: 0.60 };                      // 自分で選んだモードの時：そのモードらしい告知を多めに（当たりの約6割。8割はしつこかった）
const MID = 0.51;                                                    // 突激：頭で落ちなかった当たりのうち、バトルやリーチの途中で突然落ちる割合
const INFRA_M = { totsu: 0.25, lize: 0.25 };                         // 選んだモードの時のインフラ（頭で告知しなかった当たりのうち）
const TSUKI_HIT = 0.15, TSUKI_R = 0.12;                             // 月山絶叫：当たりのうち絶叫が出る割合（推定）／信頼度（解析）
const AORI_HIT = 0.35, AORI_R = 0.49, AORI_OK = 0.125;              // 赫眼あおり：当たりのうち出る割合（推定）／信頼度 約49%（解析）／成功の割合（成功70%・失敗46% から逆算）
function rushPlan(s, m) {
  const P = SPEC.RUSH, o = { m, early: false, mid: false, scream: false, aori: null }, sel = rmode() !== 'def' && rmode() === m;
  if (s.hit && s.reach !== 'rr_zenkai') { o.early = rnd() < (sel ? EARLY_SEL : EARLY)[m]; o.mid = !o.early && m === 'totsu' && rnd() < MID; }
  if (rmode() === 'def') o.scream = s.hit ? rnd() < TSUKI_HIT : rnd() < P * TSUKI_HIT * (1 - TSUKI_R) / TSUKI_R / (1 - P);
  const aori = s.hit ? rnd() < AORI_HIT : rnd() < P * AORI_HIT * (1 - AORI_R) / AORI_R / (1 - P);
  if (aori) o.aori = s.hit ? (rnd() < AORI_OK * 0.70 / AORI_R ? 'ok' : 'ng') : (rnd() < AORI_OK * 0.30 / (1 - AORI_R) ? 'ok' : 'ng');
  return o;
}
async function rushAnnounce(when, m) {       // when：'early'（入賞時）／'end'（テンパイのあと）　m：この回転の告知の形
  if (when === 'early' && m === 'lize') {          // リゼ襲来（凸当たり）：入賞の瞬間に
    hideReels(true);
    await lizeFlash();
    Fx.bg(rushBg); Fx.flash('#fff', 200, .6); hideReels(false);                                                  // リゼの顔の上に図柄を重ねない
    return;
  }
  await infraWait();
  if (m === 'def') { Yaku.eye(1600); gs('eye'); await wait(1500); }     // 違和感：役物の金木の目が赤く光る
  if (when === 'end') await wait(600);                                     // テンパイのあと、間を置いて
  await omedetoDrop();
}
// RUSH の当たり：手が落ちるのと同時に「おめでとう」。手が上がるまでそのまま
// RUSH の SP の入り（絵 → 戦う場面の背景）
const QUICK_CUT = { rr_shachi: 'c_shachi', rr_yamori: 'c_yamori_cut', rr_ayato: 'c_ayato_cut', rr_kurona: 'c_kurona_cut' };
const SP_INTRO = {
  rr_amon: [['c_tooru', 1300], ['c_amon_dame', 1200], 'c_vs_amon'],        // 通ってもいいですか → ああ、駄目だ → 橋の上で対決
  rr_byamori: [['c_yamori_cut', 1100], 'c_unknown_blond'], rr_bayato: [['c_ayato_cut', 1100], 'c_ayato'],
  rr_ookui: [['bg_blood', 600], 'c_lize_glass'], rr_hoshoku: [['bg_blood', 600], 'c_lize_hit'],
  rr_ranbu: ['c_ranbu'], rr_kyushutsu: [['bg_space2', 600], 'c_hinami']
};
// mid＝突激：途中のどこかで切り上げて true を返す（呼んだ側がそのまま手を落とす）
async function spIntro(id, mid) {
  const L = SP_INTRO[id] || ['c_kakugo'], at = mid ? Math.floor(rnd() * L.length) : -1;
  for (let i = 0; i < L.length; i++) {
    const st = L[i];
    if (i === at) { const a = Array.isArray(st); Fx.bg(a ? st[0] : st); Fx.flash(a ? '#fff' : '#ff1a3c', 260, .7); Fx.shake(1); gs(a ? 'cutin' : 'slam'); await wait(450 + rnd() * 650); return true; }
    if (Array.isArray(st)) { Fx.bg(st[0]); Fx.flash('#fff', 240, .7); Fx.shake(1); gs('cutin'); await wait(st[1]); }
    else { Fx.bg(st); Fx.flash('#ff1a3c', 300, .8); Fx.shake(2); gs('slam'); }
  }
}
const BOKU_RATE = 0.4;
const JUDGE_REVIVE = 0.15;   // ジャッジ勝ちのうち「失敗→復活」で見せる割合（見せ方だけ）
const RENDA_RATE = 0.3;      // RUSH の SP 決着のうち「連打」で見せる割合（見せ方だけ）
let testJRevive = false, testBoku = false, testRenda = null;   // RUSH の当たりのうち「僕は→喰種」で見せる割合（見せ方だけ）
let rushEdm = 0;      // RUSH 中の当たりの曲が始まった時刻（0＝流れていない）
async function omedetoDrop(sudden) {       // sudden＝突激：前ぶれなしで手が落ちて画面が割れる
  if (sudden) { testBoku = false; clearTone(); hideReels(true); await yakuDrop('hand', { col: '#fff', omedeto: true, glass: 1 }); gs('rainbow'); await wait(1300); await Yaku.rise(450); await wait(700); return; }
  await infraWait();
  const boku = testBoku; testBoku = false;
  if (boku || rnd() < BOKU_RATE) {      // 初当たりと同じ流れ：全落ち → 虹 → 僕は → 喰種だ → 虹（曲は「3000」まで続けて流し、図柄揃い・金木の目をその間に入れる → rushBonus）
    const g = typeof GS !== 'undefined' ? GS.RUSH_G : 1;
    await yakuDrop('all', { col: '#fff', rb: 1, first: 1, rush: 1 }); clean(true);
    await wait(Math.max(800, FIRST_RB - 400 - (performance.now() - firstAt) * speed()));
    await blink(2); cabRb(false); Fx.bg('c_bokuha'); yakuTone('dark'); S('puchun'); await wait(800);
    await blink(1, 90, 40); Fx.bg('c_kuishu'); yakuTone('bright'); Yaku.eye(1600); Fx.flash('#ff1a3c', 260, .7); Fx.shake(2); gs('kuishu', g); await wait(1300);
    yakuTone(null); Fx.bg('bg_rainbow'); Fx.flash('#fff', 300, .8); cabRb(true); gs('edm', g); rushEdm = performance.now(); await wait(900);
    await Yaku.rise(520); return;
  }
  await yakuDrop('hand', { col: '#fff', omedeto: true }); gs('rainbow');
  await wait(1100); await Yaku.rise(450); await wait(800);         // 手が上がってから、おめでとうを少し見せる（このあと元の画面に戻さず当たりへ）
}
let rushBg = 'bg_road';
// 「HYPER喰種RUSH」に入る流れ：突入の時と、当たり・上乗せが終わるたびに。fake＝ロゴが出たところで手が落ちて復活（上乗せ成功の時だけ）
async function rushIntro(bg, fake) {
  clean(true); hideReels(true); Fx.bg('c_migiuchi'); Fx.flash('#ff1a3c', 420, .9); Fx.shake(2); gs('judgeIn'); await wait(1100);
  await cut(1, 60, 30); Fx.bg(bg); Fx.higan(2); Fx.petals(true); Fx.slam('logo_rush5', { w: 70, y: 58, power: 2 });
  if (fake) { await wait(1000); await yakuDrop('hand', { col: '#fff', low: 1, omedeto: true }); Fx.higan(false); Fx.petals(false); Fx.add('', 'rbf'); gs('rainbow'); await wait(700); await holdRise(); return; }
  await wait(1500); Fx.clear(); Fx.higan(false);
}
async function rush(startDisp, chains) {
  rushBg = 'bg_road';
  phase = 'RUSH'; rushAuto = false; holds = []; Object.assign(RS, { left: SPEC.ST, chains, total: startDisp, loops: 0, best: 0 }); keepRush(startDisp, chains, 0); Fx.boost();
  setBusy(); drawHolds(); lcdMode('rush'); bigFx(true); hideReels(true); Yaku.tint('red');
  lcdStatus(''); await rushIntro(rushBg); bigFx(false); hideReels(false);
  clean(false);
  while (RS.left > 0 && phase === 'RUSH') {
    drawRushBox();
    let s = null; if (forceNext && forceNext.rush) { s = forceNext.rush(); forceNext = null; }
    if (!s && testRush) { const T = testRush; let x; do { x = GSpec.drawRush(rnd); } while (x.hit !== !!T.hit || (T.reach && !x.reach) || (T.rid && x.reach !== T.rid) || (T.sp && !(x.reach && ALL[x.reach].sp))); s = x; if (T.last) RS.left = 1; }
    s = s || GSpec.drawRush(rnd);
    if (!rushAuto) await waitRushSpin(); else await wait(500);          // ST 1回転を押すまで待つ
    RS.left--; drawRushBox();                     // 実機どおり、回り始めで残りが減る（最後の回転は「残り0」で LAST）
    await spinRush(s);
    if (s.hit) {
      const p = GSpec.drawRushPay(rnd);
      if (testLoops != null) { p.loops = testLoops; p.shuku = false; p.disp = SPEC.PAY.RUSH3000 + p.loops * SPEC.PAY.UP3000; testLoops = null; }
      await rushBonus(p);
      RS.chains++; RS.total += p.disp; RS.loops += p.loops; RS.best = Math.max(RS.best, p.disp); keepRush(RS.total, RS.chains, RS.loops); RS.left = SPEC.ST; randomMiss();   // 揃った図柄を残さない
    }
  }
  await rushEnd();
}
// =========================================================================
// RUSH の操作：ST 1回転／RUSHオート（5回転のショートなのでスキップは無し）
//   RUSHオートは自分で止めるまで続く（演出のボタンも自動で押す）。操作のボタンは演出中も出したまま
// =========================================================================
let rushAuto = false, rushGo = null;
let testRush = null, testUp = null, testLoops = null;     // テスト用：{ hit, m（告知の形）, o（rushPlan の上書き）, revive, up（上乗せの見せ方）, loops }
// オートの間は画面を消さない（使えない端末では何もしない）
let wakeL = null, wakeBusy = false;
function keepAwake() {
  const on = !document.hidden && (phase === 'RUSH' ? rushAuto : !!autoMode || (rushAuto && phase === 'RESULT'));
  if (!on) { if (wakeL) { const w = wakeL; wakeL = null; w.release().catch(() => {}); } return; }
  if (wakeL || wakeBusy || !navigator.wakeLock) return;
  wakeBusy = true;
  navigator.wakeLock.request('screen').then(w => { wakeL = w; w.addEventListener('release', () => { if (wakeL === w) wakeL = null; }); }).catch(() => {}).then(() => { wakeBusy = false; });
}
function drawCtrl() {
  keepAwake();
  const R2 = phase === 'RUSH';
  document.body.classList.toggle('rushCtl', R2);
  $('bOne').textContent = R2 ? `ST 1回転（残り ${RS.left}）` : '1回転';
  $('bOne').classList.toggle('go', R2 && !!rushGo);                  // 押して回す回転を待っている時は光る
  $('bSb').classList.toggle('on', !R2 && autoMode === 'SB'); $('bSb').textContent = autoMode === 'SB' ? '⏹ 停止' : '🔥 先バレオート';
  if (R2) { $('bHit').classList.toggle('on', rushAuto); $('bHit').textContent = rushAuto ? '⏹ オート停止' : '⚡ RUSHオート'; }
  else { $('bHit').classList.toggle('on', autoMode === 'HIT'); $('bHit').textContent = autoMode === 'HIT' ? '⏹ 停止' : '⚡ 当りオート'; }
  $('bHandle').classList.toggle('active', autoMode === 'HOLD');
}
function waitRushSpin() {          // 大きな「ST 1回転」を押すまで待つ（液晶タップや PUSH では回らない）
  return new Promise(r => {
    const lastSpin = RS.left === 1;
    const lst = lastSpin ? Fx.slam('t_last', { w: 92, y: 50, power: 1, snd: false, flash: false, shake: false }) : null;
    if (lastSpin) { gs('don'); gs('last'); }
    document.body.classList.add('rushWait');
    const go = () => { if (lst) lst.remove(); rushGo = null; document.body.classList.remove('rushWait'); drawCtrl(); r(); };
    rushGo = go;
    drawCtrl();
  });
}
// 終わりかと思いきや手が落ちる（最後の1回転の当たりだけ。出方は推定）
const LAST_REVIVE = 0.08;
async function fakeEnd() {
  Fx.clear(); smallReels(false); bigFx(true); hideReels(true); clean(true);
  await cut(1); Fx.bg('c_result'); S('result');                       // 本物のリザルトと同じ絵を見せてから、手が落ちる
  const d = Fx.add(`<div class="rb1">× ${RS.chains}</div><div class="rb2">${RS.total}</div>`, 'res2');
  await wait(1700);
  await yakuDrop('all', { col: '#fff', rb: 1, omedeto: true }); d.remove(); Fx.add('', 'rbf'); gs('rainbow'); await wait(1500);
  hideReels(false); bigFx(false); R.stat('play', 'r_revive', true);
}
function drawRushBox() {
  setNum($('rushLeft'), RS.left); $('rushChain').textContent = RS.chains; setNum($('rushTotal'), RS.total);
  const md = rmode(), card = { totsu: 'totsu', lize: 'lize' }[md] || 'def';
  $('rushModeImg').src = 'img/hud_card_' + card + '.webp';
  $('rushLeft').parentNode.classList.toggle('last', RS.left === 0);
}
// 真ん中の止まる場所：テンパイの図柄のとなりは使わない（1つ通り過ぎたように見えるため）
const farDigit = (d) => (d - 1 + 2 + Math.floor(rnd() * 5)) % 8 + 1;
// テンパイ：暗がりの金木に光が絞られていく。赫眼が開けば当たり、開かなければ暗くなってハズレ。図柄は1コマずつ送らない
//   突激の時は、開く前にいきなり手が落ちる。告知まで見せたら true
async function tenpaiAori(s, plan) {
  Fx.higan(1); hideReels(true); Fx.clear();
  const e = Fx.add('<img src="img/c_kaneki_mono.webp" alt=""><img class="slit" src="img/c_kaneki_mono.webp" alt="">' + ['l', 'r'].map(c => `<img class="tpd ${c}" src="img/d${s.digits[0]}.webp" alt="">`).join(''), 'eyeW'); Fx.flash('#fff', 220, .7); gs('beat');
  if (s.hit && plan.mid) { await wait(500 + rnd() * 900); await omedetoDrop(true); return true; }
  await wait(1500);
  if (s.hit && !plan.rev) {
    e.classList.add('open'); Yaku.eye(1500); gs('eye'); Fx.higan(2); Fx.flash('#ff1a3c', 360, .9); Fx.shake(2); await wait(1300);
    await omedetoDrop(); return true;
  }
  e.classList.add('off'); await wait(420); Fx.clear(); if (s.hit) return false; hideReels(false); Fx.higan(0); Fx.bg(rushBg);
  [0, 2].forEach(i => reelEl(i).classList.remove('tenpai')); setReel(1, s.digits[1]); await wait(500);
  return false;
}
const RUSH_VS = { rr_byamori: 1, rr_amon: 1, rr_bayato: 1 };          // RUSH の VS：通常時の演出 → ボタン → 初当たりと同じ流れ
async function rushVs(s, inf, lb, mid) {
  const id = s.reach; if (inf === 'vs') infraStart();
  if (id === 'rr_byamori') { await climaxIn('c_clx_mono', 1300); if (await climaxYamori(s.hit, mid)) { await omedetoDrop(true); return true; } }
  else {
    await climaxIn(SP_INTRO[id][0][0], 1300); if (await spIntro(id, mid)) { await omedetoDrop(true); return true; }
  }
  hideReels(false); smallReels(true); reachHit(true); Fx.higan(2);
  await wait(900); Fx.clear();
  await vsFinal(s.hit, { rush: 1, lb, onShow: () => { if (inf === 'push') infraStart(); } }); clearTone(); hideReels(true);
  if (s.hit) { testBoku = true; await omedetoDrop(); return true; }
  await breakMiss(); return false;
}
async function spinRush(s) {
  spinning = true; R.add('rushSpins', 1);   // RUSH の回転は総回転・回転率に入れない（リゼロ・リコリコと同じ）
 
  if (s.reach) { const d = s.reach === 'rr_zenkai' ? 7 : rushDigit(s.hit, s.reach); s.digits = [d, s.hit ? d : farDigit(d), d]; }   // テンパイの図柄（3・7 は濃厚）
  if (!s.hit && !s.reach && s.digits[2] === s.digits[0]) s.digits = [s.digits[0], s.digits[1], s.digits[0] % 8 + 1 === s.digits[1] ? (s.digits[0] + 1) % 8 + 1 : s.digits[0] % 8 + 1];   // リーチでないのに左右がそろって見えないように
  let plan = rushPlan(s, spinMode()); const last = RS.left === 0;
  const T = testRush; testRush = null;
  if (T) { if (T.m) plan = rushPlan(s, T.m); Object.assign(plan, T.o || {}); if (T.up) testUp = T.up; if (T.loops != null) testLoops = T.loops; if (T.sp) testRenda = !!T.renda; if (T.boku) testBoku = true; }
  const forceRevive = !!(T && T.revive), reSp = s.reach && ALL[s.reach].sp && s.reach !== 'rr_zenkai';
  const inf = !s.hit || forceRevive ? null : T ? (T.inf || null) : rnd() < (rmode() === plan.m && INFRA_M[plan.m] ? (plan.early ? 0 : INFRA_M[plan.m]) : INFRA_R) ? pickOne(reSp ? ['in', 'vs', 'push'] : ['in']) : null;      // インフラ
  if (inf) { plan.early = false; plan.mid = false; plan.scream = false; }
  plan.rev = s.hit && last && !inf && !plan.early && (forceRevive || rnd() < LAST_REVIVE);      // 最後の1回転：終わりかと思いきや手が落ちる
  if (plan.rev) plan.mid = false;
  const lb = T && T.lb ? T.lb : s.hit && !plan.early && !plan.scream && !forceRevive && rnd() < (SHORT[s.reach] ? 0.45 : LEVER_R) ? leverCol(...LB_R) : null;      // レバブル（別枠）
  let told = false;
  Fx.clear(); Fx.bg(rushBg); smallReels(false);
  if (plan.early) { if (plan.m !== 'lize') await puchun(260); await rushAnnounce('early', plan.m); told = true; }   // 凸リゼは押した瞬間にいきなり     // 押した瞬間にプチュン → 告知
  else if (!last) { const rn = bigNum(RS.left, 'rnum'); setTimeout(() => rn.remove(), 700); }
  gs('rTick'); roll([0, 1, 2]); if (inf === 'in') infraStart();
  // 回転の頭：保留・一発告知
  if (s.hold) { Fx.add(`<img src="img/hold_${HOLD_IMG[s.hold]}.webp" alt="">`, 'orb'); S('holdUp', s.hold === 'rh_rb' ? 'sp' : 'red'); rim(s.hold === 'rh_rb'); }
  // 月山絶叫：叫んでボタン。虹なら当たり
  if (plan.scream && !told) {
    hideReels(true); focus(true); Fx.bg('c_tsuki_mono'); Fx.flash('#a855f7', 500, .9); Fx.shake(3); gs('slam'); gs('scream'); await wait(800);
    await waitPush({ lever: useLever(s.hit) }); Fx.clear(); if (!s.hit) hideReels(false);
    if (s.hit) { Fx.clear(); Fx.bg('c_tsuki_rb'); kira(); Fx.add('', 'rbf'); Fx.flash('#fff', 260, .9); Fx.shake(3); gs('rainbow'); await wait(1100); await omedetoDrop(); told = true; } else { await breakMiss(); Fx.bg(rushBg); }   // 虹の月山＝当たり
    R.stat('play', 'r_scream', s.hit);
  }
  // 赫眼あおり：目が光りかけて、成功ならテンパイへ
  if (plan.aori && !told) {
    gs('tension', true); $('cab').classList.add('lampRed'); Fx.add('', 'aoriV'); Fx.flash('#ff0000', 200, .4); focus(true); await wait(900);
    gs('tension', false); $('cab').classList.remove('lampRed');
    if (plan.aori === 'ok') { if (s.hit) Yaku.eye(800); gs(s.hit ? 'eye' : 'cutin'); Fx.flash('#ff0000', 400, .8); Fx.shake(2); await wait(900); }      // RUSH で役物の目が光るのは当たりだけ
    else { Fx.flash('#000', 300, .6); Fx.bg(rushBg); await wait(250); }
    Fx.clear(); R.stat('play', 'r_aori', s.hit); R.stat('play', 'r_aori_' + plan.aori, s.hit);
  }
  if (told) {                                      // 先に告知した当たり（凸当たり・突激・目・月山）：テンパイの煽りはせず、そのまま揃える
    [0, 1, 2].forEach(k => setReel(k, s.digits[k], false)); S('stop'); stopRoll(); if (!rushEdm) await wait(500);
  } else if (!s.hit && !s.reach && plan.aori === 'ok') {      // 赫眼あおり成功：テンパイまで行って、惜しくも外れる
    const d = rushDigit(false); s.digits = [d, farDigit(d), d];
    await wait(300); setReel(0, d); await wait(250); setReel(2, d); S('reach'); await wait(500); await tenpaiAori(s, plan);
  } else if (s.reach) {
    const re = ALL[s.reach];
    await wait(500); setReel(0, s.digits[0]); setReel(2, s.digits[2]); S('reach');
    await wait(500);
    focus(true);
    if (s.reach === 'rr_zenkai') await zenkai(ZENKAI_R, 560, s.digits);
    else {
      if (RUSH_VS[s.reach]) {
        setTone(s.hit); if (plan.mid && lb) leverOver(lb); told = await rushVs(s, inf, lb, plan.mid); clearTone();
        if (!told) { hideReels(false); smallReels(false); Fx.bg(rushBg); }
      } else {
      if (re.sp) { setTone(s.hit); if (inf === 'vs') infraStart(); hideReels(true); if (plan.mid && lb) leverOver(lb); if (await spIntro(s.reach, plan.mid)) { await omedetoDrop(true); told = true; } else { hideReels(s.reach === 'rr_ranbu'); smallReels(true); } }      // 乱舞は絵の台詞に重なるので、図柄は消したまま
      else if (QUICK_CUT[s.reach]) { Fx.bg(QUICK_CUT[s.reach]); Fx.flash('#fff', 200, .6); gs('cutin'); hideReels(true); }   // 瞬間決着：図柄は消して相手の絵を見せる   // 瞬間決着：相手が出る   // RUSH 中は手が落ちたら当たり。SP の入りで手は落とさない
      if (!told) {
      if (!re.sp && lb) leverOver(lb);
      if (s.reach === 'rr_direct') told = await tenpaiAori(s, plan);                  // 直撃：赫眼が開けば当たり
      else {
        reachHit(!!re.sp);
        if (plan.mid && !re.sp) { await wait(400 + rnd() * 900); await omedetoDrop(true); told = true; }      // 突激：相手が出ている途中で落ちる
        else await wait(re.sp ? 3000 : 1300);
      }
      if (!re.sp && s.reach !== 'rr_direct') { Fx.clear(); if (!s.hit) { await breakMiss(); hideReels(false); Fx.bg(rushBg); } }        // 瞬間決着：そのまま告知か、割れてハズレ
      if (re.sp) {
        Fx.clear(); if (lb) leverOver(lb);
        const gold = s.hit ? rnd() < MAMORU_G_HIT : rnd() < MAMORU_G_MISS;
        const renda = testRenda != null ? testRenda : rnd() < RENDA_RATE; testRenda = null;
        hideReels(true);
        if (renda) {           // 連打：赤く点滅しながら震える。1回押せば決まる
          await cut(1); Fx.bg('bg_blood'); const rw = Fx.add('<span>連打</span>', 'renda'); $('cab').classList.add('lampRed'); gs('tension', true); if (inf === 'push') infraStart();
          await rendaGauge(); rw.remove(); $('cab').classList.remove('lampRed'); gs('tension', false);
          R.stat('play', 'r_renda', s.hit);
        } else {
          await cut(1); Fx.bg('c_minna'); Fx.flash('#b46bff', 220, .6); gs('don'); await wait(1000);
          await cut(1, 50, 30); Fx.bg(gold ? 'c_mamoru_g' : 'c_mamoru_p'); Fx.flash(gold ? '#ffd54a' : '#b46bff', 260, .8); Fx.shake(gold ? 2 : 1); gs(gold ? 'slam' : 'cutin');
          if (inf === 'push') infraStart();
          await waitPush({ img: gold ? 'btn_lever_kagune' : 'btn_push', lever: gold });
          R.stat('play', gold ? 'r_mamoru_g' : 'r_mamoru_p', s.hit);
        }
        Fx.clear(); clearTone();
        if (s.hit) { await omedetoDrop(); told = true; }              // 押した瞬間に手が落ちる
        else await breakMiss();
        hideReels(false); smallReels(false);
        setReel(0, s.digits[0], false); setReel(2, s.digits[2], false); setReel(1, s.digits[1]); stopRoll();
      }
      }
      }
    }
  } else {                                         // ふつうの回転：左・右・中の順に止めて、出目を見せる
    await wait(450); setReel(0, s.digits[0]); await wait(260); setReel(2, s.digits[2]); await wait(300);
    if (last || s.hit) await wait(450);
  }
  Fx.clear(); rim(false);
  if (!told && plan.rev) { await fakeEnd(); told = true; }   // 終わりかと思いきや手が落ちる
  if (s.hit && !told) await rushAnnounce('end', plan.m);
  if (s.hit && !rushEdm) gs('rHit');
  smallReels(false); focus(false);
  [0, 2, 1].forEach(i => { const el = reelEl(i); if (el.classList.contains('roll') || +el.dataset.d !== s.digits[i]) setReel(i, s.digits[i], i === 1 && !s.hit); el.classList.remove('tenpai'); }); stopRoll();   // もう止まっている図柄は動かさない
  if (s.hit) { hideReels(true); clean(true); } else { Fx.higan(0); hideReels(false); Fx.bg(rushBg); await wait(rushAuto ? 1100 : 700); }   // 当たりは元の画面に戻さない
  if (s.hold) R.stat('play', s.hold, s.hit); if (s.reach) R.stat('play', s.reach, s.hit);
  spinning = false;
}
// =========================================================================
// RUSH の当たり：3000 → 上乗せ3000ジャッジ（喰MAXループ。上乗せの回数は spec で先に決まっている）
//   カウント 3・2・1 の間に手が落ちれば +3000。濃厚パターン：無音・赫眼（解析）。インパクトフラッシュとレバブルは別枠で重ねる
//   失敗に見せて急に手が落ちる「復活」もある。見せ方の割合は推定
// =========================================================================
// 上乗せのカウントで手が落ちるタイミング（3・2・1・LAST の重み。どのモードも LAST が一番多い。推定）
const DROP_W = { def: [0.18, 0.18, 0.18, 0.46], totsu: [0.30, 0.20, 0.12, 0.38], lize: [0.15, 0.20, 0.25, 0.40] };
function pickDrop() { const w = DROP_W[rmode()] || DROP_W.def; let u = rnd(); for (let i = 0; i < 4; i++) { if (u < w[i]) return i; u -= w[i]; } return 3; }
const UP_SHOW = [['count', 0.64], ['silent', 0.06], ['eye', 0.06], ['revive', 0.12], ['rushin', 0.12]];     // revive＝失敗の直後に復活／rushin＝失敗して「HYPER喰種RUSH」に戻ったと見せて復活
let testSore = false;
const INFRA_U = 0.12;     // 上乗せ成功のうちインフラが鳴る割合。上の見せ方とは別枠で、重ねて鳴らす
function upShow() { let u = rnd(); for (const [k, w] of UP_SHOW) { if (u < w) return k; u -= w; } return 'count'; }
const SOREDE = 0.2;       // 「それでいいのよカネキくん」のリゼを見せる割合（毎回は多いので、たまに）
async function upNumber(now, plain) {      // plain＝復活のあと：「おめでとう」を見せたばかりなので、すぐ +3000 へ
  Fx.clear(); gs('rainbow');
  if (testSore || (!plain && rnd() < SOREDE)) { testSore = false; Fx.bg('c_soredeii'); Fx.flash('#fff', 260, .8); await wait(1100); }
  await cut(1, 50, 20); Fx.bg('bg_fire'); gs('uwanose');
  Fx.slam('n_3000', { w: 116, y: 50, power: 2 });
  await wait(900); Fx.clear();
  if (now >= 6000) { await cut(1, 50, 20); Fx.bg('bg_space1'); premium(now); Fx.flash('#fff', 300, .8); gs('slam'); S('ud'); await wait(1500); Fx.clear(); }
}
async function holdRise() { await wait(900); await Yaku.rise(650); await wait(200); }   // 下でしっかり止まる → ゆっくり上まで戻る
async function upJudge(ok) {
  const tu = testUp, inf = ok && (tu === 'infra' || (!tu && rnd() < INFRA_U)); testUp = null;
  let how = ok ? (tu === 'lever' ? 'count' : tu && tu !== 'infra' ? tu : upShow()) : 'count';
  if (inf && how !== 'eye') how = 'count';      // 「無音」「失敗からの復活」は、鳴っている音と合わないので出さない
  const lev = ok && (how === 'count' || how === 'eye') && (tu === 'lever' || (!tu && rnd() < LEVER_U)) ? leverCol(...LB_U) : null;     // レバブル（別枠）
  { const v = Fx.add('', 'veil'); Fx.bg('c_uwa_title'); gs('softIn'); await wait(1800); v.remove(); } Fx.bg('c_uwa_bg'); await wait(350);    // 上乗せ3000ジャッジ → リゼの背景でカウント
  if (inf) infraStart();             // 裏で鳴らし、鳴り終わったら手が落ちる
  if (how === 'eye') { if (lev) leverOver(lev); Yaku.eye(1200); gs('eye'); $('cab').classList.add('lampRed'); await wait(1100); $('cab').classList.remove('lampRed'); await infraWait(); await yakuDrop('hand', { col: '#fff' }); await holdRise(); return true; }
  const silent = how === 'silent';
  const dropAt = how === 'count' && ok && !inf ? pickDrop() : -1;            // 0=3, 1=2, 2=1, 3=LAST
  const levAt = lev ? Math.floor(rnd() * (dropAt < 0 ? 4 : dropAt + 1)) : -1;     // 手が落ちるまでのどこかで震える
  const IMG = ['cnt3', 'cnt2', 'cnt1', 't_last_neon'];
  for (let i = 0; i < 4; i++) {
    const c = Fx.add(`<img src="img/${IMG[i]}.webp" alt="">`, 'cnt' + (i === 3 ? ' last' : '')); if (!silent) { gs('don'); gs('count', 4 - i); }
    Yaku.jolt(); if (i === levAt) leverOver(lev);
    const dur = i === 3 ? 1900 : 1500;
    if (i === dropAt) { await wait(dur * (0.1 + rnd() * 0.8)); c.remove(); await yakuDrop('hand', { col: '#fff' }); await holdRise(); return true; }   // 1つのカウントの前・中・後半どこでも
    await wait(dur); c.remove();
  }
  if (inf) { await infraWait(); await yakuDrop('hand', { col: '#fff' }); await holdRise(); return true; }
  if (silent) { await yakuDrop('hand', { col: '#fff' }); await holdRise(); return true; }
  if (how === 'revive') { Fx.clear(); Fx.bg('c_uwa_bg'); await wait(500); Fx.clear(); await starRevive(); await holdRise(); await wait(500); return 'revive'; }
  return how === 'rushin' ? 'rushin' : false;
}
async function upFail() { const d = Fx.add('', 'blk'); d.style.opacity = '.8'; await wait(700); Fx.clear(); }
async function rushBonus(p) {
  R.add('rushHits', 1); bigFx(true);
  if (Yaku.state !== 'up') await Yaku.rise(300);
  Fx.clear(); Fx.bg(rushBg); smallReels(false); hideReels(false); clean(false);
  // 揃った図柄＋彼岸花が満開 → 白黒 → 金木の目 → 3000。曲が流れている時は、曲の終わりに「3000」が来るように詰める
  const EYE = 1710, e0 = rushEdm, z0 = performance.now(), edmLeft = () => EDM_MS - (performance.now() - e0) * speed(); rushEdm = 0; cabRb(true);
  await zorome(e0 ? () => edmLeft() - EYE : () => 1900 - (performance.now() - z0) * speed(), { snd: !e0 });
  hideReels(true);
  await cut(1, 60, 20); Fx.clear(); Fx.bg('c_kaneki_mono'); clean(false); hideReels(true); Yaku.eye(500); gs('eye'); await wait(450);           // 目だけ赤い金木
  Fx.flash('#fff', 200, .7); Fx.shake(2);
  for (let i = 0; i < 10; i++) { Fx.bg((Fx.soft() ? i > 4 : i % 2) ? 'c_kaneki_neon' : 'c_kaneki_line'); await wait(80); }              // 赤い線 ⇄ 虹の線（速く）
  Fx.bg('c_kaneki_neon'); await wait(e0 ? Math.max(60, edmLeft()) : 380); cabRb(false); if (e0 && speed() > 1) gs('edmEnd');
  Fx.bg('bg_fire'); Fx.slam('n_3000', { w: 118, y: 48, power: 2 });
  await wait(1300); Fx.clear(); Fx.higan(false);
  if (Yaku.state !== 'up') await Yaku.rise();
  let now = 3000, left = p.loops, nth = 0; const nextBg = rushBg === 'bg_road' ? 'c_rush_hall' : 'bg_road';
  pay(SPEC.PAY.RUSH3000); keepRush(RS.total + now, RS.chains + 1, RS.loops);
  { const b = bigNum(RS.total, 'pay'); const sp = b.querySelector('span'); const t0 = performance.now(), from = RS.total, to = RS.total + now;
    await new Promise(r => { const f = () => { const k = Math.min(1, (performance.now() - t0) / 900); const v = Math.round(from + (to - from) * k); sp.innerHTML = numHTML(v); setNum($('rushTotal'), v); k < 1 ? requestAnimationFrame(f) : r(); }; f(); });
    await wait(350); b.remove(); }
  if (p.shuku) {         // 開始時の「6000祝福」（上乗せの1回目をここで見せる）
    kira(); Fx.add('', 'rbf'); gs('rainbow'); Fx.slam('n_6000', { w: 116, y: 50, power: 2 }); await wait(1100); Fx.clear();
    left--; now += 3000; pay(SPEC.PAY.UP3000); keepRush(RS.total + now, RS.chains + 1, RS.loops + now / 3000 - 1); await upNumber(now); setNum($('rushTotal'), RS.total + now);
  }
  for (;;) {
    const ok = left > 0;
    nth++; await cut(1); Fx.clear(); const nc = nthCard(nth); gs('beat'); await wait(800); nc.remove(); Fx.clear();
    const shown = await upJudge(ok); Fx.clear();
    if (shown === 'rushin') { await upFail(); await rushIntro(nextBg, true); clean(false); }     // RUSH に戻ったと思いきや手が落ちる
    if (shown) { left--; now += 3000; pay(SPEC.PAY.UP3000); keepRush(RS.total + now, RS.chains + 1, RS.loops + now / 3000 - 1); await upNumber(now, shown !== true); setNum($('rushTotal'), RS.total + now); }
    else { await upFail(); break; }
  }
  R.stat('play', 'loop', p.loops > 0);
  await rushIntro(nextBg); rushBg = nextBg; clean(false); bigFx(false); hideReels(false);      // 当たるたびに「HYPER喰種RUSH」に入り直す。背景も入れ替わる
}
async function rushEnd() {
  resultClose = true; phase = 'RESULT'; setBusy(); drawCtrl();
  const total = RS.total, chains = RS.chains;
  G.maxChain = Math.max(G.maxChain || 0, chains); addHist(HIST_UP ? 'up' : 'rush', total, chains); HIST_UP = false;
  G.maxOne = Math.max(G.maxOne, total); R.max('maxTotal', total);
  if (!testMode) delete R.data.openRush;             // ふつうに終わったので、途中の控えは消す
  if (typeof Hall !== 'undefined') Hall.rushDone(total, chains, RS.loops, RS.best);
  bigFx(true); hideReels(true); clean(true);
  await cut(1); Fx.bg('c_result'); S('result');                                                  // リザルト（白い絵に回数と獲得を重ねる）
  Fx.add(`<div class="rb1">× ${chains}</div><div class="rb2">${total}</div>`, 'res2');
  await waitPush({ manual: true, noImg: true });          // リザルトは押すまで閉じない（液晶にボタンの絵は出さない）
  resultClose = false; Fx.clear(); Fx.bg(null); clean(false); lcdMode(null); bigFx(false); hideReels(false); afterBonus();
}


// =========================================================================
// データのタブ
// =========================================================================
let curTab = 'data', simBucket = 'play';
function renderTab() {
  const p = $('pane');
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === curTab));
  if (curTab === 'data') { const o = p.querySelector('details.dlog'), was = !!(o && o.open), y = was ? o.querySelector('.dlogB').scrollTop : 0; p.innerHTML = paneData(); if (was) { const n = p.querySelector('details.dlog'); n.open = true; n.querySelector('.dlogB').scrollTop = y; } }   // 回している間に描き直しても、開いた履歴は閉じない
  else if (typeof Hall !== 'undefined' && Hall.pane(curTab, p)) return;
  else if (curTab === 'hall' && window.KA && KA.unit) { p.innerHTML = '<div id="kaPane"></div>'; KA.mountHallPane($('kaPane')); }
}
// 直近（リゼロの「直近」と同じ並び）。開店中は「今日のこの台」、準備中・テスト中は座ってからの数字
const dcard = (label, v, c) => `<div class="dc"><i>${label}</i><b class="num ${c || ''}">${v}</b></div>`;
function paneData() {
  const live = SOLO || testMode, u = live ? null : R.unitDay();
  const b = live ? { spins: G.spins, n: G.hits, z: G.zh || 0, rushes: G.rushes, sb: G.sb, sbw: G.sbw, mc: G.maxChain, top: G.maxOne, used: G.used, invest: G.invest, profit: sessionDiff() * SPEC.YEN_PER_BALL }
    : { spins: u.spins, n: u.hits + u.charges, z: u.hits, rushes: u.rushes, sb: u.sb, sbw: u.sbw, mc: u.mc, top: u.maxTotal, used: u.used, invest: u.invest, profit: u.profit };
  const cnt = (c) => `${fmt(c)}回 (${c ? '1/' + (b.spins / c).toFixed(1) : '-'})`;
  const diff = Math.round(b.profit / SPEC.YEN_PER_BALL), sign = (v) => v > 0 ? 'pos' : v < 0 ? 'neg' : '';
  const H = (live ? HIST : R.data.hist.filter(h => +h.no === KA.unit)).slice(0, 50), hm = (t) => { const d = new Date((+t || 0) + 9 * 3600e3); return `${d.getUTCMonth() + 1}/${d.getUTCDate()} ${d.getUTCHours()}:${pad(d.getUTCMinutes())}`; };
  return `<p class="dim dcap">${live ? 'この台に座ってからの実戦データ' : `今日の${KA.unit}番台（自分が打った分）`}</p>
<div class="dgrid">${dcard('総回転', fmt(b.spins))}${dcard('初当たり（合計）', cnt(b.n), 'c-gold')}
${dcard('図柄揃い', cnt(b.z), 'c-gold')}${dcard('喰種CHARGE', cnt(b.n - b.z))}
${dcard('RUSH突入（突入率）', `${fmt(b.rushes)}回 (${b.n ? pct(b.rushes / b.n) : '-'})`, 'c-pink')}${dcard('先バレ勝率（手の落下）', `${fmt(b.sbw)}/${fmt(b.sb)} (${b.sb ? pct(b.sbw / b.sb) : '-'})`, 'c-gold')}
${dcard('最大連チャン', b.mc ? fmt(b.mc) + '連' : '-', 'c-vio')}${dcard('最大一撃（払出）', fmt(b.top || 0) + '個', 'c-gold')}
${dcard('今のハマり', fmt(G.cur) + '回転')}${dcard('総投資', fmt(b.invest) + '円', 'neg')}
<div class="dwide">${dcard('差玉', (diff > 0 ? '+' : '') + fmt(diff) + '発', sign(diff))}</div>
<div class="dwide">${dcard('収支（換金）', yen(b.profit) + '円', 'big ' + sign(b.profit))}</div></div>
<p class="dim">初当たりは図柄揃いと喰種CHARGEの合計です。先バレ勝率は、手が落ちて図柄揃いになった割合です（理論値50%）。</p>
<details class="dlog"><summary>📜 実戦履歴ログ（タップで開く）</summary><div class="dlogB">${H.length ? `<table class="t"><tr><th>時刻</th><th>回転</th><th>種別</th><th>結果・出玉</th></tr>${H.map(h => `<tr><td>${hm(h.at)}</td><td>${fmt(h.spin)}</td><td>${{ rush: 'RUSH', up: 'CHARGE→RUSH', b3000: 'BONUS', charge: 'CHARGE' }[h.kind] || ''}</td><td>${h.chains ? +h.chains + '連 ' : ''}<b>${fmt(h.total)}個</b></td></tr>`).join('')}</table>` : '<p class="dim">まだ大当たりがありません</p>'}</div></details>`;
}
function drawEns() { $('ensPane').innerHTML = paneEnshutsu(); }     // 演出の信頼度（📖 遊び方から開く）
function paneEnshutsu() {
  const st = R.data.stats[simBucket];
  const head = `<div class="row"><button data-b="play" class="${simBucket === 'play' ? 'on' : ''}">実戦の記録</button><button data-b="sim" class="${simBucket === 'sim' ? 'on' : ''}">高速シミュ</button></div>`;
  const simCtl = simBucket === 'sim' ? `<div class="row"><button data-sim="100000">10万回転</button><button data-sim="1000000">100万回転</button><button data-sim="10000000">1000万回転</button><button data-simreset="1">消す</button></div>
<div class="dim" id="simInfo">シミュ ${fmt(R.data.stats.simSpins)}回転（演出だけを高速で抽選。持ち玉・記録には入りません）</div><div class="bar"><i id="simBar" style="width:0"></i></div>` :
    `<p class="dim">打った回転で、演出が出た回数と、そのうち当たった回数を数えています。「当たり」は図柄揃い（ジャッジメントは RUSH 突入）のこと</p>`;
  const tr = (e) => { const x = st[e.id] || [0, 0], v = x[0] ? x[1] / x[0] : null, r = e.r;
    const diff = v == null || x[0] < 20 ? '' : Math.abs(v - r) <= Math.max(0.05, 2 * Math.sqrt(r * (1 - r) / x[0])) ? 'ok' : 'ng';
    return `<tr><td>${e.name}</td><td>${fmt(x[0])}</td><td>${fmt(x[1])}</td><td class="${diff}">${v == null ? '-' : pct(v)}</td><td>${r >= 1 ? (e.note || '濃厚') : e.note ? e.note : pct(r, 0)}</td></tr>`; };
  let s = head + simCtl;
  GSpec.GROUPS.forEach(g => {
    s += `<h3>${g.title}</h3><table class="t"><tr><th>演出</th><th>出た</th><th>当り</th><th>実測</th><th>解析</th></tr>${g.list.map(tr).join('')}`;
    if (g.id === 'yokoku') s += tr({ id: 'drop_p50', name: '先役物落下（先バレ）', r: DROP_R }); if (g.id === 'yokoku') { s += tr({ id: 'suri', name: 'すり抜け（手が落ちない図柄揃い）→ RUSH', r: 1, note: 'RUSH確定' }); s += tr({ id: 'snd_hi', name: '落下音・高音', r: R_HI, note: '推定' }); s += tr({ id: 'snd_lo', name: '落下音・低音', r: 1, note: '当たり濃厚' }); for (const k in TEASE) s += tr({ id: 'tz_' + k, name: `前ぶれ：${TEASE[k].name}（→ 手が落ちる）`, r: TEASE[k].r, note: k === 'twitch' ? '前作の値' : '' }); }
    if (g.id === 'reach') s += tr({ id: 't7', name: '7テンパイ', r: 1, note: 'RUSH当り濃厚' });
    if (g.id === 'reach') s += tr({ id: 'infra', name: 'インパクトフラッシュ', r: 1, note: 'RUSH当り濃厚' });
    if (g.id === 'rreach') s += tr({ id: 'infra_r', name: 'インパクトフラッシュ（上乗せも）', r: 1, note: '濃厚' });
    if (g.id === 'reach') s += tr({ id: 'dev', name: '発展演出（開眼）', r: 1, note: '当たりのみ' });
    if (g.id === 'rreach') { s += tr({ id: 'r_mamoru_p', name: '守りたい（紫）', r: null }); s += tr({ id: 'r_mamoru_g', name: '守りたい（金）', r: null }); s += tr({ id: 'r_aori', name: '赫眼あおり', r: AORI_R }); s += tr({ id: 'r_aori_ok', name: '赫眼あおり（成功）', r: 0.70 }); s += tr({ id: 'r_aori_ng', name: '赫眼あおり（失敗）', r: 0.46 }); s += tr({ id: 'r_revive', name: '終わりかと思いきや手が落ちる（LAST）', r: 1 }); s += tr({ id: 'r_scream', name: '月山絶叫（月山絶叫モード）', r: TSUKI_R }); }
    if (g.id === 'judge') s += tr({ id: 'c_up', name: '喰種CHARGE 昇格', r: SPEC.CHARGE_UP, note: '約0.5%' });
    if (g.id === 'rreach') s += tr({ id: 'loop', name: '喰MAXループ（1回以上）', r: SPEC.LOOP });
    s += '</table>';
  });
  s += `<p class="dim">「解析」は解析サイトの信頼度。どのくらいの割合で出るか（出現率）は公開されていないので推定です。実測は回数が少ないうちは大きくぶれます（緑＝解析の範囲内、赤＝外れ）</p>`;
  return s;
}
// ---- 高速シミュ（演出だけ。持ち玉・記録には入らない） ----
let simRunning = false;
function runSim(n) {
  if (simRunning) return; simRunning = true;
  const st = R.data.stats.sim, add = (id, h) => { const e = st[id] || (st[id] = [0, 0]); e[0]++; if (h) e[1]++; };
  let done = 0; const CH = 50000;
  const step = () => {
    const m = Math.min(CH, n - done);
    for (let i = 0; i < m; i++) {
      const s = GSpec.drawNormal(rnd), hit = s.k === 'zoro';
      if (s.hold) add(s.hold, hit); for (const y of s.yokoku) add(y, hit); if (s.reach) add(s.reach, hit); if (s.tenpai === 7) add('t7', hit); s.drop = decideDrop(s); s.dropSnd = dropSound(s); s.tease = decideTease(s); if (s.drop) add('drop_p50', hit); if (s.tease) add('tz_' + s.tease, s.drop); if (s.dropSnd === 'hi') add('snd_hi', hit); if (s.dropSnd === 'lo') add('snd_lo', hit); if (hit && !s.drop) add('suri', s.rush);
      if (hit) { add(s.judge.op, s.rush); if (s.judge.prem) add(s.judge.prem, s.rush); }
      if (s.k === 'charge') add('c_up', s.up);
      if (i % 7 === 0) { const r = GSpec.drawRush(rnd); if (r.hold) add(r.hold, r.hit); if (r.reach) add(r.reach, r.hit); if (r.hit) add('loop', GSpec.drawRushPay(rnd).loops > 0); const pl = rushPlan(r); if (pl.scream) add('r_scream', r.hit); if (pl.aori) { add('r_aori', r.hit); add('r_aori_' + pl.aori, r.hit); } }
    }
    done += m; R.data.stats.simSpins += m;
    const bar = $('simBar'); if (bar) bar.style.width = pct(done / n, 0);
    if (done < n) setTimeout(step, 0); else { simRunning = false; R.flush(); drawEns(); }
  };
  step();
}


// =========================================================================
// テストメニュー（公開までパスワードなし。テスト中は財布・記録・ホールに書かない）
// =========================================================================
let testSnap = null, testWant = 'any';
function setTest(on) {
  if (on === testMode) return;
  if (!SOLO && (phase !== 'NORMAL' || spinning || autoMode)) return toast('通常時の待機中に切り替えてください');   // テストの当たりが本物の持ち玉に混ざらないように
  if (on) { testSnap = JSON.parse(JSON.stringify(G)); testSnap._h = HIST.slice(); testSnap._p = PTS.slice(); testMode = true; }
  else { testMode = false; testTone = null; holds = []; forceNext = null; testRush = testUp = testLoops = testRenda = null; testJRevive = testBoku = testSore = false; if (testSnap) { const { _h, _p, ...g } = testSnap; Object.assign(G, g); HIST.splice(0, HIST.length, ..._h); PTS.splice(0, PTS.length, ..._p); ptSpin = G.spins; drawHist(); } testSnap = null; R.flush(); }
  document.body.classList.toggle('testing', testMode);
  $('bTest').textContent = 'テストモード：' + (testMode ? 'ON' : 'OFF');
  drawAll();
}
// 条件に合う1回転を作る（演出の出方は本物と同じ抽選から選ぶ）
function sample(kind, pred, tries = 3e6) {
  for (let i = 0; i < tries; i++) { const s = GSpec.drawNormal(rnd, kind); if (!pred || pred(s)) return s; }
  return null;
}
function queue(maker, label) {
  if (!testMode) return toast('先にテストモードを ON にしてください');
  if (phase !== 'NORMAL') return toast('通常時に使えます');
  stopAuto(); forceNext = maker; closeAll(); oneSpin(); toast(label);
}
const want = () => testWant === 'hit' ? 'zoro' : testWant === 'miss' ? 'miss' : (rnd() < .5 ? 'zoro' : 'miss');
function testMenu() {
  const btn = (id, name, cls) => `<button data-tq="${id}" class="${cls || ''}">${name}</button>`;
  const ys = GSpec.YOKOKU.map(e => btn('y:' + e.id, e.name, e.r >= 1 ? 'rb' : e.r >= .7 ? 'hot' : '')).join('');
  const rs = GSpec.REACH.map(e => btn('r:' + e.id, e.name, e.r >= 1 ? 'rb' : e.r >= .7 ? 'hot' : '')).join('');
  const js = btn('jr:1', 'ジャッジ失敗→復活', 'rb') + GSpec.JUDGE.map(e => btn('j:' + e.id, e.name.replace('ジャッジメント', 'J')) ).join('') + GSpec.JUDGE_PREM.map(e => btn('jp:' + e.id, e.name, 'rb')).join('');
  $('testBox').innerHTML = `
<h4 style="margin:10px 0 6px">当たり</h4><div class="tgrid">${btn('k:rush', '図柄揃い → RUSH', 'rb')}${btn('k:lose', '図柄揃い → 3000')}${btn('k:charge', '喰種CHARGE')}${btn('k:chargeUp', 'CHARGE 昇格', 'rb')}${btn('k:t7', '7テンパイ', 'rb')}</div>
<h4 style="margin:10px 0 6px">先役物落下（次の1回転）</h4><div class="tgrid">${btn('d:hit', '落下 → 図柄揃い', 'hot')}${btn('d:miss', '落下 → ハズレ')}</div>
<h4 style="margin:10px 0 6px">役物（いますぐ）</h4><div class="tgrid">${btn('a:hand', '手だけ落ちる')}${btn('a:all', '全部落ちる')}</div>
<h4 style="margin:10px 0 6px">予告・リーチの結果</h4><div class="seg" id="wantRow"><button data-w="any">どちらでも</button><button data-w="hit">当たり</button><button data-w="miss">ハズレ</button></div>
<h4 style="margin:10px 0 6px">SPリーチの文字の色（金は当たりのときだけ）</h4><div class="seg" id="toneRow"><button data-tn="">おまかせ</button><button data-tn="w">白</button><button data-tn="r">赤</button><button data-tn="g">金</button></div>
<h4 style="margin:10px 0 6px">予告</h4><div class="tgrid">${ys}</div>
<h4 style="margin:10px 0 6px">リーチ</h4><div class="tgrid">${rs}${btn('dv:1', '発展演出（開眼）→ 当たり', 'rb')}${btn('kk:1', '覚醒 → 喰種クライマックス → 当たり', 'rb')}</div>
<h4 style="margin:10px 0 6px">インパクトフラッシュ（インフラ）</h4><div class="tgrid">${btn('if:vs', '通常時：バトルの入り', 'rb')}${btn('if:push', '通常時：ボタンが出た時', 'rb')}${btn('if:judge', 'ジャッジメントのボタン', 'rb')}${btn('x:infIn', 'RUSH：回り始め', 'rb')}${btn('x:infVs', 'RUSH：バトルの入り', 'rb')}${btn('x:infPush', 'RUSH：ボタンが出た時', 'rb')}${btn('u:infra', '上乗せジャッジ', 'rb')}</div>
<h4 style="margin:10px 0 6px">ジャッジメント（当たり）</h4><div class="tgrid">${js}</div>
<h4 style="margin:10px 0 6px">RUSH中の告知（次の1回転）</h4><div class="tgrid">${btn('x:rushHit', '当たり（ふつう）')}${btn('x:def', 'デフォルト：目が光る', 'rb')}${btn('x:totsu', '突激：入賞時の手落ち', 'rb')}${btn('x:lize', 'リゼ襲来：凸当たり', 'rb')}${btn('x:boku', '全落ち → 僕は喰種だ → 虹', 'rb')}${btn('x:tsukiHit', '月山絶叫 → 虹', 'rb')}${btn('x:tsukiMiss', '月山絶叫 → ハズレ')}${btn('x:aoriOk', '赫眼あおり 成功', 'hot')}${btn('x:aoriNg', '赫眼あおり 失敗')}${btn('x:revive', 'LAST：終わりかと思いきや', 'rb')}${btn('x:vsYHit', 'VSヤモリ → 当たり', 'rb')}${btn('x:vsYMiss', 'VSヤモリ → ハズレ')}${btn('x:vsAHit', 'VS亜門 → 当たり', 'rb')}${btn('x:vsAMiss', 'VS亜門 → ハズレ')}${btn('x:tpHit', 'テンパイ → 赫眼が開いて当たり', 'rb')}${btn('x:tpMiss', 'テンパイ → 開かずハズレ')}${btn('x:midVs', '突激：バトル中に突然', 'rb')}${btn('x:midTp', '突激：テンパイ中に突然', 'rb')}${btn('x:lbR', '赤レバブル', 'rb')}${btn('x:lbRB', '虹レバブル', 'rb')}${btn('x:spHit', 'SP（守りたい）→ 当たり', 'hot')}${btn('x:spMiss', 'SP（守りたい）→ ハズレ')}${btn('x:rendaHit', 'SP（連打）→ 当たり', 'hot')}${btn('x:rendaMiss', 'SP（連打）→ ハズレ')}</div>
<h4 style="margin:10px 0 6px">RUSH中の上乗せ（次の当たり）</h4><div class="tgrid">${btn('u:count', 'カウント中に手落ち')}${btn('u:silent', '無音', 'rb')}${btn('u:eye', '赫眼', 'rb')}${btn('u:lever', 'レバブル', 'rb')}${btn('u:revive', '失敗から復活', 'rb')}${btn('u:rushin', 'RUSHに戻って復活', 'rb')}${btn('u:sore', 'それでいいのよカネキくん', 'rb')}${btn('u:none', '上乗せならず')}${btn('x:shuku', '6000祝福', 'rb')}</div>
<p class="dim">RUSH の項目は、通常時に押すと「図柄揃い → RUSH」も一緒に入り、RUSH の最初の1回転に出ます。赤枠は信頼度70%以上、白枠は濃厚。</p>`;
  document.querySelectorAll('#wantRow button').forEach(b => b.classList.toggle('on', b.dataset.w === testWant));
  document.querySelectorAll('#toneRow button').forEach(b => b.classList.toggle('on', b.dataset.tn === (testTone || '')));
}
function testPick(code) {
  const [t, id] = code.split(':');
  if (t === 'a') { closeAll(); if (Yaku.state !== 'up') return; yakuDrop(id).then(() => wait(900)).then(() => Yaku.rise()); return; }
  if (t === 'x' || t === 'u') {
    if (!testMode) return toast('先にテストモードを ON にしてください');
    const QUIET = { early: false, mid: false, scream: false, aori: null };
    const X = { rushHit: { hit: 1 }, tpHit: { hit: 1, m: 'def', reach: 1, rid: 'rr_direct', o: { early: false, scream: false, aori: null } }, midVs: { hit: 1, m: 'totsu', reach: 1, rid: pickOne(['rr_byamori', 'rr_amon', 'rr_bayato']), o: { early: false, mid: true, scream: false, aori: null } }, midTp: { hit: 1, m: 'totsu', reach: 1, rid: 'rr_direct', o: { early: false, mid: true, scream: false, aori: null } },
      lbR: { hit: 1, m: 'def', reach: 1, sp: 1, lb: 'r', o: { early: false, scream: false, aori: null } }, lbRB: { hit: 1, m: 'def', reach: 1, sp: 1, lb: 'rb', o: { early: false, scream: false, aori: null } }, def: { hit: 1, m: 'def', o: { early: true } }, totsu: { hit: 1, m: 'totsu', o: { early: true } }, lize: { hit: 1, m: 'lize', o: { early: true } }, boku: { hit: 1, m: 'totsu', o: { early: true }, boku: 1 },
      vsYHit: { hit: 1, rid: 'rr_byamori', o: QUIET }, vsYMiss: { hit: 0, rid: 'rr_byamori', o: QUIET }, vsAHit: { hit: 1, rid: 'rr_amon', o: QUIET }, vsAMiss: { hit: 0, rid: 'rr_amon', o: QUIET }, tpMiss: { hit: 0, rid: 'rr_direct', o: QUIET },
      tsukiHit: { hit: 1, m: 'def', o: { scream: true, early: false } }, spHit: { hit: 1, sp: 1, o: { early: false, scream: false, aori: null } }, spMiss: { hit: 0, sp: 1, o: { scream: false, aori: null } }, tsukiMiss: { hit: 0, m: 'def', o: { scream: true } },
      aoriOk: { hit: 1, o: { aori: 'ok', early: false } }, aoriNg: { hit: 0, o: { aori: 'ng' } }, infIn: { hit: 1, inf: 'in', o: QUIET }, infVs: { hit: 1, sp: 1, inf: 'vs', o: QUIET }, infPush: { hit: 1, sp: 1, inf: 'push', o: QUIET },
      revive: { hit: 1, last: 1, revive: 1, o: { early: false, scream: false, aori: null } }, shuku: { hit: 1 },
      rendaHit: { hit: 1, sp: 1, renda: 1, o: { early: false, scream: false, aori: null } }, rendaMiss: { hit: 0, sp: 1, renda: 1, o: { scream: false, aori: null } } };
    testRush = t === 'u' ? { hit: 1, o: { early: false }, up: id === 'none' ? null : id === 'sore' ? 'count' : id, loops: id === 'none' ? 0 : 1 } : X[id]; testSore = t === 'u' && id === 'sore';
    if (phase !== 'RUSH') { queue(() => sample('zoro', s => s.rush), '図柄揃い（RUSH）'); }
    if (id === 'shuku') { const orig = GSpec.drawRushPay; GSpec.drawRushPay = (r) => { GSpec.drawRushPay = orig; const loops = 1 + (r() < .5 ? 1 : 0); return { loops, shuku: true, disp: SPEC.PAY.RUSH3000 + loops * SPEC.PAY.UP3000 }; }; }
    closeAll(); return toast(phase === 'RUSH' ? '次の RUSH の1回転に入れました' : 'RUSH に入ったら最初の1回転に出ます');
  }
  if (t === 'if') return queue(() => { const x = sample('zoro', q => q.rush && ALL[q.reach].sp && q.reach !== 'r_zenkai' && !q.yokoku.some(y => ALL[y].r >= 1)); x._inf = id; if (x.dropSnd === undefined) x.dropSnd = null; x.drop = false; return x; }, 'インパクトフラッシュ');
  if (t === 'jr') { if (!testMode) return toast('先にテストモードを ON にしてください'); testJRevive = true; return queue(() => sample('zoro', s => s.rush && s.judge.op !== 'j_kurona'), 'ジャッジ失敗→復活'); }
  if (t === 'd') return queue(() => { const s = id === 'hit' ? sample('zoro') : sample('miss'); s.drop = true; return s; }, '先役物落下');
  if (t === 'k') {
    const m = { rush: () => sample('zoro', s => s.rush), lose: () => sample('zoro', s => !s.rush), charge: () => sample('charge', s => !s.up), chargeUp: () => { const s = sample('charge'); s.up = true; s.rush = true; return s; }, t7: () => sample('zoro', s => s.tenpai === 7) }[id];
    return queue(m, { rush: '図柄揃い（RUSH）', lose: '図柄揃い（3000）', charge: '喰種CHARGE', chargeUp: 'CHARGE 昇格', t7: '7テンパイ' }[id]);
  }
  const e = ALL[id], name = e ? e.name : id;
  if (t === 'y') { const k = e.r >= 1 ? 'zoro' : want(); return queue(() => sample(k, s => s.yokoku.includes(id)), name); }
  if (t === 'r') { const k = e.r >= 1 ? 'zoro' : want(); return queue(() => sample(k, s => s.reach === id), name); }
  if (t === 'j') return queue(() => sample('zoro', s => s.judge && s.judge.op === id && !s.judge.prem && (testWant === 'any' || s.rush === (testWant === 'hit'))), name);
  if (t === 'kk') return queue(() => { const x = sample('zoro', q => q.reach && !q.yokoku.some(y => ALL[y].r >= 1) && q.dropSnd !== 'lo'); x._kak = true; return x; }, '覚醒');
  if (t === 'dv') return queue(() => { const x = sample('zoro', q => q.reach && ALL[q.reach].sp && !q.yokoku.some(y => ALL[y].r >= 1) && q.dropSnd !== 'lo'); x._dev = true; return x; }, '発展演出');
  if (t === 'jp') return queue(() => sample('zoro', s => s.judge && s.judge.prem === id), name);
}

// =========================================================================
// 起動
// =========================================================================
function openModal(id) { closeAll(); $(id).classList.add('open'); if (id === 'mData') renderTab(); if (id === 'mEns') drawEns(); if (id === 'mSet') drawSet(); }
// 台データ（この台のこと）とマイデータ（自分のこと）は同じ窓。data-g でどちらに出すかを決める
function openData(g) {
  const bs = [...document.querySelectorAll('#tabs button')];
  bs.forEach(b => b.classList.toggle('offG', b.dataset.g !== g));
  $('dataTitle').textContent = g === 'my' ? '💰 マイデータ' : '📊 台データ';
  if (!bs.some(b => b.dataset.g === g && b.dataset.t === curTab)) curTab = g === 'my' ? 'my' : 'data';
  openModal('mData');
}
function closeAll() { document.querySelectorAll('.modal.open').forEach(m => m.classList.remove('open')); }
function drawSet() {
  document.querySelectorAll('#speedRow button').forEach(b => b.classList.toggle('on', +b.dataset.sp === testSpeed));
  document.querySelectorAll('#autoPushRow button').forEach(b => b.classList.toggle('on', +b.dataset.ap === autoMs()));
  document.querySelectorAll('#rmodeRow button').forEach(b => b.classList.toggle('on', b.dataset.rm === rmode()));
  if (typeof LySound !== 'undefined') { $('bMute').textContent = LySound.muted ? '🔇 消音' : '🔊 音あり'; $('slVol').value = Math.round(LySound.volume * 100); }
}
// レバーの場面では、筐体のどこからでも下に引けば引ける（液晶に出たレバーの絵が指について動く）。軽く引く・タップでも決まる
let pulledAt = -1e9;
function bindPull() {
  const el = document.querySelector('.cabOut'); let y0 = null, dy = 0;
  const move = (v) => document.querySelectorAll('.fx.osu img.lv, .fx.lbtn.lv img').forEach(i => { i.style.translate = v ? `0 ${v}px` : ''; });
  el.addEventListener('pointerdown', (e) => { if (!leverWaiter) return; y0 = e.clientY; dy = 0; S('unlock'); try { el.setPointerCapture(e.pointerId); } catch (_) {} });
  el.addEventListener('pointermove', (e) => { if (y0 == null) return; dy = Math.max(0, Math.min(60, e.clientY - y0)); move(dy); });
  const up = () => { if (y0 == null) return; y0 = null; move(0); if (leverWaiter) { pulledAt = performance.now(); gs('lever', 'w'); leverWaiter(); } };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
}
// RUSH のモードを次へ（札のタップ・レバー共通）
function nextMode() {
  const ks = Object.keys(RMODES); R.data.set.rmode = ks[(ks.indexOf(rmode()) + 1) % ks.length]; R.flush(); drawRushBox();
  const im = $('rushMode'); im.classList.remove('chg'); void im.offsetWidth; im.classList.add('chg');
  toast('RUSH のモード：' + RMODES[rmode()] + '（次の回転から）');
}
// レバーでモードを選べる時：RUSH で札が見えている間だけ（1回転を押す前か、オート中）。演出で引く時・レバブル中は変えない
const canLeverMode = () => phase === 'RUSH' && (!!rushGo || rushAuto) && !leverWaiter && !pushWaiter && !jrActive && !$('lcd').classList.contains('clean') && !/blur/.test($('lever').className);
function bindLever() {   // レバー：下に引っぱって離すと引ける（光っている時だけ決まる）。軽く引くだけ・タップでも決まる
  const lv = $('lever'); let y0 = null, dy = 0, t0 = 0;
  const set = (v) => { dy = v; lv.style.setProperty('--dy', v + 'px'); };
  const fire = () => { lv.classList.add('snap'); setTimeout(() => lv.classList.remove('snap'), 260); if (leverWaiter) { gs('lever', 'w'); leverWaiter(); } else if (canLeverMode()) { S('unlock'); gs('clank'); nextMode(); } };
  lv.addEventListener('pointerdown', (e) => { e.preventDefault(); y0 = e.clientY; t0 = performance.now(); try { lv.setPointerCapture(e.pointerId); } catch (_) {} lv.classList.add('hold'); S('unlock'); });
  lv.addEventListener('pointermove', (e) => { if (y0 == null) return; set(Math.max(0, Math.min(50, e.clientY - y0))); });
  const up = () => {
    if (y0 == null) return; y0 = null; lv.classList.remove('hold');
    const pulled = dy > 16, tap = dy < 8 && performance.now() - t0 < 400; set(0);
    if (pulled || (tap && (leverWaiter || canLeverMode()))) fire();
  };
  lv.addEventListener('pointerup', up); lv.addEventListener('pointercancel', up); lv.addEventListener('lostpointercapture', up);
}
function press() {      // 右下のボタン
  if (jrActive) { jrSkip = true; return; }
  const b = $('btnWrap'); b.classList.add('pressed'); setTimeout(() => b.classList.remove('pressed'), 120);
  S('unlock');
  if (pushWaiter) pushWaiter(); else if (phase === 'RUSH' && !leverWaiter) return; else if (leverWaiter) { const lv = $('lever'); lv.classList.remove('nudge'); void lv.offsetWidth; lv.classList.add('nudge'); setTimeout(() => lv.classList.remove('nudge'), 360); } else if (skipNow && phase === 'NORMAL' && skipOK) skipNow();
}
function bind() {
  // 長押しハンドル（単押し＝1回転、押し続けると連続で回る）
  const h = $('bHandle');
  const on = (e) => { e.preventDefault(); S('unlock'); if (phase !== 'NORMAL' || spinning) return; if (autoMode) stopAuto(); oneSpin(); clearTimeout(holdTimer); holdTimer = setTimeout(() => startAuto('HOLD'), 320); };
  const off = () => { clearTimeout(holdTimer); if (autoMode === 'HOLD') stopAuto(); };
  h.addEventListener('pointerdown', on); ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => h.addEventListener(ev, off));
  $('bOne').onclick = () => { S('unlock'); if (phase === 'RUSH') { if (rushGo) rushGo(); return; } oneSpin(); };
  $('bSb').onclick = () => { S('unlock'); if (autoMode === 'SB') stopAuto(); else startAuto('SB'); };
  $('bHit').onclick = () => { S('unlock'); if (phase === 'RUSH') { rushAuto = !rushAuto; drawCtrl(); if (rushAuto && rushGo) rushGo(); return; } if (autoMode === 'HIT') stopAuto(); else startAuto('HIT'); };
  $('bHomeD').onclick = () => { const hb = $('bHome'); if (hb) hb.click(); };
  $('btnWrap').addEventListener('pointerdown', (e) => { e.preventDefault(); press(); });
  bindLever(); bindPull();
  $('lcd').onclick = () => { if (performance.now() - pulledAt < 400) return; if (jrActive) { jrSkip = true; return; } if (pushWaiter) { S('unlock'); pushWaiter(); return; } if (leverWaiter) { S('unlock'); gs('lever', 'w'); leverWaiter(); return; } if (phase === 'RUSH') return; if (skipNow && phase === 'NORMAL' && skipOK) skipNow(); };   // RUSH 中はタップで飛ばさない   // 液晶のどこをタップしてもボタンを押したことに
  $('bHow').onclick = () => openModal('mHow'); $('bData').onclick = () => openData('unit'); $('bMy').onclick = () => openData('my'); $('bSet').onclick = () => openModal('mSet');
  document.querySelectorAll('[data-close]').forEach(b => b.onclick = closeAll);
  document.querySelectorAll('.modal').forEach(m => m.addEventListener('click', (e) => { if (e.target === m) closeAll(); }));
  $('tabs').onclick = (e) => { const t = e.target.closest('button'); if (!t) return; curTab = t.dataset.t; renderTab(); };
  $('bEns').onclick = () => openModal('mEns');
  $('ensPane').onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.b) { simBucket = b.dataset.b; drawEns(); }
    else if (b.dataset.sim) runSim(+b.dataset.sim);
    else if (b.dataset.simreset) { R.data.stats.sim = {}; R.data.stats.simSpins = 0; R.flush(); drawEns(); }
  };
  $('speedRow').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; testSpeed = +b.dataset.sp; drawSet(); };
  $('rmodeRow').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; R.data.set.rmode = b.dataset.rm; R.flush(); drawSet(); if (phase === 'RUSH') drawRushBox(); };
  $('rushNokori').parentNode.onclick = (e) => $('rushMode').onclick(e);   // 左下の札・残りの枠のどこをタップしてもモードが変わる
  $('rushMode').onclick = (e) => { e.stopPropagation(); nextMode(); };
  $('autoPushRow').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; R.data.set.autoPush = +b.dataset.ap; R.flush(); drawSet(); };
  $('histF').onclick = () => { R.data.set.noCharge = !R.data.set.noCharge; histN = HIST_N; R.flush(); drawHist(); };
  $('bMute').onclick = () => { if (typeof LySound === 'undefined') return; LySound.toggleMute(); if (LySound.muted) { gs('hush'); gs('infraStop'); } drawSet(); };
  $('slVol').oninput = (e) => { if (typeof LySound !== 'undefined') LySound.setVolume(+e.target.value / 100); };
  testMenu();                                   // 公開まではパスワードなしで開いておく
  $('bTest').onclick = () => setTest(!testMode);
  $('gsRow').onclick = (e) => { const b = e.target.closest('button'); if (!b || typeof GS === 'undefined') return; const [fn, arg] = b.dataset.gs.split(':'); GS.unlock(); GS[fn](arg === undefined ? undefined : (isNaN(+arg) ? arg : +arg)); };
  $('testBox').onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.tn != null) { testTone = b.dataset.tn || null; testMenu(); return; }
    if (b.dataset.w) { testWant = b.dataset.w; testMenu(); return; }
    if (b.dataset.tq) testPick(b.dataset.tq);
  };
  // PC：Space＝ハンドル（長押し）／ボタン
  window.addEventListener('keydown', (e) => {
    if (e.code !== 'Space' || /INPUT|TEXTAREA/.test(document.activeElement.tagName)) return;
    e.preventDefault(); if (pushWaiter) return press();
    if (!e.repeat && phase === 'NORMAL' && !spinning) { if (autoMode) stopAuto(); oneSpin(); clearTimeout(holdTimer); holdTimer = setTimeout(() => startAuto('HOLD'), 320); }
  });
  window.addEventListener('keyup', (e) => { if (e.code === 'Space') { clearTimeout(holdTimer); if (autoMode === 'HOLD') stopAuto(); } });
  window.addEventListener('pagehide', () => R.flush());
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (autoMode === 'HOLD') stopAuto(); R.flush(); } keepAwake(); });
}
function start() {
  R.load();
  if (R.data.G) Object.assign(G, R.data.G);
  if (G.sday !== R.dayOf()) { Object.assign(G, { spins: 0, cur: SOLO ? G.cur : 0, hits: 0, zh: 0, rushes: 0, maxOne: 0, maxChain: 0, used: 0, sb: 0, sbw: 0, sday: R.dayOf() }); }
  if (G.outDay !== R.dayOf()) { G.outDay = R.dayOf(); G.dayOut = 0; }
  phase = 'NORMAL';
  newDayRate();
  $('verPill').textContent = APP_VERSION;
  Yaku.mount($('cab')); Fx.preload(); Fx.bg(null);
  bind(); drawAll();
  setInterval(() => { drawStats(); }, 500);
  setInterval(() => { R.flush(); if (typeof Hall !== 'undefined') Hall.sync(); }, 1000);
}
function stopAuto() { clearInterval(autoTimer); autoTimer = null; clearTimeout(holdTimer); autoMode = null; try { if (!spinning && phase === 'NORMAL') { spinVisual(false); randomMiss(); } drawStats(); } catch (e) {} }
document.addEventListener('DOMContentLoaded', start);
