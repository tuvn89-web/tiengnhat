// v84 (E15): CHỌN TỪ TƯỢNG THANH – TƯỢNG HÌNH CHO TÌNH HUỐNG — khoét từ ono khỏi câu ví dụ, chọn từ đúng trong vài từ cùng nhóm.
// Nguồn: các từ pos "ono" trong kho (đã mở theo cấp) và câu ví dụ của chúng.
import { esc, rich, plain, reading, shuffle } from './util.js';
import { chips, readChips } from './ui.js';
import { opt } from './drill.js';
import { D } from './data.js';
import { kvGet } from './db.js';

// 3 nhóm của bộ từ v84; từ ono cũ (nhóm đặt tên khác nhau) gom vào "Từ khác" để lấy đáp án nhiễu trong nhóm, không lấy cả kho
const GROUPS = ['Ở xưởng & bếp', 'Cảm giác cơ thể', 'Đời sống & cảm xúc'];
const SUBS = it => (GROUPS.includes(it.sub) ? it.sub : 'Từ khác');
// khoét lần xuất hiện đầu tiên của từ (ngoài phần furigana trong ngoặc vuông)
function blank(jp, kana) {
  let depth = 0;
  for (let i = 0; i <= jp.length - kana.length; i++) {
    const c = jp[i];
    if (c === '[') depth++; else if (c === ']') depth--;
    if (!depth && jp.startsWith(kana, i)) return jp.slice(0, i) + '＿＿＿' + jp.slice(i + kana.length);
  }
  return null;
}
export function onoWords() { return D.vocab.filter(it => it.pos === 'ono' && (it.ex || []).length); }

function questions({ ss, count }) {
  const all = onoWords(), pool = all.filter(it => ss.includes(SUBS(it)));
  const qs = [];
  for (const it of shuffle(pool)) {
    const k = it.kana || plain(it.kanji);
    const ex = shuffle(it.ex).find(e => blank(e.jp, k));
    if (!ex) continue;
    const near = o => [...(o.confuse || []), ...(o.syn || [])].map(x => (typeof x === 'string' ? x : x?.id)).filter(Boolean);
    const close = new Set(near(it)); // từ dễ nhầm / đồng nghĩa: có thể cũng hợp câu → không lấy làm đáp án nhiễu
    const ok = o => o.id !== it.id && o.vi !== it.vi && !close.has(o.id) && !near(o).includes(it.id);
    const same = all.filter(o => ok(o) && SUBS(o) === SUBS(it));
    const others = shuffle(same.length >= 2 ? same : all.filter(ok)).slice(0, 3);
    if (others.length < 2) continue;
    const after = `<p lang="ja">${rich(ex.jp)}</p><p class="small">${esc(ex.vi || '')}</p><p class="small"><b lang="ja">${esc(k)}</b> — ${esc(it.vi)}${it.note ? `<br><span class="muted">${rich(it.note)}</span>` : ''}</p>`;
    qs.push({ kind: 'choice', tag: 'Từ tượng thanh', level: it.level, prompt: `<p class="prompt-jp" lang="ja">${rich(blank(ex.jp, k))}</p><p class="prompt-vi">${esc(ex.vi || '')}</p>`, hint: 'Chọn từ hợp với câu', say: reading(ex.jp),
      opts: shuffle([opt('ok', esc(k)), ...others.map((o, i) => opt('x' + i, esc(o.kana || plain(o.kanji))))]), answer: 'ok', after, wid: it.id });
    if (qs.length >= count) break;
  }
  return qs;
}

export async function renderLuyenOno(view, ctx) {
  const { setupPage } = await import('./practice.js');
  const subs = [...new Set(onoWords().map(SUBS))].map(s => [s, s]);
  const saved = await kvGet('pOno', {});
  setupPage(view, ctx, {
    key: 'pOno', title: 'Chọn từ tượng thanh cho tình huống', route: '#/luyen/ono',
    intro: `Câu ví dụ bị khoét một từ tượng thanh – tượng hình (ぬるぬる, ずきずき, ぎりぎり…) → chọn từ hợp nhất. Hiện có ${onoWords().length} từ theo cấp đã mở.`,
    fields: subs.length ? `<fieldset><legend>Nhóm</legend>${chips('ss', subs, saved.ss || subs.map(s => s[0]), true)}</fieldset>` : '<p class="muted">Chưa có từ tượng thanh nào.</p>',
    read: f => ({ ss: readChips(f, 'ss') }),
    build: questions, empty: 'Chưa ra được câu: cần chọn ít nhất một nhóm, và có ít nhất 3 từ tượng thanh theo cấp đã mở.',
  });
}
