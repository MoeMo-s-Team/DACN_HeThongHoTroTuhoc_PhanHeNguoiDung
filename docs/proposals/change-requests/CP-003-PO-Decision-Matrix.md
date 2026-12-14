# CP-003 — Ma trận quyết định Product Owner

**Status:** DRAFT — chờ Product Owner quyết định
**Ngày:** 2026-11-24
**Phạm vi:** `STUDENT_STUDY_PLAN_GENERATION`; tài liệu bổ sung cho [CP-003 — Kiến trúc Generation](CP-003-student-study-plan-generation-architecture.md)
**Quyết định triển khai:** Chưa được phê duyệt

> Tài liệu này đưa ra lựa chọn cụ thể để PO đánh dấu/chỉnh sửa. Chỉ mục ghi rõ **BASELINE** mới là ràng buộc hiện hành. Mọi hành vi mới đều ghi **NEW — REQUIRES PO APPROVAL**; ví dụ số liệu là phương án để thảo luận, chưa phải giới hạn được chấp thuận.

## 1. Bối cảnh và quyết định cần đưa ra

Candidate A trên T4 sinh 9 task, khoảng 1.348 output token trong 13,422 giây và qua validator, nhưng vẫn có nội dung lặp. Candidate B2 vượt 60 giây, có ít nhất 58 task hoàn chỉnh với nhiều title/goal lặp và JSON chưa kết thúc. Benchmark Generation cũ có 8/20 timeout. Bằng chứng này ủng hộ rủi ro output runaway; nó **không chứng minh riêng tiếng Việt** là nguyên nhân.

PO ưu tiên phương án B: backend tạo task slot hữu hạn, AI viết nội dung tiếng Việt. Để B vừa hữu hạn vừa có ích, PO cần chốt ai chọn Topic, mỗi slot đại diện cho lượng học tập nào, cách xếp lịch và hành vi khi không có đủ thời gian/Topic. Chỉ giới hạn số phần tử chưa đủ nếu độ dài các trường văn bản vẫn không có giới hạn; output budget/schema cần được quyết định và benchmark cùng task count.

## 2. Baseline cần giữ nguyên

| Quy tắc hiện hành | Căn cứ | Ma trận này không được diễn giải lại thành |
|---|---|---|
| Backend xác thực goal không rỗng sau trim, `availableHoursPerWeek > 0`, chuẩn hóa thành `availableMinutesPerWeek`, và deadline phải sau thời điểm xử lý request. | SRS `FR-STU-003/005`; BR-037; AI Contract §9.1 | Backend không được tự sửa goal hoặc âm thầm đổi thời lượng/deadline. |
| Backend gửi assessment mới nhất theo từng Student–Topic và Topic seed hợp lệ của Course chính. FR-STU-004 là context tùy chọn, không phải prerequisite. | SRS `FR-STU-005`; BR-022/033/034/035; UC-STU-005; AI Contract §9.1–9.2 | Không được dùng Topic ngoài nguồn hoặc đòi dữ liệu phân tích tùy chọn để gọi Generation. |
| AI hiện sinh `planTitle` và dữ liệu task; mỗi task có `title`, `topicId`, `goal`, `expectedMinutes`, `dueDate`, `priority`, `reason`. AI chỉ tham chiếu Topic đầu vào; `StudyPlan.goal` lấy trực tiếp từ Student. | BR-037; AI Contract §9.3–9.5; output schema release1 | Không được coi backend slot-planner là conformant với AI Contract v1.0 hiện tại. |
| Output hợp lệ có ít nhất một task; task phải dùng Topic được cấp, phút dương, priority thuộc `LOW/MEDIUM/HIGH`, deadline hợp lệ. | SRS `FR-STU-005`; API `API-STU-PLAN-001`; AI Contract §9.4; BR-005/021/037 | Không được lược task/field sai một cách im lặng hoặc coi JSON parse thành công là đủ. |
| Preview chưa ghi StudyPlan/StudyTask. Student có thể chỉnh plan title, task title, expected minutes, due date, priority; không sửa task goal, Topic, score hay nguồn. Apply revalidate trước transaction. | BR-005/021; SRS `FR-STU-005/006`; UC-STU-005/006; API `API-STU-PLAN-001/002` | Không được bỏ bước preview/confirmation hoặc cho Apply nhận task/Topic do client tự thêm. |
| Mỗi inference attempt tối đa 60 giây, không tự retry; lỗi AI không làm hỏng dữ liệu nghiệp vụ. | SRS `AI-INT-004`, `NFR-PERF-004/005`; AI Contract §6.2; Architecture §14.4 | Không dùng tăng timeout, retry hoặc async job để thay cho quyết định ở đây. |
| Task hiện không có `maxItems`; schema không có `maxLength`. Không có quy tắc Topic coverage, task trùng, phân bổ giờ, mapping assessment sang priority, hay số task/Topic. | AI Contract §9, §15; schema pack release1; BR-037 | Không có “mặc định sản phẩm” cho các lựa chọn này. AI Contract §15 cấm đặt `maxItems` tùy tiện chỉ để né context limit. |

### Phân công hiện tại và phần B sẽ đổi

- **Backend hiện sở hữu:** quyền/eligibility, kiểm tra và chuẩn hóa input, lấy dữ liệu nguồn chuẩn, `planningStartAt`, goal tổng, kiểm tra output/reference, sinh `previewTaskId`, enrich Topic name, lưu preview và Apply transaction.
- **AI hiện sở hữu:** `planTitle`, lựa chọn `topicId`, text task, expected minutes, due date, priority, reason.
- **Phương án B đề xuất:** backend sở hữu slot count và các trường tính được theo rule PO duyệt (ví dụ Topic/expected minutes/due date/priority); AI giữ vai trò sinh tiếng Việt (title/goal/reason, có thể plan title). Đây là thay đổi so với BR-037 và AI Contract v1.0 §9; cần governance revision hoặc waiver được duyệt.

## 3. Ma trận quyết định Topic và task

| ID | Quyết định/rule đề xuất | Căn cứ | Chọn / chỉnh / phê duyệt của PO |
|---|---|---|---|
| T-01 | **BASELINE:** chỉ dùng Topic hợp lệ do backend lấy từ seed của Course chính; mỗi task `topicId` phải thuộc tập đó. Không tạo Topic mới. | BR-022/033/037; SRS `FR-STU-005`; AI Contract §9.2/9.4 | **Giữ nguyên:** [ ] Có  **Chỉnh:** [ ] Không (nêu cụ thể bên dưới) |
| T-02 | **NEW — REQUIRES PO APPROVAL:** xếp Topic có assessment mới nhất theo classification: `PRIORITY` trước `NEEDS_REINFORCEMENT` trước `GOOD`; trong cùng nhóm xếp `score` tăng dần; hòa thì xếp `topicId` ổn định theo thứ tự từ điển. Topic không có assessment không được gán score/classification giả; PO chọn loại khỏi candidate set hoặc đưa xuống cuối như “chưa đánh giá”. | BR-016 định nghĩa classification/score; BR-034 chọn assessment mới nhất. Baseline không quy định thứ tự Generation hoặc xử lý Topic chưa có assessment. | [ ] Duyệt  [ ] Chỉnh  [ ] Từ chối. Topic `GOOD`: [ ] vẫn có thể đưa vào nếu còn slot; [ ] chỉ fallback khi không còn Topic khác; [ ] không đưa vào. Topic chưa đánh giá: [ ] loại [ ] xếp cuối [ ] khác ____ |
| T-03 | **NEW — REQUIRES PO APPROVAL:** chọn Topic bằng assessment-led ranking, còn goal Student được gửi nguyên vẹn để AI viết nội dung phù hợp nhưng **không** dùng lexical matching ở backend. Đây là phương án đơn giản nhất, song có thể chọn Topic yếu không liên quan goal. | Goal là input Generation; không có bảng mapping goal-text ↔ Topic trong baseline. | [ ] Duyệt assessment-led  [ ] Cần mapping goal-Topic do PO/source data định nghĩa  [ ] Giữ AI chọn Topic trong tập ứng viên hữu hạn. |
| T-04 | **NEW — REQUIRES PO APPROVAL:** nếu assessment hợp lệ có nhưng mọi Topic bị loại theo T-02 hoặc không đủ Topic để đạt rule goal, không gọi AI và không gọi nhầm trạng thái này là `INSUFFICIENT_DATA`. PO chọn: (a) fallback thêm Topic `GOOD` theo điểm tăng dần; (b) trả lỗi “không có Topic phù hợp” với API/UI contract mới; (c) để AI chọn từ toàn bộ Topic nhưng giới hạn số slot. | BR-035/API `API-STU-PLAN-001` chỉ định `INSUFFICIENT_DATA` khi thiếu assessment hoặc danh sách Topic hợp lệ rỗng; trường hợp “không phù hợp goal” chưa có semantics. | [ ] a  [ ] b  [ ] c  **Ghi chú/điều kiện:** __________ |
| T-05 | **NEW — REQUIRES PO APPROVAL:** mặc định một slot/Topic trong một plan Generation. Chỉ tạo slot thứ hai cùng Topic khi nhiệm vụ khác về **hành động + kết quả có thể kiểm tra** và là một bước học khác có lý do (ví dụ học khái niệm → giải bài áp dụng); không tách chỉ để đổi câu chữ. Nếu PO cho phép task lặp Topic, cấp slot theo hai lượt: trước tiên một slot cho mỗi Topic được chọn theo T-02; chỉ sau đó mới thêm slot theo phase đã duyệt, đến khi chạm K. | Baseline không định nghĩa số task/Topic. BR-037 giao AI sinh task nhưng không quy định tách. | [ ] Duyệt một slot/Topic  [ ] Cho phép lượt phase thứ hai sau coverage lượt đầu  [ ] Chỉnh điều kiện/số slot tối đa mỗi Topic: ________ |
| T-06 | **NEW — REQUIRES PO APPROVAL:** hai task là trùng vô ích nếu cùng Topic, cùng hành động học, và cùng kết quả/evidence; khác title nhưng cùng ý vẫn tính trùng. Lặp lại có chủ đích chỉ hợp lệ nếu khác giai đoạn/độ khó/evidence. Runtime kiểm tra slot key duy nhất; benchmark human review đánh giá trùng nghĩa theo rubric có cặp ví dụ đã gán nhãn. Không thêm lượt AI để tự chấm trùng. | Baseline/schema không có uniqueness hoặc semantic-dedup rule. | [ ] Duyệt  [ ] Chỉnh rubric  [ ] Từ chối. Bộ ví dụ chuẩn PO cung cấp/duyệt: ________ |
| T-07 | **NEW — REQUIRES PO APPROVAL:** task text phải nêu một hành động (động từ + đối tượng) và một kết quả/evidence có thể tự kiểm tra; title/goal không lặp goal tổng như nhau trên mọi task. Nội dung tự nhiên, rõ, tiếng Việt; không thêm dữ kiện, ID hoặc điểm. | BR-037 giữ goal tổng do Student; schema có title/goal/reason nhưng không có quality rubric. | [ ] Duyệt  [ ] Chỉnh tiêu chí  [ ] Từ chối. Rubric manual tối thiểu: relevance, specificity, non-duplication, Vietnamese clarity, groundedness. |
| T-08 | **NEW — REQUIRES PO APPROVAL:** AI viết text theo slot; `topicId`, `expectedMinutes`, `dueDate`, `priority`, slot ref do backend cung cấp/materialize. AI không trả score, metric, ID nghiệp vụ hay dữ kiện nguồn mới. `StudyPlan.goal` vẫn copy nguyên từ Student. | Backend owns exact/authoritative data theo root architecture rules; BR-037/AI Contract v1.0 hiện giao AI sinh task data. | [ ] Duyệt  [ ] Chỉnh tập field AI sinh: ________  [ ] Từ chối B |

## 4. Hai chính sách giới hạn task theo nguồn lực

### Công thức minh họa

Để so sánh cùng điều kiện, lấy **ví dụ** `availableMinutesPerWeek = 300`, deadline cách `planningStartAt` đúng 4 tuần và `N` là số Topic đủ điều kiện sau T-02..T-04. Đây là dữ liệu minh họa, không phải fixture benchmark hay chính sách được duyệt.

Chia khoảng thời gian `[planningStartAt, targetDeadline]` theo từng tuần kế hoạch. `Mᵢ` là số phút khả dụng của tuần i; tuần một phần có thể được tính theo tỷ lệ ngày nếu PO duyệt.

`resourceSlots = Σ floor(Mᵢ / Q)` (mỗi task-slot được xếp trọn trong một tuần, không gộp phần phút thừa giữa các tuần)

`K = min(N, resourceSlots, C)`

Trong đó `Q` là tổng thời lượng một task trong tuần được giao và `C` là cap tuyệt đối của policy. Đặt `Q`/`C`, tuần lẻ, tuần lịch và cách phân phút thành rule mới cần PO duyệt. Cap tuyệt đối quan trọng vì chỉ dựa vào user-supplied availability và deadline thì vẫn có thể tạo số slot rất lớn. Không gộp phần phút chưa dùng tuần này sang tuần khác; muốn cho phép gộp phải có rule riêng. Tổng `expectedMinutes` của các task được giao cùng tuần không vượt `Mᵢ`.

### So sánh policy

| Policy | Rule cụ thể để kiểm thử | Ví dụ 3 Topic | Ví dụ 10 Topic | Ví dụ 24 Topic | Ưu điểm | Nhược điểm/rủi ro |
|---|---|---:|---:|---:|---|---|
| **P1 — Coverage, task 60 phút** (**NEW — REQUIRES PO APPROVAL**) | Mỗi task là một block học tập 60 phút; tối đa một task/Topic trong lượt đầu; `Q=60`, ví dụ `C=20`; `K=min(N,Σ floor(Mᵢ/60),20)`. Với 4 tuần × 300 phút/tuần, resource cho tối đa 20 slot. | 3 | 10 | 20 | Coverage rộng; 60 phút dễ đưa vào lịch; số slot giảm khi tổng nguồn lực/horizon thấp. | 20 task có thể còn nhiều cho output tiếng Việt; một block 60 phút có thể không đủ cho mục tiêu phức tạp; `C=20` chưa được benchmark/certify. |
| **P2 — Focus, task 120 phút** (**NEW — REQUIRES PO APPROVAL**) | Mỗi task là một unit học–luyện–tự kiểm tra có tổng effort 120 phút trong một tuần (có thể chia thành các buổi); tối đa một task/Topic trong lượt đầu; `Q=120`, ví dụ `C=10`; `K=min(N,Σ floor(Mᵢ/120),10)`. Với 4 tuần, mỗi tuần 300 phút, resource cho tối đa 8 slot (2/tuần; 60 phút/tuần còn lại không đủ slot khác). | 3 | 8 | 8 | Output tối đa nhỏ hơn; ưu tiên task có đủ thời gian để kết hợp học và thực hành; khớp bằng chứng A có 9 task trong ~13,4 giây tốt hơn B2 58+ task/timeout. | Có thể bỏ sót Topic khi N lớn; mỗi task 120 phút/tuần không hợp sinh viên chỉ có block ngắn; số cap 10 chỉ là candidate, chưa có chứng nhận T4. |

**Ý nghĩa ví dụ:** số 3/10/24 là số Topic đủ điều kiện, không phải tổng số topic seed bắt buộc có trong mọi request. Policy P1 dùng task 60 phút: `min(N, 4×floor(300/60), 20)` → 3/10/20. Policy P2 dùng task 120 phút: `min(N, 4×floor(300/120), 10)` → 3/8/8. Khi số Topic vượt K, áp dụng thứ tự T-02; nếu PO yêu cầu ưu tiên goal ngữ nghĩa, phải chọn T-03(b/c) thay vì giả vờ điểm số biết được goal. Với N nhỏ, các công thức không bắt buộc dùng hết toàn bộ giờ rảnh; task không được kéo dài giả tạo chỉ để lấp ngân sách.

### Chọn policy

| Quyết định | PO chọn |
|---|---|
| Policy ban đầu | [ ] P1 60 phút / cap ví dụ 20  [ ] P2 120 phút / cap ví dụ 10  [ ] Khác: Q=____ phút, C=____ task |
| Một task là một block học nào | [ ] Học khái niệm  [ ] Học + luyện  [ ] Luyện + tự kiểm tra  [ ] Khác: ____ |
| Cap tuyệt đối | [ ] Duyệt C  [ ] Chỉ duyệt sau capacity benchmark  [ ] Chưa thể chọn |
| Nếu tính ra K=0 | [ ] Không gọi AI, trả lỗi mới  [ ] Dùng block ngắn hơn có ngưỡng tối thiểu mới  [ ] Yêu cầu Student đổi availability/deadline |
| Cho phép lặp Topic trong một plan | [ ] Không ở MVP  [ ] Có, chỉ khi khác objective/stage; tổng vẫn ≤ K. Điều kiện: ____ |

## 5. Quy tắc thời gian, ưu tiên và deadline

| ID | Quy tắc đề xuất | Căn cứ / trạng thái | PO chọn / chỉnh |
|---|---|---|---|
| R-01 | **BASELINE:** `availableHoursPerWeek > 0`; backend chuẩn hóa giờ × 60; không AI tính lại authoritative value. | BR-037; SRS `FR-STU-003/005`; API `API-STU-PLAN-001`. | [ ] Giữ nguyên |
| R-02 | **NEW — REQUIRES PO APPROVAL:** tổng phút task trong từng tuần lịch không vượt `availableMinutesPerWeek`; task slots phân theo năng lực từng tuần, không chỉ tổng phút toàn horizon. Tuần đầu/cuối một phần dùng capacity theo ngày hay coi là nguyên tuần phải được chọn. | Baseline chỉ yêu cầu `expectedMinutes > 0`, chưa giới hạn tổng phút/tuần. | [ ] Duyệt  [ ] Chỉnh  [ ] Từ chối. Tuần: [ ] ISO/UTC [ ] timezone sinh viên [ ] cách khác ____ |
| R-03 | **NEW — REQUIRES PO APPROVAL:** mỗi task có `expectedMinutes = Q` theo P1/P2; backend cấp slot minute, không để model tự tăng giảm. Nếu cho phép duration khác nhau, PO cần rule phân phối (ví dụ slot cuối nhận phần dư, không vượt một tuần). | Schema hiện nhận number `>0`; chưa có tổng/ngưỡng task. | [ ] Cố định Q  [ ] Rule khác: ____ |
| R-04 | **NEW — REQUIRES PO APPROVAL:** map priority theo classification: `PRIORITY → HIGH`, `NEEDS_REINFORCEMENT → MEDIUM`, `GOOD → LOW`; khi nhiều Topic cùng classification, score nhỏ hơn đứng trước; hòa theo `topicId`. Không thay score/classification. | Enum priority có trong BR-025/AI Contract; assessment labels/cutoff có trong BR-016; mapping giữa hai loại hiện chưa quy định. | [ ] Duyệt mapping  [ ] Chỉnh mapping: ____  [ ] Để AI quyết định |
| R-05 | **BASELINE:** `planningStartAt <= dueDate <= targetDeadline` khi preview; tại Apply phải có `applyTime <= dueDate <= targetDeadline` và `targetDeadline > applyTime`. Truyền ISO 8601/UTC. | AI Contract §9.1/9.4; BR-005/031/037; API `API-STU-PLAN-002`. | [ ] Giữ nguyên |
| R-06 | **NEW — REQUIRES PO APPROVAL:** gán các task theo priority trước, sau đó deadline ở cuối tuần/lịch slot được cấp; không đặt dueDate ngoài cửa sổ, không xếp quá ngân sách tuần. Tie-break bằng Topic order T-02 rồi `topicId`. Cách tính ranh giới tuần phải xác định. | Baseline không quy định lịch phân bổ từng task. | [ ] Cuối mỗi tuần  [ ] Chia đều ngày  [ ] Phụ thuộc trước, còn lại chia đều  [ ] Khác: ____ |
| R-07 | **NEW — REQUIRES PO APPROVAL:** giới hạn text để có upper bound thực tế, ví dụ `planTitle ≤ 80`, `title ≤ 80`, `goal ≤ 140`, `reason ≤ 120` Unicode code points sau trim; `reason` được null. Các số này chỉ là ứng viên. Phải kiểm tra runtime có thực thi giới hạn trong structured decoding; nếu không, generation budget được giới hạn và output dở dang bị reject, không truncate/repair. | Schema v1.0 hiện chỉ có `minLength`, không có `maxLength`; prompt/JSON Schema gắn capacity profile. | [ ] Duyệt số ví dụ  [ ] Chỉnh: ____  [ ] Đợi benchmark chọn. Yêu cầu AI/Runtime chứng minh enforcement trước khi tin vào bound. |

## 6. Goal rộng, thời gian thiếu, Topic không phù hợp, deadline gần

| Tình huống | Quy tắc xử lý cụ thể để PO chọn | Tình trạng baseline / tác động |
|---|---|---|
| **Goal quá rộng** | **NEW — REQUIRES PO APPROVAL.** Phương án tối thiểu: không thêm bộ phát hiện “goal rộng” dựa trên keyword; giữ nguyên goal tổng, tạo bounded plan theo Topic/rule đã chọn, yêu cầu mỗi task goal có kết quả riêng. Nếu nội dung không thể gắn với slot/goal theo validator, reject toàn preview. Phương án khác: chặn trước inference và yêu cầu Student làm rõ goal. | Baseline chỉ cấm goal rỗng sau trim; chưa có tiêu chuẩn “quá rộng”. Chặn và yêu cầu chỉnh sẽ thêm behavior/UI/API flow. PO: [ ] bounded plan  [ ] yêu cầu làm rõ trước AI  [ ] khác ____ |
| **Thời gian không đủ cho một slot** | **NEW — REQUIRES PO APPROVAL.** Nếu `K=0` sau phép tính workload, không gọi AI; không gửi một task có thời lượng giả. Chọn trả lỗi nghiệp vụ mới hoặc cho PO duyệt task block ngắn hơn và một ngưỡng tối thiểu. | `INSUFFICIENT_DATA` hiện dành cho thiếu AssessmentResult hoặc Topic hợp lệ rỗng; không được tái dùng cho insufficient study time nếu PO/API chưa định nghĩa. PO: [ ] lỗi mới  [ ] Q linh hoạt, minimum=____  [ ] khác ____ |
| **Không có Topic phù hợp goal** | **NEW — REQUIRES PO APPROVAL.** Không gọi AI với slot rỗng và không trả `INSUFFICIENT_DATA` sai nghĩa. Lựa chọn: fallback Topic điểm thấp nhất (có thể không khớp goal); cho phép AI chọn từ tập Topic hữu hạn/có slot tối đa; hoặc trả result/error mới hướng dẫn Student sửa goal. | Baseline `INSUFFICIENT_DATA` chỉ khi thiếu assessment hoặc không có Topic hợp lệ. Không có tiêu chí quan hệ goal-Topic hoặc error `NO_RELEVANT_TOPIC`. PO: [ ] fallback theo ranking  [ ] AI chọn trong candidate set  [ ] lỗi mới + UI chỉnh goal |
| **Deadline quá gần** | **NEW — REQUIRES PO APPROVAL.** Tính capacity theo phần thời gian còn lại. Nếu có đủ capacity cho một slot, xếp task trong thời gian còn lại và bảo đảm Apply-time validity; nếu không đủ, dùng cùng quyết định K=0. Không đặt dueDate lùi về trước hiện tại hoặc gia hạn deadline. | Baseline deadline phải tương lai; khi Apply task dueDate phải từ applyTime tới targetDeadline. Chưa có min lead time. PO: [ ] tỷ lệ capacity theo ngày  [ ] min horizon ____ giờ/ngày; dưới ngưỡng từ chối  [ ] cho phép một task rút gọn |
| **Có Topic `GOOD` nhưng goal nhắm vào Topic đó** | **NEW — REQUIRES PO APPROVAL.** Nếu dùng assessment-led ranking, plan có thể bỏ Topic đó. PO phải chọn cho phép `GOOD` Topic theo goal/coverage hoặc yêu cầu explicit mapping (seed/metadata) để backend lựa chọn xác định. | Classification không encode goal relevance. Không dùng so khớp từ khóa tiếng Việt như truth nếu chưa có rule/source. |

## 7. Tính khả thi tối thiểu cho phương án B

### Phương án đề xuất để PO duyệt

1. Backend giữ mọi validation/source/eligibility baseline và chọn `K` bằng một policy ở §4 sau khi PO chốt Topic ranking và workload parameters.
2. Backend tạo K slot với reference opaque request-local, topic (hoặc candidate pool theo lựa chọn T-03), expected minutes, priority và time window. Không tạo DB/resource ID từ AI.
3. Một external inference duy nhất trong deadline 60 giây. AI viết tiếng Việt cho `planTitle` và text của các slot được cấp; không viết score, thời lượng, ngày, priority, ID hay dữ liệu nguồn. Nếu Topic choice tiếp tục do AI làm, chỉ chọn từ danh sách đóng và backend validate/ghép lại.
4. Successor AI Contract/schema version quy định rõ slot format, output count/length, content rubric, no retry và reject khi thiếu slot/JSON không hoàn chỉnh. Backend materialize response preview hiện tại, giữ nguyên overall `StudyPlan.goal`, API Preview/Apply và BR-021 editable fields.
5. Không thêm lượt AI để phát hiện/repair duplicates. Dùng uniqueness của slot key ở runtime và rubric human-reviewed trên benchmark; nếu quality gate fail thì NO-GO.

### Các số cần PO quyết định trước khi code

- task policy + `Q` + cap tuyệt đối `C`;
- Topic selection/fallback, bao gồm treatment của `GOOD` và không có assessment cho một Topic;
- cho phép lặp Topic không, điều kiện stage/objective và max/plan;
- mapping classification → priority;
- lịch tuần lẻ, time zone/day boundary, due-date placement;
- text field bounds/output budget;
- no-slot/goal-too-broad/deadline-near error behavior và API/UI wording.

### Tối thiểu kiểm thử trước rollout

- Unit tests cho mọi công thức trên (3/10/24 Topic, 0/1 Topic, Q boundary, week lẻ, không đủ một slot, deadline sát Apply time, tie-break score/topicId).
- Validator tests cho thiếu/thừa/trùng slot, Topic lạ, text rỗng/quá bound, JSON dở dang, fields do AI không được sở hữu; tuyệt đối không silent drop/truncate.
- Paired A/B trên tối thiểu 20 Generation fixtures: model digest/options/input/deadline 60 giây đồng nhất; đo prompt/output tokens bằng counter chính xác, latency, throughput, slots/task count, schema/semantic/reference PASS, duplicate quality và Vietnamese usefulness.
- Acceptance theo AI Contract §17: timeout 0%; schema và semantic ≥95% từng task key; reference violation 0%; Vietnamese manual quality ≥4/5. Với 20 Generation fixtures, yêu cầu tối thiểu 19/20 schema và semantic PASS cho Generation, mọi case không timeout, và reviewer xác nhận không có duplicate vô ích theo rubric PO. Đây chưa thay thế full release benchmark 20 fixtures cho mỗi 6 task keys nếu capacity certification/release gate yêu cầu.
- Chỉ tạo/rebind capacity profile sau khi model/prompt/schema/options/version đã cố định và benchmark pass. Không lấy tốc độ token trung bình để tuyên bố mọi request dưới 60 giây.

## 8. Tác động governance và contract

| Tài liệu | Tác động nếu PO chọn B |
|---|---|
| **BR-037** | **Phải revision hoặc waiver:** hiện nêu AI sinh `planTitle` và StudyTask data. Rule mới phải chia rõ fields: backend slot-planner/authoritative schedule; AI text/content; backend validate/materialize. Giữ nguyên `StudyPlan.goal` từ Student và reference validation. |
| **AI Contract v1.0 §9** | Không được sửa frozen v1.0. Successor/waiver cần định nghĩa input slots, output slot refs/content fields, bounded list/text, validation, no retry/error semantics, promptVersion. Contract v1.0 hiện yêu cầu AI trả đủ mọi task field. |
| **AI Contract §15/§17 và XAI-001** | Task/schema/prompt thay đổi làm profile binding cũ không tự động hợp lệ. §15 không cho đặt `maxItems` tùy tiện để né capacity; PO/governance phải xác định cap là business limit hay capacity/output limit và resolve theo authority XAI-001, không coi CR-002 là phê duyệt task cap. Schema pack mới có manifest/checksum riêng; benchmark/capacity profile phải bind đúng model/tokenizer/contract/prompt/schema. Không sửa `BASELINE_MANIFEST.sha256`. |
| **SRS** | Revision `FR-STU-005` để xác định role AI/backend, selection/cardinality/schedule/failed-plan policy; xem `FR-STU-006` chỉ nếu Apply behavior thay đổi. `AI-INT-003/004` và `NFR-PERF-004/005` giữ structured response/60 giây trừ khi PO yêu cầu thay đổi (đề xuất này không yêu cầu). |
| **Use Case / Business Rules / Activity Diagram** | Revision `UC-STU-005` và Activity Diagram generation/validation/failure path; `BR-037` cùng rules mới cho capacity, selection, duplicate, schedule. Giữ UC-STU-006/BR-005 Preview/confirmation/revalidation/atomic Apply. |
| **API Preview/Apply** | Có thể giữ route/request/response envelope và `previewTaskId` opaque. Nhưng task count/content và no-slot response là observable; API owner phải duyệt/revision `API-STU-PLAN-001`, và cập nhật examples/errors nếu thêm outcome. `API-STU-PLAN-002` vẫn cấm client thêm/xóa task/đổi Topic/goal và vẫn revalidate toàn preview trước transaction. |

## 9. Phiếu quyết định PO

Điền theo lựa chọn đã thống nhất. Mọi “TBD” dưới đây là chặn trước implementation.

| Quyết định | PO chọn/ghi giá trị | Trạng thái |
|---|---|---|
| Topic policy T-02/T-03 và fallback `GOOD` | ______________________________ | [ ] APPROVED [ ] REVISE [ ] REJECT |
| P1/P2/khác; `Q` và cap `C` | ______________________________ | [ ] APPROVED [ ] REVISE [ ] REJECT |
| Một hay nhiều task/Topic; điều kiện tách stage | ______________________________ | [ ] APPROVED [ ] REVISE [ ] REJECT |
| Duplicate rubric + bộ ví dụ chuẩn | ______________________________ | [ ] APPROVED [ ] REVISE [ ] REJECT |
| Phân bổ phút/tuần và tuần lẻ | ______________________________ | [ ] APPROVED [ ] REVISE [ ] REJECT |
| Priority mapping | ______________________________ | [ ] APPROVED [ ] REVISE [ ] REJECT |
| Due-date placement/timezone/deadline gần | ______________________________ | [ ] APPROVED [ ] REVISE [ ] REJECT |
| Max text/output budget | ______________________________ | [ ] APPROVED [ ] REVISE [ ] REJECT |
| Goal rộng / no-topic / thiếu thời gian: result/error/UI | ______________________________ | [ ] APPROVED [ ] REVISE [ ] REJECT |
| BR-037 + AI Contract successor/waiver | ______________________________ | [ ] APPROVED [ ] REVISE [ ] REJECT |
| API `API-STU-PLAN-001` behavior/errors | ______________________________ | [ ] APPROVED [ ] REVISE [ ] REJECT |
| Benchmark gate và người duyệt tiếng Việt | ______________________________ | [ ] APPROVED [ ] REVISE [ ] REJECT |

**PO:** ____________________
**Ngày:** ____________________
**Điều kiện/ghi chú:** ______________________________________________

## 10. Quyết định bắt buộc còn thiếu trước triển khai

Implementation **NO-GO** cho tới khi tất cả mục sau có quyết định:

1. Cách backend chọn Topic khi goal là văn bản tự do: assessment-led, mapping dữ liệu xác định, hay AI chọn từ candidate set có giới hạn; kèm xử lý Topic `GOOD`/không có assessment.
2. Policy slot count hoàn chỉnh: task duration `Q`, cap tuyệt đối `C`, cách tính horizon tuần lẻ và cách chọn subset khi số Topic vượt budget.
3. Điều kiện cho phép nhiều task cùng Topic và rubric có thể kiểm tra cho task cụ thể/không trùng.
4. Quy tắc phân bổ phút theo tuần, map classification sang priority và thuật toán due date/timezone.
5. Text length/output bound được PO duyệt và runtime xác minh thực thi được; task cap một mình không tạo upper bound cho chuỗi text.
6. Kết quả/error/UI khi goal quá rộng, không Topic phù hợp, dưới một task block hoặc deadline quá gần; không tái dùng sai `INSUFFICIENT_DATA` và không tự tạo API behavior.
7. Governance quyết định sửa BR-037/SRS/Use Case/Activity/API bằng revision hay phê duyệt waiver; resolve tác động XAI-001; cùng successor AI Contract/schema pack và profile/certification gate.

**Khuyến nghị khởi điểm để PO cân nhắc, chưa phê duyệt:** P2 (task unit 120 phút, cap minh họa 10) cho plan ngắn và output dễ kiểm soát hơn; Topic xếp `PRIORITY → NEEDS_REINFORCEMENT → GOOD`, score tăng dần, một task/Topic ở MVP; AI chỉ viết tiếng Việt cho slot. Chỉ chốt con số sau benchmark T4; phương án này có thể bỏ Topic liên quan trực tiếp goal nếu goal nhắm vào Topic `GOOD`, nên T-03/T-04 phải được PO giải quyết trước.

## 11. Quyết định

**Decision:** PENDING PRODUCT OWNER REVIEW
**Reviewer:**
**Decision date:**
**Notes:**
