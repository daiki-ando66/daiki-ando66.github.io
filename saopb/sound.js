// =========================================================================
// sound.js（ファントム・バレット p0.1：グール999 の sound.js と同じ。保存キーだけ saopb:snd）
// sound.js (ly0.5)
//   ・ly0.5：先バレ音・当たり音・UD・暗転・警報は studio.js（リゼロの音を少し変えたもの）で鳴らす
// (ly0.3) : 効果音エンジン。素材の音ファイルは使わず、すべてコードで鳴らす
//   ・リゼロの音のエンジンと同じ作り（WebAudio・裏画面で自動停止・全音ON/OFF・音量）
//   ・イコライザーは index.html の AudioEQ が、スピーカーへ出る直前で全部の音にかける
// =========================================================================
'use strict';
const LySound = (() => {
  const KEY = 'saopb:snd';
  const MIX = 0.8;
  let ctx = null, bus = null, noiseBuf = null;
  let vol = 0.8, muted = false, se = 1, jg = 1;   // ly2.5：vol＝全体、se＝効果音、jg＝演出音（studio.js のジングル）
  const c01 = (v) => Math.max(0, Math.min(1, +v));
  try { const s = JSON.parse(localStorage.getItem(KEY) || '{}'); if (Number.isFinite(+s.vol)) vol = c01(s.vol); if (Number.isFinite(+s.se)) se = c01(s.se); if (Number.isFinite(+s.jg)) jg = c01(s.jg); muted = !!s.mute; } catch (e) {}
  const persist = () => { try { localStorage.setItem(KEY, JSON.stringify({ vol, se, jg, mute: muted })); } catch (e) {} };

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
      ctx = new AC();
      bus = ctx.createGain(); bus.gain.value = vol * se * MIX;
      const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 8; comp.knee.value = 6;
      bus.connect(comp); comp.connect(ctx.destination);
      const len = Math.floor(ctx.sampleRate * 1.0); noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended' && !document.hidden) ctx.resume().catch(() => {});
    return ctx;
  }
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) { if (ctx.state === 'running') ctx.suspend().catch(() => {}); }
    else if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  });
  const live = () => !muted && vol * Math.max(se, jg) > 0.01 && !document.hidden && ensure();
  const now = () => ctx.currentTime + 0.005;

  // ---- 部品 ----
  function tone(t, f0, f1, dur, type = 'sine', g = 0.25, atk = 0.004) {
    const o = ctx.createOscillator(), a = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    a.gain.setValueAtTime(0.0001, t); a.gain.exponentialRampToValueAtTime(g, t + atk); a.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(a).connect(bus); o.start(t); o.stop(t + dur + 0.03);
  }
  function noise(t, dur, type, hz, q, g, hz1) {
    const n = ctx.createBufferSource(); n.buffer = noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(hz, t); if (hz1) f.frequency.exponentialRampToValueAtTime(hz1, t + dur); f.Q.value = q;
    const a = ctx.createGain(); a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    n.connect(f).connect(a).connect(bus); n.start(t); n.stop(t + dur + 0.03);
  }
  // リゼロの音（studio.js）を鳴らす。消音・音量・裏画面はこちらの設定に合わせる
  function rz(fn, ...a) {
    if (muted || vol * jg <= 0.01 || document.hidden || typeof LyStudio === 'undefined') return false;
    try { LyStudio.setVolume(vol * jg * MIX * .6); LyStudio[fn](...a); return true; } catch (e) { return false; }
  }
  const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12);

  // ---- 効果音 ----
  // 図柄が止まる「カッ」
  function stop(strong = false) {
    if (!live()) return; const t = now();
    noise(t, 0.035, 'highpass', 2600, 0.7, strong ? 0.5 : 0.28);
    tone(t, strong ? 1400 : 1900, strong ? 700 : 1200, 0.05, 'triangle', strong ? 0.22 : 0.12);
  }
  // ST中の1回転（軽い）
  function tick() { if (!live()) return; const t = now(); tone(t, 2600, 2200, 0.025, 'square', 0.04); }
  // 銃声（リコリスらしさ）：乾いた破裂 → 低い反動 → 薬莢
  function shot(g = 1) {
    if (!live()) return; const t = now();
    noise(t, 0.22, 'lowpass', 5200, 0.6, 0.9 * g, 380);
    noise(t, 0.05, 'highpass', 3000, 0.8, 0.5 * g);
    tone(t, 150, 42, 0.22, 'sine', 0.55 * g);
    tone(t + 0.16, 5200, 4800, 0.04, 'triangle', 0.05 * g);
    tone(t + 0.24, 6100, 5600, 0.03, 'triangle', 0.035 * g);
  }
  // リーチ
  function reach() {
    if (!live()) return; const t = now();
    tone(t, 330, 990, 0.35, 'sawtooth', 0.07); tone(t, 495, 1485, 0.35, 'square', 0.04);
    noise(t, 0.4, 'bandpass', 900, 1.2, 0.12, 4200);
  }
  // 当たり（図柄揃い）
  function hit(rich = false) {
    if (!live()) return; if (rz('play1500Jackpot', rich)) return; const t = now(); shot(0.9);
    const base = rich ? 72 : 67, seq = [0, 4, 7, 12, 16];
    seq.forEach((s, i) => tone(t + 0.12 + i * 0.07, NOTE(base + s), null, 0.32, 'triangle', 0.17));
    [0, 4, 7, 12].forEach(s => tone(t + 0.5, NOTE(base + s), null, 0.9, 'sawtooth', 0.045, 0.02));
  }
  // ボタンを押せ（チャンス）
  function chance() { if (!live()) return; const t = now(); [0, 0.11, 0.22].forEach(d => tone(t + d, 1320, null, 0.07, 'square', 0.08)); }
  function pushOk() {
    if (!live()) return; const t = now(); shot(1.1);
    [0, 5, 9, 12, 17, 21, 24].forEach((s, i) => tone(t + 0.1 + i * 0.05, NOTE(76 + s), null, 0.28, 'triangle', 0.14));
    noise(t + 0.05, 0.9, 'highpass', 6000, 0.5, 0.12);
  }
  function pushNg() { if (!live()) return; if (rz('playFail')) return; const t = now(); tone(t, 520, 180, 0.55, 'triangle', 0.18); tone(t, 390, 130, 0.55, 'sine', 0.12); }
  // ボタンのランプ（青＜緑＜赤＜虹）
  function lamp(color) {
    if (!live()) return; const t = now();
    if (color === 'rainbow') { [84, 88, 91, 96, 100, 103].forEach((n, i) => tone(t + i * 0.045, NOTE(n), null, 0.45, 'sine', 0.12)); return; }
    const f = { blue: 660, green: 880, red: 1175 }[color] || 660;
    tone(t, f, null, 0.5, 'sine', 0.14); tone(t, f * 2, null, 0.3, 'sine', 0.05);
    if (color === 'red') tone(t + 0.07, f * 1.5, null, 0.45, 'sine', 0.1);
  }
  // RUSH突入
  function rushStart() {
    if (!live()) return; const t = now();
    noise(t, 0.7, 'bandpass', 300, 0.9, 0.35, 6000);
    [43, 50, 55].forEach(n => tone(t + 0.55, NOTE(n), null, 1.2, 'sawtooth', 0.09, 0.02));
    [79, 83, 86, 91].forEach((n, i) => tone(t + 0.6 + i * 0.08, NOTE(n), null, 0.5, 'triangle', 0.12));
    shot(1);
  }
  // ST中の当たり「キュイン」
  function stHit() { if (!live()) return; const t = now(); tone(t, 900, 2700, 0.22, 'square', 0.1); tone(t + 0.2, 2700, null, 0.35, 'sine', 0.1); shot(0.8); }
  // 出玉（コイン）
  function coin(n = 6) { if (!live()) return; const t = now(); for (let i = 0; i < n; i++) tone(t + i * 0.05, 2400 + (i % 3) * 400, null, 0.09, 'triangle', 0.06); }
  // ULTIMATE DRIVE
  function ud() {
    if (!live()) return; if (rz('play6000Fanfare')) return; const t = now();
    tone(t, 220, 1760, 0.5, 'sawtooth', 0.08); noise(t, 0.6, 'highpass', 1500, 0.6, 0.18, 8000);
    [72, 76, 79, 84].forEach((n, i) => tone(t + 0.45 + i * 0.06, NOTE(n), null, 0.4, 'triangle', 0.15));
    coin(10);
  }
  // ly1.3：キラキラ（クルミのスーツケース・光る魚など。派手すぎない）
  function kira() { if (!live()) return; const t = now(); [96, 100, 103, 108, 103, 108, 112].forEach((n, i) => tone(t + i * 0.065, NOTE(n), null, 0.28, 'sine', 0.06)); noise(t, 0.5, 'highpass', 7000, 0.5, 0.05, 11000); }
  // ly1.3：＋3000 上乗せ（3000確定・6000とは別の音）
  function plus() { if (!live()) return; const t = now(); tone(t, 330, 1320, 0.22, 'sawtooth', 0.07); noise(t, 0.35, 'highpass', 2500, 0.6, 0.12, 9000);
    [76, 79, 83, 88, 91, 95].forEach((n, i) => tone(t + 0.18 + i * 0.05, NOTE(n), null, 0.35, 'triangle', 0.13)); coin(6); }
  // ly1.3：最終回転の「LAST」
  function last() { if (!live()) return; const t = now(); tone(t, 523, 523, 0.18, 'square', 0.09); tone(t + 0.2, 784, 784, 0.42, 'square', 0.1); }
  // リザルト
  function result() {
    if (!live()) return; const t = now();
    [[67, 0], [72, 0.14], [76, 0.28], [79, 0.42], [84, 0.62]].forEach(([n, d]) => tone(t + d, NOTE(n), null, d > 0.5 ? 1.1 : 0.3, 'triangle', 0.16));
    [60, 64, 67, 72].forEach(n => tone(t + 0.62, NOTE(n), null, 1.3, 'sawtooth', 0.035, 0.03));
  }
  function end() { if (!live()) return; const t = now(); tone(t, 660, 330, 0.6, 'sine', 0.14); }
  function cursor() { if (!live()) return; const t = now(); tone(t, 1500, null, 0.05, 'sine', 0.08); }


  // ---- ly0.3 追加 ----
  // 役物落下「ガシャン」：金属の衝突＋重低音
  function gashan() {
    if (!live()) return; const t = now();
    noise(t, 0.5, 'bandpass', 2400, 0.8, 0.7, 700); tone(t, 110, 40, 0.5, 'sine', 0.7);
    [1870, 2630, 3410].forEach((f, i) => tone(t + 0.01 * i, f, f * 0.98, 0.7, 'triangle', 0.05));
    noise(t + 0.18, 0.25, 'highpass', 4000, 0.6, 0.15);
  }
  // 先バレのジングル（キャラごとに違う音）
  function jingle(c) {
    if (!live()) return; const t = now();
    if (c !== 'majima' && rz('playPokyun', c === 'chisato_rb' || c === 'kurumi' || c === 'ct')) return;
    if (c === 'majima') rz('playPokyun', false);
    if (c === 'chisato' || c === 'chisato_rb') {       // ぽきゅーん：上がって下がる
      tone(t, 520, 1560, 0.16, 'sine', 0.22); tone(t + 0.16, 1560, 700, 0.35, 'sine', 0.2);
      [76, 79, 84].forEach((n, i) => tone(t + 0.05 + i * 0.06, NOTE(n), null, 0.25, 'triangle', 0.1));
      if (c === 'chisato_rb') [88, 91, 96, 100, 103].forEach((n, i) => tone(t + 0.3 + i * 0.05, NOTE(n), null, 0.4, 'sine', 0.1));
    } else if (c === 'takina') { shot(0.9); tone(t + 0.12, 1760, 2640, 0.18, 'square', 0.07); tone(t + 0.3, 2640, null, 0.3, 'sine', 0.08); }
    else if (c === 'mizuki') { [[81, 0], [88, 0.14], [85, 0.28]].forEach(([n, d]) => { tone(t + d, NOTE(n), null, 0.5, 'sine', 0.13); tone(t + d, NOTE(n + 12), null, 0.3, 'sine', 0.04); }); }
    else if (c === 'kurumi') { for (let i = 0; i < 10; i++) tone(t + i * 0.035, 600 + Math.random() * 2400, null, 0.04, 'square', 0.05); [84, 88, 91, 96].forEach((n, i) => tone(t + 0.38 + i * 0.05, NOTE(n), null, 0.3, 'triangle', 0.12)); }
    else if (c === 'robota') { [880, 660, 1320].forEach((f, i) => tone(t + i * 0.13, f, null, 0.09, 'square', 0.08)); tone(t + 0.42, 440, 1760, 0.25, 'sawtooth', 0.05); }
    else if (c === 'majima') { tone(t, 98, 62, 1.1, 'sawtooth', 0.12); tone(t, 103, 64, 1.1, 'sawtooth', 0.1); noise(t, 0.9, 'lowpass', 900, 1, 0.2, 200); }
    else if (c === 'ct') { [[72, 76, 79], [74, 78, 81]].forEach((ch, j) => ch.forEach(n => tone(t + j * 0.18, NOTE(n), null, 0.6, 'triangle', 0.08))); shot(0.7); }
  }
  // 真島強襲究極JUDGE：不気味な重低音と鼓動
  function judge() {
    if (!live()) return; const t = now();
    tone(t, 55, 50, 2.2, 'sawtooth', 0.1); tone(t, 58, 52, 2.2, 'sawtooth', 0.08);
    [0, 0.6, 1.2].forEach(d => { tone(t + d, 70, 40, 0.18, 'sine', 0.5); tone(t + d + 0.2, 65, 38, 0.16, 'sine', 0.35); });
  }
  // V入賞の瞬間
  function vin() { if (!live()) return; const t = now(); tone(t, 1320, null, 0.12, 'square', 0.08); tone(t + 0.1, 1980, null, 0.3, 'sine', 0.12); }
  // フリーズ：無音のあと高い音
  function freeze() { if (!live()) return; const t = now() + 0.6; tone(t, 200, 4000, 0.9, 'sine', 0.15); noise(t + 0.8, 0.6, 'highpass', 3000, 0.7, 0.3); }
  // ラスト10回転のカウント
  function count10() { if (!live()) return; const t = now(); tone(t, 1050, null, 0.06, 'square', 0.06); }
  // チンアナゴが光る
  function chinGlow() { if (!live()) return; const t = now(); for (let i = 0; i < 8; i++) tone(t + i * 0.05, NOTE(84 + (i % 4) * 4), null, 0.25, 'sine', 0.1); }
  // 押せ!!（ボタン演出の待ち）
  function pushWait() { if (!live()) return; const t = now(); tone(t, 1320, 1760, 0.1, 'square', 0.07); tone(t + 0.12, 1760, null, 0.1, 'square', 0.07); }

  // ---- ly0.5 追加（リゼロの音）----
  const j3000 = () => { if (live()) rz('play3000Jackpot'); };
  const puchun = () => { if (live()) rz('playPuchun'); };
  const heart = () => { if (live()) rz('playSoftHeartbeat'); };
  const alarm = () => { if (live()) rz('playOchiburu', true); };
  const kyuin = () => { if (live()) rz('playKyuin'); };
  const crack = () => { if (live()) rz('playCrackNoise'); };
  // ---- ly0.7 追加 ----
  const slash = () => { if (live()) rz('playSlash'); };
  const siren = () => { if (live()) rz('playWhaleSiren'); };
  const restart = () => { if (live()) rz('playReStart'); };
  const fanfare = () => { if (live() && !rz('play6000Fanfare')) ud(); };
  const pokyun = (rb = false) => { if (live()) rz('playPokyun', rb); };
  // カウントダウンの「ピッ」（最後は高く）
  function beep(last = false) { if (!live()) return; const t = now(); tone(t, last ? 1760 : 1175, null, last ? 0.32 : 0.14, 'square', 0.12); tone(t, last ? 880 : 587, null, last ? 0.32 : 0.14, 'sine', 0.1); }
  // 保留が変わる「キュイン」（色で高さを変える）
  function holdUp(col) { if (!live()) return; const t = now(); const f = { blue: 880, green: 1047, red: 1319, gold: 1568, sp: 1976 }[col] || 880; tone(t, f * .5, f, 0.16, 'square', 0.08); tone(t + 0.14, f, null, 0.22, 'triangle', 0.12); if (col === 'gold' || col === 'sp') { const k = rz('playKyuin'); } }
  // 録音の先バレ・最強告知（gsound.js）が鳴っている間、合成音を k 倍に下げる
  function duck(k, sec) { if (!bus) return; const t = now(), v = vol * se * MIX, g = bus.gain; g.cancelScheduledValues(t); g.setTargetAtTime(v * k, t, 0.015); g.setTargetAtTime(v, t + sec, 0.08); }
  return {
    duck, kira, plus, last, j3000, puchun, heart, alarm, kyuin, crack, slash, siren, restart, fanfare, pokyun, beep, holdUp,
    gashan, jingle, judge, vin, freeze, count10, chinGlow, pushWait,
    unlock: ensure, stop, tick, shot, reach, hit, chance, pushOk, pushNg, lamp, rushStart, stHit, coin, ud, result, end, cursor,
    get volume() { return vol; }, get muted() { return muted; }, get seVol() { return se; }, get jgVol() { return jg; },
    setVolume(v) { vol = c01(+v || 0); if (bus) bus.gain.value = vol * se * MIX; persist(); },
    setPart(k, v) { if (k === 'se') se = c01(+v || 0); else jg = c01(+v || 0); if (bus) bus.gain.value = vol * se * MIX; persist(); },
    toggleMute() { muted = !muted; persist(); return muted; }
  };
})();
