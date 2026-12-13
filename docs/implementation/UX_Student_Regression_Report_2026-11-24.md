# Báo cáo kiểm thử hồi quy UX Student

**Ngày:** 24/11/2026  
**Môi trường:** `http://localhost:3100`, Chromium tích hợp  
**Phạm vi:** Đăng nhập và kiểm thử bằng giao diện, bắt đầu từ trang chủ rồi dùng menu/liên kết; không đọc source, không sửa database, không tạo hay thay đổi dữ liệu.  
**Viewports:** 1366 × 768, 1152 × 705, 375 × 812, 390 × 844.  
**Tài khoản:** Student được cấp trong yêu cầu (không lặp lại thông tin đăng nhập tại đây).

> Ảnh chụp màn hình đã được ghi nhận trực tiếp trong output của phiên browser: dashboard desktop ở hai kích thước, dashboard mobile đóng/mở menu, mục tiêu mobile và danh sách nhiệm vụ mobile. Công cụ chụp browser cung cấp ảnh đính kèm trong phiên, không cung cấp tệp ảnh có thể nhúng/link bền vững trong báo cáo này. Huy hiệu Next.js Dev Tools nổi trên ảnh là công cụ môi trường phát triển, không tính là UI sản phẩm.

## I. Kết luận

| Cải tiến | Kết quả | Kết luận |
|---|---|---|
| **UX-003 — “Hôm nay nên học gì?”** | **PARTIAL** | Khu vực dễ thấy trên desktop; với kế hoạch đã hoàn tất, hiển thị lời chúc và CTA “Xem chủ đề cần củng cố”. CTA mở đúng trang Kết quả học tập. Tuy nhiên không nêu cụ thể chủ đề cần học hoặc lý do chọn chủ đề. Nhánh có việc đang làm, gần/quá hạn và chưa có kế hoạch không có dữ liệu để kiểm chứng. |
| **UX-005 — Việt hóa nhãn trạng thái** | **PARTIAL** | Các nhãn quan sát được đã là tiếng Việt: “Hoàn thành”, “Ưu tiên Cao/Trung bình/Thấp”, “Tốt/Cần củng cố/Cần ưu tiên”. Không thấy enum kỹ thuật ở các trang đã mở. Chỉ có trạng thái hoàn thành trong dữ liệu nhiệm vụ nên TODO/IN_PROGRESS chưa được kiểm chứng. |
| **UX-006 — Quản lý mục tiêu** | **PASS** | Mục tiêu hiện tại tách rõ khỏi form “Tạo mục tiêu mới”; hiển thị 5 giờ/tuần và hạn 1/1/2027. Giải thích hiện chưa hỗ trợ sửa trực tiếp và kế hoạch cũ được giữ đến khi áp dụng kế hoạch khác. Reload vẫn giữ mục tiêu hiện tại. |
| **UX-008 — Menu/responsive mobile** | **PASS** | Menu thu gọn mặc định ở cả hai cỡ mobile, có tên dễ hiểu, trạng thái active, điều hướng được bằng Enter và đóng/mở bằng Space. Không thấy tràn ngang; chọn mục điều hướng đúng. Escape không đóng menu, nhưng nút toggle vẫn là đường đóng rõ ràng. |

**Đánh giá tổng thể:** Có cải thiện thực chất về mục tiêu, nhãn UI và đường dẫn hành động trên dashboard. Dù vậy, dashboard mới trả lời ở mức “đã hoàn tất, xem chủ đề cần củng cố”, chưa cho biết chủ đề cụ thể nào cần học hôm nay. Mobile không tràn ngang nhưng gợi ý dashboard nằm dưới phần chỉ số, cần cuộn mới thấy.

## II. Bảng kiểm thử

| Test ID | Tình huống | Kết quả | Bằng chứng | Nhận xét |
|---|---|---|---|---|
| REG-01 | Mở website, đăng nhập Student | **PASS** | Sau đăng nhập được chuyển vào `/sinh-vien/tong-quan`; tên và menu Student hiển thị. | Không cần nhập URL tính năng. |
| REG-02 | Dashboard trạng thái kế hoạch đã hoàn tất | **PASS** | Có region “Hôm nay nên học gì?”, thông báo đã hoàn thành mọi nhiệm vụ và link “Xem chủ đề cần củng cố”. | Cụ thể hơn dashboard chỉ có thống kê, nhưng lời khuyên chưa nêu chủ đề nào. |
| REG-03 | CTA dashboard dẫn tới chức năng liên quan | **PASS** | Bấm “Xem chủ đề cần củng cố” mở `/sinh-vien/ket-qua-hoc-tap`, hiện bảng kết quả theo chủ đề. | Điều hướng đúng và tận dụng dữ liệu điểm hiện có. |
| REG-04 | Dashboard khi có nhiệm vụ gần hạn/quá hạn | **NOT TESTED** | Dashboard hiện “Không có nhiệm vụ gần hạn” và “Không có nhiệm vụ quá hạn”; chỉ số quá hạn là 0. | Không tự đổi dữ liệu để tạo nhánh thử. |
| REG-05 | Dashboard khi chưa có kế hoạch | **NOT TESTED** | Tài khoản hiện có kế hoạch “Foundations study plan”, trạng thái hoàn thành. | Không có trạng thái empty-plan để xác nhận lời hướng dẫn tạo mục tiêu. |
| REG-06 | Kết quả học tập và phân loại | **PASS** | Kết quả hiển thị “Tốt”, “Cần củng cố”, “Cần ưu tiên”; điểm chủ đề và ngày cập nhật có mặt. | Không thấy GOOD/NEEDS_REINFORCEMENT/PRIORITY. |
| REG-07 | Mục tiêu hiện tại, giờ/tuần, hạn và thông tin không thể sửa | **PASS** | Trang có region “Mục tiêu hiện tại”: “Foundations study plan”, “Build core computing knowledge”, “5 giờ / tuần · Hạn 1/1/2027”; thông báo nói rõ chưa có chỉnh sửa trực tiếp. | Form bên dưới được ghi “Tạo mục tiêu mới”, giờ mặc định 8 và ngày trống; không nhập hoặc gửi form. |
| REG-08 | Reload trang mục tiêu | **PASS** | Sau reload, mục tiêu hiện tại, giờ/tuần, hạn và thông báo giới hạn vẫn còn. | Không có thay đổi dữ liệu do kiểm thử. |
| REG-09 | Tìm bước tiếp theo để quản lý kế hoạch từ trang mục tiêu | **PARTIAL** | Hướng dẫn nói tạo mục tiêu mới để chuẩn bị kế hoạch mới; menu vẫn có “Kế hoạch học tập”. | Phân biệt tạo/sửa rõ, nhưng không có nút đi thẳng sang kế hoạch hoặc hướng dẫn các bước tiếp theo trên cùng màn hình. |
| REG-10 | Trạng thái nhiệm vụ và mức ưu tiên | **PASS** | Ba nhiệm vụ hiển thị “Đã hoàn thành” và “Ưu tiên Cao/Trung bình/Thấp”. | Dữ liệu hiện tại chỉ có nhiệm vụ đã hoàn thành. |
| REG-11 | Enum TODO/IN_PROGRESS | **NOT TESTED** | Không có nhiệm vụ nào ở các trạng thái này trong lần kiểm thử; không thay đổi trạng thái để tạo dữ liệu thử. | Chỉ xác nhận trạng thái COMPLETED đã được Việt hóa. |
| REG-12 | Kế hoạch hiện tại | **PASS** | Mở từ menu; nhiệm vụ hiển thị “Hoàn thành”, thời lượng và hạn hiển thị. | Tên/mô tả kế hoạch và nhiệm vụ còn tiếng Anh; đây là nội dung dữ liệu, không kết luận là enum UI chưa dịch. |
| REG-13 | Tiến độ học tập | **PASS** | Mở từ menu; hiện 3/3 nhiệm vụ, 0 quá hạn, tiến độ thực tế/dự kiến 100%. | Dữ liệu khớp trạng thái hoàn tất đang thấy. |
| REG-14 | Phân tích AI — không chạy inference mới | **PASS** | Mở được từ menu; dữ liệu nền hiển thị “Tốt”, “Cần củng cố”, “Cần ưu tiên”. | Không bấm nút chạy phân tích; không đánh giá chất lượng inference ở vòng này. |
| REG-15 | Điều chỉnh kế hoạch AI — không áp dụng thay đổi | **PASS** | Mở qua link “Điều chỉnh kế hoạch bằng AI”; trang hiển thị kế hoạch và các nhiệm vụ đều “Hoàn thành”. | Không yêu cầu đề xuất vì dữ liệu hiện không có nhiệm vụ cần điều chỉnh; nhánh có đề xuất chưa được thử. |
| REG-16 | Menu mobile 375 × 812 | **PASS** | Menu mặc định thu gọn; nút mở 140 × 44 CSS px; mở ra hai cột link, “Tổng quan” được highlight. | Không thấy nội dung tràn ngang; menu mở làm nội dung chính lùi xuống như dự kiến. |
| REG-17 | Menu mobile 390 × 844 | **PASS** | Menu mặc định thu gọn; mở menu và điều hướng qua các mục hoạt động. | Độ rộng document đo được 375px trong viewport 390px (phần chênh là thanh cuộn), không có overflow ngang. |
| REG-18 | Điều khiển menu bằng bàn phím | **PARTIAL** | Enter mở menu; focus có outline 2px; Space đóng menu; Enter trên link “Tổng quan” điều hướng đúng. Escape không thay đổi trạng thái mở. | Không có Escape dismiss; tác động thấp do nút toggle vẫn luôn có thể dùng. |
| REG-19 | Desktop 1366 × 768 và 1152 × 705 | **PASS** | Đã đặt hai viewport, chụp dashboard ở cả hai; menu desktop hiển thị dạng sidebar, CTA dashboard có trong màn hình. | Không quan sát tràn ngang ở hai kích thước. |
| REG-20 | Đăng xuất | **PASS** | Dùng bàn phím trên nút Đăng xuất; trang chuyển về `/dang-nhap`. | Có request logout bị abort do điều hướng ngay sau đó trong log browser; kết quả quan sát là phiên trở về trang đăng nhập. |
| REG-21 | AI 504 tạo kế hoạch mới | **NOT TESTED** | Không chạy inference mới theo phạm vi hồi quy. | Không dùng kết quả lỗi UX-001 trước đây để quy lỗi cho thay đổi UI hiện tại. |

## III. Đánh giá responsive

| Kích thước | Điều hướng | Nội dung / thao tác | Overflow và ghi chú | Kết luận |
|---|---|---|---|---|
| Desktop 1366 × 768 | Sidebar Student hiện đầy đủ, không cần nút mở menu. | Dashboard hiển thị chỉ số và card “Hôm nay nên học gì?” cùng CTA. | Không quan sát tràn ngang; khu vực gợi ý nổi bật sau nhóm chỉ số. | **PASS** |
| Desktop 1152 × 705 | Sidebar Student vẫn hiện; mục active được tô nền. | Card gợi ý và thông tin kế hoạch hiển thị trên trang. | Không quan sát tràn ngang. | **PASS** |
| Mobile 375 × 812 | Menu thu gọn; nút “Mở menu học tập” dễ nhận biết, kích thước 140 × 44px. Mở menu hiện link có nhãn, mục hiện tại được tô nền. | Nội dung trang xếp một cột. Dashboard cần cuộn xuống qua nhóm chỉ số để thấy card gợi ý. Trang mục tiêu đọc được, thông tin hiện tại tách khỏi form tạo mới. | Document rộng 360px, không rộng hơn viewport; danh sách nhiệm vụ dùng layout thẻ dọc. | **PASS**, có điểm cần cải thiện về thứ tự ưu tiên nội dung. |
| Mobile 390 × 844 | Menu mặc định thu gọn; mở/đóng và chọn route hoạt động. | Danh sách nhiệm vụ xếp thành thẻ, nhãn hạn/ưu tiên/trạng thái đọc được. | Document rộng 375px trong viewport 390px; không thấy cuộn ngang. Card “Hôm nay nên học gì?” bắt đầu khoảng y=916px, dưới vùng nhìn đầu tiên. | **PASS**, gợi ý chưa đủ sớm trong viewport đầu. |

## IV. Vấn đề phát hiện

| Mã | Trang và kích thước | Tái hiện | Mong đợi | Thực tế | Ảnh minh chứng | Mức độ | Đề xuất |
|---|---|---|---|---|---|---|---|
| REG-001 | Dashboard mobile, 375 × 812 và 390 × 844 | Đăng nhập, ở Tổng quan và xem màn hình đầu tiên | Hành động học tiếp theo xuất hiện sớm, không bị các chỉ số đẩy xuống sâu | Card “Hôm nay nên học gì?” nằm sau phần giới thiệu và các thẻ chỉ số; ở 390 × 844 vị trí đầu card khoảng y=916px nên phải cuộn mới thấy. | Ảnh dashboard mobile đóng menu được chụp trong output browser phiên này. | **Medium** | Đưa card “Hôm nay” lên trước hoặc cạnh nhóm chỉ số; trên mobile ưu tiên hành động chính trong viewport đầu. |
| REG-002 | Dashboard, desktop/mobile | Tài khoản có kế hoạch hoàn tất → xem nội dung card và mở CTA | Biết chủ đề cụ thể cần ôn và vì sao | Card chúc mừng và nút xem chủ đề củng cố có ích, CTA mở đúng kết quả; nhưng dashboard không nêu tên chủ đề yếu hay lý do ưu tiên. | Ảnh dashboard desktop 1366 × 768 và 1152 × 705 được chụp trong output browser phiên này. | **Low** | Nếu backend có dữ liệu hợp lệ, nêu 1 chủ đề ưu tiên kèm điểm/giải thích ngắn; nếu không, giữ CTA tổng quát thay vì đoán. |
| REG-003 | Menu Student mobile, 375 × 812 | Mở menu, nhấn Escape | Escape đóng menu hoặc có quy tắc đóng rõ ràng | Escape không đóng; nút toggle vẫn có thể đóng bằng Space hoặc nhấn lại. | Ảnh menu mở mobile được chụp trong output browser phiên này. | **Low** | Cân nhắc hỗ trợ Escape khi focus đang ở menu; không chặn thao tác toggle hiện có. |
| REG-004 | Mục tiêu học tập, mobile 375 × 812 | Mở mục tiêu hiện tại rồi tìm lối sang quản lý kế hoạch | Có hành động trực tiếp tới bước kế tiếp | Hướng dẫn nói tạo mục tiêu mới để chuẩn bị kế hoạch; menu kế hoạch vẫn sẵn có nhưng không có CTA trực tiếp trong card mục tiêu. | Ảnh trang mục tiêu mobile được chụp trong output browser phiên này. | **Low** | Thêm liên kết rõ “Đi tới kế hoạch học tập” bên cạnh giải thích nếu phù hợp với luồng đã duyệt. |
| REG-005 | Kế hoạch/nhiệm vụ, desktop và mobile | Duyệt tên và mô tả nội dung hiện có | Sinh viên dễ đọc nội dung nhất quán | Nhãn trạng thái/ưu tiên đã Việt hóa; tiêu đề và mô tả được lưu như “Foundations study plan”, “Review sorting”, “Build core computing knowledge” còn tiếng Anh. Chưa có bằng chứng đây là lỗi nhãn UI; chúng có thể là nội dung dữ liệu. | Ảnh danh sách nhiệm vụ mobile được chụp trong output browser phiên này. | **Low** | Nếu đây là dữ liệu seed được giới thiệu cho sinh viên Việt Nam, cân nhắc bản địa hóa dữ liệu mẫu; không thay thế nội dung người dùng/AI một cách âm thầm. |

## V. So sánh trước và sau

Đối chiếu với [báo cáo UX trước cải tiến](./UX_Student_Exploratory_Test_Report_2026-11-24.md). Các so sánh dưới đây là định tính; không lấy khác biệt dữ liệu người dùng làm bằng chứng cho thay đổi UI.

| Tiêu chí | Trước cải tiến | Quan sát sau cải tiến | Nhận định |
|---|---|---|---|
| Khả năng tìm chức năng | 8/10; menu Student dễ tìm. | Menu vẫn có các mục cùng vị trí; trên mobile có nút “Mở menu học tập” và route active rõ. | Không có bằng chứng thay đổi discoverability tổng thể; cải thiện cách nén menu cho mobile. |
| Chất lượng giao diện | 7/10; hierarchy và khoảng trắng dễ quét, mobile menu chiếm chiều cao. | Cách bố cục desktop nhìn nhất quán; menu mobile đã thu gọn, card “Hôm nay” nổi bật khi cuộn tới. | Cải thiện mobile navigation; không đủ bằng chứng để nâng điểm chất lượng thị giác toàn sản phẩm. |
| Hiệu quả thao tác | 5/10; thiếu hành động hôm nay. | Có CTA từ dashboard sang kết quả; điều hướng bằng menu và bàn phím hoạt động. | Cải thiện một bước; card gợi ý vẫn nằm dưới fold trên mobile và không chỉ rõ chủ đề. |
| Dễ hiểu của mục tiêu | Trước đó form được mở trống, không thấy mục tiêu hiện tại hay cách sửa. | Có khối mục tiêu hiện tại, số giờ, hạn và giải thích rõ không thể sửa trực tiếp; reload vẫn giữ thông tin. | Cải thiện rõ rệt và được xác nhận bằng browser. |
| Biết việc cần làm tiếp theo | Trước đó không có lời khuyên cho kế hoạch đã hoàn thành. | Có chúc mừng và link xem chủ đề cần củng cố; link mở đúng trang điểm. | Cải thiện thực chất nhưng chưa đủ cụ thể để biết nên học chủ đề nào ngay. |
| Trải nghiệm mobile | Trước đó menu hiện thành nhiều hàng và đẩy nội dung xuống. | Menu thu gọn, có trạng thái active và hỗ trợ Enter/Space; không tràn ngang ở 375/390px. | Cải thiện rõ; Escape chưa đóng menu và card gợi ý vẫn dưới fold. |

Điểm số baseline của báo cáo cũ là dữ liệu định tính của phiên trước, không có bộ tác vụ lặp lại hoàn toàn giống nhau. Nhánh chưa có kế hoạch, nhiệm vụ gần hạn và nhiệm vụ đang làm không xuất hiện trong dữ liệu hiện tại nên không thể so sánh các nhánh đó.

## VI. Các cải tiến tiếp theo

| Ưu tiên | Vấn đề | Giải pháp | Lợi ích cho sinh viên | Công sức |
|---|---|---|---|---|
| **P1** | Gợi ý dashboard xuống thấp trên điện thoại | Đưa card “Hôm nay” lên trước nhóm chỉ số ở breakpoint mobile. | Thấy việc cần làm ngay khi mở ứng dụng. | Nhỏ |
| **P1** | Gợi ý hoàn tất chưa chỉ rõ chủ đề ưu tiên | Dùng kết quả học tập hiện có để đưa ra một chủ đề, điểm và lý do ngắn; không tự suy diễn nếu dữ liệu thiếu. | Giảm thao tác tìm kiếm và giúp bắt đầu học ngay. | Vừa |
| **P2** | Trang mục tiêu không có lối tắt sang kế hoạch | Thêm CTA điều hướng đến kế hoạch bên cạnh hướng dẫn tạo mục tiêu mới, bảo toàn trạng thái form khi quay lại nếu phù hợp. | Rõ đường đi tiếp theo sau khi xem mục tiêu. | Nhỏ–vừa |
| **P3** | Escape không đóng menu mobile | Hỗ trợ Escape khi focus trong menu và trả focus về nút toggle. | Có thêm cách đóng thuận tiện cho bàn phím. | Nhỏ |
| **P3** | Dữ liệu mẫu bằng tiếng Anh | Nếu dữ liệu đó là seed/demo cho sinh viên Việt Nam, cung cấp nội dung mẫu tiếng Việt có chủ đích. | Giảm cảm giác sản phẩm chưa hoàn thiện. | Nhỏ–vừa |

## VII. Kết luận cuối

**Nếu là sinh viên thật, tôi sẵn sàng tiếp tục sử dụng để xem kết quả, tiến độ và mục tiêu; tôi chưa xem đây là công cụ tự học hằng ngày hoàn chỉnh.** Mục tiêu hiện tại đã dễ hiểu hơn, trạng thái ít phải giải mã hơn và dashboard có một lối đi tiếp theo. Tuy nhiên, khi kế hoạch đã hoàn tất, tôi vẫn phải bấm sang kết quả rồi tự chọn chủ đề; mobile cũng không đưa gợi ý vào màn hình đầu tiên.

**Ba thay đổi tiếp theo có giá trị nhất:**

1. Đưa hành động học hôm nay lên cao trên dashboard mobile.
2. Nêu một chủ đề ưu tiên cụ thể cùng bằng chứng/lý do, lấy từ kết quả học tập có sẵn.
3. Thêm CTA quản lý kế hoạch ngay tại khối mục tiêu hiện tại.

**Dữ liệu và giới hạn:** Không nhập mục tiêu, không cập nhật nhiệm vụ, không tạo phản hồi và không chạy inference mới. Đã reload trang mục tiêu để xác nhận mục tiêu hiện tại vẫn tồn tại. Không có nhiệm vụ gần hạn/quá hạn/đang làm và kế hoạch hiện hữu đã hoàn tất; các nhánh tương ứng là NOT TESTED. Đăng xuất kết thúc ở trang `/dang-nhap`; browser log ghi request logout bị abort do điều hướng ngay sau khi thao tác, nên kết luận chỉ dựa trên trang đăng nhập quan sát được. Lỗi tạo kế hoạch HTTP 504 từ phiên trước không được thử lại và không được quy kết cho các thay đổi UI trong vòng hồi quy này.
