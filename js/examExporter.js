/**
 * Module sinh đề kiểm tra ngẫu nhiên, gợi ý tỉ lệ 40-30-20-10,
 * lập Ma trận & Bảng đặc tả hỗ trợ TNKQ + Đúng/Sai (TNDS) + Tự luận (TL),
 * chỉnh điểm từng câu lúc tạo đề và xuất file Microsoft Word (.doc)
 */

function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function round2(num) {
  return Math.round((Number(num) || 0) * 100) / 100;
}

const SLOTS = [
  { key: 'NB_TN', level: 'NB', type: 'TNKQ' },
  { key: 'NB_DS', level: 'NB', type: 'TNDS' },
  { key: 'NB_TL', level: 'NB', type: 'TL' },
  { key: 'TH_TN', level: 'TH', type: 'TNKQ' },
  { key: 'TH_DS', level: 'TH', type: 'TNDS' },
  { key: 'TH_TL', level: 'TH', type: 'TL' },
  { key: 'VD_TN', level: 'VD', type: 'TNKQ' },
  { key: 'VD_DS', level: 'VD', type: 'TNDS' },
  { key: 'VD_TL', level: 'VD', type: 'TL' },
  { key: 'VDC_TN', level: 'VDC', type: 'TNKQ' },
  { key: 'VDC_DS', level: 'VDC', type: 'TNDS' },
  { key: 'VDC_TL', level: 'VDC', type: 'TL' }
];

function matchesExamRow(q, row) {
  if (row.isOrphan && Array.isArray(row.allowedIds)) {
    return row.allowedIds.includes(q.id);
  }
  if (row.standardId) {
    const byId = String(q.standardId || '').trim() === String(row.standardId).trim();
    if (byId) return true;
    if (row.requirement) {
      const sameReq = String(q.requirement || '').trim().toLowerCase() === String(row.requirement).trim().toLowerCase();
      const sameUnitOrLesson =
        (row.unit && q.unit === row.unit) ||
        (row.lessonTitle && q.lessonTitle === row.lessonTitle);
      return sameReq && sameUnitOrLesson;
    }
    return false;
  }
  return q.topic === row.topic && q.unit === row.unit;
}

/**
 * Tự động phân bổ số lượng câu hỏi TNKQ, Đúng/Sai, Tự luận theo đúng yêu cầu người dùng
 * vào bảng ma trận các đơn vị kiến thức / yêu cầu cần đạt, ưu tiên tỉ lệ: Biết 40% - Hiểu 30% - Vận dụng 20% - VD cao 10%
 */
export function suggestMatrix40302010({
  unitList,
  gradeQuestions,
  tnPoint = 0.25,
  dsPoint = 0.25,
  tlPoint = 1.0,
  targetTnCount = null,
  targetDsCount = null,
  targetTlCount = null
}) {
  const countsMap = {};
  unitList.forEach((u) => {
    countsMap[u.key] = {
      NB_TN: 0, NB_DS: 0, NB_TL: 0,
      TH_TN: 0, TH_DS: 0, TH_TL: 0,
      VD_TN: 0, VD_DS: 0, VD_TL: 0,
      VDC_TN: 0, VDC_DS: 0, VDC_TL: 0
    };
  });

  const availMap = {};
  unitList.forEach((u) => {
    availMap[u.key] = {};
    SLOTS.forEach((s) => {
      availMap[u.key][s.key] = gradeQuestions.filter(
        (q) => matchesExamRow(q, u) && q.level === s.level && q.type === s.type
      ).length;
    });
  });

  // Nếu người dùng truyền số lượng câu TNKQ / ĐS / TL cụ thể -> phân bổ đúng số lượng đó theo tỉ lệ 40-30-20-10
  const hasCustomCounts = targetTnCount !== null || targetDsCount !== null || targetTlCount !== null;
  if (hasCustomCounts) {
    const distributeType = (suffix, totalNeed, preferredLevels) => {
      let remaining = Math.max(0, Number(totalNeed) || 0);
      if (remaining <= 0) return;

      // Bước 1: Phân bổ theo tỉ lệ 40-30-20-10 (hoặc theo preferredLevels)
      const levelQuotas = preferredLevels.map((item) => ({
        level: item.level,
        quota: Math.round(remaining * item.ratio)
      }));

      // Điều chỉnh làm tròn để tổng quota = totalNeed
      let sumQ = levelQuotas.reduce((s, x) => s + x.quota, 0);
      if (sumQ < remaining) levelQuotas[0].quota += (remaining - sumQ);
      else if (sumQ > remaining) levelQuotas[0].quota = Math.max(0, levelQuotas[0].quota - (sumQ - remaining));

      for (const lq of levelQuotas) {
        let need = lq.quota;
        const slotKey = `${lq.level}_${suffix}`;
        let progress = true;
        while (need > 0 && remaining > 0 && progress) {
          progress = false;
          for (const u of unitList) {
            if (need <= 0 || remaining <= 0) break;
            if (countsMap[u.key][slotKey] < availMap[u.key][slotKey]) {
              countsMap[u.key][slotKey]++;
              need--;
              remaining--;
              progress = true;
            }
          }
        }
      }

      // Bước 2: Nếu mức nào thiếu câu trong kho, tự động bù sang các mức khác còn câu
      const fallbackOrder = ['NB', 'TH', 'VD', 'VDC'];
      let progress = true;
      while (remaining > 0 && progress) {
        progress = false;
        for (const lvl of fallbackOrder) {
          const slotKey = `${lvl}_${suffix}`;
          for (const u of unitList) {
            if (remaining <= 0) break;
            if (countsMap[u.key][slotKey] < availMap[u.key][slotKey]) {
              countsMap[u.key][slotKey]++;
              remaining--;
              progress = true;
            }
          }
        }
      }
    };

    distributeType('TN', targetTnCount, [
      { level: 'NB', ratio: 0.5 },
      { level: 'TH', ratio: 0.35 },
      { level: 'VD', ratio: 0.15 },
      { level: 'VDC', ratio: 0.0 }
    ]);
    distributeType('DS', targetDsCount, [
      { level: 'TH', ratio: 0.5 },
      { level: 'VD', ratio: 0.5 },
      { level: 'NB', ratio: 0.0 },
      { level: 'VDC', ratio: 0.0 }
    ]);
    distributeType('TL', targetTlCount, [
      { level: 'VD', ratio: 0.4 },
      { level: 'VDC', ratio: 0.3 },
      { level: 'NB', ratio: 0.15 },
      { level: 'TH', ratio: 0.15 }
    ]);

    return countsMap;
  }

  // Fallback mặc định khi không chỉ định số câu cụ thể: mục tiêu 4-3-2-1 điểm
  const targets = [
    { level: 'NB', targetPts: 4.0 },
    { level: 'TH', targetPts: 3.0 },
    { level: 'VD', targetPts: 2.0 },
    { level: 'VDC', targetPts: 1.0 }
  ];

  for (const { level, targetPts } of targets) {
    let curPts = 0;
    const typeOrder = [
      { suffix: 'TN', pt: tnPoint },
      { suffix: 'DS', pt: dsPoint },
      { suffix: 'TL', pt: tlPoint }
    ];

    let madeProgress = true;
    while (madeProgress && curPts < targetPts - 0.01) {
      madeProgress = false;
      for (const t of typeOrder) {
        if (curPts + t.pt > targetPts + 0.25) continue;
        const slotKey = `${level}_${t.suffix}`;
        for (const u of unitList) {
          if (curPts >= targetPts - 0.01) break;
          if (curPts + t.pt > targetPts + 0.25) break;
          const used = countsMap[u.key][slotKey];
          const avail = availMap[u.key][slotKey];
          if (used < avail) {
            countsMap[u.key][slotKey] = used + 1;
            curPts = round2(curPts + t.pt);
            madeProgress = true;
          }
        }
      }
    }
  }

  return countsMap;
}

/**
 * Sinh bộ đề ngẫu nhiên từ bảng ma trận cấu hình
 */
export function generateRandomExam({ meta, unitRows, allQuestions, allStandards }) {
  const tnPoint = Number(meta.tnPoint) || 0.25;
  const dsPoint = Number(meta.dsPoint) || 0.25;
  const tlPoint = Number(meta.tlPoint) || 1.0;

  const warnings = [];
  const selectedTN = [];
  const selectedDS = [];
  const selectedTL = [];
  const usedIds = new Set();
  const activeRowMap = new Map();

  for (const row of unitRows) {
    const c = row.counts || {};
    const totalReq = SLOTS.reduce((s, slot) => s + (Number(c[slot.key]) || 0), 0);
    if (totalReq <= 0) continue;

    const groupKey = `${row.topic}|||${row.unit}`;
    let rowResult = activeRowMap.get(groupKey);
    if (!rowResult) {
      rowResult = {
        topic: row.topic,
        unit: row.unit,
        standardIds: [],
        picked: {}
      };
      SLOTS.forEach((s) => (rowResult.picked[s.key] = []));
      activeRowMap.set(groupKey, rowResult);
    }

    (row.standardIds || []).forEach((sid) => {
      if (sid && !rowResult.standardIds.includes(sid)) rowResult.standardIds.push(sid);
    });

    for (const slot of SLOTS) {
      const need = Number(c[slot.key]) || 0;
      if (need <= 0) continue;

      const pool = allQuestions.filter((q) =>
        !usedIds.has(q.id) &&
        String(q.grade) === String(meta.grade) &&
        matchesExamRow(q, row) &&
        q.level === slot.level &&
        q.type === slot.type
      );

      const chosen = shuffleArray(pool).slice(0, need);
      if (chosen.length < need) {
        const label = row.requirement ? `${row.unit} – ${row.requirement}` : row.unit;
        warnings.push(
          `"${label}" (${slot.level} - ${slot.type}): yêu cầu ${need} câu nhưng ngân hàng chỉ có ${chosen.length} câu.`
        );
      }

      chosen.forEach((q) => {
        usedIds.add(q.id);
        const defaultPt = q.type === 'TNKQ' ? tnPoint : (q.type === 'TNDS' ? dsPoint : tlPoint);
        const cloned = { ...q, examPoints: defaultPt };
        rowResult.picked[slot.key].push(cloned);
        if (q.type === 'TNKQ') selectedTN.push(cloned);
        else if (q.type === 'TNDS') selectedDS.push(cloned);
        else selectedTL.push(cloned);
      });
    }
  }

  const activeRows = Array.from(activeRowMap.values());

  selectedTN.forEach((q, idx) => {
    q.examNumber = idx + 1;
    q.examCode = `TN${idx + 1}`;
  });
  selectedDS.forEach((q, idx) => {
    q.examNumber = idx + 1;
    q.examCode = `ĐS${idx + 1}`;
  });
  selectedTL.forEach((q, idx) => {
    q.examNumber = idx + 1;
    q.examCode = `TL${idx + 1}`;
  });

  const exam = {
    meta,
    activeRows,
    selectedTN,
    selectedDS,
    selectedTL,
    warnings,
    allStandards
  };

  return recalculateExamStats(exam);
}

/**
 * Tính toán lại toàn bộ tổng điểm & tỉ lệ % khi người dùng chỉnh sửa điểm từng câu hỏi lúc tạo đề
 */
export function recalculateExamStats(exam) {
  const { activeRows } = exam;
  exam.hasDS = activeRows.some(
    (r) => r.picked.NB_DS.length || r.picked.TH_DS.length || r.picked.VD_DS.length || r.picked.VDC_DS.length
  );
  exam.hasVDC = activeRows.some(
    (r) => r.picked.VDC_TN.length || r.picked.VDC_DS.length || r.picked.VDC_TL.length
  );

  let totalPoints = 0;
  const totals = {
    NB_TN: 0, NB_DS: 0, NB_TL: 0, NB_PT: 0,
    TH_TN: 0, TH_DS: 0, TH_TL: 0, TH_PT: 0,
    VD_TN: 0, VD_DS: 0, VD_TL: 0, VD_PT: 0,
    VDC_TN: 0, VDC_DS: 0, VDC_TL: 0, VDC_PT: 0
  };

  const sumPts = (arr) => arr.reduce((s, q) => s + (Number(q.examPoints) || 0), 0);

  activeRows.forEach((r) => {
    r.points = round2(SLOTS.reduce((s, slot) => s + sumPts(r.picked[slot.key]), 0));
    totalPoints = round2(totalPoints + r.points);

    ['NB', 'TH', 'VD', 'VDC'].forEach((lvl) => {
      totals[`${lvl}_TN`] += r.picked[`${lvl}_TN`].length;
      totals[`${lvl}_DS`] += r.picked[`${lvl}_DS`].length;
      totals[`${lvl}_TL`] += r.picked[`${lvl}_TL`].length;
      totals[`${lvl}_PT`] = round2(
        totals[`${lvl}_PT`] +
        sumPts(r.picked[`${lvl}_TN`]) +
        sumPts(r.picked[`${lvl}_DS`]) +
        sumPts(r.picked[`${lvl}_TL`])
      );
    });
  });

  exam.totalPoints = totalPoints;
  exam.totals = totals;
  return exam;
}

/* ==================== RENDER HTML CHUẨN MA TRAN.DOC ==================== */

export function renderMatrixHtml(exam) {
  const { meta, activeRows, hasDS, hasVDC, totalPoints, totals } = exam;
  const pct = (pt) => (totalPoints > 0 ? Math.round((pt / totalPoints) * 100) : 0);
  const subCols = hasDS ? 3 : 2;
  const levelCount = hasVDC ? 4 : 3;

  const grouped = [];
  activeRows.forEach((row) => {
    let g = grouped.find((x) => x.topic === row.topic);
    if (!g) {
      g = { topic: row.topic, rows: [] };
      grouped.push(g);
    }
    g.rows.push(row);
  });

  const fmtPts = (arr) => {
    if (!arr.length) return '';
    const pts = round2(arr.reduce((s, q) => s + Number(q.examPoints || 0), 0));
    return `${arr.length} (${pts}đ)`;
  };

  let bodyHtml = '';
  grouped.forEach((group, gIdx) => {
    group.rows.forEach((r, rIdx) => {
      bodyHtml += '<tr>';
      if (rIdx === 0) {
        bodyHtml += `<td rowspan="${group.rows.length}" style="text-align:center;font-weight:bold;">${gIdx + 1}</td>`;
        bodyHtml += `<td rowspan="${group.rows.length}"><strong>${escapeHtml(group.topic)}</strong></td>`;
      }
      bodyHtml += `<td>${escapeHtml(r.unit)}</td>`;

      const levelsToShow = hasVDC ? ['NB', 'TH', 'VD', 'VDC'] : ['NB', 'TH', 'VD'];
      levelsToShow.forEach((lvl) => {
        bodyHtml += `<td style="text-align:center;">${r.picked[`${lvl}_TN`].length || ''}</td>`;
        if (hasDS) bodyHtml += `<td style="text-align:center;">${fmtPts(r.picked[`${lvl}_DS`])}</td>`;
        bodyHtml += `<td style="text-align:center;">${fmtPts(r.picked[`${lvl}_TL`])}</td>`;
      });

      bodyHtml += `<td style="text-align:center;font-weight:bold;">${pct(r.points)}%<br/>(${r.points} điểm)</td>`;
      bodyHtml += '</tr>';
    });
  });

  const nbPct = pct(totals.NB_PT);
  const thPct = pct(totals.TH_PT);
  const vdPct = pct(totals.VD_PT);
  const vdcPct = pct(totals.VDC_PT);
  const levelsToShow = hasVDC ? ['NB', 'TH', 'VD', 'VDC'] : ['NB', 'TH', 'VD'];

  return `
    <div class="doc-section">
      <div style="text-align:center;font-weight:bold;font-size:14pt;margin-bottom:4px;text-transform:uppercase;">
        KHUNG MA TRẬN ${escapeHtml(meta.examTitle)}
      </div>
      <div style="text-align:center;font-weight:bold;font-size:12pt;margin-bottom:14px;">
        MÔN ${escapeHtml((meta.subjectName || 'TIN HỌC').toUpperCase())} ${escapeHtml(meta.grade)} – Năm học: ${escapeHtml(meta.schoolYear)}
      </div>
      <table class="doc-table">
        <thead>
          <tr>
            <th rowspan="3" style="width:36px;">TT</th>
            <th rowspan="3" style="width:17%;">Chương/chủ đề</th>
            <th rowspan="3" style="width:20%;">Nội dung/đơn vị kiến thức</th>
            <th colspan="${subCols * levelCount}">Mức độ nhận thức</th>
            <th rowspan="3" style="width:11%;">Tổng % điểm</th>
          </tr>
          <tr>
            <th colspan="${subCols}">Nhận biết</th>
            <th colspan="${subCols}">Thông hiểu</th>
            <th colspan="${subCols}">Vận dụng</th>
            ${hasVDC ? `<th colspan="${subCols}">Vận dụng cao</th>` : ''}
          </tr>
          <tr>
            ${levelsToShow.map(() => `<th>TNKQ</th>${hasDS ? '<th>Đ/S</th>' : ''}<th>TL</th>`).join('')}
          </tr>
        </thead>
        <tbody>
          ${bodyHtml}
          <tr style="font-weight:bold;background:#f8fafc;">
            <td colspan="3" style="text-align:center;">Tổng số câu</td>
            ${levelsToShow.map((lvl) => `
              <td style="text-align:center;">${totals[`${lvl}_TN`]}</td>
              ${hasDS ? `<td style="text-align:center;">${totals[`${lvl}_DS`]}</td>` : ''}
              <td style="text-align:center;">${totals[`${lvl}_TL`]}</td>
            `).join('')}
            <td style="text-align:center;">${totalPoints} điểm</td>
          </tr>
          <tr style="font-weight:bold;">
            <td colspan="3" style="text-align:center;">Tỉ lệ % (Gợi ý chuẩn: 40-30-20-10)</td>
            <td colspan="${subCols}" style="text-align:center;">${nbPct}% (${totals.NB_PT}đ)</td>
            <td colspan="${subCols}" style="text-align:center;">${thPct}% (${totals.TH_PT}đ)</td>
            <td colspan="${subCols}" style="text-align:center;">${vdPct}% (${totals.VD_PT}đ)</td>
            ${hasVDC ? `<td colspan="${subCols}" style="text-align:center;">${vdcPct}% (${totals.VDC_PT}đ)</td>` : ''}
            <td style="text-align:center;">100%</td>
          </tr>
          <tr style="font-weight:bold;">
            <td colspan="3" style="text-align:center;">Tỉ lệ chung</td>
            <td colspan="${subCols * 2}" style="text-align:center;">${nbPct + thPct}%</td>
            <td colspan="${hasVDC ? subCols * 2 : subCols}" style="text-align:center;">${vdPct + vdcPct}%</td>
            <td style="text-align:center;">100%</td>
          </tr>
        </tbody>
      </table>
    </div>
  `;
}

export function renderSpecHtml(exam) {
  const { meta, activeRows, hasVDC, totalPoints, totals } = exam;
  const pct = (pt) => (totalPoints > 0 ? Math.round((pt / totalPoints) * 100) : 0);

  const grouped = [];
  activeRows.forEach((row) => {
    let g = grouped.find((x) => x.topic === row.topic);
    if (!g) {
      g = { topic: row.topic, rows: [] };
      grouped.push(g);
    }
    g.rows.push(row);
  });

  const formatCellCount = (tnArr, dsArr, tlArr) => {
    const parts = [];
    if (tnArr.length) parts.push(`${tnArr.length}(TN)`);
    if (dsArr.length) parts.push(`${dsArr.length}(Đ/S)`);
    if (tlArr.length) parts.push(`${tlArr.length}(TL)`);
    return parts.join('<br/>+ ');
  };

  const buildSpecText = (r) => {
    const sections = [
      { label: 'Nhận biết', qs: [...r.picked.NB_TN, ...r.picked.NB_DS, ...r.picked.NB_TL] },
      { label: 'Thông hiểu', qs: [...r.picked.TH_TN, ...r.picked.TH_DS, ...r.picked.TH_TL] },
      { label: 'Vận dụng', qs: [...r.picked.VD_TN, ...r.picked.VD_DS, ...r.picked.VD_TL] },
      { label: 'Vận dụng cao', qs: [...r.picked.VDC_TN, ...r.picked.VDC_DS, ...r.picked.VDC_TL] }
    ];

    return sections
      .filter((s) => s.qs.length > 0)
      .map((s) => {
        const reqMap = new Map();
        s.qs.forEach((q) => {
          const req = q.requirement || r.unit;
          if (!reqMap.has(req)) reqMap.set(req, []);
          reqMap.get(req).push(q.examCode);
        });
        const bullets = Array.from(reqMap.entries())
          .map(([req, codes]) => `- ${escapeHtml(req)} <em>(${codes.join(', ')})</em>`)
          .join('<br/>');
        return `<strong>${s.label}:</strong><br/>${bullets}`;
      })
      .join('<br/>');
  };

  let bodyHtml = '';
  grouped.forEach((group, gIdx) => {
    group.rows.forEach((r, rIdx) => {
      const tnCount = r.picked.NB_TN.length + r.picked.TH_TN.length + r.picked.VD_TN.length + r.picked.VDC_TN.length;
      const dsCount = r.picked.NB_DS.length + r.picked.TH_DS.length + r.picked.VD_DS.length + r.picked.VDC_DS.length;
      const tlCount = r.picked.NB_TL.length + r.picked.TH_TL.length + r.picked.VD_TL.length + r.picked.VDC_TL.length;
      const summaryLabel = [
        tnCount ? `${tnCount}TN` : '',
        dsCount ? `${dsCount}Đ/S` : '',
        tlCount ? `${tlCount}TL` : ''
      ].filter(Boolean).join(' + ');

      bodyHtml += '<tr>';
      if (rIdx === 0) {
        bodyHtml += `<td rowspan="${group.rows.length}" style="text-align:center;font-weight:bold;">${gIdx + 1}</td>`;
        bodyHtml += `<td rowspan="${group.rows.length}"><strong>${escapeHtml(group.topic)}</strong></td>`;
      }
      bodyHtml += `<td>${escapeHtml(r.unit)}</td>`;
      bodyHtml += `<td style="text-align:left;line-height:1.45;">${buildSpecText(r)}</td>`;
      bodyHtml += `<td style="text-align:center;">${formatCellCount(r.picked.NB_TN, r.picked.NB_DS, r.picked.NB_TL)}</td>`;
      bodyHtml += `<td style="text-align:center;">${formatCellCount(r.picked.TH_TN, r.picked.TH_DS, r.picked.TH_TL)}</td>`;
      bodyHtml += `<td style="text-align:center;">${formatCellCount(r.picked.VD_TN, r.picked.VD_DS, r.picked.VD_TL)}</td>`;
      if (hasVDC) {
        bodyHtml += `<td style="text-align:center;">${formatCellCount(r.picked.VDC_TN, r.picked.VDC_DS, r.picked.VDC_TL)}</td>`;
      }
      bodyHtml += `<td style="text-align:center;font-weight:bold;">${summaryLabel}<br/>(${r.points}đ)</td>`;
      bodyHtml += '</tr>';
    });
  });

  const nbPct = pct(totals.NB_PT);
  const thPct = pct(totals.TH_PT);
  const vdPct = pct(totals.VD_PT);
  const vdcPct = pct(totals.VDC_PT);

  const fmtTot = (lvl) => [
    totals[`${lvl}_TN`] ? `${totals[`${lvl}_TN`]} TN` : '',
    totals[`${lvl}_DS`] ? `${totals[`${lvl}_DS`]} Đ/S` : '',
    totals[`${lvl}_TL`] ? `${totals[`${lvl}_TL`]} TL` : ''
  ].filter(Boolean).join('<br/>') || '0';

  return `
    <div class="doc-section">
      <div style="text-align:center;font-weight:bold;font-size:14pt;margin-bottom:4px;text-transform:uppercase;">
        KHUNG ĐẶC TẢ ${escapeHtml(meta.examTitle)}
      </div>
      <div style="text-align:center;font-weight:bold;font-size:12pt;margin-bottom:2px;">
        MÔN ${escapeHtml((meta.subjectName || 'TIN HỌC').toUpperCase())} LỚP ${escapeHtml(meta.grade)} – Năm học: ${escapeHtml(meta.schoolYear)}
      </div>
      <div style="text-align:center;font-style:italic;font-size:11pt;margin-bottom:14px;">
        Thời gian làm bài: ${escapeHtml(meta.duration)} phút
      </div>
      <table class="doc-table">
        <thead>
          <tr>
            <th rowspan="2" style="width:36px;">TT</th>
            <th rowspan="2" style="width:15%;">Chủ đề</th>
            <th rowspan="2" style="width:16%;">Đơn vị kiến thức</th>
            <th rowspan="2">Mức độ của yêu cầu cần đạt</th>
            <th colspan="${hasVDC ? 4 : 3}">Số câu hỏi theo mức độ nhận thức</th>
            <th rowspan="2" style="width:10%;">Điểm</th>
          </tr>
          <tr>
            <th style="width:62px;">NB</th>
            <th style="width:62px;">TH</th>
            <th style="width:62px;">VD</th>
            ${hasVDC ? '<th style="width:62px;">VDC</th>' : ''}
          </tr>
        </thead>
        <tbody>
          ${bodyHtml}
          <tr style="font-weight:bold;background:#f8fafc;">
            <td colspan="4" style="text-align:center;">Tổng</td>
            <td style="text-align:center;">${fmtTot('NB')}</td>
            <td style="text-align:center;">${fmtTot('TH')}</td>
            <td style="text-align:center;">${fmtTot('VD')}</td>
            ${hasVDC ? `<td style="text-align:center;">${fmtTot('VDC')}</td>` : ''}
            <td style="text-align:center;">${totalPoints}đ</td>
          </tr>
          <tr style="font-weight:bold;">
            <td colspan="4" style="text-align:center;">Tỉ lệ %</td>
            <td style="text-align:center;">${nbPct}%</td>
            <td style="text-align:center;">${thPct}%</td>
            <td style="text-align:center;">${vdPct}%</td>
            ${hasVDC ? `<td style="text-align:center;">${vdcPct}%</td>` : ''}
            <td style="text-align:center;">100%</td>
          </tr>
          <tr style="font-weight:bold;">
            <td colspan="4" style="text-align:center;">Tỉ lệ chung</td>
            <td colspan="2" style="text-align:center;">${nbPct + thPct}%</td>
            <td colspan="${hasVDC ? 2 : 1}" style="text-align:center;">${vdPct + vdcPct}%</td>
            <td style="text-align:center;">100%</td>
          </tr>
        </tbody>
      </table>
    </div>
  `;
}

export function renderExamPaperHtml(exam) {
  const { meta, selectedTN, selectedDS, selectedTL } = exam;
  const tnTotalPts = round2(selectedTN.reduce((s, q) => s + Number(q.examPoints || 0), 0));
  const dsTotalPts = round2(selectedDS.reduce((s, q) => s + Number(q.examPoints || 0), 0));
  const tlTotalPts = round2(selectedTL.reduce((s, q) => s + Number(q.examPoints || 0), 0));
  const labelsTN = ['A', 'B', 'C', 'D'];
  const labelsDS = ['a', 'b', 'c', 'd'];

  let sectionIdx = 1;
  const romans = ['I', 'II', 'III'];

  const tnHtml = selectedTN.map((q) => `
    <div style="margin-bottom:10px;">
      <div><strong>Câu ${q.examNumber} (${q.examPoints} điểm):</strong> ${escapeHtml(q.content)}</div>
      ${(q.options || []).map((opt, idx) => `<div style="margin-left:18px;margin-top:3px;"><strong>${labelsTN[idx]}.</strong> ${escapeHtml(opt)}</div>`).join('')}
    </div>
  `).join('');

  const dsHtml = selectedDS.map((q) => `
    <div style="margin-bottom:9px;">
      <div><strong>Câu ${q.examNumber} (${q.examPoints} điểm):</strong> ${escapeHtml(q.content)} &nbsp; <em>(☐ Đúng &nbsp;&nbsp; ☐ Sai)</em></div>
    </div>
  `).join('');

  const tlHtml = selectedTL.map((q) => `
    <div style="margin-bottom:12px;">
      <div><strong>Câu ${q.examNumber} (${q.examPoints} điểm):</strong> ${escapeHtml(q.content)}</div>
    </div>
  `).join('');

  const partCountSummary = [
    selectedTN.length ? `${selectedTN.length} câu TNKQ` : '',
    selectedDS.length ? `${selectedDS.length} câu Đúng/Sai` : '',
    selectedTL.length ? `${selectedTL.length} câu Tự luận` : ''
  ].filter(Boolean).join(', ');

  return `
    <div class="doc-section">
      <table style="width:100%;border:none;border-collapse:collapse;margin-bottom:14px;">
        <tr>
          <td style="width:45%;text-align:center;border:none;vertical-align:top;">
            <div style="font-weight:bold;text-transform:uppercase;">${escapeHtml(meta.schoolName)}</div>
            <div style="font-weight:bold;">ĐỀ CHÍNH THỨC</div>
            <div style="font-style:italic;font-size:10.5pt;">(Đề gồm: ${partCountSummary})</div>
          </td>
          <td style="width:55%;text-align:center;border:none;vertical-align:top;">
            <div style="font-weight:bold;text-transform:uppercase;">${escapeHtml(meta.examTitle)}</div>
            <div style="font-weight:bold;">NĂM HỌC ${escapeHtml(meta.schoolYear)}</div>
            <div style="font-weight:bold;">Môn: ${escapeHtml(meta.subjectName || 'Tin học')} – Lớp ${escapeHtml(meta.grade)}</div>
            <div style="font-style:italic;">Thời gian làm bài: ${escapeHtml(meta.duration)} phút (không kể thời gian giao đề)</div>
          </td>
        </tr>
      </table>

      <div style="border:1px solid #334155;padding:8px 12px;margin-bottom:14px;">
        <strong>Họ và tên học sinh:</strong> ........................................................................
        &nbsp;&nbsp;&nbsp;&nbsp;<strong>Lớp:</strong> ...................
      </div>

      ${selectedTN.length > 0 ? `
        <h3 style="font-size:12pt;font-weight:bold;margin:12px 0 8px;">
          ${romans[sectionIdx++ - 1]}. PHẦN TRẮC NGHIỆM NHIỀU LỰA CHỌN (${tnTotalPts} điểm)
        </h3>
        <p style="font-style:italic;margin:0 0 10px;">Thí sinh chọn một phương án đúng nhất A, B, C hoặc D cho mỗi câu hỏi sau:</p>
        ${tnHtml}
      ` : ''}

      ${selectedDS.length > 0 ? `
        <h3 style="font-size:12pt;font-weight:bold;margin:14px 0 6px;">
          ${romans[sectionIdx++ - 1]}. PHẦN TRẮC NGHIỆM ĐÚNG / SAI (${dsTotalPts} điểm)
        </h3>
        <p style="font-style:italic;margin:0 0 10px;">
          Thí sinh xác định mỗi phát biểu sau đây là Đúng (Đ) hay Sai (S):
        </p>
        ${dsHtml}
      ` : ''}

      ${selectedTL.length > 0 ? `
        <h3 style="font-size:12pt;font-weight:bold;margin:14px 0 8px;">
          ${romans[sectionIdx++ - 1]}. PHẦN TỰ LUẬN (${tlTotalPts} điểm)
        </h3>
        ${tlHtml}
      ` : ''}

      <div style="text-align:center;font-weight:bold;margin-top:20px;">--- HẾT ---</div>
    </div>
  `;
}

export function renderAnswerKeyHtml(exam) {
  const { meta, selectedTN, selectedDS, selectedTL } = exam;
  const tnTotalPts = round2(selectedTN.reduce((s, q) => s + Number(q.examPoints || 0), 0));
  const dsTotalPts = round2(selectedDS.reduce((s, q) => s + Number(q.examPoints || 0), 0));
  const tlTotalPts = round2(selectedTL.reduce((s, q) => s + Number(q.examPoints || 0), 0));

  let sectionIdx = 1;
  const romans = ['I', 'II', 'III'];

  let tnGrid = '';
  if (selectedTN.length > 0) {
    const perRow = 10;
    let rowsHtml = '';
    for (let i = 0; i < selectedTN.length; i += perRow) {
      const chunk = selectedTN.slice(i, i + perRow);
      rowsHtml += '<tr><th style="width:75px;">Câu</th>' + chunk.map((q) => `<th>${q.examNumber}</th>`).join('') + '</tr>';
      rowsHtml += '<tr><th>Đáp án</th>' + chunk.map((q) => `<td style="text-align:center;font-weight:bold;">${escapeHtml(q.correctAnswer)}</td>`).join('') + '</tr>';
      rowsHtml += '<tr><th>Điểm</th>' + chunk.map((q) => `<td style="text-align:center;">${q.examPoints}</td>`).join('') + '</tr>';
    }
    tnGrid = `
      <h3 style="font-size:12pt;font-weight:bold;margin:10px 0 8px;">
        ${romans[sectionIdx++ - 1]}. ĐÁP ÁN TRẮC NGHIỆM NHIỀU LỰA CHỌN (${tnTotalPts} điểm)
      </h3>
      <table class="doc-table">${rowsHtml}</table>
    `;
  }

  let dsGrid = '';
  if (selectedDS.length > 0) {
    const perRow = 10;
    let dsRowsHtml = '';
    for (let i = 0; i < selectedDS.length; i += perRow) {
      const chunk = selectedDS.slice(i, i + perRow);
      dsRowsHtml += '<tr><th style="width:75px;">Câu</th>' + chunk.map((q) => `<th>${q.examNumber}</th>`).join('') + '</tr>';
      dsRowsHtml += '<tr><th>Đáp án</th>' + chunk.map((q) => {
        const isFalse = /^s/i.test(String(q.correctAnswer || '').trim());
        return `<td style="text-align:center;font-weight:bold;">${isFalse ? 'Sai (S)' : 'Đúng (Đ)'}</td>`;
      }).join('') + '</tr>';
      dsRowsHtml += '<tr><th>Điểm</th>' + chunk.map((q) => `<td style="text-align:center;">${q.examPoints}</td>`).join('') + '</tr>';
    }
    dsGrid = `
      <h3 style="font-size:12pt;font-weight:bold;margin:14px 0 8px;">
        ${romans[sectionIdx++ - 1]}. ĐÁP ÁN TRẮC NGHIỆM ĐÚNG / SAI (${dsTotalPts} điểm)
      </h3>
      <table class="doc-table">${dsRowsHtml}</table>
    `;
  }

  let tlGrid = '';
  if (selectedTL.length > 0) {
    const tlRows = selectedTL.map((q) => `
      <tr>
        <td style="text-align:center;font-weight:bold;width:65px;">Câu ${q.examNumber}</td>
        <td>
          <div><strong>Đáp án chuẩn:</strong> ${escapeHtml(q.correctAnswer)}</div>
          ${q.explanation ? `<div style="margin-top:4px;font-style:italic;color:#334155;">Hướng dẫn chấm: ${escapeHtml(q.explanation)}</div>` : ''}
        </td>
        <td style="text-align:center;font-weight:bold;width:75px;">${q.examPoints}đ</td>
      </tr>
    `).join('');
    tlGrid = `
      <h3 style="font-size:12pt;font-weight:bold;margin:14px 0 8px;">
        ${romans[sectionIdx++ - 1]}. HƯỚNG DẪN CHẤM TỰ LUẬN (${tlTotalPts} điểm)
      </h3>
      <table class="doc-table">
        <thead><tr><th>Câu</th><th>Nội dung đáp án / Biểu điểm</th><th>Điểm</th></tr></thead>
        <tbody>${tlRows}</tbody>
      </table>
    `;
  }

  return `
    <div class="doc-section">
      <div style="text-align:center;font-weight:bold;font-size:13pt;text-transform:uppercase;margin-bottom:6px;">
        HƯỚNG DẪN CHẤM & ĐÁP ÁN ${escapeHtml(meta.examTitle)}
      </div>
      <div style="text-align:center;font-weight:bold;margin-bottom:14px;">
        ${escapeHtml(meta.schoolName)} • MÔN ${escapeHtml((meta.subjectName || 'TIN HỌC').toUpperCase())} LỚP ${escapeHtml(meta.grade)} – NĂM HỌC ${escapeHtml(meta.schoolYear)}
      </div>
      ${tnGrid}
      ${dsGrid}
      ${tlGrid}
    </div>
  `;
}

export function exportToWordDoc(htmlBody, fileName = 'De_Kiem_Tra_Ma_Tran.doc') {
  const fullHtml = `
    <html xmlns:o='urn:schemas-microsoft-com:office:office'
          xmlns:w='urn:schemas-microsoft-com:office:word'
          xmlns='http://www.w3.org/TR/REC-html40'>
    <head>
      <meta charset="utf-8" />
      <title>${escapeHtml(fileName)}</title>
      <style>
        @page { size: A4; margin: 1.8cm 1.8cm 1.8cm 2.2cm; }
        body { font-family: "Times New Roman", Times, serif; font-size: 12pt; line-height: 1.35; color: #000; }
        table.doc-table { width: 100%; border-collapse: collapse; margin-bottom: 14px; font-size: 11pt; }
        table.doc-table th, table.doc-table td { border: 1px solid #000; padding: 5px 6px; vertical-align: middle; }
        table.doc-table th { background: #f1f5f9; font-weight: bold; text-align: center; }
        .page-break { page-break-before: always; }
      </style>
    </head>
    <body>${htmlBody}</body>
    </html>
  `;

  const blob = new Blob(['\ufeff', fullHtml], { type: 'application/msword;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName.endsWith('.doc') ? fileName : `${fileName}.doc`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Render Đề cương ôn tập theo cấu trúc:
 * - Bảng tiêu đề 2 cột đầu trang
 * - A. TRẮC NGHIỆM (điểm tự động tính theo số câu):
 *   + Từng Tựa bài học (BÀI 1..., BÀI 2...):
 *     * I. Trắc nghiệm khách quan (sắp xếp Biết -> Hiểu -> Vận dụng -> Vận dụng cao)
 *     * II. Trắc nghiệm đúng/sai (sắp xếp Biết -> Hiểu -> Vận dụng -> Vận dụng cao)
 * - B. TỰ LUẬN (điểm tự động tính theo số câu) kèm Gợi ý trả lời
 * - Chữ ký 3 cột: KT. Hiệu trưởng | Tổ trưởng | GV soạn
 * - Bảng Đáp án Trắc nghiệm khách quan (2 cột đôi) & Bảng Đáp án Đúng/Sai (nếu có)
 */
export function renderStudyGuideHtml({
  meta,
  lessonBlocks = [],
  tlQuestions = [],
  options = { showLevelSuffix: true, showTlGuide: true, showAnswerTable: true }
}) {
  const levelSuffixMap = {
    NB: 'Biết',
    TH: 'Hiểu',
    VD: 'Vận dụng',
    VDC: 'Vận dụng cao'
  };
  const levelOrder = { NB: 1, TH: 2, VD: 3, VDC: 4 };
  const sortByLevelAsc = (arr) => [...(arr || [])].sort(
    (a, b) => (levelOrder[a.level] || 99) - (levelOrder[b.level] || 99)
  );
  const formatScore = (val) => {
    const n = round2(Number(val) || 0);
    return String(n).replace('.', ',');
  };

  const labelsTN = ['A', 'B', 'C', 'D'];
  const labelsDS = ['a', 'b', 'c', 'd'];

  let tnCounter = 0;
  let dsCounter = 0;
  const allTnNumbered = [];
  const allDsNumbered = [];

  // A. TRẮC NGHIỆM: Theo từng Tựa bài -> I. Trắc nghiệm khách quan -> II. Trắc nghiệm đúng/sai -> Bài tiếp theo
  const lessonsHtml = lessonBlocks.map((blk) => {
    const tnList = sortByLevelAsc(blk.tnQuestions || []);
    const dsList = sortByLevelAsc(blk.dsQuestions || []);
    if (tnList.length === 0 && dsList.length === 0) return '';

    const tnPartHtml = tnList.length > 0 ? `
      <div style="font-weight:bold;font-size:11.5pt;margin:6px 0 5px;">
        I. Trắc nghiệm khách quan
      </div>
      ${tnList.map((q) => {
        tnCounter++;
        allTnNumbered.push({ num: tnCounter, q });
        const lvlTag = options.showLevelSuffix
          ? ` <strong>(${levelSuffixMap[q.level] || q.level})</strong>`
          : '';
        const tnOpts = (q.options || []).map((opt, idx) =>
          `<div style="margin-left:16px;margin-top:2px;"><strong>${labelsTN[idx]}.</strong> ${escapeHtml(opt)}</div>`
        ).join('');
        return `
          <div style="margin-bottom:8px;">
            <div><strong>Câu ${tnCounter}:</strong> ${escapeHtml(q.content)}${lvlTag}</div>
            ${tnOpts}
          </div>
        `;
      }).join('')}
    ` : '';

    const dsPartHtml = dsList.length > 0 ? `
      <div style="font-weight:bold;font-size:11.5pt;margin:8px 0 5px;">
        ${tnList.length > 0 ? 'II' : 'I'}. Trắc nghiệm đúng/sai
      </div>
      ${dsList.map((q) => {
        dsCounter++;
        allDsNumbered.push({ num: dsCounter, q });
        const lvlTag = options.showLevelSuffix
          ? ` <strong>(${levelSuffixMap[q.level] || q.level})</strong>`
          : '';
        return `
          <div style="margin-bottom:7px;">
            <div><strong>Câu ${dsCounter}:</strong> ${escapeHtml(q.content)}${lvlTag} &nbsp; <em>(☐ Đúng &nbsp; ☐ Sai)</em></div>
          </div>
        `;
      }).join('')}
    ` : '';

    return `
      <div style="margin-top:12px;margin-bottom:4px;font-weight:bold;text-transform:uppercase;font-size:12pt;">
        ${escapeHtml(blk.unit)}
      </div>
      ${tnPartHtml}
      ${dsPartHtml}
    `;
  }).join('');

  // B. TỰ LUẬN
  const tlHtml = tlQuestions.map((q, idx) => {
    const lvlTag = options.showLevelSuffix
      ? ` <strong>(${levelSuffixMap[q.level] || q.level})</strong>`
      : '';
    const guideHtml = options.showTlGuide
      ? `
        <div style="margin-top:5px;margin-left:10px;">
          <div><strong><em>Gợi ý trả lời:</em></strong></div>
          <div style="white-space:pre-line;margin-top:2px;">${escapeHtml(q.correctAnswer)}</div>
          ${q.explanation ? `<div style="font-style:italic;color:#334155;margin-top:2px;">(${escapeHtml(q.explanation)})</div>` : ''}
        </div>
      `
      : '';

    return `
      <div style="margin-bottom:12px;">
        <div><strong>Câu ${idx + 1}:</strong> <span style="white-space:pre-line;">${escapeHtml(q.content)}</span>${lvlTag}</div>
        ${guideHtml}
      </div>
    `;
  }).join('');

  // Bảng đáp án Trắc nghiệm khách quan (2 cột đôi) & Bảng đáp án Đúng/Sai (nếu có)
  let answerTableHtml = '';
  if (options.showAnswerTable && (allTnNumbered.length > 0 || allDsNumbered.length > 0)) {
    let tnTablePart = '';
    if (allTnNumbered.length > 0) {
      const half = Math.ceil(allTnNumbered.length / 2);
      let rowsHtml = '';
      for (let i = 0; i < half; i++) {
        const left = allTnNumbered[i];
        const right = allTnNumbered[i + half];
        rowsHtml += `
          <tr>
            <td style="text-align:center;font-weight:bold;width:15%;">${left.num}</td>
            <td style="text-align:center;font-weight:bold;width:35%;">${escapeHtml(left.q.correctAnswer)}</td>
            <td style="text-align:center;font-weight:bold;width:15%;">${right ? right.num : '&nbsp;'}</td>
            <td style="text-align:center;font-weight:bold;width:35%;">${right ? escapeHtml(right.q.correctAnswer) : '&nbsp;'}</td>
          </tr>
        `;
      }
      tnTablePart = `
        <div style="text-align:center;font-weight:bold;margin-bottom:6px;text-transform:uppercase;">
          BẢNG ĐÁP ÁN TRẮC NGHIỆM KHÁCH QUAN
        </div>
        <table class="doc-table" style="width:85%;margin:0 auto 14px;">
          <thead>
            <tr>
              <th>Câu</th><th>Đáp án</th><th>Câu</th><th>Đáp án</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      `;
    }

    let dsTablePart = '';
    if (allDsNumbered.length > 0) {
      const halfDs = Math.ceil(allDsNumbered.length / 2);
      let dsRows = '';
      for (let i = 0; i < halfDs; i++) {
        const left = allDsNumbered[i];
        const right = allDsNumbered[i + halfDs];
        const fmtDs = (ans) => (/^s/i.test(String(ans || '').trim()) ? 'Sai (S)' : 'Đúng (Đ)');
        dsRows += `
          <tr>
            <td style="text-align:center;font-weight:bold;width:15%;">${left.num}</td>
            <td style="text-align:center;font-weight:bold;width:35%;">${fmtDs(left.q.correctAnswer)}</td>
            <td style="text-align:center;font-weight:bold;width:15%;">${right ? right.num : '&nbsp;'}</td>
            <td style="text-align:center;font-weight:bold;width:35%;">${right ? fmtDs(right.q.correctAnswer) : '&nbsp;'}</td>
          </tr>
        `;
      }
      dsTablePart = `
        <div style="text-align:center;font-weight:bold;margin-bottom:6px;text-transform:uppercase;">
          BẢNG ĐÁP ÁN TRẮC NGHIỆM ĐÚNG / SAI
        </div>
        <table class="doc-table" style="width:85%;margin:0 auto;">
          <thead>
            <tr><th>Câu</th><th>Đáp án</th><th>Câu</th><th>Đáp án</th></tr>
          </thead>
          <tbody>${dsRows}</tbody>
        </table>
      `;
    }

    answerTableHtml = `<div style="margin-top:20px;">${tnTablePart}${dsTablePart}</div>`;
  }

  // Tự động tính điểm theo số câu hỏi đã chọn
  const tnPt = Number(meta.tnPointPerQ ?? 0.25);
  const dsPt = Number(meta.dsPointPerQ ?? 1.0);
  const tlPt = Number(meta.tlPointPerQ ?? 1.0);
  const tnTotalPts = round2(allTnNumbered.length * tnPt);
  const dsTotalPts = round2(allDsNumbered.length * dsPt);
  const trNghiemTotalPts = round2(tnTotalPts + dsTotalPts);
  const tlTotalPts = round2(tlQuestions.length * tlPt);

  const hasAnyTrg = allTnNumbered.length > 0 || allDsNumbered.length > 0;
  let trgScoreDetail = `${formatScore(trNghiemTotalPts)}đ`;
  if (allTnNumbered.length > 0 && allDsNumbered.length > 0) {
    trgScoreDetail = `${formatScore(trNghiemTotalPts)}đ — TNKQ: ${formatScore(tnTotalPts)}đ, Đúng/Sai: ${formatScore(dsTotalPts)}đ`;
  }

  return `
    <div class="doc-section">
      <!-- BẢNG TIÊU ĐỀ 2 CỘT CHUẨN DE CUONG.DOCX -->
      <table class="doc-table" style="margin-bottom:14px;">
        <tr>
          <td style="width:42%;text-align:center;vertical-align:middle;font-weight:bold;font-size:12pt;padding:10px;">
            ${escapeHtml(meta.schoolName)}
          </td>
          <td style="width:58%;text-align:center;vertical-align:middle;font-weight:bold;font-size:12pt;padding:10px;line-height:1.45;">
            <div style="text-transform:uppercase;">${escapeHtml(meta.guideTitle)}</div>
            <div>NĂM HỌC ${escapeHtml(meta.schoolYear)}</div>
            <div style="text-transform:uppercase;">MÔN: ${escapeHtml(meta.subjectName)} – LỚP ${escapeHtml(meta.grade)}</div>
          </td>
        </tr>
      </table>

      ${hasAnyTrg ? `
        <h3 style="font-size:13pt;font-weight:bold;margin:10px 0 6px;text-transform:uppercase;">
          A. TRẮC NGHIỆM (${escapeHtml(trgScoreDetail)})
        </h3>
        ${lessonsHtml}
      ` : ''}

      ${tlQuestions.length > 0 ? `
        <h3 style="font-size:13pt;font-weight:bold;margin:16px 0 8px;text-transform:uppercase;">
          B. TỰ LUẬN (${escapeHtml(formatScore(tlTotalPts))}đ)
        </h3>
        ${tlHtml}
      ` : ''}

      <!-- NGÀY THÁNG & BẢNG CHỮ KÝ 3 CỘT CHUẨN DE CUONG.DOCX -->
      <div style="text-align:right;font-style:italic;margin-top:18px;margin-bottom:8px;">
        ${escapeHtml(meta.dateLine || 'Phú Quới, ngày 13 tháng 10 năm 2026')}
      </div>
      <table class="doc-table" style="margin-bottom:18px;">
        <tr>
          <td style="width:33.3%;text-align:center;vertical-align:top;padding:10px 6px;">
            <div style="font-weight:bold;">${escapeHtml(meta.signRole1 || 'KT. Hiệu trưởng')}</div>
            <div style="height:54px;"></div>
            <div style="font-weight:bold;">${escapeHtml(meta.signName1 || 'Đồng Thị Bích Nhung')}</div>
          </td>
          <td style="width:33.3%;text-align:center;vertical-align:top;padding:10px 6px;">
            <div style="font-weight:bold;">${escapeHtml(meta.signRole2 || 'Tổ trưởng')}</div>
            <div style="height:54px;"></div>
            <div style="font-weight:bold;">${escapeHtml(meta.signName2 || 'Nguyễn Quốc Anh Thư')}</div>
          </td>
          <td style="width:33.3%;text-align:center;vertical-align:top;padding:10px 6px;">
            <div style="font-weight:bold;">${escapeHtml(meta.signRole3 || 'GV soạn')}</div>
            <div style="height:54px;"></div>
            <div style="font-weight:bold;">${escapeHtml(meta.signName3 || 'Nguyễn Tấn Lộc')}</div>
          </td>
        </tr>
      </table>

      ${answerTableHtml}
    </div>
  `;
}

/**
 * Xuất toàn bộ câu hỏi trong Ngân hàng câu hỏi theo một Yêu cầu cần đạt (hoặc bộ lọc hiện tại) ra file Word (.doc)
 */
export function renderQuestionBankExportHtml({
  schoolName = 'TRƯỜNG THCS VÀ THPT PHÚ QUỚI',
  subjectName = 'Tin học',
  bookSeries = '',
  schoolYear = '',
  grade = '',
  standardObj = null,
  questions = []
}) {
  const levelMap = { NB: 'Biết', TH: 'Hiểu', VD: 'Vận dụng', VDC: 'Vận dụng cao' };
  const levelOrder = { NB: 1, TH: 2, VD: 3, VDC: 4 };
  const sortByLvl = (arr) => [...arr].sort((a, b) => (levelOrder[a.level] || 99) - (levelOrder[b.level] || 99));

  const tnList = sortByLvl(questions.filter((q) => q.type === 'TNKQ'));
  const dsList = sortByLvl(questions.filter((q) => q.type === 'TNDS'));
  const tlList = sortByLvl(questions.filter((q) => q.type === 'TL'));
  const labelsTN = ['A', 'B', 'C', 'D'];
  const labelsDS = ['a', 'b', 'c', 'd'];

  const renderTn = tnList.map((q, idx) => `
    <div style="margin-bottom:10px;">
      <div><strong>Câu ${idx + 1}:</strong> ${escapeHtml(q.content)}</div>
      ${(q.options || []).map((opt, oi) => `<div><strong>${labelsTN[oi]}.</strong> ${escapeHtml(opt)}</div>`).join('')}
      <div><strong>Đáp án:</strong> ${escapeHtml(q.correctAnswer)}</div>
    </div>
  `).join('');

  const renderDs = dsList.map((q, idx) => {
    const isFalse = /^s/i.test(String(q.correctAnswer || '').trim());
    return `
      <div style="margin-bottom:10px;">
        <div><strong>Câu ${idx + 1}:</strong> ${escapeHtml(q.content)}</div>
        <div><strong>Đáp án:</strong> ${isFalse ? 'S' : 'Đ'}</div>
      </div>
    `;
  }).join('');

  const renderTl = tlList.map((q, idx) => `
    <div style="margin-bottom:10px;">
      <div><strong>Câu ${idx + 1}:</strong> <span style="white-space:pre-line;">${escapeHtml(q.content)}</span></div>
      <div><strong>Đáp án:</strong> <span style="white-space:pre-line;">${escapeHtml(q.correctAnswer)}</span></div>
    </div>
  `).join('');

  const metaBoxHtml = standardObj
    ? `
      <div style="border:1px solid #000;padding:8px 12px;margin-bottom:14px;background:#f8fafc;">
        <div><strong>Chủ đề:</strong> ${escapeHtml(standardObj.topic)}</div>
        ${standardObj.lessonTitle ? `<div><strong>Tựa bài học:</strong> ${escapeHtml(standardObj.lessonTitle)}</div>` : ''}
        <div><strong>Đơn vị kiến thức:</strong> ${escapeHtml(standardObj.unit)}</div>
        <div><strong>Yêu cầu cần đạt:</strong> ${escapeHtml(standardObj.requirement)}</div>
        <div style="margin-top:4px;"><strong>Tổng số câu hỏi xuất:</strong> ${questions.length} câu (${tnList.length} TNKQ • ${dsList.length} Đúng/Sai • ${tlList.length} Tự luận)</div>
      </div>
    `
    : `
      <div style="border:1px solid #000;padding:8px 12px;margin-bottom:14px;background:#f8fafc;">
        <div><strong>Phạm vi:</strong> Toàn bộ câu hỏi theo bộ lọc hiện tại — Môn ${escapeHtml(subjectName)} Lớp ${escapeHtml(grade)}</div>
        <div><strong>Tổng số câu hỏi xuất:</strong> ${questions.length} câu (${tnList.length} TNKQ • ${dsList.length} Đúng/Sai • ${tlList.length} Tự luận)</div>
      </div>
    `;

  return `
    <div class="doc-section">
      <table class="doc-table" style="margin-bottom:12px;">
        <tr>
          <td style="width:42%;text-align:center;vertical-align:middle;font-weight:bold;font-size:12pt;padding:8px;">
            ${escapeHtml(schoolName)}
          </td>
          <td style="width:58%;text-align:center;vertical-align:middle;font-weight:bold;font-size:12pt;padding:8px;line-height:1.4;">
            <div>NGÂN HÀNG CÂU HỎI THEO YÊU CẦU CẦN ĐẠT</div>
            <div>MÔN: ${escapeHtml(subjectName.toUpperCase())} – LỚP ${escapeHtml(grade)} ${bookSeries ? `(${escapeHtml(bookSeries)})` : ''}</div>
            <div>NĂM HỌC ${escapeHtml(schoolYear)}</div>
          </td>
        </tr>
      </table>

      ${metaBoxHtml}

      ${tnList.length > 0 ? `
        <h3 style="font-size:12.5pt;font-weight:bold;margin:10px 0 8px;text-transform:uppercase;">
          I. TRẮC NGHIỆM KHÁCH QUAN (${tnList.length} câu)
        </h3>
        ${renderTn}
      ` : ''}

      ${dsList.length > 0 ? `
        <h3 style="font-size:12.5pt;font-weight:bold;margin:14px 0 8px;text-transform:uppercase;">
          II. TRẮC NGHIỆM ĐÚNG / SAI (${dsList.length} câu)
        </h3>
        ${renderDs}
      ` : ''}

      ${tlList.length > 0 ? `
        <h3 style="font-size:12.5pt;font-weight:bold;margin:14px 0 8px;text-transform:uppercase;">
          III. TỰ LUẬN (${tlList.length} câu)
        </h3>
        ${renderTl}
      ` : ''}
    </div>
  `;
}
