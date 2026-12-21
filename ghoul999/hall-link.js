'use strict';
// =========================================================================
// hall-link.js（g0.1）：KingAndoサウザンド（ホール）とのつなぎ。共通部品 /common/kingando.js
//   ・game.js のあとに読む。game.js の G・R・phase・resultClose・testMode などをそのまま使う
//   ・持ち玉はホール共通の財布。収支・差玉は「座ってから」の増減で出す
//   ・kingando.js が読めなかったとき（window.KA が無い）は、単体で動く
//   ・グールの台ごとのランキング（/ghoul/rush など）は、まだ作っていない（Firebaseのルールが要る）
// =========================================================================
const Hall = (() => {
  const on = !!(window.KA && KA.unit);
  let ready = false, hold = false, lastSp = 0, lastHits = 0, sumAt = 0;
  const isIdle = () => phase === 'NORMAL' || phase === 'END';
  const allB = () => R.data.life.all;
  function summary() {
    if (!on || testMode) return;
    try {
      const L = R.data.life, pick = (b) => ({ spins: b.spins, hits: (b.hits || 0) + (b.charges || 0), rushes: b.rushes, invest: b.invest, profit: b.profit, maxTotal: b.maxTotal, maxHama: b.maxHama });
      const m = (o) => { const r = {}; Object.keys(o).forEach(k => r[k] = pick(Object.assign(blank(), o[k]))); return r; };
      KA.summary({ ver: APP_VERSION, all: pick(L.all), days: m(L.days), months: m(L.months) });
    } catch (e) {}
  }
  function sync() {
    if (!on || !ready || hold) return;
    if (!testMode) {
      if (G.sday !== R.dayOf() && isIdle()) sessionDay();
      KA.wallet.sync(G.balls, G.invest);
      const a = allB(), hits = (a.hits || 0) + (a.charges || 0), ds = a.spins - lastSp;
      if (ds > 0) KA.track('spin', ds);
      lastSp = a.spins; lastHits = hits;
      if (Date.now() - sumAt > 10000) { sumAt = Date.now(); summary(); }
    }
    KA.busy(!testMode && (phase === 'BONUS' || phase === 'RUSH' || phase === 'RESULT'));
  }
  function hit() { if (on && ready && !testMode) KA.track('hit', 1); }
  function rushDone(total, chains, loops) { if (on && ready && !testMode) KA.track('rush', total, { chains, ud: loops }); }
  function attach() {
    G.balls = KA.wallet.balls; G.sit = G.balls; G.invest = 0;
    KA.wallet.resetRef(0);
    const a = allB(); lastSp = a.spins; lastHits = (a.hits || 0) + (a.charges || 0);
  }
  function sessionDay() {
    const d = R.dayOf(); if (G.sday === d) return;
    Object.assign(G, { spins: 0, hits: 0, rushes: 0, maxOne: 0, sday: d });
    R.flush();
  }
  function onDayEnd() {
    hold = true;
    try { stopAuto(); Object.assign(G, { balls: 0, invest: 0, sit: 0, spins: 0, cur: 0, hits: 0, rushes: 0, maxOne: 0, sday: R.dayOf(), dayOut: 0, outDay: R.dayOf() }); if (phase === 'END') phase = 'NORMAL'; R.flush(); } catch (e) {} finally { hold = false; }
    KA.wallet.resetRef(0);
    try { newDayRate(); lcdStatus('STANDBY', '日付が変わったので精算しました'); drawAll(); } catch (e) {}
    sync();
  }
  function init() {
    if (!on) return;
    KA.init({
      machine: 'ghoul',
      isTest: () => testMode,
      isIdle: () => isIdle() && !spinning && !resultClose,
      onDayEnd,
      onSave: () => { R.flush(); if (!testMode) KA.wallet.sync(G.balls, G.invest); summary(); },
      onLost: () => stopAuto()
    });
    attach(); ready = true;
    $('unitLbl').textContent = `${KA.unit}番台　KingAndoサウザンド`;
    const hb = $('bHome'); hb.style.display = ''; KA.mountHome(hb);
    $('tabHall').style.display = '';
    newDayRate(); drawAll(); summary();
  }
  return { init, sync, hit, rushDone, summary };
})();
document.addEventListener('DOMContentLoaded', () => setTimeout(() => Hall.init(), 0));
