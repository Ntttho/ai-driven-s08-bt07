# Plan: Tìm kiếm và lọc danh sách việc cho GET /tasks

**Spec:** `docs/specs/task-search-filter.md`

### Task 1: Thêm hàm chuẩn hóa chuỗi tìm kiếm tiếng Việt vào `src/utils/input.js`

**Files:**
- Modify: `src/utils/input.js`

**Interfaces:**
- Consumes: không phụ thuộc task trước.
- Produces: hàm `normalizeSearchText(text)` xuất từ `src/utils/input.js`, trả về chuỗi chữ thường, bỏ dấu tiếng Việt (kể cả `đ`/`Đ` → `d`), cắt khoảng trắng đầu/cuối và gộp nhiều khoảng trắng liên tiếp thành một dấu cách; đầu vào rỗng hoặc không phải chuỗi trả về `""`.

- [ ] **Step 1:** Trong `src/utils/input.js`, viết hàm `normalizeSearchText(text)`: nếu `typeof text !== 'string'` trả `''`; chuẩn hóa `text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().trim().replace(/\s+/g, ' ')`.
- [ ] **Step 2:** Xuất thêm `normalizeSearchText` trong `module.exports` của `src/utils/input.js`, giữ nguyên `parseId`, `cleanTitle`, `parseFlag`.
- [ ] **Step 3:** Kiểm tra hàm chuẩn hóa trực tiếp bằng Node.

Run: `node -e "const { normalizeSearchText } = require('./src/utils/input'); console.log(JSON.stringify([normalizeSearchText('  Đặt   PHÒNG '), normalizeSearchText('Duyệt giao diện màn hình đăng nhập'), normalizeSearchText('   ')]));"`
Expected: Mã thoát 0, in ra `["dat phong","duyet giao dien man hinh dang nhap",""]`.

### Task 2: Kiểm tra tham số hợp lệ và thêm lọc `q`, `assignee_id` trong `handleListTasks`

**Files:**
- Modify: `src/routes/tasks.js`

**Interfaces:**
- Consumes: `normalizeSearchText` từ Task 1; `parseId`, `parseFlag` có sẵn trong `src/utils/input.js`; `sendJson`, `sendError` trong `src/utils/http.js`.
- Produces: `handleListTasks` chỉ chấp nhận 5 tham số `q`, `assignee_id`, `done`, `due_from`, `due_to` (trả `400 INVALID_QUERY` nếu có tham số lạ), hỗ trợ tìm kiếm theo `title` qua `q` và lọc theo `assignee_id`.

- [ ] **Step 1:** Trong `src/routes/tasks.js`, import thêm `normalizeSearchText` từ `../utils/input` và khai báo `const ALLOWED_TASK_QUERY_KEYS = new Set(['q', 'assignee_id', 'done', 'due_from', 'due_to']);`.
- [ ] **Step 2:** Ở đầu `handleListTasks`, duyệt `for (const key of query.keys())`; nếu `!ALLOWED_TASK_QUERY_KEYS.has(key)` thì trả `sendError(res, 400, 'INVALID_QUERY', ...)`.
- [ ] **Step 3:** Giữ nguyên nhánh kiểm tra và lọc `done` bằng `parseFlag`.
- [ ] **Step 4:** Thêm nhánh xử lý `q`: nếu `query.has('q')`, gọi `const keyword = normalizeSearchText(query.get('q'));`; nếu `keyword !== ''` thì lọc `tasks = tasks.filter(t => normalizeSearchText(t.title).includes(keyword));`.
- [ ] **Step 5:** Thêm nhánh xử lý `assignee_id`: nếu `query.has('assignee_id')`, gọi `const assigneeId = parseId(query.get('assignee_id'));`; nếu `assigneeId === null` trả `sendError(res, 400, 'INVALID_QUERY', ...)`; ngược lại lọc `tasks = tasks.filter(t => t.assignee_id === assigneeId);`.
- [ ] **Step 6:** Kiểm tra từng tiêu chí tìm kiếm, `assignee_id` và tham số lạ bằng `scripts/try-request.js`.

Run: `node scripts/try-request.js GET "/tasks?q=dang%20nhap"`
Expected: HTTP 200, mảng JSON gồm 2 việc: `#1`, `#5`.

Run: `node scripts/try-request.js GET "/tasks?q=DEMO"`
Expected: HTTP 200, mảng JSON gồm 1 việc: `#2`.

Run: `node scripts/try-request.js GET "/tasks?q=%20%20bao%20%20cao%20%20"`
Expected: HTTP 200, mảng JSON gồm 1 việc: `#3`.

Run: `node scripts/try-request.js GET "/tasks?q=dat%20phong"`
Expected: HTTP 200, mảng JSON gồm 1 việc: `#4`.

Run: `node scripts/try-request.js GET "/tasks?q="`
Expected: HTTP 200, mảng JSON gồm đủ 6 việc: `#1`, `#2`, `#3`, `#4`, `#5`, `#6`.

Run: `node scripts/try-request.js GET "/tasks?q=%20%20%20"`
Expected: HTTP 200, mảng JSON gồm đủ 6 việc: `#1`, `#2`, `#3`, `#4`, `#5`, `#6`.

Run: `node scripts/try-request.js GET "/tasks?q=Linh"`
Expected: HTTP 200, mảng rỗng `[]`.

Run: `node scripts/try-request.js GET "/tasks?q=khongtontai"`
Expected: HTTP 200, mảng rỗng `[]`.

Run: `node scripts/try-request.js GET "/tasks?assignee_id=2"`
Expected: HTTP 200, mảng JSON gồm 2 việc: `#2`, `#3`.

Run: `node scripts/try-request.js GET "/tasks?assignee_id=abc"`
Expected: HTTP 400, mã lỗi `INVALID_QUERY`.

Run: `node scripts/try-request.js GET "/tasks?status=open"`
Expected: HTTP 400, mã lỗi `INVALID_QUERY`.

### Task 3: Thêm lọc khoảng ngày hạn `due_from`, `due_to` và kết hợp AND trong `handleListTasks`

**Files:**
- Modify: `src/routes/tasks.js`

**Interfaces:**
- Consumes: kiểm tra tham số hợp lệ và lọc `q`, `assignee_id`, `done` từ Task 2; `isValidDate` đã có sẵn trong `src/utils/date.js`.
- Produces: `handleListTasks` hỗ trợ `due_from` và `due_to` (kiểm ngày hợp lệ bằng `isValidDate`, từ chối `due_from > due_to` với `400 INVALID_QUERY`, loại việc `due_date === null`, kết hợp AND với mọi bộ lọc khác).

- [ ] **Step 1:** Trong `handleListTasks` của `src/routes/tasks.js`, đọc `dueFrom = query.has('due_from') ? query.get('due_from') : null` và `dueTo = query.has('due_to') ? query.get('due_to') : null`.
- [ ] **Step 2:** Nếu `dueFrom !== null && !isValidDate(dueFrom)` hoặc `dueTo !== null && !isValidDate(dueTo)` thì trả `sendError(res, 400, 'INVALID_QUERY', ...)`.
- [ ] **Step 3:** Nếu `dueFrom !== null && dueTo !== null && dueFrom > dueTo` thì trả `sendError(res, 400, 'INVALID_QUERY', ...)`.
- [ ] **Step 4:** Lọc danh sách: nếu `dueFrom !== null` giữ việc có `t.due_date !== null && t.due_date >= dueFrom`; nếu `dueTo !== null` giữ việc có `t.due_date !== null && t.due_date <= dueTo`.
- [ ] **Step 5:** Kiểm tra các tiêu chí lọc theo ngày hạn, đầu vào ngày sai và kết hợp nhiều bộ lọc cùng lúc.

Run: `node scripts/try-request.js GET "/tasks?due_from=2026-12-10&due_to=2026-12-14"`
Expected: HTTP 200, mảng JSON gồm 3 việc: `#2`, `#3`, `#5` (không có `#4` do `due_date` là `null`).

Run: `node scripts/try-request.js GET "/tasks?due_from=2026-12-14"`
Expected: HTTP 200, mảng JSON gồm 2 việc: `#3`, `#6`.

Run: `node scripts/try-request.js GET "/tasks?due_to=2026-12-10"`
Expected: HTTP 200, mảng JSON gồm 2 việc: `#1`, `#2`.

Run: `node scripts/try-request.js GET "/tasks?q=dang%20nhap&assignee_id=3&done=false&due_from=2026-12-08&due_to=2026-12-14"`
Expected: HTTP 200, mảng JSON gồm 1 việc: `#5`.

Run: `node scripts/try-request.js GET "/tasks?due_from=2026-02-30"`
Expected: HTTP 400, mã lỗi `INVALID_QUERY`.

Run: `node scripts/try-request.js GET "/tasks?due_from=2026-12-20&due_to=2026-12-10"`
Expected: HTTP 400, mã lỗi `INVALID_QUERY`.

### Task 4: Viết test tự động cho tìm kiếm và lọc `GET /tasks`

**Files:**
- Create: `test/tasks-search-filter.test.js` (giữ nguyên `test/tasks.test.js` theo quy ước `AGENTS.md`)

**Interfaces:**
- Consumes: hành vi `GET /tasks` đã cài đặt ở Task 2 và Task 3; `startApp` từ `test/test-helpers.js`.
- Produces: bộ test tự động chạy bằng `node --test` kiểm chứng các trường hợp tìm kiếm, lọc đơn, lọc kết hợp AND và các trường hợp trả `400 INVALID_QUERY`.

- [ ] **Step 1:** Tạo tệp `test/tasks-search-filter.test.js` dùng `node:test`, `node:assert/strict` và `startApp` từ `./test-helpers`.
- [ ] **Step 2:** Viết các test case cho `q` (không dấu, chữ `đ`/`Đ`, hoa/thường, khoảng trắng thừa, rỗng, chỉ khoảng trắng, không khớp tên thành viên, không có kết quả).
- [ ] **Step 3:** Viết các test case cho `assignee_id`, `due_from`, `due_to` (gồm việc có `due_date: null`), kết hợp nhiều bộ lọc cùng lúc và các trường hợp lỗi `400 INVALID_QUERY` (`assignee_id=abc`, `due_from=2026-02-30`, `due_from > due_to`, tham số lạ `status=open`).
- [ ] **Step 4:** Chạy riêng tệp test mới.

Run: `node --test test/tasks-search-filter.test.js`
Expected: Mã thoát 0, tất cả test trong `test/tasks-search-filter.test.js` đạt (`# fail 0`).

### Task 5: Cập nhật `docs/api.md` và chạy `npm run check`

**Files:**
- Modify: `docs/api.md`

**Interfaces:**
- Consumes: danh sách 5 tham số truy vấn và mã lỗi `INVALID_QUERY` từ Task 2 và Task 3; bộ test từ Task 4.
- Produces: bảng API trong `docs/api.md` ghi rõ các tham số `q`, `assignee_id`, `done`, `due_from`, `due_to` cho `GET /tasks` để Hà đối chiếu khi tích hợp app.

- [ ] **Step 1:** Cập nhật dòng `GET | /tasks` trong `docs/api.md` để mô tả đủ 5 tham số tùy chọn (`q`, `assignee_id`, `done`, `due_from`, `due_to`), quy tắc kết hợp AND, `due_date: null` bị loại khi lọc theo hạn và lỗi `400 INVALID_QUERY` cho tham số lạ hoặc giá trị sai.
- [ ] **Step 2:** Chạy lệnh kiểm quy ước đặt tên và bộ test của dự án.

Run: `npm run check`
Expected: Mã thoát 0, in `Kiểm tên: 0 lỗi.` và cả 6 test cũ cùng các test mới trong `test/tasks-search-filter.test.js` đều qua (`# fail 0`).
