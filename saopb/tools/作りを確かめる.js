// 構文・HTML・決まりごとの確認。使い方：node 作りを確かめる.js [比べる元。ふつうは origin/main]
//   変えてはいけない物（spec.js・ghoul999/・液晶の窓）が変わっていたら NG にする。頼まれて変えた時は、その NG だけ承知の上で進める
const { execFileSync: run } = require('child_process'), fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '../..'), app = path.join(root, 'saopb'), base = process.argv[2] || 'origin/main', git = (...a) => run('git', ['-C', root, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1e9 });
let ng = 0; const say = (ok, t, more = '') => { if (!ok) ng++; console.log((ok ? 'OK ' : 'NG ') + t + (more ? '：' + more : '')); };
const html = fs.readFileSync(path.join(app, 'index.html'), 'utf8'), js = [...html.matchAll(/<script src="([^"?]+)\?v=([^"]+)"/g)].map(m => [m[1], m[2]]), src = Object.fromEntries(js.map(([f]) => [f, fs.readFileSync(path.join(app, f), 'utf8')])), all = Object.values(src).join('\n');
for (const f of fs.readdirSync(app).filter(f => f.endsWith('.js'))) { let e = ''; try { run('node', ['--check', path.join(app, f)], { stdio: 'pipe' }); } catch (x) { e = String(x.stderr).split('\n').slice(0, 5).join(' '); } say(!e, '構文 ' + f, e); }
const css = html.slice(html.indexOf('<style>'), html.indexOf('</style>')), n = (c) => css.split(c).length - 1; say(n('{') === n('}') && n('(') === n(')'), 'CSS のかっこの数');
const ids = [...html.matchAll(/id="([^"]+)"/g)].map(m => m[1]), made = [...all.matchAll(/id="([\w]+)"|\.id = '([\w]+)'/g)].map(m => m[1] || m[2]), dup = ids.filter((x, i) => ids.indexOf(x) !== i); say(!dup.length, 'id の重なり', dup.join(' '));
const lost = [...new Set([...all.matchAll(/\$\('([\w]+)'\)/g)].map(m => m[1]))].filter(x => !ids.includes(x) && !made.includes(x)); say(!lost.length, 'JS が使う id が HTML にある', lost.join(' '));
const ver = (src['game.js'].match(/APP_VERSION = '([^']+)'/) || [])[1], odd = js.filter(([, v]) => v !== ver).map(([f]) => f), rd = fs.readFileSync(path.join(app, 'README.md'), 'utf8'); say(!odd.length && rd.includes(`（${ver}、`) && rd.includes(`## ${ver} で直した所`), `版 ${ver} が読み込み・README とそろっている`, odd.join(' '));
const runs = [...src['art.js'].matchAll(/seq\('(\w+_)'/g)].map(m => m[1]);      // seq('nc_', 0, 9) のような連番
const slots = [...new Set([...all.matchAll(/FX\.(?:ok|img)\('([a-z]\w+)'/g)].map(m => m[1]))].filter(x => !new RegExp(`['\` ]${x}['\` ]`).test(src['art.js']) && !/_$/.test(x) && !runs.some(r => new RegExp(`^${r}\\d+$`).test(x))); say(!slots.length, '使う絵が art.js の PARTS にある', slots.join(' '));
const win = (t) => ['--lx', '--ly', '--lw', '--lh'].map(k => (t.match(new RegExp(k + ':([^;]+);')) || [])[1]).join(' ');
let old = null; try { old = git('show', base + ':saopb/index.html'); } catch (e) { say(false, `比べる元 ${base} が読めない（先に git fetch origin main）`); }
if (old != null) { say(win(html) === win(old), '液晶の窓 --lx・--ly・--lw・--lh', win(html)); for (const p of ['saopb/spec.js', 'ghoul999']) { const d = git('diff', '--name-only', base, '--', p).trim(); say(!d, p + ' は変わっていない', d.replace(/\n/g, ' ')); } }
console.log(ng ? `\n${ng}件 NG` : '\n全部OK'); process.exit(ng ? 1 : 0);
