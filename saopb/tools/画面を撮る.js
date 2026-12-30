// 主な画面をブラウザで撮り、1枚にまとめる → out/まとめ-幅.png（1場面ずつの絵も out/ に残る）
//   使い方：npm install のあと node 画面を撮る.js [場面の番号…]。Chrome の場所は環境変数 CHROME でも指定できる
//   場面は adjust.js の見本をそのまま使う（抽選も記録もしない）。見本に無い物は EXTRA に足す
const { chromium } = require('playwright-core'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '../..'), out = path.join(__dirname, 'out'), SIZE = [[390, 664], [375, 553]], only = process.argv.slice(2).map(Number);
const EXTRA = [['保留の変化', "hold('h_sinon')"], ['保留の変化（絵なし）', "hold('h_ghost')"], ['位置調整モード', '$("adjOpen").onclick()', 'page', 2500]];
const TYPE = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', webp: 'image/webp' };
const srv = http.createServer((q, s) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); if (!f.startsWith(root + path.sep) || !fs.existsSync(f)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPE[f.split('.').pop()] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s); });
const chrome = [process.env.CHROME, '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(f => f && fs.existsSync(f));
(async () => {
  if (!chrome) throw Error('Chrome が見つからない。環境変数 CHROME に場所を入れる'); fs.mkdirSync(out, { recursive: true }); await new Promise(r => srv.listen(0, '127.0.0.1', r)); const url = `http://127.0.0.1:${srv.address().port}/saopb/`, b = await chromium.launch({ executablePath: chrome, args: ['--no-sandbox'] }); let bad = 0;
  for (const [width, height] of SIZE) {
    const pg = await b.newPage({ viewport: { width, height }, deviceScaleFactor: 2 }), shots = []; pg.on('pageerror', e => { bad++; console.log('エラー：', e.message); }); await pg.goto(url); await pg.waitForTimeout(500); await pg.evaluate('Promise.all([0,1,2,3,4].map(i => FX.need(i, 15000))).then(() => 0)');
    const names = await pg.evaluate("[...document.querySelectorAll('#adjSc option')].length ? [] : ['n','y','f',...SaoSpec.HINT.result.list.map((_, i) => 'r' + i)]"), list = [...names.map(k => [k, `Adjust.show('${k}')`]), ...EXTRA];
    for (let i = 0; i < list.length; i++) { if (only.length && !only.includes(i)) continue; const [name, code, how, ms] = list[i]; if (i >= names.length) await pg.evaluate("Adjust.show('n')"); await pg.evaluate(code + ';0'); await pg.waitForTimeout(ms || 700); const f = path.join(out, `${width}-${String(i).padStart(2, '0')}.png`); await (how ? pg : pg.locator('#cab')).screenshot({ path: f }); shots.push([`${i} ${name}`, f]); }
    const sheet = await b.newPage({ viewport: { width: 1700, height: 400 } }); await sheet.setContent(`<body style="margin:0;display:flex;flex-wrap:wrap;gap:6px;font:13px sans-serif">${shots.map(([n, f]) => `<div style="width:330px">${n}<img style="width:330px;display:block" src="data:image/png;base64,${fs.readFileSync(f, 'base64')}"></div>`).join('')}`); await sheet.waitForTimeout(300); const to = path.join(out, `まとめ-${width}.png`); await sheet.screenshot({ path: to, fullPage: true }); console.log(to); await sheet.close(); await pg.close();
  }
  await b.close(); console.log(`ページのエラー ${bad}件`); return bad ? 1 : 0;
})().catch(e => { console.log('失敗：', e.message); return 1; }).then(c => { srv.close(); process.exit(c); });
