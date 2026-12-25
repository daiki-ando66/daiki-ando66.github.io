// =========================================================================
// yaku.js（g1.0）: 役物（金木の顔・胴体・手）
//   ・胴体が親。顔は首の受け口 S、手は袖の玉 W に、いつもつながる（どれも 913×1088 の画像の座標）
//   ・通常時は「寝そべった胴体」（関節の無い絵・枠の下）を出し、関節つきの胴体は隠す
//   ・Yaku.drop('all')：手が真下にガシャーンと落ち、胴体と顔もついてきて起き上がる
//   ・Yaku.drop('hand')：手だけ落ちる（顔と胴体はそのまま）
//   ・Yaku.rise()：通常時の位置に戻る
//   ・見せ方だけ。抽選・出玉には関わらない
// =========================================================================
'use strict';
const Yaku = (() => {
  const IW = 913, IH = 1088;
  const S = { x: 400, y: 420 }, W = { x: 680, y: 760 };   // 胴体の上の関節（首・袖の玉）
  const H = { x: 420, y: 480 };                          // 顔の画像の中で首につながる点
  const J = { x: 470, y: 250 };                          // 手の画像の中で袖につながる点
  const HAND_ROT = 4;                                    // 手の向き（画面に対して）。落ちる間も変えない＝真下に落ちる
  // wx,wy：袖の玉の画面上の位置　r：胴体の傾き　s：胴体の大きさ　fx：胴体の左右反転（-1＝うつ伏せ）
  // ha：顔の角度（画面に対して）　hk：顔の大きさ（胴体に対して）　k：手の大きさ（画面に対して）
  const UP = { rest: 1, rr: 0, wx: 600, wy: 225, r: -130, s: .62, fx: -1, ha: -40, hk: .80, k: .48 };
  const DROP = { rest: 0, rr: 30, wx: 555, wy: 640, r: -30, s: .58, fx: 1, ha: 0, hk: .88, k: .62 };
  const HAND_ONLY = { x: 575, y: 640, k: .62 };
  const BR = { x: -120, y: 90, sc: 1.1 };
  const NR = { x: 427, y: 75 };                          // 寝そべった胴体の絵の首の輪
  let OFF = null;                                        // 通常時の首の位置と、寝そべった胴体の首の輪のずれ（最初に一度だけ測る）                // 寝そべった胴体（1119×896 の絵）の置き場所
  const FALL = 220;                                      // 玉が入ってから着地まで（ms）
  const SHAKE = [[0, 9], [-6, -5], [5, 4], [-3, -2], [2, 1], [0, 0]];   // 着地の揺れ（画面の px）

  let el = {}, state = 'up', cur = Object.assign({}, UP), handQ = null, busy = null;
  const L = (a, b, t) => a + (b - a) * t, cl = (t) => Math.max(0, Math.min(1, t));
  const px = (x, y) => `translate(${x / IW * 100}%,${y / IH * 100}%)`;
  function place(e, P, Q, deg, k, f) { e.style.transform = `${px(Q.x, Q.y)} rotate(${deg}deg) scale(${k * (f || 1)},${k}) ${px(-P.x, -P.y)}`; }

  function mount(cab) {
    const mk = (tag, cls, src) => { const e = document.createElement(tag); if (cls) e.className = cls; if (src) { e.src = src; e.alt = ''; e.draggable = false; } return e; };
    el.rest = mk('img', 'ykRest', 'img/yaku_body_rest.webp');
    el.box = mk('div', 'ykBox');
    el.body = mk('img', 'ykPart', 'img/yaku_body.webp');
    el.head = mk('img', 'ykPart', 'img/yaku_head.webp');
    el.hand = mk('img', 'ykPart ykHand', 'img/yaku_hand.webp');
    el.eye = mk('div', 'ykPart ykEye');                    // 赫眼：顔の画像の目（374,405）に重ねる赤い光
    el.box.append(el.body, el.head, el.eye, el.hand);
    // 寝そべった胴体は枠の下、関節つきの役物は枠の上
    const frame = cab.querySelector('.cabFrame');
    cab.insertBefore(el.rest, frame);
    cab.appendChild(el.box);
    apply(UP);
  }
  function apply(p, hq) {
    const a = p.r * Math.PI / 180, c = Math.cos(a), sn = Math.sin(a), dx = (W.x - S.x) * p.fx, dy = W.y - S.y;
    const Sw = { x: p.wx - p.s * (c * dx - sn * dy), y: p.wy - p.s * (sn * dx + c * dy) };   // 袖の玉が (wx,wy) に来るように首を置く
    place(el.body, S, Sw, p.r, p.s, p.fx);
    place(el.head, H, Sw, p.ha, p.s * p.hk, 1);
    place(el.eye, H, Sw, p.ha, p.s * p.hk, 1);
    place(el.hand, J, hq || { x: p.wx, y: p.wy }, HAND_ROT, p.k, 1);
    // 胴体は通常時の絵（寝そべった胴体）のまま。首について一緒に動く＝落ちても服が変わらない
    if (!OFF) OFF = { x: BR.x + BR.sc * NR.x - Sw.x, y: BR.y + BR.sc * NR.y - Sw.y };
    el.body.style.opacity = 0;
    el.rest.style.opacity = 1;
    const rx = Sw.x + OFF.x, ry = Sw.y + OFF.y;
    el.rest.style.transform = `translate(${rx / 1119 * 100}%,${ry / 896 * 100}%) rotate(${p.rr || 0}deg) scale(${BR.sc}) translate(${-NR.x / 1119 * 100}%,${-NR.y / 896 * 100}%)`;
    cur = Object.assign({}, p); handQ = hq || null;
  }
  // 落ちる途中のポーズ（ms は玉が入ってから）
  function poseAll(ms, F) {
    const t = cl(ms / F), g = t * t, tb = cl((ms - 30) / (F - 30)), gb = tb * tb, o = {};
    for (const k in UP) o[k] = L(UP[k], DROP[k], (k === 'wx' || k === 'wy' || k === 'k') ? g : gb);
    if (Math.abs(o.fx) < .06) o.fx = .06 * Math.sign(o.fx || 1);
    o.rest = ms < 50 ? 1 : 0;              // 動き出しで関節つきの胴体に入れ替える
    return o;
  }
  function poseHand(ms) {
    const g = cl(ms / FALL) ** 2, p = Object.assign({}, UP);
    p.k = L(UP.k, HAND_ONLY.k, g);
    return [p, { x: L(UP.wx, HAND_ONLY.x, g), y: L(UP.wy, HAND_ONLY.y, g) }];
  }
  const shakeAt = (ms, F) => { const i = Math.floor((ms - F) / 16); return (ms < F || i >= SHAKE.length) ? [0, 0] : SHAKE[i]; };

  // 落とす。onImpact は着地の瞬間に呼ぶ（音・光・液晶の揺れ）。着地の揺れが収まったら解決
  //   onStart(fall)：動き出す時に呼ぶ（着地に合わせる音の予約）　F：着地までの時間（全部落下だけ変えられる）
  function drop(mode, onImpact, onStart, F = FALL) {
    if (mode === 'hand') F = FALL;
    if (state !== 'up') return Promise.resolve();
    state = mode;
    return new Promise((res) => {
      const t0 = performance.now(); let hit = false; try { onStart && onStart(F); } catch (e) {}
      const toImg = () => IW / (el.box.clientWidth || 1);
      const step = () => {
        const ms = performance.now() - t0;
        const [sx, sy] = shakeAt(ms, F);
        if (mode === 'hand') {
          const [p, q] = poseHand(Math.min(ms, FALL)); q.x += sx * toImg(); q.y += sy * toImg(); apply(p, q);
          el.box.style.transform = '';
        } else {
          apply(poseAll(Math.min(ms, F), F));
          el.box.style.transform = `translate(${sx}px,${sy}px)`;
        }
        if (!hit && ms >= F) { hit = true; try { onImpact && onImpact(); } catch (e) {} }
        if (ms < F + SHAKE.length * 16 + 10) requestAnimationFrame(step); else { el.box.style.transform = ''; res(); }
      };
      requestAnimationFrame(step);
    });
  }
  // 元の位置に戻す（ゆっくり上がる）
  function rise(ms = 520) {
    if (state === 'up') return Promise.resolve();
    const from = Object.assign({}, cur), fromQ = handQ ? Object.assign({}, handQ) : null, mode = state;
    return new Promise((res) => {
      const t0 = performance.now();
      const step = () => {
        const t = cl((performance.now() - t0) / ms), e = 1 - (1 - t) ** 3;
        if (mode === 'hand') {
          const p = Object.assign({}, UP); p.k = L(from.k, UP.k, e);
          apply(p, { x: L(fromQ.x, UP.wx, e), y: L(fromQ.y, UP.wy, e) });
        } else {
          const o = {}; for (const k in UP) o[k] = L(from[k], UP[k], e);
          if (Math.abs(o.fx) < .06) o.fx = .06 * Math.sign(o.fx || 1);
          o.rest = t >= 1 ? 1 : 0; apply(o);
        }
        if (t < 1) requestAnimationFrame(step); else { apply(UP); state = 'up'; res(); }
      };
      requestAnimationFrame(step);
    });
  }
  // 赫眼が光る（ms だけ。0 で消す）
  function eye(ms = 900) { el.eye.classList.remove('on'); void el.eye.offsetWidth; if (ms > 0) { el.eye.classList.add('on'); clearTimeout(eye.t); eye.t = setTimeout(() => el.eye.classList.remove('on'), ms); } }
  // 金属音の時：役物ごと小さく揺れる（落ちない）
  function jolt() {
    const t0 = performance.now(), seq = [[0, 4], [-3, -2], [2, 1], [-1, 0], [0, 0]];
    const step = () => { const i = Math.floor((performance.now() - t0) / 40); if (i >= seq.length) { el.box.style.transform = ''; return; } el.box.style.transform = `translate(${seq[i][0]}px,${seq[i][1]}px)`; requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }
  // 弱落下：手が少しだけ下がって戻る（ガコッ）
  function twitch(down = 70, ms = 320) {
    if (state !== 'up') return Promise.resolve();
    return new Promise((res) => {
      const t0 = performance.now();
      const step = () => {
        const t = cl((performance.now() - t0) / ms), y = t < .3 ? (t / .3) ** 2 : 1 - ((t - .3) / .7) ** .6;
        apply(UP, { x: UP.wx, y: UP.wy + down * y });
        if (t < 1) requestAnimationFrame(step); else { apply(UP); res(); }
      };
      requestAnimationFrame(step);
    });
  }
  // 手の光の色（null で消す）。画像は増やさず、色をかける
  const TINT = {
    red: 'sepia(1) saturate(9) hue-rotate(-50deg) brightness(.95) drop-shadow(0 0 10px #ff2a2a)',
    orange: 'sepia(1) saturate(8) hue-rotate(-28deg) brightness(1) drop-shadow(0 0 10px #ff6a1a)',
    green: 'sepia(1) saturate(4) hue-rotate(70deg) brightness(1.05) drop-shadow(0 0 10px #2bff7a)',
    blue: 'sepia(1) saturate(4) hue-rotate(170deg) brightness(1.05) drop-shadow(0 0 10px #3aa0ff)',
    pink: 'sepia(1) saturate(5) hue-rotate(-75deg) brightness(1.1) drop-shadow(0 0 10px #ff3ad0)',
    rb: 'saturate(1.4) drop-shadow(0 0 12px #fff)'
  };
  function tint(c) { el.hand.style.filter = c ? (TINT[c] || '') : ''; el.hand.classList.toggle('rb', c === 'rb'); }
  return { mount, drop, rise, tint, jolt, twitch, eye, get state() { return state; }, FALL };
})();
