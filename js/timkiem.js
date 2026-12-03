// v76: Ô TÌM CHUNG (kính lúp trên thanh trên) — một ô cho cả app: bóc tách dạng đã chia, từ, chữ Hán, mẫu ngữ pháp, bài học, trang Các thể.
// Kết quả xếp theo nhóm; chạm từ / chữ / mẫu → mở bảng thông tin như ở mọi nơi khác; chạm bài, trang → mở trang đó.
// Nút Back của điện thoại đóng ô tìm (không rời trang đang xem).
import { D } from './data.js';
import { esc, rich, plain, icon, wordHTML, textMatcher } from './util.js';

const fold = t => String(t || '').normalize('NFKC').toLowerCase().replace(/[〜~～]/g, '').trim();
const JP = /[぀-ヿ一-鿿]/;
let wrap = null, pendingGo = '', onPop = null, onHash = null;

function close(viaPop = false) {
  if (!wrap) return;
  wrap.remove(); wrap = null;
  removeEventListener('popstate', onPop); removeEventListener('hashchange', onHash);
  if (!viaPop && history.state?.tnSearch) history.back();
}
export function openSearch() {
  if (wrap) return;
  wrap = document.createElement('div');
  wrap.className = 'gs-wrap';
  wrap.setAttribute('role', 'dialog'); wrap.setAttribute('aria-label', 'Tìm trong cả app');
  wrap.innerHTML = `<div class="gs-bar"><button type="button" class="icon-btn gs-x" aria-label="Đóng ô tìm">${icon('back')}</button>
    <input type="search" class="input gs-in" placeholder="Tìm từ, chữ Hán, mẫu, bài học, dạng chia…" aria-label="Tìm trong cả app" autocomplete="off" enterkeyhint="search"></div>
    <div class="gs-res"><p class="small muted">Gõ tiếng Việt, kana, chữ Hán hoặc một dạng đã chia (vd. <span lang="ja">運ばれてた</span>, <span lang="ja">食べさせられなかった</span>).</p></div>`;
  document.body.append(wrap);
  try { history.pushState({ ...(history.state || {}), tnSearch: 1 }, ''); } catch { }
  onPop = () => { close(true); if (pendingGo) { const h = pendingGo; pendingGo = ''; location.hash = h; } };
  onHash = () => close(true);
  addEventListener('popstate', onPop);
  addEventListener('hashchange', onHash);
  const inp = wrap.querySelector('.gs-in'), res = wrap.querySelector('.gs-res');
  setTimeout(() => inp.focus(), 50);
  wrap.querySelector('.gs-x').onclick = () => close();
  wrap.addEventListener('keydown', e => { if (e.key === 'Escape' && !document.querySelector('.sheet-wrap')) close(); });
  let t = 0;
  inp.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => run(inp.value, res), 220); });
  wrap.addEventListener('click', e => {
    const a = e.target.closest('a[data-go]');
    if (!a) return; // từ, chữ, mẫu: bộ chạm chung của app mở bảng thông tin
    e.preventDefault();
    pendingGo = a.getAttribute('href');
    if (history.state?.tnSearch) history.back(); else { close(true); location.hash = pendingGo; pendingGo = ''; }
  });
}

async function run(text, box) {
  const q = fold(text);
  if (!q) { box.innerHTML = ''; return; }
  const groups = [];
  // bóc tách dạng đã chia (chỉ khi gõ chữ Nhật)
  if (JP.test(text)) {
    const T = await import('./tracthe.js');
    await T.loadCacThe();
    const b = T.analyze(text);
    if (b && !b.r.dict) groups.push(['Bóc tách dạng', `<div class="gs-card">${T.analyzeHTML(text)}</div>`]);
  }
  // từ
  const M = textMatcher(q);
  let wv = [];
  for (const it of D.vocab) {
    const k = fold(it.kanji || ''), kn = fold(it.kana || ''), vi = fold(it.vi || ''), hv = fold(it.hv || '');
    const sc = k === q || kn === q ? 0 : k.startsWith(q) || kn.startsWith(q) ? 1 : k.includes(q) || kn.includes(q) ? 2 : vi.replace(/[（(][^)）]*[)）]/g, '').split(/[,;]/).some(x => x.trim() === q) ? 1 : M.whole(vi) ? 3 : M.whole(hv) ? 4 : M.pre(vi) || M.pre(hv) ? 5 : -1;
    if (sc >= 0) wv.push([sc, it]);
  }
  if (wv.some(x => x[0] <= 4)) wv = wv.filter(x => x[0] !== 5); // có khớp nguyên chữ thì bỏ khớp đầu chữ ("cá" không ra "cái")
  wv.sort((a, b) => a[0] - b[0] || (a[1].kana || '').length - (b[1].kana || '').length);
  if (wv.length) groups.push([`Từ · ${wv.length}`, `<ul class="xl">${wv.slice(0, 8).map(([, it]) => `<li class="xw"><button type="button" class="xw-b" data-wopen="${esc(it.id)}"><span class="xw-jp" lang="ja">${wordHTML(it, 'furi')}</span><span class="xw-vi">${esc(it.vi)}<small class="muted"> · ${esc(it.level || '')}</small></span></button></li>`).join('')}</ul>${wv.length > 8 ? `<a class="small" href="#/kho" data-go>Xem thêm trong Kho từ ›</a>` : ''}`]);
  // chữ Hán
  const ks = [...new Set([...text].filter(c => D.kanjiByChar.has(c)))].map(c => D.kanjiByChar.get(c));
  if (!ks.length && !JP.test(text)) for (const k of D.kanji) { if (fold(k.hv) === q || fold(k.nghia || '').split(/[,;]/).some(x => x.trim() === q)) ks.push(k); if (ks.length >= 6) break; }
  if (ks.length) groups.push(['Chữ Hán', `<div class="gs-ks">${ks.slice(0, 8).map(k => `<button type="button" class="ktile" data-kopen="${esc(k.char)}" data-bare><span class="ktile-c" lang="ja">${esc(k.char)}</span><span class="ktile-hv">${esc(k.hv)}</span></button>`).join('')}</div>`]);
  // mẫu ngữ pháp
  const gOK = m => g => m(fold(plain(g.pattern))) || m(fold(plain(g.meaning || '')));
  let gs = D.grammar.filter(gOK(M.whole));
  if (!gs.length) gs = D.grammar.filter(gOK(M.pre));
  gs = gs.slice(0, 6);
  if (gs.length) groups.push(['Ngữ pháp', `<ul class="xl">${gs.map(g => `<li class="xg"><button type="button" class="xw-b" data-gopen="${esc(g.id)}"><span class="xw-jp" lang="ja">${rich(g.pattern)}</span><span class="xw-vi">${rich(g.meaning || '')}<small class="muted"> · ${esc(g.level || '')}</small></span></button></li>`).join('')}</ul>`]);
  // bài học
  const R = await import('./roadmap.js');
  const ls = R.searchLessons ? R.searchLessons(text).slice(0, 5) : [];
  if (ls.length) groups.push(['Bài học', `<ul class="lessons">${ls.map(({ x, hit }) => `<li class="ls"><a href="#/bai/${encodeURIComponent(x.id)}" data-go><span class="ls-n">${x.n}</span><span class="ls-t"><b><span class="ls-lv">${esc(x.level)}</span> ${rich(x.title)}</b>${hit ? `<small>${esc(hit)}</small>` : ''}</span></a></li>`).join('')}</ul>`]);
  // trang Các thể
  const T = await import('./tracthe.js');
  const ps = ((await T.loadCacThe()).pages || []).filter(p => M.pre(fold(p.vi + ' ' + p.title + ' ' + plain(p.jp || '')))).slice(0, 4);
  if (ps.length) groups.push(['Các thể', `<ul class="xl">${ps.map(p => `<li class="xg"><a class="xw-b" href="#/cacthe/y/${esc(p.k)}" data-go><span class="xw-jp">${esc(p.title)}</span><span class="xw-vi" lang="ja">${rich(p.jp || '')}</span></a></li>`).join('')}</ul>`]);
  if (!wrap || box !== wrap.querySelector('.gs-res')) return;
  box.innerHTML = groups.length ? groups.map(([h, b]) => `<section class="gs-g"><h2 class="sub-label">${esc(h)}</h2>${b}</section>`).join('') : `<p class="muted">Không thấy gì khớp với “${esc(text.trim())}”.</p>`;
}
