# Hướng dẫn cho agent code (Antigravity, Claude…)

Đọc file này trước, sau đó đọc **`docs/KE_HOACH_APP.md`** (đặc tả đầy đủ, làm theo đúng thứ tự mốc).

## Trạng thái hiện tại
- **Mốc 0 — Khung PWA: XONG** (v0.1.0). Vite + vite-plugin-pwa, thanh 5 tab, Khác → Giới thiệu, tự cập nhật, deploy GitHub Pages bằng Actions.
- **Mốc 1 — Dữ liệu + Nhập vào: XONG** (v0.2.0). IndexedDB (`idb` + migration), danh mục mặc định, `money.js`/`dates.js`/`calc.js`, màn Nhập vào đầy đủ (hộp chọn ngày, bàn phím máy tính, lưới 4 cột, sửa/xóa có xác nhận, `data-dirty="true"`), test Vitest xanh.
- **Mốc 2 — Lịch: XONG** (v0.3.0). Thanh tháng + hộp chọn tháng, hộp tổng kỳ, lưới tháng (vuốt chuyển tháng, T2/CN, rút gọn tiền), danh sách theo ngày, bấm khoản sửa/xóa quay lại đúng tháng/ngày, truy vấn khoảng ngày qua index `[bookId, date]`.
- **Mốc 3 — Báo cáo: XONG** (v0.4.0). Hàng tháng/Hàng năm, Donut/Cột/Đường SVG tự vẽ (`src/charts/`), Toàn kì, Thay đổi số dư, chi tiết danh mục quay lại bằng `returnHash`, test 20 khoản mẫu cố định xanh.
- **Mốc 4 — Ngân sách + Quản lý danh mục: XONG** (v0.5.0). Tab Ngân sách (tiến độ, vượt 100% cảnh báo, kế thừa tháng trước, công tắc chưa đặt ngân sách), Quản lý danh mục (`#danhmuc`, kéo thả `≡` pointer events, 20 icon + 5×4 màu, xóa có chuyển khoản), nối ô "Chỉnh sửa" ở màn Nhập vào.
- **Mốc 5 — Cài đặt + Tìm kiếm + Định kì + Nhiều sổ + Theme + Sao lưu: XONG** (v0.6.0). Đủ mục 4.6–4.8, chuyển 2 công tắc sang Khác, khóa PIN SHA-256, 6 theme, nhiều sổ, sao lưu/khôi phục JSON + CSV BOM, tìm kiếm `#timkiem`, định kì `#dinhki` + `recurrence.js`.
- **Mốc 6 — Kế hoạch & nhắc việc: XONG** (v0.7.0). Tab Kế hoạch (`#kehoach`), lặp từng lần (`doneDates`), thêm nhanh NLP, nhắc việc 30s + bỏ lỡ, xuất `.ics` + Google Calendar, chấm việc & "Việc trong ngày" trên Lịch.
- **Mốc 7 — Mục tiêu, nhập nhanh, thống kê: XONG** (v0.8.0). Màn "Hôm nay" trên Kế hoạch (`+ work`, `+50k`, `+100k`), màn `#muctieu` (mục tiêu ngày/tháng, dự báo, quỹ riêng nạp tạo chi `"Tiết kiệm"` gắn `fundId`, thống kê theo thứ), migration `SCHEMA_VERSION` 1 → 2.
- **Mốc 8 — Hoàn thiện: XONG** (v1.0.0). Kiểm thử hiệu năng 5.000 khoản `< 300 ms`, tối ưu tương phản ngoài nắng & vùng chạm ≥ 44px, `aria-label` đầy đủ, xóa code thừa, nâng GitHub Actions hỗ trợ Node 24, kiểm tra bản build `vite preview` trên 360px–430px và precache offline.
- **Trạng thái:** Đã hoàn thành toàn bộ lộ trình Mốc 0 → Mốc 8 (v1.0.0). Sẵn sàng kiểm thử thực tế trên Android.

## Ảnh tham chiếu
Thư mục `reference/` (ảnh chụp app gốc) **không đưa lên GitHub** (repo công khai, có trong `.gitignore`). Người dùng tự chép vào `reference/` ở bản clone trên máy.

## Lệnh
```
npm install          # lần đầu
npm run dev          # chạy thử, mở http://localhost:5173
npm test             # Vitest
npm run build        # build ra dist/
node scripts/make-icons.mjs   # chỉ khi muốn vẽ lại icon
```
Deploy: push lên nhánh `main` → GitHub Actions tự build và đưa lên Pages (`.github/workflows/deploy.yml`).
Mỗi bản phát hành: **tăng `version` trong `package.json`** và ghi `CHANGELOG.md`. Số phiên bản hiện trong Khác → Giới thiệu và trong toast "Đã cập nhật phiên bản…".

## Quyết định đã chốt (bổ sung/giải thích cho đặc tả)
1. **Thanh tab:** 5 tab = Nhập vào, Lịch, Kế hoạch, Báo cáo, Ngân sách. "Khác" mở bằng nút ⋯ góc trên phải (route `#khac`). Đây là bản "Mặc định chốt" ở mục 3 của đặc tả.
2. **Cập nhật:** dùng `registerType: 'prompt'` (KHÔNG phải `autoUpdate` như đặc tả ghi), vì `autoUpdate` sẽ tự tải lại trang giữa lúc người dùng đang nhập. Logic nằm ở `src/lib/update.js`:
   - Bản mới được áp dụng khi vừa mở app (< 4 giây) hoặc khi app bị ẩn ≥ 1 giây, và chỉ khi không có form đang nhập dở.
   - **Màn hình nào có form nhập dở phải đặt `data-dirty="true"` lên phần tử gốc** để chặn việc tự tải lại. Ô input đang được focus cũng chặn.
   - `index.html` có script nhỏ tự tải lại một lần nếu file JS/CSS không tải được (lưới an toàn khi đổi bản).
3. **Base path:** Vite dùng `BASE_PATH` (workflow truyền `/<tên-repo>/`). Đường dẫn trong code phải tương đối hoặc dùng `import.meta.env.BASE_URL`, không viết cứng `/`.
4. **Giờ chốt ngày (05:00):** giao dịch chỉ lưu `date`, không lưu giờ. Giờ chốt chỉ dùng để chọn sẵn ngày mặc định khi nhập (nhập lúc 02:00 → ngày hôm trước).
5. **Mục tiêu ngày:** cho chọn trong cài đặt, mặc định = chỉ tính thu danh mục `work`.
6. **Quỹ riêng:** nạp quỹ = tạo một khoản chi danh mục "Tiết kiệm" có liên kết `fundId`.
7. **Khoản định kỳ vào ngày 29–31:** tháng ngắn hơn thì lùi về ngày cuối tháng.
8. **Ngày bắt đầu tháng ≠ 1:** mọi chỗ tính kỳ (ngân sách, báo cáo, lịch) phải đi qua một hàm chung trong `src/lib/dates.js`.
9. **Việc (tasks)** dùng chung cho mọi sổ (không có `bookId`).
10. **Quay lại đúng ngữ cảnh sau khi sửa/xóa:** route `#nhap?edit=<id>&returnTo=lich&ym=YYYY-MM&date=YYYY-MM-DD` tự đưa người dùng về lại `#lich` đúng tháng và ngày đang xem; các màn sau (Báo cáo, Tìm kiếm) có thể mở rộng `returnTo` tương tự.
11. **Rút gọn số tiền trên ô lịch (`formatCompactMoney`):** cắt 1 chữ số thập phân (không làm tròn lên) để khớp quy ước `1.250.000 → 1,2tr`, `500.000.000 → 500tr`, `45.000 → 45k`.

## Bẫy đã gặp / cần nhớ
- **Không ghi `package.json` bằng PowerShell `Set-Content -Encoding utf8`** (Windows PowerShell 5.1 thêm BOM → build lỗi). `vite.config.js` đã tự bỏ BOM, nhưng npm có thể vẫn lỗi.
- **Thông báo trên Android:** dùng `registration.showNotification()`; `new Notification()` không chạy trên Chrome Android.
- **File .ics:** app Google Calendar trên Android không mở được .ics (Lịch Samsung thì được). Link mẫu Google Calendar không đặt được mốc nhắc trước. Phải giữ cả hai nút.
- **Xuất CSV:** thêm BOM UTF-8 (`﻿`) để Excel hiện đúng tiếng Việt.
- **Ngày:** không dùng `toISOString()` để lấy `YYYY-MM-DD` (lệch múi giờ). Tiền lưu số nguyên đồng.

## Quy tắc
Xem mục 9 của đặc tả. Tóm tắt: chuỗi giao diện tiếng Việt đặt trong `src/lib/strings.js`; không gọi server ngoài; mọi thao tác xóa phải xác nhận; mỗi mốc một commit tiếng Việt, kèm CHANGELOG và tăng phiên bản; viết test Vitest cho `money`, `dates`, `calc`, `recurrence`, migration.

## Cấu trúc hiện có
```
index.html               khung HTML, topbar + #screen + tabbar + toast
vite.config.js           PWA manifest, BASE_PATH, __APP_VERSION__
src/main.js              khởi động DB, map route → màn hình
src/router.js            hash router (#nhap, #lich, #kehoach, #baocao, #ngansach, #khac; hỗ trợ query ?edit=)
src/lib/db.js            IndexedDB (idb), schemaVersion + migration, 9 store, CRUD + danh mục mặc định
src/lib/money.js         định dạng & phân tích tiền (123.456₫)
src/lib/dates.js         xử lý/định dạng ngày giờ địa phương, giờ chốt 05:00, kỳ tháng
src/lib/calc.js          tính biểu thức cho bàn phím máy tính
src/lib/reports.js       tổng hợp số liệu báo cáo (danh mục, 12 tháng, toàn kì, số dư)
src/lib/budgets.js       tính tiến độ ngân sách, vượt 100%, bao gồm chi chưa đặt
src/lib/recurrence.js    tính ngày đến hạn cho khoản định kì (29–31 lùi cuối tháng)
src/lib/backup.js        xuất/khôi phục JSON, hash ổn định, xuất CSV có BOM UTF-8
src/lib/pin.js           băm/kiểm tra PIN 4 số bằng SHA-256
src/lib/theme.js         6 theme qua data-theme + theme-color
src/lib/notify.js        nhắc ghi chép hàng ngày (registration.showNotification)
src/lib/tasks.js         lặp công việc, doneDates, parser thêm nhanh, nhắc việc
src/lib/ics.js           xuất file .ics (RRULE, VALARM, CRLF, TZID) & link Google Calendar
src/lib/taskReminders.js hẹn giờ 30s nhắc việc khi app mở + banner bỏ lỡ
src/lib/goals.js         tính mục tiêu ngày/tháng, dự báo, quỹ riêng, thống kê theo thứ
src/lib/strings.js       chuỗi tiếng Việt
src/lib/update.js        cơ chế cập nhật
src/charts/              donut.js, bars.js, line.js (SVG thuần)
src/ui/tabbar.js, toast.js, icons.js, modal.js, datepicker.js, monthpicker.js, calc.js, pinlock.js
src/screens/nhap.js      Nhập vào (form, bàn phím máy tính, sửa/xóa, các khoản gần đây)
src/screens/lich.js      Lịch (thanh tháng, hộp tổng, lưới tháng vuốt chuyển, danh sách ngày + việc)
src/screens/kehoach.js   Kế hoạch & nhắc việc + thẻ Hôm nay (+ work, +50k, +100k)
src/screens/muctieu.js   Mục tiêu tiết kiệm, quỹ riêng, thống kê bổ sung
src/screens/baocao.js    Báo cáo (Hàng tháng, Hàng năm, Trong năm, Toàn kì, Số dư)
src/screens/ngansach.js  Ngân sách và Cài đặt ngân sách
src/screens/danhmuc.js   Quản lý danh mục (kéo thả, tạo/sửa/xóa chuyển khoản)
src/screens/timkiem.js   Tìm kiếm giao dịch + xuất CSV
src/screens/dinhki.js    Chi phí cố định & thu nhập định kì
src/screens/khac.js      Khác (Nhiều sổ, Cài đặt cơ bản, 6 Theme, Báo cáo, Sao lưu/CSV, Giới thiệu)
src/styles/theme.css     6 chủ đề màu qua data-theme
src/styles/base.css
src/styles/nhap.css, lich.css, baocao.css, ngansach.css, danhmuc.css, khac.css, kehoach.css, muctieu.css
tests/                   test Vitest: money, dates, calc, db.migration, reports, budgets, recurrence, backup, tasks.ics, goals, perf
scripts/make-icons.mjs   vẽ icon PNG không cần thư viện
scripts/seed-5000.mjs    script dev sinh 5.000 khoản mẫu đo hiệu năng (không đưa vào dist/)
```
