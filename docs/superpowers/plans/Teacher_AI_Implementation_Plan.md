# Kế hoạch tích hợp AI cho Teacher

## Mục tiêu và phạm vi

Giáo viên đăng nhập, chọn lớp được phân công, chạy phân tích, đọc nhận xét và đề xuất hỗ trợ, rồi tự quyết định lưu báo cáo. Giáo viên có thể mở lại báo cáo đã lưu từ lịch sử. “AI riêng cho Teacher” trong kế hoạch này là luồng nghiệp vụ riêng sử dụng task `TEACHER_CLASS_ANALYSIS` trên runtime hiện có. Nếu cần runtime hoặc model được phát hành chỉ cho một task Teacher với tiêu chí nghiệm thu riêng, yêu cầu đó cần đề xuất và quyết định riêng theo quy trình thay đổi.

**Đường đi của dữ liệu:** Next.js → NestJS `/api/v1/teacher` → FastAPI `/v1/infer` → Ollama. NestJS đọc PostgreSQL, tính số liệu, xác thực kết quả và lưu báo cáo. FastAPI nhận payload theo AI Contract v1.0.

| Phần | Truy vết |
| --- | --- |
| Phân tích và đề xuất | UC-TEA-005/006, FR-TEA-004/005/006, BR-002/004/007/009/010/011/018/026/035, OD-33, API-TEA-ANALYSIS-001, SCR-TEA-002/005, AI Contract §11 |
| Lưu báo cáo | UC-TEA-007, FR-TEA-007, BR-002/030/031/044, OD-44, API-TEA-REPORT-001, API-DD-002, SCR-TEA-005 |
| Xem báo cáo | UC-TEA-008, FR-TEA-008, BR-045, OD-45, API-TEA-HISTORY-001/002, SCR-TEA-006 |
| Kiểm tra sức chứa và ghi log | CR-002/XAI-001, AI Contract §§14, 15.4, 17, CR-005/ADR-AI-001 và CR-006 |

Đối chiếu [API R3 §§8.5–8.8](../../baseline/API_Specification_v1.5_baseline_final.md#85-api-tea-analysis-001--ai-class-analysis--recommendation), [Use Case](../../baseline/Use_Case_Specification_v1.2_baseline_rev1.md), [Wireframe](../../baseline/Wireframe_Screen_Specification_v1.1_baseline_final.md), [AI Contract](../../baseline/AI_Contract_v1.0_baseline_final.md), [CR-005](../../implementation/releases/CR-005/AI_Contract_Runtime_Portability_Supplement_v1.0_approved.md) và [CR-006](../../implementation/releases/CR-006/CR-006_Downstream_Addendum_v1.0.md).

## Phần có thể dùng ngay

| Mục | Hiện trạng và cách dùng |
| --- | --- |
| Runtime | `ai/app/`, Compose CPU/GPU và `ai/scripts/` còn trong repo. Dùng [hướng dẫn Windows/WSL2](../../implementation/ai-runtime/AI_LOCAL_WINDOWS_SETUP.md) và [runtime README](../../../ai/README.md) để dựng môi trường, kiểm tra health và chạy kiểm thử hợp đồng. Các manifest CPU/T4 hiện có là cấu hình ứng viên. |
| Hạ tầng NestJS | `apps/api/src/ai/` còn `AiModule`, `AiService`, `AiGateway`, `AiRequestLogService`, validator và registry. Task Teacher, prompt `tea-class-analysis-v1`, schema Release 1 và mẫu input/output chính thức còn ở cả hai phía theo vai trò tương ứng. `ai-capacity-preflight.ts` hiện chặn Teacher trước dispatch. |
| Dữ liệu Teacher | `teacher.service.ts` có kiểm tra quyền theo lớp và cách tính số liệu dashboard. Prisma có `TemporaryContext` và `ClassAnalysisReport`. `teacher-history.service.ts`, hai API GET và trang lịch sử đã có. |
| Phần cần viết | API POST tạo phân tích, API POST lưu báo cáo, route `phan-tich-ai`, nút/tab vào phân tích và phần hiển thị lịch sử theo dữ liệu lưu thực tế. |
| Benchmark đã dọn | Corpus 120 ca, runner/dữ liệu kết quả thử và bản nháp lưu report chưa commit đã bị gỡ ở giai đoạn trước. Nếu còn bản sao, kiểm tra revision, model, prompt, cấu hình và dữ liệu trước khi dùng lại. Nếu cần đo lại Teacher, bắt đầu từ fixture Release 1 và bổ sung dữ liệu tổng hợp. Giữ bằng chứng của lần đo ở nơi lưu artifact của nhóm. |

## 1. Làm luồng phân tích Teacher và kiểm tra bằng runtime giả lập

**Tệp dự kiến:** thêm `teacher-analysis.service.ts`, `teacher-analysis.dto.ts` và test tương ứng trong `apps/api/src/teacher/`; sửa `teacher.controller.ts`, `teacher.module.ts`, và phần nội bộ của `teacher.service.ts` nếu cần chia sẻ logic tính số liệu với dashboard. Mở rộng `apps/api/test/teacher.integration-spec.ts` và kiểm tra OpenAPI.

1. Thêm `POST /api/v1/teacher/classes/{classId}/analysis`. Route nhận class ID trên URL, không cần body. Kiểm tra phiên, trạng thái active, vai trò Teacher và quyền phụ trách lớp trước khi lấy dữ liệu.
2. Dùng cùng nguồn dữ liệu và quy tắc tính với dashboard. Kiểm tra OD-33 trên dữ liệu nguồn. Lớp đủ điều kiện khi có ít nhất một AssessmentResult hợp lệ của sinh viên trong lớp hoặc current StudyPlan có ít nhất một StudyTask. Trả `422 INSUFFICIENT_DATA` trước dispatch và trước ghi `AIRequestLog` nếu thiếu cả hai.
3. Tạo snapshot theo API §8.8 và chiếu sang input schema Teacher từ cùng dữ liệu backend. Gửi ID opaque và các số liệu, cờ cảnh báo, lý do đã tính sẵn. Loại tên/email sinh viên khỏi payload gửi runtime.
4. Nối service Teacher với `AiService.infer` cho đúng một attempt, tối đa 60 giây, gồm cả phân tích và đề xuất. Trong môi trường ứng dụng hiện tại, Teacher sẽ nhận `502 AI_RUNTIME_FAILURE` khi thiếu profile. Ở test của Teacher có thể thay `AiService` bằng stub. Kiểm thử envelope, timeout, output và log riêng qua gateway/validator/log service với transport giả lập. Đường gọi thật phải đi qua preflight hiện hành cho đến khi hoàn tất bước 4 của kế hoạch.
5. Sau khi NestJS xác nhận schema, nội dung bắt buộc và tham chiếu, bổ sung `topicName` từ snapshot. Chủ đề AI nêu phải có `weakTopic=true`; student ID phải thuộc tập cảnh báo hoặc cần chú ý do backend cấp. Áp dụng CR-006 cho lần ghi log cuối. Chỉ phát kết quả nghiệp vụ sau khi log thành công được xác nhận. Tạo `TemporaryContext` loại Teacher, gắn chủ sở hữu và `class:<classId>`, lưu snapshot/kết quả, TTL OPEN 60 phút. Trả `200 { analysisRef, expiresAt, result }`.

**Ca chấp nhận:** lớp ngoài quyền, lớp thiếu dữ liệu, lớp chỉ có điểm, lớp chỉ có kế hoạch và nhiệm vụ, output sai tham chiếu, timeout, và log SUCCESS ghi thất bại. Ca lỗi không phát `analysisRef`; ca bị chặn trước dispatch không tạo log inference.

## 2. Thêm API lưu và nối lịch sử có sẵn

**Tệp dự kiến:** thêm `teacher-report.service.ts`, `teacher-report.dto.ts` và tests; nối trong Controller/Module Teacher. Tái sử dụng `TeacherHistoryService` và model hiện có. Kiểm tra response thực tế từ hai API GET trước khi sửa phần đọc lịch sử.

1. Implement `POST /api/v1/teacher/classes/{classId}/analysis-reports` với `{ analysisRef }`. Kiểm tra lại quyền theo lớp và binding của context. Lấy snapshot và kết quả gốc từ backend.
2. Trong một transaction, serialize thao tác trên context, tạo report, lưu replay identity/result rồi đánh dấu `CONSUMED`. Lần đầu trả `201` với `Location`; retry cùng reference và đúng binding trả `200` với cùng report ID. Giữ replay đến mốc muộn hơn giữa `expiresAt` và 10 phút sau `consumedAt`. Kiểm thử hai request đồng thời, context hết hạn/sai binding và lỗi DB làm rollback.
3. Hai API lịch sử chỉ đọc bản đã lưu. Kiểm thử snapshot vẫn giữ nguyên sau khi dữ liệu lớp thay đổi, phân trang đúng và quyền truy cập theo lớp. Tạo lại OpenAPI bằng `pnpm contracts:generate` và đối chiếu request/response bằng `pnpm contracts:check` trước khi nối web.

## 3. Nối màn hình phân tích, lưu và xem lại

**Tệp dự kiến:** thêm `apps/web/app/giao-vien/lop-hoc/[classId]/phan-tich-ai/page.tsx` và component của màn hình; cập nhật `class-navigation.tsx`, dashboard, `lich-su-phan-tich/class-history.tsx`, test UI và `apps/web/e2e/teacher.spec.ts`.

1. Dùng sitemap, wireframe R3 và thành phần Teacher hiện có. Gắn tab/CTA từ tổng quan. Dùng API client và kiểu OpenAPI đã sinh. Hiển thị dữ liệu hệ thống riêng với 5 phần AI gồm tóm tắt, chủ đề yếu, vấn đề tiến độ, nhóm cần chú ý và đề xuất.
2. Xử lý các trạng thái sẵn sàng, đang phân tích, thiếu dữ liệu, vượt ngưỡng đầu vào, lỗi runtime/timeout/output, kết quả hợp lệ, đang lưu, reference hết hạn, lỗi DB và lưu thành công. Lưu do Teacher bấm, gửi đúng reference và hiện CTA **Xem lịch sử** sau khi thành công.
3. Mở báo cáo ở chế độ chỉ đọc với snapshot cũ, gồm cả phân trang. Kiểm tra cách hiển thị báo cáo đã tồn tại, gồm dữ liệu lịch sử có `weakTopics` dạng chuỗi. Dùng giờ địa phương khi hiển thị timestamp.

**Nghiệm thu phần ứng dụng:** test toàn luồng bằng fixture/transport giả lập trong môi trường kiểm thử riêng. Kiểm tra kết quả được lưu, mở lại và giữ nguyên sau khi dữ liệu lớp đổi. Phân biệt kết quả này với nghiệm thu model thật.

## 4. Mở inference thật sau khi profile được duyệt

1. Dựng FastAPI/Ollama theo [hướng dẫn WSL2](../../implementation/ai-runtime/AI_LOCAL_WINDOWS_SETUP.md). Kiểm tra `/health/ready`, model/digest thực tế và hợp đồng bằng `bash ai/scripts/test-contract.sh`. Dùng URL và token ở cấu hình server.
2. Xác định cấu hình đích và kiểm tra xem nhóm có profile đã phát hành khớp model/digest, tokenizer, prompt, runtime và phần cứng hay chưa. Hiện chưa thấy profile đã duyệt cho Teacher trong repo. Health hoặc một lần gọi thành công chỉ chứng minh runtime hoạt động tại thời điểm kiểm tra.
3. Nếu cần đánh giá Teacher trước, tạo bộ 20 ca tổng hợp cho `TEACHER_CLASS_ANALYSIS` với ít nhất 10 ca thông thường, 10 ca biên/thử độ bền, có đầu vào gần ngân sách. Gọi trực tiếp runtime nội bộ trong môi trường đo theo AI Contract, hậu kiểm bằng validator NestJS và rubric. Lưu danh sách phiên bản, cấu hình, fixture, thời gian, kết quả validation và điểm. Kết quả này dùng để sàng lọc chất lượng Teacher.
4. Để phát hành **profile của runtime chung hiện hành**, dùng Task 4B trong [AI Foundation plan](2026-11-07-ai-foundation-implementation.md) và áp dụng AI Contract §17/CR-005. Tối thiểu 20 ca cho từng task trong sáu task, 0% timeout, tối thiểu 95% schema và semantic mỗi task, không sai tham chiếu, chất lượng tiếng Việt tối thiểu 4/5 và có bằng chứng ở biên sức chứa. Tìm bằng chứng tái sử dụng cho đúng cấu hình hoặc tổ chức lượt đo mới. Đây là công việc phát hành cấu hình AI của dự án. Nếu muốn chứng nhận profile chỉ với task Teacher, lập đề xuất thay đổi phạm vi trước khi dùng kết quả Teacher để bật ứng dụng.
5. Khi có profile được duyệt, nối kiểm tra binding và ngân sách cho Teacher ở hạ tầng NestJS, kiểm tra kiểu vai trò và task đúng cho nhánh Teacher. Dùng preflight trên payload thực tế, tính cả prompt/schema/output reserve/safety margin. Profile thiếu hoặc sai binding trả `502 AI_RUNTIME_FAILURE`; profile đúng nhưng đầu vào vượt mức trả `422 AI_INPUT_TOO_LARGE`, cả hai đều dừng trước gọi runtime và trước tạo log attempt. Giữ các nhánh Student/Admin hiện có và kiểm thử hồi quy khi chạm hạ tầng chung.
6. Chạy nghiệm thu thật từ màn hình Teacher trên cấu hình đã duyệt. Ghi model/digest, thời gian, mã lỗi nếu có, số attempt, trạng thái log và kết quả đọc lại report. Gọi runtime trực tiếp chỉ là bằng chứng về runtime. Nghiệm thu ứng dụng cần đi từ web qua NestJS đến runtime và quay lại báo cáo đã lưu.

## Kiểm tra khi triển khai

- Theo thứ tự, chạy test tập trung cho dịch vụ Teacher, UI Teacher và các phần AI dùng chung bị tác động; sau đó chạy `pnpm verify:baseline`, `pnpm contracts:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test` và `pnpm build`.
- Chạy `pnpm test:integration` trên PostgreSQL test riêng. Chuẩn bị E2E theo README và chạy `pnpm --filter @dacn/web test:e2e teacher.spec.ts`; áp dụng `pnpm test:e2e` trước bàn giao theo AGENTS. Ghi riêng kết quả mock và runtime thật.
- Phần code Teacher có thể làm từ bước 1 đến bước 3 trước. Bước 4 là điều kiện để bật live và xác nhận nghiệm thu thực tế. Repo hiện chưa chạy các bước này trong lần lập kế hoạch.
