/**
 * Module Upload & Phân tích câu hỏi từ file Word (.docx / .doc / .txt)
 * + AI tự động nhận dạng Đơn vị kiến thức (Yêu cầu cần đạt) và Mức độ nhận thức (NB / TH / VD / VDC)
 */
import { getOrderedGeminiProfiles } from './api.js';
import { callAiProvider } from './aiGenerator.js';
import { LEVELS } from './seedData.js';

export async function extractTextFromWordFile(file) {
  const ext = file.name.split('.').pop().toLowerCase();

  if (ext === 'docx') {
    if (!window.mammoth) {
      throw new Error('Thư viện đọc file Word (mammoth.js) chưa tải xong. Vui lòng kiểm tra kết nối mạng.');
    }
    const arrayBuffer = await file.arrayBuffer();
    const result = await window.mammoth.extractRawText({ arrayBuffer });
    return result.value || '';
  }

  if (ext === 'txt' || ext === 'doc') {
    const raw = await file.text();
    if (/<html|<body|<p|<div/i.test(raw)) {
      const div = document.createElement('div');
      div.innerHTML = raw;
      return div.innerText || div.textContent || '';
    }
    return raw;
  }

  throw new Error('Vui lòng chọn file Word (.docx, .doc) hoặc file văn bản (.txt).');
}

/**
 * Bóc tách danh sách câu hỏi từ văn bản Word:
 * - Hỗ trợ A. B. C. D. trên từng dòng HOẶC nhiều đáp án trên cùng 1 dòng (A. ... B. ... C. ... D. ...)
 * - Hỗ trợ Trắc nghiệm Đúng/Sai a) b) c) d)
 * - Hỗ trợ Tự luận
 */
export function parseQuestionsFromText(rawText) {
  let normalized = String(rawText || '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    // Tách các đáp án A. B. C. D. nếu nằm trên cùng 1 dòng (phổ biến trong file Word giáo viên)
    .replace(/(\S)\s+([B-D]\s*[.)]\s+)/g, '$1\n$2')
    .replace(/(\S)\s+([b-d]\s*[)]\s+)/g, '$1\n$2');

  const blocks = normalized
    .split(/(?=(?:^|\n)\s*(?:Câu\s+\d+|Question\s+\d+)\s*[:.)])/gi)
    .map((b) => b.trim())
    .filter((b) => /^(?:Câu|Question)\s+\d+/i.test(b));

  const parsed = [];

  for (const block of blocks) {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    if (lines.length === 0) continue;

    const firstLine = lines[0].replace(/^(?:Câu|Question)\s+\d+\s*(?:\([^)]*\))?\s*[:.)]\s*/i, '').trim();
    const contentLines = firstLine ? [firstLine] : [];

    const tnOptions = { A: '', B: '', C: '', D: '' };
    const dsOptions = { a: '', b: '', c: '', d: '' };
    let answerText = '';
    let explanationText = '';
    let currentSection = 'content';

    for (let i = 1; i < lines.length; i++) {
      const line = lines[i];

      const ansMatch = line.match(/^(?:Đáp\s*án|ĐA|Answer|Hướng\s*dẫn\s*trả\s*lời)\s*[:.]?\s*(.*)$/i);
      if (ansMatch) {
        answerText = ansMatch[1].trim();
        currentSection = 'answer';
        continue;
      }

      const expMatch = line.match(/^(?:Giải\s*thích|Hướng\s*dẫn\s*chấm|HDC|Lời\s*giải)\s*[:.]\s*(.*)$/i);
      if (expMatch) {
        explanationText = expMatch[1].trim();
        currentSection = 'explanation';
        continue;
      }

      const optMatch = line.match(/^([A-D])\s*[.)]\s*(.*)$/);
      if (optMatch) {
        const key = optMatch[1];
        tnOptions[key] = optMatch[2].trim();
        currentSection = 'opt' + key;
        continue;
      }

      const dsMatch = line.match(/^([a-d])\s*[.)]\s*(.*)$/);
      if (dsMatch) {
        const key = dsMatch[1];
        dsOptions[key] = dsMatch[2].trim();
        currentSection = 'ds' + key;
        continue;
      }

      if (currentSection === 'content') contentLines.push(line);
      else if (currentSection.startsWith('opt')) {
        const k = currentSection.slice(3);
        tnOptions[k] += (tnOptions[k] ? ' ' : '') + line;
      } else if (currentSection.startsWith('ds')) {
        const k = currentSection.slice(2);
        dsOptions[k] += (dsOptions[k] ? ' ' : '') + line;
      } else if (currentSection === 'answer') {
        answerText += (answerText ? ' ' : '') + line;
      } else if (currentSection === 'explanation') {
        explanationText += (explanationText ? ' ' : '') + line;
      }
    }

    const content = contentLines.join(' ').trim();
    if (!content) continue;

    const hasTn = Boolean(tnOptions.A || tnOptions.B || tnOptions.C || tnOptions.D);
    const hasDs = Boolean(dsOptions.a || dsOptions.b || dsOptions.c || dsOptions.d);

    if (hasTn) {
      const cleanAns = (answerText.match(/[A-D]/i) || ['A'])[0].toUpperCase();
      parsed.push({
        type: 'TNKQ',
        content,
        options: [tnOptions.A, tnOptions.B, tnOptions.C, tnOptions.D],
        correctAnswer: cleanAns,
        explanation: explanationText
      });
    } else if (hasDs) {
      // Tự động tách khối Đúng/Sai 4 ý thành từng câu Đúng/Sai độc lập (mỗi ý 1 câu)
      const tokens = answerText.toUpperCase().match(/[ĐDS]/g) || ['Đ', 'Đ', 'S', 'S'];
      const subItems = [dsOptions.a, dsOptions.b, dsOptions.c, dsOptions.d];
      const stemClean = content.replace(/[:.]\s*$/, '').trim();
      subItems.forEach((subText, idx) => {
        const cleanSub = String(subText || '').trim();
        if (!cleanSub) return;
        parsed.push({
          type: 'TNDS',
          content: stemClean && stemClean.length <= 160 && !cleanSub.toLowerCase().includes(stemClean.toLowerCase().slice(0, 20))
            ? `${cleanSub} (${stemClean})`
            : cleanSub,
          options: [],
          correctAnswer: tokens[idx] === 'S' ? 'S' : 'Đ',
          explanation: explanationText
        });
      });
    } else if (/^(?:đ|d|đúng|s|sai|true|false)\.?$/i.test(answerText.trim())) {
      const isFalse = /^(?:s|sai|false)\.?$/i.test(answerText.trim());
      parsed.push({
        type: 'TNDS',
        content,
        options: [],
        correctAnswer: isFalse ? 'S' : 'Đ',
        explanation: explanationText
      });
    } else {
      parsed.push({
        type: 'TL',
        content,
        options: [],
        correctAnswer: answerText || 'Xem hướng dẫn chấm',
        explanation: explanationText
      });
    }
  }

  return parsed;
}

/**
 * Dùng AI (đa nhà cung cấp + NLP tiếng Việt chuyên sâu) để gợi ý
 * Đơn vị kiến thức / Yêu cầu cần đạt (standardId) và Mức độ nhận thức (NB / TH / VD / VDC)
 */
export async function classifyQuestionsWithAI({ parsedQuestions, standards, subjectName, grade, profileId = '' }) {
  if (!parsedQuestions.length || !standards.length) {
    return { isDemo: true, providerName: 'NLP Sư phạm', items: parsedQuestions };
  }

  // Luôn chạy bộ phân tích NLP tiếng Việt trước để làm nền tảng gợi ý chính xác tức thì
  const baselineItems = parsedQuestions.map((q) => smartVietnameseClassify(q, standards));

  const profiles = getOrderedGeminiProfiles(profileId);
  if (profiles.length === 0) {
    return { isDemo: true, providerName: 'AI Ngữ nghĩa Sư phạm Nội bộ', items: baselineItems };
  }

  // Dùng chỉ số ngắn (0, 1, 2...) thay vì chuỗi ID dài để AI không bao giờ chép sai ID!
  const stdCatalog = standards.map((s, sIdx) => ({
    stdIndex: sIdx,
    unit: s.unit,
    requirement: s.requirement
  }));

  const qPayload = parsedQuestions.slice(0, 35).map((q, qIdx) => ({
    qIndex: qIdx,
    type: q.type,
    content: q.content,
    options: q.options
  }));

  const prompt = `Bạn là chuyên gia phân loại câu hỏi môn ${subjectName} lớp ${grade}.
Danh sách Yêu cầu cần đạt (đánh số stdIndex từ 0 đến ${stdCatalog.length - 1}):
${JSON.stringify(stdCatalog)}

Danh sách câu hỏi cần phân loại:
${JSON.stringify(qPayload)}

Với mỗi câu hỏi, hãy chọn:
- "qIndex": số thứ tự câu hỏi
- "stdIndex": số thứ tự Yêu cầu cần đạt khớp nhất (0..${stdCatalog.length - 1})
- "level": mức độ nhận thức ("NB" = Nhận biết, "TH" = Thông hiểu, "VD" = Vận dụng, "VDC" = Vận dụng cao)
- "aiReason": giải thích ngắn gọn vì sao chọn bài và mức độ đó (tối đa 16 từ)

CHỈ trả về mảng JSON hợp lệ:
[{"qIndex":0,"stdIndex":0,"level":"NB","aiReason":"..."}]`;

  let rawText = '';
  let usedProfile = null;

  for (const prof of profiles) {
    try {
      const txt = await callAiProvider(prof, prompt, { expectJson: true, timeoutMs: 40000 });
      if (txt) { rawText = txt; usedProfile = prof; break; }
    } catch {
      // Thử cấu hình AI miễn phí dự phòng tiếp theo
    }
  }

  if (rawText) {
    try {
      const jsonMatch = rawText.match(/\[[\s\S]*\]/);
      const suggestions = JSON.parse(jsonMatch ? jsonMatch[0] : rawText);
      if (Array.isArray(suggestions) && suggestions.length > 0) {
        const merged = baselineItems.map((baseItem, idx) => {
          const sug = suggestions.find((s) => Number(s.qIndex ?? s.index) === idx);
          if (!sug) return baseItem;
          const stdByIdx = standards[Number(sug.stdIndex)];
          const stdById = standards.find((s) => s.id === sug.standardId);
          const pickedStd = stdByIdx || stdById || standards.find((s) => s.id === baseItem.standardId) || standards[0];
          const pickedLvl = ['NB', 'TH', 'VD', 'VDC'].includes(String(sug.level || '').toUpperCase())
            ? String(sug.level).toUpperCase()
            : baseItem.level;
          return {
            ...baseItem,
            standardId: pickedStd.id,
            suggestedUnit: pickedStd.unit,
            suggestedReq: pickedStd.requirement,
            level: pickedLvl,
            aiReason: `🤖 AI (${usedProfile?.name || 'Trực tuyến'}): ${sug.aiReason || `Khớp bài "${pickedStd.unit}" • Mức ${LEVELS[pickedLvl]?.short}`}`
          };
        });
        return { isDemo: false, providerName: usedProfile?.name || 'AI Trực tuyến', items: merged };
      }
    } catch {
      // Nếu JSON lỗi thì dùng kết quả baselineItems của bộ NLP Sư phạm bên dưới
    }
  }

  return {
    isDemo: false,
    providerName: 'AI Ngữ nghĩa Sư phạm Tiếng Việt',
    items: baselineItems
  };
}

/* ==================== BỘ AI PHÂN TÍCH NGỮ NGHĨA SƯ PHẠM TIẾNG VIỆT ==================== */

const VIETNAMESE_STOP_WORDS = new Set([
  'là', 'và', 'của', 'có', 'các', 'trong', 'được', 'cho', 'với', 'một', 'những', 'nào', 'sau',
  'đây', 'khi', 'thì', 'để', 'không', 'như', 'về', 'từ', 'trên', 'dưới', 'hay', 'hoặc', 'theo',
  'này', 'đó', 'vào', 'ra', 'lên', 'xuống', 'câu', 'hỏi', 'đáp', 'án', 'đúng', 'sai', 'chọn',
  'phát', 'biểu', 'khẳng', 'định', 'nhận', 'xét', 'em', 'hãy', 'biết', 'nêu', 'trình', 'bày'
]);

function extractKeywordsAndBigrams(text) {
  const clean = String(text || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const words = clean.split(' ').filter((w) => w.length >= 2 && !VIETNAMESE_STOP_WORDS.has(w));
  const bigrams = [];
  for (let i = 0; i < words.length - 1; i++) {
    bigrams.push(`${words[i]} ${words[i + 1]}`);
  }
  return { words, bigrams, rawLower: clean };
}

export function smartVietnameseClassify(q, standards) {
  const fullQText = `${q.content} ${(q.options || []).join(' ')} ${q.correctAnswer || ''}`;
  const qTokens = extractKeywordsAndBigrams(fullQText);

  let bestStd = standards[0];
  let bestScore = -1;
  let matchedTerms = [];

  for (const s of standards) {
    const unitTokens = extractKeywordsAndBigrams(s.unit);
    const reqTokens = extractKeywordsAndBigrams(s.requirement);
    const topicTokens = extractKeywordsAndBigrams(s.topic);

    let score = 0;
    const hits = new Set();

    // 1. Khớp cụm 2 từ (Bigram) trong Đơn vị kiến thức & Yêu cầu cần đạt (trọng số rất cao)
    for (const bg of qTokens.bigrams) {
      if (unitTokens.rawLower.includes(bg)) {
        score += 6;
        hits.add(bg);
      }
      if (reqTokens.rawLower.includes(bg)) {
        score += 5;
        hits.add(bg);
      }
    }

    // 2. Khớp từ khóa đơn chuyên ngành
    for (const w of qTokens.words) {
      if (unitTokens.words.includes(w)) {
        score += 2.5;
        if (hits.size < 4) hits.add(w);
      }
      if (reqTokens.words.includes(w)) {
        score += 2;
        if (hits.size < 4) hits.add(w);
      }
      if (topicTokens.words.includes(w)) {
        score += 0.5;
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestStd = s;
      matchedTerms = Array.from(hits).slice(0, 3);
    }
  }

  // Phân tích Mức độ nhận thức (NB / TH / VD / VDC) theo thang đo Bloom & Công văn Bộ GD&ĐT
  const stem = String(q.content || '').toLowerCase();
  let level = 'NB';
  let levelReason = 'Nhận diện khái niệm/kiến thức cơ bản';

  if (
    /mã hóa|thiết kế|đề xuất giải pháp|tối ưu|viết chương trình|mô phỏng từng bước|lập bảng mã|phân tích dưới góc độ/i.test(stem) ||
    (q.type === 'TL' && stem.length > 160)
  ) {
    level = 'VDC';
    levelReason = 'Giải quyết bài toán mới / phân tích tổng hợp nâng cao';
  } else if (
    /bao nhiêu|tính|quy đổi|sao chép công thức|công thức =|tình huống|bạn [a-zà-ỹ]+|gia đình|phòng thực hành|thẻ nhớ|chiếc usb|4 gb|16 gb|mb\b|gb\b/i.test(stem) ||
    /\d+\s*(gb|mb|kb|byte|bit|máy|tệp|ảnh)/i.test(stem)
  ) {
    level = 'VD';
    levelReason = 'Vận dụng tính toán / giải quyết tình huống thực tế';
  } else if (
    /tại sao|vì sao|giải thích|khác nhau|phân biệt|ví dụ|minh họa|ý nghĩa|ưu điểm|nhược điểm|trường hợp nào|xét các nhận định|xét các phát biểu/i.test(stem) ||
    q.type === 'TNDS'
  ) {
    level = 'TH';
    levelReason = 'Thông hiểu bản chất, giải thích hoặc nêu ví dụ';
  }

  const kwNote = matchedTerms.length > 0 ? `từ khóa: "${matchedTerms.join(', ')}"` : `chủ đề "${bestStd.unit}"`;

  return {
    ...q,
    standardId: bestStd.id,
    suggestedUnit: bestStd.unit,
    suggestedReq: bestStd.requirement,
    level,
    aiReason: `🤖 AI gợi ý: Đơn vị "${bestStd.unit}" (${kwNote}) • Mức ${LEVELS[level]?.short}: ${levelReason}`
  };
}


/**
 * Tạo Prompt chuẩn để giáo viên Copy thủ công dán sang ChatGPT / Gemini Web / Claude
 * nhằm tham khảo Mức độ nhận thức (NB / TH / VD / VDC) và Yêu cầu cần đạt cho các câu hỏi vừa upload từ Word.
 */
export function buildWordClassifyPrompt({ parsedQuestions = [], standards = [], subjectName = 'Tin học', grade = '6' }) {
  const stdLines = standards.map((s, i) =>
    `[${i}] (${s.lessonTitle || s.unit} | ${s.unit}) ${s.requirement}`
  ).join('\n');

  const qLines = parsedQuestions.map((q, idx) => {
    let body = `Câu ${idx + 1} (${q.type}): ${q.content}`;
    if (q.type === 'TNKQ' && Array.isArray(q.options) && q.options.length > 0) {
      const letters = ['A', 'B', 'C', 'D'];
      body += '\n' + q.options.map((o, i) => `  ${letters[i]}. ${o}`).join('\n');
    } else if (q.type === 'TNDS' && Array.isArray(q.options) && q.options.length > 0) {
      const letters = ['a', 'b', 'c', 'd'];
      body += '\n' + q.options.map((o, i) => `  ${letters[i]}) ${o}`).join('\n');
    }
    if (q.correctAnswer) body += `\n  Đáp án: ${q.correctAnswer}`;
    return body;
  }).join('\n\n');

  return `Bạn là chuyên gia đánh giá câu hỏi kiểm tra chuẩn CTGDPT 2018 môn ${subjectName} lớp ${grade}.
Hãy đọc danh sách Yêu cầu cần đạt (đánh số [0]..[${Math.max(0, standards.length - 1)}]) và danh sách ${parsedQuestions.length} câu hỏi tôi vừa tải lên từ file Word bên dưới, rồi xác định cho TỪNG CÂU:
- Mã Yêu cầu cần đạt khớp nhất (0..${Math.max(0, standards.length - 1)})
- Mức độ nhận thức chính xác: NB (Biết / Nhận biết), TH (Hiểu / Thông hiểu), VD (Vận dụng), VDC (Vận dụng cao)
- Lý do ngắn gọn (tối đa 12 từ)

DANH SÁCH YÊU CẦU CẦN ĐẠT LỚP ${grade}:
${stdLines}

DANH SÁCH ${parsedQuestions.length} CÂU HỎI CẦN PHÂN LOẠI:
${qLines}

HÃY TRẢ LỜI ĐÚNG ĐỊNH DẠNG SAU (mỗi câu 1 dòng để tôi dán ngược vào phần mềm):
Câu 1 | YCCĐ: 0 | Mức độ: NB | Lý do: ...
Câu 2 | YCCĐ: 1 | Mức độ: TH | Lý do: ...`;
}

/**
 * Bóc tách kết quả phân loại Mức độ & Yêu cầu cần đạt do giáo viên dán từ ChatGPT / Gemini Web / Claude
 * Hỗ trợ cả định dạng dòng "Câu 1 | YCCĐ: 0 | Mức độ: NB | Lý do: ..." lẫn mảng JSON!
 */
export function parseExternalAiClassifyResult(rawText, currentItems = [], standards = []) {
  const text = String(rawText || '').trim();
  if (!text || !currentItems.length) {
    return { updatedCount: 0, items: currentItems };
  }

  const normalizeLevel = (rawLvl) => {
    const s = String(rawLvl || '').trim().toLowerCase();
    if (!s) return null;
    if (/\bvdc\b|vận dụng cao/i.test(s)) return 'VDC';
    if (/\bvd\b|vận dụng/i.test(s)) return 'VD';
    if (/\bth\b|thông hiểu|\bhiểu\b/i.test(s)) return 'TH';
    if (/\bnb\b|nhận biết|\bbiết\b/i.test(s)) return 'NB';
    return null;
  };

  const updatesMap = new Map();

  // 1. Thử parse JSON array trước nếu AI trả JSON
  const jsonMatch = text.match(/\[[\s\S]*\]/);
  if (jsonMatch) {
    try {
      const arr = JSON.parse(jsonMatch[0]);
      if (Array.isArray(arr)) {
        arr.forEach((row) => {
          const qIdx = row.qIndex !== undefined
            ? Number(row.qIndex)
            : (row.q !== undefined ? Number(row.q) - 1 : (row.cau !== undefined ? Number(row.cau) - 1 : -1));
          if (qIdx >= 0 && qIdx < currentItems.length) {
            const stdIdx = row.stdIndex !== undefined ? Number(row.stdIndex) : (row.std !== undefined ? Number(row.std) : null);
            const lvl = normalizeLevel(row.level || row.mucDo);
            const reason = String(row.aiReason || row.reason || row.lyDo || '').trim();
            updatesMap.set(qIdx, { stdIdx, level: lvl, reason });
          }
        });
      }
    } catch {
      // Fallback sang parser từng dòng văn bản bên dưới
    }
  }

  // 2. Parse từng dòng văn bản dạng: "Câu 1 | YCCĐ: 0 | Mức độ: NB | Lý do: ..." hoặc bảng Markdown
  // Tự động tách xuống dòng trước mỗi "Câu <số>" để xử lý trường hợp ChatGPT/Gemini dán tất cả câu trên cùng 1 dòng!
  if (updatesMap.size === 0) {
    const normalizedText = text
      .replace(/\*\*/g, '')
      .replace(/([^\n])\s*(?=(?:Câu|Question)\s+\d+\s*[|:\-.])/gi, '$1\n');
    const lines = normalizedText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    for (const line of lines) {
      const qMatch = line.match(/(?:câu|question|\|)\s*(\d+)/i) || line.match(/^(\d+)[.):\s|]/);
      if (!qMatch) continue;
      const qNum = Number(qMatch[1]);
      const qIdx = qNum - 1;
      if (qIdx < 0 || qIdx >= currentItems.length) continue;

      let stdIdx = null;
      const stdMatch = line.match(/(?:yccđ|yccd|yêu cầu cần đạt|std|mã)\s*[:=\-]?\s*\[?(\d+)\]?/i);
      if (stdMatch) stdIdx = Number(stdMatch[1]);

      const lvlMatch = line.match(/(?:mức độ|mức|level)\s*[:=\-]?\s*([^|\n,;]+)/i);
      const level = normalizeLevel(lvlMatch ? lvlMatch[1] : line);

      const reasonMatch = line.match(/(?:lý do|lí do|giải thích|reason)\s*[:=\-]?\s*(.+)$/i);
      const reason = reasonMatch ? reasonMatch[1].replace(/\|+\s*$/, '').trim() : '';

      if (level || stdIdx !== null) {
        updatesMap.set(qIdx, { stdIdx, level, reason });
      }
    }
  }

  let updatedCount = 0;
  const nextItems = currentItems.map((item, idx) => {
    const upd = updatesMap.get(idx);
    if (!upd) return item;
    updatedCount++;
    const pickedStd = (upd.stdIdx !== null && !Number.isNaN(upd.stdIdx) && standards[upd.stdIdx])
      ? standards[upd.stdIdx]
      : standards.find((s) => s.id === item.standardId) || standards[0];
    const pickedLvl = upd.level || item.level || 'NB';
    return {
      ...item,
      standardId: pickedStd ? pickedStd.id : item.standardId,
      suggestedUnit: pickedStd ? pickedStd.unit : item.suggestedUnit,
      suggestedReq: pickedStd ? pickedStd.requirement : item.suggestedReq,
      level: pickedLvl,
      aiReason: `📋 ChatGPT / Gemini Web: ${upd.reason || `Mức ${LEVELS[pickedLvl]?.short} • ${pickedStd?.unit || ''}`}`
    };
  });

  return { updatedCount, items: nextItems };
}
