# CP-003 — Ổn định STUDENT_STUDY_PLAN_GENERATION trong giới hạn 60 giây

**Status:** DRAFT
**Created:** 2026-11-24
**Author:** Codex
**Trigger:** UX-001 — phân tích HTTP 504 và yêu cầu chọn hướng kiến trúc sau khi prompt A/B/B2 không đạt.

## 1. Summary

Đề nghị Product Owner quyết định các quy tắc lập kế hoạch còn thiếu, sau đó đánh giá một kiến trúc có điều kiện: backend tạo các task slot xác định từ quy tắc đã duyệt; AI chỉ viết nội dung học tập tiếng Việt cho từng slot; backend ghép các giá trị cấu trúc đã xác định vào output preview hiện tại. Đây là thay đổi vai trò AI và quy tắc nghiệp vụ, không phải tối ưu prompt thuần túy. Không triển khai trước khi có quyết định PO và governance revision/waiver phù hợp.

Mục tiêu là giảm output không bị chặn, giữ nội dung tiếng Việt hữu ích, bảo toàn API Preview/Apply, và đáp ứng gate timeout dưới 60 giây. Proposal không đặt số task tối đa hoặc phân bổ giờ/ngày thay PO.

## 2. Reason for Proposal

- [x] Existing baseline behavior cần thay đổi.
- [x] API/UI/AI behavior có thể thay đổi.
- [x] Quy tắc nghiệp vụ cần được PO xác định trước khi triển khai.

### Bằng chứng hiện có

| Nguồn | Kết quả được cung cấp cho điều tra | Ý nghĩa |
|---|---|---|
| GPU T4, Qwen2.5 1.5B Q4_K_M, A `normal-07` | 9 task, 1.348 output token, 13.422 giây; validator PASS nhưng còn nhiệm vụ lặp | Một request thành công chưa chứng minh chất lượng ổn định; output vẫn dư thừa. |
| GPU T4, cùng fixture, B2 | Trên 60 giây; ít nhất 58 task hoàn chỉnh, 53 title và 55 goal bị lặp thêm; JSON chưa kết thúc | Output không bị giới hạn có thể tiếp tục sinh và không hoàn tất trong deadline. |
| GPU benchmark cũ, 20 Generation fixture | 8/20 timeout | Timeout xuất hiện trên tập rộng hơn một fixture. |
| Prompt chính thức hiện hành | Yêu cầu dùng Topic/goal/availability/dates và Topic ID hợp lệ; không quy định số task, uniqueness hoặc độ dài | Prompt không cung cấp tiêu chuẩn để kiểm soát cardinality và trùng ý. |
| Generation output schema | `tasks` là array không có `maxItems`; không có giới hạn số trường/độ dài văn bản | Schema không đặt trần cho kích thước output. |

Các số liệu benchmark trong bảng là bằng chứng đã được cung cấp trong yêu cầu/phiên điều tra; raw GPU capture không được kiểm tra lại trong tác vụ viết proposal này. Không chạy inference mới.

## 3. Affected Baseline

| Type | Reference | Current meaning / impact |
|---|---|---|
| Use Case | `UC-STU-003`, `UC-STU-005`, `UC-STU-006` | Student cung cấp goal/time/deadline; AI preview; Student quyết định Apply; Apply là bước lưu. |
| Requirement | `FR-STU-005`, `FR-STU-006` | Generation tạo preview cá nhân hóa từ assessment, goal, thời gian, deadline và Topic hợp lệ; Student chỉnh các field được phép rồi Apply/Reject. |
| Business Rule | `BR-021`, `BR-022`, `BR-033`, `BR-034`, `BR-035`, `BR-037` | Giới hạn chỉnh sửa, Topic seed, một Course demo, assessment mới nhất, minimum data; hiện AI sinh `planTitle` và task data, backend sở hữu goal tổng và xác thực Topic. |
| API | `API-STU-PLAN-001` (`POST /api/v1/student/study-plans/generate`), `API-STU-PLAN-002` (Apply) | Đề xuất giữ nguyên route, request/response shape và Preview/Apply. Cardinality/nội dung tasks là observable behavior và cần được đánh giá theo API baseline. |
| Screen | `SCR-STU-003`, `SCR-STU-005` | Goal/time/deadline draft và StudyPlan preview. Không đề xuất bỏ preview hoặc quyền chỉnh sửa đã quy định. |
| AI Contract | v1.0 §9.1–9.5, §6.2, §15, §17 | §9 giao AI trả planTitle và các task fields; §9.5 yêu cầu AI tạo task; §15 bind capacity profile với model/prompt/schema; §17 đặt benchmark gate. B cần revision hoặc waiver có giới hạn. |
| SRS | `AI-INT-001..005`, `NFR-PERF-003..005`, `FR-STU-005` | AI request tối đa 60 giây; structured output; loading/error behavior; Generation behavior. |
| Architecture | §14.4 Timeout, AI orchestration boundaries | External attempt tối đa 60 giây; không chuyển sang async job/polling nếu chưa có quyết định kiến trúc/change. |
| Runtime/schema | `ai/app/tasks/registry.py`; `student-study-plan-generation.input.schema.json`; `student-study-plan-generation.output.schema.json`; NestJS Generation service và `AiOutputValidator` | Hiện AI chọn Topic và sinh toàn bộ fields; backend kiểm tra rồi enrich topic name/tạo preview ID. Đây là implementation evidence, không thay baseline. |

## 4. Current Baseline Behavior

### Trách nhiệm hiện được quy định

- Backend validate goal, `availableHoursPerWeek`, deadline; chuẩn hóa giờ thành phút; tạo `planningStartAt`; lấy AssessmentResult mới nhất và Topic hợp lệ; kiểm tra minimum data trước khi gọi AI. Backend cũng giữ goal tổng authoritative, sinh `previewTaskId`, enrich tên Topic, validate output và chỉ lưu StudyPlan sau khi Student chấp nhận. (SRS `FR-STU-005/006`; UC-STU-005; BR-021/034/035/037; AI Contract §9.1–9.4.)
- AI tạo `planTitle`, chọn Topic ID từ input và sinh `title`, `goal`, `expectedMinutes`, `dueDate`, `priority`, `reason`. Output phải có ít nhất một task, Topic tham chiếu hợp lệ, thời lượng dương, priority hợp lệ và ngày trong khoảng `planningStartAt..targetDeadline`. (AI Contract §9.3–9.5; FR-STU-005; BR-037.)
- Student xem preview, được chỉnh các field theo BR-021 rồi chọn Apply hoặc Reject. AI không ghi thẳng database và không thay Student quyết định. (UC-STU-005/006; API-STU-PLAN-001/002.)

### Điều baseline chưa quyết định

- Không có số task tối đa trên Topic/kế hoạch, công thức chọn Topic, quy tắc tách một Topic thành nhiều task, định nghĩa task trùng ý, tổng phút tối đa theo tuần, hay thuật toán chia lịch và ưu tiên. Schema không có `maxItems`. Không được tự biến các lựa chọn này thành business rule.

## 5. Proposed Behavior

### Khuyến nghị có điều kiện: Phương án B — backend lập khung, AI viết nội dung

Sau khi PO phê duyệt quy tắc ở §7:

1. Backend dùng assessment, goal, availability, deadline và quy tắc được duyệt để chọn Topic/task slot và xác định các giá trị cấu trúc mà quy tắc giao backend tính. Không tự suy ra quy tắc trước khi PO quyết định.
2. Backend gửi một inference request cho AI với các slot đã xác định. Mỗi slot có khóa tham chiếu opaque do backend tạo; khóa này không phải resource/DB ID. AI chỉ viết tiếng Việt cho plan title và nội dung học tập được xác định trong contract mới (đề xuất: title, goal riêng, reason tùy chọn).
3. Backend ghép nội dung AI với Topic, expected minutes, due date, priority từ slot; kiểm tra slot đầy đủ/duy nhất, schema, semantic quality và reference boundary; sau đó serialize theo response preview hiện tại.
4. Giữ nguyên endpoint, human confirmation, goal tổng backend-owned, Preview/Apply và giới hạn external attempt 60 giây. Nếu AI thiếu slot, trả lỗi theo semantics đã được PO/governance duyệt; không âm thầm bỏ task hoặc fabricate nội dung.

Để giữ output hữu hạn, số slot và độ dài nội dung phải có giới hạn đã được duyệt, thể hiện trong contract/schema version mới. Không tự đặt task cap, `num_predict` cap hay giới hạn văn bản trong proposal này. Nếu không thể chốt giới hạn sản phẩm, phương án B chưa đủ điều kiện triển khai.

### Thay đổi cần thiết so với baseline

- BR-037 hiện quy định AI sinh toàn bộ task data. Cần sửa BR-037 hoặc phê duyệt waiver giới hạn rõ fields/flow; không thể tuyên bố B conformant với câu chữ hiện tại.
- AI Contract §9 input/output/prompt/validation phải được revision/version hóa để đưa slot vào input và định nghĩa phần AI còn sinh. Không thay file v1.0 đã frozen.
- JSON response công khai có thể giữ nguyên shape, nhưng số lượng và nội dung task phản ánh quy tắc mới; đây vẫn là thay đổi observable behavior, cần rà soát/revision SRS, Business Rules, UC và API Specification.

## 6. Alternatives

| Tiêu chí | A. Giữ kiến trúc, tăng kiểm soát output | B. Backend lập slot, AI viết nội dung (khuyến nghị có điều kiện) | C. Chia nhiều bước inference |
|---|---|---|---|
| Timeout 60 giây | **Thấp.** Validator/dedup sau inference không ngăn model sinh quá lâu. Schema constraints chỉ giúp nếu backend/runtime áp dụng chúng trong decode; cần benchmark chứng minh. | **Cao hơn.** Số slot và text có thể giới hạn trước inference sau khi có quy tắc PO. Vẫn cần benchmark T4; không cam kết chỉ từ thiết kế. | **Thấp–trung bình.** Có thể giảm output mỗi lần, nhưng tổng latency và số lần gọi tăng; các stage chia sẻ deadline 60 giây của HTTP flow. |
| Tương thích AI Contract/API | Không đổi contract nếu chỉ log/validate; nhưng reject/dedup task có ý nghĩa làm thay đổi preview. Giữ nguyên API shape. | **Không conformant nguyên trạng với AI Contract v1.0/BR-037.** Có thể giữ REST shape nhưng phải sửa internal contract và baseline nghiệp vụ liên quan. | Thay đổi orchestration, số external attempts, error/log semantics; cần architecture/contract/API timeout review. |
| Chất lượng kế hoạch | Không đảm bảo tránh lặp nếu chỉ phát hiện sau sinh; loại bỏ task có thể làm thiếu nội dung/Topic. | Có cơ hội tốt nhất để giảm trùng: một task slot có mục tiêu riêng, nội dung tiếng Việt ngắn; phụ thuộc quy tắc Topic/task được PO duyệt. | Validation giữa bước có thể phát hiện lỗi sớm, nhưng bước sau có thể lặp hoặc bỏ Topic; thêm prompt/context khiến chất lượng không tự động tăng. |
| Chi phí T4 | Một inference nhưng có thể tốn thời gian GPU cao nếu sinh dài; validator hậu xử lý rẻ. | Một inference, kỳ vọng ít output tokens hơn; có chi phí backend tính slots và validation nhưng không thêm lượt GPU. | Nhiều lượt GPU mỗi kế hoạch; tổng token và cold-load/overhead có thể cao hơn. |
| Độ phức tạp | Thấp nếu chỉ thêm metrics/validation; trung bình nếu thêm dedupe/repair. Repair bằng inference không được khuyến nghị trong 60 giây. | Trung bình: planning rule, internal schema/adapter, kiểm tra mapping slot và tài liệu governance. | Cao: state giữa bước, timeout ngân sách, xử lý partial failure, log và khả năng khôi phục. |
| Kiểm thử/rollback | Dễ rollback; dễ chứng minh schema, khó chứng minh latency. | Kiểm thử rule thuần backend, slot-completeness, paired fixtures; rollback bằng version/config prompt route sau khi profile tương ứng được phát hành. | Khó kiểm soát nondeterminism và đo end-to-end; rollback liên quan orchestration. |
| Trùng lặp/thiếu Topic | Dedupe có thể loại nội dung hợp lệ hoặc khiến Topic biến mất; không ngăn model sinh vô hạn. | Slot duy nhất/reference check giúp không mất Topic đã chọn; quality semantic cần validator. Chọn Topic sai theo rule mới vẫn có thể gây thiếu Topic phù hợp. | Nhiều lần sinh có thể tạo trùng giữa các stage hoặc bỏ sót; cần orchestration reconciliation. |
| Nhận định | Phù hợp làm hardening phụ trợ/observability, không phải giải pháp timeout khi output runaway. | Hướng tốt nhất **nếu PO chấp thuận thay đổi trách nhiệm và định nghĩa quy tắc**; chưa được phép triển khai. | Không khuyến nghị trong giới hạn 60 giây và mục tiêu tối thiểu khả thi. |

## 7. Quy tắc lập kế hoạch — lựa chọn cho Product Owner

Tất cả mục dưới đây là **PROPOSED — chưa phê duyệt, không phải rule hiện hành**. Cần PO chọn/điều chỉnh trước khi thiết kế backend slot algorithm.

| Chủ đề cần quyết định | Lựa chọn cần PO cân nhắc | Hệ quả cần chấp thuận |
|---|---|---|
| Topic nào được đưa vào plan | P1: AI hiện chọn trong toàn bộ Topic dựa trên assessment/goal. P2: backend xác định Topic theo một rule đã duyệt (ví dụ phân loại assessment + liên quan goal). P3: yêu cầu một mức coverage Topic do PO chọn. | P2/P3 chuyển quyết định từ AI sang backend; tiêu chí và tie-break phải test được. Không mặc định mọi Topic bắt buộc phải có task. |
| Một Topic có nhiều task khi nào | P1: một task/Topic cho một learning outcome. P2: nhiều task chỉ khi mỗi task có hành động/kỹ năng hoặc mức tiến triển khác nhau được nêu rõ; số lượng dựa trên slot rule được duyệt. | Cần quyết định phân rã theo mục tiêu, độ yếu, hay chuỗi học (học → luyện → tự kiểm tra); không đặt số task cứng nếu PO chưa quyết. |
| Task trùng lặp vô ích | PROPOSED: coi là trùng nếu cùng Topic và cùng hành động/kết quả học tập/deliverable, dù title diễn đạt khác. Nhiệm vụ lặp lại có thể hợp lý khi hành động, độ khó, giai đoạn hoặc evidence khác nhau. | Cần rubric semantic và ví dụ chấp nhận/từ chối để validator/reviewer không loại nhầm ôn tập có chủ đích. |
| Task đủ cụ thể | PROPOSED: có động từ hành động + đối tượng kiến thức + kết quả/evidence có thể tự kiểm tra; nội dung vẫn gọn, tự nhiên bằng tiếng Việt. | Nếu thêm deliverable field riêng thì đổi schema; lựa chọn tối thiểu là diễn đạt trong title/goal hiện có. |
| Số lượng/task budget | PO quyết định chính sách sinh slot hữu hạn dựa trên Topic đã chọn, khoảng thời gian và phân đoạn học được chấp thuận. Cần số trần hoặc hàm xác định có upper bound để đảm bảo output budget. | Không có upper bound đã duyệt thì không thể chứng minh output bounded; không tự gán `maxItems`. |
| Phân bổ giờ theo tuần | P1: tổng expected minutes trong mỗi tuần không vượt `availableMinutesPerWeek`. P2: `availableMinutesPerWeek` là ngân sách tuần, phân bổ theo các tuần còn lại; xử lý tuần lẻ theo nguyên tắc PO chọn. | Hiện baseline chỉ yêu cầu từng `expectedMinutes > 0`; tổng theo tuần và cách hiểu thời gian khả dụng chưa khóa. Chọn rule trước khi backend tính minutes. |
| Ưu tiên | PROPOSED: dùng classification/assessment mới nhất và liên quan goal; PO xác định mapping sang HIGH/MEDIUM/LOW và cách xử lý hòa. | Backend không được tự tạo cách quy đổi score/priority khi chưa được duyệt. |
| Due date | P1: phân bổ đều trong các tuần/ngày hợp lệ. P2: sắp theo dependency/priority. P3: lịch theo slot tuần rồi dồn ngày trong tuần. PO quyết định timezone/day-boundary và xử lý tuần đầu/cuối không trọn. | Mọi ngày vẫn nằm trong `[planningStartAt, targetDeadline]`, ISO 8601/UTC; cần nhất quán với BR-031/037. |
| Goal quá rộng hoặc thời gian không đủ | P1: tạo plan khả thi một phần theo rule ưu tiên và nêu giới hạn trong reason. P2: trả lỗi hiện có sau khi xác định điều kiện ineligible/insufficient theo API. P3: yêu cầu Student chỉnh goal/time trước khi gọi AI nếu API flow cho phép. | Không được tự thêm trạng thái/error hoặc silently omit Topics. P1 cần nội dung cảnh báo phù hợp; P2/P3 có thể cần API/UI/UC revision. |

## 8. Why Existing Baseline Cannot Satisfy This Request

Prompt A đã sinh output dài và lặp; B/B2 vẫn không giới hạn task và B2 tiếp tục sinh sau 60 giây. Chỉ sửa prompt, log hoặc validator hậu inference không cung cấp upper bound cho lượng text trước khi hoàn tất. Thêm `maxItems`, task cap, dedupe có tính loại bỏ, hoặc chuyển chọn Topic/giờ/ngày sang backend sẽ tạo ràng buộc hành vi hoặc phân công trách nhiệm mới; AI Contract §15 cũng nêu schema pack không được đặt `maxItems` tùy tiện để né context/capacity.

Vì vậy cần PO xác định business policy, sau đó proposal/CR cập nhật tài liệu có thẩm quyền. Tăng timeout, retry, truncate JSON, hay bỏ validator không phù hợp với ràng buộc 60 giây và contract hiện hành.

## 9. Impact Analysis

### Requirements / Use Cases

- Đối chiếu/revision `FR-STU-005/006`, `UC-STU-003/005/006`: ai chọn Topic, ai xác định số task và các giá trị lịch; giữ Student preview, edit scope, Apply/Reject.
- Nếu task plan cardinality hoặc cách xử lý goal/time không đủ thay đổi, cập nhật Acceptance Criteria và các luồng lỗi tương ứng. Không mở rộng sang UC khác.

### Business Rules

- `BR-037` cần sửa hoặc waiver: baseline hiện giao AI sinh `planTitle` và StudyTask data. Rule mới phải xác định Topic inclusion, phân rã task, trùng lặp, time budget/priority/due-date, giới hạn output và trường hợp không đủ nguồn lực.
- `BR-021/022/033/034/035` tiếp tục giữ nguyên các quy tắc chỉnh preview, Topic seed, Course chính, assessment mới nhất và minimum data trừ khi PO quyết định revision riêng.

### API

- Đề xuất giữ route, request DTO, response JSON shape và Preview/Apply semantics của `API-STU-PLAN-001/002`.
- Dù schema HTTP không đổi, nội dung/cardinality của `preview.tasks` và cách biểu đạt plan không khả thi là observable. Cần API owner xác nhận revision/erratum và không tự đổi error code.

### UI / Wireframe

- Duy trì loading/error state, preview, chỉnh sửa các field BR-021, và explicit Apply/Reject. Nếu PO chọn trả yêu cầu làm rõ goal/time, đánh giá `SCR-STU-003/005`, UI copy và request flow trước khi implement.

### Database

- Không đề xuất thay đổi DB schema. Task slot chỉ là request-local internal data, không persist trước khi Student Apply.
- Preview/TemporaryContext và atomic Apply semantics tiếp tục theo baseline.

### AI / Runtime / Schema

- Tạo successor version cho internal AI Contract và schema pack; không chỉnh AI Contract v1.0 hoặc schema pack release1.
- Input mới mang bounded slots và opaque slot refs. Output AI chỉ chứa field text được PO/contract cho phép; backend validate đầy đủ/duy nhất slot refs, rồi materialize output v1 REST.
- Giữ tiếng Việt cho content. Không log raw prompt/response mặc định; benchmark capture chỉ dùng synthetic fixture và kho an toàn có quyền hạn.
- Schema cần ràng buộc số slot/độ dài chỉ sau khi PO duyệt. Validator kiểm tra slot completeness, uniqueness, reference, string quality; không tự drop/repair/AI retry.

### Manifest / Capacity Profile

- Không cập nhật `docs/baseline/BASELINE_MANIFEST.sha256` bằng proposal này.
- Nếu được duyệt, phát hành schema pack mới bất biến với checksum manifest riêng theo quy trình AI Contract; cập nhật prompt/schema version và manifest triển khai tương ứng trong cùng release.
- Prompt/schema/model/options thay đổi làm profile capacity hiện tại không còn tự động áp dụng. Phải bind profile mới theo deployment; benchmark gate AI Contract §17 cần được đáp ứng trước release.

### Tests / Benchmark

- Unit test rule backend: Topic selection, slots, phút, ưu tiên, due date, upper bound và mọi boundary sau khi PO chốt.
- Validator tests: slot thiếu/thừa/trùng/không biết, content rỗng/lặp, Topic ngoài input, thời lượng/ngày/priority sai; assert không có silent repair.
- API integration: request/response/error unchanged nếu là quyết định cuối; TemporaryContext preview, Student edits theo BR-021, Apply/Reject và không persist khi lỗi.
- Paired A/B trên 20 Generation fixtures, cùng model digest, T4 profile, input nguồn, deadline 60 giây và options; mỗi fixture/arm theo protocol đã duyệt. Đo prompt/output token bằng counter chính xác của runtime, latency, eval throughput, task/slot count, duplicate title/goal/semantic, schema/semantic/reference PASS và reviewer-rated Vietnamese usefulness.
- Gate: timeout 0%; schema/semantic ≥95% theo AI Contract §17 cho task key; reference violation 0%; không thiếu slot đã được backend quyết định; không có duplicate vô ích theo rubric PO; review tiếng Việt không kém A. Nếu bất kỳ timeout hay quality gate fail, NO-GO, không tăng timeout.
- Nếu cấu hình dùng chung model/options/runtime thay đổi, re-run benchmark các task key liên quan và đánh giá lại toàn deployment profile; nếu chỉ contract/prompt/schema Generation đổi, cập nhật/rebind profile và chạy benchmark đầy đủ cho Generation trước, các task khác chạy lại khi profile binding/shared settings yêu cầu.

## 10. Risks

### Nếu chấp thuận sau khi chốt quy tắc

- Có thể mất tính cá nhân hóa nếu rule backend chọn Topic không phản ánh đủ goal/assessment; cần các fixture boundary và human review.
- Model vẫn có thể bỏ slot, sinh text lặp hoặc không hoàn tất trong 60 giây; backend phải reject an toàn và benchmark gate phải chặn release.
- Nâng internal contract/schema/prompt version gây profile capacity cũ không tương thích; rollout phải version hóa và có rollback.
- Task count/schedule thay đổi so với kỳ vọng hiện tại dù HTTP schema giống nhau; PO/API owner phải chấp thuận behavior.

### Nếu không chấp thuận

- Giữ contract hiện tại nhưng 504 và output lặp chưa được giải quyết; validator có thể phát hiện lỗi sau khi đã tiêu tốn gần hết 60 giây.
- Có thể tiếp tục observability và benchmark để xác định profile/model phù hợp, nhưng prompt-only tuning chưa có bằng chứng đủ để đạt gate.

## 11. Kế hoạch triển khai tối thiểu nếu được duyệt

1. PO chọn các quyết định §7; AI/API owners xác định rõ revision/waiver và giữ baseline hiện tại nguyên trạng cho đến khi phát hành revision được duyệt.
2. Viết CR/revision cho SRS, Business Rules, Use Case và internal AI Contract. Chốt bounded slot function, output text budget, error semantics và mapping API trước code.
3. Tạo schema/prompt version mới bên cạnh version cũ; triển khai planner thuần backend và validator slot-map; không thay model/timeout/capacity profile trong cùng thay đổi nếu không cần.
4. Chạy unit/integration trên fixture tổng hợp; paired Generation 20 fixture A/B trên T4 đúng digest/options/deadline; không retry. Sau đó cập nhật profile/manifest riêng nếu toàn bộ gate đạt.
5. Rollout qua release/profile version mới có thể revert về artifact cũ nguyên vẹn; không chuyển traffic trước khi profile mới được duyệt. Theo dõi timeout, latency, token count, schema/semantic/reference failures và tỷ lệ người dùng Apply/Reject.

### Rollback

Rollback bằng cách deploy lại artifact/runtime release và prompt/schema/profile version trước đó sau khi dừng rollout. Không cần migration DB theo proposal hiện tại. Không thể rollback behavior đã được PO ban hành như baseline bằng cách chỉ đổi code; nếu phát hành behavior mới, rollback phải tuân theo governance/revision tương ứng.

### GO / NO-GO

**GO chỉ khi:** PO phê duyệt toàn bộ rule cần thiết; governance xác định rõ sửa BR-037/AI Contract và API behavior; versioned schema/prompt được review; benchmark T4 đạt mọi gate §9; validator và API integration tests đạt; capacity profile mới được bind đúng deployment.

**NO-GO nếu:** chưa có upper bound nghiệp vụ; phải loại task hợp lệ không theo rule; bất kỳ timeout nào trong benchmark release gate; semantic/schema dưới 95%; reference violation khác 0; tiếng Việt không hữu ích; hoặc response/API/preview behavior cần thiết chưa được phê duyệt.

## 12. Quyết định cần Human Review

1. **Product Owner:** chọn A, B, hay C. Khuyến nghị của proposal là B có điều kiện; A chỉ là hardening phụ trợ và C không phù hợp SLO/cost hiện tại.
2. **Product Owner:** chọn policy Topic inclusion và có cần coverage các Topic hay không.
3. **Product Owner:** định nghĩa khi nào một Topic tách thành nhiều task và tiêu chí loại trùng ngữ nghĩa.
4. **Product Owner:** duyệt tiêu chuẩn task cụ thể, bằng chứng/kết quả học tập cần thể hiện trong title/goal.
5. **Product Owner:** chọn upper-bound function/task budget; chọn cách đọc `availableMinutesPerWeek` theo từng tuần và tổng phút được phép.
6. **Product Owner:** duyệt mapping assessment/classification sang priority và cách xử lý hòa.
7. **Product Owner:** duyệt thuật toán chia due date qua tuần/ngày, timezone/day-boundary, tuần đầu/cuối không đủ ngày.
8. **Product Owner:** quyết định hành vi khi goal quá rộng hoặc availability không đủ: plan một phần có giải thích, yêu cầu chỉnh input, hay lỗi hiện có; không tạo error code mới nếu chưa sửa API baseline.
9. **Product Owner + API owner:** quyết định hành vi của response/error semantics khi plan không khả thi; giữ public shape nếu có thể.
10. **AI Contract owner / governance reviewer:** quyết định revision successor hay waiver có phạm vi/thời hạn; xác nhận đây là thay đổi AI responsibility so với BR-037 và AI Contract §9.
11. **API owner:** xác nhận có cần revision API-Spec vì task list cardinality/nội dung observable thay đổi dù JSON shape được giữ nguyên.

## 13. Proposed Downstream Updates

- [ ] SRS (`FR-STU-005/006`, có thể `AI-INT-003/004` và acceptance/error semantics)
- [ ] Business Rules (`BR-037` và các rule mới được PO chọn)
- [ ] Use Case Specification (`UC-STU-005/006`; có thể UC-STU-003)
- [ ] API Specification (`API-STU-PLAN-001/002` nếu behavior/error semantics đổi)
- [ ] Activity Diagram (AI orchestration nếu phân công hoặc failure flow đổi)
- [ ] Architecture / ADR (backend planning boundary và single inference flow)
- [ ] AI Contract successor (`§9`, schemas, promptVersion, profile binding)
- [ ] Schema pack + checksum manifest mới (không sửa release1)
- [ ] Validator, service planner và test artifacts
- [ ] Benchmark/capacity profile mới và release manifest liên quan
- [ ] UI/Wireframe nếu PO chọn yêu cầu làm rõ goal/time hoặc hiển thị giới hạn plan
- [ ] Database Design: N/A nếu task slot request-local và không có field/persistence mới

Danh sách chỉ là impact analysis. Không artifact frozen nào được sửa bởi proposal này.

## 14. Implementation Hold

**Affected implementation status:** BLOCKED PENDING HUMAN REVIEW

Không implement B/C, task cap, dedupe có loại bỏ task, slot planner, prompt/schema mới hoặc thay đổi output behavior trước khi PO/gov duyệt. Có thể tiếp tục read-only analysis/observability không làm thay đổi behavior. Không thay đổi source production, AI Contract v1.0, manifest, timeout, capacity certification, model hoặc Docker trong phạm vi proposal này.

## 15. Decision

**Decision:** PENDING HUMAN REVIEW
**Reviewer:**
**Decision Date:**
**Notes:**

Codex không được tự approve proposal hoặc chuyển proposal thành Change Request chính thức.
