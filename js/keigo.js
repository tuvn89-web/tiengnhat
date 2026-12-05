// v82 (E3): MÁY ĐỔI KÍNH NGỮ — một chỗ dùng chung cho thẻ từ, trang Các thể (Tôn kính · Khiêm nhường) và bài "Đổi mức nói".
//  · Động từ có dạng riêng: lấy trường keigo của từ (いらっしゃる, 召し上がる, 拝見する…); thiếu thì lấy bảng SP dưới đây.
//  · Còn lại theo khuôn: tôn kính お + thân ます + になる (ご + từ Hán + になる); khiêm nhường お + thân ます + する (ご + từ Hán + する).
//  · Chỉ sinh khi chắc chắn tự nhiên: khiêm nhường theo khuôn chỉ cho các động từ làm việc gì đó CHO / HƯỚNG TỚI người trên
//    (持つ → お持ちする được, 帰る → お帰りする là sai); thân ます một âm (見, 寝, 着, 居) không ghép お〜になる.
import { verbInfo, conjPart, conjugate } from './conj.js';
import { plain } from './util.js';

// dạng riêng (dự phòng khi từ trong kho chưa có trường keigo)
const SP = {
  いく: { ton: 'いらっしゃる', khiem: '参[まい]る' }, くる: { ton: 'いらっしゃる', khiem: '参[まい]る' }, いる: { ton: 'いらっしゃる', khiem: 'おる' },
  いう: { ton: 'おっしゃる', khiem: '申[もう]す' }, みる: { ton: 'ご覧[らん]になる', khiem: '拝見[はいけん]する' }, たべる: { ton: '召[め]し上[あ]がる', khiem: 'いただく' },
  のむ: { ton: '召[め]し上[あ]がる', khiem: 'いただく' }, する: { ton: 'なさる', khiem: 'いたす' }, しる: { ton: 'ご存[ぞん]じだ', khiem: '存[ぞん]じる' },
  あう: { ton: 'お会[あ]いになる', khiem: 'お目[め]にかかる' }, くれる: { ton: 'くださる' }, もらう: { khiem: 'いただく' }, あげる: { khiem: '差[さ]し上[あ]げる' },
  ねる: { ton: 'お休[やす]みになる' }, きる: { ton: 'お召[め]しになる' }, しぬ: { ton: '亡[な]くなる' }, おもう: { khiem: '存[ぞん]じる' },
  たずねる: { khiem: '伺[うかが]う' }, きく: { khiem: '伺[うかが]う' }, ある: { khiem: 'ござる' },
};
// không ghép khuôn (dùng dạng riêng hoặc để trống)
const NO_GEN = new Set(['いく', 'くる', 'いる', 'いう', 'みる', 'たべる', 'のむ', 'する', 'しる', 'ねる', 'きる', 'しぬ', 'くれる', 'もらう', 'あげる', 'やる', 'ある', 'できる', 'いらっしゃる', 'おっしゃる', 'なさる', 'くださる', 'ござる', 'まいる', 'もうす', 'いたす', 'いただく', 'おる']);
// khiêm nhường theo khuôn お〜する: chỉ những động từ làm việc cho / hướng tới người kia
const KHIEM_OK = new Set(['まつ', 'もつ', 'かく', 'おくる', 'よぶ', 'わたす', 'かえす', 'かす', 'かりる', 'つたえる', 'しらせる', 'とどける', 'ねがう', 'あずかる', 'あずける', 'みせる', 'おしえる',
  'てつだう', 'はこぶ', 'つつむ', 'しらべる', 'たずねる', 'きく', 'はなす', 'よむ', 'とる', 'いれる', 'わける', 'しめる', 'あける', 'つくる', 'むかえる', 'たのむ', 'さがす', 'えらぶ', 'だす',
  'かける', 'すすめる', 'まかせる', 'うかがう']);
const KHIEM_NO_SURU = new Set(['あんない', 'れんらく', 'せつめい', 'ほうこく', 'そうだん', 'しょうかい', 'ようい', 'でんわ', 'へんじ', 'しょうたい', 'きょうりょく', 'えんりょ', 'ちゅうい']);
const O_NOUN = new Set(['でんわ', 'しょくじ', 'りょうり', 'そうじ', 'せわ', 'やくそく', 'へんじ', 'れい', 'るす', 'みまい', 'けしょう']);

// trả về { mark, kana, special, rule } hoặc null. t: 'ton' | 'khiem'
export function keigoOf(it, t) {
  const v = verbInfo(it);
  if (!v) return null;
  const own = it.keigo?.[t] || SP[v.dictKana]?.[t];
  if (own) return { mark: own, kana: plainKana(own), special: true, rule: 'dạng riêng' };
  if (NO_GEN.has(v.dictKana)) return null;
  if (v.group === 'suru') {
    const bk = v.baseKana || '';
    if (!bk || !/^[一-鿿々]{2,}/.test(plain(v.base)) && !O_NOUN.has(bk)) return null; // katakana + する, một chữ Hán + する: không ghép
    if (t === 'khiem' && !KHIEM_NO_SURU.has(bk)) return null;
    const p = O_NOUN.has(bk) ? 'お' : 'ご';
    const mark = p + v.base + (t === 'ton' ? 'になる' : 'する');
    return { mark, kana: p + bk + (t === 'ton' ? 'になる' : 'する'), special: false, rule: `${p} + từ Hán + ${t === 'ton' ? 'になる' : 'する'}` };
  }
  if (v.group === 'kuru') return null;
  if (t === 'khiem' && !KHIEM_OK.has(v.dictKana)) return null;
  const st = conjPart(v, 'stem');
  if (!st || st.kana.length < 2) return null; // 見 → お見になる (sai)
  const end = t === 'ton' ? 'になる' : 'する';
  return { mark: 'お' + st.mark + end, kana: 'お' + st.kana + end, special: false, rule: `お + thân ます + ${end}` };
}
const plainKana = m => String(m).replace(/[一-鿿々]+\[([^\]]+)\]/g, '$1').replace(/\[[^\]]*\]/g, '');

// tôn kính kiểu bị động (待たれる): chỉ để "nghe hiểu"
export function keigoPassive(it) {
  const v = verbInfo(it);
  if (!v || NO_GEN.has(v.dictKana) || v.group === 'kuru') return null;
  return conjugate(v, 'ukemi');
}

// chia tiếp dạng kính ngữ sang ます (おる → おります, なさる → なさいます, いらっしゃる → いらっしゃいます, ござる → ございます)
const RU_I = ['いらっしゃる', 'おっしゃる', 'なさる', 'くださる', 'ござる'];
export function keigoMasu(mark) {
  const p = plain(mark);
  if (/だ$/.test(p)) return mark.replace(/だ$/, 'です');
  if (RU_I.some(x => p.endsWith(x))) return mark.replace(/る$/, 'います');
  if (/する$/.test(p)) return mark.replace(/する$/, 'します');
  if (/(になる|る)$/.test(p)) {
    // る của nhóm 2 (存じる, 差し上げる, 召し上がる là nhóm 1) — ghép theo đuôi
    if (/(じる|げる)$/.test(p)) return mark.replace(/る$/, 'ます');
    return mark.replace(/る$/, 'ります');
  }
  const U = { う: 'い', く: 'き', す: 'し', つ: 'ち', ぬ: 'に', ぶ: 'び', む: 'み', ぐ: 'ぎ' }, u = p.slice(-1);
  return U[u] ? mark.slice(0, -1) + U[u] + 'ます' : mark;
}
