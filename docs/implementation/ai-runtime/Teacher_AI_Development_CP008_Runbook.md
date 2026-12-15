# AI Teacher development — CP-008

## Phạm vi và trạng thái

Chủ dự án duyệt CP-008 ngày 2026-12-15 để dùng AI Teacher trong development trước khi hoàn thành capacity/manual quality. Backend giữ quyền Teacher ACTIVE, phân công lớp, điều kiện dữ liệu tối thiểu, validate output, một lần gọi tối đa 60 giây và lưu báo cáo có xác nhận. Không có chứng nhận capacity hoặc quyền production từ ngoại lệ này.

Trace: UC-TEA-005/006/007/008; FR-TEA-004/005/006/007/008; BR-002/007/018/026/030/031/035/044/045; API-TEA-ANALYSIS-001/REPORT-001/HISTORY-001/002; SCR-TEA-005/006.

## 1. Cấu hình riêng tư

Từ thư mục gốc dự án, sửa `.env` (không commit). Trên workspace hiện tại, cờ Teacher và manifest dưới đây đã được cấu hình, token cũ được giữ nguyên.

```dotenv
NODE_ENV=development
TEACHER_AI_DEV_ENABLED=true
AI_RUNTIME_BASE_URL=http://127.0.0.1:8001
AI_RUNTIME_MODEL_MANIFEST=model-manifest.teacher-structured-evidence-v3-candidate.json
```

Giữ `DATABASE_URL` trỏ vào database development `dacn`; giữ `TEST_DATABASE_URL` trỏ vào `dacn_test` riêng biệt. Giữ `AI_RUNTIME_TOKEN` hiện có, dùng cùng một giá trị cho NestJS và Compose. Không đưa token lên giao diện hoặc gửi trong báo lỗi. Không cần bật/tắt các cờ Student để Teacher chạy.

Nếu cài trên máy mới chưa có token, chạy từ thư mục gốc bằng PowerShell để ghi trực tiếp vào `.env`, không in giá trị:

```powershell
@'
const fs = require('node:fs');
const { randomBytes } = require('node:crypto');
const dotenv = require('./apps/api/node_modules/dotenv');
let text = fs.readFileSync('.env', 'utf8');
if (!dotenv.parse(text).AI_RUNTIME_TOKEN) {
  const entry = 'AI_RUNTIME_TOKEN=' + randomBytes(32).toString('hex');
  text = /^AI_RUNTIME_TOKEN=.*$/m.test(text)
    ? text.replace(/^AI_RUNTIME_TOKEN=.*$/m, entry)
    : text.trimEnd() + '\n' + entry + '\n';
  fs.writeFileSync('.env', text);
}
console.log('Private runtime token configured; value hidden.');
'@ | node
```

Kết quả dự kiến: thông báo `Private runtime token configured; value hidden.`; token chỉ nằm trong `.env`. Token hiện có được giữ nguyên.

## 2. Bật Ollama và runtime trên Windows/PowerShell

Máy hiện tại có RTX 4060 Laptop 8 GB, Docker Desktop hỗ trợ GPU và model đã nằm trong volume `ai_ollama-models`. Chạy từ thư mục gốc:

```powershell
$env:AI_RUNTIME_MODEL_MANIFEST = 'model-manifest.teacher-structured-evidence-v3-candidate.json'
docker compose --env-file .env -f ai/compose.yaml -f ai/compose.gpu.yaml up -d --wait ollama
docker compose --env-file .env -f ai/compose.yaml -f ai/compose.gpu.yaml exec -T ollama ollama list
```

Kết quả dự kiến: Ollama healthy; có `qwen2.5:7b-instruct-q4_K_M` với ID bắt đầu `845dbda0ea48`. Chỉ khi máy chưa có model, chạy thêm:

```powershell
docker compose --env-file .env -f ai/compose.yaml -f ai/compose.gpu.yaml exec -T ollama ollama pull qwen2.5:7b-instruct-q4_K_M
```

Giữ digest trong manifest; không sửa manifest để chấp nhận một model khác. Sau đó:

```powershell
docker compose --env-file .env -f ai/compose.yaml -f ai/compose.gpu.yaml up --build -d --wait runtime
Invoke-RestMethod http://127.0.0.1:8001/health/ready
```

Kết quả dự kiến: runtime healthy; readiness có `status = ready` (HTTP 200). Readiness kiểm tra model/digest hiện có, không chứng nhận capacity hoặc chất lượng. Runtime chỉ publish localhost, Ollama không publish port host.

Tuple cần khớp: model `qwen2.5:7b-instruct-q4_K_M`; digest `845dbda0ea48ed749caafd9e6037047aa19acfcfd82e704d7ca97d631a0b697e`; prompt `tea-class-evidence-v3`; schema `teacher-evidence1`; task contract `structured-evidence-v1`; temperature 0.2, top_p 0.9, num_ctx 4096, num_predict 2048.

## 3. Chạy ứng dụng

Nếu backend đã được agent khởi động ở cổng 3101 thì dùng tiến trình hiện tại; không chạy trùng cổng. Nếu chưa chạy hoặc vừa đổi `.env`, mở terminal ở thư mục gốc và chạy:

```powershell
pnpm.cmd --filter @dacn/api dev
```

Kết quả dự kiến: NestJS lắng nghe cổng 3101; `http://localhost:3101/api/v1/health` trả 200; Swagger ở `http://localhost:3101/api/v1/docs`. Trong terminal khác:

```powershell
pnpm.cmd --filter @dacn/web dev
```

Kết quả dự kiến: mở `http://localhost:3100/dang-nhap`. Dùng tài khoản Teacher hiện có; seed mặc định có `teacher@example.test`, mật khẩu lấy từ `SEED_PASSWORD` khi tài khoản được seed (nếu đã đổi mật khẩu thì dùng mật khẩu mới). Không reset/reseed database để bật AI.

## 4. Chủ dự án tự kiểm tra giao diện

1. Đăng nhập Teacher, mở lớp được phân công và chọn tab **Phân tích AI**.
2. Chọn lớp có ít nhất một AssessmentResult hợp lệ hoặc current StudyPlan có StudyTask. Bấm phân tích và chờ tối đa khoảng thời gian attempt 60 giây cộng xử lý API.
3. Kết quả dự kiến: tóm tắt, chủ đề yếu, vấn đề tiến độ, nhóm cần hỗ trợ và đề xuất. Phần không có dữ kiện có thể rỗng; số liệu vẫn do backend tính.
4. Bấm **Lưu báo cáo**, rồi mở lịch sử và chi tiết báo cáo. Kết quả được đọc từ snapshot đã lưu, không gọi AI lại.

Public API phân tích vẫn là:

```http
POST /api/v1/teacher/classes/{classId}/analysis
Authorization: Bearer <access-token>
```

Không cần body. Success HTTP 200:

```json
{
  "analysisRef": "<opaque-reference>",
  "expiresAt": "<ISO-8601-UTC>",
  "result": {
    "summary": "<tóm tắt từ dữ kiện>",
    "weakTopics": [],
    "progressIssues": [],
    "attentionGroups": [],
    "recommendations": [{ "title": "<hành động>", "description": "<mô tả>" }]
  }
}
```

Đây là shape minh họa, không phải output được tạo sẵn. Lưu bằng `POST /api/v1/teacher/classes/{classId}/analysis-reports` với body `{ "analysisRef": "<reference-vừa-nhận>" }`; lần đầu 201, replay hợp lệ 200.

## 5. Báo lỗi và tắt ngoại lệ

Khi báo lỗi, gửi thao tác, thời điểm, HTTP status và `code` trong response Network, cùng ảnh/nội dung thông báo trên UI. Không gửi token, Authorization header, `.env`, mật khẩu hoặc full raw prompt/response.

| Biểu hiện | Kiểm tra |
| --- | --- |
| `422 INSUFFICIENT_DATA` | Lớp chưa có dữ liệu tối thiểu; thêm dữ liệu học qua chức năng hiện có. |
| `403` | Teacher không được phân công lớp hoặc role không hợp lệ. |
| `502 AI_RUNTIME_FAILURE` | Cờ chưa bật, backend chưa restart, DB/env sai, token lệch hoặc manifest/schema/prompt sai. |
| `AI_CONNECTION_FAILURE` | Runtime chưa chạy hoặc URL/cổng chưa đúng. |
| `AI_TIMEOUT` | Attempt vượt 60 giây; giữ timeout, báo lỗi thay vì tăng giới hạn. |
| `AI_INVALID_STRUCTURE` / `AI_INCOMPLETE_DATA` | Output model không qua validation; gửi mã lỗi và thời điểm để tra log an toàn. |

Tắt ngoại lệ: đổi `TEACHER_AI_DEV_ENABLED=false` trong `.env`, restart backend. Các báo cáo đã lưu vẫn đọc được. Nếu chỉ muốn dừng adapter:

```powershell
docker compose --env-file .env -f ai/compose.yaml -f ai/compose.gpu.yaml stop runtime
```

Không xóa volume hoặc database. Student/Admin giữ nguyên quy tắc bật/tắt; cùng một runtime được dùng chung nên việc chọn manifest 7B có thể ảnh hưởng hiệu năng của các task Student đang bật.

## 6. Bằng chứng trong lần triển khai

- Backend regression: 144/144 tests trong 10 suites đạt; benchmark fixture/runner offline 19/19 đạt (không gọi GPU).
- Teacher PostgreSQL/API: 25/25 tests trên `dacn_test` đạt; migration không còn pending. Test phân tích dùng mock AI, không chứng minh chất lượng model.
- API lint, typecheck, build đạt. Hai lỗi unused parameter trong mã benchmark có sẵn được loại bỏ để lint qua.
- 12/12 baseline hashes khớp khi chuẩn hóa CRLF thành LF trong bộ nhớ; không sửa baseline.
- Runtime readiness HTTP 200; metadata model/digest/prompt/schema/options đã kiểm tra khớp tuple phía trên.
- Frontend/browser E2E, full-repo suites, benchmark GPU và manual quality/capacity: NOT RUN theo phạm vi CP-008. Chủ dự án tự kiểm tra UI.

- Backend live smoke đạt: đăng nhập bằng Teacher có sẵn, GET lớp được phân công, POST phân tích một lớp có dữ liệu qua NestJS → FastAPI → Ollama thật. HTTP 200 trong 17.278 ms, có `analysisRef`, `expiresAt`, 3 recommendations. Không in token hoặc nội dung lớp; không lưu report. Request tạo context tạm và attempt log theo luồng thông thường.
- `ollama ps` xác nhận model 7B `100% GPU`, context 4096. NestJS đã khởi động tại cổng 3101; runtime tại 8001. Frontend chưa khởi động; chủ dự án chạy lệnh web ở §3.
- Review độc lập cuối: không phát hiện lỗi chặn trong backend CP-008. Góp ý runbook về việc in token đã được sửa thành ghi trực tiếp vào `.env`; không suy diễn readiness hoặc một live smoke là capacity/quality PASS.
