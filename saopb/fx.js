// =========================================================================
// fx.js（p0.7）: 演出の再生。台（index.html）とエディタ（editor.html）の両方で使う
//   ・素材と演出は、このスマホのブラウザの中（IndexedDB「saopb-fx」）だけに置く。GitHubには入れない
//   ・演出＝{ dur 秒, loop, bg 色, layers パーツ（先頭が奥）, cues 合図 }。位置は液晶に対する％、時間は秒
//   ・抽選には関わらない。長さは場面ごとに1つなので、長さで当たり外れは分からない
// =========================================================================
'use strict';
const FX = (() => {
  // パーツの初期値。エディタで変えられる数字は全部ここにある
  const LAYER = {
    name: '', asset: '', x: 50, y: 50, w: 60, r: 0, op: 1, px: 50, py: 50, flip: false, parent: '',   // 止まる位置。x・y は軸（px・py）の場所
    t0: 0, tin: .25, ease: 'mech', fx: 0, fy: -90, fr: 0, fs: 1, fo: 1, bounce: .08, settle: .35,        // 出方。f〜 は出る前のずれ
    t1: 0, tout: .2, out: 'back',                                                                       // 終わり方。t1＝0 なら最後まで残る
    loop: 'none', amp: 2, per: .6,                                                                      // 繰り返し
    lit: '', litT: 0, litP: 0, glow: 0, glowC: '#ffffff', shadow: 0,                                    // 光と影
    q: 0, cl: 0, ct: 0, cr: 0, cb: 0, ts: 0, te: 0, rate: 1, vloop: false, snd: false                   // 回転・切り抜き・動画
  };
  const CUE = { t: 0, type: 'flash', d: .3, v: .8, c: '#ffffff', asset: '', se: 'chance' };
  const SCENE = () => ({ dur: 1.3, loop: false, bg: '', layers: [], cues: [] });

  // 見本用の図形（この台専用に作った、無地の部品）
  const svg = (w, h, b) => ({ w, h, type: 'image/svg+xml', url: 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${b}</svg>`) });
  const g = '<defs><linearGradient id="m" x2="0" y2="1"><stop stop-color="#e9edf2"/><stop offset=".5" stop-color="#8e98a5"/><stop offset="1" stop-color="#4b535e"/></linearGradient></defs>';
  const lamp = (a, b) => `<circle cx="60" cy="60" r="56" fill="#2b3038"/><circle cx="60" cy="60" r="44" fill="${a}"/><circle cx="46" cy="44" r="13" fill="${b}"/>`;
  const BUILTIN = {
    '@plate': Object.assign({ name: '見本：板' }, svg(400, 180, g + '<path d="M30 5h340l25 40v90l-25 40H30L5 135V45z" fill="url(#m)" stroke="#2b3038" stroke-width="6"/><path d="M50 60h300M50 120h300" stroke="#2b3038" stroke-width="6"/>')),
    '@arm': Object.assign({ name: '見本：腕' }, svg(320, 80, g + '<path d="M40 8h240l34 32-34 32H40a32 32 0 0 1 0-64z" fill="url(#m)" stroke="#2b3038" stroke-width="6"/><circle cx="40" cy="40" r="13" fill="#2b3038"/>')),
    '@lamp': Object.assign({ name: '見本：ランプ（消灯）' }, svg(120, 120, lamp('#5a2222', '#7d4a4a'))),
    '@lampOn': Object.assign({ name: '見本：ランプ（点灯）' }, svg(120, 120, lamp('#ff4a2e', '#ffe0c8')))
  };

  // ---- 置き場所（IndexedDB） ----
  let dbp = null; const scenes = {}, assets = {}, parts = {}, urls = {};
  const db = () => dbp || (dbp = new Promise((ok, ng) => {
    const r = indexedDB.open('saopb-fx', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('assets', { keyPath: 'id' }); r.result.createObjectStore('scenes'); r.result.createObjectStore('parts'); };
    r.onsuccess = () => ok(r.result); r.onerror = () => ng(r.error);
  }));
  async function tx(store, mode, fn) { const d = await db(); return new Promise((ok, ng) => { const t = d.transaction(store, mode), q = fn(t.objectStore(store)); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => ng(t.error || new Error('保存できませんでした')); }); }
  async function reload() {
    const [a, sk, sv, pk, pv] = await Promise.all([tx('assets', 'readonly', s => s.getAll()), tx('scenes', 'readonly', s => s.getAllKeys()), tx('scenes', 'readonly', s => s.getAll()), tx('parts', 'readonly', s => s.getAllKeys()), tx('parts', 'readonly', s => s.getAll())]);
    for (const o of [scenes, assets, parts]) for (const k in o) delete o[k];
    a.forEach(x => assets[x.id] = x); sk.forEach((k, i) => scenes[k] = sv[i]); pk.forEach((k, i) => parts[k] = pv[i]);
  }
  const ready = reload().catch(() => {});
  const asset = (id) => BUILTIN[id] || assets[id];
  const url = (id) => { if (BUILTIN[id]) return BUILTIN[id].url; if (!assets[id]) return ''; return urls[id] || (urls[id] = URL.createObjectURL(assets[id].blob)); };
  const kind = (a) => !a ? '' : a.type.split('/')[0];
  const has = (id) => !!(scenes[id] && (scenes[id].layers.length || scenes[id].cues.length));
  const dur = (id, ms) => has(id) ? scenes[id].dur * 1000 : ms;                                        // 演出が無い場面は、台の元の長さ
  const img = (name, def) => parts[name] && assets[parts[name]] ? url(parts[name]) : def;
  // 使う画像を先に読んでおく（出た瞬間に白く抜けないように）
  function preload() { const l = new Set(Object.values(parts)); Object.values(scenes).forEach(s => s.layers.forEach(x => { l.add(x.asset); l.add(x.lit); })); preload.keep = [...l].filter(id => kind(asset(id)) === 'image').map(id => { const i = new Image(); i.src = url(id); i.decode && i.decode().catch(() => {}); return i; }); }

  // ---- 動きの計算（時間だけで決まるので、エディタで好きな時点を見られる） ----
  const clamp = (v) => v < 0 ? 0 : v > 1 ? 1 : v, calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  function arrive(L, t) {                                                                              // 0＝出る前、1＝止まる位置
    const p = L.tin > 0 ? clamp((t - L.t0) / L.tin) : 1;
    if (L.ease === 'linear') return p; if (L.ease === 'out') return 1 - Math.pow(1 - p, 3);
    if (p < 1) return L.ease === 'mech' ? p * p : p;
    const u = L.settle > 0 ? clamp((t - L.t0 - L.tin) / L.settle) : 1, a = L.bounce * (1 - u) * (1 - u);
    return L.ease === 'mech' ? 1 - a * Math.abs(Math.sin(Math.PI * 3 * u)) : 1 + a * Math.sin(Math.PI * 3 * u);   // mech＝当たって跳ね返る、spring＝行きすぎて戻る
  }
  function pose(L, t) {
    let k = arrive(L, t), op = L.op, on = t >= L.t0 && (!L.t1 || t < L.t1);
    if (L.t1 && L.out !== 'cut' && L.tout > 0) { const q = clamp((L.t1 - t) / L.tout); if (L.out === 'back') k *= q * (2 - q); else op *= q; }
    let x = L.x + L.fx * (1 - k), y = L.y + L.fy * (1 - k), r = L.r + L.fr * (1 - k), s = Math.max(0, 1 + (L.fs - 1) * (1 - k)); op *= L.fo + (1 - L.fo) * clamp(k);
    const u = t - L.t0 - L.tin;
    if (L.loop !== 'none' && u > 0 && L.per > 0 && !(calm && L.loop === 'shake')) {
      const a = Math.sin(u / L.per * Math.PI * 2) * L.amp;
      if (L.loop === 'shake') { x += a; y += Math.sin(u / L.per * Math.PI * 2.7) * L.amp * .7; } else if (L.loop === 'pulse') s *= 1 + a / 100; else if (L.loop === 'float') y += a; else if (L.loop === 'swing') r += a; else if (L.loop === 'spin') r += 360 * u / L.per * (L.amp < 0 ? -1 : 1);
    }
    return { x, y, r, s, op: on ? op : 0, on };
  }
  const ratio = (L) => { const a = asset(L.asset); if (!a || !a.w) return 1; const w = a.w * Math.max(.02, 1 - (L.cl + L.cr) / 100), h = a.h * Math.max(.02, 1 - (L.ct + L.cb) / 100); return L.q % 2 ? w / h : h / w; };   // 高さ÷幅

  // ---- 再生 ----
  // o：speed 早送り、ghost エディタで選んでいるパーツ（消えている時も薄く出す）、mute 音なし、onTime、onEnd
  function create(scene, host, o = {}) {
    const box = document.createElement('div'); box.className = 'fxp'; host.appendChild(box);
    let nodes = [], over, t = 0, raf = 0, last = 0, playing = false, fired = new Set(), snds = [], endT = 0;
    const media = (id) => { const a = asset(id), v = kind(a) === 'video', e = document.createElement(v ? 'video' : 'img'); if (v) { e.playsInline = true; e.muted = true; e.preload = 'auto'; } else e.alt = ''; e.draggable = false; e.src = url(id); return e; };
    function build() {
      nodes.forEach(n => n.vid && n.vid.pause()); box.innerHTML = ''; box.style.background = scene.bg || '';
      nodes = scene.layers.map(L => {
        const el = document.createElement('div'), fr = document.createElement('div'); el.className = 'fxn'; fr.className = 'fxf'; el.appendChild(fr); box.appendChild(el);
        const n = { L, el, fr }; if (asset(L.asset)) { n.m = media(L.asset); fr.appendChild(n.m); if (n.m.tagName === 'VIDEO') n.vid = n.m; } else el.classList.add('lost');
        if (asset(L.lit)) { n.l = media(L.lit); n.l.className = 'lit'; fr.appendChild(n.l); } return n;
      });
      over = document.createElement('div'); over.className = 'fxo'; box.appendChild(over); render();
    }
    const mat = (L, p, W, H, w, h) => new DOMMatrix().translate(p.x / 100 * W, p.y / 100 * H).rotate(p.r).scale(p.s).translate(-L.px / 100 * w, -L.py / 100 * h);
    function follow(L, W, H, deep) {                                                                   // 親が動いたぶんだけ、子も一緒に動かす
      const P = L.parent && deep < 6 && scene.layers.find(a => a.id === L.parent); if (!P || P === L) return { m: new DOMMatrix(), op: 1 };
      const w = P.w / 100 * W, h = w * ratio(P), p = pose(P, t), up = follow(P, W, H, deep + 1); if (p.s < .001) return { m: new DOMMatrix(), op: 0 };
      return { m: up.m.multiply(mat(P, p, W, H, w, h)).multiply(mat(P, { x: P.x, y: P.y, r: P.r, s: 1 }, W, H, w, h).inverse()), op: (P.op ? p.op / P.op : 0) * up.op };
    }
    function fit(e, L, w) {                                                                           // 切り抜きと90度ごとの回転
      const a = asset(L.asset); if (!a) return; const cw = 1 - (L.cl + L.cr) / 100, ch = (1 - (L.ct + L.cb) / 100) * a.h / a.w, k = w / Math.max(.02, L.q % 2 ? ch : cw), h = k * a.h / a.w;
      e.style.width = k + 'px'; e.style.height = h + 'px';
      e.style.transform = `${['', `translate(${w}px,0) rotate(90deg)`, `translate(${w}px,${ch * k}px) rotate(180deg)`, `translate(0,${cw * k}px) rotate(270deg)`][L.q]} translate(${-L.cl / 100 * k}px,${-L.ct / 100 * h}px)`;
    }
    function render() {
      const W = box.clientWidth, H = box.clientHeight; if (!W) return; let sx = 0, sy = 0, fl = 0, fc = '#fff', dk = 0;
      for (const c of scene.cues) {
        const u = t - c.t; if (u < 0 || u >= c.d || !c.d) continue; const f = 1 - u / c.d;
        if (c.type === 'flash' && !calm) { fl = c.v * f; fc = c.c; } else if (c.type === 'shake' && !calm) { sx += Math.sin(u * 95) * c.v * 6 * f; sy += Math.sin(u * 71) * c.v * 6 * f; } else if (c.type === 'dark') dk = Math.max(dk, c.v * Math.min(1, u / .08, (c.d - u) / .08));
      }
      box.style.transform = sx || sy ? `translate(${sx}px,${sy}px)` : ''; over.style.background = fl ? fc : '#000'; over.style.opacity = fl || dk;
      for (const n of nodes) {
        const L = n.L, p = pose(L, t), w = L.w / 100 * W, h = w * ratio(L), up = follow(L, W, H, 0), gh = o.ghost === L.id && !playing; let op = p.op * up.op; if (gh) op = Math.max(op, .35);
        n.el.style.display = op > 0 ? '' : 'none'; n.el.classList.toggle('sel', o.ghost === L.id && !playing); if (n.vid) runVid(n, p.on);
        if (!(op > 0)) continue;
        n.el.style.width = w + 'px'; n.el.style.height = h + 'px'; n.el.style.opacity = op; n.el.style.setProperty('--px', L.px + '%'); n.el.style.setProperty('--py', L.py + '%');
        n.el.style.transform = up.m.multiply(mat(L, p, W, H, w, h)).toString(); n.fr.style.transform = L.flip ? 'scaleX(-1)' : '';
        if (n.m) fit(n.m, L, w); if (n.l) fit(n.l, L, w);
        const on = (n.l || L.glow > 0) && t >= L.litT && (!L.litP || calm || Math.floor((t - L.litT) / L.litP * 2) % 2 === 0); if (n.l) n.l.style.opacity = on ? 1 : 0;
        const f = []; if (L.shadow) f.push(`drop-shadow(${L.shadow / 200 * W}px ${L.shadow / 100 * W}px ${L.shadow / 100 * W}px #000b)`); if (on && L.glow) f.push(`drop-shadow(0 0 ${L.glow / 100 * W}px ${L.glowC})`, `brightness(${1 + L.glow / 40})`); n.el.style.filter = f.join(' ');
      }
    }
    function runVid(n, on) {
      const v = n.vid, L = n.L, end = L.te > L.ts ? L.te : v.duration || 1e9, len = Math.max(.05, end - L.ts); let at = (t - L.t0) * L.rate; at = L.vloop ? ((at % len) + len) % len : Math.min(Math.max(0, at), len - .04);
      const want = L.ts + at, run = playing && on && (L.vloop || (t - L.t0) * L.rate < len - .05);
      if (run) { v.playbackRate = Math.min(8, Math.max(.1, L.rate * (o.speed || 1))); if (v.paused) { v.currentTime = want; const s = L.snd && !o.mute && !(window.LySound && LySound.muted); v.muted = !s; if (s) v.volume = LySound.volume; v.play().catch(() => { v.muted = true; v.play().catch(() => {}); }); } else if (Math.abs(v.currentTime - want) > .35) v.currentTime = want; }
      else { if (!v.paused) v.pause(); if (v.readyState && !v.seeking && Math.abs(v.currentTime - want) > .03) v.currentTime = want; }
    }
    function cue(c) {
      if (c.type === 'vib') { try { navigator.vibrate && navigator.vibrate(Math.round(c.d * 1000)); } catch (e) {} }
      if (c.type !== 'sound' || o.mute || (window.LySound && LySound.muted)) return;
      if (asset(c.asset)) { const a = new Audio(url(c.asset)); a.volume = clamp(c.v * (window.LySound ? LySound.volume : 1)); a.play().catch(() => {}); snds.push(a); } else if (window.LySound && typeof LySound[c.se] === 'function') { try { LySound[c.se](); } catch (e) {} }
    }
    function step(now) {
      if (!playing) return; if (!box.isConnected) return stop(); t += Math.min(.1, (now - last) / 1000) * (o.speed || 1); last = now;
      if (scene.loop && t >= scene.dur && scene.dur > 0) { t %= scene.dur; fired.clear(); }
      scene.cues.forEach((c, i) => { if (!fired.has(i) && t >= c.t) { fired.add(i); cue(c); } });
      render(); if (o.onTime) o.onTime(t); if (!endT && !scene.loop && t >= scene.dur) { endT = 1; if (o.onEnd) { o.onEnd(); if (!playing) return; } } raf = requestAnimationFrame(step);
    }
    function start(from = 0) { cancelAnimationFrame(raf); t = from; endT = 0; fired = new Set(scene.cues.map((c, i) => c.t < from ? i : -1)); playing = true; last = performance.now(); step(last); }
    function stop() { playing = false; cancelAnimationFrame(raf); nodes.forEach(n => n.vid && n.vid.pause()); snds.forEach(a => a.pause()); snds = []; if (box.isConnected) render(); }
    build();
    return { box, build, render, start, stop, seek(v) { t = v; render(); }, get t() { return t; }, get playing() { return playing; }, opt: o };
  }
  function play(id, host, o) { const p = create(scenes[id], host, o); p.start(0); return p; }

  const css = document.createElement('style');
  css.textContent = '.fxp{position:absolute;inset:0;overflow:hidden}.fxn{position:absolute;left:0;top:0;transform-origin:0 0;will-change:transform}.fxf{position:absolute;inset:0;overflow:hidden}.fxf>*{position:absolute;left:0;top:0;max-width:none;transform-origin:0 0;display:block}.fxo{position:absolute;inset:0;opacity:0;pointer-events:none}.fxn.lost{outline:2px dashed #ff8f85}.fxn.sel{outline:2px solid #ffd257}.fxn.sel::after{content:"";position:absolute;left:var(--px);top:var(--py);width:14px;height:14px;margin:-7px;border-radius:50%;background:#ffd257;border:3px solid #17130f}';
  document.head.appendChild(css);
  return { LAYER, CUE, SCENE, BUILTIN, scenes, assets, parts, ready, reload, tx, asset, url, kind, has, dur, img, preload, create, play, ratio, pose };
})();
