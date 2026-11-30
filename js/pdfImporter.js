/**
 * Bộ nhập (Import) Yêu cầu cần đạt từ file PDF (chuẩn CTGDPT 2018 môn Tin học), CSV hoặc JSON
 */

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
          currentUnit = unitText;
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
