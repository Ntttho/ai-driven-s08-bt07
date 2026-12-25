# Spec: Tìm kiếm và lọc danh sách việc cho GET /tasks

Ngày: 2026-12-25 · Người viết: Agent (Antigravity) · Người duyệt: Ntttho · Trạng thái: Đã duyệt
Yêu cầu gốc của chị Linh: "Hà cần tìm kiếm và lọc danh sách việc trên app. Thêm tìm kiếm và lọc cho GET /tasks."

## User story
Là Hà (phát triển app di động) và chị Linh (quản lý nhóm), mình muốn tìm kiếm theo tên việc và lọc danh sách việc theo người phụ trách, trạng thái và khoảng ngày hạn trên `GET /tasks`, để hiển thị màn hình "Việc của nhóm" trên app và xem nhanh việc theo tuần trong buổi họp sáng thứ Hai.

## Quy tắc tham số và hành vi

Endpoint `GET /tasks` chỉ chấp nhận 5 tham số truy vấn sau (mọi tham số khác trả HTTP 400 với mã lỗi `INVALID_QUERY`):

| Tham số | Kiểu / Định dạng | Hành vi | Khi sai định dạng |
|---|---|---|---|
| `q` | Chuỗi tùy ý | Tìm một phần trong `title`, không phân biệt hoa/thường, bỏ dấu tiếng Việt (gồm `đ`/`Đ` → `d`), bỏ khoảng trắng thừa đầu/cuối và gộp nhiều khoảng trắng liên tiếp. Nếu rỗng hoặc chỉ có khoảng trắng thì không lọc theo từ khóa. | Không lỗi |
| `assignee_id` | Số nguyên dương (`parseId`) | Lọc việc có `task.assignee_id === assignee_id`. Nếu là số nguyên dương nhưng không có việc nào khớp thì trả `200 []`. | HTTP 400 `INVALID_QUERY` |
| `done` | `true` hoặc `false` (`parseFlag`) | Giữ nguyên hành vi hiện tại: lọc việc theo `task.done`. | HTTP 400 `INVALID_QUERY` |
| `due_from` | Ngày `YYYY-MM-DD` có thật (`isValidDate`) | Lọc việc có `due_date !== null` và `due_date >= due_from`. | HTTP 400 `INVALID_QUERY` |
| `due_to` | Ngày `YYYY-MM-DD` có thật (`isValidDate`) | Lọc việc có `due_date !== null` và `due_date <= due_to`. Nếu có cả `due_from` và `due_to` mà `due_from > due_to` thì trả `400 INVALID_QUERY`. | HTTP 400 `INVALID_QUERY` |

- **Kết hợp bộ lọc:** Khi truyền nhiều tham số hợp lệ cùng lúc, áp dụng phép **AND** (việc trả về phải thỏa mãn tất cả điều kiện).
- **Phản hồi và thứ tự:** Giữ nguyên dạng mảng JSON các đối tượng việc đủ trường (`id`, `title`, `assignee_id`, `due_date`, `done`) và giữ nguyên thứ tự gốc như `GET /tasks` hiện tại. Không khớp việc nào thì trả HTTP 200 với mảng rỗng `[]`.
- **Định dạng lỗi:** Dùng `sendError(res, 400, 'INVALID_QUERY', ...)` (không thêm mã lỗi mới).

## Tiêu chí chấp nhận
Chạy ở thư mục repo `todo-api`, dữ liệu là `data/tasks.json` hiện có (việc `#1` đến `#6`). Mỗi tiêu chí: lệnh → mã HTTP → các việc trả về (hoặc mã lỗi).

1. Tìm theo một phần tên việc gõ không dấu: `node scripts/try-request.js GET "/tasks?q=dang%20nhap"` → HTTP 200, trả về 2 việc: `#1`, `#5`.
2. Tìm kiếm không phân biệt chữ hoa, chữ thường (Caps Lock): `node scripts/try-request.js GET "/tasks?q=DEMO"` → HTTP 200, trả về 1 việc: `#2`.
3. Tìm kiếm có khoảng trắng thừa ở đầu, cuối và giữa hai chữ: `node scripts/try-request.js GET "/tasks?q=%20%20bao%20%20cao%20%20"` → HTTP 200, trả về 1 việc: `#3`.
4. Tìm kiếm không dấu với chữ `đ`/`Đ` trong tên việc: `node scripts/try-request.js GET "/tasks?q=dat%20phong"` → HTTP 200, trả về 1 việc: `#4`.
5. Tham số tìm kiếm rỗng (`q=`): `node scripts/try-request.js GET "/tasks?q="` → HTTP 200, trả về đủ 6 việc: `#1`, `#2`, `#3`, `#4`, `#5`, `#6`.
6. Tham số tìm kiếm chỉ chứa khoảng trắng: `node scripts/try-request.js GET "/tasks?q=%20%20%20"` → HTTP 200, trả về đủ 6 việc: `#1`, `#2`, `#3`, `#4`, `#5`, `#6`.
7. Chỉ tìm trong tên việc, không tìm theo tên người phụ trách (`Linh` là tên thành viên `#1`): `node scripts/try-request.js GET "/tasks?q=Linh"` → HTTP 200, mảng rỗng `[]`.
8. Tìm kiếm không có kết quả khớp: `node scripts/try-request.js GET "/tasks?q=khongtontai"` → HTTP 200, mảng rỗng `[]`.
9. Lọc theo người phụ trách (`assignee_id`): `node scripts/try-request.js GET "/tasks?assignee_id=2"` → HTTP 200, trả về 2 việc: `#2`, `#3`.
10. Lọc theo khoảng ngày hạn `due_from` và `due_to` (bao gồm hai đầu ngày, loại việc `#4` chưa có hạn `due_date: null`): `node scripts/try-request.js GET "/tasks?due_from=2026-12-10&due_to=2026-12-14"` → HTTP 200, trả về 3 việc: `#2`, `#3`, `#5`.
11. Lọc chỉ theo `due_from` (loại việc chưa có hạn `due_date: null`): `node scripts/try-request.js GET "/tasks?due_from=2026-12-14"` → HTTP 200, trả về 2 việc: `#3`, `#6`.
12. Lọc chỉ theo `due_to` (loại việc chưa có hạn `due_date: null`): `node scripts/try-request.js GET "/tasks?due_to=2026-12-10"` → HTTP 200, trả về 2 việc: `#1`, `#2`.
13. Kết hợp nhiều bộ lọc cùng lúc (tìm kiếm, người phụ trách, trạng thái, khoảng ngày hạn): `node scripts/try-request.js GET "/tasks?q=dang%20nhap&assignee_id=3&done=false&due_from=2026-12-08&due_to=2026-12-14"` → HTTP 200, trả về 1 việc: `#5`.
14. Đầu vào sai cho `assignee_id` không phải số nguyên dương: `node scripts/try-request.js GET "/tasks?assignee_id=abc"` → HTTP 400, mã lỗi `INVALID_QUERY`.
15. Đầu vào sai cho ngày hạn không có thật: `node scripts/try-request.js GET "/tasks?due_from=2026-02-30"` → HTTP 400, mã lỗi `INVALID_QUERY`.
16. Đầu vào sai khi ngày bắt đầu lớn hơn ngày kết thúc (`due_from > due_to`): `node scripts/try-request.js GET "/tasks?due_from=2026-12-20&due_to=2026-12-10"` → HTTP 400, mã lỗi `INVALID_QUERY`.
17. Tham số lạ không hỗ trợ: `node scripts/try-request.js GET "/tasks?status=open"` → HTTP 400, mã lỗi `INVALID_QUERY`.
18. Giữ toàn bộ phần cũ và kiểm tên chạy đúng: `npm run check` → mã thoát 0, `Kiểm tên: 0 lỗi.` và `6/6` test cũ qua hết.

## Ngoài phạm vi
- Tìm kiếm theo tên người phụ trách (`members.name`) — chị Linh xác nhận để lần sau.
- Sắp xếp danh sách kết quả (`sort`) và chia trang (`page`, `limit`) — chị Linh xác nhận lần này chưa cần, giữ thứ tự gốc.
- Thay đổi cấu trúc JSON phản hồi của `GET /tasks` hoặc thêm mã lỗi mới ngoài danh sách đã có trong `docs/api.md`.
- Thay đổi mã giao diện app di động hoặc sửa dữ liệu mẫu trong `data/`.
