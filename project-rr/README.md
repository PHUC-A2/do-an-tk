# Xây dựng phần mềm mô phỏng thuật toán lập lịch CPU Round Robin (RR)

Ứng dụng web tĩnh mô phỏng trực quan thuật toán lập lịch CPU Round Robin bằng HTML/CSS/JavaScript thuần.

> Tài liệu này review **toàn bộ** project tại thư mục `project-rr`: mô tả trung thực những gì thực sự có trong mã nguồn, đối chiếu với yêu cầu trong tài liệu phân tích (`private-docs/demo-rr/phan-tich-de.md`).

## 1. Tổng quan

- **Tên đề tài**: Xây dựng phần mềm mô phỏng thuật toán lập lịch CPU Round Robin (RR).
- **Mục đích**: giúp người học/người xem hiểu bản chất thuật toán RR thông qua việc nhập danh sách tiến trình, chạy mô phỏng từng bước và quan sát Gantt Chart, Ready Queue cùng các chỉ số hiệu suất.
- **Loại ứng dụng**: Static Web App thuần client — HTML5 + CSS3 + Vanilla JavaScript (ES5/ES6 cơ bản). Không build tool, không framework, không dependency ngoài.
- **Đối tượng sử dụng**: sinh viên/giảng viên môn Hệ điều hành, người cần minh họa trực quan cơ chế chia lát thời gian (time slicing) của RR.

## 2. Mục tiêu và phạm vi

Bám sát `phan-tich-de.md`, ứng dụng bao phủ 3 nhóm chức năng:

- **Đầu vào**: bảng tiến trình gồm Process / AT (Arrival Time) / BT (Burst Time) và Time Quantum `Q`. Hỗ trợ thêm, xóa, sửa AT/BT, chọn Q, kiểm tra dữ liệu hợp lệ và nạp dữ liệu mẫu.
- **Xử lý**: cài đặt thuật toán RR với Ready Queue dạng vòng tròn, cấp CPU theo từng lát `Q`, đưa tiến trình chưa xong về cuối hàng đợi, tính toán thời gian CT/TAT/WT.
- **Đầu ra**: Gantt Chart, bảng kết quả (CT, TAT, WT), thống kê AWT/ATAT/CPU Utilization/Throughput, bảng diễn biến từng bước, trạng thái Ready Queue và trạng thái tiến trình (BT còn lại).

**Không có** backend, database, API hay xác thực (auth). Toàn bộ mô phỏng chạy phía client; phần lưu lịch sử dùng LocalStorage/SessionStorage của trình duyệt. Đây đúng với ghi chú trong tài liệu phân tích rằng database là không bắt buộc với RR.

## 3. Công nghệ và kiến trúc

- **Công nghệ thực tế**: HTML5, CSS3 (CSS custom properties + media queries), JavaScript thuần. Không dùng thư viện/thư viện đồ họa nào.
- **Mô hình**: hoàn toàn static, mở file là chạy; không có bước build.
- **Kiến trúc logic**: tách rời logic thuật toán/mô phỏng và logic UI trong `script.js`
  - Thuật toán RR nằm ở `start()` (`script.js#L5`): sinh danh sách các lượt thực thi (event) và gán CT cho tiến trình.
  - Tái tạo trạng thái hàng đợi ở từng bước bằng `after()` (`script.js#L6`).
  - Render UI tách riêng thành `render()`, `gantt()`, `processState()`, `result()` (`script.js#L7-L10`).
  - Điều khiển mô phỏng (`step/play/pause/reset`) ở `script.js#L12`.
- **Mô-đun lịch sử** độc lập trong `history-manager.js`, giao tiếp với ứng dụng qua đối tượng toàn cục `window.SimHistory` (`history-manager.js#L715-L721`).

## 4. Cấu trúc project

| File | Vai trò |
| --- | --- |
| `index.html` | Khung giao diện: header thương hiệu, 6 khu vực (01 Nhập liệu, 02 Cấu hình & điều khiển, 03 Trạng thái mô phỏng, 04 Gantt Chart, 05 Diễn biến, 06 Kết quả & hiệu suất), dialog "Chú thích thuật ngữ" và nạp 2 script. |
| `style.css` | Toàn bộ định dạng: biến màu, layout grid, thẻ (card), nút, bảng, Gantt, log, hiệu ứng và 3 mốc responsive (800px / 600px / 460px). |
| `script.js` | Logic chính: quản lý danh sách tiến trình, kiểm tra dữ liệu, thuật toán RR, render Gantt/Ready Queue/bảng kết quả/thống kê, điều khiển mô phỏng, và cầu nối tới module lịch sử. |
| `history-manager.js` | Mô-đun "Lịch sử mô phỏng" dùng chung (SRTF · RR · LRU · Clock): lưu LocalStorage, phiên ẩn danh, menu avatar, panel xem lại chỉ đọc. |
| `task-list.md` | Danh sách công việc T01–T05 kèm trạng thái hoàn thành (tất cả đã đánh dấu `[x]`). |
| `README.md` | Tài liệu review này. |

## 5. Chức năng đã triển khai

Bảng đối chiếu theo yêu cầu trong `phan-tich-de.md`. Chỉ đánh dấu **Có** khi thực sự tìm thấy trong mã nguồn.

| STT | Chức năng | Trạng thái | Ghi chú |
| --- | --- | --- | --- |
| 1 | Nhập danh sách tiến trình (Process, AT, BT) | Có | Bảng ở mục 01, render động qua `rows()` (`script.js#L3`). |
| 2 | Thêm tiến trình | Có | Nút "+ Thêm tiến trình" (`$('add')`, `script.js#L15`). |
| 3 | Xóa tiến trình | Có | Nút "×" trên từng dòng (`data-d`). |
| 4 | Sửa AT / BT | Có | Input inline cập nhật trực tiếp `P[i]`. |
| 5 | Chọn Time Quantum (Q) | Có | Input `#q`, mặc định = 2. |
| 6 | Kiểm tra dữ liệu hợp lệ | Có | Hàm `valid()` (`script.js#L4`): Q nguyên dương, AT ≥ 0, BT ≥ 1. |
| 7 | Nạp dữ liệu mẫu | Có | Nút "Dữ liệu mẫu" → `sample()` (`script.js#L2`), 4 tiến trình P1–P4, Q=2. |
| 8 | Mô phỏng thuật toán RR | Có | `start()` (`script.js#L5`). |
| 9 | Hiển thị Ready Queue | Có | Khu 03, tái tạo theo bước bằng `after()`. |
| 10 | Gantt Chart | Có | `gantt()` (`script.js#L9`), có nhãn thời gian và chế độ thu gọn khi > 10 lượt. |
| 11 | Bảng kết quả CT / TAT / WT | Có | `result()` (`script.js#L10`). |
| 12 | Thống kê AWT / ATAT / CPU Utilization / Throughput | Có | Cùng `result()`; chỉ hiển thị khi mô phỏng kết thúc. |
| 13 | Bảng diễn biến từng bước | Có | Khu 05, ghi rõ sự kiện (hết quantum / hoàn thành / CPU nhàn rỗi). |
| 14 | Start / Pause / Resume / Step / Reset | Có | Các nút `start/play/step/pause/reset` (`script.js#L12`, `#L15`). |
| 15 | Tốc độ mô phỏng | Có | Select `#speed`: Chậm 1100ms, Bình thường 600ms, Nhanh 220ms. |
| 16 | Xử lý CPU Idle | Có | Sinh event `IDLE` trong `start()`, hiển thị khoảng nhàn rỗi trên Gantt/log. |
| 17 | Trạng thái tiến trình (BT còn lại) | Có | `processState()` (`script.js#L7`), hiển thị "Hoàn tất" khi hết BT. |
| 18 | Lưu / xem lịch sử mô phỏng | Có | Thêm ngoài tài liệu phân tích; `history-manager.js`. |

## 6. Thuật toán Round Robin (mô tả cài đặt thực tế)

Cài đặt nằm trong `start()` (`script.js#L5`):

- **Sắp xếp đầu vào**: sao chép danh sách tiến trình kèm chỉ số gốc, sắp theo AT tăng dần, cùng AT thì theo thứ tự nhập (`a.a - b.a || a.i - b.i`).
- **Ready Queue vòng tròn**: dùng mảng `r` như hàng đợi FIFO. Trước mỗi lượt, các tiến trình đã đến (`AT <= t`) được đẩy vào cuối hàng đợi.
- **Cấp CPU theo Quantum**: lấy tiến trình đầu hàng đợi, cấp `d = min(Q, remaining)`. Thời gian hiện tại `t += d`, `remaining -= d`.
- **Quay lại hàng đợi**: nếu sau lượt `remaining > 0` → đẩy tiến trình về cuối `r` (event type `quantum`); nếu `remaining == 0` → gán `ct = t` (event type `done`).
- **CPU Idle**: khi hàng đợi rỗng nhưng còn tiến trình chưa đến, thuật toán sinh event `IDLE` từ `t` đến AT kế tiếp rồi nhảy `t` tới mốc đó (`script.js#L5`).
- **Tiến trình đến muộn**: sau mỗi lượt thực thi, vòng lặp tiếp tục nạp các tiến trình có `AT <= t` vào hàng đợi, đảm bảo đúng thứ tự đến.
- **Tái dựng trạng thái**: `after(n)` (`script.js#L6`) mô phỏng lại hàng đợi tại bước thứ `n` để hiển thị đúng Ready Queue mà không phải lưu toàn bộ ảnh chụp mỗi bước.

Kết quả mô phỏng được ghi vào mảng `E` (các lượt/lỗ hổng thời gian) và `S` (tiến trình kèm `ct`).

## 7. Trực quan hóa và UI/UX

Theo `index.html` và `style.css`:

- **Gantt Chart** (khu 04): mỗi lượt là một khối `.slot` có độ rộng tỉ lệ thời gian (`flex: var(--d)`), tô màu theo bảng màu 6 màu xoay vòng (`C` trong `script.js#L1`), khối `IDLE` tô xám `#64748b`. Trục thời gian `.times` hiển thị mốc bắt đầu/kết thúc; khi có hơn 10 lượt, chart chuyển sang chế độ `compact`.
- **Ready Queue & trạng thái** (khu 03): hàng đợi hiển thị dạng các chip màu, kèm legend; 4 ô metric: thời gian hiện tại, CPU đang xử lý, số tiến trình trong hàng đợi, số tiến trình hoàn thành; bảng "Trạng thái tiến trình" hiển thị BT còn lại hoặc "Hoàn tất".
- **Diễn biến** (khu 05): danh sách sự kiện dạng `.event` (khoảng thời gian + mô tả).
- **Kết quả & hiệu suất** (khu 06): bảng và 4 ô metric.
- **Responsive**: grid 2 cột chuyển thành 1 cột dưới 800px; metric chuyển 4→2 cột; header/footer co giãn dưới 600px; padding nhỏ lại dưới 460px.
- **Accessibility**: có `aria-label` cho các nút help, `aria-hidden` cho icon trang trí, `role`/`aria-*` cho menu tài khoản và dialog, tooltip hiển thị cả khi `:focus-visible`, `dialog` chú thích thuật ngữ có `aria-labelledby`. Có dialog "Chú thích thuật ngữ" giải thích đầy đủ các viết tắt.

## 8. Quản lý lịch sử mô phỏng (history-manager.js)

Tất cả mô tả dưới đây đều có trong `history-manager.js`:

- **Lưu trữ**: bản ghi lưu ở **LocalStorage** với key riêng theo thuật toán `sim_history_<ALGO>` (ở project này là `RR`).
- **Phiên ẩn danh**: dùng **SessionStorage** (`sim_session_id` tạo bằng `crypto.randomUUID()` có fallback; `sim_anon_name` cho tên hiển thị).
- **Chống trùng lặp**: nếu `input_data` (JSON chuẩn hóa) trùng với bản ghi gần nhất thì chỉ cập nhật `updated_at`/`summary_result`, không tạo bản ghi mới (`save()`, `history-manager.js#L657-L696`).
- **Giới hạn**: tối đa **20 bản ghi** (FIFO), **TTL 7 ngày**, tự dọn bản ghi hết hạn khi tải trang (`cleanup()`).
- **Bền vững khi đầy bộ nhớ**: xử lý `QuotaExceededError` bằng cách xóa dần các bản ghi cũ rồi thử lại (`persist()`).
- **Tên ẩn danh**: sinh ngẫu nhiên theo cặp tính từ + danh từ (ví dụ "Cáo Bạc"), ổn định trong một phiên; có chức năng "Đổi tên ẩn danh".
- **Account / menu dropdown avatar**: biến `.user-chip` trong header thành nút tài khoản, mở dropdown có "Lịch sử mô phỏng" và "Đổi tên ẩn danh" (`buildAccountMenu()`).
- **Panel lịch sử**: danh sách bản ghi có nhãn thuật toán, thời gian, dấu "Phiên hiện tại", mô tả đầu vào/kết quả; hỗ trợ xóa từng bản ghi và xóa toàn bộ.
- **Chế độ xem lại read-only**: "Xem chi tiết" khôi phục lại mô phỏng nhưng khóa toàn bộ điều khiển (`setInteractive(false)`) và hiển thị banner "Đang xem lại lịch sử … chế độ chỉ đọc".
- **Lưu tự động**: `script.js` gọi `window.SimHistory.save()` ngay khi mô phỏng chạy hết bước cuối (`step()`, `script.js#L12`).
- **Dialog tùy biến**: tự thay thế `prompt/confirm/alert` của trình duyệt bằng hộp thoại riêng (`openDialog()`).

## 9. Kiểm thử và đánh giá

- `task-list.md` đánh dấu hoàn thành toàn bộ 5 nhóm công việc: T01 (phân tích/chuẩn bị), T02 (cấu trúc & UI/UX), T03 (triển khai chức năng), T04 (kiểm thử & sửa lỗi), T05 (hoàn thiện & nghiệm thu) — tất cả mục đều `[x]`.
- Các kiểm thử được ghi nhận: dữ liệu mẫu, trường hợp biên, dữ liệu không hợp lệ, thao tác liên tục, giao diện Desktop/Mobile, kiểm tra Console, deploy Cloudflare Pages.
- **Đánh giá trung thực**: mã nguồn thể hiện rõ việc kiểm tra dữ liệu, xử lý các trạng thái nút (disable khi chưa start / hết bước) và xử lý Idle — phù hợp với mô tả trong task-list. Tuy nhiên project **không kèm bộ test tự động**; các kiểm thử mang tính thủ công. Kết quả số liệu (CT/TAT/WT, AWT/ATAT, CPU Utilization, Throughput) được tính trực tiếp từ dữ liệu chạy nên có thể đối chiếu thủ công.

## 10. Hạn chế và hướng phát triển

Hạn chế thực tế:

- Chỉ cài đặt thuật toán **RR**; chưa có các thuật toán khác dù `history-manager.js` đã thiết kế dùng chung.
- Không có backend/database: lịch sử chỉ tồn tại trong trình duyệt (LocalStorage), không đồng bộ giữa thiết bị và có thể mất khi xóa dữ liệu trình duyệt.
- Đơn vị thời gian trình bày là mili giây (ms) theo nhãn giao diện; thực chất là đơn vị thời gian mô phỏng.
- Không kiểm tra trùng mã/thứ tự tiến trình nhập tay ngoài kiểm tra kiểu số.

Hướng phát triển hợp lý (theo tài liệu phân tích):

- Mở rộng thêm thuật toán (FCFS, SJF, SRTF, Priority…) tận dụng kiến trúc module lịch sử sẵn có.
- Bổ sung API + database (ví dụ theo hướng MVC như tài liệu gợi ý) nếu cần lưu lịch sử dài hạn/đa người dùng.
- Thêm xuất kết quả (ảnh Gantt/CSV) và bộ test tự động.

## 11. Cách chạy

Ứng dụng là static web app, có 3 cách chạy:

1. **Mở trực tiếp**: nhấp đôi `index.html` để mở bằng trình duyệt (script chạy thuần client nên không cần server).
2. **Static server cục bộ** (khuyến nghị để tránh hạn chế của `file://`), ví dụ:
   - `python -m http.server 8000` rồi truy cập `http://localhost:8000`.
   - Hoặc dùng extension "Live Server" trong VS Code.
3. **Deploy**: có thể deploy thẳng thư mục này lên Cloudflare Pages (hoặc Netlify/GitHub Pages) vì không có bước build; kiểm tra này đã được ghi nhận trong `task-list.md` (T05).
