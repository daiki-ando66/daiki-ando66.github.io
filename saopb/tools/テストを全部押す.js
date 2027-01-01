// テスト一覧を1つずつ本当に押して、エラーと「終わらない」を調べる。テストを足した時に回す
//   使い方：npm install のあと npm run tests [名前の一部]。画面は撮らない。早送りで回す
const { chromium } = require('playwright-core'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '../..'), word = process.argv[2] || '', LIMIT = 45000;
const TYPE = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', webp: 'image/webp' };
const srv = http.createServer((q, s) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); if (!f.startsWith(root + path.sep) || !fs.existsSync(f)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPE[f.split('.').pop()] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s); });
const chrome = [process.env.CHROME, '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(f => f && fs.existsSync(f));
(async () => {
  if (!chrome) throw Error('Chrome が見つからない。環境変数 CHROME に場所を入れる'); await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const b = await chromium.launch({ executablePath: chrome, args: ['--no-sandbox'] }), errs = []; let pg = null, bad = 0, n = 0;
  const open = async () => { if (pg) await pg.close(); pg = await b.newPage({ viewport: { width: 390, height: 664 } }); pg.on('pageerror', e => errs.push(e.message)); await pg.route(/kingando\.js/, r => r.abort()); await pg.goto(`http://127.0.0.1:${srv.address().port}/saopb/`); await pg.evaluate("Promise.all([0,1,2,3,4].map(i => FX.need(i, 15000))).then(() => { setTest(true); autoPush = 40; })"); };
  await open(); const count = await pg.evaluate("document.querySelectorAll('#tList button').length");
  for (let i = 0; i < count; i++) {
    const name = await pg.evaluate(i => document.querySelectorAll('#tList button')[i].textContent, i); if (!name.includes(word)) continue; n++; errs.length = 0; const t = Date.now(); let ok = false;
    await pg.evaluate(i => { document.querySelectorAll('#tList button')[i].click(); if (isIdle()) oneSpin(); }, i);
    while (Date.now() - t < LIMIT && !errs.length) { await pg.waitForTimeout(60); if (await pg.evaluate("(() => { testSpeed = 25; if (phase === 'RUSH') rushAuto = true; if (!$('next').hidden) $('next').click(); return isIdle(); })()")) { await pg.waitForTimeout(120); if (await pg.evaluate('isIdle()')) { ok = true; break; } } }
    if (!ok || errs.length) { bad++; console.log(`NG ${name}：${errs[0] || '終わらない'}`); await open(); }
  }
  console.log(`テスト ${n}個、NG ${bad}個`); await b.close(); srv.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('失敗：', e.message); process.exit(1); });
