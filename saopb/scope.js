// =========================================================================
// scope.js（p0.33）: 右側の役物「スコープ」。上から降りて画面の上を動き、中の弾が回る。照準を合わせて撃つと、弾が画面に刺さる
//   ・見せ方だけ。動く道は vrnd（抽選と別の乱数）で選び、結果は fire(当たり) を呼ぶ時まで受け取らない
//   ・動かすのは画像の transform・opacity だけ。絵（ui_scope・ui_bullet_gold・ui_bullet_f）が無ければ何もしない
//   ふだんは液晶の上にしまってあり、下のふちだけ見える（#stow）。落ちたら信頼度アップ、LT の当たりのあとに落ちたら1500個
//   Scope.on([x,y]) 降りる ／ roam(ms, [最後のx,y]) 画面の上を動く ／ kick() 弾を速く回す ／ lock() 弾がこちらを向く ／ fire(刺すか) 撃つ ／ off() 上へ戻る ／ clear() すぐ消す
//   場所は、輪の中心を液晶に対する % で書く
// =========================================================================
'use strict';
const Scope = (() => {
  const NEED = ['ui_scope', 'ui_bullet_gold', 'ui_bullet_f'], HOME = [50, 42], TOP = -40, SPIN = 620;      // SPIN＝弾が1回転する長さ
  const AREA = [[34, 62], [26, 50]];                                                                    // 動き回る範囲 [左, 右] と [上, 下]
  let e = null, at = HOME, spin = null, idle = null;
  const box = () => $('scope'), ms = (t) => t / speed(), calm = matchMedia('(prefers-reduced-motion:reduce)');
  const tf = ([x, y]) => `translate(${x}cqw,${y}cqh)`;
  const pick = (a) => a[0] + vrnd() * (a[1] - a[0]);
  function go(to, t, ease = 'cubic-bezier(.5,0,.3,1)') { const from = tf(at); at = to; if (idle) idle.cancel(); idle = null; return e.animate([{ transform: from }, { transform: tf(to) }], { duration: ms(calm.matches ? 1 : t), easing: ease, fill: 'both' }); }
  function on(to = HOME) {
    clear(); if (!NEED.every(FX.ok)) return false;
    box().innerHTML = `<div class="sco"><img class="ring" src="${FX.img('ui_scope')}" alt=""><i class="bv"><img src="${FX.img('ui_bullet_gold')}" alt=""></i><img class="bf" src="${FX.img('ui_bullet_f')}" alt=""></div>`;
    e = box().firstChild; at = [to[0], TOP]; go(to, 300, 'cubic-bezier(.2,1.35,.5,1)'); SX('cut', 'slash');
    if (!calm.matches) spin = e.querySelector('.bv').animate([{ transform: 'rotate(0)' }, { transform: 'rotate(360deg)' }], { duration: ms(SPIN), iterations: Infinity });
    return true;
  }
  // 獲物をさがすように、2か所をまわってから最後の場所で止まる。最後の場所を決めなければ、それもくじ
  async function roam(t, last) {
    const me = e; if (!me) return wait(t); await wait(t * .3);
    for (const p of [[pick(AREA[0]), pick(AREA[1])], last || [pick(AREA[0]), pick(AREA[1])]]) { if (e !== me) return; go(p, t * .27); await wait(t * .35); }
    if (e === me && !calm.matches) idle = e.animate([{ transform: tf(at) }, { transform: `${tf(at)} translate(1.2cqw,-.8cqh)` }, { transform: `${tf(at)} translate(-1cqw,.6cqh)` }, { transform: tf(at) }], { duration: ms(1700), iterations: Infinity });
  }
  const kick = () => { if (spin) spin.playbackRate = Math.min(4, spin.playbackRate + .35); };
  function lock() { if (!e || e.classList.contains('lock')) return; e.classList.add('lock'); if (spin) spin.playbackRate = 3; SX('reload', 'tick'); }
  // 撃つ。輪が跳ねて上へ戻り、その場所に弾が刺さって（hit）しばらく残る
  function fire(hit) {
    if (!e) return; const me = e, [x, y] = at; me.classList.add('shotS'); go([x, TOP], 260, 'cubic-bezier(.6,-.4,.9,.6)').onfinish = () => me.remove(); e = null; spin = null; if (!hit) return;
    const d = document.createElement('div'); d.className = 'stab'; d.style.left = x + 'cqw'; d.style.top = y + 'cqh'; d.innerHTML = `${FX.ok('fx_glass') ? `<img class="gl" src="${FX.img('fx_glass')}" alt="">` : ''}<img class="bu" src="${FX.img('ui_bullet_f')}" alt="">`; box().appendChild(d); SX('slam', 'gashan');
    setTimeout(() => d.classList.add('end'), ms(850)); setTimeout(() => d.remove(), ms(1100));
  }
  function off() { if (!e) return; const me = e; go([at[0], TOP], 260, 'ease-in').onfinish = () => me.remove(); e = null; spin = null; }
  // しまってある所の絵。rattle＝落ちそうに揺れる、slam＝落ちてきてそのまま撃つ
  const hold = () => { if (e) e.getAnimations({ subtree: true }).forEach(a => { if (a !== spin) a.finish(); }); if (spin) spin.pause(); };      // 位置調整用に止める
  const ready = () => NEED.every(FX.ok);
  function stow() { if (ready() && !$('stow').firstChild) $('stow').innerHTML = `<img class="ring" src="${FX.img('ui_scope')}" alt="">`; }
  function rattle(t) { const r = $('stow').firstChild; if (!r || calm.matches) return; r.animate([0, 7, 2, 9, 3, 11, 4, 6, 0].map((y, i) => ({ transform: `translate(${i % 2 ? 1 : -1}cqw,${y}cqh)` })), { duration: ms(t), easing: 'ease-in-out' }); }
  async function slam(to) { if (!on(to)) return false; flash('soft'); FX.shake($('cab'), 10, 320); await wait(420); lock(); await wait(380); S('shot'); fire(true); return true; }
  function clear() { box().innerHTML = ''; e = spin = idle = null; }
  return { on, hold, roam, kick, lock, fire, off, clear, ready, stow, rattle, slam, NEED, get at() { return at; } };
})();
