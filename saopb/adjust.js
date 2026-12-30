// =========================================================================
// adjust.js（p0.26）: 部品の位置と大きさの微調整。表（ADJ）と、スマホで動かして数値をコピーする「位置調整モード」
//   ・ADJ の1行＝[横のずれ, 縦のずれ, 大きさの倍率, 傾き（度。時計回りが＋。0なら書かない）]。ずれは液晶の幅・高さに対する%（右と下が＋）。書いていない部品は動かさない
//   ・元の位置（index.html・ltui.js・art.js の PLATE）に足すだけ。CSS の translate・scale・rotate を使うので、transform の動きとはぶつからない
//   ・調整モードの値は、その端末のその版でだけ効く（saopb:adj）。版が上がったら使わない（「前の調整」で呼び戻せる）
//   ・見た目だけ。抽選・出玉・記録には触らない
// =========================================================================
'use strict';
// ▼ コピーした行をここへ貼る
const ADJ = {
};
const Adjust = (() => {
  // 名前: [表示名, 選ぶ物, 出る場面]
  const T2 = '[src*="res_02"]', ITEMS = {
    reels: ['図柄', '#reels', 'n'], hold: ['保留の並び', '#hold', 'n'], holdNow: ['今の回転の保留', '#hold .now', 'n'], cnt: ['回転数', '#cntBox', 'n'], omi: ['おみくじメーター', '#omi', 'n'],
    sinon: ['左下のシノン役物', '#sinon', 'nl'], aim: ['銃を構えたシノン', '#fxl .aimW .fig', 'w'], sco: ['スコープ役物', '#scope .sco', 'w'], stow: ['上にしまったスコープ', '#stow .ring', 'nl'],
    rack: ['弾倉ラック', '#ltRack', 'l'], rackN: ['ラックの残り弾数', '#rackN', 'l'], pack: ['3発ユニット', '#ltPack', 'l'], mon1: ['確率 1発目', '#ltPack i:nth-of-type(1)', 'l'], mon2: ['確率 2発目', '#ltPack i:nth-of-type(2)', 'l'], mon3: ['確率 3発目', '#ltPack i:nth-of-type(3)', 'l'],
    unit: ['OPEN ユニット', '#ltUnit', 'l'], pct: ['期待度%', '#uPct', 'l'], ltReels: ['小図柄のパネル', '#ltReels', 'l'], ltDigit: ['小図柄の数字', '#ltReels>div', 'l'], kill: ['KILL SCORE の数字', '#kill', 'y'],
    box: ['獲得・連・コインの帯', '.ltui #rBox', 'l'], coins: ['コイン', '#coins', 'l'], rem: ['残り○発 狙い撃て', '.fx.rem', 'l'], remN: ['残り○発の数字', '.fx.rem .plate>span', 'l'],
    result: ['リザルトの文字', '.fx.result', 'r'], trophy: ['トロフィー', `#fxl:not(:has(${T2})) .trophy.pic`, 'r'], trophy2: ['トロフィー（リザルト②）', `#fxl:has(${T2}) .trophy.pic`, 'r'], next: ['「通常時へ戻る」', '#next', 'r']
  };
  const SCENES = [['n', '通常時'], ['w', 'シノンとスコープ（W発動）'], ['y', 'BoB予選'], ['f', 'BoB FINALS'], ...SaoSpec.HINT.result.list.map(([n], i) => ['r' + i, 'リザルト：' + n])];
  const KEY = 'saopb:adj', lim = (v, a, b) => Math.max(a, Math.min(b, v)), r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100;
  let mine = {}, old = null, on = false, sc = 'n', cur = 'reels';                    // mine＝この端末で動かした値（ADJ の代わりに使う）
  const full = (v) => [v[0], v[1], v[2], v[3] || 0], val = (k) => full(mine[k] || ADJ[k] || [0, 0, 1]), q = (k) => [...document.querySelectorAll(ITEMS[k][1])].filter(e => e.getClientRects().length);
  const same = (a, b) => a.every((v, i) => v === b[i]);
  function apply() {
    let e = $('adjCss'); if (!e) { e = document.createElement('style'); e.id = 'adjCss'; document.head.appendChild(e); }
    e.textContent = Object.keys(ITEMS).map(k => { const [x, y, s, r] = val(k); return x || y || s !== 1 || r ? `${ITEMS[k][1]}{translate:${x}cqw ${y}cqh;scale:${s}${r ? `;rotate:${r}deg` : ''}}` : ''; }).join('\n');
  }
  const store = () => { try { if (Object.keys(mine).length) localStorage.setItem(KEY, JSON.stringify({ v: APP_VERSION, m: mine })); else localStorage.removeItem(KEY); } catch (e) {} };
  function init() {
    try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && d.m) { const m = {}; for (const k in d.m) if (ITEMS[k] && Array.isArray(d.m[k]) && [3, 4].includes(d.m[k].length) && d.m[k].every(Number.isFinite)) m[k] = d.m[k]; if (d.v === APP_VERSION) mine = m; else old = m; } } catch (e) {}
    apply(); $('adjOpen').onclick = open;
  }
  function set(k, x, y, s, r = val(k)[3]) { const v = [r1(lim(x, -100, 100)), r1(lim(y, -100, 100)), r2(lim(s, .3, 3)), r1(lim(r, -180, 180))]; if (same(v, full(ADJ[k] || [0, 0, 1]))) delete mine[k]; else mine[k] = v; store(); apply(); mark(); }

  // ---- 場面の見本（抽選も記録もしない） ----
  function show(id) {
    hide(); sc = id; const lt = id === 'y' || id === 'f';
    if (lt) {
      phase = 'RUSH'; $('lcd').classList.add('rush'); stage(id === 'y' ? 'st_yosen' : 'st_finals'); aura(id === 'y' ? 'rush' : 'finals'); LT.on(true, 1, SP.MODES[id === 'y' ? 'YOSEN' : 'FINALS'].hit); LT.kill(id === 'y' ? 12 : null);
      $('rTag').innerHTML = $('rLeft').innerHTML = $('rAdd').innerHTML = ''; $('rMode').textContent = id === 'y' ? '' : NAME.FINALS; $('rTotal').innerHTML = numHTML(12750); $('rChain').textContent = '12連';
      $('coins').innerHTML = Array.from({ length: 14 }, (_, i) => coinHTML(i % 7)).join(''); const p = LT.pct(); if (p) p.set(40); if (FX.ok('ui_rem_base')) fx(FX.plate('ui_rem_base', numHTML(2, 'nc')), 'rem');
    } else if (id[0] === 'r') {
      const i = +id.slice(1); phase = 'RESULT'; $('lcd').classList.add('rush'); scene(i ? 'e_res' + (i + 1) : 'e_result'); if (FX.ok(TROPHY[1 + i % 5])) fx(`<img src="${FX.img(TROPHY[1 + i % 5])}" alt="">`, 'trophy pic');
      fx(Show.resultHTML(13, 11100, [{ m: 'KIRITO', n: 1800 }, { m: 'DEATH', n: 4800 }]), 'result'); $('next').hidden = false;
    } else hold(null);
    if (id === 'w') { stage('st_yosen'); Show.aim(); Scope.on(Yaku.target()); setTimeout(() => { Scope.hold(); mark(); }, 450); }
    draw(); if (!q(cur).length) cur = Object.keys(ITEMS).find(k => q(k).length) || cur; if (on) panel(); requestAnimationFrame(mark); setTimeout(mark, 500);
  }
  function hide() { clearFx(); Scope.clear(); LT.off(); aura(); $('lcd').classList.remove('rush'); $('next').hidden = true; $('coins').innerHTML = ''; stage('st_normal'); phase = 'NORMAL'; }

  // ---- 画面 ----
  async function open() {
    if (on) return; if (!isIdle()) return toast('回転が終わってから押してください'); stopAuto(); on = spinning = true; $('mSet').classList.remove('on'); document.body.classList.add('adj'); scrollTo(0, 0);
    if (!$('adjP')) build(); toast('絵を読み込んでいます'); await FX.need(3, 4000); await FX.need(4, 4000); show('n');
  }
  function close() { hide(); on = spinning = false; document.body.classList.remove('adj'); draw(); settle(); hold(null); }
  function build() {
    const lay = document.createElement('div'); lay.id = 'adjLay'; lay.innerHTML = '<i id="adjBox"></i>'; $('cab').appendChild(lay);
    const p = document.createElement('div'); p.id = 'adjP';
    p.innerHTML = `<div><select id="adjSc" aria-label="場面">${SCENES.map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select><select id="adjIt" aria-label="部品"></select></div><p id="adjV"></p><div class="k">${[['x-', '←'], ['y-', '↑'], ['y+', '↓'], ['x+', '→'], ['s-', '小'], ['s+', '大'], ['r-', '↺'], ['r+', '↻'], ['reset', '戻す']].map(([k, t]) => `<button data-a="${k}">${t}</button>`).join('')}</div><div><button data-a="copy">数値をコピー</button><button data-a="all">全部戻す</button><button data-a="old" id="adjOld">前の調整</button><button data-a="close">終わる</button></div><textarea id="adjT" readonly hidden aria-label="コピーする数値"></textarea>`;
    document.body.appendChild(p); $('adjSc').onchange = () => show($('adjSc').value); $('adjIt').onchange = () => { cur = $('adjIt').value; panel(); mark(); };
    p.onclick = (e) => act(e.target.dataset.a); drag(lay); addEventListener('resize', mark);
  }
  let sure = 0;
  function act(a) {
    if (!a) return; const [x, y, s, r] = val(cur), d = .2;
    if (a === 'close') return close(); if (a === 'copy') return copy(); if (a === 'reset') { delete mine[cur]; store(); apply(); return mark(); }
    if (a === 'old') { mine = { ...old }; old = null; store(); apply(); panel(); return mark(); }
    if (a === 'all') { if (Date.now() - sure > 3000) { sure = Date.now(); return toast('もう一度押すと、全部の調整を戻します'); } sure = 0; mine = {}; store(); apply(); return mark(); }
    set(cur, x + (a === 'x-' ? -d : a === 'x+' ? d : 0), y + (a === 'y-' ? -d : a === 'y+' ? d : 0), s + (a === 's-' ? -.02 : a === 's+' ? .02 : 0), r + (a === 'r-' ? -1 : a === 'r+' ? 1 : 0));
  }
  function panel() { $('adjSc').value = sc; $('adjIt').innerHTML = Object.keys(ITEMS).filter(k => q(k).length).map(k => `<option value="${k}">${ITEMS[k][0]}</option>`).join(''); $('adjIt').value = cur; $('adjOld').hidden = !old || !Object.keys(old).length; }
  // 選んでいる部品を囲み、数値を出す
  function mark() {
    if (!on) return; const l = q(cur), b = $('adjBox'), [x, y, s, r0] = val(cur), f = (v) => (v > 0 ? '+' : '') + v; $('adjV').textContent = `横 ${f(x)}　縦 ${f(y)}　大きさ ×${s}　傾き ${f(r0)}°（動かした部品 ${Object.keys(mine).length}）`; $('adjT').hidden = true;
    b.hidden = !l.length; if (!l.length) return; const r = rect(l), o = $('adjLay').getBoundingClientRect(); b.style.cssText = `left:${r.l - o.left}px;top:${r.t - o.top}px;width:${r.r - r.l}px;height:${r.b - r.t}px`;
  }
  const R = (e) => (e.matches('.sco') ? e.firstChild : e).getBoundingClientRect(), rect = (l) => l.map(R).reduce((a, r) => ({ l: Math.min(a.l, r.left), t: Math.min(a.t, r.top), r: Math.max(a.r, r.right), b: Math.max(a.b, r.bottom) }), { l: 1e9, t: 1e9, r: -1e9, b: -1e9 });
  // 1本指＝選んだ部品を動かす、2本指＝大きさと傾き、軽いタップ＝その場所の部品を選ぶ（重なっていたら小さい方）
  function drag(lay) {
    const P = new Map(); let st = null; const dist = () => { const [a, b] = [...P.values()]; return Math.hypot(a.x - b.x, a.y - b.y); }, ang = () => { const [a, b] = [...P.values()]; return Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI; }, begin = () => { const [x, y, s, r] = val(cur), c = [...P.values()]; st = { x, y, s, r, a: P.size > 1 ? ang() : 0, px: c[0].x, py: c[0].y, d: P.size > 1 ? dist() : 0, moved: st && st.moved }; };
    lay.onpointerdown = (e) => { e.preventDefault(); if (P.size > 1) return; P.set(e.pointerId, { x: e.clientX, y: e.clientY }); try { lay.setPointerCapture(e.pointerId); } catch (_) {} if (P.size === 1) st = null; begin(); };
    lay.onpointermove = (e) => {
      if (!P.has(e.pointerId)) return; P.set(e.pointerId, { x: e.clientX, y: e.clientY }); const c = [...P.values()], L = $('lcd');
      if (P.size > 1) { st.moved = true; return set(cur, st.x, st.y, st.s * dist() / Math.max(1, st.d), st.r + (Math.abs(((ang() - st.a + 540) % 360) - 180) > 4 ? ((ang() - st.a + 540) % 360) - 180 : 0)); }
      const dx = c[0].x - st.px, dy = c[0].y - st.py; if (!st.moved && Math.hypot(dx, dy) < 6) return; st.moved = true; set(cur, st.x + dx / L.clientWidth * 100, st.y + dy / L.clientHeight * 100, st.s);
    };
    const up = (e) => { if (!P.delete(e.pointerId)) return; if (P.size) return begin(); if (e.type === 'pointerup' && st && !st.moved) pick(e.clientX, e.clientY); st = null; };
    lay.onpointerup = up; lay.onpointercancel = up;
  }
  function pick(x, y) {
    const hit = Object.keys(ITEMS).map(k => [k, q(k).map(R).filter(r => x >= r.left - 4 && x <= r.right + 4 && y >= r.top - 4 && y <= r.bottom + 4).map(r => r.width * r.height)]).filter(([, a]) => a.length).sort((a, b) => Math.min(...a[1]) - Math.min(...b[1]));
    if (hit.length) { cur = hit[0][0]; panel(); mark(); }
  }
  // コピーする文：ADJ にそのまま貼れる行。この端末で動かした物だけ
  const text = () => `saopb 位置調整 ${APP_VERSION}（画面 ${innerWidth}×${innerHeight}、液晶 ${$('lcd').clientWidth}×${$('lcd').clientHeight}）\n` + Object.keys(ITEMS).filter(k => mine[k]).map(k => `  ${k}: [${(mine[k][3] ? mine[k] : mine[k].slice(0, 3)).join(', ')}],      // ${ITEMS[k][0]}`).join('\n');
  async function copy() {
    if (!Object.keys(mine).length) return toast('まだ何も動かしていません'); const t = $('adjT'); t.value = text(); t.hidden = false;
    try { await navigator.clipboard.writeText(t.value); toast('コピーしました。チャットに貼ってください'); } catch (e) { t.focus(); t.select(); toast('下の文字を長押ししてコピーしてください'); }
  }
  return { init, show, text, ITEMS, get on() { return on; } };
})();
