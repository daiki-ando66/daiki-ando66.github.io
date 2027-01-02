// =========================================================================
// howto.js（共通）：リゼロ・リコリコ・グール999 に初めて座った時に出す、絵で見る遊び方
//   ・kingando.js の KA.init が、1月1日の新しいホールから（お試し中はその前でも）読み込む。台のファイルは直さない
//   ・その台を打った事がある人には、自動では出さない。📖 の中の「絵で見る遊び方」から、いつでも見られる
//   ・最初の1回は、最後まで進めてから打ち始める（「あとで」は置かない）。📖 から開いた時は ✕ で閉じられる
//   ・確率は、それぞれの台の「📖 遊び方」のスペックと同じ値。変えた時はここも直す
//   ・ファントム・バレットは saopb/howto.js（確率を spec.js から作るため、別にしてある）
// =========================================================================
(function () {
  'use strict';
  const KA = window.KA; if (!KA || !KA.unit || window.KAHowTo) return;
  const m = KA.machineOfUnit(KA.unit); if (!m) return;
  const dir = m.path + (m.id === 'ghoul999' ? 'img/' : ''), im = (f, st) => `<img src="${dir}${f}" alt="" style="${st || ''}">`;
  // 色は、それぞれの台の画面に合わせる：[窓の地, 窓の線, 次へのボタン, 線の色, ハンドルの色, ハンドルの字, 当りオートの色]
  const C = { rezero: ['#1c0b08', '#b8860b', 'linear-gradient(90deg,#d97706,#be123c)', '#fcd34d', 'linear-gradient(#fbbf24,#ea580c)', '#2a0a00', 'linear-gradient(90deg,#f59e0b,#be123c)'],
    lycoreco: ['#0d1638', '#5b7be0', 'linear-gradient(#ff9a3c,#e8203a)', '#ffb07a', 'linear-gradient(#ffb23c,#f0641e)', '#2a0a00', 'linear-gradient(#ff9a3c,#e8203a)'],
    ghoul999: ['#1d0f30', '#6b3fa0', 'linear-gradient(#e11d48,#7f1030)', '#ff8aa0', 'linear-gradient(#d4f54a,#8aa80a)', '#132000', 'linear-gradient(#8b5cf6,#5b21b6)'] }[m.id] || [];
  const reels = (f) => `<div class="hwR">${im(f) + im(f) + im(f)}</div><div class="hwK"><i class="g">✋ ハンドル</i><i>⚡ 当りオート</i></div>`;
  const logo = (f, h) => `<div class="hwL">${im(f, `max-height:${h || 88}%`)}</div>`;
  const left = (n, f) => `<div class="hwM">${im(f)}<div><small>のこり</small><b>${n}</b><small>回転</small></div></div>`;
  // 台ごとの回転率の見本。数字は例
  const rates = (bg, a) => [bg, `<div class="hwT3">${a.map(([v, c], i) => `<div class="${c || ''}"><img src="${m.img}" alt=""><b>${v}</b><span>回転</span></div>`).join('')}</div>`,
    '良い台は、よく回る', '1,000円で回る数が、<b>台ごとにちがいます</b>。<br>いつもより回れば、良い台かも。<br>画面の<b>「回転率」</b>で見られます。', '数字は例です。回る数は毎日変わります'];
  const start = (odds) => ['まずは、当てる', '<b>ハンドルを長押し</b>すると回ります。<br><b>当りオート</b>なら、当たりまで一気に。', odds];
  const PAGES = {
    rezero: () => [
      ['nf_bgn1.webp', `<div class="hwZ">${im('cut_logo_gold.webp')}<div>${`<u>${im('cut_d7.webp')}</u>`.repeat(3)}</div></div><div class="hwK"><i class="g">✋ ハンドル</i><i>⚡ 当りオート</i></div>`, ...start('当たり 約1/350')],
      ['onigakari.jpg', im('btn.png', 'position:absolute;right:4%;bottom:8%;height:62%;filter:drop-shadow(0 0 12px #000)'), '真ん中のボタンが光ったら', '光ったら、<b>押す</b>。<br>ここで当たりが決まります。', '大きな演出ほど、チャンスです'],
      ['1500.jpg', logo('cut_oniRush.webp'), '当たりの半分で、RUSHへ', '2回に1回より少し多く、<b>鬼がかりRUSH</b>に突入。<br>ここからが本番です。', 'RUSHに入る割合 55%'],
      ['nf_rem.webp', left(144, 'cut_rem.webp'), '144回転で、当てれば続く', '当たれば、また<b>144回転</b>に戻ります。<br>当たらずに使い切ったら、終わりです。', '続く確率 約76%'],
      ['1500.jpg', logo('cut_oni6000.webp', 92), '4回に1回は、6000個', 'RUSH中の当たりは、<b>1500個</b>が中心。<br>4回に1回は、<b>一気に6000個</b>。', '6000個 25%・1500個 55%・ほか 20%'],
      rates('nf_bgn1.webp', [['14'], ['17', 'hot'], ['13']])],
    lycoreco: () => [
      ['bg_normal.webp', reels('ly_d7.webp'), ...start('当たり 約1/260')],
      ['sb_ct.webp', logo('t_push.webp', 92), '右下のボタンが光ったら', '「PUSH」が出たら、<b>押す</b>。<br>ここで当たりが決まります。', '虹色に光れば、大チャンス'],
      ['rush_start.webp', logo('logo_rush.webp', 92), '当たりの半分で、RUSHへ', '<b>7がそろえば、RUSH</b>。<br>ほかの図柄でも、<br>「CHALLENGE」に成功すればRUSH。', 'RUSHに入る割合 約50%'],
      ['bg_neon_ct.webp', left(132, 'yaku_ct.webp'), '132回転で、当てれば続く', '当たれば、また<b>132回転</b>に戻ります。<br>当たらずに使い切ったら、終わりです。', '続く確率 約75%'],
      ['bg_rainbow.webp', logo('logo_ud.webp', 92), '大当たりは、止まらない', 'RUSH中は、750個・3000個・<b>6000個</b>。<br>6000個なら、さらに<b>＋3000個ずつ</b>。', '＋3000個は、50%で続く'],
      rates('bg_normal.webp', [['14'], ['17', 'hot'], ['13']])],
    ghoul999: () => [
      ['bg_bar.webp', reels('d7.webp'), ...start('図柄そろい 1/999・300個の当たり 約1/539')],
      ['bg_judge_hall.webp', `<div class="hwP"><div>${im('btn_push.webp')}<em>押す</em></div><div>${im('btn_lever.webp')}<em class="r">▼ 引く</em></div></div>`, '右下が光ったら', 'ボタンが光ったら、<b>押す</b>。<br>レバーが光ったら、<b>下に引く</b>。', '設定で、自動で押すようにもできます'],
      ['c_kaneki_win.webp', logo('t_judgement.webp', 80), '図柄がそろえば、大勝負', '<b>ジャッジメント</b>に勝てば、7500個とRUSH。<br>負けても、3000個もらえます。', '勝つ確率 50%'],
      ['c_rush_hall.webp', logo('logo_rush5.webp', 94), '5回転で、当てれば続く', 'RUSHは、たったの<b>5回転</b>。<br>当たれば、また5回転に戻ります。', '続く確率 約50%'],
      ['bg_higanbana.webp', logo('t_uwanose.webp', 92), '当たるたびに、上乗せ', 'RUSH中の当たりは、<b>1回3000個</b>。<br>そこから、<b>＋3000個ずつ</b>増えていきます。', '＋3000個は、50%で続く'],
      rates('bg_cafe.webp', [['27'], ['32', 'hot'], ['25']])]
  };
  if (!PAGES[m.id]) return;
  const P = PAGES[m.id](), KEY = m.id + ':howto';
  const st = document.createElement('style');
  st.textContent = `#hw{position:fixed;inset:0;z-index:2147481000;background:#000c;display:none;overflow:auto;padding:calc(14px + env(safe-area-inset-top)) 10px calc(14px + env(safe-area-inset-bottom));color:#fff;font-family:"Hiragino Sans","Noto Sans JP",sans-serif;-webkit-user-select:none;user-select:none}#hw.on{display:flex}#hw *{box-sizing:border-box}#hw>div{position:relative;margin:auto;width:100%;max-width:420px;overflow:hidden;padding:0 0 14px;border-radius:16px;background:${C[0]};border:2px solid ${C[1]}}
#hw .hwV{position:relative;height:min(58vw,250px,38svh);overflow:hidden;background:#000 center 30%/cover}#hw .hwV::before{content:"";position:absolute;inset:0;background:#0007}#hw img{max-width:none;display:block}
#hw .hwC{padding:12px 14px 0;text-align:center;min-height:172px}#hw h2{font-size:20px;line-height:1.4;font-weight:900;margin:0 0 8px;color:#fff}#hw p{font-size:15px;line-height:1.75;margin:0;color:#f4eef8;text-wrap:balance}#hw p b{color:#ffb84a;font-weight:900}#hw .hwC>small{display:inline-block;margin-top:10px;padding:3px 12px;border-radius:99px;background:#0007;color:#cfc4da;font-size:12px}
#hw .hwD{display:flex;justify-content:center;gap:7px;margin:12px 0}#hw .hwD i{width:8px;height:8px;border-radius:50%;background:#655a72}#hw .hwD .on{background:${C[3]}}#hw .hwG{display:flex;gap:8px;padding:0 14px}#hw button{font:inherit;font-weight:900;color:#fff;background:#0006;border:1px solid ${C[1]};border-radius:12px;touch-action:manipulation}#hw .hwG button{flex:1;min-height:50px;font-size:16px}#hw .hwG .go{flex:2;background:${C[2]};border-color:${C[3]}}#hw .hwX{position:absolute;right:8px;top:8px;z-index:3;width:44px;height:44px;padding:0;border-radius:50%;background:#000b;font-size:18px;line-height:1}
#hw .hwR{position:absolute;inset:9% 5% 33%;display:flex;justify-content:center;gap:3%}#hw .hwR img{height:100%;max-width:31%;object-fit:contain}#hw .hwK{position:absolute;left:0;right:0;bottom:7%;display:flex;justify-content:center;gap:10px}#hw .hwZ{position:absolute;inset:4% 0 30%;display:flex;flex-direction:column;align-items:center;gap:3%}#hw .hwZ>img{height:36%}#hw .hwZ>div{flex:1;min-height:0;display:flex;gap:8px}#hw .hwZ u{text-decoration:none;height:100%;aspect-ratio:.72;padding:3px;border-radius:12px;background:#1a0906;border:2px solid #b45309;box-shadow:0 0 12px #f59e0b66}#hw .hwZ u img{width:100%;height:100%;object-fit:contain}
#hw .hwK i{font-style:normal;font-weight:900;font-size:14px;line-height:1.5;padding:7px 14px;border-radius:10px;background:${C[6]};border:1px solid #fff6}#hw .hwK .g{background:${C[4]};color:${C[5]}}
#hw .hwL{position:absolute;inset:0;display:grid;place-items:center;grid-template:100%/100%}#hw .hwL img{max-width:86%;height:100%;object-fit:contain;filter:drop-shadow(0 0 10px #000)}
#hw .hwM{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;gap:4%}#hw .hwM img{height:88%;max-width:46%;object-fit:contain}#hw .hwM div{text-align:center;line-height:1.1;text-shadow:0 0 8px #000,0 0 3px #000}#hw .hwM b{display:block;font-size:min(19vw,80px);font-weight:900;color:#ffd257;font-variant-numeric:tabular-nums}#hw .hwM small{font-size:15px;font-weight:900}
#hw .hwP{position:absolute;inset:7% 8%;display:flex;justify-content:space-around}#hw .hwP div{display:flex;flex-direction:column;align-items:center;justify-content:space-between;width:44%}#hw .hwP img{height:72%;max-width:100%;object-fit:contain}#hw em{font-style:normal;font-weight:900;font-size:16px;line-height:1.5;padding:3px 16px;border-radius:8px;background:#1689a8}#hw em.r{background:#c81e1e}
#hw .hwT3{position:absolute;inset:8% 5%;display:flex;justify-content:center;gap:5%}#hw .hwT3 div{width:26%;display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1.1;border-radius:10px;background:#000a;border:2px solid #0000;padding:4px}#hw .hwT3 img{height:58%;border-radius:4px}#hw .hwT3 b{font-size:26px;font-weight:900;margin-top:6px}#hw .hwT3 span{font-size:11px;font-weight:700}#hw .hwT3 .hot{border-color:#ffd257}#hw .hwT3 .hot b{color:#ffd257}
@media (max-height:600px){#hw .hwC{min-height:150px}#hw p{font-size:14px;line-height:1.6}}
.hwOpen{display:block;width:100%;min-height:50px;margin:8px 0;border:0;border-radius:12px;background:${C[2]};color:#fff;font-size:16px;font-weight:900}`;
  document.head.appendChild(st);
  const el = document.createElement('div'); el.id = 'hw'; el.innerHTML = '<div></div>'; document.body.appendChild(el);
  let n = 0, free = false; const box = el.firstChild, q = (c) => box.querySelector(c);
  const seen = () => { try { return !!localStorage.getItem(KEY); } catch (e) { return true; } }, mark = () => { try { localStorage.setItem(KEY, '1'); } catch (e) {} };
  function close() { el.classList.remove('on'); mark(); }
  function show() {
    const [bg, v, h, t, s] = P[n], last = n === P.length - 1;
    box.innerHTML = `<div class="hwV" style="background-image:url('${dir}${bg}')">${v}</div>${free ? '<button class="hwX" aria-label="閉じる">✕</button>' : ''}<div class="hwC"><h2>${h}</h2><p>${t}</p><small>${s}</small></div><div class="hwD">${P.map((_, i) => `<i class="${i === n ? 'on' : ''}"></i>`).join('')}</div><div class="hwG">${n ? '<button class="bk">もどる</button>' : ''}<button class="go">${last ? (free ? '閉じる' : '打ってみる') : '次へ'}</button></div>`;
    q('.go').onclick = () => { if (last) return close(); n++; show(); }; if (n) q('.bk').onclick = () => { n--; show(); }; if (free) q('.hwX').onclick = close;
  }
  function open(f) { free = !!f; n = 0; show(); el.classList.add('on'); }
  let x0 = null; el.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });      // 横に払ってもめくれる
  el.addEventListener('touchend', (e) => { if (x0 == null) return; const d = e.changedTouches[0].clientX - x0; x0 = null; if (d < -50 && n < P.length - 1) { n++; show(); } else if (d > 50 && n) { n--; show(); } });
  // 説明を見ている間は、キーボードで台が回らないようにする
  ['keydown', 'keyup'].forEach(k => window.addEventListener(k, (e) => { if (el.classList.contains('on') && e.code === 'Space') { e.stopPropagation(); } }, true));
  const head = document.querySelector('#mHow .sheetHead, #howModal > div > div:first-child');
  if (head) { head.insertAdjacentHTML('afterend', '<button class="hwOpen">▶ 絵で見る遊び方</button>'); head.nextElementSibling.onclick = () => open(true); }
  window.KAHowTo = { open };
  if (KA.spinsAtSit > 0 && !KA.trying) mark();      // もう打っている人には出さない
  if (!seen()) open(false);
})();
