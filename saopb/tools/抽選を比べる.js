// 同じ乱数で前の版と今の版を遊ばせ、当たり・LT・出玉・持ち玉・示唆が同じかを比べる（画面は描かない）
//   使い方：npm install のあと node 抽選を比べる.js [比べる元。ふつうは origin/main]
//   カスタム4通り × 絵が全部ある・今の絵だけ × 乱数3種 の24回。1分ほどかかる
const { JSDOM, VirtualConsole } = require('jsdom'), { execFileSync: run } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const root = path.resolve(__dirname, '../..'), NEW = path.join(root, 'saopb'), base = process.argv[2] || 'origin/main', tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'saopb-')), OLD = path.join(tmp, 'saopb'), sleep = (ms) => new Promise(r => setTimeout(r, ms));
const SEEDS = [1, 22, 333], CUSTOM = [{ n: 'normal', j: 'load', r: 'gren' }, { n: 'glock', j: 'check6', r: 'smoke', pf: 1, vb: 1 }, { n: 'mp7', j: 'check6', r: 'scope' }, { n: 'hecate', j: 'load', r: 'scope', pf: 1 }];
const PLAY = [[0, 0], [0, 1], [0, 2], [0, 3], [0, 4], [1, 0], [1, 1], [1, 2], [1, 3], [1, 4], [3, 5], [3, 7], [3, 11], [3, 12], [4, 0], [2, 10]];      // テストメニュー（game.js の TEST）の [組, 番号]。並びを変えたら直す
function boot(dir, mode, seed) {
  const errs = [], vc = new VirtualConsole(); vc.on('jsdomError', e => { if (!/Not implemented/.test(e.message)) errs.push(String(e.detail || e.message)); });
  const have = new Set(fs.readdirSync(dir + '/img')), page = fs.readFileSync(dir + '/index.html', 'utf8'), files = [...page.matchAll(/<script src="([^"?]+)/g)].map(m => m[1]);
  const w = new JSDOM(page.replace(/<script src.*<\/script>/g, ''), { runScripts: 'outside-only', url: 'http://localhost/', virtualConsole: vc, pretendToBeVisual: true }).window;
  let s = seed; w.Math.random = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  w.matchMedia = () => ({ matches: false }); w.scrollTo = () => {}; w.Element.prototype.animate = () => { const a = {}; setTimeout(() => a.onfinish && a.onfinish(), 20); return a; };
  w.HTMLCanvasElement.prototype.getContext = () => new Proxy({}, { get: () => () => {}, set: () => true });
  w.Image = class { set src(v) { const f = v.split('/').pop(); setTimeout(() => mode === 'all' || have.has(f) ? this.onload() : this.onerror(), 1); } get naturalWidth() { return 10; } get naturalHeight() { return 10; } };
  w.addEventListener('unhandledrejection', e => errs.push(String(e.reason)));
  // 図柄の回転（roll）は時間の長さで乱数を使う回数が変わるので、比べる間だけ止める
  w.eval(files.map(f => fs.readFileSync(dir + '/' + f, 'utf8').replace(/^'use strict';/m, '')).join('\n;\n') + `\n;window.T={get G(){return G},get phase(){return phase},get idle(){return isIdle()},cu(o){if(typeof CU!=='undefined')Object.assign(CU,o)},setup(){roll=()=>{};setTest(true);testSpeed=60;autoPush=60},spin(f){forceShot=[];TEST[f[0]][1][f[1]][1]();oneSpin()},ra(){rushAuto=true}}`);
  return { w, T: w.T, errs };
}
async function play(dir, mode, seed, cu) {
  const { w, T, errs } = boot(dir, mode, seed), next = w.document.getElementById('next'); await sleep(60); T.setup(); if (cu) T.cu(cu);
  for (const f of PLAY) { T.spin(f); for (let i = 0; !T.idle; i++) { if (i > 8000) throw Error(`止まった：テスト ${f} ${T.phase}`); if (T.phase === 'RUSH') T.ra(); if (!next.hidden) next.click(); await sleep(2); } }
  const g = T.G, r = JSON.stringify({ hist: g.hist.map(h => [h.kind, h.total, h.chain]), balls: g.balls, invest: g.invest, hits: g.hits, lts: g.lts, hints: g.hints, phantom: g.phantom }); w.close(); return { r, errs };
}
(async () => {
  fs.mkdirSync(OLD); run('tar', ['x', '-C', tmp], { input: run('git', ['-C', root, 'archive', base, 'saopb'], { maxBuffer: 1e9 }) }); let same = 0, n = 0, err = 0;
  await Promise.all(SEEDS.map(async seed => { const a = await play(OLD, 'now', seed); await Promise.all(CUSTOM.flatMap(c => ['now', 'all'].map(async m => { const b = await play(NEW, m, seed, c); n++; if (a.r === b.r) same++; else console.log('違い：乱数', seed, JSON.stringify(c), m, '\n 前', a.r.slice(0, 300), '\n 今', b.r.slice(0, 300)); if (b.errs.length) { err++; console.log('エラー：', b.errs.slice(0, 3)); } }))); }));
  console.log(`${base} と結果一致 ${same}/${n}、エラー ${err}件`); return same === n && !err ? 0 : 1;
})().catch(e => { console.log('失敗：', e.message); return 1; }).then(c => { fs.rmSync(tmp, { recursive: true, force: true }); process.exit(c); });
