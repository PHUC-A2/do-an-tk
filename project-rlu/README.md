# Xây dựng phần mềm mô phỏng giải thuật phân trang bộ nhớ ảo LRU

Ứng dụng web tĩnh mô phỏng trực quan cơ chế phân trang bộ nhớ ảo và giải thuật thay thế trang LRU (Least Recently Used) — theo dõi Page Hit / Page Fault theo từng bước.

> Tài liệu này review toàn bộ project trong thư mục `project-rlu`: kiến trúc, chức năng, thuật toán, giao diện, lịch sử mô phỏng và mức độ hoàn thiện so với tài liệu phân tích `ptttkht.md`.

## 1. Tổng quan

- **Tên đề tài:** Xây dựng phần mềm mô phỏng giải thuật phân trang bộ nhớ ảo LRU.
- **Mục đích:** Minh họa cơ chế quản lý bộ nhớ ảo theo cơ chế phân trang (Paging), thể hiện quan hệ giữa không gian địa chỉ ảo, các trang (Page), bộ nhớ vật lý (RAM) qua các khung trang (Page Frame) và Bảng trang (Page Table).
- **Loại ứng dụng:** Static Web App — HTML5 + CSS3 + JavaScript thuần (Vanilla JS), chạy hoàn toàn trên trình duyệt.
- **Đối tượng sử dụng:** Sinh viên CNTT học môn Hệ điều hành, người học muốn quan sát giải thuật LRU, giảng viên dùng làm công cụ minh họa.

## 2. Mục tiêu và phạm vi

Bám theo tài liệu phân tích `ptttkht.md`:

- **Đầu vào:** Số lượng khung trang (Frame) và chuỗi truy cập trang (Page). Dữ liệu mẫu mặc định: 3 frame, chuỗi `1, 2, 3, 1, 4, 2`.
- **Cơ chế xử lý:** kiểm tra trang đã có trong RAM → Page Hit hoặc Page Fault → nạp trang vào khung trống, hoặc thay thế trang theo LRU khi RAM đầy.
- **Mô phỏng các thành phần:** Không gian địa chỉ ảo, RAM vật lý (Frame), Bảng trang (Page Table), thứ tự sử dụng gần đây (LRU order).
- **Thống kê:** Tổng truy cập, Page Hit, Page Fault và tỷ lệ tương ứng.
- **Điều khiển:** Chạy, chạy từng bước, tự động, tạm dừng, đặt lại.

**Ngoài phạm vi:** project **không** có Backend, **không** có Database, **không** có hệ thống đăng nhập/xác thực người dùng. Toàn bộ xử lý diễn ra trên trình duyệt. Không can thiệp vào RAM vật lý hay cơ chế phần cứng (MMU, TLB).

## 3. Công nghệ và kiến trúc

- **Công nghệ thực tế:** HTML5, CSS3 (CSS custom properties, gradient, grid, media query), JavaScript ES5/ES6 thuần. Không dùng framework, không dùng thư viện ngoài, không có bước build.
- **Mô hình:** ứng dụng tĩnh 1 trang (single page); toàn bộ trạng thái mô phỏng nằm trong biến JS; lưu trữ cục bộ bằng Web Storage.
- **Tách lớp trong `script.js`:** logic thuật toán (`parseInput`, `buildLRUSteps`) tách khỏi logic hiển thị (`render`, `renderMemory`, `renderHistory`, `renderStats`) và điều khiển (`start`, `step`, `play`, `pause`, `reset`).
- **Tính toán trước (precompute):** khi nhấn "Chạy", toàn bộ các bước được tính sẵn thành mảng `steps`, mỗi bước là một ảnh chụp trạng thái bất biến (frames, order, pageTable, hits, faults). Phát lại từng bước chỉ là tăng chỉ số `stepIndex` rồi render lại — nhờ đó có thể dừng/tua lại ở bất kỳ bước nào (`script.js#L11-L26`, `script.js#L61`).

## 4. Cấu trúc project

| File | Vai trò |
| --- | --- |
| `index.html` | Trang duy nhất: header (brand + chip tài khoản), các card nhập liệu, giải thích, vùng bộ nhớ, bảng trang, nhật ký, thống kê, footer. Nạp `history-manager.js` rồi `script.js?v=2`. |
| `style.css` | Toàn bộ giao diện: theme tím (CSS variables `--primary`, `--dark`...), layout grid, card, frame, badge, responsive. |
| `script.js` | Logic chính: kiểm tra đầu vào, thuật toán LRU, điều khiển mô phỏng, render UI; phần cuối đăng ký cấu hình cho `SimHistory` (`script.js#L74-L122`). |
| `history-manager.js` | Module dùng chung quản lý "Lịch sử mô phỏng": lưu LocalStorage, menu tài khoản ẩn danh, panel xem lịch sử, chế độ xem lại read-only. Tự inject style riêng. |
| `task-list.md` | Danh sách công việc T01–T05, tất cả đều đã đánh dấu hoàn thành `[x]`. |
| `code.md` | Bản snapshot cũ gộp `index.html` + `script.js` + `style.css` (dùng header `.hero`, không có `history-manager.js`). Chỉ mang tính tham chiếu, **không** được nạp khi chạy. |
| `README.md` | Tài liệu review này. |

## 5. Chức năng đã triển khai

Đối chiếu với danh sách yêu cầu chức năng F01–F12 trong `ptttkht.md`. Chỉ đánh dấu "Có" khi thực sự tìm thấy trong code.

| STT | Chức năng | Trạng thái | Ghi chú (vị trí code) |
| --- | --- | --- | --- |
| F01 | Nhập dữ liệu | Có | `#frameCount`, `#reference`, nút "Ngẫu nhiên", chọn "Tốc độ" trong `index.html#L21`. |
| F02 | Kiểm tra dữ liệu | Có | `parseInput()` — Frame là số nguyên 1..20, chuỗi không rỗng, chỉ gồm số nguyên không âm (`script.js#L4-L10`). |
| F03 | Khởi tạo bộ nhớ | Có | `frames = Array(count).fill(null)`, khởi tạo `pageTable` (`script.js#L12-L13`). |
| F04 | Mô phỏng truy cập | Có | Duyệt tuần tự chuỗi truy cập bằng `refs.forEach` (`script.js#L14`). |
| F05 | Kiểm tra Page | Có | `frames.indexOf(page)` xác định trang đã ở trong RAM hay chưa (`script.js#L15`). |
| F06 | Xử lý Page Hit | Có | `hits++`, đưa trang lên đầu `order` (`script.js#L16`). |
| F07 | Xử lý Page Fault | Có | `faults++`; nạp vào khung trống nếu còn (`script.js#L18-L20`). |
| F08 | Thay thế trang LRU | Có | Chọn `victim = order.at(-1)` (trang ít dùng gần đây nhất) khi RAM đầy (`script.js#L21`). |
| F09 | Cập nhật Page Table | Có | Cập nhật `pageTable` (frame/present) sau mỗi lần nạp/thay thế (`script.js#L20-L21`). |
| F10 | Điều khiển mô phỏng | Có | `start`, `step`, `play`, `pause`, `reset` (`script.js#L29`, `L61-L63`, `L71`). |
| F11 | Thống kê kết quả | Có | `renderStats()` — tổng, hit, fault, tỷ lệ % (`script.js#L58-L60`). |
| F12 | Nhật ký mô phỏng | Có | `renderHistory()` ghi từng bước: Page, kết quả, trang thay thế, thứ tự LRU (`script.js#L55-L57`). |

Bổ sung ngoài tài liệu: nút "Ngẫu nhiên" sinh chuỗi truy cập tự động, chọn tốc độ mô phỏng (Chậm/Bình thường/Nhanh), module lịch sử mô phỏng (mục 8).

## 6. Thuật toán LRU (mô tả cài đặt thực tế)

Cài đặt trong `buildLRUSteps()` (`script.js#L11-L26`):

- Duy trì mảng `order` biểu diễn thứ tự sử dụng gần đây, phần tử đầu là **mới nhất**.
- **Page Hit:** nếu trang đã có trong RAM (`frames.indexOf(page) >= 0`), tăng `hits`, xóa trang khỏi vị trí cũ trong `order` rồi `unshift` lên đầu.
- **Page Fault:** tăng `faults`. Nếu còn khung trống (`frames.indexOf(null)`), nạp trang vào khung đó, đặt `present = 1` trong Page Table và thêm trang lên đầu `order` (hành động `load`).
- **Page Replacement (RAM đầy):** lấy `victim = order.at(-1)` — trang ít được sử dụng gần đây nhất (nằm cuối danh sách). Xóa trang victim khỏi Page Table (`present = 0`), ghi trang mới vào đúng khung của victim, cập nhật Page Table và đưa trang mới lên đầu `order` (hành động `replace`).
- Mỗi bước lưu lại ảnh chụp trạng thái (`frames`, `order`, `pageTable`, `hits`, `faults`, `activeFrame`, `action`) để phát lại.

Đúng với ví dụ minh họa trong tài liệu (3 frame, chuỗi `1,2,3,1,4,2` → 1 Hit, 5 Fault) và mã giả trong `ptttkht.md` mục 5.2. Độ phức tạp thao tác tìm/cập nhật là `O(n)` theo số Frame — phù hợp với quy mô đồ án.

## 7. Trực quan hóa và UI/UX

Dựa trên `index.html` và `style.css` thực tế:

- **Header (`.app-header`, `index.html#L10-L18`):** logo SVG + tiêu đề "Mô phỏng thuật toán LRU", phụ đề "Quản lý bộ nhớ ảo · Least Recently Used"; chip người dùng (avatar SVG + tên).
- **Cấu hình mô phỏng:** nhập số Frame, chuỗi Page, chọn tốc độ, vùng thông báo lỗi (`role="alert"`) và dải nút điều khiển.
- **Giải thích bước hiện tại:** badge trạng thái (Chờ khởi tạo / Truy cập thành công (Hit) / Lỗi trang (Fault)) và đoạn giải thích tiếng Việt mô tả từng tình huống (`script.js#L32-L33`).
- **Không gian địa chỉ ảo:** các ô `P<page>`; ô đang xét có highlight `.active-page`, trang đã nạp trong RAM có nhãn "Khung {n}", chưa nạp hiển thị "Chưa nạp" (`script.js#L40-L43`).
- **RAM vật lý:** lưới các Frame; frame đang thao tác tô `.active`, khung vừa nạp `.loaded` (viền xanh), khung bị thay thế `.victim` (viền cam) — phân biệt rõ 3 trạng thái bằng màu (`style.css#L7`).
- **Bảng trang (Page Table) & thứ tự LRU:** dải vòng tròn "Mới nhất → Cũ nhất" (trang cuối tô nhạt `.oldest`), kèm bảng Trang ảo / Số hiệu khung trang / Present-Valid (`script.js#L49-L53`).
- **Nhật ký truy cập:** bảng từng bước với cột Trang, Kết quả, Trang thay thế, Thứ tự LRU.
- **Thống kê:** 5 ô chỉ số (tổng, hit, fault, tỷ lệ hit, tỷ lệ fault).
- **Responsive:** media query tại `max-width:800px`, `600px`, `460px` chuyển layout về 1 cột, ẩn tên trong chip, co nhỏ padding.
- **Accessibility:** dùng thẻ ngữ nghĩa (`header/main/section/article`), `aria-hidden`, `aria-label`, `role="alert"`, `:focus-visible` có outline rõ ràng.
- **Ngôn ngữ:** toàn bộ nhãn/thông báo tiếng Việt, thuật ngữ tiếng Anh đặt trong ngoặc đơn (Hit, Fault, Page Table, Frame...) — đúng lưu ý ngôn ngữ trong tài liệu.

## 8. Quản lý lịch sử mô phỏng (`history-manager.js`)

Module IIFE tạo `window.SimHistory`, gồm:

- **Phiên ẩn danh:** `sessionStorage` (`sim_session_id` sinh bằng `crypto.randomUUID()` có fallback) và tên hiển danh (`sim_anon_name`) ngẫu nhiên theo cặp "Động vật + Màu" (ví dụ "Cáo Bạc"), ổn định trong một phiên (`history-manager.js#L34-L76`).
- **Lưu trữ:** LocalStorage với key riêng theo thuật toán `sim_history_LRU`; TTL **7 ngày**, tự dọn bản ghi hết hạn khi tải trang; giới hạn **tối đa 20 bản ghi** (FIFO), có xử lý `QuotaExceededError` bằng cách bỏ 5 bản ghi cũ nhất (`#L111-L150`, `#L18`, `#L123`).
- **Chống trùng lặp:** so sánh `input_data` đã chuẩn hóa (JSON) với bản ghi mới nhất; nếu trùng thì cập nhật `updated_at`/`summary_result` thay vì tạo bản ghi mới (`#L668-L691`).
- **UI tài khoản:** nhấn avatar mở dropdown (`.sh-menu`) gồm "Lịch sử mô phỏng" và "Đổi tên ẩn danh"; menu tự định vị, đóng khi click ngoài/cuộn (`#L355-L466`).
- **Panel lịch sử:** sidebar `.sh-panel` liệt kê bản ghi (thuật toán, thời gian, đầu vào, kết quả, nhãn "Phiên hiện tại"), có "Xóa" từng bản ghi và "Xóa toàn bộ lịch sử" (qua dialog xác nhận) (`#L468-L610`).
- **Chế độ xem lại read-only:** nút "Xem chi tiết" gọi `config.restore(input, {readOnly:true})` rồi khóa toàn bộ điều khiển; hiện banner "Đang xem lại lịch sử ... chế độ chỉ đọc" kèm nút thoát (`#L635-L653`, `#L95-L99`).
- **Tự lưu:** khi mô phỏng chạy hết chuỗi, `step()` gọi `window.SimHistory.save()` (`script.js#L61`).
- **Dialog tùy biến:** thay cho `prompt/confirm/alert` của trình duyệt (`#L253-L352`).

**Lưu ý trung thực:** phần "xem chi tiết" không lưu toàn bộ log từng bước mà chỉ lưu đầu vào + tóm tắt kết quả; khi xem lại, hệ thống chạy lại mô phỏng từ đầu rồi nhảy tới bước cuối ở chế độ chỉ đọc (`script.js#L111-L119`).

## 9. Kiểm thử và đánh giá

Theo `task-list.md`, cả 5 nhóm công việc đều đã hoàn thành:

- **T01** Phân tích và chuẩn bị — `[x]`
- **T02** Xây dựng cấu trúc và UI/UX (HTML, CSS, header, responsive) — `[x]`
- **T03** Triển khai chức năng (thuật toán, dữ liệu đầu vào, mô phỏng, visualization, kết quả) — `[x]`
- **T04** Kiểm thử và sửa lỗi (dữ liệu mẫu, biên, dữ liệu không hợp lệ, desktop/mobile, console) — `[x]`
- **T05** Hoàn thiện và nghiệm thu (đối chiếu tài liệu, kiểm tra 3 file source, deploy Cloudflare Pages) — `[x]`

Đối chiếu với 10 test case trong `ptttkht.md` mục 7, các trường hợp đều có đường xử lý tương ứng trong code: kiểm tra Frame = 0 (`parseInput`), chuỗi rỗng (`parseInput`), 3 frame/`1,2,3` → 3 Fault, `1,2,3,1` → 3 Fault + 1 Hit, `1,2,3,1,4` → thay thế Page 2, chạy từng bước/tự động/tạm dừng/đặt lại.

**Đánh giá:** mức độ hoàn thiện tính năng theo tài liệu là cao (đủ F01–F12). Tuy nhiên `task-list.md` chỉ là checklist đánh dấu, **không** kèm test log/kết quả chạy thực tế, nên các mục T04 là tự khai báo. Chưa có bộ unit test tự động.

## 10. Hạn chế và hướng phát triển

**Hạn chế thực tế:**

- Chỉ mô phỏng LRU; chưa có FIFO, Optimal, Clock để so sánh.
- Không kết nối RAM vật lý, không mô phỏng MMU/TLB hay quản lý bộ nhớ thật.
- Không có Backend/Database/đăng nhập; lịch sử chỉ lưu cục bộ (LocalStorage) nên xóa dữ liệu trình duyệt là mất.
- Lịch sử chỉ tái tạo bằng cách chạy lại mô phỏng (không lưu log từng bước); trạng thái tức thời giữa mô phỏng chưa được lưu lại.
- Không hỗ trợ nhiều người dùng/phân quyền (chỉ phiên ẩn danh).

**Hướng phát triển (theo tài liệu):** bổ sung thuật toán FIFO và Optimal để so sánh; thêm biểu đồ so sánh số Page Fault giữa các thuật toán; bổ sung chức năng lưu/xuất kết quả mô phỏng; thêm phần hướng dẫn kiến thức về bộ nhớ ảo và phân trang.

## 11. Cách chạy

- **Cách đơn giản:** mở trực tiếp file `index.html` bằng trình duyệt hiện đại (Chrome/Edge/Firefox). Không cần cài đặt gì thêm.
- **Static server (khuyến nghị nếu cần URL http):** chạy một static server tại thư mục `project-rlu`, ví dụ `npx serve` hoặc `python -m http.server`, rồi mở địa chỉ tương ứng.
- **Deploy:** có thể deploy tĩnh lên Cloudflare Pages (thư mục gốc là `project-rlu`, không cần build command, output là thư mục hiện tại).
