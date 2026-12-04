// v78 (E21): trang "Giới thiệu app" — mã QR đường link app, nút Chia sẻ, lời giới thiệu soạn sẵn, "Bắt đầu trong 5 phút".
import { esc, icon, toast } from './util.js';
import qrcode from './vendor/qrcode.js';

// đường link app (bỏ phần #/… và ?…): trên GitHub Pages là https://…/tiengnhat/
const appUrl = () => { const u = new URL(location.href); u.hash = ''; u.search = ''; u.pathname = u.pathname.replace(/[^/]*$/, ''); return u.href; };

const MSGS = [
  ['dong', 'Gửi đồng nghiệp', u => `Mình đang học tiếng Nhật bằng app "Tiếng Nhật Thực Chiến" — học từ N5 đến N1, có từ vựng, ngữ pháp giải thích bằng tiếng Việt, chữ Hán kèm âm Hán Việt và thơ lục bát nhớ chữ, hội thoại đời sống và ở xưởng, đọc giấy tờ ở Nhật. Mở một lần là dùng được cả khi không có mạng. Thử xem nhé:\n${u}`],
  ['moi', 'Gửi người sắp sang Nhật', u => `Bạn sắp sang Nhật làm việc thì học trước bằng app "Tiếng Nhật Thực Chiến" nhé: bắt đầu từ bảng chữ kana, có lộ trình N5 → N4 theo từng bài, câu nói hằng ngày ở quầy, ở xưởng, cách đọc giấy tờ, bảng chia động từ kèm nghĩa tiếng Việt. Cài lên điện thoại như một ứng dụng:\n${u}`],
];

const STEPS = [
  ['Mở đường link', 'Điện thoại Android mở bằng Chrome; iPhone mở bằng Safari.'],
  ['Cài lên màn hình chính', 'Android: bấm ⋮ góc trên → "Thêm vào màn hình chính" (hoặc "Cài đặt ứng dụng"). iPhone: bấm nút Chia sẻ → "Thêm vào MH chính". Từ đó mở app như ứng dụng thường, không cần mạng.'],
  ['Chưa biết chữ kana thì học trước', 'Vào Lộ trình → tab Kana. Học xong hiragana, katakana rồi mới vào bài N5.'],
  ['Học mỗi ngày ở trang Hôm nay', 'Bấm "Học tiếp" để vào bài kế tiếp; các việc ôn bài, ôn từ đến hạn đã xếp sẵn bên dưới.'],
  ['Đăng nhập để giữ tiến độ', 'Tôi → Tài khoản → đăng nhập Google: tiến độ được lưu và dùng chung giữa điện thoại với máy tính.'],
];

export function renderGioiThieu(view) {
  const url = appUrl();
  let qrSvg = '';
  try { const q = qrcode(0, 'M'); q.addData(url); q.make(); qrSvg = q.createSvgTag({ cellSize: 6, margin: 4, scalable: true, alt: 'Mã QR đường link app' }); } catch { }
  view.innerHTML = `<h1 class="h1">Giới thiệu app</h1>
    <p class="muted">Gửi app cho đồng nghiệp, bạn bè hay người sắp sang Nhật: cho họ quét mã, hoặc bấm Chia sẻ để gửi qua LINE, Zalo, Messenger.</p>
    <section class="card gt-card">
      ${qrSvg ? `<div class="qr gt-qr">${qrSvg}</div>` : ''}
      <p class="gt-url"><a href="${esc(url)}" target="_blank" rel="noopener">${esc(url)}</a></p>
      <div class="row-btns"><button type="button" class="btn btn-primary" data-share="dong">${icon('link')} Chia sẻ</button><button type="button" class="btn btn-ghost" data-copylink>Chép đường link</button></div>
    </section>
    <h2 class="h2">Lời giới thiệu soạn sẵn</h2>
    ${MSGS.map(([k, t, f]) => `<section class="card gt-msg"><p class="sub-label">${esc(t)}</p><p class="gt-txt">${esc(f(url)).replace(/\n/g, '<br>')}</p>
      <div class="row-btns"><button type="button" class="btn btn-ghost btn-sm" data-copymsg="${k}">Chép lời này</button><button type="button" class="btn btn-ghost btn-sm" data-share="${k}">Chia sẻ</button></div></section>`).join('')}
    <h2 class="h2">Bắt đầu trong 5 phút</h2>
    <ol class="gt-steps">${STEPS.map(([b, s]) => `<li><b>${esc(b)}</b><span>${esc(s)}</span></li>`).join('')}</ol>`;
  const msg = k => (MSGS.find(m => m[0] === k) || MSGS[0])[2](url);
  const copy = async (t, done) => { try { await navigator.clipboard.writeText(t); toast(done); } catch { toast('Máy không cho chép tự động — bấm giữ để chép tay.'); } };
  view.onclick = async e => {
    const s = e.target.closest('[data-share]'), cl = e.target.closest('[data-copylink]'), cm = e.target.closest('[data-copymsg]');
    if (cl) return copy(url, 'Đã chép đường link.');
    if (cm) return copy(msg(cm.dataset.copymsg), 'Đã chép lời giới thiệu.');
    if (s) {
      const text = msg(s.dataset.share);
      if (navigator.share) { try { await navigator.share({ title: 'Tiếng Nhật Thực Chiến', text }); } catch { } return; }
      copy(text, 'Máy này không có nút chia sẻ — đã chép lời giới thiệu kèm link, dán vào tin nhắn là được.');
    }
  };
}
