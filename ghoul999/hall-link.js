'use strict';
// =========================================================================
// hall-link.js（グール999）：KingAndoサウザンド（ホール）とのつなぎ。共通部品 /common/kingando.js（ka2.2）
//   ★ホールのチャットが直すファイル（約束ごと v5）。game.js のあとに読む
//   ・game.js の G・R・phase・spinning・resultClose・testMode・$・toast・drawAll・stopAuto・lcdStatus・newDayRate・HIST・drawHist・renderTab・APP_VERSION・CHANGELOG を使う
//   ・持ち玉はホール共通の財布。収支・差玉グラフは今日の合計で出す（座った時点までの分は game.js の loadDay）
//   ・準備中（kingando.js の soon: true）の間は KA.unit が無い。画面だけ開店後と同じにして（preview）、財布・記録・ランキングには一切つながない
//   ・ランキング：/ghoul999/rush・/ghoul999/bal（リコリコと同じ形。n6000＝喰MAXループの上乗せ回数）
// =========================================================================
const Hall = (() => {
  const on = !SOLO, MID = 'ghoul999', ALL_MIN = 10000;
  const FB = 'https://dayan66-default-rtdb.asia-southeast1.firebasedatabase.app';
  let ready = false, hold = false, lastSp = 0, sumAt = 0, balAt = 0, balSig = '', flushing = false, asked = false;
  const isIdle = () => (phase === 'NORMAL' || phase === 'END') && !spinning && !resultClose;
  const onlineOn = () => on && R.data.set.online !== false;
  const nameOf = () => (KA.player && KA.player.name) || '';
  const n0 = (v) => (Number.isFinite(+v) ? Math.round(+v) : 0);
  const hitsOf = (b) => (b.hits || 0) + (b.charges || 0);
  function net(path, opt) { const ac = new AbortController(), tm = setTimeout(() => ac.abort(), 9000); return fetch(FB + path, Object.assign({ signal: ac.signal, cache: 'no-store' }, opt)).finally(() => clearTimeout(tm)); }
  const patch = (body, keep) => net('/.json', { method: 'PATCH', keepalive: !!keep, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

  // ---- まとめ（生涯収支のもと）・財布・みんなのデータ ----
  function summary() {
    if (!on || testMode) return;
    try { const L = R.data.life, c = (b) => Object.assign({}, b, { hits: hitsOf(b) }), m = (o) => { const r = {}; Object.keys(o).forEach(k => r[k] = c(o[k])); return r; }; KA.summary({ ver: APP_VERSION, all: c(L.all), days: m(L.days), months: m(L.months) }); } catch (e) {}
  }
  function sync() {
    if (!on || !ready || hold || R.dead()) return;
    if (!testMode) {
      if (G.sday !== R.dayOf() && isIdle()) sessionDay();
      KA.wallet.sync(G.balls, G.invest);
      const sp = R.data.life.all.spins; if (sp > lastSp) KA.track('spin', sp - lastSp); lastSp = sp;
      if (Date.now() - sumAt > 10000) { sumAt = Date.now(); summary(); }
      if (Date.now() - balAt > 45000) pushBal(false);
    }
    KA.busy(!testMode && !resultClose && (phase === 'BONUS' || phase === 'RUSH'));
  }
  function attach() { G.balls = KA.wallet.balls; G.sit = G.balls; G.invest = 0; KA.wallet.resetRef(0); lastSp = R.data.life.all.spins; loadDay(); }
  function reattach() { if (!on || !ready || testMode) return; if (R.data.G) Object.assign(G, R.data.G); attach(); loadHist(); drawAll(); }
  const ZERO = () => ({ spins: 0, cur: 0, hits: 0, zh: 0, rushes: 0, maxOne: 0, maxChain: 0, used: 0, sb: 0, sbw: 0, sday: R.dayOf() });
  function sessionDay() { if (testMode || G.sday === R.dayOf()) return; Object.assign(G, ZERO()); newDayRate(); R.flush(); try { drawAll(); } catch (e) {} }
  function onDayEnd() {                       // 日付が変わった：財布は共通部品が精算済み
    hold = true;
    try { stopAuto(); Object.assign(G, ZERO(), { balls: 0, invest: 0, sit: 0, dayOut: 0, outDay: R.dayOf() }); if (phase === 'END') phase = 'NORMAL'; clearDay(); R.flush(); } catch (e) {} finally { hold = false; }
    KA.wallet.resetRef(0);
    try { newDayRate(); drawAll(); toast('日付が変わったので精算しました'); } catch (e) {}
    sync();
  }
  function hit() { if (on && ready && !testMode) KA.track('hit', 1, { feed: false }); }      // みんなの履歴には、CHARGE は送らない（RUSH昇格は rushDone から）
  function single() { if (on && ready && !testMode && KA.feedSingle) KA.feedSingle(); }      // 図柄揃いで RUSH に入らなかった時（3000）

  // ---- ランキング ----
  function rushDone(total, chains, loops, best) {
    if (!on || !ready || testMode) return;
    R.max('mc', n0(chains)); R.add('rushDisp', n0(total)); R.add('loops', n0(loops));
    KA.track('rush', total, { chains: n0(chains), ud: n0(loops), d: [n0(loops), n0(best)] });      // d：一撃王の内訳（kingando.js の rushDet と順番をそろえる）
    if (!onlineOn() || !(total > 0)) return;
    queueRush(total, chains, loops, Date.now(), KA.unit);
    setTimeout(() => { flush(); pushBal(true); }, 1500);
  }
  function queueRush(total, chains, loops, ts, no) {
    R.data.outbox.push({ id: 'g' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), p: { disp: n0(total), chains: Math.max(1, n0(chains)), n6000: n0(loops), ts, no } });
    R.data.outbox = R.data.outbox.slice(-60); R.flush();
  }
  // RUSH の途中で閉じた分（game.js の commitOpenRush から）。日をまたいだ時は、その日の記録に入れる
  function rushLate(o) {
    if (!on || !ready || testMode) return;
    const k = KA.jst(o.at), L = R.data.life, same = k.d === R.dayOf();
    if (same) { R.max('maxTotal', n0(o.total)); rushDone(o.total, o.chains, o.loops); G.maxChain = Math.max(G.maxChain || 0, o.chains); G.maxOne = Math.max(G.maxOne || 0, o.total); }
    else {
      [L.all, L.months[k.m], L.days[k.d]].forEach(b => { if (!b) return; b.maxTotal = Math.max(b.maxTotal || 0, n0(o.total)); b.mc = Math.max(b.mc || 0, n0(o.chains)); b.rushDisp = (b.rushDisp || 0) + n0(o.total); b.loops = (b.loops || 0) + n0(o.loops); });
      if (onlineOn()) queueRush(o.total, o.chains, o.loops, o.at, o.no);
    }
  }
  async function flush() {
    if (flushing || !onlineOn() || testMode || !R.data.outbox.length) return;
    if (!nameOf()) { askName(); return; }     // 名前が決まるまで送信待ちに残す
    flushing = true;
    try {
      for (const it of R.data.outbox.slice()) {
        const p = it.p, k = KA.jst(p.ts), v = { name: nameOf(), disp: p.disp, chains: p.chains, n6000: p.n6000, wed: 0, ts: p.ts, no: p.no }, b = {};
        b[`${MID}/rush/day/${k.d}/${it.id}`] = v; b[`${MID}/rush/month/${k.m}/${it.id}`] = v; if (p.disp >= ALL_MIN) b[`${MID}/rush/all/${it.id}`] = v;
        let r; try { r = await patch(b); } catch (e) { break; }
        // 401・403：Firebaseのルールがまだ／送信済みのどちらか。3回までは送信待ちに残して、あとで送り直す
        if (r.ok || (r.status >= 400 && r.status < 500 && (it.n = (it.n || 0) + 1) >= 3)) { R.data.outbox = R.data.outbox.filter(x => x.id !== it.id); R.flush(); } else break;
      }
    } finally { flushing = false; }
  }
  function trendOf(kind) {
    const L = R.data.life, g = R.data.graph; let a = [];
    if (kind === 'day') a = g.day === R.dayOf() ? g.p.map(x => x[1]) : [];
    else { let t = 0; a = Object.keys(L.days).sort().filter(k => kind !== 'month' || k.slice(0, 6) === R.dayOf().slice(0, 6)).slice(-60).map(k => (t += L.days[k].profit)); }
    if (a.length > 48) { const o = []; for (let i = 0; i < 48; i++) o.push(a[Math.round(i * (a.length - 1) / 47)]); a = o; }
    const s = a.map(n0).join(','); return s.length <= 600 ? s : '';
  }
  // hits は図柄揃い＋CHARGE の合計。内訳は、この台で使っていない wedv に「図柄揃い,CHARGE,0,0」で入れる（Firebase のルールはそのまま）
  function entryOf(b, kind) {
    const spins = n0(b.spins), o = { name: nameOf(), profit: n0(b.profit), spins, hits: Math.min(hitsOf(b), spins), rushes: n0(b.rushes), disp: n0(b.disp), maxDisp: n0(b.maxTotal), n6000: n0(b.loops), wed: 0, wedv: `${n0(b.hits)},${n0(b.charges)},0,0`, maxHama: n0(b.maxHama), ts: Date.now() };
    if (b.used >= 500 && spins >= 30) o.rot = Math.min(100, Math.round(spins / (b.used / 250) * 100) / 100);
    if (b.pk > 0) o.pk = n0(b.pk); if (b.tr < 0) o.tr = n0(b.tr);
    if (b.mc > 0) o.mc = Math.min(n0(b.mc), 3000);
    const t = trendOf(kind); if (t) o.trend = t;
    return o;
  }
  async function pushBal(force) {
    if (!onlineOn() || testMode || R.dead() || !nameOf()) return;
    const pid = KA.player.pid, L = R.data.life; if (!/^[A-Za-z0-9]{8,24}$/.test(pid || '') || !(L.all.spins >= 1)) return;
    const sig = `${L.all.spins}:${Math.round(L.all.profit)}:${L.all.rushes}:${nameOf()}`; balAt = Date.now(); if (!force && sig === balSig) return;
    const k = KA.jst(), body = {}; body[`${MID}/bal/all/${pid}`] = entryOf(L.all, 'all');
    if (L.months[k.m] && L.months[k.m].spins >= 1) body[`${MID}/bal/month/${k.m}/${pid}`] = entryOf(L.months[k.m], 'month');
    if (L.days[k.d] && L.days[k.d].spins >= 1) body[`${MID}/bal/day/${k.d}/${pid}`] = entryOf(L.days[k.d], 'day');
    try { const r = await patch(body, true); if (r.ok) balSig = sig; } catch (e) {}
  }

  // ---- 名前（ホールと全部の台で共通） ----
  function setName(n) { n = Array.from(String(n || '').trim()).slice(0, 10).join(''); if (!n) return false; KA.setName(n); paint(); flush(); pushBal(true); return true; }
  function askName() {
    if (asked || !isIdle()) return; asked = true;
    KA.overlay(`<h3>名前を決めてください</h3><div style="font-size:13px;line-height:1.7">ランキングにのせる名前です（10文字まで）。ホールと全部の台で同じ名前になります。</div><input class="ka-name" maxlength="10" placeholder="名前" style="width:100%;box-sizing:border-box;margin:10px 0;padding:10px;border-radius:10px;border:1px solid #ccc;font-size:16px;color:#222;background:#fff"><button class="ka-btn" data-a="ok">決定</button><button class="ka-btn ka-alt" data-a="later">あとで（送らずに待つ）</button>`, (ov, close) => {
      const i = ov.querySelector('.ka-name');
      ov.querySelector('[data-a=ok]').onclick = () => { if (setName(i.value)) { close(); toast('名前を決めました'); } else i.focus(); };
      ov.querySelector('[data-a=later]').onclick = () => close();
    });
  }

  // ---- 開店している時だけ出す画面（設定・データのタブ） ----
  function paint() { $('hName').value = nameOf(); $('hOnline').checked = R.data.set.online !== false; }
  function showUpdate() {
    KA.overlay(`<h3>更新情報</h3><div style="max-height:55vh;overflow:auto;font-size:13px;line-height:1.7">${CHANGELOG.map(c => `<b>${KA.esc(c.v)}（${KA.esc(c.d)}）</b><br>${c.items.map(x => '・' + KA.esc(x)).join('<br>')}`).join('<br><br>')}</div><button class="ka-btn">閉じる</button>`, (ov, close) => ov.querySelector('button').onclick = close);
  }
  function loadHist() { HIST.length = 0; R.data.hist.slice(0, 30).forEach(h => HIST.push(h)); drawHist(); }
  // 準備中は、本物のデータに触るボタンを押せなくする（名前・ランキング参加・書き出し・読み込み・消去）
  const live = (fn) => on ? fn : () => { paint(); toast('開店したら使えます'); };
  function mountUI() {
    const st = document.createElement('style');
    st.textContent = 'body.hall:not(.tunlock):not(.testing) #testSet{display:none} body.tunlock #hTestGate,body.testing #hTestGate{display:none} .hBtns{display:flex;flex-wrap:wrap;gap:6px} .hBtns button{padding:8px 10px;border-radius:9px;border:1px solid var(--line2);background:#1d0f2c;font-size:12px} .hIn{flex:1;min-width:0;padding:8px 10px;border-radius:9px;border:1px solid var(--line2);background:#0b0610;color:var(--ink);font-size:16px} #hNew{position:fixed;left:50%;top:calc(52px + env(safe-area-inset-top));transform:translateX(-50%);z-index:90;display:none;padding:9px 16px;border-radius:99px;border:1px solid #fff;background:#e11d48;font-size:13px;font-weight:900;white-space:nowrap}';
    document.head.appendChild(st); document.body.classList.add('hall');
    $('tabHall').insertAdjacentHTML('beforebegin', '<button data-t="my" data-g="my">💰 マイデータ</button><button data-t="rank" data-g="my">🏆 ランキング</button><button data-t="titles" data-g="my">🎖 称号</button>');
    $('tabHall').style.display = '';
    const test = $('testSet').closest('.set');
    // 効果音の試し聞きは、開店したらテストメニューの中の「音」にしまう（準備中は設定の音の欄に出しておく）
    const snd = document.createElement('details'), sr = $('gsRow'), sh = sr.previousElementSibling;
    snd.className = 'dlog'; snd.id = 'sndTest'; snd.innerHTML = '<summary>🔊 音（効果音を聞く）</summary><div class="dlogB"></div>'; sh.remove(); snd.lastChild.appendChild(sr); $('testSet').appendChild(snd);
    test.insertAdjacentHTML('beforebegin', `<div class="set"><h4>👤 名前・ランキング</h4><div class="hBtns"><input id="hName" class="hIn" maxlength="10" placeholder="名前（10文字まで）"><button id="hNameOk">決定</button></div><label style="display:block;margin-top:8px;font-size:12px"><input type="checkbox" id="hOnline"> ランキングに参加する</label></div>
<div class="set"><h4>💾 データ</h4><div class="hBtns"><button id="hExp">書き出し（ファイル保存）</button><button id="hImp">読み込み</button><button id="hDel">データを消す</button></div><input type="file" id="hFile" accept=".json,application/json" style="display:none"><p class="dim">この台の記録だけです。機種変更の前に書き出しておくと、新しい端末で読み込めます。</p></div>
<div class="set"><h4>📢 お知らせ</h4><div class="hBtns"><button id="hUpd">更新情報を見る</button></div></div>`);
    $('testSet').insertAdjacentHTML('beforebegin', '<div id="hTestGate" class="hBtns"><input id="hPw" class="hIn" type="password" inputmode="numeric" autocomplete="off" maxlength="8" placeholder="パスワード"><button id="hPwOk">開く</button></div>');
    document.body.insertAdjacentHTML('beforeend', '<button id="hNew">新しい版があります（タップで更新）</button>');
    $('hNameOk').onclick = live(() => toast(setName($('hName').value) ? '名前を決めました' : '名前を入れてください'));
    $('hOnline').onchange = live(() => { R.data.set.online = $('hOnline').checked; R.flush(); if (onlineOn()) { flush(); pushBal(true); } });
    $('hUpd').onclick = showUpdate;
    $('hPwOk').onclick = () => { const ok = $('hPw').value === '0218'; $('hPw').value = ''; if (ok) document.body.classList.add('tunlock'); else toast('パスワードが違います'); };
    const idle = () => { if (isIdle() && !autoMode && !testMode) return true; toast('通常時の待機中（テスト以外）にできます'); return false; };
    $('hExp').onclick = live(() => { if (testMode) return void idle(); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([R.exportText()], { type: 'application/json' })); a.download = `ghoul999-records-${R.dayOf()}.json`; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); toast('記録ファイルを書き出しました'); });
    $('hImp').onclick = live(() => { if (idle()) { $('hFile').value = ''; $('hFile').click(); } });
    $('hFile').onchange = async () => {
      const f = $('hFile').files[0]; if (!f) return; const t = await f.text();
      KA.overlay('<h3>記録を読み込みます</h3><div style="font-size:13px;line-height:1.7">今のグール999の記録を、このファイルの中身に置き換えます。</div><button class="ka-btn" data-a="ok">置き換える</button><button class="ka-btn ka-alt" data-a="no">やめる</button>', (ov, close) => {
        ov.querySelector('[data-a=no]').onclick = close;
        ov.querySelector('[data-a=ok]').onclick = () => { close(); if (!idle()) return; const r = R.importText(t); toast(r.msg); if (r.ok) { reattach(); R.flush(true); summary(); pushBal(true); paint(); } };
      });
    };
    $('hDel').onclick = live(() => { if (!idle()) return; const b = $('hDel'); if (b.dataset.arm) { R.resetAll().then(() => location.reload()); return; } b.dataset.arm = 1; b.textContent = 'もう一度押すと全部消えます'; setTimeout(() => { delete b.dataset.arm; b.textContent = 'データを消す'; }, 3000); });
    $('hNew').onclick = () => { if (!isIdle()) return toast('当たりが終わってから更新してください'); R.flush(true); location.reload(); };
    const check = async () => { try { const r = await fetch('index.html?_=' + Date.now(), { cache: 'no-store' }); if (!r.ok) return; const m = /<meta name="app-version" content="([^"]+)"/.exec(await r.text()); if (m && m[1] !== APP_VERSION) $('hNew').style.display = 'block'; } catch (e) {} };
    setTimeout(check, 20000); setInterval(check, 300000); document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
    // 更新情報を自動で出すのは、大きな更新の時だけ（その行に big: 1 を付ける）。小さい直しは書かなくてよい
    try { const k = MID + ':seenVer'; const v = CHANGELOG[0].v; if (CHANGELOG[0].big && localStorage.getItem(k) !== v) { localStorage.setItem(k, v); setTimeout(showUpdate, 900); } } catch (e) {}
    const foot = $('slumpBox').parentNode.querySelector('.cardFoot span'); if (foot) foot.textContent = '今日の喰種（日付が変わると0から）';
    paint();
  }
  // データのタブ。描いたら true
  function pane(tab, el) {
    if (!on && (tab === 'rank' || tab === 'hall')) { el.innerHTML = `<p class="dim" style="padding:36px 12px;text-align:center">${tab === 'rank' ? 'ランキング' : 'ホールのデータ'}は、開店すると出ます。<br>今は準備中なので、記録は残りません。</p>`; return true; }
    const f = { my: R.mountMy, rank: R.mountRank, titles: R.mountTitles }[tab]; if (!f) return false;
    el.innerHTML = '<div></div>'; f(el.firstChild); return true;
  }
  // 準備中：開店後と同じ画面だけ出す（持ち玉はこの台だけのもの。閉じると消える）
  function preview() {
    if (!window.KA) return;
    KA.injectCSS();
    $('unitLbl').textContent = '準備中（記録は残りません）　KingAndoサウザンド';
    const hb = $('bHome'); hb.style.display = ''; hb.onclick = () => { if (!isIdle()) return toast('当たりが終わってから戻れます'); stopAuto(); location.href = '/'; };
    mountUI(); drawAll();
  }
  function init() {
    if (!on) return preview();
    KA.init({ machine: MID, isTest: () => testMode, isIdle, onDayEnd, onCap: () => stopAuto(),
      onSave: () => { if (testMode || R.dead()) return; KA.wallet.sync(G.balls, G.invest); R.flush(true); summary(); pushBal(true); },
      onLost: () => { hold = true; try { stopAuto(); } catch (e) {} } });
    attach(); ready = true;
    $('unitLbl').textContent = `${KA.unit}番台　KingAndoサウザンド`;
    const hb = $('bHome'); hb.style.display = ''; KA.mountHome(hb);
    mountUI(); commitOpenRush(); loadHist(); newDayRate(); drawAll(); summary();
    setTimeout(() => { flush(); pushBal(false); }, 3000);
    document.addEventListener('visibilitychange', () => { if (document.hidden && !testMode && !R.dead()) { KA.wallet.sync(G.balls, G.invest); summary(); pushBal(true); } });
  }
  return { init, sync, hit, single, rushDone, rushLate, summary, reattach, pane, get on() { return on; } };
})();
document.addEventListener('DOMContentLoaded', () => setTimeout(() => Hall.init(), 0));
