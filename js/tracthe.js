// v74: TRA CỨU → CÁC THỂ. Hai cách xem:
//  · Theo loại từ — động từ (nhóm 1 / 2 / 3), tính từ い, tính từ な, danh từ, kính ngữ. Chọn một từ mẫu (hoặc "Đổi từ": bất kỳ từ nào
//    trong kho, từ đã học lên trước) → bảng mọi dạng: luật chia của đúng nhóm, kết quả có furigana (phần đổi tô xanh), nghĩa tiếng Việt
//    ngay dưới, dòng nói tắt (〜てる, 〜ちゃう…), chấm tiến độ (đã luyện / hay sai, theo điểm từng thể). Chạm một dòng → Luyện dạng này,
//    mở trang nghĩa, nghe, câu ví dụ của chính từ đó.
//  · Theo ý nghĩa — "Không", "Đã", "Bị / được"… mỗi nghĩa gom đủ cách nói ở mọi loại từ; trang riêng #/cacthe/y/<mã>.
// Nghĩa của dạng ghép theo đúng loại từ: danh từ dùng nghĩa danh từ (料理 = món ăn), động từ dùng nghĩa động từ (料理する = nấu ăn);
// danh từ không có dạng "có thể / bị / bắt…" nên không bao giờ ra "có thể món ăn". Chỗ khuôn chung nghe gượng: bảng ghi đè trong
// data/cacthe.json (gl: nghĩa từng dạng của từng từ, noun: câu nghĩa của danh từ). Mọi khối thu gọn / mở rộng được (nhớ trên máy).
import { D } from './data.js';
import { esc, rich, plain, reading, icon } from './util.js';
import { FORMS, verbInfo, conjugate, formVi, verbVi, shortVi, GROUP_VI } from './conj.js';
import { adjInfo, adjConj } from './adj.js';
import { status, P } from './srs.js';
import { GKEY } from './fstat.js';
import { pageOfForm, formsOfPage, gramsForForm } from './formgram.js';
import { formAt } from './inform.js';
import { loadCT, ctGet, ctByForm, ctSentHTML } from './cauthe.js';
import { speak, ttsReady } from './tts.js';
import { toast } from './util.js';
import { keigoOf, keigoPassive } from './keigo.js';

// ---------- dữ liệu chữ (trang nghĩa, nghĩa ghi đè) ----------
let DATA = null, _dp = null;
export function loadCacThe() {
  if (DATA) return Promise.resolve(DATA);
  if (!_dp) _dp = fetch('data/cacthe.json').then(r => (r.ok ? r.json() : Promise.reject(new Error('HTTP ' + r.status)))).then(j => (DATA = j)).catch(() => (DATA = { pages: [], gl: {}, noun: {} }));
  return _dp;
}
const pageDef = k => (DATA?.pages || []).find(p => p.k === k) || null;

// ---------- trạng thái (chặng xem, từ đang chọn) + khối đang mở ----------
const ssGet = (k, d) => { try { return JSON.parse(sessionStorage.getItem(k) || 'null') ?? d; } catch { return d; } };
const ssSet = (k, v) => { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch { } };
const lsGet = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? d; } catch { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } };
const OPK = 'tn-ct-op';
let OP = null;
const opMap = () => (OP ||= lsGet(OPK, {}));
const isOpen = (k, def = false) => (Object.prototype.hasOwnProperty.call(opMap(), k) ? !!opMap()[k] : def);
const setOpen = (k, v) => { opMap()[k] = !!v; lsSet(OPK, OP); };

// ---------- từ mẫu ----------
const SAMPLES = {
  g1: ['書く', '飲む', '話す', '待つ', '買う', '帰る', '行く'], g2: ['食べる', '見る', '起きる', '片付ける'], g3: ['する', '来る', '料理', '掃除', '確認'],
  i: ['高い', '安い', '冷たい', 'おいしい', 'いい'], na: ['静か', '元気', 'きれい', '簡単'], n: ['学生', '雨', '休み', '料理'],
};
const GOF = { v5: 'g1', v1: 'g2', suru: 'g3', kuru: 'g3' };
const posOK = (it, wt, vg) => {
  if (!it || it.reg === 'kansai') return false;
  if (wt === 'v') { const v = verbInfo(it); return !!v && (!vg || GOF[v.group] === vg); }
  if (wt === 'i') return it.pos === 'adj-i' && !!adjInfo(it);
  if (wt === 'na') return it.pos === 'adj-na' && !!adjInfo(it);
  if (wt === 'n') return it.pos === 'n' || it.pos === 'n-suru';
  return false;
};
const head = it => it.kanji || it.kana;
const findW = (key, wt, vg) => D.vocab.find(it => head(it) === key && posOK(it, wt, vg)) || null;
const samplesOf = (wt, vg) => (wt === 'v' ? SAMPLES[vg] : SAMPLES[wt] || []).map(k => findW(k, wt, wt === 'v' ? vg : null)).filter(Boolean);
// từ đã học gần đây của loại này (để "Đổi từ")
function learnedOf(wt, vg, n = 10) {
  const out = [];
  for (const it of D.vocab) if (status(it) !== 'new' && posOK(it, wt, wt === 'v' ? vg : null)) out.push(it);
  return out.sort((a, b) => (P.get(b.id)?.first || 0) - (P.get(a.id)?.first || 0)).slice(0, n);
}
// đặt một từ vào đúng loại / nhóm của nó (dùng cho ?w= và khi chọn từ khác loại trong "Đổi từ")
function placeW(st, it) {
  const wt = verbInfo(it) ? 'v' : it.pos === 'adj-i' ? 'i' : it.pos === 'adj-na' ? 'na' : 'n';
  st.wt = wt; if (wt === 'v') st.vg = GOF[verbInfo(it).group];
  st.w[wt === 'v' ? st.vg : wt] = it.id;
}
function searchW(q, wt, vg) {
  const f = String(q || '').normalize('NFKC').trim().toLowerCase();
  if (!f) return [];
  const out = [];
  for (const it of D.vocab) {
    if (!posOK(it, wt, wt === 'v' ? vg : null)) continue;
    if ((it.kanji || '').includes(f) || (it.kana || '').includes(f) || String(it.vi || '').toLowerCase().includes(f)) out.push(it);
  }
  return out.sort((a, b) => (status(a) === 'new') - (status(b) === 'new') || (a.kana || '').length - (b.kana || '').length).slice(0, 12);
}
const anyOK = it => posOK(it, 'v') || posOK(it, 'i') || posOK(it, 'na') || posOK(it, 'n');
function searchAll(q) {
  const f = String(q || '').normalize('NFKC').trim().toLowerCase();
  if (!f) return [];
  const out = [];
  for (const it of D.vocab) if (anyOK(it) && ((it.kanji || '').includes(f) || (it.kana || '').includes(f) || String(it.vi || '').toLowerCase().includes(f))) out.push(it);
  return out.sort((a, b) => (status(a) === 'new') - (status(b) === 'new') || (a.kana || '').length - (b.kana || '').length).slice(0, 12);
}
const otherLabel = it => { const v = verbInfo(it); return v ? { g1: 'Nhóm 1', g2: 'Nhóm 2', g3: 'Nhóm 3' }[GOF[v.group]] : it.pos === 'adj-i' ? 'Tính từ い' : it.pos === 'adj-na' ? 'Tính từ な' : 'Danh từ'; };

// ---------- nghĩa ----------
const PAREN = /\s*[（(][^()（）]*[)）]\s*/g;
function segs(vi) {
  const s = String(vi || ''), out = [];
  let depth = 0, from = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '(' || c === '（') depth++;
    else if (c === ')' || c === '）') depth = Math.max(0, depth - 1);
    else if (!depth && (c === ',' || c === ';' || c === '；')) { out.push(s.slice(from, i)); from = i + 1; }
  }
  out.push(s.slice(from));
  return out.map(x => x.split(/\s+—\s+/)[0].replace(PAREN, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean);
}
// nghĩa danh từ: danh từ + する lấy đoạn "sự / việc …" hoặc đoạn khác nghĩa động từ (料理: "nấu ăn; món ăn" → "món ăn")
function nounVi(it) {
  const ov = DATA?.noun?.[it.id]?.n;
  if (ov) return ov;
  const ss = segs(it.vi);
  if (it.pos !== 'n-suru') return ss[0] || '';
  const nn = ss.find(x => /^(sự|việc|cuộc)\s/i.test(x));
  if (nn) return nn;
  const v = verbVi(it), other = ss.find(x => x !== v);
  return other || 'việc ' + v;
}
const GLV = { masen: 'không {v} (lịch sự)', mashita: 'đã {v} (lịch sự)', masendeshita: 'đã không {v} (lịch sự)', dict: '{v}', nakereba: 'nếu không {v} / phải {v}' };
function glossV(it, f) {
  const ov = DATA?.gl?.[it.id]?.[f];
  if (ov) return ov;
  const v = verbVi(it);
  if (GLV[f]) return GLV[f].replaceAll('{v}', v);
  if (f === 'ukemi' && it.vt === 'tu' && !/^(bị|được)\s/.test(v)) return `(ai đó) ${v} làm mình phiền — bị động chịu thiệt`;
  return formVi(f, it);
}
const GLA = {
  'desu.0': '{a}', 'desu.1': '{a} (lịch sự)', 'nai.0': 'không {a}', 'nai.1': 'không {a} (lịch sự)', 'ta.0': '(lúc đó) {a}', 'ta.1': '(lúc đó) {a} (lịch sự)',
  'nakatta.0': '(lúc đó) không {a}', 'nakatta.1': '(lúc đó) không {a} (lịch sự)', 'te.0': '{a}, và… / vì {a} nên…', 'adv.0': '{A}', 'attr.0': '{a} (đứng trước danh từ)',
  'naru.0': 'trở nên {a}', 'suru.0': 'làm cho {a}', 'ba.0': 'nếu {a}', tara: 'nếu {a}', 'sou.0': 'trông có vẻ {a}', 'sugi.0': 'quá {a}', 'sa.0': 'độ {a}', 'mi.0': '(cảm giác) {a}',
};
function glossA(it, k, type) {
  const ov = DATA?.gl?.[it.id]?.['adj:' + k];
  if (ov) return ov;
  const a = DATA?.gl?.[it.id]?.a || shortVi(it.vi); // gl.a: nghĩa gốc dùng để ghép (vd. 高い → đắt)
  if (/^không\s/.test(a) && /^(nai|nakatta)/.test(k)) return (k.startsWith('nai') ? 'không phải là ' : '(lúc đó) không phải là ') + a;
  return (GLA[k] || '{a}').replaceAll('{a}', a).replaceAll('{A}', type === 'na' ? 'một cách ' + a : a + ' (đứng trước động từ)');
}
const GLN = { da: '{P}', desu: '{P} (lịch sự)', janai: '{N}', janaiP: '{N} (lịch sự)', datta: '(lúc đó) {P}', janakatta: '(lúc đó) {N}', deshita: '(lúc đó) {P} (lịch sự)', de: '{P}, và…', no: '{T}', nanode: 'vì {P}', nanoni: 'dù {P}', naru: '{R}', nara: 'nếu {P}', dattara: 'nếu {P}' };
function glossN(it, k) {
  const o = DATA?.noun?.[it.id] || {}, n = nounVi(it);
  if (o[k]) return o[k];
  const P0 = o.P || 'là ' + n, N0 = o.N || 'không phải ' + n, T0 = o.T || 'lúc là ' + n, R0 = o.R || 'trở thành ' + n;
  return (GLN[k] || '{P}').replace('{P}', P0).replace('{N}', N0).replace('{T}', T0).replace('{R}', R0);
}

// ---------- một ô: dạng của một từ ----------
const NEND = { da: ['だ'], desu: ['です'], janai: ['じゃない', 'ではない'], janaiP: ['じゃありません', 'ではありません'], datta: ['だった'], janakatta: ['じゃなかった', 'ではなかった'], deshita: ['でした'], de: ['で'], no: ['の', '', 'とき'], nanode: ['なので'], nanoni: ['なのに'], naru: ['になる'], nara: ['なら'], dattara: ['だったら'] };
const nounMark = it => it.kf || (it.kanji && /^[一-鿿々]+$/.test(it.kanji) ? `${it.kanji}[${it.kana}]` : it.kanji || it.kana);
// cách nói tắt cạnh dạng chuẩn
const CASUAL = { teiru: 'teru', teshimau: 'chau', teoku: 'toku', tewa: 'chadame', nakereba: 'nakya', shieki: 'shiekiS' };
// key: mã thể động từ ('nai', 'dict', 'masendeshita'), 'adj:nai.0', 'adj:tara', 'n:janai'
export function cellOf(it, key) {
  if (key.startsWith('n:')) {
    const k = key.slice(2), m = nounMark(it), e = NEND[k];
    if (!e) return null;
    const nt = k === 'no' && DATA?.noun?.[it.id]?.nt; // danh từ chỉ thời gian: 夜のシフト thay cho 夜のとき
    return { mark: m + e[0] + (nt || e[2] || ''), kana: it.kana + e[0], stem: m, alt: e[1] ? 'Viết: ' + m + e[1] : '', gloss: glossN(it, k), rule: `+ ${e[0]}${e[2] ? ' + danh từ' : ''}` };
  }
  if (key.startsWith('adj:')) {
    const a = adjInfo(it); if (!a) return null;
    const k = key.slice(4);
    let mark = '', alt = '';
    if (k === 'tara') { const t = adjConj(a, 'ta'); if (!t) return null; mark = t.mark + 'ら'; }
    else {
      const [f, pol] = k.split('.'), c = adjConj(a, f);
      if (!c) return null;
      if (pol === '1') { const ps = String(c.pol || '').split(' / ').filter(Boolean); if (!ps.length) return null; mark = ps[0]; alt = ps[1] || ''; }
      else mark = c.mark;
    }
    const stem = a.type === 'i' ? a.stem : a.base, isIi = a.type === 'i' && plain(a.stem).endsWith('よ') && plain(a.base).endsWith('いい');
    const suf = plain(mark).slice(plain(stem).length);
    const rule = k === 'attr.0' ? (a.type === 'i' ? 'giữ nguyên + danh từ' : '+ な + danh từ') : k === 'desu.0' ? (a.type === 'i' ? 'dạng gốc' : '+ だ')
      : a.type === 'i' ? `${isIi ? 'いい' : 'い'} → ${isIi ? 'よ' : ''}${suf}` : `+ ${suf}`;
    return { mark, kana: reading(mark), stem: isIi ? '' : stem, alt: alt ? `Cũng nói: ${alt}` : '', gloss: glossA(it, k, a.type), rule, fkey: /^(desu|attr)/.test(k) ? '' : 'adj:' + k.split('.')[0].replace('tara', 'ba'), group: a.type };
  }
  if (key.startsWith('kg:')) { // v82: kính ngữ (dạng riêng hoặc khuôn お〜になる / お〜する)
    const t = key.slice(3), k = keigoOf(it, t); if (!k) return null;
    const vv = verbVi(it), pas = t === 'ton' && !k.special ? keigoPassive(it) : null;
    return { mark: k.mark, kana: k.kana, stem: '', alt: pas ? `Cũng nghe: ${pas.mark} (bị động dùng làm tôn kính)` : '', gloss: t === 'ton' ? `(người trên) ${vv}` : `(tôi) ${vv} — cho người trên`, rule: k.rule, fkey: '', group: verbInfo(it)?.group };
  }
  const v = verbInfo(it); if (!v) return null;
  let c;
  if (key === 'dict') c = { mark: v.dict, kana: v.dictKana };
  else if (key === 'masendeshita') { const m = conjugate(v, 'masen'); c = m && { mark: m.mark + 'でした', kana: m.kana + 'でした' }; }
  else c = FORMS[key] ? conjugate(v, key) : null;
  if (!c) return null;
  const stem = v.group === 'kuru' ? '' : v.group === 'suru' ? v.base : v.stem, sk = v.group === 'kuru' ? '' : v.group === 'suru' ? v.baseKana : v.stemKana;
  const suf = c.kana.slice(sk.length);
  const rule = key === 'dict' ? 'dạng gốc (từ điển)' : v.group === 'v5' ? `${v.u} → ${suf}` : v.group === 'v1' ? `bỏ る + ${suf}` : v.group === 'suru' ? `する → ${suf}` : `くる → ${c.kana}`;
  let alt = '';
  const cf = CASUAL[key] && conjugate(v, CASUAL[key]);
  if (cf) alt = `Nói tắt: ${cf.mark}`;
  if (key === 'kano' && (v.group === 'v1' || v.group === 'kuru')) alt = `Nói tắt: ${c.mark.replace(/られる$/, 'れる')} (bỏ ら — nghe nhiều, viết chuẩn thì giữ ら)`;
  return { mark: c.mark, kana: c.kana, stem, alt, gloss: glossV(it, key), rule, fkey: FORMS[key] ? key : '', group: v.group };
}
// chữ đã chia: phần thân giữ nguyên, phần đổi tô xanh
const markHTML = (cl, big = false) => {
  const m = cl.mark, s = cl.stem;
  const h = s && m.startsWith(s) ? `${rich(s)}<b class="ct-hl">${rich(m.slice(s.length))}</b>` : `<b class="ct-hl">${rich(m)}</b>`;
  return `<span class="ct-m${big ? ' is-big' : ''}" lang="ja">${h}</span>`;
};
// chấm tiến độ của một thể (điểm theo thể: đúng / số lần làm, theo nhóm của từ)
function dotOf(fkey, group) {
  if (!fkey) return '';
  const x = D.fstat?.[fkey], c = x?.[GKEY(group)] || null, all = x ? Object.entries(x).filter(([k]) => k !== 't').reduce((s, [, v]) => [s[0] + v[0], s[1] + v[1]], [0, 0]) : null;
  const r = c && c[1] ? c : all && all[1] ? all : null;
  if (!r) return '<span class="ct-dot" title="Chưa luyện thể này" aria-label="chưa luyện"></span>';
  const pct = Math.round((r[0] / r[1]) * 100), cls = r[1] >= 3 && pct < 70 ? 'is-ng' : pct >= 80 && r[1] >= 3 ? 'is-ok' : 'is-mid';
  return `<span class="ct-dot ${cls}" title="Đã luyện ${r[1]} lần · đúng ${pct}%" aria-label="${cls === 'is-ng' ? 'hay sai' : 'đã luyện'} ${pct}%"></span>`;
};

// ---------- bảng theo loại từ ----------
const VNAME = {
  masu: 'Lịch sự', masen: 'Không (lịch sự)', mashita: 'Đã (lịch sự)', masendeshita: 'Đã không (lịch sự)', dict: 'Thể từ điển', nai: 'Không', nakatta: 'Đã không', ta: 'Đã',
  te: 'Thể て (nối, nhờ)', teiru: 'Đang / trạng thái', teshimau: 'Lỡ / xong hẳn', teoku: 'Làm sẵn', tewa: 'Không được (cấm)', tai: 'Muốn', ikou: 'Rủ / định làm',
  ba: 'Nếu (ば)', tara: 'Nếu / khi (たら)', nakereba: 'Nếu không · phải', kano: 'Có thể', ukemi: 'Bị / được', shieki: 'Bắt / cho làm', shiekiukemi: 'Bị bắt làm', sasete: 'Xin cho tôi làm',
  meirei: 'Mệnh lệnh', kinshi: 'Cấm (〜な)', nagara: 'Vừa… vừa…', sou: 'Trông sắp / có vẻ', sugiru: 'Quá…', yasui: 'Dễ…', nikui: 'Khó…', kata: 'Cách làm', tari: 'Nào là… (liệt kê)', zu: 'Không… mà (ずに)',
};
const VSEC = [['LỊCH SỰ', ['masu', 'masen', 'mashita', 'masendeshita']], ['THỂ THƯỜNG', ['dict', 'nai', 'nakatta', 'ta']], ['NHÓM て', ['te', 'teiru', 'teshimau', 'teoku', 'tewa']],
  ['MUỐN · Ý CHÍ', ['tai', 'ikou']], ['ĐIỀU KIỆN', ['ba', 'tara', 'nakereba']], ['KHẢ NĂNG · BỊ ĐỘNG · SAI KHIẾN', ['kano', 'ukemi', 'shieki', 'shiekiukemi', 'sasete']],
  ['MỆNH LỆNH · CẤM', ['meirei', 'kinshi']], ['GHÉP ĐUÔI', ['nagara', 'sou', 'sugiru', 'yasui', 'nikui', 'kata', 'tari', 'zu']]];
const ANAME = { 'desu.0': 'Hiện tại', 'desu.1': 'Lịch sự', 'nai.0': 'Không', 'nai.1': 'Không (lịch sự)', 'ta.0': 'Đã', 'ta.1': 'Đã (lịch sự)', 'nakatta.0': 'Đã không', 'nakatta.1': 'Đã không (lịch sự)', 'te.0': 'Nối câu', 'adv.0': 'Phó từ', 'attr.0': 'Bổ nghĩa danh từ', 'naru.0': 'Trở nên', 'suru.0': 'Làm cho', 'ba.0': 'Nếu (ば / なら)', tara: 'Nếu (たら)', 'sou.0': 'Trông có vẻ', 'sugi.0': 'Quá…', 'sa.0': 'Danh từ hóa (độ…)', 'mi.0': 'Cảm giác (〜み)' };
const ASEC = [['HIỆN TẠI', ['desu.0', 'desu.1', 'nai.0', 'nai.1']], ['QUÁ KHỨ', ['ta.0', 'ta.1', 'nakatta.0', 'nakatta.1']], ['NỐI · BỔ NGHĨA', ['te.0', 'adv.0', 'attr.0']],
  ['BIẾN ĐỔI', ['naru.0', 'suru.0']], ['ĐIỀU KIỆN', ['ba.0', 'tara']], ['GHÉP ĐUÔI', ['sou.0', 'sugi.0', 'sa.0', 'mi.0']]];
const NNAME = { da: 'Là (thân mật)', desu: 'Là (lịch sự)', janai: 'Không phải', janaiP: 'Không phải (lịch sự)', datta: 'Đã là', janakatta: 'Đã không phải', deshita: 'Đã là (lịch sự)', de: 'Nối câu (で)', no: 'Bổ nghĩa (の)', nanode: 'Vì là', nanoni: 'Dù là', naru: 'Trở thành', nara: 'Nếu là (なら)', dattara: 'Nếu là (だったら)' };
const NSEC = [['HIỆN TẠI', ['da', 'desu', 'janai', 'janaiP']], ['QUÁ KHỨ', ['datta', 'deshita', 'janakatta']], ['NỐI · BỔ NGHĨA', ['de', 'no', 'nanode', 'nanoni']], ['BIẾN ĐỔI', ['naru']], ['ĐIỀU KIỆN', ['nara', 'dattara']]];
const secsOf = wt => (wt === 'v' ? VSEC.map(([n, ks]) => [n, ks.map(k => [k, VNAME[k]])]) : wt === 'n' ? NSEC.map(([n, ks]) => [n, ks.map(k => ['n:' + k, NNAME[k]])]) : ASEC.map(([n, ks]) => [n, ks.map(k => ['adj:' + k, ANAME[k]])]));
// trang nghĩa của một dòng
const pageKeyOf = key => pageOfForm(key.startsWith('n:') ? key : key.startsWith('adj:') ? 'adj:' + key.slice(4).split('.')[0] : key === 'masendeshita' ? 'nakatta' : key);
// mã thể dùng được ở Chuyển thể
const ADJ_PRACTICE = ['nai', 'ta', 'nakatta', 'te', 'adv', 'naru', 'ba', 'sou', 'sugi', 'suru', 'sa', 'mi'];
const practiceKey = (key, cl) => {
  if (key.startsWith('n:')) return '';
  if (key.startsWith('adj:')) { const f = key.slice(4).split('.')[0]; return ADJ_PRACTICE.includes(f) && !key.endsWith('.1') ? 'adj:' + f : ''; }
  return cl.fkey || '';
};
const chev = (open, cls = '') => icon('chev', `ct-chev${open ? ' is-open' : ''} ${cls}`);

function rowHTML(it, key, name) {
  const cl = cellOf(it, key);
  if (!cl) return '';
  const pg = pageKeyOf(key);
  return `<div class="ct-row" data-key="${esc(key)}">
    <button type="button" class="ct-rb" data-row aria-expanded="false">
      <span class="ct-l"><b>${esc(name)}</b><small lang="ja">${rich(cl.rule)}</small></span>
      <span class="ct-r">${markHTML(cl)}<small class="ct-g">${esc(cl.gloss)}</small>${cl.alt ? `<small class="ct-alt" lang="ja">${rich(cl.alt)}</small>` : ''}</span>
      ${dotOf(cl.fkey, cl.group)}${pg ? '<span class="ct-more" aria-hidden="true">›</span>' : ''}
    </button>
  </div>`;
}
function actHTML(it, key) {
  const cl = cellOf(it, key), pk = practiceKey(key, cl || {}), pg = pageKeyOf(key), pd = pg && pageDef(pg);
  const o = cl && ctGet(it.id, cl.kana);
  return `<div class="ct-act">
    <div class="ct-act-b">
      ${pk ? `<a class="btn btn-primary btn-sm" href="#/luyen/chuyenthe?f=${esc(pk)}">Luyện dạng này</a>` : ''}
      ${pg ? `<a class="btn btn-ghost btn-sm" href="#/cacthe/y/${esc(pg)}">Trang “${esc(pd?.vi || 'nghĩa')}” ›</a>` : ''}
      ${cl ? `<button type="button" class="btn btn-ghost btn-sm" data-say2="${esc(cl.kana)}">${icon('speaker')} Nghe</button>` : ''}
    </div>
    ${o ? ctSentHTML(o) : ''}
  </div>`;
}

// ---------- kính ngữ (bảng tĩnh) ----------
const KG = [['行[い]く・来[く]る', 'いらっしゃる', '参[まい]る・伺[うかが]う'], ['いる', 'いらっしゃる', 'おる'], ['言[い]う', 'おっしゃる', '申[もう]す'], ['見[み]る', 'ご覧[らん]になる', '拝見[はいけん]する'],
  ['食[た]べる・飲[の]む', '召[め]し上[あ]がる', 'いただく'], ['する', 'なさる', 'いたす'], ['知[し]っている', 'ご存[ぞん]じだ', '存[ぞん]じている'], ['会[あ]う', 'お会[あ]いになる', 'お目[め]にかかる'],
  ['くれる', 'くださる', '—'], ['もらう', '—', 'いただく']];
const kgHTML = () => `
  ${cardHTML('kg1', 'Ba mức nói', 'Lịch sự · tôn kính · khiêm nhường', `<p><b>Lịch sự</b> <span lang="ja">(ます・です)</span>: nói với người chưa thân, tổ trưởng.</p>
    <p><b>Tôn kính</b>: nâng hành động của <b>người khác</b> (khách, giám đốc).</p><p><b>Khiêm nhường</b>: hạ hành động của <b>mình</b> khi làm cho người trên.</p>`, true)}
  ${cardHTML('kg2', 'Động từ kính ngữ đặc biệt', '10 động từ hay gặp', `<div class="ct-kg"><span class="ct-kg-h">THƯỜNG</span><span class="ct-kg-h">TÔN KÍNH</span><span class="ct-kg-h">KHIÊM NHƯỜNG</span>
    ${KG.map(r => r.map(c => `<span lang="ja"${c === '—' ? ' class="muted"' : ''}>${rich(c)}</span>`).join('')).join('')}</div>`, true)}
  ${cardHTML('kg3', 'Khuôn chung cho động từ còn lại', 'お〜になる · お〜する · ご〜', `<p>Tôn kính: <span lang="ja">お + (bỏ ます) + になる</span> → <span lang="ja">${rich('お待[ま]ちになる')}</span></p>
    <p>Khiêm nhường: <span lang="ja">お + (bỏ ます) + する</span> → <span lang="ja">${rich('お持[も]ちします')}</span></p>
    <p>Từ Hán + する: <span lang="ja">${rich('ご案内[あんない]します · ご確認[かくにん]ください')}</span></p>
    <p class="muted">Nghe <span lang="ja">${rich('行[い]かれる')}</span> khi cấp trên nói về khách: đó là bị động dùng làm tôn kính, không phải "bị".</p>`)}
  <div class="row-btns"><a class="btn btn-ghost btn-sm" href="#/cacthe/y/tonkinh">Trang Tôn kính ›</a><a class="btn btn-ghost btn-sm" href="#/cacthe/y/khiemnhuong">Trang Khiêm nhường ›</a><a class="btn btn-ghost btn-sm" href="#/kinhngu">Kính ngữ 3 mức ›</a></div>`;
// thẻ thu gọn được
function cardHTML(k, title, sub, body, def = false, cls = '') {
  const o = isOpen(k, def);
  return `<section class="card ct-card${cls}" data-ck="${esc(k)}"><button type="button" class="ct-ch" data-tog="${esc(k)}" aria-expanded="${o}">
    <span><b>${esc(title)}</b>${sub ? `<small lang="ja">${rich(sub)}</small>` : ''}</span>${chev(o)}</button>
    <div class="ct-cb"${o ? '' : ' hidden'}>${body}</div></section>`;
}
const NB_HTML = `<p><b>Nhóm 1</b> — đuôi -u: <span lang="ja">${rich('書[か]く · 飲[の]む · 話[はな]す · 待[ま]つ · 買[か]う')}</span></p>
  <p><b>Nhóm 2</b> — đuôi る, ngay trước る là âm -i / -e: <span lang="ja">${rich('食[た]べる · 見[み]る · 起[お]きる')}</span></p>
  <p><b>Nhóm 3</b> — chỉ có <span lang="ja">する</span>, <span lang="ja">${rich('来[く]る')}</span> và danh từ + <span lang="ja">する</span>: <span lang="ja">${rich('掃除[そうじ]する · 料理[りょうり]する')}</span></p>
  <p class="ct-warn">Bẫy: trông như nhóm 2 nhưng là <b>nhóm 1</b>: <span lang="ja">${rich('帰[かえ]る · 入[はい]る · 切[き]る · 走[はし]る · 知[し]る · 要[い]る')}</span> → <span lang="ja">${rich('帰[かえ]ります')}</span>, không phải <span lang="ja">${rich('帰[かえ]ます')}</span>.</p>
  <p class="muted small">Động từ một chữ Hán + する (<span lang="ja">${rich('愛[あい]する · 適[てき]する')}</span>) có vài dạng riêng: <span lang="ja">${rich('愛[あい]せる · 適[てき]さない')}</span>.</p>`;
const TE_HTML = `<div class="ct-te">${[['う · つ · る', 'って', '買[か]って · 待[ま]って · 帰[かえ]って'], ['む · ぶ · ぬ', 'んで', '飲[の]んで · 呼[よ]んで'], ['く', 'いて', '書[か]いて · 聞[き]いて'], ['ぐ', 'いで', '急[いそ]いで · 泳[およ]いで'], ['す', 'して', '話[はな]して · 出[だ]して']]
  .map(([a, b, c]) => `<span lang="ja">${a}</span><b lang="ja">${b}</b><span lang="ja">${rich(c)}</span>`).join('')}
  <span class="ct-ng">ngoại lệ</span><b lang="ja" class="ct-ng">って</b><span lang="ja">${rich('行[い]く → 行[い]って (không phải 行[い]いて)')}</span></div>
  <p class="small muted">Thể た đi y hệt: đổi て → た, で → だ.</p>`;
const TIP = {
  i: 'Tính từ い tự chia ở đuôi い. Ngoại lệ duy nhất: いい → よくない, よかった. Bẫy: きれい, きらい, ゆうめい trông như đuôi い nhưng là tính từ な.',
  na: 'Tính từ な không tự chia — chỉ thêm đuôi, giống hệt danh từ. Khác danh từ ở một chỗ: bổ nghĩa bằng な (静[しず]かなところ), danh từ dùng の.',
  n: 'Danh từ chia giống tính từ な (だ · じゃない · だった · でした), bổ nghĩa bằng の. Danh từ không có các dạng "có thể, bị, bắt…" — những dạng đó chỉ có ở động từ (料理[りょうり] → 料理[りょうり]する).',
};

// ---------- bóc tách dạng lạ ----------
const hira = s => String(s || '').replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
// dạng nói tắt cuối từ → dạng đủ (運ばれてた → 運ばれていた) để dò; ghi chú lại cho người học
const CAS_EXP = [[/てた$/, 'ていた'], [/でた$/, 'でいた'], [/てる$/, 'ている'], [/でる$/, 'でいる'], [/てます$/, 'ています'], [/でます$/, 'でいます'], [/てない$/, 'ていない'], [/でない$/, 'でいない'],
  [/てました$/, 'ていました'], [/ちゃった$/, 'てしまった'], [/じゃった$/, 'でしまった'], [/ちゃう$/, 'てしまう'], [/じゃう$/, 'でしまう'], [/といた$/, 'ておいた'], [/どいた$/, 'でおいた'], [/とく$/, 'ておく'], [/どく$/, 'でおく']];
const _fo = new Map();
const formsAll = it => { if (!_fo.has(it.id)) _fo.set(it.id, H_formsOf ? H_formsOf(it, null, 'all') : []); return _fo.get(it.id); };
let H_formsOf = null;
import('./heart.js').then(m => { H_formsOf = m.formsOf; }).catch(() => { });
export function analyze(text) {
  const t = String(text || '').normalize('NFKC').replace(/\s+/g, '').replace(/[。、！？!?]+$/, '');
  if (!t) return null;
  const vars = [[t, '']];
  for (const [re, to] of CAS_EXP) if (re.test(t)) { vars.push([t.replace(re, to), `${t.match(re)[0]} = ${to} (nói tắt)`]); break; }
  const c0 = t[0], h0 = hira(t)[0];
  const cands = D.vocab.filter(it => it.reg !== 'kansai' && (verbInfo(it) || adjInfo(it)) && ((it.kanji || '')[0] === c0 || hira(it.kana || '')[0] === h0));
  let best = null;
  const take = (it, r, note, extra = 0) => {
    const score = (status(it) !== 'new' ? 0 : 10) + ['N5', 'N4', 'N3', 'N2', 'N1'].indexOf(it.level) + (r.unsure ? 20 : 0) + extra;
    if (!best || score < best.score) best = { it, r, score, note };
  };
  for (const it of cands) for (const [v, note] of vars) {
    const r = formAt(it, v, 0);
    if (r && r.len === v.length) { take(it, r, note); continue; }
    // dạng ghép nhiều lớp (bị động + đang + quá khứ…) — lấy từ bộ dạng của Chuyển thể
    const hv = hira(v), m = formsAll(it).find(c => plain(c.mark) === v || hira(c.kana) === hv);
    if (m) take(it, { mark: m.mark, names: m.names || [(FORMS[m.f] || '').replace(/^thể (?=[a-zà-ỹ])/i, '')].filter(Boolean), vi: m.vi, len: v.length }, note, 1);
  }
  return best;
}
const LAYER_BG = ['#DCE7FA', '#FFF1D6', '#FBE4E1', '#DCF0E5', '#EDE4FA'];
export function analyzeHTML(text) {
  const b = analyze(text);
  if (!text.trim()) return '';
  if (!b) return `<p class="small muted">Không nhận ra dạng này trong kho từ. Gõ đủ cả từ (ví dụ <span lang="ja">食べさせられなかった</span>, <span lang="ja">運ばれてた</span>).</p>`;
  const { it, r } = b, base = verbInfo(it)?.dict || adjInfo(it)?.base || it.kanji || it.kana;
  if (r.dict) return `<p><span lang="ja">${rich(base)}</span> là dạng gốc (từ điển) — <b>${esc(verbInfo(it) ? verbVi(it) : shortVi(it.vi))}</b>.</p>`;
  const note = b.note ? `<p class="small muted" lang="ja">${esc(b.note)}</p>` : '';
  return `<div class="ct-layers"><span class="ct-ly" style="background:var(--surface-2)"><b lang="ja">${rich(base)}</b><small>gốc · ${esc(verbInfo(it) ? verbVi(it) : shortVi(it.vi))}</small></span>
    ${r.names.map((n, i) => `<span class="ct-ly" style="background:${LAYER_BG[i % LAYER_BG.length]}"><b>${esc(n)}</b></span>`).join('')}</div>
    <p>→ <b>${esc(r.vi || '')}</b>${r.unsure ? ' <small class="muted">(có hai cách hiểu, xem câu để chọn)</small>' : ''}</p>${note}
    <p class="small"><button type="button" class="btn btn-ghost btn-sm" data-wopen="${esc(it.id)}">Xem từ <span lang="ja">${rich(base)}</span></button></p>`;
}

// ---------- trang danh mục ----------
export async function renderCacThe(view, ctx, q = '') {
  await loadCacThe();
  const st = ssGet('tn-ct', { view: 'loai', wt: 'v', vg: 'g1', w: {} });
  const qs = new URLSearchParams(q);
  if (qs.get('w')) { // mở thẳng một từ (từ thẻ từ → "Bảng chia đầy đủ")
    const it = D.items.get(qs.get('w'));
    if (it) { st.view = 'loai'; placeW(st, it); }
  }
  const save = () => ssSet('tn-ct', st);
  view.innerHTML = `<h1 class="h1">Các thể</h1>
    ${cardHTML('boc', 'Bóc tách dạng lạ', 'Gõ một dạng lạ → tách từng lớp nghĩa', `<input type="search" class="input ct-in" placeholder="vd. 食べさせられなかった" aria-label="Dạng cần bóc tách" lang="ja" autocomplete="off"><div class="ct-out"></div>`)}
    <div class="ct-seg" role="tablist" aria-label="Cách xem"><button type="button" role="tab" data-view="loai">Theo loại từ</button><button type="button" role="tab" data-view="nghia">Theo ý nghĩa</button></div>
    <div class="ct-body"></div>`;
  const body = view.querySelector('.ct-body');
  const draw = () => {
    save();
    view.querySelectorAll('[data-view]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.view === st.view)));
    body.innerHTML = st.view === 'nghia' ? meaningsHTML() : typeHTML(st);
  };
  draw();
  // bóc tách
  const inp = view.querySelector('.ct-in'), out = view.querySelector('.ct-out');
  let at = 0;
  inp.addEventListener('input', () => { clearTimeout(at); at = setTimeout(() => { out.innerHTML = analyzeHTML(inp.value); }, 250); });
  view.addEventListener('click', e => {
    const t = e.target;
    const tg = t.closest('[data-tog]');
    if (tg) { const k = tg.dataset.tog, card = tg.closest('[data-ck]'), o = !isOpen(k, tg.getAttribute('aria-expanded') === 'true'); setOpen(k, o); tg.setAttribute('aria-expanded', String(o)); card.querySelector('.ct-cb').hidden = !o; tg.querySelector('.ct-chev')?.classList.toggle('is-open', o); return; }
    const vb = t.closest('[data-view]');
    if (vb) { st.view = vb.dataset.view; draw(); return; }
    const wb = t.closest('[data-wt]');
    if (wb) { st.wt = wb.dataset.wt; draw(); return; }
    const gb = t.closest('[data-vg]');
    if (gb) { st.vg = gb.dataset.vg; draw(); return; }
    const sb = t.closest('[data-pick]');
    if (sb) { const it = D.items.get(sb.dataset.pick); if (it && 'other' in sb.dataset) placeW(st, it); else st.w[st.wt === 'v' ? st.vg : st.wt] = sb.dataset.pick; const p = body.querySelector('.ct-pickp'); if (p) p.hidden = true; draw(); return; }
    const cw = t.closest('[data-change]');
    if (cw) { const p = body.querySelector('.ct-pickp'); if (p) { p.hidden = !p.hidden; if (!p.hidden) p.querySelector('input')?.focus(); } return; }
    const all = t.closest('[data-all]');
    if (all) { const v = all.dataset.all === '1'; body.querySelectorAll('[data-ck^="s:"]').forEach(c => setOpen(c.dataset.ck, v)); draw(); return; }
    const say = t.closest('[data-say2]');
    if (say) { if (!ttsReady() || !speak(say.dataset.say2)) toast('Máy chưa có giọng đọc tiếng Nhật. Xem mục Giọng đọc trong Cài đặt.'); return; }
    const rb = t.closest('[data-row]');
    if (rb) {
      const row = rb.closest('.ct-row'), open = rb.getAttribute('aria-expanded') === 'true';
      row.querySelector('.ct-act')?.remove();
      rb.setAttribute('aria-expanded', String(!open));
      if (!open) { const it = D.items.get(body.querySelector('[data-cur]')?.dataset.cur || ''); if (it) { row.insertAdjacentHTML('beforeend', actHTML(it, row.dataset.key)); if (!ctGet(it.id, '')) loadCT([it.level]).then(() => { const a = row.querySelector('.ct-act'); if (a && !a.querySelector('.ct-s')) { const o = ctGet(it.id, cellOf(it, row.dataset.key)?.kana); if (o) a.insertAdjacentHTML('beforeend', ctSentHTML(o)); } }); } }
      return;
    }
  });
  body.addEventListener('input', e => {
    const s = e.target.closest('.ct-q');
    if (!s) return;
    const list = body.querySelector('.ct-qres');
    const r = searchW(s.value, st.wt, st.vg);
    const chipQ = (it, other) => `<button type="button" class="chip" data-pick="${esc(it.id)}"${other ? ' data-other' : ''}><span lang="ja">${esc(head(it))}</span> <small>${esc(shortVi(it.vi))}${other ? ` · ${esc(otherLabel(it))}` : ''}</small></button>`;
    if (r.length || !s.value.trim()) { list.innerHTML = r.map(it => chipQ(it)).join(''); return; }
    // không có trong nhóm đang xem → tìm ở mọi loại, chạm vào sẽ chuyển sang đúng nhóm
    const o = searchAll(s.value);
    list.innerHTML = o.length ? `<p class="small muted ct-qnote">Không có trong mục đang xem. Từ ở mục khác:</p>${o.map(it => chipQ(it, true)).join('')}` : '<p class="small muted">Không thấy từ nào.</p>';
  });
}

function typeHTML(st) {
  const WT = [['v', 'Động từ'], ['i', 'Tính từ い'], ['na', 'Tính từ な'], ['n', 'Danh từ'], ['kg', 'Kính ngữ']];
  const wt = WT.some(w => w[0] === st.wt) ? st.wt : 'v';
  const top = `<div class="chips ct-wt">${WT.map(([k, l]) => `<button type="button" class="chip" data-wt="${k}" aria-pressed="${k === wt}">${l}</button>`).join('')}</div>`;
  if (wt === 'kg') return top + kgHTML();
  const vg = ['g1', 'g2', 'g3'].includes(st.vg) ? st.vg : 'g1';
  const slot = wt === 'v' ? vg : wt;
  const samples = samplesOf(wt, vg);
  let it = st.w?.[slot] && D.items.get(st.w[slot]);
  if (!it || !posOK(it, wt, wt === 'v' ? vg : null)) it = samples[0] || learnedOf(wt, vg, 1)[0] || null;
  const vInfo = wt === 'v' && it ? verbInfo(it) : null;
  const groups = wt === 'v' ? `${cardHTML('nb', 'Nhận biết nhóm', '3 nhóm + 6 động từ hay nhầm nhóm', NB_HTML)}
    <div class="ct-vg">${[['g1', 'Nhóm 1', 'đuôi -u'], ['g2', 'Nhóm 2', '-iる · -eる'], ['g3', 'Nhóm 3', 'する · 来る']].map(([k, n, s]) => `<button type="button" data-vg="${k}" aria-pressed="${k === vg}"><b>${n}</b><small lang="ja">${s}</small></button>`).join('')}</div>` : '';
  if (!it) return top + groups + '<p class="muted">Kho chưa có từ loại này.</p>';
  const learned = learnedOf(wt, vg, 8).filter(x => !samples.includes(x));
  const chip = x => `<button type="button" class="chip ct-sp" data-pick="${esc(x.id)}" aria-pressed="${x.id === it.id}"><span lang="ja">${esc(head(x))}</span><small lang="ja">${esc(x.kana)}</small></button>`;
  const note = wt === 'v' ? `${GROUP_VI[vInfo.group]}${it.vt === 'tu' ? ' · tự động từ (〜が)' : it.vt === 'tha' ? ' · tha động từ (〜を)' : ''}` : { i: 'Tính từ い', na: 'Tính từ な', n: 'Danh từ' }[wt];
  const big = cellOf(it, wt === 'v' ? 'dict' : wt === 'n' ? 'n:da' : 'adj:desu.0');
  const secs = secsOf(wt);
  const nOpen = secs.filter(([n], i) => isOpen('s:' + n, i === 0)).length;
  return `${top}${groups}
    ${TIP[wt] ? `<p class="ct-tip" lang="ja">${rich(TIP[wt])}</p>` : ''}
    <div class="ct-samples"><span class="ct-samples-t">Từ mẫu</span><div class="ct-sp-l">${samples.map(chip).join('')}<button type="button" class="chip ct-change" data-change>＋ Đổi từ</button></div></div>
    <div class="ct-pickp" hidden><input type="search" class="input ct-q" placeholder="Gõ từ (chữ, cách đọc hoặc nghĩa)" aria-label="Tìm từ để chia" autocomplete="off"><div class="chips ct-qres"></div>
      ${learned.length ? `<p class="sub-label">Từ bạn đã học</p><div class="chips">${learned.map(chip).join('')}</div>` : ''}</div>
    <section class="card ct-head" data-cur="${esc(it.id)}"><span lang="ja" class="ct-big">${rich(wt === 'v' ? vInfo.dict : wt === 'n' ? nounMark(it) : adjInfo(it).base)}</span>
      <span class="ct-head-t"><b>${esc(wt === 'v' ? verbVi(it) : wt === 'n' ? nounVi(it) : DATA?.gl?.[it.id]?.a ? it.vi : shortVi(it.vi))}</b><small>${esc(note)}</small>${status(it) !== 'new' ? '<small class="ct-learned">Đã học</small>' : ''}</span>
      ${big ? `<button type="button" class="icon-btn" data-say2="${esc(big.kana)}" aria-label="Nghe">${icon('speaker')}</button>` : ''}</section>
    ${wt !== 'n' ? `<p class="ct-drill"><a class="btn btn-ghost btn-sm" href="#/luyen/chuyenthe?w=${encodeURIComponent(it.id)}">Luyện thể từ này ›</a></p>` : ''}
    ${wt === 'v' && vg === 'g1' ? cardHTML('te', 'Thể て của nhóm 1', 'Nhìn âm cuối: って · んで · いて · いで · して', TE_HTML) : ''}
    <div class="ct-tools"><span class="small muted">${secs.reduce((s, [, ks]) => s + ks.length, 0)} dạng · mở ${nOpen}/${secs.length}</span><button type="button" class="btn btn-ghost btn-sm" data-all="1">Mở hết</button><button type="button" class="btn btn-ghost btn-sm" data-all="0">Thu gọn hết</button></div>
    ${secs.map(([name, ks], i) => {
      const k = 's:' + name, o = isOpen(k, i === 0), rows = ks.map(([key, nm]) => rowHTML(it, key, nm)).filter(Boolean);
      if (!rows.length) return '';
      return `<section class="ct-sec" data-ck="${esc(k)}"><button type="button" class="ct-sh" data-tog="${esc(k)}" aria-expanded="${o}"><span>${esc(name)}</span><small>${rows.length} dạng</small>${chev(o)}</button>
        <div class="ct-cb"${o ? '' : ' hidden'}>${rows.join('')}</div></section>`;
    }).join('')}
    <p class="small muted">Chữ xanh = phần đổi · dòng xanh lá = nghĩa · chấm: <span class="ct-dot is-ok"></span> đã luyện tốt <span class="ct-dot is-ng"></span> hay sai <span class="ct-dot"></span> chưa luyện. Chạm một dòng để luyện, nghe, xem câu ví dụ.</p>`;
}

// ---------- theo ý nghĩa ----------
function exCell(ex) {
  const [id, key] = ex, it = D.items.get(id);
  if (!it) return '';
  const cl = cellOf(it, key);
  return cl ? `<span class="ct-ex">${markHTML(cl)}<small class="ct-g">${esc(cl.gloss)}</small></span>` : '';
}
function meaningsHTML() {
  const ps = DATA?.pages || [];
  const keys = ps.map(p => 'm:' + p.k), nOpen = ps.filter((p, i) => isOpen('m:' + p.k, i === 0)).length;
  return `<p class="small muted">Mỗi nghĩa gom đủ cách nói ở mọi loại từ — để nghe thấy dạng nào cũng nhận ra.</p>
    <div class="ct-tools"><span class="small muted">${ps.length} nghĩa · đang mở ${nOpen}</span><button type="button" class="btn btn-ghost btn-sm" data-mall="1">Mở hết</button><button type="button" class="btn btn-ghost btn-sm" data-mall="0">Thu gọn hết</button></div>
    ${ps.map((p, i) => {
      const k = 'm:' + p.k, o = isOpen(k, i === 0);
      return `<section class="card ct-card ct-mean" data-ck="${esc(k)}"><button type="button" class="ct-ch" data-tog="${esc(k)}" aria-expanded="${o}">
        <span><b>${esc(p.vi)}</b> <small lang="ja">${rich(p.jp || '')}</small></span><small class="ct-cnt">${(p.ex || []).length} ví dụ</small>${chev(o)}</button>
        <div class="ct-cb"${o ? '' : ' hidden'}><div class="ct-exg">${(p.ex || []).map(exCell).join('')}</div>
          <p class="ct-tags">${(p.tags || []).map(t => `<span class="tag">${esc(t)}</span>`).join('')}</p>
          <a class="btn btn-ghost btn-sm" href="#/cacthe/y/${esc(p.k)}">Mở trang “${esc(p.vi)}” ›</a></div></section>`;
    }).join('')}`.replace('data-mall="1"', `data-mall="1" data-mkeys="${esc(keys.join(','))}"`);
}
addEventListener('click', e => { // Mở hết / Thu gọn hết của "Theo ý nghĩa" (danh sách khóa nằm trên nút)
  const b = e.target.closest?.('[data-mall]');
  if (!b) return;
  const v = b.dataset.mall === '1', keys = (b.parentElement.querySelector('[data-mkeys]')?.dataset.mkeys || '').split(',').filter(Boolean);
  keys.forEach(k => setOpen(k, v));
  document.querySelectorAll('.ct-mean[data-ck]').forEach(c => { const o = isOpen(c.dataset.ck); c.querySelector('.ct-cb').hidden = !o; c.querySelector('[data-tog]').setAttribute('aria-expanded', String(o)); c.querySelector('.ct-chev')?.classList.toggle('is-open', o); });
});

// ---------- trang một nghĩa ----------
const EXW = { v5: [['書く', 'g1'], ['買う', 'g1']], v1: [['食べる', 'g2']], v3: [['する', 'g3'], ['来る', 'g3']], i: ['高い', 'いい'], na: ['静か'], n: ['学生'] };
function conjBlockHTML(forms) {
  const vf = forms.filter(f => FORMS[f] && !Object.values(CASUAL).includes(f)), af = forms.filter(f => f.startsWith('adj:')), nf = forms.filter(f => f.startsWith('n:'));
  const line = (label, items) => items.length ? `<span class="ct-pl">${esc(label)}</span><span class="ct-pr">${items.join('')}</span>` : '';
  const ex = (it, key) => {
    const cl = cellOf(it, key); if (!cl) return '';
    const base = key.startsWith('n:') ? nounMark(it) : key.startsWith('adj:') ? adjInfo(it).base : verbInfo(it).dict;
    return `<span class="ct-pe"><span><span lang="ja">${rich(base)}</span> → ${markHTML(cl)}</span><small><span class="ct-rule" lang="ja">${rich(cl.rule)}</span> · <span class="ct-g">${esc(cl.gloss)}</span></small></span>`;
  };
  const blocks = [];
  for (const f of forms.filter(f => f.startsWith('kg:'))) { // v82: kính ngữ — dạng riêng và khuôn chung
    const t = f.slice(3), pick = ks => ks.map(([k, g]) => findW(k, 'v', g)).filter(Boolean).map(it => ex(it, f)).filter(Boolean);
    const SPW = t === 'ton' ? [['行く'], ['来る'], ['いる'], ['言う'], ['見る'], ['食べる'], ['する'], ['知る']] : [['行く'], ['いる'], ['言う'], ['見る'], ['食べる'], ['する'], ['知る'], ['聞く']];
    const GEN = t === 'ton' ? [['待つ'], ['帰る'], ['使う'], ['書く']] : [['待つ'], ['持つ'], ['届ける'], ['伝える']];
    const KAN = [['案内'], ['連絡'], ['説明']].map(([k]) => D.vocab.find(it => head(it) === k && it.pos === 'n-suru')).filter(Boolean).map(it => ex(it, f)).filter(Boolean);
    blocks.push(`<p class="sub-label">Động từ có dạng riêng</p><div class="ct-pg">${line('', pick(SPW))}</div>
      <p class="sub-label">Khuôn chung · ${t === 'ton' ? 'お + thân ます + になる' : 'お + thân ます + する'}</p><div class="ct-pg">${line('', pick(GEN))}</div>
      ${KAN.length ? `<p class="sub-label">Từ Hán + する · ${t === 'ton' ? 'ご〜になる' : 'ご〜する'}</p><div class="ct-pg">${line('', KAN)}</div>` : ''}`);
  }
  for (const f of vf) {
    const rows = [];
    for (const [lbl, list] of [['Nhóm 1', EXW.v5], ['Nhóm 2', EXW.v1], ['Nhóm 3', EXW.v3]]) {
      const its = list.map(([k, g]) => findW(k, 'v', g)).filter(Boolean);
      rows.push(line(lbl, its.map(it => ex(it, f)).filter(Boolean)));
    }
    blocks.push(`<p class="sub-label">Động từ${vf.length > 1 ? ' · ' + esc(VNAME[f] || FORMS[f]) : ''}</p><div class="ct-pg">${rows.join('')}</div>`);
  }
  for (const f of af) {
    const k = f.slice(4), key = 'adj:' + (k.includes('.') || k === 'tara' ? k : k === 'desu' ? 'desu.1' : k + '.0'), rows = [];
    for (const [lbl, list, wt] of [['い', EXW.i, 'i'], ['な', EXW.na, 'na']]) rows.push(line(lbl, list.map(x => findW(x, wt)).filter(Boolean).map(it => ex(it, key)).filter(Boolean)));
    blocks.push(`<p class="sub-label">Tính từ</p><div class="ct-pg">${rows.join('')}</div>`);
  }
  for (const f of nf) blocks.push(`<p class="sub-label">Danh từ</p><div class="ct-pg">${line('', EXW.n.map(x => findW(x, 'n')).filter(Boolean).map(it => ex(it, f)).filter(Boolean))}</div>`);
  return blocks.join('');
}
// câu thật của các thể trong trang: từ đã học trước, tối đa 4 câu, mỗi thể một câu trước
function realSents(forms) {
  const fs = forms.filter(f => FORMS[f] || f.startsWith('adj:'));
  const pool = [...D.vocab.filter(it => status(it) !== 'new'), ...D.vocab.filter(it => status(it) === 'new')];
  const out = [], seen = new Set();
  for (let round = 0; round < 3 && out.length < 4; round++) for (const f of fs) {
    if (out.length >= 4) break;
    const it = pool.find(x => !seen.has(x.id + f + round) && ctByForm(x.id, f) && !out.some(o => o.id === x.id));
    if (!it) continue;
    seen.add(it.id + f + round);
    out.push(ctByForm(it.id, f));
  }
  return out;
}
export async function renderMeaning(view, ctx, key) {
  await loadCacThe();
  const p = pageDef(key);
  if (!p) { view.innerHTML = '<h1 class="h1">Không có trang này</h1><p><a href="#/cacthe">Về Các thể</a></p>'; return; }
  const forms = formsOfPage(key);
  const prac = [...new Set(forms.filter(f => FORMS[f] || (f.startsWith('adj:') && ADJ_PRACTICE.includes(f.slice(4)))))];
  const say = (p.ex || []).map(([id, k]) => { const it = D.items.get(id); return it && cellOf(it, k)?.kana; }).filter(Boolean).join('。');
  const pk = 'pg:' + key + ':';
  const list = (a, cls = '') => (a || []).length ? `<ul class="ct-ul${cls}">${a.map(x => `<li>${rich(x)}</li>`).join('')}</ul>` : '';
  const grams = [...new Map(forms.filter(f => FORMS[f] || f.startsWith('adj:')).flatMap(f => gramsForForm(f)).map(g => [g.id, g])).values()].slice(0, 8);
  const jpH = p.jp && !(p.title || '').includes(plain(p.jp)) ? ` <small class="muted" lang="ja">${rich(p.jp)}</small>` : '';
  view.innerHTML = `<h1 class="h1">${esc(p.title || p.vi)}${jpH}</h1>
    <section class="card ct-top"><p>${rich(p.mean || '')}</p>
      <div class="row-btns">${p.luyen ? `<a class="btn btn-primary" href="${esc(p.luyen)}">Luyện nghĩa này</a>` : prac.length ? `<a class="btn btn-primary" href="#/luyen/chuyenthe?f=${esc(prac.join(','))}">Luyện nghĩa này</a>` : ''}${say ? `<button type="button" class="btn btn-ghost" data-say2="${esc(say)}">${icon('speaker')} Nghe</button>` : ''}</div></section>
    <div class="ct-tools"><span class="small muted">Chạm tiêu đề để mở</span><button type="button" class="btn btn-ghost btn-sm" data-pall="1">Mở hết</button><button type="button" class="btn btn-ghost btn-sm" data-pall="0">Thu gọn hết</button></div>
    ${cardHTML(pk + 'chia', 'Cách chia theo loại từ', (p.tags || []).join(' · '), conjBlockHTML(p.main || forms), true)}
    ${p.pol ? cardHTML(pk + 'pol', 'Thân mật và lịch sự', p.polSub || '', `<div class="ct-pol"><span></span><span class="ct-kg-h">${esc(p.pol.h[0])}</span><span class="ct-kg-h">${esc(p.pol.h[1])}</span>${p.pol.r.map(r => `<span class="ct-pl">${esc(r[0])}</span><span lang="ja">${rich(r[1])}</span><span lang="ja">${rich(r[2])}</span>`).join('')}</div>${p.pol.note ? `<p class="small muted">${esc(p.pol.note)}</p>` : ''}`) : ''}
    ${p.dung?.length ? cardHTML(pk + 'dung', 'Cách dùng', `${p.dung.length} ý`, list(p.dung)) : ''}
    ${p.nham?.length ? cardHTML(pk + 'nham', 'Dễ nhầm', `${p.nham.length} chỗ hay sai`, list(p.nham), false, ' ct-warnc') : ''}
    ${p.nghe?.length ? cardHTML(pk + 'nghe', 'Nghe ngoài đời', 'Nói tắt · Kansai', list(p.nghe)) : ''}
    ${grams.length ? cardHTML(pk + 'gram', 'Ngữ pháp liên quan', `${grams.length} mẫu`, `<ul class="xl">${grams.map(g => `<li class="xg"><button type="button" class="xw-b" data-gopen="${esc(g.id)}"><span class="xw-jp" lang="ja">${rich(g.pattern)}</span><span class="xw-vi">${rich(g.meaning || '')}<small class="muted"> · ${esc(g.level || '')}</small></span></button></li>`).join('')}</ul>`) : ''}
    ${cardHTML(pk + 'cau', 'Câu thật', 'Lấy từ kho câu theo dạng, từ đã học trước', '<div class="ct-sents"><p class="small muted">Đang tải câu…</p></div>')}`;
  if (p.sents) { // v82: trang kính ngữ — câu lấy từ bộ "Kính ngữ 3 mức"
    import('./kinhngu.js').then(m => m.sentsHTML(p.sents, 4)).then(h => { const box = view.querySelector('.ct-sents'); if (box) box.innerHTML = h; }).catch(() => { });
  } else {
  const fill = () => { const box = view.querySelector('.ct-sents'); if (!box) return; const ss = realSents(forms); box.innerHTML = ss.length ? ss.map(o => ctSentHTML(o)).join('') : '<p class="small muted">Chưa có câu cho dạng này trong kho câu.</p>'; };
  loadCT().then(fill);
  }
  view.addEventListener('click', e => {
    const t = e.target, tg = t.closest('[data-tog]');
    if (tg) { const k = tg.dataset.tog, card = tg.closest('[data-ck]'), o = !(tg.getAttribute('aria-expanded') === 'true'); setOpen(k, o); tg.setAttribute('aria-expanded', String(o)); card.querySelector('.ct-cb').hidden = !o; tg.querySelector('.ct-chev')?.classList.toggle('is-open', o); return; }
    const pa = t.closest('[data-pall]');
    if (pa) { const v = pa.dataset.pall === '1'; view.querySelectorAll('[data-ck]').forEach(c => { setOpen(c.dataset.ck, v); c.querySelector('.ct-cb').hidden = !v; const b = c.querySelector('[data-tog]'); b.setAttribute('aria-expanded', String(v)); b.querySelector('.ct-chev')?.classList.toggle('is-open', v); }); return; }
    const sy = t.closest('[data-say2]');
    if (sy) { if (!ttsReady() || !speak(sy.dataset.say2)) toast('Máy chưa có giọng đọc tiếng Nhật. Xem mục Giọng đọc trong Cài đặt.'); }
  });
}
export const pageTitle = k => pageDef(k)?.vi || '';
globalThis.__ctTitle = k => pageTitle(k);
