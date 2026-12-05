// v86 (E18): QUÁN NGỮ · THÀNH NGỮ BỐN CHỮ · TỤC NGỮ — có âm Hán Việt và câu Việt tương đương.
// Dữ liệu: data/thanhngu.json (N5–N4) + appdata.thanhngu của các cấp đã mở. Trang tra + bài luyện "Ghép nghĩa".
// Mỗi mục: {id, kind: kanyo|yoji|koto, lv, jp, hv, vi, vn, ex:{jp,vi}, note, g?: [nhóm gần nghĩa]}
import { esc, rich, plain, reading, shuffle } from './util.js';
import { chips, readChips, readChip } from './ui.js';
import { opt } from './drill.js';
import { sayBtn, bindSay } from './ui.js';

let DATA = null;
export async function loadThanhNgu() {
  if (DATA) return DATA;
  try { const { appData } = await import('./lock.js'); DATA = await appData('thanhngu', { items: [] }); }
  catch { DATA = { items: [] }; }
  return DATA;
}
const KINDS = [['kanyo', 'Quán ngữ'], ['yoji', 'Thành ngữ 4 chữ'], ['koto', 'Tục ngữ']];
const fold = s => String(s || '').normalize('NFKC').toLowerCase();
// g: các nhóm gần nghĩa (mảng) — hai mục chung nhóm không làm đáp án nhiễu của nhau
const grp = x => [].concat(x.g || []);
const near = (a, b) => grp(a).some(k => grp(b).includes(k));

const cardHTML = x => `<li class="tn-item"><div class="tn-h"><span class="tn-jp" lang="ja">${rich(x.jp)}</span>${sayBtn(reading(x.jp))}</div>
  ${x.hv ? `<p class="tn-hv">${esc(x.hv)}</p>` : ''}
  <p class="tn-vi"><b>${esc(x.vi)}</b>${x.vn ? ` <span class="muted">≈ ${esc(x.vn)}</span>` : ''}</p>
  ${x.ex ? `<p class="tn-ex"><span lang="ja">${rich(x.ex.jp)}</span>${sayBtn(reading(x.ex.jp))}<br><small class="muted">${esc(x.ex.vi)}</small></p>` : ''}
  ${x.note ? `<p class="small muted">${rich(x.note)}</p>` : ''}</li>`;

export async function renderThanhNgu(view, tab = '') {
  view.innerHTML = '<p class="muted">Đang mở…</p>';
  const d = await loadThanhNgu();
  if (!view.isConnected) return;
  let cur = tab || (() => { try { return sessionStorage.getItem('tn-tng') || 'kanyo'; } catch { return 'kanyo'; } })();
  view.innerHTML = `<h1 class="h1">Quán ngữ · thành ngữ</h1>
    <p class="muted">Cách nói cố định người Nhật hay dùng — nhiều câu có âm Hán Việt và câu Việt tương đương. <a href="#/luyen/thanhngu">Luyện ghép nghĩa ›</a></p>
    <input type="search" class="input tn-q" placeholder="Tìm (chữ Nhật, âm Hán Việt hoặc nghĩa)" aria-label="Tìm quán ngữ, thành ngữ" autocomplete="off">
    <div class="chips gl-tabs" role="tablist">${KINDS.map(([k, l]) => `<button type="button" class="chip" data-k="${k}" aria-pressed="${k === cur}">${esc(l)} <small>${d.items.filter(x => x.kind === k).length}</small></button>`).join('')}</div>
    <ul class="tn-list"></ul>`;
  const list = view.querySelector('.tn-list'), q = view.querySelector('.tn-q');
  const draw = () => {
    const f = fold(q.value.trim());
    const xs = d.items.filter(x => (f ? [plain(x.jp), reading(x.jp), x.hv, x.vi, x.vn].some(t => fold(t).includes(f)) : x.kind === cur));
    list.innerHTML = xs.map(cardHTML).join('') || '<p class="muted">Không thấy mục nào.</p>';
  };
  view.querySelector('.gl-tabs').onclick = e => {
    const b = e.target.closest('[data-k]'); if (!b) return;
    cur = b.dataset.k; try { sessionStorage.setItem('tn-tng', cur); } catch { }
    view.querySelectorAll('.gl-tabs [data-k]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    q.value = ''; draw();
  };
  let t = 0; q.oninput = () => { clearTimeout(t); t = setTimeout(draw, 180); };
  bindSay(view);
  draw();
}

// bài luyện: thấy câu Nhật → chọn nghĩa; hoặc thấy nghĩa → chọn câu Nhật
export async function renderLuyenThanhNgu(view, ctx) {
  const d = await loadThanhNgu();
  const { setupPage } = await import('./practice.js');
  const build = ({ ks, dir, count }) => {
    const pool = d.items.filter(x => ks.includes(x.kind));
    return shuffle(pool).slice(0, count).map(x => {
      const others = shuffle(pool.filter(y => y.id !== x.id && y.vi !== x.vi && !near(x, y))).slice(0, 3);
      const d2 = dir === 'mix' ? (Math.random() < .5 ? 'jv' : 'vj') : dir;
      const after = `<p lang="ja">${rich(x.jp)}${x.hv ? ` <small>${esc(x.hv)}</small>` : ''}</p><p>${esc(x.vi)}${x.vn ? ` ≈ ${esc(x.vn)}` : ''}</p>${x.ex ? `<p class="small"><span lang="ja">${rich(x.ex.jp)}</span><br>${esc(x.ex.vi)}</p>` : ''}`;
      return d2 === 'jv'
        ? { kind: 'choice', tag: 'Quán ngữ · thành ngữ', level: x.lv, prompt: `<p class="prompt-jp" lang="ja">${rich(x.jp)}</p>`, hint: 'Chọn nghĩa', say: reading(x.jp),
          opts: shuffle([opt('ok', esc(x.vi), false), ...others.map((y, i) => opt('x' + i, esc(y.vi), false))]), answer: 'ok', after }
        : { kind: 'choice', tag: 'Quán ngữ · thành ngữ', level: x.lv, prompt: `<p class="prompt-vi">${esc(x.vi)}${x.vn ? `<br><small class="muted">≈ ${esc(x.vn)}</small>` : ''}</p>`, hint: 'Chọn câu tiếng Nhật',
          opts: shuffle([opt('ok', rich(x.jp)), ...others.map((y, i) => opt('x' + i, rich(y.jp)))]), answer: 'ok', after };
    }).filter(q => q.opts.length >= 3);
  };
  setupPage(view, ctx, {
    key: 'pThanhNgu', title: 'Ghép nghĩa quán ngữ · thành ngữ', route: '#/luyen/thanhngu',
    intro: 'Thấy câu tiếng Nhật → chọn nghĩa, hoặc thấy nghĩa → chọn câu tiếng Nhật.',
    fields: `<fieldset><legend>Loại</legend>${chips('ks', KINDS, KINDS.map(k => k[0]), true)}</fieldset>
      <fieldset><legend>Chiều</legend>${chips('dir', [['mix', 'Trộn'], ['jv', 'Nhật → Việt'], ['vj', 'Việt → Nhật']], 'mix', false)}</fieldset>`,
    read: f => ({ ks: readChips(f, 'ks'), dir: readChip(f, 'dir') }),
    build, empty: 'Chọn ít nhất một loại.',
  });
}
