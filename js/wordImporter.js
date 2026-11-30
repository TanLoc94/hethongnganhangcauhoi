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
      const tokens = answerText.toUpperCase().match(/[ĐDS]/g) || ['Đ', 'Đ', 'S', 'S'];
      const norm = [0, 1, 2, 3].map((idx) => (tokens[idx] === 'S' ? 'S' : 'Đ')).join(',');
      parsed.push({
        type: 'TNDS',
        content,
        options: [dsOptions.a, dsOptions.b, dsOptions.c, dsOptions.d],
        correctAnswer: norm,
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
