# Đề xuất tách luyện tập giáo viên khỏi điểm chủ đề

**Ngày:** 2026-12-23  
**Trạng thái:** OWNER AUTHORIZED IMPLEMENTATION — người dùng yêu cầu thực hiện chính tài liệu này trong hội thoại ngày 2026-12-23. Ghi nhận phê duyệt của người dùng, không phải agent tự phê duyệt.  
**Phạm vi:** Điều chỉnh CP-011; giữ nguyên baseline R3 và quy tắc quiz bài học thuộc Student.

## 1. Yêu cầu đã xác nhận

- Bỏ quiz có sẵn khỏi đề xuất luyện tập của giáo viên.
- Giáo viên nhập nhận xét/hướng dẫn, đính kèm PDF và có thể tự soạn quiz thủ công như hiện tại. Không sinh quiz bằng AI từ PDF.
- Điểm luyện tập trong đề xuất không ảnh hưởng điểm chủ đề.
- Học sinh muốn cập nhật điểm chủ đề phải vào bài học và làm/làm lại quiz của bài học thuộc chủ đề đó.

## 2. Kết quả kiểm tra hiện trạng

- CP-011 §5.1 cho phép liên kết Lesson/Quiz; giao diện Student chuyển sang `/sinh-vien/bai-hoc/{lessonId}/quiz`. Backend không có đường chấm quiz bài học riêng cho Teacher.
- `POST /api/v1/student/quizzes/{quizId}/attempts` gọi `StudentLessonsService.submit`, lưu `QuizAttempt` và tính điểm chủ đề. Trang kết quả đã có nút **Làm lại Quiz**; không cần giáo viên cho phép hoặc chấm lại.
- CR-008 tính điểm Student từ 30% AssessmentResult mới nhất và 70% trung bình QuizAttempt mới nhất của mỗi bài học đã làm trong chủ đề; khi chỉ có một nguồn thì dùng nguồn đó. Teacher vẫn đọc AssessmentResult theo phạm vi CR-008.
- Thay đổi được người dùng duyệt ngày 2026-12-21 còn tự hoàn thành TODO tasks cùng chủ đề trong current StudyPlan khi điểm chủ đề tổng hợp sau nộp quiz đạt GOOD (>=80).
- Quiz tự soạn trong đề xuất lưu riêng `PracticeQuizAttempt`, không gọi phép tính điểm chủ đề hoặc chuyển trạng thái StudyTask. Tự xác nhận luyện tập chỉ cập nhật `completedAt` của đề xuất.
- `QuizAttempt` không lưu recommendationId hoặc nguồn điều hướng. Không thể xác định chắc chắn lượt bài học nào đã được bắt đầu từ đề xuất. Bộ lọc theo quiz/người học/thời điểm gửi hiện tại không chứng minh nguồn của lượt làm.

## 3. Cách thực hiện đề xuất

Chỉ ẩn lựa chọn LESSON trên form sẽ vẫn để bản gửi cũ và client cũ nối sang quiz bài học. Vì vậy chọn thay đổi đồng bộ giao diện và API, với lớp tương thích để giữ dữ liệu cũ.

### Luồng Teacher và Student

Một form đề xuất gồm người nhận, chủ đề, tiêu đề, nhận xét/hướng dẫn, thời lượng, ngày mục tiêu, PDF tùy chọn và quiz thủ công tùy chọn. Giữ lưu nháp, xem trước, gửi và lịch sử quiz tự tạo hiện hành.

**Quyết định thiết kế đã được yêu cầu triển khai:** bỏ cả bộ chọn Lesson trong form và nút mở Lesson từ đề xuất, để luồng ôn tập chỉ dùng nhận xét/PDF/quiz tự soạn. Học sinh tự mở mục Bài học khi muốn làm lại quiz tính điểm.

- Không thêm quiz: học sinh đọc hướng dẫn/tải PDF, tự ôn tập rồi tự xác nhận đã luyện tập.
- Có quiz tự soạn: học sinh làm quiz, nhận điểm/lời giải và xem các lượt làm; vẫn tự xác nhận hoàn thành đề xuất riêng.
- Ghi rõ bên kết quả: **Điểm luyện tập không tính vào điểm chủ đề.** Giáo viên xem điểm luyện tập và trạng thái tự xác nhận như hiện tại.
- Bỏ tự chọn LESSON khi chọn tài liệu, preview quiz bài học và cách tổng hợp QuizAttempt của bài học vào `latestScore`/lịch sử đề xuất.
- Không đổi công thức CR-008, quiz bài học, nhiệm vụ tự hoàn thành khi GOOD hoặc cách đọc điểm Teacher trong thay đổi này. Việc đồng bộ điểm Teacher và Student là một yêu cầu riêng.

### API và dữ liệu

- Authoring chỉ chấp nhận `NONE` hoặc `CUSTOM`; từ chối yêu cầu mới gắn `lessonId`/`selectedQuizId` khác null hoặc `quizMode=LESSON` bằng lỗi validation của luồng hiện tại. Kiểm tra ở backend, không chỉ ẩn UI.
- Giữ endpoint nộp quiz riêng `/student/practice-recommendations/{id}/quiz-attempts`; không gọi hoặc ghi QuizAttempt/AssessmentResult/StudyTask/StudyPlan từ endpoint này.
- Giữ các cột/quan hệ cũ để không cần xóa dữ liệu lịch sử. Contract đọc có thể giữ tham chiếu legacy, nhưng giao diện không dùng chúng làm đường vào quiz tính điểm.
- Bản DRAFT/READY cũ có LESSON phải được giáo viên lưu lại thành NONE hoặc CUSTOM trước khi publish. Form giải thích lựa chọn cũ đã ngừng hỗ trợ; không tự công bố nội dung đã chuyển đổi.
- Bản PUBLISHED cũ giữ nguyên nội dung, tệp, trạng thái và dữ liệu tham chiếu đã lưu. UI thông báo quiz bài học liên kết đã ngừng hỗ trợ ở đề xuất; không hiển thị nút mở bài học/quiz. Trả `latestScore=null` và lịch sử quiz trong đề xuất rỗng cho LESSON, không tiếp tục tổng hợp điểm bài học vào đây.
- Quiz tự tạo và lịch sử của nó giữ nguyên. PDF/nhận xét và tự xác nhận vẫn hoạt động với đề xuất cũ.
- Không xóa QuizAttempt, hoàn tác điểm chủ đề hoặc mở lại nhiệm vụ đã hoàn thành trong quá khứ. Các lượt quiz bài học cũ vẫn xuất hiện trong lịch sử học tập Student và tiếp tục tham gia CR-008.

## 4. Truy vết và phạm vi mã nguồn

| Nguồn | Tác động |
|---|---|
| CP-011 §5.1–5.3 và phụ lục lịch sử Teacher | Thay đổi nguồn luyện tập được chọn, ngừng liên kết quiz bài học và ngừng đọc điểm bài học trong đề xuất. |
| FR/UC-TEA-002, 005, 006; BR-002, BR-012, BR-019, BR-038 | Giữ phân quyền lớp/người nhận; thay đổi form hỗ trợ học tập. |
| SCR-TEA-004/005/006; SCR-STU-001; các màn hình CP-011 | Form/preview, chi tiết đề xuất Student, danh sách và lịch sử điểm luyện tập. |
| API CP-011 Teacher `/teacher/classes/{classId}/practice-recommendations` và Student `/student/practice-recommendations` | Thu hẹp create/update/publish; thay cách đọc legacy LESSON. |
| CR-007/CR-008; FR-STU-002/007/008, BR-016/024/025/027/034; SCR-STU-006 | Kiểm tra hồi quy quiz bài học, điểm Student và tự hoàn thành task; không thay quy tắc trong CR này. |

Các file chính: `apps/web/app/giao-vien/practice-form.tsx`, `practice-lesson-picker.tsx`, `practice-attempt-history.tsx`; `apps/web/app/sinh-vien/de-xuat-luyen-tap/[recommendationId]/student-practice-detail.tsx`; `apps/api/src/practice/practice.dto.ts`, `practice.service.ts`, `practice-attempts.service.ts`; contract sinh từ API và test liên quan. Chỉ bỏ mã resource picker/API nếu xác minh không còn người dùng khác và đưa việc bỏ route vào kế hoạch/contract được duyệt.

## 5. Tiêu chí nghiệm thu

1. Tạo/xem trước/gửi đề xuất nhận xét + PDF hoạt động; quiz thủ công vẫn hỗ trợ một/nhiều đáp án, lời giải, lịch sử và quyền truy cập.
2. Form không có quiz bài học hoặc bộ chọn Lesson; client tự gửi LESSON/tham chiếu bài học bị backend từ chối; legacy DRAFT/READY không được publish khi chưa chuyển đổi hợp lệ.
3. Làm quiz tự soạn, xem lời giải, làm lại và tự xác nhận không đổi điểm chủ đề Student/Teacher, AssessmentResult, QuizAttempt, StudyTask hoặc StudyPlan. Test phải có dữ liệu điểm/kế hoạch sẵn để chứng minh không đổi, không chỉ đếm trên dataset rỗng.
4. Đề xuất PUBLISHED cũ không có đường mở quiz bài học và không thu nhận thêm điểm bài học; nhận xét/PDF và dữ liệu lịch sử gốc không bị xóa.
5. Học sinh vẫn tự mở quiz bài học, làm lại, xem lịch sử; điểm được tính theo CR-008 và quy tắc GOOD tự hoàn thành nhiệm vụ vẫn hoạt động.
6. Kiểm tra quyền Student/Teacher, retry, bản cũ và nhiều đề xuất từng liên kết cùng một quiz; không xóa lịch sử hoặc suy đoán nguồn lượt quiz cũ.

## 6. Kiểm chứng và cổng triển khai

Chưa sửa code. Sau xác nhận thiết kế cần lập kế hoạch, qua Plan Review Gate, thực hiện test trước code và chạy các gate áp dụng (baseline, lint, typecheck, test, build, integration, e2e).

Lượt kiểm tra trước đã chạy 37 unit test thành công. Integration test khi đó chưa chạy được vì lỗi kiểu `editMetadata` ở Admin/Prisma Client. Đây là giới hạn kiểm chứng đã quan sát, không phải bằng chứng integration thành công hoặc lỗi nghiệp vụ quiz. Cần kiểm tra lại và xử lý đúng nguyên nhân khi triển khai.
