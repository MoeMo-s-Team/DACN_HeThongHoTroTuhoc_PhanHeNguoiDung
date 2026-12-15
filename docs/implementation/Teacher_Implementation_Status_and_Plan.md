# Bảng rà soát và kế hoạch phân hệ Teacher

**Ngày rà soát** 11/12/2026
**Baseline** DACN-REQ-UC-BL-2026-10-26-R3
**Phạm vi** Sáu màn hình SCR-TEA-001 đến SCR-TEA-006 và các chức năng dùng chung mà Teacher truy cập. Đây là lộ trình dự kiến ở cấp chức năng. Mức độ triển khai dựa trên mã nguồn và ca kiểm thử hiện có trong workspace, gồm các thay đổi đang thực hiện ở dashboard và test. Trạng thái trong bảng phản ánh độ bao phủ chức năng qua đối chiếu tĩnh.

## 1. Bảng chức năng và tình trạng triển khai

| Màn hình và chức năng | Giáo viên sử dụng để làm gì | Tình trạng qua đối chiếu mã nguồn | Phần còn thiếu hoặc cần xác nhận |
|---|---|---|---|
| **SCR-TEA-001 — Danh sách lớp** · UC-TEA-001, FR-TEA-001, BR-002, API-TEA-CLASS-001 | Xem các lớp được phân công và mở tổng quan của lớp đã chọn. | **Đủ chức năng chính.** Có route, danh sách, trạng thái tải/rỗng/lỗi và API lọc lớp theo Teacher. | Xác nhận luồng đăng nhập và thông báo lỗi trong lần nghiệm thu. |
| **SCR-TEA-002 — Tổng quan lớp** · UC-TEA-003, FR-TEA-003/004, BR-002/017/018/026, API-TEA-DASH-001 | Xem sĩ số, điểm trung bình lớp và theo chủ đề, tỷ lệ hoàn thành, số task quá hạn, chủ đề yếu, sinh viên cần chú ý và cảnh báo tiến độ. Mở chi tiết sinh viên hoặc phân tích AI. | **Một phần.** Backend tính số liệu và các nhóm cảnh báo. Giao diện đã hiển thị các nhóm và có liên kết mở chi tiết sinh viên. | Thiếu CTA và tab Phân tích AI. Dashboard dùng thông báo tải lỗi chung khi bị từ chối truy cập. Hoàn thiện ở P1 và P3. |
| **SCR-TEA-003 — Danh sách sinh viên** · UC-TEA-002, FR-TEA-002, BR-002/018/019/026/027, API-TEA-STUDENT-001 | Xem tên, điểm trung bình, tỷ lệ hoàn thành, số task quá hạn của từng sinh viên và mở trang chi tiết. | **Đủ chức năng chính.** Có bảng, liên kết Xem, N/A cho metric thiếu và kiểm tra quyền theo lớp ở API. | UI dùng lỗi tải chung cho 403. Hoàn thiện trạng thái từ chối ở P3. |
| **SCR-TEA-004 — Chi tiết sinh viên** · UC-TEA-002, FR-TEA-002, BR-002/019/026/027/034/038, API-TEA-STUDENT-002 | Xem điểm mới nhất theo chủ đề, điểm trung bình, tỷ lệ hoàn thành, số task quá hạn, tiến độ thực tế và kỳ vọng ở chế độ chỉ đọc. | **Đủ chức năng chính.** Có route chi tiết, chỉ số, N/A và kiểm tra sinh viên thuộc lớp ở API. | UI dùng lỗi tải chung cho 403 và 404. Hoàn thiện thông báo theo mã lỗi ở P3. |
| **SCR-TEA-005 — Phân tích lớp bằng AI và đề xuất hỗ trợ** · UC-TEA-005/006, FR-TEA-004/005/006, BR-004/007/009/010/011/018/026/035, API-TEA-ANALYSIS-001 | Xem dữ liệu đầu vào, chạy phân tích và xem tóm tắt, chủ đề yếu, vấn đề tiến độ, nhóm cần chú ý, đề xuất hỗ trợ. | **Chưa triển khai luồng nghiệp vụ.** Đã có task TEACHER_CLASS_ANALYSIS trong registry, schema và fixture để tái sử dụng. | Thiếu route, tab, API POST, kiểm tra dữ liệu, điều phối runtime, lưu context và các trạng thái kết quả/lỗi. Triển khai ở P1. |
| **SCR-TEA-005 — Lưu báo cáo** · UC-TEA-007, FR-TEA-007, BR-002/030/031/044, API-TEA-REPORT-001, API-DD-002 | Lưu kết quả đã phân tích thành báo cáo và mở lịch sử. | **Chưa triển khai thao tác lưu của Teacher.** Đã có model ClassAnalysisReport và TemporaryContext trong Prisma. | Thiếu API POST, xử lý analysisRef, lưu và replay nguyên tử, nút lưu và phản hồi thành công/lỗi. Triển khai ở P2. |
| **SCR-TEA-006 — Lịch sử phân tích AI** · UC-TEA-008, FR-TEA-008, BR-002/012/030/031/045, API-TEA-HISTORY-001/002 | Xem thời điểm và tóm tắt báo cáo, mở chi tiết snapshot và kết quả đúng tại thời điểm phân tích. | **Một phần.** Có API danh sách/chi tiết theo lớp và dialog. Backend đã trả inputSnapshot và analysisResult lưu sẵn. | Dialog chưa hiển thị inputSnapshot, progressIssues và attentionGroups. UI đang đọc weakTopics dạng chuỗi trong khi hợp đồng R3 dùng object. Danh sách UI chỉ lấy trang mặc định dù API có phân trang. P2 xử lý cả lỗi 403/404 và đường vào từ thao tác lưu. |

**Tổng hợp sáu màn hình** Có 3 màn hình đủ chức năng chính (001, 003, 004), 2 màn hình triển khai một phần (002, 006) và 1 màn hình chưa có luồng nghiệp vụ (005). Các trạng thái phụ còn thiếu ở danh sách và chi tiết sinh viên được ghi trong từng dòng.

### Chức năng dùng chung của Teacher

| Màn hình hoặc hành động | Chức năng | Tình trạng và việc tiếp theo |
|---|---|---|
| **SCR-COM-001 — Đăng nhập** · UC-COM-001, UI-REQ-002 | Đăng nhập và về /giao-vien/lop-hoc theo vai trò. | Có luồng dùng chung và kịch bản Teacher trong e2e/teacher.spec.ts. |
| **SCR-COM-002 — Hồ sơ cá nhân** · UC-COM-004 | Xem hồ sơ cá nhân và quay lại trang chính của Teacher. | Có liên kết Hồ sơ ở TeacherNavigation và test đường quay về. |
| **Đăng xuất** · UC-COM-002 | Kết thúc phiên từ sidebar và quay về /dang-nhap. | TeacherNavigation đã gọi logout và chuyển trang. |
| **SCR-FB-001 — Gửi phản hồi** · UC-FB-001, FR-FB-001, BR-013/014/031, API-FB-001 | Gửi phản hồi có tag và nội dung để Admin xem và phân tích. | **Đã triển khai cho Teacher và Student.** Route dùng chung cho hai vai trò, giao diện hiện đúng ngữ cảnh và Teacher có mục sidebar. |

## 2. Lộ trình dự kiến

| Thứ tự | Công việc | Tiêu chí hoàn thành |
|---|---|---|
| **P1 — Phân tích và đề xuất** | Trong apps/api/src/teacher, thêm POST analysis. Tái sử dụng cách tính metric/rule từ TeacherService, kiểm tra Teacher–Class và dữ liệu tối thiểu trước dispatch. Dùng runtime gateway, schema validator và attempt log hiện có. Sau output hợp lệ, lưu snapshot/result vào context và trả analysisRef cùng expiresAt. Trong apps/web/app/giao-vien, thêm route phan-tich-ai, tab trong class-navigation.tsx và CTA trong class-dashboard.tsx. Hiển thị số liệu backend, trạng thái ready/processing và 5 nhóm kết quả. Cập nhật OpenAPI và hợp đồng sinh tự động theo ADR-CONTRACT-001. | Lớp có ít nhất một AssessmentResult hợp lệ hoặc một current StudyPlan có StudyTask mới đủ điều kiện phân tích. Lớp thiếu dữ liệu trả 422 INSUFFICIENT_DATA mà không dispatch hay ghi attempt log. CR-002 áp dụng preflight và AI_INPUT_TOO_LARGE khi vượt sức chứa. Một lần dispatch trả cả phân tích lẫn đề xuất và ghi attempt log. Lỗi runtime/output hiển thị đúng mã, với nút thử lại khi an toàn. Lỗi vượt sức chứa có thông báo riêng. Kiểm thử quyền, preflight, số lần gọi/log, output và trạng thái UI. |
| **P2 — Lưu và đọc lại báo cáo** | Bổ sung POST analysis-reports trong TeacherController và nghiệp vụ trong module Teacher. Kiểm tra quyền, resolve analysisRef theo Teacher/Class và lưu snapshot/result từ context backend. Thêm nút lưu và CTA Xem lịch sử. Sửa class-history.tsx để đọc inputSnapshot, weakTopics dạng object, progressIssues, attentionGroups và recommendations, xử lý dữ liệu báo cáo hiện có, mở thêm các trang qua meta của API và phân biệt lỗi 403/404. Dùng cùng lớp dữ liệu REST và hợp đồng sinh tự động cho hai màn hình. | Request lưu chỉ gửi analysisRef. Lần đầu trả 201 và Location, replay trả 200 cùng report. Tạo report, ghi replay và consume context nguyên tử, lỗi DB rollback để có thể thử lại. Test reference sai/hết hạn, lưu đồng thời, quyền lớp và đọc snapshot cũ sau khi dữ liệu lớp thay đổi. History mở/đóng chi tiết cùng màn hình, hiển thị từ dữ liệu đã lưu và không gọi AI. |
| **P3 — Hoàn thiện trạng thái màn hình đọc** | Trong dashboard, danh sách và chi tiết sinh viên, dùng mã lỗi từ auth/api để phân biệt không có quyền, tài nguyên không tìm thấy và lỗi có thể thử tải lại theo từng màn hình. Giữ các trạng thái tải, rỗng và N/A. Bổ sung vào teacher-ui.test.tsx và teacher.spec.ts theo phạm vi. | Có ca xác nhận Teacher chỉ thấy lớp được phân công, gặp thông báo phù hợp ở lớp bị từ chối và chi tiết sinh viên ngoài lớp/không tìm thấy. Quy tắc backend dùng số gốc trước khi làm tròn. Kiểm tra dữ liệu thiếu và ngưỡng 60 điểm, 50%, 2 task quá hạn, 20 điểm phần trăm. |
| **P4 — Mở gửi phản hồi cho Teacher** | Trong apps/web/app/phan-hoi/gui, cho Teacher dùng form/API hiện có với đúng shell và điều hướng theo vai trò. Thêm mục Gửi phản hồi trong teacher-navigation.tsx. Có thể thực hiện độc lập với P1–P3. | Teacher ACTIVE mở được form từ sidebar, gửi tag/nội dung hợp lệ thành công và thấy phản hồi xác nhận. UI xử lý lỗi validation/gửi thất bại. Kiểm thử cả Student và Teacher, giữ quyền API theo baseline. |

P1 cung cấp analysisRef để P2 hoàn thiện luồng từ Phân tích AI đến Lịch sử. Kiểm thử tích hợp PostgreSQL tập trung vào phân quyền, rollback, replay và dữ liệu snapshot. Kiểm thử E2E nghiệm thu từ đăng nhập, chọn lớp, phân tích, lưu và xem báo cáo đã lưu. Khi triển khai, chạy các gate của repo gồm pnpm verify:baseline, pnpm lint, pnpm typecheck, pnpm test, pnpm build, pnpm test:integration và pnpm test:e2e theo phạm vi thay đổi.

## 3. Căn cứ đối chiếu

- [Wireframe Teacher](../baseline/Wireframe_Screen_Specification_v1.1_baseline_final.md#scr-tea-001--danh-sách-lớp), [SRS](../baseline/SRS_v1.6_baseline_final.md), [Use Case Specification](../baseline/Use_Case_Specification_v1.2_baseline_rev1.md), [Business Rules](../baseline/Business_Rules_v1.4_baseline_rev1.md).
- [API Specification](../baseline/API_Specification_v1.5_baseline_final.md), [AI Contract](../baseline/AI_Contract_v1.0_baseline_final.md), [CR-002](../baseline/Change_Request_CR-002_AI_Input_Capacity_and_Runtime_Failure_Semantics_v1.0_approved.md), [Kiến trúc hệ thống](../baseline/System_Architecture_and_Technology_Stack_v1.1_baseline.md).
- [Kế hoạch Teacher Phase 1](../superpowers/plans/2026-11-12-teacher-phase-1.md), [Teacher API](../../apps/api/src/teacher/teacher.controller.ts), [Teacher service](../../apps/api/src/teacher/teacher.service.ts), [History service](../../apps/api/src/teacher/teacher-history.service.ts), [Điều hướng lớp](../../apps/web/app/giao-vien/class-navigation.tsx).
- [Kiểm thử UI Teacher](../../apps/web/app/giao-vien/teacher-ui.test.tsx), [Kiểm thử tích hợp Teacher](../../apps/api/test/teacher.integration-spec.ts), [Kịch bản E2E Teacher](../../apps/web/e2e/teacher.spec.ts), [Trang gửi phản hồi](../../apps/web/app/phan-hoi/gui/page.tsx), [Feedback service](../../apps/api/src/feedback/feedback.service.ts).

## 4. Kiểm tra trong lần rà soát

- UI Teacher qua Vitest: 8/8 ca đạt.
- TeacherService qua Jest: 9/9 ca đạt.
- Đủ sáu ID màn hình và các đường dẫn nguồn trong bảng. Cả 12 hash baseline khớp manifest khi chuẩn hóa CRLF sang LF trong bộ nhớ để đối chiếu trên Windows.
- Chưa chạy integration PostgreSQL, E2E hoặc các gate toàn repo trong lần rà soát tài liệu này.

## 5. Phần triển khai độc lập và tiêu chí nghiệm thu UI

P1 phụ thuộc AiGateway và capacity profile tương ứng để tạo analysisRef hợp lệ qua luồng thật. API lưu P2 có thể kiểm chứng độc lập bằng context do backend tạo trong fixture kiểm thử. Luồng lưu trên giao diện cần P1 để tạo reference. Căn cứ tại [kế hoạch AI Foundation, Task 4B và Task 6](../superpowers/plans/2026-11-07-ai-foundation-implementation.md) và [hướng dẫn AI trên Windows](ai-runtime/AI_LOCAL_WINDOWS_SETUP.md). Lịch sử P2 dùng báo cáo đã lưu và có thể kiểm thử độc lập. P3 dùng các endpoint GET hiện có.

| Mã | Thao tác nghiệm thu | Kết quả quan sát trên UI |
|---|---|---|
| UI-P1-01 | Giáo viên mở lớp được phân công, bấm tab hoặc CTA Phân tích AI. | Route phân tích hiển thị tên lớp, metric backend và nút chạy. Khi gửi yêu cầu có thông báo đang xử lý và nút chạy bị vô hiệu hóa trong lúc chờ. |
| UI-P1-02 | Chạy với dữ liệu hợp lệ, thiếu dữ liệu, vượt capacity hoặc runtime lỗi theo từng ca. | Ca hợp lệ có tóm tắt, chủ đề yếu, vấn đề tiến độ, nhóm cần chú ý và đề xuất. Ca thiếu dữ liệu hoặc vượt capacity có thông báo riêng. Ca lỗi runtime/output báo lỗi và cho thử lại khi an toàn. Chỉ kết quả hợp lệ có thao tác lưu. |
| UI-P2-01 | Bấm lưu trên kết quả hợp lệ, kiểm tra thành công, context hết hạn và DB lỗi theo từng ca. | Khi đang lưu, nút bị vô hiệu hóa. Thành công hiển thị liên kết Xem lịch sử. Context hết hạn yêu cầu phân tích lại. Lỗi DB hiển thị phản hồi lỗi và cho thử lưu lại. |
| UI-P2-02 | Mở lịch sử, bấm Xem chi tiết trên một báo cáo đã lưu, sau đó đóng. | Thấy thời điểm, snapshot lúc phân tích và nội dung báo cáo ở chế độ chỉ đọc. Đóng quay về danh sách. Báo cáo cũ có chủ đề dạng chuỗi vẫn mở được. |
| UI-P2-03 | Xem lớp chưa có báo cáo, chuyển trang khi có nhiều báo cáo, mở báo cáo bị 403 hoặc 404. | Thấy thông báo danh sách trống, chuyển đúng trang với trạng thái tải, lỗi thiếu quyền hoặc không tìm thấy báo cáo. Lỗi tạm thời có nút Thử lại. |
| UI-P3-01 | Mở tổng quan, danh sách sinh viên hoặc chi tiết sinh viên ở lớp không được phân công. | Hiển thị thông báo thiếu quyền. Nếu lớp hoặc sinh viên không tìm thấy, hiển thị thông báo theo tài nguyên. Lỗi mạng/5xx hiển thị nút Thử lại. |
| UI-P3-02 | Mở lớp chưa có kết quả hoặc sinh viên chưa có kế hoạch. | Metric thiếu hiện N/A, các danh sách rỗng có thông báo phù hợp. Các nút Xem vẫn dẫn đúng chi tiết khi có sinh viên. |

### Thứ tự sửa và kiểm thử phần độc lập

1. Bổ sung ca lỗi 403, 404, lỗi tạm thời trong teacher-ui.test.tsx và chạy để xác nhận trạng thái hiện tại. Mở rộng TeacherError trong teacher-ui.tsx để dùng ApiError và ngữ cảnh tài nguyên, ẩn nút thử tải cho 403/404. Áp dụng tại class-dashboard.tsx, class-students.tsx và student-detail.tsx. Chạy lại ca kiểm thử.
2. Bổ sung ca lịch sử với fixture weakTopics dạng object, progressIssues, attentionGroups, snapshot, phân trang và lỗi chi tiết. Trong class-history.tsx, dùng query key chứa số trang và meta để điều hướng, hiển thị snapshot và nội dung đã lưu với kiểu dữ liệu kiểm tra tại UI, giữ tương thích báo cáo cũ. Dùng TeacherError từ bước 1. Chạy lại ca kiểm thử.
3. Chạy bộ kiểm thử Teacher UI, lint và typecheck web. Kiểm tra diff, scope và đối chiếu từng ca nghiệm thu. Hai ca UI-P1-01/02 và UI-P2-01 cần endpoint nghiệp vụ tương ứng để nghiệm thu.

### Chi tiết thực thi phần giao diện độc lập

**Tệp và giao diện.** TeacherError nhận thêm error?: unknown và notFoundMessage?: string. Dùng ApiError.status hiện có. Mỗi màn hình đọc truyền query.error và tên tài nguyên. ClassHistory tiếp tục dùng TeacherHistoryResponseDto và TeacherHistoryDetailDto. GET /teacher/classes dùng TeacherClassesResponseDto để lấy tên lớp được phân công, giữ nút quay lại Lớp học và hiển thị mã lớp khi metadata chưa có. Truy vấn metadata độc lập để lỗi tên lớp không che kết quả lịch sử.

**P3.** Trong apps/web/app/giao-vien/teacher-ui.test.tsx, giữ ApiError thật bằng mock một phần module auth/api. Render lần lượt ClassDashboard, ClassStudents và TeacherStudentDetail với mock 403, 404 và 500. Dùng expect(await screen.findByRole('alert')).toHaveTextContent(...) kiểm tra nội dung theo tài nguyên. Với 403/404 dùng expect(screen.queryByRole('button', { name: 'Thử lại' })).not.toBeInTheDocument(). Với 500 bấm Thử lại và xác nhận apiRequest được gọi lần hai. Chạy pnpm --filter @dacn/web test app/giao-vien/teacher-ui.test.tsx và xác nhận thất bại do thông báo hiện tại. Sửa teacher-ui.tsx, lop-hoc/[classId]/tong-quan/class-dashboard.tsx, lop-hoc/[classId]/sinh-vien/class-students.tsx, lop-hoc/[classId]/sinh-vien/[studentId]/student-detail.tsx. Giữ lỗi mặc định cho các caller cũ. Chạy lại cùng lệnh đến khi pass.

**P2 đọc lịch sử.** Trong cùng file test, mô phỏng API lớp và GET danh sách lịch sử bằng mock theo đường dẫn. Mock trang 1 có totalPages = 2, bấm Trang sau và xác nhận GET /teacher/classes/cls-1/analysis-reports?page=2. Bấm Xem chi tiết kiểm tra dialog có tiêu đề, nhãn Chế độ chỉ đọc, snapshot studentCount, weakTopics dạng object, progressIssues và attentionGroups. Ca riêng xác nhận weakTopics dạng chuỗi cũ. Mock 403/404 khi tải chi tiết, kiểm tra thông báo và nút Đóng, sau đó danh sách vẫn hiển thị. Xác nhận các request cả luồng đều là GET metadata/list/detail. Chạy lệnh test trên để xác nhận thất bại trước khi sửa. Sửa lop-hoc/[classId]/lich-su-phan-tich/class-history.tsx. Trang đầu giữ URL mặc định, trang sau dùng query page theo API, query key chứa page. Hiển thị giá trị snapshot đã lưu, nhận studentCount cho số sinh viên, chỉ đọc field đúng kiểu, hiển thị N/A khi giá trị thiếu. Hiển thị những metric snapshot được baseline quy định trong mục riêng. Weak topic dạng object hiển thị topicName nếu có, hoặc tra theo topicId trong topicAverageScores của snapshot, rồi fallback topicId. Render danh sách hoặc văn bản React, tránh HTML từ dữ liệu. Với phân trang, dùng meta.page và meta.totalPages, không cho đi ngoài khoảng hợp lệ. Chạy lại lệnh test. Chạy pnpm --filter @dacn/web lint và pnpm --filter @dacn/web typecheck trước khi kiểm tra diff và review phần đã sửa.

**P3 RED.** Thêm vào suite Teacher UI, với ApiError thật qua partial module mock.

```tsx
it('shows access denied on the class dashboard', async () => {
  vi.mocked(apiRequest).mockRejectedValueOnce(new ApiError(403, 'FORBIDDEN_RESOURCE', 'Forbidden'));
  renderQuery(<ClassDashboard classId="cls-1" />);
  expect(await screen.findByRole('alert')).toHaveTextContent('Bạn không có quyền truy cập dữ liệu này.');
  expect(screen.queryByRole('button', { name: 'Thử lại' })).not.toBeInTheDocument();
});
```

RED dự kiến báo khác nội dung alert. GREEN thêm logic sau vào TeacherError và chỉ render nút khi canRetry. Các caller còn lại theo mô tả P3 phía trên.

```tsx
const status = error instanceof ApiError ? error.status : undefined;
const canRetry = status !== 403 && status !== 404;
const errorMessage = status === 403
  ? 'Bạn không có quyền truy cập dữ liệu này.'
  : status === 404 ? notFoundMessage : message;
```

**P2 lịch sử RED.** Mở rộng ca renders saved analysis history hiện có sau khi trang 1 đã hiển thị. Fixture trang 1 có meta.totalPages = 2. Ca này RED tại nút Trang sau cho đến khi có phân trang.

```tsx
fireEvent.click(screen.getByRole('button', { name: 'Trang sau' }));
await waitFor(() => expect(apiRequest).toHaveBeenCalledWith('/teacher/classes/cls-1/analysis-reports?page=2'));
```

**P2 lịch sử GREEN.** Áp dụng vào query hiện tại và render điều khiển theo meta. Điều khiển Trang trước/Trang sau đặt state bằng meta.page trừ/cộng 1, vô hiệu hóa ở biên. Truyền lỗi sang TeacherError như P3. Với snapshot, kiểm tra kiểu trước khi hiển thị, ví dụ:

```tsx
const [page, setPage] = useState(1);
const reportsPath = `/teacher/classes/${classId}/analysis-reports`;
const query = useQuery({
  queryKey: ['teacher', 'class', classId, 'history', page],
  queryFn: () => apiRequest<HistoryListResponse>(page === 1 ? reportsPath : `${reportsPath}?page=${page}`),
  retry: false,
});
```

```tsx
const studentCount = typeof report.inputSnapshot.studentCount === 'number'
  ? report.inputSnapshot.studentCount
  : 'N/A';
```

Dùng các bước và lệnh ở trên cho RED, GREEN, lint, typecheck và review. Ca chi tiết kiểm tra các nhóm kết quả bằng nội dung fixture hiển thị trong dialog, với báo cáo dạng chuỗi cũ dùng cùng dialog.

### P2 API lưu độc lập

**Tệp.** Thêm teacher-report.service.ts và teacher-report.dto.ts trong apps/api/src/teacher, đăng ký trong teacher.module.ts, thêm POST trong teacher.controller.ts. Sửa apps/api/test/teacher.integration-spec.ts và sinh lại packages/contracts bằng pnpm contracts:generate. DTO nhận analysisRef dạng chuỗi không rỗng. Response dùng replayed, id, classId, createdAt theo API §8.6.

**RED.** Seed TemporaryContext TEACHER_CLASS_ANALYSIS OPEN, resourceKey = class:<classId>, ownerUserId là Teacher của lớp, expiresAt và retentionUntil ở tương lai. payload là { inputSnapshot, analysisResult }. Trong test Teacher PostgreSQL, dùng auth/header phía suite hiện có rồi gửi cùng opaqueRef hai lần song song. So sánh sort status bằng [200, 201], so sánh hai body.id, header Location của 201 và count report tăng đúng một. Kiểm tra chi tiết report bằng GET hiện có và so sánh snapshot/result. Ca 409 kiểm tra riêng reference OPEN hết hạn, sai owner, sai resource, sai type và replay hết retention. Ca 403 kiểm tra lớp ngoài quyền. Ca replay CONSUMED sau expiresAt nhưng trong retention trả đúng 200 và report ID cũ. Gây lỗi ghi context sau insert trong test PostgreSQL bằng mock callback transaction bọc transaction thật, kiểm tra report count và trạng thái OPEN được giữ sau rollback. Chạy pnpm test:integration với PostgreSQL test của repo. Trước khi có route, ca tạo nhận 404.

**GREEN.** Kiểm tra assertTeacher và assertStoredResourceId trước giao dịch. Trong READ COMMITTED, khóa row Class theo ID trước bằng SELECT teacher_id FROM classes WHERE id = ${classId}::uuid FOR SHARE và kiểm tra quyền trên chính row đã khóa. Nếu thiếu lớp trả RESOURCE_NOT_FOUND, nếu khác teacher trả FORBIDDEN_RESOURCE. Sau đó khóa row bằng truy vấn tham số hóa SELECT opaque_ref FROM temporary_contexts WHERE opaque_ref = <analysisRef> FOR UPDATE, sau đó đọc bằng Prisma. Context sai type, owner, resource hoặc hết hạn theo trạng thái trả CONTEXT_INVALID_OR_EXPIRED, 409. CONSUMED trong retention trả cùng kết quả với replayed true sau khi kiểm tra type, owner, resource và replayResult hợp lệ. OPEN còn TTL đọc snapshot/result trong payload, tạo report, ghi replayResult, consumedAt và retentionUntil = max(expiresAt, consumedAt + 10 phút). Lỗi persist phải làm giao dịch rollback. Controller dùng response passthrough để trả 201/Location lần đầu và 200 khi replay. Thêm unit test với tx mock ném lỗi sau create, xác nhận service không trả success; nghiệm thu rollback bằng PostgreSQL nếu môi trường hỗ trợ. Chạy lại integration, unit, typecheck và contracts:check.

```ts
await tx.$queryRaw`SELECT opaque_ref FROM temporary_contexts WHERE opaque_ref = ${analysisRef} FOR UPDATE`;
const context = await tx.temporaryContext.findUnique({ where: { opaqueRef: analysisRef } });
```

```ts
expect(responses.map((response) => response.status).sort()).toEqual([200, 201]);
expect(responses[0].body.id).toEqual(responses[1].body.id);
```

## 6. Kết quả triển khai đợt P1–P3

| Hạng mục | Trạng thái | Bằng chứng |
|---|---|---|
| P1 phân tích và đề xuất | Bị chặn ở phần chạy runtime | Task 4B chưa có capacity profile được phê duyệt và Task 6 chưa có AiGateway. Các ca UI-P1-01/02 ở trên là tiêu chí nghiệm thu của luồng thật khi hai phụ thuộc này hoàn thành. |
| P2 lưu báo cáo | API đã triển khai | POST analysis-reports nhận context có sẵn từ backend. PostgreSQL kiểm tra một lần tạo khi gửi đồng thời, 201 và Location, 200 replay, lỗi quyền và context, rollback và thử lưu lại. UI-P2-01 còn phụ thuộc P1. |
| P2 đọc lịch sử | Đã triển khai | Lớp hiện tại, danh sách có phân trang, chi tiết chỉ đọc gồm snapshot và các nhóm kết quả lưu sẵn. Kiểm thử cả 403/404 và báo cáo cũ. |
| P3 màn hình đọc | Đã triển khai | Dashboard, danh sách và chi tiết sinh viên phân biệt lỗi quyền, không tìm thấy và lỗi có thể tải lại. Kiểm thử hồi quy hợp đồng GET theo R3. |

**Kiểm tra đã đạt** 16 ca UI Teacher, 23 ca tích hợp Teacher trên PostgreSQL test, E2E riêng của Teacher, lint, typecheck, build, unit test toàn repo, kiểm tra OpenAPI sinh tự động và 12 hash manifest R3 sau chuẩn hóa CRLF trong bộ nhớ.

Bộ tích hợp toàn repo đạt 78/79 ca. Ca seed dùng dữ liệu có sẵn thất bại vì hạn của một task nằm ngoài khoảng ngày StudyPlan. Suite Teacher đạt đủ 23 ca trong cùng lần chạy. Bộ E2E toàn repo lần đầu đạt 8/9 do selector điểm trung bình trùng nội dung. Sau khi sửa kịch bản, E2E riêng của Teacher đã đạt.

## 7. Checklist nghiệm thu giao diện Teacher

Ghi **Đạt** khi quan sát đủ kết quả trong dòng, **Không đạt** khi có sai khác, hoặc **Chờ** khi thiếu chức năng hay dữ liệu kiểm thử. Mỗi ca lỗi cần dùng một fixture phù hợp hoặc mô phỏng đúng phản hồi API. Các ca mô phỏng xác nhận cách giao diện phản hồi. Các ca đánh dấu **Chờ P1** cần chạy lại với API phân tích và lưu thật trước khi nghiệm thu luồng hoàn chỉnh.

### P1 · Phân tích lớp bằng AI · SCR-TEA-002/005

| Mã | Điều kiện và thao tác | Kết quả đạt trên giao diện | Trạng thái |
|---|---|---|---|
| P1-UI-01 | Đăng nhập Teacher, mở lớp A được phân công. Từ Tổng quan bấm **Phân tích AI**. Lặp lại bằng tab cùng tên. | Cả hai mở /giao-vien/lop-hoc/{classId}/phan-tich-ai của lớp A. Tab Phân tích AI đang được chọn. Thấy tên lớp, sĩ số, điểm trung bình, tỷ lệ hoàn thành và tín hiệu cảnh báo do backend cung cấp. Có nút **Phân tích lớp bằng AI**. | Chờ P1 |
| P1-UI-02 | Dùng lớp có điểm đánh giá hợp lệ. Bấm **Phân tích lớp bằng AI** hai lần nhanh khi phản hồi được làm chậm. | Xuất hiện trạng thái đang phân tích. Nút chạy bị vô hiệu hóa trong lúc chờ. Sau khi thành công, giao diện hiển thị một kết quả gồm **Tóm tắt**, **Chủ đề yếu**, **Vấn đề tiến độ**, **Nhóm cần chú ý** và **Đề xuất**. Nút **Lưu báo cáo** xuất hiện. | Chờ P1 |
| P1-UI-03 | Dùng lớp chưa có điểm nhưng có ít nhất một sinh viên có kế hoạch hiện tại và một nhiệm vụ. Bấm phân tích. | Giao diện vẫn cho chạy phân tích. Điểm trung bình thiếu dữ liệu hiện **N/A**. Kết quả hợp lệ đi đến cùng trạng thái thành công như P1-UI-02. | Chờ P1 |
| P1-UI-04 | Dùng lớp không có kết quả đánh giá hợp lệ và không có nhiệm vụ trong kế hoạch hiện tại. Bấm phân tích. | Thông báo riêng rằng dữ liệu lớp chưa đủ và nêu loại dữ liệu cần bổ sung. Không xuất hiện kết quả, nút **Lưu báo cáo** hay nút thử lại dành cho lỗi dịch vụ. | Chờ P1 |
| P1-UI-05 | Mô phỏng phản hồi vượt sức chứa, sau đó kiểm tra riêng timeout, runtime lỗi và kết quả AI không hợp lệ. | Vượt sức chứa có thông báo riêng về giới hạn xử lý. Lỗi runtime, timeout hoặc output không hợp lệ có panel lỗi, kết thúc trạng thái đang xử lý và cho thử lại khi an toàn. Kết quả lỗi không mở thao tác lưu. | Chờ P1 |
| P1-UI-06 | Dán URL phân tích của lớp B mà Teacher không được phân công. | Giao diện báo thiếu quyền và không hiển thị số liệu lớp B, nút phân tích hay nút lưu. | Chờ P1 |

### P2 · Lưu báo cáo và xem lịch sử · SCR-TEA-005/006

| Mã | Điều kiện và thao tác | Kết quả đạt trên giao diện | Trạng thái |
|---|---|---|---|
| P2-UI-01 | Sau khi phân tích thành công, bấm **Lưu báo cáo** hai lần nhanh khi phản hồi được làm chậm. | Có trạng thái đang lưu và nút lưu bị vô hiệu hóa. Khi lưu xong, thấy thông báo thành công và nút **Xem lịch sử**. Bấm nút mở lịch sử đúng lớp và thấy một dòng mới tương ứng với lần lưu. | Chờ P1 để nghiệm thu UI |
| P2-UI-02 | Mở kết quả có reference hết hạn, rồi bấm **Lưu báo cáo**. | Thấy thông báo kết quả phân tích đã hết hiệu lực và cần chạy lại. Không có thông báo thành công hay báo cáo mới trong lịch sử. | Chờ P1 để nghiệm thu UI |
| P2-UI-03 | Mô phỏng lỗi lưu DB một lần với reference còn hiệu lực. Bấm lưu, sau đó thử lại khi lỗi đã hết. | Lần đầu báo lỗi lưu và giữ kết quả phân tích để giáo viên thử lại. Lần sau hiển thị thành công, lịch sử có đúng một báo cáo mới. | Chờ P1 để nghiệm thu UI |
| P2-UI-04 | Trong lớp có báo cáo đã lưu, mở tab **Lịch sử báo cáo AI**. Làm chậm phản hồi danh sách. | Thấy “Đang tải lịch sử báo cáo…”. Khi tải xong, thấy tên lớp, thời điểm lập và tóm tắt từng báo cáo. Báo cáo mới hơn nằm phía trên. Mỗi dòng có **Xem chi tiết**. | Có thể nghiệm thu |
| P2-UI-05 | Chuẩn bị 21 báo cáo trong cùng lớp, với giới hạn mặc định 20 báo cáo mỗi trang. Bấm **Trang sau**, rồi **Trang trước**. | Trang 1 hiện “Trang 1 / 2”, **Trang trước** bị vô hiệu hóa. Trang 2 còn một báo cáo và **Trang sau** bị vô hiệu hóa. Quay lại trang 1 thấy lại 20 báo cáo của lớp. | Có thể nghiệm thu |
| P2-UI-06 | Bấm **Xem chi tiết** ở một dòng. Làm chậm phản hồi chi tiết, sau đó bấm **Đóng**. | Hộp thoại có “Đang tải chi tiết báo cáo…”, sau đó hiện thời điểm tạo và **Chế độ chỉ đọc**. Phần **Dữ liệu tại thời điểm phân tích** hiện sĩ số, điểm, tỷ lệ hoàn thành, nhiệm vụ quá hạn, điểm theo chủ đề, sinh viên cần chú ý và cảnh báo tiến độ. Hiện các nhóm kết quả có trong báo cáo. **Đóng** giữ nguyên lớp và trang danh sách. | Có thể nghiệm thu |
| P2-UI-07 | Dùng báo cáo có snapshot ghi 12 sinh viên nhưng dữ liệu lớp hiện tại đã là 13. Mở báo cáo. Lặp lại với báo cáo cũ có chủ đề lưu dạng chuỗi. | Báo cáo đầu vẫn hiển thị **12**. Báo cáo cũ vẫn hiện tên chủ đề. Hộp thoại chỉ có thao tác xem và đóng, không có nút sửa, xóa hoặc chạy lại AI. | Có thể nghiệm thu |
| P2-UI-08 | Mở lịch sử lớp chưa từng lưu báo cáo. | Hiện “Lớp học này chưa có báo cáo phân tích nào được lưu.” Không có dòng báo cáo, nút **Xem chi tiết** hay bộ phân trang. | Có thể nghiệm thu |
| P2-UI-09 | Mở lịch sử lớp ngoài quyền. Kiểm tra riêng trường hợp API chi tiết trả 403 hoặc 404 sau khi bấm **Xem chi tiết**. | Với 403, hiện “Bạn không có quyền truy cập dữ liệu này.” Với chi tiết 404, hiện “Không tìm thấy báo cáo.” Không có nút **Thử lại** cho hai lỗi này. **Đóng** hộp thoại quay lại danh sách. | Có thể nghiệm thu |
| P2-UI-10 | Mô phỏng lỗi mạng hoặc HTTP 500 khi tải danh sách hoặc chi tiết. Khôi phục kết nối rồi bấm **Thử lại**. | Thấy “Không thể tải dữ liệu. Kiểm tra kết nối rồi thử lại.” Sau khi thử lại thành công, giao diện hiện đúng danh sách hoặc báo cáo đang mở. | Có thể nghiệm thu |

### P3 · Tổng quan, danh sách và chi tiết sinh viên · SCR-TEA-002/003/004

| Mã | Điều kiện và thao tác | Kết quả đạt trên giao diện | Trạng thái |
|---|---|---|---|
| P3-UI-01 | Mở lần lượt Tổng quan lớp, Danh sách sinh viên và Chi tiết sinh viên. Làm chậm từng phản hồi. | Trong lúc chờ, thấy lần lượt “Đang tải dữ liệu bảng theo dõi…”, “Đang tải danh sách sinh viên…” và “Đang tải thông tin chi tiết sinh viên…”. Sau khi phản hồi thành công, trạng thái tải nhường chỗ cho dữ liệu. | Có thể nghiệm thu |
| P3-UI-02 | Mở lớp có sinh viên nhưng chưa có điểm đánh giá và chưa có kế hoạch hiện tại. | Tổng quan vẫn hiện sĩ số. Điểm trung bình và tỷ lệ hoàn thành hiện **N/A**. Thấy “Chưa có điểm theo chủ đề.” và “Chưa có cảnh báo tiến độ học tập.” Danh sách và chi tiết sinh viên cũng hiện **N/A** ở chỉ số chưa có dữ liệu. | Có thể nghiệm thu |
| P3-UI-03 | Mở Danh sách sinh viên của lớp chưa có thành viên. Sau đó thử lớp có thành viên và bấm **Xem chi tiết** ở một dòng. | Lớp trống hiện “Lớp học hiện chưa có sinh viên nào.” Lớp có dữ liệu mở đúng hồ sơ của sinh viên được chọn, có **Chế độ chỉ đọc** và liên kết **Quay lại danh sách sinh viên**. | Có thể nghiệm thu |
| P3-UI-04 | Dùng fixture với điểm chủ đề 59 và 60, tỷ lệ hoàn thành 49% và 50%, số task quá hạn 1 và 2, chênh lệch tiến độ 20 và 21 điểm phần trăm. Cô lập từng điều kiện khi đối chiếu. | Chủ đề 59 thuộc danh sách yếu, chủ đề 60 thì không. Sinh viên được đánh dấu cần chú ý khi một trong các điều kiện là điểm trung bình dưới 60, hoàn thành dưới 50% hoặc có ít nhất 2 nhiệm vụ quá hạn. Chênh lệch 21 điểm phần trăm có cảnh báo tiến độ, mức 20 thì không. | Có thể nghiệm thu |
| P3-UI-05 | Mở trực tiếp Tổng quan, Danh sách sinh viên và Chi tiết sinh viên của lớp ngoài quyền. | Cả ba hiện “Bạn không có quyền truy cập dữ liệu này.” Không thấy số liệu, danh sách hay hồ sơ của lớp ngoài quyền. Không có nút **Thử lại**. | Có thể nghiệm thu |
| P3-UI-06 | Mở Tổng quan hoặc Danh sách sinh viên với classId không tồn tại. Trong lớp có quyền, mở chi tiết bằng studentId không tồn tại hoặc không thuộc lớp. | Hai màn hình cấp lớp hiện “Không tìm thấy lớp học.” Trang chi tiết hiện “Không tìm thấy sinh viên trong lớp này.” Từ chi tiết, liên kết quay lại mở đúng danh sách của lớp. Không có nút **Thử lại**. | Có thể nghiệm thu |
| P3-UI-07 | Mô phỏng lỗi mạng hoặc HTTP 500 ở từng màn hình đọc. Khôi phục API và bấm **Thử lại**. | Hiện thông báo lỗi tải dữ liệu và nút **Thử lại**. Sau khi tải thành công, dữ liệu đúng lớp hoặc đúng sinh viên xuất hiện trên cùng route. | Có thể nghiệm thu |

## 8. P4 · Gửi phản hồi cho Teacher

**Phạm vi** SCR-FB-001, UC-FB-001, FR-FB-001, BR-013/014/031, API-FB-001. Route /phan-hoi/gui cho phép Teacher và Student ACTIVE gửi phản hồi. Admin không có quyền sử dụng.

| Mã | Điều kiện và thao tác | Kết quả đạt trên giao diện |
|---|---|---|
| P4-UI-01 | Đăng nhập Teacher ACTIVE, mở menu sidebar **Gửi phản hồi**. | Mở /phan-hoi/gui. Menu có trạng thái trang hiện tại. Đầu trang nhận diện “Giáo viên · Giảng dạy”. Sidebar còn Hồ sơ và Đăng xuất. |
| P4-UI-02 | Để trống form và bấm **Gửi phản hồi**. | Hiện lỗi cạnh từng trường bắt buộc: “Chọn nhóm phản hồi.”, “Chọn mức đánh giá từ 1 đến 5.”, “Nội dung phản hồi không được để trống.” Không phát sinh POST. |
| P4-UI-03 | Chọn tag “AI hỗ trợ”, rating 5, nhập nội dung có khoảng trắng đầu/cuối, rồi gửi. | Đang gửi… vô hiệu hóa nút. POST /api/v1/feedback gửi đúng tag AI_PERFORMANCE, rating 5 và nội dung. Phản hồi 201 hiện “Đã gửi phản hồi. Cảm ơn bạn!”, xóa tag, rating và nội dung, giữ nguyên route. |
| P4-UI-04 | Chọn từng tag trong danh sách và gửi với rating 1 rồi 5. | Nhãn được gửi đúng enum: AI hỗ trợ / AI_PERFORMANCE, Kế hoạch học tập / STUDY_PLAN, Giao diện & trải nghiệm / UI_UX, Kết quả & tiến độ học tập / LEARNING_ANALYTICS, Khác / OTHER. Rating gửi là số nguyên từ 1 đến 5. |
| P4-UI-05 | Mô phỏng lỗi server hoặc mất kết nối sau khi nhập form hợp lệ. | Hiện “Không thể gửi phản hồi. Vui lòng thử lại.” Giữ nguyên tag, rating và nội dung để người dùng thử lại. |
| P4-UI-06 | Mở /phan-hoi/gui bằng phiên Student ACTIVE và bằng phiên Administrator. | Student vẫn dùng được form với nhãn và sidebar Student. Administrator bị chuyển về trang chính theo vai trò và không thấy form. |
| P4-UI-07 | Giáo viên gửi phản hồi xong, xác nhận bản ghi trong API hoặc màn quản trị phản hồi. | Bản ghi gắn với userId của Teacher lấy từ phiên xác thực, không lấy userId từ form. |

**Kiểm thử tự động** Suite Teacher UI kiểm tra liên kết sidebar, nhãn Teacher, payload và success state. Suite Student feedback kiểm tra validation, gửi một lần, reset sau thành công và giữ dữ liệu khi lỗi. Integration API kiểm tra role Teacher lưu userId xác thực.

## 9. Giải pháp AI cho phân hệ Teacher

### Teacher sử dụng tính năng

1. Đăng nhập tài khoản Teacher ACTIVE và chọn lớp được phân công.
2. Xem tổng quan lớp để đối chiếu sĩ số, điểm theo chủ đề, tỷ lệ hoàn thành, nhiệm vụ quá hạn và cảnh báo do hệ thống tính.
3. Mở tab **Phân tích AI**, bấm **Phân tích lớp bằng AI** khi cần nhận xét và gợi ý hỗ trợ.
4. Đọc tóm tắt, chủ đề yếu, vấn đề tiến độ, nhóm sinh viên cần chú ý và đề xuất. Giáo viên dùng nội dung đó làm tài liệu tham khảo cho việc giảng dạy.
5. Bấm **Lưu báo cáo** để giữ kết quả. Mở **Lịch sử báo cáo AI** để xem snapshot và kết quả của lần phân tích.

AI không tự sửa điểm, kế hoạch học tập hay dữ liệu sinh viên. Backend là nguồn chuẩn cho số liệu và ngưỡng cảnh báo. Phân tích Teacher trả cả nhận xét và đề xuất trong cùng một lần gọi.

### Hệ thống lấy kết quả AI

1. Trình duyệt gọi NestJS qua endpoint `/api/v1/teacher/classes/{classId}/analysis`. Trình duyệt không gọi model hoặc Colab trực tiếp.
2. NestJS xác thực Teacher ACTIVE, kiểm tra quyền Teacher–Class, đọc dữ liệu lớp và tính metric/cảnh báo. Lớp cần ít nhất một AssessmentResult hợp lệ hoặc một StudyPlan hiện tại có StudyTask. Nếu thiếu, API trả `INSUFFICIENT_DATA` trước khi gọi runtime.
3. NestJS tạo input theo `teacher-class-analysis.input.schema.json`, chạy capacity preflight bằng profile đã được duyệt, rồi mới gửi request. Hệ thống không cắt dữ liệu lớp hoặc chia thành nhiều lượt để né giới hạn.
4. NestJS gọi AI Runtime qua gateway dùng chung. Runtime expose `POST /v1/infer` với task `TEACHER_CLASS_ANALYSIS`, envelope contractVersion 1.0 và schema của task. Runtime chỉ nhận JSON và không truy cập database.
5. Runtime trả kết quả gồm summary, weakTopics, progressIssues, attentionGroups và recommendations. NestJS kiểm tra envelope, JSON Schema, nội dung bắt buộc và ID tham chiếu. Metric luôn do backend cung cấp. Một lượt phân tích thành công có đúng một external attempt và một AIRequestLog.
6. NestJS trả kết quả đã kiểm tra cùng `analysisRef` opaque cho giao diện. Khi giáo viên lưu, client chỉ gửi reference. Backend lấy snapshot và kết quả từ TemporaryContext rồi lưu báo cáo. Trang lịch sử đọc snapshot đã lưu và không gọi AI.
7. Runtime có thể được triển khai trên Google Colab tự quản theo kiến trúc đã duyệt. URL/token runtime được cấu hình phía backend, không đưa vào trình duyệt.

### Trạng thái sẵn sàng AI Teacher

Schema và fixture tác vụ Teacher đã có trong repository. API phân tích trực tiếp và AiGateway chưa được triển khai. Kế hoạch AI Foundation đang khóa external dispatch cho đến khi có capacity profile phù hợp với task, được benchmark và phê duyệt. Vì vậy giao diện Teacher chưa thể nhận kết quả runtime thật. Để mở luồng, cần hoàn tất Task 4B và Task 6, sau đó nghiệm thu preflight, validation, logging và giao diện theo P1-UI-01 đến P1-UI-06. Không hiển thị fixture như kết quả AI thật.

### P4 đã triển khai

Route /phan-hoi/gui hiện cho phép Student và Teacher. Màn hình chọn navigation và nhãn vai trò theo phiên xác thực. Teacher mở form từ sidebar, gửi payload hiện có tới API-FB-001, nhận success confirmation và ở lại trang. Administrator vẫn bị chặn tại AuthenticatedHome. Đã thêm P4-UI-01 đến P4-UI-07 ở trên làm tiêu chí nghiệm thu.

**Xác minh P4** teacher-ui.test.tsx đạt 17/17; student-feedback.test.tsx đạt 3/3; E2E Teacher đăng nhập, mở menu phản hồi, gửi phản hồi thành công và tiếp tục lịch sử đạt 1/1; web lint và typecheck đạt. E2E chạy qua cổng kiểm thử riêng vì cổng mặc định đang được dùng.
