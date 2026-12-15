# KẾ HOẠCH & ĐẶC TẢ: App Sổ thu chi + Kế hoạch (tên tạm: **SoThu**)

> Tài liệu bàn giao cho agent code. Đọc hết trước khi viết dòng code đầu tiên.
> Ảnh tham chiếu giao diện app gốc (MoneyNote, tiếng Việt) nằm ở thư mục `reference/` (61 ảnh chụp màn hình, đặt tên theo giờ chụp).

---

## 1. Mục tiêu và ràng buộc

**Người dùng:** sinh viên, chạy xe ban đêm, muốn ghi thu chi nhanh, theo dõi mục tiêu tiết kiệm và lên kế hoạch công việc. Không có tiền, không muốn dùng app phức tạp.

**Yêu cầu bắt buộc**
1. Cài được lên điện thoại Android (Chrome), icon trên màn hình chính, mở như app.
2. **Mỗi lần sửa/cập nhật không phải cài lại.** Người dùng chỉ mở app là có bản mới.
3. Chi phí **0 đồng**: không quảng cáo, không Premium, không bị khóa tính năng.
4. Tính năng bám sát app gốc (mục 4).
5. Có thêm **lịch kế hoạch + nhắc việc** như Calendar (mục 5).
6. Dữ liệu của người dùng không bao giờ bị mất khi cập nhật app.
7. Giao diện tiếng Việt, tiền tệ ₫, dùng một tay được trên điện thoại.

**Ngoài phạm vi:** tài khoản/đăng nhập, đồng bộ nhiều thiết bị, nhiều tiền tệ, quảng cáo, thanh toán.

---

## 2. Kiến trúc (đã chốt, đừng đổi nếu không có lý do)

**PWA (Progressive Web App)**, chạy offline, host miễn phí.

| Hạng mục | Chọn | Lý do |
|---|---|---|
| Ngôn ngữ | JavaScript (ES modules), không framework nặng | Người dùng chỉ biết HTML/CSS/JS qua AI; dễ đọc, dễ sửa |
| Build | Vite | Nhẹ, nhanh |
| PWA | `vite-plugin-pwa` (workbox, `registerType: 'autoUpdate'`) | Tự cập nhật, cài được |
| Lưu dữ liệu | IndexedDB qua thư viện `idb` | Đủ lớn, bền; không dùng localStorage cho dữ liệu chính |
| Biểu đồ | Tự vẽ bằng SVG (donut, cột, đường) | Không phụ thuộc thư viện, nhẹ |
| UI | CSS thuần + CSS variables cho theme | Đổi theme dễ |
| Host | GitHub Pages (hoặc Cloudflare Pages) | Miễn phí, deploy bằng `git push` |
| Triển khai | GitHub Actions build rồi deploy | Push là có bản mới |

**Cơ chế "cập nhật không cài lại"**
- Service worker dùng `skipWaiting` + `clientsClaim`.
- Khi mở app, nếu có bản mới: tải ngầm, hiện toast "Đã cập nhật phiên bản x.y.z" và tự tải lại ở lần mở kế tiếp (không tải lại giữa lúc người dùng đang nhập).
- Hiện số phiên bản trong Khác → Giới thiệu.
- Dữ liệu nằm trong IndexedDB nên không bị ảnh hưởng khi cập nhật. Có **migration theo `schemaVersion`** (mục 6).

**Nhắc việc (giới hạn thật của web, phải tôn trọng)**
- PWA **không** tự đặt báo thức khi app đã đóng hẳn (không có server đẩy thông báo).
- Giải pháp 3 lớp:
  1. **Khi app đang mở:** banner + rung + âm báo + (nếu được cấp quyền) Notification khi đến giờ.
  2. **Đưa vào Lịch điện thoại:** nút "Thêm vào Google Calendar" (mở link template `https://calendar.google.com/calendar/render?action=TEMPLATE&text=...&dates=...&details=...&recur=...`) và nút "Tải file .ics". Lịch Android sẽ báo chuông thật dù app đóng. Đây là cách nhắc đáng tin nhất.
  3. **Giai đoạn sau (tuỳ chọn):** Web Push qua Cloudflare Worker cron miễn phí. Chỉ làm khi người dùng yêu cầu.

---

## 3. Điều hướng

Thanh tab dưới cùng, 5 tab (giống app gốc, thêm 1):

1. **Nhập vào** (✏️)
2. **Lịch** (📅) — lịch tháng, hiện cả thu chi và công việc
3. **Kế hoạch** (✅) — *tab mới*
4. **Báo cáo** (📊)
5. **Khác** (⋯) — ngân sách, mục tiêu, cài đặt, sao lưu

> App gốc có tab "Ngân sách" riêng; ở đây Ngân sách chuyển vào **Khác → Ngân sách** nếu thiếu chỗ, hoặc thay tab Kế hoạch bằng tab Ngân sách tùy kích thước màn hình. **Mặc định chốt:** 5 tab = Nhập vào, Lịch, Kế hoạch, Báo cáo, Ngân sách; còn Khác mở bằng nút ⋯ ở góc trên phải mọi màn hình.

---

## 4. Tính năng bám sát app gốc (theo từng màn hình)

### 4.1 Nhập vào
(ảnh tham chiếu: nhóm ảnh 104949–105026, 105107–105131)
- Hai tab con: **Chi tiêu** | **Thu nhập**. Tab mặc định theo cài đặt "Loại nhập mặc định".
- Dòng **Ngày**: nút `<` `>` lùi/tiến 1 ngày; giữa là ngày dạng `15/12/2026 (Thứ 3)`; bấm vào mở **hộp chọn ngày** (lưới tháng, đổi tháng/năm, chuyển sang kiểu gõ tay `dd/mm/yyyy`, nút HỦY/OK).
- Dòng **Ghi chú**: ô văn bản, placeholder "Thêm ghi chú". Gợi ý lại ghi chú đã dùng (autocomplete từ lịch sử).
- Dòng **Tiền chi / Tiền thu**: ô số lớn, đơn vị `₫`, tự chèn dấu phân tách hàng nghìn khi gõ.
- **Bàn phím máy tính** (bật/tắt trong cài đặt): hàng số 7-8-9, ÷, AC / 4-5-6, ×, Del / 1-2-3, −, OK / 0, 00, +. Tính được biểu thức rồi điền kết quả.
- **Danh mục**: lưới 4 cột, mỗi ô có icon màu + tên (cắt "…" nếu dài). Ô cuối là **Chỉnh sửa** mở màn quản lý danh mục. Ô đang chọn có viền sáng.
- Nút lớn dưới: **Nhập khoản Tiền chi** / **Nhập khoản Tiền thu**. Bị mờ khi số tiền = 0 hoặc chưa chọn danh mục.
- **Chế độ nhập liên tục**: sau khi lưu, giữ nguyên màn để nhập tiếp (không đổi sang Lịch); nếu tắt thì lưu xong hiện toast "Đã lưu" và xóa form.
- Sửa/xóa một khoản: bấm vào khoản trong Lịch hoặc báo cáo → mở lại form ở chế độ sửa, có nút Xóa (hỏi xác nhận).

### 4.2 Lịch
(ảnh: 105114–105148)
- Thanh tháng: `<` `12/2026 (01/12 - 31/12)` `>` + biểu tượng lịch mở **hộp chọn tháng** (năm ở trên với mũi tên, lưới 12 tháng 3×4, BỎ QUA/OK).
- Lưới tháng, tiêu đề T2…CN (T7 xanh, CN đỏ cam). Thứ bắt đầu tuần theo cài đặt (mặc định Thứ hai). Ngày ngoài tháng làm mờ.
- Mỗi ô ngày hiện tổng tiền theo cài đặt "Số tiền trên Lịch" (Thu nhập và Chi phí / chỉ Thu / chỉ Chi). Số quá dài thì rút gọn (`500tr`, `1,2tr`).
- Hộp tổng: **Thu nhập | Chi tiêu | Tổng** của tháng đang xem.
- Dưới lưới: danh sách theo ngày được chọn (hoặc ngày hôm nay): tiêu đề `15/12 (Thứ 3)` + tổng ngày, mỗi dòng gồm icon danh mục, tên danh mục, ghi chú (nếu có), số tiền (xanh dương = thu, trắng/cam = chi).
- **Khác app gốc:** ô ngày có thêm chấm nhỏ nếu có việc trong kế hoạch; chọn ngày thì dưới danh sách thu chi có mục "Việc trong ngày".
- Nút tìm kiếm 🔍 góc trên phải mở màn **Tìm kiếm** (4.7).

### 4.3 Báo cáo
(ảnh: 105148–105223, 105406–105439)
- Hai tab: **Hàng tháng** | **Hàng năm**. Thanh chọn kỳ giống Lịch.
- Hộp tóm tắt: Chi tiêu (đỏ cam, dấu −) | Thu nhập (xanh dương, dấu +); dòng dưới **Thu chi** = thu − chi.
- Tab con **Chi tiêu | Thu nhập**: biểu đồ **donut** theo danh mục, nhãn `%` + tên, màu đúng màu danh mục.
- Danh sách danh mục: icon, tên, số tiền, `%`, mũi tên `>`. Bấm vào xem chi tiết các khoản của danh mục đó trong kỳ (có tiêu đề là tên danh mục).
- Báo cáo **trong năm**: cột theo T1…T12 (tab Chi tiêu | Thu nhập | Tổng), tổng năm, danh sách Tháng 1…12 kèm số tiền.
- Báo cáo **danh mục trong năm**, **toàn kì**, **danh mục toàn kì**: các biến thể trên theo phạm vi tương ứng (toàn kì = từ khoản đầu tiên tới nay).
- Báo cáo **toàn kì** (bảng): Thu nhập, Chi tiêu, Tổng, Số dư ban đầu, Tổng cuối.
- Báo cáo **thay đổi số dư** theo năm: biểu đồ điểm/đường theo tháng + danh sách tháng (`--₫` nếu chưa có dữ liệu).
- Mọi báo cáo truy cập được từ **Khác** (giống app gốc) lẫn từ tab Báo cáo.

### 4.4 Ngân sách
(ảnh: 105238–105258, 105309–105320)
- Thanh kỳ theo tháng (như Lịch). Nút bộ lọc/chỉnh ở góc trên phải mở **Cài đặt ngân sách**.
- Khối **Tổng ngân sách**: thanh tiến độ, `Còn lại: …`, `%`, `Ngân sách: Chưa đặt | Chi tiêu: …`. Còn lại âm thì tô đỏ.
- Mỗi danh mục: icon, tên, thanh tiến độ, `Chưa đặt` hoặc số ngân sách, còn lại, `%`. Vượt 100% đổi màu cảnh báo.
- **Cài đặt ngân sách**: ô Tổng ngân sách; ô cho từng danh mục (dùng bàn phím máy tính, nút **Hoàn thành**); dòng "Tổng ngân sách theo hạng mục: …"; công tắc **Bao gồm chi tiêu chưa đặt ngân sách** (giải thích Bật/Tắt như app gốc); nút **Lưu**.
- Ngân sách đặt theo tháng, mặc định kế thừa tháng trước.

### 4.5 Danh mục
(ảnh: 105000–105026)
- **Thêm danh mục** có hai tab Chi tiêu | Thu nhập. Danh sách có tay nắm `≡` kéo thả đổi thứ tự. Nút `+` góc trên tạo mới.
- **Tạo mới**: Tên (bắt buộc, "Vui lòng nhập vào tên đề mục"), lưới **Biểu tượng** (≥ 16 biểu tượng), bảng **Màu sắc** 5×4, nút **Lưu**.
- Sửa/xóa danh mục: xóa chỉ cho phép nếu không còn khoản liên quan, hoặc hỏi chuyển các khoản sang danh mục khác.
- Danh mục mặc định, thứ tự y hệt app gốc.
  - Chi tiêu: Ăn uống, Chi tiêu hàng ngày, Quần áo, Mỹ phẩm, Phí giao lưu, Y tế, Giáo dục, Tiền điện, Đi lại, Phí liên lạc, Tiền nhà.
  - Thu nhập: **work** (đổi tên từ "Tiền lương", theo cách người dùng gọi việc chạy xe), Tiền phụ cấp, Tiền thưởng, Thu nhập phụ, Đầu tư, Thu nhập tạm thời.

### 4.6 Khác (menu cài đặt)
(ảnh: 105309–105339)
- **Cài đặt cơ bản**
  - Chi phí cố định và thu nhập định kì (4.8)
  - Thêm danh mục
  - Thiết lập số dư ban đầu
  - Hiển thị số dư đầu kì trên báo cáo (công tắc)
  - Chế độ hỗ trợ nhập liên tục (công tắc)
  - Bàn phím như máy tính (công tắc)
  - Ngày bắt đầu của tháng (1–28), Tháng bắt đầu của năm (1–12)
  - Số tiền trên Lịch (Thu nhập và Chi phí / Chỉ thu / Chỉ chi)
  - Thứ bắt đầu của lịch (Thứ hai / Chủ nhật…)
  - Thứ tự hiển thị của danh mục (Thứ tự danh mục / Dùng nhiều nhất)
  - Tab mở khi khởi động
  - Loại nhập mặc định (Chi tiêu / Thu nhập)
  - Khóa mật mã (PIN 4 số, khóa khi mở app)
  - Thông báo (nhắc ghi chép hàng ngày, giờ chọn được)
  - Xóa tất cả dữ liệu (xác nhận 2 bước, gợi ý xuất sao lưu trước)
- **Sổ kế toán / tài khoản:** hỗ trợ **nhiều sổ** (ví dụ "Cá nhân", "Chạy xe"), chuyển sổ nhanh; mỗi sổ có dữ liệu riêng. Miễn phí (app gốc khóa Premium).
- **Thay đổi màu chủ đề:** chọn ≥ 6 theme có xem trước ngay: Monotone Black (mặc định, tối), Story Black, Long night (tối xanh), Simple Gray, Blue Wind, Carrot. Màu áp vào thanh tiêu đề, tab đang chọn, nút chính, viền danh mục đang chọn.
- Các báo cáo (4.3), **Thay đổi tiền tệ** (cố định ₫ định dạng `123.456.789₫`, nhưng cho đổi kiểu phân tách).
- **Sao lưu dữ liệu:** *Xuất dữ liệu sao lưu* (tải file `.json` đặt tên `sothu-backup-YYYYMMDD.json`, hoặc nút Chia sẻ qua Web Share nếu có) và *Khôi phục dữ liệu sao lưu* (chọn file, xem trước số bản ghi, xác nhận rồi mới ghi đè).
- **Xuất Excel/CSV:** xuất mọi khoản theo khoảng ngày (miễn phí, app gốc khóa Premium).
- **Giới thiệu:** số phiên bản, nút "Kiểm tra cập nhật".

### 4.7 Tìm kiếm
(ảnh: 105226–105238)
- Tiêu đề `Tìm kiếm (Toàn thời gian)`; ô tìm theo ghi chú/danh mục/số tiền; nút lọc kỳ (Toàn thời gian / năm); nút xuất (tải CSV).
- Hộp tổng Thu nhập | Chi tiêu | Tổng của kết quả; danh sách kết quả nhóm theo ngày.

### 4.8 Chi phí cố định và thu nhập định kì
- Tạo mẫu lặp: tên, loại (chi/thu), số tiền, danh mục, ngày trong tháng (hoặc hằng tuần), ngày bắt đầu/kết thúc.
- Tự sinh khoản vào ngày đến hạn khi mở app (ghi nhớ đã sinh để không trùng). Cho sửa/xóa từng lần.

---

## 5. Tính năng mới của riêng người dùng

### 5.1 Kế hoạch (tab mới)
**Các view:** Hôm nay | Sắp tới | Tất cả | Đã xong. Có ô tìm kiếm và lọc theo nhãn.

**Việc (task):** tiêu đề, ghi chú, ngày, giờ bắt đầu (tuỳ chọn), thời lượng (tuỳ chọn), cả ngày (công tắc), nhãn (gym, học, nộp báo cáo, ứng tuyển, khác; tự thêm được), ưu tiên (thấp/thường/cao), lặp lại, nhắc trước, trạng thái xong.

**Lặp lại:** không / hằng ngày / hằng tuần (chọn thứ: ví dụ gym cách ngày = "mỗi 2 ngày") / hằng tháng / tuỳ chọn "mỗi N ngày". Hoàn thành **từng lần** (lưu `doneDates`), không đánh dấu cả chuỗi.

**Nhắc trước:** không / đúng giờ / 10 phút / 30 phút / 1 giờ / 1 ngày; chọn nhiều mốc.

**Hiển thị**
- Danh sách nhóm theo ngày; việc quá hạn có nhãn đỏ "Quá hạn"; vuốt hoặc chạm vòng tròn để hoàn thành; chạm vào để sửa.
- Nút `+` nổi để thêm nhanh (nhập một dòng, hiểu cú pháp tự nhiên đơn giản: `gym 18h`, `nộp báo cáo ngày mai 9h`).
- Trong tab **Lịch**: chấm trên ngày có việc; chọn ngày thì thấy việc trong ngày.
- **Màn "Hôm nay"** (trang đầu của tab): việc hôm nay + quá hạn + mục tiêu tiền hôm nay (5.2) + thu chi hôm nay.

**Nhắc việc (đúng giới hạn ở mục 2)**
1. Bộ hẹn giờ chạy khi app mở (kiểm tra mỗi 30 giây và khi tab được hiện lại): hiện banner trên cùng, rung (`navigator.vibrate`), phát âm báo ngắn; nếu đã cấp quyền thì dùng `Notification`/`registration.showNotification`.
2. Mỗi việc có nút **Thêm vào Google Calendar** và **Tải .ics** (có `VALARM` đúng mốc nhắc, `RRULE` đúng kiểu lặp) để điện thoại tự báo chuông khi app đóng.
3. Khi mở app: nếu có việc đã đến giờ mà chưa báo (do app đóng) thì hiện danh sách "Bạn bỏ lỡ…".

### 5.2 Mục tiêu tiết kiệm
- **Mục tiêu theo ngày:** mặc định 300.000₫/ngày; hiện thanh tiến độ "Hôm nay: 180k / 300k" tính từ tổng thu danh mục work trừ chi trong ngày (công thức chọn được: thu, hoặc thu − chi).
- **Mục tiêu theo tháng:** tự = mục tiêu ngày × số ngày; hiện đã gom/còn thiếu và dự báo "với tốc độ hiện tại đạt …".
- **Quỹ riêng:** tạo quỹ (ví dụ "Học phí HK I"), số tiền cần, hạn chót; nạp thêm bằng một khoản chuyển; hiện % và số ngày còn lại, gợi ý mỗi ngày cần gom bao nhiêu.
- Tính theo "ngày làm việc" có thể kéo qua đêm (ca 22h–4h): thêm tuỳ chọn **giờ chốt ngày** (mặc định 05:00) để khoản ghi lúc 2h sáng vẫn thuộc ngày hôm trước.

### 5.3 Nhập thu nhanh
- Trên màn Hôm nay có nút **+ work** (ghi nhanh số tiền vào danh mục work, ngày hiện tại theo giờ chốt ngày). Nhập số rồi bấm xong 1 lần.
- Nút thêm nhanh "+50k", "+100k" tuỳ chỉnh.

### 5.4 Thống kê bổ sung (làm sau cùng)
- Trung bình thu theo thứ trong tuần, ngày kiếm nhiều nhất, số ngày đạt mục tiêu trong tháng.
- Mục theo dõi ứng tuyển part-time (nơi nộp, ngày, trạng thái): có thể thực hiện bằng nhãn trong Kế hoạch trước.

---

## 6. Mô hình dữ liệu (IndexedDB, DB `sothu`)

`schemaVersion` lưu trong store `meta`. Mỗi lần đổi cấu trúc phải thêm một hàm migration, **không bao giờ xóa dữ liệu cũ**.

```
meta        { key, value }                         // schemaVersion, activeBookId, lastSeenVersion
books       { id, name, createdAt, order }          // sổ
categories  { id, bookId, kind:'out'|'in', name, icon, color, order, archived }
transactions{ id, bookId, kind, date:'YYYY-MM-DD', amount:int(đồng), catId, note, createdAt, updatedAt, recurringId? }
budgets     { id, bookId, month:'YYYY-MM', catId|'total', amount }
recurring   { id, bookId, kind, amount, catId, note, rule:{freq,day|weekdays,interval}, start, end, lastGenerated }
tasks       { id, title, notes, date, time?, durationMin?, allDay, labels[], priority, repeat:{freq,interval,weekdays?,until?}, remindBefore:[min], doneDates:['YYYY-MM-DD'], createdAt, updatedAt }
funds       { id, bookId, name, target, deadline?, contributions:[{date,amount,note}] }
settings    { key, value }                          // theme, firstDayOfWeek, calendarAmount, dayCutoff, dailyGoal, pin(hash), ...
```
- Tiền lưu **số nguyên đồng**, không dùng số thực.
- `id` = `crypto.randomUUID()`.
- Ngày lưu dạng chuỗi `YYYY-MM-DD` theo giờ địa phương (múi giờ Asia/Ho_Chi_Minh), **không** dùng `toISOString()` để lấy ngày (sẽ lệch ngày).

---

## 7. Cấu trúc thư mục đề xuất

```
sothu/
├─ reference/                 # 61 ảnh app gốc + README ngắn mô tả từng ảnh (nếu có)
├─ docs/KE_HOACH_APP.md       # tài liệu này
├─ public/icons/              # icon PWA 192, 512, maskable
├─ src/
│  ├─ main.js                 # khởi động, router, đăng ký SW
│  ├─ db.js                   # mở IndexedDB, migration, CRUD
│  ├─ store.js                # state + sự kiện thay đổi
│  ├─ router.js               # điều hướng tab (hash: #nhap, #lich, #kehoach…)
│  ├─ ui/                     # components: tabbar, datepicker, monthpicker, calc, modal, toast
│  ├─ screens/                # nhap.js, lich.js, kehoach.js, baocao.js, ngansach.js, khac.js, timkiem.js
│  ├─ charts/                 # donut.js, bars.js, line.js (SVG)
│  ├─ lib/                    # money.js, dates.js, recurrence.js, ics.js, calc.js, backup.js
│  └─ styles/                 # theme.css, base.css, theo màn hình
├─ index.html
├─ vite.config.js
├─ package.json
└─ .github/workflows/deploy.yml
```

---

## 8. Lộ trình (làm đúng thứ tự, mỗi mốc có tiêu chí nghiệm thu)

**Mốc 0 — Khung PWA**
- Vite + vite-plugin-pwa, manifest tiếng Việt (`name: "Sổ Thu"`, `display: standalone`, theme tối), icon, tab bar rỗng.
- Deploy GitHub Pages bằng Actions.
- ✅ Nghiệm thu: mở link bằng Chrome Android → "Thêm vào màn hình chính" → mở như app; sửa chữ trên tiêu đề, `git push`, mở lại app thấy chữ mới mà không cài lại.

**Mốc 1 — Dữ liệu + Nhập vào**
- `db.js`, danh mục mặc định, form nhập đầy đủ (date picker, bàn phím máy tính, lưới danh mục, lưu/sửa/xóa).
- ✅ Nhập 3 khoản, tắt app, mở lại vẫn còn; tính `1.250.000 + 50.000` bằng bàn phím máy tính ra 1.300.000.

**Mốc 2 — Lịch**
- Lưới tháng, số tiền trong ô, hộp tổng, danh sách theo ngày, month picker, sửa/xóa từ danh sách.
- ✅ Khớp bố cục ảnh 105114–105148; chuyển tháng mượt; ngày 31/12 và 01/01 đúng.

**Mốc 3 — Báo cáo**
- Donut, danh sách danh mục, tab Hàng tháng/Hàng năm, báo cáo trong năm, toàn kì, thay đổi số dư.
- ✅ Tổng các danh mục = tổng chi; % cộng ≈ 100%; số liệu khớp bảng tính tay với 20 khoản mẫu.

**Mốc 4 — Ngân sách + Quản lý danh mục**
- Thanh tiến độ, cài đặt ngân sách, công tắc "Bao gồm chi tiêu chưa đặt", kéo thả danh mục, tạo/sửa danh mục (icon + màu).
- ✅ Vượt ngân sách đổi màu cảnh báo; đổi thứ tự danh mục lưu và áp ở màn Nhập vào.

**Mốc 5 — Cài đặt + Sao lưu + Theme**
- Toàn bộ mục ở 4.6, tìm kiếm 4.7, định kì 4.8, nhiều sổ, ≥ 6 theme, xuất/nhập JSON, xuất CSV, khóa PIN.
- ✅ Xuất file → xóa hết dữ liệu → nhập lại → số liệu y hệt (so bằng hash tổng).

**Mốc 6 — Kế hoạch & nhắc việc**
- Tab Kế hoạch, lặp lại, banner nhắc khi mở, `.ics` + Google Calendar, chấm việc trên Lịch.
- ✅ Tạo việc "gym" lặp cách ngày lúc 18:00, tải `.ics`, mở bằng Lịch điện thoại thấy chuỗi lặp và chuông báo trước 30 phút.

**Mốc 7 — Mục tiêu, nhập nhanh, thống kê**
- Mục 5.2–5.4, màn "Hôm nay".
- ✅ Ghi khoản lúc 02:00 sáng tính vào ngày hôm trước (giờ chốt 05:00).

**Mốc 8 — Hoàn thiện**
- Kiểm tra trên Android thật (Chrome), chế độ offline, 360–430px, đọc rõ khi ngoài nắng, hiệu năng với 5.000 khoản, truy cập (cỡ chữ, chạm ≥ 44px).

---

## 9. Quy tắc cho agent code

- **Tiếng Việt** cho mọi chuỗi giao diện. Đặt hết chuỗi trong `src/lib/strings.js` để dễ sửa.
- Không thêm thư viện lớn nếu không cần; mỗi thư viện mới phải nói rõ lý do.
- Không bao giờ lưu dữ liệu người dùng ở nơi nào ngoài thiết bị. Không có analytics, không gọi server ngoài (trừ liên kết mở Google Calendar do người dùng bấm).
- Mọi thao tác xóa phải xác nhận; thao tác "Xóa tất cả dữ liệu" phải xác nhận hai bước.
- Số tiền, ngày: chỉ dùng hàm trong `lib/money.js`, `lib/dates.js` (một chỗ duy nhất định dạng).
- Viết test cho `recurrence.js`, `calc.js`, `money.js`, `dates.js`, migration (Vitest).
- Mỗi mốc: commit riêng, mô tả ngắn bằng tiếng Việt; cập nhật `CHANGELOG.md`; tăng số phiên bản.
- Khi chưa chắc về một chi tiết giao diện, mở ảnh trong `reference/` thay vì đoán.
- Báo cáo lại cuối mỗi mốc: đã làm gì, đã kiểm tra gì, còn gì chưa chắc.

---

## 10. Câu hỏi còn mở (hỏi người dùng khi cần, đừng tự quyết)

1. Có tài khoản GitHub chưa? (cần để host miễn phí và deploy). Nếu chưa, dùng Cloudflare Pages hoặc Netlify kéo thả thư mục build.
2. Tên app cuối cùng? (tạm "SoThu")
3. Mục tiêu hằng ngày tính theo **thu** hay **thu − chi**?
4. Có cần Web Push nhắc việc thật khi đóng app ở giai đoạn sau không? (cần Cloudflare Worker, vẫn miễn phí nhưng phức tạp hơn)
