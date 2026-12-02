/**
 * Dữ liệu khởi tạo (Seed Data) - Trường THCS và THPT Phú Quới
 * Tác giả: Nguyễn Tấn Lộc
 * Hỗ trợ đa môn học & 3 loại câu hỏi: TNKQ, Trắc nghiệm Đúng/Sai (TNDS), Tự luận (TL)
 */

export const APP_BRAND = {
  schoolName: 'TRƯỜNG THCS VÀ THPT PHÚ QUỚI',
  author: 'Nguyễn Tấn Lộc',
  appName: 'Hệ thống tạo Đề cương, ma trận, đề kiểm tra dựa trên ngân hàng câu hỏi'
};

export const LEVELS = {
  NB: { code: 'NB', label: 'Biết (Nhận biết)', short: 'Nhận biết', targetPct: 40, badgeClass: 'badge-nb' },
  TH: { code: 'TH', label: 'Hiểu (Thông hiểu)', short: 'Thông hiểu', targetPct: 30, badgeClass: 'badge-th' },
  VD: { code: 'VD', label: 'Vận dụng', short: 'Vận dụng', targetPct: 20, badgeClass: 'badge-vd' },
  VDC: { code: 'VDC', label: 'Vận dụng cao', short: 'Vận dụng cao', targetPct: 10, badgeClass: 'badge-vdc' }
};

export const QUESTION_TYPES = {
  TNKQ: { code: 'TNKQ', label: 'Trắc nghiệm (A, B, C, D)', short: 'TNKQ', badgeClass: 'badge-tn' },
  TNDS: { code: 'TNDS', label: 'Trắc nghiệm Đúng/Sai (Đ/S)', short: 'Đúng/Sai', badgeClass: 'badge-tnds' },
  TL: { code: 'TL', label: 'Tự luận (TL)', short: 'Tự luận', badgeClass: 'badge-tl' }
};

export const TNDS_SCORING_RULE = {
  1: 0.25,
  2: 0.5,
  3: 0.75,
  4: 1.0
};

export const INITIAL_USERS = [
  { id: 'u_admin', username: 'admin', password: 'admin123', fullName: 'Nguyễn Tấn Lộc (Quản trị viên)', role: 'admin', active: true, subjectIds: [], createdAt: '2026-08-01T00:00:00Z' },
  { id: 'u_gv1', username: 'gv_tinhoc', password: '123456', fullName: 'Giáo viên Tổ Tin học', role: 'teacher', active: true, subjectIds: ['sub_tinhoc'], createdAt: '2026-08-01T00:00:00Z' }
];

export const INITIAL_SCHOOL_YEARS = [
  { id: 'y_2025_2026', name: '2025-2026', isDefault: false, createdAt: '2025-08-15T00:00:00Z' },
  { id: 'y_2026_2027', name: '2026-2027', isDefault: true, createdAt: '2026-08-15T00:00:00Z' }
];

export const INITIAL_SUBJECTS = [
  {
    id: 'sub_tinhoc',
    name: 'Tin học',
    bookSeries: 'Kết nối tri thức',
    grades: ['6', '7', '8', '9', '10', '11', '12'],
    topics: [
      'Chủ đề A. Máy tính và cộng đồng',
      'Chủ đề B. Mạng máy tính và Internet',
      'Chủ đề C. Tổ chức lưu trữ, tìm kiếm và trao đổi thông tin',
      'Chủ đề D. Đạo đức, pháp luật và văn hoá trong môi trường số',
      'Chủ đề E. Ứng dụng tin học',
      'Chủ đề F. Giải quyết vấn đề với sự trợ giúp của máy tính',
      'Chủ đề G. Hướng nghiệp với tin học'
    ],
    createdAt: '2026-08-01T00:00:00Z'
  },
  {
    id: 'sub_toan',
    name: 'Toán học',
    bookSeries: 'Kết nối tri thức',
    grades: ['6', '7', '8', '9', '10', '11', '12'],
    topics: [
      'Chủ đề 1. Số và Đại số',
      'Chủ đề 2. Hình học và Đo lường',
      'Chủ đề 3. Thống kê và Xác suất',
      'Chủ đề 4. Giải tích (THPT)'
    ],
    createdAt: '2026-08-01T00:00:00Z'
  },
  {
    id: 'sub_khtn',
    name: 'Khoa học tự nhiên',
    bookSeries: 'Kết nối tri thức',
    grades: ['6', '7', '8', '9'],
    topics: [
      'Chủ đề 1. Chất và sự biến đổi của chất',
      'Chủ đề 2. Vật sống',
      'Chủ đề 3. Năng lượng và sự biến đổi',
      'Chủ đề 4. Trái Đất và bầu trời'
    ],
    createdAt: '2026-08-01T00:00:00Z'
  }
];

// Danh sách Tựa bài học chuẩn theo file "Ten bai tin hoc.xlsx" (Tin học 6, 7, 8, 9 - Kết nối tri thức)
export const STANDARD_LESSON_TITLES = {
  '6': [
    { unit: 'Bài 1. Thông tin và dữ liệu', topic: 'Chủ đề A. Máy tính và cộng đồng' },
    { unit: 'Bài 2. Xử lí thông tin', topic: 'Chủ đề A. Máy tính và cộng đồng' },
    { unit: 'Bài 3. Thông tin trong máy tính', topic: 'Chủ đề A. Máy tính và cộng đồng' },
    { unit: 'Bài 4. Mạng máy tính', topic: 'Chủ đề B. Mạng máy tính và Internet' },
    { unit: 'Bài 5. Internet', topic: 'Chủ đề B. Mạng máy tính và Internet' },
    { unit: 'Bài 6. Mạng thông tin toàn cầu', topic: 'Chủ đề C. Tổ chức lưu trữ, tìm kiếm và trao đổi thông tin' },
    { unit: 'Bài 7. Tìm kiếm thông tin trên Internet', topic: 'Chủ đề C. Tổ chức lưu trữ, tìm kiếm và trao đổi thông tin' },
    { unit: 'Bài 8. Thư điện tử', topic: 'Chủ đề C. Tổ chức lưu trữ, tìm kiếm và trao đổi thông tin' },
    { unit: 'Bài 9. An toàn thông tin trên Internet', topic: 'Chủ đề D. Đạo đức, pháp luật và văn hoá trong môi trường số' },
    { unit: 'Bài 10. Sơ đồ tư duy', topic: 'Chủ đề E. Ứng dụng tin học' },
    { unit: 'Bài 11. Định dạng văn bản', topic: 'Chủ đề E. Ứng dụng tin học' },
    { unit: 'Bài 12. Trình bày thông tin ở dạng bảng', topic: 'Chủ đề E. Ứng dụng tin học' },
    { unit: 'Bài 13. Thực hành: Tìm kiếm và thay thế', topic: 'Chủ đề E. Ứng dụng tin học' },
    { unit: 'Bài 14. Hoàn thành sổ lưu niệm', topic: 'Chủ đề E. Ứng dụng tin học' },
    { unit: 'Bài 15. Thuật toán', topic: 'Chủ đề F. Giải quyết vấn đề với sự trợ giúp của máy tính' },
    { unit: 'Bài 16. Các cấu trúc điều khiển', topic: 'Chủ đề F. Giải quyết vấn đề với sự trợ giúp của máy tính' },
    { unit: 'Bài 17. Chương trình máy tính', topic: 'Chủ đề F. Giải quyết vấn đề với sự trợ giúp của máy tính' }
  ],
  '7': [
    { unit: 'Bài 1. Thiết bị vào - ra', topic: 'Chủ đề A. Máy tính và cộng đồng' },
    { unit: 'Bài 2. Phần mềm máy tính', topic: 'Chủ đề A. Máy tính và cộng đồng' },
    { unit: 'Bài 3. Quản lí dữ liệu trong máy tính', topic: 'Chủ đề A. Máy tính và cộng đồng' },
    { unit: 'Bài 4. Mạng xã hội và một số kênh trao đổi thông tin Internet', topic: 'Chủ đề C. Tổ chức lưu trữ, tìm kiếm và trao đổi thông tin' },
    { unit: 'Bài 5. Ứng xử trên mạng', topic: 'Chủ đề D. Đạo đức, pháp luật và văn hoá trong môi trường số' },
    { unit: 'Bài 6. Làm quen với phần mềm bảng tính', topic: 'Chủ đề E. Ứng dụng tin học' },
    { unit: 'Bài 7. Tính toán tự động trên trang tính', topic: 'Chủ đề E. Ứng dụng tin học' },
    { unit: 'Bài 8. Công cụ hỗ trợ tính toán', topic: 'Chủ đề E. Ứng dụng tin học' },
    { unit: 'Bài 9. Trình bày bảng tính', topic: 'Chủ đề E. Ứng dụng tin học' },
    { unit: 'Bài 10. Hoàn thiện bảng tính', topic: 'Chủ đề E. Ứng dụng tin học' },
    { unit: 'Bài 11. Tạo bài trình chiếu', topic: 'Chủ đề E. Ứng dụng tin học' },
    { unit: 'Bài 12. Định dạng đối tượng trên trang chiếu', topic: 'Chủ đề E. Ứng dụng tin học' },
    { unit: 'Bài 13. Thực hành tổng hợp: Hoàn thiện bài trình chiếu', topic: 'Chủ đề E. Ứng dụng tin học' },
    { unit: 'Bài 14. Thuật toán tìm kiếm tuần tự', topic: 'Chủ đề F. Giải quyết vấn đề với sự trợ giúp của máy tính' },
    { unit: 'Bài 15. Thuật toán tìm kiếm nhị phân', topic: 'Chủ đề F. Giải quyết vấn đề với sự trợ giúp của máy tính' },
    { unit: 'Bài 16. Thuật toán tìm kiếm sắp xếp', topic: 'Chủ đề F. Giải quyết vấn đề với sự trợ giúp của máy tính' }
  ],
  '8': [
    { unit: 'Bài 1. Lược sử công cụ tính toán', topic: 'Chủ đề A. Máy tính và cộng đồng' },
    { unit: 'Bài 2. Thông tin trong môi trường số', topic: 'Chủ đề C. Tổ chức lưu trữ, tìm kiếm và trao đổi thông tin' },
    { unit: 'Bài 3. Thực hành: Khai thác thông tin số', topic: 'Chủ đề C. Tổ chức lưu trữ, tìm kiếm và trao đổi thông tin' },
    { unit: 'Bài 4. Đạo đức và văn hóa trong sử dụng công nghệ kĩ thuật số', topic: 'Chủ đề D. Đạo đức, pháp luật và văn hoá trong môi trường số' },
    { unit: 'Bài 5. Sử dụng bảng tính giải quyết bài toán thực tế', topic: 'Chủ đề E. Ứng dụng tin học' },
    { unit: 'Bài 6. Sắp xếp và lọc dữ liệu', topic: 'Chủ đề E. Ứng dụng tin học' },
    { unit: 'Bài 7. Trình bày dữ liệu bằng biểu đồ', topic: 'Chủ đề E. Ứng dụng tin học' },
    { unit: 'Bài 8a. Làm việc với danh sách dạng liệt kê và hình ảnh trong văn bản', topic: 'Chủ đề E. Ứng dụng tin học' },
    { unit: 'Bài 9a. Tạo đầu trang, chân trang cho văn bản', topic: 'Chủ đề E. Ứng dụng tin học' },
    { unit: 'Bài 10a. Định dạng nâng cao cho trang chiếu', topic: 'Chủ đề E. Ứng dụng tin học' },
    { unit: 'Bài 11a. Sử dụng bản mẫu tạo bài trình chiếu', topic: 'Chủ đề E. Ứng dụng tin học' },
    { unit: 'Bài 12. Từ thuật toán đến chương trình', topic: 'Chủ đề F. Giải quyết vấn đề với sự trợ giúp của máy tính' },
    { unit: 'Bài 13. Biểu diễn dữ liệu', topic: 'Chủ đề F. Giải quyết vấn đề với sự trợ giúp của máy tính' },
    { unit: 'Bài 14. Cấu trúc điều khiển', topic: 'Chủ đề F. Giải quyết vấn đề với sự trợ giúp của máy tính' },
    { unit: 'Bài 15. Gỡ lỗi', topic: 'Chủ đề F. Giải quyết vấn đề với sự trợ giúp của máy tính' },
    { unit: 'Bài 16. Tin học với nghề nghiệp', topic: 'Chủ đề G. Hướng nghiệp với tin học' }
  ],
  '9': [
    { unit: 'Bài 1. Thế giới kĩ thuật số', topic: 'Chủ đề A. Máy tính và cộng đồng' },
    { unit: 'Bài 2. Thông tin trong giải quyết vấn đề', topic: 'Chủ đề C. Tổ chức lưu trữ, tìm kiếm và trao đổi thông tin' },
    { unit: 'Bài 3. Thực hành: Đánh giá chất lượng thông tin', topic: 'Chủ đề C. Tổ chức lưu trữ, tìm kiếm và trao đổi thông tin' },
    { unit: 'Bài 4. Một số vấn đề pháp lí về sử dụng dịch vụ Internet', topic: 'Chủ đề D. Đạo đức, pháp luật và văn hoá trong môi trường số' },
    { unit: 'Bài 5. Tìm hiểu phần mềm mô phỏng', topic: 'Chủ đề E. Ứng dụng tin học' },
    { unit: 'Bài 6. Thực hành: Khai thác phần mềm mô phỏng', topic: 'Chủ đề E. Ứng dụng tin học' },
    { unit: 'Bài 7. Trình bày thông tin trong trao đổi và hợp tác', topic: 'Chủ đề E. Ứng dụng tin học' },
    { unit: 'Bài 8. Thực hành: Sử dụng công cụ trực quan trình bày thông tin trong trao đổi và hợp tác', topic: 'Chủ đề E. Ứng dụng tin học' },
    { unit: 'Bài 9a. Sử dụng công cụ xác thực dữ liệu', topic: 'Chủ đề E. Ứng dụng tin học' },
    { unit: 'Bài 10a. Sử dụng hàm COUNTIF()', topic: 'Chủ đề E. Ứng dụng tin học' },
    { unit: 'Bài 11a. Sử dụng hàm SUMIF()', topic: 'Chủ đề E. Ứng dụng tin học' },
    { unit: 'Bài 12a. Sử dụng hàm IF()', topic: 'Chủ đề E. Ứng dụng tin học' },
    { unit: 'Bài 13a. Hoàn thiện bảng tính quản lí tài chính gia đình', topic: 'Chủ đề E. Ứng dụng tin học' },
    { unit: 'Bài 14. Giải quyết vấn đề', topic: 'Chủ đề F. Giải quyết vấn đề với sự trợ giúp của máy tính' },
    { unit: 'Bài 15. Bài toán Tin học', topic: 'Chủ đề F. Giải quyết vấn đề với sự trợ giúp của máy tính' },
    { unit: 'Bài 16. Lập chương trình máy tính', topic: 'Chủ đề F. Giải quyết vấn đề với sự trợ giúp của máy tính' },
    { unit: 'Bài 17. Tin học với nghề nghiệp', topic: 'Chủ đề G. Hướng nghiệp với tin học' }
  ]
};

// Toàn bộ Yêu cầu cần đạt Tin học 6, 7, 8, 9 gắn với Tựa bài chuẩn (Ten bai tin hoc.xlsx)
const RAW_CURRICULUM = [
  // ===================== LỚP 6 =====================
  { grade: '6', topic: 'Chủ đề A. Máy tính và cộng đồng', unit: 'Bài 1. Thông tin và dữ liệu', requirement: 'Phân biệt được thông tin với vật mang tin.' },
  { grade: '6', topic: 'Chủ đề A. Máy tính và cộng đồng', unit: 'Bài 1. Thông tin và dữ liệu', requirement: 'Nhận biết được sự khác nhau giữa thông tin và dữ liệu.' },
  { grade: '6', topic: 'Chủ đề A. Máy tính và cộng đồng', unit: 'Bài 1. Thông tin và dữ liệu', requirement: 'Nêu được ví dụ minh hoạ mối quan hệ giữa thông tin và dữ liệu.' },
  { grade: '6', topic: 'Chủ đề A. Máy tính và cộng đồng', unit: 'Bài 1. Thông tin và dữ liệu', requirement: 'Nêu được ví dụ minh hoạ tầm quan trọng của thông tin.' },
  { grade: '6', topic: 'Chủ đề A. Máy tính và cộng đồng', unit: 'Bài 2. Xử lí thông tin', requirement: 'Giải thích được máy tính là công cụ hiệu quả để thu thập, lưu trữ, xử lí và truyền thông tin. Nêu được ví dụ minh hoạ cụ thể.' },
  { grade: '6', topic: 'Chủ đề A. Máy tính và cộng đồng', unit: 'Bài 2. Xử lí thông tin', requirement: 'Nêu được các bước cơ bản trong xử lí thông tin.' },
  { grade: '6', topic: 'Chủ đề A. Máy tính và cộng đồng', unit: 'Bài 3. Thông tin trong máy tính', requirement: 'Giải thích được có thể biểu diễn thông tin chỉ với hai kí hiệu 0 và 1.' },
  { grade: '6', topic: 'Chủ đề A. Máy tính và cộng đồng', unit: 'Bài 3. Thông tin trong máy tính', requirement: 'Biết được bit là đơn vị nhỏ nhất trong lưu trữ thông tin.' },
  { grade: '6', topic: 'Chủ đề A. Máy tính và cộng đồng', unit: 'Bài 3. Thông tin trong máy tính', requirement: 'Nêu được tên và độ lớn (xấp xỉ theo hệ thập phân) của các đơn vị cơ bản đo dung lượng thông tin: Byte, KB, MB, GB, quy đổi được một cách gần đúng giữa các đơn vị đo lường này.' },
  { grade: '6', topic: 'Chủ đề A. Máy tính và cộng đồng', unit: 'Bài 3. Thông tin trong máy tính', requirement: 'Nêu được sơ lược khả năng lưu trữ của các thiết bị nhớ thông dụng như đĩa cứng, USB, CD, thẻ nhớ, …' },

  { grade: '6', topic: 'Chủ đề B. Mạng máy tính và Internet', unit: 'Bài 4. Mạng máy tính', requirement: 'Nêu được khái niệm và lợi ích của mạng máy tính.' },
  { grade: '6', topic: 'Chủ đề B. Mạng máy tính và Internet', unit: 'Bài 4. Mạng máy tính', requirement: 'Nêu được ví dụ cụ thể về trường hợp mạng không dây tiện dụng hơn mạng có dây.' },
  { grade: '6', topic: 'Chủ đề B. Mạng máy tính và Internet', unit: 'Bài 4. Mạng máy tính', requirement: 'Nêu được các thành phần chủ yếu của một mạng máy tính (máy tính và các thiết bị kết nối) và tên của một vài thiết bị mạng cơ bản như máy tính, cáp nối, Switch, Access Point,...' },
  { grade: '6', topic: 'Chủ đề B. Mạng máy tính và Internet', unit: 'Bài 5. Internet', requirement: 'Giới thiệu tóm tắt được các đặc điểm và ích lợi chính của Internet.' },

  { grade: '6', topic: 'Chủ đề C. Tổ chức lưu trữ, tìm kiếm và trao đổi thông tin', unit: 'Bài 6. Mạng thông tin toàn cầu', requirement: 'Trình bày được sơ lược về các khái niệm WWW, website, địa chỉ của website, trình duyệt.' },
  { grade: '6', topic: 'Chủ đề C. Tổ chức lưu trữ, tìm kiếm và trao đổi thông tin', unit: 'Bài 6. Mạng thông tin toàn cầu', requirement: 'Xem và nêu được những thông tin chính trên trang web cho trước.' },
  { grade: '6', topic: 'Chủ đề C. Tổ chức lưu trữ, tìm kiếm và trao đổi thông tin', unit: 'Bài 6. Mạng thông tin toàn cầu', requirement: 'Khai thác được thông tin trên một số trang web thông dụng như tra từ điển, xem thời tiết, tin thời sự,...' },
  { grade: '6', topic: 'Chủ đề C. Tổ chức lưu trữ, tìm kiếm và trao đổi thông tin', unit: 'Bài 7. Tìm kiếm thông tin trên Internet', requirement: 'Nêu được công dụng của máy tìm kiếm.' },
  { grade: '6', topic: 'Chủ đề C. Tổ chức lưu trữ, tìm kiếm và trao đổi thông tin', unit: 'Bài 7. Tìm kiếm thông tin trên Internet', requirement: 'Xác định được từ khoá ứng với một mục đích tìm kiếm cho trước.' },
  { grade: '6', topic: 'Chủ đề C. Tổ chức lưu trữ, tìm kiếm và trao đổi thông tin', unit: 'Bài 8. Thư điện tử', requirement: 'Nêu được những ưu, nhược điểm cơ bản của dịch vụ thư điện tử so với các phương thức liên lạc khác.' },
  { grade: '6', topic: 'Chủ đề C. Tổ chức lưu trữ, tìm kiếm và trao đổi thông tin', unit: 'Bài 8. Thư điện tử', requirement: 'Biết cách đăng kí tài khoản thư điện tử, thực hiện được một số thao tác cơ bản: đăng nhập tài khoản email, soạn và gửi email, thoát ra.' },

  { grade: '6', topic: 'Chủ đề D. Đạo đức, pháp luật và văn hoá trong môi trường số', unit: 'Bài 9. An toàn thông tin trên Internet', requirement: 'Giới thiệu được sơ lược về một số tác hại và nguy cơ bị hại khi tham gia Internet. Nêu và thực hiện được một số biện pháp phòng ngừa cơ bản với sự hướng dẫn của giáo viên.' },
  { grade: '6', topic: 'Chủ đề D. Đạo đức, pháp luật và văn hoá trong môi trường số', unit: 'Bài 9. An toàn thông tin trên Internet', requirement: 'Trình bày được tầm quan trọng của sự an toàn và hợp pháp của thông tin cá nhân và tập thể, nêu được ví dụ minh hoạ.' },
  { grade: '6', topic: 'Chủ đề D. Đạo đức, pháp luật và văn hoá trong môi trường số', unit: 'Bài 9. An toàn thông tin trên Internet', requirement: 'Bảo vệ được thông tin và tài khoản cá nhân với sự hỗ trợ của người lớn.' },
  { grade: '6', topic: 'Chủ đề D. Đạo đức, pháp luật và văn hoá trong môi trường số', unit: 'Bài 9. An toàn thông tin trên Internet', requirement: 'Nêu được một vài cách thông dụng để chia sẻ thông tin của bản thân và tập thể sao cho an toàn và hợp pháp.' },
  { grade: '6', topic: 'Chủ đề D. Đạo đức, pháp luật và văn hoá trong môi trường số', unit: 'Bài 9. An toàn thông tin trên Internet', requirement: 'Nhận diện được một số thông điệp (chẳng hạn email, yêu cầu kết bạn, lời mời tham gia câu lạc bộ,...) lừa đảo hoặc mang nội dung xấu.' },

  { grade: '6', topic: 'Chủ đề E. Ứng dụng tin học', unit: 'Bài 10. Sơ đồ tư duy', requirement: 'Sắp xếp được một cách logic và trình bày được dưới dạng sơ đồ tư duy các ý tưởng, khái niệm.' },
  { grade: '6', topic: 'Chủ đề E. Ứng dụng tin học', unit: 'Bài 10. Sơ đồ tư duy', requirement: 'Giải thích được lợi ích của sơ đồ tư duy, nêu được nhu cầu sử dụng phần mềm sơ đồ tư duy trong học tập và trao đổi thông tin.' },
  { grade: '6', topic: 'Chủ đề E. Ứng dụng tin học', unit: 'Bài 10. Sơ đồ tư duy', requirement: 'Sử dụng được phần mềm để tạo sơ đồ tư duy đơn giản phục vụ học tập và trao đổi thông tin.' },
  { grade: '6', topic: 'Chủ đề E. Ứng dụng tin học', unit: 'Bài 11. Định dạng văn bản', requirement: 'Trình bày được tác dụng của công cụ căn lề, định dạng, tìm kiếm, thay thế trong phần mềm soạn thảo văn bản.' },
  { grade: '6', topic: 'Chủ đề E. Ứng dụng tin học', unit: 'Bài 11. Định dạng văn bản', requirement: 'Thực hiện được việc định dạng văn bản, trình bày trang văn bản và in.' },
  { grade: '6', topic: 'Chủ đề E. Ứng dụng tin học', unit: 'Bài 12. Trình bày thông tin ở dạng bảng', requirement: 'Trình bày được thông tin ở dạng bảng.' },
  { grade: '6', topic: 'Chủ đề E. Ứng dụng tin học', unit: 'Bài 13. Thực hành: Tìm kiếm và thay thế', requirement: 'Sử dụng được công cụ tìm kiếm và thay thế của phần mềm soạn thảo.' },
  { grade: '6', topic: 'Chủ đề E. Ứng dụng tin học', unit: 'Bài 14. Hoàn thành sổ lưu niệm', requirement: 'Soạn thảo được văn bản phục vụ học tập và sinh hoạt hàng ngày; nêu được các chức năng đặc trưng của những phần mềm soạn thảo văn bản.' },

  { grade: '6', topic: 'Chủ đề F. Giải quyết vấn đề với sự trợ giúp của máy tính', unit: 'Bài 15. Thuật toán', requirement: 'Diễn tả được sơ lược khái niệm thuật toán, nêu được một vài ví dụ minh hoạ.' },
  { grade: '6', topic: 'Chủ đề F. Giải quyết vấn đề với sự trợ giúp của máy tính', unit: 'Bài 16. Các cấu trúc điều khiển', requirement: 'Mô tả được thuật toán đơn giản có các cấu trúc tuần tự, rẽ nhánh và lặp dưới dạng liệt kê hoặc sơ đồ khối.' },
  { grade: '6', topic: 'Chủ đề F. Giải quyết vấn đề với sự trợ giúp của máy tính', unit: 'Bài 17. Chương trình máy tính', requirement: 'Biết được chương trình là mô tả một thuật toán để máy tính “hiểu” và thực hiện được.' },

  // ===================== LỚP 7 =====================
  { grade: '7', topic: 'Chủ đề A. Máy tính và cộng đồng', unit: 'Bài 1. Thiết bị vào - ra', requirement: 'Biết và nhận ra được các thiết bị vào – ra có nhiều loại, hình dạng khác nhau, biết được chức năng của mỗi loại thiết bị này trong thu thập, lưu trữ, xử lí và truyền thông tin.' },
  { grade: '7', topic: 'Chủ đề A. Máy tính và cộng đồng', unit: 'Bài 1. Thiết bị vào - ra', requirement: 'Thực hiện đúng các thao tác với các thiết bị thông dụng của máy tính. Nêu được ví dụ cụ thể về những thao tác không đúng cách sẽ gây ra lỗi cho các thiết bị và hệ thống xử lí thông tin.' },
  { grade: '7', topic: 'Chủ đề A. Máy tính và cộng đồng', unit: 'Bài 2. Phần mềm máy tính', requirement: 'Giải thích được sơ lược chức năng điều khiển và quản lí của hệ điều hành, qua đó phân biệt được hệ điều hành với phần mềm ứng dụng.' },
  { grade: '7', topic: 'Chủ đề A. Máy tính và cộng đồng', unit: 'Bài 2. Phần mềm máy tính', requirement: 'Nêu được tên một số phần mềm ứng dụng đã sử dụng; giải thích được phần mở rộng của tên tệp cho biết tệp thuộc loại gì.' },
  { grade: '7', topic: 'Chủ đề A. Máy tính và cộng đồng', unit: 'Bài 3. Quản lí dữ liệu trong máy tính', requirement: 'Thao tác thành thạo với tệp và thư mục: tạo, sao chép, di chuyển, đổi tên, xoá tệp và thư mục.' },
  { grade: '7', topic: 'Chủ đề A. Máy tính và cộng đồng', unit: 'Bài 3. Quản lí dữ liệu trong máy tính', requirement: 'Biết được tệp chương trình cũng là dữ liệu, có thể được lưu trữ trong máy tính; nêu được ví dụ về biện pháp bảo vệ dữ liệu như sao lưu, phòng chống virus,...' },

  { grade: '7', topic: 'Chủ đề C. Tổ chức lưu trữ, tìm kiếm và trao đổi thông tin', unit: 'Bài 4. Mạng xã hội và một số kênh trao đổi thông tin Internet', requirement: 'Nêu được một số chức năng cơ bản của mạng xã hội. Nhận biết được một số website là mạng xã hội.' },
  { grade: '7', topic: 'Chủ đề C. Tổ chức lưu trữ, tìm kiếm và trao đổi thông tin', unit: 'Bài 4. Mạng xã hội và một số kênh trao đổi thông tin Internet', requirement: 'Sử dụng được một số chức năng cơ bản của một mạng xã hội để giao lưu và chia sẻ thông tin; nêu được tên một kênh trao đổi thông tin thông dụng trên Internet.' },
  { grade: '7', topic: 'Chủ đề C. Tổ chức lưu trữ, tìm kiếm và trao đổi thông tin', unit: 'Bài 4. Mạng xã hội và một số kênh trao đổi thông tin Internet', requirement: 'Nêu được ví dụ cụ thể về hậu quả của việc sử dụng thông tin vào mục đích sai trái.' },

  { grade: '7', topic: 'Chủ đề D. Đạo đức, pháp luật và văn hoá trong môi trường số', unit: 'Bài 5. Ứng xử trên mạng', requirement: 'Nêu được một số ví dụ truy cập không hợp lệ vào các nguồn thông tin và kênh truyền thông tin.' },
  { grade: '7', topic: 'Chủ đề D. Đạo đức, pháp luật và văn hoá trong môi trường số', unit: 'Bài 5. Ứng xử trên mạng', requirement: 'Thực hiện được giao tiếp qua mạng theo đúng quy tắc và bằng ngôn ngữ lịch sự, thể hiện ứng xử có văn hoá; biết được tác hại của bệnh nghiện Internet.' },
  { grade: '7', topic: 'Chủ đề D. Đạo đức, pháp luật và văn hoá trong môi trường số', unit: 'Bài 5. Ứng xử trên mạng', requirement: 'Nêu được cách ứng xử hợp lí khi gặp trên mạng những thông tin có nội dung xấu; biết nhờ người lớn giúp đỡ, tư vấn khi bị bắt nạt trên mạng.' },

  { grade: '7', topic: 'Chủ đề E. Ứng dụng tin học', unit: 'Bài 6. Làm quen với phần mềm bảng tính', requirement: 'Nêu được một số chức năng cơ bản của phần mềm bảng tính.' },
  { grade: '7', topic: 'Chủ đề E. Ứng dụng tin học', unit: 'Bài 7. Tính toán tự động trên trang tính', requirement: 'Sử dụng được công thức và dùng được địa chỉ trong công thức, tạo được bảng tính đơn giản có số liệu tính toán bằng công thức.' },
  { grade: '7', topic: 'Chủ đề E. Ứng dụng tin học', unit: 'Bài 7. Tính toán tự động trên trang tính', requirement: 'Giải thích được việc đưa các công thức vào bảng tính là một cách điều khiển tính toán tự động trên dữ liệu.' },
  { grade: '7', topic: 'Chủ đề E. Ứng dụng tin học', unit: 'Bài 8. Công cụ hỗ trợ tính toán', requirement: 'Thực hiện được một số phép toán thông dụng, sử dụng được một số hàm đơn giản như MAX, MIN, SUM, AVERAGE, COUNT,...' },
  { grade: '7', topic: 'Chủ đề E. Ứng dụng tin học', unit: 'Bài 9. Trình bày bảng tính', requirement: 'Thực hiện được một số thao tác đơn giản: chọn phông chữ, căn chỉnh dữ liệu trong ô tính, thay đổi độ rộng cột.' },
  { grade: '7', topic: 'Chủ đề E. Ứng dụng tin học', unit: 'Bài 10. Hoàn thiện bảng tính', requirement: 'Sử dụng được bảng tính điện tử để giải quyết một vài công việc cụ thể đơn giản.' },
  { grade: '7', topic: 'Chủ đề E. Ứng dụng tin học', unit: 'Bài 11. Tạo bài trình chiếu', requirement: 'Nêu được một số chức năng cơ bản của phần mềm trình chiếu.' },
  { grade: '7', topic: 'Chủ đề E. Ứng dụng tin học', unit: 'Bài 12. Định dạng đối tượng trên trang chiếu', requirement: 'Tạo được một báo cáo có tiêu đề, cấu trúc phân cấp, ảnh minh hoạ, hiệu ứng động; biết sử dụng các định dạng một cách hợp lí.' },
  { grade: '7', topic: 'Chủ đề E. Ứng dụng tin học', unit: 'Bài 13. Thực hành tổng hợp: Hoàn thiện bài trình chiếu', requirement: 'Sao chép được dữ liệu từ tệp văn bản sang trang trình chiếu.' },

  { grade: '7', topic: 'Chủ đề F. Giải quyết vấn đề với sự trợ giúp của máy tính', unit: 'Bài 14. Thuật toán tìm kiếm tuần tự', requirement: 'Giải thích và mô phỏng được hoạt động của thuật toán tìm kiếm tuần tự trên một bộ dữ liệu vào có kích thước nhỏ.' },
  { grade: '7', topic: 'Chủ đề F. Giải quyết vấn đề với sự trợ giúp của máy tính', unit: 'Bài 15. Thuật toán tìm kiếm nhị phân', requirement: 'Giải thích được mối liên quan giữa sắp xếp và tìm kiếm; mô phỏng được thuật toán tìm kiếm nhị phân; nêu được ý nghĩa của việc chia một bài toán thành những bài toán nhỏ hơn.' },
  { grade: '7', topic: 'Chủ đề F. Giải quyết vấn đề với sự trợ giúp của máy tính', unit: 'Bài 16. Thuật toán tìm kiếm sắp xếp', requirement: 'Giải thích được một vài thuật toán sắp xếp cơ bản, bằng các bước thủ công biểu diễn và mô phỏng được hoạt động của thuật toán đó.' },

  // ===================== LỚP 8 =====================
  { grade: '8', topic: 'Chủ đề A. Máy tính và cộng đồng', unit: 'Bài 1. Lược sử công cụ tính toán', requirement: 'Trình bày được sơ lược lịch sử phát triển máy tính.' },
  { grade: '8', topic: 'Chủ đề A. Máy tính và cộng đồng', unit: 'Bài 1. Lược sử công cụ tính toán', requirement: 'Nêu được ví dụ cho thấy sự phát triển máy tính đã đem đến những thay đổi lớn lao cho xã hội loài người.' },

  { grade: '8', topic: 'Chủ đề C. Tổ chức lưu trữ, tìm kiếm và trao đổi thông tin', unit: 'Bài 2. Thông tin trong môi trường số', requirement: 'Nêu được các đặc điểm của thông tin số: đa dạng, được thu thập ngày càng nhanh và nhiều, được lưu trữ với dung lượng khổng lồ, có tính bản quyền, có độ tin cậy rất khác nhau.' },
  { grade: '8', topic: 'Chủ đề C. Tổ chức lưu trữ, tìm kiếm và trao đổi thông tin', unit: 'Bài 2. Thông tin trong môi trường số', requirement: 'Trình bày được tầm quan trọng của việc biết khai thác các nguồn thông tin đáng tin cậy, nêu được ví dụ minh hoạ.' },
  { grade: '8', topic: 'Chủ đề C. Tổ chức lưu trữ, tìm kiếm và trao đổi thông tin', unit: 'Bài 3. Thực hành: Khai thác thông tin số', requirement: 'Sử dụng được công cụ tìm kiếm, xử lí và trao đổi thông tin trong môi trường số; chủ động tìm kiếm được thông tin để thực hiện nhiệm vụ.' },
  { grade: '8', topic: 'Chủ đề C. Tổ chức lưu trữ, tìm kiếm và trao đổi thông tin', unit: 'Bài 3. Thực hành: Khai thác thông tin số', requirement: 'Đánh giá được lợi ích của thông tin tìm được trong giải quyết vấn đề, nêu được ví dụ minh hoạ.' },

  { grade: '8', topic: 'Chủ đề D. Đạo đức, pháp luật và văn hoá trong môi trường số', unit: 'Bài 4. Đạo đức và văn hóa trong sử dụng công nghệ kĩ thuật số', requirement: 'Nhận biết và giải thích được một số biểu hiện vi phạm đạo đức và pháp luật, biểu hiện thiếu văn hoá khi sử dụng công nghệ kĩ thuật số.' },
  { grade: '8', topic: 'Chủ đề D. Đạo đức, pháp luật và văn hoá trong môi trường số', unit: 'Bài 4. Đạo đức và văn hóa trong sử dụng công nghệ kĩ thuật số', requirement: 'Bảo đảm được các sản phẩm số do bản thân tạo ra thể hiện được đạo đức, tính văn hoá và không vi phạm pháp luật.' },

  { grade: '8', topic: 'Chủ đề E. Ứng dụng tin học', unit: 'Bài 5. Sử dụng bảng tính giải quyết bài toán thực tế', requirement: 'Giải thích được sự khác nhau giữa địa chỉ tương đối và địa chỉ tuyệt đối của một ô tính; sự thay đổi địa chỉ tương đối khi sao chép công thức.' },
  { grade: '8', topic: 'Chủ đề E. Ứng dụng tin học', unit: 'Bài 5. Sử dụng bảng tính giải quyết bài toán thực tế', requirement: 'Sao chép được dữ liệu từ các tệp văn bản, trang trình chiếu sang trang tính; sử dụng được phần mềm bảng tính trợ giúp giải quyết bài toán thực tế.' },
  { grade: '8', topic: 'Chủ đề E. Ứng dụng tin học', unit: 'Bài 6. Sắp xếp và lọc dữ liệu', requirement: 'Thực hiện được các thao tác lọc và sắp xếp dữ liệu. Nêu được một số tình huống thực tế cần sử dụng các chức năng đó của phần mềm bảng tính.' },
  { grade: '8', topic: 'Chủ đề E. Ứng dụng tin học', unit: 'Bài 7. Trình bày dữ liệu bằng biểu đồ', requirement: 'Thực hiện được các thao tác tạo biểu đồ trực quan hoá dữ liệu bằng bảng tính điện tử.' },
  { grade: '8', topic: 'Chủ đề E. Ứng dụng tin học', unit: 'Bài 8a. Làm việc với danh sách dạng liệt kê và hình ảnh trong văn bản', requirement: 'Thực hiện được các thao tác: chèn thêm, xoá bỏ, co dãn hình ảnh, vẽ hình đồ hoạ trong văn bản, tạo danh sách dạng liệt kê.' },
  { grade: '8', topic: 'Chủ đề E. Ứng dụng tin học', unit: 'Bài 9a. Tạo đầu trang, chân trang cho văn bản', requirement: 'Thực hiện được thao tác đánh số trang, thêm đầu trang và chân trang, tạo sản phẩm văn bản có tính thẩm mĩ.' },
  { grade: '8', topic: 'Chủ đề E. Ứng dụng tin học', unit: 'Bài 10a. Định dạng nâng cao cho trang chiếu', requirement: 'Chọn đặt được màu sắc, cỡ chữ hài hoà và hợp lí với nội dung; đưa được vào trong trang chiếu đường dẫn đến video hay tài liệu khác.' },
  { grade: '8', topic: 'Chủ đề E. Ứng dụng tin học', unit: 'Bài 11a. Sử dụng bản mẫu tạo bài trình chiếu', requirement: 'Sử dụng được các bản mẫu (template) và tạo được các sản phẩm số phục vụ học tập, giao lưu và trao đổi thông tin.' },

  { grade: '8', topic: 'Chủ đề F. Giải quyết vấn đề với sự trợ giúp của máy tính', unit: 'Bài 12. Từ thuật toán đến chương trình', requirement: 'Mô tả được kịch bản đơn giản dưới dạng thuật toán và tạo được một chương trình đơn giản; hiểu được chương trình là dãy các lệnh điều khiển máy tính thực hiện một thuật toán.' },
  { grade: '8', topic: 'Chủ đề F. Giải quyết vấn đề với sự trợ giúp của máy tính', unit: 'Bài 13. Biểu diễn dữ liệu', requirement: 'Nêu được khái niệm hằng, biến, kiểu dữ liệu, biểu thức và sử dụng được các khái niệm này ở các chương trình đơn giản trong môi trường lập trình trực quan.' },
  { grade: '8', topic: 'Chủ đề F. Giải quyết vấn đề với sự trợ giúp của máy tính', unit: 'Bài 14. Cấu trúc điều khiển', requirement: 'Thể hiện được cấu trúc tuần tự, rẽ nhánh và lặp ở chương trình trong môi trường lập trình trực quan.' },
  { grade: '8', topic: 'Chủ đề F. Giải quyết vấn đề với sự trợ giúp của máy tính', unit: 'Bài 15. Gỡ lỗi', requirement: 'Chạy thử, tìm lỗi và sửa được lỗi cho chương trình.' },

  { grade: '8', topic: 'Chủ đề G. Hướng nghiệp với tin học', unit: 'Bài 16. Tin học với nghề nghiệp', requirement: 'Nêu được một số nghề nghiệp mà ứng dụng tin học sẽ làm tăng hiệu quả công việc; nêu được tên một số nghề thuộc lĩnh vực tin học.' },
  { grade: '8', topic: 'Chủ đề G. Hướng nghiệp với tin học', unit: 'Bài 16. Tin học với nghề nghiệp', requirement: 'Nhận thức và trình bày được vấn đề bình đẳng giới trong việc sử dụng máy tính và trong ứng dụng tin học, nêu được ví dụ minh hoạ.' },

  // ===================== LỚP 9 =====================
  { grade: '9', topic: 'Chủ đề A. Máy tính và cộng đồng', unit: 'Bài 1. Thế giới kĩ thuật số', requirement: 'Nhận biết được sự có mặt của các thiết bị có gắn bộ xử lí thông tin ở khắp nơi (trong gia đình, ở trường học, cửa hàng, bệnh viện, công sở, nhà máy,...), trong mọi lĩnh vực, nêu được ví dụ minh hoạ.' },
  { grade: '9', topic: 'Chủ đề A. Máy tính và cộng đồng', unit: 'Bài 1. Thế giới kĩ thuật số', requirement: 'Nêu được khả năng của máy tính và chỉ ra được một số ứng dụng thực tế của nó trong khoa học kĩ thuật và đời sống.' },
  { grade: '9', topic: 'Chủ đề A. Máy tính và cộng đồng', unit: 'Bài 1. Thế giới kĩ thuật số', requirement: 'Giải thích được tác động của công nghệ thông tin lên giáo dục và xã hội thông qua các ví dụ cụ thể.' },

  { grade: '9', topic: 'Chủ đề C. Tổ chức lưu trữ, tìm kiếm và trao đổi thông tin', unit: 'Bài 2. Thông tin trong giải quyết vấn đề', requirement: 'Giải thích được sự cần thiết phải quan tâm đến chất lượng thông tin khi tìm kiếm, tiếp nhận và trao đổi thông tin. Nêu được ví dụ minh hoạ.' },
  { grade: '9', topic: 'Chủ đề C. Tổ chức lưu trữ, tìm kiếm và trao đổi thông tin', unit: 'Bài 3. Thực hành: Đánh giá chất lượng thông tin', requirement: 'Giải thích được tính mới, tính chính xác, tính đầy đủ, tính sử dụng được của thông tin. Nêu được ví dụ minh hoạ.' },

  { grade: '9', topic: 'Chủ đề D. Đạo đức, pháp luật và văn hoá trong môi trường số', unit: 'Bài 4. Một số vấn đề pháp lí về sử dụng dịch vụ Internet', requirement: 'Trình bày được một số tác động tiêu cực của công nghệ kĩ thuật số đối với đời sống con người và xã hội, nêu được ví dụ minh hoạ.' },
  { grade: '9', topic: 'Chủ đề D. Đạo đức, pháp luật và văn hoá trong môi trường số', unit: 'Bài 4. Một số vấn đề pháp lí về sử dụng dịch vụ Internet', requirement: 'Nêu được một số nội dung liên quan đến luật Công nghệ thông tin, nghị định về sử dụng dịch vụ Internet, các khía cạnh pháp lí của việc sở hữu, sử dụng và trao đổi thông tin.' },
  { grade: '9', topic: 'Chủ đề D. Đạo đức, pháp luật và văn hoá trong môi trường số', unit: 'Bài 4. Một số vấn đề pháp lí về sử dụng dịch vụ Internet', requirement: 'Nêu được một số hành vi vi phạm pháp luật, trái đạo đức, thiếu văn hoá khi hoạt động trong môi trường số thông qua một vài ví dụ.' },

  { grade: '9', topic: 'Chủ đề E. Ứng dụng tin học', unit: 'Bài 5. Tìm hiểu phần mềm mô phỏng', requirement: 'Nêu được ví dụ phần mềm mô phỏng; nhận biết được sự mô phỏng thế giới thực nhờ máy tính có thể giúp con người khám phá tri thức và giải quyết vấn đề.' },
  { grade: '9', topic: 'Chủ đề E. Ứng dụng tin học', unit: 'Bài 6. Thực hành: Khai thác phần mềm mô phỏng', requirement: 'Nêu được những kiến thức đã thu nhận từ việc khai thác một vài phần mềm mô phỏng.' },
  { grade: '9', topic: 'Chủ đề E. Ứng dụng tin học', unit: 'Bài 7. Trình bày thông tin trong trao đổi và hợp tác', requirement: 'Biết được khả năng đính kèm văn bản, ảnh, video, trang tính vào sơ đồ tư duy.' },
  { grade: '9', topic: 'Chủ đề E. Ứng dụng tin học', unit: 'Bài 8. Thực hành: Sử dụng công cụ trực quan trình bày thông tin trong trao đổi và hợp tác', requirement: 'Sử dụng được hình ảnh, biểu đồ, video một cách hợp lí; sử dụng được bài trình chiếu và sơ đồ tư duy trong trao đổi thông tin và hợp tác.' },
  { grade: '9', topic: 'Chủ đề E. Ứng dụng tin học', unit: 'Bài 9a. Sử dụng công cụ xác thực dữ liệu', requirement: 'Sử dụng được công cụ xác thực dữ liệu (Data Validation) trong bảng tính điện tử.' },
  { grade: '9', topic: 'Chủ đề E. Ứng dụng tin học', unit: 'Bài 10a. Sử dụng hàm COUNTIF()', requirement: 'Sử dụng được hàm đếm có điều kiện COUNTIF() trong giải quyết bài toán thực tế.' },
  { grade: '9', topic: 'Chủ đề E. Ứng dụng tin học', unit: 'Bài 11a. Sử dụng hàm SUMIF()', requirement: 'Sử dụng được hàm tính tổng có điều kiện SUMIF() trong bảng tính.' },
  { grade: '9', topic: 'Chủ đề E. Ứng dụng tin học', unit: 'Bài 12a. Sử dụng hàm IF()', requirement: 'Sử dụng được hàm điều kiện IF() trong bảng tính điện tử.' },
  { grade: '9', topic: 'Chủ đề E. Ứng dụng tin học', unit: 'Bài 13a. Hoàn thiện bảng tính quản lí tài chính gia đình', requirement: 'Thực hiện được dự án sử dụng bảng tính điện tử góp phần giải quyết một bài toán liên quan đến quản lí tài chính, dân số,...' },

  { grade: '9', topic: 'Chủ đề F. Giải quyết vấn đề với sự trợ giúp của máy tính', unit: 'Bài 14. Giải quyết vấn đề', requirement: 'Trình bày được quá trình giải quyết vấn đề và mô tả được giải pháp dưới dạng thuật toán; giải thích được trong quy trình giải quyết vấn đề có những bước có thể chuyển giao cho máy tính thực hiện.' },
  { grade: '9', topic: 'Chủ đề F. Giải quyết vấn đề với sự trợ giúp của máy tính', unit: 'Bài 15. Bài toán Tin học', requirement: 'Giải thích được khái niệm bài toán trong tin học là một nhiệm vụ có thể giao cho máy tính thực hiện, nêu được ví dụ minh hoạ; sử dụng được cấu trúc tuần tự, rẽ nhánh, lặp trong mô tả thuật toán.' },
  { grade: '9', topic: 'Chủ đề F. Giải quyết vấn đề với sự trợ giúp của máy tính', unit: 'Bài 16. Lập chương trình máy tính', requirement: 'Giải thích được chương trình là bản mô tả thuật toán bằng ngôn ngữ mà máy tính có thể “hiểu” và thực hiện; nêu được quy trình con người giao bài toán cho máy tính giải quyết.' },

  { grade: '9', topic: 'Chủ đề G. Hướng nghiệp với tin học', unit: 'Bài 17. Tin học với nghề nghiệp', requirement: 'Trình bày được công việc đặc thù và sản phẩm chính của người làm tin học trong ít nhất ba nhóm nghề; nhận biết được đặc trưng cơ bản của nhóm nghề thuộc hướng Tin học ứng dụng và Khoa học máy tính.' },
  { grade: '9', topic: 'Chủ đề G. Hướng nghiệp với tin học', unit: 'Bài 17. Tin học với nghề nghiệp', requirement: 'Giải thích được cả nam và nữ đều có thể thích hợp với các ngành nghề trong lĩnh vực tin học, nêu được ví dụ minh hoạ.' }
];

export function buildSeedLessons(schoolYear = '2026-2027') {
  const list = [];
  let counter = 1;
  Object.keys(STANDARD_LESSON_TITLES).forEach((grade) => {
    STANDARD_LESSON_TITLES[grade].forEach((item) => {
      list.push({
        id: `les_${schoolYear.replace('-', '_')}_${counter++}`,
        schoolYear,
        subjectId: 'sub_tinhoc',
        grade: String(grade),
        topic: item.topic,
        title: item.unit,
        createdBy: 'admin',
        updatedAt: '2026-08-20T00:00:00Z'
      });
    });
  });
  return list;
}

export function buildSeedStandards(schoolYear = '2026-2027') {
  return RAW_CURRICULUM.map((item, idx) => {
    const lessonTitle = item.lessonTitle || item.unit;
    // Tách riêng Đơn vị kiến thức (unit) với Tựa bài học (lessonTitle)
    const cleanUnit = item.rawUnit || String(item.unit || '').replace(/^Bài\s+\d+[a-z]?\s*[.:-]\s*/i, '').trim() || item.unit;
    return {
      id: `std_${schoolYear.replace('-', '_')}_${idx + 1}`,
      schoolYear,
      subjectId: 'sub_tinhoc',
      grade: item.grade,
      topic: item.topic,
      unit: cleanUnit,
      lessonTitle: lessonTitle,
      requirement: item.requirement,
      createdBy: 'admin',
      updatedAt: '2026-08-20T00:00:00Z'
    };
  });
}

export function buildSeedQuestions(standards, schoolYear = '2026-2027') {
  const findStd = (grade, keyword) => {
    const kw = keyword.toLowerCase();
    const found = standards.find(
      (s) => s.grade === String(grade) &&
      (s.requirement.toLowerCase().includes(kw) ||
       s.unit.toLowerCase().includes(kw) ||
       (s.lessonTitle || '').toLowerCase().includes(kw))
    );
    return found || standards.find((s) => s.grade === String(grade)) || standards[0];
  };

  const rawQuestions = [
    // ==================== LỚP 6 - CHỦ ĐỀ A: THÔNG TIN VÀ DỮ LIỆU ====================
    {
      grade: '6', kw: 'vật mang tin', level: 'NB', type: 'TNKQ',
      content: 'Vật mang tin là gì?',
      options: ['Là phương tiện dùng để lưu trữ và truyền tải thông tin.', 'Là những gì đem lại hiểu biết cho con người.', 'Là các con số và văn bản.', 'Là thiết bị chỉ dùng để tính toán.'],
      correctAnswer: 'A',
      explanation: 'Theo SGK Tin học 6 Kết nối tri thức, vật mang tin là phương tiện được dùng để lưu trữ và truyền tải thông tin.'
    },
    {
      grade: '6', kw: 'thông tin và dữ liệu', level: 'NB', type: 'TNKQ',
      content: 'Trong tin học, dữ liệu là gì?',
      options: ['Là hiểu biết của con người về thế giới xung quanh.', 'Là thông tin dưới dạng được chứa trong vật mang tin.', 'Là các quyết định của con người.', 'Là thiết bị phần cứng máy tính.'],
      correctAnswer: 'B',
      explanation: 'Dữ liệu là thông tin dưới dạng được chứa trong vật mang tin (chữ viết, con số, hình ảnh, âm thanh...).'
    },
    {
      grade: '6', kw: 'thông tin và dữ liệu', level: 'NB', type: 'TNKQ',
      content: 'Khẳng định nào sau đây đúng về sự khác nhau giữa thông tin và dữ liệu?',
      options: ['Thông tin và dữ liệu hoàn toàn giống nhau.', 'Dữ liệu là cái chứa đựng bên ngoài (chữ, số, hình ảnh), còn thông tin là ý nghĩa rút ra từ dữ liệu.', 'Dữ liệu chỉ có trong máy tính, thông tin chỉ có trong sách.', 'Thông tin không thể biểu diễn thành dữ liệu.'],
      correctAnswer: 'B',
      explanation: 'Cùng một dữ liệu nhưng mỗi người có thể rút ra những thông tin (ý nghĩa) khác nhau.'
    },
    {
      grade: '6', kw: 'mối quan hệ giữa thông tin và dữ liệu', level: 'TH', type: 'TNKQ',
      content: 'Khi nhìn vào tấm biển báo giao thông hình tròn viền đỏ, nền trắng có vẽ hình chiếc xe đạp bị gạch chéo, điều nào sau đây là THÔNG TIN?',
      options: ['Tấm biển kim loại cắm bên đường.', 'Hình vẽ chiếc xe đạp bị gạch chéo màu đen.', 'Ý nghĩa "Đường cấm xe đạp đi vào".', 'Màu đỏ và màu trắng trên tấm biển.'],
      correctAnswer: 'C',
      explanation: 'Tấm biển là vật mang tin, hình vẽ là dữ liệu, còn ý nghĩa "Đường cấm xe đạp" là thông tin.'
    },
    {
      grade: '6', kw: 'tầm quan trọng của thông tin', level: 'TH', type: 'TNKQ',
      content: 'Trước khi đi dã ngoại, Minh xem bản tin dự báo thời tiết thấy trời sắp có mưa bão nên đã chuẩn bị áo mưa và hoãn chuyến đi. Ví dụ này minh họa điều gì?',
      options: ['Thông tin giúp con người đưa ra quyết định đúng đắn và lựa chọn phù hợp.', 'Dữ liệu có thể lưu trữ trên tivi.', 'Máy tính xử lí thông tin nhanh hơn con người.', 'Vật mang tin rất quan trọng.'],
      correctAnswer: 'A',
      explanation: 'Thông tin đem lại hiểu biết cho con người và giúp con người có những lựa chọn tốt, quyết định đúng đắn.'
    },
    {
      grade: '6', kw: 'công cụ hiệu quả', level: 'VD', type: 'TNKQ',
      content: 'Vì sao nhà trường sử dụng phần mềm máy tính để quản lí điểm số của hàng nghìn học sinh thay vì chỉ ghi chép trên sổ giấy?',
      options: ['Vì máy tính có thể thu thập, lưu trữ, tính toán điểm trung bình và truyền báo cáo nhanh chóng, chính xác.', 'Vì máy tính không cần điện vẫn hoạt động.', 'Vì sổ giấy không phải là vật mang tin.', 'Vì máy tính tự nghĩ ra điểm cho học sinh.'],
      correctAnswer: 'A',
      explanation: 'Máy tính là công cụ hiệu quả để thu thập, lưu trữ, xử lí và truyền thông tin với tốc độ cao và độ chính xác lớn.'
    },
    // Các câu hỏi Trắc nghiệm Đúng / Sai (mỗi ý là 1 câu riêng) Lớp 6
    {
      grade: '6', kw: 'vật mang tin', level: 'NB', type: 'TNDS',
      content: 'Cuốn sách giáo khoa Tin học 6 in dòng chữ "1 Byte = 8 bit" là vật mang tin.',
      options: [],
      correctAnswer: 'Đ',
      explanation: 'Sách giáo khoa là phương tiện vật chất dùng để lưu trữ và truyền tải thông tin nên là vật mang tin.'
    },
    {
      grade: '6', kw: 'thông tin và dữ liệu', level: 'NB', type: 'TNDS',
      content: 'Dòng chữ "1 Byte = 8 bit" in trên trang giấy sách giáo khoa là dữ liệu dạng văn bản.',
      options: [],
      correctAnswer: 'Đ',
      explanation: 'Chữ viết và con số được ghi trên vật mang tin là dữ liệu dạng văn bản.'
    },
    {
      grade: '6', kw: 'thông tin và dữ liệu', level: 'TH', type: 'TNDS',
      content: 'Kiến thức em hiểu được rằng 1 Byte gồm 8 bit sau khi đọc sách là thông tin.',
      options: [],
      correctAnswer: 'Đ',
      explanation: 'Thông tin là những gì đem lại sự hiểu biết cho con người từ dữ liệu.'
    },
    {
      grade: '6', kw: 'vật mang tin', level: 'TH', type: 'TNDS',
      content: 'Nếu cuốn sách giáo khoa bị ướt làm nhòe hết chữ thì thông tin trong đầu em đã học trước đó cũng tự động biến mất.',
      options: [],
      correctAnswer: 'S',
      explanation: 'Sai vì thông tin đã được con người tiếp nhận và ghi nhớ không mất đi khi vật mang tin bị hỏng.'
    },

    // ==================== LỚP 6 - CHỦ ĐỀ A: XỬ LÍ THÔNG TIN ====================
    {
      grade: '6', kw: 'bước cơ bản trong xử lí thông tin', level: 'NB', type: 'TL',
      content: 'Em hãy nêu 4 hoạt động cơ bản trong quá trình xử lí thông tin của con người và máy tính.',
      options: [],
      correctAnswer: '4 hoạt động cơ bản gồm: (1) Thu nhận thông tin, (2) Lưu trữ thông tin, (3) Xử lí thông tin, (4) Truyền thông tin.',
      explanation: 'Nêu đúng đủ 4 hoạt động.'
    },
    {
      grade: '6', kw: 'bước cơ bản trong xử lí thông tin', level: 'TH', type: 'TNKQ',
      content: 'Khi em nghe thầy cô giảng bài và ghi chép những ý chính vào vở, hoạt động ghi chép vào vở thuộc bước nào trong quá trình xử lí thông tin?',
      options: ['Thu nhận thông tin', 'Lưu trữ thông tin', 'Truyền thông tin', 'Xóa thông tin'],
      correctAnswer: 'B',
      explanation: 'Ghi chép vào vở là hoạt động lưu trữ thông tin để sử dụng về sau.'
    },
    {
      grade: '6', kw: 'bước cơ bản trong xử lí thông tin', level: 'TH', type: 'TNKQ',
      content: 'Trong máy tính, bộ phận nào đóng vai trò chính thực hiện hoạt động Xử lí thông tin?',
      options: ['Bàn phím và chuột', 'Bộ xử lí trung tâm (CPU)', 'Màn hình và loa', 'Ổ đĩa USB'],
      correctAnswer: 'B',
      explanation: 'CPU (Central Processing Unit) là bộ não của máy tính, thực hiện chức năng xử lí thông tin.'
    },
    {
      grade: '6', kw: 'bước cơ bản trong xử lí thông tin', level: 'VD', type: 'TNKQ',
      content: 'Lan dùng điện thoại chụp lại thời khóa biểu trên bảng rồi gửi qua nhóm Zalo cho các bạn cùng lớp. Hai hoạt động tương ứng trong quá trình xử lí thông tin là gì?',
      options: ['Thu nhận/Lưu trữ và Truyền thông tin.', 'Chỉ có hoạt động Xử lí thông tin.', 'Chỉ có hoạt động Thu nhận thông tin.', 'Xử lí và Xóa thông tin.'],
      correctAnswer: 'A',
      explanation: 'Chụp ảnh là thu nhận và lưu trữ thông tin; gửi qua Zalo là truyền thông tin.'
    },
    {
      grade: '6', kw: 'bước cơ bản trong xử lí thông tin', level: 'VD', type: 'TL',
      content: 'Hãy lấy một ví dụ thực tế chứng minh máy tính là công cụ hiệu quả giúp con người xử lí thông tin trong học tập hoặc đời sống.',
      options: [],
      correctAnswer: 'Ví dụ: Sử dụng máy tính kết hợp phần mềm bảng tính để tổng hợp điểm thi của cả trường trong vài giây; hoặc dùng công cụ dịch tự động để dịch văn bản.',
      explanation: 'Nêu được ví dụ hợp lí và giải thích được tính hiệu quả (nhanh, chính xác, tiện lợi).'
    },

    // ==================== LỚP 6 - CHỦ ĐỀ A: THÔNG TIN TRONG MÁY TÍNH ====================
    {
      grade: '6', kw: 'bit là đơn vị nhỏ nhất', level: 'NB', type: 'TNKQ',
      content: 'Đơn vị nhỏ nhất dùng để đo dung lượng lưu trữ thông tin trong máy tính là gì?',
      options: ['Byte', 'Bit', 'Kilobyte (KB)', 'Megabyte (MB)'],
      correctAnswer: 'B',
      explanation: 'Bit (viết tắt của Binary digit) là đơn vị nhỏ nhất để biểu diễn và lưu trữ thông tin.'
    },
    {
      grade: '6', kw: 'bit là đơn vị nhỏ nhất', level: 'NB', type: 'TNKQ',
      content: 'Một Byte (B) bằng bao nhiêu bit?',
      options: ['2 bit', '4 bit', '8 bit', '16 bit'],
      correctAnswer: 'C',
      explanation: '1 Byte = 8 bit.'
    },
    {
      grade: '6', kw: 'đơn vị cơ bản đo dung lượng thông tin', level: 'NB', type: 'TNKQ',
      content: 'Theo thứ tự tăng dần của đơn vị đo dung lượng thông tin, dãy nào sau đây là ĐÚNG?',
      options: ['Bit → Byte → KB → MB → GB → TB', 'Byte → Bit → KB → GB → MB → TB', 'Bit → KB → Byte → MB → TB → GB', 'KB → MB → Byte → GB → TB'],
      correctAnswer: 'A',
      explanation: 'Thứ tự tăng dần chuẩn là Bit < Byte < KB < MB < GB < TB.'
    },
    {
      grade: '6', kw: 'hai kí hiệu 0 và 1', level: 'TH', type: 'TNKQ',
      content: 'Dãy bit là gì?',
      options: ['Là dãy gồm các chữ cái từ A đến Z.', 'Là dãy gồm các kí hiệu chỉ có 0 và 1.', 'Là dãy các số tự nhiên từ 0 đến 9.', 'Là tập hợp các hình ảnh trong máy tính.'],
      correctAnswer: 'B',
      explanation: 'Máy tính biểu diễn mọi loại thông tin thành dãy bit chỉ gồm hai kí hiệu 0 và 1.'
    },
    {
      grade: '6', kw: 'hai kí hiệu 0 và 1', level: 'TH', type: 'TNKQ',
      content: 'Tại sao máy tính sử dụng hai kí hiệu 0 và 1 để biểu diễn thông tin?',
      options: ['Vì con người chỉ thích số 0 và số 1.', 'Vì linh kiện điện tử trong máy tính dễ dàng biểu diễn hai trạng thái vật lí (có điện/không có điện, đóng/mở mạch).', 'Vì các kí hiệu khác tốn bộ nhớ hơn.', 'Vì bàn phím chỉ có số 0 và 1.'],
      correctAnswer: 'B',
      explanation: 'Các mạch điện tử hoạt động ổn định và tin cậy nhất với hai trạng thái tương ứng 0 và 1.'
    },
    {
      grade: '6', kw: 'khả năng lưu trữ của các thiết bị nhớ', level: 'VD', type: 'TNKQ',
      content: 'Một thẻ nhớ có dung lượng 4 GB (xấp xỉ 4000 MB). Nếu mỗi bức ảnh chụp có dung lượng trung bình 2 MB thì thẻ nhớ đó lưu được tối đa khoảng bao nhiêu bức ảnh?',
      options: ['Khoảng 200 bức ảnh', 'Khoảng 2000 bức ảnh', 'Khoảng 8000 bức ảnh', 'Khoảng 500 bức ảnh'],
      correctAnswer: 'B',
      explanation: '4 GB ≈ 4000 MB. Số ảnh lưu được ≈ 4000 / 2 = 2000 bức ảnh.'
    },
    {
      grade: '6', kw: 'khả năng lưu trữ của các thiết bị nhớ', level: 'VD', type: 'TL',
      content: 'Một chiếc USB có dung lượng 16 GB. Em hãy quy đổi 16 GB ra xấp xỉ bao nhiêu MB và tính xem chiếc USB đó có thể chứa được tối đa bao nhiêu tệp video, biết mỗi tệp video có dung lượng 400 MB?',
      options: [],
      correctAnswer: 'Quy đổi: 1 GB ≈ 1000 MB => 16 GB ≈ 16 000 MB. Số tệp video chứa được tối đa: 16 000 : 400 = 40 tệp video.',
      explanation: 'Quy đổi đúng theo hệ thập phân (1000) hoặc nhị phân (1024) đều cho điểm tối đa.'
    },
    {
      grade: '6', kw: 'hai kí hiệu 0 và 1', level: 'VDC', type: 'TL',
      content: 'Giả sử em muốn mã hóa 8 màu sắc cầu vồng (Đỏ, Cam, Vàng, Lục, Lam, Chàm, Tím, Trắng) thành các dãy bit có độ dài bằng nhau. Cần tối thiểu bao nhiêu bit cho mỗi màu? Hãy lập bảng mã hóa cho 8 màu đó.',
      options: [],
      correctAnswer: 'Cần tối thiểu 3 bit vì 2^3 = 8 trạng thái khác nhau (000, 001, 010, 011, 100, 101, 110, 111). Gán lần lượt 8 dãy bit này cho 8 màu.',
      explanation: 'Nêu đúng 3 bit và lập đủ 8 mã không trùng lặp.'
    },

    // ==================== LỚP 6 - CHỦ ĐỀ B: MẠNG MÁY TÍNH ====================
    {
      grade: '6', kw: 'khái niệm và lợi ích của mạng máy tính', level: 'NB', type: 'TNKQ',
      content: 'Lợi ích chính của mạng máy tính là gì?',
      options: ['Chia sẻ thông tin, dữ liệu và dùng chung các thiết bị (như máy in, ổ đĩa).', 'Làm cho máy tính chạy không cần điện.', 'Thay thế hoàn toàn sách giáo khoa.', 'Tăng dung lượng pin cho máy tính.'],
      correctAnswer: 'A',
      explanation: 'Mạng máy tính giúp người dùng trao đổi thông tin nhanh chóng và chia sẻ tài nguyên, thiết bị dùng chung.'
    },
    {
      grade: '6', kw: 'thành phần chủ yếu của một mạng máy tính', level: 'NB', type: 'TNKQ',
      content: 'Thiết bị nào sau đây là thiết bị kết nối mạng không dây (phát sóng Wi-Fi)?',
      options: ['Switch (Bộ chuyển mạch)', 'Access Point (Điểm truy cập không dây)', 'Cáp xoắn đôi', 'Chuột máy tính'],
      correctAnswer: 'B',
      explanation: 'Access Point (AP) là thiết bị thu phát sóng Wi-Fi giúp các thiết bị kết nối vào mạng không dây.'
    },
    {
      grade: '6', kw: 'mạng không dây tiện dụng hơn mạng có dây', level: 'TH', type: 'TNKQ',
      content: 'Trong trường hợp nào sau đây, sử dụng mạng không dây (Wi-Fi) tiện dụng hơn hẳn so với mạng có dây?',
      options: ['Hành khách cần truy cập Internet bằng điện thoại hoặc laptop khi đang ngồi chờ tại sân bay, quán cà phê.', 'Kết nối các máy tính để bàn cố định trong phòng máy chủ cần tốc độ truyền siêu cao.', 'Nối máy tính với ổ điện.', 'Sao chép dữ liệu bằng đĩa CD.'],
      correctAnswer: 'A',
      explanation: 'Mạng không dây không bị vướng dây cáp, rất linh hoạt cho thiết bị di động ở nơi công cộng.'
    },
    {
      grade: '6', kw: 'mạng không dây tiện dụng hơn mạng có dây', level: 'TH', type: 'TNKQ',
      content: 'Ưu điểm nổi bật của mạng không dây so với mạng có dây là gì?',
      options: ['Không cần sử dụng cáp mạng, dễ dàng kết nối nhiều thiết bị di động ở phạm vi rộng.', 'Luôn có tốc độ truyền dữ liệu nhanh gấp 100 lần cáp quang.', 'Không bao giờ bị nhiễu sóng.', 'Không cần thiết bị mạng nào cả.'],
      correctAnswer: 'A',
      explanation: 'Mạng không dây sử dụng sóng điện từ, rất tiện lợi khi di chuyển và mở rộng số lượng thiết bị.'
    },
    {
      grade: '6', kw: 'thành phần chủ yếu của một mạng máy tính', level: 'VD', type: 'TNKQ',
      content: 'Trong một phòng thực hành Tin học có 20 máy tính để bàn và 1 máy in dùng chung nối với nhau qua cáp mạng. Cần dùng thiết bị kết nối nào để liên kết 20 máy tính và máy in này thành mạng cục bộ?',
      options: ['Bộ chuyển mạch (Switch)', 'Màn hình máy chiếu', 'Bàn phím không dây', 'Loa Bluetooth'],
      correctAnswer: 'A',
      explanation: 'Switch (bộ chuyển mạch) có nhiều cổng cắm cáp mạng để kết nối các máy tính và thiết bị trong mạng LAN.'
    },
    {
      grade: '6', kw: 'mạng không dây tiện dụng hơn mạng có dây', level: 'NB', type: 'TNDS',
      content: 'Mạng gia đình sử dụng bộ phát Wi-Fi (Access Point) để kết nối Internet cho điện thoại và máy tính bảng là mạng không dây.',
      options: [],
      correctAnswer: 'Đ',
      explanation: 'Mạng sử dụng sóng vô tuyến Wi-Fi để kết nối các thiết bị là mạng không dây.'
    },
    {
      grade: '6', kw: 'thành phần chủ yếu của một mạng máy tính', level: 'TH', type: 'TNDS',
      content: 'Trong mạng gia đình, điện thoại thông minh, máy tính bảng và tivi thông minh đóng vai trò là các thiết bị đầu cuối.',
      options: [],
      correctAnswer: 'Đ',
      explanation: 'Các thiết bị trực tiếp gửi/nhận dữ liệu của người dùng là thiết bị đầu cuối.'
    },
    {
      grade: '6', kw: 'thành phần chủ yếu của một mạng máy tính', level: 'NB', type: 'TNDS',
      content: 'Bộ phát Wi-Fi (Access Point) đóng vai trò là thiết bị kết nối mạng.',
      options: [],
      correctAnswer: 'Đ',
      explanation: 'Access Point là thiết bị kết nối không dây cho các thiết bị đầu cuối.'
    },
    {
      grade: '6', kw: 'mạng không dây tiện dụng hơn mạng có dây', level: 'TH', type: 'TNDS',
      content: 'Để điện thoại thông minh kết nối được với mạng Wi-Fi thì bắt buộc phải cắm dây cáp mạng trực tiếp vào điện thoại.',
      options: [],
      correctAnswer: 'S',
      explanation: 'Sai vì điện thoại kết nối Wi-Fi bằng sóng vô tuyến, không cần dây cáp mạng.'
    },

    // ==================== LỚP 7 ====================
    {
      grade: '7', kw: 'thiết bị vào – ra', level: 'NB', type: 'TNKQ',
      content: 'Nhóm thiết bị nào sau đây CHỈ gồm các thiết bị VÀO (Input)?',
      options: ['Bàn phím, chuột, micro, máy quét', 'Màn hình, loa, máy in, máy chiếu', 'Chuột, bàn phím, màn hình, loa', 'Ổ cứng, USB, CPU, RAM'],
      correctAnswer: 'A',
      explanation: 'Bàn phím, chuột, micro, máy quét dùng để đưa thông tin vào máy tính.'
    },
    {
      grade: '7', kw: 'hệ điều hành với phần mềm ứng dụng', level: 'TH', type: 'TNKQ',
      content: 'Phần mềm nào dưới đây là HỆ ĐIỀU HÀNH?',
      options: ['Microsoft Word', 'Windows 11', 'Google Chrome', 'Unikey'],
      correctAnswer: 'B',
      explanation: 'Windows 11 là hệ điều hành; các phần mềm còn lại là phần mềm ứng dụng.'
    },
    {
      grade: '7', kw: 'hàm đơn giản như MAX, MIN, SUM', level: 'VD', type: 'TNKQ',
      content: 'Trong phần mềm bảng tính Excel, công thức =AVERAGE(A1:A4) cho kết quả bao nhiêu nếu A1=6, A2=8, A3=10, A4=8?',
      options: ['32', '8', '10', '6'],
      correctAnswer: 'B',
      explanation: 'AVERAGE tính trung bình cộng: (6 + 8 + 10 + 8) / 4 = 8.'
    },
    {
      grade: '7', kw: 'hàm đơn giản như MAX, MIN, SUM', level: 'VD', type: 'TNDS',
      content: 'Trong trang tính Excel có các ô B1=5, B2=9, B3=7, B4=3 thì hàm =SUM(B1:B4) cho kết quả bằng 24.',
      options: [],
      correctAnswer: 'Đ',
      explanation: '5 + 9 + 7 + 3 = 24.'
    },
    {
      grade: '7', kw: 'hàm đơn giản như MAX, MIN, SUM', level: 'VD', type: 'TNDS',
      content: 'Trong trang tính Excel có các ô B1=5, B2=9, B3=7, B4=3 thì hàm =MAX(B1:B4) cho kết quả bằng 9.',
      options: [],
      correctAnswer: 'Đ',
      explanation: 'Giá trị lớn nhất trong vùng B1:B4 là 9.'
    },
    {
      grade: '7', kw: 'hàm đơn giản như MAX, MIN, SUM', level: 'VD', type: 'TNDS',
      content: 'Trong trang tính Excel có các ô B1=5, B2=9, B3=7, B4=3 thì hàm =MIN(B1:B4) cho kết quả bằng 5.',
      options: [],
      correctAnswer: 'S',
      explanation: 'Sai vì giá trị nhỏ nhất trong vùng B1:B4 là 3, không phải 5.'
    },
    {
      grade: '7', kw: 'hàm đơn giản như MAX, MIN, SUM', level: 'VD', type: 'TNDS',
      content: 'Trong trang tính Excel có các ô B1=5, B2=9, B3=7, B4=3 thì hàm =AVERAGE(B1:B4) cho kết quả bằng 6.',
      options: [],
      correctAnswer: 'Đ',
      explanation: 'Trung bình cộng là (5 + 9 + 7 + 3) / 4 = 24 / 4 = 6.'
    },
    {
      grade: '7', kw: 'thuật toán sắp xếp và tìm kiếm', level: 'VDC', type: 'TL',
      content: 'Cho danh sách các số đã được sắp xếp tăng dần: [3, 7, 12, 18, 25, 31, 40]. Em hãy mô phỏng từng bước hoạt động của thuật toán tìm kiếm nhị phân để tìm số 31 trong danh sách trên.',
      options: [],
      correctAnswer: 'Bước 1: Xét phần tử giữa là 18 (vị trí 4). Vì 31 > 18 nên tìm ở nửa phải [25, 31, 40]. Bước 2: Xét phần tử giữa của nửa phải là 31 (vị trí 6). Trùng khớp -> Kết luận tìm thấy số 31 ở vị trí thứ 6.',
      explanation: 'Chia đôi đúng ở bước 1 và tìm đúng ở bước 2.'
    },

    // ==================== LỚP 8 ====================
    {
      grade: '8', kw: 'lịch sử phát triển máy tính', level: 'NB', type: 'TNKQ',
      content: 'Máy tính điện tử thế hệ thứ nhất (như ENIAC) sử dụng linh kiện điện tử chính nào?',
      options: ['Đèn điện tử chân không', 'Bóng bán dẫn (Transistor)', 'Mạch tích hợp (IC)', 'Bộ vi xử lí (Microprocessor)'],
      correctAnswer: 'A',
      explanation: 'Thế hệ 1 dùng đèn điện tử chân không; thế hệ 2 dùng bóng bán dẫn; thế hệ 3 dùng IC; thế hệ 4 dùng vi xử lí.'
    },
    {
      grade: '8', kw: 'địa chỉ tương đối và địa chỉ tuyệt đối', level: 'TH', type: 'TNKQ',
      content: 'Trong bảng tính điện tử, kí hiệu nào sau đây biểu diễn ĐỊA CHỈ TUYỆT ĐỐI của ô tính C5?',
      options: ['C5', '$C$5', 'C$5', '$C5'],
      correctAnswer: 'B',
      explanation: 'Địa chỉ tuyệt đối có dấu $ trước cả tên cột và tên hàng ($C$5), không thay đổi khi sao chép công thức.'
    },
    {
      grade: '8', kw: 'địa chỉ tương đối trong công thức', level: 'VD', type: 'TNKQ',
      content: 'Tại ô D2 có công thức =B2*C2+$E$1. Nếu sao chép công thức từ ô D2 sang ô D5 thì công thức tại ô D5 sẽ là gì?',
      options: ['=B5*C5+$E$1', '=B5*C5+$E$4', '=B2*C2+$E$1', '=E5*F5+$E$1'],
      correctAnswer: 'A',
      explanation: 'Địa chỉ tương đối B2, C2 tăng 3 hàng thành B5, C5; địa chỉ tuyệt đối $E$1 giữ nguyên.'
    },
    {
      grade: '8', kw: 'hằng, biến, kiểu dữ liệu', level: 'VDC', type: 'TL',
      content: 'Trong môi trường lập trình trực quan Scratch, hãy mô tả thuật toán (bằng liệt kê các bước) để nhập vào một số nguyên dương N và tính tổng các số chẵn từ 1 đến N.',
      options: [],
      correctAnswer: 'B1: Nhập N. B2: Khởi tạo Tong = 0, i = 2. B3: Lặp cho đến khi i > N: Tong = Tong + i; i = i + 2. B4: Thông báo kết quả Tong.',
      explanation: 'Khởi tạo đúng biến, viết đúng vòng lặp và điều kiện dừng, xuất kết quả.'
    },

    // ==================== LỚP 9 (THEO MẪU DE CUONG.DOCX) ====================
    {
      grade: '9', kw: 'Bài 1. Thế giới kĩ thuật số', level: 'NB', type: 'TNKQ',
      content: 'Thiết bị nào dưới đây KHÔNG gắn bộ xử lí thông tin?',
      options: ['Ti vi kỹ thuật số', 'Điện thoại thông minh', 'Ô tô lái tự động', 'Bếp ga thông thường'],
      correctAnswer: 'D',
      explanation: 'Bếp ga thông thường đánh lửa cơ học, không gắn bộ xử lí thông tin.'
    },
    {
      grade: '9', kw: 'Bài 1. Thế giới kĩ thuật số', level: 'NB', type: 'TNKQ',
      content: 'Máy chụp cắt lớp là một thiết bị được gắn bộ xử lý. Thiết bị này được sử dụng trong lĩnh vực nào?',
      options: ['Y tế', 'Giáo dục', 'Nông nghiệp', 'Truyền thông'],
      correctAnswer: 'A',
      explanation: 'Máy chụp cắt lớp (CT Scanner) được sử dụng trong chẩn đoán hình ảnh y tế.'
    },
    {
      grade: '9', kw: 'Bài 1. Thế giới kĩ thuật số', level: 'TH', type: 'TNKQ',
      content: 'Điền từ vào chỗ trống để có được phát biểu đúng nhất: "Các thiết bị gắn bộ xử lý thông tin giúp con người……"',
      options: ['tự động hóa các hoạt động', 'tiết kiệm điện năng', 'tiết kiệm chi phí mua thiết bị', 'nâng cao khả năng lập trình'],
      correctAnswer: 'A',
      explanation: 'Các thiết bị gắn bộ xử lí giúp tự động hóa một phần hoặc toàn bộ hoạt động xử lí thông tin.'
    },
    {
      grade: '9', kw: 'Bài 1. Thế giới kĩ thuật số', level: 'NB', type: 'TNKQ',
      content: 'Đâu KHÔNG phải là khả năng của máy tính hiện nay?',
      options: ['Tính toán nhanh', 'Tính toán chính xác', 'Đồng cảm với con người', 'Kết nối tốc độ cao'],
      correctAnswer: 'C',
      explanation: 'Máy tính chưa thể có cảm xúc và sự đồng cảm tự nhiên như con người.'
    },
    {
      grade: '9', kw: 'Bài 1. Thế giới kĩ thuật số', level: 'TH', type: 'TNKQ',
      content: 'Một số thiết bị trong nhà được gắn bộ xử lí thông tin là các thiết bị nào sau đây?',
      options: ['Tủ lạnh, ti vi, bếp điện, nồi cơm điện', 'Bảng điện, ổ cắm điện', 'Chổi lau nhà, quạt cơ', 'Máy hút bụi, chổi lông quét mạng nhện'],
      correctAnswer: 'A',
      explanation: 'Tủ lạnh, ti vi, bếp điện từ, nồi cơm điện tử đều có gắn vi xử lí.'
    },
    {
      grade: '9', kw: 'Bài 2. Thông tin trong giải quyết vấn đề', level: 'TH', type: 'TNKQ',
      content: 'Công nghệ thông tin có tác động như thế nào đối với giáo dục?',
      options: ['Tác động mạnh mẽ, sử dụng công nghệ thông tin để chia sẻ kiến thức, kĩ năng và cổ vũ thái độ sống tích cực', 'Học sinh không cần giáo viên dạy học', 'Học sinh chuyển từ hình thức đọc - chép sang nhìn - chép', 'Giảm tương tác thầy - trò'],
      correctAnswer: 'A',
      explanation: 'CNTT mở rộng khả năng tiếp cận và chia sẻ tri thức hiệu quả.'
    },
    {
      grade: '9', kw: 'Bài 2. Thông tin trong giải quyết vấn đề', level: 'VD', type: 'TNKQ',
      content: 'Giả sử em được giao nhiệm vụ giới thiệu về một vận động viên Việt Nam mà em yêu thích. Em sẽ tìm kiếm, thu thập những thông tin gì?',
      options: ['Thông tin cá nhân, sự nghiệp và thành tích, bộ môn thể thao…', 'Trải nghiệm thi đấu, đời sống riêng tư…', 'Tin đồn về vận động viên', 'Bí mật thông tin cá nhân, gia đình'],
      correctAnswer: 'A',
      explanation: 'Cần thu thập thông tin phù hợp, chính xác và có tính sử dụng được cho bài giới thiệu.'
    },
    {
      grade: '9', kw: 'Bài 2. Thông tin trong giải quyết vấn đề', level: 'TH', type: 'TNKQ',
      content: 'Chọn phương án nói về tác động tích cực của công nghệ kỹ thuật số tới đời sống con người và xã hội:',
      options: ['Quyền riêng tư dễ bị ảnh hưởng', 'Dữ liệu tài khoản ngân hàng dễ bị đánh cắp', 'Giao dịch trong thương mại tăng nhanh nhờ ứng dụng ngân hàng số', 'Ô nhiễm do rác thải từ những thiết bị công nghệ số lỗi thời'],
      correctAnswer: 'C',
      explanation: 'Giao dịch thương mại, ngân hàng số nhanh chóng là tác động tích cực.'
    },
    {
      grade: '9', kw: 'Bài 3. Thực hành: Đánh giá chất lượng thông tin', level: 'TH', type: 'TNKQ',
      content: 'Khi tìm kiếm thông tin trên Internet, em nên làm gì để đảm bảo thông tin đáng tin cậy?',
      options: ['Xem xét nguồn thông tin và kiểm tra từ các trang web uy tín', 'Chỉ chọn các kết quả tìm kiếm đầu tiên mà không cần kiểm tra', 'Chia sẻ ngay với bạn bè mà không cần kiểm tra', 'Tin tưởng vào bất kỳ thông tin nào xuất hiện trên mạng'],
      correctAnswer: 'A',
      explanation: 'Kiểm chứng từ các trang web chính thống, uy tín đảm bảo tính chính xác.'
    },
    {
      grade: '9', kw: 'Bài 3. Thực hành: Đánh giá chất lượng thông tin', level: 'VD', type: 'TNKQ',
      content: 'Bạn An tìm kiếm thông tin về giá cả một chiếc máy tính, bạn ấy tập trung vào các thông tin được đăng ở thời điểm gần nhất. Bạn An đang cố gắng đảm bảo tiêu chí nào của chất lượng thông tin?',
      options: ['Tính chính xác', 'Tính đầy đủ', 'Tính sử dụng được', 'Tính mới'],
      correctAnswer: 'D',
      explanation: 'Thông tin đăng ở thời điểm gần nhất đảm bảo Tính mới (tính cập nhật).'
    },
    {
      grade: '9', kw: 'Bài 3. Thực hành: Đánh giá chất lượng thông tin', level: 'TH', type: 'TNKQ',
      content: 'Nguồn thông tin nào sau đây về tuyển sinh là đáng tin cậy nhất?',
      options: ['Trang web của ca sĩ nổi tiếng', 'Video review trên Tiktok', 'Trang web của Sở GD&ĐT', 'Facebook của một số bạn học sinh'],
      correctAnswer: 'C',
      explanation: 'Trang web của Sở GD&ĐT là nguồn thông tin chính thống của cơ quan quản lí giáo dục.'
    },
    {
      grade: '9', kw: 'Bài 4. Một số vấn đề pháp lí về sử dụng dịch vụ Internet', level: 'NB', type: 'TNKQ',
      content: 'Văn bản nào sau đây ban hành một số quy định cụ thể liên quan đến việc sử dụng dịch vụ Internet?',
      options: ['Hiến pháp nước Cộng hòa xã hội chủ nghĩa Việt Nam', 'Luật Giáo dục 2019', 'Luật Internet 2020', 'Luật An ninh mạng 2018'],
      correctAnswer: 'D',
      explanation: 'Luật An ninh mạng năm 2018 quy định cụ thể về hoạt động trên không gian mạng.'
    },
    {
      grade: '9', kw: 'Bài 4. Một số vấn đề pháp lí về sử dụng dịch vụ Internet', level: 'TH', type: 'TNKQ',
      content: 'Khi đăng hình ảnh cá nhân của một người bạn lên Internet mà không xin phép, em đã thực hiện hành vi vi phạm nào?',
      options: ['Vi phạm pháp luật về an ninh quốc gia, trật tự, an toàn xã hội', 'Vi phạm quyền nhân thân, uy tín của cá nhân và tổ chức', 'Vi phạm pháp luật liên quan đến sở hữu trí tuệ', 'Không vi phạm'],
      correctAnswer: 'B',
      explanation: 'Hình ảnh cá nhân thuộc quyền nhân thân được pháp luật bảo vệ.'
    },
    {
      grade: '9', kw: 'Bài 4. Một số vấn đề pháp lí về sử dụng dịch vụ Internet', level: 'VD', type: 'TNKQ',
      content: 'ChatGPT là một trí tuệ nhân tạo rất hữu ích đối với con người. Theo em, nên sử dụng ChatGPT như thế nào để không bị ảnh hưởng bởi tác động tiêu cực của công nghệ kỹ thuật số đến đời sống?',
      options: ['Không nên sử dụng ChatGPT vì dễ bị máy móc xâm chiếm, điều khiển', 'Chỉ sử dụng ChatGPT khi đủ 18 tuổi', 'Nên sử dụng ChatGPT để làm tất cả các bài tập về nhà', 'Chỉ sử dụng ChatGPT như một công cụ tham khảo - hỗ trợ, không nên dùng để giải các bài tập được giao'],
      correctAnswer: 'D',
      explanation: 'Sử dụng AI làm công cụ tham khảo hỗ trợ học tập, không lệ thuộc.'
    },
    {
      grade: '9', kw: 'Bài 3. Thực hành: Đánh giá chất lượng thông tin', level: 'VD', type: 'TL',
      content: 'Trường của Nam phát động học sinh tham gia cuộc thi "Sáng tạo thanh thiếu niên, nhi đồng" cấp tỉnh năm học này. Nam lên mạng tìm thể lệ và thấy một bài viết trên nhóm Facebook tự phát đăng lại thể lệ của một tỉnh khác từ 3 năm trước, bị cắt mất phần "Cách thức nộp bài và hạn chót", đồng thời link tải mẫu đơn đăng ký bị lỗi Error 404. Yêu cầu: Em hãy chỉ ra những điểm yếu của thông tin mà Nam tìm được dựa trên 4 tiêu chí (Tính mới, Tính chính xác, Tính đầy đủ, Tính sử dụng được) và hướng dẫn Nam cách tìm lại thông tin đúng.',
      options: [],
      correctAnswer: '1. Tính mới: Vi phạm vì thông tin đã đăng từ 3 năm trước.\n2. Tính chính xác: Vi phạm vì lấy từ nhóm Facebook tự phát và là quy định của tỉnh khác.\n3. Tính đầy đủ: Vi phạm vì bị cắt mất phần cách thức nộp bài và hạn chót.\n4. Tính sử dụng được: Vi phạm vì link tải mẫu đơn bị lỗi 404 không mở được.\n- Hướng dẫn tìm thông tin đúng: Xem thông báo tại bảng tin trường, hỏi thầy cô Tổng phụ trách/Bí thư Đoàn trường, hoặc truy cập website chính thức của Tỉnh Đoàn / Sở GD&ĐT tỉnh mình.',
      explanation: 'Phân tích đúng mỗi tiêu chí (0,2đ x 4 = 0,8đ); hướng dẫn cách tìm thông tin đúng (0,2đ).'
    },
    {
      grade: '9', kw: 'Bài 4. Một số vấn đề pháp lí về sử dụng dịch vụ Internet', level: 'VD', type: 'TL',
      content: 'Trong quá trình sử dụng mạng xã hội và Internet hằng ngày, bằng hiểu biết của mình, em hãy:\na) Nêu 02 ví dụ cụ thể về hành vi vi phạm pháp luật và 02 ví dụ cụ thể về hành vi trái đạo đức, thiếu văn hóa khi hoạt động trong môi trường số.\nb) Giải thích ngắn gọn vì sao mỗi hành vi em vừa nêu lại bị coi là vi phạm pháp luật hoặc trái đạo đức?',
      options: [],
      correctAnswer: 'a) Ví dụ hành vi vi phạm pháp luật: Tung tin giả gây hoang mang dư luận; hack tài khoản mạng xã hội để chiếm đoạt tài sản; tải lậu/buôn bán phần mềm có bản quyền.\n- Ví dụ hành vi trái đạo đức, thiếu văn hóa: Dùng ngôn từ tục tĩu miệt thị người khác (body shaming); tự ý đăng ảnh dìm hàng bạn bè khi chưa xin phép.\nb) Giải thích:\n- Vi phạm pháp luật: Xâm phạm trực tiếp quyền và lợi ích hợp pháp của tổ chức/cá nhân được Nhà nước bảo vệ (vi phạm Luật An ninh mạng, Luật Sở hữu trí tuệ).\n- Trái đạo đức: Đi ngược chuẩn mực ứng xử văn minh, gây tổn thương tinh thần và thiếu tôn trọng người khác.',
      explanation: 'a) Nêu đúng các ví dụ (0,5đ); b) Giải thích hợp lý (0,5đ).'
    }
  ];

  return rawQuestions.map((q, idx) => {
    const std = findStd(q.grade, q.kw);
    return {
      id: `q_${schoolYear.replace('-', '_')}_${idx + 1}`,
      schoolYear,
      subjectId: 'sub_tinhoc',
      grade: q.grade,
      standardId: std.id,
      topic: std.topic,
      unit: std.unit,
      lessonTitle: std.lessonTitle || std.unit,
      requirement: std.requirement,
      level: q.level,
      type: q.type,
      content: q.content,
      options: q.options,
      correctAnswer: q.correctAnswer,
      explanation: q.explanation,
      createdBy: 'admin',
      createdByName: 'Nguyễn Tấn Lộc',
      updatedAt: '2026-08-25T00:00:00Z'
    };
  });
}
