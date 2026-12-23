# CP-011 — Giáo viên đề xuất luyện tập theo chủ đề

**Status:** OWNER AUTHORIZED IMPLEMENTATION — yêu cầu trực tiếp trong hội thoại ngày 2026-12-21.  
**Created:** 2026-12-21  
**Author:** Codex  
**Trigger:** Mở rộng phân hệ giáo viên để tạo đề xuất luyện tập cho từng sinh viên theo chủ đề, có thể soạn ngay từ kết quả phân tích lớp bằng AI. Kiểm tra khả năng sinh viên nhận đề xuất trong hệ thống hiện tại.

## 1. Mục tiêu và phạm vi

Giáo viên chuyển nhận định về điểm yếu hoặc vấn đề tiến độ thành một đề xuất luyện tập cụ thể, phù hợp với nhu cầu của từng sinh viên. Sinh viên vẫn chủ động lựa chọn cách thực hiện việc tự học.

Phạm vi A gồm phân hệ Teacher: tạo, chỉnh sửa, lưu, quản lý, đính kèm tài liệu và sao chép nội dung đề xuất để chia sẻ trực tiếp. Phương án B bổ sung việc gửi trong ứng dụng, sinh viên nhận tài liệu, thực hiện luyện tập và tự xác nhận hoàn thành. Đề nghị triển khai A+B theo hai đợt trong cùng chức năng để tạo được luồng hỗ trợ học tập thực tế. Thay đổi Student giới hạn ở điểm nhận đề xuất, tải tài liệu và xác nhận việc luyện tập; cần owner chốt trước khi triển khai.

Một đề xuất gồm một sinh viên và một Topic. Có thể chọn cùng một Topic cho nhiều sinh viên bằng cách tạo từng đề xuất độc lập. Trong cùng một đề xuất, giáo viên có thể kết hợp hướng dẫn nhập trực tiếp, Lesson có sẵn, PDF và Quiz tự tạo. Quiz tự tạo hỗ trợ câu một đáp án đúng và câu nhiều đáp án đúng, mỗi câu có bốn lựa chọn A–D. Quiz của Lesson dùng cơ chế chấm hiện có; Quiz tự tạo cần thêm luồng chấm tương ứng với loại câu hỏi. Bài tập trong tệp do sinh viên tự luyện và tự xác nhận. Giao hàng loạt, ngân hàng đề mới, nộp bài làm để giáo viên chấm, AI chấm bài từ tệp, nhắn tin hai chiều, thông báo đẩy và đưa đề xuất vào StudyPlan được để lại cho các đề xuất sau nếu có nhu cầu.

### 1.1. Trao đổi bổ sung ngày 2026-12-21

- Owner đồng ý thêm tab **Đề xuất luyện tập** trong phạm vi lớp Teacher.
- Owner yêu cầu thời lượng luyện tập và ngày mục tiêu ở dạng đề xuất, có thể điều chỉnh. Thiết kế dưới đây đề nghị quyền chỉnh của Teacher và cách Student thực hiện theo nhịp học riêng.
- Owner hỏi khả năng tải tệp và cách sinh viên thực hiện/chấm điểm. Thiết kế bổ sung phương án đính kèm tài liệu và hai loại luyện tập ở §4.3, §5.1; đây là đề xuất để chốt phạm vi, chưa phải phê duyệt triển khai.
- Owner chốt form kết hợp cả ba nguồn luyện tập (hướng dẫn nhập trực tiếp, Lesson có sẵn, tệp đính kèm) trong cùng một đề xuất. Owner yêu cầu điền sẵn thời lượng và ngày mục tiêu đề xuất khi mở form, có thể chỉnh sửa. Quy tắc mặc định cụ thể và cách chọn Quiz được đề nghị ở §4.3–4.4; phương án tự tạo Quiz được trình bày riêng ở §5.2 để owner quyết định.
- Trong yêu cầu bổ sung tiếp theo, owner yêu cầu đưa vào kế hoạch Quiz tự tạo với bốn lựa chọn A–D, mặc định một đáp án đúng, hỗ trợ câu nhiều đáp án và ghi rõ hướng dẫn dưới câu hỏi. Owner đồng ý nút **Xem trước cho sinh viên** và việc kết hợp hướng dẫn + Lesson có sẵn + PDF + Quiz tự tạo trong cùng đề xuất. Đây là phạm vi cần có trong kế hoạch; phê duyệt triển khai tổng thể CP-011 vẫn theo §10.

## 2. Lý do đề xuất và kết quả kiểm tra hệ thống

R3 `FR-TEA-006` cho phép AI gợi ý ôn lại Topic, giao bài thực hành và theo dõi nhóm sinh viên. `FR-TEA-002` và `BR-038` giới hạn chi tiết sinh viên của giáo viên ở phạm vi quan sát. Do đó chức năng tạo và gửi đề xuất là nghiệp vụ mới.

### 2.1. Bằng chứng từ mã nguồn tại thời điểm lập đề xuất

| Thành phần | Hiện trạng |
|---|---|
| [ClassAnalysis](../../../apps/web/app/giao-vien/lop-hoc/[classId]/phan-tich-ai/class-analysis.tsx) | Hiển thị kết quả AI, `Lưu báo cáo`, sau đó có CTA `Xem lịch sử`. Kết quả AI vẫn hiện trên màn hình sau khi lưu. Chưa có form chuyển đề xuất AI thành nội dung luyện tập. |
| [TeacherAnalysisResponseDto](../../../apps/api/src/teacher/teacher-analysis.dto.ts) và [structured evidence](../../../apps/api/src/teacher/teacher-analysis-evidence.ts) | `recommendations` public chỉ có `title`, `description`. `weakTopics` có `topicId`; `attentionGroups` có `studentIds`. Một đề xuất cấp lớp không tự xác định cặp sinh viên–Topic yếu. CP-004 đã xử lý dữ kiện có cấu trúc phía backend. |
| [TeacherReportService](../../../apps/api/src/teacher/teacher-report.service.ts) | Save dùng `analysisRef`, tạo snapshot report bền vững và consume context trong transaction. Retry hợp lệ trả cùng report. History giữ nguyên snapshot. |
| [Student detail của Teacher](../../../apps/web/app/giao-vien/lop-hoc/[classId]/sinh-vien/[studentId]/student-detail.tsx) | Đã có phân nhóm Course → Topic → điểm và nhiệm vụ trong kế hoạch hiện tại theo CP-006/007. Có thể bổ sung lối vào form ở khu vực Topic. |
| [Prisma schema](../../../apps/api/prisma/schema.prisma) | Có `Course`, `Topic`, `Lesson`, `Quiz`, `QuizAttempt`, `StudyPlan`, `StudyTask`, `ClassAnalysisReport`, `Feedback`; chưa có đề xuất luyện tập, hộp thư hoặc thông báo gửi từ Teacher đến Student. |
| Tệp tài liệu | Khảo sát Prisma, API và giao diện hiện hành chưa tìm thấy entity lưu tệp bài học, endpoint multipart/upload/download tài liệu hay cơ chế lưu trữ tệp học tập. `Lesson` chứa nội dung văn bản trong database. SRS ngoài phạm vi MVP có nêu upload PDF hỏi đáp; đính kèm tệp cho đề xuất là nghiệp vụ tài liệu mới, không phải luồng hỏi đáp AI. |
| [StudentNavigation](../../../apps/web/app/sinh-vien/student-navigation.tsx), [StudentDashboard](../../../apps/web/app/sinh-vien/tong-quan/student-dashboard.tsx), [StudentTasksService](../../../apps/api/src/student/student-tasks.service.ts) | Có Tổng quan, Bài học, Nhiệm vụ, tiến độ và phân tích AI. Student tasks chỉ truy vấn task thuộc current StudyPlan của sinh viên đăng nhập. Chưa có nơi nhận đề xuất của Teacher. |
| [FeedbackController](../../../apps/api/src/feedback/feedback.controller.ts) | Chức năng Gửi phản hồi là gửi feedback về hệ thống cho Admin, chỉ có POST tạo feedback, không có người nhận là sinh viên. |
| [StudentLessonsService](../../../apps/api/src/student/student-lessons.service.ts) | Theo CR-007 và CR-008, sinh viên có thể học Lesson đã publish và làm Quiz bằng luồng sẵn có, kể cả khi chưa có StudyPlan. Backend chấm theo đáp án, tính điểm thang 100, lưu từng `QuizAttempt`, trả lời giải và Topic mastery. API Lesson hiện giới hạn role Student. Teacher cần API đọc danh mục tài liệu của riêng mình. |
| Quiz gắn với Lesson | Prisma có `Lesson.quiz` tùy chọn và `Quiz.lessonId` unique (mỗi Lesson tối đa một Quiz). `apps/api/prisma/seed.ts` tạo các Quiz/QuizQuestion; mã nguồn Teacher và Admin controller hiện hành chưa có API để giáo viên tạo Quiz hay chỉnh câu hỏi. Teacher có thể chọn Lesson có Quiz để đề xuất dùng bài Quiz sẵn có khi bổ sung API danh mục, hoặc cần nghiệp vụ tạo Quiz riêng mới nếu muốn tự biên soạn. |

Kết luận kiểm tra: giáo viên lưu báo cáo AI hoặc lưu một đề xuất mới trong phân hệ Teacher thì sinh viên chưa tự nhận được nội dung đó trong ứng dụng. Có thể tận dụng bài học và quiz hiện có để làm tài liệu luyện tập; kênh nhận đề xuất phải bổ sung theo phương án B nếu được duyệt. CR-008 quy định Student mastery từ AssessmentResult và QuizAttempt, trong khi Teacher giữ công thức đánh giá hiện hành. Vì vậy kết quả quiz không mặc nhiên đồng nghĩa với việc Teacher thấy điểm chủ đề thay đổi trên dashboard.

## 3. Traceability

| Loại | Tham chiếu hiện hành | Tác động đề xuất |
|---|---|---|
| Mục tiêu / yêu cầu Teacher | `OBJ-02`, `FR-TEA-002`, `FR-TEA-005/006/007/008` | Bổ sung hành động hỗ trợ, soạn từ kết quả AI và quản lý danh sách đề xuất. |
| Use Case | `UC-TEA-002`, `UC-TEA-005/006/007/008` | Thêm UC Teacher tạo/chỉnh/lưu/chốt/xem đề xuất; sử dụng phân tích AI như nguồn tham khảo. ID mới sẽ được cấp khi phê duyệt. |
| Quyền | `BR-002`, `BR-012`, `BR-019`, `BR-038` | Teacher tạo dữ liệu đề xuất thuộc lớp mình phụ trách và sinh viên thuộc lớp đó. Bổ sung quyền ghi cho nghiệp vụ mới; thông tin điểm và StudyPlan tiếp tục chỉ đọc. |
| AI và lịch sử | `BR-007`, `BR-004`, `BR-010`, `BR-045`, `OD-45`, `AI-REQ-013`, AI Contract §11, CP-004 | Teacher duyệt nội dung; báo cáo gốc vẫn là snapshot; giữ contract AI và một external attempt hiện hành. |
| REST Teacher | `API-TEA-STUDENT-001/002`, `API-TEA-ANALYSIS-001`, `API-TEA-REPORT-001`, `API-TEA-HISTORY-001/002` | Dùng lại API roster, chi tiết, phân tích và lưu báo cáo; thêm API riêng cho đề xuất và danh mục tài liệu Teacher. |
| Màn hình Teacher | `SCR-TEA-004`, `SCR-TEA-005`, `SCR-TEA-006` | Thêm form ở chi tiết sinh viên và ngay trong phân tích AI; thêm tab quản lý đề xuất ở lớp. History vẫn hiển thị bản gốc. |
| Student | `FR-STU-001/006/007/008/009`, `UC-STU-001/006/007/008/009`, `BR-001/005/006/024/025/027`, CR-007, CR-008 | Phương án A dùng các link Lesson hiện có. Phương án B bổ sung nhận đề xuất, tải tệp và tự xác nhận hoàn thành; dùng lại quiz, giữ quy tắc kế hoạch, task và mastery. |
| REST và UI Student (chỉ B) | `API-STU-DASH-001`, `API-STU-TASK-001/002`, `SCR-STU-001`, `SCR-STU-006` | Thêm API đọc/tải tài liệu/xác nhận đề xuất của chính mình và một mục hiển thị trong Tổng quan; task/plan giữ contract hiện tại. |
| Feedback | `FR-FB-001`, `UC-FB-001`, `BR-013`, `API-FB-001`, `SCR-FB-001` | Feedback về sản phẩm vẫn thuộc luồng Admin. Đề xuất luyện tập có entity và ngữ nghĩa riêng. |

## 4. Thiết kế luồng đề xuất

### 4.1. Giáo viên chủ động tạo từ chủ đề của sinh viên

1. Mở lớp phụ trách, chọn sinh viên và mở Course → Topic trong chi tiết sinh viên.
2. Bấm **Tạo đề xuất luyện tập** tại Topic. Mở form với lớp, sinh viên và Topic đã chọn. Tab mới **Đề xuất luyện tập** của lớp cũng có nút tạo thủ công, hỗ trợ chọn Topic cả khi sinh viên chưa có kết quả hay kế hoạch.
3. Nhập mục tiêu, hướng dẫn luyện tập, chọn một Lesson đã xuất bản thuộc Topic nếu có, chọn chế độ Quiz (tự luyện, Quiz sẵn có hoặc tự tạo), đính kèm tài liệu từ máy. Hướng dẫn, Lesson, PDF và Quiz tự tạo có thể cùng tồn tại trong một đề xuất. Thời lượng và ngày mục tiêu đã được điền sẵn theo mặc định §4.3; Teacher chỉnh theo khối lượng bài thực tế khi soạn và xem trước.
4. Bấm **Lưu nháp** để lưu và tiếp tục chỉnh sửa sau. Bấm **Hoàn tất đề xuất** sau khi xác nhận nội dung cuối cùng. Ở phạm vi A, giáo viên có thể sao chép nội dung cùng đường dẫn bài học để chia sẻ. Trạng thái hoàn tất chỉ xác nhận nội dung đã được giáo viên chuẩn bị.

### 4.2. Tạo ngay từ kết quả AI, trong lần làm việc hiện tại

1. Giáo viên mở Phân tích AI của lớp và chạy luồng hiện tại.
2. Khi kết quả hợp lệ, mỗi mục **Đề xuất hỗ trợ** có nút **Tạo đề xuất luyện tập**. Nút này mở cùng form ở màn hình đang xem, cả trước và sau khi lưu báo cáo.
3. Form hiển thị tiêu đề và mô tả AI ở vùng tham khảo riêng dành cho Teacher. Điền sẵn tiêu đề luyện tập nếu thích hợp. Teacher chọn sinh viên, Topic, Lesson và viết/chỉnh nội dung hướng dẫn dành riêng cho sinh viên. Có thể gợi ý danh sách Topic yếu và sinh viên cần chú ý từ dữ liệu đã xác thực. Với một hàng Topic có `topicId` rõ ràng, có thể chọn sẵn Topic. Khi chưa có tham chiếu cụ thể trong kết quả, Teacher xác nhận lựa chọn thủ công. Điểm trung bình cấp lớp và dữ liệu của sinh viên khác chỉ có trong vùng tham khảo nội bộ.
4. Nếu báo cáo đã lưu, dùng `reportId` trả về từ thao tác Save để lưu liên kết nguồn. Nếu chưa lưu, form có hành động rõ ràng **Lưu báo cáo và lưu nháp** hoặc **Lưu báo cáo và hoàn tất đề xuất**. Frontend gọi Save hiện hành với `analysisRef` trước, rồi dùng report ID để lưu đề xuất. Giáo viên vẫn ở form trên trang phân tích. Khi report đã lưu nhưng lưu đề xuất thất bại, giữ form và report ID để thử lại; giao diện báo rõ hai kết quả. Hai thao tác có trạng thái thành công độc lập.
5. Backend kiểm tra report thuộc lớp, vị trí của recommendation trong report, quyền và dữ liệu đích. Vị trí recommendation chỉ được hiểu trong snapshot report bất biến. Form chịu lỗi context hết hạn: giữ nội dung đã nhập, cho giáo viên lựa chọn phân tích lại hoặc chủ động lưu dưới nguồn thủ công. Giữ quy tắc chống trùng của Save và bổ sung chống trùng cho đề xuất mới.
6. Sau khi lưu, giáo viên có thể tạo thêm một đề xuất cho sinh viên khác từ chính kết quả đang hiển thị hoặc mở tab quản lý đề xuất. History phục vụ xem lại và kiểm tra nguồn nếu cần.

Ý nghĩa của **Chỉnh sửa** là chỉnh bản đề xuất luyện tập do giáo viên chuẩn bị. **Lưu báo cáo** vẫn lưu kết quả AI nguyên gốc từ backend. **Lưu nháp/Hoàn tất đề xuất** thao tác trên record khác với báo cáo. Thiết kế này giữ dữ liệu phân tích kiểm chứng được, đồng thời cho Teacher chủ động biên tập trước khi chia sẻ.

### 4.3. Nội dung form chung

| Trường | Quy tắc đề nghị |
|---|---|
| Lớp | Theo lớp trong route, kiểm tra quyền tại backend. |
| Sinh viên | Bắt buộc; chọn một người đang thuộc lớp, ACTIVE. |
| Course / Topic | Topic bắt buộc; Course xác định theo Topic thực tế. |
| Tiêu đề | Bắt buộc; có thể điền từ tiêu đề AI và chỉnh sửa. |
| Mục tiêu và hướng dẫn luyện tập | Bắt buộc; plain text do Teacher xác nhận, gồm nội dung bài cần làm. Có thể kèm tên tài liệu. |
| Bài học liên kết | Tùy chọn một Lesson đã publish thuộc đúng Topic. Teacher có thể chọn Lesson cùng với hướng dẫn và tệp đính kèm. |
| Quiz đi kèm bài học | Nếu Lesson có Quiz, hiển thị tên Quiz, số câu, nút/checkbox `Đề xuất làm quiz` (mặc định bật khi có Quiz khả dụng, có thể bỏ chọn). Nếu Lesson không có Quiz, hiển thị `Bài học chưa có quiz`. Teacher có thể chọn Lesson khác hoặc tiếp tục với hướng dẫn và tài liệu. |
| Quiz tự tạo | Teacher chọn chế độ `Tự tạo quiz` để soạn câu hỏi và đáp án trong form; mỗi câu bốn lựa chọn A–D, chọn loại một đáp án hoặc nhiều đáp án. Lesson và PDF đã chọn vẫn có trong đề xuất. Chi tiết §5.2–5.4. |
| Tệp luyện tập | Tùy chọn; tệp bài tập hoặc tài liệu hướng dẫn riêng của đề xuất, kết hợp được với Lesson và hướng dẫn nhập trực tiếp. Đề nghị bắt đầu với một PDF tối đa 10 MiB; bổ sung Word hoặc nhiều tệp nếu owner cần. Teacher có thể thay/xóa tệp khi còn ở draft. |
| Thời lượng luyện tập dự kiến | Khi mở form mới, điền sẵn 30 phút (mặc định đề nghị). Nếu có Lesson được chọn và có `expectedMinutes` hợp lệ, điền thời lượng Lesson vào trường khi Teacher chưa tự chỉnh. Hiển thị số phút và cho Teacher chỉnh thành số nguyên dương; khi có tệp hoặc bài tập viết tay, Teacher điều chỉnh tổng thời gian theo độ khó thực tế. |
| Ngày mục tiêu đề xuất | Khi mở form mới, điền sẵn ngày hiện tại ở múi giờ hiển thị của Teacher + 7 ngày (mặc định đề nghị). Teacher có thể chỉnh bằng bộ chọn ngày. Mốc dùng để định hướng tự học. Sinh viên luyện tập cả trước và sau mốc ngày này. Chốt giới hạn DTO và ngữ nghĩa ngày lịch trong contract. |
| Nguồn | `MANUAL` hoặc nguồn AI gồm report ID và vị trí recommendation. Backend kiểm tra và lưu; hiển thị thông tin nguồn cho Teacher. |

Hiển thị form theo Editorial Tech, label rõ, lỗi ngay cạnh field, trạng thái lưu/đang lưu/lỗi dễ hiểu, điều khiển bằng bàn phím, hỗ trợ màn hình nhỏ và thao tác Hủy/Quay lại. Kiểm tra khi chuyển sang phân tích mới trong lúc form còn dữ liệu chưa lưu để tránh mất nội dung đã nhập.

**Tài liệu luyện tập:** Teacher đính kèm tệp vào đề xuất, song song với tùy chọn liên kết Lesson trong danh mục dùng chung. Một tài liệu PDF có thể chứa câu hỏi thực hành, nội dung ôn tập hoặc hướng dẫn. Khi tạo đề xuất từ AI, tệp do Teacher tự chọn. Việc lưu tài liệu cần API và storage mới. Tệp được tải xuống qua backend có phân quyền; phần nội dung AI vẫn dùng kết quả phân tích đã kiểm chứng.

**Điều chỉnh lịch:** Cả hai giá trị được điền sẵn để Teacher có thể dùng ngay hoặc chỉnh sửa. Dữ liệu đề xuất hiện hành của AI chỉ có tiêu đề/mô tả; mặc định ngày và thời lượng lấy từ quy tắc form/metadata bài học, kể cả khi mở form từ kết quả AI. Việc đổi Lesson chỉ cập nhật gợi ý thời lượng khi Teacher chưa sửa trường; đổi Topic, mở lại nháp hoặc tải lại trang giữ giá trị đã lưu/chỉnh. Với B, đề nghị cho phép cập nhật riêng thời lượng và ngày mục tiêu của bản đã gửi khi Student chưa xác nhận hoàn thành; màn hình Student phản ánh giá trị mới sau khi tải lại. Lưu thời điểm cập nhật, giữ nội dung đã gửi, và chặn race giữa cập nhật lịch và xác nhận hoàn thành bằng điều kiện cập nhật/transaction. Student tự lựa chọn thời điểm thực tế để luyện, có thể hoàn thành sau ngày mục tiêu. Nếu cần Student lưu lịch riêng hoặc đề nghị đổi lịch với giáo viên, đó sẽ là một hành vi bổ sung cần quyết định.

### 4.4. Chọn Quiz sẵn có ngay trong form

1. Teacher chọn Topic; danh mục Lesson hiển thị tên, thời lượng, có/không có Quiz. Backend chỉ trả Quiz ID, title, số câu và trạng thái khả dụng; hiện không cần trả đáp án để lựa chọn.
2. Teacher chọn Lesson. Nếu Lesson có Quiz khả dụng, vùng Quiz trong form hiện tên và số câu, kèm lựa chọn `Đề xuất làm quiz` đã bật. Teacher có thể bỏ chọn nếu mục đích chỉ là đọc bài hoặc tự làm PDF. Khi đổi Lesson, xác định lại Quiz tương ứng.
3. Khi bật lựa chọn, lưu liên kết Quiz chính xác của Lesson. Backend kiểm tra Lesson thuộc Topic, đang publish, Quiz thuộc Lesson và có đủ dữ liệu câu hỏi để làm. Nếu Quiz không khả dụng khi lưu/gửi, trả lỗi rõ để Teacher chọn lại.
4. Student mở đề xuất sẽ có nút **Mở bài học** và nút **Làm quiz** nếu Teacher chọn đề xuất Quiz. Nút dùng route Student Quiz hiện có; không cần Teacher tạo lại câu hỏi. Nếu Lesson không có Quiz, sinh viên vẫn có thể đọc, tải PDF, làm theo hướng dẫn và tự xác nhận.
5. Kết quả quiz hiện có chỉ được hiển thị trong quản lý đề xuất khi Quiz được chọn. Form tạo đề xuất từ AI dùng chính luồng lựa chọn Quiz này.

### 4.5. Quản lý đề xuất trong lớp (A)

Tab **Đề xuất luyện tập** thuộc `/giao-vien/lop-hoc/[classId]` (route đề nghị `/de-xuat-luyen-tap`). Danh sách có sinh viên, Topic, tiêu đề, nguồn thủ công/AI, trạng thái, ngày tạo và ngày mục tiêu. Tìm theo sinh viên, lọc Topic và trạng thái; mở chi tiết, chỉnh sửa bản nháp, hoàn tất và sao chép nội dung. Trạng thái `DRAFT` → `READY`; nội dung READY có thể đưa về DRAFT để chỉnh lại trong phạm vi A. Giáo viên được xem đề xuất do mình tạo trong lớp mình đang phụ trách. Khi sinh viên đã rời lớp, hiển thị lịch sử nội bộ theo quyền Teacher hiện tại và chặn chỉnh/hoàn tất/chia sẻ lại; chính sách xem record cũ cần phê duyệt cùng quy tắc quyền. Khi lớp đổi giáo viên, giáo viên cũ mất quyền truy cập lớp.

### 4.6. Giao diện tìm và xem trước bài học

Form có nút **Chọn bài học**. Nút mở hộp chọn có tìm kiếm và xem trước để Teacher duyệt tài liệu mà không cần nhớ tên bài. Course và Topic đã chọn ở đề xuất là context cố định của hộp chọn, danh sách chỉ gồm Lesson publish thuộc đúng Topic. Thay đổi Topic tại form sẽ yêu cầu chọn lại Lesson/Quiz không còn phù hợp, giữ phần hướng dẫn và tệp đã nhập.

Nội dung minh họa dưới đây thể hiện bố cục. Tên, số câu, mô tả và thời lượng khi triển khai lấy từ database thực tế.

```text
CHỌN BÀI HỌC                                      [Đóng]
Môn học  Cơ sở dữ liệu       Chủ đề  SQL JOIN

Tìm theo tên hoặc mô tả bài học
[Nhập từ khóa…                                      ]
Quiz  [Tất cả / Có quiz / Chưa có quiz]

INNER JOIN và LEFT JOIN
Kết hợp dữ liệu từ hai bảng qua khóa liên quan.
25 phút · Quiz 5 câu                     [Xem nội dung]
                                        [Chọn bài này]

[Trang trước]          Trang 1           [Trang sau]
```

- Khi từ khóa trống, hiển thị các Lesson trong Topic để Teacher có thể duyệt. API tìm theo tên/mô tả, lọc khả dụng Quiz, phân trang và thứ tự ổn định. Teacher có thể bỏ từ khóa/bộ lọc khi không thấy kết quả; Topic chưa có Lesson có trạng thái riêng và cho quay lại soạn bằng hướng dẫn/tệp.
- **Xem nội dung** mở vùng xem trước trong cùng hộp chọn, gồm mô tả, lý thuyết, ví dụ, hướng dẫn thực hành và metadata Quiz. Có thao tác quay lại danh sách, giữ từ khóa/bộ lọc và vị trí chọn. Teacher đọc qua API Teacher được cấp quyền; frontend không gọi Student-only API bằng tài khoản Teacher.
- **Chọn bài này** đóng hộp chọn và hiển thị thẻ Lesson trong form với Course/Topic, tên, thời lượng, thông tin Quiz cùng nút **Xem nội dung**, **Đổi bài**, **Bỏ chọn**. Thẻ giúp Teacher kiểm tra lại lựa chọn trước khi gửi.
- Hộp chọn có trạng thái tải/lỗi/thử lại, hỗ trợ bàn phím, quản lý focus và quay lại nút mở khi đóng. Trên màn hình nhỏ, hiển thị danh sách/xem trước lần lượt trong một vùng rộng, giữ thông tin đang tìm.

API tài liệu Teacher cần mở rộng phần danh mục ở §6.2 để hỗ trợ tìm kiếm/lọc/phân trang và thêm endpoint xem trước Lesson có phân quyền, chỉ trả nội dung cùng metadata Quiz cần thiết cho bước này.

## 5. Quyết định về việc sinh viên nhận đề xuất

| | A — chỉ phân hệ Teacher (phạm vi trước mắt) | B — nhận trực tiếp trong ứng dụng (đề nghị nếu cần giao thật) |
|---|---|---|
| Teacher | Soạn, chỉnh, lưu, hoàn tất, tải tài liệu, sao chép để chia sẻ trực tiếp. | Toàn bộ A, thêm nút `Gửi cho sinh viên` có xác nhận và theo dõi tự xác nhận hoàn thành. Nếu có quiz liên kết, đề nghị hiển thị kết quả quiz gần nhất phát sinh sau thời điểm gửi. |
| Student | Có thể nhận nội dung/tệp qua kênh do giáo viên tự chọn và mở Lesson hiện có sau khi đăng nhập. | Thấy đề xuất đã gửi ở mục `Đề xuất từ giáo viên` trên Tổng quan học tập, gồm nội dung, giáo viên, Topic, thời lượng/ngày gợi ý, tệp và link Lesson nếu có. Tự xác nhận đã luyện tập. |
| API / UI Student | Không thay đổi. | Thêm API đọc, tải tệp và tự xác nhận của chính Student tại khu vực hiển thị trên màn hình hiện có. Tải lại qua cơ chế fetch/query đang dùng. |
| Trạng thái | `DRAFT` / `READY`. | Thêm `PUBLISHED` và `publishedAt`; chỉ hiển thị `Đã gửi` khi bản ghi đã được publish và Student có thể truy vấn. |
| Tiến độ | Giữ StudyPlan/Task, điểm và công thức hiện hành. | Như A; ghi nhận hoàn thành đề xuất riêng qua `completedAt`, phân biệt tự xác nhận và kết quả quiz thực tế. |

Phương án B giới hạn phần Student ở việc nhận, mở tài liệu và tự xác nhận luyện tập. Student endpoint sử dụng ID từ phiên đăng nhập, chỉ trả đề xuất đã publish cho người đó khi quan hệ lớp còn hợp lệ. Payload Student chỉ bao gồm nội dung đã được Teacher xác nhận và thông tin công khai cần thiết; không trả snapshot AI, danh sách sinh viên hay điểm trung bình lớp. Trạng thái `PUBLISHED` là bằng chứng đã công bố trong hệ thống. Trạng thái luyện tập được hiển thị riêng `Chưa xác nhận` hoặc `Đã tự xác nhận hoàn thành`. Bản đã publish giữ nội dung và tài liệu đã gửi; nếu cần sửa nội dung, tạo đề xuất mới. Điều chỉnh riêng thời lượng và ngày mục tiêu theo quy tắc §4.3. Quy tắc khi chuyển lớp hoặc hủy công bố cần được quyết định trước khi mở rộng B.

### 5.1. Sinh viên thực hiện và đánh giá kết quả (B)

1. Đăng nhập, mở mục **Đề xuất từ giáo viên** trên Tổng quan học tập, chọn đề xuất và đọc hướng dẫn, ngày mục tiêu/thời lượng gợi ý.
2. Với Lesson liên kết, bấm **Mở bài học** để học lý thuyết, xem ví dụ và luyện theo nội dung hiện có. Nếu Teacher đã chọn Quiz, đề xuất có CTA **Làm quiz**; sinh viên làm và nộp qua API hiện hành. Backend chấm đáp án, trả điểm thang 100, lời giải và lưu QuizAttempt. Topic mastery Student vẫn tính theo CR-008. Sinh viên vẫn có thể tự làm quiz bất kỳ bài học nào qua danh mục Lesson như hiện nay.
3. Với PDF đính kèm, bấm **Tải tài liệu**. Sinh viên tự làm bài theo hướng dẫn, trên giấy hoặc công cụ thích hợp. Đề xuất chỉ có hướng dẫn văn bản cũng có thể tự thực hiện. Phiên bản đầu dùng tự luyện cho nội dung này, chưa có upload bài làm của Student hay API chấm tệp.
4. Khi hoàn thành, sinh viên bấm **Xác nhận đã luyện tập**. Backend chỉ cho chủ sở hữu của đề xuất đã publish và còn quan hệ lớp xác nhận. Ghi `completedAt` một lần; retry trả cùng kết quả. Teacher nhìn thấy ngày tự xác nhận trong tab quản lý. Người chưa tự xác nhận vẫn có thể thực hiện tiếp sau ngày mục tiêu. Việc mở tệp, mở Lesson hoặc nộp quiz chưa tự xác nhận toàn bộ đề xuất đã thực hiện.
5. Với đề xuất có Quiz đã chọn, Teacher có thể xem điểm quiz gần nhất của đúng sinh viên trên đúng Quiz kể từ lúc publish, hoặc N/A nếu chưa phát sinh attempt. Backend truy vấn QuizAttempt đã lưu theo `submittedAt` và ID tie-break. Chỉ số này là kết quả bài quiz trên Lesson, có thể xuất hiện ở nhiều đề xuất cùng Quiz; chưa chứng minh lần làm quiz thuộc duy nhất một đề xuất. Điểm, retry và công thức mastery sử dụng cơ chế hiện hành. Không tính điểm PDF và không lấy tự xác nhận làm điểm số.

Ví dụ: Teacher chọn Topic SQL JOIN, liên kết Lesson về JOIN có Quiz sẵn, giữ lựa chọn `Đề xuất làm quiz`, nhập hướng dẫn thực hành, tải lên PDF chứa 5 câu. Form gợi ý thời lượng Lesson và ngày hiện tại + 7 ngày; Teacher có thể sửa tổng thời gian thành 45 phút và chọn ngày mục tiêu 24/12. Student đọc Lesson, thử 5 câu trên công cụ SQL, làm Quiz, nhận điểm quiz và lời giải, sau đó tự xác nhận luyện tập. Teacher xem trạng thái và điểm quiz thực tế nếu có. Việc gửi hay tự xác nhận đề xuất không thay đổi trạng thái StudyTask hoặc số liệu hoàn thành StudyPlan.

### 5.2. Teacher tự biên soạn Quiz riêng cho đề xuất

Theo phạm vi owner yêu cầu đưa vào kế hoạch, bổ sung lựa chọn **Tự tạo quiz** trong form để Teacher soạn câu hỏi phù hợp với sinh viên. Danh mục Quiz hiện tại gắn với Lesson dùng chung và chưa có luồng tác giả Teacher, nên cần API/dữ liệu mới cho Quiz riêng của đề xuất.

- Teacher nhập câu hỏi trắc nghiệm, bốn phương án A–D, loại câu hỏi, đáp án đúng và lời giải. Một Quiz có thể trộn câu một đáp án và câu nhiều đáp án. Có thể thêm/bớt, sắp xếp câu hỏi, xem trước và chỉnh trước khi gửi. Quiz riêng kết hợp được với hướng dẫn, Lesson và PDF trong cùng đề xuất.
- Quiz được lưu cùng đề xuất hoặc entity Quiz luyện tập riêng, kiểm tra quyền Teacher–Class–Student, giữ bản câu hỏi đã gửi bất biến. Student chỉ nhận câu hỏi và phương án trước khi nộp, backend chấm và cung cấp lời giải sau khi nộp.
- Quiz riêng cần API tạo/chỉnh/đọc/nộp/lưu lịch sử lần làm; tái sử dụng logic chấm phù hợp và bổ sung so sánh tập đáp án cho câu nhiều lựa chọn. Điểm của Quiz riêng hiển thị cho đúng Teacher và Student trong context đề xuất. Chính sách số lần làm, cách quy đổi điểm và ảnh hưởng Topic mastery cần chốt riêng; đề nghị đợt đầu ghi điểm luyện tập riêng, giữ nguyên CR-008.
- Không sửa Quiz gốc của Lesson hoặc sử dụng `Quiz.lessonId` hiện tại để giả lập Quiz cá nhân. Quyền tạo Quiz trong danh mục Lesson dùng chung là một thay đổi khác với tạo Quiz luyện tập riêng.

Kế hoạch bao gồm cả chọn Quiz sẵn có và tự soạn Quiz. Execution plan cần cụ thể hóa wireframe, dữ liệu, API Teacher/Student, loại câu hỏi và cách chấm trước khi thực hiện code.

### 5.3. Giao diện soạn Quiz riêng

Trong form đề xuất, thêm vùng **Quiz luyện tập** có ba lựa chọn: **Tự luyện**, **Dùng quiz của bài học** (khả dụng khi Lesson đã chọn có Quiz), **Tự tạo quiz**. Mỗi đề xuất chọn một chế độ Quiz để cách làm bài và kết quả hiển thị rõ ràng. Cả ba chế độ vẫn dùng được hướng dẫn, Lesson và PDF đã chọn. Khi chọn `Tự tạo quiz`, giáo viên vẫn chọn được bài học để sinh viên ôn lý thuyết, tải PDF thực hành và làm Quiz vừa soạn trong cùng đề xuất.

Chọn **Tự tạo quiz** mở trình soạn ngay trong form. Với nhiều câu, dùng trang soạn đủ rộng hoặc vùng soạn mở rộng tại chỗ. Từ trang kết quả AI vẫn giữ nội dung form và report nguồn khi chuyển sang soạn Quiz. Tránh mở nhiều dialog lồng nhau. Giáo viên lưu nháp để tiếp tục soạn sau.

```text
QUIZ LUYỆN TẬP
( ) Tự luyện   ( ) Dùng quiz bài học   (●) Tự tạo quiz

Tên quiz
[Luyện tập phân biệt INNER JOIN và LEFT JOIN         ]

Câu 1                                     [Thu gọn] [Xóa]
Loại câu hỏi  [Một đáp án đúng ▾]
Nội dung câu hỏi
[LEFT JOIN trả về những bản ghi nào?                 ]
Chọn một đáp án đúng.

Chọn đáp án đúng
( ) A  [Chỉ các bản ghi khớp                         ]
(●) B  [Tất cả bản ghi bảng trái và phần khớp bên phải]
( ) C  [Chỉ bản ghi không khớp                       ]
( ) D  [Tất cả bản ghi của cả hai bảng               ]

Lời giải sau khi nộp
[LEFT JOIN giữ các hàng của bảng trái…               ]

[Thêm câu hỏi]
[Lưu nháp]         [Xem trước cho sinh viên]
```

- Mỗi câu có đúng bốn phương án A–D. Loại mặc định **Một đáp án đúng**, Teacher chọn một đáp án bằng radio. Teacher có thể đổi từng câu sang **Nhiều đáp án đúng**, rồi chọn các đáp án bằng checkbox. Lưu loại câu và tập ID đáp án đúng trong draft và bản đã gửi.
- Dưới nội dung câu hỏi, tự hiển thị **Chọn một đáp án đúng.** hoặc **Câu hỏi có nhiều đáp án đúng. Chọn tất cả đáp án đúng.** theo loại câu. Cả giao diện Teacher, bản xem trước và bài làm Student đều dùng cùng hướng dẫn; đáp án đúng hiển thị ở bước Teacher biên soạn và phần kết quả sau nộp.
- Khi hoàn tất/gửi, câu một đáp án phải có đúng một đáp án đúng; câu nhiều đáp án phải có từ hai đến bốn đáp án đúng. Mỗi phương án cần nội dung hợp lệ. Đổi loại câu giữ nội dung A–D và yêu cầu Teacher xác nhận lại bộ đáp án trước khi hoàn tất, tránh giữ bộ đáp án không còn phù hợp.
- Câu đang soạn hiển thị đầy đủ. Các câu khác có thể thu gọn còn nội dung tóm tắt và trạng thái hợp lệ. Có thao tác thêm, xóa và lên/xuống để sắp xếp bằng nút, hỗ trợ bàn phím. Khi xóa câu có nội dung cần xác nhận trong giao diện để tránh mất bài soạn.
- **Lưu nháp** cho lưu nội dung đang soạn dở sau validation cấu trúc cơ bản. **Hoàn tất/Gửi** kiểm tra Quiz có ít nhất một câu hợp lệ, các field bắt buộc, phương án và đáp án đúng. Hiển thị lỗi tại câu/field tương ứng, đưa focus đến lỗi đầu tiên. Giới hạn số câu/độ dài được chốt trong contract để xử lý đầu vào quá lớn rõ ràng.
- **Xem trước cho sinh viên** mở bản xem trước toàn bộ đề xuất theo nội dung form hiện tại, gồm hướng dẫn, bài học đã chọn, PDF, thời lượng, ngày mục tiêu và Quiz tự tạo. Teacher kiểm tra được cả bản đang soạn chưa lưu. Có nút **Quay lại chỉnh sửa**, giữ mọi nội dung đã nhập và trạng thái bản nháp.
- Phần Quiz trong bản xem trước dùng radio cho câu một đáp án, checkbox cho câu nhiều đáp án, hiển thị chỉ dẫn ngay dưới câu. Teacher có thể thử chọn đáp án, bấm **Chấm thử** để mô phỏng kết quả/lời giải và **Làm thử lại**. Đây là preview của Teacher, không tạo lượt làm thực tế, không gửi đề xuất hoặc cập nhật trạng thái hoàn thành. Các câu đang thiếu dữ liệu được đánh dấu; cần hoàn thiện đáp án trước khi chấm thử.
- Dùng nội dung và quy tắc hiển thị chung giữa preview và Student. API Student trước nộp chỉ trả loại câu, nội dung và A–D; đáp án/lời giải được kiểm soát phía backend. API/DTO Teacher soạn và preview được bảo vệ theo quyền tác giả/lớp.
- Khi chọn chế độ Quiz khác, giữ phần Quiz tự soạn trong phiên nháp để chuyển lại; lưu nháp cần phân biệt nội dung đang chuẩn bị và chế độ sẽ gửi. Trước khi gửi, bản tóm tắt hiển thị rõ loại Quiz và số câu được gửi. Quiz cùng nội dung câu hỏi được cố định theo bản đã gửi để kết quả chấm gắn đúng đề.
- Sinh viên làm Quiz riêng từ đề xuất, nhận điểm và lời giải sau khi nộp qua luồng mới của §5.2. Teacher theo dõi kết quả tại chi tiết đề xuất. Execution plan cần có API, dữ liệu và kiểm thử cho cả hai loại câu, cùng việc ghép bốn nội dung trong một đề xuất.

### 5.4. Quy tắc chấm và tiêu chí nghiệm thu Quiz tự tạo

Chính sách chấm câu nhiều đáp án chưa được owner chốt. Đề nghị cách chấm đồng đều theo câu, đúng trọn bộ đáp án mới tính câu đúng; chọn thiếu hoặc thừa đáp án tính câu sai. Tổng điểm bằng số câu đúng / tổng số câu × 100. Không phụ thuộc thứ tự chọn đáp án, backend kiểm tra ID tồn tại, từ chối ID ngoài câu và ID trùng. Cần chốt chính sách chấm, làm lại và lưu lịch sử trong contract trước triển khai.

Các tiêu chí cần có trong execution plan:

1. Soạn Quiz trộn câu một đáp án và nhiều đáp án, mỗi câu đúng bốn phương án A–D. Lưu nháp/mở lại giữ loại câu, phương án, đáp án và lời giải.
2. Chỉ dẫn một/nhiều đáp án xuất hiện ngay dưới mỗi câu trong form, preview và Student. Radio/checkbox tương ứng hỗ trợ bàn phím và nhãn truy cập.
3. Preview giữ toàn bộ hướng dẫn, Lesson, PDF, Quiz và thời gian đã chỉnh; thử đáp án/chấm thử/quay lại không tạo lượt làm hay gửi thật. Hành động gửi thật có xác nhận riêng.
4. Có thể lưu và gửi một đề xuất kết hợp đầy đủ hướng dẫn + bài học có sẵn + PDF + Quiz tự tạo. Khi Student nhận, từng nội dung mở đúng và Quiz riêng gắn với đúng bản đề xuất đã gửi.
5. Backend validate/chấm theo loại câu, trả kết quả và lời giải sau nộp. Kiểm thử đúng đủ, thiếu/thừa, đảo thứ tự, ID không hợp lệ, cách ly người nhận và bảo vệ đáp án trước nộp.

## 6. Tác động kỹ thuật dự kiến

### 6.1. Dữ liệu và quyền

Thêm entity dự kiến `PracticeRecommendation` có ID, teacherId, classId, studentId, topicId, lessonId tùy chọn, selectedQuizId tùy chọn (Quiz của Lesson đã chọn, null nếu Teacher không đề xuất làm Quiz), title, instructions, expectedMinutes, targetDate, status, sourceReportId/recommendationIndex tùy chọn, createdAt/updatedAt. Chỉ B cần publishedAt, trạng thái PUBLISHED và completedAt (tự xác nhận). Dùng migration additive, relation và index theo lớp/sinh viên/trạng thái, giữ các bảng đang có. Quiz riêng cần entity/snapshot câu hỏi với loại một/nhiều đáp án, bốn phương án có ID, tập đáp án đúng, lời giải, vị trí; entity lượt làm lưu câu trả lời và kết quả theo đúng bản đã gửi. Chốt các trường, enum và ràng buộc khi duyệt contract.

Đề nghị thêm `PracticeRecommendationAttachment` riêng 1:0..1 với ID, recommendationId, tên tệp gốc, media type, số byte, nội dung và createdAt. Vì dự án chưa có storage tệp và quy mô MVP nhỏ, ứng viên kỹ thuật trước mắt là lưu PDF giới hạn dung lượng dưới dạng Bytes trong PostgreSQL để ghi/xóa metadata và nội dung nguyên tử; danh sách/detail chỉ đọc metadata. Cần chốt giới hạn, cách backup và lựa chọn storage trong plan kỹ thuật trước khi hiện thực. Backend kiểm soát dung lượng trong upload, kiểm tra định dạng PDF thực tế, chuẩn hóa tên tệp, trả nội dung qua endpoint tải có auth và quyền; không tạo public URL cho tài liệu cá nhân. File đã gửi giữ bất biến, draft có thể thay/xóa. Student và Teacher chỉ tải file trong phạm vi quyền đề xuất tương ứng. Tệp không đi vào frontend bundle hoặc prompt của AI.

Backend kiểm tra auth, role, user ACTIVE, quyền Class, membership, Topic tồn tại, Lesson thuộc Topic và khả dụng, nguồn report hợp lệ. Mỗi mutation kiểm tra lại tại thời điểm ghi, đặc biệt khi roster, phân công lớp hoặc trạng thái đề xuất thay đổi. Dùng transaction và điều kiện cập nhật trạng thái để xử lý click lặp, retry và thao tác đồng thời; create dùng khóa yêu cầu tạo ổn định theo thiết kế contract được duyệt. Phân biệt các trường hợp 400/403/404/409 theo quy ước API đã có. Không sử dụng token hoặc email làm ID nghiệp vụ.

### 6.2. API đề nghị (chưa frozen)

Tiền tố chung `/api/v1`. Các route Teacher dưới đều mang context lớp:

| Method + route tương đối | Mục đích |
|---|---|
| `GET /teacher/classes/{classId}/practice-resources` | Danh mục Course, Topic, published Lesson, thời lượng và metadata Quiz khả dụng (ID/title/số câu); tìm theo tên/mô tả, lọc Topic/có Quiz, phân trang để Teacher lựa chọn; không trả key đáp án. |
| `GET /teacher/classes/{classId}/practice-resources/lessons/{lessonId}` | Xem trước Lesson cho Teacher có quyền lớp, trả nội dung và metadata Quiz theo §4.6. |
| `GET /teacher/classes/{classId}/practice-recommendations` | List đề xuất, lọc studentId/topicId/status, phân trang. |
| `GET /teacher/classes/{classId}/practice-recommendations/{id}` | Chi tiết bản ghi trong quyền Teacher. |
| `POST /teacher/classes/{classId}/practice-recommendations` | Tạo draft với nguồn thủ công hoặc AI report đã lưu. |
| `PATCH /teacher/classes/{classId}/practice-recommendations/{id}` | Chỉnh nội dung draft và chuyển trạng thái READY/DRAFT hợp lệ. |
| `PUT /teacher/classes/{classId}/practice-recommendations/{id}/attachment` | Upload hoặc thay PDF cho draft, qua multipart; Teacher có quyền. |
| `DELETE /teacher/classes/{classId}/practice-recommendations/{id}/attachment` | Xóa tệp ở draft. |
| `GET /teacher/classes/{classId}/practice-recommendations/{id}/attachment` | Tải tài liệu trong quyền Teacher. |
| `POST /teacher/classes/{classId}/practice-recommendations/{id}/publish` | Chỉ B, xác nhận công bố một bản READY. Retry trả cùng kết quả đã publish. |
| `PATCH /teacher/classes/{classId}/practice-recommendations/{id}/schedule` | Chỉ B, chỉnh hai mốc khuyến nghị của bản đã publish và chưa tự xác nhận hoàn thành. |
| `GET /student/practice-recommendations` | Chỉ B, đọc đề xuất đã publish của chính Student theo auth context, phân trang. |
| `GET /student/practice-recommendations/{id}/attachment` | Chỉ B, tải tệp của đề xuất đã publish thuộc Student đăng nhập. |
| `POST /student/practice-recommendations/{id}/complete` | Chỉ B, Student tự xác nhận đã luyện tập; retry giữ nguyên completedAt. |

Giữ contract phân tích AI, lưu report, history, StudyPlan, StudyTask và Feedback. DTO mới có validation, Swagger và cập nhật generated `@dacn/contracts`. Không cần gọi AI lần hai, sửa prompt hoặc thay model để mở form. Đề xuất chi tiết bài tập tự sinh bằng AI, hoặc tự gắn người nhận vào từng recommendation một cách có cấu trúc, cần đánh giá dữ liệu và thay đổi AI/API riêng nếu về sau có nhu cầu.

## 7. Kế hoạch triển khai dự kiến sau khi duyệt thiết kế

Đây là kế hoạch cấp phạm vi/luồng nghiệp vụ để project owner xem xét. Sau khi thống nhất phương án và contract, lập plan kỹ thuật chi tiết với các file/test thực tế, áp dụng `dacn-development-workflow` và Plan Review Gate trước khi code.

| Bước | Công việc | Tiêu chí kiểm chứng |
|---|---|---|
| 1 | Chốt CR/thiết kế, quyền Teacher, form, phương án A/B và trạng thái | Có quyết định người có thẩm quyền, traceability và API/UI contract đủ rõ để lập execution plan. |
| 2 | Prisma migration + module/service/DTO/API Teacher, danh mục tài liệu, lưu/tải tệp và kiểm tra nguồn report | Tạo, đọc, cập nhật, hoàn tất đề xuất đúng quyền; từ chối sinh viên lớp khác, ID sai, Lesson sai Topic, report lớp khác, tệp sai định dạng/quá dung lượng, request trùng. PostgreSQL integration kiểm tra rollback/retry và đồng thời. |
| 3 | Form chung và điểm mở từ chi tiết sinh viên, tab quản lý lớp | Có thể tạo thủ công theo Topic, kể cả Student chưa có StudyPlan; kết hợp văn bản, Lesson đã publish, Quiz đi kèm nếu có và PDF; thời lượng/ngày điền sẵn, đổi Lesson không ghi đè chỉnh sửa, lưu nháp, hoàn tất/lọc/sao chép. |
| 3a | Soạn Quiz tự tạo và Xem trước cho sinh viên | Một/nhiều đáp án, bốn lựa chọn A–D, chỉ dẫn từng câu; lưu nháp, thêm/xóa/sắp xếp, preview toàn bộ đề xuất, chấm thử và quay lại giữ nội dung. Có đủ API/dữ liệu và tiêu chí §5.4; preview tách khỏi thao tác gửi/lượt làm thực. |
| 4 | Kết nối form với trang kết quả phân tích AI | Sau phân tích, mở form trực tiếp; lưu report nếu cần; tiếp tục lưu đề xuất tại chỗ. Kiểm tra trước/sau Save, context hết hạn, save report thành công nhưng save draft lỗi, lỗi roster, kết quả AI trống, nhiều đề xuất từ cùng một report. History vẫn đọc snapshot cũ. |
| 5 | Chỉ nếu B được duyệt: thêm publish, nhận đề xuất, tải tệp, tự xác nhận và theo dõi Teacher | Teacher gửi đúng người; Student đúng nhận/tải được, Student khác và DRAFT/READY không truy cập được; link mở đúng Lesson; nộp Quiz qua luồng hiện có cho điểm; tự xác nhận idempotent; chỉnh lịch trước hoàn thành, xử lý race; Teacher thấy trạng thái và quiz score phù hợp; nội dung riêng tư của report không lộ; StudyPlan không đổi. |
| 5a | Luồng làm Quiz tự tạo thuộc đề xuất khi triển khai B | Student nhận đúng bốn nội dung, trả lời bằng radio/checkbox theo loại câu; backend chấm và lưu lượt làm của đúng người/bản Quiz, chỉ trả đáp án sau nộp, Teacher xem kết quả. |
| 6 | Review và verification | Narrow Jest/Vitest, `pnpm verify:baseline`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm test:integration`, `pnpm test:e2e` theo phạm vi, bảo toàn AI save/history và Student plan/task/lesson/quiz. Ghi lại kết quả từng gate. |

Nơi triển khai dự kiến gồm `apps/api/prisma/schema.prisma` và migration mới, `apps/api/src/teacher/` (service/DTO/controller đề xuất, đọc tài liệu), `apps/web/app/giao-vien/` (form, lớp, phân tích AI), `packages/contracts/` và test. Chỉ B mới bổ sung API thuộc `apps/api/src/student/` và một vùng hiển thị ở `apps/web/app/sinh-vien/tong-quan/`. AI Runtime không cần thay đổi trong thiết kế này.

## 8. Rủi ro và quyết định cần chốt

- Một điểm trung bình thấp của cả lớp không xác nhận từng cá nhân yếu Topic. Giáo viên chọn người nhận dựa trên dữ liệu thực tế và kiểm tra lại trước khi chốt.
- Report có thể hết TTL trước khi Teacher hoàn thành form. Dùng quy trình lưu báo cáo gốc rõ ràng, tái sử dụng report ID đã lưu và giữ nội dung đã nhập khi lỗi.
- A chỉ hoàn tất nội dung để chia sẻ; muốn hoàn thành hành động gửi trong ứng dụng cần B. Tránh hiển thị nhãn Đã gửi ở A. Sao chép nội dung chỉ là thao tác phía Teacher, không xác nhận giao thành công.
- Student và Teacher đang có công thức chỉ số Topic khác nhau theo CR-008. Điểm quiz đọc để hỗ trợ Teacher được ghi rõ làm quiz trên Lesson sau ngày gửi; phân tích mức cải thiện hay đồng bộ lại điểm Topic Teacher cần quyết định riêng.
- Lưu tệp tăng chi phí lưu trữ/backup; cần chốt định dạng và kích thước, giới hạn số tệp, quyền tải và cơ chế lưu trữ. PDF 10 MiB (một tệp trên đề xuất) là mặc định đề nghị.
- Cần chốt A+B (đề nghị) hay A, tự xác nhận và điểm Quiz hiện có theo §5.1, quy tắc mặc định 30 phút/`Lesson.expectedMinutes` và ngày hiện tại + 7 ngày; cho phép Teacher chỉnh lịch bản đã gửi trước hoàn thành, một Lesson và một tệp có đủ với đợt đầu hay cần nhiều hơn, và hành vi lịch sử khi Student chuyển lớp. Các quyết định này ảnh hưởng contract và quyền dữ liệu.
- Owner đã yêu cầu đưa Quiz tự tạo vào kế hoạch. Cần cụ thể hóa contract cho dữ liệu câu hỏi, bảo mật đáp án, lượt làm và chính sách chấm câu nhiều đáp án; §5.4 nêu cách chấm đề nghị để review.
- Thiết kế hộp chọn Lesson có tìm kiếm/xem trước ở §4.6, trình soạn câu một/nhiều đáp án với bốn lựa chọn ở §5.3 và preview toàn bộ đề xuất thuộc phạm vi kế hoạch. Các màn hình vẫn ở mức proposal trước khi duyệt triển khai tổng thể.

## 9. Downstream updates nếu được duyệt

SRS, Use Case Diagram/Specification, Business Rules, API Specification, UI Sitemap/Wireframe, database design, generated contracts và test artifacts cần bổ sung truy vết của nghiệp vụ mới theo quy trình quản trị. Activity Diagram Teacher cần mô tả nhánh từ phân tích AI sang form đề xuất nếu nhánh này được duyệt. AI Contract hiện tại có thể giữ nguyên vì form dùng kết quả hợp lệ đã có. Không cập nhật frozen R3 hoặc checksum từ bản proposal này.

## 10. Implementation Hold

**Affected implementation status:** AUTHORIZED BY OWNER; execution requires independently reviewed technical plan.

**Decision:** Owner trực tiếp yêu cầu “triển khai kế hoạch trong CP-011-teacher-topic-practice-recommendations.md”. Đây là ghi nhận chỉ thị, không phải agent tự phê duyệt.

**Decision date:** 2026-12-21.

Triển khai A+B với Quiz tự tạo, các nội dung và preview đã thống nhất. Agent thực hiện kiểm tra backend; project owner chịu trách nhiệm kiểm tra giao diện. Kế hoạch thực thi tại `docs/superpowers/plans/2026-12-21-cp011-practice-recommendations.md` cụ thể hóa các lựa chọn còn mở trước khi qua Plan Review Gate. Frozen R3 và manifest giữ nguyên. Superpowers đã có nguồn skill đọc được tại thời điểm bắt đầu triển khai.

## 11. Owner UI acceptance corrections — 2026-12-22

Owner yêu cầu sửa UI sau khi kiểm tra: bỏ nút Lên/Xuống trong trình soạn Quiz (thay yêu cầu sắp xếp ở §7, giữ thêm/xóa và thứ tự nhập); bỏ PDF phải xóa cả tên tệp trong ô chọn; gửi đề xuất thành công phải đóng form và cập nhật danh sách, không để form nhập còn mở. Gửi lỗi tiếp tục giữ nội dung.

Owner chọn rõ **Trang luyện tập riêng, có nút quay lại Tổng quan** cho Student. Điểm vào vẫn là `SCR-STU-001` → Đề xuất từ giáo viên; bổ sung route CP-011 `/sinh-vien/de-xuat-luyen-tap/[recommendationId]`, dùng auth Student và các REST CP-011 hiện có. Tổng quan chỉ hiển thị danh sách ngắn. Trang riêng hiển thị hướng dẫn, Lesson/PDF, Quiz/kết quả/lịch sử và tự xác nhận; nút **Quay lại Tổng quan** luôn có, kể cả loading/error. Không đổi scoring, quyền, persistence, StudyPlan/mastery hoặc frozen R3.

Truy vết Teacher: `SCR-TEA-004/005/006`, `UC/FR-TEA-002/005/006/007/008`, CP-011 authoring/publish. Truy vết Student: `SCR-STU-001`, CP-011 receiving/detail/attempt/complete. Đây là ghi nhận yêu cầu trực tiếp và lựa chọn UI của owner trong hội thoại, không phải agent tự phê duyệt baseline. Kế hoạch sửa tại `docs/superpowers/plans/2026-12-22-cp011-ui-acceptance-fixes.md`.

## 12. Owner request — Teacher quiz attempt history

Owner trực tiếp yêu cầu khi Student làm lại quiz thì Teacher lưu/xem được lịch sử các lần làm. Mở rộng phần chỉ hiện điểm mới nhất của §5.1/5.2 bằng vùng **Lịch sử làm quiz** trong chi tiết đề xuất Teacher. Mỗi dòng hiển thị số lần làm, thời gian nộp, điểm thang100 và số câu đúng/tổng số câu; mới nhất trước, phân trang5 dòng. Đây là lịch sử thực tế đã lưu, không phải điểm được tính lại từ đáp án hiện tại.

- CUSTOM: lấy immutable PracticeQuizAttempt của đúng recommendation; mọi lần nộp có requestId mới đều giữ thành dòng riêng, kể cả đáp án giống nhau. Retry cùng requestId tiếp tục replay, không tạo dòng mới.
- LESSON: lấy QuizAttempt của đúng Student/selectedQuizId với submittedAt >= publishedAt, giữ nguyên ngữ nghĩa §5.1. Lịch sử này có thể xuất hiện ở nhiều đề xuất dùng cùng Quiz; không khẳng định attempt thuộc duy nhất một đề xuất. Lần làm trước gửi bị loại.
- Quyền Teacher theo quyền đọc đề xuất hiện có: tác giả và lớp hiện đang được phân công; giữ khả năng đọc lịch sử nội bộ sau khi Student rời lớp. Không mở rộng quyền Teacher khác hoặc Student trên endpoint Teacher. AuthGuard vẫn kiểm tra user ACTIVE. Nội dung trả về chỉ là tóm tắt các lượt làm, không chứa đáp án, review, source snapshot hoặc dữ liệu người khác.
- Thêm GET `/api/v1/teacher/classes/{classId}/practice-recommendations/{id}/quiz-attempts?page=1&limit=5` dùng pagination/error/auth hiện có. Response `{items:[{id,attemptNumber,submittedAt,score,correctAnswers,totalQuestions}],meta}`. Số lần làm do backend tính theo thứ tự submittedAt ASC,id ASC; response mới nhất trước submittedAt DESC,id DESC. NONE hoặc chưa PUBLISHED trả lịch sử rỗng sau kiểm tra quyền.
- Không cần migration/bảng mới; không ghi đè lượt cũ, không đổi scoring/mastery, trạng thái hoàn thành, API Student hoặc cách tự xác nhận. Lượt làm đã có trước nâng cấp cũng được hiển thị.

Ghi nhận chỉ thị của owner ngày2026-12-22; đây là mở rộng CP-011 được owner yêu cầu trực tiếp, không chỉnh frozen baseline. Trace `UC/FR-TEA-002`, `SCR-TEA-004`, CP-011 Teacher detail/Student quiz, `BR-002/012/019/038`. Kế hoạch: `docs/superpowers/plans/2026-12-22-cp011-teacher-quiz-history.md`.

## 13. Owner UI correction — remove copy action

Ngày2026-12-22, owner trực tiếp yêu cầu bỏ nút **Sao chép nội dung** trong đề xuất luyện tập. Yêu cầu này thay thế phần copy trong các mục trước: bỏ nút, Clipboard handler và vùng sao chép thủ công đi kèm. Trace CP-011 Teacher detail (`SCR-TEA-004/005/006`); không đổi API, quyền, dữ liệu hoặc frozen baseline.
