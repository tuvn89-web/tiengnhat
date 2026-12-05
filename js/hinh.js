// v84 (E17): TỪ VỰNG BẰNG HÌNH — hình vẽ có đánh số; chạm số (hoặc dòng tên) để xem, nghe tên phần đó;
// "Chạm đúng chỗ": app đọc / hiện một tên, bạn chạm vào đúng chỗ trên hình.
// Hình vẽ bằng SVG ngay trong tệp này (màu theo giao diện sáng / tối); nhãn + nghĩa ở data/hinh.json (dữ liệu riêng của app).
import { esc, rich, plain, reading, shuffle, icon, toast } from './util.js';
import { speak, ttsReady } from './tts.js';
import { D } from './data.js';

let DATA = null;
const load = () => DATA || (DATA = fetch('data/hinh.json').then(r => (r.ok ? r.json() : { figs: [] })).catch(() => ({ figs: [] })));

// ---------- hình vẽ (viewBox 0 0 400 260) ----------
const S = 'stroke="var(--ink)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"';
const F1 = 'fill="var(--surface-2)"', F2 = 'fill="var(--blue-soft)"';
const ART = {
  // con cá nhìn ngang
  ca: `<path d="M60 130 C95 70 220 58 300 112 C318 122 330 128 342 128 L380 92 L372 132 L382 176 L342 140 C330 140 318 144 300 152 C220 206 95 192 60 130 Z" ${F2} ${S}/>
    <path d="M118 98 C126 118 126 144 116 164" fill="none" ${S}/>
    <circle cx="88" cy="120" r="8" fill="var(--surface)" ${S}/><circle cx="90" cy="120" r="3" fill="var(--ink)"/>
    <path d="M60 130 L74 134" ${S}/>
    <path d="M170 76 C190 40 240 42 262 92" ${F1} ${S}/>
    <path d="M236 178 C246 196 266 200 276 170" ${F1} ${S}/>
    <path d="M150 182 C150 204 172 210 184 186" ${F1} ${S}/>
    <path d="M136 132 C156 140 170 156 162 170 C148 160 138 148 136 132 Z" ${F1} ${S}/>
    <path d="M120 134 C190 124 260 126 340 133" fill="none" stroke="var(--ink)" stroke-width="1.4" stroke-dasharray="4 4"/>
    <path d="M200 98 q8 6 0 12 M220 96 q8 6 0 12 M240 100 q8 6 0 12 M210 150 q8 6 0 12 M230 152 q8 6 0 12" fill="none" stroke="var(--ink)" stroke-width="1.2"/>`,
  // cá lọc 3 phần + mặt cắt miếng phi lê
  phile: `<path d="M30 60 C70 30 170 28 230 58 L230 92 C170 120 70 118 30 90 Z" ${F2} ${S}/>
    <path d="M30 120 L230 120 L230 136 L30 136 Z" fill="var(--surface)" ${S}/>
    <path d="M40 128 L220 128" ${S}/><path d="M60 122 l-6 6 6 6 M90 122 l-6 6 6 6 M120 122 l-6 6 6 6 M150 122 l-6 6 6 6 M180 122 l-6 6 6 6" fill="none" stroke="var(--ink)" stroke-width="1.2"/>
    <path d="M30 166 C70 138 170 140 230 166 L230 200 C170 226 70 226 30 196 Z" ${F2} ${S}/>
    <path d="M60 182 C90 168 130 166 150 170 M60 188 C90 196 130 198 150 196" fill="none" stroke="var(--ink)" stroke-width="1.2" stroke-dasharray="3 3"/>
    <path d="M262 70 C292 52 352 52 380 74 L380 150 C350 176 292 176 262 150 Z" ${F2} ${S}/>
    <path d="M262 112 L380 112" fill="none" stroke="var(--ink)" stroke-width="1.4" stroke-dasharray="5 4"/>
    <ellipse cx="320" cy="112" rx="14" ry="9" fill="var(--ng-soft)" ${S}/>
    <path d="M262 150 C292 176 350 176 380 150" fill="none" stroke="var(--ink)" stroke-width="5"/>
    <path d="M270 132 L292 150 M280 126 L306 146" fill="none" stroke="var(--ink)" stroke-width="1.4"/>
    <rect x="282" y="196" width="80" height="34" rx="6" ${F2} ${S}/>`,
  // sơ đồ mặt bằng xưởng (đi từ trái sang phải)
  xuong: `<rect x="10" y="20" width="380" height="220" rx="8" fill="var(--surface)" ${S}/>
    <rect x="18" y="28" width="70" height="90" ${F1} ${S}/><rect x="18" y="126" width="70" height="106" ${F1} ${S}/>
    <rect x="96" y="28" width="50" height="204" ${F2} ${S}/>
    <rect x="154" y="28" width="70" height="60" ${F1} ${S}/>
    <rect x="154" y="96" width="110" height="136" ${F2} ${S}/>
    <rect x="232" y="28" width="90" height="60" ${F2} ${S}/>
    <rect x="272" y="96" width="110" height="70" ${F1} ${S}/>
    <rect x="272" y="174" width="52" height="58" fill="var(--blue-soft)" ${S}/><rect x="330" y="174" width="52" height="58" fill="var(--blue-soft)" ${S}/>
    <rect x="330" y="28" width="52" height="60" ${F1} ${S}/>
    <path d="M96 120 h12 M134 120 h12" ${S}/><circle cx="121" cy="120" r="10" fill="none" stroke="var(--ink)" stroke-width="1.4" stroke-dasharray="3 3"/>
    <path d="M40 240 l0 -8 M60 240 l0 -8" ${S}/>`,
  // người mặc đồ bảo hộ
  baoho: `<rect x="160" y="30" width="80" height="34" rx="14" fill="var(--surface)" ${S}/>
    <circle cx="200" cy="78" r="26" fill="var(--surface)" ${S}/>
    <rect x="180" y="82" width="40" height="18" rx="6" ${F2} ${S}/>
    <path d="M150 114 C160 104 240 104 250 114 L262 186 L240 188 L236 140 L232 214 L168 214 L164 140 L160 188 L138 186 Z" fill="var(--surface)" ${S}/>
    <path d="M172 118 L228 118 L234 214 L166 214 Z" ${F2} ${S}/>
    <rect x="132" y="150" width="20" height="36" rx="6" ${F1} ${S}/><rect x="248" y="150" width="20" height="36" rx="6" ${F1} ${S}/>
    <path d="M132 186 h20 v16 h-20 Z M248 186 h20 v16 h-20 Z" ${F2} ${S}/>
    <path d="M172 214 L176 250 L198 250 L198 214 M202 214 L202 250 L224 250 L228 214" fill="var(--surface)" ${S}/>
    <rect x="170" y="226" width="30" height="26" rx="4" ${F2} ${S}/><rect x="200" y="226" width="30" height="26" rx="4" ${F2} ${S}/>`,
  // cơ thể người (dùng khi đi khám)
  cothe: `<circle cx="200" cy="46" r="26" fill="var(--surface)" ${S}/>
    <path d="M188 72 L188 84 M212 72 L212 84" ${S}/>
    <path d="M150 92 C170 82 230 82 250 92 L262 166 L246 168 L238 118 L238 170 C238 182 232 192 226 196 L174 196 C168 192 162 182 162 170 L162 118 L154 168 L138 166 Z" fill="var(--surface)" ${S}/>
    <path d="M138 166 L132 196 M262 166 L268 196" ${S}/><circle cx="130" cy="202" r="8" fill="var(--surface)" ${S}/><circle cx="270" cy="202" r="8" fill="var(--surface)" ${S}/>
    <path d="M174 196 L170 252 L194 252 L198 200 M202 200 L206 252 L230 252 L226 196" fill="var(--surface)" ${S}/>
    <circle cx="190" cy="42" r="2.5" fill="var(--ink)"/><circle cx="210" cy="42" r="2.5" fill="var(--ink)"/><path d="M200 46 v6 M192 60 q8 5 16 0" fill="none" ${S}/>
    <path d="M174 48 q-6 0 -6 8 M226 48 q6 0 6 8" fill="none" ${S}/>`,
  // trong nhà (phòng ở)
  nha: `<rect x="10" y="20" width="380" height="220" rx="8" fill="var(--surface)" ${S}/>
    <rect x="18" y="170" width="60" height="62" ${F1} ${S}/>
    <rect x="86" y="28" width="120" height="110" ${F2} ${S}/>
    <rect x="94" y="40" width="34" height="56" rx="4" fill="var(--surface)" ${S}/><rect x="136" y="56" width="62" height="24" rx="4" fill="var(--surface)" ${S}/>
    <rect x="18" y="28" width="60" height="64" ${F1} ${S}/><rect x="18" y="100" width="60" height="62" ${F1} ${S}/>
    <rect x="86" y="146" width="120" height="86" ${F1} ${S}/><circle cx="146" cy="190" r="22" fill="var(--surface)" ${S}/>
    <rect x="214" y="28" width="168" height="160" ${F2} ${S}/>
    <rect x="300" y="36" width="70" height="20" rx="6" fill="var(--surface)" ${S}/>
    <rect x="214" y="196" width="168" height="36" ${F1} ${S}/>
    <path d="M230 120 h60 v50 h-60 Z" fill="var(--surface)" ${S}/>`,
};

// nhãn có từ tương ứng trong kho → nút mở thẻ từ (tìm theo chữ viết, rồi theo kana)
const wordOf = s => (s.id && D.items.get(s.id)) || D.vocab.find(v => v.kanji ? v.kanji === plain(s.jp) : v.kana === plain(s.jp)) || null;
export async function renderHinhList(view) {
  const d = await load();
  if (!view.isConnected) return;
  view.innerHTML = `<h1 class="h1">Từ vựng bằng hình</h1>
    <p class="muted">Hình vẽ có đánh số: chạm số để xem và nghe tên từng phần. Có bài "Chạm đúng chỗ" để tự kiểm.</p>
    <div class="cd-tiles">${(d.figs || []).filter(f => ART[f.k]).map(f => `<a class="cd-tile" href="#/hinh/${esc(f.k)}"><b>${esc(f.title)}</b><small>${f.spots.length} từ</small>${f.desc ? `<span>${rich(f.desc)}</span>` : ''}</a>`).join('')}</div>`;
}

export async function renderHinh(view, k) {
  const d = await load(), f = (d.figs || []).find(x => x.k === k);
  if (!view.isConnected) return;
  if (!f || !ART[k]) { view.innerHTML = `<p class="muted">Không có hình này.</p><a class="btn btn-ghost" href="#/hinh">Từ vựng bằng hình</a>`; return; }
  let quiz = null; // {order:[i…], at, ok, n}
  const dots = f.spots.map((s, i) => `<g class="hn-dot" data-i="${i}" role="button" tabindex="0" aria-label="${i + 1}. ${esc(s.vi)}"><circle cx="${s.x}" cy="${s.y}" r="11"/><text x="${s.x}" y="${s.y + 4}" text-anchor="middle">${i + 1}</text></g>`).join('');
  view.innerHTML = `<h1 class="h1">${esc(f.title)}</h1>${f.desc ? `<p class="muted small">${rich(f.desc)}</p>` : ''}
    <div class="row-btns"><button type="button" class="btn btn-ghost btn-sm" data-act="quiz">Chạm đúng chỗ</button></div>
    <p class="hn-q" aria-live="polite" hidden></p>
    <div class="card hn-fig"><svg viewBox="0 0 400 260" role="img" aria-label="${esc(f.title)}">${ART[k]}${dots}</svg></div>
    <ol class="hn-list">${f.spots.map((s, i) => `<li data-i="${i}"><button type="button" class="hn-row" data-i="${i}"><span class="hn-n">${i + 1}</span><span class="hn-jp" lang="ja">${rich(s.jp)}</span><span class="hn-vi">${esc(s.vi)}</span></button>${wordOf(s) ? `<button type="button" class="icon-btn" data-wopen="${esc(wordOf(s).id)}" aria-label="Mở thẻ từ">${icon('book')}</button>` : ''}</li>`).join('')}</ol>`;
  const svg = view.querySelector('svg'), q = view.querySelector('.hn-q');
  const mark = (i, cls) => { view.querySelectorAll(`[data-i="${i}"]`).forEach(e => e.classList.add(cls)); setTimeout(() => view.querySelectorAll(`.${cls}`).forEach(e => e.classList.remove(cls)), 1400); };
  const show = i => { const s = f.spots[i]; mark(i, 'is-on'); if (ttsReady()) speak(reading(s.jp)); };
  const ask = () => {
    if (quiz.at >= quiz.order.length) { q.innerHTML = `Xong: đúng <b>${quiz.ok}/${quiz.order.length}</b>. <button type="button" class="btn btn-ghost btn-sm" data-act="quiz">Làm lại</button>`; quiz = null; view.classList.remove('hn-quiz'); return; }
    const s = f.spots[quiz.order[quiz.at]];
    q.innerHTML = `Câu ${quiz.at + 1}/${quiz.order.length}: chạm vào <b lang="ja">${rich(s.jp)}</b> <small>(${esc(s.vi)})</small>`;
    if (ttsReady()) speak(reading(s.jp));
  };
  const pick = i => {
    if (!quiz) return show(i);
    const want = quiz.order[quiz.at];
    if (i === want) { quiz.ok += quiz.miss ? 0 : 1; quiz.miss = false; mark(i, 'is-ok'); quiz.at++; setTimeout(ask, 700); }
    else { quiz.miss = true; mark(i, 'is-ng'); toast(`Đó là ${f.spots[i].vi} — thử lại.`); }
  };
  view.onclick = e => {
    const a = e.target.closest('[data-act=quiz]');
    if (a) { quiz = { order: shuffle(f.spots.map((_, i) => i)), at: 0, ok: 0, miss: false }; view.classList.add('hn-quiz'); q.hidden = false; ask(); return; }
    const t = e.target.closest('[data-i]');
    if (t && !e.target.closest('[data-wopen]')) pick(+t.dataset.i);
  };
  svg.onkeydown = e => { const t = e.target.closest('[data-i]'); if (t && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); pick(+t.dataset.i); } };
}
