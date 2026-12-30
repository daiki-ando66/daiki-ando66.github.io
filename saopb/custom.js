// =========================================================================
// custom.js（p0.22）: カスタム（先バレ4種・BoB JUDGE 2種・右打ち3種）と P-フラ・バイブ
//   ・見せ方だけ。抽選（spec.js）で決まった結果に合わせて出し方を選ぶ。当たり・出玉・リーチは変えない
//   ・見せ方のくじは vrnd で引く。抽選の乱数（rnd）とは別なので、カスタムを変えても抽選の並びは変わらない
//   ・割合は全部こちらで決めた値（推定）。出た時の当たる割合は、先バレの出た回転の約39%が当たり（どの設定でも同じ）を元にした計算
//   ・絵（cu_*・ui_clock など）が無い間は、文字だけで出す
// =========================================================================
'use strict';
let vseed = (Date.now() ^ 0x5a0b1c2d) >>> 0;
const vrnd = () => { let t = vseed += 0x6d2b79f5; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const CU = { n: 'normal', j: 'load', r: 'gren', pf: 0, vb: 0 };                    // 選んでいるカスタム。保存は game.js の save
const CUS = {
  n: ['通常時カスタム（先バレの見せ方）', [['normal', 'ノーマル', '保留とBoBランプで見せます。'], ['glock', 'グロック', '強い先バレでボタンが上がります。押すとランプの色で告知します（白＝チャンス、赤＝激熱、虹＝LT濃厚）。'], ['mp7', 'MP7', '強い先バレで連打になります。その回転の保留・ランプ・予告のうち、一番高い信頼度を出します。'], ['hecate', 'ヘカートII', 'ロックオンでレバーに変わります。引くと、青なら50%、金なら BONUS GET（当たり濃厚）です。']]],
  j: ['BoB JUDGE', [['load', '装填', '連打で弾をため、役物のあとレバーで決着します。'], ['check6', 'CHECK-SIX', '10:00 から減る時計が途中で止まれば成功です。00:00 で失敗です。']]],
  r: ['右打ちカスタム（LT中は液晶の左上でも切り替えられます）', [['gren', '時限式グレネード', '狙う間にカウントが減り、0になればチャンスです。'], ['smoke', 'スモークグレネード', '煙の中で、音が消える・ボタンが震える・ランプが光る、のどれかが起きれば当たり濃厚です。'], ['scope', 'スコープ', '撃つ前に、当たった時の中身を先に見せます。中身が良いほど当たりやすくなります。']]]
};
// ---- 割合 ----
const RATE = {
  pf: [.2, .4], vb: [.15, .35], vbLT: [.1, .3],                                     // P-フラ・バイブ。[ふつう, UP]
  glock: { hit: { none: .15, white: .35, red: .35, rb: .15 }, miss: { none: .75, white: .21, red: .04 } },      // 白 約45%、赤 約85%、消灯 約11%
  hecate: { hit: .8, miss: .358, get: .3 },                                         // ロックオンする割合。青がちょうど50%になるように決めた
  gren: { hit: .6, miss: .15 }, smoke: .5,
  scope: { hit: .5, miss: [['300', .22], ['1500', .07], ['特化', .01]] }
};
const judgeP = () => { const s = SaoSpec.SETTINGS[1], ok = s.lt * (1 - SP.BOB_DIRECT); return ok / (ok + 1 - s.big - s.mid - s.lt); };      // BoB JUDGE の成功率。設定の差（0.1%）で設定が分からないよう、いつも設定1の値を出す
const drawOne = (o) => { let r = vrnd(); for (const k in o) if ((r -= o[k]) < 0) return k; return Object.keys(o)[0]; };

// 真ん中に大きく出す。絵があれば絵、無ければ文字
const say = (slot, text, cls = '') => fx(FX.ok(slot) ? `<img src="${FX.img(slot)}" alt="${text}">` : `<b>${text}</b>`, 'say ' + cls);

// ---- P-フラ・バイブ ----
//   P-フラ：通常時はトラウマ全回転で必ず、ほかのLTに入る当たりの一部。LT中は上乗せ特化へ上がる当たりの一部。出れば濃厚
const pfNormal = (s) => s.hit && !!s.next && (s.reach === 'r_trauma' || vrnd() < RATE.pf[CU.pf]);
const pfLT = (b, mode) => b.hit && b.pay === 1500 && b.next !== mode && !SP.MODES[b.next].hit && vrnd() < RATE.pf[CU.pf];
async function pflash() {
  const a = auraNow; if (!GS.play('pfla')) S('pokyun', true); aura('rb', true); lamp('l_rb'); FX.burst('fx_pfla', speed()); flash(); buzz([200, 60, 200, 60, 500]);
  await wait(420); flash(); FX.shake($('lcd'), 10); await wait(780); lamp(null); aura(a);
}
async function vibe(ms = 900) { const p = $('push').classList; p.add('vibe'); SX('vibe', 'heart'); buzz(Array(6).fill([90, 40]).flat()); await wait(ms); p.remove('vibe'); }
const vibeHit = (hit, lt) => hit && vrnd() < RATE[lt ? 'vbLT' : 'vb'][CU.vb];

// ---- 通常時：強い先バレ（疾走以外の保留、緑以上のランプ）の時だけ ----
const strong = (s) => (!!s.hold && s.hold !== 'h_run') || ['l_green', 'l_purple', 'l_red', 'l_rb'].includes(s.lamp);
async function sakiCustom(s) {
  if (CU.n === 'normal' || !strong(s)) return;
  if (CU.n === 'glock') await cusGlock(s); else if (CU.n === 'mp7') await cusMp7(s); else await cusHecate(s);
  clearFx(); aura('sb');
}
async function cusGlock(s) {
  const r = drawOne(RATE.glock[s.hit ? 'hit' : 'miss']), c = r === 'rb' && !s.next ? 'red' : r;      // 虹はLTに入る時だけ
  const d = say('cu_glock', '入賞', 'g'); flash(); buzz([60]); await wait(450); await waitPush('push', false, 5000); d.remove();
  if (c === 'none') { S('pushNg'); return wait(400); }
  if (c === 'rb') { lamp('l_rb'); aura('rb', true); } flash(); SX('glock_' + c, c === 'white' ? 'chance' : 'kyuin');
  say('cu_' + c, { white: 'CHANCE', red: '激熱', rb: 'LT濃厚' }[c], c); await wait(1100); lamp(s.lamp);
}
async function cusMp7(s) {
  const p = Math.max(...[s.hold, s.lamp, ...s.yokoku].filter(Boolean).map(id => ALL[id].r)), g = gauge(true); aura('sb', true); await wait(300);
  await waitMash(g, p, 5000); if (!g) say('', Math.round(p * 100) + '%', 'blue'); S('pushOk'); await wait(800);
}
async function cusHecate(s) {
  if (vrnd() >= RATE.hecate[s.hit ? 'hit' : 'miss']) return;
  const get = s.hit && vrnd() < RATE.hecate.get, d = say('cu_lock', 'LOCK ON', 'red'); aura('hot', true); flash(); SX('lock_on', 'vin'); await wait(650);
  await waitPush('ui_btn_ex', true, 5000); d.remove();
  if (get) { aura('rb', true); lamp('l_rb'); SX('bonus_get', 'kyuin'); say('cu_get', 'BONUS GET', 'gold'); await wait(1300); lamp(s.lamp); } else { SX('hec_50', 'chance'); say('cu_50', '50%', 'blue'); await wait(900); }
}

// ---- BoB JUDGE ----
async function judgeShow(win) {
  if (CU.j === 'check6') return checkSix(win);
  const g = gauge(true); await waitMash(g, judgeP()); await wait(450); if (g) g.el.remove();      // 装填
  await bulletJudge(); await tx('fin'); aura('hot', true); await waitPush('ui_btn_ex', true); await tx('go'); aura();
}
// CHECK-SIX：10秒の時計。成功なら途中で止まる。押す操作は無い。自動で押す設定の時は3倍の速さ
async function checkSix(win) {
  const rate = speed() * (autoPush ? 3 : 1), stop = win ? 1000 + vrnd() * 7500 : 0, im = '<img alt="">', d = fx((FX.ok('ui_clock') ? `<img class="base" src="${FX.img('ui_clock')}" alt="">` : '') + `<span>${im}${im}<i>:</i>${im}${im}</span>`, 'clock'), el = [...d.querySelectorAll('span img')], was = [];
  const put = (ms) => { const t = Math.ceil(ms / 10); String(t).padStart(4, '0').split('').forEach((c, i) => { if (was[i] !== c) { was[i] = c; el[i].src = FX.img('nr_' + c, `img/ng_${c}.webp`); el[i].alt = c; } }); };
  aura('reach'); put(10000); S('heart'); await wait(600);
  await new Promise(res => { const t0 = performance.now(); let sec = 10; const iv = setInterval(() => { const m = Math.max(stop, 10000 - (performance.now() - t0) * rate); put(m); const n = Math.ceil(m / 1000); if (n < sec && m > stop) { sec = n; S(n <= 3 ? 'heart' : 'tick'); } if (m <= stop) { clearInterval(iv); res(); } }, 40); });
  if (win) { d.classList.add('win'); aura('rb', false); lamp('l_rb'); flash(); FX.shake($('lcd'), 14); SX('check6', 'kyuin'); buzz([150, 40, 300]); await wait(1300); lamp(null); } else { d.classList.add('off'); S('pushNg'); await wait(900); }
  aura();
}

// ---- 右打ち（特化の間は無し） ----
// 撃つ前：スコープ。当たった時の中身を先に見せる。外れる時も出ることがある（中身が良いほど、外れでは出にくい）
async function scope(b, mode) {
  let t = '？'; if (b.hit) { if (vrnd() < RATE.scope.hit) t = b.pay !== 1500 ? '300' : SP.MODES[b.next].hit ? '1500' : '特化'; } else { let r = vrnd(); for (const [k, w] of RATE.scope.miss) if ((r -= w) < 0) { t = k; break; } }
  const d = fx((FX.ok('ui_scope') ? `<img class="base" src="${FX.img('ui_scope')}" alt="">` : '') + `<span><small>当たれば</small><b>${/^\d/.test(t) ? numHTML(t) : t}</b></span>`, 'scope' + (t === '特化' ? ' gold' : '')); SX('scope', 'cursor'); await wait(rushAuto ? 450 : 850); d.remove();
}
// 狙う間（ms）：グレネードとスモーク。待たせずに重ねる。次の場面で消える
function aimCustom(b, ms) {
  if (vibeHit(b.hit, true)) vibe(ms); if (CU.r === 'gren') grenade(b.hit, ms); else if (CU.r === 'smoke') smoke(b.hit, ms);
}
function grenade(hit, ms) {
  const end = vrnd() < RATE.gren[hit ? 'hit' : 'miss'] ? 0 : 1 + Math.floor(vrnd() * 2), d = fx((FX.ok('ui_gren') ? `<img class="base" src="${FX.img('ui_gren')}" alt="">` : '') + '<span></span>', 'gren'), put = (n) => { d.lastChild.innerHTML = numHTML(n); }; let n = 3; put(n);
  const iv = setInterval(() => { if (!d.isConnected) return clearInterval(iv); if (n === end) { clearInterval(iv); d.classList.add('out'); return; } put(--n); S('tick'); if (n === 0) { clearInterval(iv); d.classList.add('go'); d.lastChild.innerHTML = '<b>CHANCE</b>'; flash(); SX('gren', 'chance'); } }, ms / 3.5 / speed());
}
function smoke(hit, ms) {
  fx(FX.ok('fx_smoke') ? `<img class="art" src="${FX.img('fx_smoke')}" alt="">` : '', 'smoke' + (FX.ok('fx_smoke') ? '' : ' plain'));
  if (!hit || vrnd() >= RATE.smoke) return; const k = Math.floor(vrnd() * 3);
  if (k === 0) GS.quiet(ms / 1000 + .4); else if (k === 1) vibe(ms); else { lamp('l_red'); setTimeout(() => lamp(null), ms / speed()); }
}
// ---- 画面 ----
function drawCustom() {
  document.querySelectorAll('[data-cu]').forEach(b => { const [k, v] = b.dataset.cu.split(':'); b.classList.toggle('on', String(CU[k]) === v); if (k === 'pf' || k === 'vb') b.classList.toggle('on', !!CU[k]); });
  document.querySelectorAll('[data-cud]').forEach(p => { const k = p.dataset.cud; p.textContent = CUS[k][1].find(x => x[0] === CU[k])[2]; });
  $('rCus').textContent = CUS.r[1].find(x => x[0] === CU.r)[1].replace('時限式', '').replace('スモークグレネード', 'スモーク') + ' ▸';
}
function bindCustom() {
  $('cuBox').innerHTML = Object.entries(CUS).map(([k, [t, l]]) => `<h4>${t}</h4><div class="seg">${l.map(([v, n]) => `<button data-cu="${k}:${v}">${n}</button>`).join('')}</div><p data-cud="${k}"></p>`).join('') + '<h4>特定予告</h4><div class="seg"><button data-cu="pf:1">P-フラUP</button><button data-cu="vb:1">バイブUP</button></div><p>光らせると、当たりやLT中の昇格で P-フラ・バイブが出る割合が増えます。当たる確率は変わりません。</p>';
  const set = (k, v) => { if (k === 'pf' || k === 'vb') CU[k] = CU[k] ? 0 : 1; else CU[k] = v; save(); drawCustom(); };
  $('cuBox').onclick = (e) => { const c = e.target.dataset.cu; if (c) set(...c.split(':')); };
  $('rCus').onclick = (e) => { e.stopPropagation(); const l = CUS.r[1].map(x => x[0]); set('r', l[(l.indexOf(CU.r) + 1) % l.length]); };
  drawCustom();
}
function loadCustom(o) { if (!o) return; for (const k of ['n', 'j', 'r']) if (CUS[k][1].some(x => x[0] === o[k])) CU[k] = o[k]; CU.pf = o.pf ? 1 : 0; CU.vb = o.vb ? 1 : 0; }
// テストモードの単体確認
const CUTEST = (() => { const coin = () => vrnd() < .5, keep = async (r, fn) => { const o = RATE.hecate; if (r) RATE.hecate = r; try { await fn(); } finally { RATE.hecate = o; } }; return [
  ['P-フラ', () => demo(pflash)], ['バイブ', () => demo(vibe)], ['グロック（ランプ告知）', () => demo(() => { const hit = coin(); return cusGlock({ hit, next: hit && coin() ? 'YOSEN' : null, yokoku: [] }); })], ['MP7（連打で期待度）', () => demo(() => cusMp7({ hold: 'h_ghost', yokoku: [] }))],
  ['ヘカートII（レバー2択）', () => demo(() => keep({ hit: 1, miss: 1, get: .5 }, () => cusHecate({ hit: true, yokoku: [] })))],
  ['BoB JUDGE（CHECK-SIX）', () => demo(async () => { const w = coin(); await checkSix(w); if (w) { GS.play('gg'); await tx('gg'); } })]
]; })();
