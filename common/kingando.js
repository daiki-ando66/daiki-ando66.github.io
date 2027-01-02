// =========================================================================
// kingando.js : KingAndoサウザンド 共通部品（ホールと全部の台が読む）
//   約束ごと：KingAndo-SHARED_SPEC-v5.md
//   ka1.1：リコリコの回転率をリゼロと同じ中心（15.0）・下限・上限に
//   ka1.2：台の中の「ホール」タブを、その台の色（リゼロ＝焦げ茶と金、リコリコ＝紺と青）に合わせる
//   ka1.3：ランキング・生涯収支を、リゼロのランキングのような1行ずつの表に。絵文字をやめ、ホールも暗い色に
//   ka1.4：ランキングの人を押すと詳細。/life に最近14日の収支・最高出玉・台ごとのRUSH回数を足す。台の中のランキング（KA.renderRanking(root,{machine})）
//   ・プレイヤー（dayan:player）・財布（dayan:wallet）・回転率の元の値・各台のまとめ（dayan:m:*）
//   ・みんなのデータ（/hall/units）・生涯収支（/life）・ランキング画面・🏠ホールボタン・再読み込みの注意
//   ・テストモード中は、財布・まとめ・Firebase に一切書かない
//   ka2.0：みんなの履歴（/hall/feed/日付/id）。台で当たるたびに1件送る。RUSHはRUSHが終わった時に1件、RUSHにならなかった当たりは通常時に戻った時に1件
//   ka2.7：回転率をランキングの詳細に出さない。2027/1/1から、台の中心を少し下げ（rate.from）、1,000円ごとの揺れを広げる（KA.rateWobble）
//   ka2.3：グール999のランキング「その他」に「ハマり」（/ghoul999/bal の maxHama。ルールの変更なし）
//   ka2.4：ランキングは RUSH出玉を左に。開いた時もRUSH出玉から
//   ka2.5：グール999の詳細で、初当たりを図柄揃いとCHARGEに分けて出す
//   ka2.6：台が KA.track('hit', n, { feed: false }) で数だけ数え、単発が決まった所で KA.feedSingle() を呼べるように（CHARGE・チンアナゴを履歴に載せない。続けて当たっても抜けない）
//   ka2.2：グール999の回転率（scale）・ランキング・色を用意。開店は台の一覧の soon: true を消すだけ
//   ka2.13：ファントム・バレット（saopb）を用意。開店日は台の一覧の SAO_OPEN（1月1日）。その前は、お試し中だけ座れる
//   ka2.1：準備中の台の一覧（KA.SOON）。ホールに消灯で並べるだけで、座れない・データにも出ない
// =========================================================================
(function () {
  'use strict';
  if (window.KA) return;
  // =====================================================================
  // 0. お試し（設定 → テストモードのパスワードのあと、/?try=1 で始まる。同じタブの間だけ続く）：1月1日の勝負を先に試す
  //   記録（localStorage・indexedDB）は別の名前にし、Firebase へは一切つながず、この端末の中だけの見本で動かす
  // =====================================================================
  const TRY = (() => {
    let on = false, start = false;
    try { start = new URLSearchParams(location.search).get('try') === '1' && sessionStorage.getItem('ka:test') === '1'; if (start) sessionStorage.setItem('ka:try', '1'); on = sessionStorage.getItem('ka:try') === '1'; } catch (e) { return false; }
    if (!on) return false;
    const real = window.localStorage, P = 'try:', ks = () => Object.keys(real).filter(k => k.indexOf(P) === 0), wipe = () => ks().forEach(k => real.removeItem(k));
    const box = { getItem: k => real.getItem(P + k), setItem: (k, v) => real.setItem(P + k, v), removeItem: k => real.removeItem(P + k), clear: wipe, key: i => { const k = ks()[i]; return k ? k.slice(P.length) : null; }, get length() { return ks().length; } };
    const idb = window.indexedDB, D0 = window.Date, realFetch = window.fetch.bind(window);
    // つながりを切れない時は、お試しにしない（本物の記録を守る）
    try {
      Object.defineProperty(window, 'localStorage', { value: box, configurable: true });
      Object.defineProperty(window, 'indexedDB', { value: { open: (n, v) => idb.open(P + n, v), deleteDatabase: n => idb.deleteDatabase(P + n) }, configurable: true });
      if (window.localStorage !== box) throw 0;
    } catch (e) { try { sessionStorage.removeItem('ka:try'); } catch (e2) {} location.replace('/'); return false; }
    if (start) {
      wipe(); try { ['ghoul999'].forEach(n => idb.deleteDatabase(P + n)); } catch (e) {}
      box.setItem('~off', String(Math.max(0, D0.UTC(2027, 0, 1, 1) - D0.now())));       // 1月1日 10時（日本時間）から。過ぎていたら今の時刻
      try { history.replaceState(null, '', location.pathname); } catch (e) {}
    }
    const off = +box.getItem('~off') || 0;
    window.Date = class extends D0 { constructor(...a) { if (a.length) super(...a); else super(D0.now() + off); } static now() { return D0.now() + off; } };
    let db; try { db = JSON.parse(box.getItem('~db') || 'null'); } catch (e) {}
    const parts = (p) => p.split('/').filter(Boolean).map(decodeURIComponent), put = (p, v) => { const k = parts(p); let o = db; k.slice(0, -1).forEach(x => { o = o[x] = o[x] && typeof o[x] === 'object' ? o[x] : {}; }); if (v === null) delete o[k[k.length - 1]]; else o[k[k.length - 1]] = v; };
    const t = new D0(D0.now() + off + 9 * 3600e3).toISOString().slice(0, 10).replace(/-/g, '');
    if (!db) db = {};
    if (!db.life || !Object.values((db.life.day || {})[t] || {}).some(x => x.m && x.m.cap5ghoul999 && /^見本/.test(x.name))) {      // 見本の4人（内訳つき。[機種, 収支, 回転, RUSH, 打った玉]）
      [['見本A', 84000, 25000, 1, [['ghoul999', 121600, 1740, 3, 16500], ['rezero', -37600, 575, 1, 8500]], '2:0:600,2:-46000:612,2:52000:620,2:12000:640,2:121600:655,0:121600:660,0:76000:680,0:98000:690,0:84000:705'],
        ['見本B', 12400, 15600, 0, [['lycoreco', 12400, 945, 2, 15600]], '1:0:600,1:-32000:615,1:21000:625,1:-8000:640,1:12400:655'],
        ['見本C', -26800, 11200, 0, [['rezero', -26800, 755, 1, 11200]], '0:0:610,0:-31000:630,0:-2000:640,0:-26800:660'],
        ['見本D', -72000, 25000, 1, [['rezero', -47000, 800, 0, 11750], ['ghoul999', -25000, 1395, 1, 13250]], '0:0:600,0:-47000:640,2:-47000:645,2:-18000:660,2:-72000:690']].forEach(([name, profit, spins, rushes, L, line], i) => {
        const m = {}; L.forEach(([id, p, n, r, u]) => { m['cap5' + id] = { profit: p, spins: n, rushes: r, mx: u }; }); const bx = [[24000, 8, 3], [9000, 3, 2], [4500, 2, 1], [12000, 4, 3]][i]; m.cap5best = { profit: 0, spins: bx[2], rushes: bx[1], mx: bx[0] }; m.cap5bd1 = [{ profit: 0, spins: 5, rushes: 9000, mx: 0 }, { profit: 0, spins: 1, rushes: 6000, mx: 6000 }, { profit: 0, spins: 0, rushes: 3, mx: 0 }, { profit: 0, spins: 2, rushes: 6000, mx: 0 }][i];
        const e = { name, profit, spins: 1000, rushes: 0, ts: D0.now(), line, m: Object.assign({ cap5: { profit, spins, rushes } }, m) };
        put(`life/day/${t}/tryplayer${i}`, e); put(`life/month/${t.slice(0, 6)}/tryplayer${i}`, Object.assign({}, e, { m: Object.assign({ cap5: { profit, spins, rushes: 1 } }, m) })); });
    }
    if (!(db.hall && db.hall.units && Object.keys(db.hall.units).length > 2)) {      // 台ごとの見本データ（今日と、3日前まで）
      [0, 1, 2, 3].forEach(n => { const d = new D0(D0.now() + off + 9 * 3600e3 - n * 864e5).toISOString().slice(0, 10).replace(/-/g, '');
        [100, 200, 300].forEach(b => { for (let i = 1; i <= (b === 100 ? 8 : 6); i++) {
          if (Math.random() < (n ? .1 : .5)) continue;
          const o = { h: 0, r: 0, s: 0, m: 0, ts: D0.now() }, g = [[n ? 600 : 480, 0]], N = n ? 10 + Math.floor(Math.random() * 40) : 4 + Math.floor(Math.random() * 12); let v = 0;
          for (let j = 1; j <= N; j++) { o.s += 100; v -= 1400; if (Math.random() < .27) { o.h++; if (Math.random() < .5) { const w = 3000 + Math.floor(Math.random() ** 2 * 9) * 3000; o.r++; o.m = Math.max(o.m, w); v += w; } else v += 1500; } g.push([g[0][0] + j * (n ? 14 : 7), v]); }
          o.g = g.map(x => x.join(':')).join(','); put(`hall/units/${d}/${b + i}/tryplayer0`, o);
        } }); });
    }
    window.fetch = (u, o) => {
      const url = String(u && u.url || u); if (!/firebasedatabase\.app/.test(url)) return realFetch(u, o);
      const p = new URL(url).pathname.replace(/\.json$/, ''), m = ((o && o.method) || 'GET').toUpperCase();
      try {
        if (m === 'PATCH') { const b = JSON.parse(o.body); Object.keys(b).forEach(k => put(p + '/' + k, b[k])); } else if (m === 'PUT') put(p, JSON.parse(o.body)); else if (m === 'DELETE') put(p, null);
        if (m !== 'GET') box.setItem('~db', JSON.stringify(db));
      } catch (e) {}
      const v = m === 'GET' ? parts(p).reduce((x, k) => x == null ? undefined : x[k], db) : null;
      return Promise.resolve(new Response(JSON.stringify(v === undefined ? null : v), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    };
    return { end() { wipe(); try { sessionStorage.removeItem('ka:try'); } catch (e) {} location.replace('/'); } };
  })();
  const KA = window.KA = { VER: 'ka2.18' };
  KA.trying = !!TRY; KA.tryEnd = () => TRY && TRY.end();
  const FB = 'https://dayan66-default-rtdb.asia-southeast1.firebasedatabase.app';
  const YEN_PER_BALL = 4;

  // ---- 台の一覧（新しい台はここに1行足す） ----
  //   soon: true … 準備中。ホールに消灯で並べるだけで、座れない・記録しない・データやランキングにも出ない（KA.SOON に入る）
  //   台の順番は、収支の線の記録（台の番号）に使っているので入れ替えない
  const pad = (n) => String(n).padStart(2, '0');
  const SAO_OPEN = '20270101';  // ファントム・バレットの開店日（この日の0時から。空にすると準備中のまま。お試し中は開いている）
  const LIST = [
    { id: 'rezero', title: 'Re:ゼロ 鬼がかり2', short: 'リゼロ', path: '/re-zero-2/', color: '#c8102e', img: '/assets/rezero.webp',
      units: [101, 102, 103, 104, 105, 106, 107, 108], rate: { center: 15.0, from: { day: '20270101', center: 14.2 }, min: 12.0, max: 24.0 } },
    { id: 'lycoreco', title: 'リコリス・リコイル', short: 'リコリコ', path: '/lycoreco/', color: '#3b82f6', img: '/assets/lycoreco.webp',
      units: [201, 202, 203, 204, 205, 206], rate: { center: 15.0, from: { day: '20270101', center: 14.7 }, min: 12.0, max: 24.0 } },
    // グール999：ボーダー 30.3（リゼロの約1.9倍）なので、中心・揺れ（scale）・下限・上限を約1.9倍に
    { id: 'ghoul999', title: '東京喰種（グール999）', short: '喰種', path: '/ghoul999/', color: '#8b5cf6', img: '/assets/ghoul999.webp',
      units: [301, 302, 303, 304, 305, 306], rate: { center: 28.5, from: { day: '20270101', center: 27.0 }, min: 23.0, max: 45.0, scale: 1.9 } },
    { id: 'saopb', title: 'SAO ファントムバレット', short: 'SAO', path: '/saopb/', color: '#16a34a', img: '/assets/saopb.webp', soon: !(TRY || (SAO_OPEN && jst().d >= SAO_OPEN)),
      units: [401, 402, 403, 404, 405, 406] },      // 回転率はどの台も同じ（rate なし）。台ごとの違いは設定（saopb/hall-link.js の setOf）
  ];
  KA.MACHINES = LIST.filter(m => !m.soon);
  KA.SOON = LIST.filter(m => m.soon);
  const M = (id) => KA.MACHINES.find(m => m.id === id);
  const machineOfUnit = (no) => KA.MACHINES.find(m => m.units.includes(+no));
  KA.machineOfUnit = machineOfUnit; KA.machine = M;

  // ---- 小物 ----
  function jst(t) {
    const d = new Date((t == null ? Date.now() : t) + 9 * 3600e3), y = d.getUTCFullYear(), mo = d.getUTCMonth() + 1, da = d.getUTCDate();
    return { y, mo, da, d: `${y}${pad(mo)}${pad(da)}`, m: `${y}${pad(mo)}`, label: `${mo}/${da}`, dow: '日月火水木金土'[d.getUTCDay()] };
  }
  KA.jst = jst;
  const yesterdayKey = () => jst(Date.now() - 864e5).d;
  const prevMonthKey = () => { const k = jst(); let y = k.y, mo = k.mo - 1; if (mo < 1) { mo = 12; y--; } return `${y}${pad(mo)}`; };
  KA.prevMonthKey = prevMonthKey;
  // 週は月曜はじまり（日本時間）。back=1 で先週。未来の日は入れない
  function weekKeys(back) {
    const k = jst(), dow = (new Date(Date.UTC(k.y, k.mo - 1, k.da)).getUTCDay() + 6) % 7, out = [];
    for (let i = 0; i < 7; i++) { const x = jst(Date.now() + (i - dow - 7 * (back || 0)) * 864e5).d; if (x <= k.d) out.push(x); }
    return out;
  }
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  KA.esc = esc;
  const num = (v) => (Number.isFinite(+v) ? +v : 0);
  const yen = (v) => `${v > 0 ? '+' : v < 0 ? '−' : '±'}${Math.abs(Math.round(v)).toLocaleString()}円`;
  KA.yen = yen;
  function lsGet(k, def) { try { const s = localStorage.getItem(k); return s ? JSON.parse(s) : def; } catch (e) { return def; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function net(path, opt) {
    const ac = new AbortController(), tm = setTimeout(() => ac.abort(), 9000);
    return fetch(FB + path, Object.assign({ signal: ac.signal, cache: 'no-store' }, opt)).finally(() => clearTimeout(tm));
  }
  const okPid = (p) => /^[A-Za-z0-9]{8,24}$/.test(p || '');

  // ---- 台側の設定 ----
  let opts = { machine: null, isTest: () => false, isIdle: () => true, onDayEnd: null, onSave: null, onLost: null };
  const isTest = () => { try { return !!opts.isTest(); } catch (e) { return false; } };
  const isIdle = () => { try { return !!opts.isIdle(); } catch (e) { return false; } };

  // =====================================================================
  // 1. プレイヤー
  // =====================================================================
  function loadPlayer() {
    let p = lsGet('dayan:player', null);
    if (p && okPid(p.pid)) return p;
    const rz = lsGet('rezero-oni2:records', null), ly = lsGet('lycoreco:records', null);
    p = { pid: '', name: '', since: Date.now() };
    if (rz && okPid(rz.pid)) { p.pid = rz.pid; p.name = String(rz.lastName || '').slice(0, 10); }
    else if (ly && okPid(ly.pid)) p.pid = ly.pid;
    else p.pid = 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    lsSet('dayan:player', p);
    return p;
  }
  KA.player = loadPlayer();
  KA.setName = function (name) {
    const n = Array.from(String(name || '').trim()).slice(0, 10).join('');
    KA.player.name = n; lsSet('dayan:player', KA.player);
  };

  // =====================================================================
  // 2. 財布（持ち玉）
  // =====================================================================
  const TAB = Math.random().toString(36).slice(2, 10);
  function blankWallet() { return { day: jst().d, balls: 0, cash: 0, paid: 0, seat: null, played: {} }; }
  function readWallet() { const w = lsGet('dayan:wallet', null); return (w && typeof w === 'object' && w.day) ? Object.assign(blankWallet(), w) : blankWallet(); }
  let W = readWallet();
  function writeWallet() { if (isTest()) return; lsSet('dayan:wallet', W); }
  let invRef = null;     // 台の「投資の合計」の前回値（増えた分だけ現金に足す）
  KA.wallet = {
    get balls() { W = readWallet(); return Math.max(0, Math.floor(W.balls)); },
    get data() { W = readWallet(); return Object.assign({}, W); },
    profit(w) { w = w || readWallet(); return w.paid + Math.floor(w.balls) * YEN_PER_BALL - w.cash; },
    // 台から：今の持ち玉と、そのセッションの投資の合計を渡す（変わった分だけ反映）
    sync(balls, investTotal) {
      if (isTest() || !mine()) return;
      W.balls = Math.max(0, Math.floor(balls));
      const inv = Math.max(0, Math.round(investTotal || 0));
      if (invRef == null || inv < invRef) invRef = inv;
      if (inv > invRef) { W.cash += inv - invRef; invRef = inv; }
      if (W.seat && W.seat.tab === TAB) W.seat.at = Date.now();
      writeWallet(); lineTick(); capLive(W);
    },
    resetRef(inv) { invRef = inv || 0; },
    // ホールから：精算（持ち玉を換金。その日はそのまま続く）
    settle() {
      W = readWallet();
      if (seatBusy()) return { ok: false, msg: '台に座っている画面があるので精算できません' };
      const b = Math.floor(W.balls); if (b <= 0) return { ok: false, msg: '精算する持ち玉がありません' };
      W.paid += b * YEN_PER_BALL; W.balls = 0; writeWallet();
      return { ok: true, yen: b * YEN_PER_BALL, balls: b };
    }
  };
  const mine = () => !!(W.seat && W.seat.tab === TAB);
  function seatBusy() { const w = readWallet(); return !!(w.seat && w.seat.tab !== TAB && Date.now() - (w.seat.at || 0) < 8000); }
  KA.seatBusy = seatBusy;

  // =====================================================================
  // 2.5 10万円勝負（ka2.8）：1日に通常時で打てる玉を、全員10万円分（2万5千発）にそろえた成績
  //   ・その日の最初の1発から数える（全台合計）。現金で買った玉も持ち玉も同じ1発。RUSH・大当たりの玉は数えない
  //   ・打ち切ったら、その時の収支で成績が決まる。そのあとも普通に打てる（成績には入らない）
  //   ・台から：玉を減らす直前に KA.daySpend(使う玉, 今の持ち玉, 投資の合計) を呼ぶ
  //   ・dayan:cap = { 日付: { u:打った玉, b:数え始めの収支, p:成績(円), f:1＝打ち切り 2＝自分で確定 3＝日付が変わった } }
  //   ・送り先は /life/day・/life/month の m.cap5（profit＝成績、spins＝打った玉、rushes＝日別は決まったら1・月間は日数、mx＝決まった時刻）と、
  //     機種ごとの m.cap5rezero など（profit＝収支、spins＝回転、rushes＝RUSH回数、mx＝打った玉）。Firebaseのルールはそのまま
  // =====================================================================
  const CAP = 25000, CAP_FROM = '20270101', CAP_ID = 'cap5';
  let CD = null, capDirty = false;
  const capAll = () => { if (!CD || !mine()) CD = lsGet('dayan:cap', null) || {}; return CD; };      // 座っている間は、この画面の値が正しい
  //   ka2.18：70日より前は消すが、その前に月の合計（dayan:capm）へ足しておく。生涯収支の「10万円勝負」が減らないように
  const capAdd = (o, d) => { if (!(num(d.u) > 0)) return o; o.p += num(d.p); o.d += 1; if (num(d.p) > 0) o.w += 1; if (d.x && num(d.x.v) > num(o.x && o.x.v)) o.x = { v: d.x.v, c: d.x.c, i: d.x.i }; Object.keys(d.m || {}).forEach(id => { const q = o.m[id] || (o.m[id] = { p: 0, n: 0, r: 0 }); ['p', 'n', 'r'].forEach(f => q[f] += num(d.m[id][f])); }); return o; };
  const capZero = () => ({ p: 0, d: 0, w: 0, x: null, m: {} });      // p＝収支、d＝日数、w＝プラスの日、x＝最大の一撃、m＝機種ごと
  const capOld = () => lsGet('dayan:capm', null) || {};
  function capSum(hit) {      // hit(日か月のキー) が true の分を足す
    const a = capAll(), o = capZero(); Object.keys(a).forEach(k => hit(k) && capAdd(o, a[k]));
    const old = capOld(); Object.keys(old).forEach(k => { if (!hit(k)) return; const q = old[k]; o.p += num(q.p); o.d += num(q.d); o.w += num(q.w); if (q.x && num(q.x.v) > num(o.x && o.x.v)) o.x = q.x; Object.keys(q.m || {}).forEach(id => { const t = o.m[id] || (o.m[id] = { p: 0, n: 0, r: 0 }); ['p', 'n', 'r'].forEach(f => t[f] += num(q.m[id][f])); }); });
    return o;
  }
  function capSave() { const ks = Object.keys(CD).sort(), rm = ks.slice(0, Math.max(0, ks.length - 70)); if (rm.length) { const old = capOld(); rm.forEach(k => { const mo = k.slice(0, 6); capAdd(old[mo] || (old[mo] = capZero()), CD[k]); delete CD[k]; }); lsSet('dayan:capm', old); } capDirty = false; lsSet('dayan:cap', CD); }
  const capOn = (day) => day >= CAP_FROM;
  //   ・dayan:cap の m = { 機種: { p:収支, n:回転, u:打った玉, r:RUSH回数, r0:数え始めの RUSH回数 } }。収支は、動いた時に座っている機種に付ける（足すと p と同じ）
  const capM = (d, id) => { const m = d.m || (d.m = {}); return m[id] || (m[id] = { p: 0, n: 0, u: 0, r: 0, r0: capRN(id) }); };
  const capRN = (id) => { const S = summaryOf(id), b = S && S.days && S.days[W.day]; return b ? num(b.rushes) : 0; };
  //   ・d.x = { v:勝負の中で一番大きかったRUSHの出玉, c:連チャン, i:機種の番号（1から） }。送り先は m.cap5best（mx＝出玉、rushes＝連チャン、spins＝機種の番号、profit＝日付）。d.x.x は中身の数（rushDet）で、送り先は m.cap5bd1・m.cap5bd2 の spins・rushes・mx
  const capY = (n) => `${Math.max(0, Math.round(num(n) * YEN_PER_BALL)).toLocaleString()}円分`;      // 玉の数を「◯円分」で見せる
  const CAP_BEST = CAP_ID + 'best', BD = [CAP_ID + 'bd1', CAP_ID + 'bd2'];
  function capBest(v, o) { const c = o && o.chains; if (!mine()) return; const d = capAll()[W.day]; if (!d || d.f || !(d.u > 0) || !(v > num(d.x && d.x.v))) return; d.x = { v: Math.round(v), c: Math.round(num(c)), x: ((o && o.d) || []).slice(0, 6).map(n => Math.min(999999, Math.max(0, Math.round(num(n))))), i: KA.MACHINES.findIndex(m => m.id === opts.machine) + 1 }; capSave(); }
  // オスイチ：その日の勝負の1回転目で当たり（CHARGE・チンアナゴ止まりは数えない）。1日1回だけなので、台を移ってもやり直せない
  //   d.o = 機種の番号（1から）。送り先は m.cap5os（spins＝機種の番号）。割合は 初当たりの確率（リコリコはチンアナゴ止まり、グールは CHARGE 止まりを除く）
  const CAP_OS = CAP_ID + 'os', OS_N = { rezero: 350, lycoreco: 325, ghoul999: 990, saopb: 220 };
  function capOs() {
    if (isTest() || !mine()) return; const d = capAll()[W.day]; if (!d || d.f || d.o || !d.m || Object.values(d.m).reduce((t, x) => t + num(x.n), 0) !== 1) return;
    d.o = KA.MACHINES.findIndex(m => m.id === opts.machine) + 1; capSave(); KA.toast(`オスイチ達成！ 今日の1回転目で当たりました（${osTxt(opts.machine)}）`, 5000);
  }
  const osTxt = (id) => OS_N[id] ? `約${OS_N[id]}日に1回` : '';
  const bestOf = (r) => { const b = r.m && r.m[CAP_BEST]; return b && num(b.mx) > 0 ? { v: num(b.mx), c: num(b.rushes), m: KA.MACHINES[num(b.spins) - 1] || null, x: BD.reduce((a, k) => { const q = r.m[k]; return q ? a.concat(num(q.spins), num(q.rushes), num(q.mx)) : a; }, []) } : null; };
  function capSetP(d, p) { const id = opts.machine || d.lm; if (id) capM(d, id).p += p - num(d.p); d.p = p; }
  function capRush(d) { if (d && d.m) Object.keys(d.m).forEach(id => { const x = d.m[id]; x.r = Math.max(num(x.r), capRN(id) - num(x.r0)); }); }
  function capEnd(d, f) { d.f = f; d.e = Math.floor(((Date.now() + 9 * 3600e3) % 864e5) / 60000); try { lineMark(); } catch (e) {} }      // 決まった時刻と、その時のグラフの点を残す
  function capLive(w) { const d = capAll()[w.day]; if (d && !d.f && d.u > 0) { const p = KA.wallet.profit(w) - num(d.b); if (p !== d.p) { capSetP(d, p); capDirty = true; } } if (capDirty) { capRush(d); capSave(); } if (rtDirty) { rtDirty = false; lsSet('dayan:rot', RT); } capBar(); }
  let cbQ = false;
  const capBarSoon = () => { if (cbQ) return; cbQ = true; requestAnimationFrame(() => { cbQ = false; capBar(); }); };      // まとめて何回転しても、描くのは1コマに1回
  KA.daySpend = function (cost, balls, investTotal) {
    if (isTest() || !KA.unit || !mine() || !(cost > 0)) return;
    const x = rotUnit(); x.n++; x.b += cost; rtDirty = true; capBarSoon();
    if (!capOn(W.day)) return;
    const a = capAll(); let d = a[W.day];
    if (d && d.f) return;
    if (!d) { KA.wallet.sync(balls, investTotal); d = a[W.day] = { u: 0, b: KA.wallet.profit(W), p: 0 }; }
    d.no = KA.unit; if (opts.machine) d.lm = opts.machine;
    if (d.u + cost > CAP) {                      // この1回転は打てない＝ここまでの収支で決まり（当たりの出玉は受け取り済み）
      KA.wallet.sync(balls, investTotal); capLive(W); capEnd(d, 1); capSave();
      setTimeout(() => { try { opts.onCap && opts.onCap(); opts.onSave && opts.onSave(); capRush(d); capSave(); } catch (e) {} KA.pushLife(true); capResult(d); }, 0);
      return;
    }
    const l0 = CAP - d.u; d.u += cost; if (d.lm) { const x = capM(d, d.lm); x.n++; x.u += cost; } capDirty = true; const l1 = CAP - d.u;
    [12500, 5000, 2500].forEach(x => { if (l0 > x && l1 <= x) KA.toast(`10万円勝負：残り ${x * YEN_PER_BALL / 1e4}万円分`, 3000); });
  };
  // 成績の発表（打ち切り・自分で確定）。順位は送ったあとに読み直して出す
  function capResult(d) {
    const t = setInterval(() => { if (!isIdle()) return; clearInterval(t);
      overlay(`<h3>${d.f === 1 ? '10万円分を打ち切りました' : '今日の成績を確定しました'}</h3><div style="font-size:12px;color:#8a5a5a">今日の10万円勝負の成績</div><div class="ka-big ${d.p < 0 ? 'ka-neg' : 'ka-pos'}">${yen(d.p)}</div>${(l => l ? `<div style="font-weight:900;font-size:15px;margin:2px 0 6px">${luckTxt(l)}${rareOf({ m: capEntry(W.day) }).map(y => awTag(y.t)).join('')}</div>` : '')(luckOf({ spins: Math.round(d.u), profit: d.p }))}<div class="ka-crank">順位を確認中…</div><div class="ka-note">今日の勝負はここまで。このあとは今まで通り、好きなだけ打てます（成績には入りません）。</div><button class="ka-btn" data-a="go">このまま打つ</button><button class="ka-btn ka-alt" data-a="rk">ランキングを見る</button>`, (ov, close) => {
        ov.querySelector('[data-a=go]').onclick = close;
        ov.querySelector('[data-a=rk]').onclick = () => { close(); if (typeof KA.onCapRank === 'function') return KA.onCapRank(); try { sessionStorage.setItem('dayan:goCap', '1'); } catch (e) {} if (!KA.leave()) { try { sessionStorage.removeItem('dayan:goCap'); } catch (e) {} } };
        setTimeout(async () => { const el = ov.querySelector('.ka-crank'), r = await capRank(); if (el) el.textContent = r ? `今のところ ${r.n}人中 ${r.i}位` : ''; }, 1500);
      });
    }, 400);
  }
  async function capRank() {
    KA.clearBoards(); const rows = (await getBoard(`/life/day/${jst().d}`, 'spins')).filter(r => r.m && r.m[CAP_ID] && num(r.m[CAP_ID].spins) > 0).sort((x, y) => num(y.m[CAP_ID].profit) - num(x.m[CAP_ID].profit));
    const i = rows.findIndex(r => r._id === KA.player.pid); return i < 0 ? null : { i: i + 1, n: rows.length };
  }
  // 台の画面の細い帯（数字のパネルの上。3台とも #statDash がある）
  //   1回転ごとに、残り玉・ゲージ・回転率を本当の値まで滑らかに動かす（変わっている間だけ動き、止まれば何もしない）
  const CB = { on: false, el: null, mode: '', left: 0, r: null, fl: 0, fr: null, tl: 0, tr: null, t0: 0, ms: 0 };
  const cbTxt = (el, t) => { if (el && el.textContent !== t) el.textContent = t; };
  function capBar() {
    if (!KA.unit || isTest()) return;
    let el = document.getElementById('kaCapBar');
    if (!el) { const s = document.getElementById('statSlot') || document.getElementById('statDash'); if (!s) return; injectCSS(); el = document.createElement('div'); el.id = 'kaCapBar'; s.parentNode.insertBefore(el, s); }
    const c = KA.cap(), r = KA.unitRate(), mode = !c.on ? 'off' : c.fin ? 'fin' + c.profit : 'live';
    if (el !== CB.el || mode !== CB.mode) {      // 形が変わる時だけ作り直し、その時はすぐ今の値にする
      CB.el = el; CB.mode = mode; CB.left = CB.tl = c.left; CB.r = CB.tr = r; CB.ms = 0;
      el.innerHTML = (mode === 'live' ? '<span></span><i><u></u></i>' : mode === 'off' ? '' : `<span>勝負終了 ${yen(c.profit)}</span>`) + '<b></b>';
      capBarPaint();
    } else if (c.left !== CB.tl || r !== CB.tr) {
      CB.fl = CB.left; CB.fr = CB.r == null ? r : CB.r; CB.tl = c.left; CB.tr = r; CB.t0 = performance.now(); CB.ms = Math.min(1200, Math.max(250, Math.abs(CB.tl - CB.left) * .6));
      if (!CB.on) { CB.on = true; requestAnimationFrame(capBarStep); }
    }
  }
  function capBarStep(now) {
    const k = CB.ms ? Math.min(1, Math.max(0, (now - CB.t0) / CB.ms)) : 1;
    CB.left = CB.fl + (CB.tl - CB.fl) * k; CB.r = CB.tr == null ? null : CB.fr + (CB.tr - CB.fr) * k;
    if (k >= 1 || !CB.ms) { CB.left = CB.tl; CB.r = CB.tr; }
    CB.on = k < 1; capBarPaint(); if (CB.on) requestAnimationFrame(capBarStep);
  }
  function capBarPaint() {
    const el = CB.el, u = el.querySelector('u');
    if (u) { cbTxt(el.querySelector('span'), `残り ${capY(CB.left)}`); u.style.width = (CB.left / CAP * 100).toFixed(2) + '%'; }
    cbTxt(el.querySelector('b'), `回転率 ${CB.r ? CB.r.toFixed(1) : '−'}`);
  }
  // 座っている台の、今日の実測回転率（1,000円＝250発あたり。自分が打った分だけ。1,000円分打つまでは出さない）
  //   dayan:rot = { day, u: { 台番号: { n:回転, b:使った玉 } } }
  let RT = null, rtDirty = false;
  function rotUnit() { if (!RT) RT = lsGet('dayan:rot', null) || { day: '', u: {} }; if (RT.day !== W.day) RT = { day: W.day, u: {} }; return RT.u[KA.unit] || (RT.u[KA.unit] = { n: 0, b: 0 }); }
  KA.unitRate = () => { if (!KA.unit) return null; const x = rotUnit(); return x.b >= 250 ? x.n / x.b * 250 : null; };
  KA.cap = function () {                         // 今日の状態（ホール・台の画面用）
    const w = mine() ? W : readWallet(), day = jst().d, d = w.day === day ? capAll()[day] : null;
    if (!d) return { on: capOn(day), left: CAP, used: 0, profit: 0, fin: 0, no: 0 };
    return { on: capOn(day), left: Math.max(0, Math.ceil(CAP - d.u)), used: Math.round(d.u), profit: d.f || !(d.u > 0) ? num(d.p) : KA.wallet.profit(w) - num(d.b), fin: num(d.f), no: num(d.no) };
  };
  KA.capFinish = function () {
    if (isTest()) return false;
    if (!mine() && seatBusy()) { KA.toast('台に座っている画面があるので確定できません'); return false; }
    if (!isIdle()) { KA.toast('当たりが終わってから確定できます'); return false; }
    if (mine()) { try { opts.onSave && opts.onSave(); } catch (e) {} } else W = readWallet();
    capLive(W); const d = capAll()[W.day]; if (!d || d.f || !(d.u > 0) || W.day !== jst().d) return false;
    capRush(d); capEnd(d, 2); capSave(); capBar(); KA.pushLife(true); capResult(d); return true;
  };
  // 日付が変わった時：その日の成績を決めて、最後の値を送る
  function capClose(day, profit) {
    const d = capAll()[day]; if (!d || !(d.u > 0)) return;
    if (!d.f) { capSetP(d, profit - num(d.b)); capRush(d); d.f = 3; capSave(); }
    if (okPid(KA.player.pid)) net(`/life/day/${day}/${KA.player.pid}/m.json`, { method: 'PATCH', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(capEntry(day)) }).catch(() => {});
  }
  function capEntry(key) {                       // key：8けた＝その日、6けた＝その月の合計
    const a = capAll(), ds = Object.keys(a).filter(k => k.indexOf(key) === 0 && a[k].u > 0); if (!ds.length) return null;
    const sum = (f) => Math.round(ds.reduce((s, k) => s + num(a[k][f]), 0));
    const out = {}, dn = key.length === 8 ? a[key] : null;
    out[CAP_ID] = { profit: sum('p'), spins: Math.min(CAP * ds.length, sum('u')), rushes: dn ? (dn.f ? 1 : 0) : ds.length };
    if (dn && dn.e != null) out[CAP_ID].mx = dn.e + 1;                       // 決まった時刻（0時からの分＋1）
    const ok = ds.filter(k => a[k].o); if (ok.length) out[CAP_OS] = { profit: 0, spins: a[ok[0]].o, rushes: ok.length };
    const bk = ds.filter(k => a[k].x && a[k].x.v > 0).sort((x, y) => a[y].x.v - a[x].x.v)[0], bx = bk && a[bk].x;
    if (bx) { out[CAP_BEST] = { profit: +bk, spins: bx.i, rushes: Math.min(3000, bx.c), mx: Math.min(20000000, bx.v) }; BD.forEach((id, i) => { const q = (bx.x || []).slice(i * 3, i * 3 + 3); if (q.some(n => n > 0)) out[id] = { profit: 0, spins: num(q[0]), rushes: num(q[1]), mx: num(q[2]) }; }); }
    KA.MACHINES.forEach(m => { const L = ds.map(k => a[k].m && a[k].m[m.id]).filter(Boolean), t = (f) => Math.round(L.reduce((s, x) => s + num(x[f]), 0)); if (L.length) out[CAP_ID + m.id] = { profit: t('p'), spins: Math.max(0, t('n')), rushes: Math.max(0, t('r')), mx: Math.min(20000000, Math.max(0, t('u'))) }; });
    return out;
  }
  // メーターはどの画面でも「残り」。満タンから始まり、打つと減って、打ち切りで空になる
  //   ka2.17：終わった人（打ち切り・自分で確定・昨日の人）は、残りがあっても空のゲージにそろえる
  const capOver = (c, past) => past || num(c.rushes) > 0 || num(c.spins) >= CAP - 30;
  const endTxt = (c) => num(c.spins) >= CAP - 30 ? '打ち切り' : '終了';
  const raceBar = (c, past) => { const l = capOver(c, past) ? 0 : CAP - num(c.spins); return `<div class="ka-race"><i style="width:${(l <= 30 ? 0 : Math.min(100, l / CAP * 100)).toFixed(1)}%"></i></div>`; };
  // 今日のレースの上位（ホールのトップ用）。誰もいなければ空
  //   per＝d（今日）・w（今週）・m（今月）。今週・今月は、毎日の成績の合計
  KA.raceTop = async function (n, per) {
    if (!capOn(jst().d)) return '';
    const day = per !== 'w' && per !== 'm', rows = (await (per === 'w' ? weekBoard('/life', 'spins', weekKeys()) : getBoard(per === 'm' ? `/life/month/${jst().m}` : `/life/day/${jst().d}`, 'spins'))).filter(r => r.m && r.m[CAP_ID] && num(r.m[CAP_ID].spins) > 0).map(r => ({ r, c: r.m[CAP_ID] })).sort((a, b) => num(b.c.profit) - num(a.c.profit)), tags = await awTags();
    return rows.slice(0, n).map((x, i) => `<div class="rr ${x.r._id === KA.player.pid ? 'me' : ''}"><b>${i + 1}</b><div><span class="ka-nt"><q>${esc(x.r.name || '名無し')}</q>${awTag((day && (rareOf(x.r)[0] || {}).t) || (tags[x.r._id] || [])[0])}</span><small>${!day ? `${num(x.c.rushes)}日参加` : capOver(x.c) ? endTxt(x.c) : `挑戦中・残り${capY(CAP - num(x.c.spins))}`}</small>${day ? raceBar(x.c) : ''}</div><em class="${num(x.c.profit) < 0 ? 'ka-neg' : 'ka-pos'}">${yen(num(x.c.profit))}</em></div>`).join('');
  };
  // 残りと成績の札。root の中に描く（ホールのトップ・台のホールタブ）
  KA.mountCap = function (root) {
    injectCSS(); if (!root) return;
    const c = KA.cap(), hall = !opts.machine && typeof KA.onCapPick === 'function';
    if (!c.on) { root.innerHTML = '<div class="ka-cap"><div class="t"><b>10万円勝負</b><span>1月1日 0時スタート</span></div><p>1日に使えるのは全員10万円分。どの台で使うかの勝負です。</p></div>'; return; }
    const st = c.fin === 1 ? '打ち切り' : c.fin ? '終了' : `残り ${capY(c.left)}`;
    root.innerHTML = `<div class="ka-cap"><div class="t"><b>10万円勝負</b><span>${st}</span></div><div class="g"><i style="width:${(c.fin ? 0 : c.left / CAP * 100).toFixed(1)}%"></i></div><div class="t"><span>今日の成績</span><b class="${c.profit < 0 ? 'ka-neg' : c.profit > 0 ? 'ka-pos' : ''}">${yen(c.profit)}</b></div>${c.fin ? '<p>成績は決まりました。このあとも普通に打てます。</p>' : (hall ? `<button class="go" data-c="go">${c.used && c.no ? `${c.no}番で続きを打つ` : '勝負台を選ぶ'}</button>` : '') + (c.used ? '<button data-c="fin">ここでやめて成績を確定</button>' : hall ? '' : '<p>打ち始めると、自動で参加になります。</p>')}</div>`;
    const go = root.querySelector('[data-c=go]'); if (go) go.onclick = () => { if (!(c.used && c.no)) return KA.onCapPick(); if (seatBusy()) return KA.toast('別の画面で台に座っています。そちらを閉じてから来てください'); KA.sit(c.no); };
    const b = root.querySelector('[data-c=fin]'); if (!b) return; let arm = 0;
    b.onclick = () => {
      if (!arm) { arm = Date.now(); b.textContent = 'もう一度押すと確定（取り消せません）'; setTimeout(() => { arm = 0; if (b.isConnected) b.textContent = 'ここでやめて成績を確定'; }, 3500); return; }
      if (Date.now() - arm < 350) return;
      KA.capFinish();
      KA.mountCap(root);
    };
  };

  // お試し中の札。押すと、残りを減らす・やめる
  if (TRY) {
    const mount = () => {
      injectCSS(); const b = document.createElement('button'); b.id = 'kaTry'; b.textContent = 'お試し中'; if (!KA.MACHINES.some(m => location.pathname.indexOf(m.path) === 0)) b.className = 'hall'; document.body.appendChild(b);
      b.onclick = () => overlay('<h3>お試し中</h3><div style="font-size:13px;line-height:1.7">1月1日の画面を先に試せます。ここでの記録は、本物の記録やランキングには入りません。「見本」の人は仮のデータです。</div><button class="ka-btn" data-a="cut">残りを4,000円分にする</button><button class="ka-btn ka-alt" data-a="end">お試しをやめる</button><button class="ka-btn ka-alt" data-a="no">閉じる</button>', (ov, close) => {
        ov.querySelector('[data-a=no]').onclick = close; ov.querySelector('[data-a=end]').onclick = () => TRY.end();
        ov.querySelector('[data-a=cut]').onclick = () => { close(); const d = mine() && capAll()[W.day]; if (!d || d.f) return KA.toast(d ? '今日の勝負は終わっています' : '台に座って、1回転打ってから押してください'); d.u = Math.max(d.u, CAP - 1000); capSave(); capBar(); KA.toast('残りを4,000円分にしました'); };
      });
    };
    if (document.body) setTimeout(mount, 0); else document.addEventListener('DOMContentLoaded', mount);
  }

  // ---- 日付が変わったときの自動精算 ----
  function settleDay() {
    W = readWallet();
    const today = jst().d;
    if (W.day === today) return null;
    const day = W.day, rep = { day, cash: W.cash, paid: W.paid + Math.floor(W.balls) * YEN_PER_BALL, at: Date.now(), m: {}, seen: false };
    rep.profit = rep.paid - rep.cash;
    capClose(day, rep.profit);
    const cd = capAll()[day]; if (cd && cd.u > 0) rep.cap = Math.round(cd.p);
    KA.MACHINES.forEach(m => {
      const s = summaryOf(m.id), b = s && s.days && s.days[day];
      if (b && (b.spins || b.profit || b.invest)) rep.m[m.id] = { profit: num(b.profit), spins: num(b.spins), rushes: num(b.rushes), units: (W.played && W.played[m.id]) || [] };
    });
    const reps = lsGet('dayan:reports', []); if (!reps.some(r => r.day === day)) { reps.unshift(rep); lsSet('dayan:reports', reps.slice(0, 30)); }
    const seat = W.seat; W = blankWallet(); W.seat = seat;
    if (seat && opts.machine) { W.played[opts.machine] = [KA.unit]; }
    writeWallet(); invRef = null;
    return rep;
  }
  function checkDay() {
    if (isTest()) return;
    const w = readWallet(); if (w.day === jst().d) return;
    if (opts.machine && !isIdle()) return;        // RUSH中などは、通常時に戻るまで待つ
    const rep = settleDay();
    if (opts.machine && typeof opts.onDayEnd === 'function') { try { opts.onDayEnd(); } catch (e) {} }
    if (rep) showPendingReport();
  }
  KA.checkDay = checkDay;
  KA.reports = () => lsGet('dayan:reports', []);

  // =====================================================================
  // 3. 回転率の元の値（台番号×日付。前日の調子を引き継ぐ）
  // =====================================================================
  const EPOCH = Date.UTC(2026, 11, 1);
  const hash = (s) => { let h = 2166136261 >>> 0; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0; return h; };
  const rng = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const gauss = (r) => { let u = r(); if (u < 1e-12) u = 1e-12; return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); };
  const isAnniv = (mo, da) => mo === 2 && da === 18;      // 周年（2月18日）
  const isEventDay = (mo, da) => isAnniv(mo, da) || mo === da || da === 11 || da === 22 || da % 10 === 7;
  KA.isEventDay = (t) => { const k = jst(t); return isEventDay(k.mo, k.da); };
  KA.isAnniv = (t) => { const k = jst(t); return isAnniv(k.mo, k.da); };
  KA.isZoro = (t) => { const k = jst(t); return k.mo === k.da || k.da === 11 || k.da === 22; };
  const RATE_UP = { '20270101': 1.3 };      // その日だけの底上げ（リニューアルの日。周年は毎年同じだけ）。次の日には残らない
  const rateMemo = {};
  function machineRates(mid, dayKey) {
    const m = M(mid); if (!m || !m.rate) return {};
    let st = rateMemo[mid];
    if (!st) st = rateMemo[mid] = { i: -1, base: {}, ev: {}, prevEv: false, out: {} };
    if (st.out[dayKey]) return st.out[dayKey];
    const y = +dayKey.slice(0, 4), mo = +dayKey.slice(4, 6), da = +dayKey.slice(6, 8);
    const target = Math.round((Date.UTC(y, mo - 1, da) - EPOCH) / 864e5);
    if (target < 0) return {};
    if (target < st.i) { st = rateMemo[mid] = { i: -1, base: {}, ev: {}, prevEv: false, out: {} }; }
    while (st.i < target) {
      st.i++;
      const t = new Date(EPOCH + st.i * 864e5), tmo = t.getUTCMonth() + 1, tda = t.getUTCDate(), key = `${t.getUTCFullYear()}${pad(tmo)}${pad(tda)}`;
      const ev = isEventDay(tmo, tda), after = st.prevEv && !ev;
      const isl = rng(hash(`isl:${mid}:${key}`))() < 0.15;
      const hk = m.units[Math.floor(rng(hash(`hk:${mid}:${key}`))() * m.units.length)];
      const res = {}, center = m.rate.from && key >= m.rate.from.day ? m.rate.from.center : m.rate.center;     // ka2.7：from.day から中心を変える（前の日の値は変わらない）
      m.units.forEach(no => {
        const r = rng(hash(`${no}:${key}`));
        let base = st.base[no] || 0;
        const keepRoll = r(), smallRoll = r(), g1 = gauss(r), g2 = gauss(r);
        if (after && keepRoll > 0.65 && st.ev[no] != null) base = st.ev[no];
        base = smallRoll < 0.75 ? base * 0.9 + g1 * 0.9 : base * 0.4 + g1 * 2.2;
        st.base[no] = base;
        let x = base;
        if (ev) { x = base + 2.6 + g2 * 1.0; st.ev[no] = x; }
        let extra = RATE_UP[key] || (isAnniv(tmo, tda) ? 1.3 : 0);
        if (no % 10 === tda % 10) extra += 0.8;
        if (isl) extra += 1.0;
        if (no === hk) extra += 2.0;
        res[no] = Math.min(m.rate.max, Math.max(m.rate.min, center + (x + extra) * (m.rate.scale || 1)));
      });
      st.prevEv = ev; st.out[key] = res;
    }
    return st.out[dayKey] || {};
  }
  KA.rateBase = function (no, dayKey) {
    no = +(no || KA.unit); const m = machineOfUnit(no); if (!m) return null;
    return machineRates(m.id, dayKey || jst().d)[no];
  };
  // ka2.7：1,000円（250玉）ごとの回り方。元の値を中心に、実機の入賞のばらつきと同じくらい（16回転で約±4）揺らす。
  //   上下を同じ幅で切るので、平均は元の値のまま。始まる日より前は null（台は今までの揺れを使う）
  const WOBBLE_FROM = '20270101';
  KA.rateWobble = function (base, dayKey) {
    if (!(base > 0) || (dayKey || jst().d) < WOBBLE_FROM) return null;
    let g; do { g = gauss(Math.random); } while (Math.abs(g) > 2.2);
    return base + g * 1.1 * Math.sqrt(base);
  };

  // =====================================================================
  // 4. 各台のまとめ（生涯収支のもと）
  // =====================================================================
  const SUMF = ['spins', 'hits', 'rushes', 'invest', 'profit'];
  function pickB(b) { b = b || {}; return { spins: num(b.spins), hits: num(b.hits), rushes: num(b.rushes), invest: num(b.invest), profit: num(b.profit), maxTotal: num(b.maxTotal != null ? b.maxTotal : b.maxDisp), maxHama: num(b.maxHama) }; }
  function fromRezeroRecords() {
    const d = lsGet('rezero-oni2:records', null); if (!d || !d.life) return null;
    const L = d.life, days = {}, months = {};
    Object.keys(L.days || {}).sort().slice(-60).forEach(k => days[k] = pickB(L.days[k]));
    Object.keys(L.months || {}).forEach(k => months[k] = pickB(L.months[k]));
    return { id: 'rezero', title: M('rezero').title, updatedAt: num(d.savedAt), all: pickB(L.all), days, months };
  }
  function summaryOf(id) {
    const s = lsGet('dayan:m:' + id, null);
    if (id === 'rezero') { const r = fromRezeroRecords(); if (r && (!s || r.updatedAt >= num(s.updatedAt))) return r; }
    return s;
  }
  KA.summaryOf = summaryOf;
  KA.summary = function (obj) {
    if (isTest() || !obj || !opts.machine) return;
    const o = { id: opts.machine, title: (M(opts.machine) || {}).title, ver: obj.ver || '', updatedAt: Date.now(), all: pickB(obj.all), days: {}, months: {} };
    Object.keys(obj.days || {}).sort().slice(-60).forEach(k => o.days[k] = pickB(obj.days[k]));
    Object.keys(obj.months || {}).forEach(k => o.months[k] = pickB(obj.months[k]));
    lsSet('dayan:m:' + opts.machine, o);
  };
  function lifeTotals(per) {      // per: 'd' 今日 / 'y' 昨日 / 'm' 今月 / 'a' 通算
    const k = jst(), key = per === 'd' ? k.d : per === 'y' ? yesterdayKey() : per === 'm' ? k.m : per === 'pm' ? prevMonthKey() : null;
    const out = { profit: 0, spins: 0, rushes: 0, hits: 0, invest: 0, m: {} };
    KA.MACHINES.forEach(m => {
      const s = summaryOf(m.id); if (!s) return;
      const yb = () => { const L = yearKeys(per === 'py' ? 1 : 0).map(x => (s.months || {})[x]).filter(Boolean), o = {}; if (!L.length) return null; SUMF.forEach(f => o[f] = L.reduce((t, x) => t + num(x[f]), 0)); return o; };
      const b = isYr(per) ? yb() : per === 'a' ? s.all : (per === 'm' || per === 'pm') ? (s.months || {})[key] : (s.days || {})[key];
      if (!b) return;
      out.m[m.id] = pickB(b);
      SUMF.forEach(f => out[f] += num(b[f]));
    });
    return out;
  }
  KA.lifeTotals = lifeTotals;

  // =====================================================================
  // 5. みんなのデータ（/hall/units）
  // =====================================================================
  function readUD() { const u = lsGet('dayan:ud', null); const d = jst().d; return (u && u.day === d) ? u : { day: d, u: {} }; }
  let udSentAt = 0, udDirty = false, udLastSpins = 0;
  KA.track = function (kind, v) {
    if (isTest() || !KA.unit) return;
    const U = readUD(), c = U.u[KA.unit] || (U.u[KA.unit] = { h: 0, r: 0, s: 0, m: 0 });
    if (kind === 'spin') c.s += Math.max(0, Math.round(v || 0));
    else if (kind === 'hit') c.h += Math.max(0, Math.round(v || 1));
    else if (kind === 'rush') { c.r += 1; c.m = Math.max(c.m, Math.round(v || 0)); }
    if (kind === 'hit') { const x = arguments[2]; if (!(x && x.feed === false)) feedHit(); } else if (kind === 'rush') { capOs(); capBest(num(v), arguments[2]); feedRush(v, arguments[2]); }
    lsSet('dayan:ud', U); udDirty = true;
    if (kind === 'rush' || c.s - udLastSpins >= 100) sendUD(false);
  };
  function sendUD(keep) {
    if (isTest() || !KA.unit || !udDirty || !okPid(KA.player.pid)) return;
    const U = readUD(), c = U.u[KA.unit]; if (!c) return;
    udDirty = false; udLastSpins = c.s; udSentAt = Date.now();
    try { net(`/hall/units/${U.day}/${KA.unit}/${KA.player.pid}.json`, { method: 'PUT', keepalive: !!keep, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ h: c.h, r: c.r, s: c.s, m: c.m, ts: Date.now() }, c.g && c.g.length >= 2 ? { g: ugStr(c.g, c.s) } : {})) }).catch(() => {}); } catch (e) {}
  }
  KA.sendUnitData = () => sendUD(false);
  // ka2.0：みんなの履歴。当たり → RUSHになったら RUSHの終わりに「RUSH」1件、ならなかったら通常時に戻ったところで「当たり」1件
  //   /hall/feed/{日付}/{id} = { name, mid, no, k:'h'|'r', disp, chains, ud, ts }  名前が無い人は「名無し」で送る
  let feedPend = 0, feedIdle = 0, feedRushAt = 0;
  function feedHit() { if (!feedPend && Date.now() - feedRushAt > 8000) { feedPend = Date.now(); feedIdle = 0; } }
  function feedRush(disp, x) { feedPend = 0; feedRushAt = Date.now(); x = x || {}; feedSend({ k: 'r', disp: num(disp), chains: num(x.chains), ud: num(x.ud) }); }
  function feedTick() {             // 通常時に4秒いたら「RUSHにならなかった当たり」として送る
    if (!feedPend) return;
    if (!isIdle()) { feedIdle = 0; return; }
    if (++feedIdle >= 3) { feedPend = 0; feedSend({ k: 'h', disp: 0, chains: 0, ud: 0 }); }
  }
  function feedSend(e) {
    if (isTest() || !KA.unit || !opts.machine || !okPid(KA.player.pid)) return;
    const ts = Date.now(), id = KA.player.pid + '_' + ts.toString(36);
    const v = { name: (KA.player.name || '名無し').slice(0, 12), mid: opts.machine, no: KA.unit, k: e.k, disp: Math.min(20000000, Math.max(0, Math.round(e.disp))), chains: Math.min(3000, Math.max(0, Math.round(e.chains))), ud: Math.min(1000, Math.max(0, Math.round(e.ud))), ts };
    try { net(`/hall/feed/${jst(ts).d}/${id}.json`, { method: 'PUT', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(v) }).catch(() => {}); } catch (e2) {}
  }
  KA.feedSingle = () => { capOs(); feedSend({ k: 'h', disp: 0, chains: 0, ud: 0 }); };      // 単発が決まった時に台から呼ぶ（{ feed: false } で数えた台だけ）
  KA._feedTick = feedTick;
  // ホール：今日と昨日の履歴（新しい順、最大 n 件）
  KA.fetchFeed = async function (n) {
    const get = async (d) => { try { const r = await net(`/hall/feed/${d}.json?orderBy=%22ts%22&limitToLast=200`); return r.ok ? (await r.json()) || {} : {}; } catch (e) { return {}; } };
    const [a, b] = await Promise.all([get(jst().d), get(jst(Date.now() - 864e5).d)]);
    return Object.values(Object.assign({}, b, a)).filter(x => x && num(x.ts)).sort((x, y) => y.ts - x.ts).slice(0, n || 200);
  };
  // ka1.9：その台の今日の差玉グラフ用。座っている間の財布の収支の増減を、その台の分として時刻と一緒に記録する
  //   dayan:ud の u[台番号].g = [[0時からの分, その台での収支(円), その時の回転数]]、.lp = 前に見た財布の収支
  //   ka2.16：グラフの横軸を、時刻から回転数に。送る形（"分:差玉,…"）は変えず、回転数で等間隔に並べた点を送る。その印に、最初の差玉を -0 と書く
  //           印の無い線（前の版）は、差玉の減り＝打った玉とみて、回転数を割り振る
  let ugReady = false;
  function unitTick() {
    if (!KA.unit || !mine()) return;
    const U = readUD(); if (U.day !== W.day) return;
    const c = U.u[KA.unit] || (U.u[KA.unit] = { h: 0, r: 0, s: 0, m: 0 });
    const v = KA.wallet.profit(W), now = Date.now(), mm = Math.floor(((now + 9 * 3600e3) % 864e5) / 60000);
    if (!ugReady || c.lp == null) { c.lp = v; ugReady = true; if (!c.g) c.g = []; lsSet('dayan:ud', U); return; }   // 座った時：ここから数える
    const dv = v - c.lp; c.lp = v; if (!dv) return lsSet('dayan:ud', U);
    const g = c.g || (c.g = []), last = g[g.length - 1], cur = (last ? last[1] : 0) + dv;
    if (!last) g.push([mm, 0, 0]);
    const l2 = g[g.length - 1];
    if (c._t && now - c._t < 20000 && g.length > 1 && !(c.s - g[g.length - 2][2] > 40)) { l2[1] = cur; l2[0] = mm; l2[2] = c.s; } else { g.push([mm, cur, c.s]); c._t = now; }
    if (g.length > 400) c.g = thinPts(g, 250);
    lsSet('dayan:ud', U); udDirty = true;
  }
  function thinPts(p, n) { if (p.length <= n) return p.slice(); const out = [], st = (p.length - 1) / (n - 1); for (let i = 0; i < n; i++) out.push(p[Math.round(i * st)]); return out; }
  // 回転数の分からない点に、差玉の減った分に合わせて回転数を割り振る。[[分, 差玉, 回転数]] を返す（回転数は増えるだけ）
  function withSpins(g, total) {
    const p = g.map(x => [x[0], x[1], Number.isFinite(x[2]) ? x[2] : null]), n = p.length; if (!n) return p;
    if (p[0][2] === null) p[0][2] = 0; if (p[n - 1][2] === null) p[n - 1][2] = Math.max(0, num(total));
    for (let i = 1, a = 0; i < n; i++) {
      if (p[i][2] === null) continue; p[i][2] = Math.max(p[a][2], p[i][2]);
      const d = []; let sum = 0; for (let j = a + 1; j <= i; j++) { sum += Math.max(0, p[j - 1][1] - p[j][1]); d.push(sum); }
      for (let j = a + 1; j < i; j++) p[j][2] = p[a][2] + (p[i][2] - p[a][2]) * (sum ? d[j - a - 1] / sum : (j - a) / (i - a));
      a = i;
    }
    return p;
  }
  function evenSpins(p, n) {        // 回転数で等間隔の n 点に
    const s0 = p[0][2], s1 = p[p.length - 1][2], out = []; let k = 0;
    for (let i = 0; i < n; i++) {
      const s = s0 + (s1 - s0) * i / (n - 1); while (k < p.length - 1 && p[k + 1][2] <= s) k++;
      const a = p[k], b = p[k + 1]; out.push(i === n - 1 ? p[p.length - 1] : i === 0 ? p[0] : b ? [a[0], a[1] + (b[1] - a[1]) * (s - a[2]) / (b[2] - a[2])] : a);
    }
    return out;
  }
  function ugStr(g, total) {
    const p = withSpins(g || [], total), str = (a, f) => a.map((x, i) => `${x[0]}:${f && !i ? '-0' : Math.round(x[1] / YEN_PER_BALL) || 0}`).join(',');
    if (p.length < 2 || p[p.length - 1][2] - p[0][2] < 1) return str(thinPts(p, 60));
    let n = 100, t = str(evenSpins(p, n), true); while (t.length > 1200 && n > 10) { n -= 5; t = str(evenSpins(p, n), true); } return t;
  }
  function parseUg(t, total) {      // "分:差玉,…" → [[分, 差玉, 回転数]]
    const g = t.split(',').map(x => x.split(':').map(Number)).filter(x => x.length === 2 && x.every(Number.isFinite)), n = g.length;
    return n > 1 && /^\d+:-0,/.test(t) ? g.map((x, i) => [x[0], x[1] || 0, num(total) * i / (n - 1)]) : withSpins(g, total);
  }
  // 全員の線を、打った順につなぐ。横＝その台の総回転、縦＝全員の差玉の合計
  function mergeUnit(gs) {
    const ev = []; gs.forEach((g, pi) => g.forEach(x => ev.push([x[0], pi, x[1], x[2]])));
    if (!ev.length) return [];
    ev.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cur = gs.map(() => 0), sp = gs.map(() => 0), add = (a, b) => a + b, out = [[0, 0]];
    ev.forEach(e => { cur[e[1]] = e[2]; sp[e[1]] = Math.max(sp[e[1]], e[3]); const x = sp.reduce(add, 0), v = cur.reduce(add, 0), l = out[out.length - 1]; if (l[0] !== x || l[1] !== v) out.push([x, v]); });
    return out;
  }
  // 台の今日の差玉グラフ（ホールの台の画面用。白い紙の上に描く）
  KA.unitChart = function (pts, color) {
    if (!pts || pts.length < 2) return `<div class="ka-ug"><div class="h">今日の差玉グラフ</div><div class="e">まだデータがありません（打たれると出ます）</div></div>`;
    const vs = [0].concat(pts.map(x => x[1])), mn0 = Math.min(...vs), mx0 = Math.max(...vs), r0 = (mx0 - mn0) || 1;
    const raw = r0 / 3, pw = Math.pow(10, Math.floor(Math.log10(raw))), nn = raw / pw, step = (nn <= 1 ? 1 : nn <= 2 ? 2 : nn <= 5 ? 5 : 10) * pw;
    const mn = mn0 - r0 * .06, mx = mx0 + r0 * .06, W2 = 300, H = 120, PL = 40, PR = 8, PT = 8, PB = 18;
    const t0 = pts[0][0], t1 = Math.max(t0 + 1, pts[pts.length - 1][0]);
    const X = t => PL + (t - t0) / (t1 - t0) * (W2 - PL - PR), Y = v => PT + (mx - v) / (mx - mn) * (H - PT - PB);
    let grid = '';
    for (let v = Math.ceil(mn / step) * step; v <= mx; v += step) { const y = Y(v).toFixed(1); grid += `<line x1="${PL}" x2="${W2 - PR}" y1="${y}" y2="${y}" stroke="${Math.abs(v) < 1e-6 ? '#999' : '#ddd'}" ${Math.abs(v) < 1e-6 ? '' : 'stroke-dasharray="2 4"'}/><text x="${PL - 4}" y="${(+y + 3).toFixed(1)}" text-anchor="end">${(Math.round(v) || 0).toLocaleString()}</text>`; }
    const last = pts[pts.length - 1][1];
    return `<div class="ka-ug"><div class="h"><span>今日の差玉グラフ（全員の合計）</span><b class="${last < 0 ? 'm' : ''}" style="color:${last < 0 ? '#1d6fd1' : '#c8102e'}">${last > 0 ? '+' : last < 0 ? '−' : '±'}${Math.abs(last).toLocaleString()}発</b></div>
<svg viewBox="0 0 ${W2} ${H}">${grid}<polyline fill="none" stroke="${color || '#c8102e'}" stroke-width="2" stroke-linejoin="round" points="${pts.map(x => `${X(x[0]).toFixed(1)},${Y(x[1]).toFixed(1)}`).join(' ')}"/><text x="${PL}" y="${H - 4}">0</text><text x="${W2 - PR}" y="${H - 4}" text-anchor="end">${Math.round(pts[pts.length - 1][0]).toLocaleString()}回転</text></svg></div>`;
  };
  const unitCache = {};
  KA.fetchUnits = async function (day) {
    const c = unitCache[day]; if (c && Date.now() - c.t < 30000) return c.v;
    let raw = null; try { const r = await net(`/hall/units/${day}.json`); if (r.ok) raw = await r.json(); } catch (e) {}
    const out = {};
    Object.keys(raw || {}).forEach(no => {
      const ppl = raw[no] || {}, o = { h: 0, r: 0, s: 0, m: 0, n: 0 };
      const gs = [];
      Object.values(ppl).forEach(p => { if (!p || typeof p !== 'object') return; o.h += num(p.h); o.r += num(p.r); o.s += num(p.s); o.m = Math.max(o.m, num(p.m)); o.n++; if (typeof p.g === 'string') { const g = parseUg(p.g, p.s); if (g.length) gs.push(g); } });
      o.line = mergeUnit(gs);
      out[no] = o;
    });
    if (raw !== null || !c) unitCache[day] = { t: Date.now(), v: out };
    return out;
  };

  // =====================================================================
  // 6. 生涯収支ランキング（/life）
  // =====================================================================
  let lifePushedAt = 0, lifeSig = '';
  // ka1.4：最近14日の、全台合計の日別収支（古い順。ランキングの詳細のグラフ用）
  function trend14() {
    const S = KA.MACHINES.map(m => summaryOf(m.id)), out = [];
    for (let i = 13; i >= 0; i--) { const d = jst(Date.now() - i * 864e5).d; let v = 0; S.forEach(x => { const b = x && x.days && x.days[d]; if (b) v += num(b.profit); }); out.push(Math.round(v)); }
    return out.join(',');
  }
  KA.pushLife = function (force) {
    if (isTest() || !okPid(KA.player.pid)) return;
    if (!force && Date.now() - lifePushedAt < 60000) return;
    const k = jst(), body = {};
    const ent = (per) => {
      const t = lifeTotals(per), mm = {}; let mx = 0;
      Object.keys(t.m).forEach(id => { const b = t.m[id]; mm[id] = { profit: Math.round(b.profit), spins: Math.round(b.spins), rushes: Math.round(b.rushes), mx: Math.min(20000000, Math.max(0, Math.round(b.maxTotal))) }; mx = Math.max(mx, mm[id].mx); });
      return { name: (KA.player.name || '名無し').slice(0, 12), profit: Math.round(t.profit), spins: Math.round(t.spins), rushes: Math.round(t.rushes), m: mm, mx, trend: trend14(), ts: Date.now() };
    };
    const d = ent('d'), mo = ent('m'), a = ent('a'), cd = capEntry(k.d), cm = capEntry(k.m);
    if (cd) Object.assign(d.m, cd); if (cm) Object.assign(mo.m, cm);      // 10万円勝負
    const lp = localLine(k.d); if (lp && lp.length >= 2) d.line = lineStr(lp);
    const sig = JSON.stringify([d.profit, d.spins, d.line ? d.line.length : 0, mo.profit, a.profit, a.spins, d.name, cd, cm]);
    if (!force && sig === lifeSig) return;
    lifeSig = sig; lifePushedAt = Date.now();
    const pid = KA.player.pid;
    if (a.spins > 0 || a.profit) body[`life/all/${pid}`] = a;
    if (mo.spins > 0 || mo.profit) body[`life/month/${k.m}/${pid}`] = mo;
    if (d.spins > 0 || d.profit) body[`life/day/${k.d}/${pid}`] = d;
    if (!Object.keys(body).length) return;
    net('/.json', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => {});
  };

  // =====================================================================
  // 7. 見た目（共通の部品用CSS）
  // =====================================================================
  const CSS = `
.ka-wrap{font-family:"Hiragino Sans","Noto Sans CJK JP","Noto Sans JP",sans-serif;color:#fff}
.ka-seg{display:flex;background:#ffffff22;border-radius:10px;padding:3px;margin-bottom:8px}
.ka-seg button{flex:1;border:0;background:none;padding:7px 0;font-size:13px;font-weight:800;border-radius:8px;color:#f3d6d6;font-family:inherit}
.ka-seg button.on{background:#fff;color:#a1001a}
.ka-seg.ka-s2{background:#ffffff12}
.ka-pills{display:flex;gap:6px;margin-bottom:10px;flex-wrap:wrap}
.ka-pills button{border:1px solid #ffffff55;background:none;border-radius:999px;padding:4px 11px;font-size:12px;color:#f3d6d6;font-family:inherit}
.ka-pills.per{gap:4px}.ka-pills.per button{padding:4px 0;flex:1 1 0;min-width:38px;white-space:nowrap}.ka-pills.p8,.ka-pills.p9{display:grid;grid-template-columns:repeat(4,1fr)}.ka-pills.p9{grid-template-columns:repeat(5,1fr)}
.ka-pills button.on{background:#ffb81c;border-color:#ffb81c;color:#3a1a00;font-weight:900}
.ka-pod{display:grid;grid-template-columns:1fr 1.15fr 1fr;gap:6px;align-items:end;margin-bottom:8px}
.ka-pc{background:#fff;color:#2a0a0a;border-radius:10px;text-align:center;padding:8px 4px;min-width:0}
.ka-pc .md{font-size:20px}.ka-pc .nm{font-weight:900;font-size:13px;margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ka-pc .v{font-family:ui-monospace,monospace;font-weight:900;font-size:14px;margin-top:3px}.ka-pc .u{font-size:10px;color:#777}
.ka-pc.g{padding:13px 4px;border:3px solid #ffb81c}.ka-pc.g .v{font-size:16px;color:#c8102e}
.ka-list{background:#fff;color:#2a0a0a;border-radius:10px;overflow:hidden}
.ka-li{display:flex;align-items:center;gap:8px;padding:8px 10px;border-bottom:1px solid #f0e6e6;font-size:13px}
.ka-li.me{background:#fff6dc}
.ka-li .k{width:22px;text-align:center;font-weight:900;color:#999}
.ka-dot{display:inline-block;width:9px;height:9px;border-radius:50%;flex:0 0 9px}
.ka-li .nm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ka-li .nm small{display:block;font-size:10px;color:#a1001a}
.ka-li .vv{font-family:ui-monospace,monospace;font-weight:900;text-align:right}.ka-li .vv small{display:block;font-size:10px;color:#888;font-weight:400}
.ka-mine{margin-top:8px;background:#ffb81c;color:#3a1a00;border-radius:10px;display:flex;align-items:center;gap:8px;padding:9px 12px;font-weight:900;font-size:14px}
.ka-mine .vv{margin-left:auto;font-family:ui-monospace,monospace}
.ka-empty{background:#ffffff14;border-radius:10px;padding:18px;text-align:center;font-size:13px;color:#f3d6d6}
.ka-card{background:#fff;color:#2a0a0a;border-radius:12px;padding:12px}
.ka-big{font-size:30px;font-weight:900;font-family:ui-monospace,monospace}
.ka-pos{color:#c8102e}.ka-neg{color:#1d6fd1}
.ka-tbl{width:100%;border-collapse:collapse;font-size:13px;margin-top:8px}
.ka-tbl td{padding:7px 4px;border-top:1px solid #eee}.ka-tbl td.r{text-align:right;font-family:ui-monospace,monospace;font-weight:900}
.ka-note{font-size:11px;color:#8a5a5a;margin-top:8px;line-height:1.6}
.ka-tag{display:inline-flex;align-items:center;gap:4px;font-style:normal;font-size:11px;line-height:18px;font-weight:800;font-family:"Shippori Mincho","Hiragino Mincho ProN","Noto Serif JP",serif;letter-spacing:.06em;padding:1px 8px;border:1px solid #f0c97d;border-radius:2px;background:#2b2f3a;color:#e6eaf2;margin-left:6px;vertical-align:middle;white-space:nowrap}.ka-tag.k{background:linear-gradient(#cf1838,#7c081c);color:#ffe9c0;box-shadow:inset 0 0 0 2px #7c081c,inset 0 0 0 3px #f0c97d66}
.ka-tag.k:before{content:"";width:12px;height:9px;flex:none;background:currentColor;clip-path:polygon(0 18%,25% 52%,50% 0,75% 52%,100% 18%,90% 100%,10% 100%)}
.ka-tl{margin:2px 0}.ka-tl .ka-tag{margin:0 4px 0 0}.ka-nt{display:flex!important;align-items:center}.ka-nt q{quotes:none;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}.ka-nt .ka-tag{flex:none}.ka-luck{border:1px solid var(--t-line,#ffffff2a);border-radius:10px;padding:8px 10px;margin-bottom:6px;font-size:14px;font-weight:900}.ka-luck small{display:block;font-weight:400;font-size:11px;opacity:.8;margin-top:2px}
.ka-aw{margin:10px 0}.ka-aw>.p{display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid #8883}.ka-aw .w{flex:1;min-width:0}.ka-aw b{overflow-wrap:anywhere}.ka-aw .w b{display:block;font-size:15px}.ka-aw>.p1 .w b{font-size:19px}.ka-aw i{font-style:normal;font-size:11px;font-weight:400}.ka-aw small{font-size:12px;opacity:.8}.ka-aw strong{font-size:15px;font-variant-numeric:tabular-nums;white-space:nowrap}.ka-aw>.p1 strong{font-size:19px}
.ka-aw h5{font-size:13px;margin:14px 0 4px}.ka-aw h5{display:flex;align-items:center}.ka-aw h5 .ka-tag{margin:0 8px 0 0;font-size:14px;line-height:24px;padding:1px 12px}.ka-aw>.t>div small{display:block}.ka-aw>.t{display:grid;grid-template-columns:62px 1fr auto 8px;align-items:center;gap:8px;padding:5px 0;font-size:14px}.ka-aw>.t .ka-tag{margin:0;justify-content:center;line-height:20px;padding:0 2px;font-size:11px}
.ka-rd{display:flex;flex-wrap:wrap;gap:5px;margin:6px 0}.ka-rd span{border:1px solid var(--t-line,#ffffff40);border-radius:6px;padding:4px 8px;font-size:13px;font-weight:900;color:var(--t-ink,#fff)}
.ka-aw [data-awk]{cursor:pointer}.ka-aw u{width:8px;height:8px;border:solid currentColor;border-width:0 2px 2px 0;transform:rotate(45deg) translate(-2px,-2px);opacity:.5;flex:none}.ka-aw .op u{transform:rotate(225deg) translate(-2px,-2px)}.ka-awd{padding:4px 0 10px}
.ka-ov .ka-aw{--t-card:#fff;--t-line:#dcc9c9;--t-ink:#2a0a0a;--t-mute:#6a4a4a;--t-gold:#b45309}.ka-ov .ka-dg{background:#faf5f5}
.ka-awc{background:var(--t-card,#ffffff0d);border:1px solid var(--t-line,#ffffff2a);border-radius:12px;padding:10px 12px;margin-bottom:10px;color:var(--t-ink,#fff)}.ka-awc h4{font-size:15px;margin:0}.ka-awc+.ka-more{margin-bottom:10px}
.ka-more{display:block;width:100%;min-height:40px;border:1px solid var(--t-line,#ffffff2a);border-radius:10px;background:none;color:var(--t-mute,#d9b3b3);font:inherit;font-size:13px;margin-top:10px}
.ka-ov{position:fixed;inset:0;z-index:2147483000;background:#000b;display:flex;align-items:center;justify-content:center;padding:16px}
.ka-ov .box>.ka-btn:last-child{position:sticky;bottom:0;box-shadow:0 16px 0 #fff}
.ka-ov .box{max-height:100%;overflow-y:auto;overscroll-behavior:contain;width:100%;max-width:380px;background:#fff;color:#2a0a0a;border-radius:16px;padding:16px;font-family:"Hiragino Sans","Noto Sans CJK JP",sans-serif}
.ka-ov h3{font-size:16px;margin:0 0 4px}
.ka-btn{display:block;width:100%;margin-top:12px;background:#c8102e;color:#fff;border:0;border-radius:10px;font-weight:900;font-size:15px;padding:12px;font-family:inherit}
.ka-btn.ka-alt{background:#eee;color:#333}
.ka-cap{background:#fff;color:#2a0a0a;border-radius:12px;padding:10px 12px;margin-bottom:8px;font-size:13px}.ka-cap .t{display:flex;justify-content:space-between;align-items:baseline;gap:8px}.ka-cap .t b{font-size:15px;font-weight:900}.ka-cap .g{height:8px;border-radius:4px;background:#eadede;margin:6px 0;overflow:hidden}.ka-cap .g i{display:block;height:100%;background:#ffb81c}.ka-cap p{margin:4px 0 0;font-size:12px;color:#6a4a4a}.ka-cap button{display:block;width:100%;min-height:44px;margin-top:8px;border:1px solid #c8102e;border-radius:10px;background:none;color:#c8102e;font-weight:900;font-size:13px;font-family:inherit}.ka-cap button.go{background:#c8102e;color:#fff;font-size:15px}#kaTry{position:fixed;right:0;top:42%;z-index:2147482000;border:0;border-radius:10px 0 0 10px;background:#ffb81c;color:#3a1a00;font-weight:900;font-size:12px;padding:12px 8px;min-height:44px;white-space:nowrap;font-family:inherit}#kaTry.hall{z-index:55;top:auto;bottom:calc(70px + env(safe-area-inset-bottom))}.ka-race{height:6px;border-radius:3px;background:#8886;overflow:hidden;margin-top:5px}.ka-race i{display:block;height:100%;background:#ffb81c}.ka-wrap .ka-top button{font-size:15px;padding:11px 0}.ka-crank{font-size:14px;font-weight:900;min-height:22px}
#kaCapBar{display:flex;align-items:center;gap:8px;margin:4px 8px 6px;padding:4px 10px;border-radius:8px;background:#0009;border:1px solid #ffffff2e;color:#fff;font-size:12px;line-height:1.5;white-space:nowrap}#kaCapBar i{flex:1;height:6px;border-radius:3px;background:#ffffff2e;overflow:hidden}#kaCapBar u{display:block;height:100%;background:#ffb81c}#kaCapBar span,#kaCapBar b{font-variant-numeric:tabular-nums}#kaCapBar b{margin-left:auto}
.ka-toast{position:fixed;left:50%;bottom:18%;transform:translateX(-50%);z-index:2147483001;padding:8px 14px;border-radius:999px;font-size:12px;font-weight:900;background:#000e;border:1px solid #ffb81c;color:#fff3c4;pointer-events:none;max-width:92vw;text-align:center;transition:opacity .3s}
.ka-warn{position:fixed;top:4px;left:4px;z-index:2147482000;font-size:10px;font-weight:800;background:#000c;color:#ffd166;border:1px solid #ffd16688;border-radius:6px;padding:2px 6px;pointer-events:none;font-family:sans-serif}
.ka-chart{display:block;width:100%;height:auto;margin-top:8px}
.ka-lbl{font-size:12px;color:#8a5a5a}.ka-sub{font-size:12px;color:#6a4a4a}.ka-tbl td.ka-dim{font-weight:400;color:#666}.ka-note2{color:#f3d6d6}.ka-h{font-size:13px;font-weight:900}
/* ka1.3：ランキング・生涯収支の見た目。色は --t-* で台ごとに切り替え（無い時はホールの色） */
.ka-wrap .ka-seg{background:var(--t-card,#ffffff0d);border:1px solid var(--t-line,#ffffff1f)}
.ka-wrap .ka-seg button{color:var(--t-mute,#d9b3b3)}
.ka-wrap .ka-seg button.on{background:var(--t-on,linear-gradient(90deg,#9f0d24,#c8102e));color:var(--t-on-ink,#fff);box-shadow:0 0 0 1px var(--t-on-line,#ff8a9a) inset}
.ka-wrap .ka-pills button{border-color:var(--t-line,#ffffff2a);color:var(--t-mute,#d9b3b3);background:var(--t-card,#ffffff0d)}
.ka-wrap .ka-pills button.on{background:var(--t-gold,#ffb81c);border-color:var(--t-gold,#ffb81c);color:#2a1400}
.ka-wrap .ka-card{background:var(--t-card,#ffffff0d);color:var(--t-ink,#fff);border:1px solid var(--t-line,#ffffff1f)}
.ka-wrap .ka-pos{color:var(--t-pos,#4ade80)}.ka-wrap .ka-neg{color:var(--t-neg,#fb7185)}
.ka-wrap .ka-tbl td{border-top-color:var(--t-line,#ffffff1f)}.ka-wrap .ka-tbl td.ka-dim{color:var(--t-mute,#d9b3b3)}
.ka-wrap .ka-lbl,.ka-wrap .ka-sub,.ka-wrap .ka-legend,.ka-wrap .ka-note,.ka-wrap .ka-note2{color:var(--t-mute,#d9b3b3)}
.ka-wrap .ka-h{color:var(--t-gold,#ffb81c)}
.ka-wrap .ka-empty{background:var(--t-card,#ffffff0d);border:1px solid var(--t-line,#ffffff1f);color:var(--t-mute,#d9b3b3)}
.ka-wrap .ka-axis{stroke:var(--t-line,#ffffff2a)}.ka-wrap .ka-axl{fill:var(--t-mute,#d9b3b3)}.ka-wrap .ka-chart rect[opacity]{opacity:.7}
.ka-rkmeta{font-size:12px;color:var(--t-gold,#ffb81c);margin:2px 2px 8px;line-height:1.6}
.ka-rk{display:flex;flex-direction:column;gap:4px}
.ka-row{display:flex;align-items:center;gap:10px;padding:9px 8px;border-radius:12px}
.ka-row.me{background:var(--t-me,#ffffff14);box-shadow:0 0 0 1px var(--t-line,#ffffff1f) inset}
.ka-rank{flex:0 0 34px;height:28px;border-radius:8px;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:15px;color:var(--t-mute,#d9b3b3);font-family:ui-monospace,monospace}
.ka-rank.r1{background:linear-gradient(180deg,#fff3a8,#f2c230 55%,#c99410);color:#3a2600;box-shadow:0 1px 0 #fff8 inset,0 2px 4px #0006}
.ka-rank.r2{background:linear-gradient(180deg,#ffffff,#cfd4dc 55%,#9aa1ad);color:#2a2f38;box-shadow:0 1px 0 #fff8 inset,0 2px 4px #0006}
.ka-rank.r3{background:linear-gradient(180deg,#ffd9b0,#d98b4a 55%,#a5602a);color:#3a1a00;box-shadow:0 1px 0 #fff8 inset,0 2px 4px #0006}
.ka-who{flex:1;min-width:0}
.ka-who .nm{font-weight:900;font-size:15px;color:var(--t-gold,#ffb81c);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ka-who .nm i{font-style:normal;color:var(--t-ink,#fff);font-size:13px}
.ka-who .sb{font-size:12px;color:var(--t-mute,#d9b3b3);margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ka-val{font-weight:900;font-size:17px;font-family:ui-monospace,monospace;white-space:nowrap;color:var(--t-ink,#fff)}
.ka-row.tap{cursor:pointer}.ka-row.op{background:var(--t-me,#ffffff14)}.ka-rkhint{color:var(--t-mute,#d9b3b3)}
.ka-det{margin:2px 0 8px;padding:8px;border-radius:12px;background:var(--t-card,#ffffff0d);border:1px solid var(--t-line,#ffffff1f)}
.ka-dts{display:grid;grid-template-columns:1fr 1fr;gap:5px}
.ka-dt{border-radius:10px;background:#0000004d;border:1px solid var(--t-line,#ffffff1f);padding:7px 9px}.ka-dt i{display:block;font-style:normal;font-size:10px;color:var(--t-mute,#d9b3b3)}.ka-dt b{display:block;font-size:13px;font-weight:900;margin-top:2px;color:var(--t-ink,#fff);font-variant-numeric:tabular-nums}
.ka-dg{margin-top:6px;border-radius:10px;background:#0000004d;border:1px solid var(--t-line,#ffffff1f);padding:7px 9px}.ka-dgh{display:flex;justify-content:space-between;font-size:10px;color:var(--t-mute,#d9b3b3)}.ka-dgh b{font-size:12px}
.ka-dg svg{display:block;width:100%;margin-top:2px}.ka-dg text{font-size:9px;fill:var(--t-mute,#d9b3b3)}.ka-dg .z{stroke:var(--t-line,#ffffff40)}.ka-dg rect.p{fill:#34d399;opacity:.6}.ka-dg rect.n{fill:#fb7185;opacity:.6}.ka-dg .ln{fill:none;stroke:var(--t-gold,#ffb81c);stroke-width:2}.ka-dg .g{stroke:var(--t-line,#ffffff2a);stroke-dasharray:2 4}.ka-dg rect.b{cursor:pointer}.ka-dg rect.b.on{opacity:1;stroke:#fff;stroke-width:1}.ka-dg .cu{stroke:var(--t-gold,#ffb81c);stroke-width:2;stroke-linecap:round}.ka-dg .cd{stroke:#fb7185;stroke-width:2;stroke-linecap:round}.ka-dg .du{fill:var(--t-gold,#ffb81c)}.ka-dg .dd{fill:#fb7185}.ka-gsel{color:var(--t-ink,#fff)}.ka-ug{margin-top:10px;border:1px solid #eee;border-radius:10px;padding:8px 10px;background:#fff}.ka-ug .h{display:flex;justify-content:space-between;font-size:12px;color:#666}.ka-ug .h b{font-size:14px}.ka-ug svg{display:block;width:100%;margin-top:4px}.ka-ug text{font-size:9px;fill:#888}.ka-ug .e{font-size:12px;color:#999;margin:6px 0}.ka-dg .tp{fill:none;stroke:#34d399;stroke-width:2}.ka-dg .tn{fill:none;stroke:#fb7185;stroke-width:2}
.ka-dgn{font-size:10px;color:var(--t-mute,#d9b3b3);margin-top:3px}.ka-dgn .lg.l{color:var(--t-gold,#ffb81c)}.ka-dgn .lg.p{color:#34d399}.ka-dgn .lg.n{color:#fb7185}
.ka-det .ka-tbl{margin-top:6px}
.ka-th-rezero{--t-card:#2a1209;--t-line:#7c3a1280;--t-ink:#fdecc8;--t-mute:#e7b97a;--t-gold:#fbbf24;--t-on:linear-gradient(90deg,#9f1239,#c2410c);--t-on-ink:#fff7e0;--t-on-line:#fcd34d;--t-pos:#34d399;--t-neg:#fb7185;--t-me:#4a2510}
.ka-th-saopb{--t-card:#241d17;--t-line:#5a4a3a;--t-ink:#fff4e6;--t-mute:#d2bfa8;--t-gold:#ffb04a;--t-on:#f07f1d;--t-on-ink:#1b0f03;--t-on-line:#ffc58a;--t-pos:#7fe08a;--t-neg:#ff8f85;--t-me:#3a2c1f}
.ka-th-ghoul999{--t-card:#1a0d28;--t-line:#4c2a7280;--t-ink:#f6f0ff;--t-mute:#b7a6d6;--t-gold:#fbbf24;--t-on:linear-gradient(90deg,#6d28d9,#be123c);--t-on-ink:#fff;--t-on-line:#c4b5fd;--t-pos:#34d399;--t-neg:#fb7185;--t-me:#2e1747}
.ka-th-lycoreco{--t-card:#0b1534;--t-line:#2b3d80;--t-ink:#f5f7ff;--t-mute:#97a3cf;--t-gold:#ffd54a;--t-on:#1d3a8f;--t-on-ink:#fff;--t-on-line:#9fc0ff;--t-pos:#34d399;--t-neg:#ff4d63;--t-me:#1a2a5e}
.ka-legend{display:flex;gap:12px;font-size:11px;color:#6a4a4a;margin-top:4px}
`;
  function injectCSS() { if (document.getElementById('ka-css')) return; document.addEventListener('click', onChartTap, true); const s = document.createElement('style'); s.id = 'ka-css'; s.textContent = CSS; (document.head || document.documentElement).appendChild(s); }
  KA.injectCSS = injectCSS;
  KA.toast = function (msg, ms) {
    injectCSS();
    let el = document.querySelector('.ka-toast'); if (!el) { el = document.createElement('div'); el.className = 'ka-toast'; document.body.appendChild(el); }
    el.textContent = msg; el.style.opacity = '1'; clearTimeout(el._t); el._t = setTimeout(() => { el.style.opacity = '0'; }, ms || 2600);
  };
  function overlay(html, onBind) {
    injectCSS();
    const ov = document.createElement('div'); ov.className = 'ka-ov'; ov.innerHTML = `<div class="box">${html}</div>`;
    document.body.appendChild(ov); if (onBind) onBind(ov, () => ov.remove()); return ov;
  }
  KA.overlay = overlay;

  // ---- 前日の収支報告 ----
  function reportHtml(rep) {
    const k = rep.day, lab = `${+k.slice(4, 6)}月${+k.slice(6, 8)}日`;
    const rows = Object.keys(rep.m || {}).map(id => {
      const m = M(id) || { short: id, color: '#888' }, x = rep.m[id];
      const u = (x.units || []).length ? `（${x.units.join('・')}番）` : '';
      return `<tr><td><span class="ka-dot" style="background:${m.color}"></span> ${esc(m.short)}${esc(u)}</td><td class="r ${x.profit < 0 ? 'ka-neg' : ''}">${yen(x.profit)}</td></tr>`;
    }).join('');
    const sp = Object.values(rep.m || {}).reduce((a, x) => a + num(x.spins), 0), rs = Object.values(rep.m || {}).reduce((a, x) => a + num(x.rushes), 0);
    return `<h3>前日の収支報告</h3><div style="font-size:12px;color:#8a5a5a">${lab}・日付が変わったので自動で精算しました</div>
<div class="ka-big ${rep.profit < 0 ? 'ka-neg' : 'ka-pos'}" style="margin-top:6px">${yen(rep.profit)}</div>
<table class="ka-tbl">${rows}${rep.cap != null ? `<tr><td>10万円勝負の成績</td><td class="r ${rep.cap < 0 ? 'ka-neg' : ''}">${yen(rep.cap)}</td></tr>` : ''}<tr><td>現金で買った額</td><td class="r">${Math.round(rep.cash).toLocaleString()}円</td></tr><tr><td>回転数</td><td class="r">${sp.toLocaleString()}回転</td></tr><tr><td>RUSH</td><td class="r">${rs}回</td></tr></table>
<div class="ka-note">持ち玉は翌日に持ち越されません。今日も 0発 からのスタートです。</div>`;
  }
  KA.reportHtml = reportHtml;
  KA.onReport = null;     // ホールは自前の画面で出す
  function showPendingReport() {
    const reps = lsGet('dayan:reports', []), rep = reps.find(r => !r.seen); if (!rep) return;
    reps.forEach(r => r.seen = true); lsSet('dayan:reports', reps);
    if (typeof KA.onReport === 'function') { KA.onReport(rep); return; }
    overlay(reportHtml(rep) + `<button class="ka-btn">閉じる</button>`, (ov, close) => ov.querySelector('button').onclick = close);
  }
  KA.showPendingReport = showPendingReport;

  // =====================================================================
  // 8. ランキング画面（ホール・各台で共通）
  // =====================================================================
  const rkCache = {};
  async function getBoard(path, field, asc) {
    const ck = path + '|' + field + '|' + (asc ? 1 : 0), c = rkCache[ck]; if (c && Date.now() - c.t < 30000) return c.v;
    let raw = null;
    try { let r = await net(`${path}.json?orderBy=%22${field}%22&${asc ? 'limitToFirst' : 'limitToLast'}=150`); if (!r.ok) r = await net(`${path}.json`); if (r.ok) raw = await r.json(); } catch (e) { raw = null; }
    const rows = Object.keys(raw || {}).map(id => Object.assign({ _id: id }, raw[id] || {}));
    if (raw !== null || !c) rkCache[ck] = { t: Date.now(), v: rows };
    return rows;
  }
  // 1週間のランキング：サーバーには日別と月別しか無いので、その週の日別を読んで人ごとに足す
  //   最高〜・最大〜は大きい方、RUSH出玉（best）は一番よかった1回をそのまま使う
  const WK_MAX = { mx: 1, maxDisp: 1, mc: 1, maxHama: 1 };
  const weekBoard = async (base, field, keys, best) => mergeDays(await Promise.all(keys.map(d => getBoard(`${base}/day/${d}`, field))), field, best);
  const yearBoard = async (base, field, keys, best) => mergeDays(await Promise.all(keys.map(m => getBoard(`${base}/month/${m}`, field))), field, best, true);
  function mergeDays(list, field, best, mon) {      // mon：月別を足す時（参加した日数は、月別に入っている日数を足す）
    const by = {};
    list.forEach(rows => rows.forEach(r => {
      const o = by[r._id];
      if (best) { if (!o || num(r[field]) > num(o[field])) by[r._id] = r; return; }
      const t = o || (by[r._id] = { _id: r._id, m: {} });
      if (r.name) t.name = r.name;                       // 日付の順に見るので、最後に使った名前になる
      Object.keys(r).forEach(f => { const v = r[f]; if (f !== 'ts' && typeof v === 'number') t[f] = WK_MAX[f] ? Math.max(num(t[f]), v) : num(t[f]) + v; });
      if (typeof r.wedv === 'string') { const a = String(t.wedv || '').split(',').map(num); t.wedv = r.wedv.split(',').map((x, i) => num(x) + num(a[i])).join(','); }
      Object.keys(r.m || {}).forEach(id => { const b = r.m[id] || {}; if (BD.includes(id)) return;
        if (id === CAP_BEST) { if (!t.m[id] || num(b.mx) > num(t.m[id].mx)) { t.m[id] = b; BD.forEach(k => { if (r.m[k]) t.m[k] = r.m[k]; else delete t.m[k]; }); } return; } const q = t.m[id] = t.m[id] || { profit: 0, spins: 0, rushes: 0, mx: 0 };
        q.profit += num(b.profit); q.spins += num(b.spins);
        q.rushes += id === CAP_ID && !mon ? (num(b.spins) > 0 ? 1 : 0) : num(b.rushes);      // 10万円勝負は、月別と同じく参加した日数
        q.mx = id.indexOf(CAP_ID) === 0 ? q.mx + num(b.mx) : Math.max(q.mx, num(b.mx)); });      // 10万円勝負の機種別は、打った玉の合計
    }));
    return Object.keys(by).map(x => by[x]);
  }
  // ka2.10：10万円分を打ち切った日の「何日に1回の出来か」。全員が同じ10万円分なので、確率から計算できる
  //   3台の本当の確率で、ふつうの台（2027年1月の中心の回転率）を100万日ずつ計算した平均。3台の差は小さいので1つの表にした（12/31 に10万円分で計算し直し）
  //   [収支（万円）, その収支以上／以下になる確率]。確率・回転率の中心・10万円分のどれかを変えたら、計算し直す
  const MAXL = -99500;      // これ以下＝1回も当たらず打ち切り。確率が台で大きく違う（リゼロ 1/58〜喰種 1/2,155）ので「何日に1回」は出さない
  const LK_UP = [[-3, .5], [-1, .4], [1.3, .3], [4.4, .2], [9.3, .1], [14, .05], [19.9, .02], [24.2, .01], [28.4, .005], [33.8, .002], [37.8, .001], [41.8, .0005], [50.6, .0001]];
  const LK_DN = [[-3, .5], [-4.7, .4], [-6.1, .3], [-7.7, .2], [-8.8, .106], [-9.4, .053], [-9.5, .03], [-9.7, .0145], [-9.9, .007]];
  function luckOf(c) {                  // 打ち切った人だけ。途中でやめた日は、同じ条件ではないので出さない
    if (!c || num(c.spins) < CAP - 30) return null;
    const v = num(c.profit) / 1e4, up = v >= LK_UP[0][0], A = up ? LK_UP : LK_DN, f = up ? 1 : -1; let q = A[A.length - 1][1];
    for (let i = 1; i < A.length; i++) if (v * f < A[i][0] * f) { const [x0, p0] = A[i - 1], [x1, p1] = A[i], k = (v - x0) / (x1 - x0); q = p0 * Math.pow(p1 / p0, k); break; }
    const n = 1 / q, r = n < 10 ? Math.round(n) : n < 100 ? Math.round(n) : n < 1000 ? Math.round(n / 10) * 10 : Math.round(n / 100) * 100;
    return { q, up, max: num(c.profit) <= MAXL, txt: r < 10000 ? `約${r.toLocaleString()}日に1回` : up ? '1万日に1回以上' : '約1万日に1回', w: up ? '勝ち' : '負け' };
  }
  const luckTxt = (l) => l.max ? 'MAX負け（1回も当たらず）' : `${l.txt}の${l.q <= .1001 ? '大' : ''}${l.w === '勝ち' ? (l.q > .35 ? '出来' : '勝ち') : '負け'}`;
  // 珍しい記録の称号：オスイチのほかは、10万円分の1日で1,000日に1回くらいの物だけ（3台を100万日ずつ計算）。増やす時はここに足す
  //   爆勝ち 38万円 1/1,300・1/1,300・1/720　怪物RUSH 8万発 1/1,400・1/1,770・1/850　RUSH祭り 1/1,750・1/1,930・1/1,400（喰種・リゼロ・リコリコ）
  //   1回も当たらない日（MAX負け）は リゼロ 1/58・リコリコ 1/286・喰種 1/2,155 で珍しくないので、1日の称号にはしない。週に2日あったら 爆負け（awardOf）
  //   ファントム・バレットは出玉の波が大きいので、別の線にする（爆勝ち 48万円 1/1,300、怪物RUSH 9万発 1/1,100、RUSH祭り 13回 1/1,900。MAX負けは 1/3,300）
  const RUSH_FES = { rezero: 9, lycoreco: 10, ghoul999: 7, saopb: 13 };
  function rareOf(r) {
    const c = r && r.m && r.m[CAP_ID]; if (!c) return [];
    const out = [], full = num(c.spins) >= CAP - 30, p = num(c.profit), b = bestOf(r), L = KA.MACHINES.filter(m => r.m[CAP_ID + m.id]);
    if (full && p >= (L.some(m => m.id === 'saopb') ? 480000 : 380000)) out.push({ t: '爆勝ち', v: yen(p), l: luckOf(c).txt });
    if (b && b.v >= (b.m && b.m.id === 'saopb' ? 90000 : 80000)) out.push({ t: '怪物RUSH', v: `${b.v.toLocaleString()}発`, l: '約1,300日に1回' });
    const os = r.m[CAP_OS], om = os && KA.MACHINES[num(os.spins) - 1]; if (om) out.push({ t: 'オスイチ', v: '1回転目で当たり', l: `${om.short}で${osTxt(om.id)}` });
    if (L.length === 1 && RUSH_FES[L[0].id]) { const n = num(r.m[CAP_ID + L[0].id].rushes); if (n >= RUSH_FES[L[0].id]) out.push({ t: 'RUSH祭り', v: `RUSH ${n}回`, l: '約1,700日に1回' }); }
    return out;
  }
  KA.luckOf = (p) => { const l = luckOf({ spins: CAP, profit: p }); return Object.assign(l, { s: luckTxt(l) }); };
  // ka2.10：週の表彰。月曜から日曜までの10万円勝負を足して、順位と称号を決める
  //   ・サーバーには何も書かない。誰の端末でも、日別の記録から同じ答えになる（同じ点なら id の順）
  //   ・終わって1日たった週は、この端末に覚えておいて読み直さない（dayan:aw2）
  //   ・称号は 週間キング（週の合計）と 一撃キング（勝負の中のRUSH1回の出玉）。次の1週間、レースの名前に付く
  const awMem = {}, race5 = (r) => r.m && r.m[CAP_ID] && num(r.m[CAP_ID].spins) > 0;
  function awardOf(keys, days, mo) {
    const ds = keys.map((d, i) => ({ d, rows: days[i].filter(race5) })), all = mergeDays(ds.map(x => x.rows), 'spins'); if (!all.length) return null;
    const byId = (a, b) => (a._id < b._id ? -1 : 1), cp = (r) => r.m[CAP_ID], top = all.slice().sort((a, b) => cp(b).profit - cp(a).profit || byId(a, b)), nm = (r) => r.name || '名無し';
    const hit = [], rare = [];
    ds.forEach(x => x.rows.forEach(r => {
      const b = bestOf(r);
      if (b) hit.push({ id: r._id, name: nm(r), v: b.v, c: b.c, m: b.m ? b.m.id : '', x: b.x, d: x.d });
      rareOf(r).forEach(y => rare.push(Object.assign({ id: r._id, name: nm(r), d: x.d }, y)));
    }));
    hit.sort((a, b) => b.v - a.v || (a.d < b.d ? -1 : a.d > b.d ? 1 : a.id < b.id ? -1 : 1)); rare.reverse();      // 新しい順
    if (!mo) all.forEach(r => {      // 週で決まる物。全勝 1/1,500週、爆負け（1回も当たらない日が2日）リゼロだけなら 1/170週・リコリコだけなら 1/3,900週
      const L = days.map(x => x.find(y => y._id === r._id && race5(y) && num(y.m[CAP_ID].spins) >= CAP - 30)).filter(Boolean).map(cp), z = L.filter(c => num(c.profit) <= MAXL).length, put = (t, v, l) => rare.unshift({ id: r._id, name: nm(r), d: '', t, v, l });
      if (L.length === 7 && L.every(c => c.profit > 0)) put('全勝', '7日ともプラス', '約1,500週に1回');
      if (z >= 2) put('爆負け', `MAX負けが${z}日`, '1回も当たらない日が週に2日');
    });
    const one = hit.filter((x, i) => hit.findIndex(y => y.id === x.id) === i);      // 1人1つ
    return { from: keys[0], to: keys[keys.length - 1], mo: mo ? 1 : 0, n: all.length, top: top.slice(0, 3).map(r => ({ id: r._id, name: nm(r), v: cp(r).profit, d: cp(r).rushes })), hit: one.slice(0, 3), rare: rare.slice(0, 8) };
  }
  const dayRow = (d, x, j) => Object.assign({ _id: x }, j);
  function awardFor(keys, mo) {
    if (!keys.length) return Promise.resolve(null);
    const id = mo ? 'm' + keys[0].slice(0, 6) : keys[0], S = lsGet('dayan:aw2', null) || {}; if (S[id]) return Promise.resolve(S[id]);
    const c = awMem[id]; if (c && Date.now() - c.t < 600000) return c.v;
    const v = Promise.all(keys.map(async d => { const r = await net(`/life/day/${d}.json`); if (!r.ok) throw 0; const j = await r.json() || {}; return Object.keys(j).map(x => dayRow(d, x, j[x])); })).then(days => {
      const a = awardOf(keys, days, mo);
      if (a && jst(Date.now() - 864e5).d > keys[keys.length - 1]) { const Z = lsGet('dayan:aw2', null) || {}; Z[id] = a; [/^m/, /^2/].forEach(re => Object.keys(Z).filter(k => re.test(k)).sort().slice(0, -12).forEach(k => delete Z[k])); lsSet('dayan:aw2', Z); }
      return a;
    }).catch(() => { delete awMem[id]; });
    awMem[id] = { t: Date.now(), v }; return v;
  }
  // back=1 が先週・先月。誰も参加していなければ null、読めなかった時は undefined
  KA.awards = (back) => awardFor(weekKeys(back).filter(capOn));
  function monthKeys(back) { const k = jst(), t = new Date(Date.UTC(k.y, k.mo - 1 - back, 1)), y = t.getUTCFullYear(), m = t.getUTCMonth() + 1, n = new Date(Date.UTC(y, m, 0)).getUTCDate(), out = []; for (let i = 1; i <= n; i++) out.push(`${y}${pad(m)}${pad(i)}`); return out; }
  KA.awardsMonth = (back) => awardFor(monthKeys(back).filter(capOn), true);
  async function awTags() {              // 先月・先週の称号（id → 称号の配列。月の方を先に）
    const [m, w] = await Promise.all([KA.awardsMonth(1), KA.awards(1)]), o = {}, put = (id, t) => (o[id] = o[id] || []).push(t);
    [[m, '月間'], [w, '']].forEach(([a, h]) => { if (!a) return; put(a.top[0].id, (h || '週間') + 'キング'); if (a.hit[0]) put(a.hit[0].id, h + '一撃キング'); }); return o;
  }
  const awTag = (t) => t ? `<em class="ka-tag${t !== '爆負け' ? ' k' : ''}">${t}</em>` : '';
  const awRange = (a) => `${keyLab(a.from)}〜${keyLab(a.to)}`, awMe = (id) => id === KA.player.pid ? '<i>（あなた）</i>' : '';
  const awName = (a) => a.mo ? `${+a.from.slice(4, 6)}月の月間表彰` : '週の結果発表';
  // 一番大きいRUSHの中身。x は台が KA.track('rush', …, { d:[…] }) で渡した数（最大6つ）
  function rushDet(mid, x) {
    const n = (i) => num(x && x[i]), c = (i, t) => n(i) ? `${t}×${n(i)}` : '', f = (v) => v.toLocaleString();
    const L = mid === 'rezero' ? [n(5) ? '3000スタート' : '', c(0, '6000'), c(1, '1500'), c(2, '300'), c(3, 'Re:Start'), c(4, 'ウェディング')]      // 6000・1500・300・Re:Start・ウェディング・3000で始まったか
      : mid === 'lycoreco' ? [c(0, 'UD'), n(1) ? `UD合計 ${f(n(1))}個` : '', n(0) > 1 ? `UD最大 ${f(n(2))}個` : '', c(3, '3000'), c(4, '750')]      // UD回数・合計・最大・3000・750
      : mid === 'ghoul999' ? [c(0, '上乗せ'), n(1) ? `1回の最大 ${f(n(1))}発` : '']
      : mid === 'saopb' ? [n(3) ? '1500スタート' : '', c(0, '1500'), c(2, '450'), c(1, '300')] : [];      // 1500・300・450の回数・1500で始まったか
                   // 上乗せの回数・1回の当たりの最大
    return L.filter(Boolean);
  }
  const rushChips = (mid, x) => { const L = rushDet(mid, x); return L.length ? `<div class="ka-rd">${L.map(t => `<span>${t}</span>`).join('')}</div>` : ''; };
  function awardHtml(a) {
    const row = (cls, k, x, a1, body) => `<div class="${cls}" role="button" tabindex="0" data-awk="${k}" data-id="${esc(x.id)}" data-d="${a1 || ''}">${body}</div><div class="ka-awd" hidden></div>`;
    const line = (i, k, x, sub, v, cls) => row(`p p${i + 1}`, k, x, k === 'top' ? '' : x.d, `<div class="ka-rank r${i + 1}">${i + 1}</div><div class="w"><b>${esc(x.name)}${awMe(x.id)}</b><small>${sub}</small></div><strong class="${cls}">${v}</strong><u></u>`), h = a.mo ? '月間' : '';
    return `<div class="ka-aw" data-from="${a.from}" data-to="${a.to}"><h5>${awTag((h || '週間') + 'キング')}${a.mo ? '月' : '週'}の合計収支</h5>${a.top.map((x, i) => line(i, 'top', x, `${x.d}日参加`, yen(x.v), x.v < 0 ? 'ka-neg' : x.v > 0 ? 'ka-pos' : '')).join('')}
${a.hit.length ? `<h5>${awTag(h + '一撃キング')}1回のRUSHの出玉</h5>${a.hit.map((x, i) => line(i, 'hit', x, [M(x.m) ? esc(M(x.m).short) : '', x.c ? x.c + '連' : '', keyLab(x.d)].filter(Boolean).join('・'), `${x.v.toLocaleString()}発`, '').replace('data-awk="hit"', `data-awk="hit" data-m="${esc(x.m)}" data-x="${(x.x || []).map(num).join(',')}"`)).join('')}` : ''}
${a.rare.length ? `<h5>珍しい記録</h5>${a.rare.map(x => row('t', x.d ? 'day' : 'top', x, x.d, `${awTag(x.t)}<div class="w"><b>${esc(x.name)}${awMe(x.id)}</b><small>${esc(x.l)}</small></div><small>${x.d ? keyLab(x.d) + ' ' : ''}${esc(x.v)}</small><u></u>`)).join('')}` : ''}</div>`;
  }
  // 表彰の行を押した時：収支＝期間のグラフ、一撃＝RUSHの内訳とその日のグラフ、珍しい記録＝その日のグラフ
  const SMP = {}, rowMem = {};           // SMP：見本の人のデータ（id は1文字なので、本物の人とは重ならない）
  async function rowOf(d, id) {
    if (SMP[id]) return SMP[id][d] || null;
    const k = d + id; if (rowMem[k]) return rowMem[k];
    const r = await net(`/life/day/${d}/${encodeURIComponent(id)}.json`); if (!r.ok) throw 0; const j = await r.json(); if (!j || !race5(j)) return null;
    const v = dayRow(d, id, j); if (d < jst().d) rowMem[k] = v; return v;
  }
  async function fillDay(el, id, d) {
    const h = `${keyLab(d)} の収支推移`; el.innerHTML = emptyChart(h, '読み込み中…'); el.dataset.d = d; let t;
    try { const r = await rowOf(d, id); t = r ? capDayHtml(r, d, h) : emptyChart(h, 'この日の記録がありません'); } catch (e) { t = emptyChart(h, '読み込めませんでした。もう一度押してください'); }
    if (el.isConnected && el.dataset.d === d) el.innerHTML = t;
  }
  async function fillSpan(el, id, keys, title, word) {      // 日ごとの棒と合計の線。棒を押すと、下にその日のグラフ（onChartTap）
    const val = {}; await Promise.all(keys.map(async (d) => { try { const r = SMP[id] ? SMP[id][d] : null; if (r) val[d] = num(r.m[CAP_ID].profit); else if (!SMP[id]) { const q = await net(`/life/${d.length === 6 ? 'month' : 'day'}/${d}/${encodeURIComponent(id)}/m/${CAP_ID}/profit.json`), j = q.ok ? await q.json() : null; if (typeof j === 'number') val[d] = j; } } catch (e) {} }));
    if (el.isConnected) el.innerHTML = cumChart(toItems(keys, val, null), title, word) + (keys[0] && keys[0].length === 6 ? '' : `<div class="ka-dayl" data-pid="${esc(id)}"><div class="ka-dgn">棒を押すと、その日のグラフが出ます</div></div>`);
  }
  function awBind(root) {
    root.querySelectorAll('.ka-aw [data-awk]').forEach(b => {
      const el = b.nextElementSibling, k = b.dataset.awk, aw = b.closest('.ka-aw');
      b.onclick = () => {
        el.hidden = !el.hidden; b.classList.toggle('op', !el.hidden); if (el.hidden) return;
        if (k === 'top') { const keys = []; for (let t = Date.UTC(+aw.dataset.from.slice(0, 4), +aw.dataset.from.slice(4, 6) - 1, +aw.dataset.from.slice(6)); keys[keys.length - 1] !== aw.dataset.to && keys.length < 31; t += 864e5) keys.push(new Date(t).toISOString().slice(0, 10).replace(/-/g, '')); el.innerHTML = emptyChart('収支推移', '読み込み中…'); fillSpan(el, b.dataset.id, keys, '10万円勝負の成績（合計）', 'その日'); return; }
        el.innerHTML = (k === 'hit' ? rushChips(b.dataset.m, b.dataset.x.split(',')) : '') + '<div></div>'; fillDay(el.lastElementChild, b.dataset.id, b.dataset.d);
      };
      b.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); b.onclick(); } };
    });
  }
  // 表彰の画面（ホールで、週と月に1回ずつ自動で出す）。next：閉じたあと
  KA.awardShow = (a, sample, next) => overlay(`<h3 style="font-size:21px">${sample ? '【見本】' : ''}${awName(a)}</h3><div style="font-size:13px;color:#6a4a4a">${awRange(a)} の10万円勝負・${a.n}人が参加<br>押すと、グラフやRUSHの内訳が見られます</div>${awardHtml(a)}<div class="ka-note">${a.mo ? '月間の称号は、今月' : '週間キングと一撃キングは、今週'}いっぱいレースの名前に付きます。</div><button class="ka-btn">閉じる</button>`, (ov, close) => { awBind(ov); ov.querySelector('.ka-btn').onclick = () => { close(); if (next) next(); }; });
  KA.awardPending = async function () {      // まだ見ていない発表（週、月の順）
    const S = lsGet('dayan:awSeen2', null) || {}, out = [];
    for (const [k, id, f] of [['w', weekKeys(1).filter(capOn)[0], KA.awards], ['m', monthKeys(1).filter(capOn)[0], KA.awardsMonth]]) {
      if (!id || S[k] === id) continue; const a = await f(1); if (a) { S[k] = id; out.push(a); }
    }
    if (out.length) lsSet('dayan:awSeen2', S); return out;
  };
  KA.awardSample = (mo) => {
    const mk = (id, prof, m2) => { SMP[id] = {}; prof.forEach((p, i) => { if (p == null) return; const d = `202701${pad(4 + i)}`, L = []; for (let j = 0; j <= 16; j++) L.push(`${m2}:${j ? j === 16 ? p : Math.max(-99000, Math.round((p * j / 16 + Math.sin(j * 1.9 + i) * 32000 - 18000 * Math.sin(j / 16 * Math.PI)) / 100) * 100) : 0}:${600 + j * 9}`); SMP[id][d] = { _id: id, line: L.join(','), m: { [CAP_ID]: { profit: p, spins: CAP, rushes: 1, mx: 600 + 144 + 1 } } }; }); };
    mk('a', [62000, -48000, 121000, -96000, 88000, -31000, 88000], 0); mk('b', [-90000, null, 392000, -84600, null, -65000, -90000], 2); mk('c', [-20000, 41200, -60000, null, 30000, 12000, -20000], 0); mk('d', [-100000, null, -30000, null, 86000, -100000, null], 0);
    return { from: mo ? '20270101' : '20270104', to: mo ? '20270131' : '20270110', mo: mo ? 1 : 0, n: 5, top: [{ id: 'a', name: '見本A', v: 184000, d: 7 }, { id: 'b', name: '見本B', v: 62400, d: 5 }, { id: 'c', name: '見本C', v: -16800, d: 6 }],
      hit: [{ id: 'b', name: '見本B', v: 52500, c: 7, m: 'ghoul999', x: [9, 15000], d: '20270106' }, { id: 'a', name: '見本A', v: 48300, c: 15, m: 'rezero', x: [6, 8, 1, 2, 1, 0], d: '20270106' }, { id: 'd', name: '見本D', v: 41850, c: 8, m: 'lycoreco', x: [2, 33000, 24000, 2, 3], d: '20270108' }],
      rare: [{ t: '爆負け', id: 'd', name: '見本D', v: 'MAX負けが2日', l: '1回も当たらない日が週に2日', d: '' }, { t: '爆勝ち', id: 'b', name: '見本B', v: '+392,000円', l: '約1,300日に1回', d: '20270106' }] };
  };
  KA.weekId = () => weekKeys(1)[0] + prevMonthKey();      // 週か月が変わったか
  KA.clearBoards = () => Object.keys(rkCache).forEach(k => delete rkCache[k]);
  // ka1.4：ランキング。人を押すと、その人の詳細（数字・グラフ）が開く
  //   ホール：KA.renderRanking(root)  台の中：KA.renderRanking(root, { machine:'lycoreco' })（台の切り替えなし）
  const RK = { cm: 'bal', mach: 'all', met: 'rush', per: 'd', oth: 'spins', worst: false, open: '' };
  const balPath = (mid) => mid === 'all' ? '/life' : mid === 'rezero' ? '/bal' : `/${mid === 'lycoreco' ? 'lyco' : mid}/bal`;
  const rushPath = (mid) => mid === 'rezero' ? '/rush' : `/${mid === 'lycoreco' ? 'lyco' : mid}/rush`;
  const n6Lab = (mid) => mid === 'rezero' ? '6000回数' : mid === 'ghoul999' ? '上乗せ回数' : mid === 'saopb' ? '1500個の回数' : 'UD回数';
  const OTHERS = (mid) => [['spins', '回転数'], ['rushes', 'RUSH回数'], ['mc', '最大連チャン'], ['n6000', n6Lab(mid)]].concat(mid === 'rezero' ? [['wed', 'ウェディング'], ['hama', 'ハマり']] : mid === 'ghoul999' || mid === 'saopb' ? [['maxHama', 'ハマり']] : []);
  const shortYen = (v) => Math.abs(v) >= 10000 ? `${v < 0 ? '−' : ''}${(Math.round(Math.abs(v) / 1000) / 10)}万` : `${Math.round(v)}`;
  function dtile(l, v, cls) { return `<div class="ka-dt"><i>${l}</i><b class="${cls || ''}">${v}</b></div>`; }
  // ka1.5：リゼロのマイデータと同じグラフ（累計の線＋日ごと／月ごとの棒。棒を押すとその日の金額）
  //   items: [{ k:'YYYYMMDD' か 'YYYYMM', day:その日の収支, cum:累計 }]
  const keyLab = (k) => k.length === 6 ? `${+k.slice(4)}月` : `${+k.slice(4, 6)}/${+k.slice(6)}`;
  function emptyChart(title, msg) { return `<div class="ka-dg"><div class="ka-dgh"><span>${title}</span></div><div class="ka-dgn">${msg || 'データが貯まるとグラフが出ます'}</div></div>`; }
  function cumChart(items, title, unitWord) {
    if (!items.length || items.every(x => !x.day)) return emptyChart(title);
    const vals = [0].concat(items.map(x => x.cum), items.map(x => x.day));
    const mn0 = Math.min(...vals), mx0 = Math.max(...vals), r0 = (mx0 - mn0) || 1;
    const raw = r0 / 3, pw = Math.pow(10, Math.floor(Math.log10(raw))), nn = raw / pw, step = (nn <= 1 ? 1 : nn <= 2 ? 2 : nn <= 5 ? 5 : 10) * pw;
    const mn = mn0 - r0 * .06, mx = mx0 + r0 * .06;
    const W = 300, H = 130, PL = 38, PR = 8, PT = 8, PB = 18, n = items.length, slot = (W - PL - PR) / n;
    const X = i => PL + slot * (i + .5), Y = v => PT + (mx - v) / (mx - mn) * (H - PT - PB), y0 = Y(0), bw = Math.max(2, Math.min(14, slot * .7));
    let grid = '';
    for (let v = Math.ceil(mn / step) * step; v <= mx; v += step) { const y = Y(v).toFixed(1); grid += `<line x1="${PL}" x2="${W - PR}" y1="${y}" y2="${y}" class="${Math.abs(v) < 1e-6 ? 'z' : 'g'}"/><text x="${PL - 4}" y="${(+y + 3).toFixed(1)}" text-anchor="end">${shortYen(Math.round(v))}</text>`; }
    const bars = items.map((x, i) => { if (!x.day) return ''; const y = Y(x.day), a = `data-kak="${x.k}" data-kag="${keyLab(x.k)}" data-kav="${yen(x.day)}" data-kac="${x.day < 0 ? 'ka-neg' : 'ka-pos'}" data-kai="${i}"`;
      return `<rect ${a} x="${(X(i) - bw / 2).toFixed(1)}" y="${Math.min(y, y0).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(1, Math.abs(y - y0)).toFixed(1)}" rx="1.5" class="b ${x.day > 0 ? 'p' : 'n'}"/><rect ${a} x="${(X(i) - slot / 2).toFixed(1)}" y="0" width="${slot.toFixed(1)}" height="${H - PB}" fill="transparent"/>`; }).join('');
    let line = '';
    for (let i = 1; i < n; i++) line += `<line x1="${X(i - 1).toFixed(1)}" y1="${Y(items[i - 1].cum).toFixed(1)}" x2="${X(i).toFixed(1)}" y2="${Y(items[i].cum).toFixed(1)}" class="${(items[i - 1].cum + items[i].cum) / 2 >= 0 ? 'cu' : 'cd'}"/>`;
    const last = items[n - 1].cum;
    return `<div class="ka-dg"><div class="ka-dgh"><span>${title}</span><b class="${last < 0 ? 'ka-neg' : last > 0 ? 'ka-pos' : ''}">${yen(last)}</b></div>
<svg viewBox="0 0 ${W} ${H}">${grid}${bars}${line}<circle cx="${X(n - 1).toFixed(1)}" cy="${Y(last).toFixed(1)}" r="3" class="${last >= 0 ? 'du' : 'dd'}"/><text x="${PL}" y="${H - 4}">${keyLab(items[0].k)}</text><text x="${W - PR}" y="${H - 4}" text-anchor="end">${keyLab(items[n - 1].k)}</text></svg>
<div class="ka-dgn"><span class="lg l">━</span> 累計　<span class="lg p">▮</span><span class="lg n">▮</span> ${unitWord || 'その日'}　<span class="ka-gsel">棒を押すと${unitWord || 'その日'}の金額</span></div></div>`;
  }
  KA.cumChart = cumChart;
  // 棒を押した時（画面を描き直さずに、その場で金額を出す）
  function onChartTap(e) {
    const t = e.target && e.target.closest && e.target.closest('[data-kag]'); if (!t) return;
    const g = t.closest('.ka-dg'); if (!g) return;
    e.stopPropagation();
    const dl = g.parentElement && g.parentElement.querySelector(':scope > .ka-dayl'); if (dl && t.dataset.kak.length === 8) fillDay(dl, dl.dataset.pid, t.dataset.kak);      // 10万円勝負：その日のグラフも出す
    g.querySelectorAll('rect.b').forEach(r => r.classList.toggle('on', r.dataset.kai === t.dataset.kai));
    const s = g.querySelector('.ka-gsel'); if (s) s.innerHTML = `<b>${t.dataset.kag}：<span class="${t.dataset.kac}">${t.dataset.kav}</span></b>`;
  }
  // 期間ごとの「並べる日・月」の一覧
  // ka2.12：今年・去年。サーバーにも端末にも月別がずっと残っているので、その年の月別を足す（記録は2026年11月から）
  const MON0 = '202611', isYr = (per) => per === 'yr' || per === 'py';
  function yearKeys(back) { const k = jst(), y = k.y - back, out = []; for (let i = 1; i <= (back ? 12 : k.mo); i++) if (`${y}${pad(i)}` >= MON0) out.push(`${y}${pad(i)}`); return out; }
  const yearPer = (from) => [['yr', '今年'], ['py', '去年']].filter(x => capOn(jst().d) && jst().y - (x[0] === 'py' ? 1 : 0) >= from);      // 1月1日から。記録の無い年は出さない
  function chartKeys(per) {
    const k = jst(), out = [];
    if (isYr(per)) return { keys: yearKeys(per === 'py' ? 1 : 0), monthly: true, title: `${per === 'py' ? '去年' : '今年'}の収支推移`, word: 'その月' };
    if (per === 'w' || per === 'pw') return { keys: weekKeys(per === 'pw' ? 1 : 0), monthly: false, title: `${per === 'pw' ? '先週' : '今週'}の収支推移`, word: 'その日' };
    if (per === 'm') { for (let d = 1; d <= k.da; d++) out.push(`${k.m}${pad(d)}`); return { keys: out, monthly: false, title: '今月の収支推移', word: 'その日' }; }
    if (per === 'pm') { const pm = prevMonthKey(), y = +pm.slice(0, 4), mo = +pm.slice(4), nd = new Date(Date.UTC(y, mo, 0)).getUTCDate(); for (let d = 1; d <= nd; d++) out.push(`${pm}${pad(d)}`); return { keys: out, monthly: false, title: '先月の収支推移', word: 'その日' }; }
    if (per === 'a') { for (let i = 11; i >= 0; i--) { let y = k.y, mo = k.mo - i; while (mo < 1) { mo += 12; y--; } out.push(`${y}${pad(mo)}`); } return { keys: out, monthly: true, title: '通算の収支推移', word: 'その月' }; }
    for (let i = 13; i >= 0; i--) out.push(jst(Date.now() - i * 864e5).d);
    return { keys: out, monthly: false, title: '最近14日の収支', word: 'その日' };
  }
  // 日・月ごとの値から items を作る。total を渡すと、並べた分より前の分を最初に足す（通算）
  function toItems(keys, val, total) {
    const have = keys.filter(x => val[x] != null);
    if (!have.length) return [];
    const first = keys.indexOf(have[0]), ks = keys.slice(first);
    let t = total != null ? total - have.reduce((s, x) => s + num(val[x]), 0) : 0;
    return ks.map(x => ({ k: x, day: num(val[x]), cum: (t += num(val[x])) }));
  }
  // その人の日別（月別）の収支を、各台の日別ランキングから集める（自分はこの端末の記録を優先）
  const pdCache = {};
  async function personVals(pid, mids, keys, monthly) {
    const out = {}, mine = pid === KA.player.pid;
    await Promise.all(mids.map(async (mid) => {
      const loc = mine ? summaryOf(mid) : null, lv = loc ? (monthly ? loc.months : loc.days) || {} : {};
      await Promise.all(keys.map(async (key) => {
        let v = lv[key] ? num(lv[key].profit) : null;
        if (v == null && !isTest()) {
          const p = `${balPath(mid)}/${monthly ? 'month' : 'day'}/${key}/${encodeURIComponent(pid)}/profit`, c = pdCache[p];
          const old = key < jst().d.slice(0, key.length);
          if (c && (old || Date.now() - c.t < 30000)) v = c.v;
          else { try { const r = await net(`${p}.json`); if (r.ok) { const j = await r.json(); v = Number.isFinite(+j) && j !== null ? +j : null; pdCache[p] = { t: Date.now(), v }; } } catch (e) {} }
        }
        if (v != null) out[key] = num(out[key]) + v;
      }));
    }));
    return out;
  }
  // ランキングの詳細の中のグラフ（読み込みが終わったら差し替える）
  async function fillPersonChart(slot, pid, mid, per, total, trendFallback) {
    const ck = chartKeys(per), mids = mid === 'all' ? KA.MACHINES.map(m => m.id) : [mid];
    let items = [];
    try { items = toItems(ck.keys, await personVals(pid, mids, ck.keys, ck.monthly), per === 'a' ? total : null); } catch (e) { items = []; }
    if (!items.some(x => x.day) && trendFallback) {      // 日別が読めない時は、送られてきた「最近14日」を使う
      const tv = String(trendFallback).split(',').map(Number).filter(Number.isFinite).slice(-14), ks = chartKeys('d').keys.slice(14 - tv.length);
      let t = 0; items = tv.map((v, i) => ({ k: ks[i], day: v, cum: (t += v) }));
    }
    if (slot.isConnected) slot.innerHTML = cumChart(items, ck.title, ck.word);
  }
  // ka1.6：1日の中の収支の動き（全台合計。どの台で打っていたかも一緒に）
  //   この端末：localStorage 'dayan:line' = { day, p:[[台の番号, 今日の収支, 0時からの分]], prev:{ day, p } }
  //   ランキング：/life/day/{日}/{pid}/line = "台:収支:分,台:収支:分,…"（間引いて送る）
  function readLine() { const L = lsGet('dayan:line', null); return (L && typeof L === 'object' && Array.isArray(L.p)) ? L : { day: '', p: [] }; }
  function lineTick() {
    if (isTest() || !opts.machine) return;
    unitTick();
    const mi = KA.MACHINES.findIndex(m => m.id === opts.machine); if (mi < 0) return;
    let L = readLine(); const day = W.day, v = KA.wallet.profit(W), now = Date.now(), mm = Math.floor(((now + 9 * 3600e3) % 864e5) / 60000);
    if (L.day !== day) { L = { day, p: [], prev: L.day && L.p.length ? { day: L.day, p: L.p } : L.prev }; }
    const last = L.p[L.p.length - 1];
    if (!last) L.p.push([mi, 0, mm]);
    else if (last[0] !== mi) L.p.push([mi, last[1], mm]);             // 台を移った：同じ収支から新しい台の色で続ける
    const l2 = L.p[L.p.length - 1];
    if (l2[1] === v) return lsSet('dayan:line', L);
    if (L._t && now - L._t < 20000 && L.p.length > 1 && L.p[L.p.length - 2][0] === mi) l2[1] = v, l2[2] = mm;   // 20秒以内は最後の点を動かす
    else { L.p.push([mi, v, mm]); L._t = now; }
    if (L.p.length > 600) L.p = thinLine(L.p, 400);
    lsSet('dayan:line', L);
  }
  // 台が変わる点は必ず残して、点の数を減らす
  function lineMark() { const L = readLine(), l = L.p[L.p.length - 1]; if (L.day !== W.day || !l) return; l[3] = 1; L._t = 0; lsSet('dayan:line', L); }
  function thinLine(p, n) {
    if (p.length <= n) return p.slice();
    const keep = new Set([0, p.length - 1]); p.forEach((x, i) => { if (x[3]) keep.add(i); if (i && p[i - 1][0] !== x[0]) { keep.add(i - 1); keep.add(i); } });
    const step = p.length / Math.max(1, n - keep.size); for (let f = 0; f < p.length; f += step) keep.add(Math.floor(f));
    return [...keep].sort((a, b) => a - b).map(i => p[i]);
  }
  function lineStr(p) { let a = thinLine(p, 90), s = a.map(x => `${x[0]}:${Math.round(x[1])}:${x[2]}`).join(','); while (s.length > 1500 && a.length > 4) { a = thinLine(a, a.length - 10); s = a.map(x => `${x[0]}:${Math.round(x[1])}:${x[2]}`).join(','); } return s; }
  function parseLine(s) { return String(s || '').split(',').map(x => x.split(':').map(Number)).filter(x => x.length >= 2 && x.every(Number.isFinite)); }
  function localLine(dayKey) { const L = readLine(); if (L.day === dayKey) return L.p; if (L.prev && L.prev.day === dayKey) return L.prev.p; return null; }
  // 時刻の記録が無い日：台ごとの1日の記録を「リゼロ → リコリコ」の順につなぐ（どちらも円）
  function joinTrends(byMid) {
    const out = []; let base = 0;
    KA.MACHINES.forEach((m, mi) => {
      const a = String(byMid[m.id] || '').split(',').filter(x => x !== '').map(Number).filter(Number.isFinite);
      if (!a.length) return;
      out.push([mi, base, -1]); a.forEach(v => out.push([mi, base + v, -1])); base += a[a.length - 1];
    });
    return out;
  }
  const mmLab = (mm) => mm >= 0 ? `${Math.floor(mm / 60)}:${pad(mm % 60)}` : '';
  // 1本の線。打っていた台ごとに線の色を変える
  function dayLine(p, title, approx) {
    if (!p || p.length < 2) return emptyChart(title);
    const vs = [0].concat(p.map(x => x[1])), mn0 = Math.min(...vs), mx0 = Math.max(...vs), r0 = (mx0 - mn0) || 1;
    const raw = r0 / 3, pw = Math.pow(10, Math.floor(Math.log10(raw))), nn = raw / pw, step = (nn <= 1 ? 1 : nn <= 2 ? 2 : nn <= 5 ? 5 : 10) * pw;
    const mn = mn0 - r0 * .06, mx = mx0 + r0 * .06, W2 = 300, H = 130, PL = 38, PR = 8, PT = 8, PB = 18, n = p.length;
    const X = i => PL + i * (W2 - PL - PR) / (n - 1), Y = v => PT + (mx - v) / (mx - mn) * (H - PT - PB);
    let grid = '';
    for (let v = Math.ceil(mn / step) * step; v <= mx; v += step) { const y = Y(v).toFixed(1); grid += `<line x1="${PL}" x2="${W2 - PR}" y1="${y}" y2="${y}" class="${Math.abs(v) < 1e-6 ? 'z' : 'g'}"/><text x="${PL - 4}" y="${(+y + 3).toFixed(1)}" text-anchor="end">${shortYen(Math.round(v))}</text>`; }
    let segs = ''; const used = new Set();
    for (let i = 1; i < n; i++) { const m = KA.MACHINES[p[i][0]] || KA.MACHINES[0]; used.add(m.id); segs += `<line x1="${X(i - 1).toFixed(1)}" y1="${Y(p[i - 1][1]).toFixed(1)}" x2="${X(i).toFixed(1)}" y2="${Y(p[i][1]).toFixed(1)}" stroke="${m.color}" stroke-width="2.2" stroke-linecap="round"/>`; }
    const last = p[n - 1][1], lm = KA.MACHINES[p[n - 1][0]] || KA.MACHINES[0];
    const hi = Math.max(...p.map(x => x[1])), lo = Math.min(...p.map(x => x[1]));
    const t0 = mmLab(p[0][2]), t1 = mmLab(p[n - 1][2]);
    return `<div class="ka-dg"><div class="ka-dgh"><span>${title}</span><b class="${last < 0 ? 'ka-neg' : last > 0 ? 'ka-pos' : ''}">${yen(last)}</b></div>
<svg viewBox="0 0 ${W2} ${H}">${grid}${segs}<circle cx="${X(n - 1).toFixed(1)}" cy="${Y(last).toFixed(1)}" r="3" fill="${lm.color}"/>${t0 ? `<text x="${PL}" y="${H - 4}">${t0}</text><text x="${W2 - PR}" y="${H - 4}" text-anchor="end">${t1}</text>` : ''}</svg>
<div class="ka-dgn">${KA.MACHINES.filter(m => used.has(m.id)).map(m => `<span class="ka-dot" style="background:${m.color}"></span> ${esc(m.short)}`).join('　')}　最高 ${yen(hi)}／最低 ${yen(lo)}${approx ? '<br>※この日は台ごとの記録をつないでいます（順番は実際と違うことがあります）' : ''}</div></div>`;
  }
  KA.dayLine = dayLine;
  // その人のその日の線を用意する（自分はこの端末の記録 → ランキングの line → 台ごとの記録をつなぐ）
  async function fillDayLine(slot, pid, mid, dayKey, title, lineStrFromBoard, perM) {
    let p = null, approx = false;
    const mi = mid === 'all' ? -1 : KA.MACHINES.findIndex(m => m.id === mid);
    if (mid === 'all') {
      if (pid === KA.player.pid) p = localLine(dayKey);
      if ((!p || p.length < 2) && lineStrFromBoard) p = parseLine(lineStrFromBoard);
    }
    if (!p || p.length < 2) {
      const mids = mid === 'all' ? KA.MACHINES.map(m => m.id) : [mid], by = {};
      await Promise.all(mids.map(async (id) => { try { const r = await net(`${balPath(id)}/day/${dayKey}/${encodeURIComponent(pid)}/trend.json`); if (r.ok) { const j = await r.json(); if (typeof j === 'string') by[id] = j; } } catch (e) {} }));
      // 1日の記録が無い台（ly2.0 より前のリコリコなど）は、その日の収支だけを1本でつなぐ
      if (mid === 'all' && perM) KA.MACHINES.forEach(m => { const b = perM[m.id]; if (!by[m.id] && b && num(b.profit)) by[m.id] = String(Math.round(num(b.profit))); });
      p = joinTrends(by); approx = mid === 'all' && Object.keys(by).length > 1;
      if (p.length && p[0][1] !== 0) p.unshift([p[0][0], 0, -1]);
    }
    if (mi >= 0 && p) p = p.map(x => [mi, x[1], x[2]]);
    if (slot.isConnected) slot.innerHTML = dayLine(p, title, approx);
  }
  const dayTitle = (per) => `${per === 'y' ? '昨日' : '今日'}の収支推移`;
  function chartSlot(r) { const dl = RK.per === 'd' || RK.per === 'y'; return `<div class="ka-pchart" data-pid="${esc(r._id || '')}">${emptyChart(dl ? dayTitle(RK.per) : chartKeys(RK.per).title, '読み込み中…')}</div>`; }
  function detailLife(r) {
    const rows = KA.MACHINES.map(m => { const b = (r.m || {})[m.id]; if (!b) return ''; return `<tr><td><span class="ka-dot" style="background:${m.color}"></span> ${esc(m.short)}</td><td class="r ${num(b.profit) < 0 ? 'ka-neg' : num(b.profit) > 0 ? 'ka-pos' : ''}">${yen(num(b.profit))}</td><td class="r ka-dim">${num(b.spins).toLocaleString()}回転</td><td class="r ka-dim">${b.rushes != null ? 'RUSH ' + num(b.rushes) : ''}</td></tr>`; }).join('');
    return `<div class="ka-det"><div class="ka-dts">${dtile('回転数', num(r.spins).toLocaleString() + '回転')}${dtile('RUSH回数', num(r.rushes).toLocaleString() + '回')}${dtile('最高RUSH出玉', num(r.mx) ? num(r.mx).toLocaleString() + '発' : '−')}${dtile('遊んだ台', Object.keys(r.m || {}).filter(M).length + '機種')}</div>
${rows ? `<table class="ka-tbl">${rows}</table>` : ''}${chartSlot(r)}</div>`;
  }
  function detailBal(r, mid) {
    const sp = num(r.spins), h = num(r.hits), D = '−', cnt = (c) => `${c.toLocaleString()}回（${c ? '1/' + (sp / c).toFixed(1) : '-'}）`;
    // グール999：初当たりの内訳（図柄揃い,CHARGE）は wedv に入っている。前の版で送られた記録には無い
    const gh = mid === 'ghoul999', zc = gh && typeof r.wedv === 'string' ? r.wedv.split(',').map(num) : null, avg = gh ? (zc ? zc[0] : 0) : h;
    const per = { d: '今日', y: '昨日', w: '今週', pw: '先週', m: '今月', pm: '先月', yr: '今年', py: '去年', a: '通算' }[RK.per];
    return `<div class="ka-det"><div class="ka-dts">${dtile('総回転', sp.toLocaleString() + '回転')}${dtile(gh ? '初当たり（合計）' : '初当たり', cnt(h))}${gh ? dtile('図柄揃い', zc ? cnt(zc[0]) : D) + dtile('喰種CHARGE', zc ? cnt(zc[1]) : D) : ''}
${dtile('RUSH回数', num(r.rushes).toLocaleString() + '回')}${dtile('総獲得出玉', num(r.disp).toLocaleString() + '発')}
${dtile('最高出玉', num(r.maxDisp) ? num(r.maxDisp).toLocaleString() + '発' : D)}${dtile(n6Lab(mid), num(r.n6000) + '回')}
${dtile('最大連チャン', num(r.mc) ? num(r.mc) + '連' : D)}
${dtile('最大ハマり', num(r.maxHama) ? num(r.maxHama).toLocaleString() + '回転' : D)}${dtile('平均ハマり', avg ? Math.round(sp / avg).toLocaleString() + '回転' : D)}
${mid === 'rezero' && num(r.wed) ? dtile('ウェディング', num(r.wed) + '回') : ''}</div>${chartSlot(r)}</div>`;
  }
  // みんなのレースの内訳：勝負の分だけ（決まったあとに打った分は入れない）
  function capRows(r) { return KA.MACHINES.map(m => ({ m, b: (r.m || {})[CAP_ID + m.id] })).filter(x => x.b); }
  function detailCap(r) {
    const c = r.m[CAP_ID], L = capRows(r), t = (f) => L.reduce((s, x) => s + num(x.b[f]), 0), day = RK.per === 'd' || RK.per === 'y', w = day ? '10万円勝負の収支推移' : isYr(RK.per) ? '月ごとの成績' : '日ごとの成績';
    const rows = L.map(({ m, b }) => `<tr><td><span class="ka-dot" style="background:${m.color}"></span> ${esc(m.short)}</td><td class="r ${num(b.profit) < 0 ? 'ka-neg' : num(b.profit) > 0 ? 'ka-pos' : ''}">${yen(num(b.profit))}</td><td class="r ka-dim">${num(b.spins).toLocaleString()}回転</td><td class="r ka-dim">RUSH ${num(b.rushes)}</td></tr>`).join('');
    const lk = day ? luckOf(c) : null, bx = bestOf(r);
    return `<div class="ka-det">${lk ? `<div class="ka-luck">${luckTxt(lk)}${rareOf(r).map(y => awTag(y.t)).join('')}<small>ふつうの台で10万円分打った時の確率から計算</small></div>` : ''}<div class="ka-dts">${dtile('使った分', capY(c.spins))}${L.length ? dtile('回転数', t('spins').toLocaleString() + '回転') + dtile('RUSH回数', t('rushes').toLocaleString() + '回') + dtile('遊んだ台', L.length + '機種') : ''}${bx ? dtile('最大の一撃', `${bx.v.toLocaleString()}発`) + dtile('その時の台', `${bx.m ? esc(bx.m.short) : '−'}${bx.c ? `・${bx.c}連` : ''}`) : ''}</div>${bx && bx.m ? rushChips(bx.m.id, bx.x) : ''}
${rows ? `<table class="ka-tbl">${rows}</table>` : ''}<div class="ka-pchart" data-pid="${esc(r._id || '')}">${emptyChart(w, '読み込み中…')}</div></div>`;
  }
  // 1日：決まった時までの線。最後は成績の金額にそろえる
  function cutLine(p, c) {
    if (!p || p.length < 2 || !num(c.mx)) return p;
    const e = num(c.mx) - 1, v = num(c.profit); let i = p.length - 1;
    while (i > 0 && !(p[i][2] <= e + 1 && p[i][2] >= e - 1 && Math.abs(p[i][1] - v) < 2)) i--;
    if (i > 0) return p.slice(0, i + 1);
    const q = p.filter(x => x[2] < e), l = q[q.length - 1] || p[0]; return (q.length ? q : [p[0]]).concat([[l[0], v, e]]);
  }
  function capDayHtml(r, day, title) {
      const c = r.m[CAP_ID];
      let p = r._id === KA.player.pid ? localLine(day) : null; if (!p || p.length < 2) p = parseLine(r.line);
      p = cutLine(p, c); let approx = false;
      if (!p || p.length < 2) { const by = {}, L = capRows(r); L.forEach(x => { by[x.m.id] = String(num(x.b.profit)); }); p = joinTrends(by); approx = L.length > 1; }
      return dayLine(p, title || '10万円勝負の収支推移', approx);
  }
  async function fillCapChart(slot, r, day) {
    if (day) { if (slot.isConnected) slot.innerHTML = capDayHtml(r, day); return; }
    const ck = chartKeys(RK.per); return fillSpan(slot, r._id, ck.keys, '10万円勝負の成績（合計）', ck.word);
  }
  KA.renderRanking = async function (root, ro) {
    injectCSS(); if (!root) return;
    ro = ro || {};
    const fixed = ro.machine || null; if (fixed) RK.mach = fixed; else if (RK._fixed) RK.mach = 'all';
    RK._fixed = !!fixed;
    const k = jst(), y = yesterdayKey(), myName = KA.player.name, myPid = KA.player.pid; let tags = {}, aw = null;
    if (!root.querySelector('.ka-wrap')) { RK.met = !fixed && (ro.met || capOn(k.d)) ? 'cap' : 'rush'; if (RK.met === 'cap') RK.per = ro.per || 'd'; }      // ホールは「みんなのレース」が主役。今までのランキングは「記録」                  // 開いた時は、いつもRUSH出玉から
    if (RK.met === 'cap') RK.mach = 'all';
    const mid = RK.mach, race = RK.met === 'cap', hitR = race && RK.cm === 'hit';
    if (mid === 'all' ? RK.met === 'other' : RK.met === 'cap') RK.met = 'rush';
    const others = mid === 'all' ? [] : OTHERS(mid);
    if (RK.met === 'other' && !others.some(o => o[0] === RK.oth)) RK.oth = 'spins';
    const oth = RK.met === 'other' ? RK.oth : '';
    let perBtn = [['d', '今日'], ['y', '昨日'], ['w', '今週'], ['pw', '先週'], ['m', '今月'], ['pm', '先月'], ...yearPer(RK.met === 'cap' ? 2027 : 2026), ['a', RK.met === 'rush' ? '歴代' : '通算']].filter(x => capOn(jst().d) || !/^p?w$/.test(x[0]));     // 今週・先週は1月1日から
    if (RK.met === 'cap') perBtn = perBtn.filter(x => x[0] !== 'a');
    if (oth === 'hama') perBtn = [['a', '歴代']];
    if (!perBtn.some(p => p[0] === RK.per)) RK.per = perBtn[0][0];
    const seg = (arr, key, cls) => `<div class="ka-seg ${cls || ''}">${arr.map(([v, t]) => `<button data-rk="${key}" data-v="${v}" class="${String(RK[key]) === v ? 'on' : ''}">${t}</button>`).join('')}</div>`;
    const pills = (arr, key) => `<div class="ka-pills ${key === 'per' ? `per p${arr.length}` : ''}">${arr.map(([v, t]) => `<button data-rk="${key}" data-v="${v}" class="${String(RK[key]) === v ? 'on' : ''}">${t}</button>`).join('')}</div>`;
    const machBtn = [['all', '全台']].concat(KA.MACHINES.map(m => [m.id, m.short]));
    const metBtn = mid === 'all' ? [['rush', 'RUSH出玉'], ['bal', '収支']] : [['rush', 'RUSH出玉'], ['bal', '収支'], ['other', 'その他']];
    root.innerHTML = `<div class="ka-wrap">${fixed ? '' : `<div class="ka-seg ka-top"><button data-rk="met" data-v="cap" class="${race ? 'on' : ''}">10万円勝負</button><button data-rk="met" data-v="rush" class="${race ? '' : 'on'}">全部の記録</button></div>`}${race ? seg([['bal', '収支'], ['hit', '一撃']], 'cm', 'ka-s2') : (fixed ? '' : seg(machBtn, 'mach')) + seg(metBtn, 'met', 'ka-s2')}${RK.met === 'other' ? pills(others, 'oth') : ''}${RK.met === 'bal' ? pills([['false', 'ベスト'], ['true', 'ワースト']], 'worst') : ''}${pills(perBtn, 'per')}<div class="ka-body"><div class="ka-empty">読み込み中…</div></div></div>`;
    root.querySelectorAll('[data-rk]').forEach(b => b.onclick = () => { const key = b.dataset.rk; RK[key] = key === 'worst' ? b.dataset.v === 'true' : b.dataset.v; RK.open = ''; KA.renderRanking(root, ro); });
    const body = root.querySelector('.ka-body');
    const dk = RK.per === 'd' ? k.d : RK.per === 'y' ? y : null;
    const perPath = (base) => RK.per === 'a' ? `${base}/all` : RK.per === 'm' ? `${base}/month/${k.m}` : RK.per === 'pm' ? `${base}/month/${prevMonthKey()}` : `${base}/day/${dk}`;
    const wk = RK.per === 'w' ? weekKeys() : RK.per === 'pw' ? weekKeys(1) : null;
    const yk = isYr(RK.per) ? yearKeys(RK.per === 'py' ? 1 : 0) : null;
    const board = (base, f, asc, best) => yk ? yearBoard(base, f, yk, best) : wk ? weekBoard(base, f, wk, best) : getBoard(perPath(base), f, asc);
    let rows = [], unit = '', isMe = () => false, sub = () => '', dotOf = () => '', detail = null;
    try {
      if (RK.met === 'bal' || (RK.met === 'other' && oth !== 'hama')) {
        const f = RK.met === 'bal' ? 'profit' : oth, asc = RK.met === 'bal' && RK.worst;
        rows = (await board(balPath(mid), f === 'maxHama' ? 'spins' : f, asc)).filter(r => Number.isFinite(+r.profit) && num(r.spins) > 0 && (RK.met === 'bal' || num(r[f]) > 0)).map(r => ({ name: r.name, v: num(r[f]), id: r._id, r }));
        isMe = (x) => x.id === myPid;
        unit = f === 'profit' ? 'yen' : f === 'spins' || f === 'maxHama' ? 'spin' : f === 'mc' ? 'ren' : 'kai';
        if (mid === 'all') { sub = (x) => `${num(x.r.spins).toLocaleString()}回転・RUSH ${num(x.r.rushes)}回`; detail = (x) => detailLife(x.r); }
        else { sub = (x) => `${num(x.r.spins).toLocaleString()}回転・RUSH ${num(x.r.rushes)}回${num(x.r.maxDisp) ? '・最高 ' + num(x.r.maxDisp).toLocaleString() + '発' : ''}`; detail = (x) => detailBal(x.r, mid); }
        if (asc) rows.sort((a, b) => a.v - b.v); else rows.sort((a, b) => b.v - a.v);
      } else if (RK.met === 'cap') {
        const day = RK.per === 'd' || RK.per === 'y';
        if (!hitR) tags = await awTags(); if (hitR) { /* 一撃は表彰の札を出さない */ } else if (RK.per === 'pw') aw = await KA.awards(1); else if (RK.per === 'pm') aw = await KA.awardsMonth(1);
        rows = (await board('/life', 'spins')).filter(r => r.m && r.m[CAP_ID] && num(r.m[CAP_ID].spins) > 0).map(r => ({ name: r.name, v: num(r.m[CAP_ID].profit), id: r._id, r, c: r.m[CAP_ID] }));
        isMe = (x) => x.id === myPid; unit = 'yen'; rows.sort((a, b) => b.v - a.v); detail = (x) => detailCap(x.r);
        sub = (x) => { const u = num(x.c.spins), l = Math.max(0, CAP - u); return !day ? `${num(x.c.rushes)}日参加` : capOver(x.c, RK.per === 'y') ? endTxt(x.c) : `挑戦中・残り${capY(l)}`; };
        if (hitR) {      // 勝負の中で一番大きかったRUSH。1人1つ
          rows = rows.filter(x => bestOf(x.r)).map(x => Object.assign(x, { b: bestOf(x.r), v: bestOf(x.r).v })).sort((a, b) => b.v - a.v); unit = 'ball';
          sub = (x) => [x.b.m ? x.b.m.short : '', x.b.c ? `${x.b.c}連` : '', day ? '' : keyLab(String(x.r.m[CAP_BEST].profit))].filter(Boolean).join('・'); dotOf = (x) => x.b.m ? x.b.m.color : '';
        }
      } else if (RK.met === 'rush') {
        const list = mid === 'all' ? KA.MACHINES : [M(mid)];
        for (const m of list) {
          const rr = await board(rushPath(m.id), 'disp', false, true);
          rr.forEach(r => { if (num(r.disp) > 0) rows.push({ name: r.name, v: num(r.disp), r, m }); });
        }
        unit = 'ball'; isMe = (x) => myName && x.name === myName;
        sub = (x) => [mid === 'all' ? x.m.short : '', x.r.no ? `${x.r.no}番` : '', x.r.chains ? `${x.r.chains}連` : ''].filter(Boolean).join('・');
        dotOf = (x) => mid === 'all' && x.m ? x.m.color : '';
        rows.sort((a, b) => b.v - a.v);
      } else {
        rows = (await getBoard('/ranking/hama', 'spins')).filter(r => num(r.spins) > 0).map(r => ({ name: r.name, v: num(r.spins), r }));
        unit = 'spin'; isMe = (x) => myName && x.name === myName; rows.sort((a, b) => b.v - a.v);
      }
    } catch (e) { rows = []; }
    const fmt = (v) => unit === 'yen' ? yen(v) : unit === 'ball' ? `${Math.round(v).toLocaleString()}発` : unit === 'spin' ? `${Math.round(v).toLocaleString()}回転` : unit === 'ren' ? `${v}連` : `${v}回`;
    const capNote = hitR ? '<div class="ka-rkmeta">10万円勝負での、1回のRUSHの最高出玉です。</div>' : !race && !fixed && capOn(k.d) ? '<div class="ka-rkmeta">10万円勝負と、自由に打った分の両方が入っています。</div>' : RK.met === 'cap' ? `<div class="ka-rkmeta">全員同じ10万円分で打った収支です。${RK.per === 'w' ? '<br>日曜の24時で締め切って、月曜に表彰します。' : RK.per === 'm' ? '<br>月末の24時で締め切って、翌月1日に表彰します。' : ''}</div>${aw ? `<div class="ka-awc"><h4>${awRange(aw)} の表彰</h4><div style="font-size:12px;opacity:.8">押すと、グラフやRUSHの内訳が見られます</div>${awardHtml(aw)}</div>` : ''}${RK.per === 'pw' || RK.per === 'pm' ? `<button class="ka-more" data-aw>これまでの${RK.per === 'pw' ? '週' : '月'}の表彰</button>` : ''}` : '';
    const bindAw = () => { awBind(body); const b = body.querySelector('[data-aw]'); if (b) b.onclick = async () => { b.disabled = true; b.textContent = '読み込み中…'; let h = ''; const mo = RK.per === 'pm'; for (let i = 2; i <= (mo ? 4 : 9); i++) { const a = await (mo ? KA.awardsMonth(i) : KA.awards(i)); if (a) h += `<div class="ka-awc"><h4>${awRange(a)} の表彰</h4>${awardHtml(a)}</div>`; } if (b.isConnected) { b.outerHTML = h || '<div class="ka-empty" style="margin-bottom:10px">まだありません</div>'; awBind(body); } }; };
    if (!rows.length) { body.innerHTML = `${capNote}<div class="ka-empty">${RK.met === 'cap' && !capOn(k.d) ? '1月1日 0時スタート' : 'まだ記録がありません'}</div>`; bindAw(); return; }
    const top = rows.slice(0, 50), my = rows.findIndex(isMe);
    const dot = (x) => { const c = dotOf(x); return c ? `<span class="ka-dot" style="background:${c}"></span> ` : ''; };
    const vcls = (v) => unit === 'yen' ? (v < 0 ? 'ka-neg' : v > 0 ? 'ka-pos' : '') : '';
    const perName = { d: `${k.y}/${k.mo}/${k.da}`, y: '昨日', w: wk && `${keyLab(wk[0])}（月）〜今日`, pw: wk && `${keyLab(wk[0])}〜${keyLab(wk[wk.length - 1])}`, m: `${k.y}/${k.mo}`, pm: `${+prevMonthKey().slice(0, 4)}/${+prevMonthKey().slice(4)}`, yr: `${k.y}年`, py: `${k.y - 1}年`, a: RK.met === 'rush' || oth === 'hama' ? '歴代' : '通算' }[RK.per];
    const meta = `${oth === 'maxHama' ? '図柄揃いまでの回転数（今ハマっている分も入ります。CHARGEでは0に戻りません）<br>' : ''}${perName}（日本時間）・上位${top.length}・${my >= 0 ? `あなたは ${my + 1} 位` : 'あなたはランク外'}${detail ? '<br><span class="ka-rkhint">名前を押すと、その人の' + (race ? '内訳' : '詳細') + 'が見られます</span>' : ''}`;
    const tagLine = (x) => { const h = (dk ? rareOf(x.r) : []).map(y => awTag(y.t)).join('') + (tags[x.id] || []).map(awTag).join(''); return h ? `<div class="ka-tl">${h}</div>` : ''; };
    const row = (x, i) => { const key = x.id || ''; const op = detail && key && RK.open === key;
      return `<div class="ka-row ${isMe(x) ? 'me' : ''} ${detail ? 'tap' : ''} ${op ? 'op' : ''}" ${detail && key ? `data-open="${esc(key)}"` : ''}><div class="ka-rank ${i < 3 ? 'r' + (i + 1) : ''}">${i + 1}</div><div class="ka-who"><div class="nm">${esc(x.name || '名無し')}${isMe(x) ? '<i>（あなた）</i>' : ''}</div>${race ? tagLine(x) : ''}${sub(x) || dotOf(x) ? `<div class="sb">${dot(x)}${esc(sub(x))}</div>` : ''}${race && !hitR && dk ? raceBar(x.c, RK.per === 'y') : ''}</div><div class="ka-val ${vcls(x.v)}">${fmt(x.v)}</div></div>${op ? detail(x) : ''}`; };
    body.innerHTML = `${capNote}<div class="ka-rkmeta">${meta}</div><div class="ka-rk">${top.map(row).join('')}</div>` + (my >= 50 ? `<div class="ka-rk" style="margin-top:6px">${row(rows[my], my)}</div>` : '');
    bindAw(); body.querySelectorAll('[data-open]').forEach(el => el.onclick = () => { RK.open = RK.open === el.dataset.open ? '' : el.dataset.open; KA.renderRanking(root, ro); });
    body.querySelectorAll('.ka-pchart').forEach(el => { const x = rows.find(q => q.id === el.dataset.pid); if (!x) return;
      if (race) return fillCapChart(el, x.r, dk);
      if (RK.per === 'd' || RK.per === 'y') fillDayLine(el, x.id, mid, dk, dayTitle(RK.per), x.r.line, x.r.m);
      else fillPersonChart(el, x.id, mid, RK.per, num(x.r.profit), null); });
  };

  // =====================================================================
  // 9. 生涯収支の画面（ホール・各台で共通）
  // =====================================================================
  //   ka2.18：「10万円勝負」と「自由」に分けた。自由＝全部の収支から、10万円勝負の分を引いた物
  const LF = { mode: 'cap', per: 'a' };
  const lfSeg = () => capOn(jst().d) ? `<div class="ka-seg ka-top">${[['cap', '10万円勝負'], ['free', '自由']].map(([v, t]) => `<button data-lm="${v}" class="${LF.mode === v ? 'on' : ''}">${t}</button>`).join('')}</div>` : '';
  const lfBind = (root) => { root.querySelectorAll('[data-lm]').forEach(b => b.onclick = () => { LF.mode = b.dataset.lm; KA.renderLife(root); }); root.querySelectorAll('[data-lf]').forEach(b => b.onclick = () => { LF.per = b.dataset.lf; KA.renderLife(root); }); };
  const lfRows = (get) => KA.MACHINES.map(m => { const b = get(m.id); return `<tr><td><span class="ka-dot" style="background:${m.color}"></span> ${esc(m.short)}</td><td class="r ${b && b.p < 0 ? 'ka-neg' : ''}">${b ? yen(b.p) : '−'}</td><td class="r ka-dim">${b ? b.n.toLocaleString() + '回転' : ''}</td><td class="r ka-dim">${b ? `RUSH ${b.r}` : ''}</td></tr>`; }).join('');
  const lfKeys = (per) => { const k = jst(); if (per === 'a') return () => true; if (per === 'w') { const w = weekKeys(); return (x) => w.includes(x); } const q = per === 'd' ? k.d : per === 'y' ? yesterdayKey() : per === 'pm' ? prevMonthKey() : per === 'yr' ? String(k.y) : per === 'py' ? String(k.y - 1) : k.m; return (x) => x.indexOf(q) === 0; };
  function lifeCap(root) {
    const pers = [['d', '今日'], ['y', '昨日'], ['w', '今週'], ['m', '今月'], ['pm', '先月'], ...(jst().y > 2027 ? [['yr', '今年'], ['py', '去年']] : []), ['a', '通算']]; if (!pers.some(x => x[0] === LF.per)) LF.per = 'a';
    const per = LF.per, hit = lfKeys(per), t = capSum(hit), lab = pers.find(x => x[0] === per)[1], one = per === 'd' || per === 'y', dk = per === 'y' ? yesterdayKey() : jst().d, title = '10万円勝負の収支推移';
    let chart; if (one) { const e = capEntry(dk); chart = e ? capDayHtml({ _id: KA.player.pid, m: e }, dk, title) : emptyChart(title, 'まだ打っていません'); } else {
      const a = capAll(), old = Object.keys(capOld()).filter(hit), val = {}; if (old.length) { Object.keys(a).filter(hit).map(x => x.slice(0, 6)).concat(old).forEach(mo => { val[mo] = capSum(x => x.indexOf(mo) === 0).p; }); } else Object.keys(a).filter(x => hit(x) && num(a[x].u) > 0).forEach(x => { val[x] = num(a[x].p); });
      chart = cumChart(toItems(Object.keys(val).sort(), val, null), title, old.length ? 'その月' : 'その日'); }
    const mk = t.x && KA.MACHINES[num(t.x.i) - 1];
    root.innerHTML = `<div class="ka-wrap">${lfSeg()}<div class="ka-pills per p${pers.length}">${pers.map(([v, s]) => `<button data-lf="${v}" class="${per === v ? 'on' : ''}">${s}</button>`).join('')}</div>
<div class="ka-card"><div class="ka-lbl">${lab}の10万円勝負</div><div class="ka-big ${t.p < 0 ? 'ka-neg' : t.p > 0 ? 'ka-pos' : ''}">${yen(t.p)}</div>
<div class="ka-sub">${one ? (t.d ? '' : 'まだ打っていません') : `${t.d}日参加・プラスの日 ${t.w}日`}${t.x ? `${one ? '' : '<br>'}最大の一撃 ${num(t.x.v).toLocaleString()}発（${mk ? esc(mk.short) : ''}${t.x.c ? `・${t.x.c}連` : ''}）` : ''}</div>
<table class="ka-tbl">${lfRows(id => t.m[id] && { p: Math.round(t.m[id].p), n: Math.round(t.m[id].n), r: Math.max(0, Math.round(t.m[id].r)) })}</table></div>
${chart}
<div class="ka-note ka-note2">この端末で打った、10万円勝負の成績だけの合計です（2027年1月1日から）。</div></div>`;
    lfBind(root);
  }
  KA.renderLife = function (root) {
    injectCSS(); if (!root) return;
    if (!capOn(jst().d)) LF.mode = 'free'; if (LF.mode === 'cap') return lifeCap(root); if (LF.per === 'w') LF.per = 'd';
    const t = lifeTotals(LF.per), k = jst(), ct = capSum(lfKeys(LF.per));      // 勝負の分を引く
    t.profit -= ct.p; Object.keys(ct.m).forEach(id => { const q = ct.m[id], b = t.m[id]; t.spins = Math.max(0, t.spins - q.n); t.rushes = Math.max(0, t.rushes - q.r); if (b) { b.profit = num(b.profit) - q.p; b.spins = Math.max(0, num(b.spins) - q.n); b.rushes = Math.max(0, num(b.rushes) - q.r); if (!b.spins) delete t.m[id]; } });
    t.profit = Math.round(t.profit); t.spins = Math.round(t.spins); t.rushes = Math.round(t.rushes);
    const label = { d: '今日', y: '昨日', m: '今月', pm: '先月', yr: '今年', py: '去年', a: '通算' }[LF.per];
    const rows = lfRows(id => t.m[id] && { p: Math.round(num(t.m[id].profit)), n: Math.round(num(t.m[id].spins)), r: Math.round(num(t.m[id].rushes)) });
    // ka1.5：グラフはリゼロのマイデータと同じ（全台の合計。台ごとの内訳は上の表）
    let ck = chartKeys(LF.per); const val = {};
    if (LF.per === 'a') {      // 通算：この端末に残っている日が90日以内なら日ごと（リゼロのマイデータと同じ）、それより多ければ月ごと
      const ds = new Set(); KA.MACHINES.forEach(m => { const S = summaryOf(m.id); Object.keys((S && S.days) || {}).forEach(x => ds.add(x)); });
      const keys = [...ds].sort(); if (keys.length && keys.length <= 90) ck = { keys, monthly: false, title: '通算の収支推移', word: 'その日' };
    } else if (isYr(LF.per)) {      // 今年・去年：遊んだ月が2つまでなら日ごと、それより多ければ月ごと
      const ds = new Set(), ms = new Set(); KA.MACHINES.forEach(m => { const S = summaryOf(m.id) || {}; Object.keys(S.days || {}).forEach(x => ck.keys.includes(x.slice(0, 6)) && ds.add(x)); Object.keys(S.months || {}).forEach(x => ck.keys.includes(x) && ms.add(x)); });
      if (ds.size && ms.size <= 2) ck = { keys: [...ds].sort(), monthly: false, title: ck.title, word: 'その日' };
    }
    KA.MACHINES.forEach(m => { const S = summaryOf(m.id); if (!S) return; const src = (ck.monthly ? S.months : S.days) || {}; ck.keys.forEach(x => { if (src[x]) val[x] = num(val[x]) + num(src[x].profit); }); });
    ck.keys.forEach(x => { const c = capSum(y => y.indexOf(x) === 0); if (c.d && val[x] != null) val[x] = Math.round(val[x] - c.p); });
    const chart = cumChart(toItems(ck.keys, val, LF.per === 'a' || isYr(LF.per) ? t.profit : null), ck.title, ck.word);      // 今日・昨日は、最近14日のグラフ
    root.innerHTML = `<div class="ka-wrap">${lfSeg()}<div class="ka-pills per">${[['d', '今日'], ['y', '昨日'], ['m', '今月'], ['pm', '先月'], ...yearPer(2026), ['a', '通算']].map(([v, s]) => `<button data-lf="${v}" class="${LF.per === v ? 'on' : ''}">${s}</button>`).join('')}</div>
<div class="ka-card"><div class="ka-lbl">${label}の${capOn(k.d) ? '自由に打った分' : '収支（全台の合計）'}</div><div class="ka-big ${t.profit < 0 ? 'ka-neg' : t.profit > 0 ? 'ka-pos' : ''}">${yen(t.profit)}</div>
<div class="ka-sub">${t.spins.toLocaleString()}回転・RUSH ${t.rushes}回</div>
<table class="ka-tbl">${rows}</table></div>
${chart}
<div class="ka-note ka-note2">この端末で自由に打った分の合計です（10万円勝負の分は入りません）。2026年までの記録もここに入っています。</div></div>`;
    lfBind(root);
  };
  // 台の中の「🏠 ホール」タブ（生涯収支・ランキング）
  const HP = { tab: 'life' };
  KA.mountHallPane = function (root) {
    injectCSS(); if (!root) return;
    root.innerHTML = `<div class="ka-capbox"></div><div class="ka-wrap${KA.unit && opts.machine ? ' ka-th-' + opts.machine : ''}"><div class="ka-seg"><button data-hp="life" class="${HP.tab === 'life' ? 'on' : ''}">生涯収支</button><button data-hp="rank" class="${HP.tab === 'rank' ? 'on' : ''}">ホールのランキング</button></div><div class="ka-hp"></div></div>`;
    root.querySelectorAll('[data-hp]').forEach(b => b.onclick = () => { HP.tab = b.dataset.hp; KA.mountHallPane(root); });
    KA.mountCap(root.querySelector('.ka-capbox'));
    const el = root.querySelector('.ka-hp');
    if (HP.tab === 'life') { KA.renderLife(el); KA.pushLife(false); } else KA.renderRanking(el);
  };

  // =====================================================================
  // 10. 台に座る・離れる
  // =====================================================================
  KA.unit = null;
  // 台の起動時：URLの ?no= を確かめる。だめならホールへ（false を返す）
  KA.enter = function (machineId) {
    opts.machine = machineId;
    const no = +(new URLSearchParams(location.search).get('no') || 0), m = M(machineId);
    if (!m || !m.units.includes(no)) { try { location.replace('/'); } catch (e) {} return false; }
    KA.unit = no;
    try { document.title = `${no}番 ${m.title}｜KingAndoサウザンド`; } catch (e) {}
    return true;
  };
  KA.init = function (o) {
    opts = Object.assign(opts, o || {});
    if (!KA.unit) return;
    injectCSS();
    { const s = summaryOf(opts.machine); KA.spinsAtSit = s && s.all ? num(s.all.spins) : 0; }      // 座った時までの通算の回転（はじめての人かを見る）
    if (TRY || jst().d >= '20270101') { const h = document.createElement('script'); h.src = '/common/howto.js?v=3'; document.body.appendChild(h); }      // はじめての人に、絵で見る遊び方
    W = readWallet();
    if (W.day !== jst().d && !seatBusy()) { settleDay(); setTimeout(showPendingReport, 1200); }   // 前の日の財布のままなら、座る前に精算
    const takeSeat = () => {
      W = readWallet(); W.seat = { m: opts.machine, no: KA.unit, tab: TAB, at: Date.now() };
      W.played = W.played || {}; const pl = W.played[opts.machine] || (W.played[opts.machine] = []); if (!pl.includes(KA.unit)) pl.push(KA.unit);
      writeWallet(); invRef = null;
    };
    if (seatBusy()) {
      overlay(`<h3>別の画面で打っています</h3><div style="font-size:13px;line-height:1.7">同じ端末の別のタブ（または別の台）で、まだ打っている画面があります。<br>持ち玉がずれないよう、どちらか1つで打ってください。</div><button class="ka-btn" data-a="take">こちらで打つ</button><button class="ka-btn ka-alt" data-a="hall">ホールへ戻る</button>`, (ov, close) => {
        ov.querySelector('[data-a=take]').onclick = () => { takeSeat(); location.reload(); };
        ov.querySelector('[data-a=hall]').onclick = () => location.href = '/';
      });
    } else takeSeat();
    // 他のタブが座ったら、この画面は止める
    window.addEventListener('storage', (e) => {
      if (e.key !== 'dayan:wallet' || isTest()) return;
      const w = readWallet();
      if (W.seat && W.seat.tab === TAB && w.seat && w.seat.tab !== TAB) {
        W = w; try { opts.onLost && opts.onLost(); } catch (e2) {}
        overlay(`<h3>別の画面で打ち始めました</h3><div style="font-size:13px;line-height:1.7">持ち玉がずれないよう、この画面は止めました。</div><button class="ka-btn">この画面で打ち直す</button><button class="ka-btn ka-alt">ホールへ戻る</button>`, (ov) => {
          const b = ov.querySelectorAll('button'); b[0].onclick = () => location.reload(); b[1].onclick = () => location.href = '/';
        });
      } else if (!mine()) W = w;
    });
    // 再読み込みの注意（前回RUSH中に中断した）
    const bz = lsGet('dayan:busy', null);
    if (bz && bz.no === KA.unit) { try { localStorage.removeItem('dayan:busy'); } catch (e) {} setTimeout(() => overlay(`<h3>前回はRUSH中に中断されました</h3><div style="font-size:13px;line-height:1.7">再読み込みなどで、RUSHの残りは終わりました。<br>それまでに払い出された玉は、持ち玉に残っています。</div><button class="ka-btn">OK</button>`, (ov, close) => ov.querySelector('button').onclick = close), 600); }
    // 日付の確認・保存
    setInterval(() => { checkDay(); if (mine() && !isTest()) { W.seat.at = Date.now(); writeWallet(); } }, 3000);
    setInterval(feedTick, 1300);
    setTimeout(checkDay, 1500);
    setTimeout(showPendingReport, 2500);
    setInterval(() => KA.pushLife(false), 60000);
    window.addEventListener('pagehide', () => {
      try { opts.onSave && opts.onSave(); } catch (e) {}
      sendUD(true);
      if (mine() && !isTest()) { W = Object.assign(readWallet(), { balls: W.balls, cash: W.cash }); W.seat = null; lsSet('dayan:wallet', W); }
    });
    window.addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });   // 戻るボタンで戻ってきた台は、財布を読み直す
    window.addEventListener('beforeunload', (e) => { if (busyNow && !isTest()) { e.preventDefault(); e.returnValue = ''; return ''; } });
  };
  // RUSH中・当たりの途中か
  let busyNow = false;
  KA.busy = function (b) {
    b = !!b && !isTest();
    if (b === busyNow) return; busyNow = b;
    // ka1.8：画面の端の「再読み込みすると…」の表示はやめた（中断の記録だけ残す）
    if (b) lsSet('dayan:busy', { m: opts.machine, no: KA.unit, at: Date.now() });
    else { try { localStorage.removeItem('dayan:busy'); } catch (e) {} }
  };
  // 🏠 ホールへ
  KA.leave = function () {
    if (!isIdle()) { KA.toast('RUSH中・当たりの途中はホールに戻れません'); return false; }
    try { opts.onSave && opts.onSave(); } catch (e) {}
    sendUD(true); KA.pushLife(true);
    if (mine() && !isTest()) { W.seat = null; lsSet('dayan:wallet', W); }
    try { localStorage.removeItem('dayan:busy'); } catch (e) {}
    busyNow = false;
    setTimeout(() => { location.href = '/'; }, 120);
    return true;
  };
  KA.mountHome = function (btn) {
    if (!btn) return;
    btn.textContent = '🏠 ホール';
    btn.onclick = (e) => { e.preventDefault(); KA.leave(); };
  };
  KA.sit = function (no) { const m = machineOfUnit(no); if (m) location.href = `${m.path}?no=${no}`; };

  // ホール用：日付の確認と、報告の表示
  KA.initHall = function () {
    opts.machine = null; injectCSS();
    W = readWallet();
    if (W.day !== jst().d && !seatBusy()) settleDay();
    if (W.seat && Date.now() - (W.seat.at || 0) > 8000) { W.seat = null; writeWallet(); }
    KA.pushLife(true);
  };
})();
