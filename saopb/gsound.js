// =========================================================================
// gsound.js（p0.24）: 録音した音（snd/*.mp3）。置いた物だけ使い、無い音は sound.js の合成音で鳴らす
//   ・頭の無音を飛ばして出だしをそろえる ／ 端末の出力の遅れを引いて予約する（着地とぴったり合わせる）
//   ・先バレは単独で聞かせる（ほかの音を止め、鳴っている間も下げる）
//   ・最強告知（GG・ジ・エンド・P-フラ）は専用の道で出し、ほかの音を下げる。先バレでも止めない
//   ・音量と消音は sound.js（LySound）の設定にそろえる
// =========================================================================
'use strict';
const GS = (() => {
  // 名前: [大きさ, 山の位置（秒）, 種類]。山＝音の中で着地に合わせたい所（出だしから数える）。saki＝先バレ、top＝最強告知
  //   いま snd/ にある音は、グール999 で作った音の写し（仮）。同じ名前で置き直せば入れ替わる
  const FILES = {
    glass: [.35, 0], impact: [.9, 0], slam: [.5, 0], cut: [.3, 0],
    saki_hold: [1.2, 0, 'saki'], saki_lamp: [1.2, 0, 'saki'], gg: [1.2, 0, 'top'], end: [1.2, 0, 'top'], pfla: [1.2, 0, 'top'],
    yokoku: [.5, 0], reach: [.5, 0], heart: [.25, 0], push_wait: [.4, 0], push_ok: [.7, 0], push_ng: [.5, 0], lever_on: [.7, 0], lever_pull: [.8, 0], hit: [1, 0, 'top'], judge: [.4, 0], bonus: [.8, 0], coin: [.3, 0], omikuji: [.6, 0],
    glock_white: [.7, 0], glock_red: [.9, 0], glock_rb: [1, 0], lock_on: [.8, 0], hec_50: [.7, 0], bonus_get: [.6, 0, 'top'], check6: [.6, 0, 'top'], vibe: [.7, 0], gren: [.7, 0], scope: [.5, 0],
    lt_start: [.9, 0], reload: [.5, 0], start: [.6, 0], shot: [.7, 0], revive: [.8, 0], win_300: [.7, 0], win_1500: [1, 0], up: [.9, 0], result: [.8, 0],
    yk_eye: [.3, 0], yk_shu: [.5, 0], yk_ban: [.6, 0], yk_beat_p: [.6, 0], yk_beat_d: [.6, 0], yk_beat_r: [.6, 0], yk_boom: [.9, 0], yk_logo: [.5, 0], yk_wipe: [.6, 0]
  };
  // 今までの合成音の名前（game.js の S）→ 録音の名前
  const MAP = { holdUp: 'saki_hold', lamp: 'saki_lamp', chance: 'yokoku', reach: 'reach', heart: 'heart', pushWait: 'push_wait', pushOk: 'push_ok', pushNg: 'push_ng', kyuin: 'lever_on', hit: 'hit', judge: 'judge', jingle: 'bonus', coin: 'coin', rushStart: 'lt_start', crack: 'start', shot: 'shot', puchun: 'revive', stHit: 'win_300', j3000: 'win_1500', fanfare: 'up', result: 'result' };
  const DUCK = { saki: .1, top: .25 };                                             // 先バレ・最強告知の間、ほかの音をここまで下げる
  let ctx = null, bus = null, topBus = null, duckTo = 0, duckV = 1;
  const raw = {}, buf = {}, live = {}, now = () => ctx.currentTime;
  const level = () => { try { return LySound.muted ? 0 : LySound.volume * LySound.seVol; } catch (e) { return .8; } };
  function limiter(th) { const c = ctx.createDynamicsCompressor(); c.threshold.value = th; c.knee.value = 0; c.ratio.value = 20; c.attack.value = .001; c.release.value = .12; c.connect(ctx.destination); return c; }
  function init() {
    if (ctx) return true; const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
    try { ctx = new AC(); bus = ctx.createGain(); bus.connect(limiter(-2)); topBus = ctx.createGain(); topBus.connect(limiter(-1)); Object.keys(raw).forEach(decode); return true; } catch (e) { ctx = null; return false; }
  }
  // ページが開ききってから、3つずつ読む。置いていない音は飛ばす
  function fetchAll() { const q = Object.keys(FILES); const next = () => { const k = q.shift(); if (!k) return; fetch(`snd/${k}.mp3`).then(r => r.ok ? r.arrayBuffer() : null).then(a => { if (a) { raw[k] = a; if (ctx) decode(k); } }).catch(() => {}).then(next); }; next(); next(); next(); }
  function decode(k) {
    const a = raw[k]; if (!a) return; delete raw[k];
    new Promise((res, rej) => { const p = ctx.decodeAudioData(a, res, rej); if (p && p.catch) p.catch(rej); }).then(b => {
      const d = b.getChannelData(0), n = Math.min(d.length, b.sampleRate * .3); let h = 0; while (h < n && Math.abs(d[h]) < .03) h++; if (h >= n) h = 0;      // 頭の無音（0.3秒まで）
      buf[k] = { b, head: h / b.sampleRate, len: b.duration - h / b.sampleRate };
    }).catch(() => {});
  }
  const lag = () => Math.min(.06, ctx.outputLatency || ctx.baseLatency || 0);      // スピーカーから出るまでの遅れ。Bluetooth などの大きな値は 60ms まで
  function ready() { if (document.hidden || !init()) return false; if (ctx.state === 'suspended') ctx.resume(); const v = level(); bus.gain.setValueAtTime(v * (now() < duckTo ? duckV : 1), now()); topBus.gain.setValueAtTime(v, now()); return v > 0; }
  const has = (k) => !!buf[k];
  // 鳴っている音の控え。役物（yk_）は銃とシノンの着地が続くので重ねて鳴らし、ほかは同じ音を鳴らし直す
  let seqN = 0; const keep = (k, n, a) => { const id = k.startsWith('yk_') ? k + '#' + ++seqN : k; if (id === k) stop(k, .03); live[id] = { n, a }; n.onended = () => { if (live[id] && live[id].n === n) delete live[id]; }; };
  function stop(k, fade = .1) { const l = live[k]; if (!l) return; delete live[k]; try { l.a.gain.setTargetAtTime(0, now(), fade / 3); l.n.stop(now() + fade * 2); } catch (e) {} }
  function hush(all) { Object.keys(live).forEach(k => { if (all || FILES[k.split('#')[0]][2] !== 'top') stop(k, .05); }); }
  // ほかの音を sec 秒下げる。合成音（LySound）も一緒に下げる。重なった時は、長い方・小さい方に合わせる
  function duck(v, sec) { if (now() < duckTo) { sec = Math.max(sec, duckTo - now()); v = Math.min(v, duckV); } duckV = v; duckTo = now() + sec; const g = bus.gain, l = level(); g.cancelScheduledValues(now()); g.setTargetAtTime(l * v, now(), .015); g.setTargetAtTime(l, duckTo, .08); try { LySound.duck(v, sec); } catch (e) {} }
  // k の山が at 秒後に「聞こえる」ように鳴らす。録音が無ければ false（呼ぶ側で合成音を鳴らす）
  function play(k, at = 0, g = 1) {
    if (!has(k)) return false; if (!ready()) return true;
    const s = buf[k], [vol, mark, kind] = FILES[k]; if (kind === 'saki') hush();
    const n = ctx.createBufferSource(), a = ctx.createGain(); n.buffer = s.b; a.gain.value = vol * g; n.connect(a); keep(k, n, a);
    a.connect(kind ? topBus : bus); const t = at - mark - lag(); n.start(now() + Math.max(0, t), s.head + (at > 0 || mark ? Math.max(0, -t) : 0));      // 間に合わない分は、音の頭を飛ばして山を合わせる
    if (kind) duck(DUCK[kind], kind === 'saki' ? Math.min(1.2, s.len) : s.len); return true;
  }
  // レバブル：グール999 と同じ合成音。w＝白「ブブブ」、r＝赤（強く、サイレンつき）、rb＝虹（赤の上に、かけ上がる高い音）。sec＝震えている長さ
  function tone(type, f, to, at, len, g) { const o = ctx.createOscillator(), a = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, at); o.frequency.exponentialRampToValueAtTime(to, at + len * .6); a.gain.setValueAtTime(.0001, at); a.gain.exponentialRampToValueAtTime(g, at + .04); a.gain.exponentialRampToValueAtTime(.0001, at + len); o.connect(a); a.connect(bus); o.start(at); o.stop(at + len + .05); }
  function lever(col = 'w', sec = .9) {
    if (!ready()) return; const hot = col !== 'w', t = now() + .01, end = t + Math.max(.25, sec), o = ctx.createOscillator(), g = ctx.createGain(), am = ctx.createOscillator(), amg = ctx.createGain(), lp = ctx.createBiquadFilter();
    o.type = 'square'; o.frequency.value = hot ? 72 : 58; am.frequency.value = hot ? 34 : 26; amg.gain.value = .3; lp.type = 'lowpass'; lp.frequency.value = 900; am.connect(amg); amg.connect(g.gain);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.32, t + .02); g.gain.setValueAtTime(.32, end - .1); g.gain.exponentialRampToValueAtTime(.0001, end); amg.gain.setValueAtTime(.3, end - .1); amg.gain.linearRampToValueAtTime(0, end);
    o.connect(lp); lp.connect(g); g.connect(bus); o.start(t); am.start(t); o.stop(end + .05); am.stop(end + .05);
    if (hot) { tone('sawtooth', 880, 1320, t + .05, sec, .06); tone('sawtooth', 660, 990, t + .05, sec, .05); }
    if (col === 'rb') [1047, 1319, 1568, 2093, 2637].forEach((f, i) => tone('sine', f, f, t + i * .07, .7, .08));
  }
  // 無音の合図：鳴っている音を止め、sec 秒だけ何も鳴らさない（最強告知は止めない）
  function quiet(sec) { if (ctx) { hush(); duck(0, sec); } else { try { LySound.duck(0, sec); } catch (e) {} } }
  const se = (fn) => !!MAP[fn] && play(MAP[fn]);
  // 役物：動き出した時に呼ぶ。fall ミリ秒後の着地に k の山を合わせ、落ちる間は yk_shu を着地で終わるように重ねる
  function fall(k, ms) { if (!has(k)) return false; const f = ms / 1000; if (has('yk_shu')) { const r = Math.min(f, buf.yk_shu.len); if (r > .05) playTail('yk_shu', f - r, r); } return play(k, f); }
  function playTail(k, at, len) { if (!ready()) return; const s = buf[k], n = ctx.createBufferSource(), a = ctx.createGain(); n.buffer = s.b; a.gain.value = FILES[k][0]; n.connect(a); a.connect(bus); n.start(now() + Math.max(0, at - lag()), s.head + s.len - len); keep(k, n, a); }
  const unlock = () => { if (init() && ctx.state === 'suspended') ctx.resume(); };
  addEventListener('pointerdown', unlock, { passive: true }); addEventListener('keydown', unlock); document.addEventListener('visibilitychange', () => { if (document.hidden && ctx) hush(true); });
  if (typeof fetch === 'function') { if (document.readyState === 'complete') fetchAll(); else addEventListener('load', fetchAll, { once: true }); }
  return { se, play, lever, fall, hush, quiet, has, unlock, FILES, MAP };
})();
