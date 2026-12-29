// =========================================================================
// fx.js（p0.10）: 台が使う絵と、場面の長さの窓口。img/ の静的な WebP を先に読み、読めた物だけを使う
//   ・組（art.js の PARTS）の一部でも欠けていれば、その組は使わず今までの表示にする
//   ・ブラウザの中には何も保存しない。抽選には関わらない
// =========================================================================
'use strict';
const FX = (() => {
  const pics = {}, path = (n) => `img/${n}.webp`;
  const load = (n) => new Promise(res => { const i = new Image(); i.onload = () => res([n, i]); i.onerror = () => res(null); i.src = path(n); });
  const ok = (n) => !!pics[n];
  const img = (n, def) => ok(n) ? path(n) : def;              // 図柄・数字・PUSH・保留の絵。無ければ def
  // 1組読めるたびに onReady を呼ぶ（game.js が画面を描き直す）
  const preload = (onReady) => Promise.all(PARTS.map(async g => { const r = await Promise.all(g.map(load)); if (r.some(x => !x)) return; r.forEach(([n, i]) => { pics[n] = i; }); onReady(); }));
  // 数字なしの台＋数字
  const plate = (n, digits) => { const p = PLATE[n]; return `<span class="plate"><img src="${path(n)}" alt=""><span style="left:${p.x}%;top:${p.y}%;height:${p.h}%">${digits}</span></span>`; };
  // おみくじメーター用のゲージ（今は未使用。使う時は art.js の PARTS に3枚を足す）。空・満タンの絵が台と同じ縦横比なら台に重ね、違えばゲージ領域にはめる
  function meter(box) {
    const r = (n) => pics[n].naturalWidth / pics[n].naturalHeight, b = r('ui_meter_base'), whole = Math.abs(r('ui_meter_full') / b - 1) < .05, m = METER;
    const area = whole ? 'left:0;top:0;width:100%;height:100%' : `left:${m.x}%;top:${m.y}%;width:${m.w}%;height:${m.h}%`;
    box.insertAdjacentHTML('beforeend', `<div class="meter"><img src="${path('ui_meter_base')}" alt=""><img class="g" style="${area}" src="${path('ui_meter_empty')}" alt=""><img class="g" style="${area}" src="${path('ui_meter_full')}" alt=""></div>`);
    const full = box.querySelector('.meter').lastChild;
    const set = (v) => { full.style.clipPath = `inset(0 ${whole ? 100 - m.x - m.w * v : 100 - 100 * v}% 0 0)`; };
    set(0); return { fill(ms) { void full.offsetWidth; full.style.transition = `clip-path ${ms}ms linear`; set(1); } };
  }
  return { ok, img, preload, plate, meter,
    has: (id) => false,                       // 場面に専用の演出があるか。false なら仮の枠を出す
    dur: (id, ms) => ms,                      // 場面の長さ（ミリ秒）
    play() {}                                 // has が true の場面だけで呼ばれる
  };
})();
