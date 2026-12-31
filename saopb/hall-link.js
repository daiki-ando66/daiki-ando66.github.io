// =========================================================================
// hall-link.js（ファントム・バレット）：KingAndoサウザンド（ホール）とのつなぎ。共通部品は /common/kingando.js
//   ・game.js のあとに読む。台に座って開いた時（KA.unit がある時）だけ動く。準備中や試作で開いた時は、何もしない
//   ・game.js は直さず、関数を包んで差し替える：spend・save・newDay・bonus・rush・Data.hist・Data.draw・drawCtl。名前を変えた時は、ここも直す
//   ・くじ（rnd）を引く回数と順番は変えない。spend は game.js と同じ計算に、10万円勝負の1行を足しただけ
//   ・持ち玉はホール共通の財布。収支・回転は、前に見た時との差を足していく（acc）
//   ・台の設定は、台番号と日付で決まる（全員同じ。画面には出さない）。割合は game.js の DIST
//   ・ランキング：/saopb/rush・/saopb/bal（グール999 と同じ形。n6000＝1500個の回数）。Firebase のルールに saopb が要る
// =========================================================================
'use strict';
const Hall = (() => {
  if (!(window.KA && KA.unit)) return { on: false };
  const MID = 'saopb', KEY = MID + ':records', BAK = KEY + ':bak', NO = KA.unit, ALL_MIN = 10000, DAYS_KEEP = 180;
  const FB = 'https://dayan66-default-rtdb.asia-southeast1.firebasedatabase.app';
  const n0 = (v) => (Number.isFinite(+v) ? Math.round(+v) : 0), pad = (n) => String(n).padStart(2, '0');
  const dayOf = () => KA.jst().d, dash = (d) => `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}`;
  const prevDay = (d) => new Date(Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6) - 1)).toISOString().slice(0, 10).replace(/-/g, '');
  const blank = () => ({ spins: 0, hits: 0, rushes: 0, invest: 0, profit: 0, used: 0, disp: 0, rushHits: 0, loops: 0, maxTotal: 0, maxHama: 0, mc: 0, pk: 0, tr: 0 });
  let ready = false, hold_ = false, dead = false, ref = null, used = 0, lastSp = 0, sumAt = 0, balAt = 0, balSig = '', savedAt = 0, flushing = false;
  const live = () => ready && !hold_ && !dead && !testMode;

  // ---- 台の設定（台番号×日付） ----
  const hash = (s) => { let h = 2166136261 >>> 0; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0; return h; };
  const dice = (s) => { let a = (hash(s) + 0x6D2B79F5) >>> 0, t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  // お正月（1/1）と周年（2/18）は、設定6を必ず1台は入れる（くじで1台も出なかった時だけ、どれか1台を6にする）
  function setOf(no, d) {
    const s = drawOf(no, d); if (s === 6 || !['0101', '0218'].includes(d.slice(4))) return s;
    const U = KA.machine(MID).units; return !U.some(x => drawOf(x, d) === 6) && U[Math.floor(dice(`saopb:six:${d}`) * U.length)] === no ? 6 : s;
  }
  function drawOf(no, d) { const w = distOf(dash(d)); let r = dice(`saopb:set:${no}:${d}`) * 100; for (let i = 0; i < 5; i++) if ((r -= w[i]) < 0) return SETS5[i]; return 1; }

  // ---- 記録 ----
  const readLS = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
  const R = (() => {
    let o = readLS(KEY); if (!o || !o.life) { const b = readLS(BAK); if (b && b.life) o = b; }
    const d = Object.assign({ app: MID, day: '', units: {}, past: [], outbox: [], open: null }, o), L = d.life = Object.assign({ days: {}, months: {} }, d.life);
    L.all = Object.assign(blank(), L.all); d.set = Object.assign({ online: true, autoPush: 0 }, d.set); d.graph = Object.assign({ day: '', p: [], prev: null }, d.graph); return d;
  })();
  function buckets(t) {
    const k = KA.jst(t), L = R.life;
    if (!L.days[k.d]) { L.days[k.d] = blank(); const ks = Object.keys(L.days).sort(); while (ks.length > DAYS_KEEP) delete L.days[ks.shift()]; }
    if (!L.months[k.m]) L.months[k.m] = blank();
    return [L.all, L.days[k.d], L.months[k.m]];
  }
  const add = (f, v, t) => buckets(t).forEach(b => { b[f] = (b[f] || 0) + v; if (f === 'profit') { b.pk = Math.max(b.pk || 0, b.profit); b.tr = Math.min(b.tr || 0, b.profit); } });
  const max = (f, v, t) => buckets(t).forEach(b => { b[f] = Math.max(b[f] || 0, v); });
  const mark = () => { ref = { p: profit(), inv: G.invest, s: G.spins }; used = 0; };
  // 前に見た時から増えた分を、記録に足す
  function acc() {
    if (!live()) return; const p = profit(), dp = p - ref.p, di = G.invest - ref.inv, ds = G.spins - ref.s;
    if (dp) add('profit', dp * SP.YEN_PER_BALL); if (di > 0) add('invest', di); if (ds > 0) add('spins', ds); if (used) add('used', used); if (ds > 0) max('maxHama', G.cur); mark();
  }
  // 今日の収支の線：[0時からの分, 今日の収支(円)]
  function sample() {
    const g = R.graph, d = dayOf(), now = Date.now(), mm = Math.floor(((now + 9 * 3600e3) % 864e5) / 60000);
    if (g.day !== d) { g.prev = g.day && g.p.length > 1 ? { day: g.day, p: g.p } : null; g.day = d; g.p = []; g.t = 0; }
    const b = R.life.days[d]; if (!b) return; const v = Math.round(b.profit), l = g.p[g.p.length - 1];
    if (!l) { g.p.push([mm, 0]); if (!v) return; } else if (l[1] === v) return;
    if (g.p.length > 1 && now - (g.t || 0) < 15000) { const x = g.p[g.p.length - 1]; x[0] = mm; x[1] = v; } else { g.p.push([mm, v]); g.t = now; }
    if (g.p.length > 400) g.p = g.p.filter((x, i) => i % 2 === 0 || i === g.p.length - 1);
  }
  const pack = () => { const { past, ...g } = G; return { G: g, set: M.setting }; };
  function write(copy) {
    if (!live()) return; savedAt = Date.now(); sample(); R.past = G.past || []; R.units[NO] = pack(); R.set.autoPush = autoPush; R.open = openLT ? { no: NO, ts: Date.now(), o: openLT } : null;
    try { if (copy) { const p = localStorage.getItem(KEY); if (p && p.includes('"life"')) localStorage.setItem(BAK, p); } R.savedAt = Date.now(); localStorage.setItem(KEY, JSON.stringify(R)); } catch (e) {}
  }

  // ---- その日・その台を開く ----
  // 前の日までの分を、日別の表にまとめる（台ごとに1行。設定もここで分かる）
  function closeDays() {
    if (R.day === dayOf()) return; const keep = { G, M, secret };
    Object.keys(R.units).sort().forEach(no => { const u = R.units[no]; if (!u || !u.G) return; G = Object.assign(zero(), u.G, { past: R.past }); M = SaoSpec.make(u.set); secret = true; const last = R.past[0]; Data.close(); R.past = G.past; if (R.past[0] !== last) R.past[0].d = `${G.day} ${no}番`; });
    G = keep.G; M = keep.M; secret = keep.secret; R.units = {}; R.day = dayOf();
  }
  function openUnit() {
    closeDays(); const d = R.day, set = setOf(NO, d), u = R.units[NO], b = KA.wallet.balls; secret = true; M = SaoSpec.make(set);
    if (u && u.G && u.set === set && u.G.day === dash(d)) {      // 今日もう打った台：差玉グラフや設定推測は、続きから
      G = Object.assign(zero(), u.G); const x = b - G.balls; G.balls = b; if (G.base) G.base.balls += x; ['pts', 'top'].forEach(k => { if (G[k]) G[k] = G[k].map(v => v + x); }); G.pts0 = (G.pts0 || 0) + x;
    } else {
      G = zero(); G.balls = b; G.day = dash(d); G.changed = set !== setOf(NO, prevDay(d));                       // 前の日と設定が違えばラムクリア（PHANTOMモードから）
      G.phantom = G.changed || dice(`saopb:ph:${NO}:${d}`) < .26; Data.begin();                                   // 据え置きは、前の日に滞在していた割合
    }
    G.past = R.past; G.best = R.life.all.maxTotal; G.chain = R.life.all.mc; purple = false; costAcc = 0; openLT = null; KA.wallet.resetRef(G.invest); lastSp = R.life.all.spins; mark();
  }
  // LT の途中で閉じた分：出た所までを、その日の記録とランキングに入れる
  function late() {
    const p = R.open; R.open = null; if (p && p.o && !p.o.total && p.o.p0 && KA.jst(+p.ts || Date.now()).d === dayOf()) { p.o.total = p.o.p0; G.balls += Math.round(p.o.p0 * SP.NET); KA.wallet.sync(G.balls, G.invest); }      // 最初の払い出しの前に閉じた：その分だけは財布へ
    if (!p || !p.o || !p.o.total) return; const o = p.o, t = +p.ts || Date.now(), same = KA.jst(t).d === dayOf() && +p.no === NO;
    if (same) { hist0(Object.assign({}, o, { cut: 1 })); G.phantom = false; }
    add('disp', o.total, t); if (!o.chain) return;
    max('maxTotal', o.total, t); max('mc', o.chain, t); G.best = R.life.all.maxTotal; G.chain = R.life.all.mc;
    if (same) KA.track('rush', o.total, { chains: o.chain, ud: 0, d: [] }); queueRush(o.total, o.chain, 0, t, +p.no);
  }
  function onDayEnd() {                       // 日付が変わった：財布は共通部品が精算済み
    hold_ = true; try { stopAuto(); R.units[NO] = pack(); omiEnd(); openUnit(); } catch (e) {} finally { hold_ = false; }
    mark(); write(true); draw(); toast('日付が変わったので精算しました');
  }

  // ---- game.js の関数を包む ----
  const ctl0 = drawCtl; drawCtl = (s) => { ctl0(s); if (phase !== 'RUSH') { $('handle').prepend('✋ '); $('aHit').prepend('⚡ '); } };      // ボタンの印は、ほかの3台と同じ
  const hist0 = Data.hist, draw0 = Data.draw, bonus0 = bonus, rush0 = rush, load0 = localStorage.getItem('saopb:save');
  spend = () => {
    const rate = SP.RATE + (rnd() - .5) * 2; costAcc += SP.BALLS_PER_1K / rate; const c = Math.floor(costAcc); costAcc -= c;
    if (live()) { KA.daySpend(c, G.balls, G.invest); used += c; }      // 10万円勝負（玉を減らす前に）
    while (G.balls < c) { G.balls += 125; G.invest += 500; }
    G.balls -= c;
  };
  save = () => { if (!live()) return; acc(); KA.wallet.sync(G.balls, G.invest); write(); };
  newDay = () => false;                       // 日付の切り替えは、共通部品（onDayEnd）から
  AUTO[null] = [60, 0];                       // 当りオートの途中で打ち切りになって止まった時、そこで回すのをやめる
  bonus = async (s) => {
    if (live()) { acc(); add('hits', 1); KA.track('hit', 1, { feed: false }); }
    await bonus0(s); if (live() && !s.next) KA.feedSingle();
  };
  rush = async (...a) => { if (live()) { add('rushes', 1); summary(); } return rush0(...a); };
  Data.hist = (h) => {
    hist0(h); if (!live()) return; add('disp', h.total); if (!h.chain) return;
    const p = h.p || {}, big = p[1500] || 0; max('maxTotal', h.total); max('mc', h.chain); add('rushHits', h.chain); add('loops', big);
    acc(); KA.wallet.sync(G.balls, G.invest); KA.track('rush', h.total, { chains: h.chain, ud: big, d: [big, p[300] || 0, p[450] || 0, h.p0 === 1500 ? 1 : 0] });      // d：一撃キングの内訳（kingando.js の rushDet と順番をそろえる）
    queueRush(h.total, h.chain, big, Date.now(), NO); setTimeout(() => { flush(); pushBal(true); }, 1500);
  };

  // ---- まとめ・財布・ランキング ----
  function net(path, opt) { const ac = new AbortController(), tm = setTimeout(() => ac.abort(), 9000); return fetch(FB + path, Object.assign({ signal: ac.signal, cache: 'no-store' }, opt)).finally(() => clearTimeout(tm)); }
  const patch = (body, keep) => net('/.json', { method: 'PATCH', keepalive: !!keep, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const onlineOn = () => R.set.online !== false, nameOf = () => (KA.player && KA.player.name) || '';
  function summary() { if (live()) KA.summary({ ver: APP_VERSION, all: R.life.all, days: R.life.days, months: R.life.months }); }
  function sync() {
    if (!ready || hold_ || dead) return;
    if (live()) {
      acc(); KA.wallet.sync(G.balls, G.invest); const sp = R.life.all.spins; if (sp > lastSp) KA.track('spin', sp - lastSp); lastSp = sp;
      if (Date.now() - savedAt > 3000 && !(autoMode && Date.now() - savedAt < 6000)) write();
      if (Date.now() - sumAt > 10000) { sumAt = Date.now(); summary(); } if (Date.now() - balAt > 45000) pushBal(false);
    }
    KA.busy(!testMode && (phase === 'BONUS' || phase === 'RUSH'));
  }
  function queueRush(total, chains, loops, ts, no) {
    if (!onlineOn() || !(total > 0)) return;
    R.outbox.push({ id: 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), p: { disp: n0(total), chains: Math.max(1, n0(chains)), n6000: n0(loops), ts, no } }); R.outbox = R.outbox.slice(-60);
  }
  async function flush() {
    if (flushing || !onlineOn() || !live() || !R.outbox.length || !nameOf()) return; flushing = true;      // 名前が決まるまでは、送信待ちに残す
    try {
      for (const it of R.outbox.slice()) {
        const p = it.p, k = KA.jst(p.ts), v = { name: nameOf(), disp: p.disp, chains: p.chains, n6000: p.n6000, wed: 0, ts: p.ts, no: p.no }, b = {};
        b[`${MID}/rush/day/${k.d}/${it.id}`] = v; b[`${MID}/rush/month/${k.m}/${it.id}`] = v; if (p.disp >= ALL_MIN) b[`${MID}/rush/all/${it.id}`] = v;
        let r; try { r = await patch(b); } catch (e) { break; }
        // 断られた時（ルールがまだ・送信済み）は、3回までは送信待ちに残して、あとで送り直す
        if (r.ok || (r.status >= 400 && r.status < 500 && (it.n = (it.n || 0) + 1) >= 3)) R.outbox = R.outbox.filter(x => x.id !== it.id); else break;
      }
    } finally { flushing = false; }
  }
  function trendOf(kind) {
    const L = R.life, g = R.graph; let a = [], t = 0;
    if (kind === 'day') a = g.day === dayOf() ? g.p.map(x => x[1]) : []; else a = Object.keys(L.days).sort().filter(k => kind !== 'month' || k.slice(0, 6) === dayOf().slice(0, 6)).slice(-60).map(k => (t += L.days[k].profit));
    if (a.length > 48) { const o = []; for (let i = 0; i < 48; i++) o.push(a[Math.round(i * (a.length - 1) / 47)]); a = o; }
    const s = a.map(n0).join(','); return s.length <= 600 ? s : '';
  }
  function entryOf(b, kind) {
    const spins = n0(b.spins), o = { name: nameOf(), profit: n0(b.profit), spins, hits: Math.min(n0(b.hits), spins), rushes: n0(b.rushes), disp: n0(b.disp), maxDisp: n0(b.maxTotal), n6000: n0(b.loops), wed: 0, maxHama: n0(b.maxHama), ts: Date.now() };
    if (b.used >= 500 && spins >= 30) o.rot = Math.min(100, Math.round(spins / (b.used / 250) * 100) / 100); if (b.pk > 0) o.pk = n0(b.pk); if (b.tr < 0) o.tr = n0(b.tr); if (b.mc > 0) o.mc = Math.min(n0(b.mc), 3000);
    const t = trendOf(kind); if (t) o.trend = t; return o;
  }
  async function pushBal(force) {
    if (!onlineOn() || !live() || !nameOf()) return; const pid = KA.player.pid, L = R.life; if (!/^[A-Za-z0-9]{8,24}$/.test(pid || '') || !(L.all.spins >= 1)) return;
    const sig = `${L.all.spins}:${Math.round(L.all.profit)}:${L.all.rushes}:${nameOf()}`; balAt = Date.now(); if (!force && sig === balSig) return;
    const k = KA.jst(), body = { [`${MID}/bal/all/${pid}`]: entryOf(L.all, 'all') };
    if (L.months[k.m] && L.months[k.m].spins >= 1) body[`${MID}/bal/month/${k.m}/${pid}`] = entryOf(L.months[k.m], 'month'); if (L.days[k.d] && L.days[k.d].spins >= 1) body[`${MID}/bal/day/${k.d}/${pid}`] = entryOf(L.days[k.d], 'day');
    try { const r = await patch(body, true); if (r.ok) balSig = sig; } catch (e) {}
  }

  // ---- 画面：ほかの3台と同じ並びにする。データ欄は「台データ」「マイデータ」の窓に入れて、マイデータ・ランキング・ホールを足す ----
  const MY = [['hall', 'ホール', 'unit'], ['my', 'マイデータ', 'my'], ['rank', 'ランキング', 'my']], PER = { d: '今日', y: '昨日', m: '今月', a: '通算' };
  let mine = '', per = 'd';
  function tabs() {
    const T = $('dTabs'); if (!T.querySelector('[data-ht]')) T.insertAdjacentHTML('beforeend', MY.map(([k, n, g]) => `<button data-ht="${k}" data-g="${g}">${n}</button>`).join(''));
    T.querySelectorAll('button').forEach(b => b.classList.toggle('on', mine ? b.dataset.ht === mine : b.dataset.dt === Data.tab)); T.dataset.g = mine === 'my' || mine === 'rank' ? 'my' : 'unit'; $('dPane').hidden = !!mine; $('hPane').hidden = !mine;
  }
  Data.draw = (f) => { draw0(f); const c = $('dPane').querySelector('canvas'); if (c && $('mData')) { c.previousElementSibling.remove(); c.remove(); } tabs(); dash_(f); };      // 差玉グラフは台の画面にある
  // 台の画面の数字・差玉グラフ・大当たり履歴（どれも今日のこの台の分）
  let dashAt = 0, dashSig = '';
  function dash_(force) {
    if (!$('sBal')) return; const t = Data.today(), y = $('sBal'), now = Date.now(); y.textContent = KA.yen(t.yen); y.className = t.yen > 0 ? 'pos' : t.yen < 0 ? 'neg' : ''; $('sInv').textContent = fmt(t.invest) + '円'; $('sBalls').textContent = fmt(G.balls) + '発';
    if (!force && now - dashAt < 1000 && !isIdle()) return; dashAt = now; drawGraph();
    const z = G.pts0 || 0, v = (G.pts || []).concat(G.top || []).map(p => p - z); $('sTop').textContent = `最大 ${t.chain}連 / ${fmt(t.best)}個`; $('sPeak').textContent = `最高 ${sign(Math.max(0, ...v))} / 最低 ${sign(Math.min(0, ...v))}`;
    guessBox(t);
    const sig = `${t.hits}:${t.H[0] ? t.H[0].t : ''}`; if (sig === dashSig) return; dashSig = sig;
    $('sHist').innerHTML = t.H.slice(0, 10).map(h => `<div class="hr${h.chain ? ' lt' : ''}"><span>${fmt(h.at)}回転</span><b>${h.chain ? `LT ${h.chain}連` : 'LTなし'}</b><span>${fmt(h.total)}個</span></div>`).join('') || '<div class="empty">まだ大当たりがありません</div>';
  }
  // 設定推測（data.js の計算）を、棒5本で見せる。示唆だけで残った設定があれば、右上に「◯以上 濃厚」
  function guessBox(t) {
    const g = Data.guess(), live_ = g.n || t.hits, top = Math.max(...g.all), ok = SETS5.filter((s, i) => g.hint[i] > 1e-9), no4 = !ok.includes(4) && ok.includes(1), lo = ok[0];
    $('sBars').innerHTML = SETS5.map((s, i) => `<div class="${live_ && g.all[i] === top ? 'top' : ''}"><b>${g.all[i] < .0005 ? '0' : g.all[i] < .01 ? '1未満' : Math.round(g.all[i] * 100)}<small>%</small></b><u><s style="height:${Math.max(2, g.all[i] * 100).toFixed(0)}%"></s></u><i>設定${s}</i></div>`).join('');
    $('sSure').textContent = lo === 6 ? '設定6 濃厚' : lo > 1 ? `設定${lo}以上 濃厚` : no4 ? '設定4ではない 濃厚' : '';
    const e = (G.log || []).find(x => HINT[x.k].list[x.i][1] !== 'base'); $('sHint').textContent = e ? `最新のヒント：${HINT[e.k].list[e.i][0]}（${SaoSpec.MEAN[HINT[e.k].list[e.i][1]]}）` : live_ ? 'ヒントはまだ出ていません' : '当たりやヒントが出ると、動きます';
  }
  const shut = () => $('mData').classList.remove('on');
  function openData(g) {
    document.querySelectorAll('.modal').forEach(m => m.classList.remove('on')); $('dataT').textContent = g === 'my' ? '💰 マイデータ' : '📊 台データ';
    if (g === 'my') { if (mine !== 'my' && mine !== 'rank') mine = 'my'; } else if (mine !== 'hall') mine = '';
    $('mData').classList.add('on'); $('mData').firstChild.scrollTop = 0; Data.draw(true); pane();
  }
  function layout() {
    // 上の帯：‹🏠 → 名前 → 遊び方 → 台データ → マイデータ → 設定
    const bar = document.querySelector('.kbar'), how = bar.querySelector('[data-open="mHow"]'), set = bar.querySelector('[data-open="mSet"]:not(#tJump)'), dt = $('bData');
    bar.querySelector('b').innerHTML = 'ファントム・<br>バレット'; how.textContent = '📖'; how.setAttribute('aria-label', '遊び方'); set.textContent = '⚙️'; set.setAttribute('aria-label', '設定');
    dt.textContent = '📊 台データ'; dt.classList.add('hot'); dt.insertAdjacentHTML('afterend', '<button class="tOff hot" id="bMy">💰 マイデータ</button>'); dt.onclick = () => openData('unit'); $('bMy').onclick = () => openData('my');
    $('mHow').querySelector('h3').firstChild.data = '📖 遊び方';
    // 台の画面：番号 → 残りと回転率 → 4つの数字 → 差玉グラフ → 設定推測 → 大当たり履歴
    const sd = $('statDash'), old = sd.querySelector('.mini');
    document.body.insertAdjacentHTML('beforeend', '<div class="modal" id="mData"><div><h3><span id="dataT"></span><button class="mx" aria-label="閉じる">✕</button></h3></div></div>');
    const box = $('mData').firstChild; box.append($('dTabs'), $('dPane'), $('hPane')); box.querySelector('.mx').onclick = shut;
    sd.insertAdjacentHTML('beforebegin', `<div id="unitLbl">${NO}番台　KingAndoサウザンド</div>`);
    sd.insertAdjacentHTML('afterbegin', '<div class="sg"><div class="sc"><i>現在 / 総回転</i><b id="sCur"></b></div><div class="sc"><i>収支</i><b id="sBal"></b></div><div class="sc"><i>総投資</i><b id="sInv" class="neg"></b></div><div class="sc"><i>持ち玉</i><b id="sBalls"></b></div></div>'
      + '<div class="sCard"><div class="sh"><span>📈 差玉グラフ　<span id="gTop"></span></span><span id="sTop"></span></div><canvas id="graph"></canvas><div class="sf"><span>今日のこの台（日付が変わると0から）</span><span id="sPeak"></span></div></div>'
      + '<button class="sCard" id="sSet"><div class="sh"><span>🔍 設定推測</span><span id="sSure"></span></div><div id="sBars"></div><div class="sf"><span id="sHint"></span><span>くわしく ›</span></div></button>'
      + '<div class="sCard"><div class="sh"><span>📜 大当たり履歴</span></div><div id="sHist"></div></div>');
    $('sSet').onclick = () => { mine = ''; Data.tab = 'set'; openData('unit'); };
    $('sCur').append($('dCur'), $('dTot')); old.style.display = 'none';      // 初当たり・LT・差玉は、台データの窓で見る
  }
  function pane() {
    const el = $('hPane'); if (mine === 'rank') { el.innerHTML = `<div class="ka-wrap ka-th-${MID}"></div>`; KA.renderRanking(el.firstChild, { machine: MID }); } else if (mine === 'hall') { el.innerHTML = '<div></div>'; KA.mountHallPane(el.firstChild); } else if (mine === 'my') my(el);
  }
  const keyOf = (p) => p === 'd' ? dayOf() : p === 'y' ? KA.jst(Date.now() - 864e5).d : KA.jst().m;
  function my(el) {
    acc(); const L = R.life, b = per === 'a' ? L.all : per === 'm' ? L.months[keyOf('m')] : L.days[keyOf(per)], f = (n) => n0(n).toLocaleString(), t = (k, v, c = '') => `<div class="dc"><i>${k}</i><b class="${c}">${v}</b></div>`, pn = (v) => v > 0 ? 'pos' : v < 0 ? 'neg' : '', cnt = (c) => `${f(c)}回<small>${c ? '1/' + (b.spins / c).toFixed(1) : '—'}</small>`;
    let h = `<p class="none">${PER[per]}の記録は、まだありません</p>`;
    if (b && b.spins > 0) {
      const g = R.graph, mi = KA.MACHINES.findIndex(m => m.id === MID); let c;
      if (per === 'd' || per === 'y') { const k = keyOf(per), p = g.day === k ? g.p : g.prev && g.prev.day === k ? g.prev.p : []; c = KA.dayLine(p.map(x => [mi, x[1], x[0]]), PER[per] + 'の収支推移'); }
      else { const ks = Object.keys(L.days).sort().filter(k => (per === 'a' || k.slice(0, 6) === keyOf('m')) && (L.days[k].spins || L.days[k].profit)); let s = per === 'a' ? b.profit - ks.reduce((x, k) => x + L.days[k].profit, 0) : 0; c = KA.cumChart(ks.map(k => ({ k, day: n0(L.days[k].profit), cum: n0(s += L.days[k].profit) })), PER[per] + 'の収支推移', 'その日'); }
      h = `<div class="dgrid"><div class="dw"><div class="dc big"><i>${PER[per]}の収支（等価）</i><b class="${pn(b.profit)}">${KA.yen(b.profit)}</b></div></div></div><div class="ka-wrap ka-th-${MID}">${c}</div><div class="dgrid">${t('総回転', f(b.spins) + '回')}${t('初当たり', cnt(b.hits))}${t('LT突入', cnt(b.rushes))}${t('1500個の回数', f(b.loops) + '回')}${t('最高出玉', f(b.maxTotal) + '個')}${t('総獲得出玉', f(b.disp) + '個')}${t('最大連チャン', b.mc ? b.mc + '連' : '—')}${t('平均連チャン', b.rushes ? (b.rushHits / b.rushes).toFixed(1) + '連' : '—')}${t('最大ハマり', f(b.maxHama) + '回転')}${t('総投資', f(b.invest) + '円')}${t('瞬間最高', KA.yen(b.pk || 0), 'pos')}${t('瞬間最低', KA.yen(b.tr || 0), 'neg')}</div>`;
    }
    el.innerHTML = `<div class="seg" style="margin-bottom:6px">${Object.keys(PER).map(k => `<button data-per="${k}" class="${k === per ? 'on' : ''}">${PER[k]}</button>`).join('')}</div>${h}<p>この台（401〜406番）で打った分の合計です。テスト中の分は入りません。</p>`;
    el.querySelectorAll('[data-per]').forEach(x => x.onclick = () => { per = x.dataset.per; my(el); });
  }
  // 設定の「更新情報」。新しい物を上に足す
  const NEWS = [['2027年1月1日', ['ファントム・バレットが開店しました（401〜406番台）']]];
  function mountUI() {
    const st = document.createElement('style'), hide = (el) => { if (el) el.style.display = 'none'; };
    st.textContent = '#dock :is(#handle,#aHit,#aRush){font-size:min(17px,4.3vw);white-space:nowrap}#dTabs button{flex:1 1 auto!important;font-size:11px!important;white-space:nowrap}#dTabs[data-g=my] button:not([data-g=my]),#dTabs[data-g=unit] [data-g=my]{display:none}#mData section{background:none;padding:0}#mData>div{padding-bottom:20px}\
.kbar>div{padding:calc(6px + env(safe-area-inset-top)) 6px 6px}.kbar button{height:32px;min-height:32px;padding:0 7px;font-size:11px;line-height:1;font-weight:900;white-space:nowrap}.kbar #bHome{font-size:13px}.kbar b{font-size:10.5px;font-weight:900;line-height:1.2;margin-left:2px;text-overflow:clip}.kbar .hot{color:#fff;border-color:#ffc58a;background:linear-gradient(180deg,#f07f1d,#a83a0c)}@media (max-width:385px){.kbar>div{gap:3px}}@media (max-width:350px){.kbar b{font-size:0}}\
#unitLbl{text-align:center;font-size:11px;color:var(--mute);margin:4px 0 0}.sg{display:grid;grid-template-columns:1fr 1fr;gap:6px}.sc{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:7px 10px;display:flex;justify-content:space-between;align-items:center;gap:6px;line-height:1.35;min-height:44px}.sc i{font-style:normal;font-size:11px;color:var(--mute);font-weight:700;white-space:nowrap}.sc b{font-size:16px;font-weight:900;text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}.sc small{display:block;font-size:10.5px;color:#e0c48a;font-weight:700}#sBalls{color:#d4f54a}\
.sCard{margin-top:8px;background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:8px 10px}.sh,.sf{display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:12px;font-weight:800}.sf{font-size:10.5px;color:var(--mute);font-weight:700}#sSet{display:block;width:calc(100%);text-align:left;font:inherit;color:inherit}#sSure{color:#ffd257}#sHint{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#sSet .sf span:last-child{flex:none;color:#ffb04a}#sBars{display:grid;grid-template-columns:repeat(5,1fr);gap:8px;margin:6px 0}#sBars div{text-align:center;line-height:1.3}#sBars b{display:block;font-size:14px;font-variant-numeric:tabular-nums;white-space:nowrap}#sBars b small{font-size:10px}#sBars u{display:flex;align-items:flex-end;height:46px;border-radius:6px;background:#0007;overflow:hidden;text-decoration:none}#sBars s{display:block;width:100%;background:#8d7b68}#sBars i{font-style:normal;font-size:11px;color:var(--mute)}#sBars .top s{background:var(--or)}#sBars .top :is(b,i){color:#ffb04a}\
.sCard #graph{height:112px;margin:6px 0 4px;border-radius:10px;background:#0007;border:1px solid var(--line)}\
#sHist{margin-top:6px;display:flex;flex-direction:column;gap:4px}#sHist .hr{display:grid;grid-template-columns:1fr auto 1fr;gap:6px;align-items:center;font-size:12px;padding:5px 8px;border-radius:8px;background:#0004}#sHist span:last-child{text-align:right}#sHist b{font-size:11px;padding:1px 8px;border-radius:99px;background:#444}#sHist .lt b{background:#c2410c}#sHist .empty{font-size:12px;color:var(--mute);text-align:center;padding:8px}#hPane{font-size:13px}#hPane>p{color:var(--mute);margin:6px 0}#hPane[hidden]{display:none}.hIn{display:flex;gap:6px}.hIn input{flex:1;min-width:0;min-height:44px;padding:8px 10px;border-radius:10px;border:1px solid var(--line);background:#0006;color:var(--ink);font-size:16px}'; document.head.appendChild(st);
    $('dPane').insertAdjacentHTML('afterend', '<section id="hPane" hidden></section>');
    $('dTabs').addEventListener('click', (e) => { const h = e.target.dataset.ht; if (h) { mine = h; tabs(); pane(); } else if (e.target.dataset.dt) { mine = ''; tabs(); } });
    $('bHome').onclick = () => KA.leave(); layout();
    // 設定の画面：並びと形はグール999 と同じ。台の設定は選べない・見えない。テストはパスワードのあと
    hide($('setPick')); hide($('distT')); $('setNote').textContent = '401〜406番台は、毎朝、台ごとに設定が決まります。ゾロ目の日や7のつく日は、高い設定が入りやすくなります。全員同じ設定で、中身は次の日に「日別」で分かります。設定3はありません。回転率はどの台も1,000円18回転です。';
    hide($('wipe')); $('recNote').textContent = '記録はこの端末に残り、生涯収支とランキングに入ります。';
    $('setBtn').insertAdjacentHTML('afterend', '<div class="set"><h4>👤 名前・ランキング</h4><div class="hIn"><input id="hName" maxlength="10" placeholder="名前（10文字まで）"><button id="hOk">決定</button></div><p><label><input type="checkbox" id="hOn"> ランキングに参加する</label></p></div>');
    $('setTestBox').insertAdjacentHTML('beforebegin', '<div class="set"><h4>📢 お知らせ</h4><button id="hUpd">更新情報を見る</button></div>');
    $('hUpd').onclick = () => KA.overlay(`<h3>更新情報</h3><div style="max-height:55vh;overflow:auto;font-size:13px;line-height:1.7">${NEWS.map(([d, l]) => `<b>${d}</b><br>${l.map(x => '・' + x).join('<br>')}`).join('<br><br>')}</div><button class="ka-btn">閉じる</button>`, (ov, close) => ov.querySelector('button').onclick = close);
    $('hName').value = nameOf(); $('hOn').checked = onlineOn();
    $('hOk').onclick = () => { const n = $('hName').value.trim(); if (!n) return toast('名前を入れてください'); KA.setName(n); $('hName').value = nameOf(); flush(); pushBal(true); toast('名前を決めました'); };
    $('hOn').onchange = () => { R.set.online = $('hOn').checked; write(); if (onlineOn()) { flush(); pushBal(true); } };
    const on = $('tOn'); hide(on); on.insertAdjacentHTML('beforebegin', '<div class="hIn" id="hGate"><input id="hPw" type="password" inputmode="numeric" autocomplete="off" maxlength="8" placeholder="パスワード"><button id="hPwOk">開く</button></div>');
    $('hPwOk').onclick = () => { const ok = $('hPw').value === '0218'; $('hPw').value = ''; if (!ok) return toast('パスワードが違います'); hide($('hGate')); on.style.display = ''; };
  }

  function init() {
    KA.init({ machine: MID, isTest: () => testMode, isIdle, onDayEnd, onCap: () => stopAuto(),
      onSave: () => { if (!live()) return; save(); summary(); pushBal(true); },
      onLost: () => { hold_ = true; dead = true; try { stopAuto(); } catch (e) {} } });
    openUnit(); late(); ready = true; autoPush = +R.set.autoPush || 0;
    mountUI(); mark(); write(true); drawSet(); settle(); Data.draw(true); draw(); summary();
    setInterval(sync, 1000); setTimeout(() => { flush(); pushBal(false); }, 3000);
    // game.js の「閉じる時の保存」は、包む前の save を覚えている。試作の記録（saopb:save）を上書きしないよう、元に戻す
    addEventListener('pagehide', () => { try { if (load0 == null) localStorage.removeItem('saopb:save'); else localStorage.setItem('saopb:save', load0); } catch (e) {} });
    document.addEventListener('visibilitychange', () => { if (document.hidden && live()) { save(); summary(); pushBal(true); } });
  }
  init();
  return { on: true, setOf, rec: R, sync, acc };
})();
