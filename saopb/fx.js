// =========================================================================
// fx.js（p0.37）: 台が使う絵と、場面の長さの窓口。img/ の静的な WebP を先に読み、読めた物だけを使う
//   ・組（art.js の PARTS）の一部でも欠けていれば、その組は使わず今までの表示にする
//   ・演出の絵（fx_*）は burst で動かす。動かすのは transform・opacity・filter だけで、形は描かない。絵が無ければ何もしない
//   ・ブラウザの中には何も保存しない。抽選には関わらない
// =========================================================================
'use strict';
const FX = (() => {
  const pics = {}, path = (n) => `img/${n}.webp`;
  // 読んで、描ける形にほどく所（decode）まで済ませる。初めて出す時に白く抜けないように
  const load = (n) => new Promise(res => { const i = new Image(); i.onload = () => Promise.resolve(i.decode && i.decode()).catch(() => {}).then(() => res([n, i])); i.onerror = () => res(null); i.src = path(n); });
  const ok = (n) => !!pics[n];
  const img = (n, def) => ok(n) ? path(n) : def;              // 図柄・数字・PUSH・保留の絵。無ければ def
  // 段階ロード（組と段は art.js の PARTS）。1組読めるたびに onReady を呼ぶ（game.js が画面を描き直す）
  const got = new Map(), queue = []; let lanes = 0, maxLanes = 3, onReady = () => {};
  const loadG = (g) => { if (!got.has(g)) got.set(g, Promise.all(g.map(load)).then(r => { if (r.some(x => !x)) return; r.forEach(([n, i]) => { pics[n] = i; }); onReady(g); })); return got.get(g); };
  function pump() { while (lanes < maxLanes && queue.length) { const g = queue.shift(); if (got.has(g)) continue; lanes++; loadG(g).then(() => { lanes--; pump(); }); } }
  function preload(cb) { onReady = cb; Promise.all(PARTS[0].map(loadG)).then(() => { queue.push(...PARTS.slice(1).flat()); pump(); }); }
  function boost() { maxLanes = 6; queue.unshift(...PARTS[2], ...PARTS[3]); pump(); }                    // 当たった：当たりと LT の絵を先に
  // これから使う絵（段の番号か、絵の名前）がそろうまで待つ。読み終わっていれば待たない。遅い回線でも ms で打ち切る
  const need = (what, ms = 1200) => { const gs = Array.isArray(what) ? PARTS.flat().filter(g => g.some(n => what.includes(n))) : PARTS[what]; return Promise.race([Promise.all(gs.map(loadG)), new Promise(r => setTimeout(r, ms))]); };
  // 数字なしの台＋数字
  const plate = (n, digits) => { const p = PLATE[n]; return `<span class="plate"><img src="${path(n)}" alt=""><span style="left:${p.x}%;top:${p.y}%;height:${p.h}%">${digits}</span></span>`; };
  // 演出の絵の動かし方。[長さ, コマ]。液晶に screen で重ね、終わったら消す
  const still = matchMedia('(prefers-reduced-motion:reduce)');
  const MOVE = {
    lines: [800, [{ opacity: 0, transform: 'scale(1)' }, { opacity: 1, transform: 'scale(1.08)', offset: .15 }, { opacity: .7, transform: 'scale(1.2)', offset: .6 }, { opacity: 0, transform: 'scale(1.4)' }]],
    band: [600, [{ opacity: 0, transform: 'scaleX(1.6)' }, { opacity: 1, transform: 'scaleX(1)', offset: .2 }, { opacity: .8, offset: .7 }, { opacity: 0 }]],
    boom: [700, [{ opacity: 1, transform: 'scale(.4)', filter: 'brightness(1.8)' }, { opacity: 1, transform: 'scale(1.2)', filter: 'brightness(1.2)', offset: .35 }, { opacity: 0, transform: 'scale(1.6)', filter: 'brightness(1)' }]],
    shards: [1000, [{ opacity: 1, transform: 'scale(.5) rotate(0deg)' }, { opacity: 1, transform: 'scale(1.3) rotate(12deg)', offset: .45 }, { opacity: 0, transform: 'scale(2) rotate(26deg)' }]],
    beam: [520, [{ transform: 'translate(-110%,30%)' }, { transform: 'translate(110%,-30%)' }]],
    pfla: [1100, [{ opacity: 0, transform: 'scale(1.3)' }, { opacity: 1, transform: 'scale(1)', offset: .12 }, { opacity: .5, offset: .35 }, { opacity: 1, offset: .5 }, { opacity: 0, transform: 'scale(1.1)' }]],
    go: [520, [{ opacity: 1, transform: 'scale(.7)' }, { opacity: 1, transform: 'scale(1.05)', offset: .3 }, { opacity: 0, transform: 'scale(2.4)' }]],
    slash: [600, [{ opacity: 1, transform: 'scaleX(.05) scaleY(1.6)', filter: 'brightness(1.6)' }, { opacity: 1, transform: 'scaleX(1.5) scaleY(1)', offset: .3 }, { opacity: 0, transform: 'scaleX(1.7) scaleY(.05)' }]],
    ring: [620, [{ opacity: 1, transform: 'scale(.15)', filter: 'brightness(1.8)' }, { opacity: 1, offset: .5 }, { opacity: 0, transform: 'scale(2.3)', filter: 'brightness(1)' }]],
    flare: [450, [{ opacity: 0, transform: 'scale(.3)', filter: 'brightness(2)' }, { opacity: 1, transform: 'scale(1.25)', filter: 'brightness(1.5)', offset: .3 }, { opacity: 0, transform: 'scale(1)', filter: 'brightness(1)' }]]
  };
  function burst(name, rate = 1) {
    if (!ok(name) || still.matches) return; const kind = name.split('_')[1], [ms, kf] = MOVE[kind], e = document.createElement('img');
    e.className = 'ov ' + kind; e.src = path(name); e.alt = ''; document.getElementById('ovl').appendChild(e);
    const a = e.animate(kf, { duration: ms / rate, easing: 'ease-out', fill: 'both' }); a.onfinish = a.oncancel = () => e.remove();
  }
  // だんだん収まる揺れ
  function shake(el, px = 8, ms = 380) { if (still.matches) return; el.animate([0, 1, -.8, .6, -.4, .2, 0].map((k, i) => ({ transform: `translate(${k * px}px,${(i % 2 ? -.6 : .5) * k * px}px)` })), { duration: ms, easing: 'linear' }); }
  return { ok, img, preload, boost, need, plate, burst, shake,
    has: (id) => false,                       // 場面に専用の演出があるか。false なら仮の枠を出す
    dur: (id, ms) => ms,                      // 場面の長さ（ミリ秒）
    play() {}                                 // has が true の場面だけで呼ばれる
  };
})();
