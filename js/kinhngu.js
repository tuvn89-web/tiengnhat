// v82 (E3): KÍNH NGỮ 3 MỨC — mỗi bộ là một ý nói ở ba mức: thân mật · lịch sự (です・ます) · kính ngữ (tôn kính / khiêm nhường),
// kèm ai nói với ai, vì sao dùng dạng đó, và lỗi hay gặp. Trang tra (#/kinhngu) + bài luyện "Đổi mức nói" (#/luyen/kinhngu):
//   · Nâng mức: thấy câu thân mật / lịch sự → chọn câu kính ngữ đúng (đáp án nhiễu là lỗi thật: nhầm tôn kính – khiêm nhường…)
//   · Hiểu câu kính ngữ: nghe / đọc câu kính ngữ → chọn nghĩa
//   · Ai làm việc này: dạng kính ngữ trong câu là tôn kính hay khiêm nhường
// Dữ liệu: data/kinhngu.json (N4) + appdata.kinhngu của các cấp đã mở (lock.js appData()).
import { esc, rich, plain, reading, shuffle } from './util.js';
import { chips, readChips, readChip, sayBtn, bindSay } from './ui.js';
import { opt } from './drill.js';
import { ttsReady } from './tts.js';
import { kvGet } from './db.js';

let DATA = null;
export async function loadKinhNgu() {
  if (DATA) return DATA;
  try { const { appData } = await import('./lock.js'); DATA = await appData('kinhngu', { items: [] }); }
  catch { DATA = { items: [] }; }
  return DATA;
}
const CTX = [['xuong', 'Chỗ làm'], ['quay', 'Quầy thủ tục'], ['cuahang', 'Cửa hàng, quán'], ['dienthoai', 'Gọi điện'], ['doisong', 'Đời sống']];
const KIND = { ton: 'Tôn kính', khiem: 'Khiêm nhường', teinei: 'Từ lịch sự' };
const KIND_WHO = { ton: 'Tôn kính — người được nói tới (người trên, khách) làm việc đó', khiem: 'Khiêm nhường — người nói / phía người nói làm, hướng tới người nghe', teinei: 'Chỉ đổi sang từ lịch sự (こちら, ございます…)' };
// tô đậm phần kính ngữ trong câu mức 3
const markK = x => { const h = rich(x.l3), k = x.k && rich(x.k); return k && h.includes(k) ? h.replace(k, `<b class="kn-k">${k}</b>`) : h; };

const rowHTML = (lbl, jp, cls = '') => `<div class="kn-l${cls}"><span class="kn-lb">${esc(lbl)}</span><span lang="ja">${jp}</span>${sayBtn(reading(plain(jp.replace(/<[^>]+>/g, ''))))}</div>`;
const itemHTML = x => `<li class="kn-item">
  <p class="kn-vi"><b>${esc(x.vi)}</b> <small class="muted">· ${esc(x.who || '')} · ${esc(KIND[x.kind] || '')}${x.lv && x.lv !== 'N4' ? ' · ' + esc(x.lv) : ''}</small></p>
  ${rowHTML('Thân mật', rich(x.l1))}${rowHTML('Lịch sự', rich(x.l2))}${rowHTML('Kính ngữ', markK(x), ' is-k')}
  ${x.why ? `<p class="small">${rich(x.why)}</p>` : ''}
  ${(x.bad || []).length ? `<details class="small kn-bad"><summary>Lỗi hay gặp</summary><ul>${x.bad.map(b => `<li><s lang="ja">${rich(b.jp)}</s> — ${rich(b.why || '')}</li>`).join('')}</ul></details>` : ''}</li>`;

// cho trang Các thể → Tôn kính / Khiêm nhường: vài câu mức 3 của đúng loại
export async function sentsHTML(kind, n = 4) {
  const d = await loadKinhNgu();
  const xs = shuffle(d.items.filter(x => x.kind === kind)).slice(0, n);
  return xs.length ? `<ul class="kn-mini">${xs.map(x => `<li><span lang="ja">${markK(x)}</span>${sayBtn(reading(x.l3))}<br><small class="muted">${esc(x.vi)} · ${esc(x.who || '')}</small></li>`).join('')}</ul>
    <a class="btn btn-ghost btn-sm" href="#/kinhngu">Xem đủ ba mức ›</a>` : '<p class="small muted">Chưa có câu.</p>';
}

export async function renderKinhNgu(view) {
  view.innerHTML = '<p class="muted">Đang mở…</p>';
  const d = await loadKinhNgu();
  if (!view.isConnected) return;
  let ctx = (() => { try { return sessionStorage.getItem('tn-kn-ctx') || 'xuong'; } catch { return 'xuong'; } })();
  let kind = (() => { try { return sessionStorage.getItem('tn-kn-kind') || ''; } catch { return ''; } })();
  const cnt = k => d.items.filter(x => x.ctx === k).length;
  view.innerHTML = `<h1 class="h1">Kính ngữ 3 mức</h1>
    <p class="muted">Một ý, ba cách nói: thân mật · lịch sự · kính ngữ. Phần kính ngữ tô đậm. <a href="#/luyen/kinhngu">Luyện "Đổi mức nói" ›</a></p>
    <p class="small"><a href="#/cacthe/y/tonkinh">Tôn kính là gì ›</a> · <a href="#/cacthe/y/khiemnhuong">Khiêm nhường là gì ›</a></p>
    <div class="chips kn-ctx" role="tablist">${CTX.filter(([k]) => cnt(k)).map(([k, l]) => `<button type="button" class="chip" data-c="${k}" aria-pressed="${k === ctx}">${esc(l)} <small>${cnt(k)}</small></button>`).join('')}</div>
    <div class="chips kn-kind">${[['', 'Tất cả'], ...Object.entries(KIND)].map(([k, l]) => `<button type="button" class="chip" data-k="${k}" aria-pressed="${k === kind}">${esc(l)}</button>`).join('')}</div>
    <ul class="kn-list"></ul>`;
  const list = view.querySelector('.kn-list');
  const draw = () => {
    const xs = d.items.filter(x => x.ctx === ctx && (!kind || x.kind === kind));
    list.innerHTML = xs.map(itemHTML).join('') || '<p class="muted">Không có câu nào.</p>';
  };
  view.querySelector('.kn-ctx').onclick = e => {
    const b = e.target.closest('[data-c]'); if (!b) return;
    ctx = b.dataset.c; try { sessionStorage.setItem('tn-kn-ctx', ctx); } catch { }
    view.querySelectorAll('.kn-ctx [data-c]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); draw();
  };
  view.querySelector('.kn-kind').onclick = e => {
    const b = e.target.closest('[data-k]'); if (!b) return;
    kind = b.dataset.k; try { sessionStorage.setItem('tn-kn-kind', kind); } catch { }
    view.querySelectorAll('.kn-kind [data-k]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); draw();
  };
  bindSay(view);
  draw();
}

// ---------- bài luyện "Đổi mức nói" ----------
function questions(d, { cs, mode, how, count }) {
  const pool = d.items.filter(x => cs.includes(x.ctx));
  const listen = how === 'nghe' && ttsReady();
  const qs = [];
  for (const x of shuffle(pool)) {
    const m = mode === 'mix' ? ['len', 'hieu', 'loai'][Math.floor(Math.random() * 3)] : mode;
    const after = `<div class="kn-after">${rowHTML('Thân mật', rich(x.l1))}${rowHTML('Lịch sự', rich(x.l2))}${rowHTML('Kính ngữ', markK(x), ' is-k')}${x.why ? `<p class="small">${rich(x.why)}</p>` : ''}</div>`;
    const head = `<p class="small muted">${esc(x.who || '')}</p>`;
    if (m === 'len') {
      const src = Math.random() < .5 ? x.l1 : x.l2;
      const ws = (x.bad || []).map(b => b.jp);
      if (ws.length < 2 && x.kind !== 'teinei') ws.push(x.l2);
      const os = [...new Map(ws.filter(w => plain(w) !== plain(x.l3)).map(w => [plain(w), w])).values()].slice(0, 3);
      if (os.length < 2) continue;
      const why = (x.bad || []).map(b => `<li><span lang="ja">${rich(b.jp)}</span> — ${rich(b.why || '')}</li>`).join('');
      qs.push({ kind: 'choice', tag: 'Đổi mức nói', level: x.lv, prompt: `${head}<p class="prompt-jp" lang="ja">${rich(src)}</p><p class="prompt-vi">${esc(x.vi)}</p>`, hint: 'Chọn câu kính ngữ đúng', say: reading(src),
        opts: shuffle([opt('ok', rich(x.l3)), ...os.map((w, i) => opt('x' + i, rich(w)))]), answer: 'ok', after: after + (why ? `<ul class="small kn-why">${why}</ul>` : '') });
    } else if (m === 'hieu') {
      const others = shuffle(pool.filter(y => y.id !== x.id && y.vi !== x.vi && y.ctx === x.ctx)).slice(0, 3);
      if (others.length < 2) continue;
      qs.push({ kind: 'choice', tag: 'Hiểu câu kính ngữ', level: x.lv, prompt: `${head}${listen ? '' : `<p class="prompt-jp" lang="ja">${rich(x.l3)}</p>`}`, hint: 'Chọn nghĩa', say: reading(x.l3), autoSay: listen,
        opts: shuffle([opt('ok', esc(x.vi), false), ...others.map((y, i) => opt('x' + i, esc(y.vi), false))]), answer: 'ok', after });
    } else {
      if (!x.k || !KIND_WHO[x.kind]) continue;
      qs.push({ kind: 'choice', tag: 'Ai làm việc này?', level: x.lv, prompt: `${head}<p class="prompt-jp" lang="ja">${markK(x)}</p><p class="prompt-vi">${esc(x.vi)}</p>`, hint: `Phần tô đậm (${esc(plain(x.k))}) là loại nào?`, say: reading(x.l3),
        opts: Object.entries(KIND_WHO).map(([k, l]) => opt(k === x.kind ? 'ok' : 'x' + k, esc(l), false)), answer: 'ok', after });
    }
    if (qs.length >= count) break;
  }
  return qs;
}

export async function renderLuyenKinhNgu(view, ctx) {
  const d = await loadKinhNgu();
  const { setupPage } = await import('./practice.js');
  const saved = await kvGet('pKinhNgu', {});
  const cs = CTX.filter(([k]) => d.items.some(x => x.ctx === k));
  setupPage(view, ctx, {
    key: 'pKinhNgu', title: 'Đổi mức nói (kính ngữ)', route: '#/luyen/kinhngu',
    intro: 'Một ý, ba mức nói. Nâng câu thân mật / lịch sự lên kính ngữ, hiểu câu kính ngữ ở quầy, ở chỗ làm, và nhận ra tôn kính hay khiêm nhường.',
    fields: `<fieldset><legend>Ở đâu</legend>${chips('cs', cs, saved.cs || cs.map(c => c[0]), true)}</fieldset>
      <fieldset><legend>Kiểu câu</legend>${chips('mode', [['mix', 'Trộn'], ['len', 'Nâng lên kính ngữ'], ['hieu', 'Hiểu câu kính ngữ'], ['loai', 'Ai làm việc này?']], saved.mode || 'mix', false)}</fieldset>
      <fieldset><legend>Cách hỏi câu kính ngữ</legend>${chips('how', [['doc', 'Đọc'], ['nghe', 'Nghe (ẩn chữ)']], saved.how || 'doc', false)}</fieldset>`,
    read: f => ({ cs: readChips(f, 'cs'), mode: readChip(f, 'mode'), how: readChip(f, 'how') }),
    build: x => questions(d, x),
    empty: 'Chọn ít nhất một nơi.',
  });
}
