// =========================================================================
// fx.js（p0.13）: 台が使う絵と、場面の長さの窓口。img/ の静的な WebP を先に読み、読めた物だけを使う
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
  return { ok, img, preload, plate,
    has: (id) => false,                       // 場面に専用の演出があるか。false なら仮の枠を出す
    dur: (id, ms) => ms,                      // 場面の長さ（ミリ秒）
    play() {}                                 // has が true の場面だけで呼ばれる
  };
})();
