// ==UserScript==
// @name         أداة تحضير الدروس - منصة مدرستي
// @namespace    https://althagafi993.github.io/tahdeerAi/
// @version      4.0
// @description  الإصدار 4.0: محرك أتمتة جديد (انتظار حقيقي + تحقق + إعادة محاولة + زر إيقاف) —  تثبيت الأداة في الطرف الأيمن، شريط خطوات تفاعلي (1–5) مع حركة نقاط داخل الحصة، دعم القوائم المنسدلة المخصصة للمسار والوحدة والدرس، افتراضي غير متزامن، ومزامنة الأسبوع.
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

  if (window.__TD_4_0_LOADED__) return;
  window.__TD_4_0_LOADED__ = true;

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


  // ======================================================================
  //  محرك الأتمتة الذكي v4  (استبدل الاختيار القديم بالكامل)
  //  المبادئ: انتظار حقيقي للعناصر • تحقق بعد كل خطوة • إعادة محاولة بطرق مختلفة
  //           • حالة محفوظة تتحمل تحميل الصفحة • زر إيقاف • عدم الضغط مرتين على نفس الخيار
  // ======================================================================

  // ⚙️ إعدادات يمكنك تعديلها بسهولة
  const CFG = {
    strategies: ['التعلم الذاتي', 'التعلم بالاكتشاف', 'العصف الذهني', 'التعلم التعاوني'], // بالأولوية
    strategiesCount: 2,
    tools: ['الكتاب', 'جهاز الحاسب', 'جهاز عرض البيانات'],
    toolsCount: 1,
    // نصوص اختيارية: إذا تركتها فارغة لن تُكتب (تظهر للطالب)
    texts: { intro: '', vocab: '', think: '', closure: '', notes: '' },
    assignmentTitle: 'حل تمارين الدرس',
    assignmentDesc: 'حل تمارين الدرس في الكتاب المدرسي.',
    assignmentDaysAhead: 2,
    maxRunMs: 6 * 60 * 1000
  };

  const HIST_KEY       = 'td_v4_hist';
  const RUN_KEY        = 'td_v4_run';
  const PATHMEM_KEY    = 'td_v4_pathmem';
  const LESSONMODE_KEY = 'td_v4_lessonmode'; // sequential | first | same
  const PREPMAP_KEY    = 'td_v4_prepared';
  let runMsg = '';
  function currentWeekKey() { const r = syncRealWeekDateFromMadrasati(); return r ? r.rawStart : getWeekDatesMap(currentWeekOffset)['الأحد']; }

  let engineBusy = false;
  class AbortRun extends Error {}

  const nrm = (s) => String(s || '')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[إأآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
    .replace(/[\s*:：()（）\[\]\-–—_.…،,؛؟?!]/g, '').toLowerCase();
  const inApp = (el) => !!(el && el.closest && el.closest('#td-app,#td-status,#td-toast-banner'));
  const txt = (el) => (el && (el.innerText || el.textContent)) || '';
  const docOrder = (a, b) => (a === b ? 0 : (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
  const getLessonMode = () => getStageState(LESSONMODE_KEY) || 'sequential';

  function guard() { if (getStageState(PREP_BUSY_KEY) !== '1') throw new AbortRun('stopped'); }
  async function waitFor(fn, timeout = 8000, step = 80) {
    const t0 = Date.now();
    for (;;) {
      guard();
      let v = null;
      try { v = fn(); } catch (e) { v = null; }
      if (v) return v;
      if (Date.now() - t0 >= timeout) return null;
      await sleep(step);
    }
  }

  const getRun = () => safeJsonParse(getStageState(RUN_KEY), null);
  const setRun = (r) => setStageState(RUN_KEY, r ? JSON.stringify(r) : null);
  function patchRun(p) { const r = getRun() || {}; Object.assign(r, p); setRun(r); return r; }
  const getHist = () => safeJsonParse(getStageState(HIST_KEY), {});
  const saveHist = (h) => setStageState(HIST_KEY, JSON.stringify(h));

  function engineSay(msg) {
    try { console.log('[TD]', msg); } catch (e) {}
    runMsg = msg;
    renderRunBanner();
  }
  function hideStatus() { runMsg = ''; renderRunBanner(); }
  function renderRunBanner() {
    const el = document.getElementById('td-run-banner');
    if (!el) return;
    if (getStageState(PREP_BUSY_KEY) !== '1') { el.style.display = 'none'; return; }
    const run = getRun() || {};
    const slot = liveSlots.find(x => x.id === run.slotId);
    const chips = [1, 2, 3, 4, 5].map(n => {
      const st = n < activeStep ? 'done' : (n === activeStep ? 'cur' : 'todo');
      const bg = st === 'todo' ? C_WHITE : (st === 'cur' ? C_BLUE_MAIN : C_BLUE_DARK);
      const fg = st === 'todo' ? C_BLUE_DARK : C_WHITE;
      return `<div style="display:flex;flex-direction:column;align-items:center;gap:3px;flex:1;min-width:0;">
        <div style="width:30px;height:30px;border-radius:50%;background:${bg};color:${fg};border:2px solid ${C_BLUE_MAIN};display:flex;align-items:center;justify-content:center;font-weight:bold;font-size:13px;${st === 'cur' ? 'box-shadow:0 0 0 5px rgba(56,189,248,.35);' : ''}">${st === 'done' ? '✓' : n}</div>
        <div style="font-size:10px;font-weight:bold;color:${C_BLUE_DARK};text-align:center;line-height:1.2;">${STEP_LABELS[n]}</div></div>`;
    }).join('');
    const pct = Math.min(100, Math.round((Math.max(activeStep, 1) / 5) * 100));
    el.style.display = 'block';
    el.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;">
        <div style="font-weight:bold;font-size:14px;color:${C_BLUE_DARK};">⏳ جاري تحضير الحصة تلقائياً${slot ? ' — ' + slot.subjectName + ' (' + slot.gradeName + ' / ' + slot.sectionCode + ')' : ''}</div>
        <button data-action="stop-run" type="button" style="background:${C_RED_MAIN};color:#fff;border:none;border-radius:8px;padding:5px 14px;font-weight:bold;cursor:pointer;">إيقاف</button>
      </div>
      <div style="display:flex;gap:4px;align-items:flex-start;">${chips}</div>
      <div style="width:100%;height:6px;background:${C_WHITE};border-radius:99px;overflow:hidden;margin:9px 0 6px;"><div style="width:${pct}%;height:100%;background:linear-gradient(90deg,${C_SKY_LIGHT},${C_BLUE_DARK});transition:width .35s ease;"></div></div>
      <div style="display:flex;align-items:center;gap:8px;font-size:12px;font-weight:bold;color:${C_BLUE_DARK};"><span style="display:inline-flex;gap:3px;"><i class="td-dot"></i><i class="td-dot"></i><i class="td-dot"></i></span><span>${runMsg || 'جاري العمل…'}</span></div>`;
  }
  function abortRun(msg, type) {
    setStageState(PREP_BUSY_KEY, null);
    setRun(null);
    hideStatus();
    setStepProgress(0);
    if (msg) showToast(msg, type || 'warn');
  }

  // ---------- أحداث ونقرات واقعية ----------
  function setNativeValue(el, v) {
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : (el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype);
    const d = Object.getOwnPropertyDescriptor(proto, 'value');
    if (d && d.set) d.set.call(el, v); else el.value = v;
    ['input', 'change', 'blur'].forEach(t => el.dispatchEvent(new Event(t, { bubbles: true })));
  }
  function hardClick(el) {
    if (!el) return;
    try { el.scrollIntoView({ block: 'center' }); } catch (e) {}
    const o = { bubbles: true, cancelable: true, view: window };
    ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'].forEach(t => {
      const E = (t.startsWith('pointer') && window.PointerEvent) ? PointerEvent : MouseEvent;
      el.dispatchEvent(new E(t, o));
    });
  }

  // ---------- إيجاد العناوين والأزرار ----------
  function findLabelEl(keys, { extra = 12, maxLen = 60 } = {}) {
    const ks = keys.map(nrm);
    let best = null;
    for (const el of document.querySelectorAll('label,legend,span,div,p,strong,b,h1,h2,h3,h4,h5,h6,th,td,a')) {
      if (inApp(el) || el.children.length > 4) continue;
      const t = nrm(txt(el));
      if (!t || t.length > maxLen) continue;
      for (const k of ks) {
        if (t === k || (t.startsWith(k) && t.length <= k.length + extra)) {
          if ((!best || t.length < best.len) && isElementVisible(el)) best = { el, len: t.length };
        }
      }
    }
    return best ? best.el : null;
  }

  function findBtn(keywords, opts = {}) {
    const root = opts.root || document;
    const keys = keywords.map(nrm);
    const all = Array.from(root.querySelectorAll('button, a, input[type="submit"], input[type="button"], [role="button"]'))
      .filter(el => !inApp(el) && isElementVisible(el));
    const lab = (el) => nrm(getControlLabel(el));
    return all.find(el => keys.some(k => lab(el) === k))
      || (opts.exact ? null : all.find(el => keys.some(k => lab(el).includes(k)))) || null;
  }

  function isLessonPrepStep1() {
    const t = txt(document.body);
    return t.includes('المسار التعليمي للحصة') && /مصدر الحصة|نمط التعليم/.test(t) && !!findLabelEl(['المسار التعليمي للحصة'], { extra: 6 });
  }
  function isLessonPrepStep2() {
    const t = txt(document.body);
    return t.includes('استراتيجيات التدريس') && !!findBtn(['حفظ وإنهاء']);
  }
  const BANKS = [
    { k: 'enrichment', title: 'بنك الإثراءات' }, { k: 'homework', title: 'بنك الواجبات' },
    { k: 'activity', title: 'بنك الأنشطة' }, { k: 'test', title: 'بنك الاختبارات' }
  ];
  function currentBank() {
    const t = txt(document.body);
    const b = BANKS.find(x => t.includes(x.title));
    return (b && findBtn(['عودة'], { exact: true })) ? b.k : null;
  }
  const isBankPage = () => !!currentBank();
  const isLessonPrepPage = () => isLessonPrepStep1() || isLessonPrepStep2() || isBankPage();

  function realClick(el) { hardClick(el); }

  // ---------- القوائم المنسدلة (native + مخصصة) ----------
  const DD_SEL = 'select,[role="combobox"],[aria-haspopup="listbox"],.select2-selection,.ng-select,.vs__dropdown-toggle,.p-dropdown,.mat-select,.ant-select,.el-select,.choices,.custom-select,.form-select,.dropdown-toggle';
  const OPT_SEL = '[role="option"],.select2-results__option,.dropdown-item,.ng-option,.vs__dropdown-option,.ant-select-item-option,.el-select-dropdown__item,.p-dropdown-item,.mat-option,.choices__item--choice,.MuiMenuItem-root,.multiselect__option,.select-option,ul[role="listbox"] li';
  const BAD_OPT = /^(اختر|لايوجد|لاتوجد|جاريالتحميل|جاري|loading|nodata|noresults|nooptions)/;

  function ddCandidates(root) {
    root = root || document;
    const base = Array.from(root.querySelectorAll(DD_SEL)).filter(e => !inApp(e) && isElementVisible(e));
    const list = base.filter(e => !base.some(o => o !== e && o.contains(e)));
    root.querySelectorAll('span,div,p,button,a,input').forEach(el => {
      if (inApp(el) || el.children.length || !isElementVisible(el)) return;
      const t = nrm(el.tagName === 'INPUT' ? (el.placeholder || '') : txt(el));
      if (!t || t.length > 14 || !t.startsWith('اختر')) return;
      if (list.some(o => o.contains(el))) return;
      list.push(el);
    });
    return list.sort(docOrder);
  }
  function isEmptyDD(el) {
    if (!el.isConnected) return false;
    if (el.tagName === 'SELECT') {
      const o = el.options[el.selectedIndex];
      return el.selectedIndex <= 0 || !el.value || (o && nrm(o.text).startsWith('اختر'));
    }
    const ph = (el.tagName === 'INPUT') ? nrm(el.placeholder || '') : '';
    const t = nrm(txt(el));
    if (el.tagName === 'INPUT') return !el.value && ph.startsWith('اختر');
    if (t.startsWith('اختر')) return true;
    if (!t && (el.getAttribute('role') === 'combobox' || el.querySelector('input[placeholder]'))) return true;
    return false;
  }
  function captionOf(el) {
    // أقرب غلاف للحقل فيه نص إضافي (العنوان) — لا نتجاوزه إلى النموذج كاملاً
    const own = nrm(txt(el));
    let node = el;
    for (let i = 0; i < 5; i++) {
      const p = node.parentElement;
      if (!p || p === document.body) break;
      const t = txt(p).replace(/\s+/g, ' ').trim();
      const extra = nrm(t).replace(own, '');
      if (extra.length >= 2 && t.length < 220) return t;
      node = p;
    }
    return '';
  }

  function snapshot() {
    return new Set(Array.from(document.querySelectorAll('li,div,span,a,p,option,button')).filter(e => !inApp(e) && isElementVisible(e)));
  }
  function collectOptions(before, ctrl) {
    const seen = new Set();
    const out = [];
    document.querySelectorAll(OPT_SEL).forEach(e => {
      if (inApp(e) || e === ctrl || e.contains(ctrl) || !isElementVisible(e) || e.children.length > 5) return;
      const t = nrm(txt(e));
      if (!t || BAD_OPT.test(t) || seen.has(t)) return;
      seen.add(t); out.push({ el: e, text: txt(e).replace(/\s+/g, ' ').trim() });
    });
    if (out.length) return out;
    document.querySelectorAll('li,div,span,a,p,button,option').forEach(e => {
      if (inApp(e) || e === ctrl || e.contains(ctrl) || before.has(e) || e.children.length || !isElementVisible(e)) return;
      const t = nrm(txt(e));
      if (!t || t.length > 200 || BAD_OPT.test(t) || seen.has(t)) return;
      seen.add(t); out.push({ el: e, text: txt(e).replace(/\s+/g, ' ').trim() });
    });
    return out;
  }
  function openCtrl(ctrl, attempt) {
    const inner = ctrl.querySelector && ctrl.querySelector('input');
    if (attempt === 0) { hardClick(ctrl); return; }
    if (attempt === 1) {
      const t = inner || ctrl;
      try { t.focus(); } catch (e) {}
      ['keydown', 'keyup'].forEach(ty => t.dispatchEvent(new KeyboardEvent(ty, { key: 'ArrowDown', code: 'ArrowDown', keyCode: 40, bubbles: true })));
      if (inner) hardClick(inner);
      return;
    }
    if (attempt === 2) {
      const chev = ctrl.querySelector && ctrl.querySelector('svg,i,[class*="arrow"],[class*="chevron"],[class*="caret"]');
      hardClick(chev || ctrl.lastElementChild || ctrl);
      return;
    }
    hardClick(ctrl.parentElement || ctrl);
  }
  function closeDropdown() {
    ['keydown', 'keyup'].forEach(ty => (document.activeElement || document.body).dispatchEvent(new KeyboardEvent(ty, { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true })));
  }

  // يفتح القائمة ويختار عبر chooser(options) ← يعيد {text, options}
  async function openAndPick(ctrl, chooser) {
    if (ctrl.tagName === 'SELECT') {
      const options = Array.from(ctrl.options).filter(o => o.value && !nrm(o.text).startsWith('اختر')).map(o => ({ el: o, text: o.text.trim() }));
      if (!options.length) return { text: null, options };
      const ch = chooser(options);
      if (!ch) return { text: null, options };
      setNativeValue(ctrl, ch.el.value);
      await sleep(300);
      return { text: ch.text, options };
    }
    let lastOpts = [];
    for (let attempt = 0; attempt < 4; attempt++) {
      guard();
      const before = snapshot();
      openCtrl(ctrl, attempt);
      await sleep(200);
      let opts = await waitFor(() => { const o = collectOptions(before, ctrl); return o.length ? o : null; }, 3500);
      if (opts) { await sleep(150); const again = collectOptions(before, ctrl); if (again.length) opts = again; }
      if (!opts) { closeDropdown(); await sleep(250); continue; }
      lastOpts = opts;
      const ch = chooser(opts);
      if (!ch) { closeDropdown(); return { text: null, options: opts }; }
      hardClick(ch.el);
      await sleep(250);
      if (!ctrl.isConnected || !isEmptyDD(ctrl)) return { text: ch.text, options: opts };
      closeDropdown();
      await sleep(250);
    }
    return { text: null, options: lastOpts };
  }

  // ---------- أزرار الاختيار (Radio) ----------
  function radioItems() {
    const out = [];
    document.querySelectorAll('input[type="radio"],[role="radio"]').forEach(r => {
      if (inApp(r)) return;
      let node = r;
      for (let i = 0; i < 6; i++) {
        const p = node.parentElement;
        if (!p || p.querySelectorAll('input[type="radio"],[role="radio"]').length > 1) break;
        node = p;
      }
      if (!isElementVisible(node)) return;
      out.push({ r, node, text: nrm(txt(node)) });
    });
    return out;
  }
  const isRadioChecked = (it) => it.r.checked === true || it.r.getAttribute('aria-checked') === 'true' || /(^|\s)(active|selected|checked|is-checked)(\s|$)/.test(String(it.node.className || ''));
  async function setRadio(test) {
    const it = radioItems().find(i => test(i.text));
    if (!it) return false;
    if (isRadioChecked(it)) return true;
    const tries = [() => hardClick(it.r), () => hardClick(it.node), () => { it.r.checked = true; ['input', 'change'].forEach(t => it.r.dispatchEvent(new Event(t, { bubbles: true }))); }];
    for (const t of tries) {
      t(); await sleep(150);
      const cur = radioItems().find(i => i.r === it.r) || radioItems().find(i => test(i.text));
      if (cur && isRadioChecked(cur)) return true;
    }
    return false;
  }

  // ---------- مربعات الاختيار (Checkbox) مقسمة حسب العنوان ----------
  const HEADS = {
    obj: ['الأهداف'], content: ['قم بتحديد المحتوى', 'المحتوى الرقمي'], strat: ['استراتيجيات التدريس'],
    tools: ['الوسائل التعليمية'], think: ['مهارات التفكير'], closure: ['إغلاق الدرس'], intro: ['التهيئة'],
    vocab: ['مفردات الدرس'], notes: ['تعليمات المعلم'], assign: ['تكليفات الحصة']
  };
  function getHeads() {
    const hs = [];
    for (const [k, keys] of Object.entries(HEADS)) {
      const el = findLabelEl(keys, { extra: 70, maxLen: 110 });
      if (el) hs.push({ key: k, el });
    }
    return hs;
  }
  function sectionOf(node, heads) {
    for (let a = node.parentElement; a && a !== document.body; a = a.parentElement) {
      const hs = heads.filter(h => a.contains(h.el));
      if (hs.length === 1) return hs[0].key;
      if (hs.length > 1) {
        const prec = hs.filter(h => h.el.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING);
        return prec.length ? prec[prec.length - 1].key : hs[0].key;
      }
    }
    return null;
  }
  function checkItems() {
    const out = [];
    document.querySelectorAll('input[type="checkbox"],[role="checkbox"]').forEach(c => {
      if (inApp(c)) return;
      let node = c;
      for (let i = 0; i < 6; i++) {
        const p = node.parentElement;
        if (!p || p.querySelectorAll('input[type="checkbox"],[role="checkbox"]').length > 1) break;
        node = p;
      }
      if (!isElementVisible(node)) return;
      out.push({ c, node, text: nrm(txt(node)), raw: txt(node).trim() });
    });
    return out;
  }
  const isCbChecked = (it) => it.c.checked === true || it.c.getAttribute('aria-checked') === 'true';
  function secItems(section) {
    const heads = getHeads();
    return checkItems().filter(i => sectionOf(i.node, heads) === section);
  }
  async function setCheck(it) {
    if (isCbChecked(it)) return true;
    for (const t of [() => hardClick(it.c), () => hardClick(it.node)]) {
      t(); await sleep(140);
      const cur = checkItems().find(x => x.c === it.c) || checkItems().find(x => x.text === it.text);
      if (cur && isCbChecked(cur)) return true;
    }
    return false;
  }
  async function pickCheckboxes(section, prefs, count) {
    let need = count - secItems(section).filter(isCbChecked).length;
    for (const p of prefs) {
      if (need <= 0) break;
      const k = nrm(p);
      const cur = secItems(section).find(i => i.text.includes(k) && !isCbChecked(i));
      if (cur && await setCheck(cur)) need--;
    }
    if (need > 0) {
      for (const cur of secItems(section)) {
        if (need <= 0) break;
        if (!isCbChecked(cur) && cur.text !== 'اخري' && await setCheck(cur)) need--;
      }
    }
    return need <= 0;
  }

  function areaFor(key, heads) {
    const h = heads.find(x => x.key === key);
    if (!h) return null;
    for (let a = h.el.parentElement; a && a !== document.body; a = a.parentElement) {
      const others = heads.filter(x => x.key !== key && a.contains(x.el));
      if (others.length) return null;
      const ta = Array.from(a.querySelectorAll('textarea,[contenteditable="true"]')).filter(e => !inApp(e) && isElementVisible(e));
      if (ta.length) return ta[0];
    }
    return null;
  }

  // ---------- أخطاء التحقق والنوافذ ----------
  function visibleErrors() {
    const out = new Set();
    document.querySelectorAll('[class*="error"],[class*="invalid"],[class*="danger"],[role="alert"]').forEach(e => {
      if (inApp(e) || !isElementVisible(e) || e.children.length > 3) return;
      const t = txt(e).replace(/\s+/g, ' ').trim();
      if (t.length > 3 && t.length < 160 && /لا يمكن|مطلوب|إلزامي|الزامي|يجب|يتعين|خطأ/.test(t)) out.add(t);
    });
    document.querySelectorAll('span,div,p,small').forEach(e => {
      if (inApp(e) || e.children.length || !isElementVisible(e)) return;
      const t = txt(e).replace(/\s+/g, ' ').trim();
      if (t.length < 160 && /^لا يمكن ترك/.test(t)) out.add(t);
    });
    return Array.from(out);
  }
  const MODAL_SEL = '[role="dialog"],[aria-modal="true"],dialog[open],.modal.show,.modal.in,.swal2-popup,.ant-modal-content,.el-dialog,.p-dialog,.mat-dialog-container,.MuiDialog-paper,.modal-dialog,[class*="modal-content"]';
  function findTopModal() {
    const c = Array.from(document.querySelectorAll(MODAL_SEL)).filter(e => !inApp(e) && isElementVisible(e) && e.querySelector('input,textarea,select,button'));
    const outer = c.filter(e => !c.some(o => o !== e && o.contains(e)));
    return outer[outer.length - 1] || null;
  }

  // ---------- اختيار المسار / الوحدة / الدرس ----------
  const ORD = { 'اول': ['اول'], 'ثاني': ['ثاني'], 'ثالث': ['ثالث'] };
  function scorePath(opts, slot) {
    const g = nrm(slot ? slot.gradeName : '');
    const sName = slot ? slot.subjectName : '';
    const subj = nrm(sName).replace(/^ال/, '');
    const memAll = safeJsonParse(getStageState(PATHMEM_KEY), {});
    const mem = memAll[nrm(`${sName}${slot ? slot.gradeName : ''}`)];
    const sd = (sName.match(/\d+/) || [])[0];
    let best = null;
    for (const o of opts) {
      const t = nrm(o.text);
      let sc = 0;
      if (subj && t.includes(subj)) sc += 8;
      else sName.split(/\s+/).map(nrm).filter(w => w.length > 2).forEach(w => { if (t.includes(w.replace(/^ال/, ''))) sc += 3; });
      if (sd) { const ds = o.text.match(/\d+/g) || []; if (ds.length && !ds.includes(sd)) sc -= 4; }
      if (/ثانوي/.test(g) && /ثانوي/.test(t)) sc += 3;
      if (/متوسط/.test(g) && /متوسط/.test(t)) sc += 3;
      if (/ابتدائ/.test(g) && /ابتدائ/.test(t)) sc += 3;
      for (const [k, forms] of Object.entries(ORD)) if (g.includes(k) && forms.some(f => t.includes(f))) sc += 4;
      if (mem && t === mem) sc += 5;
      if (!best || sc > best.sc) best = { o, sc };
    }
    return best;
  }
  function chooseFor(kind, opts, slot, ctx) {
    if (kind === 'path') {
      const b = scorePath(opts, slot);
      ctx.pathKey = nrm(b.o.text);
      ctx.pathWeak = b.sc < 8 && opts.length > 1;
      return b.o;
    }
    const hist = (getHist()[ctx.pathKey]) || { units: {}, unitDone: [] };
    const mode = getLessonMode();
    if (kind === 'unit') {
      if (mode === 'first') return opts[0];
      const done = new Set(hist.unitDone || []);
      const notDone = opts.filter(o => !done.has(nrm(o.text)));
      const last = hist.lastUnit ? nrm(hist.lastUnit) : '';
      return notDone.find(o => nrm(o.text) === last) || notDone[0] || opts[0];
    }
    if (kind === 'lesson') {
      if (mode === 'first') return opts[0];
      const used = (hist.units && hist.units[nrm(ctx.unit || '')]) || [];
      if (mode === 'same' && hist.lastLesson) {
        const same = opts.find(o => nrm(o.text) === nrm(hist.lastLesson));
        if (same) return same;
      }
      return opts.find(o => !used.includes(nrm(o.text))) || opts[0];
    }
    return opts[0];
  }
  const kindOfCaption = (cap, idx) => {
    const c = nrm(cap);
    if (c.includes('مسار')) return 'path';
    if (c.includes('وحده')) return 'unit';
    if (c.includes('درس')) return 'lesson';
    if (c.includes('فصل')) return 'term';
    return ['path', 'unit', 'lesson'][idx] || 'other';
  };

  // ======================================================================
  //  الخطوة الأولى: المسار + الوحدة + الدرس + نمط التعليم + مصدر الحصة + التالي
  // ======================================================================
  async function runStep1(run) {
    const attempts = (run.step1Attempts || 0) + 1;
    run = patchRun({ step1Attempts: attempts });
    if (attempts > 5) { abortRun('تعذّر إكمال الخطوة الأولى (المسار/الوحدة/الدرس). أكملها يدوياً أو أرسل لي لقطة للمشكلة.', 'error'); return; }
    const slot = liveSlots.find(s => s.id === run.slotId) || null;
    const ctx = run.ctx || {};
    setStepProgress(1);
    engineSay('بانتظار تحميل نموذج إعداد الدرس…');
    await waitFor(() => ddCandidates().length || radioItems().length, 12000);
    await sleep(250);

    let idx = 0, fails = 0;
    for (let n = 0; n < 12; n++) {
      guard();
      let empties = ddCandidates().filter(isEmptyDD);
      if (!empties.length) { await sleep(800); empties = ddCandidates().filter(isEmptyDD); if (!empties.length) break; }
      const d = empties[0];
      const kind = kindOfCaption(captionOf(d), idx);
      if (kind === 'unit' || kind === 'lesson') setStepProgress(2);
      engineSay(kind === 'path' ? 'اختيار المسار التعليمي…' : kind === 'unit' ? 'اختيار الوحدة…' : kind === 'lesson' ? 'اختيار الدرس…' : 'اختيار قائمة…');
      const res = await openAndPick(d, (opts) => chooseFor(kind, opts, slot, ctx));
      idx++;
      if (!res.text) { if (++fails >= 3) break; continue; }
      ctx[kind] = res.text;
      if (kind === 'lesson') ctx.lessonOpts = res.options.map(o => nrm(o.text));
      if (kind === 'path') {
        const mem = safeJsonParse(getStageState(PATHMEM_KEY), {});
        mem[nrm(`${slot ? slot.subjectName : ''}${slot ? slot.gradeName : ''}`)] = nrm(res.text);
        setStageState(PATHMEM_KEY, JSON.stringify(mem));
        if (ctx.pathWeak) showToast('تنبيه: اختيار المسار غير مؤكد 100% — راجعه', 'warn');
      }
      await sleep(350);
    }

    setStepProgress(3);
    engineSay('ضبط نوع الحصة ونمط التعليم ومصدر الحصة…');
    const okType = await setRadio(t => t === 'درس');
    const okMode = await setRadio(t => t.includes('غيرمتزامن'));
    const okSrc = await setRadio(t => t.includes('انشاءجديد'));
    await sleep(300);
    // تحقق نهائي: لا قوائم فارغة
    const leftEmpty = ddCandidates().filter(isEmptyDD).length;
    if (leftEmpty || !okMode) {
      engineSay(`محاولة إصلاح (${attempts}/5): ${leftEmpty ? 'قائمة فارغة' : ''} ${okMode ? '' : 'نمط التعليم'}`);
      patchRun({ ctx });
      return; // التيك القادم يعيد المحاولة (idempotent)
    }
    patchRun({ ctx });
    const next = findBtn(['التالي', 'التالى'], { exact: true }) || findBtn(['التالي']);
    if (!next) { engineSay('لم أجد زر «التالي»'); return; }
    engineSay('الانتقال إلى الأهداف والمحتوى…');
    hardClick(next);
    const moved = await waitFor(() => isLessonPrepStep2(), 15000);
    if (moved) patchRun({ step1Attempts: 0, sawStep2: true });
  }

  // ======================================================================
  //  الخطوة الثانية: أهداف + محتوى + استراتيجيات + وسائل + تكليف + حفظ وإنهاء
  // ======================================================================
  const ASSIGN_BTN = {
    homework: ['إضافة واجب', 'اضافة واجب'], enrichment: ['إضافة إثراء', 'اضافة اثراء'],
    test: ['إضافة اختبار', 'اضافة اختبار'], activity: ['إضافة نشاط', 'اضافة نشاط']
  };
  function assignOrder() {
    const m = {
      homework: ['homework', 'enrichment', 'test', 'activity'], activity: ['activity', 'homework', 'enrichment', 'test'],
      enrichment: ['enrichment', 'homework', 'test', 'activity'], none: ['homework', 'enrichment', 'test', 'activity']
    };
    return m[addonMode] || m.homework;
  }

  async function ensureContent(run) {
    const heads = getHeads();
    const h = heads.find(x => x.key === 'content');
    if (!h) return;
    const cbs = secItems('content');
    if (cbs.length && !cbs.some(isCbChecked)) await setCheck(cbs[0]);
    const hasViewer = Array.from(document.querySelectorAll('iframe,canvas,embed,object,[class*="viewer"],[class*="flip"],[class*="reader"]'))
      .some(e => !inApp(e) && isElementVisible(e) && sectionOf(e, heads) === 'content');
    if (hasViewer || run.contentClicked) return;
    const tile = Array.from(document.querySelectorAll('div,span,label,button,a,li')).find(e =>
      !inApp(e) && isElementVisible(e) && e.children.length <= 2 && nrm(txt(e)) === 'الدرس' && (h.el.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING));
    if (tile) { hardClick(tile); patchRun({ contentClicked: true }); await sleep(900); }
  }

  async function pickDateWidget(inp, daysAhead) {
    hardClick(inp);
    await sleep(450);
    const cells = Array.from(document.querySelectorAll('[class*="day"],td[role="gridcell"],button[role="gridcell"],.datepicker td,.flatpickr-day'))
      .filter(e => !inApp(e) && isElementVisible(e) && /^\d{1,2}$/.test(txt(e).trim()) && !/disabled|outside|other|old|new/.test(String(e.className)));
    if (!cells.length) { closeDropdown(); return false; }
    let i = cells.findIndex(e => /today|current|now/.test(String(e.className)));
    const target = cells[Math.min(cells.length - 1, (i >= 0 ? i : 0) + daysAhead)];
    hardClick(target);
    await sleep(350);
    return true;
  }

  async function fillModal(modal, run) {
    engineSay('تعبئة نافذة الإضافة تلقائياً…');
    await sleep(500);
    const M = () => (modal.isConnected ? modal : (findTopModal() || modal));
    const d = new Date(); d.setDate(d.getDate() + CFG.assignmentDaysAhead);
    const p2 = (n) => String(n).padStart(2, '0');
    const iso = `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
    const title = CFG.assignmentTitle + ((run.ctx && run.ctx.lesson) ? ` — ${run.ctx.lesson}` : '');

    for (let i = 0; i < 4; i++) {
      const e = ddCandidates(M()).filter(isEmptyDD)[0];
      if (!e) break;
      const r = await openAndPick(e, o => o[0]);
      if (!r.text) break;
      await sleep(400);
    }
    for (const inp of Array.from(M().querySelectorAll('input'))) {
      const ty = (inp.type || 'text').toLowerCase();
      if (['hidden', 'checkbox', 'radio', 'button', 'submit', 'file', 'search', 'url', 'password', 'email'].includes(ty)) continue;
      if (inp.disabled || inp.value || !isElementVisible(inp)) continue;
      const ph = nrm(inp.placeholder || '');
      if (ty === 'date') setNativeValue(inp, iso);
      else if (ty === 'datetime-local') setNativeValue(inp, iso + 'T12:00');
      else if (ty === 'time') setNativeValue(inp, '12:00');
      else if (ty === 'number') { const mn = Number(inp.min || 1), mx = Number(inp.max || 10); setNativeValue(inp, String(Math.min(Math.max(10, mn), mx))); }
      else if (inp.readOnly || /تاريخ|date|yyyy|هجري/.test(ph)) await pickDateWidget(inp, CFG.assignmentDaysAhead);
      else setNativeValue(inp, title);
    }
    for (const ta of Array.from(M().querySelectorAll('textarea'))) {
      if (!ta.disabled && !ta.value && isElementVisible(ta)) setNativeValue(ta, CFG.assignmentDesc);
    }
    const seenNames = new Set();
    for (const r of Array.from(M().querySelectorAll('input[type="radio"]'))) {
      const nm = r.name || ('_' + Math.random());
      if (seenNames.has(nm)) continue;
      seenNames.add(nm);
      const grp = r.name ? Array.from(M().querySelectorAll(`input[type="radio"]`)).filter(x => x.name === r.name) : [r];
      if (!grp.some(x => x.checked)) hardClick(grp[0]);
    }
    await sleep(300);
    const btns = Array.from(M().querySelectorAll('button,a,input[type="submit"],[role="button"]')).filter(b => isElementVisible(b));
    const pri = ['حفظ', 'اضافه', 'تاكيد', 'موافق', 'ارسال', 'انشاء', 'تم'];
    let submit = null;
    for (const k of pri) { submit = btns.find(b => { const t = nrm(getControlLabel(b)); return t.includes(k) && !/الغاء|اغلاق|رجوع/.test(t); }); if (submit) break; }
    if (!submit) return await waitManualModal();
    hardClick(submit);
    const closed = await waitFor(() => !findTopModal(), 7000);
    if (closed) return true;
    return await waitManualModal();
  }
  async function waitManualModal() {
    showToast('أكمل نافذة الإضافة يدوياً واحفظها — سأتابع تلقائياً بعد إغلاقها', 'warn');
    engineSay('بانتظارك لإكمال نافذة الإضافة (حتى 90 ثانية)…');
    return !!(await waitFor(() => !findTopModal(), 90000));
  }

  async function doAssignment(run) {
    if (run.assignDone) return true;
    if (addonMode === 'none' && !run.forceAssign) return true;
    setStepProgress(5);
    for (const type of assignOrder()) {
      run = getRun() || run;
      if ((run.tried || []).includes(type)) continue;
      const btn = findBtn(ASSIGN_BTN[type]);
      patchRun({ tried: (run.tried || []).concat([type]) });
      if (!btn) continue;
      engineSay(`إضافة تكليف (${type})…`);
      hardClick(btn);
      const res = await waitFor(() => { const m = findTopModal(); if (m) return { modal: m }; if (isBankPage()) return { bank: true }; return null; }, 5000);
      if (res && res.modal) {
        if (await fillModal(res.modal, getRun() || run)) { patchRun({ assignDone: true, assignType: type }); return true; }
      } else if (res && res.bank) {
        return false; // سيتولاها runActivityBank
      }
    }
    return false;
  }

  async function confirmIfAsked() {
    const m = await waitFor(() => { const x = findTopModal(); return x && findBtn(['نعم', 'تأكيد', 'موافق', 'حفظ', 'متابعة'], { root: x }) ? x : null; }, 2000);
    if (m) { const b = findBtn(['نعم', 'تأكيد', 'موافق', 'حفظ', 'متابعة'], { root: m }); hardClick(b); await sleep(500); }
  }

  async function runStep2(run) {
    const attempts = (run.step2Attempts || 0) + 1;
    run = patchRun({ step2Attempts: attempts, sawStep2: true });
    if (attempts > 8) { abortRun('تعذّر إكمال صفحة الأهداف والمحتوى. تحقق من الحقول الحمراء ثم اضغط «حفظ وإنهاء» يدوياً.', 'error'); return; }
    setStepProgress(4);
    engineSay('تحميل صفحة الأهداف والمحتوى…');
    await waitFor(() => checkItems().length > 0, 15000);
    await sleep(300);

    engineSay('تحديد الأهداف…');
    const nObj = secItems('obj').length;
    for (let k = 0; k < nObj; k++) { const it = secItems('obj')[k]; if (it) await setCheck(it); }
    await ensureContent(run);
    engineSay('اختيار الاستراتيجيات والوسائل…');
    await pickCheckboxes('strat', CFG.strategies, CFG.strategiesCount);
    await pickCheckboxes('tools', CFG.tools, CFG.toolsCount);
    const heads = getHeads();
    for (const key of ['intro', 'vocab', 'think', 'closure', 'notes']) {
      const val = CFG.texts[key];
      if (!val) continue;
      const area = areaFor(key, heads);
      if (area && !(area.value || area.textContent)) setNativeValue(area, val);
    }

    const okAssign = await doAssignment(getRun() || run);
    if (isBankPage() || !isLessonPrepStep2()) return;
    if (!okAssign && !((getRun() || {}).assignDone) && !(addonMode === 'none' && !(getRun() || {}).forceAssign)) {
      engineSay('لم أستطع إضافة تكليف تلقائياً — سأحاول الحفظ على كل حال');
    }

    setStepProgress(5);
    engineSay('حفظ وإنهاء الدرس…');
    const save = findBtn(['حفظ وإنهاء', 'حفظ وانهاء']);
    if (!save) { engineSay('لم أجد زر «حفظ وإنهاء»'); return; }
    hardClick(save);
    await sleep(600);
    await confirmIfAsked();
    const ok = await waitFor(() => !isLessonPrepStep2() || /تم (حفظ|الحفظ|إعداد|اعداد|إنهاء)/.test(Array.from(document.querySelectorAll('[class*="toast"],[role="alert"],.swal2-popup,[class*="notif"]')).map(txt).join(' ')), 15000);
    if (ok) { finishSuccess(getRun() || run); return; }
    const errs = visibleErrors();
    engineSay('فشل الحفظ: ' + (errs[0] || 'تحقق من الحقول المطلوبة'));
    patchRun({ forceAssign: true, assignDone: false, tried: [] });
  }

  const bankPickBtn = () => Array.from(document.querySelectorAll('button,a,[role="button"]')).find(b => {
    if (inApp(b) || !isElementVisible(b)) return false;
    const t = nrm(txt(b));
    return /^(اختر|اختيار|استخدام|تحديد|ربط)/.test(t) && t.length > 4 && !t.startsWith('استعراض');
  });
  const bankEmpty = () => /لا ?يوجد|لا ?توجد/.test(txt(document.body));
  async function runBankPage(run) {
    const kind = currentBank();
    setStepProgress(5);
    engineSay(kind === 'enrichment' ? 'بنك الإثراءات: اختيار أول إثراء…' : 'بنك التكليفات: البحث عن عنصر جاهز…');
    let btn = await waitFor(() => bankPickBtn() || (bankEmpty() ? 'empty' : null), 8000, 150);
    if (!btn || btn === 'empty') {
      const s2 = findBtn(['بحث'], { exact: true });
      if (btn !== 'empty' && s2) { hardClick(s2); btn = await waitFor(() => bankPickBtn() || (bankEmpty() ? 'empty' : null), 5000, 150); }
    }
    if (btn && btn !== 'empty') {
      hardClick(btn);
      await sleep(500);
      await confirmIfAsked();
      patchRun({ assignDone: true, assignType: kind });
      await waitFor(() => !isBankPage(), 5000);
    }
    if (isBankPage()) {
      const back = findBtn(['عودة'], { exact: true });
      if (back) { hardClick(back); await sleep(800); }
      if (!(btn && btn !== 'empty')) showToast('لا توجد عناصر جاهزة في هذا البنك — سأجرب خياراً آخر', 'warn');
    }
  }

  function finishSuccess(run) {
    const c = (run && run.ctx) || {};
    if (c.pathKey && c.unit && c.lesson) {
      const h = getHist();
      const e = h[c.pathKey] = h[c.pathKey] || { units: {}, unitDone: [] };
      const u = nrm(c.unit), l = nrm(c.lesson);
      e.units[u] = e.units[u] || [];
      if (!e.units[u].includes(l)) e.units[u].push(l);
      e.lastUnit = c.unit; e.lastLesson = c.lesson;
      if (c.lessonOpts && c.lessonOpts.length && c.lessonOpts.every(x => e.units[u].includes(x))) {
        e.unitDone = e.unitDone || [];
        if (!e.unitDone.includes(u)) e.unitDone.push(u);
      }
      saveHist(h);
    }
    if (run && run.slotId) { const pm = safeJsonParse(getStageState(PREPMAP_KEY), {}); pm[(run.weekKey || currentWeekKey()) + '|' + run.slotId] = true; setStageState(PREPMAP_KEY, JSON.stringify(pm)); }
    const slot = liveSlots.find(s => s.id === (run && run.slotId));
    if (slot) { slot.lessonPrepared = true; setStageState(LIVE_SLOTS_KEY, JSON.stringify(liveSlots)); }
    setStageState(PREP_BUSY_KEY, null);
    setRun(null);
    hideStatus();
    setStepProgress(0);
    showToast(`تم إعداد الدرس وحفظه ✓${c.lesson ? ' — ' + c.lesson : ''}`);
  }

  async function handleLessonPrepFlow() {
    if (getStageState(PREP_BUSY_KEY) !== '1' || engineBusy) return;
    const run = getRun();
    if (!run) { abortRun(null); return; }
    if (Date.now() - run.started > CFG.maxRunMs) { abortRun('انتهت مهلة التحضير التلقائي. أعد المحاولة.', 'error'); return; }
    engineBusy = true;
    try {
      if (isLessonPrepStep1()) await runStep1(run);
      else if (isLessonPrepStep2()) await runStep2(run);
      else if (isBankPage()) await runBankPage(run);
      else if (isTimetablePageActive() && run.sawStep2) finishSuccess(run);
      else if (isTimetablePageActive() && Date.now() - run.started > 30000) abortRun('تعذّر فتح صفحة إعداد الدرس من الجدول.', 'error');
    } catch (e) {
      if (!(e instanceof AbortRun)) {
        console.error('[TD] engine error', e);
        const r = patchRun({ errors: ((getRun() || {}).errors || 0) + 1 });
        if (r.errors > 4) abortRun('توقفت الأتمتة بسبب أخطاء متكررة: ' + (e && e.message), 'error');
      }
    } finally { engineBusy = false; }
  }


  const LIVE_SLOTS_KEY      = 'td_v3_live_slots';
  const WEEK_OFFSET_KEY     = 'td_v3_week_offset';
  const MANUAL_LOCK_KEY     = 'td_v3_manual_lock';
  const CURRENT_SLOT_ID_KEY = 'td_v3_current_slot_id';
  const AUTO_NAV_KEY        = 'td_v3_did_auto_nav_sched';
  const PREP_BUSY_KEY       = 'td_v3_prep_busy';
  const ADDON_MODE_KEY      = 'td_v4_addon_mode';
  const ACTIVE_STEP_KEY     = 'td_v3_active_step';

  const savedOffsetRaw = getStageState(WEEK_OFFSET_KEY);
  let currentWeekOffset = (savedOffsetRaw !== null) ? Number(savedOffsetRaw) : getDefaultWeekOffsetForNextWorkday();
  let addonMode = getStageState(ADDON_MODE_KEY) || 'enrichment';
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
    renderRunBanner();
  }

  function autoOpenSchoolScheduleLink() {
    if (getStageState(PREP_BUSY_KEY) === '1' || isTimetablePageActive() || isLessonPrepPage()) return;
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
    return txt.includes('محضر') || txt.includes('تم تحضير') || txt.includes('تم الإعداد') || txt.includes('تم إعداد') ||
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

    const pmap = safeJsonParse(getStageState(PREPMAP_KEY), {});
    const wk = currentWeekKey();
    extracted.forEach(s => { if (!s.lessonPrepared && pmap[wk + '|' + s.id]) s.lessonPrepared = true; });
    if (extracted.length > 0) {
      liveSlots = extracted;
      setStageState(LIVE_SLOTS_KEY, JSON.stringify(liveSlots));
      renderScheduleDashboard(false);
    }
    return extracted;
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
        <div style="background:${slot.lessonPrepared ? `linear-gradient(135deg,${C_BLUE_DARK},${C_BLUE_MAIN})` : C_SKY_SOFT};border:2px solid ${slot.lessonPrepared ? C_BLUE_DARK : C_SKY_BDR};border-radius:11px;padding:8px;display:flex;flex-direction:column;gap:5px;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span style="font-size:10px;font-weight:bold;color:${slot.lessonPrepared ? C_WHITE : C_BLUE_DARK};">${slot.periodNum} (${shortSlotDate(datesMap[dayObj.key])})</span>
            <span style="font-size:9.5px;font-weight:bold;color:${slot.lessonPrepared ? C_BLUE_DARK : C_BLUE_DARK};background:${slot.lessonPrepared ? C_WHITE : C_SKY_SOFT};border:1px solid ${slot.lessonPrepared ? C_WHITE : C_SKY_BDR};padding:2px 7px;border-radius:99px;">${slot.lessonPrepared ? '✓ الدرس محضّر' : 'غير محضّر'}</span>
          </div>
          <div style="font-size:13px;font-weight:bold;color:${slot.lessonPrepared ? C_WHITE : C_BLUE_DARK};">${slot.subjectName}</div>
          <div style="font-size:10.5px;color:${slot.lessonPrepared ? C_WHITE : C_SLATE_DARK};">${slot.gradeName} • فصل ${slot.sectionCode}</div>
          <button data-action="prepare-slot" data-slot-id="${slot.id}" type="button" style="background:${slot.lessonPrepared ? C_WHITE : `linear-gradient(135deg,${C_BLUE_MAIN},${C_SKY_LIGHT})`};color:${slot.lessonPrepared ? C_BLUE_DARK : C_WHITE};border:none;padding:7px 4px;border-radius:8px;font-size:11px;font-weight:bold;cursor:pointer;">${slot.lessonPrepared ? '✓ تعديل / فتح التحضير' : '📘 إعداد الدرس'}</button>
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
        <div><div style="font-weight:bold;font-size:13.5px;">أداة تحضير الدروس 4.0</div><div style="font-size:10.5px;">تصميم: عبد الرحمن الثقفي</div></div>
        <button data-action="expand-app" type="button" style="background:${C_WHITE};color:${C_BLUE_DARK};border:none;padding:6px 12px;border-radius:8px;font-weight:bold;cursor:pointer;">+ فتح</button>
      </div>
      <div id="td-full-wrap" style="display:${startFull ? 'flex' : 'none'};flex-direction:column;width:100%;height:100%;background:${C_WHITE};">
        <div style="background:linear-gradient(135deg,${C_BLUE_DARK},${C_BLUE_MAIN},${C_SKY_LIGHT});color:${C_WHITE};padding:10px 16px;display:flex;justify-content:space-between;align-items:center;">
          <div><div style="font-weight:bold;font-size:15.5px;">أداة تحضير الدروس — 4.0</div><div style="font-size:11px;">تصميم: عبد الرحمن الثقفي</div></div>
          <button data-action="minimize-app" type="button" style="background:${C_WHITE};color:${C_BLUE_DARK};border:none;width:36px;height:36px;border-radius:10px;font-size:20px;font-weight:bold;cursor:pointer;">—</button>
        </div>
        <div style="width:100%;height:4px;background:${C_SKY_SOFT};"><div id="td-top-week-progress" style="width:0%;height:100%;background:linear-gradient(90deg,${C_SKY_LIGHT},${C_BLUE_DARK});transition:width 0.35s ease;"></div></div>
        <div id="td-run-banner" style="display:none;margin:8px 12px 0;background:${C_SKY_SOFT};border:2px solid ${C_BLUE_MAIN};border-radius:14px;padding:12px 14px;"></div>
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
                <option value="enrichment" ${addonMode === 'enrichment' ? 'selected' : ''}>إثراء (أول إثراء — موصى به)</option>
                <option value="homework" ${addonMode === 'homework' ? 'selected' : ''}>واجب</option>
                <option value="activity" ${addonMode === 'activity' ? 'selected' : ''}>نشاط</option>
                <option value="none" ${addonMode === 'none' ? 'selected' : ''}>بدون إضافة</option>
              </select>
              <button data-action="sync-schedule" type="button" style="background:linear-gradient(135deg,${C_BLUE_DARK},${C_BLUE_MAIN});color:${C_WHITE};border:none;padding:6px 12px;border-radius:8px;font-weight:bold;font-size:12px;cursor:pointer;">🔄 تحديث الجدول</button>
              <label style="font-size:11.5px;font-weight:bold;color:${C_BLUE_DARK};">اختيار الدرس:</label>
              <select id="td-lesson-mode" style="padding:4px 8px;border-radius:8px;border:1.5px solid ${C_SKY_BDR};color:${C_BLUE_DARK};font-weight:bold;font-size:11.5px;background:${C_SKY_SOFT};cursor:pointer;">
                <option value="sequential" ${getLessonMode() === 'sequential' ? 'selected' : ''}>تسلسلي (الدرس التالي)</option>
                <option value="same" ${getLessonMode() === 'same' ? 'selected' : ''}>نفس آخر درس (شعبة أخرى)</option>
                <option value="first" ${getLessonMode() === 'first' ? 'selected' : ''}>أول درس دائماً</option>
              </select>
              <button data-action="reset-progress" type="button" title="تصفير تقدّم الدروس المحفوظ" style="background:${C_WHITE};color:${C_BLUE_DARK};border:1.5px solid ${C_BLUE_MAIN};padding:6px 10px;border-radius:8px;font-weight:bold;font-size:12px;cursor:pointer;">🧹 تصفير التقدّم</button>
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
        showToast(({ enrichment: 'تم اختيار: إثراء', homework: 'تم اختيار: واجب', activity: 'تم اختيار: نشاط', none: 'تم اختيار: بدون إضافة' })[addonMode]);
      });
    }

    const lm = document.getElementById('td-lesson-mode');
    if (lm) lm.addEventListener('change', () => { setStageState(LESSONMODE_KEY, lm.value); showToast('تم حفظ طريقة اختيار الدرس'); });

    app.addEventListener('click', (e) => {
      const target = e.target.closest('[data-action]');
      if (!target) return;
      const action = target.getAttribute('data-action');
      if (action === 'expand-app') { setStageState(MANUAL_LOCK_KEY, 'full'); applyUiMode('full'); }
      else if (action === 'minimize-app') { setStageState(MANUAL_LOCK_KEY, 'minimized'); applyUiMode('minimized'); }
      else if (action === 'nav-prev') { currentWeekOffset--; setStageState(WEEK_OFFSET_KEY, String(currentWeekOffset)); clickMadrasatiWeekArrow('prev'); }
      else if (action === 'nav-next') { currentWeekOffset++; setStageState(WEEK_OFFSET_KEY, String(currentWeekOffset)); clickMadrasatiWeekArrow('next'); }
      else if (action === 'stop-run') { abortRun('تم إيقاف الأتمتة يدوياً', 'warn'); }
      else if (action === 'reset-progress') { setStageState(HIST_KEY, null); showToast('تم تصفير تقدّم الدروس'); }
      else if (action === 'sync-schedule') {
        const list = scrapeLiveScheduleFromMadrasati();
        showToast(list.length > 0 ? `تم استيراد ${list.length} حصة بنجاح ✓` : 'افتح الجدول المدرسي أولاً', list.length > 0 ? 'success' : 'warn');
      }
      else if (action === 'prepare-slot') {
        const slot = liveSlots.find(s => s.id === target.getAttribute('data-slot-id'));
        if (!slot) return;
        if (getStageState(PREP_BUSY_KEY) === '1') { showToast('هناك تحضير قيد التنفيذ — اضغط «إيقاف» أولاً', 'warn'); return; }
        const liveCell = findLiveCellForSlot(slot);
        if (!liveCell) { showToast('افتح نفس الأسبوع في منصة مدرستي أولاً', 'warn'); return; }
        setRun({ slotId: slot.id, started: Date.now(), tried: [], assignDone: false, ctx: {}, weekKey: currentWeekKey() });
        setStageState(CURRENT_SLOT_ID_KEY, slot.id);
        setStageState(PREP_BUSY_KEY, '1');
        setStepProgress(1);
        applyUiMode('full');
        engineSay('فتح الحصة من الجدول…');
        (liveCell.querySelector('a, button, div[onclick]') || liveCell).click();
        (async () => {
          try {
            const prepBtn = await waitFor(() => findBtn(['إعداد الدرس', 'اعداد الدرس', 'قم بإعداد الدرس', 'تعديل محتويات الدرس', 'تحضير الدرس']), 8000, 250);
            if (prepBtn) hardClick(prepBtn);
          } catch (e) {}
        })();
      }
    });

    renderScheduleDashboard(true);
  }

  buildAppUI();
  setInterval(() => {
    try {
      buildAppUI();
      const busy = getStageState(PREP_BUSY_KEY) === '1';
      renderRunBanner();
      if (busy) {
        applyUiMode('full');
      } else if (isLessonPrepPage()) {
        applyUiMode('minimized');
      } else if (isTeacherDashboardReady() && getStageState(MANUAL_LOCK_KEY) !== 'minimized') {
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
