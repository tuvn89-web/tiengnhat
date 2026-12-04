// v78 (E2): MẪU CÂU SOẠN SẴN cho công việc — chọn tình huống, điền ngày / giờ / lý do, chọn mức nói
// (đồng nghiệp · cấp trên · văn phòng) → câu tiếng Nhật đúng dạng, kèm furigana, nghĩa tiếng Việt, Nghe, Chép để dán vào LINE.
// Dữ liệu: data/maucau.json (dữ liệu riêng của app). Ô "day" / "time" / "mins" do app tự sinh (cả cách đọc để máy đọc đúng).
import { esc, rich, plain, reading, icon, toast } from './util.js';
import { speak, ttsReady } from './tts.js';

let DATA = null;
export async function loadMauCau() {
  if (DATA) return DATA;
  try { const { appData } = await import('./lock.js'); DATA = await appData('maucau', { groups: [], items: [] }); }
  catch { DATA = { groups: [], items: [] }; }
  return DATA;
}

const LV = [['dong', 'Đồng nghiệp'], ['tren', 'Cấp trên'], ['vp', 'Văn phòng']];
const HOW = { line: 'Tin nhắn LINE', noi: 'Nói trực tiếp', dienthoai: 'Gọi điện' };
const ls = { get: (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { } } };

// ---------- ngày, giờ, số phút: chữ hiện (furigana theo quy ước của kho: 12月[じゅうにがつ]), chữ để chép, cách đọc ----------
const MON = ['', 'いちがつ', 'にがつ', 'さんがつ', 'しがつ', 'ごがつ', 'ろくがつ', 'しちがつ', 'はちがつ', 'くがつ', 'じゅうがつ', 'じゅういちがつ', 'じゅうにがつ'];
const DAY = ['', 'ついたち', 'ふつか', 'みっか', 'よっか', 'いつか', 'むいか', 'なのか', 'ようか', 'ここのか', 'とおか', 'じゅういちにち', 'じゅうににち', 'じゅうさんにち', 'じゅうよっか', 'じゅうごにち', 'じゅうろくにち', 'じゅうしちにち', 'じゅうはちにち', 'じゅうくにち', 'はつか', 'にじゅういちにち', 'にじゅうににち', 'にじゅうさんにち', 'にじゅうよっか', 'にじゅうごにち', 'にじゅうろくにち', 'にじゅうしちにち', 'にじゅうはちにち', 'にじゅうくにち', 'さんじゅうにち', 'さんじゅういちにち'];
const HOUR = ['れいじ', 'いちじ', 'にじ', 'さんじ', 'よじ', 'ごじ', 'ろくじ', 'しちじ', 'はちじ', 'くじ', 'じゅうじ', 'じゅういちじ', 'じゅうにじ', 'じゅうさんじ', 'じゅうよじ', 'じゅうごじ', 'じゅうろくじ', 'じゅうしちじ', 'じゅうはちじ', 'じゅうくじ', 'にじゅうじ', 'にじゅういちじ', 'にじゅうにじ', 'にじゅうさんじ'];
const MIN = { 5: 'ごふん', 10: 'じゅっぷん', 15: 'じゅうごふん', 20: 'にじゅっぷん', 25: 'にじゅうごふん', 30: 'さんじゅっぷん', 35: 'さんじゅうごふん', 40: 'よんじゅっぷん', 45: 'よんじゅうごふん', 50: 'ごじゅっぷん', 55: 'ごじゅうごふん' };
const slot = (jp, say, vi) => ({ jp, say, vi });
function daySlot(v) {
  if (v === 'kyou') return slot('今日[きょう]', 'きょう', 'hôm nay');
  if (v === 'ashita') return slot('明日[あした]', 'あした', 'ngày mai');
  if (v === 'asatte') return slot('明後日[あさって]', 'あさって', 'ngày kia');
  const d = new Date(v + 'T00:00'); if (isNaN(d)) return daySlot('ashita');
  const m = d.getMonth() + 1, n = d.getDate();
  return slot(`${m}月[${MON[m]}]${n}日[${DAY[n]}]`, MON[m] + DAY[n], `ngày ${n}/${m}`);
}
function timeSlot(h, m) {
  h = +h; m = +m;
  return slot(`${h}時[${HOUR[h]}]${m ? `${m}分[${MIN[m]}]` : ''}`, HOUR[h] + (m ? MIN[m] : ''), `${h} giờ${m ? ' ' + String(m).padStart(2, '0') : ''}`);
}
function minsSlot(n) {
  n = +n;
  if (n >= 60) return slot(`${n / 60}時間[${['', 'いち', 'に'][n / 60] || ''}じかん]ぐらい`, `${['', 'いち', 'に'][n / 60] || ''}じかんぐらい`, `khoảng ${n / 60} tiếng`);
  return slot(`${n}分[${MIN[n]}]ぐらい`, MIN[n] + 'ぐらい', `khoảng ${n} phút`);
}
const iso = t => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

// ---------- danh sách ----------
export async function renderMauCauList(view) {
  view.innerHTML = '<p class="muted">Đang mở…</p>';
  const d = await loadMauCau();
  if (!view.isConnected) return;
  const byG = g => d.items.filter(x => x.g === g.k);
  view.innerHTML = `<h1 class="h1">Mẫu câu công việc</h1>
    <p class="muted">Câu soạn sẵn để nhắn LINE hay nói với đồng nghiệp, cấp trên, văn phòng công ty. Chọn tình huống → điền ngày, giờ, lý do → chọn người nhận → chép câu tiếng Nhật.</p>
    ${d.groups.filter(g => byG(g).length).map(g => `<h2 class="h2">${esc(g.name)}</h2><ul class="rows mc-rows">${byG(g).map(x => `<li><a class="row mc-row" href="#/maucau/${encodeURIComponent(x.id)}"><b>${esc(x.title)}</b><small>${esc(HOW[x.how] || '')}${x.when ? ' · ' + esc(x.when) : ''}</small></a></li>`).join('')}</ul>`).join('') || '<p class="muted">Chưa có mẫu câu.</p>'}`;
}

// ---------- một mẫu ----------
export async function renderMauCau(view, id) {
  view.innerHTML = '<p class="muted">Đang mở…</p>';
  const d = await loadMauCau(), it = d.items.find(x => x.id === id);
  if (!view.isConnected) return;
  if (!it) { view.innerHTML = `<p class="muted">Không có mẫu này.</p><a class="btn btn-ghost" href="#/maucau">Mẫu câu công việc</a>`; return; }
  const lvs = LV.filter(([k]) => it.lv?.[k]);
  let lv = ls.get('tn-mc-lv', 'tren'); if (!lvs.some(([k]) => k === lv)) lv = lvs[0]?.[0];
  const val = {};
  for (const f of it.fields || []) val[f.k] = f.type === 'name' ? ls.get('tn-mc-ten', 'グエン') : f.type === 'day' ? 'ashita' : f.type === 'time' ? '8:00' : f.type === 'mins' ? '10' : '0';
  const tomorrow = iso(Date.now() + 864e5);
  const fieldHTML = f => {
    const id2 = `mc-${f.k}`;
    if (f.type === 'name') return `<label class="mc-f"><span>${esc(f.label)}</span><input id="${id2}" class="input" data-k="${f.k}" value="${esc(val[f.k])}" autocomplete="off"></label>`;
    if (f.type === 'day') return `<div class="mc-f"><span>${esc(f.label)}</span><div class="mc-day"><select class="input" data-k="${f.k}"><option value="kyou">Hôm nay</option><option value="ashita" selected>Ngày mai</option><option value="asatte">Ngày kia</option><option value="date">Chọn ngày…</option></select><input type="date" class="input" data-date="${f.k}" value="${tomorrow}" hidden></div></div>`;
    if (f.type === 'time') return `<div class="mc-f"><span>${esc(f.label)}</span><div class="mc-time"><select class="input" data-h="${f.k}">${HOUR.map((_, h) => `<option value="${h}"${h === 8 ? ' selected' : ''}>${h} giờ</option>`).join('')}</select><select class="input" data-m="${f.k}"><option value="0">00</option>${Object.keys(MIN).map(m => `<option value="${m}">${String(m).padStart(2, '0')}</option>`).join('')}</select></div></div>`;
    if (f.type === 'mins') return `<label class="mc-f"><span>${esc(f.label)}</span><select class="input" data-k="${f.k}">${[5, 10, 15, 20, 30, 45, 60, 120].map(n => `<option value="${n}"${n === 10 ? ' selected' : ''}>${n < 60 ? n + ' phút' : n / 60 + ' tiếng'}</option>`).join('')}</select></label>`;
    return `<label class="mc-f"><span>${esc(f.label)}</span><select class="input" data-k="${f.k}">${(f.opts || []).map((o, i) => `<option value="${i}">${esc(o.vi)} — ${esc(plain(o.jp))}</option>`).join('')}</select></label>`;
  };
  view.innerHTML = `<h1 class="h1">${esc(it.title)}</h1>
    <p class="small muted">${esc(HOW[it.how] || '')}${it.when ? ' · ' + esc(it.when) : ''}</p>
    ${lvs.length > 1 ? `<div class="chips mc-lv" role="group" aria-label="Gửi cho ai">${lvs.map(([k, l]) => `<button type="button" class="chip" data-lv="${k}" aria-pressed="${k === lv}">${esc(l)}</button>`).join('')}</div>` : ''}
    ${(it.fields || []).length ? `<form class="card mc-form" onsubmit="return false">${it.fields.map(fieldHTML).join('')}</form>` : ''}
    <section class="card mc-out" aria-live="polite"></section>
    ${it.note ? `<p class="mc-note small">${rich(it.note)}</p>` : ''}
    <p class="small"><a href="#/maucau">‹ Các mẫu câu khác</a></p>`;
  const out = view.querySelector('.mc-out');
  const slots = () => {
    const s = {};
    for (const f of it.fields || []) {
      const v = val[f.k];
      if (f.type === 'name') { const n = String(v || '').trim() || 'グエン'; s[f.k] = slot(n, n, n); }
      else if (f.type === 'day') s[f.k] = daySlot(v);
      else if (f.type === 'time') { const [h, m] = String(v).split(':'); s[f.k] = timeSlot(h, m); }
      else if (f.type === 'mins') s[f.k] = minsSlot(v);
      else { const o = f.opts?.[+v] || f.opts?.[0]; s[f.k] = o ? slot(o.jp, reading(o.jp), o.vi) : slot('', '', ''); }
    }
    return s;
  };
  const fill = (t, s, part) => String(t || '').replace(/\{(\w+)\}/g, (m, k) => (s[k] ? s[k][part] : m));
  const cur = () => { const L = it.lv[lv], s = slots(); return { jp: fill(L.jp, s, 'jp'), say: reading(fill(L.jp, s, 'say')), vi: fill(L.vi, s, 'vi') }; };
  const draw = () => {
    const c = cur();
    out.innerHTML = `<p class="mc-jp" lang="ja">${rich(c.jp)}</p><p class="mc-vi">${esc(c.vi)}</p>
      <div class="row-btns">${ttsReady() ? `<button type="button" class="btn btn-ghost btn-sm" data-act="say">${icon('speaker')} Nghe</button>` : ''}<button type="button" class="btn btn-primary btn-sm" data-act="copy">Chép câu tiếng Nhật</button></div>`;
  };
  draw();
  view.onclick = async e => {
    const b = e.target.closest('[data-lv]');
    if (b) { lv = b.dataset.lv; ls.set('tn-mc-lv', lv); view.querySelectorAll('[data-lv]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); draw(); return; }
    const a = e.target.closest('[data-act]');
    if (a?.dataset.act === 'say') speak(cur().say);
    if (a?.dataset.act === 'copy') { const t = plain(cur().jp); try { await navigator.clipboard.writeText(t); toast('Đã chép — dán vào LINE là gửi được.'); } catch { toast('Máy không cho chép tự động — bấm giữ vào câu để chép tay.'); } }
  };
  const form = view.querySelector('.mc-form');
  if (form) form.oninput = form.onchange = e => {
    const t = e.target;
    if (t.dataset.k) {
      const f = it.fields.find(x => x.k === t.dataset.k);
      if (f?.type === 'day') { const di = form.querySelector(`[data-date="${f.k}"]`); di.hidden = t.value !== 'date'; val[f.k] = t.value === 'date' ? di.value : t.value; }
      else { val[t.dataset.k] = t.value; if (f?.type === 'name') ls.set('tn-mc-ten', t.value.trim()); }
    }
    if (t.dataset.date) val[t.dataset.date] = t.value || tomorrow;
    if (t.dataset.h || t.dataset.m) { const k = t.dataset.h || t.dataset.m, h = form.querySelector(`[data-h="${k}"]`).value, m = form.querySelector(`[data-m="${k}"]`).value; val[k] = `${h}:${m}`; }
    draw();
  };
}
