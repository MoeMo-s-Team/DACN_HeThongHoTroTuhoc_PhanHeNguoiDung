# CP-011 — Admin chỉnh văn bản phân tích phản hồi trước khi lưu

**Status:** DRAFT
**Ngày:** 2026-12-21
**Quyết định về đề xuất:** Project Owner duyệt CP-011 ngày 2026-12-21 và đồng ý giữ bản AI gốc khi Admin chỉnh.
**Phát hành:** Project Owner đã duyệt phát hành [CR-011 v1.0](../../implementation/releases/CR-011/CR-011-v1.0.md).

## 1. Mục tiêu

Cho Administrator đang xem một kết quả phân tích hợp lệ chỉnh văn bản trước khi lưu. Bản lưu cuối vẫn gắn với đúng lần phân tích và có thể xem lại trong lịch sử.

## 2. Baseline hiện tại và phạm vi cần thay đổi

| Tham chiếu R3 | Hiện tại | Đề xuất |
|---|---|---|
| FR/UC-ADM-006 | Client chỉ gửi reference. Backend lưu snapshot và output AI đã validate từ cùng context. Acceptance Criteria chỉ cho phép lưu output AI đã validate. | Cho phép backend áp dụng phần chỉnh văn bản đã kiểm tra lên kết quả lấy từ context. |
| BR-044 | Deferred Save lấy snapshot/result từ context do backend kiểm soát. Client chỉ giữ opaque reference cho thao tác Save. | Mở rộng riêng cho FeedbackAnalysis để chấp nhận bản chỉnh giới hạn. Teacher tiếp tục theo quy tắc hiện tại. |
| API-ADM-ANALYSIS-002, API-DD-002 | `POST /api/v1/admin/feedback/analyses` nhận `{analysisRef}`, hỗ trợ replay sau khi consume. | Thêm `edits` tùy chọn và quy định validation, tương thích client cũ và replay theo nội dung chỉnh. |
| SCR-ADM-004 | Kết quả hợp lệ được hiển thị để xem và lưu. | Cho sửa ba phần văn bản trước khi bấm **Lưu kết quả**. |
| FR/UC-ADM-007, BR-046, SCR-ADM-005 | Lịch sử là snapshot chỉ đọc. Detail dùng kết quả đã lưu. List/detail không gọi AI, không ghi AIRequestLog. | Hiển thị phiên bản cuối đã lưu. Bổ sung nhãn nguồn văn bản nếu có chỉnh sửa. Giữ nguyên tính chỉ đọc và quy tắc lấy snapshot. |

CR cần sửa vì UI tự chỉnh rồi vẫn gửi duy nhất reference sẽ lưu lại bản AI cũ. Gửi toàn bộ snapshot/result làm nguồn chuẩn sẽ xung đột với BR-044 và UC-ADM-006.

## 3. Hành vi và hợp đồng đề xuất

- Trên SCR-ADM-004, Admin có thể chỉnh `summary`, văn bản từng mục `priorityAreas`, và `title`/`description` từng mục `recommendations`. Phạm vi đề xuất là chỉnh mục đã có. Số lượng và thứ tự mục giữ nguyên, kể cả danh sách rỗng. Bản nháp ở phía trình duyệt áp dụng riêng cho reference đang xem.
- Nhóm vấn đề, count, mã phản hồi, tag, thống kê và snapshot hiển thị chỉ đọc. Nút **Lưu kết quả** tiếp tục là điểm xác nhận duy nhất.
- Save giữ nguyên route. Ví dụ request nếu sửa ba trường văn bản ở vị trí có sẵn:

```json
{
  "analysisRef": "analysis_opaque_ref",
  "edits": {
    "summary": "Bản tóm tắt đã chỉnh.",
    "priorityAreas": [{ "index": 0, "text": "Trạng thái lưu trên mạng chậm" }],
    "recommendations": [{ "index": 0, "title": "Kiểm tra trạng thái lưu" }]
  }
}
```

- Backend kiểm tra Administrator ACTIVE, loại context, chủ sở hữu, hạn dùng, trạng thái và schema/integrity. Chỉ nhận các trường và index trong danh sách cho phép, từ chối index lặp/ngoài phạm vi và payload chứa field ngoài whitelist. Chuẩn hóa chữ theo chính sách được duyệt, kiểm tra chuỗi không trắng, giới hạn độ dài/kích thước theo hợp đồng được phê duyệt. Render dưới dạng văn bản thuần. Lỗi dữ liệu chỉnh dự kiến `400 VALIDATION_ERROR`, context hết hạn giữ `409 CONTEXT_INVALID_OR_EXPIRED`.
- Backend tạo kết quả cuối bằng cách áp dụng phần chỉnh hợp lệ lên bản AI đã validate trong context. Snapshot và nhóm luôn lấy từ context. Persist và consume context trong cùng transaction. Chuẩn hóa phần chỉnh trước khi tạo fingerprint để cùng reference và cùng nội dung phát lại bản lưu, kể cả request cũ chỉ có reference. Cùng reference đã consume với nội dung khác trả `409 CONTEXT_ALREADY_CONSUMED` theo API-DD-002. Không gọi AI khi Save.

## 4. Dữ liệu và quyết định đề xuất

**Giữ bản AI gốc khi có chỉnh sửa thực chất.** Lưu `inputSnapshot`, `analysisResult` cuối và `createdAt` như hiện tại. Lưu thêm metadata gồm nguồn văn bản, ID Admin đã xác nhận và thời điểm lưu, cùng bản văn AI gốc của ba trường có thể sửa để truy vết. Nhóm và snapshot dùng chung nên không sao chép. Với bản lưu nguyên văn, `analysisResult` chính là bản gốc. Bản ghi cũ tiếp tục đọc được khi thiếu metadata.

Đề xuất lưu bản gốc nội bộ theo quyền truy cập hiện hành và chính sách giữ dữ liệu của báo cáo, không đưa nội dung vào log. API history có thể trả thêm cờ nguồn để hiển thị **Đã chỉnh trước khi lưu**, còn màn hình mặc định chỉ hiển thị bản cuối. Luồng so sánh hai bản nằm ngoài thay đổi này. Cần cập nhật tài liệu dữ liệu/schema lưu, schema API/OpenAPI, UI và bộ test sau khi duyệt.

## 5. Tiêu chí chấp nhận

1. **Lưu nguyên bản.** Gửi `{analysisRef}` như client hiện tại. Lưu đúng snapshot và đủ bốn phần kết quả từ context. Retry cùng request trả cùng ID, gồm cả hai yêu cầu đồng thời.
2. **Lưu sau khi chỉnh.** Chỉnh từng loại văn bản rồi Save. Chi tiết trả đúng nội dung chỉnh và giữ nguyên các mục khác, issueGroups/count/IDs, tag và snapshot. Lưu được nguồn và bản văn gốc. Payload cố sửa trường chỉ đọc, index không hợp lệ, nội dung trắng/quá giới hạn bị từ chối và chưa consume context. Save lại cùng bản chỉnh trả cùng ID. Bản chỉnh khác trên ref đã dùng trả xung đột.
3. **Reference hết hạn.** Với context OPEN đã hết hạn, trả `409 CONTEXT_INVALID_OR_EXPIRED`, không tạo báo cáo, hướng dẫn chạy phân tích lại. Ref sai chủ sở hữu bị từ chối. Replay trong thời hạn giữ replay áp dụng theo API-DD-002.
4. **Mở lại lịch sử.** Lịch sử hiển thị đúng snapshot và phiên bản cuối dù Feedback live đã thay đổi. Chi tiết chỉ đọc, phân biệt văn bản đã chỉnh khi có metadata. Bản cũ vẫn mở được. Không có AI call, AIRequestLog hay thay đổi báo cáo do thao tác xem.

## 6. Tác động, rủi ro và điểm duyệt

- Cần revision FR/UC-ADM-006, BR-044, API-ADM-ANALYSIS-002 và SCR-ADM-004. Đồng bộ diễn giải FR/UC-ADM-007, BR-046, SCR-ADM-005 và history detail nếu bổ sung cờ nguồn. Kiểm tra schema lưu, back-compat, phân quyền, giao dịch và replay. Luồng AI hai bước không cần đổi.
- Rủi ro chính là client sửa số liệu, mất dấu bản AI gốc hoặc Save đồng thời ghi đè. Giới hạn edit trên context backend, lưu nguồn và consume nguyên tử xử lý các trường hợp này. Việc giữ văn bản gốc làm tăng dữ liệu lưu nên cần duyệt phạm vi truy cập và thời hạn giữ.
- Điểm xin duyệt: giới hạn chỉnh mục hiện có, chính sách giữ bản văn gốc và quyền truy cập, giới hạn nội dung, quy tắc replay/cờ nguồn.

**Phát hành liên quan:** CR-011 v1.0 có hiệu lực theo quyết định của Project Owner.
