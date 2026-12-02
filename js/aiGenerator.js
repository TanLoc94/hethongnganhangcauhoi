/**
 * Module tích hợp AI đa nhà cung cấp:
 * - 🌟 AI Miễn phí Tích hợp sẵn (Không cần API Key - Pollinations AI endpoint)
 * - ⚡ Groq API (Tự động dò /models nếu model cũ bị 404)
 * - 🌐 OpenRouter API (Hỗ trợ openrouter/free & tự động dò model miễn phí đang mở)
 * - ✨ Google Gemini API (Tự động dò /models khả dụng của key nếu bị 404)
 * - 📋 Chế độ Copy/Paste Prompt dùng ChatGPT / Gemini Web
 * - 📚 Ngân hàng câu hỏi thông minh bám sát chính xác 100% từng Yêu cầu cần đạt (Offline AI)
 */
import { AI_PROVIDERS, getOrderedGeminiProfiles } from './api.js';
import { LEVELS } from './seedData.js';
import { parseQuestionsFromText } from './wordImporter.js';

function fetchWithTimeout(url, options, timeoutMs = 24000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return fetch(url, { ...options, signal: controller.signal }).finally(() => clearTimeout(timer));
}

/**
 * Tự động truy vấn danh sách model khả dụng thực tế của API Key khi gặp lỗi 404
 */
async function discoverAvailableModel(prof) {
  try {
    if (prof.provider === 'groq') {
      const res = await fetchWithTimeout('https://api.groq.com/openai/v1/models', {
        headers: { Authorization: `Bearer ${prof.apiKey}` }
      }, 8000);
      if (res.ok) {
        const data = await res.json();
        const models = (data?.data || [])
          .map((m) => m.id)
          .filter((id) => !/whisper|tts|guard|vision|playai/i.test(id));
        const preferred = models.find((id) => /llama-3\.3|llama-3\.1|qwen|gemma|mixtral/i.test(id));
        return preferred || models[0] || null;
      }
    }
    if (prof.provider === 'openrouter') {
      const res = await fetchWithTimeout('https://openrouter.ai/api/v1/models', {}, 8000);
      if (res.ok) {
        const data = await res.json();
        const freeModels = (data?.data || [])
          .filter((m) => m.id && (m.id.endsWith(':free') || (m.pricing && String(m.pricing.prompt) === '0')))
          .map((m) => m.id);
        const preferred = freeModels.find((id) => /llama-3|gemma-3|qwen|deepseek|mistral/i.test(id));
        return preferred || freeModels[0] || 'openrouter/free';
      }
      return 'openrouter/free';
    }
    if (prof.provider === 'gemini') {
      const res = await fetchWithTimeout(
        `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(prof.apiKey)}`,
        {},
        8000
      );
      if (res.ok) {
        const data = await res.json();
        const models = (data?.models || [])
          .filter((m) => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
          .map((m) => String(m.name || '').replace(/^models\//, ''))
          .filter((id) => /gemini/i.test(id) && !/vision|embedding|aqa|tts|image/i.test(id));
        const preferred = models.find((id) => /2\.0-flash|2\.5-flash|1\.5-flash/i.test(id));
        return preferred || models[0] || null;
      }
    }
  } catch {
    // ignore discovery error
  }
  return null;
}

/**
 * Bóc tách nội dung trả về từ Pollinations (hỗ trợ cả JSON OpenAI lẫn raw text/JSON array trực tiếp)
 */
function extractPollinationsText(rawBody) {
  const trimmed = String(rawBody || '').trim();
  if (!trimmed) return '';
  try {
    const parsed = JSON.parse(trimmed);
    if (parsed && Array.isArray(parsed.choices) && parsed.choices[0]?.message?.content) {
      return String(parsed.choices[0].message.content).trim();
    }
    if (Array.isArray(parsed)) {
      return trimmed;
    }
  } catch {
    // Không phải object OpenAI bọc ngoài -> trả về trực tiếp raw text
  }
  return trimmed;
}

/**
 * Gọi 1 cấu hình AI bất kỳ với cơ chế tự động sửa lỗi 404 Model Not Found
 */
export async function callAiProvider(prof, prompt, { expectJson = true, timeoutMs = 24000 } = {}) {
  const provider = prof.provider || 'free_builtin';

  // 1. AI Miễn phí Tích hợp sẵn (Không cần API Key - Pollinations endpoint)
  // Lưu ý: KHÔNG truyền jsonMode:true vì Pollinations sẽ treo khi yêu cầu trả về mảng JSON [...]
  if (provider === 'free_builtin') {
    const sysMsg = 'Bạn là giáo viên biên soạn đề kiểm tra môn Tin học chuẩn CTGDPT 2018 Việt Nam. Câu hỏi phải bám sát tuyệt đối vào đúng Yêu cầu cần đạt được giao. Chỉ trả về đúng mảng JSON được yêu cầu, không giải thích thêm ngoài JSON.';
    const payload = {
      model: 'openai-fast',
      seed: Math.floor(Math.random() * 1000000),
      messages: [
        { role: 'system', content: sysMsg },
        { role: 'user', content: prompt }
      ],
      temperature: 0.35
    };

    const doPost = () => fetchWithTimeout('https://text.pollinations.ai/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }, timeoutMs);

    let res = await doPost();
    // Máy chủ miễn phí giới hạn 1 yêu cầu / 45 giây / IP -> tự động chờ rồi gọi lại 1 lần
    if (res.status === 429) {
      const t429 = await res.text().catch(() => '');
      const m = t429.match(/wait\s+(\d+)\s+second/i);
      const waitSec = Math.min(50, (m ? Number(m[1]) : 45) + 1);
      await new Promise((r) => setTimeout(r, waitSec * 1000));
      res = await doPost();
    }

    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      if (res.status === 403 && /turnstile/i.test(errBody)) {
        throw new Error('AI miễn phí không cần key đã bị nhà cung cấp (Pollinations) chặn đối với ứng dụng chạy trên trình duyệt (yêu cầu xác minh Turnstile). Hãy dùng key miễn phí của Groq / Gemini / OpenRouter.');
      }
      throw new Error(`Free AI HTTP ${res.status}: ${errBody.slice(0, 140)}`);
    }
    const rawBody = await res.text();
    const text = extractPollinationsText(rawBody);
    if (!text || text.length < 10) {
      throw new Error('AI miễn phí không trả về nội dung.');
    }
    return text;
  }

  // 2. Nhóm OpenAI-compatible: Groq, OpenRouter, DeepSeek, OpenAI
  if (provider === 'groq' || provider === 'openrouter' || provider === 'openai_compat') {
    const endpoint = prof.baseUrl || AI_PROVIDERS[provider]?.defaultBaseUrl || 'https://api.groq.com/openai/v1/chat/completions';
    const headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${prof.apiKey}`
    };
    if (provider === 'openrouter') {
      headers['HTTP-Referer'] = window.location.origin || 'http://localhost:8888';
      headers['X-Title'] = 'Ngan Hang Cau Hoi Phu Quoi';
    }

    const sendReq = async (modelId) => {
      return await fetchWithTimeout(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model: modelId,
          messages: [
            { role: 'system', content: 'Bạn là giáo viên biên soạn đề kiểm tra chuẩn CTGDPT 2018 Việt Nam. Câu hỏi phải bám sát tuyệt đối vào Yêu cầu cần đạt được yêu cầu. Chỉ xuất mảng JSON.' },
            { role: 'user', content: prompt }
          ],
          temperature: 0.35,
          max_tokens: 2400
        })
      }, timeoutMs);
    };

    let res = await sendReq(prof.model);

    if (res.status === 404 || res.status === 400) {
      const fallbackModel = await discoverAvailableModel(prof);
      if (fallbackModel && fallbackModel !== prof.model) {
        prof.model = fallbackModel;
        res = await sendReq(fallbackModel);
      }
    }

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`HTTP ${res.status}: ${errText.slice(0, 120)}`);
    }
    const data = await res.json();
    const text = data?.choices?.[0]?.message?.content || '';
    if (!text) throw new Error('AI không trả về nội dung.');
    return text;
  }

  // 3. Google Gemini API
  const sendGeminiReq = async (modelId, useThinkingZero = true) => {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelId)}:generateContent?key=${encodeURIComponent(prof.apiKey)}`;
    const genConfig = { temperature: 0.4, maxOutputTokens: 2400 };
    if (expectJson) genConfig.responseMimeType = 'application/json';
    if (useThinkingZero && /2\.5|3\./.test(modelId) && !/pro/i.test(modelId)) {
      genConfig.thinkingConfig = { thinkingBudget: 0 };
    }
    return await fetchWithTimeout(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: genConfig
      })
    }, timeoutMs);
  };

  let res = await sendGeminiReq(prof.model, true);
  if (res.status === 400) {
    res = await sendGeminiReq(prof.model, false);
  }
  if (res.status === 404) {
    const discovered = await discoverAvailableModel(prof);
    if (discovered && discovered !== prof.model) {
      prof.model = discovered;
      res = await sendGeminiReq(discovered, false);
    }
  }

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`HTTP ${res.status}: ${errText.slice(0, 120)}`);
  }
  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('\n') || '';
  if (!text) throw new Error('Gemini API không trả về nội dung.');
  return text;
}

/**
 * Tạo prompt chuẩn cho chế độ Copy/Paste vào ChatGPT / Gemini Web (Không cần API Key)
 */
export function buildCopyPastePrompt({
  subjectName = 'Tin học',
  bookSeries = 'Kết nối tri thức',
  standard,
  level,
  type,
  count = 5,
  extraNotes = ''
}) {
  const levelLabel = LEVELS[level]?.label || level;

  if (type === 'TNKQ') {
    return `Hãy soạn giúp tôi đúng ${count} câu hỏi TRẮC NGHIỆM 4 LỰA CHỌN (A, B, C, D) chuẩn SGK ${subjectName} lớp ${standard.grade} (${bookSeries}, CTGDPT 2018):
- Chủ đề: ${standard.topic}
- Tựa bài: ${standard.lessonTitle || standard.unit}
- Đơn vị kiến thức: ${standard.unit}
- Yêu cầu cần đạt (TRỌNG TÂM BẮT BUỘC): ${standard.requirement}
- Mức độ nhận thức: ${levelLabel}${extraNotes ? `\n- Ghi chú thêm: ${extraNotes}` : ''}

Hãy trình bày ĐÚNG ĐỊNH DẠNG sau để tôi nạp thẳng vào phần mềm:
Câu 1: [Nội dung câu hỏi bám sát Yêu cầu cần đạt trên]
A. [Phương án A]
B. [Phương án B]
C. [Phương án C]
D. [Phương án D]
Đáp án: [Chỉ ghi 1 chữ cái A, B, C hoặc D]
Giải thích: [Giải thích ngắn gọn]`;
  }

  if (type === 'TNDS') {
    return `Hãy soạn giúp tôi đúng ${count} câu hỏi TRẮC NGHIỆM ĐÚNG / SAI ĐỘC LẬP (mỗi câu là 1 phát biểu/nhận định riêng biệt, đáp án chỉ là Đ hoặc S) chuẩn SGK ${subjectName} lớp ${standard.grade} (${bookSeries}):
- Chủ đề: ${standard.topic}
- Tựa bài: ${standard.lessonTitle || standard.unit}
- Đơn vị kiến thức: ${standard.unit}
- Yêu cầu cần đạt (TRỌNG TÂM BẮT BUỘC): ${standard.requirement}
- Mức độ nhận thức: ${levelLabel}${extraNotes ? `\n- Ghi chú thêm: ${extraNotes}` : ''}

Hãy trình bày ĐÚNG ĐỊNH DẠNG sau để nạp thẳng vào phần mềm:
Câu 1: [Nội dung 1 phát biểu/nhận định bám sát Yêu cầu cần đạt]
Đáp án: [Chỉ ghi Đ hoặc S]
Giải thích: [Giải thích ngắn gọn]`;
  }

  return `Hãy soạn giúp tôi đúng ${count} câu hỏi TỰ LUẬN chuẩn SGK ${subjectName} lớp ${standard.grade} (${bookSeries}):
- Chủ đề: ${standard.topic}
- Tựa bài: ${standard.lessonTitle || standard.unit}
- Đơn vị kiến thức: ${standard.unit}
- Yêu cầu cần đạt (TRỌNG TÂM BẮT BUỘC): ${standard.requirement}
- Mức độ nhận thức: ${levelLabel}${extraNotes ? `\n- Ghi chú thêm: ${extraNotes}` : ''}

Hãy trình bày ĐÚNG ĐỊNH DẠNG sau:
Câu 1: [Nội dung đề bài tự luận bám sát Yêu cầu cần đạt]
Đáp án: [Đáp án chuẩn chi tiết]
Giải thích: [Hướng dẫn chấm các ý chính]`;
}

export function parseAiPastedResult(rawText, fallbackType = 'TNKQ') {
  const trimmed = String(rawText || '').trim();
  if (!trimmed) return [];

  const jsonMatch = trimmed.match(/\[[\s\S]*\]/);
  if (jsonMatch) {
    try {
      const arr = JSON.parse(jsonMatch[0]);
      if (Array.isArray(arr) && arr.length > 0 && arr[0].content) {
        return normalizeQuestionList(arr, fallbackType);
      }
    } catch {
      // Fallback sang parser văn bản bên dưới
    }
  }

  const parsed = parseQuestionsFromText(trimmed);
  return parsed.map((q) => ({
    ...q,
    type: q.type || fallbackType
  }));
}

function normalizeQuestionList(arr, type) {
  const out = [];
  arr.forEach((item) => {
    const content = String(item.content || '').trim();
    if (content.length <= 3) return;
    if (type === 'TNKQ') {
      out.push({
        type: 'TNKQ',
        content,
        options: Array.isArray(item.options) ? item.options.slice(0, 4).map((o) => String(o).replace(/^[A-D][.)]\s*/i, '').trim()) : ['', '', '', ''],
        correctAnswer: String(item.correctAnswer || 'A').trim().charAt(0).toUpperCase(),
        explanation: String(item.explanation || '').trim()
      });
      return;
    }
    if (type === 'TNDS') {
      // Nếu AI vẫn trả về dạng 4 ý cũ -> tự động tách thành 4 câu Đúng/Sai độc lập
      if (Array.isArray(item.options) && item.options.filter((o) => String(o || '').trim()).length >= 2) {
        const tokens = String(item.correctAnswer || '').toUpperCase().match(/[ĐDS]/g) || [];
        const stemClean = content.replace(/[:.]\s*$/, '').trim();
        item.options.forEach((o, idx) => {
          const cleanOpt = String(o || '').replace(/^[a-d][.)]\s*/i, '').trim();
          if (!cleanOpt) return;
          out.push({
            type: 'TNDS',
            content: stemClean && stemClean.length <= 160 ? `${cleanOpt} (${stemClean})` : cleanOpt,
            options: [],
            correctAnswer: tokens[idx] === 'S' ? 'S' : 'Đ',
            explanation: String(item.explanation || '').trim()
          });
        });
      } else {
        const rawAns = String(item.correctAnswer || 'Đ').trim();
        const isFalse = /^(?:s|sai|false)/i.test(rawAns);
        out.push({
          type: 'TNDS',
          content,
          options: [],
          correctAnswer: isFalse ? 'S' : 'Đ',
          explanation: String(item.explanation || '').trim()
        });
      }
      return;
    }
    out.push({
      type: 'TL',
      content,
      options: [],
      correctAnswer: String(item.correctAnswer || '').trim(),
      explanation: String(item.explanation || '').trim()
    });
  });
  return out;
}

export async function generateQuestionsWithAI({
  subjectName = 'Tin học',
  bookSeries = 'Kết nối tri thức',
  standard,
  level,
  type,
  count = 3,
  extraNotes = '',
  profileId = ''
}) {
  const ordered = getOrderedGeminiProfiles(profileId);
  const hasFreeBuiltin = ordered.some((p) => p.provider === 'free_builtin');
  const profiles = hasFreeBuiltin
    ? ordered
    : [...ordered, { id: 'free_builtin_fallback', name: '🌟 AI Miễn phí Tích hợp sẵn', provider: 'free_builtin', model: 'openai-fast', apiKey: 'FREE_NO_KEY' }];

  const levelLabel = LEVELS[level]?.label || level;

  let typeDesc = '';
  let jsonFormatExample = '';
  if (type === 'TNKQ') {
    typeDesc = 'Trắc nghiệm 4 phương án A, B, C, D cụ thể (chỉ ghi nội dung phương án, không lặp chữ A. B. ở đầu)';
    jsonFormatExample = '[{"content":"Câu hỏi...","options":["Phương án A","Phương án B","Phương án C","Phương án D"],"correctAnswer":"A","explanation":"..."}]';
  } else if (type === 'TNDS') {
    typeDesc = 'Trắc nghiệm Đúng/Sai độc lập (mỗi câu là 1 phát biểu/nhận định riêng biệt, options là mảng rỗng [], đáp án chỉ là "Đ" hoặc "S")';
    jsonFormatExample = '[{"content":"Phát biểu/nhận định đúng hoặc sai...","options":[],"correctAnswer":"Đ","explanation":"..."}]';
  } else {
    typeDesc = 'Tự luận kèm đáp án chuẩn và hướng dẫn chấm';
    jsonFormatExample = '[{"content":"Câu hỏi tự luận...","options":[],"correctAnswer":"Đáp án...","explanation":"..."}]';
  }

  const prompt = `Hãy đóng vai giáo viên môn ${subjectName} lớp ${standard.grade} (bộ sách ${bookSeries}).
Soạn đúng ${count} câu hỏi kiểm tra đánh giá BÁM SÁT CHÍNH XÁC vào Yêu cầu cần đạt sau đây (TUYỆT ĐỐI không hỏi sang bài khác):
- Khối lớp: Lớp ${standard.grade}
- Chủ đề: ${standard.topic}
- Tựa bài học: ${standard.lessonTitle || standard.unit}
- Đơn vị kiến thức: ${standard.unit}
- YÊU CẦU CẦN ĐẠT CẦN KIỂM TRA: "${standard.requirement}"
- Mức độ nhận thức: ${levelLabel}
- Hình thức câu hỏi: ${typeDesc}${extraNotes ? `\n- Yêu cầu bổ sung: ${extraNotes}` : ''}

CHỈ trả về đúng 1 mảng JSON hợp lệ theo mẫu:
${jsonFormatExample}`;

  const errors = [];
  for (const prof of profiles) {
    try {
      const rawText = await callAiProvider(prof, prompt, { expectJson: true, timeoutMs: 40000 });
      const questions = parseAiPastedResult(rawText, type);
      const validQuestions = questions.filter(
        (q) => !q.options?.some((opt) => /phương án gây nhiễu/i.test(opt))
      );
      if (validQuestions.length > 0) {
        return { isDemo: false, usedProfile: prof, questions: validQuestions };
      }
      errors.push(`[${prof.name || prof.model}] AI trả về nội dung nhưng không đúng định dạng câu hỏi.`);
    } catch (err) {
      const msg = err?.name === 'AbortError' ? 'Quá thời gian chờ phản hồi' : (err?.message || 'Lỗi không xác định');
      errors.push(`[${prof.name || prof.model}] ${msg}`);
    }
  }

  // Câu hỏi PHẢI do AI sinh ra: không dùng ngân hàng mẫu nội bộ, báo rõ lỗi để người dùng xử lí
  throw new Error(
    'Không thể sinh câu hỏi bằng AI:\n' + errors.join('\n') +
    '\n\n👉 Hãy vào Quản trị → Cấu hình AI, thêm API Key miễn phí (Groq gsk_..., OpenRouter sk-or-..., hoặc Gemini AIza...) rồi chọn cấu hình đó và thử lại.'
  );
}

export async function searchQuestionsFromInternet({
  query,
  subjectName = 'Tin học',
  bookSeries = 'Kết nối tri thức',
  grade = '6',
  type = 'TNKQ',
  count = 5,
  profileId = ''
}) {
  const ordered = getOrderedGeminiProfiles(profileId);
  const profiles = ordered.some((p) => p.provider === 'free_builtin')
    ? ordered
    : [...ordered, { id: 'free_builtin_fallback', name: '🌟 AI Miễn phí Tích hợp sẵn', provider: 'free_builtin', model: 'openai-fast', apiKey: 'FREE_NO_KEY' }];

  const formatHint = type === 'TNKQ'
    ? '{"content":"...","options":["Nội dung A","Nội dung B","Nội dung C","Nội dung D"],"correctAnswer":"A","explanation":"...","source":"VietJack / Loigiaihay / VnDoc"}'
    : type === 'TNDS'
      ? '{"content":"Đoạn dẫn...","options":["Ý a","Ý b","Ý c","Ý d"],"correctAnswer":"Đ,Đ,S,Đ","explanation":"...","source":"Nguồn"}'
      : '{"content":"Đề tự luận...","options":[],"correctAnswer":"Đáp án chuẩn...","explanation":"Hướng dẫn chấm...","source":"Nguồn"}';

  const prompt = `Tổng hợp đúng ${count} câu hỏi ${type === 'TNKQ' ? 'trắc nghiệm 4 đáp án A,B,C,D cụ thể' : type === 'TNDS' ? 'trắc nghiệm Đúng/Sai 4 ý' : 'tự luận'} phổ biến chuẩn SGK ${subjectName} lớp ${grade} (${bookSeries}) theo chủ đề/từ khóa: "${query}".
CHỈ trả về 1 mảng JSON hợp lệ duy nhất:
[${formatHint}]`;

  for (const prof of profiles) {
    try {
      const rawText = await callAiProvider(prof, prompt, { expectJson: true, timeoutMs: 22000 });
      const questions = parseAiPastedResult(rawText, type);
      if (questions.length > 0) {
        return { usedProfile: prof, questions, webSources: [] };
      }
    } catch {
      // Thử cấu hình tiếp theo
    }
  }

  throw new Error('Không thể kết nối máy chủ AI trực tuyến lúc này. Hãy chuyển sang tab "Lấy từ Link URL / Dán nội dung" ngay bên cạnh!');
}

/* ============================================================================
 * BỘ SINH CÂU HỎI BÁM SÁT CHÍNH XÁC TỪNG YÊU CẦU CẦN ĐẠT (TIN HỌC 6, 7, 8, 9)
 * Không bao giờ trả về câu hỏi lệch bài hay khác Yêu cầu cần đạt đã chọn!
 * ============================================================================ */
const SPECIFIC_YCCD_BANK = [
  // --- LỚP 6: Bài 1. Thông tin và dữ liệu ---
  {
    match: (s) => /vật mang tin/i.test(s.requirement),
    tn: [
      {
        content: 'Phát biểu nào sau đây phân biệt ĐÚNG giữa thông tin và vật mang tin?',
        options: [
          'Thông tin là những gì đem lại hiểu biết cho con người, còn vật mang tin là phương tiện lưu trữ và truyền tải thông tin đó',
          'Thông tin và vật mang tin là hai khái niệm hoàn toàn đồng nhất với nhau',
          'Vật mang tin là sự hiểu biết của con người, còn thông tin là trang giấy hoặc thẻ nhớ',
          'Chỉ có máy tính điện tử mới được coi là vật mang tin'
        ],
        explanation: 'Thông tin là nội dung/hiểu biết; vật mang tin là vật chất chứa dữ liệu (trang giấy, đĩa CD, thẻ nhớ, biển báo...).'
      },
      {
        content: 'Khi em nghe tiếng trống trường báo hiệu giờ vào lớp, đâu là vật mang tin và đâu là thông tin?',
        options: [
          'Âm thanh tiếng trống là vật mang tin; việc em biết đã đến giờ vào lớp là thông tin',
          'Chiếc trống trường là thông tin; việc vào lớp là vật mang tin',
          'Giờ vào lớp là vật mang tin; tiếng trống là dữ liệu văn bản',
          'Cả tiếng trống và việc vào lớp đều là vật mang tin'
        ],
        explanation: 'Sóng âm (tiếng trống) truyền đến tai là vật mang tin; ý nghĩa báo giờ vào lớp là thông tin.'
      },
      {
        content: 'Trong các đối tượng sau đây, đối tượng nào là VẬT MANG TIN?',
        options: [
          'Tấm biển báo giao thông, cuốn sách giáo khoa, thẻ nhớ USB',
          'Sự hiểu biết của học sinh sau khi đọc xong bài học',
          'Quyết định mang áo mưa khi biết trời sắp mưa',
          'Cảm xúc vui mừng khi nhận được điểm tốt'
        ],
        explanation: 'Biển báo, sách giáo khoa, thẻ nhớ USB là các phương tiện lưu trữ và truyền tải thông tin.'
      }
    ]
  },
  {
    match: (s) => /khác nhau giữa thông tin và dữ liệu|mối quan hệ giữa thông tin và dữ liệu/i.test(s.requirement),
    tn: [
      {
        content: 'Sự khác nhau cơ bản giữa thông tin và dữ liệu là gì?',
        options: [
          'Dữ liệu là hình thức thể hiện (chữ viết, con số, hình ảnh, âm thanh) chứa trong vật mang tin, còn thông tin là ý nghĩa/hiểu biết rút ra từ dữ liệu đó',
          'Dữ liệu chỉ tồn tại trong bộ não con người, còn thông tin nằm trên giấy',
          'Thông tin là các con số rời rạc chưa có ý nghĩa, còn dữ liệu là quyết định của con người',
          'Thông tin và dữ liệu không có bất kì mối liên hệ nào với nhau'
        ],
        explanation: 'Dữ liệu là thông tin dưới dạng được chứa trong vật mang tin; thông tin là ý nghĩa mà con người hiểu được từ dữ liệu.'
      },
      {
        content: 'Trên trang dự báo thời tiết có dòng chữ "Nhiệt độ ngày mai: 38°C" kèm hình mặt trời đỏ rực. Nhận xét nào sau đây nêu đúng mối quan hệ giữa dữ liệu và thông tin?',
        options: [
          'Dòng chữ "38°C" và hình mặt trời là dữ liệu; từ đó em rút ra thông tin là ngày mai trời rất nắng nóng',
          'Dòng chữ "38°C" là thông tin; việc trời nắng nóng là vật mang tin',
          'Hình mặt trời là vật mang tin; màn hình điện thoại là thông tin',
          'Chỉ có hình ảnh mới là dữ liệu, còn chữ số không phải là dữ liệu'
        ],
        explanation: 'Chữ, số và hình ảnh trên màn hình là dữ liệu; ý nghĩa biết được thời tiết nắng nóng là thông tin.'
      },
      {
        content: 'Một thông tin có thể được biểu diễn dưới những dạng dữ liệu nào?',
        options: [
          'Có thể biểu diễn đa dạng dưới dạng văn bản (chữ, số), hình ảnh và âm thanh',
          'Chỉ có thể biểu diễn duy nhất dưới dạng văn bản chữ viết',
          'Chỉ có thể biểu diễn dưới dạng các con số tính toán',
          'Không thể chuyển đổi thông tin thành dữ liệu lưu trên máy tính'
        ],
        explanation: 'Cùng một thông tin có thể được thể hiện bằng nhiều dạng dữ liệu: chữ, số, hình ảnh, âm thanh.'
      }
    ]
  },
  {
    match: (s) => /tầm quan trọng của thông tin/i.test(s.requirement),
    tn: [
      {
        content: 'Ví dụ nào sau đây minh họa rõ nhất tầm quan trọng của thông tin đối với con người?',
        options: [
          'Nhờ xem bản tin dự báo có bão lớn trên biển, ngư dân kịp thời đưa tàu thuyền vào nơi tránh trú an toàn',
          'Một chiếc máy tính để bàn được đặt trên bàn học nhưng không cắm điện',
          'Một quyển vở trắng chưa viết bất kì chữ nào bên trong',
          'Cất giữ thẻ nhớ USB trong ngăn kéo bàn học'
        ],
        explanation: 'Thông tin đúng và kịp thời giúp con người đưa ra những lựa chọn tốt, quyết định đúng đắn và đảm bảo an toàn.'
      },
      {
        content: 'Vì sao thông tin có vai trò đặc biệt quan trọng trong học tập và đời sống hằng ngày?',
        options: [
          'Vì thông tin vừa đem lại hiểu biết cho con người, vừa giúp con người đưa ra những quyết định và hành động đúng đắn',
          'Vì thông tin giúp các thiết bị điện tử không cần dùng điện năng',
          'Vì thông tin có thể thay thế hoàn toàn mọi vật dụng sinh hoạt',
          'Vì mọi thông tin đều tự động biến thành phần cứng máy tính'
        ],
        explanation: 'Thông tin mang lại tri thức và là cơ sở để ra quyết định hợp lí.'
      }
    ]
  },
  // --- LỚP 6: Bài 2. Xử lí thông tin ---
  {
    match: (s) => /bước cơ bản trong xử lí thông tin|công cụ hiệu quả để thu thập, lưu trữ, xử lí/i.test(s.requirement) || /xử lí thông tin/i.test(s.unit),
    tn: [
      {
        content: 'Quá trình xử lí thông tin gồm 4 hoạt động cơ bản nào?',
        options: [
          'Thu nhận thông tin, Lưu trữ thông tin, Xử lí thông tin và Truyền (trao đổi) thông tin',
          'Nhập văn bản, In văn bản, Cắt giấy và Đóng quyển',
          'Bật máy tính, Mở trình duyệt, Tắt màn hình và Rút phích cắm',
          'Chỉ gồm hai bước là Xóa dữ liệu cũ và Ghi dữ liệu mới'
        ],
        explanation: '4 hoạt động cơ bản của quá trình xử lí thông tin là: Thu nhận, Lưu trữ, Xử lí và Truyền thông tin.'
      },
      {
        content: 'Khi em nghe thầy cô giảng bài trên lớp và ghi chép tóm tắt vào vở học tập, hoạt động "ghi chép vào vở" thuộc bước nào của quá trình xử lí thông tin?',
        options: [
          'Lưu trữ thông tin',
          'Truyền thông tin qua mạng',
          'Thu nhận âm thanh bằng tai',
          'Phát sóng thông tin'
        ],
        explanation: 'Ghi chép vào vở là lưu giữ dữ liệu vào vật mang tin (quyển vở), thuộc hoạt động Lưu trữ thông tin.'
      },
      {
        content: 'Vì sao máy tính được coi là công cụ hiệu quả để thu thập, lưu trữ, xử lí và truyền thông tin?',
        options: [
          'Vì máy tính xử lí tính toán cực nhanh, chính xác, lưu trữ được dung lượng dữ liệu rất lớn và truyền tin đi xa tức thời qua mạng',
          'Vì máy tính có thể tự suy nghĩ và có cảm xúc giống hệt con người',
          'Vì máy tính không bao giờ cần nguồn điện hay phần mềm điều khiển',
          'Vì máy tính chỉ lưu trữ được một vài trang văn bản ngắn'
        ],
        explanation: 'Máy tính vượt trội ở tốc độ xử lí cao, độ chính xác, khả năng làm việc liên tục, lưu trữ lớn và kết nối mạng toàn cầu.'
      }
    ]
  },
  // --- LỚP 6: Bài 3. Thông tin trong máy tính ---
  {
    match: (s) => /hai kí hiệu 0 và 1|bit là đơn vị nhỏ nhất|đo dung lượng thông tin|khả năng lưu trữ của các thiết bị nhớ/i.test(s.requirement) || /thông tin trong máy tính/i.test(s.unit),
    tn: [
      {
        content: 'Trong máy tính điện tử, mọi thông tin (văn bản, hình ảnh, âm thanh) đều được biến đổi thành dạng chung nào để máy tính xử lí được?',
        options: [
          'Các dãy bit chỉ gồm hai kí hiệu 0 và 1 (dãy nhị phân)',
          'Các chữ cái tiếng Việt từ A đến Z',
          'Các chữ số La Mã I, V, X, L, C',
          'Các đoạn sóng âm thanh tự nhiên'
        ],
        explanation: 'Máy tính sử dụng hệ nhị phân (dãy bit gồm hai kí hiệu 0 và 1) để biểu diễn mọi loại dữ liệu.'
      },
      {
        content: 'Đơn vị nhỏ nhất dùng để đo dung lượng lưu trữ thông tin trong máy tính là gì và 1 Byte bằng bao nhiêu bit?',
        options: [
          'Đơn vị nhỏ nhất là Bit; 1 Byte = 8 bit',
          'Đơn vị nhỏ nhất là Byte; 1 Byte = 10 bit',
          'Đơn vị nhỏ nhất là Kilobyte (KB); 1 KB = 100 bit',
          'Đơn vị nhỏ nhất là Megabyte (MB); 1 MB = 8 bit'
        ],
        explanation: 'Bit là đơn vị nhỏ nhất trong lưu trữ thông tin; 1 Byte = 8 bit.'
      },
      {
        content: 'Thứ tự các đơn vị đo dung lượng thông tin theo chiều tăng dần và quy đổi xấp xỉ theo hệ thập phân nào sau đây là ĐÚNG?',
        options: [
          'Byte → KB → MB → GB → TB (mỗi đơn vị sau lớn gấp xấp xỉ 1000 lần đơn vị đứng liền trước)',
          'KB → Byte → MB → TB → GB (mỗi đơn vị sau lớn gấp 10 lần đơn vị trước)',
          'TB → GB → MB → KB → Byte',
          'Byte → MB → KB → GB → TB'
        ],
        explanation: '1 KB ≈ 1000 Byte; 1 MB ≈ 1000 KB; 1 GB ≈ 1000 MB; 1 TB ≈ 1000 GB.'
      },
      {
        content: 'Một ổ cứng di động có dung lượng 1 TB (xấp xỉ 1000 GB) có thể lưu trữ được khoảng bao nhiêu bộ phim chất lượng cao, biết mỗi bộ phim có dung lượng 2 GB?',
        options: [
          'Khoảng 500 bộ phim',
          'Khoảng 50 bộ phim',
          'Khoảng 2000 bộ phim',
          'Khoảng 5 bộ phim'
        ],
        explanation: '1 TB ≈ 1000 GB => Số bộ phim lưu được ≈ 1000 / 2 = 500 bộ phim.'
      }
    ]
  },
  // --- LỚP 6: Bài 4 & 5. Mạng máy tính & Internet ---
  {
    match: (s) => /mạng máy tính|mạng không dây|thiết bị mạng|switch|access point|internet/i.test(s.requirement + ' ' + s.unit),
    tn: [
      {
        content: 'Hai máy tính trở lên kết nối với nhau đem lại lợi ích cơ bản nào sau đây?',
        options: [
          'Trao đổi dữ liệu nhanh chóng với nhau và dùng chung các thiết bị trên mạng như máy in, bộ nhớ',
          'Giúp màn hình máy tính tự động tăng độ phân giải gấp đôi',
          'Giúp máy tính hoạt động không cần cài đặt hệ điều hành',
          'Loại bỏ hoàn toàn nhu cầu sử dụng điện năng'
        ],
        explanation: 'Mạng máy tính cho phép chia sẻ dữ liệu và dùng chung tài nguyên phần cứng, phần mềm.'
      },
      {
        content: 'Các thành phần chủ yếu của một mạng máy tính bao gồm:',
        options: [
          'Các thiết bị đầu cuối (máy tính, điện thoại...), các thiết bị kết nối (cáp mạng, Switch, Access Point, Modem...) và phần mềm mạng',
          'Chỉ gồm bàn phím, chuột, tai nghe và loa máy tính',
          'Chỉ gồm các tệp văn bản Word và tệp bảng tính Excel',
          'Chỉ gồm nguồn điện và quạt làm mát CPU'
        ],
        explanation: 'Mạng máy tính gồm thiết bị đầu cuối, thiết bị kết nối/môi trường truyền dẫn và phần mềm mạng.'
      },
      {
        content: 'Trong trường hợp nào sau đây, mạng không dây (Wi-Fi) tiện dụng hơn mạng có dây?',
        options: [
          'Người dùng di chuyển với điện thoại thông minh, máy tính xách tay trong nhà, trường học, quán cà phê hoặc trên xe buýt mà không bị vướng dây cáp',
          'Khi cần cấp nguồn điện 220V cho máy tính để bàn hoạt động',
          'Khi in văn bản ra giấy trắng bằng máy in kim cổ điển không có card mạng',
          'Khi soạn thảo văn bản ngoại tuyến không cần kết nối mạng'
        ],
        explanation: 'Mạng không dây dùng sóng vô tuyến nên gọn gàng, linh hoạt cho các thiết bị di động.'
      },
      {
        content: 'Đặc điểm nào sau đây mô tả ĐÚNG về mạng Internet?',
        options: [
          'Là mạng liên kết các mạng máy tính trên toàn thế giới, không thuộc quyền sở hữu của riêng cá nhân hay tổ chức nào, cung cấp kho tri thức và dịch vụ phong phú',
          'Là mạng cục bộ chỉ kết nối tối đa 5 máy tính trong một phòng học',
          'Là mạng thuộc quyền sở hữu độc quyền của một cá nhân duy nhất',
          'Chỉ cho phép gửi văn bản chứ không thể truyền hình ảnh hay âm thanh'
        ],
        explanation: 'Internet có phạm vi toàn cầu, là mạng của các mạng, thuộc sở hữu chung của nhân loại.'
      }
    ]
  },
  // --- LỚP 6: Bài 6, 7, 8. WWW, Tìm kiếm, Thư điện tử ---
  {
    match: (s) => /www|website|trình duyệt|trang web/i.test(s.requirement + ' ' + s.unit),
    tn: [
      {
        content: 'Khái niệm nào sau đây giải thích ĐÚNG về World Wide Web (WWW), Website và Trình duyệt web?',
        options: [
          'Website là tập hợp các trang web liên quan có chung một địa chỉ; WWW là mạng lưới các website trên Internet; Trình duyệt là phần mềm giúp truy cập và xem các trang web',
          'Trình duyệt web là dây cáp mạng; Website là bộ xử lí trung tâm CPU',
          'WWW là phần mềm soạn thảo văn bản; Website là thiết bị lưu trữ USB',
          'Địa chỉ website là mật khẩu đăng nhập máy tính cá nhân'
        ],
        explanation: 'WWW là hệ thống các website liên kết qua siêu văn bản; Trình duyệt (Chrome, Edge, Firefox...) dùng để truy cập trang web.'
      },
      {
        content: 'Để xem thông tin dự báo thời tiết hoặc đọc báo điện tử trên Internet, em cần mở phần mềm nào trên máy tính?',
        options: [
          'Trình duyệt web (như Google Chrome, Microsoft Edge, Mozilla Firefox, Cốc Cốc)',
          'Phần mềm vẽ hình Microsoft Paint',
          'Phần mềm máy tính bỏ túi Calculator',
          'Trình quản lí tệp File Explorer'
        ],
        explanation: 'Trình duyệt web là phần mềm ứng dụng dùng để truy cập và hiển thị nội dung các trang web.'
      }
    ]
  },
  {
    match: (s) => /máy tìm kiếm|từ khoá/i.test(s.requirement + ' ' + s.unit),
    tn: [
      {
        content: 'Công dụng chính của máy tìm kiếm (Search Engine) như Google, Bing là gì?',
        options: [
          'Giúp người dùng nhanh chóng tìm kiếm thông tin trên Internet (trang web, hình ảnh, video, tin tức) dựa theo từ khóa do người dùng nhập vào',
          'Tự động sửa chữa các linh kiện phần cứng bị hỏng trong máy tính',
          'Dùng để cài đặt hệ điều hành khi máy tính chưa có ổ cứng',
          'Thay thế hoàn toàn nguồn điện của máy tính'
        ],
        explanation: 'Máy tìm kiếm giúp tra cứu thông tin trên kho dữ liệu khổng lồ của Internet thông qua từ khóa.'
      },
      {
        content: 'Em muốn tìm các bài viết hướng dẫn "Cách tạo sơ đồ tư duy lớp 6". Từ khóa nào dưới đây sẽ giúp máy tìm kiếm trả về kết quả đúng trọng tâm nhất?',
        options: [
          'Cách tạo sơ đồ tư duy Tin học 6',
          'Tin học',
          'Lớp 6',
          'Sơ đồ'
        ],
        explanation: 'Từ khóa càng cụ thể, sát với mục đích tìm kiếm thì kết quả trả về càng chính xác và tiết kiệm thời gian.'
      }
    ]
  },
  {
    match: (s) => /thư điện tử|email/i.test(s.requirement + ' ' + s.unit),
    tn: [
      {
        content: 'Ưu điểm nổi bật của dịch vụ thư điện tử (Email) so với thư truyền thống qua đường bưu điện là gì?',
        options: [
          'Thời gian gửi gần như tức thời, chi phí thấp, có thể gửi đồng thời cho nhiều người và đính kèm được tệp văn bản, hình ảnh, âm thanh',
          'Không cần thiết bị điện tử hay kết nối mạng Internet vẫn gửi được',
          'Có thể gửi trực tiếp các đồ vật, hàng hóa vật chất nặng hàng chục kilôgam qua email',
          'Không bao giờ có thư rác (spam) hay tệp đính kèm chứa virus'
        ],
        explanation: 'Email truyền tin cực nhanh qua Internet, đính kèm được nhiều dạng tệp số và gửi cho nhiều người cùng lúc.'
      },
      {
        content: 'Địa chỉ thư điện tử (Email) hợp lệ luôn có cấu trúc chuẩn nào sau đây?',
        options: [
          '<Tên đăng nhập>@<Tên miền dịch vụ email> (ví dụ: hocsinh.phuquoi@gmail.com)',
          'www.hocsinh.gmail.com (không có kí hiệu @)',
          'Chỉ gồm một dãy số điện thoại di động',
          'http://gmail.com/hocsinh'
        ],
        explanation: 'Địa chỉ email luôn gồm 2 phần ngăn cách bởi kí hiệu @: <tên người dùng>@<tên nhà cung cấp dịch vụ>.'
      }
    ]
  },
  // --- LỚP 6: Bài 9. An toàn thông tin trên Internet ---
  {
    match: (s) => /an toàn thông tin|lừa đảo|bảo vệ được thông tin và tài khoản/i.test(s.requirement + ' ' + s.unit),
    tn: [
      {
        content: 'Khi tham gia Internet, biện pháp nào sau đây giúp bảo vệ thông tin và tài khoản cá nhân AN TOÀN?',
        options: [
          'Đặt mật khẩu mạnh, giữ bí mật mật khẩu, đăng xuất tài khoản khi dùng máy tính công cộng và hỏi ý kiến bố mẹ/thầy cô khi gặp tình huống bất thường',
          'Công khai mật khẩu, số điện thoại và địa chỉ nhà riêng lên trang mạng xã hội cho mọi người đều thấy',
          'Bấm vào tất cả các đường link lạ thông báo "Chúc mừng bạn đã trúng thưởng lớn"',
          'Dùng ngày sinh 123456 làm mật khẩu chung cho tất cả các tài khoản'
        ],
        explanation: 'Giữ bí mật thông tin cá nhân, dùng mật khẩu mạnh và cảnh giác trước thông điệp lạ là nguyên tắc an toàn cơ bản.'
      },
      {
        content: 'Dấu hiệu nào sau đây giúp em nhận diện một thông điệp hoặc email có nguy cơ LỪA ĐẢO trên Internet?',
        options: [
          'Email từ người lạ thông báo trúng thưởng số tiền lớn và yêu cầu em cung cấp mật khẩu, mã OTP hoặc nộp phí nhận thưởng qua đường link lạ',
          'Thông báo lịch học chính thức trên trang web của nhà trường do giáo viên chủ nhiệm phổ biến',
          'Thư điện tử bạn cùng lớp gửi bài tập nhóm đã hẹn trước với em',
          'Trang tra cứu từ điển tiếng Anh trực tuyến uy tín'
        ],
        explanation: 'Các thông điệp dụ dỗ trúng thưởng hoặc giả danh yêu cầu cung cấp mật khẩu/mã OTP đều là hành vi lừa đảo.'
      }
    ]
  },
  // --- LỚP 6: Bài 10. Sơ đồ tư duy ---
  {
    match: (s) => /sơ đồ tư duy/i.test(s.requirement + ' ' + s.unit),
    tn: [
      {
        content: 'Sơ đồ tư duy (Mind Map) mang lại lợi ích gì trong học tập và trao đổi thông tin?',
        options: [
          'Giúp tóm tắt, sắp xếp các ý tưởng một cách logic, trực quan bằng từ khóa, nhánh, màu sắc và hình ảnh giúp dễ nhớ, dễ nhìn tổng thể',
          'Chỉ dùng để tính toán các công thức toán học phức tạp như bảng tính Excel',
          'Thay thế hoàn toàn việc học bài và làm bài tập của học sinh',
          'Chỉ có thể vẽ trên giấy chứ không thể tạo bằng phần mềm máy tính'
        ],
        explanation: 'Sơ đồ tư duy tổ chức thông tin theo cấu trúc phân nhánh từ chủ đề trung tâm, giúp ghi nhớ và sáng tạo hiệu quả.'
      },
      {
        content: 'Ưu điểm của việc tạo sơ đồ tư duy bằng phần mềm máy tính (như FreeMind, MindMaple, XMind, Canva...) so với vẽ thủ công trên giấy là gì?',
        options: [
          'Dễ dàng thêm, xóa, chỉnh sửa, di chuyển các nhánh, chèn hình ảnh/đường liên kết và chia sẻ tệp qua mạng nhanh chóng',
          'Không cần người dùng phải suy nghĩ nội dung các nhánh',
          'Bắt buộc phải có máy in màu mới xem được sơ đồ',
          'Không thể thay đổi màu sắc hay phông chữ sau khi đã gõ'
        ],
        explanation: 'Phần mềm sơ đồ tư duy cho phép chỉnh sửa linh hoạt, mở rộng không giới hạn và đính kèm đa phương tiện.'
      }
    ]
  },
  // --- LỚP 6: Bài 11, 12, 13, 14. Soạn thảo văn bản, Bảng, Tìm kiếm & Thay thế ---
  {
    match: (s) => /tìm kiếm và thay thế|tìm kiếm, thay thế/i.test(s.requirement + ' ' + s.unit),
    tn: [
      {
        content: 'Trong phần mềm soạn thảo văn bản Microsoft Word, công cụ Tìm kiếm (Find) và Thay thế (Replace) có tác dụng gì?',
        options: [
          'Giúp nhanh chóng tìm ra vị trí của một từ/cụm từ và thay thế hàng loạt bằng từ/cụm từ mới trong văn bản dài mà không phải dò tìm thủ công',
          'Dùng để chèn hình ảnh và biểu đồ vào trang văn bản',
          'Dùng để căn lề trang giấy và chọn khổ giấy A4 khi in',
          'Dùng để kiểm tra dung lượng ổ cứng của máy tính'
        ],
        explanation: 'Find & Replace (Ctrl+H) giúp tìm và sửa nhanh các từ viết sai hoặc cần đổi đồng loạt trong văn bản nhiều trang.'
      },
      {
        content: 'Để mở nhanh hộp thoại Tìm kiếm và Thay thế (Find and Replace) trong phần mềm soạn thảo văn bản Word, em nhấn tổ hợp phím nào?',
        options: ['Ctrl + H (hoặc chọn lệnh Replace trong nhóm Editing trên dải lệnh Home)', 'Ctrl + P', 'Ctrl + S', 'Ctrl + N'],
        explanation: 'Ctrl + F mở Tìm kiếm (Find), Ctrl + H mở hộp thoại Tìm kiếm và Thay thế (Replace).'
      }
    ]
  },
  {
    match: (s) => /ở dạng bảng|tạo bảng/i.test(s.requirement + ' ' + s.unit),
    tn: [
      {
        content: 'Khi nào chúng ta nên trình bày thông tin trong văn bản dưới dạng BẢNG (Table)?',
        options: [
          'Khi thông tin gồm nhiều mục có cùng cấu trúc thuộc tính cần liệt kê, so sánh, đối chiếu rõ ràng theo hàng và cột (như Thời khóa biểu, Danh sách học sinh)',
          'Khi viết một bài văn miêu tả cảnh thiên nhiên hoặc một bài thơ lục bát',
          'Khi chỉ có một câu thông báo ngắn duy nhất',
          'Khi muốn thu âm giọng đọc vào máy tính'
        ],
        explanation: 'Trình bày thông tin dạng bảng giúp dữ liệu cô đọng, dễ đối chiếu và so sánh theo hàng, cột.'
      },
      {
        content: 'Để tạo một bảng mới trong phần mềm soạn thảo văn bản Word, em chọn thẻ lệnh nào trên thanh công cụ?',
        options: [
          'Chọn thẻ Insert → Chọn nút lệnh Table rồi kéo chọn số cột và số hàng',
          'Chọn thẻ File → Chọn Print',
          'Chọn thẻ View → Chọn Zoom',
          'Chọn thẻ Layout → Chọn Margins'
        ],
        explanation: 'Lệnh Insert → Table dùng để chèn bảng vào văn bản.'
      }
    ]
  },
  {
    match: (s) => /định dạng văn bản|căn lề|sổ lưu niệm|soạn thảo văn bản/i.test(s.requirement + ' ' + s.unit),
    tn: [
      {
        content: 'Mục đích của việc định dạng văn bản (kí tự, đoạn văn bản và trang văn bản) là gì?',
        options: [
          'Giúp văn bản trình bày đẹp mắt, rõ ràng, làm nổi bật các ý trọng tâm giúp người đọc dễ theo dõi và ghi nhớ',
          'Làm thay đổi hoàn toàn nội dung và ý nghĩa của các câu chữ đã gõ',
          'Giúp máy tính tự động dịch văn bản tiếng Việt sang tiếng Anh',
          'Biến tệp văn bản thành tệp âm thanh MP3'
        ],
        explanation: 'Định dạng văn bản giúp bố cục khoa học, thẩm mĩ mà không làm thay đổi nội dung văn bản.'
      },
      {
        content: 'Trong phần mềm soạn thảo văn bản, các thiết lập: chọn khổ giấy (Size A4), hướng trang đứng/ngang (Orientation) và căn lề trang (Margins) thuộc nhóm định dạng nào?',
        options: [
          'Định dạng trang văn bản (trình bày trang để chuẩn bị in)',
          'Định dạng kí tự (chỉ đổi màu 1 chữ cái)',
          'Công cụ tìm kiếm và thay thế từ ngữ',
          'Công cụ kiểm tra lỗi chính tả'
        ],
        explanation: 'Margins (lề trang), Orientation (hướng giấy), Size (khổ giấy) trong thẻ Layout thuộc định dạng trang văn bản.'
      }
    ]
  },
  // --- LỚP 6: Bài 15, 16, 17. Thuật toán, Cấu trúc điều khiển, Chương trình ---
  {
    match: (s) => /thuật toán|cấu trúc tuần tự, rẽ nhánh và lặp|sơ đồ khối|chương trình là mô tả một thuật toán/i.test(s.requirement + ' ' + s.unit),
    tn: [
      {
        content: 'Phát biểu nào sau đây nêu ĐÚNG khái niệm thuật toán và mối quan hệ giữa thuật toán với chương trình máy tính?',
        options: [
          'Thuật toán là dãy các bước rõ ràng để giải quyết một nhiệm vụ từ Input ra Output; còn chương trình là bản mô tả thuật toán bằng ngôn ngữ mà máy tính hiểu và thực hiện được',
          'Thuật toán là các thiết bị phần cứng gắn trong thùng máy; chương trình là màn hình hiển thị',
          'Chỉ có máy tính mới có thuật toán, mọi công việc đời sống của con người không có thuật toán',
          'Chương trình máy tính không cần tuân theo thứ tự các bước của thuật toán'
        ],
        explanation: 'Thuật toán là dãy hữu hạn các thao tác giải quyết bài toán; chương trình máy tính diễn đạt thuật toán đó để máy thực hiện.'
      },
      {
        content: 'Trong sơ đồ khối mô tả thuật toán, hình thoi được sử dụng để biểu diễn thao tác nào?',
        options: [
          'Kiểm tra điều kiện (trong cấu trúc rẽ nhánh hoặc cấu trúc lặp)',
          'Bắt đầu hoặc kết thúc thuật toán',
          'Thực hiện phép gán hoặc phép tính toán tuần tự',
          'Đường đi (hướng thực hiện) của thuật toán'
        ],
        explanation: 'Trong sơ đồ khối: Hình bầu dục là Bắt đầu/Kết thúc; Hình bình hành là Nhập/Xuất; Hình chữ nhật là Xử lí; Hình thoi là Kiểm tra điều kiện.'
      },
      {
        content: 'Câu nói "Nếu trời mưa thì em mặc áo mưa, ngược lại thì em đội mũ vải khi đi học" được biểu diễn bằng cấu trúc điều khiển nào trong thuật toán?',
        options: [
          'Cấu trúc rẽ nhánh dạng đầy đủ (Nếu <điều kiện> thì <việc 1> ngược lại <việc 2>)',
          'Cấu trúc tuần tự không có điều kiện',
          'Cấu trúc lặp vô hạn lần',
          'Cấu trúc khai báo hằng số'
        ],
        explanation: 'Việc lựa chọn hành động dựa theo điều kiện Đúng hoặc Sai là cấu trúc rẽ nhánh.'
      }
    ]
  },

  // --- LỚP 7: Bài 1. Thiết bị vào - ra ---
  {
    match: (s) => /thiết bị vào|thiết bị thông dụng của máy tính/i.test(s.requirement + ' ' + s.unit),
    tn: [
      {
        content: 'Cách phân loại nào sau đây chỉ đúng chức năng của Thiết bị vào (Input) và Thiết bị ra (Output) của máy tính?',
        options: [
          'Thiết bị vào (bàn phím, chuột, micro, máy quét) dùng để tiếp nhận thông tin đưa vào máy tính; Thiết bị ra (màn hình, loa, máy in, máy chiếu) dùng để xuất thông tin từ máy tính ra ngoài',
          'Bàn phím và chuột là thiết bị ra; máy in và loa là thiết bị vào',
          'Tất cả các thiết bị ngoại vi đều chỉ dùng để lưu trữ điện năng',
          'Màn hình thông thường (không cảm ứng) là thiết bị vào duy nhất của máy tính'
        ],
        explanation: 'Thiết bị vào thu nhận dữ liệu đưa vào máy; thiết bị ra truyền thông tin đã xử lí từ máy ra cho con người.'
      },
      {
        content: 'Thao tác nào sau đây là KHÔNG ĐÚNG CÁCH và có thể gây hỏng thiết bị hoặc lỗi hệ thống máy tính?',
        options: [
          'Rút trực tiếp phích cắm điện nguồn khi máy tính đang hoạt động thay vì chọn lệnh Shut down trong hệ điều hành',
          'Đặt máy tính ở nơi khô ráo, thoáng mát, tránh làm đổ nước lên bàn phím',
          'Chọn lệnh Eject (ngắt kết nối an toàn) trước khi rút thẻ nhớ USB ra khỏi máy tính',
          'Dùng khăn mềm khô, sạch để vệ sinh bụi bẩn trên màn hình khi đã tắt máy'
        ],
        explanation: 'Rút nguồn đột ngột khi máy đang chạy dễ làm hỏng ổ cứng, lỗi hệ điều hành và mất dữ liệu đang làm việc.'
      }
    ]
  },
  // --- LỚP 7: Bài 2. Phần mềm máy tính ---
  {
    match: (s) => /hệ điều hành|phần mềm ứng dụng|phần mở rộng của tên tệp/i.test(s.requirement + ' ' + s.unit),
    tn: [
      {
        content: 'Sự khác biệt cơ bản giữa Hệ điều hành và Phần mềm ứng dụng là gì?',
        options: [
          'Hệ điều hành (Windows, macOS, Linux, Android...) quản lí phần cứng và cung cấp môi trường chạy các phần mềm khác; còn Phần mềm ứng dụng (Word, Excel, Chrome...) giúp người dùng thực hiện các công việc cụ thể',
          'Máy tính không cần cài Hệ điều hành mà chỉ cần cài Phần mềm ứng dụng là hoạt động được',
          'Microsoft Word và Google Chrome là Hệ điều hành; Windows 11 là Phần mềm ứng dụng',
          'Hệ điều hành chỉ dùng để gõ văn bản, không quản lí thiết bị phần cứng'
        ],
        explanation: 'Hệ điều hành là phần mềm hệ thống bắt buộc phải có để quản lí thiết bị và chạy phần mềm ứng dụng.'
      },
      {
        content: 'Phần mở rộng (đuôi tệp) đứng sau dấu chấm cuối cùng trong tên tệp (ví dụ: `.docx`, `.xlsx`, `.jpg`, `.mp3`, `.exe`) có ý nghĩa gì?',
        options: [
          'Cho hệ điều hành và người dùng biết tệp đó thuộc loại dữ liệu gì và dùng phần mềm ứng dụng nào để mở tệp',
          'Cho biết ngày giờ chính xác tệp đó được tạo ra',
          'Cho biết họ tên của tác giả đã soạn thảo tệp đó',
          'Chỉ dùng để trang trí cho tên tệp dài hơn'
        ],
        explanation: 'Phần mở rộng cho biết kiểu tệp (`.docx` là văn bản Word, `.xlsx` là bảng tính Excel, `.jpg`/`.png` là hình ảnh, `.exe` là chương trình chạy...).'
      }
    ]
  },
  // --- LỚP 7: Bài 3. Quản lí dữ liệu trong máy tính ---
  {
    match: (s) => /tệp và thư mục|biện pháp bảo vệ dữ liệu|sao lưu, phòng chống virus/i.test(s.requirement + ' ' + s.unit),
    tn: [
      {
        content: 'Khi thao tác quản lí tệp và thư mục trong máy tính, khẳng định nào sau đây là ĐÚNG?',
        options: [
          'Nên đặt tên tệp/thư mục ngắn gọn, gợi nhớ nội dung và phân loại vào cây thư mục khoa học; không tự ý xóa hoặc đổi tên các tệp chương trình trong thư mục hệ thống',
          'Có thể xóa toàn bộ các tệp có đuôi .exe và .dll trong ổ đĩa cài Windows để máy chạy nhanh hơn',
          'Hai tệp nằm trong cùng một thư mục có thể đặt trùng cả phần tên và phần mở rộng giống hệt nhau',
          'Thư mục chỉ chứa được tệp chứ không thể chứa thư mục con bên trong'
        ],
        explanation: 'Tệp chương trình cũng là dữ liệu quan trọng; xóa/đổi tên tệp hệ thống sẽ làm phần mềm hoặc hệ điều hành bị lỗi.'
      },
      {
        content: 'Biện pháp nào sau đây giúp bảo vệ dữ liệu trong máy tính an toàn trước nguy cơ hỏng ổ cứng hoặc nhiễm virus?',
        options: [
          'Sao lưu (Backup) dữ liệu quan trọng định kì ra ổ đĩa ngoài hoặc đám mây (Google Drive, OneDrive) và sử dụng phần mềm diệt virus thường xuyên cập nhật',
          'Lưu tất cả tài liệu quan trọng duy nhất ở ngoài màn hình nền (Desktop) và tắt tường lửa bảo mật',
          'Mở tất cả các tệp lạ tải từ Internet mà không kiểm tra',
          'Không bao giờ tắt máy tính trong suốt cả năm'
        ],
        explanation: 'Sao lưu định kì sang thiết bị/đám mây khác kết hợp phần mềm phòng chống virus là biện pháp bảo vệ dữ liệu hiệu quả nhất.'
      }
    ]
  },
  // --- LỚP 7: Bài 4 & 5. Mạng xã hội & Ứng xử trên mạng ---
  {
    match: (s) => /mạng xã hội|ứng xử trên mạng|nghiện internet|bắt nạt trên mạng/i.test(s.requirement + ' ' + s.unit),
    tn: [
      {
        content: 'Website hoặc ứng dụng nào sau đây là MẠNG XÃ HỘI giúp kết nối, giao lưu và chia sẻ thông tin giữa các thành viên?',
        options: [
          'Facebook, Zalo, YouTube, Instagram',
          'Microsoft Excel, WordPad, Paint',
          'Unikey, Windows Calculator',
          'Control Panel, Task Manager'
        ],
        explanation: 'Facebook, Zalo, Instagram... là các mạng xã hội trực tuyến kết nối cộng đồng.'
      },
      {
        content: 'Khi gặp thông tin xấu hoặc bị kẻ xấu đe dọa, bắt nạt trên mạng (Cyberbullying), cách ứng xử nào sau đây là HỢP LÍ và AN TOÀN nhất đối với học sinh?',
        options: [
          'Không trả lời đôi co bằng lời lẽ thô tục, lưu lại bằng chứng, chặn tài khoản đó và báo ngay cho cha mẹ, thầy cô giáo để được tư vấn, bảo vệ',
          'Giấu kín một mình, không dám nói với người lớn và làm theo mọi yêu cầu của kẻ lạ trên mạng',
          'Rủ bạn bè lập nhiều tài khoản giả để chửi bới và tung tin đồn trả đũa',
          'Cung cấp địa chỉ nhà và mật khẩu tài khoản cho người đang đe dọa mình'
        ],
        explanation: 'Khi bị bắt nạt trên mạng, học sinh cần bình tĩnh chặn tương tác và chia sẻ ngay với cha mẹ, thầy cô để được giúp đỡ.'
      }
    ]
  },
  // --- LỚP 7: Bài 6, 7, 8, 9, 10. Bảng tính điện tử cơ bản ---
  {
    match: (s) => /phần mềm bảng tính|tính toán tự động|max, min, sum, average, count|trình bày bảng tính|hoàn thiện bảng tính/i.test(s.requirement + ' ' + s.unit),
    tn: [
      {
        content: 'Ưu điểm nổi bật của việc sử dụng địa chỉ ô tính trong công thức (ví dụ `=A1+B1`) thay vì nhập số cụ thể (ví dụ `=5+10`) trên trang tính Excel là gì?',
        options: [
          'Khi giá trị dữ liệu trong các ô A1 hoặc B1 thay đổi, phần mềm bảng tính sẽ TỰ ĐỘNG cập nhật lại kết quả mà không cần gõ lại công thức',
          'Làm cho phông chữ của ô kết quả tự động phóng to gấp đôi',
          'Giúp bảng tính không cần lưu tệp vẫn giữ nguyên dữ liệu khi mất điện',
          'Không có sự khác biệt nào giữa hai cách nhập'
        ],
        explanation: 'Dùng địa chỉ ô trong công thức giúp bảng tính thực hiện tính toán tự động khi dữ liệu nguồn thay đổi.'
      },
      {
        content: 'Trong phần mềm bảng tính Excel, nhóm hàm cơ bản nào dưới đây được giải thích ĐÚNG công dụng?',
        options: [
          'SUM: tính tổng; AVERAGE: tính trung bình cộng; MAX: tìm giá trị lớn nhất; MIN: tìm giá trị nhỏ nhất; COUNT: đếm số ô chứa dữ liệu số',
          'SUM: tìm số lớn nhất; MAX: tính tổng; MIN: tính trung bình cộng; COUNT: xóa dữ liệu',
          'AVERAGE: tính tổng các ô; COUNT: nối các chuỗi văn bản',
          'MAX: tìm giá trị nhỏ nhất; MIN: tìm giá trị lớn nhất'
        ],
        explanation: '5 hàm thống kê cơ bản trong Excel lớp 7 là SUM, AVERAGE, MAX, MIN và COUNT.'
      },
      {
        content: 'Khi một ô tính trong Excel hiển thị dãy kí hiệu `####`, nguyên nhân và cách khắc phục là gì?',
        options: [
          'Độ rộng của cột quá hẹp không đủ hiển thị hết con số trong ô; cần kéo rộng độ rộng của cột đó ra',
          'Máy tính bị nhiễm virus nặng; cần cài lại hệ điều hành',
          'Bàn phím bị kẹt phím thăng (#); cần thay bàn phím mới',
          'Tệp bảng tính đã bị xóa khỏi ổ đĩa cứng'
        ],
        explanation: 'Lỗi #### xuất hiện khi cột quá hẹp so với độ dài dữ liệu số/ngày tháng; chỉ cần mở rộng độ rộng cột.'
      }
    ]
  },
  // --- LỚP 7 & 8: Bài trình chiếu (PowerPoint) ---
  {
    match: (s) => /bài trình chiếu|trang chiếu|trang trình chiếu|bản mẫu/i.test(s.requirement + ' ' + s.unit),
    tn: [
      {
        content: 'Nguyên tắc nào sau đây giúp tạo một bài trình chiếu (Slide) khoa học, thẩm mĩ và truyền tải thông tin hiệu quả?',
        options: [
          'Nội dung mỗi trang chiếu cô đọng theo cấu trúc phân cấp, cỡ chữ đủ lớn, màu chữ tương phản rõ với màu nền, hình ảnh minh họa phù hợp và sử dụng hiệu ứng động vừa phải',
          'Chép nguyên văn toàn bộ nhiều trang sách giáo khoa chữ thật nhỏ lên một trang chiếu duy nhất',
          'Dùng màu chữ vàng nhạt trên nền trắng và chèn hàng chục hiệu ứng bay nhảy rối mắt cho từng chữ',
          'Không đặt tiêu đề cho các trang chiếu'
        ],
        explanation: 'Trang chiếu hiệu quả cần ngắn gọn (nêu ý chính), màu sắc hài hòa dễ đọc, hình ảnh trực quan và hiệu ứng hợp lí.'
      },
      {
        content: 'Việc sử dụng Bản mẫu (Template / Theme) có sẵn trong phần mềm trình chiếu giúp ích gì cho người soạn?',
        options: [
          'Giúp toàn bộ các trang chiếu có bố cục, màu sắc và phông chữ đồng bộ, chuyên nghiệp, tiết kiệm thời gian thiết kế',
          'Tự động thuyết trình thay cho người báo cáo mà không cần micro',
          'Không cho phép người dùng gõ thêm chữ hay chèn ảnh mới vào trang chiếu',
          'Chỉ dùng được trên máy tính không có chuột'
        ],
        explanation: 'Bản mẫu (Template) thiết lập sẵn bố cục, bảng màu và kiểu chữ thống nhất cho toàn bài trình chiếu.'
      }
    ]
  },
  // --- LỚP 7: Bài 14, 15, 16. Thuật toán tìm kiếm tuần tự, nhị phân & sắp xếp ---
  {
    match: (s) => /tìm kiếm tuần tự|tìm kiếm nhị phân|thuật toán sắp xếp|tìm kiếm sắp xếp/i.test(s.requirement + ' ' + s.unit),
    tn: [
      {
        content: 'Sự khác nhau cơ bản giữa thuật toán Tìm kiếm tuần tự và thuật toán Tìm kiếm nhị phân là gì?',
        options: [
          'Tìm kiếm tuần tự duyệt lần lượt từ đầu đến cuối trên danh sách bất kì; còn Tìm kiếm nhị phân chỉ áp dụng trên danh sách ĐÃ SẮP XẾP bằng cách liên tục chia đôi phạm vi tìm kiếm',
          'Tìm kiếm nhị phân chậm hơn tìm kiếm tuần tự và không cần danh sách phải sắp xếp trước',
          'Tìm kiếm tuần tự luôn bắt đầu từ phần tử ở chính giữa danh sách rồi nhảy ngẫu nhiên',
          'Hai thuật toán có cách thực hiện hoàn toàn giống nhau'
        ],
        explanation: 'Tìm kiếm nhị phân yêu cầu dữ liệu đã được sắp xếp theo thứ tự và thu hẹp một nửa vùng tìm kiếm sau mỗi bước.'
      },
      {
        content: 'Cho danh sách các số đã sắp xếp tăng dần: `[4, 9, 15, 22, 30, 41, 55]`. Khi dùng thuật toán Tìm kiếm nhị phân để tìm số `41`, ở bước đầu tiên thuật toán sẽ so sánh số `41` với phần tử ở giữa nào?',
        options: [
          'So sánh với số 22 (phần tử chính giữa ở vị trí thứ 4), vì 41 > 22 nên tiếp tục tìm ở nửa bên phải [30, 41, 55]',
          'So sánh với số 4 ở đầu danh sách',
          'So sánh với số 55 ở cuối danh sách',
          'Kết luận ngay là không có số 41 trong danh sách'
        ],
        explanation: 'Danh sách có 7 phần tử, phần tử giữa là vị trí 4 (giá trị 22). Vì 41 > 22 nên bỏ nửa trái, tìm ở nửa phải.'
      },
      {
        content: 'Mối liên hệ giữa bài toán Sắp xếp và bài toán Tìm kiếm trong tin học là gì?',
        options: [
          'Dữ liệu sau khi được sắp xếp theo thứ tự sẽ giúp quá trình tra cứu, tìm kiếm (như tìm kiếm nhị phân) diễn ra nhanh chóng và hiệu quả hơn rất nhiều',
          'Việc sắp xếp dữ liệu làm cho việc tìm kiếm trở nên khó khăn và mất nhiều thời gian hơn',
          'Sắp xếp và tìm kiếm hoàn toàn đối lập nhau, đã sắp xếp thì không thể tìm kiếm',
          'Sắp xếp dữ liệu chỉ làm tốn dung lượng ổ cứng mà không có tác dụng gì'
        ],
        explanation: 'Sắp xếp dữ liệu là tiền đề để áp dụng thuật toán tìm kiếm nhị phân với tốc độ vượt trội.'
      }
    ]
  },

  // --- LỚP 8: Bài 1. Lược sử công cụ tính toán ---
  {
    match: (s) => /lịch sử phát triển máy tính|lược sử công cụ tính toán/i.test(s.requirement + ' ' + s.unit),
    tn: [
      {
        content: 'Trình tự phát triển của các thế hệ máy tính điện tử từ thế hệ thứ nhất đến thế hệ thứ năm gắn liền với các linh kiện công nghệ nào sau đây?',
        options: [
          'Thế hệ 1: Đèn điện tử chân không → Thế hệ 2: Bóng bán dẫn → Thế hệ 3: Mạch tích hợp (IC) → Thế hệ 4: Vi xử lí (VLSI) → Thế hệ 5: Siêu vi mạch & Trí tuệ nhân tạo (AI)',
          'Thế hệ 1: Vi xử lí → Thế hệ 2: Mạch tích hợp → Thế hệ 3: Bóng bán dẫn → Thế hệ 4: Đèn chân không',
          'Tất cả 5 thế hệ máy tính đều chỉ sử dụng bánh răng cơ học của Pascal',
          'Thế hệ 1 dùng Trí tuệ nhân tạo; thế hệ 5 dùng bàn tính gảy'
        ],
        explanation: 'Sự tiến bộ của công nghệ điện tử (từ đèn chân không đến bóng bán dẫn, IC, vi xử lí) làm máy tính ngày càng nhỏ gọn, nhanh và thông minh.'
      },
      {
        content: 'Chiếc máy tính cơ học đầu tiên thực hiện được phép cộng và trừ (Pascaline) do nhà bác học nào chế tạo vào năm 1642?',
        options: ['Blaise Pascal', 'Charles Babbage', 'John von Neumann', 'Alan Turing'],
        explanation: 'Năm 1642, nhà bác học Pháp Blaise Pascal sáng chế ra máy tính cơ học Pascaline dùng hệ thống bánh răng.'
      }
    ]
  },
  // --- LỚP 8: Bài 2 & 3. Thông tin trong môi trường số ---
  {
    match: (s) => /thông tin số|nguồn thông tin đáng tin cậy/i.test(s.requirement + ' ' + s.unit),
    tn: [
      {
        content: 'Các đặc điểm chính của thông tin số trong môi trường kĩ thuật số hiện nay là gì?',
        options: [
          'Đa dạng (văn bản, âm thanh, hình ảnh), được thu thập và lan truyền rất nhanh, lưu trữ dung lượng khổng lồ, có tính bản quyền và có độ tin cậy rất khác nhau',
          'Chỉ có một dạng duy nhất là chữ viết và mọi thông tin trên mạng đều đúng 100%',
          'Rất khó sao chép, tốc độ truyền chậm và không ai cần quan tâm đến bản quyền',
          'Chỉ lưu trữ được trong thời gian tối đa 24 giờ rồi tự biến mất'
        ],
        explanation: 'Thông tin số rất đa dạng, dễ sao chép/lan truyền với dung lượng lớn nhưng độ tin cậy rất khác nhau nên cần biết chọn lọc.'
      },
      {
        content: 'Vì sao khi khai thác thông tin số trên Internet, chúng ta phải biết đánh giá và lựa chọn nguồn thông tin đáng tin cậy?',
        options: [
          'Vì trên Internet có nhiều thông tin chưa được kiểm chứng hoặc tin giả; chọn nguồn tin chính thống, uy tín giúp giải quyết vấn đề đúng đắn và tránh bị lừa đảo',
          'Vì các trang web đáng tin cậy giúp máy tính không tốn dung lượng pin',
          'Vì chỉ những trang mạng xã hội ẩn danh mới cung cấp số liệu khoa học chính xác',
          'Vì mọi thông tin có nhiều lượt chia sẻ đều luôn luôn đúng sự thật'
        ],
        explanation: 'Khai thác nguồn tin chính thống (cơ quan nhà nước `.gov.vn`, giáo dục `.edu.vn`, tổ chức uy tín) đảm bảo tính chính xác của quyết định.'
      }
    ]
  },
  // --- LỚP 8: Bài 5, 6, 7. Địa chỉ tương đối/tuyệt đối, Sắp xếp & Lọc, Biểu đồ ---
  {
    match: (s) => /địa chỉ tương đối và địa chỉ tuyệt đối|sao chép công thức/i.test(s.requirement + ' ' + s.unit),
    tn: [
      {
        content: 'Sự khác nhau giữa Địa chỉ tương đối (ví dụ `B3`) và Địa chỉ tuyệt đối (ví dụ `$B$3`) trong bảng tính Excel là gì?',
        options: [
          'Khi sao chép công thức sang vị trí khác, địa chỉ tương đối tự động thay đổi theo độ lệch hàng/cột, còn địa chỉ tuyệt đối (có dấu `$` trước tên cột và hàng) luôn giữ nguyên cố định',
          'Địa chỉ tương đối luôn cố định không đổi, còn địa chỉ tuyệt đối tự động thay đổi khi sao chép công thức',
          'Địa chỉ tuyệt đối không thể dùng trong phép nhân hoặc phép cộng',
          'Dấu `$` trong địa chỉ `$B$3` chỉ dùng để định dạng đơn vị tiền tệ Đô-la Mỹ'
        ],
        explanation: 'Địa chỉ tuyệt đối `$Cột$Hàng` giữ cố định ô tham chiếu khi sao chép công thức.'
      },
      {
        content: 'Tại ô `D3` có công thức `=B3*C3*$F$1`. Khi sao chép công thức từ ô `D3` xuống ô `D6` thì công thức tại ô `D6` sẽ tự động chuyển thành gì?',
        options: [
          '=B6*C6*$F$1',
          '=B6*C6*$F$4',
          '=B3*C3*$F$1',
          '=E6*F6*$F$1'
        ],
        explanation: 'Sao chép từ hàng 3 xuống hàng 6 (tăng 3 hàng): địa chỉ tương đối B3, C3 đổi thành B6, C6; địa chỉ tuyệt đối $F$1 giữ nguyên.'
      }
    ]
  },
  {
    match: (s) => /lọc và sắp xếp dữ liệu|sắp xếp và lọc/i.test(s.requirement + ' ' + s.unit),
    tn: [
      {
        content: 'Trong phần mềm bảng tính Excel, chức năng Sắp xếp (Sort) và Lọc dữ liệu (Filter) khác nhau như thế nào?',
        options: [
          'Sắp xếp (Sort) là hoán đổi vị trí các hàng theo thứ tự tăng dần/giảm dần của cột tiêu chí; còn Lọc (Filter) là chỉ hiển thị các hàng thỏa mãn điều kiện và tạm ẩn các hàng không thỏa mãn',
          'Lọc dữ liệu sẽ xóa vĩnh viễn tất cả các hàng không thỏa mãn điều kiện khỏi tệp bảng tính',
          'Sắp xếp dữ liệu làm xóa mất các hàng có điểm số thấp',
          'Hai chức năng Sort và Filter nằm ở thẻ File → Print'
        ],
        explanation: 'Sort thay đổi thứ tự hiển thị toàn bộ các hàng; Filter chỉ trích rút hiển thị các hàng thỏa điều kiện và tạm ẩn các hàng còn lại.'
      }
    ]
  },
  {
    match: (s) => /tạo biểu đồ|trình bày dữ liệu bằng biểu đồ/i.test(s.requirement + ' ' + s.unit),
    tn: [
      {
        content: 'Trong phần mềm bảng tính Excel, việc lựa chọn loại biểu đồ nào sau đây là PHÙ HỢP nhất với mục đích biểu diễn dữ liệu?',
        options: [
          'Biểu đồ cột (Column) để so sánh độ lớn giữa các mục; Biểu đồ đường (Line) để thể hiện xu hướng biến đổi theo thời gian; Biểu đồ hình quạt tròn (Pie) để biểu diễn tỉ lệ phần trăm các thành phần trong tổng thể',
          'Biểu đồ hình quạt tròn (Pie) dùng để so sánh chiều cao của 50 học sinh trong lớp theo 5 năm học',
          'Mọi bảng dữ liệu chỉ được phép vẽ một loại biểu đồ duy nhất là biểu đồ điểm',
          'Biểu đồ trong Excel không thể tự cập nhật khi số liệu trong bảng thay đổi'
        ],
        explanation: 'Mỗi dạng biểu đồ (Cột, Đường gấp khúc, Hình quạt tròn) phù hợp với một mục đích trực quan hóa dữ liệu khác nhau.'
      }
    ]
  },
  // --- LỚP 8: Bài 8a, 9a. Danh sách liệt kê, Đầu trang & Chân trang ---
  {
    match: (s) => /danh sách dạng liệt kê|co dãn hình ảnh|đầu trang và chân trang|đánh số trang/i.test(s.requirement + ' ' + s.unit),
    tn: [
      {
        content: 'Tác dụng của việc tạo Đầu trang (Header), Chân trang (Footer) và Đánh số trang (Page Number) trong văn bản nhiều trang là gì?',
        options: [
          'Giúp tự động hiển thị thông tin chung (tên tài liệu, tác giả, số thứ tự trang) thống nhất ở lề trên/lề dưới của tất cả các trang, giúp văn bản chuyên nghiệp và dễ tra cứu',
          'Làm tăng tốc độ gõ bàn phím của người soạn thảo lên gấp 5 lần',
          'Dùng để kiểm tra và xóa các từ viết sai chính tả trong văn bản',
          'Chỉ hiển thị duy nhất ở trang đầu tiên và làm ẩn nội dung các trang sau'
        ],
        explanation: 'Header, Footer và Page Number (trong thẻ Insert) giúp quản lí và trình bày tài liệu nhiều trang chuyên nghiệp, thẩm mĩ.'
      },
      {
        content: 'Khi làm việc với hình ảnh và hình đồ họa trong phần mềm soạn thảo văn bản Word, chức năng Text Wrapping (Wrap Text) dùng để làm gì?',
        options: [
          'Thiết lập cách bố trí vị trí tương đối giữa hình ảnh và phần chữ văn bản xung quanh (như Square, Tight, In Front of Text, Behind Text...)',
          'Dùng để xóa toàn bộ hình ảnh trong văn bản',
          'Dùng để chuyển đổi hình ảnh thành bảng dữ liệu Excel',
          'Dùng để cài đặt mật khẩu mở tệp văn bản'
        ],
        explanation: 'Wrap Text cho phép điều chỉnh văn bản bao quanh hình ảnh hoặc đặt ảnh nằm trên/dưới chữ linh hoạt.'
      }
    ]
  },
  // --- LỚP 8: Bài 12, 13, 14, 15. Lập trình Scratch, Biến, Kiểu dữ liệu, Gỡ lỗi ---
  {
    match: (s) => /hằng, biến, kiểu dữ liệu|gỡ lỗi|tìm lỗi và sửa được lỗi/i.test(s.requirement + ' ' + s.unit),
    tn: [
      {
        content: 'Trong lập trình, sự khác nhau giữa Hằng (Constant) và Biến (Variable) là gì?',
        options: [
          'Hằng là giá trị không thay đổi trong suốt quá trình thực hiện chương trình; còn Biến là vùng nhớ được đặt tên có giá trị có thể thay đổi khi chương trình chạy',
          'Biến có giá trị cố định không bao giờ đổi, còn Hằng thay đổi liên tục sau mỗi câu lệnh',
          'Trong môi trường lập trình Scratch không thể tạo biến để lưu điểm số hay thời gian',
          'Biến chỉ lưu được chữ cái chứ không lưu được các con số tính toán'
        ],
        explanation: 'Biến dùng để lưu trữ dữ liệu có thể thay đổi trong khi chạy chương trình; Hằng có giá trị không đổi.'
      },
      {
        content: 'Hoạt động "Gỡ lỗi" (Debugging) trong lập trình máy tính gồm các bước cơ bản nào?',
        options: [
          'Chạy thử chương trình với nhiều bộ dữ liệu kiểm thử, quan sát kết quả để phát hiện sai sót, xác định vị trí câu lệnh gây lỗi và chỉnh sửa lại cho đúng',
          'Xóa toàn bộ chương trình vừa viết rồi tắt máy tính ngay lập tức',
          'Thay thế màn hình và bàn phím mới khi chương trình tính sai kết quả',
          'Đổi màu nền sân khấu trong Scratch sang màu đen'
        ],
        explanation: 'Chạy thử và gỡ lỗi (Debug) giúp phát hiện lỗi cú pháp hoặc lỗi logic thuật toán để sửa chương trình chạy đúng.'
      }
    ]
  },

  // --- LỚP 9: Bài 1. Thế giới kĩ thuật số ---
  {
    match: (s) => /thế giới kĩ thuật số|bộ xử lí thông tin|khả năng của máy tính|tác động của công nghệ thông tin lên giáo dục/i.test(s.requirement + ' ' + s.unit),
    tn: [
      {
        content: 'Nhóm thiết bị nào dưới đây ĐỀU là các thiết bị có gắn bộ xử lí thông tin trong đời sống hiện đại?',
        options: [
          'Ti vi thông minh (Smart TV), máy giặt tự động, máy chụp cắt lớp y tế, máy rút tiền tự động ATM, robot hút bụi',
          'Bếp ga đánh lửa cơ học, quạt tay bằng nan tre, bàn là than truyền thống',
          'Bảng đen phấn trắng, thước kẻ gỗ, compa kim loại',
          'Xe đạp thường, chổi quét nhà, ghế gỗ'
        ],
        explanation: 'Các thiết bị số trong gia đình, y tế, ngân hàng, công nghiệp đều gắn bộ vi xử lí để tự động hóa hoạt động.'
      },
      {
        content: 'Những khả năng ưu việt nào của máy tính giúp nó được ứng dụng rộng rãi trong khoa học kĩ thuật và đời sống?',
        options: [
          'Tính toán cực nhanh với độ chính xác cao, lưu trữ dung lượng dữ liệu khổng lồ, kết nối mạng toàn cầu tốc độ cao và làm việc tự động, bền bỉ liên tục',
          'Có khả năng tự nảy sinh tình cảm, sự đồng cảm và đạo đức giống hệt con người',
          'Hoạt động vĩnh viễn không cần nguồn năng lượng điện hay chương trình phần mềm',
          'Chỉ giải quyết được các phép cộng trừ số nguyên đơn giản'
        ],
        explanation: 'Sức mạnh của máy tính nằm ở tốc độ tính toán, độ chính xác, khả năng lưu trữ lớn, truyền thông nhanh và làm việc tự động.'
      },
      {
        content: 'Công nghệ thông tin mang lại tác động tích cực nào đối với lĩnh vực giáo dục và xã hội?',
        options: [
          'Mở rộng cơ hội học tập mọi lúc mọi nơi qua học liệu số, phòng thí nghiệm ảo; thúc đẩy chính phủ số, ngân hàng số và giao thương trực tuyến nhanh chóng',
          'Làm học sinh không cần đến trường và xóa bỏ hoàn toàn vai trò hướng dẫn của giáo viên',
          'Bắt buộc mọi người dân phải trở thành kĩ sư chế tạo phần cứng máy tính',
          'Làm giảm tốc độ trao đổi thông tin giữa các quốc gia'
        ],
        explanation: 'CNTT thay đổi mạnh mẽ phương thức dạy - học trực quan, cá nhân hóa và thúc đẩy chuyển đổi số toàn xã hội.'
      }
    ]
  },
  // --- LỚP 9: Bài 2 & 3. Chất lượng thông tin trong giải quyết vấn đề ---
  {
    match: (s) => /chất lượng thông tin|tính mới, tính chính xác, tính đầy đủ, tính sử dụng được/i.test(s.requirement + ' ' + s.unit),
    tn: [
      {
        content: 'Khi tìm kiếm và thu thập thông tin để giải quyết vấn đề, chất lượng thông tin được đánh giá dựa trên 4 tiêu chí cơ bản nào?',
        options: [
          'Tính chính xác, Tính mới (cập nhật), Tính đầy đủ và Tính sử dụng được',
          'Tính sặc sỡ của màu chữ, độ dài của trang web, số lượng hình ảnh và dung lượng tệp tin',
          'Tính bí mật, tính đắt tiền, tính phức tạp và tính giải trí',
          'Chỉ cần tiêu chí duy nhất là xuất hiện ở dòng đầu tiên khi tìm trên mạng xã hội'
        ],
        explanation: '4 tiêu chí đánh giá chất lượng thông tin gồm: Tính chính xác, Tính mới, Tính đầy đủ và Tính sử dụng được.'
      },
      {
        content: 'Để chuẩn bị hồ sơ thi tuyển sinh vào lớp 10 năm học 2026-2027, bạn Minh lại tải nhầm văn bản quy chế tuyển sinh từ năm 2019 đã hết hiệu lực. Thông tin Minh thu thập bị vi phạm tiêu chí nào?',
        options: [
          'Vi phạm Tính mới (thông tin đã lỗi thời, không còn cập nhật với thời điểm hiện tại)',
          'Vi phạm khả năng kết nối mạng không dây',
          'Vi phạm dung lượng bộ nhớ RAM của máy tính',
          'Không vi phạm tiêu chí nào cả'
        ],
        explanation: 'Thông tin từ năm 2019 đã cũ, không còn phản ánh quy định hiện hành nên vi phạm Tính mới.'
      },
      {
        content: 'Một học sinh lớp 9 tìm tài liệu ôn tập môn Tin học nhưng chỉ tải được một trang web viết hoàn toàn bằng tiếng Tây Ban Nha chuyên ngành mà em không thể đọc hiểu được. Thông tin đó thiếu tiêu chí nào đối với học sinh này?',
        options: [
          'Thiếu Tính sử dụng được (không phù hợp với trình độ ngôn ngữ và khả năng khai thác của người dùng)',
          'Thiếu dung lượng ổ đĩa cứng lưu trữ',
          'Thiếu phần mềm trình duyệt web',
          'Thiếu bàn phím gõ tiếng Việt'
        ],
        explanation: 'Thông tin dù đúng nhưng người dùng không thể đọc hiểu hoặc khai thác được cho mục đích của mình thì không đảm bảo Tính sử dụng được.'
      }
    ]
  },
  // --- LỚP 9: Bài 4. Một số vấn đề pháp lí về sử dụng dịch vụ Internet ---
  {
    match: (s) => /vấn đề pháp lí|tác động tiêu cực của công nghệ|luật công nghệ thông tin|vi phạm pháp luật, trái đạo đức/i.test(s.requirement + ' ' + s.unit),
    tn: [
      {
        content: 'Đâu là những tác động tiêu cực tiềm ẩn nếu lạm dụng hoặc sử dụng công nghệ kĩ thuật số không đúng cách?',
        options: [
          'Nghiện Internet/trò chơi trực tuyến, giảm giao tiếp thực tế, nguy cơ bị lộ dữ liệu cá nhân, bị lừa đảo mạng và phát sinh rác thải điện tử gây ô nhiễm môi trường',
          'Làm cho tốc độ tính toán của máy tính bị giảm đi một nửa sau mỗi ngày',
          'Làm các thiết bị điện gia dụng tự động ngừng hoạt động',
          'Công nghệ kĩ thuật số chỉ có tác động tích cực, hoàn toàn không có bất kì tác động tiêu cực nào'
        ],
        explanation: 'Sử dụng thiếu kiểm soát gây ảnh hưởng sức khỏe, tâm lí, an toàn thông tin cá nhân và môi trường.'
      },
      {
        content: 'Theo quy định của Luật Công nghệ thông tin và Luật An ninh mạng Việt Nam, hành vi nào sau đây là hành vi VI PHẠM PHÁP LUẬT trong môi trường số?',
        options: [
          'Tung tin giả, thông tin sai sự thật gây hoang mang dư luận; xâm nhập trái phép tài khoản người khác; sao chép và phát tán phần mềm lậu vi phạm bản quyền',
          'Tìm kiếm tài liệu học tập trên cổng thông tin điện tử của Bộ Giáo dục và Đào tạo',
          'Gửi thư điện tử nộp bài tập về nhà cho giáo viên bộ môn',
          'Xin phép tác giả và ghi rõ nguồn trích dẫn khi sử dụng hình ảnh trong bài thuyết trình'
        ],
        explanation: 'Tung tin giả, xâm phạm quyền riêng tư/tài khoản, vi phạm sở hữu trí tuệ và phát tán mã độc là các hành vi bị pháp luật nghiêm cấm.'
      }
    ]
  },
  // --- LỚP 9: Bài 5 & 6. Phần mềm mô phỏng ---
  {
    match: (s) => /phần mềm mô phỏng/i.test(s.requirement + ' ' + s.unit),
    tn: [
      {
        content: 'Phần mềm mô phỏng (như PhET Interactive Simulations, GeoGebra, Crocodile Physics/Chemistry...) giúp ích gì cho con người trong học tập và nghiên cứu?',
        options: [
          'Tái hiện trực quan các hiện tượng tự nhiên, thí nghiệm khoa học trên máy tính giúp người học dễ dàng thay đổi thông số, quan sát kết quả an toàn, tiết kiệm chi phí và không sợ rủi ro cháy nổ',
          'Chỉ dùng để soạn thảo công văn hành chính và in tài liệu ra giấy',
          'Dùng để tăng dung lượng ổ cứng và làm mát bộ vi xử lí CPU',
          'Thay thế hoàn toàn trình duyệt web và hệ điều hành Windows'
        ],
        explanation: 'Phần mềm mô phỏng giúp khám phá tri thức thông qua việc tương tác trực quan, thử nghiệm an toàn các tình huống khó thực hiện ngoài đời thực.'
      },
      {
        content: 'Trong thí nghiệm ảo mô phỏng pha trộn màu sắc hoặc đo mạch điện trên phần mềm PhET, ưu điểm lớn nhất khi học sinh thực hành trên máy tính là gì?',
        options: [
          'Có thể lặp đi lặp lại thí nghiệm nhiều lần với các giá trị biến đổi khác nhau, quan sát ngay hiện tượng (như dòng electron chạy, chập mạch) mà không làm hỏng thiết bị thật',
          'Không cần đọc yêu cầu bài học vẫn tự động có điểm 10',
          'Máy tính sẽ tự động biến thành các linh kiện dây đồng và bóng đèn thật',
          'Chỉ xem được hình ảnh tĩnh chứ không thể điều chỉnh bất kì thanh trượt thông số nào'
        ],
        explanation: 'Khai thác phần mềm mô phỏng cho phép học sinh chủ động thay đổi tham số đầu vào để rút ra quy luật khoa học một cách trực quan.'
      }
    ]
  },
  // --- LỚP 9: Bài 7 & 8. Trình bày thông tin trong trao đổi và hợp tác ---
  {
    match: (s) => /trao đổi và hợp tác|đính kèm văn bản, ảnh, video/i.test(s.requirement + ' ' + s.unit),
    tn: [
      {
        content: 'Khi sử dụng phần mềm sơ đồ tư duy trong trao đổi và hợp tác nhóm, việc đính kèm thêm tệp văn bản, hình ảnh, video hoặc trang bảng tính vào các nhánh của sơ đồ có tác dụng gì?',
        options: [
          'Giúp sơ đồ tư duy vừa giữ được cấu trúc tổng thể ngắn gọn, vừa cung cấp đầy đủ dữ liệu chi tiết, minh chứng trực quan khi bấm vào liên kết đính kèm',
          'Làm cho các nhánh của sơ đồ tư duy bị khóa lại không thể mở ra xem được',
          'Biến phần mềm sơ đồ tư duy thành phần mềm diệt virus',
          'Xóa bỏ toàn bộ các từ khóa chính trên sơ đồ'
        ],
        explanation: 'Đính kèm đa phương tiện/tệp dữ liệu giúp kết hợp ưu điểm khái quát của sơ đồ tư duy với thông tin chi tiết của văn bản, bảng tính, video.'
      }
    ]
  },
  // --- LỚP 9: Bài 9a. Công cụ xác thực dữ liệu (Data Validation) ---
  {
    match: (s) => /xác thực dữ liệu|data validation/i.test(s.requirement + ' ' + s.unit),
    tn: [
      {
        content: 'Công cụ Xác thực dữ liệu (Data Validation) trong phần mềm bảng tính Excel có chức năng chính là gì?',
        options: [
          'Kiểm soát và giới hạn kiểu dữ liệu hoặc phạm vi giá trị được phép nhập vào ô tính (ví dụ: chọn từ danh sách thả xuống List, hoặc chỉ cho nhập số nguyên dương), giúp hạn chế tối đa lỗi nhập sai dữ liệu',
          'Tự động vẽ biểu đồ hình cột cho toàn bộ trang tính',
          'Dùng để sắp xếp bảng dữ liệu theo thứ tự bảng chữ cái từ A đến Z',
          'Dùng để chèn đầu trang và chân trang khi in bảng tính'
        ],
        explanation: 'Data Validation (trong thẻ Data) giúp quy định điều kiện dữ liệu hợp lệ khi nhập vào ô tính và hiển thị thông báo nhắc nhở/báo lỗi.'
      },
      {
        content: 'Trong bảng tính Quản lí chi tiêu gia đình, để ô "Khoản chi" chỉ cho phép người dùng chọn từ danh sách cố định (Ăn uống, Điện nước, Học tập, Y tế) dưới dạng hộp danh sách thả xuống (Combo box), trong hộp thoại Data Validation em chọn mục Allow là gì?',
        options: [
          'Chọn Allow: List (Danh sách) và nhập nguồn danh sách vào ô Source',
          'Chọn Allow: Whole number (Số nguyên)',
          'Chọn Allow: Date (Ngày tháng)',
          'Chọn Allow: Text length (Độ dài văn bản)'
        ],
        explanation: 'Chế độ Allow: List trong Data Validation tạo danh sách thả xuống giúp nhập dữ liệu nhanh và thống nhất.'
      }
    ]
  },
  // --- LỚP 9: Bài 10a. Sử dụng hàm COUNTIF() ---
  {
    match: (s) => /countif/i.test(s.requirement + ' ' + s.unit),
    tn: [
      {
        content: 'Cú pháp và công dụng ĐÚNG của hàm `COUNTIF` trong phần mềm bảng tính Excel là gì?',
        options: [
          '`=COUNTIF(range, criteria)` — Dùng để đếm số ô tính trong vùng dữ liệu `range` thỏa mãn điều kiện `criteria` cho trước',
          '`=COUNTIF(range, criteria, sum_range)` — Dùng để tính tổng các giá trị số trong vùng dữ liệu',
          '`=COUNTIF(number1, number2)` — Dùng để tìm giá trị trung bình cộng của các ô tính',
          '`=COUNTIF(logical_test, value_if_true)` — Dùng để kiểm tra điều kiện rẽ nhánh'
        ],
        explanation: 'COUNTIF(range, criteria) là hàm đếm số ô thỏa mãn điều kiện, với range là vùng cần đếm và criteria là điều kiện đếm.'
      },
      {
        content: 'Trong bảng quản lí chi tiêu, cột B (từ `B3:B30`) lưu tên các khoản chi. Để đếm xem trong tháng gia đình đã chi cho khoản `"Ăn uống"` bao nhiêu lần, công thức nào sau đây là ĐÚNG?',
        options: [
          '=COUNTIF(B3:B30, "Ăn uống")',
          '=SUM(B3:B30, "Ăn uống")',
          '=COUNT(B3:B30)',
          '=AVERAGE(B3:B30, "Ăn uống")'
        ],
        explanation: 'Vùng kiểm tra là B3:B30 và điều kiện đếm là chuỗi "Ăn uống" đặt trong dấu ngoặc kép.'
      }
    ]
  },
  // --- LỚP 9: Bài 11a. Sử dụng hàm SUMIF() ---
  {
    match: (s) => /sumif/i.test(s.requirement + ' ' + s.unit),
    tn: [
      {
        content: 'Cú pháp chuẩn `=SUMIF(range, criteria, [sum_range])` trong phần mềm bảng tính Excel dùng để làm gì?',
        options: [
          'Tính tổng các giá trị trong vùng `sum_range` tương ứng với những ô trong vùng `range` thỏa mãn điều kiện `criteria`',
          'Đếm số lượng ô chứa văn bản trong vùng `range`',
          'Tìm giá trị lớn nhất trong vùng `sum_range` không cần điều kiện',
          'Xóa các ô có giá trị nhỏ hơn 0 trong bảng tính'
        ],
        explanation: 'SUMIF là hàm tính tổng có điều kiện: kiểm tra điều kiện criteria trên vùng range và cộng các số tương ứng ở vùng sum_range.'
      },
      {
        content: 'Trong bảng chi tiêu gia đình, cột B (`B3:B20`) chứa tên khoản chi, cột D (`D3:D20`) chứa số tiền chi. Công thức nào sau đây tính TỔNG SỐ TIỀN đã chi cho mục `"Học tập"`?',
        options: [
          '=SUMIF(B3:B20, "Học tập", D3:D20)',
          '=COUNTIF(B3:B20, "Học tập", D3:D20)',
          '=SUM(B3:B20, D3:D20)',
          '=IF(B3:B20="Học tập", D3:D20)'
        ],
        explanation: 'B3:B20 là vùng chứa tên khoản chi cần đối chiếu với "Học tập", còn D3:D20 là vùng chứa số tiền cần tính tổng.'
      }
    ]
  },
  // --- LỚP 9: Bài 12a & 13a. Sử dụng hàm IF() & Quản lí tài chính gia đình ---
  {
    match: (s) => /\bif\b|hàm điều kiện|quản lí tài chính gia đình/i.test(s.requirement + ' ' + s.unit),
    tn: [
      {
        content: 'Trong phần mềm bảng tính Excel, hàm điều kiện `=IF(logical_test, [value_if_true], [value_if_false])` hoạt động như thế nào?',
        options: [
          'Kiểm tra điều kiện `logical_test`: nếu điều kiện ĐÚNG thì trả về giá trị `value_if_true`, nếu điều kiện SAI thì trả về giá trị `value_if_false`',
          'Cộng tất cả các giá trị trong cả 3 đối số lại với nhau',
          'Đếm số ô có chứa chữ IF trong trang tính',
          'Luôn luôn trả về cả hai giá trị `value_if_true` và `value_if_false` cùng một lúc'
        ],
        explanation: 'Hàm IF kiểm tra biểu thức logic ở đối số thứ nhất để trả về giá trị tương ứng khi đúng hoặc khi sai.'
      },
      {
        content: 'Trong bảng cân đối tài chính gia đình, ô `G5` chứa tỉ lệ phần trăm Chi tiêu so với Thu nhập. Nếu quy tắc là tỉ lệ vượt quá `80%` thì cảnh báo `"Cần tiết kiệm"`, ngược lại ghi `"Hợp lí"`, công thức nào sau đây là ĐÚNG?',
        options: [
          '=IF(G5>80%, "Cần tiết kiệm", "Hợp lí")',
          '=SUMIF(G5>80%, "Cần tiết kiệm", "Hợp lí")',
          '=COUNTIF(G5, ">80%")',
          '=IF("Cần tiết kiệm", G5>80%, "Hợp lí")'
        ],
        explanation: 'Biểu thức điều kiện là G5>80%, giá trị khi đúng là "Cần tiết kiệm", giá trị khi sai là "Hợp lí".'
      }
    ]
  },
  // --- LỚP 9: Bài 14, 15, 16. Giải quyết vấn đề, Bài toán tin học, Lập chương trình ---
  {
    match: (s) => /quá trình giải quyết vấn đề|bài toán trong tin học|bài toán tin học|lập chương trình máy tính/i.test(s.requirement + ' ' + s.unit),
    tn: [
      {
        content: 'Trong tin học, khái niệm "Bài toán" và quy trình con người giao bài toán cho máy tính giải quyết được hiểu như thế nào?',
        options: [
          'Bài toán tin học là một nhiệm vụ có thể giao cho máy tính thực hiện (xác định rõ Input và Output); quy trình gồm: Xác định bài toán → Xây dựng thuật toán → Viết chương trình → Chạy thử và gỡ lỗi',
          'Bài toán tin học chỉ bao gồm các bài tập tính diện tích hình học trong môn Toán',
          'Con người chỉ cần nói bằng miệng mà không cần thuật toán hay chương trình máy tính',
          'Bước chạy thử và gỡ lỗi không có vai trò gì khi lập trình'
        ],
        explanation: 'Để máy tính giải quyết vấn đề, con người cần xác định Input/Output, mô tả giải pháp thành thuật toán rồi viết thành chương trình.'
      }
    ]
  },
  // --- LỚP 8 & 9: Tin học với nghề nghiệp & Bình đẳng giới ---
  {
    match: (s) => /nghề nghiệp|nhóm nghề|bình đẳng giới/i.test(s.requirement + ' ' + s.unit),
    tn: [
      {
        content: 'Các nhóm nghề đặc trưng trong lĩnh vực Công nghệ thông tin (như Phát triển phần mềm, Quản trị mạng và hệ thống, Quản trị cơ sở dữ liệu, An toàn thông tin) có đặc điểm chung nào?',
        options: [
          'Tạo ra các sản phẩm phần mềm, duy trì hệ thống mạng/dữ liệu vận hành an toàn, liên tục và cả nam giới lẫn nữ giới đều có đầy đủ năng lực, cơ hội thành công như nhau trong các ngành nghề này',
          'Chỉ phù hợp duy nhất với nam giới vì đòi hỏi sức khỏe cơ bắp nặng nhọc',
          'Chỉ làm công việc lắp ráp bàn ghế cho phòng máy tính',
          'Không cần học tập hay cập nhật kiến thức công nghệ mới'
        ],
        explanation: 'Lĩnh vực tin học rất đa dạng (Khoa học máy tính & Tin học ứng dụng) và hoàn toàn bình đẳng về cơ hội phát triển cho cả nam và nữ.'
      }
    ]
  }
];

function buildSmartCurriculumQuestions({ subjectName, bookSeries, standard, level, type, count }) {
  const req = String(standard.requirement || '').replace(/\.$/, '').trim();
  const unit = String(standard.unit || 'Bài học').trim();
  const lessonTitle = String(standard.lessonTitle || unit).trim();
  const topic = String(standard.topic || '').trim();
  const grade = String(standard.grade || '6').trim();

  // 1. Tìm đúng bộ câu hỏi khớp chính xác với Yêu cầu cần đạt đang chọn
  const matchedEntry = SPECIFIC_YCCD_BANK.find((entry) => entry.match(standard));
  const list = [];

  for (let i = 0; i < count; i++) {
    if (type === 'TNKQ') {
      if (matchedEntry && matchedEntry.tn && i < matchedEntry.tn.length) {
        const sample = matchedEntry.tn[i];
        const letters = ['A', 'B', 'C', 'D'];
        const targetIdx = i % 4;
        const opts = [...sample.options];
        if (targetIdx !== 0) {
          const tmp = opts[0];
          opts[0] = opts[targetIdx];
          opts[targetIdx] = tmp;
        }
        list.push({
          type: 'TNKQ',
          content: sample.content,
          options: opts,
          correctAnswer: letters[targetIdx],
          explanation: sample.explanation
        });
      } else {
        // Sinh câu hỏi tự nhiên bám sát 100% đúng câu chữ Yêu cầu cần đạt mà giáo viên đang chọn
        const dyn = buildDynamicTnForStandard({ subjectName, bookSeries, grade, topic, lessonTitle, unit, req, level, idx: i });
        list.push(dyn);
      }
    } else if (type === 'TNDS') {
      list.push(buildDynamicDsForStandard({ subjectName, bookSeries, grade, topic, lessonTitle, unit, req, level, idx: i }));
    } else {
      list.push(buildDynamicTlForStandard({ subjectName, bookSeries, grade, topic, lessonTitle, unit, req, level, idx: i }));
    }
  }
  return list;
}

/**
 * Tạo câu hỏi Trắc nghiệm 4 lựa chọn bám sát trực tiếp vào nội dung Yêu cầu cần đạt (khi cần sinh nhiều câu hoặc YCCĐ tự thêm)
 */
function buildDynamicTnForStandard({ subjectName, bookSeries, grade, topic, lessonTitle, unit, req, level, idx }) {
  const cleanReq = req.charAt(0).toLowerCase() + req.slice(1);
  const templates = [
    {
      stem: `Trong bài học "${lessonTitle}" (${subjectName} ${grade} - ${bookSeries}), nội dung nào sau đây thể hiện ĐÚNG kiến thức trọng tâm của đơn vị kiến thức "${unit}"?`,
      correct: `${req}.`,
      wrong: [
        `Chỉ thực hiện thao tác tắt nguồn máy tính mà không cần tìm hiểu quy trình của "${unit}".`,
        `Bỏ qua các quy tắc cơ bản của "${unit}" và thay thế hoàn toàn bằng thiết bị cơ học thủ công.`,
        `Sao chép dữ liệu tùy ý mà không cần kiểm tra tính chính xác hay mục đích của "${unit}".`
      ]
    },
    {
      stem: `Khi học xong nội dung "${unit}" thuộc ${lessonTitle} (${subjectName} ${grade}), học sinh cần đạt được kĩ năng/kiến thức nào dưới đây?`,
      correct: `Học sinh có khả năng ${cleanReq} một cách chính xác và áp dụng được vào bài tập thực tế.`,
      wrong: [
        `Không cần nắm vững khái niệm của "${unit}" mà chỉ cần học thuộc lòng số trang sách giáo khoa.`,
        `Tự ý xóa bỏ các tệp hệ thống trong máy tính khi thực hành bài "${lessonTitle}".`,
        `Chỉ quan sát hình minh họa mà không cần phân biệt các khái niệm cốt lõi trong bài.`
      ]
    },
    {
      stem: `Phát biểu nào sau đây là ĐÚNG khi vận dụng kiến thức "${unit}" (${lessonTitle}) vào giải quyết nhiệm vụ học tập môn ${subjectName} ${grade}?`,
      correct: `Vận dụng đúng nguyên tắc: "${req}" giúp xử lí nhiệm vụ nhanh chóng, khoa học và đúng chuẩn kiến thức.`,
      wrong: [
        `Kiến thức của "${unit}" hoàn toàn không có ứng dụng gì trong thực tế học tập và đời sống.`,
        `Mọi thao tác trong "${unit}" đều dẫn đến làm mất dữ liệu trong bộ nhớ máy tính.`,
        `Không thể sử dụng máy tính để hỗ trợ các công việc liên quan đến "${unit}".`
      ]
    }
  ];

  const tpl = templates[idx % templates.length];
  const letters = ['A', 'B', 'C', 'D'];
  const targetIdx = idx % 4;
  const opts = [tpl.correct, ...tpl.wrong];
  if (targetIdx !== 0) {
    const tmp = opts[0];
    opts[0] = opts[targetIdx];
    opts[targetIdx] = tmp;
  }

  return {
    type: 'TNKQ',
    content: tpl.stem,
    options: opts,
    correctAnswer: letters[targetIdx],
    explanation: `Câu hỏi kiểm tra trực tiếp Yêu cầu cần đạt: "${req}" thuộc bài "${lessonTitle}" (Đơn vị kiến thức: ${unit}).`
  };
}

function buildDynamicDsForStandard({ subjectName, bookSeries, grade, lessonTitle, unit, req }) {
  const cleanReq = req.charAt(0).toLowerCase() + req.slice(1);
  return {
    type: 'TNDS',
    content: `Trong giờ học bài "${lessonTitle}" (${subjectName} ${grade} - ${bookSeries}), giáo viên yêu cầu học sinh tìm hiểu đơn vị kiến thức "${unit}". Xét tính Đúng/Sai của các nhận định sau:`,
    options: [
      `Mục tiêu cần đạt của nội dung "${unit}" là giúp học sinh ${cleanReq}.`,
      `Hiểu rõ bản chất của "${unit}" giúp học sinh vận dụng giải quyết các tình huống thực hành chính xác và hiệu quả hơn.`,
      `Nội dung "${unit}" không có bất kì mối liên hệ nào với bài "${lessonTitle}" trong chương trình ${subjectName} ${grade}.`,
      `Học sinh có thể lấy được ví dụ thực tế gắn với đời sống để minh họa cho yêu cầu: "${req}".`
    ],
    correctAnswer: 'Đ,Đ,S,Đ',
    explanation: `Ý a, b, d Đúng theo chuẩn Yêu cầu cần đạt bài "${lessonTitle}"; ý c Sai vì "${unit}" là nội dung trọng tâm của bài học.`
  };
}

function buildDynamicTlForStandard({ subjectName, bookSeries, grade, lessonTitle, unit, req }) {
  return {
    type: 'TL',
    content: `Dựa vào kiến thức bài "${lessonTitle}" — phần "${unit}" (SGK ${subjectName} ${grade} - ${bookSeries}), em hãy trình bày nội dung giải quyết yêu cầu sau: "${req}" và nêu ít nhất 01 ví dụ cụ thể để minh họa.`,
    options: [],
    correctAnswer: `- Trình bày đúng kiến thức cốt lõi của "${unit}" (${lessonTitle}) đáp ứng yêu cầu: ${req}.\n- Nêu được ít nhất 01 ví dụ thực tế rõ ràng, chính xác trong học tập hoặc đời sống gắn với nội dung trên.`,
    explanation: 'Hướng dẫn chấm: Trình bày đúng nội dung lí thuyết theo YCCĐ (0,5 điểm); nêu được ví dụ minh họa phù hợp và giải thích hợp lí (0,5 điểm).'
  };
}
