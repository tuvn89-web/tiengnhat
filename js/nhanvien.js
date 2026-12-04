// v80 (E13): "NHÂN VIÊN NÓI GÌ – MÌNH ĐÁP GÌ" — câu nhân viên hay nói ở cửa hàng tiện lợi, quán ăn, siêu thị, ga, bưu điện…
// Hai kiểu câu: (1) nghe / đọc câu nhân viên → chọn nghĩa; (2) biết mình muốn gì → chọn câu đáp tự nhiên.
// Đáp xong có chú thích (vì sao "大丈夫です" ở đây là "không cần"…). Chỉ nghe – chọn, không ghi âm.
// Dữ liệu: data/nhanvien.json (N5–N4) + appdata.nhanvien của các cấp đã mở (lock.js appData()).
// Mục: {id, p (nơi), lv, s (câu nhân viên), sv (nghĩa), y (ý mình), ok {jp, vi}, bad [{jp, vi, why}], note, g (nhóm nghĩa gần nhau)}
import { esc, rich, reading, shuffle } from './util.js';
import { chips, readChips, readChip } from './ui.js';
import { opt } from './drill.js';
import { ttsReady } from './tts.js';
import { kvGet } from './db.js';

let DATA = null;
export async function loadNhanVien() {
  if (DATA) return DATA;
  try { const { appData } = await import('./lock.js'); DATA = await appData('nhanvien', { places: [], items: [] }); }
  catch { DATA = { places: [], items: [] }; }
  return DATA;
}

function questions(d, { ps, kind, how, count }) {
  const pool = d.items.filter(x => ps.includes(x.p));
  const listen = how === 'nghe' && ttsReady();
  const qs = [];
  for (const x of shuffle(pool)) {
    const k = kind === 'mix' ? (Math.random() < .5 ? 'hieu' : 'dap') : kind;
    const staff = `<p class="nv-who small muted">Nhân viên nói:</p>${listen ? '' : `<p class="prompt-jp" lang="ja">${rich(x.s)}</p>`}`;
    const after = `<div class="nv-after"><p lang="ja">${rich(x.s)}</p><p class="small muted">${esc(x.sv)}</p>${x.note ? `<p class="small">${rich(x.note)}</p>` : ''}</div>`;
    if (k === 'hieu') {
      const others = shuffle(pool.filter(y => y.id !== x.id && y.sv !== x.sv && !(x.g && y.g === x.g))).slice(0, 3); // g: nhóm nghĩa gần nhau, không làm nhiễu cho nhau
      if (others.length < 2) continue;
      qs.push({ kind: 'choice', tag: 'Nhân viên nói gì', level: x.lv, prompt: staff, hint: 'Chọn nghĩa câu nhân viên nói', say: reading(x.s), autoSay: listen,
        opts: shuffle([opt('ok', esc(x.sv), false), ...others.map((y, i) => opt('x' + i, esc(y.sv), false))]), answer: 'ok', after });
    } else {
      if (!x.ok || !(x.bad || []).length) continue;
      const why = (x.bad || []).map(b => b.why ? `<li><span lang="ja">${rich(b.jp)}</span> — ${esc(b.why)}</li>` : '').join('');
      qs.push({ kind: 'choice', tag: 'Mình đáp gì', level: x.lv, prompt: `${staff}<p class="prompt-vi">${esc(x.y || 'Bạn đáp thế nào?')}</p>`, hint: 'Chọn câu đáp tự nhiên', say: reading(x.s), autoSay: listen,
        opts: shuffle([opt('ok', rich(x.ok.jp)), ...x.bad.slice(0, 3).map((b, i) => opt('x' + i, rich(b.jp)))]), answer: 'ok',
        after: `<p><b lang="ja">${rich(x.ok.jp)}</b> — ${esc(x.ok.vi || '')}</p>${after}${why ? `<ul class="small nv-why">${why}</ul>` : ''}` });
    }
    if (qs.length >= count) break;
  }
  return qs;
}

export async function renderNhanVien(view, ctx) {
  const d = await loadNhanVien();
  const { setupPage } = await import('./practice.js');
  const saved = await kvGet('pNhanVien', {});
  const places = d.places.filter(p => d.items.some(x => x.p === p.k));
  setupPage(view, ctx, {
    key: 'pNhanVien', title: 'Nhân viên nói gì – mình đáp gì', route: '#/luyen/nhanvien',
    intro: 'Câu nhân viên hay nói ở cửa hàng, quán ăn, ga, bưu điện — nói nhanh, hay dùng kính ngữ. Nghe (hoặc đọc) rồi chọn nghĩa, hoặc chọn câu đáp tự nhiên.',
    fields: `<fieldset><legend>Ở đâu</legend>${chips('ps', places.map(p => [p.k, p.name]), saved.ps || places.map(p => p.k), true)}</fieldset>
      <fieldset><legend>Kiểu câu</legend>${chips('kind', [['mix', 'Trộn'], ['hieu', 'Hiểu câu nhân viên'], ['dap', 'Chọn câu đáp']], saved.kind || 'mix', false)}</fieldset>
      <fieldset><legend>Cách hỏi</legend>${chips('how', [['nghe', 'Nghe (ẩn chữ)'], ['doc', 'Đọc']], saved.how || (ttsReady() ? 'nghe' : 'doc'), false)}</fieldset>`,
    read: f => ({ ps: readChips(f, 'ps'), kind: readChip(f, 'kind'), how: readChip(f, 'how') }),
    build: x => questions(d, x),
    empty: 'Chọn ít nhất một nơi.',
  });
}
