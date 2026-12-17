# CP-004 — Phân tích lớp Teacher dựa trên dữ kiện có cấu trúc

**Trạng thái:** APPROVED — Project Owner approved implementation in the conversation on 2026-12-15. Approval record: [CP-004 owner approval](../../implementation/releases/CP-004/Project_Owner_Approval_Record_CP-004_2026-12-15.md). Execution follows the independently reviewed [implementation plan](../../superpowers/plans/2026-12-15-teacher-structured-evidence-implementation.md). Teacher runtime dispatch remains blocked pending a separate capacity/profile approval.

## Vấn đề và bằng chứng

Backend đã tính số liệu lớp, cờ chủ đề yếu, lý do `Needs Attention` và cảnh báo tiến độ. AI Contract v1.0 §11 hiện giao cho model viết tóm tắt, lý do, mô tả nhóm và đề xuất trong một lần gọi. Giới hạn ID trong schema giúp kiểm soát ID nào được xuất hiện, nhưng hai ID hợp lệ vẫn có thể bị gắn với lý do sai và câu viết tự do vẫn có thể dùng sai đơn vị. Ví dụ, v23 giữ đúng thành viên nhóm case 02 nhưng ghi ngưỡng 60 điểm dưới dạng `60%`.

Bốn capture gốc được đọc lại bằng checker hiện tại trên máy, với kết quả sau:

| Candidate và ca | Capture `teacher-captures-<ID>.jsonl` | Finding khi đọc lại |
|---|---|---|
| v22 · 03 | `2026-12-15T02-33-52-670Z` | `STUDENT_SCORE_INFERRED_FROM_CLASS_AVERAGE` |
| v22 · 11 | `2026-12-15T02-34-26-398Z` | `NARRATIVE_REASON_CLAIM_MISMATCH` |
| v22 · 12 | `2026-12-15T02-34-52-759Z` | `NARRATIVE_REASON_CLAIM_MISMATCH` |
| v23 · 02 | `2026-12-15T03-18-31-450Z` | `SCORE_MISSTATED_AS_PERCENT` |

## Phạm vi bị ảnh hưởng

| Nguồn | Hiện tại và tác động cần review |
|---|---|
| `UC-TEA-005/006`, `FR-TEA-004/005/006`, `BR-007/016/018/026/035`, `OD-33` | Backend giữ quyền xác định điều kiện chạy và số liệu. Đề xuất chuyển việc diễn đạt dữ kiện vào backend và giao việc chọn trọng tâm, biện pháp hỗ trợ cho AI. |
| AI Contract v1.0 §§5, 11, 14–15 | Một external attempt, giới hạn 60 giây, một log cho attempt. Cần revision cho schema, phân công tạo nội dung, kiểm tra tham chiếu và cách phân loại output mới không hợp lệ. |
| `API-TEA-ANALYSIS-001`, `SCR-TEA-005` | Dự kiến giữ route, shape kết quả và luồng phân tích. Văn bản hiển thị và trường hợp trả lỗi có thể thay đổi dù shape giữ nguyên. |
| `API-TEA-REPORT-001`, `UC-TEA-007/008` | Giữ save theo `analysisRef` và history dùng snapshot đã lưu. Thiết kế này cần kiểm tra lưu/mở report mới lẫn report cũ. |

## Thiết kế đề xuất

1. **NestJS định danh từng dữ kiện trong snapshot.** Mỗi dữ kiện có khóa nội bộ theo request, loại và giá trị đã có trong input authoritative. Ví dụ `F1` là cờ điểm trung bình dưới 60 của ID A, `F2` là cờ hoàn thành dưới 50% của ID B, `F3` là chủ đề yếu cùng điểm trung bình của chủ đề đó. Bằng chứng cấp lớp, cấp chủ đề và cấp học sinh dùng các loại riêng. Metric `null` vẫn là chưa có dữ liệu. Một metric cấp lớp không sinh khóa bằng chứng cấp học sinh. Các lựa chọn nhóm từ nhiều lý do phải tuân theo quy tắc bằng chứng hiện hành.
2. **AI chọn trọng tâm và đề xuất hành động trong một lần gọi.** Candidate nội bộ trả tham chiếu cho các phần cần nêu cùng phương án hỗ trợ dựa trên các tham chiếu đó. Ví dụ `highlight: [F3]`, nhóm A dựa trên `[F1]`, hành động ôn tập gắn với `[F3]` và hỗ trợ kế hoạch gắn với `[F2]`. Với thử nghiệm đầu, dùng loại hành động và tham số có kiểu. Các câu tiếng Việt có dữ kiện do backend kết xuất. Cần quyết định riêng nếu muốn cho model viết mô tả tự do vì trường đó vẫn có thể đưa thêm nhận định sai.
3. **NestJS chỉ kết xuất sau khi validate candidate.** Kiểm tra tồn tại của tham chiếu, loại dữ kiện đúng với section, ID thuộc đúng dữ kiện, yêu cầu nhiều lý do theo từng ID và đích hành động hợp lệ. Backend dùng nguồn authoritative và mẫu tiếng Việt để kết xuất `summary`, `weakTopics`, `progressIssues`, `attentionGroups` và `recommendations`. Ví dụ `F1` hiển thị “điểm trung bình dưới 60”, `F2` hiển thị “tỷ lệ hoàn thành kế hoạch dưới 50%”. Mẫu và quy tắc nhóm cần được duyệt dựa trên hành vi Teacher hiện hành, kể cả trường hợp chỉ có progress warning. FastAPI tiếp tục vận chuyển JSON parsed và NestJS giữ trách nhiệm validate. Candidate sai cần kết thúc bằng lỗi đã được phê duyệt trước khi cấp `analysisRef`. Không sửa candidate sai để tạo kết quả thành công.

## Các quyết định cần duyệt

- Phê duyệt việc backend tạo câu chứa dữ kiện, schema nội bộ có phiên bản và phạm vi hành động AI được chọn. Chốt cách thể hiện lớp có dữ liệu hợp lệ nhưng không có cờ cá nhân, trường nào được rỗng, cách giữ đề xuất hữu ích và cách xử lý nhóm hợp lệ có nhiều lý do. Đối chiếu public response, màn hình và lỗi trước khi chốt revision.
- Chốt ánh xạ lỗi khi candidate thiếu dữ kiện bắt buộc, dùng khóa sai loại hoặc không khớp ID. Không đổi capacity preflight, giới hạn external attempt hay cách đếm log như một hệ quả mặc định của thiết kế.
- Gắn phiên bản mới với schema, prompt và hồ sơ capacity thích hợp trước khi dùng. Giữ khả năng đọc snapshot và report hiện có. Quay lại cấu hình runtime được phê duyệt gần nhất nếu thử nghiệm thất bại. Một diagnostic PASS không cấp quyền dispatch hoặc approval cho profile.

## Tiêu chí kiểm chứng

1. **Trước GPU**, dùng snapshot/capture tổng hợp từ các ca 02, 03, 11, 12 và 16 để thử bộ validate và kết xuất. Case 02 giữ riêng lý do của A và B, điểm render theo thang 0–100 và completion theo phần trăm. Case 03, 11, 12 cho phép dữ kiện cấp lớp có sẵn nhưng không tạo phát biểu cá nhân thiếu nguồn. Case 16 mỗi thành viên phải hỗ trợ lý do được kết xuất. Thêm ca tham chiếu ngoài input, sai loại, lặp, nhóm hợp lệ với nhiều lý do, progress-only, null, lỗi kết thúc không tạo `analysisRef`, và snapshot lưu trước revision.
2. **Sau khi có phê duyệt và plan riêng**, thử một cấu hình trên cùng model trước. So sánh tính chính xác, tiếng Việt, mức hữu ích, số token và latency với capture trước đó. Tiếp tục cổng ca trọng điểm, cổng sáu ca và full20 theo plan được duyệt. Mỗi attempt tối đa 60 giây, không có tham chiếu sai hoặc nhận định sai khi rà dữ kiện. Dùng tiêu chí chấm tiếng Việt hiện có. Giảm lỗi về đơn vị và phạm vi dữ kiện là mục tiêu. Tác động đến token, latency và chất lượng đề xuất cần đo thực tế.
