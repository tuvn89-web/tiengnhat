import { esc, rubyHTML, reading, rich, richParas, plain, textMatcher } from './util.js';
import { appendChunks } from './lazy.js';
import { D, LEVELS, CTX } from './data.js';
import { status, dueDirs, errCount, stats, setLearned } from './srs.js';
import { bindSay, sayBtn, emptyState } from './ui.js';
import { gtabs, simLearned } from './gdrill.js';
import { formsForGrammar } from './forms.js';
import { grammarTemplates } from './practice.js';

const ST = { new: 'Chưa học', learning: 'Đang học', known: 'Đã thuộc' };
const row = g => `<li><a class="row" href="#/nguphap/${encodeURIComponent(g.id)}">
  <span class="row-jp" lang="ja">${rich(g.pattern)}</span><span class="row-vi">${rich(g.meaning)}</span>
  <span class="dot dot-${status(g)}" title="${ST[status(g)]}${dueDirs(g).length ? ' · đến hạn ôn' : ''}"></span></a></li>`;

// v76: danh sách gọn — ô tìm (mẫu, nghĩa, câu ví dụ), tab cấp, mỗi mẫu một dòng (nghĩa cắt một dòng)
const foldG = t => String(t || '').normalize('NFKC').toLowerCase().replace(/[〜~～]/g, '');
let _gix = null, _gixK = '';
const gIndex = () => {
  const k = `${D.grammar.length}:${D.items.size}`;
  if (_gix && _gixK === k) return _gix;
  _gix = D.grammar.map(g => ({ g, h: foldG(`${plain(g.pattern)} ${plain(g.meaning || '')} ${(g.ex || []).map(e => plain(e.jp) + ' ' + (e.vi || '')).join(' ')}`) }));
  _gixK = k;
  return _gix;
};
export function renderGrammarList(view) {
  if (!D.grammar.length) { view.innerHTML = `<h1 class="h1">Ngữ pháp</h1>${gtabs('list')}` + emptyState('Chưa có gói ngữ pháp nào. Mở app khi có mạng để tải dữ liệu, hoặc bật lại nhóm gói đã tắt ở trang Dữ liệu.', '<a class="btn btn-primary" href="#/dulieu">Mở Dữ liệu</a>'); return; }
  const st = stats(D.grammar);
  const hard = D.grammar.filter(g => errCount(g) > 0).sort((a, b) => errCount(b) - errCount(a)).slice(0, 5);
  const lvls = LEVELS.filter(l => D.grammar.some(g => g.level === l));
  let tab = (() => { try { return sessionStorage.getItem('tn-gl-tab') || 'all'; } catch { return 'all'; } })();
  if (tab !== 'all' && !lvls.includes(tab)) tab = 'all';
  view.innerHTML = `<h1 class="h1">Ngữ pháp</h1>${gtabs('list')}
    <p class="muted small">${st.total} mẫu · đã thuộc ${st.known} · đang học ${st.learning}${st.due ? ` · <b>${st.due} mẫu đến hạn ôn</b>` : ''}.</p>
    <input class="input search" type="search" placeholder="Tìm: 〜てしまう, “lỡ”, câu ví dụ…" aria-label="Tìm mẫu ngữ pháp" autocomplete="off">
    <div class="chips gl-tabs" role="tablist">${[['all', 'Tất cả'], ...lvls.map(l => [l, l])].map(([k, l]) => `<button type="button" class="chip" data-gtab="${k}" aria-pressed="${k === tab}">${l}</button>`).join('')}</div>
    <div class="gl-body"></div>`;
  const body = view.querySelector('.gl-body'), q = view.querySelector('.search');
  let gen = 0;
  const draw = async () => {
    const my = ++gen, s = foldG(q.value.trim());
    if (s) {
      const M = textMatcher(s);
      const pat = g => (M.pre(foldG(plain(g.pattern))) ? 0 : M.whole(foldG(plain(g.meaning || ''))) ? 1 : 2);
      const inTab = x => tab === 'all' || x.g.level === tab;
      let res = gIndex().filter(x => inTab(x) && M.whole(x.h)); // "cá" khớp nguyên chữ, không ra "cách"
      if (!res.length) res = gIndex().filter(x => inTab(x) && M.pre(x.h));
      res = res.map(x => x.g).sort((a, b) => pat(a) - pat(b));
      body.innerHTML = `<p class="small muted">${res.length} mẫu có “${esc(q.value.trim())}”</p><ul class="rows glist"></ul>`;
      await appendChunks(body.querySelector('ul'), res, row, { first: 20, alive: () => my === gen });
      return;
    }
    const by = (tab === 'all' ? lvls : [tab]).map(l => [l, D.grammar.filter(g => g.level === l)]);
    body.innerHTML = `${tab === 'all' && hard.length ? `<section class="glevel"><h2 class="h2">Mẫu hay sai</h2><ul class="rows glist">${hard.map(row).join('')}</ul></section>` : ''}
      ${by.map(([l, a]) => `<section class="glevel"><h2 class="h2">${l} <small>${a.length} mẫu</small></h2><ul class="rows glist" data-gl="${l}"></ul></section>`).join('')}`;
    // v40: hàng trăm mẫu ghép dần từng mẻ, từ cấp đầu xuống
    for (const [l, arr] of by) {
      const ul = body.querySelector(`[data-gl="${l}"]`);
      if (!ul || my !== gen || !(await appendChunks(ul, arr, row, { first: l === by[0][0] ? 14 : 0, alive: () => my === gen }))) return;
    }
  };
  let qt = 0;
  q.addEventListener('input', () => { clearTimeout(qt); qt = setTimeout(draw, 160); });
  view.querySelector('.gl-tabs').addEventListener('click', e => {
    const b = e.target.closest('[data-gtab]'); if (!b) return;
    tab = b.dataset.gtab; try { sessionStorage.setItem('tn-gl-tab', tab); } catch { }
    view.querySelectorAll('[data-gtab]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    draw();
  });
  draw();
}

// B1: mẫu gắn với thể động từ (〜ている, 受身形, 〜てしまう…) hoặc có khuôn câu riêng → luyện thể đó với động từ của mình
const formsBtn = (g, block) => (formsForGrammar(g).length || grammarTemplates(g).length ? `<a class="btn btn-ghost${block ? ' btn-block' : ''}" href="#/luyen/chia?g=${encodeURIComponent(g.id)}">Luyện thể này với động từ của tôi</a>` : '');
export function renderGrammar(view, id) {
  const g = D.items.get(id);
  if (!g) { view.innerHTML = emptyState('Không tìm thấy mẫu ngữ pháp này.', '<a class="btn btn-ghost" href="#/nguphap">Về danh sách</a>'); return; }
  const sim = simLearned([g], 3); // v51: mẫu dễ nhầm đã học → luyện trộn
  view.innerHTML = `<article class="gram">
    <a class="back" href="#/nguphap">Danh sách ngữ pháp</a>
    <header class="gram-head">
      <h1 class="gram-pattern" lang="ja">${rich(g.pattern)}</h1>
      <span class="label-lv">${esc(g.level)}</span>
    </header>
    <p class="gram-meaning">${rich(g.meaning)}</p>
    <div class="row-btns wrap"><a class="btn btn-primary" href="#/nguphap/luyen?g=${encodeURIComponent(g.id)}">Luyện mẫu này</a>${/^caunoi-0[23]$/.test(g._pack || '') ? `<a class="btn btn-primary" href="#/gocau/${encodeURIComponent(g.id)}">Gỡ câu 2 bước</a>` : ''}${formsBtn(g)}</div>

    <h2 class="h2">Cấu trúc</h2>
    <ul class="gram-struct">${(g.structure || []).map(s => `<li>${rich(s)}</li>`).join('')}</ul>

    <h2 class="h2">Giải thích</h2>
    <div class="prose">${richParas(g.explain)}</div>

    ${g.casual ? `<h2 class="h2">Khi nói nhanh, nói tắt</h2><div class="prose">${richParas(g.casual)}</div>` : ''}

    ${(g.compare || []).length ? `<h2 class="h2">Dễ nhầm với</h2><dl class="gram-cmp">${g.compare.map(c => `<dt lang="ja">${rich(c.pattern)}</dt><dd>${rich(c.diff)}</dd>`).join('')}</dl>` : ''}

    ${(g.mistakes || []).length ? `<h2 class="h2">Lỗi hay mắc</h2><ul class="gram-mis">${g.mistakes.map(m => `<li>${rich(m)}</li>`).join('')}</ul>` : ''}

    <h2 class="h2">${(g.ex || []).length} câu ví dụ <small>từ dễ đến khó</small></h2>
    <ol class="gram-ex">${(g.ex || []).map(e => `<li>
      <div class="ex-row"><p class="ex-jp" lang="ja" data-vi="${esc(e.vi || '')}">${rubyHTML(e.jp, true)}</p>${sayBtn(reading(e.jp))}</div>
      <p class="ex-vi">${esc(e.vi)} <span class="tag">${esc(CTX[e.ctx] || e.ctx || '')}</span></p></li>`).join('')}</ol>
    <section class="card g-next">
      <p class="sub-label">Đọc xong bài giảng thì làm tiếp</p>
      <div class="row-btns stack">
        <a class="btn btn-primary btn-block" href="#/nguphap/hieu?g=${encodeURIComponent(g.id)}">① Hiểu: 4 câu chọn nghĩa</a>
        <a class="btn btn-ghost btn-block" href="#/nguphap/luyen?g=${encodeURIComponent(g.id)}">② Dùng: luyện mẫu này</a>
        ${sim.length ? `<a class="btn btn-ghost btn-block" href="#/nguphap/tron?g=${encodeURIComponent(g.id)}">③ Luyện trộn với mẫu dễ nhầm: <span lang="ja">${sim.map(x => rich(x.pattern)).join('、')}</span></a><p class="small muted">Trộn mẫu gần nghĩa thì lúc luyện sai nhiều hơn — là bình thường; nhờ vậy phân biệt được và nhớ lâu hơn.</p>` : ''}
        ${formsBtn(g, true)}</div>
      ${status(g) === 'new' ? '<button type="button" class="btn btn-ghost btn-sm" data-act="glearned">Đánh dấu đã học (không làm bài)</button>' : '<p class="small muted gdone">✓ Đã học mẫu này — sẽ ôn theo lịch.</p>'}</section>
  </article>`;
  bindSay(view);
  import('./gnhom.js').then(m => m.groupChip(view, g)).catch(() => { }); // v54: nhóm chức năng của mẫu
  const gl = view.querySelector('[data-act=glearned]');
  if (gl) gl.onclick = async () => { await setLearned(g, 'learned'); gl.replaceWith(Object.assign(document.createElement('p'), { className: 'small muted gdone', textContent: '✓ Đã học mẫu này — sẽ ôn theo lịch.' })); };
}
