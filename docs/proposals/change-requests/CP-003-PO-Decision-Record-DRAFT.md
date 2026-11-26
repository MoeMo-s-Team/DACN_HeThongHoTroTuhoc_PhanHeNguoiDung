# CP-003 — Product Owner Decision Record (DRAFT)

**Ngày lập bản nháp:** 2026-11-24  
**Trạng thái:** `DRAFT — PO CHOICES RECORDED / PENDING DETAILED PO APPROVAL & GOVERNANCE`  
**Đối tượng:** `STUDENT_STUDY_PLAN_GENERATION` — MVP  
**Nguồn đối chiếu:** `CP-003-PO-Decision-Matrix.md` và `CP-003-student-study-plan-generation-architecture.md`  
**Hiệu lực triển khai:** **NO-GO** đến khi các quyết định còn thiếu và thay đổi baseline được duyệt. Không phải văn bản phê duyệt governance.

> **Nguyên tắc đọc:** **SELECTED BY USER** là ba định hướng người dùng vừa lựa chọn, không đồng nghĩa duyệt mọi tham số chi tiết hoặc cấp ngoại lệ AI Contract. **PROPOSED** là phương án để PO xem xét. **TBD/BLOCKER** là quyết định còn thiếu. **BASELINE** là hành vi phải duy trì theo tài liệu hiện hành cho tới khi có revision/waiver hợp lệ.

## 1. Ba lựa chọn đã được ghi nhận

| ID | Nội dung | Lựa chọn đã ghi nhận | Giới hạn của quyết định |
|---|---|---|---|
| DR-01 | Chính sách nguồn lực | **SELECTED BY USER: P2 — Focus** | P2 trong Decision Matrix minh họa `Q=120 phút/task`, cap `C=10 task`, một unit có thể chia thành nhiều buổi. Đây là **tham số ứng viên**, chưa được người dùng phê duyệt riêng như business limit đã có hiệu lực, chưa benchmark/certify. |
| DR-02 | Lựa chọn Topic | **SELECTED BY USER: Hybrid** | AI được cân nhắc chọn Topic *phù hợp mục tiêu* trong tập ứng viên hợp lệ, hữu hạn do backend cung cấp; backend giữ reference/slot/budget validation. Chưa chốt quyền AI gán Topic vào từng slot, số Topic cần coverage, thứ tự ưu tiên/fallback. |
| DR-03 | Nhiều task trên một Topic | **SELECTED BY USER: Stages** | Cho phép nhiều task cùng Topic **chỉ khi khác giai đoạn, hành động và kết quả có thể kiểm tra**. Không cho phép task trùng vô ích. Chưa chốt tập giai đoạn, số stage tối đa/Topic và quy tắc cấp slot. |

**Định hướng kiến trúc:** **PROPOSED — phương án B**: backend lập các slot hữu hạn và giá trị cấu trúc dựa trên business rule được duyệt; AI tạo nội dung tiếng Việt theo slot và, theo quyết định Hybrid, có thể tham gia chọn Topic từ candidate set đóng. Không khẳng định cơ chế này đã tuân thủ nguyên trạng `BR-037` / AI Contract v1.0.

## 2. Vấn đề cần giải quyết do kết hợp P2 + Hybrid + Stages

1. **Công thức trong ma trận cần điều chỉnh khi chọn Stages.** `K = min(N, resourceSlots, C)` của P1/P2 giả định tối đa một task/Topic trong lượt đầu. Nếu một Topic có nhiều stages, không được tiếp tục dùng `N` làm trần số task toàn kế hoạch. **PROPOSED:** `K ≤ min(resourceSlots, C, số slot-stage đủ điều kiện theo rule PO duyệt)`, đồng thời có một thuật toán xác định để phân bổ slot đầu tiên theo Topic, sau đó mới cấp slot giai đoạn bổ sung. Cần chốt có bắt buộc coverage lượt đầu hay không. Không tự đưa công thức này vào code.
2. **Hybrid phải vẫn có upper bound trước inference.** AI không được tùy ý bổ sung Topic/task/stage. Backend cấp tối đa `K` slot và một tập Topic hợp lệ. Nếu AI được chọn Topic cho slot, successor contract phải định nghĩa rõ topic selection, slot reference và điều kiện uniqueness, không tự sửa/kéo dài output nếu AI trả mapping lỗi.
3. **Không thể biết goal phù hợp Topic chỉ từ classification.** Topic `GOOD` vẫn có thể phù hợp goal; Topic chưa đánh giá không được gán điểm giả. Cần rule kiểm soát candidate set, ranking/fallback và cách reviewer đo relevance.
4. **P2 còn để dư phút.** Ví dụ 300 phút/tuần với `Q=120` cấp được 2 unit/tuần, còn 60 phút chưa phân bổ; không được tự tạo task “lấp chỗ” hoặc chuyển phút sang tuần khác nếu PO chưa duyệt.
5. **Task cap chưa đồng nghĩa token cap.** Độ dài `planTitle/title/goal/reason`, khả năng decoder tuân thủ schema, timeout 60 giây và benchmark T4 vẫn là điều kiện độc lập.

## 3. Ma trận quyết định chi tiết còn chờ PO

| Mã | Chủ đề | Đề xuất mặc định để thảo luận — **chưa duyệt** | Trạng thái |
|---|---|---|---|
| D-01 | P2 Q/C | `Q=120 phút/unit`, `C=10 task/plan` như ma trận, nhưng phải kiểm tra với 0/1/3/10/24 Topic và thời gian ngắn; unit có thể chia nhiều buổi | **TBD — PO duyệt giá trị hoặc thay đổi** |
| D-02 | Hybrid candidate set | Backend chỉ đưa Topic seed hợp lệ của Course chính, có assessment theo baseline; không bịa score cho Topic chưa đánh giá. Có thể bao gồm `GOOD` để AI cân nhắc nếu liên quan goal. | **TBD — xử lý GOOD và Topic chưa assessment** |
| D-03 | Chọn/rank Topic | AI chọn từ candidate set đóng theo goal; classification `PRIORITY → NEEDS_REINFORCEMENT → GOOD` là tín hiệu ưu tiên, không tự động phủ quyết Topic phù hợp goal. Backend kiểm tra IDs; relevance đánh giá bằng rubric và fixtures. | **TBD — trọng số goal/assessment, tie-break, selection contract** |
| D-04 | Fallback/no relevant Topic | Không gán ngẫu nhiên Topic điểm thấp; nếu AI chọn rỗng hoặc không có Topic liên quan, quyết định trả outcome/error theo API revision hoặc đường yêu cầu chỉnh goal. Không tái dùng sai `INSUFFICIENT_DATA`. | **TBD — PO + API owner** |
| D-05 | Stage taxonomy | Ứng viên: `nắm kiến thức → thực hành áp dụng → tự kiểm tra`; mỗi stage phải có hành động và bằng chứng khác. Không tạo đủ ba stage nếu goal/time không cần. | **TBD — PO duyệt stage và điều kiện** |
| D-06 | Stage allocation | Ưu tiên cấp một slot cho mỗi Topic được chọn trước khi cấp stage thứ hai; các stage bổ sung chỉ khi có lý do khác về kỹ năng/evidence. Bị ràng buộc bởi `K`, `C` và ngân sách tuần. | **TBD — coverage trước, max stages/Topic, tie-break** |
| D-07 | Duplicate rubric | Cùng Topic + cùng hành động + cùng deliverable là duplicate dù đổi cách diễn đạt. Ôn lặp chỉ hợp lệ nếu khác giai đoạn/độ khó/evidence. Có cặp ví dụ PASS/FAIL do PO duyệt. | **TBD — bộ ví dụ và cách kiểm tra** |
| D-08 | Phút/tuần và tuần lẻ | Không vượt `availableMinutesPerWeek` theo từng tuần; `Q` là tổng effort của task, không nhất thiết một session. Tuần lẻ tính theo tỷ lệ ngày là một đề xuất, không phải baseline. | **TBD — lịch tuần, làm tròn, phần dư, timezone** |
| D-09 | Priority | Ứng viên `PRIORITY→HIGH`, `NEEDS_REINFORCEMENT→MEDIUM`, `GOOD→LOW`; trường hợp AI chọn Topic chưa assessment phải có rule riêng, không suy đoán nhãn. | **TBD — PO duyệt mapping** |
| D-10 | Due dates | Deadline nằm trong `[planningStartAt,targetDeadline]`, còn hợp lệ tại Apply; đề xuất xếp theo stage/dependency trong slot tuần, thời điểm cuối tuần hoặc ngày được chia đều phải được chọn rõ. | **TBD — timezone, week boundary, gần hạn** |
| D-11 | Text/output bounds | Tham số thử nghiệm từ ma trận: `planTitle≤80`, `title≤80`, `goal≤140`, `reason≤120` code points; `reason=null` được phép. Chỉ dùng sau khi PO duyệt và xác minh schema/decoder enforcement. | **TBD — giới hạn, token/output budget và khả năng enforcement** |
| D-12 | Goal rộng và thiếu thời gian | Không tự sửa goal. Đề xuất yêu cầu chỉnh availability/deadline nếu không thể cấp một slot, nhưng semantics/API/UI cần quyết định. Plan một phần chỉ khi PO duyệt rõ nội dung thông báo. | **TBD — PO + API owner** |
| D-13 | K=0/deadline gần | Không gọi AI khi không có slot khả thi; không dùng lỗi `INSUFFICIENT_DATA` trái nghĩa và không tự phát sinh error code production. | **TBD — mã lỗi, message, hành vi UI** |
| D-14 | Giao trách nhiệm | Backend sở hữu slots/giờ/hạn/priority; AI sinh planTitle và text task, đồng thời có thể chọn Topic hợp lệ vào slot theo Hybrid. Backend quyết định cuối theo validation, không âm thầm sửa mapping. | **TBD — successor contract chi tiết** |
| D-15 | Acceptance/quality | Tối thiểu theo matrix: 0% timeout, schema+semantic ≥95%, reference violation 0%, review tiếng Việt ≥4/5; bổ sung kiểm tra completeness mỗi slot, relevance goal và không duplicate vô ích. | **TBD — reviewer, rubric, protocol/capacity binding** |

## 4. Quy tắc bất biến theo baseline — phải bảo toàn

- Dữ liệu Topic/Assessment phải từ backend authoritative; `StudyPlan.goal` luôn lấy từ mục tiêu Student và không được AI bịa hoặc sửa.
- Preview không ghi StudyPlan/StudyTask; Student được xem, sửa đúng các trường BR-021 cho phép và **Apply/Reject**; Apply revalidate trước transaction.
- Không cho AI tự tạo resource ID, điểm, classification hoặc Topic ngoài nguồn; không cho client thêm/xóa task/đổi Topic/goal khi Apply.
- Mỗi inference attempt tối đa **60 giây**, **không auto-retry**, không lưu output JSON dở dang; lỗi AI không làm hỏng dữ liệu nghiệp vụ.
- Không sửa frozen AI Contract v1.0, schema pack release1, `BASELINE_MANIFEST.sha256` chỉ bằng cách lập Decision Record.

## 5. Phác thảo kỹ thuật — chỉ để review, KHÔNG cho phép implement

**Một inference duy nhất** sau khi đủ quy tắc: backend kiểm tra input và lấy nguồn → tính bounded `K`, xây slot refs opaque → cấp candidate topics và slot/stage constraints → AI chọn Topic cho slot trong closed set và tạo content tiếng Việt theo successor schema → backend validate *đúng/đủ* slot refs, topic membership, stage constraints, chất lượng text/duplicates, phút/ưu tiên/hạn → trả **Preview** theo public API hiện hành → Student edit theo BR-021 và Apply/Reject.

**Điểm chưa giải quyết quan trọng:** Với Hybrid, nếu AI có thể chọn cùng một Topic cho nhiều slot, backend không thể bảo đảm “coverage lượt đầu” nếu không định nghĩa slot-to-topic allocation hoặc yêu cầu AI mapping có ràng buộc. Cần PO chốt ai quyết định Topic của từng slot/stage, số Topic cần chọn và cách reject khi không đủ coverage. Không được tự động bỏ hoặc tái phân bổ slot sau khi AI trả lỗi.

**Ví dụ minh họa không phải acceptance:** 300 phút/tuần × 4 tuần, `Q=120`, `C=10`: resourceSlots = 8. Với 3 Topic đủ điều kiện, stage policy *có thể* cấp nhiều hơn 3 slot nếu đủ các stage hợp lệ và còn ngân sách; với 10/24 Topic, policy coverage có thể cấp tối đa 8 Topic ở lượt đầu. Con số `3/8/8` trong ma trận chỉ đúng theo chính sách *một slot/Topic*, không tự động áp dụng khi chọn `stages`.

## 6. Governance và tác động baseline

**BLOCKED PENDING REVIEW:** `BR-037`, SRS `FR-STU-005` (và điểm liên quan), UC-STU-005/006 nếu flow đổi, Activity Diagram, `API-STU-PLAN-001` behavior/error semantics, AI Contract successor §9 và schema pack mới, AI manifest/capacity profile mới; cần xử lý xung đột authority/XAI-001 theo quy trình đã có. REST route/shape và Preview/Apply được **đề xuất giữ**, nhưng khác biệt số task/nội dung/error vẫn là observable behavior.

Chủ sở hữu phê duyệt: **PO** duyệt business policy; **API owner** duyệt response/error behavior; **AI Contract/governance reviewer** duyệt revision hoặc waiver; người phụ trách capacity xác nhận profile/benchmark. Không coi một lựa chọn giao diện hoặc lời nhắn trong chat là quyết định thay cho những phê duyệt này.

## 7. Kế hoạch thử nghiệm sau khi đủ phê duyệt

1. Unit test planner: 0/1/3/10/24 Topic; stage allocation; Q/C; tuần lẻ, deadline sát, goal hướng tới `GOOD`, Topic chưa assessment và K=0.
2. Validator test: slot thiếu/thừa/trùng; Topic lạ; stage lặp; title/goal giống nhau hoặc trùng ngữ nghĩa; field vượt độ dài; JSON dở dang; cấm silent repair/drop.
3. API integration: request/response/error theo revision; preview không persist; edit scope; Apply/Reject và revalidation; bảo mật token.
4. Paired benchmark Generation **20 fixtures trên T4** cùng pinned digest/options, ≤60 giây/no retry; đo token, latency, total tasks, duplicate rubric, schema/semantic/reference và tiếng Việt; áp dụng đúng gate baseline (0 timeout, schema+semantic ≥95%, reference violation 0%, Vietnamese review ≥4/5). Phê duyệt capacity profile trước khi mở traffic.
5. Chỉ rollout khi các phê duyệt và gate hoàn tất; nếu không đạt là NO-GO, không tự tăng timeout hay nới validator.

## 8. Phiếu review / phần để điền

| Nhóm | Lựa chọn hiện có | Trạng thái |
|---|---|---|
| Policy | **P2** | **SELECTED BY USER — Q/C TBD approval** |
| Topic strategy | **Hybrid** | **SELECTED BY USER — details TBD** |
| Multi-task Topic | **Stages** | **SELECTED BY USER — stage rule TBD** |
| D-01…D-15 | Theo §3 | **PENDING PO DECISIONS** |
| Baseline revision / waiver | Chưa lựa chọn | **PENDING GOVERNANCE** |
| API error semantics | Chưa lựa chọn | **PENDING API OWNER** |
| Capacity certification | Chưa thực hiện | **PENDING BENCHMARK** |

**PO / Người xác nhận:** __________________  
**Ngày phê duyệt:** __________________  
**Quyết định cuối:** `[ ] APPROVE DETAILED POLICY   [ ] REVISE   [ ] REJECT`  
**Ghi chú/điều kiện:** ____________________________________________

**Tổng trạng thái:** `DRAFT / NO-GO IMPLEMENTATION`.
