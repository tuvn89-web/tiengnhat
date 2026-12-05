// v86 (E20): LỊCH NHẬT BẢN THEO THÁNG — lễ và phong tục, món ăn theo mùa, thời tiết, giấy tờ hay gặp trong tháng,
// một bài đọc ngắn và khoảng 10 từ. Dữ liệu: data/lichthang.json (dữ liệu riêng của app).
import { esc, rich, reading } from './util.js';
import { sayBtn, bindSay } from './ui.js';
import { D } from './data.js';
import { plain } from './util.js';

let DATA = null;
const load = () => DATA || (DATA = fetch('data/lichthang.json').then(r => (r.ok ? r.json() : { months: [] })).catch(() => ({ months: [] })));
const nowM = () => new Date().getMonth() + 1;
const wordOf = jp => D.vocab.find(v => v.kanji ? v.kanji === plain(jp) : v.kana === plain(jp)) || null;

export async function renderLichList(view) {
  const d = await load();
  if (!view.isConnected) return;
  const m0 = nowM();
  const ms = (d.months || []).slice().sort((a, b) => ((a.m - m0 + 12) % 12) - ((b.m - m0 + 12) % 12));
  view.innerHTML = `<h1 class="h1">Lịch Nhật Bản theo tháng</h1>
    <p class="muted">Mỗi tháng: lễ và phong tục, món ăn theo mùa, thời tiết, giấy tờ hay gặp, một bài đọc ngắn và từ vựng của tháng.</p>
    <div class="cd-tiles">${ms.map(x => `<a class="cd-tile${x.m === m0 ? ' is-now' : ''}" href="#/lich/${x.m}"><b>Tháng ${x.m}${x.m === m0 ? ' · tháng này' : ''}</b><small lang="ja">${rich(x.ten || '')}</small>${x.tom ? `<span>${esc(x.tom)}</span>` : ''}</a>`).join('')}</div>`;
}

const li = x => `<li><span lang="ja">${rich(x.jp)}</span>${sayBtn(reading(x.jp))} — ${esc(x.vi)}${x.ngay ? ` <small class="muted">(${esc(x.ngay)})</small>` : ''}${x.note ? `<br><small class="muted">${rich(x.note)}</small>` : ''}</li>`;
export async function renderLich(view, m) {
  const d = await load(), x = (d.months || []).find(y => y.m === +m);
  if (!view.isConnected) return;
  if (!x) { view.innerHTML = `<p class="muted">Không có tháng này.</p><a class="btn btn-ghost" href="#/lich">Lịch theo tháng</a>`; return; }
  globalThis.__lichName = `Tháng ${x.m}`;
  const sec = (t, xs) => (xs?.length ? `<h2 class="h2">${esc(t)}</h2><ul class="lt-list">${xs.map(li).join('')}</ul>` : '');
  const prev = x.m === 1 ? 12 : x.m - 1, next = x.m === 12 ? 1 : x.m + 1;
  view.innerHTML = `<h1 class="h1">Tháng ${x.m} <small lang="ja">${rich(x.ten || '')}${x.co ? ` · ${rich(x.co)}` : ''}</small></h1>
    ${x.mua || x.thoitiet ? `<p class="muted">${esc([x.mua, x.thoitiet].filter(Boolean).join(' · '))}</p>` : ''}
    ${sec('Lễ, ngày đặc biệt', x.le)}${sec('Món ăn theo mùa', x.an)}${sec('Giấy tờ, thủ tục hay gặp', x.giayto)}${x.giayto?.length ? '<p class="small"><a href="#/giayto/thang">Giấy tờ theo tháng (cả năm) ›</a></p>' : ''}
    ${x.doc?.sents?.length ? `<h2 class="h2">Bài đọc: ${esc(x.doc.title || '')}</h2><div class="card lt-doc">${x.doc.sents.map(s => `<p><span lang="ja">${rich(s.jp)}</span>${sayBtn(reading(s.jp))}<br><small class="muted">${esc(s.vi)}</small></p>`).join('')}</div>` : ''}
    ${x.tu?.length ? `<h2 class="h2">Từ của tháng</h2><ul class="lt-list lt-tu">${x.tu.map(t => { const w = wordOf(t.jp); return `<li><span lang="ja">${rich(t.jp)}</span>${sayBtn(reading(t.jp))} — ${esc(t.vi)}${w ? ` <button type="button" class="link-btn small" data-wopen="${esc(w.id)}">thẻ từ ›</button>` : ''}</li>`; }).join('')}</ul>` : ''}
    <div class="row-btns lt-nav"><a class="btn btn-ghost" href="#/lich/${prev}">‹ Tháng ${prev}</a><a class="btn btn-ghost" href="#/lich/${next}">Tháng ${next} ›</a></div>`;
  bindSay(view);
}
