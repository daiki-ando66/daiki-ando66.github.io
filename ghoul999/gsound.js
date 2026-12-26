// =========================================================================
// gsound.js（g2.30）: グール999 の効果音（Web Audio でいちから合成。実機の音は使っていない）
//   ・g2.9：daiki と作った音（snd/*.mp3）を足した。先バレ・リゼ・初当たりの一連。読み込めない時は合成の音で鳴らす
//   ・本家に寄せたい音：手の落下（通常・高音・低音）、金属音、レバブル（白・赤）、V-コン、
//     インパクトフラッシュ、リゼ、鎖（巻く・切れる）、ジャッジメント、赫眼、RUSH（回転・カウント・上乗せ・当たり）
//   ・音量と消音は sound.js（LySound）の設定にそろえる
//   ・GS.xxx() を呼ぶだけ。音が出せない環境では何もしない
// =========================================================================
'use strict';
const GS = (() => {
  let ctx = null, smp = null, out = null, rev = null, revIn = null, noise = null;
  const now = () => ctx.currentTime;
  function init() {
    if (ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
    try {
      ctx = new AC();
      out = ctx.createGain(); out.gain.value = 0.9;
      const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -10; comp.ratio.value = 6; comp.attack.value = 0.002; comp.release.value = 0.2;
      out.connect(comp); comp.connect(ctx.destination);
      // 録音した音（音量は仕上げ済み）は別の道で出す。重なった時の音割れだけ防ぐ
      smp = ctx.createGain(); const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -2; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.12;
      smp.connect(lim); lim.connect(ctx.destination);
      Object.keys(FILES).forEach(decode);
      // 残響（ホールの響きを作る）
      rev = ctx.createConvolver(); rev.buffer = impulse(2.4, 2.6); revIn = ctx.createGain(); revIn.gain.value = 0.32; revIn.connect(rev); rev.connect(out);
      noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      return true;
    } catch (e) { ctx = null; return false; }
  }
  function impulse(sec, decay) {
    const n = Math.floor(ctx.sampleRate * sec), b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay); }
    return b;
  }
  function unlock() { if (!init()) return; if (ctx.state === 'suspended') ctx.resume(); }
  const level = () => { try { if (typeof LySound !== 'undefined') { if (LySound.muted) return 0; return (LySound.volume == null ? .8 : LySound.volume); } } catch (e) {} return .8; };
  let duckTo = 0; const DUCK = .3;       // インパクトフラッシュが鳴っている間、ほかの音を下げる
  // 鳴らす前の準備。戻り値 false なら鳴らさない
  function ready() { if (document.hidden || !init()) return false; if (ctx.state === 'suspended') ctx.resume(); const v = level(), d = now() < duckTo ? DUCK : 1; out.gain.setValueAtTime(v * .5 * d, now()); smp.gain.setValueAtTime(v * d, now()); return v > 0; }

  // =====================================================================
  // 録音した音（snd/*.mp3）
  //   ・ページを開いた時に読み込み、最初に触った時に音の形へ直しておく（鳴らす時に待たない）
  //   ・mp3 の頭に付く短い無音は、音の出だしを探して飛ばす（端末ごとの差をなくす）
  // =====================================================================
  const FILES = { saki_hi: 1, saki_lo: 1, lize: 1, shu: 0, ban: 1, niji: 1, kuishu: 1, edm: 1,
    teo: 1, teo_all: 1, kaigan: 1, cutin: 1, slam: 1, glass: 1, heart: 1, judge: 1, don: 1, infra: 1, vcon: 0, charin: 1 };   // 1＝頭から鳴る音（出だしをそろえる）
  const SAKI_PA = 0.156;                                   // 先バレ「ドドパーン」の「パ」の位置（秒）
  const raw = {}, buf = {}, live = {};
  Object.keys(FILES).forEach(k => { raw[k] = fetch(`snd/${k}.mp3?v=g2.30`).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).catch(() => null); });
  function decode(k) {
    raw[k].then(a => a && new Promise((res, rej) => ctx.decodeAudioData(a, res, rej))).then(b => {
      if (!b) return;
      let head = 0;
      if (FILES[k]) { const d = b.getChannelData(0), n = Math.min(d.length, b.sampleRate * 0.12); while (head < n && Math.abs(d[head]) < 0.03) head++; if (head >= n) head = 0; }
      buf[k] = { b, head: head / b.sampleRate };
    }).catch(() => {});
  }
  // スピーカーから出るまでの遅れ（分かる端末だけ。Bluetooth などの大きな値は 60ms まで）
  const lag = () => Math.min(0.06, ctx.outputLatency || ctx.baseLatency || 0);
  // k を at 秒後に「聞こえる」ように鳴らす。鳴らせたら true
  //   skip：音の頭を飛ばす秒数（落ちる時間が短い時に、シューの後ろだけを使う）
  function play(k, at = 0, g = 1, skip = 0) {
    if (!ready()) return true;
    const s = buf[k]; if (!s) return false;
    stopS(k, 0.03);
    const n = ctx.createBufferSource(), a = ctx.createGain(); n.buffer = s.b; a.gain.value = g; n.connect(a); a.connect(smp);
    const t = at - lag(); n.start(now() + Math.max(0, t), s.head + skip + Math.max(0, at > 0 ? -t : 0));
    live[k] = { n, a }; n.onended = () => { if (live[k] && live[k].n === n) delete live[k]; };
    return true;
  }
  function stopS(k, fade = 0.12) { const l = live[k]; if (!l) return; delete live[k]; try { l.a.gain.cancelScheduledValues(now()); l.a.gain.setTargetAtTime(0, now(), fade / 3); l.n.stop(now() + fade * 2); } catch (e) {} }
  // 音の大きさの段階：初当たりの一連＝1（一番目立たせる）＞ 先バレ ＞ リゼ ＞ 手落ち ＞ ほかの演出
  const SAKI_G = 1.3, LIZE_G = .6, TEO_G = { hand: .42, all: .52 };
  const GAIN = { teo: .45, teo_all: .55, kaigan: .42, cutin: .24, slam: .36, glass: .22, heart: .2, judge: .28, don: .22, vcon: .45, charin: .18 };
  const hit = (k) => play(k, 0, GAIN[k]);
  function cutin() { hit('cutin'); }                             // カットイン・絵の切り替え「ザンッ」
  function slam() { stopS('don'); stopS('cutin'); hit('slam'); } // 大きい文字・数字を叩きつける「ドゴーン」
  function don() { hit('don'); }                                 // 小さい文字・ランプ「ドッ」
  function charin() { hit('charin'); }                           // 喰種CHARGE：小さく「チャリン」
  function glass() { hit('glass'); }                             // 画面が割れる「バリーン」
  function judgeIn() { hit('judge'); }                           // ジャッジメントの入り
  function hush() { Object.keys(live).forEach(k => stopS(k, 0.05)); }
  document.addEventListener('visibilitychange', () => { if (document.hidden) hush(); });

  // 先バレ「ドドパーン」：手が動き出す時に呼ぶ。fall ミリ秒後（手が一番下に着く時）に「パ」が来る
  function saki(kind, fall = 220) {
    hush();                                                      // 先バレは必ず単独で聞かせる
    if (!play(kind === 'lo' ? 'saki_lo' : 'saki_hi', fall / 1000 - SAKI_PA, SAKI_G)) return false;
    try { if (navigator.vibrate) navigator.vibrate([0, Math.max(0, fall - 156), 30, 48, 30, 48, 220]); } catch (e) {}
    return true;
  }
  // 初当たりの一連：シュー（落ちる間）→ バン（着地）→ プチュンプチュンキュインチャリリン → 喰種だ → EDM
  function firstFall(fall = 360) { hush(); play('shu', Math.max(0, fall / 1000 - 0.36)); play('ban', fall / 1000); play('niji', fall / 1000 + 0.3); return !!(buf.ban && buf.niji); }
  // 先バレ以外の手落ち（RUSH・ジャッジ・SP の入り・復活）：初当たりと同じシューバンに、低音の衝撃を下に重ねる
  function teochi(mode, fall = 220) {
    if (!ready()) return true;
    if (!buf.ban || !buf.shu) return false;
    const f = fall / 1000, all = mode === 'all', g = TEO_G[all ? 'all' : 'hand'];
    ['kaigan', 'slam', 'glass', 'cutin', 'don', 'heart'].forEach(k => stopS(k, 0.1));
    play('shu', Math.max(0, f - 0.36), g, Math.max(0, 0.36 - f)); play('ban', f, g); play(all ? 'teo_all' : 'teo', f, g * .6);
    try { if (navigator.vibrate) navigator.vibrate(all ? [0, fall, 180, 50, 260] : [0, fall, 90, 40, 160]); } catch (e) {}
    return true;
  }
  function firstLand() { try { if (level() > 0 && navigator.vibrate) navigator.vibrate([180, 120, 1900]); } catch (e) {} }
  function kuishu(g = 1) { stopS('niji'); if (!play('kuishu', 0, g)) judgeHit(); }
  function edm(g = 1) { stopS('kuishu'); return play('edm', 0, g); }
  function edmEnd() { stopS('edm', 0.35); }
  // RUSH 中の「僕は喰種だ」：初当たりと同じ流れ。初当たりより目立たないように小さめ（game.js は RUSH_G を渡す）
  const RUSH_G = .5;
  function rushFall(fall = 360) {
    hush(); play('shu', Math.max(0, fall / 1000 - 0.36), RUSH_G); play('ban', fall / 1000, RUSH_G); play('niji', fall / 1000 + 0.3, RUSH_G);
    return !!(buf.ban && buf.niji);
  }

  // ---- 部品 ----
  function env(g, t, a, peak, d, end = 0.0001) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(end, t + a + d); }
  function tone(type, f, t, a, peak, d, opt = {}) {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t);
    if (opt.to) o.frequency.exponentialRampToValueAtTime(opt.to, t + (opt.toT || d));
    if (opt.detune) o.detune.value = opt.detune;
    env(g, t, a, peak, d); o.connect(g);
    let last = g; if (opt.lp) { const f2 = ctx.createBiquadFilter(); f2.type = 'lowpass'; f2.frequency.value = opt.lp; last.connect(f2); last = f2; }
    last.connect(out); if (opt.rev) { const s = ctx.createGain(); s.gain.value = opt.rev; last.connect(s); s.connect(revIn); }
    o.start(t); o.stop(t + a + d + 0.05); return o;
  }
  function burst(t, a, peak, d, opt = {}) {
    const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true;
    const g = ctx.createGain(); env(g, t, a, peak, d);
    let last = s;
    if (opt.bp) { const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.setValueAtTime(opt.bp, t); if (opt.bpTo) f.frequency.exponentialRampToValueAtTime(opt.bpTo, t + d); f.Q.value = opt.q || 1; last.connect(f); last = f; }
    if (opt.hp) { const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = opt.hp; last.connect(f); last = f; }
    if (opt.lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(opt.lp, t); if (opt.lpTo) f.frequency.exponentialRampToValueAtTime(opt.lpTo, t + d); last.connect(f); last = f; }
    last.connect(g); g.connect(out); if (opt.rev) { const r = ctx.createGain(); r.gain.value = opt.rev; g.connect(r); r.connect(revIn); }
    s.start(t, Math.random()); s.stop(t + a + d + 0.05);
  }
  // 金属の響き（倍音がずれた部分音を重ねる）
  function metal(t, base, peak, d, rev = .5) {
    [1, 2.76, 5.40, 8.93, 13.34].forEach((m, i) => tone('sine', base * m, t, 0.002, peak / (1 + i * 0.7), d * (1 - i * 0.12), { rev }));
    burst(t, 0.001, peak * 0.9, 0.08, { bp: base * 6, q: 0.8 });
  }
  function sub(t, f0, f1, peak, d) { tone('sine', f0, t, 0.004, peak, d, { to: f1, toT: d * 0.8 }); }

  // =====================================================================
  // 手の落下：ガシャーン（機械の衝撃＋金属の響き＋低い衝撃）
  //   kind：'n'＝通常、'hi'＝高音（キーンと鳴る）、'lo'＝低音（ドゥーンと沈む＝濃厚）
  // =====================================================================
  function drop(kind = 'n') {
    if (hit('teo')) { try { if (level() > 0 && navigator.vibrate) navigator.vibrate([90, 40, 160]); } catch (e) {} return; }   // シューバンが読み込めない時の手落ち
    if (!ready()) return; const t = now() + 0.005;
    burst(t, 0.001, 1.0, 0.12, { lp: 9000, lpTo: 1500 });          // 当たる瞬間のバチッ
    burst(t, 0.002, 0.7, 0.45, { bp: 2400, bpTo: 700, q: 0.7, rev: .6 });   // ガシャ
    metal(t, 180, 0.35, 1.1, .7);                                    // シャーン
    sub(t, 120, 38, 1.0, 0.5);                                       // ドン
    tone('square', 55, t, 0.003, 0.25, 0.25, { lp: 300 });
    if (kind === 'hi') {
      tone('sine', 3150, t + 0.03, 0.01, 0.28, 2.2, { rev: .9 });
      tone('sine', 4720, t + 0.03, 0.01, 0.14, 1.8, { rev: .9 });
      tone('triangle', 2100, t + 0.03, 0.01, 0.18, 1.4, { to: 2600, rev: .8 });
    }
    if (kind === 'lo') {
      sub(t + 0.02, 70, 26, 1.0, 2.2);                               // ドゥーン
      tone('sawtooth', 41, t + 0.02, 0.02, 0.5, 2.0, { lp: 220, rev: .5 });
      tone('sawtooth', 41.6, t + 0.02, 0.02, 0.4, 2.0, { lp: 220 });
      burst(t + 0.05, 0.3, 0.35, 1.8, { lp: 400, lpTo: 80, rev: .8 });
    }
    try { if (navigator.vibrate) navigator.vibrate(kind === 'lo' ? [80, 40, 200] : 60); } catch (e) {}
  }
  // 全部落下（重い）
  function dropAll() { if (hit('teo_all')) { try { if (level() > 0 && navigator.vibrate) navigator.vibrate([160, 50, 260]); } catch (e) {} return; } if (!ready()) return; drop('n'); const t = now() + 0.06; sub(t, 90, 30, 0.9, 1.2); metal(t, 120, 0.3, 1.6, .8); burst(t, 0.002, .6, .8, { bp: 1200, bpTo: 300, rev: .7 }); }
  // 金属音（落下の前ぶれ：落ちない）
  function clank() { if (!ready()) return; const t = now(); metal(t, 260, 0.28, 0.7, .6); burst(t, 0.001, 0.4, 0.05, { bp: 3000, q: 2 }); metal(t + 0.11, 330, 0.16, 0.5, .6); }
  // 弱落下（ガコッ）
  function twitch() { if (!ready()) return; const t = now(); burst(t, 0.001, 0.5, 0.07, { bp: 1500, q: 1.2 }); sub(t, 140, 70, 0.4, 0.12); metal(t, 300, 0.08, 0.3, .3); }
  // 手が光る（点滅：キィン）
  function glint() { if (!ready()) return; const t = now(); tone('sine', 2600, t, 0.005, 0.18, 0.5, { to: 3400, rev: .8 }); tone('sine', 3900, t + 0.04, 0.005, 0.1, 0.4, { rev: .8 }); }

  // =====================================================================
  // レバブル：レバーが震える。白＝ブブブ、赤＝もっと強く長く＋サイレン（当たり濃厚）
  // =====================================================================
  function lever(col = 'w') {
    if (!ready()) return; const t = now(), len = col === 'r' ? 1.6 : 0.9;
    const o = ctx.createOscillator(), g = ctx.createGain(), am = ctx.createOscillator(), amg = ctx.createGain(), lp = ctx.createBiquadFilter();
    o.type = 'square'; o.frequency.value = col === 'r' ? 72 : 58; am.frequency.value = col === 'r' ? 34 : 26; amg.gain.value = 0.5;
    lp.type = 'lowpass'; lp.frequency.value = 900; am.connect(amg); amg.connect(g.gain);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 0.02); g.gain.setValueAtTime(0.5, t + len - 0.1); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(lp); lp.connect(g); g.connect(out); o.start(t); am.start(t); o.stop(t + len + 0.05); am.stop(t + len + 0.05);
    burst(t, 0.001, 0.5, 0.06, { bp: 2000 });
    if (col === 'r') { tone('sawtooth', 880, t + 0.05, 0.05, 0.16, 1.4, { to: 1320, toT: 0.7, lp: 3000, rev: .4 }); tone('sawtooth', 660, t + 0.05, 0.05, 0.12, 1.4, { to: 990, toT: 0.7, lp: 3000 }); }
    try { if (navigator.vibrate) navigator.vibrate(col === 'r' ? [200, 60, 200, 60, 400] : [120, 50, 160]); } catch (e) {}
  }
  // V-コン：キュイーン↑＋決めの和音
  function vcon() {
    if (hit('vcon')) return;
    if (!ready()) return; const t = now();
    [1, 1.5, 2].forEach((m, i) => tone('sawtooth', 220 * m, t, 0.05, 0.12, 0.9, { to: 880 * m, toT: 0.7, lp: 4000, rev: .5, detune: i * 7 }));
    burst(t, 0.6, 0.25, 0.4, { hp: 3000, rev: .6 });
    const s = t + 0.75; [261.6, 329.6, 392, 523.3, 659.3].forEach(f => tone('sawtooth', f, s, 0.005, 0.12, 1.4, { lp: 5000, rev: .7 }));
    sub(s, 110, 40, 0.8, 0.6); burst(s, 0.001, 0.8, 0.3, { lp: 6000, rev: .6 });
  }
  // =====================================================================
  // インパクトフラッシュ（snd/infra.mp3：駆け上がって高い音が伸びる音が2回。約6.8秒）
  //   ・演出の裏で最後まで鳴らす：ほかの音の hush() では止まらない。鳴っている間はほかの音を下げる
  //   ・いちばん大きい音（daiki の決め）。専用の道で出して、ほかの音と混ざって割れないようにする
  // =====================================================================
  const INFRA_MS = 6800, INFRA_G = 1.35;
  let infL = null, infOut = null;
  function infraStop() { duckTo = 0; const l = infL; infL = null; if (l) try { l.a.gain.setTargetAtTime(0, now(), 0.02); l.n.stop(now() + 0.1); } catch (e) {} }
  function infra() {
    infraStop(); if (!ready() || !buf.infra) return false;
    if (!infOut) { infOut = ctx.createDynamicsCompressor(); infOut.threshold.value = -1; infOut.knee.value = 0; infOut.ratio.value = 20; infOut.attack.value = 0.001; infOut.release.value = 0.1; infOut.connect(ctx.destination); }
    const n = ctx.createBufferSource(), a = ctx.createGain(); n.buffer = buf.infra.b; a.gain.value = INFRA_G * level(); n.connect(a); a.connect(infOut);
    n.start(now(), buf.infra.head); infL = { n, a }; n.onended = () => { if (infL && infL.n === n) infL = null; };
    duckTo = now() + INFRA_MS / 1000; ready();
    try { if (navigator.vibrate) navigator.vibrate([350, 60, 200, 40, 120, 30, 2000, 650, 350, 60, 200, 40, 120, 30, 2000]); } catch (e) {}
    return true;
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) infraStop(); });
  // =====================================================================
  // リゼ：甘く不気味な声の気配（高い揺れる音＋ささやきのノイズ＋低いうなり）
  // =====================================================================
  function lizeHit() { if (!play('lize', 0, LIZE_G)) lize(); }             // いきなり鳴るリゼ（B→Bb）：凸リゼ（game.js の lizeFlash）だけ
  function lize() {
    if (!ready()) return; const t = now();
    [880, 1046.5, 1318.5].forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain(), v = ctx.createOscillator(), vg = ctx.createGain();
      o.type = 'sine'; o.frequency.value = f; v.frequency.value = 5.5 + i; vg.gain.value = f * 0.012; v.connect(vg); vg.connect(o.frequency);
      env(g, t + i * 0.12, 0.25, 0.12, 1.6); o.connect(g); g.connect(out); const s = ctx.createGain(); s.gain.value = .9; g.connect(s); s.connect(revIn);
      o.start(t + i * 0.12); v.start(t + i * 0.12); o.stop(t + 2.2); v.stop(t + 2.2);
    });
    burst(t, 0.3, 0.18, 1.4, { bp: 2600, bpTo: 1200, q: 3, rev: .9 });   // ふぅ…（ささやき）
    tone('sawtooth', 73.4, t, 0.4, 0.22, 1.8, { lp: 300, rev: .5 });
    tone('sawtooth', 77.8, t, 0.4, 0.18, 1.8, { lp: 300 });              // 半音ずれのうなり
  }
  // 鎖：ジャラジャラ（巻く）／バキン（切れる）
  function chain(len = 0.9) {
    if (!ready()) return; const t = now(), n = Math.floor(len * 26);
    for (let i = 0; i < n; i++) { const tt = t + i * len / n + Math.random() * 0.02; metal(tt, 700 + Math.random() * 900, 0.05, 0.12, .3); }
  }
  function chainBreak() {
    if (!ready()) return; const t = now();
    burst(t, 0.001, 1.0, 0.25, { bp: 3000, bpTo: 900, q: 0.8, rev: .7 }); metal(t, 400, 0.35, 1.2, .8); sub(t, 110, 35, 0.8, 0.5);
    for (let i = 0; i < 10; i++) metal(t + 0.15 + i * 0.05 + Math.random() * 0.03, 900 + Math.random() * 1200, 0.05, 0.2, .4);
  }
  // =====================================================================
  // ジャッジメント：入りのドン（オーケストラヒット）、緊張の持続音、成功・失敗
  // =====================================================================
  let drone = null;
  function judgeHit() {
    if (!ready()) return; const t = now();
    [65.4, 130.8, 155.6, 196, 261.6, 311.1].forEach((f, i) => tone('sawtooth', f, t, 0.004, 0.16, 1.3, { lp: 2400, rev: .7, detune: (i % 2 ? 8 : -8) }));
    burst(t, 0.001, 0.9, 0.5, { lp: 5000, lpTo: 400, rev: .8 }); sub(t, 100, 30, 1.0, 0.8);
  }
  function tension(on) {
    if (!ready() && on) return;
    if (drone) { try { const g = drone.g; g.gain.cancelScheduledValues(now()); g.gain.setTargetAtTime(0.0001, now(), 0.15); drone.o.forEach(o => o.stop(now() + 0.6)); } catch (e) {} drone = null; }
    if (!on) return;
    const t = now(), g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.22, t + 1.2);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(300, t); lp.frequency.linearRampToValueAtTime(1600, t + 8);
    const os = [55, 55.4, 82.4, 110.6].map((f, i) => { const o = ctx.createOscillator(); o.type = i < 2 ? 'sawtooth' : 'triangle'; o.frequency.value = f; o.connect(lp); o.start(t); return o; });
    const hb = () => {};  // 心音は judgeBeat で別に鳴らす
    lp.connect(g); g.connect(out); const s = ctx.createGain(); s.gain.value = .3; g.connect(s); s.connect(revIn);
    drone = { g, o: os }; hb();
  }
  function beat() { if (hit('heart')) return; if (!ready()) return; const t = now(); sub(t, 70, 40, 0.8, 0.18); sub(t + 0.22, 60, 35, 0.6, 0.2); }
  function judgeWin() {
    if (!ready()) return; tension(false); const t = now();
    chainBreak();
    const s = t + 0.35; [[261.6, 329.6, 392], [293.7, 370, 440], [329.6, 415.3, 493.9, 659.3]].forEach((ch, k) => ch.forEach(f => tone('sawtooth', f, s + k * 0.18, 0.005, 0.11, k === 2 ? 1.8 : 0.3, { lp: 5000, rev: .6 })));
    sub(s + 0.36, 110, 40, 0.8, 0.6);
  }
  function judgeLose() { if (!ready()) return; tension(false); const t = now(); [196, 185, 174.6, 164.8].forEach((f, i) => tone('triangle', f, t + i * 0.28, 0.02, 0.16, 0.5, { rev: .6 })); sub(t, 60, 30, 0.6, 1.2); }
  // 開眼・赫眼：衝撃音のあとに赤い光の音（目が開く・赤く光る瞬間）
  function eye() { if (hit('kaigan')) return; if (!ready()) return; const t = now(); tone('sawtooth', 300, t, 0.01, 0.16, 0.5, { to: 2400, toT: 0.35, lp: 5000, rev: .7 }); tone('sine', 2400, t + 0.33, 0.005, 0.2, 1.0, { rev: .9 }); sub(t + 0.33, 90, 40, 0.6, 0.4); }
  // =====================================================================
  // RUSH：回転の頭のカチッ、カウント（3・2・1）、当たり、上乗せ、最後の1回転
  // =====================================================================
  // 通常時のリーチ：先バレを目立たせるため、小さく2音だけ
  function softIn() { if (!ready()) return; const t = now(); tone('sine', 220, t, 0.55, 0.13, 1.7, { rev: .9 }); tone('sine', 440, t + 0.1, 0.6, 0.07, 1.6, { rev: .9 }); tone('sine', 880, t + 0.45, 0.4, 0.025, 1.2, { rev: 1 }); }      // ふわっと現れる（同じ音を3オクターブ、ゆっくり立ち上げる）
  function softReach() { if (!ready()) return; const t = now(); tone('sine', 440, t, 0.01, 0.05, 0.25, { rev: .4 }); tone('sine', 587.3, t + 0.14, 0.01, 0.05, 0.4, { rev: .4 }); }
  function rTick() { if (!ready()) return; const t = now(); burst(t, 0.001, 0.25, 0.03, { bp: 4000, q: 3 }); tone('square', 1200, t, 0.001, 0.05, 0.04); }
  function count(n) { if (!ready()) return; const t = now(); const f = n <= 1 ? 1320 : n === 2 ? 1100 : 880; tone('square', f, t, 0.002, 0.12, 0.18, { lp: 4000 }); tone('sine', f / 2, t, 0.002, 0.2, 0.2); }
  function rHit() {
    if (!ready()) return; const t = now();
    burst(t, 0.001, 0.8, 0.4, { lp: 9000, lpTo: 800, rev: .7 }); sub(t, 130, 35, 1.0, 0.6);
    [523.3, 659.3, 784, 1046.5].forEach((f, i) => tone('sawtooth', f, t + 0.05 + i * 0.07, 0.003, 0.1, 0.9, { lp: 6000, rev: .6 }));
  }
  function uwanose() {
    if (!ready()) return; const t = now();
    [392, 523.3, 659.3, 784, 1046.5, 1318.5].forEach((f, i) => tone('square', f, t + i * 0.05, 0.002, 0.08, 0.25, { lp: 5000 }));
    const s = t + 0.32; [523.3, 659.3, 784, 1046.5].forEach(f => tone('sawtooth', f, s, 0.003, 0.12, 1.2, { lp: 6000, rev: .7 })); sub(s, 110, 40, 0.9, 0.5);
  }
  function last() { if (!ready()) return; const t = now(); [0, 0.5].forEach(d => { tone('sawtooth', 110, t + d, 0.01, 0.18, 0.35, { lp: 900 }); sub(t + d, 80, 40, 0.6, 0.3); }); tone('sine', 1760, t + 0.9, 0.01, 0.12, 0.6, { rev: .8 }); }
  function silence(ms = 600) { /* 無音（濃厚）の合図：音を鳴らさない。呼ぶ側で「無音」の間を作る */ return ms; }
  // 月山の絶叫（トレビアーン！）の代わり：高い叫びのような上がる音
  function scream() { if (!ready()) return; const t = now(); [1, 1.25, 1.5].forEach((m, i) => tone('sawtooth', 300 * m, t + i * 0.02, 0.03, 0.13, 1.1, { to: 900 * m, toT: 0.6, lp: 3500, rev: .7 })); burst(t, 0.05, 0.2, 0.9, { bp: 1800, bpTo: 3000, q: 1.5, rev: .7 }); }
  // 虹フラッシュ（キラキラ上昇）
  function rainbow() { if (!ready()) return; const t = now(); for (let i = 0; i < 14; i++) tone('sine', 880 * Math.pow(2, i / 7), t + i * 0.035, 0.002, 0.08, 0.5, { rev: .9 }); sub(t + 0.5, 110, 40, 0.8, 0.6); }

  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock);
  return { rushFall, RUSH_G, edmEnd, charin, teochi, cutin, slam, don, glass, judgeIn, softIn, softReach, saki, firstFall, firstLand, kuishu, edm, lizeHit, hush, unlock, drop, dropAll, clank, twitch, glint, lever, vcon, infra, infraStop, INFRA_MS, lize, chain, chainBreak, judgeHit, tension, beat, judgeWin, judgeLose, eye, rTick, count, rHit, uwanose, last, silence, scream, rainbow };
})();
