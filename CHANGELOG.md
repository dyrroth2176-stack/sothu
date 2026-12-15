# Nhật ký thay đổi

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
