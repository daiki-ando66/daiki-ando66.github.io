// =========================================================================
// game.js（p0.38）: ファントム・バレットの本体（回転・当たり・LT・画面）
//   ・抽選は spec.js（SaoSpec）。ここでは当たる確率・LTに入る割合・出玉を変えない
//   ・絵は art.js の番号つきの仮の枠。絵が届いたら art.js に file を足すだけで入れ替わる
//   ・変数の名前（G・phase・spinning・testMode・isIdle）はグール999と同じ。ホールとのつなぎ（hall-link.js・records.js）は、
//     台を作ると決まってから足す。今の記録はこのブラウザの中だけ（saopb:save）で、どこにも送らない
// =========================================================================
'use strict';
const APP_VERSION = 'p0.38';
const SP = SaoSpec.SPEC, ALL = SaoSpec.ALL;
const $ = (id) => document.getElementById(id);
const fmt = (n) => Math.round(n).toLocaleString();
const sign = (v) => `${v > 0 ? '+' : v < 0 ? '−' : '±'}${fmt(Math.abs(v))}`;
const S = (fn, ...a) => { try { if (!GS.se(fn)) LySound[fn](...a); } catch (e) {} };      // 録音（gsound.js）があればそれを、無ければ合成音
const SX = (k, fn, ...a) => { if (!GS.play(k)) S(fn, ...a); };                               // 録音の名前を直に指定する時。無ければ fn
const rnd = Math.random;
const NAME = { YOSEN: 'BoB予選', KIRITO: 'VSキリト', FINALS: 'BoB FINALS', DEATH: 'VSデス・ガン', END: 'ジ・エンド' };
const STAGE = { YOSEN: 'st_yosen', KIRITO: 'st_kirito', FINALS: 'st_finals', DEATH: 'st_death', END: 'st_end' };
const KIND = { EPILOGUE: 'EPILOGUE BONUS', PHANTOM: 'PHANTOM BONUS', BOB: 'BoB BONUS', JUDGE: 'BoB JUDGE' };

// power＝電源ONからの回転数、changed＝設定変更（ラムクリア）で始まったか、first＝初回BONUSの履歴キャラを引いたか、omi＝おみくじまでの打ち込み玉、hints＝出た示唆の数
// ラムクリアのあとは必ずPHANTOMモードから始まる
const zero = () => ({ phantom: true, power: 0, changed: true, first: false, omi: 0, hints: {}, day: '', balls: 0, invest: 0, spins: 0, cur: 0, hits: 0, lts: 0, best: 0, chain: 0, hist: [], pts: [0] });
let G = zero(), M = SaoSpec.make(1);
let phase = 'NORMAL', spinning = false, testMode = false, testSpeed = 1;      // phase：NORMAL / BONUS / RUSH / RESULT
const AUTO_GO = 1500;                                                     // LTオートの間、押さない時に次へ進むまで（ミリ秒）。案内は出すので、自分で押してもよい
let autoMode = null, rushAuto = false, autoPush = 0;                          // autoMode：HOLD（長押し）／HIT（当たり）
let forceSpin = null, forceShot = [], lastD = [7, 5, 3], costAcc = 0, purple = false, snap = null;
let skipNow = null, pushDone = null, shotDone = null, skippable = false;
let secret = false, ura = null, forceHint = null;                              // secret＝設定をおまかせにして隠す、ura＝裏ボタンが効く間だけ中身が入る
let openLT = null;                                                            // 当たりの途中の控え。途中で閉じても、次に開いた時に履歴へ残す
const isIdle = () => phase === 'NORMAL' && !spinning;

// ---- 時間とボタン ----
const speed = () => testMode ? testSpeed : 1;
function wait(ms) { return new Promise(res => { const done = () => { clearTimeout(t); if (skipNow === done) skipNow = null; res(); }; const t = setTimeout(done, ms / speed()); skipNow = done; }); }
// 押した時に、中央のボタンを少し押し込む
function pressFx() { const c = $('push').classList; c.add('press'); clearTimeout(pressFx.t); pressFx.t = setTimeout(() => c.remove('press'), 110); }
// 押す場面。液晶にはボタンを出さず、下の中央のボタンを大きく光らせ、ほかのボタンを暗くする。t＝ボタンの上に出す短い文字
function ask(t) { document.body.classList.toggle('asking', t != null); guide(t); }
// ボタンの上に出す短い案内。mash＝連打、push＝PUSH、pull＝▼引く。絵（tx_g_*）が無ければ文字
const GUIDE = { mash: '連打!!', push: 'PUSH!!', pull: '▼ 引く' };
function guide(k) { const e = $('pullT'); e.className = k ? 'g-' + k : ''; e.innerHTML = !k ? '' : FX.ok('tx_g_' + k) ? `<img src="${FX.img('tx_g_' + k)}" alt="${GUIDE[k]}">` : GUIDE[k]; }
//   lever＝ボタンがレバーに変わる。下に引き切った瞬間に決まる（タップや、軽く引いて離すのでもよい）、giveUp＝押さなくても、この時間で先へ進む
function waitPush(lever = false, giveUp = 0) {
  $('push').classList.add('on'); ask(lever ? 'pull' : 'push'); if (lever) { $('push').classList.add('lever'); document.body.classList.add('leverOn'); S('kyuin'); } S('pushWait');
  return new Promise(res => {
    let t = null; const done = () => { clearTimeout(t); pushDone = null; pressFx(); ask(); $('push').classList.remove('on'); if (lever) { $('push').classList.remove('lever'); document.body.classList.remove('leverOn'); GS.play('lever_pull'); } res(); };
    pushDone = done; const ms = autoPush || giveUp;      // 自動で押すかは設定の「ボタン」で決める。giveUp＝押さなくても進むまでの時間（0＝押すまで待つ）
     if (ms) t = setTimeout(done, ms / speed());
  });
}
// おまけの連打：押すたびに命中率が10%ずつ見えていき、その回転の本当の値（v）で止まる
//   押さなくても演出は同じように進む。見えないのは数字だけ。中央のボタンは少しだけ起き上がり、ほかのボタンは暗くしない
//   show(%)＝見せ方、ms＝待つ長さ。押している間は途中で切らず、値が決まったら少し見せて先へ進む
function openRate(v, ms, show) {
  const c = $('push').classList, goal = Math.round(v * 10); c.add('opt'); guide('mash'); LT.call(true);
  return new Promise(res => {
    let n = 0, t = 0, iv = 0; const last = performance.now() + ms / speed(), arm = (x) => { clearTimeout(t); t = setTimeout(end, x); };
    const end = () => { clearTimeout(t); clearInterval(iv); pushDone = null; LT.call(false); c.remove('opt'); guide(); res(); };
    pushDone = () => {
      pressFx(); if (n >= goal) return; show(++n * 10); Scope.kick(); S('tick'); FX.shake($('lcd'), 3 + n * .6, 120);
      if (n === goal) { guide(); clearInterval(iv); arm(550 / speed()); } else arm(Math.max(last - performance.now(), 600 / speed()));
    };
    arm(ms / speed()); if (autoPush) iv = setInterval(() => pushDone && pushDone(), 130 / speed());
  });
}
// 弾ゲージで見せる時の show。押すまで%は出さない
const shown = (g, more = () => {}) => { if (g) g.el.classList.add('hid'); return (x) => { if (g) { g.el.classList.remove('hid'); g.set(x); } more(x); }; };
// 発射の前のひと呼吸：Reload（当たる確率つき。spec.js の値）→ START。残り1発は LAST。絵（tx_reload など）が無ければ文字で出す
const odds = (p) => (Math.floor(10 / p + 1e-6) / 10).toFixed(1);                 // 1/1.95 は、公表値と同じ 1/1.9 と書く
async function reload(p, last) {
  const w = (n, t) => FX.ok(n) ? `<img src="${FX.img(n)}" alt="${t}">` : `<b>${t}</b>`, rate = rushAuto ? .5 : 1;
  const d = fx(`<div class="w">${last ? w('tx_last', 'LAST') : w('tx_reload', 'Reload')}</div><div class="p">${[...'1/' + odds(p)].map(c => /\d/.test(c) ? numHTML(c, 'nc') : `<i>${c}</i>`).join('')}</div>`, 'reload' + (last ? ' last' : '')); LT.unit('spin'); SX('reload', 'tick'); await wait(480 * rate);
  d.classList.add('st'); d.firstChild.innerHTML = w('tx_start', 'START'); S('crack'); await wait(260 * rate); d.remove();
}
function waitShot(left) {                                             // left＝残りの弾。発射を待つ間、残り○回の案内を出す
  const g = FX.ok('ui_rem_base') ? fx(FX.plate('ui_rem_base', numHTML(left, 'nc')), 'rem') : null, end = () => { if (g) g.remove(); };
  if (rushAuto) return wait(500).then(end);
  drawCtl(true); return new Promise(res => { shotDone = () => { shotDone = null; end(); drawCtl(); res(); }; });
}

// ---- 液晶 ----
// 数字の絵：nr＝赤（出玉・上乗せ）、nc＝水色（残り回数。% もある）。無ければ今までの ng
const numHTML = (t, set = 'nr') => String(t).replace(/,/g, '').split('').map(c => `<img src="${c === '%' ? FX.img('nc_pct', '') : FX.img(`${set}_${c}`, `img/ng_${c === '+' ? 'plus' : c}.webp`)}" alt="${c}">`).join('');
function fx(html, cls) { const d = document.createElement('div'); d.className = 'fx ' + (cls || ''); d.innerHTML = html; $('fxl').appendChild(d); return d; }
const clearFx = () => { $('fxl').innerHTML = ''; };
// 専用の演出があればそれを、無ければ仮の枠を出す（fx.js）
const scene = (id) => { if (omiOn) omiHide(); clearFx(); if (!FX.has(id)) return fx(Art.html(id), 'full'); const d = fx('', 'full'); FX.play(id, d, { speed: speed() }); return d; };
let stageId = 'st_normal';
const stage = (id) => { stageId = id; $('bg').innerHTML = FX.has(id) ? '' : Art.html(id); if (FX.has(id)) FX.play(id, $('bg')); };
function over(id) { if (!FX.has(id)) return null; const d = fx('', 'full over'); FX.play(id, d, { speed: speed(), onEnd: () => d.remove() }); return d; }   // 今の画面に重ねる演出。終わったら消える
function flash(c = 'go') { const f = $('flash'); f.className = ''; void f.offsetWidth; f.className = c; }      // go＝白く光る、dark＝短い暗転
const winFx = () => { FX.burst('fx_boom_green', speed()); FX.burst('fx_shards_green', speed()); FX.shake($('lcd'), 10); };
const buzz = (p) => { try { if (!LySound.muted && navigator.vibrate) navigator.vibrate(p); } catch (e) {} };      // スマホ本体の振動（対応する機種だけ）
// 枠とボタンの状態：reach＝リーチ・勝負の途中、sb＝先バレ、hot＝リーチの決着、rb＝虹・当たり、bonus＝大当たり中、rush＝予選、finals、zone＝上乗せ特化
//   中央のボタンは OPEN にある状態で開き、色も状態で変わる（index.html の #push[data-a]）
//   up＝ボタンをせり上げて震わせる（先バレ・高期待度）。見えている演出だけで決め、当たり外れは見ない
//   色違いの枠（FRAMES）があればその絵に切り替え、無ければ frame_main の色を CSS で変える
const FRAMES = { sb: ['frame_blue'], hot: ['frame_red'], rb: ['frame_rb0', 'frame_rb1', 'frame_rb2'], bonus: ['frame_gold'], rush: ['frame_gold'], finals: ['frame_gold'], zone: ['frame_purple'] };
let auraNow = '';
const OPEN = ['reach', 'sb', 'hot', 'rb', 'bonus', 'zone'];
function aura(a = '', up = a === 'sb') {
  auraNow = a; $('lcd').dataset.aura = $('cab').dataset.aura = a; const p = $('push').classList; $('push').dataset.a = a; p.toggle('open', OPEN.includes(a)); p.toggle('up', up);
  const l = (FRAMES[a] || []).filter(FX.ok), key = l.join(); $('cab').classList.toggle('colored', l.length > 0);
  if ($('frames').dataset.k !== key) { $('frames').dataset.k = key; $('frames').innerHTML = l.map(n => `<img src="${FX.img(n)}" alt="">`).join(''); }
}
const slot = (id, n) => { const e = $(id); if (FX.ok(n) && e.hidden) { e.src = FX.img(n); e.hidden = false; } };      // 絵が置かれた時だけ出す場所
// 弾10発ゲージと期待度%。big＝連打用に%を左上へ大きく出す。弾は下から1発ずつ点く（ui_ic_10 の弾は斜めなので、境目も斜めに切る）
function gauge(big) {
  if (!FX.ok('ui_ic_10') || !FX.ok('nc_0') || !FX.ok('nc_pct')) return null;
  const im = (c) => `<img class="${c}" src="${FX.img('ui_ic_10')}" alt="">`, d = fx(`<div class="bul">${im('off')}${im('lit')}</div><div class="pc"></div>`, 'gauge' + (big ? ' big' : '')), lit = d.querySelector('.lit'), pc = d.lastChild;
  const set = (v) => { v = Math.round(v); const y = 9.46 * (9 - Math.round(v / 10)); lit.style.clipPath = `polygon(0 ${17.6 + y}%,100% ${9.55 + y}%,100% 101%,0 101%)`; pc.innerHTML = numHTML(v + '%', 'nc'); };
  set(0); return { el: d, set, run(v, ms) { let i = 0; const iv = setInterval(() => { if (!d.isConnected || ++i > 10) return clearInterval(iv); set(v * i / 10); }, ms * .8 / 10 / speed()); } };
}
// 一枚絵のカットイン（少し大きい所から収まる）。絵が無ければ何もしない
async function cutin(n, ms) { if (!FX.ok(n)) return; const d = fx(`<img class="art" src="${FX.img(n)}" alt="">`, 'full cutin'); flash(); FX.shake($('lcd'), 12); await wait(ms); d.remove(); }
const reelImg = (d) => FX.img('sym_' + d, `img/ng_${d}.webp`);
function setReel(i, d) { const r = $('r' + i); r.classList.remove('roll', 'tenpai'); r.innerHTML = `<img src="${reelImg(d)}" alt="${d}">`; }
// 開いた時の図柄：はじめから本番の絵で、止まったまま出す（まわすまで .still で弾ませない）。絵が無ければ借り物の数字
function openReels() { $('reels').classList.add('still'); lastD.forEach((d, i) => { setReel(i, d); const e = $('r' + i).firstChild; e.onerror = () => { e.onerror = null; e.src = `img/ng_${d}.webp`; }; e.src = `img/sym_${d}.webp`; }); }
let rollT = null;
function roll(list) { clearInterval(rollT); $('reels').classList.remove('still'); list.forEach(i => { const c = $('r' + i).classList; c.remove('tenpai'); c.add('roll'); }); rollT = setInterval(() => { const l = [0, 1, 2].filter(i => $('r' + i).classList.contains('roll')); if (!l.length) return clearInterval(rollT); l.forEach(i => { $('r' + i).innerHTML = `<img src="${reelImg(1 + Math.floor(rnd() * 8))}" alt="">`; }); }, 70); }
// 分割文字（art.js の TX）を順に出す。絵が無ければ何もせず、間も増やさない
async function tx(key) {
  const T = TX[key]; if (!FX.ok(T.all)) return; const im = (n) => `<img src="${FX.img(n)}" alt="">`, d = fx('', `tx ${key} ${T.dir || ''}`);
  const mono = key === 'fin' && FX.ok('fx_band_red'); if (mono) { $('lcd').classList.add('mono'); FX.burst('fx_band_red', speed()); }      // 後ろを白黒にして赤帯を重ねる
  if (key === 'fin') {      // 「決めろ！」：はじめから真ん中の決まった場所に、1文字ずつ叩き込む（1枚の絵を4つに切って見せるので、あとで動かない）
    d.className = 'fx tx fin all quad'; d.innerHTML = im(T.all).repeat(4); const q = [...d.children]; q.forEach(e => { e.style.visibility = 'hidden'; });
    for (const e of q) { e.style.visibility = ''; e.animate([{ transform: 'scale(2.4)', opacity: 0 }, { transform: 'scale(.94)', opacity: 1, offset: .7 }, { transform: 'scale(1)', opacity: 1 }], { duration: 170 / speed(), easing: 'ease-in' }); S('tick'); await wait(180); }
    d.animate([{ transform: 'scale(1.14)' }, { transform: 'scale(1)' }], { duration: 220 / speed(), easing: 'ease-out' }); flash(); await wait(T.ms); d.remove(); $('lcd').classList.remove('mono'); return;
  }
  d.innerHTML = T.part.map(im).join(''); const el = [...d.children]; el.forEach(e => { e.style.visibility = 'hidden'; });      // 場所は先に取り、順に見せる
  for (const e of el) { e.style.visibility = ''; S('tick'); await wait(180); }
  d.className = `fx tx ${key} all`; d.innerHTML = im(T.all); flash(); FX.shake($('lcd')); await wait(T.ms); d.remove(); $('lcd').classList.remove('mono');
}
function lamp(id) { const l = $('lamp'), e = id && ALL[id]; l.className = e ? 'on' + (e.col === 'rb' ? ' rb' : '') : ''; l.style.backgroundImage = e && e.col === 'rb' && FX.ok('lamp_rb') ? `url(${FX.img('lamp_rb')})` : ''; l.style.setProperty('--c', e && e.col !== 'rb' ? e.col : '#fff'); }
// 保留（通常時）：左から待機の4つ、右の端が今の回転（当該）。当該はいつもはシノン保留、変化した時はその保留の絵
//   絵（hold_*）がまだ読めていない時は、シノン保留を変化の色で光らせる（文字では出さない）。当たりのあとは、次に回すまで引っ込めて台座だけにする
const HCOL = { white: '#dfeaf2', blue: '#3f9bff', green: '#35d889', purple: '#b266ff', red: '#ff4438' };
let holdOut = false;
function hold(id) {
  const n0 = 'hold_' + (id || 'h_sinon').slice(2), n = FX.ok(n0) ? n0 : 'hold_sinon', base = `<i class="ped">${FX.ok('hold_base') ? `<img src="${FX.img('hold_base')}" alt="">` : ''}</i>`, col = HCOL[id ? ALL[id].col : 'blue'];
  const now = holdOut ? '' : FX.ok(n) ? `<img class="card" src="${FX.img(n)}" alt="${id ? ALL[id].name : '保留'}">` : '';
  $('hold').innerHTML = base.repeat(4) + `<span class="now${id ? ' chg' : ''}${id === 'h_sinon' ? ' strong' : ''}" style="--c:${col}">${base}${now}</span>`;
}

// ---- 玉とお金 ----
function spend() {
  const rate = SP.RATE + (rnd() - .5) * 2; costAcc += SP.BALLS_PER_1K / rate; const c = Math.floor(costAcc); costAcc -= c;
  while (G.balls < c) { G.balls += 125; G.invest += 500; }
  G.balls -= c;
}
const profit = () => G.balls - G.invest / SP.YEN_PER_BALL;
function point() { G.pts.push(Math.round(profit())); if (G.pts.length > 600) G.pts = G.pts.filter((_, i) => i % 2 === 0 || i === G.pts.length - 1); }
async function payout(n, base, chain = 0, up = 0, quiet = false) {   // quiet＝数字はもう見せたので、足すだけ
  if (quiet) { G.balls += Math.round(n * SP.NET); if (openLT) { openLT.total = base + n; openLT.chain = chain; } point(); save(); return draw(); }
    // up＝上乗せ特化の時の、上乗せ合計（この当たりより前）。0から数えず「+1500」と見せる          // n＝払い出し。持ち玉には実獲得を足す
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
  spend(); G.spins++; G.cur++; G.power++; G.omi += SP.BALLS_PER_1K / SP.RATE; lastD = s.digits;
  if (G.phantom && !purple && rnd() < 1 / 60) purple = true;       // カウンターが紫＝PHANTOMモード濃厚（出る割合は推定）
  if (G.power === 33) { const i = M.hint('six33', rnd, { changed: G.changed }); six(HINT.six33.list[i][2]); told('six33', i, { changed: G.changed }); }
  if (G.omi >= OMI) { G.omi -= OMI; const i = M.hint('omi', rnd, { phantom: G.phantom }); told('omi', i); omiHit(i); }
  if (G.spins % 10 === 0) point();
  if (!s.hit && !isShow(s) && autoMode !== 'HIT') omiShow();
  return s;
}
// ---- おみくじメーター（見せ方だけ。いつ引くか・中身は take() と spec.js の HINT のまま） ----
//   メーターは打ち込み OMI 玉で満タン。満タンになったら、中身のホログラム（holo_*）を右下に出し、終わると 0 に戻る
//   見せる回転と重なった時は、その回転（当たりなら LT まで）が終わってから出す
//   当りオート中は1秒に2回ほど引くので、出さずにためる。メーターの上に顔の小さい絵を並べ（新しい3つと「+残り」）、止めた時に一番強い1つだけを見せる
//   濃厚（OMI_TOP）は、オートを回したまま右下に大きめに出す。同じ物は1回のオートで1度だけ（2度目からは並べるだけ）。回転も演出も止めない
const OMI = 2500, HOLO = ['kirito', 'sinon', 'kazuto', 'shino', 'asuna', 'pair', 'party', 'yui', 'buddy', 'death'].map(n => 'holo_' + n);      // 並びは spec.js の HINT.omi と同じ
const OMI_RANK = [1, 1, 2, 4, 4, 6, 7, 8, 3, 5], OMI_TOP = 5, OMI_MS = 2600;      // 強さ。5以上が濃厚
let omiQ = [], omiRow = [], omiOn = false, omiT = 0, omiNow = -1, omiSaw = new Set();                       // omiQ＝引いたがまだ見せていない番号、omiRow＝オート中に並べる分
const omiTop = (i) => OMI_RANK[i] >= OMI_TOP;
function omiHit(i) { if (!FX.ok(HOLO[i])) return note('おみくじ：' + HINT.omi.list[i][0]); if (autoMode !== 'HIT') return omiQ.push(i); omiRow.push(i); drawRow(); if (!omiSaw.has(i)) omiQ.push(i); }
function drawRow() {
  const e = $('omiRow'), n = omiRow.length, l = omiRow.slice(-3); e.classList.toggle('on', n > 0);
  e.innerHTML = (n > 3 ? `<b>+${n - 3}</b>` : '') + l.map((i, k) => `<i class="${omiTop(i) ? 'top' : ''}${k === l.length - 1 ? ' new' : ''}"><img src="${FX.img(HOLO[i])}" alt="${HINT.omi.list[i][0]}"></i>`).join('');
}
function omiShow(only) {                                              // ためた中で一番強い物を1つ
  if (!omiQ.length) { if (omiRow.length && !omiOn) { omiOn = true; clearTimeout(omiT); omiT = setTimeout(omiHide, 1500); } return; }
  const i = only != null ? only : omiQ.reduce((a, b) => OMI_RANK[b] >= OMI_RANK[a] ? b : a), p = $('omiPop'), top = omiTop(i); omiQ = only != null ? omiQ.filter(x => x !== only) : [];
  if (only == null && omiOn && omiNow >= 0 && OMI_RANK[omiNow] > OMI_RANK[i]) return;      // もっと強い物を見せている間は、そのまま
  omiOn = true; omiNow = i;
  $('omiImgH').src = FX.img(HOLO[i]); $('omiImgH').alt = 'ホロおみくじ'; $('omiRes').textContent = HINT.omi.list[i][0]; p.className = ''; void p.offsetWidth; p.className = 'on' + (top ? ' top' : '') + (i === 9 ? ' death' : '');
  SX('omikuji', 'chance'); drawOmi(); clearTimeout(omiT); omiT = setTimeout(omiHide, OMI_MS);
}
function omiHide() { clearTimeout(omiT); omiOn = false; omiNow = -1; $('omiPop').className = ''; if (autoMode !== 'HIT') { omiRow = []; drawRow(); } drawOmi(); }
function omiEnd() { omiQ = []; omiRow = []; drawRow(); omiHide(); }      // 記録を消す・台を替える時。ためた分も捨てる
// オートの1こまごと：まだ見せていない濃厚があれば、回したまま出す
function omiAuto() { if (omiOn) return; const i = omiQ.find(omiTop); if (i == null) return; omiSaw.add(i); omiShow(i); }
// オートで当たった時：見せている途中なら引っこめて、当たりのあとに出し直す
function omiBack() { if (omiNow >= 0) { omiQ.push(omiNow); omiHide(); } }
function drawOmi() { const v = omiOn && $('omiPop').className || omiQ.length && autoMode !== 'HIT' ? 100 : Math.min(100, G.omi / OMI * 100); $('omiBar').style.width = v + '%'; $('omiImg').style.clipPath = `inset(0 ${100 - v}% 0 0)`; }
// ---- 設定示唆（割合は spec.js の HINT。絵が無い間は文字と色で出す） ----
const HINT = SaoSpec.HINT, paint = (c) => c === 'rb' ? (FX.ok('hint_rb') ? `url(${FX.img('hint_rb')}) center/100% 100%` : 'linear-gradient(90deg,#f33,#fe4,#3d7,#3cf,#b4f)') : c;
function told(kind, i, c) { const k = kind + '.' + i; G.hints[k] = (G.hints[k] || 0) + 1; Data.add(kind, i, c); }
function note(t, c) { const e = $('note'); e.textContent = t; e.style.borderColor = c && c !== 'rb' ? c : '#fff'; e.classList.add('on'); clearTimeout(note.t); note.t = setTimeout(() => e.classList.remove('on'), 2600); }
function six(c) { const e = $('six'); e.style.background = paint(c); e.classList.add('on'); clearTimeout(six.t); six.t = setTimeout(() => e.classList.remove('on'), 2600); }
function openUra() { ura = () => { ura = null; const i = M.hint('ura', rnd); told('ura', i); six(HINT.ura.list[i][2]); S('chance'); }; }   // 1回の間に1度だけ
// トロフィー。くじは trophyPick で、見せるのは trophy(その番号)。リザルトでは見せるのを後にするが、くじを引く順番は変えない
function trophyPick() { const i = forceHint && forceHint.trophy != null ? forceHint.trophy : M.hint('trophy', rnd); if (i) told('trophy', i); else Data.none('trophy'); return i; }
// over＝止めずに重ねて見せる。2.6秒で消える
function trophy(i, over) { const d = trophyBox(i); if (d && over) { $('ovl').appendChild(d); setTimeout(() => d.remove(), 2600); } }
function trophyBox(i) { if (!i) return; const [n, , c] = HINT.trophy.list[i]; if (FX.ok(TROPHY[i])) { S('chance'); return fx(`<img src="${FX.img(TROPHY[i])}" alt="${n}トロフィー">`, 'trophy pic'); } const d = fx(`<b>${n}トロフィー</b>`, 'trophy'); d.firstChild.style.background = paint(c); if (n === 'ゼブラ') d.firstChild.style.background = FX.ok('hint_zebra') ? `url(${FX.img('hint_zebra')}) center/100% 100%` : 'repeating-linear-gradient(115deg,#fff 0 12px,#999 12px 20px)'; S('chance'); return d; }
function firstChar() { if (G.first) return; G.first = true; const i = M.hint('first', rnd); if (!i) return void Data.none('first'); told('first', i); return HINT.first.list[i][0]; }
function settle() { if (spinning || autoMode || phase !== 'NORMAL') return; clearInterval(rollT); lastD.forEach((d, i) => { const r = $('r' + i), e = r.firstChild; if (r.className || !e || e.alt !== String(d)) setReel(i, d); }); }      // もう止まっている図柄は作り直さない（弾みが出るため）
async function present(s) {
  spinning = true; draw(); if (holdOut) { holdOut = false; hold(null); } if (s.hit) FX.boost(); if (s.reach && s.reach !== 'r_normal') await Promise.all([FX.need(1), FX.need(Art.uses(s.reach))]); if (s.hold) await FX.need(['hold_' + s.hold.slice(2)]); s.pf = pfNormal(s); s.black = s.hit && vrnd() < RATE.black && !s.pf && Show.canBlack(); if (s.pf) await pflash(); await playSpin(s); clearFx(); if (!s.hit) { aura(); lamp(null); } if (s.hit) holdOut = true; hold(null); draw();
  if (s.hit) { stopAuto(); await bonus(s); }
  spinning = false; phase = 'NORMAL'; draw(); omiShow(); if (autoMode) runAuto();
}
async function oneSpin() {
  if (!isIdle()) return; if (autoMode) stopAuto(); S('unlock'); if (newDay()) { draw(); toast('日付が変わりました。今日の台で始めます'); }
  const s = take(); if (s.hit || s.reach || s.lamp || s.hold || s.yokoku.length) return present(s);
  roll([0, 1, 2]); drawCnt(); await new Promise(res => setTimeout(res, TAP_MS)); settle(); if (isIdle() && !autoMode) draw();
}
async function playSpin(s) {
  skippable = true; const quick = !isShow(s);
  hold(s.hold); if (s.hold && s.hold !== 'h_run') { S('holdUp', ALL[s.hold].col); await wait(700); }
  roll([0, 1, 2]); lamp(s.lamp); if (s.lamp && !quick) S('lamp', 'red'); if (!quick && (s.lamp || s.hold)) { const l = [s.lamp, s.hold].filter(Boolean); aura(l.some(id => ALL[id].col === 'rb') ? 'rb' : 'sb', true); if (l.some(id => ALL[id].r >= HOT)) Show.rumble('w'); }
  await wait(quick ? 250 : 600);
  if (s.black) { await Show.blackout(); ura = null; await Show.win(); skippable = false; return; }      // 突然の暗転：出れば当たり
  if (!quick) s.get = await hecate(s);
  for (const id of s.yokoku) { await FX.need(Art.uses(id)); scene(id); flash(); S('chance'); if (ALL[id].r >= HOT) Show.rumble('w'); if (id === 'y_scope' && Scope.on([50, 40])) Scope.roam(900, [50, 44]).then(() => Scope.lock()); await wait(FX.dur(id, 1300)); Scope.off(); clearFx(); }
  setReel(0, s.digits[0]); S('tick'); await wait(quick ? 120 : 300);
  setReel(2, s.digits[2]); S('tick'); if (s.reach) ['r0', 'r2'].forEach(i => $(i).classList.add('tenpai')); await wait(quick ? 120 : 300);
  if (s.reach && s.reach !== 'r_normal') {
    S('reach'); over('x_reach'); await wait(FX.dur('x_reach', 700)); if (s.reach === 'r_check6') openUra();
    const r = ALL[s.reach].r, sure = s.pf || s.get || s.lamp === 'l_rb', vb = !sure && r < 1 && vibeHit(s.hit), v = sure || vb ? 1 : Rate.pick(r, s.hit, vrnd, 1 - (1 - RATE.reach[ALL[s.reach].only ? 1 : 0]) * (1 - RATE.black)), lever = !!ALL[s.reach].only || v >= HOT;      // v＝その回転の命中率（rate.js）。レバーになるのは、v が70%以上か、LT直結のリーチ
    FX.burst('fx_beam_wipe', speed()); FX.burst(r >= .5 ? 'fx_lines_warm' : 'fx_lines_purple', speed()); if (r >= .5) aura('sb'); else if (!auraNow) aura('reach');
    const rest = await Show.film(s.reach, FX.dur(s.reach, 2700)), g = gauge(); if (g) g.run(v * 100, rest);      // 弾ゲージは、その回転の命中率
    await wait(rest); aura('hot', v >= .5); if (vb) await vibe(); if (Scope.ready() && Rate.drop(v, vrnd)) { flash('soft'); Scope.on([60, 28]); await Scope.roam(700, [56, 30]); Scope.lock(); }      // スコープが落ちたらチャンスアップ
    $('lcd').classList.add('hot'); await tx('fin'); if (v >= HOT) Show.rumble(v >= 1 ? 'r' : 'w', 1200); await waitPush(lever); $('lcd').classList.remove('hot'); ura = null; clearInterval(rollT);
    // 押した瞬間に結果を出す。間に何もはさまない
    if (s.hit) await Show.win(); else await Show.miss(Math.max(r, v) >= .5 ? 2 : 1, () => { clearFx(); $('lcd').classList.remove('small'); [0, 1, 2].forEach(i => setReel(i, s.digits[i])); aura(); });
    skippable = false; return;
  } else if (s.reach) { S('reach'); await wait(1400); }
  skippable = false; clearInterval(rollT); setReel(1, s.digits[1]);
  if (s.hit) await Show.win();
  else if (s.reach) { S('pushNg'); await wait(700); } else S('tick');
}

// ---- BULLET JUDGE（役物。yaku.js） ----
//   JUDGE の結果を見せる前に必ず同じ物を出す。結果は渡さない。液晶か PUSH を押すとロゴまで飛ばせる
//   音は動き出し（onStart）で着地に予約し、録音が無い時だけ着地（onImpact）で合成音を鳴らす。揺れと光は着地の瞬間
async function bulletJudge() {
  const booked = {};
  await Yaku.play({ rate: speed(),
    onStart(w, fall) { booked[w] = GS.fall(w === 'logo' ? 'yk_logo' : 'yk_ban', fall); buzz([0, Math.round(fall), w === 'gun' ? 80 : 160, 40, w === 'logo' ? 260 : 100]); },
    onImpact(w) { flash(); if (!booked[w]) S(w === 'logo' ? 'judge' : 'gashan'); },
    onBeat(k) { aura(k === 'p' ? 'zone' : k === 'r' ? 'hot' : 'reach'); SX('yk_beat_' + k, k === 'p' ? 'kyuin' : k === 'r' ? 'heart' : 'shot'); },
    onCue(n) { if (n === 'scope') Scope.on(Yaku.target()); else if (n === 'lock') Scope.lock(); else if (n === 'boom') { aura('hot'); Scope.fire(true); flash(); SX('yk_boom', 'crack'); } else if (n === 'wipe') SX('yk_wipe', 'slash'); else if (n !== 'red') { flash(); SX('yk_eye', 'slash'); } }
  });
  Scope.clear(); aura('reach');
}

// ---- 初当たり ----
async function bonus(s) {
  phase = 'BONUS'; aura('bonus'); draw(); await FX.need(2); G.hits++; const at = G.cur; G.cur = 0; purple = false; openLT = { at, kind: s.kind, total: 0, chain: 0, p0: s.pay };
  let kind = s.kind;
  if (kind === 'JUDGE') {
    scene('b_judge'); Show.winEnd(); S('judge'); await payout(s.pay, 0); await wait(500); const v = await judgeShow(!!s.next, s.pf || s.lamp === 'l_rb' || ALL[s.reach].only === 'lt');      // 先に「LT濃厚」が見えていたら 100%
    await judgeEnd(!!s.next, v);
  } else {
    const id = kind === 'EPILOGUE' ? 'b_epi' : kind === 'PHANTOM' ? 'b_phantom' : 'b_bob'; scene(id); Show.winEnd(); flash(); S('jingle'); await wait(FX.dur(id, 900)); await payout(s.pay, 0); await wait(500);
  }
  if (s.next) { Show.glow(); $('lcd').classList.add('lead'); scene('s_revive'); flash(); FX.shake($('cab'), 12); Show.rumble('rb', 1200); GS.play('gg'); await tx('gg'); await FX.need(3); Show.winEnd(); }                                   // LT突入が決まった時の「GG」
  clearFx(); const who = firstChar();
  if (s.next) await rush(s.next, s.pay, at, kind, who);
  else {
    Data.hist({ at, kind, total: s.pay, chain: 0, who, p0: s.pay }); G.phantom = M.drawPhantom(rnd, false);
    const w = M.hint('win', rnd, { phantom: G.phantom }); told('win', w); clearFx(); if (HINT.win.list[w][1] !== 'base') note(HINT.win.list[w][0]); trophy(trophyPick(), true);      // 止めずに、次の回転と重ねて見せる。「基本」の物は出さない（データ欄には残る）
    openLT = null; save(); }
}

// ---- LT（右打ち） ----
const coinHTML = (i) => FX.ok(COIN[i]) ? `<img src="${FX.img(COIN[i])}" alt="${HINT.coin.list[i][0]}">` : `<i style="background:${paint(HINT.coin.list[i][2])}"></i>`;
// 帯に1枚足す。白以外は弾んで入る。赤・黒・金（COIN_TOP から）は少し大きくして右の端に残し、白が流れても隠れないようにする
const COIN_TOP = 4;
function coinAdd(i) {
  const c = $('coins'); c.insertAdjacentHTML('beforeend', coinHTML(i)); const e = c.lastChild; if (i) e.classList.add('pop'); if (i >= COIN_TOP) e.classList.add('rare', 'c' + i);
  if (c.children.length > 14) (c.querySelector(':scope > :not(.rare)') || c.firstChild).remove();
}
// レアなコイン（赤・黒・金）は、帯の上で少し大きく見せてから帯へ入れる。流れは止めず、光も揺れも出さない
//   色ごとに、1回の LT で最初の1枚だけ。大きな演出が出ている間は、演出の後ろに隠れる（帯には残る）
function coinEnd() { const e = $('coinBig'); if (e) e.remove(); }
const coinSaw = new Set();
function coinShow(i) {
  if (!FX.ok(COIN[i])) return; coinEnd(); const top = i > 4, d = document.createElement('div'); d.id = 'coinBig'; d.className = top ? 'top c' + i : 'c' + i; d.innerHTML = `<img src="${FX.img(COIN[i])}" alt="${HINT.coin.list[i][0]}のコイン">`; $('lcd').appendChild(d);
  S('coin', 5);
  const im = d.firstChild, stay = (top ? 1100 : 700) / speed(), fly = 380 / speed();
  setTimeout(() => {
    if (!d.isConnected) return; const t = [...$('coins').querySelectorAll('.c' + i)].pop(), a = im.getBoundingClientRect(), b = t && t.getBoundingClientRect(); if (!b || !b.width) return d.remove();
    im.animate([{ transform: 'none' }, { transform: `translate(${b.left + b.width / 2 - a.left - a.width / 2}px,${b.top + b.height / 2 - a.top - a.height / 2}px) scale(${b.width / a.width})` }], { duration: fly, easing: 'cubic-bezier(.5,0,.8,.5)', fill: 'forwards' }); setTimeout(() => { d.remove(); t.classList.remove('pop'); void t.offsetWidth; t.classList.add('pop'); S('coin', 2); }, fly);
  }, stay);
}
const ALL_RES = PARTS[4].map(g => g[0]);                                   // リザルトの絵。並びは HINT.result と同じ
async function rush(mode, total, at, kind, who) {
  phase = 'RUSH'; entered = {}; G.lts++; const first = total; let chain = 1, add = 0, tops = 0, got = 0;                       // add＝今の上乗せ特化で乗せた合計
  const isZone = () => !SP.MODES[mode].hit;
  $('coins').innerHTML = ''; coinEnd(); coinSaw.clear(); let coins = Math.floor(total / 500);
  const pays = { [total]: 1 };                                             // 履歴用。出た玉数ごとの回数
  const runs = isZone() ? [{ m: mode, n: total }] : [];                     // リザルトの札：上乗せ特化1回ごとの合計。実機に合わせて、入る時の1500個も足す
  openLT.chain = 1; openLT.who = who; save();
  // 予選と FINALS は ltui.js の部品。絵が無い時と上乗せ特化は、右＝弾数パネルと弾3本、中央下＝モード名・獲得・連・コイン
  //   予選の札は、背景の絵（bg_bob_y）に同じ文字があるので、その絵が無い時だけ出す
  const hud = (n) => {
    const lt = LT.on(!isZone(), n, SP.MODES[mode].hit), inBg = mode === 'YOSEN' && FX.ok('bg_bob_y'), tag = mode === 'YOSEN' && !inBg && FX.ok('ui_stage_tag'), num = numHTML(3 - n, 'nc');
    $('rTag').innerHTML = tag ? `<img src="${FX.img('ui_stage_tag')}" alt="${NAME[mode]}">` : ''; $('rMode').textContent = tag || inBg ? '' : NAME[mode]; LT.kill(mode === 'YOSEN' ? chain : null);
    $('rLeft').innerHTML = isZone() || lt ? '' : (FX.ok('ui_cnt_panel') ? FX.plate('ui_cnt_panel', num) : `<span class="bare">残り ${num}</span>`) + ammo(3 - n);
    $('rAdd').innerHTML = isZone() ? '上乗せ ' + numHTML('+' + add) : ''; $('rTotal').innerHTML = numHTML(total); $('rChain').textContent = chain + '連';
    aura(isZone() ? 'zone' : mode === 'FINALS' ? 'finals' : 'rush');
  };
  S('rushStart'); FX.burst('fx_beam_wipe', speed()); FX.burst('fx_lines_purple', speed()); stage(STAGE[mode]); $('lcd').classList.add('rush'); hud(0); draw();
  const red = mode === 'YOSEN' ? M.hint('title', rnd) : 0; if (mode === 'YOSEN') { told('title', red); openUra(); }
  const o = over('x_rush'); if (o) { await wait(FX.dur('x_rush', 1300)); o.remove(); }
  await enter(mode, false, red); ura = null; if (!isZone()) await logo('tx_ready', 900, 'Are You Ready?');      // 最初の1発の前だけ
  for (;;) {
    const n = SP.MODES[mode].hit ? 3 : 1; let b = null, k = 0;
    for (; k < n; k++) {
      const f = forceShot.length ? forceShot.shift() : undefined; b = M.drawBullet(rnd, mode, k, f);       // 結果はここで決まる。スコープで先に見せるため、撃つ前に引く
      hud(k); if (!isZone()) { await reload(SP.MODES[mode].hit[k], k === n - 1); if (k === n - 1) await tx('fin'); await waitShot(3 - k); }                   // 上乗せ特化は撃つ操作なし。PUSH だけで次々に乗せる
      await playShot(b, mode, k, add); if (b.hit) break;
    }
    hud(Math.min(k + 1, 3));
    if (!b.hit) break;
    chain++; const zone = isZone(), big = b.pay === 1500, fall = isFall(b, mode), top = zone && b.next === 'END' && mode !== 'END' && TheEnd.ok();      // top＝ジ・エンド昇格。出玉を先に足してから、専用の演出に入る
    const paid = () => payout(b.pay, total, chain, zone ? 1 : 0, big || zone); if (top) await paid();
    const back0 = fall && mode === 'END' && TheEnd.ok(); if (mode === 'END' && zone) got += b.pay; if (back0) await TheEnd.over(got, total + b.pay); else if (fall) { aura(); await Show.fall(NAME[mode], b.pay, add + b.pay); } else if (!zone) { await logo('tx_right', 700, '右を狙え'); if (later) await bigDrop(later); } clearFx(); if (top) { await TheEnd.rise(b.pay, !tops++); got = b.pay; mode = 'END'; stage(STAGE.END); FX.burst('fx_beam_wipe', speed()); } else if (!fall) { S(big ? 'j3000' : 'stHit'); if (zone) await Show.up(b.pay, add + b.pay); else if (big) await Show.big(total, b.pay); else { flash(); FX.burst('fx_lines_warm', speed()); FX.shake($('cab'), 7); await wait(300); } }
    if (!top) await paid(); total += b.pay; pays[b.pay] = (pays[b.pay] || 0) + 1; if (zone) { add += b.pay; const r = runs[runs.length - 1]; r.n += b.pay; if (b.next === 'END') r.m = 'END'; } else if (!SP.MODES[b.next].hit) runs.push({ m: b.next, n: b.pay });
    const got500 = []; for (; coins < Math.floor(total / 500); coins++) { const i = M.hint('coin', rnd); told('coin', i); coinAdd(i); got500.push(i); }
    const cu = Math.max(...got500.filter(i => i >= COIN_TOP && !coinSaw.has(i))); if (cu > 0) { coinSaw.add(cu); coinShow(cu); }
    clearFx(); hud(0);
    if (b.next === 'FINALS' || b.next === 'YOSEN') add = 0;
    if (b.next !== mode) { const up = !fall && b.next !== 'FINALS' || mode === 'KIRITO', back = mode === 'DEATH' || mode === 'END'; mode = b.next; if (up) { flash(); S('fanfare'); } FX.burst('fx_beam_wipe', speed()); if (mode === 'END') GS.play('end'); if (mode === 'END') await cutin('bg_sp2', 1500); stage(STAGE[mode]); hud(0); if (isZone()) FX.burst('fx_lines_purple', speed()); else if (mode === 'FINALS') FX.burst('fx_lines_warm', speed()); if (!back0) await enter(mode, back); }      // ジ・エンドの終わりは、もう次の名前を見せてある
    else if (mode === 'FINALS') await logo('tx_cont', 800, 'BoB FINALS continues');      // FINALS のまま続く時
  }
  LT.off(); phase = 'RESULT'; aura(); flash('dark'); draw();
  const rs = forceHint && forceHint.result != null ? forceHint.result : M.hint('result', rnd, { mode }); told('result', rs, { mode }); await FX.need([ALL_RES[rs]]); scene(rs ? 'e_res' + (rs + 1) : 'e_result'); const tr = trophyPick(); forceHint = null;
  Data.hist({ at, kind, total, chain, who, p0: first, p: pays }); G.best = Math.max(G.best, total); G.chain = Math.max(G.chain, chain); G.phantom = M.drawPhantom(rnd, true); openLT = null; save(); draw();
  await Show.result(chain, total, runs); trophy(tr); await new Promise(res => { $('next').hidden = false; $('next').onclick = () => { $('next').hidden = true; res(); }; });
  clearFx(); aura(); $('lcd').classList.remove('rush'); stage('st_normal');
}
// 残りの弾：3発ぶん並べ、撃った弾は暗くする。絵が無ければ数字だけ
const ammo = (left) => FX.ok(BULLET) ? `<span class="ammo">${[0, 1, 2].map(i => `<img${i < left ? '' : ' class="off"'} src="${FX.img(BULLET)}" alt="">`).join('')}</span>` : '';
// 文字ロゴ（tx_*）を1枚出す。sub＝下に添える文字。絵が無ければ何もせず false を返し、間も増やさない
async function logo(n, ms, alt, sub = '') { if (!FX.ok(n)) return false; const d = fx(`<img src="${FX.img(n)}" alt="${alt}">${sub ? `<b>${sub}</b>` : ''}`, 'lg ' + n); await wait(ms * (rushAuto && /ready|cont/.test(n) ? .6 : 1)); d.remove(); return true; }
const VSLOGO = { KIRITO: 'lg_vs_kirito', DEATH: 'lg_vs_death', END: 'lg_vs_end' };
// モードに入った時：上乗せ特化は Phantom BREAK と相手の名前、FINALS は初めてが FINALS・特化から戻った時が continues のロゴ。絵が無い時と予選は今までの帯
let entered = {};                         // その LT で、題を見せた回数
async function enter(mode, back, red) {
  const zone = !SP.MODES[mode].hit;
  if (!(mode === 'FINALS' && back)) { const n = entered[mode] = (entered[mode] || 0) + 1; if (await Show.entry(mode, n > 1)) return; }      // 上位に上がった時は、専用の題を長めに見せる
  if (zone ? await logo('tx_pbreak', 1100, 'Phantom BREAK', FX.ok(VSLOGO[mode]) ? `<img class="vsl" src="${FX.img(VSLOGO[mode])}" alt="${NAME[mode]}">` : NAME[mode]) : mode === 'FINALS' && await logo(back ? 'tx_cont' : 'tx_finals', 1500, NAME.FINALS)) return;
  if (mode === 'YOSEN' && red && FX.ok('tx_yosen2')) { FX.burst('fx_lines_warm', speed()); FX.shake($('lcd'), 8); }      // 赤いタイトルの示唆：炎と一緒に、大きな「予選」の2文字だけを出す
  if (mode === 'YOSEN' && await logo(red ? 'tx_yosen2' : 'tx_yosen', 1600, red ? '予選（赤タイトル）' : 'BoB予選')) return;
  await banner(zone ? '上乗せ特化 ' + NAME[mode] : NAME[mode] + ' 突入', red ? 'red' : '');
}
async function banner(t, cls) { const d = fx(`<b>${t}</b>`, 'banner ' + (cls || '')); await wait(1100); d.remove(); }
let testRevive = false;
const OPEN_MS = 1700;                     // LT で、おまけの連打を待つ長さ
const REVIVE = 0.05;                       // 3発目の当たりを、外れたと見せてから復活で見せる割合（見せ方だけ）
// 上乗せ特化の終わり（転落）。1500個が続いている間が当たり、300個でモードが下がるのは外れ。1%の「300個で継続」は当たりの扱い
const isFall = (b, mode) => !SP.MODES[mode].hit && b.pay !== 1500 && b.next !== mode;
async function playShot(b, mode, k, add = 0) {
  $('lcd').classList.add('aori'); await shotBody(b, mode, k, add); LT.clear(); $('lcd').classList.remove('aori');      // 煽りの間は右の弾数パネルを隠し、弾10発ゲージを出す
}
async function shotBody(b, mode, k, add) {
  // v＝その回転の命中率（rate.js）。決まった結果に合わせて選ぶので、100% なら必ず当たる。上乗せ特化は「続くか」の率
  //   スコープ役物はふだん上にしまってあり、v が高いほど落ちやすい（チャンスアップ）。v が80%以上で落ちた時は、シノンも銃を構えて出る（W発動）
  const D = SP.MODES[mode], zone = !D.hit, on = zone ? !isFall(b, mode) : b.hit, p = zone ? D.tbl.reduce((a, [w, pay, nx]) => a + (pay === 1500 || nx === mode ? w : 0), 0) : D.hit[k];
  const pf = pfLT(b, mode), up = D.tbl.reduce((a, [w, pay, nx]) => a + (pay === 1500 && nx !== mode && !SP.MODES[nx].hit ? w : 0), 0) * RATE.pf;
  // 命中率を見せずに当てる分（暗転・押せないボタン）も「濃厚」に数え、残りの回転の%がずれないようにする
  const big0 = b.pay === 1500, all15 = D.tbl.reduce((a, [w, pay]) => a + (pay === 1500 ? w : 0), 0) / p, u0 = zone ? up / p : up, black = !zone && k < 2 && b.hit && vrnd() < RATE.blackLT && !pf && Show.canBlack(), dead = zone && on && big0 && vrnd() < RATE.dead && !pf;
  const sure = zone ? u0 + RATE.dead * (all15 - u0) : k < 2 ? 1 - (1 - u0) * (1 - RATE.blackLT) : u0, v = pf ? 1 : Rate.pick(p, on, vrnd, sure);
  if (dead) { scene('s_aim'); S('pushWait'); later = null; if (mode === 'END' && TheEnd.ok()) { clearFx(); TheEnd.VIEW.warn(0); } return Show.dead(); }
  if (mode === 'END' && TheEnd.ok()) return TheEnd.judge(v, on);
  const sco = !zone && Scope.ready() && Rate.drop(v, vrnd), both = sco && v >= .8;
  scene('s_aim'); if (!zone) LT.roll(); if (black) { S('pushWait'); await wait(420); rnd(); await Show.blackout(); clearFx(); aura(mode === 'FINALS' ? 'finals' : 'rush'); return hitShot(b, mode, k, false); }      // rnd() は、下の1回と数をそろえるため
  if (pf) await pflash(); S('pushWait');
  if (sco) { flash('soft'); FX.shake($('lcd'), 8); if (both) { Show.aim(); Scope.on(Yaku.target()); } else { Scope.on([44, 34]); Scope.roam(1100, k === 2 ? [44, 28] : null); } }
  if (zone) await openRate(v, 2000, shown(gauge(true)));
  else { const pc = LT.pct(), g = gauge(); if (g) g.el.classList.add('lt'); await openRate(v, OPEN_MS, shown(g, (x) => { if (pc) pc.set(x); LT.unit('spin'); })); rnd(); }      // この rnd() は前の版の名残。抜くと抽選の並びが変わるので残す
  if (v >= 1) { aura('rb', true); Show.rumble('r', 1000); } else if (v >= HOT) aura('hot', true);      // ラッシュ中は、震えたら必ず当たり（100%の時だけ）。70〜90%は赤い枠とレバーだけ
  if (k === 2) await tx('go'); if (sco) Scope.lock(); if (!zone && k === 2) { await wait(v >= HOT ? 450 : 150); await waitPush(v >= HOT, rushAuto ? AUTO_GO : 0); } else if (!zone && v >= HOT) { await wait(450); await waitPush(true, rushAuto ? AUTO_GO : 0); } else await wait(zone && v >= HOT ? 700 : sco ? 300 : 150);      // 「撃ち抜け」は最後の弾だけ。3発目は必ずボタンで決着（押すまで待つ。LTオートの間は AUTO_GO で進む）。引くのは激アツだけ
  const back = !zone && k === 2 && b.hit && rnd() < REVIVE, rev = back && v < 1 || testRevive && !zone && k === 2 && b.hit, hole = Scope.at; Scope.fire(b.hit && !rev);
  S('shot'); LT.unit('fire'); FX.burst(zone ? 'fx_flare_purple' : 'fx_flare_red', speed()); await wait(50);
  // 外れ：1・2発目は割れた跡、3発目は画面が全部割れて暗くなる。復活する時も、暗くなる所まで同じにする
  const lost = () => Show.miss(2, () => { clearFx(); fx('', 'full blk'); }).then(() => wait(700));
  // 復活（まれ）：割れて「終了」の画面まで見せてから、ひっくり返す。途中までは本当の終わりと同じ
  if (zone && on && big0 && v < 1 && vrnd() < RATE.zoneRev) { await Show.miss(2, () => { clearFx(); fx('', 'full blk'); }); clearFx(); aura(); await Show.fall(NAME[mode], 300, add + 300, 950); await Show.revive(800); later = null; return TheEnd.drop(700); }
  if (isFall(b, mode)) { await Show.miss(2, () => { clearFx(); fx('', 'full blk'); }); return clearFx(); }      // 上乗せ特化で外した：割れて暗くなる。当たりの光は出さない
  if (!b.hit) { LT.stop(null); if (k === 2) await lost(); else await Show.hole(sco ? hole : null); clearFx(); return; }
  if (rev) { LT.stop(null); await lost(); scene('s_revive'); aura('rb', true); Show.rumble('rb', 1100); flash(); FX.burst('fx_pfla', speed()); FX.shake($('cab'), 14); S('puchun'); openUra(); await wait(FX.dur('s_revive', 1200)); ura = null; }
  if (zone) { later = null; return TheEnd.drop(700); }      // 上乗せ特化で続いた：押した瞬間に役物と虹
  return hitShot(b, mode, k, rev);
}
// LT で当たった瞬間。小図柄は左右を先に止めてテンパイ、少し遅れて真ん中がそろう。1500個は、次の4つのどれか
//   奇数・7のテンパイでそのまま ／ 偶数テンパイの途中で RELOAD ／ 300個でそろってから「右を狙え」のあとにスコープ（later） ／ 奇数のままスコープが落ちる
async function hitShot(b, mode, k, rev) {
  const big = b.pay === 1500, low = { ...b, pay: 300 }, rl = big && vrnd() < RATE.reload, promo = big && !rl && vrnd() < RATE.promo, odd = big && !rl && !promo;
  LT.tenpai(odd ? b : low); if (k === 2 && !rev) { await TheEnd.drop(900); Show.winEnd(); aura(mode === 'FINALS' ? 'finals' : 'rush'); if (!odd) Scope.rattle(1300); }      // 3発目の当たり：押した瞬間に虹と役物
  else { scene('s_hit'); flash(); FX.burst('fx_flare_green', speed()); FX.shake($('cab'), 10); S('pushOk'); buzz([120, 40, 160]); if (!odd) Scope.rattle(1300); await wait(FX.dur('s_hit', 450)); clearFx(); }
  later = null; if (rl) { await LT.reload(b); LT.stop(b); return bigNum(b); } LT.stop(odd ? b : low); if (!big) return; if (promo) later = b; else await bigDrop(b);
}
// LT で当てたあと：上のスコープが落ちたら1500個。1500個の一部（later）は、300個の図柄で止まり、「右を狙え」のあとに落ちて昇格する
//   その間、上のスコープが揺れる。300個の時も同じように揺れるだけで、待ち時間は足さない
let later = null;
async function bigDrop(b) {
  later = null; if (!await Scope.slam([46, 34])) return LT.stop(b);
  LT.stop(b); await bigNum(b);
}
// 1500個が決まった瞬間
async function bigNum(b) {
  aura('rb', true); flash(); Show.rumble('rb', 1000); FX.burst('fx_pfla', speed()); const d = fx(`<span>${numHTML(b.pay)}</span>`, 'say num got'); S('fanfare'); FX.shake($('cab'), 14, 460); buzz([260]); await wait(1200); d.remove();      // 文字の説明はしない。取れた数だけを大きく出す
}

// ---- オート ----
//   速さはリゼロ・リコリコ・グール999 と同じ：1タップ0.11秒、長押しは60msごとに1回転、
//   当りオートは36msごとに14回転。弱い演出（白・青ランプ、ノーマルリーチなど）のハズレは、連続で回す時は見せない
const TAP_MS = 110, HOLD_DELAY = 260, AUTO = { HOLD: [60, 1], HIT: [36, 14] };
let autoT = null, autoN = 0;
function startAuto(m) { if (!isIdle()) return; if (autoMode) stopAuto(); autoMode = m; omiSaw.clear(); draw(); runAuto(); }
function stopAuto() { autoMode = null; clearInterval(autoT); settle(); save(); draw(); }
function runAuto() {
  clearInterval(autoT); roll([0, 1, 2]);
  autoT = setInterval(() => {
    if (!autoMode || !isIdle()) return;
    for (let i = 0; i < AUTO[autoMode][1]; i++) { const s = take(); if (s.hit || (autoMode !== 'HIT' && isShow(s))) { clearInterval(autoT); if (autoMode === 'HIT') omiBack(); present(s); return; } if (autoMode === 'HIT') omiAuto(); }
    if (++autoN % 15) drawCnt(); else draw();
  }, AUTO[autoMode][0]);
}

// ---- 画面の数字 ----
function drawCnt() { drawOmi(); $('cnt').textContent = G.cur; $('dCur').textContent = fmt(G.cur); $('cntBox').classList.toggle('purple', purple); }
function draw() {
  document.body.dataset.phase = phase; document.body.classList.toggle('testing', testMode); drawOmi();
  $('cnt').textContent = G.cur; $('cntBox').classList.toggle('purple', purple);
  $('dCur').textContent = fmt(G.cur); $('dTot').textContent = `総 ${fmt(Data.today().spins)}`; Data.draw();
  drawCtl(!!shotDone);
}
function drawCtl(shot) {
  const r = phase === 'RUSH', h = $('handle'); h.innerHTML = r ? '弾丸を撃つ' : 'ハンドル<small>タップ・長押し</small>'; h.classList.toggle('shot', !!shot); h.disabled = phase === 'BONUS' || phase === 'RESULT' || (r && !shot);
  $('aHit').hidden = r; $('aRush').hidden = !r; $('aHit').innerHTML = '当りオート' + (autoMode === 'HIT' ? '<small>押すと停止</small>' : ''); $('aRush').innerHTML = 'LTオート' + (rushAuto ? '<small>押すと停止</small>' : ''); $('aRush').classList.toggle('on', rushAuto);
  $('aHit').classList.toggle('on', autoMode === 'HIT');
  $('aHit').disabled = phase !== 'NORMAL';
}
// 差玉グラフ。目盛り・0の点線・線の色分け（黄＝プラス、赤＝マイナス）は、ほかの3台と同じ描き方
function drawGraph() {
  const c = $('graph'); if (!c) return; const w = c.clientWidth, h = c.clientHeight, k = Math.min(devicePixelRatio || 1, 2); if (w < 20) return;
  const W = Math.round(w * k), H = Math.round(h * k); if (c.width !== W) c.width = W; if (c.height !== H) c.height = H;
  const Z = G.pts0 || 0, cur = Math.round(profit() - Z), pts = G.pts.map(p => p - Z); if (pts[pts.length - 1] !== cur) pts.push(cur);
  const all = pts.concat((G.top || []).map(p => p - Z)), peak = Math.max(0, ...all), bottom = Math.min(0, ...all);
  const pL = 40, pR = 8, pT = 10, pB = 10, cw = w - pL - pR, ch = h - pT - pB, span = Math.max(5000, peak - bottom), yMin = bottom - span * .12, yMax = peak + span * .12;
  const toX = (i) => pL + i / Math.max(1, pts.length - 1) * cw, toY = (v) => pT + (yMax - v) / (yMax - yMin) * ch;
  const x = c.getContext('2d'); x.setTransform(k, 0, 0, k, 0, 0); x.clearRect(0, 0, w, h); x.font = '9px system-ui,sans-serif'; x.textAlign = 'right'; x.lineWidth = 1;
  [yMax, 0, yMin].forEach(v => { const y = toY(v), n = Math.round(v / 100) / 10; x.strokeStyle = 'rgba(255,220,180,.12)'; x.beginPath(); x.moveTo(pL, y); x.lineTo(w - pR, y); x.stroke(); x.fillStyle = '#c9b8a0'; x.fillText(v === 0 ? '0' : `${n > 0 ? '+' : ''}${n}k`, pL - 4, y + 3); });
  x.strokeStyle = 'rgba(255,255,255,.45)'; x.setLineDash([4, 3]); x.beginPath(); x.moveTo(pL, toY(0)); x.lineTo(w - pR, toY(0)); x.stroke(); x.setLineDash([]); x.lineWidth = 2;
  for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i]; x.strokeStyle = a >= 0 && b >= 0 ? '#facc15' : a < 0 && b < 0 ? '#f43f5e' : '#fb923c'; x.beginPath(); x.moveTo(toX(i - 1), toY(a)); x.lineTo(toX(i), toY(b)); x.stroke(); }
  x.fillStyle = cur >= 0 ? '#fef08a' : '#fda4af'; x.beginPath(); x.arc(toX(pts.length - 1), toY(cur), 3, 0, Math.PI * 2); x.fill();
  const t = $('gTop'); t.textContent = `${cur > 0 ? '+' : ''}${fmt(cur)}発`; t.style.color = cur > 0 ? '#3ee69a' : cur < 0 ? '#ff6b8a' : '#fff';
}

// ---- 保存（このブラウザの中だけ。テスト中は一切書かない） ----
const KEY = 'saopb:save';
function save() { if (testMode) return; try { localStorage.setItem(KEY, JSON.stringify({ v: 1, G, set: M.setting, secret, autoPush, open: openLT })); } catch (e) {} }
const today = () => new Date().toLocaleDateString('sv');
// 電源ON。同じ設定なら据え置き（モードは引き継ぐ）、違う設定ならラムクリア（PHANTOMモードから）
function boot(set, clear) { Data.close(); const ch = !!clear || set !== M.setting; if (ch) { M = SaoSpec.make(set); G.phantom = true; purple = false; } G.power = 0; G.changed = ch; G.first = false; G.day = today(); G.hints = {}; Data.begin(); }
function load() {
  let d = null; try { d = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
  if (!d || d.v !== 1 || !d.G) return;
  G = Object.assign(zero(), d.G); if (SaoSpec.SETTINGS[d.set]) M = SaoSpec.make(d.set); autoPush = +d.autoPush || 0; secret = !!d.secret;
  newDay();
  const o = d.open; if (o && !o.total && o.p0) { o.total = o.p0; G.balls += Math.round(o.p0 * SP.NET); }      // 最初の払い出しの前に閉じた：その分だけは渡す
  if (!o || !o.total) return;
  Data.hist(Object.assign(o, { cut: 1 })); if (o.chain) { G.best = Math.max(G.best, o.total); G.chain = Math.max(G.chain, o.chain); }
  G.phantom = false; save();
}
let wipeT = 0;
function wipe() {
  if (testMode || !isIdle()) return toast('テストを終えて、回転が止まってから押してください');
  if (Date.now() - wipeT > 4000) { wipeT = Date.now(); return toast('もう一度押すと、記録を全部消します'); }
  wipeT = 0; stopAuto(); G = zero(); Data.begin(); omiEnd(); G.day = today(); purple = false; costAcc = 0; save(); draw(); toast('記録を消しました');
}

// ---- 設定・テスト ----
function toast(t) { const e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 2200); }
function setTest(on) {
  if (!isIdle()) return toast('当たりが終わってから切り替えてください');
  if (on === testMode) return; stopAuto();
  if (on) { save(); snap = JSON.stringify({ G, set: M.setting, secret }); G.pts = [Math.round(profit())]; } else { const o = JSON.parse(snap); G = o.G; secret = o.secret; forceHint = null; ura = null; M = SaoSpec.make(o.set); forceSpin = null; forceShot = []; testSpeed = 1; purple = false; }
  testMode = on; omiEnd(); drawSet(); draw();
}
const tries = (fn, ok) => { for (let i = 0; i < 1e6; i++) { const s = fn(); if (ok(s)) return s; } return fn(); };
let want = '', lastT = null;                                                    // want＝リーチ・予告の結果の指定、lastT＝「もう一度」で出す物
const TEST = [
  ['当たりの種類', [
    ['BoB JUDGE 成功', () => { forceSpin = () => tries(() => M.drawNormal(rnd, false, 'lt'), s => s.kind === 'JUDGE'); }], ['BoB JUDGE 失敗', () => { forceSpin = () => M.drawNormal(rnd, false, 'ng'); }],
    ['BoB BONUS 450個', () => { forceSpin = () => M.drawNormal(rnd, false, 'mid'); }], ['PHANTOM BONUS', () => { forceSpin = () => M.drawNormal(rnd, true, 'mid'); }], ['EPILOGUE BONUS', () => { forceSpin = () => M.drawNormal(rnd, false, 'big'); }]]],
  ['LTの流れ（当たりから続けて出す）', [
    ['3発とも外れて終わる', () => plan('YOSEN', ['miss', 'miss', 'miss'])], ['3発目で当たる', () => plan('YOSEN', ['miss', 'miss', 2])], ['VSキリトから FINALS へ', () => plan('YOSEN', [0, 0, 2])],
    ['VSデス・ガンへ', () => plan('FINALS', [0, 1])], ['ジ・エンドへ', () => plan('FINALS', [0, 0, 0])]]],
  ['設定示唆', HINT.result.list.map(([n], i) => ['リザルト：' + n, () => { plan('YOSEN', ['miss', 'miss', 'miss']); forceHint = { result: i, trophy: 0 }; }])
    .concat(HINT.trophy.list.slice(1).map(([n], i) => ['トロフィー：' + n, () => { plan('YOSEN', ['miss', 'miss', 'miss']); forceHint = { trophy: i + 1 }; }]))
    .concat([['33回転目のランプ', () => { G.power = 32; }], ['おみくじ', () => { G.omi = 2500; }]])],
  ['リーチ（当たりとハズレは半々）', SaoSpec.REACH.filter(e => e.sp && !e.only).map(e => [e.name, () => reachTest(e.id)]).concat([['紅の記憶', () => reachTest('r_crimson')], ['BoBエントリーリーチ', () => reachTest('r_entry')]])],
  ['予告', SaoSpec.YOKOKU.map(e => [e.name, () => { forceSpin = () => { const u = rnd() < .5 ? 'hit' : 'miss', s = M.drawNormal(rnd, false, want || u); if (!s.yokoku.includes(e.id)) s.yokoku.push(e.id); return s; }; }])],
  ['ボタンと役物の動き（回転しない）', [...CUTEST, ['BULLET JUDGE（役物演出）', () => demo(async () => { await FX.need(2); await bulletJudge(); })], ['ボタン可動（先バレ）', () => demo(async () => { aura('sb'); S('holdUp', 'red'); await wait(2500); })], ['ボタンの色（青・紫・赤・金・虹）', () => demo(async () => { for (const a of ['reach', 'sb', 'hot', 'bonus', 'rb']) { aura(a, a === 'sb'); await wait(1300); } })], ['レバー変形', () => demo(async () => { aura('hot', true); await wait(400); await waitPush(true); await wait(500); })]], true]
];
async function demo(fn) { stopAuto(); spinning = true; draw(); await FX.need(2); await fn(); clearFx(); Scope.clear(); Show.winEnd(); $('lcd').classList.remove('small'); aura(); phase = 'NORMAL'; spinning = false; settle(); draw(); }
// LT を、当たりの場面を飛ばしてすぐ始める。shots を撃ち終わったら、3発外れて終わる
const ltNow = (mode, shots) => demo(async () => { forceShot = [...shots, 'miss', 'miss', 'miss']; openLT = { at: 0, kind: 'BOB', total: 300, chain: 0 }; await FX.need(3); await rush(mode, 300, 0, 'BOB'); forceShot = []; });
// 決着の瞬間だけを出す。id のリーチの絵で、ボタン（lever ならレバー）から結果まで
const kime = (id, lever, hit) => demo(async () => {
  await FX.need(Art.uses(id)); lastD = hit ? [7, 7, 7] : [7, 6, 7]; setReel(0, lastD[0]); setReel(2, lastD[2]); roll([1]); aura('reach'); await wait(await Show.film(id, 1300)); aura('hot', lever); await tx('fin'); if (lever) Show.rumble('w', 1200); await waitPush(lever); clearInterval(rollT);
  if (hit) await Show.win(); else await Show.miss(lever ? 2 : 1, () => { clearFx(); $('lcd').classList.remove('small'); setReel(1, lastD[1]); aura(); }); await wait(500);
});
TEST.push(
  ['★ 決着の瞬間（すぐ見られる）', [['当たり：PUSH', () => kime('r_cowboy', false, true)], ['当たり：レバーを引き切る', () => kime('r_truth', true, true)], ['ハズレ：PUSH', () => kime('r_cowboy', false, false)], ['ハズレ：激熱レバー', () => kime('r_truth', true, false)],
    ['レバブル 白（激アツ）', () => demo(async () => { Show.rumble('w'); await wait(1300); })], ['レバブル 赤（当たり濃厚）', () => demo(async () => { Show.rumble('r', 1500); await wait(1900); })], ['レバブル 虹', () => demo(async () => { Show.rumble('rb', 1500); await wait(1900); })], ['おまけの連打（押さなくても進む）', () => demo(async () => { await openRate(.6, 3000, shown(gauge(true))); await wait(500); })]], true, 1],
  ['★ LTの1発（すぐ始まる）', [['1発目で300個', () => ltNow('YOSEN', [2])], ['1発目で1500個', () => ltNow('YOSEN', [1])], ['3発とも外れる', () => ltNow('YOSEN', [])], ['3発目で復活', () => { testRevive = true; ltNow('YOSEN', ['miss', 'miss', 1]).then(() => { testRevive = false; }); }], ['VSキリト：1500継続 → 300で転落', () => ltNow('YOSEN', [0, 0, 2])], ['VSデス・ガン → ジ・エンド', () => ltNow('FINALS', [0, 0, 2, 2])], ['3発目のボタン：当たり', () => ltNow('YOSEN', ['miss', 'miss', 2])], ['3発目のボタン：外れ', () => ltNow('YOSEN', ['miss', 'miss', 'miss'])]], true, 1],
  ['★ リザルト（すぐ見られる）', [['上乗せなし', [], 3, 900], ['上乗せ2回', [['KIRITO', 1800], ['DEATH', 4800]], 13, 11100], ['& MORE', [['KIRITO', 4800], ['DEATH', 7800], ['DEATH', 4800], ['END', 12300], ['DEATH', 1800], ['DEATH', 1800], ['DEATH', 3300], ['END', 9300]], 72, 77130]].map(([n, r, c, t], i) => [n, () => demo(async () => {
    const p = ['res_01_sk1', 'res_03_sinon', 'res_02_sk2'][i]; await FX.need([p]); phase = 'RESULT'; draw(); $('lcd').classList.add('rush'); flash('dark'); scene(['e_result', 'e_res3', 'e_res2'][i]); await Show.result(c, t, r.map(([m, n]) => ({ m, n }))); await wait(2500); $('lcd').classList.remove('rush');
  })]), true, 1],
  ['★ スコープ役物（すぐ見られる）', [...[['狙って命中（弾が刺さる）', true], ['狙って外れ', false]].map(([n, hit]) => [n, () => demo(async () => { await FX.need(3); stage('st_yosen'); Scope.on([44, 34]); await Scope.roam(1300); Scope.lock(); await waitPush(); const p = Scope.at; Scope.fire(hit); S('shot'); if (hit) { flash(); winFx(); FX.shake($('cab'), 11); await wait(1400); } else await Show.hole(p); stage('st_normal'); })]), ['JUDGE の装填と秒読み', () => demo(async () => { phase = 'BONUS'; draw(); await judgeShow(true); await Show.win(false); })]], true, 1],
  ['★ 命中率とスコープ（すぐ見られる）', [...[['命中率 100%', 1, true], ['命中率 80%（W発動）で外れ', .8, false], ['命中率 30%で外れ', .3, false]].map(([n, v, hit]) => [n, () => rateTest(v, hit ? 2 : 'miss')]), ['300個から昇格して1500個', () => rateTest(.6, 1, 1)], ['スコープが落ちて1500個', () => rateTest(.6, 1, 0)], ['昇格しないで300個', () => rateTest(.5, 2)]], true, 1],
  ['★ 上位に上がった時の題', [['VSキリト', 'KIRITO'], ['VSデス・ガン', 'DEATH'], ['BoB FINALS', 'FINALS']].flatMap(([n, m]) => [[n, () => endTest(() => Show.entry(m), STAGE[m])], [n + '（同じLTで2回目から）', () => endTest(() => Show.entry(m, true), STAGE[m])]]), true, 1],
  ['★ ジ・エンド（最上位の上乗せ特化）', [['昇格〜継続ジャッジ（通し）', () => { TheEnd.force([false, true]); return ltNow('DEATH', [0, 0, 0, 2, 3]).finally(() => TheEnd.force([])); }], ['昇格だけ', () => endTest(() => TheEnd.rise())], ['昇格（同じLTで2回目から）', () => endTest(() => TheEnd.rise(1500, false))],
    ...[['継続（赤）', .4, true, false], ['継続（金）', .8, true, false], ['継続（100%・震える）', 1, true, false], ['外れたと見せて復活', .4, true, true], ['外れ → VSデス・ガンへ', .3, false, false]].map(([n, v, on, rev]) => [n, () => endTest(async () => { TheEnd.force([rev]); await TheEnd.judge(v, on); TheEnd.force([]); if (on) await Show.up(1500, 4500); else await TheEnd.over(3300, 12300); })])], true, 1],
  ['★ 突発と逆転（すぐ見られる）', [
    ['押せないボタン（VSキリト）', () => withRate({ dead: 1 }, () => ltNow('KIRITO', [0, 2]))], ['押せないボタン（ジ・エンド）', () => withRate({ dead: 1 }, () => ltNow('END', [0, 2, 3]))],
    ['突然の暗転（通常時）', () => demo(async () => { lastD = [7, 7, 7]; roll([0, 1, 2]); await wait(700); await Show.blackout(); await Show.win(); })], ['突然の暗転（LT）', () => withRate({ blackLT: 1 }, () => ltNow('YOSEN', [2]))],
    ['RELOAD：偶数 → 奇数（1500個）', () => withRate({ reload: 1 }, () => ltNow('YOSEN', [1]))], ['RELOAD：偶数 → 7（特化へ）', () => withRate({ reload: 1 }, () => ltNow('YOSEN', [0, 2]))], ['奇数テンパイ（1500個）', () => withRate({ reload: 0, promo: 0 }, () => ltNow('YOSEN', [1]))],
    ['BoB JUDGE：失敗から復活', () => withRate({ judgeRev: 1 }, () => demo(async () => { phase = 'BONUS'; draw(); await judgeEnd(true, .4); }))], ['上乗せ特化：終了から復活', () => withRate({ zoneRev: 1, dead: 0 }, () => ltNow('KIRITO', [0, 2]), .4)],
    ['回転数が紫（PHANTOMモード）', () => demo(async () => { const p = purple; purple = false; drawCnt(); await wait(700); purple = true; drawCnt(); await wait(3500); purple = p; drawCnt(); })]], true, 1],
  ['★ おみくじとコイン', [...HINT.omi.list.map(([n], i) => ['おみくじ：' + n, () => { omiEnd(); omiQ = [i]; omiShow(); }]),
    ['オート中に並ぶ → 止めた時', () => { omiEnd(); const l = [0, 1, 2, 8, 3], step = () => { if (l.length) { const i = l.shift(); omiQ.push(i); omiRow.push(i); drawRow(); setTimeout(step, 450); } else omiShow(); }; step(); }],
    ...[['赤', 4], ['黒', 5], ['金', 6]].map(([n, i]) => ['コイン：' + n, () => endTest(async () => { $('coins').innerHTML = ''; $('rMode').textContent = NAME.KIRITO; $('rTotal').innerHTML = numHTML(4500); $('rChain').textContent = '5連'; $('rAdd').innerHTML = ''; [0, 0, 1, 0, 3, 0].forEach(coinAdd); await wait(500); coinAdd(i); coinShow(i); await wait(2200); $('coins').innerHTML = ''; }, 'st_kirito')])], true, 1]
);
// 割合を一時的に変えて見る。命中率も決めたい時は v
function withRate(o, fn, v) { const was = {}, pick0 = Rate.pick; for (const k in o) { was[k] = RATE[k]; RATE[k] = o[k]; } for (const k of ['black', 'blackLT', 'dead', 'zoneRev']) if (!(k in o)) { was[k] = RATE[k]; RATE[k] = 0; } if (v) Rate.pick = () => v; return fn().finally(() => { Object.assign(RATE, was); Rate.pick = pick0; }); }
// ジ・エンドの場面だけを見る
const endTest = (fn, st = 'st_end') => demo(async () => { await FX.need(3, 9000); phase = 'RUSH'; $('lcd').classList.add('rush'); draw(); stage(st); aura('zone'); await fn(); await wait(700); clearFx(); $('lcd').classList.remove('rush'); stage('st_normal'); });
// 命中率と昇格を決めて、LT の1発目を見る。u＝昇格させるか
function rateTest(v, shot, u) { const o = Rate.pick, p = RATE.promo; let n = 0; Rate.pick = (...a) => n++ ? o(...a) : v; if (u != null) RATE.promo = u; return ltNow('YOSEN', [shot]).finally(() => { Rate.pick = o; RATE.promo = p; }); }
function plan(to, shots) { forceSpin = () => tries(() => M.drawNormal(rnd, to === 'FINALS', to === 'FINALS' ? 'mid' : 'lt'), s => s.kind !== 'JUDGE'); forceShot = shots.slice(); }
function reachTest(id) { const only = ALL[id].only, u = rnd() < .5, w = ALL[id].r >= 1 || (want ? want === 'hit' : u); forceSpin = () => { const s = M.drawNormal(rnd, false, w ? (only ? 'lt' : 'hit') : 'miss'); if (s.reach === 'r_trauma') return s; s.reach = id; if (!w) { const a = s.digits[0]; s.digits = [a, a % 8 + 1, a]; } return s; }; }
// おまかせの割合（%）。並びは設定 1・2・4・5・6。イベント日（ゾロ目の日・7のつく日・2月18日の周年。ホールと同じ）は、高い設定が少し入りやすい
//   おまかせの間は、毎朝その日の割合で引き直す。同じ設定になった日は据え置き
const DIST = { 'ふつうの日': [30, 22, 23, 15, 10], 'イベント日': [15, 15, 25, 25, 20], 'お正月・周年': [5, 10, 25, 30, 30] }, SETS5 = [1, 2, 4, 5, 6];
const eventOf = (day) => { const [, m, d] = String(day).split('-').map(Number); return m === 2 && d === 18 ? '周年' : m === d || d === 11 || d === 22 ? 'ゾロ目の日' : d % 10 === 7 ? '7のつく日' : ''; };
const distOf = (day) => DIST[/-(01-01|02-18)$/.test(day) ? 'お正月・周年' : eventOf(day) ? 'イベント日' : 'ふつうの日'];
function drawSetting(day) { const w = distOf(day); let r = rnd() * 100; for (let i = 0; i < 5; i++) if ((r -= w[i]) < 0) return SETS5[i]; return 1; }
function newDay() { if (testMode || G.day === today()) return false; boot(secret ? drawSetting(today()) : M.setting); save(); return true; }
function setMachine(v) {
  if (autoMode) stopAuto(); secret = v === 'x';
  if (secret) v = drawSetting(today());
  boot(+v, true); save(); drawSet(); draw(); toast(secret ? '設定を隠して始めます' : `設定${v}で始めます`);
}
function drawSet() {
  document.querySelectorAll('[data-auto]').forEach(b => b.classList.toggle('on', +b.dataset.auto === autoPush)); document.querySelectorAll('[data-sp]').forEach(b => b.classList.toggle('on', +b.dataset.sp === testSpeed));
  document.querySelectorAll('[data-setting]').forEach(b => b.classList.toggle('on', secret ? b.dataset.setting === 'x' : +b.dataset.setting === M.setting)); $('ans').hidden = !secret;
  $('tOn').textContent = testMode ? 'テストモードを終わる' : 'テストモードにする'; $('tBody').hidden = !testMode; $('mute').textContent = LySound.muted ? '音を出す' : '音を消す'; $('vol').value = LySound.volume;
  $('lcdSz').textContent = `筐体 ${$('cab').clientWidth}×${$('cab').clientHeight}、液晶 ${$('lcd').clientWidth}×${$('lcd').clientHeight}`;
  $('distT').innerHTML = `<tr><th></th>${SETS5.map(x => `<th>設定${x}</th>`).join('')}</tr>` + Object.entries(DIST).map(([n, w]) => `<tr class="${w === distOf(G.day) ? 'me' : ''}"><td>${n}</td>${w.map(x => `<td>${x}%</td>`).join('')}</tr>`).join('');
  const T = M.THEORY, S1 = M.S; $('setInfo').textContent = secret ? `設定は隠しています。${eventOf(G.day) ? `今日は${eventOf(G.day)}。高い設定が少し入りやすい日です。` : '毎朝、設定を引き直します。'}` : `当たり 1/${(1 / T.P).toFixed(1)}、LTに入る割合 ${(T.LT * 100).toFixed(1)}%、ボーダー 約${T.BORDER.toFixed(1)}回転（計算）`;
}
function drawHow() {
  const T = M.THEORY, row = (a, b) => `<tr><th>${a}</th><td>${b}</td></tr>`, p = (v) => (v * 100).toFixed(1) + '%';
  $('specT').innerHTML = row('当たり', secret ? '設定をおまかせ中（1/229.9〜1/189.8）' : `1/${(1 / T.P).toFixed(1)}（設定${M.setting}）`) + row('LTに入る割合', secret ? '50.0%〜57.5%' : p(T.LT)) + row('BoB予選', `3発（1/2.5、1/2.5、1/6.0）継続 約${p(T.KEEP_YOSEN)}`) + row('BoB FINALS', `3発（1/1.9、1/1.9、1/6.0）継続 約${p(T.KEEP_FINALS)}`) + row('上乗せ特化', '継続61%（1500個で継続60%、300個で継続1%）。終わる時も300個') + row('上乗せの場所', 'FINALS の手前の VSキリト、FINALS の途中の VSデス・ガン、その上のジ・エンド') + row('P-フラ', '通常時はLT濃厚、LT中は上乗せ特化への昇格 濃厚') + row('ボタンの震え（レバブル）', '白は信頼度70%以上、赤は当たり濃厚、虹は当たり') + row('命中率（弾10発と右下の%）', 'その回転の本当の値。80%と出た回転は、本当に80%が当たる。100%は濃厚。LT・上乗せ特化・RUSH JUDGEは、ボタンを連打した時だけ見える。押さなくても演出は進む') + row('スコープ役物', 'ふだんは上にしまってある。落ちたらチャンス（予選の1・2発目で約71%）。シノンも構えて出たら約90%') + row('LTで当てたあと', 'スコープが落ちたら1500個。落ちなければ300個') + row('ヘカートII ロックオン', '引いて 50% か BONUS GET（当たり濃厚）') + row('PHANTOMモード', '設定変更のあとは必ず。LTなしの当たりのあと40%、LTのあと12.5%');
  $('hintT').innerHTML = Object.entries(HINT).map(([k, h]) => `<tr><th colspan="3" class="g">${h.name}<small>出現率は${h.src === '解析' ? '解析の値' : '推定'}</small></th></tr>` + h.list.map(([n, m], i) => n === 'なし' ? '' : `<tr><td>${n}</td><td>${SaoSpec.MEAN[m]}</td><td class="n">${G.hints[k + '.' + i] || 0}回</td></tr>`).join('')).join('');
  $('relT').innerHTML = [['保留', SaoSpec.HOLD], ['BoBランプ', SaoSpec.LAMP], ['予告', SaoSpec.YOKOKU], ['リーチ', SaoSpec.REACH.filter(e => !e.est)]].map(([t, l]) => `<tr><th colspan="2" class="g">${t}</th></tr>` + l.map(e => `<tr><td>${e.name}</td><td class="n">${e.r >= 1 ? '濃厚' : p(e.r)}</td></tr>`).join('')).join('');
}
function drawArt() { const z = { bg: '縦長で液晶いっぱい', cut: '縦長の一枚絵', logo: '背景が透明', part: '背景が透明' }; $('artT').innerHTML = ART.map(a => `<tr><td class="n">${a.no}</td><td><b>${a.name}</b><small>${a.use}、${z[a.size]}</small></td><td>${a.file || FX.has(a.id) || FX.ok(a.pic) || FX.ok(a.logo) || a.size === 'bg' && FX.ok(a.bg) ? '入った' : 'まだ'}</td></tr>`).join(''); }

// レバー：ボタン（レバー）自身でも、筐体のどこからでも、下に引いて離せば決まる。軽く引く・タップでも決まる
let pulledAt = -1e9; const pulled = () => performance.now() - pulledAt < 400;      // 引いた直後のクリックで、次の場面まで進めない
const FULL = 46;                                                                   // ここまで引いたら「引き切った」（px）
function bindPull(el) {
  let y0 = null; const set = (v) => document.body.style.setProperty('--dy', v + 'px'), isOn = () => document.body.classList.contains('leverOn');
  el.addEventListener('pointerdown', (e) => { if (!isOn()) return; y0 = e.clientY; S('unlock'); try { el.setPointerCapture(e.pointerId); } catch (_) {} document.body.classList.add('pulling'); });
  el.addEventListener('pointermove', (e) => { if (y0 == null) return; const v = Math.max(0, Math.min(FULL, e.clientY - y0)); set(v); if (v >= FULL) end(true)(); });      // 引き切った瞬間に決まる（指を離すのを待たない）
  const end = (fire) => () => { if (y0 == null) return; y0 = null; document.body.classList.remove('pulling'); set(0); if (fire && isOn() && pushDone) { pulledAt = performance.now(); pushDone(); } };
  el.addEventListener('pointerup', end(true)); el.addEventListener('pointercancel', end(false));
}

function bind() {
  const h = $('handle'); let t = null;
  const press = () => { S('unlock'); if (!isIdle()) return; oneSpin(); clearTimeout(t); t = setTimeout(() => startAuto('HOLD'), HOLD_DELAY); };   // 押した瞬間に1回転、押し続けると連続
  const up = () => { clearTimeout(t); if (autoMode === 'HOLD') stopAuto(); };
  h.onpointerdown = (e) => { e.preventDefault(); press(); }; h.onpointerup = up; h.onpointerleave = up; h.onpointercancel = up;
  h.onclick = (e) => { if (shotDone) shotDone(); else if (e.detail === 0) oneSpin(); };
  h.oncontextmenu = (e) => e.preventDefault();
  $('aHit').onclick = () => { if (!autoMode) return startAuto('HIT'); stopAuto(); if (isIdle()) omiShow(); };
  $('aRush').onclick = () => { rushAuto = !rushAuto; draw(); if (rushAuto && shotDone) shotDone(); };      // 弾を撃つ。LT のボタンは AUTO_GO だけ待って進む。LT が終わっても切れない
  $('push').onclick = () => { if (pulled()) return; if (Yaku.busy) return Yaku.skip(); if (pushDone) pushDone(); else if (ura) ura(); }; $('lcd').onclick = () => { if (pulled()) return; if (Yaku.busy) return Yaku.skip(); if (pushDone) pushDone(); else if (skippable && skipNow) skipNow(); };
  document.onkeydown = (e) => { if (e.code !== 'Space' || e.repeat || document.querySelector('.modal.on')) return; e.preventDefault(); if (Yaku.busy) Yaku.skip(); else if (pushDone) pushDone(); else if (shotDone) shotDone(); else press(); };
  document.onkeyup = (e) => { if (e.code === 'Space') up(); };
  document.querySelectorAll('[data-open]').forEach(b => b.onclick = () => { drawSet(); drawHow(); drawArt(); document.querySelectorAll('.modal').forEach(m => m.classList.remove('on')); $(b.dataset.open).classList.add('on'); if (b.id === 'tJump') $('tList').scrollIntoView(); });
  $('bData').onclick = () => { Data.draw(true); const y = $('statDash').getBoundingClientRect().top + scrollY - document.querySelector('header').offsetHeight - 6; scrollTo({ top: scrollY > y - 40 ? 0 : y, behavior: 'smooth' }); };      // データ欄へ。もう一度押すと台へ戻る
  bindPull($('cab')); bindPull($('push'));
  document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => b.closest('.modal').classList.remove('on'));
  document.querySelectorAll('[data-auto]').forEach(b => b.onclick = () => { autoPush = +b.dataset.auto; save(); drawSet(); }); document.querySelectorAll('[data-sp]').forEach(b => b.onclick = () => { testSpeed = +b.dataset.sp; drawSet(); });
  document.querySelectorAll('[data-setting]').forEach(b => b.onclick = () => { if (!isIdle()) return toast('当たりが終わってから変えてください'); setMachine(b.dataset.setting); });
  $('ans').onclick = () => { secret = false; save(); drawSet(); toast(`答え：設定${M.setting}`); };
  $('tOn').onclick = () => setTest(!testMode); $('mute').onclick = () => { LySound.toggleMute(); drawSet(); }; $('vol').oninput = () => LySound.setVolume($('vol').value);
  const group = ([n, l], i) => `<h4>${n}</h4><div class="tg">${l.map((x, j) => `<button data-t="${i}.${j}">${x[0]}</button>`).join('')}</div>`;
  // 4つ目に 1 がある組（すぐ見られる物）を上に出す。番号は並びのまま（tools/抽選を比べる.js が使う）
  $('tList').innerHTML = `<h4>リーチ・予告の結果</h4><div class="seg">${[['', 'おまかせ'], ['hit', '当たり'], ['miss', 'ハズレ']].map(([v, n]) => `<button data-want="${v}">${n}</button>`).join('')}</div>` + TEST.map((g, i) => [g, i]).sort((a, b) => (b[0][3] || 0) - (a[0][3] || 0)).map(([g, i]) => group(g, i)).join('');
  const drawWant = () => document.querySelectorAll('[data-want]').forEach(b => b.classList.toggle('on', b.dataset.want === want)); drawWant();
  $('tAgain').onclick = () => lastT ? runT(lastT) : toast('先に「テスト一覧」から1つ選んでください');
  $('tList').onclick = (e) => { if (e.target.dataset.want != null) { want = e.target.dataset.want; return drawWant(); } runT(e.target.dataset.t); };
  const runT = (k) => { if (!k) return; if (!isIdle()) return toast('回転が終わってから押してください'); lastT = k; const [i, j] = k.split('.'); forceShot = []; { const t = TEST[i]; if (!t[2]) t[1][j][1](); else setTimeout(t[1][j][1]); } $('mSet').classList.remove('on'); scrollTo(0, 0); if (!TEST[i][2]) oneSpin(); };
  $('wipe').onclick = wipe; addEventListener('pagehide', save); document.addEventListener('visibilitychange', () => { if (document.hidden) { up(); save(); } });
  addEventListener('resize', () => drawGraph());
}
$('ver').textContent = APP_VERSION; load(); if (!G.day) G.day = today(); stage('st_normal'); openReels(); hold(null); Yaku.mount($('yaku')); bind(); Adjust.init(); Data.init(); draw();
// 部品の絵が読めた組から入れ替える
FX.preload((g) => {
  $('omi').hidden = !FX.ok('ui_meter_empty'); slot('frame', 'frame_main'); slot('omiImg', 'ui_meter_bar'); slot('sinonImg', 'yk_sinon_idle'); Scope.stow(); if (FX.ok('btn_core') && !$('push').classList.contains('mecha')) { slot('wingL', 'btn_wing_l'); slot('wingR', 'btn_wing_r'); $('core').src = FX.img('btn_core'); $('push').classList.add('mecha'); }
  $('lcd').classList.toggle('framed', FX.ok('frame_main')); if (g[0].startsWith('frame_')) aura(auraNow, $('push').classList.contains('up')); $('omiBar').hidden = FX.ok('ui_meter_bar'); drawOmi();
  // 今出ている物の絵が届いた時だけ描き直す（関係ない絵のたびに作り直すと、図柄が弾んで震えて見える）
  if (Art.uses(stageId).includes(g[0])) stage(stageId); if (isIdle() && g[0].startsWith('sym_')) lastD.forEach((d, i) => { const e = $('r' + i).firstChild, s = reelImg(d); if (e && !autoMode && e.getAttribute('src') !== s) e.src = s; }); if (isIdle() && g[0].startsWith('hold_')) hold(null);
});
