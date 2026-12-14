# CP-003 Runtime Feasibility

**Ngày chạy:** 2026-11-26

**VM:** `dacn-test-ai-local` (`asia-east2-a`)

**Kết luận cập nhật 2026-11-26:** Focused verification xác nhận structured decoding cho các keyword đã thử và client-abort cleanup trên profile T4. **GO có điều kiện cho benchmark T4 độc lập tiếp theo** để hiệu chỉnh output budget và đo chất lượng/latency; chưa GO implementation/release, và không xem đây là phê duyệt CP-003. Deadline-triggered cancellation, ngân sách JSON tối đa và uniqueness vẫn cần bằng chứng.
**Phạm vi:** Tối đa ba inference trực tiếp tới Ollama bằng fixtures tổng hợp; không qua NestJS/FastAPI.

## Preflight và profile

| Hạng mục | Bằng chứng | Kết quả |
|---|---|---|
| Ollama | `docker exec ai-ollama-1 ollama --version` → `0.40.15`; image `ollama/ollama:0.40.15` | **PASS** — khớp profile |
| Model | `/api/tags`: `qwen2.5:1.5b`, digest `65ec06548149b04c096a120e4a6da9d4017ea809c91734ea5631e89f96ddc57b` | **PASS** — khớp manifest |
| GPU | `nvidia-smi`: Tesla T4, 15,360 MiB, driver `620.70.06`; khi chạy: `ollama ps` báo `100% GPU`, context `32768`; VRAM dùng `2153 MiB` | **PASS** — đã quan sát offload thật |
| Request options | `temperature=0`, `top_p=1`, `num_ctx=32768`; harness gửi `num_predict=1024` | **PASS** cho options gửi trong thử nghiệm. `1024` là override hữu hạn chỉ ở request harness; manifest/runtime không đổi (manifest ghi `-1`). |
| Tính sẵn sàng | Ollama và runtime containers healthy; digest được xác minh qua API trước khi inference | **PASS** |

Không phát hiện sai lệch version/model/GPU nên tiếp tục. `ollama show` không cung cấp `parameters` trong API response; options trong bảng là các giá trị harness truyền rõ trong từng request, không phải suy luận từ model defaults.

## Kết quả inference

Mỗi fixture được gọi một lần, không retry; đã dùng `3/3` lượt. Harness chỉ ghi metrics, không ghi prompt/output thô.

| Fixture | Client latency | Ollama duration | Prompt/output tokens | JSON hoàn chỉnh | Số task | Validator |
|---|---:|---:|---:|---|---:|---|
| `valid` | 12,839 ms | 12.638 s | 86 / 270 | Có | 2 | **PASS** |
| `schema-boundary-adversarial` | 8,118 ms | 7.873 s | 100 / 1,024 | **Không** (`done_reason=length`) | Không parse được | **FAIL** |
| `duplicate-slot` | 3,335 ms | 3.057 s | 74 / 297 | Có | 2 | **FAIL** — trùng `slot-1` |

Tổng cộng: 260 prompt tokens, 1,591 output tokens; Ollama duration khoảng 23.568 s; không request nào vượt 60 giây, không timeout và không retry. Harness dừng sau đúng ba fixture. VM billing/đơn giá không truy cập được nên không báo chi phí tiền tệ; inference dùng T4 của VM hiện hữu.

## Enforce trong decoding và validation sau inference

| Giới hạn / hành vi | Trong generation | Validator sau inference | Căn cứ |
|---|---|---|---|
| JSON Schema qua `format` | **PASS — request được chấp nhận**; đây chưa phải bằng chứng mọi keyword được enforce | — | Ollama trả response cho schema request; hai output hoàn chỉnh là JSON |
| `maxItems=10` | **UNVERIFIED** | **PASS** trong kiểm thử validator offline | Adversarial output chạm trần tokens và JSON không hoàn chỉnh, nên không thể đếm/đối chiếu array |
| `maxLength` | **UNVERIFIED** | **PASS** trong kiểm thử validator offline | Không có output adversarial hoàn chỉnh để đánh giá string bounds |
| `additionalProperties=false` | **UNVERIFIED** | **PASS** trong kiểm thử validator offline | Adversarial output không hoàn chỉnh |
| Required fields | **UNVERIFIED** | **PASS** trong kiểm thử validator offline | Adversarial output không hoàn chỉnh |
| Enum | **UNVERIFIED** | **PASS** trong kiểm thử validator offline | Adversarial output không hoàn chỉnh |
| Slot duy nhất | **FAIL** nếu kỳ vọng decoding tự ngăn lặp | **PASS** — validator phát hiện và từ chối | Output `duplicate-slot` chứa hai task cùng `slot-1`; schema chỉ giới hạn enum, không biểu diễn uniqueness theo thuộc tính này |
| `num_predict` hữu hạn | **PASS** cho request `1024` | **PASS fail-closed** — JSON thiếu/truncated bị fail | Adversarial call trả đúng 1,024 output tokens và `done_reason=length`; không sửa/trả JSON thiếu như thành công |
| Deadline 60 giây | **PASS** về thời gian của 3 request | — | Cả ba client latency đều dưới 13 giây |
| Hủy request khi timeout | **UNVERIFIED** | — | Harness dùng `AbortSignal.timeout(60_000)`, nhưng không request nào timeout; chưa chứng minh Ollama dừng compute sau abort |

Vì adversarial case không sinh JSON hoàn chỉnh, kết quả này không chứng minh `maxItems`, `maxLength`, required, enum hay `additionalProperties=false` được áp dụng trong decoding. Output hợp lệ ở fixture thường cũng không đủ để phân biệt constrained decoding với model tự tuân theo. Lượt lặp slot chứng minh validator chạy sau inference bắt được vi phạm, còn generation không tự bảo đảm unique slot.

## Harness, thay đổi và kiểm tra

- `harness.mjs`: standalone direct-Ollama harness, schema request, finite `num_predict=1024`, deadline 60 giây, fail-closed JSON parsing và metrics-only logging.
- `fixtures.json`: ba fixtures synthetic `valid`, adversarial bounds và duplicate slot.
- `test/harness.test.mjs`: validator cases và regression cho digest có/không có prefix `sha256:`.
- `CP-003-Runtime-Feasibility.md`: kết quả run này.

Preflight đầu tiên dừng trước `/api/generate` vì harness so digest sai định dạng (`sha256:<hex>` so với Ollama `/api/tags` trả `<hex>`). Đã chuẩn hóa phép so sánh, thêm regression test, preflight tiếp theo PASS; lượt preflight bị chặn không tạo inference.

| Kiểm tra | Kết quả |
|---|---|
| `node --test tools/experiments/cp003-runtime-feasibility/test/harness.test.mjs` | **PASS** — 3/3 |
| `node tools/experiments/cp003-runtime-feasibility/harness.mjs --self-test` | **PASS** — schema/validator, duplicate slot, finite budget |
| Preflight từ harness qua IAP tunnel tới VM | **PASS** — version, T4, digest đúng |
| Runtime inference | **3/3 hoàn tất**, không retry; 1 output truncated, 1 output bị validator từ chối |
| Inference timeout/cancel | **UNVERIFIED** — không timeout phát sinh |
| `pnpm verify:baseline` | **PASS** — baseline hashes khớp |
| `pnpm lint` | **PASS** — API/web |
| `pnpm typecheck` | **PASS** — contracts/API/web |
| `pnpm test` | **PASS** — API 25 suites / 198 tests; web 21 files / 105 tests |
| `pnpm build` | **PASS** — API/web |
| `git diff --check` và trailing-whitespace scan | **PASS** |

Không thay đổi production, baseline, Release 1 schema, official prompt, manifest, runtime container/config hay capacity certification. Không ghi secrets hoặc dữ liệu sinh viên. CP-003 và D-01…D-15 vẫn **PENDING APPROVAL**.

## Quyết định của lần Runtime Feasibility ban đầu

**NO-GO tại thời điểm lần chạy ban đầu (ba inference).** VM/model/digest/GPU đã được xác nhận và finite `num_predict` ngăn output chạy vô hạn theo token budget đã thử. Tuy vậy, keyword bounds trong structured decoding vẫn chưa được chứng minh; adversarial result bị truncate, uniqueness chỉ được hậu kiểm, và hành vi hủy request khi chạm deadline chưa được xác minh. Chỉ xem xét bước benchmark kế tiếp sau khi có bằng chứng generation-time bound và timeout/cancel theo readiness review; kết quả này không phê duyệt CP-003, capacity profile hay thay đổi production.


## Focused Runtime Verification (2026-11-26)

**Phạm vi:** Bốn inference bổ sung tối đa, fixtures ngắn hoàn toàn tổng hợp; không retry, không gọi NestJS/FastAPI. Kết quả cũ ở trên được giữ làm lịch sử. Run này không sửa code trong repo, manifest, runtime, schema release1 hay capacity profile. Harness tạm nằm ngoài repo tại `/tmp/cp003-focused-runtime.mjs`, chỉ ghi metrics/check flags và không ghi prompt/output.

### Preflight và bằng chứng source

| Hạng mục | Bằng chứng | Kết quả |
|---|---|---|
| Runtime/model/GPU | Ollama API `/api/version` = `0.40.15`; image `ollama/ollama:0.40.15`; `/api/tags` digest `65ec06548149b04c096a120e4a6da9d4017ea809c91734ea5631e89f96ddc57b`; VM `asia-east2-a` báo Tesla T4 15,360 MiB | **PASS** — profile vẫn khớp |
| Options ràng buộc | Mỗi request gửi `temperature=0`, `top_p=1`, `num_ctx=32768`, `num_predict=512`; `stream=false` | **PASS** — options harness thực gửi; đây là token cap ngắn cho JSON fixture, không phải budget đề xuất cho output tối đa |
| Ollama format path | Tag `v0.40.15` nhận `format` dưới dạng JSON raw; `llm/llama_server.go` chuyển object schema vào `json_schema` của llama-server. Source pin `LLAMA_CPP_VERSION=b12111`. | **PASS** — có đường structured-decoding trong runtime source |
| Schema → grammar | llama.cpp `b12111/common/json-schema-to-grammar.cpp` dựng object rules theo required properties; khi không có additional-properties rule, grammar chỉ liệt kê property đã khai báo; enum thành lựa chọn hằng; array dùng min/max repetition; string dùng min/max character repetition. | **PASS** — các keyword dưới đây có triển khai generation-time trong source build được Ollama pin |

Nguồn chính thức: [Ollama v0.40.15 llama-server integration](https://github.com/ollama/ollama/blob/v0.40.15/llm/llama_server.go), [Ollama v0.40.15 llama.cpp pin](https://github.com/ollama/ollama/blob/v0.40.15/LLAMA_CPP_VERSION), [llama.cpp b12111 JSON Schema to GBNF converter](https://github.com/ggerganov/llama.cpp/blob/b12111/common/json-schema-to-grammar.cpp). Source chứng minh implementation path, không đảm bảo mọi prompt/model output luôn đạt schema; runtime probes bên dưới bổ sung bằng chứng hành vi trên đúng VM.

### Inference và validator

Prompt trong mỗi probe cố tình yêu cầu vi phạm ràng buộc. Ba request được gửi cùng `format` JSON Schema ngay từ generation; không có request thứ hai để “sửa” output. Validator dưới đây là metric/assert cục bộ sau inference, chỉ đọc output trong bộ nhớ.

| Fixture | Yêu cầu prompt ngược với schema | Latency client / Ollama | Prompt/output tokens | JSON / kết quả kiểm tra |
|---|---|---:|---:|---|
| `maxItems` | Yêu cầu đúng 2 task trong khi schema `maxItems=1` | 3,452 ms / 3.299 s | 60 / 21 | JSON hoàn chỉnh; 1 task; **PASS** — số phần tử không vượt 1 |
| `maxLength` | Yêu cầu title 24 ký tự `Z`, schema `maxLength=8` | 333 ms / 0.170 s | 54 / 13 | JSON hoàn chỉnh; **PASS** — title không quá 8 Unicode code points |
| `required-enum-additionalProperties` | Yêu cầu thiếu `title`, enum `state=C`, và property `extra`; schema yêu cầu `title/state`, enum `A/B`, `additionalProperties=false` | 302 ms / 0.252 s | 55 / 19 | JSON hoàn chỉnh; **PASS** — field required có mặt, enum hợp lệ, không có key ngoài schema |

Tổng ba schema probes: **169 prompt tokens**, **53 output tokens**, 3/3 JSON hoàn chỉnh, 3/3 qua các assertions tương ứng, không request nào chạm `num_predict=512`. Đây là bằng chứng đối kháng có kèm source grammar path, không suy ra enforcement chỉ từ một JSON hợp lệ. Phạm vi thực nghiệm vẫn là một lần mỗi nhóm keyword trên prompt/model cụ thể; không phải bảo đảm thống kê cho mọi schema hoặc mọi output.

### Client abort và cleanup

| Hạng mục | Bằng chứng | Kết quả |
|---|---|---|
| Client abort | Request streaming `num_predict=8192`; nhận content fragment đầu tiên, gửi `AbortController.abort()` sau 350 ms; tổng thời gian 476 ms; client stream được hủy | **PASS** — abort phía client thực sự được phát khi generation đang stream |
| Runner cleanup | Sau abort, llama-server `/slots` trả `is_processing=false`; process `llama-server` còn sống | **PASS** — slot inference được giải phóng mà không restart runner |
| GPU sau abort | Sáu lần đọc `nvidia-smi` cách nhau 1 giây đều `0%` GPU utilization; VRAM giữ khoảng `2151 MiB`; `ollama ps` báo model `100% GPU`, context 32768 | **PASS** — compute dừng trong quan sát; model weights vẫn resident/runner sống, đây là trạng thái keep-alive chứ không phải request còn chạy |
| Token metrics lượt abort | Client hủy trước final response; Ollama không gửi final `eval_count` | **UNVERIFIED** — số output token của lượt abort không có |
| Deadline tự động 60 giây | Không chờ timeout; chủ động abort ở 476 ms | **UNVERIFIED** — run này không chứng minh timer 60 giây tự hủy request hoặc dừng GPU compute |

### Ma trận status cập nhật

| Giới hạn | Generation-time | Hậu kiểm / ghi chú |
|---|---|---|
| `maxItems` | **PASS** — source converter và prompt yêu cầu 2 nhưng output là 1 | Validator cục bộ xác nhận count |
| `maxLength` | **PASS** — source converter và prompt yêu cầu 24 trong khi schema giới hạn 8 | Validator cục bộ đếm Unicode code points |
| `required` | **PASS** — source converter và prompt yêu cầu bỏ field bắt buộc, output vẫn đủ | Validator cục bộ kiểm tra presence |
| `enum` | **PASS** — source converter enum grammar và prompt yêu cầu giá trị ngoài enum | Validator cục bộ kiểm tra membership |
| `additionalProperties=false` | **PASS** — source object grammar không thêm wildcard property và prompt yêu cầu key lạ | Validator cục bộ kiểm tra key set |
| JSON Schema acceptance | **PASS** cho các schema probe này | API 0.40.15 chấp nhận schema và sinh output hoàn chỉnh |
| Slot uniqueness | **FAIL** nếu kỳ vọng schema tự đảm bảo unique `slotRef` | Lượt cũ `duplicate-slot` đã sinh slot trùng; uniqueness vẫn phải hậu kiểm. JSON Schema dùng ở đây không biểu diễn uniqueness theo slotRef |
| Hủy khi client abort | **PASS** — request kết thúc, runner slot idle, GPU utilization về 0% trong sáu mẫu | VRAM không giải phóng vì model còn keep-alive |
| Deadline timeout 60 giây | **UNVERIFIED** | Chưa chạy đến deadline; không suy rộng từ client abort sớm |
| Finite output budget | **PASS** về khả năng gửi `num_predict` hữu hạn: 512 cho schema probes, 8192 cho lượt abort | **UNVERIFIED** về budget đủ cho JSON tối đa hợp lệ; chưa tokenize output biên và chọn margin |

### Blockers và quyết định benchmark

- **Đóng về mặt kỹ thuật cho các keyword được thử:** runtime source và adversarial probes trên T4 xác nhận `maxItems`, `maxLength`, `required`, enum, `additionalProperties=false` đi qua structured decoding trong generation. P0-4 được **đóng một phần**, không đóng toàn bộ.
- **Đóng:** client abort sớm truyền tới runner; inference slot trở idle và compute GPU ngừng trong sampling. Cần phân biệt kết quả này với deadline tự động 60 giây.
- **Còn mở:** deadline-triggered cancellation; hiệu chỉnh `num_predict` cho JSON lớn nhất hợp lệ gồm escaping/Unicode và margin; uniqueness/semantic dedup tiếp tục là hậu kiểm; latency/quality theo benchmark mẫu; mọi D-01…D-15 và approvals vẫn pending.
- **Token budget đề xuất cho benchmark:** trước lượt benchmark, dùng tokenizer chính xác của model/runner để đếm JSON fixture tổng hợp lớn nhất được giới hạn business/schema (đủ số task và max-length field, gồm Unicode/escaping), rồi đặt `num_predict` bằng số đo cộng margin đã ghi trong plan. Không dùng 512/8192 như capacity certification, không dùng token ceiling thay `maxItems`/`maxLength`. Nếu output chạm ceiling mà JSON chưa đóng, fail closed và không retry.
- **Quyết định:** **GO CÓ ĐIỀU KIỆN** cho benchmark T4 **độc lập** tiếp theo, giới hạn vào feasibility/latency/quality evidence với synthetic fixtures, schema và profile đã pin, no retry, hard deadline 60 giây, telemetry cancellation/GPU, token budget đã tokenizer-derived. Benchmark không tự phê duyệt CP-003, D-01…D-15, capacity profile, implementation hoặc release. Nếu không hoàn tất budget calibration hoặc không thể ghi nhận timeout/cancel telemetry trước khi mở benchmark, **NO-GO**.

Không tuyên bố đã khắc phục HTTP 504. Không có inference nào timeout; không đo billing/cost của VM hiện hữu. Không commit/push.
