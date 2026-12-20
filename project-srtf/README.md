# Xây dựng phần mềm mô phỏng giải thuật lập lịch CPU SRTF

Ứng dụng web tĩnh mô phỏng thuật toán lập lịch CPU **Shortest Remaining Time First (SRTF)** kèm trực quan hóa Gantt Chart, bảng kết quả và thống kê hiệu suất.

> Đây là tài liệu review toàn bộ project `project-srtf`, mô tả trung thực những gì thực sự có trong mã nguồn. Nội dung không bao gồm backend, cơ sở dữ liệu hay xác thực người dùng.

## 1. Tổng quan

- **Tên đề tài:** Xây dựng phần mềm mô phỏng giải thuật lập lịch CPU SRTF.
- **Mục đích:** Cho phép người dùng nhập danh sách tiến trình (PID, thời điểm đến, thời gian xử lý) và quan sát từng bước cách CPU lập lịch theo SRTF, từ đó hiểu rõ cơ chế ưu tiên tiến trình có thời gian còn lại nhỏ nhất.
- **Loại ứng dụng:** Static Web App — thuần HTML5 + CSS3 + Vanilla JavaScript, không dùng framework, không build tool, không dependency.
- **Đối tượng sử dụng:** Sinh viên/giảng viên môn Hệ điều hành, người học muốn trực quan hóa thuật toán lập lịch CPU.
- **Giao diện:** Tiếng Việt, thanh tiêu đề "Mô phỏng lập lịch SRTF · CPU Scheduling · Shortest Remaining Time First".

Lưu ý: tài liệu phân tích `mo-ta-he-thong.md` có đề xuất kiến trúc Next.js + TypeScript + MySQL (MVC), nhưng bản triển khai thực tế là web tĩnh thuần JS. Phần này được nêu ở mục 3 và mục 10.

## 2. Mục tiêu và phạm vi

Bám sát tài liệu phân tích:

- **Đầu vào:** Mã tiến trình (PID), Arrival Time (AT), Burst Time (BT). Bảng nhập cho phép thêm/sửa/xóa và nạp dữ liệu mẫu.
- **Xử lý:** Thuật toán SRTF, quản lý Remaining Time, Ready Queue, preemption (ngắt tiến trình), và xử lý CPU Idle khi không có tiến trình sẵn sàng.
- **Đầu ra:** Gantt Chart, bảng CT/TAT/WT, thống kê AWT/ATAT/CPU Utilization/Throughput, Simulation Log, và vùng trạng thái CPU/Ready Queue.

Phạm vi **không** bao gồm (đúng theo tài liệu và đúng theo code):

- Không có backend, API server hay cơ sở dữ liệu.
- Không có đăng nhập/phân quyền người dùng (chỉ có "tài khoản ẩn danh" phía client).
- Không có xuất Excel/PDF, không mô phỏng đa CPU/đa lõi.

## 3. Công nghệ và kiến trúc

- **Công nghệ dùng thực tế:** HTML5, CSS3 (thuần, dùng CSS variables + media queries), JavaScript ES6 thuần (không thư viện ngoài). Chỉ dùng Web API trình duyệt: `localStorage`, `sessionStorage`, `crypto.randomUUID`, `ResizeObserver`, `requestAnimationFrame`.
- **Mô hình:** Ứng dụng tĩnh (static), mở trực tiếp `index.html` là chạy được. Toàn bộ xử lý diễn ra ở client.
- **Tách logic:** Trong `script.js` có sự tách tương đối giữa:
  - *Logic thuật toán:* `buildSchedule()`, `validate()`, `currentJobs()` (`script.js#L49-L177`).
  - *Logic điều khiển:* `start/play/pause/step/reset` (`script.js#L179-L503`).
  - *Logic UI/render:* `render()`, `renderGantt()`, `renderQueue()`, `renderProcessState()`, `renderLog()`, `renderResults()`.
- **Module lịch sử:** `history-manager.js` đóng gói thành IIFE, expose API `window.SimHistory` (`history-manager.js#L715-L721`), được khởi tạo từ `script.js#L506-L552`.

## 4. Cấu trúc project

| File | Vai trò |
| :--- | :--- |
| `index.html` | Bố cục toàn bộ giao diện: header thương hiệu, khu nhập tiến trình, khu điều khiển & trạng thái (dashboard), Gantt Chart, bảng trạng thái tiến trình, nhật ký diễn biến, bảng kết quả & hiệu suất. Nạp `history-manager.js` rồi `script.js`. |
| `style.css` | Toàn bộ định dạng: biến màu (`--ink`, `--blue`, `--dark`…), card, bảng, Gantt slot, time-cursor, dropdown/panel lịch sử, dialog, và các media query responsive (800px, 600px, 520px, 460px). |
| `script.js` | Logic chính: kiểm tra dữ liệu, thuật toán SRTF (`buildSchedule`), điều khiển mô phỏng (start/play/pause/step/reset/speed), toàn bộ hàm render, và phần tích hợp lịch sử. |
| `history-manager.js` | Module "Lịch sử mô phỏng" dùng chung: phiên ẩn danh, lưu LocalStorage, chống trùng, TTL, giới hạn 20 bản ghi, UI dropdown + panel xem lại read-only. |
| `task-list.md` | Danh sách công việc T01–T05 kèm trạng thái hoàn thành các mục kiểm thử/nghiệm thu. |
| `README.md` | Tài liệu review này. |

## 5. Chức năng đã triển khai

Bảng đối chiếu theo danh sách chức năng bắt buộc trong tài liệu. Chỉ đánh dấu "Có" khi thực sự tồn tại trong code.

| STT | Chức năng | Trạng thái | Ghi chú |
| ---: | :--- | :--- | :--- |
| 1 | Nhập, thêm, sửa, xóa tiến trình | Có | Thêm qua nút "+ Thêm tiến trình", sửa trực tiếp trong ô input, xóa bằng nút `×` (`script.js#L23-L47`, `#L482-L488`). |
| 2 | Kiểm tra dữ liệu đầu vào | Có | `validate()`: PID không rỗng, không trùng (không phân biệt hoa/thường), AT nguyên ≥ 0, BT nguyên ≥ 1, cần ≥ 1 tiến trình, chống tràn số (`script.js#L49-L67`). |
| 3 | Nạp dữ liệu mẫu | Có | Nút "Dữ liệu mẫu" nạp P1(0,10), P2(3,4), P3(5,2), P4(6,1) (`script.js#L16-L21`). |
| 4 | Mô phỏng thuật toán SRTF | Có | `buildSchedule()` chọn tiến trình có Remaining Time nhỏ nhất (`script.js#L69-L177`). |
| 5 | Quản lý Remaining Time | Có | Khởi tạo `remaining = burst`, trừ dần theo mỗi khoảng thực thi; hiển thị ở CPU panel và bảng trạng thái. |
| 6 | Xử lý ngắt tiến trình | Có | Phân loại `kind: 'preempt'` và `transition: 'preempt'`, đánh dấu gạch chéo trên Gantt (`script.js#L127-L134`, `#L168-L174`). |
| 7 | Hiển thị Ready Queue | Có | Danh sách `priority-list` sắp xếp theo remaining/arrival/index, tô nổi tiến trình ưu tiên nhất (`script.js#L242-L264`). |
| 8 | Hiển thị trạng thái tiến trình | Có | Bảng `#processState` với các trạng thái Hoàn tất/Chưa đến/Đang chạy/Được chọn/Sẵn sàng (`script.js#L220-L240`). |
| 9 | Hiển thị Gantt Chart | Có | `renderGantt()` dựng các slot flex, màu theo tiến trình, mốc thời gian, con trỏ thời gian hiện tại (`script.js#L266-L304`). |
| 10 | Hiển thị bảng CT, TAT, WT | Có | Bảng `#result` tính CT, TAT = CT−AT, WT = TAT−BT (`script.js#L325-L346`). |
| 11 | Thống kê AWT, ATAT, CPU Utilization, Throughput | Có | Bốn ô metric `#awt`, `#atat`, `#util`, `#through` (`index.html#L165-L170`, `script.js#L337-L345`). |
| 12 | Hiển thị Simulation Log | Có | `renderLog()` ghi sự kiện Chọn/Bị ngắt/Hoàn thành/Xét lại/Nhàn rỗi kèm mô tả nguyên nhân (`script.js#L306-L323`). |
| 13 | Start, Pause, Resume, Step, Reset | Có | Nút Bắt đầu / Tạm dừng / Tiếp tục / Bước tiếp / Đặt lại (`script.js#L440-L497`). |
| 14 | Điều chỉnh tốc độ mô phỏng | Có | `<select id="speed">`: Chậm = 1100ms, Bình thường = 600ms, Nhanh = 220ms (`index.html#L43-L47`). Tài liệu gợi ý Chậm = 1000ms, bản code dùng 1100ms. |
| 15 | Xử lý CPU Idle | Có | Khi không có tiến trình sẵn sàng tạo segment `IDLE`, nhảy tới arrival kế tiếp (`script.js#L87-L103`). |

## 6. Thuật toán SRTF (mô tả cài đặt thực tế)

Cách `buildSchedule()` (`script.js#L69-L177`) triển khai:

- **Khởi tạo:** Mỗi tiến trình giữ `remaining = burst`; danh sách được sắp theo `arrival` rồi theo `index` (thứ tự nhập).
- **Chọn tiến trình:** Tại mỗi thời điểm, lọc các tiến trình đã đến và còn thời gian, rồi sắp xếp theo khóa phức hợp:
  `remaining` tăng dần → `arrival` tăng dần → `index` tăng dần (`script.js#L84-L85`).
- **Quy tắc tie-break:** Nếu Remaining Time bằng nhau, ưu tiên tiến trình đến trước (arrival nhỏ hơn); nếu arrival cũng bằng nhau, ưu tiên thứ tự nhập trước (index nhỏ hơn) — khớp đúng tài liệu mục 2.4.
- **Xác định loại sự kiện:** So sánh với tiến trình chạy trước đó để gán `kind` là `dispatch` (chọn mới), `continue` (tiếp tục), `preempt` (bị ngắt) (`script.js#L106-L112`).
- **Khoảng thực thi:** Tiến trình được chạy một đoạn từ thời điểm hiện tại đến *sự kiện gần nhất* — hoặc khi hết Remaining Time, hoặc khi tiến trình mới đến (`script.js#L143-L147`). Nhờ vậy mô phỏng đúng thời điểm có thể xảy ra preemption.
- **Preemption:** Sau mỗi sự kiện, danh sách ready được sắp xếp lại; nếu tiến trình khác có remaining nhỏ hơn, tiến trình đang chạy bị ngắt.
- **CPU Idle:** Nếu không có tiến trình nào sẵn sàng, tạo segment `IDLE` và nhảy `time` tới arrival tiếp theo (`script.js#L87-L103`).
- **Gán nhãn chuyển tiếp:** Sau khi sinh đủ segment, mỗi segment được gán `transition` = `complete` / `preempt` / `reevaluate` (`script.js#L168-L174`).

## 7. Trực quan hóa và UI/UX

- **Gantt Chart:** Mỗi khoảng thực thi là một `div.slot` dùng `flex: var(--d) 1 0` với `--d` tỉ lệ theo độ dài thời gian. Màu lấy từ mảng `COLORS` (8 màu) theo chỉ số tiến trình; segment Idle dùng màu xám. Segment bị ngắt có viền gạch chéo + nhãn `↯`; segment hoàn tất có dấu `✓`. Chế độ `compact` (giảm chiều cao, ẩn nhãn thời gian) bật khi có hơn 10 khoảng (`script.js#L277-L279`).
- **Con trỏ thời gian:** `#timeCursor` là vạch gạch đứng có nhãn `t = …`, cập nhật theo tiến độ (`script.js#L268-L269`, `style.css#L1160-L1195`).
- **Vùng trạng thái CPU/Ready Queue:** Bố cục `decision-grid` hai cột. Panel CPU tối nền gradient nâu, hiển thị tiến trình đang chạy cỡ lớn, Remaining Time, thanh tiến độ `remaining-track`; panel Ready Queue dạng danh sách có thứ hạng, tô sáng phần tử "best". Có thanh `decision-bar` giải thích quyết định hiện tại.
- **Responsive:** Media query tại 800px (xếp dọc các grid), 600/520px (thu gọn header/dashboard/padding), 460px (đổi bố cục log). Bố cục dùng `grid` và `flex` co giãn.
- **Màu sắc:** Tông nâu/ấm làm chủ đạo, biến CSS tập trung ở `:root`. Có `@keyframes reveal` cho hiệu ứng xuất hiện của Gantt.
- **Accessibility:** Nhiều `aria-label` (input, nút xóa), `aria-live="polite"` cho vùng thông báo/CPU/queue/log, `role="status"`, `role="dialog"`, `aria-modal`, hỗ trợ focus-visible và điều khiển menu bằng bàn phím (Enter/Space/Escape).

## 8. Quản lý lịch sử mô phỏng (history-manager.js)

Module `history-manager.js` (dùng chung cho nhiều thuật toán, ở project này khởi tạo với `algorithm: 'SRTF'`):

- **Phiên ẩn danh:** `sessionStorage('sim_session_id')` tạo bằng `crypto.randomUUID()` (có fallback), tên hiển thị ẩn danh sinh từ cặp động vật + màu (`ANON_ANIMALS × ANON_TONES`), lưu ở `sessionStorage('sim_anon_name')`, ổn định trong phiên.
- **Lưu trữ:** LocalStorage với key riêng theo thuật toán `sim_history_<ALGO>` (ở đây là `sim_history_SRTF`).
- **Chống trùng lặp:** So sánh JSON chuẩn hóa của `input_data` với bản ghi gần nhất; trùng thì chỉ cập nhật `updated_at`/`summary_result`, không tạo bản ghi mới (`history-manager.js#L674-L691`).
- **Giới hạn & TTL:** `MAX_RECORDS = 20` (FIFO — cắt bớt bản ghi cũ nhất), `TTL = 7 ngày`; hàm `cleanup()` tự dọn bản ghi hết hạn khi tải trang (`history-manager.js#L141-L150`).
- **Xử lý lỗi bộ nhớ:** Khi gặp `QuotaExceededError`, `persist()` xóa 5 bản ghi cũ nhất rồi thử lại (`history-manager.js#L122-L139`).
- **Giao diện:** Nhấn avatar (`.user-chip`) mở dropdown với tên ẩn danh, mã phiên, mục "Lịch sử mô phỏng (n/20)" và "Đổi tên ẩn danh". Panel lịch sử dạng trượt gồm thanh công cụ (ghi chú + "Xóa toàn bộ"), danh sách bản ghi (thuật toán, thời gian, đầu vào, kết quả tóm tắt, nút "Xem chi tiết"/"Xóa"). Bản ghi thuộc phiên hiện tại có nhãn "Phiên hiện tại".
- **Chế độ xem lại read-only:** "Xem chi tiết" gọi `config.restore(input, { readOnly: true })`, khôi phục dữ liệu đầu vào, chạy mô phỏng tới trạng thái cuối rồi khóa mọi điều khiển (`setInteractive(false)`), kèm banner "Thoát chế độ xem lịch sử" (`history-manager.js#L635-L653`, `script.js#L541-L550`).
- **Lưu tự động:** `script.js` gọi `window.SimHistory.save()` khi mô phỏng chạy hết ở bước cuối (`script.js#L447`).

## 9. Kiểm thử và đánh giá

Theo `task-list.md`:

- **T01 – Phân tích & chuẩn bị:** hoàn tất (đọc tài liệu, xác định yêu cầu chức năng/UI và các trường hợp kiểm thử).
- **T02 – Cấu trúc & UI/UX:** hoàn tất (tổ chức 3 file source, HTML/CSS, header, responsive).
- **T03 – Triển khai chức năng:** hoàn tất (logic thuật toán, xử lý đầu vào, thao tác mô phỏng, visualization, kết quả & giải thích).
- **T04 – Kiểm thử & sửa lỗi:** hoàn tất (kiểm thử dữ liệu mẫu, trường hợp biên, dữ liệu không hợp lệ, thao tác liên tục, giao diện Desktop/Mobile, kiểm tra Console).
- **T05 – Hoàn thiện & nghiệm thu:** hoàn tất (đối chiếu tài liệu, UI/UX, 3 file source độc lập, khả năng deploy Cloudflare Pages).

Các mục trong T04/T05 được đánh dấu `[x]` trong task-list, nhưng **không có bộ test tự động** kèm theo (không có file test/CI trong project); đây là kết quả kiểm thử thủ công do tác giả ghi nhận. Với dữ liệu mẫu P1(0,10), P2(3,4), P3(5,2), P4(6,1), kết quả CT/TAT/WT và chỉ số thống kê khớp với ví dụ trong tài liệu phân tích.

Đánh giá tổng thể: project hoàn thiện đầy đủ 15/15 chức năng bắt buộc, giao diện chỉn chu, có thêm phần lịch sử mô phỏng vượt ngoài phạm vi tối thiểu mà tài liệu yêu cầu.

## 10. Hạn chế và hướng phát triển

Hạn chế thực tế:

- Chỉ là ứng dụng tĩnh phía client; không có lưu trữ tập trung — lịch sử chỉ nằm trong LocalStorage của từng trình duyệt, giới hạn 20 bản ghi và tự hết hạn sau 7 ngày.
- "Tài khoản ẩn danh" chỉ là danh nghĩa ở client, không phải xác thực thật; `index.html` còn để tên tĩnh "Thepanisone" nhưng bị `history-manager.js` ghi đè bằng tên ẩn danh.
- Kiến trúc khác với đề xuất trong tài liệu (Next.js + TypeScript + MySQL/MVC) — không có backend/DB.
- Chỉ mô phỏng đơn CPU, một luồng; tốc độ "Chậm" là 1100ms (khác gợi ý 1000ms trong tài liệu).
- Không có bộ kiểm thử tự động.

Hướng phát triển hợp lý (theo tài liệu, không bắt buộc):

- Bổ sung backend/DB nếu muốn lưu lịch sử dài hạn, nhiều người dùng.
- Thêm xuất kết quả (Excel/PDF) và mô phỏng đa CPU/đa lõi.
- Bổ sung các thuật toán lập lịch khác để so sánh trực quan.

## 11. Cách chạy

- **Cách 1 (đơn giản nhất):** Mở trực tiếp file `index.html` bằng trình duyệt. Do là web tĩnh, ứng dụng chạy ngay.
- **Cách 2 (khuyến nghị để tránh hạn chế bảo mật của `file://`):** Chạy một static server bất kỳ tại thư mục `project-srtf`, ví dụ:
  - `python -m http.server 8000`
  - hoặc `npx serve .`
  - Sau đó mở `http://localhost:8000`.
- **Triển khai:** Có thể deploy tĩnh lên Cloudflare Pages (đúng như mục T05 trong `task-list.md` kiểm tra) mà không cần bước build.
