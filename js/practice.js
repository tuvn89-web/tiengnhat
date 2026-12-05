// Trang Luyện tập chung (F1) và các dạng bài dựa trên từ đã học:
// F2 ghép câu từ ví dụ · F3 ghép câu theo ngữ pháp · F4 thể động từ trong câu · F5 tính từ trong câu · E2 đếm số · F7 ôn hỗn hợp.
import { esc, rich, rubyHTML, plain, shuffle, autoChunks, END_PUNCT, wordHTML, icon, HL_RE } from './util.js';
import { bareHintHTML, charsOK } from './bare.js';
import { D, LEVELS, setPrefs } from './data.js';
import { S } from './settings.js';
import { selectItems, SOURCES, answerOf, distractors, readHint } from './quiz.js';
import { verbInfo, conjPart, conjugate, FORMS, FORM_LEVEL, shortVi, verbVi, DERIVED, hasForm } from './conj.js';
import { loadCT, ctGate, ctOf, ctFrame } from './cauthe.js';
import { adjInfo, adjConj } from './adj.js';
import { COUNTERS, countWrong, counterMark } from './counters.js';
import { countMark, learnedForms } from './wordx.js';
import { runDrill, opt } from './drill.js';
import { chips, bindChips, readChip, readChips, topicOpts, emptyState, wtabs } from './ui.js';
import { kvGet, kvSet } from './db.js';
import { dueDirs, status, stats, isLeech, isStar, progVersion } from './srs.js';
import { ttsReady } from './tts.js';
import { recForm, weakForms } from './fstat.js';
import { sentDue, dueSentQs } from './dich.js';
import { fillSlots, nextFrame, loadingHTML, curGen } from './lazy.js';

const cap = s => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const sentHTML = jp => `<p class="after-sent" lang="ja">${rubyHTML(jp, true)}</p>`;
const viHint = vi => `<details class="vihint"><summary>Gợi ý: nghĩa câu</summary><p>${esc(vi)}</p></details>`;
const uniq = arr => new Set(arr.map(plain)).size === arr.length;
const backLink = `<a class="back" href="#/luyen">Các dạng bài</a>`;

// ---------- nguồn từ (F1) ----------
export function sourceBlock(o, filter, { label = 'Lấy từ nào' } = {}) {
  const cnt = {};
  for (const [k] of SOURCES) cnt[k] = selectItems({ source: k }).filter(filter).length;
  return `<fieldset><legend>${label}</legend>${chips('source', SOURCES.map(([k, l]) => [k, l, cnt[k]]), o.source, false)}</fieldset>
    <fieldset><legend>Cấp độ <small>(không chọn = tất cả)</small></legend>${chips('levels', LEVELS.map(l => [l, l]), o.levels || [])}</fieldset>
    <fieldset><legend>Chủ đề <small>(không chọn = tất cả)</small></legend>${chips('topics', topicOpts(), o.topics || [])}</fieldset>`;
}
export const readSource = f => ({ source: readChip(f, 'source'), levels: readChips(f, 'levels'), topics: readChips(f, 'topics') });
// o.items: danh sách từ chọn sẵn (trang Luyện thể chọn nhiều nguồn cùng lúc)
const pool = (o, filter) => shuffle((o.items || selectItems(o)).filter(filter));

// Khung trang thiết lập dùng chung: vẽ form, đếm số câu, bấm Bắt đầu
export async function setupPage(view, ctx, { key, title, intro = '', fields, read, build, route, drillTitle, empty, drillOpts = {}, counts = [10, 20, 30], unit = 'câu' }) {
  view.innerHTML = `${backLink}<h1 class="h1">${esc(title)}</h1>${intro ? `<p class="muted small">${intro}</p>` : ''}
    <form class="setup" onsubmit="return false">${fields}
      <fieldset><legend>Số ${unit}</legend>${chips('count', counts.map(n => [String(n), String(n)]), String((await kvGet(key, {})).count || counts[0]), false)}</fieldset>
      <p class="setup-count" aria-live="polite"></p>
      <button class="btn btn-primary btn-block" data-act="start">Bắt đầu</button>
    </form>`;
  const f = view.querySelector('.setup');
  // v40: đếm số câu phù hợp phải dựng thử cả bộ câu → làm sau khi trang đã hiện (vòng ⟳ ở dòng đếm), đổi lựa chọn nhanh thì bỏ lượt cũ
  let updN = 0;
  const upd = async () => {
    const my = ++updN, gen = curGen(), c = f.querySelector('.setup-count');
    c.innerHTML = loadingHTML('Đang đếm câu…');
    await nextFrame();
    if (my !== updN || gen !== curGen()) return;
    const x = { ...read(f), count: +readChip(f, 'count') };
    const n = build({ ...x, count: 999 }).length;
    c.textContent = n ? `Có ${n} câu phù hợp.` : (empty || 'Chưa có câu nào cho lựa chọn này.');
    f.querySelector('[data-act=start]').disabled = !n;
  };
  bindChips(f, upd); upd();
  f.querySelector('[data-act=start]').onclick = async e => {
    const b = e.currentTarget;
    if (b.disabled) return;
    const x = { ...read(f), count: +readChip(f, 'count') };
    b.disabled = true; b.innerHTML = '<span class="tn-spin" aria-hidden="true"></span> Đang soạn câu…';
    await kvSet(key, x);
    await nextFrame();
    if (!b.isConnected) return;
    ctx.backTo = route;
    runDrill(view, build(x), ctx, { title: drillTitle || title, again: () => ctx.go(route, true), ...drillOpts });
  };
  return f;
}

// ---------- F2: ghép câu từ câu ví dụ ----------
const _exc = new WeakMap(); // v40: nhớ cách chia mảnh của từng câu ví dụ (chia lại mỗi lần đếm / dựng câu rất tốn)
export function exChunks(ex) {
  if (_exc.has(ex)) return _exc.get(ex);
  const r = exChunksNow(ex);
  _exc.set(ex, r);
  return r;
}
// lúc máy rảnh: chia mảnh trước câu ví dụ của các từ đã học (từng mẻ nhỏ) → mở "Ghép câu từ ví dụ" đếm câu ngay
export async function warmCau(frame) {
  let t = performance.now();
  for (const it of D.vocab) {
    if (!(it.ex || []).length || status(it) === 'new') continue;
    for (const e of it.ex) if (e.vi) exChunks(e);
    if (performance.now() - t > 6) { await frame(); t = performance.now(); }
  }
}
function exChunksNow(ex) {
  const s = (ex.jp || '').replace(/\[\[|\]\]/g, '').replace(END_PUNCT, '');
  if (/^[AB]：/.test(s) || s.includes('B：')) return null; // hội thoại A–B: bỏ
  const ch = Array.isArray(ex.chunks) && ex.chunks.length >= 3 ? ex.chunks : autoChunks(s);
  return ch.length >= 3 && uniq(ch) && ch.join('') === s ? ch : null;
}
export function buildCau(o) {
  const out = [], all = [];
  for (const it of pool(o, it => (it.ex || []).length)) {
    const exs = shuffle((it.ex || []).filter(e => e.vi && exChunks(e)));
    if (!exs.length) continue;
    all.push({ it, ex: exs[0], ch: exChunks(exs[0]) });
  }
  for (const [i, x] of all.entries()) {
    const other = all[(i + 1) % all.length];
    const extra = Math.random() < 0.5 && other !== x ? shuffle(other.ch.filter(c => !x.ch.map(plain).includes(plain(c))))[0] : null;
    out.push({ kind: 'order', tag: 'Ghép câu', level: x.it.level, prompt: `<p class="prompt-vi">${esc(x.ex.vi)}</p>`,
      hint: extra ? 'Ghép thành câu tiếng Nhật (có một mảnh thừa)' : 'Ghép thành câu tiếng Nhật',
      chunks: x.ch.map(rich), extra: extra ? [rich(extra)] : [],
      after: sentHTML(x.ex.jp) + `<p class="muted small">Từ: <span lang="ja">${wordHTML(x.it, 'furi')}</span> — ${esc(x.it.vi)}</p>` });
    if (out.length >= o.count) break;
  }
  return out;
}
export const renderCau = (view, ctx) => kvGet('pCau', {}).then(o => setupPage(view, ctx, {
  key: 'pCau', title: 'Ghép câu từ ví dụ', route: '#/luyen/cau',
  intro: 'Sắp xếp các mảnh thành câu ví dụ của những từ bạn đã học. Một nửa số câu có thêm một mảnh thừa.',
  fields: sourceBlock({ source: 'learned', ...o }, it => (it.ex || []).length), read: readSource, build: buildCau,
  empty: 'Chưa có câu nào. Học thêm từ mới, hoặc chọn "Tất cả".',
}));

// ---------- cụm động từ để ghép câu (từ `coll`) ----------
export function verbPhrases(it) {
  const v = verbInfo(it);
  if (!v) return [];
  const out = [];
  for (const c of it.coll || []) {
    const jp = c.jp || '';
    if (jp.endsWith(v.dict)) out.push({ pre: jp.slice(0, -v.dict.length), vi: c.vi || verbVi(it), it, v });
  }
  if (!out.length) out.push({ pre: '', vi: verbVi(it), it, v, bare: true });
  return out;
}
const PRECHUNK = pre => (pre ? (autoChunks(pre).join('') === pre ? autoChunks(pre) : [pre]) : []);
export function makeSent(ph, t) {
  if (t.need && !hasForm(ph.v, t.need)) return null;
  if (t.skip && t.skip.includes(ph.v.dictKana)) return null; // khung câu đã có chính động từ này
  const c = conjPart(ph.v, t.f);
  if (!c) return null;
  let pre = ph.pre;
  if (t.ga) pre = pre.replace(/を$/, 'が');
  // 〜方: 魚を切る → 魚の切り方 (chỉ dùng cụm kết thúc bằng を hoặc động từ trần)
  if (t.no) { if (pre && !/を$/.test(pre)) return null; pre = pre.replace(/を$/, 'の'); }
  const pc = (t.pre || []).map(x => (typeof x === 'function' ? x(ph) : x));
  const verb = (t.mod ? t.mod(c.mark) : c.mark) + (t.suf || '');
  const chunks = [...pc, ...PRECHUNK(pre), verb, ...(t.tail || [])].filter(Boolean);
  const last = chunks[chunks.length - 1];
  const jp = chunks.join('') + (/[！？。]$/.test(plain(last)) ? '' : '。');
  return { jp, vi: cap(t.vi.replace('{VP}', ph.vi)), chunks, verb, t, ph };
}

// ---------- F3: khuôn câu cho từng mẫu ngữ pháp ----------
export const GTPL = [
  { keys: ['てください'], f: 'te', tail: ['ください'], vi: 'Hãy {VP}.' },
  { keys: ['ないでください'], f: 'nai', suf: 'で', tail: ['ください'], vi: 'Đừng {VP}.' },
  { keys: ['てもいいですか', 'てもいい'], f: 'te', tail: ['もいいですか'], vi: 'Tôi {VP} có được không?' },
  { keys: ['てはいけません', 'てはいけない'], f: 'te', tail: ['はいけません'], vi: 'Không được {VP}.' },
  { keys: ['なければなりません', 'なければならない'], f: 'nakereba', tail: ['なりません'], vi: 'Phải {VP}.' },
  { keys: ['ないといけません', 'ないといけない'], f: 'nai', suf: 'と', tail: ['いけません'], vi: 'Phải {VP}.' },
  { keys: ['なくてもいいです', 'なくてもいい'], f: 'nai', mod: m => m.replace(/い$/, 'くても'), tail: ['いいです'], vi: 'Không {VP} cũng được.' },
  { keys: ['たいです', 'たい', 'がほしい/たい', 'ほしい/たい'], f: 'stem', tail: ['たいです'], vi: 'Tôi muốn {VP}.' },
  { keys: ['ています', 'ている'], f: 'te', pre: ['今[いま]、'], tail: ['います'], vi: 'Bây giờ tôi đang {VP}.' },
  { keys: ['ましょう'], f: 'stem', pre: ['一緒[いっしょ]に'], tail: ['ましょう'], vi: 'Cùng {VP} nhé.' },
  { keys: ['ませんか'], f: 'stem', pre: ['一緒[いっしょ]に'], tail: ['ませんか'], vi: 'Cùng {VP} không?' },
  { keys: ['ました', 'ます/ません/ました/ませんでした', 'ます'], f: 'mashita', pre: ['昨日[きのう]、'], vi: 'Hôm qua tôi đã {VP}.' },
  { keys: ['たことがある', 'たことがあります'], f: 'ta', tail: ['ことがあります'], vi: 'Tôi đã từng {VP}.' },
  { keys: ['ことができる', 'ことができます'], f: 'dict', tail: ['ことができます'], vi: 'Tôi có thể {VP}.' },
  { keys: ['てから'], f: 'te', suf: 'から、', tail: ['休[やす]みます'], vi: '{VP} xong rồi tôi nghỉ.' },
  { keys: ['つもりです', 'つもり'], f: 'dict', tail: ['つもりです'], vi: 'Tôi định {VP}.' },
];
const normPat = p => plain(p || '').replace(/[〜～~\s]/g, '').replace(/[（(][^）)]*[）)]/g, '');
// Mẫu ngữ pháp trong kho dùng được khuôn nào (khuôn viết sẵn trong app, hoặc trường `tpl` của mẫu)
export function grammarTemplates(g) {
  if (Array.isArray(g.tpl) && g.tpl.length) return g.tpl;
  const segs = normPat(g.pattern).split(/[\/・、,]/).filter(Boolean);
  return GTPL.filter(t => t.keys.some(k => segs.includes(k) || normPat(g.pattern) === k));
}
function makeG(ph, t) {
  const s = makeSent(ph, { ...t, mod: undefined, suf: t.mod ? '' : t.suf });
  if (!s) return null;
  if (!t.mod) return s;
  const verb = t.mod(s.verb);
  const chunks = s.chunks.map(c => (c === s.verb ? verb : c));
  return { ...s, verb, chunks, jp: chunks.join('') + '。' };
}
const tplPatterns = () => D.grammar.filter(g => grammarTemplates(g).length);
function phrasesFrom(o) {
  const out = [];
  for (const it of pool(o, it => verbInfo(it))) for (const ph of verbPhrases(it)) out.push(ph);
  // ưu tiên cụm có sẵn trong dữ liệu (tự nhiên hơn động từ trần)
  return out.sort((a, b) => (a.bare ? 1 : 0) - (b.bare ? 1 : 0));
}
export function buildNgPhap(o) {
  const gs = tplPatterns().filter(g => !o.pats?.length || o.pats.includes(g.id));
  const T = gs.flatMap(g => grammarTemplates(g).map(t => ({ ...t, g })));
  if (!T.length) return [];
  const phs = phrasesFrom(o);
  const out = [];
  let k = 0;
  for (const ph of phs) {
    const t = T[k++ % T.length];
    const s = makeG(ph, t);
    if (!s) continue;
    const head = `<p class="after-g"><b lang="ja">${rich(t.g.pattern)}</b> — ${rich(t.g.meaning || '')}</p>`;
    const r = Math.random();
    if (r < 0.35 && s.chunks.length >= 3 && uniq(s.chunks)) {
      out.push({ kind: 'order', tag: 'Ghép theo ngữ pháp', prompt: `<p class="prompt-vi">${esc(s.vi)}</p>`, hint: 'Sắp xếp thành câu tiếng Nhật', chunks: s.chunks.map(rich), after: sentHTML(s.jp) + head });
    } else if (r < 0.7 && s.chunks.length >= 2 && uniq(s.chunks)) {
      const wrong = ['te', 'stem', 'dict', 'nai', 'ta'].filter(f => f !== t.f).map(f => conjPart(ph.v, f)?.mark).filter(m => m && plain(m) !== plain(s.verb) && !s.chunks.map(plain).includes(plain(m)));
      out.push({ kind: 'order', tag: 'Ghép theo ngữ pháp', prompt: `<p class="prompt-vi">${esc(s.vi)}</p>`, hint: 'Ghép thành câu tiếng Nhật (có một mảnh thừa)', chunks: s.chunks.map(rich), extra: wrong.length ? [rich(shuffle(wrong)[0])] : [], after: sentHTML(s.jp) + head });
    } else {
      // Việt → chọn câu: cùng cụm động từ, khác mẫu
      const others = shuffle(T.filter(x => x !== t && x.vi !== t.vi)).map(x => makeG(ph, x)).filter(x => x && plain(x.jp) !== plain(s.jp));
      const seen = new Set([plain(s.jp)]), opts = [];
      for (const x of others) { if (seen.has(plain(x.jp))) continue; seen.add(plain(x.jp)); opts.push(x); if (opts.length >= 3) break; }
      if (opts.length < 2) continue;
      out.push({ kind: 'choice', tag: 'Ghép theo ngữ pháp', prompt: `<p class="prompt-vi">${esc(s.vi)}</p>`, hint: 'Chọn câu tiếng Nhật đúng nghĩa',
        opts: shuffle([s, ...opts]).map((x, i) => opt(x === s ? 'ok' : 'x' + i, rich(x.jp))), answer: 'ok', after: head });
    }
    if (out.length >= o.count) break;
  }
  return out;
}
export async function renderNgPhap(view, ctx) {
  const o = { source: 'learned', pats: [], ...(await kvGet('pNg', {})) };
  const gs = tplPatterns();
  if (!gs.length) { view.innerHTML = backLink + '<h1 class="h1">Ghép câu theo ngữ pháp</h1>' + emptyState('Kho chưa có mẫu ngữ pháp nào ghép được với động từ (〜てください, 〜てもいいですか, 〜なければなりません…).', '<a class="btn btn-primary" href="#/dulieu">Mở Dữ liệu</a>'); return; }
  const learnedG = gs.filter(g => status(g) !== 'new').map(g => g.id);
  setupPage(view, ctx, {
    key: 'pNg', title: 'Ghép câu theo ngữ pháp', route: '#/luyen/ngphap',
    intro: 'App ghép mẫu ngữ pháp với cụm hay đi kèm của động từ bạn đã học thành câu mới, kèm câu dịch. Dạng bài: sắp xếp câu, ghép câu có mảnh thừa, chọn câu đúng nghĩa.',
    fields: `<fieldset><legend>Mẫu ngữ pháp <small>(không chọn = ${learnedG.length ? 'các mẫu đã học' : 'tất cả'})</small></legend>${chips('pats', gs.map(g => [g.id, rich(g.pattern), undefined, true]), o.pats)}</fieldset>` + sourceBlock(o, it => verbInfo(it), { label: 'Động từ lấy từ' }),
    read: f => ({ ...readSource(f), pats: readChips(f, 'pats').length ? readChips(f, 'pats') : learnedG }),
    build: buildNgPhap,
    empty: 'Chưa có động từ nào khớp. Chọn "Tất cả" ở phần Động từ lấy từ.',
  });
}

// ---------- F4: thể động từ trong câu ----------
const toWo = ph => (/を/.test(plain(ph.pre)) ? '私[わたし]に' : '私[わたし]を');
export const FTPL = [
  { form: 'masu', f: 'masu', vi: 'Tôi {VP}.' },
  { form: 'masen', f: 'masen', vi: 'Tôi không {VP}.' },
  { form: 'mashita', f: 'mashita', pre: ['昨日[きのう]、'], vi: 'Hôm qua tôi đã {VP}.' },
  { form: 'te', f: 'te', tail: ['ください'], vi: 'Hãy {VP}.' },
  { form: 'nai', f: 'nai', suf: 'で', tail: ['ください'], vi: 'Đừng {VP}.' },
  { form: 'ta', f: 'ta', tail: ['ことがあります'], vi: 'Tôi đã từng {VP}.' },
  { form: 'nakatta', f: 'nakatta', pre: ['昨日[きのう]は'], vi: 'Hôm qua tôi đã không {VP}.' },
  { form: 'tai', f: 'stem', need: 'tai', tail: ['たいです'], vi: 'Tôi muốn {VP}.' },
  { form: 'teiru', f: 'te', need: 'teiru', pre: ['今[いま]、'], tail: ['います'], vi: 'Bây giờ tôi đang {VP}.' },
  { form: 'kano', f: 'kano.masu', ga: true, vi: 'Tôi có thể {VP}.' },
  { form: 'ikou', f: 'ikou', tail: ['と思[おも]います'], vi: 'Tôi định {VP}.' },
  { form: 'ba', f: 'ba', suf: '、', tail: ['大丈夫[だいじょうぶ]です'], vi: 'Chỉ cần {VP} là được.' },
  { form: 'tara', f: 'tara', suf: '、', skip: ['おしえる'], tail: ['教[おし]えてください'], vi: '{VP} xong thì báo cho tôi.' },
  { form: 'shieki', f: 'shieki.mashita', pre: ['班長[はんちょう]は', toWo], vi: 'Tổ trưởng bắt tôi {VP}.' },
  { form: 'shieki', f: 'shiekite', tail: ['ください'], vi: 'Xin cho tôi {VP}.' },
  { form: 'shiekiukemi', f: 'shiekiukemi.mashita', pre: ['私[わたし]は', '班長[はんちょう]に'], vi: 'Tôi bị tổ trưởng bắt {VP}.' },
  { form: 'meirei', f: 'meirei', pre: ['早[はや]く'], suf: '！', vi: '{VP} nhanh lên! (ra lệnh)' },
  { form: 'kinshi', f: 'kinshi', suf: '！', vi: 'Cấm {VP}!' },
  // thể mở rộng
  { form: 'sou', f: 'sou', tail: ['です'], vi: 'Có vẻ sắp {VP}.' },
  { form: 'sugiru', f: 'stem', need: 'sugiru', tail: ['すぎました'], vi: 'Tôi đã {VP} quá mức.' },
  { form: 'yasui', f: 'yasui', tail: ['です'], vi: 'Dễ {VP}.' },
  { form: 'nikui', f: 'nikui', tail: ['です'], vi: 'Khó {VP}.' },
  { form: 'nagara', f: 'nagara', skip: ['きく'], tail: ['ラジオを聞[き]きます'], vi: 'Tôi vừa {VP} vừa nghe radio.' },
  { form: 'kata', f: 'kata', no: true, skip: ['おしえる'], tail: ['を教[おし]えてください'], vi: 'Xin chỉ cho tôi cách {VP}.' },
  { form: 'tari', f: 'tari', pre: ['休[やす]みの日[ひ]は'], tail: ['します'], vi: 'Ngày nghỉ tôi làm những việc như {VP}.' },
  { form: 'zu', f: 'zu', skip: ['かえる'], tail: ['帰[かえ]りました'], vi: 'Tôi đã về mà không {VP}.' },
  { form: 'teshimau', f: 'te', need: 'teshimau', tail: ['しまいました'], vi: 'Tôi lỡ {VP} mất rồi.' },
  { form: 'chau', f: 'chau', mod: m => m.replace(/う$/, 'った'), vi: 'Lỡ {VP} mất rồi. (nói tắt)' },
  { form: 'teoku', f: 'te', need: 'teoku', tail: ['おきます'], vi: 'Tôi sẽ {VP} sẵn.' },
  { form: 'toku', f: 'toku', tail: ['ね'], vi: 'Để tôi {VP} sẵn nhé. (nói tắt)' },
  { form: 'teru', f: 'teru', pre: ['今[いま]、'], tail: ['よ'], vi: 'Giờ đang {VP} đây. (nói tắt)' },
  { form: 'nakereba', f: 'nakereba', tail: ['なりません'], vi: 'Phải {VP}.' },
  { form: 'nakya', f: 'nakya', vi: 'Phải {VP} thôi. (nói tắt)' },
  { form: 'tewa', f: 'te', need: 'tewa', tail: ['はいけません'], vi: 'Không được {VP}.' },
  { form: 'chadame', f: 'chadame', tail: ['よ'], vi: 'Không được {VP} đâu. (nói tắt)' },
  { form: 'sasete', f: 'sasete', vi: 'Xin cho tôi {VP}.' },
];
const FQT = [['vn', 'Việt → chọn câu Nhật'], ['nv', 'Nhật → chọn nghĩa'], ['dien', 'Điền thể vào chỗ trống'], ['mix', 'Trộn']];
function fxQs(o, forms) {
  // câu theo thể do skill viết sẵn (fx): [[ ]] bọc thân thể phái sinh (呼ばれ, 切らせ…)
  const out = [];
  for (const it of pool(o, it => verbInfo(it) && (it.fx || []).length)) {
    const v = verbInfo(it);
    for (const x of it.fx) {
      if (!forms.includes(x.f) || !/\[\[/.test(x.jp || '')) continue;
      const right = conjPart(v, x.f)?.mark.replace(/る$/, '');
      const opts = [...new Set(DERIVED.filter(f => f !== x.f).map(f => conjPart(v, f)?.mark.replace(/る$/, '')).filter(Boolean))].filter(m => plain(m) !== plain(right));
      if (!right || opts.length < 2) continue;
      out.push({ kind: 'choice', tag: 'Thể động từ — ' + FORMS[x.f], level: FORM_LEVEL[x.f],
        prompt: `<p class="prompt-sent" lang="ja">${rubyHTML(x.jp.replace(HL_RE, '\u0000'), true).replace('\u0000', '<span class="blank">　　　</span>')}</p><p class="prompt-vi-s">${esc(x.vi)}</p><p class="prompt-hint">Động từ: <span lang="ja">${rich(v.dict)}</span></p>`,
        opts: shuffle([right, ...opts.slice(0, 3)]).map((m, i) => opt(m === right ? 'ok' : 'x' + i, rich(m))), answer: 'ok', after: sentHTML(x.jp.replace(/\[\[|\]\]/g, '')) });
    }
  }
  return out;
}
// v71: từ đã có câu theo dạng (cauthe.js) → dùng câu thật thay câu ghép theo khuôn. Phương án là CÙNG câu đó với dạng khác của
// cùng động từ (Việt → câu Nhật, điền dạng), hoặc nghĩa của câu thật khác của cùng từ (Nhật → nghĩa). Cặp gần nghĩa không làm phương án của nhau.
const NEARF = { ba: ['tara'], tara: ['ba'], masen: ['nai'], nai: ['masen', 'zu'], mashita: ['ta'], ta: ['mashita', 'te'], te: ['ta'], teiru: ['teru'], teru: ['teiru'], teshimau: ['chau'], chau: ['teshimau'], teoku: ['toku'], toku: ['teoku'], tewa: ['chadame', 'kinshi'], chadame: ['tewa', 'kinshi'], kinshi: ['tewa', 'chadame'], shieki: ['shiekiS'], shiekiS: ['shieki'], zu: ['nai'] };
const HLM = /\[\[(.+?)\]\](?!\])/;
function ctTheQ(it, forms, qt, used) {
  const v = verbInfo(it), rows = [...(ctOf(it.id)?.values() || [])].filter(x => forms.includes(x.f));
  const s = shuffle(rows.filter(x => !used.has(x.k)))[0];
  if (!v || !s) return null;
  used.add(s.k);
  const right = s.jp.match(HLM)[1], frame = ctFrame(s.jp), near = new Set([s.f, ...(NEARF[s.f] || [])]);
  const seen = new Set([plain(right)]);
  const alts = shuffle(forms.filter(f => !near.has(f))).map(f => conjugate(v, f)?.mark).filter(m => m && !seen.has(plain(m)) && seen.add(plain(m)));
  const lab = 'Thể động từ — ' + FORMS[s.f], onAnswer = ok => recForm(s.f, v.group, ok);
  const after = sentHTML(s.jp.replace(/\[\[|\]\]/g, '')) + `<p class="muted small">${esc(FORMS[s.f])} của <span lang="ja">${rich(v.dict)}</span>: <span lang="ja">${rich(right)}</span></p>`;
  if (qt === 'nv') {
    const sv = new Set([s.vi]), others = shuffle(rows.filter(x => x !== s && !near.has(x.f) && !sv.has(x.vi) && sv.add(x.vi))).slice(0, 3);
    if (others.length < 2) return null;
    return { kind: 'choice', tag: lab, level: FORM_LEVEL[s.f], prompt: `<p class="prompt-sent" lang="ja">${rubyHTML(s.jp.replace(/\[\[|\]\]/g, ''), true)}</p>`, hint: 'Chọn nghĩa đúng', opts: shuffle([s, ...others]).map((x, i) => opt(x === s ? 'ok' : 'x' + i, esc(x.vi), false)), answer: 'ok', after, onAnswer };
  }
  if (alts.length < 2) return null;
  const opts = alts.slice(0, 3);
  if (qt === 'vn') {
    const full = m => frame.replace('\u0000', m);
    return { kind: 'choice', tag: lab, level: FORM_LEVEL[s.f], prompt: `<p class="prompt-vi">${esc(s.vi)}</p>`, hint: 'Chọn câu tiếng Nhật đúng nghĩa', opts: shuffle([right, ...opts]).map((m, i) => opt(m === right ? 'ok' : 'x' + i, rich(full(m)))), answer: 'ok', after, onAnswer };
  }
  return { kind: 'choice', tag: lab, level: FORM_LEVEL[s.f],
    prompt: `<p class="prompt-sent" lang="ja">${rubyHTML(frame, true).replace('\u0000', '<span class="blank">　　　</span>')}</p><p class="prompt-vi-s">${esc(s.vi)}</p><p class="prompt-hint">Động từ: <span lang="ja">${rich(v.dict)}</span></p>`,
    opts: shuffle([right, ...opts]).map((m, i) => opt(m === right ? 'ok' : 'x' + i, rich(m))), answer: 'ok', after, onAnswer };
}
export function buildThe(o) {
  const forms = o.forms?.length ? o.forms : [...learnedForms()];
  const T = FTPL.filter(t => forms.includes(t.form));
  if (T.length < 2) return [];
  const out = [];
  const types = o.qt === 'mix' || !o.qt ? ['vn', 'nv', 'dien'] : [o.qt];
  const used = new Map();
  for (const ph of phrasesFrom(o)) {
    if (ctGate(ph.it)) { // v71: từ đã có câu theo dạng — chỉ dùng câu thật (không ghép khuôn)
      if (!used.has(ph.it.id)) used.set(ph.it.id, new Set());
      const q = ctTheQ(ph.it, forms, types[Math.floor(Math.random() * types.length)], used.get(ph.it.id));
      if (q) out.push(q);
      if (out.length >= o.count) break;
      continue;
    }
    const mine = shuffle(T).map(t => makeSent(ph, t)).filter(Boolean);
    if (mine.length < 3) continue;
    const s = mine[0], others = mine.slice(1);
    const qt = types[Math.floor(Math.random() * types.length)];
    const lab = 'Thể động từ — ' + FORMS[s.t.form];
    const onAnswer = ok => recForm(s.t.form, ph.v.group, ok);
    const after = sentHTML(s.jp) + `<p class="muted small">${esc(FORMS[s.t.form])} của <span lang="ja">${rich(ph.v.dict)}</span>: <span lang="ja">${rich(conjPart(ph.v, s.t.form)?.mark || '')}</span></p>`;
    if (qt === 'vn') {
      const seen = new Set([plain(s.jp)]), opts = others.filter(x => !seen.has(plain(x.jp)) && seen.add(plain(x.jp))).slice(0, 3);
      if (opts.length < 2) continue;
      out.push({ kind: 'choice', tag: lab, level: FORM_LEVEL[s.t.form], prompt: `<p class="prompt-vi">${esc(s.vi)}</p>`, hint: 'Chọn câu tiếng Nhật đúng nghĩa', opts: shuffle([s, ...opts]).map((x, i) => opt(x === s ? 'ok' : 'x' + i, rich(x.jp))), answer: 'ok', after, onAnswer });
    } else if (qt === 'nv') {
      const seen = new Set([s.vi]), opts = others.filter(x => !seen.has(x.vi) && seen.add(x.vi)).slice(0, 3);
      if (opts.length < 2) continue;
      out.push({ kind: 'choice', tag: lab, level: FORM_LEVEL[s.t.form], prompt: `<p class="prompt-sent" lang="ja">${rubyHTML(s.jp, true)}</p>`, hint: 'Chọn nghĩa đúng', opts: shuffle([s, ...opts]).map((x, i) => opt(x === s ? 'ok' : 'x' + i, esc(x.vi), false)), answer: 'ok', after, onAnswer });
    } else {
      // điền: giữ khung câu của thể đúng, chỗ trống là phần động từ đã chia
      const seen = new Set([plain(s.verb)]), opts = others.map(x => x.verb).filter(m => !seen.has(plain(m)) && seen.add(plain(m))).slice(0, 3);
      if (opts.length < 2) continue;
      const frame = s.chunks.map(c => (c === s.verb ? '\u0000' : c)).join('') + (/[！？。]$/.test(plain(s.chunks.at(-1))) ? '' : '。');
      out.push({ kind: 'choice', tag: lab, level: FORM_LEVEL[s.t.form],
        prompt: `<p class="prompt-sent" lang="ja">${rubyHTML(frame, true).replace('\u0000', '<span class="blank">　　　</span>')}</p><p class="prompt-vi-s">${esc(s.vi)}</p><p class="prompt-hint">Động từ: <span lang="ja">${rich(ph.v.dict)}</span></p>`,
        opts: shuffle([s.verb, ...opts]).map((m, i) => opt(m === s.verb ? 'ok' : 'x' + i, rich(m))), answer: 'ok', after, onAnswer });
    }
    if (out.length >= o.count) break;
  }
  if (types.includes('dien')) out.push(...fxQs(o, forms).slice(0, Math.ceil(o.count / 3)));
  return shuffle(out).slice(0, o.count);
}
export async function renderThe(view, ctx) {
  const o = { source: 'learned', qt: 'mix', ...(await kvGet('pThe', {})) };
  await loadCT(); // v71: câu thật theo dạng (lỗi / không mạng thì dùng câu ghép theo khuôn như cũ)
  const lf = [...learnedForms()];
  const f = await setupPage(view, ctx, {
    key: 'pThe', title: 'Thể động từ trong câu', route: '#/luyen/the',
    intro: 'Câu ngẫu nhiên ghép từ cụm hay đi kèm của động từ đã học, chia theo các thể bạn đã học: bị động, sai khiến, sai khiến bị động, khả năng… Mỗi câu có 4 phương án chỉ khác nhau ở thể.',
    fields: `<fieldset><legend>Thể đã học <small>(chạm để bật/tắt — app nhớ cho mọi máy)</small></legend>${chips('forms', Object.keys(FORMS).map(k => [k, `${FORMS[k]} · ${FORM_LEVEL[k]}`]), lf)}</fieldset>
      <fieldset><legend>Dạng câu hỏi</legend>${chips('qt', FQT, o.qt, false)}</fieldset>` + sourceBlock(o, it => verbInfo(it), { label: 'Động từ lấy từ' }),
    read: f => ({ ...readSource(f), forms: readChips(f, 'forms'), qt: readChip(f, 'qt') }),
    build: buildThe,
    empty: 'Cần ít nhất 2 thể đã học và vài động từ. Bật thêm thể, hoặc chọn "Tất cả" ở phần Động từ lấy từ.',
  });
  // bật/tắt thể = cập nhật danh sách "thể đã học" (đồng bộ)
  f.querySelector('.chips[data-name=forms]').addEventListener('click', () => setTimeout(() => setPrefs({ forms: readChips(f, 'forms') }), 0));
}

// ---------- F5: tính từ trong câu ----------
export const ATPL = [
  { f: 'desu', jp: (S2, a) => `${S2.jp}は${a.pol}`, vi: (S2, v) => `${S2.vi} ${v}.` },
  { f: 'nai', jp: (S2, a) => `${S2.jp}は${a.pol.split(' / ')[0]}`, vi: (S2, v) => `${S2.vi} không ${v}.` },
  { f: 'ta', jp: (S2, a) => `${S2.jp}は昨日[きのう]${a.pol}`, vi: (S2, v) => `${S2.vi} hôm qua ${v}.` },
  { f: 'nakatta', jp: (S2, a) => `${S2.jp}は昨日[きのう]${a.pol}`, vi: (S2, v) => `${S2.vi} hôm qua không ${v}.` },
  { f: 'sou', jp: (S2, a) => `${S2.jp}は${a.pol}`, vi: (S2, v) => `${S2.vi} trông có vẻ ${v}.` },
  { f: 'sugi', jp: (S2, a) => `${S2.jp}は${a.pol}`, vi: (S2, v) => `${S2.vi} quá ${v}.` },
  { f: 'naru', jp: (S2, a) => `${S2.jp}が${a.pol.replace(/ます$/, 'ました')}`, vi: (S2, v) => `${S2.vi} đã trở nên ${v}.` },
];
function buildTinhTu(o) {
  const out = [];
  const adjs = pool(o, it => adjInfo(it));
  for (const it of adjs) {
    const a = adjInfo(it), v = shortVi(it.vi);
    const subj = shuffle(it.subj || [])[0] || { jp: 'これ', vi: 'cái này' };
    const sents = shuffle(ATPL).map(t => { const c = adjConj(a, t.f); return c && c.pol ? { t, jp: t.jp(subj, c) + '。', vi: cap(t.vi(subj, v)) } : null; }).filter(Boolean);
    const r = Math.random();
    if (r < 0.2 && it.ant?.length) {
      // trái nghĩa
      const antR = it.ant[0], antIt = typeof antR === 'string' ? D.items.get(antR) : null;
      const right = antIt ? wordHTML(antIt, 'furi') : typeof antR === 'object' ? rich(antR.w) : '';
      if (right) {
        const wrong = shuffle(adjs.filter(x => x.id !== it.id && x.id !== antIt?.id)).slice(0, 3).map(x => wordHTML(x, 'furi'));
        if (wrong.length >= 2) { out.push({ kind: 'choice', tag: 'Tính từ — trái nghĩa', level: it.level, prompt: `<p class="prompt-jp" lang="ja">${wordHTML(it, 'furi')}</p><p class="prompt-hint">${esc(it.vi)} — từ nào trái nghĩa?</p>`, opts: shuffle([right, ...wrong]).map((h, i) => opt(h === right ? 'ok' : 'x' + i, h)), answer: 'ok' }); continue; }
      }
    }
    if (r < 0.35 && a.type === 'i') {
      const right = adjConj(a, 'sa').mark, wrong = ['adv', 'ta', 'sou'].map(f => adjConj(a, f).mark);
      out.push({ kind: 'choice', tag: 'Tính từ — danh từ chỉ độ', level: it.level, prompt: `<p class="prompt-jp" lang="ja">${wordHTML(it, 'furi')}</p><p class="prompt-hint">${esc(it.vi)} → danh từ "độ ${esc(v)}" là?</p>`, opts: shuffle([right, ...wrong]).map((m, i) => opt(m === right ? 'ok' : 'x' + i, rich(m))), answer: 'ok', after: `<p>〜い → 〜さ: <span lang="ja">${rich(right)}</span> = độ ${esc(v)}.</p>` });
      continue;
    }
    if (sents.length < 3) continue;
    const s = sents[0], opts = sents.slice(1, 4);
    out.push({ kind: 'choice', tag: 'Tính từ trong câu', level: it.level, prompt: `<p class="prompt-vi">${esc(s.vi)}</p>`, hint: 'Chọn câu tiếng Nhật đúng nghĩa',
      opts: shuffle([s, ...opts]).map((x, i) => opt(x === s ? 'ok' : 'x' + i, rich(x.jp))), answer: 'ok', after: sentHTML(s.jp) });
    if (out.length >= o.count) break;
  }
  return out.slice(0, o.count);
}
export const renderTinhTu = (view, ctx) => kvGet('pTT', {}).then(o => setupPage(view, ctx, {
  key: 'pTT', title: 'Tính từ trong câu', route: '#/luyen/tinhtu',
  intro: rich('Chọn câu đúng nghĩa với các dạng: không ~, ~ hôm qua, trông có vẻ ~, quá ~, trở nên ~; danh từ chỉ độ (重[おも]い → 重[おも]さ) và từ trái nghĩa.'),
  fields: sourceBlock({ source: 'learned', ...o }, it => adjInfo(it), { label: 'Tính từ lấy từ' }), read: readSource, build: buildTinhTu,
  empty: 'Chưa có tính từ nào khớp. Chọn "Tất cả".',
}));

// ---------- E2: đếm số ----------
const CNT_DEFAULT = ['つ', '人', '本', '匹', '枚', '個', '台', '杯', '回', '階', '分', '時'];
export function usedCounters() {
  const s = new Set();
  for (const it of D.vocab) { for (const c of [].concat(it.ctr || [])) if (COUNTERS[c]) s.add(c); if (it.pos === 'ctr' && COUNTERS[it.kanji || it.kana]) s.add(it.kanji || it.kana); }
  return s;
}
function buildDem(o) {
  // v41: mức "Theo trình độ": chỉ trợ số từ có chữ Hán đã học (つ, kana… luôn được)
  const cs = (o.cs?.length ? o.cs : CNT_DEFAULT).filter(c => charsOK(c));
  const out = [];
  if (!cs.length) return out;
  for (let k = 0; k < 200 && out.length < o.count; k++) {
    const c = cs[Math.floor(Math.random() * cs.length)], n = 1 + Math.floor(Math.random() * 10);
    const right = COUNTERS[c].r[n - 1], wrong = countWrong(c, n).slice(0, 3);
    if (wrong.length < 2 || out.some(q => q._k === c + n)) continue;
    if (o.qt === 'go' || (o.qt === 'mix' && Math.random() < 0.5)) {
      out.push({ _k: c + n, kind: 'type', tag: 'Đếm số — gõ cách đọc', promptBare: true,
        prompt: `<p class="prompt-jp" lang="ja" data-bare>${n}${esc(c)}</p><p class="prompt-hint">${esc(COUNTERS[c].vi)} — gõ cách đọc bằng kana</p>`,
        accept: [right], answerHTML: esc(right), after: `<p lang="ja">${rich(countMark(c, n))}</p>` });
      continue;
    }
    out.push({ _k: c + n, kind: 'choice', tag: 'Đếm số', promptBare: true,
      prompt: `<p class="prompt-jp" lang="ja" data-bare>${n}${esc(c)}</p><p class="prompt-hint">${esc(COUNTERS[c].vi)} — đọc thế nào?</p>`,
      opts: shuffle([right, ...wrong]).map((r, i) => opt(r === right ? 'ok' : 'x' + i, esc(r))), answer: 'ok',
      after: `<p lang="ja">${rich(countMark(c, n))}</p>` });
  }
  return out;
}
export async function renderDem(view, ctx) {
  const used = usedCounters();
  const o = { cs: [...new Set([...CNT_DEFAULT.filter(c => used.has(c) || ['つ', '人', '本', '匹', '枚', '個'].includes(c))])], ...(await kvGet('pDem', {})) };
  setupPage(view, ctx, {
    key: 'pDem', title: 'Đếm số', route: '#/luyen/dem',
    intro: rich('Đọc số đếm có âm biến: 一本[いっぽん], 三本[さんぼん], 六匹[ろっぴき]… Trong câu hỏi chữ Hán không có furigana vì đây là bài đọc; cách đọc hiện sau khi chọn.'),
    fields: `<fieldset><legend>Trợ số từ</legend>${chips('cs', Object.entries(COUNTERS).map(([c, x]) => [c, `${rich(counterMark(c))} <small>${esc(x.vi.split(/[:,(]/)[0])}</small>`, undefined, true]), o.cs)}</fieldset>
      <fieldset><legend>Cách trả lời</legend>${chips('qt', [['chon', 'Chọn trong 4'], ['go', 'Tự gõ (kana / romaji)'], ['mix', 'Trộn']], o.qt || 'chon', false)}</fieldset>`,
    read: f => ({ cs: readChips(f, 'cs'), qt: readChip(f, 'qt') }), build: buildDem,
  });
}

// Một câu chọn đáp án của từ vựng (dùng cho Ôn hỗn hợp, Ôn nhanh 3 phút). cmpOf: đáp án → mã từ, để so sánh khi chọn nhầm (v31).
export function vocabChoiceQ(it, dir, { noReview = false } = {}) {
  const right = answerOf(it, dir, 'furi');
  const prompt = dir === 'vj' ? `<p class="prompt-vi">${esc(it.vi)}</p>` : dir === 'kr' ? `<p class="prompt-jp" lang="ja" data-bare>${esc(it.kanji)}</p>${bareHintHTML(it)}` : `<p class="prompt-jp" lang="ja">${wordHTML(it, 'furi')}</p>`;
  const q = { kind: 'choice', tag: dir === 'kr' ? 'Từ vựng — đọc chữ Hán' : 'Từ vựng', level: it.level, promptBare: dir === 'kr', prompt,
    hint: dir === 'vj' ? 'Chọn từ tiếng Nhật' : dir === 'kr' ? 'Chọn cách đọc' : 'Chọn nghĩa', answer: right.key, cmpRight: it.id,
    ...(noReview ? {} : { review: { id: it.id, dir } }) };
  // v39: đáp án nhiễu (phải dò cả kho từ) chỉ dựng khi câu được hiện ra — mở Ôn nhanh 3 phút, Ôn hỗn hợp không phải chờ dựng hết 80 câu
  let built = null;
  const build = () => {
    if (!built) { const ds = distractors(it, dir, 'furi'); built = { opts: shuffle([right, ...ds]).map(a => opt(a.key, a.html, a.jp)), cmpOf: Object.fromEntries(ds.filter(a => a.it).map(a => [a.key, a.it.id])) }; }
    return built;
  };
  Object.defineProperty(q, 'opts', { get: () => build().opts, enumerable: true, configurable: true });
  Object.defineProperty(q, 'cmpOf', { get: () => build().cmpOf, enumerable: true, configurable: true });
  return q;
}

// ---------- F7: ôn hỗn hợp hôm nay ----------
let _md = null, _mdKey = '';
export function mixedDue() {
  // v39: nhớ tạm trong 1 phút nếu tiến độ chưa đổi (Trang chủ, Luyện tập, Ôn hỗn hợp đều cần)
  const key = `${progVersion()}:${D.items.size}:${Math.floor(Date.now() / 60e3)}`;
  if (_md && _mdKey === key) return { vocab: [..._md.vocab], kanji: [..._md.kanji], grammar: [..._md.grammar], sent: [..._md.sent] };
  _md = { vocab: D.vocab.filter(it => dueDirs(it).length), kanji: D.kanji.filter(it => dueDirs(it).length), grammar: D.grammar.filter(it => dueDirs(it).length), sent: sentDue() }; _mdKey = key;
  return { vocab: [..._md.vocab], kanji: [..._md.kanji], grammar: [..._md.grammar], sent: [..._md.sent] };
}
export async function renderMixed(view, ctx) {
  const { buildKanjiQs } = await import('./kanji.js');
  const { buildGrammarQs } = await import('./gdrill.js');
  const due = mixedDue();
  const vq = [];
  for (const it of shuffle(due.vocab).slice(0, 25)) {
    let dirs = dueDirs(it);
    if (!ttsReady()) dirs = dirs.filter(d => d !== 'au');
    const q = vocabChoiceQ(it, dirs[Math.floor(Math.random() * dirs.length)] || 'jv');
    if (q) vq.push(q);
  }
  const kq = buildKanjiQs({ dir: 'mix', source: 'due', count: 12 });
  const gq = buildGrammarQs({ type: 'mix', source: 'due', count: 12 });
  const fq = vq.length + kq.length + gq.length + due.sent.length ? buildThe({ source: 'learned', count: 4, qt: 'mix' }) : [];
  // thể hay sai (Điểm theo thể dưới 70%) → thêm vài câu chia đúng thể đó
  const wf = weakForms();
  if (wf.length && (vq.length + kq.length + gq.length + due.sent.length)) {
    const { conjQ } = await import('./gdrill.js');
    const vs = shuffle(D.vocab.filter(it => verbInfo(it) && status(it) !== 'new'));
    for (const f of wf.slice(0, 3)) { const it = vs.find(x => conjPart(x, f)); const q = it && conjQ(it, f); if (q) fq.push({ ...q, tag: 'Thể hay sai — ' + FORMS[f] }); }
  }
  const sq = dueSentQs(6); // câu dịch đến hạn
  // xen kẽ các loại để không ôn liền một mạch một loại
  const lanes = [vq, kq, gq, sq, fq].filter(l => l.length), qs = [];
  while (lanes.some(l => l.length)) for (const l of lanes) if (l.length) qs.push(l.shift());
  if (!qs.length) { view.innerHTML = backLink + emptyState('Hôm nay không còn gì đến hạn ôn. Học thêm từ mới nhé.', '<a class="btn btn-primary" href="#/moi">Học từ mới</a>'); return; }
  runDrill(view, qs, ctx, { title: 'Ôn hỗn hợp hôm nay', again: () => ctx.go('#/onhon', true) });
}

// ---------- F1: trang các dạng bài ----------
// v40: các con số trên thẻ (dò cả kho ~5.000 từ) điền ở các khung hình sau, thẻ hiện ngay; nhớ số cho tới khi tiến độ đổi
let _hubKey = '', _hubN = {};
let _verbs = null, _adjs = null, _vaKey = '';
const verbsAdjs = () => {
  const k = `${D.items.size}:${D.vocab.length}`;
  if (_vaKey !== k) { _vaKey = k; _verbs = D.vocab.filter(it => verbInfo(it)); _adjs = D.vocab.filter(it => adjInfo(it)); }
  return [_verbs, _adjs];
};
const HUB_N = {
  new: () => stats(D.vocab).new,
  hv: () => D.vocab.filter(it => it.hv && it.kanji && status(it) === 'new').length || null,
  star: () => [...D.vocab, ...D.kanji].filter(x => isStar(x.id)).length || null,
  conf: () => D.vocab.filter(it => (it.confuse || []).length).length || null,
  leech: () => [...D.vocab, ...D.kanji].filter(isLeech).length || null,
  lverbs: () => verbsAdjs()[0].filter(it => status(it) !== 'new').length,
  verbs: () => verbsAdjs()[0].length,
  adjs: () => verbsAdjs()[1].length,
  doc: () => D.dialog.length + D.text.length || null,
  sent: () => { const n = mixedDue().sent.length; return n ? n + ' đến hạn' : null; },
  tpl: () => tplPatterns().length,
};
// v76: Luyện chọn theo mục đích — 3 gợi ý từ chỗ yếu, các dạng bài đã ghim, 6 ô lớn (chạm vào mới ra các dạng bài bên trong).
// Mỗi dạng bài một dòng mô tả; chạm ☆ để ghim lên đầu trang (ghim theo tài khoản, đồng bộ giữa các máy).
const HUB = [
  ['tuvung', 'list', 'Từ vựng', [
    ['#/moi', 'Học từ mới', 'Xem thẻ rồi bấm "Đã học"', 'new'], ['#/moi/doan', 'Học từ mới — đoán nghĩa trước', 'Nhìn âm Hán Việt, đoán nghĩa rồi mới xem thẻ', 'hv'],
    ['#/hoc', 'Trắc nghiệm', 'Việt ↔ Nhật, đọc chữ Hán, nghe'], ['#/ghep', 'Ghép 6 cặp', 'Việt – Nhật, từ điển – ます, tự – tha, trái nghĩa'],
    ['#/danhdau', 'Đã đánh dấu ★', 'Ôn các từ, chữ bạn đã bấm ★', 'star'], ['#/luyen/cau', 'Ghép câu từ ví dụ', 'Sắp xếp mảnh thành câu của từ đã học'],
    ['#/luyen/denham', 'Phân biệt từ dễ nhầm', 'Từ, mẫu gần nghĩa đặt cạnh nhau', 'conf'], ['#/luyen/cungdau', 'Đánh từ cứng đầu', 'Từ, chữ sai từ 4 lần trở lên', 'leech'],
    ['#/luyen/ono', 'Chọn từ tượng thanh', 'ぬるぬる, ずきずき, ぎりぎり… hợp với câu nào'],
    ['#/luyen/thanhngu', 'Ghép nghĩa quán ngữ', '手が空く, 一石二鳥, 猿も木から落ちる… nghĩa là gì']]],
  ['the', 'quiz', 'Chuyển thể & chia', [
    ['#/luyen/chuyenthe', 'Chuyển thể', 'Chọn dạng, chọn nghĩa, nghe, điền vào câu; lượt 3 phút'], ['#/cacthe', 'Các thể (tra cứu)', 'Bảng chia, nghĩa từng dạng, luyện từng dạng'],
    ['#/luyen/chia', 'Luyện thể', 'Gõ thể, chuỗi biến đổi, kính ngữ', 'lverbs'], ['#/luyen/kinhngu', 'Đổi mức nói (kính ngữ)', 'Thân mật → lịch sự → kính ngữ; hiểu câu ở quầy'], ['#/luyen/the', 'Thể động từ trong câu', 'Bị động, sai khiến, khả năng… trong câu', 'lverbs'],
    ['#/nguphap/luyen?t=conj', 'Chia động từ', 'Chọn thể đúng, có luật chia', 'verbs'], ['#/luyen/tinhtu', 'Tính từ trong câu', 'Không ~, đã ~, trông có vẻ ~, quá ~', 'adjs']]],
  ['ngphap', 'book', 'Ngữ pháp', [
    ['#/nguphap/luyen', 'Bài tập ngữ pháp', '10 dạng: điền, sắp xếp, câu ★, tìm chỗ sai…'], ['#/luyen/ngphap', 'Ghép câu theo ngữ pháp', 'Mẫu + động từ đã học → câu mới', 'tpl'],
    ['#/nguphap/nhom', 'Ngữ pháp theo nhóm', 'Các mẫu cùng nghĩa đặt cạnh nhau'], ['#/nguphap/thithu', 'Thi thử', 'Đề ngắn theo cấp, tính giờ']]],
  ['doc', 'chat', 'Nghe, đọc & dịch', [
    ['#/doc', 'Hội thoại & bài đọc', 'Đọc song ngữ, đóng vai, nghe cả bài', 'doc'], ['#/dich', 'Luyện dịch theo câu', 'Nhật ↔ Việt theo cấp', 'sent'],
    ['#/luyen/truongam', 'Nghe: trường âm, âm ngắt', 'おばさん / おばあさん, きて / きって'], ['#/luyen/khaungu', 'Nghe khẩu ngữ rút gọn', '〜てる, 〜ちゃう, Kansai 〜へん'],
    ['#/luyen/nhanvien', 'Nhân viên nói gì – mình đáp gì', 'Cửa hàng, quán ăn, ga, bưu điện, phòng khám'],
    ['#/luyen/hyogo', 'Nghe tiếng Hyogo', 'Câu Kansai / Harima ở xưởng → chọn câu chuẩn, nghĩa'],
    ['#/giayto', 'Đọc giấy tờ thật', 'Phiếu lương, bảng ca, hợp đồng, thuế']]],
  ['han', 'han', 'Chữ Hán & Hán Việt', [
    ['#/chuhan/on', 'Ôn chữ Hán', 'Chữ → Hán Việt, Hán Việt → chữ'], ['#/luyen/hanviet', 'Đoán nghĩa từ Hán Việt', 'Thấy âm Hán Việt → chọn nghĩa'],
    ['#/luyen/amon', 'Âm On từ âm Hán Việt', 'HỌC → ガク, QUẢN LÝ → かんり'], ['#/luyen/giongchu', 'Chữ Hán trông giống', '未[み] / 末[まつ], 待[ま]つ / 持[も]つ'],
    ['#/luyen/tiento', 'Tiền tố – hậu tố Hán', '未[み], 無[む], 〜代[だい], 〜料[りょう], 〜費[ひ]']]],
  ['viet', 'flag', 'Lợi thế người Việt', [
    ['#/luyen/trotu', 'Trợ từ đi theo động từ', 'を / に / で / が theo từng động từ'], ['#/luyen/katakana', 'Từ katakana: đoán từ gốc', 'シフト = shift, クレーム = claim'],
    ['#/luyen/dongtu', 'Một chữ Việt – nhiều động từ Nhật', '"mặc": 着[き]る / はく / かぶる'], ['#/luyen/dem', 'Đếm số', 'いっぽん, さんぼん, ろっぴき']]],
];
const HUB_ALL = HUB.flatMap(g => g[3]);
const pinsOf = () => (Array.isArray(D.prefs.lpins) ? D.prefs.lpins : []).filter(h => HUB_ALL.some(x => x[0] === h));
// 3 gợi ý từ chỗ yếu: thể hay sai, từ cứng đầu, mẫu ngữ pháp đến hạn; thiếu thì bù việc thường làm
function hubTips() {
  const out = [];
  const wf = weakForms()[0];
  if (wf) { const x = D.fstat[wf], all = Object.entries(x).filter(([k]) => k !== 't').reduce((s, [, v]) => [s[0] + v[0], s[1] + v[1]], [0, 0]); out.push({ h: `#/luyen/chuyenthe?f=${wf}`, t: `Chuyển thể · ${FORMS[wf] || wf}`, d: `Đúng ${Math.round((all[0] / all[1]) * 100)}% — thể hay sai nhất`, c: 'ng' }); }
  const nl = [...D.vocab, ...D.kanji].filter(isLeech).length;
  if (nl) out.push({ h: '#/luyen/cungdau', t: 'Đánh từ cứng đầu', d: `${nl} từ, chữ sai từ 4 lần trở lên`, c: 'warn' });
  const gd = stats(D.grammar).due;
  if (gd) out.push({ h: '#/onngu', t: 'Ôn ngữ pháp đến hạn', d: `${gd} mẫu sắp quên`, c: 'blue' });
  const nn = stats(D.vocab).new;
  if (out.length < 3 && D.vocab.some(it => status(it) !== 'new')) out.push({ h: '#/luyen/chuyenthe', t: 'Chuyển thể', d: 'Từ đã học: chọn dạng đúng, nghe; lượt 3 phút', c: 'blue' });
  if (out.length < 3 && nn) out.push({ h: '#/moi', t: 'Học từ mới', d: `${nn} từ chưa học trong kho`, c: 'blue' });
  if (out.length < 3) out.push({ h: '#/nhanh3', t: 'Ôn nhanh 3 phút', d: 'Mục quá hạn lâu nhất hỏi trước', c: 'blue' });
  return out.slice(0, 3);
}
export function renderHub(view, g = '') {
  const key = `${progVersion()}:${D.items.size}:${D.dialog.length + D.text.length}:${Math.floor(Date.now() / 60e3)}`;
  if (key !== _hubKey) { _hubKey = key; _hubN = {}; }
  const C = _hubN;
  const num = k => (k in C ? (C[k] != null ? `<span class="mode-n">${C[k]}</span>` : '')
    : `<span class="mode-n mode-wait" data-slot="hn-${k}"><span class="tn-loading tn-inline"><span class="tn-spin"></span></span></span>`);
  const pins = pinsOf();
  const row = ([h, t, d, k]) => { const on = pins.includes(h); return `<li class="lx"><a class="lx-a" href="${h}"><span class="lx-t"><b>${esc(t)}</b><small>${rich(d)}</small></span>${k ? num(k) : ''}</a>
    <button type="button" class="icon-btn lx-pin${on ? ' is-on' : ''}" data-pin="${esc(h)}" aria-pressed="${on}" aria-label="${on ? 'Bỏ ghim' : 'Ghim lên đầu trang Luyện'}">${icon('star')}</button></li>`; };
  const grp = HUB.find(x => x[0] === g);
  if (grp) {
    view.innerHTML = `<h1 class="h1">${esc(grp[2])}</h1><p class="small muted">Mặc định mọi bài chỉ dùng từ bạn đã học. Chạm ☆ để ghim dạng bài lên đầu trang Luyện.</p><ul class="lx-l">${grp[3].map(row).join('')}</ul>`;
  } else {
    const due = mixedDue(), nDue = due.vocab.length + due.kanji.length + due.grammar.length + due.sent.length;
    const pinned = pins.map(h => HUB_ALL.find(x => x[0] === h)).filter(Boolean);
    view.innerHTML = `<h1 class="h1">Luyện</h1>
      ${nDue ? `<a class="btn btn-primary btn-block" href="#/onhon">Ôn hỗn hợp hôm nay · ${nDue} mục đến hạn</a>` : ''}
      <h2 class="h2">Gợi ý cho bạn</h2>
      <div class="lx-tips">${hubTips().map(x => `<a class="lx-tip is-${x.c}" href="${x.h}"><b>${esc(x.t)}</b><small>${esc(x.d)}</small></a>`).join('')}</div>
      ${pinned.length ? `<h2 class="h2">Đã ghim</h2><ul class="lx-l">${pinned.map(row).join('')}</ul>` : ''}
      <h2 class="h2">Chọn theo mục đích</h2>
      <nav class="tiles lx-tiles" aria-label="Các nhóm dạng bài">${HUB.map(([k, ic, t, items]) => `<a class="tile-l" href="#/luyen?g=${k}">${icon(ic)}<b>${esc(t)}</b><small>${items.length} dạng bài</small></a>`).join('')}</nav>
      <p class="small muted">Mặc định mọi bài chỉ dùng từ bạn đã học; đổi được ở phần "Lấy từ nào" của từng bài.</p>`;
  }
  view.querySelectorAll('[data-pin]').forEach(b => { b.onclick = async e => {
    e.preventDefault();
    const h = b.dataset.pin, p = pinsOf(), i = p.indexOf(h);
    if (i >= 0) p.splice(i, 1); else p.push(h);
    await setPrefs({ lpins: p });
    renderHub(view, g);
  }; });
  const fns = {};
  for (const k of Object.keys(HUB_N)) if (!(k in C) && view.querySelector(`[data-slot="hn-${k}"]`)) fns['hn-' + k] = () => { const v = HUB_N[k](); C[k] = v; return v != null ? `<span class="mode-n">${v}</span>` : ''; };
  fillSlots(view, fns, { budget: 6 });
}
