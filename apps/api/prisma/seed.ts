import * as argon2 from 'argon2';
import dotenv from 'dotenv';
import { Prisma, PrismaClient, Role, StudyPlanStatus, StudyTaskStatus, Priority, FeedbackTag } from '@prisma/client';
import { MVP_COURSE_ID } from '../src/common/mvp-course';

dotenv.config({ path: '../../.env' });
dotenv.config({ path: '../../.env.example' });

const prisma = new PrismaClient();
const fixedId = (prefix: string, suffix: number) => `${prefix}-0000-4000-8000-${String(suffix).padStart(12, '0')}`;
const ids = {
  studentOne: fixedId('10000000', 1),
  studentTwo: fixedId('10000000', 2),
  teacher: fixedId('10000000', 3),
  admin: fixedId('10000000', 4),
  disabled: fixedId('10000000', 5),
  students: Array.from({ length: 8 }, (_, index) => fixedId('10000000', index + 6)),
  teacherTwo: fixedId('10000000', 14),
  course: MVP_COURSE_ID,
  topics: [
    [fixedId('20000000', 2), 'Algorithms'],
    [fixedId('20000000', 7), 'Database'],
    [fixedId('20000000', 4), 'Networking'],
    [fixedId('20000000', 5), 'Cấu trúc dữ liệu'],
    [fixedId('20000000', 6), 'JavaScript'],
    [fixedId('20000000', 7), 'Database'],
    [fixedId('20000000', 8), 'Testing'],
    [fixedId('20000000', 9), 'API'],
    [fixedId('20000000', 10), 'Git'],
  ] as const,
  lessons: Array.from({ length: 11 }, (_, index) => fixedId('21000000', index + 1)),
  operatingSystemsTopic: fixedId('20000000', 11),
  quizzes: Array.from({ length: 14 }, (_, index) => fixedId('22000000', index + 1)),
  classOne: fixedId('30000000', 1),
  classTwo: fixedId('30000000', 2),
  classThree: fixedId('30000000', 3),
  emptyTasksPlan: fixedId('40000000', 9),
} as const;
const duplicateDatabaseTopicId = fixedId('20000000', 3);
const canonicalTopics = [...new Map(ids.topics.map(([id, name]) => [id, { id, name }])).values(), {
  id: ids.operatingSystemsTopic,
  name: 'Operating Systems',
}];

const lessonExamples = [
  {
    id: ids.lessons[0], topicId: ids.topics[1][0], title: 'Câu lệnh SELECT', description: 'Chọn các cột và bản ghi cần đọc từ một bảng.', expectedMinutes: 20,
    theoryContent: 'SELECT xác định cột cần lấy; FROM xác định bảng nguồn. Nên gọi tên các cột cần dùng để kết quả rõ ràng và tránh đọc dữ liệu không cần thiết.',
    exampleContent: 'SELECT name, email\nFROM students;', practiceGuide: 'Thử viết truy vấn lấy tên và email của sinh viên; sau đó đổi danh sách cột và quan sát kết quả.',
    questions: [
      ['Mệnh đề nào chỉ định bảng nguồn?', 'FROM', 'WHERE', 'FROM chỉ định bảng được đọc.'],
      ['SELECT name, email trả về gì?', 'Hai cột name và email', 'Mọi cột trong bảng', 'Danh sách cột sau SELECT quyết định cột đầu ra.'],
      ['Ký hiệu nào thường chọn tất cả cột?', '*', '#', 'SELECT * chọn toàn bộ cột của bảng.'],
      ['Muốn đổi tên cột kết quả thành student_name, cách nào phù hợp?', 'SELECT name AS student_name', 'SELECT student_name FROM students', 'AS đặt bí danh trong kết quả, không đổi cấu trúc bảng.'],
      ['Vì sao nên liệt kê cột thay cho SELECT * trong truy vấn ứng dụng?', 'Giới hạn dữ liệu cần đọc và làm rõ kết quả', 'SELECT * tự lọc các hàng trùng', 'Liệt kê cột giúp truy vấn chỉ lấy dữ liệu cần thiết.'],
    ],
  },
  {
    id: ids.lessons[1], topicId: ids.topics[1][0], title: 'Mệnh đề WHERE', description: 'Lọc các bản ghi theo điều kiện.', expectedMinutes: 20,
    theoryContent: 'WHERE lọc từng hàng theo điều kiện Boolean. Điều kiện thường dùng so sánh như =, <, > và có thể kết hợp bằng AND hoặc OR.',
    exampleContent: "SELECT name\nFROM students\nWHERE status = 'active';", practiceGuide: 'Thử lọc sinh viên theo một giá trị trạng thái có trong dữ liệu của bạn; kiểm tra trường hợp điều kiện không khớp.',
    questions: [
      ['WHERE dùng để làm gì?', 'Lọc các hàng', 'Đổi tên bảng', 'WHERE giới hạn các hàng thỏa điều kiện.'],
      ['Điều kiện nào kiểm tra tuổi lớn hơn 18?', 'age > 18', 'age = 18', 'Toán tử > biểu thị lớn hơn.'],
      ['AND giữa hai điều kiện yêu cầu gì?', 'Cả hai điều kiện đúng', 'Ít nhất một điều kiện đúng', 'AND chỉ đúng khi mọi điều kiện thành phần đều đúng.'],
      ['Muốn tìm tên bắt đầu bằng An, mẫu LIKE nào phù hợp?', "name LIKE 'An%'", "name LIKE '%An'", '% ở cuối khớp với phần tiếp nối.'],
      ['Điều kiện status = NULL có kiểm tra giá trị thiếu đúng không?', 'Không, dùng IS NULL', 'Có, dấu = luôn so sánh NULL', 'SQL dùng IS NULL để kiểm tra NULL.'],
    ],
  },
  {
    id: ids.lessons[2], topicId: ids.topics[1][0], title: 'INNER JOIN và LEFT JOIN', description: 'Kết hợp hàng từ hai bảng qua khóa liên quan.', expectedMinutes: 25,
    theoryContent: 'INNER JOIN chỉ giữ hàng có khóa khớp ở cả hai bảng. LEFT JOIN giữ mọi hàng từ bảng bên trái; cột bên phải là NULL nếu không tìm thấy hàng khớp.',
    exampleContent: 'SELECT students.name, enrollments.course_id\nFROM students\nLEFT JOIN enrollments ON enrollments.student_id = students.id;',
    practiceGuide: 'So sánh cùng một truy vấn dùng INNER JOIN và LEFT JOIN, rồi đếm xem hàng không có bản ghi liên quan xuất hiện ra sao.',
    questions: [
      ['INNER JOIN giữ hàng nào?', 'Hàng có khóa khớp ở cả hai bảng', 'Mọi hàng bên trái', 'INNER JOIN chỉ giữ các hàng khớp.'],
      ['LEFT JOIN luôn giữ hàng từ bảng nào?', 'Bảng bên trái', 'Bảng bên phải', 'LEFT JOIN giữ mọi hàng đầu vào từ bảng trái.'],
      ['Cột bảng phải có giá trị gì khi LEFT JOIN không khớp?', 'NULL', '0 luôn luôn', 'Các cột từ hàng không tồn tại ở bảng phải là NULL.'],
      ['Đặt điều kiện bảng phải trong WHERE sau LEFT JOIN có thể gây tác động nào?', 'Loại các hàng không khớp, gần như INNER JOIN', 'Tự bổ sung hàng còn thiếu', 'WHERE lọc cả các hàng có cột phải là NULL.'],
      ['Quan hệ khóa nào thường dùng để nối enrollments với students?', 'enrollments.student_id = students.id', 'enrollments.course_id = students.name', 'Khóa ngoại student_id tham chiếu khóa sinh viên id.'],
    ],
  },
  {
    id: fixedId('21000000', 4), topicId: ids.topics[0][0], title: 'Phân tích độ phức tạp thuật toán', description: 'Ước lượng cách số phép toán tăng theo kích thước đầu vào.', expectedMinutes: 30,
    theoryContent: 'Mục tiêu: đọc được Big-O ở mức tăng trưởng. Big-O mô tả xu hướng khi n lớn, bỏ hằng số và số hạng bậc thấp. O(1) không phụ thuộc n; O(n) tăng tuyến tính; O(n²) thường xuất hiện khi lặp lồng nhau trên cùng dữ liệu.',
    exampleContent: 'for (const x of items) { print(x); } // O(n)\nfor (const x of items) for (const y of items) { compare(x, y); } // O(n²)\nVới n=100, hai vòng lặp có thể thực hiện khoảng 10.000 lần so sánh.', practiceGuide: 'Đếm số vòng lặp phụ thuộc n trong một đoạn mã ngắn, rồi thử tăng đầu vào gấp đôi để so sánh số lần lặp. Lỗi thường gặp: nhầm thời gian thực tế với cấp tăng trưởng hoặc bỏ qua vòng lặp lồng nhau.',
    questions: [['Big-O chủ yếu mô tả điều gì?', 'Tốc độ tăng khi đầu vào lớn dần', 'Thời gian chính xác bằng mili giây', 'Big-O bỏ hằng số để mô tả tăng trưởng tiệm cận.'], ['Một vòng lặp chạy n lần thường có bậc nào?', 'O(n)', 'O(1)', 'Số bước tăng tuyến tính theo n.'], ['Hai vòng lặp lồng nhau đều chạy n lần có bậc nào?', 'O(n²)', 'O(log n)', 'Tích n × n tạo n² phép lặp.'], ['Nếu nhân đôi n trong O(n), số bước xấp xỉ thế nào?', 'Nhân đôi', 'Không đổi', 'Tuyến tính tăng cùng tỷ lệ với n.'], ['Vòng lặp chia đôi miền tìm kiếm mỗi bước thường gợi ý gì?', 'O(log n)', 'O(n²)', 'Số bước tăng theo số lần chia đôi.']],
  },
  {
    id: fixedId('21000000', 5), topicId: ids.topics[2][0], title: 'TCP, cổng và trao đổi dữ liệu', description: 'Phân biệt địa chỉ IP, cổng và vai trò của kết nối TCP.', expectedMinutes: 25,
    theoryContent: 'Mục tiêu: phân biệt máy đích với tiến trình đích. IP định vị giao diện mạng; cổng giúp hệ điều hành chuyển dữ liệu tới dịch vụ. TCP cung cấp luồng byte có thứ tự và truyền lại dữ liệu mất trong phạm vi kết nối.',
    exampleContent: 'https://example.edu:443\nhttps là giao thức ứng dụng; example.edu được phân giải thành IP; 443 là cổng dịch vụ HTTPS mặc định. TCP không tự mã hóa nội dung.', practiceGuide: 'Dùng công cụ mạng của máy để xem địa chỉ IP và cổng của một kết nối thử nghiệm. Lỗi thường gặp: cho rằng cổng là địa chỉ máy hoặc TCP đồng nghĩa với mã hóa.',
    questions: [['IP chủ yếu định vị đối tượng nào?', 'Giao diện/thiết bị trên mạng', 'Một hàng trong cơ sở dữ liệu', 'IP phục vụ định tuyến tới giao diện mạng.'], ['Cổng 443 thường gắn với dịch vụ nào?', 'HTTPS', 'DNS qua UDP mặc định', '443 là cổng thường dùng cho HTTPS.'], ['TCP cung cấp đặc tính nào?', 'Luồng byte có thứ tự và truyền lại', 'Mã hóa mặc định mọi nội dung', 'TCP đảm bảo truyền tin nhưng không tự mã hóa.'], ['Ứng dụng web chọn cổng để làm gì?', 'Nhận diện dịch vụ trên máy đích', 'Thay thế địa chỉ IP', 'Cổng phân biệt dịch vụ cùng dùng một địa chỉ.'], ['Tên miền trước khi kết nối thường được chuyển thành gì?', 'Địa chỉ IP qua DNS', 'Địa chỉ MAC của máy chủ qua HTTP', 'DNS phân giải tên miền thành địa chỉ IP.']],
  },
  {
    id: fixedId('21000000', 6), topicId: ids.topics[3][0], title: 'Ngăn xếp và hàng đợi', description: 'Chọn cấu trúc dữ liệu theo thứ tự truy cập cần thiết.', expectedMinutes: 25,
    theoryContent: 'Mục tiêu: vận dụng LIFO và FIFO. Stack lấy phần tử vào sau ra trước; queue lấy phần tử vào trước ra trước. Chọn cấu trúc theo thứ tự xử lý thay vì chỉ theo tên thao tác.',
    exampleContent: 'Stack: push(A), push(B), pop() → B.\nQueue: enqueue(A), enqueue(B), dequeue() → A.\nUndo thường dùng lịch sử dạng stack; hàng đợi tác vụ xử lý FIFO.', practiceGuide: 'Mô phỏng ba phần tử bằng giấy, ghi lại kết quả sau mỗi push/pop và enqueue/dequeue. Lỗi thường gặp: nhầm chiều lấy phần tử hoặc gọi truy cập đầu/cuối là O(1) trên mọi cách cài đặt.',
    questions: [['Stack dùng nguyên tắc nào?', 'LIFO', 'FIFO', 'Phần tử vào sau được lấy ra trước.'], ['Queue trả về phần tử nào khi A vào trước B?', 'A', 'B', 'FIFO xử lý phần tử đến trước trước.'], ['Lệnh nào thường thêm phần tử vào stack?', 'push', 'dequeue', 'push đặt phần tử lên đỉnh stack.'], ['Mô hình hàng đợi in phù hợp với cấu trúc nào?', 'Queue', 'Stack', 'Tác vụ thường được xử lý theo thứ tự gửi đến.'], ['Sau push 1, push 2, pop một lần, đỉnh còn gì?', '1', '2', 'Pop lấy 2, phần tử 1 trở lại đỉnh.']],
  },
  {
    id: fixedId('21000000', 7), topicId: ids.topics[4][0], title: 'JavaScript: phạm vi biến và hàm', description: 'Hiểu let, const, phạm vi block và hàm callback.', expectedMinutes: 30,
    theoryContent: 'Mục tiêu: dự đoán giá trị biến theo phạm vi. let và const có phạm vi block; const không cho gán lại binding nhưng object bên trong vẫn có thể biến đổi. Hàm callback được truyền để gọi tại thời điểm phù hợp.',
    exampleContent: 'const user = { name: "An" };\nuser.name = "Bình"; // hợp lệ\n// user = {}; // lỗi gán lại binding const\n[1, 2].map((n) => n * 2); // [2, 4]', practiceGuide: 'Thử chạy ví dụ trong console, thêm block { let x = 1 } và truy cập x bên ngoài để quan sát phạm vi. Lỗi thường gặp: hiểu const là bất biến sâu hoặc dùng biến trước khai báo.',
    questions: [['let có phạm vi nào?', 'Block', 'Toàn bộ ứng dụng', 'let bị giới hạn bởi block gần nhất.'], ['const object có thể sửa thuộc tính không?', 'Có, nhưng không gán lại binding', 'Không thể thay đổi bất kỳ thuộc tính nào', 'const khóa tham chiếu, không đóng băng object.'], ['map trả về gì?', 'Mảng mới từ kết quả callback', 'Chính mảng cũ luôn bị thay đổi', 'map tạo mảng kết quả.'], ['Callback là gì?', 'Hàm được truyền để gọi sau hoặc tại điểm khác', 'Biến toàn cục đặc biệt', 'Callback là một hàm được chuyển vào hàm khác.'], ['let x trong block có thể truy cập ngoài block không?', 'Không', 'Có trong mọi trường hợp', 'Phạm vi block ngăn truy cập từ bên ngoài.']],
  },
  {
    id: fixedId('21000000', 8), topicId: ids.topics[5][0], title: 'Thiết kế khóa và chuẩn hóa dữ liệu', description: 'Dùng khóa chính, khóa ngoại để giữ quan hệ dữ liệu nhất quán.', expectedMinutes: 30,
    theoryContent: 'Mục tiêu: nhận diện định danh và quan hệ. Primary key định danh duy nhất một hàng; foreign key tham chiếu khóa của bảng khác. Chuẩn hóa hợp lý giảm lặp dữ liệu và lỗi cập nhật, nhưng cần theo yêu cầu truy vấn.',
    exampleContent: 'students(id PRIMARY KEY, name)\nenrollments(student_id REFERENCES students(id), course_id)\nstudent_id nối đăng ký với đúng sinh viên; không lưu lặp tên sinh viên trên mọi đăng ký.', practiceGuide: 'Vẽ hai bảng students và enrollments, đánh dấu khóa chính/ngoại khóa; thử mô tả điều gì xảy ra nếu xóa một sinh viên đang có đăng ký. Lỗi thường gặp: chọn thuộc tính không duy nhất làm khóa hoặc bỏ qua chính sách xóa liên kết.',
    questions: [['Khóa chính cần đảm bảo điều gì?', 'Định danh hàng duy nhất', 'Có thể trùng và NULL tùy ý', 'Primary key phân biệt từng hàng.'], ['Foreign key có vai trò gì?', 'Tham chiếu bản ghi ở bảng liên quan', 'Tự động mã hóa cột', 'Khóa ngoại ràng buộc quan hệ.'], ['Tách tên sinh viên khỏi từng bản ghi đăng ký giúp giảm gì?', 'Lặp dữ liệu và bất nhất cập nhật', 'Số bảng về 0', 'Một dữ liệu danh nghĩa được quản lý tại một nơi.'], ['student_id thường đặt ở bảng nào trong quan hệ đăng ký?', 'enrollments', 'students thay cho id', 'Bảng quan hệ lưu khóa ngoại tới sinh viên.'], ['Nếu khóa ngoại không có chính sách xóa, mục tiêu chính là gì?', 'Ngăn tham chiếu tới hàng không tồn tại', 'Tự tạo hàng được tham chiếu', 'Ràng buộc bảo vệ toàn vẹn tham chiếu.']],
  },
  {
    id: fixedId('21000000', 9), topicId: ids.topics[6][0], title: 'Kiểm thử đơn vị và biên dữ liệu', description: 'Viết ca kiểm thử nhỏ cho hành vi bình thường và biên.', expectedMinutes: 25,
    theoryContent: 'Mục tiêu: phân biệt kiểm thử đơn vị và chọn ca biên. Unit test kiểm tra hành vi một đơn vị nhỏ, thường cô lập phụ thuộc. Giá trị biên gồm rỗng, nhỏ nhất/lớn nhất và ngay hai phía của ngưỡng.',
    exampleContent: 'function clamp(n, min, max) { return Math.min(max, Math.max(min, n)); }\nCác ca: clamp(5,0,10)=5; clamp(-1,0,10)=0; clamp(11,0,10)=10.', practiceGuide: 'Viết ba assertion cho giá trị giữa khoảng và hai phía ngoài khoảng; thêm ca min=max. Lỗi thường gặp: chỉ kiểm tra ví dụ thuận lợi, hoặc kiểm thử hàm bằng cách lặp lại chính công thức mà không xác minh hành vi.',
    questions: [['Unit test tập trung kiểm tra gì?', 'Một đơn vị hành vi nhỏ', 'Toàn bộ hệ thống qua trình duyệt בלבד', 'Unit test nhắm vào đơn vị nhỏ với phạm vi kiểm soát.'], ['Với clamp từ 0 đến 10, ca biên dưới hữu ích là gì?', 'Giá trị -1 và 0', 'Chỉ giá trị 5', 'Giá trị ngay ngoài và tại biên phát hiện lỗi so sánh.'], ['Assertion dùng để làm gì?', 'Khẳng định kết quả mong đợi', 'Tạo dữ liệu production', 'Assertion báo lỗi khi kết quả khác kỳ vọng.'], ['Vì sao cần ca đầu vào rỗng?', 'Để kiểm tra xử lý trường hợp biên', 'Vì rỗng luôn là kết quả đúng', 'Đầu vào rỗng thường bộc lộ lỗi nhánh đặc biệt.'], ['Mock phù hợp khi nào?', 'Cô lập một phụ thuộc ngoài đơn vị đang kiểm tra', 'Thay mọi kiểm thử bằng dữ liệu giả', 'Mock giúp điều khiển tương tác phụ thuộc trong phạm vi hẹp.']],
  },
  {
    id: fixedId('21000000', 10), topicId: ids.topics[7][0], title: 'REST API và mã trạng thái HTTP', description: 'Đọc tài nguyên qua HTTP và phản hồi lỗi có ý nghĩa.', expectedMinutes: 25,
    theoryContent: 'Mục tiêu: ghép phương thức HTTP với ý nghĩa thao tác. GET đọc, POST tạo/thực hiện, PUT thay thế, PATCH cập nhật một phần, DELETE xóa. Mã 2xx biểu thị thành công, 4xx lỗi yêu cầu/quyền, 5xx lỗi phía máy chủ.',
    exampleContent: 'GET /api/v1/lessons/42 → đọc bài học.\nPATCH /api/v1/profile → cập nhật một phần hồ sơ.\n404: tài nguyên không tồn tại; 403: không được phép truy cập.', practiceGuide: 'Thiết kế một endpoint đọc danh sách và một endpoint cập nhật một phần; chọn mã phản hồi cho thiếu xác thực và không đủ quyền. Lỗi thường gặp: dùng 200 cho mọi trường hợp hoặc nhầm 401 với 403.',
    questions: [['GET nên dùng cho mục đích nào?', 'Đọc tài nguyên', 'Xóa tài nguyên', 'GET biểu đạt thao tác lấy dữ liệu.'], ['PATCH thường biểu đạt điều gì?', 'Cập nhật một phần', 'Thay thế toàn bộ bắt buộc', 'PATCH cho phép cập nhật một phần biểu diễn.'], ['401 thường liên quan đến vấn đề nào?', 'Chưa xác thực hợp lệ', 'Đã xác thực nhưng thiếu quyền', '401 báo thiếu thông tin xác thực hợp lệ.'], ['403 biểu thị trường hợp nào?', 'Đã nhận diện nhưng không được phép', 'Tài nguyên chắc chắn đã xóa', '403 là từ chối quyền truy cập.'], ['404 phù hợp khi nào?', 'Không tìm thấy tài nguyên', 'Mọi lỗi server', '404 báo không có tài nguyên được yêu cầu.']],
  },
  {
    id: fixedId('21000000', 11), topicId: ids.topics[8][0], title: 'Git: commit, nhánh và tích hợp', description: 'Lưu thay đổi theo mốc và tích hợp công việc có kiểm soát.', expectedMinutes: 25,
    theoryContent: 'Mục tiêu: phân biệt working tree, staging area và commit. git add đưa thay đổi vào vùng staging; commit lưu snapshot cục bộ; branch tạo dòng phát triển riêng; merge tích hợp lịch sử.',
    exampleContent: 'git status\ngit add src/example.ts\ngit commit -m "Add example"\ngit switch -c feature/example\nKiểm tra status trước commit để tránh đưa nhầm file.', practiceGuide: 'Tạo một file thử, stage đúng file, xem git status, commit trên nhánh riêng rồi xem git log. Lỗi thường gặp: commit file bí mật, nhầm nhánh hoặc nghĩ git add đồng nghĩa đã tạo commit.',
    questions: [['git add làm gì?', 'Đưa thay đổi vào staging', 'Gửi commit lên server', 'git add chọn nội dung cho commit tiếp theo.'], ['Commit lưu ở đâu trước khi push?', 'Kho Git cục bộ', 'Tự động lên mọi máy', 'Commit được tạo tại repository cục bộ.'], ['Branch hữu ích vì sao?', 'Tách dòng phát triển', 'Tự động kiểm thử mọi mã', 'Nhánh cô lập công việc trước tích hợp.'], ['Lệnh nào xem file đang staged?', 'git status', 'git reset --hard', 'status hiển thị trạng thái staging và working tree.'], ['Vì sao kiểm tra nội dung trước commit?', 'Tránh thêm nhầm file hoặc bí mật', 'Để xóa lịch sử', 'Review staging giúp giới hạn snapshot sắp lưu.']],
  },
] as const;

const operatingSystemsLessons = [
  {
    id: fixedId('21000000', 12), topicId: ids.operatingSystemsTopic, title: 'Tổng quan về hệ điều hành',
    description: 'Vai trò của hệ điều hành, kernel, system call và quản lý tài nguyên.', expectedMinutes: 35,
    theoryContent: `Chủ đề cung cấp kiến thức nền tảng về hệ điều hành, bao gồm quản lý tiến trình, luồng, lập lịch CPU, quản lý bộ nhớ và tài nguyên hệ thống.\n\n## Mục tiêu học tập\nGiải thích được hệ điều hành làm gì, phân biệt Kernel Mode với User Mode và nêu được vai trò của system call.\n\n## Lý thuyết\nHệ điều hành (Operating System, OS) quản lý phần cứng và cung cấp các dịch vụ nhất quán cho chương trình. Nó phân bổ CPU, bộ nhớ, thiết bị vào/ra và lưu trữ; cô lập tiến trình; kiểm soát quyền truy cập; tổ chức hệ thống tập tin.\n\nKernel là phần lõi chạy với quyền cao, quản lý tài nguyên và thực thi các thao tác đặc quyền. Ứng dụng thông thường chạy ở User Mode với quyền hạn chế. Khi cần đọc tệp hoặc tạo tiến trình, ứng dụng gọi System Call để yêu cầu kernel kiểm tra quyền và thực hiện thao tác. Việc chuyển chế độ không đồng nghĩa với chuyển sang một tiến trình khác.\n\nLinux và Windows đều có kernel, quản lý tiến trình, bộ nhớ, thiết bị và hệ thống tập tin; giao diện, API và chi tiết triển khai khác nhau. OS không tự bảo đảm mọi chương trình đều an toàn: chương trình và quyền truy cập vẫn cần được thiết kế đúng.\n\n## Tóm tắt\nOS là lớp quản lý tài nguyên; kernel thực hiện phần việc đặc quyền; system call là ranh giới có kiểm soát giữa ứng dụng và dịch vụ kernel.`,
    exampleContent: `## Ví dụ minh họa\nMột chương trình cần lưu báo cáo vào tệp. Thay vì ghi trực tiếp lên thiết bị lưu trữ, chương trình gọi API thư viện, API phát sinh system call ghi tệp, kernel kiểm tra quyền và yêu cầu hệ thống tập tin/driver thực hiện.\n\nLinux: tiến trình có thể dùng open/read/write/close. Windows cung cấp các API tương ứng qua Win32 và kernel. Tên API khác nhau nhưng ý tưởng là ứng dụng yêu cầu dịch vụ qua ranh giới được kiểm soát.\n\n## Giải thích\nỨng dụng không được tự truy cập tùy ý vào đĩa. Kernel dùng quyền của tiến trình, kiểm tra đường dẫn/quyền và trả kết quả hoặc lỗi. Nhờ vậy nhiều ứng dụng dùng chung thiết bị mà không tự phá dữ liệu của nhau.`,
    practiceGuide: `## Thực hành\nTrên Linux, chạy pwd, ls -l và xem quyền một tệp bằng stat. Trên Windows, xem thuộc tính và quyền của một thư mục. Ghi lại thao tác nào do shell/API yêu cầu OS thực hiện.\n\n## Dễ nhầm\n- Kernel không phải toàn bộ hệ điều hành; hệ điều hành còn có thư viện, tiện ích và dịch vụ.\n- User Mode không có nghĩa là không được dùng tài nguyên; ứng dụng yêu cầu qua API/system call.\n- System call không phải lời gọi hàm thông thường trong cùng ứng dụng.`,
    questions: [
      { prompt: 'Một ứng dụng cần đọc tệp được bảo vệ. Thành phần nào kiểm tra quyền truy cập ở mức hệ thống?', options: ['Kernel sau yêu cầu system call', 'Màn hình terminal', 'Bộ xử lý tự chọn tệp', 'Trình soạn thảo mã nguồn'], correctOptionId: 'a', explanation: 'Ứng dụng yêu cầu dịch vụ; kernel kiểm tra quyền và thực hiện thao tác hệ thống tập tin.' },
      { prompt: 'Điểm khác chính giữa User Mode và Kernel Mode là gì?', options: ['Kernel Mode có quyền thực hiện thao tác đặc quyền', 'User Mode luôn chạy nhanh hơn', 'Kernel Mode chỉ dùng cho trình duyệt', 'User Mode không thể yêu cầu dịch vụ OS'], correctOptionId: 'a', explanation: 'Kernel Mode được cấp quyền đặc biệt; ứng dụng User Mode vẫn yêu cầu dịch vụ qua giao diện hệ thống.' },
      { prompt: 'Vai trò phù hợp nhất của system call là gì?', options: ['Cung cấp lối yêu cầu dịch vụ kernel có kiểm soát', 'Biên dịch mã nguồn thành chương trình', 'Mã hóa mọi tệp tự động', 'Thay thế hệ thống tập tin'], correctOptionId: 'a', explanation: 'System call là ranh giới để chương trình yêu cầu các dịch vụ do kernel quản lý.' },
      { prompt: 'Khi hai ứng dụng cùng cần dùng máy in, OS chủ yếu giúp gì?', options: ['Điều phối truy cập thiết bị và chuyển yêu cầu đến driver', 'Tạo thêm một máy in vật lý', 'Gộp hai chương trình thành một', 'Bỏ qua mọi quyền truy cập'], correctOptionId: 'a', explanation: 'OS điều phối thiết bị dùng chung và cung cấp giao diện/driver thích hợp.' },
      { prompt: 'Phát biểu nào đúng về Linux và Windows?', options: ['Cả hai đều quản lý tiến trình, bộ nhớ và thiết bị dù chi tiết khác nhau', 'Chỉ Linux có kernel', 'Windows không có hệ thống tập tin', 'Cả hai chạy mọi ứng dụng trực tiếp trong Kernel Mode'], correctOptionId: 'a', explanation: 'Các OS hiện đại có cùng nhóm trách nhiệm nền tảng nhưng khác API và triển khai.' },
    ],
  },
  {
    id: fixedId('21000000', 13), topicId: ids.operatingSystemsTopic, title: 'Tiến trình, luồng và lập lịch CPU',
    description: 'Phân biệt process/thread và mô phỏng các thuật toán lập lịch CPU.', expectedMinutes: 40,
    theoryContent: `## Mục tiêu học tập\nPhân biệt process với thread, mô tả trạng thái tiến trình, tính thời gian chờ cơ bản của FCFS và Round Robin.\n\n## Lý thuyết\nProcess là chương trình đang chạy cùng không gian địa chỉ và tài nguyên được OS quản lý. Thread là luồng thực thi bên trong process; các thread cùng process thường chia sẻ bộ nhớ, nhưng mỗi thread có trạng thái thực thi riêng. Tiến trình có thể ở trạng thái New, Ready, Running, Waiting/Blocked hoặc Terminated.\n\nContext switching lưu trạng thái tác vụ đang chạy và khôi phục tác vụ khác. Nó cho phép chia sẻ CPU nhưng có chi phí thời gian. FCFS phục vụ theo thứ tự đến, đơn giản nhưng một tác vụ dài phía trước có thể làm các tác vụ ngắn chờ lâu. Round Robin cấp mỗi tác vụ một quantum rồi đưa tác vụ chưa xong về cuối hàng đợi. Quantum quá lớn gần FCFS; quá nhỏ làm tăng chi phí chuyển ngữ cảnh.\n\nDeadlock là tình trạng nhóm tiến trình chờ tài nguyên do nhau giữ. Bốn điều kiện kinh điển gồm loại trừ lẫn nhau, giữ và chờ, không thu hồi, chờ vòng tròn; chỉ cần phá một điều kiện thì ngăn được deadlock theo mô hình này.\n\n## Tóm tắt\nProcess sở hữu tài nguyên; thread là đơn vị thực thi; scheduler chọn tác vụ dùng CPU. FCFS ưu tiên thứ tự đến, Round Robin chia lát CPU; context switch có chi phí.`,
    exampleContent: `## Ví dụ lập lịch\nHai tiến trình cùng đến lúc 0: P1 cần 5 ms, P2 cần 3 ms.\n- FCFS theo thứ tự P1, P2: P1 chạy 0–5, P2 chạy 5–8. Thời gian chờ: P1 = 0 ms, P2 = 5 ms.\n- Round Robin với quantum 2 ms: P1 chạy 0–2, P2 chạy 2–4, P1 chạy 4–6, P2 chạy 6–7, P1 chạy 7–8.\n\n## Giải thích\nCả hai hoàn thành ở mốc 8 ms, nhưng thứ tự chia CPU và thời gian phản hồi khác nhau. Ví dụ bỏ qua chi phí context switch để phép tính dễ theo dõi; hệ thống thật có thêm chi phí đó.`,
    practiceGuide: `## Thực hành\nTính thời gian hoàn thành và chờ cho P1=4 ms, P2=2 ms cùng đến lúc 0 với FCFS, sau đó thử Round Robin quantum 1 ms. Vẽ hàng đợi sau mỗi lát.\n\n## Dễ nhầm\n- Thread không đồng nghĩa với process và không luôn có không gian địa chỉ riêng.\n- Waiting thường chờ sự kiện/I/O; Ready đã sẵn sàng nhưng chờ CPU.\n- Round Robin không làm công việc biến mất; tiến trình chưa xong quay lại hàng đợi.\n- Deadlock khác starvation: starvation là chờ quá lâu do chính sách cấp phát.`,
    questions: [
      { prompt: 'Hai thread trong cùng một process thường chia sẻ gì?', options: ['Không gian địa chỉ của process', 'Mỗi thread một máy tính riêng', 'Mỗi thread một bản sao độc lập của toàn bộ OS', 'Không có tài nguyên nào'], correctOptionId: 'a', explanation: 'Các thread cùng process thường dùng chung không gian địa chỉ và tài nguyên process.' },
      { prompt: 'Tiến trình đã sẵn sàng chạy nhưng chưa được cấp CPU ở trạng thái nào?', options: ['Ready', 'Terminated', 'New', 'Running'], correctOptionId: 'a', explanation: 'Ready biểu thị tiến trình có thể chạy và đang chờ scheduler cấp CPU.' },
      { prompt: 'P1 cần 5 ms, P2 cần 3 ms; cả hai đến cùng lúc, FCFS chạy P1 trước. Thời gian chờ P2 là bao nhiêu?', options: ['5 ms', '3 ms', '8 ms', '0 ms'], correctOptionId: 'a', explanation: 'P2 chờ toàn bộ 5 ms chạy của P1 trước khi nhận CPU.' },
      { prompt: 'Round Robin dùng quantum 2 ms; tác vụ cần 5 ms sau một lát thì được xử lý thế nào?', options: ['Đưa về cuối hàng đợi nếu vẫn còn thời gian CPU', 'Đánh dấu hoàn tất ngay', 'Chờ I/O dù không yêu cầu', 'Bị xóa khỏi hệ thống'], correctOptionId: 'a', explanation: 'Tác vụ chưa xong bị ngắt tại quantum và quay về hàng đợi sẵn sàng.' },
      { prompt: 'Phát biểu nào mô tả đúng context switching?', options: ['Lưu trạng thái tác vụ hiện tại và khôi phục tác vụ khác, có chi phí', 'Tăng tốc CPU vật lý', 'Xóa bộ nhớ của tiến trình đang chạy', 'Chuyển mọi thread thành process mới'], correctOptionId: 'a', explanation: 'Chuyển ngữ cảnh cho phép đổi tác vụ trên CPU nhưng tiêu tốn thời gian xử lý.' },
    ],
  },
  {
    id: fixedId('21000000', 14), topicId: ids.operatingSystemsTopic, title: 'Quản lý bộ nhớ và bộ nhớ ảo',
    description: 'Tìm hiểu không gian địa chỉ, paging, page fault và swapping.', expectedMinutes: 40,
    theoryContent: `## Mục tiêu học tập\nMô tả không gian địa chỉ, paging, page fault và phân biệt page fault với lỗi chương trình.\n\n## Lý thuyết\nRAM lưu dữ liệu và lệnh đang được sử dụng. Mỗi process nhìn thấy không gian địa chỉ ảo riêng; đơn vị quản lý bộ nhớ của OS và MMU ánh xạ địa chỉ ảo sang khung trang (frame) vật lý. Paging chia không gian địa chỉ thành page có kích thước cố định và RAM thành frame tương ứng, giảm phân mảnh ngoài nhưng vẫn có thể có phân mảnh trong.\n\nBộ nhớ ảo cho phép tiến trình có không gian địa chỉ thuận tiện và hỗ trợ chỉ nạp các trang cần thiết. Nếu truy cập một trang chưa ở RAM, phần cứng gây page fault để OS xử lý: trang có thể được nạp từ lưu trữ hoặc truy cập có thể bị từ chối nếu không hợp lệ. Page fault hợp lệ không nhất thiết là lỗi ứng dụng. Swapping là chuyển dữ liệu/trang giữa RAM và lưu trữ; lưu trữ chậm hơn RAM nhiều nên thiếu RAM kéo dài làm hệ thống chậm.\n\n## Tóm tắt\nĐịa chỉ ảo được ánh xạ sang RAM; page fault kích hoạt xử lý khi ánh xạ/trang chưa sẵn có; swapping hỗ trợ bộ nhớ nhưng có chi phí I/O lớn.`,
    exampleContent: `## Ví dụ minh họa\nGiả sử kích thước page là 4 KiB, một biến nằm tại địa chỉ ảo thuộc page số 5. Bảng trang ánh xạ page 5 sang frame 12; địa chỉ vật lý được tạo từ vị trí đầu frame 12 cộng độ lệch bên trong page.\n\nNếu page 5 chưa có trong RAM nhưng hợp lệ, OS nạp page từ lưu trữ vào một frame, cập nhật bảng trang rồi cho lệnh truy cập chạy lại. Nếu địa chỉ không thuộc vùng hợp lệ của process, OS báo lỗi truy cập thay vì nạp một trang bất kỳ.\n\n## Giải thích\nProcess dùng địa chỉ ảo nên không cần biết frame vật lý cụ thể. Bảng trang và quyền truy cập giúp cô lập process. Nạp trang từ lưu trữ gây độ trễ đáng kể so với truy cập RAM.`,
    practiceGuide: `## Thực hành\nVới page 4 KiB, địa chỉ ảo 0x5123 thuộc page nào và có offset bao nhiêu? Chia địa chỉ cho 4096: page 5, offset 0x123. Sau đó mô tả các bước OS xử lý khi page chưa ở RAM.\n\n## Dễ nhầm\n- Page là đơn vị không gian ảo; frame là khung tương ứng trong RAM.\n- Page fault là sự kiện cần xử lý, không luôn là truy cập bất hợp lệ.\n- Swapping không làm RAM nhanh hơn; nó đánh đổi dung lượng lấy độ trễ lưu trữ.\n- Bộ nhớ ảo không đồng nghĩa RAM vật lý được mở rộng với cùng tốc độ.`,
    questions: [
      { prompt: 'MMU và bảng trang thường dùng để làm gì?', options: ['Ánh xạ địa chỉ ảo sang frame vật lý', 'Lập lịch tiến trình theo FCFS', 'Mã hóa nội dung ổ đĩa', 'Tạo thread mới'], correctOptionId: 'a', explanation: 'Bảng trang mô tả ánh xạ page ảo tới frame vật lý và quyền truy cập.' },
      { prompt: 'Page và frame khác nhau thế nào?', options: ['Page thuộc không gian địa chỉ ảo, frame là khối trong RAM', 'Page luôn nằm trong CPU, frame nằm trong ổ đĩa', 'Hai từ luôn chỉ cùng một miền địa chỉ', 'Frame chỉ dùng cho hệ thống tập tin'], correctOptionId: 'a', explanation: 'Paging chia địa chỉ ảo thành page và RAM thành frame cùng kích thước.' },
      { prompt: 'Page fault xảy ra với một địa chỉ hợp lệ nhưng trang chưa ở RAM. OS thường làm gì?', options: ['Nạp trang, cập nhật ánh xạ rồi tiếp tục lệnh', 'Xóa toàn bộ process', 'Bỏ qua mọi quyền bảo vệ', 'Đổi địa chỉ sang một process khác'], correctOptionId: 'a', explanation: 'OS có thể nạp trang hợp lệ vào RAM và tiếp tục thao tác gây fault.' },
      { prompt: 'Page 4 KiB chứa địa chỉ 0x5123 có page number và offset nào?', options: ['Page 5, offset 0x123', 'Page 4, offset 0x123', 'Page 5, offset 0x5123', 'Page 0x123, offset 5'], correctOptionId: 'a', explanation: '0x5123 = 5 × 0x1000 + 0x123, nên page 5 có offset 0x123.' },
      { prompt: 'Vì sao swapping quá thường xuyên làm hệ thống chậm?', options: ['Lưu trữ có độ trễ cao hơn RAM nên trao đổi trang tốn thời gian', 'Swapping làm CPU mất khả năng thực thi lệnh', 'Page table bị xóa vĩnh viễn', 'Mọi thread bị chuyển thành kernel'], correctOptionId: 'a', explanation: 'Đọc/ghi trang từ lưu trữ chậm hơn RAM nhiều, tạo áp lực I/O.' },
    ],
  },
] as const;

async function seedLessons() {
  for (const [index, lesson] of lessonExamples.entries()) {
    const { questions, ...lessonData } = lesson;
    await prisma.lesson.upsert({ where: { id: lesson.id }, create: lessonData, update: {} });
    const quizId = ids.quizzes[index];
    await prisma.quiz.upsert({ where: { lessonId: lesson.id }, create: { id: quizId, lessonId: lesson.id, title: `Quiz: ${lesson.title}` }, update: { title: `Quiz: ${lesson.title}` } });
    for (const [position, [prompt, correct, wrong, explanation]] of questions.entries()) {
      const id = fixedId('23000000', index * 10 + position + 1);
      const correctFirst = (index + position) % 2 === 0;
      const options = correctFirst
        ? [{ id: 'option-a', label: correct }, { id: 'option-b', label: wrong }]
        : [{ id: 'option-a', label: wrong }, { id: 'option-b', label: correct }];
      await prisma.quizQuestion.upsert({
        where: { quizId_position: { quizId, position } },
        create: { id, quizId, prompt, options, correctOptionId: correctFirst ? 'option-a' : 'option-b', explanation, position },
        update: {},
      });
    }
  }
  for (const [index, lesson] of operatingSystemsLessons.entries()) {
    const { questions, ...lessonData } = lesson;
    await prisma.lesson.upsert({ where: { id: lesson.id }, create: lessonData, update: {} });
    const lessonIndex = lessonExamples.length + index;
    const quizId = ids.quizzes[lessonIndex];
    await prisma.quiz.upsert({ where: { lessonId: lesson.id }, create: { id: quizId, lessonId: lesson.id, title: `Quiz: ${lesson.title}` }, update: { title: `Quiz: ${lesson.title}` } });
    for (const [position, question] of questions.entries()) {
      const options = question.options.map((label, optionIndex) => ({ id: ['a', 'b', 'c', 'd'][optionIndex], label }));
      await prisma.quizQuestion.upsert({
        where: { quizId_position: { quizId, position } },
        create: { id: fixedId('23000000', lessonIndex * 10 + position + 1), quizId, ...question, options, position },
        update: {},
      });
    }
  }
  await prisma.studyTask.updateMany({ where: { id: fixedId('60000000', 2) }, data: { lessonId: ids.lessons[2] } });
}

type SeedData = {
  users: Prisma.UserCreateManyInput[];
  courses: Prisma.CourseCreateManyInput[];
  topics: Prisma.TopicCreateManyInput[];
  classes: Prisma.ClassCreateManyInput[];
  members: Prisma.ClassMemberCreateManyInput[];
  assessments: Prisma.AssessmentResultCreateManyInput[];
  plans: Prisma.StudyPlanCreateManyInput[];
  tasks: Prisma.StudyTaskCreateManyInput[];
  feedback: Prisma.FeedbackCreateManyInput[];
};

const dayMs = 24 * 60 * 60 * 1000;
const offsetDays = (seedNow: Date, days: number) => new Date(seedNow.getTime() + days * dayMs);

function buildSeedData(seedNow: Date, passwordHash: string): SeedData {
  const studentRows: Prisma.UserCreateManyInput[] = [
    { id: ids.studentOne, fullName: 'Student One', email: 'student.one@example.test', role: Role.STUDENT, passwordHash },
    { id: ids.studentTwo, fullName: 'Student Two', email: 'student.two@example.test', role: Role.STUDENT, passwordHash },
    { id: fixedId('10000000', 3), fullName: 'Demo Teacher', email: 'teacher@example.test', role: Role.TEACHER, passwordHash },
    { id: fixedId('10000000', 4), fullName: 'Demo Administrator', email: 'admin@example.test', role: Role.ADMINISTRATOR, passwordHash },
    { id: fixedId('10000000', 5), fullName: 'Disabled Student', email: 'disabled.student@example.test', role: Role.STUDENT, status: 'DISABLED', passwordHash },
    { id: ids.teacherTwo, fullName: 'Demo Teacher Two', email: 'teacher.two@example.test', role: Role.TEACHER, passwordHash },
    ...ids.students.map((id, index) => ({
      id,
      fullName: `Student ${String(index + 3).padStart(2, '0')}`,
      email: `student.${String(index + 3).padStart(2, '0')}@example.test`,
      role: Role.STUDENT,
      passwordHash,
    })),
  ];
  const users: Prisma.UserCreateManyInput[] = studentRows;
  const courses: Prisma.CourseCreateManyInput[] = [{ id: ids.course, name: 'Computer Science Foundations', description: 'Seed course for local development.' }];
  const topics: Prisma.TopicCreateManyInput[] = canonicalTopics.map(({ id, name }) => ({ id, courseId: ids.course, name }));
  const classes: Prisma.ClassCreateManyInput[] = [
    { id: ids.classOne, name: 'Class A', teacherId: fixedId('10000000', 3) },
    { id: ids.classTwo, name: 'Class B', teacherId: fixedId('10000000', 3) },
    { id: ids.classThree, name: 'Class C - Chưa đủ dữ liệu', teacherId: ids.teacherTwo },
  ];
  const members: Prisma.ClassMemberCreateManyInput[] = [
    { classId: ids.classOne, studentId: ids.studentOne },
    { classId: ids.classOne, studentId: ids.studentTwo },
    { classId: ids.classTwo, studentId: ids.studentOne },
    ...ids.students.map((studentId, index) => ({
      classId: index < 4 ? ids.classOne : index < 6 ? ids.classTwo : ids.classThree,
      studentId,
    })),
  ];

  const assessments: Prisma.AssessmentResultCreateManyInput[] = [
    { id: fixedId('50000000', 1), studentId: ids.studentOne, topicId: ids.topics[3][0], score: new Prisma.Decimal('55'), evaluatedAt: new Date('2026-10-20T00:00:00.000Z') },
    { id: fixedId('50000000', 2), studentId: ids.studentOne, topicId: ids.topics[3][0], score: new Prisma.Decimal('85'), evaluatedAt: new Date('2026-10-25T00:00:00.000Z') },
    { id: fixedId('50000000', 3), studentId: ids.studentOne, topicId: ids.topics[5][0], score: new Prisma.Decimal('79.99'), evaluatedAt: new Date('2026-10-25T00:00:00.000Z') },
    { id: fixedId('50000000', 4), studentId: ids.studentTwo, topicId: ids.topics[0][0], score: new Prisma.Decimal('62.25'), evaluatedAt: new Date('2026-10-26T08:00:00.000Z') },
    { id: fixedId('50000000', 5), studentId: ids.studentOne, topicId: ids.topics[4][0], score: new Prisma.Decimal('60'), evaluatedAt: new Date('2026-10-25T00:00:00.000Z') },
    { id: fixedId('50000000', 6), studentId: ids.studentOne, topicId: ids.topics[6][0], score: new Prisma.Decimal('59.99'), evaluatedAt: new Date('2026-10-25T00:00:00.000Z') },
    { id: fixedId('50000000', 7), studentId: ids.studentOne, topicId: ids.topics[7][0], score: new Prisma.Decimal('80'), evaluatedAt: new Date('2026-10-25T00:00:00.000Z') },
  ];
  let assessmentNumber = 8;
  const addHistory = (studentId: string, topicId: string, finalScore: number, offsets: number[], shifts: number[]) => {
    offsets.forEach((weeksAgo, index) => {
      assessments.push({
        id: fixedId('50000000', assessmentNumber++),
        studentId,
        topicId,
        score: new Prisma.Decimal(String(Math.max(0, Math.min(100, finalScore + shifts[index])))),
        evaluatedAt: offsetDays(seedNow, -weeksAgo * 7),
      });
    });
  };
  const strongFinalScores = [
    [80, 77, 89, 74, 82, 78, 86, 83, 75],
    [72, 75, 78, 81, 84, 87, 90, 73, 76],
    [94, 88, 92, 85, 89, 96, 91, 87, 93],
    [77, 74, 79, 71, 75, 78, 73, 82, 76],
  ];
  const strongHistories = [
    { offsets: [8, 4, 1], shifts: [-24, -10, 0] },
    { offsets: [6, 1], shifts: [14, 0] },
    { offsets: [8, 4, 1], shifts: [-8, -3, 0] },
    { offsets: [6, 1], shifts: [-6, 0] },
  ];
  strongFinalScores.forEach((scores, studentIndex) => scores.forEach((score, topicIndex) => {
    const history = strongHistories[studentIndex];
    if (topicIndex === 1) {
      assessmentNumber += history.offsets.length;
      return;
    }
    addHistory(ids.students[studentIndex], ids.topics[topicIndex][0], score, history.offsets, history.shifts);
  }));

  const concernTopics = [ids.topics[3][0], ids.topics[4][0], ids.topics[5][0], ids.topics[6][0], ids.topics[7][0]];
  const concernScores = [
    [32, 38, 34, 29, 40],
    [42, 40, 39, 35, 44],
  ];
  concernScores.forEach((scores, studentIndex) => scores.forEach((score, topicIndex) => {
    const shifts = studentIndex === 0 ? [18, 9, 0] : [-8, -3, 0];
    addHistory(ids.students[studentIndex + 4], concernTopics[topicIndex], score, [8, 4, 1], shifts);
  }));

  const plans: Prisma.StudyPlanCreateManyInput[] = [
    { id: fixedId('40000000', 1), studentId: ids.studentOne, title: 'Foundations study plan', goal: 'Build core computing knowledge', availableMinutesPerWeek: 300, startDate: new Date('2026-10-01T00:00:00.000Z'), endDate: new Date('2026-12-31T23:59:59.000Z'), status: StudyPlanStatus.ACTIVE },
    { id: fixedId('40000000', 2), studentId: ids.studentTwo, title: 'Archived study plan', goal: 'Review introductory topics', availableMinutesPerWeek: 120, startDate: new Date('2026-10-01T00:00:00.000Z'), endDate: new Date('2026-12-31T23:59:59.000Z'), status: StudyPlanStatus.ARCHIVED },
    { id: fixedId('40000000', 3), studentId: ids.students[0], title: 'Build strong foundations', goal: 'Practice core topics and retain a steady routine', availableMinutesPerWeek: 240, startDate: offsetDays(seedNow, -30), endDate: offsetDays(seedNow, 30), status: StudyPlanStatus.ACTIVE },
    { id: fixedId('40000000', 4), studentId: ids.students[1], title: 'Strengthen problem solving', goal: 'Improve accuracy through regular practice', availableMinutesPerWeek: 300, startDate: offsetDays(seedNow, -30), endDate: offsetDays(seedNow, 30), status: StudyPlanStatus.ACTIVE },
    { id: fixedId('40000000', 5), studentId: ids.students[2], title: 'Core topics completed', goal: 'Complete the planned review of core topics', availableMinutesPerWeek: 180, startDate: offsetDays(seedNow, -45), endDate: offsetDays(seedNow, -5), status: StudyPlanStatus.COMPLETED },
    { id: fixedId('40000000', 6), studentId: ids.students[3], title: 'Earlier review plan', goal: 'Review introductory material', availableMinutesPerWeek: 120, startDate: offsetDays(seedNow, -70), endDate: offsetDays(seedNow, -35), status: StudyPlanStatus.ARCHIVED },
    { id: fixedId('40000000', 7), studentId: ids.students[4], title: 'Recovery plan', goal: 'Rebuild weak topics and catch up on overdue practice', availableMinutesPerWeek: 240, startDate: offsetDays(seedNow, -30), endDate: offsetDays(seedNow, 30), status: StudyPlanStatus.ACTIVE },
    { id: fixedId('40000000', 8), studentId: ids.students[5], title: 'Focused review completed', goal: 'Complete focused practice in priority topics', availableMinutesPerWeek: 180, startDate: offsetDays(seedNow, -45), endDate: offsetDays(seedNow, -2), status: StudyPlanStatus.COMPLETED },
    { id: ids.emptyTasksPlan, studentId: ids.students[6], title: 'Plan without tasks', goal: 'Review a plan with no tasks yet', availableMinutesPerWeek: 120, startDate: offsetDays(seedNow, -1), endDate: offsetDays(seedNow, 30), status: StudyPlanStatus.ACTIVE },
  ];

  const tasks: Prisma.StudyTaskCreateManyInput[] = [
    { id: fixedId('60000000', 1), studyPlanId: fixedId('40000000', 1), topicId: ids.topics[0][0], title: 'Review sorting', goal: 'Complete: Review sorting', expectedMinutes: 45, dueDate: new Date('2026-10-20T12:00:00.000Z'), priority: Priority.HIGH, status: StudyTaskStatus.TODO },
    { id: fixedId('60000000', 2), studyPlanId: fixedId('40000000', 1), topicId: ids.topics[1][0], title: 'Practice SQL joins', goal: 'Complete: Practice SQL joins', expectedMinutes: 45, dueDate: new Date('2026-10-24T12:00:00.000Z'), priority: Priority.MEDIUM, status: StudyTaskStatus.COMPLETED, completedAt: new Date('2026-10-26T08:00:00.000Z') },
    { id: fixedId('60000000', 3), studyPlanId: fixedId('40000000', 1), topicId: ids.topics[2][0], title: 'Read network layers', goal: 'Complete: Read network layers', expectedMinutes: 45, dueDate: new Date('2026-10-28T12:00:00.000Z'), priority: Priority.LOW, status: StudyTaskStatus.TODO },
  ];
  let taskNumber = 4;
  const addTask = (planId: string, topicId: string, title: string, status: StudyTaskStatus, dueInDays: number, completedInDays?: number) => {
    tasks.push({
      id: fixedId('60000000', taskNumber++),
      studyPlanId: planId,
      topicId,
      title,
      goal: `Complete: ${title}`,
      expectedMinutes: 30 + taskNumber % 4 * 15,
      dueDate: offsetDays(seedNow, dueInDays),
      priority: [Priority.LOW, Priority.MEDIUM, Priority.HIGH][taskNumber % 3],
      status,
      completedAt: completedInDays === undefined ? null : offsetDays(seedNow, completedInDays),
    });
  };
  const completedTask = (planId: string, topicIndex: number, title: string, dueDays: number) => addTask(planId, ids.topics[topicIndex][0], title, StudyTaskStatus.COMPLETED, dueDays, dueDays + 1);
  const todoTask = (planId: string, topicIndex: number, title: string, dueDays: number) => addTask(planId, ids.topics[topicIndex][0], title, StudyTaskStatus.TODO, dueDays);

  const planThree = fixedId('40000000', 3);
  completedTask(planThree, 0, 'Practice sorting patterns', -14);
  completedTask(planThree, 3, 'Review data structures', -7);
  todoTask(planThree, 4, 'Practice JavaScript functions', 1);
  todoTask(planThree, 5, 'Review database keys', 5);
  const planFour = fixedId('40000000', 4);
  completedTask(planFour, 1, 'Practice relational queries', -20);
  completedTask(planFour, 2, 'Review network layers', -12);
  completedTask(planFour, 3, 'Practice data structures', -6);
  todoTask(planFour, 7, 'Review API contracts', 5);
  const planFive = fixedId('40000000', 5);
  completedTask(planFive, 0, 'Complete sorting review', -20);
  completedTask(planFive, 5, 'Complete database review', -14);
  completedTask(planFive, 6, 'Complete testing review', -10);
  const planSix = fixedId('40000000', 6);
  completedTask(planSix, 0, 'Finish introductory algorithms', -60);
  todoTask(planSix, 1, 'Revisit database basics', -52);
  todoTask(planSix, 2, 'Review network concepts', -44);
  const planSeven = fixedId('40000000', 7);
  completedTask(planSeven, 3, 'Finish one priority exercise', -16);
  completedTask(planSeven, 4, 'Finish a second priority exercise', -13);
  todoTask(planSeven, 5, 'Catch up on database practice', -7);
  todoTask(planSeven, 6, 'Complete testing exercises', -4);
  todoTask(planSeven, 7, 'Review overdue API work', -2);
  todoTask(planSeven, 8, 'Practice Git workflows', 1);
  todoTask(planSeven, 0, 'Plan the next algorithms session', 8);
  const planEight = fixedId('40000000', 8);
  completedTask(planEight, 3, 'Complete data structures practice', -20);
  completedTask(planEight, 4, 'Complete JavaScript practice', -14);
  completedTask(planEight, 5, 'Complete database practice', -8);
  completedTask(planEight, 7, 'Complete API practice', -4);

  const feedback: Prisma.FeedbackCreateManyInput[] = Object.values(FeedbackTag).map((tag, index) => ({
    id: fixedId('70000000', index + 1),
    userId: index % 2 ? fixedId('10000000', 3) : ids.studentOne,
    tag,
    rating: index + 1,
    content: `Seed feedback for ${tag.toLowerCase().replaceAll('_', ' ')}.`,
  }));

  return { users, courses, topics, classes, members, assessments, plans, tasks, feedback };
}

function failPreflight(reason: string): never {
  throw new Error(`Seed preflight failed: ${reason}`);
}

function canonicalizeLegacyTopic(value: unknown): unknown {
  if (value === duplicateDatabaseTopicId) return ids.topics[5][0];
  if (Array.isArray(value)) return value.map(canonicalizeLegacyTopic);
  if (!value || typeof value !== 'object') return value;
  const result = Object.fromEntries(Object.entries(value).map(([key, item]) => [key, canonicalizeLegacyTopic(item)]));
  if ((value as Record<string, unknown>).id === duplicateDatabaseTopicId) {
    result.id = ids.topics[5][0];
    if ((value as Record<string, unknown>).name === 'Databases') result.name = 'Database';
  }
  return result;
}

async function consolidateTopics(tx: Prisma.TransactionClient) {
  const keeper = await tx.topic.findUnique({ where: { id: ids.topics[5][0] } });
  if (!keeper || keeper.courseId !== ids.course || keeper.name !== 'Database') {
    throw new Error('Topic consolidation requires the existing Database Topic ID to be intact');
  }
  const duplicate = await tx.topic.findUnique({ where: { id: duplicateDatabaseTopicId } });
  if (duplicate) {
    if (duplicate.courseId !== ids.course || duplicate.name !== 'Databases') {
      throw new Error('Refusing to merge an unexpected Topic occupying the legacy Databases ID');
    }
    const [otherDatabaseNames, snapshotRefs] = await Promise.all([
      tx.topic.count({ where: { courseId: ids.course, name: { in: ['Database', 'Databases'] }, id: { notIn: [keeper.id, duplicate.id] } } }),
      tx.$queryRawUnsafe<Array<{ count: number }>>(
        "SELECT ((SELECT count(*) FROM class_analysis_reports WHERE input_snapshot::text LIKE '%' || $1 || '%' OR analysis_result::text LIKE '%' || $1 || '%') + (SELECT count(*) FROM feedback_analyses WHERE input_snapshot::text LIKE '%' || $1 || '%' OR analysis_result::text LIKE '%' || $1 || '%'))::int AS count",
        duplicateDatabaseTopicId,
      ),
    ]);
    if (otherDatabaseNames || snapshotRefs[0]?.count) {
      throw new Error('Topic merge stopped: duplicate names or immutable analysis snapshots reference the legacy Topic');
    }
    await tx.lesson.updateMany({ where: { topicId: duplicate.id }, data: { topicId: keeper.id } });
    await tx.assessmentResult.updateMany({ where: { topicId: duplicate.id }, data: { topicId: keeper.id } });
    await tx.studyTask.updateMany({ where: { topicId: duplicate.id }, data: { topicId: keeper.id } });
    const contexts = await tx.temporaryContext.findMany({ select: { id: true, payload: true, replayResult: true } });
    for (const context of contexts) {
      const payload = canonicalizeLegacyTopic(context.payload) as Prisma.InputJsonValue;
      const replayResult = context.replayResult === null ? null : canonicalizeLegacyTopic(context.replayResult) as Prisma.InputJsonValue;
      if (JSON.stringify(payload) !== JSON.stringify(context.payload) || JSON.stringify(replayResult) !== JSON.stringify(context.replayResult)) {
        await tx.temporaryContext.update({ where: { id: context.id }, data: { payload, replayResult: replayResult ?? Prisma.DbNull } });
      }
    }
    await tx.topic.delete({ where: { id: duplicate.id } });
  }

  const databaseNames = await tx.topic.findMany({ where: { courseId: ids.course, name: { in: ['Database', 'Databases'] } }, select: { id: true, name: true } });
  if (databaseNames.length !== 1 || databaseNames[0].id !== keeper.id || databaseNames[0].name !== 'Database') {
    throw new Error('Topic merge stopped because Database/Databases are duplicated or the canonical Topic is missing');
  }

  const operatingSystems = await tx.topic.findUnique({ where: { id: ids.operatingSystemsTopic } });
  const sameName = await tx.topic.findMany({ where: { courseId: ids.course, name: 'Operating Systems' } });
  if (operatingSystems && (operatingSystems.courseId !== ids.course || operatingSystems.name !== 'Operating Systems')) {
    throw new Error('Operating Systems Topic ID is already used by different data');
  }
  if (sameName.some(({ id }) => id !== ids.operatingSystemsTopic)) throw new Error('Operating Systems Topic already exists with an unexpected ID');
  if (!operatingSystems) await tx.topic.create({ data: {
    id: ids.operatingSystemsTopic,
    courseId: ids.course,
    name: 'Operating Systems',
  } });
}

async function allFixtureRowsExist(data: SeedData, excludedPlanIds: string[] = [], excludedTopicIds: string[] = []): Promise<boolean> {
  const planIds = data.plans.map(({ id }) => id!).filter((id) => !excludedPlanIds.includes(id));
  const topicIds = data.topics.map(({ id }) => id!).filter((id) => !excludedTopicIds.includes(id));
  const [users, courses, topics, classes, members, assessments, plans, tasks, feedback] = await Promise.all([
    prisma.user.count({ where: { id: { in: data.users.map(({ id }) => id!) } } }),
    prisma.course.count({ where: { id: { in: data.courses.map(({ id }) => id!) } } }),
    prisma.topic.count({ where: { id: { in: topicIds } } }),
    prisma.class.count({ where: { id: { in: data.classes.map(({ id }) => id!) } } }),
    prisma.classMember.count({ where: { OR: data.members.map(({ classId, studentId }) => ({ classId, studentId })) } }),
    prisma.assessmentResult.count({ where: { id: { in: data.assessments.map(({ id }) => id!) } } }),
    prisma.studyPlan.count({ where: { id: { in: planIds } } }),
    prisma.studyTask.count({ where: { id: { in: data.tasks.map(({ id }) => id!) } } }),
    prisma.feedback.count({ where: { id: { in: data.feedback.map(({ id }) => id!) } } }),
  ]);
  return users === data.users.length
    && courses === data.courses.length
    && topics === topicIds.length
    && classes === data.classes.length
    && members === data.members.length
    && assessments === data.assessments.length
    && plans === planIds.length
    && tasks === data.tasks.length
    && feedback === data.feedback.length;
}

async function preflight(data: SeedData, seedNow: Date): Promise<boolean> {
  const emails = data.users.map(({ email }) => email!);
  const userIds = data.users.map(({ id }) => id!);
  const existingUsers = await prisma.user.findMany({
    where: { OR: [{ id: { in: userIds } }, { email: { in: emails } }] },
    select: { id: true, email: true, role: true },
  });
  for (const expected of data.users) {
    const byId = existingUsers.find((user) => user.id === expected.id);
    const byEmail = existingUsers.find((user) => user.email === expected.email);
    if ((byId && (byId.email !== expected.email || byId.role !== expected.role))
      || (byEmail && byEmail.id !== expected.id)) {
      failPreflight('a seeded User ID/email belongs to a different account');
    }
  }

  const [existingTopics, existingNewClass, existingAssessments, existingPlans, existingTasks, existingFeedback] = await Promise.all([
    prisma.topic.findMany({ where: { id: { in: data.topics.map(({ id }) => id!) } }, select: { id: true, courseId: true } }),
    prisma.class.findUnique({ where: { id: ids.classThree }, select: { teacherId: true } }),
    prisma.assessmentResult.findMany({ where: { id: { in: data.assessments.map(({ id }) => id!) } }, select: { id: true, studentId: true, topicId: true } }),
    prisma.studyPlan.findMany({ where: { id: { in: data.plans.map(({ id }) => id!) } }, select: { id: true, studentId: true } }),
    prisma.studyTask.findMany({ where: { id: { in: data.tasks.map(({ id }) => id!) } }, select: { id: true, studyPlanId: true, topicId: true } }),
    prisma.feedback.findMany({ where: { id: { in: data.feedback.map(({ id }) => id!) } }, select: { id: true, userId: true } }),
  ]);
  if (existingTopics.some((topic) => topic.courseId !== ids.course)) failPreflight('an MVP Topic ID belongs to another Course');
  if (existingNewClass && existingNewClass.teacherId !== ids.teacherTwo) failPreflight('the new Class ID belongs to another Teacher');
  if (existingAssessments.some((row) => {
    const expected = data.assessments.find(({ id }) => id === row.id)!;
    return row.studentId !== expected.studentId || (row.topicId !== expected.topicId
      && !(row.topicId === duplicateDatabaseTopicId && expected.topicId === ids.topics[5][0]));
  })) failPreflight('an AssessmentResult ID belongs to another Student or Topic');
  if (existingPlans.some((row) => {
    const expected = data.plans.find(({ id }) => id === row.id)!;
    return row.studentId !== expected.studentId;
  })) failPreflight('a StudyPlan ID belongs to another Student');
  if (existingTasks.some((row) => {
    const expected = data.tasks.find(({ id }) => id === row.id)!;
    return row.studyPlanId !== expected.studyPlanId || (row.topicId !== expected.topicId
      && !(row.topicId === duplicateDatabaseTopicId && expected.topicId === ids.topics[5][0]));
  })) failPreflight('a StudyTask ID belongs to another StudyPlan or Topic');
  if (existingFeedback.some((row) => {
    const expected = data.feedback.find(({ id }) => id === row.id)!;
    return row.userId !== expected.userId;
  })) failPreflight('a Feedback ID belongs to another User');

  const isComplete = await allFixtureRowsExist(data);
  if (isComplete) return true;
  if (await allFixtureRowsExist(data, [], [ids.operatingSystemsTopic])) return true;

  if (await allFixtureRowsExist(data, [ids.emptyTasksPlan])) {
    const student = await prisma.user.findUnique({ where: { id: ids.students[6] }, select: { role: true, status: true } });
    if (student?.role !== Role.STUDENT || student.status !== 'ACTIVE') failPreflight('the empty-plan fixture requires an ACTIVE Student');
    const currentPlan = await prisma.studyPlan.findFirst({
      where: { studentId: ids.students[6], status: { in: [StudyPlanStatus.ACTIVE, StudyPlanStatus.COMPLETED] } },
      select: { id: true },
    });
    if (currentPlan) failPreflight('Student 09 already has a current StudyPlan');
    return false;
  }

  const currentPlanSeeds = data.plans.filter(({ status }) => status === StudyPlanStatus.ACTIVE || status === StudyPlanStatus.COMPLETED);
  const currentByStudent = new Map<string, Set<string>>();
  const existingSeedPlanIds = new Set(existingPlans.map(({ id }) => id));
  const existingCurrentPlans = await prisma.studyPlan.findMany({
    where: { studentId: { in: currentPlanSeeds.map(({ studentId }) => studentId) }, status: { in: [StudyPlanStatus.ACTIVE, StudyPlanStatus.COMPLETED] } },
    select: { id: true, studentId: true },
  });
  for (const plan of existingCurrentPlans) {
    currentByStudent.set(plan.studentId, new Set([...(currentByStudent.get(plan.studentId) ?? []), plan.id]));
  }
  for (const plan of currentPlanSeeds) {
    const existingIds = currentByStudent.get(plan.studentId) ?? new Set<string>();
    if (!existingSeedPlanIds.has(plan.id!) && [...existingIds].some((id) => id !== plan.id)) {
      failPreflight('a Student already has a different current plan');
    }
    existingIds.add(plan.id!);
    currentByStudent.set(plan.studentId, existingIds);
  }

  const seedStudentIds = [ids.studentOne, ids.studentTwo, ...ids.students];
  const [existingUsersForScenarios, existingMembers] = await Promise.all([
    prisma.user.findMany({ where: { id: { in: seedStudentIds } }, select: { id: true, role: true, status: true } }),
    prisma.classMember.findMany({ where: { classId: { in: [ids.classOne, ids.classTwo, ids.classThree] } } }),
  ]);
  const usersById = new Map(existingUsersForScenarios.map((user) => [user.id, user]));
  for (const expected of data.users.filter(({ id }) => seedStudentIds.includes(id!))) {
    const existing = usersById.get(expected.id!);
    if (!existing && expected.status !== 'DISABLED') usersById.set(expected.id!, { id: expected.id!, role: expected.role!, status: 'ACTIVE' });
  }
  if (seedStudentIds.filter((id) => usersById.get(id)?.role === Role.STUDENT && usersById.get(id)?.status === 'ACTIVE').length !== 10) {
    failPreflight('the ten demo Student accounts cannot all be ACTIVE without changing existing rows');
  }

  const allMembers = new Map<string, Prisma.ClassMemberCreateManyInput>();
  for (const member of [...existingMembers, ...data.members]) allMembers.set(`${member.classId}:${member.studentId}`, member);
  const membershipsByClass = new Map<string, Set<string>>();
  for (const member of allMembers.values()) {
    membershipsByClass.set(member.classId, new Set([...(membershipsByClass.get(member.classId) ?? []), member.studentId]));
  }
  const classStudentIds = [...new Set([...membershipsByClass.values()].flatMap((memberIds) => [...memberIds]))];
  const [existingClassResults, existingAllResults, existingPlansForScenarios] = await Promise.all([
    prisma.assessmentResult.findMany({ where: { studentId: { in: classStudentIds }, topic: { courseId: ids.course } } }),
    prisma.assessmentResult.findMany({ where: { studentId: { in: classStudentIds } }, select: { studentId: true } }),
    prisma.studyPlan.findMany({ where: { studentId: { in: classStudentIds } }, include: { tasks: true } }),
  ]);
  const resultsById = new Map(existingClassResults.map((result) => [result.id, {
    ...result,
    topicId: result.topicId === duplicateDatabaseTopicId ? ids.topics[5][0] : result.topicId,
  }]));
  for (const result of data.assessments) if (!resultsById.has(result.id!)) {
    resultsById.set(result.id!, result as typeof existingClassResults[number]);
  }
  const latestResults = new Map<string, typeof existingClassResults[number]>();
  for (const result of [...resultsById.values()].sort((a, b) => b.evaluatedAt.getTime() - a.evaluatedAt.getTime())) {
    const key = `${result.studentId}:${result.topicId}`;
    if (!latestResults.has(key)) latestResults.set(key, result);
  }
  const averagesForClass = (classId: string) => {
    const members = membershipsByClass.get(classId) ?? new Set<string>();
    const scoresByTopic = new Map<string, number[]>();
    for (const result of latestResults.values()) {
      if (!members.has(result.studentId)) continue;
      scoresByTopic.set(result.topicId, [...(scoresByTopic.get(result.topicId) ?? []), Number(result.score)]);
    }
    return [...scoresByTopic.values()].map((scores) => scores.reduce((sum, score) => sum + score, 0) / scores.length);
  };
  const classAverages = averagesForClass(ids.classOne);
  if (classAverages.length !== data.topics.length - 1 || classAverages.some((average) => average < 60)) {
    failPreflight('Class A cannot meet the no-Weak-Topic scenario without changing existing results');
  }
  if (!averagesForClass(ids.classTwo).some((average) => average < 60)) failPreflight('Class B cannot meet the Weak Topic scenario without changing existing results');

  const candidatePlans = new Map(existingPlansForScenarios.map((plan) => [plan.id, plan]));
  const existingTaskIds = new Set(existingTasks.map(({ id }) => id));
  for (const expectedPlan of data.plans) {
    const existingPlan = candidatePlans.get(expectedPlan.id!);
    if (existingPlan && existingPlan.status !== expectedPlan.status
      && data.tasks.some((task) => task.studyPlanId === expectedPlan.id && !existingTaskIds.has(task.id!))) {
      failPreflight('a changed StudyPlan has missing fixture tasks; refusing to alter its progress');
    }
  }
  for (const plan of data.plans) if (!candidatePlans.has(plan.id!)) {
    candidatePlans.set(plan.id!, { ...plan, tasks: data.tasks.filter((task) => task.studyPlanId === plan.id) } as typeof existingPlansForScenarios[number]);
  }
  const seedPlanIds = new Set(data.plans.map(({ id }) => id!));
  const resultingTasks = new Map<string, { id: string; studyPlanId: string; dueDate: Date; status: StudyTaskStatus; completedAt: Date | null }>();
  for (const plan of candidatePlans.values()) for (const task of plan.tasks) resultingTasks.set(task.id, {
    id: task.id,
    studyPlanId: task.studyPlanId,
    dueDate: new Date(task.dueDate),
    status: task.status,
    completedAt: task.completedAt ? new Date(task.completedAt) : null,
  });
  for (const task of data.tasks) if (!resultingTasks.has(task.id!)) resultingTasks.set(task.id!, {
    id: task.id!,
    studyPlanId: task.studyPlanId,
    dueDate: new Date(task.dueDate!),
    status: task.status!,
    completedAt: task.completedAt ? new Date(task.completedAt) : null,
  });
  for (const task of resultingTasks.values()) {
    if (!seedPlanIds.has(task.studyPlanId)) continue;
    const plan = candidatePlans.get(task.studyPlanId)!;
    if (task.dueDate < plan.startDate || task.dueDate > plan.endDate) failPreflight('a seeded task deadline is outside its plan dates');
    if ((task.status === StudyTaskStatus.COMPLETED) !== (task.completedAt !== null)) {
      failPreflight('a seeded task has an invalid status/completedAt combination');
    }
  }
  for (const plan of candidatePlans.values()) if (seedPlanIds.has(plan.id) && plan.status === StudyPlanStatus.COMPLETED
    && [...resultingTasks.values()].some((task) => task.studyPlanId === plan.id && task.status !== StudyTaskStatus.COMPLETED)) {
    failPreflight('a COMPLETED StudyPlan contains a non-COMPLETED task');
  }

  const classCStudentIds = membershipsByClass.get(ids.classThree) ?? new Set<string>();
  if (existingAllResults.some(({ studentId }) => classCStudentIds.has(studentId))) failPreflight('Class C Students already have assessment results');
  const currentClassCPlans = [...candidatePlans.values()].filter((plan) => classCStudentIds.has(plan.studentId)
    && (plan.status === StudyPlanStatus.ACTIVE || plan.status === StudyPlanStatus.COMPLETED)
    && plan.tasks.length > 0);
  if (currentClassCPlans.length) failPreflight('Class C already has a current plan with tasks');

  const studentSevenId = ids.students[4];
  const studentSevenResults = [...latestResults.values()].filter((result) => result.studentId === studentSevenId).map(({ score }) => Number(score));
  const studentSevenAverage = studentSevenResults.length ? studentSevenResults.reduce((sum, score) => sum + score, 0) / studentSevenResults.length : null;
  const studentSevenPlan = [...candidatePlans.values()].find((plan) => plan.studentId === studentSevenId
    && (plan.status === StudyPlanStatus.ACTIVE || plan.status === StudyPlanStatus.COMPLETED));
  if (studentSevenAverage === null || !studentSevenPlan) failPreflight('Student 7 lacks results or a current plan for teacher metrics');
  const studentSevenTasks = [...resultingTasks.values()].filter((task) => task.studyPlanId === studentSevenPlan.id);
  if (!studentSevenTasks.length) failPreflight('Student 7 lacks results or a current plan for teacher metrics');
  const completedTasks = studentSevenTasks.filter((task) => task.status === StudyTaskStatus.COMPLETED).length;
  const actualProgress = completedTasks / studentSevenTasks.length * 100;
  const dueTasks = studentSevenTasks.filter((task) => task.dueDate <= seedNow).length;
  const expectedProgress = dueTasks / studentSevenTasks.length * 100;
  const overdueTasks = studentSevenTasks.filter((task) => task.status === StudyTaskStatus.TODO && task.dueDate < seedNow).length;
  const nearDueTasks = studentSevenTasks.filter((task) => task.status === StudyTaskStatus.TODO
    && task.dueDate > seedNow && task.dueDate <= offsetDays(seedNow, 2)).length;
  const averageNeedsAttention = studentSevenAverage < 60;
  const progressNeedsAttention = actualProgress < 50;
  if (!averageNeedsAttention && !progressNeedsAttention && overdueTasks < 2) failPreflight('Student 7 does not meet Needs Attention rules');
  if (!(actualProgress < expectedProgress - 20)) failPreflight('Student 7 does not meet the Progress Warning rule');
  if (overdueTasks < 2 || nearDueTasks < 1) failPreflight('Student 7 lacks overdue or near-due TODO tasks');

  for (const [studentIndex, topicIndexes] of [[0, ids.topics.map((_, index) => index)], [1, ids.topics.map((_, index) => index)], [2, ids.topics.map((_, index) => index)], [3, ids.topics.map((_, index) => index)], [4, [3, 4, 5, 6, 7]], [5, [3, 4, 5, 6, 7]]] as const) {
    for (const topicIndex of topicIndexes) {
      const count = [...resultsById.values()].filter((result) => result.studentId === ids.students[studentIndex] && result.topicId === ids.topics[topicIndex][0]).length;
      if (count < 2) failPreflight('a seeded assessment history does not contain at least two attempts');
    }
  }
  if (currentPlanSeeds.some((plan) => !existingPlansForScenarios.some(({ id }) => id === plan.id)
    && [...(currentByStudent.get(plan.studentId) ?? [])].some((id) => id !== plan.id))) {
    failPreflight('a Student would have more than one current StudyPlan');
  }
  return false;
}

async function seed() {
  const password = process.env.SEED_PASSWORD;
  if (!password || password.length < 12) throw new Error('SEED_PASSWORD must contain at least 12 characters');
  const seedNow = new Date();
  const data = buildSeedData(seedNow, 'seed-password-placeholder');
  const complete = await preflight(data, seedNow);
  if (!complete) {
    const passwordHash = await argon2.hash(password, {
      type: argon2.argon2id,
      memoryCost: 19456,
      timeCost: 2,
      parallelism: 1,
    });
    data.users = data.users.map((user) => ({ ...user, passwordHash }));
  }
  await prisma.$transaction(async (tx) => {
    if (!complete) {
      await tx.user.createMany({ data: data.users, skipDuplicates: true });
      await tx.course.createMany({ data: data.courses, skipDuplicates: true });
      await tx.topic.createMany({ data: data.topics, skipDuplicates: true });
    }
    await consolidateTopics(tx);
    if (!complete) {
      await tx.class.createMany({ data: data.classes, skipDuplicates: true });
      await tx.classMember.createMany({ data: data.members, skipDuplicates: true });
      await tx.assessmentResult.createMany({ data: data.assessments, skipDuplicates: true });
      await tx.studyPlan.createMany({ data: data.plans, skipDuplicates: true });
      await tx.studyTask.createMany({ data: data.tasks, skipDuplicates: true });
      await tx.feedback.createMany({ data: data.feedback, skipDuplicates: true });
    }
  });
  await seedLessons();
}

seed()
  .then(() => console.log('Development seed data applied.'))
  .catch((error: unknown) => {
    console.error('Development seed failed.');
    throw error;
  })
  .finally(() => prisma.$disconnect());
