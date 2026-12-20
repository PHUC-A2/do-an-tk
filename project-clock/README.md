# Xây dựng phần mềm mô phỏng giải thuật phân trang bộ nhớ ảo Clock

Website tĩnh mô phỏng thuật toán thay thế trang **Clock (Second Chance)** bằng HTML/CSS/Vanilla JS, trực quan hóa Kim đồng hồ (Clock Hand) và Bit tham chiếu (Reference Bit).

> Tài liệu này review toàn bộ project tại `project-clock`, chỉ mô tả những gì thực sự có trong mã nguồn.

## 1. Tổng quan

- **Tên đề tài:** Xây dựng phần mềm mô phỏng giải thuật phân trang bộ nhớ ảo Clock.
- **Mục đích:** Cho phép nhập chuỗi tham chiếu trang và số khung trang, rồi mô phỏng trực quan quá trình nạp trang vào bộ nhớ vật lý và thay thế trang khi bộ nhớ đầy theo cơ chế Clock.
- **Loại ứng dụng:** Static Web App thuần phía trình duyệt — HTML5 + CSS3 + Vanilla JavaScript (không framework, không build step).
- **Đối tượng sử dụng:** Sinh viên/giảng viên môn Hệ điều hành, người học muốn quan sát trực quan cơ chế phân trang bộ nhớ ảo.

## 2. Mục tiêu và phạm vi

Bám sát tài liệu phân tích `private-docs/demo-clock/pttkht.md`:

- **Đầu vào:** Chuỗi tham chiếu trang (Page Reference String), số lượng khung trang (Frame), tốc độ mô phỏng.
- **Đầu ra:** Mô phỏng bộ nhớ vật lý dạng vòng tròn Clock; hiển thị trang trong mỗi khung, Bit tham chiếu, vị trí Kim đồng hồ; mô tả quá trình quét và thay thế trang; thống kê Hit/Fault và tỷ lệ.
- **Hai cấp độ mô phỏng được hiện thực:** (1) theo từng lần truy cập trang (nhìn được trạng thái RAM sau mỗi truy cập, Hit/Fault); (2) chi tiết từng thao tác (quan sát kim kiểm tra từng khung, bit 1 bị đặt về 0, rồi chọn nạn nhân thay thế) — đúng khuyến nghị ở mục 8 của tài liệu phân tích.
- Phần mềm **KHÔNG có** backend, KHÔNG database, KHÔNG đăng nhập/tài khoản, KHÔNG API — đúng theo mục 6, 7 của tài liệu phân tích và danh sách "không cần triển khai".

## 3. Công nghệ và kiến trúc

- **Ngôn ngữ:** HTML, CSS, JavaScript ES (Vanilla). Không dùng thư viện ngoài; SVG inline cho icon; font system-ui.
- **Mô hình:** Ứng dụng tĩnh chạy hoàn toàn trên trình duyệt; toàn bộ trạng thái nằm trong biến JS + `LocalStorage`/`sessionStorage`.
- **Tách tầng logic:** Trong `script.js`, logic thuật toán (`parseInput`, `buildClockTimeline`, `snapshot`, `pageTableState`) tách khỏi logic UI (`renderRing`, `renderVirtualPages`, `renderPageTable`, `renderStats`, `renderHistory`, `renderScanLog`, `renderState`) và tầng điều khiển (`start`, `play`, `step`, `pause`, `reset`).
- **Mô hình thời gian:** Toàn bộ diễn biến được tính trước thành một `timeline` các "vi bước" (micro-step), sau đó UI chỉ phát lại tuần tự theo `cursor`. Biến toàn cục: `frameCount` (số khung đang chạy), `timeline` (mảng vi bước), `cursor` (vị trí hiện tại), `timer` (bộ đếm của `setInterval`).
- **Trạng thái mang theo mỗi vi bước (hàm `snapshot`):** `frames[]`, `bits[]`, `hand`, `hits`, `faults`, `replacements`, `victim`, `victimFrame`, `action`, `checkedFrame`, `beforeBit`, `afterBit`, `scanText`, `accessEnd`, `step`, `page`, `result`, `accessId`.
- **Chiến lược render:** mỗi lần đổi bước gọi `renderState()`, vẽ lại toàn bộ vòng tròn/kim, trang ảo, bảng trang, thống kê, lịch sử và log quét từ chính snapshot hiện tại (không lưu nhiều DOM phức tạp).
- **Hai "nhịp" tiến bước khác nhau:** nút "Bước tiếp" (`step()` `script.js#L442-L450`) nhảy trọn một lần truy cập; "Tiếp tục" (`advanceMicroStep` `script.js#L432-L440`) tiến từng vi bước, nhờ vậy người học thấy được từng lần kim quét và đặt bit.

## 4. Cấu trúc project

```
project-clock/
├── index.html          # Trang duy nhất: header, các khu vực UI, footer, nạp 2 script
├── style.css           # Toàn bộ giao diện + responsive
├── script.js           # Logic thuật toán Clock + render UI + điều khiển mô phỏng
├── history-manager.js  # Module dùng chung quản lý "Lịch sử mô phỏng" (IFFE, window.SimHistory)
├── task-list.md        # Danh sách công việc T01–T05 (đều đã đánh dấu hoàn thành)
├── code.md             # Bản snapshot mã nguồn phiên bản DEMO CŨ (HTML+JS+CSS gộp 1 file)
└── README.md           # Tài liệu review này
```

- `index.html`: nạp `history-manager.js` trước, rồi `script.js?v=2`. Header có logo + chip tài khoản (`Phommalin Bounsavath`, sau đó bị `history-manager.js` thay bằng tên ẩn danh). Các khu vực chính: Cấu hình mô phỏng, Giải thích bước hiện tại, Không gian trang ảo, Bộ nhớ vật lý (vòng tròn), Trạng thái truy cập, Bảng trang, Diễn biến quét Clock, Lịch sử từng truy cập, Kết quả tổng hợp.
- `script.js`: hiện thực thuật toán Clock theo **từng vi bước** (gồm cả các lần kim quét và đặt bit về 0), mạnh hơn bản demo trong `code.md` (bản cũ chỉ mô phỏng theo từng lần truy cập và gộp chung file).
- `history-manager.js`: module độc lập, không phụ thuộc thuật toán cụ thể; được cấu hình qua `SimHistory.init({ algorithm: 'Clock', ... })` ở cuối `script.js#L508-L555`.
- `code.md`: là bản "hợp nhất" phiên bản demo ban đầu (HTML + JS + CSS trong một tài liệu). Không phải file được nạp khi chạy. So với bản đang chạy, demo cũ trong `code.md` **thiếu** các khối "Không gian trang ảo", "Bảng trang" (`#pageTable`) và "Diễn biến quét Clock" (`#scanLog`), và không tích hợp `history-manager.js`.
- **Thứ tự phụ thuộc:** `script.js` truy vấn DOM theo `id` cố định (khai báo trong `index.html`) và chỉ gọi `window.SimHistory` nếu module đã nạp trước đó (`if (!window.SimHistory) return;` ở `script.js#L509`).

## 5. Chức năng đã triển khai

| STT | Chức năng | Trạng thái | Ghi chú |
| --- | --- | --- | --- |
| 1 | Nhập dữ liệu (chuỗi tham chiếu, số khung trang) | Có | `index.html#L41-L45`; kiểm tra hợp lệ trong `script.js#L8-L31` (1–20 khung, số nguyên không âm, báo lỗi tách rỗng) |
| 2 | Mô phỏng thuật toán Clock | Có | `buildClockTimeline` `script.js#L82-L214` |
| 3 | Điều khiển mô phỏng (Chạy/Tiếp tục/Bước tiếp/Tạm dừng/Làm lại) | Có | Nút ở `index.html#L52-L54`; handler `script.js#L498-L505` |
| 4 | Hiển thị lịch sử mỗi lần truy cập | Có | Bảng `#history`, `renderHistory` `script.js#L351-L360` |
| 5 | Thống kê kết quả (Hit/Fault/Tỷ lệ) | Có | `renderStats` `script.js#L331-L349` |
| 6 | Kim đồng hồ (Clock Hand) | Có | `renderRing` + `ringPosition` `script.js#L244-L290` |
| 7 | Bit tham chiếu (Reference Bit) mỗi khung | Có | Hiển thị `R=0/R=1` trong mỗi `clock-frame` |
| 8 | Page Hit / Page Fault | Có | Gắn nhãn `Truy cập thành công (Hit)` / `Lỗi trang (Fault)` |
| 9 | Chạy từng bước / chạy tự động | Có | "Bước tiếp" tiến theo 1 lần truy cập; "Tiếp tục" phát từng vi bước theo tốc độ |
| 10 | Điều chỉnh tốc độ mô phỏng | Có | Chậm 1000ms / Bình thường 600ms / Nhanh 220ms (`index.html#L46-L50`) |
| 11 | Giải thích từng thao tác | Có | Khối "Giải thích bước hiện tại" + "Diễn biến quét Clock" (`scanLog`) |
| 12 | Trang ảo & Bảng trang (Page Table) | Có | `renderVirtualPages` `script.js#L292-L319`, `renderPageTable` `script.js#L321-L329` |
| 13 | Tạo chuỗi tham chiếu ngẫu nhiên | Có | Nút "Ngẫu nhiên" `script.js#L471-L479` (thêm so với tài liệu) |
| 14 | Lịch sử mô phỏng (LocalStorage) | Có | `history-manager.js` — xem mục 8 |

## 6. Thuật toán Clock (mô tả cài đặt thực tế)

Cài đặt trong `buildClockTimeline(refs, count)` (`script.js#L82-L214`) xử lý từng trang theo thứ tự:

- **Mỗi khung có một Reference Bit** (`bits`), ban đầu tất cả bằng `0`; Clock Hand (`hand`) bắt đầu tại khung 0.
- **Hit:** nếu trang đã có trong `frames` → `hits++`, đặt `bits[found] = 1`, kim không di chuyển (`script.js#L96-L120`).
- **Fault khi còn khung trống:** nạp trang vào khung `null` đầu tiên, đặt bit = 1, dời kim `hand = (empty + 1) % count` (`script.js#L122-L149`).
- **Fault khi RAM đầy (quét kim):** vòng lặp `while` (`script.js#L153-L210`):
  - Nếu khung tại kim có bit = **1** → ghi một vi bước `second-chance`, đặt bit về 0 và dời kim sang khung kế tiếp, tiếp tục quét.
  - Nếu khung tại kim có bit = **0** → chọn làm nạn nhân (`victim`), thay bằng trang mới, đặt bit = 1, tăng `replacements`, dời kim, kết thúc lần truy cập.
- **Mô hình vi bước:** mỗi lần truy cập sinh ra một hoặc nhiều `snapshot` (hàm `snapshot` `script.js#L40-L80`). Bản ghi cuối của một lần truy cập có `accessEnd = true`; các vi bước quét có `accessEnd = false`. Trường `action` nhận giá trị `hit | load | second-chance | replace` và được dùng để tô màu.

- **Kiểm chứng bằng ví dụ trong tài liệu (chuỗi `1, 2, 3, 2, 4, 1, 5`, 3 khung, tổng 7 truy cập):** thuật toán cho 6 Fault / 1 Hit đúng như bảng mẫu của `pttkht.md`.
- **Danh sách trang ảo:** `virtualPages = [...new Set(refs)]` (`script.js#L83`) — tập hợp trang xuất hiện trong chuỗi, dùng để vẽ vùng "Không gian trang ảo" và bảng trang.

## 7. Trực quan hóa và UI/UX

Dựa trên `index.html` và `style.css`:

- **Vòng tròn Clock:** `.clock-ring` là khối `position:relative`, `aspect-ratio:1`, viền nét đứt bo tròn. Các khung `.clock-frame` được định vị vòng quanh bằng `ringPosition()` (`top/left` theo phần trăm, bắt đầu từ -90°). Khi > 10 khung, thêm class `compact` để thu nhỏ (`style.css#L14`).
- **Clock Hand:** `.clock-hand` là thanh màu amber xoay quanh tâm, có mũi tên và chấm tròn; cập nhật `transform: rotate()` với transition mượt và logic chọn góc quay liên tục ngắn nhất (`script.js#L282-L289`).
- **Reference Bit:** mỗi khung hiển thị nhãn `R=0`/`R=1`; class `one` đổi nền xanh khi bit = 1.
- **Trạng thái khung:** các class `active` (đang được kim trỏ), `checked` (đang kiểm tra), `victim` (bị thay thế), `loaded` (mới nạp), `hit` — kèm animation `clockChecked/clockVictim/clockLoaded` (`style.css#L12-L13`).
- **Vùng trang ảo:** `#virtualPages` là dãy chip `P#`, đổi màu theo `present / active-page / replaced-page / fault-page / hit-page`.
- **Khối "Giải thích bước hiện tại":** nhãn trạng thái (#stepBadge) đổi giữa "Chờ khởi tạo" / "Truy cập thành công (Hit)" / "Lỗi trang (Fault)" với màu xanh–vàng tương ứng; phần mô tả lấy từ trường `scanText` sinh sẵn cho từng thao tác.
- **Chú thích (legend):** giải thích Dot màu cho "Bit tham chiếu = 0", "Bit tham chiếu = 1" và "Clock Hand (Kim đồng hồ)".
- **Bảng trang (Page Table):** hiển thị Trang ảo | Số hiệu khung | Present/Valid.
- **Diễn biến quét Clock (`#scanLog`):** liệt kê từng lần kiểm tra khung dạng "Khung X: R 1 → 0", có viền trái màu theo `action`.
- **Lịch sử + Thống kê:** bảng Bước/Trang/Kết quả/Khung thay thế/Kim; khối "Kết quả tổng hợp" 4 ô.
- **Responsive:** các media query tại `max-width:800px`, `600px`, `460px` (`style.css#L16-L20`) chuyển grid về 1 cột, thu nhỏ vòng tròn và ẩn tên trên chip tài khoản.
- **Accessibility:** `#message` có `role="alert"`; logo/avatar có `aria-hidden`; chip tài khoản có `role="button"`, `tabindex="0"`, `aria-haspopup/aria-expanded`; panel lịch sử có `role="dialog"` + `aria-modal`; focus ring rõ ràng.
- **Màu sắc:** bảng màu teal/xanh ngọc (`--primary:#087f71`), nền `--bg:#edf7f4`, điểm nhấn amber (`--amber:#e49b35`), đỏ cho trạng thái thay thế/lỗi.
- **Ngôn ngữ UI:** tiếng Việt là chính, thuật ngữ tiếng Anh đặt trong ngoặc đơn (đúng yêu cầu Lưu ý 1 của tài liệu).

## 8. Quản lý lịch sử mô phỏng (history-manager.js)

Module IIFE, expose `window.SimHistory = { init, save, open, close, refresh }` (`history-manager.js#L715-L722`). Các tính năng có thật trong file:

- **Phiên ẩn danh:** `sessionStorage('sim_session_id')` sinh bằng `crypto.randomUUID()` (có fallback) — `#L34-L55`.
- **Tên ẩn danh:** `sessionStorage('sim_anon_name')` sinh ngẫu nhiên theo danh sách con vật × tông màu (vd "Cáo Bạc"), ổn định trong phiên; có chức năng **Đổi tên ẩn danh** qua hộp thoại tùy biến (tối đa 24 ký tự) — `#L57-L105`.
- **Lưu trữ:** `LocalStorage` với key riêng theo thuật toán `sim_history_<ALGO>` (ở đây `sim_history_Clock`).
- **Chống trùng lặp:** so sánh JSON chuẩn hoá `input_data` với bản ghi gần nhất; nếu trùng chỉ cập nhật `updated_at/summary` chứ không tạo bản ghi mới — `#L657-L696`.
- **Giới hạn 20 bản ghi (FIFO)** và **TTL 7 ngày** (`expires_at`), tự dọn hết hạn khi tải/đọc — `#L17-L18`, `#L141-L150`, `#L690`.
- **Xử lý QuotaExceededError:** khi ghi lỗi, cắt bớt dần các bản ghi cũ (mỗi lần 5 bản) rồi thử lại — `#L122-L139`.
- **Hộp thoại tùy biến** thay cho `prompt/confirm/alert` của trình duyệt (có `role="dialog"`, đóng bằng Escape/nút Hủy) — `#L253-L352`.
- **UI:** chip avatar trên header mở **dropdown** gồm "Lịch sử mô phỏng" và "Đổi tên ẩn danh"; panel lịch sử dạng ngăn kéo bên phải liệt kê bản ghi (nhãn thuật toán, thời gian, "Phiên hiện tại"), nút **Xem chi tiết** và **Xóa**, nút **Xóa toàn bộ lịch sử** — `#L355-L634`.
- **Chế độ xem lại chỉ đọc:** "Xem chi tiết" gọi `config.restore(input, { readOnly: true })` (trong `script.js#L544-L552`) để khôi phục và chạy lại tới trạng thái cuối, khóa tương tác và hiện banner "chế độ chỉ đọc" có nút thoát — `#L635-L653`.

## 9. Kiểm thử và đánh giá

- **Theo `task-list.md`:** cả 5 nhóm T01–T05 đều đã đánh dấu `[x]`, bao gồm kiểm thử thuật toán với dữ liệu mẫu, kiểm thử biên, kiểm thử dữ liệu không hợp lệ, kiểm thử Desktop/Mobile, kiểm tra Console, khả năng deploy Cloudflare Pages và "không có tài liệu nội bộ trong project".
- **Đối chiếu ví dụ tài liệu:** với chuỗi `1, 2, 3, 2, 4, 1, 5` và 3 khung, logic trong `script.js` khớp bảng mẫu (bước 1–3 Fault, bước 4 Hit, các bước 5–7 Fault → tổng 6 Fault/1 Hit). Sau khi quét, trang `2` và `3` bị đặt bit về 0 (thể hiện qua vi bước `second-chance`) đúng như mô tả ở mục 3.2 của tài liệu.
- **Mức độ hoàn thiện:** đã hiện thực cả hai cấp độ mô phỏng mà tài liệu khuyến nghị (theo lần truy cập và chi tiết từng thao tác kim).
- **Kiểm thử dữ liệu đầu vào (có trong code):** chuỗi rỗng, dấu phân tách rỗng (`/,\s*,/` hoặc bắt đầu/kết thúc bằng dấu phẩy), ký tự không phải số, số khung ngoài khoảng 1–20 đều trả về thông báo lỗi tiếng Việt qua `#message`.
- **Kiểm thử trường hợp biên:** 1 khung trang; 20 khung (giá trị lớn nhất); vòng tròn tự chuyển chế độ `compact` khi số khung > 10.
- **Kiểm thử điều khiển liên tục:** khi mô phỏng chạy hết, `renderState()` tự gọi `pause()` (`script.js#L425`); đổi tốc độ giữa lúc đang chạy sẽ khởi động lại `setInterval`; `reset()` mở lại cấu hình và xóa bảng lịch sử.
- **Điểm cần lưu ý (trung thực):** khối "Kết quả tổng hợp" có 4 ô với nhãn chưa khớp hoàn toàn giá trị — ô nhãn "Truy cập thành công (Hit)" cùng "Lỗi trang (Fault)" thực chất hiển thị **tỷ lệ phần trăm** (`hitRate`/`faultRate`, tính trên tổng số bước truy cập), nên dễ gây nhầm lẫn khi trình bày.

## 10. Hạn chế và hướng phát triển

- **Hạn chế:** không có backend/DB (đúng chủ trương của đề tài, nhưng lịch sử chỉ tồn tại cục bộ theo trình duyệt); lịch sử tách riêng theo từng thuật toán (hiện chỉ có Clock); không hỗ trợ nhiều tab/đồng bộ; nhãn ở khối thống kê cần làm rõ (xem mục 9).
- **Chưa có kiểm thử tự động:** không có unit test/framework kiểm thử trong project; theo `task-list.md`, kiểm thử được thực hiện thủ công qua thao tác giao diện (Desktop/Mobile, Console).
- **Giới hạn tham số:** số khung trang bị chặn trong khoảng 1–20; chuỗi tham chiếu chỉ nhận số nguyên không âm, không hỗ trợ nhập ký hiệu trang dạng chữ.
- **Hướng phát triển hợp lý theo tài liệu:** bổ sung nhiều bộ dữ liệu mẫu sẵn có; cho phép so sánh cạnh nhau với các thuật toán khác (LRU/FIFO) vốn đã có module lịch sử dùng chung; tùy chọn nhập thủ công trạng thái bit ban đầu; xuất kết quả (ảnh/CSV).

## 11. Cách chạy

- **Cách 1 (nhanh nhất):** mở trực tiếp file `index.html` bằng trình duyệt (double-click). Do dùng `LocalStorage/sessionStorage` và `crypto.randomUUID`, nên chạy qua `http(s)` để tránh giới hạn bảo mật của `file://` khi dùng chức năng lịch sử.
- **Cách 2 (static server):** chạy một static server tại thư mục `project-clock`, ví dụ `python -m http.server 8080` rồi mở `http://localhost:8080`.
- **Triển khai:** có thể deploy lên **Cloudflare Pages** (hoặc Netlify/GitHub Pages) dưới dạng static site, không cần cấu hình build.
- **Điều kiện:** cần giữ nguyên cấu trúc thư mục (các đường dẫn tới `style.css`, `script.js`, `history-manager.js` là tương đối); trình duyệt hiện đại (Chrome/Edge/Firefox) — `history-manager.js` có fallback nếu `crypto.randomUUID` không khả dụng.
