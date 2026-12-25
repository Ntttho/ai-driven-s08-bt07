# Ý kiến của người yêu cầu: tìm kiếm và lọc danh sách việc

Tệp này nằm ngoài repo: agent không đọc được. Khi agent hỏi điều chỉ chị Linh hoặc Hà biết, các bạn tra ở đây rồi chép lại lời của họ vào câu trả lời (như Nam nhắn hỏi rồi chép lại ở Session 07). Điều tệp này không nói là phần các bạn tự quyết, hoặc đồng ý với đề xuất của agent sau khi đã đọc kỹ.

---

## Yêu cầu gốc

**Chị Linh** (nhắn trong nhóm, thứ Tư 16/12/2026): "Hà cần tìm kiếm và lọc danh sách việc trên app. Thêm tìm kiếm và lọc cho GET /tasks."

## Nam nhắn hỏi thêm, chị Linh và Hà trả lời (16/12)

**Hà:** App sắp có màn hình "Việc của nhóm" với một ô tìm việc và mấy nút lọc. Mình chỉ gọi API theo bảng trong `docs/api.md`, tên tham số các bạn đặt, nhớ ghi vào bảng đó.

**Hà:** Ô tìm là tìm theo tên việc, gõ một phần tên là phải ra. Người dùng gõ trên điện thoại nên hay gõ không dấu ("dang nhap"), có lúc để Caps Lock, có lúc thừa dấu cách ở đầu, ở cuối hay giữa hai chữ.

**Chị Linh:** Ô tìm chỉ tìm trong tên việc thôi. Tìm theo tên người phụ trách thì để lần sau.

**Hà:** Nút lọc gồm: theo người phụ trách (app có sẵn số của từng thành viên), xong hay chưa xong (cái này API đã có rồi), và theo hạn "từ ngày ... đến ngày ...". Người dùng hay bật nhiều nút cùng lúc, kết quả phải thỏa hết các nút đang bật.

**Chị Linh:** Sáng thứ Hai chị họp nhóm, chị cần xem việc của từng người có hạn trong tuần đó. Việc chưa đặt hạn thì không tính là việc có hạn trong tuần.

**Hà:** Khi người dùng xóa hết chữ trong ô tìm, app vẫn gửi tham số tìm với giá trị rỗng. Lúc đó hiện cả danh sách như chưa tìm.

**Hà:** Không tìm thấy gì thì trả mảng rỗng, app tự hiện chữ "Không tìm thấy việc nào".

**Hà:** App rẽ nhánh theo mã lỗi như bây giờ (`done=maybe` đang trả 400 `INVALID_QUERY`). Hôm trước mình gõ nhầm tên tham số, server lờ đi, trả đủ cả danh sách, mình tưởng đã lọc. Gửi tham số mà server không hiểu thì báo lỗi giúp mình.

**Hà:** Phản hồi giữ nguyên dạng như `GET /tasks` hiện nay (mảng việc, mỗi việc đủ các trường), app đang đọc đúng dạng đó.

**Chị Linh:** Lần này chưa cần sắp xếp hay chia trang. Thứ tự cứ như danh sách hiện nay.

**An** (16/12): Chiều nay ai đi lấy bánh sinh nhật cho Bình với mình không?
