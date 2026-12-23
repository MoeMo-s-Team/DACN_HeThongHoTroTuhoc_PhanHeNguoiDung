# CP-DRAFT — Tạo đề xuất luyện tập từ báo cáo AI đã lưu

**Status: OWNER AUTHORIZED IMPLEMENTATION** — Project Owner trực tiếp yêu cầu triển khai tài liệu này trong hội thoại ngày 2026-12-23. Đây là ghi nhận chỉ thị của Owner, không phải agent tự phê duyệt; baseline vẫn đóng băng.  
**Ngày:** 2026-12-23  
**Nguồn:** Giáo viên cần tạo đề xuất luyện tập khi xem lại lịch sử phân tích AI của lớp.

## 1. Vấn đề và thay đổi đề xuất

Hiện tại `SCR-TEA-005` có nút **Tạo đề xuất luyện tập** trên từng recommendation ngay sau khi phân tích, kể cả khi kết quả vẫn còn trên màn hình sau thao tác lưu. `SCR-TEA-006` hiển thị recommendations trong báo cáo đã lưu nhưng không có hành động tương ứng. Sau khi rời màn hình phân tích, giáo viên phải tự mở tab đề xuất và nhập lại nội dung nếu muốn sử dụng recommendation cũ.

Đề xuất thêm nút **Tạo đề xuất luyện tập** bên cạnh từng recommendation hợp lệ trong chi tiết báo cáo lịch sử. Nút đóng hộp thoại chi tiết và mở form chung trên trang lịch sử. Form hiển thị nội dung AI như tài liệu tham khảo, điền sẵn tiêu đề phù hợp, còn giáo viên tự chọn sinh viên, Topic, chỉnh hướng dẫn/PDF/quiz và quyết định lưu nháp, hoàn tất, gửi. Báo cáo đã lưu giữ nguyên.

## 2. Authority và phạm vi ảnh hưởng

| Nguồn | Hành vi hiện tại | Thay đổi cần duyệt |
|---|---|---|
| `FR-TEA-008`, `UC-TEA-008`, `BR-045`, `OD-45`, `UI-REQ-009`; `SCR-TEA-006` | History list/detail chỉ đọc, dùng `inputSnapshot` và `analysisResult` đã lưu; không gọi lại AI, không sửa/xóa report | Thêm hành động tạo **record PracticeRecommendation mới** từ một mục trong report; list/detail và snapshot vẫn chỉ đọc |
| CP-011 §4.2, Teacher practice flow; liên quan `FR-TEA-006`, `UC-TEA-005/006`, `SCR-TEA-005` | Tạo từ kết quả AI trong lần làm việc hiện tại; history để xem lại và kiểm tra nguồn | Cho phép dùng cùng form từ report lịch sử đã lưu, kể cả sau khi mở lại ứng dụng |
| `API-TEA-HISTORY-002` `GET /api/v1/teacher/classes/{classId}/analysis-reports/{reportId}` | Trả report và recommendations đã lưu cho Teacher có quyền | Dùng nguyên response, không sửa route/shape |
| API CP-011 Teacher create/update/publish practice | Có `sourceReportId` + `recommendationIndex`; backend kiểm tra report thuộc lớp và index hợp lệ | Dùng lại contract và kiểm tra hiện có; không thêm endpoint, DB column hoặc AI call |
| CP-011 Student practice và đề xuất tách quiz 2026-12-23 | Student chỉ thấy bản đã gửi; điểm luyện tập tách khỏi Topic mastery | Không thay quyền Student, cách tính điểm, PDF/quiz hoặc legacy LESSON |

Đây là hành động UI mới trên `SCR-TEA-006`, trong khi baseline và CP-011 mô tả history chỉ đọc. Owner đã trực tiếp cho phép hành động tạo record mới; report/snapshot lịch sử vẫn bất biến và không sửa `docs/baseline/` trực tiếp.

## 3. Quy tắc hành vi

1. Chỉ duyệt `recommendations` khi toàn bộ giá trị là mảng; nút chỉ hiện trên phần tử có `title` và `description` là chuỗi không rỗng sau khi `trim`. Không suy đoán nội dung từ `summary`, chỉ số lớp hoặc recommendation thiếu dữ liệu.
2. Form nhận `reportId` và vị trí recommendation từ detail đã được backend cho phép xem; `analysisRef` không cần và không gọi lại AI hay Save report. Giáo viên được sửa nội dung đề xuất mới nhưng không sửa report gốc.
3. `title` của recommendation là gợi ý cho trường tiêu đề. `description` chỉ hiển thị trong vùng **Tham khảo từ phân tích AI**; không tự chèn dữ liệu lớp/nhóm học sinh vào nội dung Student nhận. Giáo viên chọn người nhận và Topic thủ công, xác nhận trước khi gửi.
4. Khi mở form từ một recommendation khác lúc form cũ chưa lưu, hỏi xác nhận để tránh mất nội dung. Đóng form không sửa report. Nếu lưu thất bại, giữ nội dung đã nhập và nguồn report để thử lại.
5. Backend tiếp tục kiểm tra Teacher–Class, report thuộc đúng Class, vị trí recommendation, Student còn thuộc lớp khi ghi, version/idempotency/publish hiện hành. Báo cáo của lớp khác hoặc report không còn truy cập được không tạo được đề xuất.
6. Màn hình lịch sử vẫn hiển thị snapshot tại thời điểm phân tích, không hiển thị dữ liệu live như thể thuộc report cũ. Đề xuất mới có timestamp/trạng thái riêng; không gắn ngược vào `analysisResult`.
7. Không tự gửi cho Student, không tự đổi mastery/task/assessment, không tạo `AIRequestLog` chỉ vì mở history hoặc form.

## 4. Tiêu chí nghiệm thu

1. Giáo viên mở một report đã lưu, chọn một recommendation, mở được form có tiêu đề gợi ý và vùng tham khảo đúng nội dung của report đó.
2. Chọn Student và Topic, sửa nội dung, lưu nháp rồi gửi theo luồng CP-011; record mới lưu đúng `sourceReportId` và `recommendationIndex`.
3. Đóng rồi mở lại trang lịch sử vẫn tạo được đề xuất khác từ cùng report; không cần `analysisRef` cũ và không chạy lại AI.
4. Report/snapshot trước và sau khi tạo đề xuất giống nhau. Không có AI request/log mới; Student chỉ thấy nội dung của đề xuất đã publish, không thấy snapshot nội bộ.
5. Report của lớp khác, Teacher mất quyền lớp, Student rời lớp hoặc recommendation thiếu dữ liệu được xử lý theo quyền/validation hiện hành; không tạo record trái phép.
6. Nhiều lần bấm lưu do retry không tạo bản trùng ngoài quy tắc idempotency CP-011; lỗi upload PDF giữ được bản nháp và cho thử lại như form hiện hành.
7. Hộp thoại history vẫn đóng được; form có label, focus/scroll hợp lý, loading/error/success rõ ràng trên desktop và mobile.

## 5. Kế hoạch triển khai có điều kiện

**Cổng authority:** Owner đã yêu cầu triển khai đúng CP này, gồm form trên trang lịch sử. Nếu muốn nút dẫn sang tab đề xuất thay vì form tại trang lịch sử, cần chỉ thị thay thế; không tự đổi thiết kế.

1. **Kiểm thử trước:** Bổ sung component test ở `class-history` cho recommendation hợp lệ/không hợp lệ, nhiều report, mở/đóng form, giữ đúng report ID/index, trường hợp thay nguồn khi form đang soạn và trạng thái lỗi. Kiểm tra test mới thất bại trước khi sửa production.
2. **UI:** Thêm callback từ `ReportDetailDialog` về `ClassHistory`. Đóng dialog khi tạo, hiển thị `PracticeForm` chung trên trang history với nguồn report đã lưu. Dùng nguồn có kiểu rõ ràng cho saved report và live analysis, tránh giả lập `analysisRef` bằng một giá trị hết hạn. Giữ focus/scroll đến form và đường quay lại danh sách.
3. **Backend regression:** Thêm integration test tạo đề xuất từ report đã lưu qua API CP-011, cả report cũ sau khi analysis context hết hạn; xác nhận report bất biến, đúng source ID/index, quyền lớp/người nhận, không gọi AI. Chỉ sửa backend nếu test cho thấy thiếu kiểm tra hiện hành; không mở rộng endpoint theo mặc định.
4. **Contract và dữ liệu:** Không sinh migration hay thay OpenAPI nếu dùng contract hiện có. Kiểm tra diff để chứng minh không đổi API Student, report history, AI contract và công thức điểm.
5. **E2E:** Chạy luồng phân tích → lưu report → rời trang → mở lịch sử → tạo/lưu/gửi đề xuất → Student xem; kiểm tra PDF/quiz tự tạo nếu đã có fixture. Dùng `TEST_DATABASE_URL` riêng và AI boundary giả lập sẵn có, không phụ thuộc runtime AI live.
6. **Gates:** Chạy test hẹp, `pnpm verify:baseline`, lint, typecheck, test, build, integration, E2E; ghi rõ mọi lệnh không chạy được. Review độc lập diff trước khi kết luận. Giữ nguyên thay đổi đang dở của kế hoạch tách quiz và `docs/report/`.

## 6. Rủi ro và quyết định cần chốt

- History hiện được baseline khóa là chỉ đọc. Owner đã cho phép thao tác tạo **đề xuất mới** trong CP này; report vẫn không thể sửa và baseline vẫn đóng băng.
- Recommendation cũ có thể tham chiếu tình hình lớp đã thay đổi. Form phải ghi rõ đây là nội dung tham khảo tại thời điểm báo cáo và buộc Teacher chọn lại Student/Topic hiện hành.
- Thực hiện cùng workstream với P1 và kế hoạch tách quiz theo chỉ thị mới của Owner. Kiểm chứng integration/E2E của cả ba luồng trước khi kết luận hoàn tất; không bỏ qua lỗi liên quan nếu DB test chưa sẵn sàng.
