# CP-003 — Gói quyết định cuối cho Product Owner

**Status:** `DRAFT — PENDING PO APPROVAL`

**Ngày:** 2026-11-24

**Phạm vi:** `STUDENT_STUDY_PLAN_GENERATION` — MVP

**Hiệu lực:** `NO-GO` cho đến khi quyết định nghiệp vụ, governance, API và capacity được phê duyệt.

> Ba định hướng `P2 — Focus`, `Hybrid` và `Stages` đã được người dùng chọn làm hướng thiết kế. Chúng không tự phê duyệt các con số, quy tắc chi tiết, sửa baseline hay ngoại lệ AI Contract. Mọi mặc định trong tài liệu này là **PROPOSED — NEW — REQUIRES PO APPROVAL** trừ khi ghi rõ `BASELINE`.

## 1. Tóm tắt đề nghị

Chọn kiến trúc B có điều kiện: backend tính một số slot hữu hạn từ thời lượng và thời hạn; AI nhận goal tự do cùng tập Topic hợp lệ đóng, gán Topic cho từng slot và viết nội dung tiếng Việt; backend kiểm tra chính xác slot, Topic, stage và nội dung trước khi tạo Preview. Backend quyết định `expectedMinutes`, `priority`, `dueDate`; StudyPlan tổng thể vẫn dùng goal nguyên bản từ Student. Một inference duy nhất, không retry, deadline không quá 60 giây.

Mặc định cần PO xem xét để có một MVP kiểm thử được:

- `Q = 120` phút cho mỗi task; `C = 10` task tối đa mỗi kế hoạch.
- Chia thời gian thành các kỳ 7 ngày neo tại `planningStartAt`; kỳ cuối ngắn được tính tỷ lệ ngày.
- Số slot: `K = min(C, R, S)`, trong đó `R` là số task 120 phút mà ngân sách từng kỳ cho phép; `S = 3 × M` là số slot stage tối đa từ `M` Topic hợp lệ. Đây là **trần**; nếu không có task phù hợp, không được ép AI lấp slot.
- Tối đa ba stage khác nhau trên một Topic: `NẮM`, `THỰC HÀNH`, `TỰ KIỂM TRA`. Cấp trước tối đa một slot cho mỗi Topic được AI chọn; sau đó chỉ cấp stage khác nếu còn slot và có lý do phù hợp. Với hơn `K` Topic, AI chọn các Topic phù hợp goal trong candidate set.
- AI trả một trong hai kết quả successor-schema: `READY` với đúng `K` slot; hoặc `NO_FEASIBLE_PLAN` với danh sách slot rỗng và một giải thích tiếng Việt ngắn có bound. Nhánh thứ hai bao gồm không có Topic liên quan hoặc không thể tạo đủ K task khác biệt hữu ích. Với `READY`, mỗi slot có đúng một Topic trong candidate set và một stage. Lặp cùng cặp Topic–stage, thiếu/thừa slot, Topic lạ hoặc task trùng có ý nghĩa làm output không hợp lệ; không tự drop, bổ sung hoặc retry.

Các con số trên giải quyết bounded output ở mức nghiệp vụ nhưng **chưa được benchmark/certify** và không phải quy tắc hiện hành.

## 2. Căn cứ baseline và phạm vi không đổi

| Chủ đề | Căn cứ hiện hành | Tác động của đề xuất |
|---|---|---|
| Input, eligibility | SRS `FR-STU-005`; BR-037; AI Contract v1.0 §9.1–9.2: goal trim-không-rỗng, giờ dương chuẩn hóa thành phút, deadline sau `planningStartAt`, assessment list và Topic list không rỗng. | Giữ nguyên. FR-STU-004 là context tùy chọn, không bắt buộc. |
| Topic, goal tổng | BR-022/033/034/037; SRS `FR-STU-005`: Topic seed Course chính, assessment mới nhất Student–Topic; `StudyPlan.goal` chính là goal Student. | Giữ nguyên nguồn và goal tổng. Việc AI chọn Topic theo goal vẫn là quyết định AI trong tập đóng, nhưng phải quy định cách chọn và xác thực. |
| Task AI hiện sinh | BR-037, AI Contract §9.3–9.5: AI sinh `planTitle` và task fields gồm title, topicId, goal, expectedMinutes, dueDate, priority, reason. | Chuyển giờ/Topic slot/date/priority sang backend là thay đổi phân công rõ ràng, cần revision hoặc cơ chế governance được duyệt. |
| Preview/Apply | SRS `FR-STU-005/006`, BR-005/021, UC-STU-005/006, API `API-STU-PLAN-001/002`: preview trước, Student Apply/Reject; chỉ được sửa một số trường ở preview; backend revalidate toàn bộ khi Apply. | Đề nghị giữ route, request/response shape, quyền sửa và transaction semantics. Task count/nội dung thay đổi vẫn là observable behavior. |
| Timeout/output | SRS `AI-INT-004`, NFR-PERF; AI Contract §6.2, §15, §17: một attempt tối đa 60 giây, không retry; không tự đặt `maxItems` để né context; benchmark gate có timeout 0%, schema/semantic ≥95%, reference violation 0%, tiếng Việt ≥4/5 và 20 fixtures/task. | Giữ 60 giây/no retry và mọi gate. Slot/text bounds mới phải do PO xác nhận là business rule rồi đưa vào successor contract/schema, không lén đưa vào schema hiện tại. |
| Classification | BR-016: `score >= 80 GOOD`, `60 <= score < 80 NEEDS_REINFORCEMENT`, `<60 PRIORITY`. | Ngưỡng giữ nguyên; ánh xạ sang priority task là **NEW**, không có trong baseline. |
| Thiếu dữ liệu | SRS `FR-STU-005`, API `API-STU-PLAN-001`, BR-035: không assessment hoặc danh sách Topic hợp lệ rỗng → `422 INSUFFICIENT_DATA`, không gọi AI. | Giữ nguyên. Không dùng `INSUFFICIENT_DATA` cho “không liên quan goal” hay “không đủ thời gian” nếu baseline chưa quy định. |

### Conflict check

| Đề xuất | Có tương thích nguyên trạng? | Cách xử lý |
|---|---|---|
| AI chọn Topic trong danh sách đóng | **Có một phần.** BR-037 đã cho AI chọn `topicId` nhưng chưa định nghĩa mức liên quan goal, coverage, uniqueness hoặc stage. | Mô tả selection rule và slot mapping trong BR-037 successor + AI Contract successor. |
| Backend tạo task slots và kiểm soát `K` | **Không.** BR-037/AI Contract §9 giao AI sinh task data; SRS nêu AI trả danh sách StudyTask. | Change Request và revision SRS/BR/Use Case/Activity Diagram/AI Contract. Không thể coi là refactor thuần. |
| Backend tạo 120 phút, due date, priority | **Không.** Các trường hiện do AI sinh; baseline chỉ validation phút dương/ngày hợp lệ/priority enum. | PO duyệt business rules và API owner xác nhận response semantics. |
| Fixed Q/C, stage taxonomy, tuần, priority mapping, text length | **Không có trong baseline.** | Ghi là NEW; chỉ thành rule sau phê duyệt. Không cập nhật release1 schema/manifest. |
| Giữ Preview/Apply và API shape | **Có thể giữ cấu trúc, chưa thể khẳng định giữ nguyên behavior.** | API owner đánh giá task cardinality/error outcomes; cập nhật API specification nếu behavior quan sát được thay đổi. |
| `XAI-001` | Đã `CLOSED` bởi CR-002; chỉ giải quyết input capacity/overflow, không cấp thẩm quyền tự đặt task cap hoặc đổi ai sở hữu fields. | Không dùng XAI-001 làm waiver cho CP-003. Mở Change Request mới nếu PO chấp thuận. |

## 3. Công thức slot P2 + Hybrid + Stages

Các biến dưới đây là mặc định **PROPOSED**, đều cần PO duyệt:

- `Q = 120 phút/task` (P2 unit); task có thể chia nhiều buổi nhưng `expectedMinutes` là tổng phút.
- `C = 10 task/kế hoạch`.
- `M` = số Topic hợp lệ trong Course chính, có trong input hiện hành. Candidate không được bổ sung từ nguồn ngoài.
- Stage taxonomy có ba khóa: `NẮM`, `THỰC HÀNH`, `TỰ KIỂM TRA`; mỗi Topic tạo tối đa ba cặp Topic–stage khác nhau. `S = 3M`.
- Tách khoảng `[planningStartAt, targetDeadline]` thành các kỳ liên tiếp dài 7×24 giờ tính từ `planningStartAt`. Kỳ lẻ cuối được tính theo số giờ thực tế còn lại.
- Với kỳ `i` dài `dᵢ` giờ: `budgetᵢ = floor(availableMinutesPerWeek × dᵢ / 168)`; `slotsᵢ = floor(budgetᵢ / Q)`. Tổng nguồn lực `R = Σ slotsᵢ`. Phút dư không chuyển kỳ và không tạo task ngắn hơn 120 phút trong MVP.
- Nếu `planningStartAt`–deadline không đủ dữ liệu để tạo một slot, `K=0`. Không gọi AI; hành vi API cho trường hợp này cần được PO/API owner chốt.
- Nếu có tài nguyên: `K = min(C, R, S)`. Đây là **số slot tối đa được yêu cầu**, chưa phải cam kết rằng mọi slot luôn khả thi theo nội dung goal. Nếu AI không thể phân công nội dung phù hợp vào từng slot, toàn output bị từ chối thay vì âm thầm giảm task count.

### Cách Hybrid gán Topic mà backend vẫn giữ trần

Backend tạo trước đúng `K` opaque slot refs request-local; các slot là logical slots, chưa gắn Topic hoặc ngày. AI không tạo/xóa slot; mỗi slot yêu cầu `{slotRef, topicId, stage, title, goal, reason}`. Successor schema đề xuất hai kết quả phân biệt: `READY` có đúng K slot, hoặc `NO_FEASIBLE_PLAN` có 0 slot và giải thích bounded. Với `READY`, sau khi mapping hợp lệ, backend tính priority từ Topic đã chọn, sắp task theo priority/stage rule D-10, rồi phân chúng lần lượt vào các kỳ theo quota `slotsᵢ` để tạo dueDate. Backend xác nhận:

1. Có chính xác một record cho từng slot ref; không thiếu, dư hoặc trùng ref.
2. `topicId` thuộc candidate set backend cung cấp.
3. Cặp `(topicId, stage)` không lặp; stage thuộc taxonomy được duyệt.
4. Topic được chọn phải liên quan goal theo rubric PO duyệt; assessment chỉ là tín hiệu ưu tiên, không phải bằng chứng relevance duy nhất.
5. Không có hai task cùng Topic + cùng hành động + cùng kết quả/deliverable, dù diễn đạt khác.
6. Backend gắn `expectedMinutes=120`, dueDate và priority theo rule sau; không lấy các giá trị đó từ AI. AI không sinh resource ID/điểm/classification.

Nếu candidate set nhiều hơn `K`, AI phải chọn Topic theo mức phù hợp mục tiêu; ưu tiên chọn mỗi Topic tối đa một lần trước khi dùng stage thứ hai. Nếu `M` nhỏ hơn `K`, nhiều slot trên cùng Topic chỉ hợp lệ với stage và outcome khác nhau. `K` vẫn do backend tính trước inference, vì vậy số output bị chặn kể cả khi AI cố lặp 58 task. JSON sai/thiếu slot dùng semantics `AI_INCOMPLETE_DATA` hiện có nếu API owner xác nhận loại lỗi đã nằm trong phạm vi đó; không tự phát sinh hoặc tái sử dụng error code cho K=0/no-match.

## 4. Ví dụ tính task (minh họa, không phải dữ liệu baseline)

Giả định chung: `availableMinutesPerWeek=300`, 4 kỳ trọn vẹn, `Q=120`, `C=10`; do đó mỗi kỳ có `floor(300/120)=2` slot, `R=8`. Chưa tính kỳ lẻ, deadline sát hoặc Topic không liên quan. Stage capacity là `3M`.

| Topic hợp lệ M | `S=3M` | `K=min(10,8,S)` | Ví dụ phân bổ hợp lệ | Diễn giải |
|---:|---:|---:|---|---|
| 3 | 9 | **8 task** | Topic A: 3 stage; B: 3 stage; C: 2 stage. Hai task/kỳ trong bốn kỳ. | Cả ba Topic có thể được coverage lượt đầu; 5 slot còn lại chỉ dùng cho stage khác nhau, nếu goal cần. Không bắt buộc tạo đủ 3 stage cho Topic. |
| 10 | 30 | **8 task** | AI chọn 8 Topic phù hợp nhất, mỗi Topic một stage; hoặc chọn ít Topic hơn nếu nhiều stage thực sự phù hợp. | Mặc định coverage lượt đầu trước stage bổ sung. Không bảo đảm mọi Topic đều có task khi `M>K`. |
| 24 | 72 | **8 task** | AI chọn tối đa 8 Topic liên quan goal; backend giữ 8 slot tổng. | Candidate set dài hơn làm prompt input lớn hơn; capacity profile/input guard hiện hành vẫn phải pass. |

**Lưu ý:** 120 phút/task và 10 task/kế hoạch chưa được duyệt. Nếu chỉ có 3 Topic, `K=8` cho phép nhiều stages; điều đó chỉ hợp lý nếu từng stage có hoạt động và kết quả khác nhau. PO có thể đổi taxonomy hoặc C; công thức và ví dụ phải tính lại. Không được dùng ví dụ này để tuyên bố đạt SLO T4 trước benchmark.

## 5. Ma trận 15 quyết định — tất cả chờ PO

### D-01 — P2: thời lượng task và giới hạn kế hoạch

- **Đề xuất mặc định — NEW:** `Q=120` phút cho mỗi task, `C=10` task mỗi kế hoạch; task có thể chia thành nhiều phiên. Backend kiểm tra tổng effort mỗi kỳ theo D-08.
- **Lý do:** P2 đã được chọn; hai giá trị tạo trần rõ ràng và tương đối đơn giản để kiểm thử, nhưng không được suy ra chỉ từ benchmark.
- **Ví dụ:** 300 phút/tuần cho phép 2 task/kỳ; bốn kỳ cho 8 task dù cap là 10.
- **Rủi ro:** 120 phút có thể quá lớn cho một số người học; C=10 là giới hạn sản phẩm mới. Thời gian task cố định có thể giảm tính cá nhân hóa.
- **Căn cứ/conflict:** P2 là lựa chọn người dùng; baseline không có Q/C (`FR-STU-005`, BR-037, AI Contract §9/§15). Cần sửa SRS/BR và internal contract.
- **PO:** `[ ] 120/10  [ ] sửa Q/C: ______  [ ] từ chối P2`.

### D-02 — Candidate Topic hợp lệ

- **Đề xuất mặc định — NEW + baseline constraints:** backend gửi toàn bộ Topic seed hợp lệ của Course chính; kèm tên và assessment mới nhất nếu có. Không loại Topic GOOD hoặc Topic chưa có assessment chỉ vì classification; không thêm Topic ngoài nguồn.
- **Lý do:** goal tự do có thể hướng rõ vào Topic tốt hoặc chưa có score; candidate set đóng bảo toàn reference safety.
- **Ví dụ:** goal “luyện giải bài cây nhị phân” vẫn có thể chọn Topic “Cây và đồ thị” dù classification GOOD.
- **Rủi ro:** gửi nhiều Topic tăng input tokens/context; phải qua capacity profile, không truncate danh sách ngầm.
- **Căn cứ/conflict:** nguồn Topic và assessment mới nhất là baseline (SRS `FR-STU-005`, BR-022/033/034/037). Quy tắc chọn toàn candidate là đề xuất cụ thể hóa.
- **PO:** `[ ] toàn candidate  [ ] lọc trước theo rule: ______`.

### D-03 — Topic selection từ goal tự do

- **Đề xuất mặc định — NEW:** AI chọn Topic bằng cách đối chiếu goal nguyên văn với tên Topic và nội dung assessment có sẵn; lựa chọn theo relevance goal trước, mức cần củng cố sau. AI chỉ trả `topicId` từ danh sách đóng. Backend không suy diễn NLP ranking riêng trong MVP; kiểm tra membership và chấm relevance bằng fixture/rubric.
- **Tie-break đề nghị:** nếu cùng mức liên quan, chọn Topic có classification cần ưu tiên cao hơn; sau đó theo thứ tự candidate ổn định do backend gửi. Assessment thiếu được coi là “không rõ”, không giả định điểm.
- **Lý do:** giữ Hybrid thật sự cho phép AI xử lý ngôn ngữ tự do, tránh hard-coded keyword rules; slot count vẫn thuộc backend.
- **Ví dụ:** goal nhắc đích danh Topic GOOD thì AI vẫn có thể chọn; không buộc thay bằng Topic điểm thấp không liên quan.
- **Rủi ro:** 1.5B có thể hiểu nhầm tên gần nghĩa; relevance cần đánh giá thủ công trên fixtures. Backend không thể khẳng định semantic match bằng membership validator.
- **Căn cứ/conflict:** AI hiện chọn topicId theo BR-037; trọng số relevance/tie-break chưa baseline. Chỉ đổi tiêu chí selection qua CR/revision.
- **PO:** `[ ] relevance > assessment  [ ] assessment > relevance  [ ] khác: ______`.

### D-04 — Không có Topic liên quan / AI không tìm được mapping

- **Đề xuất mặc định — NEW:** không gán ngẫu nhiên Topic, không tạo task không liên quan, không giảm `K` âm thầm. Vì backend không có relevance mapping xác định, successor output có hai nhánh: `READY` + đúng K slot, hoặc `NO_FEASIBLE_PLAN` + 0 slot + giải thích bounded. Nhánh này bao gồm không Topic nào liên quan hoặc không đủ Topic–stage khác biệt để lấp K slot. Backend ánh xạ sang outcome/error do API owner duyệt; không tái dùng `INSUFFICIENT_DATA`.
- **Lý do:** giữ goal trung thực và không dùng sai `INSUFFICIENT_DATA`.
- **Ví dụ:** goal là “học tiếng Nhật” nhưng candidate chỉ có Topic cấu trúc dữ liệu → không tạo kế hoạch giả vờ phù hợp.
- **Rủi ro:** model có thể chọn nhầm nhánh; API v1 không định nghĩa outcome “no feasible plan”. Cần benchmark false-positive/false-negative relevance và thêm trạng thái/error/UI nếu PO/API owner duyệt.
- **Căn cứ/conflict:** `INSUFFICIENT_DATA` hiện áp dụng khi assessment rỗng hoặc Topic list rỗng (SRS `FR-STU-005`, API `API-STU-PLAN-001`), không áp dụng cho không liên quan.
- **PO/API owner:** `[ ] cần chỉnh goal  [ ] outcome/error mới: ______  [ ] hành vi khác: ______`.

### D-05 — Stage taxonomy

- **Đề xuất mặc định — NEW:** ba stage tùy chọn theo thứ tự: `NẮM` (giải thích/nhớ lại kiến thức và nêu được ý chính), `THỰC HÀNH` (áp dụng vào bài tập/tình huống), `TỰ KIỂM TRA` (tự trả lời/đối chiếu kết quả để phát hiện lỗ hổng). Không bắt buộc một Topic có đủ ba stage.
- **Lý do:** dễ hiểu, khác hành động, phù hợp một kế hoạch MVP.
- **Ví dụ:** cùng Topic cây nhị phân: giải thích duyệt inorder; trace inorder trên cây cho trước; tự giải bài mới và kiểm tra kết quả. Ba task có outcome khác nhau.
- **Rủi ro:** một taxonomy chung có thể không hợp mọi Topic; cần cho phép bỏ stage không phù hợp mà không tạo stage tùy ý.
- **Căn cứ/conflict:** không có taxonomy trong baseline; cần thêm BR/SRS và successor output schema nội bộ. Không thêm field vào REST response nếu không cần.
- **PO:** `[ ] ba stage  [ ] sửa taxonomy: ______  [ ] không dùng stage field`.

### D-06 — Cấp slot và số task chính xác

- **Đề xuất mặc định — NEW:** `K=min(C,R,3M)` như §3; tạo đúng K slot trước inference. Phân bổ theo lượt: lượt 1 tối đa một slot/Topic do AI chọn; lượt sau mới dùng stage khác trên Topic nếu K còn và Topic–stage chưa dùng. AI phải phân gán Topic/stage vào mọi slot; backend không cấp thêm slot dựa trên nội dung AI.
- **Lý do:** giải quyết cùng lúc resource bound, cap và Stages; số output không phụ thuộc khả năng AI quyết định tiếp tục sinh.
- **Ví dụ:** với 3 Topic, R=8 và C=10, K=8; coverage 3 Topic ở lượt đầu, 5 slot tiếp là stages riêng. Với 10/24 Topic và R=8, AI lựa 8 Topic trước khi lặp stage.
- **Rủi ro:** đúng K task có thể không phù hợp goal nếu đầu vào không thể hỗ trợ; reject toàn bộ preview làm người dùng không có plan. Không đảm bảo tất cả Topic được cover khi M>K.
- **Căn cứ/conflict:** baseline yêu cầu ít nhất một task nhưng không có upper bound/coverage; AI sở hữu task generation hiện nay. Cần thay BR-037, SRS `FR-STU-005`, contract/schema.
- **PO:** `[ ] công thức  [ ] giới hạn stage/Topic khác: ___  [ ] coverage khác: ______`.

### D-07 — Task đủ cụ thể và chống trùng

- **Đề xuất mặc định — NEW:** một task hợp lệ cần (1) động từ hành động, (2) kiến thức/đối tượng rõ, và (3) kết quả tự kiểm tra được trong `goal`; title gọi tên việc làm. Hai task trùng nếu cùng Topic + cùng hành động + cùng kết quả/deliverable, kể cả thay từ đồng nghĩa. Lặp ôn tập chỉ hợp lệ khi stage, độ khó hoặc bằng chứng khác rõ ràng.
- **Lý do:** ngăn lỗi B2 (58 task và lặp) mà không cấm ôn tập có mục đích.
- **Ví dụ:** “Ôn BFS” và “Ôn lại BFS” cùng goal “Hiểu BFS” là duplicate; “Trace BFS trên đồ thị có trọng số” và “Tự chọn thuật toán rồi kiểm tra thứ tự thăm” có hành động/evidence khác.
- **Rủi ro:** semantic duplicate không thể được chứng minh chỉ bằng string equality; validator chính phải dùng slot-stage uniqueness + deterministic checks; rubric semantic cần human review benchmark. Không được tự drop một task hợp lệ sau khi sinh.
- **Căn cứ/conflict:** baseline không có uniqueness; thêm điều kiện reject output là behavior mới, cần contract/BR/API error mapping.
- **PO:** `[ ] rubric này  [ ] chỉnh ví dụ/rubric: ______`.

### D-08 — Phân bổ 120 phút theo tuần

- **Đề xuất mặc định — NEW:** chia deadline thành các kỳ liên tiếp 7×24 giờ kể từ `planningStartAt`. Ngân sách kỳ `i=floor(availableMinutesPerWeek × giờ_kỳ_i/168)`; số task kỳ `floor(budget_i/120)`. Không vượt ngân sách mỗi kỳ; phần dư dưới 120 phút không chuyển sang kỳ sau và không tạo task ngắn. Due date của task nằm trong kỳ được cấp.
- **Lý do:** quy tắc xác định, xử lý tuần lẻ và không vượt availability. Neo tại planningStartAt tránh phụ thuộc timezone UI.
- **Ví dụ:** 300 phút/tuần → 2 task/tuần (240 phút), 60 phút còn lại không dùng; kỳ 3.5 ngày có budget 150 phút và tối đa 1 task.
- **Rủi ro:** tuần neo theo thời điểm tạo có thể lệch tuần lịch sinh viên; chia tỷ lệ ngày là giả định mới. Các task 120 phút vẫn có thể được chia phiên nhưng backend hiện chỉ lưu tổng thời lượng.
- **Căn cứ/conflict:** baseline chỉ yêu cầu `availableMinutesPerWeek >0`, `expectedMinutes>0`; chưa có tổng/phân bổ tuần. Cần BR mới/SRS.
- **PO:** `[ ] kỳ 7 ngày neo request  [ ] tuần lịch theo timezone: ____  [ ] khác: ______`.

### D-09 — Priority

- **Đề xuất mặc định — NEW:** backend lấy latest assessment theo BR-034 và ánh xạ `PRIORITY→HIGH`, `NEEDS_REINFORCEMENT→MEDIUM`, `GOOD→LOW`; Topic chưa có assessment dùng `MEDIUM` trung tính. Mức relevance với goal quyết định Topic có được chọn; priority chỉ quyết định thứ tự task, không phủ quyết goal match.
- **Lý do:** dùng ngưỡng BR-016 mà không tạo score/classification mới; GOOD topic phù hợp goal không bị loại nhưng cũng không được ưu tiên khẩn cấp.
- **Ví dụ:** goal nhắm Topic GOOD → được chọn khi relevant, task LOW; Topic khác score <60 nhưng không liên quan không được tự động đưa vào chỉ vì HIGH.
- **Rủi ro:** mapping và unassessed=MEDIUM là quy tắc sản phẩm mới; priority enum vẫn hợp schema nhưng semantics thay đổi.
- **Căn cứ/conflict:** BR-016 quy định classification, không mapping sang priority; AI hiện chọn priority theo BR-037/Contract §9.3.
- **PO:** `[ ] mapping + unassessed MEDIUM  [ ] mapping khác: ______`.

### D-10 — Due date

- **Đề xuất mặc định — NEW:** sau khi AI gán Topic/stage và backend tính priority, sắp task theo HIGH → MEDIUM → LOW, rồi stage `NẮM → THỰC HÀNH → TỰ KIỂM TRA`, rồi thứ tự Topic đầu vào ổn định. Phân các task đã sắp vào quota từng kỳ theo thứ tự thời gian; dueDate là cuối kỳ chứa task, bị chặn trên bởi `targetDeadline`; dùng timestamp UTC. Revalidate `applyTime <= dueDate <= targetDeadline` theo baseline khi Apply.
- **Lý do:** dễ tái lập, task trước hạn, không để AI tự suy lịch hoặc lùi task ưu tiên cao.
- **Ví dụ:** bốn kỳ 7 ngày có slot due date ở cuối kỳ tương ứng; nếu kỳ cuối ngắn, due date chính là `targetDeadline`.
- **Rủi ro:** cuối kỳ không phản ánh lịch cá nhân/ngày trong tuần; timestamp cuối kỳ có thể sát hạn. PO/API/UI cần xác nhận cách hiển thị local time.
- **Căn cứ/conflict:** baseline chỉ yêu cầu trong khoảng `planningStartAt..targetDeadline` và Apply revalidate; thuật toán ngày mới.
- **PO:** `[ ] cuối kỳ UTC  [ ] ngày cố định/timezone: ______`.

### D-11 — Giới hạn văn bản và output budget

- **Đề xuất mặc định — NEW, cần thử nghiệm:** `planTitle ≤ 80`, `title ≤ 80`, `goal ≤ 140`, `reason ≤ 120` Unicode code points; reason có thể null. Không thêm field deliverable; yêu cầu hành động/kết quả nằm trong title/goal. Output phải có đúng K slot.
- **Lý do:** slot cap đơn lẻ không ngăn text runaway; B2 cho thấy cần giới hạn số task lẫn kích thước từng task. Các giới hạn trên cần được thử trên tiếng Việt tự nhiên trước khi khóa.
- **Ví dụ:** goal task ngắn như “Tự trace DFS trên đồ thị 6 đỉnh và đối chiếu thứ tự thăm” có thể truyền hành động và evidence trong một câu.
- **Rủi ro:** code points không đồng nhất token count; giới hạn quá thấp làm câu cụt hoặc mất chi tiết. JSON schema `maxLength` chỉ là output validation nếu decoder không enforce lúc sinh, nên vẫn cần benchmark latency.
- **Căn cứ/conflict:** AI Contract §15 cấm `maxItems` tùy tiện chỉ để né context; cần PO xác nhận đây là business/output requirement chứ không phải workaround context. Successor schema/prompt phải được version hóa.
- **PO:** `[ ] thử các đề xuất trên  [ ] sửa: ______  [ ] trì hoãn chờ benchmark`.

### D-12 — Goal quá rộng hoặc tài nguyên không đủ

- **Đề xuất mặc định — NEW:** không viết lại goal tổng. AI chỉ phân rã trong K slot và nêu phạm vi khả thi bằng reason; không cố bao quát mọi chủ đề. Nếu không thể tạo đủ K task không trùng và có ích, từ chối toàn preview và hướng Student thu hẹp goal/tăng thời gian/kéo deadline theo message/API được duyệt; không trả plan một phần âm thầm.
- **Lý do:** preview phải phản ánh mục tiêu của Student, không giả vờ đã bao phủ mục tiêu rộng.
- **Ví dụ:** goal “thành thạo toàn bộ cấu trúc dữ liệu trong 3 ngày” không tự đổi thành goal khác; nếu không có một slot khả thi theo rule, cần yêu cầu điều chỉnh đầu vào.
- **Rủi ro:** API hiện không có luồng clarifying turn/response riêng; cần chốt lỗi/outcome và UX text, nếu không có thể biến một generation failure thành trải nghiệm khó hiểu.
- **Căn cứ/conflict:** baseline yêu cầu ít nhất một task và có error cho incomplete output, nhưng không quy định plan một phần/goal rộng. Cần PO + API owner.
- **PO/API owner:** `[ ] từ chối + yêu cầu sửa input  [ ] plan một phần có cảnh báo  [ ] khác: ______`.

### D-13 — Thời gian quá ít, K=0 và deadline gần

- **Đề xuất mặc định — NEW:** nếu `R=0` hoặc `K=0`, không gọi AI. Không tạo task dưới 120 phút, không vượt deadline và không dùng `INSUFFICIENT_DATA` sai nghĩa. API trả lỗi/outcome mới hoặc response đã được API owner chỉ định; không tạo code/message production trước khi duyệt.
- **Lý do:** tránh inference chắc chắn không thể tạo plan hợp lệ và tránh deadline đã hết trước Apply.
- **Ví dụ:** 60 phút/tuần trong một kỳ → `floor(60/120)=0`; không có slot. Nếu một task 120 phút có thể nằm trọn trong kỳ 3.5 ngày với 150 phút budget, có một slot, due cuối kỳ.
- **Rủi ro:** cần sửa `API-STU-PLAN-001` error semantics/UI. Deadline có thể còn hợp lệ khi Generate nhưng đã qua khi Apply; baseline BR-005 yêu cầu từ chối Apply, không thể đảm bảo preview vẫn áp dụng được.
- **Căn cứ/conflict:** eligibility hiện chỉ yêu cầu giờ dương và deadline sau planning start; minimum-data error chỉ cho assessment/Topic rỗng. K=0 mới là business outcome.
- **PO/API owner:** `[ ] lỗi/outcome: ______  [ ] vẫn cho AI lập task ngắn  [ ] hành vi khác: ______`.

### D-14 — Ranh giới Backend/AI

- **Đề xuất mặc định — NEW:** backend sở hữu input validation, Topic/assessment authoritative, `K`, opaque slot refs, stage taxonomy, uniqueness/candidate membership validation, `expectedMinutes`, priority, dueDate, plan goal, preview IDs và Apply. AI chọn Topic+stage từ tập đóng cho từng slot và sinh planTitle/title/goal/reason tiếng Việt. AI không tạo ID, điểm, classification, minutes, date hoặc priority.
- **Lý do:** kết hợp Hybrid với slot cap và giảm trường model có thể sinh lặp/sai.
- **Ví dụ:** AI trả slotRef/topicId/stage/title/goal/reason; backend thêm 120 phút, HIGH/LOW/MEDIUM, due date và previewTaskId.
- **Rủi ro:** trực tiếp trái với phần BR-037 và AI Contract §9 giao AI toàn bộ task data; dù REST JSON giữ shape, người dùng sẽ thấy kế hoạch được quyết định khác.
- **Căn cứ/conflict:** BR-037, SRS `FR-STU-005`, Contract §9. Cần successor revision/change control; không sửa v1.0.
- **PO:** `[ ] ranh giới này  [ ] AI vẫn sở hữu: ______  [ ] từ chối Hybrid slot mapping`.

### D-15 — Acceptance, reviewer và rollout gate

- **Đề xuất mặc định — BASELINE gate + NEW rubric:** giữ đầy đủ AI Contract §17: 20 Generation fixtures tối thiểu, ≥10 normal + ≥10 boundary/adversarial; 0 timeout, schema ≥95%, semantic ≥95%, reference violation 0%, Vietnamese ≥4/5. Thêm gate: slot completeness 100%, không duplicate theo D-07, relevance goal đạt rubric được PO duyệt và không regression trên GOOD-topic fixture. 20/20 output phải hoàn tất trong 60 giây (không retry); benchmark bằng model digest/options/profile dự định triển khai.
- **Lý do:** ngăn chọn candidate chỉ vì nhanh nhưng kế hoạch kém; giữ nguyên baseline gate không nới chuẩn.
- **Ví dụ:** 19/20 schema pass thỏa ngưỡng 95% baseline, nhưng một timeout vẫn làm `timeoutViolationRate=5%` và toàn bộ release NO-GO.
- **Rủi ro:** semantic/relevance/duplicate cần reviewer và rubric tái lập; 20 fixture là mức tối thiểu, không đủ để khẳng định mọi traffic thật.
- **Căn cứ/conflict:** AI Contract §17. Các gate chất lượng thêm vào là NEW; không giảm gate nào.
- **PO/AI owner:** `[ ] gate này  [ ] reviewer/rubric: ______  [ ] benchmark set khác: ______`.

## 6. Goal hướng đến Topic classification GOOD

**Input minh họa:** goal “Tôi đã hiểu lý thuyết cây nhị phân nhưng muốn luyện giải bài traversal trước kỳ thi”; Topic `Cây và đồ thị`, assessment mới nhất 88 (`GOOD`); Topic khác `Quy hoạch động`, score 52 (`PRIORITY`) nhưng không liên quan goal.

**Kết quả theo mặc định đề xuất:** AI được phép chọn `Cây và đồ thị` vì relevance goal là tiêu chí đầu. Backend gắn priority `LOW` theo D-09, không đẩy Topic điểm thấp nhưng không liên quan vào plan chỉ vì classification. Nếu candidate có Topic traversal liên quan nhưng score 52, AI có thể chọn nó và backend gắn `HIGH`. `StudyPlan.goal` vẫn chính xác bằng goal Student.

Đây là ví dụ cần có trong unit/benchmark và được đánh dấu **NEW — REQUIRES PO APPROVAL** cho ranking/priority mapping; BR-016 chỉ định classification, không bắt buộc cách dùng classification trong Generation.

## 7. Ví dụ không đủ thời gian cho một task

Input: `availableMinutesPerWeek=90`, deadline cách `planningStartAt` 5 ngày. Theo đề xuất D-08, budget kỳ lẻ `floor(90 × 120/168)=64` phút; với `Q=120`, `R=0`, nên `K=0`. Backend không gọi AI và không sinh task 90 phút, không báo `INSUFFICIENT_DATA` theo nghĩa hiện tại. API phải trả outcome/error được PO/API owner chọn; UX đề nghị hiển thị lý do và cho Student chỉnh availability/deadline.

Nếu deadline còn 5 ngày nhưng có 300 phút/tuần, budget là `floor(300 × 120/168)=214`, có thể cấp một task 120 phút, due date cuối kỳ lẻ trước `targetDeadline`. Khi Apply, vẫn kiểm tra lại `applyTime <= dueDate <= targetDeadline` theo BR-005.

Hai ví dụ chỉ chứng minh công thức có thể kiểm thử; cách chia kỳ/rounding/response đều cần phê duyệt.

## 8. Governance: successor revision hay waiver

### Đề nghị: Change Request mới và successor revisions

Đây là thay đổi lâu dài về business behavior và authority: backend lập slots/giờ/ngày/priority, AI chọn Topic có ràng buộc và sinh content. Vì vậy đề nghị PO chấp thuận **mở CR mới**, sau đó phát hành revision/version successor cho các tài liệu có thẩm quyền thay vì sửa file frozen:

1. SRS successor: `FR-STU-005/006`, acceptance, eligibility K=0/no-match và NFR liên quan.
2. Business Rules successor: sửa `BR-037`, thêm quy tắc slot, stages, duplicate, budget, priority, due date và edge cases.
3. Use Case/Activity Diagram: làm rõ AI chọn Topic/stage, backend materialize slot và lỗi trước/sau inference.
4. API Specification successor: xác nhận giữ response shape; định nghĩa K=0/no-match/incomplete/invalid slot errors và preview cardinality.
5. AI Contract successor (ví dụ v1.1 nếu governance cho phép): input/output/prompt/validator responsibilities, version binding và schema pack mới bất biến; không sửa contract v1.0/release1.
6. Architecture/ADR, benchmark profile và manifest mới sau approval; không sửa baseline manifest bằng proposal này.

**Ưu:** authority nhất quán, traceability rõ, permanent behavior có baseline thực thi được, benchmark/schema/profile gắn đúng version. **Nhược:** cần nhiều tài liệu/owner review và mất thời gian trước implementation.

### Waiver có thời hạn

Waiver chỉ cân nhắc nếu quy trình governance hiện hành cho phép ngoại lệ tạm thời và chỉ rõ scope, deployment, expiry, owner, rollback, artifacts bị supersede và không xung đột higher-authority SRS/API. Hiện không có căn cứ trong tài liệu được đọc để tự cấp waiver cho BR-037/API; vì vậy waiver **không được xem là đường tắt mặc định**. Waiver vẫn cần CR/change control nếu thay observable behavior.

**Ưu:** có thể giới hạn thử nghiệm vào một release/deployment, thuận tiện nếu PO muốn pilot có ngày hết hạn. **Nhược:** tạo hai cách hiểu song song, tăng nguy cơ waiver hết hạn nhưng vẫn chạy, khó trace contract/capacity; không thể miễn tuân thủ SRS/API authority cao hơn nếu CR không revision chúng. Không có bằng chứng governance hiện hành cho phép dùng waiver để thay vĩnh viễn trách nhiệm trong BR-037.

**Đề nghị PO:** `[ ] successor revisions qua CR mới (khuyến nghị)  [ ] yêu cầu governance đánh giá waiver tạm thời  [ ] từ chối`.

## 9. Thay đổi tài liệu bắt buộc nếu duyệt hướng B

| Artifact | Thay đổi cần có trước code | Có thể giữ nguyên? |
|---|---|---|
| SRS | Định nghĩa số slot/task, stage behavior, responsibility split, case không đủ giờ/no-match, acceptance và Preview behavior. | Không thể giữ FR-STU-005 nguyên văn nếu vẫn nói AI tạo toàn task data. FR-STU-006 có thể giữ Apply semantics nếu fields không đổi. |
| Business Rules | Sửa BR-037; thêm rule có mã về Topic relevance/coverage, stages/duplicate, `Q/C`, weekly budget, priority, dates, error outcomes. | BR-016/021/022/033/034/035 giữ nguyên; cần trace liên kết. |
| API Specification | Định nghĩa error/outcome K=0/no-match; xác nhận incomplete/invalid slot mapping và cardinality. Nếu chỉ response shape giữ, ghi rõ semantics mới trong revision. | Route/request/response field names và Preview/Apply có thể giữ nếu API owner xác nhận; nội dung/cardinality vẫn observable. |
| AI Contract | Successor §9 mô tả input slots/output; schema mới exact slots/field bounds; validation, failure mapping, language, no retry, version/profile binding. | Không sửa v1.0 hoặc schema pack release1. §6.2 timeout 60s, §17 gate giữ nguyên. |
| Use Case / Activity / Architecture | Cập nhật actor responsibility và sequence, one inference, failure paths. | Human preview/Apply/Reject giữ nguyên. |
| Manifest/capacity | Schema/prompt artifact mới với checksum; capacity profile bind model digest, tokenizer/options, prompt/schema version, T4 runtime. | Baseline manifest không sửa trong proposal. |
| UI/Wireframe | Thêm message/CTA cho K=0/no-match/goal quá rộng nếu outcome yêu cầu. | Màn hình preview và edit scope giữ nguyên trừ quyết định mới. |

## 10. Kế hoạch triển khai kỹ thuật sau phê duyệt

1. **Khóa quyết định:** PO chốt toàn bộ D-01…D-15 hoặc ghi rõ N/A; API owner chốt public outcomes; governance reviewer xác định CR và revision set. Không bắt đầu thay đổi behavior trước đó.
2. **Cập nhật authority:** phát hành CR/revisions đã duyệt; trace từng rule đến `FR/BR/UC/API/AI Contract`. Giữ phiên bản cũ để rollback/audit.
3. **Backend planner thuần xác định:** tính kỳ, R, S, K và opaque slot refs; chỉ dùng dữ liệu authoritative; unit tests cho 0/1/3/10/24 Topic, GOOD match, assessment missing, tuần lẻ, K=0, deadline sát, cap và stage allocation.
4. **Contract/schema successor:** một request/attempt; AI output chính xác K slot refs + Topic/stage + text; output bounds theo PO; không cho model trả field backend-owned; không log raw prompt/response mặc định.
5. **Validator/Preview:** slot mapping đầy đủ và duy nhất, candidate refs, stage, text bounds, duplicate/reference/semantic validation; backend materialize minutes/date/priority/goal/preview IDs. Lỗi không silent repair/drop/retry; Preview không persist.
6. **API/Apply regression:** giữ edit fields theo BR-021; Apply revalidate time/date/Topic/priority/title và dữ liệu preview trước transaction; Reject/expiry/error paths không ghi dữ liệu.
7. **Benchmark trước release:** paired Generation 20 fixtures (≥10 normal, ≥10 boundary/adversarial), T4, pinned model digest, runtime/options, deadline 60s, không retry; đo token/latency/timeout/schema/semantic/reference/slot completeness/duplicate/relevance/Vietnamese rubric. Yêu cầu AI Contract §17 pass cho task key. Capacity profile mới chỉ phát hành sau gate.
8. **Rollout/rollback:** triển khai artifact version mới có route/profile rõ; quan sát timeout, latency, pass/fail validator, Apply/Reject. Rollback về artifact cũ nguyên vẹn nếu gate production không đạt; không thay model/timeout trong cùng thay đổi trừ CR riêng.

## 11. Phiếu PO phê duyệt

### Định hướng

- [x] P2 — Focus *(đã chọn hướng; tham số D-01 vẫn chờ duyệt)*
- [x] Hybrid — AI chọn Topic phù hợp goal trong tập hợp lệ, backend giới hạn slots *(chi tiết D-02/03/06 chờ duyệt)*
- [x] Stages — nhiều task/Topic chỉ khi khác giai đoạn, hành động, kết quả *(D-05/06/07 chờ duyệt)*

### Quyết định chi tiết

| ID | Default đề xuất | PO chọn `APPROVE / CHANGE / REJECT` | Giá trị/ghi chú PO |
|---|---|---|---|
| D-01 | Q=120 phút; C=10 task/plan | ______ | ______ |
| D-02 | Toàn bộ Topic hợp lệ; assessment mới nhất nếu có | ______ | ______ |
| D-03 | Relevance goal trước; classification là tín hiệu phụ; tie-break xác định | ______ | ______ |
| D-04 | Không có Topic liên quan: không tạo plan giả; outcome/API cần chốt | ______ | ______ |
| D-05 | NẮM → THỰC HÀNH → TỰ KIỂM TRA; mỗi stage tùy chọn | ______ | ______ |
| D-06 | K=min(C,R,3M); coverage lượt đầu rồi stages khác; exact K slot | ______ | ______ |
| D-07 | Hành động + đối tượng + outcome/evidence; reject semantic duplicate | ______ | ______ |
| D-08 | Kỳ 7 ngày neo planningStartAt; prorate kỳ lẻ; không carry phút dư | ______ | ______ |
| D-09 | PRIORITY→HIGH; NEEDS_REINFORCEMENT→MEDIUM; GOOD→LOW; unassessed→MEDIUM | ______ | ______ |
| D-10 | Due cuối kỳ chứa slot, ưu tiên rồi stage order, UTC | ______ | ______ |
| D-11 | Title 80, goal 140, reason 120 code points; reason nullable | ______ | ______ |
| D-12 | Goal rộng: không tự sửa; reject nếu không tạo đủ task hữu ích | ______ | ______ |
| D-13 | K=0: không inference; API outcome mới/chốt rõ, không dùng sai INSUFFICIENT_DATA | ______ | ______ |
| D-14 | Backend sở hữu cấu trúc; AI chọn Topic/stage + viết tiếng Việt | ______ | ______ |
| D-15 | Giữ §17 + 100% slot complete/no duplicate/relevance review | ______ | ______ |

**Governance:** `[ ] CR + successor revisions (đề nghị)  [ ] yêu cầu waiver review  [ ] từ chối`

**PO / người phê duyệt:** ____________________  **Ngày:** __________

**API owner:** ____________________  **Governance reviewer:** ____________________

**Điều kiện/ngoại lệ được duyệt:** ______________________________________________

## 12. Checklist trước khi triển khai

- [ ] PO quyết định D-01…D-15; mọi số liệu NEW có trạng thái phê duyệt rõ.
- [ ] Chốt chính xác `Q`, `C`, công thức K, kỳ tuần, rounding và timezone.
- [ ] Chốt ai chọn Topic/stage, tie-break, coverage và hành vi khi không có Topic liên quan.
- [ ] Chốt duplicate rubric, task đủ cụ thể và cách review relevance/tiếng Việt.
- [ ] Chốt priority mapping, unassessed handling và due-date ordering.
- [ ] Chốt K=0, deadline gần, goal rộng/thiếu thời gian và public API error/outcome/UI copy.
- [ ] Governance chấp thuận CR và sửa/revise đúng authority; không dùng XAI-001 đã đóng làm waiver.
- [ ] Successor AI Contract/schema/prompt/version, manifest riêng và capacity profile mới được review.
- [ ] Unit/API/integration tests pass; Preview/Apply/Reject và quyền sửa BR-021 không regression.
- [ ] Benchmark T4 20 fixtures đạt mọi gate §17 và các gate D-15; không inference trước khi test plan/cost được cho phép.
- [ ] Human review kết luận GO; nếu thiếu bất kỳ blocker nào thì NO-GO.

## 13. Trạng thái quyết định

**Recommendation:** phê duyệt có điều kiện hướng B cùng mặc định D-01…D-15 để đưa vào CR; ưu tiên successor revision thay waiver. Đây là khuyến nghị, không phải approval. Các đề xuất về cap, 120 phút, stages, mapping và API outcomes chưa có hiệu lực.

**Decision:** `PENDING PO APPROVAL`

**Implementation:** `NO-GO — PENDING PO + API + GOVERNANCE + CAPACITY REVIEW`

**Change approved by this document:** `NONE`
