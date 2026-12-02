import {
  api,
  AI_PROVIDERS,
  DEFAULT_GEMINI_MODELS,
  detectProviderFromKey,
  getConfig,
  saveConfig,
  getSession,
  saveSession,
  isGasConnected
} from './api.js';
import { APP_BRAND, LEVELS, QUESTION_TYPES, STANDARD_LESSON_TITLES } from './seedData.js';
import { parseCurriculumFile, parseLessonTitlesExcel, classifyStandardsWithAI } from './pdfImporter.js';
import {
  extractTextFromWordFile,
  parseQuestionsFromText,
  classifyQuestionsWithAI,
  buildWordClassifyPrompt,
  parseExternalAiClassifyResult
} from './wordImporter.js';
import {
  generateQuestionsWithAI,
  searchQuestionsFromInternet,
  buildCopyPastePrompt,
  parseAiPastedResult
} from './aiGenerator.js';
import {
  suggestMatrix40302010,
  generateRandomExam,
  recalculateExamStats,
  renderMatrixHtml,
  renderSpecHtml,
  renderExamPaperHtml,
  renderAnswerKeyHtml,
  renderStudyGuideHtml,
  renderQuestionBankExportHtml,
  exportToWordDoc,
  round2
} from './examExporter.js';

/* ==================== APPLICATION STATE ==================== */
const state = {
  user: null,
  activeTab: 'dashboard',
  currentYear: '',
  currentSubjectId: '',
  schoolYears: [],
  subjects: [],
  lessons: [],
  standards: [],
  questions: [],
  users: [],
  lessonFilter: { grade: 'all', topic: 'all', search: '' },
  selectedLessonIds: new Set(),
  stdFilter: { grade: 'all', topic: 'all', search: '' },
  qFilter: { grade: '6', standardId: '', level: 'all', type: 'all', search: '', sortOrder: 'newest', pageSize: 20, page: 1 },
  selectedQIds: new Set(),
  examMeta: {
    schoolName: APP_BRAND.schoolName,
    examTitle: 'ĐỀ KIỂM TRA GIỮA KÌ I',
    grade: '6',
    duration: 45,
    targetTnCount: 16,
    tnPoint: 0.25,
    targetDsCount: 8,
    dsPoint: 0.25,
    targetTlCount: 4,
    tlPoint: 1.0
  },
  examMatrixCounts: {},
  selectedExamLessons: [],
  examLessonsInitKey: '',
  generatedExam: null,
  examPreviewTab: 'matrix',
  studyGuideMeta: {
    schoolName: APP_BRAND.schoolName,
    guideTitle: 'ĐỀ CƯƠNG TIN HỌC 9 (GIỮA KÌ 1)',
    grade: '9',
    tnPointPerQ: 0.25,
    dsPointPerQ: 0.25,
    tlPointPerQ: 1.0,
    dateLine: 'Phú Quới, ngày 13 tháng 10 năm 2026',
    signRole1: 'KT. Hiệu trưởng',
    signName1: 'Đồng Thị Bích Nhung',
    signRole2: 'Tổ trưởng',
    signName2: 'Nguyễn Quốc Anh Thư',
    signRole3: 'GV soạn',
    signName3: 'Nguyễn Tấn Lộc',
    showLevelSuffix: true,
    showTlGuide: true,
    showAnswerTable: true,
    selectedUnits: [],
    initializedGrade: '',
    lessonCounts: {},
    stdCounts: {}
  }
};

/* ==================== HELPERS ==================== */
const $ = (id) => document.getElementById(id);

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatDateTimeVN(isoStr) {
  if (!isoStr) return 'Chưa rõ thời gian';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return String(isoStr).slice(0, 16);
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function getAllowedSubjects() {
  if (!state.user || state.user.role === 'admin') return state.subjects;
  const ids = Array.isArray(state.user.subjectIds) ? state.user.subjectIds : [];
  return state.subjects.filter((s) => ids.includes(s.id));
}

function currentSubject() {
  const allowed = getAllowedSubjects();
  return allowed.find((s) => s.id === state.currentSubjectId) || allowed[0] || {
    id: '',
    name: 'Chưa phân công môn học',
    bookSeries: '',
    grades: [],
    topics: []
  };
}

function showToast(message, type = 'info') {
  const container = $('toastContainer');
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 0.25s';
    setTimeout(() => el.remove(), 260);
  }, 3500);
}

function openModal(title, bodyHtml, footerHtml, extraClass = '') {
  const box = $('modalBackdrop').querySelector('.modal-box');
  box.className = `modal-box ${extraClass}`.trim();
  $('modalTitle').textContent = title;
  $('modalBody').innerHTML = bodyHtml;
  $('modalFooter').innerHTML = footerHtml;
  $('modalBackdrop').classList.remove('hidden');
}

function closeModal() {
  $('modalBackdrop').classList.add('hidden');
}

function updateConnectionPill() {
  const connected = isGasConnected();
  const pill = $('connectionStatusPill');
  const text = $('connectionStatusText');
  if (pill && text) {
    pill.className = connected ? 'status-pill gas' : 'status-pill local';
    text.textContent = connected ? 'Google Apps Script' : 'Chế độ Local Demo';
  }
  const loginPill = $('loginStatusPill');
  const loginText = $('loginStatusText');
  if (loginPill && loginText) {
    loginPill.className = connected ? 'status-pill gas' : 'status-pill local';
    loginText.textContent = connected
      ? 'Đang kết nối Google Sheets (GAS)'
      : 'Chế độ Local Demo (trên máy này)';
  }
  const btnLoginDisc = $('btnLoginDisconnectGas');
  if (btnLoginDisc) {
    btnLoginDisc.classList.toggle('hidden', !connected);
  }
  const btnQuickToggle = $('btnQuickToggleGas');
  if (btnQuickToggle) {
    if (connected) {
      btnQuickToggle.textContent = '⛔ Ngắt Google Sheet';
      btnQuickToggle.style.color = 'var(--danger)';
      btnQuickToggle.style.borderColor = '#fca5a5';
    } else {
      btnQuickToggle.textContent = '☁️ Kết nối Google Sheet';
      btnQuickToggle.style.color = '#047857';
      btnQuickToggle.style.borderColor = '#a7f3d0';
    }
  }
}

/* ==================== BOOTSTRAP & AUTH ==================== */
async function initApp() {
  bindStaticEvents();
  updateConnectionPill();

  const savedUser = getSession();
  if (savedUser) {
    state.user = savedUser;
    await enterWorkspace();
  } else {
    $('loginView').classList.remove('hidden');
    $('appView').classList.add('hidden');
  }
}

function bindStaticEvents() {
  $('btnQuickAdmin').addEventListener('click', () => {
    $('loginUsername').value = 'admin';
    $('loginPassword').value = 'admin123';
  });
  $('btnQuickTeacher').addEventListener('click', () => {
    $('loginUsername').value = 'gv_tinhoc';
    $('loginPassword').value = '123456';
  });

  if ($('btnToggleLoginPass')) {
    $('btnToggleLoginPass').addEventListener('click', () => {
      const inp = $('loginPassword');
      inp.type = inp.type === 'password' ? 'text' : 'password';
    });
  }

  if ($('btnToggleLoginGas')) {
    $('btnToggleLoginGas').addEventListener('click', () => {
      const box = $('loginGasBox');
      box.classList.toggle('hidden');
      const cfg = getConfig();
      $('loginGasUrlInput').value = cfg.gasUrl || cfg.lastGasUrl || '';
    });
  }

  if ($('btnSaveLoginGas')) {
    $('btnSaveLoginGas').addEventListener('click', () => {
      const cfg = getConfig();
      const url = $('loginGasUrlInput').value.trim();
      cfg.gasUrl = url;
      if (url) cfg.lastGasUrl = url;
      saveConfig(cfg);
      updateConnectionPill();
      $('loginGasBox').classList.add('hidden');
      showToast(url ? 'Đã kết nối Google Sheet!' : 'Đã ngắt kết nối Google Sheet (Chế độ Local).', 'success');
    });
  }

  if ($('btnLoginDisconnectGas')) {
    $('btnLoginDisconnectGas').addEventListener('click', () => {
      const cfg = getConfig();
      if (cfg.gasUrl) cfg.lastGasUrl = cfg.gasUrl;
      cfg.gasUrl = '';
      saveConfig(cfg);
      updateConnectionPill();
      $('loginGasBox').classList.add('hidden');
      showToast('Đã ngắt kết nối Google Sheet — chuyển về chế độ Local!', 'info');
    });
  }

  if ($('btnQuickToggleGas')) {
    $('btnQuickToggleGas').addEventListener('click', async () => {
      const cfg = getConfig();
      if (isGasConnected()) {
        if (!confirm('Ngắt kết nối Google Sheet để chuyển về chế độ Local (trên máy này)?')) return;
        cfg.lastGasUrl = cfg.gasUrl;
        cfg.gasUrl = '';
        saveConfig(cfg);
        updateConnectionPill();
        showToast('Đã ngắt kết nối Google Sheet — đang dùng dữ liệu Local!', 'info');
        await reloadData();
      } else {
        const defaultUrl = cfg.lastGasUrl || '';
        const inputUrl = prompt('Nhập hoặc xác nhận URL Google Apps Script (/exec) để kết nối Google Sheet:', defaultUrl);
        if (inputUrl === null) return;
        const clean = inputUrl.trim();
        if (!clean.startsWith('https://script.google.com/')) {
          return showToast('URL không hợp lệ! Phải bắt đầu bằng https://script.google.com/... và kết thúc bằng /exec.', 'error');
        }
        cfg.gasUrl = clean;
        cfg.lastGasUrl = clean;
        saveConfig(cfg);
        updateConnectionPill();
        showToast('Đã kết nối Google Sheet! Đang tải dữ liệu...', 'success');
        await reloadData();
      }
    });
  }

  $('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errBox = $('loginError');
    errBox.classList.add('hidden');
    const btn = $('btnLoginSubmit');
    btn.disabled = true;
    btn.textContent = 'Đang đăng nhập...';

    try {
      const user = await api.login($('loginUsername').value, $('loginPassword').value);
      state.user = user;
      saveSession(user);
      await enterWorkspace();
      showToast(`Chào mừng ${user.fullName}!`, 'success');
    } catch (err) {
      errBox.textContent = err.message;
      errBox.classList.remove('hidden');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Đăng nhập hệ thống';
    }
  });

  $('btnLogout').addEventListener('click', () => {
    saveSession(null);
    state.user = null;
    state.activeTab = 'dashboard';
    state.currentSubjectId = '';
    state.qFilter.standardId = '';
    state.qFilter.search = '';
    state.stdFilter = { grade: 'all', topic: 'all', search: '' };
    state.generatedExam = null;
    state.examMatrixCounts = {};
    $('loginPassword').value = '';
    $('appView').classList.add('hidden');
    $('loginView').classList.remove('hidden');
    showToast('Đã đăng xuất khỏi hệ thống.', 'info');
  });

  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const tab = btn.dataset.tab;
      if (tab === 'admin' && state.user?.role !== 'admin') {
        showToast('Chỉ tài khoản Quản trị viên mới có quyền truy cập mục này!', 'error');
        return;
      }
      state.activeTab = tab;
      document.querySelectorAll('.nav-item').forEach((n) => n.classList.toggle('active', n.dataset.tab === tab));
      // Tự động đồng bộ dữ liệu mới nhất khi mở các tab
      if (tab === 'questions' || tab === 'standards' || tab === 'lessons' || tab === 'studyguide' || tab === 'dashboard') {
        await reloadData();
      } else {
        renderActiveTab();
      }
    });
  });

  if ($('btnGlobalSync')) {
    $('btnGlobalSync').addEventListener('click', async () => {
      const btn = $('btnGlobalSync');
      btn.disabled = true;
      btn.textContent = '⏳ Đang tải...';
      await reloadData();
      btn.disabled = false;
      btn.textContent = '🔄 Đồng bộ';
      showToast('Đã đồng bộ dữ liệu mới nhất!', 'success');
    });
  }

  $('globalYearSelect').addEventListener('change', async (e) => {
    state.currentYear = e.target.value;
    state.generatedExam = null;
    state.examMatrixCounts = {};
    await reloadData();
    showToast(`Đã chuyển sang năm học ${state.currentYear}`, 'info');
  });

  $('globalSubjectSelect').addEventListener('change', async (e) => {
    state.currentSubjectId = e.target.value;
    state.stdFilter = { grade: 'all', topic: 'all', search: '' };
    state.generatedExam = null;
    state.examMatrixCounts = {};
    await reloadData();
    const sub = currentSubject();
    if (sub.grades.length > 0) {
      state.qFilter.grade = sub.grades[0];
      state.qFilter.standardId = '';
      state.examMeta.grade = sub.grades[0];
    }
    renderActiveTab();
    showToast(`Đã chuyển sang môn ${sub.name} (${sub.bookSeries})`, 'info');
  });

  $('btnCloseModal').addEventListener('click', closeModal);
  $('modalBackdrop').addEventListener('click', (e) => {
    if (e.target === $('modalBackdrop')) closeModal();
  });
}

async function enterWorkspace() {
  $('loginView').classList.add('hidden');
  $('appView').classList.remove('hidden');

  const u = state.user;
  $('sidebarUserName').textContent = u.fullName || u.username;
  $('sidebarUserRole').textContent = u.role === 'admin' ? 'Quản trị viên (Admin)' : 'Giáo viên bộ môn';
  $('sidebarAvatar').textContent = (u.fullName || u.username).slice(0, 2).toUpperCase();

  $('navAdmin').classList.toggle('hidden', u.role !== 'admin');
  if (u.role !== 'admin' && state.activeTab === 'admin') {
    state.activeTab = 'dashboard';
  }
  document.querySelectorAll('.nav-item').forEach((n) => n.classList.toggle('active', n.dataset.tab === state.activeTab));

  await reloadData();
}

async function reloadData() {
  try {
    const initial = await api.getAllData(state.currentYear, state.currentSubjectId);
    state.schoolYears = initial.schoolYears || [];
    state.subjects = initial.subjects || [];
    state.users = initial.users || [];

    // Đồng bộ lại subjectIds mới nhất của user đang đăng nhập (nếu admin vừa sửa)
    if (state.user) {
      const freshUser = state.users.find((u) => u.id === state.user.id || u.username === state.user.username);
      if (freshUser) {
        state.user = { ...state.user, ...freshUser };
        saveSession(state.user);
      }
    }

    const allowedSubs = getAllowedSubjects();
    let needRefetch = false;

    if (!state.currentYear && state.schoolYears.length > 0) {
      const def = state.schoolYears.find((y) => y.isDefault) || state.schoolYears[state.schoolYears.length - 1];
      state.currentYear = def.name;
      needRefetch = true;
    }

    if (allowedSubs.length > 0 && !allowedSubs.some((s) => s.id === state.currentSubjectId)) {
      state.currentSubjectId = allowedSubs[0].id;
      needRefetch = true;
    } else if (allowedSubs.length === 0) {
      state.currentSubjectId = '';
    }

    if (allowedSubs.length === 0) {
      state.lessons = [];
      state.standards = [];
      state.questions = [];
    } else if (needRefetch) {
      const scoped = await api.getAllData(state.currentYear, state.currentSubjectId);
      state.lessons = scoped.lessons || [];
      state.standards = scoped.standards || [];
      state.questions = scoped.questions || [];
    } else {
      state.lessons = initial.lessons || [];
      state.standards = initial.standards || [];
      state.questions = initial.questions || [];
    }

    const sub = currentSubject();
    if (sub.grades.length > 0 && !sub.grades.includes(state.qFilter.grade)) {
      state.qFilter.grade = sub.grades[0];
    }
    if (sub.grades.length > 0 && !sub.grades.includes(state.examMeta.grade)) {
      state.examMeta.grade = sub.grades[0];
    }

    renderTopbarSelectors();
    updateConnectionPill();
    renderActiveTab();
  } catch (err) {
    showToast('Lỗi tải dữ liệu: ' + err.message, 'error');
  }
}

function renderTopbarSelectors() {
  $('globalYearSelect').innerHTML = state.schoolYears
    .map((y) => `<option value="${escapeHtml(y.name)}" ${y.name === state.currentYear ? 'selected' : ''}>${escapeHtml(y.name)}${y.isDefault ? ' (Mặc định)' : ''}</option>`)
    .join('');

  const allowedSubs = getAllowedSubjects();
  if (allowedSubs.length === 0) {
    $('globalSubjectSelect').innerHTML = '<option value="">(Chưa được phân công môn)</option>';
  } else {
    $('globalSubjectSelect').innerHTML = allowedSubs
      .map((s) => `<option value="${escapeHtml(s.id)}" ${s.id === state.currentSubjectId ? 'selected' : ''}>${escapeHtml(s.name)} (${escapeHtml(s.bookSeries)})</option>`)
      .join('');
  }
}

function renderActiveTab() {
  const allowedSubs = getAllowedSubjects();
  const sub = currentSubject();
  const titles = {
    dashboard: `Tổng quan – Môn ${sub.name}`,
    lessons: `Danh mục Tựa bài học – Môn ${sub.name}`,
    standards: `Đơn vị kiến thức & Yêu cầu cần đạt – Môn ${sub.name}`,
    questions: `Ngân hàng câu hỏi & AI – Môn ${sub.name}`,
    exam: `Tạo đề & Ma trận – Môn ${sub.name}`,
    studyguide: `Xuất Đề cương ôn tập theo Tựa bài (Word) – Môn ${sub.name}`,
    admin: 'Quản trị hệ thống, Môn học, Năm học & Google Script'
  };
  $('topbarTitle').textContent = titles[state.activeTab] || 'Ngân hàng câu hỏi';

  if (state.activeTab !== 'admin' && allowedSubs.length === 0) {
    $('tabContent').innerHTML = `
      <div class="card">
        <div class="alert alert-warning" style="margin-bottom:0;">
          Tài khoản của bạn hiện <strong>chưa được phân công môn học giảng dạy</strong>. Vui lòng liên hệ Quản trị viên để gán môn học cho tài khoản này!
        </div>
      </div>
    `;
    return;
  }

  if (state.activeTab === 'dashboard') renderDashboardTab();
  else if (state.activeTab === 'lessons') renderLessonsTab();
  else if (state.activeTab === 'standards') renderStandardsTab();
  else if (state.activeTab === 'questions') renderQuestionsTab();
  else if (state.activeTab === 'exam') renderExamTab();
  else if (state.activeTab === 'studyguide') renderStudyGuideTab();
  else if (state.activeTab === 'admin') renderAdminTab();
}

/* ==================== TAB 1: DASHBOARD ==================== */
function renderDashboardTab() {
  const sub = currentSubject();
  const totalStd = state.standards.length;
  const totalQ = state.questions.length;
  const tnCount = state.questions.filter((q) => q.type === 'TNKQ').length;
  const dsCount = state.questions.filter((q) => q.type === 'TNDS').length;
  const tlCount = state.questions.filter((q) => q.type === 'TL').length;

  const gradeRows = sub.grades.map((g) => {
    const stds = state.standards.filter((s) => s.grade === g).length;
    const qs = state.questions.filter((q) => q.grade === g);
    const nb = qs.filter((q) => q.level === 'NB').length;
    const th = qs.filter((q) => q.level === 'TH').length;
    const vd = qs.filter((q) => q.level === 'VD').length;
    const vdc = qs.filter((q) => q.level === 'VDC').length;
    const ds = qs.filter((q) => q.type === 'TNDS').length;
    return `
      <tr>
        <td><strong>${escapeHtml(sub.name)} Lớp ${g}</strong> <span class="badge badge-grade">${escapeHtml(sub.bookSeries)}</span></td>
        <td><strong>${stds}</strong> YCCĐ</td>
        <td><strong>${qs.length}</strong> câu ${ds ? `<span class="badge badge-tnds">${ds} Đ/S</span>` : ''}</td>
        <td><span class="badge badge-nb">${nb}</span></td>
        <td><span class="badge badge-th">${th}</span></td>
        <td><span class="badge badge-vd">${vd}</span></td>
        <td><span class="badge badge-vdc">${vdc}</span></td>
      </tr>
    `;
  }).join('');

  $('tabContent').innerHTML = `
    <div class="stats-grid">
      <div class="stat-card">
        <div class="stat-label">MÔN HỌC & NĂM HỌC</div>
        <div class="stat-value" style="color:var(--primary);font-size:21px;margin-top:4px;">${escapeHtml(sub.name)} • ${escapeHtml(state.currentYear)}</div>
        <div class="stat-sub">${APP_BRAND.schoolName}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">YÊU CẦU CẦN ĐẠT</div>
        <div class="stat-value">${totalStd}</div>
        <div class="stat-sub">${sub.topics.length} chủ đề cố định</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">TỔNG SỐ CÂU HỎI</div>
        <div class="stat-value" style="color:var(--success);">${totalQ}</div>
        <div class="stat-sub">${tnCount} TNKQ • ${dsCount} Đúng/Sai • ${tlCount} Tự luận</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">KẾT NỐI LƯU TRỮ</div>
        <div class="stat-value" style="font-size:20px;margin-top:6px;">${isGasConnected() ? 'Google Sheets' : 'Local Demo'}</div>
        <div class="stat-sub">${isGasConnected() ? 'Đang đồng bộ trực tiếp GAS' : 'Vào Quản trị để nối Google Script'}</div>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <h3 class="card-title">Thống kê Ngân hàng câu hỏi môn ${escapeHtml(sub.name)} (${escapeHtml(state.currentYear)})</h3>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn btn-primary btn-sm" id="dashGoQuestions">+ Thêm / Upload Word / AI</button>
          <button class="btn btn-success btn-sm" id="dashGoExam">📄 Tạo đề & Ma trận 40-30-20-10</button>
        </div>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Khối lớp</th>
              <th>Yêu cầu cần đạt</th>
              <th>Tổng câu hỏi</th>
              <th>Biết (40%)</th>
              <th>Hiểu (30%)</th>
              <th>Vận dụng (20%)</th>
              <th>VD cao (10%)</th>
            </tr>
          </thead>
          <tbody>${gradeRows}</tbody>
        </table>
      </div>
    </div>
  `;

  $('dashGoQuestions').addEventListener('click', () => document.querySelector('.nav-item[data-tab="questions"]').click());
  $('dashGoExam').addEventListener('click', () => document.querySelector('.nav-item[data-tab="exam"]').click());
}

/* ==================== TAB 2A: DANH MỤC TỰA BÀI HỌC (THÊM / SỬA / XOÁ / UPLOAD EXCEL) ==================== */
function getLessonCatalogForGrade(grade) {
  const fromLessons = state.lessons
    .filter((l) => String(l.grade) === String(grade))
    .map((l) => ({ title: l.title, topic: l.topic }));
  const seen = new Set(fromLessons.map((x) => x.title));

  // Bổ sung các tựa bài từ dữ liệu mẫu hoặc đã gán trong YCCĐ nếu chưa có trong bảng Lessons
  (STANDARD_LESSON_TITLES[String(grade)] || []).forEach((item) => {
    const t = item.title || item.unit;
    if (t && !seen.has(t)) {
      seen.add(t);
      fromLessons.push({ title: t, topic: item.topic || '' });
    }
  });
  state.standards
    .filter((s) => String(s.grade) === String(grade) && s.lessonTitle)
    .forEach((s) => {
      if (!seen.has(s.lessonTitle)) {
        seen.add(s.lessonTitle);
        fromLessons.push({ title: s.lessonTitle, topic: s.topic || '' });
      }
    });

  const extractNum = (str) => {
    const m = String(str || '').match(/^Bài\s+(\d+)/i);
    return m ? Number(m[1]) : 999;
  };
  return fromLessons.sort((a, b) => extractNum(a.title) - extractNum(b.title));
}

function renderLessonsTab() {
  const sub = currentSubject();
  const { grade, topic, search } = state.lessonFilter;

  const extractNum = (str) => {
    const m = String(str || '').match(/^Bài\s+(\d+)/i);
    return m ? Number(m[1]) : 999;
  };

  const filtered = state.lessons
    .filter((l) => {
      const okGrade = grade === 'all' || String(l.grade) === String(grade);
      const okTopic = topic === 'all' || l.topic === topic;
      const kw = search.trim().toLowerCase();
      const okSearch = !kw ||
        String(l.title || '').toLowerCase().includes(kw) ||
        String(l.topic || '').toLowerCase().includes(kw);
      return okGrade && okTopic && okSearch;
    })
    .sort((a, b) => {
      if (String(a.grade) !== String(b.grade)) return Number(a.grade) - Number(b.grade);
      return extractNum(a.title) - extractNum(b.title);
    });

  const validIds = new Set(filtered.map((l) => l.id));
  state.selectedLessonIds.forEach((id) => { if (!validIds.has(id)) state.selectedLessonIds.delete(id); });
  const allChecked = filtered.length > 0 && filtered.every((l) => state.selectedLessonIds.has(l.id));

  const rowsHtml = filtered.length === 0
    ? `<tr><td colspan="7" style="text-align:center;color:var(--text-muted);padding:26px;">Chưa có Tựa bài nào khớp bộ lọc. Hãy nhấn <strong>"+ Thêm Tựa bài mới"</strong> hoặc <strong>"📊 Upload Tựa bài Excel (Ten bai tin hoc.xlsx)"</strong>.</td></tr>`
    : filtered.map((l, idx) => {
        const stdCount = state.standards.filter(
          (s) => String(s.grade) === String(l.grade) && (s.lessonTitle === l.title || s.unit === l.title)
        ).length;
        const qCount = state.questions.filter(
          (q) => String(q.grade) === String(l.grade) && ((q.lessonTitle || q.unit) === l.title)
        ).length;
        return `
          <tr>
            <td style="text-align:center;">
              <input type="checkbox" class="chk-sel-lesson" data-id="${escapeHtml(l.id)}" ${state.selectedLessonIds.has(l.id) ? 'checked' : ''} />
            </td>
            <td style="text-align:center;">${idx + 1}</td>
            <td><span class="badge badge-grade">Lớp ${escapeHtml(l.grade)}</span></td>
            <td><strong style="color:var(--primary);">${escapeHtml(l.title)}</strong></td>
            <td>${escapeHtml(l.topic)}</td>
            <td>
              <span class="badge badge-th">${stdCount} Đơn vị KT / YCCĐ</span>
              <span class="badge badge-tn" style="margin-left:4px;">${qCount} câu hỏi</span>
            </td>
            <td style="white-space:nowrap;">
              <button class="btn btn-outline btn-sm btn-edit-lesson" data-id="${escapeHtml(l.id)}">Sửa</button>
              <button class="btn btn-danger btn-sm btn-del-lesson" data-id="${escapeHtml(l.id)}">Xoá</button>
            </td>
          </tr>
        `;
      }).join('');

  $('tabContent').innerHTML = `
    <div class="card">
      <div class="card-header">
        <h3 class="card-title">📘 Danh mục Tựa bài học môn ${escapeHtml(sub.name)} (${filtered.length} bài)</h3>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn btn-success" id="btnUploadExcelTitles">📊 Upload Tựa bài Excel (Ten bai tin hoc.xlsx)</button>
          <button class="btn btn-primary" id="btnAddLesson">+ Thêm Tựa bài mới</button>
        </div>
      </div>

      <div class="alert alert-info" style="font-size:12.5px;margin-bottom:12px;">
        <strong>💡 Quản lý Tựa bài riêng biệt:</strong> Danh mục Tựa bài dùng để <strong>gán cho từng Đơn vị kiến thức / Yêu cầu cần đạt</strong> (ở mục <em>📚 Yêu cầu cần đạt</em>) và dùng để <strong>gom nhóm khi Xuất Đề cương ôn tập</strong>. Bạn có thể Thêm, Sửa, Xoá từng bài hoặc Upload hàng loạt từ file Excel <code>Ten bai tin hoc.xlsx</code>.
      </div>

      <div class="toolbar" style="justify-content:space-between;">
        <div style="display:flex;gap:10px;flex-wrap:wrap;flex:1;">
          <select id="lessonGradeFilter" class="form-control" style="width:155px;">
            <option value="all" ${grade === 'all' ? 'selected' : ''}>Tất cả khối lớp</option>
            ${sub.grades.map((g) => `<option value="${g}" ${String(grade) === String(g) ? 'selected' : ''}>Lớp ${g}</option>`).join('')}
          </select>
          <select id="lessonTopicFilter" class="form-control" style="max-width:340px;">
            <option value="all" ${topic === 'all' ? 'selected' : ''}>-- Tất cả Chủ đề cố định (${sub.topics.length}) --</option>
            ${sub.topics.map((t) => `<option value="${escapeHtml(t)}" ${topic === t ? 'selected' : ''}>${escapeHtml(t)}</option>`).join('')}
          </select>
          <input type="text" id="lessonSearchInput" class="form-control" style="max-width:260px;"
                 placeholder="Tìm tên bài học (Bài 1, Bài 2...)..." value="${escapeHtml(search)}" />
        </div>
        ${state.selectedLessonIds.size > 0 ? `
          <button class="btn btn-danger btn-sm" id="btnBulkDelLessons">🗑️ Xoá ${state.selectedLessonIds.size} tựa bài đã chọn</button>
        ` : ''}
      </div>

      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th style="width:38px;text-align:center;"><input type="checkbox" id="chkAllLessons" ${allChecked ? 'checked' : ''} /></th>
              <th style="width:45px;">TT</th>
              <th style="width:82px;">Khối lớp</th>
              <th style="width:32%;">Tựa bài học</th>
              <th style="width:28%;">Chủ đề cố định</th>
              <th>Liên kết YCCĐ &amp; Câu hỏi</th>
              <th style="width:118px;">Thao tác</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    </div>
  `;

  $('lessonGradeFilter').addEventListener('change', (e) => { state.lessonFilter.grade = e.target.value; renderLessonsTab(); });
  $('lessonTopicFilter').addEventListener('change', (e) => { state.lessonFilter.topic = e.target.value; renderLessonsTab(); });
  $('lessonSearchInput').addEventListener('input', (e) => { state.lessonFilter.search = e.target.value; renderLessonsTab(); });
  $('btnAddLesson').addEventListener('click', () => openLessonModal(null));
  $('btnUploadExcelTitles').addEventListener('click', openUploadLessonTitlesModal);

  $('chkAllLessons').addEventListener('change', (e) => {
    filtered.forEach((l) => {
      if (e.target.checked) state.selectedLessonIds.add(l.id);
      else state.selectedLessonIds.delete(l.id);
    });
    renderLessonsTab();
  });

  document.querySelectorAll('.chk-sel-lesson').forEach((chk) => {
    chk.addEventListener('change', (e) => {
      if (e.target.checked) state.selectedLessonIds.add(e.target.dataset.id);
      else state.selectedLessonIds.delete(e.target.dataset.id);
      renderLessonsTab();
    });
  });

  if ($('btnBulkDelLessons')) {
    $('btnBulkDelLessons').addEventListener('click', async () => {
      const ids = Array.from(state.selectedLessonIds);
      if (!ids.length) return;
      if (!confirm(`Bạn có chắc chắn muốn xoá ${ids.length} Tựa bài đã chọn?`)) return;
      try {
        await api.bulkDeleteLessons(ids);
        state.selectedLessonIds.clear();
        showToast(`Đã xoá ${ids.length} Tựa bài học!`, 'success');
        await reloadData();
      } catch (err) {
        showToast('Lỗi xoá Tựa bài: ' + err.message, 'error');
      }
    });
  }

  document.querySelectorAll('.btn-edit-lesson').forEach((btn) => {
    btn.addEventListener('click', () => {
      const lesson = state.lessons.find((l) => l.id === btn.dataset.id);
      if (lesson) openLessonModal(lesson);
    });
  });

  document.querySelectorAll('.btn-del-lesson').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const lesson = state.lessons.find((l) => l.id === btn.dataset.id);
      if (!confirm(`Bạn có chắc chắn muốn xoá Tựa bài "${lesson?.title || ''}"?`)) return;
      try {
        await api.deleteLesson(btn.dataset.id);
        state.selectedLessonIds.delete(btn.dataset.id);
        showToast('Đã xoá Tựa bài học.', 'success');
        await reloadData();
      } catch (err) {
        showToast('Lỗi: ' + err.message, 'error');
      }
    });
  });
}

function openLessonModal(lesson) {
  const sub = currentSubject();
  const isEdit = Boolean(lesson);
  const initGrade = lesson?.grade || (state.lessonFilter.grade !== 'all' ? state.lessonFilter.grade : (sub.grades[0] || '6'));
  const topicsList = [...sub.topics];
  if (lesson?.topic && !topicsList.includes(lesson.topic)) topicsList.push(lesson.topic);

  openModal(
    isEdit ? 'Chỉnh sửa Tựa bài học' : 'Thêm Tựa bài học mới',
    `
      <div class="form-row">
        <div class="form-group">
          <label>Khối lớp</label>
          <select id="mLessonGrade" class="form-control">
            ${sub.grades.map((g) => `<option value="${g}" ${String(initGrade) === String(g) ? 'selected' : ''}>${escapeHtml(sub.name)} Lớp ${g}</option>`).join('')}
          </select>
        </div>
        <div class="form-group" style="grid-column:span 2;">
          <label>Chủ đề cố định (${escapeHtml(sub.name)})</label>
          <select id="mLessonTopic" class="form-control">
            ${topicsList.map((t) => `<option value="${escapeHtml(t)}" ${(lesson?.topic || topicsList[0]) === t ? 'selected' : ''}>${escapeHtml(t)}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="form-group">
        <label>Tên Tựa bài học (VD: Bài 1. Thông tin và dữ liệu)</label>
        <input id="mLessonTitle" class="form-control" placeholder="Nhập tên tựa bài học..." value="${escapeHtml(lesson?.title || '')}" />
      </div>
    `,
    `
      <button class="btn btn-outline" id="btnCancelLesson">Huỷ</button>
      <button class="btn btn-primary" id="btnSaveLesson">${isEdit ? 'Lưu thay đổi' : 'Thêm Tựa bài'}</button>
    `
  );

  $('btnCancelLesson').addEventListener('click', closeModal);
  $('btnSaveLesson').addEventListener('click', async () => {
    const grade = $('mLessonGrade').value;
    const topic = $('mLessonTopic').value;
    const title = $('mLessonTitle').value.trim();
    if (!title) return showToast('Vui lòng nhập tên Tựa bài học!', 'error');

    const oldTitle = lesson?.title;
    try {
      await api.saveLesson({
        id: lesson?.id,
        schoolYear: state.currentYear,
        subjectId: state.currentSubjectId,
        grade,
        topic,
        title,
        createdBy: state.user.username
      });

      // Nếu sửa tên Tựa bài, tự động cập nhật đồng bộ tên Tựa bài mới cho các YCCĐ và Câu hỏi đang gắn với tựa bài cũ
      if (isEdit && oldTitle && oldTitle !== title) {
        const linkedStds = state.standards.filter(
          (s) => String(s.grade) === String(grade) && s.lessonTitle === oldTitle
        );
        for (const s of linkedStds) {
          await api.saveStandard({ ...s, lessonTitle: title });
        }
        const linkedQs = state.questions.filter(
          (q) => String(q.grade) === String(grade) && q.lessonTitle === oldTitle
        );
        for (const q of linkedQs) {
          await api.saveQuestion({ ...q, lessonTitle: title });
        }
      }

      closeModal();
      showToast(isEdit ? 'Đã cập nhật Tựa bài học!' : 'Đã thêm Tựa bài học mới!', 'success');
      await reloadData();
    } catch (err) {
      showToast('Lỗi lưu Tựa bài: ' + err.message, 'error');
    }
  });
}

/* ==================== TAB 2B: ĐƠN VỊ KIẾN THỨC & YÊU CẦU CẦN ĐẠT (GẮN 1 TỰA BÀI TỪ DANH MỤC TỰA BÀI) ==================== */
function renderStandardsTab() {
  const sub = currentSubject();
  const { grade, topic, search } = state.stdFilter;
  const filtered = state.standards.filter((s) => {
    const okGrade = grade === 'all' || s.grade === grade;
    const okTopic = topic === 'all' || s.topic === topic;
    const q = search.trim().toLowerCase();
    const okSearch = !q ||
      s.topic.toLowerCase().includes(q) ||
      s.unit.toLowerCase().includes(q) ||
      String(s.lessonTitle || '').toLowerCase().includes(q) ||
      s.requirement.toLowerCase().includes(q);
    return okGrade && okTopic && okSearch;
  });

  const rowsHtml = filtered.length === 0
    ? `<tr><td colspan="7" style="text-align:center;color:var(--text-muted);padding:26px;">Không tìm thấy yêu cầu cần đạt nào. Hãy bấm <strong>"+ Thêm Yêu cầu cần đạt"</strong> hoặc <strong>"Upload PDF/CSV"</strong>.</td></tr>`
    : filtered.map((s, idx) => {
        const qCount = state.questions.filter((q) => q.standardId === s.id).length;
        const lessonBadge = s.lessonTitle
          ? `<div style="display:inline-block;background:#eef2ff;color:#4338ca;border:1px solid #c7d2fe;padding:4px 8px;border-radius:7px;font-size:12px;font-weight:600;line-height:1.35;white-space:normal;word-break:break-word;">📘 ${escapeHtml(s.lessonTitle)}</div>`
          : `<span style="color:var(--danger);font-size:12px;">(Chưa gán tựa bài)</span>`;
        return `
          <tr>
            <td style="text-align:center;">${idx + 1}</td>
            <td style="text-align:center;"><span class="badge badge-grade">Lớp ${escapeHtml(s.grade)}</span></td>
            <td style="font-size:12.5px;line-height:1.4;word-break:break-word;"><strong>${escapeHtml(s.topic)}</strong></td>
            <td style="font-size:12.5px;line-height:1.4;word-break:break-word;"><strong>${escapeHtml(s.unit)}</strong></td>
            <td>${lessonBadge}</td>
            <td style="font-size:13.5px;line-height:1.55;color:var(--text-main);word-break:break-word;">
              ${escapeHtml(s.requirement)}
              <span class="badge badge-th" style="margin-left:6px;">${qCount} câu</span>
            </td>
            <td style="white-space:nowrap;text-align:center;">
              <button class="btn btn-outline btn-sm btn-edit-std" data-id="${s.id}">Sửa</button>
              <button class="btn btn-danger btn-sm btn-del-std" data-id="${s.id}">Xoá</button>
            </td>
          </tr>
        `;
      }).join('');

  $('tabContent').innerHTML = `
    <div class="card">
      <div class="card-header">
        <h3 class="card-title">📚 Đơn vị kiến thức &amp; Yêu cầu cần đạt môn ${escapeHtml(sub.name)} (${filtered.length} mục)</h3>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn btn-outline" id="btnGoLessonsCatalog">📘 Quản lý Danh mục Tựa bài (${state.lessons.length})</button>
          <button class="btn btn-outline" id="btnUploadPdfStd">📤 Upload YCCĐ (PDF / CSV / JSON)</button>
          <button class="btn btn-primary" id="btnAddStd">+ Thêm Đơn vị kiến thức &amp; YCCĐ</button>
        </div>
      </div>

      <div class="toolbar">
        <select id="stdGradeFilter" class="form-control" style="width:155px;">
          <option value="all" ${grade === 'all' ? 'selected' : ''}>Tất cả khối lớp</option>
          ${sub.grades.map((g) => `<option value="${g}" ${grade === g ? 'selected' : ''}>Lớp ${g}</option>`).join('')}
        </select>
        <select id="stdTopicFilter" class="form-control" style="max-width:340px;">
          <option value="all" ${topic === 'all' ? 'selected' : ''}>-- Tất cả Chủ đề cố định (${sub.topics.length}) --</option>
          ${sub.topics.map((t) => `<option value="${escapeHtml(t)}" ${topic === t ? 'selected' : ''}>${escapeHtml(t)}</option>`).join('')}
        </select>
        <input type="text" id="stdSearchInput" class="form-control" style="max-width:280px;"
               placeholder="Tìm đơn vị kiến thức, tựa bài, YCCĐ..." value="${escapeHtml(search)}" />
      </div>

      <div class="table-wrap">
        <table class="data-table" style="table-layout:fixed;width:100%;min-width:920px;">
          <thead>
            <tr>
              <th style="width:42px;text-align:center;">TT</th>
              <th style="width:68px;text-align:center;">Lớp</th>
              <th style="width:14%;white-space:normal;">Chủ đề (Cố định)</th>
              <th style="width:13%;white-space:normal;">Đơn vị kiến thức</th>
              <th style="width:16%;white-space:normal;">Tựa bài học</th>
              <th style="width:43%;white-space:normal;">Yêu cầu cần đạt</th>
              <th style="width:108px;text-align:center;">Thao tác</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    </div>
  `;

  $('stdGradeFilter').addEventListener('change', (e) => { state.stdFilter.grade = e.target.value; renderStandardsTab(); });
  $('stdTopicFilter').addEventListener('change', (e) => { state.stdFilter.topic = e.target.value; renderStandardsTab(); });
  $('stdSearchInput').addEventListener('input', (e) => { state.stdFilter.search = e.target.value; renderStandardsTab(); });
  $('btnAddStd').addEventListener('click', () => openStandardModal(null));
  $('btnUploadPdfStd').addEventListener('click', openUploadStandardsModal);
  $('btnGoLessonsCatalog').addEventListener('click', () => {
    const navBtn = document.querySelector('.nav-item[data-tab="lessons"]');
    if (navBtn) navBtn.click();
  });

  document.querySelectorAll('.btn-edit-std').forEach((btn) => {
    btn.addEventListener('click', () => {
      const std = state.standards.find((s) => s.id === btn.dataset.id);
      if (std) openStandardModal(std);
    });
  });

  document.querySelectorAll('.btn-del-std').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!confirm('Bạn có chắc chắn muốn xoá Yêu cầu cần đạt này?')) return;
      try {
        await api.deleteStandard(btn.dataset.id);
        showToast('Đã xoá Yêu cầu cần đạt.', 'success');
        await reloadData();
      } catch (err) {
        showToast('Lỗi: ' + err.message, 'error');
      }
    });
  });
}

function openStandardModal(std) {
  const sub = currentSubject();
  const isEdit = Boolean(std);
  const initGrade = std?.grade || (state.stdFilter.grade !== 'all' ? state.stdFilter.grade : (sub.grades[0] || '6'));
  const topicsList = [...sub.topics];
  if (std?.topic && !topicsList.includes(std.topic)) topicsList.push(std.topic);

  const buildLessonSelectOptions = (g, currentLessonTitle) => {
    const catalog = getLessonCatalogForGrade(g);
    const hasCurrent = currentLessonTitle && catalog.some((x) => x.title === currentLessonTitle);
    const list = hasCurrent || !currentLessonTitle
      ? catalog
      : [{ title: currentLessonTitle, topic: std?.topic || '' }, ...catalog];

    if (list.length === 0) {
      return '<option value="">-- Chưa có Tựa bài cho lớp này (Bấm "+ Thêm nhanh Tựa bài" bên dưới) --</option>';
    }
    return list.map((item) => `
      <option value="${escapeHtml(item.title)}" ${item.title === currentLessonTitle ? 'selected' : ''}>
        ${escapeHtml(item.title)}
      </option>
    `).join('');
  };

  openModal(
    isEdit ? 'Chỉnh sửa Đơn vị kiến thức & Yêu cầu cần đạt' : 'Thêm Đơn vị kiến thức & Yêu cầu cần đạt mới',
    `
      <div class="form-row">
        <div class="form-group">
          <label>1. Khối lớp</label>
          <select id="mStdGrade" class="form-control">
            ${sub.grades.map((g) => `<option value="${g}" ${String(initGrade) === String(g) ? 'selected' : ''}>${escapeHtml(sub.name)} Lớp ${g}</option>`).join('')}
          </select>
        </div>
        <div class="form-group" style="grid-column:span 2;">
          <label>2. Chủ đề (Chọn từ danh sách cố định của môn ${escapeHtml(sub.name)})</label>
          <select id="mStdTopic" class="form-control">
            ${topicsList.map((t) => `<option value="${escapeHtml(t)}" ${(std?.topic || topicsList[0]) === t ? 'selected' : ''}>${escapeHtml(t)}</option>`).join('')}
          </select>
        </div>
      </div>

      <div class="form-group">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
          <label style="margin-bottom:0;">3. Chọn Tựa bài học (lấy từ Danh mục Tựa bài)</label>
          <button type="button" class="btn btn-outline btn-sm" id="btnQuickAddLessonInStd" style="padding:2px 8px;font-size:11.5px;">+ Thêm nhanh Tựa bài mới</button>
        </div>
        <select id="mStdLessonTitle" class="form-control">
          ${buildLessonSelectOptions(initGrade, std?.lessonTitle || '')}
        </select>
      </div>

      <div class="form-group">
        <label>4. Nội dung / Đơn vị kiến thức (dùng trong Ma trận đề kiểm tra)</label>
        <input id="mStdUnit" class="form-control" placeholder="VD: Thông tin và dữ liệu" value="${escapeHtml(std?.unit || '')}" />
      </div>

      <div class="form-group">
        <label>5. Yêu cầu cần đạt</label>
        <textarea id="mStdReq" class="form-control" rows="4" placeholder="Nhập chi tiết yêu cầu cần đạt...">${escapeHtml(std?.requirement || '')}</textarea>
      </div>
    `,
    `
      <button class="btn btn-outline" id="btnCancelStd">Huỷ</button>
      <button class="btn btn-primary" id="btnSaveStd">${isEdit ? 'Lưu thay đổi' : 'Thêm mới'}</button>
    `
  );

  const autoFillUnitFromLesson = () => {
    const lessonVal = $('mStdLessonTitle').value;
    if (lessonVal && !$('mStdUnit').value.trim()) {
      $('mStdUnit').value = lessonVal.replace(/^Bài\s+\d+[a-zA-Z]?\.\s*/i, '').trim() || lessonVal;
    }
  };

  $('mStdGrade').addEventListener('change', (e) => {
    $('mStdLessonTitle').innerHTML = buildLessonSelectOptions(e.target.value, '');
  });

  $('mStdLessonTitle').addEventListener('change', autoFillUnitFromLesson);

  $('btnQuickAddLessonInStd').addEventListener('click', async () => {
    const g = $('mStdGrade').value;
    const t = $('mStdTopic').value;
    const newTitle = prompt(`Nhập tên Tựa bài học mới cho Lớp ${g} (VD: Bài 1. Thông tin và dữ liệu):`);
    if (!newTitle || !newTitle.trim()) return;
    const cleanTitle = newTitle.trim();
    try {
      await api.saveLesson({
        schoolYear: state.currentYear,
        subjectId: state.currentSubjectId,
        grade: g,
        topic: t,
        title: cleanTitle,
        createdBy: state.user.username
      });
      const latest = await api.getAllData(state.currentYear, state.currentSubjectId);
      state.lessons = latest.lessons || [];
      $('mStdLessonTitle').innerHTML = buildLessonSelectOptions(g, cleanTitle);
      autoFillUnitFromLesson();
      showToast(`Đã thêm Tựa bài "${cleanTitle}" vào Danh mục Tựa bài!`, 'success');
    } catch (err) {
      showToast('Lỗi thêm Tựa bài: ' + err.message, 'error');
    }
  });

  $('btnCancelStd').addEventListener('click', closeModal);
  $('btnSaveStd').addEventListener('click', async () => {
    const grade = $('mStdGrade').value;
    const topic = $('mStdTopic').value;
    const lessonTitle = $('mStdLessonTitle').value.trim();
    const unit = $('mStdUnit').value.trim();
    const requirement = $('mStdReq').value.trim();
    if (!topic || !lessonTitle || !unit || !requirement) {
      showToast('Vui lòng chọn Chủ đề, Tựa bài học và nhập đầy đủ Đơn vị kiến thức, Yêu cầu cần đạt!', 'error');
      return;
    }
    try {
      const savedStd = await api.saveStandard({
        id: std?.id,
        schoolYear: state.currentYear,
        subjectId: state.currentSubjectId,
        grade,
        topic,
        unit,
        lessonTitle,
        requirement,
        createdBy: state.user.username
      });

      // Đồng bộ lessonTitle và unit cho các câu hỏi thuộc Yêu cầu cần đạt này
      if (isEdit && std?.id) {
        const linkedQs = state.questions.filter((q) => q.standardId === std.id);
        for (const q of linkedQs) {
          if (q.lessonTitle !== lessonTitle || q.unit !== unit) {
            await api.saveQuestion({ ...q, unit, lessonTitle });
          }
        }
      }

      closeModal();
      showToast(isEdit ? 'Đã cập nhật Đơn vị kiến thức & Yêu cầu cần đạt.' : 'Đã thêm Đơn vị kiến thức & Yêu cầu cần đạt mới.', 'success');
      await reloadData();
    } catch (err) {
      showToast('Lỗi lưu dữ liệu: ' + err.message, 'error');
    }
  });
}

function openUploadLessonTitlesModal() {
  const sub = currentSubject();
  let parsedLessons = [];

  openModal(
    `📊 Upload Tựa bài học từ Excel theo mẫu "Ten bai tin hoc.xlsx" (${sub.name})`,
    `
      <div class="alert alert-info" style="font-size:12.5px;">
        Hỗ trợ đọc trực tiếp file Excel phân phối chương trình <strong>Ten bai tin hoc.xlsx</strong> (hoặc <code>.xls</code>, <code>.csv</code>):<br/>
        • Tự động bóc tách các cột <strong>Tiết | Tựa bài học (Bài 1..., Bài 2...)</strong> trên tất cả các sheet <strong>Lớp 6, Lớp 7, Lớp 8, Lớp 9</strong>.<br/>
        • Tự động gộp các tiết trùng tên bài, bỏ qua dòng <em>Ôn tập / Kiểm tra</em> và lưu vào <strong>Danh mục Tựa bài học</strong>.
      </div>
      <div class="form-row">
        <div class="form-group" style="grid-column:span 2;">
          <label>Chọn file Excel (.xlsx, .xls, .csv) theo mẫu Ten bai tin hoc.xlsx</label>
          <input type="file" id="uploadExcelTitleFile" class="form-control" accept=".xlsx,.xls,.csv,.txt" />
        </div>
        <div class="form-group">
          <label>Lớp mặc định (nếu sheet không ghi lớp)</label>
          <select id="uploadExcelDefGrade" class="form-control">
            ${sub.grades.map((g) => `<option value="${g}">Lớp ${g}</option>`).join('')}
          </select>
        </div>
      </div>
      <div id="excelTitlesPreviewArea" style="margin-top:10px;"></div>
    `,
    `
      <button class="btn btn-outline" id="btnCancelExcelTitles">Đóng</button>
      <button class="btn btn-success" id="btnConfirmExcelTitles" disabled>✅ Xác nhận nạp vào Danh mục Tựa bài</button>
    `,
    'modal-xl'
  );

  $('btnCancelExcelTitles').addEventListener('click', closeModal);

  $('uploadExcelTitleFile').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const area = $('excelTitlesPreviewArea');
    area.innerHTML = '<div class="alert alert-info">⏳ Đang đọc các sheet trong file Excel và lọc danh sách Tựa bài học...</div>';
    $('btnConfirmExcelTitles').disabled = true;

    try {
      parsedLessons = await parseLessonTitlesExcel(file, $('uploadExcelDefGrade').value, sub.topics);
      if (parsedLessons.length === 0) {
        area.innerHTML = '<div class="alert alert-warning">Không tìm thấy dòng nào có định dạng <code>Bài 1. ...</code> trong file. Vui lòng kiểm tra lại!</div>';
        return;
      }

      area.innerHTML = `
        <div class="alert alert-success">
          Đã trích xuất thành công <strong>${parsedLessons.length}</strong> Tựa bài học không trùng lặp! Bạn có thể kiểm tra hoặc chỉnh sửa tên Tựa bài &amp; Chủ đề trước khi nạp vào Danh mục Tựa bài:
        </div>
        <div class="table-wrap" style="max-height:340px;overflow-y:auto;">
          <table class="data-table">
            <thead>
              <tr>
                <th style="width:36px;">Chọn</th>
                <th style="width:95px;">Khối lớp</th>
                <th style="width:42%;">Tựa bài học</th>
                <th>Chủ đề cố định</th>
              </tr>
            </thead>
            <tbody>
              ${parsedLessons.map((item, i) => `
                <tr>
                  <td style="text-align:center;"><input type="checkbox" class="chk-xl-lesson" data-idx="${i}" checked /></td>
                  <td>
                    <select class="form-control xl-grade-sel" data-idx="${i}" style="font-size:12px;padding:5px;">
                      ${sub.grades.map((g) => `<option value="${g}" ${String(item.grade) === String(g) ? 'selected' : ''}>Lớp ${g}</option>`).join('')}
                    </select>
                  </td>
                  <td>
                    <input class="form-control xl-title-inp" data-idx="${i}" style="font-size:12.5px;padding:5px 8px;font-weight:700;" value="${escapeHtml(item.title || item.unit)}" />
                  </td>
                  <td>
                    <select class="form-control xl-topic-sel" data-idx="${i}" style="font-size:12px;padding:5px;">
                      ${sub.topics.map((t) => `<option value="${escapeHtml(t)}" ${t === item.topic ? 'selected' : ''}>${escapeHtml(t)}</option>`).join('')}
                    </select>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `;
      $('btnConfirmExcelTitles').disabled = false;
    } catch (err) {
      area.innerHTML = `<div class="alert alert-danger">Lỗi đọc file Excel: ${escapeHtml(err.message)}</div>`;
    }
  });

  $('btnConfirmExcelTitles').addEventListener('click', async () => {
    const idxs = Array.from(document.querySelectorAll('.chk-xl-lesson:checked')).map((el) => Number(el.dataset.idx));
    if (idxs.length === 0) return showToast('Chưa chọn tựa bài nào để nạp!', 'error');

    const toSave = [];
    for (const i of idxs) {
      const grade = document.querySelector(`.xl-grade-sel[data-idx="${i}"]`).value;
      const title = document.querySelector(`.xl-title-inp[data-idx="${i}"]`).value.trim();
      const topic = document.querySelector(`.xl-topic-sel[data-idx="${i}"]`).value;
      if (!title) continue;
      toSave.push({
        schoolYear: state.currentYear,
        subjectId: state.currentSubjectId,
        grade,
        topic,
        title,
        createdBy: state.user.username
      });
    }

    try {
      const res = await api.bulkSaveLessons(toSave);
      closeModal();
      showToast(`Đã nạp thành công ${res?.added ?? toSave.length} Tựa bài học vào Danh mục Tựa bài!`, 'success');
      await reloadData();
    } catch (err) {
      showToast('Lỗi lưu Tựa bài: ' + err.message, 'error');
    }
  });
}

function openUploadStandardsModal() {
  const sub = currentSubject();
  const cfg = getConfig();
  const profiles = cfg.geminiProfiles || [];
  let rawParsedCache = [];
  let parsedPreview = [];

  openModal(
    `📤 Upload Yêu cầu cần đạt từ PDF / CSV / JSON (${sub.name}) — AI tự gợi ý Bài học, Đơn vị KT & Chủ đề`,
    `
      <div class="alert alert-info" style="font-size:12.5px;">
        Hỗ trợ đọc trực tiếp file <strong>.pdf</strong> (CTGDPT 2018), <strong>.csv</strong> hoặc <strong>.json</strong>.<br/>
        🤖 <strong>AI tự động phân tích 100% từng Yêu cầu cần đạt</strong> (chia nhỏ từng nhóm 20 câu) và gợi ý chính xác vào đúng <strong>Chủ đề cố định</strong>, <strong>Tựa bài học</strong> và <strong>Đơn vị kiến thức</strong>!
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>1. Chọn file tải lên (.pdf, .csv, .json, .txt)</label>
          <input type="file" id="uploadStdFile" class="form-control" accept=".pdf,.csv,.json,.txt" />
        </div>
        <div class="form-group">
          <label>2. Khối lớp mặc định</label>
          <select id="uploadDefaultGrade" class="form-control">
            ${sub.grades.map((g) => `<option value="${g}">Lớp ${g}</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label>3. Cấu hình AI gợi ý (khuyên dùng Groq / Gemini)</label>
          <select id="uploadStdAiProfile" class="form-control">
            ${profiles.map((p) => `<option value="${escapeHtml(p.id)}" ${p.id === cfg.activeProfileId ? 'selected' : ''}>${escapeHtml(p.name)} [${escapeHtml(p.model)}]</option>`).join('')}
          </select>
        </div>
      </div>
      <div style="margin-bottom:8px;">
        <button type="button" class="btn btn-ai btn-sm hidden" id="btnRerunStdAi">🤖 Chạy lại AI gợi ý với cấu hình vừa chọn</button>
      </div>
      <div id="uploadPreviewArea" style="margin-top:8px;"></div>
    `,
    `
      <button class="btn btn-outline" id="btnCancelUpload">Đóng</button>
      <button class="btn btn-primary" id="btnConfirmImportStd" disabled>✅ Lưu danh sách vào năm học ${escapeHtml(state.currentYear)}</button>
    `,
    'modal-xl'
  );

  $('btnCancelUpload').addEventListener('click', closeModal);

  const runAiClassificationAndRender = async () => {
    if (!rawParsedCache.length) return;
    const area = $('uploadPreviewArea');
    $('btnConfirmImportStd').disabled = true;

    const lessonsCatalogByGrade = {};
    const uniqueGrades = Array.from(new Set(rawParsedCache.map((x) => String(x.grade))));
    uniqueGrades.forEach((g) => {
      lessonsCatalogByGrade[g] = getLessonCatalogForGrade(g);
    });

    const aiRes = await classifyStandardsWithAI({
      parsedStandards: rawParsedCache,
      lessonsCatalogByGrade,
      subjectTopics: sub.topics,
      subjectName: sub.name,
      profileId: $('uploadStdAiProfile').value,
      onProgress: (msg) => {
        area.innerHTML = `<div class="alert alert-info">${escapeHtml(msg)}</div>`;
      }
    });
    parsedPreview = aiRes.items;
    $('btnRerunStdAi').classList.remove('hidden');

    const bannerClass = aiRes.usedRealAi ? 'alert-success' : 'alert-warning';
    const bannerExtra = aiRes.usedRealAi
      ? `<strong>🤖 ${escapeHtml(aiRes.providerName)}</strong> đã phân tích và gắn sẵn <strong>Chủ đề</strong>, <strong>Tựa bài học</strong> và <strong>Đơn vị kiến thức</strong> cho 100% các dòng!`
      : `<strong>⚠️ AI trực tuyến chưa chạy được</strong> (${escapeHtml(aiRes.aiError || 'Chưa có API Key Groq/Gemini/OpenRouter')}) — đang tạm dùng <strong>NLP nội bộ</strong>. Thầy nên chọn cấu hình có API Key miễn phí (Groq / Gemini) ở mục 3 rồi bấm <em>"🤖 Chạy lại AI gợi ý"</em> để đạt độ chính xác cao nhất!`;

    area.innerHTML = `
      <div class="alert ${bannerClass}" style="font-size:12.5px;">
        Đã trích xuất <strong>${parsedPreview.length}</strong> Yêu cầu cần đạt. ${bannerExtra}
      </div>
      <div class="table-wrap" style="max-height:380px;overflow-y:auto;">
        <table class="data-table">
          <thead>
            <tr>
              <th style="width:34px;text-align:center;">Chọn</th>
              <th style="width:66px;text-align:center;">Lớp</th>
              <th style="width:20%;">🤖 Chủ đề cố định</th>
              <th style="width:24%;">🤖 Tựa bài học</th>
              <th style="width:17%;">🤖 Đơn vị kiến thức</th>
              <th>Yêu cầu cần đạt</th>
            </tr>
          </thead>
          <tbody>
            ${parsedPreview.map((item, i) => {
              const gLessons = lessonsCatalogByGrade[String(item.grade)] || [];
              const hasMatchedLesson = item.lessonTitle && gLessons.some((l) => l.title === item.lessonTitle);
              const lessonOpts = hasMatchedLesson || !item.lessonTitle
                ? gLessons
                : [{ title: item.lessonTitle, topic: item.topic }, ...gLessons];

              return `
                <tr>
                  <td style="text-align:center;"><input type="checkbox" class="chk-imp-std" data-idx="${i}" checked /></td>
                  <td style="text-align:center;"><span class="badge badge-grade">Lớp ${escapeHtml(item.grade)}</span></td>
                  <td>
                    <select class="form-control imp-std-topic-sel" data-idx="${i}" style="font-size:12px;padding:5px;">
                      ${sub.topics.map((t) => `<option value="${escapeHtml(t)}" ${t === item.topic ? 'selected' : ''}>${escapeHtml(t)}</option>`).join('')}
                    </select>
                  </td>
                  <td>
                    <select class="form-control imp-std-lesson-sel" data-idx="${i}" data-grade="${escapeHtml(item.grade)}" style="font-size:12px;padding:5px;font-weight:600;color:var(--primary);">
                      ${lessonOpts.length > 0
                        ? lessonOpts.map((l) => `<option value="${escapeHtml(l.title)}" ${l.title === item.lessonTitle ? 'selected' : ''}>${escapeHtml(l.title)}</option>`).join('')
                        : `<option value="${escapeHtml(item.unit)}">${escapeHtml(item.unit)}</option>`
                      }
                    </select>
                  </td>
                  <td>
                    <input class="form-control imp-std-unit-inp" data-idx="${i}" style="font-size:12px;padding:5px 7px;" value="${escapeHtml(item.unit)}" />
                  </td>
                  <td style="font-size:12.5px;line-height:1.45;">
                    <div>${escapeHtml(item.requirement)}</div>
                    ${item.aiReason ? `<div style="font-size:11px;color:#4f46e5;background:#eef2ff;padding:2px 6px;border-radius:5px;display:inline-block;margin-top:4px;">${escapeHtml(item.aiReason)}</div>` : ''}
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;

    // Khi giáo viên đổi Tựa bài trên 1 dòng -> tự động đồng bộ Chủ đề & Đơn vị kiến thức tương ứng
    document.querySelectorAll('.imp-std-lesson-sel').forEach((sel) => {
      sel.addEventListener('change', (ev) => {
        const idx = ev.target.dataset.idx;
        const g = ev.target.dataset.grade;
        const chosenTitle = ev.target.value;
        const lessonObj = (lessonsCatalogByGrade[g] || []).find((l) => l.title === chosenTitle);
        if (lessonObj?.topic && sub.topics.includes(lessonObj.topic)) {
          const topicSel = document.querySelector(`.imp-std-topic-sel[data-idx="${idx}"]`);
          if (topicSel) topicSel.value = lessonObj.topic;
        }
        const unitInp = document.querySelector(`.imp-std-unit-inp[data-idx="${idx}"]`);
        if (unitInp) {
          unitInp.value = chosenTitle.replace(/^Bài\s+\d+[a-zA-Z]?\s*[.:-]\s*/i, '').trim() || chosenTitle;
        }
      });
    });

    $('btnConfirmImportStd').disabled = false;
  };

  $('uploadStdFile').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const area = $('uploadPreviewArea');
    area.innerHTML = '<div class="alert alert-info">⏳ Đang đọc file và tách danh sách Yêu cầu cần đạt...</div>';
    $('btnConfirmImportStd').disabled = true;

    try {
      rawParsedCache = await parseCurriculumFile(file, $('uploadDefaultGrade').value);
      if (rawParsedCache.length === 0) {
        area.innerHTML = '<div class="alert alert-warning">Không trích xuất được dòng yêu cầu cần đạt nào.</div>';
        return;
      }
      await runAiClassificationAndRender();
    } catch (err) {
      area.innerHTML = `<div class="alert alert-danger">Lỗi đọc file: ${escapeHtml(err.message)}</div>`;
      $('btnConfirmImportStd').disabled = true;
    }
  });

  $('btnRerunStdAi').addEventListener('click', runAiClassificationAndRender);

  $('btnConfirmImportStd').addEventListener('click', async () => {
    const checkedIdxs = Array.from(document.querySelectorAll('.chk-imp-std:checked')).map((el) => Number(el.dataset.idx));
    const toSave = checkedIdxs.map((i) => {
      const base = parsedPreview[i];
      const topic = document.querySelector(`.imp-std-topic-sel[data-idx="${i}"]`)?.value || base.topic;
      const lessonTitle = document.querySelector(`.imp-std-lesson-sel[data-idx="${i}"]`)?.value || base.lessonTitle || base.unit;
      const unit = document.querySelector(`.imp-std-unit-inp[data-idx="${i}"]`)?.value.trim() || base.unit;
      return {
        grade: base.grade,
        topic,
        unit,
        lessonTitle,
        requirement: base.requirement,
        schoolYear: state.currentYear,
        subjectId: state.currentSubjectId,
        createdBy: state.user.username
      };
    });
    if (toSave.length === 0) return showToast('Chưa chọn mục nào!', 'error');
    try {
      await api.bulkSaveStandards(toSave);
      closeModal();
      showToast(`Đã nhập ${toSave.length} Yêu cầu cần đạt (kèm Tựa bài, Đơn vị KT & Chủ đề AI gợi ý)!`, 'success');
      await reloadData();
    } catch (err) {
      showToast('Lỗi nhập dữ liệu: ' + err.message, 'error');
    }
  });
}

/* ==================== TAB 3: NGÂN HÀNG CÂU HỎI, WORD IMPORT + AI & ĐÚNG/SAI ==================== */
function renderQuestionsTab() {
  const sub = currentSubject();
  const { grade, standardId, level, type, search, sortOrder = 'newest', pageSize = 20, page = 1 } = state.qFilter;
  const gradeStandards = state.standards.filter((s) => String(s.grade) === String(grade));
  const selectedStdObj = standardId ? gradeStandards.find((s) => s.id === standardId) : null;

  const topicGroups = new Map();
  gradeStandards.forEach((s) => {
    const key = `${s.topic} — ${s.unit}`;
    if (!topicGroups.has(key)) topicGroups.set(key, []);
    topicGroups.get(key).push(s);
  });

  const stdOptionsHtml = `<option value="">-- Tất cả Yêu cầu cần đạt Lớp ${grade} (${gradeStandards.length}) --</option>` +
    Array.from(topicGroups.entries()).map(([groupLabel, items]) => `
      <optgroup label="${escapeHtml(groupLabel)}">
        ${items.map((s) => `
          <option value="${s.id}" ${s.id === standardId ? 'selected' : ''}>
            ${escapeHtml(s.requirement.length > 105 ? s.requirement.slice(0, 102) + '...' : s.requirement)}
          </option>
        `).join('')}
      </optgroup>
    `).join('');

  const filteredQs = state.questions.filter((q) => {
    if (String(q.grade) !== String(grade)) return false;
    if (standardId) {
      const sameId = String(q.standardId || '').trim() === String(standardId).trim();
      const sameReq = selectedStdObj &&
        String(q.requirement || '').trim().toLowerCase() === String(selectedStdObj.requirement || '').trim().toLowerCase();
      if (!sameId && !sameReq) return false;
    }
    if (level !== 'all' && q.level !== level) return false;
    if (type !== 'all' && q.type !== type) return false;
    const kw = search.trim().toLowerCase();
    if (kw && !q.content.toLowerCase().includes(kw) && !q.unit.toLowerCase().includes(kw)) return false;
    return true;
  }).sort((a, b) => {
    const ta = new Date(a.createdAt || a.updatedAt || 0).getTime() || 0;
    const tb = new Date(b.createdAt || b.updatedAt || 0).getTime() || 0;
    return sortOrder === 'oldest' ? ta - tb : tb - ta;
  });

  // Phân trang (10, 20, 50, 100 câu/trang)
  const totalPages = Math.max(1, Math.ceil(filteredQs.length / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  state.qFilter.page = safePage;
  const startIdx = (safePage - 1) * pageSize;
  const pageQs = filteredQs.slice(startIdx, startIdx + pageSize);

  // Giữ lại các ID đã tick vẫn còn trong danh sách lọc
  const validIdSet = new Set(filteredQs.map((q) => q.id));
  state.selectedQIds.forEach((id) => { if (!validIdSet.has(id)) state.selectedQIds.delete(id); });
  const allPageChecked = pageQs.length > 0 && pageQs.every((q) => state.selectedQIds.has(q.id));

  const rowsHtml = pageQs.length === 0
    ? `<tr><td colspan="7" style="text-align:center;color:var(--text-muted);padding:26px;">Chưa có câu hỏi nào khớp bộ lọc. Hãy nhấn <strong>"+ Thêm câu hỏi"</strong>, <strong>"📤 Upload Word (.docx)"</strong>, <strong>"🌐 Lấy từ Internet"</strong> hoặc <strong>"✨ Sinh câu hỏi bằng AI"</strong>!</td></tr>`
    : pageQs.map((q, idx) => {
        const lvl = LEVELS[q.level] || { short: q.level, badgeClass: 'badge-grade' };
        const qTypeInfo = QUESTION_TYPES[q.type] || { short: q.type, badgeClass: 'badge-tn' };

        let bodyPreview = '';
        if (q.type === 'TNKQ' && Array.isArray(q.options) && q.options.length > 0) {
          bodyPreview = `<div style="margin-top:6px;font-size:12.5px;color:#475569;">
            ${q.options.map((o, i) => {
              const letter = ['A', 'B', 'C', 'D'][i];
              const isCorrect = q.correctAnswer === letter;
              return `<div style="${isCorrect ? 'color:#047857;font-weight:700;' : ''}">${letter}. ${escapeHtml(o)} ${isCorrect ? '✓' : ''}</div>`;
            }).join('')}
          </div>`;
        } else if (q.type === 'TNDS') {
          const isFalse = /^s/i.test(String(q.correctAnswer || '').trim());
          bodyPreview = `<div style="margin-top:6px;font-size:12.5px;">
            <strong>Đáp án:</strong>
            <span class="badge ${isFalse ? 'badge-vdc' : 'badge-th'}" style="margin-left:4px;">${isFalse ? 'Sai (S)' : 'Đúng (Đ)'}</span>
          </div>`;
        } else {
          bodyPreview = `<div style="margin-top:6px;font-size:12.5px;color:#047857;"><strong>Đáp án gợi ý:</strong> ${escapeHtml(q.correctAnswer)}</div>`;
        }

        const uploaderUser = state.users.find((u) => u.username === q.createdBy);
        const uploaderName = q.createdByName || uploaderUser?.fullName || q.createdBy || 'Chưa rõ';
        const uploadTime = formatDateTimeVN(q.createdAt || q.updatedAt);

        return `
          <tr>
            <td style="text-align:center;">
              <input type="checkbox" class="chk-select-q" data-id="${escapeHtml(q.id)}" ${state.selectedQIds.has(q.id) ? 'checked' : ''} />
            </td>
            <td style="text-align:center;">${startIdx + idx + 1}</td>
            <td>
              <div style="font-weight:600;color:var(--text-main);">${escapeHtml(q.content)}</div>
              ${bodyPreview}
              <div style="margin-top:6px;font-size:11.5px;color:#64748b;">
                👤 Giáo viên đưa lên: <strong>${escapeHtml(uploaderName)}</strong> &nbsp;•&nbsp; 🕒 ${escapeHtml(uploadTime)}
              </div>
            </td>
            <td style="font-size:12.5px;">
              ${q.lessonTitle ? `<div style="margin-bottom:2px;"><span class="badge badge-tn">📘 ${escapeHtml(q.lessonTitle)}</span></div>` : ''}
              <div><strong>Đơn vị KT: ${escapeHtml(q.unit)}</strong></div>
              <div style="color:var(--text-muted);margin-top:2px;">${escapeHtml(q.requirement)}</div>
            </td>
            <td><span class="badge ${lvl.badgeClass}">${lvl.short}</span></td>
            <td><span class="badge ${qTypeInfo.badgeClass}">${qTypeInfo.short}</span></td>
            <td style="white-space:nowrap;">
              <button class="btn btn-outline btn-sm btn-edit-q" data-id="${q.id}">Sửa</button>
              <button class="btn btn-danger btn-sm btn-del-q" data-id="${q.id}">Xoá</button>
            </td>
          </tr>
        `;
      }).join('');

  $('tabContent').innerHTML = `
    <div class="card">
      <div class="card-header">
        <h3 class="card-title">Bộ lọc Yêu cầu cần đạt & Mức độ nhận thức (${escapeHtml(sub.name)})</h3>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn btn-outline" id="btnOpenInternetImport">🌐 Lấy câu hỏi từ Internet</button>
          <button class="btn btn-outline" id="btnUploadWordQ">📤 Upload Word (.docx)</button>
          <button class="btn btn-ai" id="btnOpenAiGen">✨ Sinh câu hỏi bằng AI</button>
          <button class="btn btn-primary" id="btnAddQuestion">+ Thêm câu hỏi</button>
        </div>
      </div>

      <div class="form-row" style="margin-bottom:12px;">
        <div class="form-group" style="margin-bottom:0;">
          <label>1. Chọn Khối lớp (${escapeHtml(sub.bookSeries)})</label>
          <select id="qGradeFilter" class="form-control">
            ${sub.grades.map((g) => `<option value="${g}" ${grade === g ? 'selected' : ''}>${escapeHtml(sub.name)} Lớp ${g}</option>`).join('')}
          </select>
        </div>
        <div class="form-group" style="margin-bottom:0;grid-column:span 2;">
          <label>2. Chọn Yêu cầu cần đạt (Combo box)</label>
          <select id="qStdFilter" class="form-control">${stdOptionsHtml}</select>
        </div>
      </div>

      <div class="form-row">
        <div class="form-group" style="margin-bottom:0;">
          <label>3. Mức độ câu hỏi</label>
          <select id="qLevelFilter" class="form-control">
            <option value="all" ${level === 'all' ? 'selected' : ''}>Tất cả mức độ</option>
            <option value="NB" ${level === 'NB' ? 'selected' : ''}>Biết (Nhận biết)</option>
            <option value="TH" ${level === 'TH' ? 'selected' : ''}>Hiểu (Thông hiểu)</option>
            <option value="VD" ${level === 'VD' ? 'selected' : ''}>Vận dụng</option>
            <option value="VDC" ${level === 'VDC' ? 'selected' : ''}>Vận dụng cao</option>
          </select>
        </div>
        <div class="form-group" style="margin-bottom:0;">
          <label>4. Loại câu hỏi</label>
          <select id="qTypeFilter" class="form-control">
            <option value="all" ${type === 'all' ? 'selected' : ''}>Tất cả (TNKQ, Đúng/Sai, Tự luận)</option>
            <option value="TNKQ" ${type === 'TNKQ' ? 'selected' : ''}>Trắc nghiệm (A, B, C, D)</option>
            <option value="TNDS" ${type === 'TNDS' ? 'selected' : ''}>Trắc nghiệm Đúng / Sai (Đ/S)</option>
            <option value="TL" ${type === 'TL' ? 'selected' : ''}>Tự luận (TL)</option>
          </select>
        </div>
        <div class="form-group" style="margin-bottom:0;">
          <label>5. Sắp xếp theo thời gian</label>
          <select id="qSortOrder" class="form-control">
            <option value="newest" ${sortOrder === 'newest' ? 'selected' : ''}>🕒 Mới nhất lên đầu</option>
            <option value="oldest" ${sortOrder === 'oldest' ? 'selected' : ''}>🕒 Cũ nhất lên đầu</option>
          </select>
        </div>
        <div class="form-group" style="margin-bottom:0;">
          <label>Tìm kiếm nội dung</label>
          <input type="text" id="qSearchInput" class="form-control" placeholder="Nhập từ khóa..." value="${escapeHtml(search)}" />
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
          <h3 class="card-title">Danh sách câu hỏi (${filteredQs.length} câu)</h3>
          <div style="display:flex;align-items:center;gap:6px;">
            <label style="font-size:12.5px;color:var(--text-muted);font-weight:600;">Hiển thị:</label>
            <select id="qPageSize" class="form-control" style="width:92px;padding:5px 8px;font-size:12.5px;">
              ${[10, 20, 50, 100].map((sz) => `<option value="${sz}" ${pageSize === sz ? 'selected' : ''}>${sz} câu</option>`).join('')}
            </select>
          </div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn btn-success btn-sm" id="btnExportFilteredQsWord" ${filteredQs.length === 0 ? 'disabled' : ''}>
            ⬇️ Xuất Word (${filteredQs.length} câu${selectedStdObj ? ' theo YCCĐ' : ''})
          </button>
          <button class="btn btn-danger btn-sm" id="btnDeleteSelectedQs" ${state.selectedQIds.size === 0 ? 'disabled' : ''}>
            🗑️ Xoá đã chọn (${state.selectedQIds.size})
          </button>
          <button class="btn btn-outline btn-sm" id="btnDeleteAllFilteredQs" style="color:var(--danger);border-color:#fca5a5;" ${filteredQs.length === 0 ? 'disabled' : ''}>
            🔥 Xoá tất cả (${filteredQs.length} câu đang lọc)
          </button>
        </div>
      </div>

      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th style="width:36px;text-align:center;">
                <input type="checkbox" id="chkSelectAllPageQs" title="Chọn tất cả câu trên trang này" ${allPageChecked ? 'checked' : ''} />
              </th>
              <th style="width:45px;">TT</th>
              <th style="width:43%;">Nội dung câu hỏi & Đáp án</th>
              <th style="width:24%;">Đơn vị kiến thức / YCCĐ</th>
              <th style="width:96px;">Mức độ</th>
              <th style="width:86px;">Loại</th>
              <th style="width:110px;">Thao tác</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>

      <!-- THANH PHÂN TRANG -->
      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:14px;flex-wrap:wrap;gap:10px;">
        <div style="font-size:12.5px;color:var(--text-muted);">
          Đang hiển thị <strong>${filteredQs.length === 0 ? 0 : startIdx + 1}–${Math.min(startIdx + pageSize, filteredQs.length)}</strong> trên tổng số <strong>${filteredQs.length}</strong> câu hỏi (Trang ${safePage}/${totalPages})
        </div>
        <div style="display:flex;gap:6px;">
          <button class="btn btn-outline btn-sm" id="btnPrevPageQ" ${safePage <= 1 ? 'disabled' : ''}>← Trang trước</button>
          <button class="btn btn-outline btn-sm" id="btnNextPageQ" ${safePage >= totalPages ? 'disabled' : ''}>Trang sau →</button>
        </div>
      </div>
    </div>
  `;

  $('qGradeFilter').addEventListener('change', (e) => { state.qFilter.grade = e.target.value; state.qFilter.standardId = ''; state.qFilter.page = 1; state.selectedQIds.clear(); renderQuestionsTab(); });
  $('qStdFilter').addEventListener('change', (e) => { state.qFilter.standardId = e.target.value; state.qFilter.page = 1; state.selectedQIds.clear(); renderQuestionsTab(); });
  $('qLevelFilter').addEventListener('change', (e) => { state.qFilter.level = e.target.value; state.qFilter.page = 1; renderQuestionsTab(); });
  $('qTypeFilter').addEventListener('change', (e) => { state.qFilter.type = e.target.value; state.qFilter.page = 1; renderQuestionsTab(); });
  $('qSortOrder').addEventListener('change', (e) => { state.qFilter.sortOrder = e.target.value; state.qFilter.page = 1; renderQuestionsTab(); });
  $('qPageSize').addEventListener('change', (e) => { state.qFilter.pageSize = Number(e.target.value) || 20; state.qFilter.page = 1; renderQuestionsTab(); });
  $('qSearchInput').addEventListener('input', (e) => { state.qFilter.search = e.target.value; state.qFilter.page = 1; renderQuestionsTab(); });

  $('btnPrevPageQ').addEventListener('click', () => { if (state.qFilter.page > 1) { state.qFilter.page--; renderQuestionsTab(); } });
  $('btnNextPageQ').addEventListener('click', () => { if (state.qFilter.page < totalPages) { state.qFilter.page++; renderQuestionsTab(); } });

  $('chkSelectAllPageQs').addEventListener('change', (e) => {
    const checked = e.target.checked;
    pageQs.forEach((q) => {
      if (checked) state.selectedQIds.add(q.id);
      else state.selectedQIds.delete(q.id);
    });
    renderQuestionsTab();
  });

  document.querySelectorAll('.chk-select-q').forEach((chk) => {
    chk.addEventListener('change', (e) => {
      const id = e.target.dataset.id;
      if (e.target.checked) state.selectedQIds.add(id);
      else state.selectedQIds.delete(id);
      renderQuestionsTab();
    });
  });

  $('btnExportFilteredQsWord').addEventListener('click', () => {
    if (filteredQs.length === 0) return showToast('Không có câu hỏi nào để xuất!', 'error');
    const html = renderQuestionBankExportHtml({
      schoolName: APP_BRAND.schoolName,
      subjectName: sub.name,
      bookSeries: sub.bookSeries,
      schoolYear: state.currentYear,
      grade,
      standardObj: selectedStdObj,
      questions: filteredQs
    });
    const safeUnit = selectedStdObj
      ? String(selectedStdObj.unit || 'YCCD').replace(/[^\p{L}\p{N}]+/gu, '_').slice(0, 35)
      : 'TatCa';
    exportToWordDoc(html, `CauHoi_${sub.name}_Lop${grade}_${safeUnit}.doc`);
    showToast(`Đã xuất ${filteredQs.length} câu hỏi ra file Word (.doc) thành công!`, 'success');
  });

  $('btnDeleteSelectedQs').addEventListener('click', async () => {
    const ids = Array.from(state.selectedQIds);
    if (ids.length === 0) return;
    if (!confirm(`Bạn có chắc chắn muốn xoá vĩnh viễn ${ids.length} câu hỏi đã chọn?`)) return;
    try {
      await api.bulkDeleteQuestions(ids);
      state.selectedQIds.clear();
      showToast(`Đã xoá ${ids.length} câu hỏi đã chọn!`, 'success');
      await reloadData();
    } catch (err) {
      showToast('Lỗi xoá hàng loạt: ' + err.message, 'error');
    }
  });

  $('btnDeleteAllFilteredQs').addEventListener('click', async () => {
    if (filteredQs.length === 0) return;
    if (!confirm(`CẢNH BÁO: Bạn có chắc chắn muốn XOÁ TẤT CẢ ${filteredQs.length} câu hỏi đang khớp bộ lọc hiện tại? Thao tác này không thể hoàn tác!`)) return;
    try {
      const ids = filteredQs.map((q) => q.id);
      await api.bulkDeleteQuestions(ids);
      state.selectedQIds.clear();
      showToast(`Đã xoá tất cả ${ids.length} câu hỏi!`, 'success');
      await reloadData();
    } catch (err) {
      showToast('Lỗi xoá tất cả: ' + err.message, 'error');
    }
  });

  $('btnAddQuestion').addEventListener('click', () => openQuestionModal(null));
  $('btnOpenAiGen').addEventListener('click', openAiGeneratorModal);
  $('btnUploadWordQ').addEventListener('click', openUploadWordModal);
  $('btnOpenInternetImport').addEventListener('click', openInternetImportModal);

  document.querySelectorAll('.btn-edit-q').forEach((btn) => {
    btn.addEventListener('click', () => {
      const q = state.questions.find((x) => x.id === btn.dataset.id);
      if (q) openQuestionModal(q);
    });
  });

  document.querySelectorAll('.btn-del-q').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!confirm('Bạn có chắc chắn muốn xoá câu hỏi này?')) return;
      try {
        await api.deleteQuestion(btn.dataset.id);
        showToast('Đã xoá câu hỏi.', 'success');
        await reloadData();
      } catch (err) {
        showToast('Lỗi xoá câu hỏi: ' + err.message, 'error');
      }
    });
  });
}

function openQuestionModal(q) {
  const sub = currentSubject();
  const isEdit = Boolean(q);
  const grade = q?.grade || state.qFilter.grade || sub.grades[0];
  const defaultStdId = q?.standardId || state.qFilter.standardId || '';
  const defaultLevel = q?.level || (state.qFilter.level !== 'all' ? state.qFilter.level : 'NB');
  const defaultType = q?.type || (state.qFilter.type !== 'all' ? state.qFilter.type : 'TNKQ');

  const buildStdOptions = (g, selectedId) => {
    const list = state.standards.filter((s) => s.grade === g);
    if (!list.length) return '<option value="">(Chưa có Yêu cầu cần đạt cho lớp này)</option>';
    return list.map((s) => `
      <option value="${s.id}" ${s.id === selectedId ? 'selected' : ''}>
        [${escapeHtml(s.unit)}] ${escapeHtml(s.requirement.slice(0, 95))}
      </option>
    `).join('');
  };

  const opts = q?.options || ['', '', '', ''];
  const dsAns = (defaultType === 'TNDS' ? String(q?.correctAnswer || 'Đ,Đ,S,S') : 'Đ,Đ,S,S').split(',');

  openModal(
    isEdit ? 'Chỉnh sửa câu hỏi' : 'Thêm câu hỏi mới vào Ngân hàng',
    `
      <div class="form-row">
        <div class="form-group">
          <label>Khối lớp</label>
          <select id="mqGrade" class="form-control">
            ${sub.grades.map((g) => `<option value="${g}" ${grade === g ? 'selected' : ''}>${escapeHtml(sub.name)} Lớp ${g}</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label>Mức độ nhận thức</label>
          <select id="mqLevel" class="form-control">
            ${Object.values(LEVELS).map((l) => `<option value="${l.code}" ${defaultLevel === l.code ? 'selected' : ''}>${l.label}</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label>Loại câu hỏi</label>
          <select id="mqType" class="form-control">
            <option value="TNKQ" ${defaultType === 'TNKQ' ? 'selected' : ''}>Trắc nghiệm (A, B, C, D)</option>
            <option value="TNDS" ${defaultType === 'TNDS' ? 'selected' : ''}>Trắc nghiệm Đúng / Sai (Đ/S)</option>
            <option value="TL" ${defaultType === 'TL' ? 'selected' : ''}>Tự luận (TL)</option>
          </select>
        </div>
      </div>

      <div class="form-group">
        <label>Yêu cầu cần đạt</label>
        <select id="mqStd" class="form-control">${buildStdOptions(grade, defaultStdId)}</select>
      </div>

      <div class="form-group">
        <label>Nội dung câu hỏi (hoặc đoạn dẫn cho câu Đúng/Sai)</label>
        <textarea id="mqContent" class="form-control" rows="3" placeholder="Nhập nội dung câu hỏi...">${escapeHtml(q?.content || '')}</textarea>
      </div>

      <!-- PHẦN TNKQ -->
      <div id="mqTnSection" class="${defaultType === 'TNKQ' ? '' : 'hidden'}">
        <div class="form-row">
          <div class="form-group"><label>Đáp án A</label><input id="mqOptA" class="form-control" value="${escapeHtml(defaultType === 'TNKQ' ? (opts[0] || '') : '')}" /></div>
          <div class="form-group"><label>Đáp án B</label><input id="mqOptB" class="form-control" value="${escapeHtml(defaultType === 'TNKQ' ? (opts[1] || '') : '')}" /></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>Đáp án C</label><input id="mqOptC" class="form-control" value="${escapeHtml(defaultType === 'TNKQ' ? (opts[2] || '') : '')}" /></div>
          <div class="form-group"><label>Đáp án D</label><input id="mqOptD" class="form-control" value="${escapeHtml(defaultType === 'TNKQ' ? (opts[3] || '') : '')}" /></div>
        </div>
        <div class="form-group">
          <label>Đáp án đúng</label>
          <select id="mqCorrectTn" class="form-control" style="width:150px;">
            ${['A', 'B', 'C', 'D'].map((c) => `<option value="${c}" ${(q?.correctAnswer || 'A') === c ? 'selected' : ''}>Đáp án ${c}</option>`).join('')}
          </select>
        </div>
      </div>

      <!-- PHẦN TRẮC NGHIỆM ĐÚNG / SAI (MỖI Ý LÀ 1 CÂU ĐỘC LẬP) -->
      <div id="mqDsSection" class="${defaultType === 'TNDS' ? '' : 'hidden'}">
        <div class="alert alert-info" style="font-size:12.5px;">
          Mỗi câu Đúng/Sai là <strong>01 phát biểu độc lập</strong> gắn với 1 Yêu cầu cần đạt và 1 Mức độ nhận thức.
        </div>
        <div class="form-group">
          <label>Đáp án đúng cho phát biểu trên</label>
          <select id="mqCorrectDs" class="form-control" style="width:180px;">
            <option value="Đ" ${!/^s/i.test(String(q?.correctAnswer || 'Đ').trim()) ? 'selected' : ''}>Đúng (Đ)</option>
            <option value="S" ${/^s/i.test(String(q?.correctAnswer || '').trim()) ? 'selected' : ''}>Sai (S)</option>
          </select>
        </div>
      </div>

      <!-- PHẦN TỰ LUẬN -->
      <div id="mqTlSection" class="${defaultType === 'TL' ? '' : 'hidden'}">
        <div class="form-group">
          <label>Đáp án chuẩn (Tự luận)</label>
          <textarea id="mqCorrectTl" class="form-control" rows="3" placeholder="Nhập đáp án chuẩn...">${escapeHtml(defaultType === 'TL' ? (q?.correctAnswer || '') : '')}</textarea>
        </div>
      </div>

      <div class="form-group">
        <label>Giải thích / Hướng dẫn chấm</label>
        <textarea id="mqExplanation" class="form-control" rows="2" placeholder="Giải thích ngắn gọn hoặc hướng dẫn chấm...">${escapeHtml(q?.explanation || '')}</textarea>
      </div>
    `,
    `
      <button class="btn btn-outline" id="btnCancelQ">Huỷ</button>
      <button class="btn btn-primary" id="btnSaveQ">${isEdit ? 'Lưu thay đổi' : 'Lưu vào ngân hàng'}</button>
    `
  );

  $('mqGrade').addEventListener('change', (e) => {
    $('mqStd').innerHTML = buildStdOptions(e.target.value, '');
  });

  $('mqType').addEventListener('change', (e) => {
    const val = e.target.value;
    $('mqTnSection').classList.toggle('hidden', val !== 'TNKQ');
    $('mqDsSection').classList.toggle('hidden', val !== 'TNDS');
    $('mqTlSection').classList.toggle('hidden', val !== 'TL');
  });

  $('btnCancelQ').addEventListener('click', closeModal);
  $('btnSaveQ').addEventListener('click', async () => {
    const stdId = $('mqStd').value;
    const stdObj = state.standards.find((s) => s.id === stdId);
    const content = $('mqContent').value.trim();
    const qType = $('mqType').value;

    if (!stdObj) return showToast('Vui lòng chọn Yêu cầu cần đạt!', 'error');
    if (!content) return showToast('Vui lòng nhập nội dung câu hỏi!', 'error');

    let options = [];
    let correctAnswer = '';

    if (qType === 'TNKQ') {
      options = [$('mqOptA').value.trim(), $('mqOptB').value.trim(), $('mqOptC').value.trim(), $('mqOptD').value.trim()];
      if (options.some((o) => !o)) return showToast('Vui lòng nhập đủ 4 đáp án A, B, C, D!', 'error');
      correctAnswer = $('mqCorrectTn').value;
    } else if (qType === 'TNDS') {
      options = [];
      correctAnswer = $('mqCorrectDs').value === 'S' ? 'S' : 'Đ';
    } else {
      correctAnswer = $('mqCorrectTl').value.trim();
      if (!correctAnswer) return showToast('Vui lòng nhập đáp án chuẩn cho câu Tự luận!', 'error');
    }

    try {
      await api.saveQuestion({
        id: q?.id,
        schoolYear: state.currentYear,
        subjectId: state.currentSubjectId,
        grade: $('mqGrade').value,
        standardId: stdObj.id,
        topic: stdObj.topic,
        unit: stdObj.unit,
        lessonTitle: stdObj.lessonTitle || stdObj.unit,
        requirement: stdObj.requirement,
        level: $('mqLevel').value,
        type: qType,
        content,
        options,
        correctAnswer,
        explanation: $('mqExplanation').value.trim(),
        createdBy: q?.createdBy || state.user.username,
        createdByName: q?.createdByName || state.user.fullName || state.user.username
      });
      closeModal();
      showToast(isEdit ? 'Đã cập nhật câu hỏi.' : 'Đã thêm câu hỏi vào ngân hàng.', 'success');
      await reloadData();
    } catch (err) {
      showToast('Lỗi lưu câu hỏi: ' + err.message, 'error');
    }
  });
}

/* ==================== MODAL UPLOAD WORD (.DOCX) — 2 CHẾ ĐỘ: AI HOẶC THỦ CÔNG ==================== */
function openUploadWordModal() {
  const sub = currentSubject();
  const defaultGrade = state.qFilter.grade || sub.grades[0];
  let classifiedItems = [];

  const buildStdOpts = (g) => {
    const list = state.standards.filter((s) => String(s.grade) === String(g));
    if (!list.length) return '<option value="">(Chưa có Yêu cầu cần đạt cho lớp này)</option>';
    return list.map((s) => `<option value="${s.id}">[${escapeHtml(s.unit)}] ${escapeHtml(s.requirement.slice(0, 88))}</option>`).join('');
  };

  openModal(
    `📤 Upload câu hỏi từ file Word (.docx) (${sub.name})`,
    `
      <div class="alert alert-info" style="font-size:12.5px;">
        <strong>Định dạng file Word (.docx / .doc / .txt):</strong>
        <code>Câu 1: ...</code> | <code>A. ...</code> | <code>B. ...</code> | <code>C. ...</code> | <code>D. ...</code> | <code>Đáp án: C</code>
        <em>(Câu Đúng/Sai ghi từng câu: <code>Câu 2: Phát biểu...</code> + <code>Đáp án: Đ</code> hoặc <code>S</code>; nếu file cũ có dạng 4 ý a,b,c,d phần mềm tự động tách thành 4 câu độc lập!)</em>
      </div>

      <div class="form-row">
        <div class="form-group">
          <label>1. Chọn Khối lớp</label>
          <select id="uwGrade" class="form-control">
            ${sub.grades.map((g) => `<option value="${g}" ${defaultGrade === g ? 'selected' : ''}>${escapeHtml(sub.name)} Lớp ${g}</option>`).join('')}
          </select>
        </div>
        <div class="form-group" style="grid-column:span 2;">
          <label>2. Chọn file Word (.docx, .doc) hoặc .txt</label>
          <input type="file" id="uwFileInput" class="form-control" accept=".docx,.doc,.txt" />
        </div>
      </div>

      <!-- CHỌN 3 CHẾ ĐỘ: COPY SANG AI WEB / AI API / THỦ CÔNG -->
      <div style="background:#f8fafc;border:1px solid var(--border);border-radius:10px;padding:12px 14px;margin-bottom:12px;">
        <div style="font-weight:700;margin-bottom:8px;">3. Chọn chế độ gán Đơn vị kiến thức &amp; Mức độ nhận thức:</div>
        <div style="display:flex;gap:14px;flex-wrap:wrap;margin-bottom:8px;">
          <label style="display:flex;align-items:center;gap:6px;cursor:pointer;font-weight:600;color:#4338ca;">
            <input type="radio" name="uwMode" value="copy_ai" checked /> 📋 Copy sang ChatGPT / Gemini Web (chấm Mức độ &amp; YCCĐ rồi dán lại để nạp)
          </label>
          <label style="display:flex;align-items:center;gap:6px;cursor:pointer;font-weight:600;">
            <input type="radio" name="uwMode" value="ai" /> 🤖 AI tự động gợi ý từng câu (API)
          </label>
          <label style="display:flex;align-items:center;gap:6px;cursor:pointer;font-weight:600;">
            <input type="radio" name="uwMode" value="manual" /> ✋ Thủ công (tự chọn sẵn 1 YCCĐ &amp; Mức độ)
          </label>
        </div>

        <div id="uwManualPanel" class="hidden" style="margin-top:10px;padding-top:10px;border-top:1px dashed #cbd5e1;">
          <div class="form-row">
            <div class="form-group" style="margin-bottom:0;grid-column:span 2;">
              <label>Chọn sẵn Đơn vị kiến thức / Yêu cầu cần đạt áp dụng cho file này</label>
              <select id="uwManualStd" class="form-control">${buildStdOpts(defaultGrade)}</select>
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label>Chọn sẵn Mức độ</label>
              <select id="uwManualLevel" class="form-control">
                ${Object.values(LEVELS).map((l) => `<option value="${l.code}">${l.label}</option>`).join('')}
              </select>
            </div>
          </div>
        </div>
      </div>

      <div style="display:flex;gap:8px;margin-bottom:12px;flex-wrap:wrap;">
        <button class="btn btn-ai btn-sm" id="btnParseAndClassifyWord">🚀 Đọc file &amp; Xử lý câu hỏi</button>
        <button class="btn btn-outline btn-sm" id="btnDownloadSampleWordTxt">⬇️ Tải file mẫu định dạng (.txt)</button>
      </div>

      <div id="uwPreviewArea"></div>
    `,
    `
      <button class="btn btn-outline" id="btnCancelUw">Đóng</button>
      <button class="btn btn-success" id="btnConfirmUwImport" disabled>✅ Xác nhận nạp vào Ngân hàng câu hỏi</button>
    `,
    'modal-xl'
  );

  $('btnCancelUw').addEventListener('click', closeModal);

  $('uwGrade').addEventListener('change', (e) => {
    $('uwManualStd').innerHTML = buildStdOpts(e.target.value);
  });

  document.querySelectorAll('input[name="uwMode"]').forEach((r) => {
    r.addEventListener('change', (e) => {
      $('uwManualPanel').classList.toggle('hidden', e.target.value !== 'manual');
    });
  });

  $('btnDownloadSampleWordTxt').addEventListener('click', () => {
    const sample = `Câu 1: Đơn vị nhỏ nhất dùng để đo dung lượng thông tin trong máy tính là gì?
A. Byte
B. Bit
C. KB
D. MB
Đáp án: B

Câu 2: Tại sao máy tính sử dụng hai kí hiệu 0 và 1 để biểu diễn thông tin?
A. Vì con người chỉ thích số 0 và 1.
B. Vì mạch điện tử dễ biểu diễn hai trạng thái vật lí có điện và không có điện.
C. Vì bàn phím chỉ có hai phím này.
D. Vì tiết kiệm mực in.
Đáp án: B

Câu 3: Khi em đọc bảng tin dự báo thời tiết trên ti vi, xét các nhận định sau:
a) Chiếc ti vi là vật mang tin.
b) Hình ảnh và âm thanh phát ra là dữ liệu.
c) Biết được trời sắp mưa để mang áo mưa là thông tin.
d) Thông tin không có ích gì cho việc ra quyết định.
Đáp án: Đ,Đ,Đ,S
`;
    const blob = new Blob([sample], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Mau_Upload_Cau_Hoi.txt';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  const renderWordPreviewTable = (grade, gradeStds, modeBanner, showCopyAiPanel = true) => {
    const area = $('uwPreviewArea');
    const promptForExternalAi = buildWordClassifyPrompt({
      parsedQuestions: classifiedItems,
      standards: gradeStds,
      subjectName: sub.name,
      grade
    });

    const copyAiPanelHtml = showCopyAiPanel ? `
      <div style="background:#eef2ff;border:1px solid #c7d2fe;border-radius:10px;padding:12px 14px;margin-bottom:12px;">
        <div style="font-weight:700;color:#3730a3;margin-bottom:6px;">
          📋 Chép câu hỏi sang ChatGPT / Gemini Web để tham khảo Mức độ nhận biết &amp; Yêu cầu cần đạt, sau đó dán kết quả về để nạp:
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
          <button type="button" class="btn btn-primary btn-sm" id="btnCopyUwAiPrompt">📋 Copy lệnh + ${classifiedItems.length} câu hỏi vừa nhận dạng</button>
          <a href="https://chatgpt.com/" target="_blank" rel="noopener" class="btn btn-outline btn-sm" style="text-decoration:none;">↗️ Mở ChatGPT</a>
          <a href="https://gemini.google.com/" target="_blank" rel="noopener" class="btn btn-outline btn-sm" style="text-decoration:none;">↗️ Mở Gemini Web</a>
          <a href="https://claude.ai/" target="_blank" rel="noopener" class="btn btn-outline btn-sm" style="text-decoration:none;">↗️ Mở Claude</a>
          <button type="button" class="btn btn-outline btn-sm" id="btnToggleUwPromptText">👁️ Xem / Chép thủ công đoạn lệnh</button>
        </div>
        <textarea id="uwPromptRawBox" class="form-control hidden" rows="5" readonly style="font-size:12px;margin-bottom:8px;background:#fff;">${escapeHtml(promptForExternalAi)}</textarea>
        <div class="form-group" style="margin-bottom:8px;">
          <label style="font-size:12px;font-weight:700;color:#1e293b;">Bước 2: Dán kết quả phân loại Mức độ &amp; YCCĐ từ ChatGPT / Gemini Web vào đây:</label>
          <textarea id="uwExternalAiPaste" class="form-control" rows="4" style="font-size:12.5px;" placeholder="Dán kết quả AI trả lời vào đây (VD: Câu 1 | YCCĐ: 0 | Mức độ: NB | Lý do: ... hoặc mảng JSON)"></textarea>
        </div>
        <button type="button" class="btn btn-ai btn-sm" id="btnApplyExternalAiResult">✅ Áp dụng Mức độ &amp; Yêu cầu cần đạt từ AI vào bảng bên dưới</button>
      </div>
    ` : '';

    area.innerHTML = `
      <div class="alert alert-success">
        Đã nhận dạng thành công <strong>${classifiedItems.length}</strong> câu hỏi! ${modeBanner}
      </div>
      ${copyAiPanelHtml}
      <div class="table-wrap" style="max-height:360px;overflow-y:auto;">
        <table class="data-table">
          <thead>
            <tr>
              <th style="width:34px;">Nạp</th>
              <th style="width:40%;">Câu hỏi, Đáp án &amp; Gợi ý</th>
              <th style="width:36%;">Đơn vị kiến thức / Yêu cầu cần đạt</th>
              <th style="width:155px;">Mức độ nhận thức</th>
            </tr>
          </thead>
          <tbody>
            ${classifiedItems.map((item, idx) => {
              const matchedStd = gradeStds.find((s) => s.id === item.standardId) || gradeStds[0];
              const lvlInfo = LEVELS[item.level] || LEVELS.NB;

              let optionsPreviewHtml = '';
              let answerFullText = escapeHtml(item.correctAnswer || '');
              if (item.type === 'TNKQ' && Array.isArray(item.options) && item.options.length > 0) {
                const letters = ['A', 'B', 'C', 'D'];
                const ansIdx = letters.indexOf(String(item.correctAnswer || '').trim().toUpperCase());
                const ansOptText = ansIdx >= 0 && item.options[ansIdx] ? item.options[ansIdx] : '';
                if (ansOptText) {
                  answerFullText = `<strong>${escapeHtml(item.correctAnswer)}</strong> — ${escapeHtml(ansOptText)}`;
                }
                optionsPreviewHtml = `<div style="margin-top:4px;font-size:12px;color:#475569;line-height:1.4;">
                  ${item.options.map((opt, oi) => {
                    const ltr = letters[oi];
                    const isRight = oi === ansIdx;
                    return `<div style="${isRight ? 'color:#047857;font-weight:700;' : ''}">${ltr}. ${escapeHtml(opt)}${isRight ? ' ✓' : ''}</div>`;
                  }).join('')}
                </div>`;
              } else if (item.type === 'TNDS') {
                const isFalse = /^s/i.test(String(item.correctAnswer || '').trim());
                answerFullText = `<strong>${isFalse ? 'Sai (S)' : 'Đúng (Đ)'}</strong>`;
              }

              return `
                <tr>
                  <td style="text-align:center;"><input type="checkbox" class="chk-uw-item" data-idx="${idx}" checked /></td>
                  <td>
                    <span class="badge ${QUESTION_TYPES[item.type]?.badgeClass || 'badge-tn'}">${QUESTION_TYPES[item.type]?.short || item.type}</span>
                    <strong>Câu ${idx + 1}:</strong> ${escapeHtml(item.content)}
                    ${optionsPreviewHtml}
                    <div style="font-size:12px;color:#047857;background:#ecfdf5;border:1px solid #a7f3d0;padding:4px 8px;border-radius:6px;margin-top:5px;">
                      <strong>Đáp án:</strong> ${answerFullText}
                    </div>
                    ${item.aiReason ? `<div style="font-size:11.5px;color:#4f46e5;background:#eef2ff;padding:4px 8px;border-radius:6px;margin-top:5px;">${escapeHtml(item.aiReason)}</div>` : ''}
                  </td>
                  <td>
                    <div id="uwUnitLabel_${idx}" style="font-size:12px;color:#0f172a;margin-bottom:5px;line-height:1.4;">
                      ${matchedStd?.lessonTitle ? `<div><span class="badge badge-tn">📘 ${escapeHtml(matchedStd.lessonTitle)}</span></div>` : ''}
                      <div style="font-weight:700;margin-top:2px;">📌 Đơn vị: <span style="color:var(--primary);">${escapeHtml(matchedStd?.unit || '')}</span></div>
                      <div style="font-size:11.5px;color:#334155;margin-top:2px;">🎯 ${escapeHtml(matchedStd?.requirement || '')}</div>
                    </div>
                    <select class="form-control uw-std-sel" data-idx="${idx}" style="font-size:12px;padding:6px;">
                      ${gradeStds.map((s) => `<option value="${s.id}" ${s.id === item.standardId ? 'selected' : ''}>[${escapeHtml(s.unit)}] ${escapeHtml(s.requirement.slice(0, 78))}</option>`).join('')}
                    </select>
                  </td>
                  <td>
                    <div id="uwLvlBadge_${idx}" style="margin-bottom:4px;">
                      <span class="badge ${lvlInfo.badgeClass}">Mức: ${lvlInfo.short}</span>
                    </div>
                    <select class="form-control uw-lvl-sel" data-idx="${idx}" style="font-size:12px;padding:6px;">
                      ${Object.values(LEVELS).map((l) => `<option value="${l.code}" ${l.code === item.level ? 'selected' : ''}>${l.label}</option>`).join('')}
                    </select>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;

    // Bind sự kiện cho khung Copy sang ChatGPT / Gemini Web
    if ($('btnCopyUwAiPrompt')) {
      $('btnCopyUwAiPrompt').addEventListener('click', () => {
        navigator.clipboard?.writeText(promptForExternalAi)
          .then(() => showToast(`Đã copy lệnh + ${classifiedItems.length} câu hỏi! Hãy dán vào ChatGPT / Gemini Web rồi dán kết quả về Bước 2.`, 'success'))
          .catch(() => {
            $('uwPromptRawBox').classList.remove('hidden');
            $('uwPromptRawBox').select();
            showToast('Hãy bấm Ctrl+C trong khung lệnh vừa mở để sao chép!', 'info');
          });
      });
    }
    if ($('btnToggleUwPromptText')) {
      $('btnToggleUwPromptText').addEventListener('click', () => {
        $('uwPromptRawBox').classList.toggle('hidden');
      });
    }
    if ($('btnApplyExternalAiResult')) {
      $('btnApplyExternalAiResult').addEventListener('click', () => {
        const rawPaste = $('uwExternalAiPaste').value.trim();
        if (!rawPaste) return showToast('Vui lòng dán kết quả phân loại từ ChatGPT / Gemini Web trước!', 'error');
        const res = parseExternalAiClassifyResult(rawPaste, classifiedItems, gradeStds);
        if (res.updatedCount === 0) {
          return showToast('Không nhận diện được dòng nào đúng mẫu "Câu 1 | YCCĐ: 0 | Mức độ: NB". Thầy kiểm tra lại nội dung vừa dán!', 'error');
        }
        classifiedItems = res.items;
        renderWordPreviewTable(
          grade,
          gradeStds,
          `<strong>✅ Đã áp dụng kết quả phân loại từ ChatGPT / Gemini Web cho ${res.updatedCount}/${classifiedItems.length} câu hỏi!</strong> Kiểm tra lại rồi bấm <strong>"Xác nhận nạp"</strong>:`,
          true
        );
        showToast(`Đã cập nhật Mức độ & Yêu cầu cần đạt cho ${res.updatedCount} câu hỏi!`, 'success');
      });
    }

    // Cập nhật nhãn Đơn vị kiến thức / YCCĐ và Badge Mức độ khi giáo viên đổi dropdown
    document.querySelectorAll('.uw-std-sel').forEach((sel) => {
      sel.addEventListener('change', (e) => {
        const idx = Number(e.target.dataset.idx);
        const st = gradeStds.find((s) => s.id === e.target.value);
        if (classifiedItems[idx] && st) {
          classifiedItems[idx].standardId = st.id;
          classifiedItems[idx].suggestedUnit = st.unit;
          classifiedItems[idx].suggestedReq = st.requirement;
        }
        const lbl = $(`uwUnitLabel_${idx}`);
        if (lbl && st) {
          lbl.innerHTML = `
            ${st.lessonTitle ? `<div><span class="badge badge-tn">📘 ${escapeHtml(st.lessonTitle)}</span></div>` : ''}
            <div style="font-weight:700;margin-top:2px;">📌 Đơn vị: <span style="color:var(--primary);">${escapeHtml(st.unit)}</span></div>
            <div style="font-size:11.5px;color:#334155;margin-top:2px;">🎯 ${escapeHtml(st.requirement)}</div>
          `;
        }
      });
    });

    document.querySelectorAll('.uw-lvl-sel').forEach((sel) => {
      sel.addEventListener('change', (e) => {
        const idx = Number(e.target.dataset.idx);
        if (classifiedItems[idx]) classifiedItems[idx].level = e.target.value;
        const lInfo = LEVELS[e.target.value] || LEVELS.NB;
        const bWrap = $(`uwLvlBadge_${idx}`);
        if (bWrap) bWrap.innerHTML = `<span class="badge ${lInfo.badgeClass}">Đã chọn: ${lInfo.short}</span>`;
      });
    });

    $('btnConfirmUwImport').disabled = false;
  };

  const processWordFile = async () => {
    const file = $('uwFileInput').files[0];
    if (!file) return showToast('Vui lòng chọn file Word (.docx) hoặc .txt trước!', 'error');

    const grade = $('uwGrade').value;
    const gradeStds = state.standards.filter((s) => String(s.grade) === String(grade));
    if (gradeStds.length === 0) {
      return showToast(`Chưa có Yêu cầu cần đạt nào cho ${sub.name} Lớp ${grade}. Hãy thêm Yêu cầu cần đạt trước!`, 'error');
    }

    const mode = document.querySelector('input[name="uwMode"]:checked')?.value || 'copy_ai';
    const area = $('uwPreviewArea');
    const btn = $('btnParseAndClassifyWord');
    btn.disabled = true;
    btn.textContent = mode === 'ai' ? '⏳ AI đang phân tích câu hỏi & gợi ý Yêu cầu cần đạt, Mức độ...' : '⏳ Đang đọc file Word...';
    $('btnConfirmUwImport').disabled = true;
    area.innerHTML = '<div class="alert alert-info">⏳ Đang đọc file Word và nhận dạng danh sách câu hỏi...</div>';

    try {
      const rawText = await extractTextFromWordFile(file);
      const parsed = parseQuestionsFromText(rawText);
      if (parsed.length === 0) {
        area.innerHTML = '<div class="alert alert-warning">Không tìm thấy câu hỏi nào đúng định dạng <code>Câu 1: ... A. B. C. D. Đáp án: ...</code>. Vui lòng kiểm tra lại file!</div>';
        return;
      }

      let modeBanner = '';
      if (mode === 'copy_ai') {
        const defStd = gradeStds[0];
        classifiedItems = parsed.map((q) => ({
          ...q,
          standardId: defStd.id,
          suggestedUnit: defStd.unit,
          suggestedReq: defStd.requirement,
          level: 'NB',
          aiReason: '📋 Chờ copy sang ChatGPT / Gemini Web để chấm Mức độ & YCCĐ (hoặc chỉnh tay bên dưới)'
        }));
        modeBanner = '<strong>Bước 1:</strong> Bấm <em>"📋 Copy lệnh + câu hỏi"</em> dán vào ChatGPT / Gemini Web → <strong>Bước 2:</strong> Dán kết quả AI trả lời vào ô bên dưới để cập nhật tự động Mức độ &amp; YCCĐ!';
      } else if (mode === 'manual') {
        const chosenStdId = $('uwManualStd').value || gradeStds[0].id;
        const chosenStd = gradeStds.find((s) => s.id === chosenStdId) || gradeStds[0];
        const chosenLvl = $('uwManualLevel').value || 'NB';
        classifiedItems = parsed.map((q) => ({
          ...q,
          standardId: chosenStd.id,
          suggestedUnit: chosenStd.unit,
          suggestedReq: chosenStd.requirement,
          level: chosenLvl,
          aiReason: `✋ Gán thủ công: Đơn vị "${chosenStd.unit}" • Mức ${LEVELS[chosenLvl]?.short}`
        }));
        modeBanner = '<strong>Chế độ Thủ công:</strong> Đã áp dụng Đơn vị kiến thức &amp; Mức độ bạn chọn (có thể chỉnh riêng từng câu bên dưới).';
      } else {
        const aiRes = await classifyQuestionsWithAI({
          parsedQuestions: parsed,
          standards: gradeStds,
          subjectName: sub.name,
          grade
        });
        classifiedItems = aiRes.items;
        modeBanner = `<strong>🤖 ${escapeHtml(aiRes.providerName || 'AI')} đã tự động gợi ý Đơn vị kiến thức, Yêu cầu cần đạt &amp; Mức độ nhận thức cho từng câu hỏi!</strong> Kiểm tra hoặc dùng khung Copy sang AI Web nếu muốn đối chiếu thêm:`;
      }

      renderWordPreviewTable(grade, gradeStds, modeBanner, true);
    } catch (err) {
      area.innerHTML = `<div class="alert alert-danger">Lỗi xử lý file Word: ${escapeHtml(err.message)}</div>`;
    } finally {
      btn.disabled = false;
      btn.textContent = '🚀 Đọc lại file Word';
    }
  };

  // Tự động đọc file và chạy AI gợi ý ngay khi người dùng chọn file Word!
  $('uwFileInput').addEventListener('change', () => {
    if ($('uwFileInput').files[0]) processWordFile();
  });

  $('btnParseAndClassifyWord').addEventListener('click', processWordFile);

  $('btnConfirmUwImport').addEventListener('click', async () => {
    const grade = $('uwGrade').value;
    const checkedIdxs = Array.from(document.querySelectorAll('.chk-uw-item:checked')).map((el) => Number(el.dataset.idx));
    if (checkedIdxs.length === 0) return showToast('Chưa chọn câu hỏi nào để nạp!', 'error');

    const toSave = checkedIdxs.map((idx) => {
      const item = classifiedItems[idx];
      const stdId = document.querySelector(`.uw-std-sel[data-idx="${idx}"]`).value;
      const lvl = document.querySelector(`.uw-lvl-sel[data-idx="${idx}"]`).value;
      const stdObj = state.standards.find((s) => s.id === stdId) || state.standards[0];
      return {
        schoolYear: state.currentYear,
        subjectId: state.currentSubjectId,
        grade,
        standardId: stdObj.id,
        topic: stdObj.topic,
        unit: stdObj.unit,
        lessonTitle: stdObj.lessonTitle || stdObj.unit,
        requirement: stdObj.requirement,
        level: lvl,
        type: item.type,
        content: item.content,
        options: item.options,
        correctAnswer: item.correctAnswer,
        explanation: item.explanation || '',
        createdBy: state.user.username,
        createdByName: state.user.fullName || state.user.username
      };
    });

    try {
      await api.bulkSaveQuestions(toSave);
      closeModal();
      showToast(`Đã xác nhận nạp ${toSave.length} câu hỏi từ file Word vào Ngân hàng!`, 'success');
      await reloadData();
    } catch (err) {
      showToast('Lỗi nạp câu hỏi: ' + err.message, 'error');
    }
  });
}

/* ==================== MODAL LẤY CÂU HỎI TỪ INTERNET ==================== */
function openInternetImportModal() {
  const sub = currentSubject();
  const defaultGrade = state.qFilter.grade || sub.grades[0];
  const cfg = getConfig();
  const profiles = cfg.geminiProfiles || [];
  let internetItems = [];
  let activeMode = 'search'; // 'search' | 'url'

  openModal(
    `🌐 Lấy câu hỏi từ trên mạng Internet (${sub.name} – ${sub.bookSeries})`,
    `
      <div class="preview-tabs" style="margin-bottom:14px;">
        <button type="button" class="preview-tab active" id="inetTabSearch">🔍 Tìm kiếm trên Internet (Google Search + AI)</button>
        <button type="button" class="preview-tab" id="inetTabUrl">🔗 Lấy từ Link URL trang web / Dán nội dung</button>
      </div>

      <div class="form-row" style="margin-bottom:10px;">
        <div class="form-group" style="margin-bottom:0;">
          <label>Khối lớp</label>
          <select id="inetGrade" class="form-control">
            ${sub.grades.map((g) => `<option value="${g}" ${defaultGrade === g ? 'selected' : ''}>${escapeHtml(sub.name)} Lớp ${g}</option>`).join('')}
          </select>
        </div>
        <div class="form-group" style="margin-bottom:0;grid-column:span 2;">
          <label>Cấu hình Gemini AI sử dụng</label>
          <select id="inetProfileSelect" class="form-control">
            ${profiles.map((p) => `<option value="${escapeHtml(p.id)}" ${p.id === cfg.activeProfileId ? 'selected' : ''}>${escapeHtml(p.name)} [${escapeHtml(p.model)}]</option>`).join('')}
          </select>
        </div>
      </div>

      <!-- CHẾ ĐỘ 1: TÌM KIẾM TRÊN INTERNET -->
      <div id="inetSearchPanel">
        <div class="form-row">
          <div class="form-group" style="grid-column:span 2;">
            <label>Từ khóa tìm kiếm trên mạng (VietJack, Loigiaihay, VnDoc, HOC247...)</label>
            <input id="inetQuery" class="form-control" value="Trắc nghiệm ${escapeHtml(sub.name)} ${escapeHtml(defaultGrade)} ${escapeHtml(sub.bookSeries)} bài 1" />
          </div>
          <div class="form-group">
            <label>Loại câu hỏi</label>
            <select id="inetType" class="form-control">
              <option value="TNKQ">Trắc nghiệm (A, B, C, D)</option>
              <option value="TNDS">Trắc nghiệm Đúng / Sai</option>
              <option value="TL">Tự luận</option>
            </select>
          </div>
          <div class="form-group">
            <label>Số lượng</label>
            <input type="number" id="inetCount" class="form-control" min="1" max="15" value="5" />
          </div>
        </div>
        <button type="button" class="btn btn-ai" id="btnRunInetSearch" style="width:100%;margin-bottom:12px;">
          🔍 Tìm &amp; Trích xuất câu hỏi từ Internet
        </button>
      </div>

      <!-- CHẾ ĐỘ 2: LẤY TỪ LINK URL HOẶC DÁN VĂN BẢN WEB -->
      <div id="inetUrlPanel" class="hidden">
        <div class="form-group">
          <label>Dán đường link trang web chứa câu hỏi (VietJack, VnDoc, Loigiaihay...)</label>
          <div style="display:flex;gap:8px;">
            <input id="inetUrlInput" class="form-control" placeholder="https://vietjack.com/..." />
            <button type="button" class="btn btn-primary" id="btnFetchInetUrl">⬇️ Tải &amp; Bóc tách câu hỏi</button>
          </div>
        </div>
        <div class="form-group">
          <label>Hoặc copy &amp; dán trực tiếp đoạn câu hỏi từ trang web vào đây:</label>
          <textarea id="inetRawPaste" class="form-control" rows="4" placeholder="Câu 1: ...&#10;A. ...&#10;B. ...&#10;C. ...&#10;D. ...&#10;Đáp án: A"></textarea>
          <button type="button" class="btn btn-outline btn-sm" id="btnParseInetPaste" style="margin-top:6px;">📋 Bóc tách từ văn bản vừa dán</button>
        </div>
      </div>

      <div id="inetPreviewArea"></div>
    `,
    `
      <button class="btn btn-outline" id="btnCancelInet">Đóng</button>
      <button class="btn btn-success" id="btnConfirmInetImport" disabled>✅ Xác nhận nạp vào Ngân hàng câu hỏi</button>
    `,
    'modal-xl'
  );

  $('btnCancelInet').addEventListener('click', closeModal);

  const switchMode = (mode) => {
    activeMode = mode;
    $('inetTabSearch').classList.toggle('active', mode === 'search');
    $('inetTabUrl').classList.toggle('active', mode === 'url');
    $('inetSearchPanel').classList.toggle('hidden', mode !== 'search');
    $('inetUrlPanel').classList.toggle('hidden', mode !== 'url');
  };
  $('inetTabSearch').addEventListener('click', () => switchMode('search'));
  $('inetTabUrl').addEventListener('click', () => switchMode('url'));

  const renderInternetPreview = async (rawList, webSources = []) => {
    const grade = $('inetGrade').value;
    const gradeStds = state.standards.filter((s) => String(s.grade) === String(grade));
    if (gradeStds.length === 0) {
      $('inetPreviewArea').innerHTML = `<div class="alert alert-warning">Chưa có Yêu cầu cần đạt cho ${escapeHtml(sub.name)} Lớp ${grade}. Hãy thêm YCCĐ trước!</div>`;
      return;
    }

    const aiClassify = await classifyQuestionsWithAI({
      parsedQuestions: rawList,
      standards: gradeStds,
      subjectName: sub.name,
      grade,
      profileId: $('inetProfileSelect').value
    });

    internetItems = aiClassify.items;
    const sourcesHtml = webSources.length > 0
      ? `<div style="font-size:11.5px;margin-top:4px;">Nguồn tham khảo: ${webSources.slice(0, 4).map((w) => `<a href="${escapeHtml(w.uri)}" target="_blank" rel="noopener">${escapeHtml(w.title)}</a>`).join(' • ')}</div>`
      : '';

    $('inetPreviewArea').innerHTML = `
      <div class="alert alert-success">
        Đã trích xuất thành công <strong>${internetItems.length}</strong> câu hỏi từ Internet! Kiểm tra Đơn vị kiến thức &amp; Mức độ rồi bấm <strong>"Xác nhận nạp"</strong>:
        ${sourcesHtml}
      </div>
      <div class="table-wrap" style="max-height:330px;overflow-y:auto;">
        <table class="data-table">
          <thead>
            <tr>
              <th style="width:34px;">Nạp</th>
              <th style="width:42%;">Câu hỏi &amp; Đáp án</th>
              <th style="width:34%;">Đơn vị kiến thức / YCCĐ</th>
              <th style="width:135px;">Mức độ</th>
            </tr>
          </thead>
          <tbody>
            ${internetItems.map((item, idx) => `
              <tr>
                <td style="text-align:center;"><input type="checkbox" class="chk-inet-item" data-idx="${idx}" checked /></td>
                <td>
                  <span class="badge ${QUESTION_TYPES[item.type]?.badgeClass || 'badge-tn'}">${QUESTION_TYPES[item.type]?.short || item.type}</span>
                  <strong>Câu ${idx + 1}:</strong> ${escapeHtml(item.content)}
                  ${item.type === 'TNKQ' && item.options?.length ? `<div style="font-size:12px;color:#475569;margin-top:3px;">${item.options.map((o, i) => `${['A', 'B', 'C', 'D'][i]}. ${escapeHtml(o)}`).join(' | ')}</div>` : ''}
                  <div style="font-size:12px;color:#047857;margin-top:3px;"><strong>Đáp án:</strong> ${escapeHtml(item.correctAnswer)}</div>
                  ${item.source ? `<div style="font-size:11px;color:#64748b;">🌐 Nguồn: ${escapeHtml(item.source)}</div>` : ''}
                </td>
                <td>
                  <select class="form-control inet-std-sel" data-idx="${idx}" style="font-size:12px;padding:6px;">
                    ${gradeStds.map((s) => `<option value="${s.id}" ${s.id === item.standardId ? 'selected' : ''}>[${escapeHtml(s.unit)}] ${escapeHtml(s.requirement.slice(0, 72))}</option>`).join('')}
                  </select>
                </td>
                <td>
                  <select class="form-control inet-lvl-sel" data-idx="${idx}" style="font-size:12px;padding:6px;">
                    ${Object.values(LEVELS).map((l) => `<option value="${l.code}" ${l.code === item.level ? 'selected' : ''}>${l.short}</option>`).join('')}
                  </select>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
    $('btnConfirmInetImport').disabled = false;
  };

  $('btnRunInetSearch').addEventListener('click', async () => {
    const query = $('inetQuery').value.trim();
    if (!query) return showToast('Vui lòng nhập từ khóa tìm kiếm!', 'error');
    const btn = $('btnRunInetSearch');
    btn.disabled = true;
    btn.textContent = '⏳ Đang tìm kiếm câu hỏi trên Internet...';
    $('btnConfirmInetImport').disabled = true;
    $('inetPreviewArea').innerHTML = '<div class="alert alert-info">Đang tìm kiếm trên Internet và trích xuất câu hỏi...</div>';

    try {
      const res = await searchQuestionsFromInternet({
        query,
        subjectName: sub.name,
        bookSeries: sub.bookSeries,
        grade: $('inetGrade').value,
        type: $('inetType').value,
        count: Math.min(15, Math.max(1, Number($('inetCount').value) || 5)),
        profileId: $('inetProfileSelect').value
      });
      if (!res.questions.length) {
        $('inetPreviewArea').innerHTML = '<div class="alert alert-warning">Không tìm thấy câu hỏi phù hợp. Hãy thử từ khóa khác!</div>';
        return;
      }
      await renderInternetPreview(res.questions, res.webSources);
    } catch (err) {
      $('inetPreviewArea').innerHTML = `<div class="alert alert-danger">${escapeHtml(err.message)}</div>`;
    } finally {
      btn.disabled = false;
      btn.textContent = '🔍 Tìm & Trích xuất câu hỏi từ Internet';
    }
  });

  $('btnFetchInetUrl').addEventListener('click', async () => {
    const url = $('inetUrlInput').value.trim();
    if (!url) return showToast('Vui lòng dán đường link trang web!', 'error');
    const btn = $('btnFetchInetUrl');
    btn.disabled = true;
    btn.textContent = '⏳ Đang tải...';
    $('btnConfirmInetImport').disabled = true;
    $('inetPreviewArea').innerHTML = '<div class="alert alert-info">Đang tải nội dung trang web và bóc tách câu hỏi...</div>';
    try {
      const text = await api.fetchUrlContent(url);
      const parsed = parseQuestionsFromText(text);
      if (!parsed.length) {
        $('inetRawPaste').value = text.slice(0, 4000);
        $('inetPreviewArea').innerHTML = '<div class="alert alert-warning">Trang web không theo đúng mẫu <code>Câu 1: ... A. B. C. D.</code>. Nội dung trang đã được chép vào ô bên dưới để bạn chỉnh nhanh hoặc bấm tìm ở Tab 1!</div>';
        return;
      }
      await renderInternetPreview(parsed.map((p) => ({ ...p, source: url })));
    } catch (err) {
      $('inetPreviewArea').innerHTML = `<div class="alert alert-danger">${escapeHtml(err.message)}</div>`;
    } finally {
      btn.disabled = false;
      btn.textContent = '⬇️ Tải & Bóc tách câu hỏi';
    }
  });

  $('btnParseInetPaste').addEventListener('click', async () => {
    const raw = $('inetRawPaste').value.trim();
    if (!raw) return showToast('Vui lòng dán nội dung câu hỏi trước!', 'error');
    const parsed = parseQuestionsFromText(raw);
    if (!parsed.length) {
      $('inetPreviewArea').innerHTML = '<div class="alert alert-warning">Không tìm thấy câu hỏi đúng định dạng <code>Câu 1: ... A. B. C. D.</code>!</div>';
      return;
    }
    await renderInternetPreview(parsed.map((p) => ({ ...p, source: 'Internet (Copy/Paste)' })));
  });

  $('btnConfirmInetImport').addEventListener('click', async () => {
    const grade = $('inetGrade').value;
    const checkedIdxs = Array.from(document.querySelectorAll('.chk-inet-item:checked')).map((el) => Number(el.dataset.idx));
    if (!checkedIdxs.length) return showToast('Chưa chọn câu hỏi nào để nạp!', 'error');

    const toSave = checkedIdxs.map((idx) => {
      const item = internetItems[idx];
      const stdId = document.querySelector(`.inet-std-sel[data-idx="${idx}"]`).value;
      const lvl = document.querySelector(`.inet-lvl-sel[data-idx="${idx}"]`).value;
      const stdObj = state.standards.find((s) => s.id === stdId) || state.standards[0];
      return {
        schoolYear: state.currentYear,
        subjectId: state.currentSubjectId,
        grade,
        standardId: stdObj.id,
        topic: stdObj.topic,
        unit: stdObj.unit,
        lessonTitle: stdObj.lessonTitle || stdObj.unit,
        requirement: stdObj.requirement,
        level: lvl,
        type: item.type,
        content: item.content,
        options: item.options,
        correctAnswer: item.correctAnswer,
        explanation: item.explanation || (item.source ? `Nguồn tham khảo: ${item.source}` : ''),
        createdBy: state.user.username,
        createdByName: state.user.fullName || state.user.username
      };
    });

    try {
      await api.bulkSaveQuestions(toSave);
      closeModal();
      showToast(`Đã nạp ${toSave.length} câu hỏi từ Internet vào Ngân hàng!`, 'success');
      await reloadData();
    } catch (err) {
      showToast('Lỗi nạp câu hỏi: ' + err.message, 'error');
    }
  });
}

/* ==================== MODAL AI SINH CÂU HỎI (ĐA NHÀ CUNG CẤP + KHÔNG CẦN API KEY) ==================== */
function openAiGeneratorModal() {
  const sub = currentSubject();
  const grade = state.qFilter.grade || sub.grades[0];
  const gradeStds = state.standards.filter((s) => String(s.grade) === String(grade));
  const selectedStdId = state.qFilter.standardId || (gradeStds[0]?.id || '');
  const defaultLevel = state.qFilter.level !== 'all' ? state.qFilter.level : 'NB';
  const defaultType = state.qFilter.type !== 'all' ? state.qFilter.type : 'TNKQ';
  const cfg = getConfig();
  const profiles = cfg.geminiProfiles || [];
  const hasAnyKey = profiles.some((p) => (p.apiKey || (p.provider === 'gemini' ? cfg.geminiKey : '') || '').trim().length > 0);

  let aiDraftQuestions = [];

  openModal(
    `✨ Sinh câu hỏi bằng AI (${sub.name} – ${sub.bookSeries})`,
    `
      <div class="preview-tabs" style="margin-bottom:14px;">
        <button type="button" class="preview-tab ${hasAnyKey ? 'active' : ''}" id="aiTabApi">⚡ Gọi AI tự động (Groq ~1s / OpenRouter / Gemini)</button>
        <button type="button" class="preview-tab ${!hasAnyKey ? 'active' : ''}" id="aiTabFree">📋 Dùng ChatGPT / Gemini Web (Miễn phí – Không cần API Key)</button>
      </div>

      <!-- CẤU HÌNH CHUNG CHỌN BÀI / YCCĐ / MỨC ĐỘ / LOẠI -->
      <div class="form-row">
        <div class="form-group">
          <label>Khối lớp</label>
          <select id="aiGrade" class="form-control">
            ${sub.grades.map((g) => `<option value="${g}" ${grade === g ? 'selected' : ''}>${escapeHtml(sub.name)} Lớp ${g}</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label>Mức độ nhận thức</label>
          <select id="aiLevel" class="form-control">
            ${Object.values(LEVELS).map((l) => `<option value="${l.code}" ${defaultLevel === l.code ? 'selected' : ''}>${l.label}</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label>Loại câu hỏi</label>
          <select id="aiType" class="form-control">
            <option value="TNKQ" ${defaultType === 'TNKQ' ? 'selected' : ''}>Trắc nghiệm (A, B, C, D)</option>
            <option value="TNDS" ${defaultType === 'TNDS' ? 'selected' : ''}>Trắc nghiệm Đúng / Sai (Đ/S)</option>
            <option value="TL" ${defaultType === 'TL' ? 'selected' : ''}>Tự luận (TL)</option>
          </select>
        </div>
        <div class="form-group">
          <label>Số lượng</label>
          <input type="number" id="aiCount" class="form-control" min="1" max="15" value="5" />
        </div>
      </div>

      <div class="form-group">
        <label>Chọn Yêu cầu cần đạt</label>
        <select id="aiStd" class="form-control">
          ${gradeStds.map((s) => `<option value="${s.id}" ${s.id === selectedStdId ? 'selected' : ''}>[${escapeHtml(s.lessonTitle || s.unit)} • ${escapeHtml(s.unit)}] ${escapeHtml(s.requirement)}</option>`).join('')}
        </select>
      </div>

      <div class="form-group">
        <label>Ghi chú thêm cho AI (tuỳ chọn)</label>
        <input id="aiNotes" class="form-control" placeholder="VD: Gắn với tình huống thực tế, câu hỏi ngắn gọn..." />
      </div>

      <!-- TAB 1: GỌI API TỰ ĐỘNG -->
      <div id="aiApiPanel" class="${hasAnyKey ? '' : 'hidden'}">
        <div class="form-group">
          <label>Chọn cấu hình AI (Khuyên dùng <strong>Groq</strong> miễn phí — trả lời trong ~1 giây, không quá tải)</label>
          <select id="aiProfileSelect" class="form-control">
            ${profiles.map((p) => {
              const pName = AI_PROVIDERS[p.provider || 'gemini']?.name || p.provider || 'Gemini';
              return `<option value="${escapeHtml(p.id)}" ${p.id === cfg.activeProfileId ? 'selected' : ''}>${escapeHtml(p.name)} — [${escapeHtml(p.model)}] ${(p.apiKey || (p.provider === 'gemini' && cfg.geminiKey)) ? '✓' : '(chưa nhập key)'}</option>`;
            }).join('')}
          </select>
        </div>
        <button class="btn btn-ai" id="btnRunAiGen" style="width:100%;margin-bottom:14px;">🚀 Sinh câu hỏi tự động bằng API</button>
      </div>

      <!-- TAB 2: DÙNG CHATGPT / GEMINI WEB MIỄN PHÍ KHÔNG CẦN API KEY -->
      <div id="aiFreePanel" class="${!hasAnyKey ? '' : 'hidden'}">
        <div class="alert alert-success" style="font-size:12.5px;">
          <strong>Cách dùng siêu nhanh (0 đồng, không cần API Key, không bao giờ quá tải):</strong><br/>
          <strong>Bước 1:</strong> Bấm <em>"📋 Copy Prompt chuẩn"</em> và mở ChatGPT / Gemini Web / Claude.<br/>
          <strong>Bước 2:</strong> Dán vào chat để AI tạo câu hỏi → Copy câu trả lời dán vào ô bên dưới → Bấm <em>"✅ Bóc tách &amp; Chỉnh sửa"</em>!
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
          <button type="button" class="btn btn-primary btn-sm" id="btnCopyFreePrompt">📋 Copy Prompt chuẩn</button>
          <a href="https://chatgpt.com/" target="_blank" rel="noopener" class="btn btn-outline btn-sm" style="text-decoration:none;">↗️ Mở ChatGPT</a>
          <a href="https://gemini.google.com/" target="_blank" rel="noopener" class="btn btn-outline btn-sm" style="text-decoration:none;">↗️ Mở Gemini Web</a>
          <a href="https://claude.ai/" target="_blank" rel="noopener" class="btn btn-outline btn-sm" style="text-decoration:none;">↗️ Mở Claude</a>
        </div>
        <div class="form-group">
          <label>Dán kết quả câu hỏi từ ChatGPT / Gemini Web vào đây:</label>
          <textarea id="aiFreePasteInput" class="form-control" rows="5" placeholder="Dán toàn bộ câu hỏi AI vừa trả lời vào đây (dạng Câu 1: ... A. B. C. D. Đáp án: ...)"></textarea>
        </div>
        <button type="button" class="btn btn-ai" id="btnParseFreeAi" style="width:100%;margin-bottom:14px;">✅ Bóc tách kết quả &amp; Xem trước để chỉnh sửa</button>
      </div>

      <div id="aiResultArea"></div>
    `,
    `
      <button class="btn btn-outline" id="btnCancelAi">Đóng</button>
      <button class="btn btn-success" id="btnSaveAiQuestions" disabled>💾 Lưu các câu đã chọn vào Ngân hàng</button>
    `,
    'modal-xl'
  );

  const switchAiTab = (tab) => {
    $('aiTabApi').classList.toggle('active', tab === 'api');
    $('aiTabFree').classList.toggle('active', tab === 'free');
    $('aiApiPanel').classList.toggle('hidden', tab !== 'api');
    $('aiFreePanel').classList.toggle('hidden', tab !== 'free');
  };
  $('aiTabApi').addEventListener('click', () => switchAiTab('api'));
  $('aiTabFree').addEventListener('click', () => switchAiTab('free'));

  $('aiGrade').addEventListener('change', (e) => {
    const list = state.standards.filter((s) => String(s.grade) === String(e.target.value));
    $('aiStd').innerHTML = list.map((s) => `<option value="${s.id}">[${escapeHtml(s.lessonTitle || s.unit)} • ${escapeHtml(s.unit)}] ${escapeHtml(s.requirement)}</option>`).join('');
  });

  $('btnCancelAi').addEventListener('click', closeModal);

  const renderEditableAiDrafts = (bannerText) => {
    $('aiResultArea').innerHTML = `
      <div class="alert alert-info">${bannerText} <em>(Bạn có thể sửa trực tiếp nội dung/đáp án ngay bên dưới trước khi lưu!)</em></div>
      <div style="display:flex;flex-direction:column;gap:10px;max-height:320px;overflow-y:auto;">
        ${aiDraftQuestions.map((q, idx) => `
          <div style="border:1px solid var(--border);border-radius:8px;padding:10px 12px;background:#f8fafc;">
            <div style="display:flex;gap:8px;align-items:center;margin-bottom:6px;">
              <input type="checkbox" class="chk-ai-q" data-idx="${idx}" checked />
              <strong>Câu ${idx + 1} (${QUESTION_TYPES[q.type]?.short || q.type} – ${LEVELS[q.level]?.short || q.level})</strong>
            </div>
            <textarea class="form-control ai-edit-content" data-idx="${idx}" rows="2" style="font-size:13px;margin-bottom:6px;">${escapeHtml(q.content)}</textarea>
            ${q.type === 'TNKQ' ? `
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:6px;">
                ${['A', 'B', 'C', 'D'].map((ltr, oi) => `
                  <div style="display:flex;gap:4px;align-items:center;">
                    <strong style="width:18px;">${ltr}.</strong>
                    <input class="form-control ai-edit-opt" data-idx="${idx}" data-oi="${oi}" style="font-size:12.5px;padding:5px 8px;" value="${escapeHtml(q.options?.[oi] || '')}" />
                  </div>
                `).join('')}
              </div>
              <div style="display:flex;gap:10px;align-items:center;">
                <label style="font-size:12px;font-weight:600;">Đáp án đúng:</label>
                <select class="form-control ai-edit-ans" data-idx="${idx}" style="width:90px;padding:4px 8px;font-size:12.5px;">
                  ${['A', 'B', 'C', 'D'].map((c) => `<option value="${c}" ${q.correctAnswer === c ? 'selected' : ''}>${c}</option>`).join('')}
                </select>
              </div>
            ` : q.type === 'TNDS' ? `
              <div style="display:flex;gap:10px;align-items:center;">
                <label style="font-size:12px;font-weight:600;">Đáp án Đúng/Sai:</label>
                <select class="form-control ai-edit-ans" data-idx="${idx}" style="width:130px;padding:4px 8px;font-size:12.5px;">
                  <option value="Đ" ${!/^s/i.test(String(q.correctAnswer || 'Đ').trim()) ? 'selected' : ''}>Đúng (Đ)</option>
                  <option value="S" ${/^s/i.test(String(q.correctAnswer || '').trim()) ? 'selected' : ''}>Sai (S)</option>
                </select>
              </div>
            ` : `
              <div>
                <label style="font-size:12px;font-weight:600;">Đáp án chuẩn:</label>
                <textarea class="form-control ai-edit-ans" data-idx="${idx}" rows="2" style="font-size:12.5px;">${escapeHtml(q.correctAnswer)}</textarea>
              </div>
            `}
          </div>
        `).join('')}
      </div>
    `;
    $('btnSaveAiQuestions').disabled = aiDraftQuestions.length === 0;
  };

  // Tab 1: Gọi API tự động
  $('btnRunAiGen').addEventListener('click', async () => {
    const stdObj = state.standards.find((s) => s.id === $('aiStd').value);
    if (!stdObj) return showToast('Vui lòng chọn Yêu cầu cần đạt!', 'error');
    const btn = $('btnRunAiGen');
    btn.disabled = true;
    btn.textContent = '⏳ AI đang soạn câu hỏi...';
    $('aiResultArea').innerHTML = '';
    $('btnSaveAiQuestions').disabled = true;

    try {
      const level = $('aiLevel').value;
      const type = $('aiType').value;
      const count = Math.min(15, Math.max(1, Number($('aiCount').value) || 5));
      const res = await generateQuestionsWithAI({
        subjectName: sub.name,
        bookSeries: sub.bookSeries,
        standard: stdObj,
        level,
        type,
        count,
        extraNotes: $('aiNotes').value.trim(),
        profileId: $('aiProfileSelect').value
      });

      aiDraftQuestions = res.questions.map((q) => ({
        ...q,
        schoolYear: state.currentYear,
        subjectId: state.currentSubjectId,
        grade: stdObj.grade,
        standardId: stdObj.id,
        topic: stdObj.topic,
        unit: stdObj.unit,
        lessonTitle: stdObj.lessonTitle || stdObj.unit,
        requirement: stdObj.requirement,
        level,
        type: q.type || type,
        createdBy: state.user.username,
        createdByName: state.user.fullName || state.user.username
      }));

      const usedLabel = res.isDemo ? 'Ngân hàng câu hỏi chuẩn YCCĐ' : `${res.usedProfile?.name || res.usedProfile?.model}`;
      renderEditableAiDrafts(`Đã sinh <strong>${aiDraftQuestions.length}</strong> câu hỏi bám sát YCCĐ: <strong>"${escapeHtml(stdObj.requirement)}"</strong> (<em>${escapeHtml(stdObj.lessonTitle || stdObj.unit)}</em>) bằng <strong>${escapeHtml(usedLabel)}</strong>!`);
    } catch (err) {
      $('aiResultArea').innerHTML = `<div class="alert alert-danger" style="white-space:pre-line;">${escapeHtml(err.message)}</div>`;
    } finally {
      btn.disabled = false;
      btn.textContent = '🚀 Sinh câu hỏi tự động bằng API';
    }
  });

  // Tab 2: Copy Prompt & Bóc tách kết quả ChatGPT / Gemini Web
  $('btnCopyFreePrompt').addEventListener('click', () => {
    const stdObj = state.standards.find((s) => s.id === $('aiStd').value);
    if (!stdObj) return showToast('Vui lòng chọn Yêu cầu cần đạt trước!', 'error');
    const promptText = buildCopyPastePrompt({
      subjectName: sub.name,
      bookSeries: sub.bookSeries,
      standard: stdObj,
      level: $('aiLevel').value,
      type: $('aiType').value,
      count: Math.min(15, Math.max(1, Number($('aiCount').value) || 5)),
      extraNotes: $('aiNotes').value.trim()
    });
    navigator.clipboard?.writeText(promptText)
      .then(() => showToast('Đã copy Prompt chuẩn! Hãy dán vào ChatGPT / Gemini Web rồi dán kết quả về đây.', 'success'))
      .catch(() => {
        $('aiFreePasteInput').value = promptText;
        showToast('Prompt đã được đưa vào ô văn bản để bạn Copy (Ctrl+A, Ctrl+C)!', 'info');
      });
  });

  $('btnParseFreeAi').addEventListener('click', () => {
    const stdObj = state.standards.find((s) => s.id === $('aiStd').value);
    if (!stdObj) return showToast('Vui lòng chọn Yêu cầu cần đạt!', 'error');
    const raw = $('aiFreePasteInput').value.trim();
    if (!raw) return showToast('Vui lòng dán kết quả từ ChatGPT / Gemini Web trước!', 'error');

    const level = $('aiLevel').value;
    const type = $('aiType').value;
    const parsed = parseAiPastedResult(raw, type);
    if (!parsed.length) {
      $('aiResultArea').innerHTML = '<div class="alert alert-warning">Không bóc tách được câu hỏi nào! Đảm bảo kết quả có dạng <code>Câu 1: ... A. B. C. D. Đáp án: ...</code> hoặc mảng JSON.</div>';
      return;
    }

    aiDraftQuestions = parsed.map((q) => ({
      ...q,
      schoolYear: state.currentYear,
      subjectId: state.currentSubjectId,
      grade: stdObj.grade,
      standardId: stdObj.id,
      topic: stdObj.topic,
      unit: stdObj.unit,
      requirement: stdObj.requirement,
      level,
      type: q.type || type,
      createdBy: state.user.username,
      createdByName: state.user.fullName || state.user.username
    }));
    renderEditableAiDrafts(`Đã bóc tách thành công <strong>${aiDraftQuestions.length}</strong> câu hỏi từ ChatGPT / Gemini Web!`);
  });

  // Lưu các câu đã chỉnh sửa & tích chọn
  $('btnSaveAiQuestions').addEventListener('click', async () => {
    const idxs = Array.from(document.querySelectorAll('.chk-ai-q:checked')).map((el) => Number(el.dataset.idx));
    if (idxs.length === 0) return showToast('Chưa chọn câu hỏi nào!', 'error');

    const selected = idxs.map((idx) => {
      const base = { ...aiDraftQuestions[idx] };
      const contentEl = document.querySelector(`.ai-edit-content[data-idx="${idx}"]`);
      if (contentEl) base.content = contentEl.value.trim();

      if (base.type === 'TNKQ') {
        base.options = [0, 1, 2, 3].map((oi) => {
          const el = document.querySelector(`.ai-edit-opt[data-idx="${idx}"][data-oi="${oi}"]`);
          return el ? el.value.trim() : (base.options?.[oi] || '');
        });
        const ansEl = document.querySelector(`.ai-edit-ans[data-idx="${idx}"]`);
        if (ansEl) base.correctAnswer = ansEl.value;
      } else if (base.type === 'TNDS') {
        base.options = [];
        const ansEl = document.querySelector(`.ai-edit-ans[data-idx="${idx}"]`);
        base.correctAnswer = ansEl && ansEl.value === 'S' ? 'S' : 'Đ';
      } else {
        const ansEl = document.querySelector(`.ai-edit-ans[data-idx="${idx}"]`);
        if (ansEl) base.correctAnswer = ansEl.value.trim();
      }
      return base;
    });

    try {
      await api.bulkSaveQuestions(selected);
      closeModal();
      showToast(`Đã lưu ${selected.length} câu hỏi AI vào Ngân hàng!`, 'success');
      await reloadData();
    } catch (err) {
      showToast('Lỗi lưu câu hỏi: ' + err.message, 'error');
    }
  });
}

/* ==================== TAB 4: TẠO ĐỀ, GỢI Ý 40-30-20-10 & CHỈNH ĐIỂM TỪNG CÂU ==================== */
function renderExamTab() {
  const sub = currentSubject();
  if (!sub.grades.includes(String(state.examMeta.grade))) {
    state.examMeta.grade = sub.grades[0] || '6';
    state.selectedExamLessons = [];
    state.examLessonsInitKey = '';
    state.examMatrixCounts = {};
    state.generatedExam = null;
  }
  const grade = String(state.examMeta.grade);
  const gradeStds = state.standards.filter((s) => String(s.grade) === grade);
  const gradeQs = state.questions.filter((q) => String(q.grade) === grade);

  // Gom danh sách Tựa bài học -> Yêu cầu cần đạt (giống hệt Xuất Đề cương ôn tập)
  const lessonSet = new Set();
  getLessonCatalogForGrade(grade).forEach((l) => { if (l.title) lessonSet.add(l.title); });
  gradeStds.forEach((s) => { if (s.lessonTitle || s.unit) lessonSet.add(s.lessonTitle || s.unit); });
  gradeQs.forEach((q) => {
    const lt = resolveQuestionLessonTitle(q, gradeStds);
    if (lt) lessonSet.add(lt);
  });

  const extractLessonNum = (u) => {
    const m = String(u || '').match(/^Bài\s+(\d+)/i);
    return m ? Number(m[1]) : 999;
  };
  const allLessons = Array.from(lessonSet).sort((a, b) => extractLessonNum(a) - extractLessonNum(b));

  const slots = ['NB_TN', 'NB_DS', 'NB_TL', 'TH_TN', 'TH_DS', 'TH_TL', 'VD_TN', 'VD_DS', 'VD_TL', 'VDC_TN', 'VDC_DS', 'VDC_TL'];
  const slotToMeta = (slot) => {
    const [lvl, tp] = slot.split('_');
    return { level: lvl, type: tp === 'TN' ? 'TNKQ' : (tp === 'DS' ? 'TNDS' : 'TL') };
  };

  const lessonDataMap = {};
  allLessons.forEach((lt) => {
    const lessonStds = gradeStds.filter((s) => (s.lessonTitle || s.unit) === lt);
    const lessonQs = gradeQs.filter((q) => resolveQuestionLessonTitle(q, gradeStds) === lt);
    const usedQIds = new Set();

    const stdEntries = lessonStds.map((s) => {
      const matchedQs = lessonQs.filter((q) => {
        if (usedQIds.has(q.id)) return false;
        const byId = String(q.standardId || '').trim() === String(s.id).trim();
        const byReq = String(q.requirement || '').trim().toLowerCase() === String(s.requirement || '').trim().toLowerCase();
        return byId || byReq;
      });
      matchedQs.forEach((q) => usedQIds.add(q.id));

      const availBySlot = {};
      slots.forEach((sl) => {
        const { level, type } = slotToMeta(sl);
        availBySlot[sl] = matchedQs.filter((q) => q.level === level && q.type === type).length;
      });

      return {
        key: s.id,
        standardId: s.id,
        topic: s.topic,
        unit: s.unit,
        lessonTitle: lt,
        requirement: s.requirement,
        standards: [s],
        availBySlot,
        totalAvail: matchedQs.length
      };
    });

    // Câu hỏi thuộc tựa bài này nhưng chưa khớp standardId cụ thể
    const orphanQs = lessonQs.filter((q) => !usedQIds.has(q.id));
    if (orphanQs.length > 0) {
      const availBySlot = {};
      slots.forEach((sl) => {
        const { level, type } = slotToMeta(sl);
        availBySlot[sl] = orphanQs.filter((q) => q.level === level && q.type === type).length;
      });
      stdEntries.push({
        key: `__other__${lt}`,
        isOrphan: true,
        allowedIds: orphanQs.map((q) => q.id),
        topic: orphanQs[0].topic || lt,
        unit: orphanQs[0].unit || lt,
        lessonTitle: lt,
        requirement: 'Các câu hỏi khác thuộc bài học này',
        standards: [],
        availBySlot,
        totalAvail: orphanQs.length
      });
    }

    const totalAvailBySlot = {};
    slots.forEach((sl) => {
      totalAvailBySlot[sl] = stdEntries.reduce((sum, e) => sum + (e.availBySlot[sl] || 0), 0);
    });
    const totalAvail = stdEntries.reduce((sum, e) => sum + e.totalAvail, 0);

    lessonDataMap[lt] = { stdEntries, totalAvailBySlot, totalAvail };
  });

  // Chỉ tự động chọn mặc định lần đầu vào hoặc khi đổi môn/lớp (không bao giờ tự chọn lại sau khi bấm "Bỏ chọn tất cả")
  const initKey = `${state.currentSubjectId}_${grade}`;
  if (state.examLessonsInitKey !== initKey) {
    state.selectedExamLessons = allLessons.filter((lt) => lessonDataMap[lt].totalAvail > 0);
    if (state.selectedExamLessons.length === 0) state.selectedExamLessons = [...allLessons];
    state.examLessonsInitKey = initKey;
  }

  const chosenLessonSet = new Set(state.selectedExamLessons);
  const activeStdRows = [];
  allLessons.forEach((lt) => {
    if (!chosenLessonSet.has(lt)) return;
    lessonDataMap[lt].stdEntries.forEach((entry) => activeStdRows.push(entry));
  });

  // Tính dự kiến điểm & tỉ lệ hiện tại trên bảng ma trận (chỉ tính các bài đang được chọn)
  const est = { NB: 0, TH: 0, VD: 0, VDC: 0 };
  const tnPt = Number(state.examMeta.tnPoint) || 0;
  const dsPt = Number(state.examMeta.dsPoint) || 0;
  const tlPt = Number(state.examMeta.tlPoint) || 0;

  // Tính tổng điểm cấu trúc nhanh do người dùng nhập (Số câu x Điểm/câu)
  const targetTn = Math.max(0, Number(state.examMeta.targetTnCount) || 0);
  const targetDs = Math.max(0, Number(state.examMeta.targetDsCount) || 0);
  const targetTl = Math.max(0, Number(state.examMeta.targetTlCount) || 0);
  const cfgTnSub = round2(targetTn * tnPt);
  const cfgDsSub = round2(targetDs * dsPt);
  const cfgTlSub = round2(targetTl * tlPt);
  const cfgTotal = round2(cfgTnSub + cfgDsSub + cfgTlSub);
  const isCfgTotalTen = Math.abs(cfgTotal - 10) < 0.001;

  activeStdRows.forEach((u) => {
    const c = state.examMatrixCounts[u.key] || {};
    ['NB', 'TH', 'VD', 'VDC'].forEach((lvl) => {
      est[lvl] = round2(
        est[lvl] +
        (Number(c[`${lvl}_TN`]) || 0) * tnPt +
        (Number(c[`${lvl}_DS`]) || 0) * dsPt +
        (Number(c[`${lvl}_TL`]) || 0) * tlPt
      );
    });
  });
  const estTotal = round2(est.NB + est.TH + est.VD + est.VDC);
  const isEstTotalTen = Math.abs(estTotal - 10) < 0.001;
  const estPct = (val) => (estTotal > 0 ? Math.round((val / estTotal) * 100) : 0);

  const matrixRowsHtml = allLessons.length === 0
    ? `<tr><td colspan="14" style="text-align:center;color:var(--text-muted);padding:18px;">Chưa có dữ liệu Tựa bài học / Yêu cầu cần đạt cho lớp ${escapeHtml(grade)}.</td></tr>`
    : allLessons.map((lt, lIdx) => {
      const data = lessonDataMap[lt];
      const isChecked = chosenLessonSet.has(lt);

      const lessonSlotCells = slots.map((slot) => {
        const chosenCnt = isChecked
          ? data.stdEntries.reduce((sum, e) => sum + (Number(state.examMatrixCounts[e.key]?.[slot]) || 0), 0)
          : 0;
        const availCnt = data.totalAvailBySlot[slot] || 0;
        return `
          <td style="text-align:center;font-size:11.5px;padding:6px 3px;color:${chosenCnt > 0 ? '#1d4ed8' : (availCnt > 0 ? '#334155' : '#94a3b8')};font-weight:${chosenCnt > 0 ? '700' : '500'};">
            ${chosenCnt}/${availCnt}
          </td>
        `;
      }).join('');

      const headerRow = `
        <tr style="background:${isChecked ? '#eef2ff' : '#f8fafc'};">
          <td style="text-align:center;">
            <input type="checkbox" class="chk-ex-lesson" data-idx="${lIdx}" value="${escapeHtml(lt)}" ${isChecked ? 'checked' : ''} />
          </td>
          <td style="font-size:12.5px;">
            <strong style="color:var(--primary);">📘 ${escapeHtml(lt)}</strong>
            <span style="font-size:11px;color:var(--text-muted);margin-left:4px;">(${data.stdEntries.length} YCCĐ • ${data.totalAvail} câu)</span>
          </td>
          ${lessonSlotCells}
        </tr>
      `;

      const stdRows = isChecked ? data.stdEntries.map((entry) => {
        const saved = state.examMatrixCounts[entry.key] || {};
        const inputsHtml = slots.map((slot) => {
          const avail = entry.availBySlot[slot] || 0;
          return `
            <td style="text-align:center;padding:5px 3px;">
              <input type="number" min="0" max="${Math.max(avail, 20)}" class="matrix-input" style="width:44px;"
                     data-key="${escapeHtml(entry.key)}" data-slot="${slot}" value="${saved[slot] || 0}" />
              <span class="matrix-avail" style="${avail > 0 ? 'color:#047857;font-weight:600;' : ''}">${avail}</span>
            </td>
          `;
        }).join('');

        return `
          <tr style="background:#fff;">
            <td></td>
            <td style="padding-left:18px;font-size:12px;line-height:1.4;">
              <span style="color:#64748b;">↳</span>
              <span class="badge badge-grade" style="font-size:10px;padding:1px 5px;margin-right:4px;">${escapeHtml(entry.unit)}</span>
              <strong>${escapeHtml(entry.requirement)}</strong>
            </td>
            ${inputsHtml}
          </tr>
        `;
      }).join('') : '';

      return headerRow + stdRows;
    }).join('');

  let previewSectionHtml = '';
  if (state.generatedExam) {
    const ex = state.generatedExam;
    const isExamTen = Math.abs(ex.totalPoints - 10) < 0.001;
    const warnHtml = ex.warnings.length > 0
      ? `<div class="alert alert-warning"><strong>Lưu ý thiếu câu hỏi trong ngân hàng:</strong><ul style="margin:4px 0 0 18px;">${ex.warnings.map((w) => `<li>${escapeHtml(w)}</li>`).join('')}</ul></div>`
      : '';
    const pointAlertHtml = !isExamTen
      ? `<div class="alert alert-danger no-print">
          <strong>⚠️ Tổng điểm đề hiện tại là ${ex.totalPoints} / 10 điểm (${ex.totalPoints < 10 ? `còn thiếu ${round2(10 - ex.totalPoints)} điểm` : `đang thừa ${round2(ex.totalPoints - 10)} điểm`})!</strong>
          Vui lòng vào tab <strong>✏️ Chỉnh điểm từng câu</strong> hoặc điều chỉnh lại số lượng câu trong bảng ma trận để <strong>tổng điểm đúng bằng 10.0 điểm</strong> trước khi xuất file Word.
        </div>`
      : `<div class="alert alert-success no-print">✅ Tổng điểm đề kiểm tra đạt chuẩn <strong>10.0 / 10 điểm</strong>. Bạn có thể xuất file Word (.doc) ngay!</div>`;

    const allPicked = [...ex.selectedTN, ...ex.selectedDS, ...ex.selectedTL];

    let currentPreviewHtml = '';
    if (state.examPreviewTab === 'scoring') {
      currentPreviewHtml = `
        <div class="alert alert-info" style="font-family:inherit;">
          Nhập trực tiếp <strong>Điểm cho từng câu hỏi</strong> dưới đây sao cho <strong>Tổng điểm = 10.0 điểm</strong>. Hệ thống sẽ tự động cập nhật lại Khung Ma trận, Bảng Đặc tả, Đề kiểm tra và Đáp án!
          (Với câu <strong>Trắc nghiệm Đúng/Sai</strong>: mỗi ý là 1 câu độc lập, mặc định 0.25 điểm/câu).
        </div>
        <table class="data-table" style="font-family:'Be Vietnam Pro',sans-serif;">
          <thead>
            <tr>
              <th style="width:75px;">Mã câu</th>
              <th style="width:90px;">Loại</th>
              <th style="width:105px;">Mức độ</th>
              <th>Nội dung câu hỏi</th>
              <th style="width:115px;">Điểm câu này</th>
            </tr>
          </thead>
          <tbody>
            ${allPicked.map((q) => `
              <tr>
                <td><strong>${escapeHtml(q.examCode)}</strong></td>
                <td><span class="badge ${QUESTION_TYPES[q.type]?.badgeClass || 'badge-tn'}">${QUESTION_TYPES[q.type]?.short || q.type}</span></td>
                <td><span class="badge ${LEVELS[q.level]?.badgeClass || 'badge-grade'}">${LEVELS[q.level]?.short || q.level}</span></td>
                <td style="font-size:13px;">${escapeHtml(q.content)}</td>
                <td>
                  <input type="number" step="0.05" min="0" class="form-control per-q-point-input"
                         data-qid="${escapeHtml(q.id)}" value="${q.examPoints}" style="width:88px;text-align:center;font-weight:700;" />
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      `;
    } else if (state.examPreviewTab === 'matrix') currentPreviewHtml = renderMatrixHtml(ex);
    else if (state.examPreviewTab === 'spec') currentPreviewHtml = renderSpecHtml(ex);
    else if (state.examPreviewTab === 'paper') currentPreviewHtml = renderExamPaperHtml(ex);
    else currentPreviewHtml = renderAnswerKeyHtml(ex);

    previewSectionHtml = `
      <div class="card">
        <div class="card-header no-print">
          <h3 class="card-title">Kết quả Đề &amp; Ma trận (${ex.selectedTN.length} TNKQ + ${ex.selectedDS.length} Đ/S + ${ex.selectedTL.length} TL = <span style="color:${isExamTen ? 'var(--success)' : 'var(--danger)'};">${ex.totalPoints} / 10 điểm</span>)</h3>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-outline btn-sm" id="btnRegenExam">🔀 Xáo trộn đề mới</button>
            <button class="btn btn-primary btn-sm" id="btnExportMatrixDoc">⬇️ Xuất Ma trận &amp; Đặc tả (.doc)</button>
            <button class="btn btn-success btn-sm" id="btnExportExamDoc">⬇️ Xuất Đề &amp; Đáp án (.doc)</button>
            <button class="btn btn-ai btn-sm" id="btnExportFullDoc">📦 Xuất Trọn bộ (.doc)</button>
            <button class="btn btn-outline btn-sm" id="btnPrintExam">🖨️ In / PDF</button>
          </div>
        </div>
        ${pointAlertHtml}
        ${warnHtml}
        <div class="preview-tabs no-print">
          <button class="preview-tab ${state.examPreviewTab === 'scoring' ? 'active' : ''}" data-ptab="scoring">✏️ Chỉnh điểm từng câu (${ex.totalPoints}/10đ)</button>
          <button class="preview-tab ${state.examPreviewTab === 'matrix' ? 'active' : ''}" data-ptab="matrix">1. Khung Ma trận</button>
          <button class="preview-tab ${state.examPreviewTab === 'spec' ? 'active' : ''}" data-ptab="spec">2. Bảng Đặc tả</button>
          <button class="preview-tab ${state.examPreviewTab === 'paper' ? 'active' : ''}" data-ptab="paper">3. Đề kiểm tra</button>
          <button class="preview-tab ${state.examPreviewTab === 'answer' ? 'active' : ''}" data-ptab="answer">4. Đáp án &amp; HDC</button>
        </div>
        <div class="doc-preview-box">${currentPreviewHtml}</div>
      </div>
    `;
  }

  $('tabContent').innerHTML = `
    <div class="card no-print">
      <div class="card-header">
        <h3 class="card-title">1. Thông tin chung &amp; Cấu trúc số lượng – điểm (Tổng bắt buộc = 10 điểm)</h3>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn btn-outline btn-sm" id="btnClearMatrix">Xoá trắng số lượng ma trận</button>
        </div>
      </div>

      <div class="form-row" style="margin-bottom:14px;">
        <div class="form-group" style="margin-bottom:0;">
          <label>Tên trường</label>
          <input id="exSchool" class="form-control" value="${escapeHtml(state.examMeta.schoolName)}" />
        </div>
        <div class="form-group" style="margin-bottom:0;">
          <label>Tiêu đề kỳ kiểm tra</label>
          <input id="exTitle" class="form-control" value="${escapeHtml(state.examMeta.examTitle)}" />
        </div>
        <div class="form-group" style="margin-bottom:0;">
          <label>Khối lớp</label>
          <select id="exGrade" class="form-control">
            ${sub.grades.map((g) => `<option value="${g}" ${grade === String(g) ? 'selected' : ''}>${escapeHtml(sub.name)} Lớp ${g}</option>`).join('')}
          </select>
        </div>
        <div class="form-group" style="margin-bottom:0;">
          <label>Thời gian (phút)</label>
          <input type="number" id="exDuration" class="form-control" value="${state.examMeta.duration}" />
        </div>
      </div>

      <!-- BẢNG ĐIỀU CHỈNH SỐ LƯỢNG & ĐIỂM TỪNG LOẠI CÂU HỎI (TỔNG = 10 ĐIỂM) -->
      <div style="background:#f8fafc;border:1px solid var(--border);border-radius:10px;padding:14px;margin-bottom:16px;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:10px;">
          <strong style="font-size:13.5px;">⚖️ Điều chỉnh số lượng câu hỏi &amp; điểm theo từng loại (Tổng phải bằng 10.0 điểm):</strong>
          <span class="badge ${isCfgTotalTen ? 'badge-th' : 'badge-vdc'}" style="font-size:13px;padding:5px 12px;">
            Tổng cấu trúc: ${cfgTotal} / 10.0 điểm ${isCfgTotalTen ? '✓ Đạt chuẩn' : (cfgTotal < 10 ? `(Thiếu ${round2(10 - cfgTotal)}đ)` : `(Thừa ${round2(cfgTotal - 10)}đ)`)}
          </span>
        </div>
        <div class="form-row">
          <div style="background:#fff;border:1px solid var(--border);border-radius:8px;padding:10px;">
            <div style="font-weight:700;color:#4338ca;margin-bottom:6px;">Trắc nghiệm (TNKQ) = ${cfgTnSub}đ</div>
            <div style="display:flex;gap:8px;">
              <div style="flex:1;"><label style="font-size:11.5px;">Số câu TNKQ</label><input type="number" min="0" id="exTargetTn" class="form-control" value="${targetTn}" /></div>
              <div style="flex:1;"><label style="font-size:11.5px;">Điểm / câu</label><input type="number" step="0.05" min="0" id="exTnPoint" class="form-control" value="${tnPt}" /></div>
            </div>
          </div>
          <div style="background:#fff;border:1px solid var(--border);border-radius:8px;padding:10px;">
            <div style="font-weight:700;color:#0f766e;margin-bottom:6px;">Đúng / Sai (TNDS) = ${cfgDsSub}đ</div>
            <div style="display:flex;gap:8px;">
              <div style="flex:1;"><label style="font-size:11.5px;">Số câu Đ/S</label><input type="number" min="0" id="exTargetDs" class="form-control" value="${targetDs}" /></div>
              <div style="flex:1;"><label style="font-size:11.5px;">Điểm / câu</label><input type="number" step="0.05" min="0" id="exDsPoint" class="form-control" value="${dsPt}" /></div>
            </div>
          </div>
          <div style="background:#fff;border:1px solid var(--border);border-radius:8px;padding:10px;">
            <div style="font-weight:700;color:#7e22ce;margin-bottom:6px;">Tự luận (TL) = ${cfgTlSub}đ</div>
            <div style="display:flex;gap:8px;">
              <div style="flex:1;"><label style="font-size:11.5px;">Số câu TL</label><input type="number" min="0" id="exTargetTl" class="form-control" value="${targetTl}" /></div>
              <div style="flex:1;"><label style="font-size:11.5px;">Điểm / câu</label><input type="number" step="0.25" min="0" id="exTlPoint" class="form-control" value="${tlPt}" /></div>
            </div>
          </div>
        </div>
        <div style="margin-top:10px;display:flex;justify-content:flex-end;">
          <button class="btn btn-ai btn-sm" id="btnSuggest40302010">🎯 Phân bổ tự động số câu trên vào các YCCĐ đã chọn (ưu tiên 40-30-20-10)</button>
        </div>
      </div>

      <!-- THANH THEO DÕI TỈ LỆ GỢI Ý 40-30-20-10 -->
      <div class="ratio-bar-grid">
        <div class="ratio-chip" style="border-left:4px solid #0284c7;">
          <div>Nhận biết (Gợi ý: <strong>40%</strong>)</div>
          <div>Trên ma trận: <strong style="color:#0369a1;">${estPct(est.NB)}%</strong> (${est.NB}đ)</div>
        </div>
        <div class="ratio-chip" style="border-left:4px solid #059669;">
          <div>Thông hiểu (Gợi ý: <strong>30%</strong>)</div>
          <div>Trên ma trận: <strong style="color:#047857;">${estPct(est.TH)}%</strong> (${est.TH}đ)</div>
        </div>
        <div class="ratio-chip" style="border-left:4px solid #d97706;">
          <div>Vận dụng (Gợi ý: <strong>20%</strong>)</div>
          <div>Trên ma trận: <strong style="color:#b45309;">${estPct(est.VD)}%</strong> (${est.VD}đ)</div>
        </div>
        <div class="ratio-chip" style="border-left:4px solid #dc2626;">
          <div>Vận dụng cao (Gợi ý: <strong>10%</strong>)</div>
          <div>Trên ma trận: <strong style="color:#b91c1c;">${estPct(est.VDC)}%</strong> (${est.VDC}đ)</div>
        </div>
        <div class="ratio-chip" style="border-left:4px solid ${isEstTotalTen ? 'var(--success)' : 'var(--danger)'};background:${isEstTotalTen ? 'var(--success-bg)' : 'var(--danger-bg)'};">
          <div>Tổng điểm bảng ma trận</div>
          <div><strong style="color:${isEstTotalTen ? '#047857' : '#b91c1c'};">${estTotal} / 10.0 điểm</strong></div>
        </div>
      </div>

      <!-- THANH CHỌN TỰA BÀI & YÊU CẦU CẦN ĐẠT (GIỐNG XUẤT ĐỀ CƯƠNG ÔN TẬP) -->
      <div style="margin-bottom:8px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
        <strong>Chọn Tựa bài &amp; Tuỳ chỉnh số câu hỏi theo từng Yêu cầu cần đạt (${state.selectedExamLessons.length}/${allLessons.length} tựa bài):</strong>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button type="button" class="btn btn-outline btn-sm" id="btnExamSelectWithQ">Chọn các bài có câu hỏi</button>
          <button type="button" class="btn btn-outline btn-sm" id="btnExamSelectGk1">⚡ Giữa kì 1 (Bài 1 → Bài 5)</button>
          <button type="button" class="btn btn-outline btn-sm" id="btnExamSelectAll">Chọn tất cả</button>
          <button type="button" class="btn btn-outline btn-sm" id="btnExamClearAll">Bỏ chọn tất cả</button>
        </div>
      </div>

      <div class="table-wrap" style="margin-bottom:14px;max-height:480px;overflow-y:auto;">
        <table class="data-table">
          <thead>
            <tr>
              <th rowspan="2" style="width:42px;text-align:center;">Chọn</th>
              <th rowspan="2" style="min-width:260px;">Tựa bài học / Yêu cầu cần đạt</th>
              <th colspan="3" style="text-align:center;background:#e0f2fe;">Nhận biết (40%)</th>
              <th colspan="3" style="text-align:center;background:#ecfdf5;">Thông hiểu (30%)</th>
              <th colspan="3" style="text-align:center;background:#fef3c7;">Vận dụng (20%)</th>
              <th colspan="3" style="text-align:center;background:#fee2e2;">VD cao (10%)</th>
            </tr>
            <tr>
              <th style="text-align:center;font-size:11px;">TN</th><th style="text-align:center;font-size:11px;">Đ/S</th><th style="text-align:center;font-size:11px;">TL</th>
              <th style="text-align:center;font-size:11px;">TN</th><th style="text-align:center;font-size:11px;">Đ/S</th><th style="text-align:center;font-size:11px;">TL</th>
              <th style="text-align:center;font-size:11px;">TN</th><th style="text-align:center;font-size:11px;">Đ/S</th><th style="text-align:center;font-size:11px;">TL</th>
              <th style="text-align:center;font-size:11px;">TN</th><th style="text-align:center;font-size:11px;">Đ/S</th><th style="text-align:center;font-size:11px;">TL</th>
            </tr>
          </thead>
          <tbody>${matrixRowsHtml}</tbody>
        </table>
      </div>

      <div style="display:flex;justify-content:flex-end;">
        <button class="btn btn-primary" id="btnGenerateExam" style="padding:11px 22px;font-size:14px;">
          🎲 Sinh đề kiểm tra ngẫu nhiên &amp; Lập Ma trận
        </button>
      </div>
    </div>

    ${previewSectionHtml}
  `;

  $('exSchool').addEventListener('input', (e) => (state.examMeta.schoolName = e.target.value));
  $('exTitle').addEventListener('input', (e) => (state.examMeta.examTitle = e.target.value));
  $('exDuration').addEventListener('input', (e) => (state.examMeta.duration = Number(e.target.value) || 45));
  $('exTargetTn').addEventListener('change', (e) => { state.examMeta.targetTnCount = Math.max(0, Number(e.target.value) || 0); renderExamTab(); });
  $('exTargetDs').addEventListener('change', (e) => { state.examMeta.targetDsCount = Math.max(0, Number(e.target.value) || 0); renderExamTab(); });
  $('exTargetTl').addEventListener('change', (e) => { state.examMeta.targetTlCount = Math.max(0, Number(e.target.value) || 0); renderExamTab(); });
  $('exTnPoint').addEventListener('change', (e) => { state.examMeta.tnPoint = Math.max(0, Number(e.target.value) || 0); renderExamTab(); });
  $('exDsPoint').addEventListener('change', (e) => { state.examMeta.dsPoint = Math.max(0, Number(e.target.value) || 0); renderExamTab(); });
  $('exTlPoint').addEventListener('change', (e) => { state.examMeta.tlPoint = Math.max(0, Number(e.target.value) || 0); renderExamTab(); });
  $('exGrade').addEventListener('change', (e) => {
    state.examMeta.grade = e.target.value;
    state.selectedExamLessons = [];
    state.examLessonsInitKey = '';
    state.examMatrixCounts = {};
    state.generatedExam = null;
    renderExamTab();
  });

  document.querySelectorAll('.chk-ex-lesson').forEach((chk) => {
    chk.addEventListener('change', () => {
      state.selectedExamLessons = Array.from(document.querySelectorAll('.chk-ex-lesson:checked')).map((el) => el.value);
      state.examLessonsInitKey = initKey;
      renderExamTab();
    });
  });

  $('btnExamSelectWithQ').addEventListener('click', () => {
    state.selectedExamLessons = allLessons.filter((lt) => lessonDataMap[lt].totalAvail > 0);
    state.examLessonsInitKey = initKey;
    renderExamTab();
  });

  $('btnExamSelectGk1').addEventListener('click', () => {
    state.selectedExamLessons = allLessons.filter((lt) => extractLessonNum(lt) <= 5);
    state.examLessonsInitKey = initKey;
    renderExamTab();
  });

  $('btnExamSelectAll').addEventListener('click', () => {
    state.selectedExamLessons = [...allLessons];
    state.examLessonsInitKey = initKey;
    renderExamTab();
  });

  $('btnExamClearAll').addEventListener('click', () => {
    state.selectedExamLessons = [];
    state.examLessonsInitKey = initKey;
    state.examMatrixCounts = {};
    state.generatedExam = null;
    renderExamTab();
  });

  document.querySelectorAll('.matrix-input').forEach((inp) => {
    inp.addEventListener('change', (e) => {
      const key = e.target.dataset.key;
      const slot = e.target.dataset.slot;
      if (!state.examMatrixCounts[key]) state.examMatrixCounts[key] = {};
      state.examMatrixCounts[key][slot] = Math.max(0, Number(e.target.value) || 0);
      renderExamTab();
    });
  });

  $('btnClearMatrix').addEventListener('click', () => {
    state.examMatrixCounts = {};
    state.generatedExam = null;
    renderExamTab();
  });

  $('btnSuggest40302010').addEventListener('click', () => {
    if (activeStdRows.length === 0) {
      showToast('Chưa chọn Tựa bài học nào! Vui lòng tích chọn ít nhất 1 bài trước khi phân bổ ma trận.', 'error');
      return;
    }
    if (!isCfgTotalTen) {
      showToast(`Tổng điểm cấu trúc đang là ${cfgTotal} điểm (bắt buộc phải bằng 10.0 điểm)! Vui lòng điều chỉnh số câu hoặc điểm mỗi câu.`, 'error');
      return;
    }
    state.examMatrixCounts = suggestMatrix40302010({
      unitList: activeStdRows,
      gradeQuestions: gradeQs,
      tnPoint: state.examMeta.tnPoint,
      dsPoint: state.examMeta.dsPoint,
      tlPoint: state.examMeta.tlPoint,
      targetTnCount: state.examMeta.targetTnCount,
      targetDsCount: state.examMeta.targetDsCount,
      targetTlCount: state.examMeta.targetTlCount
    });
    runExamGeneration(activeStdRows);
  });

  $('btnGenerateExam').addEventListener('click', () => runExamGeneration(activeStdRows));

  if (state.generatedExam) {
    const requireTotalTen = () => {
      if (Math.abs(state.generatedExam.totalPoints - 10) >= 0.001) {
        showToast(`Tổng điểm đề đang là ${state.generatedExam.totalPoints} điểm! Bắt buộc phải bằng đúng 10.0 điểm mới được xuất file.`, 'error');
        state.examPreviewTab = 'scoring';
        renderExamTab();
        return false;
      }
      return true;
    };

    document.querySelectorAll('.preview-tab').forEach((tabBtn) => {
      tabBtn.addEventListener('click', () => {
        state.examPreviewTab = tabBtn.dataset.ptab;
        renderExamTab();
      });
    });

    document.querySelectorAll('.per-q-point-input').forEach((inp) => {
      inp.addEventListener('change', (e) => {
        const qid = e.target.dataset.qid;
        const val = Math.max(0, Number(e.target.value) || 0);
        const ex = state.generatedExam;
        [...ex.selectedTN, ...ex.selectedDS, ...ex.selectedTL].forEach((q) => {
          if (q.id === qid) q.examPoints = val;
        });
        recalculateExamStats(ex);
        renderExamTab();
      });
    });

    $('btnRegenExam').addEventListener('click', () => runExamGeneration(activeStdRows));
    $('btnPrintExam').addEventListener('click', () => {
      if (!requireTotalTen()) return;
      window.print();
    });

    $('btnExportMatrixDoc').addEventListener('click', () => {
      if (!requireTotalTen()) return;
      const html = renderMatrixHtml(state.generatedExam) + '<div class="page-break"></div>' + renderSpecHtml(state.generatedExam);
      exportToWordDoc(html, `Ma_Tran_Dac_Ta_${sub.name}_Lop${state.examMeta.grade}_${state.currentYear}.doc`);
      showToast('Đã xuất file Word Ma trận & Đặc tả (.doc)!', 'success');
    });

    $('btnExportExamDoc').addEventListener('click', () => {
      if (!requireTotalTen()) return;
      const html = renderExamPaperHtml(state.generatedExam) + '<div class="page-break"></div>' + renderAnswerKeyHtml(state.generatedExam);
      exportToWordDoc(html, `De_Kiem_Tra_${sub.name}_Lop${state.examMeta.grade}_${state.currentYear}.doc`);
      showToast('Đã xuất file Word Đề kiểm tra & Đáp án (.doc)!', 'success');
    });

    $('btnExportFullDoc').addEventListener('click', () => {
      if (!requireTotalTen()) return;
      const html = [
        renderMatrixHtml(state.generatedExam),
        renderSpecHtml(state.generatedExam),
        renderExamPaperHtml(state.generatedExam),
        renderAnswerKeyHtml(state.generatedExam)
      ].join('<div class="page-break"></div>');
      exportToWordDoc(html, `Tron_Bo_De_Ma_Tran_${sub.name}_Lop${state.examMeta.grade}_${state.currentYear}.doc`);
      showToast('Đã xuất trọn bộ Ma trận + Đặc tả + Đề + Đáp án (.doc)!', 'success');
    });
  }
}

function runExamGeneration(stdRows) {
  const sub = currentSubject();
  const unitRows = stdRows.map((u) => ({
    topic: u.topic,
    unit: u.unit,
    lessonTitle: u.lessonTitle,
    standardId: u.standardId,
    requirement: u.requirement,
    isOrphan: u.isOrphan,
    allowedIds: u.allowedIds,
    standardIds: (u.standards || []).map((s) => s.id),
    counts: state.examMatrixCounts[u.key] || {}
  }));

  const exam = generateRandomExam({
    meta: { ...state.examMeta, schoolYear: state.currentYear, subjectName: sub.name },
    unitRows,
    allQuestions: state.questions,
    allStandards: state.standards
  });

  if (exam.selectedTN.length === 0 && exam.selectedDS.length === 0 && exam.selectedTL.length === 0) {
    showToast('Vui lòng chọn Tựa bài học, nhập số lượng câu hỏi theo YCCĐ hoặc bấm "Phân bổ tự động"!', 'error');
    return;
  }

  state.generatedExam = exam;
  renderExamTab();
  showToast(`Đã sinh đề gồm ${exam.selectedTN.length} TNKQ, ${exam.selectedDS.length} Đúng/Sai, ${exam.selectedTL.length} Tự luận!`, 'success');
}

/* ==================== TAB 4B: XUẤT ĐỀ CƯƠNG ÔN TẬP THEO TỰA BÀI HỌC (MẪU DE CUONG.DOCX) ==================== */
function resolveQuestionLessonTitle(q, gradeStds) {
  if (q.lessonTitle && String(q.lessonTitle).trim()) return String(q.lessonTitle).trim();
  const matchedStd = gradeStds.find(
    (s) => s.id === q.standardId || (s.unit === q.unit && s.requirement === q.requirement) || s.unit === q.unit
  );
  if (matchedStd?.lessonTitle) return matchedStd.lessonTitle;
  return q.unit || 'Bài học khác';
}

function renderStudyGuideTab() {
  const sub = currentSubject();
  const sg = state.studyGuideMeta;
  if (!sub.grades.includes(sg.grade)) {
    sg.grade = sub.grades.includes('9') ? '9' : (sub.grades[0] || '6');
    sg.guideTitle = `ĐỀ CƯƠNG ${sub.name.toUpperCase()} ${sg.grade} (GIỮA KÌ 1)`;
    sg.selectedUnits = [];
    sg.initializedGrade = '';
    sg.lessonCounts = {};
    sg.stdCounts = {};
  }
  if (!sg.stdCounts || typeof sg.stdCounts !== 'object') sg.stdCounts = {};
  if (sg.tnPointPerQ === undefined) sg.tnPointPerQ = 0.25;
  if (sg.dsPointPerQ === undefined) sg.dsPointPerQ = 1.0;
  if (sg.tlPointPerQ === undefined) sg.tlPointPerQ = 1.0;

  const gradeStds = state.standards.filter((s) => String(s.grade) === String(sg.grade));
  const gradeQs = state.questions.filter((q) => String(q.grade) === String(sg.grade));

  // Tập hợp danh sách tất cả các TỰA BÀI HỌC (lessonTitle) của lớp đang chọn
  const lessonSet = new Set();
  getLessonCatalogForGrade(sg.grade).forEach((l) => { if (l.title) lessonSet.add(l.title); });
  gradeStds.forEach((s) => { if (s.lessonTitle) lessonSet.add(s.lessonTitle); });
  gradeQs.forEach((q) => {
    const lt = resolveQuestionLessonTitle(q, gradeStds);
    if (lt) lessonSet.add(lt);
  });

  const extractLessonNum = (u) => {
    const m = String(u || '').match(/^Bài\s+(\d+)/i);
    return m ? Number(m[1]) : 999;
  };
  const allLessons = Array.from(lessonSet).sort((a, b) => extractLessonNum(a) - extractLessonNum(b));

  const levelOrder = { NB: 1, TH: 2, VD: 3, VDC: 4 };
  const sortByLevelAsc = (arr) => [...arr].sort((a, b) => (levelOrder[a.level] || 99) - (levelOrder[b.level] || 99));

  // Gom từng Tựa bài -> Danh sách các Yêu cầu cần đạt (và câu hỏi tương ứng của từng YCCĐ)
  const lessonDataMap = {};
  allLessons.forEach((lt) => {
    const lessonStds = gradeStds.filter((s) => (s.lessonTitle || s.unit) === lt);
    const lessonQs = gradeQs.filter((q) => resolveQuestionLessonTitle(q, gradeStds) === lt);
    const usedQIds = new Set();

    const stdEntries = lessonStds.map((s) => {
      const matchedQs = lessonQs.filter((q) => {
        if (usedQIds.has(q.id)) return false;
        const byId = String(q.standardId || '').trim() === String(s.id).trim();
        const byReq = String(q.requirement || '').trim().toLowerCase() === String(s.requirement || '').trim().toLowerCase();
        return byId || byReq;
      });
      matchedQs.forEach((q) => usedQIds.add(q.id));

      const tnPool = sortByLevelAsc(matchedQs.filter((q) => q.type === 'TNKQ'));
      const dsPool = sortByLevelAsc(matchedQs.filter((q) => q.type === 'TNDS'));
      const tlPool = sortByLevelAsc(matchedQs.filter((q) => q.type === 'TL'));
      const stdKey = s.id;

      if (!sg.stdCounts[stdKey]) {
        sg.stdCounts[stdKey] = { tn: tnPool.length, ds: dsPool.length, tl: tlPool.length };
      } else {
        sg.stdCounts[stdKey].tn = Math.min(Math.max(0, Number(sg.stdCounts[stdKey].tn) || 0), tnPool.length);
        sg.stdCounts[stdKey].ds = Math.min(Math.max(0, Number(sg.stdCounts[stdKey].ds) || 0), dsPool.length);
        sg.stdCounts[stdKey].tl = Math.min(Math.max(0, Number(sg.stdCounts[stdKey].tl) || 0), tlPool.length);
      }

      return {
        key: stdKey,
        unit: s.unit,
        requirement: s.requirement,
        tnPool,
        dsPool,
        tlPool
      };
    });

    // Nếu trong tựa bài có câu hỏi chưa khớp standardId cụ thể, gom vào 1 dòng YCCĐ chung của bài
    const orphanQs = lessonQs.filter((q) => !usedQIds.has(q.id));
    if (orphanQs.length > 0) {
      const tnPool = sortByLevelAsc(orphanQs.filter((q) => q.type === 'TNKQ'));
      const dsPool = sortByLevelAsc(orphanQs.filter((q) => q.type === 'TNDS'));
      const tlPool = sortByLevelAsc(orphanQs.filter((q) => q.type === 'TL'));
      const orphanKey = `__other__${lt}`;
      if (!sg.stdCounts[orphanKey]) {
        sg.stdCounts[orphanKey] = { tn: tnPool.length, ds: dsPool.length, tl: tlPool.length };
      } else {
        sg.stdCounts[orphanKey].tn = Math.min(Math.max(0, Number(sg.stdCounts[orphanKey].tn) || 0), tnPool.length);
        sg.stdCounts[orphanKey].ds = Math.min(Math.max(0, Number(sg.stdCounts[orphanKey].ds) || 0), dsPool.length);
        sg.stdCounts[orphanKey].tl = Math.min(Math.max(0, Number(sg.stdCounts[orphanKey].tl) || 0), tlPool.length);
      }
      stdEntries.push({
        key: orphanKey,
        unit: lt,
        requirement: 'Các câu hỏi khác thuộc bài học này',
        tnPool,
        dsPool,
        tlPool
      });
    }

    const totalAvailTn = stdEntries.reduce((sum, e) => sum + e.tnPool.length, 0);
    const totalAvailDs = stdEntries.reduce((sum, e) => sum + e.dsPool.length, 0);
    const totalAvailTl = stdEntries.reduce((sum, e) => sum + e.tlPool.length, 0);

    lessonDataMap[lt] = {
      stdEntries,
      totalAvailTn,
      totalAvailDs,
      totalAvailTl
    };
  });

  // Chỉ mặc định chọn các Tựa bài học đang có câu hỏi khi mới vào lần đầu hoặc khi đổi môn/lớp
  const sgInitKey = `${state.currentSubjectId}_${sg.grade}`;
  if (sg.initializedGrade !== sgInitKey) {
    sg.selectedUnits = allLessons.filter((lt) => {
      const d = lessonDataMap[lt];
      return d.totalAvailTn + d.totalAvailDs + d.totalAvailTl > 0;
    });
    if (sg.selectedUnits.length === 0) sg.selectedUnits = [...allLessons];
    sg.initializedGrade = sgInitKey;
  }

  const chosenSet = new Set(sg.selectedUnits);

  // Gom câu hỏi theo đúng số lượng tuỳ chỉnh cho từng YÊU CẦU CẦN ĐẠT bên trong từng TỰA BÀI HỌC
  const lessonBlocks = [];
  const tlQuestions = [];
  let totalTnCount = 0;
  let totalDsCount = 0;

  allLessons.forEach((lessonName) => {
    if (!chosenSet.has(lessonName)) return;
    const data = lessonDataMap[lessonName];
    const pickedTn = [];
    const pickedDs = [];
    const pickedTl = [];

    data.stdEntries.forEach((entry) => {
      const cnt = sg.stdCounts[entry.key] || { tn: 0, ds: 0, tl: 0 };
      entry.tnPool.slice(0, cnt.tn).forEach((q) => pickedTn.push(q));
      entry.dsPool.slice(0, cnt.ds).forEach((q) => pickedDs.push(q));
      entry.tlPool.slice(0, cnt.tl).forEach((q) => pickedTl.push(q));
    });

    const sortedTn = sortByLevelAsc(pickedTn);
    const sortedDs = sortByLevelAsc(pickedDs);
    const sortedTl = sortByLevelAsc(pickedTl);

    if (sortedTn.length > 0 || sortedDs.length > 0) {
      lessonBlocks.push({
        unit: lessonName,
        tnQuestions: sortedTn,
        dsQuestions: sortedDs
      });
      totalTnCount += sortedTn.length;
      totalDsCount += sortedDs.length;
    }
    sortedTl.forEach((q) => tlQuestions.push(q));
  });

  // Tự động tính điểm theo số câu hỏi đã chọn
  const tnTotalPts = round2(totalTnCount * Number(sg.tnPointPerQ || 0));
  const dsTotalPts = round2(totalDsCount * Number(sg.dsPointPerQ || 0));
  const trNghiemTotalPts = round2(tnTotalPts + dsTotalPts);
  const tlTotalPts = round2(tlQuestions.length * Number(sg.tlPointPerQ || 0));
  const grandTotalPts = round2(trNghiemTotalPts + tlTotalPts);

  const previewHtml = renderStudyGuideHtml({
    meta: {
      ...sg,
      schoolYear: state.currentYear,
      subjectName: sub.name
    },
    lessonBlocks,
    tlQuestions,
    options: {
      showLevelSuffix: sg.showLevelSuffix !== false,
      showTlGuide: sg.showTlGuide !== false,
      showAnswerTable: sg.showAnswerTable !== false
    }
  });

  $('tabContent').innerHTML = `
    <div class="card no-print">
      <div class="card-header">
        <h3 class="card-title">📑 Cấu hình Xuất Đề cương ôn tập theo Tựa bài &amp; Yêu cầu cần đạt</h3>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn btn-primary" id="btnExportStudyGuideDoc">⬇️ Xuất file Word Đề cương (.doc)</button>
          <button class="btn btn-outline" id="btnPrintStudyGuide">🖨️ In / Lưu PDF</button>
        </div>
      </div>

      <div class="form-row" style="margin-bottom:12px;">
        <div class="form-group" style="margin-bottom:0;">
          <label>Tên trường</label>
          <input id="sgSchool" class="form-control" value="${escapeHtml(sg.schoolName)}" />
        </div>
        <div class="form-group" style="margin-bottom:0;">
          <label>Tiêu đề Đề cương</label>
          <input id="sgTitle" class="form-control" value="${escapeHtml(sg.guideTitle)}" />
        </div>
        <div class="form-group" style="margin-bottom:0;">
          <label>Khối lớp</label>
          <select id="sgGrade" class="form-control">
            ${sub.grades.map((g) => `<option value="${g}" ${String(sg.grade) === String(g) ? 'selected' : ''}>${escapeHtml(sub.name)} Lớp ${g}</option>`).join('')}
          </select>
        </div>
      </div>

      <!-- HỆ SỐ ĐIỂM MỖI CÂU & TỰ ĐỘNG TÍNH ĐIỂM THEO SỐ CÂU -->
      <div style="background:#eef2ff;border:1px solid #c7d2fe;border-radius:8px;padding:10px 14px;margin-bottom:12px;">
        <div class="form-row" style="margin-bottom:8px;">
          <div class="form-group" style="margin-bottom:0;">
            <label>Điểm / 1 câu TN khách quan</label>
            <input type="number" step="0.05" min="0" id="sgTnPt" class="form-control" value="${sg.tnPointPerQ}" />
          </div>
          <div class="form-group" style="margin-bottom:0;">
            <label>Điểm / 1 câu Đúng/Sai</label>
            <input type="number" step="0.05" min="0" id="sgDsPt" class="form-control" value="${sg.dsPointPerQ}" />
          </div>
          <div class="form-group" style="margin-bottom:0;">
            <label>Điểm / 1 câu Tự luận</label>
            <input type="number" step="0.25" min="0" id="sgTlPt" class="form-control" value="${sg.tlPointPerQ}" />
          </div>
        </div>
        <div style="display:flex;gap:14px;flex-wrap:wrap;font-size:13px;font-weight:600;color:#1e293b;">
          <span>📊 <strong>Tự động tính điểm:</strong></span>
          <span style="color:#4338ca;">A. Trắc nghiệm: <strong>${trNghiemTotalPts}đ</strong> (${totalTnCount} TNKQ = ${tnTotalPts}đ + ${totalDsCount} Đ/S = ${dsTotalPts}đ)</span>
          <span style="color:#047857;">B. Tự luận: <strong>${tlTotalPts}đ</strong> (${tlQuestions.length} câu)</span>
          <span style="color:#b91c1c;">Tổng cộng: <strong>${totalTnCount + totalDsCount + tlQuestions.length} câu • ${grandTotalPts} điểm</strong></span>
        </div>
      </div>

      <!-- THÔNG TIN NGÀY THÁNG & 3 CỘT CHỮ KÝ CUỐI ĐỀ CƯƠNG -->
      <div class="form-row" style="margin-bottom:12px;">
        <div class="form-group" style="margin-bottom:0;">
          <label>Địa danh &amp; Ngày tháng ký</label>
          <input id="sgDateLine" class="form-control" value="${escapeHtml(sg.dateLine)}" />
        </div>
        <div class="form-group" style="margin-bottom:0;">
          <label>${escapeHtml(sg.signRole1 || 'KT. Hiệu trưởng')}</label>
          <input id="sgSign1" class="form-control" value="${escapeHtml(sg.signName1)}" />
        </div>
        <div class="form-group" style="margin-bottom:0;">
          <label>${escapeHtml(sg.signRole2 || 'Tổ trưởng')}</label>
          <input id="sgSign2" class="form-control" value="${escapeHtml(sg.signName2)}" />
        </div>
        <div class="form-group" style="margin-bottom:0;">
          <label>${escapeHtml(sg.signRole3 || 'GV soạn')}</label>
          <input id="sgSign3" class="form-control" value="${escapeHtml(sg.signName3)}" />
        </div>
      </div>

      <!-- TUỲ CHỌN HIỂN THỊ MỨC ĐỘ & ĐÁP ÁN -->
      <div style="display:flex;gap:20px;flex-wrap:wrap;background:#f8fafc;border:1px solid var(--border);border-radius:8px;padding:10px 14px;margin-bottom:14px;">
        <label style="display:flex;align-items:center;gap:6px;cursor:pointer;font-weight:600;">
          <input type="checkbox" id="sgShowLevel" ${sg.showLevelSuffix !== false ? 'checked' : ''} />
          Hiển thị mức độ <code>(Biết), (Hiểu), (Vận dụng), (Vận dụng cao)</code> phía sau mỗi câu
        </label>
        <label style="display:flex;align-items:center;gap:6px;cursor:pointer;font-weight:600;">
          <input type="checkbox" id="sgShowTlGuide" ${sg.showTlGuide !== false ? 'checked' : ''} />
          Hiển thị <em>Gợi ý trả lời</em> dưới câu Tự luận
        </label>
        <label style="display:flex;align-items:center;gap:6px;cursor:pointer;font-weight:600;">
          <input type="checkbox" id="sgShowAnsTable" ${sg.showAnswerTable !== false ? 'checked' : ''} />
          Hiển thị Bảng đáp án Trắc nghiệm 2 cột đôi ở cuối
        </label>
      </div>

      <!-- CHỌN TỰA BÀI & TUỲ CHỈNH SỐ CÂU HỎI THEO TỪNG YÊU CẦU CẦN ĐẠT -->
      <div style="margin-bottom:8px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
        <strong>Chọn Tựa bài &amp; Tuỳ chỉnh số câu hỏi theo từng Yêu cầu cần đạt (${sg.selectedUnits.length}/${allLessons.length} tựa bài):</strong>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button type="button" class="btn btn-outline btn-sm" id="btnSgSelectWithQ">Chọn các bài có câu hỏi (lấy tối đa)</button>
          <button type="button" class="btn btn-outline btn-sm" id="btnSgSelectGk1">⚡ Giữa kì 1 (Bài 1 → Bài 5)</button>
          <button type="button" class="btn btn-outline btn-sm" id="btnSgSelectAll">Chọn tất cả</button>
          <button type="button" class="btn btn-outline btn-sm" id="btnSgClearAll">Bỏ chọn hết</button>
        </div>
      </div>

      <div class="table-wrap" style="max-height:380px;overflow-y:auto;">
        <table class="data-table">
          <thead>
            <tr>
              <th style="width:42px;text-align:center;">Chọn</th>
              <th>Tựa bài học / Yêu cầu cần đạt</th>
              <th style="width:145px;text-align:center;">I. TN khách quan</th>
              <th style="width:145px;text-align:center;">II. TN đúng/sai</th>
              <th style="width:135px;text-align:center;">B. Tự luận</th>
              <th style="width:95px;text-align:center;">Điểm</th>
            </tr>
          </thead>
          <tbody>
            ${allLessons.map((lt, idx) => {
              const data = lessonDataMap[lt];
              const isChecked = chosenSet.has(lt);
              const lessonChosenTn = isChecked
                ? data.stdEntries.reduce((s, e) => s + (sg.stdCounts[e.key]?.tn || 0), 0)
                : 0;
              const lessonChosenDs = isChecked
                ? data.stdEntries.reduce((s, e) => s + (sg.stdCounts[e.key]?.ds || 0), 0)
                : 0;
              const lessonChosenTl = isChecked
                ? data.stdEntries.reduce((s, e) => s + (sg.stdCounts[e.key]?.tl || 0), 0)
                : 0;
              const lessonPts = round2(
                lessonChosenTn * sg.tnPointPerQ +
                lessonChosenDs * sg.dsPointPerQ +
                lessonChosenTl * sg.tlPointPerQ
              );

              const headerRow = `
                <tr style="background:${isChecked ? '#eef2ff' : '#f8fafc'};">
                  <td style="text-align:center;">
                    <input type="checkbox" class="chk-sg-unit" data-idx="${idx}" value="${escapeHtml(lt)}" ${isChecked ? 'checked' : ''} />
                  </td>
                  <td>
                    <strong style="color:var(--primary);font-size:13.5px;">📘 ${escapeHtml(lt)}</strong>
                    <span style="font-size:11.5px;color:var(--text-muted);margin-left:6px;">(${data.stdEntries.length} YCCĐ)</span>
                  </td>
                  <td style="text-align:center;font-weight:700;font-size:12.5px;color:#334155;">
                    ${lessonChosenTn} / ${data.totalAvailTn}
                  </td>
                  <td style="text-align:center;font-weight:700;font-size:12.5px;color:#334155;">
                    ${lessonChosenDs} / ${data.totalAvailDs}
                  </td>
                  <td style="text-align:center;font-weight:700;font-size:12.5px;color:#334155;">
                    ${lessonChosenTl} / ${data.totalAvailTl}
                  </td>
                  <td style="text-align:center;font-weight:700;color:${lessonPts > 0 ? '#047857' : 'var(--text-muted)'};">
                    ${lessonPts}đ
                  </td>
                </tr>
              `;

              // Hiển thị các dòng Yêu cầu cần đạt con ngay dưới Tựa bài khi bài được chọn
              const stdRows = isChecked ? data.stdEntries.map((entry) => {
                const cnt = sg.stdCounts[entry.key] || { tn: 0, ds: 0, tl: 0 };
                const stdPts = round2(cnt.tn * sg.tnPointPerQ + cnt.ds * sg.dsPointPerQ + cnt.tl * sg.tlPointPerQ);
                return `
                  <tr style="background:#fff;">
                    <td></td>
                    <td style="padding-left:20px;font-size:12.5px;line-height:1.45;">
                      <span style="color:#64748b;">↳</span>
                      <strong>${escapeHtml(entry.requirement)}</strong>
                    </td>
                    <td style="text-align:center;">
                      <div style="display:inline-flex;align-items:center;gap:4px;">
                        <input type="number" min="0" max="${entry.tnPool.length}" class="matrix-input sg-std-cnt-input"
                               data-stdkey="${escapeHtml(entry.key)}" data-kind="tn" value="${cnt.tn}" ${entry.tnPool.length === 0 ? 'disabled' : ''} />
                        <span style="font-size:11.5px;color:var(--text-muted);">/ ${entry.tnPool.length}</span>
                      </div>
                    </td>
                    <td style="text-align:center;">
                      <div style="display:inline-flex;align-items:center;gap:4px;">
                        <input type="number" min="0" max="${entry.dsPool.length}" class="matrix-input sg-std-cnt-input"
                               data-stdkey="${escapeHtml(entry.key)}" data-kind="ds" value="${cnt.ds}" ${entry.dsPool.length === 0 ? 'disabled' : ''} />
                        <span style="font-size:11.5px;color:var(--text-muted);">/ ${entry.dsPool.length}</span>
                      </div>
                    </td>
                    <td style="text-align:center;">
                      <div style="display:inline-flex;align-items:center;gap:4px;">
                        <input type="number" min="0" max="${entry.tlPool.length}" class="matrix-input sg-std-cnt-input"
                               data-stdkey="${escapeHtml(entry.key)}" data-kind="tl" value="${cnt.tl}" ${entry.tlPool.length === 0 ? 'disabled' : ''} />
                        <span style="font-size:11.5px;color:var(--text-muted);">/ ${entry.tlPool.length}</span>
                      </div>
                    </td>
                    <td style="text-align:center;font-size:12px;font-weight:600;color:${stdPts > 0 ? '#047857' : 'var(--text-muted)'};">
                      ${stdPts}đ
                    </td>
                  </tr>
                `;
              }).join('') : '';

              return headerRow + stdRows;
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>

    <div class="card">
      <div class="card-header no-print">
        <h3 class="card-title">Bản xem trước Đề cương (A. Trắc nghiệm: ${totalTnCount} TNKQ + ${totalDsCount} Đ/S = ${trNghiemTotalPts}đ • B. Tự luận: ${tlQuestions.length} câu = ${tlTotalPts}đ)</h3>
        <button class="btn btn-primary btn-sm" id="btnExportStudyGuideDoc2">⬇️ Tải file Word (.doc)</button>
      </div>
      <div class="doc-preview-box" id="sgPreviewBox">${previewHtml}</div>
    </div>
  `;

  const syncInputsAndRerender = () => {
    sg.schoolName = $('sgSchool').value;
    sg.guideTitle = $('sgTitle').value;
    sg.tnPointPerQ = Math.max(0, Number($('sgTnPt').value) || 0);
    sg.dsPointPerQ = Math.max(0, Number($('sgDsPt').value) || 0);
    sg.tlPointPerQ = Math.max(0, Number($('sgTlPt').value) || 0);
    sg.dateLine = $('sgDateLine').value;
    sg.signName1 = $('sgSign1').value;
    sg.signName2 = $('sgSign2').value;
    sg.signName3 = $('sgSign3').value;
    sg.showLevelSuffix = $('sgShowLevel').checked;
    sg.showTlGuide = $('sgShowTlGuide').checked;
    sg.showAnswerTable = $('sgShowAnsTable').checked;
    renderStudyGuideTab();
  };

  ['sgSchool', 'sgTitle', 'sgTnPt', 'sgDsPt', 'sgTlPt', 'sgDateLine', 'sgSign1', 'sgSign2', 'sgSign3', 'sgShowLevel', 'sgShowTlGuide', 'sgShowAnsTable'].forEach((id) => {
    $(id).addEventListener('change', syncInputsAndRerender);
  });

  $('sgGrade').addEventListener('change', (e) => {
    sg.grade = e.target.value;
    sg.guideTitle = `ĐỀ CƯƠNG ${sub.name.toUpperCase()} ${sg.grade} (GIỮA KÌ 1)`;
    sg.selectedUnits = [];
    sg.initializedGrade = '';
    sg.stdCounts = {};
    renderStudyGuideTab();
  });

  document.querySelectorAll('.chk-sg-unit').forEach((chk) => {
    chk.addEventListener('change', () => {
      sg.selectedUnits = Array.from(document.querySelectorAll('.chk-sg-unit:checked')).map((el) => el.value);
      sg.initializedGrade = sgInitKey;
      renderStudyGuideTab();
    });
  });

  document.querySelectorAll('.sg-std-cnt-input').forEach((inp) => {
    inp.addEventListener('change', (e) => {
      const stdKey = e.target.dataset.stdkey;
      const kind = e.target.dataset.kind;
      const maxVal = Number(e.target.max) || 0;
      const val = Math.min(Math.max(0, Math.floor(Number(e.target.value) || 0)), maxVal);
      if (!sg.stdCounts[stdKey]) sg.stdCounts[stdKey] = { tn: 0, ds: 0, tl: 0 };
      sg.stdCounts[stdKey][kind] = val;
      renderStudyGuideTab();
    });
  });

  $('btnSgSelectWithQ').addEventListener('click', () => {
    sg.selectedUnits = allLessons.filter((lt) => {
      const d = lessonDataMap[lt];
      d.stdEntries.forEach((entry) => {
        sg.stdCounts[entry.key] = { tn: entry.tnPool.length, ds: entry.dsPool.length, tl: entry.tlPool.length };
      });
      return d.totalAvailTn + d.totalAvailDs + d.totalAvailTl > 0;
    });
    renderStudyGuideTab();
  });

  $('btnSgSelectGk1').addEventListener('click', () => {
    sg.selectedUnits = allLessons.filter((lt) => extractLessonNum(lt) <= 5);
    renderStudyGuideTab();
  });

  $('btnSgSelectAll').addEventListener('click', () => {
    sg.selectedUnits = [...allLessons];
    renderStudyGuideTab();
  });

  $('btnSgClearAll').addEventListener('click', () => {
    sg.selectedUnits = [];
    sg.initializedGrade = sgInitKey;
    renderStudyGuideTab();
  });

  const doExportGuide = () => {
    if (totalTnCount === 0 && totalDsCount === 0 && tlQuestions.length === 0) {
      return showToast('Chưa có câu hỏi nào trong các Tựa bài học đã chọn để xuất Đề cương!', 'error');
    }
    exportToWordDoc(previewHtml, `De_Cuong_${sub.name}_Lop${sg.grade}_${state.currentYear}.doc`);
    showToast('Đã xuất file Word Đề cương ôn tập theo Yêu cầu cần đạt (.doc) thành công!', 'success');
  };

  $('btnExportStudyGuideDoc').addEventListener('click', doExportGuide);
  $('btnExportStudyGuideDoc2').addEventListener('click', doExportGuide);
  $('btnPrintStudyGuide').addEventListener('click', () => window.print());
}

/* ==================== TAB 5: QUẢN TRỊ, MÔN HỌC, NĂM HỌC & GOOGLE SCRIPT ==================== */
function renderAdminTab() {
  const cfg = getConfig();

  const subjectRows = state.subjects.map((s) => `
    <tr>
      <td><strong>${escapeHtml(s.name)}</strong></td>
      <td>${escapeHtml(s.bookSeries)}</td>
      <td>Lớp ${s.grades.join(', ')}</td>
      <td>${s.topics.length} chủ đề cố định</td>
      <td style="white-space:nowrap;">
        <button class="btn btn-outline btn-sm btn-edit-sub" data-id="${s.id}">Sửa / Chủ đề</button>
        ${state.subjects.length > 1 ? `<button class="btn btn-danger btn-sm btn-del-sub" data-id="${s.id}">Xoá</button>` : ''}
      </td>
    </tr>
  `).join('');

  const yearRows = state.schoolYears.map((y) => `
    <tr>
      <td><strong>${escapeHtml(y.name)}</strong> ${y.isDefault ? '<span class="badge badge-th">Mặc định</span>' : ''}</td>
      <td>${y.createdAt ? y.createdAt.slice(0, 10) : ''}</td>
      <td style="white-space:nowrap;">
        ${!y.isDefault ? `<button class="btn btn-outline btn-sm btn-set-def-year" data-id="${y.id}" data-name="${escapeHtml(y.name)}">Đặt mặc định</button>` : ''}
        <button class="btn btn-danger btn-sm btn-del-year" data-id="${y.id}" data-name="${escapeHtml(y.name)}">Xoá</button>
      </td>
    </tr>
  `).join('');

  const userRows = state.users.map((u) => {
    let subjectsLabel = '<span class="badge badge-th">Tất cả môn học</span>';
    if (u.role !== 'admin') {
      const ids = Array.isArray(u.subjectIds) ? u.subjectIds : [];
      const names = state.subjects.filter((s) => ids.includes(s.id)).map((s) => s.name);
      subjectsLabel = names.length
        ? names.map((n) => `<span class="badge badge-tn" style="margin:2px;">${escapeHtml(n)}</span>`).join('')
        : '<span style="color:var(--danger);font-size:12px;">Chưa gán môn</span>';
    }
    return `
      <tr>
        <td><strong>${escapeHtml(u.username)}</strong></td>
        <td>${escapeHtml(u.fullName)}</td>
        <td><span class="badge ${u.role === 'admin' ? 'badge-vdc' : 'badge-nb'}">${u.role === 'admin' ? 'Quản trị (Admin)' : 'Giáo viên'}</span></td>
        <td>${subjectsLabel}</td>
        <td><span class="badge ${u.active ? 'badge-th' : 'badge-grade'}">${u.active ? 'Hoạt động' : 'Đã khóa'}</span></td>
        <td style="white-space:nowrap;">
          <button class="btn btn-outline btn-sm btn-edit-user" data-id="${u.id}">Sửa</button>
          ${u.username !== 'admin' ? `<button class="btn btn-danger btn-sm btn-del-user" data-id="${u.id}">Xoá</button>` : ''}
        </td>
      </tr>
    `;
  }).join('');

  $('tabContent').innerHTML = `
    <!-- PHẦN 1: QUẢN LÝ & MỞ RỘNG MÔN HỌC -->
    <div class="card">
      <div class="card-header">
        <h3 class="card-title">📖 Khởi tạo &amp; Quản lý Môn học (Mở rộng cho các tổ bộ môn)</h3>
        <button class="btn btn-primary btn-sm" id="btnAddSubject">+ Khởi tạo môn học mới</button>
      </div>
      <p style="font-size:12.5px;color:var(--text-muted);margin-bottom:12px;">
        Mỗi môn học có danh sách <strong>Khối lớp (6–12)</strong>, <strong>Bộ sách giáo khoa</strong> và <strong>Danh sách Chủ đề cố định</strong> riêng biệt để nhiều giáo viên cùng sử dụng chung hệ thống.
      </p>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>Tên môn học</th><th>Bộ sách</th><th>Khối lớp áp dụng</th><th>Chủ đề cố định</th><th>Thao tác</th></tr></thead>
          <tbody>${subjectRows}</tbody>
        </table>
      </div>
    </div>

    <!-- PHẦN 2: QUẢN LÝ NĂM HỌC & LẤY DỮ LIỆU TỪ NĂM CŨ -->
    <div class="form-row" style="align-items:start;">
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">📅 Quản lý Năm học</h3>
          <button class="btn btn-primary btn-sm" id="btnAddYear">+ Tạo năm học mới</button>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Năm học</th><th>Ngày tạo</th><th>Thao tác</th></tr></thead>
            <tbody>${yearRows}</tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3 class="card-title">🔄 Lấy dữ liệu từ năm học cũ</h3>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Từ năm học cũ (Nguồn)</label>
            <select id="copySourceYear" class="form-control">
              ${state.schoolYears.map((y) => `<option value="${escapeHtml(y.name)}">${escapeHtml(y.name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label>Sang năm học mới (Đích)</label>
            <select id="copyTargetYear" class="form-control">
              ${state.schoolYears.map((y) => `<option value="${escapeHtml(y.name)}" ${y.name === state.currentYear ? 'selected' : ''}>${escapeHtml(y.name)}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="form-group">
          <label>Phạm vi môn học</label>
          <select id="copySubjectScope" class="form-control">
            <option value="">Tất cả các môn học</option>
            ${state.subjects.map((s) => `<option value="${escapeHtml(s.id)}" ${s.id === state.currentSubjectId ? 'selected' : ''}>Chỉ môn ${escapeHtml(s.name)}</option>`).join('')}
          </select>
        </div>
        <div style="display:flex;gap:16px;margin-bottom:14px;">
          <label style="display:flex;align-items:center;gap:6px;cursor:pointer;"><input type="checkbox" id="chkCopyStd" checked /> Sao chép YCCĐ</label>
          <label style="display:flex;align-items:center;gap:6px;cursor:pointer;"><input type="checkbox" id="chkCopyQ" checked /> Sao chép Câu hỏi</label>
        </div>
        <button class="btn btn-success" id="btnRunCopyYear">📥 Thực hiện lấy dữ liệu</button>
      </div>
    </div>

    <!-- PHẦN 3: QUẢN LÝ NGƯỜI DÙNG -->
    <div class="card">
      <div class="card-header">
        <h3 class="card-title">👥 Quản lý Tài khoản Người dùng &amp; Quản trị</h3>
        <button class="btn btn-primary btn-sm" id="btnAddUser">+ Thêm tài khoản</button>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>Tên đăng nhập</th><th>Họ và tên</th><th>Vai trò</th><th>Môn giảng dạy</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
          <tbody>${userRows}</tbody>
        </table>
      </div>
    </div>

    <!-- PHẦN 4: CẤU HÌNH GOOGLE APPS SCRIPT & ĐA CẤU HÌNH GEMINI AI -->
    <div class="card">
      <div class="card-header">
        <h3 class="card-title">☁️ Kết nối Google Apps Script (Google Sheets)</h3>
      </div>
      <div class="form-group">
        <label>Google Apps Script Web App URL (kết thúc bằng <code>/exec</code>)</label>
        <input id="cfgGasUrl" class="form-control" placeholder="https://script.google.com/macros/s/.../exec" value="${escapeHtml(cfg.gasUrl || cfg.lastGasUrl || '')}" />
      </div>
      <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:6px;">
        ${isGasConnected()
          ? `<button class="btn btn-danger" id="btnDisconnectGas">⛔ Ngắt kết nối Google Sheet</button>`
          : `<button class="btn btn-primary" id="btnConnectGas">🔌 Kết nối Google Sheet</button>`
        }
        <button class="btn btn-outline" id="btnSaveGasUrl">💾 Lưu URL</button>
        <button class="btn btn-outline" id="btnTestGas">🧪 Kiểm tra kết nối</button>
        <button class="btn btn-outline" id="btnCopyShareLink">🔗 Sao chép link đăng nhập cho Giáo viên</button>
        <button class="btn btn-outline" id="btnCopyGasCode" style="border-color:#2563eb;color:#1d4ed8;font-weight:700;">📋 Copy mã Code.gs mới nhất</button>
        <button class="btn btn-success" id="btnSyncLocalToGas">☁️ Đẩy dữ liệu mẫu lên Google Sheets</button>
        <button class="btn btn-outline" id="btnResetLocal" style="border-color:#f59e0b;color:#b45309;font-weight:700;">♻️ Trở về dữ liệu ban đầu (Local)</button>
      </div>

      <!-- SAO LƯU (BACKUP) & KHÔI PHỤC (RESTORE) DỮ LIỆU GOOGLE SHEET / LOCAL VỀ MÁY TÍNH -->
      <div style="margin-top:16px;padding:14px;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:10px;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px;">
          <strong style="font-size:13.5px;color:#166534;">💾 Sao lưu (Backup) &amp; Khôi phục dữ liệu về máy tính</strong>
          <span class="badge ${isGasConnected() ? 'badge-th' : 'badge-grade'}">
            Nguồn hiện tại: ${isGasConnected() ? '☁️ Google Sheets' : '💻 Local (Trình duyệt)'}
          </span>
        </div>
        <p style="font-size:12.5px;color:#15803d;margin-bottom:10px;">
          Tải toàn bộ dữ liệu hiện tại (<strong>Năm học, Môn học, Tựa bài học, Yêu cầu cần đạt, Ngân hàng câu hỏi &amp; Tài khoản</strong>) thành 1 file <code>.json</code> lưu trên máy tính, và khôi phục lại bất cứ lúc nào lên <strong>Google Sheets</strong> hoặc <strong>Local</strong>.
        </p>
        <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;">
          <button class="btn btn-primary" id="btnBackupDownload">⬇️ Backup dữ liệu về máy tính (.json)</button>
          <button class="btn btn-outline" id="btnBackupRestore" style="border-color:#16a34a;color:#15803d;font-weight:700;">📂 Khôi phục từ file Backup (.json)</button>
          <input type="file" id="backupFileInput" accept=".json,application/json" style="display:none;" />
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <h3 class="card-title">🤖 Quản lý nhiều cấu hình AI (Groq siêu nhanh ~1s • OpenRouter Free • Gemini • OpenAI)</h3>
        <button class="btn btn-ai btn-sm" id="btnAddGeminiProfile">+ Thêm cấu hình AI mới</button>
      </div>
      <div class="alert alert-info" style="font-size:12.5px;margin-bottom:12px;">
        <strong>💡 Gợi ý để sinh câu hỏi NHANH &amp; DỄ NHẤT:</strong>
        1) Dùng <strong>⚡ Groq API</strong> (<a href="https://console.groq.com/keys" target="_blank" rel="noopener">lấy key miễn phí tại đây</a> — tốc độ 1 giây/5 câu, không bị quá tải như Gemini), HOẶC
        2) Dùng <strong>OpenRouter Free</strong> (<a href="https://openrouter.ai/keys" target="_blank" rel="noopener">lấy key miễn phí</a>), HOẶC
        3) Dùng ngay tab <strong>"📋 ChatGPT / Gemini Web (Không cần API Key)"</strong> trong hộp thoại Sinh câu hỏi AI!
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px;">
        <label style="display:flex;align-items:center;gap:8px;cursor:pointer;font-weight:600;color:#047857;">
          <input type="checkbox" id="cfgAutoFallback" ${cfg.autoFallback !== false ? 'checked' : ''} />
          ⚡ Tự động chuyển sang cấu hình dự phòng khác nếu AI đang chọn bị quá tải / lỗi
        </label>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Tên cấu hình</th>
              <th>Nhà cung cấp</th>
              <th>Model AI</th>
              <th>API Key</th>
              <th>Trạng thái</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            ${(cfg.geminiProfiles || []).map((p) => {
              const isAct = p.id === cfg.activeProfileId;
              const prov = AI_PROVIDERS[p.provider || 'gemini'] || AI_PROVIDERS.gemini;
              const maskedKey = p.apiKey ? `${p.apiKey.slice(0, 8)}••••${p.apiKey.slice(-4)}` : '<span style="color:var(--danger);">Chưa nhập key</span>';
              return `
                <tr>
                  <td><strong>${escapeHtml(p.name)}</strong></td>
                  <td><span class="badge badge-tn">${escapeHtml(prov.name)}</span></td>
                  <td><code>${escapeHtml(p.model)}</code></td>
                  <td style="font-size:12px;">${maskedKey}</td>
                  <td>${isAct ? '<span class="badge badge-th">Đang sử dụng</span>' : '<span class="badge badge-grade">Dự phòng</span>'}</td>
                  <td style="white-space:nowrap;">
                    ${!isAct ? `<button class="btn btn-primary btn-sm btn-use-gprof" data-id="${escapeHtml(p.id)}">Chọn dùng</button>` : ''}
                    <button class="btn btn-outline btn-sm btn-edit-gprof" data-id="${escapeHtml(p.id)}">Sửa</button>
                    ${(cfg.geminiProfiles || []).length > 1 ? `<button class="btn btn-danger btn-sm btn-del-gprof" data-id="${escapeHtml(p.id)}">Xoá</button>` : ''}
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;

  // --- Events: Môn học ---
  $('btnAddSubject').addEventListener('click', () => openSubjectModal(null));
  document.querySelectorAll('.btn-edit-sub').forEach((btn) => {
    btn.addEventListener('click', () => {
      const s = state.subjects.find((x) => x.id === btn.dataset.id);
      if (s) openSubjectModal(s);
    });
  });
  document.querySelectorAll('.btn-del-sub').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!confirm('Xoá môn học này khỏi danh sách?')) return;
      try {
        await api.deleteSubject(btn.dataset.id);
        if (state.currentSubjectId === btn.dataset.id) state.currentSubjectId = '';
        showToast('Đã xoá môn học.', 'success');
        await reloadData();
      } catch (err) {
        showToast('Lỗi: ' + err.message, 'error');
      }
    });
  });

  // --- Events: Năm học ---
  $('btnAddYear').addEventListener('click', () => {
    const name = prompt('Nhập tên năm học mới (VD: 2027-2028):');
    if (!name || !name.trim()) return;
    api.saveSchoolYear({ name: name.trim(), isDefault: false })
      .then(() => { showToast(`Đã tạo năm học ${name.trim()}!`, 'success'); return reloadData(); })
      .catch((err) => showToast('Lỗi: ' + err.message, 'error'));
  });

  document.querySelectorAll('.btn-set-def-year').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await api.saveSchoolYear({ id: btn.dataset.id, name: btn.dataset.name, isDefault: true });
        showToast(`Đã đặt ${btn.dataset.name} làm năm học mặc định.`, 'success');
        await reloadData();
      } catch (err) {
        showToast('Lỗi: ' + err.message, 'error');
      }
    });
  });

  document.querySelectorAll('.btn-del-year').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (state.schoolYears.length <= 1) return showToast('Phải giữ lại ít nhất 1 năm học!', 'error');
      if (!confirm(`Xoá năm học ${btn.dataset.name}?`)) return;
      try {
        await api.deleteSchoolYear(btn.dataset.id);
        if (state.currentYear === btn.dataset.name) state.currentYear = '';
        showToast('Đã xoá năm học.', 'success');
        await reloadData();
      } catch (err) {
        showToast('Lỗi: ' + err.message, 'error');
      }
    });
  });

  $('btnRunCopyYear').addEventListener('click', async () => {
    const sourceYear = $('copySourceYear').value;
    const targetYear = $('copyTargetYear').value;
    if (sourceYear === targetYear) return showToast('Năm học nguồn và đích phải khác nhau!', 'error');
    try {
      const res = await api.copyFromPreviousYear({
        sourceYear,
        targetYear,
        subjectId: $('copySubjectScope').value,
        copyStandards: $('chkCopyStd').checked,
        copyQuestions: $('chkCopyQ').checked,
        username: state.user.username
      });
      showToast(`Đã sao chép ${res.copiedStandards} YCCĐ và ${res.copiedQuestions} câu hỏi từ ${sourceYear} sang ${targetYear}!`, 'success');
      await reloadData();
    } catch (err) {
      showToast('Lỗi sao chép: ' + err.message, 'error');
    }
  });

  // --- Events: Người dùng ---
  $('btnAddUser').addEventListener('click', () => openUserModal(null));
  document.querySelectorAll('.btn-edit-user').forEach((btn) => {
    btn.addEventListener('click', () => {
      const u = state.users.find((x) => x.id === btn.dataset.id);
      if (u) openUserModal(u);
    });
  });
  document.querySelectorAll('.btn-del-user').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!confirm('Bạn có chắc muốn xoá tài khoản này?')) return;
      try {
        await api.deleteUser(btn.dataset.id);
        showToast('Đã xoá tài khoản.', 'success');
        await reloadData();
      } catch (err) {
        showToast('Lỗi: ' + err.message, 'error');
      }
    });
  });

  // --- Events: Cấu hình GAS & Đa cấu hình Gemini AI ---
  if ($('btnConnectGas')) {
    $('btnConnectGas').addEventListener('click', async () => {
      const url = $('cfgGasUrl').value.trim();
      if (!url.startsWith('https://script.google.com/')) {
        return showToast('Vui lòng dán URL Google Apps Script hợp lệ (bắt đầu bằng https://script.google.com/.../exec)!', 'error');
      }
      const cur = getConfig();
      cur.gasUrl = url;
      cur.lastGasUrl = url;
      saveConfig(cur);
      updateConnectionPill();
      showToast('Đã kết nối Google Sheet! Đang tải dữ liệu...', 'success');
      await reloadData();
    });
  }

  if ($('btnDisconnectGas')) {
    $('btnDisconnectGas').addEventListener('click', async () => {
      if (!confirm('Ngắt kết nối Google Sheet và chuyển sang chế độ Local (trên máy này)?')) return;
      const cur = getConfig();
      if (cur.gasUrl) cur.lastGasUrl = cur.gasUrl;
      cur.gasUrl = '';
      saveConfig(cur);
      updateConnectionPill();
      showToast('Đã ngắt kết nối Google Sheet — đang chạy dữ liệu Local!', 'info');
      await reloadData();
    });
  }

  $('btnSaveGasUrl').addEventListener('click', async () => {
    const cur = getConfig();
    const url = $('cfgGasUrl').value.trim();
    cur.gasUrl = url;
    if (url) cur.lastGasUrl = url;
    saveConfig(cur);
    updateConnectionPill();
    showToast(url ? 'Đã lưu và kết nối URL Google Apps Script!' : 'Đã xóa URL (chế độ Local).', 'success');
    await reloadData();
  });

  $('btnCopyShareLink').addEventListener('click', () => {
    const gasUrl = $('cfgGasUrl').value.trim();
    if (!gasUrl) return showToast('Chưa có URL Google Apps Script để tạo link chia sẻ!', 'error');
    const baseUrl = window.location.origin + window.location.pathname;
    const shareUrl = `${baseUrl}?gas=${encodeURIComponent(gasUrl)}`;
    navigator.clipboard?.writeText(shareUrl)
      .then(() => showToast('Đã sao chép link đăng nhập kèm kết nối Google Sheets cho giáo viên!', 'success'))
      .catch(() => prompt('Sao chép đường link này gửi cho giáo viên:', shareUrl));
  });

  $('btnCopyGasCode').addEventListener('click', async () => {
    try {
      const resp = await fetch('./google-apps-script/Code.gs?v=' + Date.now());
      if (!resp.ok) throw new Error('Không đọc được file google-apps-script/Code.gs');
      const codeText = await resp.text();
      await navigator.clipboard.writeText(codeText);
      showToast('Đã copy toàn bộ mã Code.gs mới nhất! Hãy dán vào Google Apps Script → Lưu (Ctrl+S) → Triển khai → Quản lý bản triển khai → Chọn "Phiên bản mới" → Triển khai.', 'success');
    } catch (err) {
      showToast('Lỗi copy Code.gs: ' + err.message, 'error');
    }
  });

  $('btnTestGas').addEventListener('click', async () => {
    try {
      const res = await api.pingGas($('cfgGasUrl').value.trim());
      showToast(res.message || 'Kết nối Google Apps Script thành công!', 'success');
    } catch (err) {
      showToast('Kết nối thất bại: ' + err.message, 'error');
    }
  });

  $('btnSyncLocalToGas').addEventListener('click', async () => {
    const cur = getConfig();
    cur.gasUrl = $('cfgGasUrl').value.trim();
    saveConfig(cur);
    if (!isGasConnected()) return showToast('Vui lòng nhập URL Google Apps Script hợp lệ trước!', 'error');
    if (!confirm('Đẩy toàn bộ dữ liệu mẫu (Môn học, YCCĐ, Câu hỏi) lên Google Sheets?')) return;
    try {
      const res = await api.syncLocalDataToGas();
      showToast(res.message || 'Đồng bộ thành công!', 'success');
      await reloadData();
    } catch (err) {
      showToast('Lỗi đồng bộ: ' + err.message, 'error');
    }
  });

  $('btnResetLocal').addEventListener('click', async () => {
    if (!confirm('Ngắt kết nối Google Sheet (nếu đang nối) và trở về toàn bộ dữ liệu mẫu ban đầu của Local?')) return;
    const cur = getConfig();
    if (cur.gasUrl) cur.lastGasUrl = cur.gasUrl;
    cur.gasUrl = '';
    saveConfig(cur);
    api.resetLocalDemoData();
    state.currentYear = '';
    state.currentSubjectId = '';
    updateConnectionPill();
    showToast('Đã trở về toàn bộ dữ liệu ban đầu (Chế độ Local)!', 'success');
    await reloadData();
  });

  // --- Events: Backup & Khôi phục dữ liệu về máy tính ---
  $('btnBackupDownload').addEventListener('click', async () => {
    const btn = $('btnBackupDownload');
    const oldText = btn.textContent;
    btn.disabled = true;
    btn.textContent = '⏳ Đang trích xuất toàn bộ dữ liệu...';
    try {
      const backup = await api.exportBackupData(state.user?.username || 'admin');
      const now = new Date();
      const pad = (n) => String(n).padStart(2, '0');
      const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}`;
      const prefix = backup.source === 'google_sheets' ? 'Backup_GoogleSheet' : 'Backup_Local';
      const fileName = `${prefix}_NganHangCauHoi_${stamp}.json`;

      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      const c = backup.counts;
      showToast(
        `Đã tải file Backup (${fileName}): ${c.schoolYears} năm học, ${c.subjects} môn, ${c.lessons} tựa bài, ${c.standards} YCCĐ, ${c.questions} câu hỏi!`,
        'success'
      );
    } catch (err) {
      showToast('Lỗi tạo file Backup: ' + err.message, 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = oldText;
    }
  });

  $('btnBackupRestore').addEventListener('click', () => {
    $('backupFileInput').value = '';
    $('backupFileInput').click();
  });

  $('backupFileInput').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const btn = $('btnBackupRestore');
    const oldText = btn.textContent;

    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const d = parsed?.data && typeof parsed.data === 'object' ? parsed.data : parsed;
      const yCnt = Array.isArray(d?.schoolYears) ? d.schoolYears.length : 0;
      const subCnt = Array.isArray(d?.subjects) ? d.subjects.length : 0;
      const lCnt = Array.isArray(d?.lessons) ? d.lessons.length : 0;
      const stdCnt = Array.isArray(d?.standards) ? d.standards.length : 0;
      const qCnt = Array.isArray(d?.questions) ? d.questions.length : 0;
      const uCnt = Array.isArray(d?.users) ? d.users.length : 0;

      if (subCnt === 0 && stdCnt === 0 && qCnt === 0 && lCnt === 0) {
        return showToast('File backup không hợp lệ hoặc không có dữ liệu để khôi phục!', 'error');
      }

      const targetLabel = isGasConnected() ? 'GOOGLE SHEETS đang kết nối' : 'DỮ LIỆU LOCAL (trên trình duyệt này)';
      const timeStr = parsed?.exportedAt ? formatDateTimeVN(parsed.exportedAt) : 'Không rõ';
      const ok = confirm(
        `XÁC NHẬN KHÔI PHỤC DỮ LIỆU VÀO ${targetLabel}?\n\n` +
        `• File: ${file.name}\n` +
        `• Thời gian sao lưu: ${timeStr}\n` +
        `• Nội dung: ${yCnt} năm học, ${subCnt} môn học, ${lCnt} tựa bài, ${stdCnt} YCCĐ, ${qCnt} câu hỏi, ${uCnt} tài khoản.\n\n` +
        `Lưu ý: Dữ liệu hiện tại trên ${targetLabel} sẽ được thay thế bằng bản backup này!`
      );
      if (!ok) return;

      btn.disabled = true;
      btn.textContent = '⏳ Đang khôi phục dữ liệu...';
      const res = await api.restoreFromBackup(parsed);
      state.currentYear = '';
      state.currentSubjectId = '';
      showToast(res.message || 'Khôi phục dữ liệu thành công!', 'success');
      await reloadData();
    } catch (err) {
      showToast('Lỗi khôi phục file Backup: ' + err.message, 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = oldText;
      $('backupFileInput').value = '';
    }
  });

  $('cfgAutoFallback').addEventListener('change', (e) => {
    const cur = getConfig();
    cur.autoFallback = e.target.checked;
    saveConfig(cur);
    showToast(cur.autoFallback ? 'Đã bật tự động chuyển cấu hình dự phòng khi quá tải!' : 'Đã tắt tự động chuyển dự phòng.', 'info');
  });

  $('btnAddGeminiProfile').addEventListener('click', () => openGeminiProfileModal(null));

  document.querySelectorAll('.btn-use-gprof').forEach((btn) => {
    btn.addEventListener('click', () => {
      const cur = getConfig();
      cur.activeProfileId = btn.dataset.id;
      saveConfig(cur);
      showToast('Đã chuyển sang cấu hình Gemini AI vừa chọn!', 'success');
      renderAdminTab();
    });
  });

  document.querySelectorAll('.btn-edit-gprof').forEach((btn) => {
    btn.addEventListener('click', () => {
      const cur = getConfig();
      const prof = (cur.geminiProfiles || []).find((p) => p.id === btn.dataset.id);
      if (prof) openGeminiProfileModal(prof);
    });
  });

  document.querySelectorAll('.btn-del-gprof').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!confirm('Xoá cấu hình Gemini AI này?')) return;
      const cur = getConfig();
      cur.geminiProfiles = (cur.geminiProfiles || []).filter((p) => p.id !== btn.dataset.id);
      if (cur.activeProfileId === btn.dataset.id && cur.geminiProfiles.length > 0) {
        cur.activeProfileId = cur.geminiProfiles[0].id;
      }
      saveConfig(cur);
      showToast('Đã xoá cấu hình Gemini AI.', 'success');
      renderAdminTab();
    });
  });
}

function openGeminiProfileModal(prof) {
  const isEdit = Boolean(prof);
  const initProvider = prof?.provider || 'free_builtin';
  const provInfo = AI_PROVIDERS[initProvider] || AI_PROVIDERS.free_builtin;

  const renderModelChips = (provKey) => {
    const p = AI_PROVIDERS[provKey] || AI_PROVIDERS.free_builtin;
    return p.models.map((m) => `
      <button type="button" class="btn btn-outline btn-sm btn-pick-model" data-model="${escapeHtml(m)}" style="font-size:11px;padding:3px 7px;">${escapeHtml(m)}</button>
    `).join('');
  };

  openModal(
    isEdit ? 'Chỉnh sửa cấu hình AI' : 'Thêm cấu hình AI mới (Miễn phí Tích hợp / Groq / OpenRouter / Gemini)',
    `
      <div class="form-row">
        <div class="form-group">
          <label>1. Chọn nhà cung cấp AI</label>
          <select id="mgProvider" class="form-control">
            ${Object.values(AI_PROVIDERS).map((p) => `<option value="${p.id}" ${initProvider === p.id ? 'selected' : ''}>${escapeHtml(p.name)}</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label>2. Tên cấu hình (dễ phân biệt)</label>
          <input id="mgName" class="form-control" placeholder="VD: AI Miễn phí / Groq / OpenRouter" value="${escapeHtml(prof?.name || '')}" />
        </div>
      </div>

      <div class="form-group">
        <label>3. Chọn Model AI (bấm chọn nhanh hoặc tự gõ)</label>
        <input id="mgModel" class="form-control" value="${escapeHtml(prof?.model || provInfo.models[0])}" />
        <div id="mgModelChips" style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap;">
          ${renderModelChips(initProvider)}
        </div>
      </div>

      <div id="mgApiKeyWrap" class="form-group ${initProvider === 'free_builtin' ? 'hidden' : ''}">
        <label>4. API Key (<a id="mgKeyLink" href="${escapeHtml(provInfo.keyUrl)}" target="_blank" rel="noopener">↗️ Lấy API Key miễn phí tại đây</a>)</label>
        <input type="text" id="mgApiKey" class="form-control" autocomplete="off" placeholder="Dán Key vào đây (gsk_... cho Groq | sk-or-... cho OpenRouter | AIza... cho Gemini)" value="${escapeHtml(prof?.apiKey === 'FREE_NO_KEY' ? '' : (prof?.apiKey || ''))}" />
        <small id="mgKeyDetectHint" style="color:#047857;font-weight:600;display:block;margin-top:4px;"></small>
      </div>

      <div id="mgBaseUrlWrap" class="form-group ${initProvider === 'openai_compat' ? '' : 'hidden'}">
        <label>Endpoint URL tùy chỉnh (OpenAI-compatible / DeepSeek / Ollama)</label>
        <input type="text" id="mgBaseUrl" class="form-control" placeholder="https://api.openai.com/v1/chat/completions" value="${escapeHtml(prof?.baseUrl || '')}" />
      </div>
    `,
    `
      <button class="btn btn-outline" id="btnCancelMg">Huỷ</button>
      <button class="btn btn-primary" id="btnSaveMg">${isEdit ? 'Lưu cấu hình' : 'Thêm & Kích hoạt'}</button>
    `
  );

  const bindModelChipClicks = () => {
    document.querySelectorAll('.btn-pick-model').forEach((b) => {
      b.addEventListener('click', () => {
        $('mgModel').value = b.dataset.model;
      });
    });
  };
  bindModelChipClicks();

  const applyProviderUi = (pk) => {
    const info = AI_PROVIDERS[pk] || AI_PROVIDERS.free_builtin;
    $('mgModel').value = info.models[0];
    $('mgModelChips').innerHTML = renderModelChips(pk);
    if ($('mgKeyLink')) $('mgKeyLink').href = info.keyUrl;
    $('mgApiKeyWrap').classList.toggle('hidden', pk === 'free_builtin');
    $('mgBaseUrlWrap').classList.toggle('hidden', pk !== 'openai_compat');
    bindModelChipClicks();
  };

  $('mgProvider').addEventListener('change', (e) => applyProviderUi(e.target.value));

  // Tự động nhận diện loại Key khi người dùng dán vào ô API Key (tránh dán key OpenRouter/Gemini vào Groq gây lỗi 404!)
  $('mgApiKey').addEventListener('input', (e) => {
    const k = e.target.value.trim();
    if (!k) { $('mgKeyDetectHint').textContent = ''; return; }
    const detected = detectProviderFromKey(k, $('mgProvider').value);
    if (detected !== $('mgProvider').value) {
      $('mgProvider').value = detected;
      applyProviderUi(detected);
      $('mgKeyDetectHint').textContent = `✓ Đã tự động nhận diện Key của ${AI_PROVIDERS[detected]?.name} và chọn Model tương ứng!`;
    }
  });

  $('btnCancelMg').addEventListener('click', closeModal);
  $('btnSaveMg').addEventListener('click', () => {
    let provider = $('mgProvider').value;
    const rawKey = $('mgApiKey').value.trim();
    if (provider !== 'free_builtin' && rawKey) {
      provider = detectProviderFromKey(rawKey, provider);
    }
    const apiKey = provider === 'free_builtin' ? 'FREE_NO_KEY' : rawKey;
    const name = $('mgName').value.trim() || `${AI_PROVIDERS[provider]?.name || provider}`;
    const model = $('mgModel').value.trim() || (AI_PROVIDERS[provider]?.models[0] || 'openai');
    const baseUrl = $('mgBaseUrl').value.trim();

    const cur = getConfig();
    const list = Array.isArray(cur.geminiProfiles) ? [...cur.geminiProfiles] : [];
    if (isEdit) {
      const idx = list.findIndex((p) => p.id === prof.id);
      if (idx >= 0) list[idx] = { ...list[idx], provider, name, model, apiKey, baseUrl };
    } else {
      const newId = `prof_${Date.now()}`;
      list.push({ id: newId, provider, name, model, apiKey, baseUrl });
      cur.activeProfileId = newId;
    }
    cur.geminiProfiles = list;
    saveConfig(cur);
    closeModal();
    showToast(isEdit ? 'Đã cập nhật cấu hình AI!' : 'Đã thêm và kích hoạt cấu hình AI mới!', 'success');
    renderAdminTab();
  });
}

function openSubjectModal(sub) {
  const isEdit = Boolean(sub);
  const allGrades = ['6', '7', '8', '9', '10', '11', '12'];
  const selectedGrades = sub?.grades || ['6', '7', '8', '9', '10', '11', '12'];

  openModal(
    isEdit ? `Chỉnh sửa môn ${sub.name}` : 'Khởi tạo Môn học mới',
    `
      <div class="form-row">
        <div class="form-group">
          <label>Tên môn học</label>
          <input id="msName" class="form-control" placeholder="VD: Vật lí, Hóa học, Tiếng Anh, Lịch sử..." value="${escapeHtml(sub?.name || '')}" />
        </div>
        <div class="form-group">
          <label>Bộ sách giáo khoa</label>
          <input id="msBook" class="form-control" placeholder="VD: Kết nối tri thức" value="${escapeHtml(sub?.bookSeries || 'Kết nối tri thức')}" />
        </div>
      </div>
      <div class="form-group">
        <label>Các khối lớp áp dụng (THCS &amp; THPT)</label>
        <div style="display:flex;gap:14px;flex-wrap:wrap;padding:6px 0;">
          ${allGrades.map((g) => `
            <label style="display:flex;align-items:center;gap:5px;cursor:pointer;font-weight:500;">
              <input type="checkbox" class="chk-sub-grade" value="${g}" ${selectedGrades.includes(g) ? 'checked' : ''} /> Lớp ${g}
            </label>
          `).join('')}
        </div>
      </div>
      <div class="form-group">
        <label>Danh sách Chủ đề cố định (mỗi dòng 1 chủ đề — sẽ hiển thị dưới dạng Combo box)</label>
        <textarea id="msTopics" class="form-control" rows="7" placeholder="Chủ đề 1. ...&#10;Chủ đề 2. ...">${escapeHtml((sub?.topics || []).join('\n'))}</textarea>
      </div>
    `,
    `
      <button class="btn btn-outline" id="btnCancelSub">Huỷ</button>
      <button class="btn btn-primary" id="btnSaveSub">${isEdit ? 'Lưu thay đổi' : 'Khởi tạo môn học'}</button>
    `
  );

  $('btnCancelSub').addEventListener('click', closeModal);
  $('btnSaveSub').addEventListener('click', async () => {
    const name = $('msName').value.trim();
    const bookSeries = $('msBook').value.trim() || 'Kết nối tri thức';
    const grades = Array.from(document.querySelectorAll('.chk-sub-grade:checked')).map((el) => el.value);
    const topics = $('msTopics').value.split(/\r?\n/).map((t) => t.trim()).filter(Boolean);

    if (!name) return showToast('Vui lòng nhập Tên môn học!', 'error');
    if (grades.length === 0) return showToast('Vui lòng chọn ít nhất 1 khối lớp!', 'error');
    if (topics.length === 0) return showToast('Vui lòng nhập ít nhất 1 Chủ đề cố định!', 'error');

    try {
      await api.saveSubject({
        id: sub?.id,
        name,
        bookSeries,
        grades,
        topics
      });
      closeModal();
      showToast(isEdit ? `Đã cập nhật môn ${name}.` : `Đã khởi tạo môn học mới: ${name}!`, 'success');
      await reloadData();
    } catch (err) {
      showToast('Lỗi: ' + err.message, 'error');
    }
  });
}

function openUserModal(u) {
  const isEdit = Boolean(u);
  const currentRole = u?.role || 'teacher';
  const assignedIds = Array.isArray(u?.subjectIds) ? u.subjectIds : (isEdit ? [] : [state.subjects[0]?.id].filter(Boolean));

  openModal(
    isEdit ? 'Chỉnh sửa tài khoản' : 'Thêm tài khoản mới',
    `
      <div class="form-row">
        <div class="form-group">
          <label>Tên đăng nhập (không dấu, không khoảng trắng)</label>
          <input id="muUsername" class="form-control" autocomplete="off" spellcheck="false" value="${escapeHtml(u?.username || '')}" ${isEdit ? 'readonly' : ''} placeholder="VD: gv_binh" />
        </div>
        <div class="form-group">
          <label>Mật khẩu ${isEdit ? '(bỏ trống nếu không đổi)' : '(hiển thị rõ để tránh gõ nhầm)'}</label>
          <div style="display:flex;gap:6px;">
            <input type="text" id="muPassword" class="form-control" autocomplete="new-password" spellcheck="false" placeholder="${isEdit ? 'Nhập mật khẩu mới nếu muốn đổi...' : 'VD: 123456'}" />
            <button type="button" id="btnToggleMuPass" class="btn btn-outline btn-sm" title="Ẩn/Hiện mật khẩu">👁️</button>
          </div>
        </div>
      </div>
      <div class="form-group">
        <label>Họ và tên giáo viên</label>
        <input id="muFullName" class="form-control" autocomplete="off" placeholder="VD: Trần Thị Bình" value="${escapeHtml(u?.fullName || '')}" />
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Vai trò</label>
          <select id="muRole" class="form-control">
            <option value="teacher" ${currentRole === 'teacher' ? 'selected' : ''}>Giáo viên (chỉ thấy môn được phân công)</option>
            <option value="admin" ${currentRole === 'admin' ? 'selected' : ''}>Quản trị viên (Admin – thấy tất cả môn)</option>
          </select>
        </div>
        <div class="form-group">
          <label>Trạng thái</label>
          <select id="muActive" class="form-control">
            <option value="true" ${u?.active !== false ? 'selected' : ''}>Đang hoạt động</option>
            <option value="false" ${u?.active === false ? 'selected' : ''}>Đã khóa</option>
          </select>
        </div>
      </div>
      <div id="muSubjectsWrap" class="form-group ${currentRole === 'admin' ? 'hidden' : ''}">
        <label>Phân công môn học giảng dạy (có thể chọn nhiều môn – giáo viên chỉ thấy các môn này):</label>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:8px;background:#f8fafc;border:1px solid var(--border);border-radius:8px;padding:10px;">
          ${state.subjects.map((s) => `
            <label style="display:flex;align-items:center;gap:6px;cursor:pointer;font-weight:500;">
              <input type="checkbox" class="chk-user-sub" value="${escapeHtml(s.id)}" ${assignedIds.includes(s.id) ? 'checked' : ''} />
              ${escapeHtml(s.name)} <span style="font-size:11px;color:var(--text-muted);">(${escapeHtml(s.bookSeries)})</span>
            </label>
          `).join('')}
        </div>
      </div>
    `,
    `
      <button class="btn btn-outline" id="btnCancelU">Huỷ</button>
      <button class="btn btn-primary" id="btnSaveU">${isEdit ? 'Lưu thay đổi' : 'Tạo tài khoản'}</button>
    `
  );

  $('btnToggleMuPass').addEventListener('click', () => {
    const inp = $('muPassword');
    inp.type = inp.type === 'text' ? 'password' : 'text';
  });

  $('muRole').addEventListener('change', (e) => {
    $('muSubjectsWrap').classList.toggle('hidden', e.target.value === 'admin');
  });

  $('btnCancelU').addEventListener('click', closeModal);
  $('btnSaveU').addEventListener('click', async () => {
    const username = $('muUsername').value.trim();
    const fullName = $('muFullName').value.trim();
    const password = $('muPassword').value.trim();
    const role = $('muRole').value;
    const subjectIds = role === 'admin'
      ? []
      : Array.from(document.querySelectorAll('.chk-user-sub:checked')).map((el) => el.value);

    if (!username || !fullName) return showToast('Vui lòng nhập Tên đăng nhập và Họ tên!', 'error');
    if (/\s/.test(username)) return showToast('Tên đăng nhập không được chứa khoảng trắng!', 'error');
    if (!isEdit && !password) return showToast('Vui lòng nhập mật khẩu cho tài khoản mới!', 'error');
    if (role !== 'admin' && subjectIds.length === 0) {
      return showToast('Vui lòng chọn ít nhất 1 môn học phân công cho giáo viên!', 'error');
    }
    try {
      await api.saveUser({
        id: u?.id,
        username,
        fullName,
        password,
        role,
        active: $('muActive').value === 'true',
        subjectIds
      });
      closeModal();
      showToast(
        isEdit
          ? `Đã cập nhật tài khoản "${username}"${password ? ` (Mật khẩu mới: ${password})` : ''}.`
          : `Đã tạo tài khoản "${username}" (Mật khẩu: ${password}) thành công!`,
        'success'
      );
      await reloadData();
    } catch (err) {
      showToast('Lỗi: ' + err.message, 'error');
    }
  });
}

document.addEventListener('DOMContentLoaded', initApp);
