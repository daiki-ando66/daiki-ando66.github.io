// 「v% と出た回転のうち、本当に v% が当たる」かを確かめる。使い方：node 命中率を確かめる.js [回数]
const R = require('../rate.js'), S = require('../spec.js'), N = +process.argv[2] || 2e6, rnd = Math.random, M = S.SPEC.MODES; let bad = 0;
const RUN = [['予選 1・2発目', M.YOSEN.hit[0], .06], ['予選 3発目', M.YOSEN.hit[2], .06], ['FINALS 1・2発目', M.FINALS.hit[0], .06], ['上乗せ特化', .61, 0], ['JUDGE', .43, 0], ['予選（暗転こみ）', M.YOSEN.hit[0], 1 - .94 * .95], ['VSキリト（押せないボタンこみ）', .61, .06 * .6 / .61], ['リーチ 75%', .751, .15], ['リーチ 25%', .248, .15], ['リーチ 12%', .124, .15]];
for (const [name, p, sure] of RUN) {
  const n = R.LV.map(() => 0), h = R.LV.map(() => 0); let dn = 0, dh = 0;
  for (let i = 0; i < N; i++) { const hit = rnd() < p; if (hit && rnd() < sure) continue; const v = R.pick(p, hit, rnd, sure), j = Math.round(v * 10) - 1; n[j]++; if (hit) h[j]++; if (R.drop(v, rnd)) { dn++; if (hit) dh++; } }
  const T = n.reduce((a, b) => a + b, 0); R.LV.forEach((v, j) => { if (n[j] > 200 && Math.abs(h[j] / n[j] - v) > .003 + 4.5 * Math.sqrt(Math.max(v * (1 - v), 1e-4) / n[j])) { bad++; console.log('ずれ', name, v, h[j] / n[j]); } });
  console.log(`${name}（元 ${(p * 100).toFixed(1)}%）出る割合 ${n.map((x, j) => `${R.LV[j] * 100 | 0}%:${(x / T * 100).toFixed(1)}`).join(' ')}｜スコープ落下 ${(dn / T * 100).toFixed(1)}%、その時の当たり ${(dh / dn * 100).toFixed(1)}%`);
}
console.log(bad ? `NG ${bad}件` : 'OK 表示した命中率と、本当に当たる割合が合っている'); process.exit(bad ? 1 : 0);
