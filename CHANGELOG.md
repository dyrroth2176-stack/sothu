# Nhật ký thay đổi

## 1.0.1 — Đổi icon app
- Icon app (màn hình chính, maskable, apple-touch, favicon) đổi sang ảnh của người dùng.
- Thêm `scripts/make-icons-from-photo.ps1` để tạo lại bộ icon từ một ảnh bất kỳ.

## 1.0.0 — Mốc 8: Hoàn thiện phát hành chính thức
- **Hiệu năng 5.000 khoản**: bổ sung script dev `scripts/seed-5000.mjs` (không đóng gói vào `dist/`) và test hiệu năng `tests/perf.test.js` xác nhận truy vấn Lịch 1 tháng và tổng hợp Báo cáo năm/toàn kì + vẽ 3 biểu đồ SVG chạy `< 300 ms`.
- **Trải nghiệm & trợ năng (360–430px)**: nâng độ tương phản chữ phụ (`--text-dim`) đọc rõ ngoài nắng, chuẩn hóa vùng chạm ≥ 44px cho các nút điều hướng/kéo thả, bổ sung `aria-label` cho nút biểu tượng và biểu đồ SVG.
- **Dọn dẹp & kiểm soát chuỗi**: gom nốt chuỗi giao diện còn sót vào `src/lib/strings.js`, xóa import/CSS chết từ các mốc trước.
- **CI/CD Node 24**: nâng `.github/workflows/deploy.yml` lên `actions/checkout@v5`, `actions/setup-node@v5` (`node-version: 24`), `actions/upload-pages-artifact@v4`, `actions/deploy-pages@v4`.
- **Kiểm tra sản phẩm build (`vite preview`)**: xác nhận `dist/sw.js` precache đủ 15 tài nguyên chạy offline và toàn bộ 10 màn hình không lỗi console, không tràn ngang ở cả khổ 360px lẫn 430px.

## 0.8.0 — Mốc 7: Mục tiêu tiết kiệm, Nhập nhanh work, Quỹ riêng & Thống kê
- **Màn "Hôm nay"** ở trang đầu tab Kế hoạch (`#kehoach`): hiển thị thanh tiến độ mục tiêu ngày (`Hôm nay: … / 300k`), thu/chi hôm nay, nút **`+ work`** nhập thu nhanh 1 chạm và các nút nhanh tuỳ chỉnh **`+50k`**, **`+100k`**, cùng lối vào màn **Mục tiêu & Quỹ (`#muctieu`)**.
- **Mục tiêu ngày & tháng (`src/lib/goals.js`, `src/screens/muctieu.js`)**: mục tiêu ngày mặc định `300.000₫` với công thức chọn được (mặc định chỉ tính thu danh mục `work`), mục tiêu tháng (`= ngày × số ngày`), đã gom / còn thiếu và dự báo theo tốc độ hiện tại; cài đặt **giờ chốt ngày** (`05:00`, ca đêm) ở cả `#muctieu` và `#khac`.
- **Quỹ riêng (`funds`)**: tạo/sửa/xóa quỹ với số tiền cần và hạn chót; hiển thị %, số ngày còn lại, gợi ý số tiền cần gom mỗi ngày; nút **Nạp quỹ** tự tạo khoản chi danh mục `"Tiết kiệm"` gắn `fundId`.
- **Migration `SCHEMA_VERSION` 1 → 2 (`src/lib/db.js`)**: tự bổ sung danh mục chi `"Tiết kiệm"` cho mọi sổ hiện có mà không ảnh hưởng dữ liệu cũ.
- **Thống kê bổ sung (5.4)**: ngày kiếm nhiều nhất, số ngày đạt mục tiêu trong tháng, biểu đồ trung bình thu theo thứ trong tuần (`T2..CN`).
- Test Vitest cho giờ chốt 05:00 (`02:00` ngày 16 → ngày 15), mục tiêu ngày/tháng, nạp quỹ gắn `fundId`, thống kê và migration 1 → 2 (`tests/goals.test.js`, `tests/db.migration.test.js`).

## 0.7.0 — Mốc 6: Kế hoạch & Nhắc việc
- Tab **Kế hoạch (`#kehoach`)**: 4 góc nhìn `Hôm nay | Sắp tới | Tất cả | Đã xong`, ô tìm kiếm và lọc theo nhãn (mặc định `gym`, `học`, `nộp báo cáo`, `ứng tuyển`, `khác` + tự thêm nhãn).
- **Công việc (tasks)** dùng chung cho mọi sổ: tiêu đề, ghi chú, ngày, giờ, thời lượng, cả ngày, nhãn, ưu tiên, lặp lại (không / hằng ngày / hằng tuần chọn thứ / hằng tháng / mỗi N ngày), nhiều mốc nhắc trước; hoàn thành **từng lần** qua `doneDates`; nhãn đỏ `"Quá hạn"`.
- **Nút `+` nổi thêm nhanh** với parser tiếng Việt (`src/lib/tasks.js`: `gym 18h`, `nộp báo cáo ngày mai 9h`, `dd/mm`).
- **Nhắc việc khi app mở** (`src/lib/taskReminders.js`): kiểm tra mỗi 30 giây và khi mở lại tab → banner trên cùng + rung (`navigator.vibrate`) + âm báo Web Audio + `registration.showNotification`; hiện banner `"Bạn bỏ lỡ…"` nếu có mốc nhắc qua giờ khi app đóng.
- **Đưa vào Lịch điện thoại** (`src/lib/ics.js`): nút **Thêm vào Google Calendar** (có `recur`) và **Tải file .ics** (CRLF, `TZID=Asia/Ho_Chi_Minh`, `RRULE`, `VALARM`, thoát ký tự đặc biệt).
- **Nối vào Lịch (`#lich`)**: hiện chấm nhỏ trên ô ngày có việc và mục `"Việc trong ngày"` ngay dưới danh sách thu chi.
- Test Vitest cho parser thêm nhanh, hoàn thành từng lần, quá hạn, nhắc việc và xuất `.ics` (`RRULE:FREQ=DAILY;INTERVAL=2`, `TRIGGER:-PT30M`) trong `tests/tasks.ics.test.js`.

## 0.6.0 — Mốc 5: Cài đặt, Tìm kiếm, Định kì, Nhiều sổ, 6 Theme & Sao lưu
- Màn **Khác (`#khac`)** đầy đủ cài đặt cơ bản: chuyển 2 công tắc `"Chế độ hỗ trợ nhập liên tục"` và `"Bàn phím như máy tính"` từ màn Nhập vào sang Khác; bổ sung số dư ban đầu, hiển thị số dư đầu kì trên báo cáo, ngày bắt đầu tháng (1–28), tháng bắt đầu năm (1–12), số tiền trên Lịch, thứ bắt đầu lịch, thứ tự hiển thị danh mục (tự chọn / dùng nhiều nhất), tab khởi động, loại nhập mặc định, thông báo nhắc ghi chép hàng ngày (`registration.showNotification`), xóa tất cả dữ liệu (xác nhận 2 bước).
- **Khóa mã PIN 4 số** (`src/lib/pin.js`, `src/ui/pinlock.js`): lưu hash SHA-256 qua `crypto.subtle`, khóa khi mở app.
- **Nhiều sổ kế toán**: tạo/đổi tên/xóa/chuyển sổ nhanh, dữ liệu tách biệt theo `bookId`.
- **6 màu chủ đề** (`Monotone Black`, `Story Black`, `Long night`, `Simple Gray`, `Blue Wind`, `Carrot`) áp tức thì qua `data-theme` + chọn dấu phân tách tiền (`.` / `,` / khoảng trắng).
- **Sao lưu & Khôi phục JSON** (`src/lib/backup.js`): xuất `sothu-backup-YYYYMMDD.json` (có Web Share nếu hỗ trợ), khôi phục có xem trước số bản ghi & chạy migration cho file cũ; xuất **Excel/CSV** theo khoảng ngày có BOM UTF-8.
- **Tìm kiếm (`#timkiem`)**: tìm theo ghi chú/danh mục/số tiền, lọc Toàn thời gian / theo năm, hộp tổng, nhóm theo ngày, xuất CSV, nối nút 🔍 trên Lịch.
- **Chi phí cố định & thu nhập định kì (`#dinhki`, `src/lib/recurrence.js`)**: tạo mẫu lặp tháng/tuần (ngày 29–31 tự lùi cuối tháng), tự sinh khoản đến hạn khi mở app không trùng lặp.
- Test Vitest cho `recurrence.js`, PIN SHA-256, CSV BOM và vòng tròn sao lưu → xóa hết → khôi phục khớp hash tổng (`tests/recurrence.test.js`, `tests/backup.test.js`).

## 0.5.0 — Mốc 4: Ngân sách + Quản lý danh mục
- Tab **Ngân sách (`#ngansach`)**: thanh kỳ tháng, khối Tổng ngân sách (thanh tiến độ, Còn lại, %, Ngân sách | Chi tiêu), danh sách từng danh mục chi tiêu; vượt 100% đổi màu cảnh báo, còn lại âm tô đỏ; tự động kế thừa ngân sách tháng gần nhất trước đó.
- **Cài đặt ngân sách**: ô Tổng ngân sách, ô từng danh mục dùng bàn phím máy tính kèm nút `"Hoàn thành"`, dòng `"Tổng ngân sách theo hạng mục"`, công tắc `"Bao gồm chi tiêu chưa đặt ngân sách"` kèm giải thích Bật/Tắt, đặt `data-dirty="true"` khi chỉnh sửa.
- **Quản lý danh mục (`#danhmuc`)**: mở từ ô `"Chỉnh sửa"` ở màn Nhập vào và từ Khác; 2 tab Chi tiêu | Thu nhập; kéo thả `≡` bằng Pointer Events (chạy tốt trên cảm ứng) + nút `↑`/`↓` đổi thứ tự lưu ngay và áp dụng tức thì ở màn Nhập vào; tạo mới / sửa (tên bắt buộc `"Vui lòng nhập vào tên đề mục"`, 20 biểu tượng, bảng màu 5×4), xóa có xác nhận hoặc hỏi chuyển khoản sang danh mục khác nếu đang có giao dịch.
- Test Vitest cho ngân sách (vượt 100%, công tắc includeUnset, kế thừa tháng trước) và CRUD/kéo đổi thứ tự/xóa chuyển khoản danh mục (`tests/budgets.test.js`).

## 0.4.0 — Mốc 3: Báo cáo
- Màn hình **Báo cáo (`#baocao`)**: tab Hàng tháng | Hàng năm, thanh chọn kỳ (dùng lại hộp chọn tháng), tôn trọng ngày bắt đầu tháng và tháng bắt đầu năm.
- Hộp tóm tắt Chi tiêu (−, đỏ cam) | Thu nhập (+, xanh dương) | Thu chi (`thu − chi`).
- Biểu đồ tự vẽ bằng SVG không dùng thư viện ngoài: Donut (`src/charts/donut.js`), Cột T1..T12 (`src/charts/bars.js`), Đường/điểm thay đổi số dư (`src/charts/line.js`).
- Đủ biến thể báo cáo: Hàng tháng, Hàng năm (danh mục trong năm), Trong năm (cột T1..T12, tab Chi/Thu/Tổng), Toàn kì (bảng tổng hợp có Số dư ban đầu & Tổng cuối + donut toàn kì), Thay đổi số dư (`--₫` cho tháng chưa có dữ liệu); truy cập được từ cả tab Báo cáo lẫn Khác.
- Bấm danh mục xem chi tiết các khoản trong kỳ; bấm khoản mở sửa và tự quay lại đúng màn Báo cáo (`returnHash`).
- Test Vitest với 20 khoản mẫu cố định khớp tính tay (`tests/reports.test.js`).

## 0.3.0 — Mốc 2: Lịch
- Màn hình **Lịch (`#lich`)**: thanh tháng `< 12/2026 (01/12 - 31/12) 📅 >` tính theo hàm kỳ tháng (`monthStartDay`), hộp chọn tháng 3×4 (đổi năm, BỎ QUA / OK), hộp tổng kỳ (Thu nhập | Chi tiêu | Tổng).
- Lưới tháng linh hoạt 4–6 hàng theo `firstDayOfWeek` (mặc định Thứ hai, hỗ trợ Chủ nhật), T7 xanh dương, CN đỏ cam, làm mờ ngày ngoài kỳ, đánh dấu hôm nay và ngày đang chọn, hiện số tiền rút gọn theo `calendarAmount` (`1,2tr`, `500tr`, `45k`).
- Vuốt trái/phải trên lưới để chuyển tháng mượt không tải lại trang; truy vấn giao dịch theo khoảng ngày của kỳ bằng index ghép `[bookId, date]` (không quét toàn bộ DB).
- Danh sách theo ngày đang chọn kèm tổng ngày; chạm khoản mở `#nhap?edit=<id>&returnTo=lich` và tự quay lại đúng tháng + ngày đang xem sau khi lưu/xóa/hủy; sửa lỗi dropdown gợi ý ghi chú tự bung khi vào chế độ sửa.
- Nút tìm kiếm 🔍 trên thanh tiêu đề (tạm hiện toast ở Mốc 2) và điểm chờ sẵn cho chấm việc / "Việc trong ngày" (Mốc 6).
- Bổ sung test Vitest cho lưới tháng (T2/CN, năm nhuận 2028, tháng 6 hàng, `startDay ≠ 1`), rút gọn tiền, truy vấn theo khoảng ngày và cài đặt `firstDayOfWeek = 0`.

## 0.2.0 — Mốc 1: Dữ liệu + Nhập vào
- Tầng lưu trữ IndexedDB qua `idb` (`src/lib/db.js`) với đủ 9 store theo đặc tả, `schemaVersion` và cơ chế migration bảo toàn dữ liệu cũ; khởi tạo sẵn sổ "Cá nhân" và 17 danh mục mặc định đúng thứ tự (thu nhập: `work` đứng đầu).
- Thư viện định dạng/tính toán dùng chung: `src/lib/money.js` (`123.456₫`), `src/lib/dates.js` (`dd/mm/yyyy`, `Thứ 3`, giờ chốt 05:00, hàm kỳ tháng, không dùng `toISOString()`), `src/lib/calc.js` (tính biểu thức cho bàn phím máy tính).
- Màn hình **Nhập vào**: tab Chi tiêu | Thu nhập, dòng ngày `< >` + hộp chọn ngày (lưới tháng + gõ tay `dd/mm/yyyy`), ghi chú có gợi ý từ lịch sử, ô tiền tự chèn dấu chấm, bàn phím máy tính, lưới danh mục 4 cột, chế độ nhập liên tục, danh sách các khoản gần đây để sửa/xóa (xóa có hộp thoại xác nhận), đặt `data-dirty="true"` khi đang nhập dở.
- Bộ test Vitest cho `money.js`, `dates.js`, `calc.js` và migration IndexedDB (dùng `fake-indexeddb` ở `devDependencies`).

## 0.1.0 — Mốc 0: Khung PWA
- Dựng dự án Vite + vite-plugin-pwa, manifest tiếng Việt, icon.
- Thanh tab 5 mục (Nhập vào, Lịch, Kế hoạch, Báo cáo, Ngân sách), nút ⋯ mở Khác.
- Tự cập nhật: tải bản mới ngầm, chỉ áp dụng khi vừa mở app hoặc khi app bị ẩn và không có form đang nhập; hiện toast "Đã cập nhật phiên bản…".
- Khác → Giới thiệu: số phiên bản, nút "Kiểm tra cập nhật".
- GitHub Actions build và deploy lên GitHub Pages khi push vào `main`.
