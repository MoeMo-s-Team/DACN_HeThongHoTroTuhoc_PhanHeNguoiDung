# CP-DRAFT — Minh bạch dữ liệu đứng sau chỉ số tổng quan lớp

**Status:** OWNER AUTHORIZED IMPLEMENTATION — Project Owner yêu cầu triển khai trong hội thoại ngày 2026-12-23 sau khi xem đề xuất hiển thị số sinh viên có dữ liệu và mẫu số theo từng chỉ số. Đây là ghi nhận chỉ thị của Owner, không phải agent tự phê duyệt hay sửa baseline.

## Vấn đề và truy vết

`SCR-TEA-002` hiện hiển thị điểm trung bình lớp, tỷ lệ hoàn thành, số nhiệm vụ quá hạn và điểm chủ đề nhưng không cho biết bao nhiêu dữ liệu đã tham gia phép tính. Theo `BR-026`, dữ liệu thiếu không được coi là 0. Giáo viên có thể hiểu nhầm một giá trị dựa trên vài kết quả là đại diện cho toàn lớp.

| Nguồn | Hiện tại | Thay đổi được Owner yêu cầu |
|---|---|---|
| `UC-TEA-003`, `FR-TEA-003/004`, `BR-002/017/018/026`, `OD-35/36` | Backend tính metric/rule từ dữ liệu hiện có, bỏ qua dữ liệu thiếu | Chỉ bổ sung số đếm dữ liệu nguồn; giữ công thức, ngưỡng, quyền và giá trị metric |
| `API-TEA-DASH-001` `GET /api/v1/teacher/classes/{classId}/dashboard` | Trả `studentCount`, các metric và cờ cảnh báo | Thêm `dataCoverage` và `assessedStudentCount` cho mỗi mục `topicAverageScores` |
| `SCR-TEA-002` `/giao-vien/lop-hoc/[classId]/tong-quan` | Thẻ metric và bảng chủ đề yếu | Hiển thị số đếm ngay cạnh chỉ số liên quan, trạng thái 0 và N/A rõ ràng |
| `UC-TEA-005/006`, `API-TEA-ANALYSIS-001` | AI dùng snapshot hiện hành | Không thay input/output AI, eligibility, request log hay Save/history |

## Hành vi đề xuất

API bổ sung:

```json
{
  "dataCoverage": {
    "assessedStudentCount": 18,
    "latestAssessmentResultCount": 42,
    "currentPlanStudentCount": 19,
    "currentPlanWithTasksStudentCount": 17,
    "completedTaskCount": 67,
    "totalTaskCount": 120
  },
  "topicAverageScores": [
    {
      "topic": { "id": "topic_1", "name": "Cấu trúc dữ liệu" },
      "averageScore": 58.7,
      "weakTopic": true,
      "assessedStudentCount": 12
    }
  ]
}
```

- `assessedStudentCount`: số sinh viên khác nhau trong Class có ít nhất một `AssessmentResult` trong chính tập dữ liệu mà dashboard đang dùng; không thêm bộ lọc eligibility mới. `latestAssessmentResultCount`: số cặp Student–Topic có kết quả mới nhất được dùng cho `classAverageScore`. Mỗi cặp chỉ tính một lần.
- `topicAverageScores[].assessedStudentCount`: số sinh viên có kết quả mới nhất của Topic đó, bằng số score tham gia `averageScore` của Topic. Chỉ có trên các Topic đã xuất hiện trong mảng; không suy ra Topic nào phải có kết quả.
- `currentPlanStudentCount`: số sinh viên có StudyPlan hiện tại (`ACTIVE` hoặc `COMPLETED`), kể cả kế hoạch 0 task. `currentPlanWithTasksStudentCount`: số sinh viên có StudyPlan hiện tại chứa ít nhất một task.
- `completedTaskCount` và `totalTaskCount`: tổng các task `COMPLETED` và tất cả task thuộc StudyPlan hiện tại của Class; chính là tử và mẫu của `classCompletionRate`. Kế hoạch 0 task không thêm task vào mẫu số.
- Các số đếm là số nguyên không âm; Class rỗng trả 0 cho toàn bộ số đếm. Metric `null` và rule hiện tại giữ nguyên. Không tạo phần trăm "độ đầy đủ" hoặc ngưỡng đánh giá mới.
- UI dưới điểm lớp: "18/30 sinh viên có điểm · 42 kết quả mới nhất". Dưới tỷ lệ hoàn thành: "19/30 sinh viên có kế hoạch · 17 có nhiệm vụ" và "67/120 nhiệm vụ hoàn thành". Với một Topic trong danh sách điểm: "12 sinh viên có điểm". Thẻ quá hạn ghi rõ "nhiệm vụ từ kế hoạch hiện tại". Khi Class rỗng hiển thị 0/0 sinh viên; khi không có kết quả/kế hoạch thì chỉ số vẫn N/A như hiện tại.
- Backend kiểm tra Teacher–Class như hiện tại. UI lấy số đếm từ API; không tính các metric này từ response khác hoặc từ AI.

## Kiểm chứng và tác động

- Unit/API integration: Class rỗng; assessment lặp cùng Student–Topic chỉ đếm bản mới nhất; nhiều Topic trên cùng Student; thiếu AssessmentResult; Student không plan; plan 0 task; plan có task; quyền Class; metric/cờ hiện hành không đổi.
- Frontend component test: hiển thị các dòng giải thích theo response, trường hợp 0/N/A và Topic yếu. Owner sẽ trực tiếp kiểm thử trên giao diện; không tuyên bố đã kiểm thử bằng trình duyệt từ kiểm thử component.
- Sinh lại OpenAPI/client types vì response công khai được bổ sung. Không cần migration hay entity mới. Không sửa `docs/baseline/`.
