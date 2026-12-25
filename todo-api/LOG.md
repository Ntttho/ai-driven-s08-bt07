# Nhật ký: từ ý tưởng đến plan cho tính năng tìm kiếm và lọc

Mức AI: AI-2 khi làm việc với agent (hỏi đáp, lập plan); AI-0 khi duyệt spec và plan.

- Họ tên: Ntttho
- Lớp: Session 08
- Bản Antigravity (ghi như IDE hiển thị ở mục thông tin phiên bản; không thấy thì ghi "không thấy"): không thấy
- Preset quyền đang dùng (Request Review, Auto hoặc Turbo): Request Review
- Ngày làm: 2026-12-25

## 1. Nhật ký brainstorm

Mỗi lượt agent nhắn một dòng. Cột 2 chép nguyên văn câu hỏi của agent (câu có dấu hỏi) hoặc tóm tắt điều agent đề xuất, trình bày lại. Cột 3 ghi một trong năm loại: Câu mở, Lựa chọn, Cách làm, Trình bày lại, Khác (lời của agent không thuộc bốn loại đầu, ví dụ báo đã ghi spec). Cột 4 chép câu các bạn đã gửi. Cột 5 ghi một trong bốn nguồn: Lời chị Linh, Lời Hà (chép từ `requester-notes.md`), Mình quyết (kèm lý do ngắn), Đồng ý đề xuất.

| Lượt | Agent hỏi hoặc đề xuất | Loại | Mình trả lời | Nguồn câu trả lời |
|---|---|---|---|---|
| 1 | Về chức năng tìm kiếm trên GET /tasks, người dùng cần tìm trong trường nào và cách khớp chuỗi ra sao? | Câu mở | Chị Linh: Ô tìm chỉ tìm trong tên việc thôi. Tìm theo tên người phụ trách thì để lần sau. Hà: Ô tìm là tìm theo tên việc, gõ một phần tên là phải ra. Người dùng gõ trên điện thoại nên hay gõ không dấu ("dang nhap"), có lúc để Caps Lock, có lúc thừa dấu cách ở đầu, ở cuối hay giữa hai chữ. | Lời chị Linh |
| 2 | Ngoài bộ lọc done đã có, app cần thêm những bộ lọc nào, khi bật nhiều bộ lọc thì kết hợp ra sao và việc chưa có hạn xử lý thế nào? | Câu mở | Hà: Nút lọc gồm: theo người phụ trách (app có sẵn số của từng thành viên), xong hay chưa xong (cái này API đã có rồi), và theo hạn "từ ngày ... đến ngày ...". Người dùng hay bật nhiều nút cùng lúc, kết quả phải thỏa hết các nút đang bật. Chị Linh: Sáng thứ Hai chị họp nhóm, chị cần xem việc của từng người có hạn trong tuần đó. Việc chưa đặt hạn thì không tính là việc có hạn trong tuần. | Lời Hà |
| 3 | Khi ô tìm kiếm rỗng, khi không tìm thấy kết quả và khi gửi tham số lạ hoặc giá trị sai thì API nên trả về thế nào? | Câu mở | Hà: Khi người dùng xóa hết chữ trong ô tìm, app vẫn gửi tham số tìm với giá trị rỗng. Lúc đó hiện cả danh sách như chưa tìm. Không tìm thấy gì thì trả mảng rỗng, app tự hiện chữ "Không tìm thấy việc nào". App rẽ nhánh theo mã lỗi như bây giờ (done=maybe đang trả 400 INVALID_QUERY). Gửi tham số mà server không hiểu thì báo lỗi giúp mình. | Lời Hà |
| 4 | Phản hồi có giữ nguyên dạng mảng việc như GET /tasks hiện tại không và lần này có cần sắp xếp hay chia trang không? | Lựa chọn | Hà: Phản hồi giữ nguyên dạng như GET /tasks hiện nay (mảng việc, mỗi việc đủ các trường), app đang đọc đúng dạng đó. Chị Linh: Lần này chưa cần sắp xếp hay chia trang. Thứ tự cứ như danh sách hiện nay. | Lời chị Linh |
| 5 | Đề xuất 5 tên tham số truy vấn là q, assignee_id, done, due_from, due_to và dùng lại mã lỗi 400 INVALID_QUERY cho tham số lạ, giá trị sai hoặc due_from > due_to — bạn có đồng ý không? | Lựa chọn | Đồng ý dùng q, assignee_id, done, due_from, due_to vì khớp snake_case trong docs/api.md và giữ nguyên mã lỗi INVALID_QUERY. | Đồng ý đề xuất |
| 6 | Nêu 2 cách làm: Cách 1 thêm hàm chuẩn hóa chuỗi vào src/utils/input.js và lọc trong handleListTasks; Cách 2 tách module query builder riêng (khuyên Cách 1). Bạn chọn cách nào? | Cách làm | Cách 1. Gọn, tận dụng hàm có sẵn trong src/utils/ theo đúng AGENTS.md. | Mình quyết (gọn, bám sát cấu trúc src/utils/ sẵn có) |
| 7 | Trình bày lại thiết kế gồm User story, quy tắc tham số, 16 tiêu chí chấp nhận và ngoài phạm vi. Điều gì sai hoặc còn thiếu? | Trình bày lại | Đúng đủ yêu cầu của chị Linh và Hà rồi, bạn ghi spec vào docs/specs/task-search-filter.md nhé. Chưa viết code, chỉ làm spec và plan. | Mình quyết (đã đối chiếu từng dòng với requester-notes.md và data/tasks.json) |

## 2. Quyết định đã chốt

Mỗi quyết định một gạch đầu dòng, ghi kèm nguồn trong ngoặc (lời chị Linh, lời Hà, mình quyết, đề xuất của agent mình đồng ý). Ít nhất 5 quyết định.

- Chỉ tìm kiếm theo tên việc (`title`), khớp một phần, không phân biệt chữ hoa/chữ thường, không phân biệt dấu tiếng Việt và tự bỏ khoảng trắng thừa ở đầu, cuối và giữa các từ (lời chị Linh, lời Hà).
- Hỗ trợ 5 tham số truy vấn cho `GET /tasks`: `q`, `assignee_id`, `done`, `due_from`, `due_to`, tuân theo quy ước `snake_case` của `docs/api.md` (đề xuất của agent mình đồng ý).
- Khi truyền nhiều bộ lọc cùng lúc, kết hợp theo phép AND (việc trả về phải thỏa mãn mọi bộ lọc đang bật) (lời Hà).
- Lọc theo hạn `due_from` / `due_to` tính bao gồm cả hai đầu ngày (`due_from <= due_date <= due_to`); việc chưa có hạn (`due_date: null`) bị loại khỏi kết quả khi có lọc theo hạn (lời chị Linh, lời Hà).
- Khi `q` rỗng (hoặc chỉ có khoảng trắng) thì xem như không lọc theo từ khóa và trả danh sách bình thường; khi không có việc nào khớp thì trả HTTP 200 kèm mảng rỗng `[]` (lời Hà).
- Mọi tham số lạ không nằm trong 5 tham số hợp lệ hoặc giá trị sai định dạng (`assignee_id` không phải số nguyên dương, `done` khác `true`/`false`, ngày không có thật, `due_from > due_to`) đều trả HTTP 400 với mã lỗi `INVALID_QUERY` (lời Hà, đề xuất của agent mình đồng ý).
- Giữ nguyên cấu trúc mảng JSON trả về và thứ tự gốc của `GET /tasks`; chưa làm sắp xếp, chia trang hay tìm theo tên người phụ trách trong phạm vi lần này (lời chị Linh, lời Hà).
- Áp dụng Cách 1: thêm hàm chuẩn hóa chuỗi tìm kiếm trong `src/utils/input.js` và xử lý lọc trong `handleListTasks` dùng lại `parseId`, `parseFlag`, `isValidDate` (mình quyết).

## 3. Duyệt spec

- Tên tệp spec: `docs/specs/task-search-filter.md`
- `node check.mjs spec <tệp spec>` lần đầu (bản agent viết): 7/7 mục đạt (18 tiêu chí, đủ 7/7 loại trường hợp biên)
- Điều đã sửa khi duyệt (nhờ agent sửa hay tự sửa tay, sửa gì): Đối chiếu từng tiêu chí với `requester-notes.md` và `data/tasks.json` (kiểm khớp đúng ID `#1`–`#6`, kiểm đủ trường hợp `due_date: null`, `q` rỗng/chỉ có khoảng trắng, chữ `đ`/`Đ`, `due_from > due_to`, tham số lạ `status=open`); không cần sửa thêm.
- `node check.mjs spec <tệp spec>` sau khi sửa: 7/7 mục đạt

## 4. Lập plan

- Tên tệp plan: `docs/plans/task-search-filter.md`
- `node check.mjs plan <tệp plan>`: 7/7 mục đạt (5 task liên tiếp, phủ 17/17 tiêu chí có truy vấn của spec)
- Điều thấy khi đọc plan (task nào to, task nào thiếu lệnh kiểm, đã xử lý thế nào): 5 task được tách nhỏ đúng ranh giới (chuẩn hóa chuỗi, lọc `q`/`assignee_id` + tham số lạ, lọc ngày hạn + kết hợp AND, viết tệp test mới, cập nhật `docs/api.md` + `npm run check`); mọi task đều có lệnh `Run:` và `Expected:` cụ thể, không dùng từ mơ hồ, phụ thuộc đúng thứ tự; chỉ sửa 1 lỗi chính tả nhỏ đường dẫn `src/utils/date.js` ở Task 3.

## 5. Số liệu

| Phần | Lượt gửi cho agent | Lần từ chối xin quyền | Agent có sửa src/ hay test/ không |
|---|---|---|---|
| Brainstorm | 8 | 0 | Không |
| Plan | 1 | 0 | Không |
