// =========================================================================
// yaku.js（p0.38）: BULLET JUDGE の役物演出（シノン・ヘカートII・金ロゴ）。約7.5秒
//   ・見せ方だけ。抽選・出玉・当たり外れには関わらない（結果は受け取らない）
//   ・動かすのは画像の transform・opacity・filter・clip-path と screen 合成だけ。光や破片の形は描かない
//   ・時刻 t から全部の見た目を決める（draw）。コマが落ちても、音や着地とずれない
//   ・人物・銃・ロゴの絵が無い間は、同じ大きさの枠に名前を書いて動きと明暗を見せる。fx_* は無ければ出さない
//   Yaku.mount(箱) ／ Yaku.play({ rate, onStart, onImpact, onBeat, onCue }) → 終わったら解決 ／ Yaku.skip()＝ロゴまで飛ばす
//     onStart(who, fall)：動き出した時。fall ミリ秒後に着地（音の予約に使う） onImpact(who)：着地の瞬間。who＝gun・sinon・logo
//     onBeat(k)：明暗の切り替わり。k＝p（紫）・d（消灯）・r（赤） onCue(名前)：eye_g・eye_r・red・scope（スコープが落ちる）・lock・boom・wipe
// =========================================================================
'use strict';
const Yaku = (() => {
  // ---- 絵：[名前, 元の幅, 高さ, 色違い]。色違い（_p 紫・_m 白黒・_r 赤）が無ければ、元の絵に FILT をかけて代える ----
  const ART = { eyeG: ['ch_eye_g', 1170, 520], eyeR: ['ch_eye_r', 1170, 520], sinon: ['yk_sinon_gun', 1020, 760, 'pmr'], logo: ['lg_judge', 1080, 620, 'f'] };
  const FILT = { '': '', p: 'brightness(1.3) saturate(1.4)', m: 'grayscale(1) contrast(2.4) brightness(.2)', r: 'grayscale(1) contrast(1.7) brightness(1.05)', f: 'brightness(1.5)' };
  // ---- 時間（ミリ秒） ----
  const T = { eyeG: 0, eyeR: 420, red: 900, sinon: 1000, sinonF: 360, gun: 1380, gunF: 200, beat: 1900, w: 4340, wF: 280, scope: 4480, lock: 5060, boom: 5420, logo: 5740, logoF: 260, wipe: 7000, end: 7520 };
  // 明暗の並び。光る回数は1秒に3回未満に抑える（強い点滅は体調を崩す人がいるため）
  const BEATS = [['p', 420], ['d', 260], ['r', 420], ['d', 240], ['p', 340], ['d', 200], ['r', 340], ['d', 220]];
  // シノン役物（銃を構えた1枚の絵 yk_sinon_gun）の動き。BODY＝[上がる間, 撃った反動] の角度（増えるほど時計回り）、OVER＝止まる時に行き過ぎる角度
  //   AIM＝明るいビートごとの狙う角度。1発撃つたびに、次の獲物へ銃口を振る。最後の W は、左上に寄ってスコープと並ぶ時（index.html の .aimW と同じ大きさ・角度）
  //   GRIP＝軸にする手元、MUZ＝銃口、DIR＝絵の中で銃が向いている角度、PEEK＝左下にのぞく絵（yk_sinon_idle）が全身の絵のどこか [左, 幅, 下]。どれも絵に対する割合
  const BODY = [-16, -9], AIM = [13, -3, 24, 6], W = { deg: 20, w: [.66, .52], x: -.07, y: .1 }, OVER = 6, GRIP = [.24, .4434], MUZ = [.923, .676], DIR = 18, PEEK = [.053, .363, .353];
  let at = T.beat; const BEAT = BEATS.map(([k, ms], i) => { const b = { k, at, ms, i }; at += ms; return b; });
  const SHAKE = { gun: [[0, 9], [-6, -5], [5, 4], [-3, -2], [2, 1], [0, 0]], sinon: [[0, 16], [-11, -9], [9, 7], [-6, -5], [4, 3], [-2, -1], [0, 0]], logo: [[0, 20], [-13, -11], [11, 8], [-7, -6], [5, 4], [-3, -2], [1, 1], [0, 0]] }, SH_MS = 30;
  // 破片：緑の結晶の絵（fx_shards_green）を6つに割り、外へ飛ばす。[切り抜き, 横, 縦, 回転]
  const SHARDS = [['0 0,54% 0,43% 36%,0 30%', -85, -60, -40], ['54% 0,100% 0,100% 34%,43% 36%', 85, -62, 34], ['0 30%,43% 36%,49% 57%,0 68%', -110, 4, -26], ['43% 36%,100% 34%,100% 64%,49% 57%', 110, -2, 28], ['0 68%,49% 57%,57% 100%,0 100%', -78, 74, 38], ['49% 57%,100% 64%,100% 100%,57% 100%', 80, 76, -42]];

  const cl = (v) => Math.max(0, Math.min(1, v)), L = (a, b, t) => a + (b - a) * t, easeIn = (t) => t * t, out = (t) => 1 - (1 - t) ** 3;
  let box = null, el = {}, run = null, pos = null;      // pos＝シノンの、のぞいている所と構える所（build で画面の大きさから決める）
  const mk = (tag, cls, to) => { const e = document.createElement(tag); e.className = cls; to.appendChild(e); return e; };

  function mount(host) {
    box = host; box.innerHTML = '';
    el.sc = mk('div', 'ykSc', box); el.bg = mk('div', 'ykBg', box); el.bg2 = mk('div', 'ykBg', box); el.back = mk('div', 'ykFx', box);
    part('sinon');
    el.front = mk('div', 'ykFx', box);
    for (const k of ['eyeG', 'eyeR', 'logo']) part(k);
    el.top = mk('div', 'ykFx', box);
  }
  function part(k) { el[k] = mk('div', 'ykP yk-' + k, box); el[k].style.aspectRatio = ART[k][1] + '/' + ART[k][2]; }
  const fxi = (name, to) => { if (!FX.ok(name)) return null; const i = mk('img', 'ykI', to); i.src = FX.img(name); i.alt = ''; return i; };
  // 始める前に、読めている絵で中身を作り直す
  function build() {
    // 後ろの景色：前半は廃墟、ロゴの時は炎。どちらも絵をゆっくり寄せる
    el.sc.innerHTML = ''; [['town', 'bg_bob_y'], ['fire', FX.ok('fx_blast') ? 'fx_blast' : 'fx_lines_warm']].forEach(([k, n]) => { el[k] = FX.ok(n) ? mk('img', 'ykB', el.sc) : null; if (el[k]) { el[k].src = FX.img(n); el[k].alt = ''; } });
    const bw = box.clientWidth, bh = box.clientHeight, w = Math.min(bw * 1.08, bh), h = w * 760 / 1020, k0 = Math.min(bw * .29, bh * .26) / (PEEK[1] * w), g = [GRIP[0] * w, GRIP[1] * h], at = (left, top, k) => [left - g[0] * (1 - k), top - (bh - h) - g[1] * (1 - k), k]; el.sinon.style.width = w + 'px'; el.sinon.style.transformOrigin = `${GRIP[0] * 100}% ${GRIP[1] * 100}%`;
    // [横, 縦, 倍率]：p0＝のぞいている所（通常時の絵と顔が重なる）、p1＝真ん中、p2＝左上（スコープと並ぶ）
    pos = { w, h, bh, p0: at(-PEEK[0] * w * k0, bh - PEEK[2] * h * k0, k0), p1: at((bw - w) / 2, bh * .53 - h / 2, 1), p2: at(W.x * bw, W.y * bh, Math.min(W.w[0] * bw, W.w[1] * bh) / w) };
    for (const k in ART) {
      const [n, w, h, v = ''] = ART[k], p = el[k]; p.innerHTML = ''; p._v = {};
      const base = FX.ok(n) ? mk('img', '', p) : mk('div', 'ykPh', p);
      if (FX.ok(n)) { base.src = FX.img(n); base.alt = ''; } else if (k.startsWith('eye') && FX.ok('s_total')) { base.className = 'ykEye ' + k; base.style.backgroundImage = `url(${FX.img('s_total')})`; } else base.innerHTML = `<b>${n}.webp</b><small>${w}×${h}</small>`;
      p._v[''] = base; for (const c of v) if (FX.ok(n) && FX.ok(n + '_' + c)) { const i = mk('img', '', p); i.src = FX.img(n + '_' + c); i.alt = ''; p._v[c] = i; }
      p._k = null; look(p, '');
    }
    [el.back, el.front, el.top].forEach(e => { e.innerHTML = ''; });
    el.lines = fxi('fx_lines_warm', el.back); el.flP = fxi('fx_flare_purple', el.back); el.flR = fxi('fx_flare_red', el.back); el.boom = fxi('fx_boom_green', el.front); el.band = fxi('fx_band_red', el.front); el.beam = fxi('fx_beam_wipe', el.top);
    el.sh = FX.ok('fx_shards_green') ? SHARDS.map(([c]) => { const i = mk('i', 'ykS', el.front); i.style.backgroundImage = `url(${FX.img('fx_shards_green')})`; i.style.clipPath = `polygon(${c})`; return i; }) : [];
  }
  // 左上で構えたシノン（.aimW）の、銃口の先。液晶に対する % で返す。スコープはここに落とす
  function target() {
    const L = box.parentNode, bw = L.clientWidth || 1, bh = L.clientHeight || 1, w = Math.min(W.w[0] * bw, W.w[1] * bh), r = W.deg * Math.PI / 180, e = (W.deg + DIR) * Math.PI / 180, vx = (MUZ[0] - GRIP[0]) * w, vy = (MUZ[1] - GRIP[1]) * w * 760 / 1020;
    return [(W.x * bw + GRIP[0] * w + vx * Math.cos(r) - vy * Math.sin(r) + .29 * w * Math.cos(e)) / bw * 100, (W.y * bh + GRIP[1] * w * 760 / 1020 + vx * Math.sin(r) + vy * Math.cos(r) + .29 * w * Math.sin(e)) / bh * 100];
  }
  // 色違いの切り替え：専用の絵があればその絵だけを見せ、無ければ元の絵に filter
  function look(p, k) { if (p._k === k) return; p._k = k; const has = k && p._v[k]; for (const c in p._v) p._v[c].style.opacity = c === (has ? k : '') ? 1 : 0; p._v[''].style.filter = has ? '' : FILT[k]; }
  const show = (e, o, tf) => { if (!e) return; e.style.opacity = o; if (tf != null) e.style.transform = tf; };
  const shakeAt = (t, t0, a) => { const i = Math.floor((t - t0) / SH_MS); return i < 0 || i >= a.length ? [0, 0] : a[i]; };

  function draw(t) {
    const b = BEAT.find(x => t >= x.at && t < x.at + x.ms), k = b ? b.k : '', q = b ? (t - b.at) / b.ms : 0, inBoom = t >= T.boom;
    // 後ろ：景色の上に、単色を半分重ねて色を付ける。消灯は暗く沈めて影だけにする
    const fire = t >= T.boom + 120, z0 = 1.05 + .3 * cl(t / T.boom); show(el.town, fire ? 0 : 1, `scale(${z0})`); if (el.town) el.town.style.filter = `brightness(${t < T.red ? .35 : .6})`; const zf = (t - T.boom) / 2000; show(el.fire, fire ? 1 : 0, `scale(${1.15 + zf * .35}) rotate(${zf * 26}deg)`);
    el.bg.style.background = t >= T.red && t < T.red + 160 ? '#e01020' : '#05050a';
    // ① 目元：真ん中から上下に開き、少し寄る
    [['eyeG', T.eyeG, T.eyeR], ['eyeR', T.eyeR, T.red]].forEach(([n, a, z]) => { const u = cl((t - a) / 110), on = t >= a && t < z; show(el[n], on ? 1 : 0, `scale(${L(1.12, 1.02, out(cl((t - a) / (z - a))))})`); el[n].style.clipPath = `inset(${50 - 50 * u}% 0)`; });
    // ② 左下にのぞいていたシノンが、銃を持って真ん中へ飛び出す ③ 銃口を右下へ振って構え、撃つたびに跳ね上がり、次の獲物へ狙いを変える ④ 左上へ寄り、銃口の先にスコープが落ちる ⑤ 撃って手前へ抜ける
    const s = cl((t - T.sinon) / T.sinonF) ** 1.5, g = easeIn(cl((t - T.gun) / T.gunF)), kick = k === 'd' ? (1 - q) ** 2 : 0, u = out(cl((t - T.w) / T.wF)), go = easeIn(cl((t - T.boom) / 260)), al = t < T.boom ? 1 : 1 - go;
    const w0 = t - T.gun - T.gunF, over = w0 > 0 && w0 < 320 ? OVER * Math.sin(w0 / 320 * Math.PI * 2) * (1 - w0 / 320) : 0, n = b ? b.i >> 1 : t < T.beat ? 0 : AIM.length - 1, nx = n + 1 < AIM.length ? AIM[n + 1] : W.deg;
    const aim = k === 'd' ? L(AIM[n], nx, out(q)) : t >= T.w ? W.deg : AIM[n], deg = t < T.beat ? L(BODY[0] * s, AIM[0], g) + over : aim + kick * BODY[1], P = pos.p0.map((v, i) => L(L(v, pos.p1[i], s), pos.p2[i], u));
    const sc = P[2] + (k && k !== 'd' ? .04 * (1 - q) : 0) + go * .8, dx = P[0] - kick * 9, dy = P[1] - kick * 6;
    show(el.sinon, t >= T.red ? al : 0, `translate(${dx}px,${dy}px) rotate(${deg}deg) scale(${sc})`);
    // 銃口の今の場所。ここを中心に、背景の色と光が丸く広がり、撃つと銃口へ縮む
    const ra = deg * Math.PI / 180, vx = (MUZ[0] - GRIP[0]) * pos.w * sc, vy = (MUZ[1] - GRIP[1]) * pos.h * sc, mx = GRIP[0] * pos.w + dx + vx * Math.cos(ra) - vy * Math.sin(ra), my = pos.bh - pos.h + GRIP[1] * pos.h + dy + vx * Math.sin(ra) + vy * Math.cos(ra);
    const R = k === 'd' ? 1 - out(cl(q * 2)) : b ? out(cl(q * 2.4)) : 0, clip = `circle(${(R * pos.bh * 1.5).toFixed(1)}px at ${mx.toFixed(1)}px ${my.toFixed(1)}px)`, hue = k === 'd' ? BEAT[b.i - 1].k : k;
    el.bg2.style.background = hue === 'p' ? '#5a21a0' : '#a01020'; el.bg2.style.opacity = b ? .72 : 0; el.bg2.style.clipPath = clip; if (el.lines) { el.lines.style.clipPath = clip; el.lines.style.transformOrigin = `${mx}px ${my}px`; }
    const c = k === 'd' ? 'm' : k; look(el.sinon, c);
    // ③ 光の絵：明るいビートの頭で強く、終わりへ弱める
    const lit = 1 - q * .55; show(el.lines, k === 'p' ? lit : 0, `scale(${1 + q * .15})`); show(el.flP, k === 'p' ? lit : 0, `scale(${L(.8, 1.25, out(q))})`); show(el.flR, k === 'r' ? lit : 0, `scale(${L(.8, 1.25, out(q))})`); show(el.band, k === 'r' ? lit : 0, `scaleX(${L(1.5, 1, out(cl(q * 3)))})`);
    // ④ 爆散と破片
    const bo = cl((t - T.boom) / 620), t2 = T.logo + T.logoF, sh = cl(t < t2 ? (t - T.boom) / 900 : (t - t2) / 1100); show(el.boom, inBoom && bo < 1 ? 1 - bo ** 2 : 0, `scale(${L(.35, 1.7, out(bo))})`);
    el.sh.forEach((e, i) => { const [, x, y, r] = SHARDS[i], o = out(sh); show(e, inBoom && sh < 1 ? 1 - sh ** 3 : 0, `translate(${x * o}%,${y * o + 22 * sh * sh}%) rotate(${r * o}deg) scale(${1 + .5 * o})`); });
    // ⑤ ロゴ：手前から叩きつける。着地の直後だけ光らせる
    const l = easeIn(cl((t - T.logo) / T.logoF)), hit = t - T.logo - T.logoF; show(el.logo, t >= T.logo && t < T.wipe + 260 ? cl((t - T.logo) / 60) : 0, `scale(${L(3.4, 1, l) + (hit > 0 ? .03 * cl(hit / 1200) : 0)})`); look(el.logo, hit >= 0 && hit < 180 ? 'f' : '');
    // ⑥ ビームが横切る。通り過ぎる時に、下の場面へ切り替える
    el.sc.style.opacity = t >= (T.wipe + T.end) / 2 ? 0 : 1; const w = (t - T.wipe) / (T.end - T.wipe); show(el.beam, w >= 0 ? 1 : 0, `translate(${L(-115, 115, cl(w))}%,${L(24, -24, cl(w))}%)`); el.bg.style.opacity = w >= .5 || fire ? 0 : t >= T.red && t < T.red + 160 ? 1 : .5;
    let x = 0, y = 0; [['gun', T.gun + T.gunF], ['sinon', T.sinon + T.sinonF], ['logo', T.logo + T.logoF]].forEach(([n, a]) => { const v = shakeAt(t, a, SHAKE[n]); x += v[0]; y += v[1]; }); box.style.transform = x || y ? `translate(${x}px,${y}px)` : '';
  }

  // rate＝早送りの倍率
  function play(o = {}) {
    if (!box || run) return Promise.resolve();
    const rate = o.rate || 1, call = (f, ...a) => { try { if (o[f]) o[f](...a); } catch (e) {} };
    const q = [[T.eyeG, 'onCue', 'eye_g'], [T.eyeR, 'onCue', 'eye_r'], [T.red, 'onCue', 'red'], ...['gun', 'sinon', 'logo'].flatMap(n => [[T[n], 'onStart', n, T[n + 'F'] / rate], [T[n] + T[n + 'F'], 'onImpact', n]]), ...BEAT.map(b => [b.at, 'onBeat', b.k]), [T.scope, 'onCue', 'scope'], [T.lock, 'onCue', 'lock'], [T.boom, 'onCue', 'boom'], [T.wipe, 'onCue', 'wipe']].sort((a, b) => a[0] - b[0]);
    box.classList.add('on'); build();      // 大きさを測るので、先に表示する
    return new Promise((res) => {
      let t0 = performance.now(), i = 0;
      const jump = (t) => { t0 = performance.now() - t / rate; while (i < q.length && q[i][0] < t) i++; };      // 飛ばした所の合図は鳴らさない
      const step = () => {
        const t = Math.min(T.end, (performance.now() - t0) * rate); while (i < q.length && q[i][0] <= t) call(...q[i++].slice(1));
        draw(t); if (t < T.end) return requestAnimationFrame(step); box.classList.remove('on'); box.style.transform = ''; run = null; res();
      };
      run = { skip() { if ((performance.now() - t0) * rate < T.logo) { Scope.clear(); jump(T.logo); } } };
      if (matchMedia('(prefers-reduced-motion:reduce)').matches) jump(T.logo);      // 「動きを減らす」設定の人には、点滅を見せずロゴから
      step();
    });
  }
  return { mount, play, target, skip() { if (run) run.skip(); }, get busy() { return !!run; }, T, BEAT, ART };
})();
