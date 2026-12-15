# Lộ trình làm liền Mốc 3 → Mốc 8 (cho agent code)

Làm **liên tục từng mốc theo thứ tự 3 → 8, không dừng hỏi** giữa các mốc. Chỉ dừng lại hỏi khi thật sự bị chặn (ví dụ build/test không thể sửa được, hoặc cần quyết định mà tài liệu không có).

## Trước khi bắt đầu
- Đọc `AGENTS.md`, rồi `docs/KE_HOACH_APP.md` (khác nhau thì theo AGENTS.md).
- Xem `git log` và mục "Trạng thái hiện tại" trong AGENTS.md để biết mốc nào đã xong. **Bắt đầu từ mốc đầu tiên chưa xong.** (Nếu cuộc trò chuyện bị ngắt giữa chừng, lần sau chỉ cần đọc lại file này và làm tiếp.)
- Dùng lại code sẵn có (db.js, dates.js, money.js, calc.js, ui/modal, datepicker, monthpicker, icons). Mở ảnh trong `reference/` để làm giao diện giống app gốc (mã giờ ảnh ghi trong đặc tả).

## Quy trình BẮT BUỘC cho MỖI mốc
1. Làm đủ phạm vi mốc (bảng dưới).
2. Viết/bổ sung test Vitest cho phần logic mới. `npm test` xanh, `npm run build` chạy được (cả với `BASE_PATH=/sothu/`).
3. Chạy `npm run dev`, mở khổ 375px, tự kiểm tra theo tiêu chí ✅ của mốc; không tràn ngang, không lỗi console.
4. Tăng version (mốc 3 = 0.4.0, mốc 4 = 0.5.0, … mốc 8 = 1.0.0). **Không ghi package.json bằng PowerShell Set-Content** (dính BOM).
5. Ghi `CHANGELOG.md`; cập nhật "Trạng thái hiện tại" + quyết định mới trong `AGENTS.md`.
6. **Một commit tiếng Việt cho mốc đó, rồi `git push origin main` ngay** (để bản mới lên điện thoại và không mất công nếu bị ngắt).
7. Sang mốc kế tiếp.

## Quy tắc dữ liệu (không được vi phạm)
- Không bao giờ xoá/đổi tên store hoặc trường đã có. Thêm store/index mới → tăng `SCHEMA_VERSION` + hàm migration + test chứng minh dữ liệu cũ còn nguyên.
- Tiền là số nguyên đồng. Ngày `YYYY-MM-DD` theo giờ địa phương. Định dạng chỉ qua money.js/dates.js. Chữ giao diện trong strings.js.
- Mọi thao tác xoá phải xác nhận; "Xoá tất cả dữ liệu" xác nhận 2 bước.
- Không gọi server ngoài, không analytics. Không thêm thư viện lớn; thêm thư viện nào phải ghi lý do vào AGENTS.md.
- Không sửa cơ chế trong `src/lib/update.js`. Form đang nhập dở đặt `data-dirty="true"`.

## Các câu hỏi mở đã được người dùng chốt
- Tên app: giữ **"Sổ Thu"**.
- Mục tiêu ngày: có cài đặt chọn công thức, **mặc định = chỉ tính thu danh mục `work`**.
- **Không làm Web Push** (chỉ làm nhắc khi app mở + Google Calendar + .ics).

---

## Mốc 3 — Báo cáo (đặc tả 4.3) · v0.4.0
- Tab Hàng tháng | Hàng năm, thanh chọn kỳ (dùng lại monthpicker).
- Hộp tóm tắt Chi (−, đỏ cam) | Thu (+, xanh), dòng Thu chi = thu − chi.
- Tab con Chi tiêu | Thu nhập: **donut SVG tự vẽ** (`src/charts/donut.js`), nhãn % + tên, màu danh mục; danh sách danh mục (icon, tên, tiền, %, >) → bấm vào xem chi tiết các khoản của danh mục trong kỳ (bấm khoản → sửa).
- Báo cáo trong năm: cột T1…T12 (`src/charts/bars.js`), tab Chi/Thu/Tổng, tổng năm, danh sách Tháng 1…12.
- Toàn kì, danh mục trong năm, danh mục toàn kì; bảng toàn kì (Thu, Chi, Tổng, Số dư ban đầu, Tổng cuối).
- Thay đổi số dư theo năm: đường/điểm (`src/charts/line.js`) + danh sách tháng (`--₫` nếu chưa có).
- Tôn trọng "ngày bắt đầu tháng" và "tháng bắt đầu năm".
- ✅ Test với 20 khoản mẫu cố định: tổng các danh mục = tổng chi; % cộng ≈ 100% (sai số làm tròn ≤ 0,1); số liệu khớp tính tay.

## Mốc 4 — Ngân sách + Quản lý danh mục (4.4, 4.5) · v0.5.0
- Tab Ngân sách: thanh kỳ, khối Tổng ngân sách (thanh tiến độ, Còn lại, %, Ngân sách | Chi tiêu), từng danh mục; vượt 100% đổi màu cảnh báo, còn lại âm tô đỏ.
- Cài đặt ngân sách: ô tổng, ô từng danh mục (bàn phím máy tính, nút Hoàn thành), dòng "Tổng ngân sách theo hạng mục", công tắc "Bao gồm chi tiêu chưa đặt ngân sách" (có giải thích Bật/Tắt), nút Lưu. Ngân sách theo tháng, **mặc định kế thừa tháng trước**.
- Quản lý danh mục: 2 tab Chi/Thu, kéo thả `≡` đổi thứ tự (tự viết bằng pointer events, chạy được cảm ứng), nút + tạo mới (tên bắt buộc "Vui lòng nhập vào tên đề mục", lưới ≥ 16 biểu tượng, bảng màu 5×4, Lưu), sửa, xoá (chỉ khi không còn khoản, hoặc hỏi chuyển các khoản sang danh mục khác). Ô "Chỉnh sửa" ở màn Nhập vào mở màn này.
- ✅ Vượt ngân sách đổi màu; đổi thứ tự danh mục được lưu và áp ngay ở màn Nhập vào.

## Mốc 5 — Cài đặt + Tìm kiếm + Định kì + Nhiều sổ + Theme + Sao lưu (4.6, 4.7, 4.8) · v0.6.0
- Màn Khác đủ mục 4.6. **Chuyển 2 công tắc "Nhập liên tục" và "Bàn phím máy tính" từ màn Nhập vào sang Khác → Cài đặt cơ bản.**
- Số dư ban đầu, hiển thị số dư đầu kì, ngày bắt đầu tháng (1–28), tháng bắt đầu năm, số tiền trên Lịch, thứ bắt đầu lịch, thứ tự danh mục (thứ tự / dùng nhiều nhất), tab mở khi khởi động, loại nhập mặc định.
- Khoá PIN 4 số (lưu hash SHA-256 qua `crypto.subtle`), khoá khi mở app.
- Thông báo nhắc ghi chép hằng ngày (giờ chọn được) — chạy khi app mở, dùng `registration.showNotification`.
- Xoá tất cả dữ liệu: xác nhận 2 bước, gợi ý xuất sao lưu trước.
- Nhiều sổ: tạo/đổi tên/xoá/chuyển sổ nhanh; dữ liệu tách theo `bookId`.
- ≥ 6 theme (Monotone Black, Story Black, Long night, Simple Gray, Blue Wind, Carrot) qua `data-theme` + biến CSS, có xem trước ngay.
- Kiểu phân tách tiền (dấu chấm / phẩy / cách).
- Sao lưu: xuất `sothu-backup-YYYYMMDD.json` (+ nút Chia sẻ qua Web Share nếu có), khôi phục (chọn file, xem trước số bản ghi, xác nhận rồi mới ghi đè). File có `schemaVersion`; khôi phục file cũ phải chạy migration.
- Xuất CSV theo khoảng ngày (có BOM UTF-8 cho Excel).
- Tìm kiếm (4.7): "Tìm kiếm (Toàn thời gian)", tìm theo ghi chú/danh mục/số tiền, lọc kỳ, hộp tổng, kết quả nhóm theo ngày, xuất CSV; nối nút 🔍 ở Lịch.
- Chi phí cố định / thu nhập định kì (4.8): tạo mẫu lặp (tháng/tuần, ngày 29–31 lùi về cuối tháng), tự sinh khoản khi mở app, nhớ đã sinh để không trùng, sửa/xoá từng lần. Viết `src/lib/recurrence.js` + test.
- ✅ Test tự động: tạo dữ liệu mẫu → xuất JSON → xoá hết → nhập lại → hash tổng (sắp xếp ổn định) y hệt.

## Mốc 6 — Kế hoạch & nhắc việc (5.1) · v0.7.0
- Tab Kế hoạch: view Hôm nay | Sắp tới | Tất cả | Đã xong; tìm kiếm, lọc nhãn.
- Việc: tiêu đề, ghi chú, ngày, giờ, thời lượng, cả ngày, nhãn (gym, học, nộp báo cáo, ứng tuyển, khác; thêm được), ưu tiên, lặp lại (không / ngày / tuần chọn thứ / tháng / mỗi N ngày), nhắc trước (nhiều mốc), hoàn thành **từng lần** (`doneDates`).
- Danh sách nhóm theo ngày, nhãn đỏ "Quá hạn", chạm vòng tròn để xong, chạm để sửa; nút + nổi thêm nhanh với cú pháp đơn giản (`gym 18h`, `nộp báo cáo ngày mai 9h`) — parser riêng có test.
- Nhắc khi app mở: kiểm tra mỗi 30 giây và khi tab hiện lại → banner + `navigator.vibrate` + âm ngắn (Web Audio) + `registration.showNotification` nếu có quyền; khi mở app hiện "Bạn bỏ lỡ…".
- Mỗi việc: nút **Thêm vào Google Calendar** (link template, có `recur`) và **Tải .ics** (`src/lib/ics.js`: RRULE đúng kiểu lặp, VALARM đúng mốc nhắc, CRLF, TZID Asia/Ho_Chi_Minh, escape ký tự) + test.
- Nối vào Lịch: chấm trên ô ngày có việc, mục "Việc trong ngày" (chỗ đã chừa ở Mốc 2).
- ✅ Việc "gym" mỗi 2 ngày lúc 18:00, nhắc trước 30 phút → file .ics có `RRULE:FREQ=DAILY;INTERVAL=2` và `TRIGGER:-PT30M` (test tự động kiểm nội dung file).

## Mốc 7 — Mục tiêu, nhập nhanh, thống kê (5.2–5.4) · v0.8.0
- Màn "Hôm nay" (trang đầu tab Kế hoạch): việc hôm nay + quá hạn, tiến độ mục tiêu ngày, thu chi hôm nay.
- Mục tiêu ngày (mặc định 300.000₫, công thức chọn được), mục tiêu tháng (= ngày × số ngày, đã gom/còn thiếu, dự báo theo tốc độ hiện tại).
- Quỹ riêng: tên, số cần, hạn chót; nạp = tạo khoản chi danh mục "Tiết kiệm" có `fundId` (tạo danh mục này qua migration nếu chưa có); %, số ngày còn lại, gợi ý mỗi ngày cần gom.
- Giờ chốt ngày (mặc định 05:00, cài được): chỉ dùng để chọn sẵn ngày mặc định khi nhập.
- Nút **+ work** nhập nhanh và nút "+50k", "+100k" tuỳ chỉnh.
- Thống kê: trung bình thu theo thứ, ngày kiếm nhiều nhất, số ngày đạt mục tiêu trong tháng.
- ✅ Test: lúc 02:00 ngày 16 với giờ chốt 05:00 → ngày mặc định là ngày 15.

## Mốc 8 — Hoàn thiện · v1.0.0
- Hiệu năng với 5.000 khoản (tạo dữ liệu giả bằng script dev, không đưa vào bản build): Lịch/Báo cáo mở < 300 ms trên máy dev.
- Offline: build + preview, tắt mạng, mọi màn vẫn chạy.
- Khổ 360–430px, chạm ≥ 44px, chữ đủ tương phản (đọc được ngoài nắng), `aria-label` cho nút chỉ có icon.
- Nâng các action trong `.github/workflows/deploy.yml` lên bản mới hỗ trợ Node 24 (đang có cảnh báo Node 20 deprecated).
- Rà lại toàn bộ chuỗi tiếng Việt, xoá code chết.
- Việc **cần người dùng tự làm trên Android thật** (không tự làm được): ghi danh sách kiểm tra vào báo cáo cuối.

---

## Báo cáo cuối (tiếng Việt, ngắn gọn)
Sau khi push Mốc 8 (hoặc khi phải dừng), báo cho người dùng:
- Từng mốc: xong/chưa, version, đã kiểm tra gì và kết quả.
- Các chỗ phải tự quyết.
- Danh sách người dùng cần tự thử trên điện thoại (cài app, nhắc việc, .ics với Lịch điện thoại, sao lưu/khôi phục, PIN, thông báo).
