// =========================================================================
// ltui.js（p0.36）: BoB予選・BoB FINALS の間だけ出す4つの部品と、連チャン数
//   右上＝残り弾のラック（ui_bullet_rack）、右下＝3発ユニット（ui_bullet_3pack）と OPEN ユニット（ui_open_unit）、中央下＝小図柄（ui_lt_reels）
//   ・見せ方だけ。小図柄の目は、決まった結果に合わせて vrnd（抽選と別の乱数）で選ぶ
//   ・絵が欠けていれば on() が false を返し、game.js が前の表示（弾数パネルと弾3本）を出す
//   ・位置は全部、部品の絵に対する%。ここの表を直せば動く。部品そのものの置き場所は index.html の #lt の CSS
// =========================================================================
'use strict';
const LT = (() => {
  const NEED = ['ui_lt_reels', 'ui_bullet_rack', 'ui_bullet_3pack', 'ui_open_unit'];
  const WIN = [[11.6, 22.6], [38.0, 22.9], [64.8, 22.7]], WIN_Y = [11.2, 51.2];                  // 小図柄の窓 [左, 幅] と [上, 高さ]
  const RACK = [10.5, 18, 58.5, 8.2];                                                            // ラックの「-/3」の所 [左, 上, 幅, 高さ]。元の文字を隠して書き直す
  const MON = [[77.0, 24.1, 10.3, 21.3, -40, .86], [65.1, 51.5, 10.7, 21.4, -33, 1], [43.9, 66.6, 11.0, 19.5, -32, 1]];      // 確率の画面 [中心x, 中心y, 幅, 高さ, 傾き, 文字の倍率]
  // 撃ち終わった弾を暗くする範囲（3発ユニットの絵を弾ごとに切り抜く）
  const SHELL = ['19.9% 4%,27.8% .5%,45.6% .3%,66.8% 11.6%,99.6% 32%,93.4% 39%,75.7% 45.3%,70.4% 41.9%,31.4% 19.2%,24.3% 9.9%', '12.8% 25%,29.6% 21.5%,40.2% 27.9%,56.2% 39%,66% 41.3%,87.2% 61%,82.8% 68%,65% 72.7%,58% 70.9%,27.8% 45.9%,15.4% 30.8%', '0% 42.4%,18% 37.8%,27.8% 49.4%,42% 55.2%,66% 76.2%,61.5% 82%,42.9% 86.6%,34% 83.7%,15.4% 66.9%,4.8% 52.9%'];
  const KILL = { x: 89.4, y: 11.4 };                                                             // 背景 bg_bob_y の「KILL SCORE -」の右（背景の絵に対する%）
  let built = false, timer = 0, token = 0;
  const pic = (n, c = '') => `<img class="${c}" src="${FX.img(n)}" alt="">`, box = (l, t, w, h) => `left:${l}%;top:${t}%;width:${w}%;height:${h}%`;
  const ok = () => NEED.every(FX.ok);
  function build() {
    if (built) return; built = true;
    $('ltRack').innerHTML = pic('ui_bullet_rack') + `<b id="rackN" style="${box(...RACK)}"></b>`;
    $('ltPack').innerHTML = pic('ui_bullet_3pack') + SHELL.map(p => pic('ui_bullet_3pack', 'dead').replace('alt', `style="clip-path:polygon(${p})" alt`)).join('') + MON.map(([x, y, w, h, r, k]) => `<i style="left:${x}%;top:${y}%;width:${w}%;height:${h}%;transform:translate(-50%,-50%) rotate(${r}deg);--k:${k}"><span></span></i>`).join('');
    $('ltReels').innerHTML = pic('ui_lt_reels', 'panel') + WIN.map(([l, w]) => `<div style="${box(l, WIN_Y[0], w, WIN_Y[1])}"><img alt=""></div>`).join('');
    $('ltUnit').innerHTML = pic('ui_open_unit') + '<span id="uPct"></span>'; face([7, 7, 7]);
  }
  const face = (d) => $('ltReels').querySelectorAll(':scope > div > img').forEach((e, i) => { e.src = reelImg(d[i]); e.alt = d[i]; }), dig = () => 1 + Math.floor(vrnd() * 8);
  // 表示の切り替え。show＝予選か FINALS、fired＝撃ち終わった数、hit＝3発それぞれの当たる確率
  function on(show, fired, hit) {
    const v = show && ok(); $('lcd').classList.toggle('ltui', v); if (!v) return false; build();
    const left = 3 - fired; $('rackN').textContent = left === 1 ? 'LAST' : left + '/3'; $('rackN').className = left === 1 ? 'last' : '';
    $('ltPack').querySelectorAll('.dead').forEach((e, i) => e.classList.toggle('on', i < fired));
    $('ltPack').querySelectorAll('i').forEach((e, i) => { e.className = i < fired ? 'off' : i === fired ? 'now' : ''; e.firstChild.textContent = '1/' + odds(hit[i]); });
    return true;
  }
  function kill(n) { const e = $('kill'), v = n != null && stageId === 'st_yosen' && FX.ok('bg_bob_y'); e.hidden = !v; if (v) { e.textContent = n; e.style.setProperty('--x', KILL.x / 100); e.style.setProperty('--y', KILL.y / 100); } }
  const live = () => $('lcd').classList.contains('ltui');
  function roll() { if (!live()) return; clearInterval(timer); $('ltReels').classList.add('roll'); timer = setInterval(() => live() ? face([dig(), dig(), dig()]) : clearInterval(timer), 70); }
  // 止まる目：外れ＝ばらばら、300個＝偶数ぞろい、1500個＝奇数ぞろい、上乗せ特化へ上がる時＝7ぞろい
  //   テンパイ（tenpai）で左右を止めておくと、同じ目でそろう
  const digit = (b) => b.pay !== 1500 ? 2 + 2 * Math.floor(vrnd() * 4) : SP.MODES[b.next].hit ? [1, 3, 5][Math.floor(vrnd() * 3)] : 7;
  let ten = 0;
  // 左右だけ止めて、真ん中を回し続ける。奇数か7なら1500個
  function tenpai(b) {
    if (!live()) return; clearInterval(timer); ten = digit(b); const m = $('ltReels').querySelectorAll(':scope > div > img')[1]; face([ten, dig(), ten]); $('ltReels').classList.remove('roll', 'hit'); $('ltReels').classList.add('ten'); $('ltReels').classList.toggle('odd', ten % 2 === 1);
    timer = setInterval(() => { if (!live()) return clearInterval(timer); const n = dig(); m.src = reelImg(n); m.alt = n; }, 70);
  }
  //   ボタンは、そろうまでせり上げない（小さい画面で図柄が隠れる）
  // 偶数テンパイの途中で RELOAD：弾を込め直して、奇数か7のテンパイに替わる（b＝1500個の当たり）
  async function reload(b) {
    const d = FX.ok('tx_reload') ? fx(`<img src="${FX.img('tx_reload')}" alt="RELOAD">`, 'rl') : null; SX('reload', 'tick'); unit('spin'); flash('soft'); FX.burst('fx_beam_wipe', speed()); FX.shake($('lcd'), 9, 260); buzz([60, 40, 60]); roll(); $('ltReels').classList.add('up'); await wait(620);
    if (d) d.remove(); $('ltReels').classList.remove('up'); tenpai(b); flash(); SX('slam', 'gashan'); S('kyuin'); FX.shake($('cab'), 12, 320); buzz([120]); await wait(480);
  }
  function stop(b, mode) {
    $('ltReels').classList.remove('ten', 'odd', 'up'); const t = ten; ten = 0;
    clearInterval(timer); if (!built) return; $('ltReels').classList.remove('roll'); $('ltReels').classList.toggle('hit', !!b);
    if (b) { const same = t && (b.pay === 1500) === (t % 2 === 1) && (b.pay !== 1500 || (t === 7) === !SP.MODES[b.next].hit), d = same ? t : digit(b); return face([d, d, d]); }
    const d = [dig(), dig(), dig()]; if (d[0] === d[1] && d[1] === d[2]) d[1] = d[1] % 8 + 1; face(d);
  }
  // OPEN ユニット：Reload と発射で1回まわって光る
  function unit(kind) { if (!live()) return; const e = $('ltUnit').firstChild; e.className = ''; void e.offsetWidth; e.className = kind; }
  const call = (on) => { if (built) $('ltUnit').classList.toggle('call', on); };                  // 連打できる間、OPEN を光らせる
  // その回転の命中率%（ユニットの下）。使い方は game.js の gauge と同じ
  function pct() {
    if (!live() || !FX.ok('nc_0') || !FX.ok('nc_pct')) return null; const my = ++token, set = (v) => { if (my === token) { $('uPct').innerHTML = numHTML(Math.round(v) + '%', 'nc'); $('uPct').className = v >= 100 ? 'v3' : v >= 70 ? 'v2' : v >= 40 ? 'v1' : ''; } };
    return { set, run(v, ms) { let i = 0; const iv = setInterval(() => { if (my !== token || ++i > 10) return clearInterval(iv); set(v * i / 10); }, ms * .8 / 10 / speed()); } };
  }
  function clear() { token++; if (built) { $('uPct').innerHTML = ''; call(false); } }
  function off() { clear(); clearInterval(timer); $('lcd').classList.remove('ltui'); $('kill').hidden = true; }
  return { on, off, kill, roll, tenpai, reload, stop, unit, call, pct, clear, NEED };
})();
