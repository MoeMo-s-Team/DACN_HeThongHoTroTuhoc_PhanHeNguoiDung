# CP-008 — Bật AI Teacher trong development trước khi chứng nhận capacity

**Status:** APPROVED FOR DEVELOPMENT EXCEPTION — chủ dự án yêu cầu triển khai trực tiếp ngày 2026-12-15; [approval record](../../implementation/releases/CP-008/Project_Owner_Approval_Record_CP-008_2026-12-15.md). Capacity certification vẫn PENDING.  
**Created:** 2026-12-15  
**Author:** Codex  
**Trigger:** Người dùng yêu cầu xác định phần còn thiếu để áp dụng AI Teacher và bỏ bước kiểm thử còn lại để áp dụng ngay.

## 1. Summary

Ngoại lệ được chủ dự án duyệt riêng cho `TEACHER_CLASS_ANALYSIS` trong môi trường development, dùng candidate structured-evidence v3 hiện có trước khi hoàn thành conformance/capacity và chấm chất lượng thủ công. Approval chỉ cấp quyền development dispatch trong §5, không chứng nhận capacity hoặc cấp quyền production.

## 2. Reason for Proposal

- [x] Existing baseline behavior cần thay đổi.
- [x] API/UI/AI behavior cần thay đổi.

Yêu cầu hoãn kiểm thử không tạo ra capacity profile hợp lệ. AI Contract và supplement CR-005 vẫn yêu cầu chặn trước dispatch khi thiếu profile, kể cả demo. Không thể chỉ đổi biến môi trường để bỏ điều kiện này theo authority hiện hành.

## 3. Affected Baseline

| Type | Reference | Tác động |
| --- | --- | --- |
| Use Case | `UC-TEA-005/006`, `UC-TEA-007/008` | Cho phép phân tích thật và dùng kết quả cho lưu/lịch sử trong development. |
| Requirement | `FR-TEA-004/005/006/007/008`, `FR-COM-005/006` | Giữ nguồn số liệu, log và xử lý lỗi; ngoại lệ chỉ ở điều kiện release/dispatch. |
| Business Rule | `BR-002/004/007/009/010/011/018/026/030/031/035/044/045` | Giữ quyền lớp, dữ liệu tối thiểu, chỉ số và lưu snapshot theo quy tắc đã duyệt. |
| API | `API-TEA-ANALYSIS-001`, `API-TEA-REPORT-001`, `API-TEA-HISTORY-001/002` | Endpoint phân tích có thể thực sự dispatch thay vì bị từ chối do thiếu profile. Giữ method, route, response và error catalog. |
| Screen | `SCR-TEA-005/006` | Có thể chạy model, xem, lưu và mở kết quả thật trong development. |
| AI | AI Contract v1.0 §§15.4/17; R3/CR-002 capacity binding; CR-005 Runtime Portability Supplement §§5–6 | Cần ngoại lệ có phạm vi thay cho yêu cầu profile trước dispatch. |
| Approval hiện có | CP-004 owner approval ngày 2026-12-15, phần Approved scope | Chỉ duyệt triển khai structured evidence; chưa duyệt capacity hoặc dispatch. |

## 4. Current Baseline Behavior

Thiếu/mismatch capacity profile phải dừng trước network dispatch, trả `502 AI_RUNTIME_FAILURE`, không tạo attempt log cho request chưa dispatch. Profile phải bind model, tokenizer/estimator, prompt, runtime/options và budget đã đo. CR-005 supplement §5 ghi rõ “không bypass trong demo”.

Mã hiện có chỉ cho ngoại lệ Student đi qua `assertAiCapacityProfileAvailable`. Teacher bị chặn. `AiService.infer` còn có điều kiện role/synthetic-data dành cho Student; chỉ thêm Teacher vào danh sách task không đủ.

## 5. Proposed Behavior

1. Thêm cờ riêng `TEACHER_AI_DEV_ENABLED`, mặc định `false`. Ngoại lệ chỉ hoạt động khi `NODE_ENV=development`, database `dacn`, cấu hình runtime hợp lệ và cờ này là `true`. Production tiếp tục bị chặn. Không bật thêm task Student/Admin.
2. Giữ xác thực, Teacher ACTIVE, phân công lớp và điều kiện dữ liệu tối thiểu. Trong phạm vi database development được duyệt, dữ liệu của lớp Teacher được phân công có thể được gửi đến runtime local; không áp dụng nhầm kiểm tra role Student hoặc synthetic scope Student vào nhánh Teacher.
3. Dùng đúng `deployment/model-manifest.teacher-structured-evidence-v3-candidate.json`: model `qwen2.5:7b-instruct-q4_K_M`, digest đã pin; prompt `tea-class-evidence-v3`, task version `structured-evidence-v1`, schema pack `teacher-evidence1`. Giữ các options trong manifest. Không sửa manifest cũ và không đổi `capacityCertification: NONE` thành chứng nhận giả.
4. Một external attempt, tối đa 60 giây; giữ schema/semantic/reference validation, dựng câu từ dữ kiện backend, xử lý lỗi và attempt logging theo CR-006. Không retry/repair/truncate input để giả thành công.
5. Giữ thao tác Teacher xác nhận lưu, `analysisRef`, context/replay nguyên tử và history đọc snapshot. Không tự áp dụng đề xuất vào dữ liệu sinh viên.
6. Hoãn benchmark bổ sung, chấm thủ công và test suites theo yêu cầu của người dùng. Kiểm tra cấu hình và readiness phục vụ khởi động được ghi nhận riêng; không gọi chúng là conformance/capacity PASS. Không tự ghi bất kỳ kiểm thử chưa chạy nào là đạt.
7. Dùng ngoại lệ này cho development cho đến khi chủ dự án thu hồi hoặc thay bằng profile được duyệt; tắt cờ là đường rollback. Không mở quyền production từ ngoại lệ này.

## 6. Why Existing Baseline Cannot Satisfy the Request

Đây là đổi điều kiện cho phép gọi AI quan sát được, không phải refactor hay tối ưu nội bộ. Bỏ test suites không giải quyết thiếu tokenizer/estimator, budget, profile binding và approval. Cần duyệt ngoại lệ cụ thể thay vì dùng báo cáo 20 ca như chứng nhận capacity.

## 7. Impact Analysis and Downstream Updates

- Backend: cập nhật wiring config trong `ai.module.ts`, nhánh preflight và orchestration trong `ai.service.ts`; không bỏ các kiểm tra Student hiện có hoặc quyền Teacher ở application service.
- Deployment: chọn manifest v3, khởi động Ollama/FastAPI với GPU và model/digest đúng; đồng bộ token riêng tư với NestJS. Không in token hoặc commit `.env`.
- Documentation: thêm cờ mặc định tắt vào `.env.example`, runbook bật/tắt và bản ghi approval downstream nếu chủ dự án duyệt. Không sửa frozen baseline hay manifest checksum.
- Database/API/UI: không thêm schema/migration/endpoint/UI flow; dùng luồng Teacher đã triển khai. Trạng thái chất lượng/capacity vẫn pending.
- Tests: không chạy suite hoặc GPU benchmark trong công việc soạn đề xuất này. Nếu ngoại lệ được duyệt cùng việc hoãn test, báo rõ phần chưa kiểm thử khi triển khai.

## 8. Evidence and Risks

Theo `docs/implementation/Teacher_Structured_Evidence_Profile_Review.md`, lần screen `2026-12-15T07-41-51-972Z` đạt 20/20 schema/semantic, không timeout hoặc vi phạm reference/render; manual quality và capacity vẫn chưa duyệt. Kết quả đó là bằng chứng lịch sử, không phải lần chạy mới trong task này.

Chưa có budget đầu vào đo bằng tokenizer/estimator. Request lớn có thể vượt context hoặc timeout; đề xuất có thể còn chung chung. Hoãn test có thể để lọt regression. Chủ dự án cần chấp nhận những hạn chế này trong phạm vi development nêu trên.

Quan sát hiện tại: `docker ps` thấy PostgreSQL của dự án nhưng không thấy container Ollama/FastAPI đang chạy. Chưa kết luận về dịch vụ chạy ngoài Docker hoặc host khác.

## 9. Decision Required

Chủ dự án đã yêu cầu “triển khai kế hoạch CP-008” và chỉ kiểm tra backend; giao diện do chủ dự án tự test. Đây là approval của chủ dự án cho phạm vi development ở §5, gồm hoãn các gate còn lại và xử lý dữ liệu lớp development qua runtime local. [Kế hoạch triển khai](../../superpowers/plans/2026-12-15-cp008-teacher-development-dispatch.md) đã qua review độc lập. Agent ghi nhận quyết định của chủ dự án, không tự cấp chứng nhận capacity.
