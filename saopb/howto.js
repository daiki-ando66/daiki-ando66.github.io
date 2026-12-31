// =========================================================================
// howto.js（ファントム・バレット）：初めて座った時に出す、絵で見る遊び方（6枚）。ほかの3台は /common/howto.js
//   ・hall-link.js のあとに読む。台に座って開いた時だけ動く。1回見たら、次からは出さない（📖 の中から何度でも見られる）
//   ・最初の1回は、最後まで進めてから打ち始める（「あとで」は置かない）。2回目からは ✕ で閉じられる
//   ・数字は spec.js から作る。抽選には関わらない
// =========================================================================
'use strict';
const HowTo = (() => {
  if (!Hall.on) return null;
  const KEY = 'saopb:howto', im = (n, st) => `<img src="img/${n}.webp" alt="" style="${st}">`, S = SaoSpec.SETTINGS, H = SP.MODES, pc = (v) => Math.round(v * 100) + '%';
  const lt = (s) => +((S[s].big + S[s].mid + S[s].lt) * 100).toFixed(1), keep = (m) => pc(1 - H[m].hit.reduce((a, p) => a * (1 - p), 1)), zone = pc(H.KIRITO.tbl.reduce((a, [w, , nx]) => a + (nx === 'KIRITO' ? w : 0), 0));
  const btn = (x) => `<div class="hwB" style="left:${x}%">${im('btn_wing_l', 'transform:translate(-50%,-50%) translate(-30px,0) rotate(2deg)')}${im('btn_wing_r', 'transform:translate(-50%,-50%) translate(30px,0)')}${im('btn_core', 'transform:translate(-50%,-50%);z-index:1')}</div>`;
  const node = (n, s, c = '') => `<div class="hwN ${c}"><b>${n}</b><span>${s}</span></div>`;
  const P = [
    ['bg_normal', `<div class="hwR">${im('sym_7', '') + im('sym_7', '') + im('sym_7', '')}</div><div class="hwK"><i class="g">✋ ハンドル</i><i>⚡ 当りオート</i></div>`,
      'まずは、当てる', `<b>ハンドルを長押し</b>すると回ります。<br><b>当りオート</b>なら、当たりまで一気に。`, `当たり 約1/${Math.round(1 / S[1].p)}〜1/${Math.round(1 / S[6].p)}`],
    ['bg_night', `${btn(27)}${btn(73)}<em class="hwT" style="left:27%">押す</em><em class="hwT r" style="left:73%">▼ 引く</em>`,
      '真ん中のボタンが光ったら', `大きく光ったら、<b>押す</b>。<br>「▼ 引く」と出たら、<b>下に引く</b>。`, '設定で、自動で押すようにもできます'],
    ['bg_bob_y', im('tx_yosen', 'left:12%;top:8%;width:76%'),
      '当たりの半分で、ラッシュへ', `約2回に1回、<b>LT（ラッシュ）</b>に突入。<br>ここからが本番です。`, `LTに入る割合 ${lt(1)}〜${lt(6)}%`],
    ['bg_bob_y', `<div class="hwS">${H.YOSEN.hit.map((p, i) => `<div>${im('ui_bullet_f', '')}<b>${i + 1}発目</b><span>${pc(p)}</span></div>`).join('')}</div>`,
      '3発のうちに、当てれば続く', `<b>「弾丸を撃つ」</b>で1発ずつ勝負。<br>当たれば<b>300個か1500個</b>で、また3発。<br>3発とも外れたら終わりです。`, `続く確率 約${keep('YOSEN')}`],
    ['st_kirito', `<div class="hwF">${node('BoB予選', '続く ' + keep('YOSEN'))}<i>▼ 1500個が当たると、2回に1回</i>${node('上乗せ特化', `VSキリト　${zone}で続く`, 'z')}<i>▼ 終わっても</i>${node('BoB FINALS', '続く ' + keep('FINALS'), 'f')}</div>`,
      '上乗せ特化で、一気に増える', `特化は<b>外すまで1500個ずつ</b>増えます。<br>終わったら、続きやすい <b>FINALS</b> へ。`, 'さらに上に、VSデス・ガンと「ジ・エンド」'],
    ['bg_normal', `<div class="hwH">${im('coin_gold', '') + im('trophy_gold', '') + im('res_03_sinon', 'border-radius:6px;object-fit:cover;object-position:50% 15%')}</div>`,
      '良い台は、ヒントで見抜く', `台ごとに<b>設定（1〜6）</b>がちがいます。<br>コイン・トロフィー・終わりの絵がヒント。<br>下の<b>「設定推測」</b>が自動で計算します。`, '設定は毎朝変わります（3はありません）']
  ];
  const st = document.createElement('style');
  st.textContent = '#hw{z-index:62}#hw>div{padding:0 0 14px;overflow:hidden;max-width:420px}#hw .hwV{position:relative;height:min(58vw,250px,38svh);overflow:hidden;background:#000 center 45%/cover}#hw .hwV::before{content:"";position:absolute;inset:0;background:#0007}#hw .hwV img{position:absolute}#hw .hwC{padding:12px 16px 0;text-align:center;min-height:172px}#hw .hwC h2{display:block;font-size:20px;margin:0 0 8px;color:#fff}#hw .hwC p{font-size:15px;line-height:1.75;margin:0;color:var(--ink);text-wrap:balance}#hw .hwC p b{color:#ffb04a}#hw .hwC small{display:inline-block;margin-top:10px;padding:3px 12px;border-radius:99px;background:#0006;color:var(--mute);font-size:12px}\
#hw .hwD{display:flex;justify-content:center;gap:7px;margin:12px 0}#hw .hwD i{width:8px;height:8px;border-radius:50%;background:#6b5a4a}#hw .hwD .on{background:var(--or)}#hw .hwG{display:flex;gap:8px;padding:0 14px}#hw .hwG button{flex:1;min-height:50px;font-size:16px}#hw .hwG .go{flex:2;background:var(--or);color:#1b0f03;border-color:var(--or)}#hw .hwX{position:absolute;right:8px;top:8px;z-index:3;width:44px;height:44px;min-height:44px;padding:0;border-radius:50%;background:#000a;font-size:18px}\
#hw .hwR{position:absolute;inset:10% 6% 34%;display:flex;justify-content:center;gap:3%}#hw .hwR img{position:static;height:100%}#hw .hwK{position:absolute;left:0;right:0;bottom:7%;display:flex;justify-content:center;gap:10px}#hw .hwK i{font-style:normal;font-weight:900;font-size:14px;padding:7px 14px;border-radius:10px;background:#33291f;border:1px solid #8a7460}#hw .hwK .g{background:#c9e23c;color:#1c2200}\
#hw .hwB{position:absolute;top:40%}#hw .hwB img{height:96px;max-width:none}#hw .hwT{position:absolute;bottom:7%;transform:translateX(-50%);font-style:normal;font-weight:900;font-size:16px;padding:4px 16px;border-radius:8px;background:#1689a8}#hw .hwT.r{background:#c81e1e}\
#hw .hwS{position:absolute;inset:0;display:flex;justify-content:center;align-items:center;gap:7%;text-align:center}#hw .hwS div{display:grid;justify-items:center;line-height:1.4}#hw .hwS img{position:static;width:min(17vw,72px)}#hw .hwS b{font-size:14px;margin-top:6px}#hw .hwS span{font-size:22px;font-weight:900;color:#ffd257}\
#hw .hwF{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:center;align-items:center;gap:3px;background:#0005}#hw .hwF>i{font-style:normal;font-size:11px;font-weight:700}#hw .hwN{width:min(66%,250px);display:flex;justify-content:space-between;align-items:center;padding:5px 12px;border-radius:9px;background:#5a2a10;border:1px solid #ff9c40;font-size:14px;white-space:nowrap}#hw .hwN span{font-size:12px}#hw .hwN.z{width:min(84%,310px);background:#4a1a7a;border-color:#c88aff}#hw .hwN.f{background:#6b4a00;border-color:#ffd257}\
#hw .hwH{position:absolute;inset:0;display:flex;justify-content:center;align-items:center;gap:5%}#hw .hwH img{position:static;height:58%;width:26%;object-fit:contain}@media (max-height:600px){#hw .hwC{min-height:150px}#hw .hwC p{font-size:14px;line-height:1.6}}#mHow .hwOpen{width:100%;min-height:50px;margin-bottom:8px;background:var(--or);color:#1b0f03;font-size:16px}';
  document.head.appendChild(st); document.body.insertAdjacentHTML('beforeend', '<div class="modal" id="hw"><div></div></div>');
  const el = $('hw'); let n = 0, free = false;
  const seen = () => { try { return localStorage.getItem(KEY); } catch (e) { return '1'; } };
  function close() { el.classList.remove('on'); try { localStorage.setItem(KEY, '1'); } catch (e) {} }
  function show() {
    const [bg, v, h, t, s] = P[n], last = n === P.length - 1;
    el.firstChild.innerHTML = `<div class="hwV" style="background-image:url(img/${bg}.webp)">${v}</div>${free ? '<button class="hwX" aria-label="閉じる">✕</button>' : ''}<div class="hwC"><h2>${h}</h2><p>${t}</p><small>${s}</small></div><div class="hwD">${P.map((_, i) => `<i class="${i === n ? 'on' : ''}"></i>`).join('')}</div><div class="hwG">${n ? '<button class="bk">もどる</button>' : ''}<button class="go">${last ? (free ? '閉じる' : '打ってみる') : '次へ'}</button></div>`;
    const q = (c) => el.querySelector(c); q('.go').onclick = () => { if (last) return close(); n++; show(); }; if (n) q('.bk').onclick = () => { n--; show(); }; if (free) q('.hwX').onclick = close;
  }
  function open(f) { free = !!f; n = 0; document.querySelectorAll('.modal').forEach(m => m.classList.remove('on')); show(); el.classList.add('on'); }
  // 指で横に払っても、めくれる
  let x0 = null; el.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
  el.addEventListener('touchend', (e) => { if (x0 == null) return; const d = e.changedTouches[0].clientX - x0; x0 = null; if (d < -50 && n < P.length - 1) { n++; show(); } else if (d > 50 && n) { n--; show(); } });
  $('mHow').querySelector('h3').insertAdjacentHTML('afterend', '<button class="hwOpen">▶ 絵で見る遊び方</button>'); $('mHow').querySelector('.hwOpen').onclick = () => open(true);
  if (!seen()) open(false);
  return { open };
})();
