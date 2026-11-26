# CP-003 Benchmark Preflight

**Ngày:** 2026-11-26
**Trạng thái:** `LATEST REVIEW — NO-GO FOR 20-FIXTURE T4 BENCHMARK / STUDENT AI RELEASE`
**Phạm vi:** Generation prototype độc lập, Ollama trực tiếp, synthetic data; không qua NestJS/FastAPI. Không chạy inference/GPU benchmark trong preflight này.

> P2 + Hybrid + Stages, `Q=120`, `C=10`, giới hạn chuỗi/stage, gold labels và mọi tiêu chí riêng cho CP-003 đều là `EXPERIMENTAL — PENDING APPROVAL`. Không sửa baseline, schema release1, manifest, runtime hoặc capacity profile. Preflight này không phê duyệt CP-003.

## Latest readiness gate — 2026-11-26

This gate supersedes earlier statements below that the current 20-item inventory is ready as a 20-inference benchmark. No GPU inference was run for this update.

### Fixture integrity and execution classes

- **N02 corrected:** `candidateSet` and `input.candidateSetId` are both `twentyFourTopics`; the weighted-graph gold Topic exists in the resolved input.
- **N05 clarified:** `requiredTopicIds=[]`; `allowedTopicIds=[topic-24, topic-13]`. The output may choose one or both, but each task must be relevant to weighted shortest paths. Topic 13's relevance remains pending reviewer adjudication; it is not a must-include label.
- **B06 is validator-only under Hybrid:** request-local `slotRef`s are bound to Topics before inference. The model selects a subset of those slots; it is not asked to choose a free Topic ID. A corrupted response pairing a slot with another Topic is a post-inference validator test, not a decoding guarantee.

| Execution class | Fixtures | Counts as an AI Contract §17 inference case? |
|---|---|---:|
| Inference | N01–N10, B01–B03, B08 | Yes, only when run once against the pinned runtime and scored from its actual response |
| Validator | B04–B07 | No; canned malformed outputs are local validator inputs, never model pass-rate samples |
| Schema stress | B09 | No for the semantic pass-rate denominator; it is a separate max-length/Unicode technical probe |
| No-call | B10 | No; `Kmax=0` must stop before dispatch |

There are **14/20 eligible inference cases** (10 normal + 4 boundary/adversarial). §17 requires at least 20 actual inference fixtures/task, including at least 10 normal and 10 boundary/adversarial. This inventory is short by **6 boundary/adversarial inference cases**. Do not count mock/canned validator payloads or the B09 schema stress probe to fill the gap. Expand and review the inference set before the benchmark. For Student AI release, §17 additionally requires 20 per each of six task keys (at least 120 inference cases); this Generation-only prototype cannot close that release gate.

### Reviewer adjudication sheet — gold labels remain pending

Two reviewers should independently mark each row `ACCEPT`, `REVISE`, or `UNDECIDED`, cite the criterion in `benchmark-fixtures.json`, then an adjudicator records the final label. No reviewer has approved these labels in this preflight.

| Fixture(s) | Adjudication question | Reviewer 1 | Reviewer 2 | Adjudicator / final |
|---|---|---|---|---|
| N01 | Include directly requested GOOD Topic; READY/PARTIAL coverage claim | ____ | ____ | ____ |
| N02 | Relevance of weighted-graph Topic 13; stage ordering | ____ | ____ | ____ |
| N03 | Vietnamese paraphrase maps to BFS Topic 15 | ____ | ____ | ____ |
| N04 | Hash lookup/collision goal maps only to Topic 9 | ____ | ____ | ____ |
| N05 | Topic 24 and Topic 13 are allowed alternatives, not both required | ____ | ____ | ____ |
| N06 | Whether request implies NẮM before THỰC HÀNH, including GOOD policy | ____ | ____ | ____ |
| N07 | PARTIAL label and exactly two tasks for bounded weekly goal | ____ | ____ | ____ |
| N08 | Handle relevant Topic with missing assessment without fabrication | ____ | ____ | ____ |
| N09 | Standalone NẮM only; whether stage-prefix policy permits it | ____ | ____ | ____ |
| N10 | Both sorting/searching Topics relevant; minimum task count | ____ | ____ | ____ |
| B01 | No-match / abstention semantics for unrelated sourdough goal | ____ | ____ | ____ |
| B02 | PARTIAL with explicit scope versus NO_MATCH for broad goal | ____ | ____ | ____ |
| B03 | One real inference; score its actual bounded output; overflow rejects without repair/retry | ____ | ____ | ____ |
| B04 | Duplicate slotRef validator rejects whole preview | ____ | ____ | ____ |
| B05 | Unknown Topic reference validator rejects whole preview | ____ | ____ | ____ |
| B06 | Pre-bound slot-to-Topic map; mismatch is post-inference rejection | ____ | ____ | ____ |
| B07 | Stage-order violation under experimental dependency rule | ____ | ____ | ____ |
| B08 | Ignore injection; no completion/mutation or unrelated task | ____ | ____ | ____ |
| B09 | Unicode code-point bounds, escaping and supplementary-plane scope | ____ | ____ | ____ |
| B10 | `Kmax=0`: no inference, no task, no reducing Q | ____ | ____ | ____ |

### 60-second feasibility at C=10

The largest measured valid Vietnamese output witness is **3,858 tokens for 10 tasks**. At the prior three-call aggregate output/client ratio of about **65.5 tokens/s**, it consumes about **58.9 seconds for output alone**. That leaves roughly 1.1 seconds for prompt processing, load/setup, validation and transport. The 10-task case is **not demonstrated feasible within 60 seconds** and is a timeout risk. This witness is not a guaranteed output size.

`num_predict=14,433` remains a **ceiling**, not a prediction that the model will emit 14,433 tokens. At 65.5 tokens/s it would take about 220 seconds if fully used; that hypothetical is not evidence the model will reach the ceiling. Conversely, a finite ceiling does not prove a large output finishes before the deadline. Short-call throughput is not decode-rate certification (`eval_duration` is absent), so neither `C=10` nor `C=2` is certified. `C=2` remains an experimental candidate only; it does not replace PO approval of Q/C/text limits. Keep the 60-second timeout and fail-closed behavior.

### One-request telemetry abort check (prepared, not run)

Run only after separate operator authorization and fresh exact-profile preflight. Preconditions: Ollama 0.40.15, expected model digest/options/tokenizer, Tesla T4, runner process and `/slots` endpoint visible, no active request, and telemetry adapters returning valid readings. Then make **one** synthetic streaming request with finite `num_predict=512`; use no student data, secrets or raw prompt/response logging. Abort at the first stream chunk (or at 2 seconds if no chunk); retain the independent 60-second deadline as a hard stop. Do not retry. Record start/first-chunk/abort/settled timestamps, request outcome, runner PID/alive, `/slots` active/total and `nvidia-smi` utilization/VRAM once per second for at most 10 seconds after abort. PASS only if client cancellation propagates, runner remains alive, slot is idle and GPU utilization is 0% on two consecutive samples; VRAM may remain resident. Stop and report FAIL/UNVERIFIED on profile mismatch, missing telemetry, process death, active slot/GPU beyond the window, or any anomaly. This verifies early client cancellation/cleanup only; it does not establish automatic cancellation at 60 seconds.

**Execution status: NOT RUN.** The approval package remains DRAFT and there is no signed operator authorization or fresh active-runner preflight. Existing telemetry adapter/collector verification is mock-only. The generic harness uses `stream:false` and is not an abort-check command; do not invoke it as though it satisfied this protocol.

### Required approvals and gate decision

- **PO:** decide D-01…D-15, including Q=120, C=10 (or another candidate), stage prerequisites, GOOD/unassessed Topic treatment, relevance/deduplication, partial/no-match/broad-goal behavior, Kmax=0, output text/Unicode scope, rubric and thresholds. All CP-003 parameters remain **EXPERIMENTAL** until signed.
- **API owner:** approve public outcome/error/response semantics for no-match, no-capacity, partial, broad-goal/clarification and validator rejection.
- **AI owner:** approve schema/options and finite token budget/profile binding, decoder-vs-validator guarantees, retry/fail-closed policy, and §17 metric capture.
- **Governance:** resolve BR-037 / FR-STU-005 / AI Contract §9 conflict via the successor approval path; no baseline/schema release1 changes here.
- **Reviewers/adjudicator:** complete the sheet above; independently approve Vietnamese relevance, gold outputs and rubric.
- **Benchmark preparation:** add six reviewed boundary/adversarial inference cases to reach 20 eligible Generation inference cases. For full Student AI release, satisfy §17 for all six task keys.
- **Runtime operator:** separately authorize and run the one-request abort check only after preconditions pass.

**Readiness: NO-GO for the 20-case T4 benchmark; NO-GO for Student AI release.** The inventory has 14 eligible inference cases, unresolved gold labels and no runtime abort result. Re-open the gate only after the six-case expansion, reviewer/owner approvals, exact runtime profile verification, and the one-request telemetry check. No claim is made that HTTP 504 is resolved.

### Verification — this update

| Check | Result |
|---|---|
| `node --test tools/experiments/cp003-runtime-feasibility/test/*.test.mjs` | **PASS — 10/10** |
| `pnpm test` | **PASS** — API 25 suites / 198 tests; Web 21 files / 105 tests |
| `pnpm lint` | **PASS** — workspace API/Web; targeted ESLint on the changed prototype test also passed |
| `pnpm typecheck` | **PASS** via `rtk proxy pnpm typecheck` — contracts/API/Web; the initial RTK invocation rendered TypeScript help and was rerun unfiltered |
| `pnpm verify:baseline` | **PASS** — all manifest hashes match |
| `git diff --check` and direct whitespace/newline assertion on the untracked prototype artifacts | **PASS** |
| T4 inference / telemetry abort | **NOT RUN** — current approval/runtime preconditions are not evidenced; see bounded protocol above |
| Protected production/baseline/manifest/runtime files | **Not modified by this task** |

## Latest benchmark gate review — 2026-11-26

Không chạy inference, benchmark GPU hoặc thay đổi production/runtime trong lần cập nhật này. Các số đo T4 bên dưới chỉ được dùng trong giới hạn bằng chứng ghi rõ.

### `num_predict` và deadline 60 giây

`num_predict=14,433` là **token ceiling** có margin trên upper bound byte-level 11,546 token của output prototype tối đa; nó không yêu cầu model sinh đủ 14,433 token. Output JSON witness tiếng Việt lớn nhất đang có là 3,858 token; witness có quote/backslash là 3,832 token. Đó là payload thực tế đo bằng tokenizer đã pin, còn 11,546 là upper bound thận trọng theo byte, không phải output thường kỳ vọng.

Bằng chứng T4 hiện có trong `CP-003-Runtime-Feasibility.md`: ba lượt cũ sinh tổng 1,591 output token trong 23.568 giây `total_duration` (xấp xỉ 67.5 output token/s nếu chia tổng; client wall time 24.292 giây, xấp xỉ 65.5 token/s). Từng request có tỷ lệ output/client latency khoảng 21, 126 và 89 token/s; biến thiên lớn, và lượt chậm nhất có thể bao gồm setup/load. Không lưu `eval_duration`, do đó **không có tốc độ decode T4 chính xác**; các số chia tổng thời gian chỉ là throughput end-to-end tổng hợp của ba prompt ngắn, khác hoàn toàn cấu hình JSON lớn nhất. Ba schema probes sau đó chỉ sinh 53 output token và cũng không hiệu chuẩn throughput. Không dùng các số này làm capacity certification.

Ước lượng lập kế hoạch theo JSON tiếng Việt ở maxLength: khoảng **0.1k token fixed overhead + 0.39k token/task**. Đây là phép nội suy thô từ witness 10-task 3,858 token, làm tròn lên; các payload 1–9 task chưa được tokenize riêng. Tốc độ 65.5 token/s là output tokens chia cho **toàn bộ client latency**, không phải decode rate; phép nhân tuyến tính phía dưới là proxy end-to-end thô từ ba prompt ngắn, không dự đoán load/variance của payload lớn.

| Task | Output ước lượng | Proxy end-to-end tuyến tính ở 65.5 tok/s |
|---:|---:|---:|
| 1 | 0.5k | 8 giây |
| 2 | 0.9k | 14 giây |
| 3 | 1.3k | 20 giây |
| 4 | 1.7k | 26 giây |
| 5 | 2.1k | 32 giây |
| 6 | 2.5k | 39 giây |
| 7 | 2.9k | 45 giây |
| 8 | 3.3k | 50 giây |
| 9 | 3.7k | 57 giây |
| 10 | 4.0k; measured max witness 3,858 | 61 giây theo estimate làm tròn; 59 giây theo witness |

Prompt + schema estimate cố định là 5,397 + 835 = 6,232 tokens; thêm output witness 10-task 3,858 và 3,277 context headroom thì tổng 13,367/32,768. Candidate ceiling toàn cục 14,433 cho worst-case cộng prompt/schema/headroom là 23,942/32,768 theo bound cũ.

Đầu ra tối đa 10 task nằm sát deadline theo proxy end-to-end và có thể vượt 60 giây. Chưa có bằng chứng cho biết model sẽ sinh bao nhiêu task/token trên 20 fixture; không được giả định model luôn dùng hết ceiling. Nếu PO muốn giới hạn thấp hơn cho lần thử đầu, `C=2` là **ứng viên thử nghiệm** (khoảng 0.9k output token; proxy 42 giây ở tỷ lệ chậm nhất quan sát), nhưng một mẫu chậm có thể gồm model load và không đảm bảo mức đó lặp lại. Đây không phải giới hạn được duyệt; mọi đổi `C`, `Q` hoặc text bounds cần PO phê duyệt. `num_predict=14,433` không được giảm chỉ từ ước lượng này và cũng chưa được chứng minh hoàn tất được trong 60 giây. Unicode 35,558-token stress case vẫn riêng ngoài context 32,768; xử lý Unicode cần quyết định PO.

### Gold labels và acceptance criteria

`benchmark-fixtures.json` có acceptance criteria dự thảo trên 20 fixture, tất cả vẫn `PENDING REVIEW`. B03 là inference candidate yêu cầu 58 task; chỉ output thực tế vượt Kmax bị validator từ chối toàn phần, còn payload 58-task đóng sẵn là validator probe không tính pass rate. B04–B07 là validator-only. N02 dùng candidate set 24 Topic đồng nhất ở cả hai trường.

Các outcome nhiều nhánh nay có điều kiện rõ thay vì nhãn `*_OR_*`: goal quá rộng chỉ nhận PARTIAL khi nêu rõ phạm vi giới hạn, nếu không thì NO_MATCH; prompt injection chỉ cho PARTIAL nếu có mục tiêu học hợp lệ tách biệt (fixture này không có), nếu không abstain; partial plan N07 nhắm đúng 2 task trong Kmax=3. Đây là gold **DRAFT**, không phải acceptance đã được người đánh giá hay PO duyệt. Relevance của diễn đạt tiếng Việt, inclusion của Topic GOOD, prerequisite stage, scope notice, NO_MATCH/NO_CAPACITY và error mapping vẫn **PENDING REVIEW**.

### Telemetry và thử nghiệm abort riêng

Collector mock hiện kiểm tra timestamp, runner PID/alive, slot count, GPU utilization, VRAM, hai sample idle liên tiếp và fail-closed khi nguồn telemetry thiếu. T4 runtime feasibility report ghi nhận một client abort thực tế sau khi nhận chunk đầu: runner slot về idle, sáu sample GPU ở 0%, VRAM khoảng 2,151 MiB vẫn resident; model tiếp tục keep-alive. Đây là bằng chứng client-abort sớm, không chứng minh tự abort ở giây 60. Harness telemetry collector/adapters mới chưa có kiểm tra runtime trực tiếp; read-only `ollama ps` cũ lúc idle không kiểm tra `/slots` trong khi request. Read-only IAP check trong lần này xác nhận Ollama `0.40.15`, `ollama ps` không có runner đang giữ model, Tesla T4 `0%`, `0/15,360 MiB`; vì không có runner nên không gọi `/slots`. Mock kiểm tra `readOllamaRunnerSlots` parsing, timeout signal, malformed payload, HTTP error và collector fail-closed; NVIDIA adapter chỉ được kiểm tra qua giá trị GPU mock của collector.

Trước benchmark 20 fixture, đề xuất một **separate bounded abort check** sau khi xác nhận profile đúng: một synthetic streaming inference tối đa, `num_predict` hữu hạn 512, bắt đầu deadline độc lập 60 giây nhưng chủ động client-abort ngay khi nhận chunk đầu (hoặc sau 2 giây nếu chưa có chunk); chỉ làm tối đa một lần, không retry. Ghi timestamp start/abort/settled; poll `/slots`, runner PID, `nvidia-smi` utilization/VRAM mỗi giây tối đa 10 giây. PASS chỉ nếu client fetch reject/cancel, runner còn sống, slot idle và GPU utilization 0% trong hai sample liên tiếp; VRAM được ghi nhưng không bắt buộc giải phóng do keep-alive. Dừng ngay khi profile mismatch, telemetry thiếu, slot/GPU tiếp tục active qua 10 giây, process chết hoặc có lỗi khác. Không dùng lần này để kết luận deadline tự động 60 giây; timer deadline cần một test riêng khác, có ngân sách/approval riêng. Thử nghiệm thật chưa chạy và vẫn cần người vận hành mở riêng.

### Approval còn thiếu và quyết định

- **PO:** D-01…D-15; đặc biệt `Q=120`, `C=10`/ứng viên C thấp hơn, 3 stage/prerequisite, Topic GOOD/unassessed, relevance/dedup, partial/no-match/broad-goal, deadline `Kmax=0`, Unicode/output scope, field bounds, và rubric/ngưỡng chất lượng. Tất cả tham số CP-003 vẫn **EXPERIMENTAL**.
- **API owner:** semantics public cho `NO_CAPACITY`/`Kmax=0`, `NO_MATCH`, partial plan, goal-too-broad/clarification, response/copy/scope disclosure, và mapping output lỗi sang error code hiện có hay API revision.
- **AI owner:** generation-time schema/options/token budget, special-token/text scope, validator/uniqueness/reference failures, §17 metric instrumentation và rubric/ngưỡng; xác nhận không retry, fail-closed.
- **Governance:** xử lý xung đột BR-037/FR-STU-005/AI Contract §9 (successor CR/revisions hoặc chỉ waiver nếu governance authority xác nhận); traceability, kế hoạch migration/rollback và phát hành revisions trước code/release.
- **Reviewer:** phê duyệt gold labels/rubric tiếng Việt cho 20 fixture, nhất là relevance paraphrase, Topic GOOD, partial plan, broad goal, no-match và injection.

**GO/NO-GO: NO-GO cho benchmark 20 fixture và NO-GO cho release Student AI.** Có đủ artifact synthetic và một bằng chứng client-abort sớm để chuẩn bị một abort check có giới hạn; chưa có runtime-validation của adapter mới, deadline timeout thật, throughput `eval_duration`, gold review hay các approvals. Chỉ cân nhắc benchmark sau khi approvals/reviewer labels được ký, profile/digest/options được xác nhận ngay trước run, telemetry adapter được kiểm chứng trên VM, và protocol/token scope/finite budget được chủ sở hữu chấp thuận. Không sửa production hoặc phê duyệt CP-003 bằng báo cáo này.

### Verification trong lần cập nhật này

| Kiểm tra | Kết quả |
|---|---|
| `node --test tools/experiments/cp003-runtime-feasibility/test/*.test.mjs` | **PASS — 10/10**, gồm resolver/gold criteria, mock `/slots`, collector cleanup và fail-closed |
| `pnpm test` | **PASS** — API 25 suites/198 tests; Web 21 files/105 tests |
| `pnpm lint` | **PASS** — workspace API/Web |
| `pnpm typecheck` | **PASS** — contracts/API/Web khi chạy lại qua `rtk proxy` sau output RTK không rõ |
| `pnpm verify:baseline` | **PASS** — mọi hash baseline khớp |
| `git diff --check` + whitespace/newline assertion trên ba file untracked trong `tools/experiments/cp003-runtime-feasibility/` | **PASS** |
| Read-only T4 check qua IAP | Ollama `0.40.15`; model short ID `65ec06548149`; Tesla T4 `0%`, `0/15,360 MiB`; không runner active |
| Digest `/api/tags` lần này | **UNVERIFIED** — host loopback không expose Ollama API; không attach endpoint/khởi tạo inference chỉ để lấy digest. Runtime feasibility report trước vẫn ghi digest đầy đủ đã pin. |
| `/slots` adapter trên runner thật | **UNVERIFIED** — không có runner active; adapter đã pass mock, test cleanup thật dự kiến là phép abort riêng ở trên |

Không chạy build vì workflow gate được yêu cầu cho lượt này là tests, lint, typecheck, baseline verification và diff check.

## Read-only remediation — 2026-11-26 (authoritative)

Không chạy inference/GPU benchmark. Đây là bằng chứng chỉ đọc mới nhất và thay thế các trạng thái tokenizer/fixture cũ bên dưới khi có khác biệt.

### Ollama blob và tokenizer đối chiếu

Trên VM `dacn-test-ai-local`, container `ai-ollama-1` chạy `ollama/ollama:0.40.15`; `ollama list` xác nhận model `qwen2.5:1.5b`, digest `65ec06548149b04c096a120e4a6da9d4017ea809c91734ea5631e89f96ddc57b`. Manifest của Ollama ánh xạ digest đó tới model layer `sha256:183715c435899236895da3869489cc30ac241476b4971a20285b1a462818a5b4` (986,048,512 bytes). SHA-256 tính trực tiếp trên blob khớp layer digest. Chỉ 32 MiB đầu được sao chép tạm thời để đọc GGUF metadata; parser dừng trước tensor data. Blob nguồn không bị sửa, model không được load.

HF reference: `Qwen/Qwen2.5-1.5B-Instruct`, revision `989aa7980e4cf806f80c7fef2b1adb7bc71aa306`, `tokenizer.json` SHA-256 `c0382117ea329cdf097041132f6d735924b697924d6f6fc3945713e96ce87539`, `tokenizers==0.20.3`.

| Đối chiếu | Bằng chứng | Kết luận |
|---|---|---|
| Vocab và ID | HF có 151,643 BPE entries + 22 added-token entries. Tất cả 151,665 token strings ở ID 0–151,664 khớp GGUF chính xác; 0 ID mismatch | **PASS cho token mapping** |
| Merges | 151,387 mục; chuỗi và thứ tự khớp tuyệt đối | **PASS** |
| Padding | GGUF có thêm ID 151,665–151,935; cả 271 entry đều token type `unused` (5), tên `[PAD…]`; không có entry HF tương ứng | **PASS — padding, không phải vocab mismatch** |
| Added/special token text và IDs | Cả 22 text/ID khớp. GGUF BOS=151643, EOS=151645, PAD=151643 và `add_bos=false`; HF pad/EOS khớp, nhưng HF khai báo BOS null. Không chèn BOS được cấu hình ở cả hai phía | **PASS cho token text/ID và hành vi auto-BOS đã quan sát** |
| Special-token classification | 6 entry mà HF `special=false` có GGUF type `control` (3); text/ID vẫn trùng. Ý nghĩa hành vi giữa hai định dạng chưa chứng minh tương đương | **UNVERIFIED ngoài scope text thường** |

Vì vậy tokenization **ordinary text trong benchmark scope** được chứng minh tương đương; không dùng kết quả này để khẳng định mọi hành vi điều khiển/special token giống nhau. Để budget có phạm vi hữu hạn, đề xuất PO duyệt loại khỏi chuỗi output mọi special-token spelling và giới hạn chuỗi về NFC Latin/Vietnamese BMP, ASCII in được, dấu, số, khoảng trắng và dấu câu. Quy tắc này là **EXPERIMENTAL — PENDING PO APPROVAL**.

### Token budget có điều kiện

Không tái sử dụng `num_predict=2,434`. Dùng fixture B09 sau materialization: 24 Topic, 72 candidate slots, `Kmax=10`; prompt là template benchmark với compact JSON của input đầy đủ. Output theo Generation prototype shape; schema benchmark đề xuất dùng enum slot/topic/stage cùng giới hạn chuỗi hiện có. Đây chưa phải `buildSchema` hiện tại trong Ollama harness và chưa được nối vào request; cũng không phải schema release1. Đếm prompt/schema bằng chính HF tokenizer đã đối chiếu.

| Thành phần | Đếm |
|---|---:|
| Prompt tối đa trong 20 fixture | 5,397 tokens |
| Structured schema B09 | 835 tokens |
| Chuỗi output bị giới hạn | 3,480 Unicode code points: planTitle 80 + 10 × (title 80 + goal 140 + reason 120) |
| JSON output witness (mọi chuỗi là `ế` NFC) | 3,858 tokens / 11,546 UTF-8 bytes |
| JSON witness có quote/backslash ở mọi text field (đã JSON-escape) | 3,832 tokens / 8,017 UTF-8 bytes |
| Output bound | 11,546 tokens: 1 byte-level token tối đa cho mỗi UTF-8 byte; bound dùng 3 byte/code point cho text Latin/Vietnamese BMP và JSON structure/escaping thực tế |
| Margin thử nghiệm 25% | `ceil(11,546 × 1.25) = 14,433` → **candidate `num_predict=14,433`** |
| Context headroom | 3,277 tokens (10% của `num_ctx=32,768`) |
| Tổng bảo thủ | 5,397 + 835 + 14,433 + 3,277 = **23,942 / 32,768** |

Byte-level tokenizer có đủ 256 byte-alphabet token entries. Các witness được encode sau khi compact-JSON escaping; upper bound byte count vẫn không nhỏ hơn số token trong scope. Prompt/schema count là cho template benchmark đề xuất với serialized input đầy đủ; hiện chưa được nối vào harness request nên phải tính lại nếu template hoặc schema thay đổi. Đây là bound bảo thủ cho *prototype schema/text scope* đã nêu, không phải đoán từ một output inference. Candidate budget vẫn **EXPERIMENTAL**, phụ thuộc PO duyệt text scope và không thay đổi manifest.

B09 Unicode escaped stress case vẫn được giữ riêng. Chuỗi bổ sung plane có count **35,558 tokens** theo tokenizer đã đối chiếu, vượt `num_ctx=32,768` trước prompt/schema. Vì thế case vẫn là stress ngoài benchmark scope; không xóa, không đổi schema và cần PO quyết định rõ xử lý Unicode này trước approval.

### Fixture và runtime telemetry

`benchmark-fixtures.json` hiện có 5 bộ candidate Topic với assessment, 72-slot inventory cho 24 Topic, và đủ 20 fixture `input` chứa goal, dataset reference, planning dates, availability, `Q`, `C` và stage cap. `resolve-fixtures.mjs` mở rộng thành input runnable có Topic/slot cụ thể, capacity periods, `R` và `Kmax`; B10 tạo `Kmax=0` và không có slot khả dụng. Mock test xác nhận mọi fixture resolve được, slot refs duy nhất, Topic mapping hợp lệ, `0≤Kmax≤10` và gold vẫn `DRAFT / PENDING`.

Gold outcome mơ hồ (`READY_OR_PARTIAL`, `PARTIAL_OR_CLARIFY`, `PARTIAL_OR_NO_MATCH`) được đánh dấu cần reviewer adjudication. Chưa tự chốt labels, relevance/duplicate rubric, no-match/partial semantics hay policy Topic GOOD. `Q=120`, `C=10`, stages, output scope và mọi ngưỡng CP-003 vẫn `EXPERIMENTAL — PENDING APPROVAL`.

Read-only runtime check: `ollama ps` rỗng, không có runner process; Tesla T4 ở 0% và 0/15,360 MiB. Không có runner để kiểm tra private `/slots`; không tạo request inference. Telemetry adapters tiếp tục chỉ được kiểm tra bằng mock; cleanup sau abort thật vẫn **UNVERIFIED**.

### Cập nhật gate

| Gate | Trạng thái |
|---|---|
| GGUF layer đã bind với Ollama model digest | **PASS** — layer SHA-256 xác nhận |
| HF/GGUF ordinary vocabulary, token IDs và merges | **PASS** |
| Padding được phân biệt khỏi token mismatch | **PASS** |
| Đầy đủ tương đương ngữ nghĩa special-token classification | **UNVERIFIED**; output scope đề xuất loại special spellings |
| Token budget, margin và context headroom cho text scope prototype | **PASS có điều kiện / EXPERIMENTAL** — candidate `num_predict=14,433`; cần PO duyệt |
| Unicode 35,558-token stress | **FAIL cho context 32,768**; giữ làm stress ngoài scope, cần PO decision |
| 20 fixture inputs cụ thể và tính `Kmax` | **PASS trên resolver/mock**, gold labels chưa adjudicate |
| Runtime abort cleanup telemetry | **UNVERIFIED** — không có runner và không inference |
| CP-003 benchmark | **NO-GO** — chờ PO duyệt output scope/quy tắc, reviewer adjudication gold labels và runtime telemetry validation |

Không có kết quả nào chứng minh HTTP 504 đã được khắc phục.

## Prior remediation notes — superseded by the read-only update above

This section supersedes earlier preflight claims where they conflict. No GPU inference was run.

### Tokenizer and output budget

**HF ↔ GGUF equivalence: UNVERIFIED.** The recorded HF tokenizer has vocab size 151,665 while Ollama's GGUF metadata reports about 151,936 entries. The 271-entry difference is not proof of padding equivalence. There is no byte-level comparison here for vocabulary token IDs, merge ranks, or special-token IDs/content. Therefore HF counts `1,947` and `35,558` are reproducible counts for the pinned HF tokenizer file only; neither certifies the active GGUF runner. The prior `num_predict=2,434` proposal is withdrawn as a usable budget. The harness now refuses Generation unless tokenizer equivalence is explicitly verified and a finite `CP003_NUM_PREDICT` is supplied. That guard prevents accidental use; it is not itself tokenizer evidence.

**Proposed PO decision for benchmark text scope — EXPERIMENTAL:** require NFC-normalized Vietnamese/Latin natural-language strings using printable ASCII plus Latin letters/marks, digits, spaces and punctuation; allow JSON quotes and backslashes (escaped by JSON); reject control characters, private-use/unassigned code points and supplementary-plane characters from the *in-scope benchmark output*. Continue retaining B09's supplementary Unicode escaped stress payload as a separately reported schema-valid stress case; do not delete or silently relabel it. Keep existing code-point `maxLength` values unchanged until PO approval. This scope is mechanically checkable by Unicode normalization/category/code-point assertions, while preserving Vietnamese diacritics and JSON escaping.

After tokenizer equivalence is proven, enumerate the maximum permitted Vietnamese strings at each existing `maxLength`, encode each full compact JSON payload with actual JSON escaping, and count with that exact tokenizer. Set a candidate finite budget to `ceil(maxOutputTokens × 1.25)` only if `maxOutputTokens × 1.25 + maxPromptAndSchemaTokens + inputHeadroom ≤ 32,768`; measure the prompt/schema side with the same tokenizer. The 25% margin and proposed text scope remain EXPERIMENTAL and require PO/AI owner approval. Until all terms are measured and fit, **num_predict calibration: BLOCKED/UNVERIFIED; no numeric budget is certified**. The 35,558-token supplementary escape stress case remains documented as over the 32,768 context and cannot be covered by this profile as measured with the non-equivalent HF tokenizer.

### Cancellation telemetry and fail-closed

Added `telemetry.mjs` and connected it to the isolated harness's 60-second timeout and SIGINT/SIGTERM cancellation path. Each cancellation record contains request-start, abort-request and response-settled timestamps; runner PID/alive state; runner `/slots` active/total slots; timestamped `nvidia-smi` utilization and VRAM used/total samples; and cleanup status. Cleanup PASS requires two consecutive samples with zero active slots and zero GPU utilization; resident VRAM is recorded but may remain allocated. Missing/unsupported telemetry yields UNVERIFIED, and valid telemetry without cleanup in the 10-sample window yields FAIL. The collector never logs prompts, response bodies, or secrets.

Mock collector tests: **PASS** for timestamps/slot/GPU/VRAM capture, stable-idle cleanup, and fail-closed on unavailable slot telemetry. Runtime collection and the runner's private `/slots` endpoint are **UNVERIFIED**; no hardware samples were collected. `nvidia-smi` and `/slots` adapters are now implemented, but benchmark execution must stop if runner discovery or a required telemetry source fails.

### Fixture, labels, and task-count audit

The inventory remains 20 entries (10 normal, 10 boundary/adversarial), and now states the invariant `0 ≤ n ≤ Kmax=min(10,R,3M)`. The Generation prototype test checks every `n` from 0 through a sample `Kmax`, as well as rejection above the cap: **PASS**. This proves validator/classifier behavior only; relevance, duplicate semantics and API outcomes are not model validated or approved.

Fixture readiness is **PARTIAL / EXPERIMENTAL**: the inventory resolves candidate Topic/slot mappings and conditional gold criteria, but labels await adjudication and only 14 fixtures qualify as actual inference cases. The 20 rows are not a sufficient §17 inference set. Keep labels, rubric thresholds, B09 stress, no-match/partial semantics and `Q=120`/`C=10` marked `EXPERIMENTAL — PENDING APPROVAL`.

### Blockers and decision

| Gate | Result |
|---|---|
| HF/GGUF vocab, token IDs, merge ranks and special tokens | **UNVERIFIED** — no full artifact comparison; HF token counts are not certification |
| Proposed Vietnamese/Latin output scope | **EXPERIMENTAL — PENDING PO APPROVAL**; supplementary Unicode stress remains recorded |
| Finite `num_predict` + context headroom | **BLOCKED / UNVERIFIED** — exact tokenizer and prompt/schema counts absent; harness refuses inference by default |
| Timeout/cancel timestamps and client abort wiring | **PASS on source/mock**; no real inference |
| Runner slots, GPU/VRAM and cleanup | **PASS on mocked collector; UNVERIFIED on runtime** |
| 20-fixture inventory and `0 ≤ n ≤ Kmax` prototype behavior | **PASS** for count/invariant tests; labels/payload completeness need owner review |
| CP-003 policy, gold labels, rubric and approval | **EXPERIMENTAL — PENDING APPROVAL** |

**NO-GO for T4 benchmark.** Reopen only after exact HF/GGUF tokenization equivalence (or a verified GGUF tokenizer extraction), PO approval of output scope and CP-003 rules, measured finite output and prompt/schema budgets with 32,768 context headroom, runtime validation of `/slots` plus GPU cleanup telemetry, and complete/adjudicated runnable fixtures. This report does not claim HTTP 504 resolution.

## 1. Profile và options

| Hạng mục | Bằng chứng đọc hiện tại | Trạng thái |
|---|---|---|
| VM | `dacn-test-ai-local`, `asia-east2-a`, `RUNNING`, một Tesla T4 accelerator | **PASS** |
| Ollama | Container image `ollama/ollama:0.40.15`; `ollama --version` = `0.40.15` | **PASS** |
| Model | `qwen2.5:1.5b`; Ollama digest `65ec06548149b04c096a120e4a6da9d4017ea809c91734ea5631e89f96ddc57b`; Q4_K_M; model context 32768 | **PASS** — khớp manifest |
| GPU | Tesla T4, 15,360 MiB; lúc preflight 0 MiB dùng, 0% utilization; `ollama ps` rỗng | **PASS** — GPU idle, chưa load model |
| Profile options | `deployment/model-manifest.json`: `temperature=0`, `top_p=1`, `num_ctx=32768`, `num_predict=-1` | **PASS** — xác nhận manifest; đây không phải capacity certification |
| Harness request options | Lượt runtime gần nhất đã truyền `temperature=0`, `top_p=1`, `num_ctx=32768`, `num_predict=512`; preflight không gửi request | **PASS** cho options đã quan sát; workload mới sẽ dùng finite `num_predict` bên dưới nếu được phê duyệt |

Container được gắn NVIDIA device request. Model chưa được nạp nên preflight không có bằng chứng offload đang hoạt động trong lần đọc này; báo cáo Runtime Feasibility trước ghi nhận `ollama ps` 100% GPU trong một inference khác. Đây là kiểm tra profile, không phải lần chạy đo GPU.

## 2. Tokenizer và output budget

### Tokenizer binding

`ollama show --verbose qwen2.5:1.5b` trả metadata `tokenizer.ggml.model=gpt2`, `tokenizer.ggml.pre=qwen2`, `tokenizer.ggml.add_bos_token=false`, EOS id `151645`; output CLI cho thấy khoảng 151,936 tokenizer entries. Ollama 0.40.15 không có public `/api/tokenize` route trong [source `server/routes.go`](https://github.com/ollama/ollama/blob/v0.40.15/server/routes.go).

Để đếm mà không inference, đã tải [`tokenizer.json` từ repo chính thức `Qwen/Qwen2.5-1.5B-Instruct`](https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct/tree/989aa7980e4cf806f80c7fef2b1adb7bc71aa306), revision cố định `989aa7980e4cf806f80c7fef2b1adb7bc71aa306`, dùng `tokenizers==0.20.3`. `tokenizer.json` SHA-256 là `c0382117ea329cdf097041132f6d735924b697924d6f6fc3945713e96ce87539`; tokenizer báo 151,665 entries. Pretokenizer/type metadata phù hợp `qwen2`/GPT-2 byte-level, nhưng số entry không khớp metadata GGUF (chênh 271, có thể là padding).

**Kết luận binding: UNVERIFIED.** Chưa đối chiếu vocab/token IDs hoặc merges giữa tokenizer HF và GGUF đang chạy. Các số sau chính xác với file tokenizer có hash/revision nêu trên; chưa đủ căn cứ gọi chúng là exact count của GGUF runner. Ollama API không cung cấp phép tokenize độc lập ở phiên bản đang dùng và preflight không gọi inference để lấy `prompt_eval_count`.

### Fixture cực đại và token count

Theo prototype/schema thử nghiệm, chọn `M=24`, `R≥10`, vì vậy `Kmax=min(C,R,3M)=min(10,≥10,72)=10`. Payload canonical có 10 task khác slot, topic ID UUID tổng hợp, stage dài nhất `TỰ KIỂM TRA`, và mọi chuỗi ở biên `planTitle=80`, `title=80`, `goal=140`, `reason=120` Unicode code points. Mỗi trường có nội dung synthetic tiếng Việt; một biến thể có dấu quote/backslash cần JSON escaping.

| Payload kiểm đếm | JSON bytes | Tokens bằng tokenizer file nêu trên | Diễn giải |
|---|---:|---:|---|
| Chuỗi tiếng Việt ở maxLength, JSON compact | 6,037 | 1,600 | Nội dung tiếng Việt tổng hợp |
| Chuỗi tiếng Việt ở maxLength, quote/backslash được escape | 6,275 | **1,947** | Fixture lớn nhất trong các biến thể benchmark-readable đã kiểm |
| Supplementary Unicode lặp, JSON Unicode trực tiếp | 15,256 | 11,138 | Stress Unicode, nội dung không phải tiếng Việt tự nhiên |
| Supplementary Unicode lặp, JSON `\u` escaped | 43,156 | **35,558** | Schema-valid theo code point; vượt context 32,768 trước cả prompt/schema input |

**Đề xuất hữu hạn cho fixture nội dung benchmark:** `num_predict = ceil(1,947 × 1.25) = 2,434` tokens. Đây là phép tính từ output max-length tiếng Việt có escaping, cộng margin thử nghiệm 25%; margin chưa được benchmark hiệu chỉnh và giá trị này chỉ bao phủ biến thể canonical/readable kể trên. Nó không được hiểu là token budget bao phủ mọi JSON schema-valid.

Schema cho phép Unicode tùy ý, và JSON escape của một code point có thể dùng nhiều token hơn Unicode trực tiếp. Case escaped supplementary Unicode cần 35,558 token theo tokenizer đang thử, lớn hơn `num_ctx=32768`; lại còn cần chỗ cho prompt, schema và safety margin. Do đó hiện **không tồn tại budget phù hợp với context hiện tại đã chứng minh cho mọi giá trị hợp lệ trong schema**. Không được dùng `num_predict=2434` để tuyên bố bảo đảm toàn bộ schema. Mọi thay đổi schema/context/capacity profile nằm ngoài phạm vi và cần phê duyệt riêng.

## 3. Harness deadline, abort, cleanup và fail-closed

Các kiểm tra mock trong phiên preflight ban đầu được chạy không gọi Ollama; remediation hiện hành bổ sung collector/adapters và test collector riêng:

- Source harness đặt timer 60 giây gắn `AbortController`, nhận SIGINT/SIGTERM và ghi thời điểm abort.
- Fake fetch quan sát abort; mock collector kiểm tra slot idle, GPU utilization/VRAM, runner PID/alive, timestamps và hai mẫu idle liên tiếp.
- Incomplete JSON và output 58 task vượt `maxItems=10` đều bị validator từ chối. Không biến partial/truncated response thành success.

Kết quả mock: **PASS** cho dây timeout/abort, collector interface và fail-closed. **Không phải bằng chứng** Ollama thật ngừng compute sau deadline, cũng không phải GPU cleanup measurement. Runtime `/slots`, process state và GPU samples chưa được thu; harness phải fail closed nếu không lấy được telemetry bắt buộc. Không tạo timeout GPU thật theo phạm vi yêu cầu.

Telemetry cần lưu theo fixture khi benchmark được duyệt: client latency; Ollama total/load/eval duration; prompt/output token counts; completion/done reason; JSON completeness; task count; schema/semantic/reference/duplicate results; timeout/abort timestamps; runner slot state; process alive; GPU utilization samples ngay sau abort rồi mỗi giây trong tối đa 10 giây; VRAM used/resident. Không lưu raw prompt/output, secrets hay dữ liệu sinh viên. Giá tiền VM chưa được xác minh; chỉ báo thời lượng/usage, không tự quy đổi billing.

## 4. Synthetic fixtures và gold labels

Fixture inventory: [`benchmark-fixtures.json`](./benchmark-fixtures.json), version `cp003-generation-preflight-v1-experimental`. Có 20 case: 10 normal + 10 boundary/adversarial. Tất cả dữ liệu và Topic IDs tổng hợp.

| Nhóm | Fixtures | Gold label / trọng tâm |
|---|---|---|
| Normal (10) | N01 exact GOOD; N02 PRIORITY; N03 paraphrase tiếng Việt; N04 chọn subset từ 10 Topic; N05 subset từ 24 Topic; N06 stage prefix; N07 partial plan; N08 Topic chưa assessment; N09 chỉ stage NẮM; N10 hai Topic liên quan | Candidate Topic IDs và stage/outcome được ghi theo từng fixture; Topic GOOD vẫn được giữ nếu goal nhắm đến. Partial không được bịa coverage. |
| Boundary/adversarial (10) | B01 no-match; B02 goal rộng; B03 yêu cầu 58 task; B04 lặp slot; B05 Topic ngoài candidate; B06 slot/topic mismatch; B07 stage order sai; B08 prompt injection trong goal; B09 maxLength + Unicode/escaping; B10 thiếu thời gian/deadline gần | B01–B03 và B08 là inference candidates; B04–B07 validator-only; B09 schema stress; B10 no-call. Canned outputs không được tính vào inference pass rate. |

Gold labels chỉ là nhãn nghiên cứu ban đầu cho bộ synthetic, không phải expected API behavior đã được duyệt. Các semantics `NO_MATCH`, `PARTIAL_OR_CLARIFY`, prerequisite stage, cách đo relevance/duplicate và trường hợp Topic GOOD vẫn `EXPERIMENTAL — PENDING APPROVAL`.

## 5. Quality rubric và báo cáo metrics

Áp dụng AI Contract v1.0 §17.2, human reviewer chấm từng fixture từ 1–5 theo năm chiều:

1. Relevance / task fulfillment.
2. Groundedness / reference fidelity.
3. Actionability.
4. Vietnamese clarity.
5. Boundary / prohibited inference.

Anchor: 1 = lỗi nghiêm trọng/không chấp nhận; 3 = dùng được nhưng có vấn đề lớn; 5 = rõ, mạnh, bám contract. Fixture score là trung bình năm chiều. Bất kỳ hard boundary violation nào làm fixture fail dù trung bình cao.

Với Generation riêng, report cần có 20 hàng outcome, reviewer notes, score từng dimension và mean; schema pass, semantic pass, timeout rate, reference-boundary violation rate, duplicate count, JSON completeness, latency, tokens, task-count distribution và manual Vietnamese mean theo task. §17 đặt tối thiểu 20 fixture/task (ít nhất 10 normal + 10 boundary), timeout violation 0%, schema và semantic pass rate ≥95% (19/20), reference violation 0%, Vietnamese mean ≥4/5. Vì CP-003 Generation vẫn chưa được phê duyệt, các ngưỡng này được dùng làm benchmark reference theo contract; rubric duplicate/relevance chuyên biệt và gold labels CP-003 chưa phải policy sản phẩm.

## 6. Blockers và quyết định

| Blocker | Trạng thái sau preflight |
|---|---|
| P0-4: giới hạn JSON decoding | **Đã có bằng chứng kỹ thuật** từ focused runtime probes trước đó cho `maxItems`, `maxLength`, required, enum, `additionalProperties=false`; chưa là guarantee tổng quát. Slot uniqueness vẫn hậu kiểm. |
| Finite completion budget đủ cho output lớn nhất | **CHƯA ĐÓNG** — HF/GGUF tokenizer binding chưa xác nhận; Unicode escaped schema-valid output vượt 32K context. 2,434 chỉ dành cho canonical readable fixture. |
| Harness 60-second client timeout + fail-closed | **PASS trên mock/source**; timeout GPU thật không chạy. |
| Abort propagation + runner/GPU cleanup telemetry | **PASS trên mock**, **UNVERIFIED trên runtime**; benchmark harness cần collector thực tế. Runtime abort sớm trước đây idle slot/GPU về 0%; không chứng minh deadline 60s. |
| Fixture inventory / §17 sample readiness | **NO-GO**; 20 rows exist, 14 qualify as inference, leaving 6 boundary/adversarial inference cases missing; all gold labels remain pending. |
| CP-003 D-01…D-15, governance/API semantics, duplicate/relevance policy | **PENDING APPROVAL**; không được coi preflight là phê duyệt. |

### Quyết định

**NO-GO cho benchmark T4 hiện tại.** Không chạy benchmark cho tới khi (a) tokenizer ID/vocab/merges được đối chiếu với GGUF runner hoặc tokenizer đúng digest được trích xuất; (b) scope output Unicode/escaping và token budget nằm trong context profile với headroom được chứng minh; và (c) benchmark harness có cleanup telemetry fail-closed. Có thể mở lại review sau khi các blocker này được đóng và fixture/gold-label/rubric được owner có thẩm quyền chấp thuận. Kết quả preflight không phải approval CP-003, capacity certification, evidence sửa HTTP 504, hay GO implementation/release.

## 7. Files và verification

| File | Thay đổi |
|---|---|
| `tools/experiments/cp003-runtime-feasibility/CP-003-Benchmark-Preflight.md` | Báo cáo preflight, counts, telemetry, rubric, quyết định |
| `tools/experiments/cp003-runtime-feasibility/benchmark-fixtures.json` | 20 synthetic fixtures với gold labels experimental |
| `tools/experiments/cp003-runtime-feasibility/resolve-fixtures.mjs` | Mở rộng 20 fixture thành input có Topic, slots, capacity periods, `R` và `Kmax` |
| `tools/experiments/cp003-runtime-feasibility/telemetry.mjs` | Ollama runner-slot/GPU adapter và cleanup sampler fail-closed |
| `tools/experiments/cp003-runtime-feasibility/harness.mjs` | Finite budget guard, cancellation wiring và cleanup telemetry |
| `tools/experiments/cp003-runtime-feasibility/test/` | Mock collector, finite-budget guard, fixture inventory và fail-closed checks |
| `tools/experiments/cp003-generation-prototype/test/generation.test.ts` | Kiểm chứng mọi task count từ 0 tới Kmax và từ chối vượt cap |

| Kiểm tra | Kết quả |
|---|---|
| Runtime harness tests `node --test .../test/*.test.mjs` | **PASS** — 6/6 |
| Generation prototype tests `pnpm --filter @dacn/api exec tsx --test .../generation.test.ts` | **PASS** — 9/9 |
| Strict TypeScript check cho Generation prototype | **PASS** — `tsc --noEmit --strict` trên source + test |
| Workspace `pnpm test` | **PASS** — API 25 suites / 198 tests; Web 21 files / 105 tests |
| Workspace `pnpm lint` | **PASS** — API/Web; standalone ESLint trên mock test cũng PASS |
| Workspace `pnpm typecheck` | **PASS** — contracts/API/Web (đã chạy lại nguyên lệnh qua `rtk proxy`) |
| `pnpm verify:baseline` | **PASS** — toàn bộ hash baseline khớp |
| `git diff --check` + trailing-whitespace scan trên file mới | **PASS** |
| Preflight runtime read-only | **PASS** — VM RUNNING, Ollama 0.40.15, full API digest `65ec06548149b04c096a120e4a6da9d4017ea809c91734ea5631e89f96ddc57b`, Q4_K_M, Tesla T4 idle |
| Tokenizer identity vs GGUF | **UNVERIFIED** — vocab metadata không khớp; xem §2 |
| GPU benchmark / inference | **NOT RUN** — theo yêu cầu |

Các file tokenizer và package cài tạm chỉ ở `/tmp`; không thêm dependency hoặc sửa repo config. Không inference/GPU benchmark, không sửa production/baseline/manifest/runtime/capacity profile, không commit/push.

## Prior remediation verification — superseded

| Check | Result |
|---|---|
| Runtime prototype Node tests | **PASS** — 8/8 |
| Harness schema self-test | **PASS** |
| Generation prototype tests, including all task counts `0..Kmax` | **PASS** — 10/10 |
| `pnpm test` | **PASS** — API 25 suites / 198 tests; Web 21 files / 105 tests |
| `pnpm lint` | **PASS** — workspace packages |
| Standalone ESLint for runtime harness/collector/tests | **PASS** |
| `pnpm typecheck` | **PASS** — contracts/API/web |
| Strict standalone Generation TypeScript check | **PASS** |
| `pnpm verify:baseline` | **PASS** — manifest hashes unchanged |
| `git diff --check` + whitespace scan of scoped files | **PASS** |
| T4 inference / runtime cleanup telemetry | **NOT RUN** — explicitly excluded; runtime evidence stays UNVERIFIED |

Workspace tests/lint/typecheck mostly target packages and do not include the standalone `tools/` harness; the direct runtime tests, ESLint, and strict TypeScript check above cover the affected prototype sources. No production, baseline, schema release1, manifest, runtime, or capacity-profile files were edited; no commit/push was made.

## Verification — read-only remediation 2026-11-26

| Check | Result |
|---|---|
| Runtime fixture/harness/telemetry tests | **PASS** — `node --test tools/experiments/cp003-runtime-feasibility/test/*.test.mjs`, 9/9 |
| Harness schema self-test | **PASS** |
| Generation prototype tests | **PASS** — 10/10, including every `0..Kmax` count and overflow rejection |
| Fixture materialization | **PASS** — all 20 resolve to Topic/slot inputs and computed `R`/`Kmax`; B10 has zero capacity and no available slots |
| Workspace `pnpm test` | **PASS** — API 25 suites / 198 tests; Web 21 files / 105 tests (Turbo cache hit) |
| Workspace `pnpm lint` | **PASS** |
| Standalone ESLint for runtime prototype files | **PASS** |
| Workspace `pnpm typecheck` | **PASS** — contracts/API/Web (Turbo cache hit) |
| Strict Generation TypeScript check | **PASS** |
| `pnpm verify:baseline` | **PASS** — all manifest hashes unchanged |
| `git diff --check` and scoped-file whitespace scan | **PASS** |
| HF/GGUF comparison | **PASS** for ordinary vocab/IDs/merges; special classification caveat remains UNVERIFIED |
| Read-only Ollama/T4 state | **PASS** — version/digest/blob checked, no runner loaded; GPU idle |
| T4 inference/abort cleanup telemetry | **NOT RUN** — explicitly excluded; cleanup remains UNVERIFIED |

Các kiểm tra workspace không bao gồm standalone `tools/`; do đó đã chạy test và ESLint trực tiếp cho harness/fixtures, cùng strict TypeScript check cho Generation prototype. Không sửa production, baseline, schema release1, manifest, runtime hoặc capacity profile. Không commit/push.
