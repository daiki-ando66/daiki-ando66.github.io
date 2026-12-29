// 示唆の割合だけを見る: node tools/抽選を確かめる.js 示唆
// 画面なしで spec.js を回し、解析の値・計算上の値と比べる。使い方: node tools/抽選を確かめる.js [回転数]
'use strict';
const X = require('../spec.js'), N = +process.argv[2] || 2e7, rnd = Math.random;
if (process.argv[2] === '示唆') {
  for (const k in X.HINT) for (const c of k === 'result' ? [{ mode: 'YOSEN' }, { mode: 'FINALS' }] : k === 'six33' ? [{ changed: false }, { changed: true }] : k === 'omi' || k === 'win' ? [{ phantom: false }, { phantom: true }] : [{}]) {
    console.log(X.HINT[k].name, X.HINT[k].src, JSON.stringify(c));
    for (const s of Object.keys(X.SETTINGS)) { const M = X.make(s), n = X.HINT[k].list.map(() => 0); for (let i = 0; i < 2e5; i++) n[M.hint(k, rnd, c)]++; console.log('  設定' + s, X.HINT[k].list.map((h, i) => `${h[0]} ${(n[i] / 2e3).toFixed(1)}`).join('、')); }
  }
  process.exit();
}
for (const set of Object.keys(X.SETTINGS)) {
  const M = X.make(set), T = M.THEORY, c = { hit: 0, lt: 0, mid: 0, out: 0, ph: 0 }, seen = {}, tot = [];
  const tries = { YOSEN: [0, 0], FINALS: [0, 0] }; let phantom = false;
  for (let i = 0; i < N; i++) {
    const s = M.drawNormal(rnd, phantom);
    for (const id of [s.hold, s.lamp, s.reach, ...s.yokoku]) if (id) { const e = seen[id] || (seen[id] = [0, 0]); e[0]++; if (s.hit) e[1]++; }
    if (!s.hit) continue;
    c.hit++; if (phantom) c.ph++; if (s.pay === 450) c.mid++;
    let sum = s.pay, mode = s.next;
    if (mode) c.lt++;
    while (mode) {
      const n = X.SPEC.MODES[mode].hit ? 3 : 1; let b = null;
      for (let k = 0; k < n && !(b && b.hit); k++) b = M.drawBullet(rnd, mode, k);
      if (tries[mode]) { tries[mode][0]++; if (b.hit) tries[mode][1]++; }
      if (!b.hit) break; sum += b.pay; mode = b.next;
    }
    c.out += sum; if (s.next) tot.push(sum);
    phantom = M.drawPhantom(rnd, !!s.next);
  }
  tot.sort((a, b) => a - b); const at = (q) => tot[Math.floor(tot.length * q)];
  console.log(`設定${set}  当たり 1/${(N / c.hit).toFixed(1)}（${(1 / T.P).toFixed(1)}）  LT ${(c.lt / c.hit * 100).toFixed(1)}%（${(T.LT * 100).toFixed(1)}）  450個 1/${(N / c.mid).toFixed(0)}  予選 ${(tries.YOSEN[1] / tries.YOSEN[0] * 100).toFixed(1)}%  FINALS ${(tries.FINALS[1] / tries.FINALS[0] * 100).toFixed(1)}%  PHANTOM ${(c.ph / c.hit * 100).toFixed(1)}%（${(T.PHANTOM * 100).toFixed(1)}）  当たり1回の平均 ${(c.out / c.hit).toFixed(0)}（${T.PER_HIT.toFixed(0)}）  ボーダー ${(250 / (c.out / N * X.SPEC.NET)).toFixed(2)}（計算 ${T.BORDER.toFixed(2)}、解析 ${X.SETTINGS[set].border}）  LT1回：平均 ${(tot.reduce((a, b) => a + b, 0) / tot.length).toFixed(0)} 中央 ${at(.5)} 上位10% ${at(.9)}`);
  if (set === '1') { const bad = Object.keys(seen).map(id => [X.ALL[id].name, (seen[id][1] / seen[id][0] * 100).toFixed(1), (X.ALL[id].r * 100).toFixed(1), Math.round(N / seen[id][0])]); console.log('  信頼度（実測／解析・何回転に1回）\n' + bad.map(b => `  ${b[0]} ${b[1]}／${b[2]}  1/${b[3]}`).join('\n')); }
}
