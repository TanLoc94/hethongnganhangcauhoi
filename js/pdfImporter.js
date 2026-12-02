/**
 * Bộ nhập (Import) Yêu cầu cần đạt từ file PDF (chuẩn CTGDPT 2018 môn Tin học), CSV hoặc JSON
 * + AI tự động gợi ý Chủ đề cố định & Tựa bài học cho từng Yêu cầu cần đạt
 */
import { getOrderedGeminiProfiles } from './api.js';
import { callAiProvider } from './aiGenerator.js';

export async function parseCurriculumFile(file, defaultGrade = '6') {
  const ext = file.name.split('.').pop().toLowerCase();
  if (ext === 'json') {
    const text = await file.text();
    const parsed = JSON.parse(text);
    const arr = Array.isArray(parsed) ? parsed : parsed.standards || [];
    return arr.map((item) => ({
      grade: String(item.grade || defaultGrade),
      topic: String(item.topic || 'Chủ đề chung').trim(),
      unit: String(item.unit || 'Đơn vị kiến thức').trim(),
      requirement: String(item.requirement || '').trim()
    })).filter((x) => x.requirement.length > 3);
  }

  if (ext === 'csv' || ext === 'txt') {
    const text = await file.text();
    return parseCsvOrText(text, defaultGrade);
  }

  if (ext === 'pdf') {
    return await parsePdfCurriculum(file, defaultGrade);
  }

  throw new Error('Định dạng file chưa được hỗ trợ. Vui lòng chọn file .pdf, .csv hoặc .json.');
}

function parseCsvOrText(text, defaultGrade) {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const results = [];
  let startIdx = 0;

  // Bỏ qua dòng header nếu có
  if (lines[0] && /lớp|grade|chủ đề|topic|yêu cầu/i.test(lines[0])) {
    startIdx = 1;
  }

  for (let i = startIdx; i < lines.length; i++) {
    // Tách theo dấu phẩy hoặc dấu chấm phẩy (có hỗ trợ ngoặc kép đơn giản)
    const parts = splitCsvLine(lines[i]);
    if (parts.length >= 4) {
      results.push({
        grade: parts[0].replace(/[^\d]/g, '') || defaultGrade,
        topic: parts[1].trim(),
        unit: parts[2].trim(),
        requirement: parts[3].trim()
      });
    } else if (parts.length === 3) {
      results.push({
        grade: defaultGrade,
        topic: parts[0].trim(),
        unit: parts[1].trim(),
        requirement: parts[2].trim()
      });
    }
  }
  return results.filter((x) => x.requirement.length > 3);
}

function splitCsvLine(line) {
  const sep = line.includes(';') && !line.includes(',') ? ';' : ',';
  const result = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === sep && !inQuotes) {
      result.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  result.push(cur.trim());
  return result;
}

/**
 * Đọc file PDF bằng PDF.js (window.pdfjsLib) và trích xuất Lớp -> Chủ đề -> Nội dung -> Yêu cầu cần đạt
 * Tối ưu cho bố cục 2 cột của file "môn Tin học.pdf" (cột trái: Yêu cầu cần đạt, cột phải: Nội dung)
 */
async function parsePdfCurriculum(file, defaultGrade) {
  if (!window.pdfjsLib) {
    throw new Error('Thư viện PDF.js chưa tải xong. Vui lòng kiểm tra kết nối mạng và thử lại.');
  }

  const arrayBuffer = await file.arrayBuffer();
  const pdf = await window.pdfjsLib.getDocument({ data: arrayBuffer }).promise;

  let currentGrade = defaultGrade;
  let currentTopic = 'Chủ đề chung';
  let currentUnit = 'Đơn vị kiến thức chung';
  const extracted = [];

  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const viewport = page.getViewport({ scale: 1.0 });
    const splitX = viewport.width * 0.72; // Cột phải (Nội dung) thường nằm từ ~75% chiều rộng trang
    const textContent = await page.getTextContent();

    // Nhóm text items theo dòng (tọa độ Y gần nhau)
    const rowsMap = new Map();
    for (const item of textContent.items) {
      const str = (item.str || '').trim();
      if (!str) continue;
      const x = item.transform[4];
      const y = Math.round(item.transform[5] / 4) * 4;
      if (!rowsMap.has(y)) rowsMap.set(y, { left: [], right: [] });
      if (x >= splitX) rowsMap.get(y).right.push({ x, str });
      else rowsMap.get(y).left.push({ x, str });
    }

    // Sắp xếp từ trên xuống dưới (Y giảm dần trong PDF)
    const sortedYs = Array.from(rowsMap.keys()).sort((a, b) => b - a);
    let pendingReq = '';
    let rightColBuffer = [];

    const flushReq = () => {
      const cleaned = pendingReq.replace(/^[–\-•+]\s*/, '').replace(/\s+/g, ' ').trim();
      if (cleaned.length > 10 && !/^yêu cầu cần đạt$/i.test(cleaned)) {
        const unitText = rightColBuffer.join(' ').replace(/\s+/g, ' ').trim();
        if (unitText.length > 3 && !/^nội dung$/i.test(unitText)) {
          currentUnit = unitText.length > 85 ? unitText.slice(0, 82) + '...' : unitText;
          rightColBuffer = []; // Reset bộ đệm cột phải để không dính sang các dòng YCCĐ sau
        }
        extracted.push({
          grade: currentGrade,
          topic: currentTopic,
          unit: currentUnit,
          requirement: cleaned
        });
      }
      pendingReq = '';
    };

    for (const y of sortedYs) {
      const row = rowsMap.get(y);
      const leftText = row.left.sort((a, b) => a.x - b.x).map((i) => i.str).join(' ').trim();
      const rightText = row.right.sort((a, b) => a.x - b.x).map((i) => i.str).join(' ').trim();

      if (rightText && !/^nội dung$/i.test(rightText) && !/^\d+$/.test(rightText)) {
        rightColBuffer.push(rightText);
      }

      if (!leftText || /^\d+$/.test(leftText) || /^yêu cầu cần đạt/i.test(leftText)) {
        continue;
      }

      // Nhận diện LỚP 6 / 7 / 8 / 9
      const gradeMatch = leftText.match(/^LỚP\s*(\d+)/i);
      if (gradeMatch) {
        flushReq();
        currentGrade = gradeMatch[1];
        rightColBuffer = [];
        continue;
      }

      // Nhận diện Chủ đề A / B / C...
      if (/^Chủ đề\s+[A-Z0-9]/i.test(leftText)) {
        flushReq();
        currentTopic = leftText.replace(/\s+/g, ' ').trim();
        rightColBuffer = [];
        continue;
      }

      // Nhận diện gạch đầu dòng mới của Yêu cầu cần đạt
      if (/^[–\-•]/.test(leftText)) {
        flushReq();
        pendingReq = leftText;
      } else {
        // Nối tiếp dòng trước
        if (pendingReq) {
          pendingReq += ' ' + leftText;
        }
      }
    }
    flushReq();
  }

  // Làm sạch trường hợp unit bị ghép quá dài
  return extracted.map((item) => ({
    ...item,
    unit: item.unit.length > 90 ? item.unit.slice(0, 87) + '...' : item.unit
  }));
}

/**
 * Đọc file Excel (.xlsx / .xls / .csv) theo mẫu "Ten bai tin hoc.xlsx"
 * Tự động nhận diện các sheet Lớp 6, 7, 8, 9 (hoặc tự phân lớp theo chu kỳ tiết 1..35),
 * lọc danh sách Tựa bài học ("Bài 1. ...", "Bài 2. ..."), bỏ trùng lặp và gợi ý Chủ đề cố định.
 */
export async function parseLessonTitlesExcel(file, defaultGrade = '6', subjectTopics = []) {
  const ext = file.name.split('.').pop().toLowerCase();
  let sheetRowsByGrade = [];

  if (ext === 'xlsx' || ext === 'xls') {
    if (!window.XLSX) {
      throw new Error('Thư viện đọc Excel (SheetJS) chưa tải xong. Vui lòng kiểm tra kết nối mạng và nhấn F5.');
    }
    const arrayBuffer = await file.arrayBuffer();
    const workbook = window.XLSX.read(arrayBuffer, { type: 'array' });

    let fallbackGrades = ['6', '7', '8', '9', '10', '11', '12'];
    let fallbackIdx = 0;

    workbook.SheetNames.forEach((sheetName) => {
      if (/tuần|week|thống kê/i.test(sheetName)) return;
      const sheet = workbook.Sheets[sheetName];
      const rows = window.XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
      const gradeMatch = sheetName.match(/(\d+)/);
      const detectedGrade = gradeMatch ? gradeMatch[1] : (fallbackGrades[fallbackIdx++] || defaultGrade);
      sheetRowsByGrade.push({ grade: detectedGrade, rows });
    });
  } else if (ext === 'csv' || ext === 'txt') {
    const text = await file.text();
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const rows = lines.map((l) => splitCsvLine(l));
    sheetRowsByGrade.push({ grade: 'auto', rows });
  } else {
    throw new Error('Vui lòng chọn file Excel (.xlsx, .xls) hoặc .csv theo mẫu Ten bai tin hoc.xlsx.');
  }

  const guessTopicForLesson = (unitTitle, topics) => {
    const u = unitTitle.toLowerCase();
    const findTopic = (kw) => topics.find((t) => t.toLowerCase().includes(kw)) || topics[0] || 'Chủ đề A. Máy tính và cộng đồng';

    if (/nghề|hướng nghiệp/i.test(u)) return findTopic('hướng nghiệp');
    if (/thuật toán|chương trình|cấu trúc điều khiển|biểu diễn dữ liệu|gỡ lỗi|bài toán|giải quyết vấn đề/i.test(u)) return findTopic('giải quyết vấn đề');
    if (/sơ đồ tư duy|văn bản|bảng tính|trang tính|trình chiếu|trang chiếu|biểu đồ|sổ lưu niệm|lọc dữ liệu|mô phỏng|countif|sumif|hàm if|xác thực dữ liệu|tài chính|chỉnh sửa ảnh|làm video/i.test(u)) return findTopic('ứng dụng tin học');
    if (/an toàn|ứng xử|đạo đức|pháp lí|pháp luật|văn hóa/i.test(u)) return findTopic('đạo đức');
    if (/mạng thông tin toàn cầu|tìm kiếm thông tin|thư điện tử|mạng xã hội|môi trường số|khai thác thông tin|chất lượng thông tin/i.test(u)) return findTopic('tổ chức lưu trữ');
    if (/mạng máy tính|internet/i.test(u)) return findTopic('mạng máy tính');
    return findTopic('máy tính và cộng đồng');
  };

  const results = [];
  const seenKey = new Set();
  const autoGrades = ['6', '7', '8', '9'];
  let autoGradeIdx = -1;
  let lastPeriod = 999;

  for (const group of sheetRowsByGrade) {
    for (const row of group.rows) {
      if (!Array.isArray(row) || row.length < 2) continue;
      const col0 = String(row[0] ?? '').trim();
      const col1 = String(row[1] ?? '').trim();

      // Tìm ô chứa tên Bài học ("Bài 1. ...", "Bài 8a. ...")
      let lessonCell = '';
      if (/^Bài\s+\d+/i.test(col1)) lessonCell = col1;
      else {
        const foundCell = row.map((c) => String(c ?? '').trim()).find((c) => /^Bài\s+\d+[a-z]?\s*[.:-]/i.test(c));
        if (foundCell) lessonCell = foundCell;
      }
      if (!lessonCell) continue;

      // Làm sạch hậu tố ". Ôn tập kiểm tra..." nếu có
      const cleanUnit = lessonCell
        .replace(/\.\s*Ôn\s*tập\s*kiểm\s*tra.*$/i, '')
        .replace(/\s+/g, ' ')
        .trim();

      let grade = group.grade;
      const periodNum = Number(col0);
      if (grade === 'auto') {
        if (!Number.isNaN(periodNum) && periodNum === 1 && lastPeriod > 1) {
          autoGradeIdx = Math.min(autoGrades.length - 1, autoGradeIdx + 1);
        }
        if (autoGradeIdx < 0) autoGradeIdx = 0;
        grade = autoGrades[autoGradeIdx];
      }
      if (!Number.isNaN(periodNum) && periodNum > 0) lastPeriod = periodNum;

      // Nhận diện lớp chính xác theo tựa bài đặc trưng của Bài 1 nếu file gộp
      if (/Bài 1\.\s*Thông tin và dữ liệu/i.test(cleanUnit)) grade = '6';
      else if (/Bài 1\.\s*Thiết bị vào/i.test(cleanUnit)) grade = '7';
      else if (/Bài 1\.\s*Lược sử công cụ/i.test(cleanUnit)) grade = '8';
      else if (/Bài 1\.\s*Thế giới kĩ thuật số/i.test(cleanUnit)) grade = '9';

      const dedupKey = `${grade}|||${cleanUnit.toLowerCase()}`;
      if (seenKey.has(dedupKey)) continue;
      seenKey.add(dedupKey);

      const topic = guessTopicForLesson(cleanUnit, subjectTopics);
      results.push({
        grade: String(grade),
        topic,
        unit: cleanUnit,
        requirement: `Nắm vững kiến thức và kĩ năng trọng tâm của ${cleanUnit}.`
      });
    }
  }

  return results;
}

/* ==================== AI TỰ ĐỘNG GỢI Ý TỰA BÀI & CHỦ ĐỀ CHO TỪNG YÊU CẦU CẦN ĐẠT ==================== */

function stdAiTokenize(text) {
  const stop = new Set([
    'được', 'các', 'của', 'và', 'trong', 'một', 'số', 'về', 'cho', 'với', 'như', 'khi',
    'nêu', 'trình', 'bày', 'giải', 'thích', 'nhận', 'biết', 'thực', 'hiện', 'sử', 'dụng',
    'bài', 'chủ', 'đề', 'nội', 'dung', 'kiến', 'thức', 'yêu', 'cầu', 'cần', 'đạt', 'ví', 'dụ',
    'minh', 'hoạ', 'họa', 'cơ', 'bản', 'đơn', 'giản', 'phù', 'hợp', 'cách', 'làm', 'từ', 'để'
  ]);
  return String(text || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !stop.has(w));
}

function stdAiMatchTopic(rawTopic, reqAndUnitText, subjectTopics) {
  if (!Array.isArray(subjectTopics) || subjectTopics.length === 0) {
    return rawTopic || 'Chủ đề chung';
  }
  const rt = String(rawTopic || '').toLowerCase();
  // 1. Khớp trực tiếp theo mã chữ cái Chủ đề A / B / C / D / E / F / G
  const codeMatch = rt.match(/chủ đề\s+([a-z0-9]+)/i);
  if (codeMatch) {
    const code = codeMatch[1].toLowerCase();
    const byCode = subjectTopics.find((t) => new RegExp(`chủ đề\\s+${code}\\b`, 'i').test(t));
    if (byCode) return byCode;
  }

  // 2. Khớp theo từ khóa chuyên ngành môn Tin học
  const full = `${rawTopic || ''} ${reqAndUnitText || ''}`.toLowerCase();
  const findBy = (kw) => subjectTopics.find((t) => t.toLowerCase().includes(kw));
  if (/nghề nghiệp|hướng nghiệp|nhóm nghề|bình đẳng giới/i.test(full)) {
    const t = findBy('hướng nghiệp'); if (t) return t;
  }
  if (/thuật toán|chương trình|sơ đồ khối|cấu trúc điều khiển|tuần tự|rẽ nhánh|lặp|biến|hằng|gỡ lỗi|tìm kiếm tuần tự|tìm kiếm nhị phân|sắp xếp|bài toán tin học/i.test(full)) {
    const t = findBy('giải quyết vấn đề'); if (t) return t;
  }
  if (/sơ đồ tư duy|soạn thảo|định dạng văn bản|căn lề|tìm kiếm và thay thế|dạng bảng|sổ lưu niệm|bảng tính|trang tính|excel|công thức|hàm|trình chiếu|trang chiếu|biểu đồ|sắp xếp và lọc|địa chỉ tương đối|tuyệt đối|đầu trang|chân trang|bản mẫu|phần mềm mô phỏng|xác thực dữ liệu|countif|sumif|hàm if|tài chính gia đình|trao đổi và hợp tác/i.test(full)) {
    const t = findBy('ứng dụng tin học'); if (t) return t;
  }
  if (/an toàn thông tin|lừa đảo|ứng xử|nghiện internet|bắt nạt|đạo đức|pháp luật|pháp lí|văn hoá|văn hóa|bản quyền|tác động tiêu cực|luật công nghệ/i.test(full)) {
    const t = findBy('đạo đức'); if (t) return t;
  }
  if (/www|website|trình duyệt|trang web|máy tìm kiếm|từ khoá|từ khóa|thư điện tử|email|mạng xã hội|thông tin số|môi trường số|chất lượng thông tin|tính mới|tính chính xác/i.test(full)) {
    const t = findBy('tổ chức lưu trữ'); if (t) return t;
  }
  if (/mạng máy tính|mạng không dây|switch|access point|internet/i.test(full)) {
    const t = findBy('mạng máy tính'); if (t) return t;
  }
  if (/vật mang tin|thông tin và dữ liệu|xử lí thông tin|bit|byte|0 và 1|thiết bị nhớ|thiết bị vào|hệ điều hành|phần mềm ứng dụng|tệp và thư mục|lịch sử phát triển máy tính|lược sử|thế giới kĩ thuật số|bộ xử lí thông tin/i.test(full)) {
    const t = findBy('máy tính và cộng đồng'); if (t) return t;
  }

  // 3. Khớp bằng độ tương đồng từ vựng
  const tokens = new Set(stdAiTokenize(full));
  let bestTopic = subjectTopics[0];
  let bestScore = -1;
  subjectTopics.forEach((t) => {
    const tToks = stdAiTokenize(t);
    let score = 0;
    tToks.forEach((w) => { if (tokens.has(w)) score += 2; });
    if (score > bestScore) { bestScore = score; bestTopic = t; }
  });
  return bestTopic;
}

function stripLessonPrefix(title) {
  return String(title || '').replace(/^Bài\s+\d+[a-zA-Z]?\s*[.:-]\s*/i, '').trim() || String(title || '').trim();
}

function stdAiBaselineClassify(item, gradeLessons, subjectTopics) {
  // Chỉ dùng requirement để đối chiếu (tránh bị nhiễu bởi cột unit cũ bị gộp sai từ PDF)
  const reqText = String(item.requirement || '').trim();
  const lower = reqText.toLowerCase();
  const matchedTopic = stdAiMatchTopic(item.topic, reqText, subjectTopics);

  if (!Array.isArray(gradeLessons) || gradeLessons.length === 0) {
    return {
      ...item,
      topic: matchedTopic,
      lessonTitle: item.lessonTitle || item.unit || '',
      aiReason: `NLP: Khớp chủ đề "${matchedTopic}"`
    };
  }

  // Quy tắc khớp chính xác cao theo từ khóa đặc trưng của từng bài học
  const ruleMatchers = [
    { rx: /vật mang tin|thông tin và dữ liệu|tầm quan trọng của thông tin/i, target: /thông tin và dữ liệu/i },
    { rx: /bước cơ bản trong xử lí thông tin|thu thập, lưu trữ, xử lí và truyền/i, target: /xử lí thông tin/i },
    { rx: /0 và 1|bit là đơn vị|đo dung lượng|thiết bị nhớ/i, target: /thông tin trong máy tính/i },
    { rx: /mạng máy tính|mạng không dây|switch|access point/i, target: /mạng máy tính/i },
    { rx: /đặc điểm và ích lợi chính của internet/i, target: /bài 5\.\s*internet|internet$/i },
    { rx: /www|website|trình duyệt|trang web/i, target: /mạng thông tin toàn cầu/i },
    { rx: /máy tìm kiếm|từ khoá|từ khóa/i, target: /tìm kiếm thông tin/i },
    { rx: /thư điện tử|email/i, target: /thư điện tử/i },
    { rx: /an toàn.*internet|lừa đảo|bảo vệ.*tài khoản/i, target: /an toàn thông tin/i },
    { rx: /sơ đồ tư duy/i, target: /sơ đồ tư duy/i },
    { rx: /tìm kiếm và thay thế|tìm kiếm, thay thế/i, target: /tìm kiếm và thay thế/i },
    { rx: /ở dạng bảng/i, target: /ở dạng bảng/i },
    { rx: /sổ lưu niệm|chức năng đặc trưng.*soạn thảo/i, target: /sổ lưu niệm/i },
    { rx: /căn lề|định dạng văn bản|trình bày trang văn bản/i, target: /định dạng văn bản/i },
    { rx: /khái niệm thuật toán/i, target: /bài 15\.\s*thuật toán|thuật toán$/i },
    { rx: /tuần tự, rẽ nhánh và lặp|sơ đồ khối/i, target: /cấu trúc điều khiển/i },
    { rx: /chương trình là mô tả một thuật toán/i, target: /chương trình máy tính/i },
    { rx: /thiết bị vào|thao tác.*thiết bị thông dụng/i, target: /thiết bị vào/i },
    { rx: /hệ điều hành|phần mềm ứng dụng|phần mở rộng của tên tệp/i, target: /phần mềm máy tính/i },
    { rx: /tệp và thư mục|bảo vệ dữ liệu.*sao lưu/i, target: /quản lí dữ liệu/i },
    { rx: /mạng xã hội|kênh trao đổi thông tin/i, target: /mạng xã hội/i },
    { rx: /ứng xử.*mạng|nghiện internet|bắt nạt trên mạng/i, target: /ứng xử trên mạng/i },
    { rx: /chức năng cơ bản của phần mềm bảng tính/i, target: /làm quen với phần mềm bảng tính/i },
    { rx: /công thức.*địa chỉ|tính toán tự động/i, target: /tính toán tự động/i },
    { rx: /max, min, sum, average, count/i, target: /công cụ hỗ trợ tính toán/i },
    { rx: /phông chữ, căn chỉnh.*độ rộng cột/i, target: /trình bày bảng tính/i },
    { rx: /bảng tính điện tử để giải quyết một vài công việc/i, target: /hoàn thiện bảng tính/i },
    { rx: /chức năng cơ bản của phần mềm trình chiếu/i, target: /tạo bài trình chiếu/i },
    { rx: /cấu trúc phân cấp.*hiệu ứng động/i, target: /định dạng đối tượng trên trang chiếu/i },
    { rx: /sao chép.*tệp văn bản sang trang trình chiếu/i, target: /hoàn thiện bài trình chiếu/i },
    { rx: /tìm kiếm tuần tự/i, target: /tìm kiếm tuần tự/i },
    { rx: /tìm kiếm nhị phân/i, target: /tìm kiếm nhị phân/i },
    { rx: /thuật toán sắp xếp/i, target: /sắp xếp/i },
    { rx: /lịch sử phát triển máy tính|công cụ tính toán/i, target: /lược sử công cụ tính toán/i },
    { rx: /đặc điểm của thông tin số|nguồn thông tin đáng tin cậy/i, target: /thông tin trong môi trường số/i },
    { rx: /khai thác thông tin số|chủ động tìm kiếm/i, target: /khai thác thông tin số/i },
    { rx: /biểu hiện vi phạm đạo đức.*công nghệ kĩ thuật số|sản phẩm số.*đạo đức/i, target: /đạo đức và văn hóa/i },
    { rx: /địa chỉ tương đối và địa chỉ tuyệt đối|bảng tính trợ giúp giải quyết bài toán thực tế/i, target: /bảng tính giải quyết bài toán thực tế/i },
    { rx: /lọc và sắp xếp dữ liệu/i, target: /sắp xếp và lọc/i },
    { rx: /tạo biểu đồ/i, target: /biểu đồ/i },
    { rx: /danh sách dạng liệt kê|co dãn hình ảnh/i, target: /danh sách dạng liệt kê/i },
    { rx: /đầu trang và chân trang|đánh số trang/i, target: /đầu trang, chân trang/i },
    { rx: /đường dẫn đến video|màu sắc, cỡ chữ.*trang chiếu/i, target: /định dạng nâng cao cho trang chiếu/i },
    { rx: /bản mẫu|template/i, target: /bản mẫu/i },
    { rx: /kịch bản đơn giản dưới dạng thuật toán/i, target: /từ thuật toán đến chương trình/i },
    { rx: /hằng, biến, kiểu dữ liệu/i, target: /biểu diễn dữ liệu/i },
    { rx: /tìm lỗi và sửa được lỗi|gỡ lỗi/i, target: /gỡ lỗi/i },
    { rx: /bộ xử lí thông tin|khả năng của máy tính|tác động của công nghệ thông tin lên giáo dục/i, target: /thế giới kĩ thuật số/i },
    { rx: /tính mới, tính chính xác, tính đầy đủ/i, target: /đánh giá chất lượng thông tin/i },
    { rx: /chất lượng thông tin khi tìm kiếm/i, target: /thông tin trong giải quyết vấn đề/i },
    { rx: /luật công nghệ thông tin|vấn đề pháp lí|tác động tiêu cực/i, target: /vấn đề pháp lí/i },
    { rx: /phần mềm mô phỏng/i, target: /phần mềm mô phỏng/i },
    { rx: /đính kèm văn bản, ảnh, video.*sơ đồ tư duy|trao đổi và hợp tác/i, target: /trao đổi và hợp tác/i },
    { rx: /xác thực dữ liệu|data validation/i, target: /xác thực dữ liệu/i },
    { rx: /countif/i, target: /countif/i },
    { rx: /sumif/i, target: /sumif/i },
    { rx: /hàm điều kiện if|hàm if\(/i, target: /hàm if/i },
    { rx: /quản lí tài chính/i, target: /tài chính gia đình/i },
    { rx: /quá trình giải quyết vấn đề/i, target: /bài 14\.\s*giải quyết vấn đề/i },
    { rx: /bài toán trong tin học/i, target: /bài toán tin học/i },
    { rx: /bản mô tả thuật toán bằng ngôn ngữ/i, target: /lập chương trình máy tính/i },
    { rx: /nghề nghiệp|nhóm nghề|bình đẳng giới/i, target: /nghề nghiệp/i }
  ];

  for (const r of ruleMatchers) {
    if (r.rx.test(lower)) {
      const hit = gradeLessons.find((l) => r.target.test(l.title));
      if (hit) {
        const syncedTopic = hit.topic && subjectTopics.includes(hit.topic) ? hit.topic : matchedTopic;
        const cleanUnit = stripLessonPrefix(hit.title);
        return {
          ...item,
          topic: syncedTopic,
          unit: cleanUnit,
          lessonTitle: hit.title,
          aiReason: `NLP: Khớp "${hit.title}"`
        };
      }
    }
  }

  // Fallback chấm điểm từ vựng + chủ đề
  const reqTokens = new Set(stdAiTokenize(reqText));
  let bestLesson = gradeLessons[0];
  let bestScore = -1;

  gradeLessons.forEach((l) => {
    let score = 0;
    const cleanTitle = stripLessonPrefix(l.title);
    const lTokens = stdAiTokenize(cleanTitle);
    lTokens.forEach((w) => {
      if (reqTokens.has(w)) score += 3;
    });
    if (cleanTitle.length >= 4 && lower.includes(cleanTitle.toLowerCase())) score += 8;
    if (l.topic && l.topic === matchedTopic) score += 2;
    if (score > bestScore) {
      bestScore = score;
      bestLesson = l;
    }
  });

  const finalTopic = bestLesson?.topic && subjectTopics.includes(bestLesson.topic) ? bestLesson.topic : matchedTopic;
  const finalLessonTitle = bestLesson?.title || item.unit || '';
  return {
    ...item,
    topic: finalTopic,
    unit: stripLessonPrefix(finalLessonTitle),
    lessonTitle: finalLessonTitle,
    aiReason: `NLP: Khớp ngữ nghĩa "${finalLessonTitle}"`
  };
}

/**
 * Dùng AI trực tuyến (ưu tiên AI miễn phí, chia batch 20 dòng không bỏ sót) kết hợp NLP tiếng Việt
 * để tự động gợi ý chính xác Chủ đề cố định, Tựa bài học và Đơn vị kiến thức cho TỪNG Yêu cầu cần đạt.
 */
export async function classifyStandardsWithAI({
  parsedStandards = [],
  lessonsCatalogByGrade = {},
  subjectTopics = [],
  subjectName = 'Tin học',
  profileId = '',
  onProgress = null
}) {
  if (!parsedStandards.length) {
    return { usedRealAi: false, providerName: 'NLP nội bộ', aiError: '', items: [] };
  }

  // 1. Chạy phân tích ngữ nghĩa NLP trước để làm nền tảng sạch (không bị rác unit từ PDF)
  const baselineItems = parsedStandards.map((item) => {
    const gLessons = lessonsCatalogByGrade[String(item.grade)] || [];
    return stdAiBaselineClassify(item, gLessons, subjectTopics);
  });

  const profiles = getOrderedGeminiProfiles(profileId);
  if (profiles.length === 0) {
    return {
      usedRealAi: false,
      providerName: 'NLP nội bộ (Chưa có API Key AI)',
      aiError: 'Chưa cấu hình API Key AI (Groq / Gemini / OpenRouter).',
      items: baselineItems
    };
  }

  // 2. Gom theo từng Khối lớp và chia batch nhỏ (tối đa 20 dòng/lần gọi) để xử lý 100% các dòng
  const mergedItems = [...baselineItems];
  let usedProviderName = '';
  let lastAiErr = '';

  const byGrade = new Map();
  parsedStandards.forEach((item, idx) => {
    const g = String(item.grade);
    if (!byGrade.has(g)) byGrade.set(g, []);
    byGrade.get(g).push({ idx, item });
  });

  const BATCH_SIZE = 20;
  let totalBatches = 0;
  for (const entries of byGrade.values()) {
    totalBatches += Math.ceil(entries.length / BATCH_SIZE);
  }
  let doneBatches = 0;

  for (const [grade, entries] of byGrade.entries()) {
    const gLessons = lessonsCatalogByGrade[grade] || [];
    if (gLessons.length === 0) continue;

    const topicCatalog = subjectTopics.map((t, i) => ({ topicIdx: i, name: t }));
    const lessonCatalog = gLessons.map((l, i) => ({ lessonIdx: i, title: l.title, topic: l.topic || '' }));

    for (let start = 0; start < entries.length; start += BATCH_SIZE) {
      doneBatches++;
      if (typeof onProgress === 'function') {
        onProgress(`⏳ AI đang phân tích Lớp ${grade} (nhóm ${doneBatches}/${totalBatches})...`);
      }

      const batch = entries.slice(start, start + BATCH_SIZE);
      const reqList = batch.map((e) => ({
        idx: e.idx,
        requirement: e.item.requirement
      }));

      const prompt = `Bạn là giáo viên chuyên môn ${subjectName} lớp ${grade} (CTGDPT 2018 - Kết nối tri thức).
Hãy phân loại chính xác TỪNG Yêu cầu cần đạt dưới đây vào đúng:
1. "topicIdx": chỉ số Chủ đề cố định (0..${topicCatalog.length - 1})
2. "lessonIdx": chỉ số Tựa bài học khớp nhất trong danh sách bài học lớp ${grade} (0..${lessonCatalog.length - 1})
3. "unit": tên Đơn vị kiến thức ngắn gọn, chính xác (thường là tên nội dung chính của tựa bài, không ghi chữ "Bài X.")
4. "reason": lý do ngắn gọn (tối đa 10 từ)

Danh sách Chủ đề cố định:
${JSON.stringify(topicCatalog)}

Danh sách Tựa bài học lớp ${grade}:
${JSON.stringify(lessonCatalog)}

Danh sách Yêu cầu cần đạt cần phân loại:
${JSON.stringify(reqList)}

CHỈ trả về mảng JSON hợp lệ duy nhất:
[{"idx":0,"topicIdx":0,"lessonIdx":0,"unit":"Thông tin và dữ liệu","reason":"..."}]`;

      let rawText = '';
      let usedProf = null;
      for (const prof of profiles) {
        try {
          const txt = await callAiProvider(prof, prompt, { expectJson: true, timeoutMs: 30000 });
          if (txt) {
            rawText = txt;
            usedProf = prof;
            break;
          }
        } catch (err) {
          lastAiErr = `[${prof.name || prof.model}] ${err?.message || 'Lỗi kết nối'}`;
        }
      }

      if (rawText) {
        try {
          const match = rawText.match(/\[[\s\S]*\]/);
          const arr = JSON.parse(match ? match[0] : rawText);
          if (Array.isArray(arr) && arr.length > 0) {
            usedProviderName = usedProf?.name || 'AI Trực tuyến';
            arr.forEach((sug) => {
              const targetIdx = Number(sug.idx);
              if (!mergedItems[targetIdx]) return;
              const pickedLesson = gLessons[Number(sug.lessonIdx)];
              const pickedTopic = subjectTopics[Number(sug.topicIdx)] || pickedLesson?.topic || mergedItems[targetIdx].topic;
              if (pickedLesson) {
                const cleanUnit = String(sug.unit || '').trim() || stripLessonPrefix(pickedLesson.title);
                mergedItems[targetIdx] = {
                  ...mergedItems[targetIdx],
                  topic: pickedTopic,
                  unit: cleanUnit,
                  lessonTitle: pickedLesson.title,
                  aiReason: `🤖 ${usedProviderName}: ${sug.reason || `Khớp "${pickedLesson.title}"`}`
                };
              }
            });
          }
        } catch {
          lastAiErr = 'AI trả về JSON không đúng định dạng.';
        }
      }
    }
  }

  return {
    usedRealAi: Boolean(usedProviderName),
    providerName: usedProviderName || 'NLP nội bộ (AI trực tuyến chưa chạy được)',
    aiError: usedProviderName ? '' : lastAiErr,
    items: mergedItems
  };
}
