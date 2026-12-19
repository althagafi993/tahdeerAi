// ==UserScript==
// @name         أداة تحضير الدروس - منصة مدرستي
// @namespace    https://althagafi993.github.io/tahdeerAi/
// @version      3.0
// @description  الإصدار 3.0: تثبيت الأداة في الطرف الأيمن، شريط خطوات تفاعلي (1–5) مع حركة نقاط داخل الحصة، دعم القوائم المنسدلة المخصصة للمسار والوحدة والدرس، افتراضي غير متزامن، ومزامنة الأسبوع.
// @author       عبد الرحمن الثقفي
// @match        https://*.madrasati.sa/*
// @match        https://madrasati.sa/*
// @homepageURL  https://althagafi993.github.io/tahdeerAi/
// @updateURL    https://althagafi993.github.io/tahdeerAi/tahdeer-ai.user.js
// @downloadURL  https://althagafi993.github.io/tahdeerAi/tahdeer-ai.user.js
// @run-at       document-idle
// @allFrames    true
// @grant        none
// ==/UserScript==

(function () {
  'use strict';

  if (window.__TD_3_0_LOADED__) return;
  window.__TD_3_0_LOADED__ = true;

  const IS_TOP = (window.top === window.self);
  if (!IS_TOP) return;

  // الهوية: أزرق متدرج إلى سماوي متدرج إلى أبيض
  const C_BLUE_DARK  = '#0369a1';
  const C_BLUE_MAIN  = '#0284c7';
  const C_SKY_LIGHT  = '#38bdf8';
  const C_SKY_SOFT   = '#f0f9ff';
  const C_SKY_BDR    = '#bae6fd';
  const C_WHITE      = '#ffffff';
  const C_WARN_MAIN  = '#d97706';
  const C_RED_MAIN   = '#dc2626';
  const C_SLATE_DARK = '#1e293b';

  const ALL_SAUDI_SUBJECTS = [
    "الرياضيات", "الرياضيات 1", "الرياضيات 2", "الرياضيات 3",
    "لغتي", "لغتي الخالدة", "الكفايات اللغوية", "الدراسات الأدبية", "الدراسات البلاغية والنقدية",
    "القرآن الكريم وتفسيره", "الدراسات الإسلامية", "التوحيد", "الفقه", "الحديث",
    "العلوم", "الفيزياء", "الكيمياء", "الأحياء", "علم البيئة", "علوم الأرض والفضاء",
    "الدراسات الاجتماعية", "التاريخ", "الجغرافيا", "التربية الوطنية",
    "اللغة الإنجليزية", "المهارات الرقمية", "تقنية رقمية", "علم البيانات", "الذكاء الاصطناعي",
    "التربية الفنية", "التربية البدنية والدفاع عن النفس", "المهارات الحياتية والأسرية",
    "التفكير الناقد", "المعرفة المالية", "إدارة الأعمال", "المبادئ القانونية", "اللياقة والثقافة الصحية"
  ];

  const WEEK_DAYS = [
    { key: 'الأحد', match: ['الأحد', 'الاحد'], offset: 0 },
    { key: 'الاثنين', match: ['الاثنين', 'الإثنين'], offset: 1 },
    { key: 'الثلاثاء', match: ['الثلاثاء'], offset: 2 },
    { key: 'الأربعاء', match: ['الأربعاء', 'الاربعاء'], offset: 3 },
    { key: 'الخميس', match: ['الخميس'], offset: 4 }
  ];

  const STEP_LABELS = {
    1: 'المسار التعليمي',
    2: 'الوحدة والدرس',
    3: 'افتراضي غير متزامن',
    4: 'الأهداف والاستراتيجيات',
    5: 'الواجب / الحفظ'
  };

  const sleep = (ms) => new Promise(res => setTimeout(res, ms));
  const compactArabic = (str) => String(str || '').replace(/\s+/g, '').replace(/[إأآا]/g, 'ا').replace(/ة/g, 'ه').trim();

  function safeJsonParse(raw, fallback) {
    try {
      if (!raw || typeof raw !== 'string') return fallback;
      const parsed = JSON.parse(raw);
      return (parsed && typeof parsed === 'object') ? parsed : fallback;
    } catch (e) { return fallback; }
  }

  function showToast(msg, type = 'success') {
    let t = document.getElementById('td-toast-banner');
    if (!t) {
      t = document.createElement('div');
      t.id = 'td-toast-banner';
      t.style.cssText = `position:fixed;bottom:22px;left:50%;transform:translateX(-50%);z-index:2147483647;padding:10px 20px;border-radius:99px;font-family:Segoe UI,Tahoma,sans-serif;font-size:13px;font-weight:bold;color:${C_WHITE};box-shadow:0 8px 24px rgba(3,105,161,0.35);direction:rtl;transition:opacity 0.25s ease;pointer-events:none;`;
      (document.body || document.documentElement).appendChild(t);
    }
    t.style.background = type === 'error' ? C_RED_MAIN : (type === 'warn' ? C_WARN_MAIN : `linear-gradient(135deg,${C_BLUE_DARK},${C_BLUE_MAIN})`);
    t.textContent = msg;
    t.style.opacity = '1';
    clearTimeout(t.__hideTimer);
    t.__hideTimer = setTimeout(() => { t.style.opacity = '0'; }, 4200);
  }

  function getDefaultWeekOffsetForNextWorkday() {
    const day = new Date().getDay();
    return (day === 5 || day === 6) ? 1 : 0;
  }

  function formatHijriDate(dateObj) {
    try {
      const formatter = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', {
        year: 'numeric', month: '2-digit', day: '2-digit'
      });
      const parts = formatter.formatToParts(dateObj);
      const y = parts.find(p => p.type === 'year')?.value || '';
      const m = parts.find(p => p.type === 'month')?.value || '';
      const d = parts.find(p => p.type === 'day')?.value || '';
      if (y && m && d) return `${y}/${m}/${d}`;
    } catch (e) {}
    return `${dateObj.getFullYear()}/${String(dateObj.getMonth() + 1).padStart(2, '0')}/${String(dateObj.getDate()).padStart(2, '0')}`;
  }

  function getSundayOfWeekOffset(weekOffset) {
    const now = new Date();
    const sunday = new Date(now);
    sunday.setHours(12, 0, 0, 0);
    sunday.setDate(now.getDate() - now.getDay() + (weekOffset * 7));
    return sunday;
  }

  function getWeekDatesMap(weekOffset) {
    const sunday = getSundayOfWeekOffset(weekOffset);
    const map = {};
    WEEK_DAYS.forEach(d => {
      const target = new Date(sunday);
      target.setDate(sunday.getDate() + d.offset);
      map[d.key] = formatHijriDate(target);
    });
    return map;
  }

  function shortSlotDate(full) {
    const p = String(full || '').split('/');
    if (p.length !== 3) return '';
    return `${parseInt(p[2], 10)}/${parseInt(p[1], 10)}`;
  }

  function getWeekRangeLabel(weekOffset) {
    const dates = getWeekDatesMap(weekOffset);
    return `${dates['الأحد']}  ←  ${dates['الخميس']}`;
  }

  function syncRealWeekDateFromMadrasati() {
    const bodyTxt = document.body ? (document.body.innerText || '') : '';
    const m = bodyTxt.match(/(14\d{2}\/\d{2}\/\d{2})\s*[-–—]\s*(14\d{2}\/\d{2}\/\d{2})/);
    if (m) {
      const [d1, d2] = [m[1], m[2]].sort();
      return { rawStart: d1, rawEnd: d2, label: `${d1}  ←  ${d2}` };
    }
    return null;
  }

  function normalizeDayName(raw) {
    const found = WEEK_DAYS.find(d => d.match.some(m => (raw || '').includes(m)));
    return found ? found.key : 'الأحد';
  }

  function extractPeriodOrder(periodText) {
    const d0 = (periodText || '').match(/\d+/);
    if (d0 && Number(d0[0]) >= 1 && Number(d0[0]) <= 12) return Number(d0[0]);
    const map = [
      { n: 1, k: ['الأولى', 'الاولى'] }, { n: 2, k: ['الثانية'] },
      { n: 3, k: ['الثالثة'] }, { n: 4, k: ['الرابعة'] },
      { n: 5, k: ['الخامسة'] }, { n: 6, k: ['السادسة'] },
      { n: 7, k: ['السابعة'] }, { n: 8, k: ['الثامنة'] }
    ];
    for (const item of map) if (item.k.some(w => (periodText || '').includes(w))) return item.n;
    return 99;
  }

  function getControlLabel(el) {
    if (!el) return '';
    return (el.innerText || el.textContent || el.value || el.getAttribute('title') || el.getAttribute('aria-label') || '')
      .replace(/\s+/g, ' ').trim();
  }

  function isElementVisible(el) {
    if (!el) return false;
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 6 && rect.height > 6;
  }

  function setStageState(key, val) {
    try { if (val === null || val === undefined) sessionStorage.removeItem(key); else sessionStorage.setItem(key, val); } catch (e) {}
    try { if (val === null || val === undefined) localStorage.removeItem(key); else localStorage.setItem(key, val); } catch (e) {}
  }

  function getStageState(key) {
    try { const s = sessionStorage.getItem(key); if (s !== null) return s; } catch (e) {}
    try { const l = localStorage.getItem(key); if (l !== null) return l; } catch (e) {}
    return null;
  }

  function findScheduleIconOrLink() {
    return Array.from(document.querySelectorAll('a, button')).find(el => {
      if (el.closest('#td-app') || !isElementVisible(el)) return false;
      const t = compactArabic(getControlLabel(el));
      return t.includes('الجدولالمدرسي') || t.includes('الجدولالدراسي');
    }) || null;
  }

  function isTimetablePageActive() {
    const bodyTxt = document.body ? (document.body.innerText || '') : '';
    const daysFound = ['الأحد', 'الاحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس'].filter(d => bodyTxt.includes(d)).length;
    return (daysFound >= 3) || location.href.toLowerCase().includes('/teacher/schedule');
  }

  function isTeacherDashboardReady() {
    return Boolean(findScheduleIconOrLink()) || isTimetablePageActive();
  }

  function isLessonPrepStep1() {
    const txt = document.body ? (document.body.innerText || '') : '';
    return txt.includes('المسار التعليمي للحصة') || txt.includes('نمط التعليم') || txt.includes('مصدر الحصة');
  }

  function isLessonPrepStep2() {
    const txt = document.body ? (document.body.innerText || '') : '';
    return txt.includes('الأهداف') && (txt.includes('الاستراتيجيات') || txt.includes('إضافة واجب') || txt.includes('حفظ وإنهاء'));
  }

  function findBtn(keywords, rootDoc = document) {
    const normKeys = keywords.map(compactArabic);
    return Array.from(rootDoc.querySelectorAll('button, a, input[type="submit"], input[type="button"]')).find(el => {
      if (el.closest && el.closest('#td-app')) return false;
      if (!isElementVisible(el)) return false;
      const t = compactArabic(getControlLabel(el));
      return normKeys.some(k => t === k || t.includes(k));
    }) || null;
  }

  function clickRadioByText(keywords) {
    const normKeys = keywords.map(compactArabic);
    const labels = Array.from(document.querySelectorAll('label, div[role="radio"], .card, .form-check')).filter(el => {
      if (el.closest('#td-app') || !isElementVisible(el)) return false;
      const t = compactArabic(el.innerText || el.textContent || '');
      return normKeys.some(k => t.includes(k));
    });
    for (const el of labels) {
      const radio = el.querySelector('input[type="radio"]') || (el.getAttribute('for') ? document.getElementById(el.getAttribute('for')) : null);
      if (radio) {
        if (!radio.checked) {
          radio.click();
          radio.dispatchEvent(new Event('change', { bubbles: true }));
        }
        return true;
      }
      el.click();
      return true;
    }
    return false;
  }

  function realClick(el) {
    if (!el) return;
    el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    el.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    el.click();
  }

  // اختيار ذكي يدعم <select> والقوائم المنسدلة المخصصة (Custom Dropdown / Select2)
  async function smartSelectField(labelKeywords, slot) {
    const subjKey = slot ? compactArabic(slot.subjectName) : '';
    const gradeKey = slot ? compactArabic(slot.gradeName) : '';
    const normLabels = labelKeywords.map(compactArabic);

    // 1. محاولة البحث عبر عنصر <select> تقليدي
    const allSelects = Array.from(document.querySelectorAll('select')).filter(s => !s.closest('#td-app') && isElementVisible(s));
    for (const sel of allSelects) {
      const containerTxt = compactArabic((sel.closest('div, fieldset, form') || sel).innerText || '');
      if (normLabels.some(l => containerTxt.includes(l)) || allSelects.length === 1) {
        const opts = Array.from(sel.options).filter(o => o.value && !compactArabic(o.text).includes('اختر'));
        if (opts.length > 0 && (sel.selectedIndex <= 0 || compactArabic(sel.options[sel.selectedIndex].text).includes('اختر'))) {
          const chosen = opts.find(o => {
            const ot = compactArabic(o.text);
            return subjKey && gradeKey && ot.includes(subjKey.slice(0, 6)) && ot.includes(gradeKey.slice(0, 6));
          }) || opts.find(o => subjKey && compactArabic(o.text).includes(subjKey.slice(0, 6))) || opts[0];
          if (chosen) {
            sel.value = chosen.value;
            sel.dispatchEvent(new Event('change', { bubbles: true }));
            sel.dispatchEvent(new Event('input', { bubbles: true }));
            return true;
          }
        }
      }
    }

    // 2. محاولة البحث عبر قائمة منسدلة مخصصة (Custom Dropdown)
    const triggerCandidates = Array.from(document.querySelectorAll('[role="combobox"], .select2-selection, .dropdown-toggle, button, div[tabindex], span.select2')).filter(el => {
      if (el.closest('#td-app') || !isElementVisible(el)) return false;
      const t = compactArabic(el.innerText || el.textContent || '');
      return t === 'اختر' || t.startsWith('اختر');
    });

    for (const trig of triggerCandidates) {
      const parentTxt = compactArabic((trig.parentElement && trig.parentElement.parentElement ? trig.parentElement.parentElement.innerText : '') || '');
      if (normLabels.length === 0 || normLabels.some(l => parentTxt.includes(l)) || triggerCandidates.length === 1) {
        realClick(trig);
        await sleep(450);

        const options = Array.from(document.querySelectorAll('[role="option"], .select2-results__option, .dropdown-item, li')).filter(el => {
          if (el.closest('#td-app') || !isElementVisible(el)) return false;
          const ot = compactArabic(el.innerText || el.textContent || '');
          return ot.length > 2 && ot !== 'اختر' && !ot.includes('جاريالتحميل');
        });

        if (options.length > 0) {
          const chosen = options.find(o => {
            const ot = compactArabic(o.innerText || o.textContent || '');
            return subjKey && gradeKey && ot.includes(subjKey.slice(0, 6)) && ot.includes(gradeKey.slice(0, 6));
          }) || options.find(o => subjKey && compactArabic(o.innerText || o.textContent || '').includes(subjKey.slice(0, 6))) || options[0];

          if (chosen) {
            realClick(chosen);
            await sleep(400);
            return true;
          }
        }
      }
    }
    return false;
  }

  const LIVE_SLOTS_KEY      = 'td_v3_live_slots';
  const WEEK_OFFSET_KEY     = 'td_v3_week_offset';
  const MANUAL_LOCK_KEY     = 'td_v3_manual_lock';
  const CURRENT_SLOT_ID_KEY = 'td_v3_current_slot_id';
  const AUTO_NAV_KEY        = 'td_v3_did_auto_nav_sched';
  const PREP_BUSY_KEY       = 'td_v3_prep_busy';
  const ADDON_MODE_KEY      = 'td_v3_addon_mode';
  const ACTIVE_STEP_KEY     = 'td_v3_active_step';

  const savedOffsetRaw = getStageState(WEEK_OFFSET_KEY);
  let currentWeekOffset = (savedOffsetRaw !== null) ? Number(savedOffsetRaw) : getDefaultWeekOffsetForNextWorkday();
  let addonMode = getStageState(ADDON_MODE_KEY) || 'homework';
  let activeStep = Number(getStageState(ACTIVE_STEP_KEY) || '0');
  let liveSlots = safeJsonParse(getStageState(LIVE_SLOTS_KEY), []);
  if (!Array.isArray(liveSlots)) liveSlots = [];
  let lastScheduleRenderKey = '';
  let didAutoSyncWeekOnce = false;
  let step1Done = false;
  let step2Done = false;

  function setStepProgress(stepNum) {
    activeStep = stepNum;
    setStageState(ACTIVE_STEP_KEY, String(stepNum));
    renderScheduleDashboard(true);
  }

  function autoOpenSchoolScheduleLink() {
    if (isTimetablePageActive() || isLessonPrepStep1() || isLessonPrepStep2()) return;
    if (getStageState(AUTO_NAV_KEY) === '1') return;
    const schedLink = findScheduleIconOrLink();
    if (schedLink) {
      setStageState(AUTO_NAV_KEY, '1');
      applyUiMode('full');
      showToast('تم فتح «الجدول المدرسي» تلقائياً...');
      schedLink.click();
    }
  }

  function detectLessonPreparedStatus(cell) {
    const html = (cell.innerHTML || '').toLowerCase();
    const txt = (cell.innerText || '').trim();
    return txt.includes('تم إعداد') ||
      txt.includes('تم اعداد') ||
      txt.includes('تم التحضير') ||
      txt.includes('تعديل الدرس') ||
      Boolean(cell.querySelector('.fa-check-circle, .text-success, .border-success, .bg-success')) ||
      html.includes('prepared') ||
      html.includes('fa-check');
  }

  function findLiveCellForSlot(slot) {
    if (!slot) return null;
    const daysKeywords = ['الأحد', 'الاحد', 'الإثنين', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الاربعاء', 'الخميس'];
    for (const tbl of document.querySelectorAll('table')) {
      if (tbl.closest('#td-app')) continue;
      if (daysKeywords.filter(d => (tbl.innerText || '').includes(d)).length < 2) continue;

      const headers = Array.from(tbl.querySelectorAll('thead th, thead td, tr:first-child th, tr:first-child td'))
        .map(h => (h.innerText || '').trim().replace(/\s+/g, ' '));

      for (const tr of tbl.querySelectorAll('tbody tr, tr')) {
        const cells = Array.from(tr.querySelectorAll('th, td'));
        if (cells.length < 2) continue;
        const rowLabel = (cells[0].innerText || '').trim().replace(/\s+/g, ' ');
        const isRowDay = daysKeywords.some(d => rowLabel.includes(d));

        for (let cIdx = 1; cIdx < cells.length; cIdx++) {
          const cell = cells[cIdx];
          const rawTxt = (cell.innerText || '').trim().replace(/\s+/g, ' ');
          if (!rawTxt || rawTxt.length < 3) continue;
          const dName = normalizeDayName(isRowDay ? rowLabel : (headers[cIdx] || ''));
          const pOrder = extractPeriodOrder(isRowDay ? (headers[cIdx] || `الحصة ${cIdx}`) : rowLabel);
          if (dName === slot.dayName && pOrder === slot.periodOrder && rawTxt.includes(slot.subjectName.slice(0, 6))) {
            return cell;
          }
        }
      }
    }
    return null;
  }

  function scrapeLiveScheduleFromMadrasati() {
    if (!isTimetablePageActive()) return [];
    const daysKeywords = ['الأحد', 'الاحد', 'الإثنين', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الاربعاء', 'الخميس'];
    const extracted = [];

    document.querySelectorAll('table').forEach(tbl => {
      if (tbl.closest('#td-app')) return;
      if (daysKeywords.filter(d => (tbl.innerText || '').includes(d)).length < 2) return;

      const headers = Array.from(tbl.querySelectorAll('thead th, thead td, tr:first-child th, tr:first-child td'))
        .map(h => (h.innerText || '').trim().replace(/\s+/g, ' '));

      tbl.querySelectorAll('tbody tr, tr').forEach((tr, rIdx) => {
        if (rIdx === 0 && tr.querySelectorAll('th').length > 1) return;
        const cells = Array.from(tr.querySelectorAll('th, td'));
        if (cells.length < 2) return;
        const rowLabel = (cells[0].innerText || '').trim().replace(/\s+/g, ' ');
        const isRowDay = daysKeywords.some(d => rowLabel.includes(d));

        cells.forEach((cell, cIdx) => {
          if (cIdx === 0) return;
          const rawTxt = (cell.innerText || '').trim().replace(/\s+/g, ' ');
          if (!rawTxt || rawTxt.length < 3 || rawTxt === '-' || rawTxt === 'لا يوجد') return;

          const dayName = normalizeDayName(isRowDay ? rowLabel : (headers[cIdx] || ''));
          const periodNum = isRowDay ? (headers[cIdx] || `الحصة ${cIdx}`) : rowLabel;
          const periodOrder = extractPeriodOrder(periodNum);
          const gMatch = rawTxt.match(/((?:ال)?(?:أول|ثاني|ثالث)\s*(?:ابتدائي|متوسط|ثانوي))\s*[-/\\]?\s*([0-9أ-يA-Za-z]+)/);
          const subj = ALL_SAUDI_SUBJECTS.find(s => rawTxt.includes(s)) || rawTxt.slice(0, 28);
          const lessonPrepared = detectLessonPreparedStatus(cell);

          const slotId = `${dayName}_${periodOrder}_${subj}`.replace(/\s+/g, '_');
          extracted.push({
            id: slotId, dayName, periodNum, periodOrder, subjectName: subj,
            gradeName: gMatch ? gMatch[1].trim() : '—',
            sectionCode: gMatch ? gMatch[2].trim() : '—',
            lessonPrepared
          });
        });
      });
    });

    if (extracted.length > 0) {
      liveSlots = extracted;
      setStageState(LIVE_SLOTS_KEY, JSON.stringify(liveSlots));
      renderScheduleDashboard(false);
    }
    return extracted;
  }

  async function handleLessonPrepFlow() {
    if (getStageState(PREP_BUSY_KEY) !== '1') return;
    const slotId = getStageState(CURRENT_SLOT_ID_KEY);
    const slot = liveSlots.find(s => s.id === slotId) || null;

    if (isLessonPrepStep1() && !step1Done) {
      step1Done = true;
      setStepProgress(1);
      await smartSelectField(['المسار التعليمي', 'مسار الدرس'], slot);
      await sleep(600);

      setStepProgress(2);
      await smartSelectField(['الوحدة', 'الفصل الدراسي'], slot);
      await sleep(450);
      await smartSelectField(['الدرس'], slot);
      await sleep(450);

      setStepProgress(3);
      clickRadioByText(['درس']);
      await sleep(300);
      clickRadioByText(['افتراضي غير متزامن', 'تعلم ذاتي']);
      await sleep(300);
      clickRadioByText(['إنشاء جديد', 'انشاء جديد']);
      await sleep(500);

      const nextBtn = findBtn(['التالي', 'التالى']);
      if (nextBtn) {
        realClick(nextBtn);
        showToast('جاري الانتقال لخطوة الأهداف والاستراتيجيات...');
      }
      return;
    }

    if (isLessonPrepStep2() && !step2Done) {
      step2Done = true;
      setStepProgress(4);

      const checkboxes = Array.from(document.querySelectorAll('input[type="checkbox"]')).filter(cb => !cb.closest('#td-app') && isElementVisible(cb));
      let picked = 0;
      for (const cb of checkboxes) {
        if (!cb.checked && picked < 8) {
          realClick(cb);
          picked++;
          await sleep(110);
        }
      }

      setStepProgress(5);
      if (addonMode === 'homework') {
        const hwBtn = findBtn(['إضافة واجب', 'اضافة واجب']);
        if (hwBtn) {
          realClick(hwBtn);
          showToast('تم فتح «إضافة واجب» — اختر الواجب وحدد التاريخ ثم احفظ', 'warn');
        }
      } else if (addonMode === 'activity') {
        const actBtn = findBtn(['إضافة نشاط', 'اضافة نشاط']);
        if (actBtn) {
          realClick(actBtn);
          showToast('تم فتح «إضافة نشاط» — حدد المدة (5 أيام) ثم احفظ', 'warn');
        }
      } else {
        const finishBtn = findBtn(['حفظ وإنهاء', 'حفظ وانهاء']);
        if (finishBtn) {
          realClick(finishBtn);
          if (slot) {
            slot.lessonPrepared = true;
            setStageState(LIVE_SLOTS_KEY, JSON.stringify(liveSlots));
          }
          showToast('تم إعداد الدرس وحفظه بنجاح ✓');
        }
      }
      setStageState(PREP_BUSY_KEY, null);
      setStepProgress(0);
    }
  }

  function clickMadrasatiWeekArrow(direction) {
    const keywords = direction === 'prev'
      ? ['الأسبوع السابق', 'الاسبوع السابق', 'السابق', 'prev', 'previous']
      : ['الأسبوع التالي', 'الاسبوع التالي', 'التالي', 'next'];
    const iconSelectors = direction === 'prev'
      ? '.fa-chevron-right, .fa-angle-right, .fa-arrow-right, .mdi-chevron-right'
      : '.fa-chevron-left, .fa-angle-left, .fa-arrow-left, .mdi-chevron-left';

    let target = Array.from(document.querySelectorAll('a, button, span[onclick], div[onclick]')).find(el => {
      if (el.closest('#td-app') || !isElementVisible(el)) return false;
      const combined = `${getControlLabel(el)} ${el.getAttribute('aria-label') || ''} ${el.getAttribute('title') || ''}`.toLowerCase();
      return keywords.some(k => combined.includes(k.toLowerCase()));
    });

    if (!target) {
      const iconEl = Array.from(document.querySelectorAll(iconSelectors)).find(el => !el.closest('#td-app') && isElementVisible(el));
      if (iconEl) target = iconEl.closest('a, button') || iconEl;
    }

    if (target) {
      target.click();
      showToast(direction === 'prev' ? 'جاري الانتقال للأسبوع السابق...' : 'جاري الانتقال للأسبوع التالي...');
      setTimeout(() => { scrapeLiveScheduleFromMadrasati(); renderScheduleDashboard(true); }, 1500);
      return true;
    }
    showToast('افتح الجدول المدرسي أولاً للتنقل بين الأسابيع', 'warn');
    return false;
  }

  function autoAlignMadrasatiToTargetWeek() {
    if (didAutoSyncWeekOnce || !isTimetablePageActive()) return;
    const targetDates = getWeekDatesMap(currentWeekOffset);
    const madrasatiDates = syncRealWeekDateFromMadrasati();
    if (madrasatiDates && madrasatiDates.rawStart !== targetDates['الأحد']) {
      didAutoSyncWeekOnce = true;
      if (currentWeekOffset === 1) clickMadrasatiWeekArrow('next');
    } else if (madrasatiDates) {
      didAutoSyncWeekOnce = true;
    }
  }

  function injectResponsiveStyles() {
    if (document.getElementById('td-responsive-styles')) return;
    const style = document.createElement('style');
    style.id = 'td-responsive-styles';
    style.textContent = `
      #td-week-columns-wrap { display:grid !important; grid-template-columns:repeat(5,minmax(0,1fr)) !important; gap:9px !important; width:100% !important; box-sizing:border-box !important; }
      @media (max-width:960px) { #td-week-columns-wrap { grid-template-columns:repeat(3,minmax(0,1fr)) !important; } }
      @media (max-width:680px) { #td-week-columns-wrap { grid-template-columns:repeat(2,minmax(0,1fr)) !important; } }
      @media (max-width:440px) { #td-week-columns-wrap { grid-template-columns:1fr !important; } }
      @keyframes tdPulseDots { 0%, 80%, 100% { opacity: 0.25; transform: scale(0.85); } 40% { opacity: 1; transform: scale(1.15); } }
      .td-dot { display:inline-block; width:6px; height:6px; border-radius:50%; background:${C_BLUE_MAIN}; animation: tdPulseDots 1.2s infinite ease-in-out; }
      .td-dot:nth-child(2) { animation-delay: 0.2s; }
      .td-dot:nth-child(3) { animation-delay: 0.4s; }
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  function buildSlotStepperHtml(isActiveSlot) {
    if (!isActiveSlot || activeStep < 1) return '';
    const pct = Math.min(100, Math.round((activeStep / 5) * 100));
    const label = STEP_LABELS[activeStep] || 'جاري التنفيذ';
    return `
      <div style="margin-top:4px;background:${C_SKY_SOFT};border:1px solid ${C_SKY_BDR};border-radius:8px;padding:6px 8px;">
        <div style="display:flex;justify-content:space-between;align-items:center;font-size:10px;font-weight:bold;color:${C_BLUE_DARK};margin-bottom:4px;">
          <span>الخطوة ${activeStep}/5: ${label}</span>
          <span style="display:inline-flex;gap:3px;align-items:center;"><i class="td-dot"></i><i class="td-dot"></i><i class="td-dot"></i></span>
        </div>
        <div style="width:100%;height:5px;background:${C_WHITE};border-radius:99px;overflow:hidden;">
          <div style="width:${pct}%;height:100%;background:linear-gradient(90deg,${C_SKY_LIGHT},${C_BLUE_DARK});transition:width 0.35s ease;"></div>
        </div>
      </div>`;
  }

  function renderScheduleDashboard(force) {
    const columnsWrap = document.getElementById('td-week-columns-wrap');
    const stats = document.getElementById('td-schedule-stats');
    const rangeLabelEl = document.getElementById('td-period-range-text');
    const topProgEl = document.getElementById('td-top-week-progress');
    if (!columnsWrap || !stats) return;

    const currentActiveId = getStageState(CURRENT_SLOT_ID_KEY);
    const isBusy = getStageState(PREP_BUSY_KEY) === '1';
    const realInfo = syncRealWeekDateFromMadrasati();
    const realWeekRange = realInfo ? realInfo.label : getWeekRangeLabel(currentWeekOffset);
    const renderKey = `${realWeekRange}|${addonMode}|${activeStep}|${isBusy}|${liveSlots.map(s => s.id + s.lessonPrepared).join(',')}`;
    if (!force && renderKey === lastScheduleRenderKey) return;
    lastScheduleRenderKey = renderKey;

    if (rangeLabelEl) rangeLabelEl.textContent = realWeekRange;
    const total = liveSlots.length;
    const done = liveSlots.filter(s => s.lessonPrepared).length;
    const pctDone = total > 0 ? Math.round((done / total) * 100) : 0;
    if (topProgEl) topProgEl.style.width = `${pctDone}%`;

    stats.innerHTML = `<span style="background:${C_WHITE};color:${C_BLUE_DARK};border:1px solid ${C_BLUE_MAIN};padding:3px 9px;border-radius:99px;font-size:11px;font-weight:bold;">الكل: ${total}</span> <span style="background:${C_BLUE_MAIN};color:${C_WHITE};padding:3px 9px;border-radius:99px;font-size:11px;font-weight:bold;">محضّرة: ${done} (${pctDone}%)</span> <span style="background:${C_WHITE};color:${C_BLUE_DARK};border:1px solid ${C_SKY_LIGHT};padding:3px 9px;border-radius:99px;font-size:11px;font-weight:bold;">غير محضّرة: ${total - done}</span>`;

    if (total === 0) {
      columnsWrap.innerHTML = `<div style="grid-column:1/-1;text-align:center;color:${C_BLUE_DARK};padding:24px;border:1.5px dashed ${C_BLUE_MAIN};border-radius:14px;background:${C_SKY_SOFT};">جاري استيراد الجدول المدرسي من منصة مدرستي...</div>`;
      return;
    }

    const datesMap = getWeekDatesMap(currentWeekOffset);
    columnsWrap.innerHTML = WEEK_DAYS.map(dayObj => {
      const daySlots = liveSlots.filter(s => s.dayName === dayObj.key).sort((a, b) => a.periodOrder - b.periodOrder);
      const cardsHtml = daySlots.length === 0 ? `<div style="text-align:center;font-size:11px;color:${C_BLUE_DARK};padding:8px;">لا توجد حصص</div>` : daySlots.map(slot => {
        const isActiveSlot = isBusy && currentActiveId === slot.id;
        return `
        <div style="background:${slot.lessonPrepared ? '#e0f2fe' : C_WHITE};border:2px solid ${slot.lessonPrepared ? C_BLUE_MAIN : C_SKY_BDR};border-radius:11px;padding:8px;display:flex;flex-direction:column;gap:5px;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span style="font-size:10px;font-weight:bold;color:${C_BLUE_DARK};">${slot.periodNum} (${shortSlotDate(datesMap[dayObj.key])})</span>
            <span style="font-size:9.5px;font-weight:bold;color:${slot.lessonPrepared ? C_WHITE : C_BLUE_DARK};background:${slot.lessonPrepared ? C_BLUE_MAIN : C_SKY_SOFT};border:1px solid ${slot.lessonPrepared ? C_BLUE_MAIN : C_SKY_BDR};padding:2px 7px;border-radius:99px;">${slot.lessonPrepared ? 'محضّر ✓' : 'غير محضّر'}</span>
          </div>
          <div style="font-size:13px;font-weight:bold;color:${C_BLUE_DARK};">${slot.subjectName}</div>
          <div style="font-size:10.5px;color:${C_SLATE_DARK};">${slot.gradeName} • فصل ${slot.sectionCode}</div>
          <button data-action="prepare-slot" data-slot-id="${slot.id}" type="button" style="background:linear-gradient(135deg,${slot.lessonPrepared ? C_BLUE_DARK : C_BLUE_MAIN},${slot.lessonPrepared ? C_BLUE_MAIN : C_SKY_LIGHT});color:${C_WHITE};border:none;padding:7px 4px;border-radius:8px;font-size:11px;font-weight:bold;cursor:pointer;">${slot.lessonPrepared ? '✓ تعديل / فتح التحضير' : '📘 إعداد الدرس'}</button>
          ${buildSlotStepperHtml(isActiveSlot)}
        </div>`;
      }).join('');
      return `<div style="background:${C_SKY_SOFT};border:1.5px solid ${C_SKY_BDR};border-radius:12px;padding:7px;display:flex;flex-direction:column;gap:6px;"><div style="background:linear-gradient(135deg,${C_BLUE_DARK},${C_BLUE_MAIN});color:${C_WHITE};border-radius:8px;padding:5px;text-align:center;font-size:12px;font-weight:bold;">${dayObj.key} ${datesMap[dayObj.key]}</div>${cardsHtml}</div>`;
    }).join('');
  }

  function applyUiMode(mode) {
    const app = document.getElementById('td-app');
    const mini = document.getElementById('td-mini-card');
    const full = document.getElementById('td-full-wrap');
    if (!app || !mini || !full) return;
    if (mode === 'minimized') {
      full.style.display = 'none'; mini.style.display = 'flex';
      // مثبتة في الطرف الأيمن أسفل الشاشة لتفادي التعارض مع الأدوات اليسرى
      app.style.inset = 'auto 12px 12px auto';
      app.style.width = 'auto'; app.style.height = 'auto';
      app.style.background = `linear-gradient(135deg,${C_BLUE_DARK},${C_SKY_LIGHT})`; app.style.border = `2px solid ${C_WHITE}`;
    } else {
      mini.style.display = 'none'; full.style.display = 'flex';
      app.style.top = '1dvh'; app.style.left = '1vw'; app.style.right = '1vw'; app.style.bottom = '1dvh';
      app.style.width = '98vw'; app.style.height = '98dvh';
      app.style.background = C_WHITE; app.style.border = `2px solid ${C_BLUE_MAIN}`;
    }
  }

  function buildAppUI() {
    injectResponsiveStyles();
    if (!document.body || document.getElementById('td-app')) return;
    const manualLock = getStageState(MANUAL_LOCK_KEY);
    const startFull = manualLock ? (manualLock === 'full') : isTeacherDashboardReady();

    const app = document.createElement('div');
    app.id = 'td-app';
    app.style.cssText = startFull
      ? `position:fixed;top:1dvh;left:1vw;right:1vw;bottom:1dvh;width:98vw;height:98dvh;z-index:2147483647;border-radius:16px;background:${C_WHITE};border:2px solid ${C_BLUE_MAIN};box-shadow:0 12px 32px rgba(3,105,161,0.32);font-family:Segoe UI,Tahoma,sans-serif;direction:rtl;display:flex;flex-direction:column;overflow:hidden;`
      : `position:fixed;bottom:12px;right:12px;z-index:2147483647;border-radius:14px;background:linear-gradient(135deg,${C_BLUE_DARK},${C_SKY_LIGHT});border:2px solid ${C_WHITE};box-shadow:0 8px 24px rgba(3,105,161,0.32);font-family:Segoe UI,Tahoma,sans-serif;direction:rtl;display:flex;flex-direction:column;overflow:hidden;`;

    app.innerHTML = `
      <div id="td-mini-card" data-action="expand-app" style="display:${startFull ? 'none' : 'flex'};align-items:center;gap:10px;padding:9px 14px;color:${C_WHITE};cursor:pointer;">
        <div><div style="font-weight:bold;font-size:13.5px;">أداة تحضير الدروس 3.0</div><div style="font-size:10.5px;">تصميم: عبد الرحمن الثقفي</div></div>
        <button data-action="expand-app" type="button" style="background:${C_WHITE};color:${C_BLUE_DARK};border:none;padding:6px 12px;border-radius:8px;font-weight:bold;cursor:pointer;">+ فتح</button>
      </div>
      <div id="td-full-wrap" style="display:${startFull ? 'flex' : 'none'};flex-direction:column;width:100%;height:100%;background:${C_WHITE};">
        <div style="background:linear-gradient(135deg,${C_BLUE_DARK},${C_BLUE_MAIN},${C_SKY_LIGHT});color:${C_WHITE};padding:10px 16px;display:flex;justify-content:space-between;align-items:center;">
          <div><div style="font-weight:bold;font-size:15.5px;">أداة تحضير الدروس — 3.0</div><div style="font-size:11px;">تصميم: عبد الرحمن الثقفي</div></div>
          <button data-action="minimize-app" type="button" style="background:${C_WHITE};color:${C_BLUE_DARK};border:none;width:36px;height:36px;border-radius:10px;font-size:20px;font-weight:bold;cursor:pointer;">—</button>
        </div>
        <div style="width:100%;height:4px;background:${C_SKY_SOFT};"><div id="td-top-week-progress" style="width:0%;height:100%;background:linear-gradient(90deg,${C_SKY_LIGHT},${C_BLUE_DARK});transition:width 0.35s ease;"></div></div>
        <div id="td-pane-schedule" style="display:flex;flex-direction:column;gap:8px;padding:9px 12px;overflow-y:auto;flex:1;background:linear-gradient(180deg,${C_SKY_SOFT},${C_WHITE});">
          <div style="display:flex;justify-content:center;align-items:center;gap:14px;background:${C_WHITE};border:1.5px solid ${C_SKY_BDR};border-radius:12px;padding:7px;direction:rtl;">
            <button data-action="nav-prev" title="الأسبوع السابق" type="button" style="background:${C_SKY_SOFT};border:1.5px solid ${C_BLUE_MAIN};color:${C_BLUE_DARK};width:34px;height:34px;border-radius:9px;font-size:17px;font-weight:bold;cursor:pointer;">→</button>
            <div id="td-period-range-text" style="font-weight:bold;font-size:13.5px;color:${C_BLUE_DARK};direction:rtl;">—</div>
            <button data-action="nav-next" title="الأسبوع التالي" type="button" style="background:${C_SKY_SOFT};border:1.5px solid ${C_BLUE_MAIN};color:${C_BLUE_DARK};width:34px;height:34px;border-radius:9px;font-size:17px;font-weight:bold;cursor:pointer;">←</button>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;background:${C_WHITE};border:1px solid ${C_SKY_BDR};border-radius:12px;padding:7px 10px;">
            <div id="td-schedule-stats" style="display:flex;gap:5px;flex-wrap:wrap;"></div>
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <label style="font-size:11.5px;font-weight:bold;color:${C_BLUE_DARK};">المرفق مع الدرس:</label>
              <select id="td-addon-mode" style="padding:4px 8px;border-radius:8px;border:1.5px solid ${C_SKY_BDR};color:${C_BLUE_DARK};font-weight:bold;font-size:11.5px;background:${C_SKY_SOFT};cursor:pointer;">
                <option value="homework" ${addonMode === 'homework' ? 'selected' : ''}>واجب (موصى به)</option>
                <option value="activity" ${addonMode === 'activity' ? 'selected' : ''}>نشاط (5 أيام)</option>
                <option value="none" ${addonMode === 'none' ? 'selected' : ''}>بدون إضافة</option>
              </select>
              <button data-action="sync-schedule" type="button" style="background:linear-gradient(135deg,${C_BLUE_DARK},${C_BLUE_MAIN});color:${C_WHITE};border:none;padding:6px 12px;border-radius:8px;font-weight:bold;font-size:12px;cursor:pointer;">🔄 تحديث الجدول</button>
            </div>
          </div>
          <div id="td-week-columns-wrap"></div>
        </div>
      </div>
    `;
    document.body.appendChild(app);

    const modeSelect = document.getElementById('td-addon-mode');
    if (modeSelect) {
      modeSelect.addEventListener('change', () => {
        addonMode = modeSelect.value;
        setStageState(ADDON_MODE_KEY, addonMode);
        showToast(addonMode === 'homework' ? 'تم اختيار: واجب' : (addonMode === 'activity' ? 'تم اختيار: نشاط' : 'تم اختيار: بدون إضافة'));
      });
    }

    app.addEventListener('click', (e) => {
      const target = e.target.closest('[data-action]');
      if (!target) return;
      const action = target.getAttribute('data-action');
      if (action === 'expand-app') { setStageState(MANUAL_LOCK_KEY, 'full'); applyUiMode('full'); }
      else if (action === 'minimize-app') { setStageState(MANUAL_LOCK_KEY, 'minimized'); applyUiMode('minimized'); }
      else if (action === 'nav-prev') { currentWeekOffset--; setStageState(WEEK_OFFSET_KEY, String(currentWeekOffset)); clickMadrasatiWeekArrow('prev'); }
      else if (action === 'nav-next') { currentWeekOffset++; setStageState(WEEK_OFFSET_KEY, String(currentWeekOffset)); clickMadrasatiWeekArrow('next'); }
      else if (action === 'sync-schedule') {
        const list = scrapeLiveScheduleFromMadrasati();
        showToast(list.length > 0 ? `تم استيراد ${list.length} حصة بنجاح ✓` : 'افتح الجدول المدرسي أولاً', list.length > 0 ? 'success' : 'warn');
      }
      else if (action === 'prepare-slot') {
        const slot = liveSlots.find(s => s.id === target.getAttribute('data-slot-id'));
        if (!slot) return;
        step1Done = false;
        step2Done = false;
        setStageState(CURRENT_SLOT_ID_KEY, slot.id);
        setStageState(PREP_BUSY_KEY, '1');
        setStepProgress(1);

        const liveCell = findLiveCellForSlot(slot);
        if (liveCell) {
          showToast('جاري تحضير الحصة في الخلفية...');
          (liveCell.querySelector('a, button, div[onclick]') || liveCell).click();
          setTimeout(() => {
            const prepBtn = findBtn(['إعداد الدرس', 'اعداد الدرس', 'قم بإعداد الدرس', 'تعديل محتويات الدرس', 'تحضير الدرس']);
            if (prepBtn) prepBtn.click();
          }, 900);
        } else {
          setStageState(PREP_BUSY_KEY, null);
          setStepProgress(0);
          showToast('افتح نفس الأسبوع في منصة مدرستي أولاً', 'warn');
        }
      }
    });

    renderScheduleDashboard(true);
  }

  buildAppUI();
  setInterval(() => {
    try {
      buildAppUI();
      if (isTeacherDashboardReady() && getStageState(MANUAL_LOCK_KEY) !== 'minimized') {
        applyUiMode('full');
      }
      autoOpenSchoolScheduleLink();
      if (isTimetablePageActive()) {
        autoAlignMadrasatiToTargetWeek();
        scrapeLiveScheduleFromMadrasati();
      }
      handleLessonPrepFlow();
    } catch (e) {}
  }, 900);
})();
