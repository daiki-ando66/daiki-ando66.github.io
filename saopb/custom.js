// =========================================================================
// custom.js（p0.35）: 熱い告知（ヘカートII・P-フラ・バイブ）と BoB JUDGE の流れ
//   ・選ぶカスタムは p0.25 でやめた。良かった物だけを残し、いつもの流れに組み込んである
//   ・見せ方だけ。抽選（spec.js）で決まった結果に合わせて出し方を選ぶ。当たり・出玉・リーチは変えない
//   ・見せ方のくじは vrnd で引く。抽選の乱数（rnd）とは別なので、抽選の並びは変わらない
//   ・割合は全部こちらで決めた値（推定）。先バレの出た回転の約39%が当たり（どの設定でも同じ）を元にした計算
// =========================================================================
'use strict';
let vseed = (Date.now() ^ 0x5a0b1c2d) >>> 0;
const vrnd = () => { let t = vseed += 0x6d2b79f5; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
// ---- 割合 ----
const HOT = .7;                                                                     // 激アツの線。信頼度がこれ以上の物だけ、ボタンを震わせる（白レバブル）
const RATE = {
  pf: .2, vb: .15, vbLT: .1,                                                        // P-フラ（LT濃厚・特化昇格）、赤レバブル（当たり濃厚）が出る割合。外れでは出さない
  hecate: { hit: .8, miss: .358, get: .3 },                                          // ロックオンする割合。「50%」がちょうど50%になるように決めた。get＝BONUS GET（当たり濃厚）
  endRev: .05,                                                                      // ジ・エンドで続く時のうち、外れたと見せてから復活で見せる割合（命中率100%の時を除く）
  black: .07, blackLT: .05,                                                         // 突然の暗転 → CHECK-SIX → 即当たり。当たりのうち、これで見せる割合（通常時／LT の1・2発目）。外れでは出さない
  dead: .06,                                                                        // 上乗せ特化で、1500個で続く時のうち、ボタンが反応しない違和感で見せる割合。外れと300個では出さない
  zoneRev: .04, judgeRev: .05,                                                      // 外れたと見せてからの復活。上乗せ特化（続く時のうち）／BoB JUDGE（成功のうち）。命中率100%の時は出さない
  reload: .4,                                                                       // LT の1500個のうち、偶数テンパイから RELOAD で奇数・7に替わる割合。残りを promo で分ける
  promo: .6,                                                                        // LT の1500個のうち、300個の図柄で止まってからスコープが落ちて昇格する割合
  reach: [.40, .48], judge: .31                                                      // 当たりのうち、命中率より前に「濃厚」を見せた割合（その分を除いて命中率を選ぶ）。reach＝[ふつう, LT直結]：P-フラ・BONUS GET・虹ランプ・赤レバブル。judge＝P-フラ・虹ランプ・LT直結リーチ
};
const judgeP = () => { const s = SaoSpec.SETTINGS[1], ok = s.lt * (1 - SP.BOB_DIRECT); return ok / (ok + 1 - s.big - s.mid - s.lt); };      // BoB JUDGE の成功率。設定の差（0.1%）で設定が分からないよう、いつも設定1の値を出す

// 真ん中に大きく出す。絵があれば絵、無ければ文字
const say = (slot, text, cls = '') => fx(FX.ok(slot) ? `<img src="${FX.img(slot)}" alt="${text}">` : `<b>${text}</b>`, 'say ' + cls);

// ---- P-フラ・赤レバブル ----
//   P-フラ：通常時はトラウマ全回転で必ず、ほかのLTに入る当たりの一部。LT中は上乗せ特化へ上がる当たりの一部。出れば濃厚
const pfNormal = (s) => s.hit && !!s.next && (s.reach === 'r_trauma' || vrnd() < RATE.pf);
const pfLT = (b, mode) => b.hit && b.pay === 1500 && b.next !== mode && !SP.MODES[b.next].hit && vrnd() < RATE.pf;
async function pflash() {
  const a = auraNow; if (!GS.play('pfla')) S('pokyun', true); aura('rb', true); Show.rumble('rb', 1100); lamp('l_rb'); FX.burst('fx_pfla', speed()); flash();
  await wait(420); flash(); FX.shake($('lcd'), 10); await wait(780); lamp(null); aura(a);
}
async function vibe(ms = 900) { Show.rumble('r', ms); await wait(ms); }      // 赤いレバブル＝当たり濃厚
const vibeHit = (hit, lt) => hit && vrnd() < (lt ? RATE.vbLT : RATE.vb);

// ---- 先バレ：ヘカートII ----
//   強い先バレ（疾走以外の保留、緑以上のランプ）の一部で、シノンがスコープをのぞく。引くと、50% か BONUS GET（当たり濃厚）
const strong = (s) => (!!s.hold && s.hold !== 'h_run') || ['l_green', 'l_purple', 'l_red', 'l_rb'].includes(s.lamp);
async function hecate(s) {
  if (!strong(s) || vrnd() >= RATE.hecate[s.hit ? 'hit' : 'miss']) return false;
  const get = s.hit && vrnd() < RATE.hecate.get; await FX.need([...Art.uses('y_lock'), ...Scope.NEED]);
  aura('hot', true); scene('y_lock'); flash(); SX('lock_on', 'vin'); FX.shake($('lcd'), 9); Scope.on([60, 24]); await Scope.roam(1000, [58, 38]); Scope.lock(); const d = say('cu_lock', 'LOCK ON', 'red lk'); flash('soft'); SX('cut', 'vin'); await wait(650);
  await waitPush(true, 5000); d.remove(); Scope.fire(get); clearFx(); S('shot'); FX.shake($('cab'), 13, 460);
  if (get) { Show.glow(); $('lcd').classList.add('lead'); lamp('l_rb'); flash(); Show.rumble('rb', 1300); SX('bonus_get', 'kyuin'); FX.burst('fx_shards_green', speed()); Show.sinon(); say('cu_get', 'BONUS GET', 'gold up'); await wait(1700); Show.winEnd(); lamp(s.lamp); }
  else { flash('soft'); scene('y_shot'); FX.burst('fx_lines_purple', speed()); SX('hec_50', 'chance'); fx(FX.ok('nc_5') ? `<span>${numHTML('50%', 'nc')}</span>` : '<b>50%</b>', 'say blue num'); await wait(1100); }
  clearFx(); aura('sb'); return get;      // BONUS GET を見せたか（このあとのリーチの命中率を 100% にする）
}

// ---- BoB JUDGE（ラッシュに入れるかの勝負） ----
//   当たりと見分けるため、始まりは役物とロゴ（題名）にし、上に「RUSH JUDGE」の札をずっと出す。虹と金の光は、成功した時だけ
//   役物（yaku.js。ロゴで締める）→ 弾を込める（4秒の秒読み。連打すると命中率が見える。押さなくても進む）→ そのままデス・ガンを狙って「決めろ！」→ レバー。引き切った瞬間に結果（game.js の bonus）
//   弾ゲージは、その回転の命中率（rate.js）。win＝決まっている結果。ゲージの値を選ぶためだけに使う
const LOAD = 4000;                                                                  // 秒読みの長さ
function clock(ms) {                                                                // 赤い秒読み。数字の絵（nr_*）を使う
  const d = fx('', 'clk'), set = (v) => { const t = String(Math.floor(v / 10)).padStart(4, '0'); d.innerHTML = numHTML(t.slice(0, 2)) + '<i>:</i>' + numHTML(t.slice(2)); }; let on = false, t0 = 0; set(ms);
  const step = () => { if (!on || !d.isConnected) return; set(Math.max(0, ms - (performance.now() - t0) * speed())); requestAnimationFrame(step); };
  return { go() { on = true; t0 = performance.now(); step(); }, stop() { on = false; } };
}
async function judgeShow(win, sure = false) {
  const p = judgeP(), v = sure ? 1 : Rate.pick(p, win, vrnd, RATE.judge), l = $('lcd').classList; await FX.need([...Art.uses('j_load'), ...Art.uses('j_vs'), ...Scope.NEED]);
  l.add('judge'); clearFx(); fx('', 'full blk'); flash('dark'); await bulletJudge();
  scene('j_load').classList.add('load'); flash('soft'); SX('cut', 'slash'); FX.shake($('lcd'), 7); Scope.on(Yaku.target());
  const g = gauge(true), tm = clock(LOAD); if (g) g.el.classList.add('low'); const show = shown(g);
  await wait(300); tm.go(); await openRate(v, LOAD, show); tm.stop(); Scope.lock(); flash('soft'); await wait(650); if (g) g.el.remove();
  scene('j_vs'); aura('hot', true); flash(); SX('impact', 'gashan'); FX.shake($('cab'), 13, 480); if (v >= 1) Show.rumble('r', 900); await wait(700); await tx('fin'); await waitPush(true); l.remove('judge'); return v;
}
// JUDGE の結果。成功のごく一部は、失敗の画面まで見せてから復活する（失敗の画面の頭までは、本当の失敗と絵も長さも同じ）
const LOSE = 1700, TURN = 900;                                                      // 失敗の画面の長さと、復活する時にひっくり返る所
async function judgeEnd(win, v) {
  const rev = win && v < 1 && vrnd() < RATE.judgeRev;
  if (win && !rev) await Show.win(false); else await Show.miss(2, () => { clearFx(); fx('', 'full blk'); });
  if (!win || rev) { scene('b_lose'); Show.winEnd(); aura(); await wait(rev ? TURN : FX.dur('b_lose', LOSE)); if (!rev) return; await Show.revive(); }
  scene('b_win'); Show.winEnd(); flash(); FX.burst('fx_pfla', speed()); S('pushOk'); await wait(FX.dur('b_win', LOSE));
}

// テストモードの単体確認
const CUTEST = (() => { const lock = (hit, get) => demo(async () => { const o = RATE.hecate; RATE.hecate = { hit: 1, miss: 1, get }; try { await hecate({ hit, hold: 'h_hecate', yokoku: [] }); } finally { RATE.hecate = o; } }); return [
  ['ヘカートII：50%', () => lock(false, 0)], ['ヘカートII：BONUS GET', () => lock(true, 1)], ['P-フラ', () => demo(pflash)],
  ...[['BoB JUDGE 成功', true], ['BoB JUDGE 失敗', false]].map(([n, w]) => [n + '（当たりの場面から）', () => demo(async () => { phase = 'BONUS'; draw(); await judgeEnd(w, await judgeShow(w)); })])
]; })();
