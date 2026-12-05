// v83 (E4): NGHE TIẾNG HYOGO — từ và câu tiếng Kansai / Harima / Kobe hay nghe ở xưởng, quán, hàng xóm, kèm câu chuẩn và nghĩa.
// Mục đích là NGHE HIỂU (không dạy nói theo). Trang tra #/hyogo (Từ · Câu) + bài "Nghe tiếng Hyogo → chọn câu chuẩn" #/luyen/hyogo.
// Đáp án nhiễu là cách hiểu sai hay gặp (〜へん là "không", 〜とう là "đang / đã", えらい là "mệt"…), có giải thích.
// Dữ liệu: data/hyogo.json (dữ liệu riêng của app).
import { esc, rich, plain, reading, shuffle } from './util.js';
import { chips, readChips, readChip, sayBtn, bindSay } from './ui.js';
import { opt } from './drill.js';
import { ttsReady } from './tts.js';
import { kvGet } from './db.js';

let P = null;
export const loadHyogo = () => P || (P = fetch('data/hyogo.json').then(r => (r.ok ? r.json() : {})).catch(() => ({})).then(d => ({ words: d.words || [], sents: d.sents || [] })));
const AREA = { kansai: 'Kansai', harima: 'Harima (Himeji)', kobe: 'Kobe' };
const CTX = [['xuong', 'Chỗ làm'], ['doisong', 'Đời sống'], ['tro', 'Chuyện phiếm']];
const fold = s => String(s || '').normalize('NFKC').toLowerCase();

const wordHTML = w => `<li class="hg-w"><div class="hg-h"><b lang="ja">${rich(w.jp)}</b>${sayBtn(reading(w.jp))} <span class="muted">=</span> <span lang="ja">${rich(w.std)}</span>
  <small class="hg-tag">${esc(AREA[w.area] || 'Kansai')}${w.kind ? ' · ' + esc(w.kind) : ''}</small></div>
  <p class="hg-vi">${esc(w.vi)}</p>
  ${w.ex ? `<p class="hg-ex"><span lang="ja">${rich(w.ex.jp)}</span>${sayBtn(reading(w.ex.jp))}<br><small class="muted" lang="ja">${rich(w.ex.std)}</small><br><small>${esc(w.ex.vi)}</small></p>` : ''}
  ${w.note ? `<p class="small muted">${rich(w.note)}</p>` : ''}</li>`;
const sentHTML = s => `<li class="hg-s"><p class="small muted">${esc(s.who || '')}${s.area && s.area !== 'kansai' ? ` · ${esc(AREA[s.area] || '')}` : ''}</p>
  <p class="hg-jp"><span lang="ja">${rich(s.jp)}</span>${sayBtn(reading(s.jp))}</p>
  <p class="hg-std"><small class="muted">Câu chuẩn:</small> <span lang="ja">${rich(s.std)}</span></p>
  <p>${esc(s.vi)}</p>${s.note ? `<p class="small muted">${rich(s.note)}</p>` : ''}</li>`;

export async function renderHyogo(view) {
  view.innerHTML = '<p class="muted">Đang mở…</p>';
  const d = await loadHyogo();
  if (!view.isConnected) return;
  let tab = (() => { try { return sessionStorage.getItem('tn-hg-tab') || 'tu'; } catch { return 'tu'; } })();
  view.innerHTML = `<h1 class="h1">Tiếng Hyogo ở xưởng</h1>
    <p class="muted">Cách nói Kansai, vùng Harima (quanh Himeji) và Kobe hay nghe ở chỗ làm, ở quán, với hàng xóm — kèm câu chuẩn và nghĩa. Học để <b>nghe hiểu</b>; khi nói với cấp trên, khách vẫn dùng tiếng chuẩn. <a href="#/luyen/hyogo">Luyện nghe ›</a></p>
    <input type="search" class="input hg-q" placeholder="Tìm (tiếng địa phương, câu chuẩn hoặc nghĩa)" aria-label="Tìm tiếng Hyogo" autocomplete="off">
    <div class="chips hg-tabs" role="tablist"><button type="button" class="chip" data-t="tu" aria-pressed="${tab === 'tu'}">Từ <small>${d.words.length}</small></button>${CTX.map(([k, l]) => `<button type="button" class="chip" data-t="${k}" aria-pressed="${tab === k}">${esc(l)} <small>${d.sents.filter(s => s.ctx === k).length}</small></button>`).join('')}</div>
    <ul class="hg-list"></ul>`;
  const list = view.querySelector('.hg-list'), q = view.querySelector('.hg-q');
  const draw = () => {
    const f = fold(q.value.trim());
    if (f) {
      const ws = d.words.filter(w => [plain(w.jp), reading(w.jp), plain(w.std), w.vi].some(t => fold(t).includes(f)));
      const ss = d.sents.filter(s => [plain(s.jp), plain(s.std), s.vi].some(t => fold(t).includes(f)));
      list.innerHTML = ws.map(wordHTML).join('') + ss.map(sentHTML).join('') || '<p class="muted">Không thấy mục nào.</p>';
      return;
    }
    list.innerHTML = tab === 'tu' ? d.words.map(wordHTML).join('') : d.sents.filter(s => s.ctx === tab).map(sentHTML).join('') || '<p class="muted">Chưa có câu.</p>';
  };
  view.querySelector('.hg-tabs').onclick = e => {
    const b = e.target.closest('[data-t]'); if (!b) return;
    tab = b.dataset.t; try { sessionStorage.setItem('tn-hg-tab', tab); } catch { }
    view.querySelectorAll('.hg-tabs [data-t]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    q.value = ''; draw();
  };
  let t = 0; q.oninput = () => { clearTimeout(t); t = setTimeout(draw, 180); };
  bindSay(view);
  draw();
}

function questions(d, { cs, mode, how, count }) {
  const pool = d.sents.filter(s => cs.includes(s.ctx));
  const listen = how === 'nghe' && ttsReady();
  const qs = [];
  for (const s of shuffle(pool)) {
    const m = mode === 'mix' ? (Math.random() < .5 ? 'std' : 'vi') : mode;
    const after = `<div class="hg-after"><p lang="ja">${rich(s.jp)}</p><p class="small"><span class="muted">Câu chuẩn:</span> <span lang="ja">${rich(s.std)}</span></p><p class="small">${esc(s.vi)}</p>${s.note ? `<p class="small muted">${rich(s.note)}</p>` : ''}</div>`;
    const prompt = `<p class="small muted">${esc(s.who || '')}</p>${listen ? '' : `<p class="prompt-jp" lang="ja">${rich(s.jp)}</p>`}`;
    const bad = (s.bad || []).filter(b => b.std && plain(b.std) !== plain(s.std));
    if (m === 'std') {
      const ws = bad.map(b => b.std);
      if (ws.length < 2) { for (const y of shuffle(pool)) { if (ws.length >= 2) break; if (y.id !== s.id && plain(y.std) !== plain(s.std)) ws.push(y.std); } }
      const why = bad.filter(b => b.why).map(b => `<li><span lang="ja">${rich(b.std)}</span> — ${rich(b.why)}</li>`).join('');
      qs.push({ kind: 'choice', tag: 'Tiếng Hyogo → câu chuẩn', level: s.lv, prompt, hint: 'Chọn câu chuẩn cùng nghĩa', say: reading(s.jp), autoSay: listen,
        opts: shuffle([opt('ok', rich(s.std)), ...ws.slice(0, 3).map((w, i) => opt('x' + i, rich(w)))]), answer: 'ok', after: after + (why ? `<ul class="small hg-why">${why}</ul>` : '') });
    } else {
      const ws = bad.filter(b => b.vi).map(b => b.vi);
      for (const y of shuffle(pool)) { if (ws.length >= 3) break; if (y.id !== s.id && y.vi !== s.vi && !ws.includes(y.vi)) ws.push(y.vi); }
      if (ws.length < 2) continue;
      qs.push({ kind: 'choice', tag: 'Tiếng Hyogo → nghĩa', level: s.lv, prompt, hint: 'Chọn nghĩa', say: reading(s.jp), autoSay: listen,
        opts: shuffle([opt('ok', esc(s.vi), false), ...ws.slice(0, 3).map((w, i) => opt('x' + i, esc(w), false))]), answer: 'ok', after });
    }
    if (qs.length >= count) break;
  }
  return qs;
}

export async function renderLuyenHyogo(view, ctx) {
  const d = await loadHyogo();
  const { setupPage } = await import('./practice.js');
  const saved = await kvGet('pHyogo', {});
  const cs = CTX.filter(([k]) => d.sents.some(s => s.ctx === k));
  setupPage(view, ctx, {
    key: 'pHyogo', title: 'Nghe tiếng Hyogo', route: '#/luyen/hyogo',
    intro: 'Nghe (hoặc đọc) câu tiếng Kansai / Harima / Kobe → chọn câu chuẩn cùng nghĩa, hoặc chọn nghĩa. Đáp án sai là những cách hiểu nhầm hay gặp.',
    fields: `<fieldset><legend>Ở đâu</legend>${chips('cs', cs, saved.cs || cs.map(c => c[0]), true)}</fieldset>
      <fieldset><legend>Kiểu câu</legend>${chips('mode', [['mix', 'Trộn'], ['std', 'Chọn câu chuẩn'], ['vi', 'Chọn nghĩa']], saved.mode || 'mix', false)}</fieldset>
      <fieldset><legend>Cách hỏi</legend>${chips('how', [['nghe', 'Nghe (ẩn chữ)'], ['doc', 'Đọc']], saved.how || (ttsReady() ? 'nghe' : 'doc'), false)}</fieldset>`,
    read: f => ({ cs: readChips(f, 'cs'), mode: readChip(f, 'mode'), how: readChip(f, 'how') }),
    build: x => questions(d, x),
    empty: 'Chọn ít nhất một nơi.',
  });
}
