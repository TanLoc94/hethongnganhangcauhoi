/**
 * Data Access Layer (Dual-mode: Google Apps Script Backend + LocalStorage Fallback)
 * Hỗ trợ đa môn học (Subjects) & đa năm học (SchoolYears)
 */
import {
  INITIAL_USERS,
  INITIAL_SCHOOL_YEARS,
  INITIAL_SUBJECTS,
  buildSeedLessons,
  buildSeedStandards,
  buildSeedQuestions
} from './seedData.js';

const STORAGE_KEYS = {
  CONFIG: 'nhch_config_v2',
  SESSION: 'nhch_session_v3',
  DB: 'nhch_local_db_v3'
};

export function detectProviderFromKey(apiKey = '', fallbackProvider = 'gemini') {
  const k = String(apiKey || '').trim();
  if (!k) return fallbackProvider;
  if (k.startsWith('gsk_')) return 'groq';
  if (k.startsWith('sk-or-')) return 'openrouter';
  if (k.startsWith('AIza')) return 'gemini';
  if (k.startsWith('sk-')) return 'openai_compat';
  return fallbackProvider;
}

export const AI_PROVIDERS = {
  free_builtin: {
    id: 'free_builtin',
    name: '🌟 AI Miễn phí Tích hợp sẵn (Không cần API Key)',
    defaultBaseUrl: 'https://text.pollinations.ai/openai',
    keyUrl: 'https://pollinations.ai',
    models: [
      'openai-fast',
      'openai',
      'mistral'
    ]
  },
  groq: {
    id: 'groq',
    name: '⚡ Groq – MIỄN PHÍ, siêu nhanh (Key bắt đầu bằng gsk_)',
    defaultBaseUrl: 'https://api.groq.com/openai/v1/chat/completions',
    keyUrl: 'https://console.groq.com/keys',
    models: [
      'llama-3.3-70b-versatile',
      'llama-3.1-8b-instant',
      'openai/gpt-oss-20b',
      'qwen/qwen3-32b'
    ]
  },
  openrouter: {
    id: 'openrouter',
    name: '🌐 OpenRouter – MIỄN PHÍ (Key bắt đầu bằng sk-or-)',
    defaultBaseUrl: 'https://openrouter.ai/api/v1/chat/completions',
    keyUrl: 'https://openrouter.ai/keys',
    models: [
      'openrouter/free',
      'google/gemma-3-27b-it:free',
      'deepseek/deepseek-chat-v3-0324:free',
      'qwen/qwen-2.5-72b-instruct:free'
    ]
  },
  gemini: {
    id: 'gemini',
    name: '✨ Google Gemini – MIỄN PHÍ (Key bắt đầu bằng AIza)',
    defaultBaseUrl: 'https://generativelanguage.googleapis.com/v1beta/models',
    keyUrl: 'https://aistudio.google.com/apikey',
    models: [
      'gemini-2.0-flash',
      'gemini-2.0-flash-lite',
      'gemini-2.5-flash',
      'gemini-2.5-flash-lite',
      'gemini-1.5-flash'
    ]
  },
  openai_compat: {
    id: 'openai_compat',
    name: '🤖 OpenAI / DeepSeek / Custom URL (thường trả phí)',
    defaultBaseUrl: 'https://api.openai.com/v1/chat/completions',
    keyUrl: 'https://platform.openai.com/api-keys',
    models: [
      'gpt-4o-mini',
      'deepseek-chat'
    ]
  }
};

export const DEFAULT_GEMINI_MODELS = [
  { id: 'openai', label: 'AI Miễn phí Tích hợp sẵn (Không cần Key)' },
  { id: 'openrouter/free', label: 'OpenRouter: Tự động chọn Model Free đang mở' },
  { id: 'llama-3.3-70b-versatile', label: 'Groq: llama-3.3-70b-versatile' },
  { id: 'llama-3.1-8b-instant', label: 'Groq: llama-3.1-8b-instant' },
  { id: 'gemini-2.0-flash', label: 'Gemini: gemini-2.0-flash' },
  { id: 'gemini-2.5-flash', label: 'Gemini: gemini-2.5-flash' }
];

function createDefaultProfiles(legacyKey = '') {
  const detected = detectProviderFromKey(legacyKey, 'gemini');
  return [
    { id: 'prof_free_1', name: '🌟 AI Miễn phí Tích hợp sẵn (Không cần API Key)', provider: 'free_builtin', model: 'openai-fast', apiKey: 'FREE_NO_KEY', baseUrl: '' },
    { id: 'prof_groq_1', name: '⚡ Groq – Siêu nhanh ~1s (cần key gsk_...)', provider: 'groq', model: 'llama-3.3-70b-versatile', apiKey: detected === 'groq' ? legacyKey : '', baseUrl: '' },
    { id: 'prof_or_1', name: '🌐 OpenRouter – Tự động chọn Model Free (cần key sk-or-...)', provider: 'openrouter', model: 'openrouter/free', apiKey: detected === 'openrouter' ? legacyKey : '', baseUrl: '' },
    { id: 'prof_gemini_1', name: '✨ Google Gemini (cần key AIza...)', provider: 'gemini', model: 'gemini-2.0-flash', apiKey: detected === 'gemini' ? legacyKey : '', baseUrl: '' }
  ];
}

export function getConfig() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.CONFIG);
    const cfg = raw ? JSON.parse(raw) : { gasUrl: '', geminiKey: '', geminiModel: 'gemini-2.5-flash-lite' };

    // Tự động nhận URL Google Apps Script từ query param ?gas=... (tiện chia sẻ link cho giáo viên)
    if (typeof window !== 'undefined' && window.location && window.location.search) {
      const params = new URLSearchParams(window.location.search);
      const gasParam = params.get('gas');
      if (gasParam && gasParam.startsWith('https://script.google.com/')) {
        cfg.gasUrl = gasParam.trim();
        localStorage.setItem(STORAGE_KEYS.CONFIG, JSON.stringify(cfg));
      }
    }

    if (!Array.isArray(cfg.geminiProfiles) || cfg.geminiProfiles.length === 0) {
      cfg.geminiProfiles = createDefaultProfiles(cfg.geminiKey || '');
      cfg.activeProfileId = cfg.geminiProfiles[0].id;
    } else {
      // Đảm bảo luôn có cấu hình AI Miễn phí tích hợp sẵn (Không cần API Key)
      if (!cfg.geminiProfiles.some((p) => p.provider === 'free_builtin')) {
        cfg.geminiProfiles.unshift({
          id: 'prof_free_1',
          name: '🌟 AI Miễn phí Tích hợp sẵn (Không cần API Key)',
          provider: 'free_builtin',
          model: 'openai-fast',
          apiKey: 'FREE_NO_KEY',
          baseUrl: ''
        });
      }
      // Tự động sửa các cấu hình bị dán nhầm loại Key với Provider hoặc dùng slug free cũ đã ngừng hỗ trợ
      cfg.geminiProfiles = cfg.geminiProfiles.map((p) => {
        if (p.provider === 'free_builtin') {
          const m = (p.model || '').trim();
          return { ...p, apiKey: 'FREE_NO_KEY', model: (!m || m === 'llama' || m === 'openai') ? 'openai-fast' : m };
        }
        const rawKey = (p.apiKey || '').trim();
        const trueProvider = rawKey ? detectProviderFromKey(rawKey, p.provider || 'gemini') : (p.provider || 'gemini');
        let fixedModel = (p.model || '').trim();
        if (trueProvider === 'openrouter' && (!fixedModel || fixedModel === 'meta-llama/llama-3.3-70b-instruct:free' || /^llama-3\.[13]/i.test(fixedModel))) {
          fixedModel = 'openrouter/free';
        } else if (trueProvider === 'gemini' && !/^gemini/i.test(fixedModel)) {
          fixedModel = 'gemini-2.0-flash';
        } else if (trueProvider === 'groq' && (/^gemini/i.test(fixedModel) || fixedModel.includes(':free'))) {
          fixedModel = 'llama-3.3-70b-versatile';
        }
        return { ...p, provider: trueProvider, model: fixedModel };
      });
    }
    if (!cfg.activeProfileId || !cfg.geminiProfiles.some((p) => p.id === cfg.activeProfileId)) {
      cfg.activeProfileId = cfg.geminiProfiles[0].id;
    }
    if (cfg.autoFallback === undefined) {
      cfg.autoFallback = true;
    }

    // Đồng bộ active profile ra geminiKey & geminiModel để tương thích
    const active = cfg.geminiProfiles.find((p) => p.id === cfg.activeProfileId) || cfg.geminiProfiles[0];
    cfg.geminiKey = active.apiKey || cfg.geminiKey || '';
    cfg.geminiModel = active.model || 'gemini-2.5-flash-lite';
    return cfg;
  } catch {
    const profiles = createDefaultProfiles('');
    return {
      gasUrl: '',
      geminiKey: '',
      geminiModel: 'gemini-2.5-flash-lite',
      activeProfileId: profiles[0].id,
      autoFallback: true,
      geminiProfiles: profiles
    };
  }
}

/**
 * Trả về danh sách các cấu hình Gemini có API Key theo thứ tự ưu tiên:
 * Cấu hình đang chọn (hoặc overrideProfileId) đứng đầu, theo sau là các cấu hình dự phòng (nếu bật autoFallback)
 */
export function getOrderedGeminiProfiles(overrideProfileId = '') {
  const cfg = getConfig();
  const targetId = overrideProfileId || cfg.activeProfileId;
  const profiles = (cfg.geminiProfiles || []).map((p) => {
    if (p.provider === 'free_builtin') {
      return {
        ...p,
        provider: 'free_builtin',
        baseUrl: 'https://text.pollinations.ai/openai',
        apiKey: 'FREE_NO_KEY',
        model: (!p.model || p.model === 'llama' || p.model === 'openai') ? 'openai-fast' : p.model.trim()
      };
    }
    const rawKey = (p.apiKey || '').trim();
    const provider = rawKey
      ? detectProviderFromKey(rawKey, p.provider || 'gemini')
      : (p.provider || 'gemini');
    let model = (p.model || '').trim();
    if (provider === 'openrouter' && (!model || model === 'meta-llama/llama-3.3-70b-instruct:free' || /^llama-3\.[13]/i.test(model))) {
      model = 'openrouter/free';
    } else if (provider === 'gemini' && !/^gemini/i.test(model)) {
      model = 'gemini-2.0-flash';
    } else if (provider === 'groq' && !model) {
      model = 'llama-3.3-70b-versatile';
    }
    return {
      ...p,
      provider,
      baseUrl: (p.baseUrl || '').trim(),
      apiKey: rawKey,
      model
    };
  }).filter((p) => p.provider === 'free_builtin' || p.apiKey.length > 0);

  if (profiles.length === 0) return [];

  const primaryIdx = profiles.findIndex((p) => p.id === targetId);
  const primary = primaryIdx >= 0 ? profiles[primaryIdx] : profiles[0];
  if (!cfg.autoFallback) return [primary];

  // Ưu tiên AI MIỄN PHÍ: Groq (nhanh) → OpenRouter Free → Gemini (free tier) → AI tích hợp không cần key → trả phí (OpenAI/Custom) xếp cuối
  const FREE_RANK = { groq: 0, openrouter: 1, gemini: 2, free_builtin: 3, openai_compat: 9 };
  const rank = (p) => (FREE_RANK[p.provider] ?? 5);
  const rest = profiles
    .filter((p) => p.id !== primary.id)
    .sort((a, b) => rank(a) - rank(b));
  // Cấu hình người dùng chọn đứng đầu, trừ khi là loại trả phí thì đẩy xuống sau các AI miễn phí
  if (rank(primary) >= 9) {
    return [...rest, primary];
  }
  return [primary, ...rest];
}

export function saveConfig(cfg) {
  localStorage.setItem(STORAGE_KEYS.CONFIG, JSON.stringify(cfg));
}

export function getSession() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SESSION);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveSession(user) {
  if (user) localStorage.setItem(STORAGE_KEYS.SESSION, JSON.stringify(user));
  else localStorage.removeItem(STORAGE_KEYS.SESSION);
}

export function isGasConnected() {
  const cfg = getConfig();
  return Boolean(cfg.gasUrl && cfg.gasUrl.trim().startsWith('https://script.google.com/'));
}

function initLocalDb() {
  const raw = localStorage.getItem(STORAGE_KEYS.DB);
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.subjects)) {
        let changed = false;
        if (!Array.isArray(parsed.lessons) || parsed.lessons.length === 0) {
          parsed.lessons = [...buildSeedLessons('2025-2026'), ...buildSeedLessons('2026-2027')];
          changed = true;
        }
        // Tự động tách Đơn vị kiến thức (unit) và Tựa bài (lessonTitle) nếu DB cũ chưa tách
        const hasSeparatedLesson = (parsed.standards || []).some((s) => Boolean(s.lessonTitle));
        if (!hasSeparatedLesson) {
          const freshStds = buildSeedStandards('2026-2027');
          const freshQs = buildSeedQuestions(freshStds, '2026-2027');
          freshStds.forEach((fs) => {
            const match = parsed.standards.find((ps) => ps.id === fs.id || (ps.grade === fs.grade && ps.requirement === fs.requirement));
            if (match) {
              match.unit = fs.unit;
              match.lessonTitle = fs.lessonTitle;
            } else {
              parsed.standards.push(fs);
            }
          });
          freshQs.forEach((fq) => {
            const target = parsed.questions.find((pq) => pq.content === fq.content && pq.grade === fq.grade);
            if (!target) {
              parsed.questions.push(fq);
            } else {
              target.unit = fq.unit;
              target.lessonTitle = fq.lessonTitle;
            }
          });
          // Với các câu hỏi/YCCĐ người dùng tự tạo trước đó
          (parsed.standards || []).forEach((s) => {
            if (!s.lessonTitle) {
              s.lessonTitle = /^Bài\s+\d+/i.test(s.unit || '') ? s.unit : (s.lessonTitle || s.unit);
              s.unit = String(s.unit || '').replace(/^Bài\s+\d+[a-z]?\s*[.:-]\s*/i, '').trim() || s.unit;
            }
          });
          (parsed.questions || []).forEach((q) => {
            if (!q.lessonTitle) {
              const st = (parsed.standards || []).find((s) => s.id === q.standardId);
              q.lessonTitle = st?.lessonTitle || (/^Bài\s+\d+/i.test(q.unit || '') ? q.unit : q.unit);
              if (st?.unit) q.unit = st.unit;
            }
          });
          changed = true;
        }
        // Tự động tách các câu hỏi Đúng/Sai (TNDS) cũ dạng 4 ý thành 4 câu Đúng/Sai độc lập (mỗi ý 1 câu)
        const hasLegacyMultiDs = (parsed.questions || []).some((q) => q.type === 'TNDS' && Array.isArray(q.options) && q.options.length > 0);
        if (hasLegacyMultiDs) {
          const nextQs = [];
          (parsed.questions || []).forEach((q) => {
            if (q.type === 'TNDS' && Array.isArray(q.options) && q.options.length > 0) {
              const parts = String(q.correctAnswer || '').toUpperCase().match(/[ĐDS]/g) || [];
              const stemClean = String(q.content || '').replace(/[:.]\s*$/, '').trim();
              q.options.forEach((opt, oi) => {
                const optClean = String(opt || '').trim();
                if (!optClean) return;
                const ans = parts[oi] === 'S' ? 'S' : 'Đ';
                nextQs.push({
                  ...q,
                  id: `${q.id}_ds${oi + 1}`,
                  content: stemClean && stemClean.length <= 160 && !optClean.toLowerCase().includes(stemClean.toLowerCase().slice(0, 20))
                    ? `${optClean} (${stemClean})`
                    : optClean,
                  options: [],
                  correctAnswer: ans
                });
              });
            } else {
              nextQs.push(q);
            }
          });
          parsed.questions = nextQs;
          changed = true;
        }
        if (changed) localStorage.setItem(STORAGE_KEYS.DB, JSON.stringify(parsed));
        return parsed;
      }
    } catch {
      // reset below
    }
  }
  const les2026 = buildSeedLessons('2026-2027');
  const std2026 = buildSeedStandards('2026-2027');
  const q2026 = buildSeedQuestions(std2026, '2026-2027');

  const les2025 = buildSeedLessons('2025-2026');
  const std2025 = buildSeedStandards('2025-2026').slice(0, 18);
  const q2025 = buildSeedQuestions(std2025, '2025-2026').slice(0, 16);

  const db = {
    users: [...INITIAL_USERS],
    schoolYears: [...INITIAL_SCHOOL_YEARS],
    subjects: INITIAL_SUBJECTS.map((s) => ({ ...s, grades: [...s.grades], topics: [...s.topics] })),
    lessons: [...les2025, ...les2026],
    standards: [...std2025, ...std2026],
    questions: [...q2025, ...q2026]
  };
  localStorage.setItem(STORAGE_KEYS.DB, JSON.stringify(db));
  return db;
}

function saveLocalDb(db) {
  localStorage.setItem(STORAGE_KEYS.DB, JSON.stringify(db));
}

async function callGas(action, payload = {}) {
  const cfg = getConfig();
  const url = (cfg.gasUrl || '').trim();
  if (!url) throw new Error('Chưa cấu hình URL Google Apps Script.');

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action, payload }),
    redirect: 'follow'
  });

  if (!res.ok) throw new Error(`Lỗi kết nối Google Apps Script (HTTP ${res.status})`);
  const data = await res.json();
  if (!data.ok) throw new Error(data.error || 'Google Apps Script trả về lỗi không xác định.');
  return data;
}

export const api = {
  async pingGas(testUrl) {
    const url = (testUrl || getConfig().gasUrl || '').trim();
    if (!url) throw new Error('Vui lòng nhập URL Web App của Google Apps Script.');
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'ping', payload: {} }),
      redirect: 'follow'
    });
    const data = await res.json();
    if (!data.ok) throw new Error(data.error || 'Kết nối thất bại.');
    return data;
  },

  async login(username, password) {
    const cleanUser = String(username || '').trim();
    const cleanPass = String(password || '').trim();
    if (isGasConnected()) {
      const res = await callGas('login', { username: cleanUser, password: cleanPass });
      return res.user;
    }
    const db = initLocalDb();
    const userByName = db.users.find(
      (u) => String(u.username || '').trim().toLowerCase() === cleanUser.toLowerCase()
    );
    if (!userByName) {
      throw new Error(`Không tìm thấy tên đăng nhập "${cleanUser}" (đang ở chế độ Local Demo — nếu tài khoản được tạo trên Google Sheets, hãy bấm cấu hình URL Google Script ngay bên dưới)!`);
    }
    if (String(userByName.password || '').trim() !== cleanPass) {
      throw new Error('Mật khẩu không chính xác! Vui lòng kiểm tra lại (bấm biểu tượng con mắt để xem mật khẩu đang nhập).');
    }
    const user = userByName;
    if (user.active === false || String(user.active).toLowerCase() === 'false') {
      throw new Error('Tài khoản này đã bị khóa!');
    }
    return {
      id: user.id,
      username: user.username,
      fullName: user.fullName,
      role: user.role,
      active: true,
      subjectIds: Array.isArray(user.subjectIds) ? user.subjectIds : []
    };
  },

  async getAllData(schoolYear = '', subjectId = '') {
    if (isGasConnected()) {
      const res = await callGas('getAllData', { schoolYear, subjectId });
      const data = res.data || {};
      if (!Array.isArray(data.lessons) || data.lessons.length === 0) {
        data.lessons = buildSeedLessons(schoolYear || '2026-2027').filter(
          (l) => !subjectId || l.subjectId === subjectId
        );
      }
      return data;
    }
    const db = initLocalDb();
    let lessons = [...(db.lessons || [])];
    let standards = [...db.standards];
    let questions = [...db.questions];

    if (schoolYear) {
      lessons = lessons.filter((l) => l.schoolYear === schoolYear);
      standards = standards.filter((s) => s.schoolYear === schoolYear);
      questions = questions.filter((q) => q.schoolYear === schoolYear);
    }
    if (subjectId) {
      lessons = lessons.filter((l) => (l.subjectId || 'sub_tinhoc') === subjectId);
      standards = standards.filter((s) => (s.subjectId || 'sub_tinhoc') === subjectId);
      questions = questions.filter((q) => (q.subjectId || 'sub_tinhoc') === subjectId);
    }

    const users = db.users.map(({ password, ...rest }) => rest);
    return {
      schoolYears: [...db.schoolYears],
      subjects: [...db.subjects],
      lessons,
      standards,
      questions,
      users
    };
  },

  // --- LESSONS (TỰA BÀI HỌC RIÊNG BIỆT) ---
  async saveLesson(lesObj) {
    if (isGasConnected()) return await callGas('saveLesson', lesObj);
    const db = initLocalDb();
    if (!Array.isArray(db.lessons)) db.lessons = [];
    const id = lesObj.id || `les_${Date.now()}`;
    const record = {
      ...lesObj,
      id,
      subjectId: lesObj.subjectId || 'sub_tinhoc',
      grade: String(lesObj.grade),
      title: String(lesObj.title || '').trim(),
      updatedAt: new Date().toISOString()
    };
    const idx = db.lessons.findIndex((l) => l.id === id);
    if (idx >= 0) db.lessons[idx] = record;
    else db.lessons.push(record);
    saveLocalDb(db);
    return { ok: true, id };
  },

  async bulkSaveLessons(items) {
    if (isGasConnected()) return await callGas('bulkSaveLessons', { items });
    const db = initLocalDb();
    if (!Array.isArray(db.lessons)) db.lessons = [];
    const now = new Date().toISOString();
    items.forEach((item, idx) => {
      const exists = db.lessons.some(
        (l) => l.schoolYear === item.schoolYear &&
               (l.subjectId || 'sub_tinhoc') === (item.subjectId || 'sub_tinhoc') &&
               String(l.grade) === String(item.grade) &&
               l.title.toLowerCase() === String(item.title || '').trim().toLowerCase()
      );
      if (!exists) {
        db.lessons.push({
          ...item,
          id: item.id || `les_${Date.now()}_${idx}`,
          subjectId: item.subjectId || 'sub_tinhoc',
          grade: String(item.grade),
          title: String(item.title || '').trim(),
          updatedAt: now
        });
      }
    });
    saveLocalDb(db);
    return { ok: true, count: items.length };
  },

  async deleteLesson(id) {
    if (isGasConnected()) return await callGas('deleteLesson', { id });
    const db = initLocalDb();
    db.lessons = (db.lessons || []).filter((l) => l.id !== id);
    saveLocalDb(db);
    return { ok: true };
  },

  async bulkDeleteLessons(ids) {
    const idList = Array.isArray(ids) ? ids.map((x) => String(x).trim()).filter(Boolean) : [];
    if (idList.length === 0) return { ok: true, deletedCount: 0 };
    if (isGasConnected()) return await callGas('bulkDeleteLessons', { ids: idList });
    const db = initLocalDb();
    const idSet = new Set(idList);
    const before = (db.lessons || []).length;
    db.lessons = (db.lessons || []).filter((l) => !idSet.has(String(l.id).trim()));
    saveLocalDb(db);
    return { ok: true, deletedCount: before - db.lessons.length };
  },

  // --- SUBJECTS ---
  async saveSubject(subObj) {
    if (isGasConnected()) return await callGas('saveSubject', subObj);
    const db = initLocalDb();
    const id = subObj.id || `sub_${Date.now()}`;
    const record = {
      id,
      name: subObj.name,
      bookSeries: subObj.bookSeries || 'Kết nối tri thức',
      grades: Array.isArray(subObj.grades) && subObj.grades.length ? subObj.grades : ['6', '7', '8', '9'],
      topics: Array.isArray(subObj.topics) ? subObj.topics : [],
      createdAt: subObj.createdAt || new Date().toISOString()
    };
    const idx = db.subjects.findIndex((s) => s.id === id);
    if (idx >= 0) db.subjects[idx] = record;
    else db.subjects.push(record);
    saveLocalDb(db);
    return { ok: true, id };
  },

  async deleteSubject(id) {
    if (isGasConnected()) return await callGas('deleteSubject', { id });
    const db = initLocalDb();
    db.subjects = db.subjects.filter((s) => s.id !== id);
    saveLocalDb(db);
    return { ok: true };
  },

  // --- SCHOOL YEARS ---
  async saveSchoolYear(yearObj) {
    if (isGasConnected()) return await callGas('saveSchoolYear', yearObj);
    const db = initLocalDb();
    if (yearObj.isDefault) db.schoolYears.forEach((y) => (y.isDefault = false));
    const id = yearObj.id || `y_${Date.now()}`;
    const idx = db.schoolYears.findIndex((y) => y.id === id);
    const record = {
      id,
      name: yearObj.name,
      isDefault: Boolean(yearObj.isDefault),
      createdAt: yearObj.createdAt || new Date().toISOString()
    };
    if (idx >= 0) db.schoolYears[idx] = record;
    else db.schoolYears.push(record);
    saveLocalDb(db);
    return { ok: true, id };
  },

  async deleteSchoolYear(id) {
    if (isGasConnected()) return await callGas('deleteSchoolYear', { id });
    const db = initLocalDb();
    db.schoolYears = db.schoolYears.filter((y) => y.id !== id);
    saveLocalDb(db);
    return { ok: true };
  },

  async copyFromPreviousYear({ sourceYear, targetYear, subjectId = '', copyStandards = true, copyQuestions = true, username = 'admin' }) {
    if (isGasConnected()) {
      return await callGas('copyFromPreviousYear', { sourceYear, targetYear, subjectId, copyStandards, copyQuestions, username });
    }
    if (!sourceYear || !targetYear || sourceYear === targetYear) {
      throw new Error('Năm học nguồn và năm học đích phải khác nhau!');
    }
    const db = initLocalDb();
    const now = new Date().toISOString();
    const stdMap = {};
    let copiedStandards = 0;
    let copiedQuestions = 0;

    if (copyStandards) {
      const srcStds = db.standards.filter((s) => s.schoolYear === sourceYear && (!subjectId || (s.subjectId || 'sub_tinhoc') === subjectId));
      const tgtStds = db.standards.filter((s) => s.schoolYear === targetYear && (!subjectId || (s.subjectId || 'sub_tinhoc') === subjectId));
      srcStds.forEach((s, i) => {
        const existing = tgtStds.find(
          (t) => (t.subjectId || 'sub_tinhoc') === (s.subjectId || 'sub_tinhoc') &&
                 t.grade === s.grade && t.topic === s.topic && t.requirement === s.requirement
        );
        if (existing) {
          stdMap[s.id] = existing.id;
        } else {
          const newId = `std_${Date.now()}_${i}`;
          stdMap[s.id] = newId;
          db.standards.push({ ...s, id: newId, schoolYear: targetYear, createdBy: username, updatedAt: now });
          copiedStandards++;
        }
      });
    }

    if (copyQuestions) {
      const srcQs = db.questions.filter((q) => q.schoolYear === sourceYear && (!subjectId || (q.subjectId || 'sub_tinhoc') === subjectId));
      const tgtQs = db.questions.filter((q) => q.schoolYear === targetYear && (!subjectId || (q.subjectId || 'sub_tinhoc') === subjectId));
      srcQs.forEach((q, i) => {
        const exists = tgtQs.some((t) => t.content.trim() === q.content.trim() && t.grade === q.grade);
        if (!exists) {
          const newId = `q_${Date.now()}_${i}`;
          db.questions.push({
            ...q,
            id: newId,
            schoolYear: targetYear,
            standardId: stdMap[q.standardId] || q.standardId,
            createdBy: username,
            updatedAt: now
          });
          copiedQuestions++;
        }
      });
    }

    saveLocalDb(db);
    return { ok: true, copiedStandards, copiedQuestions };
  },

  // --- STANDARDS ---
  async saveStandard(stdObj) {
    if (isGasConnected()) return await callGas('saveStandard', stdObj);
    const db = initLocalDb();
    const id = stdObj.id || `std_${Date.now()}`;
    const record = {
      ...stdObj,
      id,
      subjectId: stdObj.subjectId || 'sub_tinhoc',
      grade: String(stdObj.grade),
      updatedAt: new Date().toISOString()
    };
    const idx = db.standards.findIndex((s) => s.id === id);
    if (idx >= 0) db.standards[idx] = record;
    else db.standards.push(record);
    saveLocalDb(db);
    return { ok: true, id };
  },

  async bulkSaveStandards(items) {
    if (isGasConnected()) return await callGas('bulkSaveStandards', { items });
    const db = initLocalDb();
    const now = new Date().toISOString();
    items.forEach((item, idx) => {
      db.standards.push({
        ...item,
        id: item.id || `std_${Date.now()}_${idx}`,
        subjectId: item.subjectId || 'sub_tinhoc',
        grade: String(item.grade),
        updatedAt: now
      });
    });
    saveLocalDb(db);
    return { ok: true, count: items.length };
  },

  async deleteStandard(id) {
    if (isGasConnected()) return await callGas('deleteStandard', { id });
    const db = initLocalDb();
    db.standards = db.standards.filter((s) => s.id !== id);
    saveLocalDb(db);
    return { ok: true };
  },

  // --- QUESTIONS ---
  async saveQuestion(qObj) {
    const now = new Date().toISOString();
    const payload = { ...qObj, createdAt: qObj.createdAt || now, updatedAt: now };
    if (isGasConnected()) return await callGas('saveQuestion', payload);
    const db = initLocalDb();
    const id = payload.id || `q_${Date.now()}`;
    const idx = db.questions.findIndex((q) => q.id === id);
    const record = {
      ...payload,
      id,
      subjectId: payload.subjectId || 'sub_tinhoc',
      grade: String(payload.grade),
      createdAt: idx >= 0 ? (db.questions[idx].createdAt || now) : now,
      updatedAt: now
    };
    if (idx >= 0) db.questions[idx] = record;
    else db.questions.push(record);
    saveLocalDb(db);
    return { ok: true, id };
  },

  async bulkSaveQuestions(items) {
    const now = new Date().toISOString();
    const enriched = items.map((item) => ({ ...item, createdAt: item.createdAt || now, updatedAt: now }));
    if (isGasConnected()) return await callGas('bulkSaveQuestions', { items: enriched });
    const db = initLocalDb();
    enriched.forEach((item, idx) => {
      db.questions.push({
        ...item,
        id: item.id || `q_${Date.now()}_${idx}`,
        subjectId: item.subjectId || 'sub_tinhoc',
        grade: String(item.grade),
        createdAt: item.createdAt || now,
        updatedAt: now
      });
    });
    saveLocalDb(db);
    return { ok: true, count: enriched.length };
  },

  async fetchUrlContent(url) {
    const cleanUrl = String(url || '').trim();
    if (!/^https?:\/\//i.test(cleanUrl)) {
      throw new Error('URL phải bắt đầu bằng http:// hoặc https://');
    }
    if (isGasConnected()) {
      const res = await callGas('fetchUrl', { url: cleanUrl });
      return res.text || '';
    }
    // Chế độ Local: dùng r.jina.ai reader (hỗ trợ CORS trực tiếp trên trình duyệt)
    const resp = await fetch(`https://r.jina.ai/${cleanUrl}`);
    if (!resp.ok) throw new Error(`Không thể tải nội dung từ trang web (HTTP ${resp.status}). Hãy kết nối Google Apps Script hoặc copy dán văn bản trực tiếp.`);
    return await resp.text();
  },

  async deleteQuestion(id) {
    if (isGasConnected()) return await callGas('deleteQuestion', { id });
    const db = initLocalDb();
    db.questions = db.questions.filter((q) => q.id !== id);
    saveLocalDb(db);
    return { ok: true };
  },

  async bulkDeleteQuestions(ids) {
    const idList = Array.isArray(ids) ? ids.map((x) => String(x).trim()).filter(Boolean) : [];
    if (idList.length === 0) return { ok: true, deletedCount: 0 };
    if (isGasConnected()) return await callGas('bulkDeleteQuestions', { ids: idList });
    const db = initLocalDb();
    const idSet = new Set(idList);
    const before = db.questions.length;
    db.questions = db.questions.filter((q) => !idSet.has(String(q.id).trim()));
    saveLocalDb(db);
    return { ok: true, deletedCount: before - db.questions.length };
  },

  // --- USERS ---
  async saveUser(userObj) {
    const cleanPayload = {
      ...userObj,
      username: String(userObj.username || '').trim(),
      password: userObj.password !== undefined ? String(userObj.password).trim() : '',
      fullName: String(userObj.fullName || '').trim()
    };
    if (isGasConnected()) return await callGas('saveUser', cleanPayload);
    const db = initLocalDb();
    const id = cleanPayload.id || `u_${Date.now()}`;
    const idx = db.users.findIndex((u) => u.id === id);
    if (idx >= 0) {
      db.users[idx] = {
        ...db.users[idx],
        username: cleanPayload.username,
        fullName: cleanPayload.fullName,
        role: cleanPayload.role,
        active: cleanPayload.active !== false,
        subjectIds: Array.isArray(cleanPayload.subjectIds) ? cleanPayload.subjectIds : [],
        password: cleanPayload.password ? cleanPayload.password : db.users[idx].password
      };
    } else {
      if (db.users.some((u) => String(u.username || '').trim().toLowerCase() === cleanPayload.username.toLowerCase())) {
        throw new Error('Tên đăng nhập đã tồn tại!');
      }
      db.users.push({
        id,
        username: cleanPayload.username,
        password: cleanPayload.password || '123456',
        fullName: cleanPayload.fullName,
        role: cleanPayload.role || 'teacher',
        active: cleanPayload.active !== false,
        subjectIds: Array.isArray(cleanPayload.subjectIds) ? cleanPayload.subjectIds : [],
        createdAt: new Date().toISOString()
      });
    }
    saveLocalDb(db);
    return { ok: true, id };
  },

  async deleteUser(id) {
    if (isGasConnected()) return await callGas('deleteUser', { id });
    const db = initLocalDb();
    db.users = db.users.filter((u) => u.id !== id);
    saveLocalDb(db);
    return { ok: true };
  },

  async syncLocalDataToGas() {
    if (!isGasConnected()) {
      throw new Error('Vui lòng cấu hình URL Google Apps Script trước khi đồng bộ!');
    }
    const db = initLocalDb();
    try {
      return await callGas('syncAllFromClient', {
        schoolYears: db.schoolYears,
        subjects: db.subjects,
        lessons: db.lessons,
        standards: db.standards,
        questions: db.questions
      });
    } catch (err) {
      if (String(err.message || '').includes('Số cột trong dữ liệu không khớp') || String(err.message || '').includes('number of columns')) {
        throw new Error(
          'Bản Code.gs đang triển khai trên Google Apps Script là bản CŨ (thiếu cột Tựa bài học). ' +
          'Hãy bấm nút "📋 Copy mã Code.gs mới nhất", dán đè vào Google Apps Script -> Lưu -> Triển khai -> Quản lý bản triển khai -> Sửa -> chọn "Phiên bản mới" -> Triển khai!'
        );
      }
      throw err;
    }
  },

  async exportBackupData(exportedBy = '') {
    let data = null;
    let source = 'local';

    if (isGasConnected()) {
      source = 'google_sheets';
      try {
        const res = await callGas('exportFullBackup', {});
        data = res.data || null;
      } catch (err) {
        // Tương thích ngược với bản Google Apps Script chưa có action exportFullBackup
        const res = await callGas('getAllData', { schoolYear: '', subjectId: '' });
        data = res.data || {};
      }
    } else {
      const db = initLocalDb();
      data = {
        users: db.users || [],
        schoolYears: db.schoolYears || [],
        subjects: db.subjects || [],
        lessons: db.lessons || [],
        standards: db.standards || [],
        questions: db.questions || []
      };
    }

    const cleanData = {
      users: Array.isArray(data?.users) ? data.users : [],
      schoolYears: Array.isArray(data?.schoolYears) ? data.schoolYears : [],
      subjects: Array.isArray(data?.subjects) ? data.subjects : [],
      lessons: Array.isArray(data?.lessons) ? data.lessons : [],
      standards: Array.isArray(data?.standards) ? data.standards : [],
      questions: Array.isArray(data?.questions) ? data.questions : []
    };

    return {
      app: 'NganHangCauHoi_PhuQuoi',
      version: 2,
      source,
      exportedAt: new Date().toISOString(),
      exportedBy: exportedBy || 'admin',
      counts: {
        schoolYears: cleanData.schoolYears.length,
        subjects: cleanData.subjects.length,
        lessons: cleanData.lessons.length,
        standards: cleanData.standards.length,
        questions: cleanData.questions.length,
        users: cleanData.users.length
      },
      data: cleanData
    };
  },

  async restoreFromBackup(rawBackup) {
    const payload = rawBackup?.data && typeof rawBackup.data === 'object' ? rawBackup.data : rawBackup;
    if (!payload || typeof payload !== 'object') {
      throw new Error('File backup không đúng định dạng JSON hợp lệ.');
    }

    const schoolYears = Array.isArray(payload.schoolYears) ? payload.schoolYears : [];
    const subjects = Array.isArray(payload.subjects) ? payload.subjects : [];
    const lessons = Array.isArray(payload.lessons) ? payload.lessons : [];
    const standards = Array.isArray(payload.standards) ? payload.standards : [];
    const questions = Array.isArray(payload.questions) ? payload.questions : [];
    const users = Array.isArray(payload.users) ? payload.users : [];

    if (subjects.length === 0 && standards.length === 0 && questions.length === 0 && lessons.length === 0) {
      throw new Error('File backup không chứa dữ liệu Môn học, Tựa bài, YCCĐ hoặc Câu hỏi nào!');
    }

    if (isGasConnected()) {
      const res = await callGas('syncAllFromClient', {
        schoolYears,
        subjects,
        lessons,
        standards,
        questions,
        users: users.filter((u) => u && u.username && u.password)
      });
      return {
        ok: true,
        target: 'google_sheets',
        message: res.message || 'Đã khôi phục toàn bộ dữ liệu lên Google Sheets thành công!'
      };
    }

    const curDb = initLocalDb();
    // Nếu file backup có users kèm password thì khôi phục, ngược lại giữ nguyên users hiện tại để không mất quyền đăng nhập
    const restoredUsers = users.some((u) => u && u.password)
      ? users
      : (curDb.users && curDb.users.length > 0 ? curDb.users : [...INITIAL_USERS]);

    const nextDb = {
      users: restoredUsers,
      schoolYears: schoolYears.length > 0 ? schoolYears : curDb.schoolYears,
      subjects: subjects.length > 0 ? subjects : curDb.subjects,
      lessons,
      standards,
      questions
    };
    saveLocalDb(nextDb);
    return {
      ok: true,
      target: 'local',
      message: 'Đã khôi phục toàn bộ dữ liệu vào Local thành công!'
    };
  },

  resetLocalDemoData() {
    localStorage.removeItem(STORAGE_KEYS.DB);
    return initLocalDb();
  }
};
