# CP-DRAFT — Hàng theo dõi đề xuất luyện tập của giáo viên

**Status: OWNER AUTHORIZED IMPLEMENTATION (P1 only)** — Project Owner trực tiếp yêu cầu triển khai P1 trong hội thoại ngày 2026-12-23. Đây là ghi nhận chỉ thị của Owner, không phải agent tự phê duyệt; P2/P3 vẫn chỉ là ý tưởng và baseline vẫn đóng băng.  
**Ngày:** 2026-12-23  
**Nguồn:** Yêu cầu đánh giá tổng thể phân hệ giáo viên và lập đề xuất ưu tiên.  
**Freeze đang dùng:** `DACN-REQ-UC-BL-2026-10-26-R3`; CP-011 và đề xuất tách quiz ngày 2026-12-23 là các thay đổi downstream liên quan.

## 1. Xếp ưu tiên

| Thứ tự | Đề xuất | Lý do | Điều kiện |
|---|---|---|---|
| P0 | Hoàn tất và kiểm chứng kế hoạch tách quiz luyện tập hiện hành | Giữ ranh giới điểm chủ đề và tránh kết luận hoàn tất khi chưa có kiểm chứng PostgreSQL/E2E | Thực hiện song song trong cùng workstream theo chỉ thị mới của Owner; chạy integration/E2E, phân loại và xử lý 11 lỗi full-web Vitest trước báo cáo hoàn tất |
| P1 | Thêm bộ lọc theo dõi trên danh sách đề xuất luyện tập hiện có | Giáo viên đã thấy từng đề xuất, điểm quiz và tự xác nhận nhưng phải rà nhiều trang để tìm bản chưa xác nhận/chưa có lượt quiz | Owner đã cho phép triển khai ba bộ lọc trong CP này |
| P2 | Cải thiện thao tác bàn phím của hộp thoại chi tiết lịch sử AI | Hộp thoại `class-history.tsx` dùng `role=dialog` nhưng chưa quản lý focus, Escape và trả focus khi đóng | Rà yêu cầu accessibility; lập đề xuất UI riêng nếu thay đổi tương tác được xem là observable |
| P3 | Xem xu hướng lớp theo các báo cáo đã lưu | SRS gọi trend/history analysis là P2; cần giữ nguyên snapshot lịch sử và không suy diễn tác động từ AI | CR riêng cho dữ liệu, API và màn hình; không gộp vào P1 |

P1 được chọn vì tận dụng dữ liệu/route có sẵn, giải quyết việc theo dõi sau khi gửi, và có ranh giới nghiệp vụ rõ. P2/P3 là backlog độc lập, không nằm trong phạm vi triển khai của CP này. Các chức năng tìm/lọc roster (CP-009), drilldown nhiệm vụ (CP-005/006/007), tạo đề xuất từ AI (CP-011) đã tồn tại; không đề xuất lại.

## 2. Xung đột và truy vết P1

| Nguồn | Hành vi hiện tại | Thay đổi đề xuất |
|---|---|---|
| CP-011 Teacher list; liên quan `UC-TEA-002/005/006`, `FR-TEA-002/006`, `BR-002/012/019/038` | Có tìm theo tên/tiêu đề, lọc Topic và DRAFT/READY/PUBLISHED; xem từng bản và lịch sử CUSTOM | Thêm bộ lọc trạng thái theo dõi, giữ quyền lớp/tác giả và tính chỉ đọc của Student detail |
| API CP-011 `GET /api/v1/teacher/classes/{classId}/practice-recommendations` | `studentId`, `topicId`, `status`, `q`, `page`, `limit`; response `items/meta` | Thêm query tùy chọn `followUp` **chỉ vào endpoint Teacher**; giữ nguyên route, response, phân trang và thứ tự |
| Tab CP-011 `/giao-vien/lop-hoc/[classId]/de-xuat-luyen-tap`; liên quan `SCR-TEA-004/005/006` | Danh sách cho thấy `completedAt`, `latestScore` nhưng không lọc theo chúng | Thêm select “Theo dõi” và hiển thị số kết quả `meta.total` |
| CR-008 và đề xuất tách quiz | Quiz luyện tập không phải điểm chủ đề; legacy LESSON trả điểm rỗng | Không đổi công thức mastery, `QuizAttempt`, `AssessmentResult`, `StudyTask`, Teacher score hay lịch sử legacy |

Đây là thay đổi query contract và UI quan sát được. Owner đã trực tiếp cho phép triển khai P1; chỉ thị này không cấp quyền sửa `docs/baseline/` hoặc thực hiện P2/P3.

## 3. Hành vi đề xuất P1

`followUp` nhận đúng một trong ba giá trị; bỏ qua tham số nghĩa là danh sách hiện tại:

| Giá trị | Điều kiện backend | Nhãn UI |
|---|---|---|
| `AWAITING_CONFIRMATION` | `status=PUBLISHED`, `completedAt=null` | Chưa tự xác nhận |
| `CUSTOM_NOT_ATTEMPTED` | `status=PUBLISHED`, `quizMode=CUSTOM`, chưa có `PracticeQuizAttempt` của đề xuất | Quiz tự tạo chưa có lượt làm |
| `CONFIRMED` | `status=PUBLISHED`, `completedAt!=null` | Đã tự xác nhận |

- Điều kiện `followUp` kết hợp bằng AND với bộ lọc `status`, `topicId`, `studentId`, `q`; tổ hợp không có kết quả trả danh sách rỗng theo contract hiện tại.
- Backend lọc **trước** `count`/pagination; `meta.total` là số bản khớp toàn bộ bộ lọc. Thứ tự `createdAt DESC, id DESC` giữ nguyên.
- `CUSTOM_NOT_ATTEMPTED` chỉ nói về lượt quiz tự tạo trong đề xuất. Nó không có nghĩa sinh viên chưa đọc PDF, chưa tự ôn tập hoặc chưa làm quiz bài học.
- “Đã tự xác nhận” là hành động của sinh viên, không phải bằng chứng đạt mastery. Không thêm nhắc nhở tự động, thông báo, điểm tổng hợp hoặc nút sửa dữ liệu Student.
- Bản lịch sử của sinh viên đã rời lớp vẫn theo chính sách đọc của CP-011; bộ lọc không được gọi là hàng “cần xử lý” hay tự tạo hành động đối với sinh viên đó.
- Request không hợp lệ cho `followUp` dùng lỗi validation hiện hành. Giáo viên chỉ xem bản thuộc lớp đang phụ trách và do mình tạo, như danh sách hiện tại.

## 4. Tiêu chí nghiệm thu

1. Không chọn `followUp` thì nội dung, quyền, thứ tự và phân trang của danh sách giữ nguyên.
2. Ba bộ lọc trả đúng record ở trên; kết hợp với Topic, trạng thái và tìm kiếm vẫn trả `meta.total` chính xác qua nhiều trang.
3. `CUSTOM_NOT_ATTEMPTED` không đọc `QuizAttempt` bài học, không tính legacy LESSON và không đổi bất kỳ điểm/nhiệm vụ nào.
4. Lớp của Teacher khác trả lỗi quyền hiện hành; bản của tác giả khác không xuất hiện. Student không được gọi endpoint Teacher.
5. UI phân biệt `N/A`, chưa tự xác nhận và chưa có lượt quiz; bộ lọc có label, keyboard focus, loading/empty/error như danh sách hiện tại.
6. Không có migration, route mới, AI call hoặc thay đổi response Student.

## 5. Kế hoạch triển khai đầy đủ cho P1 — Owner đã cho phép triển khai

### Cổng 0: chốt authority và trạng thái hiện hành

1. Ghi nhận chỉ thị Owner triển khai P1 với ba giá trị `followUp` và chính sách bản lịch sử trong tài liệu này. Không mở rộng sang P2/P3.
2. Triển khai P1 cùng workstream với kế hoạch tách quiz theo chỉ thị mới của Owner. Chạy integration và E2E của `2026-12-23-practice-quiz-isolation.md` bằng `TEST_DATABASE_URL` riêng; phân loại 11 lỗi full-web Vitest trong `student-dashboard.test.tsx` là hồi quy hay lỗi fixture có sẵn, sửa hoặc ghi rõ giới hạn baseline. Các kiểm chứng này là cổng trước khi **kết luận hoàn tất**, không chặn coding P1.
3. Xác nhận lại baseline R3, CP-011, đề xuất isolation và scoped `AGENTS.md`; kiểm tra diff đang làm để không ghi đè thay đổi khác.

### Cổng 1: kiểm thử trước khi sửa production

4. Thêm test DTO/API cho `followUp` hợp lệ/không hợp lệ, mặc định không đổi, kết hợp bộ lọc, `meta.total` và phân trang. Seed `PracticeRecommendation` gồm DRAFT/READY/PUBLISHED, CUSTOM/NONE/legacy LESSON, có/không `completedAt`, có/không `PracticeQuizAttempt`.
5. Thêm test quyền Teacher/class/author. Kiểm tra endpoint danh sách Student vẫn dùng DTO cũ và từ chối `followUp` qua `ValidationPipe` (`forbidNonWhitelisted`); xác nhận bộ lọc không đọc `QuizAttempt` bài học hoặc chạm dữ liệu mastery/task. Chạy test mới để xác nhận thất bại đúng kỳ vọng.

### Cổng 2: backend/API và contract

6. Trong `apps/api/src/practice/practice.dto.ts`, tạo `TeacherPracticeQueryDto` kế thừa query chung và thêm enum `followUp` tùy chọn. Chỉ method danh sách Teacher trong `practice.controller.ts` nhận DTO này; method danh sách Student tiếp tục nhận `PracticeQueryDto` hiện tại. Trong `practice.service.ts`, tạo điều kiện Prisma `where` rõ ràng cho ba giá trị trước `findMany/count`; giữ authorization hiện tại, không lấy tất cả record về để lọc trong memory.
7. Không đổi schema theo mặc định. Chỉ đề xuất index/migration riêng nếu đo trên dữ liệu thực tế cho thấy truy vấn `NOT EXISTS` của CUSTOM gây chậm đáng kể.
8. Cập nhật test unit/integration, sinh lại `packages/contracts/openapi.json` và `packages/contracts/src/generated/openapi.ts`; kiểm tra enum query chỉ xuất hiện ở Teacher list, không ở Student list, và response giữ nguyên.

### Cổng 3: giao diện giáo viên

9. Trong `practice-assignments.tsx`, thêm select “Theo dõi”, mặc định “Tất cả”; đưa `followUp` vào query key và URL API, reset page về 1 khi đổi lọc. Hiển thị tổng số kết quả dựa trên `meta.total` và empty state nói rõ khi bộ lọc không khớp.
10. Giữ nguyên form tạo/xem đề xuất, lịch sử CUSTOM, trạng thái legacy, điều hướng hiện có và ranh giới score. Viết component test cho từng lựa chọn, kết hợp filter, loading/error/empty và thao tác bàn phím.

### Cổng 4: xác minh và bàn giao

11. Chạy test hẹp, rồi `pnpm verify:baseline`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm test:integration`, `pnpm test:e2e` với DB test; ghi lệnh thay thế nếu Windows launcher bị chặn. Không dùng development DB cho integration.
12. Review độc lập diff và traceability; sửa finding bằng test thất bại trước. Xác nhận không có baseline edits, migration ngoài kế hoạch, thay đổi công thức điểm hoặc dữ liệu thuộc `docs/report/`.
13. Báo cáo file, kết quả PASS/FAIL/BLOCKED và giới hạn còn lại. Không push/merge khi chưa được yêu cầu.

## 6. Quyết định còn mở

- Owner đã cho phép triển khai P1 với cả ba bộ lọc được định nghĩa ở §3; không tự thêm bộ lọc mới.
- Có cần tách record của sinh viên đã rời lớp trong danh sách không? CP này giữ chính sách hiện tại; nếu cần hàng xử lý chỉ gồm sinh viên đang học, phải có quyết định nghiệp vụ và CR riêng.
- Có cần bộ đếm cố định cho từng trạng thái trên đầu trang không? CP này chỉ dùng `meta.total` của bộ lọc đang chọn để tránh endpoint/tính toán bổ sung.
