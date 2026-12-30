// 版の番号をまとめて書き換える。使い方：node 版を上げる.js p0.21
const fs = require('fs'), path = require('path'), app = path.resolve(__dirname, '..'), to = process.argv[2], now = fs.readFileSync(app + '/game.js', 'utf8').match(/APP_VERSION = '([^']+)'/)[1];
if (!/^p\d+\.\d+$/.test(to || '')) { console.log(`今は ${now}。例：node 版を上げる.js p0.21`); process.exit(1); }
const edit = (f, g) => { const s = fs.readFileSync(app + '/' + f, 'utf8'), t = g(s); if (s !== t) { fs.writeFileSync(app + '/' + f, t); console.log('直した：' + f); } };
for (const f of fs.readdirSync(app).filter(f => f.endsWith('.js') && f !== 'spec.js')) edit(f, s => s.split(`${f}（${now}）`).join(`${f}（${to}）`).replace(`APP_VERSION = '${now}'`, `APP_VERSION = '${to}'`));
edit('index.html', s => s.split('?v=' + now).join('?v=' + to)); edit('README.md', s => { const d = new Date(Date.now() + 324e5).toISOString().slice(0, 10); return s.replace(new RegExp(`（${now.replace('.', '\\.')}、[\\d-]+）`), `（${to}、${d}）`).replace(`## ${now} で直した所`, `## ${to} で直した所\n- \n\n## ${now} で直した所`); });
console.log(`${now} → ${to}。README の「${to} で直した所」に中身を書く`);
