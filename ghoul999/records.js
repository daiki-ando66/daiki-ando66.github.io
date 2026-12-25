'use strict';
// =========================================================================
// records.js（グール999）：記録の保存・マイデータ・ランキング・称号の画面
//   ★ホールのチャットが直すファイル（約束ごと v5）。game.js より先に読む
//   ・ホールの台一覧（/common/kingando.js）で「準備中（soon: true）」の間は SOLO：設定だけ覚えて、記録は一切残さない
//   ・開店すると（soon を外すと）SOLO が false になり、記録・財布・ランキングが動き出す
//   ・日付のキーは 'YYYYMMDD'、月は 'YYYYMM'（日本時間）。テストモード中は書かない
//   ・保存：localStorage ＋ 直前の控え ＋ IndexedDB の写し（localStorage が消えた時に戻す）
// =========================================================================
const SOLO = !(window.KA && KA.unit);
const blank = () => ({ spins: 0, hits: 0, charges: 0, rushes: 0, invest: 0, profit: 0, used: 0, disp: 0, rushDisp: 0, rushHits: 0, rushSpins: 0, loops: 0, maxTotal: 0, maxHama: 0, mc: 0 });
const R = (() => {
  const KEY = 'ghoul999:records', BAK = KEY + ':bak', APP = 'ghoul999', MID = 'ghoul999';
  const DAYS_KEEP = 180, HIST_MAX = 200, PTS_MAX = 400;
  const FBURL = 'https://dayan66-default-rtdb.asia-southeast1.firebasedatabase.app';
  const TITLES = [[0, '喫茶店の客'], [10000, '喫茶店の店員'], [20000, '喰種'], [30000, '赫子使い'], [50000, '半赫者'], [95000, '赫者']];
  let dead = false, lastSig = '', copyAt = 0, idbOk = false, fresh = true;

  // ---- 読み込み ----
  function migrate(o) {
    if (!o || typeof o !== 'object' || (o.app && o.app !== APP)) return null;
    const d = Object.assign({}, o); d.app = APP;
    const L = d.life = Object.assign({}, d.life); L.all = Object.assign(blank(), L.all);
    ['days', 'months'].forEach(k => { const s = L[k] || {}; L[k] = {}; Object.keys(s).forEach(x => L[k][x] = Object.assign(blank(), s[x])); });
    d.stats = Object.assign({}, d.stats); d.stats.play = d.stats.play || {}; d.stats.sim = d.stats.sim || {}; d.stats.simSpins = d.stats.simSpins || 0;
    d.set = Object.assign({ auto: false, speed: 1, autoPush: false }, d.set);
    d.G = d.G || null;
    d.hist = Array.isArray(d.hist) ? d.hist.slice(0, HIST_MAX) : [];
    d.graph = Object.assign({ day: '', p: [], prev: null }, d.graph);
    d.units = Object.assign({ day: '', u: {} }, d.units);
    d.outbox = Array.isArray(d.outbox) ? d.outbox : [];
    return d;
  }
  const readLS = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };

  // ---- IndexedDB の写し ----
  const idb = () => new Promise((res, rej) => { try { const r = indexedDB.open(APP, 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); } catch (e) { rej(e); } });
  const idbDo = (mode, fn) => idb().then(db => new Promise(res => { const tx = db.transaction('kv', mode), rq = fn(tx.objectStore('kv')); tx.oncomplete = () => { db.close(); res(rq.result); }; tx.onerror = tx.onabort = () => { db.close(); res(null); }; })).catch(() => null);

  const api = {
    data: null, dead: () => dead,
    load() {
      const o = readLS(KEY);
      if (SOLO) { this.data = migrate({ set: (o || {}).set }); return; }   // 準備中：設定だけ
      const b = o && o.life ? null : readLS(BAK), src = o && o.life ? o : b && b.life ? b : o;
      fresh = !(src && src.life);
      this.data = migrate(src) || migrate({});
      try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch (e) {}
      idbDo('readonly', s => s.get('records')).then(raw => {               // localStorage が消えていた時だけ、写しから戻す
        idbOk = true; if (!fresh || !raw || dead) return;
        let m = null; try { m = migrate(JSON.parse(raw)); } catch (e) {}
        if (m && m.life.all.spins > this.data.life.all.spins) { this.data = m; if (typeof Hall !== 'undefined') Hall.reattach(); this.flush(true); }
      });
    },
    flush(copy) {
      if (dead) return;
      if (SOLO) { try { localStorage.setItem(KEY, JSON.stringify({ set: this.data.set })); } catch (e) {} return; }
      if (testMode) return;
      this.sample(); this.data.G = G;
      const sig = JSON.stringify(Object.assign({}, this.data, { savedAt: 0 }));
      if (sig === lastSig && !copy) return;
      lastSig = sig; this.data.savedAt = Date.now();
      try {
        const s = JSON.stringify(this.data), old = copy || Date.now() - copyAt > 60000;
        if (old) { copyAt = Date.now(); const prev = localStorage.getItem(KEY); if (prev && prev.includes('"life"')) localStorage.setItem(BAK, prev); if (idbOk) idbDo('readwrite', st => st.put(s, 'records')); }
        localStorage.setItem(KEY, s);
      } catch (e) {}
    },
    dayOf: () => jstKey().d,
    buckets() {
      const k = jstKey(), L = this.data.life;
      if (!L.days[k.d]) { L.days[k.d] = blank(); const ks = Object.keys(L.days).sort(); while (ks.length > DAYS_KEEP) delete L.days[ks.shift()]; }
      if (!L.months[k.m]) L.months[k.m] = blank();
      return [L.all, L.days[k.d], L.months[k.m]];
    },
    add(f, v) { if (testMode) return; this.buckets().forEach(b => b[f] = (b[f] || 0) + v); if (!SOLO) { const u = this.unitDay(); u[f] = (u[f] || 0) + v; } },
    max(f, v) { if (testMode) return; this.buckets().forEach(b => b[f] = Math.max(b[f] || 0, v)); },
    stat(bucket, id, hit) { if (testMode) return; const s = this.data.stats[bucket], e = s[id] || (s[id] = [0, 0]); e[0]++; if (hit) e[1]++; },
    // 今日のこの台（台番号ごと。回転率は台ごとに違うため）
    unitDay() { const d = this.dayOf(), U = this.data.units; if (U.day !== d) { U.day = d; U.u = {}; } const no = KA.unit; return U.u[no] || (U.u[no] = blank()); },
    pushHist(h) { if (testMode || SOLO) return; this.data.hist.unshift(Object.assign({ no: KA.unit }, h)); this.data.hist.length = Math.min(this.data.hist.length, HIST_MAX); },
    // 今日の収支の線：[0時からの分, 今日の収支(円)]
    sample() {
      if (testMode || SOLO) return;
      const g = this.data.graph, d = this.dayOf(), now = Date.now(), mm = Math.floor(((now + 9 * 3600e3) % 864e5) / 60000);
      if (g.day !== d) { g.prev = g.day && g.p.length > 1 ? { day: g.day, p: g.p } : null; g.day = d; g.p = []; g.t = 0; }
      const b = this.data.life.days[d]; if (!b) return;
      const v = Math.round(b.profit), l = g.p[g.p.length - 1];
      if (!l) { g.p.push([mm, 0]); if (!v) return; } else if (l[1] === v) return;
      if (g.p.length > 1 && now - (g.t || 0) < 15000) { const x = g.p[g.p.length - 1]; x[0] = mm; x[1] = v; } else { g.p.push([mm, v]); g.t = now; }
      if (g.p.length > PTS_MAX) g.p = g.p.filter((x, i) => i % 2 === 0 || i === g.p.length - 1);
    },
    // ---- 書き出し・読み込み・消す ----
    exportText() { this.flush(true); return JSON.stringify(Object.assign({}, this.data, { exportedAt: Date.now(), outbox: [] }), null, 1); },
    importText(t) {
      let o; try { o = JSON.parse(t); } catch (e) { return { ok: false, msg: 'ファイルの形式が正しくありません' }; }
      if (!o || o.app !== APP || !o.life) return { ok: false, msg: 'グール999の記録ファイルではありません' };
      this.data = migrate(o); return { ok: true, msg: '読み込みました' };
    },
    async resetAll() {
      dead = true; try { localStorage.removeItem(KEY); localStorage.removeItem(BAK); } catch (e) {}
      await idbDo('readwrite', s => s.delete('records'));
    }
  };

  // =======================================================================
  // 画面：今日のこの台・大当たり履歴・マイデータ・ランキング・称号
  // =======================================================================
  const MY = { per: 'd', rank: {} };
  const LAB = { d: '今日', y: '昨日', m: '今月', pm: '先月', a: '通算' };
  const f0 = (n) => Math.round(n || 0).toLocaleString();
  const cls = (n) => n > 0 ? 'ka-pos' : n < 0 ? 'ka-neg' : '';
  const hitsOf = (b) => (b.hits || 0) + (b.charges || 0);
  const rot = (b) => b.used >= 250 ? (b.spins / (b.used / 250)).toFixed(1) : '-';
  const tile = (k, v) => `<div class="ka-dt"><i>${k}</i><b>${v}</b></div>`;
  const wrap = (h) => `<div class="ka-wrap ka-th-${MID}">${h}</div>`;
  const yest = () => jstKey(Date.now() - 864e5).d;
  const prevM = () => { const m = jstKey().m; let y = +m.slice(0, 4), x = +m.slice(4) - 1; if (!x) { x = 12; y--; } return `${y}${pad(x)}`; };
  const keyOf = (per) => per === 'd' ? jstKey().d : per === 'y' ? yest() : per === 'm' ? jstKey().m : per === 'pm' ? prevM() : null;
  const bucketOf = (per) => { const L = api.data.life, k = keyOf(per); return per === 'a' ? L.all : per === 'd' || per === 'y' ? L.days[k] : L.months[k]; };
  const boardOf = (per) => `/${MID}/bal/${per === 'a' ? 'all' : (per === 'd' || per === 'y' ? 'day/' : 'month/') + keyOf(per)}`;

  api.unitHtml = () => {
    const b = api.unitDay();
    return wrap(`<div class="ka-h">今日の ${KA.unit}番台（あなたが打った分）</div><div class="ka-dts" style="margin:6px 0 10px">${tile('回転率', rot(b) + (rot(b) === '-' ? '' : '回/1k'))}${tile('総回転', f0(b.spins) + '回転')}${tile('大当たり', `${f0(hitsOf(b))}回（うちCHARGE ${f0(b.charges)}）`)}${tile('今のハマり', f0(G.cur) + '回転')}</div>`);
  };
  const KIND = { rush: 'RUSH', up: 'CHARGE→RUSH', b3000: 'BONUS', charge: 'CHARGE' };
  api.histHtml = () => {
    const H = api.data.hist.slice(0, 100), hm = (t) => { const d = new Date(t + 9 * 3600e3); return `${d.getUTCMonth() + 1}/${d.getUTCDate()} ${d.getUTCHours()}:${pad(d.getUTCMinutes())}`; };
    return `<h3>大当たり履歴（直近100回）</h3>` + (H.length ? `<table class="t"><tr><th>時刻</th><th>台</th><th>回転</th><th>種類</th><th>連</th><th>出玉</th></tr>${H.map(h => `<tr><td>${hm(+h.at || 0)}</td><td>${+h.no || ''}</td><td>${f0(h.spin)}</td><td>${KIND[h.kind] || ''}</td><td>${h.chains ? +h.chains : '-'}</td><td>${f0(h.total)}</td></tr>`).join('')}</table>` : '<p class="dim">まだ大当たりがありません</p>');
  };
  async function loadRank(per, cb) {
    const path = boardOf(per), c = MY.rank[path]; if (c && Date.now() - c.t < 30000) return;
    MY.rank[path] = { t: Date.now(), txt: (c && c.txt) || '' };
    try {
      const r = await fetch(`${FBURL}${path}.json?orderBy=%22profit%22&limitToLast=150`, { cache: 'no-store' }); if (!r.ok) return;
      const raw = await r.json() || {}, ids = Object.keys(raw).filter(i => raw[i] && +raw[i].spins > 0).sort((a, b) => (+raw[b].profit || 0) - (+raw[a].profit || 0)), i = ids.indexOf(KA.player.pid);
      MY.rank[path].txt = ids.length ? (i >= 0 ? `${i + 1}位 / ${ids.length}人` : `圏外 / ${ids.length}人`) : ''; cb();
    } catch (e) {}
  }
  function chartOf(per, b) {
    const g = api.data.graph, L = api.data.life, mi = KA.MACHINES.findIndex(m => m.id === MID);
    if (per === 'd' || per === 'y') { const p = per === 'd' ? (g.day === keyOf('d') ? g.p : []) : (g.day === yest() ? g.p : g.prev && g.prev.day === yest() ? g.prev.p : []); return KA.dayLine(p.map(x => [mi, x[1], x[0]]), LAB[per] + 'の収支推移'); }
    const ks = Object.keys(L.days).sort().filter(k => (per === 'a' || k.slice(0, 6) === keyOf(per)) && (L.days[k].spins || L.days[k].profit));
    let t = per === 'a' ? b.profit - ks.reduce((s, k) => s + L.days[k].profit, 0) : 0;       // 残っている日より前の分を最初に足す
    return KA.cumChart(ks.map(k => ({ k, day: Math.round(L.days[k].profit), cum: Math.round(t += L.days[k].profit) })), LAB[per] + 'の収支推移', 'その日');
  }
  api.mountMy = (root) => {
    KA.injectCSS(); const per = MY.per, b = bucketOf(per), L = api.data.life, rk = (MY.rank[boardOf(per)] || {}).txt;
    const seg = `<div class="ka-pills">${Object.keys(LAB).map(k => `<button data-myper="${k}" class="${k === per ? 'on' : ''}">${LAB[k]}</button>`).join('')}</div>`;
    let h = `<div class="ka-empty">${LAB[per]}の記録はまだありません</div>`;
    if (b && b.spins > 0) {
      const n = hitsOf(b);
      h = `<div class="ka-card"><div class="ka-lbl">${LAB[per]}の収支（等価換算）${rk ? `　順位 <b class="ka-h">${rk}</b>` : ''}</div><div class="ka-big ${cls(b.profit)}">${KA.yen(b.profit)}</div></div>${chartOf(per, b)}
<div class="ka-dts" style="margin-top:6px">${[tile('総回転', f0(b.spins) + '回転'), tile('初当たり', `${f0(n)}回（${n ? '1/' + (b.spins / n).toFixed(0) : '-'}）`), tile('図柄揃い／CHARGE', `${f0(b.hits)}／${f0(b.charges)}`), tile('RUSH', `${f0(b.rushes)}回（${n ? Math.round(b.rushes / n * 100) : 0}%）`),
        tile('総獲得出玉', f0(b.disp) + '発'), tile('最高TOTAL', f0(b.maxTotal) + '発'), tile('平均TOTAL', b.rushes ? f0(b.rushDisp / b.rushes) + '発' : '-'), tile('最大連チャン', b.mc ? b.mc + '連' : '-'), tile('平均連チャン', b.rushes ? ((b.rushHits + b.rushes) / b.rushes).toFixed(1) + '連' : '-'), tile('上乗せ', f0(b.loops) + '回'),
        tile('実測回転率', rot(b)), tile('最大ハマり', f0(b.maxHama) + '回転'), tile('平均ハマり', n ? f0(b.spins / n) + '回転' : '-'), tile('投資', f0(b.invest) + '円')].join('')}</div>`;
    }
    const days = Object.keys(L.days).sort().reverse().filter(k => L.days[k].spins > 0).slice(0, 14);
    h += `<div class="ka-h" style="margin-top:12px">日別の収支（直近14日）</div>` + (days.length ? `<table class="ka-tbl">${days.map(k => { const d = L.days[k]; return `<tr><td>${+k.slice(4, 6)}/${+k.slice(6)}</td><td class="r ka-dim">${f0(d.spins)}回転・RUSH ${d.rushes}</td><td class="r ${cls(d.profit)}">${KA.yen(d.profit)}</td></tr>`; }).join('')}</table>` : '<div class="ka-note">まだ記録がありません</div>');
    root.innerHTML = wrap(seg + h + '<div class="ka-note">収支は等価（1発4円）換算です。テスト中の分は入りません。</div>');
    root.querySelectorAll('[data-myper]').forEach(x => x.onclick = () => { MY.per = x.dataset.myper; api.mountMy(root); });
    loadRank(per, () => { if (root.isConnected && MY.per === per && root.querySelector('[data-myper]')) api.mountMy(root); });
  };
  api.mountRank = (root) => { root.innerHTML = wrap('<div class="gRk"></div>'); KA.renderRanking(root.querySelector('.gRk'), { machine: MID }); };
  api.mountTitles = (root) => {
    const a = api.data.life.all;
    root.innerHTML = `<p class="dim">RUSH 1回のTOTALで決まる称号です。いちばん良かったRUSH：<b class="num" style="color:var(--gold)">${f0(a.maxTotal)}発</b></p><table class="t"><tr><th>称号</th><th>条件</th></tr>${TITLES.map(([n, t]) => { const ok = a.rushes > 0 && a.maxTotal >= n; return `<tr style="${ok ? '' : 'opacity:.5'}"><td><b>${ok ? t : '？？？'}</b></td><td>TOTAL ${f0(n)}発以上${ok ? ' ✔' : ''}</td></tr>`; }).join('')}</table>`;
  };
  return api;
})();
