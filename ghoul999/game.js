// =========================================================================
// game.js（g0.1）: グール999 シミュレーターの本体（画面・遊び方・記録）
//   ・抽選は spec.js（GSpec）。ここでは「見せ方」と記録だけ
//   ・ホールとのつなぎは hall-link.js（このファイルの一番上の名前を使う）
//   ・画像は img/ に置くと使う（README の一覧）。無い時は色と文字だけで動く
// =========================================================================
'use strict';
const APP_VERSION = 'g0.1';
const SPEC = GSpec.SPEC, TH = GSpec.THEORY, ALL = GSpec.ALL;
const KEY = 'ghoul999:records';
const $ = (id) => document.getElementById(id);
const fmt = (n) => Math.round(n).toLocaleString();
const yen = (v) => `${v > 0 ? '+' : v < 0 ? '−' : '±'}${Math.abs(Math.round(v)).toLocaleString()}`;
const pct = (v, d = 1) => (v * 100).toFixed(d) + '%';
const pad = (n) => String(n).padStart(2, '0');
function jstKey(t) { const d = new Date((t == null ? Date.now() : t) + 9 * 3600e3); return { d: `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}`, m: `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}` }; }

// ---- 記録 ----
const blank = () => ({ spins: 0, hits: 0, charges: 0, rushes: 0, invest: 0, profit: 0, maxTotal: 0, maxHama: 0, used: 0 });
const R = {
  data: null,
  load() {
    let d = null; try { d = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {}
    d = d || {};
    d.life = d.life || {}; d.life.all = Object.assign(blank(), d.life.all); d.life.days = d.life.days || {}; d.life.months = d.life.months || {};
    d.stats = d.stats || {}; d.stats.play = d.stats.play || {}; d.stats.sim = d.stats.sim || {}; d.stats.simSpins = d.stats.simSpins || 0;
    d.set = Object.assign({ auto: false, speed: 1 }, d.set);
    d.G = d.G || null;
    this.data = d;
  },
  flush() { if (testMode) return; try { this.data.G = G; this.data.savedAt = Date.now(); localStorage.setItem(KEY, JSON.stringify(this.data)); } catch (e) {} },
  dayOf: () => jstKey().d,
  buckets() {
    const k = jstKey(), L = this.data.life;
    L.days[k.d] = Object.assign(blank(), L.days[k.d]); L.months[k.m] = Object.assign(blank(), L.months[k.m]);
    const ks = Object.keys(L.days).sort(); while (ks.length > 60) delete L.days[ks.shift()];
    return [L.all, L.days[k.d], L.months[k.m]];
  },
  add(f, v) { if (testMode) return; this.buckets().forEach(b => b[f] = (b[f] || 0) + v); },
  max(f, v) { if (testMode) return; this.buckets().forEach(b => b[f] = Math.max(b[f] || 0, v)); },
  stat(bucket, id, hit) { const s = this.data.stats[bucket], e = s[id] || (s[id] = [0, 0]); e[0]++; if (hit) e[1]++; }
};

// ---- 台の状態 ----
let G = { balls: 0, invest: 0, sit: 0, spins: 0, cur: 0, hits: 0, rushes: 0, maxOne: 0, used: 0, sday: '', dayOut: 0, outDay: '' };
let phase = 'NORMAL';           // NORMAL / BONUS / RUSH / RESULT / END
let testMode = false;           // 今は使わない（hall-link.js が見る）
let resultClose = false;
let firing = false, holds = [], spinning = false, acc = 0, rateNow = SPEC.BORDER + 1, rateBase = SPEC.BORDER + 1, rateBalls = 0;
let pushWaiter = null, skipNow = null, curHold = null, costAcc = 0;
const rnd = Math.random;

// ---- 回転率：ホールがあれば台番号×日付の元の値。1日の中では 1,000円ごとに少し揺れる ----
const RATE_MIN = 23.0, RATE_MAX = 45.0;
function gauss() { let u = rnd(); if (u < 1e-12) u = 1e-12; return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rnd()); }
function newDayRate() {
  rateBase = SPEC.BORDER + 1;
  try { const hb = window.KA && KA.unit ? KA.rateBase() : null; if (hb != null && Number.isFinite(+hb)) rateBase = Math.min(RATE_MAX, Math.max(RATE_MIN, +hb)); } catch (e) {}
  rateNow = rateBase;
}
function wobble() { rateNow = Math.min(RATE_MAX, Math.max(RATE_MIN, rateBase + gauss() * 1.2)); }

// ---- 時間（速度・早送り） ----
const speed = () => R.data.set.speed || 1;
function wait(ms) {
  return new Promise(res => {
    const t = setTimeout(done, ms / speed());
    function done() { clearTimeout(t); if (skipNow === done) skipNow = null; res(); }
    skipNow = done;
  });
}
function waitPush(autoMs) {
  $('bPush').classList.add('wait');
  return new Promise(res => {
    let t = null;
    const done = () => { clearTimeout(t); pushWaiter = null; $('bPush').classList.remove('wait'); res(); };
    pushWaiter = done;
    if (R.data.set.auto) t = setTimeout(done, autoMs || 1000);
  });
}

// ---- 画面の部品 ----
let rollTimer = null;
function setReel(i, d) { const el = $('r' + i); el.classList.remove('roll'); el.textContent = d; el.classList.toggle('d7', d === 7); }
function roll(which) {
  clearInterval(rollTimer);
  rollTimer = setInterval(() => which.forEach(i => { const el = $('r' + i); el.classList.add('roll'); el.classList.remove('d7'); el.textContent = 1 + Math.floor(rnd() * 9); }), 70);
}
function stopRoll() { clearInterval(rollTimer); rollTimer = null; }
function banner(items) { $('banner').innerHTML = (items || []).map(x => typeof x === 'string' ? `<span class="b">${x}</span>` : `<span class="b ${x.c || ''}">${x.t}</span>`).join(''); }
function addBanner(t, c) { const s = document.createElement('span'); s.className = 'b ' + (c || ''); s.textContent = t; $('banner').appendChild(s); }
function big(t1, t2, t3, cls) { const b = $('big'); b.className = 'big on ' + (cls || ''); $('bigT1').textContent = t1 || ''; $('bigT2').textContent = t2 || ''; $('bigT3').textContent = t3 || ''; }
function bigOff() { $('big').className = 'big'; }
function lcdMode(m) { const l = $('lcd'); l.classList.remove('rush', 'bonus', 'sp'); if (m) l.classList.add(m); }
function lcdStatus(a, b) { big(a, b, '', ''); setTimeout(bigOff, 2500); }
function toast(t) { const el = $('toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), 2200); }
function drawHolds() {
  const h = $('holds'); let s = `<div class="hd cur ${spinning ? 'on ' + (curHold || '') : ''}"></div>`;
  if (phase !== 'RUSH') for (let i = 0; i < 4; i++) { const x = holds[i]; s += `<div class="hd ${x ? 'on ' + (x.hold || '') : ''}"></div>`; }
  h.innerHTML = s;
}
const sessionDiff = () => Math.round(G.balls - (G.sit || 0) - G.invest * SPEC.BALLS_PER_1K / 1000);
function drawStats() {
  $('sBalls').textContent = fmt(G.balls);
  $('sInvest').textContent = fmt(G.invest) + '円';
  const p = sessionDiff() * SPEC.YEN_PER_BALL; const el = $('sProfit'); el.textContent = yen(p) + '円'; el.className = 'num ' + (p > 0 ? 'pos' : p < 0 ? 'neg' : '');
  $('sSpins').textContent = `${fmt(G.spins)} / ${fmt(G.cur)}`;
  $('bFire').textContent = firing ? '■ 止める' : '▶ 打つ'; $('bFire').classList.toggle('on', firing);
  $('bAuto').textContent = R.data.set.auto ? '自動 ON' : '自動 OFF'; $('bAuto').classList.toggle('on', !!R.data.set.auto);
  document.querySelectorAll('#speedRow button').forEach(b => b.classList.toggle('on', +b.dataset.sp === speed()));
  $('endBox').style.display = phase === 'END' ? 'block' : 'none';
}
function drawAll() { drawStats(); drawHolds(); if (curTab === 'data') renderTab(); }

// ---- 玉の出入り ----
function pay(disp) {                      // 表示の出玉 → 持ち玉に入るのは 14/15
  const gain = Math.round(disp * SPEC.NET);
  G.balls += gain; G.dayOut += disp;
  R.add('profit', gain * SPEC.YEN_PER_BALL);
}
function spend(cost) {
  costAcc += cost; cost = Math.floor(costAcc); costAcc -= cost;     // 持ち玉は整数で持つ（端数は次に回す）
  while (G.balls < cost) { G.invest += 500; G.balls += 125; R.add('invest', 500); }
  G.balls -= cost; G.used += cost; R.add('used', cost);
  R.add('profit', -cost * SPEC.YEN_PER_BALL);
  rateBalls += cost; if (rateBalls >= SPEC.BALLS_PER_1K) { rateBalls -= SPEC.BALLS_PER_1K; wobble(); }
}

// ---- 打つ（1秒に約1.67発。入賞はその日の回転率で） ----
function fireTick(dtMs) {
  if (!firing || phase !== 'NORMAL' || holds.length >= 4) return;
  if (G.outDay !== R.dayOf()) { G.outDay = R.dayOf(); G.dayOut = 0; }
  acc += dtMs * speed() * (100 / 60000) * (rateNow / SPEC.BALLS_PER_1K);
  while (acc >= 1 && holds.length < 4) {
    acc -= 1;
    spend(SPEC.BALLS_PER_1K / rateNow);
    holds.push(GSpec.drawNormal(rnd));
  }
  if (holds.length >= 4) acc = 0;
}

// ---- 通常時の1回転 ----
const REACH_MS = (id) => { const e = ALL[id]; if (!e) return 0; if (id === 'r_normal') return 7000; return e.sp === 2 ? 26000 : e.sp === 1 ? 18000 : 12000; };
async function spinNormal(s) {
  spinning = true; curHold = s.hold; drawHolds();
  G.spins++; G.cur++; R.add('spins', 1);
  roll([0, 1, 2]); banner([]);
  const ys = s.yokoku.map(id => ALL[id]);
  const base = holds.length >= 2 ? 2600 : 5200;
  if (ys.length) { for (const y of ys) { addBanner(y.name, y.r >= 1 ? 'rb' : y.r >= .7 ? 'hot' : ''); await wait(900); } }
  if (s.k === 'charge') {
    await wait(base * 0.5); setReel(0, s.digits[0]); await wait(400); setReel(2, s.digits[2]); await wait(400); setReel(1, s.digits[1]);
    addBanner('喰種CHARGE（アイコン停止）', 'gold'); await wait(900);
  } else if (s.reach) {
    const re = ALL[s.reach];
    await wait(base * 0.35); setReel(0, s.digits[0]); await wait(350); setReel(2, s.digits[2]);
    addBanner('リーチ', s.tenpai === 7 ? 'rb' : '');
    if (re.sp) lcdMode('sp');
    await wait(1200); addBanner(re.name, re.r >= 1 ? 'rb' : re.r >= .7 ? 'hot' : '');
    await wait(REACH_MS(s.reach) - 1200);
    setReel(1, s.digits[1]);
    await wait(500);
  } else {
    await wait(base * 0.6); setReel(0, s.digits[0]); await wait(base * 0.15); setReel(2, s.digits[2]); await wait(base * 0.2); setReel(1, s.digits[1]);
  }
  stopRoll(); lcdMode(null);
  // 記録（図柄揃いを「当たり」として数える）
  const hit = s.k === 'zoro';
  if (!testMode) {
    if (s.hold) R.stat('play', s.hold, hit);
    s.yokoku.forEach(id => R.stat('play', id, hit));
    if (s.reach) R.stat('play', s.reach, hit);
    if (s.tenpai === 7) R.stat('play', 't7', hit);
  }
  spinning = false;
  if (s.k === 'zoro') await bonusZoro(s);
  else if (s.k === 'charge') await bonusCharge(s);
  drawAll(); R.flush();
}
function firstHit(charge) { G.hits++; R.add(charge ? 'charges' : 'hits', 1); R.max('maxHama', G.cur); G.cur = 0; if (typeof Hall !== "undefined") Hall.hit(); }

// ---- 図柄揃い：HYPER喰種BONUS → ジャッジメント ----
async function bonusZoro(s) {
  phase = 'BONUS'; firstHit(false); lcdMode('bonus');
  big('HYPER喰種BONUS', `${s.digits[0]}${s.digits[0]}${s.digits[0]} 図柄揃い`, '', 'win'); await wait(2200);
  for (let i = 1; i <= 2; i++) { big('BONUS', `${i * 10}R / 20R`, `${fmt(i * 1500)}`, 'win'); pay(1500); await wait(1600); }
  const j = s.judge, op = ALL[j.op];
  big('ジャッジメントバトル', op.name.replace('ジャッジメント', 'VS'), j.prem ? ALL[j.prem].name : 'PUSHで決着', '');
  await waitPush(1000);
  if (!testMode) { R.stat('play', j.op, s.rush); if (j.prem) R.stat('play', j.prem, s.rush); }
  if (s.rush) {
    big('勝利！ LT突入', '10R×3 追加', '7,500', 'win'); await wait(1000);
    for (let i = 0; i < 3; i++) { pay(1500); await wait(700); }
    G.rushes++; R.add('rushes', 1);
    await rush(SPEC.PAY.BONUS7500, 1);
  } else {
    big('敗北…', '3,000個で通常時へ', '3,000', 'lose'); await wait(2200);
    bigOff(); lcdMode(null); afterBonus();
  }
}
// ---- 喰種CHARGE：2R 300個。0.5%で 7500＋RUSH に昇格 ----
async function bonusCharge(s) {
  phase = 'BONUS'; firstHit(true); lcdMode('bonus');
  big('喰種CHARGE', '2R', '300', 'win'); pay(300); await wait(2000);
  if (!testMode) R.stat('play', 'c_up', s.up);
  if (s.up) {
    big('昇格！', 'HYPER喰種BONUS 7,500 ＋ LT', '7,500', 'win'); await wait(1500);
    for (let i = 0; i < 5; i++) { pay(i < 4 ? 1500 : 1200); await wait(600); }   // 300＋7200＝7500
    G.rushes++; R.add('rushes', 1);
    await rush(SPEC.PAY.BONUS7500, 1);
  } else { bigOff(); lcdMode(null); afterBonus(); }
}
function afterBonus() {
  phase = G.dayOut >= SPEC.COMPLETE ? 'END' : 'NORMAL';
  if (phase === 'END') { firing = false; holds = []; }
  drawAll(); R.flush();
}

// ---- HYPER喰種RUSH：5回転のST。当たりは 3000個＋喰MAXループ ----
const RS = { left: 0, chains: 0, total: 0, loops: 0 };
async function rush(startDisp, chains) {
  phase = 'RUSH'; holds = []; Object.assign(RS, { left: SPEC.ST, chains, total: startDisp, loops: 0 });
  lcdMode('rush'); big('HYPER喰種RUSH', '5回転以内に当てろ', '', 'win'); await wait(1800); bigOff();
  while (RS.left > 0 && phase === 'RUSH') {
    drawRushBox();
    const s = GSpec.drawRush(rnd);
    await spinRush(s);
    RS.left--; drawRushBox();
    if (s.hit) {
      const p = GSpec.drawRushPay(rnd);
      await rushBonus(p);
      RS.chains++; RS.total += p.disp; RS.loops += p.loops; RS.left = SPEC.ST;
      if (G.dayOut >= SPEC.COMPLETE) break;
    }
  }
  await rushEnd();
}
function drawRushBox() { $('rushLeft').textContent = RS.left; $('rushChain').textContent = RS.chains; $('rushTotal').textContent = fmt(RS.total); }
async function spinRush(s) {
  spinning = true; curHold = s.hold; drawHolds(); G.spins++; R.add('spins', 1);
  roll([0, 1, 2]); banner([]);
  if (s.reach) {
    const re = ALL[s.reach];
    await wait(900); setReel(0, s.digits[0]); setReel(2, s.digits[2]);
    addBanner(re.name, re.r >= .7 ? 'hot' : ''); await wait(re.sp ? 9000 : 3500);
  } else await wait(1400);
  setReel(0, s.digits[0]); setReel(2, s.digits[2]); setReel(1, s.digits[1]); stopRoll(); await wait(400);
  if (!testMode) { if (s.hold) R.stat('play', s.hold, s.hit); if (s.reach) R.stat('play', s.reach, s.hit); }
  spinning = false;
}
async function rushBonus(p) {
  R.add('rushHits', 1);
  big('RUSH BONUS', `${RS.chains + 1}連目`, '3,000', 'win'); await wait(1200);
  if (p.shuku) { big('6000祝福', '開始時に上乗せ確定', '+3,000', 'win'); await wait(1500); }
  pay(SPEC.PAY.RUSH3000); await wait(900);
  let left = p.loops - (p.shuku ? 1 : 0);
  if (p.shuku) pay(SPEC.PAY.UP3000);
  while (true) {
    big('上乗せ3000ジャッジ', '喰MAXループ', 'PUSH', ''); await waitPush(900);
    if (left > 0) { left--; big('上乗せ成功！', '喰MAXループ', '+3,000', 'win'); pay(SPEC.PAY.UP3000); await wait(1300); }
    else { big('上乗せならず', '', '', 'lose'); await wait(1000); break; }
  }
  if (!testMode) R.stat('play', 'loop', p.loops > 0);
  big(`TOTAL ${fmt(RS.total + p.disp)}`, `この当たり ${fmt(p.disp)}個`, '', 'win'); await wait(1500); bigOff();
}
async function rushEnd() {
  resultClose = true; phase = 'RESULT';
  const total = RS.total, chains = RS.chains;
  G.maxOne = Math.max(G.maxOne, total); R.max('maxTotal', total);
  if (typeof Hall !== "undefined") Hall.rushDone(total, chains, RS.loops);
  if (R.data.set.auto) firing = false;          // 自動の時はリザルトで止める
  big('RESULT', `${chains}連　喰MAXループ ${RS.loops}回`, fmt(total), 'win');
  await waitPush(999999);                       // リザルトは押すまで閉じない
  resultClose = false; bigOff(); lcdMode(null); afterBonus();
}

// ---- 1つずつ回すループ ----
async function loop() {
  for (;;) {
    if (phase === 'NORMAL' && holds.length && !spinning) { await spinNormal(holds.shift()); continue; }
    await new Promise(r => setTimeout(r, 60));
  }
}

// =========================================================================
// データのタブ
// =========================================================================
let curTab = 'data', simBucket = 'play';
function renderTab() {
  const p = $('pane');
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === curTab));
  if (curTab === 'data') p.innerHTML = paneData();
  else if (curTab === 'enshutsu') p.innerHTML = paneEnshutsu();
  else if (curTab === 'calc') { p.innerHTML = paneCalc(); calcDraw(); }
  else if (curTab === 'spec') p.innerHTML = paneSpec();
  else if (curTab === 'hall' && window.KA && KA.unit) { p.innerHTML = '<div id="kaPane"></div>'; KA.mountHallPane($('kaPane')); }
}
function paneData() {
  const L = R.data.life, k = jstKey(), d = Object.assign(blank(), L.days[k.d]), a = L.all;
  const rot = (b) => b.used > 0 ? (b.spins / (b.used / SPEC.BALLS_PER_1K)).toFixed(1) : '-';
  const row = (t, b) => `<tr><td>${t}</td><td>${fmt(b.spins)}</td><td>${fmt(b.hits)}${b.charges ? `<span class="dim">＋C${fmt(b.charges)}</span>` : ''}</td><td>${fmt(b.rushes)}</td><td>${rot(b)}</td><td class="${b.profit > 0 ? 'pos' : b.profit < 0 ? 'neg' : ''}">${yen(b.profit)}</td></tr>`;
  return `<h3>この台（今日・座ってから）</h3>
<table class="t"><tr><th></th><th>回転</th><th>初当り</th><th>RUSH</th><th>最大出玉</th><th>ハマり</th></tr>
<tr><td>今</td><td>${fmt(G.spins)}</td><td>${fmt(G.hits)}</td><td>${fmt(G.rushes)}</td><td>${fmt(G.maxOne)}</td><td>${fmt(G.cur)}</td></tr></table>
<h3>記録</h3>
<table class="t"><tr><th></th><th>回転</th><th>図柄揃い</th><th>RUSH</th><th>回転率</th><th>収支(円)</th></tr>${row('今日', d)}${row('通算', a)}</table>
<p class="dim">図柄揃いの横の「C」は喰種CHARGEの回数。回転率は1,000円あたりの実測。最高RUSH出玉 ${fmt(a.maxTotal)}個・最大ハマり ${fmt(a.maxHama)}回転</p>`;
}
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
    if (g.id === 'reach') s += tr({ id: 't7', name: '7テンパイ', r: 1, note: 'RUSH当り濃厚' });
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
      if (s.hold) add(s.hold, hit); for (const y of s.yokoku) add(y, hit); if (s.reach) add(s.reach, hit); if (s.tenpai === 7) add('t7', hit);
      if (hit) { add(s.judge.op, s.rush); if (s.judge.prem) add(s.judge.prem, s.rush); }
      if (s.k === 'charge') add('c_up', s.up);
      if (i % 7 === 0) { const r = GSpec.drawRush(rnd); if (r.hold) add(r.hold, r.hit); if (r.reach) add(r.reach, r.hit); if (r.hit) add('loop', GSpec.drawRushPay(rnd).loops > 0); }
    }
    done += m; R.data.stats.simSpins += m;
    const bar = $('simBar'); if (bar) bar.style.width = pct(done / n, 0);
    if (done < n) setTimeout(step, 0); else { simRunning = false; R.flush(); if (curTab === 'enshutsu') renderTab(); }
  };
  step();
}

// ---- 投資の試算 ----
let calcRate = 30, calcRes = null;
function paneCalc() {
  return `<h3>いくら使うと、どのくらい当たる？（理論値）</h3>
<div class="row">1,000円あたり <input id="calcRate" type="number" step="0.5" min="15" max="50" value="${calcRate}"> 回転</div>
<div id="calcTbl"></div>
<h3>1,000人に打たせてみる（シミュ）</h3>
<div class="row">予算 <select id="calcBudget">${[10000, 20000, 30000, 50000, 100000].map(v => `<option value="${v}">${fmt(v)}円</option>`).join('')}</select><button id="calcRun">試す</button></div>
<div id="calcSim" class="dim">予算を使い切るまで打ち、出た玉は使わずに数えます（RUSHは最後まで消化）</div>`;
}
function calcDraw() {
  const r = +($('calcRate') && $('calcRate').value) || 30; calcRate = r;
  const evSpin = (TH.P_HIT ? (SPEC.ZORO * (0.5 * 3000 + 0.5 * TH.RUSH_AVG) + SPEC.CHARGE * ((1 - SPEC.CHARGE_UP) * 300 + SPEC.CHARGE_UP * TH.RUSH_AVG)) : 0) * SPEC.NET;
  const rows = [5000, 10000, 20000, 30000, 50000, 100000].map(b => {
    const n = b / 1000 * r, ph = 1 - Math.pow(1 - TH.P_HIT, n), pz = 1 - Math.pow(1 - SPEC.ZORO, n), pr = 1 - Math.pow(1 - TH.P_RUSH_IN, n);
    const ev = n * (evSpin - SPEC.BALLS_PER_1K / r) * SPEC.YEN_PER_BALL;
    return `<tr><td>${fmt(b)}円</td><td>${fmt(n)}</td><td>${pct(ph, 0)}</td><td>${pct(pz, 0)}</td><td>${pct(pr, 0)}</td><td class="${ev >= 0 ? 'pos' : 'neg'}">${yen(ev)}</td></tr>`;
  }).join('');
  const bd = SPEC.BALLS_PER_1K / evSpin;
  $('calcTbl').innerHTML = `<table class="t"><tr><th>投資</th><th>回転</th><th>初当り</th><th>図柄揃い</th><th>RUSH</th><th>期待収支</th></tr>${rows}</table>
<p class="dim">初当り＝図柄揃いか喰種CHARGE（合算 1/${(1 / TH.P_HIT).toFixed(1)}）。RUSH＝その予算の中で1回以上RUSHに入る確率（1回転あたり 1/${fmt(1 / TH.P_RUSH_IN)}）。
RUSH1回の平均出玉 約${fmt(TH.RUSH_AVG)}個（7,500＋継続${pct(TH.KEEP)}×平均${fmt(TH.RUSH_HIT_AVG)}個）。この計算のボーダー 約${bd.toFixed(1)}回転（解析 ${SPEC.BORDER}）</p>`;
}
function calcSim(budget) {
  const r = calcRate, P = 1000, out = [];
  for (let k = 0; k < P; k++) {
    const n = Math.floor(budget / 1000 * r); let got = 0, hit = false, rushN = 0;
    for (let i = 0; i < n; i++) {
      const x = rnd();
      if (x < SPEC.ZORO + SPEC.CHARGE) {
        hit = true; let rush = false;
        if (x < SPEC.ZORO) { if (rnd() < SPEC.JUDGE_OK) { got += 7500; rush = true; } else got += 3000; }
        else if (rnd() < SPEC.CHARGE_UP) { got += 7500; rush = true; } else got += 300;
        if (rush) { rushN++; for (;;) { let h = false; for (let s = 0; s < SPEC.ST; s++) if (rnd() < SPEC.RUSH) { h = true; break; } if (!h) break; got += GSpec.drawRushPay(rnd).disp; } }
      }
    }
    out.push({ hit, rush: rushN > 0, profit: got * SPEC.NET * SPEC.YEN_PER_BALL - budget });
  }
  const f = (fn) => out.filter(fn).length / P, avg = out.reduce((a, o) => a + o.profit, 0) / P;
  const sorted = out.map(o => o.profit).sort((a, b) => a - b), med = sorted[P >> 1];
  $('calcSim').innerHTML = `<table class="t"><tr><th>予算 ${fmt(budget)}円・${r}回転</th><th></th></tr>
<tr><td>1回でも当たった人</td><td>${pct(f(o => o.hit), 0)}</td></tr><tr><td>RUSHに入った人</td><td>${pct(f(o => o.rush), 0)}</td></tr>
<tr><td>勝った人（予算より多く出た）</td><td>${pct(f(o => o.profit > 0), 0)}</td></tr><tr><td>平均の収支</td><td class="${avg >= 0 ? 'pos' : 'neg'}">${yen(avg)}円</td></tr>
<tr><td>真ん中の人の収支</td><td class="${med >= 0 ? 'pos' : 'neg'}">${yen(med)}円</td></tr></table>`;
}
function paneSpec() {
  return `<h3>スペック（解析）</h3><table class="t">
<tr><td>図柄揃い</td><td>約1/999</td></tr><tr><td>喰種CHARGE</td><td>約1/538.8</td></tr><tr><td>合算</td><td>約1/349.9</td></tr>
<tr><td>図柄揃いの振り分け</td><td>50% 7,500個＋RUSH ／ 50% 3,000個</td></tr>
<tr><td>CHARGE</td><td>2R 約300個（0.5%で 7,500個＋RUSH）</td></tr>
<tr><td>HYPER喰種RUSH</td><td>1/7.7 × 5回転（継続 約50%）</td></tr>
<tr><td>RUSH中の当たり</td><td>3,000個 ＋ 50%ループで3,000個ずつ上乗せ</td></tr>
<tr><td>初当りからのRUSH突入</td><td>約17.8%</td></tr><tr><td>ボーダー（等価）</td><td>30.3回転 / 1,000円</td></tr>
<tr><td>コンプリート</td><td>1日 95,000個</td></tr></table>
<p class="dim">出典：nana-press「e東京喰種 超デカ超一撃ver.」・p-town・ちょんぼりすた・P-WORLD（2026-12-21 調査、元は HAZUSE の解析）。サイトの間で数値が違うもの（RUSH中 瞬間決着SPヤモリ 約2%／約20%）は p-town の値を使っています。</p>`;
}

// =========================================================================
// 起動
// =========================================================================
function bind() {
  $('bFire').onclick = () => { if (phase === 'END') return toast('今日はコンプリートに達しました'); firing = !firing; drawStats(); };
  $('bPush').onclick = () => { if (pushWaiter) pushWaiter(); };
  $('bAuto').onclick = () => { R.data.set.auto = !R.data.set.auto; R.flush(); drawStats(); toast(R.data.set.auto ? '自動ボタン ON（約1秒で押します。リザルトでは止まります）' : '自動ボタン OFF'); };
  document.querySelectorAll('#speedRow button').forEach(b => b.onclick = () => { R.data.set.speed = +b.dataset.sp; R.flush(); drawStats(); });
  $('lcd').onclick = () => { if (pushWaiter) return; if (skipNow) skipNow(); };
  $('tabs').onclick = (e) => { const t = e.target.closest('button'); if (!t) return; curTab = t.dataset.t; renderTab(); };
  $('pane').onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.b) { simBucket = b.dataset.b; renderTab(); }
    else if (b.dataset.sim) runSim(+b.dataset.sim);
    else if (b.dataset.simreset) { R.data.stats.sim = {}; R.data.stats.simSpins = 0; R.flush(); renderTab(); }
    else if (b.id === 'calcRun') calcSim(+$('calcBudget').value);
  };
  $('pane').oninput = (e) => { if (e.target.id === 'calcRate') calcDraw(); };
  window.addEventListener('pagehide', () => R.flush());
  document.addEventListener('visibilitychange', () => { if (document.hidden) R.flush(); });
}
function start() {
  R.load();
  if (R.data.G) Object.assign(G, R.data.G);
  if (G.sday !== R.dayOf()) { Object.assign(G, { spins: 0, cur: G.cur, hits: 0, rushes: 0, maxOne: 0, sday: R.dayOf() }); }
  if (G.outDay !== R.dayOf()) { G.outDay = R.dayOf(); G.dayOut = 0; }
  phase = G.dayOut >= SPEC.COMPLETE ? 'END' : 'NORMAL';
  newDayRate();
  $('ver').textContent = APP_VERSION;
  bind(); renderTab(); drawAll();
  let last = performance.now();
  setInterval(() => { const now = performance.now(); fireTick(now - last); last = now; drawHolds(); }, 100);
  setInterval(() => { drawStats(); }, 500);
  setInterval(() => { R.flush(); if (typeof Hall !== "undefined") Hall.sync(); }, 1000);
  loop();
}
function stopAuto() { firing = false; try { drawStats(); } catch (e) {} }
document.addEventListener('DOMContentLoaded', start);
