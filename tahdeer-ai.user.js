// ==UserScript==
// @name         أداة تحضير الدروس - منصة مدرستي
// @namespace    https://althagafi993.github.io/tahdeerAi/
// @version      9.0
// @description  الإصدار 9.0: دمج شامل لمحرك التحضير الذكي (قوائم المسار والوحدة والدرس + المرفقات المتعددة + تحديد مدة الواجب 3-7 أيام + تخطي الإثراء الفارغ) مع قراءة شبكات وجداول مدرستي بالألوان، معالجة سبب التأخر تلقائياً، ورصد الحضور والتحفيز بالنجوم.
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
  const IS_BG_WORKER = (window.top !== window.self && window.name === 'td-bg-runner');
  if (window.top !== window.self && !IS_BG_WORKER) return;

  // ======================================================================
  //  أداة تحضير الدروس — منصة مدرستي (الإصدار 9.0 — Userscript)
  //  تطوير: عبد الرحمن الثقفي
  //  المزايا الجديدة: قوالب التحضير القابلة لإعادة الاستخدام، التحضير الدفعي،
  //  المعاينة قبل الحفظ، لوحة إعدادات بصرية، روابط إثراء مخصصة، وسجل تحضير.
  // ======================================================================

  const DEFAULT_CFG = {
  "authorName": "عبد الرحمن الثقفي",
  "homepageUrl": "https://althagafi993.github.io/tahdeerAi/",
  "defaultAddon": "both",
  "selectedAddons": [
    "enrichment",
    "homework"
  ],
  "lessonMode": "smart",
  "previewBeforeSave": false,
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
  "assignmentDaysAhead": 3,
  "assignmentGrade": 10,
  "customEnrichmentTitle": "شرح الدرس من منصة عين",
  "customEnrichmentUrl": "",
  "maxRunMinutes": 6,
  "objectivesCount": 0,
  "lateReasonDefault": "ask",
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
    both: 'إثراء + واجب معاً',
    enrichment: 'إثراء',
    homework: 'واجب',
    activity: 'نشاط',
    test: 'اختبار',
    none: 'بدون إضافة'
  };
  const ADDON_ORDER = ['enrichment', 'homework', 'test', 'activity'];

  function modeToAddons(mode) {
    if (!mode || mode === 'both') return ['enrichment', 'homework'];
    if (mode === 'none') return [];
    if (ADDON_ORDER.includes(mode)) return [mode];
    return ['enrichment', 'homework'];
  }
  function sanitizeAddonList(list, fallbackMode) {
    if (Array.isArray(list)) return ADDON_ORDER.filter(k => list.includes(k));
    return modeToAddons(fallbackMode);
  }
  function addonsToMode(list) {
    const clean = sanitizeAddonList(list);
    if (!clean.length) return 'none';
    if (clean.length === 1) return clean[0];
    return 'both';
  }
  function getEffectiveAddons(cfg, tpl) {
    if (tpl && Array.isArray(tpl.selectedAddons)) return sanitizeAddonList(tpl.selectedAddons);
    if (tpl && tpl.addonMode) return modeToAddons(tpl.addonMode);
    if (cfg && Array.isArray(cfg.selectedAddons)) return sanitizeAddonList(cfg.selectedAddons);
    return modeToAddons(cfg && cfg.defaultAddon);
  }
  function formatAddonsText(list, fallbackMode) {
    const clean = sanitizeAddonList(list, fallbackMode);
    if (!clean.length) return 'بدون إضافة';
    return clean.map(k => ADDON_LABEL[k] || k).join(' + ');
  }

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
  const K_DESKTOP_MODE = 'td_v6_desktop_mode';
  const K_CURRENT_SLOT = 'td_v5_current_slot';
  const K_ACTIVE_STEP = 'td_v5_active_step';
  const K_PENDING_SLOT = 'td_v5_pending_slot';
  const K_MIG_51 = 'td_v5_1_migrated';
  const K_SMART_HIST = 'td_v5_smart_hist';
  const K_WEEK_SYNC = 'td_v5_week_sync';
  const K_BANK_USED = 'td_v5_bank_used';
  const K_MIG_53 = 'td_v5_3_migrated';
  const K_WEEK_JUMP_LEFT = 'td_v5_week_jump_left';
  const K_WEEK_JUMP_LAST_KEY = 'td_v5_week_jump_last_key';
  const K_WEEK_JUMP_TRIES = 'td_v5_week_jump_tries';
  const K_WEEK_JUMP_AT = 'td_v5_week_jump_at';
  const K_BG_STATE = 'td_v7_bg_state';
  const K_BG_STOP = 'td_v7_bg_stop';
  const K_LAST_DIAG = 'td_v7_last_diag';
  const K_BG_WORKER_PING = 'td_v7_bg_ping';
  const K_SCHED_URL = 'td_v7_sched_url';
  const K_MIG_77 = 'td_v7_7_migrated';
  const K_ATT = 'td_v5_att';
  const K_REC_ON = 'td_v9_rec_on';
  const K_REC_LOG = 'td_v9_rec_log';
  const K_REC_SHOW = 'td_v9_rec_show';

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
    const merged = Object.assign({}, DEFAULT_CFG, saved, {
      texts: Object.assign({}, DEFAULT_CFG.texts, (saved && saved.texts) || {}),
      holidays: Array.isArray(saved && saved.holidays) ? saved.holidays : (DEFAULT_CFG.holidays || [])
    });
    if (getState(K_MIG_51) !== '1') {
      setState(K_MIG_51, '1');
      if (merged.defaultAddon === 'enrichment') merged.defaultAddon = 'both';
      merged.previewBeforeSave = false;
      saveCfg(merged);
    }
    if (getState(K_MIG_53) !== '1') {
      setState(K_MIG_53, '1');
      merged.lessonMode = 'smart';
      saveCfg(merged);
    }
    if (getState(K_MIG_77) !== '1') {
      setState(K_MIG_77, '1');
      if (!merged.assignmentDaysAhead || Number(merged.assignmentDaysAhead) < 3) {
        merged.assignmentDaysAhead = 3;
      }
      if (!Array.isArray(merged.selectedAddons)) {
        merged.selectedAddons = modeToAddons(merged.defaultAddon);
      }
      saveCfg(merged);
    }
    if (!Array.isArray(merged.selectedAddons)) {
      merged.selectedAddons = modeToAddons(merged.defaultAddon);
    }
    if (getState('td_v6_3_migrated') !== '1') {
      setState('td_v6_3_migrated', '1');
      // مسح أي حالات قديمة خاطئة مخزنة قبل اعتماد القراءة الحقيقية من أيقونة مدرستي
      setState(K_PREPMAP, '{}');
      setState(K_LIVE_SLOTS, '[]');
      setState(K_SELECTED, '[]');
    }
    if (typeof merged.objectivesCount === 'undefined') merged.objectivesCount = 0;
    if (!merged.lateReasonDefault) merged.lateReasonDefault = 'ask';
    return merged;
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
  const liveCellMap = new Map();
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

  const inApp = (el) => !!(el && el.closest && el.closest('#td-app,#td-top-strip,#td-toast-banner,#td-preview-bar,#td-progress-overlay,#td-confirm-modal,#td-att-panel,#td-dialog,#td-rec-pill,#td-rec-modal,.td-inline-prep-wrap,.td-empty-note'));
  const inPageChrome = (el) => !!(el && el.closest && el.closest('header, footer, aside, .sidebar, #sidebar, .navbar, .main-header, .main-sidebar, nav.navbar, .breadcrumb'));
  const txt = (el) => (el && (el.innerText || el.textContent)) || '';
  const pageBodyText = () => document.body
    ? Array.from(document.body.children).filter(ch => !inApp(ch)).map(ch => txt(ch)).join(' ')
    : '';
  const pageMainText = () => {
    const main = document.querySelector('main, [role="main"], .content-wrapper, .page-content, #main-content');
    if (main && !inApp(main)) return txt(main);
    if (!document.body) return '';
    const clone = document.body.cloneNode(true);
    clone.querySelectorAll('#td-app,#td-top-strip,#td-toast-banner,#td-preview-bar,#td-progress-overlay,#td-confirm-modal,#td-att-panel,#td-dialog,.td-inline-prep-wrap,.td-empty-note,nav,aside,header,footer,.sidebar,#sidebar,.navbar,.main-header,.main-sidebar').forEach(n => n.remove());
    return txt(clone);
  };
  const escHtml = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  function mountOverlay(el) {
    if (!el) return;
    el.style.position = 'fixed';
    el.style.zIndex = '2147483647';
    (document.body || document.documentElement).appendChild(el);
  }

  function palette() {
    const dark = getCfg().theme === 'slate';
    return {
      dark,
      bg: dark ? '#0b1220' : '#f4f7f9',
      surface: dark ? '#131d2e' : '#ffffff',
      surfaceSoft: dark ? '#0f2d2c' : '#f0fdfa',
      border: dark ? '#2a3a52' : '#cbd5e1',
      borderSoft: dark ? '#1e2c40' : '#e2e8f0',
      text: dark ? '#f1f5f9' : '#0f172a',
      muted: dark ? '#94a3b8' : '#475569',
      navy: '#0f172a',
      navySoft: dark ? '#1e293b' : '#1e3a5f',
      brandDark: '#115e59',
      brand: '#0f766e',
      brandLight: '#14b8a6',
      ok: '#047857',
      okSoft: dark ? '#064e3b' : '#ecfdf5',
      okBorder: dark ? '#059669' : '#a7f3d0',
      warn: '#b45309',
      warnSoft: dark ? '#451a03' : '#fffbeb',
      warnBorder: dark ? '#b45309' : '#fde68a',
      red: '#be123c'
    };
  }

  function showToast(msg, type) {
    if (IS_BG_WORKER) return;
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
  let realWeekCache = { t: 0, val: null };
  function extractHijriDates(raw) {
    const t = toAsciiDigits(String(raw || '')).replace(/[\u200e\u200f\u202a-\u202e]/g, '');
    const re = /(14\d{2})\s*[\/.\-]\s*(\d{1,2})\s*[\/.\-]\s*(\d{1,2})/g;
    const out = []; let m;
    while ((m = re.exec(t))) out.push(m[1] + '/' + String(m[2]).padStart(2, '0') + '/' + String(m[3]).padStart(2, '0'));
    return out;
  }
  function syncRealWeekDateFromMadrasati(force) {
    if (!force && Date.now() - realWeekCache.t < 700 && realWeekCache.val) return realWeekCache.val;
    let best = null;
    const els = document.querySelectorAll('div,span,p,h1,h2,h3,h4,h5,h6,b,strong,label,button,a,li,td,th');
    for (const el of els) {
      if (el.children.length > 6 || inApp(el)) continue;
      const raw = el.textContent || '';
      if (raw.length > 90) continue;
      const ds = extractHijriDates(raw);
      if (ds.length !== 2 || !isVisible(el)) continue;
      if (!best || raw.length < best.len) best = { el, ds, len: raw.length };
    }
    if (best) {
      const arr = best.ds.slice().sort();
      const val = { rawStart: arr[0], rawEnd: arr[1], label: arr[0] + '  ←  ' + arr[1], el: best.el };
      realWeekCache = { t: Date.now(), val };
      return val;
    }
    const bodyTxt = toAsciiDigits(document.body ? (document.body.innerText || '') : '');
    const m = bodyTxt.match(/(14\d{2}[\/\-]\d{1,2}[\/\-]\d{1,2})\s*(?:[-–—←→]|إلى|الى)\s*(14\d{2}[\/\-]\d{1,2}[\/\-]\d{1,2})/);
    if (m) {
      const a = normHijri(m[1]), b = normHijri(m[2]);
      const arr = [a, b].sort();
      const val = { rawStart: arr[0], rawEnd: arr[1], label: arr[0] + '  ←  ' + arr[1], el: null };
      realWeekCache = { t: Date.now(), val };
      return val;
    }
    const mAr = bodyTxt.match(/من\s*(?:الأحد|الاحد)?\s*(\d{1,2})\s*(?:([أ-ي]+)\s*)?(?:إلى|الى)\s*(?:الخميس)?\s*(\d{1,2})\s*([أ-ي]+)\s*(14\d{2})/);
    if (mAr) {
      const lbl = mAr[1] + (mAr[2] ? ' ' + mAr[2] : '') + ' ← ' + mAr[3] + ' ' + mAr[4] + ' ' + mAr[5];
      const val = { rawStart: mAr[5] + '_' + mAr[4] + '_' + mAr[1], rawEnd: mAr[5] + '_' + mAr[4] + '_' + mAr[3], label: lbl, el: null };
      realWeekCache = { t: Date.now(), val };
      return val;
    }
    const mSingle = bodyTxt.match(/(\d{1,2})\s*(محرم|صفر|ربيع\s*الأول|ربيع\s*الاول|ربيع\s*الآخر|ربيع\s*الاخر|ربيع\s*الثاني|جمادى\s*الأولى|جمادى\s*الاولى|جمادى\s*الآخرة|جمادى\s*الثانية|رجب|شعبان|رمضان|شوال|ذو\s*القعدة|ذو\s*الحجة)\s*(14\d{2})/);
    if (mSingle) {
      const val = { rawStart: mSingle[3] + '_' + mSingle[2].replace(/\s+/g, '') + '_' + mSingle[1], rawEnd: '', label: mSingle[1] + ' ' + mSingle[2] + ' ' + mSingle[3], el: null };
      realWeekCache = { t: Date.now(), val };
      return val;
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
  function toAsciiDigits(s) {
    return String(s || '').replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
  }
  function normalizeDayName(raw) {
    const clean = nrm(raw);
    const f = WEEK_DAYS.find(d => d.match.some(m => clean.includes(nrm(m))));
    return f ? f.key : (clean.includes('السبت') ? 'السبت' : 'الأحد');
  }
  function extractPeriodOrder(periodText) {
    const stripped = toAsciiDigits(periodText).replace(/14\d{2}\s*[/\-.]\s*\d{1,2}\s*[/\-.]\s*\d{1,2}/g, ' ').replace(/\d{1,2}\s*[:\-]\s*\d{2}/g, ' ');
    const d0 = stripped.match(/\b(\d{1,2})\b/);
    if (d0 && Number(d0[1]) >= 1 && Number(d0[1]) <= 12) return Number(d0[1]);
    const clean = nrm(stripped);
    const map = [
      [1, ['الاولي', 'الاول']], [2, ['الثانيه', 'الثاني']], [3, ['الثالثه', 'الثالث']], [4, ['الرابعه', 'الرابع']],
      [5, ['الخامسه', 'الخامس']], [6, ['السادسه', 'السادس']], [7, ['السابعه', 'السابع']], [8, ['الثامنه', 'الثامن']],
      [9, ['التاسعه', 'التاسع']], [10, ['العاشره', 'العاشر']]
    ];
    for (const pair of map) if (pair[1].some(w => clean.includes(w))) return pair[0];
    return 99;
  }
  function getControlLabel(el) {
    if (!el) return '';
    return (el.innerText || el.textContent || el.value || el.getAttribute('title') || el.getAttribute('aria-label') || '')
      .replace(/\s+/g, ' ').trim();
  }
  function isVisible(el) {
    if (!el) return false;
    const win = (el.ownerDocument && el.ownerDocument.defaultView) || window;
    const st = win.getComputedStyle(el);
    if (st.display === 'none' || st.visibility === 'hidden' || st.opacity === '0') return false;
    const r = el.getBoundingClientRect();
    return r.width > 6 && r.height > 6;
  }

  const ATT_BLOCK_RE = /الحضور|الغياب|حضور|غياب|attendance|absen/i;
  let schoolSelCache = { t: 0, v: false };
  function isSchoolSelectionPage() {
    if (Date.now() - schoolSelCache.t < 1500) return schoolSelCache.v;
    let v = false;
    try {
      if (/(select|choose|switch)[-_]?(school|role|profile)|school[-_]?(select|list|choose)|\/schools?(\/|$)|\/roles?(\/|$)|\/profiles?(\/|$)/i.test(location.pathname + location.hash)) {
        v = true;
      } else if (document.body) {
        const t = nrm((document.body.innerText || '').slice(0, 5000));
        v = /اخترالمدرسه|اخترمدرستك|اختيارالمدرسه|حددالمدرسه|الدخولللمدرسه|الدخولالىالمدرسه|الدخولاليالمدرسه|دخولالمدرسه/.test(t) && !isTimetablePageActive();
      }
    } catch (e) { v = false; }
    schoolSelCache = { t: Date.now(), v };
    return v;
  }
  function findScheduleLink() {
    const allLinks = Array.from(document.querySelectorAll('a, button, [role="button"]')).filter(el => !inApp(el));
    const isSafeSchedEl = (el) => {
      const h = (el.getAttribute && (el.getAttribute('href') || el.getAttribute('data-url') || '')) || '';
      if (/attend|absen|child|parent|guardian|kid|student|managelecture|lecturedetails|lessondetails/i.test(h)) return false;
      const lbl = nrm(getControlLabel(el) + ' ' + (el.getAttribute('title') || '') + ' ' + (el.getAttribute('aria-label') || ''));
      if (ATT_BLOCK_RE.test(lbl)) return false;
      const card = el.closest && el.closest('a,button,[role="button"],li,[class*="card"],[class*="tile"],[class*="item"]');
      if (card && card !== el && ATT_BLOCK_RE.test(nrm(txt(card)).slice(0, 140))) return false;
      return true;
    };
    const hasRealHref = (el) => {
      const h = (el.getAttribute && (el.getAttribute('href') || el.getAttribute('data-url') || '')) || '';
      return Boolean(h && h !== '#' && !h.toLowerCase().startsWith('javascript:'));
    };
    const isSchedText = (el) => {
      const t = nrm(getControlLabel(el));
      return t.includes('الجدولالمدرسي') || t.includes('الجدولالدراسي') || t.includes('جدولالحصص') || t.includes('الجدولالاسبوعي');
    };
    const byTextReal = allLinks.find(el => isVisible(el) && isSafeSchedEl(el) && hasRealHref(el) && isSchedText(el));
    if (byTextReal) return byTextReal;
    const byHref = allLinks.find(el => {
      if (!isSafeSchedEl(el) || !hasRealHref(el)) return false;
      const h = (el.getAttribute && el.getAttribute('href') || '').toLowerCase();
      return /teacher[^?#]*(schedule|timetable)|(schedule|timetable)[^?#]*teacher|schoolschedule\/schedule\/(teacher|index)/i.test(h);
    });
    if (byHref) return byHref;
    const byText = allLinks.find(el => isVisible(el) && isSafeSchedEl(el) && isSchedText(el));
    if (byText) return byText;
    const hiddenByText = allLinks.find(el => {
      if (!isSafeSchedEl(el)) return false;
      const t = nrm(getControlLabel(el));
      return t.includes('الجدولالمدرسي') || t.includes('الجدولالدراسي') || t.includes('الجدولالاسبوعي');
    });
    return hiddenByText || null;
  }
  let lastGoSchedAt = 0;
  function goToSchedulePage(force) {
    if (isSchoolSelectionPage()) return false;
    if (isTimetablePageActive()) return true;
    if (!force && Date.now() - lastGoSchedAt < 4500) return true;
    lastGoSchedAt = Date.now();
    const link = findScheduleLink();
    const rawHref = link && link.getAttribute && (link.getAttribute('href') || link.getAttribute('data-url') || '');
    if (rawHref && rawHref !== '#' && !rawHref.toLowerCase().startsWith('javascript:')) {
      try { location.href = new URL(rawHref, location.href).href; } catch (e) { location.href = rawHref; }
      return true;
    }
    const savedSched = getState(K_SCHED_URL);
    if (savedSched && savedSched.includes('madrasati.sa') && !/managelecture|lecturedetails|lessondetails/i.test(savedSched)) {
      location.href = savedSched;
      return true;
    }
    if (link) {
      if (isVisible(link)) hardClick(link);
      else link.click();
      return true;
    }
    if (location.hostname.includes('madrasati.sa')) {
      const mSch = (location.search || '').match(/[?&](SchoolId=[^&]+)/i);
      location.href = location.origin + '/SchoolSchedule/Schedule/TeacherSchedule' + (mSch ? '?' + mSch[1] : '');
      return true;
    }
    return false;
  }
  function isTimetablePageActive() {
    const urlLow = (location.href || '').toLowerCase();
    const savedSched = getState(K_SCHED_URL);
    if (savedSched && /managelecture|lecturedetails|lessondetails/i.test(savedSched)) {
      setState(K_SCHED_URL, null);
    }
    if (['/teacher/lessons', '/multilessondetails', '/managelecture', '/lecturedetails', '/lessondetails', '/lessonprep', '/homework', '/enrichment', '/activity', '/exam', '/quiz', '/attend', '/assignments'].some(p => urlLow.includes(p))) {
      return false;
    }
    if (urlLow.includes('/teacher/schedule') || urlLow.includes('/teacherschedule') || /\/schoolschedule\/(?:schedule\/(?:index|teacher[^/]*)?)?(?:\?|#|$)/.test(urlLow)) {
      setState(K_SCHED_URL, location.href);
      return true;
    }
    const tbls = Array.from(document.querySelectorAll('table')).filter(t => !inApp(t));
    const hasTable = tbls.some(t => {
      const nt = nrm(txt(t));
      return ['الاحد', 'الاثنين', 'الثلاثاء', 'الاربعاء', 'الخميس'].filter(d => nt.includes(d)).length >= 3;
    });
    if (hasTable) {
      if (urlLow.includes('/schedule')) setState(K_SCHED_URL, location.href);
      return true;
    }
    try {
      const hasCssGrid = typeof scanCssScheduleGrid === 'function' && scanCssScheduleGrid(false).length > 0;
      if (hasCssGrid) return true;
    } catch (e) {}
    return false;
  }
  function isTeacherDashboardReady() {
    return !isSchoolSelectionPage() && (Boolean(findScheduleLink()) || isTimetablePageActive());
  }

  // ---------- محرك الأتمتة (v5.1 المبني على محرك v4.0 المجرّب) ----------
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
  function appendAssignLog(msg) {
    const r = getRun();
    if (!r) return;
    const list = Array.isArray(r.assignLog) ? r.assignLog.slice(-10) : [];
    list.push(String(msg || '').slice(0, 140));
    patchRun({ assignLog: list });
  }
  const getHist = () => safeParse(getState(K_HIST), {});
  const saveHist = (h) => setState(K_HIST, JSON.stringify(h));

  function getLastDiag() {
    return window.__TD_LAST_DIAG__ || getState(K_LAST_DIAG) || '';
  }
  function saveLastDiag(text) {
    const clean = String(text || '').slice(0, 4000);
    window.__TD_LAST_DIAG__ = clean;
    setState(K_LAST_DIAG, clean || null);
  }
  function getBgState() {
    return safeParse(getState(K_BG_STATE), null);
  }
  function isBgMaskedActive() {
    const st = getBgState();
    return Boolean(st && st.active && st.mode === 'masked');
  }
  function isBgRunning() {
    return IS_BG_WORKER || isBgMaskedActive();
  }
  function saveBgState(st) {
    setState(K_BG_STATE, st ? JSON.stringify(st) : null);
    if (IS_BG_WORKER) {
      try {
        window.top.postMessage({ source: 'td-bg-worker', type: st && st.active ? 'progress' : 'complete', state: st }, '*');
      } catch (e) {}
    } else if (st) {
      try { renderProgressOverlay(); } catch (e) {}
    }
  }
  function updateBgCurrent(patch) {
    const st = getBgState();
    if (!st || !Array.isArray(st.items)) return;
    const item = st.items[st.currentIdx];
    if (item && patch.itemStatus) item.status = patch.itemStatus;
    if (item && typeof patch.itemDetail === 'string') item.detail = patch.itemDetail;
    if (typeof patch.currentStep === 'number') st.currentStep = patch.currentStep;
    if (typeof patch.currentDetail === 'string') st.currentDetail = patch.currentDetail;
    if (typeof patch.currentLabel === 'string') st.currentLabel = patch.currentLabel;
    if (patch.active === false) st.active = false;
    if (patch.blockedByFrame) st.blockedByFrame = true;
    st.doneCount = st.items.filter(x => x.status === 'done').length;
    st.failedCount = st.items.filter(x => x.status === 'error').length;
    st.updatedAt = Date.now();
    saveBgState(st);
  }

  function setStep(n) {
    activeStep = n;
    setState(K_ACTIVE_STEP, String(n));
    if (isBgRunning()) updateBgCurrent({ currentStep: n });
    if (!IS_BG_WORKER) renderRunBanner();
  }
  function engineSay(msg) {
    try { console.log('[TD7]', msg); } catch (e) {}
    runMsg = msg;
    if (isBgRunning()) updateBgCurrent({ currentDetail: msg, itemDetail: msg });
    if (!IS_BG_WORKER) renderRunBanner();
  }
  function abortRun(msg, type, clearQueue, meta) {
    const reasonCode = (meta && meta.reasonCode) || '';
    const userStopped = getState(K_BG_STOP) === '1';
    if (isBgRunning()) {
      const q = (!userStopped && !clearQueue && reasonCode !== 'dd_missing') ? getQueue() : [];
      updateBgCurrent({
        itemStatus: userStopped ? 'pending' : (type === 'success' ? 'done' : 'error'),
        itemDetail: msg || '',
        currentDetail: msg || '',
        active: q.length > 0 && !userStopped
      });
      if (q.length > 0 && !userStopped) {
        const nextItem = q.shift();
        saveQueue(q);
        const st = getBgState();
        if (st && Array.isArray(st.items)) {
          const nextIdx = st.items.findIndex(x => x.slotId === nextItem.slotId && x.status === 'pending');
          if (nextIdx >= 0) {
            st.currentIdx = nextIdx;
            st.items[nextIdx].status = 'running';
            st.currentLabel = st.items[nextIdx].label;
            st.currentDetail = 'فتح الحصة التالية…';
            st.currentStep = 1;
            saveBgState(st);
          }
        }
        if (IS_BG_WORKER) {
          setRun({ slotId: nextItem.slotId, templateId: nextItem.templateId || null, started: Date.now(), tried: [], assignedTypes: [], currentAssignType: null, assignDone: false, ctx: {}, weekKey: currentWeekKey() });
          setState(K_CURRENT_SLOT, nextItem.slotId);
          setState(K_PREP_BUSY, '1');
          if (nextItem.href) { location.href = nextItem.href; return; }
        } else {
          setState(K_PREP_BUSY, null);
          setRun(null);
          activeStep = 0;
          setState(K_ACTIVE_STEP, '0');
          scheduleNextQueueItem(nextItem, 850);
          return;
        }
      }
      setState(K_PREP_BUSY, null);
      setState(K_PREVIEW_WAIT, null);
      saveQueue([]);
      setRun(null);
      runMsg = '';
      activeStep = 0;
      setState(K_ACTIVE_STEP, '0');
      const stEnd = getBgState();
      if (stEnd) { stEnd.active = false; stEnd.finishedAt = Date.now(); if (msg) stEnd.summaryMsg = msg; saveBgState(stEnd); }
      if (!IS_BG_WORKER) {
        removePreviewBar();
        renderRunBanner();
        if (!isTimetablePageActive() && reasonCode !== 'dd_missing') goToSchedulePage();
      }
      return;
    }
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
    const win = (el.ownerDocument && el.ownerDocument.defaultView) || window;
    const proto = el.tagName === 'TEXTAREA' ? win.HTMLTextAreaElement.prototype : (el.tagName === 'SELECT' ? win.HTMLSelectElement.prototype : win.HTMLInputElement.prototype);
    const d = Object.getOwnPropertyDescriptor(proto, 'value');
    if (d && d.set) d.set.call(el, v); else el.value = v;
    ['input', 'change', 'blur'].forEach(t => el.dispatchEvent(new win.Event(t, { bubbles: true })));
  }
  function hardClick(el) {
    if (!el) return;
    try { el.scrollIntoView({ block: 'center' }); } catch (e) {}
    // استخدام النقر الأصلي أولاً حتى يقبل متصفح Firefox على الجوال فتح الروابط وتفعيل أحداث الصفحة
    try {
      if (typeof el.click === 'function') {
        el.click();
        return;
      }
    } catch (e) {}
    const win = (el.ownerDocument && el.ownerDocument.defaultView) || window;
    const o = { bubbles: true, cancelable: true, view: win };
    ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'].forEach(t => {
      const E = (t.startsWith('pointer') && win.PointerEvent) ? win.PointerEvent : win.MouseEvent;
      el.dispatchEvent(new E(t, o));
    });
  }

  function findLabelEl(keys, opts) {
    const extra = (opts && opts.extra) || 12;
    const maxLen = (opts && opts.maxLen) || 60;
    const allowContains = Boolean(opts && opts.contains);
    const ks = keys.map(nrm);
    let best = null;
    for (const el of document.querySelectorAll('label,legend,span,div,p,strong,b,h1,h2,h3,h4,h5,h6,th,td,a')) {
      if (inApp(el) || el.children.length > 4) continue;
      if (el.closest && el.closest('.alert, [role="alert"], .toast, .validation-summary-errors, .modal')) continue;
      const t = nrm(txt(el));
      if (!t || t.length > maxLen) continue;
      for (const k of ks) {
        const matched = t === k || (t.startsWith(k) && t.length <= k.length + extra) || (allowContains && t.includes(k) && t.length <= maxLen);
        if (matched) {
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
    const mainOnly = all.filter(el => !inPageChrome(el));
    const lab = (el) => nrm(getControlLabel(el));
    const pick = (list) => list.find(el => keys.some(k => lab(el) === k))
      || (exact ? null : list.find(el => keys.some(k => lab(el).includes(k)))) || null;
    return pick(mainOnly) || ((opts && opts.noChrome) ? null : pick(all));
  }

  const PREP_OPEN_KEYWORDS = [
    'قم بإعداد الدرس الآن', 'قم باعداد الدرس الان', 'قم بإعداد الدرس', 'قم باعداد الدرس',
    'إعداد الدرس الآن', 'اعداد الدرس الان', 'إعداد الدرس', 'اعداد الدرس',
    'تعديل محتويات الدرس', 'تعديل إعداد الدرس', 'تعديل اعداد الدرس', 'تعديل المحتوى',
    'تعديل الدرس', 'تحضير الدرس', 'بدء التحضير', 'إضافة درس',
    'عرض تفاصيل الدرس', 'مشاهدة تفاصيل الدرس', 'إعداد محتويات الدرس'
  ];
  const NON_PREP_URL_RE = /attendance|attend|absent|presence|print|report|teams|meeting|delete|remove|download|export|behavior|conduct|notes/i;
  const NON_PREP_TXT_RE = /الحضور|الغياب|رصد|طباعه|طباعة|تنزيل|تيمز|تقرير|حذف|ازاله|إزالة|السلوك|مواظبه/;

  function isWizardTabEl(el) {
    if (!el) return false;
    if (el.getAttribute && el.getAttribute('role') === 'tab') return true;
    if (/^steps-uid-/i.test(el.id || '')) return true;
    return Boolean(el.closest && el.closest('.steps, [role="tablist"], .nav-tabs, .nav-pills'));
  }
  function isWizardTabActiveOrDisabled(el) {
    if (!el) return false;
    if (el.getAttribute && el.getAttribute('aria-selected') === 'true') return true;
    const li = (el.closest && el.closest('li, [role="tab"]')) || el;
    const cls = String(li.className || '');
    return /\b(current|active|disabled)\b/i.test(cls) || li.getAttribute('aria-selected') === 'true';
  }
  function findStartPrepButton(root, opts) {
    const scope = root || document;
    const all = Array.from(scope.querySelectorAll('a, button, [role="button"], input[type="submit"], input[type="button"]'))
      .filter(el => !inApp(el) && isVisible(el));
    const nonTabMain = all.filter(el => !inPageChrome(el) && !isWizardTabEl(el));
    const nonTabAll = all.filter(el => !isWizardTabEl(el));
    const keys = PREP_OPEN_KEYWORDS.map(nrm);
    const matchList = (list) => {
      const ex = list.find(el => {
        const lb = nrm(getControlLabel(el));
        const h = (el.getAttribute && (el.getAttribute('href') || el.getAttribute('data-url') || '')) || '';
        return !NON_PREP_TXT_RE.test(lb) && !NON_PREP_URL_RE.test(h) && keys.some(k => lb === k);
      });
      if (ex) return ex;
      const inc = list.find(el => {
        const lb = nrm(getControlLabel(el));
        const h = (el.getAttribute && (el.getAttribute('href') || el.getAttribute('data-url') || '')) || '';
        return !NON_PREP_TXT_RE.test(lb) && !NON_PREP_URL_RE.test(h) && (keys.some(k => lb.includes(k)) || /اعدادالدرس|تحضيرالدرس|تعديلالمحتوي|تعديلمحتويات|تعديلاعداد|تعديلالدرس|اضافهدرس|قمباعداد/.test(lb));
      });
      if (inc) return inc;
      return list.find(el => {
        const lb = nrm(getControlLabel(el));
        const h = (el.getAttribute && (el.getAttribute('href') || el.getAttribute('data-url') || '')) || '';
        return !NON_PREP_TXT_RE.test(lb) && !NON_PREP_URL_RE.test(h) && /multilessondetails|lessonprep|managelesson|setuplesson/i.test(h);
      }) || null;
    };
    const realBtn = matchList(nonTabMain) || matchList(nonTabAll);
    if (realBtn) return realBtn;
    if (opts && opts.noTabs) return null;
    const wizardTab = all.find(el => {
      if (!isWizardTabEl(el) || isWizardTabActiveOrDisabled(el)) return false;
      const lb = nrm(getControlLabel(el));
      return /اعدادالدرس|تحضيرالدرس|تعديلالدرس|محتوياتالدرس/.test(lb);
    });
    if (wizardTab) return wizardTab;
    const wizActions = scope.querySelector && scope.querySelector('.wizard .actions, #steps-uid-0 .actions, .actions.clearfix');
    if (wizActions) {
      const nextBtn = findBtn(['التالي', 'التالى'], { root: wizActions, exact: true });
      if (nextBtn) return nextBtn;
    }
    if (opts && opts.allowGenericEdit) {
      const editBtn = findBtn(['تعديل'], { root: scope, exact: true, noChrome: true });
      if (editBtn) return editBtn;
    }
    return null;
  }

  function isLessonPrepStep1() {
    const nt = nrm(pageBodyText());
    const hasPath = nt.includes('المسارالتعليمي') || nt.includes('تسلسلالدرس');
    if (!hasPath) return false;
    const hasNextBtn = !!findBtn(['التالي', 'التالى'], { exact: true });
    if (/managelecture/i.test(location.href || '') && !hasNextBtn) return false;
    const hasMode = /مصدرالحصه|نمطالتعليم|افتراضيغيرمتزامن|افتراضيمتزامن/.test(nt);
    return hasNextBtn || (hasMode && (ddCandidates(document).length > 0 || radioItems().length > 0));
  }
  function isLessonPrepStep2() {
    const nt = nrm(pageBodyText());
    const hasSave = !!findBtn(['حفظ وإنهاء', 'حفظ وانهاء', 'حفظ وانهاءالدرس']);
    return hasSave && (nt.includes('استراتيجياتالتدريس') || nt.includes('الاهداف') || nt.includes('الوسائلالتعليميه'));
  }
  function isLessonPrepPage() {
    return isLessonPrepStep1() || isLessonPrepStep2() || !!currentBank();
  }
  const BANKS = [
    { k: 'enrichment', titles: ['بنك الإثراءات الخاص بالمعلم', 'بنك الإثراءات', 'اختيار إثراء', 'اختيار الإثراء', 'البحث في الإثراءات', 'لا يوجد إثراءات', 'لايوجد إثراءات', 'لا توجد إثراءات'], urlRe: /enrichment/i },
    { k: 'homework', titles: ['بنك الواجبات الخاص بالمعلم', 'بنك الواجبات', 'اختيار واجب', 'اختيار الواجب', 'إضافة واجب من البنك', 'البحث في الواجبات', 'قائمة الواجبات', 'الواجبات الخاصة بالمعلم', 'لا يوجد واجبات', 'لايوجد واجبات', 'لا توجد واجبات'], urlRe: /homework|assignment/i },
    { k: 'activity', titles: ['بنك الأنشطة الخاص بالمعلم', 'بنك الأنشطة', 'اختيار نشاط', 'اختيار النشاط', 'البحث في الأنشطة', 'لا يوجد أنشطة', 'لايوجد أنشطة', 'لا توجد أنشطة'], urlRe: /activity/i },
    { k: 'test', titles: ['بنك الاختبارات الخاص بالمعلم', 'بنك الاختبارات', 'اختيار اختبار', 'اختيار الاختبار', 'البحث في الاختبارات', 'لا يوجد اختبارات', 'لايوجد اختبارات', 'لا توجد اختبارات'], urlRe: /exam|quiz|test/i }
  ];
  function currentBank() {
    const topM = findTopModal();
    const onSched = isTimetablePageActive();
    if ((onSched && !topM) || isLessonPrepStep1() || isLessonPrepStep2()) return null;
    if (onSched && topM && findStartPrepButton(topM)) return null;
    const scopeRoot = (onSched && topM) ? topM : document;
    const nt = nrm((onSched && topM) ? txt(topM) : pageMainText());
    const u = (location.href || '').toLowerCase();
    const hasPickBtn = Array.from(scopeRoot.querySelectorAll('button, a, [role="button"]')).some(b => !inApp(b) && !inPageChrome(b) && isVisible(b) && /^(اختر|اختيار|استخدام|تحديد|ربط|اضافهللدرس|تعيين|اعتماد)/.test(nrm(getControlLabel(b))));
    const hasEmptyMsg = /لاتوجداثراءات|لايوجداثراءات|لاتوجدواجبات|لايوجدواجبات|لاتوجدانشطه|لايوجدانشطه|لاتوجداختبارات|لايوجداختبارات|لايوجدعناصر|لاتوجدعناصر/.test(nt);
    const hasBackOrSearch = !!findBtn(['عودة', 'رجوع'], { root: scopeRoot, noChrome: true })
      || !!findBtn(['البحث في الأنشطة', 'البحث في الإثراءات', 'البحث في الواجبات', 'البحث في الاختبارات'], { root: scopeRoot, noChrome: true })
      || !!scopeRoot.querySelector('input[type="search"], input[placeholder*="بحث"]');
    if (!hasPickBtn && !hasEmptyMsg && !hasBackOrSearch) return null;
    for (const b of BANKS) {
      if (b.titles.some(title => nt.includes(nrm(title))) || (!onSched && b.urlRe.test(u))) {
        return b.k;
      }
    }
    const r = getRun();
    if (!onSched && r && r.currentAssignType && (hasPickBtn || hasEmptyMsg || hasBackOrSearch)) {
      return r.currentAssignType;
    }
    return null;
  }

  function fireOpenEvents(el) {
    if (!el) return;
    try { el.focus && el.focus(); } catch (e) {}
    try { el.scrollIntoView({ block: 'center' }); } catch (e) {}
    try {
      if (typeof el.click === 'function') {
        el.click();
        return;
      }
    } catch (e) {}
    const o = { bubbles: true, cancelable: true, view: (el.ownerDocument && el.ownerDocument.defaultView) || window };
    ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'].forEach(t => {
      try {
        const E = (t.startsWith('pointer') && o.view.PointerEvent) ? o.view.PointerEvent : o.view.MouseEvent;
        el.dispatchEvent(new E(t, o));
      } catch (e) {}
    });
  }

  function fireFullMouseSequence(el) {
    if (!el) return;
    try { el.focus && el.focus(); } catch (e) {}
    const o = { bubbles: true, cancelable: true, view: (el.ownerDocument && el.ownerDocument.defaultView) || window };
    ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'].forEach(t => {
      try {
        const E = (t.startsWith('pointer') && o.view.PointerEvent) ? o.view.PointerEvent : o.view.MouseEvent;
        el.dispatchEvent(new E(t, o));
      } catch (e) {}
    });
  }

  function triggerNativeAndJqueryChange(el, val) {
    if (!el) return;
    const doc = el.ownerDocument || document;
    const win = doc.defaultView || window;
    setNativeValue(el, val);
    try {
      const jq = win && (win.jQuery || win.$);
      if (jq && typeof jq === 'function') jq(el).val(val).trigger('change');
    } catch (e) {}
  }

  function isLikelyCustomChooseBox(el, doc) {
    if (!el || inApp(el) || el.tagName === 'OPTION' || el.tagName === 'SELECT') return false;
    if (!isVisible(el)) return false;
    const r = el.getBoundingClientRect();
    if (r.height < 24 || r.height > 92 || r.width < 68) return false;
    const t = txt(el).trim().replace(/\s+/g, ' ');
    if (!t || t.length > 48) return false;
    if (!/^(اختر|اختر\s|تحديد|select|choose)/i.test(t)) return false;
    // استبعاد العناصر الحاضنة التي تحتوي عنصر «اختر» أصغر أو select بداخلها
    if (el.querySelector && el.querySelector('select')) return false;
    const childMatch = Array.from(el.children).some(ch => isLikelyCustomChooseBox(ch, doc));
    if (childMatch) return false;
    return true;
  }

  function ddCandidates(root) {
    const r = root || document;
    const doc = r.nodeType === 9 ? r : (r.ownerDocument || document);
    const raw = [];
    const seen = new Set();
    const push = (el) => {
      if (!el || inApp(el) || seen.has(el) || el.tagName === 'OPTION') return;
      seen.add(el);
      raw.push(el);
    };
    // 1) عناصر القوائم القياسية الظاهرة (أو المخفية المربوطة بخيارات فعلية)
    r.querySelectorAll('select, [role="combobox"], [role="listbox"], button[aria-haspopup], .select2-selection, .vs__dropdown-toggle, .choices__inner, .ng-select-container, .dropdown-toggle, div[class*="dropdown"] > button, input[readonly]').forEach(el => {
      if (el.tagName === 'SELECT') {
        const hasRealOpts = Array.from(el.options || []).some(o => o.value && o.value !== '0' && !/اختر|تحديد|select/i.test(o.text));
        if (isVisible(el) || hasRealOpts) push(el);
      } else if (isVisible(el)) {
        push(el);
      }
    });
    // 2) عناصر «اختر ⌄» المخصصة (مثل واجهة مدرستي الحديثة)
    r.querySelectorAll('button, div, span, a, [role="button"], [tabindex]').forEach(el => {
      if (isLikelyCustomChooseBox(el, doc)) push(el);
    });
    // 3) إزالة التكرار لنفس المربع (مثل wrapper + inner button في نفس الموقع)
    const out = raw.filter((el, idx) => {
      const rectA = el.getBoundingClientRect();
      return !raw.some((other, oIdx) => {
        if (idx === oIdx) return false;
        if (el.tagName !== 'SELECT' && other.tagName === 'SELECT' && el.contains(other)) return true;
        if (el.tagName !== 'SELECT' && other.tagName !== 'SELECT' && el.contains(other)) return true;
        const rectB = other.getBoundingClientRect();
        if (rectA.width > 0 && rectB.width > 0 && Math.abs(rectA.top - rectB.top) < 8 && Math.abs(rectA.left - rectB.left) < 8 && rectA.width * rectA.height > rectB.width * rectB.height + 20) {
          return true;
        }
        return false;
      });
    });
    // 4) ترتيب من أعلى الصفحة لأسفلها حتى يُملأ المسار أولاً ثم الوحدة ثم الدرس
    out.sort((a, b) => {
      const ra = a.getBoundingClientRect();
      const rb = b.getBoundingClientRect();
      if (ra.top && rb.top && Math.abs(ra.top - rb.top) > 12) return ra.top - rb.top;
      return (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) ? -1 : 1;
    });
    return out;
  }

  function findLabelAnchoredDropdown(doc, keywords) {
    const d = doc || document;
    const ks = keywords.map(nrm);
    const labels = Array.from(d.querySelectorAll('label, span, div, p, h1, h2, h3, h4, h5, h6, strong, b'))
      .filter(el => !inApp(el) && el.children.length <= 3 && isVisible(el));
    const lbl = labels.find(el => {
      const t = nrm(txt(el)).replace(/\*/g, '');
      return t.length >= 3 && t.length <= 54 && ks.some(k => t === k || t.startsWith(k) || t.includes(k));
    });
    if (!lbl) return null;
    let scope = lbl.parentElement;
    for (let depth = 0; depth < 4 && scope && scope !== d.body; depth++) {
      const hiddenSel = Array.from(scope.querySelectorAll('select')).find(s => !inApp(s) && Array.from(s.options || []).some(o => o.value && o.value !== '0' && !/اختر|تحديد|select/i.test(o.text)));
      if (hiddenSel && isEmptyDD(hiddenSel)) return hiddenSel;
      const cands = ddCandidates(scope).filter(isEmptyDD);
      if (cands.length) return cands[0];
      const directChoose = Array.from(scope.querySelectorAll('[role="combobox"], [role="listbox"], button, [tabindex], input[readonly], div, span'))
        .find(el => !inApp(el) && el !== lbl && isVisible(el) && isEmptyDD(el) && (el.matches('[role="combobox"], [role="listbox"], button, input[readonly]') || isLikelyCustomChooseBox(el, d)));
      if (directChoose) return directChoose;
      scope = scope.parentElement;
    }
    return null;
  }

  function collectStep1DiagSnippet(doc, keywords) {
    try {
      const d = doc || document;
      const ks = (keywords || ['المسار التعليمي']).map(nrm);
      const lbl = Array.from(d.querySelectorAll('label, span, div, p, h1, h2, h3, h4, h5, h6, strong, b'))
        .find(el => !inApp(el) && el.children.length <= 3 && ks.some(k => nrm(txt(el)).includes(k)));
      const box = lbl ? (lbl.parentElement && lbl.parentElement.parentElement ? lbl.parentElement.parentElement : lbl.parentElement) : null;
      const fieldHtml = box ? String(box.outerHTML || '').replace(/\s+/g, ' ').slice(0, 1400) : 'NO_LABEL_FOUND';
      const sels = Array.from(d.querySelectorAll('select')).slice(0, 6).map(s => '<select id="' + (s.id || '') + '" name="' + (s.name || '') + '" opts=' + (s.options ? s.options.length : 0) + ' vis=' + isVisible(s) + '>').join(' ; ');
      const cands = ddCandidates(d).slice(0, 6).map(el => el.tagName + '[txt=' + txt(el).replace(/\s+/g, ' ').slice(0, 26) + '|empty=' + isEmptyDD(el) + ']').join(' ; ');
      return 'URL: ' + d.location.href + ' | SELECTS: ' + (sels || 'none') + ' | CANDS: ' + (cands || 'none') + ' | FIELD_HTML: ' + fieldHtml;
    } catch (e) {
      return 'DIAG_ERR: ' + (e && e.message);
    }
  }

  function isEmptyDD(el) {
    if (!el) return false;
    if (el.tagName === 'SELECT') {
      const opt = el.options && el.options[el.selectedIndex];
      return !el.value || el.value === '0' || !opt || /اختر|تحديد|select|choose/i.test(opt.text || '');
    }
    const t = (el.value || txt(el) || '').trim().replace(/\s+/g, ' ');
    return !t || /^(اختر|تحديد|choose|select)/i.test(t) || /اختر\s+(المسار|الوحده|الوحدة|الدرس)/.test(t);
  }
  function captionOf(el) {
    const doc = el.ownerDocument || document;
    const parts = [];
    const id = el.id || '';
    if (id) {
      const lb = doc.querySelector('label[for="' + id + '"]');
      if (lb) parts.push(txt(lb));
    }
    const labelledBy = el.getAttribute && el.getAttribute('aria-labelledby');
    if (labelledBy) {
      const lb2 = doc.getElementById(labelledBy);
      if (lb2) parts.push(txt(lb2));
    }
    let p = el.closest && el.closest('.form-group, .field, [class*="col-"], div');
    for (let i = 0; i < 2 && p; i++) {
      const lb = p.querySelector && p.querySelector('label');
      if (lb && !inApp(lb)) parts.push(txt(lb));
      if (p.previousElementSibling && /label|span|div|h\d/i.test(p.previousElementSibling.tagName) && txt(p.previousElementSibling).length < 50) {
        parts.push(txt(p.previousElementSibling));
      }
      p = p.parentElement;
    }
    if (el.tagName === 'SELECT' && el.options && el.options[0]) parts.push(el.options[0].text || '');
    parts.push(el.getAttribute('aria-label') || el.getAttribute('placeholder') || el.getAttribute('name') || el.getAttribute('title') || txt(el).slice(0, 32) || '');
    return parts.join(' ').trim();
  }
  const OPTION_SEL = 'li, [role="option"], [role="menuitem"], .dropdown-item, .select2-results__option, .vs__dropdown-option, .choices__item--choice, .ng-option, [class*="option"], [class*="menu-item"], [class*="listbox"] > *, [class*="dropdown-menu"] a, [class*="dropdown-menu"] button, [class*="dropdown-menu"] div, [class*="dropdown-menu"] span';
  function snapshot(doc) {
    const d = doc || document;
    const win = d.defaultView || window;
    const base = Array.from(d.querySelectorAll(OPTION_SEL)).filter(e => !inApp(e) && isVisible(e));
    // تتبع جميع القوائم المنبثقة (سواء CSS inline أو Tailwind absolute/fixed)
    d.querySelectorAll('ul, ol, [role="listbox"], [role="menu"], div, section').forEach(el => {
      if (inApp(el) || !isVisible(el)) return;
      const cls = String(el.className || '');
      const pos = win.getComputedStyle(el).position;
      if (pos === 'absolute' || pos === 'fixed' || /listbox|menu|dropdown|popover|popper|select|options/i.test(cls) || el.tagName === 'UL') {
        base.push(el);
      }
    });
    return new Set(base);
  }
  function collectOptions(before, ctrl, doc) {
    const d = doc || (ctrl && ctrl.ownerDocument) || document;
    const win = d.defaultView || window;
    if (ctrl && ctrl.tagName === 'SELECT') {
      return Array.from(ctrl.options)
        .filter(o => o.value && o.value !== '0' && !/اختر|تحديد|select/i.test(o.text))
        .map(o => ({ text: o.text.trim(), el: o, value: o.value }));
    }
    const isGoodOptText = (t) => t && t.length >= 2 && t.length <= 160 && !/^(اختر|بحث|إلغاء|الغاء|إغلاق|اغلاق|لا توجد|لا يوجد|مسار|الرجاء|التالي|التالى|حفظ|ابلاغ|إبلاغ)$/.test(t);
    const fresh = Array.from(d.querySelectorAll(OPTION_SEL))
      .filter(e => {
        if (inApp(e) || !isVisible(e) || before.has(e)) return false;
        if (ctrl && ctrl.contains && ctrl.contains(e)) return false;
        const t = txt(e).trim().replace(/\s+/g, ' ');
        if (!isGoodOptText(t)) return false;
        if (e.children.length > 0 && Array.from(e.children).some(ch => isVisible(ch) && txt(ch).trim() && !before.has(ch) && ch.matches && ch.matches(OPTION_SEL))) return false;
        return true;
      });
    if (fresh.length) {
      return fresh.map(e => ({ text: txt(e).trim().replace(/\s+/g, ' '), el: e }));
    }
    // خطة بديلة ذكية: فحص أي قائمة عائمة (Tailwind absolute/fixed أو Portal) ظهرت حديثاً بعد الضغط على «اختر»
    const portals = Array.from(d.querySelectorAll('ul, ol, [role="listbox"], [role="menu"], div, section')).filter(el => {
      if (inApp(el) || !isVisible(el) || before.has(el) || el === ctrl) return false;
      if (ctrl && ctrl.contains && ctrl.contains(el)) return false;
      const pos = win.getComputedStyle(el).position;
      const cls = String(el.className || '');
      return pos === 'absolute' || pos === 'fixed' || el.tagName === 'UL' || /listbox|menu|dropdown|popover|popper|options/i.test(cls);
    });
    const portalOpts = [];
    for (const pt of portals) {
      const leaves = Array.from(pt.querySelectorAll('li, button, a, [role="option"], [role="menuitem"], label, div, span, p')).filter(ch => {
        if (inApp(ch) || !isVisible(ch) || ch.children.length > 2) return false;
        if (Array.from(ch.children).some(gc => isVisible(gc) && txt(gc).trim() && isGoodOptText(txt(gc).trim().replace(/\s+/g, ' ')))) return false;
        const t = txt(ch).trim().replace(/\s+/g, ' ');
        return isGoodOptText(t);
      });
      leaves.forEach(e => portalOpts.push({ text: txt(e).trim().replace(/\s+/g, ' '), el: e }));
      if (portalOpts.length) break;
    }
    return portalOpts;
  }
  function closeDropdown(doc) {
    const d = doc || document;
    const win = d.defaultView || window;
    d.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    d.body && d.body.click && d.body.click();
  }
  async function openAndPick(ctrl, chooser, doc) {
    const d = doc || (ctrl && ctrl.ownerDocument) || document;
    if (!ctrl) return { text: '', options: [] };
    if (ctrl.tagName === 'SELECT') {
      const opts = collectOptions(new Set(), ctrl, d);
      if (!opts.length) return { text: '', options: [] };
      const chosen = chooser(opts) || opts[0];
      triggerNativeAndJqueryChange(ctrl, chosen.value);
      await sleep(120);
      return { text: chosen.text, options: opts };
    }
    const before = snapshot(d);
    fireOpenEvents(ctrl);
    let opts = await waitFor(() => {
      const o = collectOptions(before, ctrl, d);
      return o.length ? o : null;
    }, 1300, 80);
    if (!opts || !opts.length) {
      fireFullMouseSequence(ctrl);
      opts = await waitFor(() => {
        const o = collectOptions(before, ctrl, d);
        return o.length ? o : null;
      }, 1100, 80);
    }
    if ((!opts || !opts.length) && ctrl.querySelector) {
      const icon = ctrl.querySelector('svg, i, span:last-child');
      if (icon) fireOpenEvents(icon);
      opts = await waitFor(() => {
        const o = collectOptions(before, ctrl, d);
        return o.length ? o : null;
      }, 1000, 80);
    }
    if (!opts || !opts.length) { closeDropdown(d); return { text: '', options: [] }; }
    const chosen = chooser(opts) || opts[0];
    fireOpenEvents(chosen.el);
    await sleep(140);
    if (isEmptyDD(ctrl) && chosen.el.isConnected) {
      fireFullMouseSequence(chosen.el);
      await sleep(140);
    }
    return { text: chosen.text, options: opts };
  }

  function radioItems() {
    return Array.from(document.querySelectorAll('input[type="radio"]'))
      .filter(r => !inApp(r))
      .map(r => {
        const lb = (r.id && document.querySelector('label[for="' + r.id + '"]')) || r.closest('label') || (r.nextElementSibling && /label|span|div/i.test(r.nextElementSibling.tagName) ? r.nextElementSibling : null) || r.parentElement;
        return { input: r, el: lb || r, label: nrm(txt(lb || r)) };
      });
  }
  function scoreTeachingModeRadio(labelNorm, wantAsync) {
    const t = String(labelNorm || '');
    if (!t) return 0;
    if (wantAsync) {
      if (t.includes('غيرمتزامن')) return 100;
      if (t.includes('عنبعد') && !t.includes('حضوري')) return 70;
      return 0;
    }
    const isRemote = t.includes('غيرمتزامن') || t.includes('عنبعد') || t.includes('تيمز');
    if (t.includes('حضوري') && t.includes('متزامن') && !isRemote) return 100;
    if ((t.includes('حضوري') || t.includes('فيالمدرسه')) && !isRemote) return 80;
    if (t.includes('متزامن') && !isRemote && !t.includes('افتراضي')) return 60;
    if (t.includes('متزامن') && !t.includes('غيرمتزامن')) return 30;
    return 0;
  }
  async function setBestRadio(scoreFn) {
    const items = radioItems();
    let best = null;
    for (const it of items) {
      const sc = scoreFn(it.label);
      if (sc > 0 && (!best || sc > best.sc)) best = { sc, hit: it };
    }
    if (!best) return false;
    const hit = best.hit;
    if (!hit.input.checked) {
      hardClick(hit.el);
      await sleep(60);
      if (!hit.input.checked) { hardClick(hit.input); await sleep(60); }
      if (!hit.input.checked) {
        try { hit.input.checked = true; hit.input.dispatchEvent(new Event('input', { bubbles: true })); hit.input.dispatchEvent(new Event('change', { bubbles: true })); } catch (e) {}
      }
    }
    return !!hit.input.checked;
  }
  function pickFieldValFromDoc(docOrForm, nameRe, scoreFn, fallbackVal) {
    let best = null;
    const radios = Array.from(docOrForm.querySelectorAll('input[type="radio"]'))
      .filter(r => nameRe.test(String(r.name || '')));
    for (const r of radios) {
      const lb = (r.id && docOrForm.querySelector('label[for="' + r.id + '"]'))
        || r.closest('label')
        || (r.nextElementSibling && /label|span|div/i.test(r.nextElementSibling.tagName) ? r.nextElementSibling : null)
        || r.parentElement;
      const sc = scoreFn(nrm(txt(lb || r)));
      if (sc > 0 && (!best || sc > best.sc)) best = { sc, value: String(r.value || '') };
    }
    if (best) return best.value;
    const selects = Array.from(docOrForm.querySelectorAll('select'))
      .filter(s => nameRe.test(String(s.name || '')));
    for (const sel of selects) {
      for (const opt of Array.from(sel.options || [])) {
        const sc = scoreFn(nrm(opt.textContent || ''));
        if (sc > 0 && (!best || sc > best.sc)) best = { sc, value: String(opt.value || '') };
      }
    }
    return best ? best.value : fallbackVal;
  }
  async function setRadio(test) {
    const items = radioItems();
    const hit = items.find(i => test(i.label));
    if (!hit) return false;
    if (!hit.input.checked) {
      hardClick(hit.el);
      await sleep(60);
      if (!hit.input.checked) { hardClick(hit.input); await sleep(60); }
      if (!hit.input.checked) {
        try { hit.input.checked = true; hit.input.dispatchEvent(new Event('input', { bubbles: true })); hit.input.dispatchEvent(new Event('change', { bubbles: true })); } catch (e) {}
      }
    }
    return !!hit.input.checked;
  }

  function getHeads() {
    const map = [
      ['obj', ['الأهداف التي سيكتسبها الطالب في الدرس', 'الأهداف السلوكية', 'الأهداف', 'الاهداف']],
      ['content', ['قم بتحديد المحتوى الرقمي المرتبط بالدرس', 'المحتوى الرقمي المرتبط بالدرس', 'المحتوى الرقمي', 'المحتوى', 'المحتوي']],
      ['strat', ['استراتيجيات التدريس', 'الاستراتيجيات']],
      ['tools', ['الوسائل التعليمية', 'الوسائل']],
      ['intro', ['التهيئة', 'التمهيد']],
      ['vocab', ['المفردات']],
      ['think', ['مهارات التفكير']],
      ['closure', ['اغلاق الدرس', 'إغلاق الدرس']],
      ['notes', ['تعليمات المعلم', 'ملاحظات المعلم', 'ملاحظات']]
    ];
    const out = [];
    for (const pair of map) {
      const el = findLabelEl(pair[1], { extra: 65, maxLen: 95, contains: true });
      if (el && !out.some(x => x.el === el)) out.push({ key: pair[0], el });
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
  async function selectObjectives(cfg) {
    let items = secItems('obj');
    if (!items.length) {
      const heads = getHeads();
      const lo = heads.find(h => h.key === 'obj');
      const hi = heads.find(h => h.key === 'content') || heads.find(h => h.key === 'strat');
      if (lo) {
        items = checkItems().filter(it =>
          (lo.el.compareDocumentPosition(it.input) & Node.DOCUMENT_POSITION_FOLLOWING) &&
          (!hi || (hi.el.compareDocumentPosition(it.input) & Node.DOCUMENT_POSITION_PRECEDING)));
      }
    }
    const limit = Number(cfg && cfg.objectivesCount) || 0;
    if (items.length) {
      const want = limit > 0 ? items.slice(0, limit) : items;
      let count = 0;
      for (const it of want) {
        guard();
        if (!isCbChecked(it)) await setCheck(it);
        if (isCbChecked(it)) count++;
      }
      return count;
    }
    // بديل أمان إذا لم يُطابق عنوان الأهداف: تحديد مربعات اختيار غير مرتبطة بالاستراتيجيات أو الوسائل
    const fallbackObjs = checkItems().filter(it => isVisible(it.input) && !/استراتيج|وسيل|كتاب|سبور|عرض|ذاتي|اكتشاف|تعاوني/.test(nrm(it.label)));
    const wantFb = limit > 0 ? fallbackObjs.slice(0, limit) : fallbackObjs.slice(0, 1);
    let fbCount = 0;
    for (const it of wantFb) {
      if (!isCbChecked(it)) await setCheck(it);
      if (isCbChecked(it)) fbCount++;
    }
    return fbCount;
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
    const ms = Array.from(document.querySelectorAll('.modal.show, .modal.in, .modal[style*="block"], .modal[style*="flex"], .offcanvas.show, dialog[open], [role="dialog"], [aria-modal="true"], [data-headlessui-state="open"], [class*="drawer"][class*="show"], [class*="drawer"][class*="open"], [class*="sidebar"][class*="show"]')).filter(e => !inApp(e) && isVisible(e));
    if (ms.length) return ms[ms.length - 1];
    // دعم النوافذ العائمة المبنية بـ Tailwind (fixed inset / z-index مرتفع بدون role="dialog")
    const fixedDialogs = Array.from(document.querySelectorAll('div, section, aside')).filter(el => {
      if (inApp(el) || !isVisible(el)) return false;
      if (/^(HEADER|NAV|FOOTER)$/i.test(el.tagName)) return false;
      const cls = String(el.className || '');
      if (/access|toast|tooltip/i.test(cls)) return false;
      const cs = window.getComputedStyle(el);
      if (cs.position !== 'fixed') return false;
      const z = parseInt(cs.zIndex || '0', 10);
      if (isNaN(z) || z < 20) return false;
      const r = el.getBoundingClientRect();
      if (r.width < 250 || r.height < 150) return false;
      if (r.height < 95 && r.width > window.innerWidth * 0.8) return false;
      const hasControls = el.querySelectorAll('input, select, textarea, button').length >= 2;
      return hasControls;
    });
    return fixedDialogs.length ? fixedDialogs[fixedDialogs.length - 1] : null;
  }

  // ---------- محرك الذكاء التلقائي: اختيار المسار والوحدة والدرس بدون إدخال يدوي ----------
  const SUBJECT_ALIASES = [
    ['انجليزي', ['انجليزيه', 'english', 'لغه انجليزيه']],
    ['قران', ['تفسير', 'قران كريم', 'تحفيظ']],
    ['اسلاميه', ['دراسات اسلاميه', 'توحيد', 'فقه', 'حديث']],
    ['اجتماعيات', ['دراسات اجتماعيه', 'تاريخ', 'جغرافيا', 'مواطنه']],
    ['رقميه', ['مهارات رقميه', 'تقنيه رقميه', 'حاسب']],
    ['لغتي', ['لغتي خالده', 'كفايات لغويه', 'لغه عربيه']],
    ['رياضيات', ['رياضيات']],
    ['علوم', ['علوم', 'فيزياء', 'كيمياء', 'احياء']]
  ];
  const GRADE_TOKENS = [
    { level: 1, words: ['اول', 'الاول', '1', '١'] },
    { level: 2, words: ['ثاني', 'الثاني', '2', '٢'] },
    { level: 3, words: ['ثالث', 'الثالث', '3', '٣'] },
    { level: 4, words: ['رابع', 'الرابع', '4', '٤'] },
    { level: 5, words: ['خامس', 'الخامس', '5', '٥'] },
    { level: 6, words: ['سادس', 'السادس', '6', '٦'] }
  ];
  const STOP_WORDS = new Set(['من','في','على','الى','عن','مع','هذا','هذه','درس','الدرس','وحده','الوحده','مراجعه','حل','تمارين','انشطه','شرح','عام','مقدمه','تمهيد','الفصل','الاول','الثاني','الثالث']);

  function smartKeywords(str) {
    return String(str || '')
      .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
      .replace(/[إأآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
      .replace(/[^\u0621-\u064Aa-zA-Z0-9\s]/g, ' ')
      .split(/\s+/)
      .map(w => w.trim().toLowerCase().replace(/^ال/, ''))
      .filter(w => w.length >= 2 && !STOP_WORDS.has(w));
  }
  function getAcademicWeekNum(hijriDate, cfg) {
    const d = normHijri(hijriDate || getWeekDatesMap(currentWeekOffset)['الأحد']);
    const total = Math.max(cfg.termTotalWeeks || 13, 6);
    for (let w = 1; w <= total; w++) {
      const r = getAcademicWeekRange(cfg.termStartGregorian, w, cfg);
      if (r.startHijri && r.endHijri && d >= r.startHijri && d <= r.endHijri) return w;
    }
    return 1;
  }
  function getSmartHist() { return safeParse(getState(K_SMART_HIST), {}); }
  function saveSmartHist(h) { setState(K_SMART_HIST, JSON.stringify(h)); }
  function getWeekSync() { return safeParse(getState(K_WEEK_SYNC), {}); }
  function saveWeekSync(s) { setState(K_WEEK_SYNC, JSON.stringify(s)); }
  function getSectionHistKey(ctx, slot) {
    const g = slot && slot.gradeName && slot.gradeName !== '—' ? nrm(slot.gradeName) : 'all';
    const sec = slot && slot.sectionCode && slot.sectionCode !== '—' ? nrm(slot.sectionCode) : 'all';
    return (ctx.pathKey || 'default') + '|' + g + '|' + sec;
  }
  function getGradeGroupKey(ctx, slot, weekKey) {
    const g = slot && slot.gradeName && slot.gradeName !== '—' ? nrm(slot.gradeName) : 'all';
    return (ctx.pathKey || 'default') + '|' + g + '|' + (weekKey || currentWeekKey());
  }
  function detectGradeLevel(text) {
    const t = toAsciiDigits(String(text || '')).replace(/[إأآٱ]/g, 'ا').replace(/ة/g, 'ه');
    for (const gt of GRADE_TOKENS) {
      if (gt.words.some(w => new RegExp('(?:^|\\s|/|-)' + w + '(?:$|\\s|/|-)', 'i').test(t))) return gt.level;
    }
    return 0;
  }
  function scorePath(opts, slot, template) {
    const gRaw = slot ? (slot.gradeName || '') : '';
    const g = nrm(gRaw);
    const gLvl = detectGradeLevel(gRaw + ' ' + (slot ? slot.subjectName : ''));
    const sName = slot ? (slot.subjectName || '') : '';
    const subj = nrm(sName).replace(/^ال/, '');
    const hint = template && template.pathHint ? nrm(template.pathHint) : '';
    const mem = safeParse(getState(K_PATHMEM), {})[nrm(sName + gRaw)];
    const sAliases = SUBJECT_ALIASES.find(pair => pair[1].some(a => subj.includes(nrm(a).replace(/^ال/, ''))));
    let best = null;
    for (const o of opts) {
      const t = nrm(o.text);
      const tLvl = detectGradeLevel(o.text);
      let sc = 0;
      if (hint && (t === hint || t.includes(hint) || hint.includes(t))) sc += 30;
      if (subj && t.includes(subj)) sc += 12;
      if (sAliases && sAliases[1].some(a => t.includes(nrm(a).replace(/^ال/, '')))) sc += 9;
      if (/ثانوي/.test(g) && /ثانوي/.test(t)) sc += 6;
      if (/متوسط/.test(g) && /متوسط/.test(t)) sc += 6;
      if (/ابتدائ/.test(g) && /ابتدائ/.test(t)) sc += 6;
      if (gLvl && tLvl && gLvl === tLvl) sc += 7;
      if (gLvl && tLvl && gLvl !== tLvl) sc -= 4;
      if (mem && t === mem) sc += 8;
      // مطابقة كلمات إضافية من اسم المادة
      smartKeywords(sName).forEach(k => { if (t.includes(k)) sc += 3; });
      if (!best || sc > best.sc) best = { o, sc };
    }
    return best || { o: opts[0], sc: 0 };
  }
  function getSessionNumInWeekForSlot(slot) {
    if (!slot) return 0;
    const sameSec = liveSlots
      .filter(s => s.subjectName === slot.subjectName && s.gradeName === slot.gradeName && s.sectionCode === slot.sectionCode)
      .sort((a, b) => {
        const da = WEEK_DAYS.findIndex(d => d.key === a.dayName);
        const db = WEEK_DAYS.findIndex(d => d.key === b.dayName);
        return da !== db ? da - db : a.periodOrder - b.periodOrder;
      });
    const idx = sameSec.findIndex(s => s.id === slot.id);
    return idx >= 0 ? idx : 0;
  }
  function chooseFor(kind, opts, slot, ctx, cfg, tpl, curMatch) {
    if (kind === 'path') {
      const b = scorePath(opts, slot, tpl);
      ctx.pathKey = nrm(b.o.text);
      return b.o;
    }
    const mode = cfg.lessonMode || 'smart';
    const curRule = (curMatch && curMatch.rule) || null;
    const weekKey = currentWeekKey();
    const secKey = getSectionHistKey(ctx, slot);
    const smartAll = getSmartHist();
    const secHist = smartAll[secKey] || (getHist()[ctx.pathKey]) || { units: {}, unitDone: [], unitCounts: {} };
    const groupKey = getGradeGroupKey(ctx, slot, weekKey);
    const weekEntries = (getWeekSync()[groupKey]) || [];
    const sessIdx = getSessionNumInWeekForSlot(slot);

    if (kind === 'unit') {
      ctx.unitOptsCount = opts.length;
      if (tpl && tpl.unitHint) {
        const hit = opts.find(o => nrm(o.text).includes(nrm(tpl.unitHint)) || nrm(tpl.unitHint).includes(nrm(o.text)));
        if (hit) { ctx.matchReason = 'قالب محفوظ'; return hit; }
      }
      if (curRule && curRule.unitName) {
        const hit = opts.find(o => nrm(o.text).includes(nrm(curRule.unitName)) || nrm(curRule.unitName).includes(nrm(o.text)));
        if (hit) { ctx.matchReason = curMatch.label; return hit; }
      }
      if (mode === 'first') { ctx.matchReason = 'أول وحدة'; return opts[0]; }

      // الوضع الذكي التلقائي: مطابقة الشعب الأخرى في نفس الأسبوع ← متابعة الشعبة ← مواءمة الأسبوع الدراسي
      if (mode === 'smart') {
        const sibForSession = weekEntries.find(e => e.sessIdx === sessIdx && e.unit);
        if (sibForSession && sibForSession.section !== (slot ? slot.sectionCode : '')) {
          const sibUnit = opts.find(o => nrm(o.text) === nrm(sibForSession.unit));
          if (sibUnit) { ctx.smartSibling = sibForSession; ctx.matchReason = 'ذكي: مطابقة شعبة ' + (sibForSession.section || 'أخرى') + ' هذا الأسبوع'; return sibUnit; }
        }
        const hasHistory = Object.keys(secHist.units || {}).length > 0;
        if (hasHistory) {
          const done = new Set(secHist.unitDone || []);
          const notDone = opts.filter(o => !done.has(nrm(o.text)));
          const last = secHist.lastUnit ? nrm(secHist.lastUnit) : '';
          const pick = notDone.find(o => nrm(o.text) === last) || notDone[0] || opts[opts.length - 1];
          ctx.matchReason = (last && nrm(pick.text) !== last) ? 'ذكي: انتقال تلقائي للوحدة التالية' : 'ذكي: استكمال الوحدة الحالية للشعبة';
          return pick;
        }
        const wkNum = getAcademicWeekNum(slot ? slotHijriDate(slot.dayName) : '', cfg);
        const totalWks = Math.max(cfg.termTotalWeeks || 13, 6);
        if (wkNum > 1 && opts.length > 1) {
          const uIdx = Math.min(opts.length - 1, Math.max(0, Math.floor(((wkNum - 1) / totalWks) * opts.length)));
          ctx.matchReason = 'ذكي: مواءمة الأسبوع الدراسي ' + wkNum;
          return opts[uIdx];
        }
        ctx.matchReason = 'ذكي: بداية الوحدة الأولى';
        return opts[0];
      }

      const done = new Set(secHist.unitDone || []);
      const notDone = opts.filter(o => !done.has(nrm(o.text)));
      const last = secHist.lastUnit ? nrm(secHist.lastUnit) : '';
      return notDone.find(o => nrm(o.text) === last) || notDone[0] || opts[0];
    }

    if (kind === 'lesson') {
      ctx.lessonOpts = opts.map(o => nrm(o.text));
      if (tpl && tpl.lessonHint) {
        const hit = opts.find(o => nrm(o.text).includes(nrm(tpl.lessonHint)) || nrm(tpl.lessonHint).includes(nrm(o.text)));
        if (hit) { ctx.matchReason = 'قالب محفوظ'; return hit; }
      }
      if (curRule && curRule.lessonName) {
        const hit = opts.find(o => nrm(o.text).includes(nrm(curRule.lessonName)) || nrm(curRule.lessonName).includes(nrm(o.text)));
        if (hit) { ctx.matchReason = curMatch.label; return hit; }
      }
      if (mode === 'first') { ctx.matchReason = 'أول درس'; return opts[0]; }

      const used = (secHist.units && secHist.units[nrm(ctx.unit || '')]) || [];
      if (mode === 'smart') {
        if (ctx.smartSibling && ctx.smartSibling.lesson) {
          const sibLesson = opts.find(o => nrm(o.text) === nrm(ctx.smartSibling.lesson));
          if (sibLesson) { ctx.matchReason = 'ذكي: نفس درس شعبة ' + (ctx.smartSibling.section || 'أخرى') + ' هذا الأسبوع'; return sibLesson; }
        }
        const nextUnused = opts.find(o => !used.includes(nrm(o.text)));
        if (used.length > 0 && nextUnused) {
          ctx.matchReason = 'ذكي: الدرس التالي للشعبة ' + (slot && slot.sectionCode !== '—' ? slot.sectionCode : '');
          return nextUnused;
        }
        if (used.length === 0) {
          const wkNum = getAcademicWeekNum(slot ? slotHijriDate(slot.dayName) : '', cfg);
          const totalWks = Math.max(cfg.termTotalWeeks || 13, 6);
          const uCount = Math.max(ctx.unitOptsCount || 1, 1);
          if (wkNum > 1 && uCount === 1 && opts.length > 1) {
            const lIdx = Math.min(opts.length - 1, Math.max(0, Math.floor(((wkNum - 1) / totalWks) * opts.length)));
            ctx.matchReason = 'ذكي: مواءمة الأسبوع الدراسي ' + wkNum;
            return opts[lIdx];
          }
          ctx.matchReason = ctx.matchReason || 'ذكي: أول درس متاح في الوحدة';
          return opts[0];
        }
        return opts[opts.length - 1];
      }

      if (mode === 'same' && secHist.lastLesson) {
        const same = opts.find(o => nrm(o.text) === nrm(secHist.lastLesson));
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
    const fastDelay = isBgRunning() ? 110 : Math.min(cfg.stepDelayMs || 160, 220);
    const attempts = (run.step1Attempts || 0) + 1;
    run = patchRun({ step1Attempts: attempts });
    if (attempts > 3) {
      saveLastDiag(collectStep1DiagSnippet(document, ['المسار التعليمي', 'مسار الدرس']));
      abortRun('تعذّر إكمال حقول المسار والوحدة والدرس — اضغط «نسخ التشخيص»', 'error', false, { reasonCode: 'dd_missing' });
      return;
    }
    const slot = liveSlots.find(s => s.id === run.slotId) || null;
    const ctx = run.ctx || {};
    const curMatch = slot ? resolveCurriculumMatch(slot, slotHijriDate(slot.dayName), cfg) : { rule: null, reason: 'fallback', label: '' };
    setStep(1);
    engineSay(curMatch.rule ? ('توزيع المنهج: ' + curMatch.rule.lessonName) : 'اختيار المسار والوحدة والدرس…');
    await waitFor(() => ddCandidates(document).length || radioItems().length || findLabelAnchoredDropdown(document, ['المسار التعليمي']), 9000, 80);
    await sleep(fastDelay);

    // القوائم في مدرستي تتدرج عمودياً تحت «المسار التعليمي للحصة»: (1 المسار ← 2 الوحدة ← 3 الدرس)
    let passFails = 0;
    for (let pass = 0; pass < 7; pass++) {
      guard();
      let empties = ddCandidates(document).filter(isEmptyDD);
      if (!empties.length && pass > 0 && (!ctx.unit || !ctx.lesson)) {
        // انتظار تحديث القوائم التابعة (الوحدة / الدرس) بعد اختيار القائمة السابقة
        await waitFor(() => ddCandidates(document).filter(isEmptyDD).length > 0, 2400, 80);
        empties = ddCandidates(document).filter(isEmptyDD);
      }
      if (!empties.length) break;

      const ctrl = empties[0];
      const cap = captionOf(ctrl);
      const explicitKind = /وحده/.test(nrm(cap)) ? 'unit' : /درس/.test(nrm(cap)) && !/مسار/.test(nrm(cap)) ? 'lesson' : '';
      const kind = explicitKind || (!ctx.path ? 'path' : !ctx.unit ? 'unit' : !ctx.lesson ? 'lesson' : 'other');

      if (kind === 'unit' || kind === 'lesson') setStep(2);
      engineSay(kind === 'path' ? 'اختيار المسار…' : kind === 'unit' ? 'اختيار الوحدة…' : kind === 'lesson' ? 'اختيار الدرس…' : 'اختيار الحقل…');

      if (ctrl.tagName === 'SELECT') {
        await waitFor(() => collectOptions(new Set(), ctrl, document).length > 0, 3000, 80);
      }

      let res = { text: '', options: [] };
      let activeCtrl = ctrl;
      for (let t = 0; t < 3; t++) {
        guard();
        res = await openAndPick(activeCtrl, (opts) => chooseFor(kind, opts, slot, ctx, cfg, tpl, curMatch), document);
        if (res.text) break;
        await sleep(260);
        const freshEmpties = ddCandidates(document).filter(isEmptyDD);
        if (freshEmpties[0]) activeCtrl = freshEmpties[0];
      }

      if (!res.text) {
        if (++passFails >= 2) break;
        continue;
      }
      passFails = 0;
      if (kind !== 'other') ctx[kind] = res.text;
      if (kind === 'lesson') {
        ctx.lessonOpts = res.options.map(o => nrm(o.text));
      } else if (kind === 'path') {
        const mem = safeParse(getState(K_PATHMEM), {});
        mem[nrm((slot ? slot.subjectName : '') + (slot ? slot.gradeName : ''))] = nrm(res.text);
        setState(K_PATHMEM, JSON.stringify(mem));
      }
      patchRun({ ctx });
      engineSay((kind === 'path' ? 'المسار: ' : kind === 'unit' ? 'الوحدة: ' : kind === 'lesson' ? 'الدرس: ' : '') + res.text);
      await sleep((kind === 'path' || kind === 'unit') ? 280 : fastDelay);
    }

    // ضبط أزرار الاختيار (نوع الحصة، نمط التعليم، مصدر الحصة)
    setStep(3);
    const wantAsync = Boolean(tpl && tpl.teachingMode === 'async');
    engineSay(wantAsync ? 'ضبط نمط التعليم (غير متزامن)…' : 'ضبط نمط التعليم (حضوري متزامن)…');
    await setRadio(t => t === 'درس');
    await setBestRadio(t => scoreTeachingModeRadio(t, wantAsync));
    await setRadio(t => t.includes('انشاءجديد'));
    await sleep(140);

    // حاجز أمان مهم: التأكد من تعبئة المسار وأي قائمة «اختر» مطلوبة قبل الضغط على «التالي»
    const remainingEmpties = ddCandidates(document).filter(isEmptyDD);
    const topDD = ddCandidates(document)[0];
    const pathMissing = !ctx.path && (!topDD || isEmptyDD(topDD));
    const hasPathWarn = nrm(pageBodyText()).includes('لايمكنتركحقلمسار');
    if (pathMissing || hasPathWarn || remainingEmpties.length > 0) {
      if (attempts < 3) {
        engineSay('إعادة التحقق من القوائم المطلوبة…');
        await sleep(260);
        return;
      }
      saveLastDiag(collectStep1DiagSnippet(document, ['المسار التعليمي', 'مسار الدرس']));
      abortRun('بقيت قائمة فارغة («اختر») في الخطوة الأولى — اضغط «نسخ التشخيص»', 'warn', false, { reasonCode: 'dd_missing' });
      return;
    }

    patchRun({ ctx });
    const next = findBtn(['التالي', 'التالى'], { exact: true }) || findBtn(['التالي']);
    if (!next) { engineSay('لم أجد زر «التالي»'); return; }
    engineSay('الانتقال للأهداف والمحتوى…');
    hardClick(next);
    const moved = await waitFor(() => isLessonPrepStep2(), 9000, 80);
    if (moved) {
      patchRun({ step1Attempts: 0, sawStep2: true });
    } else if (nrm(pageBodyText()).includes('الرجاءتعبئهالحقولالمطلوبه')) {
      saveLastDiag(collectStep1DiagSnippet(document, ['المسار التعليمي', 'مسار الدرس']));
      abortRun('رفضت المنصة الانتقال لوجود حقل مطلوب فارغ — اضغط «نسخ التشخيص»', 'warn', false, { reasonCode: 'dd_missing' });
    }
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
    const cbs = secItems('content');
    if (cbs.length) {
      if (!cbs.some(isCbChecked)) await setCheck(cbs[0]);
      return;
    }
    if (h) {
      const radios = radioItems().filter(r => sectionOf(r.input, heads) === 'content');
      if (radios.length && !radios.some(r => r.input.checked)) {
        await setRadio(l => radios.some(r => r.label === l));
        return;
      }
    }
    if (run.contentClicked) return;
    const tile = h
      ? Array.from(document.querySelectorAll('div,span,label,button,a,li')).find(e =>
          !inApp(e) && isVisible(e) && sectionOf(e, heads) === 'content' && e.children.length <= 3 && !/اضافه|حفظ|السابق|الغاء|معاينه/.test(nrm(txt(e))) && (nrm(txt(e)) === 'الدرس' || e.hasAttribute('onclick') || e.classList.contains('card') || e.tagName === 'LI'))
      : Array.from(document.querySelectorAll('div,span,label,button,a,li')).find(e =>
          !inApp(e) && isVisible(e) && e.children.length <= 2 && nrm(txt(e)) === 'الدرس');
    if (tile) { hardClick(tile); patchRun({ contentClicked: true }); await sleep(600); }
  }

  function hasModalControls(root) {
    if (!root) return false;
    const hasInputs = Array.from(root.querySelectorAll('input, select, textarea')).some(x => !inApp(x) && (x.type || '').toLowerCase() !== 'hidden' && isVisible(x));
    if (hasInputs) return true;
    return Array.from(root.querySelectorAll('button, a, input[type="submit"], input[type="button"], [role="button"]')).some(b => {
      if (inApp(b) || !isVisible(b)) return false;
      if (b.matches('.btn-close, [data-bs-dismiss="modal"], [data-dismiss="modal"]')) return false;
      return Boolean(getControlLabel(b));
    });
  }
  function resolveModalWorkTarget(cm) {
    if (!cm) return null;
    const iframes = Array.from(cm.querySelectorAll('iframe'));
    for (const ifr of iframes) {
      if (inApp(ifr)) continue;
      try {
        const doc = ifr.contentDocument || (ifr.contentWindow && ifr.contentWindow.document);
        if (doc && doc.body && (doc.readyState === 'complete' || hasModalControls(doc.body)) && hasModalControls(doc.body)) {
          return { root: doc.body, doc, outerModal: cm, iframe: ifr };
        }
      } catch (e) {}
    }
    if (hasModalControls(cm)) {
      return { root: cm, doc: cm.ownerDocument || document, outerModal: cm, iframe: null };
    }
    const hosts = Array.from(cm.querySelectorAll('*')).filter(el => el.shadowRoot);
    for (const h of hosts) {
      if (hasModalControls(h.shadowRoot)) {
        return { root: h.shadowRoot, doc: cm.ownerDocument || document, outerModal: cm, iframe: null };
      }
    }
    return null;
  }
  function describeModalDiag(cm) {
    if (!cm) return 'NO_MODAL';
    const iframes = Array.from(cm.querySelectorAll('iframe')).map(ifr => {
      let innerInfo = 'crossOrigin';
      try {
        const d = ifr.contentDocument;
        if (d && d.body) innerInfo = 'ready=' + d.readyState + ',inps=' + d.body.querySelectorAll('input:not([type="hidden"]),select,textarea').length + ',btns=' + d.body.querySelectorAll('button,input[type="submit"],a').length;
        else innerInfo = 'noDoc';
      } catch (e) {}
      return (ifr.id || '') + '[vis=' + isVisible(ifr) + '|src=' + String(ifr.getAttribute('src') || '').slice(0, 80) + '|' + innerInfo + ']';
    }).join(' ; ');
    const cleanHtml = (html) => String(html || '').replace(/<svg[\s\S]*?<\/svg>/gi, '<svg/>').replace(/<style[\s\S]*?<\/style>/gi, '<style/>').replace(/\s+/g, ' ');
    const bodyEl = cm.querySelector('.modal-body') || cm;
    return 'IFRAMES: ' + (iframes || 'none') + ' | BODY: ' + cleanHtml(bodyEl.innerHTML).slice(0, 750) + ' | SHELL: ' + cleanHtml(cm.innerHTML).slice(0, 450);
  }

  async function fillModal(modal, run, cfg, tpl, isInlineBox) {
    engineSay(isInlineBox ? 'اختيار وتعبئة المرفق داخل الصفحة…' : 'انتظار وتعبئة نافذة الإضافة تلقائياً…');
    const M = () => (modal && modal.isConnected ? modal : (isInlineBox ? document.body : (findTopModal() || modal)));
    let target = null;
    if (!isInlineBox) {
      target = await waitFor(() => resolveModalWorkTarget(M()), 12000, 140);
      await sleep(260);
      if (!target) target = resolveModalWorkTarget(M());
    } else {
      await sleep(320);
      target = { root: M(), doc: (M() && M().ownerDocument) || document, outerModal: M(), iframe: null };
    }
    const outerM = (target && target.outerModal) || M();
    let workRoot = (target && target.root) || outerM;
    let workDoc = (target && target.doc) || (outerM && outerM.ownerDocument) || document;
    const allSearchRoots = () => (workRoot && outerM && workRoot !== outerM) ? [workRoot, outerM] : [workRoot || outerM];
    const collectActionBtns = () => {
      const list = [];
      for (const r of allSearchRoots()) {
        if (!r || !r.querySelectorAll) continue;
        r.querySelectorAll('button,a,input[type="submit"],input[type="button"],[role="button"]').forEach(b => {
          if (!inApp(b) && !inPageChrome(b) && isVisible(b) && !list.includes(b)) list.push(b);
        });
      }
      return list;
    };
    const closeModalSafe = () => {
      if (isInlineBox) return;
      const btns = Array.from(outerM.querySelectorAll('button,a,[role="button"]')).filter(isVisible);
      const cls = btns.find(b => b.matches('.btn-close, [data-bs-dismiss="modal"], [data-dismiss="modal"]') || /اغلاق|الغاء|رجوع|عوده/.test(nrm(getControlLabel(b))) || (b.getAttribute('aria-label') || '').toLowerCase() === 'close' || nrm(txt(b)) === '×' || nrm(txt(b)) === '✕');
      if (cls) hardClick(cls);
      else document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    };

    // إذا كانت النافذة تتيح اختياراً من البنك أو قائمة جاهزة (مثل بنك الواجبات أو الإثراءات)
    const preBtns = collectActionBtns();
    const bankEntry = preBtns.find(b => /منالبنك|بنكالواجبات|بنكالاثراءات|بنكالانشطه|بنكالاختبارات|اختيارواجب|اختياراثراء/.test(nrm(getControlLabel(b))));
    if (bankEntry) {
      appendAssignLog('fm:bankEntry(' + getControlLabel(bankEntry).slice(0, 20) + ')');
      hardClick(bankEntry);
      await sleep(500);
      if (currentBank() || (!isInlineBox && !findTopModal())) return false;
    }

    const daysAhead = Math.max(1, Number(cfg.assignmentDaysAhead) || 3);
    const nowDate = new Date();
    const dueDate = new Date(); dueDate.setDate(dueDate.getDate() + daysAhead);
    const formatDateForInput = (dt, rawVal, ty, isHijriHint) => {
      const v = String(rawVal || '').trim();
      const useHijri = isHijriHint || /^14\d{2}[\/\-]/.test(v) || /[\/\-]14\d{2}$/.test(v);
      if (useHijri) {
        const hStr = formatHijriDate(dt); // YYYY/MM/DD
        const hp = hStr.split('/');
        if (/^\d{2}\/\d{2}\/\d{4}$/.test(v)) return hp[2] + '/' + hp[1] + '/' + hp[0];
        if (/^\d{2}-\d{2}-\d{4}$/.test(v)) return hp[2] + '-' + hp[1] + '-' + hp[0];
        if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return hp[0] + '-' + hp[1] + '-' + hp[2];
        return hStr;
      }
      const y = dt.getFullYear(), m = String(dt.getMonth() + 1).padStart(2, '0'), day = String(dt.getDate()).padStart(2, '0');
      const isoStr = y + '-' + m + '-' + day;
      if (ty === 'datetime-local') return isoStr + 'T12:00';
      if (ty === 'date') return isoStr;
      if (/^\d{2}\/\d{2}\/\d{4}$/.test(v)) return day + '/' + m + '/' + y;
      if (/^\d{4}\/\d{2}\/\d{2}$/.test(v)) return y + '/' + m + '/' + day;
      if (/^\d{2}-\d{2}-\d{4}$/.test(v)) return day + '-' + m + '-' + y;
      return isoStr;
    };
    const sanitizeMadrasatiTitle = (raw, fallback) => {
      let s = String(raw || '')
        .replace(/[^\u0621-\u064Aa-zA-Z\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      s = s.replace(/^[^\u0621-\u064Aa-zA-Z]+/, '').trim();
      return s.length >= 2 ? s.slice(0, 90) : (fallback || 'حل تمارين الدرس');
    };
    const isEnrichType = (run && run.currentAssignType === 'enrichment');
    const rawTitle = ((isEnrichType ? ((tpl && tpl.enrichmentTitle) || cfg.customEnrichmentTitle) : ((tpl && tpl.assignmentTitle) || cfg.assignmentTitle)) || 'حل تمارين الدرس') + ((run.ctx && run.ctx.lesson) ? ' ' + run.ctx.lesson : '');
    const title = sanitizeMadrasatiTitle(rawTitle, isEnrichType ? 'إثراء الدرس' : 'حل تمارين الدرس');
    const desc = (tpl && tpl.assignmentDesc) || cfg.assignmentDesc || '';
    const linkUrl = (tpl && tpl.enrichmentUrl) || cfg.customEnrichmentUrl || '';

    const findRadioLbl = (r, rootEl, doc) => {
      if (r.id) {
        try { const byFor = doc.querySelector('label[for="' + r.id.replace(/"/g, '\\"') + '"]'); if (byFor) return byFor; } catch (e) {}
      }
      const cl = r.closest('label'); if (cl) return cl;
      const nx = r.nextElementSibling; if (nx && /^(LABEL|SPAN|DIV)$/i.test(nx.tagName) && txt(nx).trim().length <= 45) return nx;
      const pv = r.previousElementSibling; if (pv && /^(LABEL|SPAN|DIV)$/i.test(pv.tagName) && txt(pv).trim().length <= 45) return pv;
      return r.parentElement;
    };

    const fillFieldsInRoot = async (rootEl, docRef) => {
      if (!rootEl) return;
      const dRef = docRef || (rootEl.ownerDocument || workDoc || document);
      for (let i = 0; i < 4; i++) {
        const e = ddCandidates(rootEl).filter(isEmptyDD)[0];
        if (!e) break;
        const r = await openAndPick(e, o => o[0], dRef);
        if (!r.text) break;
        await sleep(240);
      }
      // تعبئة مجموعات أزرار الاختيار غير المحددة (مثل طريقة تسليم الواجب: كتابة / خارج النظام / ملف)
      const radioEls = Array.from(rootEl.querySelectorAll('input[type="radio"]')).filter(r => !inApp(r) && !r.disabled);
      const radioGroups = new Map();
      for (const r of radioEls) {
        const lblEl = findRadioLbl(r, rootEl, dRef);
        if (!isVisible(r) && !(lblEl && isVisible(lblEl))) continue;
        const grpEl = r.closest('.form-group, .row, fieldset, div[class]');
        const gKey = r.name || ('_rg_' + (grpEl ? Array.from(rootEl.querySelectorAll('div')).indexOf(grpEl) : 0));
        if (!radioGroups.has(gKey)) radioGroups.set(gKey, []);
        radioGroups.get(gKey).push({ r, lblEl, t: nrm(txt(lblEl)) });
      }
      for (const grp of radioGroups.values()) {
        if (grp.some(x => x.r.checked)) continue;
        const pick = grp.find(x => /كتابه/.test(x.t))
          || grp.find(x => /خارجالنظام/.test(x.t))
          || grp.find(x => /كتابالطالب/.test(x.t))
          || grp[0];
        if (pick) {
          try { (pick.lblEl || pick.r).scrollIntoView({ block: 'center' }); } catch (e) {}
          hardClick(pick.r);
          if (!pick.r.checked && pick.lblEl) hardClick(pick.lblEl);
          try { pick.r.dispatchEvent(new (dRef.defaultView || window).Event('change', { bubbles: true })); } catch (e) {}
          await sleep(220);
        }
      }

      const allVisInputs = Array.from(rootEl.querySelectorAll('input')).filter(i => !inApp(i) && !i.disabled && isVisible(i));
      const dateInputs = allVisInputs.filter(i => {
        const ty = (i.type || 'text').toLowerCase();
        const w = i.closest('.form-group, .row, tr, td, div');
        const c = nrm((w ? txt(w).slice(0, 90) : '') + ' ' + (i.placeholder || '') + ' ' + (i.name || '') + ' ' + (i.id || '') + ' ' + (i.className || ''));
        return ty === 'date' || ty === 'datetime-local' || /تاريخ|date|enddate|startdate|duedate|hijri|هجري/.test(c);
      });
      for (const inp of allVisInputs) {
        const ty = (inp.type || 'text').toLowerCase();
        if (['hidden', 'checkbox', 'radio', 'button', 'submit', 'file', 'password'].includes(ty)) continue;
        const fieldWrap = inp.closest('.form-group, .row, tr, td, div');
        const wrapTxt = nrm((fieldWrap ? txt(fieldWrap).slice(0, 120) : '') + ' ' + (inp.placeholder || '') + ' ' + (inp.name || '') + ' ' + (inp.id || ''));
        const rawPh = String(inp.placeholder || '');
        const ph = nrm(rawPh + ' ' + (inp.name || '') + ' ' + (inp.id || ''));
        const combined = wrapTxt + ' ' + ph;
        const isDateField = ty === 'date' || ty === 'datetime-local' || /تاريخ|date|startdate|enddate|duedate/.test(combined) || /^14\d{2}[\/\-]/.test(String(inp.value || '').trim());
        if (isDateField) {
          const isStartField = /بدايه|البدايه|البدء|من|start|from/.test(wrapTxt) && !/نهايه|النهايه|تسليم|انتهاء|end|due|to/.test(wrapTxt);
          const isEndField = /نهايه|النهايه|تسليم|انتهاء|اخرموعد|end|due/.test(wrapTxt) || (!isStartField && dateInputs.length > 1 && dateInputs.indexOf(inp) === dateInputs.length - 1);
          const targetDate = isStartField ? nowDate : dueDate;
          const isHijriHint = /hijri|هجري|umalqura/.test(combined + ' ' + String(inp.className || '').toLowerCase());
          if (!inp.value || isEndField) {
            const wasRo = inp.readOnly;
            if (wasRo) { try { inp.readOnly = false; } catch (e) {} }
            const fDate = formatDateForInput(targetDate, inp.value, ty, isHijriHint);
            setNativeValue(inp, fDate);
            try {
              const jq = (dRef.defaultView || window) && ((dRef.defaultView || window).jQuery || (dRef.defaultView || window).$);
              if (jq && typeof jq === 'function') jq(inp).val(fDate).trigger('change');
            } catch (e) {}
            if (wasRo) { try { inp.readOnly = true; } catch (e) {} }
          }
          continue;
        }
        const curVal = String(inp.value || '').trim();
        const isGradeField = /درجه|الدرجه|الدرجات|score|grade|mark|point|0000/.test(combined) || rawPh.includes('00.00');
        const isZeroGrade = isGradeField && /^0+(\.0+)?$/.test(curVal);
        if (curVal && !isZeroGrade) continue;
        if (ty === 'url' || /رابط|url|link/.test(combined)) {
          if (linkUrl) setNativeValue(inp, linkUrl);
        } else if (ty === 'time') {
          setNativeValue(inp, '12:00');
        } else if (isGradeField) {
          let gVal = Math.max(1, Number(cfg.assignmentGrade) || 10);
          const maxAttr = Number(inp.getAttribute && inp.getAttribute('max'));
          if (!isNaN(maxAttr) && maxAttr > 0) gVal = Math.min(maxAttr, gVal);
          setNativeValue(inp, String(gVal));
        } else if (ty === 'number' || /صفحه|رقمالصفحه|سؤال|رقمالسؤال|رقم|عدد|مده|page|question|num|count/.test(combined)) {
          setNativeValue(inp, '1');
        } else if (!/بحث|search/.test(combined)) {
          const maxL = (inp.maxLength && inp.maxLength > 0 && inp.maxLength < 1000) ? inp.maxLength : 90;
          setNativeValue(inp, sanitizeMadrasatiTitle(title.slice(0, maxL), isEnrichType ? 'إثراء الدرس' : 'حل تمارين الدرس'));
        }
      }
      for (const ta of Array.from(rootEl.querySelectorAll('textarea'))) {
        if (!inApp(ta) && !ta.disabled && !ta.value && isVisible(ta)) setNativeValue(ta, desc || title);
      }
    };

    await fillFieldsInRoot(workRoot, workDoc);
    const btns = collectActionBtns();
    const allowPickInModal = !(isInlineBox && workRoot === workDoc.body);
    const pickInModal = allowPickInModal ? btns.find(b => /^(اختر|اختيار|ربط|تحديد|استخدام|اضافهللدرس|تعيين|اعتماد)/.test(nrm(getControlLabel(b))) && !/استعراض|معاينه|حذف|جديد|انشاء|عوده|^اضافه(واجب|اثراء|نشاط|اختبار)/.test(nrm(getControlLabel(b)))) : null;
    if (pickInModal) {
      const beforePickInps = new Set(Array.from(workDoc.querySelectorAll('input,select,textarea')).filter(x => !inApp(x) && isVisible(x)));
      appendAssignLog('fm:pick(' + getControlLabel(pickInModal).slice(0, 20) + ')');
      hardClick(pickInModal);
      await waitFor(() => {
        if (findTopModal() && findTopModal() !== modal) return true;
        if (isLessonPrepStep2() && isInlineBox) return true;
        return Array.from(workDoc.querySelectorAll('input,select,textarea')).some(x => !inApp(x) && isVisible(x) && !beforePickInps.has(x));
      }, 2800, 100);
      await sleep(220);
      const freshTarget = resolveModalWorkTarget(findTopModal() || outerM);
      if (freshTarget) {
        workRoot = freshTarget.root;
        workDoc = freshTarget.doc;
      }
      await fillFieldsInRoot(workRoot, workDoc);
    }
    if (isInlineBox) {
      const inlineConfirm = collectActionBtns()
        .find(b => /^(حفظ|اضافه|تاكيد|اعتماد|تطبيق|ربط|ارسال|حفظالواجب|حفظوارسال|حفظوتعيين|تعيين|تعيينالواجب)$/.test(nrm(getControlLabel(b))) && !/انهاء|جديد/.test(nrm(getControlLabel(b))));
      if (inlineConfirm) {
        appendAssignLog('fm:inlineSave(' + getControlLabel(inlineConfirm).slice(0, 18) + ')');
        try { inlineConfirm.scrollIntoView({ block: 'center' }); } catch (e) {}
        hardClick(inlineConfirm);
        await sleep(750);
      }
      const resOk = Boolean(pickInModal || inlineConfirm);
      if (!resOk) {
        const bSnap = collectActionBtns().map(b => getControlLabel(b)).filter(Boolean).slice(0, 8).join('|');
        appendAssignLog('fm:inlineFail(btns=' + bSnap + ')');
      }
      return resOk;
    }
    const freshAfter = resolveModalWorkTarget(findTopModal() || outerM);
    if (freshAfter) {
      workRoot = freshAfter.root;
      workDoc = freshAfter.doc;
    }
    const btnsAfter = collectActionBtns();
    const submit = btnsAfter.find(b => !b.matches('.btn-close, [data-bs-dismiss="modal"], [data-dismiss="modal"]') && /حفظ|اضافه|تاكيد|موافق|ارسال|انشاء|اعتماد|تطبيق|التالي/.test(nrm(getControlLabel(b))) && !/انهاء|الغاء|اغلاق|رجوع|عوده|حذف|ازاله/.test(nrm(getControlLabel(b))));
    if (!submit) {
      const inpCnt = workRoot ? workRoot.querySelectorAll('input:not([type="hidden"]), select, textarea').length : 0;
      const curM = findTopModal() || outerM;
      appendAssignLog('fm:noSubmit(inps=' + inpCnt + ',btns=' + btnsAfter.map(b => getControlLabel(b)).filter(Boolean).slice(0, 6).join('|') + ')');
      saveLastDiag('MODAL_NO_SUBMIT | URL: ' + location.href + ' | INPS: ' + inpCnt + ' | BTNS: ' + btnsAfter.map(b => getControlLabel(b)).filter(Boolean).join(' | ').slice(0, 400) + ' | ' + describeModalDiag(curM));
      closeModalSafe();
      await sleep(300);
      return inpCnt === 0 && btnsAfter.length === 0 ? 'empty' : false;
    }
    appendAssignLog('fm:submit(' + getControlLabel(submit).slice(0, 18) + ')');
    try { submit.scrollIntoView({ block: 'center' }); } catch (e) {}
    hardClick(submit);
    let confirmedOk = false;
    const closed = await waitFor(() => {
      const tm = findTopModal();
      if (!tm) return true;
      const tmTxt = nrm(txt(tm) + ' ' + (workRoot && workRoot !== tm ? txt(workRoot) : ''));
      if (/تمالحفظ|تمتالاضافه|تماضافه|بنجاح/.test(tmTxt) && !/خطا|تعذر|يرجي|يجب/.test(tmTxt)) {
        const okBtn = collectActionBtns().find(b => /موافق|حسنا|اغلاق|نعم|تم/.test(nrm(getControlLabel(b))));
        if (okBtn) hardClick(okBtn);
        confirmedOk = true;
        return true;
      }
      return false;
    }, 6500, 120);
    if (confirmedOk) await sleep(350);
    if (!closed) {
      const errScope = workRoot || outerM;
      const curErr = Array.from(errScope.querySelectorAll('.alert, .text-danger, .field-validation-error, .invalid-feedback, [role="alert"]')).filter(isVisible).map(e => txt(e).replace(/\s+/g, ' ').trim()).filter(Boolean).slice(0, 4).join(' | ');
      appendAssignLog('fm:stillOpen' + (curErr ? '(' + curErr.slice(0, 40) + ')' : ''));
      saveLastDiag('MODAL_STILL_OPEN | URL: ' + location.href + ' | ERR: ' + (curErr || 'none') + ' | ' + describeModalDiag(findTopModal() || outerM));
      closeModalSafe();
      await sleep(300);
    }
    return !!closed;
  }

  async function doAssignment(run, cfg, tpl) {
    const targets = getEffectiveAddons(cfg, tpl);
    if (!targets.length) return true;
    const doneList = Array.isArray(run.assignedTypes) ? run.assignedTypes.slice() : [];
    const triedList = Array.isArray(run.tried) ? run.tried.slice() : [];
    setStep(5);
    for (const type of targets) {
      if (currentBank()) return false;
      if (doneList.includes(type) || triedList.includes(type)) continue;
      const btn = findBtn(ASSIGN_BTN[type]);
      if (!btn) {
        appendAssignLog(type + ':btnMissing');
        continue;
      }
      triedList.push(type);
      patchRun({ tried: triedList, currentAssignType: type });
      const preHref = btn.getAttribute && (btn.getAttribute('href') || btn.getAttribute('data-url') || '');
      const startUrl = location.href.split('#')[0];
      const beforeCtrls = new Set(Array.from(document.querySelectorAll('input, select, textarea, button, a, [role="button"]')).filter(el => !inApp(el) && isVisible(el)));
      const btnScope = btn.closest('section, .card, .panel, .row, form, div[id], div') || btn.parentElement;
      const beforeScopeLen = btnScope ? nrm(txt(btnScope)).length : 0;

      engineSay('إضافة ' + (ADDON_LABEL[type] || type) + '…');
      hardClick(btn);

      const res = await waitFor(() => {
        if (location.href.split('#')[0] !== startUrl) return { nav: true };
        const m = findTopModal(); if (m) return { modal: m };
        if (currentBank()) return { bank: true };
        const fresh = Array.from(document.querySelectorAll('input, select, textarea, button, a, [role="button"]'))
          .filter(el => !inApp(el) && isVisible(el) && !beforeCtrls.has(el));
        if (fresh.length >= 1) return { inline: fresh };
        return null;
      }, 5500, 120);

      if (res && res.modal) {
        appendAssignLog(type + ':modal');
        const fmRes = await fillModal(res.modal, run, cfg, tpl, false);
        if (fmRes === true) {
          doneList.push(type);
          patchRun({ assignedTypes: doneList, assignDone: doneList.length >= targets.length, currentAssignType: null });
        } else if (fmRes === 'empty' && !(run.emptyModalRetried && run.emptyModalRetried[type])) {
          const retried = Object.assign({}, run.emptyModalRetried || {});
          retried[type] = true;
          const idx = triedList.lastIndexOf(type);
          if (idx >= 0) triedList.splice(idx, 1);
          patchRun({ tried: triedList, emptyModalRetried: retried, currentAssignType: null });
        }
      } else if (res && (res.bank || res.nav || currentBank())) {
        appendAssignLog(type + ':' + (res.nav ? 'nav' : 'bank'));
        return false; // سينفذ المتابعة في الصفحة المفتوحة عند التحديث التالي
      } else if (res && res.inline) {
        appendAssignLog(type + ':inline(' + res.inline.slice(0, 5).map(e => getControlLabel(e) || e.tagName).join(',') + ')');
        if (currentBank()) return false;
        const container = (res.inline[0] && res.inline[0].closest && res.inline[0].closest('.modal, [role="dialog"], .card, .panel, section, div[id], div')) || btnScope || document.body;
        const ok = await fillModal(container, run, cfg, tpl, true);
        if (ok === true) {
          doneList.push(type);
          patchRun({ assignedTypes: doneList, assignDone: doneList.length >= targets.length, currentAssignType: null });
        } else if (currentBank()) {
          return false;
        }
      } else if (preHref && preHref !== '#' && !preHref.toLowerCase().startsWith('javascript:')) {
        appendAssignLog(type + ':hrefNav');
        location.href = new URL(preHref, location.href).href;
        return false;
      } else {
        appendAssignLog(type + ':noEffect(delta=' + beforeScopeLen + '->' + (btnScope ? nrm(txt(btnScope)).length : 0) + ')');
        const modalsSnap = Array.from(document.querySelectorAll('.modal, [role="dialog"]')).filter(e => !inApp(e)).map(m => (m.id || '') + ':' + (m.className || '') + ':vis=' + isVisible(m) + ':txt=' + txt(m).replace(/\s+/g, ' ').slice(0, 80)).join(' ; ');
        const scopeAfterLen = btnScope ? nrm(txt(btnScope)).length : 0;
        const nearHtml = btnScope ? String(btnScope.outerHTML || '').replace(/\s+/g, ' ').slice(0, 900) : String(btn.outerHTML || '').slice(0, 400);
        saveLastDiag('ASSIGN_BTN_NO_EFFECT | TYPE: ' + type + ' | URL: ' + location.href + ' | DELTA: ' + beforeScopeLen + '->' + scopeAfterLen + ' | MODALS: ' + (modalsSnap || 'none') + ' | NEAR_HTML: ' + nearHtml);
      }
    }
    return doneList.length > 0;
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
      teachingMode: 'sync',
      addonMode: cfg.defaultAddon || addonsToMode(cfg.selectedAddons),
      selectedAddons: sanitizeAddonList(cfg.selectedAddons, cfg.defaultAddon),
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

  // ---------- رسائل الخطأ وسبب التأخير ----------
  async function waitUntilFree(fn, timeout) {
    const t0 = Date.now();
    while (Date.now() - t0 < timeout) {
      let v = null;
      try { v = fn(); } catch (e) {}
      if (v) return v;
      await sleep(140);
    }
    return null;
  }
  const LATE_REASONS = { site: 'خلل في الموقع', net: 'انقطاع الإنترنت', forgot: 'نسيان التحضير في وقته' };
  const LATE_WORDS = { site: ['خلل', 'تقني', 'تعليق', 'الموقع'], forgot: ['نسيان', 'نسيت'], net: ['انقطاع', 'انترنت', 'الاتصال'] };

  function collectVisibleErrTexts() {
    const out = new Set();
    const sel = '[role="alert"],[class*="toast"],[class*="Toast"],[class*="snack"],[class*="notif"],[class*="alert"],[class*="message"],[class*="error"],.text-danger,.invalid-feedback';
    for (const el of document.querySelectorAll(sel)) {
      if (inApp(el) || !isVisible(el)) continue;
      const t = txt(el).replace(/\s+/g, ' ').trim();
      if (t.length >= 4 && t.length <= 260) out.add(nrm(t));
    }
    return out;
  }
  function findErrorToast(ignoreSet) {
    const sel = '[role="alert"],[class*="toast"],[class*="Toast"],[class*="snack"],[class*="notif"],[class*="alert"],[class*="message"],[class*="error"],.text-danger,.invalid-feedback';
    for (const el of document.querySelectorAll(sel)) {
      if (inApp(el) || !isVisible(el)) continue;
      if (el.matches('label') || el.closest('label')) continue;
      if (el.classList && (el.classList.contains('alert-info') || el.classList.contains('alert-primary') || el.classList.contains('alert-success'))) continue;
      const t = txt(el).replace(/\s+/g, ' ').trim();
      if (t.length < 4 || t.length > 260) continue;
      if (/\*$/.test(t)) continue;
      const n = nrm(t);
      if (ignoreSet && ignoreSet.has(n)) continue;
      if (/خدمهاعدادالدرس|تظهرفيحسابالطالب/.test(n)) continue;
      if (/^خطا|خطا|يرجي|فشل|لايمكن|مطلوب|حدثخطا|يتعينعليك|لميكتملاعداد/.test(n)) return { el, text: t, norm: n };
    }
    return null;
  }
  function findLateDialog() {
    const cands = Array.from(document.querySelectorAll('.modal.show,.modal[style*="block"],[role="dialog"],[class*="modal"],[class*="dialog"],[class*="popup"],[class*="swal"],[class*="overlay"]'))
      .filter(e => !inApp(e) && isVisible(e));
    for (let i = cands.length - 1; i >= 0; i--) {
      const n = nrm(txt(cands[i]));
      if (n.length < 700 && /(سبب|اسباب).{0,14}تاخ|تاخ.{0,12}(سبب|التحضير|الاعداد)|متاخر.{0,15}(تحضير|اعداد)|الرصدالمتاخر/.test(n)) return cands[i];
    }
    const ta = Array.from(document.querySelectorAll('textarea')).find(t => !inApp(t) && isVisible(t) && /سبب/.test(nrm(t.placeholder || '')));
    if (ta) {
      let node = ta;
      for (let i = 0; i < 8 && node.parentElement; i++) { node = node.parentElement; if (node.querySelectorAll('button').length >= 2) return node; }
    }
    return null;
  }
  function askLateReason(platformMsg) {
    return new Promise((resolve) => {
      const old = document.getElementById('td-dialog'); if (old) old.remove();
      const p = palette();
      const d = document.createElement('div');
      d.id = 'td-dialog';
      d.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:rgba(15,23,42,.62);display:flex;align-items:center;justify-content:center;padding:14px;font-family:Tajawal,Cairo,Segoe UI,sans-serif;direction:rtl;';
      const btnStyle = 'border:1px solid ' + p.brand + ';background:' + p.surfaceSoft + ';color:' + p.brandDark + ';border-radius:9px;padding:9px 12px;font-weight:700;font-size:13px;cursor:pointer;text-align:right;';
      d.innerHTML =
        '<div style="background:' + p.surface + ';color:' + p.text + ';border:1px solid ' + p.border + ';border-radius:14px;max-width:460px;width:100%;padding:16px;box-shadow:0 20px 50px rgba(0,0,0,.35);max-height:92dvh;overflow:auto;">' +
          '<div style="font-weight:800;font-size:15px;color:' + p.brandDark + ';margin-bottom:6px;">سبب التأخر في التحضير</div>' +
          '<div style="font-size:12px;color:' + p.muted + ';margin-bottom:10px;">رسالة مدرستي: ' + escHtml(platformMsg) + '</div>' +
          '<div style="display:grid;gap:7px;">' +
            Object.keys(LATE_REASONS).map(k => '<button type="button" data-late="' + k + '" style="' + btnStyle + '">' + LATE_REASONS[k] + '</button>').join('') +
          '</div>' +
          '<div style="margin:10px 0 4px;font-size:12px;font-weight:700;">أو اكتب سبباً آخر:</div>' +
          '<textarea id="td-late-text" rows="3" maxlength="160" style="width:100%;box-sizing:border-box;border:1px solid ' + p.border + ';border-radius:9px;padding:8px;background:' + p.surface + ';color:' + p.text + ';font-family:inherit;font-size:13px;"></textarea>' +
          '<div style="display:flex;gap:8px;margin-top:10px;">' +
            '<button type="button" id="td-late-send" style="flex:1;background:' + p.brand + ';color:#fff;border:none;border-radius:9px;padding:10px;font-weight:800;font-size:13px;cursor:pointer;">حفظ وإرسال للموافقة</button>' +
            '<button type="button" id="td-late-cancel" style="border:1px solid ' + p.red + ';background:' + p.surface + ';color:' + p.red + ';border-radius:9px;padding:10px 14px;font-weight:700;font-size:13px;cursor:pointer;">إلغاء</button>' +
          '</div>' +
        '</div>';
      mountOverlay(d);
      const ta = d.querySelector('#td-late-text');
      d.querySelectorAll('[data-late]').forEach(b => b.onclick = () => { ta.value = LATE_REASONS[b.getAttribute('data-late')]; ta.dataset.key = b.getAttribute('data-late'); });
      ta.addEventListener('input', () => { ta.dataset.key = ''; });
      d.querySelector('#td-late-send').onclick = () => {
        const v = ta.value.trim();
        if (!v) { showToast('اختر سبباً أو اكتبه', 'warn'); return; }
        d.remove(); resolve({ text: v, key: ta.dataset.key || '' });
      };
      d.querySelector('#td-late-cancel').onclick = () => { d.remove(); resolve(null); };
    });
  }
  async function handleLateReason(dlg, cfg, opts) {
    opts = opts || {};
    const platformMsg = txt(dlg).replace(/\s+/g, ' ').trim().slice(0, 200);
    let reason = null;
    if (cfg.lateReasonDefault && cfg.lateReasonDefault !== 'ask' && LATE_REASONS[cfg.lateReasonDefault]) {
      reason = { text: LATE_REASONS[cfg.lateReasonDefault], key: cfg.lateReasonDefault };
    } else if (!IS_BG_WORKER) {
      engineSay('مدرستي تسأل عن سبب التأخر — بانتظار اختيارك');
      reason = await askLateReason(platformMsg);
    } else {
      reason = { text: LATE_REASONS.site, key: 'site' };
    }
    if (!reason) { if (!opts.noGuard) abortRun('تم إيقاف التحضير عند سؤال سبب التأخر', 'warn', false); return false; }
    reason.text = reason.text.slice(0, 160);
    if (!opts.noGuard) guard();
    engineSay('تعبئة سبب التأخر: ' + reason.text);
    const D = () => (dlg && dlg.isConnected ? dlg : (findLateDialog() || dlg));
    const words = (LATE_WORDS[reason.key] || []).map(nrm);
    const matches = (label) => { const n = nrm(label); return words.length ? words.some(w => n.includes(w)) : false; };
    const sel = D().querySelector('select');
    if (sel) {
      const o2 = Array.from(sel.options).filter(o => o.value && !/اختر|تحديد/.test(o.text));
      const o = o2.find(x => matches(x.text)) || o2.find(x => /اخري|أخرى|اخرى/.test(nrm(x.text))) || o2[0];
      if (o) setNativeValue(sel, o.value);
    }
    const radios = Array.from(D().querySelectorAll('input[type="radio"]'));
    if (radios.length) {
      const lab = (r) => txt((r.id && D().querySelector('label[for="' + r.id + '"]')) || r.closest('label') || r.parentElement);
      const r = radios.find(x => matches(lab(x))) || radios.find(x => /اخري|اخرى/.test(nrm(lab(x))));
      if (r) { hardClick((r.id && D().querySelector('label[for="' + r.id + '"]')) || r.closest('label') || r); if (!r.checked) hardClick(r); }
    }
    D().querySelectorAll('textarea, input[type="text"]').forEach(t => { if (isVisible(t) && !t.disabled) setNativeValue(t, reason.text); });
    await sleep(450);
    const btns = () => Array.from(D().querySelectorAll('button,a,[role="button"],input[type="submit"],input[type="button"]')).filter(isVisible);
    const lbl = (b) => nrm(getControlLabel(b));
    const first = btns().find(b => /حفظ|تاكيد|موافق|اعتماد/.test(lbl(b)) && !/الغاء|اغلاق/.test(lbl(b))) || btns().find(b => /ارسال/.test(lbl(b)));
    if (first) hardClick(first);
    const alreadySent = first && /ارسال/.test(lbl(first));
    await sleep(1100);
    if (!alreadySent) {
      const send = findBtn(['إرسال للموافقة', 'ارسال للموافقة', 'إرسال', 'ارسال'], { noChrome: true });
      if (send) { engineSay('إرسال للموافقة…'); hardClick(send); }
    }
    const done = opts.doneFn || (() => !isLessonPrepStep2());
    if (opts.noGuard) return !!(await waitUntilFree(() => done() || null, 12000));
    return !!(await waitFor(() => done(), 15000));
  }

  async function runStep2(run) {
    if (!run.sawStep2) patchRun({ sawStep2: true });
    const cfg = getCfg();
    const tpl = getActiveTemplate(run);
    setStep(4);
    engineSay('تحديد الأهداف والاستراتيجيات والوسائل…');
    await waitFor(() => checkItems().length > 0, 10000, 80);
    await sleep(IS_BG_WORKER ? 100 : 180);

    await selectObjectives(cfg);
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
    if (getState(K_PREP_BUSY) !== '1' || currentBank() || !isLessonPrepStep2()) return;

    if (!isBgRunning() && cfg.previewBeforeSave && !run.previewApproved) {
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

    const staticErrTexts = new Set();
    collectVisibleErrTexts().forEach(n => {
      if (!/^خطا|لميكتملاعداد/.test(n)) staticErrTexts.add(n);
    });

    let lastErrTxt = '';
    for (let attempt = 1; attempt <= 3; attempt++) {
      guard();
      setStep(5);
      engineSay(attempt === 1 ? 'حفظ وإنهاء الدرس…' : 'إعادة محاولة الحفظ (' + attempt + ' من 3)…');
      const save = findBtn(['حفظ وإنهاء', 'حفظ وانهاء']);
      if (!save) { engineSay('لم أجد زر «حفظ وإنهاء»'); return; }
      patchRun({ sawStep2: true, saveAttempted: true, saveClickedAt: Date.now() });
      hardClick(save);
      await sleep(IS_BG_WORKER ? 320 : 500);
      const out = await waitFor(() => {
        if (!isLessonPrepStep2()) return { ok: true };
        const late = findLateDialog();
        if (late) return { late };
        const topM = findTopModal();
        if (topM) {
          const mt = nrm(txt(topM));
          if (/سبب.{0,14}تاخ|متاخر/.test(mt)) return { late: topM };
          if (/تمحفظ|تمتاضافه|بنجاح/.test(mt) && !/خطا|لميكتمل|يجب|يتعين/.test(mt)) {
            const okBtn = Array.from(topM.querySelectorAll('button,a,[role="button"]')).filter(isVisible).find(b => /موافق|حسنا|تم|اغلاق|ok/.test(nrm(getControlLabel(b))));
            if (okBtn) hardClick(okBtn);
            return { ok: true };
          }
          if (/خطا|يجب|يتعين|مطلوب|لميكتمل/.test(mt)) return { errModal: topM };
        }
        const er = findErrorToast(staticErrTexts);
        if (er) return { err: er };
        return null;
      }, 11000, 120);

      if (out && out.ok) {
        finishSuccess(getRun() || run);
        return;
      }
      if (out && out.late) {
        const lateOk = await handleLateReason(out.late, cfg);
        if (lateOk) { finishSuccess(getRun() || run); return; }
        patchRun({ saveAttempted: false });
        if (getState(K_PREP_BUSY) !== '1') return;
        continue;
      }
      if (out && (out.err || out.errModal)) {
        patchRun({ saveAttempted: false });
        const rawErr = out.err ? out.err.text : txt(out.errModal).replace(/\s+/g, ' ').trim().slice(0, 260);
        const normErr = out.err ? out.err.norm : nrm(rawErr);
        lastErrTxt = rawErr;
        if (out.errModal) {
          const cls = Array.from(out.errModal.querySelectorAll('button,a,[role="button"]')).filter(isVisible).find(b => b.matches('.btn-close, [data-bs-dismiss="modal"]') || /اغلاق|موافق|حسنا|نعم|×|✕/.test(nrm(getControlLabel(b))) || b.getAttribute('aria-label') === 'Close');
          if (cls) hardClick(cls);
          else document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
          await sleep(300);
        }
        if (/هدف|اهداف/.test(normErr)) {
          await selectObjectives(cfg);
        } else if (/محتوي/.test(normErr)) {
          await ensureContent(Object.assign({}, getRun() || run, { contentClicked: false }));
        } else if (/اضافه|عنصر|واجب|اثراء|اختبار|نشاط/.test(normErr)) {
          await doAssignment(getRun() || run, cfg, tpl);
          if (getState(K_PREP_BUSY) !== '1' || currentBank() || !isLessonPrepStep2()) return;
        } else if (/تاخ/.test(normErr)) {
          const late = findLateDialog();
          if (late && await handleLateReason(late, cfg)) { finishSuccess(getRun() || run); return; }
        }
        await sleep(500);
      }
    }

    if (!isLessonPrepStep2()) {
      finishSuccess(getRun() || run);
      return;
    }
    const errModal = findTopModal();
    const errTxt = lastErrTxt || (errModal ? txt(errModal).replace(/\s+/g, ' ').trim().slice(0, 260) : '');
    if (errModal) {
      const cls = Array.from(errModal.querySelectorAll('button,a,[role="button"]')).filter(isVisible).find(b => b.matches('.btn-close, [data-bs-dismiss="modal"]') || /اغلاق|موافق|حسنا|نعم|×|✕/.test(nrm(getControlLabel(b))) || b.getAttribute('aria-label') === 'Close');
      if (cls) hardClick(cls);
      else document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    }
    const warns = Array.from(document.querySelectorAll('.alert, .toast, [role="alert"], .text-danger, .text-red-500, .text-red-600')).filter(e => !inApp(e) && isVisible(e)).map(e => txt(e).replace(/\s+/g, ' ').trim()).filter(Boolean).slice(0, 4).join(' | ');
    const rNow = getRun() || run;
    saveLastDiag('STEP2_SAVE_STILL_OPEN | OBJ=' + secItems('obj').filter(isCbChecked).length + '/' + secItems('obj').length + ' | CONTENT=' + secItems('content').filter(isCbChecked).length + '/' + secItems('content').length + ' | ASSIGNED=' + (rNow.assignedTypes || []).join(',') + ' | TRIED=' + (rNow.tried || []).join(',') + ' | ALOG=' + (rNow.assignLog || []).join(' -> ') + ' | ERR=' + (errTxt || 'none') + ' | WARNS=' + (warns || 'none'));
    const tries = (rNow.step2SaveTries || 0) + 1;
    if (tries >= 2) {
      abortRun('تعذّر إتمام الحفظ لوجود حقل ناقص في الخطوة الثانية — اضغط «نسخ التشخيص»', 'warn', false);
    } else {
      patchRun({ step2SaveTries: tries });
    }
  }

  async function runBankPage(run) {
    if (isTimetablePageActive() && !findTopModal()) {
      patchRun({ currentAssignType: null });
      return;
    }
    setStep(5);
    const kind = currentBank() || run.currentAssignType || 'enrichment';
    const intendedKind = run.currentAssignType || kind;
    const c = (run && run.ctx) || {};
    const cfgNow = getCfg();
    const tplNow = getActiveTemplate(run);
    engineSay('اختيار أنسب عنصر من ' + (kind === 'enrichment' ? 'بنك الإثراءات' : kind === 'homework' ? 'بنك الواجبات' : kind === 'activity' ? 'بنك الأنشطة' : 'البنك') + '…');

    const findAllPickBtns = () => Array.from(document.querySelectorAll('button, a, input[type="button"], input[type="submit"], [role="button"], [onclick], .btn')).filter(b => {
      if (inApp(b) || inPageChrome(b) || !isVisible(b)) return false;
      const t = nrm(getControlLabel(b));
      if (!t || t.length < 3 || t.length > 40) return false;
      if (/^اضافه(واجب|اثراء|نشاط|اختبار)|استعراض|معاينه|حذف|جديد|انشاء|عوده|تعديل|بحث/.test(t)) return false;
      return /^(اختر|اختيار|استخدام|تحديد|ربط|اضافهللدرس|تعيين|اعتماد)/.test(t) || /اختيارالواجب|اختيارالاثراء|اختيارواجب|اختياراثراء|اختيارالنشاط|اختيارالاختبار/.test(t);
    });
    const hasEmptyBanner = () => /لاتوجداثراءات|لايوجداثراءات|لاتوجدواجبات|لايوجدواجبات|لاتوجدانشطه|لايوجدانشطه|لاتوجداختبارات|لايوجداختبارات|لايوجدعناصر|لاتوجدعناصر|لاتوجدبيانات|لايوجدبيانات|لاتوجدنتائج|لايوجدنتائج|لميتملعثور/.test(nrm(pageMainText()));
    const pickBestBtn = () => {
      const btns = findAllPickBtns();
      if (!btns.length) return null;
      const lWords = smartKeywords(c.lesson || '');
      const uWords = smartKeywords(c.unit || '');
      const usedSet = new Set(safeParse(getState(K_BANK_USED), []));
      let best = null;
      for (const b of btns) {
        const card = b.closest('tr, .card, .item, li, [class*="col-"], div') || b.parentElement;
        const cardTxt = nrm(txt(card)).slice(0, 260);
        let sc = 0;
        lWords.forEach(w => { if (cardTxt.includes(w)) sc += 6; });
        uWords.forEach(w => { if (cardTxt.includes(w)) sc += 2; });
        if (cardTxt.includes('حلتمارينالدرس')) sc += 3;
        if (cardTxt && usedSet.has(kind + '|' + cardTxt.slice(0, 60))) sc -= 4;
        if (!best || sc > best.sc) best = { b, sc, sig: kind + '|' + cardTxt.slice(0, 60) };
      }
      return best || null;
    };

    const doneList = Array.isArray(run.assignedTypes) ? run.assignedTypes.slice() : [];
    const createdKinds = Object.assign({}, run.bankCreatedKinds || {});
    const markKindDone = () => {
      if (!doneList.includes(kind)) doneList.push(kind);
      if (intendedKind && !doneList.includes(intendedKind)) doneList.push(intendedKind);
      patchRun({ assignedTypes: doneList, currentAssignType: null });
    };
    const returnToStep2Page = async () => {
      if (isLessonPrepStep2()) return true;
      const back = findBtn(['عودة', 'رجوع', 'الغاء', 'إلغاء', 'السابق', 'إغلاق'], { noChrome: true })
        || findBtn(['عودة', 'رجوع', 'الغاء', 'إلغاء', 'السابق'])
        || findBtn(['إعداد الدرس', 'محتويات الدرس']);
      if (back) {
        hardClick(back);
        const okBack = await waitFor(() => isLessonPrepStep2() || !currentBank(), 5000, 100);
        if (okBack) return true;
      }
      if (!/MultiLessonDetails/i.test(location.href || '')) {
        history.back();
        await sleep(600);
      }
      return isLessonPrepStep2();
    };
    const clickPickAndConfirm = async (pickHit) => {
      appendAssignLog(kind + ':bankPick(' + getControlLabel(pickHit.b).slice(0, 20) + ')');
      const used = safeParse(getState(K_BANK_USED), []);
      if (pickHit.sig && !used.includes(pickHit.sig)) { used.unshift(pickHit.sig); setState(K_BANK_USED, JSON.stringify(used.slice(0, 80))); }
      const beforePickCtrls = new Set(Array.from(document.querySelectorAll('input, select, textarea')).filter(x => !inApp(x) && isVisible(x)));
      engineSay('تحديد العنصر وضبط المدة (' + (cfgNow.assignmentDaysAhead || 3) + ' أيام)…');
      hardClick(pickHit.b);
      await waitFor(() => {
        if (isLessonPrepStep2()) return true;
        if (findTopModal()) return true;
        return Array.from(document.querySelectorAll('input, select, textarea')).some(i => !inApp(i) && isVisible(i) && !beforePickCtrls.has(i));
      }, 5500, 120);
      await sleep(260);
      let pickOk = isLessonPrepStep2();
      const modalAfterPick = findTopModal();
      if (modalAfterPick) {
        appendAssignLog(kind + ':postPickModal');
        const fmRes = await fillModal(modalAfterPick, run, cfgNow, tplNow, false);
        pickOk = (fmRes === true);
      } else if (!isLessonPrepStep2()) {
        const freshInpList = Array.from(document.querySelectorAll('input, select, textarea')).filter(i => !inApp(i) && isVisible(i) && !beforePickCtrls.has(i));
        const inlineDateInps = Array.from(document.querySelectorAll('input[type="date"], input[type="number"], input[placeholder*="تاريخ"], input[name*="Date"], input[name*="Degree"], input[name*="Grade"]')).filter(i => !inApp(i) && isVisible(i));
        const targetInp = freshInpList[0] || inlineDateInps[0];
        if (targetInp) {
          const inlineRoot = (targetInp.closest && targetInp.closest('form, .modal, .card, .panel, section')) || document.body;
          appendAssignLog(kind + ':postPickInline');
          const fmRes = await fillModal(inlineRoot, run, cfgNow, tplNow, true);
          pickOk = (fmRes === true);
        }
      }
      const backNow = await waitFor(() => isLessonPrepStep2() || !currentBank(), 6000, 120);
      if (pickOk && !isLessonPrepStep2() && currentBank()) {
        await returnToStep2Page();
      }
      if (pickOk || backNow || isLessonPrepStep2()) {
        markKindDone();
        return true;
      }
      appendAssignLog(kind + ':postPickStuck');
      patchRun({ currentAssignType: null });
      return false;
    };

    let hit = await waitFor(() => {
      const p = pickBestBtn();
      if (p) return p;
      if (hasEmptyBanner()) return { empty: true };
      return null;
    }, 2800, 100);
    if (!hit) {
      const mainSearchBtn = findBtn(['بحث', 'ابحث', 'استعراض'], { noChrome: true, exact: true })
        || findBtn(['البحث في الأنشطة', 'البحث في الإثراءات', 'البحث في الواجبات', 'البحث في الاختبارات', 'بحث'], { noChrome: true });
      if (mainSearchBtn) {
        appendAssignLog(kind + ':bankSearch(' + getControlLabel(mainSearchBtn).slice(0, 18) + ')');
        try { mainSearchBtn.scrollIntoView({ block: 'center' }); } catch (e) {}
        hardClick(mainSearchBtn);
        await sleep(650);
        const nestedSubmit = findBtn(['بحث', 'ابحث', 'تصفية'], { noChrome: true, exact: true });
        if (nestedSubmit && nestedSubmit !== mainSearchBtn) hardClick(nestedSubmit);
        hit = await waitFor(() => {
          const p = pickBestBtn();
          if (p) return p;
          if (hasEmptyBanner()) return { empty: true };
          return null;
        }, 3200, 100);
      }
    }

    if (hit && hit.b) {
      await clickPickAndConfirm(hit);
      return;
    }

    // إذا كان البنك فارغاً وكان المطلوب واجباً أو نشاطاً/اختباراً محدداً: أنشئه مرة واحدة فقط ثم اختره وحدد مدته
    const allowInlineCreate = intendedKind !== 'enrichment' && !createdKinds[kind] && !run.bankCreateTried && (kind === 'homework' || intendedKind === 'homework' || kind === 'activity' || intendedKind === 'test');
    if (allowInlineCreate) {
      const createBtn = findBtn(ASSIGN_BTN[kind] || ASSIGN_BTN[intendedKind] || ['إضافة واجب', 'إضافة نشاط', 'إضافة اختبار'], { noChrome: true });
      if (createBtn) {
        createdKinds[kind] = true;
        patchRun({ bankCreateTried: true, bankCreatedKinds: createdKinds });
        appendAssignLog(kind + ':bankCreate(' + getControlLabel(createBtn).slice(0, 18) + ')');
        try { createBtn.scrollIntoView({ block: 'center' }); } catch (e) {}
        hardClick(createBtn);
        const createdRes = await waitFor(() => {
          const m = findTopModal();
          if (m) return { modal: m };
          if (isLessonPrepStep2()) return { step2: true };
          return null;
        }, 5000, 120);
        if (createdRes && createdRes.modal) {
          const fmRes = await fillModal(createdRes.modal, run, cfgNow, tplNow, false);
          if (fmRes === true) {
            if (isLessonPrepStep2()) {
              markKindDone();
              return;
            }
            engineSay('تم إضافة الواجب — جاري اختياره وتحديد المدة…');
            await sleep(700);
            let createdHit = await waitFor(() => pickBestBtn(), 6000, 140);
            if (!createdHit) {
              const searchSubmit = findBtn(['بحث', 'ابحث', 'تصفية'], { noChrome: true, exact: true });
              if (searchSubmit) {
                hardClick(searchSubmit);
                createdHit = await waitFor(() => pickBestBtn(), 3500, 140);
              }
            }
            if (createdHit && createdHit.b) {
              await clickPickAndConfirm(createdHit);
              return;
            }
          }
        } else if (createdRes && createdRes.step2) {
          markKindDone();
          return;
        }
      }
    }

    if (hit && hit.empty) {
      appendAssignLog(kind + ':bankEmpty');
      engineSay(intendedKind === 'enrichment' ? 'لا يوجد إثراءات — تخطي والانتقال للواجب…' : 'البنك فارغ — تخطي وإكمال الحفظ…');
    } else {
      const bSnap = Array.from(document.querySelectorAll('button,a,input[type="button"],[role="button"]')).filter(b => !inApp(b) && !inPageChrome(b) && isVisible(b)).map(b => getControlLabel(b)).filter(Boolean).slice(0, 15).join('|');
      appendAssignLog(kind + ':noPick(btns=' + bSnap + ')');
      saveLastDiag('BANK_EMPTY_OR_NO_PICK | KIND: ' + kind + ' | URL: ' + location.href + ' | BTNS: ' + bSnap);
    }

    const triedNow = Array.isArray(run.tried) ? run.tried.slice() : [];
    if (!triedNow.includes(kind)) triedNow.push(kind);
    if (intendedKind && !triedNow.includes(intendedKind)) triedNow.push(intendedKind);
    const visits = Object.assign({}, run.bankVisits || {});
    visits[kind] = (visits[kind] || 0) + 1;
    patchRun({ currentAssignType: null, tried: triedNow, bankVisits: visits });

    await returnToStep2Page();
    if (!isLessonPrepStep2() && currentBank() === kind && visits[kind] >= 2) {
      const bAll = Array.from(document.querySelectorAll('button,a,input[type="button"],[role="button"]')).filter(b => !inApp(b) && !inPageChrome(b) && isVisible(b)).map(b => getControlLabel(b)).filter(Boolean).slice(0, 15).join('|');
      saveLastDiag('BANK_STUCK_NO_BACK | KIND: ' + kind + ' | URL: ' + location.href + ' | BTNS: ' + bAll);
      abortRun('تعذر الرجوع من صفحة البنك الفارغ — اضغط «نسخ التشخيص»', 'warn', !isBgRunning());
    }
  }

  function finishSuccess(run) {
    const cfg = getCfg();
    const tpl = getActiveTemplate(run);
    const c = (run && run.ctx) || {};
    const slot = run && run.slotId ? liveSlots.find(s => s.id === run.slotId) : null;
    if (c.pathKey && c.unit && c.lesson) {
      const u = nrm(c.unit), l = nrm(c.lesson);
      const lessonTotal = Array.isArray(c.lessonOpts) && c.lessonOpts.length ? c.lessonOpts.length : 0;

      // 1) تحديث السجل العام (للتوافق)
      const h = getHist();
      const e = h[c.pathKey] = h[c.pathKey] || { units: {}, unitDone: [] };
      e.units[u] = e.units[u] || [];
      if (!e.units[u].includes(l)) e.units[u].push(l);
      if (lessonTotal && e.units[u].length >= lessonTotal && !e.unitDone.includes(u)) e.unitDone.push(u);
      e.lastUnit = c.unit; e.lastLesson = c.lesson;
      saveHist(h);

      // 2) تحديث السجل الذكي المستقل لكل شعبة + إكمال الوحدات تلقائياً
      const sh = getSmartHist();
      const secKey = getSectionHistKey(c, slot);
      const se = sh[secKey] = sh[secKey] || { units: {}, unitDone: [] };
      se.units[u] = se.units[u] || [];
      if (!se.units[u].includes(l)) se.units[u].push(l);
      if (lessonTotal && se.units[u].length >= lessonTotal && !se.unitDone.includes(u)) se.unitDone.push(u);
      se.lastUnit = c.unit; se.lastLesson = c.lesson;
      saveSmartHist(sh);

      // 3) مزامنة الشعب الأخرى في نفس الأسبوع والصف
      const ws = getWeekSync();
      const groupKey = getGradeGroupKey(c, slot, run && run.weekKey);
      const list = ws[groupKey] = ws[groupKey] || [];
      const sessIdx = getSessionNumInWeekForSlot(slot);
      if (!list.some(x => x.sessIdx === sessIdx && nrm(x.lesson) === l)) {
        list.push({ sessIdx, unit: c.unit, lesson: c.lesson, section: slot ? slot.sectionCode : '' });
        saveWeekSync(ws);
      }
    }
    if (run && run.slotId) {
      const pm = safeParse(getState(K_PREPMAP), {});
      pm[(run.weekKey || currentWeekKey()) + '|' + run.slotId] = true;
      setState(K_PREPMAP, JSON.stringify(pm));
      if (slot) {
        slot.lessonPrepared = true;
        slot.status = 'prepared';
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
          addonType: (tpl && tpl.addonMode) || cfg.defaultAddon || addonsToMode(cfg.selectedAddons),
          addonSummary: formatAddonsText(getEffectiveAddons(cfg, tpl)),
          templateName: tpl ? tpl.name : undefined,
          matchReason: (run && run.alreadyPreparedSkipped) ? 'محضّرة مسبقاً' : (c.matchReason || 'ذكي تلقائي')
        });
      }
    }
    if (cfg.autoSaveTemplate && c.lesson && !(run && run.alreadyPreparedSkipped)) {
      const exists = getTemplates().some(t => nrm(t.lessonHint) === nrm(c.lesson) && nrm(t.subjectName) === nrm((liveSlots.find(s => s.id === (run && run.slotId)) || {}).subjectName || ''));
      if (!exists) snapshotTemplateFromRun(run, cfg);
    }

    const queue = getQueue();
    if (isBgRunning()) {
      const doneDetail = (run && run.alreadyPreparedSkipped)
        ? ('محضّرة مسبقاً' + (c.lesson ? ': ' + c.lesson : ' ✓'))
        : (c.lesson ? ('تم: ' + c.lesson) : 'تم إرسال الحفظ ✓');
      if (queue.length > 0 && getState(K_BG_STOP) !== '1') {
        const nextItem = queue.shift();
        saveQueue(queue);
        updateBgCurrent({ itemStatus: 'done', itemDetail: doneDetail, currentDetail: doneDetail });
        const st = getBgState();
        if (st && Array.isArray(st.items)) {
          const nextIdx = st.items.findIndex(x => x.slotId === nextItem.slotId && x.status === 'pending');
          if (nextIdx >= 0) {
            st.currentIdx = nextIdx;
            st.items[nextIdx].status = 'running';
            st.currentLabel = st.items[nextIdx].label;
            st.currentDetail = 'فتح الحصة التالية…';
            st.currentStep = 1;
            saveBgState(st);
          }
        }
        if (IS_BG_WORKER) {
          setRun({ slotId: nextItem.slotId, templateId: nextItem.templateId || null, started: Date.now(), tried: [], assignedTypes: [], currentAssignType: null, assignDone: false, ctx: {}, weekKey: currentWeekKey() });
          setState(K_CURRENT_SLOT, nextItem.slotId);
          setState(K_PREP_BUSY, '1');
          setStep(1);
          if (nextItem.href) { location.href = nextItem.href; return; }
        } else {
          scheduleNextQueueItem(nextItem, 850);
          return;
        }
      }
      updateBgCurrent({ itemStatus: 'done', itemDetail: doneDetail, currentDetail: 'اكتمل تحضير جميع الحصص ✓', active: false });
      setState(K_PREP_BUSY, null);
      setRun(null);
      saveQueue([]);
      activeStep = 0;
      setState(K_ACTIVE_STEP, '0');
      const stDone = getBgState();
      if (stDone) { stDone.active = false; stDone.finishedAt = Date.now(); stDone.summaryMsg = 'تم إرسال حفظ ' + stDone.doneCount + ' من ' + stDone.total + ' حصة'; saveBgState(stDone); }
      if (!IS_BG_WORKER && !isTimetablePageActive()) goToSchedulePage();
      return;
    }

    if (queue.length > 0) {
      const nextItem = queue.shift();
      saveQueue(queue);
      showToast('تم حفظ الحصة — جاري الانتقال للحصة التالية في الطابور (' + (queue.length + 1) + ' متبقية)');
      scheduleNextQueueItem(nextItem, 700);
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
      if (isLessonPrepStep1()) {
        if (run.unknownSince) patchRun({ unknownSince: 0 });
        await runStep1(run);
      } else if (isLessonPrepStep2()) {
        if (run.unknownSince) patchRun({ unknownSince: 0 });
        await runStep2(run);
      } else if (currentBank()) {
        if (run.unknownSince) patchRun({ unknownSince: 0 });
        await runBankPage(run);
      } else {
        // دعم نوافذ تفاصيل الحصة سواء فُتحت كصفحة مستقلة أو كنافذة جانبية فوق الجدول
        const modal = findTopModal();
        const allowOpenPrep = !run.sawStep2 && !run.currentAssignType;
        const onManageLecture = /managelecture|lecturedetails|lessondetails/i.test(location.href || '');
        const bodyNrm = (onManageLecture && !modal) ? nrm(pageBodyText()) : '';
        const hasIenIframe = onManageLecture && !modal && Array.from(document.querySelectorAll('iframe')).some(f => !inApp(f) && /iencontent|ien\.edu\.sa/i.test(f.getAttribute('src') || ''));
        const hasEditOnlyBtn = onManageLecture && !modal && Boolean(findBtn(['تعديل محتويات الدرس', 'تعديل إعداد الدرس', 'تعديل الدرس', 'تعديل'], { noChrome: true, exact: true }));
        const hasPreparedView = onManageLecture && !modal && !run.sawStep2 && (
          hasIenIframe
          || Boolean(findBtn(['طباعة الدرس', 'حذف الدرس'], { noChrome: true }))
          || (/اثراء:|واجب:|اختبار:|نشاطتفاعلي|الاهدافالتيسيكتسبها/.test(bodyNrm) && hasEditOnlyBtn)
        ) && !findBtn(['قم بإعداد الدرس الآن', 'إعداد الدرس الآن', 'قم باعداد الدرس الان', 'اعداد الدرس الان'], { noChrome: true });
        if (hasPreparedView && !run.allowEditPrepared) {
          const detectedTitle = Array.from(document.querySelectorAll('h1,h2,h3,h4,.card-title,.lesson-title')).filter(e => !inApp(e) && !inPageChrome(e) && isVisible(e)).map(e => txt(e).replace(/\s+/g, ' ').trim()).find(t => t && !/المعلوماتالاساسيه|اعدادالدرس|التغذيهالراجعه/.test(nrm(t))) || '';
          const skippedRun = patchRun({
            alreadyPreparedSkipped: true,
            ctx: Object.assign({}, run.ctx || {}, detectedTitle ? { lesson: detectedTitle } : {})
          });
          engineSay('الحصة محضّرة مسبقاً ✓');
          finishSuccess(skippedRun);
          return;
        }
        let prepBtn = allowOpenPrep ? ((modal && findStartPrepButton(modal, { allowGenericEdit: Boolean(run.allowEditPrepared) })) || (!isTimetablePageActive() && findStartPrepButton(document, { noTabs: Boolean(run.clickedWizardPrepTab), allowGenericEdit: Boolean(run.allowEditPrepared) }))) : null;
        if (!prepBtn && allowOpenPrep && !modal && !isTimetablePageActive()) {
          for (const ifr of Array.from(document.querySelectorAll('iframe'))) {
            if (!ifr || ifr.id === 'td-bg-runner' || inApp(ifr) || !isVisible(ifr)) continue;
            try {
              const iDoc = ifr.contentDocument;
              if (!iDoc || !iDoc.body) continue;
              const iTxt = nrm(txt(iDoc.body));
              if (iTxt.includes('المسارالتعليمي') || iTxt.includes('استراتيجياتالتدريس') || iTxt.includes('حفظوانهاء')) {
                const rawSrc = ifr.getAttribute('src') || ifr.src || '';
                if (rawSrc && /multilessondetails|teacher\/lessons|lessonprep/i.test(rawSrc)) {
                  const cleanUrl = new URL(rawSrc, location.href).href.replace(/([?&])isNotUserLayout=True&?/i, '$1').replace(/[?&]$/, '');
                  engineSay('فتح نموذج إعداد الدرس…');
                  location.href = cleanUrl;
                  return;
                }
              }
              const iBtn = findStartPrepButton(iDoc, { noTabs: true });
              if (iBtn) { prepBtn = iBtn; break; }
            } catch (e) {}
          }
        }
        if (prepBtn && (!run.lastOpenPrepAt || Date.now() - run.lastOpenPrepAt > 2500)) {
          const isTabClick = isWizardTabEl(prepBtn);
          patchRun(Object.assign({ lastOpenPrepAt: Date.now(), unknownSince: 0 }, isTabClick ? { clickedWizardPrepTab: true } : {}));
          engineSay('تم فتح الحصة — الضغط على «' + (getControlLabel(prepBtn).slice(0, 26) || 'إعداد الدرس') + '»…');
          const h = prepBtn.getAttribute && (prepBtn.getAttribute('href') || prepBtn.getAttribute('data-url') || '');
          hardClick(prepBtn);
          if (!isTabClick && h && h !== '#' && !h.startsWith('#') && !h.toLowerCase().startsWith('javascript:')) {
            await sleep(500);
            if (!isLessonPrepPage()) location.href = new URL(h, location.href).href;
          }
        } else if (isTimetablePageActive() && !modal && run.saveAttempted) {
          engineSay('تم حفظ الدرس والعودة للجدول ✓');
          finishSuccess(run);
          return;
        } else if (run.saveAttempted && !modal && !findLateDialog() && !findErrorToast() && (
          /managelecture|lecturedetails|lessondetails/i.test(location.href || '')
          || Date.now() - (run.saveClickedAt || 0) > 1500
        )) {
          engineSay('تم حفظ الدرس بنجاح ✓');
          finishSuccess(run);
          return;
        } else if (!allowOpenPrep && findBtn(['عودة', 'رجوع'], { exact: true })) {
          const backBtn = findBtn(['عودة', 'رجوع'], { exact: true });
          hardClick(backBtn);
          patchRun({ currentAssignType: null, unknownSince: 0 });
          await sleep(450);
        } else if (!isTimetablePageActive()) {
          const curUrlKey = location.href.split('#')[0];
          const unknownSince = (run.unknownSince && run.unknownUrl === curUrlKey) ? run.unknownSince : Date.now();
          if (!run.unknownSince || run.unknownUrl !== curUrlKey) {
            patchRun({ unknownSince, unknownUrl: curUrlKey });
          } else if (Date.now() - unknownSince > 9000) {
            const sampleBtns = Array.from(document.querySelectorAll('a, button, input[type="button"], [role="button"]')).filter(b => !inApp(b) && !inPageChrome(b) && isVisible(b)).map(b => getControlLabel(b)).filter(Boolean).slice(0, 20).join(' | ');
            const headings = Array.from(document.querySelectorAll('h1,h2,h3,h4,.card-title,.modal-title,.wizard .current,.steps .current')).filter(e => !inApp(e) && !inPageChrome(e) && isVisible(e)).map(e => txt(e).replace(/\s+/g, ' ').trim()).filter(Boolean).slice(0, 5).join(' / ');
            const ifrSnap = Array.from(document.querySelectorAll('iframe')).filter(f => f.id !== 'td-bg-runner' && !inApp(f)).map(f => (f.id || 'ifr') + '[' + (isVisible(f) ? 'vis' : 'hid') + '|src=' + String(f.getAttribute('src') || '').slice(0, 70) + ']').join(', ');
            const selSnap = Array.from(document.querySelectorAll('select,input,textarea')).filter(x => !inApp(x) && !inPageChrome(x) && isVisible(x)).length;
            saveLastDiag('UNEXPECTED_PAGE | URL: ' + location.href + ' | INPS: ' + selSnap + ' | HEAD: ' + (headings || 'none') + (ifrSnap ? ' | IFRAMES: ' + ifrSnap : '') + ' | BTNS: ' + sampleBtns);
            abortRun('وصلت لصفحة غير متوقعة — اضغط «نسخ التشخيص»', 'warn', !isBgRunning());
            if (!IS_BG_WORKER) renderRunBanner();
          }
        }
      }
    } catch (e) {
      if (!(e instanceof AbortRun)) console.error('[TD7]', e);
    } finally {
      engineBusy = false;
    }
  }

  // ---------- استخراج الجدول (جداول تقليدية + شبكات CSS + كشف الألوان والأيقونات) والتنقل بين الأسابيع ----------
  const GRID_PERIOD_WORDS = [['الاولي', 1], ['الثانيه', 2], ['الثالثه', 3], ['الرابعه', 4], ['الخامسه', 5], ['السادسه', 6], ['السابعه', 7], ['الثامنه', 8], ['التاسعه', 9]];
  const GRID_GRADE_RE = /((?:ال)?(?:أول|اول|ثاني|ثالث|رابع|خامس|سادس)\s*(?:ابتدائي|متوسط|ثانوي))\s*[-/\\]?\s*([0-9٠-٩A-Za-zأ-ي]+)?/;
  const GRID_GRADE_RE_G = new RegExp(GRID_GRADE_RE.source, 'g');
  let cssGridCache = { t: 0, val: [] };

  function parseRGB(s) {
    const m = String(s || '').match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const p = m[1].split(/[,\s/]+/).filter(Boolean).map(Number);
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
  }
  function hueClass(c) {
    if (!c || c.a === 0) return null;
    const mx = Math.max(c.r, c.g, c.b), mn = Math.min(c.r, c.g, c.b), d = mx - mn;
    if (d < 35) return null;
    let h;
    if (mx === c.r) h = ((c.g - c.b) / d) % 6; else if (mx === c.g) h = (c.b - c.r) / d + 2; else h = (c.r - c.g) / d + 4;
    h = (h * 60 + 360) % 360;
    if (h >= 80 && h < 175) return 'green';
    if (h >= 10 && h < 60) return 'orange';
    if (h < 10 || h >= 335) return 'red';
    if (h >= 185 && h < 255) return 'blue';
    if (h >= 255 && h < 335) return 'purple';
    return null;
  }
  const parseAttendanceDone = (raw) => {
    const t = nrm(toAsciiDigits(raw));
    if (/لم(يتم)?(ي)?رصد|غيرمرصود|لميرصد|بانتظارالرصد/.test(t)) return false;
    return /تمرصد|مرصود|تمتحضيرالطلاب|تمرصدالحضور/.test(t);
  };
  function isAttNode(e, box) {
    for (let n = e; n && n !== box; n = n.parentElement) {
      if (inApp(n)) return true;
      const nn = nrm(n.textContent || '').replace(/^(لميتم|يتم|لم|تم)/, '');
      if (nn.length > 0 && nn.length <= 22 && /^(ي|ت)?رصد|^الحضور|^الغياب|^تحفيز/.test(nn)) return true;
    }
    return false;
  }
  const STATUS_BY_HUE = { green: 'prepared', orange: 'missed', red: 'missed', blue: 'pending', purple: 'active' };
  function pickBestHue(votes) {
    let best = null;
    Object.keys(votes).forEach(k => { if (!best || votes[k] > votes[best]) best = k; });
    return best;
  }
  function iconVotes(box) {
    const votes = {}; let n = 0;
    box.querySelectorAll('svg, svg *, i, img, span, div, b, strong, p').forEach(e => {
      if (n++ > 140 || inApp(e) || isAttNode(e, box)) return;
      const r = e.getBoundingClientRect();
      if (!r.width || r.width > 46 || r.height > 46) return;
      const st = getComputedStyle(e);
      const cands = [];
      if (st.fill && st.fill !== 'none') cands.push(st.fill);
      if (st.backgroundColor) cands.push(st.backgroundColor);
      if (/^(svg|i|img)$/i.test(e.tagName)) cands.push(st.color);
      cands.forEach(c => { const k = hueClass(parseRGB(c)); if (k) votes[k] = (votes[k] || 0) + 1; });
    });
    return votes;
  }
  function textColorVotes(box) {
    const votes = {}; let n = 0;
    box.querySelectorAll('*').forEach(e => {
      if (n++ > 80 || inApp(e) || e.children.length || isAttNode(e, box)) return;
      const t = (e.textContent || '').trim();
      if (t.length < 2 || t.length > 30 || GRID_GRADE_RE.test(t)) return;
      const k = hueClass(parseRGB(getComputedStyle(e).color));
      if (k) votes[k] = (votes[k] || 0) + 1;
    });
    return votes;
  }
  function detectSlotStatusFromBox(box, rawTxt) {
    const t = nrm(toAsciiDigits(rawTxt));
    if (/لميتم(اعداد|تحضير)|غيرمحضر|لمتحضر|لميحضر/.test(t)) return 'missed';
    if (/بانتظار(التحضير|الاعداد)/.test(t)) return 'pending';
    if (/تم(اعداد|تحضير)(الدرس|الحصه)?|تعديلالمحتوي|تعديلمحتوي/.test(t)) return 'prepared';
    let best = pickBestHue(iconVotes(box));
    if (!best) best = pickBestHue(textColorVotes(box));
    if (!best) {
      const votes = {};
      [box, box.firstElementChild].forEach(el => {
        if (!el || inApp(el)) return;
        const st = getComputedStyle(el);
        if (parseFloat(st.borderTopWidth) >= 1) {
          const k = hueClass(parseRGB(st.borderTopColor));
          if (k) votes[k] = (votes[k] || 0) + 1;
        }
      });
      best = pickBestHue(votes);
    }
    return STATUS_BY_HUE[best] || 'pending';
  }
  function extractHrefFromCell(cell) {
    const links = Array.from(cell.querySelectorAll('a[href], [data-url], [data-href], [onclick]')).filter(el => !inApp(el));
    const scored = [];
    for (const a of links) {
      let raw = a.getAttribute('href') || a.getAttribute('data-url') || a.getAttribute('data-href') || '';
      if (!raw || raw === '#' || raw.toLowerCase().startsWith('javascript:')) {
        const oc = a.getAttribute('onclick') || '';
        const m = oc.match(/(['"])((?:https?:\/\/schools\.madrasati\.sa)?\/(?:SchoolSchedule|Teacher)\/[^'"]+)\1/i);
        raw = m ? m[2] : '';
      }
      if (!raw || raw === '#' || raw.toLowerCase().startsWith('javascript:')) continue;
      const lb = nrm(getControlLabel(a));
      if (NON_PREP_URL_RE.test(raw) || NON_PREP_TXT_RE.test(lb)) continue;
      let sc = 1;
      if (/lesson|prepare|prep|plan|setup|edit|detail|managelecture/i.test(raw)) sc += 10;
      if (/اعداد|تحضير|تعديل|درس/.test(lb)) sc += 8;
      if (lb.length > 2) sc += 2;
      scored.push({ raw, sc });
    }
    scored.sort((x, y) => y.sc - x.sc);
    if (!scored.length) return '';
    try { return new URL(scored[0].raw, location.href).href; } catch (e) { return scored[0].raw; }
  }
  function scanCssScheduleGrid(force) {
    if (!force && Date.now() - cssGridCache.t < 1500) return cssGridCache.val;
    let out = [];
    try {
      const all = Array.from(document.querySelectorAll('div,span,th,td,p,a,strong,b,li'));
      const heads = [], days = [];
      for (const el of all) {
        if (el.children.length > 2 || inApp(el)) continue;
        const raw = (el.textContent || '').trim();
        if (!raw || raw.length > 20) continue;
        const t = nrm(raw);
        const pw = GRID_PERIOD_WORDS.find(p => t === 'الحصه' + p[0]);
        if (pw) { if (isVisible(el) && !heads.some(h => h.order === pw[1])) heads.push({ order: pw[1], el, r: el.getBoundingClientRect() }); continue; }
        const dy = WEEK_DAYS.find(d => d.match.some(m => nrm(m) === t));
        if (dy && isVisible(el)) days.push({ key: dy.key, el, r: el.getBoundingClientRect() });
      }
      if (heads.length >= 3) {
        const headBottom = Math.max.apply(null, heads.map(h => h.r.bottom));
        const dayList = [];
        days.filter(d => d.r.top >= headBottom - 4).forEach(d => { if (!dayList.some(x => x.key === d.key)) dayList.push(d); });
        if (dayList.length) {
          const centers = heads.map(h => h.r.left + h.r.width / 2).sort((a, b) => a - b);
          const diffs = []; for (let i = 1; i < centers.length; i++) diffs.push(centers[i] - centers[i - 1]);
          diffs.sort((a, b) => a - b);
          const colW = diffs.length ? diffs[Math.floor(diffs.length / 2)] : 200;
          const span = Math.max.apply(null, heads.map(h => h.r.right)) - Math.min.apply(null, heads.map(h => h.r.left));
          const bands = dayList.map(d => {
            let el = d.el, band = null;
            while (el && el.parentElement) {
              const r = el.getBoundingClientRect();
              if (r.width >= span * 0.9) {
                const inside = dayList.filter(x => el.contains(x.el)).length;
                if (inside <= 1 && r.height < 600) band = r;
                break;
              }
              el = el.parentElement;
            }
            return { day: d, band };
          });
          const sortedDays = dayList.slice().sort((a, b) => a.r.top - b.r.top);
          const dayForY = (y) => {
            const hit = bands.find(b => b.band && y >= b.band.top && y <= b.band.bottom);
            if (hit) return hit.day.key;
            let cur = null;
            for (const d of sortedDays) { if (d.r.top <= y + 6) cur = d.key; }
            return cur;
          };
          const leaves = all.filter(el => {
            if (inApp(el) || el.children.length > 3) return false;
            const t = (el.textContent || '');
            if (t.length > 80 || !GRID_GRADE_RE.test(t)) return false;
            if (Array.from(el.children).some(c => GRID_GRADE_RE.test(c.textContent || ''))) return false;
            return isVisible(el) && el.getBoundingClientRect().top >= headBottom - 4;
          });
          const seen = new Set();
          for (const leaf of leaves) {
            let cell = leaf;
            while (cell.parentElement) {
              const par = cell.parentElement;
              const pr = par.getBoundingClientRect();
              if (!pr.width || pr.width > colW * 1.08) break;
              if (((par.textContent || '').match(GRID_GRADE_RE_G) || []).length > 1) break;
              cell = par;
            }
            const r = cell.getBoundingClientRect();
            const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
            let hd = heads[0], bestD = 1e9;
            heads.forEach(h => { const dx = Math.abs(h.r.left + h.r.width / 2 - cx); if (dx < bestD) { bestD = dx; hd = h; } });
            const dayName = dayForY(cy);
            if (!dayName) continue;
            const key = dayName + '|' + hd.order;
            if (seen.has(key)) continue;
            seen.add(key);

            const clone = cell.cloneNode(true);
            clone.querySelectorAll('.td-inline-prep-wrap,.td-empty-note').forEach(n => n.remove());
            const lines = String(clone.innerText || clone.textContent || '').split('\n').map(s => s.trim()).filter(Boolean);
            const rawTxt = lines.join(' ');
            const normRaw = nrm(rawTxt);
            if (/لايوجددرس|لايوجدحص|غيرمسند|لميسند|لايوجدمقر|فسحه|استراحه|الاصطفاف|الطابور|اجازه|عطله|يوموطني|يومالتاسيس/.test(normRaw)) continue;
            const gm = toAsciiDigits(rawTxt).match(GRID_GRADE_RE);
            const gradeLine = lines.find(l => GRID_GRADE_RE.test(l)) || '';
            const subjLine = lines.find(l => l !== gradeLine && !/رصد\s*الحضور/.test(l) && !GRID_GRADE_RE.test(l) && /[ء-ي]/.test(l)) || '';
            const subj = subjLine || (ALL_SAUDI_SUBJECTS.find(s => rawTxt.includes(s)) || 'حصة');
            const status = detectSlotStatusFromBox(cell, rawTxt);
            const attendanceDone = parseAttendanceDone(rawTxt);
            const periodNum = 'الحصة ' + (['', 'الأولى', 'الثانية', 'الثالثة', 'الرابعة', 'الخامسة', 'السادسة', 'السابعة', 'الثامنة', 'التاسعة'][hd.order] || hd.order);
            const sectionCode = gm && gm[2] ? gm[2].trim() : '—';
            const id = (dayName + '_' + hd.order + '_' + subj.trim() + '_' + sectionCode).replace(/\s+/g, '_');
            const href = extractHrefFromCell(cell);
            out.push({
              cell,
              slot: {
                id, dayName, periodNum, periodOrder: hd.order,
                subjectName: subj.trim(),
                gradeName: gm ? gm[1].trim() : '—',
                sectionCode, status, attendanceDone,
                lessonPrepared: status === 'prepared',
                rowIdx: WEEK_DAYS.findIndex(w => w.key === dayName),
                colIdx: hd.order,
                href
              }
            });
          }
        }
      }
    } catch (e) { out = []; }
    cssGridCache = { t: Date.now(), val: out };
    return out;
  }
  function findCssGridContainer(entries) {
    if (!entries || !entries.length) return null;
    let node = entries[0].cell;
    while (node && node.parentElement && node.parentElement !== document.body && node.parentElement !== document.documentElement) {
      if (entries.every(e => node.contains(e.cell))) return node;
      node = node.parentElement;
    }
    return entries[0].cell.parentElement || null;
  }

  function scanScheduleTables() {
    const daysKeywords = ['الأحد', 'الاحد', 'الاثنين', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الاربعاء', 'الخميس'];
    const entries = [];
    let hasRealTable = false;
    let primaryTable = null;
    let primaryHeaderIsDays = false;

    document.querySelectorAll('table').forEach(tbl => {
      if (inApp(tbl)) return;
      const tblTxt = nrm(tbl.innerText || tbl.textContent || '');
      const dayHits = daysKeywords.filter(d => tblTxt.includes(nrm(d))).length;
      if (dayHits < 2) return;
      hasRealTable = true;
      if (!primaryTable) primaryTable = tbl;

      const allRows = Array.from(tbl.querySelectorAll('tr')).filter(tr => !inApp(tr) && tr.closest('table') === tbl);
      if (!allRows.length) return;
      const headerRow = tbl.querySelector('thead tr') || allRows[0];
      const headers = Array.from(headerRow.querySelectorAll('th, td')).map(h => txt(h).trim().replace(/\s+/g, ' '));
      const headerIsDays = daysKeywords.filter(d => nrm(headers.join(' ')).includes(nrm(d))).length >= 2;
      if (tbl === primaryTable) primaryHeaderIsDays = headerIsDays;

      allRows.forEach((tr, rIdx) => {
        if (tr === headerRow && headerRow.parentElement && headerRow.parentElement.tagName === 'THEAD') return;
        if (tr === headerRow && (tr.querySelectorAll('th').length > 1 || headerIsDays)) return;
        const cells = Array.from(tr.querySelectorAll('th, td')).filter(c => c.closest('tr') === tr);
        if (cells.length < 2) return;
        const rowLabel = txt(cells[0]).trim().replace(/\s+/g, ' ');
        const isRowDay = !headerIsDays && daysKeywords.some(d => nrm(rowLabel).includes(nrm(d)));

        cells.forEach((cell, cIdx) => {
          if (cIdx === 0) return;
          // استخراج النص الحقيقي للخلية بدون العناصر التي أضافتها الأداة
          const clone = cell.cloneNode(true);
          clone.querySelectorAll('.td-inline-prep-wrap,.td-empty-note').forEach(n => n.remove());
          const rawTxt = txt(clone).trim().replace(/\s+/g, ' ');
          const normRaw = nrm(rawTxt);
          if (!rawTxt || rawTxt.length < 3 || rawTxt === '-' || rawTxt === 'لا يوجد' || rawTxt === 'فراغ') {
            cell.classList.add('td-cell-empty');
            return;
          }
          // تجاهل الخلايا الفارغة أو الإجازات أو الفسح أو رسائل «لا يوجد درس معد أو مسند للمعلم»
          if (/لايوجددرس|لايوجدحص|غيرمسند|لميسند|لايوجدمقر|فسحه|استراحه|الاصطفاف|الطابور|اجازه|عطله|يوموطني|يومالتاسيس/.test(normRaw)) {
            cell.classList.add('td-cell-empty');
            return;
          }
          cell.classList.remove('td-cell-empty');
          const daySrc = isRowDay ? rowLabel : (headers[cIdx] || '');
          const periodSrc = isRowDay ? (headers[cIdx] || 'الحصة ' + cIdx) : (rowLabel || 'الحصة ' + rIdx);
          const dayName = normalizeDayName(daySrc);
          if (dayName === 'السبت') return;
          const periodNum = periodSrc.length > 26 ? ('الحصة ' + (isRowDay ? cIdx : rIdx)) : periodSrc;
          const parsedOrder = extractPeriodOrder(periodSrc);
          const periodOrder = parsedOrder < 99 ? parsedOrder : (isRowDay ? cIdx : rIdx);
          const gMatch = toAsciiDigits(rawTxt).match(GRID_GRADE_RE);
          const subj = ALL_SAUDI_SUBJECTS.find(s => rawTxt.includes(s)) || rawTxt.slice(0, 28);
          const attendanceDone = parseAttendanceDone(rawTxt);
          // كشف دقيق جداً من أيقونة وإطار مدرستي الحقيقيين + تحليل الألوان (أخضر/أزرق/برتقالي-أحمر/بنفسجي)
          const hasExplicitUnprep = /لايوجد|غيرمعد|غيرمحضر|لميتماعداد|لميتملتحضير|بانتظار/.test(normRaw);
          const hasMissedText = /لميتم(اعداد|تحضير)|غيرمحضر|لمتحضر|لميحضر/.test(normRaw);
          const hasPreparedText = /تماعداد|تمتحضير|تعديلالمحتوي|تعديلمحتوي/.test(normRaw);
          let hasBlueWaitingMark = false;
          let hasGreenPreparedMark = false;
          try {
            const waitIcons = cell.querySelectorAll('i[class*="hourglass"],i[class*="clock"],i[class*="waiting"],i[class*="pending"],i[class*="sand"],svg[class*="hourglass"],svg[class*="clock"]');
            for (const wi of waitIcons) {
              if (inApp(wi)) continue;
              hasBlueWaitingMark = true;
              break;
            }
            const checkIcons = cell.querySelectorAll('i[class*="fa-check"],i[class*="check-circle"],i[class*="circle-check"]');
            for (const ic of checkIcons) {
              if (inApp(ic)) continue;
              const holder = ic.closest('div,span,p,a');
              const ht = holder ? nrm(txt(holder)) : '';
              if (ht.includes('الحضور') || ht.includes('الغياب') || ht.includes('رصد')) continue;
              hasGreenPreparedMark = true;
              break;
            }
            const innerCards = cell.querySelectorAll('div,a');
            for (const box of innerCards) {
              if (inApp(box)) continue;
              const cs = window.getComputedStyle(box);
              const bc = cs && cs.borderTopColor;
              const bw = parseFloat((cs && cs.borderTopWidth) || '0');
              if (bw < 0.8) continue;
              const mCol = bc && bc.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
              if (!mCol) continue;
              const rr = Number(mCol[1]), gg = Number(mCol[2]), bb = Number(mCol[3]);
              if (bb > 110 && bb > rr + 35 && bb > gg + 12) {
                hasBlueWaitingMark = true;
              } else if (gg > 110 && gg > rr + 35 && gg > bb + 25) {
                const bt = nrm(txt(box));
                if (bt.length > 3 && !bt.includes('الحضورفقط')) hasGreenPreparedMark = true;
              }
            }
          } catch (e) {}
          const boxStatus = detectSlotStatusFromBox(cell, rawTxt);
          const status = (hasPreparedText || (!hasExplicitUnprep && !hasBlueWaitingMark && hasGreenPreparedMark))
            ? 'prepared'
            : (hasMissedText ? 'missed' : ((hasBlueWaitingMark || hasExplicitUnprep) ? 'pending' : boxStatus));
          const lessonPrepared = status === 'prepared';
          const id = (dayName + '_' + periodOrder + '_' + subj).replace(/\s+/g, '_');
          const href = extractHrefFromCell(cell);
          entries.push({
            cell,
            slot: {
              id, dayName, periodNum, periodOrder, subjectName: subj,
              gradeName: gMatch ? gMatch[1].trim() : '—',
              sectionCode: (gMatch && gMatch[2]) ? gMatch[2].trim() : '—',
              status,
              attendanceDone,
              lessonPrepared,
              rowIdx: rIdx,
              colIdx: cIdx,
              href
            }
          });
        });
      });
    });

    if (!entries.length && !hasRealTable) {
      const cssEntries = scanCssScheduleGrid(true);
      if (cssEntries.length) {
        entries.push(...cssEntries);
        hasRealTable = true;
        primaryTable = findCssGridContainer(cssEntries);
      }
    }

    return { entries, hasRealTable, primaryTable, primaryHeaderIsDays };
  }

  function findLiveCellForSlot(slot) {
    if (!slot) return null;
    const cached = liveCellMap.get(slot.id);
    if (cached && cached.isConnected && !inApp(cached)) return cached;

    const { entries } = scanScheduleTables();
    if (entries.length) {
      entries.forEach(e => liveCellMap.set(e.slot.id, e.cell));
      const exact = entries.find(e => e.slot.id === slot.id);
      if (exact) return exact.cell;
      const byDayPeriod = entries.find(e => e.slot.dayName === slot.dayName && e.slot.periodOrder === slot.periodOrder);
      if (byDayPeriod) return byDayPeriod.cell;
      const nSubj = nrm(slot.subjectName);
      const nSec = slot.sectionCode && slot.sectionCode !== '—' ? nrm(slot.sectionCode) : '';
      const byPosSubj = entries.find(e => e.slot.rowIdx === slot.rowIdx && e.slot.colIdx === slot.colIdx && nrm(e.slot.subjectName) === nSubj);
      if (byPosSubj) return byPosSubj.cell;
      if (nSec) {
        const byDaySubjSec = entries.find(e => e.slot.dayName === slot.dayName && nrm(e.slot.subjectName).includes(nSubj) && nrm(e.slot.sectionCode) === nSec);
        if (byDaySubjSec) return byDaySubjSec.cell;
      }
      const byDaySubj = entries.find(e => e.slot.dayName === slot.dayName && nrm(e.slot.subjectName).includes(nSubj));
      if (byDaySubj) return byDaySubj.cell;
      if (slot.href) {
        const byHref = entries.find(e => e.slot.href && e.slot.href === slot.href);
        if (byHref) return byHref.cell;
      }
    }

    // بحث احتياطي بالرابط أو باسم المادة داخل الجدول
    if (slot.href) {
      const a = Array.from(document.querySelectorAll('a[href]')).find(el => !inApp(el) && el.href === slot.href);
      if (a) return a.closest('td') || a;
    }
    const nSubj = nrm(slot.subjectName);
    if (nSubj.length >= 3) {
      const nSec = slot.sectionCode && slot.sectionCode !== '—' ? nrm(slot.sectionCode) : '';
      const cell = Array.from(document.querySelectorAll('table td')).find(td => {
        if (inApp(td)) return false;
        const t = nrm(txt(td));
        return t.includes(nSubj) && (!nSec || t.includes(nSec));
      });
      if (cell) return cell;
    }
    return null;
  }

  function scrapeSchedule() {
    const { entries, hasRealTable } = scanScheduleTables();
    liveCellMap.clear();
    entries.forEach(e => liveCellMap.set(e.slot.id, e.cell));
    const extracted = entries.map(e => e.slot);

    const pm = safeParse(getState(K_PREPMAP), {});
    const wk = currentWeekKey();
    extracted.forEach(s => {
      if (!s.lessonPrepared && s.status !== 'missed' && pm[wk + '|' + s.id]) {
        s.lessonPrepared = true;
        s.status = 'prepared';
      }
    });
    if (extracted.length > 0 || hasRealTable) {
      liveSlots = extracted;
      setState(K_LIVE_SLOTS, JSON.stringify(liveSlots));
    }
    return extracted;
  }

  // ---------- التحكم المباشر بالأسابيع من داخل الأداة (يدعم الأزرار الأيقونية، الروابط، والقوائم، وإعادة تحميل الصفحة) ----------
  function findWeekSelect() {
    const selects = Array.from(document.querySelectorAll('select')).filter(s => !inApp(s) && s.options && s.options.length >= 2);
    return selects.find(s => {
      const sample = Array.from(s.options).slice(0, 8).map(o => o.text || '').join(' ');
      return /الأسبوع|الاسبوع|14\d{2}\//.test(sample);
    }) || null;
  }

  function findDateHeaderEl() {
    const re = /14\d{2}\/\d{2}\/\d{2}\s*[-–—]\s*14\d{2}\/\d{2}\/\d{2}/;
    let best = null;
    for (const el of document.querySelectorAll('h1,h2,h3,h4,h5,div,span,p,label,strong,b')) {
      if (inApp(el) || el.children.length > 5) continue;
      const t = txt(el);
      if (re.test(t) && t.length < 80 && isVisible(el)) {
        if (!best || t.length < best.len) best = { el, len: t.length };
      }
    }
    return best ? best.el : null;
  }

  function findWeekNavControl(direction) {
    const isPrev = direction === 'prev';
    const textKeys = isPrev
      ? ['الاسبوعالسابق', 'السابق', 'السابقه', 'prev', 'previous', 'weekprev']
      : ['الاسبوعالتالي', 'التالي', 'التاليه', 'next', 'weeknext'];
    const allCtrl = Array.from(document.querySelectorAll('a, button, [role="button"], input[type="button"], input[type="submit"]'))
      .filter(el => !inApp(el) && isVisible(el) && !el.disabled);

    // 1) مطابقة النص أو العنوان أو aria-label أو tooltip
    const byMeta = allCtrl.find(el => {
      const meta = nrm([
        getControlLabel(el),
        el.getAttribute('title'),
        el.getAttribute('aria-label'),
        el.getAttribute('data-bs-original-title'),
        el.getAttribute('data-original-title'),
        el.getAttribute('id'),
        el.getAttribute('name')
      ].filter(Boolean).join(' '));
      return textKeys.some(k => meta.includes(k));
    });
    if (byMeta) return byMeta;

    // 2) أزرار الأسهم الأيقونية بجانب تاريخ الأسبوع الهجري (أشهر نمط في مدرستي)
    const dateEl = findDateHeaderEl();
    if (dateEl) {
      const dateRect = dateEl.getBoundingClientRect();
      let box = dateEl.parentElement;
      for (let depth = 0; depth < 3 && box && box !== document.body; depth++) {
        const siblings = Array.from(box.querySelectorAll('a, button, [role="button"]'))
          .filter(el => !inApp(el) && isVisible(el) && !el.disabled);
        if (siblings.length >= 2) {
          const rightIcons = ['chevron-right', 'angle-right', 'arrow-right', 'caret-right', 'chevronright', 'angleright', 'arrowright', 'next'];
          const leftIcons = ['chevron-left', 'angle-left', 'arrow-left', 'caret-left', 'chevronleft', 'angleleft', 'arrowleft', 'prev'];
          const iconHit = siblings.find(el => {
            const cls = ((el.className || '') + ' ' + Array.from(el.querySelectorAll('i,svg,span')).map(n => n.getAttribute('class') || '').join(' ')).toLowerCase();
            return (isPrev ? rightIcons : leftIcons).some(ic => cls.includes(ic));
          });
          if (iconHit) return iconHit;
          // احتياطي حسب الموقع الأفقي في RTL (يمين التاريخ = السابق، يسار التاريخ = التالي)
          const dateCenter = (dateRect.left + dateRect.right) / 2;
          const byPos = siblings
            .map(el => ({ el, cx: (el.getBoundingClientRect().left + el.getBoundingClientRect().right) / 2 }))
            .filter(x => Math.abs(x.cx - dateCenter) > 16)
            .sort((a, b) => isPrev ? b.cx - a.cx : a.cx - b.cx);
          if (byPos.length) {
            const hit = isPrev ? byPos.find(x => x.cx > dateCenter) : byPos.find(x => x.cx < dateCenter);
            if (hit) return hit.el;
          }
        }
        box = box.parentElement;
      }
    }

    // 3) البحث في روابط href أو onclick عن كلمات week/date/prev/next
    const attrHit = allCtrl.find(el => {
      const s = ((el.getAttribute('href') || '') + ' ' + (el.getAttribute('onclick') || '')).toLowerCase();
      if (!s.trim()) return false;
      const hasSched = /schedule|week|date|timetable|lesson/.test(s);
      const hasDir = isPrev ? /prev|back|minus|-1|before/.test(s) : /next|forward|plus|\+1|after/.test(s);
      return hasSched && hasDir;
    });
    return attrHit || null;
  }

  function clearWeekJump() {
    setState(K_WEEK_JUMP_LEFT, null);
    setState(K_WEEK_JUMP_LAST_KEY, null);
    setState(K_WEEK_JUMP_TRIES, null);
    setState(K_WEEK_JUMP_AT, null);
  }

  function stepWeekJump() {
    const leftRaw = getState(K_WEEK_JUMP_LEFT);
    if (!leftRaw) return false;
    const left = Number(leftRaw);
    if (!left || isNaN(left)) {
      clearWeekJump();
      return false;
    }

    if (!isTimetablePageActive()) {
      goToSchedulePage();
      return true;
    }

    const real = syncRealWeekDateFromMadrasati();
    const curKey = real ? real.rawStart : '';
    const lastKey = getState(K_WEEK_JUMP_LAST_KEY) || '';
    const lastAt = Number(getState(K_WEEK_JUMP_AT) || 0);
    if (lastKey && curKey && curKey !== lastKey) {
      setState(K_WEEK_JUMP_LAST_KEY, null);
      setState(K_WEEK_JUMP_TRIES, '0');
    } else if (Date.now() - lastAt < 1200) {
      return true;
    }

    const dir = left < 0 ? 'prev' : 'next';
    const ctrl = findWeekNavControl(dir);
    if (ctrl) {
      const nextLeft = left < 0 ? left + 1 : left - 1;
      setState(K_WEEK_JUMP_LAST_KEY, curKey);
      setState(K_WEEK_JUMP_AT, String(Date.now()));
      setState(K_WEEK_JUMP_TRIES, '0');
      setState(K_WEEK_JUMP_LEFT, nextLeft === 0 ? null : String(nextLeft));
      currentWeekOffset += (dir === 'prev' ? -1 : 1);
      setState(K_WEEK_OFFSET, String(currentWeekOffset));
      const href = ctrl.getAttribute && ctrl.getAttribute('href');
      if (href && href !== '#' && !href.toLowerCase().startsWith('javascript:')) {
        location.href = href;
      } else {
        hardClick(ctrl);
      }
      if (nextLeft === 0) {
        setTimeout(() => {
          clearWeekJump();
          didAutoSyncWeekOnce = false;
          scrapeSchedule();
          setState(K_MANUAL_LOCK, 'full');
          applyUiMode('full');
          renderDashboard();
          const newReal = syncRealWeekDateFromMadrasati();
          showToast('تم الانتقال إلى الأسبوع المطلوب' + (newReal ? ' (' + newReal.rawStart + ')' : ''));
        }, 1500);
      } else {
        showToast('جاري التنقل للأسبوع المطلوب… متبقٍ ' + Math.abs(nextLeft) + ' خطوة');
      }
      return true;
    }

    const tries = Number(getState(K_WEEK_JUMP_TRIES) || 0) + 1;
    setState(K_WEEK_JUMP_TRIES, String(tries));
    setState(K_WEEK_JUMP_AT, String(Date.now()));
    if (tries >= 3) {
      clearWeekJump();
      // محاولة أخيرة لتغيير التاريخ في رابط الصفحة إذا كان يحتوي ?date=
      try {
        const u = new URL(location.href);
        const dateParam = ['date', 'startDate', 'weekStart', 'dt'].find(k => u.searchParams.has(k));
        if (dateParam) {
          const base = new Date(u.searchParams.get(dateParam) + 'T12:00:00');
          if (!isNaN(base.getTime())) {
            base.setDate(base.getDate() + left * 7);
            u.searchParams.set(dateParam, base.toISOString().slice(0, 10));
            location.href = u.href;
            return true;
          }
        }
      } catch (e) {}
      showToast('لم أتمكن من العثور على زر تغيير الأسبوع في هذه الصفحة — جرّب الضغط على «تحديث الجدول» أولاً', 'warn');
      renderDashboard();
    }
    return false;
  }

  function jumpWeeks(delta) {
    setState(K_MANUAL_LOCK, 'full');
    if (delta === 0) {
      clearWeekJump();
      currentWeekOffset = 0;
      setState(K_WEEK_OFFSET, '0');
      const todayBtn = findBtn(['الأسبوع الحالي', 'الاسبوع الحالي', 'هذا الأسبوع', 'اليوم', 'current week']);
      if (todayBtn) {
        hardClick(todayBtn);
        setTimeout(() => { scrapeSchedule(); renderDashboard(); showToast('تم الرجوع للأسبوع الحالي'); }, 1300);
        return true;
      }
      if (location.hostname.includes('madrasati.sa')) {
        location.href = location.origin + '/Teacher/Schedule';
        return true;
      }
      renderDashboard();
      return false;
    }
    setState(K_WEEK_JUMP_LEFT, String(delta));
    setState(K_WEEK_JUMP_LAST_KEY, null);
    setState(K_WEEK_JUMP_TRIES, '0');
    setState(K_WEEK_JUMP_AT, '0');
    const lbl = delta <= -4 ? 'قبل شهر' : delta <= -2 ? 'قبل ' + Math.abs(delta) + ' أسابيع' : delta === -1 ? 'الأسبوع السابق' : delta === 1 ? 'الأسبوع التالي' : 'بعد ' + delta + ' أسابيع';
    showToast('جاري الانتقال من الأداة إلى: ' + lbl + '…');
    if (!isTimetablePageActive()) {
      goToSchedulePage();
      return true;
    }
    return stepWeekJump();
  }

  const metaOfArrow = (el) => [el.getAttribute('aria-label'), el.getAttribute('title'), el.getAttribute('class'), el.id, el.getAttribute('data-testid'), el.getAttribute('alt'), el.innerText]
    .filter(Boolean).join(' ').toLowerCase();
  const isPrevMeta = (m) => /prev|previous|السابق|الماضي/.test(m);
  const isNextMeta = (m) => /next|التالي|التالى|القادم/.test(m);

  function findWeekArrows() {
    const real = syncRealWeekDateFromMadrasati(true);
    if (!real || !real.el) return null;
    const rangeEl = real.el;
    const rr = rangeEl.getBoundingClientRect();
    const cx = rr.left + rr.width / 2, cy = rr.top + rr.height / 2;
    const sel = 'button,a,[role="button"],[tabindex],svg,i,img,span,div,li';
    let node = rangeEl;
    for (let up = 0; up < 6 && node.parentElement; up++) {
      node = node.parentElement;
      const nr = node.getBoundingClientRect();
      if (nr.width > window.innerWidth * 0.97 && nr.height > 260) break;
      const found = [];
      node.querySelectorAll(sel).forEach(el => {
        if (inApp(el) || el === rangeEl || rangeEl.contains(el) || el.contains(rangeEl)) return;
        if (!isVisible(el)) return;
        const r = el.getBoundingClientRect();
        if (r.width > 90 || r.height > 90) return;
        if (Math.abs(r.top + r.height / 2 - cy) > 50) return;
        const t = (el.textContent || '').trim();
        const m = metaOfArrow(el);
        const hasGlyph = t.length > 0 || el.matches('svg,i,img') || !!el.querySelector('svg,i,img');
        const looksArrow = (t.length <= 3 && hasGlyph) || isPrevMeta(m) || isNextMeta(m) || /arrow|chevron/.test(m);
        if (!looksArrow) return;
        if (extractHijriDates(t).length) return;
        const clickable = el.closest('button,a,[role="button"],[tabindex]') || el;
        if (!found.includes(clickable)) found.push(clickable);
      });
      const uniq = found.filter(a => !found.some(b => b !== a && a.contains(b)));
      if (uniq.length < 2) continue;
      const byPrev = uniq.find(e => isPrevMeta(metaOfArrow(e)));
      const byNext = uniq.find(e => isNextMeta(metaOfArrow(e)));
      if (byPrev && byNext && byPrev !== byNext) return { prev: byPrev, next: byNext, geo: false };
      const withX = uniq.map(e => { const r = e.getBoundingClientRect(); return { e, x: r.left + r.width / 2 }; });
      const L = withX.filter(o => o.x < cx).sort((a, b) => b.x - a.x)[0];
      const R = withX.filter(o => o.x >= cx).sort((a, b) => a.x - b.x)[0];
      let left, right;
      if (L && R) { left = L.e; right = R.e; }
      else { withX.sort((a, b) => a.x - b.x); left = withX[0].e; right = withX[withX.length - 1].e; }
      const inv = getState('td_v5_arrow_inv') === '1';
      const rightIsPrev = !inv;
      return { prev: rightIsPrev ? right : left, next: rightIsPrev ? left : right, geo: true };
    }
    return null;
  }

  let navWeekBusy = false;
  async function stepWeek(direction) {
    const rangeChanged = (before) => { const x = syncRealWeekDateFromMadrasati(true); return x && x.rawStart !== before ? x : null; };
    const clickAndWait = async (el, before) => {
      hardClick(el);
      let r = await waitUntilFree(() => rangeChanged(before), 2600);
      if (r) return r;
      try { el.click(); } catch (e) {}
      r = await waitUntilFree(() => rangeChanged(before), 2600);
      if (r) return r;
      const inner = el.querySelector && el.querySelector('svg,i,img,span');
      if (inner) { hardClick(inner); r = await waitUntilFree(() => rangeChanged(before), 2600); }
      return r;
    };
    let real = syncRealWeekDateFromMadrasati(true);
    let arrows = real ? findWeekArrows() : null;
    if (!arrows) {
      const wk = findBtn(['الجدول الأسبوعي'], { exact: true });
      if (wk) { hardClick(wk); await sleep(1600); real = syncRealWeekDateFromMadrasati(true); arrows = real ? findWeekArrows() : null; }
    }
    if (!real) return { ok: false, why: 'norange' };
    if (!arrows) return { ok: false, why: 'noarrows' };
    const before = real.rawStart;
    const first = direction === 'prev' ? arrows.prev : arrows.next;
    const r = await clickAndWait(first, before);
    if (!r) return { ok: false, why: 'noresponse' };
    const wentForward = r.rawStart > before;
    if ((direction === 'prev') === wentForward) {
      if (arrows.geo) {
        const inv = getState('td_v5_arrow_inv') === '1';
        setState('td_v5_arrow_inv', inv ? null : '1');
      }
      for (let i = 0; i < 2; i++) {
        const cur = (syncRealWeekDateFromMadrasati(true) || {}).rawStart || '';
        const a2 = findWeekArrows();
        if (!a2) break;
        const el = a2[direction];
        const rr = await clickAndWait(el, cur);
        if (!rr) break;
      }
    }
    currentWeekOffset += (direction === 'prev' ? -1 : 1);
    setState(K_WEEK_OFFSET, String(currentWeekOffset));
    return { ok: true };
  }

  async function clickWeekArrow(direction) {
    if (navWeekBusy) return false;
    navWeekBusy = true;
    try {
      const real = syncRealWeekDateFromMadrasati(true);
      const arrows = real ? findWeekArrows() : null;
      if (real && arrows) {
        showToast(direction === 'prev' ? 'جاري الانتقال للأسبوع السابق…' : 'جاري الانتقال للأسبوع التالي…');
        const res = await stepWeek(direction);
        if (res && res.ok) {
          await sleep(900);
          injectNativeCellButtons();
          renderRunBanner();
          const newReal = syncRealWeekDateFromMadrasati(true);
          showToast('تم الانتقال في مدرستي' + (newReal ? ' (' + newReal.rawStart + ')' : ''));
          return true;
        }
      }
      return jumpWeeks(direction === 'prev' ? -1 : 1);
    } finally {
      navWeekBusy = false;
    }
  }

  function scheduleNextQueueItem(nextItem, delayMs) {
    if (!nextItem || !nextItem.slotId) return;
    setState(K_PREP_BUSY, null);
    setRun(null);
    activeStep = 0;
    setState(K_ACTIVE_STEP, '0');
    setState(K_PENDING_SLOT, JSON.stringify({
      slotId: nextItem.slotId,
      templateId: nextItem.templateId || null,
      href: nextItem.href || '',
      label: nextItem.label || '',
      dayName: nextItem.dayName || '',
      periodOrder: typeof nextItem.periodOrder === 'number' ? nextItem.periodOrder : -1,
      subjectName: nextItem.subjectName || '',
      sectionCode: nextItem.sectionCode || '',
      tries: 0,
      readyAfter: Date.now() + (typeof delayMs === 'number' ? delayMs : 850)
    }));
    if (!isTimetablePageActive()) goToSchedulePage();
  }

  function advanceQueueAfterSlotMiss(pending, reason) {
    const st = getBgState();
    if (st && Array.isArray(st.items)) {
      const idx = st.items.findIndex(x => x.slotId === pending.slotId && (x.status === 'running' || x.status === 'pending'));
      if (idx >= 0) {
        st.items[idx].status = 'error';
        st.items[idx].detail = reason || 'لم أجد بطاقة الحصة في الجدول';
      }
      st.failedCount = st.items.filter(x => x.status === 'error').length;
      st.doneCount = st.items.filter(x => x.status === 'done').length;
      st.currentDetail = reason || 'تخطي الحصة والانتقال للتالية…';
      st.updatedAt = Date.now();
      const q = getQueue();
      if (q.length > 0 && getState(K_BG_STOP) !== '1') {
        const nextItem = q.shift();
        saveQueue(q);
        const nIdx = st.items.findIndex(x => x.slotId === nextItem.slotId && x.status === 'pending');
        if (nIdx >= 0) {
          st.currentIdx = nIdx;
          st.items[nIdx].status = 'running';
          st.currentLabel = st.items[nIdx].label;
          st.currentDetail = 'فتح الحصة التالية…';
          st.currentStep = 1;
        }
        saveBgState(st);
        scheduleNextQueueItem(nextItem, 600);
        return;
      }
      st.active = false;
      st.finishedAt = Date.now();
      st.summaryMsg = 'تم تحضير ' + st.doneCount + ' من ' + st.total + ' حصة' + (st.failedCount ? (' · تعذر: ' + st.failedCount) : '');
      saveBgState(st);
      setState(K_PREP_BUSY, null);
      setRun(null);
      renderProgressOverlay();
    }
  }

  function startSlotPreparation(slotId, templateId, directCell, opts) {
    const keepQueueOnMiss = Boolean(opts && opts.keepQueueOnMiss);
    const fm = opts && opts.fallbackMeta;
    const slot = liveSlots.find(s => s.id === slotId) || (fm && fm.subjectName ? {
      id: slotId,
      dayName: fm.dayName || '',
      periodOrder: typeof fm.periodOrder === 'number' ? fm.periodOrder : -1,
      periodNum: '',
      subjectName: fm.subjectName || '',
      sectionCode: fm.sectionCode || '—',
      gradeName: '—',
      href: fm.href || '',
      lessonPrepared: false
    } : null);
    if (!slot && !directCell) return keepQueueOnMiss ? 'retry' : false;
    const cfg = getCfg();
    if (slot) {
      const m = resolveCurriculumMatch(slot, slotHijriDate(slot.dayName), cfg);
      if (m.reason === 'holiday') {
        showToast('تم تخطي الحصة لأن هذا اليوم ' + m.label, 'warn');
        return false;
      }
    }
    const cell = (directCell && directCell.isConnected) ? directCell : findLiveCellForSlot(slot);
    const allowEditPrepared = Boolean(slot && slot.lessonPrepared && !isBgRunning());
    if (!cell) {
      if (slot && slot.href) {
        setState(K_PENDING_SLOT, null);
        setRun({ slotId: slot.id, templateId: templateId || null, started: Date.now(), tried: [], assignedTypes: [], currentAssignType: null, assignDone: false, allowEditPrepared, ctx: {}, weekKey: currentWeekKey() });
        setState(K_CURRENT_SLOT, slot.id);
        setState(K_PREP_BUSY, '1');
        setStep(1);
        applyUiMode('bar');
        showToast('جاري فتح حصة ' + slot.subjectName + ' مباشرة…');
        location.href = slot.href;
        return true;
      }
      if (!isTimetablePageActive()) {
        setState(K_PENDING_SLOT, JSON.stringify({
          slotId: slot ? slot.id : '',
          templateId: templateId || null,
          href: slot ? (slot.href || '') : '',
          dayName: slot ? (slot.dayName || '') : '',
          periodOrder: slot && typeof slot.periodOrder === 'number' ? slot.periodOrder : -1,
          subjectName: slot ? (slot.subjectName || '') : '',
          sectionCode: slot ? (slot.sectionCode || '') : '',
          tries: 0,
          readyAfter: Date.now() + 700
        }));
        showToast('جاري فتح جدولك المدرسي…');
        goToSchedulePage();
        return 'retry';
      }
      if (keepQueueOnMiss || isBgRunning()) {
        return 'retry';
      }
      setState(K_PENDING_SLOT, null);
      saveQueue([]);
      setState(K_PREP_BUSY, null);
      showToast('لم أجد هذه الحصة في الجدول المعروض حالياً', 'warn');
      return false;
    }
    setState(K_PENDING_SLOT, null);
    setRun({ slotId: slot ? slot.id : '', templateId: templateId || null, started: Date.now(), tried: [], assignedTypes: [], currentAssignType: null, assignDone: false, allowEditPrepared, ctx: {}, weekKey: currentWeekKey() });
    setState(K_CURRENT_SLOT, slot ? slot.id : '');
    setState(K_PREP_BUSY, '1');
    setStep(1);
    setState(K_MANUAL_LOCK, 'bar');
    applyUiMode('bar');
    engineSay('فتح الحصة ' + (slot ? slot.subjectName : '') + ' من الجدول الأصلي…');
    showToast('جاري فتح حصة ' + (slot ? slot.subjectName : '') + '…');

    const collectRealHref = (el) => {
      if (!el || inApp(el)) return '';
      const raw = el.getAttribute('href') || el.getAttribute('data-url') || el.getAttribute('data-href') || '';
      if (!raw || raw === '#' || raw.toLowerCase().startsWith('javascript:')) return '';
      if (NON_PREP_URL_RE.test(raw)) return '';
      try { return new URL(raw, location.href).href; } catch (e) { return raw; }
    };
    const nSlotSubj = slot && slot.subjectName ? nrm(slot.subjectName).slice(0, 8) : '';
    const cellAnchorsCount = cell.querySelectorAll('a').length;
    const isGoodCandidate = (el) => {
      if (!el || inApp(el)) return false;
      const lb = nrm(getControlLabel(el));
      const h = (el.getAttribute && (el.getAttribute('href') || el.getAttribute('data-url') || '')) || '';
      if (NON_PREP_URL_RE.test(h)) return false;
      // لا تستبعد بطاقة الحصة نفسها التي تدمج شارة الحضور مع اسم المادة
      const hasSubject = (nSlotSubj && lb.includes(nSlotSubj)) || (el.tagName === 'A' && cellAnchorsCount === 1);
      if (!hasSubject && NON_PREP_TXT_RE.test(lb) && lb.length < 36) return false;
      return true;
    };

    const candidates = [];
    const seen = new Set();
    const pushCand = (el) => {
      if (!isGoodCandidate(el) || seen.has(el)) return;
      seen.add(el);
      candidates.push(el);
    };

    // 1) روابط تحضير أو تفاصيل الدرس (مستثنياً الحضور والطباعة)
    cell.querySelectorAll('a[href], [data-url], [data-href]').forEach(el => {
      const h = collectRealHref(el);
      if (h && /lesson|prep|plan|detail|setup/i.test(h)) pushCand(el);
    });
    // 2) أي رابط أو بطاقة قابلة للنقر داخل الخلية (بما فيها href="javascript:void(false)" أو onclick)
    cell.querySelectorAll('a, button, [role="button"], [onclick], [data-target], [data-bs-target]').forEach(el => pushCand(el));
    // 3) إذا لم يوجد رابط/زر محدد، نضيف البطاقة الداخلية والخلية كخيار احتياطي
    if (!candidates.length) {
      cell.querySelectorAll(':scope > div, :scope > section, div[class*="card"], div[class*="lesson"], div[class*="item"]').forEach(el => pushCand(el));
      pushCand(cell);
    }

    const beforeModals = new Set(Array.from(document.querySelectorAll('.modal.show, .modal.in, .modal[style*="block"], .offcanvas.show, [role="dialog"], [class*="drawer"][class*="show"], [class*="drawer"][class*="open"]')).filter(m => !inApp(m) && isVisible(m)));

    const findOpenPrepAction = () => {
      if (isLessonPrepPage()) return { kind: 'page' };
      const topM = findTopModal();
      if (topM && !beforeModals.has(topM)) {
        const mb = findStartPrepButton(topM);
        if (mb) return { kind: 'btn', el: mb };
        return { kind: 'modal', el: topM };
      }
      const btn = findStartPrepButton(document);
      if (btn) return { kind: 'btn', el: btn };
      return null;
    };

    (async () => {
      const startUrl = location.href;
      try {
        for (let i = 0; i < Math.min(candidates.length, 3); i++) {
          if (getState(K_PREP_BUSY) !== '1') return;
          if (location.href !== startUrl || isLessonPrepPage()) return;
          const cand = candidates[i];
          const realHref = collectRealHref(cand);
          if (realHref && cand.tagName === 'A' && i === 0) {
            location.href = realHref;
            return;
          }
          hardClick(cand);
          const found = await waitFor(() => (location.href !== startUrl ? { kind: 'nav' } : findOpenPrepAction()), 4500, 100);
          if (found) {
            if (found.kind === 'btn' && found.el) {
              const bHref = collectRealHref(found.el);
              hardClick(found.el);
              await sleep(450);
              if (bHref && location.href === startUrl && !isLessonPrepPage()) location.href = bHref;
            }
            return;
          }
          if (realHref && location.href === startUrl && !isLessonPrepPage()) {
            location.href = realHref;
            return;
          }
        }
        if (slot && slot.href && !NON_PREP_URL_RE.test(slot.href) && location.href === startUrl && !isLessonPrepPage()) {
          location.href = slot.href;
          return;
        }
        if (getState(K_PREP_BUSY) === '1' && location.href === startUrl && !isLessonPrepPage()) {
          const cleanCell = cell.cloneNode(true);
          cleanCell.querySelectorAll('.td-inline-prep-wrap,.td-empty-note').forEach(n => n.remove());
          const cellHtml = String(cleanCell.innerHTML || '').replace(/\s+/g, ' ').slice(0, 900);
          const dlg = findTopModal();
          const dlgTxt = dlg ? txt(dlg).replace(/\s+/g, ' ').slice(0, 300) : 'none';
          saveLastDiag('URL: ' + location.href + ' | MODAL: ' + dlgTxt + ' | CELL_HTML: ' + cellHtml);
          abortRun('لم تفتح نافذة الحصة — اضغط «نسخ التشخيص»', 'warn', !isBgRunning());
          renderRunBanner();
        }
      } catch (e) {}
    })();
    return true;
  }

  // ---------- رصد الحضور والتحفيز بالنجوم للطلاب ----------
  let attBusy = false;
  const getAtt = () => safeParse(getState(K_ATT), null);
  const setAtt = (a) => setState(K_ATT, a ? JSON.stringify(a) : null);
  const ATT_STATUS = [
    ['present', 'حاضر', ['حاضر']],
    ['absent', 'غائب', ['غائب']],
    ['late', 'متأخر', ['متأخر', 'تأخر']],
    ['excused', 'مستأذن', ['مستأذن', 'بعذر', 'معذور']]
  ];
  function startAttendance(slotId) {
    if (!liveSlots.find(s => s.id === slotId)) return;
    setAtt({ slotId, phase: 'open', started: Date.now(), clicked: false, students: [] });
    renderAttPanel();
  }
  function starsOf(row) {
    if (!row) return null;
    const svgs = Array.from(row.querySelectorAll('svg')).filter(isVisible);
    let best = null;
    const byParent = new Map();
    svgs.forEach(s => { const par = s.parentElement; if (!par) return; const a = byParent.get(par) || []; a.push(s); byParent.set(par, a); });
    byParent.forEach(a => { if (a.length === 3) best = a; });
    if (!best) {
      const units = new Map();
      svgs.forEach(s => { const u = s.closest('button,[role="button"],span,i,div') || s; const par = u.parentElement; if (!par) return; const a = units.get(par) || []; if (!a.includes(u)) a.push(u); units.set(par, a); });
      units.forEach(a => { if (a.length === 3) best = a; });
    }
    if (!best) return null;
    const filled = best.filter(u => {
      const sv = u.tagName && u.tagName.toLowerCase() === 'svg' ? u : u.querySelector('svg');
      if (!sv) return false;
      const st = getComputedStyle(sv.querySelector('path') || sv);
      const k = hueClass(parseRGB(st.fill && st.fill !== 'none' ? st.fill : st.color));
      return k === 'orange';
    }).length;
    return { els: best, filled };
  }
  function scrapeStudentRows() {
    const words = {};
    ATT_STATUS.forEach(s => s[2].forEach(w => { words[nrm(w)] = s[0]; }));
    let ctrls = [];
    document.querySelectorAll('label,button,span,div,a,li').forEach(el => {
      if (inApp(el) || el.children.length > 2 || !isVisible(el)) return;
      const st = words[nrm(txt(el))];
      if (st) ctrls.push({ el, st });
    });
    ctrls = ctrls.filter(c => !ctrls.some(o => o !== c && o.el !== c.el && o.el.contains(c.el)));
    const isOn = (el) => {
      const inp = el.querySelector('input') || el.control || (el.previousElementSibling && el.previousElementSibling.tagName === 'INPUT' ? el.previousElementSibling : null);
      if (inp && (inp.type === 'radio' || inp.type === 'checkbox')) return !!inp.checked;
      if (el.getAttribute('aria-pressed') === 'true') return true;
      return !!hueClass(parseRGB(getComputedStyle(el).backgroundColor));
    };
    const nameOf = (row) => {
      const lines = String(row.innerText || '').split('\n').map(s => s.trim()).filter(Boolean)
        .filter(l => !words[nrm(l)] && /[ء-ي]{2,}/.test(l) && nrm(l).length >= 4);
      return lines.length ? lines[0].replace(/^\d+[\s.\-)]*/, '').trim() : '';
    };
    const groups = [], seen = new Set();
    for (const c of ctrls) {
      let node = c.el.parentElement, d = 0;
      while (node && d < 8) {
        const inside = ctrls.filter(x => node.contains(x.el));
        if (new Set(inside.map(x => x.st)).size >= 2) break;
        node = node.parentElement; d++;
      }
      if (!node || seen.has(node)) continue;
      const inside = ctrls.filter(x => node.contains(x.el));
      const kinds = new Set(inside.map(x => x.st)).size;
      if (inside.length !== kinds) continue;
      seen.add(node);
      let row = node, name = '';
      for (let i = 0; i < 5 && row; i++) {
        name = nameOf(row);
        if (name) break;
        row = row.parentElement;
        if (row && ctrls.filter(x => row.contains(x.el)).length > kinds) { row = null; }
      }
      if (!name) continue;
      const map = {}; let cur = 'present';
      inside.forEach(x => { map[x.st] = x.el; if (isOn(x.el)) cur = x.st; });
      groups.push({ name, status: cur, ctrls: map, stars: starsOf(row) });
    }
    return groups;
  }
  function attPageInfo() {
    const mode = findBtn(['إرسال للموافقة', 'ارسال للموافقة'], { exact: true }) ? 'approval' : 'save';
    let note = '';
    for (const el of document.querySelectorAll('div,span,p')) {
      if (inApp(el) || el.children.length > 3) continue;
      const t = (el.textContent || '').replace(/\s+/g, ' ').trim();
      if (t.length < 200 && /انتهت\s*مهلة/.test(t) && isVisible(el)) { note = t; break; }
    }
    return { mode, note };
  }
  function findAttBtnForSlot(slot) {
    const btns = Array.from(document.querySelectorAll('button,a,[role="button"]'))
      .filter(b => !inApp(b) && isVisible(b) && nrm(getControlLabel(b)).includes('الحضوروالتحفيز'));
    if (!btns.length) return null;
    if (btns.length === 1) return btns[0];
    const re = new RegExp('حصة\\s*' + slot.periodOrder + '(?!\\d)');
    for (const b of btns) {
      let n = b.parentElement;
      for (let i = 0; i < 9 && n; i++, n = n.parentElement) {
        const same = Array.from(n.querySelectorAll('button,a,[role="button"]')).filter(x => nrm(getControlLabel(x)).includes('الحضوروالتحفيز')).length;
        if (same > 1) break;
        if (re.test(toAsciiDigits(txt(n)))) return b;
      }
    }
    return null;
  }
  function findDayTab(dayKey) {
    const day = WEEK_DAYS.find(d => d.key === dayKey);
    if (!day) return null;
    const names = day.match.map(nrm);
    const all = WEEK_DAYS.reduce((a, d) => a.concat(d.match.map(nrm)), []);
    const cands = Array.from(document.querySelectorAll('button,a,li,div,span')).filter(el => {
      if (inApp(el) || el.children.length > 1 || !isVisible(el)) return false;
      return names.includes(nrm(txt(el)));
    });
    return cands.find(el => el.parentElement && Array.from(el.parentElement.children).filter(c => all.includes(nrm(txt(c)))).length >= 4) || null;
  }
  async function attendanceTick() {
    const a = getAtt();
    if (!a || attBusy || getState(K_PREP_BUSY) === '1' || isSchoolSelectionPage()) return;
    if (a.phase !== 'edit' && a.phase !== 'apply' && Date.now() - a.started > 90000) {
      setAtt(null); renderAttPanel();
      showToast('تعذّر الوصول إلى كشف الحضور تلقائياً. افتح الحصة يدوياً (الحضور والتحفيز) ثم أعد المحاولة.', 'error');
      return;
    }
    attBusy = true;
    try {
      const slot = liveSlots.find(s => s.id === a.slotId);
      if (a.phase === 'open' && slot) {
        const btn = findAttBtnForSlot(slot);
        if (btn) { hardClick(btn); a.phase = 'scrape'; setAtt(a); }
        else if (scrapeStudentRows().length) { a.phase = 'scrape'; setAtt(a); }
        else if (!a.clicked && isTimetablePageActive()) {
          const cell = findLiveCellForSlot(slot);
          if (cell) {
            const clickEl = cell.querySelector('a[href], button') || cell;
            hardClick(clickEl);
          }
          a.clicked = true; a.t = Date.now(); setAtt(a);
        } else if (!a.dailyClicked && (!a.t || Date.now() - a.t > 2500)) {
          const dailyBtn = findBtn(['الجدول اليومي'], { exact: true });
          if (dailyBtn) hardClick(dailyBtn);
          a.dailyClicked = true; a.t = Date.now(); setAtt(a);
        } else if (!a.tabClicked && (!a.t || Date.now() - a.t > 1500)) {
          const tab = findDayTab(slot.dayName);
          if (tab) { hardClick(tab); a.tabClicked = true; a.t = Date.now(); setAtt(a); }
        }
      } else if (a.phase === 'scrape') {
        const rows = scrapeStudentRows();
        if (rows.length) {
          const info = attPageInfo();
          a.students = rows.map(r => ({ name: r.name, status: r.status, star: r.stars ? r.stars.filled : 0 }));
          a.kinds = ATT_STATUS.map(s => s[0]).filter(k => rows.some(r => r.ctrls[k]));
          a.mode = info.mode; a.note = info.note;
          a.phase = 'edit'; setAtt(a); renderAttPanel();
        }
      } else if (a.phase === 'apply') {
        const rows = scrapeStudentRows();
        for (const s of a.students) {
          const r = rows.find(x => nrm(x.name) === nrm(s.name));
          if (!r) continue;
          if (r.ctrls[s.status] && r.status !== s.status) { hardClick(r.ctrls[s.status]); await sleep(110); }
          if (r.stars && s.star !== r.stars.filled) {
            const n = s.star > 0 ? s.star : r.stars.filled;
            if (n > 0) { hardClick(r.stars.els[n - 1]); await sleep(110); }
          }
        }
        await sleep(400);
        const cfg = getCfg();
        const btn = findBtn(['حفظ'], { exact: true, noChrome: true }) || findBtn(['إرسال للموافقة', 'ارسال للموافقة'], { exact: true, noChrome: true });
        if (!btn) {
          a.phase = 'edit'; setAtt(a); renderAttPanel();
          showToast('لم أجد زر الحفظ أو الإرسال في مدرستي', 'error');
          return;
        }
        hardClick(btn);
        await sleep(900);
        const dlg = await waitUntilFree(() => findLateDialog(), 3500);
        if (dlg) {
          const ok = await handleLateReason(dlg, cfg, { noGuard: true, doneFn: () => !findLateDialog() });
          if (!ok) {
            a.phase = 'edit'; setAtt(a); renderAttPanel();
            showToast('لم يُرسل الرصد', 'warn');
            return;
          }
        }
        await sleep(800);
        const er = findErrorToast();
        if (er) { a.phase = 'edit'; setAtt(a); renderAttPanel(); showToast('رسالة مدرستي: ' + er.text, 'error'); return; }
        const motiv = safeParse(getState('td_v5_motiv'), {});
        motiv[currentWeekKey() + '|' + a.slotId] = a.students.map(s => [s.name, s.star]);
        setState('td_v5_motiv', JSON.stringify(motiv));
        if (slot) { slot.attendanceDone = true; setState(K_LIVE_SLOTS, JSON.stringify(liveSlots)); }
        setAtt(null); renderAttPanel();
        if (isTimetablePageActive()) injectNativeCellButtons();
        showToast(dlg ? 'تم إرسال الرصد للموافقة' : 'تم حفظ الحضور في مدرستي');
      }
    } catch (e) { try { console.error('[TD9][att]', e); } catch (x) {} }
    finally { attBusy = false; }
  }
  function renderAttPanel() {
    let pane = document.getElementById('td-att-panel');
    const a = getAtt();
    if (!a) { if (pane) pane.remove(); return; }
    const p = palette();
    if (!pane) {
      pane = document.createElement('div');
      pane.id = 'td-att-panel';
      pane.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:rgba(15,23,42,.58);display:flex;align-items:center;justify-content:center;padding:10px;font-family:Tajawal,Cairo,Segoe UI,sans-serif;direction:rtl;';
      mountOverlay(pane);
      pane.addEventListener('click', (e) => {
        const el = e.target.closest('[data-att]'); if (!el) return;
        const cur = getAtt(); if (!cur) return;
        const act = el.getAttribute('data-att'), i = Number(el.getAttribute('data-i'));
        if (act === 'close') { setAtt(null); renderAttPanel(); return; }
        if (act === 'set') { cur.students[i].status = el.getAttribute('data-st'); }
        else if (act === 'star') { const n = Number(el.getAttribute('data-n')); cur.students[i].star = cur.students[i].star === n ? 0 : n; }
        else if (act === 'all-present') { cur.students.forEach(s => { s.status = 'present'; }); }
        else if (act === 'all-stars') { cur.students.forEach(s => { s.star = s.star >= 1 ? 0 : 1; }); }
        else if (act === 'send') { cur.phase = 'apply'; cur.started = Date.now(); setAtt(cur); renderAttPanel(); return; }
        setAtt(cur); renderAttPanel();
      });
    }
    const slot = liveSlots.find(s => s.id === a.slotId) || {};
    const title = 'تحضير الطلاب والتحفيز — ' + (slot.subjectName || '') + ' · ' + (slot.gradeName || '') + ' ' + (slot.sectionCode || '');
    const kinds = (a.kinds && a.kinds.length) ? a.kinds : ['present', 'absent'];
    const counts = { present: 0, absent: 0 };
    (a.students || []).forEach(s => { if (counts[s.status] !== undefined) counts[s.status]++; });
    const approval = a.mode === 'approval';
    let body;
    if (a.phase !== 'edit') {
      body = '<div style="padding:26px;text-align:center;font-size:13px;color:' + p.muted + ';">' +
        (a.phase === 'apply' ? 'جاري تطبيق الحضور في مدرستي…' : 'جاري فتح كشف الطلاب من مدرستي…') + '</div>';
    } else {
      body =
        (approval ? '<div style="background:#fffbeb;border:1px solid #f59e0b;color:#92400e;border-radius:9px;padding:8px 10px;font-size:12px;margin-bottom:8px;">' + escHtml(a.note || 'انتهت مهلة رصد هذه الحصة.') + ' سيُطلب منك سبب الرصد المتأخر عند الإرسال.</div>' : '') +
        '<div style="display:flex;gap:6px;margin-bottom:8px;flex-wrap:wrap;align-items:center;">' +
        '<button type="button" data-att="all-present" style="border:1px solid ' + p.border + ';background:' + p.surface + ';color:' + p.text + ';border-radius:8px;padding:6px 10px;font-size:12px;font-weight:700;cursor:pointer;">الكل حاضر</button>' +
        '<button type="button" data-att="all-stars" style="border:1px solid #f59e0b;background:#fffbeb;color:#b45309;border-radius:8px;padding:6px 10px;font-size:12px;font-weight:700;cursor:pointer;">★ تحفيز الكل</button>' +
        '<span style="font-size:12px;font-weight:700;color:' + p.ok + ';">' + counts.present + ' حاضر</span>' +
        '<span style="font-size:12px;font-weight:700;color:' + p.red + ';">' + counts.absent + ' غائب</span></div>' +
        '<div style="display:grid;gap:6px;">' + a.students.map((s, i) =>
          '<div style="border:1px solid ' + p.borderSoft + ';border-radius:10px;padding:7px 9px;display:flex;align-items:center;gap:6px;flex-wrap:wrap;background:' + p.surface + ';">' +
          '<div style="flex:1 1 170px;font-size:13px;font-weight:700;color:' + p.text + ';">' + escHtml(s.name) + '</div>' +
          kinds.map(k => { const st = ATT_STATUS.find(x => x[0] === k); const on = s.status === k; const col = k === 'absent' ? p.red : p.ok;
            return '<button type="button" data-att="set" data-i="' + i + '" data-st="' + k + '" style="border:1px solid ' + (on ? col : p.border) + ';background:' + (on ? col : p.surface) + ';color:' + (on ? '#fff' : p.text) + ';border-radius:7px;padding:4px 12px;font-size:12px;font-weight:700;cursor:pointer;">' + st[1] + '</button>'; }).join('') +
          '<span style="display:inline-flex;gap:1px;" title="تحفيز الطالب">' + [1, 2, 3].map(n => '<button type="button" data-att="star" data-i="' + i + '" data-n="' + n + '" style="border:none;background:transparent;font-size:20px;line-height:1;cursor:pointer;color:' + (s.star >= n ? '#f59e0b' : '#cbd5e1') + ';padding:0 1px;">★</button>').join('') + '</span>' +
          '</div>').join('') + '</div>';
    }
    pane.innerHTML =
      '<div style="background:' + p.bg + ';color:' + p.text + ';border:1px solid ' + p.border + ';border-radius:14px;max-width:760px;width:100%;max-height:94dvh;display:flex;flex-direction:column;box-shadow:0 20px 50px rgba(0,0,0,.35);">' +
        '<div style="padding:12px 14px;border-bottom:1px solid ' + p.borderSoft + ';font-weight:800;font-size:14px;color:' + p.brandDark + ';">' + escHtml(title) + '</div>' +
        '<div style="padding:12px 14px;overflow:auto;flex:1;">' + body + '</div>' +
        '<div style="padding:10px 14px;border-top:1px solid ' + p.borderSoft + ';display:flex;gap:8px;">' +
          (a.phase === 'edit' ? '<button type="button" data-att="send" style="flex:1;background:' + p.brand + ';color:#fff;border:none;border-radius:9px;padding:10px;font-weight:800;font-size:13px;cursor:pointer;">' + (approval ? 'إرسال للموافقة' : 'حفظ الحضور في مدرستي') + '</button>' : '') +
          '<button type="button" data-att="close" style="border:1px solid ' + p.border + ';background:' + p.surface + ';color:' + p.text + ';border-radius:9px;padding:10px 16px;font-weight:700;font-size:13px;cursor:pointer;">إغلاق</button>' +
        '</div>' +
      '</div>';
  }

  // ---------- وضع سطح المكتب القابل للتبديل (أوضح للجوال بدون تقطيع الأعمدة) ----------
  function isDesktopModeOn() {
    const saved = getState(K_DESKTOP_MODE);
    if (saved === '1') return true;
    if (saved === '0') return false;
    return window.innerWidth <= 920;
  }

  function applyDesktopViewport(enable) {
    try {
      let vp = document.querySelector('meta[name="viewport"]');
      if (enable) {
        if (!window.__TD_ORIG_VP__) {
          window.__TD_ORIG_VP__ = vp ? (vp.getAttribute('content') || '') : '__NONE__';
        }
        if (!vp) {
          vp = document.createElement('meta');
          vp.setAttribute('name', 'viewport');
          (document.head || document.documentElement).appendChild(vp);
        }
        vp.setAttribute('content', 'width=1200, initial-scale=0.33, minimum-scale=0.2, maximum-scale=3, user-scalable=yes');
        document.body && document.body.classList.add('td-desktop-mode');
      } else {
        if (window.__TD_ORIG_VP__ && vp) {
          if (window.__TD_ORIG_VP__ === '__NONE__') vp.remove();
          else vp.setAttribute('content', window.__TD_ORIG_VP__);
        }
        document.body && document.body.classList.remove('td-desktop-mode');
      }
    } catch (e) {}
  }

  // ---------- تصميم خاص وهوية مستقلة فوق جدول مدرستي الأصلي ----------
  function ensureNativeThemeStyle() {
    let style = document.getElementById('td-native-theme-css');
    const p = palette();
    const css =
      '.td-desktop-mode .container,.td-desktop-mode .container-fluid,.td-desktop-mode main{max-width:1180px!important;width:100%!important;padding-left:10px!important;padding-right:10px!important;}' +
      '.td-styled-table{border-collapse:separate!important;border-spacing:0!important;width:100%!important;min-width:960px!important;background:' + p.surface + '!important;border:1px solid ' + p.border + '!important;border-radius:14px!important;overflow:hidden!important;font-family:Tajawal,Cairo,Segoe UI,sans-serif!important;}' +
      '.td-styled-table thead th,.td-styled-table thead td,.td-styled-table tr:first-child th{background:' + p.navy + '!important;color:#f8fafc!important;font-weight:800!important;font-size:12px!important;padding:9px 7px!important;border:none!important;border-left:1px solid rgba(255,255,255,0.12)!important;text-align:center!important;vertical-align:middle!important;white-space:nowrap!important;}' +
      '.td-styled-table tbody tr > th,.td-styled-table tbody tr > td:first-child{background:' + p.brand + '!important;color:#ffffff!important;font-weight:800!important;font-size:12.5px!important;padding:10px 7px!important;border:none!important;border-bottom:1px solid rgba(255,255,255,0.18)!important;text-align:center!important;vertical-align:middle!important;min-width:74px!important;width:78px!important;}' +
      '.td-styled-table tbody td:not(:first-child){background:' + p.surface + '!important;color:' + p.text + '!important;border-bottom:1px solid ' + p.borderSoft + '!important;border-left:1px solid ' + p.borderSoft + '!important;padding:8px 6px!important;vertical-align:middle!important;text-align:center!important;min-width:126px!important;transition:background .15s ease;}' +
      '.td-styled-table tbody td.td-cell-empty{background:' + (p.dark ? '#0f172a' : '#f8fafc') + '!important;color:' + p.muted + '!important;opacity:0.48!important;font-size:10.5px!important;}' +
      '.td-styled-table tbody td:not(:first-child):not(.td-cell-empty):hover{background:' + p.surfaceSoft + '!important;}' +
      '.td-styled-table tbody td.td-cell-selected{outline:2.5px solid ' + p.brand + '!important;outline-offset:-2px!important;background:' + p.surfaceSoft + '!important;}' +
      '.td-inline-prep-wrap{margin-top:6px;display:flex;flex-direction:column;align-items:center;gap:4px;direction:rtl;font-family:Tajawal,Cairo,Segoe UI,sans-serif;}' +
      '.td-cell-select-row{display:inline-flex;align-items:center;gap:5px;cursor:pointer;font-size:10.5px;font-weight:700;color:' + p.muted + ';user-select:none;}' +
      '.td-cell-check{width:15px;height:15px;accent-color:' + p.brand + ';cursor:pointer;margin:0;}' +
      '.td-status-badge{display:inline-flex;align-items:center;gap:4px;font-size:10.5px;font-weight:700;padding:2px 8px;border-radius:999px;line-height:1.35;white-space:nowrap;}' +
      '.td-cell-btn{border-radius:8px;padding:4px 12px;font-size:11.5px;font-weight:800;cursor:pointer;line-height:1.35;white-space:nowrap;transition:transform .1s ease,opacity .15s ease;}' +
      '.td-cell-btn:active{transform:scale(0.96);}' +
      '.td-top-strip{margin:10px auto 12px;padding:12px 14px;border-radius:16px;background:' + p.surface + ';border:1px solid ' + p.border + ';box-shadow:0 6px 20px rgba(15,23,42,0.08);font-family:Tajawal,Cairo,Segoe UI,sans-serif;direction:rtl;color:' + p.text + ';max-width:100%;}' +
      '.td-top-strip button{font-family:Tajawal,Cairo,Segoe UI,sans-serif;}' +
      '.td-table-scroller{overflow-x:auto;-webkit-overflow-scrolling:touch;border-radius:14px;width:100%;}';
    if (!style) {
      style = document.createElement('style');
      style.id = 'td-native-theme-css';
      (document.head || document.documentElement).appendChild(style);
    }
    style.textContent = css;
  }

  function clearNativeThemeStyling() {
    applyDesktopViewport(false);
    document.querySelectorAll('.td-styled-table').forEach(t => t.classList.remove('td-styled-table'));
    document.querySelectorAll('.td-cell-empty,.td-cell-selected').forEach(c => c.classList.remove('td-cell-empty', 'td-cell-selected'));
    document.querySelectorAll('.td-inline-prep-wrap').forEach(w => w.remove());
    const strip = document.getElementById('td-top-strip');
    if (strip) strip.style.display = 'none';
    const modal = document.getElementById('td-confirm-modal');
    if (modal) modal.remove();
  }

  function showConfirmPrepModal(selectedIds) {
    const old = document.getElementById('td-confirm-modal');
    if (old) old.remove();
    const p = palette();
    const chosenSlots = liveSlots.filter(s => selectedIds.includes(s.id));
    if (!chosenSlots.length) {
      showToast('اضغط أولاً على «تحديد غير المحضّرة» أو اختر حصصاً من الجدول', 'warn');
      return;
    }

    const wrap = document.createElement('div');
    wrap.id = 'td-confirm-modal';
    wrap.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:rgba(15,23,42,0.52);display:flex;align-items:center;justify-content:center;padding:14px;direction:rtl;font-family:Tajawal,Cairo,Segoe UI,sans-serif;';
    const renderModalBody = () => {
      const cfgNow = getCfg();
      const activeAddons = sanitizeAddonList(cfgNow.selectedAddons, cfgNow.defaultAddon);
      const curDays = Math.max(1, Number(cfgNow.assignmentDaysAhead) || 3);
      const addonTxt = formatAddonsText(activeAddons, cfgNow.defaultAddon);
      const curIds = getSelectedIds().filter(id => liveSlots.some(s => s.id === id));
      const rows = curIds.map(id => {
        const s = liveSlots.find(x => x.id === id);
        if (!s) return '';
        return '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 10px;border:1px solid ' + p.borderSoft + ';border-radius:9px;background:' + p.bg + ';">' +
          '<div>' +
            '<div style="font-weight:800;font-size:13px;color:' + p.text + ';">' + escHtml(s.subjectName) + '</div>' +
            '<div style="font-size:11px;color:' + p.muted + ';">' + escHtml(s.dayName + ' · ' + s.periodNum + (s.gradeName !== '—' ? ' · ' + s.gradeName + ' / ' + s.sectionCode : '')) + '</div>' +
          '</div>' +
          '<button data-rm-id="' + escHtml(s.id) + '" type="button" style="border:1px solid ' + p.border + ';background:' + p.surface + ';color:' + p.red + ';border-radius:7px;padding:3px 9px;font-size:12px;font-weight:800;cursor:pointer;">إزالة</button>' +
        '</div>';
      }).join('');
      const addonChecksHtml = ADDON_ORDER.map(k => {
        const on = activeAddons.includes(k);
        return '<button data-cf-addon="' + k + '" type="button" style="flex:1;min-width:72px;border:1.5px solid ' + (on ? p.brand : p.border) + ';background:' + (on ? p.surfaceSoft : p.bg) + ';color:' + (on ? p.brandDark : p.muted) + ';border-radius:9px;padding:7px 8px;font-size:12px;font-weight:800;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:5px;">' +
          '<span>' + (on ? '✓' : '○') + '</span><span>' + escHtml(ADDON_LABEL[k] || k) + '</span>' +
        '</button>';
      }).join('');
      const dayBtnsHtml = [3, 4, 5, 6, 7].map(d => {
        const on = curDays === d;
        return '<button data-cf-days="' + d + '" type="button" style="flex:1;min-width:48px;border:1.5px solid ' + (on ? p.brand : p.border) + ';background:' + (on ? p.brand : p.bg) + ';color:' + (on ? '#fff' : p.text) + ';border-radius:8px;padding:6px 4px;font-size:12px;font-weight:800;cursor:pointer;font-variant-numeric:tabular-nums;">' + d + ' أيام</button>';
      }).join('');

      wrap.innerHTML =
        '<div style="width:100%;max-width:480px;max-height:88dvh;display:flex;flex-direction:column;background:' + p.surface + ';color:' + p.text + ';border:1px solid ' + p.border + ';border-radius:16px;overflow:hidden;box-shadow:0 20px 50px rgba(15,23,42,0.34);">' +
          '<div style="padding:12px 15px;border-bottom:1px solid ' + p.borderSoft + ';display:flex;justify-content:space-between;align-items:center;">' +
            '<div>' +
              '<div style="font-weight:800;font-size:15px;color:' + p.navy + ';">تأكيد التحضير قبل البدء</div>' +
              '<div style="font-size:11.5px;color:' + p.muted + ';">' + curIds.length + ' حصة · ' + escHtml(addonTxt) + (activeAddons.includes('homework') ? ' · الواجب: ' + curDays + ' أيام' : '') + '</div>' +
            '</div>' +
            '<button data-cf-act="cancel" type="button" style="border:1px solid ' + p.border + ';background:' + p.bg + ';color:' + p.text + ';border-radius:8px;padding:5px 10px;font-size:12px;font-weight:800;cursor:pointer;">✕</button>' +
          '</div>' +
          '<div style="padding:11px 15px;border-bottom:1px solid ' + p.borderSoft + ';background:' + p.bg + ';display:flex;flex-direction:column;gap:9px;">' +
            '<div>' +
              '<div style="font-size:11.5px;font-weight:800;color:' + p.text + ';margin-bottom:5px;">المرفقات الاختيارية (اختر ما تريد — والإثراء الفارغ يُتخطى تلقائياً):</div>' +
              '<div style="display:flex;gap:6px;flex-wrap:wrap;">' + addonChecksHtml + '</div>' +
            '</div>' +
            '<div>' +
              '<div style="font-size:11.5px;font-weight:800;color:' + p.text + ';margin-bottom:5px;">مدة الواجب (من 3 إلى 7 أيام):</div>' +
              '<div style="display:flex;gap:5px;flex-wrap:wrap;">' + dayBtnsHtml + '</div>' +
            '</div>' +
          '</div>' +
          '<div style="padding:12px 15px;overflow-y:auto;display:flex;flex-direction:column;gap:7px;">' +
            (rows || '<div style="text-align:center;padding:18px;color:' + p.muted + ';font-size:13px;">لا توجد حصص محددة حالياً</div>') +
          '</div>' +
          '<div style="padding:12px 15px;border-top:1px solid ' + p.borderSoft + ';display:flex;gap:8px;">' +
            '<button data-cf-act="start" ' + (curIds.length ? '' : 'disabled') + ' type="button" style="flex:1;background:' + (curIds.length ? p.brand : p.border) + ';color:#fff;border:none;border-radius:10px;padding:10px 14px;font-size:13.5px;font-weight:800;cursor:' + (curIds.length ? 'pointer' : 'not-allowed') + ';">تأكيد وبدء التحضير (' + curIds.length + ')</button>' +
            '<button data-cf-act="cancel" type="button" style="border:1px solid ' + p.border + ';background:' + p.bg + ';color:' + p.text + ';border-radius:10px;padding:10px 14px;font-size:12.5px;font-weight:700;cursor:pointer;">إلغاء</button>' +
          '</div>' +
        '</div>';
    };
    renderModalBody();
    wrap.addEventListener('click', (e) => {
      if (e.target === wrap) { wrap.remove(); return; }
      const addonBtn = e.target.closest('[data-cf-addon]');
      if (addonBtn) {
        const k = addonBtn.getAttribute('data-cf-addon');
        const cfgNow = getCfg();
        const cur = sanitizeAddonList(cfgNow.selectedAddons, cfgNow.defaultAddon);
        const nextList = cur.includes(k) ? cur.filter(x => x !== k) : cur.concat([k]);
        const clean = sanitizeAddonList(nextList);
        saveCfg(Object.assign({}, cfgNow, { selectedAddons: clean, defaultAddon: addonsToMode(clean) }));
        injectNativeCellButtons();
        renderRunBanner();
        renderModalBody();
        return;
      }
      const daysBtn = e.target.closest('[data-cf-days]');
      if (daysBtn) {
        const d = Math.max(3, Math.min(7, Number(daysBtn.getAttribute('data-cf-days')) || 3));
        const cfgNow = getCfg();
        saveCfg(Object.assign({}, cfgNow, { assignmentDaysAhead: d }));
        injectNativeCellButtons();
        renderModalBody();
        return;
      }
      const rm = e.target.closest('[data-rm-id]');
      if (rm) {
        const rid = rm.getAttribute('data-rm-id');
        saveSelectedIds(getSelectedIds().filter(x => x !== rid));
        injectNativeCellButtons();
        renderModalBody();
        return;
      }
      const act = e.target.closest('[data-cf-act]');
      if (!act) return;
      if (act.getAttribute('data-cf-act') === 'cancel') { wrap.remove(); return; }
      if (act.getAttribute('data-cf-act') === 'start') {
        const finalIds = getSelectedIds().filter(id => liveSlots.some(s => s.id === id));
        wrap.remove();
        if (!finalIds.length) return;
        saveSelectedIds([]);
        injectNativeCellButtons();
        startBackgroundBatch(finalIds);
      }
    });
    document.body.appendChild(wrap);
  }

  // ---------- محرك التشغيل الخفي (البقاء على الجدول + نافذة تقدم فورية) ----------
  function removeBgIframe() {
    const f = document.getElementById('td-bg-runner');
    if (f) f.remove();
  }
  function stopBackgroundBatch(userMsg) {
    setState(K_BG_STOP, '1');
    setState(K_PREP_BUSY, null);
    saveQueue([]);
    setRun(null);
    removeBgIframe();
    const st = getBgState();
    if (st) {
      st.active = false;
      st.summaryMsg = userMsg || 'تم إيقاف التحضير';
      saveBgState(st);
    }
    renderProgressOverlay();
    renderRunBanner();
    if (userMsg) showToast(userMsg, 'warn');
  }
  function renderProgressOverlay() {
    if (IS_BG_WORKER) return;
    const st = getBgState();
    const old = document.getElementById('td-progress-overlay');
    if (!st) { if (old) old.remove(); return; }
    const p = palette();
    let wrap = old;
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.id = 'td-progress-overlay';
      wrap.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-bg-act]');
        if (!btn) return;
        const act = btn.getAttribute('data-bg-act');
        if (act === 'stop') {
          stopBackgroundBatch('تم إيقاف التحضير في الخلفية');
        } else if (act === 'peek-toggle') {
          const cur = getBgState();
          if (cur) { cur.peek = !cur.peek; saveBgState(cur); }
        } else if (act === 'close') {
          removeBgIframe();
          setState(K_BG_STATE, null);
          setState(K_BG_STOP, null);
          wrap.remove();
          injectNativeCellButtons();
        } else if (act === 'reload-verify') {
          removeBgIframe();
          setState(K_BG_STATE, null);
          setState(K_BG_STOP, null);
          if (isTimetablePageActive()) location.reload();
          else goToSchedulePage();
        } else if (act === 'copy-diag') {
          const mainBtnsSnap = Array.from(document.querySelectorAll('button,a,[role="button"],input[type="button"],input[type="submit"]')).filter(b => !inApp(b) && !inPageChrome(b) && isVisible(b)).map(b => getControlLabel(b)).filter(Boolean).slice(0, 20).join(' | ');
          const ifrSnap = Array.from(document.querySelectorAll('iframe')).filter(f => f.id !== 'td-bg-runner' && !inApp(f)).map(f => (f.id || 'ifr') + '[' + (isVisible(f) ? 'vis' : 'hid') + '|src=' + String(f.getAttribute('src') || '').slice(0, 70) + ']').join(', ');
          const inpCnt = Array.from(document.querySelectorAll('select,input,textarea')).filter(x => !inApp(x) && !inPageChrome(x) && isVisible(x)).length;
          const liveSnap = 'URL: ' + location.href + ' | STEP: ' + (st.currentStep || 1) + ' | DETAIL: ' + (st.currentDetail || '') + ' | INPS: ' + inpCnt + (ifrSnap ? ' | IFRAMES: ' + ifrSnap : '') + ' | BTNS: ' + (mainBtnsSnap || 'none');
          const diag = getLastDiag() || liveSnap;
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(diag).then(() => showToast('تم نسخ تفاصيل التشخيص')).catch(() => showToast(diag.slice(0, 90), 'warn'));
          } else showToast(diag.slice(0, 90), 'warn');
        }
      });
      document.body.appendChild(wrap);
    }
    const isPeeking = Boolean(st.active && st.peek);
    if (isPeeking) {
      wrap.style.cssText = 'position:fixed;bottom:14px;left:14px;right:14px;z-index:2147483647;pointer-events:none;display:flex;justify-content:center;direction:rtl;font-family:Tajawal,Cairo,Segoe UI,sans-serif;';
      wrap.innerHTML =
        '<div style="pointer-events:auto;width:100%;max-width:460px;background:' + p.navy + ';color:#fff;border:1px solid ' + p.brand + ';border-radius:14px;padding:10px 14px;box-shadow:0 14px 36px rgba(15,23,42,0.45);display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">' +
          '<div style="min-width:0;flex:1;">' +
            '<div style="font-size:12px;font-weight:800;">خطوة ' + (st.currentStep || 1) + '/5 · ' + escHtml(st.currentDetail || 'جاري التنفيذ…') + '</div>' +
          '</div>' +
          '<div style="display:flex;gap:6px;">' +
            '<button data-bg-act="peek-toggle" type="button" style="background:' + p.brand + ';color:#fff;border:none;border-radius:8px;padding:6px 10px;font-size:11.5px;font-weight:800;cursor:pointer;">إظهار الغطاء</button>' +
            '<button data-bg-act="copy-diag" type="button" style="background:#f59e0b;color:#111827;border:none;border-radius:8px;padding:6px 10px;font-size:11.5px;font-weight:800;cursor:pointer;">تشخيص</button>' +
            '<button data-bg-act="stop" type="button" style="background:' + p.red + ';color:#fff;border:none;border-radius:8px;padding:6px 10px;font-size:11.5px;font-weight:800;cursor:pointer;">إيقاف</button>' +
          '</div>' +
        '</div>';
      return;
    }

    const useOpaqueCover = st.active && st.mode === 'masked';
    wrap.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:' + (useOpaqueCover ? 'rgba(15,23,42,0.96)' : 'rgba(15,23,42,0.58)') + ';backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;padding:14px;direction:rtl;font-family:Tajawal,Cairo,Segoe UI,sans-serif;';

    const total = Math.max(st.total || (st.items ? st.items.length : 1), 1);
    const done = st.doneCount || 0;
    const failed = st.failedCount || 0;
    const processed = done + failed;
    const pct = Math.min(100, Math.round(((processed + (st.active ? ((st.currentStep || 1) / 6) : 0)) / total) * 100));
    const hasDiag = Boolean(getLastDiag());
    const stalledLong = Boolean(st.active && st.updatedAt && (Date.now() - st.updatedAt > 9000));

    const rowsHtml = (st.items || []).map((it) => {
      const icon = it.status === 'done' ? '✓' : it.status === 'running' ? '●' : it.status === 'error' ? '!' : '○';
      const color = it.status === 'done' ? p.ok : it.status === 'running' ? p.brand : it.status === 'error' ? p.red : p.muted;
      const bg = it.status === 'running' ? p.surfaceSoft : it.status === 'error' ? (p.dark ? '#3f1d24' : '#fef2f2') : p.bg;
      const badge = it.status === 'done' ? 'تم' : it.status === 'running' ? 'جاري' : it.status === 'error' ? 'تعذر' : 'انتظار';
      return '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:8px 11px;border-radius:10px;border:1px solid ' + (it.status === 'running' ? p.brand : p.borderSoft) + ';background:' + bg + ';">' +
        '<div style="display:flex;align-items:center;gap:8px;min-width:0;">' +
          '<span style="width:20px;height:20px;border-radius:999px;background:' + color + ';color:#fff;display:inline-flex;align-items:center;justify-content:center;font-size:11px;font-weight:800;flex-shrink:0;">' + icon + '</span>' +
          '<div style="min-width:0;">' +
            '<div style="font-size:12.5px;font-weight:800;color:' + p.text + ';white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + escHtml(it.label) + '</div>' +
            (it.detail ? '<div style="font-size:11px;color:' + (it.status === 'error' ? p.red : p.muted) + ';white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + escHtml(it.detail) + '</div>' : '') +
          '</div>' +
        '</div>' +
        '<span style="font-size:11px;font-weight:800;color:' + color + ';flex-shrink:0;">' + badge + '</span>' +
      '</div>';
    }).join('');

    const titleText = st.active
      ? (st.mode === 'turbo' ? 'التحضير المباشر عبر الخادم' : 'التحضير يعمل في الخلفية')
      : (failed > 0 && done === 0 ? 'توقف التحضير بسبب حقل يحتاج فحصاً' : 'اكتملت عملية التحضير');

    wrap.innerHTML =
      '<div style="width:100%;max-width:500px;max-height:84dvh;display:flex;flex-direction:column;background:' + p.surface + ';color:' + p.text + ';border:1px solid ' + p.border + ';border-radius:18px;overflow:hidden;box-shadow:0 24px 60px rgba(15,23,42,0.4);">' +
        '<div style="padding:14px 16px;background:' + p.navy + ';color:#fff;display:flex;justify-content:space-between;align-items:center;gap:10px;">' +
          '<div>' +
            '<div style="font-weight:800;font-size:15px;">' + titleText + '</div>' +
            '<div style="font-size:11.5px;color:#cbd5e1;margin-top:2px;">المنجز: ' + done + ' من ' + total + (failed ? ' · تعذر: ' + failed : '') + (st.active ? ' · خطوة ' + (st.currentStep || 1) + ' من 5' : '') + '</div>' +
          '</div>' +
          '<span style="font-size:15px;font-weight:800;color:#5eead4;font-variant-numeric:tabular-nums;">' + pct + '%</span>' +
        '</div>' +
        '<div style="height:6px;background:' + p.borderSoft + ';width:100%;">' +
          '<div style="height:100%;width:' + pct + '%;background:' + p.brand + ';transition:width .25s ease;"></div>' +
        '</div>' +
        '<div style="padding:10px 16px;background:' + p.surfaceSoft + ';border-bottom:1px solid ' + p.borderSoft + ';font-size:12px;font-weight:700;color:' + p.brandDark + ';">' +
          escHtml(st.active ? (st.currentDetail || ('معالجة: ' + (st.currentLabel || 'حصة'))) : (st.summaryMsg || 'راجع الجدول للتأكد من تحديث العلامات')) +
        '</div>' +
        '<div style="padding:12px 16px;overflow-y:auto;display:flex;flex-direction:column;gap:7px;flex:1;">' +
          rowsHtml +
        '</div>' +
        '<div style="padding:12px 16px;border-top:1px solid ' + p.borderSoft + ';display:flex;gap:8px;flex-wrap:wrap;">' +
          (st.active
            ? '<button data-bg-act="stop" type="button" style="flex:1;background:' + p.red + ';color:#fff;border:none;border-radius:10px;padding:10px 14px;font-size:13px;font-weight:800;cursor:pointer;">إيقاف التحضير</button>' +
              (useOpaqueCover ? '<button data-bg-act="peek-toggle" type="button" style="border:1px solid ' + p.border + ';background:' + p.bg + ';color:' + p.text + ';border-radius:10px;padding:10px 12px;font-size:12px;font-weight:800;cursor:pointer;">معاينة الصفحة</button>' : '')
            : '<button data-bg-act="reload-verify" type="button" style="flex:1;background:' + p.brand + ';color:#fff;border:none;border-radius:10px;padding:10px 14px;font-size:13px;font-weight:800;cursor:pointer;">تحديث الجدول للتحقق</button>' +
              '<button data-bg-act="close" type="button" style="border:1px solid ' + p.border + ';background:' + p.bg + ';color:' + p.text + ';border-radius:10px;padding:10px 14px;font-size:12.5px;font-weight:800;cursor:pointer;">إغلاق</button>') +
          ((hasDiag || stalledLong) ? '<button data-bg-act="copy-diag" type="button" style="border:1px solid ' + p.warnBorder + ';background:' + p.warnSoft + ';color:' + p.warn + ';border-radius:10px;padding:10px 12px;font-size:12px;font-weight:800;cursor:pointer;">نسخ التشخيص</button>' : '') +
        '</div>' +
      '</div>';
  }

  async function resolvePrepItemViaFetch(item, allowEditPrepared) {
    if (!item || !item.href || NON_PREP_URL_RE.test(item.href)) return { status: 'ready', href: item.href || '' };
    if (!/managelecture|lecturedetails|lessondetails/i.test(item.href)) return { status: 'ready', href: item.href };
    try {
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const tId = ctrl ? setTimeout(() => ctrl.abort(), 5000) : null;
      const resp = await fetch(item.href, { credentials: 'include', signal: ctrl ? ctrl.signal : undefined });
      if (tId) clearTimeout(tId);
      if (!resp || !resp.ok) return { status: 'ready', href: item.href };
      if (resp.url && /login|signin|account\/login/i.test(resp.url)) return { status: 'ready', href: item.href };
      const html = await resp.text();
      if (!html || html.length < 200) return { status: 'ready', href: item.href };

      const doc = new DOMParser().parseFromString(html, 'text/html');
      const bodyTxt = doc && doc.body ? nrm(doc.body.textContent || '') : '';
      const els = Array.from(doc.querySelectorAll('a, button, input[type="button"], input[type="submit"], [role="button"]'));
      const labelOf = (el) => nrm(el.textContent || el.value || el.getAttribute('title') || el.getAttribute('aria-label') || '');

      // 1) البحث عن رابط مباشر لخطوة إعداد الدرس (تخطي صفحة ManageLecture بالكامل)
      const prepEl = els.find(el => {
        const lb = labelOf(el);
        const h = el.getAttribute('href') || el.getAttribute('data-url') || el.getAttribute('data-href') || '';
        if (NON_PREP_TXT_RE.test(lb) || NON_PREP_URL_RE.test(h)) return false;
        return /قمباعدادالدرسالان|اعدادالدرسالان|بدءالتحضير/.test(lb) || /multilessondetails|lessonprep|setuplesson/i.test(h);
      });
      if (prepEl) {
        let rawH = prepEl.getAttribute('href') || prepEl.getAttribute('data-url') || prepEl.getAttribute('data-href') || '';
        if (!rawH || rawH === '#' || rawH.toLowerCase().startsWith('javascript:')) {
          const oc = prepEl.getAttribute('onclick') || '';
          const m = oc.match(/(['"])((?:https?:\/\/schools\.madrasati\.sa)?\/(?:SchoolSchedule|Teacher)\/[^'"]+)\1/i);
          rawH = m ? m[2] : '';
        }
        if (rawH && rawH !== '#' && !rawH.toLowerCase().startsWith('javascript:') && !NON_PREP_URL_RE.test(rawH)) {
          try {
            const direct = new URL(rawH, item.href).href.replace(/([?&])isNotUserLayout=True&?/i, '$1').replace(/[?&]$/, '');
            return { status: 'ready', href: direct };
          } catch (e) {}
        }
      }

      // 2) البحث عن iframe مضمّن لنموذج التحضير
      const prepIframe = Array.from(doc.querySelectorAll('iframe')).find(f => /multilessondetails|lessonprep|teacher\/lessons/i.test(f.getAttribute('src') || ''));
      if (prepIframe) {
        try {
          const direct = new URL(prepIframe.getAttribute('src'), item.href).href.replace(/([?&])isNotUserLayout=True&?/i, '$1').replace(/[?&]$/, '');
          return { status: 'ready', href: direct };
        } catch (e) {}
      }

      // 3) كشف الحصص المحضّرة مسبقاً في أجزاء من الثانية دون فتح الصفحة
      if (!allowEditPrepared) {
        const hasIen = Array.from(doc.querySelectorAll('iframe')).some(f => /iencontent|ien\.edu\.sa/i.test(f.getAttribute('src') || ''));
        const hasPrintOrDel = els.some(el => /طباعهالدرس|حذفالدرس/.test(labelOf(el)));
        const hasEditOnly = els.some(el => /^(تعديلمحتوياتالدرس|تعديلاعدادالدرس|تعديلالدرس|تعديل)$/.test(labelOf(el)));
        if (hasIen || hasPrintOrDel || (/اثراء:|واجب:|اختبار:|نشاطتفاعلي|الاهدافالتيسيكتسبها/.test(bodyTxt) && hasEditOnly)) {
          const headingEl = Array.from(doc.querySelectorAll('h1,h2,h3,h4,.card-title,.lesson-title')).find(e => {
            const t = nrm(e.textContent || '');
            return t && !/المعلوماتالاساسيه|اعدادالدرس|التغذيهالراجعه/.test(t);
          });
          const lessonTitle = headingEl ? (headingEl.textContent || '').replace(/\s+/g, ' ').trim() : '';
          return { status: 'already_prepared', href: item.href, lessonTitle };
        }
      }
    } catch (e) {}
    return { status: 'ready', href: item.href };
  }

  // ---------- محرك التحضير المباشر عبر خادم مدرستي (بنفس أسلوب «تحضيري» دون فتح صفحات) ----------
  function extractSlotHexData(cell, slot) {
    const HEX_RE = /[0-9A-F]{96,}/i;
    const scanEl = (el) => {
      if (!el || inApp(el) || !el.attributes) return '';
      for (const attr of Array.from(el.attributes)) {
        if (!attr || !attr.value) continue;
        const m = String(attr.value).match(HEX_RE);
        if (m) return m[0];
      }
      if (typeof el.value === 'string') {
        const mv = el.value.match(HEX_RE);
        if (mv) return mv[0];
      }
      return '';
    };
    if (cell) {
      const direct = scanEl(cell);
      if (direct) return direct;
      const kids = cell.querySelectorAll('input,a,button,div,span,[onclick],[data-data],[data-value],[data-enc]');
      for (const k of kids) {
        const h = scanEl(k);
        if (h) return h;
      }
      const card = cell.closest && cell.closest('.schedule-card');
      if (card) {
        const hc = scanEl(card);
        if (hc) return hc;
      }
    }
    return '';
  }

  function recordDirectPrepSuccess(slot, ctx, cfg, tpl, weekKey, skipped) {
    const c = ctx || {};
    if (c.pathKey && c.unit && c.lesson) {
      const u = nrm(c.unit), l = nrm(c.lesson);
      const lessonTotal = Array.isArray(c.lessonOpts) && c.lessonOpts.length ? c.lessonOpts.length : 0;
      const h = getHist();
      const e = h[c.pathKey] = h[c.pathKey] || { units: {}, unitDone: [] };
      e.units[u] = e.units[u] || [];
      if (!e.units[u].includes(l)) e.units[u].push(l);
      if (lessonTotal && e.units[u].length >= lessonTotal && !e.unitDone.includes(u)) e.unitDone.push(u);
      e.lastUnit = c.unit; e.lastLesson = c.lesson;
      saveHist(h);

      const sh = getSmartHist();
      const secKey = getSectionHistKey(c, slot);
      const se = sh[secKey] = sh[secKey] || { units: {}, unitDone: [] };
      se.units[u] = se.units[u] || [];
      if (!se.units[u].includes(l)) se.units[u].push(l);
      if (lessonTotal && se.units[u].length >= lessonTotal && !se.unitDone.includes(u)) se.unitDone.push(u);
      se.lastUnit = c.unit; se.lastLesson = c.lesson;
      saveSmartHist(sh);

      const ws = getWeekSync();
      const groupKey = getGradeGroupKey(c, slot, weekKey);
      const list = ws[groupKey] = ws[groupKey] || [];
      const sessIdx = getSessionNumInWeekForSlot(slot);
      if (!list.some(x => x.sessIdx === sessIdx && nrm(x.lesson) === l)) {
        list.push({ sessIdx, unit: c.unit, lesson: c.lesson, section: slot ? slot.sectionCode : '' });
        saveWeekSync(ws);
      }
    }
    if (slot) {
      const pm = safeParse(getState(K_PREPMAP), {});
      pm[(weekKey || currentWeekKey()) + '|' + slot.id] = true;
      setState(K_PREPMAP, JSON.stringify(pm));
      slot.lessonPrepared = true;
      slot.status = 'prepared';
      slot.preparedLesson = c.lesson || slot.preparedLesson;
      setState(K_LIVE_SLOTS, JSON.stringify(liveSlots));
      pushLog({
        id: 'log-' + Date.now() + '-' + Math.floor(Math.random() * 999),
        timestamp: new Date().toLocaleString('en-GB').slice(0, 16),
        dayName: slot.dayName,
        periodNum: slot.periodNum,
        subjectName: slot.subjectName,
        gradeSection: slot.gradeName + ' / ' + slot.sectionCode,
        unitName: c.unit || '—',
        lessonName: c.lesson || '—',
        addonType: (tpl && tpl.addonMode) || cfg.defaultAddon || addonsToMode(cfg.selectedAddons),
        addonSummary: formatAddonsText(getEffectiveAddons(cfg, tpl)),
        templateName: tpl ? tpl.name : undefined,
        matchReason: skipped ? 'محضّرة مسبقاً' : (c.matchReason || 'مباشر عبر الخادم')
      });
    }
  }

  function formatSlashDateFromUs(usDateTime, addDays) {
    const m = String(usDateTime || '').match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    const dt = m ? new Date(Number(m[3]), Number(m[1]) - 1, Number(m[2]), 12, 0, 0) : new Date();
    if (addDays) dt.setDate(dt.getDate() + addDays);
    return dt.getFullYear() + '/' + String(dt.getMonth() + 1).padStart(2, '0') + '/' + String(dt.getDate()).padStart(2, '0');
  }

  async function turboPostForm(url, params, isXhr) {
    const headers = { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' };
    if (isXhr) headers['X-Requested-With'] = 'XMLHttpRequest';
    return fetch(url, {
      method: 'POST',
      credentials: 'include',
      redirect: 'follow',
      headers,
      body: params.toString()
    });
  }

  async function prepareSlotDirectServer(item, slot, cfg, tpl, onStep) {
    const hexData = item.hexData || '';
    if (!hexData) return { ok: false, reason: 'no_hex', msg: 'لا يوجد رمز بيانات للحصة' };
    const origin = location.origin;
    const ctx = {};
    const curMatch = slot ? resolveCurriculumMatch(slot, slotHijriDate(slot.dayName), cfg) : { rule: null, reason: 'fallback', label: '' };
    const effectiveAddons = getEffectiveAddons(cfg, tpl);

    // 1) فتح بيانات الحصة من الخادم
    onStep(1, 'جلب بيانات الحصة من الخادم…');
    const p1 = new URLSearchParams();
    p1.append('data', hexData);
    const rDetails = await turboPostForm(origin + '/Teacher/Lessons/MultiLessonDetailsNew', p1, false);
    if (!rDetails.ok || /login|signin/i.test(rDetails.url || '')) {
      return { ok: false, reason: 'auth', msg: 'تعذّر فتح الحصة من الخادم' };
    }
    const detailsHtml = await rDetails.text();
    const combinedMatch =
      detailsHtml.match(/MlutiLessonPlan[\s\S]{0,450}?([0-9A-F]{128,})/i)
      || detailsHtml.match(/name=["']Data["'][^>]*value=["']([0-9A-F]{96,})["']/i)
      || detailsHtml.match(/value=["']([0-9A-F]{96,})["'][^>]*name=["']Data["']/i);
    const combinedData = combinedMatch ? combinedMatch[1] : hexData;

    // 2) جلب نموذج خطة الدرس الكامل (يحتوي الحقول المخفية ورمز الحماية الطازج)
    onStep(2, 'جلب نموذج خطة الدرس…');
    const pPlan = new URLSearchParams();
    pPlan.append('Data', combinedData);
    const rPlan = await turboPostForm(origin + '/Teacher/Lessons/MlutiLessonPlan', pPlan, true);
    if (!rPlan.ok) return { ok: false, reason: 'plan_http', msg: 'فشل جلب نموذج خطة الدرس (' + rPlan.status + ')' };
    const planHtml = await rPlan.text();
    const planDoc = new DOMParser().parseFromString(planHtml, 'text/html');
    const form = planDoc.querySelector('form[action*="SaveLastLessonPlan"]') || planDoc.querySelector('form');
    if (!form) return { ok: false, reason: 'no_form', msg: 'لم يُعثر على نموذج الحفظ في رد الخادم' };

    const getVal = (name) => {
      const el = form.querySelector('[name="' + name + '"]');
      return el ? String(el.value || '') : '';
    };
    const schoolIdNum = getVal('SchoolId');
    const subjectId = getVal('SubjectId');
    const timeTableId = getVal('TimeTableId') || getVal('MultiPrepareLesson[0].TimeTableId');
    const startDate = getVal('StartDate') || getVal('MultiPrepareLesson[0].StartDate');
    const endDate = getVal('EndDate') || getVal('MultiPrepareLesson[0].EndDate');
    const draftIdEnc = getVal('DraftIdEnc');
    const drawTreeUrl = getVal('hfDrawTree');
    let schoolIdEnc = '';
    try {
      if (drawTreeUrl) schoolIdEnc = new URL(drawTreeUrl, origin).searchParams.get('schoolId') || '';
    } catch (e) {}
    if (!schoolIdEnc) {
      try { schoolIdEnc = new URL(location.href).searchParams.get('SchoolId') || ''; } catch (e) {}
    }
    if (!subjectId || !schoolIdEnc) {
      return { ok: false, reason: 'missing_ids', msg: 'نقص بيانات المادة أو المدرسة في النموذج' };
    }

    const wantAsync = Boolean(tpl && tpl.teachingMode === 'async');
    const lessonTempleateVal = pickFieldValFromDoc(planDoc, /templeate|template/i, t => scoreTeachingModeRadio(t, wantAsync), wantAsync ? '1' : '2');
    const typeLessonVal = pickFieldValFromDoc(planDoc, /typelesson/i, t => scoreTeachingModeRadio(t, wantAsync), '2');

    // 3) التحقق السريع من عدم وجود درس محضّر مسبقاً في نفس الوقت
    if (startDate && endDate && timeTableId) {
      try {
        const pChk = new URLSearchParams();
        pChk.append('model[0][StartDate]', startDate);
        pChk.append('model[0][EndDate]', endDate);
        pChk.append('model[0][TimeTableId]', timeTableId);
        pChk.append('model[0][AllowVCR]', wantAsync ? 'true' : 'false');
        const rChk = await turboPostForm(origin + '/Teacher/LectureTools/CheckLectureClassesIsExist', pChk, true);
        if (rChk.ok) {
          const chkArr = await rChk.json();
          if (Array.isArray(chkArr) && chkArr[0] && chkArr[0].IsExist === true) {
            return { ok: true, skipped: true, ctx: { lesson: 'محضّرة مسبقاً' } };
          }
        }
      } catch (e) {}
    }

    // 4) جلب الوحدات والدروس مباشرة كـ JSON واختيار الأنسب عبر المحرك الذكي
    onStep(2, 'اختيار الوحدة والدرس…');
    ctx.pathKey = nrm((slot ? slot.subjectName : '') + '_' + subjectId);
    const rUnits = await fetch(origin + '/Teacher/Lessons/DrawTreeToClassLesson?schoolId=' + encodeURIComponent(schoolIdEnc) + '&id=' + encodeURIComponent(subjectId) + '&_=' + Date.now(), {
      credentials: 'include',
      headers: { 'X-Requested-With': 'XMLHttpRequest' }
    });
    if (!rUnits.ok) return { ok: false, reason: 'units_http', msg: 'فشل جلب الوحدات' };
    const unitsJson = await rUnits.json();
    const rawUnits = (unitsJson && Array.isArray(unitsJson.obj)) ? unitsJson.obj : [];
    if (!rawUnits.length) return { ok: false, reason: 'no_units', msg: 'لا توجد وحدات متاحة للمادة' };
    const unitOpts = rawUnits.map(u => ({ text: String(u.Title || ''), id: String(u.Id), raw: u }));
    const pickedUnit = chooseFor('unit', unitOpts, slot, ctx, cfg, tpl, curMatch) || unitOpts[0];
    ctx.unit = pickedUnit.text;

    const rLessons = await fetch(origin + '/Teacher/Lessons/DrawTreeToClassLesson?schoolId=' + encodeURIComponent(schoolIdEnc) + '&id=' + encodeURIComponent(pickedUnit.id) + '&_=' + Date.now(), {
      credentials: 'include',
      headers: { 'X-Requested-With': 'XMLHttpRequest' }
    });
    if (!rLessons.ok) return { ok: false, reason: 'lessons_http', msg: 'فشل جلب الدروس' };
    const lessonsJson = await rLessons.json();
    const rawLessons = (lessonsJson && Array.isArray(lessonsJson.obj)) ? lessonsJson.obj : [];
    if (!rawLessons.length) return { ok: false, reason: 'no_lessons', msg: 'لا توجد دروس في الوحدة ' + pickedUnit.text };
    const lessonOpts = rawLessons.map(l => ({ text: String(l.Title || ''), id: String(l.Id), raw: l }));
    const pickedLesson = chooseFor('lesson', lessonOpts, slot, ctx, cfg, tpl, curMatch) || lessonOpts[0];
    ctx.lesson = pickedLesson.text;
    ctx.lessonOpts = lessonOpts.map(o => nrm(o.text));

    // 5) جلب مكونات الدرس (الأهداف، المحتوى الرقمي، الاستراتيجيات، الوسائل)
    onStep(3, 'جلب أهداف ومحتوى: ' + pickedLesson.text.slice(0, 26));
    const pComp = new URLSearchParams();
    pComp.append('LectureClassId', '0');
    pComp.append('TreeId[]', pickedLesson.id);
    pComp.append('CopyMode', 'false');
    pComp.append('LessonIds[0][Id]', pickedLesson.id);
    pComp.append('LessonIds[0][Name]', '');
    pComp.append('lessonType', '1');
    pComp.append('subjectId', subjectId);
    pComp.append('lessonTempleateType', lessonTempleateVal);
    pComp.append('IsDraft', 'False');
    pComp.append('StartDate', startDate);
    pComp.append('typelesson', typeLessonVal);
    pComp.append('DraftIdEnc', draftIdEnc);
    const rComp = await turboPostForm(origin + '/Teacher/LectureTools/GetLessonComponants', pComp, true);
    if (!rComp.ok) return { ok: false, reason: 'comp_http', msg: 'فشل جلب مكونات الدرس' };
    const compHtml = await rComp.text();
    const compDoc = new DOMParser().parseFromString(compHtml, 'text/html');

    const pickInputVals = (name, limit) => {
      const vals = [];
      compDoc.querySelectorAll('input[name="' + name + '"]').forEach(inp => {
        const v = String(inp.value || '').trim();
        if (v && !vals.includes(v)) vals.push(v);
      });
      return limit && limit > 0 ? vals.slice(0, limit) : vals;
    };
    const objLimit = Number(cfg.objectivesCount || 0);
    const goalIds = pickInputVals('goals', objLimit);
    const actIds = pickInputVals('activities', 2);
    const stratIds = pickInputVals('strategies', Math.max(1, Number(cfg.strategiesCount || 2)));
    const toolIds = pickInputVals('teachingTools', Math.max(1, Number(cfg.toolsCount || 3)));
    const compEventEl = compDoc.querySelector('input[name="LessonComponentEventData"]');
    const compEventData = compEventEl ? String(compEventEl.value || '') : '';
    const treeCodeEl = compDoc.querySelector('input[name="TreeCodeTypeIsLesson"]');
    const treeCodeIsLesson = treeCodeEl ? String(treeCodeEl.value || 'true') : 'true';

    // 6) إرفاق واجب جاهز من بنك الواجبات إن وُجد (بمدة 3-7 أيام)
    let attachedHw = null;
    if (effectiveAddons.includes('homework')) {
      onStep(4, 'التحقق من واجبات الدرس في البنك…');
      try {
        const pHw = new URLSearchParams();
        pHw.append('title', '');
        pHw.append('lectureAssignmentsList', '');
        pHw.append('sumLectureAssignmentsGradeBook', '0');
        pHw.append('selectedUnitId', subjectId);
        pHw.append('treeId', pickedLesson.id);
        pHw.append('lessonsId[]', pickedLesson.id);
        pHw.append('childOfSubject', pickedUnit.id);
        pHw.append('schoolId', schoolIdEnc);
        pHw.append('isApproved', 'False');
        pHw.append('searchInput', '');
        pHw.append('IsMultiLectuer', 'False');
        pHw.append('TimeTableId', timeTableId);
        pHw.append('sortBy', 'date_desc');
        const mFields = ['TimeTableId', 'DraftIdEnc', 'LectureEndTimeString', 'LectureStartTimeString', 'EndDate', 'StartDate', 'ClassRoomName', 'ClassRoomId', 'ErrorType', 'SlotNumber', 'IsDeleted', 'LectureSlotName'];
        mFields.forEach(f => {
          const mv = getVal('MultiPrepareLesson[0].' + f);
          if (mv !== '' || f === 'DraftIdEnc' || f === 'ErrorType') {
            pHw.append('multiPrepareLessons[0][' + f + ']', mv);
          }
        });
        const rHwList = await turboPostForm(origin + '/Teacher/LectureTools/GetAssignmentsList', pHw, true);
        if (rHwList.ok) {
          const hwListJson = await rHwList.json();
          const hwHtml = (hwListJson && hwListJson.html) || '';
          const idMatches = [];
          const reId = /checkAssignment\s*\(\s*this\s*,\s*(\d+)\s*\)/gi;
          let mm;
          while ((mm = reId.exec(hwHtml)) !== null) {
            if (!idMatches.includes(mm[1])) idMatches.push(mm[1]);
          }
          if (idMatches.length > 0) {
            const hwId = idMatches[0];
            const daysAhead = Math.max(3, Math.min(7, Number(cfg.assignmentDaysAhead) || 3));
            const sDate = formatSlashDateFromUs(startDate, 0);
            const eDate = formatSlashDateFromUs(startDate, daysAhead);
            const pAdd = new URLSearchParams();
            pAdd.append('assignmentId', hwId);
            pAdd.append('StartDate', startDate);
            pAdd.append('SchoolId', schoolIdNum);
            pAdd.append('sDate', sDate);
            pAdd.append('eDate', eDate);
            pAdd.append('isGradeBook', 'false');
            pAdd.append('assignmentType', '4');
            pAdd.append('selectedUnitId', subjectId);
            pAdd.append('TimeTableId', timeTableId);
            const rAdd = await turboPostForm(origin + '/Teacher/LectureTools/AddAssignmentToLecture', pAdd, true);
            if (rAdd.ok) {
              const addRes = await rAdd.json();
              if (addRes && addRes.success) {
                attachedHw = {
                  assignmentId: hwId,
                  grade: '3.00',
                  startTime: addRes.startDateTime || startDate,
                  endTime: addRes.endDateTime || (eDate + ' 23:59:00'),
                  isGradeBook: String(Boolean(addRes.isGradeBook)),
                  dayCount: String(daysAhead),
                  eventData: addRes.eventData || ''
                };
              }
            }
          }
        }
      } catch (e) {}
    }

    // 7) إرسال الحفظ النهائي مباشرة إلى /Teacher/Lessons/SaveLastLessonPlan
    onStep(5, 'حفظ الدرس مباشرة في المنصة…');
    const saveParams = new URLSearchParams();
    const skipNames = new Set(['goals', 'activities', 'strategies', 'teachingTools', 'SelectedUnitId', 'SelectedTrees_2', 'SelectedTrees_3', 'LessonType', 'LessonTempleateType', 'CopyLessonFlag', 'TreeCodeTypeIsLesson', 'LessonComponentEventData', 'IsDraft', 'IsEditDraft', 'AllowVCR', 'EventsData']);
    const existingEventsData = getVal('EventsData');
    form.querySelectorAll('input[name], select[name], textarea[name]').forEach(el => {
      const name = el.getAttribute('name');
      if (!name) return;
      if (skipNames.has(name) || /^LessonIds\[0\]|^LessonGoalsAndActivity\[0\]|^LectureAssignmentsList\[0\]/i.test(name)) return;
      const type = String(el.type || '').toLowerCase();
      if ((type === 'checkbox' || type === 'radio') && !el.checked) return;
      saveParams.append(name, String(el.value || ''));
    });

    saveParams.append('SelectedUnitId', subjectId);
    saveParams.append('SelectedTrees_2', pickedUnit.id);
    saveParams.append('SelectedTrees_3', pickedLesson.id);
    saveParams.append('LessonIds[0].Id', pickedLesson.id);
    saveParams.append('LessonIds[0].Name', '');
    saveParams.append('LessonGoalsAndActivity[0].lesssonId', pickedLesson.id);
    actIds.forEach((v, i) => saveParams.append('LessonGoalsAndActivity[0].activityIds[' + i + ']', v));
    goalIds.forEach((v, i) => saveParams.append('LessonGoalsAndActivity[0].goalsIds[' + i + ']', v));
    goalIds.forEach(v => saveParams.append('goals', v));
    actIds.forEach(v => saveParams.append('activities', v));
    stratIds.forEach(v => saveParams.append('strategies', v));
    toolIds.forEach(v => saveParams.append('teachingTools', v));
    saveParams.append('TreeCodeTypeIsLesson', treeCodeIsLesson);
    saveParams.append('LessonComponentEventData', compEventData);
    saveParams.append('LessonType', '1');
    saveParams.append('LessonTempleateType', lessonTempleateVal);
    saveParams.append('CopyLessonFlag', '1');
    saveParams.append('IsDraft', 'false');
    saveParams.append('IsEditDraft', 'False');
    saveParams.append('AllowVCR', wantAsync ? 'True' : 'False');
    if (attachedHw) {
      saveParams.append('LectureAssignmentsList[0].AssignmentId', attachedHw.assignmentId);
      saveParams.append('LectureAssignmentsList[0].Grade', attachedHw.grade);
      saveParams.append('LectureAssignmentsList[0].StartTime', attachedHw.startTime);
      saveParams.append('LectureAssignmentsList[0].EndTime', attachedHw.endTime);
      saveParams.append('LectureAssignmentsList[0].IsGradeBook', attachedHw.isGradeBook);
      saveParams.append('LectureAssignmentsList[0].Name', 'واجب');
      saveParams.append('LectureAssignmentsList[0].DayCount', attachedHw.dayCount);
    }
    saveParams.append('EventsData', existingEventsData || (attachedHw && attachedHw.eventData) || '');

    const rSave = await turboPostForm(origin + '/Teacher/Lessons/SaveLastLessonPlan', saveParams, false);
    const saveText = await rSave.text();
    const normSave = nrm(saveText.replace(/<[^>]+>/g, ' ').slice(0, 8000));
    const finalUrl = rSave.url || '';
    if (!rSave.ok || /login|signin/i.test(finalUrl)) {
      return { ok: false, reason: 'save_http', msg: 'فشل حفظ الدرس (' + rSave.status + ')' };
    }
    if (/لميكتملاعدادالدرس|يتعينعليكاضافه/.test(normSave)) {
      return { ok: false, reason: 'needs_addon', msg: 'يتطلب واجب أو إثراء جديد من البنك' };
    }
    if (/حدثخطا|الرجاءتعبئهالحقولالمطلوبه|لايمكنترك/.test(normSave) && !/TeacherSchedule|ManageLecture/i.test(finalUrl)) {
      saveLastDiag('TURBO_SAVE_ERR | URL: ' + finalUrl + ' | LESSON: ' + pickedLesson.text + ' | HW: ' + (attachedHw ? attachedHw.assignmentId : 'none') + ' | SNIP: ' + saveText.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 350));
      return { ok: false, reason: 'save_rejected', msg: 'رفض الخادم حفظ الدرس — اضغط «نسخ التشخيص»' };
    }
    return {
      ok: true,
      skipped: false,
      ctx,
      hwAttached: Boolean(attachedHw)
    };
  }

  function runDirectServerBatch(items, singleCell) {
    const cfg = getCfg();
    const wk = currentWeekKey();
    const bgState = {
      active: true,
      mode: 'turbo',
      startedAt: Date.now(),
      updatedAt: Date.now(),
      total: items.length,
      doneCount: 0,
      failedCount: 0,
      currentIdx: 0,
      currentLabel: items[0].label,
      currentStep: 1,
      currentDetail: 'بدء التحضير المباشر عبر الخادم…',
      items
    };
    saveBgState(bgState);
    saveQueue([]);
    setState(K_PREP_BUSY, '1');
    renderProgressOverlay();

    (async () => {
      const fallbackItems = [];
      for (let i = 0; i < items.length; i++) {
        if (getState(K_BG_STOP) === '1') break;
        const it = items[i];
        const slot = liveSlots.find(x => x.id === it.slotId) || null;
        const tpl = it.templateId ? getTemplates().find(t => t.id === it.templateId) : null;
        it.status = 'running';
        bgState.currentIdx = i;
        bgState.currentLabel = it.label;
        bgState.currentStep = 1;
        bgState.currentDetail = 'بدء تجهيز الحصة ' + (i + 1) + ' من ' + items.length + '…';
        bgState.updatedAt = Date.now();
        saveBgState(bgState);

        try {
          const res = await prepareSlotDirectServer(it, slot, cfg, tpl, (stepNum, msg) => {
            it.detail = msg;
            bgState.currentStep = stepNum;
            bgState.currentDetail = msg;
            bgState.updatedAt = Date.now();
            saveBgState(bgState);
          });
          if (res && res.ok) {
            it.status = 'done';
            it.detail = res.skipped
              ? 'محضّرة مسبقاً ✓'
              : ('تم: ' + ((res.ctx && res.ctx.lesson) || 'حفظ الدرس') + (res.hwAttached ? ' + واجب' : '') + ' ✓');
            recordDirectPrepSuccess(slot, res.ctx, cfg, tpl, wk, Boolean(res.skipped));
          } else if (res && res.reason === 'needs_addon') {
            it.status = 'error';
            it.detail = res.msg || 'تحتاج إنشاء واجب جديد';
            fallbackItems.push(it);
          } else {
            it.status = 'error';
            it.detail = (res && res.msg) || 'تعذّر التحضير المباشر';
          }
        } catch (err) {
          it.status = 'error';
          it.detail = 'تعذّر الاتصال بالخادم';
          saveLastDiag('TURBO_EX | ' + String((err && err.message) || err));
        }

        bgState.doneCount = items.filter(x => x.status === 'done').length;
        bgState.failedCount = items.filter(x => x.status === 'error').length;
        bgState.updatedAt = Date.now();
        saveBgState(bgState);
      }

      setState(K_PREP_BUSY, null);
      bgState.active = false;
      bgState.finishedAt = Date.now();
      bgState.currentDetail = 'اكتمل التحضير المباشر ✓';
      bgState.summaryMsg = 'تم تحضير ' + bgState.doneCount + ' من ' + bgState.total + ' حصة مباشرة عبر الخادم' + (bgState.failedCount ? (' · تعذر: ' + bgState.failedCount) : '');
      saveBgState(bgState);
      injectNativeCellButtons();
      renderProgressOverlay();
      if (bgState.doneCount > 0 && bgState.failedCount === 0) {
        showToast('اكتمل التحضير المباشر لـ ' + bgState.doneCount + ' حصة بنجاح ✓');
      }
      if (fallbackItems.length > 0 && getState(K_BG_STOP) !== '1') {
        const firstFb = fallbackItems[0];
        if (fallbackItems.length === 1 && items.length === 1 && singleCell) {
          showToast('الدرس يحتاج واجباً جديداً — إكمال بالطريقة العادية…', 'warn');
          startSlotPreparation(firstFb.slotId, firstFb.templateId || null, singleCell);
        } else {
          fallbackItems.forEach((fb, idx) => {
            fb.status = idx === 0 ? 'running' : 'pending';
            fb.detail = 'إكمال بالطريقة العادية…';
          });
          bgState.active = true;
          bgState.mode = 'masked';
          bgState.currentIdx = items.indexOf(firstFb);
          bgState.currentLabel = firstFb.label;
          bgState.currentStep = 1;
          bgState.currentDetail = 'إكمال الحصص المتبقية بالطريقة العادية…';
          bgState.failedCount = items.filter(x => x.status === 'error').length;
          bgState.updatedAt = Date.now();
          saveBgState(bgState);
          saveQueue(fallbackItems.slice(1).map(x => ({
            slotId: x.slotId,
            templateId: x.templateId || null,
            href: x.href || '',
            label: x.label || '',
            dayName: x.dayName || '',
            periodOrder: typeof x.periodOrder === 'number' ? x.periodOrder : -1,
            subjectName: x.subjectName || '',
            sectionCode: x.sectionCode || ''
          })));
          renderProgressOverlay();
          scheduleNextQueueItem(firstFb, 300);
        }
      }
    })();
    return true;
  }

  function startBackgroundBatch(slotIds, templateId, singleCell) {
    const cfg = getCfg();
    const dates = getWeekDatesMap(currentWeekOffset);
    const items = [];
    for (const id of slotIds) {
      const s = liveSlots.find(x => x.id === id);
      if (!s) continue;
      const cm = resolveCurriculumMatch(s, dates[s.dayName] || dates['الأحد'], cfg);
      if (cm.reason === 'holiday') continue;
      const hasValidHref = s.href && !NON_PREP_URL_RE.test(s.href);
      const cellEl = (slotIds.length === 1 && singleCell) ? singleCell : findLiveCellForSlot(s);
      const hexData = extractSlotHexData(cellEl, s);
      items.push({
        slotId: s.id,
        templateId: templateId || null,
        label: s.subjectName + ' · ' + s.dayName + ' (' + s.periodNum + ')',
        subjectName: s.subjectName,
        dayName: s.dayName || '',
        periodOrder: typeof s.periodOrder === 'number' ? s.periodOrder : -1,
        sectionCode: s.sectionCode || '',
        href: hasValidHref ? s.href : '',
        hexData,
        status: 'pending',
        detail: ''
      });
    }
    if (!items.length) { showToast('لا توجد حصص صالحة للتحضير', 'warn'); return false; }

    const allowSingleEdit = items.length === 1 && Boolean((liveSlots.find(x => x.id === items[0].slotId) || {}).lessonPrepared);
    const allHaveHex = items.every(x => Boolean(x.hexData));
    if (!allowSingleEdit && allHaveHex && isTimetablePageActive()) {
      setState(K_BG_STOP, null);
      saveLastDiag('');
      return runDirectServerBatch(items, singleCell);
    }
    const hasPreflightCandidates = !allowSingleEdit && items.some(x => x.href && /managelecture|lecturedetails|lessondetails/i.test(x.href));

    setState(K_BG_STOP, null);
    saveLastDiag('');

    const launchQueue = (resolvedItems) => {
      if (getState(K_BG_STOP) === '1') return false;
      const pendingItems = resolvedItems.filter(x => x.status === 'pending');
      const doneItems = resolvedItems.filter(x => x.status === 'done');

      if (doneItems.length) {
        const pm = safeParse(getState(K_PREPMAP), {});
        const wk = currentWeekKey();
        doneItems.forEach(d => {
          pm[wk + '|' + d.slotId] = true;
          const sl = liveSlots.find(x => x.id === d.slotId);
          if (sl) {
            sl.lessonPrepared = true;
            sl.status = 'prepared';
          }
        });
        setState(K_PREPMAP, JSON.stringify(pm));
        setState(K_LIVE_SLOTS, JSON.stringify(liveSlots));
        injectNativeCellButtons();
      }

      if (!pendingItems.length) {
        const doneState = {
          active: false,
          mode: 'iframe',
          startedAt: Date.now(),
          updatedAt: Date.now(),
          finishedAt: Date.now(),
          total: resolvedItems.length,
          doneCount: doneItems.length,
          failedCount: 0,
          currentIdx: Math.max(0, resolvedItems.length - 1),
          currentLabel: resolvedItems[0].label,
          currentStep: 5,
          currentDetail: 'جميع الحصص المحددة محضّرة مسبقاً ✓',
          summaryMsg: 'تم فحص ' + resolvedItems.length + ' حصة — جميعها محضّرة مسبقاً ✓',
          items: resolvedItems
        };
        saveBgState(doneState);
        saveQueue([]);
        setState(K_PREP_BUSY, null);
        renderProgressOverlay();
        return true;
      }

      const first = pendingItems[0];
      const firstIdx = resolvedItems.indexOf(first);
      const canUseIframe = pendingItems.every(x => Boolean(x.href));
      first.status = 'running';
      first.detail = canUseIframe ? 'جاري فتح الحصة في الخلفية…' : 'جاري فتح الحصة خلف شاشة التقدّم…';

      const bgState = {
        active: true,
        mode: canUseIframe ? 'iframe' : 'masked',
        startedAt: Date.now(),
        updatedAt: Date.now(),
        total: resolvedItems.length,
        doneCount: doneItems.length,
        failedCount: 0,
        currentIdx: firstIdx,
        currentLabel: first.label,
        currentStep: 1,
        currentDetail: first.detail,
        items: resolvedItems
      };
      saveBgState(bgState);
      saveQueue(pendingItems.slice(1).map(x => ({
        slotId: x.slotId,
        templateId: x.templateId || null,
        href: x.href || '',
        label: x.label || '',
        dayName: x.dayName || '',
        periodOrder: typeof x.periodOrder === 'number' ? x.periodOrder : -1,
        subjectName: x.subjectName || '',
        sectionCode: x.sectionCode || ''
      })));

      if (!canUseIframe) {
        renderProgressOverlay();
        return startSlotPreparation(first.slotId, first.templateId, pendingItems.length === 1 && !doneItems.length ? singleCell : null);
      }

      setRun({ slotId: first.slotId, templateId: first.templateId, started: Date.now(), tried: [], assignedTypes: [], currentAssignType: null, assignDone: false, ctx: {}, weekKey: currentWeekKey() });
      setState(K_CURRENT_SLOT, first.slotId);
      setState(K_PREP_BUSY, '1');
      setState(K_ACTIVE_STEP, '1');
      setState(K_BG_WORKER_PING, String(Date.now()));

      removeBgIframe();
      const iframe = document.createElement('iframe');
      iframe.id = 'td-bg-runner';
      iframe.name = 'td-bg-runner';
      iframe.setAttribute('aria-hidden', 'true');
      iframe.style.cssText = 'position:fixed;left:-9999px;top:0;width:1280px;height:900px;opacity:0;pointer-events:none;border:0;visibility:hidden;';
      iframe.onload = () => {
        try {
          const doc = iframe.contentDocument;
          if (!doc || !doc.location || doc.location.href === 'about:blank') {
            throw new Error('blocked');
          }
        } catch (e) {
          const curSt = getBgState();
          if (curSt && curSt.active) {
            const activeIt = (Array.isArray(curSt.items) && curSt.items[curSt.currentIdx]) || first;
            removeBgIframe();
            curSt.mode = 'masked';
            saveBgState(curSt);
            renderProgressOverlay();
            startSlotPreparation(activeIt.slotId, activeIt.templateId || null);
          }
        }
      };
      iframe.src = first.href;
      document.body.appendChild(iframe);
      renderProgressOverlay();
      return true;
    };

    if (!hasPreflightCandidates) {
      return launchQueue(items);
    }

    saveBgState({
      active: true,
      mode: 'iframe',
      startedAt: Date.now(),
      updatedAt: Date.now(),
      total: items.length,
      doneCount: 0,
      failedCount: 0,
      currentIdx: 0,
      currentLabel: items[0].label,
      currentStep: 1,
      currentDetail: 'فحص سريع للحصص وتجهيز روابط التحضير المباشرة…',
      items
    });
    renderProgressOverlay();

    (async () => {
      try {
        for (let i = 0; i < items.length; i += 3) {
          if (getState(K_BG_STOP) === '1') return;
          const chunk = items.slice(i, i + 3);
          await Promise.all(chunk.map(async (it) => {
            const r = await resolvePrepItemViaFetch(it, allowSingleEdit);
            if (r.status === 'already_prepared') {
              it.status = 'done';
              it.detail = 'محضّرة مسبقاً' + (r.lessonTitle ? ': ' + r.lessonTitle : ' ✓');
            } else if (r.href) {
              it.href = r.href;
            }
          }));
        }
      } catch (e) {}
      launchQueue(items);
    })();
    return true;
  }

  function buildOrUpdateTopStrip(primaryTable, totalCount, preparedCount, unpreparedCount) {
    if (isSchoolSelectionPage()) {
      const ex = document.getElementById('td-top-strip');
      if (ex) ex.style.display = 'none';
      return;
    }
    const lock = getState(K_MANUAL_LOCK);
    if (lock === 'minimized') {
      const existing = document.getElementById('td-top-strip');
      if (existing) existing.style.display = 'none';
      return;
    }
    const p = palette();
    const cfg = getCfg();
    const real = syncRealWeekDateFromMadrasati();
    const dates = getWeekDatesMap(currentWeekOffset);
    const rangeLabel = real ? real.label : (dates['الأحد'] + ' ← ' + dates['الخميس']);
    const pct = totalCount ? Math.round((preparedCount / totalCount) * 100) : 0;
    const validSelected = getSelectedIds().filter(id => liveSlots.some(s => s.id === id));
    const selCount = validSelected.length;

    let strip = document.getElementById('td-top-strip');
    if (!strip) {
      strip = document.createElement('div');
      strip.id = 'td-top-strip';
      strip.className = 'td-top-strip';
      strip.addEventListener('click', (e) => {
        const el = e.target.closest('[data-strip-action]');
        if (!el) return;
        const act = el.getAttribute('data-strip-action');
        if (act === 'select-unprep') {
          injectNativeCellButtons();
          const cfgNow = getCfg();
          const datesNow = getWeekDatesMap(currentWeekOffset);
          const ids = liveSlots.filter(s => {
            if (s.lessonPrepared) return false;
            const cm = resolveCurriculumMatch(s, datesNow[s.dayName] || datesNow['الأحد'], cfgNow);
            return cm.reason !== 'holiday';
          }).map(s => s.id);
          saveSelectedIds(ids);
          injectNativeCellButtons();
          if (ids.length) showToast('تم تحديد ' + ids.length + ' حصة غير محضّرة — راجعها ثم اضغط «بدء التحضير»');
          else showToast('كل حصص هذا الأسبوع محضّرة بالفعل أو لا توجد حصص جديدة', 'warn');
        } else if (act === 'clear-selection') {
          saveSelectedIds([]);
          injectNativeCellButtons();
          showToast('تم إلغاء التحديد');
        } else if (act === 'confirm-start') {
          const curSel = getSelectedIds().filter(id => liveSlots.some(s => s.id === id));
          showConfirmPrepModal(curSel);
        } else if (act === 'week-prev') {
          clickWeekArrow('prev');
        } else if (act === 'week-next') {
          clickWeekArrow('next');
        } else if (act === 'copy-diag') {
          const diag = getLastDiag() || ('URL: ' + location.href);
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(diag).then(() => showToast('تم نسخ تفاصيل التشخيص')).catch(() => showToast(diag.slice(0, 90), 'warn'));
          } else showToast(diag.slice(0, 90), 'warn');
        } else if (act === 'smart-scan') {
          injectNativeCellButtons();
          const left = liveSlots.filter(s => !s.lessonPrepared).length;
          showToast('تم تحديث الجدول: ' + left + ' حصة غير محضّرة');
        } else if (act === 'set-region') {
          const reg = el.getAttribute('data-region') || 'general';
          const next = Object.assign({}, getCfg(), { calendarRegion: reg });
          saveCfg(next);
          injectNativeCellButtons();
          showToast(reg === 'western' ? 'تم التحويل لتقويم المنطقة الغربية' : 'تم التحويل للتقويم العام');
        } else if (act === 'toggle-desktop') {
          const nextDesk = !isDesktopModeOn();
          setState(K_DESKTOP_MODE, nextDesk ? '1' : '0');
          applyDesktopViewport(nextDesk);
          injectNativeCellButtons();
          showToast(nextDesk ? 'تم تفعيل وضع سطح المكتب لعرض أوضح للجدول' : 'تم الرجوع لوضع الجوال');
        } else if (act === 'open-drawer') {
          setState(K_MANUAL_LOCK, 'drawer');
          if (activeTab === 'schedule') activeTab = 'settings';
          applyUiMode('drawer');
          renderDashboard();
        } else if (act === 'toggle-rec') {
          if (getState(K_REC_ON) === '1') {
            setState(K_REC_ON, null);
            setState(K_REC_SHOW, '1');
            openRecCopyModal();
          } else {
            startReqRecorder();
          }
          injectNativeCellButtons();
        } else if (act === 'minimize-app') {
          setState(K_MANUAL_LOCK, 'minimized');
          clearNativeThemeStyling();
          applyUiMode('minimized');
        }
      });
    }

    if (primaryTable && primaryTable.parentElement && strip.nextElementSibling !== primaryTable) {
      const parent = primaryTable.parentElement;
      if (primaryTable.tagName === 'TABLE' && !parent.classList.contains('td-table-scroller') && parent !== document.body) {
        parent.classList.add('td-table-scroller');
      }
      const anchor = (primaryTable.tagName === 'TABLE' && parent.classList.contains('td-table-scroller')) ? parent : primaryTable;
      if (anchor.parentElement && strip.nextElementSibling !== anchor) {
        anchor.parentElement.insertBefore(strip, anchor);
      }
    }

    const deskOn = isDesktopModeOn();
    const hasDiag = Boolean(getLastDiag());
    const activeAddons = sanitizeAddonList(cfg.selectedAddons, cfg.defaultAddon);
    const addonSummary = formatAddonsText(activeAddons, cfg.defaultAddon);
    const daysAhead = Math.max(1, Number(cfg.assignmentDaysAhead) || 3);
    strip.style.display = 'block';
    strip.innerHTML =
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;padding-bottom:9px;border-bottom:1px solid ' + p.borderSoft + ';">' +
        '<div style="display:flex;align-items:center;gap:8px;">' +
          '<span style="width:28px;height:28px;border-radius:9px;background:' + p.navy + ';color:#fff;display:inline-flex;align-items:center;justify-content:center;font-weight:800;font-size:14px;">ت</span>' +
          '<div>' +
            '<div style="font-weight:800;font-size:14px;color:' + p.text + ';line-height:1.2;">أداة تحضير الدروس <span style="color:' + p.brand + ';font-size:12px;">9.0</span></div>' +
            '<div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;font-size:11px;color:' + p.muted + ';font-variant-numeric:tabular-nums;">' +
              '<button data-strip-action="week-prev" title="الأسبوع السابق" type="button" style="border:1px solid ' + p.border + ';background:' + p.bg + ';color:' + p.text + ';border-radius:6px;padding:1px 7px;font-size:11px;font-weight:800;cursor:pointer;">→</button>' +
              '<span>الأسبوع الحالي: ' + escHtml(rangeLabel) + '</span>' +
              '<button data-strip-action="week-next" title="الأسبوع التالي" type="button" style="border:1px solid ' + p.border + ';background:' + p.bg + ';color:' + p.text + ';border-radius:6px;padding:1px 7px;font-size:11px;font-weight:800;cursor:pointer;">←</button>' +
              '<span>· ' + escHtml(addonSummary) + (activeAddons.includes('homework') ? ' (' + daysAhead + ' أيام)' : '') + '</span>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">' +
          '<button data-strip-action="toggle-desktop" type="button" style="border:1px solid ' + (deskOn ? p.brand : p.border) + ';background:' + (deskOn ? p.surfaceSoft : p.bg) + ';color:' + (deskOn ? p.brandDark : p.text) + ';border-radius:8px;padding:6px 10px;font-size:11.5px;font-weight:800;cursor:pointer;white-space:nowrap;">' + (deskOn ? 'وضع سطح المكتب ✓' : 'وضع سطح المكتب') + '</button>' +
          '<button data-strip-action="open-drawer" type="button" style="border:1px solid ' + p.border + ';background:' + p.bg + ';color:' + p.text + ';border-radius:8px;padding:6px 10px;font-size:11.5px;font-weight:700;cursor:pointer;white-space:nowrap;">الإعدادات</button>' +
          '<button data-strip-action="minimize-app" type="button" style="border:1px solid ' + p.border + ';background:' + p.bg + ';color:' + p.text + ';border-radius:8px;padding:6px 10px;font-size:11.5px;font-weight:800;cursor:pointer;white-space:nowrap;">✕ إغلاق</button>' +
        '</div>' +
      '</div>' +

      '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;padding:9px 0;">' +
        '<div style="display:inline-flex;gap:4px;background:' + p.bg + ';padding:3px;border-radius:9px;border:1px solid ' + p.borderSoft + ';">' +
          '<button data-strip-action="set-region" data-region="general" type="button" style="border:none;border-radius:7px;padding:4px 12px;font-size:11.5px;font-weight:700;cursor:pointer;white-space:nowrap;background:' + (cfg.calendarRegion !== 'western' ? p.navy : 'transparent') + ';color:' + (cfg.calendarRegion !== 'western' ? '#fff' : p.muted) + ';">عام</button>' +
          '<button data-strip-action="set-region" data-region="western" type="button" style="border:none;border-radius:7px;padding:4px 12px;font-size:11.5px;font-weight:700;cursor:pointer;white-space:nowrap;background:' + (cfg.calendarRegion === 'western' ? p.navy : 'transparent') + ';color:' + (cfg.calendarRegion === 'western' ? '#fff' : p.muted) + ';">المنطقة الغربية</button>' +
        '</div>' +
        '<div style="display:flex;align-items:center;gap:8px;font-size:11.5px;font-variant-numeric:tabular-nums;">' +
          '<span style="color:' + p.muted + ';">المنجز</span>' +
          '<strong style="color:' + p.text + ';">' + preparedCount + ' / ' + totalCount + ' (' + pct + '%)</strong>' +
          '<div style="width:68px;height:6px;background:' + p.borderSoft + ';border-radius:99px;overflow:hidden;"><div style="height:100%;width:' + pct + '%;background:' + p.brand + ';"></div></div>' +
        '</div>' +
      '</div>' +

      '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">' +
        '<button data-strip-action="select-unprep" type="button" style="flex:1;min-width:190px;background:' + p.navy + ';color:#fff;border:none;border-radius:10px;padding:10px 14px;font-size:12.5px;font-weight:800;cursor:pointer;white-space:nowrap;">1. تحديد غير المحضّرة في الأسبوع (' + unpreparedCount + ')</button>' +
        '<button data-strip-action="confirm-start" type="button" ' + (selCount ? '' : 'disabled') + ' style="flex:1;min-width:185px;background:' + (selCount ? p.brand : p.border) + ';color:#fff;border:none;border-radius:10px;padding:10px 14px;font-size:13px;font-weight:800;cursor:' + (selCount ? 'pointer' : 'not-allowed') + ';white-space:nowrap;box-shadow:' + (selCount ? '0 4px 12px rgba(15,118,110,0.26)' : 'none') + ';">2. بدء التحضير (' + selCount + ')</button>' +
        (selCount ? '<button data-strip-action="clear-selection" type="button" style="border:1px solid ' + p.border + ';background:' + p.bg + ';color:' + p.text + ';border-radius:10px;padding:10px 12px;font-size:12px;font-weight:700;cursor:pointer;white-space:nowrap;">إلغاء التحديد</button>' : '') +
        '<button data-strip-action="smart-scan" type="button" style="border:1px solid ' + p.brand + ';background:' + p.surfaceSoft + ';color:' + p.brandDark + ';border-radius:10px;padding:10px 12px;font-size:12px;font-weight:800;cursor:pointer;white-space:nowrap;">تحديث</button>' +
        '<button data-strip-action="toggle-rec" type="button" style="border:1px solid ' + (getState(K_REC_ON) === '1' ? p.red : p.border) + ';background:' + (getState(K_REC_ON) === '1' ? p.red : p.bg) + ';color:' + (getState(K_REC_ON) === '1' ? '#fff' : p.text) + ';border-radius:10px;padding:10px 12px;font-size:12px;font-weight:800;cursor:pointer;white-space:nowrap;">' + (getState(K_REC_ON) === '1' ? ('إيقاف ونسخ (' + getRecLog().length + ')') : 'تسجيل الطلبات') + '</button>' +
        (hasDiag ? '<button data-strip-action="copy-diag" type="button" style="border:1px solid ' + p.warnBorder + ';background:' + p.warnSoft + ';color:' + p.warn + ';border-radius:10px;padding:10px 12px;font-size:12px;font-weight:800;cursor:pointer;white-space:nowrap;">نسخ التشخيص</button>' : '') +
      '</div>';
  }

  // ---------- حقن التصميم الخاص ومربع التحديد وأزرار «تحضير» ورصد الحضور داخل خلايا جدول مدرستي الأصلي ----------
  function injectNativeCellButtons() {
    if (isSchoolSelectionPage() || !isTimetablePageActive()) return 0;
    if (getState(K_MANUAL_LOCK) === 'minimized') {
      clearNativeThemeStyling();
      return 0;
    }
    const { entries, hasRealTable, primaryTable } = scanScheduleTables();
    if (!hasRealTable) return 0;

    ensureNativeThemeStyle();
    applyDesktopViewport(isDesktopModeOn());
    if (primaryTable && primaryTable.tagName === 'TABLE') primaryTable.classList.add('td-styled-table');

    liveCellMap.clear();
    // الاعتماد 100% على حالة مدرستي الحقيقية في الجدول بدون فرض حالات مخزنة سابقاً على أسابيع أخرى
    const freshSlots = entries.map(e => {
      liveCellMap.set(e.slot.id, e.cell);
      return e.slot;
    });
    liveSlots = freshSlots;
    setState(K_LIVE_SLOTS, JSON.stringify(liveSlots));

    const p = palette();
    const selSet = new Set(getSelectedIds());
    let unpreparedCount = 0;

    entries.forEach(({ cell, slot }) => {
      if (!slot.lessonPrepared) unpreparedCount++;
      const isSelected = selSet.has(slot.id);
      cell.classList.toggle('td-cell-selected', isSelected);

      let wrap = cell.querySelector(':scope > .td-inline-prep-wrap');
      if (!wrap) {
        wrap = document.createElement('div');
        wrap.className = 'td-inline-prep-wrap';
        cell.appendChild(wrap);
      }
      const statusKey = slot.status || (slot.lessonPrepared ? 'prepared' : 'pending');
      const wantLabel = slot.lessonPrepared ? 'تعديل التحضير' : 'تحضير الآن';
      const attLabel = slot.attendanceDone ? '✔ تحضير الطلاب' : 'رصد الحضور ★';
      const existingBtn = wrap.querySelector('button[data-td-slot-id]');
      const existingAtt = wrap.querySelector('button[data-td-att-id]');
      const existingCb = wrap.querySelector('input.td-cell-check');
      if (existingBtn && existingAtt && existingCb &&
          existingBtn.getAttribute('data-td-slot-id') === slot.id &&
          existingBtn.textContent === wantLabel &&
          existingAtt.textContent === attLabel &&
          wrap.getAttribute('data-td-status') === statusKey) {
        existingCb.checked = isSelected;
        const lblSpan = wrap.querySelector('.td-cell-select-row span');
        if (lblSpan) lblSpan.textContent = isSelected ? 'محددة للتحضير' : 'تحديد';
        return;
      }
      wrap.setAttribute('data-td-status', statusKey);
      wrap.innerHTML = '';

      const selRow = document.createElement('label');
      selRow.className = 'td-cell-select-row';
      selRow.addEventListener('click', (ev) => ev.stopPropagation());
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.className = 'td-cell-check';
      cb.checked = isSelected;
      const selTxt = document.createElement('span');
      selTxt.textContent = isSelected ? 'محددة للتحضير' : 'تحديد';
      cb.addEventListener('change', (ev) => {
        ev.stopPropagation();
        const cur = new Set(getSelectedIds());
        if (cb.checked) cur.add(slot.id);
        else cur.delete(slot.id);
        saveSelectedIds(Array.from(cur));
        cell.classList.toggle('td-cell-selected', cb.checked);
        selTxt.textContent = cb.checked ? 'محددة للتحضير' : 'تحديد';
        const preparedC = entries.filter(x => x.slot.lessonPrepared).length;
        buildOrUpdateTopStrip(primaryTable, entries.length, preparedC, entries.length - preparedC);
      });
      selRow.appendChild(cb);
      selRow.appendChild(selTxt);
      wrap.appendChild(selRow);

      const badge = document.createElement('span');
      badge.className = 'td-status-badge';
      if (statusKey === 'prepared') {
        badge.textContent = 'محضّرة';
        badge.style.cssText = 'background:' + p.okSoft + ';color:' + p.ok + ';border:1px solid ' + p.okBorder + ';';
      } else if (statusKey === 'missed') {
        badge.textContent = 'متأخرة (غير محضّرة)';
        badge.style.cssText = 'background:' + (p.dark ? '#3f1d24' : '#fef2f2') + ';color:' + p.red + ';border:1px solid ' + (p.dark ? '#9f1239' : '#fecdd3') + ';';
      } else if (statusKey === 'active') {
        badge.textContent = 'نشطة الآن';
        badge.style.cssText = 'background:' + p.surfaceSoft + ';color:' + p.brandDark + ';border:1px solid ' + p.brandLight + ';';
      } else {
        badge.textContent = 'بانتظار التحضير';
        badge.style.cssText = 'background:' + p.warnSoft + ';color:' + p.warn + ';border:1px solid ' + p.warnBorder + ';';
      }
      wrap.appendChild(badge);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'td-cell-btn';
      btn.setAttribute('data-td-slot-id', slot.id);
      btn.textContent = wantLabel;
      btn.style.cssText = slot.lessonPrepared
        ? 'background:' + p.surface + ';color:' + p.navy + ';border:1px solid ' + p.border + ';'
        : 'background:' + p.brand + ';color:#fff;border:none;box-shadow:0 3px 8px rgba(15,118,110,0.26);';
      btn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        startBackgroundBatch([slot.id], null, cell);
      });
      wrap.appendChild(btn);

      const attBtn = document.createElement('button');
      attBtn.type = 'button';
      attBtn.className = 'td-cell-btn';
      attBtn.setAttribute('data-td-att-id', slot.id);
      attBtn.textContent = attLabel;
      attBtn.style.cssText = 'font-size:10.5px;padding:3px 9px;' + (slot.attendanceDone
        ? 'background:' + p.okSoft + ';color:' + p.ok + ';border:1px solid ' + p.okBorder + ';'
        : 'background:' + p.surface + ';color:' + p.brandDark + ';border:1px solid ' + p.border + ';');
      attBtn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        startAttendance(slot.id);
      });
      wrap.appendChild(attBtn);
    });

    // إزالة الأزرار من أي خلية لم تعد درساً صالحاً
    document.querySelectorAll('.td-inline-prep-wrap').forEach(w => {
      const td = w.parentElement;
      if (!entries.some(e => e.cell === td)) w.remove();
    });

    const preparedCount = entries.length - unpreparedCount;
    buildOrUpdateTopStrip(primaryTable, entries.length, preparedCount, unpreparedCount);
    return unpreparedCount;
  }

  // ---------- واجهة الشريط العائم المباشر v6.0 ----------
  function renderRunBanner() {
    const busy = getState(K_PREP_BUSY) === '1';
    const barStatus = document.getElementById('td-bar-status');
    const barIdle = document.getElementById('td-bar-idle');
    const barBusy = document.getElementById('td-bar-busy');
    const miniLabel = document.getElementById('td-mini-label');
    const miniStop = document.getElementById('td-mini-stop');
    const drawerBanner = document.getElementById('td-run-banner');
    const run = getRun() || {};
    const slot = liveSlots.find(s => s.id === run.slotId);
    const qLeft = getQueue().length;
    const pct = Math.min(100, Math.round((Math.max(activeStep, 1) / 5) * 100));

    if (!busy) {
      if (barIdle) barIdle.style.display = 'flex';
      if (barBusy) barBusy.style.display = 'none';
      if (miniLabel) miniLabel.textContent = 'تحضير';
      if (miniStop) miniStop.style.display = 'none';
      if (drawerBanner) drawerBanner.style.display = 'none';
      const prepBtn = document.getElementById('td-bar-prepare-all');
      if (prepBtn) {
        const cnt = liveSlots.filter(s => !s.lessonPrepared).length;
        const cfgNow = getCfg();
        const addonTxt = formatAddonsText(cfgNow.selectedAddons, cfgNow.defaultAddon);
        prepBtn.textContent = isTimetablePageActive()
          ? ('تحضير الكل (' + addonTxt + ' · ' + cnt + ')')
          : 'افتح الجدول المدرسي';
        prepBtn.setAttribute('data-action', isTimetablePageActive() ? 'prepare-all' : 'go-schedule');
      }
      return;
    }

    if (barIdle) barIdle.style.display = 'none';
    if (barBusy) barBusy.style.display = 'flex';
    if (barStatus) {
      const c = (run && run.ctx) || {};
      const detail = c.lesson ? (' · الدرس: ' + c.lesson) : (c.unit ? (' · الوحدة: ' + c.unit) : (c.path ? (' · ' + c.path) : (runMsg ? (' · ' + runMsg) : '')));
      barStatus.textContent = (slot ? slot.subjectName : 'حصة') + ' · خطوة ' + (activeStep || 1) + '/5' + (qLeft > 0 ? ' · متبقٍ ' + qLeft : '') + detail;
    }
    const barProg = document.getElementById('td-bar-prog');
    if (barProg) barProg.style.width = pct + '%';
    if (miniLabel) miniLabel.textContent = 'تحضير ' + (activeStep || 1) + '/5';
    if (miniStop) miniStop.style.display = 'inline-block';
    if (drawerBanner) {
      const p = palette();
      drawerBanner.style.display = 'block';
      drawerBanner.style.background = p.surfaceSoft;
      drawerBanner.style.border = '1px solid ' + p.brand;
      drawerBanner.innerHTML =
        '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">' +
          '<span style="font-weight:700;font-size:12.5px;color:' + p.text + ';">' + escHtml(runMsg || STEP_LABELS[activeStep] || 'جاري التنفيذ') + '</span>' +
          '<button data-action="stop-run" type="button" style="background:' + p.red + ';color:#fff;border:none;border-radius:7px;padding:4px 12px;font-weight:700;font-size:12px;cursor:pointer;">إيقاف</button>' +
        '</div>';
    }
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
          '<div style="font-size:10.5px;color:' + (isHol ? p.warn : p.brandDark) + ';">' + escHtml(isHol ? cm.label : (cm.rule ? ('الدرس: ' + cm.rule.lessonName) : 'اختيار ذكي تلقائي')) + '</div>' +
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

    const unpreparedCount = liveSlots.filter(s => {
      if (s.lessonPrepared) return false;
      const cm = resolveCurriculumMatch(s, dates[s.dayName] || dates['الأحد'], cfg);
      return cm.reason !== 'holiday';
    }).length;
    const onSchedule = isTimetablePageActive();

    const quickHero = !onSchedule
      ? '<div style="background:' + p.surfaceSoft + ';border:1px solid ' + p.brand + ';border-radius:12px;padding:16px;text-align:center;margin-bottom:12px;">' +
          '<div style="font-weight:800;font-size:15px;color:' + p.brandDark + ';margin-bottom:6px;">أنت الآن خارج صفحة الجدول المدرسي</div>' +
          '<div style="font-size:12.5px;color:' + p.muted + ';margin-bottom:12px;">اضغط الزر بالأسفل للانتقال مباشرة إلى جدولك وتحضير كل الدروس مع الإثراءات والواجبات بضغطة واحدة.</div>' +
          '<button data-action="go-schedule" type="button" style="background:' + p.brand + ';color:#fff;border:none;border-radius:9px;padding:11px 22px;font-size:14px;font-weight:800;cursor:pointer;">الانتقال إلى الجدول المدرسي الآن</button>' +
        '</div>'
      : '<div style="background:' + p.surfaceSoft + ';border:1px solid ' + p.brand + ';border-radius:12px;padding:12px 14px;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px;">' +
          '<div>' +
            '<div style="font-weight:800;font-size:14px;color:' + p.brandDark + ';">تحضير بضغطة زر واحدة</div>' +
            '<div style="font-size:12px;color:' + p.muted + ';">حضّر كل الدروس غير المعدّة دفعة واحدة مع إثراء وواجب، أو اختر «تحضير» لأي حصة منفردة بالأسفل (' + unpreparedCount + ' حصة جاهزة).</div>' +
          '</div>' +
          '<button data-action="prepare-all" type="button" style="background:' + (unpreparedCount > 0 ? p.brand : p.border) + ';color:#fff;border:none;border-radius:9px;padding:10px 18px;font-size:13.5px;font-weight:800;cursor:pointer;">تحضير الكل مع إثراء وواجب (' + unpreparedCount + ')</button>' +
        '</div>';

    const jumpLeft = Number(getState(K_WEEK_JUMP_LEFT) || 0);
    const weekSelectEl = onSchedule ? findWeekSelect() : null;
    const weekSelectHtml = weekSelectEl
      ? '<select data-select-madrasati-week style="font-size:11.5px;border:1px solid ' + p.brand + ';border-radius:7px;background:' + p.surface + ';color:' + p.text + ';padding:5px 8px;max-width:190px;">' +
          Array.from(weekSelectEl.options).map((opt, idx) =>
            '<option value="' + idx + '"' + (opt.selected ? ' selected' : '') + '>' + escHtml(opt.text.trim()) + '</option>'
          ).join('') +
        '</select>'
      : '';
    const jumpBannerHtml = jumpLeft !== 0
      ? '<div style="background:#fef3c7;border:1px solid #f59e0b;color:#78350f;border-radius:9px;padding:8px 12px;margin-bottom:10px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;font-size:12px;font-weight:700;">' +
          '<span>جاري التحكم في المنصة والانتقال ' + (jumpLeft < 0 ? 'للخلف' : 'للأمام') + ' (' + Math.abs(jumpLeft) + ' أسبوع متبقٍ)…</span>' +
          '<button data-action="stop-jump" type="button" style="background:#b45309;color:#fff;border:none;border-radius:6px;padding:4px 10px;font-size:11px;font-weight:700;cursor:pointer;">إيقاف الانتقال</button>' +
        '</div>'
      : '';
    const quickWeeksBar =
      '<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding:8px 0;border-bottom:1px solid ' + p.borderSoft + ';">' +
        '<span style="font-size:11.5px;font-weight:700;color:' + p.muted + ';">اختر الأسبوع من الأداة:</span>' +
        '<button data-action="jump-week" data-delta="-4" type="button" style="border:1px solid ' + p.border + ';background:' + p.surface + ';color:' + p.text + ';border-radius:7px;padding:5px 9px;font-size:11.5px;font-weight:700;cursor:pointer;">قبل شهر</button>' +
        '<button data-action="jump-week" data-delta="-2" type="button" style="border:1px solid ' + p.border + ';background:' + p.surface + ';color:' + p.text + ';border-radius:7px;padding:5px 9px;font-size:11.5px;font-weight:700;cursor:pointer;">قبل أسبوعين</button>' +
        '<button data-action="jump-week" data-delta="-1" type="button" style="border:1px solid ' + p.border + ';background:' + p.surface + ';color:' + p.text + ';border-radius:7px;padding:5px 9px;font-size:11.5px;font-weight:700;cursor:pointer;">السابق</button>' +
        '<button data-action="jump-week" data-delta="0" type="button" style="border:1px solid ' + p.brand + ';background:' + p.surfaceSoft + ';color:' + p.brandDark + ';border-radius:7px;padding:5px 9px;font-size:11.5px;font-weight:700;cursor:pointer;">الحالي</button>' +
        '<button data-action="jump-week" data-delta="1" type="button" style="border:1px solid ' + p.border + ';background:' + p.surface + ';color:' + p.text + ';border-radius:7px;padding:5px 9px;font-size:11.5px;font-weight:700;cursor:pointer;">التالي</button>' +
        '<button data-action="jump-week" data-delta="2" type="button" style="border:1px solid ' + p.border + ';background:' + p.surface + ';color:' + p.text + ';border-radius:7px;padding:5px 9px;font-size:11.5px;font-weight:700;cursor:pointer;">بعد أسبوعين</button>' +
        weekSelectHtml +
      '</div>';

    bodyEl.innerHTML =
      jumpBannerHtml +
      quickHero +
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;padding-bottom:10px;border-bottom:1px solid ' + p.borderSoft + ';">' +
        '<div style="display:flex;align-items:center;gap:8px;">' +
          '<button data-action="nav-prev" title="الأسبوع السابق" type="button" style="border:1px solid ' + p.border + ';background:' + p.surface + ';color:' + p.text + ';border-radius:7px;width:30px;height:30px;cursor:pointer;font-weight:700;">→</button>' +
          '<span style="font-weight:700;font-size:13px;color:' + p.text + ';">' + escHtml(rangeLabel) + '</span>' +
          '<button data-action="nav-next" title="الأسبوع التالي" type="button" style="border:1px solid ' + p.border + ';background:' + p.surface + ';color:' + p.text + ';border-radius:7px;width:30px;height:30px;cursor:pointer;font-weight:700;">←</button>' +
        '</div>' +
        '<div style="font-size:12px;color:' + p.muted + ';">المنجز: <strong style="color:' + p.text + ';">' + prepared + ' / ' + total + '</strong> (<span dir="ltr">' + pct + '%</span>)</div>' +
        '<div style="display:flex;gap:6px;flex-wrap:wrap;">' +
          '<button data-action="select-unprepared" type="button" style="border:1px solid ' + p.border + ';background:' + p.surface + ';color:' + p.text + ';border-radius:7px;padding:6px 10px;font-size:11.5px;font-weight:700;cursor:pointer;">تحديد غير المحضّرة</button>' +
          '<button data-action="batch-run" type="button" style="background:' + (selected.size ? p.brand : p.border) + ';color:#fff;border:none;border-radius:7px;padding:6px 12px;font-size:11.5px;font-weight:700;cursor:pointer;">تحضير المحدد (' + selected.size + ')</button>' +
          '<button data-action="sync-schedule" type="button" style="border:1px solid ' + p.brand + ';background:' + p.surfaceSoft + ';color:' + p.brandDark + ';border-radius:7px;padding:6px 10px;font-size:11.5px;font-weight:700;cursor:pointer;">تحديث الجدول</button>' +
        '</div>' +
      '</div>' +
      quickWeeksBar +
      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:10px;margin-top:12px;">' + colsHtml + '</div>';
  }

  function renderTemplatesTab(bodyEl) {
    const p = palette();
    const list = getTemplates();
    const rows = list.map(t =>
      '<div style="background:' + p.surface + ';border:1px solid ' + p.borderSoft + ';border-radius:10px;padding:12px;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">' +
        '<div>' +
          '<div style="font-weight:700;font-size:13.5px;color:' + p.text + ';">' + escHtml(t.name) + '</div>' +
          '<div style="font-size:11.5px;color:' + p.muted + ';">' + escHtml(t.subjectName || 'عام') + ' · ' + escHtml(formatAddonsText(t.selectedAddons, t.addonMode)) + (t.lessonHint ? ' · ' + escHtml(t.lessonHint) : '') + '</div>' +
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
    const activeAddons = sanitizeAddonList(c.selectedAddons, c.defaultAddon);
    const curDays = Math.max(1, Number(c.assignmentDaysAhead) || 3);
    const inpCss = 'width:100%;padding:7px 10px;border:1px solid ' + p.border + ';border-radius:8px;background:' + p.surface + ';color:' + p.text + ';font-size:12.5px;box-sizing:border-box;';
    const addonCheckBoxes = ADDON_ORDER.map(k =>
      '<label style="display:flex;align-items:center;gap:6px;cursor:pointer;padding:6px 10px;border:1px solid ' + (activeAddons.includes(k) ? p.brand : p.border) + ';border-radius:8px;background:' + (activeAddons.includes(k) ? p.surfaceSoft : p.bg) + ';font-size:12px;font-weight:700;color:' + p.text + ';">' +
        '<input id="td-cfg-addon-' + k + '" type="checkbox" ' + (activeAddons.includes(k) ? 'checked' : '') + ' style="accent-color:' + p.brand + ';" /> ' + escHtml(ADDON_LABEL[k] || k) +
      '</label>'
    ).join('');
    const dayOpts = [3, 4, 5, 6, 7].map(d => '<option value="' + d + '" ' + (curDays === d ? 'selected' : '') + '>' + d + ' أيام</option>').join('') +
      (![3, 4, 5, 6, 7].includes(curDays) ? '<option value="' + curDays + '" selected>' + curDays + ' أيام (مخصص)</option>' : '');

    bodyEl.innerHTML =
      '<div style="margin-bottom:12px;">' +
        '<div style="font-size:12px;font-weight:700;color:' + p.text + ';margin-bottom:6px;">المرفقات الاختيارية مع الدرس (اختر ما تريد — والإثراء الفارغ يُتخطى تلقائياً)</div>' +
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(100px,1fr));gap:7px;">' + addonCheckBoxes + '</div>' +
      '</div>' +
      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px;">' +
        '<div><label style="display:block;font-size:12px;font-weight:700;color:' + p.text + ';margin-bottom:4px;">مدة الواجب / التسليم</label>' +
          '<select id="td-cfg-days" style="' + inpCss + '">' + dayOpts + '</select></div>' +
        '<div><label style="display:block;font-size:12px;font-weight:700;color:' + p.text + ';margin-bottom:4px;">طريقة اختيار الدرس</label>' +
          '<select id="td-cfg-lessonmode" style="' + inpCss + '">' +
            '<option value="smart" ' + ((c.lessonMode || 'smart') === 'smart' ? 'selected' : '') + '>ذكي تلقائي (بدون إدخال يدوي)</option>' +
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
        '<div><label style="display:block;font-size:12px;font-weight:700;color:' + p.text + ';margin-bottom:4px;">عدد الأهداف المحددة تلقائياً</label>' +
          '<select id="td-cfg-objn" style="' + inpCss + '">' +
            [[0, 'جميع الأهداف'], [1, 'هدف واحد'], [2, 'هدفان'], [3, '3 أهداف'], [5, '5 أهداف']].map(o => '<option value="' + o[0] + '" ' + (Number(c.objectivesCount || 0) === o[0] ? 'selected' : '') + '>' + o[1] + '</option>').join('') +
          '</select></div>' +
        '<div><label style="display:block;font-size:12px;font-weight:700;color:' + p.text + ';margin-bottom:4px;">سبب التأخر عند طلب مدرستي له</label>' +
          '<select id="td-cfg-late" style="' + inpCss + '">' +
            '<option value="ask" ' + ((c.lateReasonDefault || 'ask') === 'ask' ? 'selected' : '') + '>اسألني في كل مرة</option>' +
            Object.keys(LATE_REASONS).map(k => '<option value="' + k + '" ' + (c.lateReasonDefault === k ? 'selected' : '') + '>' + LATE_REASONS[k] + '</option>').join('') +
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
            '<td style="padding:7px;">' + escHtml(r.lessonName) + (r.matchReason ? '<div style="font-size:10.5px;color:' + p.brandDark + ';">' + escHtml(r.matchReason) + '</div>' : '') + '</td>' +
            '<td style="padding:7px;">' + escHtml(r.addonSummary || ADDON_LABEL[r.addonType] || r.addonType) + '</td>' +
          '</tr>'
        ).join('') +
      '</tbody></table></div>';
  }

  function renderDashboard() {
    const body = document.getElementById('td-body-pane');
    if (!body) return;
    const p = palette();
    if (activeTab === 'schedule') activeTab = 'settings';
    document.querySelectorAll('[data-tab]').forEach(btn => {
      const act = btn.getAttribute('data-tab') === activeTab;
      btn.style.background = act ? p.brand : 'transparent';
      btn.style.color = act ? '#fff' : p.muted;
    });
    if (activeTab === 'templates') renderTemplatesTab(body);
    else if (activeTab === 'log') renderLogTab(body);
    else renderSettingsTab(body);
    renderRunBanner();
  }

  function applyUiMode(mode) {
    const app = document.getElementById('td-app');
    const mini = document.getElementById('td-mini-card');
    const bar = document.getElementById('td-native-bar');
    const drawer = document.getElementById('td-full-wrap');
    if (!app || !mini || !bar || !drawer) return;
    const pos = getCfg().miniPosition === 'left' ? 'left:12px;right:auto;' : 'right:12px;left:auto;';
    const p = palette();

    if (mode === 'minimized') {
      bar.style.display = 'none';
      drawer.style.display = 'none';
      mini.style.display = 'flex';
      app.style.cssText = 'position:fixed;bottom:14px;' + pos + 'z-index:2147483647;border-radius:999px;background:' + p.navy + ';color:#fff;border:1.5px solid ' + p.brandLight + ';box-shadow:0 8px 22px rgba(15,23,42,0.34);font-family:Tajawal,Cairo,Segoe UI,sans-serif;direction:rtl;overflow:hidden;';
    } else if (mode === 'drawer' || mode === 'full') {
      mini.style.display = 'none';
      bar.style.display = 'none';
      drawer.style.display = 'flex';
      app.style.cssText = 'position:fixed;inset:4dvh 3vw;max-width:760px;margin:auto;z-index:2147483647;border-radius:16px;background:' + p.surface + ';border:1px solid ' + p.border + ';box-shadow:0 18px 48px rgba(15,23,42,0.3);font-family:Tajawal,Cairo,Segoe UI,sans-serif;direction:rtl;display:flex;flex-direction:column;overflow:hidden;';
    } else {
      // bar: شريط حالة أنيق أسفل الشاشة يرافق التصميم الخاص أعلى الجدول
      const hasTopStrip = !!(document.getElementById('td-top-strip') && document.getElementById('td-top-strip').style.display !== 'none');
      const busyNow = getState(K_PREP_BUSY) === '1';
      if (hasTopStrip && !busyNow) {
        // على صفحة الجدول الأصلي نكتفي بالشريط المدمج أعلى الجدول ليبقى الجدول مفتوحاً بالكامل
        mini.style.display = 'none';
        drawer.style.display = 'none';
        bar.style.display = 'none';
        app.style.cssText = 'display:none;';
        return;
      }
      mini.style.display = 'none';
      drawer.style.display = 'none';
      bar.style.display = 'block';
      app.style.cssText = 'position:fixed;bottom:12px;left:10px;right:10px;max-width:660px;margin:0 auto;z-index:2147483647;border-radius:14px;background:' + p.surface + ';border:1.5px solid ' + p.brand + ';box-shadow:0 12px 30px rgba(15,23,42,0.22);font-family:Tajawal,Cairo,Segoe UI,sans-serif;direction:rtl;overflow:hidden;';
    }
  }

  function buildUI() {
    if (!document.body || document.getElementById('td-app')) return;
    const p = palette();
    const lock = getState(K_MANUAL_LOCK);
    const initialMode = lock === 'minimized'
      ? 'minimized'
      : (isTimetablePageActive() || getState(K_PREP_BUSY) === '1' ? 'bar' : (lock === 'drawer' ? 'drawer' : 'minimized'));
    const app = document.createElement('div');
    app.id = 'td-app';
    app.innerHTML =
      // 1) الزر الصغير المصغر
      '<div id="td-mini-card" data-action="expand-app" title="فتح أداة التحضير" style="display:none;align-items:center;gap:6px;padding:8px 14px;cursor:pointer;white-space:nowrap;">' +
        '<span id="td-mini-label" style="font-weight:800;font-size:12.5px;">تحضير</span>' +
        '<button id="td-mini-stop" data-action="stop-run" type="button" style="display:none;background:#dc2626;color:#fff;border:none;border-radius:999px;padding:2px 8px;font-weight:700;font-size:11px;cursor:pointer;">إيقاف</button>' +
        '<span style="background:rgba(255,255,255,0.22);border-radius:999px;padding:2px 8px;font-weight:700;font-size:11px;">فتح</span>' +
      '</div>' +
      // 2) الشريط العائم المباشر فوق جدول مدرستي الأصلي (مثل تحضيري)
      '<div id="td-native-bar" style="display:none;padding:9px 11px;background:' + p.surface + ';color:' + p.text + ';">' +
        '<div id="td-bar-idle" style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">' +
          '<button id="td-bar-prepare-all" data-action="prepare-all" type="button" style="flex:1;min-width:170px;background:' + p.brand + ';color:#fff;border:none;border-radius:9px;padding:9px 14px;font-size:13px;font-weight:800;cursor:pointer;white-space:nowrap;">تحضير الكل مع إثراء وواجب</button>' +
          '<div style="display:flex;align-items:center;gap:6px;">' +
            '<button data-action="open-drawer" type="button" style="border:1px solid ' + p.border + ';background:' + p.bg + ';color:' + p.text + ';border-radius:8px;padding:8px 10px;font-size:12px;font-weight:700;cursor:pointer;white-space:nowrap;">الإعدادات</button>' +
            '<button data-action="minimize-app" type="button" aria-label="إغلاق وتصغير" style="border:1px solid ' + p.border + ';background:' + p.bg + ';color:' + p.text + ';border-radius:8px;padding:8px 10px;font-size:12px;font-weight:800;cursor:pointer;white-space:nowrap;">✕ إغلاق</button>' +
          '</div>' +
        '</div>' +
        '<div id="td-bar-busy" style="display:none;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">' +
          '<div style="flex:1;min-width:160px;">' +
            '<div id="td-bar-status" style="font-size:12.5px;font-weight:800;color:' + p.brandDark + ';margin-bottom:4px;">جاري التحضير…</div>' +
            '<div style="height:5px;width:100%;background:' + p.borderSoft + ';border-radius:99px;overflow:hidden;"><div id="td-bar-prog" style="height:100%;width:20%;background:' + p.brand + ';transition:width .25s ease;"></div></div>' +
          '</div>' +
          '<button data-action="stop-run" type="button" style="background:' + p.red + ';color:#fff;border:none;border-radius:8px;padding:7px 14px;font-size:12px;font-weight:800;cursor:pointer;white-space:nowrap;">إيقاف</button>' +
        '</div>' +
      '</div>' +
      // 3) نافذة الإعدادات والقوالب والسجل (تُفتح فقط عند الطلب)
      '<div id="td-full-wrap" style="display:none;flex-direction:column;width:100%;height:100%;background:' + p.surface + ';color:' + p.text + ';">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;padding:10px 14px;border-bottom:1px solid ' + p.borderSoft + ';background:' + p.surface + ';">' +
          '<div style="font-weight:800;font-size:14px;color:' + p.brandDark + ';white-space:nowrap;">أداة تحضير الدروس 9.0</div>' +
          '<div style="display:flex;gap:3px;background:' + p.bg + ';padding:3px;border-radius:9px;border:1px solid ' + p.borderSoft + ';">' +
            '<button data-tab="settings" type="button" style="border:none;border-radius:7px;padding:5px 10px;font-size:12px;font-weight:700;cursor:pointer;white-space:nowrap;">الإعدادات</button>' +
            '<button data-tab="templates" type="button" style="border:none;border-radius:7px;padding:5px 10px;font-size:12px;font-weight:700;cursor:pointer;white-space:nowrap;">القوالب</button>' +
            '<button data-tab="log" type="button" style="border:none;border-radius:7px;padding:5px 10px;font-size:12px;font-weight:700;cursor:pointer;white-space:nowrap;">السجل</button>' +
          '</div>' +
          '<button data-action="close-drawer" type="button" style="border:1px solid ' + p.border + ';background:' + p.bg + ';color:' + p.text + ';border-radius:8px;padding:6px 12px;font-size:12px;font-weight:800;cursor:pointer;white-space:nowrap;">✕ إغلاق</button>' +
        '</div>' +
        '<div id="td-run-banner" style="display:none;margin:10px 14px 0;border-radius:10px;padding:10px 12px;"></div>' +
        '<div id="td-body-pane" style="flex:1;overflow-y:auto;padding:14px;"></div>' +
      '</div>';
    document.body.appendChild(app);
    if (isTimetablePageActive() && initialMode !== 'minimized') injectNativeCellButtons();
    applyUiMode(initialMode);
    renderRunBanner();

    if (!window.__TD_ESC_BOUND__) {
      window.__TD_ESC_BOUND__ = true;
      document.addEventListener('keydown', (ev) => {
        if (ev.key === 'Escape') {
          const next = isTimetablePageActive() ? 'bar' : 'minimized';
          setState(K_MANUAL_LOCK, next);
          if (next === 'minimized') clearNativeThemeStyling();
          applyUiMode(next);
        }
      });
    }

    // مراقب ذكي لجدول مدرستي الأصلي: يعيد إضافة أزرار «تحضير» فوراً عند تغيير الأسبوع من المنصة
    if (!window.__TD_MUT_OBS__ && typeof MutationObserver !== 'undefined') {
      let mutTimer = null;
      const obs = new MutationObserver((mutations) => {
        if (isSchoolSelectionPage() || !isTimetablePageActive()) return;
        const external = mutations.some(m => !inApp(m.target));
        if (!external) return;
        clearTimeout(mutTimer);
        mutTimer = setTimeout(() => {
          if (getState(K_MANUAL_LOCK) !== 'minimized') {
            injectNativeCellButtons();
            if (getState(K_MANUAL_LOCK) !== 'drawer') applyUiMode('bar');
          }
          renderRunBanner();
        }, 450);
      });
      obs.observe(document.body, { childList: true, subtree: true });
      window.__TD_MUT_OBS__ = obs;
    }

    app.addEventListener('change', (e) => {
      const t = e.target;
      if (t.id === 'td-import-tpl' && t.files && t.files[0]) {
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
      if (act === 'expand-app') {
        if (!isTimetablePageActive() && !isLessonPrepPage()) {
          setState(K_MANUAL_LOCK, 'bar');
          showToast('جاري فتح جدولك المدرسي الأصلي…');
          goToSchedulePage();
          return;
        }
        setState(K_MANUAL_LOCK, 'bar');
        injectNativeCellButtons();
        applyUiMode('bar');
        renderRunBanner();
      }
      else if (act === 'go-schedule') {
        setState(K_MANUAL_LOCK, 'bar');
        showToast('جاري فتح جدولك المدرسي الأصلي…');
        goToSchedulePage();
      }
      else if (act === 'open-drawer') {
        setState(K_MANUAL_LOCK, 'drawer');
        if (activeTab === 'schedule') activeTab = 'settings';
        applyUiMode('drawer');
        renderDashboard();
      }
      else if (act === 'close-drawer') {
        const nextMode = isTimetablePageActive() ? 'bar' : 'minimized';
        setState(K_MANUAL_LOCK, nextMode);
        if (nextMode === 'bar') injectNativeCellButtons();
        applyUiMode(nextMode);
        renderRunBanner();
      }
      else if (act === 'minimize-app') {
        setState(K_MANUAL_LOCK, 'minimized');
        clearNativeThemeStyling();
        applyUiMode('minimized');
      }
      else if (act === 'stop-run') { abortRun('تم إيقاف الأتمتة', 'warn', true); renderRunBanner(); }
      else if (act === 'prepare-all') {
        if (!isTimetablePageActive()) {
          setState(K_MANUAL_LOCK, 'bar');
          goToSchedulePage();
          return;
        }
        injectNativeCellButtons();
        const cfgNow = getCfg();
        const datesNow = getWeekDatesMap(currentWeekOffset);
        const ids = liveSlots.filter(s => {
          if (s.lessonPrepared) return false;
          const cm = resolveCurriculumMatch(s, datesNow[s.dayName] || datesNow['الأحد'], cfgNow);
          return cm.reason !== 'holiday';
        }).map(s => s.id);
        if (!ids.length) { showToast('لا توجد حصص غير محضّرة في هذا الأسبوع', 'warn'); return; }
        startBackgroundBatch(ids, null);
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
        a.download = 'tahdeer-templates-v6.json';
        a.click();
      }
      else if (act === 'save-cfg') {
        const prev = getCfg();
        const nextAddons = ADDON_ORDER.filter(k => {
          const cb = document.getElementById('td-cfg-addon-' + k);
          return cb && cb.checked;
        });
        const daysEl = document.getElementById('td-cfg-days');
        const daysVal = Math.max(1, Math.min(30, Number(daysEl ? daysEl.value : prev.assignmentDaysAhead) || 3));
        const next = Object.assign({}, prev, {
          selectedAddons: nextAddons,
          defaultAddon: addonsToMode(nextAddons),
          assignmentDaysAhead: daysVal,
          lessonMode: document.getElementById('td-cfg-lessonmode').value,
          assignmentTitle: document.getElementById('td-cfg-title').value.trim() || prev.assignmentTitle,
          customEnrichmentUrl: document.getElementById('td-cfg-url').value.trim(),
          calendarRegion: document.getElementById('td-cfg-region').value,
          theme: document.getElementById('td-cfg-theme').value,
          objectivesCount: Number(document.getElementById('td-cfg-objn') ? document.getElementById('td-cfg-objn').value : (prev.objectivesCount || 0)),
          lateReasonDefault: (document.getElementById('td-cfg-late') ? document.getElementById('td-cfg-late').value : (prev.lateReasonDefault || 'ask')),
          miniPosition: document.getElementById('td-cfg-pos').value,
          previewBeforeSave: document.getElementById('td-cfg-preview').checked,
          autoSaveTemplate: document.getElementById('td-cfg-autosave').checked
        });
        saveCfg(next);
        showToast('تم حفظ الإعدادات');
        const old = document.getElementById('td-app');
        if (old) old.remove();
        buildUI();
        setState(K_MANUAL_LOCK, isTimetablePageActive() ? 'bar' : 'minimized');
        applyUiMode(isTimetablePageActive() ? 'bar' : 'minimized');
      }
      else if (act === 'reset-progress') { setState(K_HIST, null); setState(K_SMART_HIST, null); setState(K_WEEK_SYNC, null); showToast('تم تصفير السجل الذكي للدروس'); }
      else if (act === 'clear-log') { setState(K_LOG, '[]'); renderDashboard(); }
    });
  }

  // استجابة لأوامر نافذة إضافة كروم (Popup)
  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((msg) => {
      if (!msg || !msg.type) return;
      if (msg.type === 'TD_MINIMIZE') { setState(K_MANUAL_LOCK, 'minimized'); clearNativeThemeStyling(); applyUiMode('minimized'); return; }
      if (msg.type === 'TD_GO_SCHEDULE') {
        setState(K_MANUAL_LOCK, 'bar');
        if (!isTimetablePageActive() && !isLessonPrepPage()) { showToast('جاري فتح جدولك المدرسي الأصلي…'); goToSchedulePage(); return; }
        injectNativeCellButtons(); applyUiMode('bar'); renderRunBanner(); return;
      }
      if (msg.type === 'TD_PREPARE_ALL') {
        setState(K_MANUAL_LOCK, 'bar');
        if (!isTimetablePageActive()) { showToast('جاري فتح الجدول المدرسي…'); goToSchedulePage(); return; }
        injectNativeCellButtons(); applyUiMode('bar'); renderRunBanner();
        const btn = document.getElementById('td-bar-prepare-all');
        if (btn) btn.click();
        return;
      }
      if (msg.type === 'TD_OPEN_PANEL') {
        activeTab = (msg.tab && msg.tab !== 'schedule') ? msg.tab : 'settings';
        setState(K_TAB, activeTab);
        setState(K_MANUAL_LOCK, 'drawer');
        applyUiMode('drawer');
        renderDashboard();
        return;
      }
      if (msg.type === 'TD_SYNC') { injectNativeCellButtons(); applyUiMode(getState(K_MANUAL_LOCK) === 'drawer' ? 'drawer' : 'bar'); renderRunBanner(); }
    });
  }

  if (IS_BG_WORKER) {
    // وضع العامل الخفي داخل iframe: لا نُنشئ أي واجهة، فقط ننفذ الأتمتة بسرعة فائقة
    setState(K_BG_WORKER_PING, String(Date.now()));
    const workerTick = () => {
      try {
        setState(K_BG_WORKER_PING, String(Date.now()));
        if (getState(K_BG_STOP) === '1' || getState(K_PREP_BUSY) !== '1') return;
        handleLessonPrepFlow();
      } catch (e) {}
    };
    workerTick();
    setInterval(workerTick, 320);
    return;
  }

  window.addEventListener('message', (ev) => {
    try {
      const d = ev.data;
      if (!d || d.source !== 'td-bg-worker') return;
      renderProgressOverlay();
      if (d.type === 'complete') {
        removeBgIframe();
        injectNativeCellButtons();
      }
    } catch (e) {}
  });

  // ---------- مسجّل الطلبات المؤقت للجوال (منظّف تلقائياً من رموز الدخول والكوكيز) ----------
  const REC_IS_TOP = (() => { try { return window.top === window.self; } catch (e) { return true; } })();
  const REC_SENSITIVE_RE = /token|password|passwd|pwd|secret|cookie|auth|session|jwt|csrf|xsrf|antiforgery|apikey|api_key|captcha|otp|pin|verification/i;
  const REC_SKIP_URL_RE = /\.(?:js|css|png|jpe?g|gif|svg|webp|ico|woff2?|ttf|eot|map)(?:$|\?)|vstedu\.azureedge\.net|\/animated\/|GetTotalUnreadMessage|GetUserAlerts|RemoveCookie|google-analytics|googletagmanager|clarity\.ms|hotjar|fonts\.googleapis|signalr|\/poll|heartbeat|keepalive/i;
  const REC_MAX_ITEMS = 80;
  let recPageLogged = false;

  function getRecLog() {
    try {
      const raw = localStorage.getItem(K_REC_LOG);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (e) { return []; }
  }
  function saveRecLog(arr) {
    try {
      localStorage.setItem(K_REC_LOG, JSON.stringify(arr.slice(-REC_MAX_ITEMS)));
    } catch (e) {}
  }
  function pushRecEntry(entry) {
    if (getState(K_REC_ON) !== '1') return;
    try {
      const list = getRecLog();
      list.push(Object.assign({ ts: Date.now() }, entry));
      saveRecLog(list);
      if (REC_IS_TOP) renderRecPill();
    } catch (e) {}
  }
  function sanitizeRecUrl(raw) {
    try {
      const u = new URL(String(raw || ''), location.href);
      Array.from(u.searchParams.keys()).forEach(k => {
        if (REC_SENSITIVE_RE.test(k)) u.searchParams.set(k, '[REDACTED]');
      });
      if (u.origin === location.origin || /madrasati\.sa$/i.test(u.hostname)) {
        return u.pathname + u.search;
      }
      return u.origin + u.pathname;
    } catch (e) {
      return String(raw || '').slice(0, 180);
    }
  }
  function trimRecVal(v, maxLen) {
    const s = String(v || '');
    const lim = maxLen || 140;
    return s.length > lim ? (s.slice(0, 48) + '…(len=' + s.length + ')') : s;
  }
  function sanitizeRecObj(obj, depth) {
    if (depth > 3 || obj === null || obj === undefined) return obj;
    if (typeof obj === 'string') return trimRecVal(obj, 160);
    if (typeof obj !== 'object') return obj;
    if (Array.isArray(obj)) return obj.slice(0, 8).map(v => sanitizeRecObj(v, depth + 1));
    const out = {};
    const keys = Object.keys(obj).slice(0, 45);
    for (const k of keys) {
      out[k] = REC_SENSITIVE_RE.test(k) ? '[REDACTED]' : sanitizeRecObj(obj[k], depth + 1);
    }
    return out;
  }
  function sanitizeRecBody(body) {
    if (body === null || body === undefined || body === '') return undefined;
    try {
      if (typeof FormData !== 'undefined' && body instanceof FormData) {
        const out = {}; let n = 0;
        body.forEach((v, k) => {
          if (n++ >= 120) return;
          const val = typeof v === 'string' ? trimRecVal(v, 140) : '[FILE:' + (v && v.name ? v.name : 'bin') + ']';
          if (REC_SENSITIVE_RE.test(k)) out[k] = '[REDACTED]';
          else if (out[k] !== undefined) out[k] = Array.isArray(out[k]) ? out[k].concat([val]).slice(0, 10) : [out[k], val];
          else out[k] = val;
        });
        return out;
      }
      if (typeof URLSearchParams !== 'undefined' && body instanceof URLSearchParams) {
        const out = {}; let n = 0;
        body.forEach((v, k) => {
          if (n++ >= 120) return;
          out[k] = REC_SENSITIVE_RE.test(k) ? '[REDACTED]' : trimRecVal(v, 140);
        });
        return out;
      }
      if (typeof body === 'string') {
        const trimmed = body.trim();
        if (!trimmed) return undefined;
        if (trimmed[0] === '{' || trimmed[0] === '[') {
          try { return sanitizeRecObj(JSON.parse(trimmed), 0); } catch (e) {}
        }
        if (trimmed.includes('=')) {
          const sp = new URLSearchParams(trimmed);
          const out = {}; let n = 0;
          sp.forEach((v, k) => {
            if (n++ >= 120) return;
            const val = trimRecVal(v, 140);
            if (REC_SENSITIVE_RE.test(k)) out[k] = '[REDACTED]';
            else if (out[k] !== undefined) out[k] = Array.isArray(out[k]) ? out[k].concat([val]).slice(0, 10) : [out[k], val];
            else out[k] = val;
          });
          if (n > 0) return out;
        }
        return trimRecVal(trimmed, 260);
      }
      if (typeof body === 'object') return sanitizeRecObj(body, 0);
    } catch (e) {}
    return undefined;
  }
  function summarizeHtmlSnippet(html, urlHint) {
    const doc = new DOMParser().parseFromString(String(html || ''), 'text/html');
    const forms = Array.from(doc.querySelectorAll('form')).slice(0, 3).map(f => ({
      action: sanitizeRecUrl(f.getAttribute('action') || ''),
      method: (f.getAttribute('method') || 'GET').toUpperCase(),
      fields: Array.from(f.querySelectorAll('input[name],select[name],textarea[name]')).map(x => x.getAttribute('name')).filter(Boolean).slice(0, 35)
    }));
    const flags = [];
    const b = nrm(doc.body ? (doc.body.textContent || '') : '');
    if (b.includes('المسارالتعليمي')) flags.push('step1');
    if (b.includes('استراتيجياتالتدريس') || b.includes('حفظوانهاء')) flags.push('step2');
    if (b.includes('بنكالواجبات')) flags.push('hw_bank');
    if (b.includes('بنكالاثراءات')) flags.push('enr_bank');
    const out = { htmlLen: String(html || '').length, flags, forms };
    const u = String(urlHint || '');
    if (/GetLessonComponants|MlutiLessonPlan/i.test(u) || flags.includes('step2')) {
      const fMap = {};
      Array.from(doc.querySelectorAll('input[name],select[name],textarea[name]')).forEach(x => {
        const n = x.getAttribute('name');
        if (!n) return;
        const t = x.tagName === 'SELECT' ? 'select' : (x.type || x.tagName.toLowerCase());
        fMap[n] = fMap[n] ? (fMap[n] + 1) : 1;
        if (!out.fieldTypes) out.fieldTypes = {};
        if (!out.fieldTypes[n] && Object.keys(out.fieldTypes).length < 40) out.fieldTypes[n] = t;
      });
      out.fieldCounts = fMap;
    }
    if (/GetTeacherSchedule/i.test(u)) {
      const card = doc.querySelector('.schedule-card, a[onclick], button[onclick], [data-bs-toggle], [data-url]');
      if (card) {
        const sample = (card.outerHTML || '').replace(/\s+/g, ' ').slice(0, 480);
        out.cardSample = sample;
      }
      const ocList = Array.from(doc.querySelectorAll('[onclick]')).slice(0, 4).map(el => (el.getAttribute('onclick') || '').slice(0, 140));
      if (ocList.length) out.onclickSamples = ocList;
    }
    if (/GetAssignmentsList/i.test(u)) {
      const btns = Array.from(doc.querySelectorAll('a[onclick],button[onclick],[data-id],[data-assignmentid]')).slice(0, 4)
        .map(el => ((el.textContent || '').trim().slice(0, 20) + '|' + (el.getAttribute('onclick') || el.getAttribute('data-id') || '').slice(0, 120)));
      if (btns.length) out.pickBtns = btns;
    }
    return JSON.stringify(out);
  }
  function summarizeRecResp(text, ct, urlHint) {
    if (!text) return undefined;
    try {
      const s = String(text);
      const isJson = /json/i.test(ct || '') || /^\s*[{\[]/.test(s);
      if (isJson) {
        try {
          const parsed = JSON.parse(s);
          if (parsed && typeof parsed.html === 'string' && /GetTeacherSchedule|GetAssignmentsList|AddAssignment/i.test(String(urlHint || ''))) {
            return JSON.stringify({ success: parsed.success, totalPages: parsed.totalPages, pagingInfo: parsed.pagingInfo, htmlInfo: JSON.parse(summarizeHtmlSnippet(parsed.html, urlHint)) });
          }
          const clean = sanitizeRecObj(parsed, 0);
          const j = JSON.stringify(clean);
          return j.length > 580 ? j.slice(0, 580) + '…' : j;
        } catch (e) {}
      }
      if (/html/i.test(ct || '') || /<form|<html|<div/i.test(s.slice(0, 400))) {
        return summarizeHtmlSnippet(s, urlHint);
      }
      return s.replace(/\s+/g, ' ').trim().slice(0, 220);
    } catch (e) { return undefined; }
  }
  function recordPageSnapshotOnce() {
    if (recPageLogged || getState(K_REC_ON) !== '1') return;
    recPageLogged = true;
    try {
      const forms = Array.from(document.querySelectorAll('form')).filter(f => !inApp(f)).slice(0, 4).map(f => ({
        action: sanitizeRecUrl(f.getAttribute('action') || location.href),
        method: (f.getAttribute('method') || 'GET').toUpperCase(),
        fields: Array.from(f.querySelectorAll('input[name],select[name],textarea[name]')).map(x => ({
          n: x.getAttribute('name'),
          t: (x.tagName === 'SELECT' ? 'select:' + (x.options ? x.options.length : 0) : (x.type || x.tagName.toLowerCase()))
        })).filter(x => x.n).slice(0, 30)
      }));
      const urlSet = new Set();
      Array.from(document.querySelectorAll('script:not([src])')).forEach(sc => {
        const code = sc.textContent || '';
        const matches = code.match(/\/(?:SchoolSchedule|Teacher|Lesson|MultiLesson|ManageLecture|Unit|Subject|Enrichment|Assignment|Homework|Exam|Activity|Curriculum)[A-Za-z0-9_\/-]*/gi) || [];
        matches.forEach(m => { if (urlSet.size < 25 && m.length < 110) urlSet.add(m); });
      });
      Array.from(document.querySelectorAll('[data-url],[data-href]')).forEach(el => {
        const v = el.getAttribute('data-url') || el.getAttribute('data-href') || '';
        if (v && urlSet.size < 30) urlSet.add(sanitizeRecUrl(v));
      });
      pushRecEntry({
        t: 'page',
        frame: REC_IS_TOP ? 'top' : 'iframe',
        u: sanitizeRecUrl(location.href),
        forms,
        hints: Array.from(urlSet).slice(0, 25)
      });
    } catch (e) {}
  }
  function logFormSubmission(form, srcTag) {
    if (!form || form.tagName !== 'FORM' || inApp(form)) return;
    try {
      const fd = new FormData(form);
      pushRecEntry({
        t: srcTag || 'form',
        m: String(form.getAttribute('method') || 'GET').toUpperCase(),
        u: sanitizeRecUrl(form.getAttribute('action') || location.href),
        req: sanitizeRecBody(fd)
      });
    } catch (e) {}
  }
  function installReqInterceptors() {
    if (IS_BG_WORKER || window.__TD_REC_INSTALLED__) return;
    window.__TD_REC_INSTALLED__ = true;
    try {
      const origFetch = window.fetch;
      if (typeof origFetch === 'function') {
        window.fetch = function(input, init) {
          const on = getState(K_REC_ON) === '1';
          const rawUrl = typeof input === 'string' ? input : (input && input.url) || '';
          const shouldLog = on && rawUrl && !REC_SKIP_URL_RE.test(rawUrl);
          const method = ((init && init.method) || (input && input.method) || 'GET').toUpperCase();
          const reqBody = shouldLog ? sanitizeRecBody(init && init.body) : undefined;
          const p = origFetch.apply(this, arguments);
          if (shouldLog) {
            p.then(resp => {
              try {
                const ct = (resp.headers && resp.headers.get('content-type')) || '';
                const entry = { t: 'fetch', m: method, u: sanitizeRecUrl(rawUrl), st: resp.status, ct: ct.split(';')[0] };
                if (reqBody !== undefined) entry.req = reqBody;
                if (/json|text|html/i.test(ct) && resp.clone) {
                  resp.clone().text().then(tx => {
                    const sm = summarizeRecResp(tx, ct, rawUrl);
                    if (sm) entry.res = sm;
                    pushRecEntry(entry);
                  }).catch(() => pushRecEntry(entry));
                } else {
                  pushRecEntry(entry);
                }
              } catch (e) {}
            }).catch(() => {
              const entry = { t: 'fetch', m: method, u: sanitizeRecUrl(rawUrl), st: 0 };
              if (reqBody !== undefined) entry.req = reqBody;
              pushRecEntry(entry);
            });
          }
          return p;
        };
      }
    } catch (e) {}

    try {
      const origOpen = XMLHttpRequest.prototype.open;
      const origSend = XMLHttpRequest.prototype.send;
      XMLHttpRequest.prototype.open = function(method, url) {
        try { this.__tdRecMeta = { m: String(method || 'GET').toUpperCase(), u: String(url || '') }; } catch (e) {}
        return origOpen.apply(this, arguments);
      };
      XMLHttpRequest.prototype.send = function(body) {
        try {
          const meta = this.__tdRecMeta;
          if (getState(K_REC_ON) === '1' && meta && meta.u && !REC_SKIP_URL_RE.test(meta.u)) {
            const reqBody = sanitizeRecBody(body);
            this.addEventListener('loadend', () => {
              try {
                const ct = this.getResponseHeader('content-type') || '';
                const entry = { t: 'xhr', m: meta.m, u: sanitizeRecUrl(meta.u), st: this.status, ct: ct.split(';')[0] };
                if (reqBody !== undefined) entry.req = reqBody;
                const tx = (this.responseType === '' || this.responseType === 'text') ? this.responseText : '';
                if (tx && /json|text|html/i.test(ct)) {
                  const sm = summarizeRecResp(tx, ct, meta.u);
                  if (sm) entry.res = sm;
                }
                pushRecEntry(entry);
              } catch (e) {}
            }, { once: true });
          }
        } catch (e) {}
        return origSend.apply(this, arguments);
      };
    } catch (e) {}

    try {
      document.addEventListener('submit', (ev) => {
        if (getState(K_REC_ON) !== '1') return;
        logFormSubmission(ev.target, 'form_ev');
      }, true);
    } catch (e) {}

    try {
      const origSubmit = HTMLFormElement.prototype.submit;
      if (typeof origSubmit === 'function') {
        HTMLFormElement.prototype.submit = function() {
          try { if (getState(K_REC_ON) === '1') logFormSubmission(this, 'form_js'); } catch (e) {}
          return origSubmit.apply(this, arguments);
        };
      }
    } catch (e) {}
  }
  function buildRecReportText() {
    const list = getRecLog();
    return JSON.stringify({ v: '9.0', host: location.hostname, count: list.length, items: list }, null, 1);
  }
  function startReqRecorder() {
    saveRecLog([]);
    recPageLogged = false;
    setState(K_REC_ON, '1');
    setState(K_REC_SHOW, '1');
    recordPageSnapshotOnce();
    renderRecPill();
    showToast('بدأ تسجيل الطلبات — حضّر حصة واحدة بيدك ثم اضغط «إيقاف ونسخ»');
  }
  function clearReqRecorder() {
    setState(K_REC_ON, null);
    setState(K_REC_SHOW, null);
    saveRecLog([]);
    recPageLogged = false;
    const m = document.getElementById('td-rec-modal');
    if (m) m.remove();
    const pill = document.getElementById('td-rec-pill');
    if (pill) pill.remove();
    showToast('تم مسح تسجيل الطلبات');
  }
  function openRecCopyModal() {
    const text = buildRecReportText();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => showToast('تم نسخ تقرير الطلبات (' + getRecLog().length + ') — الصقه في المحادثة')).catch(() => {});
    }
    const old = document.getElementById('td-rec-modal');
    if (old) old.remove();
    const p = palette();
    const wrap = document.createElement('div');
    wrap.id = 'td-rec-modal';
    wrap.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:rgba(15,23,42,0.72);display:flex;align-items:center;justify-content:center;padding:12px;direction:rtl;font-family:Tajawal,Cairo,Segoe UI,sans-serif;';
    wrap.innerHTML =
      '<div style="width:100%;max-width:520px;max-height:86dvh;background:' + p.surface + ';color:' + p.text + ';border-radius:14px;border:1px solid ' + p.border + ';display:flex;flex-direction:column;overflow:hidden;box-shadow:0 20px 50px rgba(0,0,0,0.4);">' +
        '<div style="padding:12px 14px;background:' + p.navy + ';color:#fff;display:flex;justify-content:space-between;align-items:center;">' +
          '<div style="font-weight:800;font-size:14px;">تقرير الطلبات المسجّلة (' + getRecLog().length + ')</div>' +
          '<button data-rm="close" type="button" style="background:rgba(255,255,255,0.16);color:#fff;border:none;border-radius:7px;padding:4px 10px;font-weight:800;cursor:pointer;">✕</button>' +
        '</div>' +
        '<div style="padding:8px 12px;font-size:11.5px;color:' + p.muted + ';background:' + p.surfaceSoft + ';border-bottom:1px solid ' + p.borderSoft + ';">تم تنظيف رموز الأمان وكلمات المرور تلقائياً. اضغط «نسخ» ثم الصقه هنا في المحادثة.</div>' +
        '<textarea id="td-rec-text" readonly dir="ltr" style="width:100%;flex:1;min-height:240px;padding:10px;font-size:11px;font-family:monospace;border:0;outline:none;background:' + p.bg + ';color:' + p.text + ';box-sizing:border-box;resize:none;"></textarea>' +
        '<div style="padding:10px 12px;border-top:1px solid ' + p.borderSoft + ';display:flex;gap:8px;">' +
          '<button data-rm="copy" type="button" style="flex:1;background:' + p.brand + ';color:#fff;border:none;border-radius:9px;padding:9px;font-weight:800;font-size:13px;cursor:pointer;">نسخ الكل</button>' +
          '<button data-rm="clear" type="button" style="border:1px solid ' + p.red + ';background:' + p.surface + ';color:' + p.red + ';border-radius:9px;padding:9px 12px;font-weight:800;font-size:12px;cursor:pointer;">مسح</button>' +
          '<button data-rm="close" type="button" style="border:1px solid ' + p.border + ';background:' + p.bg + ';color:' + p.text + ';border-radius:9px;padding:9px 12px;font-weight:700;font-size:12px;cursor:pointer;">إغلاق</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(wrap);
    const ta = wrap.querySelector('#td-rec-text');
    if (ta) ta.value = text;
    wrap.addEventListener('click', (e) => {
      if (e.target === wrap) { wrap.remove(); return; }
      const b = e.target.closest('[data-rm]');
      if (!b) return;
      const act = b.getAttribute('data-rm');
      if (act === 'close') wrap.remove();
      else if (act === 'clear') clearReqRecorder();
      else if (act === 'copy') {
        if (ta) { ta.focus(); ta.select(); try { ta.setSelectionRange(0, ta.value.length); } catch (err) {} }
        const okFallback = () => { try { return document.execCommand('copy'); } catch (err) { return false; } };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(() => showToast('تم النسخ بنجاح')).catch(() => {
            showToast(okFallback() ? 'تم النسخ بنجاح' : 'حدّد النص داخل المربع وانسخه يدوياً', 'warn');
          });
        } else {
          showToast(okFallback() ? 'تم النسخ بنجاح' : 'حدّد النص داخل المربع وانسخه يدوياً', 'warn');
        }
      }
    });
  }
  function renderRecPill() {
    if (!REC_IS_TOP || IS_BG_WORKER || !document.body) return;
    const on = getState(K_REC_ON) === '1';
    const show = getState(K_REC_SHOW) === '1';
    const count = getRecLog().length;
    const old = document.getElementById('td-rec-pill');
    if (!on && !(show && count > 0)) {
      if (old) old.remove();
      return;
    }
    const p = palette();
    let pill = old;
    if (!pill) {
      pill = document.createElement('div');
      pill.id = 'td-rec-pill';
      pill.style.cssText = 'position:fixed;top:10px;left:10px;right:10px;max-width:440px;margin:0 auto;z-index:2147483647;border-radius:12px;padding:7px 10px;display:flex;align-items:center;justify-content:space-between;gap:6px;direction:rtl;font-family:Tajawal,Cairo,Segoe UI,sans-serif;box-shadow:0 10px 28px rgba(15,23,42,0.34);';
      pill.addEventListener('click', (e) => {
        const b = e.target.closest('[data-rp]');
        if (!b) return;
        const act = b.getAttribute('data-rp');
        if (act === 'stop-copy') {
          setState(K_REC_ON, null);
          setState(K_REC_SHOW, '1');
          renderRecPill();
          openRecCopyModal();
        } else if (act === 'copy') {
          openRecCopyModal();
        } else if (act === 'resume') {
          setState(K_REC_ON, '1');
          renderRecPill();
        } else if (act === 'clear') {
          clearReqRecorder();
        }
      });
      document.body.appendChild(pill);
    }
    const sig = (on ? '1' : '0') + ':' + count;
    if (pill.getAttribute('data-sig') === sig) return;
    pill.setAttribute('data-sig', sig);
    pill.style.background = on ? '#7f1d1d' : p.navy;
    pill.style.border = '1.5px solid ' + (on ? '#f87171' : p.brandLight);
    pill.style.color = '#fff';
    pill.innerHTML = on
      ? '<span style="font-size:12px;font-weight:800;white-space:nowrap;">● يسجّل (' + count + ')</span>' +
        '<div style="display:flex;gap:5px;">' +
          '<button data-rp="stop-copy" type="button" style="background:#fff;color:#7f1d1d;border:none;border-radius:7px;padding:5px 9px;font-size:11.5px;font-weight:800;cursor:pointer;">إيقاف ونسخ</button>' +
          '<button data-rp="clear" type="button" style="background:rgba(255,255,255,0.18);color:#fff;border:none;border-radius:7px;padding:5px 8px;font-size:11px;font-weight:700;cursor:pointer;">مسح</button>' +
        '</div>'
      : '<span style="font-size:12px;font-weight:800;white-space:nowrap;">المسجّل: ' + count + '</span>' +
        '<div style="display:flex;gap:5px;">' +
          '<button data-rp="copy" type="button" style="background:' + p.brand + ';color:#fff;border:none;border-radius:7px;padding:5px 9px;font-size:11.5px;font-weight:800;cursor:pointer;">عرض ونسخ</button>' +
          '<button data-rp="resume" type="button" style="background:rgba(255,255,255,0.18);color:#fff;border:none;border-radius:7px;padding:5px 8px;font-size:11px;font-weight:700;cursor:pointer;">استكمال</button>' +
          '<button data-rp="clear" type="button" style="background:rgba(255,255,255,0.12);color:#fff;border:none;border-radius:7px;padding:5px 8px;font-size:11px;font-weight:700;cursor:pointer;">مسح</button>' +
        '</div>';
  }

  installReqInterceptors();
  buildUI();
  renderProgressOverlay();
  renderAttPanel();
  recordPageSnapshotOnce();
  renderRecPill();
  setInterval(() => {
    try {
      buildUI();
      recordPageSnapshotOnce();
      renderRecPill();
      if (isSchoolSelectionPage()) {
        const strip = document.getElementById('td-top-strip');
        if (strip) strip.style.display = 'none';
        return;
      }
      const bgState = getBgState();
      if (bgState) {
        renderProgressOverlay();
        if (bgState.active && bgState.mode === 'turbo') return;
        if (bgState.active && bgState.mode === 'iframe') {
          const lastPing = Number(getState(K_BG_WORKER_PING) || bgState.startedAt || 0);
          if (Date.now() - lastPing > 20000 && document.getElementById('td-bg-runner')) {
            const pendingItem = (bgState.items || []).find(x => x.status === 'running' || x.status === 'pending');
            removeBgIframe();
            bgState.mode = 'masked';
            saveBgState(bgState);
            renderProgressOverlay();
            if (pendingItem) {
              startSlotPreparation(pendingItem.slotId, pendingItem.templateId || null);
            }
          }
          return;
        }
      }
      const busy = getState(K_PREP_BUSY) === '1';
      if (isTimetablePageActive() && !busy) {
        if (!didAutoSyncWeekOnce) {
          didAutoSyncWeekOnce = true;
          if (getState(K_MANUAL_LOCK) !== 'minimized') {
            injectNativeCellButtons();
            if (getState(K_MANUAL_LOCK) !== 'drawer') applyUiMode('bar');
          }
        }
        const pendingRaw = getState(K_PENDING_SLOT);
        if (pendingRaw) {
          const pending = safeParse(pendingRaw, null);
          if (!pending || !pending.slotId) {
            setState(K_PENDING_SLOT, null);
            return;
          }
          if (pending.readyAfter && Date.now() < pending.readyAfter) return;
          const scanned = scanScheduleTables();
          if (!scanned.entries.length) {
            const tries = (pending.tries || 0) + 1;
            if (tries < 14) {
              pending.tries = tries;
              pending.readyAfter = Date.now() + 550;
              setState(K_PENDING_SLOT, JSON.stringify(pending));
              return;
            }
            setState(K_PENDING_SLOT, null);
            if (isBgRunning()) advanceQueueAfterSlotMiss(pending, 'لم يظهر الجدول في الوقت المحدد');
            return;
          }
          scrapeSchedule();
          const res = startSlotPreparation(pending.slotId, pending.templateId, null, {
            keepQueueOnMiss: true,
            fallbackMeta: pending
          });
          if (res === 'retry') {
            const tries = (pending.tries || 0) + 1;
            if (tries < 14) {
              pending.tries = tries;
              pending.readyAfter = Date.now() + 600;
              setState(K_PENDING_SLOT, JSON.stringify(pending));
              return;
            }
            setState(K_PENDING_SLOT, null);
            if (isBgRunning()) advanceQueueAfterSlotMiss(pending, 'لم أجد بطاقة الحصة في الجدول');
            return;
          }
          setState(K_PENDING_SLOT, null);
          if (res === false && isBgRunning()) {
            advanceQueueAfterSlotMiss(pending, 'تعذّر بدء الحصة');
          }
          return;
        }
        if (getQueue().length > 0 && scanScheduleTables().entries.length > 0) {
          const q = getQueue();
          const nextItem = q.shift();
          saveQueue(q);
          scheduleNextQueueItem(nextItem, 0);
          return;
        }
      }
      if (!busy && !isTimetablePageActive() && !isLessonPrepPage() && (getQueue().length > 0 || getState(K_PENDING_SLOT))) {
        goToSchedulePage();
        return;
      }
      renderRunBanner();
      if (!busy) attendanceTick();
      handleLessonPrepFlow();
    } catch (e) {}
  }, 450);
})();
