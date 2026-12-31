// =========================================================================
// data.js（p0.37）: データ欄（今日のデータ・設定推測・履歴・日別）
//   ・台の設定を当てる材料（おみくじ・コイン・トロフィー・リザルトなど）を、出た順に全部残して見せる
//   ・設定推測は、示唆と当たり方から計算した「見込み」。割合は spec.js の hintW と SETTINGS をそのまま使う。抽選には関わらない
//   ・日付か設定が変わったら「今日」を新しく始め、それまでの分は日別に残す（最大60日）
//   ・記録は game.js の G の中（saopb:save）。テスト中の分は、終わると消える
// =========================================================================
'use strict';
const Data = (() => {
  const SETS = [1, 2, 4, 5, 6], KEEP = { log: 600, past: 60, hist: 300 }, TABS = [['now', '今日のデータ'], ['set', '設定推測'], ['hist', '履歴'], ['days', '日別']];
  let tab = 'now';
  const base = () => ({ spins: G.spins, hits: G.hits, lts: G.lts, balls: G.balls, invest: G.invest });
  const pct = (v, d = 1) => (v * 100).toFixed(d) + '%', hm = (t) => t ? new Date(t).toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' }) : '';

  // ---- 記録 ----
  function begin() { G.base = base(); G.log = []; G.none = {}; G.pts0 = Math.round(profit()); G.pts = [G.pts0]; G.top = [G.pts0, G.pts0]; }        // 今日を始める
  // 日付か設定が変わる前に呼ぶ：今日の分を日別へ
  function close() {
    if (!G.base) return; const t = today_(); if (t.spins) (G.past = G.past || []).unshift({ d: G.day, set: M.setting, hid: secret ? 1 : 0, ev: eventOf(G.day) ? 1 : 0, spins: t.spins, hits: t.hits, lts: t.lts, yen: t.yen, best: t.best, chain: t.chain }); if (G.past) G.past.length = Math.min(G.past.length, KEEP.past);
  }
  // 示唆が出た時（game.js の told）。c＝その時の条件（リザルトの予選・FINALS など）
  function add(kind, i, c = {}) { (G.log = G.log || []).unshift({ t: Date.now(), k: kind, i, m: c.mode, ch: c.changed ? 1 : 0 }); if (G.log.length > KEEP.log) G.log.length = KEEP.log; }
  const none = (kind) => { G.none = G.none || {}; G.none[kind] = (G.none[kind] || 0) + 1; };      // 出なかった回数（トロフィー・履歴キャラ）。推測の計算だけに使う
  const hist = (h) => { G.hist.unshift({ t: Date.now(), ...h }); if (G.hist.length > KEEP.hist) G.hist.length = KEEP.hist; G.nH = (G.nH || 0) + 1; };
  function today_() {
    const b = G.base || base(), H = G.hist.slice(0, G.hits - b.hits), lt = H.filter(h => h.chain), at = H.map(h => h.at);
    return { H, spins: G.spins - b.spins, hits: G.hits - b.hits, lts: G.lts - b.lts, invest: G.invest - b.invest, ball: G.balls - b.balls - (G.invest - b.invest) / SP.YEN_PER_BALL, get yen() { return this.ball * SP.YEN_PER_BALL; },
      best: Math.max(0, ...H.map(h => h.total)), chain: Math.max(0, ...lt.map(h => h.chain)), avg: lt.length ? lt.reduce((a, h) => a + h.chain, 0) / lt.length : 0, hama: Math.max(G.cur, 0, ...at), out: H.reduce((a, h) => a + h.total, 0),
      big: H.filter(h => h.kind === 'EPILOGUE').length, mid: H.filter(h => h.p0 === 450).length };
  }

  // ---- 設定推測：それぞれの設定なら、今日の出来事がどのくらい起きやすいかを掛け合わせる ----
  function guess() {
    const t = today_(), S = SaoSpec.SETTINGS, L = SETS.map(() => 0), L2 = SETS.map(() => 0), put = (f, l) => SETS.forEach((s, n) => { const v = f(s); l[n] += v > 0 ? Math.log(v) : -1e6; });
    // 示唆
    const W = (e, s) => { if (e.k !== 'win') return SaoSpec.hintW(e.k, s, { mode: e.m === 'FINALS' ? 'FINALS' : 'YOSEN', changed: !!e.ch }); const a = SaoSpec.hintW('win', s, { phantom: true }), b = SaoSpec.hintW('win', s, { phantom: false }), q = SP.PHANTOM_NG; return a.map((x, i) => q * x + (1 - q) * b[i]); };      // 小ウィンドウは、PHANTOMモードか分からないまま（40%）で数える
    for (const e of G.log || []) { if (SETS.every(s => !(W(e, s)[e.i] > 0))) continue; put(s => W(e, s)[e.i], L); }      // PHANTOM の示唆は設定に関わらない
    for (const k in G.none || {}) for (let n = 0; n < G.none[k]; n++) put(s => SaoSpec.hintW(k, s, {})[0], L);
    // 当たり方：初当たりの確率、1500個・450個・300個でLT・LTなし の割合
    put(s => 1, L2); SETS.forEach((s, n) => { const x = S[s]; L2[n] += t.hits * Math.log(x.p) + Math.max(0, t.spins - t.hits) * Math.log(1 - x.p); });
    for (const h of t.H) put(s => { const x = S[s]; return h.kind === 'EPILOGUE' ? x.big : h.p0 === 450 ? x.mid : h.chain ? x.lt : 1 - x.big - x.mid - x.lt; }, L2);
    const D = secret ? SETS.map(() => 0) : distOf(G.day).map(x => Math.log(x / 100));      // その日、朝にその設定が入る割合。設定を隠している時は使わない（朝イチで、その日の割合が分かってしまうため。どの設定も同じ所から始める）
    const norm = (l) => { const m = Math.max(...l), e = l.map(v => Math.exp(v - m)), z = e.reduce((a, b) => a + b, 0); return e.map(v => v / z); };
    return { hint: norm(L), hit: norm(L2), all: norm(L.map((v, i) => v + L2[i] + D[i])), n: (G.log || []).length };
  }
  // 確定で分かったこと（出たら、その設定ではないと言い切れる物）
  function sure() {
    const k = new Set((G.log || []).map(e => (HINT[e.k].list[e.i] || [])[1])), o = [];
    if (k.has('six')) o.push('設定6 濃厚'); else if (k.has('g5')) o.push('設定5以上 濃厚'); else if (k.has('g4')) o.push('設定4以上 濃厚'); else if (k.has('g2')) o.push('設定2以上 濃厚'); if (k.has('n4')) o.push('設定4ではない 濃厚'); return o;
  }

  // ---- 画面 ----
  const tile = (k, v, c = '') => `<div class="dc ${c}"><i>${k}</i><b>${v}</b></div>`, rate = (n, s) => n ? `1/${(s / n).toFixed(1)}` : '—', pn = (v) => v > 0 ? 'pos' : v < 0 ? 'neg' : '';
  const pic = (e) => { const n = e.k === 'coin' ? COIN[e.i] : e.k === 'trophy' ? TROPHY[e.i] : e.k === 'result' ? ALL_RES[e.i] : e.k === 'omi' ? HOLO[e.i] : '', c = HINT[e.k].list[e.i][2]; return n && FX.ok(n) ? `<img class="p-${e.k}" src="${FX.img(n)}" alt="" loading="lazy">` : c ? `<i class="dot" style="background:${paint(c)}"></i>` : ''; };
  function now() {
    const t = today_(), S = SaoSpec.SETTINGS, near = t.hits ? SETS.map(s => [s, Math.abs(Math.log(t.spins / t.hits * S[s].p))]).sort((a, b) => a[1] - b[1])[0][0] : 0;
    return `<div class="dgrid"><div class="dw">${tile('収支（等価）', `<span class="${pn(t.yen)}">${sign(t.yen)}円</span>`, 'big')}</div>
${tile('総回転', fmt(t.spins))}${tile('今のハマり', `<span id="dCur2">${fmt(G.cur)}</span>回転`)}${tile('初当たり', `${fmt(t.hits)}回<small>${rate(t.hits, t.spins)}</small>`)}${tile('LT突入', `${fmt(t.lts)}回<small>${t.hits ? pct(t.lts / t.hits, 0) : '—'}</small>`)}
${tile('最高出玉', fmt(t.best) + '個')}${tile('最大連チャン', t.chain ? t.chain + '連' : '—')}${tile('平均連チャン', t.avg ? t.avg.toFixed(1) + '連' : '—')}${tile('総獲得出玉', fmt(t.out) + '個')}${tile('最大ハマり', fmt(t.hama) + '回転')}${tile('差玉', sign(t.ball) + '発')}${tile('総投資', fmt(t.invest) + '円')}${tile('持ち玉', fmt(G.balls) + '発')}</div>
<h2>差玉グラフ <span id="gTop"></span></h2><canvas id="graph"></canvas>
<h2>設定ごとの確率と見比べる</h2><table class="cmp"><tr><th></th><th>初当たり</th><th>LT突入</th><th>1500個</th><th>450個</th></tr><tr class="me"><td>今日</td><td>${rate(t.hits, t.spins)}</td><td>${t.hits ? pct(t.lts / t.hits) : '—'}</td><td>${t.hits ? pct(t.big / t.hits) : '—'}</td><td>${t.hits ? pct(t.mid / t.hits) : '—'}</td></tr>${SETS.map(s => { const x = S[s]; return `<tr class="${s === near ? 'near' : ''}"><td>設定${s}</td><td>1/${(1 / x.p).toFixed(1)}</td><td>${pct(x.big + x.mid + x.lt)}</td><td>${pct(x.big)}</td><td>${pct(x.mid)}</td></tr>`; }).join('')}</table>
<p>色がついた行は、今日の初当たりに一番近い設定です。${t.hits < 10 ? '当たりが少ないうちは、大きくぶれます。' : ''}</p>`;
  }
  function setTab() {
    const g = guess(), s = sure(), top = Math.max(...g.all), LG = (G.log || []).filter(e => HINT[e.k].list[e.i][1] !== 'base'), cnt = (k) => HINT[k].list.map((_, i) => G.hints[k + '.' + i] || 0);
    const row = (k) => { const c = cnt(k), n = c.reduce((a, b) => a + b, 0); return `<h3>${HINT[k].name}<small>${n}回</small></h3><div class="chips k-${k}">${HINT[k].list.map(([name, m], i) => name === 'なし' ? '' : `<div class="${c[i] ? 'on' : ''} m-${m}">${pic({ k, i })}<b>${name}</b><span>${SaoSpec.MEAN[m]}</span><em>${c[i]}</em></div>`).join('')}</div>`; };
    return `${s.length ? `<div class="sure">${s.join('　')}</div>` : ''}<h2>設定の見込み<small>示唆 ${g.n}個と、当たり方から計算</small></h2>
<div class="bars">${SETS.map((x, i) => `<div class="${g.all[i] === top && g.n + (G.hits - (G.base || G).hits) ? 'top' : ''}"><i>設定${x}</i><u><s style="width:${(g.all[i] * 100).toFixed(1)}%"></s></u><b>${g.all[i] < .0005 ? '0%' : pct(g.all[i], g.all[i] < .1 ? 1 : 0)}</b></div>`).join('')}</div>
<table class="cmp"><tr><th></th>${SETS.map(x => `<th>設定${x}</th>`).join('')}</tr>${secret ? '' : `<tr><td>朝の割合</td>${distOf(G.day).map(v => `<td>${v}%</td>`).join('')}</tr>`}<tr><td>示唆だけ</td>${g.hint.map(v => `<td>${pct(v, 0)}</td>`).join('')}</tr><tr><td>当たり方だけ</td>${g.hit.map(v => `<td>${pct(v, 0)}</td>`).join('')}</tr></table>
<p>${secret ? '示唆と当たり方だけで計算しています。朝は、どの設定も同じ割合から始まります。' : `朝にその設定が入る割合（${eventOf(G.day) || 'ふつうの日'}）と、示唆、当たり方を掛け合わせた計算です。下の2行は、割合を入れずに見た時の値です。いまの台は設定${M.setting}です（設定で「おまかせ」にすると隠せます）。`}</p>
${['omi', 'coin', 'result', 'trophy', 'first', 'six33', 'ura', 'title', 'win'].map(row).join('')}
<h2>出た順の記録<small>意味が「基本」の物は省く</small></h2><ol class="log">${LG.length ? LG.slice(0, 60).map(e => `<li><time>${hm(e.t)}</time><u>${pic(e)}</u><b>${HINT[e.k].name.replace(/（.*/, '')}：${HINT[e.k].list[e.i][0]}</b><span>${SaoSpec.MEAN[HINT[e.k].list[e.i][1]]}</span></li>`).join('') : '<li class="none">まだ示唆は出ていません</li>'}</ol>`;
  }
  const histTab = () => `<ul id="hist">${G.hist.length ? G.hist.slice(0, 100).map(h => `<li><time>${h.t ? new Date(h.t).toLocaleDateString('ja-JP', { month: 'numeric', day: 'numeric' }) + '<br>' + hm(h.t) : ''}</time><span>${fmt(h.at)}<small>回転</small></span><b>${KIND[h.kind]}${h.who ? `<em>${h.who}</em>` : ''}<small>${h.chain ? `LT ${h.chain}連` : 'LTなし'}${h.cut ? '（途中）' : ''}${h.p && h.chain ? `　${Object.keys(h.p).sort((a, b) => b - a).map(k => `${k}個×${h.p[k]}`).join(' ')}` : ''}</small></b><b class="n">${fmt(h.total)}<small>個</small></b></li>`).join('') : '<li class="none">まだ大当たりがありません</li>'}</ul>`;
  function daysTab() {
    const t = today_(), row = (x, now) => `<tr class="${now ? 'me' : ''}"><td>${now ? '今日' : String(x.d).slice(5).replace('-', '/')}${x.ev ? '<small>イベント</small>' : ''}</td><td>${x.set ? x.set : '？'}</td><td>${fmt(x.spins)}</td><td>${fmt(x.hits)}<small>${rate(x.hits, x.spins)}</small></td><td>${fmt(x.lts)}</td><td>${fmt(x.best)}</td><td class="${pn(x.yen)}">${sign(x.yen)}</td></tr>`;
    const P = G.past || [], sum = (k) => P.reduce((a, x) => a + x[k], t[k]);
    return `<table class="cmp days"><tr><th>日付</th><th>設定</th><th>回転</th><th>当たり</th><th>LT</th><th>最高</th><th>収支</th></tr>${row({ ...t, yen: t.yen, set: secret ? 0 : M.setting, ev: eventOf(G.day) }, true)}${P.map(x => row(x)).join('')}</table>
<h2>合計（${P.length + 1}日分）</h2><div class="dgrid">${tile('総回転', fmt(sum('spins')))}${tile('初当たり', `${fmt(sum('hits'))}回<small>${rate(sum('hits'), sum('spins'))}</small>`)}${tile('LT突入', fmt(sum('lts')) + '回')}${tile('収支', `<span class="${pn(sum('yen'))}">${sign(sum('yen'))}円</span>`)}${tile('最高出玉', fmt(G.best) + '個')}${tile('最大連チャン', G.chain ? G.chain + '連' : '—')}</div><p>設定か日付が変わるたびに、1行にまとめて残します。おまかせの日は、今日の分だけ「？」で隠し、日付が変わると答えが出ます。</p>`;
  }
  let last = 0;
  // 回している間は、開いているタブだけを1秒に1回まで描き直す
  function draw(force) {
    const t = today_(); $('dHit').innerHTML = `${fmt(t.hits)}<small>${rate(t.hits, t.spins)}</small>`; $('dLt').innerHTML = `${fmt(t.lts)}<small>${t.hits ? pct(t.lts / t.hits, 0) : '—'}</small>`; const b = $('dBal'); b.textContent = sign(t.ball); b.className = pn(t.ball);
    if (!force && Date.now() - last < 1000 && !isIdle()) return; last = Date.now();
    $('dTabs').innerHTML = TABS.map(([k, n]) => `<button data-dt="${k}" class="${k === tab ? 'on' : ''}">${n}</button>`).join(''); $('dPane').innerHTML = ({ now, set: setTab, hist: histTab, days: daysTab })[tab](); if (tab === 'now') drawGraph();
  }
  function init() { if (!G.base) { G.hints = {}; begin(); } $('dTabs').onclick = (e) => { const k = e.target.dataset.dt; if (k) { tab = k; draw(true); } }; }
  return { begin, close, add, none, hist, draw, init, guess, today: today_, get tab() { return tab; }, set tab(v) { tab = v; } };
})();
