// ==UserScript==
// @name         أداة تحضير الدروس - منصة مدرستي
// @namespace    https://althagafi993.github.io/tahdeerAi/
// @version      5.0
// @description  الإصدار 5.0: تحضير تلقائي حسب توزيع المنهج الأسبوعي واليومي والتقويم الدراسي (مكة/جدة/الطائف/المدينة أو باقي المناطق)، قوالب قابلة للتكرار، تحضير دفعي، ومعاينة قبل الحفظ.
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
  if (window.__TD_5_0_LOADED__) return;
  window.__TD_5_0_LOADED__ = true;
  if (window.top !== window.self) return;

  // ======================================================================
  //  أداة تحضير الدروس — منصة مدرستي (الإصدار 5.0 — Userscript)
  //  تطوير: عبد الرحمن الثقفي
  //  المزايا الجديدة: قوالب التحضير القابلة لإعادة الاستخدام، التحضير الدفعي،
  //  المعاينة قبل الحفظ، لوحة إعدادات بصرية، روابط إثراء مخصصة، وسجل تحضير.
  // ======================================================================

  const DEFAULT_CFG = {
  "authorName": "عبد الرحمن الثقفي",
  "homepageUrl": "https://althagafi993.github.io/tahdeerAi/",
  "defaultAddon": "enrichment",
  "lessonMode": "sequential",
  "previewBeforeSave": true,
  "autoSaveTemplate": true,
  "strategies": [
    "التعلم الذاتي",
    "التعلم بالاكتشاف",
    "العصف الذهني",
    "التعلم التعاوني"
  ],
  "strategiesCount": 2,
  "tools": [
    "الكتاب",
    "جهاز عرض البيانات",
    "السبورة الذكية"
  ],
  "toolsCount": 1,
  "texts": {
    "intro": "",
    "vocab": "",
    "think": "",
    "closure": "",
    "notes": ""
  },
  "assignmentTitle": "حل تمارين الدرس",
  "assignmentDesc": "حل تمارين الدرس في الكتاب المدرسي ورفع الحل في المنصة.",
  "assignmentDaysAhead": 2,
  "assignmentGrade": 10,
  "customEnrichmentTitle": "شرح الدرس من منصة عين",
  "customEnrichmentUrl": "",
  "maxRunMinutes": 6,
  "stepDelayMs": 350,
  "miniPosition": "right",
  "theme": "light",
  "calendarRegion": "western",
  "termStartGregorian": "2026-12-27",
  "termTotalWeeks": 13,
  "strictCurriculumMatch": true,
  "holidays": [
    {
      "id": "hol-national-sample",
      "label": "إجازة نهاية أسبوع مطولة (نموذج)",
      "startHijri": "1448/07/29",
      "endHijri": "1448/07/29",
      "region": "all"
    },
    {
      "id": "hol-western-hajj",
      "label": "موسم الحج / إجازة خاصة بمنطقتي مكة والمدينة (نموذج — عدّل التاريخ)",
      "startHijri": "1448/12/01",
      "endHijri": "1448/12/15",
      "region": "western"
    }
  ]
};
  const DEFAULT_TEMPLATES = [
  {
    "id": "tpl-math-standard",
    "name": "قالب الرياضيات الأساسي",
    "subjectName": "الرياضيات",
    "gradeName": "الأول متوسط",
    "pathHint": "الرياضيات - الصف الأول متوسط",
    "unitHint": "الفصل الأول: الجبر والدوال",
    "lessonHint": "ترتيب العمليات",
    "teachingMode": "async",
    "addonMode": "enrichment",
    "strategies": [
      "التعلم بالاكتشاف",
      "حل المشكلات"
    ],
    "tools": [
      "الكتاب",
      "جهاز عرض البيانات"
    ],
    "texts": {
      "intro": "طرح مسألة سريعة من واقع الحياة لتهيئة الطلاب لفكرة الدرس.",
      "vocab": "ترتيب العمليات، العبارة العددية، القوى والأسس.",
      "think": "هل تتغير نتيجة العملية الحسابية إذا تغير ترتيب تنفيذها؟ ولماذا؟",
      "closure": "تلخيص الخطوات الأساسية وحل مثال تطبيقي جماعي.",
      "notes": "مراجعة الأمثلة المحلولة في الكتاب قبل حل التدريبات."
    },
    "assignmentTitle": "تدريبات ترتيب العمليات",
    "assignmentDesc": "حل الأسئلة من 1 إلى 6 في كتاب الطالب.",
    "enrichmentTitle": "شرح مرئي للدرس - منصة عين",
    "enrichmentUrl": "https://ien.edu.sa",
    "updatedAt": "2026-12-19",
    "isDefault": true
  },
  {
    "id": "tpl-digital-lab",
    "name": "قالب المهارات الرقمية (تطبيقي)",
    "subjectName": "المهارات الرقمية",
    "gradeName": "الثاني متوسط",
    "pathHint": "المهارات الرقمية",
    "unitHint": "تحرير المستندات والتقارير",
    "lessonHint": "تنسيق الجداول والصور",
    "teachingMode": "async",
    "addonMode": "activity",
    "strategies": [
      "التعلم الذاتي",
      "التعلم التعاوني"
    ],
    "tools": [
      "جهاز الحاسب",
      "جهاز عرض البيانات"
    ],
    "texts": {
      "intro": "عرض مثال لتقرير منسق ومقارنته بنص غير منسق لاستنتاج أهمية التنسيق.",
      "vocab": "الترويسة، التذييل، دمج الخلايا، محاذاة النص.",
      "think": "كيف يساهم تنظيم الجدول في سرعة قراءة البيانات وفهمها؟",
      "closure": "حفظ التطبيق العملي واستعراض أفضل نموذج في الصف.",
      "notes": "الالتزام بتسمية الملف بالاسم الثلاثي والشعبة."
    },
    "assignmentTitle": "نشاط تطبيقي لتنسيق جدول",
    "assignmentDesc": "إنشاء جدول من 3 أعمدة وتنسيق العناوين والألوان.",
    "enrichmentTitle": "درس تطبيقي — بوابة عين الإثرائية",
    "enrichmentUrl": "https://ien.edu.sa",
    "updatedAt": "2026-12-18"
  },
  {
    "id": "tpl-quick-reuse",
    "name": "تكرار نفس الدرس للشعب المتعددة",
    "subjectName": "الرياضيات",
    "gradeName": "الأول متوسط",
    "pathHint": "الرياضيات - الصف الأول متوسط",
    "unitHint": "",
    "lessonHint": "",
    "teachingMode": "async",
    "addonMode": "homework",
    "strategies": [
      "التعلم الذاتي",
      "العصف الذهني"
    ],
    "tools": [
      "الكتاب"
    ],
    "texts": {
      "intro": "",
      "vocab": "",
      "think": "",
      "closure": "مراجعة سريعة لأهم أفكار الدرس.",
      "notes": ""
    },
    "assignmentTitle": "حل تمارين الدرس",
    "assignmentDesc": "حل تمارين الكتاب المدرسي للدرس الحالي.",
    "enrichmentTitle": "",
    "enrichmentUrl": "",
    "updatedAt": "2026-12-17"
  }
];
  const DEFAULT_CURRICULUM = [
  {
    "id": "cur-math-w1-sun",
    "subjectName": "الرياضيات",
    "gradeName": "الأول متوسط",
    "weekNumber": 1,
    "dayName": "الأحد",
    "exactHijriDate": "1448/07/11",
    "startHijriDate": "1448/07/18",
    "endHijriDate": "1448/07/22",
    "sessionIndex": 1,
    "unitName": "الجبر والدوال",
    "lessonName": "الخطوات الأربع لحل المسألة"
  },
  {
    "id": "cur-math-w1-mon",
    "subjectName": "الرياضيات",
    "gradeName": "الأول متوسط",
    "weekNumber": 1,
    "dayName": "الاثنين",
    "exactHijriDate": "",
    "startHijriDate": "1448/07/18",
    "endHijriDate": "1448/07/22",
    "sessionIndex": 2,
    "unitName": "الجبر والدوال",
    "lessonName": "القوى والأسس"
  },
  {
    "id": "cur-math-w1-tue",
    "subjectName": "الرياضيات",
    "gradeName": "الأول متوسط",
    "weekNumber": 1,
    "dayName": "الثلاثاء",
    "exactHijriDate": "",
    "startHijriDate": "1448/07/18",
    "endHijriDate": "1448/07/22",
    "sessionIndex": 3,
    "unitName": "الجبر والدوال",
    "lessonName": "ترتيب العمليات"
  },
  {
    "id": "cur-math-w1-wed",
    "subjectName": "الرياضيات",
    "gradeName": "الأول متوسط",
    "weekNumber": 1,
    "dayName": "الأربعاء",
    "exactHijriDate": "",
    "startHijriDate": "1448/07/18",
    "endHijriDate": "1448/07/22",
    "unitName": "الجبر والدوال",
    "lessonName": "المتغيرات والعبارات الجبرية"
  },
  {
    "id": "cur-math-w1-thu",
    "subjectName": "الرياضيات",
    "gradeName": "الأول متوسط",
    "weekNumber": 1,
    "dayName": "الخميس",
    "exactHijriDate": "",
    "startHijriDate": "1448/07/18",
    "endHijriDate": "1448/07/22",
    "unitName": "الجبر والدوال",
    "lessonName": "المعادلات"
  },
  {
    "id": "cur-math-w2-all",
    "subjectName": "الرياضيات",
    "gradeName": "الأول متوسط",
    "weekNumber": 2,
    "dayName": "",
    "exactHijriDate": "",
    "startHijriDate": "1448/07/25",
    "endHijriDate": "1448/07/29",
    "unitName": "الأعداد الصحيحة",
    "lessonName": "الأعداد الصحيحة والقيمة المطلقة"
  },
  {
    "id": "cur-math2-w1-all",
    "subjectName": "الرياضيات",
    "gradeName": "الثاني متوسط",
    "weekNumber": 1,
    "dayName": "",
    "exactHijriDate": "",
    "startHijriDate": "1448/07/18",
    "endHijriDate": "1448/07/22",
    "unitName": "الأعداد النسبية",
    "lessonName": "الأعداد النسبية ومقارنتها"
  },
  {
    "id": "cur-math2-w2-all",
    "subjectName": "الرياضيات",
    "gradeName": "الثاني متوسط",
    "weekNumber": 2,
    "dayName": "",
    "exactHijriDate": "",
    "startHijriDate": "1448/07/25",
    "endHijriDate": "1448/07/29",
    "unitName": "الأعداد النسبية",
    "lessonName": "ضرب الأعداد النسبية"
  },
  {
    "id": "cur-dig-w1-all",
    "subjectName": "المهارات الرقمية",
    "gradeName": "الثاني متوسط",
    "weekNumber": 1,
    "dayName": "",
    "exactHijriDate": "",
    "startHijriDate": "1448/07/18",
    "endHijriDate": "1448/07/22",
    "unitName": "تحرير المستندات والتقارير",
    "lessonName": "تنسيق الجداول والصور"
  },
  {
    "id": "cur-dig-w2-all",
    "subjectName": "المهارات الرقمية",
    "gradeName": "الثاني متوسط",
    "weekNumber": 2,
    "dayName": "",
    "exactHijriDate": "",
    "startHijriDate": "1448/07/25",
    "endHijriDate": "1448/07/29",
    "unitName": "تحرير المستندات والتقارير",
    "lessonName": "إدراج المخططات البيانية"
  },
  {
    "id": "cur-math-w3-all",
    "subjectName": "الرياضيات",
    "gradeName": "الأول متوسط",
    "weekNumber": 3,
    "dayName": "",
    "exactHijriDate": "",
    "startHijriDate": "1448/08/02",
    "endHijriDate": "1448/08/06",
    "unitName": "الأعداد الصحيحة",
    "lessonName": "جمع الأعداد الصحيحة"
  }
];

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
    3: 'نمط التعليم',
    4: 'الأهداف والاستراتيجيات',
    5: 'المرفق / الحفظ'
  };

  const ADDON_LABEL = {
    enrichment: 'إثراء',
    homework: 'واجب',
    activity: 'نشاط',
    test: 'اختبار',
    none: 'بدون إضافة'
  };

  // مفاتيح التخزين (مع ترحيل تلقائي لبيانات v4.0)
  const K_CFG = 'td_v5_cfg';
  const K_TPL = 'td_v5_templates';
  const K_CUR = 'td_v5_curriculum';
  const K_LOG = 'td_v5_log';
  const K_QUEUE = 'td_v5_queue';
  const K_PREVIEW_WAIT = 'td_v5_preview_wait';
  const K_TAB = 'td_v5_tab';
  const K_SELECTED = 'td_v5_selected';
  const K_HIST = 'td_v4_hist';
  const K_PREPMAP = 'td_v4_prepared';
  const K_RUN = 'td_v4_run';
  const K_PATHMEM = 'td_v4_pathmem';
  const K_PREP_BUSY = 'td_v5_busy';
  const K_WEEK_OFFSET = 'td_v5_week_offset';
  const K_LIVE_SLOTS = 'td_v5_live_slots';
  const K_MANUAL_LOCK = 'td_v5_manual_lock';
  const K_CURRENT_SLOT = 'td_v5_current_slot';
  const K_ACTIVE_STEP = 'td_v5_active_step';

  const sleep = (ms) => new Promise(res => setTimeout(res, ms));
  const safeParse = (raw, fb) => {
    try {
      if (!raw || typeof raw !== 'string') return fb;
      const p = JSON.parse(raw);
      return p !== null && typeof p === 'object' ? p : fb;
    } catch (e) { return fb; }
  };

  function setState(k, v) {
    try { if (v === null || v === undefined) sessionStorage.removeItem(k); else sessionStorage.setItem(k, String(v)); } catch (e) {}
    try { if (v === null || v === undefined) localStorage.removeItem(k); else localStorage.setItem(k, String(v)); } catch (e) {}
  }
  function getState(k) {
    try { const l = localStorage.getItem(k); if (l !== null) return l; } catch (e) {}
    try { const s = sessionStorage.getItem(k); if (s !== null) return s; } catch (e) {}
    return null;
  }

  function getCfg() {
    const saved = safeParse(getState(K_CFG), {});
    return Object.assign({}, DEFAULT_CFG, saved, {
      texts: Object.assign({}, DEFAULT_CFG.texts, (saved && saved.texts) || {}),
      holidays: Array.isArray(saved && saved.holidays) ? saved.holidays : (DEFAULT_CFG.holidays || [])
    });
  }
  function saveCfg(next) { setState(K_CFG, JSON.stringify(next)); }

  function getTemplates() {
    const saved = safeParse(getState(K_TPL), null);
    if (Array.isArray(saved)) return saved;
    return DEFAULT_TEMPLATES.slice();
  }
  function saveTemplates(list) { setState(K_TPL, JSON.stringify(list)); }

  function getCurriculum() {
    const saved = safeParse(getState(K_CUR), null);
    if (Array.isArray(saved)) return saved;
    return DEFAULT_CURRICULUM.slice();
  }
  function saveCurriculum(list) { setState(K_CUR, JSON.stringify(list)); }

  function getLog() {
    const saved = safeParse(getState(K_LOG), []);
    return Array.isArray(saved) ? saved : [];
  }
  function pushLog(entry) {
    const list = [entry].concat(getLog()).slice(0, 120);
    setState(K_LOG, JSON.stringify(list));
  }

  function getQueue() {
    const q = safeParse(getState(K_QUEUE), []);
    return Array.isArray(q) ? q : [];
  }
  function saveQueue(q) { setState(K_QUEUE, JSON.stringify(q)); }

  function getSelectedIds() {
    const s = safeParse(getState(K_SELECTED), []);
    return Array.isArray(s) ? s : [];
  }
  function saveSelectedIds(arr) { setState(K_SELECTED, JSON.stringify(arr)); }

  let liveSlots = safeParse(getState(K_LIVE_SLOTS), []);
  if (!Array.isArray(liveSlots)) liveSlots = [];
  let currentWeekOffset = Number(getState(K_WEEK_OFFSET) ?? ((new Date().getDay() === 5 || new Date().getDay() === 6) ? 1 : 0));
  let activeTab = getState(K_TAB) || 'schedule';
  let activeStep = Number(getState(K_ACTIVE_STEP) || 0);
  let runMsg = '';
  let engineBusy = false;
  let didAutoSyncWeekOnce = false;
  let previewResolve = null;

  const nrm = (s) => String(s || '')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[إأآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
    .replace(/[\s*:：()（）\[\]\-–—_.…،,؛؟?!]/g, '').toLowerCase();

  const inApp = (el) => !!(el && el.closest && el.closest('#td-app,#td-toast-banner,#td-preview-bar'));
  const txt = (el) => (el && (el.innerText || el.textContent)) || '';
  const escHtml = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  function palette() {
    const dark = getCfg().theme === 'slate';
    return {
      dark,
      bg: dark ? '#0f172a' : '#f8fafc',
      surface: dark ? '#1e293b' : '#ffffff',
      surfaceSoft: dark ? '#17253b' : '#f0f9ff',
      border: dark ? '#334155' : '#cbd5e1',
      borderSoft: dark ? '#26354d' : '#e2e8f0',
      text: dark ? '#f1f5f9' : '#0f172a',
      muted: dark ? '#94a3b8' : '#475569',
      brandDark: '#0369a1',
      brand: '#0284c7',
      brandLight: '#38bdf8',
      ok: '#15803d',
      okSoft: dark ? '#052e16' : '#f0fdf4',
      warn: '#b45309',
      red: '#dc2626'
    };
  }

  function showToast(msg, type) {
    const p = palette();
    let t = document.getElementById('td-toast-banner');
    if (!t) {
      t = document.createElement('div');
      t.id = 'td-toast-banner';
      t.style.cssText = 'position:fixed;bottom:20px;left:50%;transform:translateX(-50%);z-index:2147483647;padding:10px 20px;border-radius:10px;font-family:Tajawal,Segoe UI,Tahoma,sans-serif;font-size:13px;font-weight:700;color:#fff;box-shadow:0 8px 24px rgba(15,23,42,0.28);direction:rtl;transition:opacity 0.2s ease;pointer-events:none;max-width:90vw;text-align:center;';
      (document.body || document.documentElement).appendChild(t);
    }
    t.style.background = type === 'error' ? p.red : (type === 'warn' ? p.warn : p.brandDark);
    t.textContent = msg;
    t.style.opacity = '1';
    clearTimeout(t.__t);
    t.__t = setTimeout(() => { t.style.opacity = '0'; }, 4000);
  }

  // ---------- التواريخ الهجرية ومزامنة الأسبوع ----------
  function formatHijriDate(dateObj) {
    try {
      const f = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { year: 'numeric', month: '2-digit', day: '2-digit' });
      const parts = f.formatToParts(dateObj);
      const y = parts.find(p => p.type === 'year')?.value;
      const m = parts.find(p => p.type === 'month')?.value;
      const d = parts.find(p => p.type === 'day')?.value;
      if (y && m && d) return y + '/' + m + '/' + d;
    } catch (e) {}
    return dateObj.getFullYear() + '/' + String(dateObj.getMonth() + 1).padStart(2, '0') + '/' + String(dateObj.getDate()).padStart(2, '0');
  }
  function getSundayOfWeekOffset(weekOffset) {
    const now = new Date();
    const s = new Date(now);
    s.setHours(12, 0, 0, 0);
    s.setDate(now.getDate() - now.getDay() + (weekOffset * 7));
    return s;
  }
  function getWeekDatesMap(weekOffset) {
    const sun = getSundayOfWeekOffset(weekOffset);
    const map = {};
    WEEK_DAYS.forEach(d => { const x = new Date(sun); x.setDate(sun.getDate() + d.offset); map[d.key] = formatHijriDate(x); });
    return map;
  }
  function syncRealWeekDateFromMadrasati() {
    const bodyTxt = document.body ? (document.body.innerText || '') : '';
    const m = bodyTxt.match(/(14\d{2}\/\d{2}\/\d{2})\s*[-–—]\s*(14\d{2}\/\d{2}\/\d{2})/);
    if (m) {
      const arr = [m[1], m[2]].sort();
      return { rawStart: arr[0], rawEnd: arr[1], label: arr[0] + '  ←  ' + arr[1] };
    }
    return null;
  }
  function currentWeekKey() {
    const r = syncRealWeekDateFromMadrasati();
    return r ? r.rawStart : getWeekDatesMap(currentWeekOffset)['الأحد'];
  }
  function normHijri(input) {
    const s = String(input || '').trim().replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[-.]/g, '/');
    const m = s.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/);
    return m ? (m[1] + '/' + m[2].padStart(2, '0') + '/' + m[3].padStart(2, '0')) : s;
  }
  function getHolidayForDate(hijriDate, cfg) {
    const d = normHijri(hijriDate);
    const reg = cfg.calendarRegion || 'general';
    const list = Array.isArray(cfg.holidays) ? cfg.holidays : [];
    for (const h of list) {
      if (h.region !== 'all' && h.region !== reg) continue;
      const s = normHijri(h.startHijri);
      const e = normHijri(h.endHijri || h.startHijri);
      if (s && e && d >= s && d <= e) return h;
    }
    return null;
  }
  function getAcademicWeekRange(termStartIso, weekNum, cfg) {
    const base = termStartIso ? new Date(termStartIso + 'T12:00:00') : getSundayOfWeekOffset(0);
    const startSun = new Date(base); startSun.setDate(base.getDate() - base.getDay());
    let count = 0, calOff = 0, last = {};
    while (calOff < 40) {
      const sun = new Date(startSun); sun.setDate(startSun.getDate() + calOff * 7);
      const dayDates = {};
      WEEK_DAYS.forEach(d => { const x = new Date(sun); x.setDate(sun.getDate() + d.offset); dayDates[d.key] = formatHijriDate(x); });
      last = dayDates;
      const allHol = WEEK_DAYS.every(d => !!getHolidayForDate(dayDates[d.key], cfg));
      if (allHol) { calOff++; continue; }
      count++;
      if (count === weekNum) return { startHijri: dayDates['الأحد'], endHijri: dayDates['الخميس'], dayDates };
      calOff++;
    }
    return { startHijri: last['الأحد'] || '', endHijri: last['الخميس'] || '', dayDates: last };
  }
  function slotHijriDate(dayName) {
    const dates = getWeekDatesMap(currentWeekOffset);
    return normHijri(dates[dayName] || dates['الأحد']);
  }
  function resolveCurriculumMatch(slot, hijriDate, cfg) {
    if (!slot) return { rule: null, reason: 'fallback', label: '' };
    const d = normHijri(hijriDate || slotHijriDate(slot.dayName));
    const hol = getHolidayForDate(d, cfg);
    if (hol) return { rule: null, reason: 'holiday', label: 'إجازة: ' + hol.label };
    const rules = getCurriculum();
    const subj = nrm(slot.subjectName).replace(/^ال/, '');
    const grade = nrm(slot.gradeName).replace(/^ال/, '');
    const day = nrm(slot.dayName);
    let wk = null;
    for (let w = 1; w <= Math.max(cfg.termTotalWeeks || 13, 14); w++) {
      const r = getAcademicWeekRange(cfg.termStartGregorian, w, cfg);
      if (d >= r.startHijri && d <= r.endHijri) { wk = w; break; }
    }
    const cands = rules.filter(r => {
      const rs = nrm(r.subjectName).replace(/^ال/, '');
      const rg = nrm(r.gradeName).replace(/^ال/, '');
      const sOk = rs && subj && (rs === subj || rs.includes(subj) || subj.includes(rs));
      const gOk = !rg || !grade || grade === '—' || rg === grade || rg.includes(grade) || grade.includes(rg);
      return sOk && gOk;
    });
    const exact = cands.find(r => r.exactHijriDate && normHijri(r.exactHijriDate) === d);
    if (exact) return { rule: exact, reason: 'exact-date', label: 'تطابق يومي دقيق' };
    const wd = cands.find(r => r.dayName && nrm(r.dayName) === day && ((wk !== null && r.weekNumber === wk) || (r.startHijriDate && r.endHijriDate && d >= normHijri(r.startHijriDate) && d <= normHijri(r.endHijriDate))));
    if (wd) return { rule: wd, reason: 'week-day', label: 'الأسبوع ' + wd.weekNumber + ' · ' + wd.dayName };
    const wr = cands.find(r => !r.dayName && ((wk !== null && r.weekNumber === wk) || (r.startHijriDate && r.endHijriDate && d >= normHijri(r.startHijriDate) && d <= normHijri(r.endHijriDate))));
    if (wr) return { rule: wr, reason: 'week-range', label: 'الأسبوع ' + wr.weekNumber };
    return { rule: null, reason: 'fallback', label: '' };
  }
  function normalizeDayName(raw) {
    const f = WEEK_DAYS.find(d => d.match.some(m => String(raw || '').includes(m)));
    return f ? f.key : 'الأحد';
  }
  function extractPeriodOrder(periodText) {
    const d0 = String(periodText || '').match(/\d+/);
    if (d0 && Number(d0[0]) >= 1 && Number(d0[0]) <= 12) return Number(d0[0]);
    const map = [
      [1, ['الأولى', 'الاولى']], [2, ['الثانية']], [3, ['الثالثة']], [4, ['الرابعة']],
      [5, ['الخامسة']], [6, ['السادسة']], [7, ['السابعة']], [8, ['الثامنة']]
    ];
    for (const pair of map) if (pair[1].some(w => String(periodText || '').includes(w))) return pair[0];
    return 99;
  }
  function getControlLabel(el) {
    if (!el) return '';
    return (el.innerText || el.textContent || el.value || el.getAttribute('title') || el.getAttribute('aria-label') || '')
      .replace(/\s+/g, ' ').trim();
  }
  function isVisible(el) {
    if (!el) return false;
    const st = window.getComputedStyle(el);
    if (st.display === 'none' || st.visibility === 'hidden' || st.opacity === '0') return false;
    const r = el.getBoundingClientRect();
    return r.width > 6 && r.height > 6;
  }

  function findScheduleLink() {
    return Array.from(document.querySelectorAll('a, button')).find(el => {
      if (inApp(el) || !isVisible(el)) return false;
      const t = nrm(getControlLabel(el));
      return t.includes('الجدولالمدرسي') || t.includes('الجدولالدراسي');
    }) || null;
  }
  function isTimetablePageActive() {
    const bodyTxt = document.body ? (document.body.innerText || '') : '';
    const daysFound = ['الأحد', 'الاحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس'].filter(d => bodyTxt.includes(d)).length;
    return daysFound >= 3 || location.href.toLowerCase().includes('/teacher/schedule');
  }
  function isTeacherDashboardReady() {
    return Boolean(findScheduleLink()) || isTimetablePageActive();
  }

  // ---------- محرك الأتمتة (v5.0 المبني على محرك v4.0 المجرّب) ----------
  class AbortRun extends Error {}
  function guard() { if (getState(K_PREP_BUSY) !== '1') throw new AbortRun('stopped'); }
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
  const getRun = () => safeParse(getState(K_RUN), null);
  const setRun = (r) => setState(K_RUN, r ? JSON.stringify(r) : null);
  function patchRun(p) { const r = getRun() || {}; Object.assign(r, p); setRun(r); return r; }
  const getHist = () => safeParse(getState(K_HIST), {});
  const saveHist = (h) => setState(K_HIST, JSON.stringify(h));

  function setStep(n) {
    activeStep = n;
    setState(K_ACTIVE_STEP, String(n));
    renderRunBanner();
  }
  function engineSay(msg) {
    try { console.log('[TD5]', msg); } catch (e) {}
    runMsg = msg;
    renderRunBanner();
  }
  function abortRun(msg, type, clearQueue) {
    setState(K_PREP_BUSY, null);
    setState(K_PREVIEW_WAIT, null);
    if (clearQueue) saveQueue([]);
    setRun(null);
    runMsg = '';
    setStep(0);
    removePreviewBar();
    renderRunBanner();
    if (msg) showToast(msg, type || 'warn');
  }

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

  function findLabelEl(keys, opts) {
    const extra = (opts && opts.extra) || 12;
    const maxLen = (opts && opts.maxLen) || 60;
    const ks = keys.map(nrm);
    let best = null;
    for (const el of document.querySelectorAll('label,legend,span,div,p,strong,b,h1,h2,h3,h4,h5,h6,th,td,a')) {
      if (inApp(el) || el.children.length > 4) continue;
      const t = nrm(txt(el));
      if (!t || t.length > maxLen) continue;
      for (const k of ks) {
        if (t === k || (t.startsWith(k) && t.length <= k.length + extra)) {
          if ((!best || t.length < best.len) && isVisible(el)) best = { el, len: t.length };
        }
      }
    }
    return best ? best.el : null;
  }
  function findBtn(keywords, opts) {
    const root = (opts && opts.root) || document;
    const exact = opts && opts.exact;
    const keys = keywords.map(nrm);
    const all = Array.from(root.querySelectorAll('button, a, input[type="submit"], input[type="button"], [role="button"]'))
      .filter(el => !inApp(el) && isVisible(el));
    const lab = (el) => nrm(getControlLabel(el));
    return all.find(el => keys.some(k => lab(el) === k))
      || (exact ? null : all.find(el => keys.some(k => lab(el).includes(k)))) || null;
  }

  function isLessonPrepStep1() {
    const t = txt(document.body);
    return t.includes('المسار التعليمي للحصة') && /مصدر الحصة|نمط التعليم/.test(t) && !!findLabelEl(['المسار التعليمي للحصة'], { extra: 6 });
  }
  function isLessonPrepStep2() {
    const t = txt(document.body);
    return t.includes('استراتيجيات التدريس') && !!findBtn(['حفظ وإنهاء', 'حفظ وانهاء']);
  }
  function isLessonPrepPage() {
    return isLessonPrepStep1() || isLessonPrepStep2() || !!currentBank();
  }
  const BANKS = [
    { k: 'enrichment', title: 'بنك الإثراءات' },
    { k: 'homework', title: 'بنك الواجبات' },
    { k: 'activity', title: 'بنك الأنشطة' },
    { k: 'test', title: 'بنك الاختبارات' }
  ];
  function currentBank() {
    const t = txt(document.body);
    for (const b of BANKS) if (t.includes(b.title) && findBtn(['بحث'], { exact: true })) return b.k;
    return null;
  }

  function ddCandidates(root) {
    const r = root || document;
    return Array.from(r.querySelectorAll('select, [role="combobox"], .select2-selection, .vs__dropdown-toggle, button[aria-haspopup="listbox"], div[class*="dropdown"] > button, input[readonly]'))
      .filter(el => !inApp(el) && isVisible(el) && el.tagName !== 'OPTION');
  }
  function isEmptyDD(el) {
    if (!el) return false;
    if (el.tagName === 'SELECT') return !el.value || el.value === '0' || /اختر|تحديد|select/i.test(el.options[el.selectedIndex]?.text || '');
    const t = (el.value || txt(el)).trim();
    return !t || /اختر|تحديد|choose|select/i.test(t);
  }
  function captionOf(el) {
    const id = el.id || '';
    if (id) {
      const lb = document.querySelector('label[for="' + id + '"]');
      if (lb) return txt(lb);
    }
    const p = el.closest('.form-group, .field, [class*="col-"], div');
    if (p) {
      const lb = p.querySelector('label');
      if (lb && !inApp(lb)) return txt(lb);
    }
    return el.getAttribute('aria-label') || el.getAttribute('placeholder') || '';
  }
  function snapshot() {
    return new Set(Array.from(document.querySelectorAll('li, [role="option"], .dropdown-item, .select2-results__option')).filter(isVisible));
  }
  function collectOptions(before, ctrl) {
    if (ctrl.tagName === 'SELECT') {
      return Array.from(ctrl.options)
        .filter(o => o.value && o.value !== '0' && !/اختر|تحديد/i.test(o.text))
        .map(o => ({ text: o.text.trim(), el: o, value: o.value }));
    }
    const fresh = Array.from(document.querySelectorAll('li, [role="option"], .dropdown-item, .select2-results__option'))
      .filter(e => !inApp(e) && isVisible(e) && !before.has(e) && txt(e).trim());
    return fresh.map(e => ({ text: txt(e).trim().replace(/\s+/g, ' '), el: e }));
  }
  function closeDropdown() {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    document.body && document.body.click();
  }
  async function openAndPick(ctrl, chooser) {
    if (ctrl.tagName === 'SELECT') {
      const opts = collectOptions(new Set(), ctrl);
      if (!opts.length) return { text: '', options: [] };
      const chosen = chooser(opts) || opts[0];
      setNativeValue(ctrl, chosen.value);
      return { text: chosen.text, options: opts };
    }
    const before = snapshot();
    hardClick(ctrl);
    const opts = await waitFor(() => {
      const o = collectOptions(before, ctrl);
      return o.length ? o : null;
    }, 3500, 100);
    if (!opts || !opts.length) { closeDropdown(); return { text: '', options: [] }; }
    const chosen = chooser(opts) || opts[0];
    hardClick(chosen.el);
    await sleep(250);
    return { text: chosen.text, options: opts };
  }

  function radioItems() {
    return Array.from(document.querySelectorAll('input[type="radio"]'))
      .filter(r => !inApp(r))
      .map(r => {
        const lb = (r.id && document.querySelector('label[for="' + r.id + '"]')) || r.closest('label') || r.parentElement;
        return { input: r, el: lb || r, label: nrm(txt(lb || r)) };
      });
  }
  async function setRadio(test) {
    const items = radioItems();
    const hit = items.find(i => test(i.label));
    if (!hit) return false;
    if (!hit.input.checked) { hardClick(hit.el); if (!hit.input.checked) hardClick(hit.input); await sleep(200); }
    return true;
  }

  function getHeads() {
    const map = [
      ['obj', ['الأهداف', 'الاهداف']],
      ['content', ['المحتوى', 'المحتوي', 'الدرس']],
      ['strat', ['استراتيجيات التدريس', 'الاستراتيجيات']],
      ['tools', ['الوسائل التعليمية', 'الوسائل']],
      ['intro', ['التهيئة', 'التمهيد']],
      ['vocab', ['المفردات']],
      ['think', ['مهارات التفكير']],
      ['closure', ['اغلاق الدرس', 'إغلاق الدرس']],
      ['notes', ['تعليمات المعلم', 'ملاحظات']]
    ];
    const out = [];
    for (const pair of map) {
      const el = findLabelEl(pair[1], { extra: 16, maxLen: 45 });
      if (el) out.push({ key: pair[0], el });
    }
    out.sort((a, b) => (a.el.compareDocumentPosition(b.el) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
    return out;
  }
  function sectionOf(node, heads) {
    let cur = null;
    for (const h of heads) {
      if (h.el.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING) cur = h.key;
      else break;
    }
    return cur;
  }
  function checkItems() {
    return Array.from(document.querySelectorAll('input[type="checkbox"]'))
      .filter(cb => !inApp(cb))
      .map(cb => {
        const lb = (cb.id && document.querySelector('label[for="' + cb.id + '"]')) || cb.closest('label') || cb.parentElement;
        return { input: cb, el: lb || cb, label: txt(lb || cb).trim() };
      });
  }
  const isCbChecked = (it) => !!(it && it.input && it.input.checked);
  function secItems(sec) {
    const heads = getHeads();
    return checkItems().filter(it => sectionOf(it.input, heads) === sec);
  }
  async function setCheck(it) {
    if (!it || isCbChecked(it)) return;
    hardClick(it.el);
    if (!isCbChecked(it)) hardClick(it.input);
    await sleep(140);
  }
  async function pickCheckboxes(section, prefs, count) {
    const items = secItems(section);
    if (!items.length) return;
    let picked = items.filter(isCbChecked).length;
    for (const pref of prefs) {
      if (picked >= count) break;
      const np = nrm(pref);
      const hit = items.find(it => !isCbChecked(it) && nrm(it.label).includes(np));
      if (hit) { await setCheck(hit); picked++; }
    }
    for (const it of items) {
      if (picked >= count) break;
      if (!isCbChecked(it)) { await setCheck(it); picked++; }
    }
  }
  function areaFor(key, heads) {
    const tas = Array.from(document.querySelectorAll('textarea')).filter(t => !inApp(t) && isVisible(t));
    return tas.find(t => sectionOf(t, heads) === key) || null;
  }
  function findTopModal() {
    const ms = Array.from(document.querySelectorAll('.modal.show, .modal[style*="block"], [role="dialog"]')).filter(e => !inApp(e) && isVisible(e));
    return ms.length ? ms[ms.length - 1] : null;
  }

  // ---------- اختيار المسار والوحدة والدرس (مع دعم القوالب) ----------
  function scorePath(opts, slot, template) {
    const g = nrm(slot ? slot.gradeName : '');
    const sName = slot ? slot.subjectName : '';
    const subj = nrm(sName).replace(/^ال/, '');
    const hint = template && template.pathHint ? nrm(template.pathHint) : '';
    const mem = safeParse(getState(K_PATHMEM), {})[nrm(sName + (slot ? slot.gradeName : ''))];
    let best = null;
    for (const o of opts) {
      const t = nrm(o.text);
      let sc = 0;
      if (hint && (t === hint || t.includes(hint) || hint.includes(t))) sc += 20;
      if (subj && t.includes(subj)) sc += 8;
      if (/ثانوي/.test(g) && /ثانوي/.test(t)) sc += 3;
      if (/متوسط/.test(g) && /متوسط/.test(t)) sc += 3;
      if (/ابتدائ/.test(g) && /ابتدائ/.test(t)) sc += 3;
      if (mem && t === mem) sc += 5;
      if (!best || sc > best.sc) best = { o, sc };
    }
    return best || { o: opts[0], sc: 0 };
  }
  function chooseFor(kind, opts, slot, ctx, cfg, tpl, curMatch) {
    if (kind === 'path') {
      const b = scorePath(opts, slot, tpl);
      ctx.pathKey = nrm(b.o.text);
      return b.o;
    }
    const hist = (getHist()[ctx.pathKey]) || { units: {}, unitDone: [] };
    const mode = cfg.lessonMode || 'sequential';
    const curRule = (curMatch && curMatch.rule) || null;
    if (kind === 'unit') {
      if (tpl && tpl.unitHint) {
        const hit = opts.find(o => nrm(o.text).includes(nrm(tpl.unitHint)) || nrm(tpl.unitHint).includes(nrm(o.text)));
        if (hit) return hit;
      }
      if (curRule && curRule.unitName) {
        const hit = opts.find(o => nrm(o.text).includes(nrm(curRule.unitName)) || nrm(curRule.unitName).includes(nrm(o.text)));
        if (hit) { ctx.matchReason = curMatch.label; return hit; }
      }
      if (mode === 'first') return opts[0];
      const done = new Set(hist.unitDone || []);
      const notDone = opts.filter(o => !done.has(nrm(o.text)));
      const last = hist.lastUnit ? nrm(hist.lastUnit) : '';
      return notDone.find(o => nrm(o.text) === last) || notDone[0] || opts[0];
    }
    if (kind === 'lesson') {
      if (tpl && tpl.lessonHint) {
        const hit = opts.find(o => nrm(o.text).includes(nrm(tpl.lessonHint)) || nrm(tpl.lessonHint).includes(nrm(o.text)));
        if (hit) return hit;
      }
      if (curRule && curRule.lessonName) {
        const hit = opts.find(o => nrm(o.text).includes(nrm(curRule.lessonName)) || nrm(curRule.lessonName).includes(nrm(o.text)));
        if (hit) { ctx.matchReason = curMatch.label; return hit; }
      }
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
    return ['path', 'unit', 'lesson'][idx] || 'other';
  };

  function getActiveTemplate(run) {
    if (!run || !run.templateId) return null;
    return getTemplates().find(t => t.id === run.templateId) || null;
  }

  async function runStep1(run) {
    const cfg = getCfg();
    const tpl = getActiveTemplate(run);
    const attempts = (run.step1Attempts || 0) + 1;
    run = patchRun({ step1Attempts: attempts });
    if (attempts > 5) { abortRun('تعذّر إكمال الخطوة الأولى. أكملها يدوياً.', 'error', false); return; }
    const slot = liveSlots.find(s => s.id === run.slotId) || null;
    const ctx = run.ctx || {};
    const curMatch = slot ? resolveCurriculumMatch(slot, slotHijriDate(slot.dayName), cfg) : { rule: null, reason: 'fallback', label: '' };
    setStep(1);
    engineSay(curMatch.rule ? ('مطابقة توزيع المنهج: ' + curMatch.rule.lessonName) : 'بانتظار تحميل نموذج إعداد الدرس…');
    await waitFor(() => ddCandidates().length || radioItems().length, 12000);
    await sleep(cfg.stepDelayMs || 300);

    let idx = 0, fails = 0;
    for (let n = 0; n < 12; n++) {
      guard();
      let empties = ddCandidates().filter(isEmptyDD);
      if (!empties.length) { await sleep(700); empties = ddCandidates().filter(isEmptyDD); if (!empties.length) break; }
      const d = empties[0];
      const kind = kindOfCaption(captionOf(d), idx);
      if (kind === 'unit' || kind === 'lesson') setStep(2);
      engineSay(kind === 'path' ? 'اختيار المسار التعليمي…' : kind === 'unit' ? 'اختيار الوحدة…' : 'اختيار الدرس…');
      const res = await openAndPick(d, (opts) => chooseFor(kind, opts, slot, ctx, cfg, tpl, curMatch));
      idx++;
      if (!res.text) { if (++fails >= 3) break; continue; }
      ctx[kind] = res.text;
      if (kind === 'lesson') ctx.lessonOpts = res.options.map(o => nrm(o.text));
      if (kind === 'path') {
        const mem = safeParse(getState(K_PATHMEM), {});
        mem[nrm((slot ? slot.subjectName : '') + (slot ? slot.gradeName : ''))] = nrm(res.text);
        setState(K_PATHMEM, JSON.stringify(mem));
      }
      await sleep(cfg.stepDelayMs || 350);
    }

    setStep(3);
    const wantSync = tpl && tpl.teachingMode === 'sync';
    engineSay(wantSync ? 'ضبط نمط التعليم (متزامن)…' : 'ضبط نمط التعليم (افتراضي غير متزامن)…');
    await setRadio(t => t === 'درس');
    await setRadio(t => wantSync ? (t.includes('متزامن') && !t.includes('غيرمتزامن')) : t.includes('غيرمتزامن'));
    await setRadio(t => t.includes('انشاءجديد'));
    await sleep(300);

    patchRun({ ctx });
    const next = findBtn(['التالي', 'التالى'], { exact: true }) || findBtn(['التالي']);
    if (!next) { engineSay('لم أجد زر «التالي»'); return; }
    engineSay('الانتقال إلى الأهداف والمحتوى…');
    hardClick(next);
    const moved = await waitFor(() => isLessonPrepStep2(), 15000);
    if (moved) patchRun({ step1Attempts: 0, sawStep2: true });
  }

  const ASSIGN_BTN = {
    homework: ['إضافة واجب', 'اضافة واجب'],
    enrichment: ['إضافة إثراء', 'اضافة اثراء'],
    test: ['إضافة اختبار', 'اضافة اختبار'],
    activity: ['إضافة نشاط', 'اضافة نشاط']
  };

  async function ensureContent(run) {
    const heads = getHeads();
    const h = heads.find(x => x.key === 'content');
    if (!h) return;
    const cbs = secItems('content');
    if (cbs.length && !cbs.some(isCbChecked)) await setCheck(cbs[0]);
    if (run.contentClicked) return;
    const tile = Array.from(document.querySelectorAll('div,span,label,button,a,li')).find(e =>
      !inApp(e) && isVisible(e) && e.children.length <= 2 && nrm(txt(e)) === 'الدرس' && (h.el.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING));
    if (tile) { hardClick(tile); patchRun({ contentClicked: true }); await sleep(800); }
  }

  async function fillModal(modal, run, cfg, tpl) {
    engineSay('تعبئة نافذة الإضافة تلقائياً…');
    await sleep(450);
    const M = () => (modal.isConnected ? modal : (findTopModal() || modal));
    const d = new Date(); d.setDate(d.getDate() + (cfg.assignmentDaysAhead || 2));
    const iso = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const title = ((tpl && (tpl.enrichmentTitle || tpl.assignmentTitle)) || cfg.assignmentTitle || 'حل تمارين الدرس') + ((run.ctx && run.ctx.lesson) ? ' — ' + run.ctx.lesson : '');
    const desc = (tpl && tpl.assignmentDesc) || cfg.assignmentDesc || '';
    const linkUrl = (tpl && tpl.enrichmentUrl) || cfg.customEnrichmentUrl || '';

    for (let i = 0; i < 4; i++) {
      const e = ddCandidates(M()).filter(isEmptyDD)[0];
      if (!e) break;
      const r = await openAndPick(e, o => o[0]);
      if (!r.text) break;
      await sleep(350);
    }
    for (const inp of Array.from(M().querySelectorAll('input'))) {
      const ty = (inp.type || 'text').toLowerCase();
      if (['hidden', 'checkbox', 'radio', 'button', 'submit', 'file', 'password'].includes(ty)) continue;
      if (inp.disabled || inp.value || !isVisible(inp)) continue;
      const ph = nrm(inp.placeholder || inp.name || '');
      if (ty === 'url' || /رابط|url|link/.test(ph)) {
        if (linkUrl) setNativeValue(inp, linkUrl);
      } else if (ty === 'date') setNativeValue(inp, iso);
      else if (ty === 'datetime-local') setNativeValue(inp, iso + 'T12:00');
      else if (ty === 'time') setNativeValue(inp, '12:00');
      else if (ty === 'number') setNativeValue(inp, String(cfg.assignmentGrade || 10));
      else setNativeValue(inp, title);
    }
    for (const ta of Array.from(M().querySelectorAll('textarea'))) {
      if (!ta.disabled && !ta.value && isVisible(ta)) setNativeValue(ta, desc);
    }
    const btns = Array.from(M().querySelectorAll('button,a,input[type="submit"],[role="button"]')).filter(isVisible);
    const submit = btns.find(b => /حفظ|اضافه|تاكيد|موافق|ارسال|انشاء/.test(nrm(getControlLabel(b))) && !/الغاء|اغلاق|رجوع/.test(nrm(getControlLabel(b))));
    if (!submit) return !!(await waitFor(() => !findTopModal(), 60000));
    hardClick(submit);
    return !!(await waitFor(() => !findTopModal(), 7000));
  }

  async function doAssignment(run, cfg, tpl) {
    if (run.assignDone) return true;
    const mode = (tpl && tpl.addonMode) || cfg.defaultAddon || 'enrichment';
    if (mode === 'none') return true;
    setStep(5);
    const order = [mode, 'enrichment', 'homework', 'activity', 'test'].filter((v, i, a) => v !== 'none' && a.indexOf(v) === i);
    for (const type of order) {
      if ((run.tried || []).includes(type)) continue;
      const btn = findBtn(ASSIGN_BTN[type]);
      patchRun({ tried: (run.tried || []).concat([type]) });
      if (!btn) continue;
      engineSay('إضافة ' + (ADDON_LABEL[type] || type) + '…');
      hardClick(btn);
      const res = await waitFor(() => {
        const m = findTopModal(); if (m) return { modal: m };
        if (currentBank()) return { bank: true };
        return null;
      }, 5000);
      if (res && res.modal) {
        if (await fillModal(res.modal, run, cfg, tpl)) { patchRun({ assignDone: true, assignType: type }); return true; }
      } else if (res && res.bank) {
        return false;
      }
    }
    return false;
  }

  function showPreviewBar(run, onConfirm, onSaveTpl, onCancel) {
    removePreviewBar();
    const p = palette();
    const bar = document.createElement('div');
    bar.id = 'td-preview-bar';
    bar.style.cssText = 'position:fixed;bottom:18px;right:18px;left:18px;max-width:740px;margin:0 auto;z-index:2147483647;background:' + p.surface + ';border:2px solid ' + p.brand + ';border-radius:14px;padding:14px 16px;box-shadow:0 16px 40px rgba(15,23,42,0.28);font-family:Tajawal,Segoe UI,sans-serif;direction:rtl;color:' + p.text + ';';
    const lessonTxt = (run.ctx && run.ctx.lesson) ? run.ctx.lesson : 'الدرس الحالي';
    bar.innerHTML =
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">' +
        '<div>' +
          '<div style="font-weight:800;font-size:14.5px;color:' + p.brandDark + ';">معاينة قبل الحفظ — ' + escHtml(lessonTxt) + '</div>' +
          '<div style="font-size:12px;color:' + p.muted + ';">تم تعبئة الحقول تلقائياً. راجع الصفحة ثم اضغط «اعتماد وحفظ الآن» أو احفظ الإعداد كقالب.</div>' +
        '</div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
          '<button id="td-pv-confirm" type="button" style="background:' + p.brand + ';color:#fff;border:none;border-radius:8px;padding:8px 16px;font-weight:700;font-size:13px;cursor:pointer;">اعتماد وحفظ الآن</button>' +
          '<button id="td-pv-tpl" type="button" style="background:' + p.surfaceSoft + ';color:' + p.brandDark + ';border:1px solid ' + p.brand + ';border-radius:8px;padding:8px 12px;font-weight:700;font-size:12.5px;cursor:pointer;">حفظ كقالب + اعتماد</button>' +
          '<button id="td-pv-stop" type="button" style="background:' + p.surface + ';color:' + p.red + ';border:1px solid ' + p.red + ';border-radius:8px;padding:8px 12px;font-weight:700;font-size:12.5px;cursor:pointer;">إيقاف</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(bar);
    bar.querySelector('#td-pv-confirm').onclick = onConfirm;
    bar.querySelector('#td-pv-tpl').onclick = onSaveTpl;
    bar.querySelector('#td-pv-stop').onclick = onCancel;
  }
  function removePreviewBar() {
    const b = document.getElementById('td-preview-bar');
    if (b) b.remove();
  }

  function snapshotTemplateFromRun(run, cfg) {
    const c = (run && run.ctx) || {};
    const slot = liveSlots.find(s => s.id === (run && run.slotId)) || {};
    const list = getTemplates();
    const id = 'tpl-' + Date.now();
    const tpl = {
      id,
      name: (c.lesson ? c.lesson + ' — ' : 'قالب ') + (slot.subjectName || 'مادة'),
      subjectName: slot.subjectName || 'عام',
      gradeName: slot.gradeName || '',
      pathHint: c.path || '',
      unitHint: c.unit || '',
      lessonHint: c.lesson || '',
      teachingMode: 'async',
      addonMode: cfg.defaultAddon || 'enrichment',
      strategies: cfg.strategies.slice(0, cfg.strategiesCount || 2),
      tools: cfg.tools.slice(0, cfg.toolsCount || 1),
      texts: Object.assign({}, cfg.texts),
      assignmentTitle: cfg.assignmentTitle,
      assignmentDesc: cfg.assignmentDesc,
      enrichmentTitle: cfg.customEnrichmentTitle,
      enrichmentUrl: cfg.customEnrichmentUrl,
      updatedAt: new Date().toISOString().slice(0, 10)
    };
    list.unshift(tpl);
    saveTemplates(list);
    return tpl;
  }

  async function runStep2(run) {
    const cfg = getCfg();
    const tpl = getActiveTemplate(run);
    setStep(4);
    engineSay('تحديد الأهداف والاستراتيجيات والوسائل…');
    await waitFor(() => checkItems().length > 0, 15000);
    await sleep(300);

    const nObj = secItems('obj').length;
    for (let k = 0; k < nObj; k++) { const it = secItems('obj')[k]; if (it) await setCheck(it); }
    await ensureContent(run);
    const stratPrefs = (tpl && tpl.strategies && tpl.strategies.length) ? tpl.strategies : cfg.strategies;
    const toolsPrefs = (tpl && tpl.tools && tpl.tools.length) ? tpl.tools : cfg.tools;
    await pickCheckboxes('strat', stratPrefs, cfg.strategiesCount || 2);
    await pickCheckboxes('tools', toolsPrefs, cfg.toolsCount || 1);

    const heads = getHeads();
    const texts = Object.assign({}, cfg.texts, (tpl && tpl.texts) || {});
    for (const key of ['intro', 'vocab', 'think', 'closure', 'notes']) {
      if (!texts[key]) continue;
      const area = areaFor(key, heads);
      if (area && !area.value) setNativeValue(area, texts[key]);
    }

    await doAssignment(getRun() || run, cfg, tpl);
    if (currentBank() || !isLessonPrepStep2()) return;

    if (cfg.previewBeforeSave && !run.previewApproved) {
      setStep(5);
      engineSay('بانتظار مراجعتك قبل الحفظ النهائي…');
      setState(K_PREVIEW_WAIT, '1');
      await new Promise((resolve) => {
        previewResolve = resolve;
        showPreviewBar(
          getRun() || run,
          () => { removePreviewBar(); setState(K_PREVIEW_WAIT, null); patchRun({ previewApproved: true }); resolve('confirm'); },
          () => { snapshotTemplateFromRun(getRun() || run, cfg); showToast('تم حفظ القالب في المكتبة'); removePreviewBar(); setState(K_PREVIEW_WAIT, null); patchRun({ previewApproved: true }); resolve('confirm'); },
          () => { removePreviewBar(); abortRun('تم إيقاف التحضير للمراجعة اليدوية', 'warn', false); resolve('cancel'); }
        );
      });
      if (getState(K_PREP_BUSY) !== '1') return;
    }

    setStep(5);
    engineSay('حفظ وإنهاء الدرس…');
    const save = findBtn(['حفظ وإنهاء', 'حفظ وانهاء']);
    if (!save) { engineSay('لم أجد زر «حفظ وإنهاء»'); return; }
    hardClick(save);
    await sleep(600);
    const ok = await waitFor(() => !isLessonPrepStep2(), 15000);
    if (ok) finishSuccess(getRun() || run);
  }

  async function runBankPage(run) {
    setStep(5);
    engineSay('البحث في البنك لاختيار عنصر مناسب…');
    const pickBtn = () => Array.from(document.querySelectorAll('button,a,[role="button"]')).find(b => {
      if (inApp(b) || !isVisible(b)) return false;
      const t = nrm(txt(b));
      return /^(اختر|اختيار|استخدام|تحديد|ربط)/.test(t) && t.length > 4 && !t.startsWith('استعراض');
    });
    const btn = await waitFor(() => pickBtn(), 8000, 150);
    if (btn) {
      hardClick(btn);
      await sleep(500);
      patchRun({ assignDone: true });
      await waitFor(() => !currentBank(), 5000);
    } else {
      const back = findBtn(['عودة'], { exact: true });
      if (back) hardClick(back);
    }
  }

  function finishSuccess(run) {
    const cfg = getCfg();
    const tpl = getActiveTemplate(run);
    const c = (run && run.ctx) || {};
    if (c.pathKey && c.unit && c.lesson) {
      const h = getHist();
      const e = h[c.pathKey] = h[c.pathKey] || { units: {}, unitDone: [] };
      const u = nrm(c.unit), l = nrm(c.lesson);
      e.units[u] = e.units[u] || [];
      if (!e.units[u].includes(l)) e.units[u].push(l);
      e.lastUnit = c.unit; e.lastLesson = c.lesson;
      saveHist(h);
    }
    if (run && run.slotId) {
      const pm = safeParse(getState(K_PREPMAP), {});
      pm[(run.weekKey || currentWeekKey()) + '|' + run.slotId] = true;
      setState(K_PREPMAP, JSON.stringify(pm));
      const slot = liveSlots.find(s => s.id === run.slotId);
      if (slot) {
        slot.lessonPrepared = true;
        slot.preparedLesson = c.lesson || slot.preparedLesson;
        setState(K_LIVE_SLOTS, JSON.stringify(liveSlots));
        pushLog({
          id: 'log-' + Date.now(),
          timestamp: new Date().toLocaleString('en-GB').slice(0, 16),
          dayName: slot.dayName,
          periodNum: slot.periodNum,
          subjectName: slot.subjectName,
          gradeSection: slot.gradeName + ' / ' + slot.sectionCode,
          unitName: c.unit || '—',
          lessonName: c.lesson || '—',
          addonType: (tpl && tpl.addonMode) || cfg.defaultAddon,
          templateName: tpl ? tpl.name : undefined
        });
      }
    }
    if (cfg.autoSaveTemplate && c.lesson) {
      const exists = getTemplates().some(t => nrm(t.lessonHint) === nrm(c.lesson) && nrm(t.subjectName) === nrm((liveSlots.find(s => s.id === (run && run.slotId)) || {}).subjectName || ''));
      if (!exists) snapshotTemplateFromRun(run, cfg);
    }

    const queue = getQueue();
    if (queue.length > 0) {
      const nextItem = queue.shift();
      saveQueue(queue);
      setRun(null);
      setStep(0);
      showToast('تم حفظ الحصة — جاري الانتقال للحصة التالية في الطابور (' + (queue.length + 1) + ' متبقية)');
      setTimeout(() => startSlotPreparation(nextItem.slotId, nextItem.templateId), 1400);
      return;
    }

    abortRun('تم إعداد الدرس وحفظه بنجاح' + (c.lesson ? ' — ' + c.lesson : ''), 'success', true);
    renderDashboard();
  }

  async function handleLessonPrepFlow() {
    if (getState(K_PREP_BUSY) !== '1' || engineBusy) return;
    if (getState(K_PREVIEW_WAIT) === '1') return;
    const run = getRun();
    if (!run) { abortRun(null); return; }
    if (Date.now() - run.started > (getCfg().maxRunMinutes || 6) * 60000) {
      abortRun('انتهت مهلة التحضير التلقائي. أعد المحاولة.', 'error', false);
      return;
    }
    engineBusy = true;
    try {
      if (isLessonPrepStep1()) await runStep1(run);
      else if (isLessonPrepStep2()) await runStep2(run);
      else if (currentBank()) await runBankPage(run);
    } catch (e) {
      if (!(e instanceof AbortRun)) console.error('[TD5]', e);
    } finally {
      engineBusy = false;
    }
  }

  // ---------- استخراج الجدول والتنقل بين الأسابيع ----------
  function findLiveCellForSlot(slot) {
    const daysKeywords = ['الأحد', 'الاحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس'];
    for (const tbl of document.querySelectorAll('table')) {
      if (inApp(tbl)) continue;
      if (daysKeywords.filter(d => (tbl.innerText || '').includes(d)).length < 2) continue;
      const headers = Array.from(tbl.querySelectorAll('thead th, thead td, tr:first-child th, tr:first-child td')).map(h => txt(h).trim().replace(/\s+/g, ' '));
      for (const tr of tbl.querySelectorAll('tbody tr, tr')) {
        const cells = Array.from(tr.querySelectorAll('th, td'));
        if (cells.length < 2) continue;
        const rowLabel = txt(cells[0]).trim().replace(/\s+/g, ' ');
        const isRowDay = daysKeywords.some(d => rowLabel.includes(d));
        for (let c = 1; c < cells.length; c++) {
          const day = normalizeDayName(isRowDay ? rowLabel : (headers[c] || ''));
          const pOrder = extractPeriodOrder(isRowDay ? (headers[c] || '') : rowLabel);
          if (day === slot.dayName && pOrder === slot.periodOrder) return cells[c];
        }
      }
    }
    return null;
  }

  function scrapeSchedule() {
    const daysKeywords = ['الأحد', 'الاحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس'];
    const extracted = [];
    document.querySelectorAll('table').forEach(tbl => {
      if (inApp(tbl)) return;
      if (daysKeywords.filter(d => (tbl.innerText || '').includes(d)).length < 2) return;
      const headers = Array.from(tbl.querySelectorAll('thead th, thead td, tr:first-child th, tr:first-child td')).map(h => txt(h).trim().replace(/\s+/g, ' '));
      tbl.querySelectorAll('tbody tr, tr').forEach((tr, rIdx) => {
        if (rIdx === 0 && tr.querySelectorAll('th').length > 1) return;
        const cells = Array.from(tr.querySelectorAll('th, td'));
        if (cells.length < 2) return;
        const rowLabel = txt(cells[0]).trim().replace(/\s+/g, ' ');
        const isRowDay = daysKeywords.some(d => rowLabel.includes(d));
        cells.forEach((cell, cIdx) => {
          if (cIdx === 0) return;
          const rawTxt = txt(cell).trim().replace(/\s+/g, ' ');
          if (!rawTxt || rawTxt.length < 3 || rawTxt === '-' || rawTxt === 'لا يوجد') return;
          const dayName = normalizeDayName(isRowDay ? rowLabel : (headers[cIdx] || ''));
          const periodNum = isRowDay ? (headers[cIdx] || 'الحصة ' + cIdx) : rowLabel;
          const periodOrder = extractPeriodOrder(periodNum);
          const gMatch = rawTxt.match(/((?:ال)?(?:أول|ثاني|ثالث)\s*(?:ابتدائي|متوسط|ثانوي))\s*[-/\\]?\s*([0-9أ-يA-Za-z]+)/);
          const subj = ALL_SAUDI_SUBJECTS.find(s => rawTxt.includes(s)) || rawTxt.slice(0, 28);
          const lessonPrepared = /معد|تم\s*إعداد|تم\s*تحضير/.test(rawTxt);
          extracted.push({
            id: (dayName + '_' + periodOrder + '_' + subj).replace(/\s+/g, '_'),
            dayName, periodNum, periodOrder, subjectName: subj,
            gradeName: gMatch ? gMatch[1].trim() : '—',
            sectionCode: gMatch ? gMatch[2].trim() : '—',
            lessonPrepared
          });
        });
      });
    });
    const pm = safeParse(getState(K_PREPMAP), {});
    const wk = currentWeekKey();
    extracted.forEach(s => { if (!s.lessonPrepared && pm[wk + '|' + s.id]) s.lessonPrepared = true; });
    if (extracted.length > 0) {
      liveSlots = extracted;
      setState(K_LIVE_SLOTS, JSON.stringify(liveSlots));
    }
    return extracted;
  }

  function clickWeekArrow(direction) {
    const keys = direction === 'prev' ? ['الأسبوع السابق', 'السابق', 'prev'] : ['الأسبوع التالي', 'التالي', 'next'];
    const btn = findBtn(keys);
    if (btn) {
      btn.click();
      setTimeout(() => { scrapeSchedule(); renderDashboard(); }, 1400);
      return true;
    }
    showToast('افتح الجدول المدرسي في منصة مدرستي للتنقل بين الأسابيع', 'warn');
    return false;
  }

  function startSlotPreparation(slotId, templateId) {
    const slot = liveSlots.find(s => s.id === slotId);
    if (!slot) return;
    const cfg = getCfg();
    const m = resolveCurriculumMatch(slot, slotHijriDate(slot.dayName), cfg);
    if (m.reason === 'holiday') {
      showToast('تم تخطي الحصة لأن هذا اليوم ' + m.label, 'warn');
      return;
    }
    const cell = findLiveCellForSlot(slot);
    if (!cell) {
      showToast('افتح نفس الأسبوع في جدول منصة مدرستي أولاً', 'warn');
      if (!isTimetablePageActive()) {
        const link = findScheduleLink();
        if (link) link.click();
      }
      return;
    }
    setRun({ slotId: slot.id, templateId: templateId || null, started: Date.now(), tried: [], assignDone: false, ctx: {}, weekKey: currentWeekKey() });
    setState(K_CURRENT_SLOT, slot.id);
    setState(K_PREP_BUSY, '1');
    setStep(1);
    applyUiMode('full');
    engineSay('فتح الحصة ' + slot.subjectName + ' من الجدول…');
    (cell.querySelector('a, button, div[onclick]') || cell).click();
    (async () => {
      try {
        const prepBtn = await waitFor(() => findBtn(['إعداد الدرس', 'اعداد الدرس', 'قم بإعداد الدرس', 'تعديل محتويات الدرس', 'تحضير الدرس']), 8000, 250);
        if (prepBtn) hardClick(prepBtn);
      } catch (e) {}
    })();
  }

  // ---------- واجهة الأداة المطورة v5.0 (4 تبويبات نظيفة) ----------
  function renderRunBanner() {
    const el = document.getElementById('td-run-banner');
    if (!el) return;
    if (getState(K_PREP_BUSY) !== '1') { el.style.display = 'none'; return; }
    const p = palette();
    const run = getRun() || {};
    const slot = liveSlots.find(s => s.id === run.slotId);
    const qLeft = getQueue().length;
    const pct = Math.min(100, Math.round((Math.max(activeStep, 1) / 5) * 100));
    el.style.display = 'block';
    el.style.background = p.surfaceSoft;
    el.style.border = '1px solid ' + p.brand;
    el.innerHTML =
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;flex-wrap:wrap;">' +
        '<div style="font-weight:700;font-size:13px;color:' + p.text + ';">' +
          'جاري التحضير: ' + escHtml(slot ? slot.subjectName + ' (' + slot.sectionCode + ')' : 'حصة') +
          (qLeft > 0 ? ' — متبقٍ في الطابور: ' + qLeft : '') +
        '</div>' +
        '<button data-action="stop-run" type="button" style="background:' + p.red + ';color:#fff;border:none;border-radius:7px;padding:4px 12px;font-weight:700;font-size:12px;cursor:pointer;">إيقاف</button>' +
      '</div>' +
      '<div style="width:100%;height:6px;background:' + p.borderSoft + ';border-radius:99px;overflow:hidden;margin-bottom:6px;">' +
        '<div style="width:' + pct + '%;height:100%;background:' + p.brand + ';transition:width .25s ease;"></div>' +
      '</div>' +
      '<div style="font-size:12px;color:' + p.muted + ';">الخطوة ' + (activeStep || 1) + ' من 5 · ' + escHtml(runMsg || STEP_LABELS[activeStep] || 'جاري التنفيذ') + '</div>';
  }

  function renderScheduleTab(bodyEl) {
    const p = palette();
    const dates = getWeekDatesMap(currentWeekOffset);
    const real = syncRealWeekDateFromMadrasati();
    const rangeLabel = real ? real.label : (dates['الأحد'] + '  ←  ' + dates['الخميس']);
    const selected = new Set(getSelectedIds());
    const templates = getTemplates();
    const total = liveSlots.length;
    const prepared = liveSlots.filter(s => s.lessonPrepared).length;
    const pct = total ? Math.round((prepared / total) * 100) : 0;

    const cfg = getCfg();
    const colsHtml = WEEK_DAYS.map(d => {
      const daySlots = liveSlots.filter(s => s.dayName === d.key).sort((a, b) => a.periodOrder - b.periodOrder);
      const cards = daySlots.length ? daySlots.map(s => {
        const isSel = selected.has(s.id);
        const cm = resolveCurriculumMatch(s, dates[d.key], cfg);
        const isHol = cm.reason === 'holiday';
        return '<div style="background:' + p.surface + ';border:1px solid ' + (isHol ? p.warn : isSel ? p.brand : p.borderSoft) + ';border-radius:9px;padding:8px;display:flex;flex-direction:column;gap:5px;opacity:' + (isHol ? '0.8' : '1') + ';">' +
          '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:4px;">' +
            '<label style="display:flex;align-items:center;gap:6px;cursor:pointer;font-size:11.5px;color:' + p.muted + ';">' +
              '<input type="checkbox" data-select-slot="' + escHtml(s.id) + '" ' + (isSel ? 'checked' : '') + (isHol ? ' disabled' : '') + ' />' +
              '<span>' + escHtml(s.periodNum) + '</span>' +
            '</label>' +
            '<span style="font-size:11px;font-weight:700;color:' + (isHol ? p.warn : s.lessonPrepared ? p.ok : p.muted) + ';">' + (isHol ? 'إجازة' : s.lessonPrepared ? 'محضّرة' : 'بانتظار') + '</span>' +
          '</div>' +
          '<div style="font-weight:700;font-size:12.5px;color:' + p.text + ';">' + escHtml(s.subjectName) + '</div>' +
          '<div style="font-size:11px;color:' + p.muted + ';">' + escHtml(s.gradeName) + ' · ' + escHtml(s.sectionCode) + '</div>' +
          '<div style="font-size:10.5px;color:' + (isHol ? p.warn : p.brandDark) + ';">' + escHtml(isHol ? cm.label : (cm.rule ? ('الدرس: ' + cm.rule.lessonName) : 'وضع تسلسلي')) + '</div>' +
          '<div style="display:flex;gap:4px;margin-top:2px;">' +
            '<button data-action="prepare-slot" data-slot-id="' + escHtml(s.id) + '" type="button"' + (isHol ? ' disabled' : '') + ' style="flex:1;background:' + (s.lessonPrepared ? p.surfaceSoft : p.brand) + ';color:' + (s.lessonPrepared ? p.brandDark : '#fff') + ';border:' + (s.lessonPrepared ? '1px solid ' + p.border : 'none') + ';border-radius:7px;padding:6px 4px;font-size:11px;font-weight:700;cursor:pointer;">' + (isHol ? 'إجازة' : s.lessonPrepared ? 'تعديل' : 'تحضير') + '</button>' +
            (templates.length ? '<select data-apply-tpl="' + escHtml(s.id) + '" title="تطبيق قالب" style="max-width:74px;font-size:10.5px;border:1px solid ' + p.border + ';border-radius:7px;background:' + p.surface + ';color:' + p.text + ';padding:0 4px;">' +
              '<option value="">قالب</option>' +
              templates.map(t => '<option value="' + escHtml(t.id) + '">' + escHtml(t.name) + '</option>').join('') +
            '</select>' : '') +
          '</div>' +
        '</div>';
      }).join('') : '<div style="font-size:11.5px;color:' + p.muted + ';text-align:center;padding:12px 4px;">لا توجد حصص</div>';

      return '<div style="background:' + p.bg + ';border:1px solid ' + p.borderSoft + ';border-radius:11px;padding:8px;display:flex;flex-direction:column;gap:7px;">' +
        '<div style="font-weight:700;font-size:12px;color:' + p.brandDark + ';text-align:center;border-bottom:1px solid ' + p.borderSoft + ';padding-bottom:6px;">' +
          d.key + ' <span style="font-weight:400;color:' + p.muted + ';font-size:11px;">' + dates[d.key] + '</span>' +
        '</div>' + cards + '</div>';
    }).join('');

    bodyEl.innerHTML =
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;padding-bottom:10px;border-bottom:1px solid ' + p.borderSoft + ';">' +
        '<div style="display:flex;align-items:center;gap:8px;">' +
          '<button data-action="nav-prev" type="button" style="border:1px solid ' + p.border + ';background:' + p.surface + ';color:' + p.text + ';border-radius:7px;width:30px;height:30px;cursor:pointer;font-weight:700;">→</button>' +
          '<span style="font-weight:700;font-size:13px;color:' + p.text + ';">' + escHtml(rangeLabel) + '</span>' +
          '<button data-action="nav-next" type="button" style="border:1px solid ' + p.border + ';background:' + p.surface + ';color:' + p.text + ';border-radius:7px;width:30px;height:30px;cursor:pointer;font-weight:700;">←</button>' +
        '</div>' +
        '<div style="font-size:12px;color:' + p.muted + ';">المنجز: <strong style="color:' + p.text + ';">' + prepared + ' / ' + total + '</strong> (' + pct + '%)</div>' +
        '<div style="display:flex;gap:6px;flex-wrap:wrap;">' +
          '<button data-action="select-unprepared" type="button" style="border:1px solid ' + p.border + ';background:' + p.surface + ';color:' + p.text + ';border-radius:7px;padding:6px 10px;font-size:11.5px;font-weight:700;cursor:pointer;">تحديد غير المحضّرة</button>' +
          '<button data-action="batch-run" type="button" style="background:' + (selected.size ? p.brand : p.border) + ';color:#fff;border:none;border-radius:7px;padding:6px 12px;font-size:11.5px;font-weight:700;cursor:pointer;">تحضير المحدد (' + selected.size + ')</button>' +
          '<button data-action="sync-schedule" type="button" style="border:1px solid ' + p.brand + ';background:' + p.surfaceSoft + ';color:' + p.brandDark + ';border-radius:7px;padding:6px 10px;font-size:11.5px;font-weight:700;cursor:pointer;">تحديث الجدول</button>' +
        '</div>' +
      '</div>' +
      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:10px;margin-top:12px;">' + colsHtml + '</div>';
  }

  function renderTemplatesTab(bodyEl) {
    const p = palette();
    const list = getTemplates();
    const rows = list.map(t =>
      '<div style="background:' + p.surface + ';border:1px solid ' + p.borderSoft + ';border-radius:10px;padding:12px;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">' +
        '<div>' +
          '<div style="font-weight:700;font-size:13.5px;color:' + p.text + ';">' + escHtml(t.name) + '</div>' +
          '<div style="font-size:11.5px;color:' + p.muted + ';">' + escHtml(t.subjectName || 'عام') + ' · ' + escHtml(ADDON_LABEL[t.addonMode] || t.addonMode) + (t.lessonHint ? ' · ' + escHtml(t.lessonHint) : '') + '</div>' +
        '</div>' +
        '<div style="display:flex;gap:6px;">' +
          '<button data-action="dup-tpl" data-tpl-id="' + escHtml(t.id) + '" type="button" style="border:1px solid ' + p.border + ';background:' + p.surface + ';color:' + p.text + ';border-radius:7px;padding:5px 10px;font-size:11.5px;cursor:pointer;">نسخ</button>' +
          '<button data-action="del-tpl" data-tpl-id="' + escHtml(t.id) + '" type="button" style="border:1px solid ' + p.red + ';background:' + p.surface + ';color:' + p.red + ';border-radius:7px;padding:5px 10px;font-size:11.5px;cursor:pointer;">حذف</button>' +
        '</div>' +
      '</div>'
    ).join('');

    bodyEl.innerHTML =
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:12px;">' +
        '<div style="font-weight:700;font-size:14px;color:' + p.text + ';">مكتبة القوالب المحفوظة (' + list.length + ')</div>' +
        '<div style="display:flex;gap:6px;">' +
          '<button data-action="export-tpl" type="button" style="border:1px solid ' + p.brand + ';background:' + p.surfaceSoft + ';color:' + p.brandDark + ';border-radius:7px;padding:6px 12px;font-size:12px;font-weight:700;cursor:pointer;">تصدير JSON</button>' +
          '<label style="border:1px solid ' + p.border + ';background:' + p.surface + ';color:' + p.text + ';border-radius:7px;padding:6px 12px;font-size:12px;font-weight:700;cursor:pointer;">استيراد JSON<input id="td-import-tpl" type="file" accept="application/json" style="display:none;" /></label>' +
        '</div>' +
      '</div>' +
      '<div style="display:flex;flex-direction:column;gap:8px;">' + (rows || '<div style="font-size:12.5px;color:' + p.muted + ';padding:24px;text-align:center;">لا توجد قوالب محفوظة بعد.</div>') + '</div>';
  }

  function renderSettingsTab(bodyEl) {
    const p = palette();
    const c = getCfg();
    const inpCss = 'width:100%;padding:7px 10px;border:1px solid ' + p.border + ';border-radius:8px;background:' + p.surface + ';color:' + p.text + ';font-size:12.5px;box-sizing:border-box;';
    bodyEl.innerHTML =
      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px;">' +
        '<div><label style="display:block;font-size:12px;font-weight:700;color:' + p.text + ';margin-bottom:4px;">المرفق الافتراضي مع الدرس</label>' +
          '<select id="td-cfg-addon" style="' + inpCss + '">' +
            ['enrichment', 'homework', 'activity', 'test', 'none'].map(k => '<option value="' + k + '" ' + (c.defaultAddon === k ? 'selected' : '') + '>' + ADDON_LABEL[k] + '</option>').join('') +
          '</select></div>' +
        '<div><label style="display:block;font-size:12px;font-weight:700;color:' + p.text + ';margin-bottom:4px;">طريقة اختيار الدرس</label>' +
          '<select id="td-cfg-lessonmode" style="' + inpCss + '">' +
            '<option value="sequential" ' + (c.lessonMode === 'sequential' ? 'selected' : '') + '>تسلسلي (الدرس التالي)</option>' +
            '<option value="same" ' + (c.lessonMode === 'same' ? 'selected' : '') + '>نفس آخر درس (شعبة أخرى)</option>' +
            '<option value="first" ' + (c.lessonMode === 'first' ? 'selected' : '') + '>أول درس دائماً</option>' +
          '</select></div>' +
        '<div><label style="display:block;font-size:12px;font-weight:700;color:' + p.text + ';margin-bottom:4px;">عنوان الواجب / الإثراء</label>' +
          '<input id="td-cfg-title" type="text" value="' + escHtml(c.assignmentTitle) + '" style="' + inpCss + '" /></div>' +
        '<div><label style="display:block;font-size:12px;font-weight:700;color:' + p.text + ';margin-bottom:4px;">رابط إثراء مخصص (عين / يوتيوب)</label>' +
          '<input id="td-cfg-url" type="url" dir="ltr" placeholder="https://ien.edu.sa/..." value="' + escHtml(c.customEnrichmentUrl || '') + '" style="' + inpCss + '" /></div>' +
        '<div><label style="display:block;font-size:12px;font-weight:700;color:' + p.text + ';margin-bottom:4px;">التقويم الدراسي</label>' +
          '<select id="td-cfg-region" style="' + inpCss + '">' +
            '<option value="general" ' + ((c.calendarRegion || 'general') === 'general' ? 'selected' : '') + '>باقي مناطق المملكة</option>' +
            '<option value="western" ' + (c.calendarRegion === 'western' ? 'selected' : '') + '>مكة · جدة · الطائف · المدينة المنورة</option>' +
          '</select></div>' +
        '<div><label style="display:block;font-size:12px;font-weight:700;color:' + p.text + ';margin-bottom:4px;">المظهر</label>' +
          '<select id="td-cfg-theme" style="' + inpCss + '">' +
            '<option value="light" ' + (c.theme === 'light' ? 'selected' : '') + '>فاتح</option>' +
            '<option value="slate" ' + (c.theme === 'slate' ? 'selected' : '') + '>داكن هادئ</option>' +
          '</select></div>' +
        '<div><label style="display:block;font-size:12px;font-weight:700;color:' + p.text + ';margin-bottom:4px;">موضع الزر المصغر</label>' +
          '<select id="td-cfg-pos" style="' + inpCss + '">' +
            '<option value="right" ' + (c.miniPosition === 'right' ? 'selected' : '') + '>اليمين</option>' +
            '<option value="left" ' + (c.miniPosition === 'left' ? 'selected' : '') + '>اليسار</option>' +
          '</select></div>' +
      '</div>' +
      '<div style="display:flex;gap:18px;flex-wrap:wrap;margin:14px 0;font-size:12.5px;color:' + p.text + ';">' +
        '<label style="display:flex;align-items:center;gap:6px;cursor:pointer;"><input id="td-cfg-preview" type="checkbox" ' + (c.previewBeforeSave ? 'checked' : '') + ' /> معاينة ومراجعة قبل الحفظ النهائي</label>' +
        '<label style="display:flex;align-items:center;gap:6px;cursor:pointer;"><input id="td-cfg-autosave" type="checkbox" ' + (c.autoSaveTemplate ? 'checked' : '') + ' /> حفظ كل تحضير جديد كقالب تلقائياً</label>' +
      '</div>' +
      '<div style="display:flex;gap:8px;">' +
        '<button data-action="save-cfg" type="button" style="background:' + p.brand + ';color:#fff;border:none;border-radius:8px;padding:8px 18px;font-weight:700;font-size:13px;cursor:pointer;">حفظ الإعدادات</button>' +
        '<button data-action="reset-progress" type="button" style="border:1px solid ' + p.border + ';background:' + p.surface + ';color:' + p.text + ';border-radius:8px;padding:8px 14px;font-weight:700;font-size:12.5px;cursor:pointer;">تصفير سجل الدروس المتسلسلة</button>' +
      '</div>';
  }

  function renderLogTab(bodyEl) {
    const p = palette();
    const list = getLog();
    if (!list.length) {
      bodyEl.innerHTML = '<div style="text-align:center;color:' + p.muted + ';padding:28px;font-size:13px;">لا توجد عمليات تحضير مسجّلة بعد.</div>';
      return;
    }
    bodyEl.innerHTML =
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">' +
        '<div style="font-weight:700;font-size:14px;color:' + p.text + ';">سجل التحضير (' + list.length + ')</div>' +
        '<button data-action="clear-log" type="button" style="border:1px solid ' + p.border + ';background:' + p.surface + ';color:' + p.muted + ';border-radius:7px;padding:5px 10px;font-size:11.5px;cursor:pointer;">مسح السجل</button>' +
      '</div>' +
      '<div style="overflow-x:auto;"><table style="width:100%;border-collapse:collapse;font-size:12px;">' +
        '<thead><tr style="border-bottom:1px solid ' + p.border + ';color:' + p.muted + ';text-align:right;">' +
          '<th style="padding:7px;">الوقت</th><th style="padding:7px;">اليوم</th><th style="padding:7px;">المادة والشعبة</th><th style="padding:7px;">الدرس</th><th style="padding:7px;">المرفق</th>' +
        '</tr></thead><tbody>' +
        list.map(r =>
          '<tr style="border-bottom:1px solid ' + p.borderSoft + ';color:' + p.text + ';">' +
            '<td style="padding:7px;white-space:nowrap;">' + escHtml(r.timestamp) + '</td>' +
            '<td style="padding:7px;white-space:nowrap;">' + escHtml(r.dayName) + ' · ' + escHtml(r.periodNum) + '</td>' +
            '<td style="padding:7px;">' + escHtml(r.subjectName) + ' (' + escHtml(r.gradeSection) + ')</td>' +
            '<td style="padding:7px;">' + escHtml(r.lessonName) + '</td>' +
            '<td style="padding:7px;">' + escHtml(ADDON_LABEL[r.addonType] || r.addonType) + '</td>' +
          '</tr>'
        ).join('') +
      '</tbody></table></div>';
  }

  function renderDashboard() {
    const body = document.getElementById('td-body-pane');
    if (!body) return;
    const p = palette();
    document.querySelectorAll('[data-tab]').forEach(btn => {
      const act = btn.getAttribute('data-tab') === activeTab;
      btn.style.background = act ? p.brand : 'transparent';
      btn.style.color = act ? '#fff' : p.muted;
    });
    if (activeTab === 'schedule') renderScheduleTab(body);
    else if (activeTab === 'templates') renderTemplatesTab(body);
    else if (activeTab === 'settings') renderSettingsTab(body);
    else renderLogTab(body);
    renderRunBanner();
  }

  function applyUiMode(mode) {
    const app = document.getElementById('td-app');
    const mini = document.getElementById('td-mini-card');
    const full = document.getElementById('td-full-wrap');
    if (!app || !mini || !full) return;
    const pos = getCfg().miniPosition === 'left' ? 'left:14px;right:auto;' : 'right:14px;left:auto;';
    if (mode === 'minimized') {
      full.style.display = 'none';
      mini.style.display = 'flex';
      app.style.cssText = 'position:fixed;bottom:14px;' + pos + 'z-index:2147483647;border-radius:12px;background:#0369a1;color:#fff;box-shadow:0 10px 26px rgba(3,105,161,0.35);font-family:Tajawal,Segoe UI,sans-serif;direction:rtl;overflow:hidden;';
    } else {
      mini.style.display = 'none';
      full.style.display = 'flex';
      const p = palette();
      app.style.cssText = 'position:fixed;inset:1.5dvh 1.5vw;z-index:2147483647;border-radius:14px;background:' + p.surface + ';border:1px solid ' + p.border + ';box-shadow:0 18px 46px rgba(15,23,42,0.25);font-family:Tajawal,Segoe UI,sans-serif;direction:rtl;display:flex;flex-direction:column;overflow:hidden;';
    }
  }

  function buildUI() {
    if (!document.body || document.getElementById('td-app')) return;
    const p = palette();
    const lock = getState(K_MANUAL_LOCK);
    const startFull = lock ? lock === 'full' : isTeacherDashboardReady();
    const app = document.createElement('div');
    app.id = 'td-app';
    app.innerHTML =
      '<div id="td-mini-card" data-action="expand-app" style="display:none;align-items:center;gap:10px;padding:9px 14px;cursor:pointer;">' +
        '<div style="font-weight:700;font-size:13px;">تحضير الدروس 5.0</div>' +
        '<button data-action="expand-app" type="button" style="background:#fff;color:#0369a1;border:none;border-radius:7px;padding:4px 10px;font-weight:700;font-size:12px;cursor:pointer;">فتح</button>' +
      '</div>' +
      '<div id="td-full-wrap" style="display:flex;flex-direction:column;width:100%;height:100%;background:' + p.surface + ';color:' + p.text + ';">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;gap:12px;padding:10px 16px;border-bottom:1px solid ' + p.borderSoft + ';background:' + p.surface + ';">' +
          '<div style="font-weight:800;font-size:15px;color:' + p.brandDark + ';white-space:nowrap;">أداة تحضير الدروس 5.0</div>' +
          '<div style="display:flex;gap:4px;background:' + p.bg + ';padding:3px;border-radius:9px;border:1px solid ' + p.borderSoft + ';">' +
            '<button data-tab="schedule" type="button" style="border:none;border-radius:7px;padding:5px 12px;font-size:12px;font-weight:700;cursor:pointer;">الجدول</button>' +
            '<button data-tab="templates" type="button" style="border:none;border-radius:7px;padding:5px 12px;font-size:12px;font-weight:700;cursor:pointer;">القوالب</button>' +
            '<button data-tab="settings" type="button" style="border:none;border-radius:7px;padding:5px 12px;font-size:12px;font-weight:700;cursor:pointer;">الإعدادات</button>' +
            '<button data-tab="log" type="button" style="border:none;border-radius:7px;padding:5px 12px;font-size:12px;font-weight:700;cursor:pointer;">السجل</button>' +
          '</div>' +
          '<button data-action="minimize-app" type="button" style="border:1px solid ' + p.border + ';background:' + p.surface + ';color:' + p.text + ';border-radius:8px;width:32px;height:32px;font-weight:700;cursor:pointer;">—</button>' +
        '</div>' +
        '<div id="td-run-banner" style="display:none;margin:10px 14px 0;border-radius:10px;padding:10px 12px;"></div>' +
        '<div id="td-body-pane" style="flex:1;overflow-y:auto;padding:14px;"></div>' +
      '</div>';
    document.body.appendChild(app);
    applyUiMode(startFull ? 'full' : 'minimized');
    renderDashboard();

    app.addEventListener('change', (e) => {
      const t = e.target;
      if (t.matches('[data-select-slot]')) {
        const id = t.getAttribute('data-select-slot');
        const set = new Set(getSelectedIds());
        if (t.checked) set.add(id); else set.delete(id);
        saveSelectedIds(Array.from(set));
        renderDashboard();
      } else if (t.matches('[data-apply-tpl]') && t.value) {
        const slotId = t.getAttribute('data-apply-tpl');
        const tplId = t.value;
        t.value = '';
        startSlotPreparation(slotId, tplId);
      } else if (t.id === 'td-import-tpl' && t.files && t.files[0]) {
        const reader = new FileReader();
        reader.onload = () => {
          const parsed = safeParse(String(reader.result || ''), null);
          if (Array.isArray(parsed)) {
            saveTemplates(parsed.concat(getTemplates()));
            showToast('تم استيراد ' + parsed.length + ' قالب بنجاح');
            renderDashboard();
          } else showToast('ملف القوالب غير صالح', 'error');
        };
        reader.readAsText(t.files[0]);
      }
    });

    app.addEventListener('click', (e) => {
      const tabBtn = e.target.closest('[data-tab]');
      if (tabBtn) {
        activeTab = tabBtn.getAttribute('data-tab');
        setState(K_TAB, activeTab);
        renderDashboard();
        return;
      }
      const el = e.target.closest('[data-action]');
      if (!el) return;
      const act = el.getAttribute('data-action');
      if (act === 'expand-app') { setState(K_MANUAL_LOCK, 'full'); applyUiMode('full'); }
      else if (act === 'minimize-app') { setState(K_MANUAL_LOCK, 'minimized'); applyUiMode('minimized'); }
      else if (act === 'nav-prev') { currentWeekOffset--; setState(K_WEEK_OFFSET, String(currentWeekOffset)); clickWeekArrow('prev'); }
      else if (act === 'nav-next') { currentWeekOffset++; setState(K_WEEK_OFFSET, String(currentWeekOffset)); clickWeekArrow('next'); }
      else if (act === 'stop-run') { abortRun('تم إيقاف الأتمتة', 'warn', true); }
      else if (act === 'sync-schedule') { const l = scrapeSchedule(); showToast(l.length ? 'تم استيراد ' + l.length + ' حصة' : 'افتح جدول منصة مدرستي أولاً', l.length ? 'success' : 'warn'); renderDashboard(); }
      else if (act === 'prepare-slot') { startSlotPreparation(el.getAttribute('data-slot-id'), null); }
      else if (act === 'select-unprepared') { saveSelectedIds(liveSlots.filter(s => !s.lessonPrepared).map(s => s.id)); renderDashboard(); }
      else if (act === 'batch-run') {
        const ids = getSelectedIds();
        if (!ids.length) { showToast('حدد حصة واحدة على الأقل', 'warn'); return; }
        const first = ids[0];
        saveQueue(ids.slice(1).map(id => ({ slotId: id, templateId: null })));
        saveSelectedIds([]);
        startSlotPreparation(first, null);
      }
      else if (act === 'dup-tpl') {
        const id = el.getAttribute('data-tpl-id');
        const list = getTemplates();
        const found = list.find(x => x.id === id);
        if (found) {
          list.unshift(Object.assign({}, found, { id: 'tpl-' + Date.now(), name: found.name + ' (نسخة)', updatedAt: new Date().toISOString().slice(0, 10) }));
          saveTemplates(list);
          showToast('تم نسخ القالب');
          renderDashboard();
        }
      }
      else if (act === 'del-tpl') {
        const id = el.getAttribute('data-tpl-id');
        saveTemplates(getTemplates().filter(x => x.id !== id));
        showToast('تم حذف القالب');
        renderDashboard();
      }
      else if (act === 'export-tpl') {
        const blob = new Blob([JSON.stringify(getTemplates(), null, 2)], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'tahdeer-templates-v5.json';
        a.click();
      }
      else if (act === 'save-cfg') {
        const prev = getCfg();
        const next = Object.assign({}, prev, {
          defaultAddon: document.getElementById('td-cfg-addon').value,
          lessonMode: document.getElementById('td-cfg-lessonmode').value,
          assignmentTitle: document.getElementById('td-cfg-title').value.trim() || prev.assignmentTitle,
          customEnrichmentUrl: document.getElementById('td-cfg-url').value.trim(),
          calendarRegion: document.getElementById('td-cfg-region').value,
          theme: document.getElementById('td-cfg-theme').value,
          miniPosition: document.getElementById('td-cfg-pos').value,
          previewBeforeSave: document.getElementById('td-cfg-preview').checked,
          autoSaveTemplate: document.getElementById('td-cfg-autosave').checked
        });
        saveCfg(next);
        showToast('تم حفظ الإعدادات');
        const old = document.getElementById('td-app');
        if (old) old.remove();
        buildUI();
      }
      else if (act === 'reset-progress') { setState(K_HIST, null); showToast('تم تصفير سجل الدروس المتسلسلة'); }
      else if (act === 'clear-log') { setState(K_LOG, '[]'); renderDashboard(); }
    });
  }

  // استجابة لأوامر نافذة إضافة كروم (Popup)
  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((msg) => {
      if (!msg || !msg.type) return;
      if (msg.type === 'TD_OPEN_PANEL') { setState(K_MANUAL_LOCK, 'full'); applyUiMode('full'); if (msg.tab) { activeTab = msg.tab; setState(K_TAB, activeTab); renderDashboard(); } }
      if (msg.type === 'TD_SYNC') { scrapeSchedule(); renderDashboard(); }
    });
  }

  buildUI();
  setInterval(() => {
    try {
      buildUI();
      const busy = getState(K_PREP_BUSY) === '1';
      renderRunBanner();
      if (isTimetablePageActive() && !busy) {
        if (!didAutoSyncWeekOnce) { didAutoSyncWeekOnce = true; scrapeSchedule(); renderDashboard(); }
      }
      if (!busy && isLessonPrepPage() && getState(K_MANUAL_LOCK) !== 'full') {
        applyUiMode('minimized');
      }
      handleLessonPrepFlow();
    } catch (e) {}
  }, 950);
})();
