// =========================================================================
// editor.js（p0.7）: 演出エディタ。場面を選び、素材を重ねて、位置・動き・時間を数字で決める
//   ・再生は fx.js。素材と演出は、このブラウザの中だけに残る（変えるたびに自動で保存）
//   ・動きの型（MOVES）と見本（SAMPLE）の数字は、変えて使うための出発点
// =========================================================================
'use strict';
const $ = (id) => document.getElementById(id), esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7), clone = (o) => JSON.parse(JSON.stringify(o));
const MS = { r: 1.9, y: 1.3 }, DEF = { b_judge: 1.5, b_win: 1.7, b_lose: 1.7, b_epi: .9, b_bob: .9, b_phantom: .9, b_big: .9, b_small: .5, s_aim: .7, s_hit: .7, s_miss: .7, s_revive: 1.2, x_ok: 1.5, x_reach: .7, x_push: 3, x_rush: 1.5 };
const SLOTS = [
  ['重ねる演出（役物など）', [['x_reach', 'リーチになった時'], ['x_push', 'PUSHを待つ間'], ['x_ok', '当たった時'], ['x_rush', 'LTに入る時']]],
  ...[['背景', 'st'], ['予告', 'y'], ['リーチ', 'r'], ['当たり', 'b'], ['LTの1発', 's'], ['リザルト', 'e']].map(([n, k]) => [n, ART.filter(a => a.id.split('_')[0] === k).map(a => [a.id, a.name])])
];
const slotName = (id) => { for (const [, l] of SLOTS) for (const [k, n] of l) if (k === id) return n; return id; };
const len0 = (id) => id.startsWith('st_') ? 4 : id.startsWith('e_') ? 3 : DEF[id] || MS[id[0]] || 1.3;

// 動きの型。押すと、その値が入る（あとは数字で直す）
const MOVES = {
  落ちてくる: { fx: 0, fy: -90, fr: 0, fs: 1, fo: 1, tin: .22, ease: 'mech', bounce: .08, settle: .35 }, 横から出る: { fx: 100, fy: 0, fr: 0, fs: 1, fo: 1, tin: .2, ease: 'mech', bounce: .06, settle: .3 },
  振り下ろす: { fx: 0, fy: 0, fr: -75, fs: 1, fo: 1, tin: .22, ease: 'mech', bounce: .12, settle: .4 }, 飛び出す: { fx: 0, fy: 0, fr: 0, fs: .1, fo: 0, tin: .2, ease: 'spring', bounce: .15, settle: .3 },
  迫ってくる: { fx: 0, fy: 0, fr: 0, fs: 2.6, fo: 0, tin: .18, ease: 'mech', bounce: .05, settle: .2 }, 回って出る: { fx: 0, fy: 0, fr: -360, fs: .2, fo: 0, tin: .35, ease: 'out', bounce: 0, settle: 0 },
  ふわっと: { fx: 0, fy: 4, fr: 0, fs: 1, fo: 0, tin: .3, ease: 'out', bounce: 0, settle: 0 }, 最初から: { fx: 0, fy: 0, fr: 0, fs: 1, fo: 1, tin: 0, ease: 'linear', bounce: 0, settle: 0 }
};
const layer = (o) => Object.assign(clone(FX.LAYER), { id: uid() }, o);
// 見本：板が落ちて、腕が振り下ろされ、ランプが点滅する。素材を差し替えて使う
function sample(t) {
  const a = layer({ name: '板', asset: '@plate', x: 50, y: 26, w: 62, t0: t, shadow: 3, ...MOVES.落ちてくる }), b = layer({ name: '腕', asset: '@arm', x: 30, y: 30, w: 52, r: 22, px: 12, py: 50, parent: a.id, t0: t + .22, shadow: 3, ...MOVES.振り下ろす });
  const c = layer({ name: 'ランプ', asset: '@lamp', lit: '@lampOn', x: 72, y: 47, w: 15, parent: b.id, t0: t + .22, litT: t + .5, litP: .4, glow: 5, glowC: '#ff5a3c', ...MOVES.最初から });
  return { layers: [a, b, c], cues: [{ ...FX.CUE, t: t + .22, type: 'shake', d: .25, v: 1 }, { ...FX.CUE, t: t + .22, type: 'vib', d: .06 }, { ...FX.CUE, t: t + .44, type: 'flash', d: .25, v: .6 }, { ...FX.CUE, t: t + .44, type: 'sound', se: 'gashan' }] };
}

let slot = 'x_reach', sc = null, sel = null, tab = 'lay', mode = 'rest', pl = null, past = [], saveT = 0, open = { 位置と大きさ: 1, 出方: 1 };
const cur = () => sc.layers.find(l => l.id === sel);
function toast(t) { const e = $('toast'); e.textContent = t; e.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => e.hidden = true, 2600); }
const fail = (e) => toast(e && e.name === 'QuotaExceededError' ? 'スマホの空きが足りず、保存できませんでした' : '保存できませんでした：' + (e && e.message || e));
let pend = null;
function flush() { clearTimeout(saveT); if (!pend) return Promise.resolve(); const { k, v } = pend; pend = null; FX.scenes[k] = v; return FX.tx('scenes', 'readwrite', s => s.put(clone(v), k)).catch(fail); }
function save() { FX.scenes[slot] = sc; pend = { k: slot, v: sc }; clearTimeout(saveT); saveT = setTimeout(flush, 300); }
let markT = 0, markK = '';
function mark(k) { if (k && k === markK && Date.now() - markT < 900) { markT = Date.now(); return; } markK = k || ''; markT = Date.now(); past.push(JSON.stringify(sc)); if (past.length > 60) past.shift(); $('undo').disabled = false; }

// ---- 液晶 ----
const restT = (L) => Math.min(L.t0 + L.tin + L.settle, L.t1 ? L.t1 - (L.out === 'cut' ? 0 : L.tout) - .001 : 1e9), clock = () => { $('time').textContent = pl.t.toFixed(2) + '秒'; $('seek').value = pl.t; };
function mount(t) {
  if (pl) pl.stop(); $('lcd').innerHTML = ''; pl = FX.create(sc, $('lcd'), { ghost: tab === 'lay' ? sel : null, onTime: clock, onEnd: () => { pl.stop(); playBtn(); } });
  if (!sc.layers.length && !sc.cues.length) $('lcd').insertAdjacentHTML('beforeend', '<div class="hint">まだ空です。空のままの場面は、台では仮の枠が出ます</div>');
  $('seek').max = Math.max(.1, sc.dur); pl.seek(Math.min(t || 0, sc.dur)); clock(); playBtn();
}
const playBtn = () => $('play').textContent = pl.playing ? '止める' : '再生';
function touch(rebuild) { save(); if (pl.playing) { pl.stop(); playBtn(); } $('seek').max = Math.max(.1, sc.dur); if (rebuild) mount(pl.t); else pl.render(); clock(); }
const look = () => { const L = cur(); if (L && !pl.playing) { pl.seek(mode === 'from' ? L.t0 : Math.max(0, restT(L))); clock(); } };
function select(id) { sel = id; pl.opt.ghost = id; look(); pl.render(); draw(); }
async function go(id) { await flush(); slot = id; sc = FX.scenes[id] ? clone(FX.scenes[id]) : Object.assign(FX.SCENE(), { dur: len0(id), loop: id.startsWith('st_') || id === 'x_push' }); sel = sc.layers.length ? sc.layers[sc.layers.length - 1].id : null; past = []; $('undo').disabled = true; mode = 'rest'; $('slot').value = id; mount(0); look(); draw(); }

// 液晶の上で動かす：1本指で移動、2本指で大きさと向き
{ const lcd = $('lcd'), P = new Map(); let base = null; const two = () => { const [a, b] = [...P.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y), a: Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI }; };
  const begin = () => { const L = cur(); base = L && { L: clone(L), at: new Map([...P].map(([k, v]) => [k, { ...v }])), two: P.size > 1 && two() }; };
  lcd.onpointerdown = (e) => { if (tab !== 'lay' || !cur()) return; if (pl.playing) { pl.stop(); playBtn(); } lcd.setPointerCapture(e.pointerId); P.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (P.size === 1) { look(); mark(); } if (P.size < 3) begin(); };
  lcd.onpointermove = (e) => {
    const L = cur(); if (!P.has(e.pointerId) || !base || !L) return; P.set(e.pointerId, { x: e.clientX, y: e.clientY }); const b = base.L, from = mode === 'from', r1 = (v) => Math.round(v * 10) / 10;
    let dx = 0, dy = 0; P.forEach((v, k) => { const o = base.at.get(k); if (o) { dx += (v.x - o.x) / P.size; dy += (v.y - o.y) / P.size; } }); dx *= 100 / lcd.clientWidth; dy *= 100 / lcd.clientHeight;
    if (from) { L.fx = r1(b.fx + dx); L.fy = r1(b.fy + dy); } else { L.x = r1(b.x + dx); L.y = r1(b.y + dy); }
    if (P.size === 2 && base.two) { const n = two(), k = n.d / Math.max(20, base.two.d); let a = n.a - base.two.a; a = ((a + 540) % 360) - 180; if (from) { L.fs = Math.max(0, r1(b.fs * k)); L.fr = r1(b.fr + a); } else { L.w = Math.max(1, r1(b.w * k)); L.r = r1(b.r + a); } }
    touch(); sync();
  };
  const end = (e) => { if (!P.delete(e.pointerId)) return; if (P.size) begin(); else base = null; }; lcd.onpointerup = end; lcd.onpointercancel = end;
}

// ---- 数字の欄 ----
const F = {
  位置と大きさ: [['x', '横の位置', -50, 150, .5, '%'], ['y', '縦の位置', -50, 150, .5, '%'], ['w', '大きさ', 1, 300, .5, '%'], ['r', '向き', -180, 180, 1, '度'], ['op', '濃さ', 0, 1, .05, ''], ['px', '軸の横', 0, 100, 1, '%'], ['py', '軸の縦', 0, 100, 1, '%'], ['flip', '左右を反転'], ['parent', '一緒に動く相手', 'layer']],
  出方: [['t0', '出る時刻', 0, 10, .01, '秒'], ['tin', '出るまで', 0, 3, .01, '秒'], ['ease', '動きのくせ', { mech: '当たって跳ね返る', spring: '行きすぎて戻る', out: 'なめらかに止まる', linear: '同じ速さ' }], ['bounce', '跳ね返りの強さ', 0, .6, .01, ''], ['settle', '揺れが止まるまで', 0, 2, .01, '秒'], ['fx', '出る前：横のずれ', -200, 200, 1, '%'], ['fy', '出る前：縦のずれ', -200, 200, 1, '%'], ['fr', '出る前：向き', -720, 720, 1, '度'], ['fs', '出る前：大きさ', 0, 5, .05, '倍'], ['fo', '出る前：濃さ', 0, 1, .05, '']],
  光と影: [['lit', '光った時の画像', 'image'], ['litT', '光り始め', 0, 10, .01, '秒'], ['litP', '点滅の間隔（0は点灯）', 0, 2, .05, '秒'], ['glow', '光の強さ', 0, 20, .5, ''], ['glowC', '光の色', 'color'], ['shadow', '影の深さ', 0, 10, .5, '']],
  止まったあとの動き: [['loop', '動き', { none: 'なし', shake: '震える', pulse: '大きさが脈打つ', float: '上下に浮く', swing: '左右に振れる', spin: '回り続ける' }], ['amp', '動く量', -30, 30, .1, ''], ['per', '1回の長さ', .05, 5, .01, '秒']],
  終わり方: [['t1', '消える時刻（0は最後まで）', 0, 10, .01, '秒'], ['out', '消え方', { back: '来た道を戻る', fade: '薄くなる', cut: 'すぐ消える' }], ['tout', '消えるまで', 0, 2, .01, '秒']],
  切り抜きと回転: [['q', '90度ごとの回転', { 0: 'そのまま', 1: '右へ90度', 2: '180度', 3: '左へ90度' }], ['cl', '左を切る', 0, 95, .5, '%'], ['cr', '右を切る', 0, 95, .5, '%'], ['ct', '上を切る', 0, 95, .5, '%'], ['cb', '下を切る', 0, 95, .5, '%']],
  動画: [['ts', '使い始め', 0, 60, .05, '秒'], ['te', '使い終わり（0は最後）', 0, 60, .05, '秒'], ['rate', '速さ', .25, 4, .05, '倍'], ['vloop', 'くり返す'], ['snd', '動画の音を出す']]
};
const REB = new Set(['lit']);
const opts = (o, v) => Object.entries(o).map(([k, n]) => `<option value="${esc(k)}"${String(v) === k ? ' selected' : ''}>${esc(n)}</option>`).join('');
const pickImg = (v, k) => `<button data-pick="${k}">${v && FX.asset(v) ? esc(FX.asset(v).name) : '選ぶ'}</button>`;
function field(f, o) {
  const [k, n, a, b, s, u] = f, v = o[k];
  if (a === undefined) return `<label class="chk"><input type="checkbox" data-k="${k}"${v ? ' checked' : ''}>${n}</label>`;
  if (a === 'color') return `<label class="row two"><span>${n}</span><input type="color" data-k="${k}" value="${v}"></label>`;
  if (a === 'image') return `<div class="row two"><span>${n}</span>${pickImg(v, k)}</div>`;
  if (a === 'layer') return `<label class="row two"><span>${n}</span><select data-k="${k}">${opts(Object.assign({ '': 'なし' }, Object.fromEntries(sc.layers.filter(l => l !== o && !below(l, o)).map(l => [l.id, l.name]))), v)}</select></label>`;
  if (typeof a === 'object') return `<label class="row two"><span>${n}</span><select data-k="${k}">${opts(a, v)}</select></label>`;
  return `<div class="row"><span>${n}${u ? `（${u}）` : ''}</span><input type="range" data-k="${k}" min="${a}" max="${b}" step="${s}" value="${v}" aria-label="${n}"><input type="number" inputmode="decimal" data-k="${k}" step="any" value="${v}" aria-label="${n}の数字"></div>`;
}
const below = (l, o) => { for (let i = 0; l && i < 9; i++) { if (l.parent === o.id) return true; l = sc.layers.find(x => x.id === l.parent); } return false; };   // 親子が輪になるのを防ぐ
function sync() { const L = cur(); if (L) document.querySelectorAll('#edit [data-k]').forEach(e => { if (e !== document.activeElement && (e.type === 'range' || e.type === 'number')) e.value = L[e.dataset.k]; }); }
// 欄を1つ変えた時の共通処理。o＝書き込む相手（パーツか合図か場面）
function put(o, e) {
  const k = e.dataset.k; let v = e.type === 'checkbox' ? e.checked : e.type === 'range' || e.type === 'number' ? parseFloat(e.value) : e.value; if (typeof v === 'number' && !isFinite(v)) return false; if (k === 'q') v = +v;
  if (['w', 'per', 'rate', 'dur'].includes(k)) v = Math.max(.05, v); if (['t', 't0', 't1', 'd', 'tin', 'tout', 'settle', 'ts', 'te', 'litP'].includes(k)) v = Math.max(0, v); mark(k + (o.id || ''));
  if (k === 'px' || k === 'py') { const w = o.w / 100, h = w * FX.ratio(o), a = o.r * Math.PI / 180, dx = k === 'px' ? (v - o.px) / 100 * w : 0, dy = k === 'py' ? (v - o.py) / 100 * h : 0; o.x = +(o.x + (dx * Math.cos(a) - dy * Math.sin(a)) * 100).toFixed(2); o.y = +(o.y + (dx * Math.sin(a) + dy * Math.cos(a)) * 100 / 1.1).toFixed(2); }   // 軸だけ動かし、絵は動かさない
  o[k] = v; const mate = e.closest('.row') && [...e.closest('.row').querySelectorAll('[data-k]')].find(x => x !== e); if (mate) mate.value = v; return true;
}

// ---- 各タブ ----
const pic = (id) => { const a = FX.asset(id), k = FX.kind(a); return k === 'image' ? `<img class="pic" src="${FX.url(id)}" alt="" loading="lazy">` : k === 'video' ? `<video class="pic" src="${FX.url(id)}#t=1" preload="metadata" muted playsinline></video>` : `<span class="pic" style="display:grid;place-items:center">${k === 'audio' ? '音' : 'なし'}</span>`; };
const VIEW = {
  lay() {
    const L = cur(), list = sc.layers.slice().reverse();
    return `<div class="row"><span>場面の長さ（秒）</span><input type="range" data-s data-k="dur" min="0.1" max="10" step="0.05" value="${sc.dur}" aria-label="場面の長さ"><input type="number" data-s data-k="dur" step="any" value="${sc.dur}" aria-label="場面の長さの数字"></div>
      <label class="chk"><input type="checkbox" data-s data-k="loop"${sc.loop ? ' checked' : ''}>最後まで行ったら最初から繰り返す</label>
      <div class="g2"><button data-do="add" class="main">素材を重ねる</button><button data-do="sample">役物の見本を入れる</button></div>
      ${list.length ? '<h3>パーツ（上ほど手前）</h3>' : ''}${list.map(l => `<div class="lay">${pic(l.asset)}<button data-sel="${l.id}" class="${l.id === sel ? 'on' : ''}">${esc(l.name)}</button><button data-up="${l.id}" aria-label="手前へ">↑</button><button data-dn="${l.id}" aria-label="奥へ">↓</button></div>`).join('')}
      ${L ? `<div id="edit"><h3>動きの型（押すと数字が入ります）</h3><div class="g3">${Object.keys(MOVES).map(m => `<button data-move="${m}">${m}</button>`).join('')}</div>
      <h3>液晶で指で動かすもの</h3><div class="g2"><button data-mode="rest" class="${mode === 'rest' ? 'on' : ''}">止まる位置</button><button data-mode="from" class="${mode === 'from' ? 'on' : ''}">出る前の位置</button></div><p>1本指で移動、2本指で大きさと向き。黄色い丸が回転の軸です。</p>
      <div class="g3"><button data-do="fill">液晶いっぱい</button><button data-do="center">真ん中へ</button><button data-do="swap">素材を替える</button><button data-do="dup">複製</button><button data-do="name">名前</button><button data-do="del">消す</button></div>
      ${Object.entries(F).filter(([n]) => n !== '動画' || FX.kind(FX.asset(L.asset)) === 'video').map(([n, l]) => `<details data-d="${n}"${open[n] ? ' open' : ''}><summary>${n}</summary><div>${l.map(f => field(f, L)).join('')}</div></details>`).join('')}</div>` : ''}`;
  },
  cue() {
    const T = { flash: '画面が光る', shake: '画面が揺れる', dark: '暗くなる', vib: 'スマホが震える', sound: '音を鳴らす' }, SE = { chance: 'チャンス', judge: 'ジャッジ', shot: '発射', hit: '当たり', gashan: 'ガシャン', kyuin: 'キュイン', heart: '心音', alarm: '警報', siren: 'サイレン', crack: 'ひび割れ', slash: '斬る', puchun: 'プチュン', fanfare: 'ファンファーレ', beep: 'ピッ', freeze: 'フリーズ' };
    return `<p>決めた時刻に、光・揺れ・音などを出します。「今の時刻」は上のバーの位置です。</p><div class="g3">${Object.entries(T).map(([k, n]) => `<button data-cue="${k}">＋ ${n}</button>`).join('')}</div>${sc.cues.map((c, i) => `<div class="cue" data-i="${i}"><div class="bar"><b style="flex:1">${T[c.type]}</b><button data-ct="${i}">今の時刻にする</button><button data-cd="${i}">消す</button></div>${field(['t', '時刻', 0, 10, .01, '秒'], c)}${c.type !== 'sound' ? field(['d', '長さ', .02, 3, .01, '秒'], c) : ''}${c.type !== 'vib' ? field(['v', c.type === 'sound' ? '音量（自分の音）' : '強さ', 0, c.type === 'shake' ? 5 : 1, .05, ''], c) : ''}${c.type === 'flash' ? field(['c', '色', 'color'], c) : ''}${c.type === 'sound' ? `<div class="row two"><span>自分の音</span><button data-snd="${i}">${FX.asset(c.asset) ? esc(FX.asset(c.asset).name) : '選ぶ'}</button></div>` + (FX.asset(c.asset) ? '' : field(['se', '台の音', SE], c)) : ''}</div>`).join('')}`;
  },
  ast() {
    const l = Object.values(FX.assets).sort((a, b) => a.name.localeCompare(b.name, 'ja', { numeric: true }));
    return `<label class="file main">ファイルを足す（画像・動画・音・zip）<input type="file" id="imp" multiple accept="image/*,video/*,audio/*,.zip,application/zip"></label><p>素材はこのスマホのブラウザの中だけに保存します。GitHubには上がりません。いま${l.length}個、${(l.reduce((s, a) => s + a.blob.size, 0) / 1e6).toFixed(1)}MBです。</p><p id="prog" role="status"></p><div class="grid">${l.map(a => `<button class="as" data-as="${a.id}">${pic(a.id)}${esc(a.name)}</button>`).join('')}</div>`;
  },
  par() {
    return `<p>台がいつも使う絵を、自分の素材に替えます。選んでいないものは、今の絵のままです。</p>${PARTS.map(([g, l, num]) => `<h3>${g}</h3>${num ? `<button data-bulk="${num}">名前の最後の数字でまとめて入れる</button>` : ''}<div class="grid" style="margin-top:6px">${l.map(([k, n, d]) => `<button class="as" data-part="${k}"><img class="pic" src="${FX.img(k, d)}" alt="">${esc(n)}</button>`).join('')}</div>`).join('')}`;
  },
  sav() {
    const n = Object.keys(FX.scenes).filter(FX.has);
    return `<p>変えるたびに、このブラウザの中へ自動で保存されます。ブラウザのデータを消すと一緒に消えるので、ときどき書き出してください。</p><button data-do="exp" class="main" style="width:100%">全部書き出す（素材と演出のzip）</button><p>書き出したファイルは「素材」タブの「ファイルを足す」から戻せます。</p><button data-do="copy" style="width:100%">この場面の数字をコピー</button><p>Claudeに相談する時に、チャットへ貼れます。素材は入りません。</p>
      <h3>この場面</h3><div class="g2"><button data-do="from">ほかの場面から写す</button><button data-do="clear">空にする</button></div>${/^[ry]_/.test(slot) ? `<button data-do="try" class="main" style="width:100%;margin-top:6px">この演出を台で試す</button>` : ''}<h3>作った場面（${n.length}）</h3>${n.map(k => `<button data-go="${k}" style="margin:0 6px 6px 0">${esc(slotName(k))}</button>`).join('') || '<p>まだありません</p>'}`;
  }
};
const digit = (k, l, n) => l.map(d => [`${k}_${d}`, `${n}${d}`, `img/ng_${d}.webp`]);
const PARTS = [['図柄', digit('reel', [1, 2, 3, 4, 5, 6, 7, 8], '図柄 '), 'reel'], ['出玉などの数字', digit('num', [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], '').concat([['num_+', '＋', 'img/ng_plus.webp']]), 'num'], ['ボタン', [['push', 'PUSHボタン', 'img/btn_push.webp']]], ['保留', [['hold_', 'ふだんの保留', 'img/hold_white.webp']].concat(SaoSpec.HOLD.map(h => ['hold_' + h.id, h.name, `img/hold_${h.col}.webp`]))]];
function draw() { const y = scrollY; document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab)); $('main').innerHTML = VIEW[tab](); scrollTo(0, y); document.querySelectorAll('#slot option').forEach(o => o.textContent = (FX.has(o.value) ? '● ' : '') + slotName(o.value)); const f = $('imp'); if (f) f.onchange = () => { const l = [...f.files]; f.value = ''; addFiles(l); }; }

// ---- 選ぶ画面 ----
function modal(html) { $('mbox').innerHTML = html; $('modal').hidden = false; $('modal').scrollTop = 0; }
const shut = () => { $('modal').hidden = true; $('mbox').innerHTML = ''; };
function choose(title, kinds, cb, extra = []) {
  const l = Object.values(FX.assets).filter(a => kinds.includes(FX.kind(a))).sort((a, b) => a.name.localeCompare(b.name, 'ja', { numeric: true })), all = l.map(a => a.id).concat(kinds.includes('image') ? Object.keys(FX.BUILTIN) : []);
  modal(`<div class="sticky"><b style="flex:1">${title}</b><button data-x>閉じる</button></div>${l.length ? '' : '<p>自分の素材はまだありません。「素材」タブから足せます。</p>'}<div class="grid">${extra.map((n, i) => `<button class="as" data-ex="${i}">${n}</button>`).join('')}${all.map(id => `<button class="as" data-c="${id}">${pic(id)}${esc(FX.asset(id).name)}</button>`).join('')}</div>`);
  $('mbox').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; if ('x' in b.dataset) return shut(); shut(); cb(b.dataset.c || ''); };
}

// ---- 素材を足す（zipは中のファイルを取り出す） ----
const TYPE = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', avif: 'image/avif', mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav', ogg: 'audio/ogg', aac: 'audio/aac' };
const ext = (n) => (n.split('.').pop() || '').toLowerCase();
async function unzip(file) {
  const tail = new DataView(await file.slice(Math.max(0, file.size - 65557)).arrayBuffer()); let p = tail.byteLength - 22; while (p >= 0 && tail.getUint32(p, true) !== 0x06054b50) p--; if (p < 0) throw new Error('zipを読めませんでした');
  const n = tail.getUint16(p + 10, true), size = tail.getUint32(p + 12, true), at = tail.getUint32(p + 16, true), cd = await file.slice(at, at + size).arrayBuffer(), v = new DataView(cd), out = []; let o = 0;
  for (let i = 0; i < n; i++) {
    const m = v.getUint16(o + 10, true), cs = v.getUint32(o + 20, true), us = v.getUint32(o + 24, true), nl = v.getUint16(o + 28, true), xl = v.getUint16(o + 30, true), kl = v.getUint16(o + 32, true), lo = v.getUint32(o + 42, true), raw = new Uint8Array(cd, o + 46, nl); let name;
    try { name = new TextDecoder('utf-8', { fatal: true }).decode(raw); } catch (e) { name = new TextDecoder('shift_jis').decode(raw); } o += 46 + nl + xl + kl; if (name.endsWith('/')) continue;
    out.push({ name, size: us, async blob(type) { const h = new DataView(await file.slice(lo, lo + 30).arrayBuffer()), s = lo + 30 + h.getUint16(26, true) + h.getUint16(28, true), b = file.slice(s, s + cs); if (m !== 0 && m !== 8) throw new Error('この形式のzipは読めません'); return new Blob([m ? await new Response(b.stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer() : await b.arrayBuffer()], { type }); } });
  }
  return out;
}
const measure = (blob) => new Promise(ok => {
  const k = blob.type.split('/')[0], u = URL.createObjectURL(blob), end = (w, h) => { clearTimeout(t); URL.revokeObjectURL(u); ok({ w, h }); }, t = setTimeout(() => end(0, 0), 8000);
  if (k === 'image') { const i = new Image(); i.onload = () => end(i.naturalWidth, i.naturalHeight); i.onerror = () => end(0, 0); i.src = u; } else if (k === 'video') { const v = document.createElement('video'); v.preload = 'metadata'; v.onloadedmetadata = () => end(v.videoWidth, v.videoHeight); v.onerror = () => end(0, 0); v.src = u; } else end(1, 1);
});
const prog = (t) => { const e = $('prog'); if (e) e.textContent = t; };
async function addOne(name, blob, id) {
  const m = await measure(blob); if (!m.w) return false; const same = !id && Object.values(FX.assets).find(a => a.name === name && a.blob.size === blob.size && a.blob.type === blob.type); if (same) return true;   // 同じ物は足さない
  const a = { id: id || uid(), name, type: blob.type, w: m.w, h: m.h, blob }; await FX.tx('assets', 'readwrite', s => s.put(a)); FX.assets[a.id] = a; return true;
}
async function addFiles(files) {
  let ok = 0, ng = []; if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  try {
    const list = [];
    for (const f of files) {
      if (ext(f.name) !== 'zip') { list.push({ name: f.name, get: async () => new Blob([await f.arrayBuffer()], { type: TYPE[ext(f.name)] || f.type }) }); continue; }
      prog('zipを開いています…'); const z = await unzip(f), pj = z.find(x => x.name === 'project.json'); if (pj) { await restore(z, pj); continue; }
      const dir = {}; z.filter(x => TYPE[ext(x.name)] && !x.name.startsWith('__MACOSX')).forEach(x => (dir[x.name.split('/').slice(0, -1).join('/')] = dir[x.name.split('/').slice(0, -1).join('/')] || []).push(x));
      const keys = Object.keys(dir), use = keys.length > 1 ? await folders(keys, dir) : keys; use.forEach(k => dir[k].forEach(x => list.push({ name: x.name.split('/').pop(), get: () => x.blob(TYPE[ext(x.name)]) })));
    }
    for (const [i, x] of list.entries()) { prog(`保存しています… ${i + 1}/${list.length}`); if (await addOne(x.name.replace(/\.[^.]+$/, ''), await x.get())) ok++; else ng.push(x.name); }
  } catch (e) { fail(e); }
  if (tab === 'ast') draw(); if (ok) toast(`${ok}個入れました`); if (ng.length) prog('読めなかったファイル：' + ng.join('、'));
}
const folders = (keys, dir) => new Promise(ok => {
  modal(`<b>どのフォルダを入れますか？</b>${keys.map((k, i) => `<label class="chk"><input type="checkbox" value="${i}" checked>${esc(k.split('/').pop() || 'いちばん上')}（${dir[k].length}個、${(dir[k].reduce((s, x) => s + x.size, 0) / 1e6).toFixed(1)}MB）</label>`).join('')}<div class="g2"><button data-x>やめる</button><button data-ok class="main">入れる</button></div>`);
  $('mbox').onclick = (e) => { const d = e.target.dataset; if (!('x' in d) && !('ok' in d)) return; const l = 'ok' in d ? [...$('mbox').querySelectorAll('input:checked')].map(c => keys[c.value]) : []; shut(); ok(l); };
});
async function restore(z, pj) {
  const d = JSON.parse(await (await pj.blob('application/json')).text()); if (d.v !== 1) throw new Error('この書き出しは読めません');
  const n = Object.keys(d.scenes).length; if (!confirm(`書き出した演出（${n}場面、素材${d.assets.length}個）を読み込みます。同じ場面は上書きします。よいですか？`)) return;
  await flush(); let i = 0; for (const a of d.assets) { prog(`読み込んでいます… ${++i}/${d.assets.length}`); const x = z.find(q => q.name === 'assets/' + a.id); if (!x) continue; const r = { ...a, blob: await x.blob(a.type) }; await FX.tx('assets', 'readwrite', s => s.put(r)); }
  await FX.tx('scenes', 'readwrite', s => { for (const k in d.scenes) s.put(d.scenes[k], k); }); await FX.tx('parts', 'readwrite', s => { for (const k in d.parts) s.put(d.parts[k], k); });
  await FX.reload(); await go(slot); toast('読み込みました');
}
const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
async function exportAll() {
  await flush(); toast('まとめています…'); const as = Object.values(FX.assets), en = new TextEncoder(), body = [], dir = []; let at = 0;
  const files = [['project.json', new Blob([JSON.stringify({ v: 1, scenes: FX.scenes, parts: FX.parts, assets: as.map(({ blob, ...a }) => a) }, null, 1)])]].concat(as.map(a => ['assets/' + a.id, a.blob]));
  for (const [name, blob] of files) {
    const nb = en.encode(name), u = new Uint8Array(await blob.arrayBuffer()); let c = -1; for (let i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 255] ^ (c >>> 8); c = (c ^ -1) >>> 0;
    const head = (cd) => { const h = new DataView(new ArrayBuffer(cd ? 46 : 30)), o = cd ? 2 : 0; h.setUint32(0, cd ? 0x02014b50 : 0x04034b50, true); if (cd) h.setUint16(4, 20, true); h.setUint16(4 + o, 20, true); h.setUint16(6 + o, 0x800, true); h.setUint16(12 + o, 0x21, true); h.setUint32(14 + o, c, true); h.setUint32(18 + o, u.length, true); h.setUint32(22 + o, u.length, true); h.setUint16(26 + o, nb.length, true); if (cd) h.setUint32(42, at, true); return h.buffer; };
    dir.push(head(true), nb); body.push(head(false), nb, blob); at += 30 + nb.length + u.length;
  }
  const cs = dir.reduce((s, x) => s + x.byteLength, 0), e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cs, true); e.setUint32(16, at, true);
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([...body, ...dir, e.buffer], { type: 'application/zip' })); a.download = `演出_${new Date().toLocaleDateString('sv')}.zip`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); toast('書き出しました');
}
async function setPart(k, id) { await FX.tx('parts', 'readwrite', s => id ? s.put(id, k) : s.delete(k)).catch(fail); if (id) FX.parts[k] = id; else delete FX.parts[k]; }
function bulk(k) {                                                                                  // 「…_7」のように、名前の最後が数字の素材を、頭の名前ごとに組にする
  const g = {}; Object.values(FX.assets).filter(a => FX.kind(a) === 'image').forEach(a => { const m = a.name.match(/^(.*?)[_ -]?(\d)$/); if (m) (g[m[1]] = g[m[1]] || {})[m[2]] = a.id; }); const n = Object.keys(g).filter(x => Object.keys(g[x]).length > 1); if (!n.length) return toast('名前の最後が数字の素材がありません');
  modal(`<div class="sticky"><b style="flex:1">使う組を選ぶ（複数選べます）</b><button data-x>閉じる</button></div>${n.map((x, i) => `<label class="chk"><input type="checkbox" value="${i}">${esc(x)}（${Object.keys(g[x]).join('・')}）</label>`).join('')}<button data-ok class="main" style="width:100%">入れる</button>`);
  $('mbox').onclick = async (e) => { const d = e.target.dataset; if ('x' in d) return shut(); if (!('ok' in d)) return; const ks = PARTS.find(p => p[2] === k)[1].map(p => p[0]); for (const c of $('mbox').querySelectorAll('input:checked')) for (const [q, id] of Object.entries(g[n[c.value]])) if (ks.includes(k + '_' + q)) await setPart(k + '_' + q, id); shut(); draw(); };
}

// ---- 操作 ----
function addLayer(id) {
  const a = FX.asset(id); if (!a) return; mark(); const v = FX.kind(a) === 'video', big = v || a.h / a.w > 1.1 && a.w > 700 && !/webp|png/.test(a.type), L = layer({ name: a.name.replace('見本：', ''), asset: id, t0: 0, ...(big ? MOVES.最初から : MOVES.飛び出す) });
  if (big) L.w = Math.max(100, 110 / FX.ratio(L)); sc.layers.push(L); sel = L.id; save(); mount(0); look(); draw();
}
const DO = {
  add: () => choose('重ねる素材', ['image', 'video'], addLayer),
  sample() { mark(); const s = sample(0); sc.layers.push(...s.layers); sc.cues.push(...s.cues); sc.dur = Math.max(sc.dur, 1.5); sel = s.layers[0].id; save(); mount(0); pl.start(0); playBtn(); draw(); },
  fill() { const L = cur(); mark(); L.w = +Math.max(100, 110 / FX.ratio(L)).toFixed(1); L.r = 0; L.px = L.py = L.x = L.y = 50; touch(); draw(); }, center() { const L = cur(); mark(); L.x = L.y = 50; touch(); draw(); },
  swap: () => choose('替える素材', ['image', 'video'], id => { if (!id) return; mark(); cur().asset = id; touch(true); draw(); }),
  dup() { mark(); const L = Object.assign(clone(cur()), { id: uid() }); L.name += ' 2'; L.x += 4; L.y += 4; sc.layers.push(L); sel = L.id; touch(true); draw(); },
  name() { const n = prompt('パーツの名前', cur().name); if (n) { mark(); cur().name = n; touch(); draw(); } },
  del() { mark(); sc.layers = sc.layers.filter(l => l.id !== sel); sc.layers.forEach(l => { if (l.parent === sel) l.parent = ''; }); sel = sc.layers.length ? sc.layers[sc.layers.length - 1].id : null; touch(true); draw(); toast('消しました。「戻す」で戻せます'); },
  clear() { mark(); sc.layers = []; sc.cues = []; sel = null; touch(true); draw(); toast('空にしました。「戻す」で戻せます'); },
  from() { const l = Object.keys(FX.scenes).filter(k => FX.has(k) && k !== slot); if (!l.length) return toast('写せる場面がまだありません'); modal(`<div class="sticky"><b style="flex:1">どの場面から写しますか？</b><button data-x>閉じる</button></div>${l.map(k => `<button data-c="${k}" style="margin:0 6px 6px 0">${esc(slotName(k))}</button>`).join('')}`); $('mbox').onclick = (e) => { const d = e.target.dataset; if ('x' in d) return shut(); if (!d.c) return; mark(); Object.assign(sc, clone(FX.scenes[d.c])); sel = sc.layers.length ? sc.layers[0].id : null; shut(); touch(true); draw(); }; },
  exp: () => exportAll().catch(fail),
  async copy() { const s = JSON.stringify({ slot, ...sc, layers: sc.layers.map(l => ({ ...l, assetName: (FX.asset(l.asset) || {}).name })) }, null, 1); try { await navigator.clipboard.writeText(s); toast('コピーしました'); } catch (e) { modal(`<div class="sticky"><b style="flex:1">長押しでコピーしてください</b><button data-x onclick="shut()">閉じる</button></div><textarea style="width:100%;height:60vh;font-size:16px">${esc(s)}</textarea>`); } },
  async try() { await flush(); location.href = './?try=' + slot; }
};
$('main').onclick = (e) => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset, L = cur(), idx = (id) => sc.layers.findIndex(l => l.id === id);
  if (d.do) return DO[d.do](); if (d.sel) return select(d.sel); if (d.go) { tab = 'lay'; return go(d.go); }
  if (d.up || d.dn) { const i = idx(d.up || d.dn), j = i + (d.up ? 1 : -1); if (j < 0 || j >= sc.layers.length) return; mark(); [sc.layers[i], sc.layers[j]] = [sc.layers[j], sc.layers[i]]; touch(true); return draw(); }
  if (d.move) { mark(); Object.assign(L, MOVES[d.move]); save(); mount(0); pl.start(Math.max(0, L.t0 - .2)); playBtn(); return draw(); }
  if (d.mode) { mode = d.mode; look(); return draw(); }
  if (d.pick) return choose('光った時の画像', ['image'], id => { mark(); L[d.pick] = id; touch(true); draw(); }, ['なしにする']);
  if (d.cue) { mark(); sc.cues.push({ ...FX.CUE, t: +pl.t.toFixed(2), type: d.cue, d: d.cue === 'vib' ? .08 : .3 }); touch(); return draw(); }
  if (d.cd) { mark(); sc.cues.splice(d.cd, 1); touch(); return draw(); } if (d.ct) { mark(); sc.cues[d.ct].t = +pl.t.toFixed(2); touch(); return draw(); }
  if (d.snd) return choose('鳴らす音', ['audio'], id => { mark(); sc.cues[d.snd].asset = id; touch(); draw(); }, ['台の音を使う']);
  if (d.part) return choose('使う絵', ['image'], async id => { await setPart(d.part, id); draw(); }, ['今の絵に戻す']); if (d.bulk) return bulk(d.bulk);
  if (d.as) { const a = FX.assets[d.as], n = Object.values(FX.scenes).filter(s => s.layers.some(l => l.asset === a.id || l.lit === a.id) || s.cues.some(c => c.asset === a.id)).length + Object.values(FX.parts).filter(p => p === a.id).length; modal(`${FX.kind(a) === 'image' ? `<img class="pic" style="max-height:50vh" src="${FX.url(a.id)}" alt="">` : `<${FX.kind(a)} controls playsinline style="width:100%;max-height:50vh" src="${FX.url(a.id)}"></${FX.kind(a)}>`}<p>${esc(a.name)}<br>${a.w > 1 ? `${a.w}×${a.h}、` : ''}${(a.blob.size / 1e6).toFixed(2)}MB、使っている所 ${n}か所</p><div class="g3"><button data-x>閉じる</button><button data-rm>消す</button>${FX.kind(a) === 'audio' ? '' : '<button data-use class="main">この場面に重ねる</button>'}</div>`);
    $('mbox').onclick = async (ev) => { const q = ev.target.dataset; if ('x' in q) return shut(); if ('use' in q) { shut(); tab = 'lay'; return addLayer(a.id); } if ('rm' in q && confirm(`「${a.name}」を消しますか？元に戻せません。`)) { try { await FX.tx('assets', 'readwrite', s => s.delete(a.id)); delete FX.assets[a.id]; } catch (er) { fail(er); } shut(); mount(0); draw(); } }; }
};
$('main').oninput = (e) => {
  const el = e.target, k = el.dataset.k; if (!k) return; const box = el.closest('.cue'), o = 's' in el.dataset ? sc : box ? sc.cues[box.dataset.i] : cur(); if (!o || !put(o, el)) return;
  touch(REB.has(k)); if (o === cur()) { if (/^f[xyrso]$/.test(k) && k !== 'flip') { pl.seek(o.t0); clock(); } else if (['x', 'y', 'w', 'r', 'op', 'px', 'py', 'flip', 'q', 'cl', 'cr', 'ct', 'cb'].includes(k)) { pl.seek(Math.max(0, restT(o))); clock(); } if (k === 'px' || k === 'py') sync(); }
};
$('main').addEventListener('toggle', (e) => { if (e.target.dataset && e.target.dataset.d) open[e.target.dataset.d] = e.target.open; }, true);
$('nav').onclick = (e) => { const t = e.target.dataset.tab; if (!t) return; tab = t; pl.opt.ghost = t === 'lay' ? sel : null; pl.render(); draw(); scrollTo(0, 0); };
$('slot').innerHTML = SLOTS.map(([g, l]) => `<optgroup label="${g}">${l.map(([k, n]) => `<option value="${k}">${esc(n)}</option>`).join('')}</optgroup>`).join(''); $('slot').onchange = () => go($('slot').value);
$('play').onclick = () => { try { LySound.unlock(); } catch (e) {} if (pl.playing) pl.stop(); else pl.start(pl.t >= sc.dur - .02 || pl.opt.ghost ? 0 : pl.t); playBtn(); };
$('seek').oninput = () => { if (pl.playing) { pl.stop(); playBtn(); } pl.seek(+$('seek').value); clock(); };
$('undo').onclick = () => { if (!past.length) return; sc = JSON.parse(past.pop()); markK = ''; if (!cur()) sel = sc.layers.length ? sc.layers[0].id : null; $('undo').disabled = !past.length; touch(true); draw(); };
addEventListener('pagehide', flush); document.addEventListener('visibilitychange', () => { if (document.hidden) { flush(); if (pl && pl.playing) { pl.stop(); playBtn(); } } }); addEventListener('resize', () => pl && pl.render());
FX.ready.then(() => { const q = new URLSearchParams(location.search).get('s'); return go(q && slotName(q) !== q ? q : slot); });
