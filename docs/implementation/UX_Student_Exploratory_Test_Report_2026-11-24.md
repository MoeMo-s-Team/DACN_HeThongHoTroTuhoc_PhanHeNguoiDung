# Báo cáo kiểm thử UX sinh viên

**Ngày kiểm thử:** 24/11/2026  
**Môi trường:** `http://localhost:3100`, trình duyệt tích hợp  
**Kích thước đã quan sát:** desktop khoảng 1152 × 705; mobile 375 × 812  
**Phạm vi:** Đăng nhập và toàn bộ mục có thể tìm thấy qua menu sinh viên. Các tính năng được mở bằng giao diện, không nhập URL tính năng trực tiếp.

> Không đưa thông tin đăng nhập vào báo cáo. Đây là kiểm thử trải nghiệm trên trình duyệt thật, không phải đánh giá mã nguồn. Ảnh tổng quan desktop, phân tích AI desktop và hai màn hình mobile đã được chụp trong phiên; ảnh không được lưu thành tệp trong repository.

## I. Tổng quan

- **Mức hoàn thiện trải nghiệm: 5/10.** Bố cục và menu khá dễ hiểu, nhưng phần tạo kế hoạch AI — giá trị khác biệt quan trọng nhất — không tạo được bản xem trước sau hai lần chờ khoảng một phút.
- **Ấn tượng đầu:** Có một tổng quan học tập, chỉ số tiến độ, kết quả theo chủ đề và menu tiếng Việt. Tuy vậy, trang chưa nói rõ việc nên làm tiếp theo hôm nay; kế hoạch đang hoàn tất và các nhiệm vụ đều đã hoàn thành.
- **Điểm mạnh:** Menu sinh viên luôn hiện trên các màn hình; biểu mẫu mục tiêu và phản hồi có nhãn; kiểm tra dữ liệu thiếu hiển thị ngay cạnh trường; cập nhật hoàn thành nhiệm vụ có thể hoàn tác; điều chỉnh kế hoạch có bước xem trước và từ chối.
- **Điểm yếu nổi bật:** Tạo kế hoạch AI timeout; một số nhận định AI không khớp với điểm/trạng thái đang hiển thị; nội dung kế hoạch và trạng thái còn tiếng Anh; không tìm thấy đường dẫn tài liệu/học liệu hoặc danh sách “việc cần làm hôm nay”.
- **Đủ dễ dùng cho sinh viên thật chưa?** Có thể tự tìm các màn hình cơ bản, nhưng chưa đủ tin cậy để dựa vào website hằng ngày: sinh viên có thể nhận lời khuyên sai lệch hoặc không nhận được kế hoạch sau thời gian chờ dài.

## II. Danh sách chức năng đã kiểm thử

| Chức năng và đường dẫn | Cách tìm thấy trên giao diện | Kịch bản thao tác | Kết quả | Dễ dùng (1–5) | Vấn đề |
|---|---|---|---|---:|---|
| Đăng nhập — `/dang-nhap` | Mở trang chủ, được chuyển tới đăng nhập | Đăng nhập tài khoản sinh viên được cấp | **PASS** | 4 | Vào được tổng quan. |
| Tổng quan — `/sinh-vien/tong-quan` | Trang đầu sau đăng nhập; menu “Tổng quan” | Đọc tiến độ, kế hoạch, kết quả và nhiệm vụ gần/quá hạn | **PASS** | 4 | Không có CTA hoặc danh sách việc cần làm hôm nay; nhiệm vụ gần hạn và quá hạn đều trống. |
| Kết quả học tập — `/sinh-vien/ket-qua-hoc-tap` | Menu “Kết quả học tập” | Xem điểm, đánh giá, ngày cập nhật; theo liên kết AI | **PASS** | 4 | Bảng gọn, nhưng không gợi ý học liệu hay hành động cụ thể từ điểm thấp. |
| Mục tiêu — `/sinh-vien/muc-tieu-hoc-tap` | Menu “Mục tiêu học tập” | Gửi biểu mẫu trống để xem kiểm tra; sau đó nhập mục tiêu, 8 giờ/tuần và hạn 01/01/2027 rồi xác nhận | **PASS** | 3 | Lỗi bắt buộc rõ. Sau khi xác nhận, form chuyển sang kế hoạch; khi mở lại form, trường mục tiêu và hạn trống, không thấy thao tác sửa/đang dùng. |
| Kế hoạch và tạo mới bằng AI — `/sinh-vien/ke-hoach-hoc-tap` | Menu “Kế hoạch học tập” | Xem kế hoạch/tác vụ hiện có, tạo bản xem trước bằng AI; thử lại | **PARTIAL** | 3 | Kế hoạch hiện có đọc được. Hai lần tạo mới đều chờ khoảng 60 giây rồi nhận lỗi HTTP 504 và thông báo “AI tạm thời chưa phản hồi. Vui lòng thử lại.” Không có preview hoặc hủy trong lúc chờ. |
| Phân tích AI — `/sinh-vien/phan-tich-ai` | Menu “Phân tích AI” và liên kết từ kết quả học tập | Xem dữ liệu đầu vào, chạy phân tích hai lần, đọc nhận định | **PARTIAL** | 3 | Có nêu dữ liệu và phân tách “điểm mạnh/cần củng cố/ưu tiên”, nhưng có nhận định không khớp điểm và trạng thái; giải thích còn chung chung, thiếu việc nên làm tiếp theo. |
| Nhiệm vụ — `/sinh-vien/nhiem-vu` | Menu “Nhiệm vụ” | Xem ba nhiệm vụ đã hoàn thành; tạm hoàn tác một nhiệm vụ, xác nhận trạng thái cập nhật, sau đó đánh dấu hoàn thành lại | **PASS** | 4 | Thao tác có thể đảo ngược và có thông báo cập nhật. Danh sách chỉ có nhiệm vụ cũ, không có thêm/sửa nhiệm vụ hoặc việc hôm nay. Đã tải lại để xác minh trạng thái gốc vẫn hoàn thành. |
| Tiến độ — `/sinh-vien/tien-do` | Menu “Tiến độ” và liên kết từ nhiệm vụ | So sánh thực tế/dự kiến, xem số hoàn thành/quá hạn | **PASS** | 4 | Chỉ số dễ đọc; khi kế hoạch hoàn tất, màn hình chưa hướng người dùng sang bước học tiếp theo. |
| Điều chỉnh kế hoạch AI — `/sinh-vien/ke-hoach-hoc-tap/dieu-chinh` | Mở từ liên kết “Điều chỉnh kế hoạch bằng AI” trong kế hoạch | Khi tất cả nhiệm vụ hoàn thành, yêu cầu điều chỉnh; tạm để một nhiệm vụ ở trạng thái cần làm, xem preview rồi từ chối | **PARTIAL** | 3 | Trường hợp không còn việc cần điều chỉnh trả 422 và thông báo giải thích được. Có preview và từ chối; nhưng preview sau đó giữ nguyên thời lượng, hạn và ưu tiên của nhiệm vụ quá hạn, lý do bằng tiếng Anh. Không áp dụng thay đổi. |
| Gửi phản hồi — `/phan-hoi/gui` | Menu “Gửi phản hồi” | Gửi form trống để kiểm tra lỗi trường bắt buộc | **PARTIAL** | 4 | Lỗi trường được chỉ rõ. Không gửi một phản hồi hợp lệ vì việc đó sẽ tạo bản ghi không có thao tác xóa được kiểm tra trong giao diện. |
| Tìm tài liệu/học liệu | Đã rà menu, kết quả, nhiệm vụ và kế hoạch | Tìm đường dẫn từ giao diện mà không nhập URL | **BLOCKED — chưa tìm thấy** | — | Không thấy mục tài liệu, tìm kiếm học liệu hoặc nội dung ôn tập. Đây là kết luận về khả năng tìm thấy trong giao diện đã rà, không khẳng định chức năng không tồn tại ở nơi khác. |

## III. Những vấn đề UX/UI

| Mã | Trang | Thao tác tái hiện | Mong đợi | Thực tế / bằng chứng | Mức độ | Giải pháp cụ thể |
|---|---|---|---|---|---|---|
| UX-001 | Kế hoạch học tập | Menu “Kế hoạch học tập” → “Tạo kế hoạch mới bằng AI”; thử lại sau lỗi | Có preview trong thời gian hợp lý hoặc lỗi sớm, có thể khôi phục | Hai lần chờ khoảng một phút; cả hai nhận HTTP 504, không có preview. Nút bị khóa trong lúc chờ; sau đó mới hiện thông báo thử lại. | **High** | Khắc phục đường gọi AI/runtime; đặt thời hạn chờ phù hợp, trạng thái tiến trình và nút hủy; lỗi cần nêu rõ chưa tạo/lưu kế hoạch và cho phép thử lại an toàn. |
| UX-002 | Phân tích AI | So sánh nhận định với điểm và trạng thái trong khung “Dữ liệu dùng để phân tích” | Kết luận giải thích được theo dữ liệu học tập hiện tại | Điểm JavaScript và Testing là 60, lần lượt hiển thị cần củng cố/ưu tiên; nhận định lại liệt kê cả hai là “Điểm mạnh”. Database/API điểm 80 cũng được gọi là cần củng cố trong một lượt. | **High** | Ràng buộc nhận định với dữ liệu chuẩn do hệ thống tính; chỉ rõ điểm, ngưỡng và lý do cho từng kết luận; kiểm tra mâu thuẫn trước khi hiển thị. |
| UX-003 | Tổng quan, nhiệm vụ, tiến độ | Đăng nhập vào tài khoản có kế hoạch hoàn tất và mở tổng quan | Biết việc quan trọng tiếp theo hoặc cách tiếp tục học | Trang nêu 100%, 3/3, kế hoạch `COMPLETED`, không có nhiệm vụ gần/quá hạn; không có CTA “học tiếp”, ôn chủ đề yếu hay kế hoạch mới đang hoạt động. | **High** | Thêm trạng thái “Hôm nay” có bước tiếp theo rõ ràng; nếu đã hoàn tất, hướng sang ôn chủ đề yếu hoặc tạo kế hoạch mới thay vì chỉ hiển thị chỉ số. |
| UX-004 | Điều chỉnh kế hoạch AI | Với một nhiệm vụ quá hạn ở trạng thái cần làm, yêu cầu AI đề xuất | Thấy thay đổi thực tế, lý do dễ hiểu và các việc được giữ nguyên | Preview giữ nguyên thời lượng 45 phút, hạn 20/10/2026 và ưu tiên HIGH; lý do bằng tiếng Anh nói việc đã quá hạn. Danh sách không giải thích rõ các nhiệm vụ giữ nguyên. | **Medium** | Không tạo đề xuất “điều chỉnh” nếu dữ liệu mới không đổi; nếu có đổi, nêu rõ trước/sau, việc giữ nguyên và nguyên nhân bằng tiếng Việt. |
| UX-005 | Kế hoạch, nhiệm vụ, AI | Đi qua các màn hình sinh viên | Nội dung và trạng thái nhất quán bằng tiếng Việt | Tên kế hoạch/nhiệm vụ/mô tả là tiếng Anh; trạng thái như `COMPLETED`, `TODO`, `GOOD`, `NEEDS_REINFORCEMENT`, `PRIORITY` xuất hiện cạnh nhãn tiếng Việt. | **Medium** | Chuẩn hóa nội dung hiển thị và ánh xạ trạng thái sang tiếng Việt; giữ nguyên thuật ngữ tiếng Anh khi cần nhưng kèm giải thích. |
| UX-006 | Mục tiêu học tập | Lưu mục tiêu rồi mở lại mục “Mục tiêu học tập” | Thấy mục tiêu hiện tại và có thể sửa | Form mở lại với trường mục tiêu và hạn trống; mục tiêu chỉ được nhìn thấy trên màn hình kế hoạch và dữ liệu AI. Không rõ đang tạo mục tiêu mới hay sửa mục tiêu hiện có. | **Medium** | Hiển thị mục tiêu hiện tại ở trạng thái đọc được; có hành động “Sửa” rõ ràng, hoặc ghi rõ đây là form tạo mục tiêu mới và cách thay mục tiêu. |
| UX-007 | Tài liệu/học liệu | Rà các mục menu và liên kết liên quan đến môn, kết quả, nhiệm vụ, kế hoạch | Tìm được nội dung để ôn chủ đề yếu | Không thấy liên kết học liệu, danh sách nội dung hoặc tìm kiếm; không thử URL trực tiếp nên chưa thể kết luận chức năng không tồn tại. | **Medium** | Nếu học liệu thuộc phạm vi sản phẩm, đặt đường dẫn từ kết quả/chủ đề yếu và nêu rõ tài liệu gắn với từng nhiệm vụ; nếu chưa hỗ trợ, nói rõ trạng thái đó. |
| UX-008 | Mobile — menu sinh viên | Mở form phản hồi và phân tích AI ở 375 × 812 | Vào nội dung chính nhanh trên màn hình nhỏ | Không thấy tràn ngang (độ rộng tài liệu đo được 360px trong viewport 375px); menu tự xuống nhiều hàng nhưng chiếm đáng kể phần đầu màn hình, đẩy nội dung xuống dưới. | **Low** | Dùng menu thu gọn có nhãn rõ ràng trên màn hình nhỏ, đồng thời giữ đường truy cập bàn phím và trạng thái trang hiện tại. |

**Accessibility cơ bản đã quan sát:** các trường mục tiêu/phản hồi có tên truy cập được; nhóm đánh giá có nhãn; lỗi bắt buộc xuất hiện gần trường; điều hướng bằng Tab tới liên kết và có viền focus 2px. Lần Tab đầu tiên dừng ở phần tử `NEXTJS-PORTAL` của môi trường phát triển, không phải nội dung sản phẩm; nút Dev Tools nổi cũng che một phần giao diện trong ảnh mobile, nên không tính đây là lỗi sản phẩm production. Chưa đo tương phản màu theo công cụ chuyên dụng.

## IV. Những tính năng còn thiếu

### Thiếu chức năng thiết yếu hoặc khó tìm thấy

- **Việc cần làm hôm nay:** tổng quan không đưa ra một hành động tiếp theo. Với tài khoản thử, tất cả nhiệm vụ đã hoàn tất nên không rõ sinh viên nên tiếp tục ở đâu.
- **Tài liệu và nội dung ôn tập:** không tìm thấy qua menu hoặc từ điểm theo chủ đề. Không thể xác nhận chức năng không tồn tại, nhưng sinh viên không có đường khám phá rõ ràng trong luồng đã kiểm thử.

### Có chức năng nhưng khó sử dụng

- Form mục tiêu không cho thấy mục tiêu đang dùng khi mở lại, nên người dùng khó biết liệu có thể sửa hay đang tạo mục tiêu khác.
- Điều chỉnh kế hoạch chỉ giải thích mục đích qua nút; không hỏi lý do lịch thay đổi và preview chưa nói rõ những nhiệm vụ không bị tác động.

### Có chức năng nhưng chưa đủ hữu ích

- Phân tích AI có dữ liệu đầu vào và nhận định, nhưng một số kết luận trái với điểm đang hiển thị và chưa chuyển thành hành động học cụ thể.
- Preview điều chỉnh có thể giữ nguyên mọi giá trị dù nhiệm vụ đã quá hạn.
- Kế hoạch hiện có hiển thị ba nhiệm vụ đã làm xong, nhưng không kết nối chúng với tài liệu ôn hoặc bước tiếp theo.

### Nên bổ sung sau khi xử lý các lỗi chính

- Liên kết trực tiếp từ chủ đề cần củng cố sang tài liệu/nhiệm vụ phù hợp, nếu học liệu nằm trong phạm vi sản phẩm.
- Nhắc tiến độ theo ngày hoặc tuần chỉ khi có dữ liệu và hành động rõ ràng; tránh thêm thông báo không giúp sinh viên quyết định học gì.

## V. Đánh giá riêng AI Student

### Phân tích học tập

- **Đầu vào:** có danh sách chủ đề, điểm, trạng thái và mục tiêu; người dùng có thể nhìn thấy AI đang dựa vào dữ liệu nào.
- **Kết quả:** chia thành điểm mạnh, nội dung cần củng cố, chủ đề ưu tiên và cơ sở phân tích. Một số cơ sở như “Tài liệu học không đầy đủ” hoặc “Kỹ năng lập trình chưa vững” chưa nêu bằng chứng cụ thể.
- **Độ tin cậy:** chưa đủ tin cậy để quyết định ưu tiên học do kết quả không nhất quán với điểm và trạng thái đang hiển thị.
- **Tính hữu ích:** chưa nêu kế hoạch học hoặc bước nhỏ tiếp theo gắn với thời lượng, tài liệu hay hạn mục tiêu.
- **Thời gian:** kết quả hiện ra trong thao tác kiểm thử; không ghi nhận timeout ở luồng phân tích.

### Tạo kế hoạch

- Nút tạo kế hoạch mới tìm thấy từ trang “Kế hoạch học tập”; mục tiêu và số giờ/tuần hiện rõ trước khi bấm.
- Nút chuyển sang trạng thái “Đang tạo bản xem trước…” và bị khóa, nên không tạo thêm yêu cầu khi thử bấm lại.
- Hai lần thử đều hết thời gian chờ với HTTP 504 sau khoảng một phút; không có preview để đánh giá tính khả thi, phân chia nhiệm vụ hoặc lý do của từng nhiệm vụ.
- Không có nút hủy trong thời gian chờ. Thông báo sau lỗi có thể thử lại nhưng chưa cho biết dữ liệu nào đã được giữ.

### Điều chỉnh kế hoạch

- Tìm thấy qua liên kết trong kế hoạch; màn hình đưa ra danh sách các nhiệm vụ và cho xem preview trước khi xác nhận.
- Khi mọi nhiệm vụ đã hoàn thành, yêu cầu trả thông báo “Kế hoạch không còn nhiệm vụ cần điều chỉnh.” Sau khi tạm chuyển một nhiệm vụ sang chưa hoàn thành, preview hoạt động.
- Preview nêu các giá trị trước/sau và lý do, nhưng trong lần thử các giá trị thời lượng/hạn/ưu tiên đều giữ nguyên dù hạn đã qua; lý do bằng tiếng Anh và không nói rõ các nhiệm vụ khác được giữ nguyên.
- Đã chọn “Từ chối”; không áp dụng thay đổi. Vì preview không tạo khác biệt rõ, chưa thử “Chấp nhận điều chỉnh”.

## VI. Chấm điểm trải nghiệm

| Tiêu chí | Điểm / 10 | Lý do |
|---|---:|---|
| Khả năng tìm chức năng | 8 | Menu bên trái có tên tiếng Việt trực tiếp cho tổng quan, kết quả, mục tiêu, kế hoạch, AI, nhiệm vụ và tiến độ. Không tìm thấy học liệu. |
| Dễ học cách sử dụng | 6 | Các màn hình cơ bản dễ hiểu và form có nhãn; mục tiêu không rõ tạo mới/sửa, còn AI không giải thích tốt cách dùng hoặc giới hạn. |
| Hiệu quả thao tác | 5 | Điều hướng nhanh, đánh dấu nhiệm vụ đơn giản; tạo kế hoạch chờ lâu, không hủy được và thất bại hai lần. |
| Chất lượng giao diện | 7 | Hệ thống phân cấp tiêu đề, thẻ và khoảng trắng dễ quét; mobile không tràn ngang, nhưng menu chiếm nhiều chiều cao và nội dung còn tiếng Anh. |
| Tính nhất quán | 5 | Menu và bố cục ổn định giữa trang; ngôn ngữ, trạng thái và cách trình bày dữ liệu không đồng nhất. |
| Phản hồi/lỗi | 5 | Lỗi form rõ; trạng thái đang xử lý có khóa nút. Lỗi AI chỉ báo chung sau thời gian chờ dài, thiếu hủy và hướng xử lý cụ thể. |
| Giá trị thực tế | 4 | Kết quả/tiến độ có ích để nắm tình hình, nhưng thiếu học liệu và hành động hôm nay; AI chưa đủ chính xác/ổn định. |
| Muốn sử dụng lại | 3 | Chưa có lý do rõ để quay lại mỗi ngày nếu kế hoạch AI không chạy và không có bước học tiếp theo. |

## VII. Danh sách cải tiến ưu tiên

| Ưu tiên | Vấn đề | Giải pháp | Lợi ích cho sinh viên | Mức công sức ước tính |
|---|---|---|---|---|
| **P0** | Tạo kế hoạch AI timeout 504 ở cả hai lần thử | Khắc phục runtime; thiết kế timeout, tiến trình, hủy và retry an toàn; chỉ hiện thành công khi có preview hợp lệ | Nhận được kế hoạch khả thi thay vì chờ lâu rồi tự làm thủ công | Lớn |
| **P1** | Không có việc tiếp theo trong ngày | Tổng quan hiển thị một hành động tiếp theo dựa trên nhiệm vụ/mục tiêu; có empty state hữu ích khi kế hoạch đã hoàn tất | Biết mở website lên thì học gì và vì sao | Vừa |
| **P1** | Nhận định AI mâu thuẫn với điểm và chưa có hành động cụ thể | Kiểm tra nhất quán với dữ liệu chuẩn, nêu bằng chứng/độ chắc chắn và gợi ý bước học gắn với chủ đề yếu | Tăng niềm tin và biến kết quả thành quyết định học tập | Vừa–lớn |
| **P1** | Không tìm thấy tài liệu để ôn chủ đề | Nếu có học liệu, liên kết từ kết quả/chủ đề/nhiệm vụ; nếu chưa có, thể hiện rõ để tránh kỳ vọng sai | Chuyển điểm yếu thành nội dung có thể học ngay | Vừa |
| **P2** | Ngôn ngữ Việt/Anh pha trộn; form mục tiêu không thể hiện trạng thái hiện tại | Chuẩn hóa bản dịch và hiển thị mục tiêu hiện tại cùng hành động sửa rõ ràng | Giảm nhầm lẫn, giúp quản lý mục tiêu qua nhiều lần ghé thăm | Nhỏ–vừa |

## VIII. Kết luận sản phẩm

**Nếu là sinh viên thật, tôi chưa muốn dùng website này làm công cụ tự học hằng ngày.** Tôi có thể dùng tổng quan để xem điểm và tiến độ, nhưng không thể dựa vào phân tích AI khi kết luận mâu thuẫn với điểm; lần tạo kế hoạch mới cũng thất bại sau hai lần chờ. Khi tất cả nhiệm vụ hoàn thành, giao diện chưa trả lời câu hỏi “bây giờ nên học gì?”.

**Ba thay đổi làm giá trị tăng nhiều nhất:**

1. Làm cho tạo kế hoạch AI ổn định và có thể khôi phục an toàn khi runtime lỗi.
2. Tạo một bước học tiếp theo rõ ràng trên tổng quan, gắn với mục tiêu và nhiệm vụ.
3. Bảo đảm phân tích AI nhất quán với điểm, giải thích bằng chứng và dẫn tới hành động/tài liệu cụ thể.

### Phạm vi chưa kiểm thử và tác động dữ liệu

- Không tìm thấy đường dẫn học liệu trong giao diện nên không kiểm thử nội dung tài liệu.
- Form phản hồi chỉ được kiểm thử lỗi bắt buộc; không gửi bản ghi vì không thấy thao tác xóa trong giao diện.
- Để kiểm thử mục tiêu và tạo kế hoạch, đã lưu mục tiêu thử “Đạt ít nhất 80 điểm môn JavaScript và Testing trước kỳ thi cuối kỳ”, 8 giờ/tuần, hạn 01/01/2027. Mục tiêu này vẫn hiển thị sau tải lại. Giao diện đã kiểm thử không có thao tác xóa mục tiêu.
- Một nhiệm vụ đã được tạm hoàn tác rồi đánh dấu hoàn thành lại để thử luồng điều chỉnh. Sau tải lại, nhiệm vụ và kế hoạch trở về trạng thái hoàn tất ban đầu; đề xuất AI đã bị từ chối và không được áp dụng.
- Không thử thao tác chấp nhận điều chỉnh, không tạo phản hồi hợp lệ, không thực hiện xóa dữ liệu. Kiểm tra tương phản màu chuyên dụng và các kích thước tablet chưa thực hiện.
