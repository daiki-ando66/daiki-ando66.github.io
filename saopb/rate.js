// =========================================================================
// rate.js（p0.32）: その回転の命中率（LT の右下 OPEN・弾10発・リーチと JUDGE の弾ゲージ）
//   ・決まった結果を見てから、10%〜100% のどれを見せるかを選ぶ。だから「100%」は必ず当たり、「10%」はほとんど外れる
//   ・選ぶ割合は、「v% と出た回転のうち、本当に v% が当たる」ようにここで計算する。元の確率 p が何でも成り立つ
//   ・見せ方だけ。くじは vrnd（抽選と別の乱数）。確かめ方は tools/命中率を確かめる.js
// =========================================================================
'use strict';
const Rate = (() => {
  const LV = [.1, .2, .3, .4, .5, .6, .7, .8, .9, 1];
  const W = [1, 1.1, 1.2, 1.1, .9, .8, .7, .6, .45, .5];                              // 出やすさの元。ここを変えても、数字と当たる割合は合ったまま
  const DROP = [.02, .03, .05, .1, .2, .35, .6, .85, 1, 1];                            // スコープが落ちる割合（命中率ごと）。当たり外れは見ない
  const HI = [0, 0, 0, 0, .8, 1, 1, .9, .7, .8], HIZ = HI.reduce((a, b) => a + b, 0), HIM = HI.reduce((a, x, j) => a + x * LV[j], 0) / HIZ, MIX = .35;      // 元の確率が低くても高い数字がたまに出るように、少しだけ混ぜる
  const memo = {};
  // 平均がちょうど p になるように、W を傾ける
  function table(p) {
    const k = p.toFixed(5); if (memo[k]) return memo[k]; p = Math.max(.101, Math.min(.99, p)); const e = Math.max(0, Math.min(MIX * p, (p - .102) / (HIM - .102), .3)), aim = Math.max(.1005, (p - e * HIM) / (1 - e)); let a = -80, b = 80, q;
    for (let i = 0; i < 80; i++) { const c = (a + b) / 2, x0 = LV.map((v, j) => W[j] * Math.exp(c * (v - .5))), z = x0.reduce((x, y) => x + y, 0); q = x0.map(x => x / z); if (q.reduce((x, y, j) => x + y * LV[j], 0) < aim) a = c; else b = c; }
    return memo[k] = q.map((x, j) => x * (1 - e) + e * HI[j] / HIZ);
  }
  // p＝元の当たる確率、hit＝決まった結果、sure＝当たりのうち、別の「濃厚」告知（P-フラ・赤レバブル）で見せた割合。その分を除いて計算する
  function pick(p, hit, rnd, sure = 0) {
    if (p >= 1) return 1; const pp = p * (1 - sure) / (1 - p * sure), q = table(pp), w = q.map((x, i) => x * (hit ? LV[i] : 1 - LV[i])); let r = rnd() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < w.length; i++) { r -= w[i]; if (r < 0) return LV[i]; } return hit ? 1 : .1;
  }
  const drop = (v, rnd) => rnd() < DROP[Math.round(v * 10) - 1];
  return { LV, DROP, table, pick, drop };
})();
if (typeof module !== 'undefined') module.exports = Rate;
