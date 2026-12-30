// ==UserScript==
// @name         التحضير الذكي (تجريبي)
// @namespace    https://tahdeer-ai.com/dev
// @version      18.1
// @description  تحضير الدروس والطلاب في منصة مدرستي: تحضير دفعي، تعديل وحذف الدرس، وتنبيهات الحصص.
// @author       التحضير الذكي
// @match        https://tahdeer-ai.com/
// @match        https://tahdeer-ai.com/install*
// @match        https://*.madrasati.sa/*
// @match        https://madrasati.sa/*
// @match        https://qbank.ien.edu.sa/*
// @homepageURL  https://tahdeer-ai.com/
// @updateURL    https://althagafi993.github.io/tahdeerAi/tahdeer-ai-dev.user.js
// @downloadURL  https://althagafi993.github.io/tahdeerAi/tahdeer-ai-dev.user.js
// @run-at       document-start
// @allFrames    true
// @grant        none
// ==/UserScript==

(function () {
  'use strict';
  if (window.__TD_5_0_LOADED__) return;
  window.__TD_5_0_LOADED__ = true;

  // صفحة التثبيت: نُعلمها أن الأداة تعمل، ولا شيء غير ذلك
  if (location.hostname === 'tahdeer-ai.com' && /^\/(install(\.html)?)?$/.test(location.pathname)) { document.documentElement.setAttribute('data-td-installed', '18.1'); return; }

  // ---------- جسر بنك أسئلة «عين»: يعمل داخل إطاره الخفي، ويقرأ فقط ----------
  if (location.hostname === 'qbank.ien.edu.sa') {
    const fromMadrasati = (o) => /^https:\/\/([a-z0-9-]+\.)*madrasati\.sa$/.test(o);
    if (window.top !== window.self) {
      // انقطاع عابر أو جلسة لم تجهز: نعيد الطلب ثلاث مرات
      const rf = async (u, o) => {
        for (let n = 1; ; n++) {
          try { const r = await fetch(u, o); if (r.ok || n >= 3) return r; }
          catch (err) { if (n >= 3) throw err; }
          await new Promise(res => setTimeout(res, 900 * n));
        }
      };
      window.addEventListener('message', async (e) => {
        const m = e.data;
        if (e.source !== window.parent || !fromMadrasati(e.origin) || !m || m.td !== 'qb') return;
        if (m.cmd === 'ping') return e.source.postMessage({ td: 'qb', cmd: 'ready' }, e.origin);
        if (m.cmd === 'detail') {
          try {
            const details = [], ids = m.ids.map(Number);
            let lastErr = null;
            for (let i = 0; i < ids.length; i += 3) {
              const part = await Promise.allSettled(ids.slice(i, i + 3).map(async id => {
                const r = await rf('/api/Questions/' + id, { credentials: 'include', headers: { 'Accept': 'application/json' } });
                if (!r.ok) throw new Error('رمز ' + r.status);
                const q = await r.json();
                return { id, title: q.title, type: q.questionTypeCode, keep: q.keepAnswersOrder, image: q.imagePath, hint: q.hintTrue || q.hint,
                  answers: (q.questionAnswers || []).map(a => ({ id: a.id, title: a.title, ok: a.isTrue, match: a.trueAnsId, isLeft: a.isLeft, image: a.imagePath })) };
              }));
              part.forEach(x => { if (x.status === 'fulfilled') details.push(x.value); else lastErr = x.reason; });
            }
            if (!details.length && lastErr) throw lastErr;
            e.source.postMessage({ td: 'qb', cmd: 'details', req: m.req, details }, e.origin);
          } catch (err) { e.source.postMessage({ td: 'qb', cmd: 'details', req: m.req, error: String(err.message || err) }, e.origin); }
          return;
        }
        if (m.cmd !== 'get') return;
        try {
          const questions = [];
          for (const id of m.lessons) {
            const r = await rf('/api/Exam/GetQuestionsPaged', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' }, body: JSON.stringify({ top: 100, skip: 0, role: 4, lessonId: Number(id), judgeStatus: -1 }) });
            if (!r.ok) throw new Error('رمز ' + r.status);
            ((await r.json()).questions || []).forEach(q => questions.push({ id: q.id, code: q.code, title: q.title, type: q.questionTypeCode, keep: q.keepAnswersOrder, answers: (q.answers || []).map(a => ({ title: a.title, isLeft: a.isLeft })) }));
          }
          e.source.postMessage({ td: 'qb', cmd: 'result', req: m.req, questions }, e.origin);
        } catch (err) { e.source.postMessage({ td: 'qb', cmd: 'result', req: m.req, error: String(err.message || err) }, e.origin); }
      });
    }
    return;
  }
  if (window.top !== window.self) return;

  // ---------- تثبيت الواجهة أثناء انتقال الصفحات ----------
  // نحفظ صورة اللوحة قبل مغادرة الصفحة ونعرضها فوراً في الصفحة التالية.
  // داخل Shadow DOM حتى لا تقرأها الأتمتة أو تضغط أزرارها.
  const K_SNAP = 'td_v5_snap';
  let snapHost = null;
  const dropSnap = () => { if (snapHost) { snapHost.remove(); snapHost = null; } };
  try {
    const html = sessionStorage.getItem(K_SNAP);
    const show = () => {
      if (!document.documentElement) return false;
      snapHost = document.createElement('div');
      snapHost.attachShadow({ mode: 'open' }).innerHTML = html;
      document.documentElement.appendChild(snapHost);
      setTimeout(dropSnap, 12000);
      return true;
    };
    if (html && !show()) new MutationObserver((m, o) => { if (show()) o.disconnect(); }).observe(document, { childList: true });
  } catch (e) {}
  window.addEventListener('pagehide', () => {
    try {
      const app = document.getElementById('td-app');
      if (app && app.classList.contains('td-full')) sessionStorage.setItem(K_SNAP, app.outerHTML);
      else sessionStorage.removeItem(K_SNAP);
    } catch (e) {}
  });

  const boot = () => {

  // ======================================================================
  //  أداة تحضير الدروس — منصة مدرستي (الإصدار 5.0 — Userscript)
  //  المزايا الجديدة: قوالب التحضير القابلة لإعادة الاستخدام، التحضير الدفعي،
  //  المعاينة قبل الحفظ، لوحة إعدادات بصرية، روابط إثراء مخصصة، وسجل تحضير.
  // ======================================================================

  const DEFAULT_CFG = {
  "authorName": "التحضير الذكي",
  "homepageUrl": "https://tahdeer-ai.com/",
  "defaultAddon": "enrichment",
  "lessonMode": "sequential",
  "previewBeforeSave": false,
  "cfgRev": 0,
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
  "objectivesCount": 0,
  "lateReasonDefault": "ask",
  "autoOpenSchedule": true,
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

  const ssGet = (k) => { try { return sessionStorage.getItem(k); } catch (e) { return null; } };
  const ssSet = (k, v) => { try { if (v === null || v === undefined) sessionStorage.removeItem(k); else sessionStorage.setItem(k, String(v)); } catch (e) {} };
  const K_UI_MODE = 'td_v5_ui_mode';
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
    let saved = safeParse(getState(K_CFG), {});
    if (!saved || typeof saved !== 'object') saved = {};
    if ((saved.cfgRev || 0) < 55) { saved.cfgRev = 55; saved.previewBeforeSave = false; setState(K_CFG, JSON.stringify(saved)); }
    return Object.assign({}, DEFAULT_CFG, saved, {
      texts: Object.assign({}, DEFAULT_CFG.texts, (saved && saved.texts) || {}),
      holidays: (Array.isArray(saved && saved.holidays) ? saved.holidays : (DEFAULT_CFG.holidays || [])).filter(h => !String((h && h.label) || '').includes('نموذج'))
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
    const list = [entry].concat(getLog()).slice(0, 600);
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

  // تمهيدًا لـ«التحضير السريع»: نحفظ في هذا المتصفح فقط حقول طلبات التحضير، دون رموز الحماية
  (function recordPrep() {
    if (!/madrasati\.sa$/i.test(location.hostname)) return;
    const WANT = /\/Teacher\/(Lessons|LectureTools|Droos)\/|\/Schedule\/ManageLecture/i;
    const note = (method, url, body) => {
      try {
        const u = new URL(url, location.href), path = u.pathname; if (!WANT.test(path)) return;
        let pairs = Array.from(u.searchParams).map(([k, v]) => ['?' + k, v]);
        const query = pairs;
        if (typeof body === 'string') { pairs = /^\s*[{[]/.test(body) ? Object.entries(JSON.parse(body)).map(([k, v]) => [k, JSON.stringify(v)]) : Array.from(new URLSearchParams(body)); }
        else if (body && typeof body.forEach === 'function') body.forEach((v, k) => pairs.push([k, typeof v === 'string' ? v : '(ملف)']));
        if (pairs !== query) pairs = query.concat(pairs);
        const fields = pairs.filter(([k]) => !/token|password|csrf/i.test(k)).slice(0, 90).map(([k, v]) => [k, String(v).slice(0, 400)]);
        const list = JSON.parse(localStorage.getItem('td_v5_rec') || '[]').filter(x => Date.now() - x.t < 86400000);
        list.push({ m: String(method || 'GET').toUpperCase(), p: path, t: Date.now(), fields });
        localStorage.setItem('td_v5_rec', JSON.stringify(list.slice(-30)));
      } catch (e) {}
    };
    const X = window.XMLHttpRequest && XMLHttpRequest.prototype;
    if (X) {
      const open = X.open, send = X.send;
      X.open = function (m, u) { this.__tdm = m; this.__tdu = u; return open.apply(this, arguments); };
      X.send = function (b) { note(this.__tdm, this.__tdu, b); return send.apply(this, arguments); };
    }
    const submit = window.HTMLFormElement && HTMLFormElement.prototype.submit;
    if (submit) HTMLFormElement.prototype.submit = function () { note(this.method, this.action, new FormData(this)); return submit.apply(this, arguments); };
    document.addEventListener('submit', (e) => { const f = e.target; if (f && f.tagName === 'FORM') note(f.method, f.action, new FormData(f)); }, true);
    note('PAGE', location.href, null); // صفحات الدرس التي تُفتح خلال التحضير
  })();

  const inApp = (el) => !!(el && el.closest && el.closest('#td-app,#td-toast-banner,#td-preview-bar,#td-att-panel,#td-dialog,#td-fab-min,#td-board,#td-reg,#td-slot-pop,#td-att-rep,#td-remind,#td-pick,#td-quran-mini'));
  const txt = (el) => (el && (el.innerText || el.textContent)) || '';
  const escHtml = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  const prepRecent = (pm, k) => typeof pm[k] === 'number' && (Date.now() - pm[k]) < 240000;
  // نوافذ الأداة المنبثقة (كشف الطلاب، سبب التأخير) تُعرض فوق واجهة الأداة نفسها
  function mountOverlay(el) {
    const app = document.getElementById('td-app');
    const full = !!(app && app.classList.contains('td-full'));
    el.style.position = full ? 'absolute' : 'fixed';
    el.style.zIndex = '2147483647';
    (full ? app : (document.body || document.documentElement)).appendChild(el);
  }
  function remountOverlays() {
    ['td-att-panel', 'td-att-rep', 'td-slot-pop', 'td-dialog', 'td-result'].forEach(id => { const el = document.getElementById(id); if (el) mountOverlay(el); });
  }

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
  let realCache = { t: 0, val: null };
  function extractHijriDates(raw) {
    const t = toLatinDigits(String(raw || '')).replace(/[\u200e\u200f\u202a-\u202e]/g, '');
    const re = /(14\d{2})\s*[\/.\-]\s*(\d{1,2})\s*[\/.\-]\s*(\d{1,2})/g;
    const out = []; let m;
    while ((m = re.exec(t))) out.push(m[1] + '/' + String(m[2]).padStart(2, '0') + '/' + String(m[3]).padStart(2, '0'));
    return out;
  }
  // قراءة نطاق الأسبوع الظاهر فعلياً في مدرستي (يدعم -، ←، →، إلى، أو تاريخين في عنصرين منفصلين)
  function syncRealWeekDateFromMadrasati(force) {
    if (!force && Date.now() - realCache.t < 700) return realCache.val;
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
    let val = null;
    if (best) {
      const arr = best.ds.slice().sort();
      val = { rawStart: arr[0], rawEnd: arr[1], label: arr[0] + '  ←  ' + arr[1], el: best.el };
    }
    realCache = { t: Date.now(), val };
    return val;
  }
  const anchorCache = {};
  // يجد التاريخ الميلادي الذي يطابق بداية أسبوع مدرستي ليبني منه تواريخ أيام الأسبوع
  function anchorFromRawStart(raw) {
    if (anchorCache[raw] !== undefined) return anchorCache[raw];
    let found = null;
    const base = new Date(); base.setHours(12, 0, 0, 0);
    for (let k = 0; k <= 420 && !found; k++) {
      for (const sg of (k === 0 ? [1] : [1, -1])) {
        const x = new Date(base); x.setDate(base.getDate() + k * sg);
        if (formatHijriDate(x) === raw) { found = x; break; }
      }
    }
    anchorCache[raw] = found;
    return found;
  }
  function getWeekDatesMap(weekOffset) {
    let sun = null;
    const real = syncRealWeekDateFromMadrasati();
    if (real) sun = anchorFromRawStart(real.rawStart);
    if (!sun) { const c = safeParse(ssGet('td_v5_ctx'), null); if (c && c.week) sun = anchorFromRawStart(normHijri(c.week)); }
    if (!sun) sun = getSundayOfWeekOffset(weekOffset);
    const map = {};
    WEEK_DAYS.forEach(d => { const x = new Date(sun); x.setDate(sun.getDate() + d.offset); map[d.key] = formatHijriDate(x); });
    if (real && sun) map['الأحد'] = real.rawStart;
    return map;
  }
  function syncOffsetFromRange(rawStart) {
    if (!rawStart) return;
    for (let w = -80; w <= 80; w++) {
      const sun = getSundayOfWeekOffset(w);
      for (const dd of [0, -1, 1]) {
        const x = new Date(sun); x.setDate(sun.getDate() + dd);
        if (formatHijriDate(x) === rawStart) {
          if (currentWeekOffset !== w) { currentWeekOffset = w; setState(K_WEEK_OFFSET, String(w)); }
          return;
        }
      }
    }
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
  function stampDates(slots, week) {
    const sun = week && anchorFromRawStart(normHijri(week)); if (!sun) return slots;
    slots.forEach(s => { const wd = WEEK_DAYS.find(d => d.key === s.dayName); if (wd) { const x = new Date(sun); x.setDate(sun.getDate() + wd.offset); s.hdate = normHijri(formatHijriDate(x)); } });
    return slots;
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

  const ATT_BLOCK_RE = /الحضور|الغياب|حضور|غياب|attendance|absen/i;
  function findScheduleLink() {
    const keys = ['الجدولالمدرسي', 'الجدولالدراسي', 'جدولي', 'جدولالحصص', 'الجدولالاسبوعي'];
    const sel = 'a,button,[role="button"],[title],[aria-label],img[alt]';
    let best = null;
    for (const el of document.querySelectorAll(sel)) {
      if (inApp(el) || !isVisible(el)) continue;
      const lbl = nrm(getControlLabel(el) + ' ' + (el.getAttribute('title') || '') + ' ' + (el.getAttribute('aria-label') || '') + ' ' + (el.getAttribute('alt') || ''));
      if (ATT_BLOCK_RE.test(lbl)) continue;
      const href = el.getAttribute('href') || '';
      if (/attend|absen|child|parent|guardian|kid|student/i.test(href)) continue;
      const card = el.closest && el.closest('a,button,[role="button"],li,[class*="card"],[class*="tile"],[class*="item"]');
      if (card && ATT_BLOCK_RE.test(nrm(txt(card)).slice(0, 140))) continue;
      const byLabel = keys.some(k => lbl.includes(k)) || lbl === 'الجدول';
      const byHref = /teacher[^?#]*(schedule|timetable)|(schedule|timetable)[^?#]*teacher/i.test(href);
      if (!byLabel && !byHref) continue;
      if (!best || lbl.length < best.len) best = { el, len: lbl.length };
    }
    return best ? best.el : null;
  }
  let schoolSelCache = { t: 0, v: false };
  // صفحة اختيار المدرسة/الدور: لا تلمس الأداة شيئاً هنا إطلاقاً
  function isSchoolSelectionPage() {
    if (Date.now() - schoolSelCache.t < 1500) return schoolSelCache.v;
    let v = false;
    try {
      if (/(select|choose|switch)[-_]?(school|role|profile)|school[-_]?(select|list|choose)|\/schools?(\/|$)|\/roles?(\/|$)|\/profiles?(\/|$)/i.test(location.pathname + location.hash)) v = true;
      else if (document.body) {
        const t = nrm((document.body.innerText || '').slice(0, 5000));
        v = /اخترالمدرسه|اخترمدرستك|اختيارالمدرسه|حددالمدرسه|الدخولللمدرسه|الدخولالىالمدرسه|الدخولاليالمدرسه|دخولالمدرسه/.test(t) && !findScheduleLink() && !gridScan();
      }
    } catch (e) { v = false; }
    schoolSelCache = { t: Date.now(), v };
    return v;
  }
  function isTimetablePageActive() {
    return !!gridScan() || location.href.toLowerCase().includes('/teacher/schedule');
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
    if (msg) setState('td_v5_lasterr', msg);
    setState(K_PREP_BUSY, null);
    setState(K_PREVIEW_WAIT, null);
    if (clearQueue) { ssSet('td_chain', ''); saveQueue([]); setBatch(null); setState(K_REPORT, null); setState(K_AUTOST, JSON.stringify({ at: Date.now(), stage: 3, stopped: 1 })); }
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
    const keys = (keywords || []).map(nrm);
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
    for (const b of BANKS) if (t.includes(b.title) && (findBtn(['بحث']) || findBtn(['عودة']) || bankPickBtn())) return b.k;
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
      ['obj', ['الأهداف التي سيكتسبها', 'الأهداف', 'الاهداف'], 45],
      ['content', ['قم بتحديد المحتوى الرقمي', 'المحتوى الرقمي'], 30],
      ['activity', ['أنشطة مدرسية'], 12],
      ['strat', ['استراتيجيات التدريس', 'الاستراتيجيات'], 16],
      ['tools', ['الوسائل التعليمية', 'الوسائل'], 16],
      ['intro', ['التهيئة', 'التمهيد'], 16],
      ['vocab', ['المفردات'], 16],
      ['think', ['مهارات التفكير'], 16],
      ['closure', ['اغلاق الدرس', 'إغلاق الدرس'], 16],
      ['notes', ['تعليمات المعلم', 'ملاحظات'], 16]
    ];
    const out = [];
    for (const pair of map) {
      const el = findLabelEl(pair[1], { extra: pair[2], maxLen: 80 });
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
    try { it.input.scrollIntoView({ block: 'center' }); } catch (e) {}
    try { it.input.click(); } catch (e) {}
    await sleep(160);
    if (!isCbChecked(it)) { hardClick(it.el); await sleep(160); }
    if (!isCbChecked(it) && it.input.parentElement) { hardClick(it.input.parentElement); await sleep(160); }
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
    const limit = Number(cfg.objectivesCount) || 0;
    const want = limit > 0 ? items.slice(0, limit) : items;
    let n = 0;
    for (const it of want) {
      guard();
      if (!isCbChecked(it)) await setCheck(it);
      if (isCbChecked(it)) n++;
    }
    return n;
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
  const SITE_SEARCH = /نساعدك للوصول|إلى ما تبحث عنه/;
  const isSiteSearch = (el) => SITE_SEARCH.test(el.textContent || '');
  // يعثر على نافذة البحث العام وزر إغلاقها مهما كان تركيبها
  function closeSiteSearch() {
    const title = Array.from(document.querySelectorAll('h1,h2,h3,h4,h5,h6,p,div,span')).find(e => !inApp(e) && e.children.length === 0 && SITE_SEARCH.test(e.textContent || '') && isVisible(e));
    if (!title) return false;
    let box = title.parentElement;
    for (let i = 0; i < 7 && box && box !== document.body; i++, box = box.parentElement) {
      const x = box.querySelector('.close,.btn-close,[data-dismiss="modal"],[data-bs-dismiss="modal"],[aria-label*="lose"],[aria-label*="غلاق"]')
        || Array.from(box.querySelectorAll('button,a,[role="button"]')).find(b => /^[×✕✖xX]?$/.test((b.textContent || '').trim()) && isVisible(b));
      if (x && isVisible(x)) { hardClick(x); return true; }
    }
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true }));
    return true;
  }
  setInterval(() => { if (getState(K_PREP_BUSY) === '1') closeSiteSearch(); }, 700);
  function findTopModal() {
    const ms = Array.from(document.querySelectorAll('.modal.show, .modal[style*="block"], [role="dialog"]')).filter(e => !inApp(e) && isVisible(e) && !isSiteSearch(e));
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
  const K_SEQ = 'td_v5_seq', K_PER = 'td_v5_per';
  const perLesson = () => Number(getState(K_PER)) || 2;
  const seqKey = (pathKey, slot) => pathKey + '|' + (slot ? slot.sectionCode : '');
  // سجل الفصل: عدد الحصص المحضّرة لكل درس (يبدأ من السجل القديم إن وجد)
  function seqGet(pathKey, slot) {
    const all = safeParse(getState(K_SEQ), {});
    const k = seqKey(pathKey, slot);
    if (all[k]) return all[k];
    const h = (getHist()[pathKey]) || {};
    const count = {};
    Object.values(h.units || {}).forEach(list => list.forEach(l => { count[l] = perLesson(); }));
    return { count, done: (h.unitDone || []).slice() };
  }
  function seqRecord(run) {
    const c = run.ctx || {};
    if (!c.pathKey || !c.lesson) return;
    const slot = liveSlots.find(x => x.id === run.slotId);
    const q = seqGet(c.pathKey, slot), per = perLesson(), unit = nrm(c.unit || ''), lesson = nrm(c.lesson);
    // ما قبل الدرس المختار في الكتاب يُعدّ منجزاً
    const units = c.unitOpts || [], lessons = c.lessonOpts || [];
    units.slice(0, Math.max(units.indexOf(unit), 0)).forEach(u => { if (!q.done.includes(u)) q.done.push(u); });
    lessons.slice(0, Math.max(lessons.indexOf(lesson), 0)).forEach(l => { q.count[unit + '>' + l] = Math.max(q.count[unit + '>' + l] || 0, per); });
    q.count[unit + '>' + lesson] = (q.count[unit + '>' + lesson] || 0) + 1;
    if (lessons.length && lessons.every(l => (q.count[unit + '>' + l] || q.count[l] || 0) >= per) && !q.done.includes(unit)) q.done.push(unit);
    const all = safeParse(getState(K_SEQ), {});
    all[seqKey(c.pathKey, slot)] = q;
    setState(K_SEQ, JSON.stringify(all));
  }
  function chooseFor(kind, opts, slot, ctx, cfg, tpl, curMatch) {
    if (kind === 'path') {
      const b = scorePath(opts, slot, tpl);
      ctx.pathKey = nrm(b.o.text);
      return b.o;
    }
    const hist = (getHist()[ctx.pathKey]) || { units: {}, unitDone: [] };
    const mode = autoOn() && noPlanOk() ? 'sequential' : (cfg.lessonMode || 'sequential');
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
      if (mode === 'sequential') {
        const q = seqGet(ctx.pathKey, slot);
        // انتهت كل الوحدات: نبقى على وحدة آخر درس حُضّر
        const lu = hist.lastUnit ? nrm(hist.lastUnit) : '';
        return opts.find(o => !q.done.includes(nrm(o.text))) || opts.find(o => nrm(o.text) === lu) || opts[opts.length - 1];
      }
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
      if (mode === 'sequential') {
        const q = seqGet(ctx.pathKey, slot), u = nrm(ctx.unit || '');
        // انتهت الدروس: يُعاد آخر درس حُضّر
        const ll = hist.lastLesson ? nrm(hist.lastLesson) : '';
        return opts.find(o => (q.count[u + '>' + nrm(o.text)] || q.count[nrm(o.text)] || 0) < perLesson()) || opts.find(o => nrm(o.text) === ll) || opts.filter(o => !isExtra(o.text)).pop() || opts[opts.length - 1];
      }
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
    await sleep(Math.min(cfg.stepDelayMs || 150, 150));

    // المسار قد يأتي محدداً مسبقاً في الصفحة
    const pre = document.querySelector('#SelectedUnitId');
    if (pre && pre.value) ctx.pathKey = nrm(((pre.options[pre.selectedIndex] || {}).textContent || '').trim());
    await captureTree(false).catch(() => {});
    let idx = 0, fails = 0;
    for (let n = 0; n < 12; n++) {
      guard();
      let empties = ddCandidates().filter(isEmptyDD);
      if (!empties.length) { await waitFor(() => ddCandidates().some(isEmptyDD), 700, 80); empties = ddCandidates().filter(isEmptyDD); if (!empties.length) break; }
      const d = empties[0];
      const kind = kindOfCaption(captionOf(d), idx);
      if (kind === 'unit' || kind === 'lesson') setStep(2);
      engineSay(kind === 'path' ? 'اختيار المسار التعليمي…' : kind === 'unit' ? 'اختيار الوحدة…' : 'اختيار الدرس…');
      let target = null, missed = false;
      if (slot && (kind === 'unit' || kind === 'lesson')) {
        target = distTarget(slot, ctx.pathKey, run.weekKey || currentWeekKey());
        if (target && target.error) { abortRun(target.error, 'warn', true); return; }
      }
      const res = await openAndPick(d, (opts) => {
        if (!target) return chooseFor(kind, opts, slot, ctx, cfg, tpl, curMatch);
        const want = nrm(kind === 'unit' ? target.unit : target.lesson);
        const hit = opts.find(o => nrm(o.text) === want);
        if (hit) { ctx.distPos = target.pos; return hit; }
        missed = true; return null;
      });
      if (missed) { abortRun('لم أجد «' + (kind === 'unit' ? target.unit : target.lesson) + '» في قائمة مدرستي. راجع التوزيع.', 'error', true); return; }
      idx++;
      if (!res.text) { if (++fails >= 3) break; continue; }
      ctx[kind] = res.text;
      if (kind === 'lesson') ctx.lessonOpts = res.options.map(o => nrm(o.text));
      if (kind === 'unit') ctx.unitOpts = res.options.map(o => nrm(o.text));
      if (kind === 'path') {
        const mem = safeParse(getState(K_PATHMEM), {});
        mem[nrm((slot ? slot.subjectName : '') + (slot ? slot.gradeName : ''))] = nrm(res.text);
        setState(K_PATHMEM, JSON.stringify(mem));
      }
      await sleep(Math.min(cfg.stepDelayMs || 150, 150));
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
    test: ['إضافة اختبار', 'اضافة اختبار', 'إضافة الاختبار', 'إضافة اختبار قصير', 'إضافة إختبار'],
    activity: ['إضافة نشاط', 'اضافة نشاط']
  };

  async function ensureContent(run) {
    // المنصة ترفض الحفظ دون محتوى رقمي واحد على الأقل
    const digital = Array.from(document.querySelectorAll('input[type="checkbox"][name="activities"],input[type="checkbox"][id^="chkbox_"]')).filter(c => !inApp(c));
    if (digital.length) {
      if (!digital.some(c => c.checked)) { try { digital[0].click(); } catch (e) {} await sleep(200); }
      return;
    }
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

  const hwDays = () => { const n = parseInt(getState('td_v5_hwdays'), 10); return n >= 1 && n <= 10 ? n : 5; };
  document.addEventListener('change', (e) => { if (e.target && e.target.id === 'td-hwdays') { setState('td_v5_hwdays', e.target.value); showToast('مهلة حل الواجب: ' + e.target.value + ' أيام', 'success'); } });
  // نافذة «معلومات الواجب/النشاط»: نكتب عدد الأيام ثم «حفظ»
  function fillDeadline(m) {
    if (!m || !/مهلة\s*حل\s*(الواجب|النشاط)/.test(txt(m))) return false;
    const inp = Array.from(m.querySelectorAll('input')).find(i => !['hidden', 'checkbox', 'radio', 'button', 'submit', 'file'].includes((i.type || 'text').toLowerCase()) && !i.disabled && isVisible(i));
    const save = Array.from(m.querySelectorAll('button,a,input[type="submit"],input[type="button"]')).find(b => isVisible(b) && nrm(getControlLabel(b)) === nrm('حفظ'));
    if (!inp || !save) return false;
    engineSay('تحديد مهلة الحل: ' + hwDays() + ' أيام…');
    setNativeValue(inp, String(hwDays()));
    if (window.jQuery) window.jQuery(inp).val(String(hwDays())).trigger('keyup').trigger('change');
    inp.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true }));
    hardClick(save);
    return true;
  }
  async function fillModal(modal, run, cfg, tpl) {
    engineSay('تعبئة نافذة الإضافة تلقائياً…');
    await sleep(200);
    const M = () => (modal.isConnected ? modal : (findTopModal() || modal));
    if (fillDeadline(M())) return !!(await waitFor(() => !findTopModal(), 12000));
    const d = new Date(); d.setDate(d.getDate() + (cfg.assignmentDaysAhead || 2));
    const iso = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const title = ((tpl && (tpl.enrichmentTitle || tpl.assignmentTitle)) || cfg.assignmentTitle || 'حل تمارين الدرس') + ((run.ctx && run.ctx.lesson) ? ' — ' + run.ctx.lesson : '');
    const desc = (tpl && tpl.assignmentDesc) || cfg.assignmentDesc || '';
    const linkUrl = cfg.customEnrichmentUrl || IEN_URL;

    for (let i = 0; i < 4; i++) {
      const e = ddCandidates(M()).filter(isEmptyDD)[0];
      if (!e) break;
      const r = await openAndPick(e, o => o[0]);
      if (!r.text) break;
      await sleep(150);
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

  const K_SLOTADD = 'td_v5_slotadd';
  const ADD_KINDS = [['enrichment', 'إثراء', '#0d9488'], ['homework', 'واجب', '#4f46e5'], ['activity', 'نشاط', '#d97706'], ['test', 'اختبار', '#e11d48']];
  const slotAddMap = () => safeParse(getState(K_SLOTADD), {});
  const defaultAdds = (cfg) => Array.from(new Set([cfg.defaultAddon || 'enrichment'].concat(cfg.extraAddons || []))).filter(t => t !== 'none');
  const addsFor = (id, cfg) => slotAddMap()[id] || defaultAdds(cfg);

  async function doAssignment(run, cfg, tpl) {
    if (run.assignDone) return true;
    const chosen = slotAddMap()[run.slotId]; // اختيار المعلم لهذه الحصة يتقدم على الإعدادات
    if (chosen && !chosen.length) return true;
    const wanted = (chosen && chosen[0]) || (tpl && tpl.addonMode) || cfg.defaultAddon || 'enrichment';
    if (wanted === 'none') return true;
    const mode = ASSIGN_BTN[wanted] ? wanted : 'enrichment';
    if (currentBank()) return false; // لا نضغط «إضافة إثراء» داخل البنك
    setStep(5);
    const want = chosen || Array.from(new Set([mode].concat(cfg.extraAddons || []))), multi = want.length > 1;
    const doneNow = () => ((getRun() || run).done || []);
    const extra = !chosen && !multi && !!(run.wantHomework && run.enrichDone); // الإثراء الجديد أُضيف للدرس
    const order = extra ? ['homework'] : want.concat(['enrichment', 'homework', 'activity', 'test']).filter((v, i, a) => v !== 'none' && a.indexOf(v) === i);
    // أسماء أزرار الإضافة كما تظهر الآن، لتشخيص أي مرفق يتعذر
    try { setState('td_v5_addbtns', JSON.stringify(Array.from(document.querySelectorAll('button,a,[role="button"]')).filter(b => !inApp(b)).map(b => txt(b).replace(/\s+/g, ' ').trim()).filter(t => /ضافة|ختبار/.test(t) && t.length < 60).slice(0, 20))); } catch (e) {}
    for (const type of order) {
      const tried = (getRun() || run).tried || [];
      // المطلوب كله أولًا؛ والبدائل لا تُجرَّب إلا إذا لم يُضف شيء
      if (!extra && !want.includes(type) && doneNow().length) break;
      if (tried.includes(type) || doneNow().includes(type)) continue;
      const addBtn = () => findBtn(ASSIGN_BTN[type]) || (type === 'enrichment' ? byEnrichXPath('إضافة إثراء') : null);
      const btn = addBtn() || (want.includes(type) ? await waitFor(addBtn, 6000, 200) : null);
      patchRun({ tried: tried.concat([type]) });
      if (!btn || btn.disabled) continue;
      engineSay('إضافة ' + (ADDON_LABEL[type] || type) + '…');
      hardClick(btn);
      const opened = () => {
        if (currentBank()) return { bank: true };
        const m = findTopModal(); if (m) return { modal: m };
        return null;
      };
      let res = await waitFor(opened, 6000);
      // ضغط المنصة قد يبتلع الضغطة: نعيدها حتى تظهر
      for (let t = 0; !res && t < 3; t++) { const again = findBtn(ASSIGN_BTN[type]) || btn; engineSay('إعادة المحاولة…'); hardClick(again); res = await waitFor(opened, 7000 + t * 3000); }
      if (res && res.modal) {
        if (await fillModal(res.modal, run, cfg, tpl)) {
          patchRun({ assignDone: !multi, assignType: type, done: doneNow().concat(type) });
          if (!multi) return true;
          continue;
        }
        // أغلق النافذة الفاشلة حتى لا تعطّل الخيار التالي
        const open = findTopModal();
        if (open) {
          const x = open.querySelector('.close,.btn-close,[data-dismiss="modal"],[data-bs-dismiss="modal"]') || findBtn(['إغلاق', 'إلغاء'], { root: open });
          if (x) hardClick(x);
          if (!(await waitFor(() => !findTopModal(), 4000))) break;
        }
      } else if (res && res.bank) {
        return false;
      }
    }
    if (doneNow().length) { patchRun({ assignDone: true }); return true; }
    return extra; // الإثراء مضاف، فلا يتوقف التحضير إن تعذّر الواجب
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
          '<div style="font-weight:800;font-size:15.8px;color:' + p.brandDark + ';">معاينة قبل الحفظ — ' + escHtml(lessonTxt) + '</div>' +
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
      name: (c.lesson ? c.lesson + ' — ' : 'درس ') + (slot.subjectName || 'مادة'),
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
    saveTemplates(list.slice(0, 10));
    return tpl;
  }

  async function runStep2(run) {
    const cfg = getCfg();
    run = patchRun({ step2Runs: ((run && run.step2Runs) || 0) + 1 });
    if (run.step2Runs > 14) { abortRun('تكرر إكمال الخطوة الأخيرة دون نجاح. أكملها يدوياً.' + (run.lastError ? ' (' + run.lastError + ')' : ''), 'error', false); return; }
    const tpl = getActiveTemplate(run);
    setStep(4);
    engineSay('تحديد الأهداف والاستراتيجيات والوسائل…');
    await waitFor(() => checkItems().length > 0, 15000);
    await sleep(120);

    const nSel = await selectObjectives(cfg);
    engineSay(nSel ? ('تم تحديد ' + nSel + ' من الأهداف') : 'لم أعثر على مربعات الأهداف — سأعيد المحاولة عند الحفظ');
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

    const added = await doAssignment(getRun() || run, cfg, tpl);
    if (currentBank() || !isLessonPrepStep2()) return;
    if (!added) { abortRun('لم أجد إثراءً ولا واجباً ولا نشاطاً ولا اختباراً لهذا الدرس. أضف واحداً يدوياً.', 'warn', false); return; }

    if (cfg.previewBeforeSave && !run.previewApproved) {
      setStep(5);
      engineSay('بانتظار مراجعتك قبل الحفظ النهائي…');
      setState(K_PREVIEW_WAIT, '1');
      await new Promise((resolve) => {
        previewResolve = resolve;
        showPreviewBar(
          getRun() || run,
          () => { removePreviewBar(); setState(K_PREVIEW_WAIT, null); patchRun({ previewApproved: true }); resolve('confirm'); },
          () => { snapshotTemplateFromRun(getRun() || run, cfg); showToast('حُفظ الدرس'); removePreviewBar(); setState(K_PREVIEW_WAIT, null); patchRun({ previewApproved: true }); resolve('confirm'); },
          () => { removePreviewBar(); abortRun('تم إيقاف التحضير للمراجعة اليدوية', 'warn', false); resolve('cancel'); }
        );
      });
      if (getState(K_PREP_BUSY) !== '1') return;
    }

    const saved = await saveLesson(getRun() || run, cfg);
    if (saved) finishSuccess(getRun() || run);
  }

  // زر «اختر الإثراء/الواجب/...» أياً كان نوع العنصر في الصفحة
  const XP_ENRICH = '//*[@id="learning-resouces-div"]/div/div/div/div[2]/div[1]/a';
  // عنصر المسار المحدد، بشرط أن يطابق نصه المطلوب
  function byEnrichXPath(word) {
    const el = document.evaluate(XP_ENRICH, document, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null).singleNodeValue;
    return el && isVisible(el) && nrm(getControlLabel(el)).includes(nrm(word)) ? el : null;
  }
  function bankPickBtn() {
    const byPath = byEnrichXPath('اختر');
    if (byPath) return byPath;
    const ok = (el) => /^(اختر|اختيار)(هذا)?ال(اثراء|واجب|نشاط|اختبار)$/.test(nrm(getControlLabel(el)).replace(/[^\u0621-\u064a]/g, ''));
    const all = Array.from(document.querySelectorAll('button,a,input,[role="button"],.btn,span,div'))
      .filter(el => !inApp(el) && ok(el) && isVisible(el));
    // أعمق عنصر مطابق، ثم زره الحاوي
    const leaf = all.find(el => !all.some(o => o !== el && el.contains(o)));
    return leaf ? (leaf.closest('button,a,[role="button"],.btn') || leaf) : null;
  }
  const IEN_URL = 'https://www.ien.edu.sa/Home/Dashbord#/';
  const HOMEWORK_TEXT = 'حل تمارين الدرس';
  const CREATE_BTN = { enrichment: ASSIGN_BTN.enrichment, homework: ASSIGN_BTN.homework };
  // نموذج «إضافة إثراء/واجب» يظهر داخل إطار من نفس الموقع
  function addForm() {
    const docs = [{ d: document, w: window, f: null }];
    for (const f of document.querySelectorAll('iframe')) {
      try { if (!inApp(f) && f.offsetWidth > 300 && f.contentDocument) docs.push({ d: f.contentDocument, w: f.contentWindow, f }); } catch (e) {}
    }
    return docs.find(x => x.d.querySelector('#Name') && (x.d.querySelector('#btnSave') || x.d.querySelector('#saveButton')) && (x.d.querySelector('#ActivityType') || x.d.querySelector('#AssignmentType2'))) || null;
  }
  function formSet(x, sel, val) {
    const e = x.d.querySelector(sel);
    if (!e) return false;
    if (x.w.jQuery) x.w.jQuery(e).val(val).trigger('input').trigger('change').trigger('blur');
    else {
      if (Array.isArray(val)) Array.from(e.options).forEach(o => { o.selected = val.includes(o.value); });
      else e.value = val;
      ['input', 'change', 'blur'].forEach(t => e.dispatchEvent(new x.w.Event(t, { bubbles: true })));
    }
    return true;
  }
  async function createInBank(kind, run) {
    const cfg = getCfg();
    const tpl = getActiveTemplate(run);
    const lesson = (run.ctx && run.ctx.lesson) || '';
    const add = findBtn(CREATE_BTN[kind]);
    if (!add || !lesson) return null;
    engineSay(kind === 'enrichment' ? 'لا يوجد إثراء للدرس — جاري إنشاء إثراء برابط منصة عين…' : 'لا يوجد واجب للدرس — جاري إنشاء «' + HOMEWORK_TEXT + '»…');
    hardClick(add);
    let x = await waitFor(() => addForm(), 9000, 200);
    if (!x) { hardClick(findBtn(CREATE_BTN[kind]) || add); x = await waitFor(() => addForm(), 20000, 200); }
    if (!x) return null;
    await sleep(500);
    let name;
    if (kind === 'enrichment') {
      name = 'رابط منصة عين';
      const list = x.d.querySelector('#LessonsGoalsList');
      if (list) {
        const named = await waitFor(() => Array.from(list.querySelectorAll('optgroup')).find(g => nrm(g.label).endsWith(nrm(lesson))), 10000, 300);
        // إن اختلف اسم الدرس في القائمة نأخذ أول مجموعة أهداف بدل ترك الإثراء
        const group = named || list.querySelector('optgroup') || list;
        if (!group.querySelector('option')) return null;
        formSet(x, '#LessonsGoalsList', Array.from(group.querySelectorAll('option')).slice(0, 2).map(o => o.value));
      }
      formSet(x, '#ActivityType', '1');
      await sleep(600);
      formSet(x, '#Name', name);
      formSet(x, '#Description', 'رابط منصة عين الدروس');
      if (!formSet(x, '#Link', cfg.customEnrichmentUrl || IEN_URL)) return null;
    } else {
      name = HOMEWORK_TEXT;
      const ext = x.d.querySelector('#AssignmentType2');
      if (!ext) return null;
      ext.click();
      await sleep(900);
      formSet(x, '#Name', name);
      formSet(x, '#Description', HOMEWORK_TEXT);
      const outside = Array.from(x.d.querySelectorAll('input[name="SolvingType"]')).find(i => i.value === '3');
      if (!outside) return null;
      outside.click();
      formSet(x, '#Grade', '1');
    }
    await sleep(500);
    const save = x.d.querySelector('#btnSave') || x.d.querySelector('#saveButton');
    hardClick(save);
    const closed = await waitFor(() => !addForm(), 20000, 300);
    if (!closed) {
      const close = findBtn(['إغلاق', 'إلغاء', '×']) || document.querySelector('.modal.show .close,.modal.show .btn-close');
      if (close) hardClick(close);
      return null;
    }
    await sleep(900);
    return name;
  }
  // زر الاختيار الخاص بالعنصر الذي أنشأناه
  function pickNamed(name) {
    const btns = Array.from(document.querySelectorAll('button,a,.btn')).filter(b => !inApp(b) && isVisible(b) && /^(اختر|اختيار)/.test(nrm(getControlLabel(b))));
    return btns.find(b => {
      let r = b;
      for (let i = 0; i < 6 && r.parentElement; i++) {
        r = r.parentElement;
        if (txt(r).includes(name)) return btns.filter(o => r.contains(o)).length === 1;
      }
      return false;
    }) || null;
  }
  const pageIdle = () => document.readyState === 'complete' && !(window.jQuery && window.jQuery.active) && !Array.from(document.querySelectorAll('#loaderUI,.blockUI,.spinner-border')).some(isVisible);
  // يعود بزر «اختر» فور ظهوره، أو بلا شيء بعد هدوء الصفحة المتواصل
  async function pickWhenReady(max, quiet) {
    let since = 0;
    const hit = await waitFor(() => {
      const b = bankPickBtn(); if (b) return b;
      if (!pageIdle()) since = 0; else if (!since) since = Date.now(); else if (Date.now() - since >= quiet) return 'none';
      return null;
    }, max, 150);
    return hit === 'none' ? null : hit;
  }
  async function runBankPage(run) {
    const kind = currentBank();
    setStep(5);
    engineSay('اختيار أول عنصر من البنك…');
    const mine = ((run.created || {})[kind]) || null;
    let btn = await pickWhenReady(18000, 1800);
    if (!btn) {
      // زر البحث داخل البنك فقط، لا بحث المنصة العام في أعلى الصفحة
      const search = Array.from(document.querySelectorAll('button,input[type="submit"],input[type="button"],a,[role="button"]')).find(x => !inApp(x) && isVisible(x) && nrm(getControlLabel(x)) === nrm('بحث')
        && !x.closest('header,nav,.navbar') && !/modal/i.test((x.getAttribute('data-toggle') || '') + (x.getAttribute('data-bs-toggle') || '')));
      if (search) { hardClick(search); await sleep(500); btn = await pickWhenReady(12000, 1800); }
    }
    if (btn && mine) btn = pickNamed(mine) || btn;
    const goBack = async () => {
      const back = findBtn(['عودة']);
      if (back) hardClick(back);
      await waitFor(() => !currentBank(), 8000);
    };
    patchRun({ step2Runs: 0 });
    if (!btn && CREATE_BTN[kind] && !mine) {
      const name = await createInBank(kind, getRun() || run);
      if (name) {
        const now = getRun() || run;
        patchRun({
          created: Object.assign({}, now.created, { [kind]: name }),
          tried: (now.tried || []).filter(t => t !== kind),
          assignDone: false,
          wantHomework: kind === 'homework' ? now.wantHomework : (now.wantHomework === false ? false : true)
        });
        await goBack(); // القائمة لا تتحدث إلا بإعادة فتحها
        return;
      }
    }
    if (!btn) { engineSay('لا يوجد عنصر في هذا البنك — الانتقال للخيار التالي'); await goBack(); return; }
    // يُسجَّل قبل الضغط لأن الصفحة قد تنتقل فوراً
    const multi = addsFor(run.slotId, getCfg()).length > 1;
    patchRun({ assignDone: !multi, done: (((getRun() || run).done) || []).concat(kind) });
    hardClick(btn);
    // المنصة تنتقل وحدها إلى صفحة الحفظ: ننتظرها ولا نضغط «عودة» بعد الاختيار
    let confirmed = false, timed = false;
    const left = await waitFor(() => {
      if (!currentBank() && isLessonPrepStep2()) return true;
      const top = findTopModal();
      if (top && /مهلة\s*حل\s*(الواجب|النشاط)/.test(txt(top))) { if (!timed) timed = fillDeadline(top); return null; }
      const m = !confirmed && top;
      // اختيار الواجب يفتح نافذة تواريخ تنتهي بزر «حفظ»
      // نافذة مواعيد الواجب أو النشاط أو الاختبار: نكمل مدة الاختبار ثم «حفظ»
      const dated = m && /(بداية|نهاية)\s*(الواجب|النشاط|الاختبار|الإختبار)/.test(txt(m));
      if (dated) { const d = m.querySelector('input[name="eduration"]'); if (d && !d.value) setNativeValue(d, String(getCfg().examMinutes || 10)); }
      const yes = m && (findBtn(['نعم', 'موافق', 'تأكيد'], { root: m }) || (dated ? Array.from(m.querySelectorAll('button,a,input[type="submit"]')).find(b => isVisible(b) && nrm(getControlLabel(b)) === nrm('حفظ')) : null));
      if (yes) { confirmed = true; hardClick(yes); }
      return null;
    }, 40000, 250);
    if (left) {
      const now = getRun() || run;
      // أنشأنا إثراءً لأن الدرس بلا محتوى: نضيف معه الواجب
      if (kind === 'enrichment' && now.wantHomework && !slotAddMap()[now.slotId]) patchRun({ enrichDone: true, assignDone: false, tried: (now.tried || []).filter(t => t !== 'homework') });
      if (kind === 'homework') patchRun({ wantHomework: false });
      await sleep(500);
      return;
    }
    // لم تنتقل الصفحة: الاختيار لم يتم
    const all = Object.assign({}, (getRun() || run).pickTries), tries = all[kind] || 0; all[kind] = tries + 1;
    const open = findTopModal();
    if (open) { const x = open.querySelector('.close,.btn-close,[data-dismiss="modal"],[data-bs-dismiss="modal"]'); if (x) { hardClick(x); await sleep(600); } }
    patchRun({ assignDone: false, done: ((getRun() || run).done || []).filter(t => t !== kind), pickTries: all, tried: ((getRun() || run).tried || []).filter(t => tries > 0 || t !== kind) });
    await goBack();
  }

  const K_REPORT = 'td_v5_report';
  let reportBusy = false;
  function queueReport(b, run) {
    setState(K_REPORT, JSON.stringify({ b, week: (run && (run.weekStart || run.weekKey)) || currentWeekKey(), ts: Date.now() }));
  }
  async function reportTick() {
    const r = safeParse(getState(K_REPORT), null);
    if (!r || reportBusy || getAtt() || getState(K_PREP_BUSY) === '1' || getQueue().length || isLessonPrepPage()) return;
    reportBusy = true;
    try {
      const waited = Date.now() - r.ts;
      let grid = null;
      if (waited < 45000) {
        if (goWeekly()) return;
        grid = gridScan(true);
        if (!grid) { tryOpenSchedule('noBack'); return; }
        await sleep(1500);
        grid = gridScan(true);
        if (!grid) return;
        syncRealWeekDateFromMadrasati(true);
        scrapeSchedule();
      }
      const b = r.b;
      if (grid) {
        b.checked = true;
        b.done = b.done.map((label, i) => {
          const hit = grid.find(x => x.slot.id === (b.ids || [])[i]);
          const ok = !!hit && (hit.slot.status === 'prepared' || !!hit.slot.lessonPrepared);
          return label + (ok ? ' — مؤكدة في الجدول' : ' — ⚠ راجعها في الجدول');
        });
      } else b.done = b.done.map(label => label + ' — لم يتم التحقق من الجدول');
      setState(K_REPORT, null);
      lastSig = '';
      renderDashboard();
      showBatchResult(b);
    } finally { reportBusy = false; }
  }
  setInterval(() => { reportTick().catch(e => console.error('[TD5]', e)); }, 2000);

  const getBatch = () => safeParse(getState('td_v5_batch'), null);
  const setBatch = (b) => setState('td_v5_batch', b ? JSON.stringify(b) : null);
  function showBatchResult(b) {
    const old = document.getElementById('td-result'); if (old) old.remove();
    const p = palette();
    const done = (b && b.done) || [], failed = (b && b.failed) || 0;
    const d = document.createElement('div');
    d.id = 'td-result';
    d.style.cssText = 'inset:0;background:rgba(15,23,42,.55);display:flex;align-items:center;justify-content:center;padding:16px;direction:rtl;font-family:Tajawal,Segoe UI,sans-serif;';
    d.innerHTML =
      '<div style="background:' + p.surface + ';color:' + p.text + ';border-radius:16px;max-width:460px;width:100%;box-shadow:0 24px 60px rgba(0,0,0,.35);overflow:hidden;">' +
        '<div style="background:linear-gradient(135deg,#15803d,#0f766e);color:#fff;padding:18px 18px 14px;text-align:center;">' +
          '<div style="width:52px;height:52px;border-radius:50%;background:rgba(255,255,255,.2);display:flex;align-items:center;justify-content:center;font-size:28px;margin:0 auto 8px;">✔</div>' +
          '<div style="font-size:17px;font-weight:800;">اكتمل التحضير بنجاح</div>' +
          '<div style="font-size:12.5px;opacity:.95;margin-top:4px;">تم تحضير ' + done.length + (done.length === 1 ? ' حصة' : ' حصص') + (failed ? ' · تعذّر ' + failed : '') + ' وحُفظت في مدرستي</div>' +
        '</div>' +
        '<div style="padding:14px 16px;max-height:40vh;overflow-y:auto;">' +
          done.map(x => '<div style="display:flex;gap:8px;align-items:center;padding:7px 0;border-bottom:1px solid ' + p.borderSoft + ';font-size:13px;"><span style="color:#15803d;font-weight:800;">✔</span><span>' + escHtml(x) + '</span></div>').join('') +
        '</div>' +
        '<div style="display:flex;gap:8px;padding:12px 16px 16px;">' +
          '<button data-r="refresh" type="button" style="flex:1;background:' + p.brand + ';color:#fff;border:none;border-radius:10px;padding:10px;font-weight:800;font-size:13px;cursor:pointer;">تحديث الجدول</button>' +
          '<button data-r="close" type="button" style="background:' + p.surface + ';color:' + p.text + ';border:1px solid ' + p.border + ';border-radius:10px;padding:10px 18px;font-weight:700;font-size:13px;cursor:pointer;">إغلاق</button>' +
        '</div>' +
      '</div>';
    mountOverlay(d);
    d.querySelector('[data-r="close"]').onclick = () => d.remove();
    d.querySelector('[data-r="refresh"]').onclick = () => { lastSig = ''; scrapeSchedule(); renderDashboard(); d.remove(); showToast('تم تحديث الجدول من مدرستي', 'success'); };
    lastSync = 0; lastSig = ''; setTimeout(() => { try { autoSyncTick(true); } catch (e) {} }, 900);
  }
  function finishSuccess(run) {
    if (limitMsg()) { abortRun(FAR_MSG, 'error', false); return; }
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
    seqRecord(run);
    distRecord(run);
    try {
      const r = getRun() || run, got = r.done || [];
      const want = r.slotId ? addsFor(r.slotId, getCfg()).filter(k => k !== 'none') : [];
      const sx = liveSlots.find(s => s.id === r.slotId); if (sx) { rememberAdds(sx, got.filter(k => ADD_KINDS.some(a => a[0] === k))); forgetChoice(sx.id); }
      const lost = want.filter(k => !got.includes(k)), key = (r.weekKey || currentWeekKey()) + '|' + r.slotId, m = safeParse(getState(K_MISS), {});
      if (lost.length && !got.length) { m[key] = lost.map(k => (ADD_KINDS.find(x => x[0] === k) || [k, k])[1]); setTimeout(() => showToast('حُضّر الدرس، لكن لم يُرفق: ' + m[key].join('، ') + '. أضفه من «تعديل».', 'error'), 1200); }
      else delete m[key];
      setState(K_MISS, JSON.stringify(m));
    } catch (e) {}
    if (c.lesson && !getTemplates().some(t => t.lessonHint === c.lesson)) snapshotTemplateFromRun(run, cfg);
    if (run && run.slotId) {
      const pm = safeParse(getState(K_PREPMAP), {});
      pm[(run.weekKey || currentWeekKey()) + '|' + run.slotId] = Date.now();
      setState(K_PREPMAP, JSON.stringify(pm));
      const slot = liveSlots.find(s => s.id === run.slotId);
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
    const sl0 = liveSlots.find(x => x.id === (run && run.slotId));
    const has = (v) => v && v !== '—';
    const label = sl0 ? [sl0.dayName + ' ' + ((run && run.date) || slotHijriDate(sl0.dayName)) + 'هـ', sl0.periodNum, sl0.subjectName,
      sl0.gradeName + (has(sl0.sectionCode) ? ' / فصل ' + sl0.sectionCode : ''), c.lesson].filter(has).join(' · ') : (c.lesson || 'حصة');
    const b = getBatch() || { total: 1 + queue.length, done: [], failed: 0 };
    b.done.push(label);
    b.ids = (b.ids || []).concat([(run && run.slotId) || '']);
    if (queue.length > 0) {
      setBatch(b);
      setRun(null); setStep(0);
      setState(K_PREP_BUSY, null); setState(K_PREVIEW_WAIT, null);
      runMsg = ''; renderRunBanner();
      showToast('تم حفظ الحصة — جاري الانتقال للحصة التالية (متبقٍ ' + countSessions(queue.length) + ')');
      setTimeout(() => { lastTick = 0; try { autoSyncTick(true); } catch (e) {} }, 1500);
      renderDashboard();
      return;
    }
    setBatch(null);
    abortRun(null);
    lastSig = '';
    renderDashboard();
    queueReport(b, run);
  }

  async function handleLessonPrepFlow() {
    if (getState(K_PREP_BUSY) !== '1' || engineBusy) return;
    if (getState(K_PREVIEW_WAIT) === '1') return;
    const run = getRun();
    if (!run) { abortRun(null); return; }
    const done = liveSlots.find(s => s.id === run.slotId);
    if (done && lessonBtn('حذف الدرس', { date: run.date || slotHijriDate(done.dayName), num: done.periodNum, order: done.periodOrder })) { finishSuccess(run); return; }
    if (run.saveClickedAt && !isLessonPrepStep1() && !isLessonPrepStep2() && !currentBank() && Date.now() - run.saveClickedAt > 1500) { finishSuccess(run); return; }
    if (Date.now() - run.started > (getCfg().maxRunMinutes || 6) * 60000) {
      abortRun('انتهت مهلة التحضير التلقائي. أعد المحاولة.', 'error', false);
      return;
    }
    engineBusy = true;
    try {
      if (currentBank()) await runBankPage(run);
      else if (isLessonPrepStep1()) await runStep1(run);
      else if (isLessonPrepStep2()) await runStep2(run);
    } catch (e) {
      if (!(e instanceof AbortRun)) { console.error('[TD5]', e); const where = (String(e && e.stack || '').match(/at (?:async )?[\w$.]+/g) || []).slice(0, 3).join(' < ');
        patchRun({ lastError: (String(e && e.message || e) + ' ' + where).slice(0, 220) }); }
    } finally {
      engineBusy = false;
    }
  }

  // ---------- استخراج الجدول والتنقل بين الأسابيع ----------
  function findLiveCellLegacy(slot) {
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

  function scrapeTableLegacy() {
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
    extracted.forEach(s => { if (!s.lessonPrepared && prepRecent(pm, wk + '|' + s.id)) s.lessonPrepared = true; });
    if (extracted.length > 0) {
      liveSlots = extracted;
      setState(K_LIVE_SLOTS, JSON.stringify(liveSlots));
    }
    return extracted;
  }


  // ---------- v5.1: قراءة جدول مدرستي الحقيقي (شبكة CSS وليس <table>) ----------
  const PERIOD_WORDS = [['الاولي', 1], ['الثانيه', 2], ['الثالثه', 3], ['الرابعه', 4], ['الخامسه', 5], ['السادسه', 6], ['السابعه', 7], ['الثامنه', 8], ['التاسعه', 9]];
  const GRADE_RE = /((?:ال)?(?:أول|اول|ثاني|ثالث|رابع|خامس|سادس)\s*(?:ابتدائي|متوسط|ثانوي))\s*[-/\\]?\s*([0-9٠-٩A-Za-zأ-ي]+)?/;
  const GRADE_RE_G = new RegExp(GRADE_RE.source, 'g');
  const toLatinDigits = (s) => String(s || '').replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
  let gridCache = { t: 0, val: null };
  let importRequested = false, pendingSig = '', lastSig = '', lastTick = 0, openTries = 0, lastOpenAt = 0, lastOpenUrl = '', attBusy = false;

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
    const t = nrm(toLatinDigits(raw));
    if (/لم(يتم)?(ي)?رصد|غيرمرصود|لميرصد|بانتظارالرصد/.test(t)) return false;
    return /تمرصد|مرصود|تمتحضيرالطلاب|تمرصدالحضور/.test(t);
  };
  function isAttNode(e, box) {
    for (let n = e; n && n !== box; n = n.parentElement) {
      const nn = nrm(n.textContent || '').replace(/^(لميتم|يتم|لم|تم)/, '');
      if (nn.length > 0 && nn.length <= 22 && /^(ي|ت)?رصد|^الحضور|^الغياب|^تحفيز/.test(nn)) return true;
    }
    return false;
  }
  const STATUS_BY_HUE = { green: 'prepared', orange: 'missed', red: 'missed', blue: 'pending', purple: 'active' };
  function pickBest(votes) {
    let best = null;
    Object.keys(votes).forEach(k => { if (!best || votes[k] > votes[best]) best = k; });
    return best;
  }
  // أيقونة الحالة الصغيرة بجانب اسم المادة هي المرجع الأوضح في مدرستي
  function iconVotes(box) {
    const votes = {}; let n = 0;
    box.querySelectorAll('svg, svg *, i, img, span, div, b, strong, p').forEach(e => {
      if (n++ > 140 || isAttNode(e, box)) return;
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
      if (n++ > 80 || e.children.length || isAttNode(e, box)) return;
      const t = (e.textContent || '').trim();
      if (t.length < 2 || t.length > 30 || GRADE_RE.test(t)) return;
      const k = hueClass(parseRGB(getComputedStyle(e).color));
      if (k) votes[k] = (votes[k] || 0) + 1;
    });
    return votes;
  }
  function detectSlotStatus(box, rawTxt) {
    const cell = box && (box.closest('td') || box);
    if (cell && cell.querySelector('.schedule-card.done')) return 'prepared';
    if (cell && cell.querySelector('.schedule-card.waiting')) return 'pending';
    const t = nrm(toLatinDigits(rawTxt));
    if (/لميتم(اعداد|تحضير)|غيرمحضر|لمتحضر|لميحضر/.test(t)) return 'missed';
    if (/بانتظار(التحضير|الاعداد)/.test(t)) return 'pending';
    if (/تم(اعداد|تحضير)(الدرس|الحصه)?|محضره?(?!ين)/.test(t)) return 'prepared';
    let best = pickBest(iconVotes(box));
    if (!best) best = pickBest(textColorVotes(box));
    if (!best) {
      const votes = {};
      [box, box.firstElementChild].forEach(el => {
        if (!el) return;
        const st = getComputedStyle(el);
        if (parseFloat(st.borderTopWidth) >= 1) { const k = hueClass(parseRGB(st.borderTopColor)); if (k) votes[k] = (votes[k] || 0) + 1; }
      });
      best = pickBest(votes);
    }
    return STATUS_BY_HUE[best] || 'pending';
  }

  let scanSource = 'none';
  function buildSlot(dayName, order, cell, box) {
    const lines = String(cell.innerText || cell.textContent || '').split('\n').map(x => x.trim()).filter(Boolean);
    const rawTxt = lines.join(' ');
    const gm = toLatinDigits(rawTxt).match(GRADE_RE);
    const gradeLine = lines.find(l => GRADE_RE.test(l)) || '';
    const subjLine = lines.find(l => l !== gradeLine && !/رصد\s*الحضور/.test(l) && !GRADE_RE.test(l) && /[ء-ي]/.test(l)) || '';
    const subj = (subjLine || (ALL_SAUDI_SUBJECTS.find(x => rawTxt.includes(x)) || 'حصة')).trim();
    const sectionCode = gm && gm[2] ? gm[2].trim() : '—';
    const status = detectSlotStatus(cell, rawTxt);
    const ord = ['', 'الأولى', 'الثانية', 'الثالثة', 'الرابعة', 'الخامسة', 'السادسة', 'السابعة', 'الثامنة', 'التاسعة'][order] || order;
    return {
      slot: {
        id: (dayName + '_' + order + '_' + subj + '_' + sectionCode).replace(/\s+/g, '_'),
        dayName, periodNum: 'الحصة ' + ord, periodOrder: order,
        subjectName: subj,
        gradeName: gm ? gm[1].trim() : '—',
        sectionCode, status, attendanceDone: parseAttendanceDone(rawTxt),
        lessonPrepared: status === 'prepared'
      },
      box: box || cell
    };
  }
  // جدول الابتدائي يكتب الصف وحده («سادس») بلا مرحلة، فنقرأ البطاقة من عناصرها
  const BARE_GRADE = /^(?:الصف\s+)?((?:ال)?(?:أول|اول|ثاني|ثالث|رابع|خامس|سادس))(?![ء-ي])\s*[-\/\\]?\s*(.*)$/;
  function cardSlot(dayName, order, cell, card) {
    const txt = (q) => { const e = card.querySelector(q); return e ? e.textContent.replace(/\s+/g, ' ').trim() : ''; };
    const out = buildSlot(dayName, order, cell, card), v = out.slot;
    const subj = txt('h2'), cls = txt('small'), m = toLatinDigits(cls).match(BARE_GRADE);
    if (m) {
      const school = String(getState(K_SCHOOL) || '');
      const stage = /رابع|خامس|سادس/.test(m[1]) ? 'ابتدائي' : /متوسط/.test(school) ? 'متوسط' : /ثانو/.test(school) ? 'ثانوي' : 'ابتدائي';
      v.gradeName = m[1] + ' ' + stage; v.sectionCode = m[2].trim() || '—';
    } else if (cls) v.sectionCode = cls;
    v.subjectName = subj;
    v.id = (dayName + '_' + order + '_' + subj + '_' + v.sectionCode + (m ? '_' + m[1] : '')).replace(/\s+/g, '_');
    v.attendanceDone = parseAttendanceDone(txt('.badge'));
    if (/نشاط/.test(subj) && !card.classList.contains('done') && !card.classList.contains('waiting')) { v.status = 'missed'; v.lessonPrepared = false; v.activity = true; }
    let box = card; while (box.parentElement && box.parentElement !== cell) box = box.parentElement;
    out.box = box;
    return out;
  }
  function tableScan(root) {
    const out = [];
    for (const tbl of (root || document).querySelectorAll('table')) {
      if (inApp(tbl) || !isVisible(tbl)) continue;
      const rows = Array.from(tbl.rows || []);
      if (rows.length < 3) continue;
      let hdr = null;
      for (const tr of rows) {
        const m = {}; let n = 0;
        Array.from(tr.cells).forEach((c, ci) => {
          const tt = nrm(c.textContent);
          const pw = PERIOD_WORDS.find(p => tt === 'الحصه' + p[0]);
          if (pw) { m[ci] = pw[1]; n++; }
        });
        if (n >= 3) { hdr = m; break; }
      }
      if (!hdr) continue;
      for (const tr of rows) {
        const cells = Array.from(tr.cells);
        let dayName = null;
        for (const c of cells.slice(0, 2)) {
          const tt = nrm(c.textContent);
          const dy = WEEK_DAYS.find(d => d.match.some(mm => nrm(mm) === tt));
          if (dy) { dayName = dy.key; break; }
        }
        if (!dayName) continue;
        cells.forEach((cell, ci) => {
          const order = hdr[ci];
          if (!order) return;
          if (!GRADE_RE.test(cell.textContent || '')) {
            const card = cell.querySelector('.schedule-card');
            if (card && card.querySelector('h2')) out.push(cardSlot(dayName, order, cell, card));
            return;
          }
          let leaf = null;
          cell.querySelectorAll('*').forEach(e => { if (GRADE_RE.test(e.textContent || '') && !Array.from(e.children).some(c2 => GRADE_RE.test(c2.textContent || ''))) leaf = e; });
          let box = leaf || cell;
          while (box.parentElement && box.parentElement !== cell) box = box.parentElement;
          out.push(buildSlot(dayName, order, cell, box));
        });
      }
      if (out.length) break;
    }
    return out;
  }

  function gridScan(force) {
    if (!force && Date.now() - gridCache.t < 1500) return gridCache.val;
    let result = null;
    try { result = gridScanRaw(); } catch (e) { result = null; }
    gridCache = { t: Date.now(), val: result };
    return result;
  }
  function gridScanRaw() {
    const tsl = tableScan();
    if (tsl.length) { scanSource = 'table'; return tsl; }
    scanSource = 'grid';
    const all = Array.from(document.querySelectorAll('div,span,th,td,p,a,strong,b,li'));
    const heads = [], days = [];
    for (const el of all) {
      if (el.children.length > 2 || inApp(el)) continue;
      const raw = (el.textContent || '').trim();
      if (!raw || raw.length > 20) continue;
      const t = nrm(raw);
      const pw = PERIOD_WORDS.find(p => t === 'الحصه' + p[0]);
      if (pw) { if (isVisible(el) && !heads.some(h => h.order === pw[1])) heads.push({ order: pw[1], el, r: el.getBoundingClientRect() }); continue; }
      const dy = WEEK_DAYS.find(d => d.match.some(m => nrm(m) === t));
      if (dy && isVisible(el)) days.push({ key: dy.key, el, r: el.getBoundingClientRect() });
    }
    if (heads.length < 3) return null;
    const headBottom = Math.max.apply(null, heads.map(h => h.r.bottom));
    const dayList = [];
    days.filter(d => d.r.top >= headBottom - 4).forEach(d => { if (!dayList.some(x => x.key === d.key)) dayList.push(d); });
    if (!dayList.length) return null;
    const centers = heads.map(h => h.r.left + h.r.width / 2).sort((a, b) => a - b);
    const diffs = []; for (let i = 1; i < centers.length; i++) diffs.push(centers[i] - centers[i - 1]);
    diffs.sort((a, b) => a - b);
    const colW = diffs.length ? diffs[Math.floor(diffs.length / 2)] : 200;
    const span = (Math.max.apply(null, heads.map(h => h.r.right)) - Math.min.apply(null, heads.map(h => h.r.left)));

    // مجال كل يوم (الصف)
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
      if (t.length > 80 || !GRADE_RE.test(t)) return false;
      if (Array.from(el.children).some(c => GRADE_RE.test(c.textContent || ''))) return false;
      return isVisible(el) && el.getBoundingClientRect().top >= headBottom - 4;
    });
    const out = [], seen = new Set();
    for (const leaf of leaves) {
      let cell = leaf;
      while (cell.parentElement) {
        const par = cell.parentElement;
        const pr = par.getBoundingClientRect();
        if (!pr.width || pr.width > colW * 1.08) break;
        if (((par.textContent || '').match(GRADE_RE_G) || []).length > 1) break;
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

      const lines = String(cell.innerText || cell.textContent || '').split('\n').map(s => s.trim()).filter(Boolean);
      const rawTxt = lines.join(' ');
      const attendanceDone = parseAttendanceDone(rawTxt);
      const gm = toLatinDigits(rawTxt).match(GRADE_RE);
      const gradeLine = lines.find(l => GRADE_RE.test(l)) || '';
      const subjLine = lines.find(l => l !== gradeLine && !/رصد\s*الحضور/.test(l) && !GRADE_RE.test(l) && /[ء-ي]/.test(l)) || '';
      const subj = subjLine || (ALL_SAUDI_SUBJECTS.find(s => rawTxt.includes(s)) || 'حصة');
      const status = detectSlotStatus(cell, rawTxt);
      const periodNum = 'الحصة ' + (['', 'الأولى', 'الثانية', 'الثالثة', 'الرابعة', 'الخامسة', 'السادسة', 'السابعة', 'الثامنة', 'التاسعة'][hd.order] || hd.order);
      const sectionCode = gm && gm[2] ? gm[2].trim() : '—';
      const slot = {
        id: (dayName + '_' + hd.order + '_' + subj + '_' + sectionCode).replace(/\s+/g, '_'),
        dayName, periodNum, periodOrder: hd.order,
        subjectName: subj.trim(),
        gradeName: gm ? gm[1].trim() : '—',
        sectionCode, status, attendanceDone,
        lessonPrepared: status === 'prepared'
      };
      out.push({ slot, box: cell });
    }
    return out.length ? out : null;
  }

  function scrapeSchedule() {
    const g = gridScan(true);
    let extracted;
    if (g) {
      extracted = g.map(x => x.slot);
      const pm = safeParse(getState(K_PREPMAP), {});
      const wk = currentWeekKey();
      extracted.forEach(s => { if (!s.lessonPrepared && s.status !== 'missed' && prepRecent(pm, wk + '|' + s.id)) { s.lessonPrepared = true; s.status = 'prepared'; } });
      stampDates(extracted, wk);
      liveSlots = extracted;
      setState(K_LIVE_SLOTS, JSON.stringify(liveSlots));
    } else {
      extracted = scrapeTableLegacy();
    }
    const real = syncRealWeekDateFromMadrasati();
    if (real) syncOffsetFromRange(real.rawStart);
    return extracted;
  }

  function findLiveCellForSlot(slot) {
    const g = gridScan(true);
    if (g) { const hit = g.find(x => x.slot.id === slot.id) || g.find(x => x.slot.dayName === slot.dayName && x.slot.periodOrder === slot.periodOrder); if (hit) return hit.box; }
    return findLiveCellLegacy(slot);
  }
  const clickTargetOf = (cell) => cell.querySelector('a[href], button') || cell;

  // ---------- أسهم التنقل بين الأسابيع (مزامنة فعلية مع مدرستي) ----------
  async function waitUntilFree(fn, timeout) {
    const t0 = Date.now();
    while (Date.now() - t0 < timeout) { let v = null; try { v = fn(); } catch (e) {} if (v) return v; await sleep(150); }
    return null;
  }
  const metaOf = (el) => [el.getAttribute('aria-label'), el.getAttribute('title'), el.getAttribute('class'), el.id, el.getAttribute('data-testid'), el.getAttribute('alt'), el.innerText]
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
        const m = metaOf(el);
        const hasGlyph = t.length > 0 || el.matches('svg,i,img') || !!el.querySelector('svg,i,img');
        const looksArrow = (t.length <= 3 && hasGlyph) || isPrevMeta(m) || isNextMeta(m) || /arrow|chevron/.test(m);
        if (!looksArrow) return;
        if (extractHijriDates(t).length) return;
        const clickable = el.closest('button,a,[role="button"],[tabindex]') || el;
        if (!found.includes(clickable)) found.push(clickable);
      });
      const uniq = found.filter(a => !found.some(b => b !== a && a.contains(b)));
      if (uniq.length < 2) continue;
      const byPrev = uniq.find(e => isPrevMeta(metaOf(e)));
      const byNext = uniq.find(e => isNextMeta(metaOf(e)));
      if (byPrev && byNext && byPrev !== byNext) return { prev: byPrev, next: byNext, geo: false };
      const withX = uniq.map(e => { const r = e.getBoundingClientRect(); return { e, x: r.left + r.width / 2 }; });
      const L = withX.filter(o => o.x < cx).sort((a, b) => b.x - a.x)[0];
      const R = withX.filter(o => o.x >= cx).sort((a, b) => a.x - b.x)[0];
      let left, right;
      if (L && R) { left = L.e; right = R.e; }
      else { withX.sort((a, b) => a.x - b.x); left = withX[0].e; right = withX[withX.length - 1].e; }
      // الواجهة العربية: السهم الأيمن = الأسبوع السابق (ويُصحَّح تلقائياً ويُتذكَّر إن كان معكوساً)
      const inv = getState('td_v5_arrow_inv') === '1';
      const rightIsPrev = !inv;
      return { prev: rightIsPrev ? right : left, next: rightIsPrev ? left : right, geo: true };
    }
    return null;
  }
  let navBusy = false;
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
      if (wk) { hardClick(wk); await sleep(1800); real = syncRealWeekDateFromMadrasati(true); arrows = real ? findWeekArrows() : null; }
    }
    if (!real) return { ok: false, why: 'norange' };
    if (!arrows) return { ok: false, why: 'noarrows' };
    const before = real.rawStart;
    const first = direction === 'prev' ? arrows.prev : arrows.next;
    let r = await clickAndWait(first, before);
    if (!r) return { ok: false, why: 'noresponse' };
    const wentForward = r.rawStart > before;
    if ((direction === 'prev') === wentForward) {
      // الاتجاه معكوس: تعلّمه، ثم ارجع خطوة وتقدم خطوة في الاتجاه الصحيح
      if (arrows.geo) { const inv = getState('td_v5_arrow_inv') === '1'; setState('td_v5_arrow_inv', inv ? null : '1'); }
      for (let i = 0; i < 2; i++) {
        const cur = (syncRealWeekDateFromMadrasati(true) || {}).rawStart || '';
        const a2 = findWeekArrows();
        if (!a2) break;
        const el = a2[direction];
        const rr = await clickAndWait(el, cur);
        if (!rr) break;
      }
    }
    return { ok: true };
  }
  // زر «الجدول الدراسي»، ثم رابطه في القائمة، ثم «عودة»
  function openScheduleNow() {
    if (getState(K_PREP_BUSY) === '1') return false;
    let b = findBtn(['الجدول الدراسي', 'الجدول المدرسي'], { exact: true });
    if (b) { hardClick(b); return true; }
    const a = Array.from(document.querySelectorAll('a[href*="Schedule/TeacherSchedule"]')).find(x => !inApp(x));
    if (a && !/TeacherSchedule/i.test(location.pathname)) { location.assign(a.href); return true; }
    b = findBtn(['عودة', 'رجوع', 'خروج'], { exact: true });
    if (b) { hardClick(b); return true; }
    return false;
  }
  let weekTry = 0;
  setInterval(() => {
    const w = safeParse(ssGet('td_week'), null);
    if (!w || navBusy) return;
    if (Date.now() - w.t > 30000) return ssSet('td_week', '');
    if (syncRealWeekDateFromMadrasati(true)) { ssSet('td_week', ''); clickWeekArrow(w.d); }
    else if (Date.now() - weekTry > 4000 && Date.now() - w.t > 3000) { weekTry = Date.now(); openScheduleNow(); }
  }, 900);
  async function clickWeekArrow(direction) {
    if (navBusy) return false;
    navBusy = true;
    showToast('جاري الانتقال في مدرستي…', 'info');
    try {
      let res = await stepWeek(direction);
      if (!res.ok && res.why === 'norange') {
        const btn = findBtn(direction === 'prev' ? ['الأسبوع السابق'] : ['الأسبوع التالي'], { exact: true });
        if (btn) { hardClick(btn); await sleep(1500); res = { ok: true }; }
        // لسنا في الجدول: نفتحه ثم نكمل الانتقال تلقائيًا
        else if (openScheduleNow()) { ssSet('td_week', JSON.stringify({ d: direction, t: Date.now() })); showToast('أفتح الجدول الدراسي ثم أنتقل للأسبوع المطلوب…', 'info'); return true; }
      }
      if (!res.ok && res.why === 'noarrows' && !/TeacherSchedule/i.test(location.pathname) && openScheduleNow()) { ssSet('td_week', JSON.stringify({ d: direction, t: Date.now() })); return true; }
      if (!res.ok) {
        showToast(res.why === 'noarrows' ? 'وجدت الأسبوع لكن لم أجد أسهم التنقل في مدرستي — حدّثت الجدول فقط'
          : res.why === 'noresponse' ? 'ضغطت السهم في مدرستي لكنه لم يستجب، جرّب مرة أخرى'
          : 'لم أجد شريط الأسبوع في مدرستي. افتح "الجدول الأسبوعي" ثم أعد المحاولة', 'warn');
      }
      await sleep(1300);
      scrapeSchedule(); renderDashboard();
      await sleep(1700);
      scrapeSchedule(); renderDashboard();
      if (res.ok) showToast('تمت مزامنة الأسبوع مع مدرستي', 'success');
      return res.ok;
    } finally { navBusy = false; }
  }

  // ---------- المزامنة التلقائية مع جدول مدرستي ----------
  function requestImport() { importRequested = true; ssSet('td_auto_nav', '0'); lastOpenAt = 0; }
  function dailyViewActive() {
    for (const el of document.querySelectorAll('div,span,p,h2,h3,h4')) {
      if (el.children.length > 1 || inApp(el)) continue;
      if (nrm(txt(el)) === 'اليومالحالي' && isVisible(el)) return true;
    }
    return false;
  }
  let backAt = 0;
  function pressBack() {
    if (findTopModal()) return false;
    const n = Number(ssGet('td_back_nav') || 0);
    if (n >= 3) return false;
    const b = findBtn(['عودة', 'العودة', 'رجوع'], { exact: true }) || findBtn(['إلغاء'], { exact: true });
    if (!b) return false;
    ssSet('td_back_nav', String(n + 1));
    backAt = Date.now();
    showToast('أعود إلى صفحة الجدول…');
    hardClick(b);
    return true;
  }
  function tryOpenSchedule(manual) {
    if (getAtt()) return;
    if (!manual && /^\/(SystemUser|Auth)\//i.test(location.pathname)) return;
    if (!manual && isAttendanceFlowPage()) return;
    if (isSchoolSelectionPage()) {
      if (manual) showToast('اختر المدرسة وادخل إليها أولاً، وبعدها تقرأ الأداة الأسبوع والجدول تلقائياً', 'warn');
      return;
    }
    if (!manual && ssGet(K_MANUAL_LOCK) === 'minimized' && !importRequested) return;
    if (Date.now() - lastOpenAt < 6000) return;
    const onPrep = isLessonPrepPage();
    if (onPrep && !(manual && getState(K_PREP_BUSY) !== '1')) return;
    const n = Number(ssGet('td_auto_nav') || 0);
    if (!manual && n >= 3) return;
    const weeklyBtn = findBtn(['الجدول الأسبوعي'], { exact: true });
    const dailyBtn = findBtn(['الجدول اليومي'], { exact: true });
    let target = null;
    if (weeklyBtn || dailyBtn) {
      // نحن داخل صفحة الجدول: لا نلمس شيئاً أثناء التحميل، ونبدّل للأسبوعي فقط إذا كان العرض يومياً
      if (dailyViewActive() && weeklyBtn) target = weeklyBtn;
    } else {
      target = onPrep ? null : findScheduleLink();
      // لا يظهر زر الجدول: «عودة» أو «إلغاء» يعيدنا إلى صفحة فيها الزر
      if (!target && manual && manual !== 'noBack' && pressBack()) { lastOpenAt = Date.now(); return; }
      if (!target && onPrep) target = findScheduleLink(); // مسار التنقل أعلى الصفحة
      if (!target && !onPrep && Date.now() - (window.__tdMenuAt || 0) > 8000) {
        const menu = findBtn(['المقررات والمصادر', 'المقررات']);
        if (menu && !ATT_BLOCK_RE.test(nrm(getControlLabel(menu)))) { window.__tdMenuAt = Date.now(); hardClick(menu); return; }
      }
    }
    if (target) { lastOpenAt = Date.now(); ssSet('td_auto_nav', String(n + 1)); hardClick(target); }
  }
  async function ensureWeekStart(target) {
    let last = '';
    for (let i = 0; i < 24; i++) {
      const real = syncRealWeekDateFromMadrasati(true);
      if (!real) return false;
      if (real.rawStart === target) return true;
      const dir = real.rawStart > target ? 'prev' : 'next';
      if (last && dir !== last) return false; // لا نتأرجح بين أسبوعين
      last = dir;
      const r = await stepWeek(dir);
      if (!r.ok) return false;
      await sleep(900);
    }
    return false;
  }
  // الأسبوع المطلوب: ما اختاره المعلم أو يعمل عليه اليوم، وإلا أسبوع أقرب يوم دوام
  const K_PIN = 'td_v5_weekpin';
  function nearestSunday() {
    const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - d.getDay() + (d.getDay() >= 5 ? 7 : 0));
    for (let i = 0; i < 10; i++) {
      if (!WEEK_DAYS.every(w => { const x = new Date(d); x.setDate(d.getDate() + w.offset); return !!getHolidayForDate(formatHijriDate(x), getCfg()); })) break;
      d.setDate(d.getDate() + 7);
    }
    return d;
  }
  const getPin = () => { const x = safeParse(getState(K_PIN), null); return x && x.day === new Date().toDateString() ? x.week : ''; };
  const pinWeek = (week) => { const w = week || (syncRealWeekDateFromMadrasati(true) || {}).rawStart; if (w) setState(K_PIN, JSON.stringify({ week: w, day: new Date().toDateString() })); };
  const targetWeek = () => getPin() || normHijri(formatHijriDate(nearestSunday()));
  let aligned = false, aligning = false, userClickAt = 0, seenWeek = '';
  // ضغطة المعلم بنفسه على أسهم مدرستي تُعدّ اختيارًا للأسبوع
  document.addEventListener('click', (e) => { if (e.isTrusted && !inApp(e.target) && gridScan(true)) userClickAt = Date.now(); }, true);
  function weekGuard() {
    const real = syncRealWeekDateFromMadrasati(true); if (!real) return false;
    if (aligning || navBusy || autoBusy) return aligning;
    if (seenWeek && real.rawStart !== seenWeek && Date.now() - userClickAt < 8000) { pinWeek(real.rawStart); aligned = true; }
    seenWeek = real.rawStart;
    if (aligned || (ssGet(K_UI_MODE) || 'minimized') !== 'full') return false;
    aligned = true;
    const want = targetWeek(); if (want === real.rawStart) return false;
    aligning = true;
    showToast(getPin() ? 'أعود إلى الأسبوع الذي تعمل عليه…' : 'أنتقل إلى أسبوع أقرب يوم دوام…');
    ensureWeekStart(want).finally(async () => { await sleep(500); seenWeek = (syncRealWeekDateFromMadrasati(true) || {}).rawStart || ''; aligning = false; lastSig = ''; scrapeSchedule(); renderDashboard(); });
    return true;
  }
  let resumeBusy = false;
  // بعد الحفظ تعرض المنصة الجدول اليومي (حصص اليوم فقط): ننتقل للأسبوعي قبل متابعة القائمة
  const XP_WEEKLY = '//*[@id="main-content"]/div[2]/div/div/div[2]/div[2]/ul/li[2]/a';
  let weeklyAt = 0;
  const XP_SCHEDULE = '//*[@id="mainPage"]/div/div[2]/div/div[1]/a';
  function goWeekly() {
    const page = nrm(txt(document.querySelector('#main-content') || document.body));
    // صفحة «إدارة الحصص»: نرجع أولاً بزر «الجدول الدراسي»
    const whole = nrm(txt(document.body).replace(txt(document.getElementById('td-app')), ''));
    if (whole.includes(nrm('إدارة الحصص')) && whole.includes(nrm('الجدول الدراسي'))) {
      if (Date.now() - weeklyAt < 5000) return true;
      let back = findBtn(['الجدول الدراسي'], { exact: true });
      if (!back) {
        const el = document.evaluate(XP_SCHEDULE, document, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null).singleNodeValue;
        if (el && isVisible(el) && nrm(getControlLabel(el)).includes(nrm('الجدول'))) back = el;
      }
      if (!back) return false;
      weeklyAt = Date.now(); hardClick(back); return true;
    }
    if (!page.includes(nrm('الجدول اليومي للمعلم')) && !dailyViewActive()) return false;
    if (Date.now() - weeklyAt < 5000) return true;
    let btn = findBtn(['الجدول الأسبوعي']);
    if (!btn) {
      const el = document.evaluate(XP_WEEKLY, document, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null).singleNodeValue;
      if (el && isVisible(el) && nrm(getControlLabel(el)).includes(nrm('الأسبوعي'))) btn = el;
    }
    if (!btn) return false;
    weeklyAt = Date.now();
    hardClick(btn);
    return true;
  }
  function resumeQueue() {
    if (resumeBusy || getAtt() || getState(K_PREP_BUSY) === '1') return false;
    const q0 = getQueue();
    if (!q0.length || isLessonPrepPage() || isSchoolSelectionPage()) return false;
    if (directBusy) return;
    resumeBusy = true;
    (async () => {
      try {
        if (goWeekly()) return;
        if (!gridScan(true)) { tryOpenSchedule(true); return; }
        if (q0[0].weekStart) { await ensureWeekStart(q0[0].weekStart); scrapeSchedule(); await sleep(500); }
        const cur = getQueue();
        const prepared = safeParse(getState(K_PREPMAP), {});
        while (cur.length && prepared[currentWeekKey() + '|' + cur[0].slotId]) cur.shift();
        saveQueue(cur);
        if (!cur.length) { const b = getBatch(); if (b) { setBatch(null); queueReport(b, null); } return; }
        const item = cur[0];
        const started = startSlotPreparation(item.slotId, item.templateId);
        if (started) cur.shift(); // الإزالة هنا وفي setQueueHead للعنصر نفسه
        else if (gridScan(true)) { item.fail = (item.fail || 0) + 1; if (item.fail >= 3) { cur.shift(); const b = getBatch(); if (b) { b.failed = (b.failed || 0) + 1; setBatch(b); } showToast('تعذّر فتح إحدى الحصص فتم تخطيها', 'warn'); } }
        saveQueue(cur);
        if (!cur.length && getState(K_PREP_BUSY) !== '1') { const b = getBatch(); if (b) { setBatch(null); queueReport(b, null); } }
      } finally { resumeBusy = false; }
    })();
    return true;
  }
  function autoSyncTick(fast) {
    if (getState(K_PREP_BUSY) === '1') aligned = false;
    if (getState(K_PREP_BUSY) === '1' || document.hidden) return;
    if (Date.now() - lastTick < (fast ? 500 : 1200)) return;
    lastTick = Date.now();
    if (resumeQueue()) return;
    const g = gridScan(true);
    if (!g) aligned = false;
    if (g) {
      ssSet('td_back_nav', '0');
      if (weekGuard()) return;
      const range = syncRealWeekDateFromMadrasati(true);
      const sig = (range ? range.rawStart : '') + '|' + JSON.stringify(g.map(x => [x.slot.id, x.slot.status, x.slot.attendanceDone]));
      if (sig !== lastSig) { lastSig = sig; scrapeSchedule(); renderDashboard(); }
      if (!ssGet('td_auto_shown') && ssGet(K_MANUAL_LOCK) !== 'minimized' && !isLessonPrepPage()) { ssSet('td_auto_shown', '1'); applyUiMode('full'); }
      return;
    }
    if (getAtt() || isSchoolSelectionPage()) return;
    if (getCfg().autoOpenSchedule !== false) tryOpenSchedule();
  }

  // ---------- نصوص تربوية ----------
  function countSessions(n) {
    n = Number(n) || 0;
    if (n === 1) return 'حصة واحدة';
    if (n === 2) return 'حصتان';
    if (n >= 3 && n <= 10) return n + ' حصص';
    return n + ' حصة';
  }

  // ---------- رسائل الخطأ وسبب التأخير ----------
  const LATE_REASONS = { site: 'خلل في الموقع', net: 'انقطاع الإنترنت', forgot: 'نسيان التحضير في وقته' };
  const LATE_WORDS = { site: ['خلل', 'تقني', 'تعليق', 'الموقع'], forgot: ['نسيان', 'نسيت'], net: ['انقطاع', 'انترنت', 'الاتصال'] };

  function findErrorToast() {
    const sel = '[role="alert"],[class*="toast"],[class*="Toast"],[class*="snack"],[class*="notif"],[class*="alert"],[class*="message"],[class*="error"]';
    for (const el of document.querySelectorAll(sel)) {
      if (inApp(el) || !isVisible(el)) continue;
      const t = txt(el).replace(/\s+/g, ' ').trim();
      if (t.length < 4 || t.length > 260) continue;
      const n = nrm(t);
      if (/^خطا|خطا|يرجي|فشل|لايمكن|مطلوب|حدثخطا/.test(n)) return { el, text: t, norm: n };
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
      let n = ta;
      for (let i = 0; i < 8 && n.parentElement; i++) { n = n.parentElement; if (n.querySelectorAll('button').length >= 2) return n; }
    }
    return null;
  }
  function askLateReason(platformMsg) {
    return new Promise((resolve) => {
      const old = document.getElementById('td-dialog'); if (old) old.remove();
      const p = palette();
      const d = document.createElement('div');
      d.id = 'td-dialog';
      d.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:rgba(15,23,42,.55);display:flex;align-items:center;justify-content:center;padding:14px;font-family:Tajawal,Segoe UI,sans-serif;direction:rtl;';
      const btn = 'border:1px solid ' + p.brand + ';background:' + p.surfaceSoft + ';color:' + p.brandDark + ';border-radius:9px;padding:9px 12px;font-weight:700;font-size:13px;cursor:pointer;text-align:right;';
      d.innerHTML =
        '<div style="background:' + p.surface + ';color:' + p.text + ';border-radius:14px;max-width:460px;width:100%;padding:16px;box-shadow:0 20px 50px rgba(0,0,0,.35);max-height:92dvh;overflow:auto;">' +
          '<div style="font-weight:800;font-size:15px;color:' + p.brandDark + ';margin-bottom:6px;">سبب التأخر في التحضير</div>' +
          '<div style="font-size:12px;color:' + p.muted + ';margin-bottom:10px;">رسالة مدرستي: ' + escHtml(platformMsg) + '</div>' +
          '<div style="display:grid;gap:7px;">' +
            Object.keys(LATE_REASONS).map(k => '<button type="button" data-late="' + k + '" style="' + btn + '">' + LATE_REASONS[k] + '</button>').join('') +
            '<button type="button" id="td-late-other" style="' + btn + '">أخرى (تُذكر)</button>' +
          '</div>' +
          '<textarea id="td-late-text" rows="3" maxlength="160" placeholder="اكتب السبب هنا" style="display:none;margin-top:10px;width:100%;box-sizing:border-box;border:1px solid ' + p.border + ';border-radius:9px;padding:8px;background:' + p.surface + ';color:' + p.text + ';font-family:inherit;font-size:13px;"></textarea>' +
          '<div style="display:flex;gap:8px;margin-top:10px;">' +
            '<button type="button" id="td-late-send" style="flex:1;background:' + p.brand + ';color:#fff;border:none;border-radius:9px;padding:10px;font-weight:800;font-size:13px;cursor:pointer;">حفظ وإرسال للموافقة</button>' +
            '<button type="button" id="td-late-cancel" style="border:1px solid ' + p.red + ';background:' + p.surface + ';color:' + p.red + ';border-radius:9px;padding:10px 14px;font-weight:700;font-size:13px;cursor:pointer;">إلغاء</button>' +
          '</div>' +
        '</div>';
      mountOverlay(d);
      const ta = d.querySelector('#td-late-text');
      d.querySelectorAll('[data-late]').forEach(b => b.onclick = () => { ta.style.display = 'none'; ta.value = LATE_REASONS[b.getAttribute('data-late')]; ta.dataset.key = b.getAttribute('data-late'); d.querySelectorAll('[data-late],#td-late-other').forEach(x => { x.style.outline = x === b ? '2px solid ' + p.brand : 'none'; }); });
      d.querySelector('#td-late-other').onclick = (e) => { ta.value = ''; ta.dataset.key = ''; ta.style.display = 'block'; d.querySelectorAll('[data-late]').forEach(x => { x.style.outline = 'none'; }); e.target.style.outline = '2px solid ' + p.brand; ta.focus(); };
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
    } else {
      engineSay('مدرستي تسأل عن سبب التأخر — بانتظار اختيارك');
      reason = await askLateReason(platformMsg);
    }
    if (!reason) { if (!opts.noGuard) abortRun('تم إيقاف التحضير عند سؤال سبب التأخر', 'warn', false); return false; }
    reason.text = reason.text.slice(0, 160);
    if (!opts.noGuard) guard();
    engineSay('تعبئة سبب التأخر: ' + reason.text);
    const D = () => (dlg.isConnected ? dlg : (findLateDialog() || dlg));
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
    await sleep(500);
    const btns = () => Array.from(D().querySelectorAll('button,a,[role="button"],input[type="submit"]')).filter(isVisible);
    const lbl = (b) => nrm(getControlLabel(b));
    const first = btns().find(b => /حفظ|تاكيد|موافق|اعتماد/.test(lbl(b)) && !/الغاء|اغلاق/.test(lbl(b))) || btns().find(b => /ارسال/.test(lbl(b)));
    if (first) hardClick(first);
    const alreadySent = first && /ارسال/.test(lbl(first));
    await sleep(1400);
    if (!alreadySent) {
      const send = findBtn(['إرسال للموافقة', 'ارسال للموافقة', 'إرسال', 'ارسال'], {});
      if (send) { engineSay('إرسال للموافقة…'); hardClick(send); }
    }
    const done = opts.doneFn || (() => !isLessonPrepStep2());
    if (opts.noGuard) return !!(await waitUntilFree(() => done() || null, 12000));
    return !!(await waitFor(() => done(), 15000));
  }

  // ---------- حفظ الدرس مع التحقق ومعالجة الأخطاء ----------
  async function saveLesson(run, cfg) {
    let lastMsg = '', lastText = '';
    for (let attempt = 1; attempt <= 4; attempt++) {
      guard();
      patchRun({ saveAttempts: attempt });
      await waitFor(() => !findErrorToast(), 6000, 200);
      const save = findBtn(['حفظ وإنهاء', 'حفظ وانهاء']);
      if (!save) { engineSay('لم أجد زر «حفظ وإنهاء»'); return false; }
      setStep(5);
      engineSay(attempt === 1 ? 'حفظ وإنهاء الدرس…' : 'إعادة محاولة الحفظ (' + attempt + ' من 4)…');
      patchRun({ saveClickedAt: Date.now() });
      hardClick(save);
      await sleep(500);
      const out = await waitFor(() => {
        if (!isLessonPrepStep2() || Array.from(document.querySelectorAll('[role="alert"],[class*="toast"],[class*="Toast"]'))
          .some(el => !inApp(el) && isVisible(el) && nrm(txt(el)).includes(nrm('تم إعداد الدرس بنجاح')))) return { ok: true };
        const late = findLateDialog(); if (late) return { late };
        const er = findErrorToast(); if (er) return { err: er };
        return null;
      }, 15000, 150);
      if (!out) continue;
      if (out.ok) { await sleep(900); if (!limitMsg()) return true; }
      if (limitMsg()) { abortRun(FAR_MSG, 'error', false); return false; }
      if (out.late) { if (await handleLateReason(out.late, cfg)) return true; if (getState(K_PREP_BUSY) !== '1') return false; continue; }
      if (out.err) {
        lastMsg = out.err.norm; lastText = out.err.text.slice(0, 120);
        engineSay('رسالة الموقع: ' + out.err.text);
        if (/هدف|اهداف/.test(out.err.norm)) {
          const n = await selectObjectives(cfg);
          engineSay('تم تحديد ' + n + ' هدف — إعادة الحفظ');
        } else if (/محتوي/.test(out.err.norm)) {
          await ensureContent(Object.assign({}, getRun() || run, { contentClicked: false }));
        } else if (/تاخ/.test(out.err.norm)) {
          const late = findLateDialog();
          if (late && await handleLateReason(late, cfg)) return true;
        }
        await sleep(900);
      }
    }
    // رفض الحفظ لعدم وجود تكليف: أعد اختيار الإثراء مرة واحدة
    const now = getRun() || run;
    if (!now.assignRetry && /اثراء|واجب|نشاط|اختبار|يتعين/.test(lastMsg)) {
      patchRun({ assignRetry: true, assignDone: false, done: [], tried: [], step2Runs: 0 });
      return false;
    }
    abortRun('تعذّر الحفظ تلقائياً.' + (lastText ? ' رسالة المنصة: ' + lastText : ' لم تظهر رسالة من المنصة.'), 'error', false);
    return false;
  }

  // الحصة التي بدأ تحضيرها لا تبقى في قائمة الانتظار
  function setQueueHead(id) { const q = getQueue(); if (q.length && q[0].slotId === id) { q.shift(); saveQueue(q); } }
  function startSlotPreparation(slotId, templateId) {
    if (directBusy) return false;
    const slot = liveSlots.find(s => s.id === slotId);
    if (!slot) return false;
    const cfg = getCfg();
    const m = resolveCurriculumMatch(slot, slotHijriDate(slot.dayName), cfg);
    if (m.reason === 'holiday') {
      showToast('تم تخطي الحصة لأن هذا اليوم ' + m.label, 'warn');
      return true;
    }
    if (!slot.lessonPrepared && isOut(slot)) { showToast(FAR_MSG, 'warn'); return true; }
    const cell = findLiveCellForSlot(slot);
    if (!cell) {
      if (goWeekly()) { showToast('انتقلت إلى الجدول الأسبوعي، أعد المحاولة', 'warn'); return false; }
      const onTable = !!gridScan(true);
      if (onTable) { showToast('لم أجد الحصة في هذا الأسبوع من الجدول', 'warn'); return false; }
      // لسنا في الجدول: تُحفظ الحصة في القائمة ويُستأنف تحضيرها بعد الوصول إليه
      const q = getQueue();
      if (!q.some(i => i.slotId === slotId)) {
        const rg = syncRealWeekDateFromMadrasati(true);
        q.unshift({ slotId, templateId: templateId || null, weekStart: rg ? rg.rawStart : null });
        saveQueue(q);
        if (!getBatch()) setBatch({ total: q.length, done: [], failed: 0 });
      }
      ssSet('td_back_nav', '0');
      showToast('جاري فتح الجدول ثم أبدأ التحضير…');
      tryOpenSchedule(true);
      return false;
    }
    ssSet('td_back_nav', '0');
    setQueueHead(slot.id);
    setRun({ slotId: slot.id, templateId: templateId || null, started: Date.now(), tried: [], assignDone: false, ctx: {}, weekKey: currentWeekKey(), date: slotHijriDate(slot.dayName) });
    setState(K_CURRENT_SLOT, slot.id);
    setState(K_PREP_BUSY, '1');
    setStep(1);
    applyUiMode('full');
    engineSay('فتح الحصة ' + slot.subjectName + ' من الجدول…');
    hardClick(clickTargetOf(cell));
    (async () => {
      try {
        const prepBtn = await waitFor(() => findBtn(['إعداد الدرس', 'اعداد الدرس', 'قم بإعداد الدرس', 'تحضير الدرس']), 8000, 250);
        if (prepBtn) { learnFromPage(); hardClick(prepBtn); }
      } catch (e) {}
    })();
    return true;
  }

  // ---------- تعديل/حذف الدرس (يستمر بعد انتقال الصفحة) ----------
  const K_ACT = 'td_v5_action';
  const getAct = () => { const a = safeParse(getState(K_ACT), null); return a && Date.now() - a.ts < 60000 ? a : null; };
  const setAct = (a) => setState(K_ACT, a ? JSON.stringify(a) : null);
  const dateKey = (v) => normHijri(toLatinDigits(String(v || '')).trim());

  // نافذة تأكيد خاصة بالأداة (المنصة تستبدل window.confirm فلا يعمل)
  function askDelete(name) {
    return new Promise(resolve => {
      const d = document.createElement('div');
      d.id = 'td-dialog'; d.dir = 'rtl';
      d.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center;font-family:Tahoma,sans-serif;';
      d.innerHTML = '<div style="background:#fff;color:#1f2937;border-radius:12px;width:min(92vw,420px);overflow:hidden;">' +
        '<div style="padding:16px 20px;font-size:18px;font-weight:800;border-bottom:1px solid #e5e7eb;">حذف الدرس</div>' +
        '<div style="padding:18px 20px;font-size:14px;line-height:1.9;">هل أنت متأكد من حذف الدرس؟<br><b style="display:block;white-space:pre-line;max-height:40vh;overflow:auto;">' + escHtml(name) + '</b></div>' +
        '<div style="padding:14px 20px;display:flex;gap:10px;border-top:1px solid #e5e7eb;">' +
        '<button type="button" data-yes="1" style="background:#1d8354;color:#fff;border:0;border-radius:8px;padding:9px 24px;font-weight:800;cursor:pointer;">نعم</button>' +
        '<button type="button" data-yes="0" style="background:#d92d20;color:#fff;border:0;border-radius:8px;padding:9px 24px;font-weight:800;cursor:pointer;">لا</button></div></div>';
      d.addEventListener('click', e => { const b = e.target.closest('[data-yes]'); if (b) { d.remove(); resolve(b.dataset.yes === '1'); } });
      document.body.appendChild(d);
    });
  }
  // تقارير الطلاب: تُفتح من مدرستي نفسها فتكون مطابقة لها
  function studentReports() {
    const a = Array.from(document.querySelectorAll('a[href]')).map(x => x.getAttribute('href') || '')
      .map(h => h.match(/\/(?:Teacher\/Subjects\/Index|SchoolManagment\/Actions\/Teacher)\/([0-9A-Fa-f]{16,})/)).find(Boolean);
    if (a) ssSet('td_school_key', a[1]);
    const key = a ? a[1] : ssGet('td_school_key');
    const d = document.createElement('div');
    d.id = 'td-dialog'; d.dir = 'rtl';
    d.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center;font-family:Tahoma,sans-serif;';
    const item = (k, t, sub) => '<button type="button" data-rep="' + k + '" style="display:block;width:100%;text-align:right;background:#f8fafc;color:#1f2937;border:1px solid #d1d5db;border-radius:10px;padding:12px 16px;margin-bottom:8px;cursor:pointer;font-size:14px;font-weight:800;">' + t + '<div style="font-weight:400;font-size:12px;color:#64748b;margin-top:2px;">' + sub + '</div></button>';
    d.innerHTML = '<div style="background:#fff;color:#1f2937;border-radius:12px;width:min(92vw,420px);padding:16px 18px;">' +
      '<div style="font-size:17px;font-weight:800;margin-bottom:12px;">تقارير الطلاب</div>' +
      item('att', 'الحضور والغياب', 'ملخص كل طالب: الحضور والغياب والتأخير') +
      item('grade', 'سجل متابعة الفصل', 'اختر المقرر والفصل، وفيه تصدير Excel') +
      item('final', 'سجل الرصد النهائي', 'مجموع الدرجات لكل طالب') +
      '<button type="button" data-rep="" style="border:0;background:none;color:#64748b;cursor:pointer;padding:6px;">إغلاق</button></div>';
    d.addEventListener('click', e => {
      const b = e.target.closest('[data-rep]');
      if (!b && e.target !== d) return;
      d.remove();
      const k = b && b.dataset.rep;
      if (k === 'grade') location.href = '/Gradebook';
      else if (k === 'final') location.href = '/Gradebook/Gradebooks/FinalExport';
      else if (k === 'att') {
        if (key) location.href = '/TeachersReports/Students/AttendanceReport/' + key;
        else showToast('ادخل المدرسة أولاً ثم أعد المحاولة', 'warn');
      }
    });
    document.body.appendChild(d);
  }
  // حصة من المدرسة الأخرى: نؤكد الحذف أولًا، ثم ننتقل وننفذ
  async function otherAction(sid, id, act) {
    if (act === 'att' && canDirect()) return attRoster(sid, id);
    if (getState(K_PREP_BUSY) === '1') return showToast('انتظر حتى ينتهي التحضير، أو أوقفه', 'warn');
    if (act === 'delete') {
      const sc = schoolList().find(v => sidOf(v.u) === sid), all = safeParse(getState(K_ALL), {}), real = syncRealWeekDateFromMadrasati();
      const x = real && all[sid] && all[sid].weeks && all[sid].weeks[normHijri(real.rawStart)];
      const v = x && x.slots.find(y => y.id === id); if (!v) return;
      if (!(await askDelete(v.subjectName + ' · ' + v.gradeName + ' ' + v.sectionCode + ' · ' + v.dayName + ' · ' + v.periodNum + ' · ' + (sc ? shortSchool(sc.n) : '')))) return;
      return deleteMany([{ sid, slot: v }]);
    }
    if (act === 'quick' && canDirect()) {
      const all = safeParse(getState(K_ALL), {}), real = syncRealWeekDateFromMadrasati();
      const w = all[sid] && all[sid].weeks && all[sid].weeks[normHijri(real.rawStart)], slot = w && w.slots.find(v => v.id === id);
      if (slot) return quickDirect([{ sid, slot }]);
    }
    goSchool(sid, id, act);
  }
  async function lessonAction(slotId, kind, confirmed) {
    const slot = liveSlots.find(s => s.id === slotId);
    if (!slot || getAct() || document.getElementById('td-dialog')) return;
    if (getState(K_PREP_BUSY) === '1') { showToast('أوقف التحضير الجاري أولاً', 'warn'); return; }
    const date = slotHijriDate(slot.dayName);
    const name = slot.subjectName + ' · ' + slot.gradeName + ' ' + slot.sectionCode + ' · ' + slot.dayName + ' ' + date + ' · ' + slot.periodNum;
    if (kind === 'delete' && !confirmed) {
      if (!(await askDelete(name))) return;
      return deleteMany([{ sid: sidNow() || (weekCtx() || {}).sid, slot }]);
    }
    const cell = findLiveCellForSlot(slot);
    if (!cell) { showToast('افتح الجدول الدراسي ثم أعد المحاولة', 'warn'); tryOpenSchedule(true); return; }
    if (kind === 'edit') { ssSet(K_MANUAL_LOCK, 'minimized'); applyUiMode('minimized'); }
    setAct({ kind, slotId, num: slot.periodNum, order: slot.periodOrder, date, week: currentWeekKey(), ts: Date.now() });
    hardClick(clickTargetOf(cell));
  }
  // يعيد زر الحصة المطلوبة فقط (رقم الحصة والتاريخ)
  function lessonBtn(label, a) {
    const shown = toLatinDigits(txt(document.body)).match(/14\d\d\/\d{1,2}\/\d{1,2}\s*-\s*20\d\d/);
    if (!shown || dateKey(shown[0].split('-')[0]) !== dateKey(a.date)) return null;
    const hits = Array.from(document.querySelectorAll('button,a,.btn,[role="button"]')).filter(b => {
      if (inApp(b) || !isVisible(b) || !nrm(getControlLabel(b)).includes(nrm(label))) return false;
      let box = b.parentElement;
      while (box && !nrm(txt(box)).includes(nrm('الحصة'))) box = box.parentElement;
      if (!box || !nrm(txt(box)).includes(nrm(a.num))) return false;
      learnPeriodTime(a.order, txt(box));
      return true;
    });
    return hits.length === 1 ? hits[0] : null;
  }
  // يغطي الشاشة أثناء الحذف فلا تظهر صفحات المنصة، ويتحقق من الخادم قبل إعلان النجاح
  function coverText(t, spin) {
    let c = document.getElementById('td-cover');
    const host = document.getElementById('td-app') || document.body;
    if (!c) { c = document.createElement('div'); c.id = 'td-cover'; c.setAttribute('role', 'status'); }
    if (c.parentElement !== host) host.appendChild(c);
    c.style.cssText = 'position:fixed;inset:0;z-index:2147483646;display:flex;align-items:center;justify-content:center;background:rgba(241,245,249,.98);direction:rtl;font:800 20px Tahoma,Arial,sans-serif;color:#0b5563;';
    const html = '<div style="text-align:center">' + (spin ? '<div style="width:46px;height:46px;margin:0 auto 14px;border-radius:50%;border:5px solid #cbd5e1;border-top-color:#0d9488"></div>' : '') + t + '</div>';
    if (c.dataset.t !== t) { c.dataset.t = t; c.innerHTML = html; const r = c.firstChild.firstChild; if (spin && r.animate) r.animate([{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }], { duration: 800, iterations: Infinity }); }
  }
  let checking = false;
  function deleteCover() {
    const d = safeParse(ssGet('td_deleting'), null); if (!d) return;
    const end = (msg, ms) => { ssSet('td_deleting', ''); coverText(msg, false); setTimeout(() => { const c = document.getElementById('td-cover'); if (c) c.remove(); redraw(); }, ms); };
    if (Date.now() - d.t > 30000) return end(d.sent ? 'أُرسل أمر الحذف. تحقّق من الجدول.' : 'لم يكتمل الحذف. أعد المحاولة.', 2600);
    coverText('جاري حذف الدرس…', true);
    if (!d.sent || !d.q || !d.sid || checking || Date.now() - d.sent < 800) return;
    checking = true;
    fetchSlots(d.sid, d.q).then(slots => {
      const v = slots.find(x => x.id === d.slotId);
      if (!ssGet('td_deleting') || !v || v.lessonPrepared) return;
      const mine = liveSlots.find(x => x.id === d.slotId);
      if (mine) { mine.lessonPrepared = false; mine.status = 'pending'; setState(K_LIVE_SLOTS, JSON.stringify(liveSlots)); }
      end('✅ تم حذف الدرس', 1600);
    }).catch(() => {}).then(() => { checking = false; });
  }
  setInterval(() => { try { deleteCover(); } catch (e) {} }, 500);
  function actionTick() {
    const a = safeParse(getState(K_ACT), null);
    if (!a) return;
    if (!getAct()) { setAct(null); ssSet('td_deleting', ''); const c = document.getElementById('td-cover'); if (c) c.remove(); showToast('لم يكتمل الإجراء. أكمله يدوياً من صفحة الدرس.', 'warn'); return; }
    if (a.clicked) {
      const yes = Array.from(document.querySelectorAll('button,a,.btn')).find(b => {
        if (inApp(b) || !isVisible(b) || nrm(getControlLabel(b)) !== nrm('نعم')) return false;
        let box = b.parentElement;
        for (let i = 0; box && i < 5; i++, box = box.parentElement) if (nrm(txt(box)).includes(nrm('من حذف الدرس'))) return true;
        return false;
      });
      if (!yes) return;
      setAct(null);
      hardClick(yes);
      const pm = safeParse(getState(K_PREPMAP), {});
      delete pm[a.week + '|' + a.slotId];
      distForget(a.week + '|' + a.slotId);
      setState(K_PREPMAP, JSON.stringify(pm));
      const d = safeParse(ssGet('td_deleting'), null); if (d) { d.sent = Date.now(); ssSet('td_deleting', JSON.stringify(d)); }
      return;
    }
    const btn = lessonBtn(a.kind === 'delete' ? 'حذف الدرس' : 'تعديل محتويات الدرس', a);
    if (!btn) return;
    if (a.kind === 'delete') setAct(Object.assign(a, { clicked: true })); else setAct(null);
    hardClick(btn);
  }

  // ---------- حد السبعة أيام ----------
  const K_TIMES = 'td_v5_times';
  const PERIOD_STARTS = ['07:00', '07:50', '08:40', '10:00', '10:50', '11:40', '12:30', '13:15', '14:00'];
  function learnPeriodTime(order, text) {
    const m = toLatinDigits(text).match(/(\d{1,2}):(\d\d)\s*([صم])/);
    if (!m || !order) return;
    const t = safeParse(getState(K_TIMES), {});
    t[order] = ((m[3] === 'م' && +m[1] < 12) ? +m[1] + 12 : +m[1]) + ':' + m[2];
    setState(K_TIMES, JSON.stringify(t));
    const real = safeParse(getState('td_v5_times_real'), {});
    real[order] = t[order];
    setState('td_v5_times_real', JSON.stringify(real));
  }
  const startCache = new Map();
  function slotStart(slot) {
    const want = dateKey(slot.hdate || slotHijriDate(slot.dayName));
    const hm = (safeParse(getState(K_TIMES), {})[slot.periodOrder] || PERIOD_STARTS[slot.periodOrder - 1] || '07:00').split(':');
    const key = want + '|' + hm.join(':') + '|' + new Date().toDateString();
    if (startCache.has(key)) return startCache.get(key);
    let found = null;
    for (let k = 0; k <= 240 && found === null; k++) {
      const d = new Date(); d.setDate(d.getDate() + (k % 2 ? (k + 1) / 2 : -k / 2)); d.setHours(+hm[0], +hm[1], 0, 0);
      if (dateKey(formatHijriDate(d)) === want) found = d.getTime();
    }
    startCache.set(key, found);
    return found;
  }
  const WEEK_MS = 7 * 86400000; // المنصة تحسبها بالساعة: من الآن حتى وقت بدء الحصة
  const isTooFar = (slot) => { const t = slotStart(slot); return t !== null && t - Date.now() > WEEK_MS; };
  const nearLimit = (slot) => { const t = slotStart(slot); return t !== null && t - Date.now() > WEEK_MS - 2 * 3600000; };
  // غير قابلة: انتهى وقتها (45 دقيقة) أو موعدها بعد أكثر من 7 أيام
  const isOut = (slot) => { const t = slotStart(slot); return t !== null && (t + 45 * 60000 < Date.now() || isTooFar(slot)); };
  function applyBlocked() {
    liveSlots.forEach(s => {
      if (s.autoBlocked) { s.status = 'pending'; s.autoBlocked = false; }
      if (!s.lessonPrepared && s.status !== 'missed' && isOut(s)) { s.status = 'missed'; s.autoBlocked = true; }
    });
    const bad = new Set(liveSlots.filter(s => s.status === 'missed' || isHolidaySlot(s)).map(s => s.id));
    const ids = getSelectedIds(), ok = ids.filter(id => !bad.has(id));
    if (ok.length !== ids.length) saveSelectedIds(ok);
  }
  const FAR_MSG = 'الحصة غير قابلة للتحضير';
  function limitMsg() {
    return Array.from(document.querySelectorAll('[role="alert"],[role="dialog"],.modal.show,[class*="toast"],[class*="alert"],[class*="swal"],#custom-toast-container'))
      .some(el => { if (inApp(el) || !isVisible(el)) return false; const n = nrm(txt(el)); return n.length < 300 && /(7|٧|سبعه)ايام/.test(n); });
  }

  document.addEventListener('change', e => { if (e.target && e.target.id === 'td-per') setState(K_PER, e.target.value); });

  // ---------- توزيع المنهج ----------
  const K_DIST = 'td_v5_dist', K_WHO = 'td_v5_who', K_STATS = 'td_v5_att_stats', K_REFL = 'td_v5_reflect';
  const getDists = () => safeParse(getState(K_DIST), {});
  const saveDists = (d) => setState(K_DIST, JSON.stringify(d));
  const rawWho = () => safeParse(getState(K_WHO), { teacher: '', school: '', principal: '' });
  const getWho = () => { const w = rawWho(); w.teacher = w.teacher || accName() || ''; w.school = w.school || getState(K_SCHOOL) || ''; return w; };
  const isExtra = (t) => /تهيئ|استكشاف|توسع|معمل/.test(String(t || ''));
  // صفحات دروس الرياضيات 3 (الفصول 1-4) من فهرس الكتاب: لتوزيع الحصص الزائدة على الأطول
  const BOOK_PAGES = {};
  [['الدوال', 8], ['تحليل التمثيلات البيانية للدوال والعلاقات', 10], ['الاتصال والنهايات', 10], ['القيم القصوى ومتوسط معدل التغير', 9], ['الدوال الرئيسة الأم والتحويلات الهندسية', 10], ['العمليات على الدوال وتركيب دالتين', 8], ['العلاقات والدوال العكسية', 8],
    ['الدوال الأسية', 8], ['حل المعادلات والمتباينات الأسية', 5], ['اللوغاريتمات والدوال اللوغاريتمية', 7], ['خصائص اللوغاريتمات', 7], ['حل المعادلات والمتباينات اللوغاريتمية', 6], ['اللوغاريتمات العشرية', 7],
    ['المتطابقات المثلثية', 5], ['إثبات صحة المتطابقات المثلثية', 5], ['المتطابقات المثلثية لمجموع زاويتين والفرق بينهما', 4], ['المتطابقات المثلثية لضعف الزاوية ونصفها', 6], ['حل المعادلات المثلثية', 6],
    ['القطوع المكافئة', 8], ['القطوع الناقصة والدوائر', 8], ['القطوع الزائدة', 9], ['تحديد أنواع القطوع المخروطية', 4]].forEach(x => { BOOK_PAGES[nrm(x[0])] = x[1]; });

  // ترتيب الوحدات بأرقام دروسها الأصلية (قوائم المنصة ليست بترتيب الكتاب)
  function orderUnits(units) {
    const span = (u) => { const ids = u.lessons.filter(l => !isExtra(l.title)).map(l => Number(l.id)); return ids.length ? [Math.min(...ids), Math.max(...ids)] : [Number(u.id) * 1e6, Number(u.id) * 1e6]; };
    const sorted = units.slice().sort((a, b) => span(a)[0] - span(b)[0]);
    let sure = true;
    for (let i = 1; i < sorted.length; i++) if (span(sorted[i])[0] <= span(sorted[i - 1])[1]) sure = false;
    return { units: sorted, sure };
  }
  // قراءة شجرة المقرر من صفحة إعداد الدرس (طلبات قراءة فقط)
  let treeBusy = false;
  async function captureTree(force) {
    const jq = window.jQuery, url = document.querySelector('#hfDrawTree'), sel = document.querySelector('#SelectedUnitId');
    if (!jq || !url || !sel || !sel.value || treeBusy) return false;
    const opt = sel.options[sel.selectedIndex]; const path = ((opt && opt.textContent) || '').trim();
    const key = nrm(path); if (!key) return false;
    const all = getDists();
    if (all[key] && !force) return true;
    treeBusy = true;
    try {
      const get = async (id) => { const r = await jq.ajax({ url: url.value, type: 'GET', dataType: 'json', cache: false, data: { id } }); return (r && r.obj) || []; };
      const units = [];
      for (const u of await get(sel.value)) {
        units.push({ id: u.Id, title: u.Title, lessons: (await get(u.Id)).map(l => ({ id: l.Id, title: l.Title })) });
      }
      if (!units.length || !units.some(u => u.lessons.length)) return false;
      putDist(path, units);
      showToast('قُرئ مقرر «' + path.split(' - ').pop().trim() + '». افتح «' + hubName() + '» ثم توزيع المنهج لاعتماده.', 'success');
      return true;
    } catch (e) { console.error('[TD5][tree]', e); return false; }
    finally { treeBusy = false; }
  }
  setInterval(() => { captureTree(false).catch(() => {}); }, 4000);
  function putDist(path, units) {
    const all = getDists(), key = nrm(path), o = orderUnits(units);
    all[key] = Object.assign({
      path, name: path.split(' - ').pop().trim(), semester: 1, split: Math.ceil(o.units.length / 2), perWeek: 0,
      terms: { 1: { from: '2026-08-23', to: '2026-12-24', off: '2026-09-23..2026-09-24\n2026-11-22..2026-11-26' }, 2: { from: '2027-01-17', to: '2027-06-03', off: '2027-02-21..2027-02-22\n2027-02-28..2027-03-11\n2027-05-09..2027-05-20' } },
      extra: {}, start: {}, done: {}, approved: false
    }, all[key] || {}, { units: o.units, sure: o.sure });
    saveDists(all);
  }
  // مقررات المعلم ووحداتها ودروسها من صفحة «بنك الأسئلة»، دون فتح أي حصة
  const K_SUBS = 'td_v5_subs';
  let syncBusy = false;
  async function autoSync(force) {
    const a = Array.from(document.querySelectorAll('a[href*="QuestionBank/ManageQuestions"]')).find(x => !inApp(x));
    if (syncBusy || getState(K_PREP_BUSY) === '1') return;
    if (!a) { if (force) showToast('ادخل إحدى مدارسك كمعلم أولًا، ثم تُقرأ موادك تلقائيًا', 'warn'); return; }
    const flag = 'td_sync|' + (getState(K_OWNER) || '') + '|' + (getState(K_SCHOOL) || '');
    if (!force && ssGet(flag)) return;
    syncBusy = true;
    try {
      const doc = new DOMParser().parseFromString(await (await fetch(a.href, { credentials: 'include' })).text(), 'text/html');
      const sel = doc.querySelector('#treeLevel1'), url = (doc.querySelector('#hfDrawTree') || {}).value;
      const school = (doc.querySelector('#hSchoolId') || {}).value || '';
      if (!sel || !url) return;
      const get = async (id) => {
        const r = await (await fetch(url + (url.includes('?') ? '&' : '?') + 'id=' + encodeURIComponent(id) + '&schoolId=' + encodeURIComponent(school), { credentials: 'include', headers: { 'X-Requested-With': 'XMLHttpRequest' } })).json();
        return (Array.isArray(r) ? r : (r && r.obj) || []).filter(x => !x.IsDeleted);
      };
      const opts = Array.from(sel.options).filter(o => o.value), keys = [];
      let added = 0;
      for (const opt of opts) {
        const path = opt.textContent.trim(), key = nrm(path); keys.push(key);
        if (!force && getDists()[key]) continue;
        const units = [];
        for (const u of await get(opt.value)) units.push({ id: u.Id, title: u.Title, lessons: (await get(u.Id)).map(l => ({ id: l.Id, title: l.Title })) });
        if (units.some(u => u.lessons.length)) { putDist(path, units); added++; }
      }
      const subs = safeParse(getState(K_SUBS), {}); subs[school || 'x'] = keys; setState(K_SUBS, JSON.stringify(subs));
      ssSet(flag, '1');
      if (added || force) showToast('تمت مزامنة موادك: ' + opts.map(o => o.textContent.split(' - ').pop().trim()).join('، '), 'success');
      redraw();
    } catch (e) { console.error('[TD5][sync]', e); if (force) showToast('تعذّرت المزامنة، أعد المحاولة', 'warn'); }
    finally { syncBusy = false; }
  }
  const mySubKeys = () => new Set([].concat(...Object.values(safeParse(getState(K_SUBS), {}))));
  setInterval(() => { autoSync(false); }, 2500);

  const ymd = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  function teachingWeeks(term) {
    const off = new Set();
    String(term.off || '').split('\n').forEach(line => {
      const m = line.match(/(\d{4}-\d\d-\d\d)(?:\s*\.\.\s*(\d{4}-\d\d-\d\d))?/); if (!m) return;
      for (let d = new Date(m[1] + 'T12:00'), e = new Date((m[2] || m[1]) + 'T12:00'), i = 0; d <= e && i < 90; d.setDate(d.getDate() + 1), i++) off.add(ymd(d));
    });
    const weeks = []; let cur = null;
    for (let d = new Date(term.from + 'T12:00'), e = new Date(term.to + 'T12:00'), i = 0; d <= e && i < 250; d.setDate(d.getDate() + 1), i++) {
      if (d.getDay() > 4 || off.has(ymd(d))) continue;
      const wk = new Date(d); wk.setDate(wk.getDate() - wk.getDay());
      if (!cur || cur.key !== ymd(wk)) { cur = { key: ymd(wk), days: 0, first: new Date(d), last: new Date(d) }; weeks.push(cur); }
      cur.days++; cur.last = new Date(d);
    }
    return weeks;
  }
  const slotFits = (dist, slot) => {
    const p = nrm(dist.path), g = nrm(slot.gradeName);
    if (!p.includes(nrm(slot.subjectName))) return false;
    return !(/ثانوي/.test(g) && !/ثانوي/.test(p)) && !(/متوسط/.test(g) && !/متوسط/.test(p)) && !(/ابتدا/.test(g) && !/ابتدا/.test(p));
  };
  const secKey = (slot) => slot.gradeName + ' / ' + slot.sectionCode;
  // الفصول المسندة في الجدول فقط
  const sectionsOf = (dist) => { const live = liveSlots.filter(s => slotFits(dist, s)).map(secKey); return Array.from(new Set(live.length ? live : Object.keys(dist.start))); };
  const perWeekOf = (dist) => {
    if (dist.perWeek) return dist.perWeek;
    const c = {}; liveSlots.filter(s => slotFits(dist, s)).forEach(s => { c[secKey(s)] = (c[secKey(s)] || 0) + 1; });
    return Math.max(0, ...Object.values(c)) || 5;
  };
  function planOf(dist) {
    const units = dist.semester === 1 ? dist.units.slice(0, dist.split) : dist.units.slice(dist.split);
    const items = [];
    units.forEach(u => u.lessons.forEach(l => items.push({ unit: u.title, lesson: l.title, id: l.id, extra: isExtra(l.title), pages: BOOK_PAGES[nrm(l.title)] || 1, n: 1 })));
    const weeks = teachingWeeks(dist.terms[dist.semester]), per = perWeekOf(dist);
    weeks.forEach(w => { w.cap = Math.round(per * w.days / 5); });
    const total = weeks.reduce((a, w) => a + w.cap, 0);
    const fix = dist.fix || {}, mode = Number(dist.mode) || 0;
    items.forEach(i => { if (fix[i.id]) i.n = fix[i.id]; else if (mode && !i.extra) i.n = mode; });
    // تلقائيًا: الحصص الزائدة تذهب للأطول (الأكبر نسبةً بين صفحاته وحصصه)، ولا تمس ما حدده المعلم
    const core = items.filter(i => !i.extra && !fix[i.id]);
    for (let left = mode ? 0 : total - items.reduce((a, i) => a + i.n, 0); left > 0; left--) {
      const open = core.filter(i => i.n < 3); if (!open.length) break;
      open.reduce((b, i) => (i.pages / i.n > b.pages / b.n ? i : b)).n++;
    }
    items.forEach(i => { if (!fix[i.id]) i.n = Math.max(1, i.n + (dist.extra[i.id] || 0)); });
    const seq = []; items.forEach((it, k) => { for (let j = 0; j < it.n; j++) seq.push(k); });
    // ما يبقى من الحصص بعد انتهاء الدروس يُعاد فيه آخر درس
    const last = lastLesson(items), planned = seq.length;
    while (last >= 0 && seq.length < total) { seq.push(last); items[last].again = (items[last].again || 0) + 1; }
    return { items, weeks, total, seq, per, planned };
  }
  const lastLesson = (items) => { for (let i = items.length - 1; i >= 0; i--) if (!items[i].extra && !/اختبار|مراجعة|دليل الدراسة/.test(items[i].lesson)) return i; return items.length - 1; };
  // الدرس المستحق لهذه الحصة حسب التوزيع المعتمد
  function distTarget(slot, pathKey, weekKey) {
    const dist = getDists()[pathKey];
    if (!dist || !dist.approved || !slot) return null;
    const sk = secKey(slot);
    if (dist.start[sk] === undefined) return { error: 'حدّد في «توزيع المنهج» أين وصلت في ' + sk };
    const plan = planOf(dist), done = dist.done[sk] || [];
    const hit = done.find(x => x.k === weekKey + '|' + slot.id);
    const after = dist.start[sk] === '' ? 0 : plan.seq.lastIndexOf(plan.items.findIndex(i => String(i.id) === String(dist.start[sk]))) + 1;
    const pos = hit ? hit.pos : after + done.length;
    // بعد آخر حصة في التوزيع يستمر التحضير على آخر درس
    const it = plan.items[pos < plan.seq.length ? plan.seq[pos] : lastLesson(plan.items)];
    if (!it) return { error: 'لا توجد دروس في التوزيع (' + sk + ')' };
    return { unit: it.unit, lesson: it.lesson, pos };
  }
  function distRecord(run) {
    const c = run.ctx || {}, slot = liveSlots.find(s => s.id === run.slotId);
    if (!c.distPos && c.distPos !== 0) return;
    const all = getDists(), dist = all[c.pathKey]; if (!dist || !slot) return;
    const list = dist.done[secKey(slot)] = dist.done[secKey(slot)] || [];
    const k = (run.weekKey || currentWeekKey()) + '|' + run.slotId;
    if (!list.some(x => x.k === k)) list.push({ k, pos: c.distPos });
    saveDists(all);
  }
  function distForget(k) {
    const all = getDists();
    Object.values(all).forEach(d => Object.keys(d.done).forEach(s => { d.done[s] = d.done[s].filter(x => x.k !== k); }));
    saveDists(all);
  }
  const distReady = (slot) => Object.values(getDists()).some(d => d.approved && slotFits(d, slot) && d.start[secKey(slot)] !== undefined);

  // ---------- الطباعة (حفظ PDF) ----------
  // ---------- خطوط الملفات المطبوعة ----------
  const FONTS = [
    ['Noto Naskh Arabic', 'نسخ'], ['Amiri', 'نسخ تقليدي (الأميري)'], ['Aref Ruqaa', 'رقعة'], ['Noto Kufi Arabic', 'كوفي'],
    ['Tajawal', 'تجوال (حديث)'], ['Cairo', 'القاهرة (حديث)'], ['Almarai', 'المراعي (حديث)'],
    ['Scheherazade New', 'شهرزاد (نسخ)'], ['Lateef', 'لطيف (نسخ)'], ['Markazi Text', 'المركزي'], ['El Messiri', 'المسيري'], ['Reem Kufi', 'ريم كوفي'],
    ['Changa', 'تشانجا'], ['IBM Plex Sans Arabic', 'IBM بلكس'], ['Readex Pro', 'ريدكس (واضح)'], ['Rubik', 'روبيك'], ['Alexandria', 'الإسكندرية'], ['Mada', 'مدى'], ['Harmattan', 'هرمتان']
  ];
  const docFont = () => FONTS.some(f => f[0] === getState('td_v5_font')) ? getState('td_v5_font') : 'Tajawal';
  const fontUrl = (n) => 'https://fonts.googleapis.com/css2?family=' + n.replace(/ /g, '+') + (n === 'Amiri Quran' ? '' : ':wght@400;700') + '&display=swap';
  const fontCss = () => "'" + docFont() + "',Tahoma,sans-serif";
  // مدرستي تمنع تحميل الخط من رابط، فنقرأ ملفه ونسجّله من البيانات مباشرة
  const fontData = {};
  function fontFiles(name) {
    if (!fontData[name]) {
      fontData[name] = fetch(fontUrl(name)).then(r => r.text()).then(css => Promise.all((css.match(/@font-face\s*{[^}]*}/g) || []).map(b => {
        const url = (b.match(/url\(["']?([^)"']+)/) || [])[1], range = (b.match(/unicode-range:\s*([^;}]+)/) || [])[1] || 'U+0-10FFFF';
        if (!url || !/U\+0{0,3}(0-|0600)/i.test(range)) return null;
        return fetch(url).then(r => r.arrayBuffer()).then(buf => ({ buf, range: range.trim(), weight: (b.match(/font-weight:\s*(\d+)/) || [])[1] || '400' }));
      }))).then(l => { const ok = l.filter(Boolean); if (!ok.length) throw new Error('empty'); return ok; });
      fontData[name].catch(() => { delete fontData[name]; });
    }
    return fontData[name];
  }
  const fontDocs = new WeakMap();
  function loadFont(doc, name) {
    let done = fontDocs.get(doc); if (!done) fontDocs.set(doc, done = {});
    if (!done[name]) {
      done[name] = fontFiles(name).then(files => Promise.all(files.map(f => {
        const face = new doc.defaultView.FontFace(name, f.buf, { weight: f.weight, unicodeRange: f.range });
        doc.fonts.add(face); return face.load();
      })));
      done[name].catch(() => { delete done[name]; });
    }
    return done[name];
  }
  const screenFont = () => loadFont(document, docFont()).catch(() => showToast('تعذّر تحميل الخط، تأكد من الاتصال', 'warn'));
  // ---------- الإخراج: الألوان والنماذج ----------
  const K_LOOK = 'td_v5_look';
  const THEMES = [['تركوازي', '#0b5563', '#14b8a6'], ['كحلي', '#1e3a8a', '#3b82f6'], ['أخضر', '#14532d', '#16a34a'], ['عنابي', '#7f1d1d', '#e11d48'],
    ['بنفسجي', '#4c1d95', '#a855f7'], ['ذهبي', '#78350f', '#d97706'], ['رمادي', '#1f2937', '#64748b']];
  const MODELS = {
    dist: [['classic', 'المعتمد'], ['grad', 'متدرج'], ['clean', 'هادئ'], ['bold', 'بارز']],
    port: [['frame', 'الإطار'], ['band', 'الشريط المتدرج'], ['side', 'الجانبي'], ['line', 'البسيط']],
    perf: [['table', 'جدول'], ['cards', 'بطاقات'], ['pages', 'صفحة لكل عنصر'], ['check', 'متابعة']],
    plan: [['frame', 'الإطار'], ['band', 'الشريط المتدرج'], ['side', 'الجانبي'], ['line', 'البسيط']],
    exam: [['simple', 'بسيطة'], ['official', 'رسمية'], ['mirror', 'بالمرآة'], ['sheet', 'ورقة عمل']]
  };
  const look = () => safeParse(getState(K_LOOK), {});
  const setLook = (k, v) => { const l = look(); l[k] = v; setState(K_LOOK, JSON.stringify(l)); };
  const theme = (kind) => {
    const v = look()['t_' + kind];
    if (v && v.c1) return v;
    const t = THEMES[v] || THEMES[0];
    return { c1: t[1], c2: t[2] };
  };
  const soft = (c, a) => '#' + [1, 3, 5].map(i => Math.round(255 - (255 - parseInt(c.substr(i, 2), 16)) * a).toString(16).padStart(2, '0')).join('');
  const grad = (t) => 'linear-gradient(135deg,' + t.c1 + ',' + t.c2 + ')';
  const modelOf = (kind, key, dflt) => { const v = look()['m_' + (key || kind)]; return MODELS[kind].some(m => m[0] === v) ? v : (dflt || MODELS[kind][0][0]); };

  // مصغّرة تبيّن شكل النموذج بألوانه
  function thumb(kind, id, t) {
    const box = (css, inner) => '<div style="' + css + '">' + (inner || '') + '</div>';
    const ln = (w, c, h) => box('width:' + w + '%;height:' + (h || 4) + 'px;background:' + (c || '#cbd5e1') + ';border-radius:2px;margin:4px auto;');
    const page = (inner, css) => box('width:96px;height:128px;background:#fff;border-radius:6px;overflow:hidden;padding:7px;box-sizing:border-box;' + (css || ''), inner);
    if (kind === 'dist') {
      const cells = (head, fill, line) => [0, 1].map(() => box('display:grid;grid-template-columns:repeat(4,1fr);gap:1px;background:' + line + ';border:1px solid ' + line + ';margin-bottom:5px;',
        [0, 1, 2, 3].map(() => box('height:9px;background:' + head)).join('') + [0, 1, 2, 3, 4, 5, 6, 7].map(i => box('height:9px;background:' + (i % 3 ? fill : '#fff'))).join(''))).join('');
      const c = { classic: ['#fef9c3', '#dbeafe', '#64748b'], grad: [grad(t), soft(t.c2, .18), t.c1], clean: [soft(t.c1, .12), '#fff', '#cbd5e1'], bold: [t.c1, soft(t.c2, .3), t.c2] }[id];
      return box('width:128px;height:92px;background:#fff;border-radius:6px;padding:7px;box-sizing:border-box;', ln(60, t.c1, 6) + cells(c[0], c[1], c[2]));
    }
    if (kind === 'exam') {
      const head = { simple: ln(90, '#94a3b8') + box('border-bottom:1px solid #94a3b8;'),
        official: box('display:flex;justify-content:space-between;', box('width:30%', ln(100) + ln(80) + ln(90)) + box('width:30%', ln(70, t.c1, 8)) + box('width:30%', ln(100) + ln(80) + ln(90))) + box('border:1px solid ' + t.c1 + ';height:14px;margin-top:3px;'),
        mirror: ln(70, t.c1) + box('display:grid;grid-template-columns:repeat(4,1fr);gap:1px;background:#64748b;border:1px solid #64748b;margin-top:8px;', Array.from({ length: 24 }, (_, i) => box('height:10px;background:' + (i < 4 ? soft(t.c1, .25) : '#fff'))).join('')) + ln(80, t.c1, 10),
        sheet: box('height:22px;border-radius:8px;background:' + grad(t) + ';') + ln(60, t.c2) }[id];
      return page(head + (id === 'mirror' ? '' : [85, 60, 90, 55, 80].map(w => ln(w)).join('')));
    }
    if (kind === 'perf') {
      const b = { table: ln(100, grad(t), 12) + [0, 1, 2, 3, 4, 5].map(() => box('height:11px;border:1px solid #cbd5e1;margin-top:-1px;')).join(''),
        cards: box('display:grid;grid-template-columns:1fr 1fr;gap:4px;', [0, 1, 2, 3, 4, 5].map(() => box('height:32px;border-radius:5px;background:' + soft(t.c2, .15) + ';border-top:4px solid ' + t.c1)).join('')),
        pages: ln(100, grad(t), 16) + ln(90) + ln(70) + box('height:50px;margin-top:6px;border-radius:5px;background:' + soft(t.c2, .2)),
        check: ln(100, t.c1, 10) + [0, 1, 2, 3, 4, 5].map(i => box('display:flex;gap:4px;align-items:center;margin-top:5px;', box('width:9px;height:9px;border:1.5px solid ' + t.c1 + ';background:' + (i < 3 ? t.c2 : '#fff')) + box('flex:1;height:4px;background:#cbd5e1'))).join('') }[id];
      return page(b);
    }
    const title = ln(70, t.c1, 8) + ln(50, '#94a3b8') + ln(60, t.c2, 6);
    if (id === 'frame') return page(box('border:4px double ' + t.c1 + ';border-radius:8px;height:100%;padding-top:28px;box-sizing:border-box;', title));
    if (id === 'band') return page(box('height:38px;background:' + grad(t) + ';margin:-7px -7px 14px;') + title + box('height:14px;background:' + grad(t) + ';margin:30px -7px -7px;'));
    if (id === 'side') return page(box('padding-top:28px;', title), 'border-right:16px solid ' + t.c1 + ';');
    return page(box('padding-top:28px;', box('border-top:2px solid ' + t.c1) + title + box('border-bottom:2px solid ' + t.c2)));
  }

  // لوحة اختيار النموذج واللون والخط
  function studio(s, kind, key, dflt) {
    screenFont();
    const t = theme(kind), cur = modelOf(kind, key, dflt), v = look()['t_' + kind];
    const title = (x) => '<div style="font-size:12px;font-weight:800;margin:10px 0 6px;">' + x + '</div>';
    return '<div style="' + s.card + '">' + title('اختر نموذج الإخراج') + '<div style="display:flex;gap:10px;flex-wrap:wrap;">' +
      MODELS[kind].map(m => '<button type="button" data-d="model" data-kind="' + kind + '" data-key="' + (key || kind) + '" data-m="' + m[0] + '" style="cursor:pointer;font-family:inherit;border-radius:12px;padding:6px;display:grid;justify-items:center;gap:5px;font-size:12px;font-weight:700;background:' + soft(t.c1, .07) + ';color:#111;border:3px solid ' + (m[0] === cur ? t.c1 : 'transparent') + ';">' + thumb(kind, m[0], t) + (m[0] === cur ? '✔ ' : '') + m[1] + '</button>').join('') + '</div>' +
      title('اللون') + '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">' +
      THEMES.map((x, i) => '<button type="button" data-d="theme" data-kind="' + kind + '" data-i="' + i + '" title="' + x[0] + '" style="width:34px;height:34px;border-radius:50%;cursor:pointer;background:linear-gradient(135deg,' + x[1] + ',' + x[2] + ');border:3px solid ' + ((v === i || (v === undefined && i === 0)) ? '#f59e0b' : '#fff') + ';box-shadow:0 0 0 1px #cbd5e1;"></button>').join('') +
      '<span style="font-size:11px;">أو تدرجك:</span><input type="color" data-d="color" data-kind="' + kind + '" data-c="c1" value="' + t.c1 + '"><input type="color" data-d="color" data-kind="' + kind + '" data-c="c2" value="' + t.c2 + '"></div>' +
      title('الخط') + '<select data-d="font" style="' + s.inp + 'min-width:220px;">' + FONTS.map(f => '<option value="' + f[0] + '"' + (f[0] === docFont() ? ' selected' : '') + '>' + f[1] + '</option>').join('') + '</select>' +
      '<div style="font-family:' + fontCss() + ';font-size:30px;font-weight:700;line-height:2;padding:6px 0 10px;flex:none;height:auto;overflow:visible;text-align:center;border-radius:10px;margin-top:8px;color:#fff;background:' + grad(t) + ';">التحضير الذكي</div></div>';
  }
  // شريط ثابت أسفل الصفحة: رجوع ثم أزرار التحميل
  const actbar = (s, buttons) => '<div style="position:sticky;bottom:-14px;z-index:5;display:flex;gap:8px;flex-wrap:wrap;padding:10px 0 14px;margin-top:10px;background:' + s.p.surface + ';border-top:1px solid ' + s.p.borderSoft + ';"><button data-d="go" data-to="hub" style="' + s.btn + '">→ رجوع</button>' + (buttons || '') + '</div>';

  // أنماط المطبوعات بحسب اللون والنموذج
  function docCss(kind, model) {
    const t = theme(kind), c1 = t.c1, c2 = t.c2;
    let css = 'h1{font-size:20px;text-align:center;color:' + c1 + ';margin:0 0 4px}h2{font-size:15px;color:#fff;background:' + grad(t) + ';border-radius:8px;padding:6px 12px;margin:14px 0 8px;break-after:avoid}' +
      'table{width:100%;border-collapse:collapse}th,td{border:1px solid #94a3b8;padding:5px 7px;text-align:right;vertical-align:top}th{background:' + soft(c1, .15) + '}tr{break-inside:avoid}' +
      '.who{display:flex;justify-content:space-between;margin:10px 0}.sign{display:flex;justify-content:space-between;margin-top:24px;break-inside:avoid}.ev{display:inline-block;width:48%;margin:1%;break-inside:avoid;text-align:center}.ev img{max-width:100%;max-height:240px}' +
      '.cover{height:250mm;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;break-after:page}.cover b{font-size:40px;color:' + c1 + '}.cover div{font-size:18px;margin-top:10px}' +
      '.q .st+.o{clear:both}.q .st:after{content:"";display:block}.q .st{display:inline;font-weight:700}.q .st>p:first-child,.q .st>div:first-child,.q .st>div:first-child p:first-child{display:inline}.bb{display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;border:1.5px solid #334155;border-radius:50%;font-size:11px;vertical-align:middle;margin-inline-end:4px}.bb.on{border-color:#15803d;background:#15803d;color:#fff;font-weight:800}.q .o.right{font-weight:800;color:#14532d}.pen{color:#c0182b;font-weight:800;border-bottom:2px solid #c0182b;padding:0 8px}.ans{border:1.5px dashed #c0182b;border-radius:8px;padding:4px 10px;margin-top:4px}.ans .pen{border:0}.q img.opt{max-height:90px}.q img{max-width:100%;max-height:220px;vertical-align:middle}.q p{margin:2px 0}.q .o p{display:inline;margin:0}.box{border:1px solid ' + soft(c1, .2) + ';border-right:5px solid ' + c2 + ';border-radius:8px;padding:8px 14px;white-space:pre-line;line-height:2}.q{break-inside:avoid;margin:0 0 12px;line-height:2}.q .o{display:inline-block;min-width:45%;padding:0 10px}';
    if (model === 'band') css += '.cover{border-top:38mm solid ' + c1 + ';border-bottom:14mm solid ' + c2 + ';height:252mm}h2{border-radius:0 0 14px 14px;text-align:center}';
    else if (model === 'side') css += '.cover{border-right:24mm solid ' + c1 + '}h2{background:' + soft(c1, .1) + ';color:' + c1 + ';border-right:10px solid ' + c1 + ';border-radius:0}';
    else if (model === 'line') css += '.cover{border-top:3px solid ' + c1 + ';border-bottom:3px solid ' + c2 + '}h2{background:none;color:' + c1 + ';border-bottom:2px solid ' + c2 + ';border-radius:0;padding:4px 0}th{background:none;border-bottom:2px solid ' + c1 + '}';
    else css += '.cover{border:6px double ' + c1 + ';border-radius:18px}';
    return css;
  }

  function printDoc(title, body, opt) {
    opt = opt || {};
    let f = opt.into;
    if (!f) {
      const old = document.getElementById('td-print'); if (old) old.remove();
      f = document.createElement('iframe'); f.id = 'td-print';
      f.style.cssText = 'position:fixed;width:0;height:0;border:0;right:0;bottom:0;';
      document.body.appendChild(f);
    }
    const w = getWho(), d = f.contentDocument;
    d.open();
    d.write('<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><title>' + escHtml(title) + '</title><style>@page{size:A4' + (opt.landscape ? ' landscape' : '') + ';margin:' + (opt.landscape ? 8 : 13) + 'mm}*{-webkit-print-color-adjust:exact;print-color-adjust:exact;box-sizing:border-box}body{margin:0;font-family:' + fontCss() + ';color:#111;font-size:12px}' + docCss(opt.kind || 'plan', opt.model || (opt.kind ? modelOf(opt.kind) : modelOf('plan'))) + '</style></head><body>' +
      (opt.bare ? body : '<h1>' + escHtml(title) + '</h1><div class="who"><span>المدرسة: ' + escHtml(w.school) + '</span><span>المعلم: ' + escHtml(w.teacher) + '</span></div>' + body) +
      (opt.noSign ? '' : '<div class="sign"' + (opt.landscape ? ' style="margin-top:4px;font-size:11px;line-height:1.3;"' : '') + '><div>المعلم: ' + escHtml(w.teacher) + '<br><br>التوقيع: ....................</div><div>مدير المدرسة: ' + escHtml(w.principal) + '<br><br>التوقيع: ....................</div></div>') + '</body></html>');
    d.close();
    if (opt.into) { d.body.style.padding = '24px'; loadFont(d, docFont()).catch(() => {}); return; }
    // ننتظر الخط والصور قبل الطباعة، وبعد ثماني ثوانٍ نطبع بما تيسّر
    let sent = false;
    const go = () => { if (sent || !f.isConnected) return; sent = true; f.contentWindow.focus(); f.contentWindow.print(); };
    const images = Promise.all(Array.from(d.images).map(i => i.complete ? null : new Promise(res => { i.onload = i.onerror = res; })));
    Promise.all([loadFont(d, docFont()).catch(() => showToast('تعذّر تحميل الخط، ستُطبع بالخط الافتراضي', 'warn')), images]).then(() => setTimeout(go, 300));
    setTimeout(go, 8000);
  }
  const hj = (d) => formatHijriDate(d);

  // ---------- شبكة توزيع المنهج ----------
  const UNIT_COLORS = ['#dbeafe', '#fef3c7', '#fce7f3', '#e0e7ff', '#ffedd5', '#ccfbf1', '#f3e8ff', '#ecfccb'];
  const DAY_NAMES = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس'];
  const hijri = (d, o) => new Intl.DateTimeFormat('en-US-u-ca-islamic-umalqura', o).formatToParts(d).reduce((a, x) => (a[x.type] = x.value, a), {});
  const shortH = (d) => { const h = hijri(d, { month: 'numeric', day: 'numeric' }); return h.month + '/' + h.day; };
  const perRow = () => Number(getState('td_v5_perrow')) === 2 ? 2 : 4;
  function gridWeeks(dist) {
    const plan = planOf(dist), term = dist.terms[dist.semester], teach = {};
    plan.weeks.forEach(w => { teach[w.key] = w; });
    const units = Array.from(new Set(plan.items.map(i => i.unit)));
    const off = new Set(teachDays(term));
    const out = []; let pos = 0, n = 0;
    const d = new Date(term.from + 'T12:00'); d.setDate(d.getDate() - d.getDay());
    const end = new Date(term.to + 'T12:00');
    for (let g = 0; d <= end && g < 40; d.setDate(d.getDate() + 7), g++) {
      const w = teach[ymd(d)], thu = new Date(d); thu.setDate(thu.getDate() + 4);
      const range = shortH(d) + ' - ' + shortH(thu);
      if (!w) { out.push({ range, holiday: true }); continue; }
      const cell = () => {
        const it = plan.items[pos < plan.seq.length ? plan.seq[pos] : lastLesson(plan.items)];
        if (!it) return { t: '', c: '#fff' };
        pos++;
        return { t: it.lesson, c: it.extra ? '#f1f5f9' : UNIT_COLORS[units.indexOf(it.unit) % UNIT_COLORS.length] };
      };
      let cells;
      if (plan.per === 5) cells = DAY_NAMES.map((_, i) => { const day = new Date(d); day.setDate(day.getDate() + i); return off.has(ymd(day)) ? cell() : { t: 'إجازة', c: '#bbf7d0' }; });
      else { cells = []; for (let i = 0; i < w.cap; i++) cells.push(cell()); }
      out.push({ n: ++n, range, cells });
    }
    return { out, units, plan };
  }
  function teachDays(term) {
    const off = new Set(), days = [];
    String(term.off || '').split('\n').forEach(line => {
      const m = line.match(/(\d{4}-\d\d-\d\d)(?:\s*\.\.\s*(\d{4}-\d\d-\d\d))?/); if (!m) return;
      for (let d = new Date(m[1] + 'T12:00'), e = new Date((m[2] || m[1]) + 'T12:00'), i = 0; d <= e && i < 90; d.setDate(d.getDate() + 1), i++) off.add(ymd(d));
    });
    for (let d = new Date(term.from + 'T12:00'), e = new Date(term.to + 'T12:00'), i = 0; d <= e && i < 250; d.setDate(d.getDate() + 1), i++) if (!off.has(ymd(d))) days.push(ymd(d));
    return days;
  }
  function gridHtml(dist) {
    const g = gridWeeks(dist), n = perRow(), t = theme('dist'), m = modelOf('dist');
    const G = { classic: { line: '#64748b', head: '#fef9c3', ht: '#111', num: '#e0f2f1', nt: '#111', off: '#bbf7d0', fin: '#fed7aa', fill: (c) => c },
      grad: { line: t.c1, head: grad(t), ht: '#fff', num: soft(t.c1, .16), nt: '#111', off: soft(t.c2, .35), fin: soft(t.c1, .35), fill: (c) => c },
      clean: { line: '#cbd5e1', head: soft(t.c1, .12), ht: t.c1, num: '#fff', nt: t.c1, off: soft(t.c2, .14), fin: soft(t.c1, .2), fill: () => '#fff' },
      bold: { line: t.c2, head: t.c1, ht: '#fff', num: t.c2, nt: '#fff', off: soft(t.c2, .4), fin: soft(t.c1, .4), fill: (c) => soft(t.c2, .08) } }[m];
    const rows = Math.max(g.plan.per, ...g.out.map(w => (w.cells || []).length));
    const all = g.out.concat([{ range: 'بعد ' + shortH(new Date(dist.terms[dist.semester].to + 'T12:00')), exam: true }]);
    const td = 'border:1px solid ' + G.line + ';padding:2px 4px;text-align:center;';
    const hd = 'background:' + G.head + ';color:' + G.ht + ';';
    let h = '';
    for (let r = 0; r < all.length; r += n) {
      const part = all.slice(r, r + n);
      h += '<table style="width:100%;border-collapse:collapse;table-layout:fixed;margin-bottom:6px;break-inside:avoid;font-size:' + (n === 2 ? 12 : 10.5) + 'px;color:#111;background:#fff;"><tr>';
      for (let c = 0; c < n; c++) {
        const w = part[c];
        h += '<th style="' + td + 'width:24px;' + hd + '">' + (w && w.n ? w.n : '') + '</th><th style="' + td + hd + '">' + (w ? w.range + (w.holiday || w.exam ? '' : ' هـ') : '') + '</th>';
      }
      h += '</tr>';
      for (let i = 0; i < rows; i++) {
        h += '<tr style="height:' + (n === 2 ? 24 : rows >= 5 ? 19 : 27) + 'px;line-height:1.3;">';
        for (let c = 0; c < n; c++) {
          const w = part[c];
          if (w && (w.holiday || w.exam)) { if (i === 0) h += '<td colspan="2" rowspan="' + rows + '" style="' + td + 'font-size:18px;font-weight:800;background:' + (w.exam ? G.fin : G.off) + ';">' + (w.exam ? 'الاختبارات النهائية' : 'إجازة') + '</td>'; continue; }
          const x = w && w.cells[i];
          h += '<td style="' + td + 'background:' + G.num + ';color:' + G.nt + ';">' + (x ? i + 1 : '') + '</td><td style="' + td + 'background:' + (x ? (x.t === 'إجازة' ? G.off : G.fill(x.c)) : '#fff') + ';">' + (x ? escHtml(x.t) : '') + '</td>';
        }
        h += '</tr>';
      }
      h += '</table>';
    }
    return h;
  }
  function planTitle(dist) {
    const y = hijri(new Date(dist.terms[dist.semester].from + 'T12:00'), { year: 'numeric' }).year;
    const t = theme('dist');
    return 'توزيع منهج <span style="color:' + t.c2 + '">' + escHtml(dist.name) + '</span> · <span style="color:' + t.c1 + '">الفصل الدراسي ' + (dist.semester === 1 ? 'الأول' : 'الثاني') + '</span> · العام الدراسي ' + escHtml(y) + 'هـ';
  }
  function printPlan(dist) {
    const w = getWho(), g = gridWeeks(dist);
    printDoc('توزيع منهج ' + dist.name,
      '<div style="display:flex;justify-content:space-between;font-size:11px;"><span>وزارة التعليم<br>' + escHtml(w.school) + '</span><h1 style="font-size:17px;">' + planTitle(dist) + '</h1><span>' + escHtml(profVal('region')) + '</span></div>' + gridHtml(dist) +
      (modelOf('dist') === 'clean' || modelOf('dist') === 'bold' ? '' : '<div style="display:flex;gap:6px;flex-wrap:wrap;font-size:10px;">' + g.units.map((u, i) => '<span style="background:' + UNIT_COLORS[i % UNIT_COLORS.length] + ';border-radius:5px;padding:1px 8px;">' + escHtml(u) + '</span>').join('') + '</div>'),
      { landscape: true, bare: true, kind: 'dist' });
  }

  // ---------- واجهة التبويبين ----------
  const ui = () => { const p = palette(); return {
    p,
    inp: 'border:1px solid ' + p.border + ';background:' + p.surface + ';color:' + p.text + ';border-radius:8px;padding:6px 8px;font-size:12px;font-family:inherit;',
    btn: 'border:1px solid ' + p.border + ';background:' + p.surface + ';color:' + p.text + ';border-radius:8px;padding:7px 14px;font-size:12px;font-weight:700;cursor:pointer;',
    main: 'border:0;background:' + p.brand + ';color:#fff;border-radius:8px;padding:8px 18px;font-size:13px;font-weight:800;cursor:pointer;',
    card: 'border:1px solid ' + p.borderSoft + ';border-radius:12px;padding:12px;margin-bottom:10px;'
  }; };
  const typing = (body) => body.contains(document.activeElement) && /INPUT|TEXTAREA/.test(document.activeElement.tagName);
  const whoFields = (s) => '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;">' + [['teacher', 'اسم المعلم'], ['school', 'المدرسة'], ['principal', 'مدير المدرسة']]
    .map(f => '<input data-d="who" data-f="' + f[0] + '" placeholder="' + f[1] + '" value="' + escHtml(getWho()[f[0]]) + '" style="' + s.inp + 'flex:1 1 180px;">').join('') + '</div>';
  let distPick = '';
  const pickDist = () => { const all = myDists(); if (!all[distPick]) distPick = Object.keys(all)[0] || ''; return all[distPick]; };
  const picker = (s) => '<select data-d="pick" style="' + s.inp + '">' + Object.entries(myDists()).map(([k, d]) => '<option value="' + escHtml(k) + '"' + (k === distPick ? ' selected' : '') + '>' + escHtml(d.name) + '</option>').join('') + '</select>';

  function renderDistTab(body) {
    if (typing(body)) return;
    const s = ui(), dist = pickDist();
    screenFont();
    if (!dist) { body.innerHTML = '<div style="' + s.card + 'text-align:center;padding:30px;font-size:13px;line-height:2;">' + (mySubjects().length ? 'المواد المسندة لك: <b>' + escHtml(mySubjects().join('، ')) + '</b><br>' : accName() ? 'افتح «التحضير الذكي» على الجدول الدراسي أولًا لتُقرأ موادك.<br>' : '') + 'افتح حصة من مادتك بزر <b>«تعديل»</b> مرة واحدة، فتقرأ الأداة وحداتها ودروسها تلقائيًا.<br><button data-d="sync" style="' + s.main + '">مزامنة موادي الآن</button></div>' + schoolBar() + actbar(s); return; }
    const plan = planOf(dist), term = dist.terms[dist.semester];
    const lbl = (t, inner) => '<label style="display:grid;gap:3px;font-size:11px;color:' + s.p.muted + ';">' + t + inner + '</label>';
    let lastUnit = '';
    const rows = plan.items.map(it => {
      const head = it.unit !== lastUnit ? '<div style="font-weight:800;font-size:12.5px;color:' + s.p.brandDark + ';margin:12px 0 4px;">' + escHtml(it.unit) +
        (dist.sure ? '' : ' <button data-d="up" data-u="' + escHtml(it.unit) + '" style="' + s.btn + 'padding:1px 8px;">▲</button>') + '</div>' : '';
      lastUnit = it.unit;
      return head + '<div style="display:flex;align-items:center;gap:8px;padding:4px 0;border-bottom:1px solid ' + s.p.borderSoft + ';font-size:12.5px;"><span style="flex:1;">' + escHtml(it.lesson) + '</span>' +
        '<button data-d="less" data-id="' + it.id + '" style="' + s.btn + 'padding:1px 10px;">−</button><b style="min-width:18px;text-align:center;">' + it.n + '</b><button data-d="more" data-id="' + it.id + '" style="' + s.btn + 'padding:1px 10px;">+</button></div>';
    }).join('');
    const secs = sectionsOf(dist).map(sk => lbl('آخر درس أنهيته — ' + escHtml(sk), '<select data-d="start" data-sec="' + escHtml(sk) + '" style="' + s.inp + '"><option value="none">اختر</option><option value=""' + (dist.start[sk] === '' ? ' selected' : '') + '>لم أبدأ بعد</option>' +
      plan.items.map(i => '<option value="' + i.id + '"' + (String(dist.start[sk]) === String(i.id) ? ' selected' : '') + '>' + escHtml(i.unit + ' — ' + i.lesson) + '</option>').join('') + '</select>')).join('');
    body.innerHTML = '<div style="max-width:1100px;margin:0 auto;">' + back(s, 'توزيع المنهج') +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end;margin-bottom:10px;">' + picker(s) +
        lbl('أسابيع في الصف', '<select data-d="perRow" style="' + s.inp + '"><option value="4">4</option><option value="2"' + (perRow() === 2 ? ' selected' : '') + '>2</option></select>') +
        '<select data-d="semester" style="' + s.inp + '"><option value="1"' + (dist.semester === 1 ? ' selected' : '') + '>الفصل الأول</option><option value="2"' + (dist.semester === 2 ? ' selected' : '') + '>الفصل الثاني</option></select>' +
        lbl('وحدات الفصل الأول', '<input data-d="split" type="number" min="1" max="' + dist.units.length + '" value="' + dist.split + '" style="' + s.inp + 'width:80px;">') +
        lbl('حصص كل درس', '<select data-d="mode" style="' + s.inp + '">' + [[0, 'تلقائي: 1–3 حسب طول الدرس'], [1, 'حصة'], [2, 'حصتان'], [3, '3 حصص']].map(m => '<option value="' + m[0] + '"' + ((Number(dist.mode) || 0) === m[0] ? ' selected' : '') + '>' + m[1] + '</option>').join('') + '</select>') +
        lbl('حصص الأسبوع', '<input data-d="perWeek" type="number" min="1" max="12" value="' + plan.per + '" style="' + s.inp + 'width:70px;">') + '</div>' +
      studio(s, 'dist') +
      '<details style="' + s.card + '"><summary style="cursor:pointer;font-size:12px;font-weight:700;">التقويم (راجعه قبل الاعتماد)</summary><div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;">' +
        lbl('بداية الدراسة', '<input data-d="from" type="date" value="' + term.from + '" style="' + s.inp + '">') + lbl('آخر يوم قبل الاختبارات', '<input data-d="to" type="date" value="' + term.to + '" style="' + s.inp + '">') +
        lbl('الإجازات (سطر لكل فترة)', '<textarea data-d="off" rows="3" dir="ltr" style="' + s.inp + 'width:230px;">' + escHtml(term.off) + '</textarea>') + '</div></details>' +
      (secs ? '<div style="' + s.card + 'display:flex;gap:10px;flex-wrap:wrap;">' + secs + '</div>' : '') +
      (dist.sure ? '' : '<div style="' + s.card + 'border-color:#f59e0b;font-size:12px;">تعذّر الجزم بترتيب الوحدات. رتّبها بزر ▲ قبل الاعتماد.</div>') +
      '<div style="font-size:12px;color:' + (plan.seq.length > plan.total ? s.p.red : s.p.muted) + ';">' + plan.weeks.length + ' أسبوعًا · ' + plan.total + ' حصة متاحة · ' + plan.items.length + ' درسًا' +
        (plan.planned > plan.total ? ' · الدروس تحتاج ' + plan.planned + ' حصة، فقلّل حصص بعضها' : plan.seq.length > plan.planned ? ' · يُعاد «' + escHtml(plan.items[lastLesson(plan.items)].lesson) + '» في ' + (plan.seq.length - plan.planned) + ' حصة متبقية' : '') + '</div>' +
      '<div style="text-align:center;font-weight:800;margin:10px 0;">' + planTitle(dist) + '</div><div style="overflow-x:auto;"><div style="font-family:' + fontCss() + ';min-width:' + (perRow() === 2 ? 520 : 900) + 'px;">' + gridHtml(dist) + '</div></div>' +
      block(s, 'تعديل عدد حصص كل درس (بحسب أهدافه وطوله)', '<div style="font-size:11px;color:' + s.p.muted + ';">ما تعدّله يثبت، وتعيد الأداة توزيع الباقي على بقية الدروس.</div>' + rows) +
      '<div style="margin:14px 0 8px;">' + whoFields(s) + '</div>' +
      actbar(s, '<button data-d="approve" style="' + s.main + '">' + (dist.approved ? '✔ معتمد — إلغاء الاعتماد' : 'اعتماد التوزيع') + '</button><button data-d="print" style="' + s.btn + '">تحميل PDF</button>') + '</div>';
  }

  // ---------- حساب المعلم ومواده ----------
  const K_OWNER = 'td_v5_owner', K_NAME = 'td_v5_owner_name', K_MINE = 'td_v5_mine', K_SCHOOL = 'td_v5_school';
  const accName = () => getState(K_NAME) || '';
  // اسم المعلم من رأس صفحة مدرستي (في وضع «معلم» فقط)
  const K_FEMALE = 'td_v5_female', K_GENDER = 'td_v5_gender';
  // اختيار المعلم في الإعدادات أولًا، ثم ما تظهره المنصة، ثم اسم المدرسة، ثم الاسم الأول
  const MALE_TA = /^(حمزه|طلحه|اسامه|معاويه|عبيده|قتاده|حذيفه|عكرمه|ربيعه|عطيه|خليفه|جمعه|عبدالله|عبداللاه|عبيدالله|نزيه|وجيه|فقيه|نبيه|عطاالله|ضيفالله|جارالله|عوضه|مسفره|شبيه)$/;
  function isGirls() {
    const set = getState(K_GENDER); if (set) return set === 'girls';
    if (getState(K_FEMALE) === '1') return true;
    if (/بنات/.test((safeParse(getState('td_v5_schools'), []).map(x => x.n).join(' ')) + ' ' + (getState('td_v5_school') || ''))) return true;
    const w = String(getState(K_NAME) || '').trim().split(/\s+/).map(nrm), first = w[0] === 'عبد' ? 'عبد' + (w[1] || '') : (w[0] || '');
    return first.length > 2 && /[هة]$/.test(first) && !MALE_TA.test(first);
  }
  const PINK = { '#0369a1': '#9d174d', '#0284c7': '#c2185b', '#38bdf8': '#f472b6', '#0ea5e9': '#ec4899', '#f0f9ff': '#fdf2f8', '#e0f2fe': '#fce7f3', '#bae6fd': '#fbcfe8', '#0d9488': '#a21caf', '#e2e8f0': '#f5d0e0' };
  const PINK_RGB = Object.fromEntries(Object.entries(PINK).filter(([k]) => k !== '#e2e8f0').map(([k, v]) => [[1, 3, 5].map(i => parseInt(k.substr(i, 2), 16)).join(', '), [1, 3, 5].map(i => parseInt(v.substr(i, 2), 16)).join(', ')]));
  const pinkText = (t) => t.replace('#0d9488,#15803d', '#c026d3,#86198f').replace(/#[0-9a-fA-F]{6}/g, h => PINK[h.toLowerCase()] || h).replace(/(rgba?\()(\d+, \d+, \d+)/g, (m, f, v) => f + (PINK_RGB[v] || v));
  const TOOL_ROOTS = '#td-app,#td-fab-min,#td-toast-banner,#td-roster,#td-remind,#td-dialog,#td-slot-pop,#td-att-rep,#td-att-panel,#td-preview-bar,#td-reg,#td-pick,#td-board';
  function tint(el) {
    if (el.tagName === 'STYLE') { const t = el.textContent, n = pinkText(t); if (n !== t) el.textContent = n; return; }
    const t = el.getAttribute('style'); if (t) { const n = pinkText(t); if (n !== t) el.setAttribute('style', n); }
  }
  function tintTree(n) {
    if (n.nodeType !== 1) return;
    if (!(n.closest(TOOL_ROOTS) || /^td-/.test(n.id || '') || (n.tagName === 'STYLE' && /td-/.test(n.textContent)))) return;
    tint(n); n.querySelectorAll('[style],style').forEach(tint);
  }
  let pinkOn = false;
  function startPink() {
    if (pinkOn || !document.body || !isGirls()) return;
    pinkOn = true;
    new MutationObserver(list => list.forEach(m => { if (m.type === 'childList') { m.addedNodes.forEach(tintTree); if (m.target.tagName === 'STYLE') tintTree(m.target); } else tintTree(m.target); }))
      .observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['style'] });
    document.querySelectorAll('style,[id^="td-"]').forEach(tintTree);
  }
  setInterval(() => { try { startPink(); } catch (e) {} }, 400);
  document.addEventListener('change', (e) => { if (e.target && e.target.id === 'td-cfg-gender') { setState(K_GENDER, e.target.value || null); location.reload(); } });
  function welcome(name) {
    if (!name || ssGet('td_v5_welcomed') === name) return;
    ssSet('td_v5_welcomed', name);
    showToast('أهلًا بك ' + (isGirls() ? 'أستاذة ' : 'أستاذ ') + name, 'info');
  }
  function headerTeacher() {
    for (const a of document.querySelectorAll('.navbar-nav-link')) {
      const m = a.textContent.replace(/\s+/g, ' ').trim().match(/^(.{5,60}?)\s*معلم([ةه]?)$/);
      if (m) { setState(K_FEMALE, m[2] ? '1' : null); return m[1].trim(); }
    }
    return '';
  }
  // ترحيب في رأس الأداة باسم المعلم أو المعلمة
  function greet() {
    const el = document.getElementById('td-hello'); if (!el) return;
    const w = accName().replace(/\s+(بن|بنت)\s+/g, ' ').split(/\s+/).filter(Boolean);
    // «عبد الرحمن» و«عبد الله» اسم واحد؛ والمعروض ثلاثي: الأول والأب والعائلة
    const parts = []; for (let i = 0; i < w.length; i++) parts.push(w[i] === 'عبد' && w[i + 1] ? w[i] + ' ' + w[++i] : w[i]);
    const three = parts.length > 3 ? [parts[0], parts[1], parts[parts.length - 1]] : parts;
    const text = three.length ? 'أهلًا بك ' + (isGirls() ? 'أستاذة: ' : 'أستاذ: ') + three.join(' ') : '';
    // على الشاشات الأضيق نُسقط «أهلًا بك» ليبقى الاسم كاملًا
    const shown = text ? (window.innerWidth < 1600 ? text.replace('أهلًا بك ', '') : text) + '  ▾' : '';
    if (el.textContent !== shown) el.textContent = shown;
    if (!el.getAttribute('role')) { el.setAttribute('role', 'button'); el.setAttribute('tabindex', '0'); el.setAttribute('aria-haspopup', 'menu'); el.title = 'حسابي'; el.style.cursor = 'pointer'; }
    el.style.display = text ? 'flex' : 'none';
    if (text) welcome(headerTeacher());
    schoolChip(el, !!text);
  }
  // اسم المدرسة بجانب اسم المعلم: المدرسة الوحيدة باسمها، وعند تعددها «مدارسي»
  const SCHOOL_NAME_RE = /^(?:ال)?(ابتدائية|متوسطة|ثانوية|روضة|مجمع|مدرسة)\s+[^:：]{3,55}$/;
  function learnSchoolName() {
    if (!/^\/(Dashboards|Home)?(\/|$)/i.test(location.pathname)) return;
    const found = new Set();
    document.querySelectorAll('span,a,p,h5,h6,small,div,label,li').forEach(e => {
      if (e.children.length > 1 || e.closest('#td-app,#td-board')) return;
      const t = e.textContent.replace(/\s+/g, ' ').trim();
      if (SCHOOL_NAME_RE.test(t)) found.add(t);
    });
    if (found.size === 1) setState('td_v5_school_name', Array.from(found)[0]);
  }
  setInterval(() => { try { learnSchoolName(); } catch (e) {} }, 3000);
  function schoolChip(hello, on) {
    let c = document.getElementById('td-school-chip');
    const stored = safeParse(getState(K_SCHOOLS), []), choices = viewChoices();
    const picked = choices.find(x => x[0] === viewFilter());
    // تصفية قديمة لم تعد ضمن الخيارات تعود إلى «الكل»
    if (on && choices.length && viewFilter() !== 'all' && !picked) setState('td_v5_filter', 'all');
    const label = choices.length ? (picked ? picked[1] : 'مدارسي') : ((stored[0] && stored[0].n) || getState('td_v5_school_name') || '');
    if (!on || !label) { if (c) c.remove(); return; }
    if (!c) {
      c = document.createElement('button'); c.type = 'button'; c.id = 'td-school-chip';
      hello.parentNode.insertBefore(c, hello.nextSibling);
    }
    const p = palette(), text = '🏫 ' + label + (choices.length ? ' ▾' : '');
    c.style.cssText = 'height:32px;border:1.5px solid ' + p.brand + ';background:' + p.surface + ';color:' + p.brandDark + ';border-radius:99px;padding:0 13px;font-family:inherit;font-weight:800;font-size:' + (window.innerWidth < 1600 ? 11.5 : 12) + 'px;cursor:' + (choices.length ? 'pointer' : 'default') + ';';
    if (c.textContent !== text) c.textContent = text;
    c.title = label;
  }
  function schoolMenu(anchor) {
    const old = document.getElementById('td-schoolmenu'); if (old) return old.remove();
    const choices = viewChoices(); if (!choices.length) return;
    const p = palette(), m = document.createElement('div'), r = anchor.getBoundingClientRect(), cur = viewFilter();
    m.id = 'td-schoolmenu'; m.dir = 'rtl';
    m.style.cssText = 'position:fixed;top:' + (r.bottom + 6) + 'px;left:' + Math.max(8, r.left + r.width / 2 - 130) + 'px;width:260px;z-index:2147483646;background:' + p.surface + ';border:1px solid ' + p.border + ';border-radius:12px;box-shadow:0 14px 34px rgba(15,23,42,.25);overflow:hidden;';
    m.innerHTML = [['all', 'الكل']].concat(choices).map(x => '<button type="button" data-view="' + escHtml(x[0]) + '" style="display:block;width:100%;text-align:right;border:0;border-bottom:1px solid ' + p.borderSoft + ';background:' + (x[0] === cur ? p.surfaceSoft : 'none') + ';color:' + p.text + ';padding:11px 14px;font-family:inherit;font-weight:800;font-size:13px;cursor:pointer;">' + (x[0] === cur ? '✓ ' : '') + escHtml(x[1]) + '</button>').join('');
    (document.getElementById('td-app') || document.body).appendChild(m);
  }
  document.addEventListener('click', (e) => {
    const t = e.target.closest ? e.target : null; if (!t) return;
    if (t.closest('#td-school-chip')) return schoolMenu(t.closest('#td-school-chip'));
    const m = document.getElementById('td-schoolmenu'); if (!m) return;
    const b = t.closest('#td-schoolmenu button[data-view]');
    if (b) {
      setState('td_v5_filter', b.dataset.view);
      activeTab = 'schedule'; setState(K_TAB, activeTab); lastSig = ''; renderDashboard(); greet();
    }
    m.remove();
  }, true);
  setInterval(greet, 800);
  // روابط الحساب هي روابط قائمة مدرستي نفسها
  const ACC_PATHS = { edit: '/SystemUser/Home/UpdateMyInformation', out: '/Auth/SignOut' };
  function accGo(kind) {
    // نصغّر الأداة حتى تبقى صفحة مدرستي ظاهرة ولا تعيدك الأداة إلى الجدول
    ssSet(K_MANUAL_LOCK, 'minimized'); ssSet('td_auto_nav', '3'); applyUiMode('minimized');
    location.assign(ACC_PATHS[kind]);
  }
  function accMenu(anchor) {
    const old = document.getElementById('td-accmenu'); if (old) return old.remove();
    const p = palette(), m = document.createElement('div'), r = anchor.getBoundingClientRect();
    m.id = 'td-accmenu'; m.dir = 'rtl'; m.setAttribute('role', 'menu');
    m.style.cssText = 'position:fixed;top:' + (r.bottom + 6) + 'px;left:' + Math.max(8, r.left + r.width / 2 - 105) + 'px;width:210px;z-index:2147483646;background:' + p.surface + ';border:1px solid ' + p.border + ';border-radius:12px;box-shadow:0 14px 34px rgba(15,23,42,.25);overflow:hidden;font-family:Tajawal,Segoe UI,Tahoma,sans-serif;';
    m.innerHTML = [['port', '🏅', 'ملف الإنجاز'], ['edit', '📝', 'تعديل بياناتي'], ['out', '🚪', 'تسجيل الخروج']].map(x => '<button type="button" role="menuitem" data-acc="' + x[0] + '" style="display:flex;gap:10px;align-items:center;width:100%;border:0;border-bottom:1px solid ' + p.borderSoft + ';background:none;padding:11px 14px;font-family:inherit;font-size:13.5px;font-weight:700;cursor:pointer;color:' + (x[0] === 'out' ? '#dc2626' : p.text) + ';"><span style="width:20px;">' + x[1] + '</span>' + x[2] + '</button>').join('');
    document.body.appendChild(m);
  }
  document.addEventListener('click', (e) => {
    const hello = e.target.closest && e.target.closest('#td-hello');
    if (hello) { e.stopPropagation(); return accMenu(hello); }
    const item = e.target.closest && e.target.closest('#td-accmenu [data-acc]'), m = document.getElementById('td-accmenu');
    if (m) m.remove();
    if (!item) return;
    if (item.dataset.acc === 'port') goService('port'); else accGo(item.dataset.acc);
  }, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target && e.target.id === 'td-hello') accMenu(e.target); if (e.key === 'Escape') { const m = document.getElementById('td-accmenu'); if (m) m.remove(); } });
  const ownerKey = (name) => { const w = nrm(name).split(/\s+/).filter(Boolean); return w.length ? w[0] + ' ' + w[w.length - 1] : ''; };
  const ownKeys = () => ['td_v5_school_name', 'td_v5_all', 'td_v5_missing', 'td_v5_rec', 'td_v5_studsrc', 'td_v5_classes', 'td_v5_roster', 'td_v5_register', K_DIST, K_WHO, K_PROF, K_STATS, K_REFL, K_LOG, K_HIST, K_SEQ, K_TPL, K_CUR, K_PREPMAP, K_SELECTED, K_QB_URL, K_LOOK, K_AUTO, K_AUTOST, K_ALERTS, K_TIMES, K_MINE, K_SCHOOL, K_SCHOOLS, K_SUBS, K_QUEUE, K_RUN, K_ATT, 'td_v5_slotadd', 'td_v5_sid1', 'td_v5_gender', 'td_v5_ctx', 'td_v5_noplan', 'td_v5_anchor', 'td_v5_attlog', 'td_v5_roster'];
  const dropState = (k) => { try { localStorage.removeItem(k); } catch (e) {} try { sessionStorage.removeItem(k); } catch (e) {} };
  // لكل معلم على المتصفح نفسه بياناته: تُحفظ بيانات السابق وتُستعاد بيانات الحالي
  function syncAccount() {
    const name = headerTeacher(); if (!name) return false;
    const key = ownerKey(name), was = getState(K_OWNER) || ownerKey(rawWho().teacher) || key;
    const first = !getState(K_OWNER);
    setState(K_NAME, name);
    // الجدول المحفوظ قد يكون لمعلم آخر: يُقرأ من جديد
    if (first) { dropState(K_LIVE_SLOTS); liveSlots = []; dropState(K_MINE); lastSig = ''; } // ليُقرأ الجدول من جديد فتستجيب أزراره
    if (was === key) { setState(K_OWNER, key); return false; }
    const old = {}; ownKeys().forEach(k => { const v = getState(k); if (v !== null) old[k] = v; });
    setState('td_v5_acc|' + was, JSON.stringify(old));
    const mine = safeParse(getState('td_v5_acc|' + key), {});
    ownKeys().forEach(k => { dropState(k); if (mine[k] !== undefined) setState(k, mine[k]); });
    setState(K_OWNER, key); dropState(K_PREP_BUSY);
    const seen = safeParse(getState('td_v5_seen'), null);
    if (seen && Date.now() - seen.t < 600000) setState(K_SCHOOLS, JSON.stringify(seen.list));
    dropState(K_LIVE_SLOTS); liveSlots = [];
    distPick = ''; Object.assign(bank, { scope: null, state: '', list: [], sel: new Set(), type: '', n: {} });
    loadEv(); welcome(name); redraw();
    return true;
  }
  const stageOf = (g) => (String(g).match(/ثانوي|متوسط|ابتدا/) || [''])[0];
  // المواد المسندة كما تظهر في جدول المعلم (تُحدَّث لكل مرحلة على حدة)
  function syncSubjects() {
    if (!liveSlots.length) return;
    const now = new Map(liveSlots.map(x => [x.subjectName + '|' + x.gradeName, { s: x.subjectName, g: x.gradeName }]));
    const stages = new Set(liveSlots.map(x => stageOf(x.gradeName)));
    const next = JSON.stringify(safeParse(getState(K_MINE), []).filter(m => !stages.has(stageOf(m.g))).concat(Array.from(now.values())));
    if (next !== getState(K_MINE)) setState(K_MINE, next);
  }
  const assigned = () => safeParse(getState(K_MINE), []);
  const taught = (d) => assigned().find(m => slotFits(d, { subjectName: m.s, gradeName: m.g }));
  function myDists() {
    const all = getDists();
    const subs = mySubKeys();
    if (subs.size) return Object.fromEntries(Object.entries(all).filter(([k]) => subs.has(k)));
    // قبل معرفة الحساب نعرض الكل؛ وبعدها لا يظهر إلا المسند في الجدول
    return assigned().length || accName() ? Object.fromEntries(Object.entries(all).filter(([, d]) => taught(d))) : all;
  }
  const mySubjects = () => Array.from(new Set(mySubKeys().size ? Object.values(myDists()).map(d => d.name) : assigned().map(m => m.s)));
  setInterval(() => { try { syncAccount(); syncSubjects(); } catch (e) { console.error('[TD5][account]', e); } }, 2000);
  document.addEventListener('DOMContentLoaded', () => { try { syncAccount(); } catch (e) {} });
  // مدارس المعلم من «قائمة المدارس» للتبديل بينها من داخل الأداة
  const K_SCHOOLS = 'td_v5_schools';
  const SCHOOL_LINK = 'a[href*="ChangeUserTypeToTeacherFromParent"]';
  const schoolName = (a) => { const c = a.closest('.card-body') || a.parentElement; return String(c.textContent || '').replace(/\s+/g, ' ').split('من نور')[0].trim().slice(0, 60); };
  function learnSchools() {
    const list = Array.from(document.querySelectorAll(SCHOOL_LINK)).filter(a => !inApp(a)).map(a => ({ n: schoolName(a), u: a.href })).filter(x => x.n);
    if (!list.length) return;
    const next = JSON.stringify(list);
    setState('td_v5_seen', JSON.stringify({ list, t: Date.now() }));
    if (next !== getState(K_SCHOOLS)) { setState(K_SCHOOLS, next); redraw(); }
  }
  setInterval(learnSchools, 1500);
  document.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest(SCHOOL_LINK);
    if (a && !inApp(a)) setState(K_SCHOOL, schoolName(a));
  }, true);
  // ---------- الجدول الموحّد لكل مدارس المعلم ----------
  // رابط الجدول يحمل معرّف المدرسة، وهو نفسه آخر جزء في رابط اختيارها
  const K_ALL = 'td_v5_all', K_MISS = 'td_v5_missing';
  const sidNow = () => /TeacherSchedule/i.test(location.pathname) ? String(new URLSearchParams(location.search).get('SchoolId') || '').toLowerCase() : '';
  const sidOf = (u) => { try { return new URL(u, location.href).pathname.split('/').filter(Boolean).pop().toLowerCase(); } catch (e) { return ''; } };
  const K_SID1 = 'td_v5_sid1';
  const schoolList = () => {
    const l = safeParse(getState(K_SCHOOLS), []); if (l.length) return l;
    const open = sidNow(); if (open && getState(K_SID1) !== open) setState(K_SID1, open);
    const sid = open || getState(K_SID1); if (!sid) return [];
    if (!getState(K_SCHOOL)) setState(K_SCHOOL, 'مدرستي');
    return [{ n: getState(K_SCHOOL), u: '/x/' + sid, solo: true }];
  };
  const SCHOOL_COLORS = ['#0369a1', '#7c3aed', '#b45309', '#be185d'];
  const schoolColor = (sid) => SCHOOL_COLORS[Math.max(0, schoolList().findIndex(x => sidOf(x.u) === sid)) % SCHOOL_COLORS.length];
  const shortSchool = (n) => String(n || '').replace(/^(مدرسة)\s+/, '').slice(0, 28);
  function dropForeign(sid) {
    const has = (l) => l.some(x => sidOf(x.u) === sid), stored = safeParse(getState(K_SCHOOLS), []);
    if (!stored.length || has(stored)) return;
    const seen = (safeParse(getState('td_v5_seen'), null) || {}).list || [], next = has(seen) ? seen : [];
    if (next.length) setState(K_SCHOOLS, JSON.stringify(next)); else dropState(K_SCHOOLS);
    const all = safeParse(getState(K_ALL), {}), keep = new Set(next.map(x => sidOf(x.u)).concat(sid));
    setState(K_ALL, JSON.stringify(Object.fromEntries(Object.entries(all).filter(([k]) => keep.has(k)))));
    [K_SCHOOL, K_SID1, K_MINE, 'td_v5_filter', 'td_v5_ctx', 'td_pending', K_LIVE_SLOTS].forEach(dropState);
    liveSlots = []; windowList = null; lastSync = 0; lastSig = ''; redraw();
  }
  function cacheSchool() {
    const sid = sidNow(); if (!sid || document.visibilityState === 'hidden') return;
    dropForeign(sid);
    const sc = schoolList().find(x => sidOf(x.u) === sid); if (!sc) return;
    const moved = getState(K_SCHOOL) !== sc.n;
    const g = gridScan(true), real = syncRealWeekDateFromMadrasati(); if (!g || !g.length || !real) return;
    const pm = safeParse(getState(K_PREPMAP), {}), wk = currentWeekKey();
    const slots = g.map(x => { const v = x.slot; if (!v.lessonPrepared && v.status !== 'missed' && prepRecent(pm, wk + '|' + v.id)) { v.lessonPrepared = true; v.status = 'prepared'; } return v; });
    stampDates(slots, wk);
    // الصفحة لمدرسة غير المخزّنة: نعتمد ما فيها
    if (moved || slots.some((x, i) => !liveSlots[i] || liveSlots[i].hdate !== x.hdate) || slots.map(x => x.id).join() !== liveSlots.map(x => x.id).join()) { setState(K_SCHOOL, sc.n); liveSlots = slots; setState(K_LIVE_SLOTS, JSON.stringify(slots)); redraw(); }
    const week = normHijri(real.rawStart), all = safeParse(getState(K_ALL), {}), old = all[sid] && all[sid].weeks && all[sid].weeks[week];
    const sig = (list) => JSON.stringify(list.map(x => [x.id, x.status, x.lessonPrepared, x.attendanceDone]));
    if (old && sig(old.slots) === sig(slots) && Date.now() - old.t < 600000) return;
    saveWeek(sid, sc.n, week, slots); redraw();
  }
  setInterval(() => { try { cacheSchool(); runPending(); } catch (e) { console.error('[TD5][all]', e); } }, 1500);
  // طلب الجدول كما ترسله صفحة المنصة نفسها عند تغيير الأسبوع؛ لا يبدّل المدرسة ولا يغيّر شيئًا
  const weekParams = () => {
    const base = typeof window.getTeacherScheduleUrl === 'string' ? window.getTeacherScheduleUrl : '';
    const d = document.getElementById('StartDateSchedule'), w = document.getElementById('ScheduleWeek');
    return base && d && d.value ? { base, date: d.value, num: w ? w.value : '0' } : null;
  };
  const fetchSlots = (sid, q) => rawSchedule(sid, q).then(list => list.map(x => x.slot));
  let sessionLost = 0;
  const SESSION_MSG = 'انتهت جلسة الدخول في مدرستي، سجّل الدخول من جديد';
  async function rawSchedule(sid, q) {
    const u = new URL(q.base, location.origin); u.searchParams.set('SchoolId', sid);
    const res = await fetch(u.pathname + u.search + '&week=' + encodeURIComponent(q.num) + '&ScheduleDate=' + q.date, { method: 'POST', credentials: 'include', headers: { 'X-Requested-With': 'XMLHttpRequest' } });
    let j = null; try { j = await res.json(); } catch (e) {}
    if (res.status === 401 || /\/Auth\//i.test(res.url || '') || (!j && res.ok)) { sessionLost = Date.now(); throw new Error('session'); }
    if (!res.ok || !j || typeof j.html !== 'string') throw new Error('schedule ' + res.status);
    sessionLost = 0;
    const doc = new DOMParser().parseFromString(j.html, 'text/html');
    doc.querySelectorAll('script,iframe,img,link').forEach(e => e.remove());
    if (!doc.querySelector('table')) throw new Error('no table');
    const box = document.createElement('div');
    box.style.cssText = 'position:absolute;left:-20000px;top:0;width:1200px;pointer-events:none';
    box.setAttribute('aria-hidden', 'true'); box.innerHTML = doc.body.innerHTML;
    document.body.appendChild(box);
    try {
      return tableScan(box).map(x => {
        const td = x.box.closest('td') || x.box, cards = td.querySelectorAll('.cs-lesson-card'), a = td.querySelector('a[href]');
        return { slot: x.slot, data: cards.length === 1 ? cards[0].getAttribute('data-data') : '', href: a ? a.getAttribute('href') : '', waiting: !!td.querySelector('.schedule-card.waiting'), html: td.innerHTML };
      });
    } finally { box.remove(); }
  }
  const fetching = new Set(), failed = {};
  function saveWeek(sid, n, week, slots) {
    const all = safeParse(getState(K_ALL), {}), e = all[sid] && all[sid].weeks ? all[sid] : { weeks: {} };
    e.n = n; e.weeks[week] = { t: Date.now(), slots };
    Object.keys(e.weeks).sort((x, y) => e.weeks[y].t - e.weeks[x].t).slice(8).forEach(k => delete e.weeks[k]);
    all[sid] = e; setState(K_ALL, JSON.stringify(all));
  }
  function pullOthers() {
    const sid = sidNow(), q = weekParams(), real = syncRealWeekDateFromMadrasati();
    if (!sid || !q || !real || document.visibilityState === 'hidden') return;
    dropForeign(sid);
    const week = normHijri(real.rawStart), all = safeParse(getState(K_ALL), {});
    schoolList().forEach(x => {
      const id = sidOf(x.u), key = id + '|' + week, have = all[id] && all[id].weeks && all[id].weeks[week];
      if (id === sid || fetching.has(key) || (have && Date.now() - have.t < 90000) || Date.now() - (failed[key] || 0) < 20000) return;
      fetching.add(key);
      fetchSlots(id, q).then(slots => { saveWeek(id, x.n, week, slots); redraw(); })
        .catch(e => {
          if (e.message === 'no table') { saveWeek(id, x.n, week, []); redraw(); return; } // مدرسة بلا جدول
          failed[key] = Date.now(); console.warn('[TD5][fetch]', e);
        })
        .then(() => fetching.delete(key));
    });
  }
  setInterval(() => { try { pullOthers(); } catch (e) {} }, 500);
  // حصص المدارس الأخرى لنفس الأسبوع المعروض
  function otherSchools(dates) {
    const cur = schoolList().find(x => x.n === getState(K_SCHOOL)), curSid = sidNow() || (cur ? sidOf(cur.u) : '');
    const all = safeParse(getState(K_ALL), {}), week = normHijri(dates['الأحد']);
    const list = schoolList().map(x => ({ sid: sidOf(x.u), n: x.n, u: x.u })).filter(x => x.sid !== curSid);
    return { curSid, week, list: list.map(x => Object.assign(x, { data: (all[x.sid] && all[x.sid].weeks && all[x.sid].weeks[week]) ? Object.assign({ week }, all[x.sid].weeks[week]) : null })) };
  }
  // تنفيذ إجراء على حصة من مدرسة أخرى: ننتقل إليها ثم ننفذه
  function goSchool(sid, id, act) {
    if (getState(K_PREP_BUSY) === '1') return showToast('انتظر حتى ينتهي التحضير، أو أوقفه', 'warn');
    const x = schoolList().find(v => sidOf(v.u) === sid); if (!x) return;
    const real = syncRealWeekDateFromMadrasati();
    ssSet('td_pending', id ? JSON.stringify({ sid, id, act, week: real ? real.rawStart : '', t: Date.now() }) : '');
    if (id && real) pinWeek(real.rawStart); // تعود الأداة إلى الأسبوع نفسه بعد تبديل المدرسة
    setState(K_SCHOOL, x.n); dropState(K_LIVE_SLOTS); liveSlots = []; ssSet('td_goto', String(Date.now()));
    showToast('الانتقال إلى ' + x.n + '…', 'info'); location.assign(x.u);
  }
  let pendNav = false;
  function runPending() {
    const q = safeParse(ssGet('td_pending'), null); if (!q) return;
    if (Date.now() - q.t > 90000) return ssSet('td_pending', '');
    if (sidNow() !== q.sid || !gridScan() || pendNav || aligning || navBusy) return;
    const real = syncRealWeekDateFromMadrasati(true); if (!real) return;
    // المدرسة تُفتح على الأسبوع الحالي: ننتقل أولًا إلى أسبوع الحصة
    if (q.week && normHijri(real.rawStart) !== normHijri(q.week)) {
      pendNav = true;
      ensureWeekStart(q.week).then(async ok => {
        await sleep(500); lastSig = ''; scrapeSchedule(); renderDashboard(); pendNav = false;
        if (!ok) { ssSet('td_pending', ''); showToast('تعذّر الانتقال إلى أسبوع الحصة. انتقل إليه ثم اضغط مرة أخرى.', 'warn'); }
      });
      return;
    }
    if (!liveSlots.some(x => x.id === q.id)) return;
    ssSet('td_pending', '');
    if (q.act === 'att') startAttendance(q.id); else if (q.act === 'edit' || q.act === 'delete') lessonAction(q.id, q.act, true); else { if (q.act === 'quick') quickAdds([q.id]); prepareOne(q.id); }
  }
  // ---------- المسار المباشر: الطلبات نفسها التي ترسلها صفحات المنصة، بجلسة المعلم وبضغطة منه ----------
  let directBusy = false, directStop = false, job = { title: '', pct: 0 };
  async function req(url, form, xhr) {
    const ac = new AbortController(), t = setTimeout(() => ac.abort(), 20000);
    try {
      const o = { credentials: 'include', signal: ac.signal, headers: xhr === false ? {} : { 'X-Requested-With': 'XMLHttpRequest' } };
      if (form) { o.method = 'POST'; o.body = new URLSearchParams(form); }
      const r = await fetch(url, o);
      if (!r.ok || (r.redirected && /\/(Login|LogOn)\b/i.test(r.url))) throw new Error('http ' + r.status);
      return await r.text();
    } finally { clearTimeout(t); }
  }
  const parseDoc = (h) => new DOMParser().parseFromString(h, 'text/html');
  async function useSchool(sid) {
    const x = schoolList().find(v => sidOf(v.u) === sid); if (!x) throw new Error('school');
    if (x.solo) return;
    await req(x.u, null, false);
  }
  function formPairs(root) {
    const out = [];
    root.querySelectorAll('input[name],select[name],textarea[name]').forEach(e => {
      const ty = (e.getAttribute('type') || '').toLowerCase();
      if (['submit', 'button', 'file', 'image', 'reset'].includes(ty) || e.hasAttribute('disabled')) return;
      if ((ty === 'checkbox' || ty === 'radio') && !e.hasAttribute('checked')) return;
      out.push([e.getAttribute('name'), e.value]);
    });
    return out;
  }
  // تحضير حصة واحدة بإثراء واحد. أي تعثّر قبل الحفظ يعيد سببًا فيكمل المسار المعتاد
  async function directPrepare(sid, slotId, q, step) {
    const list = await rawSchedule(sid, q), x = list.find(v => v.slot.id === slotId);
    if (!x) return { why: 'missing' };
    if (x.slot.lessonPrepared) return { ok: true, x, list };
    if (!x.data || !x.waiting) return { why: 'card' };
    step(1, 'فتح صفحة التحضير');
    const open = await req('/Teacher/Lessons/MultiLessonDetailsNew', { data: x.data }, false);
    const at = open.indexOf('function loadPostAction'), m = at > -1 && open.slice(at, at + 1500).match(/data:\s*\{\s*Data:\s*"([^"]*)"/);
    if (!m) return { why: 'open' };
    const F = parseDoc(await req('/Teacher/Lessons/MlutiLessonPlan', { Data: m[1] })).querySelector('#LessonForm');
    const V = (n) => { const e = F && F.querySelector('[name="' + n + '"]'); return e ? e.value : ''; };
    const tt = V('TimeTableId'), sub = V('SubjectId');
    if (!F || !V('__RequestVerificationToken') || !tt || !sub) return { why: 'form' };
    step(2, 'تجهيز مكونات الدرس');
    const comp = parseDoc(await req('/Teacher/LectureTools/GetLessonComponants', { LectureClassId: '0', TreeId: 'NaN', CopyMode: 'false', lessonType: '2', subjectId: sub, lessonTempleateType: '1', IsDraft: 'False', StartDate: V('StartDate'), typelesson: '2', DraftIdEnc: '' }));
    step(3, 'البحث في بنك الإثراءات');
    await req('/Teacher/LectureTools/AddActivity', { lectureActivitiesList: '', selectedUnitId: sub, lessonId: 'NaN', childOfSubject: '-1', schoolId: sid, CHAPCURRID: '', TimeTableId: tt, SubjectId: sub });
    const bank = JSON.parse(await req('/Teacher/LectureTools/GetActivitiesList', { lectureActivitiesList: '', selectedUnitId: sub, treeId: '0', childOfSubject: sub, schoolId: sid, TimeTableId: tt }));
    step(4, 'إرفاق الإثراء');
    const ld = parseDoc(bank.html || ''), btn = ld.querySelector('.selectActivity');
    const id = btn && ((btn.getAttribute('onclick') || '').match(/'([^']+)'/) || [])[1];
    if (!id) return { why: 'no-enrichment' };
    const g = (k) => { const e = ld.querySelector('[id="' + k + '_' + id + '"]'); return e ? e.value : ''; };
    await req('/Teacher/LectureTools/AddActivityToLecture', { activityId: id, SchoolId: V('SchoolId'), selectedUnitId: sub, TimeTableId: tt, activityName: g('activityName'), activityType: g('activityType'), filePath: g('filePath') });
    const st = Array.from(comp.querySelectorAll('[name=strategies]'));
    if (!st.some(e => e.hasAttribute('checked'))) { const pick = st.filter(e => e.value === '4' || e.value === '5'); (pick.length ? pick : st.slice(0, 2)).forEach(e => e.setAttribute('checked', '')); }
    const tool = comp.querySelector('[name=teachingTools]'); if (tool) tool.setAttribute('checked', '');
    let body = formPairs(F).filter(p => p[0] !== 'LectureExamsList[0].lectureExamGoal');
    const have = new Set(body.map(p => p[0]));
    formPairs(comp).forEach(p => { if (!have.has(p[0])) body.push(p); });
    let note = false;
    body = body.filter(p => p[0] !== 'TeacherNote' || (!note && (note = true)));
    body.push(['SelectedTrees_2', ''], ['LectureClassLearningResources[0].ActivityType', g('activityType')], ['LectureClassLearningResources[0].ActivityPath', g('filePath')], ['LectureClassLearningResources[0].Name', g('activityName')], ['LectureClassLearningResources[0].ActivityId_Enc', id]);
    const link = body.find(p => p[0] === 'hfAttachLinkUrl'); if (link) body.push(['hfAttachLinkUrl', link[1]]);
    body = body.map(([k, v]) => k === 'LessonType' || k === 'hfLevelsCount' ? [k, '2'] : k === 'IsDraft' ? [k, 'false'] : k === 'SelectedUnitId' ? [k, sub] : [k, v]);
    step(5, 'حفظ الدرس');
    // بعد إرسال الحفظ لا نعيد المحاولة بطريقة أخرى إلا بعد قراءة الجدول
    await req('/Teacher/Lessons/SaveLastLessonPlan', body, false).catch(e => console.warn('[TD5][direct]', e));
    step(6, 'التأكد من الجدول');
    for (let i = 0; i < 3; i++) {
      try {
        const l2 = await rawSchedule(sid, q), y = l2.find(v => v.slot.id === slotId);
        if (y && y.slot.lessonPrepared) return { ok: true, x: y, list: l2 };
        if (y && y.waiting && i === 2) return { why: 'not-saved' };
      } catch (e) {}
      await sleep(1000);
    }
    return { why: 'unverified' };
  }
  function lectureObjs(h) {
    const out = []; let k = 0;
    while ((k = h.indexOf('"LectureIdEnc"', k)) > -1) {
      let s = k, e = k, d = 0;
      while (s > 0) { s--; if (h[s] === '}') d++; if (h[s] === '{') { if (!d) break; d--; } }
      d = 0;
      while (e < h.length) { if (h[e] === '{') d++; if (h[e] === '}') { if (!d) break; d--; } e++; }
      try { out.push(JSON.parse(h.slice(s, e + 1))); } catch (x) {}
      k += 14;
    }
    return out;
  }
  // نعدّل بطاقة المنصة نفسها لتطابق الخادم، فلا تعود الحالة القديمة
  function patchCell(slot, tdHtml) {
    const el = findLiveCellForSlot(slot), td = el && el.closest('td'); if (!td) return;
    const t = document.createElement('template'); t.innerHTML = tdHtml;
    const a = td.querySelector('a[href]'), b = t.content.querySelector('a[href]');
    const c = td.querySelector('.schedule-card'), d = t.content.querySelector('.schedule-card');
    if (a && b) a.setAttribute('href', b.getAttribute('href'));
    if (c && d) { c.className = d.className; c.innerHTML = d.innerHTML; }
    gridCache = { t: 0, val: null };
  }
  function applyFresh(sid, home, week, res) {
    const sc = schoolList().find(v => sidOf(v.u) === sid);
    if (sc) saveWeek(sid, sc.n, normHijri(week), res.list.map(v => v.slot));
    if (sid !== home) return;
    const real = syncRealWeekDateFromMadrasati(); if (real && normHijri(real.rawStart) !== normHijri(week)) return;
    const mine = liveSlots.find(v => v.id === res.x.slot.id);
    if (mine) { patchCell(mine, res.x.html); mine.lessonPrepared = res.x.slot.lessonPrepared; mine.status = res.x.slot.status; setState(K_LIVE_SLOTS, JSON.stringify(liveSlots)); }
  }
  const paintJob = (patch) => { Object.assign(job, patch); renderRunBanner(); };
  setInterval(() => { if (directBusy) renderRunBanner(); }, 500);
  function endDirect() { directBusy = false; renderRunBanner(); lastSig = ''; renderDashboard(); setTimeout(refreshWindow, 300); }
  const approvedDist = (slot) => Object.values(getDists()).some(d => d.approved && slotFits(d, slot));
  // آخر أسبوع ومدرسة قرأناهما من الجدول: تكفي لإرسال الطلبات ولو كانت صفحة المنصة خلف الأداة غير الجدول
  function weekCtx() {
    const q = weekParams(), sid = sidNow(), r = syncRealWeekDateFromMadrasati();
    if (q && sid && r) { const c = { q, sid, week: r.rawStart }; ssSet('td_v5_ctx', JSON.stringify(c)); return c; }
    const c = safeParse(ssGet('td_v5_ctx'), null), x = c && schoolList().find(v => v.n === getState(K_SCHOOL));
    if (c && x) c.sid = sidOf(x.u);
    return c;
  }
  const canDirect = () => !!(schoolList().length && weekCtx());
  const viewSlot = (oth, sid, id) => (sid === oth.curSid ? liveSlots : (((oth.list.find(o => o.sid === sid) || {}).data || {}).slots || [])).find(v => v.id === id);
  const onlyEnrich = (slot) => addsFor(slot.id, getCfg()).join() === 'enrichment';
  const timeKey = (t) => (t.week ? Number(dateKey(t.week).replace(/\D/g, '')) * 1000 : 0) + dayIdx(t.slot) * 100 + t.slot.periodOrder;
  // إضافات كل نوع: السريع إثراء ما لم يختر المعلم غيره قبل الضغط، والقابلة للتحضير بحسب الواجهة، والتلقائي بحسب آخر تحضير
  const K_LAST = 'td_v5_lastadds';
  const classKey = (x) => nrm(x.subjectName + '|' + x.gradeName + '|' + x.sectionCode);
  const quickAddsOf = (x) => slotAddMap()[x.id] || ['enrichment'];
  const autoAddsOf = (x) => { const l = safeParse(getState(K_LAST), {}); return l[classKey(x)] || l['*'] || ['enrichment']; };
  function rememberAdds(slot, adds) {
    if (!adds.length) return;
    const l = safeParse(getState(K_LAST), {}); l[classKey(slot)] = adds; l['*'] = adds; setState(K_LAST, JSON.stringify(l));
  }
  const forgetChoice = (id) => { const m = slotAddMap(); delete m[id]; setState(K_SLOTADD, JSON.stringify(m)); };
  const WHY = { plan: 'توزيع منهج معتمد', adds: 'إضافة غير الإثراء', 'no-enrichment': 'لا يوجد إثراء في البنك', 'not-saved': 'المنصة لم تقبل الحفظ', error: 'خطأ في الاتصال' };
  async function quickDirect(targets, opts) { // [{sid, slot}]
    const o = Object.assign({ kind: 'التحضير السريع', quick: true }, opts);
    const addsOf = o.addsOf || (o.quick ? quickAddsOf : (x) => addsFor(x.id, getCfg()));
    if (directBusy || getState(K_PREP_BUSY) === '1') return showToast('انتظر حتى ينتهي التحضير الجاري', 'warn');
    if (!targets.length) return showToast('لا توجد حصص قابلة للتحضير', 'warn');
    targets = targets.slice().sort((a, b) => timeKey(a) - timeKey(b)); // بالتسلسل الزمني
    const c = weekCtx(), q = c.q, home = c.sid, week = c.week, n = targets.length;
    const done = [], left = [], whys = [], early = []; let cur = home, unsure = 0;
    directBusy = true; directStop = false; job = { title: o.kind, pct: 0, stop: n > 1, line: '', note: '' };
    try {
      for (let i = 0; i < n && !directStop; i++) {
        const t = targets[i], { sid, slot } = t, wk = t.week || week, tq = t.date ? Object.assign({}, q, { date: t.date }) : q, of = n > 1 ? 'الحصة ' + (i + 1) + ' من ' + n + ' · ' : '';
        const step = (k, m) => paintJob({ pct: Math.round((i + k / 7) * 100 / n), note: of + m });
        paintJob({ line: slotLine(slot) }); step(0.5, 'قراءة الجدول');
        // التوزيع المعتمد يختار الدرس من صفحة المنصة، وغير الإثراء يحتاجها كذلك
        if (approvedDist(slot) || addsOf(slot).join() !== 'enrichment') { left.push(t); whys.push(approvedDist(slot) ? 'plan' : 'adds'); continue; }
        let r;
        try { if (sid !== cur) { cur = ''; await useSchool(sid); cur = sid; } r = await directPrepare(sid, slot.id, tq, step); }
        catch (e) { console.warn('[TD5][direct]', e); r = { why: 'error' }; }
        if (r.ok) {
          step(7, 'تم الحفظ');
          applyFresh(sid, home, wk, r);
          const pm = safeParse(getState(K_PREPMAP), {}); pm[wk + '|' + slot.id] = Date.now(); setState(K_PREPMAP, JSON.stringify(pm));
          rememberAdds(slot, ['enrichment']); forgetChoice(slot.id);
          const label = [slot.dayName + ' ' + (slot.hdate || slotHijriDate(slot.dayName)) + 'هـ', slot.periodNum, slot.subjectName, slot.gradeName + (slot.sectionCode !== '—' ? ' / فصل ' + slot.sectionCode : '')].join(' · ');
          done.push(label);
          pushLog({ id: 'log-' + Date.now(), timestamp: new Date().toLocaleString('en-GB').slice(0, 16), dayName: slot.dayName, periodNum: slot.periodNum, subjectName: slot.subjectName, gradeSection: slot.gradeName + ' / ' + slot.sectionCode, unitName: '—', lessonName: '—', addonType: 'enrichment' });
        } else if (r.why === 'unverified') unsure++;
        else if (r.why === 'not-saved' && nearLimit(slot)) early.push(slot); // لم يفتح وقتها: لا فائدة من طريقة أخرى
        else { console.warn('[TD5][direct]', r.why); left.push(targets[i]); whys.push(r.why); }
      }
    } finally {
      if (cur !== home) await useSchool(home).catch(() => showToast('حدّث الصفحة قبل المتابعة', 'warn'));
      endDirect(); lastSync = 0;
    }
    if (unsure) showToast('أُرسل حفظ ' + unsure + ' حصة ولم أستطع التأكد. راجع الجدول قبل إعادة التحضير.', 'warn');
    if (early.length) showToast(early.length + ' حصة لم يفتح وقتها بعد: المنصة تقبل ما يبدأ خلال 7 أيام بالساعة', 'info');
    if (o.auto && directStop) setState(K_AUTOST, JSON.stringify({ stopped: Date.now() }));
    if (left.length && !directStop) {
      showToast((done.length ? 'حُضّر ' + done.length + ' مباشرة، و' : '') + 'أكمل ' + left.length + ' بالطريقة المعتادة (' + Array.from(new Set(whys.map(w => WHY[w] || 'تعذّر فتح الحصة مباشرة'))).join('، ') + ')', 'info');
      return quickFallback(left, home, week, o);
    }
    if (o.auto) { autoSay('حضّر ' + done.length); if (done.length) showToast('التحضير التلقائي: حُضّر ' + done.length, 'success'); }
    else if (done.length > 1) showBatchResult({ done, failed: unsure + left.length });
    else if (done.length) showToast('✅ تم تحضير الدرس', 'success');
  }
  function quickFallback(left, home, week, o) {
    left.forEach(t => {
      if (o.quick) quickAdds([t.slot.id]);
      else if (o.auto) { const m = slotAddMap(); m[t.slot.id] = autoAddsOf(t.slot); setState(K_SLOTADD, JSON.stringify(m)); }
    });
    const one = left[0];
    if (left.length === 1 && normHijri(one.week || week) === normHijri(week)) {
      if (one.sid !== home) return goSchool(one.sid, one.slot.id, o.quick ? 'quick' : 'prep');
      pinWeek(); return prepareOne(one.slot.id, o.kind);
    }
    const steps = [];
    left.slice().sort((a, b) => (a.sid === home ? 0 : 1) - (b.sid === home ? 0 : 1)).forEach(t => {
      const w = t.week || week; let st = steps.find(x => x.sid === t.sid && x.week === w);
      if (!st) steps.push(st = { sid: t.sid, week: w, ids: [] });
      st.ids.push(t.slot.id);
    });
    ssSet('td_chain', JSON.stringify({ steps, kind: o.kind, t: Date.now() })); chainTick();
  }
  // ---------- حصص الأيام السبعة القادمة في كل المدارس ----------
  let windowList = null;
  const gregKey = (d) => d.getFullYear() + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + String(d.getDate()).padStart(2, '0');
  async function windowTargets() {
    const c = weekCtx(); if (!c) throw new Error('no context');
    const sun = new Date(); sun.setHours(12, 0, 0, 0); sun.setDate(sun.getDate() - sun.getDay() + (sun.getDay() >= 5 ? 7 : 0));
    const today = new Date().setHours(12, 0, 0, 0), out = [];
    let good = 0, bad = null;
    for (const off of [0, 7]) {
      const start = new Date(sun); start.setDate(sun.getDate() + off);
      const week = normHijri(formatHijriDate(start)), date = gregKey(start);
      for (const x of schoolList()) {
        const sid = sidOf(x.u);
        let list;
        try { list = await rawSchedule(sid, Object.assign({}, c.q, { date })); good++; }
        catch (e) {
          if (e.message === 'session') throw e;
          if (e.message !== 'no table') { bad = e; console.warn('[TD5][window] ' + x.n, e); }
          continue;
        }
        list.forEach(v => {
          const slot = v.slot, wd = WEEK_DAYS.find(d => d.key === slot.dayName); if (!wd) return;
          const day = new Date(start); day.setDate(start.getDate() + wd.offset);
          slot.hdate = normHijri(formatHijriDate(day));
          const diff = Math.round((day - today) / 86400000);
          if (diff >= 0 && diff <= 7 && slot.status !== 'missed' && !slot.lessonPrepared && !getHolidayForDate(slot.hdate, getCfg()) && !isOut(slot)) out.push({ sid, slot, week, date });
        });
      }
    }
    if (!good && bad) throw bad; // لم تُقرأ أي مدرسة
    windowList = out;
    return out;
  }
  async function refreshWindow() {
    const before = windowList ? windowList.length : -1;
    try { await windowTargets(); } catch (e) { console.warn('[TD5][window]', e); return; }
    if (windowList.length !== before && idle()) { lastSig = ''; redraw(); }
  }
  // تحديث الجدول من الخادم تلقائيًا: عند فتح الأداة، وبعد كل تغيير، وكل دقيقة
  let syncing = false, lastSync = 0, lastTry = 0;
  const idle = () => !directBusy && getState(K_PREP_BUSY) !== '1' && !getAct() && !getAtt() && !pendNav && !aligning && !navBusy && !document.getElementById('td-dialog');
  function applyList(sid, week, list, byHand) {
    const sc = schoolList().find(v => sidOf(v.u) === sid); if (!sc) return;
    const real = syncRealWeekDateFromMadrasati(), mineNow = sc.n === getState(K_SCHOOL) && (!real || normHijri(real.rawStart) === normHijri(week));
    if (mineNow) {
      const pm = safeParse(getState(K_PREPMAP), {});
      let changed = list.length !== liveSlots.length;
      const next = list.map(v => {
        const slot = v.slot, k = week + '|' + slot.id, old = liveSlots.find(y => y.id === slot.id);
        if (!slot.lessonPrepared && typeof pm[k] === 'number') { if (byHand || Date.now() - pm[k] > 30000) delete pm[k]; else { slot.lessonPrepared = true; slot.status = 'prepared'; } }
        if (old) { slot.preparedLesson = old.preparedLesson; slot.attendanceDone = slot.attendanceDone || old.attendanceDone; }
        if (!old || old.status !== slot.status || old.lessonPrepared !== slot.lessonPrepared) { changed = true; if (old && sidNow() === sid) patchCell(old, v.html); }
        return slot;
      });
      stampDates(next, week);
      if (next.some(v => (liveSlots.find(y => y.id === v.id) || {}).hdate !== v.hdate)) changed = true;
      setState(K_PREPMAP, JSON.stringify(pm));
      saveWeek(sid, sc.n, normHijri(week), next);
      if (changed) { liveSlots = next; setState(K_LIVE_SLOTS, JSON.stringify(next)); lastSig = ''; redraw(); }
    } else saveWeek(sid, sc.n, normHijri(week), list.map(v => v.slot));
  }
  async function syncNow(byHand) {
    const c = canDirect() && weekCtx(); if (!c || syncing || (!byHand && !idle())) return false;
    syncing = true; lastTry = Date.now();
    try {
      const list = await rawSchedule(c.sid, c.q); if (!list.length || (!byHand && !idle())) return false;
      applyList(c.sid, c.week, list, byHand);
      // المدارس الأخرى تُقرأ من جديد
      const all = safeParse(getState(K_ALL), {});
      Object.keys(all).forEach(id => { const w = all[id].weeks && all[id].weeks[normHijri(c.week)]; if (w && id !== c.sid) w.t = 0; });
      setState(K_ALL, JSON.stringify(all));
      lastSync = Date.now(); refreshWindow(); return true;
    } catch (e) { console.warn('[TD5][sync]', e); return false; }
    finally { syncing = false; }
  }
  setInterval(() => { if (document.visibilityState !== 'hidden' && Date.now() - lastSync > 60000 && Date.now() - lastTry > 10000) syncNow(); }, 2000);
  // تحضير طُلب قبل أن يُقرأ الجدول: نفتحه ثم نكمل من تلقاء الأداة
  setInterval(() => {
    const r = safeParse(ssGet('td_resume_quick'), null); if (!r) return;
    if (Date.now() - r.t > 60000) return ssSet('td_resume_quick', '');
    if (!liveSlots.length || !canDirect() || !idle()) return;
    ssSet('td_resume_quick', ''); prepareEverywhere(r.quick);
  }, 1000);
  // تأكيد المنصة «هناك حصص قبل الموعد…» أثناء تحضير طلبه المعلم: نتابع دون توقف
  setInterval(() => {
    if (getState(K_PREP_BUSY) !== '1' || !getRun()) return;
    const yes = Array.from(document.querySelectorAll('button,a,.btn')).find(b => {
      if (inApp(b) || !isVisible(b) || nrm(getControlLabel(b)) !== nrm('نعم')) return false;
      let box = b.parentElement;
      for (let i = 0; box && i < 5; i++, box = box.parentElement) if (nrm(txt(box)).includes(nrm('هناك حصص قبل الموعد'))) return true;
      return false;
    });
    if (yes) hardClick(yes);
  }, 700);
  // ---------- التحديد ----------
  const selKey = (week, sid, id) => week + '|' + sid + '|' + id;
  function selectedItems() {
    const oth = otherSchools(getWeekDatesMap(currentWeekOffset)), sel = new Set(getSelectedIds()), out = [];
    const add = (sid, sc, slots) => slots.forEach(slot => { if (inView(slot, sid) && sel.has(selKey(oth.week, sid, slot.id))) out.push({ sid, sc, slot }); });
    add(oth.curSid, '', liveSlots);
    oth.list.forEach(o => add(o.sid, o.n, o.data ? o.data.slots : []));
    return out;
  }
  const allKeys = () => {
    const oth = otherSchools(getWeekDatesMap(currentWeekOffset));
    return liveSlots.filter(v => inView(v, oth.curSid)).map(v => selKey(oth.week, oth.curSid, v.id))
      .concat(...oth.list.map(o => (o.data ? o.data.slots : []).filter(v => inView(v, o.sid)).map(v => selKey(oth.week, o.sid, v.id))));
  };
  function prepareSelected() {
    const items = selectedItems().filter(t => preparable(t.slot));
    if (!items.length) return showToast('لا توجد في المحدد حصص قابلة للتحضير', 'warn');
    saveSelectedIds([]); renderDashboard();
    if (canDirect()) return quickDirect(items, { kind: 'تحضير الحصص المحددة', quick: false });
    const here = items.filter(t => !t.sc).map(t => t.slot.id);
    if (here.length) { pinWeek(); startBatch(here, 'تحضير الحصص المحددة'); }
  }
  // الضغط على «حذف الدرس» ثم «نعم» في صفحة الحصة نفسها داخل إطار مخفي، وتعيد رسالة المنصة إن وُجدت
  async function deleteViaFrame(page) {
    const f = document.createElement('iframe');
    f.setAttribute('aria-hidden', 'true'); f.tabIndex = -1;
    f.style.cssText = 'position:fixed;left:-3000px;top:0;width:1200px;height:800px;border:0;';
    document.body.appendChild(f);
    const wait = async (fn, times) => {
      for (let i = 0; i < times; i++) {
        await sleep(200);
        try { const d = f.contentDocument, v = d && d.body && fn(d); if (v) return v; } catch (e) {}
      }
      return null;
    };
    try {
      f.src = page;
      const btn = await wait(d => d.querySelector('[onclick*="confirmDeleteLesson"]'), 75);
      if (!btn) return 'لم يظهر زر «حذف الدرس» في صفحة الحصة';
      await sleep(300); btn.click();
      const yes = await wait(d => { const y = d.querySelector('#ConfirmDeleteButton'); return y && /DeleteLessonFormTable/.test(y.getAttribute('href') || '') && y; }, 25);
      if (!yes) return 'لم تظهر نافذة تأكيد الحذف';
      const old = f.contentDocument; yes.click();
      const res = await wait(d => {
        if (d === old || d.readyState !== 'complete') return null;
        const m = d.querySelector('.ui-pnotify-text,.toast-message,.swal2-html-container');
        return { msg: m ? txt(m).trim() : '' };
      }, 40);
      return res ? res.msg : '';
    } finally { f.remove(); }
  }
  async function deleteSelected() {
    const items = selectedItems().filter(t => t.slot.lessonPrepared).sort((a, b) => timeKey(b) - timeKey(a));
    if (!items.length || directBusy) return;
    if (!canDirect()) return showToast('افتح الجدول الدراسي ثم أعد المحاولة', 'warn');
    const names = items.map(t => '• ' + slotLine(t.slot) + (t.sc ? ' · ' + shortSchool(t.sc) : '')).join('\n');
    if (!(await askDelete('عدد الدروس: ' + items.length + '\n' + names))) return;
    saveSelectedIds([]);
    return deleteMany(items.map(t => ({ sid: t.sid, slot: t.slot })));
  }
  // حذف مباشر: مدرسة مدرسة. معرّفات الدروس تُقرأ معًا، ثم أوامر الحذف، ثم تأكيد واحد من الجدول
  async function deleteMany(items) {
    const c = canDirect() && weekCtx();
    if (!c) return showToast('افتح الجدول الدراسي ثم أعد المحاولة', 'warn');
    if (directBusy || getState(K_PREP_BUSY) === '1') return showToast('انتظر حتى تنتهي المهمة الجارية', 'warn');
    const home = c.sid, n = items.length, bad = [], unsure = []; let ok = 0, seen = 0, cur = home;
    const sids = Array.from(new Set(items.map(t => t.sid))).sort((a, b) => (a === home ? 0 : 1) - (b === home ? 0 : 1));
    directBusy = true; directStop = false; job = { title: 'حذف التحضير', stop: n > 1, line: n > 1 ? n + ' دروس' : slotLine(items[0].slot), pct: 2, note: 'قراءة الجدول' }; renderRunBanner();
    const step = (frac, m) => paintJob({ pct: Math.max(job.pct, Math.round(frac * 100 / n)), note: m });
    try {
      for (const sid of sids) {
        if (directStop) break;
        const group = items.filter(t => t.sid === sid), sent = [];
        try {
          if (sid !== cur) { cur = ''; step(seen + 0.05, 'الانتقال إلى المدرسة الأخرى'); await useSchool(sid); cur = sid; }
          const list = await rawSchedule(sid, c.q);
          step(seen + 0.2, 'قراءة صفحات الحصص');
          const found = await Promise.all(group.map(async t => {
            try {
              const x = list.find(v => v.slot.id === t.slot.id);
              if (!x || !/ManageLecture/i.test(x.href)) return { t, why: 'الحصة غير محضّرة في جدول المنصة' };
              const u = new URL(x.href, location.origin), ps = {};
              u.searchParams.forEach((v, k) => { ps[k.toLowerCase()] = v; });
              const hits = lectureObjs(await req(u.pathname + u.search, null, false)).filter(o => Number(o.DateTicks) === Number(ps.dateticks) && String(o.SlotNumber) === ps.lectureid && String(o.SubjectId) === ps.subjectid && String(o.ClassRoomId) === ps.classroomid && o.LectureIdEnc);
              const ids = Array.from(new Set(hits.map(o => o.LectureIdEnc)));
              return ids.length === 1 ? { t, id: ids[0], page: u.pathname + u.search } : { t, why: 'لم أجد معرّف الدرس في صفحة الحصة' };
            } catch (e) { console.warn('[TD5][delete]', e); return { t, why: 'خطأ في الاتصال' }; }
          }));
          // يتأكد من الجدول أن الدرس زال، ويحدّث الواجهة
          const gone = async (t, tries) => {
            for (let k = 0; k < tries; k++) {
              await sleep(k ? 1000 : 300);
              const l2 = await rawSchedule(sid, c.q).catch(() => null), y = l2 && l2.find(v => v.slot.id === t.slot.id);
              if (!y || y.slot.lessonPrepared) continue;
              applyFresh(sid, home, c.week, { x: y, list: l2 });
              const pm = safeParse(getState(K_PREPMAP), {}); delete pm[c.week + '|' + t.slot.id]; setState(K_PREPMAP, JSON.stringify(pm)); distForget(c.week + '|' + t.slot.id);
              return true;
            }
            return false;
          };
          for (let i = 0; i < found.length && !directStop; i++) {
            const f = found[i];
            if (!f.id) { bad.push(slotLine(f.t.slot) + ' (' + f.why + ')'); continue; }
            const of = n > 1 ? 'الدرس ' + (seen + i + 1) + ' من ' + n + ' · ' : '';
            paintJob({ line: slotLine(f.t.slot) });
            let done = false, said = '';
            if (ssGet('td_del_frame') !== '1') {
              step(seen + i + 0.3, of + 'إرسال أمر الحذف');
              await req('/Teacher/Droos/DeleteLessonFormTable?LessonId=' + encodeURIComponent(f.id), null, false).catch(e => console.warn('[TD5][delete]', e));
              done = await gone(f.t, 2);
            }
            if (!done) {
              step(seen + i + 0.55, of + 'الحذف من صفحة الحصة');
              try { said = await deleteViaFrame(f.page); } catch (e) { console.warn('[TD5][delete]', e); said = 'تعذّر فتح صفحة الحصة'; }
              step(seen + i + 0.8, of + 'التأكد من الجدول');
              done = await gone(f.t, 6);
              if (done) ssSet('td_del_frame', '1'); // الطلب المباشر لا ينفع هنا: لا نضيّع الوقت فيه
            }
            step(seen + i + 1, of + (done ? 'تم الحذف' : 'لم يُحذف'));
            if (done) ok++; else unsure.push(slotLine(f.t.slot) + (said ? ' (المنصة: ' + said.slice(0, 90) + ')' : ''));
          }
        } catch (e) { console.warn('[TD5][delete]', e); group.forEach(t => bad.push(slotLine(t.slot) + ' (خطأ في الاتصال)')); }
        seen += group.length;
      }
    } finally {
      if (cur !== home) await useSchool(home).catch(() => showToast('حدّث الصفحة قبل المتابعة', 'warn'));
      endDirect(); lastSync = 0;
    }
    if (ok) showToast(n === 1 ? '✅ تم حذف الدرس' : '✅ تم حذف تحضير ' + ok + ' حصة', 'success');
    if (unsure.length) showToast('لم يُحذف: ' + unsure.join('، '), 'error');
    if (bad.length) showToast('لم يُحذف: ' + bad.join('، '), 'error');
  }
  const preparable = (x) => x.status !== 'missed' && !x.lessonPrepared && !isHolidaySlot(x) && !isOut(x);
  // الحصص القابلة المعروضة، مجمّعة حسب المدرسة (المدرسة المفتوحة أولًا)
  function viewTargets(oth) {
    const list = [{ sid: oth.curSid, ids: liveSlots.filter(x => preparable(x) && inView(x, oth.curSid)).sort((a, b) => dayIdx(a) - dayIdx(b) || a.periodOrder - b.periodOrder).map(x => x.id) }]
      .concat(oth.list.map(o => ({ sid: o.sid, ids: (o.data ? o.data.slots : []).filter(x => preparable(x) && inView(x, o.sid)).map(x => x.id) })));
    return list.filter(t => t.ids.length);
  }
  function startBatch(ids, kind) {
    setState('td_v5_kind', kind || 'تحضير الحصص المحددة');
    const wk0 = (syncRealWeekDateFromMadrasati(true) || {}).rawStart || null;
    saveQueue(ids.slice(1).map(id => ({ slotId: id, templateId: null, weekStart: wk0 })));
    setBatch({ total: ids.length, done: [], failed: 0 });
    saveSelectedIds([]);
    startSlotPreparation(ids[0], null);
  }
  // مدرسة بعد مدرسة دون سؤال: ننهي المفتوحة ثم ننتقل للتالية
  async function prepareEverywhere(quick) {
    const kind = quick ? 'التحضير السريع' : 'تحضير الحصص القابلة للتحضير';
    if (canDirect()) {
      if (directBusy || getState(K_PREP_BUSY) === '1') return showToast('انتظر حتى ينتهي التحضير الجاري', 'warn');
      let list;
      directBusy = true; job = { title: kind, pct: 3, stop: false, line: 'حصص الأيام السبعة القادمة', note: 'قراءة الجداول…' }; renderRunBanner();
      try { list = (await windowTargets()).filter(t => inView(t.slot, t.sid)); }
      catch (e) { console.warn('[TD5][window]', e); return showToast('تعذّرت قراءة الجدول، حدّث الصفحة ثم أعد المحاولة', 'error'); }
      finally { directBusy = false; renderRunBanner(); }
      return quickDirect(list, { kind, quick });
    }
    const real = syncRealWeekDateFromMadrasati(true);
    if (!real) {
      ssSet('td_resume_quick', JSON.stringify({ quick, t: Date.now() })); showToast('أفتح الجدول الدراسي ثم أبدأ…', 'info');
      requestImport(); if (!openScheduleNow()) tryOpenSchedule(true); return;
    }
    const all = viewTargets(otherSchools(getWeekDatesMap(currentWeekOffset)));
    const here = all.find(t => !t.sid || t.sid === sidNow());
    if (!here) return showToast('لا توجد حصص قابلة للتحضير', 'warn');
    if (quick) quickAdds(here.ids);
    startBatch(here.ids, kind);
  }
  let chainIdle = 0;
  function chainTick() {
    const c = safeParse(ssGet('td_chain'), null); if (!c || !c.steps) return;
    if (Date.now() - c.t > 900000 || !c.steps.length) return ssSet('td_chain', '');
    if (getState(K_PREP_BUSY) === '1' || getRun() || getQueue().length || getBatch() || directBusy || pendNav || aligning || navBusy) { chainIdle = 0; return; }
    const st = c.steps[0], sc = schoolList().find(x => x.n === getState(K_SCHOOL)), cur = sidNow() || (sc ? sidOf(sc.u) : '');
    if (st.sid && cur !== st.sid) { c.t = Date.now(); ssSet('td_chain', JSON.stringify(c)); pinWeek(st.week); return goSchool(st.sid, null, null); }
    if (!gridScan()) return;
    const real = syncRealWeekDateFromMadrasati(true); if (!real) return;
    if (normHijri(real.rawStart) !== normHijri(st.week)) {
      pendNav = true;
      ensureWeekStart(st.week).then(async ok => { await sleep(500); lastSig = ''; scrapeSchedule(); pendNav = false; if (!ok) { ssSet('td_chain', ''); showToast('تعذّر الانتقال إلى الأسبوع المطلوب', 'warn'); } });
      return;
    }
    scrapeSchedule();
    if (!liveSlots.length || ++chainIdle < 3) return;
    chainIdle = 0;
    const ids = st.ids.filter(id => liveSlots.some(x => x.id === id && !x.lessonPrepared));
    c.steps.shift(); c.t = Date.now(); ssSet('td_chain', c.steps.length ? JSON.stringify(c) : '');
    if (ids.length) startBatch(ids, c.kind);
  }
  setInterval(() => { try { chainTick(); } catch (e) { console.error('[TD5][chain]', e); } }, 1000);
  // السريع: مرفق واحد هو الإثراء (لا يطلب نافذة مواعيد)، وإن تعذّر جُرّب غيره تلقائيًا
  function quickAdds(ids) {
    const map = slotAddMap(); ids.forEach(id => { if (!map[id]) map[id] = ['enrichment']; });
    setState(K_SLOTADD, JSON.stringify(map));
  }
  const attStyle = (done) => 'flex:1 0 100%;order:3;border-radius:99px;padding:4px 6px;font-family:inherit;font-size:11px;font-weight:800;cursor:pointer;white-space:nowrap;' +
    (done ? 'border:1px solid #86efac;background:#ecfdf5;color:#15803d;' : 'border:0;color:#fff;background:linear-gradient(135deg,#0d9488,#15803d);box-shadow:0 1px 4px rgba(13,148,136,.45);');
  const periodNo = (s) => String(s.periodNum || '').replace(/^الحصة\s*/, '');
  const cardShell = (p, border, color, op) => '<div class="td-card" style="background:' + p.surface + ';border:1px solid ' + border + ';border-inline-start:4px solid ' + color + ';border-radius:8px;padding:4px 6px;display:flex;flex-direction:column;gap:3px;opacity:' + op + ';">';
  const cardState = (html, st) => html.replace('<div ', '<div data-st="' + st + '" ');
  const cardHead = (p, lead, s, state, c) => '<div style="display:flex;align-items:center;gap:4px;font-size:11px;min-width:0;">' + lead + '<b style="flex:1;font-size:12px;color:' + p.text + ';white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + escHtml(s.subjectName) + '</b><b class="td-state" style="color:' + c + ';white-space:nowrap;">' + state + '</b></div>';
  const cardSub = (p, s, color, school) => '<div style="font-size:11px;color:' + p.muted + ';white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + escHtml([s.gradeName, s.sectionCode].filter(v => v && v !== '—').join(' · ')) + (school ? ' · <b style="color:' + color + ';">' + escHtml((String(school).match(/الابتدائية|المتوسطة|الثانوية/) || [shortSchool(school)])[0]) + '</b>' : '') + '</div>';
  function otherCard(s, sc, p) {
    const done = s.lessonPrepared, missed = !done && (s.status === 'missed' || isOut(s) || isHolidaySlot(s)), color = schoolColor(sc.sid);
    const b = (act, label, solid, c = act === 'delete' ? '#d92d20' : color) => '<button type="button" data-action="other" data-sid="' + escHtml(sc.sid) + '" data-act="' + act + '" data-slot-id="' + escHtml(s.id) + '" style="border:1px solid ' + c + ';background:' + (solid ? c : p.surface) + ';color:' + (solid ? '#fff' : c) + ';border-radius:6px;padding:3px;flex:1;font-family:inherit;font-size:11px;font-weight:800;cursor:pointer;">' + label + '</button>';
    return cardState(cardShell(p, done ? p.ok : missed ? p.red : p.borderSoft, color, 1), done ? 'done' : missed ? 'no' : 'open').replace('<div ', '<div data-sid="' + escHtml(sc.sid) + '" ') +
      cardHead(p, '<label style="display:flex;align-items:center;gap:3px;cursor:pointer;color:' + p.muted + ';"><input type="checkbox" style="margin:0;width:13px;height:13px;" data-select-slot="' + escHtml(selKey(sc.data.week, sc.sid, s.id)) + '" ' + (new Set(getSelectedIds()).has(selKey(sc.data.week, sc.sid, s.id)) ? 'checked' : '') + ' />' + escHtml(periodNo(s)) + '</label>', s, done ? 'محضّرة' : missed ? 'غير قابلة للتحضير' : 'قابلة للتحضير', done ? p.ok : missed ? '#c2410c' : p.brandDark) +
      cardSub(p, s, color, sc.n) +
      '<div style="display:flex;gap:4px;flex-wrap:wrap;">' + (done ? b('edit', 'تعديل', false) + b('delete', 'حذف', false) : '') + (!done && !missed ? b('quick', '⚡ تحضير سريع', false) + b('prep', 'تحضير', true) : '') + (cardAtt(s) ? '<span style="' + attStyle(true) + 'text-align:center;">✔ تم رصد حضور الطلاب</span>' : '<button type="button" data-action="other" data-sid="' + escHtml(sc.sid) + '" data-act="att" data-slot-id="' + escHtml(s.id) + '" style="' + attLook(s) + '">' + attLabel(s) + '</button>') + '</div></div>';
  }
  // موقع الأسبوع المعروض من اليوم: 1 قادم، -1 سابق، 0 الحالي
  function weekSide() {
    const times = liveSlots.map(x => slotStart(x)).filter(t => t !== null); if (!times.length) return 0;
    const n = new Date(), from = new Date(n.getFullYear(), n.getMonth(), n.getDate() - n.getDay()).getTime(), to = from + 7 * 86400000;
    return Math.min(...times) >= to ? 1 : Math.max(...times) < from ? -1 : 0;
  }
  async function goThisWeek() {
    for (let i = 0; i < 8 && weekSide(); i++) {
      if (!await clickWeekArrow(weekSide() > 0 ? 'prev' : 'next')) break;
      pinWeek(); seenWeek = getPin(); aligned = true;
    }
    lastSig = ''; renderDashboard();
  }
  const viewFilter = () => getState('td_v5_filter') || 'all';
  function inView(slot, sid) {
    const f = viewFilter();
    return f === 'all' || (f.indexOf('st:') === 0 ? stageOf(slot.gradeName) === f.slice(3) : f === sid);
  }
  const STAGE_NAMES = { 'ابتدا': 'المرحلة الابتدائية', 'متوسط': 'المرحلة المتوسطة', 'ثانوي': 'المرحلة الثانوية' };
  let slotStages = [];
  // مراحل الحصص المقروءة من الجدول، لتظهر في قائمة «مدارسي»
  function noteStages(other) {
    slotStages = liveSlots.concat(...other.list.map(x => x.data ? x.data.slots : [])).map(x => stageOf(x.gradeName)).filter(Boolean);
    return '';
  }
  // المراحل إن تعددت، وإلا المدارس إن تعددت
  function viewChoices() {
    const list = schoolList().filter(x => !x.solo);
    const names = list.map(x => stageOf(x.n)).filter(Boolean);
    const stages = Object.keys(STAGE_NAMES).filter(k => slotStages.includes(k) || names.includes(k));
    if (stages.length > 1) return stages.map(k => ['st:' + k, STAGE_NAMES[k]]);
    return list.length > 1 ? list.map(x => [sidOf(x.u), x.n]) : [];
  }
  // الهاتف: يوم واحد في الشاشة
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('#td-app button[data-day-tab]'); if (!b) return;
    ssSet('td_day', b.dataset.dayTab); renderDashboard();
  });
  // الحصة التي حان رصد طلابها ولم تُرصد تنبض من بدايتها حتى 60 دقيقة
  function pulseAtt() {
    const root = document.getElementById('td-body-pane'); if (!root || !root.querySelector('.td-week')) return;
    root.classList.toggle('td-girls', isGirls());
    const now = Date.now(), on = new Set();
    if (!weekSide()) todaySlots().filter(o => o.t <= now && now < o.t + 3600000 && !cardAtt(o.x)).forEach(o => {
      const own = !o.sid || o.sid === sidNow();
      const b = root.querySelector(own ? '[data-action="attendance"][data-slot-id="' + o.x.id + '"]' : '[data-act="att"][data-sid="' + o.sid + '"][data-slot-id="' + o.x.id + '"]');
      if (b) on.add(b.closest('.td-card'));
    });
    root.querySelectorAll('.td-card').forEach(c => c.classList.toggle('td-att-now', on.has(c)));
  }
  setInterval(() => { try { pulseAtt(); } catch (e) {} }, 800);
  function weekCss() {
    if (document.getElementById('td-week-css')) return;
    const st = document.createElement('style'); st.id = 'td-week-css';
    st.textContent = '#td-app .td-week{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px;margin-top:6px}' +
      '#td-app .td-top{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:8px;width:100%}#td-app .td-week-nav{display:flex;align-items:center;gap:16px}#td-app .td-top .td-count{justify-self:end}' +
      '#td-app .td-arrow{width:42px;height:38px;border:0;border-radius:11px;color:#fff;font-size:22px;font-weight:800;line-height:1;cursor:pointer;box-shadow:0 3px 9px rgba(15,23,42,.18)}' +
      // مدارس البنات: قابلة للتحضير فوشي فاتح واضح، وغير القابلة باهتة محايدة
      '#td-app .td-girls .td-card[data-st="open"]{background:#fae8ff!important;border:2px solid #d946ef!important;border-inline-start-width:5px!important}' +
      '#td-app .td-girls .td-card[data-st="open"] .td-state{background:#c026d3;color:#fff!important;border-radius:99px;padding:0 8px}' +
      '#td-app .td-girls .td-card[data-st="no"]{background:#f4f4f5!important;border:1px dashed #a1a1aa!important}' +
      '#td-app .td-girls .td-card[data-st="no"] .td-state{background:#e4e4e7;color:#52525b!important;border-radius:99px;padding:0 8px}' +
      '@keyframes tdAtt{0%,100%{box-shadow:0 0 0 2px #f59e0b,0 0 4px 2px rgba(245,158,11,.35)}50%{box-shadow:0 0 0 4px #f59e0b,0 0 20px 9px rgba(245,158,11,.75)}}' +
      '#td-app .td-card.td-att-now{animation:tdAtt 1.25s ease-in-out infinite;position:relative;z-index:1}@media(prefers-reduced-motion:reduce){#td-app .td-card.td-att-now{animation:none;box-shadow:0 0 0 3px #f59e0b}}' +
      '@media(max-width:760px){#td-app .td-top{display:flex;flex-wrap:wrap;justify-content:center}}' +
      '#td-app .td-days{display:none}#td-app .td-card button,#td-app .td-card summary{line-height:1.5}' +
      '#td-app .td-card summary{list-style:none;cursor:pointer}#td-app .td-card summary::-webkit-details-marker{display:none}' +
      '@media (max-width:760px){#td-app .td-week{grid-template-columns:1fr}#td-app .td-week>div:not(.td-on){display:none!important}' +
      '#td-app .td-days{display:grid;grid-template-columns:repeat(5,1fr);gap:4px;margin-top:5px}#td-app .td-card button{min-height:28px}' +
      // الهاتف: رأس مختصر، وأدوات في سطر واحد يُسحب أفقيًا
      '#td-app #td-hello{display:none!important}#td-app .td-hdr{padding:5px 8px!important;gap:5px!important}' +
      '#td-app .td-count{display:none}' +
      '#td-app.td-full{inset:0!important;border-radius:0!important;padding-top:env(safe-area-inset-top,0px)}#td-body-pane{padding:10px!important}' +
      '#td-full-wrap .td-hdr{align-items:center}#td-full-wrap .td-ttl{order:1;flex:none!important}#td-full-wrap .td-end{order:2;flex:1 1 0!important;min-width:0;justify-content:flex-end!important;flex-wrap:nowrap!important}#td-full-wrap .td-tabs{order:3;flex:1 0 100%!important;margin:0!important}' +
      '#td-full-wrap .td-acts{gap:4px!important}#td-full-wrap .td-acts button{padding:0 7px!important;min-height:32px}#td-full-wrap .td-tabs button{min-height:34px;font-size:12.5px!important}' +
      '#td-now{display:flex!important;flex-direction:column;align-items:stretch;text-align:center;margin:6px 8px 0!important;padding:8px!important;gap:6px!important}' +
      '#td-now .td-now-c{flex-direction:row!important;flex-wrap:wrap;justify-content:center;gap:2px 10px!important;line-height:1.4}#td-now .td-now-c>div{display:flex;flex-wrap:wrap;gap:0 6px;align-items:baseline;justify-content:center}#td-now .td-now-c>div *{font-size:13px!important;margin:0!important;line-height:1.5!important}' +
      '#td-now .td-now-a{justify-content:center!important}#td-now .td-now-a button{flex:1 1 auto;min-height:36px}' +
      '#td-app .td-tools{display:grid!important;grid-template-columns:1fr 1fr;gap:6px!important;width:100%}#td-app .td-tools>*{min-width:0!important;white-space:normal!important;justify-content:center;min-height:40px;margin:0!important;line-height:1.4}' +
      '#td-app .td-adds{flex-wrap:wrap!important;gap:6px!important}#td-app .td-adds>*{flex:0 0 auto;white-space:nowrap;min-height:30px}#td-app .td-adds>label{flex:1 1 100%;justify-content:center}' +
      '#td-app .td-arrow{width:38px!important;min-width:38px!important;flex:none}' +
      // الشاشات الضيقة: لا تداخل ولا قص
      '#td-full-wrap .td-hdr{flex-wrap:wrap!important}#td-full-wrap .td-end{flex:1 0 auto!important;min-width:max-content!important}' +
      '#td-app .td-week-nav{gap:4px!important;width:100%;justify-content:space-between;min-width:0}#td-app .td-week-nav>div{min-width:0;flex:1;font-size:clamp(13px,4.6vw,19px)!important}#td-app .td-week-nav>div *{font-size:inherit!important;white-space:normal}#td-app .td-top{display:flex!important;flex-direction:column;align-items:stretch!important}' +
      '}';
    (document.getElementById('td-app') || document.head).appendChild(st);
  }
  // نصغّر الأسبوع قليلاً حين يزيد أطول يوم على ارتفاع الشاشة (حتى 84%)
  function fitWeek(root) {
    const g = root && root.querySelector('.td-week'); if (!g || window.innerWidth <= 760) return;
    const z = Number(g.style.zoom) || 1, r = g.getBoundingClientRect(); if (!r.height) return;
    const cards = Array.from(g.querySelectorAll('.td-card')); if (!cards.length) return;
    const h = (Math.max.apply(null, cards.map(c => c.getBoundingClientRect().bottom)) - r.top) / z + 8, room = window.innerHeight - r.top - 14;
    const next = room > 200 && h > room ? Math.max(0.84, room / h) : 1;
    if (Math.abs(next - z) > 0.01) g.style.zoom = next === 1 ? '' : String(next);
  }
  setInterval(() => { try { fitWeek(document.getElementById('td-app')); } catch (e) {} }, 700);

  function allSummary(other, mine, p) {
    if (!other.list.length) return '';
    const slots = mine.concat(...other.list.map(x => x.data ? x.data.slots : []));
    const done = slots.filter(x => x.lessonPrepared).length, open = slots.filter(x => !x.lessonPrepared && x.status !== 'missed' && !isOut(x) && !isHolidaySlot(x)).length;
    const canPull = !!weekParams();
    const unread = other.list.filter(x => !x.data).map(x => canPull && !failed[x.sid + '|' + other.week] ? '<span style="font-size:11.5px;font-weight:700;color:' + schoolColor(x.sid) + ';">⏳ جاري جلب جدول ' + escHtml(shortSchool(x.n)) + '…</span>' : '<button type="button" data-action="other" data-sid="' + escHtml(x.sid) + '" style="border:1.5px dashed ' + schoolColor(x.sid) + ';background:' + p.surface + ';color:' + schoolColor(x.sid) + ';border-radius:99px;padding:5px 12px;font-family:inherit;font-size:11.5px;font-weight:800;cursor:pointer;">↻ اقرأ جدول ' + escHtml(shortSchool(x.n)) + ' لهذا الأسبوع</button>').join('');
    const read = other.list.filter(x => x.data).map(x => { const d = new Date(x.data.t); return shortSchool(x.n) + ': آخر قراءة ' + d.getDate() + '/' + (d.getMonth() + 1) + ' ' + d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0'); }).join(' · ');
    return unread ? '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px;" title="' + escHtml(read) + '">' + unread + '</div>' : '';
  }

  // مؤشر متوهج على صفحة المدارس حتى يختار المعلم مدرسته ويظهر الجدول
  // النص مكتوب عبر CSS حتى لا تقرأه الأداة ضمن نصوص الصفحة
  function schoolBar() {
    const p = palette(), list = safeParse(getState(K_SCHOOLS), []), cur = getState(K_SCHOOL);
    // اسم المدرسة أو «مدارسي» صار بجانب اسم المعلم في الرأس
    if (list.length || getState('td_v5_school_name')) return '';
    const chip = 'border-radius:99px;padding:7px 14px;font-size:12px;font-weight:800;cursor:pointer;font-family:inherit;';
    return '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px;">' + (list.length
      ? '<span style="font-size:12px;color:' + p.muted + ';">مدارسي:</span>' + list.map((x, i) => '<button type="button" data-school="' + i + '" style="' + chip + 'border:1px solid ' + p.brand + ';background:' + (x.n === cur ? p.brand : p.surface) + ';color:' + (x.n === cur ? '#fff' : p.brandDark) + ';">🏫 ' + escHtml(x.n) + '</button>').join('')
      : '<button type="button" data-school="all" style="' + chip + 'border:1px solid ' + p.brand + ';background:' + p.surface + ';color:' + p.brandDark + ';">🏫 مدارسي</button>') + (/^\/Dashboards\/Schools\/?$/i.test(location.pathname) ? '' : '') + '</div>';
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('#td-app button[data-school]'); if (!b) return;
    if (getState(K_PREP_BUSY) === '1') return showToast('انتظر حتى ينتهي التحضير، أو أوقفه', 'warn');
    if (b.dataset.school === 'all') return location.assign('/Dashboards/Schools');
    const x = safeParse(getState(K_SCHOOLS), [])[Number(b.dataset.school)]; if (!x) return;
    setState(K_SCHOOL, x.n); dropState(K_LIVE_SLOTS); liveSlots = []; ssSet('td_goto', String(Date.now()));
    showToast('الانتقال إلى ' + x.n + '…', 'info'); location.assign(x.u);
  });
  // بعد التبديل: فتح الجدول الدراسي للمدرسة الجديدة
  setInterval(() => {
    if (Date.now() - Number(ssGet('td_goto') || 0) > 30000) return;
    if (/TeacherSchedule/i.test(location.pathname)) return ssSet('td_goto', '');
    if (/ChangeUserType|Dashboards\/Schools/i.test(location.pathname)) return;
    const a = Array.from(document.querySelectorAll('a[href*="Schedule/TeacherSchedule"]')).find(x => !inApp(x));
    if (a) { ssSet('td_goto', ''); location.assign(a.href); }
  }, 400);

  // ---------- شواهد ملف الإنجاز ----------
  const evDb = () => new Promise((res, rej) => { const r = indexedDB.open('td_v5_evidence', 1); r.onupgradeneeded = () => r.result.createObjectStore('ev', { keyPath: 'id' }); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const evStore = async (mode, fn) => { const db = await evDb(); return new Promise((res, rej) => { const t = db.transaction('ev', mode), q = fn(t.objectStore('ev')); t.oncomplete = () => { db.close(); res(q.result); }; t.onerror = () => rej(t.error); }); };
  const shrink = (file) => new Promise((res, rej) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => { const k = Math.min(1, 1100 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = img.width * k; c.height = img.height * k; c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', .8)); };
    img.onerror = () => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(file); };
    img.src = url;
  });
  function portData() {
    const log = getLog(), stats = Object.values(safeParse(getState(K_STATS), {}));
    const plans = Object.values(myDists()).filter(d => d.approved).map(d => {
      const plan = planOf(d);
      const secs = sectionsOf(d).map(sk => {
        const done = (d.done[sk] || []).length;
        const before = d.start[sk] ? plan.seq.lastIndexOf(plan.items.findIndex(i => String(i.id) === String(d.start[sk]))) + 1 : 0;
        return { sk, before, byTool: done, total: plan.seq.length };
      });
      return { d, secs };
    });
    const kinds = { assignment: 'واجب', enrichment: 'إثراء', exam: 'اختبار', test: 'اختبار', quiz: 'اختبار', activity: 'نشاط' };
    const tasks = log.filter(e => e.addonType && e.addonType !== 'none').map(e => ({ kind: kinds[e.addonType] || e.addonType, lesson: e.lessonName, sec: e.gradeSection, at: e.timestamp }));
    const att = {};
    stats.forEach(x => { const a = att[x.sec] = att[x.sec] || { n: 0, present: 0, total: 0, stars: 0 }; a.n++; a.present += x.present; a.total += x.total; a.stars += x.stars; });
    return { log, plans, tasks, att };
  }
  let evList = [];
  const loadEv = () => evStore('readonly', st => st.getAll()).then(l => { const me = getState(K_OWNER); evList = (l || []).filter(x => !x.owner || !me || x.owner === me); }).catch(() => {});
  loadEv();
  // ---------- ملف الإنجاز ----------
  const K_PROF = 'td_v5_profile';
  const stageName = () => { const t = liveSlots.map(s => s.gradeName + ' ').join(' ') + Object.values(myDists()).map(d => d.path).join(' '); return /ثانوي/.test(t) ? 'الثانوية' : /متوسط/.test(t) ? 'المتوسطة' : /ابتدا/.test(t) ? 'الابتدائية' : ''; };
  const subjectName = () => (liveSlots[0] && liveSlots[0].subjectName) || (Object.values(myDists())[0] || {}).name || mySubjects()[0] || '';
  const STAGE_GOALS = {
    'الثانوية': '• ترسيخ العقيدة والقيم والهوية الوطنية.\n• تنمية التفكير العلمي والبحث وحل المشكلات.\n• إعداد الطالب للجامعة وسوق العمل وفق ميوله وقدراته.\n• تنمية المسؤولية والمشاركة المجتمعية.',
    'المتوسطة': '• تعزيز القيم والهوية الوطنية.\n• تنمية مهارات التفكير والاستقصاء.\n• اكتشاف الميول والقدرات وتوجيهها.\n• تنمية العمل التعاوني والاعتماد على النفس.',
    'الابتدائية': '• غرس القيم والهوية الوطنية.\n• إتقان مهارات القراءة والكتابة والحساب.\n• تنمية حب التعلم والملاحظة.\n• بناء العادات الصحية والاجتماعية السليمة.'
  };
  const subjectGoals = () => /رياضيات/.test(subjectName())
    ? '• بناء الفهم المفاهيمي والطلاقة الإجرائية.\n• تنمية التبرير والبرهان وحل المشكلات.\n• ربط الرياضيات بالحياة والعلوم الأخرى.\n• التواصل بلغة الرياضيات وتمثيلاتها.\n• توظيف التقنية في الاستكشاف والنمذجة.\n• تعزيز الثقة والاتجاه الإيجابي نحو المادة.'
    : '• إتقان المفاهيم والمهارات الأساسية للمادة.\n• ربط التعلم بحياة الطالب.\n• تنمية التفكير وحل المشكلات.\n• تعزيز الاتجاه الإيجابي نحو المادة.';
  const PROF_FIELDS = [['major', 'التخصص'], ['degree', 'المؤهل'], ['years', 'سنوات الخبرة'], ['rank', 'الرتبة المهنية'], ['region', 'إدارة التعليم / المنطقة'], ['year', 'العام الدراسي']];
  const PROF_TEXTS = [
    ['myvision', 'رؤيتي', () => 'أن يكون كل طالب في صفي متعلمًا واثقًا، يفهم ولا يحفظ فقط، ويفكر ويسأل ويبتكر، ويرى أثر ما يتعلمه في حياته.\nوأن أكون معلمًا متجددًا، يبني تعليمه على البيانات، ويوظف التقنية بوعي، ويسهم في تحقيق مستهدفات رؤية المملكة 2030 في بناء الإنسان.'],
    ['mymission', 'رسالتي', () => 'أقدم تعليمًا نشطًا وآمنًا يراعي الفروق الفردية، ويربط ' + (subjectName() || 'المادة') + ' بالواقع.\nأشخّص مستوى طلابي، وأعالج تعثرهم، وأثري تميزهم، وأقيس أثر تعليمي باستمرار.\nأتعاون مع زملائي وأولياء الأمور، وأطور نفسي مهنيًا ليبقى طلابي المستفيد الأول.'],
    ['values', 'قيمي', () => '• الإخلاص: أؤدي الأمانة كما ينبغي.\n• العدل: فرص متكافئة لكل طالب.\n• الاحترام: كرامة الطالب فوق كل اعتبار.\n• الإتقان: أحسّن عملي ولا أكتفي.\n• التعاون: أشارك خبرتي وأتعلم من غيري.\n• المواطنة: أعزز الانتماء والمسؤولية.'],
    ['philosophy', 'فلسفتي التدريسية', () => 'أؤمن أن كل طالب قادر على التعلم إذا أُعطي الوقت والطريقة المناسبين، وأن الخطأ خطوة في طريق الفهم.\nأبدأ من خبرة الطالب، ثم أنتقل من المحسوس إلى المجرد، وأجعله يشرح ويجرب ويبرر.\nوالتقويم عندي وسيلة للتعلم قبل أن يكون حكمًا عليه.'],
    ['mygoals', 'أهدافي المهنية لهذا العام (قابلة للقياس)', () => '• رفع متوسط تحصيل طلابي 10٪ بين الاختبار القبلي والبعدي. (المؤشر: تحليل النتائج)\n• خفض عدد المتعثرين إلى النصف بخطط علاجية. (المؤشر: سجل المتابعة)\n• تنفيذ 3 استراتيجيات تعلم نشط على الأقل في كل وحدة. (المؤشر: خطط الدروس)\n• حضور 20 ساعة تطوير مهني وتطبيق أثرها. (المؤشر: الشهادات والشواهد)\n• التواصل مع أولياء أمور المتعثرين مرة كل شهر. (المؤشر: سجل التواصل)\n• تنفيذ مبادرة صفية واحدة كل فصل دراسي. (المؤشر: تقرير المبادرة)'],
    ['devplan', 'خطتي للتطوير المهني', () => '• مجال القوة: ....................\n• مجال يحتاج إلى تطوير: ....................\n• الإجراء: دورة، أو تبادل زيارات، أو قراءة متخصصة.\n• الموعد وقياس الأثر: ....................'],
    ['vision', 'رؤية وزارة التعليم ورسالتها', () => 'الرؤية: تحقيق تعليم في صدارة المنافسة العالمية.\nالرسالة: تعليم عالي الجودة يعزز القيم، متاح للجميع، في بيئة آمنة ومحفزة.'],
    ['general', 'أهداف التعليم العامة', () => '• تعزيز مشاركة الأسرة في إعداد الأبناء.\n• بناء رحلة تعليمية متكاملة.\n• تحسين تكافؤ فرص التعليم.\n• رفع مستوى المخرجات الأساسية.\n• تقدم ترتيب المؤسسات التعليمية.\n• رعاية المتميزين في المجالات ذات الأولوية.\n• مواءمة المخرجات مع سوق العمل.'],
    ['stage', 'أهداف المرحلة (صياغة مقترحة)', () => STAGE_GOALS[stageName()] || STAGE_GOALS['الثانوية']],
    ['subject', 'أهداف المادة (صياغة مقترحة)', subjectGoals],
    ['ethics', 'ميثاقي المهني', () => '• الأمانة والعدل بين الطلاب.\n• حفظ خصوصية الطلاب وكرامتهم.\n• القدوة الحسنة.\n• التطوير المهني المستمر.\n• التعاون مع الأسرة وزملاء المهنة.']
  ];
  const prof = () => safeParse(getState(K_PROF), {});
  const curDist = () => (prof().ex_scope && (scopeByName(prof().ex_scope) || {}).dist) || Object.values(myDists())[0];
  const AUTO_FIELDS = {
    year: () => hijri(new Date(), { year: 'numeric' }).year + 'هـ',
    major: () => Array.from(new Set(mySubjects().map(x => x.replace(/[\s\d٠-٩\-]+$/, '')))).join('، '),
    ex_grade: () => { const d = curDist(), m = d && taught(d); return (m && m.g !== '—' && m.g) || (d && (d.path.split(' - ').find(x => /^(السنة|الصف|الأول|الثاني|الثالث)/.test(x)) || '')) || ''; },
    ex_term: () => { const d = curDist(); return d ? (d.semester === 1 ? 'الأول' : 'الثاني') : ''; }
  };
  const trackName = () => { const d = curDist(); return (d && d.path.split(' - ').find(x => /مسار/.test(x))) || ''; };
  const examSubject = () => (prof().ex_scope && curDist() && curDist().name) || subjectName();
  const profVal = (k) => { const v = prof()[k]; if (v !== undefined && !(v === '' && AUTO_FIELDS[k])) return v; if (AUTO_FIELDS[k]) return AUTO_FIELDS[k](); const t = PROF_TEXTS.find(x => x[0] === k); return t ? t[2]() : ''; };
  const PERF = ['أداء الواجبات الوظيفية', 'التفاعل مع المجتمع المهني', 'التفاعل مع أولياء الأمور', 'التنويع في استراتيجيات التدريس', 'تحسين نتائج المتعلمين', 'إعداد وتنفيذ خطة التعلم', 'توظيف تقنيات ووسائل التعلم المناسبة', 'تهيئة البيئة التعليمية', 'الإدارة الصفية', 'تحليل نتائج المتعلمين وتشخيص مستوياتهم', 'تنوع أساليب التقويم'];
  const PLANS = {
    remedial: ['الخطة العلاجية', 'ضعف في المهارة | تعليم الأقران وأمثلة متدرجة | أسبوعان | اختبار قصير\nعدم إكمال الواجبات | متابعة يومية وإشعار ولي الأمر | شهر | نسبة التسليم'],
    nafs: ['ملف نافس', 'تحليل نتائج الاختبار التشخيصي | تحديد المهارات الأضعف | الأسبوع الأول | تقرير المهارات\nالتدريب على نماذج محاكية | 10 دقائق في حصتين أسبوعيًا | طوال الفصل | مقارنة النتائج']
  };
  const planRows = (k) => { const v = prof()['plan_' + k]; return String(v === undefined ? PLANS[k][1] : v).split('\n').filter(l => l.trim()).map(l => l.split('|').map(c => c.trim())); };
  const tblHtml = (head, rows) => '<table style="width:100%;border-collapse:collapse;font-size:12px;"><tr>' + head.map(h => '<th style="border:1px solid #94a3b8;padding:4px 6px;text-align:right;">' + h + '</th>').join('') + '</tr>' +
    rows.map(r => '<tr>' + head.map((_, i) => '<td style="border:1px solid #94a3b8;padding:4px 6px;">' + escHtml(r[i] || '') + '</td>').join('') + '</tr>').join('') + '</table>';
  const timetable = () => tblHtml(['اليوم', 'الحصص'], DAY_NAMES.map(d => [d, liveSlots.filter(s => s.dayName === d).sort((a, b) => a.periodOrder - b.periodOrder).map(s => (s.periodNum || s.periodOrder) + ': ' + s.gradeName + ' / ' + s.sectionCode).join('، ')]));
  const planTable = (k) => tblHtml(['المهارة أو المشكلة', 'الإجراء', 'المدة', 'قياس الأثر'], planRows(k));
  const perfRows = (x) => PERF.map((name, i) => {
    const auto = i === 5 && x.plans.length ? 'توزيع المنهج المعتمد' : i === 10 && x.tasks.length ? x.tasks.length + ' من الواجبات والأنشطة والاختبارات المعدّة عبر الأداة' : i === 6 && x.log.length ? x.log.length + ' عملية تحضير مسجلة في الأداة' : '';
    const imgs = evPerf(i).length;
    return [String(i + 1), name, [auto, prof()['perf_' + i] || ''].concat((INDICATORS[i] || []).map((x, j) => prof()['ind_' + i + '_' + j] || '')).concat(imgs ? 'مرفقات: ' + imgs : '').filter(Boolean).join(' · ')];
  });

  function portTables(x) {
    const planRowsDone = []; x.plans.forEach(p => p.secs.forEach(c => planRowsDone.push([p.d.name, c.sk, String(c.total), String(c.before), String(c.byTool), Math.round(100 * (c.before + c.byTool) / (c.total || 1)) + '%'])));
    const tbl = (head, rows) => rows.length ? tblHtml(head, rows) : '<div style="font-size:12px;opacity:.6;">تُملأ تلقائيًا مع استخدام الأداة</div>';
    return [
      ['الخطة مقابل المنفذ', tbl(['المقرر', 'الفصل', 'حصص الخطة', 'قبل الأداة (بإفادة المعلم)', 'محضّرة عبر الأداة', 'النسبة'], planRowsDone)],
      ['الواجبات والأنشطة والاختبارات', tbl(['النوع', 'الدرس', 'الفصل', 'تاريخ الإعداد'], x.tasks.slice(0, 80).map(t => [t.kind, t.lesson, t.sec, t.at]))],
      ['متابعة الطلاب (مجمّعة)', tbl(['الفصل', 'حصص مرصودة عبر الأداة', 'نسبة الحضور', 'نجوم التحفيز'], Object.entries(x.att).map(([sec, a]) => [sec, String(a.n), Math.round(100 * a.present / (a.total || 1)) + '%', String(a.stars)]))]
    ];
  }
  const area = (s, key, rows) => '<textarea data-d="prof" data-k="' + key + '" rows="' + rows + '" style="' + s.inp + 'width:100%;box-sizing:border-box;line-height:1.9;">' + escHtml(profVal(key)) + '</textarea>';
  const block = (s, t, inner, open) => '<details style="' + s.card + '"' + (open ? ' open' : '') + '><summary style="cursor:pointer;font-weight:800;font-size:13px;color:' + s.p.brandDark + ';">' + t + '</summary><div style="margin-top:8px;">' + inner + '</div></details>';
  const back = (s, t) => '<div style="display:flex;gap:10px;align-items:center;margin-bottom:10px;"><button data-d="go" data-to="hub" style="' + s.btn + '">→ الخدمات</button><b style="font-size:15px;color:' + s.p.brandDark + ';">' + t + '</b>' + '</div>';
  const openState = new Set(['بياناتي']);
  function renderPortTab(body) {
    if (typing(body)) return;
    const s = ui(), x = portData(), refl = safeParse(getState(K_REFL), {});
    const units = Array.from(new Set(x.plans.reduce((a, p) => a.concat(planOf(p.d).items.map(i => i.unit)), [])));
    const sec = (t, inner) => block(s, t, inner, openState.has(t)).replace('<details', '<details data-sec-title="' + escHtml(t) + '"');
    body.innerHTML = '<div style="max-width:860px;margin:0 auto;">' + back(s, 'ملف الإنجاز') + studio(s, 'port') +
      sec('بياناتي', whoFields(s) + '<div style="display:flex;gap:8px;flex-wrap:wrap;">' + PROF_FIELDS.map(f => '<input data-d="prof" data-k="' + f[0] + '" placeholder="' + f[1] + '" value="' + escHtml(profVal(f[0])) + '" style="' + s.inp + 'flex:1 1 180px;">').join('') + '</div>') +
      PROF_TEXTS.map(t => sec(t[1], area(s, t[0], 6))).join('') +
      sec('جدولي الأسبوعي', timetable()) + portTables(x).map(t => sec(t[0], t[1])).join('') +
      '<div style="font-weight:800;font-size:14px;margin:12px 0 6px;">مؤشرات الأداء الوظيفي وشواهدها</div>' + perfBlocks(s) +
      '<div style="font-weight:800;font-size:14px;margin:12px 0 6px;">إضافات اختيارية</div>' + extraBlocks(s) +
      sec('تأملي في الوحدات', units.length ? units.map(u => '<div style="font-size:12px;font-weight:700;margin:6px 0 3px;">' + escHtml(u) + '</div><textarea data-d="refl" data-u="' + escHtml(u) + '" rows="2" placeholder="ما نجح، وما سأغيره" style="' + s.inp + 'width:100%;box-sizing:border-box;">' + escHtml(refl[u] || '') + '</textarea>').join('') : '<div style="font-size:12px;opacity:.6;">تظهر الوحدات بعد اعتماد التوزيع</div>') +
      actbar(s, '<button data-d="port-print" style="' + s.main + '">تحميل ملف الإنجاز PDF</button>') + '</div>';
    keepOpen(body);
  }
  function printPort() {
    const x = portData(), refl = safeParse(getState(K_REFL), {}), w = getWho();
    const h = (t, inner) => '<h2>' + t + '</h2>' + inner;
    printDoc('ملف إنجاز المعلم',
      coverHtml('ملف الإنجاز المهني') +
      h('البيانات الأساسية', tblHtml(['البيان', 'القيمة'], [['الاسم', w.teacher], ['المدرسة', w.school], ['مدير المدرسة', w.principal]].concat(PROF_FIELDS.map(f => [f[1], profVal(f[0])])))) +
      PROF_TEXTS.map(t => h(t[1].replace(' (صياغة مقترحة)', ''), '<div class="box">' + escHtml(profVal(t[0])) + '</div>')).join('') +
      h('الجدول الأسبوعي', timetable()) + portTables(x).map(t => h(t[0], t[1])).join('') +
      h('فهرس الأداء الوظيفي', tblHtml(['م', 'العنصر', 'ملخص الشواهد'], perfRows(x))) + perfPrint() + extraPrint() +
      h('الخطة العلاجية', planTable('remedial')) + h('خطة نافس', planTable('nafs')) +
      (evOf('').length ? h('شواهد عامة', evImgs('')) : '') +
      (Object.values(refl).some(Boolean) ? h('تأملات المعلم', Object.entries(refl).filter(r => r[1]).map(r => '<p><b>' + escHtml(r[0]) + ':</b> ' + escHtml(r[1]) + '</p>').join('')) : ''), { bare: true, kind: 'port' });
  }

  const coverHtml = (name) => { const w = getWho(); return '<div class="cover"><div>وزارة التعليم</div><div>' + escHtml(profVal('region')) + '</div><div>' + escHtml(w.school) + '</div><br><b>' + name + '</b><div>' + escHtml(subjectName()) + (stageName() ? ' · المرحلة ' + stageName() : '') + '</div><div style="font-size:26px;font-weight:800;">' + escHtml(w.teacher) + '</div><div>' + escHtml(profVal('year')) + '</div></div>'; };
  const perfInputs = (s) => perfRows(portData()).map((r, i) => '<div style="font-size:12px;font-weight:700;margin-top:6px;">' + r[0] + '. ' + r[1] + '</div><div style="font-size:11px;opacity:.7;">' + escHtml(r[2]) + '</div><input data-d="prof" data-k="perf_' + i + '" value="' + escHtml(prof()['perf_' + i] || '') + '" placeholder="صف شاهدك" style="' + s.inp + 'width:100%;box-sizing:border-box;">').join('');
  const evBox = (s) => '<div style="display:flex;gap:8px;flex-wrap:wrap;">' + evList.map(e => '<div style="width:130px;text-align:center;font-size:11px;"><img src="' + e.img + '" style="width:130px;height:90px;object-fit:cover;border-radius:8px;"><div>' + escHtml(e.lesson) + '</div><button data-d="ev-del" data-id="' + e.id + '" style="' + s.btn + 'padding:1px 8px;">حذف</button></div>').join('') + '</div>' +
    '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:8px;"><select id="td-ev-el" style="' + s.inp + '"><option value="">بلا عنصر</option>' + PERF.map((n, i) => '<option value="' + i + '">' + n + '</option>').join('') + '</select><input id="td-ev-lesson" placeholder="عنوان الشاهد" style="' + s.inp + '">' +
    '<label style="' + s.btn + '">إضافة صورة<input data-d="ev-add" type="file" accept="image/*" style="display:none;"></label><span style="font-size:11px;color:' + s.p.muted + ';">أخفِ أسماء الطلاب ووجوههم</span></div>';
  function renderPerf(body) {
    if (typing(body)) return;
    const s = ui();
    body.innerHTML = '<div style="max-width:860px;margin:0 auto;">' + back(s, 'ملف الأداء الوظيفي') + studio(s, 'perf') + whoFields(s) +
      perfBlocks(s) + extraBlocks(s) + actbar(s, '<button data-d="perf-print" style="' + s.main + '">تحميل PDF</button>') + '</div>';
    keepOpen(body);
  }
  function printPerf() {
    const rows = perfRows(portData()), m = modelOf('perf'), t = theme('perf');
    const imgs = (i) => evPerf(i).map(e => '<div class="ev"><img src="' + e.img + '"><div>' + escHtml(e.lesson) + '</div></div>').join('');
    let body;
    if (m === 'cards') body = '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">' + rows.map(r => '<div style="border-radius:10px;border-top:6px solid ' + t.c1 + ';background:' + soft(t.c2, .1) + ';padding:8px 12px;min-height:80px;break-inside:avoid;"><b style="color:' + t.c1 + '">' + r[0] + '. ' + r[1] + '</b><div style="margin-top:6px;line-height:1.8;">' + escHtml(r[2]) + '</div></div>').join('') + '</div>';
    else if (m === 'pages') body = rows.map((r, i) => '<div style="' + (i ? 'break-before:page;' : '') + '"><h2>' + r[0] + '. ' + r[1] + '</h2><div class="box" style="min-height:90px;">' + escHtml(r[2]) + '</div>' + imgs(i) + '</div>').join('');
    else if (m === 'check') body = tblHtml(['م', 'العنصر', 'متوفر', 'الشاهد', 'ملاحظات المقيّم'], rows.map(r => [r[0], r[1], r[2] ? '☑' : '☐', r[2], '']));
    else body = tblHtml(['م', 'العنصر', 'الشاهد'], rows);
    if (m !== 'pages' && evList.some(e => e.el)) body += '<h2>صور الشواهد</h2>' + rows.map((r, i) => imgs(i)).join('');
    body += extraPrint();
    printDoc('ملف الأداء الوظيفي', coverHtml('ملف الأداء الوظيفي') + body, { bare: true, kind: 'perf', model: 'frame' });
  }

  // ---------- بنك أسئلة المنصة ----------
  const K_QB_URL = 'td_v5_qb_url';
  const noteBankLink = () => {
    const a = document.querySelector('a[href*="QuestionBank/ManageQuestions"]'); if (!a) return;
    const list = safeParse(getState(K_QB_URL), []);
    if (list[0] !== a.href) setState(K_QB_URL, JSON.stringify([a.href].concat(list.filter(u => u !== a.href)).slice(0, 4)));
  };
  setInterval(noteBankLink, 3000);
  const addFrame = (id, src) => new Promise(res => {
    let f = document.getElementById(id); if (f) f.remove();
    f = document.createElement('iframe'); f.id = id; f.style.display = 'none';
    const done = () => res(f); f.onload = done; setTimeout(done, 15000); f.src = src; document.body.appendChild(f);
  });
  // يفتح البنك في إطار خفي بالطريقة التي تفتحه بها صفحة «بنك الأسئلة» نفسها
  async function openBank(dist, unit, lesson) {
    noteBankLink();
    const urls = safeParse(getState(K_QB_URL), []);
    if (!urls.length) throw new Error('افتح مدرستك كمعلم مرة واحدة حتى تعرف الأداة رابط بنك الأسئلة');
    let netErr = null;
    for (const url of urls) {
     try {
      const doc = new DOMParser().parseFromString(await (await fetch(url, { credentials: 'include' })).text(), 'text/html');
      const sel = doc.querySelector('#treeLevel1'); if (!sel) continue;
      const opt = Array.from(sel.options).find(o => nrm(o.textContent) === nrm(dist.path)); if (!opt) continue;
      const form = sel.closest('form'), body = new URLSearchParams();
      Array.from(form.elements).forEach(e => { if (e.name) body.set(e.name, e.value || ''); });
      body.set('SelectedUnitId', opt.value); body.set('SelectedTrees_2', unit.id); body.set('SelectedTrees_3', lesson.id); body.set('hfLevelsCount', '3');
      const page = await (await fetch(form.getAttribute('action'), { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: body.toString() })).text();
      const srcs = Array.from(new DOMParser().parseFromString(page, 'text/html').querySelectorAll('iframe[src]')).map(i => i.getAttribute('src'));
      const bank = srcs.find(x => x.includes('qbank.ien.edu.sa')), auth = srcs.find(x => x.includes('auth.ien.edu.sa'));
      if (!bank) continue;
      if (auth) await addFrame('td-qb-auth', auth);
      return await addFrame('td-qb', bank);
     } catch (e) { netErr = e; } // رابط قديم أو منقطع: نجرّب التالي
    }
    if (netErr) throw netErr;
    throw new Error('تعذّر فتح بنك «' + dist.name + '». ادخل مدرسة هذا المقرر كمعلم ثم أعد المحاولة');
  }
  const bankWait = (frame, msg, cmd, ms) => new Promise((res, rej) => {
    const end = () => { window.removeEventListener('message', on); clearInterval(t); clearTimeout(x); };
    const on = (e) => { if (e.origin !== 'https://qbank.ien.edu.sa' || e.source !== frame.contentWindow || !e.data || e.data.cmd !== cmd || (msg.req && e.data.req !== msg.req)) return; end(); res(e.data); };
    const send = () => frame.contentWindow && frame.contentWindow.postMessage(msg, 'https://qbank.ien.edu.sa');
    window.addEventListener('message', on);
    const t = cmd === 'ready' ? setInterval(send, 700) : null, x = setTimeout(() => { end(); rej(new Error('لم يستجب بنك الأسئلة')); }, ms);
    send();
  });
  const bankMsg = (e) => /failed to fetch|networkerror|load failed/i.test(e.message || '') ? 'انقطع الاتصال ببنك الأسئلة. حدّث صفحة مدرستي ثم أعد المحاولة' : e.message;
  async function bankRetry(job) {
    try { return await job(); }
    catch (e) { await sleep(1500); try { return await job(); } catch (e2) { throw new Error(bankMsg(e2)); } }
  }
  const bankQuestions = (dist, targets) => bankRetry(() => bankQuestionsOnce(dist, targets));
  const bankDetails = (dist, target, ids) => bankRetry(() => bankDetailsOnce(dist, target, ids));
  async function bankQuestionsOnce(dist, targets) {
    const frame = await openBank(dist, targets[0].unit, targets[0].lesson);
    await bankWait(frame, { td: 'qb', cmd: 'ping' }, 'ready', 25000);
    const r = await bankWait(frame, { td: 'qb', cmd: 'get', req: String(Date.now()), lessons: targets.map(t => t.lesson.id) }, 'result', 60000);
    if (r.error) throw new Error(r.error);
    return r.questions;
  }

  async function bankDetailsOnce(dist, target, ids) {
    const frame = await openBank(dist, target.unit, target.lesson);
    await bankWait(frame, { td: 'qb', cmd: 'ping' }, 'ready', 25000);
    const r = await bankWait(frame, { td: 'qb', cmd: 'detail', req: 'd' + Date.now(), ids }, 'details', 120000);
    if (r.error) throw new Error(r.error);
    return r.details;
  }

  // أسئلة البنك يكتبها مستخدمون، فلا نُبقي إلا وسوم العرض والمعادلات
  const TAGS = 'p br div span b strong i em u sub sup table tbody tr td th ul ol li img math mrow mn mo mi mfenced mfrac msup msub msqrt mroot mtable mtr mtd mtext mspace mover munder msubsup munderover mstyle mpadded menclose mphantom semantics'.split(' ');
  const ATTRS = ['src', 'alt', 'width', 'height', 'open', 'close', 'separators', 'stretchy', 'mathvariant', 'notation', 'linethickness', 'colspan', 'rowspan', 'dir', 'accent'];
  const MML = 'http://www.w3.org/1998/Math/MathML';
  function cleanHtml(html) {
    const doc = new DOMParser().parseFromString('<body>' + String(html || '') + '</body>', 'text/html');
    Array.from(doc.body.querySelectorAll('*')).forEach(el => {
      const tag = el.localName;
      if (!TAGS.includes(tag)) { /^(script|style|iframe|object|embed|svg|annotation)$/.test(tag) ? el.remove() : el.replaceWith(...el.childNodes); return; }
      Array.from(el.attributes).forEach(a => { if (!ATTRS.includes(a.name)) el.removeAttribute(a.name); });
      if (tag === 'img') { if (!/^https:\/\/[a-z0-9.-]*ien\.edu\.sa\//i.test(el.getAttribute('src') || '')) el.remove(); }
      else el.removeAttribute('src');
    });
    // كروم لا يرسم mfenced، فنحوّله إلى أقواس صريحة
    Array.from(doc.body.querySelectorAll('mfenced')).reverse().forEach(f => {
      const row = doc.createElementNS(MML, 'mrow'), op = (t) => { const o = doc.createElementNS(MML, 'mo'); o.textContent = t; return o; };
      row.appendChild(op(f.hasAttribute('open') ? f.getAttribute('open') : '('));
      const sep = (f.hasAttribute('separators') ? f.getAttribute('separators') : ',').trim(), kids = Array.from(f.children);
      kids.forEach((k, i) => { if (i && sep) row.appendChild(op(sep[Math.min(i - 1, sep.length - 1)])); row.appendChild(k); });
      row.appendChild(op(f.hasAttribute('close') ? f.getAttribute('close') : ')'));
      f.replaceWith(row);
    });
    Array.from(doc.body.querySelectorAll('p,div')).reverse().forEach(el => { if (!el.textContent.trim() && !el.querySelector('img,math,br,table')) el.remove(); });
    return doc.body.innerHTML.replace(/##+/g, ' .................... ').trim();
  }
  // ترتيب ثابت للخيارات حتى تتطابق ورقة الطالب ونموذج الإجابة
  const mix = (list, seed) => list.map((v, i) => [((seed + 7) * (i + 3) * 2654435761) % 1000003, v]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  const BANK_TYPES = { 0: 'اختيار من متعدد', 1: 'اختيار أكثر من إجابة', 2: 'صواب وخطأ', 4: 'أكمل الفراغ', 3: 'مزاوجة', 5: 'مقالي' };
  function bankItem(q) {
    const it = { id: q.id, code: q.code, type: q.type, t: cleanHtml(q.title), mark: 0, ok: -1, opts: [] };
    const a = (q.answers || []).map(x => ({ h: cleanHtml(x.title), l: x.isLeft }));
    if (q.type === 0) it.opts = (q.keep ? a : mix(a, q.id)).map(x => x.h);
    else if (q.type === 2) it.opts = a.map(x => x.h);
    else if (q.type === 3) {
      let left = a.filter(x => x.l), right = a.filter(x => !x.l);
      if (!left.length || !right.length) { left = a.slice(0, Math.ceil(a.length / 2)); right = a.slice(Math.ceil(a.length / 2)); }
      it.left = left.map(x => x.h); it.right = mix(right, q.id).map(x => x.h);
    } else if (q.type === 4) it.key = a.map(x => x.h);
    return it;
  }
  const safeImg = (u) => /^https:\/\/[a-z0-9.-]*ien\.edu\.sa\/[^"'<>\s]*$/i.test(u || '') ? u : '';
  const plain = (h) => new DOMParser().parseFromString(h, 'text/html').body.textContent.trim();
  function detailItem(q, mark) {
    const it = { id: q.id, type: q.type, t: cleanHtml(q.title), img: safeImg(q.image), mark: mark || 0, d: 1, opts: [] };
    const a = (q.answers || []).map(x => ({ id: x.id, h: cleanHtml(x.title), img: safeImg(x.image), ok: !!x.ok, match: x.match, l: x.isLeft }));
    const shown = (x) => (x.h || '') + (x.img ? '<img class="opt" src="' + x.img + '">' : '');
    const choices = (list) => list.map(x => ({ h: shown(x), ok: x.ok }));
    if (q.type === 0 || q.type === 1) it.opts = choices(q.keep ? a : mix(a, q.id));
    else if (q.type === 2) it.opts = choices(a);
    else if (q.type === 3) {
      const left = a.filter(x => x.l), right = mix(a.filter(x => !x.l), q.id);
      it.left = left.map(shown);
      it.right = right.map(x => ({ h: shown(x), n: left.findIndex(l => l.id === x.match) + 1 }));
    } else {
      const seen = new Set();
      it.key = a.filter(x => x.ok || q.type !== 4).map(shown).filter(h => { const k = nrm(plain(h)) || h; if (!h || seen.has(k)) return false; seen.add(k); return true; });
      if (!it.key.length && q.hint) it.key = [cleanHtml(q.hint)];
    }
    return it;
  }
  // نطاق باسمه؛ وقد يجمع أكثر من درس: «درس + درس»
  function scopeByName(name) {
    const list = scopes(), one = list.find(x => x.name === name);
    if (one || !name) return one;
    const parts = name.split(' + ').map(n => list.find(x => x.name === n)).filter(Boolean);
    return parts.length ? { name, dist: parts[0].dist, targets: [].concat(...parts.map(x => x.targets)) } : undefined;
  }
  const scopeNow = () => scopeByName(prof().ex_scope) || scopes()[0];
  function scopePicker(s, type) {
    const v = prof(), all = scopes();
    const done = (l) => v[qKey(type, l)] || (v['b|' + type + '|' + l] || []).length ? '✔ ' : '';
    if (!MULTI(type)) {
      const list = all.filter(x => type === 'الاختبار النهائي' ? x.kind === 'term' : x.kind === 'unit').map(x => x.name);
      return '<select data-d="prof" data-k="ex_scope" style="' + s.inp + 'max-width:340px;"><option value="">' + (type === 'الاختبار النهائي' ? 'اختر الفصل الدراسي' : 'اختر الفصل من الكتاب') + '</option>' +
        list.map(l => '<option value="' + escHtml(l) + '"' + (v.ex_scope === l ? ' selected' : '') + '>' + done(l) + escHtml(l) + '</option>').join('') + '</select>';
    }
    const chosen = new Set(String(v.ex_scope || '').split(' + '));
    const box = (name, label, unit, bold) => '<label style="display:flex;gap:8px;align-items:center;padding:4px ' + (bold ? '0' : '18px') + ';font-size:12.5px;cursor:pointer;' + (bold ? 'font-weight:800;color:' + s.p.brandDark + ';' : '') + '"><input type="checkbox" data-lesson="' + escHtml(name) + '" data-unit="' + escHtml(unit) + '"' + (bold ? ' data-all="1"' : '') + ((bold ? all.some(x => x.kind === 'lesson' && x.unit === name) && all.filter(x => x.kind === 'lesson' && x.unit === name).every(x => chosen.has(x.name)) : chosen.has(name)) ? ' checked' : '') + '>' + escHtml(label) + '</label>';
    const count = all.filter(x => x.kind === 'lesson' && chosen.has(x.name)).length;
    return '<details data-pick-lessons style="flex:1 1 100%;' + s.card + 'margin:0;"' + (lessonsOpen ? ' open' : '') + '><summary style="cursor:pointer;font-size:12.5px;font-weight:800;">اختر درسًا أو أكثر' + (count ? ' — المحدد: ' + count : '') + '</summary><div style="max-height:260px;overflow:auto;margin-top:6px;">' +
      all.filter(x => x.kind === 'unit').map(u => box(u.name, u.name, u.name, true) + all.filter(x => x.kind === 'lesson' && x.unit === u.name && x.dist === u.dist).map(l => box(l.name, l.label, u.name)).join('')).join('') + '</div></details>';
  }
  let lessonsOpen = false;
  document.addEventListener('change', (e) => {
    const c = e.target.closest && e.target.closest('#td-app input[data-lesson]'); if (!c) return;
    const boxes = Array.from(c.closest('details').querySelectorAll('input[data-lesson]'));
    if (c.dataset.all) boxes.filter(b => b.dataset.unit === c.dataset.unit).forEach(b => { b.checked = c.checked; });
    else boxes.filter(b => b.dataset.all && b.dataset.unit === c.dataset.unit).forEach(b => { b.checked = false; });
    const v = prof();
    v.ex_scope = boxes.filter(b => b.checked && !b.dataset.all).map(b => b.dataset.lesson).join(' + ');
    setState(K_PROF, JSON.stringify(v)); lessonsOpen = true; redraw();
  });
  // يكمل ما ينقص أسئلة الورقة من إجابات ورسوم
  async function ensureDetails() {
    const list = picked(), need = list.filter(q => !q.d).map(q => q.id);
    if (!need.length) return true;
    const sc = scopeNow();
    if (!sc || !sc.targets.length) return false;
    showToast('جاري جلب الإجابات والرسوم…', 'info');
    try {
      const got = new Map((await bankDetails(sc.dist, sc.targets[0], need)).map(q => [q.id, q]));
      savePicked(picked().map(q => !q.d && got.has(q.id) ? detailItem(got.get(q.id), q.mark) : q));
      return true;
    } catch (e) { showToast('تعذّر جلب الإجابات: ' + e.message, 'warn'); return false; }
  }
  const bKey = () => 'b|' + examType() + '|' + (prof().ex_scope || '');
  const picked = () => prof()[bKey()] || [];
  const savePicked = (list) => { const v = prof(); v[bKey()] = list; setState(K_PROF, JSON.stringify(v)); };
  // النطاق: درس، أو فصل، أو الفصل الدراسي كله
  function scopes() {
    const out = [];
    Object.values(myDists()).forEach(d => {
      const many = Object.keys(myDists()).length > 1 ? ' (' + d.name + ')' : '';
      [1, 2].forEach(n => {
        const units = n === 1 ? d.units.slice(0, d.split) : d.units.slice(d.split);
        out.push({ kind: 'term', name: 'الفصل الدراسي ' + (n === 1 ? 'الأول' : 'الثاني') + ' كاملًا' + many, dist: d, targets: units.flatMap(u => u.lessons.filter(l => !isExtra(l.title)).map(l => ({ unit: u, lesson: l }))) });
      });
      d.units.forEach(u => {
        out.push({ kind: 'unit', name: u.title + many, dist: d, targets: u.lessons.filter(l => !isExtra(l.title)).map(l => ({ unit: u, lesson: l })) });
        u.lessons.forEach(l => out.push({ kind: 'lesson', unit: u.title + many, label: l.title, name: u.title + ' - ' + l.title + many, dist: d, targets: [{ unit: u, lesson: l }] }));
      });
    });
    return out;
  }
  const bank = { scope: null, state: '', list: [], sel: new Set(), type: '', n: {} };
  async function searchBank() {
    const sc = scopeByName(prof().ex_scope);
    if (!sc || !sc.targets.length) return showToast('اختر الدرس أو الفصل أولًا', 'warn');
    const name = sc.name; Object.assign(bank, { scope: name, state: 'loading', list: [], sel: new Set(), type: '', n: {} }); redraw();
    try {
      const qs = await bankQuestions(sc.dist, sc.targets);
      if (bank.scope !== name) return;
      bank.list = qs.map(bankItem); bank.state = bank.list.length ? 'ok' : 'empty';
    } catch (e) { if (bank.scope !== name) return; bank.state = e.message; }
    if (activeTab === 'exam') redraw();
  }
  const optsHtml = (q, mark) => q.type === 3 ? '<table style="margin-top:4px"><tr><th>المجموعة أ</th><th style="width:60px">الرقم</th><th>المجموعة ب</th></tr>' + Array.from({ length: Math.max(q.left.length, q.right.length) }, (_, i) => '<tr><td>' + (q.left[i] ? (i + 1) + ') ' + q.left[i] : '') + '</td><td></td><td>' + (q.right[i] || '') + '</td></tr>').join('') + '</table>'
    : q.opts.map((o, j) => mark(o, j)).join('');
  // الموضوعي درجة أو درجتان، والمزاوجة والمقالي حتى عشر
  const maxMark = (t) => (Number(t) === 3 || Number(t) === 5) ? 10 : 2;
  const markFor = (t) => Math.min(maxMark(t), Math.max(1, Number((bank.m || {})[t]) || 1));
  function bankPanel(s) {
    const sc = prof().ex_scope, mine = picked(), have = new Set(mine.map(q => q.id));
    const small = s.btn + 'padding:3px 10px;';
    let h = '<div style="' + s.card + '"><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;"><b style="font-size:13px;">بنك أسئلة المنصة</b><button data-d="qb-search" style="' + s.main + '">' + (bank.scope === sc && bank.state === 'ok' ? 'إعادة البحث' : 'ابحث في البنك') + '</button></div>';
    if (bank.scope === sc && sc) {
      if (bank.state === 'loading') h += '<div style="padding:10px;font-size:12px;">⏳ جاري البحث في بنك الأسئلة…</div>';
      else if (bank.state === 'empty') h += '<div style="padding:10px;font-size:12px;">لا توجد أسئلة في البنك لهذا النطاق.</div>';
      else if (bank.state !== 'ok') h += '<div style="padding:10px;font-size:12px;color:' + s.p.red + ';">' + escHtml(bank.state) + '</div>';
      else {
        const free = bank.list.filter(q => !have.has(q.id)), shown = free.filter(q => bank.type === '' || String(q.type) === bank.type);
        const types = Object.keys(BANK_TYPES).filter(t => free.some(q => String(q.type) === t));
        h += '<div style="font-size:12px;margin:8px 0;">وُجد ' + bank.list.length + ' سؤالًا · المحدد <b id="td-qb-count">' + bank.sel.size + '</b></div>' +
          '<div style="border:2px solid ' + s.p.brand + ';border-radius:12px;padding:10px 12px;margin-bottom:10px;">' +
            '<div style="font-size:13px;font-weight:800;margin-bottom:6px;color:' + s.p.brandDark + ';">⚡ توليد الأسئلة آليًا: حدّد العدد والدرجة</div>' +
            '<div style="display:grid;grid-template-columns:minmax(120px,1fr) auto auto;gap:6px 14px;align-items:center;justify-content:start;max-width:520px;font-size:12.5px;">' +
              '<b style="opacity:.6;font-size:11px;">نوع السؤال</b><b style="opacity:.6;font-size:11px;">العدد</b><b style="opacity:.6;font-size:11px;">درجة كل سؤال</b>' +
              types.map(t => '<span>' + BANK_TYPES[t] + ' <span style="opacity:.55;font-size:11px;">(' + free.filter(q => String(q.type) === t).length + ')</span></span>' +
                '<input type="number" min="0" data-d="qb-n" data-t="' + t + '" value="' + (bank.n[t] || '') + '" placeholder="0" style="' + s.inp + 'width:72px;">' +
                '<select data-d="qb-m" data-t="' + t + '" style="' + s.inp + 'width:96px;">' + Array.from({ length: maxMark(t) }, (_, i) => i + 1).map(n => '<option value="' + n + '"' + (markFor(t) === n ? ' selected' : '') + '>' + n + '</option>').join('') + '</select>').join('') +
            '</div>' +
            (types.length ? '<button data-d="qb-auto" style="' + s.main + 'margin-top:10px;">توليد الأسئلة آليًا</button>' : '<div style="font-size:12px;margin-top:6px;">أُضيفت كل أسئلة البنك إلى الورقة.</div>') +
          '</div>' +
          '<div style="font-size:12px;font-weight:800;margin:4px 0;">أو اختر بنفسك</div>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px;"><button data-d="qb-all" style="' + small + 'font-weight:800;">تحديد الكل</button><button data-d="qb-none" style="' + small + '">إلغاء التحديد</button></div>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:6px;font-size:12px;">التحديد اليدوي: <select data-d="qb-type" style="' + s.inp + '"><option value="">كل الأنواع</option>' + types.map(t => '<option value="' + t + '"' + (bank.type === t ? ' selected' : '') + '>' + BANK_TYPES[t] + '</option>').join('') + '</select><button data-d="qb-add" style="' + s.main + '">إضافة المحدد إلى الورقة</button></div>' +
          '<div id="td-qb-list" style="max-height:320px;overflow:auto;">' + shown.map(q => '<label style="display:flex;gap:8px;padding:6px 0;border-bottom:1px solid ' + s.p.borderSoft + ';font-size:12.5px;cursor:pointer;"><input type="checkbox" data-d="qb-check" data-id="' + q.id + '"' + (bank.sel.has(q.id) ? ' checked' : '') + '><div style="flex:1;"><span style="opacity:.6;font-size:11px;">' + (BANK_TYPES[q.type] || 'مقالي') + '</span><div>' + q.t + '</div></div></label>').join('') + '</div>';
      }
    }
    if (mine.length) h += '<div style="font-weight:800;font-size:12.5px;margin-top:10px;">أسئلة الورقة من البنك (' + mine.length + ')</div>' + mine.map((q, i) => '<div style="padding:8px 0;border-bottom:1px solid ' + s.p.borderSoft + ';font-size:12.5px;"><div style="display:flex;gap:8px;"><div style="flex:1;">' + q.t + (q.img ? '<img src="' + q.img + '" style="max-width:100%;max-height:160px;display:block;">' : '') + '</div><input type="number" min="0" max="' + maxMark(q.type) + '" step="0.5" data-d="qb-mark" data-i="' + i + '" value="' + (q.mark || '') + '" placeholder="الدرجة" style="' + s.inp + 'width:70px;height:30px;"><button data-d="qb-del" data-i="' + i + '" style="' + small + 'height:30px;">حذف</button></div>' +
      (q.type === 0 || q.type === 1 || q.type === 2 ? '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:4px;">' + q.opts.map((o, j) => '<button type="button" data-d="qb-ok" data-i="' + i + '" data-j="' + j + '" style="' + small + (o.ok ? 'background:#bbf7d0;color:#111;font-weight:800;' : '') + '">' + (o.ok ? '✔ ' : '') + (o.h !== undefined ? o.h : o) + '</button>').join('') + '</div>' : '') + '</div>').join('');
    return h + '</div>';
  }
  function bankClick(el) {
    const act = el.dataset.d, list = picked(), i = Number(el.dataset.i);
    if (act === 'qb-search') return searchBank();
    if (act === 'qb-all' || act === 'qb-none') {
      const have = new Set(list.map(q => q.id));
      bank.sel = new Set(act === 'qb-all' ? bank.list.filter(q => !have.has(q.id)).map(q => q.id) : []);
      bank.type = '';
    } else if (act === 'qb-auto') {
      const have = new Set(list.map(q => q.id)), chosen = [], short = [];
      Object.keys(BANK_TYPES).forEach(t => {
        const n = Math.max(0, Number(bank.n[t]) || 0); if (!n) return;
        const got = bank.list.filter(q => String(q.type) === t && !have.has(q.id)).sort(() => Math.random() - .5).slice(0, n);
        got.forEach(q => chosen.push(Object.assign({}, q, { mark: markFor(t) })));
        if (got.length < n) short.push(BANK_TYPES[t] + ': ' + got.length + ' من ' + n);
      });
      if (!chosen.length) return showToast('اكتب عدد الأسئلة لنوع واحد على الأقل', 'warn');
      savePicked(list.concat(chosen)); bank.sel.clear(); bank.n = {};
      const sum = chosen.reduce((a, q) => a + q.mark, 0);
      showToast('أُضيف ' + chosen.length + ' سؤالًا بمجموع ' + sum + ' درجة' + (short.length ? ' — المتاح أقل في ' + short.join('، ') : ''), short.length ? 'warn' : 'success');
      redraw(); ensureDetails().then(() => { if (activeTab === 'exam') redraw(); });
      return;
    } else if (act === 'qb-add') {
      if (!bank.sel.size) return showToast('حدّد سؤالًا واحدًا على الأقل', 'warn');
      savePicked(list.concat(bank.list.filter(q => bank.sel.has(q.id) && !list.some(x => x.id === q.id)).map(q => Object.assign({}, q, { mark: markFor(q.type) })))); bank.sel.clear();
      redraw(); ensureDetails().then(() => { if (activeTab === 'exam') redraw(); });
      return;
    } else if (act === 'qb-del') { list.splice(i, 1); savePicked(list); }
    else if (act === 'qb-ok') {
      const q = list[i], j = Number(el.dataset.j);
      if (!q.d) return;
      q.opts.forEach((o, k) => { o.ok = q.type === 1 ? (k === j ? !o.ok : o.ok) : k === j; });
      savePicked(list);
    }
    redraw();
  }

  // ---------- الاختبارات وأوراق العمل ----------
  const EXAM_TYPES = ['ورقة عمل', 'اختبار الفترة', 'اختبار الفصل', 'الاختبار النهائي'];
  const MULTI = (type) => type === 'ورقة عمل' || type === 'اختبار الفترة';
  const examDefault = (type) => type === 'ورقة عمل' ? 'sheet' : type === 'الاختبار النهائي' ? 'mirror' : 'simple';
  // لكل نوع ونطاق أسئلته المحفوظة
  const examType = () => EXAM_TYPES.includes(prof().ex_type) ? prof().ex_type : EXAM_TYPES[0];
  const qKey = (type, scope) => 'q|' + type + '|' + (scope || '');
  const questions = () => { const v = prof(), own = v[qKey(examType(), v.ex_scope)]; return own !== undefined ? own : v.ex_scope ? '' : (v.ex_q || ''); };
  // سطر السؤال (ودرجته بين قوسين في آخره)، ثم خيارات تبدأ بـ - (والصحيح بـ *). وبين كل سؤالين سطر فارغ
  const parseQuestions = (t) => String(t || '').split(/\n\s*\n/).map(b => b.split('\n').map(l => l.trim()).filter(Boolean)).filter(b => b.length)
    .map(b => { const m = b[0].match(/^(.*?)\s*\((\d+(?:\.\d+)?)\)\s*$/); return { q: m ? m[1] : b[0], mark: m ? Number(m[2]) : 0, opts: b.slice(1).filter(l => /^[*-]/.test(l)).map(l => ({ t: l.replace(/^[*-]\s*/, ''), ok: l[0] === '*' })) }; });
  const AB = ['أ', 'ب', 'ج', 'د', 'هـ', 'و'];
  function renderExam(body) {
    if (typing(body)) return;
    const s = ui(), v = prof(), type = examType(), lessons = scopes().map(x => x.name);
    const inp = (k, ph, w) => '<input data-d="prof" data-k="' + k + '" placeholder="' + ph + '" value="' + escHtml(profVal(k) || '') + '" style="' + s.inp + 'width:' + w + ';">';
    body.innerHTML = '<div style="max-width:860px;margin:0 auto;">' + back(s, type === 'ورقة عمل' ? 'أوراق العمل' : 'الاختبارات') +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px;"><select data-d="prof" data-k="ex_type" style="' + s.inp + '">' + EXAM_TYPES.map(t => '<option' + (type === t ? ' selected' : '') + '>' + t + '</option>').join('') + '</select>' +
      scopePicker(s, type) + (MULTI(type) && v.ex_scope ? '<button data-d="qb-search" style="' + s.main + '">جلب أسئلة المحدد</button>' : '') + '</div>' +
      studio(s, 'exam', 'exam_' + type, examDefault(type)) +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px;">' + inp('ex_title|' + type, 'اسم الاختبار، مثل: الاختبار النهائي لمادة الرياضيات - الدور الأول', '100%') + inp('ex_grade', 'الصف', '110px') + inp('ex_time', 'الزمن', '90px') + inp('ex_marks', 'الدرجة الكلية', '110px') + inp('ex_term', 'الفصل الدراسي', '120px') + inp('year', 'العام الدراسي', '110px') + inp('region', 'إدارة التعليم', '160px') + inp('office', 'مكتب التعليم', '140px') + '</div>' + whoFields(s) +
      (lessons.length ? bankPanel(s) : '<div style="' + s.card + 'font-size:12px;">ليتاح البحث في بنك الأسئلة' + (mySubjects().length ? ' في ' + escHtml(mySubjects().join('، ')) : '') + ': تُقرأ موادك تلقائيًا عند دخولك المدرسة. <button data-d="sync" style="' + s.btn + '">مزامنة الآن</button></div>' + schoolBar()) +
      '<div style="font-size:12px;font-weight:800;margin-bottom:4px;">أسئلة من عندك (اختياري)</div>' +
      '<textarea data-d="prof" data-k="' + escHtml(qKey(type, v.ex_scope)) + '" rows="8" placeholder="اكتب أو الصق أسئلتك هكذا:&#10;ما قيمة 3 + 4 ؟ (2)&#10;- 6&#10;* 7&#10;- 8&#10;&#10;برهن أن مجموع زوايا المثلث 180 درجة. (5)" style="' + s.inp + 'width:100%;box-sizing:border-box;line-height:1.9;">' + escHtml(questions()) + '</textarea>' +
      '<div style="font-size:11px;color:' + s.p.muted + ';margin:6px 0;">درجة السؤال بين قوسين في آخر سطره. وضع * قبل الإجابة الصحيحة، فتظهر في نموذج الإجابة وحده. وتُحفظ أسئلة كل درس على حدة.</div>' +
      actbar(s, '<button data-d="ex-view" style="' + s.main + '">معاينة الاختبار</button><button data-d="ex-print" data-key="" style="' + s.btn + '">تحميل ورقة الطالب PDF</button><button data-d="ex-print" data-key="1" style="' + s.btn + '">نموذج الإجابة PDF</button>') + '</div>';
  }
  function printExam(withKey, into) {
    const v = prof(), type = examType(), qs = picked().concat(parseQuestions(questions())), w = getWho(), t = theme('exam');
    if (!qs.length) { showToast('أضف سؤالًا من البنك أو اكتبه', 'warn'); return; }
    const m = modelOf('exam', 'exam_' + type, examDefault(type));
    const sum = qs.reduce((a, q) => a + q.mark, 0), total = v.ex_marks || (sum ? String(sum) : '');
    const e = (x) => escHtml(x || '');
    const baseTitle = v['ex_title|' + type] || (type + ' - ' + examSubject()), sub = v['ex_sub|' + (v.ex_scope || '')] !== undefined ? v['ex_sub|' + (v.ex_scope || '')] : (v.ex_scope || '');
    const title = baseTitle + (withKey ? ' (نموذج الإجابة)' : '');
    // في المعاينة يُعدَّل أي حقل بالضغط عليه
    const ed = (k, val) => into ? '<span class="ed" contenteditable="true" data-k="' + e(k) + '" style="display:inline-block;min-width:54px;border-bottom:1px dashed #0d9488;background:#f0fdfa;">' + e(val) + '</span>' : e(val);
    const titleHtml = ed('ex_title|' + type, baseTitle) + (withKey ? ' (نموذج الإجابة)' : ''), subHtml = ed('ex_sub|' + (v.ex_scope || ''), sub);
    const student = '<table><tr><td style="width:55%">اسم الطالب:</td><td>الفصل:</td><td>الدرجة:&emsp;&emsp;/ ' + ed('ex_marks', total) + '</td></tr></table>';
    const official = '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;text-align:center;line-height:1.9;border-bottom:3px solid ' + t.c1 + ';padding-bottom:6px;margin-bottom:8px;">' +
      '<div style="text-align:right">المملكة العربية السعودية<br>وزارة التعليم<br>إدارة التعليم: ' + ed('region', profVal('region')) + '<br>مكتب التعليم: ' + ed('office', profVal('office')) + '<br>المدرسة: ' + ed('school', w.school) + '</div>' +
      '<div style="align-self:center;font-size:17px;font-weight:800;color:' + t.c1 + '">' + titleHtml + '<br><span style="font-size:13px">' + subHtml + '</span></div>' +
      '<div style="justify-self:end;text-align:right">المادة: ' + ed('ex_subject', v.ex_subject || examSubject()) + (trackName() ? '<br>' + e(trackName()) : '') + '<br>الصف: ' + ed('ex_grade', profVal('ex_grade')) + '<br>الفصل الدراسي: ' + ed('ex_term', profVal('ex_term')) + '<br>العام الدراسي: ' + ed('year', profVal('year')) + '<br>الزمن: ' + ed('ex_time', v.ex_time) + '</div></div>';
    const plain = '<h1>' + titleHtml + '</h1>' + (v.ex_scope ? '<p style="text-align:center;margin:2px 0 8px">' + subHtml + '</p>' : '');
    let head;
    if (m === 'official') head = official + student;
    else if (m === 'sheet') head = '<div style="background:' + grad(t) + ';color:#fff;border-radius:16px;padding:12px 18px;margin-bottom:10px;"><div style="font-size:22px;font-weight:800;">' + titleHtml + '</div><div>' + subHtml + '</div></div>' +
      '<div style="display:flex;gap:20px;margin-bottom:12px;"><span style="flex:2;border-bottom:1px dotted #64748b">الاسم:</span><span style="flex:1;border-bottom:1px dotted #64748b">الفصل:</span><span style="flex:1;border-bottom:1px dotted #64748b">التاريخ:</span></div>';
    else if (m === 'mirror' && !withKey) {
      const cell = 'height:' + (qs.length > 12 ? 22 : 34) + 'px;';
      head = official + '<p style="line-height:2.4">اسم الطالب: ..................................................&emsp;رقم الجلوس: ....................&emsp;الفصل: ..........</p>' +
        '<table style="text-align:center"><tr><th>السؤال</th><th>درجة السؤال</th><th>درجة الطالب رقمًا</th><th>كتابةً</th><th>المصحح</th><th>المراجع</th></tr>' +
        qs.map((q, i) => '<tr style="' + cell + '"><td>س' + (i + 1) + '</td><td>' + (q.mark || '') + '</td><td></td><td></td><td></td><td></td></tr>').join('') +
        '<tr style="' + cell + '"><th>المجموع</th><th>' + e(total) + '</th><td></td><td></td><td></td><td></td></tr></table>' +
        '<p style="margin-top:14px;line-height:2.2">عدد الأسئلة: ' + qs.length + ' · أجب مستعينًا بالله عن جميع الأسئلة في الصفحات التالية.</p><div style="break-after:page;text-align:left">معلم المادة: ' + e(w.teacher) + '</div>';
    } else head = plain + (withKey ? '' : student);
    const line = '<div style="height:70px;border-bottom:1px dotted #64748b;"></div>';
    const pen = (h) => '<span class="pen">' + h + '</span>';
    // دائرة بحرف الخيار، وفي نموذج الإجابة تُلوَّن الصحيحة وعليها علامة
    const bubble = (label, on) => '<span class="bb' + (withKey && on ? ' on' : '') + '">' + (withKey && on ? '✔' : label) + '</span>';
    const choice = (h, j, on, tf) => '<div class="o' + (withKey && on ? ' right' : '') + '">' + bubble(tf ? '' : AB[j % 6], on) + ' <span>' + h + '</span></div>';
    const qHtml = qs.map((q, i) => {
      const fromBank = q.t !== undefined;
      let stem = fromBank ? q.t : '<b>' + e(q.q) + '</b>', inner = '';
      if (!fromBank) inner = q.opts.length ? q.opts.map((o, j) => choice(e(o.t), j, o.ok)).join('') : withKey ? '' : line;
      else if (q.type === 3) {
        const right = q.right.map(x => typeof x === 'string' ? { h: x, n: 0 } : x);
        inner = '<table style="margin-top:4px"><tr><th>المجموعة أ</th><th style="width:60px">الرقم</th><th>المجموعة ب</th></tr>' + Array.from({ length: Math.max(q.left.length, right.length) }, (_, k) => '<tr><td>' + (q.left[k] ? (k + 1) + ') ' + q.left[k] : '') + '</td><td style="text-align:center">' + (withKey && right[k] && right[k].n ? pen(right[k].n) : '') + '</td><td>' + (right[k] ? right[k].h : '') + '</td></tr>').join('') + '</table>';
      } else if (q.opts.length) {
        inner = q.opts.map((o, j) => choice(o.h !== undefined ? o.h : o, j, o.ok, q.type === 2)).join('');
      } else {
        const key = (q.key || []).join(' <small>أو</small> ');
        const filled = withKey && q.type === 4 && key && stem.includes('....................');
        if (filled) stem = stem.replace('....................', pen(q.key[0]));
        inner = withKey ? (key && !(filled && q.key.length === 1) ? '<div class="ans"><b>الإجابة:</b> ' + pen(key) + '</div>' : '') : q.type === 4 && stem.includes('....................') ? '' : line;
      }
      return '<div class="q"' + (m === 'sheet' ? ' style="border:2px solid ' + soft(t.c2, .45) + ';border-radius:12px;padding:8px 14px;"' : '') + '><b style="color:' + t.c1 + '">س' + (i + 1) + ': </b>' + (q.mark ? '<span style="font-size:11px">(' + q.mark + ')</span> ' : '') +
        '<div class="st">' + stem + '</div>' + (q.img ? '<div style="text-align:center"><img src="' + q.img + '"></div>' : '') + '<div>' + inner + '</div></div>';
    }).join('');
    printDoc(title, head + '<div style="margin-top:12px">' + qHtml + '</div>' + (m === 'mirror' && !withKey ? '<p style="text-align:center">انتهت الأسئلة</p>' : '<p style="margin-top:18px">معلم المادة: ' + e(w.teacher) + '</p>'), { bare: true, noSign: true, kind: 'exam', model: m, into });
    if (into) into.contentDocument.body.addEventListener('input', (ev) => {
      const el = ev.target.closest && ev.target.closest('.ed'); if (!el) return;
      const k = el.dataset.k, val = el.textContent.trim();
      if (k === 'school') { const x = rawWho(); x.school = val; setState(K_WHO, JSON.stringify(x)); }
      else { const x = prof(); x[k] = val; setState(K_PROF, JSON.stringify(x)); }
    });
  }

  // معاينة الورقة قبل تحميلها
  async function previewExam() {
    if (!(await ensureDetails())) return;
    if (!picked().length && !parseQuestions(questions()).length) return showToast('أضف سؤالًا من البنك أو اكتبه', 'warn');
    const old = document.getElementById('td-preview'); if (old) old.remove();
    const s = ui(), box = document.createElement('div');
    box.id = 'td-preview'; box.dir = 'rtl';
    box.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:rgba(15,23,42,.75);display:flex;flex-direction:column;align-items:center;gap:8px;padding:10px;font-family:Tajawal,Segoe UI,sans-serif;';
    box.innerHTML = '<div style="display:flex;gap:8px;flex-wrap:wrap;"><button type="button" data-p="close" style="' + s.btn + '">→ رجوع</button><button type="button" data-p="" style="' + s.btn + '">ورقة الطالب</button><button type="button" data-p="1" style="' + s.btn + '">نموذج الإجابة</button><button type="button" data-p="print" style="' + s.main + '">تحميل PDF</button></div>' +
      '<iframe title="معاينة" style="flex:1;width:min(96vw,800px);border:0;background:#fff;border-radius:8px;"></iframe>';
    document.body.appendChild(box);
    const frame = box.querySelector('iframe'); let key = false;
    box.addEventListener('click', (e) => {
      const b = e.target.closest('[data-p]'); if (!b) return;
      if (b.dataset.p === 'close') return box.remove();
      if (b.dataset.p === 'print') return printExam(key);
      key = !!b.dataset.p; printExam(key, frame);
    });
    printExam(false, frame);
  }
  const examPrint = (key) => ensureDetails().then(ok => { if (ok) printExam(key); });

  // ---------- v14: مؤشرات الأداء الوظيفي وشواهدها ومرفقاتها ----------
  const INDICATORS = [
    ['الانضباط في الحضور والدوام', 'أداء الحصص والمناوبة والإشراف', 'الالتزام بالأنظمة وإنجاز المهام في وقتها'],
    ['المشاركة في مجتمعات التعلم المهنية', 'تبادل الزيارات الصفية', 'حضور البرامج التطويرية ونقل أثرها'],
    ['التواصل مع أولياء الأمور', 'إطلاعهم على مستوى أبنائهم', 'إشراكهم في دعم التعلم'],
    ['توظيف استراتيجيات متنوعة', 'مراعاة الفروق الفردية', 'تعزيز دافعية الطلاب ومشاركتهم'],
    ['تشخيص مستوى الطلاب', 'الخطط العلاجية للمتعثرين', 'البرامج الإثرائية للمتفوقين'],
    ['توزيع المنهج وفق الخطة', 'إعداد الدروس وأهدافها', 'إعداد الواجبات والأنشطة'],
    ['استخدام المنصات والتقنية', 'إنتاج وسائل تعليمية', 'توظيف المحتوى الرقمي'],
    ['تهيئة بيئة آمنة وجاذبة', 'مراعاة حاجات الطلاب', 'تحفيز الطلاب'],
    ['ضبط الصف بأساليب تربوية', 'إدارة وقت الحصة', 'متابعة حضور الطلاب وسلوكهم'],
    ['تحليل نتائج الاختبارات', 'تحديد نقاط القوة والضعف', 'بناء إجراءات على النتائج'],
    ['تنويع أدوات التقويم', 'التغذية الراجعة', 'ملفات أعمال الطلاب']
  ];
  const EXTRAS = [['courses', 'الدورات التدريبية', 'عدد الساعات والجهة والتاريخ'], ['programs', 'البرامج والمشاركات', 'دوري فيها وأثرها'], ['initiatives', 'المبادرات', 'الهدف والفئة المستهدفة والأثر'], ['thanks', 'شهادات الشكر والتكريم', 'الجهة والتاريخ']];
  const itemsOf = (k) => prof()['items_' + k] || [];
  const evOf = (el) => evList.filter(e => e.el === el);
  const evPerf = (i) => evList.filter(e => e.el === String(i) || String(e.el).startsWith(i + '-'));
  const evThumbs = (el) => '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:4px;">' + evOf(el).map(e => '<div style="width:92px;text-align:center;font-size:10px;"><img src="' + e.img + '" style="width:92px;height:66px;object-fit:cover;border-radius:6px;border:1px solid #cbd5e1;"><div style="overflow:hidden;white-space:nowrap;text-overflow:ellipsis;">' + escHtml(e.lesson) + '</div><button type="button" data-d="ev-del" data-id="' + e.id + '" style="border:0;background:none;color:#d92d20;cursor:pointer;font-size:11px;">حذف</button></div>').join('') + '</div>';
  const attachBtn = (s, el) => '<label style="' + s.btn + 'white-space:nowrap;cursor:pointer;">📎 إرفاق صور أو PDF<input data-v="ev-file" data-el="' + el + '" type="file" accept="image/*,application/pdf" multiple style="display:none;"></label>';
  const indRow = (s, el, label, key) => '<div style="margin:8px 0;padding-inline-start:8px;border-inline-start:3px solid ' + s.p.borderSoft + ';"><div style="font-size:12px;font-weight:700;margin-bottom:3px;">' + label + '</div><div style="display:flex;gap:6px;flex-wrap:wrap;"><input data-d="prof" data-k="' + key + '" placeholder="صف شاهدك" value="' + escHtml(prof()[key] || '') + '" style="' + s.inp + 'flex:1 1 220px;">' + attachBtn(s, el) + '</div>' + evThumbs(el) + '</div>';
  const perfBlocks = (s) => perfRows(portData()).map((r, i) => {
    const t = (i + 1) + '. ' + PERF[i], n = evPerf(i).length + INDICATORS[i].filter((x, j) => prof()['ind_' + i + '_' + j]).length;
    return block(s, t + (n ? ' <span style="font-size:11px;color:#15803d;">(' + n + ' شاهد)</span>' : ''),
      (r[2] ? '<div style="font-size:11.5px;color:' + s.p.muted + ';">' + escHtml(r[2]) + '</div>' : '') + INDICATORS[i].map((x, j) => indRow(s, i + '-' + j, x, 'ind_' + i + '_' + j)).join('') + indRow(s, String(i), 'شاهد عام للعنصر', 'perf_' + i), openState.has(t)).replace('<details', '<details data-sec-title="' + escHtml(t) + '"');
  }).join('');
  const extraBlocks = (s) => EXTRAS.map(x => {
    const list = itemsOf(x[0]);
    return block(s, x[1] + ' (اختياري)' + (list.length ? ' — ' + list.length : ''),
      list.map(id => '<div style="margin-bottom:10px;border-bottom:1px solid ' + s.p.borderSoft + ';padding-bottom:8px;"><div style="display:flex;gap:6px;flex-wrap:wrap;"><input data-d="prof" data-k="it_' + id + '_t" placeholder="العنوان" value="' + escHtml(prof()['it_' + id + '_t'] || '') + '" style="' + s.inp + 'flex:1 1 180px;"><input data-d="prof" data-k="it_' + id + '_d" placeholder="' + x[2] + '" value="' + escHtml(prof()['it_' + id + '_d'] || '') + '" style="' + s.inp + 'flex:2 1 240px;">' + attachBtn(s, 'it-' + id) + '<button type="button" data-v="item-del" data-k="' + x[0] + '" data-id="' + id + '" style="' + s.btn + 'color:#d92d20;">حذف</button></div>' + evThumbs('it-' + id) + '</div>').join('') +
      '<button type="button" data-v="item-add" data-k="' + x[0] + '" style="' + s.btn + '">＋ إضافة</button>', openState.has(x[1])).replace('<details', '<details data-sec-title="' + escHtml(x[1]) + '"');
  }).join('');
  const keepOpen = (body) => body.querySelectorAll('details[data-sec-title]').forEach(d => d.addEventListener('toggle', () => { d.open ? openState.add(d.dataset.secTitle) : openState.delete(d.dataset.secTitle); }));
  const evImgs = (el) => evOf(el).map(e => '<div class="ev"><img src="' + e.img + '"><div>' + escHtml(e.lesson) + '</div></div>').join('');
  const perfPrint = () => perfRows(portData()).map((r, i) => '<h2>' + (i + 1) + '. ' + PERF[i] + '</h2>' + (r[2] ? '<p>' + escHtml(r[2]) + '</p>' : '') + tblHtml(['المؤشر', 'الشاهد', 'المرفقات'], INDICATORS[i].map((x, j) => [x, prof()['ind_' + i + '_' + j] || '', evOf(i + '-' + j).length ? String(evOf(i + '-' + j).length) : ''])) + INDICATORS[i].map((x, j) => evImgs(i + '-' + j)).join('') + evImgs(String(i))).join('');
  const extraPrint = () => EXTRAS.map(x => itemsOf(x[0]).length ? '<h2>' + x[1] + '</h2>' + tblHtml(['العنوان', 'التفاصيل'], itemsOf(x[0]).map(id => [prof()['it_' + id + '_t'] || '', prof()['it_' + id + '_d'] || ''])) + itemsOf(x[0]).map(id => evImgs('it-' + id)).join('') : '').join('');
  async function pdfPages(file) {
    await lib(CDN + 'pdfjs-dist@3.11.174/build/pdf.min.js');
    await lib(CDN + 'pdfjs-dist@3.11.174/build/pdf.worker.min.js');
    const pdf = await window.pdfjsLib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), useSystemFonts: false }).promise, out = [];
    for (let n = 1; n <= Math.min(pdf.numPages, 6); n++) {
      const page = await pdf.getPage(n), base = page.getViewport({ scale: 1 }), vp = page.getViewport({ scale: 1100 / Math.max(base.width, base.height) }), c = document.createElement('canvas');
      c.width = vp.width; c.height = vp.height;
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
      await page.render({ canvasContext: g, viewport: vp }).promise;
      out.push({ img: c.toDataURL('image/jpeg', 0.82), name: file.name + ' — ص' + n });
    }
    if (pdf.numPages > 6) showToast('أُرفقت أول 6 صفحات من ' + file.name, 'warn');
    return out;
  }
  async function addEvidence(files, el) {
    let n = 0;
    for (const file of files) {
      try {
        const list = /pdf$/i.test(file.type) || /\.pdf$/i.test(file.name) ? await pdfPages(file) : [{ img: await shrink(file), name: file.name.replace(/\.\w+$/, '') }];
        for (const x of list) await evStore('readwrite', st => st.put({ id: Date.now() + '-' + (n++), owner: getState(K_OWNER) || '', lesson: x.name, el, img: x.img }));
      } catch (e) { showToast('تعذّر إرفاق ' + file.name, 'error'); }
    }
    await loadEv(); redraw();
    if (n) showToast('تم الإرفاق', 'success');
  }
  document.addEventListener('change', (e) => { const el = e.target.closest && e.target.closest('#td-app input[data-v="ev-file"]'); if (el && el.files && el.files.length) addEvidence(Array.from(el.files), el.dataset.el); });
  document.addEventListener('click', (e) => {
    const el = e.target.closest && e.target.closest('#td-app button[data-v^="item-"]'); if (!el) return;
    const v = prof(), key = 'items_' + el.dataset.k;
    v[key] = el.dataset.v === 'item-add' ? (v[key] || []).concat(String(Date.now())) : (v[key] || []).filter(x => x !== el.dataset.id);
    setState(K_PROF, JSON.stringify(v));
    openState.add((EXTRAS.find(x => x[0] === el.dataset.k) || [])[1]);
    redraw();
  });

  // ---------- v14: بنك المهارات (محتوى معدّ مسبقًا، والتمارين تُولَّد آليًا) ----------
  const rnd = (seed) => { let a = seed >>> 0 || 1; return (lo, hi) => { a = (a * 1664525 + 1013904223) >>> 0; return lo + Math.floor(a / 4294967296 * (hi - lo + 1)); }; };
  const gcd = (a, b) => b ? gcd(b, a % b) : Math.abs(a);
  const M = (t) => '<span dir="ltr" style="unicode-bidi:isolate;white-space:nowrap;">' + t + '</span>';
  const fr = (n, d) => '<span style="display:inline-block;vertical-align:middle;text-align:center;margin:0 3px;line-height:1.25;"><span style="display:block;border-bottom:1.5px solid;padding:0 4px;">' + n + '</span><span style="display:block;padding:0 4px;">' + d + '</span></span>';
  const red = (n, d) => { const g = gcd(n, d) || 1; n /= g; d /= g; if (d < 0) { n = -n; d = -d; } return d === 1 ? M(n) : M(fr(n, d)); };
  const sg = (n) => n < 0 ? '(−' + (-n) + ')' : String(n);
  const nm = (n) => n < 0 ? '−' + (-n) : String(n);
  const pm = (n) => n < 0 ? ' − ' + (-n) : ' + ' + n;
  // [المعرف، المادة، المراحل (1 ابتدائي 2 متوسط 3 ثانوي)، صفوف نافس، الاسم، الخطأ الشائع، الشرح، من الواقع، أمثلة محلولة، مولّد تمرين أو أسئلة]
  const SK = (id, s, st, nafs, n, why, x, real, ex, q) => ({ id, s, st, nafs, n, why, x, real, ex, q });
  const BANK = [
    SK('addsub', 'math', [1], [3], 'الجمع والطرح بإعادة التجميع', 'ينسى الطالب الاستلاف أو الحمل بين المنازل.', ['رتّب الأعداد رأسيًا: الآحاد تحت الآحاد، والعشرات تحت العشرات.', 'ابدأ بالآحاد. في الجمع: إن بلغ الناتج 10 فأكثر احمل 1 للعشرات.', 'في الطرح: إن كان العدد العلوي أصغر فاستلف 10 من المنزلة التي على يساره.'], ['مع سالم 75 ريالًا ودفع 38 ريالًا، كم بقي؟', 'في المكتبة 246 كتابًا أُضيف إليها 189، كم صارت؟'], [['47 + 38', 'الآحاد 7+8=15 نكتب 5 ونحمل 1، العشرات 4+3+1=8، الناتج 85.'], ['63 − 27', 'نستلف: 13−7=6، ثم 5−2=3، الناتج 36.']], (r) => { if (r(0, 1)) { const a = r(125, 489), b = r(125, 489); return [M(a + ' + ' + b), M(a + b)]; } const a = r(400, 900), b = r(125, 399); return [M(a + ' − ' + b), M(a - b)]; }),
    SK('times', 'math', [1], [3], 'حقائق الضرب وعلاقته بالقسمة', 'يحفظ الحقائق دون فهم أنها جمع متكرر، ويخلط بينها.', ['الضرب جمع متكرر: 4 × 3 تعني أربع مجموعات في كل منها 3.', 'القسمة عكس الضرب: إن كان 4 × 3 = 12 فإن 12 ÷ 3 = 4.', 'استعمل الإبدال: 7 × 8 = 8 × 7.'], ['6 صناديق في كل صندوق 8 أقلام.', 'توزيع 35 تمرة على 5 أطفال بالتساوي.'], [['6 × 7', '6 × 7 = 6 × 5 + 6 × 2 = 30 + 12 = 42.'], ['56 ÷ 8', 'ما العدد الذي إذا ضُرب في 8 أعطى 56؟ إنه 7.']], (r) => { const a = r(3, 9), b = r(3, 9); return r(0, 1) ? [M(a + ' × ' + b), M(a * b)] : [M(a * b + ' ÷ ' + a), M(b)]; }),
    SK('fracpart', 'math', [1], [3], 'الكسر جزء من كل', 'يعدّ الأجزاء دون التأكد أنها متساوية، أو يعكس البسط والمقام.', ['المقام: عدد الأجزاء المتساوية كلها.', 'البسط: عدد الأجزاء المأخوذة.', 'لا يكون كسرًا من الكل إلا إذا كانت الأجزاء متساوية.'], ['بيتزا من 8 قطع أكل أحمد 3 منها.', 'صف فيه 20 طالبًا، 7 منهم يلبسون نظارة.'], [['قطعة شوكولاتة من 6 أجزاء أُكل جزآن', 'المأكول ' + fr(2, 6) + ' والباقي ' + fr(4, 6) + '.']], (r) => { const d = r(5, 12), n = r(1, d - 1); return ['شكل من ' + d + ' أجزاء متساوية، ظُلّل منها ' + n + '. اكتب كسر الجزء غير المظلل.', M(fr(d - n, d))]; }),
    SK('lcd', 'math', [1, 2], [6], 'توحيد المقامات وجمع الكسور وطرحها', 'يجمع البسط مع البسط والمقام مع المقام.', ['لا نجمع الكسور إلا إذا كانت أجزاؤها من الحجم نفسه (المقام نفسه).', 'أوجد المضاعف المشترك الأصغر للمقامين.', 'حوّل كل كسر إلى كسر مكافئ: اضرب البسط والمقام في العدد نفسه.', 'اجمع البسطين فقط، ثم اختصر.'], ['شرب خالد ' + fr(1, 2) + ' لتر صباحًا و' + fr(1, 3) + ' لتر مساءً.', 'قطع عامل ' + fr(3, 4) + ' متر من خشبة طولها مترٌ، كم بقي؟', 'وصفة تحتاج ' + fr(2, 3) + ' كوب دقيق و' + fr(1, 4) + ' كوب سكر، كم كوبًا معًا؟'], [[fr(1, 2) + ' + ' + fr(1, 3), M(fr(3, 6) + ' + ' + fr(2, 6) + ' = ' + fr(5, 6))], [fr(5, 6) + ' − ' + fr(1, 4), M(fr(10, 12) + ' − ' + fr(3, 12) + ' = ' + fr(7, 12))]], (r) => { const ds = [2, 3, 4, 5, 6, 8, 10, 12]; let b = ds[r(0, 7)], d = ds[r(0, 7)]; if (b === d) d = b === 12 ? 8 : b * 2 > 12 ? 3 : b * 2; const a = r(1, b - 1), c = r(1, d - 1), l = b * d / gcd(b, d), x = a * l / b, y = c * l / d, minus = r(0, 1) && x > y; return [M(fr(a, b) + (minus ? ' − ' : ' + ') + fr(c, d)), red(minus ? x - y : x + y, l)]; }),
    SK('percent', 'math', [1, 2], [6, 9], 'النسبة المئوية', 'يخلط بين النسبة والمقدار، أو ينسى القسمة على 100.', ['النسبة المئوية كسر مقامه 100.', 'لإيجاد ٪ من عدد: اضرب العدد في النسبة ثم اقسم على 100.', 'طريقة ذهنية: 10٪ تعني العُشر، ومنها 5٪ و20٪.'], ['خصم 25٪ على حقيبة سعرها 120 ريالًا.', 'ضريبة القيمة المضافة 15٪ على فاتورة 200 ريال.'], [['25٪ من 120', M('25 × 120 ÷ 100 = 30')], ['كم النسبة: 18 من 24؟', M(fr(18, 24) + ' = ' + fr(3, 4) + ' = 75%')]], (r) => { const p = [5, 10, 15, 20, 25, 40, 50, 75][r(0, 7)], n = r(2, 30) * 20; return [p + '٪ من ' + n, M(p * n / 100)]; }),
    SK('order', 'math', [1, 2], [6], 'ترتيب العمليات', 'ينفذ العمليات من اليمين أو اليسار دون مراعاة الأولوية.', ['الأقواس أولًا.', 'ثم الأسس.', 'ثم الضرب والقسمة من اليسار إلى اليمين.', 'ثم الجمع والطرح من اليسار إلى اليمين.'], ['ثمن 3 دفاتر بأربعة ريالات للدفتر وقلم بريالين: 3 × 4 + 2.'], [['5 + 3 × 4', 'الضرب أولًا: 5 + 12 = 17.'], ['(6 + 2) × 3 − 4', '8 × 3 − 4 = 20.']], (r) => { const a = r(2, 9), b = r(2, 9), c = r(2, 9), d = r(1, 9); return r(0, 1) ? [M(a + ' + ' + b + ' × ' + c + ' − ' + d), M(nm(a + b * c - d))] : [M('(' + a + ' + ' + b + ') × ' + c + ' − ' + d), M((a + b) * c - d)]; }),
    SK('mean', 'math', [1, 2], [6], 'المتوسط الحسابي والوسيط', 'ينسى ترتيب البيانات قبل إيجاد الوسيط.', ['المتوسط: مجموع القيم ÷ عددها.', 'الوسيط: القيمة الوسطى بعد الترتيب.'], ['متوسط درجاتك في خمسة اختبارات قصيرة.'], [['4 ، 9 ، 5', 'المتوسط 6، والوسيط 5.']], (r) => { const m = r(6, 20), a = r(1, 5), b = r(1, 5); const l = [m - a, m + b, m, m + a, m - b]; return ['أوجد المتوسط الحسابي: ' + l.join(' ، '), M(m)]; }),
    SK('intsign', 'math', [2], [], 'جمع الأعداد الصحيحة وطرحها', 'يخلط قواعد الإشارات في الجمع بقواعدها في الضرب.', ['إشارتان متشابهتان: اجمع وخذ الإشارة.', 'إشارتان مختلفتان: اطرح وخذ إشارة الأكبر في قيمته المطلقة.', 'الطرح هو جمع المعكوس: a − b = a + (−b).'], ['درجة الحرارة −3 ثم ارتفعت 8 درجات.', 'رصيد −20 ريالًا (دَين) ثم سُدّد 50.'], [['−7 + 4', 'مختلفتان: 7−4=3 وإشارة الأكبر سالبة: −3.'], ['5 − (−2)', '5 + 2 = 7.']], (r) => { const a = r(-15, 15) || -4, b = r(-15, 15) || 6; return r(0, 1) ? [M(nm(a) + ' + ' + sg(b)), M(nm(a + b))] : [M(nm(a) + ' − ' + sg(b)), M(nm(a - b))]; }),
    SK('lineq', 'math', [2, 3], [9], 'حل المعادلات الخطية', 'ينقل الحد إلى الطرف الآخر دون عكس العملية.', ['المعادلة ميزان: ما تفعله بطرف افعله بالآخر.', 'تخلّص أولًا من الحد الثابت ثم من معامل س.', 'تحقق بالتعويض.'], ['أجرة سيارة: 10 ريالات ثابتة و3 لكل كيلومتر، ودفعت 40.'], [['3س + 10 = 40', '3س = 30 ومنها س = 10.']], (r) => { const x = r(-9, 9) || 4, a = r(2, 9), b = r(-20, 20) || 7; return ['حل: ' + M(a + 'x' + pm(b) + ' = ' + nm(a * x + b)), M('x = ' + nm(x))]; }),
    SK('powers', 'math', [2, 3], [9], 'قوانين الأسس', 'يضرب الأسس عند ضرب القوى بدل جمعها.', ['عند الضرب والأساس واحد نجمع الأسس.', 'عند القسمة نطرح الأسس.', 'قوة القوة: نضرب الأسس.', 'أي عدد غير الصفر أُسّه صفر يساوي 1.'], ['تضاعف عدد الخلايا كل ساعة: بعد 5 ساعات 2⁵.'], [['2³ × 2⁴', '2⁷ = 128.'], ['(3²)³', '3⁶ = 729.']], (r) => { const m = r(3, 9), n = r(2, 6), k = r(0, 2); return k === 0 ? [M('x<sup>' + m + '</sup> · x<sup>' + n + '</sup>'), M('x<sup>' + (m + n) + '</sup>')] : k === 1 ? [M('x<sup>' + (m + n) + '</sup> ÷ x<sup>' + n + '</sup>'), M('x<sup>' + m + '</sup>')] : [M('(x<sup>' + m + '</sup>)<sup>' + n + '</sup>'), M('x<sup>' + (m * n) + '</sup>')]; }),
    SK('pythag', 'math', [2], [9], 'نظرية فيثاغورس', 'يطبقها على غير القائم، أو يجمع عند طلب أحد ضلعي القائمة.', ['في القائم: مربع الوتر = مجموع مربعي الضلعين.', 'لإيجاد أحد الضلعين نطرح من مربع الوتر.'], ['سلّم طوله 5 م قاعدته تبعد 3 م عن الجدار، ما الارتفاع؟'], [['ضلعان 3 و4', 'الوتر = √(9+16) = 5.']], (r) => { const t = [[3, 4, 5], [5, 12, 13], [8, 15, 17], [7, 24, 25]][r(0, 3)], k = r(1, 3), [a, b, c] = t.map(v => v * k); return r(0, 1) ? ['ضلعا القائمة ' + a + ' و' + b + '، أوجد الوتر.', M(c)] : ['الوتر ' + c + ' وأحد الضلعين ' + a + '، أوجد الآخر.', M(b)]; }),
    SK('prob', 'math', [2, 3], [9], 'الاحتمال البسيط', 'يقسم على عدد النواتج غير المطلوبة بدل جميع النواتج.', ['الاحتمال = عدد النواتج المطلوبة ÷ عدد النواتج كلها.', 'قيمته بين 0 و1.'], ['سحب كرة من كيس، أو رمي مكعب أرقام.'], [['ظهور عدد زوجي في مكعب', fr(3, 6) + ' = ' + fr(1, 2)]], (r) => { const a = r(2, 8), b = r(2, 8), c = r(1, 6); return ['كيس فيه ' + a + ' كرات حمراء و' + b + ' زرقاء و' + c + ' خضراء. ما احتمال سحب كرة حمراء؟', red(a, a + b + c)]; }),
    SK('factor', 'math', [2, 3], [], 'تحليل ثلاثية الحدود', 'يخطئ في إشارتي العاملين.', ['في x² + bx + c ابحث عن عددين مجموعهما b وحاصل ضربهما c.', 'إن كان c موجبًا فالعددان متشابها الإشارة، وإلا فمختلفان.'], ['أبعاد حديقة مستطيلة مساحتها x² + 5x + 6.'], [['x² + 5x + 6', '(x + 2)(x + 3)'], ['x² − x − 12', '(x − 4)(x + 3)']], (r) => { const a = r(-9, 9) || 2, b = r(-9, 9) || -3, s = a + b, p = a * b; return ['حلّل: ' + M('x²' + (s ? (s === 1 ? ' + x' : s === -1 ? ' − x' : pm(s) + 'x') : '') + pm(p)), M('(x' + pm(a) + ')(x' + pm(b) + ')')]; }),
    SK('quad', 'math', [3], [], 'حل المعادلة التربيعية', 'يأخذ جذرًا واحدًا، أو يخطئ في إشارة b.', ['ضع المعادلة على الصورة العامة وتساوي صفرًا.', 'حلّل إن أمكن، وإلا فالقانون العام: x = (−b ± √(b² − 4ac)) / 2a.', 'المميز يحدد عدد الحلول الحقيقية.'], ['زمن وصول كرة مقذوفة إلى الأرض.'], [['x² − 5x + 6 = 0', '(x−2)(x−3)=0 ومنها x = 2 أو 3.']], (r) => { const a = r(-8, 8) || 3, b = r(-8, 8) || -5, s = -(a + b), p = a * b; return ['حل: ' + M('x²' + (s ? (s === 1 ? ' + x' : s === -1 ? ' − x' : pm(s) + 'x') : '') + pm(p) + ' = 0'), M(a === b ? 'x = ' + nm(a) : 'x = ' + nm(a) + ' , x = ' + nm(b))]; }),
    SK('trig', 'math', [3], [], 'قيم النسب المثلثية للزوايا الخاصة وزاوية المرجع', 'يحفظ القيمة ويخطئ في إشارتها حسب الربع.', ['حدد الربع الذي تقع فيه الزاوية.', 'أوجد زاوية المرجع (بين ضلع الانتهاء ومحور السينات).', 'خذ القيمة من المثلث 30-60-90 أو 45-45-90 ثم ضع إشارة الربع.'], ['ارتفاع مقعد في العجلة الدوارة بعد دوران زاوية معينة.'], [['sin 150°', 'الربع الثاني، المرجع 30°، الجيب موجب: ' + fr(1, 2)], ['cos 225°', 'الربع الثالث، المرجع 45°، سالب: −' + fr('√2', 2)]], (r) => { const ref = [30, 45, 60][r(0, 2)], qd = r(1, 4), ang = [ref, 180 - ref, 180 + ref, 360 - ref][qd - 1], f = ['sin', 'cos', 'tan'][r(0, 2)]; const v = { sin: { 30: fr(1, 2), 45: fr('√2', 2), 60: fr('√3', 2) }, cos: { 30: fr('√3', 2), 45: fr('√2', 2), 60: fr(1, 2) }, tan: { 30: fr('√3', 3), 45: '1', 60: '√3' } }[f][ref]; const neg = (f === 'sin' && qd > 2) || (f === 'cos' && (qd === 2 || qd === 3)) || (f === 'tan' && (qd === 2 || qd === 4)); return [M(f + ' ' + ang + '°'), M((neg ? '−' : '') + v)]; }),
    SK('logs', 'math', [3], [], 'اللوغاريتمات وخصائصها', 'يظن أن لو(س + ص) = لو س + لو ص.', ['log_b(x) = y تعني b^y = x.', 'لوغاريتم الضرب مجموع، والقسمة طرح، والقوة تنزل معاملًا.', 'لا خاصية للوغاريتم المجموع.'], ['مقياس ريختر ومقياس الديسبل لوغاريتميان.'], [['log₂ 32', 'لأن 2⁵ = 32 فالقيمة 5.']], (r) => { const b = r(2, 5), y = r(2, 4); return [M('log<sub>' + b + '</sub> ' + Math.pow(b, y)), M(y)]; }),
    SK('derive', 'math', [3], [], 'اشتقاق كثيرات الحدود', 'ينسى إنقاص الأس أو يُبقي مشتقة الثابت.', ['مشتقة xⁿ هي n·xⁿ⁻¹.', 'مشتقة الثابت صفر.', 'اشتق كل حد على حدة.'], ['السرعة مشتقة الموقع بالنسبة للزمن.'], [['x³ + 4x − 7', '3x² + 4']], (r) => { const a = r(2, 9), n = r(2, 6), b = r(2, 9), c = r(1, 20); return ['اشتق: ' + M(a + 'x<sup>' + n + '</sup> + ' + b + 'x − ' + c), M(a * n + 'x' + (n - 1 > 1 ? '<sup>' + (n - 1) + '</sup>' : '') + ' + ' + b)]; }),
    SK('mubtada', 'arabic', [1, 2], [], 'المبتدأ والخبر', 'يظن أن كل اسم في أول الجملة مبتدأ وما بعده خبر.', ['المبتدأ اسم مرفوع نتحدث عنه.', 'الخبر ما يتم معنى الجملة مع المبتدأ، وهو مرفوع.', 'اسأل: عمّن نتحدث؟ (المبتدأ) وماذا قلنا عنه؟ (الخبر).'], ['لوحات المدرسة: «النظافةُ مسؤوليتُنا».'], [['العلمُ نورٌ', 'العلمُ: مبتدأ مرفوع، نورٌ: خبر مرفوع.']], [['حدّد الخبر: السماءُ صافيةٌ', 'صافيةٌ'], ['حدّد المبتدأ: الطالبُ مجتهدٌ', 'الطالبُ'], ['أكمل بخبر مناسب: الصدقُ ...', 'منجاةٌ (أو ما يناسب)'], ['اضبط آخر الكلمتين: البحر هادئ', 'البحرُ هادئٌ'], ['ثنِّ: المعلمُ مخلصٌ', 'المعلمانِ مخلصانِ'], ['اجمع: المهندسُ ماهرٌ', 'المهندسونَ ماهرونَ']]),
    SK('inna', 'arabic', [1, 2], [], 'إنّ وأخواتها', 'يرفع اسمها وينصب خبرها كأنها كان.', ['تدخل على المبتدأ والخبر فتنصب الأول ويسمى اسمها، وترفع الثاني ويسمى خبرها.', 'أخواتها: أنّ، كأنّ، لكنّ، ليت، لعلّ.'], ['«إنّ الوقتَ ثمينٌ».'], [['الجوُّ لطيفٌ ← إنّ', 'إنّ الجوَّ لطيفٌ.']], [['أدخل إنّ: العلمُ نافعٌ', 'إنّ العلمَ نافعٌ'], ['أدخل لعلّ: الفرجُ قريبٌ', 'لعلّ الفرجَ قريبٌ'], ['أدخل كأنّ: القمرُ مصباحٌ', 'كأنّ القمرَ مصباحٌ'], ['أدخل إنّ: المؤمنونَ متعاونونَ', 'إنّ المؤمنينَ متعاونونَ'], ['ما معنى ليت؟', 'التمني'], ['أدخل ليت: الشبابُ دائمٌ', 'ليت الشبابَ دائمٌ']]),
    SK('kana', 'arabic', [1, 2], [], 'كان وأخواتها', 'ينصب الاسم ويرفع الخبر.', ['ترفع المبتدأ ويسمى اسمها، وتنصب الخبر ويسمى خبرها.', 'من أخواتها: أصبح، أمسى، صار، ليس، ما زال.'], ['«أصبح الجوُّ معتدلًا».'], [['البابُ مفتوحٌ ← كان', 'كان البابُ مفتوحًا.']], [['أدخل كان: المطرُ غزيرٌ', 'كان المطرُ غزيرًا'], ['أدخل أصبح: الطريقُ آمنٌ', 'أصبح الطريقُ آمنًا'], ['أدخل ليس: الكسلُ محمودٌ', 'ليس الكسلُ محمودًا'], ['أدخل صار: العجينُ خبزٌ', 'صار العجينُ خبزًا'], ['أدخل ما زال: الحارسُ يقظٌ', 'ما زال الحارسُ يقظًا'], ['أدخل أمسى: العاملُ متعبٌ', 'أمسى العاملُ متعبًا']]),
    SK('taa', 'arabic', [1, 2], [], 'التاء المربوطة والتاء المفتوحة والهاء', 'لا يميز بينها عند الإملاء.', ['قف على الكلمة: إن نطقت هاءً وعند الوصل تاءً فهي مربوطة (ة).', 'إن بقيت تاءً في الوقف والوصل فهي مفتوحة (ت).', 'إن بقيت هاءً في الحالين فهي هاء (ه).'], ['لافتات الشوارع: «مكتبة»، «بيت»، «مياه».'], [['مدرسه / مدرسة', 'الصواب مدرسة لأنها تنطق تاء عند الوصل.']], [['أكمل: زهر..', 'زهرة'], ['أكمل: بن.. (مؤنث ابن)', 'بنت'], ['أكمل: وج..', 'وجه'], ['أكمل: صو..', 'صوت'], ['أكمل: حديق..', 'حديقة'], ['أكمل: الفتيا.. مجتهدا..', 'الفتيات مجتهدات']]),
    SK('main', 'reading', [1, 2], [3, 6, 9], 'تحديد الفكرة الرئيسة', 'يختار تفصيلًا جزئيًا على أنه الفكرة الرئيسة.', ['اقرأ العنوان والجملة الأولى والأخيرة.', 'اسأل: عمّ يتحدث النص كله؟', 'الفكرة الرئيسة تشمل التفاصيل ولا تكون واحدة منها.'], ['اختصار خبر في عنوان.'], [['النخلة نطعم من تمرها، ونستظل بها، ونصنع من سعفها السلال.', 'الفكرة: فوائد النخلة.']], [['«يحفظ الماء أجسامنا، ويسقي زرعنا، ونتنظف به». ما الفكرة الرئيسة؟', 'أهمية الماء'], ['«ينظم النوم المبكر الذاكرة، ويزيد النشاط، ويقوي المناعة». ما الفكرة؟', 'فوائد النوم المبكر'], ['«يجمع النحل الرحيق، ويبني الخلايا، ويدافع عن بيته متعاونًا». ما الفكرة؟', 'تعاون النحل'], ['«أعاد سعيد استعمال العلب، وفرز الورق، وقلل البلاستيك». ما الفكرة؟', 'حماية البيئة بالتدوير'], ['«تنقل الإبل المسافر، وتحتمل العطش، ويُشرب لبنها». اقترح عنوانًا.', 'منافع الإبل'], ['«قرأ فهد كل يوم صفحتين فزادت مفرداته وتحسن تعبيره». ما الفكرة؟', 'أثر القراءة اليومية']]),
    SK('infer', 'reading', [1, 2, 3], [3, 6, 9], 'الاستنتاج من النص', 'يبحث عن الإجابة منصوصًا عليها ولا يربط القرائن.', ['ضع خطًا تحت القرائن.', 'اربطها بما تعرف.', 'تأكد أن استنتاجك لا يخالف النص.'], ['نعرف حال الطقس من ملابس الناس.'], [['دخل ماجد يحمل مظلة مبللة.', 'نستنتج أن المطر ينزل.']], [['«أطفأت أمي الأنوار وقدمت الكعكة وعليها سبع شموع». ما المناسبة؟', 'يوم ميلاد طفل عمره سبع سنوات'], ['«ظل ينظر إلى ساعته ويمشي ذهابًا وإيابًا». ما شعوره؟', 'القلق أو الاستعجال'], ['«امتلأت المكتبة بالطلاب يحملون دفاتر المراجعة». متى هذا؟', 'قرب الاختبارات'], ['«لبس معطفه الثقيل وأوقد المدفأة». ما الفصل؟', 'الشتاء'], ['«صفق الجمهور ورُفع العلم وتسلم الكأس». ماذا حدث؟', 'فوز بمسابقة'], ['«ذبلت النباتات وتشققت الأرض». ما السبب المرجح؟', 'قلة الماء']]),
    SK('vocab', 'reading', [1, 2, 3], [3, 6, 9], 'معنى الكلمة من السياق', 'يتوقف عند الكلمة الجديدة ولا يستعين بما حولها.', ['اقرأ الجملة كاملة.', 'ابحث عن مرادف أو ضد أو مثال قريب.', 'عوّض بالمعنى المقترح وتأكد من استقامة الجملة.'], ['فهم تعليمات جهاز جديد.'], [['كان الطريق وعرًا، تعثر فيه المشاة.', 'وعرًا: صعبًا.']], [['«السماء صافية لا غيم يعكرها». ما معنى يعكرها؟', 'يكدرها'], ['«حاتم جواد لا يرد سائلًا». ما معنى جواد؟', 'كريم'], ['«أسرع الغيث فارتوت الأرض». ما الغيث؟', 'المطر'], ['«لا تتوان؛ أنجز عملك الآن». ما معنى تتوان؟', 'تتأخر وتتكاسل'], ['«بلغ القمة بعد جهد مضنٍ». ما معنى مضنٍ؟', 'متعب شديد'], ['«آثر صديقه على نفسه فأعطاه طعامه». ما معنى آثر؟', 'قدّم وفضّل']]),
    SK('matter', 'science', [1, 2], [6], 'حالات المادة وتحولاتها', 'يظن أن الغاز بلا كتلة، أو يخلط بين التبخر والتكاثف.', ['الصلب له شكل وحجم ثابتان، والسائل حجمه ثابت، والغاز لا ثبات لشكله ولا حجمه.', 'الانصهار والتجمد، والتبخر والتكاثف عمليات متعاكسة.'], ['قطرات على كأس ماء بارد.'], [['ما الذي يحدث للثلج في الشمس؟', 'ينصهر.']], [['تحول السائل إلى غاز يسمى', 'التبخر'], ['تحول البخار إلى ماء يسمى', 'التكاثف'], ['مادة تأخذ شكل الإناء وحجمها ثابت', 'السائل'], ['تحول الماء إلى جليد', 'التجمد'], ['هل للهواء كتلة؟', 'نعم'], ['ماذا يحدث لحركة الجسيمات عند التسخين؟', 'تزداد']]),
    SK('chain', 'science', [1, 2], [6], 'السلسلة الغذائية', 'يعكس اتجاه السهم.', ['السهم يشير إلى اتجاه انتقال الطاقة: من المأكول إلى الآكل.', 'تبدأ بمنتج (نبات) ثم مستهلكات ثم محللات.'], ['عشب ← أرنب ← ثعلب.'], [['عشب، صقر، أفعى، فأر', 'عشب ← فأر ← أفعى ← صقر.']], [['من المنتج: قمح، فأر، بومة؟', 'القمح'], ['رتّب: ضفدع، جرادة، عشب', 'عشب ← جرادة ← ضفدع'], ['ماذا تسمى آكلات النبات؟', 'مستهلكات أولية'], ['ما دور الفطريات؟', 'تحليل البقايا'], ['ما مصدر طاقة السلسلة؟', 'الشمس'], ['إن اختفت الأفاعي ماذا يحدث للفئران؟', 'يزداد عددها']]),
    SK('density', 'science', [2, 3], [9], 'الكثافة', 'يخلط بين الكتلة والكثافة.', ['الكثافة = الكتلة ÷ الحجم.', 'الجسم الأقل كثافة من السائل يطفو فيه.'], ['طفو الزيت فوق الماء.'], [['كتلة 20 جم وحجم 4 سم³', 'الكثافة 5 جم/سم³.']], (r) => { const v = r(2, 25), d = r(2, 12); return ['جسم كتلته ' + v * d + ' جم وحجمه ' + v + ' سم³. ما كثافته؟', d + ' جم/سم³']; }),
    SK('speed', 'science', [2, 3], [9], 'السرعة المتوسطة', 'يضرب المسافة في الزمن أو يهمل الوحدات.', ['السرعة = المسافة ÷ الزمن.', 'المسافة = السرعة × الزمن.', 'وحّد الوحدات أولًا.'], ['الزمن المتوقع لرحلة بين مدينتين.'], [['120 كم في ساعتين', '60 كم/ساعة.']], (r) => { const t = r(2, 8), v = r(4, 12) * 10; return r(0, 1) ? ['قطعت سيارة ' + v * t + ' كم في ' + t + ' ساعات. ما سرعتها المتوسطة؟', v + ' كم/ساعة'] : ['سيارة سرعتها ' + v + ' كم/ساعة سارت ' + t + ' ساعات. ما المسافة؟', v * t + ' كم']; }),
    SK('past', 'english', [1, 2, 3], [], 'Past Simple', 'يضيف ed للأفعال الشاذة، أو يبقي الماضي بعد did.', ['للأفعال المنتظمة نضيف ed، والشاذة تُحفظ.', 'في النفي والسؤال: did + المصدر.'], ['حكاية ما فعلته أمس.'], [['I (go) to school yesterday.', 'I went to school yesterday.']], [['She (visit) Taif last week.', 'visited'], ['They (not / play) yesterday.', "didn't play"], ['(you / see) the match?', 'Did you see'], ['He (buy) a new book.', 'bought'], ['We (eat) kabsa.', 'ate'], ['I (study) last night.', 'studied']]),
    SK('present', 'english', [1, 2, 3], [], 'Present Simple (he / she / it)', 'ينسى s مع المفرد الغائب.', ['مع he, she, it نضيف s أو es للفعل.', 'في النفي: does not + المصدر.'], ['وصف روتينك اليومي.'], [['Ali (play) football.', 'Ali plays football.']], [['Sara (watch) TV.', 'watches'], ['He (not / like) coffee.', "doesn't like"], ['My father (work) in a school.', 'works'], ['It (rain) in winter.', 'rains'], ['(she / speak) English?', 'Does she speak'], ['The bus (go) at 7.', 'goes']])
  ];
  const SUBJ = [['math', 'الرياضيات'], ['arabic', 'لغتي / اللغة العربية'], ['science', 'العلوم'], ['english', 'اللغة الإنجليزية'], ['reading', 'القراءة']];
  // تمارين بلا تكرار
  const exercises = (sk, n, seed) => {
    if (Array.isArray(sk.q)) return sk.q.slice(0, n);
    const r = rnd(seed), out = [], seen = new Set();
    for (let i = 0; out.length < n && i < n * 30; i++) { const x = sk.q(r); if (!seen.has(x[0])) { seen.add(x[0]); out.push(x); } }
    return out;
  };
  // ---------- v14: الخطط العلاجية وملف نافس ----------
  const skState = {};
  const subjKey = () => { const n = subjectName(); return /رياضيات/.test(n) ? 'math' : /لغتي|عربي|كفايات/.test(n) ? 'arabic' : /انجليزي|إنجليزي|English/i.test(n) ? 'english' : /علوم|فيزياء|كيمياء|أحياء/.test(n) ? 'science' : 'math'; };
  const skCfg = (kind) => {
    if (!skState[kind]) {
      const stage = stageName() === 'الثانوية' ? 3 : stageName() === 'الابتدائية' ? 1 : 2;
      skState[kind] = { s: subjKey(), st: stage, g: stage === 1 ? 6 : 9, plan: 'day', seed: 7, pick: new Set(safeParse(getState(K_PROF), {})['sk_' + kind] || []), show: false };
      if (kind === 'nafs' && !['math', 'science', 'reading'].includes(skState[kind].s)) skState[kind].s = 'reading';
    }
    return skState[kind];
  };
  const skList = (kind) => { const c = skCfg(kind); return BANK.filter(k => k.s === c.s && (kind === 'nafs' ? k.nafs.includes(c.g) : k.st.includes(c.st))); };
  const DAY_PLAN = ['تشخيص قبلي، ثم شرح المفهوم بمحسوسات أو رسم', 'أمثلة من الواقع، ومناقشة الخطأ الشائع', 'أمثلة محلولة، ثم تدريب موجّه مع المعلم', 'تدريب مستقل وتعليم الأقران', 'اختبار بعدي، وتغذية راجعة، وتحديد من يحتاج إعادة'];
  const WEEK_PLAN = ['تشخيص، وشرح المفهوم، وأمثلة من الواقع', 'أمثلة محلولة وتدريب موجّه', 'تدريب مستقل وتعليم الأقران وألعاب تعليمية', 'اختبار بعدي، ومقارنة بالقبلي، وخطة للمتعثرين'];
  function skDoc(kind) {
    const c = skCfg(kind), chosen = BANK.filter(k => c.pick.has(k.id) && skList(kind).includes(k));
    const custom = String(prof()['skx_' + kind] || '').split('\n').map(s => s.trim()).filter(Boolean);
    const h = (t) => '<h3 style="margin:12px 0 4px;font-size:14px;">' + t + '</h3>';
    const ul = (a) => '<ul style="margin:4px 0;padding-inline-start:20px;line-height:2;">' + a.map(x => '<li>' + x + '</li>').join('') + '</ul>';
    const qs = (l) => '<ol style="margin:4px 0;padding-inline-start:22px;line-height:2.8;">' + l.map(x => '<li>' + x[0] + ' <span style="color:#94a3b8;">..................</span></li>').join('') + '</ol>';
    const plan = () => { const l = c.plan === 'day' ? DAY_PLAN : WEEK_PLAN; return tblRaw([c.plan === 'day' ? 'الحصة' : 'الأسبوع', 'الإجراء', 'تم'], l.map((x, i) => [String(i + 1), x, '☐'])); };
    const keys = [];
    const body = chosen.map((k, i) => {
      const n = Array.isArray(k.q) ? 6 : 16, all = exercises(k, n, c.seed * 97 + i + 1);
      const cut = Array.isArray(k.q) ? [2, 2, 2] : [4, 8, 4], pre = all.slice(0, cut[0]), train = all.slice(cut[0], cut[0] + cut[1]), post = all.slice(cut[0] + cut[1]);
      keys.push([k.n, pre, train, post]);
      return '<section style="margin-bottom:18px;"><h2>' + (i + 1) + '. ' + k.n + '</h2>' +
        '<div class="box"><b>الخطأ الشائع:</b> ' + k.why + '</div>' + h('الشرح') + ul(k.x) + h(kind === 'nafs' ? 'مواقف من الواقع' : 'من الواقع') + ul(k.real) +
        h('أمثلة محلولة') + tblRaw(['المثال', 'الحل'], k.ex) + h('اختبار قبلي') + qs(pre) + h('تدريب') + qs(train) + h('اختبار بعدي') + qs(post) +
        (kind === 'nafs' ? h('تحدٍّ') + '<div class="box">في مجموعات: اكتبوا سؤالًا من حياتكم على مهارة «' + k.n + '» مع حلّه، ثم تبادلوه مع مجموعة أخرى.</div>' : '') +
        h(c.plan === 'day' ? 'خطة يومية (5 حصص)' : 'خطة أسبوعية (4 أسابيع)') + plan() + '</section>';
    }).join('');
    const mine = custom.map(n => '<section><h2>' + escHtml(n) + '</h2><div class="box" style="min-height:70px;">الخطأ الشائع والأمثلة:</div>' + plan() + '</section>').join('');
    const answers = keys.length ? '<section style="break-before:page;"><h2>مفتاح الإجابة (للمعلم)</h2>' + keys.map(k => h(k[0]) + [['قبلي', k[1]], ['تدريب', k[2]], ['بعدي', k[3]]].map(p => '<div style="line-height:2.4;"><b>' + p[0] + ':</b> ' + p[1].map((x, j) => (j + 1) + ') ' + x[1]).join(' &nbsp; ') + '</div>').join('')).join('') + '</section>' : '';
    return chosen.length || custom.length ? body + mine + answers : '';
  }
  const tblRaw = (head, rows) => '<table style="width:100%;border-collapse:collapse;font-size:12.5px;"><tr>' + head.map(x => '<th style="border:1px solid #94a3b8;padding:4px 6px;text-align:right;">' + x + '</th>').join('') + '</tr>' + rows.map(r => '<tr>' + r.map(x => '<td style="border:1px solid #94a3b8;padding:4px 6px;">' + x + '</td>').join('') + '</tr>').join('') + '</table>';
  function renderSkills(body, kind) {
    if (typing(body)) return;
    const s = ui(), c = skCfg(kind), list = skList(kind);
    const sel = (k, opts, v) => '<select data-v="sk-' + k + '" data-kind="' + kind + '" style="' + s.inp + '">' + opts.map(o => '<option value="' + o[0] + '"' + (String(o[0]) === String(v) ? ' selected' : '') + '>' + o[1] + '</option>').join('') + '</select>';
    const doc = c.show ? skDoc(kind) : '';
    const n = list.filter(k => c.pick.has(k.id)).length;
    body.innerHTML = '<div style="max-width:860px;margin:0 auto;">' + back(s, PLANS[kind][0]) +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px;">' +
        sel('s', kind === 'nafs' ? SUBJ.filter(x => ['math', 'science', 'reading'].includes(x[0])) : SUBJ, c.s) +
        (kind === 'nafs' ? sel('g', [[3, 'الثالث الابتدائي'], [6, 'السادس الابتدائي'], [9, 'الثالث المتوسط']], c.g) : sel('st', [[1, 'الابتدائية'], [2, 'المتوسطة'], [3, 'الثانوية']], c.st)) +
        sel('plan', [['day', 'خطة يومية'], ['week', 'خطة أسبوعية']], c.plan) + '</div>' +
      '<div style="font-size:12px;color:' + s.p.muted + ';margin-bottom:6px;">مهارات يكثر فيها الخطأ (مقترحة). اختر ما يحتاجه طلابك:</div>' +
      '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:8px;">' + (list.map(k => '<label style="' + s.card + 'display:flex;gap:8px;cursor:pointer;margin:0;' + (c.pick.has(k.id) ? 'border-color:' + s.p.brand + ';' : '') + '"><input type="checkbox" data-v="sk-pick" data-kind="' + kind + '" value="' + k.id + '"' + (c.pick.has(k.id) ? ' checked' : '') + '><span><b style="font-size:13px;">' + k.n + '</b><br><span style="font-size:11px;color:' + s.p.muted + ';">' + k.why + '</span></span></label>').join('') || '<div style="font-size:12.5px;">لا توجد مهارات جاهزة لهذا الاختيار. أضف مهارتك أدناه.</div>') + '</div>' +
      '<details style="' + s.card + 'margin-top:8px;"><summary style="cursor:pointer;font-weight:800;font-size:13px;">مهارة غير موجودة؟</summary><textarea data-d="prof" data-k="skx_' + kind + '" rows="2" placeholder="اسم مهارة في كل سطر" style="' + s.inp + 'width:100%;box-sizing:border-box;margin-top:8px;">' + escHtml(prof()['skx_' + kind] || '') + '</textarea>' +
        '<button type="button" data-v="sk-prompt" data-kind="' + kind + '" style="' + s.btn + '">نسخ طلب جاهز لمساعد ذكي (مثل Copilot)</button></details>' +
      actbar(s, '<button type="button" data-v="sk-show" data-kind="' + kind + '" style="' + s.main + '">عرض الملف (' + n + ')</button><button type="button" data-v="sk-new" data-kind="' + kind + '" style="' + s.btn + '">تمارين جديدة</button><button type="button" data-v="sk-print" data-kind="' + kind + '" style="' + s.btn + '">تحميل PDF</button>') +
      (c.show ? '<div data-sk-doc style="background:#fff;color:#111827;border:1px solid #cbd5e1;border-radius:12px;padding:14px;margin-top:10px;">' + (doc || 'اختر مهارة أولًا.') + '</div>' : '') +
      block(s, 'جدول المتابعة (اختياري)', '<div style="font-size:12px;margin-bottom:6px;">كل سطر: المهارة | الإجراء | المدة | قياس الأثر</div><textarea data-d="prof" data-k="plan_' + kind + '" rows="5" style="' + s.inp + 'width:100%;box-sizing:border-box;line-height:1.9;">' + escHtml(prof()['plan_' + kind] === undefined ? PLANS[kind][1] : prof()['plan_' + kind]) + '</textarea>' + planTable(kind)) + '</div>';
  }
  function skAct(el) {
    const v = el.dataset.v, kind = el.dataset.kind, c = skCfg(kind), body = document.getElementById('td-body-pane');
    const save = () => { const p = prof(); p['sk_' + kind] = Array.from(c.pick); setState(K_PROF, JSON.stringify(p)); };
    if (v === 'sk-s') c.s = el.value;
    else if (v === 'sk-st') c.st = Number(el.value);
    else if (v === 'sk-g') c.g = Number(el.value);
    else if (v === 'sk-plan') c.plan = el.value;
    else if (v === 'sk-pick') { el.checked ? c.pick.add(el.value) : c.pick.delete(el.value); save(); }
    else if (v === 'sk-show') c.show = true;
    else if (v === 'sk-new') { c.seed++; c.show = true; }
    else if (v === 'sk-print') { const d = skDoc(kind); if (!d) return showToast('اختر مهارة أولًا', 'warn'); return printDoc(PLANS[kind][0], d); }
    else if (v === 'sk-prompt') {
      const names = String(prof()['skx_' + kind] || '').split('\n').map(x => x.trim()).filter(Boolean).concat(BANK.filter(k => c.pick.has(k.id)).map(k => k.n));
      const t = 'أنا معلم ' + (SUBJ.find(x => x[0] === c.s) || [0, ''])[1] + '. أعدّ ' + (kind === 'nafs' ? 'أنشطة إثرائية لاختبارات نافس' : 'خطة علاجية') + ' لمهارة: ' + (names.join('، ') || '...') + '. اذكر الخطأ الشائع، وشرحًا مبسطًا، وأمثلة من الواقع، وأمثلة محلولة، واختبارًا قبليًا، وتدريبًا، واختبارًا بعديًا، ومفتاح الإجابة.';
      return navigator.clipboard.writeText(t).then(() => showToast('نُسخ الطلب، ألصقه في المساعد الذكي', 'success'), () => window.prompt('انسخ الطلب:', t));
    }
    if (document.activeElement) document.activeElement.blur();
    renderSkills(body, kind);
    if (v === 'sk-show' || v === 'sk-new') { const d = body.querySelector('[data-sk-doc]'); if (d) d.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  }

  // ---------- v14: سجل الطلاب والحضور (محفوظ في هذا الجهاز) ----------
  const K_REG = 'td_v5_register';
  const REG_KINDS = [['att', 'الحضور والغياب', ['✓', '✗']], ['part', 'المشاركة', ['★', '★★', '★★★']], ['hw', 'الواجبات', ['✓', '✗']], ['beh', 'السلوك', ['+', '−']], ['grade', 'الدرجات', null]];
  const reg = { cls: '', kind: 'att', view: 'week', off: 0 };
  const regData = () => safeParse(getState(K_REG), {});
  const iso = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const sunday = (off) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - d.getDay() + off * 7); return d; };
  const regClasses = () => { const roster = safeParse(getState(K_ROSTER), {}), imported = safeParse(getState('td_v5_classes'), {}); const own = Object.keys(imported); return (own.length ? own.concat(Object.keys(roster)) : Object.keys(roster).concat(liveSlots.map(secKey))).filter((v, i, a) => v && a.indexOf(v) === i); };
  function regColumns(cls, classes) {
    const days = [];
    if (reg.view === 'day') { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + reg.off); days.push(d); }
    else for (let w = reg.view === 'month' ? -3 : 0; w <= 0; w++) { const s = sunday(reg.off * (reg.view === 'month' ? 4 : 1) + w); for (let i = 0; i < 5; i++) { const d = new Date(s); d.setDate(s.getDate() + i); days.push(d); } }
    const slots = liveSlots.filter(s => classFor(classes, s) === cls);
    const saved = (regData()[cls] || {})[reg.kind] || {};
    return days.reduce((out, d) => {
      const name = DAY_NAMES[d.getDay()] || '';
      const periods = slots.filter(s => String(s.dayName).replace(/[أإ]/g, 'ا') === name.replace(/[أإ]/g, 'ا')).map(s => String(s.periodNum || s.periodOrder));
      const keys = Array.from(new Set(periods.map(p => iso(d) + '#' + p).concat(Object.keys(saved).filter(k => k.startsWith(iso(d) + '#')))));
      // بلا حصص في الجدول لهذا الفصل: عمود لكل يوم
      if (!keys.length && (!slots.length || reg.view === 'day')) keys.push(iso(d) + '#');
      return out.concat(keys.sort().map(k => ({ k, d, name, p: k.split('#')[1] })));
    }, []);
  }
  function absences(cls, student) {
    const att = (regData()[cls] || {}).att || {}, week = iso(sunday(0)), today = iso(new Date()), month = hijri(new Date(), { month: 'numeric', year: 'numeric' });
    const out = { today: 0, week: 0, month: 0, all: 0 };
    Object.entries(att).forEach(([k, v]) => {
      if (v[student] !== '✗') return;
      const day = k.split('#')[0], d = new Date(day + 'T12:00:00'), h = hijri(d, { month: 'numeric', year: 'numeric' });
      out.all++; if (day === today) out.today++; if (iso(new Date(d.getFullYear(), d.getMonth(), d.getDate() - d.getDay())) === week) out.week++; if (h.month === month.month && h.year === month.year) out.month++;
    });
    return out;
  }
  function regTable(cls, classes, print) {
    const names = safeParse(getState(K_ROSTER), {})[cls] || [], cols = regColumns(cls, classes), data = (regData()[cls] || {})[reg.kind] || {}, att = reg.kind === 'att';
    const line = print ? '#475569' : '#cbd5e1', td = 'border:1px solid ' + line + ';padding:2px 4px;text-align:center;font-size:12px;';
    const head = cols.map(c => { const h = hijri(c.d, { day: 'numeric', month: 'numeric' }); return '<th style="' + td + 'min-width:34px;">' + c.name + '<br><span style="font-weight:400;font-size:10px;">' + h.day + '/' + h.month + (c.p ? ' · ح' + c.p : '') + '</span></th>'; }).join('');
    const sums = att ? ['غياب اليوم', 'الأسبوع', 'الشهر', 'الكل'] : reg.kind === 'grade' ? ['المجموع'] : ['العدد'];
    const rows = names.map((n, i) => {
      const a = att ? absences(cls, n) : null;
      const vals = cols.map(c => (data[c.k] || {})[n] || '');
      const total = att ? [a.today, a.week, a.month, a.all] : reg.kind === 'grade' ? [vals.reduce((s, v) => s + (Number(v) || 0), 0)] : [vals.filter(Boolean).length];
      const cells = cols.map((c, j) => { const v = vals[j], color = v === '✗' || v === '−' ? '#d92d20' : v === 'م' ? '#b45309' : '#15803d';
        if (print) return '<td style="' + td + 'color:' + color + ';font-weight:800;">' + escHtml(v) + '</td>';
        return reg.kind === 'grade' ? '<td style="' + td + '"><input data-v="rg-grade" data-k="' + c.k + '" data-i="' + i + '" value="' + escHtml(v) + '" inputmode="decimal" style="width:38px;border:0;text-align:center;font-family:inherit;background:transparent;color:inherit;"></td>'
          : '<td style="' + td + 'padding:0;"><button type="button" data-v="rg-cell" data-k="' + c.k + '" data-i="' + i + '" style="width:100%;min-width:34px;height:30px;border:0;cursor:pointer;background:' + (v === '✗' ? '#fee2e2' : 'transparent') + ';color:' + color + ';font-weight:800;font-size:14px;">' + escHtml(v) + '</button></td>'; }).join('');
      const many = att && a.month >= 4;
      return '<tr' + (many ? ' style="background:#fff1f2;"' : '') + '><td style="' + td + '">' + (i + 1) + '</td><td style="' + td + 'text-align:right;white-space:nowrap;font-weight:700;' + (many ? 'color:#b91c1c;' : '') + '">' + escHtml(n) + '</td>' + cells + total.map(t => '<td style="' + td + 'font-weight:800;">' + t + '</td>').join('') + '</tr>';
    }).join('');
    return '<table style="border-collapse:collapse;width:100%;"><tr><th style="' + td + '">م</th><th style="' + td + '">الطالب</th>' + head + sums.map(x => '<th style="' + td + '">' + x + '</th>').join('') + '</tr>' + rows + '</table>';
  }
  function openRegister() {
    let d = document.getElementById('td-reg');
    if (!d) {
      d = document.createElement('div'); d.id = 'td-reg'; d.dir = 'rtl';
      d.style.cssText = 'position:fixed;inset:0;z-index:2147483646;background:rgba(15,23,42,.55);display:flex;align-items:center;justify-content:center;padding:8px;font-family:Tajawal,Segoe UI,sans-serif;';
      mountOverlay(d);
      d.addEventListener('click', regClick);
      d.addEventListener('change', (e) => {
        const t = e.target;
        if (t.dataset.v === 'rg-cls') { reg.cls = t.value; return openRegister(); }
        if (t.dataset.v === 'rg-grade') regSet(t.dataset.k, Number(t.dataset.i), t.value.trim(), true);
      });
    }
    const p = palette(), classes = regClasses();
    if (!classes.includes(reg.cls)) reg.cls = classes[0] || '';
    const names = safeParse(getState(K_ROSTER), {})[reg.cls] || [];
    const b = (v, t, on, extra) => '<button type="button" data-v="' + v + '" ' + (extra || '') + ' style="border:1px solid ' + p.brand + ';background:' + (on ? p.brand : p.surface) + ';color:' + (on ? '#fff' : p.brandDark) + ';border-radius:8px;padding:6px 10px;font-weight:700;font-size:12px;cursor:pointer;font-family:inherit;">' + t + '</button>';
    d.innerHTML = '<div style="background:' + p.surface + ';color:' + p.text + ';border-radius:14px;width:100%;max-width:1200px;height:96dvh;display:flex;flex-direction:column;">' +
      '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;padding:10px 12px;border-bottom:1px solid ' + p.borderSoft + ';"><b style="color:' + p.brandDark + ';margin-inline-end:auto;">سجل الطلاب والحضور</b>' +
        '<select data-v="rg-cls" style="padding:6px;border-radius:8px;font-family:inherit;font-weight:700;">' + classes.map(c => '<option' + (c === reg.cls ? ' selected' : '') + '>' + escHtml(c) + '</option>').join('') + '</select>' +
        b('rg-close', '✕ إغلاق') + '</div>' +
      '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;padding:8px 12px;">' + REG_KINDS.map(k => b('rg-kind', k[1], reg.kind === k[0], 'data-x="' + k[0] + '"')).join('') + '<span style="width:10px;"></span>' +
        [['day', 'يومي'], ['week', 'أسبوعي'], ['month', 'شهري']].map(v => b('rg-view', v[1], reg.view === v[0], 'data-x="' + v[0] + '"')).join('') + b('rg-nav', '→ السابق', false, 'data-x="-1"') + b('rg-nav', 'التالي ←', false, 'data-x="1"') + '</div>' +
      '<div style="font-size:11.5px;color:' + p.muted + ';padding:0 12px 6px;">' + (reg.kind === 'att' ? 'اضغط الخانة: ✓ حاضر، ✗ غائب. من غاب 4 مرات فأكثر هذا الشهر يظهر بالأحمر.' : reg.kind === 'grade' ? 'اكتب الدرجة في الخانة.' : 'اضغط الخانة للتبديل.') + ' السجل خاص بك في هذا الجهاز ولا يُرسل إلى مدرستي.</div>' +
      '<div data-scroll style="overflow:auto;flex:1;padding:0 12px;">' + (names.length ? regTable(reg.cls, classes) : '<div style="text-align:center;padding:26px;font-size:13px;">لا توجد أسماء لهذا الفصل بعد.<br><br>' + b('rg-import', '⤓ استيراد الأسماء من مدرستي', true) + '<br><br><textarea data-names rows="6" placeholder="أو الصق الأسماء، اسم في كل سطر" style="width:100%;max-width:420px;font-family:inherit;border:1px solid ' + p.border + ';border-radius:8px;padding:8px;"></textarea><br>' + b('rg-save', 'حفظ الأسماء') + '</div>') + '</div>' +
      '<div style="display:flex;gap:6px;flex-wrap:wrap;padding:10px 12px;border-top:1px solid ' + p.borderSoft + ';">' + b('rg-print', 'طباعة / PDF', true) + b('rg-csv', 'Excel') + b('rg-import', '⤓ تحديث الأسماء') + '<span style="margin-inline-end:auto;"></span>' + b('rg-att', 'تقارير الحضور المرصود') + b('rg-platform', 'سجلات مدرستي') + b('rg-book', 'دفتر الدرجات في مدرستي') + '</div></div>';
  }
  function regSet(key, i, val, quiet) {
    const names = safeParse(getState(K_ROSTER), {})[reg.cls] || [], n = names[i]; if (!n) return;
    const all = regData(), c = all[reg.cls] = all[reg.cls] || {}, k = c[reg.kind] = c[reg.kind] || {}, cell = k[key] = k[key] || {};
    if (val) cell[n] = val; else delete cell[n];
    if (!Object.keys(cell).length) delete k[key];
    setState(K_REG, JSON.stringify(all));
    const sc = document.querySelector('#td-reg [data-scroll]'), at = sc && [sc.scrollTop, sc.scrollLeft];
    openRegister();
    if (at) { const s2 = document.querySelector('#td-reg [data-scroll]'); s2.scrollTop = at[0]; s2.scrollLeft = at[1]; }
  }
  async function regClick(e) {
    const d = document.getElementById('td-reg'), el = e.target.closest('button[data-v]');
    if (e.target === d) return d.remove();
    if (!el) return;
    const v = el.dataset.v, x = el.dataset.x;
    if (v === 'rg-close') return d.remove();
    if (v === 'rg-kind') reg.kind = x;
    else if (v === 'rg-view') { reg.view = x; reg.off = 0; }
    else if (v === 'rg-nav') reg.off += Number(x);
    else if (v === 'rg-cell') {
      const marks = REG_KINDS.find(k => k[0] === reg.kind)[2], n = (safeParse(getState(K_ROSTER), {})[reg.cls] || [])[Number(el.dataset.i)];
      const cur = ((((regData()[reg.cls] || {})[reg.kind] || {})[el.dataset.k]) || {})[n] || '';
      return regSet(el.dataset.k, Number(el.dataset.i), marks[marks.indexOf(cur) + 1] || '');
    }
    else if (v === 'rg-save') { const list = d.querySelector('[data-names]').value.split('\n').map(s => s.trim()).filter(Boolean); const roster = safeParse(getState(K_ROSTER), {}); roster[reg.cls || 'فصلي'] = list; reg.cls = reg.cls || 'فصلي'; setState(K_ROSTER, JSON.stringify(roster)); }
    else if (v === 'rg-import') { showToast('أقرأ طلابك من مدرستي…'); const r = await importStudents(); showToast(Object.keys(r.byClass).length ? 'تم استيراد الأسماء' : (r.why || 'افتح «قائمة الطلاب» مرة واحدة'), Object.keys(r.byClass).length ? 'success' : 'warn'); }
    else if (v === 'rg-att') { d.remove(); return attReports(); }
    else if (v === 'rg-platform') { d.remove(); return studentReports(); }
    else if (v === 'rg-book') { location.href = '/Gradebook'; return; }
    else {
      const title = 'سجل ' + REG_KINDS.find(k => k[0] === reg.kind)[1] + ' - ' + reg.cls.replace(' / ', ' ');
      const classes = regClasses();
      if (v === 'rg-print') return printDoc(title, regTable(reg.cls, classes, true), { landscape: reg.view !== 'day' });
      const t = document.createElement('div'); t.innerHTML = regTable(reg.cls, classes, true);
      const cell = (s) => '"' + String(s).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""') + '"';
      const csv = Array.from(t.querySelectorAll('tr')).map(tr => Array.from(tr.children).map(c => cell(c.innerHTML.replace(/<br>/g, ' ').replace(/<[^>]+>/g, ''))).join(',')).join('\r\n');
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' })); a.download = title + '.csv'; document.body.appendChild(a); a.click(); a.remove();
      return;
    }
    if (document.getElementById('td-reg')) openRegister();
  }
  document.addEventListener('change', (e) => { const el = e.target.closest && e.target.closest('#td-app [data-v^="sk-"]'); if (el) skAct(el); });
  document.addEventListener('click', (e) => { const el = e.target.closest && e.target.closest('#td-app button[data-v^="sk-"]'); if (el) skAct(el); });

  const hubName = () => isGirls() ? 'خدمات المعلمة' : 'خدمات المعلم';
  // ---------- خدمات المعلم ----------
  const SERVICES = [
    ['dist', '🗓️', 'توزيع المنهج', '#dbeafe'], ['port', '🏅', 'ملف الإنجاز', '#fef3c7'], ['exam', '📝', 'الاختبارات', '#fce7f3'],
    ['sheet', '📄', 'أوراق العمل', '#fef9c3'], ['perf', '⭐', 'الأداء الوظيفي', '#fee2e2'],
    ['remedial', '🩺', 'الخطط العلاجية', '#dcfce7'], ['nafs', '🎯', 'ملف نافس', '#e0e7ff'], ['reg', '✅', 'سجلات الطلاب والحضور', '#ccfbf1'], ['board', '✏️', 'السبورة الذكية', '#e0f2fe']
  ];
  function renderHub(body) {
    body.innerHTML = '<div style="max-width:860px;margin:0 auto;display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:12px;">' +
      SERVICES.map(x => '<button data-d="go" data-to="' + x[0] + '" type="button" style="aspect-ratio:1;border:0;border-radius:18px;background:' + x[3] + ';color:#0f2f38;cursor:pointer;font-family:inherit;font-size:14px;font-weight:800;"><div style="font-size:38px;margin-bottom:6px;">' + x[1] + '</div>' + x[2] + '</button>').join('') + '</div>';
  }
  function goService(to) {
    if (to === 'reg') return openRegister();
    if (to === 'board') return openBoard();
    if (to === 'sheet' || (to === 'exam' && examType() === 'ورقة عمل')) { const v = prof(); v.ex_type = to === 'sheet' ? 'ورقة عمل' : 'اختبار فتري'; setState(K_PROF, JSON.stringify(v)); to = 'exam'; }
    activeTab = to; setState(K_TAB, to); redraw();
  }

  const redraw = () => { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); renderDashboard(); };
  document.addEventListener('input', (e) => {
    const el = e.target.closest && e.target.closest('#td-app [data-d]'); if (!el) return;
    if (el.dataset.d === 'qb-n') bank.n[el.dataset.t] = el.value;
    if (el.dataset.d === 'who') { const w = rawWho(); w[el.dataset.f] = el.value; setState(K_WHO, JSON.stringify(w)); }
    if (el.dataset.d === 'prof') { const v = prof(); v[el.dataset.k] = el.value; setState(K_PROF, JSON.stringify(v)); }
    if (el.dataset.d === 'refl') { const r = safeParse(getState(K_REFL), {}); r[el.dataset.u] = el.value; setState(K_REFL, JSON.stringify(r)); }
  });
  document.addEventListener('change', (e) => {
    const el = e.target.closest && e.target.closest('#td-app [data-d]'); if (!el) return;
    const act = el.dataset.d;
    if (act === 'who' || act === 'refl') return;
    if (act === 'qb-check') { el.checked ? bank.sel.add(Number(el.dataset.id)) : bank.sel.delete(Number(el.dataset.id)); const c = document.getElementById('td-qb-count'); if (c) c.textContent = bank.sel.size; return; }
    if (act === 'qb-n') { bank.n[el.dataset.t] = el.value; return; }
    if (act === 'qb-m') { (bank.m = bank.m || {})[el.dataset.t] = el.value; return; }
    if (act === 'qb-type') { bank.type = el.value; return redraw(); }
    if (act === 'qb-mark') { const list = picked(), q = list[Number(el.dataset.i)]; q.mark = Math.min(maxMark(q.type), Math.max(0, Number(el.value) || 0)); el.value = q.mark || ''; savePicked(list); return; }
    if (act === 'prof') { if (el.tagName === 'SELECT') { const v = prof(); v[el.dataset.k] = el.value; if (el.dataset.k === 'ex_type') { v.ex_scope = ''; lessonsOpen = true; } setState(K_PROF, JSON.stringify(v)); redraw(); if (el.dataset.k === 'ex_scope' && el.value) searchBank(); } return; }
    if (act === 'color') { const k = el.dataset.kind, t = theme(k); setLook('t_' + k, { c1: t.c1, c2: t.c2, [el.dataset.c]: el.value }); return redraw(); }
    if (act === 'font') { setState('td_v5_font', el.value); screenFont(); return redraw(); }
    if (act === 'perRow') { setState('td_v5_perrow', el.value); return redraw(); }
    if (act === 'ev-add') {
      const file = el.files && el.files[0]; if (!file) return;
      const lesson = (document.getElementById('td-ev-lesson') || {}).value || 'شاهد', elem = (document.getElementById('td-ev-el') || {}).value || '';
      shrink(file).then(img => evStore('readwrite', st => st.put({ id: String(Date.now()), owner: getState(K_OWNER) || '', lesson, el: elem, img }))).then(loadEv).then(redraw).catch(() => showToast('تعذّر حفظ الصورة', 'error'));
      return;
    }
    if (act === 'pick') { distPick = el.value; return redraw(); }
    const all = getDists(), dist = all[distPick]; if (!dist) return;
    if (act === 'semester') { dist.semester = Number(el.value); dist.approved = false; dist.start = {}; dist.done = {}; }
    else if (act === 'split') { dist.split = Math.min(dist.units.length, Math.max(1, Number(el.value) || 1)); dist.approved = false; }
    else if (act === 'mode') { dist.mode = Number(el.value); dist.fix = {}; dist.extra = {}; }
    else if (act === 'perWeek') dist.perWeek = Math.max(1, Number(el.value) || 1);
    else if (act === 'from' || act === 'to' || act === 'off') dist.terms[dist.semester][act] = el.value;
    else if (act === 'start') { const sk = el.dataset.sec; if (el.value === 'none') delete dist.start[sk]; else dist.start[sk] = el.value; dist.done[sk] = []; }
    saveDists(all); redraw();
  });
  document.addEventListener('click', (e) => {
    const el = e.target.closest && e.target.closest('#td-app button[data-d]'); if (!el) return;
    const act = el.dataset.d;
    if (act.startsWith('qb-')) return bankClick(el);
    if (act === 'go') return goService(el.dataset.to);
    if (act === 'sync') return autoSync(true);
    if (act === 'ex-print') return examPrint(!!el.dataset.key);
    if (act === 'ex-view') return previewExam();
    if (act === 'model') { setLook('m_' + el.dataset.key, el.dataset.m); return redraw(); }
    if (act === 'theme') { setLook('t_' + el.dataset.kind, Number(el.dataset.i)); return redraw(); }
    if (act === 'perf-print') return printPerf();
    if (act === 'plan-print') return printDoc(PLANS[el.dataset.k][0], planTable(el.dataset.k));
    if (act === 'ev-del') { evStore('readwrite', st => st.delete(el.dataset.id)).then(loadEv).then(redraw); return; }
    if (act === 'port-print') return printPort();
    const all = getDists(), dist = all[distPick]; if (!dist) return;
    if (act === 'print') return printPlan(dist);
    if (act === 'more' || act === 'less') {
      const it = planOf(dist).items.find(i => String(i.id) === el.dataset.id);
      if (act === 'less' && it && it.n <= 1) return;
      (dist.fix = dist.fix || {})[el.dataset.id] = it.n + (act === 'more' ? 1 : -1);
      delete dist.extra[el.dataset.id];
    } else if (act === 'up') {
      const i = dist.units.findIndex(u => u.title === el.dataset.u); if (i > 0) dist.units.splice(i - 1, 2, dist.units[i], dist.units[i - 1]);
    } else if (act === 'approve') {
      const missing = sectionsOf(dist).filter(sk => dist.start[sk] === undefined);
      if (!dist.approved && missing.length) return showToast('حدّد أولاً أين وصلت في: ' + missing.join('، '), 'warn');
      dist.approved = !dist.approved;
      showToast(dist.approved ? 'اعتُمد التوزيع، وسيسير التحضير عليه' : 'أُلغي الاعتماد', 'success');
    }
    saveDists(all); redraw();
  });

  // ---------- تذكير الحضور عند الدقيقة 5 و40 و55 (القرار والإرسال للمعلم) ----------
  const reminded = new Set();
  setInterval(() => {
    if (!alertsOn() || getAtt() || getState(K_PREP_BUSY) === '1' || getQueue().length || document.getElementById('td-remind')) return;
    const today = dateKey(formatHijriDate(new Date())), now = Date.now();
    const sent = safeParse(getState('td_v5_att_sent'), {});
    const log = attLog();
    let stage = 0;
    const slot = liveSlots.find(x => {
      if (!realTimes()[x.periodOrder] || attDone(x) || x.attendanceDone || sent[currentWeekKey() + '|' + x.id] || log[currentWeekKey() + '|' + x.id] || dateKey(slotHijriDate(x.dayName)) !== today) return false;
      const t = slotStart(x);
      if (t === null) return false;
      const m = (now - t) / 60000, st = m >= 55 && m < 60 ? 55 : m >= 40 && m < 45 ? 40 : m >= 5 && m < 20 ? 5 : 0;
      if (!st || reminded.has(today + x.id + st)) return false;
      stage = st; return true;
    });
    if (!slot) return;
    reminded.add(today + slot.id + stage);
    try { if (window.Notification && Notification.permission === 'granted') new Notification('تحضير الطلاب', { body: slot.periodNum + ' · ' + slot.gradeName + ' ' + slot.sectionCode, tag: today + slot.id }); } catch (e) {}
    const d = document.createElement('div');
    d.id = 'td-remind'; d.dir = 'rtl';
    d.style.cssText = 'position:fixed;top:14px;left:50%;transform:translateX(-50%);z-index:2147483647;background:#fff;color:#1f2937;border:2px solid #d97706;border-radius:12px;padding:12px 16px;box-shadow:0 8px 30px rgba(0,0,0,.25);font:700 14px/1.8 Tahoma,sans-serif;width:min(92vw,430px);';
    d.innerHTML = '<div>' + (stage === 5 ? 'بدأت ' : stage === 40 ? 'قاربت على الانتهاء ' : 'بقيت دقائق على انتهاء مهلة ') + escHtml(slot.periodNum + ' · ' + slot.gradeName + ' ' + slot.sectionCode) + (stage === 5 ? '. ارصد الحضور.' : ' ولم يُرصد الحضور.') + '</div>' +
      '<button type="button" data-go="1" style="background:#1d8354;color:#fff;border:0;border-radius:8px;padding:8px 18px;font-weight:800;cursor:pointer;margin-inline-end:8px;">رصد الحضور الآن</button>' +
      '<button type="button" data-go="0" style="background:none;border:1px solid #cbd5e1;border-radius:8px;padding:7px 14px;cursor:pointer;">لاحقاً</button>';
    d.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (!b) return; d.remove(); if (b.dataset.go === '1') attRoster(sidNow(), slot.id); });
    document.body.appendChild(d);
  }, 20000);

  // ---------- شريط «حصتي الآن»: مؤقت في المنتصف وتذكير متحرك ----------
  let slotCache = { t: 0, sig: null, v: [] };
  function todaySlots() {
    if (Date.now() - slotCache.t < 15000 && slotCache.sig === liveSlots) return slotCache.v;
    const today = dateKey(formatHijriDate(new Date())), now = new Date();
    const sunday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay()), wk = dateKey(formatHijriDate(sunday));
    const dayName = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'][now.getDay()];
    const mine = sidNow(), list = liveSlots.filter(x => dateKey(slotHijriDate(x.dayName)) === today && !isHolidaySlot(x)).map(x => ({ x, sid: mine, sc: '' }));
    // حصص اليوم في المدارس الأخرى (والحالية إن كان المعروض أسبوعًا آخر) من الجداول المحفوظة
    const all = safeParse(getState(K_ALL), {}), seen = new Set(list.map(o => o.x.id + '|' + o.x.gradeName));
    Object.keys(all).forEach(sid => Object.keys(all[sid].weeks || {}).filter(k => dateKey(k) === wk).forEach(k => (all[sid].weeks[k].slots || []).forEach(v => {
      if (nrm(v.dayName) !== nrm(dayName) || isHolidaySlot(v) || seen.has(v.id + '|' + v.gradeName)) return;
      seen.add(v.id + '|' + v.gradeName);
      list.push({ x: Object.assign({}, v, { hdate: formatHijriDate(now) }), sid, sc: shortSchool(all[sid].n || '') });
    })));
    const v = list.map(o => Object.assign(o, { t: slotStart(o.x) })).filter(o => o.t !== null).sort((a, b) => a.t - b.t);
    slotCache = { t: Date.now(), sig: liveSlots, v };
    return v;
  }
  // «تم الرصد» يُحفظ بتاريخ الحصة، فلا يتأثر باختلاف الأسبوع المعروض أو الصفحة المفتوحة
  const K_DONE = 'td_v5_att_done';
  const doneKey = (x, date) => dateKey(date || formatHijriDate(new Date())) + '|' + x.id;
  // حالة الرصد على البطاقة بتاريخ حصتها لا بتاريخ اليوم (تشمل المرسل لموافقة القائد)
  const cardAtt = (x) => { const k = currentWeekKey() + '|' + x.id; return !!(x.attendanceDone || safeParse(getState(K_DONE), {})[doneKey(x, x.hdate || slotHijriDate(x.dayName))] || attLog()[k] || safeParse(getState('td_v5_att_sent'), {})[k]); };
  function markAttSent(x, date) { const m = safeParse(getState(K_DONE), {}); m[doneKey(x, date)] = Date.now(); setState(K_DONE, JSON.stringify(m)); nowSig = ''; const r = document.getElementById('td-remind'); if (r) r.remove(); }
  const attDone = (x) => { const k = currentWeekKey() + '|' + x.id; return !!(x.attendanceDone || safeParse(getState(K_DONE), {})[doneKey(x)] || attLog()[k] || safeParse(getState('td_v5_att_sent'), {})[k]); };
  // إرسال المعلم الرصد بنفسه من صفحة مدرستي يُخفي تنبيه الحصة المتأخرة
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('button,a,input[type="submit"],[role="button"]');
    if (!b || inApp(b) || getState(K_PREP_BUSY) === '1' || isLessonPrepPage() || getAtt()) return;
    if (nrm(b.innerText || b.value || '') !== nrm('إرسال للموافقة')) return;
    const ph = slotPhase(), late = ph ? ph.late : [];
    if (late.length !== 1) return;
    markAttSent(late[0].x);
    showToast('أُرسل الرصد، وأخفيتُ تنبيه ' + late[0].x.periodNum, 'success');
    setTimeout(renderNow, 100);
  }, true);
  function slotPhase() {
    const now = Date.now(), list = todaySlots(), M = 60000;
    const running = list.filter(o => o.t <= now && now < o.t + 60 * M && !(now >= o.t + 45 * M && attDone(o.x))).pop();
    const next = list.find(o => o.t > now);
    const late = list.filter(o => now >= o.t + 60 * M && !attDone(o.x));
    if (next && next.t - now <= 15 * M && (!running || now >= running.t + 45 * M)) return { k: 'before', o: next, left: next.t - now, late };
    if (running) return now < running.t + 45 * M ? { k: 'during', o: running, left: running.t + 45 * M - now, late } : { k: 'grace', o: running, left: running.t + 60 * M - now, late };
    if (late.length) return { k: 'late', o: late[0], left: 0, late };
    return next ? { k: 'next', o: next, left: next.t - now, late } : null;
  }
  const mmss = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const PHASE_COLOR = { idle: '#0284c7', next: '#0284c7', before: '#0284c7', during: '#1d8354', grace: '#d97706', late: '#d92d20' };
  let demo = null, nowSig = '';
  function demoPhase() {
    const step = Math.floor((Date.now() - demo) / 6000);
    if (step > 5) { demo = null; return slotPhase(); }
    const x = { id: 'demo', periodNum: 'الحصة الثانية', subjectName: 'الرياضيات', gradeName: 'ثالث ثانوي', sectionCode: '1', lessonPrepared: step > 0 };
    const s = [['before', 9 * 60000], ['during', 44 * 60000], ['during', 20 * 60000], ['during', 8 * 60000], ['grace', 12 * 60000], ['late', 0]][step];
    const o = { x, t: Date.now() };
    return { k: s[0], o, left: s[1] - ((Date.now() - demo) % 6000), late: s[0] === 'late' ? [o] : [], demo: true, done: step === 3 };
  }
  // وقت دوام المعلم: الصباحي 6:30 ولمدة 7 ساعات، والمسائي من أول حصة إلى آخر حصة في جدوله
  function workingNow() {
    const day = new Date().getDay(); if (day === 5 || day === 6) return false;
    const list = todaySlots(), now = Date.now(), M = 60000;
    if (liveSlots.length && !list.length && liveSlots.some(isHolidaySlot)) return false;
    const starts = safeParse(getState(K_TIMES), {}), hm = (x) => (starts[x.periodOrder] || PERIOD_STARTS[x.periodOrder - 1] || '07:00').split(':').reduce((h, m) => h * 60 + +m, 0);
    const at = (min) => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime() + min * M; };
    const evening = liveSlots.length && Math.min(...liveSlots.map(hm)) >= 12 * 60;
    if (evening) return !!list.length && now >= list[0].t && now < list[list.length - 1].t + 60 * M;
    const last = list.length ? list[list.length - 1].t + 60 * M : 0;
    return now >= at(6 * 60 + 30) && now < Math.max(at(13 * 60 + 30), last);
  }
  function nowInfo(ph) {
    if (!ph) return { k: 'idle', title: 'لا حصة الآن', sub: 'تظهر هنا حصتك وقت بدئها', cap: '', time: '', msg: '' };
    const x = ph.o.x, done = ph.demo ? !!ph.done : attDone(x), k = ph.k;
    const r = { k, title: x.periodNum + ' · ' + x.subjectName + (done ? ' ✅' : ''), sub: x.gradeName + ' ' + x.sectionCode + (ph.o.sc ? ' · ' + ph.o.sc : ''), sid: ph.o.sid, cap: '', time: mmss(ph.left), msg: '', done, x };
    if (k === 'next') { const d = new Date(ph.o.t); r.cap = 'حصتك القادمة تبدأ الساعة'; r.time = d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0'); }
    else if (k === 'before') { r.cap = 'بقي على بدء الحصة'; if (!x.lessonPrepared) r.msg = '📘 حضّر الدرس قبل أن تبدأ الحصة'; }
    else if (k === 'during') { r.cap = 'بقي على نهاية الحصة'; r.msg = done ? '' : ph.left > 35 * 60000 ? '🔔 حان وقت تحضير الطلاب' : ph.left > 10 * 60000 ? '🔔 يمكنك تحضير الطلاب الآن' : '⚠️ لا تنسَ تحضير الطلاب'; }
    else if (k === 'grace') { r.cap = 'مهلة تحضير الطلاب'; r.msg = '⚠️ نرجو تحضير الطلاب الآن'; }
    else { r.cap = 'حصص لم تُحضَّر'; r.time = String(ph.late.length); r.msg = '⏰ لديك حصة متأخرة تحتاج إلى التحضير'; }
    if (done) r.msg = '✓ تم تحضير الطلاب';
    return r;
  }
  function renderNow() {
    const off0 = !demo && !workingNow();
    const ph = demo ? demoPhase() : off0 ? null : slotPhase();
    const i = nowInfo(ph), color = PHASE_COLOR[i.k], soon = i.k === 'next' || i.k === 'before'; // حصة قادمة: أحمر متوهج
    const mini = document.getElementById('td-mini-chip');
    if (mini) {
      const on = !!ph && !ph.demo && ph.k !== 'next';
      mini.style.display = on ? 'inline-block' : 'none';
      if (on) { mini.textContent = ph.k === 'late' ? 'متأخرة ' + i.time : (i.done ? '✓ ' : '⏱ ') + i.time; mini.style.background = color; }
    }
    if (ph && !ph.demo) remindLate(ph);
    const el = document.getElementById('td-now'); if (!el) return;
    if (activeTab !== 'schedule') { el.style.display = 'none'; return; }
    const p = palette();
    if (off0) { // خارج الدوام: أزرار صغيرة فقط دون شريط الحصة
      const sig0 = 'off|' + p.surface;
      if (sig0 !== nowSig || !el.firstChild) {
        nowSig = sig0;
        const b0 = (act, label) => '<button type="button" data-action="' + act + '" style="border:1px solid ' + p.border + ';background:' + p.surface + ';color:' + p.brandDark + ';border-radius:8px;padding:4px 12px;font-family:inherit;font-size:12px;font-weight:700;cursor:pointer;">' + label + '</button>';
        el.innerHTML = '';
        el.style.cssText = 'margin:6px 14px 0;display:flex;gap:6px;justify-content:flex-end;flex:none;';
      }
      el.style.display = 'none';
      return;
    }
    const sig = [i.k, i.sid, i.title, i.sub, i.msg, i.done, !!demo, i.x && i.x.lessonPrepared, ph && ph.late.length, p.surface].join('|');
    if (sig !== nowSig || !el.firstChild) {
      nowSig = sig;
      const btn = (act, label, solid, extra) => '<button type="button" data-action="' + act + '"' + (extra || '') + ' style="border:1px solid ' + (solid ? color : p.brand) + ';background:' + (solid ? color : p.surface) + ';color:' + (solid ? '#fff' : p.brandDark) + ';border-radius:8px;padding:5px 11px;font-family:inherit;font-size:12px;font-weight:800;cursor:pointer;white-space:nowrap;">' + label + '</button>';
      const off = demo ? ' disabled' : '';
      let acts = '';
      if (i.x && !i.done && (i.k === 'during' || i.k === 'grace' || i.k === 'late')) acts += btn('attendance', 'تحضير الطلاب', true, ' data-slot-id="' + escHtml(i.x.id) + '" data-sid="' + escHtml(i.sid || '') + '"' + off);
      if (i.x && !i.x.lessonPrepared && i.x.status !== 'missed' && i.k !== 'late' && (!ph.o.sc || ph.demo)) acts += btn('prepare-slot', 'تحضير الدرس', false, ' data-slot-id="' + escHtml(i.x.id) + '"' + off);
      if (ph && !ph.demo && ph.late.length && i.k !== 'late') acts += btn('slot-pop', 'متأخرة (' + ph.late.length + ')', false);
      if (i.k === 'late' && ph.late.length > 1) acts += btn('slot-pop', 'عرض الكل', false, off);
      if (i.k === 'late' && !demo) acts += btn('att-done', '✓ رصدتها', false, ' data-slot-id="' + escHtml(i.x.id) + '"');
      acts += btn('now-demo', demo ? '✕ إنهاء المعاينة' : '▶ معاينة', false);
      el.innerHTML =
        '<div class="td-now-t"><div style="font-weight:800;font-size:13px;color:' + p.text + ';">' + escHtml(i.title) + (demo ? ' <span style="font-size:10px;color:' + PHASE_COLOR.grace + ';">(معاينة)</span>' : '') + '</div><div style="font-size:11.5px;color:' + p.muted + ';">' + escHtml(i.sub) + '</div></div>' +
        '<div class="td-now-c">' + (soon && !document.getElementById('td-soon-css') ? '<style id="td-soon-css">@keyframes tdSoon{0%,100%{box-shadow:0 0 4px 1px rgba(220,38,38,.35)}50%{box-shadow:0 0 18px 7px rgba(220,38,38,.75)}}.td-soon{display:inline-block;border:2px solid #dc2626;border-radius:14px;padding:3px 22px;background:#fff1f2;animation:tdSoon 1.3s ease-in-out infinite}@media(prefers-reduced-motion:reduce){.td-soon{animation:none;box-shadow:0 0 12px 4px rgba(220,38,38,.6)}}</style>' : '') + (i.cap ? '<div' + (soon ? ' class="td-soon"' : '') + '><div style="font-size:' + (soon ? 12 : 10) + 'px;font-weight:800;line-height:1.3;color:' + (soon ? '#b91c1c' : p.muted) + ';">' + i.cap + '</div><div data-time style="font-size:28px;font-weight:900;line-height:1.05;color:' + (soon ? '#dc2626' : color) + ';font-variant-numeric:tabular-nums;direction:ltr;">' + i.time + '</div></div>' : '') +
        (i.msg ? '<div class="' + (i.done ? '' : 'td-pulse') + '" style="display:inline-block;border-radius:99px;padding:2px 12px;font-size:12px;font-weight:800;color:#fff;background:' + (i.done ? PHASE_COLOR.during : color) + ';--pc:' + color + ';">' + i.msg + '</div>' : '') + '</div>' +
        '<div class="td-now-a">' + acts + '</div>';
      el.style.cssText = 'margin:8px 14px 0;padding:4px 12px;border-radius:12px;border:1px solid ' + p.borderSoft + ';border-inline-start:4px solid ' + color + ';background:' + p.surfaceSoft + ';flex:none;';
      el.style.display = '';
    } else {
      el.style.display = '';
      const t = el.querySelector('[data-time]'); if (t && t.textContent !== i.time) t.textContent = i.time;
    }
  }
  function toggleDemo() { demo = demo ? null : Date.now(); nowSig = ''; renderNow(); }
  function remindLate(ph) {
    if (!ph.late.length || !alertsOn() || getAtt() || document.getElementById('td-roster') || getState(K_PREP_BUSY) === '1' || document.getElementById('td-remind') || !document.body) return;
    const o = ph.late[0], key = 'td_late_' + dateKey(formatHijriDate(new Date())) + o.x.id;
    if (getState(key)) return;
    setState(key, '1');
    const d = document.createElement('div');
    d.id = 'td-remind'; d.dir = 'rtl';
    d.style.cssText = 'position:fixed;top:14px;left:50%;transform:translateX(-50%);z-index:2147483647;background:#fff;color:#1f2937;border:2px solid #d92d20;border-radius:12px;padding:12px 16px;box-shadow:0 8px 30px rgba(0,0,0,.25);font:700 14px/1.8 Tahoma,sans-serif;width:min(92vw,430px);';
    d.innerHTML = '<div>لديك حصة متأخرة لم يُحضَّر طلابها: ' + escHtml(o.x.periodNum + ' · ' + o.x.gradeName + ' ' + o.x.sectionCode) + '</div>' +
      '<button type="button" data-go="1" style="background:#0284c7;color:#fff;border:0;border-radius:8px;padding:8px 18px;font-weight:800;cursor:pointer;margin-inline-end:8px;">تحضير الطلاب</button>' +
      '<button type="button" data-go="0" style="background:none;border:1px solid #cbd5e1;border-radius:8px;padding:7px 14px;cursor:pointer;">لاحقًا</button>' +
      '<button type="button" data-go="2" style="background:none;border:0;color:#1d8354;font-weight:800;cursor:pointer;margin-inline-start:8px;">✓ رصدتها بنفسي</button>';
    d.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (!b) return; d.remove(); if (b.dataset.go === '1') startAttendance(o.x.id); if (b.dataset.go === '2') { markAttSent(o.x); renderNow(); } });
    document.body.appendChild(d);
  }
  function slotPopup() {
    const old = document.getElementById('td-slot-pop'); if (old) old.remove();
    const ph = slotPhase(); if (!ph || !ph.late.length) return;
    const p = palette(), d = document.createElement('div');
    d.id = 'td-slot-pop'; d.dir = 'rtl';
    d.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:rgba(15,23,42,.45);display:flex;align-items:center;justify-content:center;padding:10px;font-family:Tajawal,Segoe UI,sans-serif;';
    const btn = (act, label, id) => '<button type="button" data-go="' + act + '" data-id="' + escHtml(id || '') + '" style="border:1px solid ' + p.brand + ';background:' + p.surface + ';color:' + p.brandDark + ';border-radius:9px;padding:8px 14px;font-family:inherit;font-size:13px;font-weight:800;cursor:pointer;">' + label + '</button>';
    d.innerHTML = '<div style="background:' + p.surface + ';color:' + p.text + ';border-radius:14px;width:100%;max-width:430px;max-height:90dvh;overflow:auto;padding:14px 16px;"><div style="font-weight:800;color:' + p.red + ';margin-bottom:10px;">حصص لم يُحضَّر طلابها</div>' +
      ph.late.map(o => '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;font-size:12.5px;"><span>' + escHtml(o.x.periodNum + ' · ' + o.x.subjectName + ' · ' + o.x.gradeName + ' ' + o.x.sectionCode) + '</span>' + btn('att', 'تحضير', o.x.id) + '</div>').join('') +
      btn('x', 'إغلاق') + '</div>';
    d.addEventListener('click', e => {
      const b = e.target.closest('[data-go]');
      if (!b && e.target !== d) return;
      d.remove();
      if (b && b.dataset.go === 'att') attRoster((todaySlots().find(v => v.x.id === b.dataset.id) || {}).sid || sidNow(), b.dataset.id);
    });
    mountOverlay(d);
  }
  setInterval(renderNow, 1000);

  // ---------- النوافذ الطافية داخل السبورة ----------
  let zTop = 6;
  function panel(root, id, title, body, opt) {
    opt = opt || {};
    const old = root.querySelector('[data-win="' + id + '"]'); if (old) { old.remove(); return null; }
    const w = document.createElement('div'); w.dataset.win = id;
    const wd = Math.min(opt.w || 720, root.clientWidth - 12), ht = Math.min(opt.h || 500, (root.querySelector('[data-stage]').offsetTop + root.querySelector('[data-stage]').offsetHeight) - (root.clientHeight < 760 || opt.h > 650 ? 54 : 62) - 4);
    w.style.cssText = 'position:absolute;left:' + Math.max(6, (root.clientWidth - wd) / 2 + (opt.dx || 0)) + 'px;top:' + (opt.center ? Math.max(48, (root.clientHeight - ht) / 2) : root.clientHeight < 760 || opt.h > 650 ? 54 : 62) + 'px;width:' + wd + 'px;height:' + ht + 'px;display:flex;flex-direction:column;background:#fff;border:1px solid #cbd5e1;border-radius:14px;box-shadow:0 18px 50px rgba(15,23,42,.3);overflow:hidden;resize:both;min-width:240px;min-height:160px;z-index:' + (++zTop) + ';';
    const hb = 'border:1px solid #cbd5e1;background:#fff;color:#1f2937;border-radius:8px;min-width:30px;height:28px;cursor:pointer;font-family:inherit;font-weight:700;font-size:12px;';
    w.innerHTML = '<div data-grip style="display:flex;gap:6px;align-items:center;padding:6px 10px;background:#f0f9ff;border-bottom:1px solid #e2e8f0;cursor:move;touch-action:none;"><b style="color:#0369a1;margin-inline-end:auto;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + escHtml(title) + '</b>' + (opt.link ? '<a href="' + escHtml(opt.link) + '" target="_blank" rel="noopener" style="font-size:11.5px;color:#0369a1;white-space:nowrap;">فتح في نافذة</a>' : '') + '<button type="button" data-max title="تكبير" style="' + hb + '">⛶</button><button type="button" data-x title="إغلاق" style="' + hb + '">✕</button></div><div data-body style="flex:1;overflow:auto;position:relative;"></div>';
    const bd = w.querySelector('[data-body]'); bd.appendChild(body); root.appendChild(w);
    if (opt.scale) {
      // المحتوى يكبر ويصغر مع النافذة: من الزاوية أو بزرَي − و ＋
      const fit = () => { if (w.isConnected) body.style.zoom = Math.max(.4, Math.min(2, Math.min((w.offsetWidth - 4) / (opt.w - 16), (w.offsetHeight - 42) / (opt.h - 50)))); };
      const step = (k) => { const nw = Math.max(240, Math.min(root.clientWidth - 8, w.offsetWidth * k)), r = nw / w.offsetWidth; w.style.width = nw + 'px'; w.style.height = Math.min(root.clientHeight - 52, w.offsetHeight * r) + 'px'; keep(); fit(); };
      w.querySelector('[data-max]').insertAdjacentHTML('beforebegin', '<button type="button" data-z="0.83" title="تصغير" style="' + hb + '">−</button><button type="button" data-z="1.2" title="تكبير" style="' + hb + '">＋</button>');
      w.querySelectorAll('[data-z]').forEach(b => b.addEventListener('click', () => step(Number(b.dataset.z))));
      new ResizeObserver(fit).observe(w);
    }
    const keep = () => { if (!w.isConnected) return window.removeEventListener('resize', keep); if (w.offsetWidth > root.clientWidth - 8) w.style.width = (root.clientWidth - 8) + 'px'; w.style.left = Math.max(4, Math.min(w.offsetLeft, root.clientWidth - w.offsetWidth - 4)) + 'px'; };
    window.addEventListener('resize', keep);
    let d = null, saved = null;
    const grip = w.querySelector('[data-grip]');
    w.addEventListener('pointerdown', () => { if (Number(w.style.zIndex) < zTop) w.style.zIndex = ++zTop; });
    grip.addEventListener('pointerdown', (e) => { if (e.target.closest('button,a')) return; d = [e.clientX - w.offsetLeft, e.clientY - w.offsetTop]; grip.setPointerCapture(e.pointerId); });
    grip.addEventListener('pointermove', (e) => { if (d) { w.style.left = Math.max(-200, e.clientX - d[0]) + 'px'; w.style.top = Math.max(0, e.clientY - d[1]) + 'px'; } });
    grip.addEventListener('pointerup', () => { d = null; });
    w.querySelector('[data-x]').addEventListener('click', () => { w.remove(); if (opt.close) opt.close(); });
    w.querySelector('[data-max]').addEventListener('click', () => { if (saved) { w.style.cssText = saved; saved = null; } else { saved = w.style.cssText; w.style.left = '4px'; w.style.top = '56px'; w.style.width = (root.clientWidth - 8) + 'px'; w.style.height = (root.clientHeight - 60) + 'px'; } });
    return w;
  }
  const PHET = (s) => 'https://phet.colorado.edu/sims/html/' + s + '/latest/' + s + '_all.html?locale=ar_SA';
  const LABS = [
    ['معمل الفيزياء', [['projectile-motion', 'حركة المقذوفات'], ['forces-and-motion-basics', 'القوى والحركة'], ['pendulum-lab', 'معمل البندول'], ['energy-skate-park', 'الطاقة وحفظها'], ['circuit-construction-kit-dc', 'بناء الدوائر الكهربائية'], ['ohms-law', 'قانون أوم'], ['bending-light', 'انكسار الضوء'], ['waves-intro', 'الموجات'], ['hookes-law', 'قانون هوك'], ['gravity-and-orbits', 'الجاذبية والمدارات'], ['faradays-law', 'قانون فاراداي'], ['gas-properties', 'خواص الغازات']]],
    ['معمل الكيمياء', [['build-an-atom', 'بناء الذرة'], ['states-of-matter', 'حالات المادة'], ['ph-scale', 'مقياس الأس الهيدروجيني'], ['balancing-chemical-equations', 'وزن المعادلات'], ['build-a-molecule', 'بناء الجزيئات'], ['molecule-shapes', 'أشكال الجزيئات'], ['molarity', 'المولارية'], ['concentration', 'التركيز'], ['reactants-products-and-leftovers', 'المتفاعلات والنواتج'], ['isotopes-and-atomic-mass', 'النظائر والكتلة الذرية']]],
    ['معمل الأحياء', [['natural-selection', 'الانتخاب الطبيعي'], ['gene-expression-essentials', 'التعبير الجيني'], ['neuron', 'الخلية العصبية'], ['color-vision', 'رؤية الألوان'], ['greenhouse-effect', 'الاحتباس الحراري']]]
  ];
  // ذاكرة مؤقتة بديلة لأن الإطار المعزول لا يملك تخزينًا
  const SANDBOX_SHIM = '<script>for(const n of ["localStorage","sessionStorage"]){const m={};Object.defineProperty(window,n,{configurable:true,value:{getItem:k=>k in m?m[k]:null,setItem:(k,v)=>{m[k]=String(v)},removeItem:k=>{delete m[k]},clear(){},key:i=>Object.keys(m)[i]||null,get length(){return Object.keys(m).length}}})}<\/script>';
  async function simWindow(root, slug, name) {
    const box = document.createElement('div'); box.style.cssText = 'height:100%;display:flex;align-items:center;justify-content:center;color:#475569;font-weight:700;';
    box.textContent = 'جاري تحميل المحاكاة…';
    const base = 'https://phet.colorado.edu/sims/html/' + slug + '/latest/' + slug;
    if (!panel(root, 'sim-' + slug, name + ' — PhET (CC BY 4.0)', box, { w: 860, h: 620, link: base + '_all.html?locale=ar_SA' })) return;
    for (const tail of ['_ar_SA.html', '_ar.html', '_all.html']) {
      try {
        const r = await fetch(base + tail); if (!r.ok) continue;
        const html = await r.text(), f = document.createElement('iframe');
        f.setAttribute('sandbox', 'allow-scripts'); f.style.cssText = 'width:100%;height:100%;border:0;';
        f.srcdoc = html.replace('<head>', '<head>' + SANDBOX_SHIM);
        box.textContent = ''; box.appendChild(f); return;
      } catch (e) {}
    }
    box.textContent = 'تعذر تحميل المحاكاة. استخدم «فتح في نافذة».';
  }
  function labsPanel(root) {
    const box = document.createElement('div'); box.style.cssText = 'padding:10px 14px;';
    box.innerHTML = LABS.map(g => '<div style="font-weight:800;color:#0369a1;margin:6px 0;">' + g[0] + '</div><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:6px;">' + g[1].map(s => '<button type="button" data-sim="' + s[0] + '" style="border:1px solid #cbd5e1;background:#f8fafc;border-radius:10px;padding:10px;font-weight:700;font-size:12.5px;color:#1f2937;cursor:pointer;font-family:inherit;">' + s[1] + '</button>').join('') + '</div>').join('') +
      '<div style="font-size:11px;color:#64748b;margin-top:10px;">المحاكاة من PhET (جامعة كولورادو بولدر، CC BY 4.0) وتعمل في نافذة داخل السبورة.</div>';
    box.addEventListener('click', (e) => { const x = e.target.closest('[data-sim]'); if (x) simWindow(root, x.dataset.sim, x.textContent); });
    panel(root, 'labs', 'المعامل التفاعلية', box, { w: 620, h: 560 });
  }

  // ---------- خط شهرزاد الكامل (للأسماء) ----------
  let arFontP = null;
  const arFont = () => arFontP || (arFontP = fetch(CDN + '@fontsource/scheherazade-new@5.3.1/files/scheherazade-new-arabic-700-normal.woff2')
    .then(r => { if (!r.ok) throw new Error('font'); return r.arrayBuffer(); })
    .then(b => new FontFace('TdShFull', b, { weight: '700' }).load()).then(f => { document.fonts.add(f); }).catch(() => { arFontP = null; }));

  // ---------- الخرائط: سياسية وكرة أرضية وخرائط جوجل ----------
  let mapDataP = null;
  const mapData = () => mapDataP || (mapDataP = (async () => {
    await lib(CDN + 'd3-array@3.2.5/dist/d3-array.min.js'); await lib(CDN + 'd3-geo@3.1.2/dist/d3-geo.min.js'); await lib(CDN + 'topojson-client@3.1.0/dist/topojson-client.min.js');
    const json = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error('map'); return r.json(); };
    const [topo, info] = await Promise.all([json(CDN + 'world-atlas@2.0.2/countries-50m.json'), json(CDN + 'world-countries@5.1.0/countries.json')]);
    const byId = {}; info.forEach(c => { byId[c.ccn3] = c; });
    // الأسماء والحدود بحسب ما تعرضه المناهج السعودية: فلسطين كاملة
    const same = { 376: '275' }, sameName = { Somaliland: '706', 'N. Cyprus': '196' };
    const groups = {};
    topo.objects.countries.geometries.forEach(g => { const id = same[Number(g.id)] || sameName[g.properties.name] || g.id || g.properties.name; (groups[id] = groups[id] || []).push(g); });
    const CONT = { Asia: 'آسيا', Africa: 'أفريقيا', Europe: 'أوروبا', Oceania: 'أوقيانوسيا', Antarctic: 'القارة القطبية الجنوبية' };
    return Object.entries(groups).map(([id, gs]) => {
      const c = byId[id], name = gs[0].properties.name;
      const cont = !c ? (name === 'Kosovo' ? 'أوروبا' : '') : c.region === 'Americas' ? (c.subregion === 'South America' ? 'أمريكا الجنوبية' : 'أمريكا الشمالية') : CONT[c.region] || '';
      const ar = id === '275' ? 'فلسطين' : c ? (c.translations.ara || {}).common || c.name.common : name === 'Kosovo' ? 'كوسوفو' : '';
      return { id, geo: { type: 'Feature', geometry: window.topojson.merge(topo, gs) }, ar, cont, capital: id === '275' ? 'القدس' : c && c.capital ? capitalAr(c.capital[0]) : '' };
    });
  })().catch(e => { mapDataP = null; throw e; }));
  const CAPITALS = { Riyadh: 'الرياض', Cairo: 'القاهرة', 'Abu Dhabi': 'أبوظبي', Doha: 'الدوحة', Manama: 'المنامة', 'Kuwait City': 'مدينة الكويت', Muscat: 'مسقط', "Sana'a": 'صنعاء', Amman: 'عمّان', Damascus: 'دمشق', Beirut: 'بيروت', Baghdad: 'بغداد', Khartoum: 'الخرطوم', Tripoli: 'طرابلس', Tunis: 'تونس', Algiers: 'الجزائر', Rabat: 'الرباط', Nouakchott: 'نواكشوط', Mogadishu: 'مقديشو', Djibouti: 'جيبوتي', Moroni: 'موروني', Ankara: 'أنقرة', Tehran: 'طهران', Islamabad: 'إسلام آباد', 'New Delhi': 'نيودلهي', Beijing: 'بكين', Tokyo: 'طوكيو', Seoul: 'سيول', Jakarta: 'جاكرتا', 'Kuala Lumpur': 'كوالالمبور', Bangkok: 'بانكوك', Kabul: 'كابل', Moscow: 'موسكو', London: 'لندن', Paris: 'باريس', Berlin: 'برلين', Rome: 'روما', Madrid: 'مدريد', Lisbon: 'لشبونة', Athens: 'أثينا', Vienna: 'فيينا', Brussels: 'بروكسل', Amsterdam: 'أمستردام', Bern: 'برن', Stockholm: 'ستوكهولم', Oslo: 'أوسلو', 'Washington D.C.': 'واشنطن', Ottawa: 'أوتاوا', 'Mexico City': 'مدينة مكسيكو', 'Brasília': 'برازيليا', 'Buenos Aires': 'بوينس آيرس', Santiago: 'سانتياغو', Lima: 'ليما', Canberra: 'كانبرا', Wellington: 'ويلينغتون', Pretoria: 'بريتوريا', Nairobi: 'نيروبي', 'Addis Ababa': 'أديس أبابا', Abuja: 'أبوجا', Dakar: 'داكار' };
  const capitalAr = (c) => CAPITALS[c] || c || '';
  const CONT_COLOR = { 'آسيا': '#fcd34d', 'أفريقيا': '#86efac', 'أوروبا': '#c4b5fd', 'أمريكا الشمالية': '#fdba74', 'أمريكا الجنوبية': '#f9a8d4', 'أوقيانوسيا': '#67e8f9', 'القارة القطبية الجنوبية': '#e5e7eb' };
  const CONT_VIEW = { 'العالم': [10, 10, 1], 'العالم العربي': [30, 23, 3], 'آسيا': [95, 32, 2], 'أفريقيا': [18, 2, 2.1], 'أوروبا': [18, 53, 3.4], 'أمريكا الشمالية': [-100, 45, 1.9], 'أمريكا الجنوبية': [-62, -22, 2.2], 'أوقيانوسيا': [150, -26, 2.8] };
  function mapsWindow(root, addImage, say) {
    const box = document.createElement('div'); box.style.cssText = 'height:100%;display:flex;flex-direction:column;';
    const bt = 'border:1px solid #cbd5e1;background:#fff;color:#1f2937;border-radius:8px;padding:5px 10px;font-family:inherit;font-weight:700;font-size:12px;cursor:pointer;';
    const btn = (k, l) => '<button type="button" data-m="' + k + '" style="' + bt + '">' + l + '</button>';
    const sel = (attr, list) => '<select ' + attr + ' style="' + bt + '">' + list.map(x => '<option>' + x + '</option>').join('') + '</select>';
    box.innerHTML = '<div style="display:flex;gap:5px;flex-wrap:wrap;padding:6px 8px;border-bottom:1px solid #e2e8f0;align-items:center;">' + btn('flat', '🗺️ سياسية') + btn('globe', '🌍 كرة أرضية 3D') + btn('google', '📍 خرائط جوجل') +
      '<span data-own style="display:contents;">' + sel('data-view', Object.keys(CONT_VIEW)) + sel('data-color', ['ألوان القارات', 'ألوان الدول', 'خريطة صماء']) + '<label style="font-size:12px;font-weight:700;"><input type="checkbox" data-names checked> الأسماء</label>' + btn('quiz', 'أين تقع؟') + btn('spin', 'دوران') + btn('send', 'أضف إلى السبورة') + '</span>' +
      '<input data-find placeholder="ابحث عن دولة أو مكان" style="flex:1 1 130px;min-width:0;padding:5px 8px;border:1px solid #cbd5e1;border-radius:8px;font-family:inherit;"></div>' +
      '<div data-info style="padding:2px 10px;min-height:24px;font-weight:800;color:#0369a1;font-size:14px;">جاري تحميل الخريطة…</div><div data-area style="flex:1;min-height:220px;position:relative;overflow:hidden;background:#dbeafe;"><canvas style="position:absolute;inset:0;width:100%;height:100%;touch-action:none;cursor:grab;"></canvas></div>';
    const win = panel(root, 'maps', 'الخرائط التعليمية', box, { w: 920, h: 640 });
    if (!win) return;
    const $ = (q) => box.querySelector(q), area = $('[data-area]'), cv = area.querySelector('canvas'), g = cv.getContext('2d'), info = $('[data-info]');
    let list = [], mode = 'flat', rot = [-30, -20], center = [10, 10], zoom = 1, picked = null, quiz = null, spin = 0, proj = null, W = 0, H = 0;
    const projection = () => {
      const d3 = window.d3;
      if (mode === 'globe') return d3.geoOrthographic().rotate(rot).translate([W / 2, H / 2]).scale(Math.min(W, H) * .47 * zoom);
      return d3.geoEquirectangular().rotate([-center[0], 0]).center([0, center[1]]).translate([W / 2, H / 2]).scale(W / (2 * Math.PI) * zoom);
    };
    const draw = () => {
      if (!list.length || mode === 'google' || !area.clientWidth) return;
      const k = Math.min(2, window.devicePixelRatio || 1); W = area.clientWidth; H = area.clientHeight;
      if (cv.width !== Math.round(W * k) || cv.height !== Math.round(H * k)) { cv.width = Math.round(W * k); cv.height = Math.round(H * k); }
      g.setTransform(k, 0, 0, k, 0, 0); proj = projection();
      const path = window.d3.geoPath(proj, g), colors = $('[data-color]').value;
      g.fillStyle = mode === 'globe' ? '#0f172a' : '#bfdbfe'; g.fillRect(0, 0, W, H);
      if (mode === 'globe') { g.beginPath(); path({ type: 'Sphere' }); g.fillStyle = '#60a5fa'; g.fill(); g.beginPath(); path(window.d3.geoGraticule10()); g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = .7; g.stroke(); }
      list.forEach((c, i) => {
        g.beginPath(); path(c.geo);
        g.fillStyle = c === picked ? '#dc2626' : colors === 'خريطة صماء' ? '#fefce8' : colors === 'ألوان الدول' ? 'hsl(' + ((i * 47) % 360) + ',65%,72%)' : CONT_COLOR[c.cont] || '#e5e7eb';
        g.fill(); g.strokeStyle = '#475569'; g.lineWidth = .6; g.stroke();
      });
      if (!$('[data-names]').checked || quiz || colors === 'خريطة صماء') return;
      g.font = '700 ' + Math.min(16, 10 + zoom) + 'px Tahoma'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = 'rtl'; g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,.85)'; g.fillStyle = '#0f172a';
      const used = [];
      list.map(c => [c, path.area(c.geo)]).sort((a, b) => b[1] - a[1]).forEach(([c, size]) => {
        if (!c.ar || size < 250) return;
        const [x, y] = path.centroid(c.geo); if (!isFinite(x)) return;
        const w = g.measureText(c.ar).width / 2 + 2;
        if (used.some(u => Math.abs(u[0] - x) < u[2] + w && Math.abs(u[1] - y) < 14)) return;
        used.push([x, y, w]); g.strokeText(c.ar, x, y); g.fillText(c.ar, x, y);
      });
    };
    const show = (c) => { picked = c; info.textContent = c.ar ? c.ar + (c.cont ? ' · القارة: ' + c.cont : '') + (c.capital ? ' · العاصمة: ' + c.capital : '') : ''; draw(); };
    const ARAB = ['012', '048', '174', '262', '818', '368', '400', '414', '422', '434', '478', '504', '512', '275', '634', '682', '706', '729', '760', '788', '784', '887'];
    const ask = () => { const v = $('[data-view]').value, pool = list.filter(c => c.ar && (v === 'العالم العربي' ? ARAB.includes(c.id) : (v === 'العالم' || c.cont === v) && window.d3.geoArea(c.geo) > .002)); if (!pool.length) return; quiz = pool[Math.floor(Math.random() * pool.length)]; picked = null; info.textContent = 'أين تقع ' + quiz.ar + '؟ اضغط عليها'; draw(); };
    const focus = (c) => { const [lo, la] = window.d3.geoCentroid(c.geo); center = [lo, la]; rot = [-lo, -la]; zoom = mode === 'globe' ? 1.4 : Math.max(2, Math.min(8, .5 / Math.sqrt(window.d3.geoArea(c.geo) + 1e-4))); show(c); };
    const google = (q) => {
      let f = area.querySelector('iframe');
      if (!f) { f = document.createElement('iframe'); f.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;border:0;'; f.setAttribute('allow', 'fullscreen'); area.appendChild(f); }
      f.src = 'https://www.google.com/maps?q=' + encodeURIComponent(q || 'السعودية') + '&t=k&hl=ar&z=' + (q ? 6 : 5) + '&output=embed';
    };
    const setMode = (m) => {
      mode = m; zoom = 1; quiz = null; spinOff();
      const f = area.querySelector('iframe'); if (f && m !== 'google') f.remove();
      $('[data-own]').style.display = m === 'google' ? 'none' : 'contents'; cv.style.display = m === 'google' ? 'none' : 'block';
      box.querySelectorAll('[data-m="flat"],[data-m="globe"],[data-m="google"]').forEach(b => { const on = b.dataset.m === m; b.style.background = on ? '#0284c7' : '#fff'; b.style.color = on ? '#fff' : '#1f2937'; });
      if (m === 'google') { info.textContent = 'اكتب اسم مكان ثم اضغط Enter'; google($('[data-find]').value.trim()); } else { info.textContent = 'اسحب للتحريك، ودوّر العجلة للتكبير، واضغط على دولة'; if (m === 'flat') center = CONT_VIEW[$('[data-view]').value].slice(0, 2), zoom = CONT_VIEW[$('[data-view]').value][2]; draw(); }
    };
    const spinOff = () => { if (spin) cancelAnimationFrame(spin); spin = 0; };
    const spinOn = () => { let last = 0; const step = (t) => { if (!cv.isConnected) return; if (t - last > 33) { rot = [rot[0] + .6, rot[1]]; last = t; draw(); } spin = requestAnimationFrame(step); }; spin = requestAnimationFrame(step); };
    box.addEventListener('click', (e) => {
      const b = e.target.closest('[data-m]'); if (!b) return; const m = b.dataset.m;
      if (m === 'flat' || m === 'globe' || m === 'google') { setMode(m); if (m === 'globe') spinOn(); }
      else if (m === 'spin') { if (mode !== 'globe') setMode('globe'); if (spin) spinOff(); else spinOn(); }
      else if (m === 'quiz') { if (list.length) ask(); }
      else if (m === 'send') { draw(); addImage(cv.toDataURL('image/png'), W, H); say('أضيفت الخريطة إلى السبورة'); }
    });
    $('[data-view]').addEventListener('change', (e) => { const v = CONT_VIEW[e.target.value]; center = v.slice(0, 2); rot = [-v[0], -v[1]]; zoom = mode === 'globe' ? 1 : v[2]; picked = null; spinOff(); draw(); });
    $('[data-color]').addEventListener('change', draw); $('[data-names]').addEventListener('change', draw);
    $('[data-find]').addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      const q = e.target.value.trim(); if (mode === 'google') return google(q);
      const n = nrm(q), c = q && (list.find(x => nrm(x.ar) === n) || list.find(x => x.ar && nrm(x.ar).includes(n)));
      if (c) { spinOff(); focus(c); } else info.textContent = 'لم أجد دولة بهذا الاسم. للمدن والمعالم استخدم «خرائط جوجل»';
    });
    let down = null;
    cv.addEventListener('pointerdown', (e) => { spinOff(); down = { x: e.clientX, y: e.clientY, rot: rot.slice(), c: center.slice(), moved: false }; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', (e) => {
      if (!down) return; const dx = e.clientX - down.x, dy = e.clientY - down.y; if (Math.hypot(dx, dy) > 5) down.moved = true; if (!down.moved) return;
      const deg = 180 / (Math.PI * proj.scale());
      if (mode === 'globe') rot = [down.rot[0] + dx * deg, Math.max(-89, Math.min(89, down.rot[1] - dy * deg))]; else center = [down.c[0] - dx * deg, Math.max(-75, Math.min(75, down.c[1] + dy * deg))];
      draw();
    });
    cv.addEventListener('pointerup', (e) => {
      const d = down; down = null; if (!d || d.moved || !proj) return;
      const r = cv.getBoundingClientRect(), pt = proj.invert([(e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height]);
      const c = pt && list.find(x => window.d3.geoContains(x.geo, pt)); if (!c) return;
      if (quiz) { const ok = c === quiz; picked = quiz; info.textContent = ok ? '✓ أحسنت، هذه ' + quiz.ar : '✗ هذه ' + (c.ar || 'منطقة أخرى') + '. ' + quiz.ar + ' هي الملونة بالأحمر'; quiz = null; return draw(); }
      show(c);
    });
    cv.addEventListener('wheel', (e) => { e.preventDefault(); zoom = Math.max(.8, Math.min(12, zoom * (e.deltaY < 0 ? 1.15 : .87))); draw(); }, { passive: false });
    new ResizeObserver(draw).observe(area);
    mapData().then(x => { list = x; if (box.isConnected) setMode('flat'); }).catch(() => { info.textContent = 'تعذر تحميل الخرائط، تحقق من الإنترنت'; });
  }

  // ---------- القرآن الكريم ----------
  // صفحات مصحف المدينة (مجمع الملك فهد) من نسخة مثبتة على GitHub، والتلاوة من everyayah
  const QURAN_IMG = 'https://cdn.jsdelivr.net/gh/QuranHub/quran-pages-images@9661ebcedfbac858f1e3b33e9b66be235b200014/kfgqpc/hafs-wasat/';
  const RECITERS = [['Abdurrahmaan_As-Sudais_192kbps', 'عبدالرحمن السديس (المكي)'], ['Saood_ash-Shuraym_128kbps', 'سعود الشريم (المكي)'], ['MaherAlMuaiqly128kbps', 'ماهر المعيقلي (المكي)'], ['Abdullaah_3awwaad_Al-Juhaynee_128kbps', 'عبدالله الجهني (المكي)'], ['Yasser_Ad-Dussary_128kbps', 'ياسر الدوسري (المكي)'], ['Hudhaify_128kbps', 'علي الحذيفي (المدني)'], ['Muhsin_Al_Qasim_192kbps', 'عبدالمحسن القاسم (المدني)'], ['Salah_Al_Budair_128kbps', 'صلاح البدير (المدني)'], ['Ali_Jaber_64kbps', 'علي جابر (المكي)']];
  const K_QURAN = 'td_v5_quran';
  let quranMetaP = null;
  const quranMeta = () => quranMetaP || (quranMetaP = fetch('https://api.alquran.cloud/v1/meta').then(r => r.json()).then(j => {
    const d = j.data, before = (a, s, y) => a.surah < s || (a.surah === s && a.ayah <= y);
    return d.surahs.references.map(x => { let pg = 1; d.pages.references.forEach((a, i) => { if (before(a, x.number, 1)) pg = i + 1; }); return { n: x.number, name: x.name, page: pg }; });
  }).catch(e => { quranMetaP = null; throw e; }));
  const pageAyat = {};
  const ayatOf = async (pg) => pageAyat[pg] || (pageAyat[pg] = (await (await fetch('https://api.alquran.cloud/v1/page/' + pg + '/quran-simple')).json()).data.ayahs.map(a => [a.surah.number, a.numberInSurah]));
  const dataUrl = (blob) => new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = no; f.readAsDataURL(blob); });
  // مشغّل واحد يستمر بعد إغلاق النافذة أو السبورة، ويعمل مع إطفاء الشاشة إن سمح المتصفح
  const qp = { audio: null, list: [], i: 0, page: 1, reciter: getState(K_QURAN + '_r') || RECITERS[0][0], times: 1, done: 0, turn: true, on: false, onChange: null };
  const q3 = (n) => String(n).padStart(3, '0');
  const qpState = () => { if (qp.onChange) qp.onChange(); quranMini(); };
  const qpPlayItem = () => {
    const it = qp.list[qp.i]; if (!it) return;
    qp.audio.src = 'https://everyayah.com/data/' + qp.reciter + '/' + q3(it[0]) + q3(it[1]) + '.mp3';
    qp.audio.play().catch(() => { qp.on = false; qpState(); });
    try { if (navigator.mediaSession) navigator.mediaSession.metadata = new MediaMetadata({ title: 'القرآن الكريم — صفحة ' + qp.page, artist: (RECITERS.find(r => r[0] === qp.reciter) || [])[1] || '' }); } catch (e) {}
    qpState();
  };
  async function qpStart(pg) {
    if (!qp.audio) {
      qp.audio = new Audio();
      qp.audio.addEventListener('ended', async () => {
        const it = qp.list[qp.i];
        if (it && !it[2] && ++qp.done < qp.times) return qpPlayItem();
        qp.done = 0; qp.i++;
        if (qp.i < qp.list.length) return qpPlayItem();
        if (qp.turn && qp.page < 604) return qpStart(qp.page + 1);
        qp.on = false; qpState();
      });
      qp.audio.addEventListener('error', () => { qp.on = false; qpState(); showToast('تعذر تشغيل التلاوة، تحقق من الإنترنت', 'warn'); });
      try { const m = navigator.mediaSession; m.setActionHandler('play', () => qpToggle()); m.setActionHandler('pause', () => qpToggle()); m.setActionHandler('nexttrack', () => qpStart(Math.min(604, qp.page + 1))); m.setActionHandler('previoustrack', () => qpStart(Math.max(1, qp.page - 1))); } catch (e) {}
    }
    try {
      const ayat = await ayatOf(pg);
      qp.page = pg; qp.i = 0; qp.done = 0; qp.on = true;
      // البسملة قبل أول كل سورة عدا الفاتحة (هي آيتها الأولى) والتوبة
      qp.list = []; ayat.forEach(([su, ay]) => { if (ay === 1 && su !== 1 && su !== 9) qp.list.push([1, 1, true]); qp.list.push([su, ay]); });
      qpPlayItem();
    } catch (e) { showToast('تعذر جلب آيات الصفحة، تحقق من الإنترنت', 'warn'); }
  }
  function qpToggle() { if (!qp.audio || !qp.list.length) return; if (qp.audio.paused) { qp.on = true; qp.audio.play().catch(() => {}); } else { qp.on = false; qp.audio.pause(); } qpState(); }
  function qpStop() { if (qp.audio) { qp.audio.pause(); qp.audio.removeAttribute('src'); } qp.on = false; qp.list = []; qpState(); }
  function quranMini() {
    let m = document.getElementById('td-quran-mini');
    const need = qp.list.length && !document.querySelector('#td-board [data-win="quran"]');
    if (!need) { if (m) m.remove(); return; }
    if (!m) {
      m = document.createElement('div'); m.id = 'td-quran-mini'; m.dir = 'rtl';
      m.style.cssText = 'position:fixed;bottom:74px;right:14px;z-index:2147483647;display:flex;gap:8px;align-items:center;background:#0b5563;color:#fff;border-radius:99px;padding:6px 14px;font:700 13px Tahoma;box-shadow:0 8px 24px rgba(0,0,0,.3);';
      m.addEventListener('click', (e) => { const b = e.target.closest('[data-q]'); if (b) { if (b.dataset.q === 'stop') qpStop(); else qpToggle(); } });
      document.body.appendChild(m);
    }
    const st = 'border:0;background:rgba(255,255,255,.2);color:#fff;border-radius:50%;width:28px;height:28px;cursor:pointer;';
    m.innerHTML = '<span>📖 صفحة ' + qp.page + '</span><button type="button" data-q="toggle" aria-label="إيقاف مؤقت أو متابعة" style="' + st + '">' + (qp.on ? '❚❚' : '▶') + '</button><button type="button" data-q="stop" aria-label="إنهاء التلاوة" style="' + st + '">■</button>';
  }
  // ---------- المصحف: صفحات متجهة بمواضع الآيات (مصحف المدينة 1441هـ) مع التفسير ----------
  // مواضع الآيات على صور الصفحات (بالألف من عرض الصفحة وارتفاعها)، مشتقة من quran-ws/quran-svg (CC BY 4.0)
  // لكل آية: السورة، الآية، ثم مستطيلاتها (x1,y1,x2,y2)
  const AYAH_POS = '1,1,364,336,636,386;1,2,318,386,687,430;1,3,520,430,744,474;1,4,265,430,520,474;1,5,360,474,744,520;1,6,255,474,743,568;1,7,267,518,689,656|2,1,617,381,692,424;2,2,311,381,735,473;2,3,263,424,740,524;2,4,262,472,741,567;2,5,320,564,678,658|2,6,89,53,910,118,707,118,910,186;2,7,89,118,707,186,292,186,910,237;2,8,89,186,292,237,89,237,910,298;2,9,89,298,910,350,664,350,910,414;2,10,89,350,664,414,272,414,910,476;2,11,89,414,272,476,226,476,910,527;2,12,89,476,226,527,300,527,910,585;2,13,89,527,300,585,89,585,910,640,221,640,910,703;2,14,89,640,221,703,89,703,910,758,463,758,910,822;2,15,89,758,463,822,549,822,910,877;2,16,89,822,549,877,89,877,910,945|2,17,84,52,915,114,177,114,915,181;2,18,84,114,177,181,497,181,915,238;2,19,84,181,497,238,84,238,915,291,250,291,915,351;2,20,84,291,250,351,84,351,915,472,601,472,915,526;2,21,84,472,601,526,313,526,915,584;2,22,84,526,313,584,84,584,915,699,733,699,915,763;2,23,84,699,733,763,84,763,915,818,640,818,915,877;2,24,84,818,640,877,84,877,915,944|2,25,89,52,909,232,190,232,909,297;2,26,89,232,190,297,89,297,909,524,602,524,909,585;2,27,89,524,602,585,89,585,909,640,267,640,909,699;2,28,89,640,267,699,89,699,909,763,320,763,909,823;2,29,89,763,320,823,89,823,909,942|2,30,84,54,914,182,176,182,914,238;2,31,84,182,176,238,84,238,914,290,275,290,914,352;2,32,84,290,275,352,222,352,914,413;2,33,84,352,222,413,84,413,914,533,553,533,914,593;2,34,84,533,553,593,163,593,914,644;2,35,84,593,163,644,84,644,914,699,191,699,914,760;2,36,84,699,191,760,84,760,914,815,175,815,914,883;2,37,84,815,175,883,84,883,914,944|2,38,89,55,910,121,284,121,910,180;2,39,89,121,284,180,89,180,910,237;2,40,89,237,910,296,444,296,910,355;2,41,89,296,444,355,89,355,910,413,512,413,910,473;2,42,89,413,512,473,564,473,910,529;2,43,89,473,564,529,470,529,910,585;2,44,89,529,470,585,89,585,910,642;2,45,89,642,910,701;2,46,89,701,910,760;2,47,89,760,910,820,669,820,910,880;2,48,89,820,669,880,89,880,910,945|2,49,84,52,913,180,584,180,913,234;2,50,84,180,584,234,335,234,913,290;2,51,84,234,335,290,84,290,913,351;2,52,84,351,913,410;2,53,84,410,913,468;2,54,84,468,913,638,737,638,913,699;2,55,84,638,737,699,251,699,913,759;2,56,84,699,251,759,350,759,913,816;2,57,84,759,350,816,84,816,913,942|2,58,89,52,909,168,284,168,909,232;2,59,89,168,284,232,89,232,909,288,297,288,909,352;2,60,89,288,297,352,89,352,909,524;2,61,89,524,909,943|2,62,84,52,914,174,263,174,914,237;2,63,84,174,263,237,84,237,914,289,248,289,914,349;2,64,84,289,248,349,84,349,914,404,711,404,914,469;2,65,84,404,711,469,417,469,914,524;2,66,84,469,417,524,226,524,914,581;2,67,84,524,226,581,84,581,914,698;2,68,84,698,914,816,721,816,914,874;2,69,84,816,721,874,84,874,914,937|2,70,89,55,909,121,542,121,909,179;2,71,89,121,542,179,89,179,909,235,160,235,909,296;2,72,89,235,160,296,89,296,909,357;2,73,89,357,909,414,492,414,909,471;2,74,89,414,492,471,89,471,909,653;2,75,89,653,909,765,695,765,909,820;2,76,89,765,695,820,89,820,909,946|2,77,84,53,914,118;2,78,84,118,914,175,670,175,914,235;2,79,84,175,670,235,84,235,914,351;2,80,84,351,914,462,388,462,914,527;2,81,84,462,388,527,84,527,914,582,621,582,914,642;2,82,84,582,621,642,249,642,914,709;2,83,84,642,249,709,84,709,914,944|2,84,89,53,910,177;2,85,89,177,910,526,531,526,910,588;2,86,89,526,531,588,89,588,910,643;2,87,89,643,910,822,266,822,910,877;2,88,89,822,266,877,89,877,910,942|2,89,84,52,914,232;2,90,84,232,914,413;2,91,84,413,914,580,692,580,914,640;2,92,84,580,692,640,161,640,914,697;2,93,84,640,161,697,84,697,914,939|2,94,89,52,910,114,161,114,910,177;2,95,89,114,161,177,89,177,910,237;2,96,89,237,910,352,212,352,910,409;2,97,89,352,212,409,89,409,910,526;2,98,89,526,910,583,283,583,910,643;2,99,89,583,283,643,89,643,910,702;2,100,89,702,910,753,664,753,910,818;2,101,89,753,664,818,89,818,910,943|2,102,84,52,913,528,415,528,913,584;2,103,84,528,415,584,84,584,913,642;2,104,84,642,913,695,212,695,913,758;2,105,84,695,212,758,84,758,913,943|2,106,89,53,910,123,277,123,910,176;2,107,89,123,277,176,89,176,910,230,550,230,910,298;2,108,89,230,550,298,89,298,910,352,517,352,910,410;2,109,89,352,517,410,89,410,910,585,754,585,910,644;2,110,89,585,754,644,89,644,910,700,746,700,910,759;2,111,89,700,746,759,89,759,910,819,682,819,910,878;2,112,89,819,682,878,89,878,910,944|2,113,84,52,914,233,291,233,914,293;2,114,84,233,291,293,84,293,914,407,264,407,914,467;2,115,84,407,264,467,84,467,914,526;2,116,84,526,914,581,452,581,914,642;2,117,84,581,452,642,190,642,914,703;2,118,84,642,190,703,84,703,914,815,272,815,914,872;2,119,84,815,272,872,84,872,914,941|2,120,89,53,910,179,189,179,910,237;2,121,89,179,189,237,89,237,910,292,472,292,910,354;2,122,89,292,472,354,246,354,910,413;2,123,89,354,246,413,89,413,910,470,534,470,910,530;2,124,89,470,534,530,89,530,910,585,506,585,910,648;2,125,89,585,506,648,89,648,910,766;2,126,89,766,910,944|2,127,84,52,915,115,421,115,915,175;2,128,84,115,421,175,84,175,915,234,516,234,915,294;2,129,84,234,516,294,84,294,915,351,353,351,915,410;2,130,84,351,353,410,84,410,915,465,394,465,915,524;2,131,84,465,394,524,455,524,915,584;2,132,84,524,455,584,84,584,915,643,561,643,915,701;2,133,84,643,561,701,84,701,915,814,525,814,915,875;2,134,84,814,525,875,84,875,915,943|2,135,89,56,910,118,428,118,910,186;2,136,89,118,428,186,89,186,910,355;2,137,89,355,910,473;2,138,89,473,910,524,682,524,910,587;2,139,89,524,682,587,89,587,910,644;2,140,89,644,910,812,588,812,910,883;2,141,89,812,588,883,89,883,910,945|2,142,84,54,915,179,709,179,915,236;2,143,84,179,709,236,84,236,915,468,536,468,915,528;2,144,84,468,536,528,84,528,915,703,568,703,915,768;2,145,84,703,568,768,84,768,915,946|2,146,89,52,908,117,180,117,908,179;2,147,89,117,180,179,357,179,908,233;2,148,89,179,357,233,89,233,908,289,362,289,908,350;2,149,89,289,362,350,89,350,908,408,424,408,908,473;2,150,89,408,424,473,89,473,908,642,609,642,908,707;2,151,89,642,609,707,89,707,908,756,398,756,908,818;2,152,89,756,398,818,399,818,908,877;2,153,89,818,399,877,89,877,908,944|2,154,84,53,913,120,647,120,913,186;2,155,84,120,647,186,84,186,913,238;2,156,84,238,913,293;2,157,84,293,913,353,589,353,913,410;2,158,84,353,589,410,84,410,913,473,256,473,913,531;2,159,84,473,256,531,84,531,913,644;2,160,84,644,913,703,548,703,913,760;2,161,84,703,548,760,84,760,913,820;2,162,84,820,913,876;2,163,84,876,913,944|2,164,89,52,909,297,277,297,909,351;2,165,89,297,277,351,89,351,909,526;2,166,89,526,909,584,466,584,909,644;2,167,89,584,466,644,89,644,909,765;2,168,89,765,909,817,301,817,909,882;2,169,89,817,301,882,89,882,909,944|2,170,84,52,915,171,683,171,915,235;2,171,84,171,683,235,84,235,915,297;2,172,84,297,915,350,250,350,915,407;2,173,84,350,250,407,84,407,915,527,657,527,915,583;2,174,84,527,657,583,84,583,915,702,343,702,915,758;2,175,84,702,343,758,84,758,915,814,559,814,915,875;2,176,84,814,559,875,84,875,915,942|2,177,89,52,911,409,456,409,911,469;2,178,89,409,456,469,89,469,911,644,500,644,911,701;2,179,89,644,500,701,454,701,911,758;2,180,89,701,454,758,89,758,911,818,437,818,911,877;2,181,89,818,437,877,89,877,911,943|2,182,84,52,914,122,454,122,914,175;2,183,84,122,454,175,84,175,914,230,570,230,914,291;2,184,84,230,570,291,84,291,914,466;2,185,84,466,914,758,292,758,914,816;2,186,84,758,292,816,84,816,914,943|2,187,89,52,910,467,286,467,910,528;2,188,89,467,286,528,89,528,910,646;2,189,89,646,910,821,535,821,910,880;2,190,89,821,535,880,89,880,910,945|2,191,84,53,915,179,256,179,915,237;2,192,84,179,256,237,567,237,915,294;2,193,84,237,567,294,250,294,915,357;2,194,84,294,250,357,84,357,915,476,730,476,915,532;2,195,84,476,730,532,418,532,915,593;2,196,84,532,418,593,84,593,915,946|2,197,89,52,910,240,452,240,910,294;2,198,89,240,452,294,89,294,910,464,579,464,910,524;2,199,89,464,579,524,89,524,910,583;2,200,89,583,910,760;2,201,89,760,910,814,222,814,910,876;2,202,89,814,222,876,89,876,910,941|2,203,84,52,913,237;2,204,84,237,913,348;2,205,84,348,913,403,398,403,913,464;2,206,84,403,398,464,84,464,913,524,712,524,913,584;2,207,84,524,712,584,320,584,913,639;2,208,84,584,320,639,84,639,913,697,364,697,913,763;2,209,84,697,364,763,84,763,913,816;2,210,84,816,913,937|2,211,89,52,908,124,181,124,908,175;2,212,89,124,181,175,89,175,908,293;2,213,89,293,908,585,568,585,908,642;2,214,89,585,568,642,89,642,908,760,497,760,908,816;2,215,89,760,497,816,89,816,908,941|2,216,84,52,913,173,363,173,913,237;2,217,84,173,363,237,84,237,913,587,465,587,913,642;2,218,84,587,465,642,84,642,913,704,540,704,913,762;2,219,84,704,540,762,84,762,913,944|2,220,89,53,908,243;2,221,89,243,908,532;2,222,89,532,908,706;2,223,89,706,908,819,698,819,908,878;2,224,89,819,698,878,89,878,908,946|2,225,84,53,914,121,510,121,914,177;2,226,84,121,510,177,254,177,914,236;2,227,84,177,254,236,497,236,914,299;2,228,84,236,497,299,84,299,914,477,266,477,914,528;2,229,84,477,266,528,84,528,914,762,685,762,914,820;2,230,84,762,685,820,84,820,914,945|2,231,89,52,908,292,153,292,908,355;2,232,89,292,153,355,89,355,908,527,570,527,908,583;2,233,89,527,570,583,89,583,908,943|2,234,84,52,915,235;2,235,84,235,915,522,574,522,915,589;2,236,84,522,574,589,84,589,915,701,677,701,915,760;2,237,84,701,677,760,84,760,915,944|2,238,89,52,910,114,735,114,910,177;2,239,89,114,735,177,89,177,910,234;2,240,89,234,910,415,341,415,910,470;2,241,89,415,341,470,353,470,910,527;2,242,89,470,353,527,240,527,910,583;2,243,89,527,240,583,89,583,910,759;2,244,153,759,910,819;2,245,89,759,153,819,89,819,910,944|2,246,84,52,913,349,239,349,913,406;2,247,84,349,239,406,84,406,913,703;2,248,84,703,913,937|2,249,89,53,908,473,659,473,908,526;2,250,89,473,659,526,89,526,908,593,469,593,908,646;2,251,89,593,469,646,89,646,908,825,496,825,908,881;2,252,89,825,496,881,89,881,908,941|2,253,84,53,913,348,494,348,913,412;2,254,84,348,494,412,84,412,913,465,360,465,913,526;2,255,84,465,360,526,84,526,913,764,584,764,913,818;2,256,84,764,584,818,84,818,913,940|2,257,89,53,910,237,661,237,910,298;2,258,89,237,661,298,89,298,910,471,233,471,910,526;2,259,89,471,233,526,89,526,910,943|2,260,84,52,915,293;2,261,84,293,915,416,326,416,915,466;2,262,84,416,326,466,84,466,915,590,744,590,915,641;2,263,84,590,744,641,398,641,915,701;2,264,84,641,398,701,84,701,915,943|2,265,89,53,910,236,476,236,910,293;2,266,89,236,476,293,89,293,910,466,192,466,910,523;2,267,89,466,192,523,89,523,910,699,753,699,910,769;2,268,89,699,753,769,89,769,910,817;2,269,89,817,910,943|2,270,84,53,915,117,258,117,915,177;2,271,84,117,258,177,84,177,915,291,209,291,915,352;2,272,84,291,209,352,84,352,915,524,513,524,915,584;2,273,84,524,513,584,84,584,915,758,461,758,915,817;2,274,84,758,461,817,84,817,915,943|2,275,89,52,910,291,194,291,910,354;2,276,89,291,194,354,89,354,910,415;2,277,89,415,910,529,570,529,910,587;2,278,89,529,570,587,299,587,910,648;2,279,89,587,299,648,89,648,910,707,268,707,910,761;2,280,89,707,268,761,89,761,910,817,502,817,910,878;2,281,89,817,502,878,89,878,910,946|2,282,84,52,913,942|2,283,89,55,911,239,359,239,911,295;2,284,89,239,359,295,89,295,911,412,466,412,911,471;2,285,89,412,466,471,89,471,911,586,226,586,911,645;2,286,89,586,226,645,89,645,911,946|3,1,804,173,917,235;3,2,363,173,804,235;3,3,84,173,363,235,147,235,917,295;3,4,84,235,147,295,84,295,917,351,308,351,917,412;3,5,84,351,308,412,341,412,917,472;3,6,84,412,341,472,151,472,917,531;3,7,84,472,151,531,84,531,917,758,409,758,917,819;3,8,84,758,409,819,156,819,917,877;3,9,84,819,156,877,84,877,917,943|3,10,89,53,910,119,312,119,910,178;3,11,89,119,312,178,89,178,910,235,391,235,910,294;3,12,89,235,391,294,89,294,910,354;3,13,89,354,910,529,489,529,910,589;3,14,89,529,489,589,89,589,910,703,177,703,910,766;3,15,89,703,177,766,89,766,910,944|3,16,84,52,914,116,555,116,914,176;3,17,84,116,555,176,244,176,914,234;3,18,84,176,244,234,84,234,914,292,237,292,914,353;3,19,84,292,237,353,84,353,914,474,284,474,914,525;3,20,84,474,284,525,84,525,914,699;3,21,84,699,914,817,444,817,914,877;3,22,84,817,444,877,84,877,914,942|3,23,89,52,909,176;3,24,89,176,909,232,356,232,909,293;3,25,89,232,356,293,89,293,909,350,648,350,909,407;3,26,89,350,648,407,89,407,909,464,256,464,909,526;3,27,89,464,256,526,89,526,909,648;3,28,89,648,909,757,146,757,909,814;3,29,89,757,146,814,89,814,909,941|3,30,84,52,914,170,448,170,914,231;3,31,84,170,448,231,84,231,914,288,757,288,914,350;3,32,84,288,757,350,672,350,914,408;3,33,84,350,672,408,493,408,914,468;3,34,84,408,493,468,681,468,914,525;3,35,84,468,681,525,84,525,914,592;3,36,84,592,914,700,420,700,914,762;3,37,84,700,420,762,84,762,914,945|3,38,89,52,911,118,506,118,911,186;3,39,89,118,506,186,89,186,911,238,224,238,911,293;3,40,89,238,224,293,89,293,911,352,442,352,911,409;3,41,89,352,442,409,89,409,911,472,237,472,911,532;3,42,89,472,237,532,89,532,911,583,575,583,911,644;3,43,89,583,575,644,547,644,911,699;3,44,89,644,547,699,89,699,911,764,385,764,911,823;3,45,89,764,385,823,89,823,911,942|3,46,84,52,915,116;3,47,84,116,915,234;3,48,84,234,915,291;3,49,84,291,915,583;3,50,84,583,915,700,537,700,915,762;3,51,84,700,537,762,522,762,915,815;3,52,84,762,522,815,84,815,915,942|3,53,89,53,911,121,723,121,911,178;3,54,89,121,723,178;3,55,89,178,911,351,351,351,911,410;3,56,89,351,351,410,89,410,911,467,680,467,911,527;3,57,89,467,680,527,277,527,911,592;3,58,89,527,277,592,275,592,911,643;3,59,89,592,275,643,89,643,911,708,700,708,911,762;3,60,89,708,700,762;3,61,89,762,911,945|3,62,84,54,915,119,638,119,915,178;3,63,84,119,638,178;3,64,84,178,915,352,646,352,915,410;3,65,84,352,646,410,84,410,915,471;3,66,84,471,915,592,649,592,915,644;3,67,84,592,649,644,84,644,915,703;3,68,84,703,915,763,498,763,915,821;3,69,84,763,498,821,191,821,915,877;3,70,84,821,191,877,84,877,915,944|3,71,89,52,910,121,664,121,910,177;3,72,89,121,664,177,89,177,910,235,628,235,910,294;3,73,89,235,628,294,89,294,910,411,685,411,910,470;3,74,89,411,685,470,734,470,910,528;3,75,89,470,734,528,89,528,910,702;3,76,89,702,910,759;3,77,89,759,910,942|3,78,84,53,914,234,647,234,914,300;3,79,84,234,647,300,84,300,914,410,344,410,914,469;3,80,84,410,344,469,84,469,914,529,616,529,914,584;3,81,84,529,616,584,84,584,914,768,604,768,914,816;3,82,84,768,604,816,692,816,914,877;3,83,84,816,692,877,84,877,914,942|3,84,89,53,911,238,573,238,911,302;3,85,89,238,573,302,235,302,911,353;3,86,89,302,235,353,89,353,911,470,668,470,911,529;3,87,89,470,668,529,407,529,911,585;3,88,89,529,407,585,390,585,911,645;3,89,89,585,390,645,236,645,911,702;3,90,89,645,236,702,89,702,911,759,533,759,911,819;3,91,89,759,533,819,89,819,911,944|3,92,84,52,913,117,590,117,913,178;3,93,84,117,590,178,84,178,913,293;3,94,84,293,913,353,654,353,913,409;3,95,84,353,654,409,510,409,913,476;3,96,84,409,510,476,427,476,913,528;3,97,84,476,427,528,84,528,913,645;3,98,84,645,913,701,605,701,913,758;3,99,84,701,605,758,84,758,913,818,597,818,913,878;3,100,84,818,597,878,84,878,913,943|3,101,89,52,910,180;3,102,89,180,910,231,717,231,910,293;3,103,89,231,717,293,89,293,910,467,715,467,910,526;3,104,89,467,715,526,89,526,910,588;3,105,89,588,910,649,458,649,910,701;3,106,89,649,458,701,89,701,910,755,370,755,910,816;3,107,89,755,370,816,269,816,910,880;3,108,89,816,269,880,89,880,910,943|3,109,84,52,915,117;3,110,84,117,915,291,662,291,915,356;3,111,84,291,662,356,322,356,915,411;3,112,84,356,322,411,84,411,915,583,223,583,915,640;3,113,84,583,223,640,84,640,915,700,421,700,915,768;3,114,84,700,421,768,84,768,915,818,154,818,915,875;3,115,84,818,154,875,84,875,915,939|3,116,89,52,910,181;3,117,89,181,910,290,285,290,910,349;3,118,89,290,285,349,89,349,910,524;3,119,89,524,910,707,708,707,910,758;3,120,89,707,708,758,89,758,910,817,363,817,910,874;3,121,89,817,363,874,89,874,910,941|3,122,84,53,913,120,537,120,913,179;3,123,84,120,537,179,382,179,913,235;3,124,84,179,382,235,84,235,913,295,746,295,913,354;3,125,84,295,746,354,84,354,913,411;3,126,84,411,913,469,262,469,913,527;3,127,84,469,262,527,84,527,913,585;3,128,84,585,913,648,732,648,913,701;3,129,84,648,732,701,193,701,913,759;3,130,84,701,193,759,84,759,913,818,464,818,913,876;3,131,84,818,464,876,705,876,913,943;3,132,84,876,705,943|3,133,89,53,910,119,339,119,910,177;3,134,89,119,339,177,89,177,910,232,372,232,910,296;3,135,89,232,372,296,89,296,910,410,538,410,910,468;3,136,89,410,538,468,89,468,910,527,660,527,910,583;3,137,89,527,660,583,89,583,910,642;3,138,89,642,910,699;3,139,89,699,910,758;3,140,89,758,910,940|3,141,143,53,915,120;3,142,84,53,143,120,84,120,915,173,530,173,915,233;3,143,84,173,530,233,260,233,915,296;3,144,84,233,260,296,84,296,915,409,298,409,915,467;3,145,84,409,298,467,84,467,915,587,513,587,915,646;3,146,84,587,513,646,84,646,915,709,375,709,915,760;3,147,84,709,375,760,84,760,915,821,405,821,915,877;3,148,84,821,405,877,84,877,915,942|3,149,89,53,911,179;3,150,208,179,911,237;3,151,89,179,208,237,89,237,911,353,508,353,911,411;3,152,89,353,508,411,89,411,911,707;3,153,89,707,911,945|3,154,84,52,914,470,457,470,914,533;3,155,84,470,457,533,84,533,914,583,188,583,914,642;3,156,84,583,188,642,84,642,914,820,417,820,914,877;3,157,84,820,417,877,84,877,914,944|3,158,360,52,910,118;3,159,89,52,360,118,89,118,910,235,349,235,910,292;3,160,89,235,349,292,89,292,910,346,376,346,910,413;3,161,89,346,376,413,89,413,910,471,413,471,910,526;3,162,89,471,413,526,89,526,910,586;3,163,177,586,910,646;3,164,89,586,177,646,89,646,910,758,196,758,910,816;3,165,89,758,196,816,89,816,910,941|3,166,84,54,915,120;3,167,84,120,915,297,475,297,915,356;3,168,84,297,475,356,84,356,915,410,583,410,915,472;3,169,84,410,583,472,351,472,915,527;3,170,84,472,351,527,84,527,915,585,284,585,915,644;3,171,84,585,284,644,84,644,915,702,711,702,915,760;3,172,84,702,711,760,84,760,915,825;3,173,84,825,915,945|3,174,89,57,910,121,388,121,910,184;3,175,89,121,388,184,89,184,910,238;3,176,89,238,910,354,754,354,910,412;3,177,89,354,754,412,510,412,910,467;3,178,89,412,510,467,89,467,910,529,656,529,910,583;3,179,89,529,656,583,89,583,910,701,250,701,910,755;3,180,89,701,250,755,89,755,910,937|3,181,84,54,915,183,508,183,915,237;3,182,84,183,508,237,411,237,915,297;3,183,84,237,411,297,84,297,915,476;3,184,84,476,915,528,287,528,915,588;3,185,84,528,287,588,84,588,915,712,352,712,915,762;3,186,84,712,352,762,84,762,915,946|3,187,89,53,910,177,487,177,910,236;3,188,89,177,487,236,89,236,910,293,257,293,910,352;3,189,89,293,257,352,181,352,910,413;3,190,89,352,181,413,89,413,910,471,620,471,910,528;3,191,89,471,620,528,89,528,910,643;3,192,89,643,910,703,737,703,910,762;3,193,89,703,737,762,89,762,910,819,462,819,910,878;3,194,89,819,462,878,89,878,910,944|3,195,84,55,914,349,643,349,914,410;3,196,84,349,643,410,754,410,914,472;3,197,84,410,754,472;3,198,84,472,914,585,340,585,914,645;3,199,84,585,340,645,84,645,914,823,555,823,914,878;3,200,84,823,555,878,84,878,914,943|4,1,89,173,905,292,478,292,905,352;4,2,89,292,478,352,89,352,905,413;4,3,89,413,905,526,607,526,905,586;4,4,89,526,607,586,341,586,905,646;4,5,89,586,341,646,89,646,905,705,714,705,905,764;4,6,89,705,714,764,89,764,905,946|4,7,84,52,915,174,711,174,915,234;4,8,84,174,711,234,84,234,915,291;4,9,84,291,915,349,168,349,915,410;4,10,84,349,168,410,84,410,915,465,379,465,915,524;4,11,84,465,379,524,84,524,915,941|4,12,89,52,910,646,653,646,910,708;4,13,89,646,653,708,89,708,910,817;4,14,89,817,910,944|4,15,84,54,915,237;4,16,84,237,915,355;4,17,84,355,915,473,430,473,915,526;4,18,84,473,430,526,84,526,915,643,335,643,915,701;4,19,84,643,335,701,84,701,915,942|4,20,89,53,911,176,549,176,911,235;4,21,89,176,549,235,89,235,911,300;4,22,89,300,911,409,728,409,911,469;4,23,89,409,728,469,89,469,911,942|4,24,84,52,913,355,722,355,913,410;4,25,84,355,722,410,84,410,913,819;4,26,84,819,913,945|4,27,89,52,910,119,363,119,910,176;4,28,89,119,363,176,381,176,910,232;4,29,89,176,381,232,89,232,910,355,412,355,910,405;4,30,89,355,412,405,89,405,910,462,760,462,910,522;4,31,89,462,760,522,89,522,910,583;4,32,89,583,910,758,743,758,910,816;4,33,89,758,743,816,89,816,910,938|4,34,84,52,915,352,438,352,915,409;4,35,84,352,438,409,84,409,915,526,744,526,915,584;4,36,84,526,744,584,84,584,915,759,343,759,915,814;4,37,84,759,343,814,84,814,915,942|4,38,89,52,910,178,775,178,910,237;4,39,89,178,775,237,334,237,910,292;4,40,89,237,334,292,89,292,910,347,649,347,910,413;4,41,89,347,649,413,397,413,910,466;4,42,89,413,397,466,89,466,910,525,690,525,910,583;4,43,89,525,690,583,89,583,910,817,524,817,910,874;4,44,89,817,524,874,89,874,910,942|4,45,84,52,914,116;4,46,84,116,914,352,717,352,914,408;4,47,84,352,717,408,84,408,914,525,680,525,914,583;4,48,84,525,680,583,84,583,914,643;4,49,84,643,914,702,597,702,914,758;4,50,84,702,597,758,505,758,914,817;4,51,84,758,505,817,84,817,914,942|4,52,89,52,908,122;4,53,146,122,908,176;4,54,89,122,146,176,89,176,908,292;4,55,89,292,908,350;4,56,89,350,908,468,662,468,908,525;4,57,89,468,662,525,89,525,908,583,341,583,908,645;4,58,89,583,341,645,89,645,908,757,767,757,908,815;4,59,89,757,767,815,89,815,908,940|4,60,84,53,915,236,636,236,915,295;4,61,84,236,636,295,84,295,915,349,706,349,915,410;4,62,84,349,706,410,84,410,915,468,570,468,915,527;4,63,84,468,570,527,84,527,915,585,533,585,915,643;4,64,84,585,533,643,84,643,915,756,417,756,915,819;4,65,84,756,417,819,84,819,915,943|4,66,89,52,910,176,317,176,910,234;4,67,89,176,317,234,534,234,910,292;4,68,89,234,534,292;4,69,89,292,910,409,507,409,910,469;4,70,89,409,507,469,666,469,910,529;4,71,89,469,666,529,418,529,910,584;4,72,89,529,418,584,89,584,910,642,628,642,910,702;4,73,89,642,628,702,89,702,910,756,576,756,910,820;4,74,89,756,576,820,89,820,910,944|4,75,84,52,913,231;4,76,84,231,913,352,684,352,913,407;4,77,84,352,684,407,84,407,913,588,261,588,913,643;4,78,84,588,261,643,84,643,913,813,761,813,913,875;4,79,84,813,761,875,84,875,913,941|4,80,89,53,907,122,624,122,907,181;4,81,89,122,624,181,89,181,907,296;4,82,89,296,907,352,428,352,907,411;4,83,89,352,428,411,89,411,907,584;4,84,89,584,907,699,644,699,907,760;4,85,89,699,644,760,89,760,907,826,471,826,907,881;4,86,89,826,471,881,89,881,907,943|4,87,84,52,913,118,473,118,913,181;4,88,84,118,473,181,84,181,913,240,288,240,913,295;4,89,84,240,288,295,84,295,913,412,231,412,913,468;4,90,84,412,231,468,84,468,913,701;4,91,84,701,913,942|4,92,89,52,910,467,556,467,910,524;4,93,89,467,556,524,89,524,910,578,326,578,910,640;4,94,89,578,326,640,89,640,910,941|4,95,84,53,915,233,381,233,915,294;4,96,84,233,381,294,467,294,915,350;4,97,84,294,467,350,84,350,915,467,532,467,915,528;4,98,84,467,532,528,84,528,915,583;4,99,185,583,915,645;4,100,84,583,185,645,84,645,915,764,296,764,915,815;4,101,84,764,296,815,84,815,915,941|4,102,89,52,910,527;4,103,89,527,910,645,304,645,910,700;4,104,89,645,304,700,89,700,910,813,662,813,910,877;4,105,89,813,662,877,89,877,910,942|4,106,233,53,914,122;4,107,84,53,233,122,84,122,914,180,664,180,914,235;4,108,84,180,664,235,84,235,914,295,314,295,914,352;4,109,84,295,314,352,84,352,914,409,264,409,914,469;4,110,84,409,264,469,84,469,914,532,736,532,914,585;4,111,84,532,736,585,498,585,914,643;4,112,84,585,498,643,84,643,914,709;4,113,84,709,914,944|4,114,89,53,910,176,166,176,910,235;4,115,89,176,166,235,89,235,910,354,735,354,910,410;4,116,89,354,735,410,89,410,910,470,747,470,910,526;4,117,89,470,747,526,562,526,910,585;4,118,89,526,562,585,456,585,910,643;4,119,89,585,456,643,89,643,910,763,269,763,910,817;4,120,89,763,269,817,209,817,910,876;4,121,89,817,209,876,89,876,910,943|4,122,84,52,913,174,365,174,913,234;4,123,84,174,365,234,84,234,913,293,197,293,913,350;4,124,84,293,197,350,84,350,913,414,166,414,913,466;4,125,84,414,166,466,84,466,913,521,166,521,913,582;4,126,84,521,166,582,84,582,913,649,718,649,913,701;4,127,84,649,718,701,84,701,913,940|4,128,89,54,909,235,433,235,909,294;4,129,89,235,433,294,89,294,909,409,627,409,909,471;4,130,89,409,627,471,396,471,909,527;4,131,89,471,396,527,89,527,909,700;4,132,89,700,909,758;4,133,89,758,909,818,562,818,909,878;4,134,89,818,562,878,89,878,909,942|4,135,84,52,914,232,187,232,914,293;4,136,84,232,187,293,84,293,914,472,659,472,914,524;4,137,84,472,659,524,84,524,914,588,750,588,914,646;4,138,193,588,750,646;4,139,84,588,193,646,84,646,914,702,365,702,914,757;4,140,84,702,365,757,84,757,914,943|4,141,89,53,910,291,753,291,910,352;4,142,89,291,753,352,89,352,910,408,661,408,910,469;4,143,89,408,661,469,264,469,910,530;4,144,89,469,264,530,89,530,910,585,147,585,910,645;4,145,89,585,147,645,89,645,910,703;4,146,89,703,910,823,468,823,910,876;4,147,89,823,468,876,89,876,910,942|4,148,84,52,915,118,584,118,915,175;4,149,84,118,584,175,369,175,915,234;4,150,84,175,369,234,84,234,915,353,591,353,915,409;4,151,84,353,591,409,494,409,915,468;4,152,84,409,494,468,84,468,915,527,411,527,915,583;4,153,84,527,411,583,84,583,915,762,297,762,915,817;4,154,84,762,297,817,84,817,915,941|4,155,89,52,908,176,563,176,908,239;4,156,89,176,563,239,735,239,908,299;4,157,89,239,735,299,89,299,908,415,655,415,908,468;4,158,89,415,655,468;4,159,89,468,908,528,416,528,908,588;4,160,89,528,416,588,89,588,908,643,764,643,908,703;4,161,89,643,764,703,161,703,908,762;4,162,89,703,161,762,89,762,908,940|4,163,84,52,914,233,567,233,914,291;4,164,84,233,567,291,84,291,914,360,687,360,914,412;4,165,84,360,687,412,84,412,914,470;4,166,84,470,914,529,400,529,914,585;4,167,84,529,400,585,218,585,914,647;4,168,84,585,218,647,84,647,914,699,756,699,914,763;4,169,84,699,756,763,595,763,914,818;4,170,84,763,595,818,84,818,914,943|4,171,89,52,910,350,347,350,910,409;4,172,89,350,347,409,89,409,910,525,662,525,910,583;4,173,89,525,662,583,89,583,910,697,268,697,910,759;4,174,89,697,268,759,89,759,910,819;4,175,89,819,910,942|4,176,84,52,913,351;5,1,84,465,913,588,661,588,913,646;5,2,84,588,661,646,84,646,913,945|5,3,89,52,910,413,285,413,910,468;5,4,89,413,285,468,89,468,910,641;5,5,89,641,910,942|5,6,84,53,913,533;5,7,84,533,913,641,616,641,913,701;5,8,84,641,616,701,84,701,913,817,454,817,913,876;5,9,84,817,454,876,84,876,913,943|5,10,89,52,909,118,702,118,909,175;5,11,89,118,702,175,89,175,909,293,656,293,909,352;5,12,89,293,656,352,89,352,909,643,326,643,909,707;5,13,89,643,326,707,89,707,909,942|5,14,84,52,913,234,458,234,913,294;5,15,84,234,458,294,84,294,913,476;5,16,84,476,913,585,293,585,913,648;5,17,84,585,293,648,84,648,913,944|5,18,89,52,909,231,475,231,909,293;5,19,89,231,475,293,89,293,909,413,677,413,909,468;5,20,89,413,677,468,89,468,909,526,307,526,909,583;5,21,89,526,307,583,89,583,909,645,362,645,909,701;5,22,89,645,362,701,89,701,909,760,502,760,909,817;5,23,89,760,502,817,89,817,909,944|5,24,84,52,913,118,279,118,913,177;5,25,84,118,279,177,84,177,913,235,680,235,913,293;5,26,84,235,680,293,84,293,913,350;5,27,84,350,913,476,399,476,913,524;5,28,84,476,399,524,84,524,913,584,664,584,913,644;5,29,84,584,664,644,240,644,913,699;5,30,84,644,240,699,84,699,913,764;5,31,84,764,913,941|5,32,89,52,910,295,178,295,910,350;5,33,89,295,178,350,89,350,910,583;5,34,89,583,910,643,474,643,910,699;5,35,89,643,474,699,89,699,910,759,534,759,910,817;5,36,89,759,534,817,89,817,910,942|5,37,84,52,915,120,558,120,915,173;5,38,84,120,558,173,84,173,915,235,707,235,915,295;5,39,84,235,707,295,319,295,915,348;5,40,84,295,319,348,84,348,915,402,237,402,915,468;5,41,84,402,237,468,84,468,915,941|5,42,89,52,910,240,437,240,910,291;5,43,89,240,437,291,89,291,910,346,388,346,910,408;5,44,89,346,388,408,89,408,910,638,254,638,910,697;5,45,89,638,254,697,89,697,910,938|5,46,84,52,914,232;5,47,84,232,914,293,298,293,914,351;5,48,84,293,298,351,84,351,914,641,383,641,914,700;5,49,84,641,383,700,84,700,914,819,239,819,914,876;5,50,84,819,239,876,84,876,914,941|5,51,89,54,911,179,731,179,911,236;5,52,89,179,731,236,89,236,911,299,336,299,911,352;5,53,89,299,336,352,89,352,911,408,478,408,911,469;5,54,89,408,478,469,89,469,911,644,771,644,911,701;5,55,89,644,771,701,399,701,911,757;5,56,89,701,399,757,329,757,911,818;5,57,89,757,329,818,89,818,911,943|5,58,84,53,913,117,710,117,913,177;5,59,84,117,710,177,84,177,913,236;5,60,84,236,913,354,449,354,913,414;5,61,84,354,449,414,84,414,913,471;5,62,84,471,913,531,423,531,913,585;5,63,84,531,423,585,84,585,913,644,722,644,913,706;5,64,84,644,722,706,84,706,913,945|5,65,89,52,908,116,292,116,908,180;5,66,89,116,292,180,89,180,908,292,336,292,908,349;5,67,89,292,336,349,89,349,908,470,668,470,908,528;5,68,89,470,668,528,89,528,908,644,418,644,908,701;5,69,89,644,418,701,89,701,908,759,242,759,908,817;5,70,89,759,242,817,89,817,908,941|5,71,84,52,915,176;5,72,84,176,915,349,547,349,915,409;5,73,84,349,547,409,84,409,915,526;5,74,84,526,915,584;5,75,84,584,915,707,561,707,915,760;5,76,84,707,561,760,141,760,915,817;5,77,84,760,141,817,84,817,915,943|5,78,89,52,910,175,677,175,910,232;5,79,89,175,677,232,421,232,910,290;5,80,89,232,421,290,89,290,910,406,662,406,910,463;5,81,89,406,662,463,89,463,910,524,561,524,910,581;5,82,89,524,561,581,89,581,910,755,515,755,910,817;5,83,89,755,515,817,89,817,910,940|5,84,84,53,913,120,491,120,913,182;5,85,84,120,491,182,84,182,913,237,661,237,913,293;5,86,84,237,661,293,574,293,913,352;5,87,84,293,574,352,84,352,913,409,682,409,913,467;5,88,84,409,682,467,364,467,913,525;5,89,84,467,364,525,84,525,913,815;5,90,84,815,913,941|5,91,89,53,911,180,427,180,911,234;5,92,89,180,427,234,89,234,911,294,666,294,911,359;5,93,89,294,666,359,89,359,911,465,679,465,911,526;5,94,89,465,679,526,89,526,911,588,196,588,911,645;5,95,89,588,196,645,89,645,911,943|5,96,84,53,914,179,650,179,914,236;5,97,84,179,650,236,84,236,914,350,681,350,914,411;5,98,84,350,681,411,647,411,914,475;5,99,84,411,647,475,552,475,914,529;5,100,84,475,552,529,84,529,914,586,568,586,914,641;5,101,84,586,568,641,84,641,914,758;5,102,215,758,914,819;5,103,84,758,215,819,84,819,914,942|5,104,89,53,910,173,577,173,910,235;5,105,89,173,577,235,89,235,910,293,470,293,910,352;5,106,89,293,470,352,89,352,910,585,228,585,910,643;5,107,89,585,228,643,89,643,910,762,240,762,910,818;5,108,89,762,240,818,89,818,910,943|5,109,84,54,914,118,507,118,914,179;5,110,84,118,507,179,84,179,914,589,625,589,914,648;5,111,84,589,625,648,84,648,914,708;5,112,84,708,914,821,689,821,914,882;5,113,84,821,689,882,84,882,914,946|5,114,89,52,910,171,661,171,910,235;5,115,89,171,661,235,89,235,910,291;5,116,89,291,910,470,251,470,910,527;5,117,89,470,251,527,89,527,910,644,530,644,910,702;5,118,89,644,530,702,405,702,910,760;5,119,89,702,405,760,89,760,910,818,144,818,910,874;5,120,89,818,144,874,89,874,910,941|6,1,84,173,917,232,236,232,917,294;6,2,84,232,236,294,84,294,917,351,729,351,917,411;6,3,84,351,729,411,458,411,917,472;6,4,84,411,458,472,338,472,917,532;6,5,84,472,338,532,84,532,917,590;6,6,84,590,917,766,739,766,917,824;6,7,84,766,739,824,315,824,917,883;6,8,84,824,315,883,84,883,917,947|6,9,89,52,909,118,733,118,909,179;6,10,89,118,733,179,233,179,909,238;6,11,89,179,233,238,89,238,909,294;6,12,89,294,909,411,191,411,909,467;6,13,89,411,191,467,144,467,909,529;6,14,89,467,144,529,89,529,909,643,493,643,909,714;6,15,89,643,493,714,548,714,909,767;6,16,89,714,548,767,568,767,909,820;6,17,89,767,568,820,89,820,909,880;6,18,89,880,909,943|6,19,84,53,913,237,751,237,913,297;6,20,84,237,751,297,401,297,913,358;6,21,84,297,401,358,272,358,913,410;6,22,84,358,272,410,84,410,913,469;6,23,84,469,913,530;6,24,84,530,913,585;6,25,84,585,913,760,736,760,913,819;6,26,84,760,736,819,550,819,913,879;6,27,84,819,550,879,84,879,913,945|6,28,89,53,910,116,644,116,910,176;6,29,89,116,644,176,703,176,910,236;6,30,89,176,703,236,89,236,910,296;6,31,89,296,910,409,407,409,910,472;6,32,89,409,407,472,89,472,910,528;6,33,89,528,910,594,317,594,910,643;6,34,89,594,317,643,89,643,910,761;6,35,89,761,910,944|6,36,84,52,914,117,722,117,914,177;6,37,84,117,722,177,153,177,914,235;6,38,84,177,153,235,84,235,914,353;6,39,84,353,914,410,149,410,914,468;6,40,84,410,149,468,84,468,914,525,480,525,914,584;6,41,84,525,480,584,286,584,914,647;6,42,84,584,286,647,84,647,914,703,699,703,914,760;6,43,84,703,699,760,174,760,914,817;6,44,84,760,174,817,84,817,914,944|6,45,89,52,908,118;6,46,89,118,908,237,568,237,908,302;6,47,89,237,568,302,153,302,908,352;6,48,89,302,153,352,89,352,908,412,408,412,908,470;6,49,89,412,408,470,366,470,908,526;6,50,89,470,366,526,89,526,908,646,654,646,908,702;6,51,89,646,654,702,89,702,908,770;6,52,89,770,908,945|6,53,84,52,914,117,165,117,914,178;6,54,84,117,165,178,84,178,914,349;6,55,84,349,914,408;6,56,84,408,914,530;6,57,84,530,914,644,643,644,914,698;6,58,84,644,643,698,258,698,914,760;6,59,84,698,258,760,84,760,914,941|6,60,89,52,910,179,487,179,910,236;6,61,89,179,487,236,89,236,910,289,520,289,910,354;6,62,89,289,520,354,390,354,910,408;6,63,89,354,390,408,89,408,910,467,513,467,910,527;6,64,89,467,513,527,648,527,910,582;6,65,89,527,648,582,89,582,910,640,190,640,910,703;6,66,89,640,190,703,219,703,910,762;6,67,89,703,219,762,531,762,910,816;6,68,89,762,531,816,89,816,910,941|6,69,84,52,913,115,510,115,913,173;6,70,84,115,510,173,84,173,913,407,352,407,913,471;6,71,84,407,352,471,84,471,913,639,159,639,913,698;6,72,84,639,159,698,175,698,913,756;6,73,84,698,175,756,84,756,913,940|6,74,89,52,910,117,443,117,910,182;6,75,89,117,443,182,89,182,910,233;6,76,89,233,910,288,521,288,910,350;6,77,89,288,521,350,89,350,910,410,710,410,910,469;6,78,89,410,710,469,89,469,910,529;6,79,89,529,910,580,371,580,910,642;6,80,89,580,371,642,89,642,910,755,661,755,910,815;6,81,89,755,661,815,89,815,910,941|6,82,84,52,913,120,641,120,913,177;6,83,84,120,641,177,84,177,913,243;6,84,84,243,913,412;6,85,84,412,913,472;6,86,84,472,913,533,737,533,913,587;6,87,84,533,737,587,414,587,913,648;6,88,84,587,414,648,84,648,913,701,726,701,913,761;6,89,84,701,726,761,84,761,913,817,677,817,913,879;6,90,84,817,677,879,84,879,913,945|6,91,89,52,910,291,736,291,910,346;6,92,89,291,736,346,89,346,910,404,297,404,910,466;6,93,89,404,297,466,89,466,910,704,311,704,910,758;6,94,89,704,311,758,89,758,910,937|6,95,84,52,914,122,309,122,914,176;6,96,84,122,309,176,84,176,914,232,658,232,914,297;6,97,84,232,658,297,84,297,914,352;6,98,84,352,914,415,370,415,914,469;6,99,84,415,370,469,84,469,914,703,586,703,914,758;6,100,84,703,586,758,84,758,914,821;6,101,84,821,914,941|6,102,89,54,910,120,452,120,910,181;6,103,89,120,452,181,304,181,910,237;6,104,89,181,304,237,89,237,910,297,468,297,910,356;6,105,89,297,468,356,192,356,910,411;6,106,89,356,192,411,89,411,910,472;6,107,89,472,910,528,492,528,910,588;6,108,89,528,492,588,89,588,910,707;6,109,89,707,910,820,667,820,910,884;6,110,89,820,667,884,89,884,910,943|6,111,84,52,914,175,495,175,914,242;6,112,84,175,495,242,84,242,914,346,731,346,914,408;6,113,84,346,731,408,325,408,914,466;6,114,84,408,325,466,84,466,914,583,376,583,914,644;6,115,84,583,376,644,84,644,914,698;6,116,84,698,914,769,269,769,914,818;6,117,84,769,269,818,189,818,914,881;6,118,84,818,189,881,84,881,914,941|6,119,89,52,910,238;6,120,89,238,910,294,375,294,910,352;6,121,89,294,375,352,89,352,910,469;6,122,89,469,910,584,346,584,910,645;6,123,89,584,346,645,89,645,910,703,284,703,910,758;6,124,89,703,284,758,89,758,910,943|6,125,84,52,914,236,671,236,914,293;6,126,84,236,671,293,433,293,914,355;6,127,84,293,433,355,305,355,914,417;6,128,84,355,305,417,84,417,914,583,309,583,914,642;6,129,84,583,309,642,84,642,914,699;6,130,84,699,914,941|6,131,89,54,908,121,692,121,908,177;6,132,89,121,692,177,509,177,908,239;6,133,89,177,509,239,89,239,908,354;6,134,236,354,908,415;6,135,89,354,236,415,89,415,908,527;6,136,89,527,908,702,208,702,908,763;6,137,89,702,208,763,89,763,908,944|6,138,84,52,913,240,698,240,913,296;6,139,84,240,698,296,84,296,913,412,755,412,913,467;6,140,84,412,755,467,84,467,913,526,489,526,913,585;6,141,84,526,489,585,84,585,913,764,309,764,913,819;6,142,84,764,309,819,84,819,913,943|6,143,89,52,909,236;6,144,89,236,909,469,260,469,909,525;6,145,89,469,260,525,89,525,909,704,488,704,909,757;6,146,89,704,488,757,89,757,909,940|6,147,84,52,915,115,455,115,915,175;6,148,84,115,455,175,84,175,915,352,427,352,915,405;6,149,84,352,427,405,438,405,915,464;6,150,84,405,438,464,84,464,915,580,170,580,915,642;6,151,84,580,170,642,84,642,915,939|6,152,89,53,909,293;6,153,89,293,909,415,742,415,909,473;6,154,89,415,742,473,89,473,909,532,660,532,909,585;6,155,89,532,660,585,515,585,909,643;6,156,89,585,515,643,89,643,909,700;6,157,89,700,909,942|6,158,84,53,913,236,684,236,913,293;6,159,84,236,684,293,84,293,913,352;6,160,84,352,913,410,347,410,913,471;6,161,84,410,347,471,84,471,913,526,668,526,913,584;6,162,84,526,668,584,700,584,913,648;6,163,84,584,700,648;6,164,84,648,913,764,358,764,913,819;6,165,84,764,358,819,84,819,913,944|7,1,765,173,913,243;7,2,89,173,765,243,384,243,913,294;7,3,89,243,384,294,89,294,913,352;7,4,89,352,913,406,751,406,913,469;7,5,89,406,751,469,620,469,913,539;7,6,89,469,620,539,705,539,913,587;7,7,89,539,705,587;7,8,89,587,913,647,696,647,913,704;7,9,89,647,696,704,335,704,913,760;7,10,89,704,335,760,89,760,913,827;7,11,89,827,913,945|7,12,84,53,913,122,621,122,913,181;7,13,84,122,621,181,475,181,913,240;7,14,84,181,475,240;7,15,556,240,913,297;7,16,84,240,556,297,594,297,913,353;7,17,84,297,594,353,151,353,913,412;7,18,84,353,151,412,84,412,913,472,748,472,913,526;7,19,84,472,748,526,210,526,913,585;7,20,84,526,210,585,84,585,913,699,590,699,913,758;7,21,84,699,590,758;7,22,84,758,913,942|7,23,89,52,909,114,655,114,909,177;7,24,89,114,655,177,390,177,909,232;7,25,89,177,390,232,481,232,909,294;7,26,89,232,481,294,89,294,909,353,400,353,909,413;7,27,89,353,400,413,89,413,909,583;7,28,89,583,909,701;7,29,89,701,909,820;7,30,89,820,909,943|7,31,84,52,913,121,405,121,913,176;7,32,84,121,405,176,84,176,913,290,673,290,913,354;7,33,84,290,673,354,84,354,913,409,272,409,913,469;7,34,84,409,272,469,84,469,913,524;7,35,84,524,913,587,259,587,913,641;7,36,84,587,259,641,84,641,913,701,726,701,913,755;7,37,84,701,726,755,84,755,913,942|7,38,89,52,910,295;7,39,89,295,910,347,250,347,910,409;7,40,89,347,250,409,89,409,910,532,612,532,910,586;7,41,89,532,612,586,533,586,910,644;7,42,89,586,533,644,89,644,910,701,629,701,910,759;7,43,89,701,629,759,89,759,910,944|7,44,84,53,913,181,346,181,913,235;7,45,84,181,346,235,215,235,913,297;7,46,84,235,215,297,84,297,913,409;7,47,84,409,913,468,607,468,913,532;7,48,84,468,607,532,84,532,913,583;7,49,84,583,913,638,461,638,913,699;7,50,84,638,461,699,84,699,913,754,452,754,913,816;7,51,84,754,452,816,84,816,913,941|7,52,89,65,909,114,635,114,909,173;7,53,89,114,635,173,89,173,909,344,696,344,909,405;7,54,89,344,696,405,89,405,909,586;7,55,89,586,909,640;7,56,89,640,909,694,354,694,909,755;7,57,89,694,354,755,89,755,909,939|7,58,84,52,913,176;7,59,84,176,913,293;7,60,235,293,913,356;7,61,84,293,235,356,84,356,913,410;7,62,84,410,913,464,661,464,913,524;7,63,84,464,661,524,84,524,913,582;7,64,84,582,913,636,195,636,913,697;7,65,84,636,195,697,84,697,913,753,596,753,913,813;7,66,84,753,596,813,84,813,913,871;7,67,84,871,913,939|7,68,254,53,909,120;7,69,89,53,254,120,89,120,909,294;7,70,89,294,909,409;7,71,89,409,909,587,685,587,909,645;7,72,89,587,685,645,89,645,909,701;7,73,89,701,909,945|7,74,84,53,913,231,544,231,913,294;7,75,84,231,544,294,84,294,913,409,693,409,913,468;7,76,84,409,693,468,496,468,913,532;7,77,84,468,496,532,84,532,913,585,641,585,913,643;7,78,84,585,641,643,718,643,913,701;7,79,84,643,718,701,84,701,913,762;7,80,84,762,913,815,449,815,913,875;7,81,84,815,449,875,84,875,913,942|7,82,89,52,909,118,277,118,909,176;7,83,89,118,277,176,223,176,909,234;7,84,89,176,223,234,89,234,909,296;7,85,89,296,909,526,160,526,909,583;7,86,89,526,160,583,89,583,909,759,526,759,909,817;7,87,89,759,526,817,89,817,909,942|7,88,84,54,913,177,697,177,913,237;7,89,84,177,697,237,84,237,913,352,323,352,913,414;7,90,84,352,323,414,84,414,913,468;7,91,204,468,913,527;7,92,84,468,204,527,84,527,913,582,670,582,913,646;7,93,84,582,670,646,84,646,913,701,698,701,913,766;7,94,84,701,698,766,268,766,913,819;7,95,84,766,268,819,84,819,913,944|7,96,89,52,909,175,651,175,909,234;7,97,89,175,651,234,591,234,909,292;7,98,89,234,591,292,409,292,909,351;7,99,89,292,409,351,235,351,909,408;7,100,89,351,235,408,89,408,909,526;7,101,89,526,909,649,246,649,909,702;7,102,89,649,246,702,89,702,909,766;7,103,89,766,909,875;7,104,89,875,909,942|7,105,84,53,914,120,314,120,914,181;7,106,84,120,314,181,184,181,914,234;7,107,84,181,184,234,450,234,914,293;7,108,84,234,450,293,719,293,914,353;7,109,84,293,719,353,778,353,914,413;7,110,84,353,778,413;7,111,182,413,914,471;7,112,84,413,182,471,555,471,914,531;7,113,84,471,555,531,373,531,914,584;7,114,84,531,373,584,637,584,914,646;7,115,84,584,637,646,513,646,914,703;7,116,84,646,513,703,84,703,914,761;7,117,84,761,914,817;7,118,208,817,914,885;7,119,84,817,208,885,488,885,914,943;7,120,84,885,488,943|7,121,494,52,908,116;7,122,157,52,494,116;7,123,89,52,157,116,89,116,908,235;7,124,89,235,908,291,735,291,908,352;7,125,289,291,735,352;7,126,89,291,289,352,89,352,908,409,616,409,908,471;7,127,89,409,616,471,89,471,908,583;7,128,89,583,908,697;7,129,89,697,908,815,482,815,908,874;7,130,89,815,482,874,89,874,908,941|7,131,84,52,913,173,376,173,913,232;7,132,84,173,376,232,215,232,913,290;7,133,84,232,215,290,84,290,913,409;7,134,84,409,913,526,434,526,913,582;7,135,84,526,434,582,252,582,913,645;7,136,84,582,252,645,84,645,913,702,735,702,913,756;7,137,84,702,735,756,84,756,913,938|7,138,89,52,909,184,319,184,909,233;7,139,89,184,319,233,281,233,909,291;7,140,89,233,281,291,264,291,909,349;7,141,89,291,264,349,89,349,909,476,568,476,909,529;7,142,89,476,568,529,89,529,909,649,569,649,909,699;7,143,89,649,569,699,89,699,909,941|7,144,84,52,915,119,270,119,915,176;7,145,84,119,270,176,84,176,915,295,637,295,915,353;7,146,84,295,637,353,84,353,915,529,453,529,915,583;7,147,84,529,453,583,84,583,915,640,664,640,915,699;7,148,84,640,664,699,84,699,915,816;7,149,84,816,915,941|7,150,89,52,908,295,713,295,908,350;7,151,89,295,713,350,565,350,908,410;7,152,89,350,565,410,89,410,908,470,689,470,908,526;7,153,89,470,689,526,89,526,908,583;7,154,89,583,908,647,311,647,908,703;7,155,89,647,311,703,89,703,908,942|7,156,84,52,913,235,317,235,913,293;7,157,84,235,317,293,84,293,913,642;7,158,84,642,913,819,172,819,913,872;7,159,84,819,172,872,84,872,913,939|7,160,89,53,909,410;7,161,89,410,909,584;7,162,89,584,909,703,672,703,909,762;7,163,89,703,672,762,89,762,909,941|7,164,84,52,913,177;7,165,84,177,913,301;7,166,84,301,913,350;7,167,84,350,913,473;7,168,84,473,913,586,703,586,913,645;7,169,84,586,703,645,84,645,913,815,368,815,913,874;7,170,84,815,368,874,84,874,913,942|7,171,89,54,910,177;7,172,89,177,910,297,366,297,910,353;7,173,89,297,366,353,89,353,910,409,584,409,910,467;7,174,89,409,584,467,728,467,910,533;7,175,89,467,728,533,251,533,910,584;7,176,89,533,251,584,89,584,910,757,420,757,910,816;7,177,89,757,420,816,281,816,910,875;7,178,89,816,281,875,89,875,910,942|7,179,84,53,913,175,164,175,913,236;7,180,84,175,164,236,84,236,913,295,511,295,913,353;7,181,84,295,511,353,663,353,913,412;7,182,84,353,663,412,572,412,913,472;7,183,160,412,572,472;7,184,84,412,160,472,84,472,913,526;7,185,84,526,913,644,636,644,913,706;7,186,84,644,636,706,536,706,913,761;7,187,84,706,536,761,84,761,913,944|7,188,89,52,910,179,354,179,910,239;7,189,89,179,354,239,89,239,910,412;7,190,89,412,910,467,647,467,910,531;7,191,89,467,647,531;7,192,89,531,910,582;7,193,89,582,910,647,621,647,910,701;7,194,89,647,621,701,89,701,910,759,719,759,910,817;7,195,89,759,719,817,89,817,910,943|7,196,84,52,914,118;7,197,84,118,914,173,540,173,914,233;7,198,84,173,540,233,278,233,914,293;7,199,84,233,278,293,319,293,914,355;7,200,84,293,319,355,142,355,914,418;7,201,84,355,142,418,84,418,914,471,594,471,914,529;7,202,84,471,594,529,678,529,914,588;7,203,84,529,678,588,84,588,914,650,385,650,914,703;7,204,84,650,385,703,256,703,914,766;7,205,84,703,256,766,84,766,914,820,377,820,914,878;7,206,84,820,377,878,84,878,914,943|8,1,89,172,911,291,726,291,911,351;8,2,89,291,726,351,89,351,911,412,687,412,911,467;8,3,89,412,687,467,734,467,911,528;8,4,89,467,734,528,386,528,911,585;8,5,89,528,386,585,89,585,911,644;8,6,89,644,911,703,655,703,911,760;8,7,89,703,655,760,89,760,911,880;8,8,89,880,911,942|8,9,84,52,913,126,489,126,913,177;8,10,84,126,489,177,84,177,913,232,680,232,913,294;8,11,84,232,680,294,84,294,913,412;8,12,84,412,913,526,271,526,913,585;8,13,84,526,271,585,84,585,913,643,615,643,913,701;8,14,84,643,615,701,644,701,913,758;8,15,84,701,644,758,343,758,913,817;8,16,84,758,343,817,84,817,913,942|8,17,89,52,910,178,535,178,910,243;8,18,89,178,535,243,681,243,910,298;8,19,89,243,681,298,89,298,910,409;8,20,89,409,910,463,623,463,910,525;8,21,89,463,623,525,688,525,910,583;8,22,89,525,688,583,579,583,910,643;8,23,89,583,579,643,320,643,910,703;8,24,89,643,320,703,89,703,910,817,679,817,910,876;8,25,89,817,679,876,89,876,910,942|8,26,84,55,913,181,362,181,913,237;8,27,84,181,362,237,84,237,913,294;8,28,84,294,913,357,567,357,913,412;8,29,84,357,567,412,84,412,913,469,294,469,913,530;8,30,84,469,294,530,84,530,913,587,328,587,913,644;8,31,84,587,328,644,84,644,913,700,544,700,913,761;8,32,84,700,544,761,84,761,913,813,549,813,913,877;8,33,84,813,549,877,84,877,913,943|8,34,89,52,910,174,404,174,910,235;8,35,89,174,404,235,89,235,910,291,493,291,910,352;8,36,89,291,493,352,89,352,910,475,653,475,910,527;8,37,89,475,653,527,89,527,910,585,288,585,910,647;8,38,89,585,288,647,89,647,910,699,380,699,910,760;8,39,89,699,380,760,89,760,910,817,260,817,910,877;8,40,89,817,260,877,89,877,910,944|8,41,84,52,915,241,141,241,915,294;8,42,84,241,141,294,84,294,915,526,640,526,915,582;8,43,84,526,640,582,84,582,915,646,157,646,915,704;8,44,84,646,157,704,84,704,915,816,634,816,915,874;8,45,84,816,634,874,84,874,915,942|8,46,89,52,908,114,242,114,908,183;8,47,89,114,242,183,89,183,908,235,210,235,908,295;8,48,89,235,210,295,89,295,908,469,212,469,908,524;8,49,89,469,212,524,89,524,908,584,160,584,908,642;8,50,89,584,160,642,89,642,908,702,199,702,908,760;8,51,89,702,199,760,89,760,908,817;8,52,89,817,908,940|8,53,84,52,913,120,258,120,913,175;8,54,84,120,258,175,84,175,913,293;8,55,84,293,913,349;8,56,84,349,913,415,560,415,913,470;8,57,84,415,560,470,408,470,913,524;8,58,84,470,408,524,84,524,913,583;8,59,84,583,913,640;8,60,84,640,913,817,354,817,913,872;8,61,84,817,354,872,84,872,913,940|8,62,89,54,910,122,515,122,910,181;8,63,89,122,515,181,89,181,910,239,411,239,910,297;8,64,89,239,411,297,395,297,910,360;8,65,89,297,395,360,89,360,910,469,275,469,910,526;8,66,89,469,275,526,89,526,910,644,317,644,910,701;8,67,89,644,317,701,89,701,910,763,246,763,910,821;8,68,89,763,246,821,219,821,910,876;8,69,89,821,219,876,89,876,910,943|8,70,84,52,915,177,592,177,915,236;8,71,84,177,592,236,245,236,915,291;8,72,84,236,245,291,84,291,915,529,208,529,915,583;8,73,84,529,208,583,84,583,915,640,517,640,915,700;8,74,84,640,517,700,84,700,915,763,394,763,915,816;8,75,84,763,394,816,84,816,915,942|9,1,89,116,911,186;9,2,89,186,911,242,417,242,911,302;9,3,89,242,417,302,89,302,911,476;9,4,89,476,911,596,495,596,911,648;9,5,89,596,495,648,89,648,911,763,214,763,911,823;9,6,89,763,214,823,89,823,911,947|9,7,84,53,913,235;9,8,84,235,913,357,710,357,913,409;9,9,84,357,710,409,253,409,913,468;9,10,84,409,253,468,159,468,913,530;9,11,84,468,159,530,84,530,913,583,164,583,913,642;9,12,84,583,164,642,84,642,913,761,681,761,913,816;9,13,84,761,681,816,84,816,913,942|9,14,89,52,910,125,333,125,910,180;9,15,89,125,333,180,89,180,910,236;9,16,89,236,910,350,561,350,910,413;9,17,89,350,561,413,89,413,910,476,390,476,910,529;9,18,89,476,390,529,89,529,910,642,699,642,910,703;9,19,89,642,699,703,89,703,910,818;9,20,89,818,910,944|9,21,84,52,913,120,674,120,913,175;9,22,84,120,674,175,746,175,913,233;9,23,84,175,746,233,84,233,913,294,196,294,913,350;9,24,84,294,196,350,84,350,913,583,268,583,913,643;9,25,84,583,268,643,84,643,913,754,286,754,913,817;9,26,84,754,286,817,84,817,913,942|9,27,89,55,910,122,640,122,910,178;9,28,89,122,640,178,89,178,910,291,351,291,910,354;9,29,89,291,351,354,89,354,910,526,596,526,910,585;9,30,89,526,596,585,89,585,910,701,368,701,910,760;9,31,89,701,368,760,89,760,910,943|9,32,84,52,914,118,372,118,914,173;9,33,84,118,372,173,84,173,914,233,346,233,914,292;9,34,84,233,346,292,84,292,914,463,334,463,914,531;9,35,84,463,334,531,84,531,914,645,640,645,914,701;9,36,84,645,640,701,84,701,914,939|9,37,89,55,909,297;9,38,89,297,909,468,439,468,909,527;9,39,89,468,439,527,89,527,909,584,316,584,909,645;9,40,89,584,316,645,89,645,909,944|9,41,84,52,913,177;9,42,84,177,913,352,510,352,913,416;9,43,84,352,510,416,84,416,913,465;9,44,84,465,913,583;9,45,84,583,913,640,180,640,913,700;9,46,84,640,180,700,84,700,913,762,329,762,913,815;9,47,84,762,329,815,84,815,913,939|9,48,89,53,910,115,219,115,910,179;9,49,89,115,219,179,89,179,910,236,312,236,910,295;9,50,89,236,312,295,89,295,910,348,151,348,910,412;9,51,89,348,151,412,89,412,910,466,436,466,910,527;9,52,89,466,436,527,89,527,910,646,655,646,910,704;9,53,89,646,655,704,175,704,910,762;9,54,89,704,175,762,89,762,910,939|9,55,84,55,914,178;9,56,84,178,914,241,657,241,914,300;9,57,84,241,657,300,435,300,914,353;9,58,84,300,435,353,84,353,914,410,638,410,914,477;9,59,84,410,638,477,84,477,914,526,600,526,914,587;9,60,84,526,600,587,84,587,914,706,413,706,914,760;9,61,84,706,413,760,84,760,914,946|9,62,89,52,910,117,367,117,910,177;9,63,89,117,367,177,89,177,910,232,467,232,910,292;9,64,89,232,467,292,89,292,910,355,353,355,910,411;9,65,89,355,353,411,89,411,910,467,411,467,910,528;9,66,89,467,411,528,89,528,910,584,462,584,910,644;9,67,89,584,462,644,89,644,910,763,389,763,910,817;9,68,89,763,389,817,89,817,910,942|9,69,84,55,914,301,272,301,914,355;9,70,84,301,272,355,84,355,914,529,551,529,914,585;9,71,84,529,551,585,84,585,914,764;9,72,84,764,914,942|9,73,89,53,909,118,383,118,909,180;9,74,89,118,383,180,89,180,909,409,590,409,909,471;9,75,89,409,590,471,89,471,909,526;9,76,89,526,909,585,692,585,909,647;9,77,89,585,692,647,89,647,909,704;9,78,89,704,909,756,634,756,909,820;9,79,89,756,634,820,89,820,909,943|9,80,84,52,914,173,423,173,914,233;9,81,84,173,423,233,84,233,914,350,621,350,914,407;9,82,84,350,621,407,497,407,914,465;9,83,84,407,497,465,84,465,914,586,679,586,914,643;9,84,84,586,679,643,84,643,914,698;9,85,84,698,914,762,163,762,914,816;9,86,84,762,163,816,84,816,914,939|9,87,89,52,909,125,655,125,909,176;9,88,89,125,655,176,89,176,909,233,494,233,909,299;9,89,89,233,494,299,89,299,909,350;9,90,89,350,909,463,785,463,909,524;9,91,89,463,785,524,89,524,909,641;9,92,89,641,909,766,411,766,909,816;9,93,89,766,411,816,89,816,909,941|9,94,84,52,914,236,346,236,914,293;9,95,84,236,346,293,84,293,914,412,646,412,914,476;9,96,84,412,646,476,84,476,914,531;9,97,84,531,914,584,175,584,914,644;9,98,84,584,175,644,84,644,914,703,176,703,914,769;9,99,84,703,176,769,84,769,914,943|9,100,89,52,910,236,550,236,910,293;9,101,89,236,550,293,89,293,910,417,754,417,910,473;9,102,89,417,754,473,89,473,910,528;9,103,89,528,910,588,284,588,910,641;9,104,89,588,284,641,89,641,910,697,527,697,910,762;9,105,89,697,527,762,89,762,910,816,473,816,910,878;9,106,89,816,473,878,89,878,910,942|9,107,84,52,914,234,678,234,914,292;9,108,84,234,678,292,84,292,914,353,379,353,914,410;9,109,84,353,379,410,84,410,914,526,583,526,914,583;9,110,84,526,583,583,84,583,914,642;9,111,84,642,914,942|9,112,89,52,910,235,572,235,910,291;9,113,89,235,572,291,89,291,910,346,158,346,910,407;9,114,89,346,158,407,89,407,910,526,664,526,910,582;9,115,89,526,664,582,89,582,910,643,754,643,910,700;9,116,89,643,754,700,89,700,910,761;9,117,89,761,910,940|9,118,84,53,913,235,727,235,913,299;9,119,84,235,727,299,659,299,913,352;9,120,84,299,659,352,84,352,913,652;9,121,84,652,913,762,694,762,913,816;9,122,84,762,694,816,84,816,913,942|9,123,89,53,910,176,598,176,910,238;9,124,89,176,598,238,89,238,910,352;9,125,89,352,910,410,274,410,910,470;9,126,89,410,274,470,89,470,910,529,326,529,910,588;9,127,89,529,326,588,89,588,910,706,633,706,910,760;9,128,89,706,633,760,89,760,910,823,591,823,910,878;9,129,89,823,591,878,89,878,910,945|10,1,394,172,915,236;10,2,84,172,394,236,84,236,915,356,686,356,915,411;10,3,84,356,686,411,84,411,915,526;10,4,84,526,915,705;10,5,84,705,915,820,476,820,915,878;10,6,84,820,476,878,84,878,915,941|10,7,89,52,909,119,314,119,909,180;10,8,89,119,314,180,456,180,909,235;10,9,89,180,456,235,89,235,909,296,477,296,909,354;10,10,89,296,477,354,89,354,909,408,559,408,909,469;10,11,89,408,559,469,89,469,909,534,339,534,909,585;10,12,89,534,339,585,89,585,909,706,388,706,909,764;10,13,89,706,388,764,89,764,909,819,264,819,909,878;10,14,89,819,264,878,89,878,909,944|10,15,84,52,913,235,148,235,913,296;10,16,84,235,148,296,84,296,913,408;10,17,84,408,913,469,433,469,913,532;10,18,84,469,433,532,84,532,913,649,157,649,913,701;10,19,84,649,157,701,84,701,913,815;10,20,84,815,913,941|10,21,89,52,908,172;10,22,89,172,908,408,666,408,908,467;10,23,89,408,666,467,89,467,908,582;10,24,89,582,908,813,249,813,908,874;10,25,89,813,249,874,89,874,908,941|10,26,84,54,913,120,200,120,913,186;10,27,84,120,200,186,84,186,913,295,285,295,913,355;10,28,84,295,285,355,84,355,913,408,250,408,913,476;10,29,84,408,250,476,84,476,913,528;10,30,84,528,913,585,348,585,913,644;10,31,84,585,348,644,84,644,913,766,412,766,913,819;10,32,84,766,412,819,195,819,913,880;10,33,84,819,195,880,84,880,913,945|10,34,89,52,910,118,460,118,910,175;10,35,89,118,460,175,89,175,910,291;10,36,89,291,910,356,527,356,910,410;10,37,89,356,527,410,89,410,910,467,493,467,910,526;10,38,89,467,493,526,89,526,910,585;10,39,89,585,910,699;10,40,89,699,910,762,682,762,910,819;10,41,89,762,682,819,241,819,910,875;10,42,89,819,241,875,89,875,910,939|10,43,84,52,913,116;10,44,84,116,913,172,718,172,913,236;10,45,84,172,718,236,84,236,913,290,715,290,913,356;10,46,84,290,715,356,228,356,913,410;10,47,84,356,228,410,84,410,913,470,693,470,913,524;10,48,84,470,693,524;10,49,84,524,913,640;10,50,84,640,913,699,703,699,913,764;10,51,84,699,703,764,680,764,913,816;10,52,84,764,680,816,346,816,913,878;10,53,84,816,346,878,84,878,913,941|10,54,89,52,910,178,680,178,910,234;10,55,89,178,680,234,315,234,910,294;10,56,89,234,315,294,614,294,910,351;10,57,89,294,614,351,89,351,910,409;10,58,89,409,910,470,687,470,910,528;10,59,89,470,687,528,89,528,910,582,679,582,910,641;10,60,89,582,679,641,89,641,910,703,679,703,910,760;10,61,89,703,679,760,89,760,910,941|10,62,84,52,914,120;10,63,332,120,914,177;10,64,84,120,332,177,84,177,914,235,434,235,914,292;10,65,84,235,434,292,271,292,914,351;10,66,84,292,271,351,84,351,914,468,479,468,914,526;10,67,84,468,479,526,84,526,914,583,477,583,914,644;10,68,84,583,477,644,84,644,914,762,659,762,914,818;10,69,84,762,659,818,649,818,914,882;10,70,84,818,649,882,84,882,914,944|10,71,89,52,909,231,546,231,909,297;10,72,89,231,546,297,89,297,909,352;10,73,89,352,909,468;10,74,89,468,909,591,692,591,909,642;10,75,89,591,692,642,89,642,909,702;10,76,89,702,909,763;10,77,89,763,909,819,687,819,909,875;10,78,89,819,687,875,89,875,909,943|10,79,315,52,914,119;10,80,84,52,315,119,309,119,914,173;10,81,84,119,309,173,84,173,914,238,607,238,914,293;10,82,84,238,607,293,681,293,914,350;10,83,84,293,681,350,84,350,914,408,401,408,914,471;10,84,84,408,401,471,84,471,914,530;10,85,84,530,914,579;10,86,347,579,914,642;10,87,84,579,347,642,84,642,914,696,267,696,914,758;10,88,84,696,267,758,84,758,914,939|10,89,89,53,910,119,613,119,910,181;10,90,89,119,613,181,89,181,910,292,583,292,910,350;10,91,89,292,583,350,635,350,910,409;10,92,89,350,635,409,89,409,910,466;10,93,89,466,910,584,309,584,910,642;10,94,89,584,309,642,89,642,910,759;10,95,89,759,910,816;10,96,89,816,910,876;10,97,89,876,910,940|10,98,84,52,913,173,568,173,913,234;10,99,84,173,568,234,84,234,913,296;10,100,84,296,913,354,516,354,913,412;10,101,84,354,516,412,84,412,913,470;10,102,84,470,913,527,273,527,913,587;10,103,84,527,273,587,84,587,913,642;10,104,84,642,913,758,496,758,913,818;10,105,84,758,496,818,503,818,913,878;10,106,84,818,503,878,84,878,913,942|10,107,89,52,909,175,575,175,909,236;10,108,89,175,575,236,89,236,909,293,273,293,909,356;10,109,89,293,273,356,89,356,909,405;11,1,89,518,909,585;11,2,298,585,909,643;11,3,89,585,298,643,89,643,909,758,781,758,909,818;11,4,218,758,781,818;11,5,89,758,218,818,89,818,909,940|11,6,84,52,913,118,175,118,913,175;11,7,84,118,175,175,84,175,913,350,510,350,913,409;11,8,84,350,510,409,84,409,913,529;11,9,84,529,913,583,607,583,913,642;11,10,84,583,607,642,84,642,913,700;11,11,84,700,913,758,554,758,913,816;11,12,84,758,554,816,84,816,913,942|11,13,89,53,910,177;11,14,89,177,910,236,374,236,910,295;11,15,89,236,374,295,89,295,910,354,674,354,910,411;11,16,89,354,674,411,89,411,910,468;11,17,89,468,910,643,163,643,910,702;11,18,89,643,163,702,89,702,910,819,434,819,910,880;11,19,89,819,434,880,89,880,910,942|11,20,84,52,914,173,442,173,914,234;11,21,84,173,442,234,277,234,914,292;11,22,84,234,277,292,479,292,914,350;11,23,84,292,479,350,84,350,914,409,610,409,914,467;11,24,84,409,610,467,84,467,914,531;11,25,84,531,914,583;11,26,84,583,914,642;11,27,84,642,914,817;11,28,84,817,914,941|11,29,89,54,910,180,729,180,910,236;11,30,89,180,729,236,640,236,910,295;11,31,89,236,640,295,89,295,910,408,598,408,910,475;11,32,89,408,598,475,218,475,910,528;11,33,89,475,218,528,243,528,910,589;11,34,89,528,243,589,89,589,910,640,356,640,910,706;11,35,89,640,356,706,89,706,910,764;11,36,89,764,910,820,407,820,910,877;11,37,89,820,407,877,89,877,910,945|11,38,84,52,915,177;11,39,84,177,915,236,769,236,915,293;11,40,84,236,769,293,84,293,915,351,347,351,915,411;11,41,84,351,347,411,84,411,915,470;11,42,84,470,915,590;11,43,84,590,915,707,698,707,915,758;11,44,84,707,698,758,84,758,915,815,562,815,915,880;11,45,84,815,562,880,84,880,915,943|11,46,89,52,911,175;11,47,89,175,911,234,261,234,911,297;11,48,89,234,261,297,89,297,911,353,184,353,911,409;11,49,89,353,184,409,89,409,911,526;11,50,89,526,911,579,392,579,911,644;11,51,89,579,392,644,89,644,911,701;11,52,89,701,911,817,666,817,911,878;11,53,89,817,666,878,89,878,911,942|11,54,84,52,915,119,373,119,915,179;11,55,84,119,373,179,569,179,915,237;11,56,84,179,569,237,84,237,915,295;11,57,84,295,915,412;11,58,84,412,915,467,479,467,915,528;11,59,84,467,479,528,232,528,915,586;11,60,84,528,232,586,84,586,915,643,601,643,915,703;11,61,84,643,601,703,84,703,915,819;11,62,84,819,915,944|11,63,89,52,910,183,664,183,910,232;11,64,89,183,664,232,89,232,910,291,663,291,910,352;11,65,89,291,663,352,295,352,910,411;11,66,89,352,295,411,89,411,910,466,265,466,910,529;11,67,89,466,265,529,89,529,910,582;11,68,89,582,910,641,686,641,910,700;11,69,89,641,686,700,230,700,910,762;11,70,89,700,230,762,89,762,910,814,329,814,910,874;11,71,89,814,329,874,89,874,910,942|11,72,84,52,915,114,646,114,915,175;11,73,84,114,646,175,234,175,915,231;11,74,84,175,234,231,84,231,915,293;11,75,488,293,915,349;11,76,84,293,488,349,164,349,915,406;11,77,84,349,164,406,84,406,915,464,676,464,915,523;11,78,84,464,676,523,84,523,915,639;11,79,84,639,915,701;11,80,174,701,915,757;11,81,84,701,174,757,84,757,915,940|11,82,89,53,911,114,416,114,911,182;11,83,89,114,416,182,442,182,911,235;11,84,89,182,442,235,89,235,911,357,220,357,911,409;11,85,89,357,220,409,89,409,911,465,199,465,911,528;11,86,89,465,199,528,89,528,911,584,702,584,911,643;11,87,89,584,702,643,89,643,911,701,515,701,911,759;11,88,89,701,515,759,89,759,911,943|11,89,84,52,915,181,748,181,915,235;11,90,84,181,748,235,673,235,915,292;11,91,84,235,673,292,84,292,915,345,658,345,915,413;11,92,84,345,658,413,84,413,915,474,724,474,915,525;11,93,84,474,724,525,84,525,915,584,414,584,915,641;11,94,84,584,414,641,84,641,915,758;11,95,84,758,915,816;11,96,255,816,915,876;11,97,84,816,255,876,84,876,915,942|11,98,89,54,910,122,721,122,910,178;11,99,89,122,721,178,644,178,910,238;11,100,89,178,644,238,535,238,910,294;11,101,89,238,535,294,89,294,910,412;11,102,89,412,910,469,690,469,910,527;11,103,89,469,690,527,89,527,910,585;11,104,415,585,910,644;11,105,89,585,415,644,401,644,910,701;11,106,89,644,401,701,510,701,910,764;11,107,89,701,510,764,89,764,910,820;11,108,89,820,910,944|11,109,84,53,915,176;11,110,84,176,915,296;11,111,84,296,915,349,757,349,915,409;11,112,84,349,757,409,516,409,915,467;11,113,84,409,516,467,84,467,915,524,651,524,915,584;11,114,84,524,651,584,84,584,915,644,722,644,915,701;11,115,84,644,722,701;11,116,84,701,915,817,152,817,915,877;11,117,84,817,152,877,84,877,915,943|11,118,89,52,910,116;11,119,89,116,910,174,253,174,910,232;11,120,89,174,253,232,89,232,910,293,414,293,910,350;11,121,89,293,414,350,444,350,910,408;11,122,89,350,444,408;11,123,89,408,910,528;12,1,341,641,910,701;12,2,89,641,341,701,503,701,910,763;12,3,89,701,503,763,89,763,910,819,656,819,910,878;12,4,89,819,656,878,89,878,910,946|12,5,84,55,915,120,375,120,915,181;12,6,84,120,375,181,84,181,915,294,427,294,915,354;12,7,84,294,427,354,483,354,915,412;12,8,84,354,483,412,84,412,915,471;12,9,84,471,915,534,352,534,915,586;12,10,84,534,352,586,84,586,915,644,517,644,915,703;12,11,84,644,517,703,505,703,915,767;12,12,84,703,505,767,615,767,915,819;12,13,84,767,615,819,260,819,915,877;12,14,84,819,260,877,84,877,915,944|12,15,89,56,910,120,206,120,910,181;12,16,89,120,206,181,478,181,910,238;12,17,89,181,478,238,89,238,910,293,401,293,910,354;12,18,89,293,401,354,89,354,910,417,338,417,910,468;12,19,89,417,338,468,89,468,910,535,385,535,910,587;12,20,89,535,385,587,182,587,910,645;12,21,89,587,182,645,89,645,910,820,308,820,910,884;12,22,89,820,308,884,89,884,910,944|12,23,84,52,914,176,482,176,914,240;12,24,84,176,482,240,84,240,914,299,235,299,914,350;12,25,84,299,235,350,84,350,914,465,771,465,914,526;12,26,84,465,771,526,84,526,914,585,702,585,914,647;12,27,84,585,702,647,641,647,914,703;12,28,84,647,641,703,346,703,914,761;12,29,84,703,346,761,84,761,914,824;12,30,84,824,914,943|12,31,89,52,910,232,680,232,910,292;12,32,89,232,680,292,89,292,910,348,564,348,910,409;12,33,89,348,564,409,89,409,910,469;12,34,89,469,910,521,746,521,910,584;12,35,89,521,746,584,718,584,910,642;12,36,89,584,718,642,89,642,910,756,694,756,910,815;12,37,89,756,694,815,89,815,910,941|12,38,84,52,913,177,238,177,913,235;12,39,84,177,238,235,84,235,913,293;12,40,84,293,913,466,551,466,913,527;12,41,84,466,551,527,84,527,913,580,177,580,913,640;12,42,84,580,177,640,84,640,913,759;12,43,84,759,913,940|12,44,89,55,910,122;12,45,89,122,910,181,705,181,910,243;12,46,89,181,705,243,89,243,910,294,155,294,910,362;12,47,89,294,155,362,89,362,910,409,606,409,910,469;12,48,89,409,606,469,367,469,910,527;12,49,89,469,367,527,355,527,910,590;12,50,89,527,355,590,89,590,910,705;12,51,89,705,910,818,168,818,910,876;12,52,89,818,168,876,89,876,910,943|12,53,84,54,915,125,563,125,915,182;12,54,84,125,563,182,84,182,915,237;12,55,205,237,915,297;12,56,84,237,205,297,84,297,915,352,208,352,915,418;12,57,84,352,208,418,201,418,915,470;12,58,84,418,201,470,84,470,915,529;12,59,84,529,915,590,293,590,915,645;12,60,84,590,293,645,355,645,915,703;12,61,84,645,355,703,672,703,915,762;12,62,84,703,672,762,84,762,915,820;12,63,84,820,915,945|12,64,89,53,910,115,269,115,910,176;12,65,89,115,269,176,89,176,910,293,178,293,910,349;12,66,89,293,178,349,89,349,910,467,620,467,910,524;12,67,89,467,620,524,89,524,910,645,636,645,910,701;12,68,89,645,636,701,89,701,910,818,683,818,910,875;12,69,89,818,683,875,89,875,910,943|12,70,84,52,915,122,197,122,915,179;12,71,84,122,197,179,433,179,915,240;12,72,84,179,433,240,280,240,915,293;12,73,84,240,280,293,84,293,915,353;12,74,295,353,915,409;12,75,84,353,295,409,84,409,915,468;12,76,84,468,915,649,434,649,915,705;12,77,84,649,434,705,84,705,915,820,719,820,915,876;12,78,84,820,719,876,84,876,915,942|12,79,89,52,910,114,630,114,910,174;12,80,89,114,630,174,89,174,910,349;12,81,89,349,910,466;12,82,89,466,910,526,648,526,910,586;12,83,89,526,648,586,89,586,910,640,582,640,910,699;12,84,89,640,582,699,89,699,910,759;12,85,89,759,910,811,442,811,910,874;12,86,89,811,442,874,89,874,910,940|12,87,84,53,914,183,627,183,914,237;12,88,84,183,627,237,84,237,914,354;12,89,84,354,914,409,677,409,914,468;12,90,84,409,677,468,84,468,914,526,359,526,914,592;12,91,84,526,359,592,291,592,914,642;12,92,84,592,291,642,84,642,914,700;12,93,84,700,914,760,271,760,914,817;12,94,84,760,271,817,84,817,914,879,704,879,914,942;12,95,84,879,704,942|12,96,89,53,909,117,171,117,909,179;12,97,89,117,171,179,254,179,909,235;12,98,89,179,254,235,171,235,909,298;12,99,89,235,171,298,89,298,909,350,558,350,909,410;12,100,89,350,558,410,89,410,909,591,192,591,909,648;12,101,89,591,192,648,89,648,909,762,299,762,909,821;12,102,89,762,299,821,89,821,909,876,674,876,909,944;12,103,89,876,674,944|12,104,84,53,914,122;12,105,84,122,914,175,538,175,914,239;12,106,84,175,538,239,623,239,914,297;12,107,84,239,623,297,148,297,914,351;12,108,84,297,148,351,84,351,914,415,302,415,914,470;12,109,84,415,302,470,84,470,914,643;12,110,84,643,914,760,689,760,914,820;12,111,84,760,689,820,84,820,914,944|13,1,89,172,908,238,431,238,908,293;13,2,89,238,431,293,89,293,908,415,605,415,908,469;13,3,89,415,605,469,89,469,908,526,281,526,908,584;13,4,89,526,281,584,89,584,908,704,278,704,908,761;13,5,89,704,278,761,89,761,908,942|13,6,84,52,915,174,479,174,915,233;13,7,84,174,479,233,84,233,915,294,777,294,915,351;13,8,84,294,777,351,274,351,915,410;13,9,84,351,274,410,395,410,915,465;13,10,84,410,395,465,84,465,915,534,721,534,915,582;13,11,84,534,721,582,84,582,915,699,527,699,915,760;13,12,84,699,527,760,399,760,915,815;13,13,84,760,399,815,84,815,915,941|13,14,89,52,910,178,681,178,910,235;13,15,89,178,681,235,390,235,910,295;13,16,89,235,390,295,89,295,910,472,158,472,910,528;13,17,89,472,158,528,89,528,910,754,742,754,910,818;13,18,89,754,742,818,89,818,910,943|13,19,84,53,915,120,668,120,915,178;13,20,84,120,668,178;13,21,84,178,915,234,528,234,915,295;13,22,84,234,528,295,84,295,915,350,348,350,915,413;13,23,84,350,348,413,84,413,915,475,637,475,915,530;13,24,84,475,637,530;13,25,84,530,915,644,510,644,915,701;13,26,84,644,510,701,84,701,915,761,786,761,915,819;13,27,84,761,786,819,271,819,915,875;13,28,84,819,271,875,84,875,915,942|13,29,89,52,911,115;13,30,89,115,911,236,272,236,911,291;13,31,89,236,272,291,89,291,911,525,447,525,911,583;13,32,89,525,447,583,89,583,911,640,750,640,911,700;13,33,89,640,750,700,89,700,911,819,356,819,911,878;13,34,89,819,356,878,89,878,911,940|13,35,84,52,914,176,592,176,914,237;13,36,84,176,592,237,84,237,914,352;13,37,84,352,914,411,201,411,914,472;13,38,84,411,201,472,84,472,914,586;13,39,195,586,914,643;13,40,84,586,195,643,84,643,914,703,581,703,914,758;13,41,84,703,581,758,84,758,914,816,718,816,914,876;13,42,84,816,718,876,84,876,914,943|13,43,89,52,910,173;14,1,89,288,910,410;14,2,89,410,910,466,393,466,910,530;14,3,89,466,393,530,89,530,910,587,179,587,910,644;14,4,89,587,179,644,89,644,910,763,689,763,910,825;14,5,89,763,689,825,89,825,910,947|14,6,84,52,913,232,366,232,913,293;14,7,84,232,366,293,84,293,913,351,727,351,913,407;14,8,84,351,727,407,317,407,913,468;14,9,84,407,317,468,84,468,913,702;14,10,84,702,913,940|14,11,89,53,910,241;14,12,89,241,910,353;14,13,89,353,910,468,661,468,910,527;14,14,89,468,661,527,270,527,910,585;14,15,89,527,270,585,457,585,910,644;14,16,89,585,457,644,614,644,910,702;14,17,89,644,614,702,89,702,910,762,636,762,910,818;14,18,89,762,636,818,89,818,910,944|14,19,84,53,914,120,467,120,914,183;14,20,84,120,467,183;14,21,84,183,914,349,342,349,914,411;14,22,84,349,342,411,84,411,914,701,772,701,914,760;14,23,84,701,772,760,84,760,914,818,689,818,914,876;14,24,84,818,689,876,84,876,914,943|14,25,89,53,909,124,431,124,909,177;14,26,89,124,431,177,89,177,909,238,770,238,909,293;14,27,89,238,770,293,89,293,909,353,725,353,909,411;14,28,89,353,725,411,474,411,909,470;14,29,89,411,474,470,728,470,909,527;14,30,89,470,728,527,358,527,909,586;14,31,89,527,358,586,89,586,909,641,277,641,909,705;14,32,89,641,277,705,89,705,909,820,281,820,909,880;14,33,89,820,281,880,89,880,909,945|14,34,84,52,913,112,319,112,913,174;14,35,84,112,319,174,84,174,913,236,718,236,913,294;14,36,84,236,718,294,169,294,913,351;14,37,84,294,169,351,84,351,913,526;14,38,84,526,913,582,351,582,913,641;14,39,84,582,351,641,84,641,913,706,753,706,913,758;14,40,84,706,753,758,651,758,913,815;14,41,84,758,651,815,582,815,913,879;14,42,84,815,582,879,84,879,913,942|14,43,89,52,908,119,604,119,908,176;14,44,89,119,604,176,89,176,908,300,571,300,908,353;14,45,89,300,571,353,89,353,908,408,717,408,908,466;14,46,89,408,717,466,181,466,908,524;14,47,89,466,181,524,89,524,908,583,729,583,908,646;14,48,89,583,729,646,469,646,908,701;14,49,89,646,469,701,521,701,908,760;14,50,89,701,521,760,612,760,908,817;14,51,89,760,612,817,520,817,908,880;14,52,89,817,520,880,89,880,908,941|15,1,228,172,911,243;15,2,84,172,228,243,323,243,911,293;15,3,84,243,323,293,270,293,911,351;15,4,84,293,270,351,339,351,911,409;15,5,84,351,339,409,534,409,911,469;15,6,84,409,534,469,513,469,911,526;15,7,84,469,513,526,646,526,911,586;15,8,84,526,646,586,687,586,911,643;15,9,84,586,687,643;15,10,261,643,911,700;15,11,84,643,261,700,318,700,911,760;15,12,84,700,318,760,611,760,911,825;15,13,84,760,611,825;15,14,84,825,911,876;15,15,84,876,911,942|15,16,89,52,910,116;15,17,397,116,910,177;15,18,89,116,397,177,538,177,910,230;15,19,89,177,538,230,308,230,910,297;15,20,89,230,308,297,361,297,910,347;15,21,89,297,361,347,236,347,910,408;15,22,89,347,236,408,89,408,910,470,695,470,910,525;15,23,89,470,695,525;15,24,89,525,910,580;15,25,270,580,910,637;15,26,89,580,270,637,355,637,910,703;15,27,89,637,355,703,588,703,910,755;15,28,89,703,588,755,456,755,910,820;15,29,89,755,456,820,445,820,910,871;15,30,89,820,445,871,689,871,910,938;15,31,89,871,689,938|15,32,268,52,915,121;15,33,84,52,268,121,84,121,915,182;15,34,456,182,915,240;15,35,84,182,456,240,773,240,915,293;15,36,227,240,773,293;15,37,84,240,227,293,656,293,915,353;15,38,269,293,656,353;15,39,84,293,269,353,84,353,915,418;15,40,404,418,915,467;15,41,84,418,404,467,685,467,915,528;15,42,84,467,685,528,578,528,915,584;15,43,84,528,578,584;15,44,148,584,915,647;15,45,84,584,148,647,482,647,915,702;15,46,84,647,482,702;15,47,84,702,915,764;15,48,84,764,915,819;15,49,315,819,915,880;15,50,84,819,315,880,545,880,915,942;15,51,84,880,545,942|15,52,182,52,911,120;15,53,89,52,182,120,391,120,911,177;15,54,89,120,391,177,408,177,911,236;15,55,89,177,408,236,468,236,911,289;15,56,89,236,468,289,575,289,911,352;15,57,89,289,575,352;15,58,286,352,911,409;15,59,89,352,286,409,487,409,911,472;15,60,89,409,487,472,691,472,911,525;15,61,162,472,691,525;15,62,89,472,162,525,539,525,911,584;15,63,89,525,539,584,691,584,911,643;15,64,206,584,691,643;15,65,89,584,206,643,89,643,911,706,477,706,911,758;15,66,89,706,477,758,365,758,911,823;15,67,89,758,365,823,637,823,911,874;15,68,89,823,637,874;15,69,528,874,911,942;15,70,89,874,528,942|15,71,444,52,915,119;15,72,84,52,444,119,720,119,915,177;15,73,301,119,720,177;15,74,84,119,301,177,258,177,915,238;15,75,84,177,258,238,590,238,915,294;15,76,260,238,590,294;15,77,84,238,260,294,624,294,915,350;15,78,84,294,624,350;15,79,382,350,915,414;15,80,84,350,382,414,638,414,915,469;15,81,84,414,638,469;15,82,267,469,915,526;15,83,84,469,267,526,571,526,915,584;15,84,84,526,571,584;15,85,84,584,915,648,283,648,915,708;15,86,84,648,283,708,645,708,915,759;15,87,84,708,645,759,613,759,915,817;15,88,84,759,613,817,163,817,915,876;15,89,84,817,163,876,556,876,915,943;15,90,84,876,556,943|15,91,381,52,911,112;15,92,89,52,381,112,722,112,911,173;15,93,433,112,722,173;15,94,89,112,433,173,642,173,911,232;15,95,195,173,642,232;15,96,89,173,195,232,251,232,911,293;15,97,89,232,251,293,409,293,911,352;15,98,89,293,409,352,641,352,911,405;15,99,89,352,641,405;16,1,89,520,911,583;16,2,89,583,911,640,183,640,911,699;16,3,89,640,183,699,193,699,911,759;16,4,89,699,193,759,250,759,911,817;16,5,89,759,250,817,89,817,911,873;16,6,89,873,911,940|16,7,84,55,915,123,322,123,915,179;16,8,84,123,322,179,84,179,915,241;16,9,84,241,915,297,674,297,915,354;16,10,84,297,674,354,294,354,915,412;16,11,84,354,294,412,84,412,915,529;16,12,84,529,915,646,675,646,915,703;16,13,84,646,675,703,84,703,915,762;16,14,84,762,915,946|16,15,89,52,910,118,611,118,910,182;16,16,89,118,611,182;16,17,163,182,910,234;16,18,89,182,163,234,89,234,910,292;16,19,343,292,910,351;16,20,89,292,343,351,200,351,910,409;16,21,89,351,200,409,315,409,910,467;16,22,89,409,315,467,89,467,910,522,664,522,910,585;16,23,89,522,664,585,321,585,910,642;16,24,89,585,321,642,237,642,910,700;16,25,89,642,237,700,89,700,910,756,469,756,910,817;16,26,89,756,469,817,89,817,910,942|16,27,84,53,915,181,428,181,915,236;16,28,84,181,428,236,84,236,915,293,420,293,915,354;16,29,84,293,420,354,208,354,915,410;16,30,84,354,208,410,84,410,915,531;16,31,84,531,915,642;16,32,84,642,915,702,409,702,915,758;16,33,84,702,409,758,84,758,915,874;16,34,84,874,915,941|16,35,89,53,911,243;16,36,89,243,911,407,403,407,911,474;16,37,89,407,403,474,89,474,911,528;16,38,89,528,911,642;16,39,89,642,911,700,551,700,911,758;16,40,89,700,551,758,660,758,911,817;16,41,89,758,660,817,89,817,911,877,715,877,911,942;16,42,89,877,715,942|16,43,84,52,915,117,538,117,915,178;16,44,84,117,538,178,84,178,915,237;16,45,84,237,915,294,267,294,915,350;16,46,84,294,267,350,466,350,915,411;16,47,84,350,466,411,561,411,915,467;16,48,84,411,561,467,84,467,915,529;16,49,84,529,915,582,468,582,915,644;16,50,84,582,468,644,540,644,915,701;16,51,84,644,540,701,337,701,915,761;16,52,84,701,337,761,249,761,915,817;16,53,84,761,249,817,197,817,915,881;16,54,84,817,197,881,84,881,915,943|16,55,238,53,910,120;16,56,89,53,238,120,89,120,910,174,741,174,910,236;16,57,89,174,741,236;16,58,89,236,910,295;16,59,89,295,910,354,323,354,910,415;16,60,89,354,323,415,89,415,910,471;16,61,89,471,910,586,550,586,910,644;16,62,89,586,550,644,89,644,910,700,586,700,910,761;16,63,89,700,586,761,89,761,910,817,681,817,910,878;16,64,89,817,681,878,89,878,910,946|16,65,84,52,914,118,537,118,914,176;16,66,84,118,537,176,84,176,914,234;16,67,84,234,914,297,405,297,914,356;16,68,84,297,405,356,146,356,914,413;16,69,84,356,146,413,84,413,914,529,704,529,914,586;16,70,84,529,704,586,84,586,914,647;16,71,84,647,914,760,615,760,914,817;16,72,84,760,615,817,84,817,914,943|16,73,89,52,911,115,413,115,911,176;16,74,89,115,413,176,450,176,911,232;16,75,89,176,450,232,89,232,911,346,492,346,911,410;16,76,89,346,492,410,89,410,911,527,269,527,911,583;16,77,89,527,269,583,89,583,911,703;16,78,89,703,911,812,699,812,911,876;16,79,89,812,699,876,89,876,911,942|16,80,84,52,915,238;16,81,84,238,915,412,463,412,915,466;16,82,84,412,463,466,650,466,915,532;16,83,84,466,650,532,512,532,915,584;16,84,84,532,512,584,84,584,915,644;16,85,84,644,915,697,681,697,915,758;16,86,84,697,681,758,84,758,915,814,269,814,915,874;16,87,84,814,269,874,84,874,915,942|16,88,89,53,910,123,318,123,910,178;16,89,89,123,318,178,89,178,910,295,249,295,910,352;16,90,89,295,249,352,89,352,910,472;16,91,89,472,910,585,496,585,910,645;16,92,89,585,496,645,89,645,910,818;16,93,89,818,910,944|16,94,84,52,915,179,650,179,915,234;16,95,84,179,650,234,242,234,915,292;16,96,84,234,242,292,84,292,915,347,373,347,915,408;16,97,84,347,373,408,84,408,915,528;16,98,84,528,915,585;16,99,84,585,915,644,667,644,915,700;16,100,84,644,667,700,596,700,915,762;16,101,84,700,596,762,84,762,915,824,656,824,915,885;16,102,84,824,656,885,84,885,915,943|16,103,89,52,910,179;16,104,89,179,910,234,574,234,910,294;16,105,89,234,574,294,89,294,910,351;16,106,89,351,910,526;16,107,89,526,910,644;16,108,89,644,910,703,225,703,910,764;16,109,89,703,225,764,293,764,910,823;16,110,89,764,293,823,89,823,910,943|16,111,84,52,915,116,345,116,915,180;16,112,84,116,345,180,84,180,915,293,286,293,915,350;16,113,84,293,286,350,84,350,915,408;16,114,84,408,915,467,273,467,915,525;16,115,84,467,273,525,84,525,915,645,742,645,915,700;16,116,84,645,742,700,84,700,915,758,253,758,915,817;16,117,84,758,253,817,623,817,915,875;16,118,84,817,623,875,84,875,915,943|16,119,89,52,911,118,148,118,911,171;16,120,89,118,148,171,89,171,911,233;16,121,89,233,911,294;16,122,89,294,911,346;16,123,89,346,911,414,595,414,911,467;16,124,89,414,595,467,89,467,911,526,526,526,911,582;16,125,89,526,526,582,89,582,911,703;16,126,89,703,911,764,395,764,911,813;16,127,89,764,395,813,89,813,911,872;16,128,89,872,911,937|17,1,84,173,915,294,569,294,915,352;17,2,84,294,569,352,84,352,915,411;17,3,84,411,915,476;17,4,84,476,915,533,449,533,915,585;17,5,84,533,449,585,84,585,915,649,393,649,915,702;17,6,84,649,393,702,84,702,915,761;17,7,84,761,915,945|17,8,89,52,911,121,737,121,911,177;17,9,89,121,737,177,89,177,911,234;17,10,89,234,911,292;17,11,89,292,911,355;17,12,89,355,911,467,239,467,911,531;17,13,89,467,239,531,89,531,911,589,743,589,911,642;17,14,89,589,743,642;17,15,89,642,911,759,758,759,911,816;17,16,89,759,758,816,421,816,911,874;17,17,89,816,421,874,89,874,911,941|17,18,84,52,914,118,236,118,914,175;17,19,84,118,236,175,84,175,914,235,597,235,914,292;17,20,84,235,597,292,296,292,914,350;17,21,84,292,296,350,84,350,914,409,725,409,914,470;17,22,84,409,725,470,753,470,914,527;17,23,84,470,753,527,84,527,914,583,304,583,914,643;17,24,84,583,304,643,84,643,914,701,743,701,914,758;17,25,84,701,743,758,396,758,914,819;17,26,84,758,396,819,280,819,914,875;17,27,84,819,280,875,84,875,914,942|17,28,89,52,911,119,739,119,911,175;17,29,89,119,739,175,388,175,911,236;17,30,89,175,388,236,236,236,911,292;17,31,89,236,236,292,89,292,911,349,682,349,911,409;17,32,89,349,682,409,738,409,911,467;17,33,89,409,738,467,89,467,911,528,520,528,911,588;17,34,89,528,520,588,89,588,911,640,747,640,911,701;17,35,89,640,747,701,525,701,911,758;17,36,89,701,525,758,89,758,911,816;17,37,89,816,911,878,684,878,911,941;17,38,89,878,684,941|17,39,84,54,915,124,363,124,915,178;17,40,84,124,363,178,84,178,915,236;17,41,84,236,915,297;17,42,84,297,915,352;17,43,342,352,915,411;17,44,84,352,342,411,84,411,915,472,247,472,915,526;17,45,84,472,247,526,84,526,915,583,739,583,915,647;17,46,84,583,739,647,84,647,915,701;17,47,84,701,915,764,190,764,915,818;17,48,84,764,190,818,84,818,915,875;17,49,84,875,915,943|17,50,476,52,910,116;17,51,89,52,476,116,89,116,910,235,705,235,910,296;17,52,89,235,705,296,591,296,910,356;17,53,89,296,591,356,89,356,910,413,759,413,910,470;17,54,89,413,759,470,297,470,910,526;17,55,89,470,297,526,89,526,910,583,489,583,910,645;17,56,89,583,489,645,196,645,910,702;17,57,89,645,196,702,89,702,910,816,732,816,910,874;17,58,89,816,732,874,89,874,910,942|17,59,84,52,915,174,705,174,915,237;17,60,84,174,705,237,84,237,915,354;17,61,84,354,915,414,436,414,915,468;17,62,84,414,436,468,84,468,915,526,613,526,915,585;17,63,84,526,613,585,470,585,915,646;17,64,84,585,470,646,84,646,915,763,746,763,915,821;17,65,84,763,746,821,615,821,915,880;17,66,84,821,615,880,84,880,915,945|17,67,89,55,910,120,237,120,910,179;17,68,89,120,237,179,89,179,910,236,539,236,910,295;17,69,89,236,539,295,89,295,910,360,394,360,910,412;17,70,89,360,394,412,89,412,910,470,239,470,910,526;17,71,89,470,239,526,89,526,910,588,280,588,910,644;17,72,89,588,280,644,159,644,910,704;17,73,89,644,159,704,89,704,910,762,336,762,910,818;17,74,89,762,336,818,379,818,910,876;17,75,89,818,379,876,89,876,910,944|17,76,84,53,914,121,387,121,914,176;17,77,84,121,387,176,181,176,914,236;17,78,84,176,181,236,84,236,914,296,373,296,914,352;17,79,84,296,373,352,84,352,914,410;17,80,84,410,914,474,383,474,914,527;17,81,84,474,383,527,469,527,914,584;17,82,84,527,469,584,84,584,914,645;17,83,84,645,914,703,644,703,914,759;17,84,84,703,644,759,558,759,914,821;17,85,84,759,558,821,348,821,914,881;17,86,84,821,348,881,84,881,914,943|17,87,141,52,910,118;17,88,89,52,141,118,89,118,910,234;17,89,89,234,910,295,568,295,910,351;17,90,89,295,568,351,542,351,910,410;17,91,89,351,542,410,318,410,910,471;17,92,89,410,318,471,89,471,910,525,754,525,910,583;17,93,89,525,754,583,89,583,910,643,321,643,910,697;17,94,89,643,321,697,89,697,910,763,754,763,910,817;17,95,89,763,754,817,333,817,910,875;17,96,89,817,333,875,89,875,910,942|17,97,84,54,913,235;17,98,84,235,913,292,350,292,913,352;17,99,84,292,350,352,84,352,913,468;17,100,84,468,913,530,427,530,913,590;17,101,84,530,427,590,84,590,913,644,407,644,913,701;17,102,84,644,407,701,84,701,913,756,600,756,913,818;17,103,84,756,600,818,486,818,913,876;17,104,84,818,486,876,84,876,913,942|17,105,89,53,909,122;17,106,89,122,909,179;17,107,89,179,909,238,465,238,909,297;17,108,89,238,465,297,584,297,909,355;17,109,89,297,584,355,723,355,909,416;17,110,89,355,723,416,89,416,909,471,642,471,909,533;17,111,89,471,642,533,89,533,909,591;18,1,89,704,909,765;18,2,89,765,909,884;18,3,625,884,909,947;18,4,89,884,625,947|18,5,84,52,913,110,417,110,913,176;18,6,84,110,417,176,167,176,913,227;18,7,84,176,167,227,84,227,913,285;18,8,267,285,913,343;18,9,84,285,267,343,84,343,913,402;18,10,84,402,913,458,404,458,913,522;18,11,84,458,404,522,430,522,913,576;18,12,84,522,430,576,415,576,913,634;18,13,84,576,415,634,84,634,913,695;18,14,84,695,913,809;18,15,84,809,913,943|18,16,89,53,910,183;18,17,89,183,910,347,372,347,910,409;18,18,89,347,372,409,89,409,910,526,429,526,910,583;18,19,89,526,429,583,89,583,910,819,693,819,910,874;18,20,89,819,693,874,89,874,910,942|18,21,84,52,913,240,356,240,913,294;18,22,84,240,356,294,84,294,913,473,355,473,913,525;18,23,84,473,355,525,575,525,913,583;18,24,84,525,575,583,84,583,913,643;18,25,84,643,913,701;18,26,84,701,913,822,566,822,913,874;18,27,84,822,566,874,84,874,913,941|18,28,89,52,910,229,701,229,910,294;18,29,89,229,701,294,89,294,910,412,463,412,910,467;18,30,89,412,463,467,194,467,910,525;18,31,89,467,194,525,89,525,910,646,246,646,910,705;18,32,89,646,246,705,89,705,910,761,503,761,910,821;18,33,89,761,503,821,366,821,910,874;18,34,89,821,366,874,89,874,910,942|18,35,84,52,915,113,792,113,915,175;18,36,84,113,792,175,614,175,915,231;18,37,84,175,614,231,84,231,915,292;18,38,314,292,915,350;18,39,84,292,314,350,84,350,915,404,697,404,915,470;18,40,84,404,697,470,221,470,915,530;18,41,84,470,221,530,358,530,915,583;18,42,84,530,358,583,84,583,915,638,252,638,915,703;18,43,84,638,252,703,280,703,915,756;18,44,84,703,280,756,418,756,915,815;18,45,84,756,418,815,84,815,915,940|18,46,89,52,909,118,424,118,909,181;18,47,89,118,424,181,233,181,909,234;18,48,89,181,233,234,89,234,909,292,564,292,909,360;18,49,89,292,564,360,89,360,909,464,479,464,909,524;18,50,89,464,479,524,89,524,909,642,601,642,909,698;18,51,89,642,601,698,89,698,909,758;18,52,89,758,909,819,317,819,909,876;18,53,89,819,317,876,89,876,909,939|18,54,84,52,913,122,455,122,913,176;18,55,84,122,455,176,84,176,913,239,412,239,913,290;18,56,84,239,412,290,84,290,913,410;18,57,84,410,913,586,790,586,913,643;18,58,84,586,790,643,84,643,913,698,753,698,913,758;18,59,84,698,753,758,586,758,913,821;18,60,84,758,586,821,345,821,913,882;18,61,84,821,345,882,84,882,913,942|18,62,89,52,910,118,694,118,910,175;18,63,89,118,694,175,89,175,910,232,669,232,910,299;18,64,89,232,669,299,735,299,910,349;18,65,89,299,735,349,533,349,910,407;18,66,89,349,533,407,476,407,910,468;18,67,89,407,476,468,762,468,910,524;18,68,183,468,762,524;18,69,89,468,183,524,211,524,910,582;18,70,89,524,211,582,89,582,910,642;18,71,89,642,910,696,336,696,910,759;18,72,89,696,336,759,536,759,910,816;18,73,89,759,536,816,530,816,910,876;18,74,89,816,530,876,89,876,910,941|18,75,199,55,914,130;18,76,84,55,199,130,84,130,914,179,782,179,914,236;18,77,84,179,782,236,84,236,914,297,375,297,914,356;18,78,84,297,375,356,153,356,914,413;18,79,84,356,153,413,84,413,914,468,164,468,914,527;18,80,84,468,164,527,84,527,914,583,770,583,914,644;18,81,84,583,770,644,783,644,914,702;18,82,84,644,783,702,84,702,914,878;18,83,84,878,914,944|18,84,162,52,910,123;18,85,89,52,162,123,787,123,910,180;18,86,89,123,787,180,89,180,910,234,700,234,910,293;18,87,89,234,700,293,587,293,910,351;18,88,89,293,587,351,402,351,910,411;18,89,171,351,402,411;18,90,89,351,171,411,89,411,910,466,692,466,910,526;18,91,155,466,692,526;18,92,89,466,155,526,704,526,910,584;18,93,89,526,704,584,500,584,910,648;18,94,89,584,500,648,89,648,910,706,561,706,910,762;18,95,89,706,561,762,485,762,910,819;18,96,89,762,485,819,89,819,910,880,781,880,910,943;18,97,89,880,781,943|18,98,84,53,913,124,790,124,913,183;18,99,84,124,790,183,664,183,913,237;18,100,174,183,664,237;18,101,84,183,174,237,84,237,913,294;18,102,84,294,913,352,523,352,913,414;18,103,84,352,523,414;18,104,84,414,913,466,773,466,913,528;18,105,84,466,773,528,348,528,913,585;18,106,84,528,348,585,384,585,913,647;18,107,84,585,384,647,281,647,913,701;18,108,84,647,281,701,593,701,913,761;18,109,84,701,593,761,193,761,913,820;18,110,84,761,193,820,84,820,913,944|19,1,664,172,908,235;19,2,137,172,664,235;19,3,89,172,137,235,543,235,908,296;19,4,89,235,543,296,89,296,908,352;19,5,89,352,908,409,373,409,908,471;19,6,89,409,373,471,329,471,908,529;19,7,89,471,329,529,89,529,908,585;19,8,89,585,908,642,385,642,908,701;19,9,89,642,385,701,89,701,908,758,756,758,908,818;19,10,89,758,756,818,377,818,908,879;19,11,89,818,377,879,89,879,908,944|19,12,84,52,914,117;19,13,339,117,914,175;19,14,84,117,339,175,585,175,914,238;19,15,84,175,585,238,616,238,914,296;19,16,84,238,616,296,508,296,914,350;19,17,84,296,508,350,236,350,914,409;19,18,84,350,236,409,373,409,914,469;19,19,84,409,373,469,408,469,914,524;19,20,84,469,408,524,332,524,914,590;19,21,84,524,332,590,84,590,914,640,472,640,914,698;19,22,84,640,472,698,660,698,914,760;19,23,84,698,660,760,84,760,914,816;19,24,84,816,914,875;19,25,84,875,914,940|19,26,89,52,909,125,181,125,909,175;19,27,89,125,181,175,89,175,909,236;19,28,89,236,909,288,715,288,909,350;19,29,89,288,715,350,670,350,909,411;19,30,89,350,670,411,794,411,909,470;19,31,89,411,794,470,494,470,909,526;19,32,89,470,494,526,634,526,909,588;19,33,89,526,634,588,607,588,909,643;19,34,89,588,607,643,587,643,909,700;19,35,89,643,587,700,351,700,909,762;19,36,89,700,351,762,436,762,909,816;19,37,89,762,436,816,259,816,909,883;19,38,89,816,259,883,89,883,909,942|19,39,84,53,913,125,726,125,913,177;19,40,84,125,726,177;19,41,261,177,913,237;19,42,84,177,261,237,84,237,913,295;19,43,84,295,913,353,777,353,913,413;19,44,84,353,777,413,756,413,913,470;19,45,84,413,756,470,529,470,913,529;19,46,84,470,529,529,161,529,913,583;19,47,84,529,161,583,84,583,913,640;19,48,84,640,913,705,495,705,913,763;19,49,84,705,495,763,84,763,913,817;19,50,84,817,913,882;19,51,84,882,913,942|19,52,275,53,909,122;19,53,89,53,275,122,561,122,909,177;19,54,89,122,561,177,435,177,909,235;19,55,89,177,435,235,461,235,909,293;19,56,89,235,461,293,622,293,909,357;19,57,328,293,622,357;19,58,89,293,328,357,89,357,909,467,381,467,909,528;19,59,89,467,381,528,89,528,909,584;19,60,89,584,909,642,605,642,909,702;19,61,89,642,605,702,459,702,909,760;19,62,89,702,459,760,338,760,909,818;19,63,89,760,338,818,476,818,909,877;19,64,89,818,476,877,89,877,909,942|19,65,84,52,913,116,593,116,913,177;19,66,84,116,593,177,691,177,913,239;19,67,84,177,691,239,657,239,913,292;19,68,84,239,657,292,400,292,913,350;19,69,84,292,400,350,390,350,913,411;19,70,84,350,390,411,581,411,913,467;19,71,84,411,581,467,641,467,913,523;19,72,84,467,641,523,701,523,913,584;19,73,84,523,701,584,84,584,913,643;19,74,84,643,913,706;19,75,84,706,913,815,537,815,913,876;19,76,84,815,537,876,84,876,913,940|19,77,89,53,909,119;19,78,216,119,909,185;19,79,89,119,216,185,208,185,909,238;19,80,89,185,208,238,559,238,909,294;19,81,89,238,559,294,593,294,909,352;19,82,89,294,593,352,662,352,909,413;19,83,89,352,662,413,687,413,909,468;19,84,89,413,687,468;19,85,349,468,909,529;19,86,89,468,349,529,619,529,909,586;19,87,89,529,619,586,641,586,909,647;19,88,190,586,641,647;19,89,89,586,190,647,609,647,909,701;19,90,89,647,609,701,411,701,909,762;19,91,89,701,411,762;19,92,344,762,909,822;19,93,89,762,344,822,300,822,909,880;19,94,89,822,300,880,649,880,909,943;19,95,89,880,649,943|19,96,84,52,914,110,655,110,914,170;19,97,84,110,655,170,401,170,914,228;19,98,84,170,401,228,84,228,914,293;20,1,794,403,914,463;20,2,292,403,794,463;20,3,84,403,292,463,698,463,914,522;20,4,84,463,698,522;20,5,444,522,914,580;20,6,84,522,444,580,349,580,914,640;20,7,84,580,349,640,521,640,914,698;20,8,84,640,521,698,738,698,914,758;20,9,261,698,738,758;20,10,84,698,261,758,84,758,914,821,555,821,914,875;20,11,152,821,555,875;20,12,84,821,152,875,84,875,914,941|20,13,421,53,909,120;20,14,89,53,421,120,359,120,909,179;20,15,89,120,359,179,273,179,909,236;20,16,89,179,273,236,242,236,909,303;20,17,89,236,242,303,604,303,909,352;20,18,89,303,604,352,225,352,909,412;20,19,89,352,225,412,734,412,909,468;20,20,278,412,734,468;20,21,89,412,278,468,307,468,909,526;20,22,89,468,307,526,201,526,909,589;20,23,89,526,201,589,596,589,909,642;20,24,172,589,596,642;20,25,89,589,172,642,551,642,909,707;20,26,313,642,551,707;20,27,89,642,313,707,768,707,909,763;20,28,557,707,768,763;20,29,188,707,557,763;20,30,89,707,188,763,791,763,909,820;20,31,531,763,791,820;20,32,270,763,531,820;20,33,89,763,270,820,778,820,909,876;20,34,557,820,778,876;20,35,220,820,557,876;20,36,89,820,220,876,534,876,909,943;20,37,89,876,534,943|20,38,502,54,913,120;20,39,84,54,502,120,84,120,913,178,388,178,913,236;20,40,84,178,388,236,84,236,913,417;20,41,545,417,913,473;20,42,84,417,545,473,681,473,913,530;20,43,274,473,681,530;20,44,84,473,274,530,524,530,913,587;20,45,84,530,524,587,620,587,913,647;20,46,84,587,620,647;20,47,84,647,913,764,740,764,913,820;20,48,84,764,740,820,761,820,913,878;20,49,399,820,761,878;20,50,84,820,399,878,512,878,913,946;20,51,84,878,512,946|20,52,175,52,909,123;20,53,89,52,175,123,89,123,909,173,218,173,909,234;20,54,89,173,218,234,213,234,909,293;20,55,89,234,213,293,181,293,909,352;20,56,89,293,181,352,409,352,909,409;20,57,89,352,409,409,455,409,909,467;20,58,89,409,455,467,89,467,909,521,768,521,909,583;20,59,89,521,768,583;20,60,244,583,909,641;20,61,89,583,244,641,89,641,909,703,558,703,909,756;20,62,89,703,558,756,728,756,909,818;20,63,89,756,728,818,89,818,909,877;20,64,89,877,909,942|20,65,195,53,913,119;20,66,84,53,195,119,84,119,913,182,776,182,913,236;20,67,310,182,776,236;20,68,84,182,310,236,697,236,913,294;20,69,84,236,697,294,350,294,913,353;20,70,84,294,350,353,457,353,913,410;20,71,84,353,457,410,84,410,913,529,547,529,913,584;20,72,84,529,547,584,84,584,913,642,688,642,913,703;20,73,84,642,688,703,401,703,913,760;20,74,84,703,401,760,367,760,913,817;20,75,84,760,367,817,257,817,913,877;20,76,84,817,257,877,84,877,913,943|20,77,89,53,909,121,345,121,909,177;20,78,89,121,345,177,366,177,909,235;20,79,89,177,366,235,723,235,909,295;20,80,89,235,723,295,202,295,909,355;20,81,89,295,202,355,89,355,909,416,411,416,909,474;20,82,89,416,411,474,378,474,909,525;20,83,89,474,378,525,639,525,909,585;20,84,89,525,639,585,690,585,909,642;20,85,89,585,690,642,715,642,909,702;20,86,89,642,715,702,89,702,909,817,732,817,909,873;20,87,89,817,732,873,89,873,909,941|20,88,84,52,913,119,590,119,913,183;20,89,84,119,590,183,441,183,913,232;20,90,84,183,441,232,84,232,913,291,637,291,913,359;20,91,84,291,637,359,680,359,913,407;20,92,84,359,680,407;20,93,472,407,913,471;20,94,84,407,472,471,84,471,913,526,627,526,913,586;20,95,153,526,627,586;20,96,84,526,153,586,84,586,913,643,171,643,913,698;20,97,84,643,171,698,84,698,913,815,172,815,913,874;20,98,84,815,172,874,84,874,913,939|20,99,89,53,909,116,747,116,909,180;20,100,89,116,747,180;20,101,246,180,909,244;20,102,89,180,246,244,261,244,909,296;20,103,89,244,261,296,514,296,909,357;20,104,89,296,514,357,395,357,909,419;20,105,89,357,395,419,509,419,909,473;20,106,89,419,509,473;20,107,493,473,909,528;20,108,89,473,493,528,89,528,909,594;20,109,89,594,909,651,790,651,909,703;20,110,89,651,790,703,776,703,909,760;20,111,89,703,776,760,762,760,909,817;20,112,89,760,762,817,610,817,909,878;20,113,89,817,610,878,89,878,909,942|20,114,84,53,914,120,283,120,914,178;20,115,84,120,283,178,250,178,914,235;20,116,84,178,250,235,84,235,914,294;20,117,84,294,914,353,591,353,914,410;20,118,84,353,591,410;20,119,345,410,914,468;20,120,84,410,345,468,84,468,914,530,749,530,914,585;20,121,84,530,749,585,84,585,914,647;20,122,309,647,914,707;20,123,84,647,309,707,84,707,914,763,270,763,914,818;20,124,84,763,270,818,84,818,914,882,760,882,914,944;20,125,84,882,760,944|20,126,89,52,910,118;20,127,89,118,910,179,699,179,910,234;20,128,89,179,699,234,89,234,910,294;20,129,89,294,910,354;20,130,89,354,910,475,774,475,910,526;20,131,89,475,774,526,240,526,910,588;20,132,89,526,240,588,89,588,910,644,742,644,910,703;20,133,89,644,742,703,451,703,910,764;20,134,89,703,451,764,89,764,910,817,415,817,910,879;20,135,89,817,415,879,89,879,910,944|21,1,84,173,914,236;21,2,84,236,914,295,724,295,914,352;21,3,84,295,724,352,84,352,914,408,685,408,914,470;21,4,84,408,685,470,534,470,914,526;21,5,84,470,534,526,84,526,914,582;21,6,84,582,914,643;21,7,84,643,914,702,407,702,914,760;21,8,84,702,407,760,297,760,914,817;21,9,84,760,297,817,84,817,914,876;21,10,84,876,914,943|21,11,89,52,910,114,734,114,910,179;21,12,89,114,734,179;21,13,89,179,910,234,740,234,910,293;21,14,297,234,740,293;21,15,89,234,297,293,253,293,910,351;21,16,89,293,253,351,344,351,910,409;21,17,89,351,344,409,362,409,910,469;21,18,89,409,362,469,89,469,910,526;21,19,89,526,910,581,423,581,910,642;21,20,89,581,423,642,706,642,910,700;21,21,89,642,706,700;21,22,89,700,910,760,685,760,910,817;21,23,240,760,685,817;21,24,89,760,240,817,89,817,910,943|21,25,84,52,914,119,603,119,914,176;21,26,84,119,603,176,486,176,914,234;21,27,84,176,486,234,613,234,914,294;21,28,84,234,613,294,84,294,914,357;21,29,84,357,914,410,417,410,914,469;21,30,84,410,417,469,84,469,914,522,369,522,914,588;21,31,84,522,369,588,84,588,914,642,717,642,914,700;21,32,84,642,717,700,608,700,914,760;21,33,84,700,608,760,468,760,914,817;21,34,84,760,468,817,388,817,914,875;21,35,84,817,388,875,84,875,914,943|21,36,89,57,910,189,683,189,910,240;21,37,89,189,683,240,503,240,910,299;21,38,89,240,503,299,534,299,910,356;21,39,89,299,534,356,89,356,910,417,626,417,910,479;21,40,89,417,626,479,320,479,910,536;21,41,89,479,320,536,89,536,910,589,571,589,910,654;21,42,89,589,571,654,89,654,910,708;21,43,89,708,910,758,359,758,910,821;21,44,89,758,359,821,89,821,910,947|21,45,84,55,913,128,652,128,913,181;21,46,84,128,652,181,335,181,913,238;21,47,84,181,335,238,84,238,913,355;21,48,84,355,913,409,718,409,913,469;21,49,84,409,718,469,660,469,913,527;21,50,84,469,660,527,710,527,913,585;21,51,84,527,710,585,683,585,913,647;21,52,84,585,683,647,603,647,913,702;21,53,152,647,603,702;21,54,84,647,152,702,281,702,913,760;21,55,84,702,281,760,476,760,913,820;21,56,84,760,476,820,84,820,913,877;21,57,84,877,913,943|21,58,89,54,909,123;21,59,89,123,909,179;21,60,236,179,909,236;21,61,89,179,236,236,267,236,909,295;21,62,89,236,267,295,407,295,909,359;21,63,89,295,407,359,291,359,909,411;21,64,89,359,291,411,250,411,909,469;21,65,89,411,250,469,160,469,909,527;21,66,89,469,160,527,89,527,909,586,685,586,909,646;21,67,89,586,685,646,640,646,909,704;21,68,89,646,640,704,756,704,909,762;21,69,89,704,756,762;21,70,240,762,909,821;21,71,89,762,240,821,214,821,909,878;21,72,89,821,214,878,89,878,909,945|21,73,84,52,914,173,734,173,914,235;21,74,84,173,734,235,84,235,914,302,709,302,914,351;21,75,84,302,709,351;21,76,84,351,914,408,390,408,914,468;21,77,84,408,390,468,84,468,914,524,702,524,914,583;21,78,84,524,702,583,84,583,914,642;21,79,84,642,914,758;21,80,84,758,914,813,581,813,914,877;21,81,84,813,581,877,84,877,914,942|21,82,89,52,910,118,423,118,910,176;21,83,89,118,423,176,89,176,910,236;21,84,89,236,910,351;21,85,89,351,910,411;21,86,89,411,910,468;21,87,89,468,910,585,455,585,910,643;21,88,89,585,455,643,264,643,910,702;21,89,89,643,264,702,89,702,910,761;21,90,89,761,910,944|21,91,84,55,913,121,288,121,913,178;21,92,84,121,288,178,84,178,913,238;21,93,84,238,913,301;21,94,84,301,913,350,404,350,913,411;21,95,84,350,404,411,362,411,913,469;21,96,84,411,362,469,84,469,913,533;21,97,84,533,913,644,674,644,913,701;21,98,84,644,674,701,280,701,913,760;21,99,84,701,280,760,84,760,913,818;21,100,265,818,913,876;21,101,84,818,265,876,84,876,913,943|21,102,89,55,909,125,717,125,909,179;21,103,89,125,717,179,89,179,909,237;21,104,89,237,909,353,710,353,909,413;21,105,89,353,710,413,89,413,909,470;21,106,324,470,909,527;21,107,89,470,324,527,491,527,909,585;21,108,89,527,491,585,89,585,909,644;21,109,89,644,909,707,467,707,909,764;21,110,89,707,467,764,381,764,909,819;21,111,89,764,381,819,381,819,909,876;21,112,89,819,381,876,89,876,909,943|22,1,84,172,913,233;22,2,84,233,913,347,503,347,913,408;22,3,84,347,503,408,326,408,913,478;22,4,84,408,326,478,84,478,913,526;22,5,84,526,913,941|22,6,89,52,909,117,779,117,909,174;22,7,89,117,779,174,752,174,909,234;22,8,89,174,752,234,634,234,909,299;22,9,89,234,634,299,169,299,909,350;22,10,89,299,169,350,256,350,909,409;22,11,89,350,256,409,89,409,909,524,551,524,909,582;22,12,89,524,551,582,284,582,909,640;22,13,89,582,284,640,89,640,909,698;22,14,89,698,909,756,204,756,909,818;22,15,89,756,204,818,89,818,909,937|22,16,84,52,913,120;22,17,84,120,913,229,304,229,913,293;22,18,84,229,304,293,84,293,913,469,368,469,913,525;22,19,84,469,368,525,84,525,913,584,261,584,913,642;22,20,84,584,261,642,558,642,913,699;22,21,184,642,558,699;22,22,84,642,184,699,84,699,913,756,752,756,913,817;22,23,84,756,752,817,84,817,913,941|22,24,89,52,909,118;22,25,89,118,909,293;22,26,89,293,909,413,712,413,909,474;22,27,89,413,712,474,247,474,909,532;22,28,89,474,247,532,89,532,909,638,414,638,909,698;22,29,89,638,414,698,89,698,909,756;22,30,89,756,909,940|22,31,84,52,914,181;22,32,84,181,914,232;22,33,84,232,914,291,746,291,914,354;22,34,84,291,746,354,84,354,914,412,509,412,914,469;22,35,84,412,509,469,84,469,914,523,544,523,914,583;22,36,84,523,544,583,84,583,914,704,526,704,914,758;22,37,84,704,526,758,84,758,914,815,301,815,914,882;22,38,84,815,301,882,84,882,914,943|22,39,89,53,910,120,757,120,910,179;22,40,89,120,757,179,89,179,910,353,755,353,910,409;22,41,89,353,755,409,89,409,910,470,557,470,910,526;22,42,89,470,557,526,408,526,910,584;22,43,89,526,408,584,777,584,910,645;22,44,89,584,777,645,380,645,910,701;22,45,89,645,380,701,89,701,910,763,529,763,910,819;22,46,89,763,529,819,89,819,910,943|22,47,84,53,914,118,361,118,914,178;22,48,84,118,361,178,84,178,914,235;22,49,212,235,914,293;22,50,84,235,212,293,84,293,914,353;22,51,84,353,914,411,731,411,914,469;22,52,84,411,731,469,84,469,914,533,214,533,914,585;22,53,84,533,214,585,84,585,914,643,225,643,914,702;22,54,84,643,225,702,84,702,914,817,690,817,914,876;22,55,84,817,690,876,84,876,914,943|22,56,89,52,910,118,241,118,910,175;22,57,89,118,241,175,89,175,910,232,715,232,910,295;22,58,89,232,715,295,89,295,910,350,608,350,910,410;22,59,89,350,608,410,544,410,910,468;22,60,89,410,544,468,89,468,910,525,621,525,910,583;22,61,89,525,621,583,89,583,910,649,732,649,910,699;22,62,89,649,732,699,89,699,910,758;22,63,89,758,910,815,355,815,910,874;22,64,89,815,355,874,89,874,910,942|22,65,84,53,914,183,270,183,914,236;22,66,84,183,270,236,84,236,914,294;22,67,84,294,914,415;22,68,239,415,914,470;22,69,84,415,239,470,84,470,914,527;22,70,84,527,914,592,249,592,914,648;22,71,84,592,249,648,84,648,914,705,426,705,914,764;22,72,84,705,426,764,84,764,914,945|22,73,89,52,909,231,459,231,909,294;22,74,89,231,459,294,525,294,909,355;22,75,89,294,525,355,212,355,909,411;22,76,89,355,212,411,89,411,909,476;22,77,89,476,909,586;22,78,89,586,909,947|23,1,594,173,913,234;23,2,84,173,594,234;23,3,404,234,913,294;23,4,84,234,404,294,746,294,913,350;23,5,205,294,746,350;23,6,84,294,205,350,219,350,913,408;23,7,84,350,219,408,382,408,913,468;23,8,84,408,382,468,656,468,913,524;23,9,183,468,656,524;23,10,84,468,183,524,684,524,913,586;23,11,84,524,684,586;23,12,323,586,913,644;23,13,84,586,323,644,635,644,913,704;23,14,84,644,635,704,84,704,913,754,158,754,913,815;23,15,84,754,158,815,537,815,913,874;23,16,84,815,537,874;23,17,84,874,913,940|23,18,89,52,908,120,576,120,908,179;23,19,89,120,576,179,225,179,908,238;23,20,89,179,225,238,89,238,908,292;23,21,89,292,908,349,493,349,908,409;23,22,89,349,493,409;23,23,89,409,908,466,349,466,908,525;23,24,89,466,349,525,89,525,908,642,737,642,908,703;23,25,89,642,737,703;23,26,425,703,908,758;23,27,89,703,425,758,89,758,908,942|23,28,84,54,915,122,542,122,915,180;23,29,84,122,542,180,674,180,915,236;23,30,209,180,674,236;23,31,84,180,209,236,568,236,915,296;23,32,84,236,568,296,385,296,915,353;23,33,84,296,385,353,84,353,915,468,691,468,915,527;23,34,84,468,691,527;23,35,84,527,915,585;23,36,383,585,915,644;23,37,84,585,383,644,246,644,915,702;23,38,84,644,246,702,214,702,915,760;23,39,84,702,214,760,582,760,915,826;23,40,84,760,582,826;23,41,84,826,915,878,705,878,915,944;23,42,84,878,705,944|23,43,324,52,910,116;23,44,89,52,324,116,89,116,910,171,301,171,910,234;23,45,89,171,301,234,359,234,910,294;23,46,89,234,359,294,475,294,910,352;23,47,89,294,475,352,563,352,910,408;23,48,89,352,563,408;23,49,216,408,910,466;23,50,89,408,216,466,89,466,910,529;23,51,89,529,910,582,654,582,910,641;23,52,89,582,654,641,742,641,910,698;23,53,89,641,742,698,756,698,910,758;23,54,345,698,756,758;23,55,89,698,345,758,614,758,910,819;23,56,89,758,614,819;23,57,264,819,910,873;23,58,89,819,264,873,515,873,910,941;23,59,89,873,515,941|23,60,84,52,913,122;23,61,247,122,913,177;23,62,84,122,247,177,84,177,913,234;23,63,84,234,913,295,651,295,913,354;23,64,84,295,651,354,736,354,913,412;23,65,222,354,736,412;23,66,84,354,222,412,84,412,913,466;23,67,412,466,913,526;23,68,84,466,412,526,388,526,913,585;23,69,84,526,388,585,620,585,913,646;23,70,84,585,620,646,513,646,913,707;23,71,84,646,513,707,84,707,913,760,564,760,913,822;23,72,84,760,564,822,621,822,913,878;23,73,84,822,621,878;23,74,84,878,913,941|23,75,89,52,910,119,721,119,910,185;23,76,89,119,721,185,662,185,910,238;23,77,89,185,662,238,575,238,910,298;23,78,89,238,575,298,470,298,910,352;23,79,89,298,470,352,609,352,910,411;23,80,89,352,609,411,424,411,910,470;23,81,89,411,424,470,694,470,910,527;23,82,89,470,694,527,662,527,910,585;23,83,89,527,662,585,395,585,910,646;23,84,89,585,395,646,421,646,910,702;23,85,89,646,421,702,637,702,910,763;23,86,89,702,637,763,720,763,910,819;23,87,185,763,720,819;23,88,89,763,185,819,89,819,910,878,609,878,910,945;23,89,89,878,609,945|23,90,325,52,914,115;23,91,84,52,325,115,84,115,914,232;23,92,208,232,914,291;23,93,84,232,208,291,584,291,914,350;23,94,84,291,584,350;23,95,240,350,914,408;23,96,84,350,240,408,228,408,914,467;23,97,84,408,228,467,370,467,914,522;23,98,84,467,370,522,702,522,914,581;23,99,84,522,702,581,730,581,914,645;23,100,84,581,730,645,84,645,914,705;23,101,84,705,914,763;23,102,167,763,914,815;23,103,84,763,167,815,84,815,914,876,715,876,914,941;23,104,84,876,715,941|23,105,89,52,908,116;23,106,89,116,908,174;23,107,89,174,908,233;23,108,428,233,908,291;23,109,89,233,428,291,89,291,908,345,664,345,908,409;23,110,89,345,664,409,514,409,908,466;23,111,89,409,514,466,514,466,908,523;23,112,89,466,514,523,746,523,908,584;23,113,89,523,746,584;23,114,89,584,908,640;23,115,89,640,908,697;23,116,89,697,908,760;23,117,89,760,908,883;23,118,89,883,908,941|24,1,84,173,913,236;24,2,84,236,913,354,601,354,913,415;24,3,84,354,601,415,195,415,913,472;24,4,84,415,195,472,84,472,913,526,148,526,913,584;24,5,84,526,148,584,185,584,913,643;24,6,84,584,185,643,84,643,913,704,438,704,913,767;24,7,84,704,438,767,616,767,913,822;24,8,84,767,616,822,577,822,913,875;24,9,84,822,577,875,724,875,913,942;24,10,84,875,724,942|24,11,89,58,909,185,489,185,909,240;24,12,89,185,489,240,160,240,909,298;24,13,89,240,160,298,89,298,909,356,533,356,909,414;24,14,89,356,533,414,89,414,909,472;24,15,89,472,909,529,366,529,909,589;24,16,89,529,366,589,89,589,909,644,762,644,909,705;24,17,89,644,762,705,742,705,909,763;24,18,142,705,742,763;24,19,89,705,142,763,89,763,909,828,181,828,909,885;24,20,89,828,181,885,89,885,909,947|24,21,84,53,913,232,377,232,913,296;24,22,84,232,377,296,84,296,913,413,524,413,913,469;24,23,84,413,524,469,84,469,913,524,769,524,913,590;24,24,84,524,769,590,672,590,913,644;24,25,84,590,672,644,580,644,913,702;24,26,84,644,580,702,84,702,913,761,181,761,913,820;24,27,84,761,181,820,84,820,913,945|24,28,89,54,909,177,614,177,909,241;24,29,89,177,614,241,89,241,909,302,722,302,909,355;24,30,89,302,722,355,89,355,909,413;24,31,89,413,909,947|24,32,84,52,913,182;24,33,84,182,913,470;24,34,84,470,913,526,472,526,913,583;24,35,84,526,472,583,84,583,913,817,473,817,913,880;24,36,84,817,473,880,84,880,913,941|24,37,89,52,909,175;24,38,89,175,909,236,495,236,909,297;24,39,89,236,495,297,89,297,909,414;24,40,89,414,909,529,221,529,909,585;24,41,89,529,221,585,89,585,909,651,229,651,909,699;24,42,89,651,229,699,349,699,909,757;24,43,89,699,349,757,89,757,909,941|24,44,84,54,912,126;24,45,84,126,912,241,457,241,912,296;24,46,84,241,457,296,261,296,912,354;24,47,84,296,261,354,84,354,912,412,477,412,912,468;24,48,84,412,477,468,346,468,912,529;24,49,84,468,346,529,586,529,912,587;24,50,84,529,586,587,157,587,912,644;24,51,84,587,157,644,84,644,912,699,166,699,912,759;24,52,84,699,166,759,84,759,912,817;24,53,84,817,912,942|24,54,89,55,910,176,606,176,910,247;24,55,89,176,606,247,89,247,910,474;24,56,89,474,910,525,716,525,910,588;24,57,89,525,716,588,413,588,910,647;24,58,89,588,413,647,89,647,910,946|24,59,84,52,913,175,416,175,913,233;24,60,84,175,416,233,84,233,913,351,476,351,913,416;24,61,84,351,476,416,84,416,913,941|24,62,89,52,908,293,455,293,908,350;24,63,89,293,455,350,89,350,908,467,189,467,908,528;24,64,89,467,189,528,89,528,908,643;25,1,89,757,908,817;25,2,89,817,908,944|25,3,84,53,913,178,561,178,913,236;25,4,84,178,561,236,84,236,913,293,759,293,913,352;25,5,84,293,759,352,501,352,913,408;25,6,84,352,501,408,84,408,913,469;25,7,84,469,913,587;25,8,84,587,913,640,186,640,913,702;25,9,84,640,186,702,84,702,913,757,749,757,913,819;25,10,84,757,749,819,151,819,913,878;25,11,84,819,151,878,84,878,913,944|25,12,89,52,909,117;25,13,89,117,909,176;25,14,89,176,909,233;25,15,89,233,909,289,569,289,909,350;25,16,89,289,569,350,366,350,909,410;25,17,89,350,366,410,89,410,909,462,436,462,909,528;25,18,89,462,436,528,89,528,909,646;25,19,89,646,909,757;25,20,89,757,909,941|25,21,84,56,913,181;25,22,84,181,913,243,633,243,913,297;25,23,84,243,633,297,665,297,913,355;25,24,84,297,665,355,631,355,913,414;25,25,84,355,631,414,756,414,913,472;25,26,84,414,756,472,606,472,913,533;25,27,84,472,606,533,353,533,913,593;25,28,84,533,353,593,602,593,913,649;25,29,84,593,602,649,387,649,913,706;25,30,84,649,387,706,270,706,913,762;25,31,84,706,270,762,84,762,913,824,738,824,913,880;25,32,84,824,738,880,84,880,913,946|25,33,89,53,909,118;25,34,89,118,909,177,471,177,909,235;25,35,89,177,471,235,306,235,909,294;25,36,89,235,306,294,89,294,909,352;25,37,89,352,909,416,294,416,909,468;25,38,89,416,294,468,221,468,909,526;25,39,89,468,221,526,269,526,909,583;25,40,89,526,269,583,89,583,909,644,404,644,909,701;25,41,89,644,404,701,252,701,909,759;25,42,89,701,252,759,89,759,909,813,194,813,909,876;25,43,89,813,194,876,89,876,909,944|25,44,84,53,915,123,481,123,915,182;25,45,84,123,481,182,84,182,915,235;25,46,446,235,915,299;25,47,84,235,446,299,174,299,915,352;25,48,84,299,174,352,84,352,915,417,589,417,915,469;25,49,84,417,589,469,373,469,915,526;25,50,84,469,373,526,231,526,915,585;25,51,84,526,231,585,479,585,915,650;25,52,84,585,479,650,557,650,915,709;25,53,84,650,557,709,84,709,915,762,613,762,915,818;25,54,84,762,613,818,393,818,915,877;25,55,84,818,393,877,84,877,915,944|25,56,393,54,909,118;25,57,89,54,393,118,204,118,909,181;25,58,89,118,204,181,89,181,909,245,534,245,909,294;25,59,89,245,534,294,89,294,909,350,623,350,909,411;25,60,89,350,623,411,196,411,909,470;25,61,89,411,196,470,89,470,909,525,767,525,909,586;25,62,89,525,767,586,483,586,909,644;25,63,89,586,483,644,89,644,909,701;25,64,233,701,909,761;25,65,89,701,233,761,89,761,909,817,774,817,909,877;25,66,286,817,774,877;25,67,89,817,286,877,89,877,909,944|25,68,84,53,913,179,440,179,913,236;25,69,84,179,440,236,334,236,913,294;25,70,84,236,334,294,84,294,913,413;25,71,84,413,913,470;25,72,84,470,913,531;25,73,84,531,913,588,622,588,913,646;25,74,84,588,622,646,84,646,913,707,745,707,913,763;25,75,84,707,745,763,362,763,913,821;25,76,84,763,362,821,441,821,913,883;25,77,84,821,441,883,84,883,913,947|26,1,772,173,909,239;26,2,384,173,772,239;26,3,89,173,384,239,652,239,909,294;26,4,89,239,652,294,571,294,909,353;26,5,89,294,571,353,569,353,909,413;26,6,89,353,569,413,708,413,909,472;26,7,89,413,708,472;26,8,354,472,909,529;26,9,89,472,354,529,766,529,909,590;26,10,229,529,766,590;26,11,89,529,229,590,726,590,909,644;26,12,311,590,726,644;26,13,89,590,311,644,378,644,909,702;26,14,89,644,378,702,712,702,909,761;26,15,89,702,712,761;26,16,292,761,909,819;26,17,89,761,292,819,693,819,909,880;26,18,89,819,693,880,749,880,909,945;26,19,89,880,749,945|26,20,442,54,914,120;26,21,84,54,442,120,315,120,914,182;26,22,84,120,315,182,498,182,914,236;26,23,84,182,498,236;26,24,84,236,914,295;26,25,468,295,914,352;26,26,84,295,468,352,735,352,914,411;26,27,84,352,735,411;26,28,84,411,914,472;26,29,84,472,914,528;26,30,431,528,914,590;26,31,84,528,431,590,646,590,914,644;26,32,84,590,646,644;26,33,341,644,914,703;26,34,84,644,341,703,547,703,914,761;26,35,84,703,547,761,540,761,914,819;26,36,84,761,540,819,734,819,914,883;26,37,322,819,734,883;26,38,84,819,322,883,564,883,914,944;26,39,84,883,564,944|26,40,350,52,910,118;26,41,89,52,350,118,232,118,910,175;26,42,89,118,232,175,563,175,910,233;26,43,89,175,563,233;26,44,89,233,910,291,742,291,910,350;26,45,89,291,742,350;26,46,525,350,910,412;26,47,89,350,525,412;26,48,596,412,910,466;26,49,89,412,596,466,89,466,910,523,322,523,910,583;26,50,89,523,322,583,628,583,910,641;26,51,89,583,628,641,663,641,910,701;26,52,89,641,663,701,742,701,910,760;26,53,239,701,742,760;26,54,89,701,239,760,666,760,910,822;26,55,406,760,666,822;26,56,89,760,406,822;26,57,472,822,910,875;26,58,89,822,472,875;26,59,428,875,910,942;26,60,89,875,428,942|26,61,84,52,913,118;26,62,447,118,913,179;26,63,84,118,447,179,84,179,913,235;26,64,578,235,913,293;26,65,84,235,578,293;26,66,522,293,913,351;26,67,84,293,522,351,584,351,913,411;26,68,84,351,584,411;26,69,552,411,913,469;26,70,84,411,552,469;26,71,230,469,913,525;26,72,84,469,230,525,554,525,913,583;26,73,165,525,554,583;26,74,84,525,165,583,390,583,913,642;26,75,84,583,390,642,727,642,913,700;26,76,278,642,727,700;26,77,84,642,278,700,628,700,913,761;26,78,244,700,628,761;26,79,84,700,244,761,598,761,913,820;26,80,194,761,598,820;26,81,84,761,194,820,585,820,913,883;26,82,84,820,585,883,716,883,913,943;26,83,84,883,716,943|26,84,401,52,910,116;26,85,89,52,401,116,767,116,910,176;26,86,281,116,767,176;26,87,89,116,281,176,749,176,910,241;26,88,378,176,749,241;26,89,89,176,378,241,760,241,910,292;26,90,339,241,760,292;26,91,89,241,339,292,746,292,910,350;26,92,310,292,746,350;26,93,89,292,310,350,574,350,910,409;26,94,194,350,574,409;26,95,89,350,194,409,647,409,910,473;26,96,271,409,647,473;26,97,89,409,271,473,683,473,910,532;26,98,291,473,683,532;26,99,89,473,291,532,705,532,910,587;26,100,415,532,705,587;26,101,150,532,415,587;26,102,89,532,150,587,450,587,910,643;26,103,89,587,450,643,611,643,910,703;26,104,190,643,611,703;26,105,89,643,190,703,605,703,910,762;26,106,89,703,605,762;26,107,589,762,910,819;26,108,274,762,589,819;26,109,89,762,274,819,253,819,910,881;26,110,89,819,253,881,708,881,910,945;26,111,89,881,708,945|26,112,396,53,915,124;26,113,84,53,396,124,694,124,915,177;26,114,317,124,694,177;26,115,84,124,317,177,786,177,915,238;26,116,203,177,786,238;26,117,84,177,203,238,643,238,915,300;26,118,84,238,643,300,660,300,915,358;26,119,84,300,660,358;26,120,524,358,915,411;26,121,84,358,524,411,620,411,915,470;26,122,188,411,620,470;26,123,84,411,188,470,670,470,915,527;26,124,204,470,670,527;26,125,84,470,204,527,689,527,915,585;26,126,354,527,689,585;26,127,84,527,354,585,325,585,915,650;26,128,84,585,325,650,667,650,915,707;26,129,84,650,667,707;26,130,436,707,915,761;26,131,84,707,436,761;26,132,389,761,915,824;26,133,84,761,389,824;26,134,627,824,915,880;26,135,84,824,627,880;26,136,84,880,915,946|26,137,514,52,910,118;26,138,214,52,514,118;26,139,89,52,214,118,89,118,910,176;26,140,491,176,910,237;26,141,135,176,491,237;26,142,89,176,135,237,425,237,910,293;26,143,89,237,425,293;26,144,560,293,910,356;26,145,89,293,560,356,568,356,910,410;26,146,89,356,568,410;26,147,592,410,910,475;26,148,89,410,592,475;26,149,403,475,910,529;26,150,89,475,403,529;26,151,478,529,910,589;26,152,89,529,478,589,660,589,910,644;26,153,192,589,660,644;26,154,89,589,192,644,153,644,910,701;26,155,89,644,153,701,270,701,910,760;26,156,89,701,270,760,412,760,910,817;26,157,89,760,412,817,737,817,910,876;26,158,89,817,737,876,590,876,910,944;26,159,89,876,590,944|26,160,465,53,913,118;26,161,84,53,465,118,766,118,913,177;26,162,466,118,766,177;26,163,162,118,466,177;26,164,84,118,162,177,84,177,913,238;26,165,499,238,913,293;26,166,84,238,499,293,418,293,913,352;26,167,84,293,418,352,537,352,913,413;26,168,84,352,537,413;26,169,474,413,913,471;26,170,84,413,474,471;26,171,576,471,913,528;26,172,305,471,576,528;26,173,84,471,305,528,502,528,913,585;26,174,84,528,502,585,736,585,913,644;26,175,306,585,736,644;26,176,84,585,306,644,627,644,913,702;26,177,201,644,627,702;26,178,84,644,201,702,680,702,913,760;26,179,348,702,680,760;26,180,84,702,348,760,357,760,913,822;26,181,84,760,357,822,550,822,913,879;26,182,84,822,550,879;26,183,84,879,913,945|26,184,370,53,910,119;26,185,89,53,370,119,690,119,910,177;26,186,89,119,690,177,674,177,910,236;26,187,89,177,674,236,659,236,910,299;26,188,224,236,659,299;26,189,89,236,224,299,89,299,910,352;26,190,269,352,910,411;26,191,89,352,269,411,607,411,910,469;26,192,193,411,607,469;26,193,89,411,193,469,664,469,910,531;26,194,202,469,664,531;26,195,89,469,202,531,696,531,910,587;26,196,360,531,696,587;26,197,89,531,360,587,389,587,910,644;26,198,89,587,389,644,722,644,910,703;26,199,294,644,722,703;26,200,89,644,294,703,573,703,910,762;26,201,89,703,573,762,744,762,910,819;26,202,229,762,744,819;26,203,89,762,229,819,562,819,910,877;26,204,209,819,562,877;26,205,89,819,209,877,574,877,910,945;26,206,89,877,574,945|26,207,317,52,912,117;26,208,84,52,317,117,396,117,912,175;26,209,84,117,396,175,730,175,912,234;26,210,320,175,730,234;26,211,84,175,320,234,556,234,912,299;26,212,84,234,556,299;26,213,84,299,912,354;26,214,496,354,912,412;26,215,84,354,496,412,664,412,912,467;26,216,84,412,664,467;26,217,455,467,912,526;26,218,84,467,455,526;26,219,494,526,912,583;26,220,84,526,494,583;26,221,329,583,912,644;26,222,84,583,329,644,699,644,912,702;26,223,84,644,699,702;26,224,478,702,912,757;26,225,84,702,478,757,715,757,912,815;26,226,227,757,715,815;26,227,84,757,227,815,84,815,912,941|27,1,285,173,912,239;27,2,89,173,285,239,726,239,912,293;27,3,89,239,726,293,717,293,912,355;27,4,89,293,717,355,737,355,912,410;27,5,89,355,737,410,706,410,912,469;27,6,172,410,706,469;27,7,89,410,172,469,89,469,912,530,660,530,912,586;27,8,89,530,660,586,533,586,912,644;27,9,89,586,533,644;27,10,89,644,912,700,325,700,912,759;27,11,89,700,325,759,446,759,912,819;27,12,89,759,446,819,89,819,912,882,748,882,912,943;27,13,89,882,748,943|27,14,84,52,913,110,547,110,913,170;27,15,84,110,547,170,84,170,913,232;27,16,84,232,913,346;27,17,84,346,913,406,741,406,913,464;27,18,84,406,741,464,84,464,913,518,697,518,913,579;27,19,84,518,697,579,84,579,913,695;27,20,84,695,913,750,657,750,913,811;27,21,84,750,657,811,458,811,913,871;27,22,84,811,458,871,84,871,913,942|27,23,89,53,910,120,653,120,910,176;27,24,89,120,653,176,89,176,910,238,633,238,910,297;27,25,89,238,633,297,152,297,910,351;27,26,89,297,152,351,340,351,910,409;27,27,89,351,340,409,366,409,910,469;27,28,89,409,366,469,251,469,910,531;27,29,89,469,251,531,384,531,910,585;27,30,89,531,384,585,533,585,910,642;27,31,89,585,533,642;27,32,89,642,910,700,724,700,910,758;27,33,89,700,724,758,494,758,910,818;27,34,89,758,494,818,89,818,910,875;27,35,89,875,910,943|27,36,84,52,915,118,403,118,915,180;27,37,84,118,403,180,84,180,915,238;27,38,84,238,915,294;27,39,84,294,915,355,572,355,915,410;27,40,84,355,572,410,84,410,915,529,315,529,915,585;27,41,84,529,315,585,158,585,915,641;27,42,84,585,158,641,84,641,915,697,689,697,915,757;27,43,84,697,689,757,732,757,915,820;27,44,84,757,732,820,84,820,915,941|27,45,89,53,909,118,457,118,909,183;27,46,89,118,457,183,89,183,909,236,682,236,909,294;27,47,89,236,682,294,381,294,909,352;27,48,89,294,381,352,89,352,909,411;27,49,89,411,909,469,247,469,909,526;27,50,89,469,247,526,196,526,909,591;27,51,89,526,196,591,89,591,909,648,685,648,909,701;27,52,89,648,685,701,392,701,909,760;27,53,89,701,392,760,588,760,909,818;27,54,89,760,588,818,438,818,909,876;27,55,89,818,438,876,89,876,909,943|27,56,84,52,913,118,256,118,913,176;27,57,84,118,256,176,229,176,913,234;27,58,84,176,229,234,314,234,913,294;27,59,84,234,314,294,84,294,913,352;27,60,84,352,913,530;27,61,84,530,913,645,459,645,913,704;27,62,84,645,459,704,84,704,913,753,351,753,913,820;27,63,84,753,351,820,84,820,913,942|27,64,89,52,909,113,144,113,909,174;27,65,89,113,144,174,89,174,909,230,638,230,909,289;27,66,89,230,638,289,415,289,909,347;27,67,89,289,415,347,304,347,909,406;27,68,89,347,304,406,89,406,909,464;27,69,89,464,909,524;27,70,89,524,909,588;27,71,227,588,909,639;27,72,89,588,227,639,225,639,909,697;27,73,89,639,225,697,160,697,909,762;27,74,89,697,160,762,292,762,909,814;27,75,89,762,292,814,333,814,909,877;27,76,89,814,333,877,89,877,909,941|27,77,431,52,913,114;27,78,84,52,431,114,469,114,913,174;27,79,84,114,469,174,682,174,913,236;27,80,84,174,682,236,643,236,913,293;27,81,84,236,643,293,263,293,913,354;27,82,84,293,263,354,84,354,913,404,454,404,913,464;27,83,84,404,454,464,328,464,913,522;27,84,84,464,328,522,84,522,913,585;27,85,158,585,913,642;27,86,84,585,158,642,84,642,913,694,517,694,913,760;27,87,84,694,517,760,84,760,913,810,751,810,913,871;27,88,84,810,751,871,84,871,913,939|27,89,89,52,909,121;27,90,89,121,909,175,658,175,909,234;27,91,89,175,658,234,89,234,909,292;27,92,89,292,909,352,326,352,909,409;27,93,89,352,326,409,89,409,909,469;28,1,757,581,909,642;28,2,298,581,757,642;28,3,89,581,298,642,172,642,909,701;28,4,89,642,172,701,89,701,909,819,633,819,909,875;28,5,89,819,633,875,89,875,909,941|28,6,84,53,913,121,453,121,913,177;28,7,84,121,453,177,84,177,913,293;28,8,84,293,913,410;28,9,84,410,913,526;28,10,84,526,913,591,197,591,913,643;28,11,84,591,197,643,84,643,913,701;28,12,84,701,913,824;28,13,84,824,913,943|28,14,89,52,909,118,686,118,909,176;28,15,89,118,686,176,89,176,909,358,776,358,909,409;28,16,89,358,776,409,609,409,909,467;28,17,89,409,609,467,609,467,909,533;28,18,89,467,609,533,89,533,909,585,771,585,909,642;28,19,89,585,771,642,89,642,909,760,710,760,909,817;28,20,89,760,710,817,89,817,909,878;28,21,89,878,909,943|28,22,84,52,913,122,722,122,913,177;28,23,84,122,722,177,84,177,913,291,631,291,913,359;28,24,84,291,631,359,356,359,913,412;28,25,84,359,356,412,84,412,913,521,315,521,913,583;28,26,84,521,315,583,84,583,913,643;28,27,84,643,913,818,659,818,913,876;28,28,84,818,659,876,84,876,913,943|28,29,89,52,910,235;28,30,89,235,910,347,684,347,910,409;28,31,89,347,684,409,89,409,910,467,551,467,910,531;28,32,89,467,551,531,89,531,910,642,506,642,910,700;28,33,89,642,506,700,576,700,910,759;28,34,89,700,576,759,89,759,910,817;28,35,89,817,910,942|28,36,84,55,913,179;28,37,84,179,913,302;28,38,84,302,913,469;28,39,84,469,913,528,496,528,913,592;28,40,84,528,496,592,84,592,913,643;28,41,84,643,913,701,620,701,913,760;28,42,84,701,620,760,277,760,913,820;28,43,84,760,277,820,84,820,913,943|28,44,89,53,910,121,649,121,910,177;28,45,89,121,649,177,89,177,910,238,401,238,910,294;28,46,89,238,401,294,89,294,910,413;28,47,89,413,910,533,614,533,910,585;28,48,89,533,614,585,89,585,910,701;28,49,89,701,910,760,523,760,910,817;28,50,89,760,523,817,89,817,910,943|28,51,182,55,914,120;28,52,84,55,182,120,232,120,914,184;28,53,84,120,232,184,84,184,914,238,728,238,914,296;28,54,84,238,728,296,276,296,914,354;28,55,84,296,276,354,84,354,914,408,475,408,914,476;28,56,84,408,475,476,84,476,914,530;28,57,84,530,914,645,345,645,914,703;28,58,84,645,345,703,84,703,914,758,315,758,914,820;28,59,84,758,315,820,84,820,914,945|28,60,89,56,910,118,436,118,910,180;28,61,89,118,436,180,89,180,910,235,625,235,910,300;28,62,89,235,625,300,579,300,910,354;28,63,89,300,579,354,89,354,910,413,557,413,910,470;28,64,89,413,557,470,89,470,910,529;28,65,217,529,910,591;28,66,89,529,217,591,277,591,910,646;28,67,89,591,277,646,89,646,910,703;28,68,89,703,910,757,445,757,910,822;28,69,89,757,445,822,461,822,910,878;28,70,89,822,461,878,89,878,910,945|28,71,84,52,913,174;28,72,84,174,913,292,551,292,913,350;28,73,84,292,551,350,84,350,913,404,674,404,913,467;28,74,84,404,674,467,589,467,913,526;28,75,84,467,589,526,84,526,913,579,539,579,913,640;28,76,84,579,539,640,84,640,913,764,601,764,913,816;28,77,84,764,601,816,84,816,913,941|28,78,89,56,909,179,342,179,909,241;28,79,89,179,342,241,89,241,909,299,259,299,909,356;28,80,89,299,259,356,89,356,909,408,318,408,909,470;28,81,89,408,318,470,89,470,909,530,366,530,909,592;28,82,89,530,366,592,89,592,909,700,524,700,909,768;28,83,89,700,524,768,89,768,909,821;28,84,89,821,909,944|28,85,84,52,914,121,214,121,914,177;28,86,84,121,214,177,84,177,914,236,442,236,914,293;28,87,84,236,442,293,84,293,914,356,658,356,914,413;28,88,84,356,658,413,84,413,914,467;29,1,787,580,914,642;29,2,84,580,787,642,706,642,914,699;29,3,84,642,706,699,442,699,914,758;29,4,84,699,442,758,307,758,914,817;29,5,84,758,307,817,163,817,914,881;29,6,84,817,163,881,84,881,914,942|29,7,89,54,910,120,323,120,910,179;29,8,89,120,323,179,89,179,910,295;29,9,89,295,910,352;29,10,89,352,910,532;29,11,89,532,910,586;29,12,89,586,910,702,522,702,910,762;29,13,89,702,522,762,89,762,910,819;29,14,89,819,910,945|29,15,84,52,913,118;29,16,84,118,913,171,382,171,913,234;29,17,84,171,382,234,84,234,913,357,277,357,913,409;29,18,84,357,277,409,84,409,913,472,703,472,913,525;29,19,84,472,703,525,372,525,913,583;29,20,84,525,372,583,84,583,913,643,428,643,913,701;29,21,84,643,428,701,451,701,913,767;29,22,84,701,451,767,84,767,913,816,632,816,913,874;29,23,84,816,632,874,84,874,913,942|29,24,89,53,908,179;29,25,89,179,908,352,473,352,908,411;29,26,89,352,473,411,89,411,908,470;29,27,89,470,908,581,414,581,908,642;29,28,89,581,414,642,89,642,908,699,622,699,908,759;29,29,89,699,622,759,89,759,908,874,690,874,908,942;29,30,89,874,690,942|29,31,84,52,914,175;29,32,84,175,914,233,180,233,914,290;29,33,84,233,180,290,84,290,914,405,430,405,914,467;29,34,84,405,430,467,84,467,914,523;29,35,84,523,914,581;29,36,84,581,914,698;29,37,84,698,914,762,681,762,914,814;29,38,84,762,681,814,84,814,914,940|29,39,89,52,911,177;29,40,89,177,911,349,307,349,911,409;29,41,89,349,307,409,89,409,911,522,526,522,911,584;29,42,89,522,526,584,213,584,911,643;29,43,89,584,213,643,89,643,911,704;29,44,89,704,911,760,569,760,911,819;29,45,89,760,569,819,89,819,911,944|29,46,84,52,913,232;29,47,84,232,913,348,413,348,913,407;29,48,84,348,413,407,84,407,913,467,664,467,913,525;29,49,84,467,664,525,186,525,913,583;29,50,84,525,186,583,84,583,913,642,540,642,913,698;29,51,84,642,540,698,84,698,913,758,612,758,913,818;29,52,84,758,612,818,84,818,913,942|29,53,89,52,910,117,421,117,910,174;29,54,89,117,421,174,423,174,910,237;29,55,89,174,423,237,89,237,910,292;29,56,89,292,910,349;29,57,201,349,910,409;29,58,89,349,201,409,89,409,910,468,189,468,910,524;29,59,89,468,189,524,484,524,910,584;29,60,89,524,484,584,177,584,910,641;29,61,89,584,177,641,89,641,910,696,523,696,910,759;29,62,89,696,523,759,298,759,910,819;29,63,89,759,298,819,89,819,910,942|29,64,84,53,913,116,518,116,913,177;29,65,84,116,518,177,84,177,913,237;29,66,84,237,913,294;29,67,84,294,913,412;29,68,84,412,913,471,352,471,913,527;29,69,84,471,352,527,84,527,913,590;30,1,784,703,913,766;30,2,535,703,784,766;30,3,84,703,535,766,466,766,913,827;30,4,84,766,466,827,84,827,913,884;30,5,84,884,913,944|30,6,89,55,909,121;30,7,89,121,909,181,734,181,909,237;30,8,89,181,734,237,89,237,909,301,322,301,909,355;30,9,89,301,322,355,89,355,909,529,240,529,909,585;30,10,89,529,240,585,89,585,909,642,691,642,909,705;30,11,89,642,691,705;30,12,339,705,909,768;30,13,89,705,339,768,89,768,909,819;30,14,286,819,909,876;30,15,89,819,286,876,89,876,909,944|30,16,84,53,913,119,444,119,913,178;30,17,84,119,444,178,598,178,913,236;30,18,84,178,598,236,505,236,913,302;30,19,84,236,505,302,84,302,913,355;30,20,84,355,913,415,674,415,913,469;30,21,84,415,674,469,84,469,913,523,279,523,913,589;30,22,84,523,279,589,84,589,913,642,396,642,913,703;30,23,84,642,396,703,84,703,913,766,491,766,913,823;30,24,84,766,491,823,84,823,913,945|30,25,89,52,910,120,389,120,910,176;30,26,89,120,389,176,465,176,910,234;30,27,89,176,465,234,89,234,910,292,385,292,910,356;30,28,89,292,385,356,89,356,910,525,692,525,910,585;30,29,89,525,692,585,167,585,910,642;30,30,89,585,167,642,89,642,910,759,547,759,910,817;30,31,89,759,547,817,338,817,910,877;30,32,89,817,338,877,89,877,910,942|30,33,84,53,914,119,293,119,914,183;30,34,84,119,293,183,348,183,914,236;30,35,84,183,348,236,245,236,914,297;30,36,84,236,245,297,84,297,914,353,644,353,914,416;30,37,84,353,644,416,320,416,914,472;30,38,84,416,320,472,84,472,914,534,354,534,914,584;30,39,84,534,354,584,84,584,914,704;30,40,84,704,914,817,669,817,914,877;30,41,84,817,669,877,84,877,914,943|30,42,89,52,910,115,524,115,910,177;30,43,89,115,524,177,145,177,910,237;30,44,89,177,145,237,89,237,910,293;30,45,89,293,910,352,724,352,910,412;30,46,89,352,724,412,89,412,910,468,724,468,910,526;30,47,89,468,724,526,89,526,910,585,711,585,910,649;30,48,89,585,711,649,89,649,910,760;30,49,89,760,910,818;30,50,89,818,910,944|30,51,84,55,914,122;30,52,84,122,914,186,738,186,914,244;30,53,84,186,738,244,389,244,914,296;30,54,84,244,389,296,84,296,914,413;30,55,84,413,914,472,359,472,914,527;30,56,84,472,359,527,84,527,914,595,218,595,914,647;30,57,84,595,218,647,84,647,914,711;30,58,84,711,914,830,733,830,914,888;30,59,84,830,733,888;30,60,84,888,914,947|31,1,788,173,909,236;31,2,297,173,788,236;31,3,89,173,297,236,674,236,909,294;31,4,89,236,674,294,590,294,909,358;31,5,89,294,590,358,593,358,909,409;31,6,89,358,593,409,89,409,909,472,661,472,909,527;31,7,89,472,661,527,89,527,909,589;31,8,89,589,909,644;31,9,170,644,909,704;31,10,89,644,170,704,89,704,909,820,476,820,909,879;31,11,89,820,476,879,89,879,909,945|31,12,84,53,914,118,211,118,914,177;31,13,84,118,211,177,84,177,914,237,673,237,914,295;31,14,84,237,673,295,84,295,914,352,673,352,914,411;31,15,84,352,673,411,84,411,914,535,552,535,914,584;31,16,84,535,552,584,84,584,914,644,451,644,914,701;31,17,84,644,451,701,84,701,914,762,635,762,914,821;31,18,84,762,635,821,357,821,914,878;31,19,84,821,357,878,84,878,914,943|31,20,89,52,910,172,380,172,910,237;31,21,89,172,380,237,89,237,910,296,277,296,910,347;31,22,89,296,277,347,89,347,910,404,522,404,910,464;31,23,89,404,522,464,89,464,910,527;31,24,89,527,910,585;31,25,89,585,910,641,349,641,910,697;31,26,89,641,349,697,362,697,910,757;31,27,89,697,362,757,89,757,910,813,242,813,910,873;31,28,89,813,242,873,89,873,910,940|31,29,84,52,914,233;31,30,84,233,914,289,314,289,914,350;31,31,84,289,314,350,84,350,914,408,358,408,914,470;31,32,84,408,358,470,84,470,914,589;31,33,84,589,914,763,721,763,914,817;31,34,84,763,721,817,84,817,914,943|32,1,794,173,909,239;32,2,89,173,794,239;32,3,89,239,909,299,315,299,909,360;32,4,89,299,315,360,89,360,909,474;32,5,89,474,909,534,446,534,909,590;32,6,89,534,446,590,686,590,909,649;32,7,89,590,686,649,721,649,909,708;32,8,89,649,721,708;32,9,89,708,909,762,469,762,909,821;32,10,89,762,469,821,270,821,909,879;32,11,89,821,270,879,89,879,909,947|32,12,84,52,913,171;32,13,84,171,913,290;32,14,84,290,913,352,241,352,913,405;32,15,84,352,241,405,84,405,913,462,372,462,913,521;32,16,84,462,372,521,84,521,913,574,689,574,913,641;32,17,84,574,689,641,512,641,913,696;32,18,84,641,512,696,703,696,913,755;32,19,84,696,703,755,333,755,913,813;32,20,84,755,333,813,84,813,913,939|32,21,89,52,909,115,560,115,909,173;32,22,89,115,560,173,89,173,909,235;32,23,89,235,909,350;32,24,89,350,909,409,472,409,909,466;32,25,89,409,472,466,291,466,909,524;32,26,89,466,291,524,89,524,909,642;32,27,89,642,909,759;32,28,89,759,909,818;32,29,89,818,909,885,724,885,909,945;32,30,89,885,724,945|33,1,84,172,913,243,522,243,913,302;33,2,84,243,522,302,355,302,913,351;33,3,84,302,355,351,619,351,913,411;33,4,84,351,619,411,84,411,913,524,571,524,913,585;33,5,84,524,571,585,84,585,913,706,545,706,913,758;33,6,84,706,545,758,84,758,913,944|33,7,89,53,909,180;33,8,89,180,909,238;33,9,89,238,909,352,574,352,909,410;33,10,89,352,574,410,89,410,909,466,534,466,909,531;33,11,89,466,534,531,652,531,909,584;33,12,89,531,652,584,312,584,909,643;33,13,89,584,312,643,89,643,909,765,731,765,909,818;33,14,89,765,731,818,419,818,909,882;33,15,89,818,419,882,89,882,909,944|33,16,84,52,913,115,560,115,913,171;33,17,84,115,560,171,84,171,913,230,598,230,913,289;33,18,84,230,598,289,201,289,913,347;33,19,84,289,201,347,84,347,913,522,260,522,913,580;33,20,84,522,260,580,84,580,913,696,605,696,913,755;33,21,84,696,605,755,84,755,913,814;33,22,84,814,913,940|33,23,89,53,908,118,212,118,908,179;33,24,89,118,212,179,89,179,908,236,301,236,908,295;33,25,89,236,301,295,89,295,908,356,449,356,908,413;33,26,89,356,449,413,89,413,908,470,376,470,908,528;33,27,89,470,376,528,89,528,908,582,685,582,908,643;33,28,89,582,685,643,89,643,908,703,652,703,908,760;33,29,89,703,652,760,89,760,908,817;33,30,89,817,908,943|33,31,84,54,914,115,285,115,914,182;33,32,84,115,285,182,84,182,914,234,191,234,914,294;33,33,84,234,191,294,84,294,914,470,735,470,914,527;33,34,84,470,735,527,84,527,914,585;33,35,84,585,914,944|33,36,89,53,909,177,759,177,909,235;33,37,89,177,759,235,89,235,909,476;33,38,89,476,909,531,192,531,909,584;33,39,89,531,192,584,89,584,909,641,666,641,909,700;33,40,89,641,666,700,89,700,909,760;33,41,240,760,909,817;33,42,89,760,240,817,645,817,909,880;33,43,89,817,645,880,89,880,909,942|33,44,182,52,913,118;33,45,84,52,182,118,218,118,913,175;33,46,84,118,218,175,435,175,913,235;33,47,84,175,435,235,517,235,913,294;33,48,84,235,517,294,84,294,913,353;33,49,84,353,913,467,285,467,913,529;33,50,84,467,285,529,84,529,913,941|33,51,89,56,910,237,261,237,910,296;33,52,89,237,261,296,89,296,910,415,683,415,910,475;33,53,89,415,683,475,89,475,910,878;33,54,89,878,910,945|33,55,84,52,914,236;33,56,84,236,914,292,329,292,914,351;33,57,84,292,329,351,84,351,914,407,752,407,914,467;33,58,84,407,752,467,84,467,914,525;33,59,84,525,914,643,389,643,914,701;33,60,84,643,389,701,84,701,914,758,231,758,914,818;33,61,84,758,231,818,343,818,914,875;33,62,84,818,343,875,84,875,914,943|33,63,89,55,910,121,507,121,910,181;33,64,89,121,507,181,719,181,910,238;33,65,89,181,719,238;33,66,89,238,910,299,616,299,910,354;33,67,89,299,616,354,576,354,910,414;33,68,89,354,576,414,610,414,910,474;33,69,89,414,610,474,89,474,910,529;33,70,197,529,910,586;33,71,89,529,197,586,89,586,910,653,573,653,910,703;33,72,89,653,573,703,89,703,910,759,412,759,910,820;33,73,89,759,412,820,89,820,910,946|34,1,84,172,913,231,449,231,913,298;34,2,84,231,449,298,84,298,913,356,617,356,913,409;34,3,84,356,617,409,84,409,913,522,354,522,913,587;34,4,84,522,354,587,84,587,913,643,719,643,913,701;34,5,84,643,719,701,479,701,913,764;34,6,84,701,479,764,84,764,913,818,643,818,913,875;34,7,84,818,643,875,84,875,913,942|34,8,89,57,910,128,458,128,910,182;34,9,89,128,458,182,89,182,910,298,558,298,910,356;34,10,89,298,558,356,235,356,910,416;34,11,89,356,235,416,89,416,910,474,751,474,910,537;34,12,89,474,751,537,89,537,910,654;34,13,89,654,910,767,728,767,910,821;34,14,89,767,728,821,89,821,910,947|34,15,84,55,913,180;34,16,84,180,913,303;34,17,84,303,913,354;34,18,84,354,913,471;34,19,84,471,913,589,737,589,913,652;34,20,84,589,737,652,572,652,913,708;34,21,84,652,572,708,84,708,913,762,432,762,913,822;34,22,84,762,432,822,84,822,913,947|34,23,89,53,909,179;34,24,89,179,909,233,148,233,909,295;34,25,89,233,148,295,148,295,909,352;34,26,89,295,148,352,89,352,909,422;34,27,89,422,909,469,592,469,909,529;34,28,89,469,592,529,89,529,909,586;34,29,89,586,909,645;34,30,89,645,909,706;34,31,89,706,909,947|34,32,84,52,914,115,283,115,914,179;34,33,84,115,283,179,84,179,914,350,383,350,914,409;34,34,84,350,383,409,84,409,914,471;34,35,84,471,914,526;34,36,84,526,914,588,604,588,914,647;34,37,84,588,604,647,84,647,914,700,226,700,914,758;34,38,84,700,226,758,84,758,914,824;34,39,84,824,914,943|34,40,89,52,910,122,731,122,910,176;34,41,89,122,731,176,333,176,910,241;34,42,89,176,333,241,89,241,910,293,493,293,910,352;34,43,89,293,493,352,89,352,910,468,428,468,910,533;34,44,89,468,428,533,249,533,910,590;34,45,89,533,249,590,89,590,910,642,535,642,910,702;34,46,89,642,535,702,89,702,910,759,146,759,910,817;34,47,89,759,146,817,89,817,910,882,626,882,910,944;34,48,89,882,626,944|34,49,288,52,913,118;34,50,84,52,288,118,84,118,913,183,665,183,913,236;34,51,84,183,665,236,670,236,913,299;34,52,84,236,670,299,669,299,913,353;34,53,84,299,669,353,510,353,913,412;34,54,84,353,510,412,84,412,913,473;35,1,84,583,913,704,657,704,913,762;35,2,84,704,657,762,84,762,913,818;35,3,84,818,913,941|35,4,89,52,909,114,753,114,909,175;35,5,89,114,753,175,484,175,909,234;35,6,89,175,484,234,176,234,909,292;35,7,89,234,176,292,89,292,909,347,617,347,909,410;35,8,89,347,617,410,89,410,909,462,347,462,909,528;35,9,89,462,347,528,89,528,909,584,539,584,909,645;35,10,89,584,539,645,89,645,909,758;35,11,89,758,909,943|35,12,84,52,913,230,498,230,913,291;35,13,84,230,498,291,84,291,913,407,150,407,913,471;35,14,84,407,150,471,84,471,913,587;35,15,84,587,913,641,727,641,913,699;35,16,84,641,727,699;35,17,520,699,913,765;35,18,84,699,520,765,84,765,913,942|35,19,460,52,909,120;35,20,89,52,460,120;35,21,491,120,909,178;35,22,89,120,491,178,89,178,909,240,740,240,909,297;35,23,479,240,740,297;35,24,89,240,479,297,298,297,909,350;35,25,89,297,298,350,89,350,909,409,417,409,909,468;35,26,89,409,417,468,556,468,909,524;35,27,89,468,556,524,89,524,909,641;35,28,89,641,909,758;35,29,89,758,909,814,233,814,909,873;35,30,89,814,233,873,89,873,909,941|35,31,84,52,913,115,352,115,913,173;35,32,84,115,352,173,84,173,913,289,557,289,913,349;35,33,84,289,557,349,84,349,913,406;35,34,84,406,913,465,732,465,913,522;35,35,84,465,732,522,399,522,913,581;35,36,84,522,399,581,84,581,913,640,359,640,913,702;35,37,84,640,359,702,84,702,913,812,334,812,913,876;35,38,84,812,334,876,84,876,913,941|35,39,89,54,910,180,603,180,910,236;35,40,89,180,603,236,89,236,910,357,496,357,910,411;35,41,89,357,496,411,89,411,910,470,569,470,910,529;35,42,89,470,569,529,89,529,910,585,577,585,910,645;35,43,89,585,577,645,89,645,910,762;35,44,89,762,910,945|35,45,84,52,914,230;36,1,780,344,914,405;36,2,477,344,780,405;36,3,157,344,477,405;36,4,84,344,157,405,614,405,914,465;36,5,271,405,614,465;36,6,84,405,271,465,468,465,914,522;36,7,84,465,468,522,604,522,914,580;36,8,84,522,604,580,508,580,914,640;36,9,84,580,508,640,205,640,914,697;36,10,84,640,205,697,257,697,914,754;36,11,84,697,257,754,84,754,914,820,636,820,914,872;36,12,84,820,636,872,84,872,914,939|36,13,89,52,909,117;36,14,89,117,909,175,524,175,909,232;36,15,89,175,524,232,179,232,909,290;36,16,89,232,179,290,397,290,909,355;36,17,89,290,397,355,739,355,909,407;36,18,89,355,739,407,469,407,909,465;36,19,89,407,469,465,420,465,909,529;36,20,89,465,420,529,224,529,909,583;36,21,89,529,224,583,303,583,909,640;36,22,89,583,303,640,439,640,909,698;36,23,89,640,439,698,89,698,909,760,666,760,909,816;36,24,284,760,666,816;36,25,89,760,284,816,599,816,909,875;36,26,89,816,599,875,726,875,909,941;36,27,89,875,726,941|36,28,84,52,915,117,750,117,915,176;36,29,84,117,750,176;36,30,84,176,915,236,669,236,915,294;36,31,84,236,669,294,565,294,915,352;36,32,84,294,565,352;36,33,84,352,915,404,567,404,915,469;36,34,84,404,567,469,383,469,915,530;36,35,84,469,383,530,316,530,915,585;36,36,84,530,316,585,84,585,915,646,590,646,915,700;36,37,84,646,590,700,542,700,915,765;36,38,84,700,542,765,460,765,915,817;36,39,84,765,460,817,531,817,915,875;36,40,84,817,531,875,84,875,915,943|36,41,211,54,910,120;36,42,89,54,211,120,534,120,910,184;36,43,89,120,534,184,648,184,910,240;36,44,168,184,648,240;36,45,89,184,168,240,89,240,910,295;36,46,89,295,910,355,713,355,910,413;36,47,89,355,713,413,89,413,910,468,541,468,910,533;36,48,89,468,541,533,722,533,910,586;36,49,89,533,722,586,703,586,910,644;36,50,89,586,703,644,733,644,910,709;36,51,89,644,733,709,718,709,910,761;36,52,89,709,718,761,423,761,910,819;36,53,89,761,423,819,299,819,910,877;36,54,89,819,299,877,89,877,910,945|36,55,287,52,913,124;36,56,84,52,287,124,391,124,913,180;36,57,84,124,391,180,619,180,913,238;36,58,231,180,619,238;36,59,84,180,231,238,548,238,913,293;36,60,84,238,548,293,160,293,913,350;36,61,84,293,160,350,390,350,913,409;36,62,84,350,390,409,363,409,913,468;36,63,84,409,363,468,609,468,913,527;36,64,84,468,609,527;36,65,84,527,913,586,546,586,913,641;36,66,84,586,546,641,379,641,913,700;36,67,84,641,379,700,84,700,913,759;36,68,157,759,913,816;36,69,84,759,157,816,84,816,913,875;36,70,84,875,913,942|36,71,89,55,909,117,552,117,909,178;36,72,89,117,552,178,599,178,909,236;36,73,89,178,599,236,533,236,909,295;36,74,89,236,533,295,594,295,909,358;36,75,89,295,594,358,527,358,909,416;36,76,89,358,527,416,487,416,909,470;36,77,89,416,487,470,298,470,909,527;36,78,89,470,298,527,89,527,909,585;36,79,89,585,909,647;36,80,89,647,909,704,669,704,909,760;36,81,89,704,669,760,89,760,909,820;36,82,89,820,909,876;36,83,89,876,909,943|37,1,662,173,913,236;37,2,429,173,662,236;37,3,215,173,429,236;37,4,84,173,215,236,787,236,913,296;37,5,184,236,787,296;37,6,84,236,184,296,502,296,913,354;37,7,84,296,502,354;37,8,258,354,913,415;37,9,84,354,258,415,690,415,913,468;37,10,84,415,690,468;37,11,84,468,913,526;37,12,591,526,913,585;37,13,273,526,591,585;37,14,84,526,273,585,656,585,913,644;37,15,210,585,656,644;37,16,84,585,210,644,472,644,913,702;37,17,199,644,472,702;37,18,84,644,199,702,677,702,913,760;37,19,175,702,677,760;37,20,84,702,175,760,606,760,913,822;37,21,84,760,606,822;37,22,199,822,913,876;37,23,84,822,199,876,445,876,913,944;37,24,84,876,445,944|37,25,615,52,909,116;37,26,278,52,615,116;37,27,89,52,278,116,587,116,909,177;37,28,89,116,587,177;37,29,501,177,909,235;37,30,89,177,501,235,584,235,909,291;37,31,89,235,584,291;37,32,455,291,909,351;37,33,89,291,455,351,731,351,909,409;37,34,332,351,731,409;37,35,89,351,332,409,476,409,909,466;37,36,89,409,476,466,674,466,909,529;37,37,187,466,674,529;37,38,89,466,187,529,532,529,909,583;37,39,89,529,532,583;37,40,513,583,909,645;37,41,165,583,513,645;37,42,89,583,165,645,674,645,909,702;37,43,411,645,674,702;37,44,89,645,411,702;37,45,446,702,909,762;37,46,89,702,446,762;37,47,369,762,909,818;37,48,89,762,369,818,682,818,909,874;37,49,372,818,682,874;37,50,89,818,372,874,613,874,909,942;37,51,89,874,613,942|37,52,491,53,914,118;37,53,84,53,491,118,725,118,914,184;37,54,399,118,725,184;37,55,84,118,399,184,736,184,914,238;37,56,350,184,736,238;37,57,84,184,350,238,533,238,914,295;37,58,244,238,533,295;37,59,84,238,244,295,498,295,914,352;37,60,84,295,498,352;37,61,441,352,914,413;37,62,84,352,441,413,758,413,914,473;37,63,350,413,758,473;37,64,84,413,350,473,606,473,914,529;37,65,84,473,606,529;37,66,247,529,914,584;37,67,84,529,247,584,543,584,914,649;37,68,84,584,543,649;37,69,479,649,914,702;37,70,84,649,479,702;37,71,371,702,914,759;37,72,84,702,371,759,717,759,914,817;37,73,84,759,717,817;37,74,459,817,914,884;37,75,84,817,459,884,673,884,914,943;37,76,84,884,673,943|37,77,530,52,910,121;37,78,181,52,530,121;37,79,89,52,181,121,586,121,910,177;37,80,166,121,586,177;37,81,89,121,166,177,574,177,910,237;37,82,233,177,574,237;37,83,89,177,233,237,622,237,910,295;37,84,258,237,622,295;37,85,89,237,258,295,545,295,910,350;37,86,89,295,545,350;37,87,499,350,910,408;37,88,89,350,499,408;37,89,633,408,910,471;37,90,339,408,633,471;37,91,89,408,339,471,641,471,910,527;37,92,366,471,641,527;37,93,89,471,366,527,746,527,910,583;37,94,471,527,746,583;37,95,89,527,471,583;37,96,464,583,910,640;37,97,89,583,464,640,700,640,910,699;37,98,89,640,700,699;37,99,448,699,910,759;37,100,89,699,448,759;37,101,542,759,910,821;37,102,89,759,542,821,89,821,910,941|37,103,453,53,915,122;37,104,84,53,453,122;37,105,148,122,915,179;37,106,84,122,148,179,518,179,915,242;37,107,185,179,518,242;37,108,84,179,185,242,616,242,915,295;37,109,299,242,616,295;37,110,84,242,299,295,672,295,915,352;37,111,225,295,672,352;37,112,84,295,225,352,455,352,915,411;37,113,84,352,455,411,239,411,915,470;37,114,84,411,239,470,576,470,915,529;37,115,84,470,576,529,727,529,915,585;37,116,251,529,727,585;37,117,84,529,251,585,543,585,915,644;37,118,84,585,543,644;37,119,358,644,915,710;37,120,84,644,358,710,687,710,915,761;37,121,194,710,687,761;37,122,84,710,194,761,511,761,915,819;37,123,84,761,511,819;37,124,513,819,915,877;37,125,84,819,513,877,720,877,915,945;37,126,84,877,720,945|37,127,485,54,909,120;37,128,89,54,485,120;37,129,493,120,909,178;37,130,154,120,493,178;37,131,89,120,154,178,492,178,909,238;37,132,89,178,492,238;37,133,518,238,909,294;37,134,89,238,518,294;37,135,524,294,909,352;37,136,192,294,524,352;37,137,89,294,192,352,491,352,909,412;37,138,165,352,491,412;37,139,89,352,165,412,557,412,909,468;37,140,89,412,557,468;37,141,468,468,909,526;37,142,89,468,468,526;37,143,397,526,909,588;37,144,89,526,397,588,738,588,909,642;37,145,229,588,738,642;37,146,89,588,229,642,495,642,909,704;37,147,89,642,495,704,734,704,909,761;37,148,277,704,734,761;37,149,89,704,277,761,450,761,909,818;37,150,89,761,450,818,607,818,909,877;37,151,161,818,607,877;37,152,89,818,161,877,532,877,909,942;37,153,89,877,532,942|37,154,514,54,913,120;37,155,306,54,514,120;37,156,84,54,306,120,764,120,913,178;37,157,295,120,764,178;37,158,84,120,295,178,84,178,913,236;37,159,497,236,913,295;37,160,84,236,497,295;37,161,493,295,913,353;37,162,84,295,493,353;37,163,494,353,913,411;37,164,84,353,494,411;37,165,492,411,913,469;37,166,84,411,492,469;37,167,529,469,913,527;37,168,84,469,529,527;37,169,531,527,913,585;37,170,167,527,531,585;37,171,84,527,167,585,440,585,913,644;37,172,84,585,440,644;37,173,540,644,913,706;37,174,228,644,540,706;37,175,84,644,228,706,641,706,913,760;37,176,333,706,641,760;37,177,84,706,333,760,551,760,913,821;37,178,208,760,551,821;37,179,84,760,208,821,637,821,913,878;37,180,84,821,637,878;37,181,541,878,913,944;37,182,84,878,541,944|38,1,540,172,907,237;38,2,89,172,540,237;38,3,193,237,907,292;38,4,89,237,193,292,179,292,907,350;38,5,89,292,179,350,376,350,907,409;38,6,89,350,376,409,228,409,907,467;38,7,89,409,228,467,334,467,907,527;38,8,89,467,334,527,226,527,907,587;38,9,89,527,226,587,455,587,907,645;38,10,89,587,455,645,433,645,907,703;38,11,89,645,433,703,730,703,907,761;38,12,89,703,730,761;38,13,227,761,907,822;38,14,89,761,227,822,541,822,907,876;38,15,89,822,541,876,678,876,907,943;38,16,89,876,678,943|38,17,144,52,913,118;38,18,84,52,144,118,208,118,913,179;38,19,84,118,208,179,546,179,913,235;38,20,84,179,546,235,622,235,913,293;38,21,84,235,622,293,707,293,913,358;38,22,84,293,707,358,84,358,913,411,521,411,913,473;38,23,84,411,521,473,175,473,913,527;38,24,84,473,175,527,84,527,913,700;38,25,84,700,913,758;38,26,84,758,913,943|38,27,89,52,910,114,453,114,910,176;38,28,89,114,453,176,89,176,910,234;38,29,89,234,910,291,736,291,910,354;38,30,89,291,736,354;38,31,315,354,910,417;38,32,89,354,315,417,268,417,910,471;38,33,89,417,268,471,389,471,910,525;38,34,89,471,389,525,383,525,910,584;38,35,89,525,383,584,89,584,910,641;38,36,236,641,910,707;38,37,89,641,236,707,638,707,910,758;38,38,165,707,638,758;38,39,89,707,165,758,416,758,910,821;38,40,89,758,416,821,779,821,910,878;38,41,89,821,779,878,647,878,910,942;38,42,89,878,647,942|38,43,84,52,914,118;38,44,84,118,914,175,633,175,914,233;38,45,84,175,633,233,618,233,914,293;38,46,84,233,618,293;38,47,335,293,914,350;38,48,84,293,335,350,385,350,914,410;38,49,84,350,385,410,683,410,914,471;38,50,208,410,683,471;38,51,84,410,208,471,361,471,914,530;38,52,84,471,361,530,667,530,914,583;38,53,209,530,667,583;38,54,84,530,209,583,547,583,914,645;38,55,84,583,547,645;38,56,419,645,914,699;38,57,84,645,419,699,728,699,914,762;38,58,262,699,728,762;38,59,84,699,262,762,165,762,914,819;38,60,84,762,165,819,84,819,914,875;38,61,84,875,914,942|38,62,235,53,909,122;38,63,89,53,235,122,432,122,909,177;38,64,89,122,432,177,773,177,909,235;38,65,89,177,773,235;38,66,228,235,909,295;38,67,89,235,228,295,766,295,909,353;38,68,494,295,766,353;38,69,89,295,494,353,674,353,909,409;38,70,178,353,674,409;38,71,89,353,178,409,369,409,909,466;38,72,89,409,369,466,416,466,909,525;38,73,89,466,416,525,747,525,909,586;38,74,154,525,747,586;38,75,89,525,154,586,89,586,909,642,697,642,909,702;38,76,89,642,697,702,783,702,909,761;38,77,392,702,783,761;38,78,89,702,392,761,779,761,909,817;38,79,298,761,779,817;38,80,89,761,298,817,685,817,909,876;38,81,294,817,685,876;38,82,89,817,294,876,551,876,909,942;38,83,89,876,551,942|38,84,578,52,914,118;38,85,84,52,578,118,756,118,914,175;38,86,84,118,756,175;38,87,487,175,914,238;38,88,84,175,487,238;39,1,295,349,914,410;39,2,84,349,295,410,147,410,914,467;39,3,84,410,147,467,84,467,914,642,619,642,914,699;39,4,84,642,619,699,84,699,914,757;39,5,84,757,914,940|39,6,89,52,909,236,356,236,909,292;39,7,89,236,356,292,89,292,909,474;39,8,89,474,909,648;39,9,89,648,909,760,361,760,909,817;39,10,89,760,361,817,89,817,909,942|39,11,331,55,914,120;39,12,84,55,331,120,649,120,914,181;39,13,84,120,649,181,780,181,914,239;39,14,368,181,780,239;39,15,84,181,368,239,84,239,914,299,470,299,914,356;39,16,84,299,470,356,84,356,914,412;39,17,84,412,914,466,701,466,914,528;39,18,84,466,701,528,84,528,914,586;39,19,84,586,914,644;39,20,84,644,914,706,185,706,914,760;39,21,84,706,185,760,84,760,914,944|39,22,89,52,909,177;39,23,89,177,909,349,469,349,909,407;39,24,89,349,469,407,89,407,909,467;39,25,89,467,909,521,681,521,909,580;39,26,89,521,681,580,416,580,909,638;39,27,89,580,416,638,266,638,909,702;39,28,89,638,266,702,454,702,909,762;39,29,89,702,454,762,89,762,909,817,358,817,909,871;39,30,89,817,358,871,742,871,909,939;39,31,89,871,742,939|39,32,84,52,913,114,198,114,913,180;39,33,84,114,198,180,84,180,913,234;39,34,84,234,913,292;39,35,84,292,913,352,354,352,913,411;39,36,84,352,354,411,84,411,913,469,610,469,913,529;39,37,84,469,610,529,434,529,913,587;39,38,84,529,434,587,84,587,913,759,236,759,913,824;39,39,84,759,236,824,84,824,913,876;39,40,84,876,913,942|39,41,89,56,908,180,702,180,908,240;39,42,89,180,702,240,89,240,908,355,630,355,908,413;39,43,89,355,630,413,145,413,908,469;39,44,89,413,145,469,89,469,908,524,618,524,908,587;39,45,89,524,618,587,89,587,908,645,455,645,908,705;39,46,89,645,455,705,89,705,908,763,462,763,908,819;39,47,89,763,462,819,89,819,908,945|39,48,84,52,912,115,672,115,912,179;39,49,84,115,672,179,84,179,912,232,514,232,912,294;39,50,84,232,514,294,374,294,912,347;39,51,84,294,374,347,84,347,912,406,465,406,912,471;39,52,84,406,465,471,84,471,912,525;39,53,84,525,912,638,613,638,912,699;39,54,84,638,613,699,308,699,912,756;39,55,84,699,308,756,84,756,912,816,477,816,912,873;39,56,84,816,477,873,84,873,912,941|39,57,220,52,909,116;39,58,89,52,220,116,89,116,909,175;39,59,89,175,909,235,629,235,909,294;39,60,89,235,629,294,89,294,909,350;39,61,89,350,909,409,595,409,909,472;39,62,89,409,595,472,644,472,909,524;39,63,89,472,644,524,151,524,909,584;39,64,89,524,151,584,198,584,909,642;39,65,89,584,198,642,89,642,909,699,148,699,909,760;39,66,89,699,148,760,362,760,909,820;39,67,89,760,362,820,89,820,909,943|39,68,84,52,914,179;39,69,84,179,914,294;39,70,84,294,914,351;39,71,84,351,914,585;39,72,84,585,914,640,630,640,914,700;39,73,84,640,630,700,84,700,914,757,188,757,914,817;39,74,84,757,188,817,84,817,914,943|39,75,89,52,909,180;40,1,786,293,909,352;40,2,251,293,786,352;40,3,89,293,251,352,89,352,909,412,733,412,909,466;40,4,89,412,733,466,612,466,909,525;40,5,89,466,612,525,89,525,909,643,680,643,909,699;40,6,89,643,680,699,422,699,909,758;40,7,89,699,422,758,89,758,909,942|40,8,84,54,913,179,692,179,913,238;40,9,84,179,692,238,146,238,913,294;40,10,84,238,146,294,84,294,913,348,226,348,913,413;40,11,84,348,226,413,84,413,913,471,533,471,913,534;40,12,84,471,533,534,84,534,913,583,625,583,913,647;40,13,84,583,625,647,253,647,913,701;40,14,84,647,253,701,174,701,913,768;40,15,84,701,174,768,84,768,913,821,410,821,913,878;40,16,84,821,410,878,84,878,913,944|40,17,89,52,910,116,553,116,910,176;40,18,89,116,553,176,89,176,910,238,767,238,910,293;40,19,171,238,767,293;40,20,89,238,171,293,89,293,910,351,361,351,910,409;40,21,89,351,361,409,89,409,910,533,258,533,910,585;40,22,89,533,258,585,89,585,910,646,500,646,910,701;40,23,89,646,500,701,573,701,910,760;40,24,89,701,573,760,497,760,910,818;40,25,89,760,497,818,89,818,910,943|40,26,84,53,913,177;40,27,84,177,913,240,632,240,913,293;40,28,84,240,632,293,84,293,913,466,290,466,913,529;40,29,84,466,290,529,84,529,913,642,581,642,913,703;40,30,84,642,581,703,471,703,913,763;40,31,84,703,471,763,84,763,913,822;40,32,351,822,913,882;40,33,84,822,351,882,84,882,913,944|40,34,89,52,910,232,743,232,910,294;40,35,89,232,743,294,89,294,910,345,287,345,910,407;40,36,89,345,287,407,228,407,910,470;40,37,89,407,228,470,89,470,910,583,374,583,910,643;40,38,89,583,374,643,208,643,910,698;40,39,89,643,208,698,89,698,910,752,685,752,910,813;40,40,89,752,685,813,89,813,910,938|40,41,84,53,914,124;40,42,84,124,914,180,270,180,914,243;40,43,84,180,270,243,84,243,914,355;40,44,84,355,914,417,493,417,914,468;40,45,84,417,493,468,315,468,914,527;40,46,84,468,315,527,84,527,914,581,476,581,914,644;40,47,84,581,476,644,84,644,914,701,154,701,914,760;40,48,84,701,154,760,84,760,914,816,655,816,914,877;40,49,84,816,655,877,84,877,914,944|40,50,89,52,909,180;40,51,89,180,909,233,544,233,909,293;40,52,89,233,544,293,417,293,909,351;40,53,89,293,417,351,230,351,909,410;40,54,89,351,230,410,447,410,909,470;40,55,89,410,447,470,89,470,909,533,661,533,909,587;40,56,89,533,661,587,89,587,909,707,721,707,909,760;40,57,89,707,721,760,89,760,909,817;40,58,89,817,909,944|40,59,84,52,914,115,671,115,914,174;40,60,84,115,671,174,84,174,914,232,696,232,914,293;40,61,84,232,696,293,84,293,914,356,372,356,914,408;40,62,84,356,372,408,84,408,914,467;40,63,84,467,914,524;40,64,84,524,914,698,658,698,914,757;40,65,84,698,658,757,245,757,914,817;40,66,84,757,245,817,84,817,914,942|40,67,89,53,909,232,693,232,909,294;40,68,89,232,693,294,453,294,909,352;40,69,89,294,453,352,426,352,909,410;40,70,89,352,426,410,244,410,909,469;40,71,89,410,244,469,291,469,909,527;40,72,89,469,291,527,472,527,909,585;40,73,89,527,472,585,654,585,909,644;40,74,89,585,654,644,89,644,909,702;40,75,89,702,909,764,719,764,909,817;40,76,89,764,719,817,647,817,909,878;40,77,89,817,647,878,89,878,909,943|40,78,84,52,913,234,575,234,913,292;40,79,84,234,575,292,386,292,913,356;40,80,84,292,386,356,84,356,913,408,595,408,913,468;40,81,84,408,595,468,698,468,913,525;40,82,84,468,698,525,84,525,913,641;40,83,84,641,913,706,214,706,913,760;40,84,84,706,214,760,84,760,913,815,727,815,913,880;40,85,84,815,727,880,84,880,913,942|41,1,780,173,913,242;41,2,400,173,780,242;41,3,89,173,400,242,497,242,913,297;41,4,89,242,497,297,636,297,913,352;41,5,89,297,636,352,89,352,913,409;41,6,89,409,913,467,181,467,913,529;41,7,89,467,181,529,240,529,913,591;41,8,89,529,240,591,246,591,913,644;41,9,89,591,246,644,89,644,913,701,559,701,913,760;41,10,89,701,559,760,89,760,913,816,669,816,913,877;41,11,89,816,669,877,89,877,913,943|41,12,84,52,913,179,746,179,913,233;41,13,84,179,746,233,701,233,913,291;41,14,84,233,701,291,84,291,913,349,431,349,913,407;41,15,84,349,431,407,84,407,913,523;41,16,84,523,913,638,695,638,913,698;41,17,84,638,695,698,84,698,913,756;41,18,377,756,913,814;41,19,84,756,377,814,525,814,913,872;41,20,84,814,525,872,84,872,913,940|41,21,89,55,909,179;41,22,89,179,909,295;41,23,89,295,909,352,664,352,909,417;41,24,89,352,664,417,562,417,909,470;41,25,89,417,562,470,89,470,909,591;41,26,89,591,909,642,658,642,909,703;41,27,89,642,658,703,382,703,909,764;41,28,89,703,382,764,89,764,909,820;41,29,89,820,909,946|41,30,84,52,914,175,556,175,914,234;41,31,84,175,556,234,84,234,914,293,600,293,914,354;41,32,267,293,600,354;41,33,84,293,267,354,84,354,914,415,682,415,914,472;41,34,84,415,682,472,84,472,914,524,689,524,914,583;41,35,84,524,689,583,570,583,914,648;41,36,84,583,570,648,261,648,914,699;41,37,84,648,261,699,84,699,914,820,608,820,914,874;41,38,84,820,608,874,84,874,914,942|41,39,89,53,910,176,780,176,910,235;41,40,89,176,780,235,89,235,910,295,541,295,910,352;41,41,89,295,541,352,592,352,910,411;41,42,89,352,592,411,464,411,910,469;41,43,89,411,464,469,89,469,910,529;41,44,89,529,910,701,470,701,910,760;41,45,89,701,470,760,89,760,910,819,349,819,910,878;41,46,89,819,349,878,89,878,910,943|41,47,84,52,914,175,265,175,914,235;41,48,84,175,265,235,84,235,914,294;41,49,84,294,914,350,757,350,914,408;41,50,84,350,757,408,84,408,914,529,424,529,914,587;41,51,84,529,424,587,84,587,914,641,747,641,914,703;41,52,84,641,747,703,344,703,914,761;41,53,84,703,344,761,84,761,914,818,233,818,914,879;41,54,84,818,233,879,84,879,914,942|42,1,779,173,909,239;42,2,645,173,779,239;42,3,89,173,645,239,537,239,909,296;42,4,89,239,537,296,588,296,909,355;42,5,89,296,588,355,89,355,909,412,324,412,909,470;42,6,89,412,324,470,89,470,909,529;42,7,89,529,909,651,740,651,909,702;42,8,89,651,740,702,144,702,909,764;42,9,89,702,144,764,89,764,909,814,619,814,909,880;42,10,89,814,619,880,89,880,909,943|42,11,84,52,915,171,609,171,915,242;42,12,84,171,609,242,224,242,915,293;42,13,84,242,224,293,84,293,915,471,250,471,915,527;42,14,84,471,250,527,84,527,915,642,197,642,915,699;42,15,84,642,197,699,84,699,915,938|42,16,89,53,908,177;42,17,89,177,908,236,582,236,908,296;42,18,89,236,582,296,89,296,908,409;42,19,89,409,908,470;42,20,89,470,908,586,677,586,908,648;42,21,89,586,677,648,89,648,908,703,343,703,908,758;42,22,89,703,343,758,89,758,908,942|42,23,84,52,913,175,240,175,913,236;42,24,84,175,240,236,84,236,913,350;42,25,84,350,913,412,609,412,913,467;42,26,84,412,609,467,84,467,913,529,755,529,913,589;42,27,84,529,755,589,229,589,913,645;42,28,84,589,229,645,84,645,913,701;42,29,84,701,913,758,465,758,913,817;42,30,84,758,465,817,366,817,913,881;42,31,84,817,366,881,84,881,913,944|42,32,378,52,909,119;42,33,89,52,378,119,89,119,909,178;42,34,310,178,909,234;42,35,89,178,310,234,397,234,909,297;42,36,89,234,397,297,89,297,909,346,736,346,909,408;42,37,89,346,736,408,583,408,909,469;42,38,89,408,583,469,323,469,909,522;42,39,89,469,323,522,593,522,909,582;42,40,89,522,593,582,258,582,909,646;42,41,89,582,258,646,318,646,909,698;42,42,89,646,318,698,89,698,909,759,626,759,909,813;42,43,89,759,626,813,751,813,909,876;42,44,89,813,751,876,89,876,909,932|42,45,84,52,913,234,617,234,913,297;42,46,84,234,617,297,239,297,913,350;42,47,84,297,239,350,84,350,913,413,314,413,913,468;42,48,84,413,314,468,84,468,913,583,222,583,913,642;42,49,84,583,222,642,84,642,913,698,512,698,913,759;42,50,84,698,512,759,278,759,913,815;42,51,84,759,278,815,84,815,913,941|42,52,89,57,909,183,397,183,909,238;42,53,89,183,397,238,89,238,909,298;43,1,786,412,909,474;43,2,475,412,786,474;43,3,89,412,475,474,535,474,909,531;43,4,89,474,535,531,602,531,909,592;43,5,89,531,602,592,437,592,909,650;43,6,89,592,437,650,717,650,909,710;43,7,89,650,717,710;43,8,89,710,909,764;43,9,89,764,909,821,512,821,909,882;43,10,89,821,512,882,89,882,909,947|43,11,84,52,913,120,596,120,913,178;43,12,84,120,596,178,402,178,913,233;43,13,84,178,402,233,84,233,913,293,263,293,913,353;43,14,84,293,263,353,666,353,913,408;43,15,84,353,666,408,629,408,913,465;43,16,84,408,629,465,726,465,913,528;43,17,84,465,726,528,326,528,913,582;43,18,84,528,326,582,369,582,913,644;43,19,84,582,369,644,84,644,913,703,560,703,913,757;43,20,84,703,560,757,262,757,913,819;43,21,84,757,262,819,290,819,913,874;43,22,84,819,290,874,84,874,913,941|43,23,89,52,909,180;43,24,89,180,909,232,471,232,909,299;43,25,89,232,471,299,548,299,909,350;43,26,89,299,548,350,600,350,909,410;43,27,89,350,600,410;43,28,150,410,909,467;43,29,89,410,150,467,89,467,909,524;43,30,185,524,909,583;43,31,89,524,185,583,156,583,909,644;43,32,89,583,156,644,89,644,909,765,188,765,909,817;43,33,89,765,188,817,89,817,909,941|43,34,314,55,913,120;43,35,84,55,314,120,84,120,913,184,716,184,913,240;43,36,84,184,716,240,670,240,913,299;43,37,84,240,670,299,633,299,913,357;43,38,84,299,633,357,421,357,913,415;43,39,84,357,421,415,285,415,913,477;43,40,84,415,285,477,181,477,913,528;43,41,84,477,181,528,340,528,913,588;43,42,84,528,340,588,416,588,913,646;43,43,84,588,416,646,447,646,913,703;43,44,84,646,447,703,626,703,913,760;43,45,84,703,626,760,289,760,913,825;43,46,84,760,289,825,84,825,913,878,725,878,913,945;43,47,84,878,725,945|43,48,89,54,910,123,496,123,910,181;43,49,89,123,496,181,309,181,910,238;43,50,89,181,309,238,426,238,910,294;43,51,89,238,426,294,89,294,910,355,579,355,910,416;43,52,89,355,579,416,640,416,910,474;43,53,89,416,640,474,391,474,910,528;43,54,89,474,391,528,310,528,910,586;43,55,89,528,310,586,275,586,910,644;43,56,89,586,275,644,490,644,910,706;43,57,89,644,490,706,439,706,910,763;43,58,89,706,439,763,188,763,910,819;43,59,89,763,188,819,89,819,910,880;43,60,89,880,910,945|43,61,84,52,913,116,714,116,913,175;43,62,84,116,714,175;43,63,84,175,913,298;43,64,84,298,913,354;43,65,84,354,913,405,533,405,913,467;43,66,84,405,533,467,329,467,913,534;43,67,84,467,329,534,315,534,913,584;43,68,84,534,315,584,440,584,913,642;43,69,84,584,440,642,536,642,913,700;43,70,84,642,536,700,701,700,913,764;43,71,84,700,701,764,84,764,913,817,674,817,913,876;43,72,84,817,674,876,725,876,913,943;43,73,84,876,725,943|43,74,346,52,910,116;43,75,89,52,346,116,666,116,910,171;43,76,89,116,666,171;43,77,169,171,910,229;43,78,89,171,169,229,287,229,910,290;43,79,89,229,287,290,680,290,910,347;43,80,89,290,680,347,537,347,910,407;43,81,89,347,537,407,725,407,910,463;43,82,89,407,725,463,668,463,910,522;43,83,89,463,668,522,604,522,910,580;43,84,89,522,604,580,540,580,910,638;43,85,89,580,540,638,89,638,910,697;43,86,89,697,910,753,453,753,910,815;43,87,89,753,453,815,524,815,910,871;43,88,89,815,524,871,702,871,910,939;43,89,89,871,702,939|44,1,786,173,914,239;44,2,462,173,786,239;44,3,84,173,462,239,568,239,914,299;44,4,159,239,568,299;44,5,84,239,159,299,446,299,914,352;44,6,84,299,446,352,624,352,914,410;44,7,84,352,624,410,563,410,914,469;44,8,84,410,563,469,480,469,914,531;44,9,84,469,480,531;44,10,285,531,914,588;44,11,84,531,285,588,612,588,914,642;44,12,84,588,612,642;44,13,208,642,914,701;44,14,84,642,208,701,508,701,914,759;44,15,84,701,508,759,725,759,914,817;44,16,84,759,725,817;44,17,84,817,914,878;44,18,84,878,914,943|44,19,250,52,909,117;44,20,89,52,250,117,520,117,909,178;44,21,89,117,520,178;44,22,413,178,909,236;44,23,89,178,413,236,742,236,909,291;44,24,190,236,742,291;44,25,89,236,190,291,533,291,909,355;44,26,203,291,533,355;44,27,89,291,203,355,612,355,909,408;44,28,138,355,612,408;44,29,89,355,138,408,183,408,909,467;44,30,89,408,183,467,311,467,909,524;44,31,89,467,311,524,484,524,909,585;44,32,89,524,484,585,729,585,909,641;44,33,89,585,729,641;44,34,548,641,909,699;44,35,89,641,548,699,707,699,909,762;44,36,175,699,707,762;44,37,89,699,175,762,89,762,909,821,743,821,909,876;44,38,89,821,743,876;44,39,89,876,909,942|44,40,269,53,913,120;44,41,84,53,269,120,335,120,913,178;44,42,84,120,335,178,464,178,913,240;44,43,84,178,464,240;44,44,628,240,913,298;44,45,84,240,628,298;44,46,567,298,913,356;44,47,84,298,567,356,705,356,913,415;44,48,84,356,705,415,698,415,913,470;44,49,84,415,698,470;44,50,289,470,913,537;44,51,84,470,289,537,614,537,913,588;44,52,277,537,614,588;44,53,84,537,277,588,268,588,913,643;44,54,84,588,268,643,472,643,913,705;44,55,84,643,472,705,579,705,913,758;44,56,84,705,579,758,235,758,913,817;44,57,84,758,235,817,439,817,913,876;44,58,84,817,439,876,525,876,913,943;44,59,84,876,525,943|45,1,798,173,912,241;45,2,307,173,798,241;45,3,89,173,307,241,557,241,912,299;45,4,89,241,557,299,765,299,912,355;45,5,89,299,765,355,89,355,912,417;45,6,89,417,912,473,753,473,912,529;45,7,461,473,753,529;45,8,89,473,461,529,312,529,912,586;45,9,89,529,312,586,337,586,912,646;45,10,89,586,337,646,89,646,912,703,703,703,912,763;45,11,89,703,703,763,747,763,912,823;45,12,89,763,747,823,396,823,912,877;45,13,89,823,396,877,89,877,912,945|45,14,84,52,912,120,486,120,912,171;45,15,84,120,486,171,275,171,912,238;45,16,84,171,275,238,84,238,912,288,512,288,912,349;45,17,84,288,512,349,84,349,912,463;45,18,84,463,912,523,521,523,912,579;45,19,84,523,521,579,84,579,912,640;45,20,84,640,912,696;45,21,84,696,912,808,637,808,912,871;45,22,84,808,637,871,84,871,912,937|45,23,89,52,909,175,739,175,909,232;45,24,89,175,739,232,212,232,909,294;45,25,89,232,212,294,89,294,909,350,646,350,909,408;45,26,89,350,646,408,224,408,909,470;45,27,89,408,224,470,89,470,909,524;45,28,89,524,909,585,738,585,909,645;45,29,89,585,738,645,629,645,909,697;45,30,89,645,629,697,160,697,909,756;45,31,89,697,160,756,89,756,909,816,726,816,909,872;45,32,89,816,726,872,89,872,909,940|45,33,84,52,913,118;45,34,84,118,913,172,585,172,913,233;45,35,84,172,585,233,84,233,913,296;45,36,84,296,913,350;45,37,84,350,913,409;46,1,782,522,913,585;46,2,230,522,782,585;46,3,84,522,230,585,84,585,913,642,454,642,913,701;46,4,84,642,454,701,84,701,913,821,690,821,913,874;46,5,84,821,690,874,84,874,913,942|46,6,161,53,910,120;46,7,89,53,161,120,89,120,910,178,686,178,910,239;46,8,89,178,686,239,89,239,910,300,486,300,910,352;46,9,89,300,486,352,89,352,910,415,657,415,910,477;46,10,89,415,657,477,89,477,910,528,397,528,910,583;46,11,89,528,397,583,89,583,910,641,483,641,910,700;46,12,89,641,483,700,89,700,910,761,384,761,910,817;46,13,89,761,384,817,89,817,910,874;46,14,89,874,910,942|46,15,84,54,913,300,389,300,913,353;46,16,84,300,389,353,84,353,913,411,246,411,913,468;46,17,84,411,246,468,84,468,913,586,488,586,913,644;46,18,84,586,488,644,84,644,913,702,740,702,913,760;46,19,84,702,740,760,744,760,913,817;46,20,84,760,744,817,84,817,913,943|46,21,89,53,910,178,614,178,910,239;46,22,89,178,614,239,422,239,910,295;46,23,89,239,422,295,168,295,910,355;46,24,89,295,168,355,89,355,910,411,251,411,910,468;46,25,89,411,251,468,89,468,910,529,605,529,910,587;46,26,89,529,605,587,89,587,910,701,315,701,910,762;46,27,89,701,315,762,89,762,910,824;46,28,89,824,910,945|46,29,84,52,913,175,695,175,913,235;46,30,84,175,695,235,84,235,913,291,574,291,913,351;46,31,84,291,574,351,84,351,913,409;46,32,84,409,913,465,239,465,913,533;46,33,84,465,239,533,84,533,913,642;46,34,84,642,913,755;46,35,84,755,913,941|47,1,268,173,909,238;47,2,89,173,268,238,89,238,909,294,517,294,909,355;47,3,89,294,517,355,89,355,909,411;47,4,89,411,909,588,772,588,909,643;47,5,444,588,772,643;47,6,89,588,444,643;47,7,89,643,909,702;47,8,377,702,909,760;47,9,89,702,377,760,511,760,909,818;47,10,89,760,511,818,89,818,909,877;47,11,89,877,909,944|47,12,84,53,914,174,607,174,914,235;47,13,84,174,607,235,370,235,914,294;47,14,84,235,370,294,279,294,914,354;47,15,84,294,279,354,84,354,914,530,534,530,914,584;47,16,84,530,534,584,84,584,914,643,294,643,914,702;47,17,84,643,294,702,447,702,914,760;47,18,84,702,447,760,84,760,914,817,734,817,914,881;47,19,84,817,734,881,84,881,914,945|47,20,89,54,910,245;47,21,89,245,910,294,579,294,910,354;47,22,89,294,579,354,388,354,910,411;47,23,89,354,388,411,402,411,910,469;47,24,89,411,402,469,568,469,910,532;47,25,89,469,568,532,89,532,910,581,786,581,910,644;47,26,89,581,786,644,89,644,910,708;47,27,89,708,910,762,676,762,910,821;47,28,89,762,676,821,251,821,910,878;47,29,89,821,251,878,89,878,910,944|47,30,84,55,913,123,412,123,913,179;47,31,84,123,412,179,225,179,913,239;47,32,84,179,225,239,84,239,913,354,753,354,913,412;47,33,84,354,753,412,567,412,913,473;47,34,84,412,567,473,226,473,913,528;47,35,84,473,226,528,84,528,913,585,724,585,913,644;47,36,84,585,724,644,320,644,913,703;47,37,84,644,320,703,291,703,913,767;47,38,84,703,291,767,84,767,913,945|48,1,504,171,908,236;48,2,89,171,504,236,89,236,908,292;48,3,527,292,908,352;48,4,89,292,527,352,89,352,908,415,433,415,908,467;48,5,89,415,433,467,89,467,908,528,234,528,908,583;48,6,89,528,234,583,89,583,908,701,267,701,908,757;48,7,89,701,267,757,162,757,908,818;48,8,89,757,162,818,397,818,908,876;48,9,89,818,397,876,89,876,908,942|48,10,84,54,915,179,239,179,915,236;48,11,84,179,239,236,84,236,915,415,364,415,915,469;48,12,84,415,364,469,84,469,915,529,278,529,915,588;48,13,84,529,278,588,233,588,915,648;48,14,84,588,233,648,84,648,915,700,498,700,915,760;48,15,84,700,498,760,84,760,915,944|48,16,89,55,908,178,183,178,908,237;48,17,89,178,183,237,89,237,908,354,346,354,908,412;48,18,89,354,346,412,89,412,908,473,230,473,908,532;48,19,89,473,230,532,279,532,908,590;48,20,89,532,279,590,89,590,908,701,685,701,908,762;48,21,89,701,685,762,387,762,908,823;48,22,89,762,387,823,171,823,908,879;48,23,89,823,171,879,89,879,908,946|48,24,84,53,913,177;48,25,84,177,913,412,425,412,913,467;48,26,84,412,425,467,84,467,913,643;48,27,84,643,913,816,680,816,913,876;48,28,84,816,680,876,84,876,913,942|48,29,89,58,909,415;49,1,89,529,909,588,525,588,909,649;49,2,89,588,525,649,89,649,909,710,260,710,909,764;49,3,89,710,260,764,89,764,909,825,231,825,909,881;49,4,89,825,231,881,89,881,909,947|49,5,84,52,913,121,768,121,913,176;49,6,84,121,768,176,84,176,913,235;49,7,84,235,913,411;49,8,306,411,913,468;49,9,84,411,306,468,84,468,913,643;49,10,84,643,913,702,653,702,913,766;49,11,84,702,653,766,84,766,913,944|49,12,89,53,910,237,692,237,910,293;49,13,89,237,692,293,89,293,910,351,698,351,910,416;49,14,89,351,698,416,89,416,910,526;49,15,89,526,910,645,702,645,910,701;49,16,89,645,702,701,206,701,910,760;49,17,89,701,206,760,89,760,910,821,269,821,910,880;49,18,89,821,269,880,89,880,910,944|50,1,523,173,918,235;50,2,84,173,523,235,429,235,918,293;50,3,84,235,429,293,706,293,918,357;50,4,84,293,706,357,740,357,918,415;50,5,84,357,740,415;50,6,84,415,918,463,603,463,918,526;50,7,84,463,603,526,451,526,918,588;50,8,84,526,451,588,759,588,918,642;50,9,84,588,759,642,633,642,918,702;50,10,164,642,633,702;50,11,84,642,164,702,267,702,918,760;50,12,84,702,267,760,482,760,918,819;50,13,84,760,482,819;50,14,84,819,918,874;50,15,84,874,918,942|50,16,89,52,908,119,661,119,908,184;50,17,89,119,661,184,785,184,908,238;50,18,278,184,785,238;50,19,89,184,278,238,407,238,908,299;50,20,89,238,407,299,756,299,908,352;50,21,221,299,756,352;50,22,89,299,221,352,89,352,908,409;50,23,487,409,908,470;50,24,89,409,487,470;50,25,526,470,908,530;50,26,89,470,526,530,524,530,908,585;50,27,89,530,524,585,610,585,908,644;50,28,89,585,610,644,729,644,908,701;50,29,157,644,729,701;50,30,89,644,157,701,278,701,908,763;50,31,89,701,278,763,618,763,908,821;50,32,89,763,618,821;50,33,239,821,908,881;50,34,89,821,239,881,561,881,908,942;50,35,89,881,561,942|50,36,84,52,913,112,505,112,913,172;50,37,84,112,505,172,272,172,913,236;50,38,84,172,272,236,84,236,913,288,704,288,913,353;50,39,84,288,704,353,345,353,913,411;50,40,84,353,345,411,667,411,913,472;50,41,84,411,667,472;50,42,141,472,913,526;50,43,84,472,141,526,355,526,913,583;50,44,84,526,355,583,361,583,913,641;50,45,84,583,361,641,84,641,913,702;51,1,629,816,913,877;51,2,376,816,629,877;51,3,84,816,376,877;51,4,630,877,913,944;51,5,323,877,630,944;51,6,84,877,323,944|51,7,600,53,909,120;51,8,307,53,600,120;51,9,89,53,307,120,795,120,909,177;51,10,567,120,795,177;51,11,217,120,567,177;51,12,89,120,217,177,677,177,909,237;51,13,343,177,677,237;51,14,89,177,343,237,503,237,909,300;51,15,89,237,503,300;51,16,89,300,909,351;51,17,467,351,909,409;51,18,89,351,467,409;51,19,341,409,909,469;51,20,89,409,341,469,726,469,909,528;51,21,352,469,726,528;51,22,89,469,352,528,687,528,909,584;51,23,89,528,687,584,733,584,909,642;51,24,135,584,733,642;51,25,89,584,135,642,210,642,909,707;51,26,89,642,210,707,531,707,909,760;51,27,89,707,531,760;51,28,89,760,909,817;51,29,89,817,909,875;51,30,89,875,909,942|51,31,431,53,913,119;51,32,84,53,431,119,745,119,913,181;51,33,324,119,745,181;51,34,84,119,324,181,713,181,913,236;51,35,232,181,713,236;51,36,84,181,232,236,490,236,913,293;51,37,84,236,490,293,650,293,913,353;51,38,84,293,650,353,775,353,913,412;51,39,325,353,775,412;51,40,84,353,325,412,490,412,913,472;51,41,84,412,490,472,746,472,913,525;51,42,84,472,746,525;51,43,352,525,913,586;51,44,84,525,352,586,420,586,913,650;51,45,84,586,420,650,571,650,913,703;51,46,84,650,571,703,739,703,913,758;51,47,222,703,739,758;51,48,84,703,222,758,525,758,913,818;51,49,84,758,525,818,651,818,913,874;51,50,84,818,651,874;51,51,84,874,913,942|51,52,89,52,910,119,711,119,910,173;51,53,266,119,711,173;51,54,89,119,266,173,645,173,910,231;51,55,155,173,645,231;51,56,89,173,155,231,395,231,910,291;51,57,89,231,395,291,577,291,910,349;51,58,89,291,577,349;51,59,89,349,910,406,701,406,910,464;51,60,89,406,701,464;52,1,733,579,910,646;52,2,459,579,733,646;52,3,208,579,459,646;52,4,89,579,208,646,722,646,910,704;52,5,423,646,722,704;52,6,143,646,423,704;52,7,89,646,143,704,612,704,910,762;52,8,371,704,612,762;52,9,89,704,371,762,782,762,910,817;52,10,455,762,782,817;52,11,89,762,455,817;52,12,402,817,910,882;52,13,89,817,402,882,680,882,910,939;52,14,89,882,680,939|52,15,390,52,912,117;52,16,84,52,390,117,84,117,912,176;52,17,460,176,912,239;52,18,84,176,460,239,417,239,912,293;52,19,84,239,417,293,644,293,912,352;52,20,84,293,644,352,712,352,912,415;52,21,84,352,712,415,84,415,912,472,670,472,912,527;52,22,84,472,670,527;52,23,320,527,912,585;52,24,84,527,320,585,333,585,912,644;52,25,84,585,333,644,628,644,912,703;52,26,84,644,628,703;52,27,238,703,912,761;52,28,84,703,238,761,385,761,912,819;52,29,84,761,385,819,515,819,912,882;52,30,84,819,515,882,740,882,912,946;52,31,84,882,740,946|52,32,246,55,910,120;52,33,89,55,246,120,564,120,910,180;52,34,89,120,564,180,694,180,910,237;52,35,89,180,694,237;52,36,243,237,910,299;52,37,89,237,243,299,289,299,910,362;52,38,89,299,289,362,89,362,910,414;52,39,510,414,910,474;52,40,89,414,510,474,729,474,910,529;52,41,232,474,729,529;52,42,89,474,232,529,359,529,910,585;52,43,89,529,359,585,530,585,910,645;52,44,89,585,530,645,586,645,910,706;52,45,89,645,586,706,722,706,910,762;52,46,89,706,722,762;52,47,89,762,910,815,715,815,910,879;52,48,89,815,715,879,580,879,910,942;52,49,89,879,580,942|53,1,640,173,913,240;53,2,258,173,640,240;53,3,84,173,258,240,771,240,913,294;53,4,480,240,771,294;53,5,196,240,480,294;53,6,84,240,196,294,737,294,913,352;53,7,440,294,737,352;53,8,230,294,440,352;53,9,84,294,230,352,667,352,913,412;53,10,287,352,667,412;53,11,84,352,287,412,756,412,913,467;53,12,423,412,756,467;53,13,84,412,423,467;53,14,588,467,913,525;53,15,302,467,588,525;53,16,84,467,302,525,739,525,913,588;53,17,410,525,739,588;53,18,84,525,410,588,750,588,913,643;53,19,417,588,750,643;53,20,84,588,417,643;53,21,613,643,913,700;53,22,309,643,613,700;53,23,84,643,309,700,84,700,913,764,224,764,913,819;53,24,84,764,224,819,756,819,913,876;53,25,441,819,756,876;53,26,84,819,441,876,84,876,913,941|53,27,89,54,910,119;53,28,89,119,910,181,722,181,910,237;53,29,89,181,722,237,769,237,910,295;53,30,89,237,769,295,461,295,910,356;53,31,89,295,461,356,89,356,910,413,727,413,910,472;53,32,89,413,727,472,89,472,910,584,725,584,910,647;53,33,459,584,725,647;53,34,89,584,459,647;53,35,458,647,910,707;53,36,89,647,458,707,772,707,910,764;53,37,486,707,772,764;53,38,89,707,486,764;53,39,447,764,910,821;53,40,89,764,447,821;53,41,459,821,910,881;53,42,89,821,459,881;53,43,466,881,910,946;53,44,89,881,466,946|53,45,396,52,913,116;53,46,84,52,396,116;53,47,517,116,913,174;53,48,220,116,517,174;53,49,84,116,220,174,673,174,913,232;53,50,256,174,673,232;53,51,84,174,256,232,776,232,913,297;53,52,84,232,776,297;53,53,605,297,913,350;53,54,316,297,605,350;53,55,84,297,316,350,730,350,913,408;53,56,314,350,730,408;53,57,84,350,314,408;53,58,388,408,913,466;53,59,84,408,388,466,712,466,913,525;53,60,356,466,712,525;53,61,84,466,356,525;53,62,84,525,913,583;54,1,486,698,913,758;54,2,84,698,486,758,672,758,913,824;54,3,84,758,672,824;54,4,376,824,913,876;54,5,84,824,376,876,764,876,913,943;54,6,84,876,764,943|54,7,89,52,909,117;54,8,211,117,909,179;54,9,89,117,211,179,173,179,909,240;54,10,89,179,173,240,558,240,909,293;54,11,89,240,558,293;54,12,89,293,909,356;54,13,468,356,909,412;54,14,89,356,468,412,778,412,909,472;54,15,253,412,778,472;54,16,89,412,253,472,683,472,909,531;54,17,89,472,683,531;54,18,381,531,909,585;54,19,89,531,381,585,464,585,909,649;54,20,89,585,464,649,753,649,909,702;54,21,392,649,753,702;54,22,89,649,392,702,599,702,909,760;54,23,275,702,599,760;54,24,89,702,275,760,345,760,909,825;54,25,89,760,345,825,559,825,909,878;54,26,89,825,559,878;54,27,89,878,909,944|54,28,299,53,914,123;54,29,84,53,299,123,678,123,914,181;54,30,330,123,678,181;54,31,84,123,330,181,337,181,914,238;54,32,84,181,337,238,604,238,914,298;54,33,257,238,604,298;54,34,84,238,257,298,303,298,914,352;54,35,84,298,303,352,505,352,914,413;54,36,84,352,505,413,759,413,914,470;54,37,84,413,759,470,705,470,914,528;54,38,195,470,705,528;54,39,84,470,195,528,689,528,914,588;54,40,84,528,689,588;54,41,489,588,914,645;54,42,84,588,489,645,612,645,914,709;54,43,84,645,612,709,746,709,914,772;54,44,278,709,746,772;54,45,84,709,278,772,671,772,914,821;54,46,84,772,671,821;54,47,430,821,914,880;54,48,84,821,430,880,491,880,914,947;54,49,84,880,491,947|54,50,326,52,910,125;54,51,89,52,326,125,469,125,910,182;54,52,89,125,469,182;54,53,365,182,910,238;54,54,89,182,365,238,638,238,910,298;54,55,89,238,638,298;55,1,753,409,910,470;55,2,551,409,753,470;55,3,322,409,551,470;55,4,89,409,322,470;55,5,497,470,910,536;55,6,89,470,497,536;55,7,427,536,910,589;55,8,89,536,427,589;55,9,220,589,910,642;55,10,89,589,220,642,651,642,910,703;55,11,89,642,651,703;55,12,490,703,910,760;55,13,89,703,490,760;55,14,326,760,910,818;55,15,89,760,326,818,643,818,910,876;55,16,166,818,643,876;55,17,89,818,166,876,498,876,910,943;55,18,89,876,498,943|55,19,579,53,913,123;55,20,246,53,579,123;55,21,84,53,246,123,656,123,913,180;55,22,243,123,656,180;55,23,84,123,243,180,648,180,913,236;55,24,84,180,648,236;55,25,517,236,913,295;55,26,258,236,517,295;55,27,84,236,258,295,516,295,913,354;55,28,84,295,516,354;55,29,182,354,913,414;55,30,84,354,182,414,571,414,913,474;55,31,188,414,571,474;55,32,84,414,188,474,585,474,913,529;55,33,84,474,585,529,84,529,913,583,689,583,913,643;55,34,303,583,689,643;55,35,84,583,303,643,346,643,913,702;55,36,84,643,346,702,741,702,913,759;55,37,84,702,741,759;55,38,403,759,913,818;55,39,84,759,403,818,552,818,913,876;55,40,84,818,552,876;55,41,84,876,913,943|55,42,509,52,910,119;55,43,89,52,509,119,703,119,910,176;55,44,265,119,703,176;55,45,89,119,265,176,670,176,910,236;55,46,239,176,670,236;55,47,89,176,239,236,666,236,910,291;55,48,459,236,666,291;55,49,89,236,459,291;55,50,572,291,910,350;55,51,185,291,572,350;55,52,89,291,185,350,573,350,910,409;55,53,209,350,573,409;55,54,89,350,209,409,188,409,910,470;55,55,89,409,188,470,583,470,910,524;55,56,89,470,583,524,582,524,910,582;55,57,196,524,582,582;55,58,89,524,196,582,583,582,910,642;55,59,89,582,583,642;55,60,364,642,910,703;55,61,89,642,364,703,686,703,910,758;55,62,340,703,686,758;55,63,89,703,340,758,735,758,910,816;55,64,519,758,735,816;55,65,89,758,519,816;55,66,514,816,910,875;55,67,89,816,514,875;55,68,490,875,910,942;55,69,89,875,490,942|55,70,536,52,913,116;55,71,84,52,536,116;55,72,380,116,913,173;55,73,84,116,380,173,684,173,913,232;55,74,171,173,684,232;55,75,84,173,171,232,492,232,913,291;55,76,84,232,492,291,569,291,913,351;55,77,84,291,569,351;55,78,84,351,913,409;56,1,626,519,913,581;56,2,330,519,626,581;56,3,84,519,330,581;56,4,543,581,913,639;56,5,205,581,543,639;56,6,84,581,205,639,689,639,913,697;56,7,383,639,689,697;56,8,84,639,383,697,557,697,913,755;56,9,84,697,557,755,727,755,913,814;56,10,396,755,727,814;56,11,84,755,396,814;56,12,648,814,913,873;56,13,395,814,648,873;56,14,84,814,395,873;56,15,562,873,913,939;56,16,84,873,562,939|56,17,467,53,909,121;56,18,89,53,467,121,729,121,909,180;56,19,287,121,729,180;56,20,89,121,287,180,715,180,909,238;56,21,385,180,715,238;56,22,197,180,385,238;56,23,89,180,197,238,647,238,909,298;56,24,255,238,647,298;56,25,89,238,255,298,621,298,909,350;56,26,336,298,621,350;56,27,89,298,336,350,666,350,909,414;56,28,414,350,666,414;56,29,176,350,414,414;56,30,89,350,176,414,740,414,909,471;56,31,498,414,740,471;56,32,259,414,498,471;56,33,89,414,259,471,691,471,909,524;56,34,444,471,691,524;56,35,89,471,444,524;56,36,637,524,909,583;56,37,447,524,637,583;56,38,164,524,447,583;56,39,89,524,164,583,694,583,909,640;56,40,397,583,694,640;56,41,89,583,397,640,661,640,909,700;56,42,390,640,661,700;56,43,89,640,390,700;56,44,636,700,909,756;56,45,184,700,636,756;56,46,89,700,184,756,480,756,909,815;56,47,89,756,480,815,491,815,909,873;56,48,199,815,491,873;56,49,89,815,199,873,595,873,909,940;56,50,89,873,595,940|56,51,461,52,912,122;56,52,84,52,461,122;56,53,593,122,912,175;56,54,222,122,593,175;56,55,84,122,222,175,684,175,912,235;56,56,366,175,684,235;56,57,84,175,366,235,719,235,912,291;56,58,427,235,719,291;56,59,84,235,427,291,723,291,912,350;56,60,84,291,723,350;56,61,187,350,912,408;56,62,84,350,187,408,240,408,912,466;56,63,84,408,240,466,755,466,912,525;56,64,315,466,755,525;56,65,84,466,315,525,478,525,912,583;56,66,211,525,478,583;56,67,84,525,211,583,702,583,912,641;56,68,294,583,702,641;56,69,84,583,294,641,474,641,912,701;56,70,84,641,474,701,684,701,912,758;56,71,306,701,684,758;56,72,84,701,306,758,470,758,912,816;56,73,84,758,470,816,716,816,912,880;56,74,285,816,716,880;56,75,84,816,285,880,609,880,912,939;56,76,84,880,609,939|56,77,619,52,908,116;56,78,296,52,619,116;56,79,89,52,296,116,678,116,908,176;56,80,315,116,678,176;56,81,89,116,315,176,653,176,908,234;56,82,201,176,653,234;56,83,89,176,201,234,602,234,908,296;56,84,269,234,602,296;56,85,89,234,269,296,490,296,908,350;56,86,89,296,490,350;56,87,484,350,908,409;56,88,89,350,484,409;56,89,484,409,908,471;56,90,89,409,484,471,741,471,908,526;56,91,306,471,741,526;56,92,89,471,306,526,600,526,908,586;56,93,378,526,600,586;56,94,89,526,378,586;56,95,521,586,908,647;56,96,89,586,521,647;57,1,210,757,908,821;57,2,89,757,210,821,154,821,908,878;57,3,89,821,154,878,89,878,908,944|57,4,84,52,913,238,768,238,913,299;57,5,84,238,768,299;57,6,84,299,913,356,706,356,913,409;57,7,84,356,706,409,84,409,913,467;57,8,84,467,913,526,411,526,913,583;57,9,84,526,411,583,84,583,913,642,674,642,913,703;57,10,84,642,674,703,84,703,913,815,176,815,913,874;57,11,84,815,176,874,84,874,913,941|57,12,89,52,910,177,539,177,910,237;57,13,89,177,539,237,89,237,910,355,525,355,910,409;57,14,89,355,525,409,89,409,910,464,374,464,910,526;57,15,89,464,374,526,89,526,910,580,630,580,910,644;57,16,89,580,630,644,89,644,910,756,671,756,910,821;57,17,89,756,671,821,514,821,910,876;57,18,89,821,514,876,89,876,910,944|57,19,84,52,913,176,373,176,913,236;57,20,84,176,373,236,84,236,913,474;57,21,84,474,913,583,240,583,913,645;57,22,84,583,240,645,84,645,913,700,266,700,913,762;57,23,84,700,266,762,84,762,913,817,470,817,913,878;57,24,84,817,470,878,84,878,913,944|57,25,89,52,910,239,508,239,910,292;57,26,89,239,508,292,89,292,910,350,431,350,910,410;57,27,89,350,431,410,89,410,910,642,537,642,910,699;57,28,89,642,537,699,89,699,910,759,241,759,910,816;57,29,89,759,241,816,89,816,910,942|58,1,84,173,917,242,290,242,917,295;58,2,84,242,290,295,84,295,917,406,638,406,917,469;58,3,84,406,638,469,84,469,917,527,455,527,917,588;58,4,84,527,455,588,84,588,917,700,529,700,917,762;58,5,84,700,529,762,84,762,917,827,535,827,917,878;58,6,84,827,535,878,84,878,917,944|58,7,89,55,909,242,308,242,909,297;58,8,89,242,308,297,89,297,909,469,408,469,909,529;58,9,89,469,408,529,89,529,909,586,163,586,909,645;58,10,89,586,163,645,89,645,909,701,190,701,909,763;58,11,89,701,190,763,89,763,909,946|58,12,84,52,913,176,774,176,913,234;58,13,84,176,774,234,84,234,913,289,395,289,913,350;58,14,84,289,395,350,84,350,913,406,687,406,913,466;58,15,84,406,687,466,735,466,913,527;58,16,84,466,735,527,672,527,913,584;58,17,84,527,672,584,298,584,913,640;58,18,84,584,298,640,84,640,913,695,459,695,913,757;58,19,84,695,459,757,84,757,913,817,652,817,913,873;58,20,84,817,652,873,750,873,913,940;58,21,84,873,750,940|58,22,89,52,908,408;59,1,89,522,908,584,750,584,908,642;59,2,89,584,750,642,89,642,908,819,494,819,908,876;59,3,89,819,494,876,89,876,908,943|59,4,84,52,913,118,742,118,913,176;59,5,84,118,742,176,297,176,913,235;59,6,84,176,297,235,84,235,913,354,777,354,913,410;59,7,84,354,777,410,84,410,913,584;59,8,84,584,913,697,561,697,913,758;59,9,84,697,561,758,84,758,913,942|59,10,89,53,909,180,403,180,909,235;59,11,89,180,403,235,89,235,909,409;59,12,89,409,909,475,192,475,909,529;59,13,89,475,192,529,89,529,909,588,661,588,909,642;59,14,89,588,661,642,89,642,909,697,240,697,909,762;59,15,89,697,240,762,89,762,909,822,782,822,909,878;59,16,89,822,782,878,89,878,909,943|59,17,84,53,913,120,459,120,913,176;59,18,84,120,459,176,84,176,913,234,453,234,913,293;59,19,84,234,453,293,84,293,913,351;59,20,84,351,913,411,468,411,913,470;59,21,84,411,468,470,84,470,913,586;59,22,84,586,913,645,578,645,913,703;59,23,84,645,578,703,84,703,913,763,204,763,913,819;59,24,84,763,204,819,84,819,913,944|60,1,89,172,913,415,430,415,913,469;60,2,89,415,430,469,89,469,913,525;60,3,89,525,913,583,628,583,913,642;60,4,89,583,628,642,89,642,913,815,156,815,913,874;60,5,89,815,156,874,89,874,913,941|60,6,84,52,913,120,424,120,913,179;60,7,84,120,424,179,84,179,913,233;60,8,84,233,913,352;60,9,84,352,913,467,690,467,913,524;60,10,84,467,690,524,84,524,913,758,240,758,913,816;60,11,84,758,240,816,84,816,913,941|60,12,89,55,908,296;60,13,89,296,908,411;61,1,89,524,908,593;61,2,89,593,908,643;61,3,142,643,908,701;61,4,89,643,142,701,89,701,908,760,608,760,908,819;61,5,89,760,608,819,89,819,908,942|61,6,84,52,914,175,395,175,914,234;61,7,84,175,395,234,84,234,914,295;61,8,84,295,914,352,728,352,914,413;61,9,84,352,728,413,473,413,914,469;61,10,84,413,473,469,503,469,914,527;61,11,84,469,503,527,84,527,914,585;61,12,84,585,914,643,372,643,914,701;61,13,84,643,372,701,420,701,914,762;61,14,84,701,420,762,84,762,914,940|62,1,89,173,909,242,743,242,909,293;62,2,89,242,743,293,89,293,909,352,510,352,909,417;62,3,89,352,510,417,608,417,909,470;62,4,89,417,608,470,583,470,909,530;62,5,89,470,583,530,89,530,909,639;62,6,89,639,909,698,262,698,909,758;62,7,89,698,262,758,142,758,909,825;62,8,89,758,142,825,89,825,909,941|62,9,84,52,913,182;62,10,84,182,913,295;62,11,84,295,913,409;63,1,84,522,913,581,219,581,913,641;63,2,84,581,219,641,84,641,913,702,734,702,913,764;63,3,84,702,734,764,698,764,913,821;63,4,84,764,698,821,84,821,913,942|63,5,89,52,909,175;63,6,89,175,909,293;63,7,89,293,909,407,474,407,909,470;63,8,89,407,474,470,89,470,909,584;63,9,89,584,909,701,640,701,909,760;63,10,89,701,640,760,89,760,909,819,259,819,909,880;63,11,89,819,259,880,89,880,909,944|64,1,84,173,913,239,619,239,913,295;64,2,84,239,619,295,575,295,913,355;64,3,84,295,575,355,451,355,913,410;64,4,84,355,451,410,84,410,913,472;64,5,84,472,913,530,797,530,913,592;64,6,84,530,797,592,226,592,913,645;64,7,84,592,226,645,84,645,913,701,606,701,913,765;64,8,84,701,606,765,584,765,913,825;64,9,84,765,584,825,84,825,913,947|64,10,89,53,909,177;64,11,89,177,909,236,316,236,909,295;64,12,89,236,316,295,89,295,909,352,697,352,909,413;64,13,89,352,697,413,691,413,909,468;64,14,89,413,691,468,89,468,909,533,190,533,909,588;64,15,89,533,190,588,89,588,909,640,714,640,909,702;64,16,89,640,714,702,89,702,909,768,426,768,909,824;64,17,89,768,426,824,89,824,909,884,744,884,909,944;64,18,89,884,744,944|65,1,84,173,913,410;65,2,84,410,913,592;65,3,84,592,913,641,283,641,913,702;65,4,84,641,283,702,84,702,913,816,355,816,913,879;65,5,84,816,355,879,84,879,913,943|65,6,89,52,910,231,480,231,910,298;65,7,89,231,480,298,89,298,910,350,368,350,910,409;65,8,89,350,368,409,89,409,910,469,791,469,910,528;65,9,197,469,791,528;65,10,89,469,197,528,89,528,910,583,680,583,910,648;65,11,89,583,680,648,89,648,910,761,452,761,910,817;65,12,89,761,452,817,89,817,910,945|66,1,84,172,913,234,687,234,913,293;66,2,84,234,687,293,667,293,913,356;66,3,84,293,667,356,84,356,913,411,142,411,913,468;66,4,84,411,142,468,84,468,913,590,753,590,913,644;66,5,84,590,753,644,84,644,913,704,745,704,913,759;66,6,84,704,745,759,84,759,913,819,273,819,913,877;66,7,84,819,273,877,84,877,913,945|66,8,89,53,908,356;66,9,89,356,908,413,328,413,908,471;66,10,89,413,328,471,89,471,908,648;66,11,89,648,908,762,294,762,908,820;66,12,89,762,294,820,89,820,908,946|67,1,248,173,913,238;67,2,84,173,248,238,84,238,913,296;67,3,84,296,913,356,359,356,913,418;67,4,84,356,359,418,363,418,913,469;67,5,84,418,363,469,84,469,913,533,756,533,913,596;67,6,84,533,756,596;67,7,242,596,913,645;67,8,84,596,242,645,84,645,913,703;67,9,84,703,913,761,622,761,913,828;67,10,84,761,622,828,745,828,913,880;67,11,140,828,745,880;67,12,84,828,140,880,84,880,913,947|67,13,139,52,910,124;67,14,89,52,139,124,415,124,910,176;67,15,89,124,415,176,89,176,910,234;67,16,89,234,910,293;67,17,89,293,910,351,695,351,910,411;67,18,89,351,695,411;67,19,89,411,910,470,468,470,910,527;67,20,89,470,468,527,206,527,910,588;67,21,89,527,206,588,155,588,910,648;67,22,89,588,155,648,89,648,910,705,725,705,910,765;67,23,89,705,725,765,456,765,910,818;67,24,89,765,456,818,534,818,910,876;67,25,89,818,534,876,732,876,910,944;67,26,89,876,732,944|67,27,84,52,913,114,702,114,913,181;67,28,84,114,702,181,348,181,913,236;67,29,84,181,348,236,84,236,913,297;67,30,84,297,913,359;68,1,553,470,913,525;68,2,158,470,553,525;68,3,84,470,158,525,581,525,913,588;68,4,250,525,581,588;68,5,84,525,250,588,712,588,913,642;68,6,447,588,712,642;68,7,84,588,447,642,401,642,913,705;68,8,84,642,401,705;68,9,517,705,913,767;68,10,84,705,517,767;68,11,530,767,913,820;68,12,84,767,530,820;68,13,609,820,913,877;68,14,272,820,609,877;68,15,84,820,272,877,451,877,913,942;68,16,84,877,451,942|68,17,144,52,910,119;68,18,89,52,144,119,745,119,910,174;68,19,226,119,745,174;68,20,89,119,226,174,743,174,910,234;68,21,489,174,743,234;68,22,89,174,489,234,745,234,910,294;68,23,409,234,745,294;68,24,89,234,409,294,689,294,910,349;68,25,361,294,689,349;68,26,89,294,361,349,746,349,910,407;68,27,455,349,746,407;68,28,89,349,455,407,732,407,910,466;68,29,311,407,732,466;68,30,89,407,311,466,679,466,910,525;68,31,343,466,679,525;68,32,89,466,343,525,495,525,910,583;68,33,89,525,495,583,617,583,910,642;68,34,89,583,617,642;68,35,471,642,910,699;68,36,181,642,471,699;68,37,89,642,181,699,609,699,910,758;68,38,294,699,609,758;68,39,89,699,294,758,340,758,910,821;68,40,89,758,340,821,785,821,910,878;68,41,145,821,785,878;68,42,89,821,145,878,89,878,910,943|68,43,84,54,913,119,744,119,913,177;68,44,84,119,744,177,602,177,913,240;68,45,229,177,602,240;68,46,84,177,229,240,510,240,913,297;68,47,84,240,510,297;68,48,84,297,913,353,663,353,913,411;68,49,84,353,663,411,673,411,913,469;68,50,84,411,673,469;68,51,84,469,913,529,466,529,913,586;68,52,84,529,466,586;69,1,770,700,913,760;69,2,604,700,770,760;69,3,300,700,604,760;69,4,84,700,300,760,738,760,913,823;69,5,350,760,738,823;69,6,84,760,350,823,702,823,913,883;69,7,84,823,702,883,408,883,913,945;69,8,84,883,408,945|69,9,276,52,911,116;69,10,89,52,276,116,463,116,911,176;69,11,89,116,463,176,762,176,911,237;69,12,203,176,762,237;69,13,89,176,203,237,551,237,911,293;69,14,89,237,551,293,769,293,911,349;69,15,452,293,769,349;69,16,89,293,452,349,757,349,911,406;69,17,89,349,757,406,747,406,911,465;69,18,258,406,747,465;69,19,89,406,258,465,329,465,911,526;69,20,89,465,329,526,741,526,911,581;69,21,428,526,741,581;69,22,202,526,428,581;69,23,89,526,202,581,777,581,911,639;69,24,89,581,777,639;69,25,188,639,911,699;69,26,89,639,188,699,717,699,911,755;69,27,415,699,717,755;69,28,160,699,415,755;69,29,89,699,160,755,712,755,911,814;69,30,515,755,712,814;69,31,275,755,515,814;69,32,89,755,275,814,478,814,911,874;69,33,89,814,478,874;69,34,463,874,911,939;69,35,89,874,463,939|69,36,563,53,913,122;69,37,253,53,563,122;69,38,84,53,253,122,749,122,913,179;69,39,529,122,749,179;69,40,248,122,529,179;69,41,84,122,248,179,564,179,913,237;69,42,84,179,564,237;69,43,531,237,913,295;69,44,84,237,531,295;69,45,574,295,913,352;69,46,237,295,574,352;69,47,84,295,237,352,554,352,913,413;69,48,152,352,554,413;69,49,84,352,152,413,487,413,913,470;69,50,84,413,487,470;69,51,555,470,913,531;69,52,84,470,555,531;70,1,489,644,913,712;70,2,84,644,489,712;70,3,543,712,913,766;70,4,84,712,543,766,379,766,913,822;70,5,84,766,379,822;70,6,586,822,913,879;70,7,387,822,586,879;70,8,84,822,387,879,729,879,913,943;70,9,394,879,729,943;70,10,84,879,394,943|70,11,89,52,909,120;70,12,628,120,909,177;70,13,345,120,628,177;70,14,89,120,345,177,728,177,909,237;70,15,504,177,728,237;70,16,275,177,504,237;70,17,89,177,275,237,789,237,909,295;70,18,602,237,789,295;70,19,266,237,602,295;70,20,89,237,266,295,763,295,909,348;70,21,442,295,763,348;70,22,222,295,442,348;70,23,89,295,222,348,577,348,909,412;70,24,203,348,577,412;70,25,89,348,203,412,715,412,909,470;70,26,334,412,715,470;70,27,89,412,334,470,661,470,909,524;70,28,274,470,661,524;70,29,89,470,274,524,616,524,909,582;70,30,89,524,616,582,696,582,909,642;70,31,182,582,696,642;70,32,89,582,182,642,512,642,909,697;70,33,89,642,512,697;70,34,430,697,909,756;70,35,89,697,430,756;70,36,433,756,909,817;70,37,89,756,433,817,787,817,909,882;70,38,280,817,787,882;70,39,89,817,280,882,698,882,909,939;70,40,89,882,698,939|70,41,215,54,913,120;70,42,84,54,215,120,161,120,913,176;70,43,84,120,161,176,84,176,913,236;70,44,84,236,913,294;71,1,84,408,913,472,691,472,913,531;71,2,242,472,691,531;71,3,84,472,242,531,552,531,913,588;71,4,84,531,552,588,84,588,913,646;71,5,362,646,913,700;71,6,84,646,362,700,772,700,913,759;71,7,84,700,772,759,84,759,913,818;71,8,516,818,913,880;71,9,84,818,516,880,675,880,913,943;71,10,84,880,675,943|71,11,491,52,910,121;71,12,89,52,491,121,483,121,910,174;71,13,89,121,483,174;71,14,600,174,910,239;71,15,89,174,600,239,774,239,910,291;71,16,89,239,774,291;71,17,467,291,910,353;71,18,89,291,467,353,758,353,910,410;71,19,292,353,758,410;71,20,89,353,292,410,677,410,910,471;71,21,89,410,677,471,529,471,910,524;71,22,187,471,529,524;71,23,89,471,187,524,89,524,910,579,748,579,910,642;71,24,89,579,748,642;71,25,89,642,910,702,689,702,910,762;71,26,89,702,689,762,778,762,910,817;71,27,89,762,778,817,724,817,910,877;71,28,89,817,724,877,89,877,910,944|72,1,84,172,915,239,786,239,915,297;72,2,84,239,786,297;72,3,228,297,915,352;72,4,84,297,228,352,462,352,915,410;72,5,84,352,462,410,607,410,915,472;72,6,84,410,607,472,558,472,915,530;72,7,84,472,558,530,711,530,915,585;72,8,84,530,711,585,636,585,915,648;72,9,84,585,636,648,406,648,915,703;72,10,84,648,406,703,334,703,915,760;72,11,84,703,334,760,425,760,915,818;72,12,84,760,425,818,431,818,915,877;72,13,84,818,431,877,84,877,915,944|72,14,89,55,910,125,666,125,910,179;72,15,89,125,666,179;72,16,227,179,910,239;72,17,89,179,227,239,162,239,910,297;72,18,89,239,162,297,390,297,910,353;72,19,89,297,390,353,455,353,910,416;72,20,89,353,455,416,725,416,910,470;72,21,198,416,725,470;72,22,89,416,198,470,204,470,910,528;72,23,89,470,204,528,89,528,910,587,613,587,910,644;72,24,89,587,613,644,486,644,910,705;72,25,89,644,486,705,559,705,910,764;72,26,89,705,559,764,769,764,910,823;72,27,89,764,769,823,452,823,910,877;72,28,89,823,452,877,89,877,910,945|73,1,691,172,914,235;73,2,459,172,691,235;73,3,84,172,459,235;73,4,401,235,914,294;73,5,84,235,401,294,771,294,914,357;73,6,237,294,771,357;73,7,84,294,237,357,594,357,914,410;73,8,84,357,594,410;73,9,208,410,914,470;73,10,84,410,208,470,357,470,914,528;73,11,84,470,357,528,477,528,914,585;73,12,84,528,477,585;73,13,452,585,914,647;73,14,84,585,452,647,505,647,914,700;73,15,84,647,505,700,374,700,914,758;73,16,84,700,374,758,561,758,914,819;73,17,84,758,561,819,613,819,914,886;73,18,84,819,613,886;73,19,84,886,914,942|73,20,89,53,908,469;74,1,688,581,908,642;74,2,542,581,688,642;74,3,343,581,542,642;74,4,89,581,343,642;74,5,672,642,908,703;74,6,416,642,672,703;74,7,206,642,416,703;74,8,89,642,206,703,723,703,908,764;74,9,409,703,723,764;74,10,89,703,409,764;74,11,549,764,908,817;74,12,188,764,549,817;74,13,89,764,188,817,758,817,908,885;74,14,446,817,758,885;74,15,211,817,446,885;74,16,89,817,211,885,607,885,908,942;74,17,338,885,607,942;74,18,89,885,338,942|74,19,669,52,913,116;74,20,436,52,669,116;74,21,312,52,436,116;74,22,84,52,312,116;74,23,602,116,913,174;74,24,202,116,602,174;74,25,84,116,202,174,656,174,913,235;74,26,413,174,656,235;74,27,84,174,413,235;74,28,666,235,913,293;74,29,475,235,666,293;74,30,224,235,475,293;74,31,84,235,224,293,84,293,913,583,776,583,913,645;74,32,601,583,776,645;74,33,399,583,601,645;74,34,150,583,399,645;74,35,84,583,150,645,679,645,913,701;74,36,502,645,679,701;74,37,84,645,502,701;74,38,485,701,913,760;74,39,212,701,485,760;74,40,84,701,212,760,718,760,913,819;74,41,489,760,718,819;74,42,216,760,489,819;74,43,84,760,216,819,675,819,913,878;74,44,321,819,675,878;74,45,84,819,321,878,715,878,913,942;74,46,372,878,715,942;74,47,84,878,372,942|74,48,443,52,910,114;74,49,89,52,443,114,724,114,910,176;74,50,368,114,724,176;74,51,89,114,368,176;74,52,194,176,910,236;74,53,89,176,194,236,624,236,910,289;74,54,385,236,624,289;74,55,145,236,385,289;74,56,89,236,145,289,89,289,910,347;75,1,581,461,910,526;75,2,208,461,581,526;75,3,89,461,208,526,529,526,910,586;75,4,135,526,529,586;75,5,89,526,135,586,518,586,910,642;75,6,197,586,518,642;75,7,89,586,197,642,781,642,910,701;75,8,563,642,781,701;75,9,266,642,563,701;75,10,89,642,266,701,657,701,910,755;75,11,481,701,657,755;75,12,162,701,481,755;75,13,89,701,162,755,503,755,910,815;75,14,89,755,503,815;75,15,645,815,910,872;75,16,231,815,645,872;75,17,89,815,231,872,676,872,910,938;75,18,356,872,676,938;75,19,89,872,356,938|75,20,539,52,913,117;75,21,275,52,539,117;75,22,84,52,275,117,780,117,913,176;75,23,562,117,780,176;75,24,277,117,562,176;75,25,84,117,277,176,735,176,913,233;75,26,434,176,735,233;75,27,218,176,434,233;75,28,84,176,218,233,773,233,913,293;75,29,446,233,773,293;75,30,84,233,446,293;75,31,594,293,913,350;75,32,319,293,594,350;75,33,84,293,319,350,762,350,913,408;75,34,500,350,762,408;75,35,209,350,500,408;75,36,84,350,209,408,509,408,913,467;75,37,84,408,509,467;75,38,458,467,913,524;75,39,84,467,458,524,728,524,913,583;75,40,84,524,728,583;76,1,222,697,913,760;76,2,84,697,222,760,139,760,913,816;76,3,84,760,139,816,433,816,913,876;76,4,84,816,433,876,676,876,913,941;76,5,84,876,676,941|76,6,345,52,910,115;76,7,89,52,345,115,543,115,910,177;76,8,89,115,543,177,673,177,910,234;76,9,89,177,673,234,747,234,910,291;76,10,286,234,747,291;76,11,89,234,286,291,438,291,910,354;76,12,89,291,438,354,752,354,910,407;76,13,89,354,752,407,695,407,910,468;76,14,89,407,695,468;76,15,291,468,910,529;76,16,89,468,291,529,684,529,910,581;76,17,201,529,684,581;76,18,89,529,201,581,664,581,910,645;76,19,89,581,664,645,711,645,910,697;76,20,255,645,711,697;76,21,89,645,255,697,89,697,910,757,694,757,910,815;76,22,89,757,694,815;76,23,437,815,910,877;76,24,89,815,437,877,541,877,910,940;76,25,89,877,541,940|76,26,243,52,913,121;76,27,84,52,243,121,273,121,913,177;76,28,84,121,273,177,144,177,913,235;76,29,84,177,144,235,262,235,913,295;76,30,84,235,262,295,193,295,913,352;76,31,84,295,193,352,84,352,913,410;77,1,645,524,913,585;77,2,356,524,645,585;77,3,84,524,356,585;77,4,661,585,913,646;77,5,397,585,661,646;77,6,169,585,397,646;77,7,84,585,169,646,677,646,913,709;77,8,376,646,677,709;77,9,84,646,376,709;77,10,603,709,913,762;77,11,342,709,603,762;77,12,84,709,342,762;77,13,679,762,913,823;77,14,275,762,679,823;77,15,84,762,275,823,715,823,913,878;77,16,429,823,715,878;77,17,84,823,429,878;77,18,464,878,913,945;77,19,84,878,464,945|77,20,543,52,909,120;77,21,216,52,543,120;77,22,89,52,216,120,758,120,909,177;77,23,414,120,758,177;77,24,89,120,414,177;77,25,573,177,909,236;77,26,358,177,573,236;77,27,89,177,358,236,439,236,909,293;77,28,89,236,439,293;77,29,440,293,909,351;77,30,89,293,440,351,761,351,909,415;77,31,348,351,761,415;77,32,89,351,348,415,729,415,909,468;77,33,431,415,729,468;77,34,89,415,431,468;77,35,596,468,909,525;77,36,241,468,596,525;77,37,89,468,241,525,709,525,909,586;77,38,209,525,709,586;77,39,89,525,209,586,611,586,909,641;77,40,267,586,611,641;77,41,89,586,267,641,638,641,909,699;77,42,336,641,638,699;77,43,89,641,336,699,628,699,909,759;77,44,159,699,628,759;77,45,89,699,159,759,614,759,909,817;77,46,168,759,614,817;77,47,89,759,168,817,613,817,909,874;77,48,89,817,613,874;77,49,499,874,909,942;77,50,89,874,499,942|78,1,669,172,913,239;78,2,419,172,669,239;78,3,84,172,419,239;78,4,666,239,913,295;78,5,413,239,666,295;78,6,84,239,413,295;78,7,664,295,913,351;78,8,414,295,664,351;78,9,84,295,414,351;78,10,567,351,913,409;78,11,204,351,567,409;78,12,84,351,204,409,587,409,913,467;78,13,240,409,587,467;78,14,84,409,240,467,567,467,913,530;78,15,214,467,567,530;78,16,84,467,214,530,770,530,913,588;78,17,369,530,770,588;78,18,84,530,369,588,674,588,913,642;78,19,236,588,674,642;78,20,84,588,236,642,580,642,913,700;78,21,229,642,580,700;78,22,84,642,229,700,764,700,913,758;78,23,444,700,764,758;78,24,84,700,444,758,783,758,913,817;78,25,468,758,783,817;78,26,246,758,468,817;78,27,84,758,246,817,603,817,913,875;78,28,231,817,603,875;78,29,84,817,231,875,628,875,913,943;78,30,84,875,628,943|78,31,620,54,910,120;78,32,395,54,620,120;78,33,183,54,395,120;78,34,89,54,183,120,774,120,910,178;78,35,358,120,774,178;78,36,89,120,358,178,756,178,910,236;78,37,89,178,756,236,698,236,910,303;78,38,89,236,698,303,401,303,910,352;78,39,89,303,401,352,528,352,910,416;78,40,89,352,528,416,89,416,910,471;79,1,659,583,910,644;79,2,392,583,659,644;79,3,89,583,392,644;79,4,639,644,910,706;79,5,410,644,639,706;79,6,89,644,410,706;79,7,667,706,910,760;79,8,365,706,667,760;79,9,89,706,365,760;79,10,448,760,910,817;79,11,174,760,448,817;79,12,89,760,174,817,640,817,910,881;79,13,351,817,640,881;79,14,89,817,351,881;79,15,544,881,910,943;79,16,89,881,544,943|79,17,478,52,914,115;79,18,84,52,478,115;79,19,447,115,914,175;79,20,84,115,447,175;79,21,585,175,914,232;79,22,334,175,585,232;79,23,84,175,334,232;79,24,585,232,914,291;79,25,84,232,585,291;79,26,445,291,914,349;79,27,84,291,445,349,761,349,914,413;79,28,410,349,761,413;79,29,84,349,410,413,730,413,914,471;79,30,354,413,730,471;79,31,84,413,354,471,729,471,914,525;79,32,435,471,729,525;79,33,84,471,435,525;79,34,483,525,914,588;79,35,84,525,483,588;79,36,516,588,914,644;79,37,301,588,516,644;79,38,84,588,301,644,756,644,914,703;79,39,386,644,756,703;79,40,84,644,386,703,434,703,914,760;79,41,84,703,434,760;79,42,279,760,914,819;79,43,84,760,279,819,722,819,914,876;79,44,463,819,722,876;79,45,84,819,463,876;79,46,84,876,914,944|80,1,707,173,909,235;80,2,481,173,707,235;80,3,190,173,481,235;80,4,89,173,190,235,660,235,909,296;80,5,451,235,660,296;80,6,212,235,451,296;80,7,89,235,212,296,768,296,909,352;80,8,497,296,768,352;80,9,323,296,497,352;80,10,89,296,323,352;80,11,676,352,909,410;80,12,467,352,676,410;80,13,196,352,467,410;80,14,89,352,196,410,764,410,909,468;80,15,575,410,764,468;80,16,423,410,575,468;80,17,141,410,423,468;80,18,89,410,141,468,678,468,909,527;80,19,342,468,678,527;80,20,89,468,342,527;80,21,654,527,909,585;80,22,406,527,654,585;80,23,89,527,406,585;80,24,529,585,909,645;80,25,239,585,529,645;80,26,89,585,239,645,714,645,909,701;80,27,497,645,714,701;80,28,302,645,497,701;80,29,89,645,302,701;80,30,705,701,909,760;80,31,518,701,705,760;80,32,221,701,518,760;80,33,89,701,221,760,748,760,909,822;80,34,431,760,748,822;80,35,244,760,431,822;80,36,89,760,244,822,777,822,909,884;80,37,256,822,777,884;80,38,89,822,256,884,736,884,909,944;80,39,446,884,736,944;80,40,89,884,446,944|80,41,608,55,914,120;80,42,84,55,608,120;81,1,617,235,914,297;81,2,294,235,617,297;81,3,84,235,294,297,751,297,914,354;81,4,441,297,751,354;81,5,84,297,441,354;81,6,593,354,914,415;81,7,275,354,593,415;81,8,84,354,275,415,740,415,914,476;81,9,447,415,740,476;81,10,84,415,447,476;81,11,578,476,914,529;81,12,255,476,578,529;81,13,84,476,255,529,756,529,914,593;81,14,384,529,756,593;81,15,84,529,384,593;81,16,669,593,914,649;81,17,387,593,669,649;81,18,84,593,387,649;81,19,600,649,914,708;81,20,205,649,600,708;81,21,84,649,205,708,780,708,914,767;81,22,443,708,780,767;81,23,84,708,443,767;81,24,493,767,914,824;81,25,84,767,493,824;81,26,676,824,914,880;81,27,321,824,676,880;81,28,84,824,321,880,734,880,914,947;81,29,84,880,734,947|82,1,590,172,910,234;82,2,265,172,590,234;82,3,89,172,265,234,745,234,910,293;82,4,425,234,745,293;82,5,89,234,425,293,736,293,910,356;82,6,185,293,736,356;82,7,89,293,185,356,518,356,910,409;82,8,89,356,518,409;82,9,555,409,910,467;82,10,227,409,555,467;82,11,89,409,227,467,743,467,910,529;82,12,458,467,743,529;82,13,161,467,458,529;82,14,89,467,161,529,585,529,910,587;82,15,293,529,585,587;82,16,89,529,293,587,745,587,910,647;82,17,373,587,745,647;82,18,89,587,373,647,780,647,910,702;82,19,89,647,780,702;83,1,620,813,910,874;83,2,89,813,620,874;83,3,510,874,910,942;83,4,89,874,510,942|83,5,704,52,913,121;83,6,263,52,704,121;83,7,84,52,263,121,613,121,913,179;83,8,302,121,613,179;83,9,84,121,302,179;83,10,569,179,913,237;83,11,222,179,569,237;83,12,84,179,222,237,599,237,913,298;83,13,84,237,599,298;83,14,336,298,913,353;83,15,84,298,336,353,603,353,913,414;83,16,267,353,603,414;83,17,84,353,267,414,559,414,913,478;83,18,84,414,559,478;83,19,601,478,913,525;83,20,398,478,601,525;83,21,84,478,398,525;83,22,595,525,913,585;83,23,225,525,595,585;83,24,84,525,225,585,544,585,913,643;83,25,200,585,544,643;83,26,84,585,200,643,275,643,913,702;83,27,84,643,275,702,750,702,913,759;83,28,378,702,750,759;83,29,84,702,378,759,494,759,913,819;83,30,84,759,494,819;83,31,312,819,913,875;83,32,84,819,312,875,537,875,913,943;83,33,84,875,537,943|83,34,156,52,911,118;83,35,89,52,156,118,606,118,911,176;83,36,89,118,606,176;84,1,637,292,911,351;84,2,349,292,637,351;84,3,89,292,349,351;84,4,545,351,911,409;84,5,201,351,545,409;84,6,89,351,201,409,281,409,911,470;84,7,89,409,281,470,640,470,911,526;84,8,210,470,640,526;84,9,89,470,210,526,612,526,911,587;84,10,188,526,612,587;84,11,89,526,188,587,705,587,911,642;84,12,479,587,705,642;84,13,89,587,479,642;84,14,606,642,911,700;84,15,229,642,606,700;84,16,89,642,229,700,719,700,911,760;84,17,408,700,719,760;84,18,89,700,408,760;84,19,570,760,911,822;84,20,241,760,570,822;84,21,89,760,241,822,445,822,911,876;84,22,89,822,445,876;84,23,485,876,911,943;84,24,89,876,485,943|84,25,84,52,913,120;85,1,597,234,913,294;85,2,364,234,597,294;85,3,84,234,364,294;85,4,542,294,913,354;85,5,273,294,542,354;85,6,84,294,273,354,779,354,913,404;85,7,244,354,779,404;85,8,84,354,244,404,285,404,913,467;85,9,84,404,285,467,238,467,913,524;85,10,84,467,238,524,84,524,913,578,666,578,913,640;85,11,84,578,666,640,230,640,913,700;85,12,84,640,230,700,687,700,913,755;85,13,379,700,687,755;85,14,84,700,379,755;85,15,592,755,913,815;85,16,334,755,592,815;85,17,84,755,334,815,768,815,913,876;85,18,549,815,768,876;85,19,167,815,549,876;85,20,84,815,167,876,629,876,913,940;85,21,353,876,629,940;85,22,84,876,353,940|86,1,634,172,910,238;86,2,322,172,634,238;86,3,89,172,322,238;86,4,452,238,910,299;86,5,89,238,452,299;86,6,614,299,910,358;86,7,170,299,614,358;86,8,89,299,170,358,617,358,910,414;86,9,357,358,617,414;86,10,89,358,357,414,762,414,910,472;86,11,457,414,762,472;86,12,89,414,457,472;86,13,649,472,910,528;86,14,405,472,649,528;86,15,89,472,405,528;86,16,640,528,910,584;86,17,89,528,640,584;87,1,542,697,910,762;87,2,252,697,542,762;87,3,89,697,252,762,752,762,910,817;87,4,416,762,752,817;87,5,89,762,416,817;87,6,622,817,910,874;87,7,89,817,622,874;87,8,652,874,910,940;87,9,342,874,652,940;87,10,89,874,342,940|87,11,622,52,913,118;87,12,253,52,622,118;87,13,84,52,253,118,672,118,913,177;87,14,420,118,672,177;87,15,84,118,420,177;87,16,499,177,913,232;87,17,145,177,499,232;87,18,84,177,145,232,488,232,913,289;87,19,84,232,488,289;88,1,513,403,913,464;88,2,189,403,513,464;88,3,84,403,189,464,751,464,913,524;88,4,492,464,751,524;88,5,176,464,492,524;88,6,84,464,176,524,551,524,913,585;88,7,185,524,551,585;88,8,84,524,185,585,670,585,913,646;88,9,435,585,670,646;88,10,213,585,435,646;88,11,84,585,213,646,736,646,913,697;88,12,498,646,736,697;88,13,233,646,498,697;88,14,84,646,233,697,734,697,913,757;88,15,478,697,734,757;88,16,253,697,478,757;88,17,84,697,253,757,574,757,913,814;88,18,162,757,574,814;88,19,84,757,162,814,582,814,913,871;88,20,84,814,582,871;88,21,487,871,913,937;88,22,84,871,487,937|88,23,575,53,909,119;88,24,89,53,575,119;88,25,529,119,909,177;88,26,89,119,529,177;89,1,753,292,909,363;89,2,560,292,753,363;89,3,326,292,560,363;89,4,89,292,326,363;89,5,470,363,909,416;89,6,89,363,470,416;89,7,643,416,909,476;89,8,250,416,643,476;89,9,89,416,250,476,597,476,909,528;89,10,285,476,597,528;89,11,89,476,285,528,770,528,909,588;89,12,413,528,770,588;89,13,89,528,413,588,765,588,909,647;89,14,459,588,765,647;89,15,89,588,459,647,305,647,909,705;89,16,89,647,305,705,390,705,909,766;89,17,89,705,390,766,744,766,909,821;89,18,248,766,744,821;89,19,89,766,248,821,584,821,909,879;89,20,199,821,584,879;89,21,89,821,199,879,534,879,909,946;89,22,89,879,534,946|89,23,84,54,913,124,659,124,913,181;89,24,214,124,659,181;89,25,84,124,214,181,525,181,913,236;89,26,196,181,525,236;89,27,84,181,196,236,581,236,913,295;89,28,84,236,581,295;89,29,476,295,913,354;89,30,84,295,476,354;90,1,607,467,913,532;90,2,314,467,607,532;90,3,84,467,314,532;90,4,452,532,913,588;90,5,84,532,452,588,787,588,913,644;90,6,434,588,787,644;90,7,84,588,434,644;90,8,558,644,913,704;90,9,250,644,558,704;90,10,84,644,250,704,720,704,913,767;90,11,438,704,720,767;90,12,84,704,438,767;90,13,740,767,913,823;90,14,339,767,740,823;90,15,84,767,339,823;90,16,581,823,913,878;90,17,84,823,581,878,466,878,913,945;90,18,84,878,466,945|90,19,367,54,908,120;90,20,89,54,367,120;91,1,602,234,908,297;91,2,368,234,602,297;91,3,89,234,368,297;91,4,567,297,908,352;91,5,228,297,567,352;91,6,89,297,228,352,687,352,908,411;91,7,380,352,687,411;91,8,89,352,380,411,727,411,908,475;91,9,444,411,727,475;91,10,89,411,444,475;91,11,518,475,908,527;91,12,236,475,518,527;91,13,89,475,236,527,453,527,908,585;91,14,89,527,453,585,404,585,908,644;91,15,89,585,404,644;92,1,647,758,908,820;92,2,413,758,647,820;92,3,89,758,413,820;92,4,644,820,908,876;92,5,348,820,644,876;92,6,89,820,348,876;92,7,621,876,908,944;92,8,318,876,621,944;92,9,89,876,318,944|92,10,596,52,913,115;92,11,213,52,596,115;92,12,84,52,213,115,752,115,913,173;92,13,404,115,752,173;92,14,84,115,404,173;92,15,540,173,913,232;92,16,263,173,540,232;92,17,84,173,263,232,757,232,913,291;92,18,431,232,757,291;92,19,84,232,431,291,763,291,913,348;92,20,347,291,763,348;92,21,84,291,347,348;93,1,709,461,913,522;93,2,443,461,709,522;93,3,84,461,443,522;93,4,449,522,913,580;93,5,84,522,449,580,756,580,913,638;93,6,421,580,756,638;93,7,84,580,421,638;93,8,497,638,913,697;93,9,84,638,497,697;93,10,516,697,913,754;93,11,84,697,516,754;94,1,485,867,913,938;94,2,84,867,485,938|94,3,612,52,910,121;94,4,367,52,612,121;94,5,89,52,367,121;94,6,635,121,910,179;94,7,356,121,635,179;94,8,89,121,356,179;95,1,633,294,910,354;95,2,403,294,633,354;95,3,89,294,403,354;95,4,440,354,910,412;95,5,89,354,440,412;95,6,89,412,910,467;95,7,522,467,910,526;95,8,89,467,522,526;96,1,485,641,910,704;96,2,156,641,485,704;96,3,89,641,156,704,591,704,910,761;96,4,283,704,591,761;96,5,89,704,283,761,715,761,910,817;96,6,366,761,715,817;96,7,89,761,366,817;96,8,520,817,910,876;96,9,191,817,520,876;96,10,89,817,191,876,734,876,910,942;96,11,339,876,734,942;96,12,89,876,339,942|96,13,572,52,913,122;96,14,279,52,572,122;96,15,84,52,279,122,626,122,913,179;96,16,306,122,626,179;96,17,84,122,306,179;96,18,623,179,913,236;96,19,84,179,623,236;97,1,527,350,913,409;97,2,84,350,527,409;97,3,457,409,913,471;97,4,84,409,457,471,536,471,913,533;97,5,84,471,536,533;98,1,84,644,913,705,666,705,913,761;98,2,218,705,666,761;98,3,84,705,218,761,775,761,913,818;98,4,84,761,775,818,754,818,913,878;98,5,84,818,754,878,84,878,913,944|98,6,89,54,909,123,357,123,909,184;98,7,89,123,357,184,233,184,909,241;98,8,89,184,233,241,89,241,909,353;99,1,528,465,909,528;99,2,162,465,528,528;99,3,89,465,162,528,682,528,909,587;99,4,373,528,682,587;99,5,89,528,373,587;99,6,264,587,909,644;99,7,89,587,264,644,571,644,909,703;99,8,89,644,571,703;100,1,590,817,909,880;100,2,277,817,590,880;100,3,89,817,277,880,746,880,909,945;100,4,451,880,746,945;100,5,89,880,451,945|100,6,553,52,915,117;100,7,241,52,553,117;100,8,84,52,241,117,654,117,915,181;100,9,84,117,654,181;100,10,517,181,915,234;100,11,84,181,517,234;101,1,719,347,915,412;101,2,510,347,719,412;101,3,148,347,510,412;101,4,84,347,148,412,407,412,915,468;101,5,84,412,407,468,702,468,915,524;101,6,308,468,702,524;101,7,84,468,308,524,737,524,915,581;101,8,325,524,737,581;101,9,84,524,325,581;101,10,421,581,915,640;101,11,84,581,421,640;102,1,662,754,915,817;102,2,397,754,662,817;102,3,139,754,397,817;102,4,84,754,139,817,638,817,915,874;102,5,308,817,638,874;102,6,84,817,308,874;102,7,544,874,915,939;102,8,84,874,544,939|103,1,724,172,908,241;103,2,351,172,724,241;103,3,89,172,351,241,89,241,908,293;104,1,492,407,908,474;104,2,89,407,492,474;104,3,518,474,908,526;104,4,89,474,518,526;104,5,532,526,908,590;104,6,245,526,532,590;104,7,89,526,245,590,691,590,908,647;104,8,368,590,691,647;104,9,89,590,368,647;105,1,238,759,908,820;105,2,89,759,238,820,534,820,908,878;105,3,89,820,534,878;105,4,483,878,908,942;105,5,89,878,483,942|106,1,630,173,913,237;106,2,84,173,630,237;106,3,393,237,913,293;106,4,84,237,393,293,84,293,913,357;107,1,388,469,913,529;107,2,84,469,388,529,722,529,913,585;107,3,192,529,722,585;107,4,84,529,192,585,644,585,913,642;107,5,84,585,644,642;107,6,494,642,913,702;107,7,84,642,494,702;108,1,476,816,913,879;108,2,84,816,476,879;108,3,84,879,913,942|109,1,491,173,909,235;109,2,89,173,491,235;109,3,462,235,909,294;109,4,89,235,462,294;109,5,471,294,909,352;109,6,89,294,471,352;110,1,377,466,909,526;110,2,89,466,377,526,425,526,909,590;110,3,89,526,425,590,89,590,909,643;111,1,531,757,909,823;111,2,89,757,531,823;111,3,511,823,909,881;111,4,89,823,511,881;111,5,89,881,909,943|112,1,613,173,913,235;112,2,374,173,613,235;112,3,84,173,374,235;112,4,84,235,913,293;113,1,537,407,913,470;113,2,254,407,537,470;113,3,84,407,254,470,591,470,913,533;113,4,84,470,591,533;113,5,84,533,913,588;114,1,491,700,913,763;114,2,179,700,491,763;114,3,84,700,179,763,708,763,913,822;114,4,195,763,708,822;114,5,84,763,195,822,84,822,913,880;114,6,84,880,913,946'.split('|');
  const TAFSIR_CDN = 'https://cdn.jsdelivr.net/gh/spa5k/tafsir_api@v1.4.1/tafsir/';
  const TAFASIR = [['muyassar', 'الميسر', 'ar-tafsir-muyassar'], ['mokhtasar', 'المختصر', ''], ['katheer', 'ابن كثير', 'ar-tafsir-ibn-kathir'], ['tabari', 'الطبري', 'ar-tafsir-al-tabari'], ['qurtubi', 'القرطبي', 'ar-tafseer-al-qurtubi']];
  const tafsirCache = {};
  // مربعات شفافة عادية فوق الصورة: لا تعتمد على خادم خارجي ولا تتأثر بتنسيقات المنصة للرسوم
  const ayahBoxes = (pg) => {
    const frag = document.createDocumentFragment();
    (AYAH_POS[pg - 1] || '').split(';').forEach(row => {
      const v = row.split(',').map(Number);
      for (let i = 2; i + 3 < v.length; i += 4) {
        const d = document.createElement('div'); d.className = 'ayahPolygon'; d.setAttribute('surah', v[0]); d.setAttribute('ayah', v[1]);
        d.style.cssText = 'position:absolute;margin:0;padding:0;box-sizing:border-box;cursor:pointer;mix-blend-mode:multiply;left:' + v[i] / 10 + '%;top:' + v[i + 1] / 10 + '%;width:' + (v[i + 2] - v[i]) / 10 + '%;height:' + (v[i + 3] - v[i + 1]) / 10 + '%;';
        frag.appendChild(d);
      }
    });
    return frag;
  };
  const tafsirText = async (key, su, ay) => {
    const id = key + ':' + su + ':' + ay; if (tafsirCache[id] != null) return tafsirCache[id];
    const t = TAFASIR.find(x => x[0] === key);
    const r = await fetch(key === 'mokhtasar' ? 'https://quranenc.com/api/v1/translation/aya/arabic_mokhtasar/' + su + '/' + ay : TAFSIR_CDN + t[2] + '/' + su + '/' + ay + '.json');
    if (r.status === 404) return (tafsirCache[id] = '');
    if (!r.ok) throw new Error('tafsir');
    const j = await r.json();
    return (tafsirCache[id] = String(key === 'mokhtasar' ? (j.result || {}).translation || '' : j.text || ''));
  };
  function quranWindow(root) {
    const box = document.createElement('div'); box.style.cssText = 'height:100%;display:flex;flex-direction:column;background:#f4efdd;';
    const bt = 'border:1px solid #9bbfa8;background:#fff;color:#14412c;border-radius:8px;padding:5px 10px;font-family:inherit;font-weight:700;font-size:12px;cursor:pointer;';
    const btn = (k, l) => '<button type="button" data-q="' + k + '" style="' + bt + '">' + l + '</button>';
    const qSide = (k, mark, title) => '<button type="button" dir="ltr" data-q="' + k + '" title="' + title + '" aria-label="' + title + '" style="flex:none;align-self:center;width:40px;height:90px;border:1px solid #9bbfa8;background:#fff;color:#14532d;border-radius:12px;font-size:28px;font-weight:800;cursor:pointer;">' + mark + '</button>';
    box.innerHTML = '<div style="display:flex;gap:5px;flex-wrap:wrap;padding:6px 8px;border-bottom:1px solid #cfdccf;align-items:center;justify-content:center;background:#fff;"><select data-sura style="' + bt + 'max-width:170px;"><option>السور…</option></select>' + btn('prev', '→ السابقة') + '<input data-page type="number" min="1" max="604" aria-label="رقم الصفحة" style="' + bt + 'width:64px;">' + btn('next', 'التالية ←') +
      '<select data-rec style="' + bt + '">' + RECITERS.map(r => '<option value="' + r[0] + '"' + (r[0] === qp.reciter ? ' selected' : '') + '>' + r[1] + '</option>').join('') + '</select>' + btn('play', '▶ تلاوة الصفحة') + btn('stop', '■') +
      '<select data-times style="' + bt + '">' + [1, 2, 3, 5, 10].map(n => '<option value="' + n + '">' + (n === 1 ? 'بلا تكرار' : 'كرر كل آية ' + n) + '</option>').join('') + '</select>' + btn('turn', 'قلب تلقائي: مفعّل') + btn('zoom', '🔍 تكبير الخط') + btn('tafsir', '📚 التفسير') + '</div>' +
      '<div data-now style="text-align:center;font-size:12.5px;font-weight:800;color:#14532d;min-height:20px;"></div>' +
      '<div data-main style="position:relative;flex:1;min-height:0;display:flex;flex-wrap:wrap;gap:8px;padding:0 8px 6px;">' +
        '<div style="flex:3 1 320px;min-width:0;min-height:0;height:100%;display:flex;align-items:stretch;gap:6px;">' + qSide('prev', '›', 'الصفحة السابقة') +
          '<div data-view style="flex:1;min-width:0;min-height:0;overflow:auto;display:flex;perspective:1800px;"><div data-leaf style="position:relative;flex:none;margin:auto;background:#fff;box-shadow:0 8px 24px rgba(0,0,0,.25);"><div data-paper style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;font:700 13px Tahoma;color:#64748b;">جاري فتح المصحف…</div></div></div>' + qSide('next', '‹', 'الصفحة التالية') + '</div>' +
        '<div data-panel hidden style="flex:2 1 260px;min-width:0;min-height:0;max-height:100%;display:flex;flex-direction:column;background:#fff;border:1px solid #9bbfa8;border-radius:10px;overflow:hidden;">' +
          '<div style="display:flex;gap:4px;flex-wrap:wrap;padding:6px;border-bottom:1px solid #cfdccf;">' + TAFASIR.map(t => '<button type="button" data-t="' + t[0] + '" aria-pressed="false" style="' + bt + '">' + t[1] + '</button>').join('') + '</div>' +
          '<div style="display:flex;gap:5px;padding:5px 8px;align-items:center;"><b data-ayah-name style="color:#14532d;font-size:13px;margin-inline-end:auto;">اضغط على آية في المصحف</b>' + btn('from', '▶ تلاوة من هنا') + btn('a-', 'أ−') + btn('a+', 'أ+') + btn('tafsir', '✕') + '</div>' +
          '<div data-tbody style="flex:1;overflow:auto;padding:0 12px 12px;line-height:2.1;color:#111;"></div></div></div>' +
      '<div style="font-size:10px;color:#64748b;text-align:center;padding:2px;">صفحات <a href="https://qurancomplex.gov.sa/" target="_blank" rel="noopener">مجمع الملك فهد</a> (<a href="https://github.com/QuranHub/quran-pages-images" target="_blank" rel="noopener">QuranHub</a>) · مواضع الآيات: <a href="https://github.com/quran-ws/quran-svg" target="_blank" rel="noopener">quran.ws</a> · التفاسير: tafsir_api و QuranEnc.com · التلاوة: everyayah.com</div>';
    if (!panel(root, 'quran', 'القرآن الكريم', box, { w: 4000, h: 4000, close: () => setTimeout(quranMini, 0) })) { quranMini(); return; }
    const $ = (s) => box.querySelector(s), paper = $('[data-paper]'), leaf = $('[data-leaf]');
    // على الشاشة الضيقة يظهر التفسير لوحة سفلية فوق الصفحة
    const openPanel = () => { const p = $('[data-panel]'); p.hidden = false; p.style.display = 'flex'; if (box.clientWidth < 640) p.style.cssText += ';position:absolute;left:6px;right:6px;bottom:4px;height:62%;z-index:4;box-shadow:0 -8px 30px rgba(0,0,0,.25);'; };
    let cur = 0, names = [], sel = null, zoom = false, size = 17;
    let picked = String(getState(K_QURAN + '_tf') || 'muyassar').split(',').filter(k => TAFASIR.some(t => t[0] === k));
    const suraName = (n) => ((names.find(x => x.n === n) || {}).name || 'سورة ' + n);
    const mark = () => {
      const it = qp.on || qp.list.length ? qp.list[qp.i] : null;
      paper.querySelectorAll('.ayahPolygon').forEach(p => {
        const su = Number(p.getAttribute('surah')), ay = Number(p.getAttribute('ayah'));
        const playing = it && !it[2] && qp.page === cur && it[0] === su && it[1] === ay, chosen = sel && sel[0] === su && sel[1] === ay;
        p.style.background = playing ? 'rgba(242,183,5,.32)' : chosen ? 'rgba(46,158,91,.2)' : 'transparent';
      });
    };
    const showTafsir = async () => {
      const body = $('[data-tbody]'), key = sel ? sel.join(':') : '';
      $('[data-ayah-name]').textContent = sel ? suraName(sel[0]) + ' · الآية ' + sel[1] : 'اضغط على آية في المصحف';
      box.querySelectorAll('[data-t]').forEach(b => { const on = picked.includes(b.dataset.t); b.setAttribute('aria-pressed', on); b.style.background = on ? '#14532d' : '#fff'; b.style.color = on ? '#fff' : '#14412c'; });
      body.textContent = ''; body.style.fontSize = size + 'px';
      if (!sel) return;
      const want = sel.slice(), slots = picked.map(k => { const d = document.createElement('section'); const h = document.createElement('h4'); h.textContent = 'تفسير ' + TAFASIR.find(t => t[0] === k)[1]; h.style.cssText = 'margin:10px 0 2px;color:#14532d;font-size:14px;border-bottom:2px solid #d9b75a;'; const p = document.createElement('div'); p.style.whiteSpace = 'pre-wrap'; p.textContent = 'جاري التحميل…'; d.append(h, p); body.appendChild(d); return [k, p]; });
      for (const [k, p] of slots) {
        try { const t = await tafsirText(k, want[0], want[1]); if (!sel || sel.join(':') !== key) return; p.textContent = t || 'لا يوجد في هذا المصدر نص مستقل لهذه الآية، فراجع الآية السابقة.'; }
        catch (e) { if (!sel || sel.join(':') !== key) return; p.textContent = 'تعذر تحميل هذا التفسير، تحقق من الإنترنت.'; }
      }
    };
    const fit = () => {
      const v = $('[data-view]'), ratio = cur <= 2 ? 843 / 1140 : 807 / 1205;
      if (!v.clientWidth || !v.clientHeight) return;
      const w = Math.floor(zoom ? Math.min(v.clientWidth - 4, 1100) : Math.min(v.clientWidth - 4, (v.clientHeight - 4) * ratio));
      leaf.style.width = w + 'px'; leaf.style.height = Math.floor(w / ratio) + 'px';
    };
    if (window.ResizeObserver) new ResizeObserver(fit).observe($('[data-view]'));
    const go = async (pg) => {
      pg = Math.max(1, Math.min(604, pg | 0 || 1));
      const from = cur; cur = pg; $('[data-page]').value = pg; setState(K_QURAN, String(pg));
      try {
        const u = await fetch(QURAN_IMG + pg + '.jpg').then(r => { if (!r.ok) throw new Error('img'); return r.blob(); }).then(dataUrl);
        if (cur !== pg) return;
        const img = document.createElement('img'); img.alt = 'صفحة ' + pg; img.src = u;
        img.style.cssText = 'display:block;width:100%!important;height:100%!important;max-width:none!important;';
        // تقليب كالمصحف المطبوع: الكعب يمين الصفحة
        if (from && from !== pg && leaf.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
          if (pg > from) {
            const r = leaf.getBoundingClientRect(), o = box.getBoundingClientRect(), ghost = leaf.cloneNode(true);
            ghost.removeAttribute('data-leaf'); ghost.style.cssText += ';position:absolute;margin:0;pointer-events:none;z-index:3;left:' + (r.left - o.left) + 'px;top:' + (r.top - o.top) + 'px;width:' + r.width + 'px;height:' + r.height + 'px;transform-origin:right center;backface-visibility:hidden;';
            box.style.position = 'relative'; box.style.perspective = '1800px'; box.appendChild(ghost);
            ghost.animate([{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(105deg)' }], { duration: 650, easing: 'ease-in' }).onfinish = () => ghost.remove();
            setTimeout(() => ghost.remove(), 900);
          } else leaf.animate([{ transform: 'rotateY(105deg)', transformOrigin: 'right center' }, { transform: 'rotateY(0deg)', transformOrigin: 'right center' }], { duration: 650, easing: 'ease-out' });
        }
        paper.textContent = ''; paper.appendChild(img);
        paper.appendChild(ayahBoxes(pg));
        fit(); mark();
      } catch (e) { if (cur === pg) paper.textContent = 'تعذر تحميل صفحة المصحف، تحقق من الإنترنت'; }
    };
    const view = () => {
      if (!box.isConnected) return;
      const it = qp.list[qp.i];
      $('[data-q="play"]').textContent = qp.on ? '❚❚ إيقاف مؤقت' : qp.list.length ? '▶ متابعة' : '▶ تلاوة الصفحة';
      $('[data-now]').textContent = it ? (it[2] ? 'البسملة' : suraName(it[0]) + ' · الآية ' + it[1]) + ' — صفحة ' + qp.page : '';
      if (qp.on && qp.page !== cur) go(qp.page); else mark();
    };
    qp.onChange = view; qp.times = 1; qp.turn = true;
    box.addEventListener('click', async (e) => {
      const ay = e.target.closest('.ayahPolygon');
      if (ay) { sel = [Number(ay.getAttribute('surah')), Number(ay.getAttribute('ayah'))]; openPanel(); mark(); return showTafsir(); }
      const t = e.target.closest('[data-t]');
      if (t) { const k = t.dataset.t; picked = picked.includes(k) ? picked.filter(x => x !== k) : picked.concat(k); if (!picked.length) picked = [k]; setState(K_QURAN + '_tf', picked.join(',')); return showTafsir(); }
      const b = e.target.closest('[data-q]'); if (!b) return; const k = b.dataset.q;
      if (k === 'prev' || k === 'next') { const to = Math.max(1, Math.min(604, cur + (k === 'next' ? 1 : -1))); if (qp.list.length) { const on = qp.on; qpStop(); go(to); if (on) qpStart(to); } else go(to); }
      else if (k === 'play') { if (qp.list.length && qp.page === cur) qpToggle(); else qpStart(cur); }
      else if (k === 'from') { if (!sel) return; await qpStart(cur); const i = qp.list.findIndex(x => !x[2] && x[0] === sel[0] && x[1] === sel[1]); if (i > 0) { qp.i = i; qpPlayItem(); } }
      else if (k === 'stop') qpStop();
      else if (k === 'turn') { qp.turn = !qp.turn; b.textContent = 'قلب تلقائي: ' + (qp.turn ? 'مفعّل' : 'متوقف'); }
      else if (k === 'zoom') { zoom = !zoom; b.textContent = zoom ? '🔍 الصفحة كاملة' : '🔍 تكبير الخط'; fit(); }
      else if (k === 'tafsir') { const p = $('[data-panel]'); if (p.hidden) { openPanel(); showTafsir(); } else { p.hidden = true; p.style.display = 'none'; } }
      else if (k === 'a-' || k === 'a+') { size = Math.max(13, Math.min(34, size + (k === 'a+' ? 2 : -2))); $('[data-tbody]').style.fontSize = size + 'px'; }
    });
    $('[data-panel]').style.display = 'none';
    $('[data-page]').addEventListener('change', (e) => { qpStop(); go(Number(e.target.value)); });
    $('[data-sura]').addEventListener('change', (e) => { const pg = Number(e.target.value); if (pg) { qpStop(); go(pg); } });
    $('[data-rec]').addEventListener('change', (e) => { qp.reciter = e.target.value; setState(K_QURAN + '_r', qp.reciter); if (qp.on) qpPlayItem(); });
    $('[data-times]').addEventListener('change', (e) => { qp.times = Number(e.target.value); qp.done = 0; });
    quranMeta().then(list => { names = list; $('[data-sura]').innerHTML = '<option value="">السور…</option>' + list.map(x => '<option value="' + x.page + '">' + x.n + '. ' + escHtml(x.name) + '</option>').join(''); }).catch(() => {});
    go(qp.list.length ? qp.page : Number(getState(K_QURAN)) || 1); quranMini(); view();
  }

  // ---------- مساعد اللغة الإنجليزية ----------
  let ocrP = null;
  function englishWindow(root, addText, say) {
    const box = document.createElement('div'); box.style.cssText = 'height:100%;display:flex;flex-direction:column;';
    const bt = 'border:1px solid #cbd5e1;background:#fff;color:#1f2937;border-radius:8px;padding:5px 10px;font-family:inherit;font-weight:700;font-size:12px;cursor:pointer;';
    const btn = (k, l) => '<button type="button" data-e="' + k + '" style="' + bt + '">' + l + '</button>';
    box.innerHTML = '<div style="padding:8px;display:flex;flex-direction:column;gap:6px;border-bottom:1px solid #e2e8f0;"><textarea data-text dir="ltr" placeholder="Paste the lesson text here — or add a photo of the book page" style="width:100%;height:80px;box-sizing:border-box;padding:8px;border:1px solid #cbd5e1;border-radius:8px;font:15px Arial;"></textarea>' +
      '<div style="display:flex;gap:5px;flex-wrap:wrap;align-items:center;">' + btn('photo', '📷 صورة من الكتاب') + btn('read', '▶ اقرأ النص') + btn('stop', '■') + '<select data-voice style="' + bt + 'max-width:150px;"></select><label style="font-size:12px;font-weight:700;">السرعة <input data-rate type="range" min="0.5" max="1.2" step="0.1" value="0.9" style="width:80px;vertical-align:middle;"></label><label style="font-size:12px;font-weight:700;"><input data-shadow type="checkbox"> وقفة ليردد الطلاب</label>' +
      btn('tr', 'ترجمة الجمل') + btn('words', 'المفردات إلى السبورة') + btn('ai', 'نسخ طلب شرح') + '</div><input data-file type="file" accept="image/*" style="display:none;"></div>' +
      '<div data-status style="padding:2px 10px;font-size:12px;color:#64748b;min-height:20px;"></div><div data-word style="display:none;margin:0 8px;padding:8px 12px;border:2px solid #0284c7;border-radius:10px;background:#f0f9ff;"></div>' +
      '<div data-out dir="ltr" style="flex:1;overflow:auto;padding:8px 14px;font:20px/2 Arial;color:#111;"></div>';
    if (!panel(root, 'english', 'مساعد اللغة الإنجليزية', box, { w: 720, h: 640 })) return;
    const $ = (s) => box.querySelector(s), out = $('[data-out]'), ta = $('[data-text]'), status = $('[data-status]'), synth = window.speechSynthesis;
    let sentences = [], run = 0, saved = [];
    const voices = () => { if (!synth) return; const list = synth.getVoices().filter(v => /^en/i.test(v.lang)); $('[data-voice]').innerHTML = list.length ? list.map(v => '<option value="' + escHtml(v.name) + '">' + escHtml(v.name.replace(/^(Microsoft|Google) /, '') + ' ' + v.lang) + '</option>').join('') : '<option value="">صوت الجهاز</option>'; };
    voices(); if (synth) synth.onvoiceschanged = voices;
    const speak = (text) => new Promise(done => {
      if (!synth) { status.textContent = 'هذا المتصفح لا يدعم القراءة الصوتية'; return done(); }
      const u = new SpeechSynthesisUtterance(text), v = synth.getVoices().find(x => x.name === $('[data-voice]').value);
      u.lang = v ? v.lang : 'en-US'; if (v) u.voice = v; u.rate = Number($('[data-rate]').value); u.onend = u.onerror = () => done(); synth.speak(u);
    });
    const stopAll = () => { run++; if (synth) synth.cancel(); out.querySelectorAll('[data-s]').forEach(x => { x.style.background = ''; }); };
    const render = () => {
      sentences = (ta.value.replace(/\s+/g, ' ').trim().match(/[^.!?]+[.!?]*["”']?/g) || []).map(x => x.trim()).filter(Boolean);
      out.innerHTML = sentences.map((s, i) => '<div data-s="' + i + '" style="border-radius:8px;padding:2px 6px;"><button type="button" data-say="' + i + '" aria-label="اقرأ الجملة" style="border:0;background:none;cursor:pointer;">🔊</button> ' +
        s.split(' ').map(w => '<span data-w="' + escHtml(w.replace(/^[^A-Za-z]+|[^A-Za-z]+$/g, '')) + '" style="cursor:pointer;">' + escHtml(w) + '</span>').join(' ') + '<div data-ar="' + i + '" dir="rtl" style="font:16px/1.9 Tahoma;color:#0369a1;"></div></div>').join('');
    };
    const readFrom = async (from, only) => {
      stopAll(); const my = run;
      for (let i = from; i < sentences.length && my === run && box.isConnected; i++) {
        const el = out.querySelector('[data-s="' + i + '"]'); el.style.background = '#fef08a'; el.scrollIntoView({ block: 'nearest' });
        const t0 = Date.now(); await speak(sentences[i]); if (my !== run) return;
        if (only) { el.style.background = ''; return; }
        if ($('[data-shadow]').checked) { status.textContent = 'دور الطلاب: رددوا الجملة'; await sleep(Math.max(1500, (Date.now() - t0) * 1.3)); status.textContent = ''; }
        el.style.background = '';
      }
    };
    const translate = async (t) => { const r = await (await fetch('https://api.mymemory.translated.net/get?langpair=en|ar&q=' + encodeURIComponent(t.slice(0, 480)))).json(); return (r.responseData || {}).translatedText || ''; };
    const lookUp = async (w) => {
      const card = $('[data-word]'); card.style.display = 'block'; card.innerHTML = '<b>' + escHtml(w) + '</b> …';
      const [ar, dict] = await Promise.all([translate(w).catch(() => ''), fetch('https://api.dictionaryapi.dev/api/v2/entries/en/' + encodeURIComponent(w.toLowerCase())).then(r => r.ok ? r.json() : null).catch(() => null)]);
      const e = dict && dict[0], m = e && e.meanings && e.meanings[0], d = m && m.definitions[0];
      if (!saved.some(x => x[0] === w.toLowerCase())) saved.push([w.toLowerCase(), ar]);
      card.innerHTML = '<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;" dir="ltr"><b style="font-size:24px;color:#dc2626;">' + escHtml(w) + '</b><span>' + escHtml((e && e.phonetic) || '') + '</span><button type="button" data-e="say-word" data-v="' + escHtml(w) + '" style="' + bt + '">🔊</button><span style="font-size:12px;color:#64748b;">' + escHtml((m && m.partOfSpeech) || '') + '</span></div>' +
        '<div style="font-weight:800;font-size:18px;">' + escHtml(ar || 'تعذرت الترجمة') + '</div>' + (d ? '<div dir="ltr" style="font-size:13.5px;">' + escHtml(d.definition) + (d.example ? '<br><i>' + escHtml(d.example) + '</i>' : '') + '</div>' : '');
    };
    const readImage = async (file) => {
      status.textContent = 'أقرأ النص من الصورة… (أول مرة تحتاج وقتًا أطول)';
      try {
        await lib(CDN + 'tesseract.js@5.1.1/dist/tesseract.min.js');
        const worker = await (ocrP || (ocrP = window.Tesseract.createWorker('eng').catch(e => { ocrP = null; throw e; })));
        const r = await worker.recognize(file);
        ta.value = r.data.text.replace(/-\n/g, '').replace(/\n+/g, ' ').trim(); render();
        status.textContent = ta.value ? 'راجع النص المقروء وصحّحه قبل عرضه على الطلاب' : 'لم أجد نصًا واضحًا في الصورة';
      } catch (e) { status.textContent = 'تعذر قراءة الصورة. جرّب صورة أوضح'; }
    };
    ta.addEventListener('input', render);
    ta.addEventListener('paste', (e) => { const it = Array.from(e.clipboardData.items || []).find(v => /^image\//.test(v.type)); if (it) { e.preventDefault(); e.stopPropagation(); readImage(it.getAsFile()); } });
    $('[data-file]').addEventListener('change', (e) => { e.stopPropagation(); if (e.target.files[0]) readImage(e.target.files[0]); e.target.value = ''; });
    box.addEventListener('change', (e) => e.stopPropagation());
    box.addEventListener('click', async (e) => {
      const w = e.target.closest('[data-w]'), s = e.target.closest('[data-say]'), b = e.target.closest('[data-e]');
      if (w && w.dataset.w) { speak(w.dataset.w); return lookUp(w.dataset.w); }
      if (s) return readFrom(Number(s.dataset.say), true);
      if (!b) return; const k = b.dataset.e;
      if (k === 'photo') $('[data-file]').click();
      else if (k === 'read') readFrom(0);
      else if (k === 'stop') stopAll();
      else if (k === 'say-word') { if (synth) synth.cancel(); speak(b.dataset.v); }
      else if (k === 'tr') { for (let i = 0; i < sentences.length && box.isConnected; i++) { const el = out.querySelector('[data-ar="' + i + '"]'); if (!el || el.textContent) continue; try { el.textContent = await translate(sentences[i]); } catch (x) { status.textContent = 'تعذرت الترجمة، تحقق من الإنترنت'; return; } } status.textContent = 'ترجمة آلية: راجعها قبل اعتمادها'; }
      else if (k === 'words') { if (!saved.length) return say('اضغط على الكلمات أولًا لتكوّن قائمة المفردات'); addText('Vocabulary\n' + saved.slice(-12).map(x => x[0] + '  =  ' + x[1]).join('\n')); say('أضيفت المفردات إلى السبورة'); }
      else if (k === 'ai') { if (!ta.value.trim()) return say('أضف النص أولًا'); try { await navigator.clipboard.writeText('You are helping an English teacher in a Saudi school. For the text below: explain it simply in Arabic, list key vocabulary, point out the main grammar, and write 5 comprehension questions with answers.\n\n' + ta.value.trim()); say('نُسخ الطلب. ألصقه في أي مساعد ذكاء اصطناعي'); } catch (x) { say('تعذر النسخ'); } }
    });
    new MutationObserver((m, o) => { if (!box.isConnected) { stopAll(); o.disconnect(); } }).observe(root, { childList: true });
  }

  // ---------- حزمة اللغة العربية وتدريبات القدرات ونافس ----------
  const AR_MALE = /hamed|naayf|shakir|majed|maged|tarik|fahed|hamdan|bassel|taim|moaz|omar|rami|saleh|jamal|abdullah|ali\b|male/i;
  const AR_FEMALE = /zariyah|hoda|salma|laila|amira|mariam|fatima|sana|amal|amany|noura|rana|iman|layla|mouna|aysha|female|google/i;
  const voiceSex = () => getState('td_v5_voice_g') || (isGirls() ? 'f' : 'm');
  const arVoices = () => (window.speechSynthesis ? window.speechSynthesis.getVoices() : []).filter(v => /^ar/i.test(v.lang));
  const sexOf = (v) => /female/i.test(v.name) ? 'f' : AR_MALE.test(v.name) ? 'm' : AR_FEMALE.test(v.name) ? 'f' : '';
  const arBt = 'border:1px solid #cbd5e1;background:#fff;color:#1f2937;border-radius:8px;padding:6px 11px;font-family:inherit;font-weight:700;font-size:12.5px;cursor:pointer;';
  const arBtn = (k, l) => '<button type="button" data-a="' + k + '" style="' + arBt + '">' + l + '</button>';
  // شريط اختيار القارئ: يبدأ بصوت يناسب حساب المعلم أو المعلمة ويمكن تغييره
  const voiceBar = () => '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;font-size:12.5px;"><select data-sex style="' + arBt + '"><option value="m">صوت رجل</option><option value="f">صوت امرأة</option></select><select data-voice style="' + arBt + 'max-width:190px;"></select><label>السرعة <input data-rate type="range" min="0.6" max="1.2" step="0.05" value="0.9" style="width:90px;vertical-align:middle;"></label><span data-vnote style="color:#b45309;"></span></div>';
  function voiceSetup(box) {
    const $ = (s) => box.querySelector(s);
    const fill = () => {
      const sex = voiceSex(), all = arVoices(), match = all.filter(v => sexOf(v) === sex), list = match.concat(all.filter(v => sexOf(v) !== sex));
      $('[data-sex]').value = sex;
      $('[data-voice]').innerHTML = list.length ? list.map(v => '<option value="' + escHtml(v.name) + '">' + escHtml(v.name.replace(/^(Microsoft|Google) /, '').split(' - ')[0]) + '</option>').join('') : '<option value="">صوت المتصفح</option>';
      $('[data-vnote]').textContent = !all.length ? 'لا يوجد صوت عربي في هذا الجهاز، جرّب متصفح Edge' : !match.length ? 'لا يوجد ' + (sex === 'f' ? 'صوت امرأة' : 'صوت رجل') + ' عربي في هذا الجهاز' : '';
    };
    fill(); if (window.speechSynthesis) window.speechSynthesis.onvoiceschanged = () => { if (box.isConnected) fill(); };
    $('[data-sex]').addEventListener('change', (e) => { setState('td_v5_voice_g', e.target.value); fill(); });
    return (text) => new Promise(done => {
      const synth = window.speechSynthesis; if (!synth) return done();
      const u = new SpeechSynthesisUtterance(text), v = synth.getVoices().find(x => x.name === $('[data-voice]').value);
      u.lang = v ? v.lang : 'ar-SA'; if (v) u.voice = v; u.rate = Number($('[data-rate]').value); u.onend = u.onerror = () => done(); synth.speak(u);
    });
  }
  const hush = () => { if (window.speechSynthesis) window.speechSynthesis.cancel(); };
  const arSentences = (t) => (String(t).replace(/\s+/g, ' ').trim().match(/[^.!؟?؛\n]+[.!؟?؛]*/g) || []).map(x => x.trim()).filter(Boolean);
  // أخطاء إملائية شائعة مقطوع بها فقط؛ ما يحتمل وجهين لا يُقترح
  const AR_FIX = [['انشاء الله', 'إن شاء الله'], ['ان شاء الله', 'إن شاء الله'], ['أن شاء الله', 'إن شاء الله'], ['لاكن', 'لكن'], ['لاكنه', 'لكنه'], ['هاذا', 'هذا'], ['هاذه', 'هذه'], ['ذالك', 'ذلك'], ['كذالك', 'كذلك'], ['لذالك', 'لذلك'], ['هاؤلاء', 'هؤلاء'], ['اللذي', 'الذي'], ['اللتي', 'التي'], ['اللذين', 'الذين'], ['أنتي', 'أنتِ'], ['الى', 'إلى'], ['اذا', 'إذا'], ['الان', 'الآن'], ['مسؤل', 'مسؤول'], ['شيئ', 'شيء'], ['قرأة', 'قراءة'], ['الرحمان', 'الرحمن'], ['طه مربوطه', 'تاء مربوطة']];
  const arWordRe = (w) => new RegExp('(^|[^ء-ْ])' + w + '(?![ء-ْ])', 'g');
  const IRAB = ['مبتدأ', 'خبر', 'فاعل', 'نائب فاعل', 'مفعول به', 'مفعول مطلق', 'مفعول لأجله', 'ظرف زمان', 'ظرف مكان', 'حال', 'تمييز', 'نعت', 'معطوف', 'مضاف إليه', 'اسم مجرور', 'حرف جر', 'حرف عطف', 'فعل ماض', 'فعل مضارع', 'فعل أمر', 'اسم كان', 'خبر كان', 'اسم إن', 'خبر إن', 'أداة نصب', 'أداة جزم', 'منادى'];
  const IRAB_SIGN = ['—', 'مرفوع وعلامة رفعه الضمة', 'مرفوع وعلامة رفعه الواو', 'مرفوع وعلامة رفعه الألف', 'منصوب وعلامة نصبه الفتحة', 'منصوب وعلامة نصبه الياء', 'منصوب وعلامة نصبه الكسرة', 'مجرور وعلامة جره الكسرة', 'مجرور وعلامة جره الياء', 'مجزوم وعلامة جزمه السكون', 'مبني على الفتح', 'مبني على الضم', 'مبني على الكسر', 'مبني على السكون', 'لا محل له من الإعراب'];
  const KHATT = [
    ['naskh', 'النسخ', 'Noto Naskh Arabic', 'خط الكتب والمصاحف المطبوعة، حروفه واضحة على سطر مستقيم.'],
    ['ruqaa', 'الرقعة', 'Aref Ruqaa', 'خط الكتابة اليومية السريعة، حروفه قصيرة مطموسة وأغلبها فوق السطر.'],
    ['kufi', 'الكوفي', 'Reem Kufi', 'من أقدم الخطوط، زواياه هندسية ويُستعمل في العناوين والزخرفة.'],
    ['thuluth', 'الثلث', 'DecoType Thuluth', 'خط جليل كثير التشكيل والتداخل، يُزيَّن به العناوين والمساجد.'],
    ['uthmani', 'الرسم العثماني', 'Amiri Quran', 'رسم المصحف الشريف. نص الآيات برسمه العثماني تجده في قسم القرآن الكريم.']
  ];
  const hasLocalFont = (name) => { const g = document.createElement('canvas').getContext('2d'), t = 'اللغة العربية الجميلة'; return ['serif', 'monospace'].some(b => { g.font = '40px ' + b; const a = g.measureText(t).width; g.font = '40px "' + name + '",' + b; return g.measureText(t).width !== a; }); };
  let ocrAr = null;
  async function ocrArabic(src) {
    await lib(CDN + 'tesseract.js@5.1.1/dist/tesseract.min.js');
    const worker = await (ocrAr || (ocrAr = window.Tesseract.createWorker('ara').catch(e => { ocrAr = null; throw e; })));
    return (await worker.recognize(src)).data.text.replace(/\n{2,}/g, '\n').trim();
  }
  async function pdfPageText(file, num, asImage) {
    await lib(CDN + 'pdfjs-dist@3.11.174/build/pdf.min.js');
    await lib(CDN + 'pdfjs-dist@3.11.174/build/pdf.worker.min.js');
    const doc = await window.pdfjsLib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), cMapUrl: CDN + 'pdfjs-dist@3.11.174/cmaps/', cMapPacked: true }).promise;
    const n = Math.max(1, Math.min(doc.numPages, num)), pg = await doc.getPage(n);
    if (!asImage) {
      const tc = await pg.getTextContent(), text = tc.items.map(i => i.str + (i.hasEOL ? '\n' : ' ')).join('').normalize('NFKC').replace(/[ \t]+/g, ' ').trim();
      if (text.length > 20) return { text, n, total: doc.numPages };
    }
    const vp = pg.getViewport({ scale: 2 }), cv = document.createElement('canvas'); cv.width = vp.width; cv.height = vp.height;
    await pg.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
    return { text: await ocrArabic(cv), n, total: doc.numPages };
  }
  function arabicWindow(root, addText, addImage, say) {
    const box = document.createElement('div'); box.style.cssText = 'height:100%;display:flex;flex-direction:column;';
    const tabs = [['read', '🔊 القراءة'], ['spell', '✅ الإملاء'], ['irab', '🧩 الإعراب'], ['khatt', '🖋 الخط العربي']];
    const pane = (id, html) => '<div data-pane="' + id + '" style="display:none;flex-direction:column;gap:8px;">' + html + '</div>';
    box.innerHTML = '<div style="display:flex;gap:6px;padding:8px;border-bottom:1px solid #e2e8f0;flex-wrap:wrap;">' + tabs.map(t => arBtn('tab-' + t[0], t[1])).join('') + '</div>' +
      '<div style="padding:8px;display:flex;flex-direction:column;gap:8px;overflow:auto;flex:1;">' +
      '<textarea data-text dir="rtl" lang="ar" spellcheck="true" placeholder="اكتب النص أو الصقه هنا، أو الصق صورة، أو استورده من ملف" style="width:100%;box-sizing:border-box;min-height:96px;border:1px solid #cbd5e1;border-radius:10px;padding:8px 10px;font:19px/1.9 \'Noto Naskh Arabic\',Tahoma,serif;"></textarea>' +
      pane('read', '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">' + arBtn('file', '📄 استيراد نص') + arBtn('img', '📷 استيراد صورة') + arBtn('pdf', '📕 صفحة من PDF') + '<label style="font-size:12px;">رقم الصفحة <input data-num type="number" min="1" value="1" style="width:56px;"></label><label style="font-size:12px;"><input type="checkbox" data-asimg checked> اقرأ الصفحة كصورة (أدق للعربية)</label></div>' +
        voiceBar() + '<div style="display:flex;gap:6px;flex-wrap:wrap;">' + arBtn('read', '▶ اقرأ النص') + arBtn('stop', '■ إيقاف') + arBtn('board', 'إرسال إلى السبورة') + '</div><div data-out style="font:21px/2.1 \'Noto Naskh Arabic\',Tahoma,serif;"></div>') +
      pane('spell', '<div style="font-size:12.5px;color:#475569;">يضع المتصفح خطًا أحمر تحت الكلمات غير المعروفة (زر الفأرة الأيمن للاقتراحات إن كان المدقق العربي مفعّلًا). والزر يفحص قائمة من الأخطاء الشائعة فقط.</div><div>' + arBtn('check', 'افحص الأخطاء الشائعة') + '</div><div data-fixes></div>') +
      pane('irab', '<div style="font-size:12.5px;color:#475569;">اضغط الكلمة ثم اختر موقعها وعلامتها. الإعراب باختيارك أنت أو طلابك، وليس إعرابًا آليًا.</div><div>' + arBtn('words', 'قطّع الجملة إلى كلمات') + '</div><div data-words style="display:flex;gap:6px;flex-wrap:wrap;font:22px \'Noto Naskh Arabic\',serif;"></div>' +
        '<div style="display:flex;gap:6px;flex-wrap:wrap;"><select data-role style="' + arBt + '">' + IRAB.map(x => '<option>' + x + '</option>').join('') + '</select><select data-sign style="' + arBt + '">' + IRAB_SIGN.map(x => '<option>' + x + '</option>').join('') + '</select>' + arBtn('set', 'أضف الإعراب') + '</div><div data-irab style="font:18px/2 \'Noto Naskh Arabic\',serif;"></div><div>' + arBtn('irab-board', 'إرسال الإعراب إلى السبورة') + ' ' + arBtn('ai', 'نسخ طلب إعراب للمساعد الذكي') + '</div>') +
      pane('khatt', '<div style="display:flex;gap:6px;flex-wrap:wrap;">' + KHATT.map(k => arBtn('k-' + k[0], k[1])).join('') + '</div><div data-kinfo style="font-size:13px;color:#475569;"></div><div data-sample style="font-size:44px;line-height:2.2;text-align:center;border:1px dashed #94a3b8;border-radius:12px;padding:8px;min-height:100px;"></div><div>' + arBtn('trace', 'تدريب على السبورة (اكتب فوق الخط الباهت)') + '</div>') +
      '<div data-status style="font-size:12.5px;color:#0369a1;min-height:18px;"></div></div><input data-ftxt type="file" accept=".txt,text/plain" style="display:none;"><input data-fimg type="file" accept="image/*" style="display:none;"><input data-fpdf type="file" accept="application/pdf" style="display:none;">';
    if (!panel(root, 'arabic', 'اللغة العربية', box, { w: 760, h: 640 })) return;
    const $ = (s) => box.querySelector(s), ta = $('[data-text]'), status = $('[data-status]'), out = $('[data-out]'), speak = voiceSetup(box);
    let run = 0, style = KHATT[0], word = -1, words = [], irab = {};
    const stop = () => { run++; hush(); };
    const render = () => { out.innerHTML = arSentences(ta.value).map((s, i) => '<div data-s="' + i + '" style="border-radius:8px;padding:0 6px;cursor:pointer;">' + escHtml(s) + '</div>').join(''); };
    const show = (id) => { box.querySelectorAll('[data-pane]').forEach(p => { p.style.display = p.dataset.pane === id ? 'flex' : 'none'; }); box.querySelectorAll('[data-a^="tab-"]').forEach(b => { const on = b.dataset.a === 'tab-' + id; b.style.background = on ? '#0369a1' : '#fff'; b.style.color = on ? '#fff' : '#1f2937'; }); if (id === 'khatt') khatt(style[0]); };
    const read = async (from, only) => {
      stop(); const my = run, list = arSentences(ta.value);
      if (!list.length) { status.textContent = 'أضف النص أولًا'; return; }
      for (let i = from; i < list.length && my === run && box.isConnected; i++) {
        const el = out.querySelector('[data-s="' + i + '"]'); if (el) { el.style.background = '#fef08a'; el.scrollIntoView({ block: 'nearest' }); }
        await speak(list[i]); if (el) el.style.background = ''; if (only) return;
      }
    };
    const family = () => "'" + style[2] + "','Noto Naskh Arabic',serif";
    const sampleText = () => ta.value.trim().split('\n')[0].slice(0, 60) || (style[0] === 'uthmani' ? 'بِسۡمِ ٱللَّهِ ٱلرَّحۡمَٰنِ ٱلرَّحِيمِ' : 'اللغة العربية لغة القرآن');
    const khatt = async (id) => {
      style = KHATT.find(k => k[0] === id) || KHATT[0];
      box.querySelectorAll('[data-a^="k-"]').forEach(b => { b.style.borderColor = b.dataset.a === 'k-' + style[0] ? '#0369a1' : '#cbd5e1'; });
      $('[data-kinfo]').textContent = style[3];
      if (style[0] !== 'thuluth') await loadFont(document, style[2]).catch(() => { status.textContent = 'تعذّر تحميل الخط، تأكد من الاتصال'; });
      else if (!hasLocalFont(style[2])) $('[data-kinfo]').textContent = style[3] + ' تنبيه: خط الثلث غير مثبت في هذا الجهاز، فالمعروض خط نسخ بديل.';
      const s = $('[data-sample]'); s.style.fontFamily = family(); s.textContent = sampleText();
    };
    const trace = async () => {
      await khatt(style[0]);
      const cv = document.createElement('canvas'), g = cv.getContext('2d'), t = sampleText(); cv.width = 1400; cv.height = 640;
      let size = 130; g.font = size + 'px ' + family(); while (size > 40 && g.measureText(t).width > 1320) { size -= 6; g.font = size + 'px ' + family(); }
      g.direction = 'rtl'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
      [200, 480].forEach(y => { g.strokeStyle = '#94a3b8'; g.beginPath(); g.moveTo(20, y); g.lineTo(1380, y); g.stroke(); });
      g.fillStyle = '#111827'; g.fillText(t, 700, 200); g.fillStyle = 'rgba(17,24,39,.2)'; g.fillText(t, 700, 480);
      addImage(cv.toDataURL('image/png'), 700, 320); say('أضيف نموذج الخط إلى السبورة، اكتب فوق الباهت');
    };
    const setText = (t) => { ta.value = t; render(); };
    const fromImage = async (file) => { status.textContent = 'أقرأ النص من الصورة… (أول مرة تحتاج وقتًا أطول)'; try { setText(await ocrArabic(file)); status.textContent = ta.value ? 'راجع النص وصحّحه قبل عرضه على الطلاب' : 'لم أجد نصًا واضحًا'; } catch (e) { status.textContent = 'تعذّرت قراءة الصورة على هذا الجهاز. انسخ النص والصقه هنا'; } };
    const paintIrab = () => { $('[data-irab]').innerHTML = Object.keys(irab).sort((a, b) => a - b).map(i => '<div><b style="color:#dc2626;">' + escHtml(words[i]) + '</b>: ' + escHtml(irab[i]) + '</div>').join(''); };
    ta.addEventListener('input', () => { stop(); render(); });
    ta.addEventListener('paste', (e) => { const it = Array.from(e.clipboardData.items || []).find(v => /^image\//.test(v.type)); if (it) { e.preventDefault(); e.stopPropagation(); fromImage(it.getAsFile()); } });
    box.addEventListener('change', async (e) => {
      e.stopPropagation(); const f = e.target.files && e.target.files[0]; if (!f) return;
      if (e.target.matches('[data-ftxt]')) setText(await f.text());
      else if (e.target.matches('[data-fimg]')) await fromImage(f);
      else { status.textContent = 'أقرأ صفحة PDF…'; try { const r = await pdfPageText(f, Number($('[data-num]').value) || 1, $('[data-asimg]').checked); setText(r.text); status.textContent = 'الصفحة ' + r.n + ' من ' + r.total + (r.text ? '. راجع النص قبل القراءة' : ': لم أجد نصًا'); } catch (x) { status.textContent = 'تعذّرت قراءة الملف. انسخ النص منه والصقه هنا'; } }
      e.target.value = '';
    });
    box.addEventListener('click', async (e) => {
      const s = e.target.closest('[data-s]'); if (s) return read(Number(s.dataset.s), true);
      const w = e.target.closest('[data-wi]');
      if (w) { word = Number(w.dataset.wi); box.querySelectorAll('[data-wi]').forEach(b => { b.style.background = b === w ? '#fef08a' : '#fff'; }); return; }
      const fx = e.target.closest('[data-fix]');
      if (fx) { const p = AR_FIX[Number(fx.dataset.fix)]; setText(ta.value.replace(arWordRe(p[0]), '$1' + p[1])); return fx.closest('div').remove(); }
      const b = e.target.closest('[data-a]'); if (!b) return; const k = b.dataset.a;
      if (k.startsWith('tab-')) show(k.slice(4));
      else if (k.startsWith('k-')) khatt(k.slice(2));
      else if (k === 'trace') trace();
      else if (k === 'file') $('[data-ftxt]').click();
      else if (k === 'img') $('[data-fimg]').click();
      else if (k === 'pdf') $('[data-fpdf]').click();
      else if (k === 'read') read(0);
      else if (k === 'stop') stop();
      else if (k === 'board') { if (!ta.value.trim()) return say('أضف النص أولًا'); addText(ta.value.trim()); say('أضيف النص إلى السبورة'); }
      else if (k === 'check') {
        const found = AR_FIX.map((p, i) => [i, p, (ta.value.match(arWordRe(p[0])) || []).length]).filter(x => x[2]);
        $('[data-fixes]').innerHTML = found.length ? found.map(x => '<div style="display:flex;gap:8px;align-items:center;padding:3px 0;"><span style="color:#dc2626;font-weight:800;">' + escHtml(x[1][0]) + '</span>←<span style="color:#15803d;font-weight:800;">' + escHtml(x[1][1]) + '</span><button type="button" data-fix="' + x[0] + '" style="' + arBt + '">صحّح</button></div>').join('') : '<b>لم أجد خطأً من القائمة الشائعة. هذا لا يعني خلو النص من الأخطاء.</b>';
      }
      else if (k === 'words') { words = ta.value.trim().split(/\s+/).filter(Boolean).slice(0, 40); irab = {}; word = -1; paintIrab(); $('[data-words]').innerHTML = words.map((x, i) => '<button type="button" data-wi="' + i + '" style="' + arBt + 'font:inherit;">' + escHtml(x) + '</button>').join(''); }
      else if (k === 'set') { if (word < 0) return say('اضغط على الكلمة أولًا'); const sg = $('[data-sign]').value; irab[word] = $('[data-role]').value + (sg === '—' ? '' : '، ' + sg); paintIrab(); }
      else if (k === 'irab-board') { const t = Object.keys(irab).sort((a, b) => a - b).map(i => words[i] + ': ' + irab[i]).join('\n'); if (!t) return say('أضف إعراب كلمة أولًا'); addText(t); say('أضيف الإعراب إلى السبورة'); }
      else if (k === 'ai') { if (!ta.value.trim()) return say('أضف الجملة أولًا'); try { await navigator.clipboard.writeText('أعرب الجملة الآتية إعرابًا تامًا، كلمة كلمة، بأسلوب يناسب طلاب المدرسة، ونبّه على ما يحتمل أكثر من وجه:\n' + ta.value.trim()); say('نُسخ الطلب، الصقه في مساعدك الذكي وراجع الإجابة'); } catch (x) { say('تعذّر النسخ'); } }
    });
    show('read');
    new MutationObserver((m, o) => { if (!box.isConnected) { stop(); o.disconnect(); } }).observe(root, { childList: true });
  }

  // مسائل تدريبية مؤلَّفة في الأداة بأرقام تتغير؛ ليست أسئلة رسمية من اختبارات سابقة
  const drRnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const drGcd = (a, b) => b ? drGcd(b, a % b) : a;
  const drFrac = (n, d) => { const g = drGcd(n, d); return d / g === 1 ? String(n / g) : (n / g) + '/' + (d / g); };
  const drQ = (q, right, wrong, steps) => {
    const set = [String(right)];
    wrong.map(String).forEach(w => { if (set.length < 4 && !set.includes(w)) set.push(w); });
    for (let i = 1; set.length < 4; i++) { const w = String(Number(right) + i); if (!isNaN(w) && !set.includes(w)) set.push(w); else if (isNaN(w) && !set.includes(i + '/' + (i + 11))) set.push(i + '/' + (i + 11)); }
    const options = set.map(v => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map(v => v[1]);
    return { q, options, a: options.indexOf(String(right)), steps };
  };
  const DRILLS = {
    qudrat: ['القدرات (كمي)', [
      () => { const p = drRnd(1, 9) * 5, n = drRnd(2, 20) * 20, r = n * p / 100; return drQ('كم يساوي ' + p + '% من ' + n + '؟', r, [r + p, r * 2, n - r], ['10% من العدد = ' + n / 10, p + '% = ' + n + ' × ' + p + ' ÷ 100', 'الناتج = ' + r]); },
      () => { const v = drRnd(5, 12) * 10, t = drRnd(2, 6), d = v * t; return drQ('سيارة تقطع ' + d + ' كيلومترًا في ' + t + ' ساعات بسرعة ثابتة. ما سرعتها بالكيلومتر في الساعة؟', v, [v + 10, v - 10, d - t], ['السرعة = المسافة ÷ الزمن', d + ' ÷ ' + t + ' = ' + v]); },
      () => { const m = drRnd(20, 80), k = drRnd(2, 8), a = m - k, c = m + k; return drQ('متوسط ثلاثة أعداد ' + m + '، وعددان منها ' + a + ' و' + c + '. ما العدد الثالث؟', m, [m + k, m - k, 3 * m], ['مجموع الأعداد = المتوسط × 3 = ' + 3 * m, 'الثالث = ' + 3 * m + ' − ' + a + ' − ' + c + ' = ' + m]); },
      () => { const s = drRnd(2, 12), d = drRnd(3, 9), t = [0, 1, 2, 3].map(i => s + i * d), r = s + 4 * d; return drQ('ما العدد التالي: ' + t.join('، ') + '، …؟', r, [r + d, r - 1, r + 1], ['الفرق بين كل حدين متتاليين = ' + d, t[3] + ' + ' + d + ' = ' + r]); },
      () => { const x = drRnd(3, 15), k = drRnd(2, 6), c = drRnd(1, 20); return drQ('إذا كان ' + k + 'س + ' + c + ' = ' + (k * x + c) + ' فما قيمة س؟', x, [x + 1, x - 1, x + k], ['نطرح ' + c + ' من الطرفين: ' + k + 'س = ' + k * x, 'نقسم على ' + k + ': س = ' + x]); }
    ]],
    g3: ['نافس — الثالث الابتدائي', [
      () => { const a = drRnd(125, 480), b = drRnd(110, 490), r = a + b; return drQ('ما ناتج ' + a + ' + ' + b + '؟', r, [r + 10, r - 10, r + 100], ['نجمع الآحاد ثم العشرات ثم المئات مع إعادة التجميع', 'الناتج = ' + r]); },
      () => { const a = drRnd(3, 9), b = drRnd(3, 9), r = a * b; return drQ('في الصف ' + a + ' مجموعات، في كل مجموعة ' + b + ' أقلام. كم قلمًا؟', r, [a + b, r + a, r - b], ['عدد الأقلام = عدد المجموعات × ما في كل مجموعة', a + ' × ' + b + ' = ' + r]); },
      () => { const l = drRnd(5, 12), w = drRnd(2, 4), r = 2 * (l + w); return drQ('مستطيل طوله ' + l + ' سم وعرضه ' + w + ' سم. ما محيطه بالسنتمتر؟', r, [l + w, l * w, r + 2], ['المحيط = مجموع أطوال الأضلاع الأربعة', l + ' + ' + w + ' + ' + l + ' + ' + w + ' = ' + r]); }
    ]],
    g6: ['نافس — السادس الابتدائي', [
      () => { const d = [6, 8, 10, 12][drRnd(0, 3)], a = drRnd(1, d - 2), b = drRnd(1, d - 1 - a); return drQ('ما ناتج ' + a + '/' + d + ' + ' + b + '/' + d + ' في أبسط صورة؟', drFrac(a + b, d), [(a + b) + '/' + (2 * d), drFrac(a + b + 1, d), drFrac(a * b, d)], ['المقامان متساويان فنجمع البسطين: ' + (a + b) + '/' + d, 'أبسط صورة: ' + drFrac(a + b, d)]); },
      () => { const v = [drRnd(10, 30), drRnd(10, 30), drRnd(10, 30), 0]; const m = Math.ceil((v[0] + v[1] + v[2]) / 4) + drRnd(1, 6); v[3] = 4 * m - v[0] - v[1] - v[2]; return drQ('ما المتوسط الحسابي للأعداد: ' + v.join('، ') + '؟', m, [m + 1, m - 1, m + 4], ['مجموع الأعداد = ' + 4 * m, 'المتوسط = ' + 4 * m + ' ÷ 4 = ' + m]); },
      () => { const b = drRnd(4, 14) * 2, h = drRnd(3, 9), r = b * h / 2; return drQ('مثلث قاعدته ' + b + ' سم وارتفاعه ' + h + ' سم. ما مساحته بالسنتمتر المربع؟', r, [b * h, b + h, r + h], ['مساحة المثلث = القاعدة × الارتفاع ÷ 2', b + ' × ' + h + ' ÷ 2 = ' + r]); }
    ]],
    m3: ['نافس — الثالث المتوسط', [
      () => { const k = [[3, 4, 5], [6, 8, 10], [5, 12, 13], [8, 15, 17], [9, 12, 15]][drRnd(0, 4)]; return drQ('مثلث قائم ضلعا القائمة فيه ' + k[0] + ' و' + k[1] + '. ما طول الوتر؟', k[2], [k[0] + k[1], k[2] + 1, k[2] - 1], ['الوتر² = ' + k[0] + '² + ' + k[1] + '² = ' + k[2] * k[2], 'الوتر = ' + k[2]]); },
      () => { const m = drRnd(2, 6), x = drRnd(0, 4), y = drRnd(1, 9), dx = drRnd(1, 4); return drQ('ما ميل المستقيم المار بالنقطتين (' + x + '، ' + y + ') و(' + (x + dx) + '، ' + (y + m * dx) + ')؟', m, [m + 1, m * dx + 1, -m], ['الميل = فرق الصادات ÷ فرق السينات', (m * dx) + ' ÷ ' + dx + ' = ' + m]); },
      () => { const r = drRnd(2, 6), b = drRnd(2, 6), t = r + b; return drQ('صندوق فيه ' + r + ' كرات حمراء و' + b + ' زرقاء. ما احتمال سحب كرة حمراء؟', drFrac(r, t), [drFrac(r, b), drFrac(b, t), '1/' + t], ['الاحتمال = عدد الحمراء ÷ العدد الكلي', r + ' من ' + t + ' = ' + drFrac(r, t)]); },
      () => { const x = drRnd(2, 9), a = drRnd(3, 7), c = drRnd(1, a - 1), d = drRnd(1, 12), e = (a - c) * x + d; return drQ('حل المعادلة: ' + a + 'س + ' + d + ' = ' + c + 'س + ' + e, x, [x + 1, x - 1, x + 2], ['ننقل حدود س إلى طرف والأعداد إلى الآخر: ' + (a - c === 1 ? '' : a - c) + 'س = ' + e + ' − ' + d + ' = ' + (e - d), 'س = ' + x]); }
    ]]
  };
  const sayMath = (t) => String(t).replace(/(\d+)\/(\d+)/g, '$1 على $2').replace(/×/g, ' في ').replace(/÷/g, ' على ').replace(/\s\+\s/g, ' زائد ').replace(/\s−\s|−/g, ' ناقص ').replace(/=/g, ' يساوي ').replace(/%/g, ' بالمئة ').replace(/²/g, ' تربيع ').replace(/(\d)س/g, '$1 سين').replace(/(^|\s)س(?=\s|$|:)/g, '$1سين');
  // أسئلة المعلم الملصقة: السؤال | الصحيح | خطأ | خطأ | خطأ | الشرح
  const parseOwn = (t) => String(t).split('\n').map(l => l.split('|').map(x => x.trim())).filter(p => p.length >= 3 && p[0] && p[1]).map(p => {
    const set = [p[1]].concat(p.slice(2, 5).filter(Boolean)), options = set.map(v => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map(v => v[1]);
    return { q: p[0], options, a: options.indexOf(p[1]), steps: p[5] ? [p[5]] : [] };
  });
  function drillWindow(root, addText, say) {
    const id = 'drill', keys = ['qudrat', 'g3', 'g6', 'm3'];
    const box = document.createElement('div'); box.style.cssText = 'height:100%;display:flex;flex-direction:column;';
    box.innerHTML = '<div style="padding:8px;display:flex;flex-direction:column;gap:6px;border-bottom:1px solid #e2e8f0;"><div style="display:flex;gap:6px;flex-wrap:wrap;">' + keys.map(k => arBtn('g-' + k, DRILLS[k][0])).join('') + arBtn('own', 'أسئلتي') + '</div>' + voiceBar() + '<div style="font-size:11.5px;color:#64748b;">مسائل تدريبية من تأليف الأداة بأرقام متجددة، وليست أسئلة رسمية من اختبارات سابقة.</div></div>' +
      '<div style="flex:1;overflow:auto;padding:10px 14px;"><div data-ownbox style="display:none;"><textarea data-own dir="rtl" placeholder="سؤال في كل سطر:  السؤال | الإجابة الصحيحة | خطأ | خطأ | خطأ | الشرح" style="width:100%;box-sizing:border-box;height:90px;"></textarea>' + arBtn('load', 'اعرض أسئلتي') + '</div><div data-q></div></div>';
    if (!panel(root, id, 'القدرات ونافس', box, { w: 700, h: 620 })) return;
    const $ = (s) => box.querySelector(s), speak = voiceSetup(box), view = $('[data-q]');
    let key = keys[0], cur = null, mine = [], at = 0, turn = 0, run = 0;
    const draw = () => {
      run++; hush();
      if (!cur) { view.innerHTML = '<p>ألصق أسئلتك ثم اضغط «اعرض أسئلتي».</p>'; return; }
      view.innerHTML = '<div style="font-size:21px;font-weight:800;line-height:1.9;">' + escHtml(cur.q) + '</div><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:10px 0;">' + cur.options.map((o, i) => '<button type="button" data-o="' + i + '" style="' + arBt + 'font-size:19px;padding:10px;"><bdi>' + escHtml(o) + '</bdi></button>').join('') + '</div><div data-res style="font-weight:800;min-height:24px;"></div><div data-steps style="display:none;background:#f0f9ff;border:1px solid #bae6fd;border-radius:10px;padding:8px 14px;font-size:17px;line-height:2;">' + (cur.steps.length ? cur.steps.map(s => '<div>' + escHtml(s) + '</div>').join('') : 'لا يوجد شرح لهذا السؤال') + '</div><div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px;">' + arBtn('hear', '🔊 اقرأ السؤال') + arBtn('explain', '💡 الشرح') + arBtn('hear-ex', '🔊 اقرأ الشرح') + arBtn('board', 'إلى السبورة') + arBtn('next', 'سؤال آخر ←') + '</div>';
    };
    const next = () => { if (key === 'own') { cur = mine.length ? mine[at++ % mine.length] : null; } else { const list = DRILLS[key][1]; cur = list[turn++ % list.length](); } draw(); };
    const pick = (k) => { key = k; turn = 0; $('[data-ownbox]').style.display = k === 'own' ? 'block' : 'none'; box.querySelectorAll('[data-a^="g-"],[data-a="own"]').forEach(b => { const on = b.dataset.a === (k === 'own' ? 'own' : 'g-' + k); b.style.background = on ? '#0369a1' : '#fff'; b.style.color = on ? '#fff' : '#1f2937'; }); next(); };
    const readAll = async (list) => { run++; hush(); const my = run; for (const t of list) { if (my !== run || !box.isConnected) return; await speak(sayMath(t)); } };
    box.addEventListener('change', (e) => e.stopPropagation());
    box.addEventListener('click', (e) => {
      const o = e.target.closest('[data-o]');
      if (o && cur) { const ok = Number(o.dataset.o) === cur.a; o.style.background = ok ? '#dcfce7' : '#fee2e2'; const r = view.querySelector('[data-res]'); r.textContent = ok ? 'إجابة صحيحة، أحسنت' : 'حاول مرة أخرى'; r.style.color = ok ? '#15803d' : '#b42318'; return; }
      const b = e.target.closest('[data-a]'); if (!b) return; const k = b.dataset.a;
      if (k.startsWith('g-')) pick(k.slice(2));
      else if (k === 'own') pick('own');
      else if (k === 'load') { mine = parseOwn($('[data-own]').value); at = 0; if (!mine.length) return say('اكتب السؤال ثم | ثم الإجابة الصحيحة ثم | ثم خطأ'); next(); }
      else if (!cur) return;
      else if (k === 'next') next();
      else if (k === 'explain') view.querySelector('[data-steps]').style.display = 'block';
      else if (k === 'hear') readAll([cur.q].concat(cur.options.map((x, i) => ['الأول', 'الثاني', 'الثالث', 'الرابع'][i] + '، ' + x)));
      else if (k === 'hear-ex') { view.querySelector('[data-steps]').style.display = 'block'; readAll(cur.steps); }
      else if (k === 'board') { addText(cur.q + '\n' + cur.options.map((x, i) => ['أ', 'ب', 'ج', 'د'][i] + ') ' + x).join('     ')); say('أضيف السؤال إلى السبورة'); }
    });
    pick(keys[0]);
    new MutationObserver((m, o) => { if (!box.isConnected) { run++; hush(); o.disconnect(); } }).observe(root, { childList: true });
  }

  // ---------- رسم بياني وهندسة: محرك داخلي دون مكتبات خارجية ----------
  function graphWindow(root, addImage, say) {
    const box = document.createElement('div'); box.style.cssText = 'height:100%;display:flex;flex-direction:column;';
    const bt = 'border:1px solid #cbd5e1;background:#fff;color:#1f2937;border-radius:8px;padding:5px 9px;font-family:inherit;font-weight:700;font-size:12px;cursor:pointer;';
    const tool = (k, l) => '<button type="button" data-g="' + k + '" style="' + bt + '">' + l + '</button>';
    const COLORS = ['#0284c7', '#d92d20', '#1d8354', '#7c3aed', '#d97706'];
    // [الظاهر على المفتاح، المُدرج]
    const KEYS = [['x', 'x'], ['a²', '^2'], ['aⁿ', '^'], ['√', '√('], ['|a|', 'abs('], ['7', '7'], ['8', '8'], ['9', '9'], ['÷', '÷'], ['⌫', 'back'],
      ['sin', 'sin('], ['cos', 'cos('], ['tan', 'tan('], ['(', '('], [')', ')'], ['4', '4'], ['5', '5'], ['6', '6'], ['×', '×'], ['←', 'left'],
      ['ln', 'ln('], ['log', 'log('], ['eˣ', 'e^'], ['π', 'π'], ['e', 'e'], ['1', '1'], ['2', '2'], ['3', '3'], ['−', '-'], ['→', 'right'],
      ['sin⁻¹', 'asin('], ['cos⁻¹', 'acos('], ['tan⁻¹', 'atan('], ['∛', 'cbrt('], ['!', '!'], ['0', '0'], ['.', '.'], [',', ','], ['+', '+'], ['⏎', 'enter']];
    box.innerHTML = '<div style="display:flex;gap:5px;flex-wrap:wrap;padding:6px 8px;border-bottom:1px solid #e2e8f0;">' +
      tool('move', '✋ تحريك') + tool('point', '• نقطة') + tool('segment', 'قطعة') + tool('line', 'مستقيم') + tool('circle', '◯ دائرة') + tool('polygon', 'مضلع') + tool('undo', '↶ تراجع') + tool('clear', 'مسح') + tool('zin', '＋') + tool('zout', '−') + tool('home', '⌂') + tool('keys', '⌨ لوحة المفاتيح') + tool('send', 'أضف إلى السبورة') + '</div>' +
      '<div data-rows style="padding:4px 8px 0;max-height:96px;overflow:auto;flex:none;"></div>' +
      '<div style="display:flex;gap:8px;align-items:center;padding:0 8px 4px;flex:none;">' + tool('add', '＋ دالة') + '<span data-hint style="font-size:11.5px;color:#64748b;"></span></div>' +
      '<div data-wrap style="flex:1;min-height:150px;position:relative;overflow:hidden;"><canvas data-cv style="position:absolute;left:0;top:0;touch-action:none;background:#fff;"></canvas></div>' +
      '<div data-keys dir="ltr" style="display:grid;grid-template-columns:repeat(10,1fr);gap:4px;padding:6px;background:#f1f5f9;border-top:1px solid #e2e8f0;flex:none;">' +
      KEYS.map(k => '<button type="button" data-k="' + k[1] + '" style="' + bt + 'padding:5px 0;font-size:13px;' + (k[1] === 'enter' ? 'background:#0284c7;border-color:#0284c7;color:#fff;' : /^\d$/.test(k[1]) ? 'background:#e2e8f0;' : '') + '">' + k[0] + '</button>').join('') + '</div>';
    if (!panel(root, 'graph', 'رسم بياني وهندسة', box, { w: 800, h: 660 })) return;
    const $ = (q) => box.querySelector(q), cv = $('[data-cv]'), wrap = $('[data-wrap]'), rows = $('[data-rows]'), hint = $('[data-hint]'), g = cv.getContext('2d');
    const HINTS = { move: 'اسحب المستوى أو اسحب نقطة، والعجلة للتكبير', point: 'اضغط لوضع نقطة', segment: 'اختر نقطتين', line: 'اختر نقطتين', circle: 'اختر المركز ثم نقطة على المحيط', polygon: 'اضغط الرؤوس، ثم أول رأس للإغلاق' };
    let W = 0, H = 0, cx = 0, cy = 0, unit = 40, mode = 'move', picks = [], pts = [], shapes = [], history = [], last = null, drag = null;
    const fingers = new Map();
    const sx = (x) => W / 2 + (x - cx) * unit, sy = (y) => H / 2 - (y - cy) * unit, ux = (px) => cx + (px - W / 2) / unit, uy = (py) => cy - (py - H / 2) / unit;
    const fns = () => Array.from(rows.querySelectorAll('input')).map((el, i) => {
      const src = el.value.trim().replace(/^\s*(y|ص|f\(x\)|د\(س\))\s*=\s*/i, '');
      let f = null, bad = false;
      if (src) { try { f = compile(src, false); f({ x: 1.234 }); } catch (e) { if (e.message !== 'math') { f = null; bad = true; } } }
      el.style.borderColor = bad ? '#d92d20' : '#cbd5e1';
      return { f, bad, color: COLORS[i % COLORS.length] };
    });
    const addRow = () => {
      const i = rows.children.length;
      rows.insertAdjacentHTML('beforeend', '<div dir="ltr" style="display:flex;gap:6px;align-items:center;margin-bottom:4px;"><span style="width:13px;height:13px;border-radius:50%;background:' + COLORS[i % COLORS.length] + ';flex:none;"></span><b>y =</b><input autocomplete="off" spellcheck="false" placeholder="x^2 - 3" style="flex:1;min-width:0;padding:5px 8px;border:1px solid #cbd5e1;border-radius:8px;font:600 15px monospace;color:#1f2937;background:#fff;"></div>');
      last = rows.lastElementChild.querySelector('input'); return last;
    };
    const draw = () => {
      if (!W) return;
      g.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0);
      g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
      const raw = 60 / unit, mag = Math.pow(10, Math.floor(Math.log10(raw))), step = [1, 2, 5, 10].map(v => v * mag).find(v => v >= raw);
      const ax = Math.max(0, Math.min(W, sx(0))), ay = Math.max(0, Math.min(H, sy(0)));
      g.direction = 'ltr';
      const seg = (x1, y1, x2, y2, c, w) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); };
      g.font = '11px Tahoma,sans-serif'; g.fillStyle = '#64748b';
      for (let x = Math.ceil(ux(0) / step) * step; x <= ux(W); x += step) { seg(sx(x), 0, sx(x), H, '#e2e8f0', 1); if (Math.abs(x) > step / 2) g.fillText(String(+x.toPrecision(6)), sx(x) - 6, Math.min(H - 3, ay + 13)); }
      for (let y = Math.ceil(uy(H) / step) * step; y <= uy(0); y += step) { seg(0, sy(y), W, sy(y), '#e2e8f0', 1); if (Math.abs(y) > step / 2) g.fillText(String(+y.toPrecision(6)), Math.min(W - 28, ax + 4), sy(y) + 4); }
      seg(0, sy(0), W, sy(0), '#334155', 1.5); seg(sx(0), 0, sx(0), H, '#334155', 1.5);
      fns().forEach(fn => {
        if (!fn.f) return;
        g.strokeStyle = fn.color; g.lineWidth = 2.5; g.beginPath();
        let prev = null;
        for (let px = 0; px <= W; px += 1) {
          let y; try { y = fn.f({ x: ux(px) }); } catch (e) { y = NaN; }
          if (!isFinite(y)) { prev = null; continue; }
          const py = sy(y);
          if (prev === null || Math.abs(py - prev) > H) g.moveTo(px, Math.max(-H, Math.min(2 * H, py))); else g.lineTo(px, Math.max(-H, Math.min(2 * H, py)));
          prev = py;
        }
        g.stroke();
      });
      shapes.forEach(o => {
        const a = o.p.map(i => pts[i]);
        g.strokeStyle = '#7c3aed'; g.lineWidth = 2; g.beginPath();
        if (o.t === 'circle') g.arc(sx(a[0].x), sy(a[0].y), Math.hypot(a[1].x - a[0].x, a[1].y - a[0].y) * unit, 0, 2 * Math.PI);
        else if (o.t === 'line') { const dx = a[1].x - a[0].x, dy = a[1].y - a[0].y, k = (W + H) / unit * 4 / (Math.hypot(dx, dy) || 1); g.moveTo(sx(a[0].x - dx * k), sy(a[0].y - dy * k)); g.lineTo(sx(a[0].x + dx * k), sy(a[0].y + dy * k)); }
        else { a.forEach((q, i) => g[i ? 'lineTo' : 'moveTo'](sx(q.x), sy(q.y))); if (o.t === 'polygon') { g.closePath(); g.fillStyle = 'rgba(124,58,237,.12)'; g.fill(); } }
        g.stroke();
      });
      pts.forEach((q, i) => {
        g.fillStyle = picks.includes(i) ? '#d97706' : '#d92d20'; g.beginPath(); g.arc(sx(q.x), sy(q.y), 4.5, 0, 2 * Math.PI); g.fill();
        g.fillStyle = '#1f2937'; g.fillText(String.fromCharCode(65 + i % 26) + ' (' + +q.x.toFixed(2) + ', ' + +q.y.toFixed(2) + ')', sx(q.x) + 7, sy(q.y) - 7);
      });
    };
    const size = () => {
      if (!wrap.isConnected) return;
      W = wrap.clientWidth; H = wrap.clientHeight; if (!W || !H) return;
      const d = window.devicePixelRatio || 1; cv.width = W * d; cv.height = H * d; cv.style.width = W + 'px'; cv.style.height = H + 'px'; draw();
    };
    const zoom = (k, px, py) => {
      const x = ux(px), y = uy(py); unit = Math.max(4, Math.min(600, unit * k));
      cx = x - (px - W / 2) / unit; cy = y + (py - H / 2) / unit; draw();
    };
    const setMode = (k) => {
      mode = k; picks = []; hint.textContent = HINTS[k];
      box.querySelectorAll('[data-g]').forEach(q => { const on = q.dataset.g === k; q.style.background = on ? '#0284c7' : '#fff'; q.style.color = on ? '#fff' : '#1f2937'; });
      draw();
    };
    const snap = () => history.push(JSON.stringify({ pts, shapes }));
    // المقاسات تُحسب بنسبة العرض المعروض لأن النافذة قد تكون مكبّرة أو مصغّرة
    const at = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height]; };
    const near = (px, py) => pts.findIndex(q => Math.hypot(sx(q.x) - px, sy(q.y) - py) < 14);
    cv.addEventListener('pointerdown', (e) => {
      e.stopPropagation(); e.preventDefault();
      try { cv.setPointerCapture(e.pointerId); } catch (x) {}
      const [px, py] = at(e); fingers.set(e.pointerId, [px, py]);
      if (fingers.size === 2) { const v = Array.from(fingers.values()); drag = { pinch: Math.hypot(v[0][0] - v[1][0], v[0][1] - v[1][1]) }; return; }
      let i = near(px, py);
      if (mode === 'move') { if (i >= 0) snap(); drag = i >= 0 ? { i } : { px, py, cx, cy }; return; }
      const closing = mode === 'polygon' && i >= 0 && i === picks[0] && picks.length > 2;
      snap();
      if (i < 0) i = pts.push({ x: Math.round(ux(px) * 2) / 2, y: Math.round(uy(py) * 2) / 2 }) - 1;
      if (mode === 'polygon') { if (closing) { shapes.push({ t: 'polygon', p: picks }); picks = []; hint.textContent = 'تم رسم المضلع'; } else if (!picks.includes(i)) picks.push(i); }
      else if (mode !== 'point' && !picks.includes(i)) { picks.push(i); if (picks.length === 2) { shapes.push({ t: mode, p: picks }); picks = []; hint.textContent = HINTS[mode]; } else hint.textContent = 'اختر النقطة الثانية'; }
      draw();
    });
    cv.addEventListener('pointermove', (e) => {
      if (!fingers.has(e.pointerId) || !drag) return;
      const [px, py] = at(e); fingers.set(e.pointerId, [px, py]);
      if (drag.pinch) { const v = Array.from(fingers.values()); if (v.length < 2) return; const d = Math.hypot(v[0][0] - v[1][0], v[0][1] - v[1][1]); zoom(d / (drag.pinch || d), (v[0][0] + v[1][0]) / 2, (v[0][1] + v[1][1]) / 2); drag.pinch = d; return; }
      if (drag.i !== undefined) pts[drag.i] = { x: Math.round(ux(px) * 4) / 4, y: Math.round(uy(py) * 4) / 4 };
      else { cx = drag.cx - (px - drag.px) / unit; cy = drag.cy + (py - drag.py) / unit; }
      draw();
    });
    ['pointerup', 'pointercancel'].forEach(t => cv.addEventListener(t, (e) => { fingers.delete(e.pointerId); if (!fingers.size) drag = null; }));
    cv.addEventListener('wheel', (e) => { e.preventDefault(); const [px, py] = at(e); zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15, px, py); }, { passive: false });
    const press = (k) => {
      const t = last && box.contains(last) ? last : rows.querySelector('input'), a = t.selectionStart ?? t.value.length, b = t.selectionEnd ?? a;
      if (k === 'enter') return draw();
      let v = t.value, c = a;
      if (k === 'back') { const from = a === b ? Math.max(0, a - 1) : a; v = v.slice(0, from) + v.slice(b); c = from; }
      else if (k === 'left') c = Math.max(0, a - 1);
      else if (k === 'right') c = Math.min(v.length, b + 1);
      else { v = v.slice(0, a) + k + v.slice(b); c = a + k.length; }
      t.value = v; t.focus(); t.setSelectionRange(c, c); draw();
    };
    box.addEventListener('pointerdown', (e) => { if (e.target.closest('[data-k]')) e.preventDefault(); });
    box.addEventListener('focusin', (e) => { if (e.target.tagName === 'INPUT') last = e.target; });
    box.addEventListener('input', (e) => { e.stopPropagation(); draw(); });
    ['keydown', 'keyup', 'keypress'].forEach(t => box.addEventListener(t, (e) => { e.stopPropagation(); if (t === 'keydown' && e.key === 'Enter') draw(); }));
    box.addEventListener('click', (e) => {
      const key = e.target.closest('[data-k]'); if (key) return press(key.dataset.k);
      const x = e.target.closest('[data-g]'); if (!x) return;
      const k = x.dataset.g;
      if (HINTS[k]) return setMode(k);
      if (k === 'add') { addRow().focus(); }
      else if (k === 'keys') { const kb = $('[data-keys]'); kb.style.display = kb.style.display === 'none' ? 'grid' : 'none'; return size(); }
      else if (k === 'undo') { const h = history.pop(); if (h) { const o = JSON.parse(h); pts = o.pts; shapes = o.shapes; picks = []; } }
      else if (k === 'clear') { snap(); pts = []; shapes = []; picks = []; rows.innerHTML = ''; addRow(); }
      else if (k === 'zin') return zoom(1.3, W / 2, H / 2);
      else if (k === 'zout') return zoom(1 / 1.3, W / 2, H / 2);
      else if (k === 'home') { cx = 0; cy = 0; unit = 40; }
      else if (k === 'send') { addImage(cv.toDataURL('image/png'), W, H); return say('أضيف الرسم إلى السبورة'); }
      draw();
    });
    addRow(); size(); setMode('move');
    new ResizeObserver(size).observe(wrap);
  }

  // ---------- القيم الدقيقة: كسور وجذور و π دون تقريب ----------
  const EX = (() => {
    const fail = () => { throw new Error('inexact'); }, math = () => { throw new Error('math'); };
    const abs = (a) => a < 0n ? -a : a, gcd = (a, b) => { a = abs(a); b = abs(b); while (b) [a, b] = [b, a % b]; return a; };
    const rat = (n, d) => { if (!d) math(); if (d < 0n) { n = -n; d = -d; } const g = gcd(n, d) || 1n; n /= g; d /= g; if (abs(n) > 10n ** 30n || d > 10n ** 30n) fail(); return [n, d]; };
    const mk = (entries, p) => { const t = new Map(); entries.forEach(([r, c]) => { const o = t.get(r), v = o ? rat(o[0] * c[1] + c[0] * o[1], o[1] * c[1]) : c; if (v[0]) t.set(r, v); else t.delete(r); }); return { t, p: t.size ? p : 0 }; };
    const num = (n, d) => mk([[1n, rat(BigInt(n), BigInt(d === undefined ? 1 : d))]], 0);
    const surd = (r, n, d, p) => mk([[BigInt(r), rat(BigInt(n), BigInt(d || 1))]], p || 0);
    const add = (a, b) => { if (a.t.size && b.t.size && a.p !== b.p) fail(); return mk([...a.t, ...b.t], a.t.size ? a.p : b.p); };
    const neg = (a) => mk([...a.t].map(([r, c]) => [r, [-c[0], c[1]]]), a.p);
    const sub = (a, b) => add(a, neg(b));
    const mul = (a, b) => { const out = []; a.t.forEach((x, r) => b.t.forEach((y, s) => { const g = gcd(r, s); out.push([(r / g) * (s / g), rat(x[0] * y[0] * g, x[1] * y[1])]); })); if (out.length > 64) fail(); return mk(out, a.p + b.p); };
    const rational = (a) => { if (!a.t.size) return [0n, 1n]; if (a.t.size !== 1 || !a.t.has(1n) || a.p) return null; return a.t.get(1n); };
    const primeOf = (r) => { for (let p = 2n; p * p <= r; p++) if (!(r % p)) return p; return r; };
    const inv = (a) => {
      if (!a.t.size) math();
      let top = num(1), den = mk([...a.t], 0);
      for (let k = 0; k < 8; k++) {
        const r = [...den.t.keys()].find(x => x > 1n);
        if (r === undefined) break;
        const p = primeOf(r), conj = mk([...den.t].map(([s, c]) => [s, s % p ? c : [-c[0], c[1]]]), 0);
        top = mul(top, conj); den = mul(den, conj);
      }
      const d = rational(den); if (!d) fail();
      const out = mul(top, num(d[1], d[0])); return { t: out.t, p: -a.p };
    };
    const div = (a, b) => mul(a, inv(b));
    const value = (a) => { let v = 0; a.t.forEach((c, r) => { v += Number(c[0]) / Number(c[1]) * Math.sqrt(Number(r)); }); return v * Math.PI ** a.p; };
    const sqrtRat = ([n, d]) => {
      if (n < 0n) math();
      if (!n) return num(0);
      let m = n * d, k = 1n;
      if (m > 10n ** 12n) fail();
      for (let i = 2n; i * i <= m; i++) while (!(m % (i * i))) { m /= i * i; k *= i; }
      return mk([[m, rat(k, d)]], 0);
    };
    const isqrtRat = ([n, d]) => { if (n < 0n) return null; const s = sqrtRat([n, d]); return rational(s); };
    const sqrt = (a) => {
      if (a.p) fail();
      const q = rational(a); if (q) return sqrtRat(q);
      // فك الجذر المركب √(x + y√c)
      if (a.t.size === 2 && a.t.has(1n)) {
        const x = a.t.get(1n), [c, y] = [...a.t].find(e => e[0] !== 1n);
        const s = isqrtRat(rat(x[0] * x[0] * y[1] * y[1] - y[0] * y[0] * c * x[1] * x[1], x[1] * x[1] * y[1] * y[1]));
        if (s && value(a) > 0) { const u = sqrtRat(rat(x[0] * s[1] + s[0] * x[1], 2n * x[1] * s[1])), w = sqrtRat(rat(x[0] * s[1] - s[0] * x[1], 2n * x[1] * s[1])); return y[0] < 0n ? sub(u, w) : add(u, w); }
      }
      return fail();
    };
    const int = (a) => { const q = rational(a); if (!q || q[1] !== 1n) fail(); return q[0]; };
    const fact = (n) => { if (n < 0n) math(); if (n > 25n) fail(); let f = 1n; for (let k = 2n; k <= n; k++) f *= k; return f; };
    const SIN = { 0: () => num(0), 15: () => mk([[6n, [1n, 4n]], [2n, [-1n, 4n]]], 0), 18: () => mk([[5n, [1n, 4n]], [1n, [-1n, 4n]]], 0), 30: () => num(1, 2), 45: () => surd(2, 1, 2), 54: () => mk([[5n, [1n, 4n]], [1n, [1n, 4n]]], 0), 60: () => surd(3, 1, 2), 75: () => mk([[6n, [1n, 4n]], [2n, [1n, 4n]]], 0), 90: () => num(1) };
    const sinDeg = (d) => { d = ((d % 360) + 360) % 360; let s = 1; if (d >= 180) { d -= 180; s = -1; } if (d > 90) d = 180 - d; if (!SIN[d]) fail(); const v = SIN[d](); return s < 0 ? neg(v) : v; };
    // الزاوية بالدرجات من قيمة دقيقة
    const degOf = (a, deg) => {
      let q;
      if (deg) q = rational(a); else if (!a.t.size) q = [0n, 1n]; else { if (a.p !== 1) fail(); const c = rational({ t: a.t, p: 0 }); q = c && rat(c[0] * 180n, c[1]); }
      if (!q || q[1] !== 1n) fail();
      return Number(q[0] % 360n);
    };
    const angle = (d, deg) => deg ? num(d) : mul(num(d, 180), { t: new Map([[1n, [1n, 1n]]]), p: 1 });
    const same = (a, b) => a.p === b.p && a.t.size === b.t.size && [...a.t].every(([r, c]) => { const o = b.t.get(r); return o && o[0] === c[0] && o[1] === c[1]; });
    const arc = (kind, x, deg) => {
      const list = kind === 'asin' ? [-90, -75, -60, -54, -45, -30, -18, -15, 0, 15, 18, 30, 45, 54, 60, 75, 90] : kind === 'acos' ? [0, 15, 30, 36, 45, 60, 72, 75, 90, 105, 108, 120, 135, 144, 150, 165, 180] : [-75, -60, -45, -30, -15, 0, 15, 30, 45, 60, 75];
      const f = (d) => kind === 'asin' ? sinDeg(d) : kind === 'acos' ? sinDeg(90 - d) : div(sinDeg(d), sinDeg(90 - d));
      const hit = list.find(d => { try { return same(f(d), x); } catch (e) { return false; } });
      if (hit === undefined) fail();
      return angle(hit, deg);
    };
    function evaluate(src, vars, deg) {
      const s = String(src).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/٫/g, '.').replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/س/g, 'x').replace(/\s+/g, '');
      const toks = s.match(/\d+\.?\d*|\.\d+|asinh|acosh|atanh|sinh|cosh|tanh|asin|acos|atan|sin|cos|tan|log|ln|abs|exp|cbrt|floor|int|diff|sum|nCr|nPr|Ans|√|π|[A-FMxe(),+\-*/^!%]/g) || [];
      if (toks.join('') !== s) throw new Error('syntax');
      let i = 0;
      const starts = (t) => t !== undefined && (/^[\d.]/.test(t) || /^([A-FMxeπ(]|Ans|√|sin|cos|tan|asin|acos|atan|log|ln|abs|cbrt)$/.test(t));
      const expr = () => { let a = term(); while (toks[i] === '+' || toks[i] === '-') { const op = toks[i++], b = term(); a = op === '+' ? add(a, b) : sub(a, b); } return a; };
      const term = () => {
        let a = unary();
        for (;;) {
          const t = toks[i];
          if (t === '*') { i++; a = mul(a, unary()); }
          else if (t === '/') { i++; a = div(a, unary()); }
          else if (t === 'nCr' || t === 'nPr') { i++; const n = int(a), r = int(unary()); if (r > n || r < 0n) math(); const p = fact(n) / fact(n - r); a = num(t === 'nPr' ? p : p / fact(r)); }
          else if (starts(t)) a = mul(a, unary());
          else return a;
        }
      };
      const unary = () => { if (toks[i] === '-') { i++; return neg(unary()); } if (toks[i] === '+') { i++; return unary(); } return power(); };
      const power = () => {
        const a = post(); if (toks[i] !== '^') return a; i++;
        const e = rational(unary()); if (!e) fail();
        if (e[1] === 2n) { const r = sqrt(a); return intPow(r, e[0]); }
        if (e[1] !== 1n) fail();
        return intPow(a, e[0]);
      };
      const intPow = (a, n) => { if (abs(n) > 30n) fail(); let r = num(1); for (let k = 0n; k < abs(n); k++) r = mul(r, a); return n < 0n ? inv(r) : r; };
      const post = () => { let a = prim(); while (toks[i] === '!' || toks[i] === '%') a = toks[i++] === '!' ? num(fact(int(a))) : mul(a, num(1, 100)); return a; };
      const arg = () => toks[i] === '(' ? prim() : unary();
      const prim = () => {
        const t = toks[i++];
        if (t === undefined) throw new Error('syntax');
        if (t === '(') { const a = expr(); if (toks[i] === ')') i++; return a; }
        if (/^[\d.]/.test(t)) { const [w, f = ''] = t.split('.'); return num(BigInt((w || '0') + f), 10n ** BigInt(f.length)); }
        if (t === 'π') return { t: new Map([[1n, [1n, 1n]]]), p: 1 };
        if (/^([A-FMx]|Ans)$/.test(t)) { if (!vars[t]) fail(); return vars[t]; }
        if (t === '√') return sqrt(arg());
        if (/^(sin|cos|tan)$/.test(t)) {
          const d = degOf(arg(), deg);
          if (t === 'sin') return sinDeg(d);
          if (t === 'cos') return sinDeg(90 - d);
          const c = sinDeg(90 - d); if (!c.t.size) math(); return div(sinDeg(d), c);
        }
        if (/^(asin|acos|atan)$/.test(t)) return arc(t, arg(), deg);
        if (t === 'abs') { const a = arg(); return value(a) < 0 ? neg(a) : a; }
        if (t === 'log') { const q = rational(arg()); if (!q) fail(); for (let k = -12; k <= 12; k++) { const v = k < 0 ? [1n, 10n ** BigInt(-k)] : [10n ** BigInt(k), 1n]; if (v[0] === q[0] && v[1] === q[1]) return num(k); } return fail(); }
        return fail();
      };
      const out = expr();
      if (i < toks.length) throw new Error('syntax');
      return out;
    }
    // العرض: بسط ومقام وخط جذر
    const parts = (a) => {
      let L = 1n; a.t.forEach(c => { L = L / gcd(L, c[1]) * c[1]; });
      let terms = [...a.t].map(([r, c]) => ({ r, n: c[0] * (L / c[1]) }));
      terms.sort((x, y) => (x.n < 0n) - (y.n < 0n) || (x.r === 1n ? -1 : y.r === 1n ? 1 : Number(y.r - x.r)));
      const allNeg = terms.length && terms.every(t => t.n < 0n);
      if (allNeg) terms = terms.map(t => ({ r: t.r, n: -t.n }));
      return { sign: allNeg, terms, den: L, p: a.p };
    };
    const show = (a, radical) => {
      if (!a.t.size) return { num: '0', den: '', sign: '' };
      const q = parts(a), pi = q.p ? 'π' + (Math.abs(q.p) > 1 ? '^' + Math.abs(q.p) : '') : '';
      let body = q.terms.map((t, k) => { const m = abs(t.n), piHere = q.p > 0 && q.terms.length === 1, co = m === 1n && (t.r !== 1n || piHere) ? '' : String(m); return (k ? (t.n < 0n ? ' − ' : ' + ') : (t.n < 0n ? '−' : '')) + co + (t.r === 1n ? '' : radical(t.r)) + (piHere ? pi : ''); }).join('');
      if (q.p > 0 && q.terms.length > 1) body = pi + '(' + body + ')';
      let den = q.den === 1n ? '' : String(q.den);
      if (q.p < 0) den = (den || '') + pi;
      return { num: body, den, sign: q.sign ? '−' : '' };
    };
    const text = (a) => { const s = show(a, r => '√' + r); return s.sign + (s.den && / [+−] /.test(s.num) ? '(' + s.num + ')' : s.num) + (s.den ? '/' + s.den : ''); };
    const html = (a) => { const s = show(a, r => '√<span style="border-top:1.6px solid currentColor;padding:0 1px;">' + r + '</span>'); const frac = s.den ? '<span style="display:inline-flex;flex-direction:column;vertical-align:middle;text-align:center;line-height:1.25;"><span style="padding:1px 6px 2px;border-bottom:2px solid currentColor;">' + s.num + '</span><span style="padding-top:1px;">' + s.den + '</span></span>' : s.num; return '<span dir="ltr" style="display:inline-block;">' + s.sign + frac + '</span>'; };
    // طريقة إيجاد القيمة المثلثية: الربع والزاوية المرجعية والمثلثات الخاصة
    function steps(src, vars, deg) {
      const m = String(src).replace(/\s+/g, '').match(/^(sin|cos|tan)\((.+?)\)?$/); if (!m) return [];
      const d0 = degOf(evaluate(m[2], vars, deg), deg), d = ((d0 % 360) + 360) % 360, out = [];
      if (d !== d0) out.push('زاوية مشتركة في ضلع الانتهاء: ' + d0 + '° ≡ ' + d + '°');
      const quad = d % 90 ? Math.floor(d / 90) + 1 : 0, ref = quad === 1 ? d : quad === 2 ? 180 - d : quad === 3 ? d - 180 : quad === 4 ? 360 - d : d;
      if (quad) { const pos = quad === 1 || (quad === 2 && m[1] === 'sin') || (quad === 3 && m[1] === 'tan') || (quad === 4 && m[1] === 'cos'); if (quad > 1) out.push('الربع ' + ['', 'الأول', 'الثاني', 'الثالث', 'الرابع'][quad] + '، الزاوية المرجعية ' + ref + '°، وإشارة ' + m[1] + ' فيه ' + (pos ? 'موجبة' : 'سالبة')); }
      else out.push('زاوية ربعية: من إحداثيات دائرة الوحدة');
      if (quad && (ref === 30 || ref === 60)) out.push('من المثلث 30°-60°-90° (الأضلاع 1 : √3 : 2)');
      if (quad && ref === 45) out.push('من المثلث 45°-45°-90° (الأضلاع 1 : 1 : √2)');
      if (quad && (ref === 15 || ref === 75)) {
        const o = ref === 15 ? '−' : '+', alt = ref === 15 ? '+' : '−';
        out.push(ref + '° = 45° ' + o + ' 30°');
        out.push(m[1] === 'sin' ? 'sin = sin45°·cos30° ' + o + ' cos45°·sin30°' : m[1] === 'cos' ? 'cos = cos45°·cos30° ' + alt + ' sin45°·sin30°' : 'tan = (tan45° ' + o + ' tan30°) ÷ (1 ' + alt + ' tan45°·tan30°)');
      }
      return out;
    }
    return { evaluate, html, text, value, num, add, sub, mul, div, neg, sqrt, rational, steps, parts, show };
  })();

  // ---------- لوحة المفاتيح الرياضية ----------
  const KEYS = [['x', 'x'], ['x²', '^2'], ['xⁿ', '^('], ['√', '√('], ['∛', 'cbrt('], ['( )', '('], [')', ')'], ['7', '7'], ['8', '8'], ['9', '9'], ['÷', '÷'],
    ['sin', 'sin('], ['cos', 'cos('], ['tan', 'tan('], ['π', 'π'], ['e', 'e'], ['|x|', 'abs('], [',', ','], ['4', '4'], ['5', '5'], ['6', '6'], ['×', '×'],
    ['sin⁻¹', 'asin('], ['cos⁻¹', 'acos('], ['tan⁻¹', 'atan('], ['log', 'log('], ['ln', 'ln('], ['eˣ', 'exp('], ['!', '!'], ['1', '1'], ['2', '2'], ['3', '3'], ['−', '−'],
    ['∫', 'int('], ['d/dx', 'diff('], ['Σ', 'sum('], ['nCr', 'nCr'], ['nPr', 'nPr'], ['%', '%'], ['←', 'LEFT'], ['0', '0'], ['.', '.'], ['⌫', 'BS'], ['+', '+']];
  function typeInto(inp, t) {
    const a = inp.selectionStart, z = inp.selectionEnd;
    if (t === 'LEFT') { inp.focus(); return inp.setSelectionRange(Math.max(0, a - 1), Math.max(0, a - 1)); }
    const from = t === 'BS' && a === z ? Math.max(0, a - 1) : a, ins = t === 'BS' ? '' : t;
    inp.value = inp.value.slice(0, from) + ins + inp.value.slice(z);
    inp.focus(); inp.setSelectionRange(from + ins.length, from + ins.length);
    inp.dispatchEvent(new Event('input', { bubbles: true }));
  }
  const keyboardHtml = () => '<div data-kb dir="ltr" style="display:grid;grid-template-columns:repeat(11,1fr);gap:4px;margin-top:8px;">' + KEYS.map(k => '<button type="button" data-ins="' + k[1] + '" style="border:1px solid #cbd5e1;border-radius:7px;height:34px;min-width:0;padding:0;font:700 12.5px Tahoma;cursor:pointer;background:' + (/^[0-9.]$/.test(k[0]) ? '#fff' : '#e0f2fe') + ';color:#0f172a;">' + k[0] + '</button>').join('') + '</div>';

  // ---------- فتح الملفات ----------
  const libs = {};
  const lib = (url) => libs[url] || (libs[url] = new Promise((ok, no) => { const sc = document.createElement('script'); sc.src = url; sc.onload = ok; sc.onerror = () => { delete libs[url]; no(new Error('تعذر تحميل مكتبة العرض، تحقق من الإنترنت')); }; document.head.appendChild(sc); }));
  const CDN = 'https://cdn.jsdelivr.net/npm/';
  const docBox = () => { const d = document.createElement('div'); d.dir = 'auto'; d.style.cssText = 'padding:16px 20px;line-height:1.9;'; return d; };
  const noLinks = (el) => el.querySelectorAll('a[href]').forEach(a => a.removeAttribute('href'));
  // PowerPoint: نصوص الشرائح وصورها في مواضعها
  async function pptxView(buf, box) {
    await lib(CDN + 'jszip@3.10.1/dist/jszip.min.js');
    const zip = await window.JSZip.loadAsync(buf);
    const xml = async (p) => zip.file(p) ? new DOMParser().parseFromString(await zip.file(p).async('string'), 'application/xml') : null;
    const rels = async (p) => { const d = await xml(p.replace(/([^/]+)$/, '_rels/$1.rels')), m = {}; if (d) Array.from(d.getElementsByTagName('Relationship')).forEach(r => { let t = r.getAttribute('Target'); if (t[0] === '/') t = t.slice(1); else { const base = p.split('/').slice(0, -1); t.split('/').forEach(s => { if (s === '..') base.pop(); else base.push(s); }); t = base.join('/'); } m[r.getAttribute('Id')] = { t, type: r.getAttribute('Type') || '' }; }); return m; };
    const tags = (el, n) => Array.from(el.getElementsByTagName('*')).filter(e => e.localName === n);
    const pres = await xml('ppt/presentation.xml'), pr = await rels('ppt/presentation.xml');
    const sz = tags(pres, 'sldSz')[0], SW = +sz.getAttribute('cx'), SH = +sz.getAttribute('cy');
    const slides = tags(pres, 'sldId').map(e => pr[e.getAttribute('r:id')].t);
    const xfrm = (el) => { const o = tags(el, 'off')[0], x = tags(el, 'ext').find(v => v.hasAttribute('cx')); return o && x ? [+o.getAttribute('x'), +o.getAttribute('y'), +x.getAttribute('cx'), +x.getAttribute('cy')] : null; };
    const phKey = (sp) => { const ph = tags(sp, 'ph')[0]; return ph ? [ph.getAttribute('type') || 'body', ph.getAttribute('idx') || ''] : null; };
    for (let n = 0; n < slides.length; n++) {
      const doc = await xml(slides[n]), rl = await rels(slides[n]);
      const layPath = Object.values(rl).find(r => /slideLayout$/.test(r.type)), lay = layPath && await xml(layPath.t);
      const masterRel = layPath && Object.values(await rels(layPath.t)).find(r => /slideMaster$/.test(r.type)), master = masterRel && await xml(masterRel.t);
      const inherit = (k) => { for (const d of [lay, master]) { if (!d) continue; const m = tags(d, 'sp').find(s => { const q = phKey(s); return q && (k[1] ? q[1] === k[1] : q[0] === k[0]) && xfrm(s); }) || tags(d, 'sp').find(s => { const q = phKey(s); return q && q[0].replace('ctrTitle', 'title') === k[0].replace('ctrTitle', 'title') && xfrm(s); }); if (m) return xfrm(m); } return null; };
      const slide = document.createElement('div');
      slide.style.cssText = 'position:relative;width:100%;aspect-ratio:' + SW + '/' + SH + ';background:#fff;border:1px solid #cbd5e1;margin-bottom:10px;overflow:hidden;container-type:inline-size;';
      const place = (el, b) => { el.style.position = 'absolute'; el.style.left = 100 * b[0] / SW + '%'; el.style.top = 100 * b[1] / SH + '%'; el.style.width = 100 * b[2] / SW + '%'; el.style.height = 100 * b[3] / SH + '%'; slide.appendChild(el); };
      for (const node of tags(doc, 'pic')) {
        const blip = tags(node, 'blip')[0], r = blip && rl[blip.getAttribute('r:embed')], b = xfrm(node);
        if (!r || !b || !zip.file(r.t)) continue;
        const img = document.createElement('img'), ext = r.t.split('.').pop().toLowerCase();
        img.src = 'data:image/' + (ext === 'jpg' ? 'jpeg' : ext === 'svg' ? 'svg+xml' : ext) + ';base64,' + await zip.file(r.t).async('base64');
        img.style.objectFit = 'contain'; place(img, b);
      }
      for (const node of tags(doc, 'sp').concat(tags(doc, 'graphicFrame'))) {
        const paras = tags(node, 'p').map(p => ({ t: tags(p, 't').map(t => t.textContent).join(''), r: tags(p, 'rPr')[0], a: tags(p, 'pPr')[0] })).filter(p => p.t.trim());
        if (!paras.length) continue;
        const k = phKey(node), title = k && /title/i.test(k[0]);
        const b = xfrm(node) || (k && inherit(k)) || [SW * 0.08, SH * (title ? 0.06 : 0.28), SW * 0.84, SH * (title ? 0.18 : 0.64)];
        const el = document.createElement('div'); el.dir = 'auto'; el.style.overflow = 'auto';
        paras.forEach(p => {
          const line = document.createElement('div'); line.dir = 'auto'; line.textContent = p.t;
          const pt = p.r && p.r.getAttribute('sz') ? p.r.getAttribute('sz') / 100 : title ? 36 : 20;
          line.style.cssText = 'font-size:' + (100 * pt * 12700 / SW) + 'cqw;line-height:1.35;' + (title || (p.r && p.r.getAttribute('b') === '1') ? 'font-weight:800;' : '') + (p.a && p.a.getAttribute('algn') === 'ctr' ? 'text-align:center;' : '');
          el.appendChild(line);
        });
        place(el, b);
      }
      box.appendChild(slide);
    }
  }
  // ---------- السبورة ----------
  const K_ROSTER = 'td_v5_roster';
  const board = { pages: [[]], hist: [[]], fwd: [[]], i: 0, tool: 'pen', color: '#1f2937', size: 3, bg: 'grid', shape: 'rect', esize: 34 };
  const BOARD_BG = { white: ['بيضاء', '#ffffff'], grid: ['شبكية', '#ffffff'], dark: ['شبكية داكنة', '#ffffff'], lines: ['مسطرة', '#ffffff'], dots: ['منقطة', '#ffffff'], xy: ['المستوى x , y', '#ffffff'], sc: ['المستوى س , ص', '#ffffff'], green: ['خضراء', '#14532d'], black: ['سوداء', '#111827'] };
  const BOARD_SHAPES = [['rect', 'مستطيل'], ['ellipse', 'دائرة'], ['tri', 'مثلث'], ['arrow', 'سهم'], ['axes', 'محاور'], ['cube', 'مكعب'], ['cyl', 'أسطوانة'], ['cone', 'مخروط'], ['pyr', 'هرم']];
  const CM = 37.8;
  const ICONS = {
    hand: '<path d="M8 12V6a1.5 1.5 0 0 1 3 0v5-6.500a1.500 1.500 0 0 1 3 0V11 6a1.500 1.500 0 0 1 3 0v6-3a1.500 1.500 0 0 1 3 0v5c0 4-3 7-7 7s-5-2-7-6l-2-4c1-1.500 3-1 4 1z"/>',
    file: '<path d="M6 3h8l5 5v13H6zM14 3v5h5M9 13h7M9 17h7"/>', lab: '<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M8 15h8"/>',
    select: '<path d="M5 3l14 8-6 2-3 6z"/>', pen: '<path d="M4 20l4-1L19 8l-3-3L5 16zM14 7l3 3"/>', hl: '<path d="M5 15l9-9 4 4-9 9H5zM4 22h16"/>',
    er: '<path d="M4 16L14 6l6 6-8 8H8zM9 11l6 6M12 20h9"/>', line: '<path d="M5 19L19 5"/>', text: '<path d="M5 5h14M12 5v15"/>', shape: '<path d="M4 4h9v9H4zM15.8 13a5 5 0 1 0 .1 0z"/>',
    undo: '<path d="M9 7L4 12l5 5M4 12h10a6 6 0 0 1 6 6"/>', redo: '<path d="M15 7l5 5-5 5M20 12H10a6 6 0 0 0-6 6"/>', play: '<path d="M7 4l13 8-13 8z"/>',
    img: '<path d="M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 9h.1"/>', calc: '<path d="M6 3h12v18H6zM9 7h6M9 12h.1M12 12h.1M15 12h.1M9 16h.1M12 16h.1M15 16h.1"/>',
    geo: '<path d="M3 17L17 3l4 4L7 21zM7 13l2 2M10 10l2 2M13 7l2 2"/>', spot: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>',
    mag: '<circle cx="10" cy="10" r="6"/><path d="M15 15l6 6M7 10h6M10 7v6"/>', wheel: '<circle cx="12" cy="12" r="9"/><path d="M12 3v18M3 12h18M6 6l12 12M18 6L6 18"/>',
    bg: '<path d="M4 4h16v16H4zM4 10h16M4 15h16M10 4v16M15 4v16"/>', save: '<path d="M5 4h11l3 3v13H5zM8 4v5h7V4M8 20v-6h8v6"/>', rec: '<circle cx="12" cy="12" r="7" fill="#d92d20" stroke="#d92d20"/>',
    stop: '<path d="M7 7h10v10H7z" fill="#d92d20" stroke="#d92d20"/>', clear: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10 11v6M14 11v6"/>'
  };
  const icon = (n) => '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + ICONS[n] + '</svg>';

  // محلل رياضي: يحوّل النص إلى دالة (دون eval)
  function compile(src, deg) {
    const s = String(src).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/٫/g, '.').replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/س/g, 'x').replace(/\s+/g, '');
    const toks = s.match(/\d+\.?\d*|\.\d+|asinh|acosh|atanh|sinh|cosh|tanh|asin|acos|atan|sin|cos|tan|log|ln|abs|exp|cbrt|floor|int|diff|sum|nCr|nPr|Ans|√|π|[A-FMxe(),+\-*/^!%]/g) || [];
    if (toks.join('') !== s) throw new Error('syntax');
    let i = 0;
    const R = deg ? Math.PI / 180 : 1;
    const F = { sin: v => Math.sin(v * R), cos: v => Math.cos(v * R), tan: v => Math.tan(v * R), asin: v => Math.asin(v) / R, acos: v => Math.acos(v) / R, atan: v => Math.atan(v) / R, sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh, asinh: Math.asinh, acosh: Math.acosh, atanh: Math.atanh, log: Math.log10, ln: Math.log, abs: Math.abs, exp: Math.exp, cbrt: Math.cbrt, floor: Math.floor, '√': Math.sqrt };
    const fact = (v) => { if (v < 0 || v > 170 || v % 1) throw new Error('math'); let f = 1; for (let k = 2; k <= v; k++) f *= k; return f; };
    const starts = (t) => t !== undefined && (/^[\d.]/.test(t) || /^[A-FMxe(π]$/.test(t) || t === 'Ans' || t === 'int' || t === 'diff' || t === 'sum' || !!F[t]);
    const need = (t) => { if (toks[i++] !== t) throw new Error('syntax'); };
    const expr = () => { let f = term(); while (toks[i] === '+' || toks[i] === '-') { const op = toks[i++], a = f, b = term(); f = op === '+' ? v => a(v) + b(v) : v => a(v) - b(v); } return f; };
    const term = () => {
      let f = unary();
      for (;;) {
        const t = toks[i], a = f;
        if (t === '*' || t === '/') { i++; const b = unary(); f = t === '*' ? v => a(v) * b(v) : v => a(v) / b(v); }
        else if (t === 'nCr' || t === 'nPr') { i++; const b = unary(); f = v => { const n = a(v), r = b(v); if (r > n) throw new Error('math'); const p = Math.round(fact(n) / fact(n - r)); return t === 'nPr' ? p : Math.round(p / fact(r)); }; }
        else if (starts(t)) { const b = unary(); f = v => a(v) * b(v); }
        else return f;
      }
    };
    const unary = () => { if (toks[i] === '-') { i++; const a = unary(); return v => -a(v); } if (toks[i] === '+') { i++; return unary(); } return power(); };
    const power = () => { const a = post(); if (toks[i] !== '^') return a; i++; const b = unary(); return v => { const x = a(v), y = b(v); return x < 0 && y % 1 && Math.abs(1 / y % 2) === 1 ? -Math.pow(-x, y) : Math.pow(x, y); }; };
    const post = () => { let f = prim(); while (toks[i] === '!' || toks[i] === '%') { const a = f; f = toks[i++] === '!' ? v => fact(a(v)) : v => a(v) / 100; } return f; };
    const args = () => { const list = [expr()]; while (toks[i] === ',') { i++; list.push(expr()); } if (toks[i] === ')') i++; return list; };
    const prim = () => {
      const t = toks[i++];
      if (t === undefined) throw new Error('syntax');
      if (t === '(') { const a = expr(); if (toks[i] === ')') i++; return a; }
      if (t === 'π') return () => Math.PI;
      if (t === 'e') return () => Math.E;
      if (/^([A-FMx]|Ans)$/.test(t)) return v => v[t] || 0;
      if (t === 'int' || t === 'diff' || t === 'sum') {
        need('(');
        const a = args(), at = (v, x) => a[0](Object.assign({}, v, { x }));
        if (t === 'diff') { if (a.length !== 2) throw new Error('syntax'); return v => { const x = a[1](v), h = 1e-5 * Math.max(1, Math.abs(x)); return Math.round((at(v, x + h) - at(v, x - h)) / (2 * h) * 1e7) / 1e7; }; }
        if (a.length !== 3) throw new Error('syntax');
        if (t === 'sum') return v => { const from = a[1](v), to = a[2](v); if (from % 1 || to % 1 || to - from > 1e5) throw new Error('math'); let tot = 0; for (let k = from; k <= to; k++) tot += at(v, k); return tot; };
        return v => { const lo = a[1](v), hi = a[2](v), n = 1000, h = (hi - lo) / n; let tot = at(v, lo) + at(v, hi); for (let k = 1; k < n; k++) tot += at(v, lo + k * h) * (k % 2 ? 4 : 2); return Math.round(tot * h / 3 * 1e9) / 1e9; };
      }
      if (F[t]) { const a = toks[i] === '(' ? prim() : unary(); return v => F[t](a(v)); }
      if (/^[\d.]/.test(t)) { const n = parseFloat(t); return () => n; }
      throw new Error('syntax');
    };
    const out = expr();
    if (i < toks.length) throw new Error('syntax');
    return out;
  }
  const mathEval = (src, vars, deg) => compile(src, deg)(vars || {});
  // جذور الدالة في مدى معين بالتنصيف
  function roots(f, lo, hi) {
    const out = [], n = 4000, h = (hi - lo) / n;
    const val = (x) => { try { return f({ x }); } catch (e) { return NaN; } };
    let px = lo, py = val(lo);
    for (let k = 1; k <= n && out.length < 8; k++) {
      const x = lo + k * h, y = val(x);
      if (py === 0) out.push(px);
      else if (py * y < 0) { let a = px, b = x, fa = py; for (let j = 0; j < 60; j++) { const m = (a + b) / 2, fm = val(m); if (fa * fm <= 0) b = m; else { a = m; fa = fm; } } if (Math.abs(val((a + b) / 2)) < 1e-6) out.push((a + b) / 2); }
      px = x; py = y;
    }
    return out;
  }
  const cleanNum = (v) => String(Math.abs(v) < 1e-12 ? 0 : parseFloat(v.toPrecision(12)));
  function toFraction(v) {
    let h = 1, h0 = 0, k = 0, k0 = 1, x = Math.abs(v);
    for (let n = 0; n < 24; n++) {
      const a = Math.floor(x);
      [h, h0] = [a * h + h0, h]; [k, k0] = [a * k + k0, k];
      if (k > 100000) return null;
      if (Math.abs(Math.abs(v) - h / k) < 1e-10) return k === 1 ? null : (v < 0 ? '-' : '') + h + '/' + k;
      x = 1 / (x - a);
    }
    return null;
  }

  const bgDark = () => board.bg === 'green' || board.bg === 'black';
  const snap32 = (v) => Math.round(v / 32) * 32;
  let viewRect = [0, 0, 1000, 700];
  function paintBg(g, x0, y0, x1, y1) {
    const t = board.bg, coord = t === 'xy' || t === 'sc', W = x1 - x0, H = y1 - y0;
    g.fillStyle = BOARD_BG[t][1]; g.fillRect(x0, y0, W, H);
    if (t === 'white' || t === 'green' || t === 'black') return;
    const sx = Math.floor(x0 / 32) * 32, sy = Math.floor(y0 / 32) * 32;
    g.lineWidth = 1;
    if (t === 'dots') { g.fillStyle = '#94a3b8'; for (let y = sy; y < y1; y += 32) for (let x = sx; x < x1; x += 32) g.fillRect(x - 1, y - 1, 2.5, 2.5); return; }
    g.strokeStyle = t === 'dark' ? '#94a3b8' : '#e2e8f0'; g.beginPath();
    for (let y = sy; y < y1; y += 32) { g.moveTo(x0, y); g.lineTo(x1, y); }
    if (t !== 'lines') for (let x = sx; x < x1; x += 32) { g.moveTo(x, y0); g.lineTo(x, y1); }
    g.stroke();
    if (!coord) return;
    if (!board.o) board.o = [snap32(x0 + W / 2), snap32(y0 + H / 2)];
    const [ox, oy] = board.o, num = (n) => t === 'sc' ? String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]) : String(n);
    g.strokeStyle = g.fillStyle = '#334155'; g.lineWidth = 2; g.beginPath();
    g.moveTo(x0, oy); g.lineTo(x1, oy); g.moveTo(ox, y0); g.lineTo(ox, y1); g.stroke();
    g.font = '11px Tahoma'; g.direction = 'ltr'; g.textAlign = 'center'; g.textBaseline = 'top';
    for (let x = sx; x < x1; x += 32) { const n = Math.round((x - ox) / 32); if (n) g.fillText(num(n), x, oy + 4); }
    g.textAlign = 'right'; g.textBaseline = 'middle';
    for (let y = sy; y < y1; y += 32) { const n = Math.round((oy - y) / 32); if (n) g.fillText(num(n), ox - 5, y); }
    g.font = '800 16px Tahoma'; g.textAlign = 'left';
    g.fillText(t === 'sc' ? 'س' : 'x', x1 - 22, oy - 14); g.fillText(t === 'sc' ? 'ص' : 'y', ox + 8, y0 + 14);
  }
  function drawItem(g, it, f) {
    f = f === undefined ? 1 : f;
    g.save();
    g.lineCap = 'round'; g.lineJoin = 'round';
    g.strokeStyle = g.fillStyle = (it.c === '#1f2937' && bgDark()) ? '#f8fafc' : it.c;
    g.lineWidth = it.t === 'hl' ? it.w * 6 : it.t === 'er' ? it.w * 9 : it.w;
    if (it.t === 'hl') g.globalAlpha = 0.35;
    if (it.t === 'er') g.globalCompositeOperation = 'destination-out';
    if (it.t === 'fn') {
      const [ox, oy] = board.o || [0, 0], f2 = it.f || (it.f = compile(it.e, false));
      const [x0, y0, x1, y1] = viewRect, end = x0 + (x1 - x0) * f, step = Math.max(0.5, (x1 - x0) / 1200);
      g.beginPath(); let on = false, last = 0;
      for (let px = x0; px <= end; px += step) {
        let v; try { v = f2({ x: (px - ox) / 32 }); } catch (e) { v = NaN; }
        const py = oy - v * 32;
        if (!isFinite(py) || py < y0 - (y1 - y0) || py > y1 + (y1 - y0) || (on && Math.abs(py - last) > (y1 - y0))) { on = false; continue; }
        if (on) g.lineTo(px, py); else g.moveTo(px, py);
        on = true; last = py;
      }
      g.stroke();
    } else if (it.p) {
      const n = Math.max(1, Math.round(it.p.length * f));
      g.beginPath(); g.moveTo(it.p[0][0], it.p[0][1]);
      if (n === 1) g.lineTo(it.p[0][0] + 0.1, it.p[0][1]);
      for (let k = 1; k < n; k++) g.lineTo(it.p[k][0], it.p[k][1]);
      g.stroke();
    } else if (it.t === 'text') {
      const z = it.z || 1;
      g.font = '700 ' + (14 + it.w * 4) * z + 'px Tajawal,Tahoma,sans-serif'; g.direction = 'rtl'; g.textAlign = 'right'; g.textBaseline = 'top';
      it.s.slice(0, Math.max(1, Math.round(it.s.length * f))).split('\n').forEach((l, k) => g.fillText(l, it.x, it.y + k * (20 + it.w * 5) * z));
    } else if (it.t === 'img') {
      g.drawImage(it.img, it.x, it.y, it.wd, it.ht);
    } else {
      const x = it.x, y = it.y, X = x + (it.X - x) * f, Y = y + (it.Y - y) * f, w = X - x, h = Y - y, mx = x + w / 2;
      const L = (a, b, c, d) => { g.moveTo(a, b); g.lineTo(c, d); };
      const E = (cx, cy, rx, ry) => { g.moveTo(cx + Math.abs(rx), cy); g.ellipse(cx, cy, Math.abs(rx), Math.abs(ry), 0, 0, 7); };
      g.beginPath();
      if (it.t === 'line') L(x, y, X, Y);
      else if (it.t === 'arrow') { const an = Math.atan2(h, w), r = 10 + it.w * 2; L(x, y, X, Y); L(X, Y, X - r * Math.cos(an - 0.5), Y - r * Math.sin(an - 0.5)); L(X, Y, X - r * Math.cos(an + 0.5), Y - r * Math.sin(an + 0.5)); }
      else if (it.t === 'rect') g.rect(x, y, w, h);
      else if (it.t === 'ellipse') E(mx, y + h / 2, w / 2, h / 2);
      else if (it.t === 'compass') {
        const r = Math.hypot(it.X - x, it.Y - y), a0 = Math.atan2(it.Y - y, it.X - x);
        g.arc(x, y, r, a0, a0 + Math.PI * 2 * f); g.stroke();
        g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill();
        g.beginPath(); g.setLineDash([6, 5]); g.lineWidth = 1.5; L(x, y, it.X, it.Y); g.stroke(); g.setLineDash([]);
        g.font = '700 14px Tahoma'; g.direction = 'rtl'; g.textAlign = 'center'; g.fillText('نق = ' + (r / CM).toFixed(1) + ' سم', (x + it.X) / 2, (y + it.Y) / 2 - 8);
        g.beginPath();
      }
      else if (it.t === 'tri') { L(mx, y, X, Y); L(X, Y, x, Y); L(x, Y, mx, y); }
      else if (it.t === 'axes') { const cx = mx, cy = y + h / 2; L(x, cy, X, cy); L(cx, y, cx, Y); for (let v = cx % 32; v < Math.max(x, X); v += 32) if (v > Math.min(x, X)) L(v, cy - 4, v, cy + 4); for (let v = cy % 32; v < Math.max(y, Y); v += 32) if (v > Math.min(y, Y)) L(cx - 4, v, cx + 4, v); }
      else if (it.t === 'cube') { const o = w * 0.28, q = -h * 0.28; g.rect(x, y - q, w - o, h + q); g.rect(x + o, y, w - o, h + q); L(x, y - q, x + o, y); L(X - o, y - q, X, y); L(x, Y, x + o, Y + q); L(X - o, Y, X, Y + q); }
      else if (it.t === 'cyl') { const r = h * 0.12; E(mx, y + r, w / 2, r); L(x, y + r, x, Y - r); L(X, y + r, X, Y - r); E(mx, Y - r, w / 2, r); }
      else if (it.t === 'cone') { const r = h * 0.12; E(mx, Y - r, w / 2, r); L(x, Y - r, mx, y); L(mx, y, X, Y - r); }
      else if (it.t === 'pyr') { const a = [x, Y - h * 0.12], b = [x + w * 0.68, Y], c = [X, Y - h * 0.2], d = [x + w * 0.32, Y - h * 0.3]; [a, b, c, d].forEach((q, k, all) => { const r = all[(k + 1) % 4]; L(q[0], q[1], r[0], r[1]); L(q[0], q[1], mx, y); }); }
      g.stroke();
    }
    g.restore();
  }
  // حدود العنصر ونقله وتغيير حجمه لأداة التحديد
  const measure = document.createElement('canvas').getContext('2d');
  function itemBox(it) {
    if (it.t === 'fn') return [1e9, 1e9, -1e9, -1e9];
    if (it.p) { const xs = it.p.map(q => q[0]), ys = it.p.map(q => q[1]); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; }
    if (it.t === 'img') return [it.x, it.y, it.x + it.wd, it.y + it.ht];
    if (it.t === 'text') { const z = it.z || 1, lines = it.s.split('\n'); measure.font = '700 ' + (14 + it.w * 4) * z + 'px Tajawal,Tahoma,sans-serif'; const wd = Math.max(...lines.map(l => measure.measureText(l).width)); return [it.x - wd, it.y, it.x, it.y + lines.length * (20 + it.w * 5) * z]; }
    if (it.t === 'compass') { const r = Math.hypot(it.X - it.x, it.Y - it.y); return [it.x - r, it.y - r, it.x + r, it.y + r]; }
    return [Math.min(it.x, it.X), Math.min(it.y, it.Y), Math.max(it.x, it.X), Math.max(it.y, it.Y)];
  }
  const cloneItem = (it) => Object.assign({}, it, it.p ? { p: it.p.map(q => q.slice()) } : {});
  function mapItem(it, fx, fy, k) {
    if (it.t === 'fn') return;
    if (it.p) it.p = it.p.map(q => [fx(q[0]), fy(q[1])]);
    else if (it.t === 'img') { it.x = fx(it.x); it.y = fy(it.y); it.wd *= k; it.ht *= k; }
    else { it.x = fx(it.x); it.y = fy(it.y); if (it.X !== undefined) { it.X = fx(it.X); it.Y = fy(it.Y); } if (it.t === 'text') it.z = (it.z || 1) * k; }
  }

  // تجمع أزرار السبورة في مجموعات تفتح كل منها لوحة عائمة، والأزرار نفسها تبقى كما هي
  function groupTools(root, p, css) {
    const GROUPS = {
      ext: ['🌐', 'خدمات', ['yt', 'labs', 'maps', 'quran', 'arabic', 'english', 'desmos']],
      write: ['✏️', 'الكتابة', ['t:pen', 't:hl', 't:er', 't:line', 't:text', 'shapes', 'colors', 'sizes']],
      math: ['📐', 'الهندسة', ['graph', 'fn', 'geo', 'calc', 'drill']],
      view: ['🎯', 'الصف', ['wheel', 'spot', 'mag', 'play', 'bgs', 'img', 'zin', 'zfit', 'zout', 't:pan']],
      file: ['💾', 'الملفات', ['open', 'save', 'pdf', 'rec', 'clear']]
    };
    const bars = root.querySelectorAll(':scope > div'), top = bars[0], bottom = bars[bars.length - 1];
    const find = (k) => root.querySelector(k.startsWith('t:') ? '[data-b="t"][data-t="' + k.slice(2) + '"]' : '[data-b="' + k + '"]');
    const sheets = [], shut = () => sheets.forEach(x => { x.style.display = 'none'; });
    Object.entries(GROUPS).forEach(([id, [ico, name, keys]]) => {
      const sheet = document.createElement('div'); sheet.dataset.sheet = id;
      sheet.style.cssText = 'display:none;position:absolute;left:8px;right:8px;bottom:64px;z-index:7;background:#fff;border:1px solid ' + p.border + ';border-radius:16px;padding:10px;box-shadow:0 12px 40px rgba(15,23,42,.3);flex-wrap:wrap;gap:8px;justify-content:center;max-height:55%;overflow:auto;';
      sheet.innerHTML = '<div style="width:100%;font-weight:800;color:' + p.brandDark + ';text-align:center;">' + name + '</div>';
      keys.forEach(k => { const el = find(k); if (el) { el.style.minWidth = '64px'; el.style.height = '46px'; sheet.appendChild(el); } });
      root.appendChild(sheet); sheets.push(sheet);
      const g = document.createElement('button'); g.type = 'button'; g.dataset.group = id; g.setAttribute('aria-label', name); g.style.cssText = css + 'flex-direction:column;gap:0;height:48px;min-width:54px;padding:0 4px;font-size:10.5px;';
      g.innerHTML = '<span style="font-size:18px;line-height:1.2;">' + ico + '</span>' + name;
      g.addEventListener('click', () => { const open = sheet.style.display === 'none'; shut(); const m = root.querySelector('[data-menu]'); if (m) m.remove(); sheet.style.display = open ? 'flex' : 'none'; });
      bottom.appendChild(g);
    });
    ['select', 'undo', 'redo'].forEach(k => { const el = find(k === 'select' ? 't:select' : k); if (el) bottom.insertBefore(el, bottom.firstChild); });
    top.querySelector('b').style.width = '100%';
    bottom.style.gap = '3px'; bottom.style.padding = '6px 4px';
    bottom.querySelectorAll(':scope > [data-b]').forEach(el => { el.style.minWidth = '34px'; el.style.padding = '0'; });
    bottom.querySelectorAll(':scope > [data-group]').forEach(el => { el.style.minWidth = '46px'; });
    top.style.justifyContent = 'center';
    // بعد اختيار أداة تُغلق اللوحة، عدا القوائم الفرعية التي تحتاج موضع زرها
    root.addEventListener('click', (e) => { const el = e.target.closest('[data-sheet] [data-b]'); if (el && !['colors', 'sizes', 'shapes', 'bgs', 'geo', 'zin', 'zout', 'zfit'].includes(el.dataset.b)) setTimeout(shut, 0); });
    root.addEventListener('click', (e) => { if (e.target.closest('[data-menu] [data-b]')) shut(); });
    root.addEventListener('pointerdown', (e) => { if (e.target.closest('[data-stage]')) shut(); }, true);
  }

  function oneRow(root) {
    const all = root.querySelectorAll(':scope > div'), bars = [all[0]];
    const foot = Array.from(all).filter(d => d.querySelector(':scope > [data-b]') && !d.dataset.sheet).pop();
    if (foot && foot !== all[0]) bars.push(foot);
    const fit = () => {
      if (!root.isConnected) return window.removeEventListener('resize', fit);
      bars.forEach(bar => {
        bar.style.flexWrap = 'nowrap'; bar.style.zoom = '';
        if (bar.scrollWidth <= bar.clientWidth + 1) return;
        bar.querySelectorAll(':scope > [data-b]').forEach(b => { b.style.padding = '0 5px'; b.style.minWidth = '32px'; });
        bar.style.gap = '3px';
        const k = bar.clientWidth / bar.scrollWidth;
        if (k < 1) bar.style.zoom = String(Math.max(.55, k - .01));
        if (k < .55) bar.style.overflowX = 'auto';
      });
    };
    window.addEventListener('resize', fit); fit(); setTimeout(fit, 800);
  }
  function openBoard() {
    if (document.getElementById('td-board')) return;
    const p = palette();
    const root = document.createElement('div');
    root.id = 'td-board'; root.dir = 'rtl';
    root.style.cssText = 'position:fixed;inset:0;z-index:2147483647;display:flex;flex-direction:column;background:#fff;color:#1f2937;font-family:Tajawal,Segoe UI,Tahoma,sans-serif;';
    const css = 'display:inline-flex;align-items:center;justify-content:center;gap:5px;flex:none;border:1px solid ' + p.border + ';background:#fff;color:#1f2937;border-radius:10px;height:40px;min-width:40px;padding:0 8px;font-family:inherit;font-size:12.5px;font-weight:700;cursor:pointer;';
    const b = (act, label, title, extra) => '<button type="button" data-b="' + act + '"' + (extra || '') + ' title="' + title + '" aria-label="' + title + '" style="' + css + '">' + label + '</button>';
    const ic = (act, name, title, extra) => b(act, icon(name), title, extra);
    const tl = (t, name, title) => ic('t', name, title, ' data-t="' + t + '"');
    const ph = slotPhase(), x = ph && ph.k !== 'late' && ph.k !== 'next' ? ph.o.x : null;
    const bar = 'display:flex;flex-wrap:wrap;gap:5px;align-items:center;padding:6px 10px;background:' + p.surfaceSoft + ';';
    root.innerHTML =
      '<div style="' + bar + 'border-bottom:1px solid ' + p.borderSoft + ';">' +
        '<b style="color:' + p.brandDark + ';white-space:nowrap;margin-inline-end:auto;"><svg xmlns="http://www.w3.org/2000/svg" viewBox="86 16 228 228" width="46" height="46" role="img" aria-label="TH993" style="width:46px!important;height:46px!important;min-width:46px;flex:none;overflow:visible;vertical-align:middle"><circle cx="200" cy="130" r="108" fill="#ffffff" stroke="#0e7c6b" stroke-width="7"/><circle cx="200" cy="130" r="99" fill="none" stroke="#c9a227" stroke-width="2.5"/><g fill="#0b4f5e" transform="translate(95.7295,138) scale(0.0576,-0.0576)"><path transform="translate(0,0)" d="M799 775Q722 775 679.0 817.5Q636 860 636 930Q636 997 692.5 1075.5Q749 1154 848.0 1224.0Q947 1294 1074 1337Q1122 1353 1186.0 1363.5Q1250 1374 1317.5 1379.0Q1385 1384 1440 1384Q1515 1384 1592.5 1374.5Q1670 1365 1716 1355Q1772 1345 1835.0 1340.0Q1898 1335 1927 1335Q2001 1335 2073.0 1360.0Q2145 1385 2202.0 1425.0Q2259 1465 2287 1509Q2294 1521 2298.5 1523.5Q2303 1526 2306 1526Q2317 1526 2317 1516Q2317 1502 2284 1460Q2234 1401 2148.5 1354.5Q2063 1308 1957.0 1281.0Q1851 1254 1739 1254Q1690 1254 1628.0 1261.5Q1566 1269 1471 1289Q1389 1305 1320.0 1312.0Q1251 1319 1204 1319Q1114 1319 1019.5 1282.0Q925 1245 844.5 1185.5Q764 1126 714.0 1057.0Q664 988 664 923Q664 876 695.0 841.5Q726 807 789 807Q846 807 915.0 852.5Q984 898 1049.0 965.5Q1114 1033 1160.0 1102.5Q1206 1172 1218 1221Q1222 1239 1224.5 1242.5Q1227 1246 1230 1246Q1241 1246 1241 1221Q1241 1138 1199.5 1058.5Q1158 979 1091.5 915.0Q1025 851 948.0 813.0Q871 775 799 775ZM259 -2Q191 -2 132.0 18.1Q73 38 36.5 75.5Q0 113 0 165Q0 210 31.5 229.5Q63 249 94 249Q110 249 127.0 238.0Q144 227 144 203Q144 184 127.5 168.5Q111 153 88 153Q75 153 62.5 155.0Q50 157 40 163V157Q40 90 105.5 58.0Q171 26 267 26Q418 26 581.5 136.5Q745 247 888 472Q932 540 988.0 612.0Q1044 684 1111 763Q1226 895 1328.5 990.0Q1431 1085 1503.0 1136.0Q1575 1187 1595 1187Q1609 1187 1609 1178Q1609 1167 1589 1155Q1536 1120 1498.5 1090.0Q1461 1060 1425.0 1017.5Q1389 975 1342.0 906.5Q1295 838 1223 726Q1049 457 883.0 297.0Q717 137 560.5 67.5Q404 -2 259 -2Z"/><path transform="translate(1127,0)" d="M190 -2Q111 -2 55.5 37.5Q0 77 0 132Q0 178 31.0 196.5Q62 215 93 215Q110 215 126.5 205.0Q143 195 143 170Q143 151 126.0 136.0Q109 121 86 121Q73 121 61.0 122.5Q49 124 39 130V124Q39 81 82.0 52.5Q125 24 198 24Q240 24 279.0 36.0Q318 48 359 68Q411 93 472.0 142.5Q533 192 617.0 283.5Q701 375 819 523Q758 505 712 490Q603 452 498.0 392.5Q393 333 338 250Q334 241 327 241Q320 241 322 249Q323 252 323.5 255.5Q324 259 329 269Q345 303 385.5 337.5Q426 372 475.0 403.0Q524 434 563 454Q608 477 676.0 502.0Q744 527 844 555Q967 722 1073.0 843.5Q1179 965 1241 1029Q1141 967 1073.5 943.5Q1006 920 957 920Q906 920 872.5 945.0Q839 970 839 1019Q839 1069 867.0 1118.1Q895 1167 977 1231Q1015 1262 1025.5 1275.0Q1036 1288 1036 1298Q1036 1328 1004.5 1347.0Q973 1366 905 1366Q831 1366 756.5 1338.5Q682 1311 623 1257Q608 1243 598 1243Q587 1243 587 1253Q587 1258 592.5 1264.0Q598 1270 605 1278Q661 1328 741.0 1357.5Q821 1387 905 1387Q988 1387 1034.0 1356.5Q1080 1326 1080 1273Q1080 1217 1048.5 1163.5Q1017 1110 926 1051Q894 1031 885.0 1020.5Q876 1010 876 996Q876 982 896.5 964.5Q917 947 970 947Q1033 947 1128.5 994.0Q1224 1041 1319 1124Q1411 1206 1472.0 1257.0Q1533 1308 1575.5 1338.5Q1618 1369 1654 1387Q1668 1393 1677.0 1397.0Q1686 1401 1690 1401Q1704 1401 1704 1394Q1704 1392 1683 1379Q1675 1375 1660.0 1365.5Q1645 1356 1610 1330Q1510 1248 1393.0 1099.0Q1276 950 1127 741Q1099 704 1071.0 669.5Q1043 635 1017 602Q1097 623 1193.0 646.5Q1289 670 1404 698Q1416 713 1429.0 728.0Q1442 743 1455 759Q1566 890 1693.5 1007.5Q1821 1125 1944.0 1215.5Q2067 1306 2169.5 1358.0Q2272 1410 2333 1410Q2377 1410 2400.0 1389.5Q2423 1369 2423 1339Q2423 1289 2362.0 1211.0Q2301 1133 2186.5 1044.0Q2072 955 1912.5 869.0Q1753 783 1555 718Q1450 590 1365.0 469.5Q1280 349 1229.5 255.5Q1179 162 1179 115Q1179 66 1198.0 44.5Q1217 23 1263 23Q1337 23 1417.5 80.0Q1498 137 1568.0 240.0Q1638 343 1679 480Q1687 510 1703 510Q1711 510 1714 481Q1718 438 1695.0 376.0Q1672 314 1627.0 248.5Q1582 183 1522.5 126.0Q1463 69 1394.5 33.5Q1326 -2 1255 -2Q1192 -2 1159.0 39.5Q1126 81 1126 127Q1126 222 1179.5 351.5Q1233 481 1379 667Q1288 642 1187.5 617.5Q1087 593 989 568Q834 381 707.0 259.0Q580 137 461 70Q394 31 322.5 14.5Q251 -2 190 -2ZM1585 753Q1754 817 1900.0 903.0Q2046 989 2155.5 1078.0Q2265 1167 2326.5 1241.0Q2388 1315 2388 1355Q2388 1389 2340 1389Q2282 1389 2195.5 1335.5Q2109 1282 2005.5 1191.5Q1902 1101 1794.0 987.0Q1686 873 1585 753Z"/></g><g fill="#a9851c" transform="translate(150.3232,200) scale(0.0254,-0.0254)"><path transform="translate(0,0)" d="M422 -2Q336 -2 272.5 26.0Q209 54 175.0 97.5Q141 141 141 185Q143 222 165.5 246.0Q188 270 225 270Q258 270 273.5 250.0Q289 230 288 211Q288 199 284.0 191.0Q280 183 272 171Q261 155 261 131Q260 107 284.5 82.0Q309 57 347.5 40.5Q386 24 427 24Q565 24 696.5 123.5Q828 223 941.0 404.0Q1054 585 1136 830Q1015 691 910.5 630.0Q806 569 714 569Q591 569 511.5 645.5Q432 722 448 856Q459 964 509.5 1063.5Q560 1163 638.5 1240.5Q717 1318 813.0 1363.0Q909 1408 1012 1408Q1178 1408 1255.5 1306.0Q1333 1204 1316 1025Q1304 895 1252.5 752.5Q1201 610 1116.5 475.5Q1032 341 919.5 231.5Q807 122 673 56Q609 25 545.5 11.5Q482 -2 422 -2ZM712 593Q794 593 880.5 647.0Q967 701 1041.0 788.5Q1115 876 1161.5 977.5Q1208 1079 1210 1173Q1214 1292 1169.5 1335.0Q1125 1378 1032 1378Q967 1378 899.0 1336.0Q831 1294 768.5 1225.0Q706 1156 656.0 1073.0Q606 990 576.0 906.5Q546 823 544 754Q543 685 584.0 639.0Q625 593 712 593Z"/><path transform="translate(1209,0)" d="M422 -2Q336 -2 272.5 26.0Q209 54 175.0 97.5Q141 141 141 185Q143 222 165.5 246.0Q188 270 225 270Q258 270 273.5 250.0Q289 230 288 211Q288 199 284.0 191.0Q280 183 272 171Q261 155 261 131Q260 107 284.5 82.0Q309 57 347.5 40.5Q386 24 427 24Q565 24 696.5 123.5Q828 223 941.0 404.0Q1054 585 1136 830Q1015 691 910.5 630.0Q806 569 714 569Q591 569 511.5 645.5Q432 722 448 856Q459 964 509.5 1063.5Q560 1163 638.5 1240.5Q717 1318 813.0 1363.0Q909 1408 1012 1408Q1178 1408 1255.5 1306.0Q1333 1204 1316 1025Q1304 895 1252.5 752.5Q1201 610 1116.5 475.5Q1032 341 919.5 231.5Q807 122 673 56Q609 25 545.5 11.5Q482 -2 422 -2ZM712 593Q794 593 880.5 647.0Q967 701 1041.0 788.5Q1115 876 1161.5 977.5Q1208 1079 1210 1173Q1214 1292 1169.5 1335.0Q1125 1378 1032 1378Q967 1378 899.0 1336.0Q831 1294 768.5 1225.0Q706 1156 656.0 1073.0Q606 990 576.0 906.5Q546 823 544 754Q543 685 584.0 639.0Q625 593 712 593Z"/><path transform="translate(2418,0)" d="M283 -238Q188 -238 105.0 -208.0Q22 -178 -29.0 -134.0Q-80 -90 -80 -49Q-80 -20 -62.5 -1.0Q-45 18 -17 18Q10 18 27.0 -1.0Q44 -20 44 -57Q44 -83 39 -110Q69 -159 141.0 -187.0Q213 -215 278 -215Q412 -215 539.0 -154.0Q666 -93 767.5 11.0Q869 115 929.0 245.5Q989 376 989 515Q989 562 962.0 586.5Q935 611 891 611Q805 611 715.5 565.0Q626 519 581 453Q574 443 571.5 434.5Q569 426 565 415Q558 394 539 394Q523 394 523 415Q523 427 532.0 443.5Q541 460 551 471Q585 507 619.5 534.5Q654 562 705.0 591.5Q756 621 837 662Q982 736 1066.0 828.0Q1150 920 1185.5 1017.5Q1221 1115 1221 1203Q1221 1307 1177.5 1345.0Q1134 1383 1057 1383Q988 1383 913.0 1342.5Q838 1302 767.0 1235.5Q696 1169 638.5 1090.5Q581 1012 547.0 935.0Q513 858 513 797Q513 760 528.5 735.0Q544 710 586 710Q640 710 704.0 752.0Q768 794 826.5 861.5Q885 929 925.5 1006.0Q966 1083 973 1153Q977 1172 985 1172Q995 1172 995 1149Q995 1067 951.5 984.5Q908 902 841.5 833.5Q775 765 704.0 724.0Q633 683 577 683Q515 683 473.0 721.5Q431 760 431 836Q431 905 468.5 983.5Q506 1062 570.0 1137.5Q634 1213 715.5 1274.5Q797 1336 885.5 1373.0Q974 1410 1060 1410Q1202 1410 1278.0 1348.0Q1354 1286 1354 1159Q1354 1087 1298.5 992.0Q1243 897 1133.0 804.0Q1023 711 857 643Q976 666 1057.0 611.0Q1138 556 1138 435Q1138 360 1093.5 270.0Q1049 180 969.0 90.5Q889 1 781.5 -73.5Q674 -148 547.0 -193.0Q420 -238 283 -238Z"/></g></svg>' + (x ? ' — ' + escHtml(x.subjectName + ' · ' + x.gradeName + ' ' + x.sectionCode) : '') + '</b>' +
        b('open', icon('file') + 'فتح ملف', 'PDF وWord وExcel وPowerPoint وفيديو وصور') + b('yt', '<span style="width:22px;height:22px;border-radius:50%;background:#dc2626;color:#fff;font-size:10px;display:inline-flex;align-items:center;justify-content:center;">▶</span> يوتيوب', 'عرض مقطع يوتيوب') + b('labs', icon('lab') + 'المعامل', 'معامل الفيزياء والكيمياء والأحياء داخل السبورة') + b('graph', '📈 رسم وهندسة', 'رسم الدوال والأشكال الهندسية داخل السبورة') + b('maps', '🌍 الخرائط', 'خرائط سياسية وكرة أرضية وخرائط جوجل') + b('quran', '📖 القرآن', 'مصحف المدينة وتلاوات أئمة الحرمين') + b('english', 'ABC English', 'مساعد اللغة الإنجليزية') + b('desmos', 'Desmos', 'حاسبة ديزموس البيانية في نافذة عائمة') + b('fn', 'ƒ(x)', 'رسم الدوال') +
        b('arabic', '<span style="font-family:\'Noto Naskh Arabic\',Tahoma,serif;font-size:21px;font-weight:700;line-height:1;">ع</span> العربية', 'القراءة والإملاء والإعراب والخط العربي') + b('drill', '🎯 قدرات ونافس', 'مسائل القدرات ونافس مع الشرح') +
        b('prev', '‹', 'الصفحة السابقة') + '<span data-page style="flex:none;font-weight:800;font-size:13px;min-width:44px;text-align:center;"></span>' + b('next', '›', 'الصفحة التالية') + b('add', '＋', 'صفحة جديدة') +
        b('full', '⛶', 'ملء الشاشة') + b('close', '✕', 'إغلاق السبورة') + '</div>' +
      '<div data-stage style="flex:1;position:relative;overflow:hidden;touch-action:none;"><canvas data-bgc style="position:absolute;inset:0;"></canvas><canvas data-ink style="position:absolute;inset:0;"></canvas><canvas data-top style="position:absolute;inset:0;pointer-events:none;"></canvas></div>' +
      '<div style="' + bar + 'justify-content:center;border-top:1px solid ' + p.borderSoft + ';">' +
        tl('select', 'select', 'تحديد ونقل وتكبير') + tl('pan', 'hand', 'تحريك السبورة') + b('zout', '−', 'تصغير السبورة') + b('zfit', '<span data-zoom>100%</span>', 'الحجم الأصلي') + b('zin', '＋', 'تكبير السبورة') + tl('pen', 'pen', 'قلم') + tl('hl', 'hl', 'تظليل') + tl('er', 'er', 'ممحاة') + tl('line', 'line', 'خط مستقيم') + tl('text', 'text', 'نص') +
        ic('shapes', 'shape', 'الأشكال والمجسمات', ' data-t="shape"') +
        '<button type="button" data-b="colors" title="اللون" aria-label="اللون" style="' + css + '"><span data-dot style="width:22px;height:22px;border-radius:50%;box-shadow:0 0 0 1px #94a3b8;"></span></button>' +
        b('sizes', '<span data-size style="font-weight:900;">' + board.size + '</span><span style="font-size:10px;">سُمك</span>', 'حجم خط القلم') +
        ic('undo', 'undo', 'تراجع') + ic('redo', 'redo', 'إعادة') + ic('play', 'play', 'تشغيل الكتابة') +
        ic('geo', 'geo', 'الأدوات الهندسية', ' data-t="compass"') + ic('calc', 'calc', 'الآلة الحاسبة') + ic('spot', 'spot', 'تسليط الضوء') + ic('mag', 'mag', 'المجهر') + ic('wheel', 'wheel', 'عجلة الاختيار') +
        ic('img', 'img', 'إدراج صورة') + ic('bgs', 'bg', 'خلفية السبورة') + ic('save', 'save', 'حفظ الصفحة صورة') + b('pdf', 'PDF', 'تصدير كل صفحات السبورة ملف PDF') +
        (window.MediaRecorder && HTMLCanvasElement.prototype.captureStream ? ic('rec', 'rec', 'تسجيل فيديو') : '') + ic('clear', 'clear', 'مسح الصفحة') +
        '<input type="file" accept=".pdf,.docx,.xlsx,.xls,.csv,.pptx,.txt,image/*,video/*,audio/*" data-file style="display:none;"></div>';
    document.body.appendChild(root);
    if (window.matchMedia('(max-width:760px),(max-height:520px)').matches) groupTools(root, p, css);
    oneRow(root);
    const q = (s) => root.querySelector(s), stage = q('[data-stage]'), bgc = q('[data-bgc]'), ink = q('[data-ink]'), top = q('[data-top]'), g = ink.getContext('2d'), tg = top.getContext('2d'), dpr = Math.min(2, window.devicePixelRatio || 1);
    const view = { k: 1, x: 0, y: 0 }, tools = [], fingers = new Map();
    let pinch = null, W = 0, H = 0, cur = null, anim = 0, rec = null, recT = 0, sel = [], drag = null, spot = null, mag = null;
    const page = () => board.pages[board.i];
    const snap = () => { const h = board.hist[board.i]; h.push(page().map(cloneItem)); if (h.length > 60) h.shift(); board.fwd[board.i] = []; };
    const commit = (it) => { snap(); page().push(it); };
    const note = (m) => { const n = document.createElement('div'); n.textContent = m; n.style.cssText = 'position:absolute;top:60px;left:50%;transform:translateX(-50%);background:' + p.brandDark + ';color:#fff;border-radius:9px;padding:8px 16px;font-size:13px;font-weight:700;z-index:9;white-space:nowrap;'; root.appendChild(n); setTimeout(() => n.remove(), 2600); };
    const selBox = () => { if (!sel.length) return null; const bs = sel.map(itemBox); return [Math.min(...bs.map(v => v[0])) - 6, Math.min(...bs.map(v => v[1])) - 6, Math.max(...bs.map(v => v[2])) + 6, Math.max(...bs.map(v => v[3])) + 6]; };
    const scale = (c) => c.setTransform(dpr * view.k, 0, 0, dpr * view.k, dpr * view.x, dpr * view.y);
    const sx = (px) => px * view.k + view.x, sy = (py) => py * view.k + view.y;
    const overlay = () => {
      tg.setTransform(1, 0, 0, 1, 0, 0); tg.clearRect(0, 0, top.width, top.height); scale(tg);
      const box = drag && drag.mode === 'marq' ? [Math.min(drag.x, drag.X), Math.min(drag.y, drag.Y), Math.max(drag.x, drag.X), Math.max(drag.y, drag.Y)] : selBox();
      if (box) { tg.strokeStyle = p.brand; tg.lineWidth = 1.5; tg.setLineDash([7, 5]); tg.strokeRect(box[0], box[1], box[2] - box[0], box[3] - box[1]); tg.setLineDash([]); if (sel.length) { tg.fillStyle = p.brand; tg.fillRect(box[2] - 9, box[3] - 9, 18, 18); } }
      let m = root.querySelector('[data-selbar]');
      if (!sel.length || drag) { if (m) m.remove(); return; }
      if (!m) { m = document.createElement('div'); m.dataset.selbar = '1'; m.style.cssText = 'position:absolute;display:flex;gap:4px;background:#fff;border:1px solid ' + p.border + ';border-radius:12px;padding:4px;box-shadow:0 6px 18px rgba(15,23,42,.18);z-index:4;'; m.innerHTML = b('dup', 'نسخ', 'نسخ المحدد') + b('snip', 'قص كصورة', 'قص الجزء المحدد صورة') + b('del', 'حذف', 'حذف المحدد'); stage.appendChild(m); }
      m.style.left = Math.max(4, Math.min(W - 230, sx(box[0]))) + 'px'; m.style.top = Math.max(4, sy(box[1]) - 56) + 'px';
    };
    const render = () => { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, ink.width, ink.height); scale(g); page().forEach(it => drawItem(g, it)); if (cur) drawItem(g, cur); overlay(); };
    const stop = () => { if (anim) { cancelAnimationFrame(anim); anim = 0; } if (player) { player.bar.remove(); player = null; render(); mark(); } };
    const closeMenu = () => { const m = root.querySelector('[data-menu]'); if (m) { m.remove(); return m.dataset.menu; } return ''; };
    // قائمة منبثقة فوق الزر
    const menu = (btn, id, html) => {
      if (closeMenu() === id) return;
      const m = document.createElement('div'); m.dataset.menu = id;
      m.style.cssText = 'position:absolute;display:flex;flex-direction:column;gap:4px;background:#fff;border:1px solid ' + p.border + ';border-radius:12px;padding:6px;box-shadow:0 10px 30px rgba(15,23,42,.22);z-index:8;max-height:65%;overflow-y:auto;';
      m.innerHTML = html; root.appendChild(m);
      const r = btn.getBoundingClientRect(), R = root.getBoundingClientRect();
      m.style.left = Math.max(6, Math.min(R.width - m.offsetWidth - 6, r.left - R.left + r.width / 2 - m.offsetWidth / 2)) + 'px';
      if (r.top - R.top < R.height / 2) m.style.top = (r.bottom - R.top + 6) + 'px'; else m.style.bottom = (R.bottom - r.top + 6) + 'px';
    };
    const mark = () => {
      root.querySelectorAll('[data-t]').forEach(el => { const t = el.dataset.t; const on = t === board.tool || (t === 'shape' && board.tool === 'shape'); el.style.background = on ? p.brand : '#fff'; el.style.color = on ? '#fff' : '#1f2937'; });
      [['spot', spot], ['mag', mag]].forEach(([n, v]) => { const el = q('[data-b="' + n + '"]'); el.style.background = v ? p.brand : '#fff'; el.style.color = v ? '#fff' : '#1f2937'; });
      q('[data-dot]').style.background = board.color;
      q('[data-size]').textContent = board.size;
      q('[data-page]').textContent = (board.i + 1) + ' / ' + board.pages.length;
      ink.style.cursor = board.tool === 'select' ? 'default' : board.tool === 'text' ? 'text' : 'crosshair';
      let er = stage.querySelector('[data-erbar]');
      if (board.tool !== 'er') { if (er) er.remove(); }
      else {
        if (!er) { er = document.createElement('div'); er.dataset.erbar = '1'; er.style.cssText = 'position:absolute;bottom:10px;left:50%;transform:translateX(-50%);display:flex;gap:6px;align-items:center;background:#fff;border:1px solid ' + p.border + ';border-radius:99px;padding:6px 12px;box-shadow:0 8px 24px rgba(15,23,42,.2);z-index:7;'; stage.appendChild(er); }
        er.innerHTML = '<b style="font-size:12px;color:#334155;">الممحاة</b>' + [[14, 'صغيرة', 14], [34, 'متوسطة', 24], [72, 'كبيرة', 34]].map(z => '<button type="button" data-b="esize" data-v="' + z[0] + '" title="' + z[1] + '" aria-label="ممحاة ' + z[1] + '" style="width:44px;height:44px;flex:none;padding:0;box-sizing:border-box;border-radius:50%;border:2px solid ' + (board.esize === z[0] ? p.brand : 'transparent') + ';background:' + (board.esize === z[0] ? '#e0f2fe' : '#fff') + ';display:flex;align-items:center;justify-content:center;cursor:pointer;"><span style="display:block;flex:none;width:' + z[2] + 'px;height:' + z[2] + 'px;border-radius:50%;background:#64748b;"></span></button>').join('');
        // مؤشر دائري بحجم الممحاة الفعلي
        const d = Math.max(8, Math.min(120, Math.round(board.esize * view.k)));
        ink.style.cursor = 'url("data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="' + (d + 2) + '" height="' + (d + 2) + '"><circle cx="' + (d / 2 + 1) + '" cy="' + (d / 2 + 1) + '" r="' + d / 2 + '" fill="rgba(148,163,184,.25)" stroke="#334155"/></svg>') + '") ' + Math.round(d / 2 + 1) + ' ' + Math.round(d / 2 + 1) + ', crosshair';
      }
    };
    const paintView = () => {
      viewRect = [-view.x / view.k, -view.y / view.k, (W - view.x) / view.k, (H - view.y) / view.k];
      if (board.pages.every(a => !a.length) && view.k === 1 && !view.x && !view.y) board.o = null;
      const bg = bgc.getContext('2d'); scale(bg); paintBg(bg, ...viewRect); render();
      tools.forEach(t => t.place());
      const z = q('[data-zoom]'); if (z) z.textContent = Math.round(view.k * 100) + '%';
    };
    const size = () => {
      W = stage.clientWidth; H = stage.clientHeight;
      [bgc, ink, top].forEach(c => { c.width = W * dpr; c.height = H * dpr; c.style.width = W + 'px'; c.style.height = H + 'px'; });
      paintView();
    };
    const zoomTo = (k, cx, cy) => {
      k = Math.max(0.25, Math.min(5, k)); cx = cx === undefined ? W / 2 : cx; cy = cy === undefined ? H / 2 : cy;
      view.x = cx - (cx - view.x) * k / view.k; view.y = cy - (cy - view.y) * k / view.k; view.k = k; paintView();
    };
    const resetView = () => { view.k = 1; view.x = 0; view.y = 0; paintView(); };
    const at = (e) => { const r = ink.getBoundingClientRect(); return [Math.round((e.clientX - r.left - view.x) / view.k), Math.round((e.clientY - r.top - view.y) / view.k)]; };
    // القلم الذي يبدأ قرب حافة أداة هندسية يرسم خطًا مستقيمًا عليها
    const snapEdge = (px, py) => {
      for (const t of tools) {
        const s = t.st.s * view.k, c = Math.cos(t.st.a), n = Math.sin(t.st.a);
        const scr = (p) => [t.st.x * 1 + (p[0] * c - p[1] * n) * s, t.st.y * 1 + (p[0] * n + p[1] * c) * s];
        for (const ed of t.edges) {
          const a = scr(ed[0]), b2 = scr(ed[1]), dx = b2[0] - a[0], dy = b2[1] - a[1], L2 = dx * dx + dy * dy;
          const u = ((sx(px) - a[0]) * dx + (sy(py) - a[1]) * dy) / L2, dist = Math.abs((sx(px) - a[0]) * dy - (sy(py) - a[1]) * dx) / Math.sqrt(L2);
          if (dist > 18 || u < -0.03 || u > 1.03) continue;
          return (nx, ny) => { const v = ((sx(nx) - a[0]) * dx + (sy(ny) - a[1]) * dy) / L2; return [(a[0] + v * dx - view.x) / view.k, (a[1] + v * dy - view.y) / view.k]; };
        }
      }
      return null;
    };
    ink.addEventListener('pointerdown', (e) => {
      if (player) return player.toggle(); // لمس السبورة أثناء التشغيل: إيقاف أو متابعة
      closeMenu();
      fingers.set(e.pointerId, [e.clientX, e.clientY]);
      if (fingers.size === 2) { cur = null; drag = null; const v = Array.from(fingers.values()); pinch = { d: Math.hypot(v[0][0] - v[1][0], v[0][1] - v[1][1]), m: [(v[0][0] + v[1][0]) / 2, (v[0][1] + v[1][1]) / 2] }; return render(); }
      const [px, py] = at(e), tool = board.tool;
      if (tool === 'pan') { ink.setPointerCapture(e.pointerId); drag = { mode: 'pan', cx: e.clientX, cy: e.clientY }; return; }
      if (tool === 'text') {
        e.preventDefault();
        const ta = document.createElement('textarea');
        ta.dir = 'rtl'; ta.placeholder = 'اكتب ثم المس خارج المربع';
        const left = Math.max(0, sx(px) - 280);
        ta.style.cssText = 'position:absolute;left:' + left + 'px;top:' + sy(py) + 'px;width:280px;height:80px;border:2px dashed ' + p.brand + ';background:rgba(255,255,255,.95);color:#1f2937;font:700 16px Tajawal,Tahoma,sans-serif;z-index:5;';
        const x2 = (left + 280 - view.x) / view.k;
        ta.addEventListener('blur', () => { if (ta.value.trim()) commit({ t: 'text', c: board.color, w: board.size, x: x2, y: py, s: ta.value.trim() }); ta.remove(); render(); });
        stage.appendChild(ta); setTimeout(() => ta.focus(), 0);
        return;
      }
      ink.setPointerCapture(e.pointerId);
      if (tool === 'select') {
        const box = selBox();
        if (box && Math.abs(px - box[2]) < 18 && Math.abs(py - box[3]) < 18) { snap(); drag = { mode: 'size', box, base: sel.map(cloneItem) }; }
        else if (box && px >= box[0] && px <= box[2] && py >= box[1] && py <= box[3]) { snap(); drag = { mode: 'move', x: px, y: py }; }
        else { sel = []; drag = { mode: 'marq', x: px, y: py, X: px, Y: py }; }
        return overlay();
      }
      const lock = tool === 'pen' ? snapEdge(px, py) : null;
      if (tool === 'shape' || tool === 'line' || tool === 'compass') cur = { t: tool === 'shape' ? board.shape : tool, c: board.color, w: board.size, x: px, y: py, X: px, Y: py };
      else cur = { t: tool, c: board.color, w: tool === 'er' ? board.esize / 9 : board.size, p: [lock ? lock(px, py) : [px, py]] };
      drag = lock ? { mode: 'ruler', lock } : null;
      render();
    });
    ink.addEventListener('pointermove', (e) => {
      if (fingers.has(e.pointerId)) fingers.set(e.pointerId, [e.clientX, e.clientY]);
      if (pinch) {
        if (fingers.size < 2) return;
        const v = Array.from(fingers.values()), d2 = Math.hypot(v[0][0] - v[1][0], v[0][1] - v[1][1]), m = [(v[0][0] + v[1][0]) / 2, (v[0][1] + v[1][1]) / 2], r = stage.getBoundingClientRect();
        view.x += m[0] - pinch.m[0]; view.y += m[1] - pinch.m[1];
        zoomTo(view.k * d2 / Math.max(1, pinch.d), m[0] - r.left, m[1] - r.top);
        pinch = { d: d2, m }; return;
      }
      if (drag && drag.mode === 'pan') { view.x += e.clientX - drag.cx; view.y += e.clientY - drag.cy; drag.cx = e.clientX; drag.cy = e.clientY; return paintView(); }
      const [px, py] = at(e);
      if (drag && drag.mode === 'move') { sel.forEach(it => mapItem(it, v => v + px - drag.x, v => v + py - drag.y, 1)); drag.x = px; drag.y = py; return render(); }
      if (drag && drag.mode === 'size') {
        const [x0, y0, x1, y1] = drag.box, k = Math.max(0.15, Math.max((px - x0) / Math.max(20, x1 - x0), (py - y0) / Math.max(20, y1 - y0)));
        sel.forEach((it, n) => { Object.assign(it, cloneItem(drag.base[n])); mapItem(it, v => x0 + (v - x0) * k, v => y0 + (v - y0) * k, k); });
        return render();
      }
      if (drag && drag.mode === 'marq') { drag.X = px; drag.Y = py; return overlay(); }
      if (!cur) return;
      if (cur.p) { if (drag && drag.mode === 'ruler') cur.p = [cur.p[0], drag.lock(px, py)]; else cur.p.push([px, py]); }
      else { cur.X = px; cur.Y = py; }
      render();
    });
    const up = (e) => {
      fingers.delete(e.pointerId);
      if (pinch) { if (!fingers.size) pinch = null; cur = null; drag = null; return render(); }
      if (drag && drag.mode === 'marq') {
        const a = Math.min(drag.x, drag.X), c = Math.max(drag.x, drag.X), bb = Math.min(drag.y, drag.Y), d = Math.max(drag.y, drag.Y);
        sel = page().filter(it => { if (it.t === 'er' || it.t === 'fn') return false; const v = itemBox(it); return v[0] <= c && v[2] >= a && v[1] <= d && v[3] >= bb; });
      }
      drag = null;
      if (cur && (cur.p || Math.abs(cur.X - cur.x) + Math.abs(cur.Y - cur.y) > 6)) commit(cur);
      cur = null; render();
    };
    ink.addEventListener('pointerup', up); ink.addEventListener('pointercancel', up);

    // تسليط الضوء والمجهر يتبعان المؤشر
    const follow = (e) => {
      const r = stage.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
      if (spot) spot.el.style.background = 'radial-gradient(circle ' + spot.r + 'px at ' + px + 'px ' + py + 'px, transparent 98%, rgba(2,6,23,.93) 100%)';
      if (mag) {
        const c = mag.getContext('2d'), R = 110, Z = 2.5;
        mag.style.left = (px - R) + 'px'; mag.style.top = (py - R) + 'px'; mag.style.display = 'block';
        c.clearRect(0, 0, 440, 440);
        [bgc, ink].forEach(src => c.drawImage(src, (px - R / Z) * dpr, (py - R / Z) * dpr, 2 * R / Z * dpr, 2 * R / Z * dpr, 0, 0, 440, 440));
      }
    };
    stage.addEventListener('pointermove', follow); stage.addEventListener('pointerdown', follow);
    stage.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (spot) { spot.r = Math.max(50, Math.min(500, spot.r - Math.sign(e.deltaY) * 20)); return follow(e); }
      const r = stage.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey) zoomTo(view.k * (e.deltaY < 0 ? 1.1 : 1 / 1.1), e.clientX - r.left, e.clientY - r.top);
      else { view.x -= e.deltaX; view.y -= e.deltaY; paintView(); }
    }, { passive: false });

    // المسطرة والمنقلة والمثلثان: تُسحب وتُدار وتُكبَّر وتُصغَّر
    const dropTool = (t) => { t.el.remove(); tools.splice(tools.indexOf(t), 1); };
    function tool3(kind) {
      const old = tools.find(t => t.kind === kind);
      if (old) return dropTool(old);
      const el = document.createElement('div'); el.dataset.geo = kind;
      const spot0 = { ruler: [0.5, 0.82], prot: [0.3, 0.55], tri45: [0.55, 0.55], tri30: [0.12, 0.45] }[kind];
      const st = { x: kind === 'ruler' ? Math.max(20, W / 2 - 8 * CM * view.k) : Math.max(kind === 'prot' ? 200 : 20, W * spot0[0]), y: H * spot0[1], a: 0, s: 1 };
      let svg = '', edges = [];
      const handle = (cx, cy, k, txt) => '<g data-h="' + k + '" style="cursor:pointer;pointer-events:auto;"><circle cx="' + cx + '" cy="' + cy + '" r="14" fill="#fff" stroke="#0284c7" stroke-width="2"/><text x="' + cx + '" y="' + (cy + 5) + '" text-anchor="middle" font-size="15" fill="#0369a1" style="user-select:none;">' + txt + '</text></g>';
      const body = 'fill="rgba(186,230,253,.6)" stroke="#0284c7" style="cursor:move;pointer-events:auto;"';
      const ticks = (cm, flip) => { let t = ''; for (let mm = 0; mm <= cm * 10; mm++) { const xx = mm * CM / 10, len = mm % 10 === 0 ? 14 : mm % 5 === 0 ? 10 : 5; t += '<path d="M' + xx + ' 0v' + flip * len + '" stroke="#334155"/>'; if (mm % 10 === 0) t += '<text x="' + xx + '" y="' + (flip > 0 ? 27 : -18) + '" font-size="10" text-anchor="middle" fill="#1f2937">' + mm / 10 + '</text>'; } return t; };
      if (kind === 'ruler') {
        const len = 16 * CM; edges = [[[0, 0], [len, 0]]];
        svg = '<rect data-h="move" x="-10" y="0" width="' + (len + 20) + '" height="56" rx="6" ' + body + '/>' + ticks(16, 1) + handle(len - 70, 42, 'rot', '⟳') + handle(len - 20, 42, 'size', '⤢') + handle(20, 42, 'x', '×');
      } else if (kind === 'tri45' || kind === 'tri30') {
        const h = (kind === 'tri45' ? 9 : 7) * CM, w = kind === 'tri45' ? h : h * Math.sqrt(3); edges = [[[0, 0], [w, 0]], [[0, 0], [0, -h]], [[w, 0], [0, -h]]];
        const ang = kind === 'tri45' ? ['45°', '45°'] : ['30°', '60°'];
        svg = '<path data-h="move" d="M0 0H' + w + 'L0 ' + -h + 'Z" ' + body + '/>' + ticks(Math.floor(w / CM), -1) + '<path d="M0 -16h16v16" fill="none" stroke="#334155"/>' +
          '<text x="' + (w * 0.74) + '" y="-32" font-size="12" fill="#1f2937">' + ang[0] + '</text><text x="26" y="' + (-h * 0.72) + '" font-size="12" fill="#1f2937">' + ang[1] + '</text>' +
          handle(w * 0.2, -h * 0.28, 'x', '×') + handle(w * 0.36, -h * 0.28, 'rot', '⟳') + handle(w * 0.52, -h * 0.28, 'size', '⤢');
      } else {
        const R = 190; edges = [[[-R, 0], [R, 0]]]; let t = '';
        for (let d = 0; d <= 180; d += 2) { const a = d * Math.PI / 180, c = Math.cos(a), n = -Math.sin(a), l = d % 10 === 0 ? 14 : 7; t += '<path d="M' + c * R + ' ' + n * R + 'L' + c * (R - l) + ' ' + n * (R - l) + '" stroke="#334155"/>'; if (d % 10 === 0) t += '<text x="' + c * (R - 26) + '" y="' + (n * (R - 26) + 4) + '" font-size="10" text-anchor="middle" fill="#1f2937">' + d + '</text>'; }
        svg = '<path data-h="move" d="M' + -R + ' 0A' + R + ' ' + R + ' 0 0 1 ' + R + ' 0L' + R + ' 14L' + -R + ' 14Z" ' + body + '/>' + t + '<path d="M-10 0h20M0 -10v10" stroke="#d92d20" stroke-width="2"/>' + handle(0, -100, 'size', '⤢') + handle(0, -65, 'rot', '⟳') + handle(0, -30, 'x', '×');
      }
      el.innerHTML = '<svg width="1" height="1" style="display:block;overflow:visible;">' + svg + '</svg>';
      const t = { kind, el, st, edges, place: () => { el.style.cssText = 'position:absolute;left:0;top:0;transform-origin:0 0;transform:translate(' + st.x + 'px,' + st.y + 'px) rotate(' + st.a + 'rad) scale(' + st.s * view.k + ');pointer-events:none;z-index:3;touch-action:none;'; } };
      t.place(); stage.appendChild(el); tools.push(t);
      let d = null;
      el.addEventListener('pointerdown', (e) => {
        const h = e.target.closest('[data-h]'); if (!h) return;
        e.stopPropagation();
        if (h.dataset.h === 'x') return dropTool(t);
        const r = stage.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
        d = { k: h.dataset.h, mx, my, x: st.x, y: st.y, a: st.a, s: st.s, from: Math.atan2(my - st.y, mx - st.x), far: Math.max(20, Math.hypot(mx - st.x, my - st.y)) };
        el.setPointerCapture(e.pointerId);
      });
      el.addEventListener('pointermove', (e) => {
        if (!d) return;
        const r = stage.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
        if (d.k === 'move') { st.x = d.x + mx - d.mx; st.y = d.y + my - d.my; }
        else if (d.k === 'size') st.s = Math.max(0.3, Math.min(3.5, d.s * Math.hypot(mx - st.x, my - st.y) / d.far));
        else { const a = d.a + Math.atan2(my - st.y, mx - st.x) - d.from, deg = a * 180 / Math.PI, near = Math.round(deg / 15) * 15; st.a = (Math.abs(deg - near) < 3 ? near : deg) * Math.PI / 180; }
        t.place();
      });
      el.addEventListener('pointerup', () => { d = null; });
    }

    // ---------- الآلة العلمية المتقدمة ----------
    const calc = { v: '', deg: true, out: '', html: '', note: '', dec: false, ex: null, ev: {}, frac: false, vars: { Ans: 0, A: 0, B: 0, C: 0, D: 0, E: 0, F: 0, M: 0 }, tab: 'calc' };
    const val = (s) => { const v = mathEval(s, calc.vars, calc.deg); if (!isFinite(v)) throw new Error('math'); return v; };
    const nice = (v) => cleanNum(Math.abs(v - Math.round(v)) < 1e-9 ? Math.round(v) : v);
    const errText = (x) => x.message === 'syntax' ? 'Syntax ERROR' : 'Math ERROR';
    const exVars = () => { const o = {}; Object.keys(calc.vars).forEach(k => { const v = calc.vars[k]; if (calc.ev[k] && Math.abs(EX.value(calc.ev[k]) - v) < 1e-9) o[k] = calc.ev[k]; else if (Number.isInteger(v) && Math.abs(v) < 1e12) o[k] = EX.num(v); }); return o; };
    const tryExact = (src, extra) => { try { return EX.evaluate(src, Object.assign(exVars(), extra), calc.deg); } catch (e) { return null; } };
    // رسم الناتج على السبورة بصورة كسر وجذور
    const exactImage = (label, ex, color) => {
      const S = 3, f = '700 ' + 30 * S + 'px Tahoma', cv = document.createElement('canvas'), g = cv.getContext('2d');
      const s = EX.show(ex, r => '\u0001' + r + '\u0002');
      const pieces = (t) => t.split(/(\u0001\d+\u0002)/).filter(Boolean).map(x => x[0] === '\u0001' ? { root: x.slice(1, -1) } : { t: x });
      g.font = f;
      const width = (list) => list.reduce((w, q) => w + (q.root ? g.measureText('√' + q.root).width + 4 * S : g.measureText(q.t).width), 0);
      const top = pieces(s.num), bot = pieces(s.den), head = '‎' + label + ' = ' + s.sign, hw = g.measureText(head).width, fw = Math.max(width(top), width(bot)) + 16 * S;
      cv.width = Math.ceil(hw + fw + 12 * S); cv.height = (s.den ? 100 : 52) * S;
      const mid = cv.height / 2;
      g.font = f; g.fillStyle = g.strokeStyle = color; g.textBaseline = 'middle'; g.textAlign = 'left'; g.direction = 'ltr'; g.lineWidth = 2.4 * S;
      g.fillText(head, 4 * S, mid);
      const line = (list, y) => { let x = 4 * S + hw + (fw - width(list)) / 2; list.forEach(q => { if (!q.root) { g.fillText(q.t, x, y); x += g.measureText(q.t).width; return; } const a = g.measureText('√').width, b = g.measureText(q.root).width; g.fillText('√' + q.root, x + 2 * S, y); g.beginPath(); g.moveTo(x + 2 * S + a - S, y - 17 * S); g.lineTo(x + 2 * S + a + b + S, y - 17 * S); g.stroke(); x += a + b + 4 * S; }); };
      line(top, s.den ? mid - 24 * S : mid);
      if (s.den) { g.beginPath(); g.moveTo(4 * S + hw, mid); g.lineTo(4 * S + hw + fw, mid); g.stroke(); line(bot, mid + 26 * S); }
      return { src: cv.toDataURL('image/png'), w: cv.width / S, h: cv.height / S };
    };
    // معادلات الدرجة الثانية والثالثة والأنظمة الخطية
    function solveQuad(a, b, c) {
      if (!a) return b ? ['x = ' + nice(-c / b)] : ['لا توجد معادلة'];
      const D = b * b - 4 * a * c, re = -b / (2 * a), im = Math.sqrt(Math.abs(D)) / (2 * Math.abs(a));
      const head = 'المميز = ' + nice(D);
      try {
        const A = EX.evaluate(String(a), {}, true), B = EX.evaluate(String(b), {}, true), C = EX.evaluate(String(c), {}, true), two = EX.mul(EX.num(2), A);
        const Dx = EX.sub(EX.mul(B, B), EX.mul(EX.num(4), EX.mul(A, C))), r = EX.sqrt(D < 0 ? EX.neg(Dx) : Dx), x0 = EX.div(EX.neg(B), two);
        const h = 'المميز = ' + EX.text(Dx);
        if (!D) return [h, 'x = ' + EX.text(x0)];
        if (D > 0) return [h, 'x₁ = ' + EX.text(EX.div(EX.add(EX.neg(B), r), two)), 'x₂ = ' + EX.text(EX.div(EX.sub(EX.neg(B), r), two))];
        const im2 = EX.text(EX.div(r, EX.mul(EX.num(2), Math.abs(a) === a ? A : EX.neg(A))));
        return [h, 'x₁ = ' + EX.text(x0) + ' + (' + im2 + ') i', 'x₂ = ' + EX.text(x0) + ' − (' + im2 + ') i'];
      } catch (e) {}
      if (D > 0) return [head, 'x₁ = ' + nice((-b + Math.sqrt(D)) / (2 * a)), 'x₂ = ' + nice((-b - Math.sqrt(D)) / (2 * a))];
      if (!D) return [head, 'x = ' + nice(re)];
      return [head, 'x₁ = ' + nice(re) + ' + ' + nice(im) + ' i', 'x₂ = ' + nice(re) + ' − ' + nice(im) + ' i'];
    }
    function solveCubic(a, b, c, d) {
      if (!a) return solveQuad(b, c, d);
      const f = (v) => a * v.x ** 3 + b * v.x ** 2 + c * v.x + d, M = 1 + Math.max(Math.abs(b), Math.abs(c), Math.abs(d)) / Math.abs(a);
      let lo = -M, hi = M;
      for (let i = 0; i < 100; i++) { const m = (lo + hi) / 2; if (f({ x: lo }) * f({ x: m }) <= 0) hi = m; else lo = m; }
      const r = (lo + hi) / 2, q = solveQuad(a, b + a * r, c + (b + a * r) * r);
      return ['x₁ = ' + nice(Math.round(r * 1e9) / 1e9)].concat(q.slice(1).map((t, i) => t.replace(/x[₁₂]? =/, 'x' + '₂₃'[i] + ' =')));
    }
    function solveSystem(M) {
      const n = M.length;
      for (let c = 0; c < n; c++) {
        let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
        if (Math.abs(M[p][c]) < 1e-12) return ['لا يوجد حل وحيد'];
        [M[c], M[p]] = [M[p], M[c]];
        for (let r = 0; r < n; r++) if (r !== c) { const k = M[r][c] / M[c][c]; M[r] = M[r].map((v, j) => v - k * M[c][j]); }
      }
      return M.map((row, i) => 'xyz'[i] + ' = ' + nice(row[n] / row[i]));
    }
    function stats(text) {
      const a = text.split(/[\s,،؛;]+/).filter(Boolean).map(val);
      if (!a.length) return ['أدخل القيم'];
      const n = a.length, sum = a.reduce((p, v) => p + v, 0), mean = sum / n, so = a.reduce((p, v) => p + (v - mean) ** 2, 0), srt = a.slice().sort((p, v) => p - v);
      const freq = {}; a.forEach(v => { freq[v] = (freq[v] || 0) + 1; }); const top = Math.max(...Object.values(freq));
      return ['n = ' + n, 'المجموع = ' + nice(sum), 'المتوسط = ' + nice(mean), 'الوسيط = ' + nice(n % 2 ? srt[(n - 1) / 2] : (srt[n / 2 - 1] + srt[n / 2]) / 2), 'المنوال = ' + (top > 1 ? Object.keys(freq).filter(k => freq[k] === top).join('، ') : 'لا يوجد'),
        'المدى = ' + nice(srt[n - 1] - srt[0]), 'σx = ' + nice(Math.sqrt(so / n)), 'sx = ' + (n > 1 ? nice(Math.sqrt(so / (n - 1))) : '—'), 'Σx² = ' + nice(a.reduce((p, v) => p + v * v, 0))];
    }
    const toBoard = (text) => { commit({ t: 'text', c: board.color, w: board.size, x: Math.round((W * 0.6 - view.x) / view.k), y: Math.round((40 - view.y) / view.k), s: '‎' + text }); render(); };
    function calculator() {
      const c = document.createElement('div'); c.dir = 'ltr';
      c.style.cssText = '--kh:' + Math.max(23, Math.min(33, Math.floor((root.clientHeight - 340) / 17))) + 'px;background:#0f2a43;padding:8px 10px;min-height:100%;box-sizing:border-box;color:#e2e8f0;';
      const w = panel(root, 'calc', 'الآلة العلمية المتقدمة', c, { w: 370, h: 700, dx: -10000, scale: true });
      if (!w) return;
      w.style.left = '12px';
      const tabs = [['calc', 'حساب'], ['eq', 'معادلات'], ['table', 'جدول'], ['stat', 'إحصاء']];
      const kb = (k, label, bg, fg) => '<button type="button" data-k="' + k + '" style="border:0;border-radius:7px;height:var(--kh);min-width:0;font:700 12.5px Tahoma;cursor:pointer;background:' + (bg || '#1e4a6d') + ';color:' + (fg || '#fff') + ';">' + (label || k) + '</button>';
      const inp = 'border:1px solid #64748b;border-radius:7px;padding:6px;font:600 14px monospace;min-width:0;width:100%;box-sizing:border-box;';
      const sci = ['MODEDEG', 'sin(', 'cos(', 'tan(', 'asin(', 'acos(', 'atan(', 'sinh(', 'cosh(', 'tanh(', '^2', '^(', '√(', 'cbrt(', '^(-1)', 'log(', 'ln(', 'exp(', '10^(', 'abs(', '!', 'nCr', 'nPr', '%', 'FRAC', 'int(', 'diff(', 'sum(', 'SOLVE', ',', '(', ')', 'π', 'e', 'x'];
      const names = { 'sin(': 'sin', 'cos(': 'cos', 'tan(': 'tan', 'asin(': 'sin⁻¹', 'acos(': 'cos⁻¹', 'atan(': 'tan⁻¹', 'sinh(': 'sinh', 'cosh(': 'cosh', 'tanh(': 'tanh', '^2': 'x²', '^(': 'xⁿ', '√(': '√', 'cbrt(': '∛', '^(-1)': 'x⁻¹', 'log(': 'log', 'ln(': 'ln', 'exp(': 'eˣ', '10^(': '10ˣ', 'abs(': 'Abs', '!': 'x!', FRAC: 'a b/c', 'int(': '∫dx', 'diff(': 'd/dx', 'sum(': 'Σ' };
      const main = ['7', '8', '9', 'DEL', 'AC', '4', '5', '6', '×', '÷', '1', '2', '3', '+', '−', '0', '.', '×10^', 'Ans', '='];
      const html = {
        calc: '<div style="background:#dbeafe;border-radius:10px;padding:6px 8px;color:#0f172a;position:sticky;top:0;z-index:2;"><input data-in style="width:100%;border:0;background:transparent;font:600 15px monospace;outline:0;"><div data-out style="text-align:right;font:800 22px monospace;min-height:30px;overflow:auto;white-space:nowrap;"></div><div data-note style="font:600 11.5px Tahoma;color:#334155;max-height:96px;overflow:auto;line-height:1.7;"></div></div>' +
          '<div style="display:grid;grid-template-columns:repeat(5,1fr);gap:4px;margin-top:8px;">' + sci.map(k => k === 'MODEDEG' ? kb('DEG', calc.deg ? 'DEG' : 'RAD', '#7c3aed') : kb(k, names[k], k === 'SOLVE' ? '#1d8354' : '')).join('') + '</div>' +
          '<div style="display:grid;grid-template-columns:repeat(6,1fr);gap:4px;margin-top:4px;">' + ['STO', 'A', 'B', 'C', 'D', 'E', 'F', 'M', 'M+', 'M−', 'S⇔D', 'ENG'].map(k => kb(k, '', '#334155')).join('') + '</div>' +
          '<div style="display:grid;grid-template-columns:repeat(5,1fr);gap:4px;margin-top:8px;">' + main.map(k => /^[0-9.]$/.test(k) ? kb(k, '', '#f8fafc', '#0f172a') : kb(k, '', k === '=' ? '#0284c7' : k === 'AC' || k === 'DEL' ? '#d97706' : '')).join('') + '</div>' +
          '<div style="margin-top:6px;">' + kb('put', 'إلى السبورة', '#1d8354').replace('height:var(--kh)', 'height:var(--kh);width:100%') + '</div>' +
          '<div style="font-size:10.5px;color:#94a3b8;margin-top:6px;direction:rtl;">القيم الدقيقة تظهر لزوايا مضاعفات 15° و18° · التكامل int(دالة,من,إلى) · المشتقة diff(دالة,نقطة) · المجموع sum(دالة,من,إلى) · SOLVE يجد جذور الدالة = 0</div>',
        eq: '<div dir="rtl"><select data-eq style="' + inp + 'margin-bottom:8px;"><option value="q">الدرجة الثانية ax² + bx + c = 0</option><option value="c">الدرجة الثالثة ax³ + bx² + cx + d = 0</option><option value="s2">نظام بمجهولين</option><option value="s3">نظام بثلاثة مجاهيل</option></select><div data-cells></div><button type="button" data-k="solveEq" style="' + inp + 'background:#0284c7;color:#fff;margin-top:8px;cursor:pointer;">حل</button><div data-res style="background:#dbeafe;color:#0f172a;border-radius:8px;padding:8px 10px;margin-top:8px;font:700 15px monospace;line-height:1.9;"></div></div>',
        table: '<div dir="rtl">f(x) =<input data-f dir="ltr" style="' + inp + '" value="x^2"><div style="display:flex;gap:6px;margin:6px 0;">من<input data-a style="' + inp + '" value="-5">إلى<input data-b style="' + inp + '" value="5">بخطوة<input data-s style="' + inp + '" value="1"></div><button type="button" data-k="tbl" style="' + inp + 'background:#0284c7;color:#fff;cursor:pointer;">اعرض الجدول</button><div data-res style="background:#fff;color:#0f172a;border-radius:8px;margin-top:8px;max-height:330px;overflow:auto;text-align:center;direction:ltr;"></div></div>',
        stat: '<div dir="rtl">القيم (افصل بفاصلة أو مسافة)<textarea data-list dir="ltr" style="' + inp + 'height:90px;margin:6px 0;"></textarea><button type="button" data-k="stat" style="' + inp + 'background:#0284c7;color:#fff;cursor:pointer;">احسب</button><div data-res style="background:#dbeafe;color:#0f172a;border-radius:8px;padding:8px 10px;margin-top:8px;font:700 14px monospace;line-height:1.9;"></div></div>'
      };
      let storing = false;
      const paintOut = () => { const o = c.querySelector('[data-out]'), n = c.querySelector('[data-note]'); if (!o) return; if (calc.html) o.innerHTML = calc.html; else o.textContent = calc.out; n.innerHTML = calc.note; };
      const cells = () => { const k = c.querySelector('[data-eq]').value, rows = k === 'q' ? [['a', 'b', 'c']] : k === 'c' ? [['a', 'b', 'c', 'd']] : k === 's2' ? [['x', 'y', '='], ['x', 'y', '=']] : [['x', 'y', 'z', '='], ['x', 'y', 'z', '='], ['x', 'y', 'z', '=']];
        c.querySelector('[data-cells]').innerHTML = rows.map(r => '<div dir="ltr" style="display:flex;gap:4px;margin-bottom:4px;">' + r.map(n => '<input data-c placeholder="' + n + '" style="' + inp + '">').join('') + '</div>').join(''); };
      const draw = () => {
        c.innerHTML = '<div dir="rtl" style="display:flex;gap:4px;margin-bottom:8px;">' + tabs.map(t => '<button type="button" data-tab="' + t[0] + '" style="flex:1;border:0;border-radius:8px;padding:6px;font-weight:800;cursor:pointer;background:' + (calc.tab === t[0] ? '#0284c7' : '#1e4a6d') + ';color:#fff;">' + t[1] + '</button>').join('') + '</div>' + html[calc.tab];
        if (calc.tab === 'calc') { c.querySelector('[data-in]').value = calc.v; paintOut(); }
        if (calc.tab === 'eq') cells();
      };
      draw();
      c.addEventListener('change', (e) => { if (e.target.matches('[data-eq]')) cells(); });
      c.addEventListener('input', (e) => { if (e.target.matches('[data-in]')) calc.v = e.target.value; });
      c.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter' && e.target.matches('[data-in]')) solve(); });
      const show = (t) => { calc.out = t; calc.html = ''; calc.note = ''; calc.ex = null; paintOut(); };
      // الناتج الدقيق أولًا، والعشري تحته
      const present = () => {
        const v = calc.vars.Ans, dec = nice(v), ex = calc.ex;
        const plainInt = ex && EX.rational(ex) && EX.rational(ex)[1] === 1n;
        if (ex && !calc.dec && !plainInt) { calc.out = EX.text(ex); calc.html = EX.html(ex); }
        else { calc.out = dec; calc.html = ''; }
        let st = []; try { st = EX.steps(calc.v, exVars(), calc.deg); } catch (e) {}
        calc.note = (ex && !plainInt ? '<div dir="ltr" style="text-align:right;">' + (calc.dec ? '= ' + EX.html(ex) : '≈ ' + dec) + '</div>' : '') + (ex && st.length ? '<div dir="rtl" style="text-align:right;border-top:1px dashed #94a3b8;margin-top:4px;padding-top:3px;">' + st.map(escHtml).map(t => '<div dir="auto">' + t + '</div>').join('') + '</div>' : '');
        paintOut();
      };
      const solve = () => { try { const ex = tryExact(calc.v); const v = ex ? EX.value(ex) : val(calc.v); if (!isFinite(v)) throw new Error('math'); calc.vars.Ans = v; calc.ev.Ans = ex; calc.ex = ex; calc.dec = false; calc.frac = false; present(); } catch (x) { show(errText(x)); } };
      c.addEventListener('click', (e) => {
        const tab = e.target.closest('[data-tab]'); if (tab) { calc.tab = tab.dataset.tab; return draw(); }
        const el = e.target.closest('[data-k]'); if (!el) return;
        const k = el.dataset.k, res = c.querySelector('[data-res]'), inEl = c.querySelector('[data-in]');
        try {
          if (k === 'solveEq') { const t = c.querySelector('[data-eq]').value, v = Array.from(c.querySelectorAll('[data-c]')).map(x => val(x.value || '0')); const out = t === 'q' ? solveQuad(...v) : t === 'c' ? solveCubic(...v) : solveSystem(t === 's2' ? [v.slice(0, 3), v.slice(3)] : [v.slice(0, 4), v.slice(4, 8), v.slice(8)]); res.innerHTML = out.map(escHtml).join('<br>'); return; }
          if (k === 'tbl') { const f = compile(c.querySelector('[data-f]').value, calc.deg), a = val(c.querySelector('[data-a]').value), b2 = val(c.querySelector('[data-b]').value), st = val(c.querySelector('[data-s]').value); if (!(st > 0) || (b2 - a) / st > 200) { res.textContent = 'اختر خطوة موجبة (حتى 200 صف)'; return; } let rows = ''; for (let x = a; x <= b2 + 1e-9; x += st) { let y; try { y = f(Object.assign({}, calc.vars, { x })); } catch (e2) { y = NaN; } const xr = Math.round(x * 1e9) / 1e9, ex = Math.abs(y) < 1e12 && tryExact(c.querySelector('[data-f]').value, { x: tryExact(String(xr)) }); rows += '<tr><td>' + nice(x) + '</td><td>' + (!isFinite(y) || (!ex && Math.abs(y) > 1e14) ? 'ERROR' : ex && EX.rational(ex) === null ? EX.html(ex) + ' <small style="color:#64748b">≈ ' + nice(Math.round(y * 1e6) / 1e6) + '</small>' : ex ? EX.text(ex) : nice(y)) + '</td></tr>'; } res.innerHTML = '<table style="width:100%;"><tr><th>x</th><th>f(x)</th></tr>' + rows + '</table>'; return; }
          if (k === 'stat') { res.innerHTML = stats(c.querySelector('[data-list]').value).map(escHtml).join('<br>'); return; }
        } catch (x) { res.textContent = errText(x); return; }
        if (k === 'DEG') { calc.deg = !calc.deg; el.textContent = calc.deg ? 'DEG' : 'RAD'; return; }
        if (k === 'AC') { calc.v = ''; inEl.value = ''; storing = false; return show(''); }
        if (k === 'STO') { storing = true; return show('اختر A–F أو M'); }
        if (/^[A-FM]$/.test(k) && storing) { storing = false; calc.vars[k] = calc.vars.Ans; calc.ev[k] = calc.ev.Ans; return show(k + ' = ' + nice(calc.vars.Ans)); }
        if (k === 'M+' || k === 'M−') { solve(); calc.vars.M += (k === 'M+' ? 1 : -1) * calc.vars.Ans; return show('M = ' + nice(calc.vars.M)); }
        if (k === '=') return solve();
        if (k === 'S⇔D') { if (calc.ex) { calc.dec = !calc.dec; return present(); } const f = !calc.frac && toFraction(calc.vars.Ans); calc.frac = !!f; return show(f || nice(calc.vars.Ans)); }
        if (k === 'ENG') { const v = calc.vars.Ans, p = v ? Math.floor(Math.log10(Math.abs(v)) / 3) * 3 : 0; return show(nice(v / 10 ** p) + ' ×10^' + p); }
        if (k === 'SOLVE') { try { const parts = calc.v.split('='), f = compile(parts.length > 1 ? '(' + parts[0] + ')-(' + parts[1] + ')' : parts[0], calc.deg), r = roots(v => f(Object.assign({}, calc.vars, v)), -100, 100); return show(r.length ? r.map(v => 'x=' + nice(Math.round(v * 1e8) / 1e8)).join('  ') : 'لا جذور بين ‎-100 و100'); } catch (x) { return show(errText(x)); } }
        if (k === 'put') {
          if (calc.tab === 'calc' && calc.ex && !calc.dec && calc.html) { const im = exactImage(calc.v, calc.ex, board.color); loadImg(im.src).then(img => { commit({ t: 'img', img, x: Math.round((W * 0.45 - view.x) / view.k), y: Math.round((60 - view.y) / view.k), wd: im.w / view.k, ht: im.h / view.k }); render(); }); return; }
          if (calc.tab === 'calc' && calc.out && !/ERROR/.test(calc.out)) toBoard(/^x=/.test(calc.out) ? calc.v + ' = 0  →  ' + calc.out : calc.v + ' = ' + calc.out); return; }
        typeInto(inEl, k === 'FRAC' ? '÷' : k === '×10^' ? '×10^' : k);
        if (k === '=') solve();
      });
    }
    // ---------- لوحة رسم الدوال بلوحة مفاتيح رياضية ----------
    const fnColors = ['#0284c7', '#d92d20', '#1d8354', '#7c3aed', '#d97706'];
    function fnPanel() {
      const c = document.createElement('div'); c.style.cssText = 'padding:10px;';
      const w = panel(root, 'fn', 'رسم الدوال', c, { w: 560, h: 430, dx: 10000 });
      if (!w) return;
      w.style.left = Math.max(6, root.clientWidth - w.offsetWidth - 12) + 'px';
      let last = null;
      const row = (e, i) => '<div dir="ltr" style="display:flex;gap:6px;align-items:center;margin-bottom:6px;"><span style="width:14px;height:14px;border-radius:50%;background:' + fnColors[i % 5] + ';flex:none;"></span><b>y =</b><input data-fe value="' + escHtml(e) + '" style="flex:1;min-width:0;padding:7px;border:1px solid #cbd5e1;border-radius:8px;font:600 15px monospace;"></div>';
      const have = page().filter(it => it.t === 'fn').map(it => it.e);
      c.innerHTML = '<div data-rows>' + (have.length ? have : ['']).map(row).join('') + '</div><div style="display:flex;gap:6px;flex-wrap:wrap;"><button type="button" data-f="plot" style="background:#0284c7;color:#fff;border:0;border-radius:8px;padding:8px 24px;font-weight:800;cursor:pointer;">ارسم</button><button type="button" data-f="add" style="background:#fff;border:1px solid #cbd5e1;border-radius:8px;padding:8px 14px;cursor:pointer;font-weight:700;">＋ دالة</button><span data-msg style="align-self:center;font-size:12.5px;color:#d92d20;"></span></div>' + keyboardHtml();
      const plot = () => {
        const list = Array.from(c.querySelectorAll('[data-fe]')).map(x => x.value.trim().replace(/^\s*(y|ص|f\(x\)|د\(س\))\s*=/i, '')).filter(Boolean), msg = c.querySelector('[data-msg]');
        try { list.forEach(e => compile(e, false)({ x: 1 })); } catch (x) { if (x.message === 'syntax') { msg.textContent = 'لم أفهم إحدى الدوال. مثال: x^2 − 3'; return; } }
        msg.textContent = '';
        if (board.bg !== 'xy' && board.bg !== 'sc') board.bg = 'xy';
        snap();
        board.pages[board.i] = page().filter(it => it.t !== 'fn').concat(list.map((e, i) => ({ t: 'fn', e, c: fnColors[i % 5], w: 3 })));
        paintView();
      };
      c.addEventListener('focusin', (e) => { if (e.target.matches('[data-fe]')) last = e.target; });
      c.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') plot(); });
      c.addEventListener('pointerdown', (e) => { if (e.target.closest('[data-ins]')) e.preventDefault(); });
      c.addEventListener('click', (e) => {
        const ins = e.target.closest('[data-ins]');
        if (ins) { const t = last && c.contains(last) ? last : c.querySelector('[data-fe]'); return typeInto(t, ins.dataset.ins); }
        const b2 = e.target.closest('[data-f]'); if (!b2) return;
        if (b2.dataset.f === 'add') { const r = c.querySelector('[data-rows]'); r.insertAdjacentHTML('beforeend', row('', r.children.length)); r.lastElementChild.querySelector('input').focus(); } else plot();
      });
      c.querySelector('[data-fe]').focus();
    }
    let player = null;
    function play() {
      stop(); sel = []; const items = page().slice(); if (!items.length) return note('لا توجد كتابة لتشغيلها');
      const cost = items.map(it => it.p ? Math.max(8, it.p.length) : it.t === 'text' ? it.s.length * 3 : it.t === 'img' ? 1 : 30);
      const ends = []; cost.reduce((s, c, i) => (ends[i] = s + c), 0);
      const total = ends[ends.length - 1];
      // «السطر»: عناصر متتالية متقاربة في الارتفاع
      const lines = []; let lo = 0, hi = 0;
      items.forEach((it, i) => {
        const v = it.t === 'er' ? null : itemBox(it), mid = v ? (v[1] + v[3]) / 2 : null;
        if (mid !== null && i && (mid > hi + 18 || mid < lo - 18)) lines.push(ends[i - 1]);
        if (mid !== null) { if (!i || lines[lines.length - 1] === ends[i - 1]) { lo = v[1]; hi = v[3]; } else { lo = Math.min(lo, v[1]); hi = Math.max(hi, v[3]); } }
      });
      lines.push(total);
      const past = document.createElement('canvas'); past.width = ink.width; past.height = ink.height;
      const pg = past.getContext('2d');
      let pos = 0, k = 0, running = true, speed = 1, byLine = false;
      const reset = () => { pg.setTransform(1, 0, 0, 1, 0, 0); pg.clearRect(0, 0, past.width, past.height); scale(pg); k = 0; };
      const paint = () => {
        if (k > 0 && ends[k - 1] > pos) reset();
        while (k < items.length && pos >= ends[k]) drawItem(pg, items[k++]);
        g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, ink.width, ink.height); g.drawImage(past, 0, 0); scale(g);
        const from = k ? ends[k - 1] : 0;
        if (k < items.length && pos > from) drawItem(g, items[k], (pos - from) / cost[k]);
      };
      const bar = document.createElement('div'); bar.dataset.player = '1';
      bar.style.cssText = 'position:absolute;bottom:10px;left:50%;transform:translateX(-50%);width:min(640px,calc(100% - 16px));background:#fff;border:1px solid ' + p.border + ';border-radius:16px;padding:8px 12px;box-shadow:0 10px 30px rgba(15,23,42,.25);z-index:7;direction:rtl;';
      const bt = 'border:1px solid #cbd5e1;background:#fff;color:#1f2937;border-radius:10px;min-height:38px;padding:4px 10px;font-family:inherit;font-weight:700;font-size:12.5px;cursor:pointer;';
      bar.innerHTML = '<input type="range" data-pl="seek" min="0" max="' + total + '" value="0" dir="rtl" aria-label="موضع التشغيل" style="width:100%;">' +
        '<div style="display:flex;gap:5px;flex-wrap:wrap;justify-content:center;margin-top:4px;">' +
        [['restart', '⟲ من البداية'], ['prev', '→ السطر السابق'], ['toggle', ''], ['next', 'السطر التالي ←'], ['auto', 'توقف بعد كل سطر'], ['speed', 'السرعة 1×'], ['keep', 'أكمل من هنا'], ['end', '■ إنهاء']].map(x => '<button type="button" data-pl="' + x[0] + '" style="' + bt + (x[0] === 'toggle' ? 'min-width:110px;background:' + p.brand + ';border-color:' + p.brand + ';color:#fff;' : '') + '">' + x[1] + '</button>').join('') + '</div>';
      stage.appendChild(bar);
      const er = stage.querySelector('[data-erbar]'); if (er) er.remove();
      const el = (n) => bar.querySelector('[data-pl="' + n + '"]');
      const show = () => { el('seek').value = pos; el('toggle').textContent = running ? '❚❚ إيقاف مؤقت' : pos >= total ? '▶ إعادة' : '▶ متابعة'; el('auto').style.background = byLine ? '#e0f2fe' : '#fff'; el('speed').textContent = 'السرعة ' + (speed === 0.5 ? '½' : speed) + '×'; };
      const tick = () => {
        const stopAt = byLine ? lines.find(v => v > pos) : total;
        pos = Math.min(stopAt === undefined ? total : stopAt, pos + 1.4 * speed);
        paint();
        if (pos >= (stopAt === undefined ? total : stopAt)) { running = false; anim = 0; return show(); }
        el('seek').value = pos; anim = requestAnimationFrame(tick);
      };
      const run = () => { cancelAnimationFrame(anim); running = true; if (pos >= total) pos = 0; show(); anim = requestAnimationFrame(tick); };
      const pause = () => { cancelAnimationFrame(anim); anim = 0; running = false; show(); };
      const go = (v) => { pause(); pos = Math.max(0, Math.min(total, v)); paint(); show(); };
      player = { bar, toggle: () => (running ? pause() : run()) };
      bar.addEventListener('pointerdown', (e) => e.stopPropagation());
      bar.addEventListener('input', (e) => { if (e.target.dataset.pl === 'seek') go(Number(e.target.value)); });
      bar.addEventListener('click', (e) => {
        const b = e.target.closest('button[data-pl]'); if (!b) return;
        const a = b.dataset.pl;
        if (a === 'toggle') player.toggle();
        else if (a === 'restart') { pos = 0; reset(); run(); }
        else if (a === 'next') go(lines.find(v => v > pos + 0.5) || total);
        else if (a === 'prev') go(lines.filter(v => v < pos - 0.5).pop() || 0);
        else if (a === 'auto') { byLine = !byLine; show(); }
        else if (a === 'speed') { speed = speed === 1 ? 2 : speed === 2 ? 0.5 : 1; show(); }
        else if (a === 'keep') { let n = 0; while (n < items.length && ends[n] <= pos) n++; snap(); board.pages[board.i] = items.slice(0, n); stop(); mark(); render(); note('أكمل الكتابة من هنا. للاستعادة اضغط التراجع'); }
        else stop();
      });
      reset(); run();
    }
    // ---------- فتح الملفات: الصور وPDF على السبورة، والبقية في نافذة طافية ----------
    const readURL = (file) => new Promise((ok, no) => { const rd = new FileReader(); rd.onload = () => ok(rd.result); rd.onerror = no; rd.readAsDataURL(file); });
    const loadImg = (src) => new Promise((ok, no) => { const img = new Image(); img.onload = () => ok(img); img.onerror = no; img.src = src; });
    const placeImg = (img, maxW, maxH) => { const k = Math.min(1, maxW / img.width, maxH / img.height); return { t: 'img', img, x: Math.round(((W - img.width * k) / 2 - view.x) / view.k), y: Math.round(((H - img.height * k) / 2 - view.y) / view.k), wd: img.width * k / view.k, ht: img.height * k / view.k }; };
    async function openPdf(file) {
      await lib(CDN + 'pdfjs-dist@3.11.174/build/pdf.min.js');
      const pdfjs = window.pdfjsLib;
      // العامل يُحمَّل داخل الصفحة نفسها لأن المتصفح يمنعه من نطاق آخر
      await lib(CDN + 'pdfjs-dist@3.11.174/build/pdf.worker.min.js');
      const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), cMapUrl: CDN + 'pdfjs-dist@3.11.174/cmaps/', cMapPacked: true, standardFontDataUrl: CDN + 'pdfjs-dist@3.11.174/standard_fonts/', useSystemFonts: false }).promise, n = Math.min(doc.numPages, 60);
      resetView();
      let first = null;
      for (let i = 1; i <= n; i++) {
        const pg = await doc.getPage(i), base = pg.getViewport({ scale: 1 });
        const vp = pg.getViewport({ scale: Math.min(2.2, 1600 / base.width) }), cv = document.createElement('canvas');
        cv.width = vp.width; cv.height = vp.height;
        await pg.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
        const img = await loadImg(cv.toDataURL('image/jpeg', 0.9)), wd = Math.min(W - 40, 1000);
        const item = { t: 'img', img, x: Math.round((W - wd) / 2), y: 12, wd, ht: wd * img.height / img.width, lock: true };
        if (first === null) {
          if (page().length) { [board.pages, board.hist, board.fwd].forEach(a => a.splice(board.i + 1, 0, [])); board.i++; }
          first = board.i; page().push(item);
        } else { const at2 = first + i - 1; board.pages.splice(at2, 0, [item]); board.hist.splice(at2, 0, []); board.fwd.splice(at2, 0, []); }
        if (i === 1) { board.i = first; render(); mark(); note('جارٍ تجهيز ' + n + ' صفحة…'); }
      }
      mark(); render();
      note('فُتح الملف: ' + n + ' صفحة. مرّر للأسفل بعجلة الفأرة أو أداة اليد' + (doc.numPages > n ? ' (أول 60 صفحة)' : ''));
    }
    function mediaPanel(file) {
      const video = /^video\//.test(file.type) || /\.(mp4|webm|mov|m4v|ogv)$/i.test(file.name), url = URL.createObjectURL(file);
      const box = document.createElement('div'); box.style.cssText = 'height:100%;display:flex;flex-direction:column;background:#0f172a;';
      box.innerHTML = '<' + (video ? 'video playsinline' : 'audio') + ' controls style="width:100%;flex:1;min-height:0;"></' + (video ? 'video' : 'audio') + '>' +
        (video ? '<div style="display:flex;gap:6px;padding:6px;flex-wrap:wrap;">' + [['shot', 'التقاط المشهد إلى السبورة'], ['0.5', '½×'], ['1', '1×'], ['1.5', '1.5×']].map(a => '<button type="button" data-m="' + a[0] + '" style="border:0;border-radius:8px;padding:6px 12px;cursor:pointer;font-weight:700;">' + a[1] + '</button>').join('') + '</div>' : '');
      const v = box.firstChild; v.src = url;
      v.addEventListener('error', () => note('المتصفح لا يشغّل هذه الصيغة. استخدم MP4'));
      box.addEventListener('click', async (e) => {
        const b2 = e.target.closest('[data-m]'); if (!b2) return;
        if (b2.dataset.m !== 'shot') { v.playbackRate = +b2.dataset.m; return; }
        if (!v.videoWidth) return;
        const cv = document.createElement('canvas'); cv.width = v.videoWidth; cv.height = v.videoHeight; cv.getContext('2d').drawImage(v, 0, 0);
        commit(placeImg(await loadImg(cv.toDataURL('image/jpeg', 0.92)), W * 0.6, H * 0.6)); render(); note('أُضيف المشهد إلى السبورة');
      });
      panel(root, 'media-' + url, file.name, box, { w: 720, h: 480, close: () => URL.revokeObjectURL(url) });
    }
    async function openFile(file) {
      if (!file) return;
      const name = file.name || '', ext = (name.split('.').pop() || '').toLowerCase();
      try {
        if (/^image\//.test(file.type)) { commit(placeImg(await loadImg(await readURL(file)), W * 0.8, H * 0.8)); return render(); }
        if (/^(video|audio)\//.test(file.type) || /^(mp4|webm|mov|m4v|mp3|wav|m4a|ogg)$/.test(ext)) return mediaPanel(file);
        if (ext === 'pdf') { note('جارٍ فتح الملف…'); return await openPdf(file); }
        if (/^(doc|ppt)$/.test(ext)) return note('صيغة قديمة. احفظ الملف بصيغة ' + ext + 'x أو PDF ثم افتحه');
        const box = docBox();
        note('جارٍ فتح الملف…');
        if (ext === 'docx') {
          await lib(CDN + 'mammoth@1.8.0/mammoth.browser.min.js');
          box.innerHTML = (await window.mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() })).value || 'الملف فارغ';
        } else if (/^(xlsx|xls|csv)$/.test(ext)) {
          await lib(CDN + 'xlsx@0.18.5/dist/xlsx.full.min.js');
          const X = window.XLSX, wb = ext === 'csv' ? X.read(await file.text(), { type: 'string' }) : X.read(await file.arrayBuffer(), { type: 'array' });
          wb.SheetNames.forEach(n => { const h = document.createElement('h3'); h.textContent = n; const t = document.createElement('div'); t.innerHTML = X.utils.sheet_to_html(wb.Sheets[n], { header: '', footer: '' }); box.append(h, t); });
        } else if (ext === 'pptx') await pptxView(await file.arrayBuffer(), box);
        else if (ext === 'txt') { box.style.whiteSpace = 'pre-wrap'; box.textContent = await file.text(); }
        else return note('هذه الصيغة غير مدعومة');
        noLinks(box);
        panel(root, 'doc-' + name, name, box, { w: 820, h: 620 });
      } catch (e) { note('تعذر فتح الملف: ' + String(e.message || e).slice(0, 80)); }
    }
    function youtube() {
      const box = document.createElement('div'); box.style.cssText = 'height:100%;display:flex;flex-direction:column;';
      box.innerHTML = '<div style="display:flex;gap:6px;padding:8px;"><input dir="ltr" placeholder="الصق رابط المقطع" style="flex:1;min-width:0;padding:8px;border:1px solid #cbd5e1;border-radius:8px;"><button type="button" style="border:0;background:#0284c7;color:#fff;border-radius:8px;padding:0 16px;cursor:pointer;font-weight:800;">عرض</button></div><div data-v style="flex:1;background:#0f172a;"></div>';
      box.querySelector('button').addEventListener('click', () => {
        const m = box.querySelector('input').value.match(/(?:youtu\.be\/|v=|shorts\/|embed\/|live\/)([\w-]{11})/);
        if (!m) return note('رابط يوتيوب غير صحيح');
        box.querySelector('[data-v]').innerHTML = '<iframe src="https://www.youtube.com/embed/' + m[1] + '" allow="fullscreen; encrypted-media; picture-in-picture" referrerpolicy="strict-origin-when-cross-origin" style="width:100%;height:100%;border:0;"></iframe>';
      });
      panel(root, 'yt', 'يوتيوب', box, { w: 720, h: 470 });
    }
    const paste = (e) => { const it = Array.from((e.clipboardData || {}).items || []).find(v => /^image\//.test(v.type)); if (it) { e.preventDefault(); openFile(it.getAsFile()); } };
    const snapshot = (c) => { c.width = ink.width; c.height = ink.height; const o = c.getContext('2d'); o.drawImage(bgc, 0, 0); o.drawImage(ink, 0, 0); return c; };
    const download = (href, name) => { const l = document.createElement('a'); l.href = href; l.download = name; root.appendChild(l); l.click(); l.remove(); };
    function record(btn) {
      if (rec) { rec.stop(); return; }
      const c = snapshot(document.createElement('canvas')), o = c.getContext('2d'), chunks = [];
      try { rec = new MediaRecorder(c.captureStream(15)); } catch (e) { rec = null; return note('التسجيل غير مدعوم في هذا المتصفح'); }
      recT = setInterval(() => { o.drawImage(bgc, 0, 0); o.drawImage(ink, 0, 0); }, 66);
      rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      rec.onstop = () => { clearInterval(recT); const type = rec.mimeType || 'video/webm'; rec = null; btn.innerHTML = icon('rec'); download(URL.createObjectURL(new Blob(chunks, { type })), 'شرح السبورة.' + (type.includes('mp4') ? 'mp4' : 'webm')); };
      rec.start(); btn.innerHTML = icon('stop'); note('بدأ التسجيل (دون صوت). اضغط المربع للإيقاف');
    }
    // نافذة صغيرة فوق السبورة (المنصة تمنع تضمين هذه المواقع داخل صفحتها)
    const floatWin = (url, name) => { const w = Math.round(screen.availWidth * .65), h = Math.round(screen.availHeight * .75); if (!window.open(url, name, 'popup=yes,width=' + w + ',height=' + h + ',left=' + Math.round((screen.availWidth - w) / 2) + ',top=' + Math.round((screen.availHeight - h) / 2))) note('اسمح بالنوافذ المنبثقة لهذا الموقع ثم أعد المحاولة'); };
    const addImage = (src, wd, ht) => { const img = new Image(); img.onload = () => { const k = Math.min(1, W * .6 / wd, H * .7 / ht); const n = { t: 'img', img, x: (40 - view.x) / view.k, y: (40 - view.y) / view.k, wd: wd * k / view.k, ht: ht * k / view.k }; commit(n); sel = [n]; board.tool = 'select'; mark(); render(); }; img.src = src; };
    async function exportPdf() {
      note('جاري تجهيز ملف PDF…');
      try { await lib(CDN + 'jspdf@2.5.2/dist/jspdf.umd.min.js'); } catch (e) { return note('تعذر تحميل أداة PDF، تحقق من الإنترنت'); }
      const at = board.i, keep = Object.assign({}, view), used = board.pages.map((pg, i) => [pg, i]).filter(x => x[0].length);
      if (!used.length) return note('السبورة فارغة');
      let pdf = null; sel = [];
      used.forEach(([items, i]) => {
        board.i = i;
        const bs = items.map(itemBox), x0 = Math.min(0, ...bs.map(v => v[0] - 10)), y0 = Math.min(0, ...bs.map(v => v[1] - 10)), x1 = Math.max(W, ...bs.map(v => v[2] + 10)), y1 = Math.max(H, ...bs.map(v => v[3] + 10));
        const k = Math.min(W / (x1 - x0), H / (y1 - y0));
        Object.assign(view, { k, x: -x0 * k, y: -y0 * k }); paintView(); render();
        const data = snapshot(document.createElement('canvas')).toDataURL('image/jpeg', .9), dir = W >= H ? 'l' : 'p';
        if (!pdf) pdf = new window.jspdf.jsPDF({ orientation: dir, unit: 'px', format: [W, H], hotfixes: ['px_scaling'] }); else pdf.addPage([W, H], dir);
        pdf.addImage(data, 'JPEG', 0, 0, W, H);
      });
      board.i = at; Object.assign(view, keep); paintView(); render(); mark();
      pdf.save('شرح السبورة.pdf');
      note('تم تصدير ' + used.length + ' صفحة PDF');
    }
    const item = (act, label, on, extra) => '<button type="button" data-b="' + act + '"' + (extra || '') + ' style="' + css + 'justify-content:flex-start;min-width:150px;' + (on ? 'background:' + p.brand + ';color:#fff;' : '') + '">' + label + '</button>';
    const popup = (url) => { if (!window.open(url, 'td-math', 'width=' + Math.round(screen.availWidth * 0.6) + ',height=' + screen.availHeight + ',left=0,top=0')) note('اسمح بالنوافذ المنبثقة لهذا الموقع ثم أعد المحاولة'); };
    root.addEventListener('click', (e) => {
      const el = e.target.closest('[data-b]'); if (!el) { if (!e.target.closest('[data-menu]')) return; return; }
      const act = el.dataset.b;
      stop();
      if (act === 'colors') return menu(el, 'colors', ['#1f2937', '#ffffff', '#0284c7', '#1d4ed8', '#1d8354', '#d92d20', '#d97706', '#eab308', '#7c3aed', '#db2777'].map(c => '<button type="button" data-b="c" data-c="' + c + '" title="' + c + '" style="width:34px;height:26px;border-radius:7px;background:' + c + ';border:1px solid #94a3b8;cursor:pointer;"></button>').join('') + '<input type="color" data-bs="color" value="' + board.color + '" title="كل الألوان" style="width:34px;height:30px;padding:0;border:0;cursor:pointer;">');
      if (act === 'shapes') return menu(el, 'shapes', BOARD_SHAPES.map(s => item('shape', s[1], board.tool === 'shape' && board.shape === s[0], ' data-v="' + s[0] + '"')).join(''));
      if (act === 'bgs') return menu(el, 'bgs', Object.keys(BOARD_BG).map(k => item('bg', BOARD_BG[k][0], board.bg === k, ' data-v="' + k + '"')).join(''));
      if (act === 'geo') return menu(el, 'geo', item('ruler', '📏 المسطرة', tools.some(t => t.kind === 'ruler')) + item('prot', '◓ المنقلة', tools.some(t => t.kind === 'prot')) + item('tri45', '📐 مثلث 45°', tools.some(t => t.kind === 'tri45')) + item('tri30', '📐 مثلث 30°–60°', tools.some(t => t.kind === 'tri30')) + item('comp', '⭕ الفرجار', board.tool === 'compass'));
      if (act === 'fn') return fnPanel();
      if (act === 'sizes') return menu(el, 'sizes', [1, 2, 3, 5, 8, 12, 16, 24].map(n => '<button type="button" data-b="size" data-v="' + n + '" style="' + css + 'justify-content:space-between;min-width:170px;gap:12px;' + (board.size === n ? 'background:#e0f2fe;border-color:' + p.brand + ';' : '') + '"><span style="font-weight:900;min-width:22px;">' + n + '</span><span style="display:block;width:100px;height:' + Math.min(n, 24) + 'px;border-radius:99px;background:#1f2937;"></span></button>').join(''));
      const v = el.dataset.v;
      closeMenu();
      if (act === 't') { board.tool = el.dataset.t; if (board.tool !== 'select') sel = []; }
      else if (act === 'size') { board.size = Number(v); sel.forEach(it => { if (it.w !== undefined && it.t !== 'img') it.w = board.size; }); }
      else if (act === 'esize') { board.esize = Number(v); board.tool = 'er'; }
      else if (act === 'c') { board.color = el.dataset.c; if (board.tool === 'er') board.tool = 'pen'; sel.forEach(it => { it.c = board.color; }); }
      else if (act === 'shape') { board.shape = v; board.tool = 'shape'; sel = []; }
      else if (act === 'bg') { board.bg = v; mark(); return paintView(); }
      else if (act === 'zin') zoomTo(view.k * 1.25);
      else if (act === 'zout') zoomTo(view.k / 1.25);
      else if (act === 'zfit') resetView();
      else if (act === 'ruler' || act === 'prot' || act === 'tri45' || act === 'tri30') tool3(act);
      else if (act === 'comp') { board.tool = 'compass'; sel = []; note('اسحب من مركز الدائرة إلى محيطها'); }
      else if (act === 'undo') { const h = board.hist[board.i].pop(); if (h) { board.fwd[board.i].push(page().map(cloneItem)); board.pages[board.i] = h; sel = []; } }
      else if (act === 'redo') { const f = board.fwd[board.i].pop(); if (f) { board.hist[board.i].push(page().map(cloneItem)); board.pages[board.i] = f; sel = []; } }
      else if (act === 'prev') { board.i = Math.max(0, board.i - 1); sel = []; }
      else if (act === 'next') { board.i = Math.min(board.pages.length - 1, board.i + 1); sel = []; }
      else if (act === 'add') { [board.pages, board.hist, board.fwd].forEach(a => a.splice(board.i + 1, 0, [])); board.i++; sel = []; }
      else if (act === 'clear') { if (page().length) { snap(); board.pages[board.i] = []; sel = []; note('مُسحت الصفحة. للاستعادة اضغط التراجع'); } }
      else if (act === 'del') { snap(); board.pages[board.i] = page().filter(it => !sel.includes(it)); sel = []; }
      else if (act === 'dup') { snap(); sel = sel.map(it => { const n = cloneItem(it); mapItem(n, v2 => v2 + 24, v2 => v2 + 24, 1); page().push(n); return n; }); }
      else if (act === 'snip') {
        const box = selBox(); if (box) {
          sel = []; overlay();
          const k = dpr * view.k, c = document.createElement('canvas'), wd = box[2] - box[0], ht = box[3] - box[1];
          c.width = Math.max(1, wd * k); c.height = Math.max(1, ht * k);
          const o = c.getContext('2d'); [bgc, ink].forEach(src => o.drawImage(src, sx(box[0]) * dpr, sy(box[1]) * dpr, wd * k, ht * k, 0, 0, c.width, c.height));
          const img = new Image(); img.onload = () => { const n = { t: 'img', img, x: box[0] + 30, y: box[1] + 30, wd, ht }; commit(n); sel = [n]; board.tool = 'select'; mark(); render(); }; img.src = c.toDataURL();
        }
      }
      else if (act === 'play') { mark(); return play(); }
      else if (act === 'calc') return calculator();
      else if (act === 'spot') { if (spot) { spot.el.remove(); spot = null; } else { const d = document.createElement('div'); d.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:4;'; stage.appendChild(d); spot = { el: d, r: 140 }; d.style.background = 'radial-gradient(circle 140px at 50% 50%, transparent 98%, rgba(2,6,23,.93) 100%)'; note('حرّك المؤشر، وعجلة الفأرة تغيّر حجم الضوء'); } }
      else if (act === 'mag') { if (mag) { mag.remove(); mag = null; } else { mag = document.createElement('canvas'); mag.width = mag.height = 440; mag.style.cssText = 'position:absolute;width:220px;height:220px;border-radius:50%;border:4px solid ' + p.brand + ';box-shadow:0 10px 30px rgba(15,23,42,.35);pointer-events:none;display:none;background:#fff;z-index:4;'; stage.appendChild(mag); note('مرّر المؤشر أو إصبعك لتكبير الموضع'); } }
      else if (act === 'img' || act === 'open') q('[data-file]').click();
      else if (act === 'yt') youtube();
      else if (act === 'labs') return labsPanel(root);
      else if (act === 'wheel') return nameWheel(root);
      else if (act === 'desmos') closeMenu(), floatWin('https://www.desmos.com/calculator?lang=ar', 'td-desmos');
      else if (act === 'maps') return mapsWindow(root, addImage, note);
      else if (act === 'quran') return quranWindow(root);
      else if (act === 'english') return englishWindow(root, (text) => { commit({ t: 'text', c: board.color, w: 2, x: Math.round((W * 0.6 - view.x) / view.k), y: Math.round((60 - view.y) / view.k), s: '\u200E' + text }); render(); }, note);
      else if (act === 'graph') graphWindow(root, addImage, note);
      else if (act === 'arabic' || act === 'drill') {
        const put = (text) => { commit({ t: 'text', c: board.color, w: 2, x: Math.round((W * 0.9 - view.x) / view.k), y: Math.round((60 - view.y) / view.k), s: '\u200F' + text }); render(); };
        return act === 'arabic' ? arabicWindow(root, put, addImage, note) : drillWindow(root, put, note);
      }
      else if (act === 'pdf') return exportPdf();
      else if (act === 'save') download(snapshot(document.createElement('canvas')).toDataURL('image/png'), 'السبورة صفحة ' + (board.i + 1) + '.png');
      else if (act === 'rec') return record(el);
      else if (act === 'full') { try { document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen(); } catch (x2) {} }
      else if (act === 'close') { if (rec) rec.stop(); window.removeEventListener('resize', size); document.removeEventListener('paste', paste); if (document.fullscreenElement) document.exitFullscreen(); root.remove(); quranMini(); return; }
      mark(); render();
    });
    root.addEventListener('change', (e) => {
      const t = e.target;
      if (t.matches('[data-bs="color"]')) { board.color = t.value; if (board.tool === 'er') board.tool = 'pen'; closeMenu(); mark(); }
      else if (t.matches('[data-bs="size"]')) board.size = Number(t.value);
      else if (t.matches('[data-file]') && t.files[0]) { openFile(t.files[0]); t.value = ''; }
    });
    window.addEventListener('resize', size);
    document.addEventListener('paste', paste);
    root.addEventListener('dragover', (e) => e.preventDefault());
    root.addEventListener('drop', (e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) openFile(f); });
    root.insertAdjacentHTML('afterbegin', '<style>#td-board table{border-collapse:collapse;width:auto;color:#111}#td-board td,#td-board th{border:1px solid #cbd5e1;padding:3px 8px;font-size:13px}#td-board [data-body]{color:#111}#td-board [data-body] img{max-width:100%}#td-board *{box-sizing:border-box}#td-board button{font-family:inherit;margin:0;line-height:normal}#td-board a{color:#0369a1}#td-board svg{vertical-align:baseline}#td-board input{display:inline-block;width:auto;margin:0}#td-board h3{font-size:15px;margin:8px 0}#td-board input,#td-board textarea,#td-board select{color:#111}</style>');
    size(); mark();
  }
  // عجلة الاختيار: الفصل من الجدول، وأسماؤه من آخر تحضير أو تُلصق مرة وتُحفظ
  // ---------- أسماء الفصول من «قائمة الطلاب» في مدرستي (قراءة فقط) ----------
  const K_STUDSRC = 'td_v5_studsrc';
  const schoolKey = (url) => (String(url).match(/(?:schoolid=|Actions\/Teacher\/|TeacherFromParent\/)([0-9a-f]{16,})/i) || [])[1];
  function learnStudentPages() {
    const map = safeParse(getState(K_STUDSRC), {}), before = JSON.stringify(map);
    document.querySelectorAll('a[href*="Actions/MyStudents"]').forEach(a => { if (!inApp(a)) map[(schoolKey(a.href) || a.href).toLowerCase()] = a.href; });
    if (JSON.stringify(map) !== before) setState(K_STUDSRC, JSON.stringify(map));
    return map;
  }
  setInterval(() => { try { learnStudentPages(); } catch (e) {} }, 3000);
  // يقرأ بطاقات الطلاب في كل الصفحات ويجمعها حسب «اسم الفصل» المكتوب في كل بطاقة
  function cardsOf(doc) {
    return Array.from(doc.querySelectorAll('.card')).map(c => {
      const h = c.querySelector('h5.card-title, h5'), line = Array.from(c.querySelectorAll('h6, li, p, div')).filter(e => /اسم\s*الفصل/.test(e.textContent)).pop();
      const name = h ? h.textContent.replace(/\s+/g, ' ').trim() : '';
      const cls = line ? line.textContent.replace(/\s+/g, ' ').replace(/^.*?اسم\s*الفصل\s*:?\s*/, '').replace(/\s*(الايميل|الإيميل|البريد|حالة).*$/, '').trim() : '';
      return name && cls ? { name, cls } : null;
    }).filter(Boolean);
  }
  async function readStudents(url) {
    const byClass = {}, seen = new Set();
    let why = '';
    for (let page = 1; page <= 60; page++) {
      const u = new URL(url, location.href); u.searchParams.delete('SearchClassRoom'); u.searchParams.set('pageNumber', page);
      const res = await fetch(u.href, { credentials: 'include' });
      const doc = new DOMParser().parseFromString(await res.text(), 'text/html');
      let added = 0;
      if (page === 1 && !cardsOf(doc).length && doc.querySelector('select#SearchClassRoom')) return readByFilter(url, doc);
      cardsOf(doc).forEach(x => { const k = x.cls + '|' + x.name; if (seen.has(k)) return; seen.add(k); added++; (byClass[x.cls] = byClass[x.cls] || []).push(x.name); });
      if (!added) {
        if (page === 1) why = /NotPermitted/i.test(res.url) ? 'مدرستي رفضت الطلب: ليس لحسابك الحالي صلاحية على هذه المدرسة' : /login|Auth/i.test(res.url) ? 'انتهت جلسة الدخول' : !res.ok ? 'رد مدرستي ' + res.status : 'فُتحت «' + (doc.title || 'الصفحة').replace('مدرستي | ', '') + '» ولم أجد فيها طلابًا';
        break;
      }
      const pages = Array.from(doc.querySelectorAll('.pagination li')).map(l => parseInt(l.textContent, 10)).filter(Boolean);
      if (!pages.some(n => n > page)) break;
    }
    return { byClass, why };
  }
  async function readByFilter(url, first) {
    const byClass = {};
    const options = Array.from(first.querySelectorAll('select#SearchClassRoom option')).filter(o => o.value && o.value !== '0' && !/اختر|الكل|جميع/.test(o.textContent));
    for (const o of options) {
      const names = new Set();
      for (let page = 1; page <= 20; page++) {
        const u = new URL(url, location.href); u.searchParams.set('SearchClassRoom', o.value); u.searchParams.set('pageNumber', page);
        const doc = new DOMParser().parseFromString(await (await fetch(u.href, { credentials: 'include' })).text(), 'text/html');
        const before = names.size;
        doc.querySelectorAll('.card h5.card-title').forEach(h => { const n = h.textContent.replace(/\s+/g, ' ').trim(); if (n) names.add(n); });
        if (names.size === before || !Array.from(doc.querySelectorAll('.pagination li')).some(l => parseInt(l.textContent, 10) > page)) break;
      }
      if (names.size) byClass[o.textContent.replace(/\s+/g, ' ').trim()] = Array.from(names);
    }
    return { byClass, why: Object.keys(byClass).length ? '' : 'لم أجد طلابًا في فصول هذه المدرسة' };
  }
  function saveStudents(byClass) {
    const imported = safeParse(getState('td_v5_classes'), {}), roster = safeParse(getState(K_ROSTER), {});
    Object.entries(byClass).forEach(([cls, names]) => { imported[cls] = 1; roster[cls] = names; });
    setState('td_v5_classes', JSON.stringify(imported)); setState(K_ROSTER, JSON.stringify(roster));
  }
  function studentSources() {
    const map = Object.assign({}, learnStudentPages());
    safeParse(getState(K_SCHOOLS), []).forEach(s => { const k = schoolKey(s.u); if (k && !map[k.toLowerCase()]) map[k.toLowerCase()] = location.origin + '/SchoolManagment/Actions/MyStudents?SchoolId=' + k; });
    const list = Object.values(map);
    if (/\/Actions\/MyStudents/i.test(location.pathname)) list.unshift(location.href);
    if (!list.length) list.push(location.origin + '/SchoolManagment/Actions/MyStudents');
    return list;
  }
  async function importStudents() {
    const all = {};
    let why = '';
    for (const url of studentSources()) {
      try { const r = await readStudents(url); Object.assign(all, r.byClass); why = why || r.why; } catch (e) { why = why || 'تعذر الاتصال بمدرستي'; }
    }
    if (Object.keys(all).length) saveStudents(all);
    return { byClass: all, why };
  }
  // عند فتح «قائمة الطلاب» نفسها تُحفظ الأسماء تلقائيًا (أضمن طريقة)
  let harvested = '';
  async function harvestHere() {
    if (!/\/Actions\/MyStudents/i.test(location.pathname) || harvested === location.href || !document.querySelector('.card h5.card-title')) return;
    harvested = location.href;
    try {
      const r = await readStudents(location.href);
      const n = Object.values(r.byClass).reduce((s, a) => s + a.length, 0);
      if (!n) return;
      saveStudents(r.byClass);
      showToast('حُفظت أسماء ' + n + ' طالبًا من ' + Object.keys(r.byClass).length + ' فصل لعجلة الاختيار', 'success');
    } catch (e) { harvested = ''; }
  }
  setInterval(harvestHere, 2000);
  // الفصل المطابق لحصة الجدول: المرحلة ورقم الصف والشعبة
  const classFor = (classes, slot) => {
    if (!slot) return null;
    const d = (t) => toLatinDigits(String(t));
    return classes.find(c => stageOf(c) === stageOf(slot.gradeName) && (d(c).match(/\d+/) || [''])[0] === (d(slot.sectionCode).match(/\d+/) || ['-'])[0]) || classes.find(c => stageOf(c) === stageOf(slot.gradeName)) || null;
  };

  function nameWheel(root) {
    const all = Object.values(attLog()), roster = safeParse(getState(K_ROSTER), {});
    const imported = safeParse(getState('td_v5_classes'), {});
    const listNow = () => { const own = Object.keys(imported).concat(Object.keys(roster), all.map(r => r.cls)); return (Object.keys(imported).length ? own : liveSlots.map(secKey).concat(own)).filter((v, i, a) => v && a.indexOf(v) === i); };
    let classes = listNow();
    const namesOf = (c) => { if (roster[c]) return roster[c]; const r = all.filter(x => x.cls === c).sort((a, b) => a.d.localeCompare(b.d)).pop(); return r ? r.s.map(x => x[0]) : []; };
    const ph = slotPhase(), now = ph && ph.k !== 'late' && ph.k !== 'next' ? ph.o.x : null;
    let mine = (now && (classFor(classes, now) || secKey(now))) || classes[0];
    const d = document.createElement('div');
    d.style.cssText = 'width:640px;box-sizing:border-box;';
    const bt = 'border:1px solid #cbd5e1;background:#fff;color:#1f2937;border-radius:9px;padding:7px 12px;font-family:inherit;font-weight:700;font-size:12.5px;cursor:pointer;';
    d.innerHTML = '<div style="color:#1f2937;padding:14px;display:flex;flex-wrap:wrap;gap:14px;justify-content:center;">' +
      '<div style="flex:1 1 240px;min-width:0;display:flex;flex-direction:column;gap:6px;">' +
        '<select data-wc style="padding:8px;border-radius:8px;font-family:inherit;font-weight:700;">' + '' + '</select>' +
        '<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;"><button type="button" data-w="import" style="' + bt + 'border-color:#0284c7;color:#0369a1;">⤓ استيراد الأسماء من مدرستي</button><span data-state style="font-size:12px;color:#64748b;"></span></div>' +
        '<div data-list style="overflow:auto;max-height:230px;border:1px solid #e2e8f0;border-radius:8px;padding:4px 8px;display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:0 10px;"></div>' +
        '<div data-add><textarea data-wn placeholder="الصق أسماء الفصل هنا، اسم في كل سطر" style="width:100%;height:110px;box-sizing:border-box;font-family:inherit;border:1px solid #cbd5e1;border-radius:8px;padding:8px;"></textarea><button type="button" data-w="save" style="' + bt + '">حفظ الأسماء</button></div>' +
        '<div style="display:flex;gap:6px;flex-wrap:wrap;"><button type="button" data-w="all" style="' + bt + '">الكل</button><button type="button" data-w="none" style="' + bt + '">استبعاد الكل</button><button type="button" data-w="edit" style="' + bt + '">تعديل الأسماء</button></div>' +
        '<label style="font-size:12.5px;"><input type="checkbox" data-once> استبعاد الفائز من الدورة التالية</label>' +
      '</div>' +
      '<div style="flex:none;text-align:center;"><div style="position:relative;width:270px;margin:auto;"><div style="position:absolute;top:-4px;left:123px;border:12px solid transparent;border-top:18px solid #d92d20;z-index:1;"></div><canvas width="540" height="540" style="width:270px;height:270px;"></canvas></div>' +
        '<div data-winner style="font-family:TdShFull,serif;font-size:34px;font-weight:700;line-height:1.5;color:#d92d20;min-height:52px;"></div>' +
        '<button type="button" data-w="spin" style="background:#0284c7;color:#fff;border:0;border-radius:9px;padding:9px 30px;font-family:inherit;font-weight:800;cursor:pointer;">أدِر العجلة</button> <button type="button" data-w="x" style="' + bt + '">إغلاق</button></div></div>';
    const box = panel(root, 'wheel', 'عجلة الاختيار', d, { w: 660, h: 560, center: true, scale: true });
    if (!box) return;
    arFont().then(() => { if (d.isConnected) draw(); });
    const q = (s) => d.querySelector(s), cv = q('canvas'), g = cv.getContext('2d'), win = q('[data-winner]'), sc = q('[data-wc]'), list = q('[data-list]'), ta = q('[data-wn]');
    let angle = 0, busy = false, names = [], out = new Set(), won = null;
    const inside = () => names.filter(n => !out.has(n));
    const draw = () => {
      const n = inside(), N = Math.max(1, n.length), step = 2 * Math.PI / N;
      g.clearRect(0, 0, 540, 540);
      for (let i = 0; i < N; i++) {
        g.save(); g.translate(270, 270); g.rotate(angle + i * step);
        g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 260, 0, step); g.closePath();
        g.fillStyle = ['#0284c7', '#e0f2fe', '#0369a1', '#bae6fd'][i % 4]; g.fill();
        if (n[i]) { g.rotate(step / 2); g.fillStyle = i % 2 ? '#0c4a6e' : '#fff'; g.font = '700 ' + Math.max(16, Math.min(36, 560 / N)) + 'px TdShFull, Tahoma'; g.textAlign = 'right'; g.textBaseline = 'middle'; g.direction = 'rtl'; g.fillText(n[i].split(' ').slice(0, 2).join(' '), 246, 0); }
        g.restore();
      }
    };
    const paint = () => { q('[data-state]').textContent = names.length ? 'في العجلة ' + inside().length + ' من ' + names.length : ''; list.innerHTML = names.map((n, i) => '<label style="display:flex;gap:6px;align-items:center;font-family:TdShFull,serif;font-size:17px;padding:0;"><input type="checkbox" data-n="' + i + '"' + (out.has(n) ? '' : ' checked') + '>' + escHtml(n) + '</label>').join(''); draw(); };
    const load = (edit) => {
      names = namesOf(sc.value); win.textContent = ''; won = null;
      const need = edit || !names.length;
      q('[data-add]').style.display = need ? '' : 'none'; list.style.display = need ? 'none' : 'grid';
      ta.value = names.join('\n'); paint();
    };
    const options = () => { sc.innerHTML = (classes.length ? classes : ['فصلي']).map(c => '<option' + (c === mine ? ' selected' : '') + '>' + escHtml(c) + '</option>').join(''); };
    const status = (t) => { q('[data-state]').textContent = t; };
    // قراءة كل الفصول دفعة واحدة من «قائمة الطلاب»
    const refresh = () => {
      Object.assign(imported, safeParse(getState('td_v5_classes'), {})); Object.assign(roster, safeParse(getState(K_ROSTER), {}));
      classes = listNow(); if (!imported[mine] || !imported[sc.value]) mine = (now && classFor(Object.keys(imported), now)) || Object.keys(imported)[0] || classes[0];
      options(); out = new Set(); load();
    };
    const importNames = async () => {
      const b = q('[data-w="import"]'); if (b.disabled) return;
      b.disabled = true; status('أقرأ طلابك من مدرستي…');
      const r = await importStudents();
      b.disabled = false;
      if (!d.isConnected) return;
      if (Object.keys(r.byClass).length) { mine = imported[sc.value] ? sc.value : (now && classFor(Object.keys(r.byClass), now)) || Object.keys(r.byClass)[0]; return refresh(); }
      const link = Object.values(learnStudentPages())[0] || location.origin + '/SchoolManagment/Actions/MyStudents';
      q('[data-state]').innerHTML = '<span style="color:#b45309;">' + escHtml(r.why || 'لم أجد طلابًا') + '.</span><br><a href="' + escHtml(link) + '" target="_blank" rel="noopener" style="font-weight:800;color:#0369a1;">افتح «قائمة الطلاب» ↗</a> (أو من قائمة مدرستي الجانبية) وستُحفظ الأسماء تلقائيًا، ثم ارجع إلى هنا.';
    };
    // عند العودة من تبويب «قائمة الطلاب»
    const back = () => { if (!d.isConnected) return window.removeEventListener('focus', back); if (Object.keys(safeParse(getState('td_v5_classes'), {})).length && !inside().length && !busy) refresh(); };
    window.addEventListener('focus', back);
    options();
    sc.addEventListener('change', () => { out = new Set(); load(); });
    d.addEventListener('change', (e) => { const n = e.target.dataset.n; if (n === undefined) return; e.target.checked ? out.delete(names[n]) : out.add(names[n]); draw(); q('[data-state]').textContent = 'في العجلة ' + inside().length + ' من ' + names.length; });
    d.addEventListener('click', (e) => {
      const b = e.target.closest('[data-w]'); if (!b) return;
      const w = b.dataset.w;
      if (w === 'x') return box.remove();
      if (busy) return;
      if (w === 'import') return importNames();
      if (w === 'all') { out = new Set(); return paint(); }
      if (w === 'none') { out = new Set(names); return paint(); }
      if (w === 'edit') return load(true);
      if (w === 'save') { roster[sc.value] = ta.value.split('\n').map(s => s.trim()).filter(Boolean); setState(K_ROSTER, JSON.stringify(roster)); out = new Set(); return load(); }
      if (won !== null && q('[data-once]').checked) { out.add(won); won = null; paint(); }
      const n = inside(); if (!n.length) return;
      busy = true; win.textContent = '';
      const pick = Math.floor(Math.random() * n.length), step = 2 * Math.PI / n.length;
      const from = angle % (2 * Math.PI), to = 10 * Math.PI + 1.5 * Math.PI - (pick + 0.5) * step, t0 = performance.now();
      const spin = (t) => { const f = Math.min(1, (t - t0) / 3000); angle = from + (to - from) * (1 - Math.pow(1 - f, 3)); draw(); if (f < 1) requestAnimationFrame(spin); else { busy = false; won = n[pick]; win.textContent = n[pick]; } };
      requestAnimationFrame(spin);
    });
    load();
    if (!Object.keys(imported).length) importNames();
  }

  // ---------- تقارير الحضور ----------
  const attStName = (k) => (ATT_STATUS.find(x => x[0] === k) || [0, '—'])[1];
  function buildAttReport(kind, cls, key) {
    const rows = Object.values(attLog()).filter(r => r.cls === cls && (kind === 'day' ? r.d === key : kind === 'week' ? r.w === key : r.d.slice(0, 7) === key))
      .sort((a, b) => a.d.localeCompare(b.d) || a.per - b.per);
    const names = [];
    rows.forEach(r => r.s.forEach(x => { if (!names.includes(x[0])) names.push(x[0]); }));
    const cols = kind === 'month' ? [] : rows.map(r => r.day + ' ' + r.d.slice(5) + ' (ح' + r.per + ')' + (r.wait ? ' *' : ''));
    const head = ['م', 'اسم الطالب'].concat(cols, ['غياب', 'استئذان', 'الحضور %']);
    const body = names.map((n, i) => {
      const st = rows.map(r => { const f = r.s.find(x => x[0] === n); return f ? f[1] : ''; });
      const c = (k) => st.filter(v => v === k).length, total = st.filter(Boolean).length;
      return [i + 1, n].concat(kind === 'month' ? [] : st.map(v => v ? attStName(v === 'late' ? 'present' : v) : '—'), [c('absent'), c('excused'), total ? Math.round(100 * (c('present') + c('late')) / total) + '%' : '—']);
    });
    return { head, body, sessions: rows.length, wait: rows.some(r => r.wait) };
  }
  const repSel = { kind: 'week', cls: '', key: '' };
  function attReports() {
    let d = document.getElementById('td-att-rep');
    if (!d) {
      d = document.createElement('div'); d.id = 'td-att-rep'; d.dir = 'rtl';
      d.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:rgba(15,23,42,.55);display:flex;align-items:center;justify-content:center;padding:10px;font-family:Tajawal,Segoe UI,sans-serif;';
      mountOverlay(d);
      d.addEventListener('change', e => { const k = e.target.dataset.rk; if (!k) return; repSel[k] = e.target.value; if (k !== 'key') repSel.key = ''; attReports(); });
      d.addEventListener('click', e => {
        if (e.target === d || e.target.closest('[data-rx="close"]')) return d.remove();
        const b = e.target.closest('[data-rx]'); if (!b) return;
        if (b.dataset.rx === 'platform') { const key = ssGet('td_school_key'); if (key) location.href = '/TeachersReports/Students/AttendanceReport/' + key; else studentReports(); return; }
        const r = buildAttReport(repSel.kind, repSel.cls, repSel.key);
        const name = 'تقرير الحضور ' + { day: 'اليومي', week: 'الأسبوعي', month: 'الشهري' }[repSel.kind] + ' - ' + repSel.cls.replace(' / ', ' ') + ' - ' + repSel.key.replace(/\//g, '-');
        if (b.dataset.rx === 'print') return printDoc(name, repTable(r, '#000'), { landscape: r.head.length > 8 });
        const cell = (v) => '"' + String(v).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""') + '"';
        const link = document.createElement('a');
        link.href = URL.createObjectURL(new Blob(['\ufeff' + [r.head].concat(r.body).map(x => x.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
        link.download = name + '.csv'; document.body.appendChild(link); link.click(); link.remove();
      });
    }
    const p = palette(), all = Object.values(attLog());
    const uniq = (a) => a.filter((v, i) => a.indexOf(v) === i);
    const classes = uniq(all.map(r => r.cls)).sort();
    if (!classes.includes(repSel.cls)) repSel.cls = classes[0] || '';
    const mine = all.filter(r => r.cls === repSel.cls);
    const keys = uniq(mine.map(r => repSel.kind === 'day' ? r.d : repSel.kind === 'week' ? r.w : r.d.slice(0, 7))).sort().reverse();
    if (!keys.includes(repSel.key)) repSel.key = keys[0] || '';
    const sel = (k, opts) => '<select data-rk="' + k + '" style="border:1px solid ' + p.border + ';border-radius:8px;padding:7px 10px;font-family:inherit;font-size:12.5px;background:' + p.surface + ';color:' + p.text + ';">' + opts.map(o => '<option value="' + escHtml(o[0]) + '"' + (o[0] === repSel[k] ? ' selected' : '') + '>' + escHtml(o[1]) + '</option>').join('') + '</select>';
    const act = (k, t, solid) => '<button type="button" data-rx="' + k + '" style="border:1px solid ' + p.brand + ';background:' + (solid ? p.brand : p.surface) + ';color:' + (solid ? '#fff' : p.brandDark) + ';border-radius:8px;padding:8px 14px;font-family:inherit;font-size:12.5px;font-weight:800;cursor:pointer;">' + t + '</button>';
    const r = repSel.key ? buildAttReport(repSel.kind, repSel.cls, repSel.key) : null;
    d.innerHTML = '<div style="background:' + p.surface + ';color:' + p.text + ';border-radius:14px;width:100%;max-width:900px;max-height:94dvh;display:flex;flex-direction:column;">' +
      '<div style="padding:12px 14px;border-bottom:1px solid ' + p.borderSoft + ';display:flex;gap:8px;flex-wrap:wrap;align-items:center;"><b style="color:' + p.brandDark + ';margin-inline-end:auto;">تقارير الحضور</b>' +
      (r ? sel('kind', [['day', 'يومي'], ['week', 'أسبوعي'], ['month', 'شهري']]) + sel('cls', classes.map(c => [c, c])) + sel('key', keys.map(k => [k, (repSel.kind === 'week' ? 'أسبوع ' : '') + k])) : '') + '</div>' +
      '<div style="overflow:auto;padding:12px 14px;flex:1;">' + (r ? '<div style="font-size:12px;color:' + p.muted + ';margin-bottom:8px;">' + r.sessions + ' حصة معتمدة من الأداة' + (r.wait ? ' · (*) بانتظار موافقة القائد' : '') + '</div>' + repTable(r, p.borderSoft) :
        '<div style="padding:24px;text-align:center;font-size:13px;color:' + p.muted + ';">لا توجد بيانات بعد. تظهر التقارير بعد أول حصة ترصد حضورها من الأداة.</div>') + '</div>' +
      '<div style="padding:10px 14px;border-top:1px solid ' + p.borderSoft + ';display:flex;gap:8px;flex-wrap:wrap;">' + (r ? act('print', 'طباعة / PDF', true) + act('csv', 'Excel') : '') + act('platform', 'تقرير مدرستي الكامل') + act('close', 'إغلاق') + '</div></div>';
  }
  function repTable(r, line) {
    const td = (v, h) => '<' + (h ? 'th' : 'td') + ' style="border:1px solid ' + line + ';padding:4px 6px;text-align:center;font-size:11.5px;' + (v === 'غائب' ? 'color:#d92d20;font-weight:800;' : '') + '">' + escHtml(String(v)) + '</' + (h ? 'th' : 'td') + '>';
    return '<table style="width:100%;border-collapse:collapse;"><tr>' + r.head.map(v => td(v, true)).join('') + '</tr>' + r.body.map(x => '<tr>' + x.map(v => td(v)).join('') + '</tr>').join('') + '</table>';
  }

  // ---------- منبهات التقويم (تعمل والمتصفح مغلق) ----------
  const DAY_IDX = [['الأحد', 0], ['الاثنين', 1], ['الثلاثاء', 2], ['الأربعاء', 3], ['الخميس', 4]];
  // وقت التنبيه: بداية الحصة + 35 دقيقة (≈ إذا لم يُؤكَّد وقت البداية)
  function alertTime(order, times) {
    const t = times || safeParse(getState(K_TIMES), {});
    const hm = String(t[order] || PERIOD_STARTS[order - 1] || '07:00').split(':');
    const m = +hm[0] * 60 + +hm[1] + 35;
    return (t[order] ? '' : '≈ ') + (Math.floor(m / 60) % 12 || 12) + ':' + String(m % 60).padStart(2, '0');
  }
  const slotsSig = () => liveSlots.map(s => s.dayName + s.periodOrder + s.gradeName + s.sectionCode).sort().join('|');
  function buildIcs(slots, times, now) {
    const stamp = (d) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
    const enc = new TextEncoder();
    const fold = (line) => { let out = '', n = 0; for (const ch of line) { const c = enc.encode(ch).length; if (n + c > 73) { out += '\r\n '; n = 1; } out += ch; n += c; } return out; };
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//tahdeer//ar', 'CALSCALE:GREGORIAN'];
    slots.forEach(s => {
      const day = DAY_IDX.find(x => nrm(x[0]) === nrm(s.dayName));
      const hm = String(times[s.periodOrder] || '').split(':');
      if (!day || hm.length < 2) return;
      // التنبيه قبل نهاية الحصة (45 دقيقة) بعشر دقائق
      const d = new Date(now);
      d.setDate(d.getDate() + ((day[1] - d.getDay() + 7) % 7));
      d.setHours(+hm[0], +hm[1] + 35, 0, 0);
      if (d < now) d.setDate(d.getDate() + 7);
      const title = 'تحضير الطلاب ' + alertTime(s.periodOrder, times);
      lines.push('BEGIN:VEVENT', 'UID:td-' + day[1] + '-' + s.periodOrder + '@tahdeer', 'DTSTAMP:' + stamp(new Date(now)),
        'DTSTART:' + stamp(d), 'DURATION:PT10M', 'RRULE:FREQ=WEEKLY;COUNT=16', 'SUMMARY:' + title,
        'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + title, 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT');
    });
    lines.push('END:VCALENDAR');
    return lines.map(fold).join('\r\n') + '\r\n';
  }
  function exportReminders() {
    try { if (window.Notification && Notification.permission === 'default') Notification.requestPermission(); } catch (e) {}
    const times = realTimes();
    const known = liveSlots.filter(x => times[x.periodOrder]);
    if (!known.length) { showToast('لا توجد أوقات بعد: حضّر حصة أو افتح «تعديل» لحصة محضّرة', 'warn'); return; }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([buildIcs(known, times, Date.now())], { type: 'text/calendar;charset=utf-8' }));
    a.download = 'tahdeer-reminders.ics';
    document.body.appendChild(a); a.click(); a.remove();
    setState('td_v5_ics_sig', slotsSig());
    const left = liveSlots.length - known.length;
    showToast('تم تنزيل ' + known.length + ' تنبيه' + (left ? ' — ' + left + ' حصص بلا وقت بعد' : ''), left ? 'warn' : 'success');
  }

  // ---------- تنبيهات الحصص ----------
  const K_ALERTS = 'td_v5_alerts_on';
  const alertsOn = () => getState(K_ALERTS) !== '0';
  function learnFromPage() {
    const body = txt(document.body).replace(txt(document.getElementById('td-app')), '');
    if (!body.includes('إدارة الحصص')) return;
    const re = /(الحصة\s+\S+)[\s\S]{0,160}?(\d{1,2}:\d\d\s*[صم])/g;
    let m;
    while ((m = re.exec(toLatinDigits(body)))) {
      const order = extractPeriodOrder(m[1]);
      if (order < 99) learnPeriodTime(order, m[2]);
    }
  }
  setInterval(learnFromPage, 700);
  const realTimes = () => safeParse(getState('td_v5_times_real'), {});
  function showAlertsPanel() {
    if (document.getElementById('td-dialog')) return;
    const on = alertsOn();
    const d = document.createElement('div');
    d.id = 'td-dialog'; d.dir = 'rtl';
    d.style.cssText = 'inset:0;background:rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center;font-family:Tahoma,sans-serif;';
    const btn = (v, label, active, color) => '<button type="button" data-v="' + v + '" style="flex:1;border:0;border-radius:8px;padding:9px;font-weight:800;cursor:pointer;color:#fff;background:' + (active ? color : '#cbd5e1') + ';">' + label + '</button>';
    const rows = DAY_IDX.map(day => {
      const list = liveSlots.filter(x => nrm(x.dayName) === nrm(day[0])).sort((a, b) => a.periodOrder - b.periodOrder);
      if (!list.length) return '';
      return '<div style="font-weight:800;margin-top:10px;">' + day[0] + '</div>' + list.map(x =>
        '<div style="display:flex;justify-content:space-between;gap:8px;padding:5px 0;border-bottom:1px solid #e5e7eb;"><span>' + escHtml(x.periodNum + ' · ' + x.gradeName + ' ' + x.sectionCode) + (x.lessonPrepared ? ' ✔' : '') + '</span><span style="white-space:nowrap;">' + (realTimes()[x.periodOrder] ? 'وقت التنبيه <b>' + alertTime(x.periodOrder, realTimes()) + '</b>' : '<span style="color:#64748b;">يظهر بعد التحضير</span>') + '</span></div>').join('');
    }).join('');
    d.innerHTML = '<div style="background:#fff;color:#1f2937;border-radius:12px;width:min(92vw,430px);max-height:85vh;overflow:auto;padding:18px;font-size:13px;">' +
      '<div style="font-weight:800;font-size:16px;margin-bottom:10px;">تنبيهات الحصص</div>' +
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;"><span style="font-weight:700;">تنبيه تحضير الطلاب</span>' +
      '<button type="button" role="switch" aria-checked="' + on + '" data-v="' + (on ? 'off' : 'on') + '" style="display:flex;align-items:center;gap:8px;background:none;border:0;cursor:pointer;font-weight:800;color:#1f2937;">' +
        '<span>' + (on ? 'عدم التفعيل' : 'تفعيل') + '</span>' +
        '<span dir="ltr" style="width:46px;height:26px;border-radius:99px;position:relative;background:' + (on ? '#1d8354' : '#cbd5e1') + ';"><span style="position:absolute;top:3px;left:' + (on ? '23px' : '3px') + ';width:20px;height:20px;border-radius:50%;background:#fff;transition:left .2s;"></span></span>' +
      '</button></div>' + rows +
      '<div style="display:flex;gap:8px;margin-top:14px;">' + btn('ics', 'إضافة إلى تقويم الجوال', true, '#0369a1') + btn('x', 'رجوع', false) .replace('color:#fff', 'color:#1f2937') + '</div></div>';
    d.addEventListener('click', e => {
      const b = e.target.closest('[data-v]'); if (!b) return;
      const v = b.dataset.v;
      d.remove();
      if (v === 'on' || v === 'off') { setState(K_ALERTS, v === 'on' ? '1' : '0'); showAlertsPanel(); }
      if (v === 'on') { try { if (window.Notification && Notification.permission === 'default') Notification.requestPermission(); } catch (err) {} }
      if (v === 'ics') exportReminders();
    });
    mountOverlay(d);
  }

  // ---------- التحضير التلقائي (الأسبوع الحالي والقادم ضمن حد المنصة) ----------
  const K_AUTO = 'td_v5_auto', K_AUTOST = 'td_v5_auto_state';
  const autoOn = () => getState(K_AUTO) === '1';
  let autoBusy = false, autoFresh = true; // فحص فوري عند كل تحميل أو عودة للجدول
  const K_TRIED = 'td_v5_auto_tried';
  let lastAuto = 0;
  let autoNote = '', staleSince = 0;
  function autoSay(t) {
    const d = new Date(), note = t ? t + ' · ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') : '';
    autoNote = note; const el = document.getElementById('td-auto-note'); if (el) el.textContent = note ? ' · ' + note : '';
  }
  // بقايا تحضير توقف (طابور أو سلسلة دون تشغيل) كانت تمنع التلقائي بصمت
  const leftovers = () => getState(K_PREP_BUSY) !== '1' && (getQueue().length || getBatch() || ssGet('td_chain'));
  const dropLeftovers = () => { saveQueue([]); setBatch(null); ssSet('td_chain', ''); staleSince = 0; };
  async function autoPrepTick(byHand) {
    if (!autoOn() || autoBusy) return;
    if (byHand) {
      if (directBusy || getState(K_PREP_BUSY) === '1') { lastAuto = 0; return autoSay('ينتظر انتهاء المهمة الجارية'); }
      dropLeftovers();
    } else {
      if (document.hidden || Date.now() - lastAuto < 600000 || isLessonPrepPage()) return;
      if (leftovers()) { staleSince = staleSince || Date.now(); if (Date.now() - staleSince < 180000) return autoSay('ينتظر انتهاء تحضير سابق'); dropLeftovers(); }
      staleSince = 0;
      if (!idle()) return autoSay(getAtt() ? 'ينتظر إغلاق رصد الحضور' : 'ينتظر انتهاء المهمة الجارية');
      const held = safeParse(getState(K_AUTOST), null);
      if (held && held.stopped && Date.now() - held.stopped < 30 * 60000) return autoSay('موقوف 30 دقيقة بعد زر الإيقاف');
    }
    if (!canDirect()) return autoSay('ينتظر فتح الجدول الدراسي');
    autoBusy = true; lastAuto = Date.now();
    try {
      if (byHand) { directBusy = true; job = { title: 'التحضير التلقائي', pct: 3, stop: false, line: 'حصص الأيام السبعة القادمة', note: 'قراءة الجداول…' }; renderRunBanner(); }
      let all;
      try { all = await windowTargets(); } finally { if (byHand) { directBusy = false; renderRunBanner(); } }
      const tried = safeParse(getState(K_TRIED), {});
      const todo = all.filter(t => { const x = tried[t.week + '|' + t.slot.id]; return !x || Date.now() - x.t > 3 * 3600000 || x.n < 3; });
      if (!todo.length) {
        autoSay(all.length ? 'تعذّرت ' + all.length + ' بعد ثلاث محاولات' : 'لا حصص تنتظر');
        if (byHand) showToast(all.length ? 'التحضير التلقائي: تعذّرت ' + all.length + ' حصة بعد ثلاث محاولات' : 'التحضير التلقائي مفعّل: لا توجد حصص تنتظر التحضير الآن', all.length ? 'error' : 'success');
        return;
      }
      if (!autoOn() || directBusy || getState(K_PREP_BUSY) === '1') { lastAuto = 0; return; }
      todo.forEach(t => { const k = t.week + '|' + t.slot.id, x = tried[k]; tried[k] = { t: Date.now(), n: x && Date.now() - x.t < 3 * 3600000 ? x.n + 1 : 1 }; });
      setState(K_TRIED, JSON.stringify(tried));
      autoSay('يحضّر ' + todo.length);
      await quickDirect(todo, { kind: 'التحضير التلقائي', quick: false, auto: true, addsOf: autoAddsOf });
    } catch (e) {
      console.warn('[TD5][auto]', e); lastAuto = Date.now() - 540000; autoSay(sessionLost ? SESSION_MSG : 'تعذّرت قراءة الجدول، يعيد المحاولة بعد دقيقة');
      if (byHand) showToast('التحضير التلقائي: تعذّرت قراءة الجدول، وسأعيد المحاولة بعد دقيقة', 'error');
    }
    finally { autoBusy = false; }
  }
  setInterval(() => { autoPrepTick().catch(e => console.error('[TD5]', e)); }, 5000);
  const K_NOPLAN = 'td_v5_noplan';
  const noPlanOk = () => getState(K_NOPLAN) === '1';
  const hasPlan = () => Object.values(myDists()).some(d => d.approved);
  function askNoPlan() {
    if (document.getElementById('td-dialog')) return;
    const p = palette(), d = document.createElement('div');
    d.id = 'td-dialog'; d.dir = 'rtl';
    d.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:rgba(15,23,42,.6);display:flex;align-items:center;justify-content:center;padding:14px;font-family:Tajawal,Segoe UI,sans-serif;';
    const b = 'flex:1;border-radius:10px;padding:11px;font-weight:800;font-size:13.5px;cursor:pointer;font-family:inherit;';
    d.innerHTML = '<div style="background:' + p.surface + ';color:' + p.text + ';border-radius:16px;max-width:440px;width:100%;padding:18px;border-top:6px solid #f59e0b;">' +
      '<div style="font-weight:800;font-size:16px;margin-bottom:8px;">لم يتم اعتماد «توزيع المنهج»</div>' +
      '<div style="font-size:13px;line-height:2;">هل توافق على أن يبدأ التحضير التلقائي اعتمادًا على <b>آخر درس حُضّر</b> لحصة مشابهة (المادة والفصل نفسه)؟</div>' +
      '<div style="font-size:12px;line-height:1.9;color:' + p.muted + ';margin-top:6px;">ننصح باعتماد التوزيع من «' + hubName() + '» ثم «توزيع المنهج» للحفاظ على التسلسل.</div>' +
      '<div style="display:flex;gap:8px;margin-top:14px;"><button type="button" data-np="1" style="' + b + 'border:none;background:' + p.brand + ';color:#fff;">نعم، ابدأ</button><button type="button" data-np="0" style="' + b + 'border:1px solid ' + p.border + ';background:' + p.surface + ';color:' + p.text + ';">لا</button></div></div>';
    d.addEventListener('click', (e) => {
      const x = e.target.closest('[data-np]'); if (!x) return;
      d.remove();
      if (x.dataset.np === '1') { setState(K_NOPLAN, '1'); setState(K_AUTO, '1'); setState(K_AUTOST, null); showToast('بدأ التحضير التلقائي من آخر درس محضّر', 'success'); }
      else { setState(K_AUTO, null); setState(K_NOPLAN, null); saveQueue([]); setBatch(null); showToast('أُوقف التحضير التلقائي. اعتمد «توزيع المنهج» من «' + hubName() + '» ثم فعّله', 'warn'); }
      lastSig = ''; renderDashboard();
    });
    mountOverlay(d);
  }
  const distOf = (slot) => Object.entries(myDists()).find(([, d]) => slotFits(d, slot));
  // عنوان درس الحصة المحضّرة: تُقرأ صفحتها في إطار خفي دون مغادرة الجدول
  async function readLessonTitle(href, titles) {
    const f = document.createElement('iframe');
    f.style.cssText = 'position:fixed;left:-3000px;top:0;width:1200px;height:800px;border:0;';
    document.body.appendChild(f);
    try {
      f.src = href;
      let ready = 0;
      for (let i = 0; i < 60; i++) {
        await sleep(200);
        let doc; try { doc = f.contentDocument; } catch (e) { return ''; }
        if (!doc || !doc.body) continue;
        const hit = Array.from(doc.querySelectorAll('.nav-link small, .nav-link, [role="tab"]')).map(e => nrm(e.textContent)).find(t => titles.has(t));
        if (hit) return hit;
        // اكتمل تحميل الصفحة ومضت ثوانٍ دون عنوان: لا ننتظر أكثر
        if (doc.readyState === 'complete' && doc.body.children.length && ++ready > 20) break;
      }
      return '';
    } finally { f.remove(); }
  }
  // يعتبر كل ما قبل الدرس منجزًا، وللدرس نفسه عدد حصصه المحضّرة
  function seedSeq(pathKey, dist, slot, title, times) {
    const per = perLesson(), prev = seqGet(pathKey, slot);
    const units = dist.units.map(u => ({ t: nrm(u.title), l: u.lessons.map(x => nrm(x.title)) }));
    // عنوان مثل «التهيئة» يتكرر في الفصول: نأخذ الفصل الذي وصل إليه السجل
    const matches = units.map((u, i) => u.l.includes(title) ? i : -1).filter(i => i >= 0);
    if (!matches.length) return false;
    const reached = matches.filter(i => i <= prev.done.length).pop();
    const ui_ = reached === undefined ? matches[0] : reached, u = units[ui_], li = u.l.indexOf(title);
    const q = { count: {}, done: units.slice(0, ui_).map(x => x.t) };
    u.l.slice(0, li).forEach(l => { q.count[u.t + '>' + l] = per; });
    q.count[u.t + '>' + title] = Math.max(1, times);
    if (li === u.l.length - 1 && times >= per) q.done.push(u.t);
    const all = safeParse(getState(K_SEQ), {});
    all[seqKey(pathKey, slot)] = q; setState(K_SEQ, JSON.stringify(all));
    return true;
  }
  const K_ANCHOR = 'td_v5_anchor';
  async function learnAnchors(only) {
    const wk = (syncRealWeekDateFromMadrasati(true) || {}).rawStart; if (!wk) return;
    const rank = (x) => dayIdx(x) * 100 + x.periodOrder;
    const bySec = new Map();
    liveSlots.filter(x => x.lessonPrepared).sort((a, b) => rank(b) - rank(a)).forEach(x => { const k = x.subjectName + '|' + x.sectionCode; (bySec.get(k) || bySec.set(k, []).get(k)).push(x); });
    const seen = safeParse(getState(K_ANCHOR), {});
    for (const [k, list] of bySec) {
      if (only && !only.has(k)) continue;
      const found = distOf(list[0]); if (!found || found[1].approved) continue;
      const mark = wk + '#' + String(1000 + rank(list[0]));
      if (seen[k] && seen[k] >= mark) continue;
      const titles = new Set(found[1].units.reduce((a, u) => a.concat(u.lessons.map(l => nrm(l.title))), []));
      let title = '', times = 0;
      showToast('أقرأ آخر درس حُضّر: ' + list[0].subjectName + ' ' + list[0].sectionCode + '…');
      for (const x of list.slice(0, perLesson() > 1 ? 3 : 1)) {
        const cell = findLiveCellForSlot(x);
        const a = cell && (cell.closest('a[href*="ManageLecture"]') || cell.querySelector('a[href*="ManageLecture"]'));
        if (!a) continue;
        const t = await readLessonTitle(a.href, titles);
        if (!t || (title && t !== title)) break;
        title = t; times++;
      }
      if (title && seedSeq(found[0], found[1], list[0], title, times)) { seen[k] = mark; setState(K_ANCHOR, JSON.stringify(seen)); }
    }
  }
  const hasAnchor = (slot) => { const f = distOf(slot); return !!f && !f[1].approved && !!safeParse(getState(K_SEQ), {})[seqKey(f[0], slot)]; };

  const anchorKey = (x) => x.subjectName + '|' + x.sectionCode;
  const hasHistory = (slot) => { const all = safeParse(getState(K_SEQ), {}); return Object.keys(all).some(k => k.endsWith('|' + slot.sectionCode) && Object.keys((all[k] || {}).count || {}).length && (!distOf(slot) || k === seqKey(distOf(slot)[0], slot))); };
  const allowedFirst = (slot) => !!safeParse(getState('td_v5_fromfirst'), {})[anchorKey(slot)];
  const hasStart = (slot) => hasAnchor(slot) || hasHistory(slot) || allowedFirst(slot);
  // آخر درس من هذا الأسبوع، وإلا فمن الأسبوع الماضي ثم العودة
  async function findAnchors(slots) {
    const need = () => new Set(slots.filter(x => !hasStart(x)).map(anchorKey));
    if (!need().size) return;
    await learnAnchors(need());
    if (!need().size || !gridScan(true)) return;
    const cur = (syncRealWeekDateFromMadrasati(true) || {}).rawStart; if (!cur) return;
    const sun = new Date(anchorFromRawStart(cur) || nearestSunday()); sun.setDate(sun.getDate() - 7);
    showToast('أبحث في الأسبوع السابق عن آخر درس…');
    try {
      if (await ensureWeekStart(normHijri(formatHijriDate(sun)))) { await sleep(500); scrapeSchedule(); await learnAnchors(need()); }
    } finally { await ensureWeekStart(cur); await sleep(500); scrapeSchedule(); renderDashboard(); }
  }
  function askFromFirst(slots, done) {
    if (document.getElementById('td-dialog')) return;
    const p = palette(), d = document.createElement('div'), names = Array.from(new Set(slots.map(x => x.subjectName + ' — ' + x.gradeName + ' ' + x.sectionCode)));
    d.id = 'td-dialog'; d.dir = 'rtl';
    d.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:rgba(15,23,42,.6);display:flex;align-items:center;justify-content:center;padding:14px;font-family:Tajawal,Segoe UI,sans-serif;';
    const b = 'flex:1;border-radius:10px;padding:11px;font-weight:800;font-size:13.5px;cursor:pointer;font-family:inherit;';
    d.innerHTML = '<div style="background:' + p.surface + ';color:' + p.text + ';border-radius:16px;max-width:440px;width:100%;padding:18px;border-top:6px solid #f59e0b;">' +
      '<div style="font-weight:800;font-size:16px;margin-bottom:8px;">لم أجد درسًا محضّرًا سابقًا</div><div style="font-size:13px;line-height:2;">' + names.map(escHtml).join('<br>') + '<br>هل أبدأ بأول درس في المقرر؟</div>' +
      '<div style="display:flex;gap:8px;margin-top:14px;"><button type="button" data-ff="1" style="' + b + 'border:none;background:' + p.brand + ';color:#fff;">نعم، ابدأ من أول درس</button><button type="button" data-ff="0" style="' + b + 'border:1px solid ' + p.border + ';background:' + p.surface + ';color:' + p.text + ';">لا، تخطَّها</button></div></div>';
    d.addEventListener('click', (e) => {
      const x = e.target.closest('[data-ff]'); if (!x) return;
      d.remove();
      if (x.dataset.ff === '1') { const all = safeParse(getState('td_v5_fromfirst'), {}); slots.forEach(s => { all[anchorKey(s)] = 1; }); setState('td_v5_fromfirst', JSON.stringify(all)); }
      done(x.dataset.ff === '1');
    });
    mountOverlay(d);
  }
  // تحضير حصة واحدة: إن لم يكن هناك توزيع معتمد نعرف آخر درس أولًا ثم نبدأ
  let prepBusyOne = false;
  async function prepareOne(slotId, kind) {
    const slot = liveSlots.find(s => s.id === slotId);
    if (!slot || prepBusyOne) return;
    saveQueue([]); setBatch(null); setState('td_v5_kind', kind || 'تحضير الدرس');
    if (!slot.lessonPrepared && !distReady(slot) && distOf(slot) && !hasStart(slot)) {
      prepBusyOne = true;
      showToast('أبحث عن آخر درس لهذا الفصل…');
      try { await findAnchors([slot]); } catch (e) { console.error('[TD5]', e); } finally { prepBusyOne = false; }
    }
    startSlotPreparation(slotId, null);
  }

  function toggleAuto() {
    if (!autoOn()) {
      setState(K_AUTO, '1'); setState(K_AUTOST, null); setState(K_TRIED, null); lastAuto = 0; autoSay('');
      showToast('فُعّل التحضير التلقائي: يحضّر حصص الأيام السبعة بإضافات آخر تحضير ما دامت مدرستي مفتوحة', 'success');
      renderDashboard(); autoPrepTick(true).catch(e => console.error('[TD5]', e)); return;
    } else {
      setState(K_AUTO, null); setState(K_NOPLAN, null); saveQueue([]); setBatch(null);
      showToast('أُوقف التحضير التلقائي', 'warn'); autoSay('');
    }
    renderDashboard();
  }

  // ---------- الحضور والتحفيز ----------
  const K_ATT = 'td_v5_att';
  const K_ATTLOG = 'td_v5_attlog';
  const attLog = () => safeParse(getState(K_ATTLOG), {});
  const getAtt = () => safeParse(getState(K_ATT), null);
  const setAtt = (a) => setState(K_ATT, a ? JSON.stringify(a) : null);
  const ATT_STATUS = [
    ['present', 'حاضر', ['حاضر']],
    ['absent', 'غائب', ['غائب']],
    ['late', 'متأخر', ['متأخر', 'تأخر']],
    ['excused', 'مستأذن', ['مستأذن', 'بعذر', 'معذور']]
  ];
  // سبب عدم توفر تحضير الطلاب بحسب وقت الحصة
  function attWhy(slot) {
    const t = slotStart(slot), now = Date.now();
    if (slot.attendanceDone) return 'تم تحضير طلاب هذه الحصة من قبل.';
    if (t !== null && now < t) return 'لم يحن بعد موعد تحضير طلاب هذه الحصة.';
    if (t !== null && now > t + 60 * 60000) return 'انتهى وقت تحضير الطلاب لهذه الحصة.';
    return 'تحضير الطلاب غير متاح الآن: لا يظهر زر «الحضور والتحفيز» لهذه الحصة (ربما سُجّل الحضور من قبل).';
  }
  function attUnavailable(a, slot) {
    a.phase = 'na'; a.msg = attWhy(slot); setAtt(a); renderAttPanel();
  }
  // رصد الحضور من داخل الأداة: الكشف يُقرأ من صفحة الحصة في إطار مخفي، والمعلم يحدد ثم يضغط الحفظ، والأداة تضغط أزرار المنصة نفسها
  const ATT_KIND = ['حاضر', 'غائب', 'متأخر'];
  const attCode = (kind, excused) => kind === 0 ? '0' : kind === 1 ? (excused ? '1' : '2') : (excused ? '4' : '3');
  function findSlot(sid, id) {
    const mine = todaySlots().find(o => o.x.id === id && (!sid || o.sid === sid)); if (mine) return mine.x;
    const live = sid === sidNow() && liveSlots.find(v => v.id === id); if (live) return live;
    const real = syncRealWeekDateFromMadrasati(), all = safeParse(getState(K_ALL), {});
    const w = real && all[sid] && all[sid].weeks && all[sid].weeks[normHijri(real.rawStart)];
    return (w && w.slots.find(v => v.id === id)) || liveSlots.find(v => v.id === id) || null;
  }
  const notYet = (slot) => 'لم يحن بعد: هذه حصة ' + slot.dayName + ' ' + (slot.hdate || slotHijriDate(slot.dayName) || '') + '.';
  const isFuture = (x) => { const t = slotStart(x); return t !== null && t > Date.now(); };
  const attLabel = (x) => cardAtt(x) ? '✔ تم رصد حضور الطلاب' : isFuture(x) ? '🕒 لم يحن رصد الحضور' : '👥 حضور الطلاب';
  const attLook = (x) => attStyle(cardAtt(x)) + (!cardAtt(x) && isFuture(x) ? 'background:#e2e8f0;color:#64748b;box-shadow:none;' : '');
  // صفحة الحصة في إطار مخفي: فتح الكشف وقراءته
  const sheetQuery = (c, t0) => { const d = new Date(t0); d.setDate(d.getDate() - d.getDay()); return Object.assign({}, c.q, { date: d.getFullYear() + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + String(d.getDate()).padStart(2, '0') }); };
  function sheetFrame() {
    const f = document.createElement('iframe'); f.setAttribute('aria-hidden', 'true'); f.tabIndex = -1;
    f.style.cssText = 'position:fixed;left:-3000px;top:0;width:1200px;height:800px;border:0;';
    document.body.appendChild(f);
    const wait = async (fn, times) => { for (let i = 0; i < times; i++) { await sleep(150); try { const d = f.contentDocument, v = d && d.body && fn(d); if (v) return v; } catch (e) {} } return null; };
    const open = async (page) => {
      f.src = 'about:blank'; await sleep(50); f.src = page;
      const btn = await wait(d => d.querySelector('[onclick*="getAttend("]'), 100);
      if (!btn) return null;
      await sleep(300); btn.click();
      return wait(d => d.querySelector('#lectureContent input[name="List[0].AttendStatusId"]') && d, 100);
    };
    return { f, wait, open };
  }
  const sheetSaved = (d) => !!d.querySelector('#lectureContent [name="isUpdate"][value="true" i]');
  // هل رُصدت الحصة في المنصة من خارج الأداة؟ قراءة فقط دون أي حفظ
  async function probeAtt(o) {
    const c = canDirect() && weekCtx(); if (!c || directBusy) return;
    const home = c.sid; let switched = false, sh = null;
    directBusy = true; job = { title: 'التحقق من رصد الحضور', line: slotLine(o.x), pct: 40, stop: false, note: 'قراءة فقط' };
    try {
      if (o.sid && o.sid !== home) { switched = true; await useSchool(o.sid); }
      const x = (await rawSchedule(o.sid || home, sheetQuery(c, o.t))).find(v => v.slot.id === o.x.id);
      if (x && /ManageLecture/i.test(x.href)) {
        sh = sheetFrame();
        const u = new URL(x.href, location.origin), d = await sh.open(u.pathname + u.search);
        if (d && sheetSaved(d)) markAttSent(o.x, o.x.hdate || formatHijriDate(new Date()));
      }
    } catch (e) { console.warn('[TD5][att-probe]', e); }
    finally {
      if (sh) sh.f.remove();
      if (switched) await useSchool(home).catch(() => showToast('حدّث الصفحة قبل المتابعة', 'warn'));
      directBusy = false; renderRunBanner(); nowSig = ''; slotCache.t = 0; lastSig = ''; renderDashboard(); renderNow();
    }
  }
  const K_AUTOATT = 'td_v5_auto_att';
  const autoAttOn = () => false; // أُلغي الزر، ويبقى التحقق من الرصد للقراءة فقط
  function toggleAutoAtt() {
    const on = !autoAttOn(); setState(K_AUTOATT, on ? '1' : null); attProbed.clear(); lastSig = ''; renderDashboard();
    showToast(on ? 'سيُفتح كشف الحضور عند بدء كل حصة، والحفظ بضغطتك. أبقِ صفحة مدرستي مفتوحة.' : 'أُوقف فتح الكشف التلقائي', on ? 'success' : 'info');
    if (on) { try { if (window.Notification && Notification.permission === 'default') Notification.requestPermission(); } catch (e) {} setTimeout(attTick, 500); }
  }
  const attProbed = new Map();
  let attTicking = false;
  async function attTick() {
    if (attTicking || demo || !workingNow() || !canDirect() || !idle() || document.getElementById('td-roster') || document.getElementById('td-board')) return;
    attTicking = true;
    try {
      const now = Date.now(), M = 60000;
      const open = todaySlots().filter(o => o.t <= now && !attDone(o.x));
      const run = open.filter(o => now < o.t + 60 * M).pop();
      const due = [run].concat(open).find(o => o && now - (attProbed.get(o.sid + o.x.id) || 0) > (o === run ? 5 : 30) * M);
      if (due) { attProbed.set(due.sid + due.x.id, now); await probeAtt(due); }
      if (!run || !autoAttOn() || attDone(run.x) || !idle() || document.getElementById('td-roster') || document.getElementById('td-board')) return;
      const key = 'td_autoatt_' + dateKey(formatHijriDate(new Date())) + run.x.id;
      if (getState(key)) return;
      setState(key, '1');
      try { if (window.Notification && Notification.permission === 'granted') new Notification('كشف الحضور جاهز', { body: slotLine(run.x), tag: key }); } catch (e) {}
      await attRoster(run.sid || sidNow(), run.x.id, true);
    } catch (e) { console.warn('[TD5][att-tick]', e); }
    finally { attTicking = false; }
  }
  setTimeout(attTick, 6000);
  setInterval(attTick, 20000);
  async function attRoster(sid, id, auto) {
    const slot = findSlot(sid, id); if (!slot) return startAttendance(id);
    const t0 = slotStart(slot);
    if (t0 !== null && Date.now() < t0) return showToast(notYet(slot), 'warn');
    const c = canDirect() && weekCtx();
    if (!c || t0 === null || document.getElementById('td-roster')) return startAttendance(id);
    if (directBusy || getState(K_PREP_BUSY) === '1') return showToast('انتظر حتى تنتهي المهمة الجارية', 'info');
    const home = c.sid, date = slot.hdate || slotHijriDate(slot.dayName);
    const q = sheetQuery(c, t0);
    const box = document.createElement('div'); box.id = 'td-roster'; box.dir = 'rtl';
    box.style.cssText = 'position:fixed;inset:0;z-index:2147483646;background:rgba(15,23,42,.55);display:flex;align-items:center;justify-content:center;font-family:Tajawal,Segoe UI,Tahoma,sans-serif;';
    box.innerHTML = '<div style="background:#fff;color:#1f2937;border-radius:14px;width:min(94vw,520px);max-height:92vh;display:flex;flex-direction:column;overflow:hidden;">' +
      '<div style="padding:12px 16px;border-bottom:1px solid #e5e7eb;"><b style="font-size:17px;">تحضير الطلاب</b><div style="font-size:12px;color:#64748b;">' + escHtml(slotLine(slot)) + '</div></div>' +
      '<div data-body style="padding:10px 16px;overflow:auto;flex:1;font-size:14px;">جاري قراءة كشف الطلاب…</div>' +
      '<div style="padding:12px 16px;border-top:1px solid #e5e7eb;display:flex;gap:10px;align-items:center;"><button type="button" data-save disabled style="background:#1d8354;color:#fff;border:0;border-radius:8px;padding:10px 26px;font-family:inherit;font-weight:800;cursor:pointer;opacity:.5;">حفظ</button>' +
      '<button type="button" data-close style="background:none;border:1px solid #cbd5e1;border-radius:8px;padding:9px 18px;font-family:inherit;cursor:pointer;">إلغاء</button><span data-sum style="font-size:12.5px;font-weight:800;margin-inline-start:auto;"></span></div></div>';
    document.body.appendChild(box);
    const rem = document.getElementById('td-remind'); if (rem) rem.remove();
    const body = box.querySelector('[data-body]'), saveBtn = box.querySelector('[data-save]'), sum = box.querySelector('[data-sum]');
    const sh = sheetFrame(), f = sh.f, wait = sh.wait;
    let switched = false, closed = false, students = [], page = '';
    const close = async () => {
      if (closed) return; closed = true; box.remove(); f.remove();
      if (switched) await useSchool(home).catch(() => showToast('حدّث الصفحة قبل المتابعة', 'warn'));
      directBusy = false; renderRunBanner(); nowSig = ''; slotCache.t = 0; lastSync = 0; lastSig = ''; renderDashboard(); renderNow();
    };
    const openSheet = () => sh.open(page);
    let recorded = false, first = '';
    const codes = () => students.map(x => attCode(x.kind, x.excused) + ':' + x.star).join();
    const readSheet = (d) => {
      const out = [];
      for (let i = 0; ; i++) {
        const radios = d.querySelectorAll('#lectureContent input[name="List[' + i + '].AttendStatusId"]'); if (!radios.length) break;
        const tr = radios[0].closest('tr'), on = Array.from(radios).find(r => r.checked), v = on ? on.value : '0';
        out.push({ name: (tr && tr.cells[0] ? tr.cells[0].textContent : 'طالب ' + (i + 1)).replace(/\s+/g, ' ').trim(), kind: v === '0' ? 0 : v === '1' || v === '2' ? 1 : 2, excused: v === '1' || v === '4', stars: starsOf(tr) });
        const last = out[out.length - 1]; last.star = last.stars ? last.stars.filled : 0;
      }
      return out;
    };
    const saveOf = (d) => Array.from(d.querySelectorAll('#lectureContent button[name="SendAttend"]')).find(b => /حفظ|إرسال/.test(b.textContent));
    const paint = () => {
      const n = (k) => students.filter(x => x.kind === k).length;
      // المتأخر (إن سجلته المدرسة) يظهر حاضرًا وتبقى حالته كما هي عند الحفظ
      body.innerHTML = students.map((x, i) => '<div style="display:flex;flex-wrap:wrap;align-items:center;gap:4px 8px;padding:8px 0;border-bottom:1px solid #f1f5f9;"><span style="flex:1 1 100%;font-weight:700;">' + (i + 1) + '. ' + escHtml(x.name) + '</span>' +
        ['حاضر', 'غائب'].map((label, k) => { const on = k ? x.kind === 1 : x.kind !== 1, col = ['#1d8354', '#d92d20'][k]; return '<button type="button" data-i="' + i + '" data-k="' + k + '" style="border:1px solid ' + col + ';background:' + (on ? col : '#fff') + ';color:' + (on ? '#fff' : col) + ';border-radius:8px;padding:6px 16px;font-family:inherit;font-weight:700;font-size:13px;cursor:pointer;">' + label + '</button>'; }).join('') +
        (x.kind === 1 ? '<label style="font-size:12px;"><input type="checkbox" data-x="' + i + '"' + (x.excused ? ' checked' : '') + '> بعذر</label>' : '') +
        (x.stars ? '<span style="display:inline-flex;margin-inline-start:auto;">' + [1, 2, 3].map(v => '<button type="button" data-i="' + i + '" data-star="' + v + '" aria-label="تحفيز ' + v + '" style="border:0;background:none;padding:2px 5px;font-size:26px;line-height:1;cursor:pointer;color:' + (x.star >= v ? '#f59e0b' : '#cbd5e1') + ';">★</button>').join('') + '</span>' : '') +
        '</div>').join('');
      sum.textContent = 'حاضر ' + (students.length - n(1)) + ' · غائب ' + n(1);
    };
    box.addEventListener('click', async (e) => {
      const k = e.target.closest('[data-k]');
      if (k) { const st = students[+k.dataset.i]; if (+k.dataset.k === 1) st.kind = 1; else if (st.kind === 1) st.kind = 0; return paint(); }
      const star = e.target.closest('[data-star]');
      if (star) { const st = students[+star.dataset.i], v = +star.dataset.star; st.star = st.star === v ? 0 : v; return paint(); }
      const x = e.target.closest('[data-x]');
      if (x) { students[+x.dataset.x].excused = x.checked; return; }
      if (e.target.closest('[data-close]')) return close();
      if (!e.target.closest('[data-save]') || saveBtn.disabled) return;
      if (recorded && codes() === first) { showToast('✅ الحصة مرصودة مسبقًا', 'success'); return close(); }
      saveBtn.disabled = true; saveBtn.style.opacity = '.5'; const label = saveBtn.textContent; saveBtn.textContent = 'جاري ' + label + '…';
      const fail = (m) => { sum.textContent = m; sum.style.color = '#b42318'; saveBtn.textContent = label; };
      try {
        const d = f.contentDocument;
        for (let i = 0; i < students.length; i++) {
          const s = students[i], code = attCode(s.kind, s.excused);
          const main = d.querySelectorAll('#lectureContent input[name="Attend[' + i + ']"]');
          if (main[s.kind]) main[s.kind].click();
          const r = d.querySelector('#lectureContent input[name="List[' + i + '].AttendStatusId"][value="' + code + '"]');
          if (r && !r.checked) r.click();
          if (!r || !r.checked) return fail('تعذّر تحديد حالة ' + s.name + '، ارصدها من المنصة');
          const now = starsOf(r.closest('tr'));
          if (now && s.star !== now.filled) { const n = s.star || now.filled; if (n > 0) { hardClick(now.els[n - 1]); await sleep(80); } }
        }
        const btn = saveOf(d); if (!btn) return fail('لم أجد زر الحفظ في صفحة الحصة');
        const approval = /إرسال/.test(btn.textContent);
        btn.click();
        await wait(n => n !== d && n.readyState === 'complete', 80);
        let ok = approval;
        if (!approval) {
          const again = await openSheet();
          const now = again ? readSheet(again) : [];
          ok = !!again && sheetSaved(again) && now.length === students.length && now.every((v, i) => attCode(v.kind, v.excused) === attCode(students[i].kind, students[i].excused));
          if (ok && now.some((v, i) => v.star !== students[i].star)) showToast('حُفظ الحضور، ولم تتأكد نجوم التحفيز. راجعها في المنصة.', 'warn');
        }
        if (!ok) return fail('ضغطت الحفظ ولم يتأكد. راجع كشف الحصة في المنصة.');
        markAttSent(slot, date);
        showToast(approval ? 'أُرسل الرصد للموافقة' : '✅ تم رصد حضور الطلاب', 'success');
        await close();
      } catch (e2) { console.warn('[TD5][att]', e2); fail('خطأ أثناء الحفظ. راجع كشف الحصة في المنصة.'); }
    });
    const giveUp = async (m) => { if (closed) return; await close(); if (auto) return showToast('تعذّر فتح الكشف تلقائيًا، اضغط «تحضير الطلاب»', 'warn'); showToast(m, 'warn'); startAttendance(id); };
    directBusy = true; job = { title: 'تحضير الطلاب', line: slotLine(slot), pct: 40, stop: false, note: '' };
    try {
      if (sid && sid !== home) { switched = true; await useSchool(sid); }
      const x = (await rawSchedule(sid || home, q)).find(v => v.slot.id === id);
      if (closed) return;
      if (!x || !/ManageLecture/i.test(x.href)) return giveUp('لا توجد صفحة حصة لهذا الدرس في الجدول، وأفتح الرصد بالطريقة المعتادة');
      const u = new URL(x.href, location.origin); page = u.pathname + u.search;
      const d = await openSheet();
      if (closed) return;
      if (!d) return giveUp('تعذّر فتح الكشف داخل الأداة، وأفتحه بالطريقة المعتادة');
      students = readSheet(d); paint(); first = codes(); recorded = sheetSaved(d);
      if (recorded) { markAttSent(slot, date); body.insertAdjacentHTML('afterbegin', '<div style="background:#ecfdf5;color:#15803d;border-radius:8px;padding:6px 10px;font-weight:800;margin-bottom:4px;">✅ هذه الحصة مرصودة. عدّل ثم احفظ إن أردت.</div>'); }
      const btn = saveOf(d);
      if (!btn) { sum.textContent = 'الرصد مغلق لهذه الحصة في المنصة'; return; }
      saveBtn.textContent = btn.textContent.trim(); saveBtn.disabled = false; saveBtn.style.opacity = '1';
    } catch (e) { console.warn('[TD5][att]', e); giveUp('تعذّر قراءة الكشف، وأفتحه بالطريقة المعتادة'); }
  }
  function startAttendance(slotId) {
    const sl = liveSlots.find(s => s.id === slotId);
    if (!sl) return;
    const t0 = slotStart(sl);
    if (t0 !== null && Date.now() < t0) return showToast(notYet(sl), 'warn'); // قبل بدء الحصة، اليوم أو بعده
    const rg = syncRealWeekDateFromMadrasati(true);
    setAtt({ slotId, slot: sl, date: slotHijriDate(sl.dayName), weekStart: rg ? rg.rawStart : currentWeekKey(), phase: 'open', started: Date.now(), clicked: false, clickN: 0, students: [], msg: 'جاري التحضير لفتح الحصة…' });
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
    // true/false = دليل مؤكد من الصفحة، null = لا يمكن الجزم
    const isOn = (el) => {
      const inp = el.querySelector('input') || el.control || (el.previousElementSibling && el.previousElementSibling.tagName === 'INPUT' ? el.previousElementSibling : null);
      if (inp && (inp.type === 'radio' || inp.type === 'checkbox')) return !!inp.checked;
      const ar = el.getAttribute('aria-pressed') || el.getAttribute('aria-checked') || el.getAttribute('aria-selected');
      if (ar) return ar === 'true';
      if (/(^|\s|-)(active|checked|selected)(\s|$)/i.test(String(el.getAttribute('class') || ''))) return true;
      return null;
    };
    const tinted = (el) => !!hueClass(parseRGB(getComputedStyle(el).backgroundColor));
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
      const map = {}, sure = {}; let cur = null;
      inside.forEach(x => { map[x.st] = x.el; sure[x.st] = isOn(x.el); if (sure[x.st]) cur = x.st; });
      if (!cur) { const c = inside.filter(x => sure[x.st] === null && tinted(x.el)); if (c.length === 1) cur = c[0].st; }
      groups.push({ name, status: cur, sure, ctrls: map, row, stars: starsOf(row) });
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
  let sessPageCache = { t: 0, v: false };
  function isSessionManagePage() {
    if (Date.now() - sessPageCache.t < 900) return sessPageCache.v;
    let v = false;
    try { v = !!document.body && nrm((document.body.innerText || '').slice(0, 3500)).includes('ادارهالحصص'); } catch (e) {}
    sessPageCache = { t: Date.now(), v };
    return v;
  }
  function isAttendanceFlowPage() {
    if (isSessionManagePage()) return true;
    return !!(findBtn(['عودة'], { exact: true }) && findBtn(['إرسال للموافقة', 'ارسال للموافقة', 'حفظ'], { exact: true }));
  }
  function periodOfText(tx) {
    const n = nrm(toLatinDigits(tx));
    let best = 0, pos = 1e9;
    PERIOD_WORDS.forEach(p => { const i = n.indexOf('الحصه' + p[0]); if (i >= 0 && i < pos) { pos = i; best = p[1]; } });
    if (!best) { const m = n.match(/حصه(\d)/); if (m) best = Number(m[1]); }
    return best;
  }
  function lessonTabs() {
    return Array.from(document.querySelectorAll('[role="tab"],.nav-tabs a,.nav-tabs button,.nav-link')).filter(e => !inApp(e) && isVisible(e) && (e.textContent || '').trim().length > 2);
  }
  function findAttBtnForSlot(slot) {
    const btns = Array.from(document.querySelectorAll('button,a,[role="button"]'))
      .filter(b => !inApp(b) && isVisible(b) && nrm(getControlLabel(b)).includes('الحضوروالتحفيز'));
    if (!btns.length) return null;
    const countIn = (n) => Array.from(n.querySelectorAll('button,a,[role="button"]')).filter(x => nrm(getControlLabel(x)).includes('الحضوروالتحفيز')).length;
    let unlabeled = null;
    for (const b of btns) {
      let n = b.parentElement;
      for (let i = 0; i < 10 && n; i++, n = n.parentElement) {
        if (countIn(n) > 1) break;
        const po = periodOfText(txt(n));
        if (po) { if (po === slot.periodOrder) return b; break; }
        if (i === 9 || !n.parentElement) unlabeled = unlabeled || b;
      }
    }
    return (btns.length === 1 && unlabeled) ? unlabeled : null;
  }
  function clickSlotCell(cell, n) {
    const inner = cell.querySelector('a[href],button,[role="button"]');
    const subj = Array.from(cell.querySelectorAll('div,span,p')).find(e => !e.children.length && (e.textContent || '').trim().length > 1 && !/رصد/.test(e.textContent));
    const t = [inner || cell, cell, subj || cell][Math.min(n, 2)];
    hardClick(t);
    if (n >= 1) { try { t.click(); } catch (e) {} }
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
  // بعد الإرسال لا يُطلب أي إجراء آخر: نُنهي العملية بنجاح حتى لو غادرت مدرستي صفحة الكشف
  function finalizeAttendance(a, kind) {
    const wk = a.weekStart || currentWeekKey();
    if (a.slotId) markAttSent({ id: a.slotId }, a.date);
    if (kind === 'approval') {
      const sent = safeParse(getState('td_v5_att_sent'), {});
      sent[wk + '|' + a.slotId] = Date.now();
      setState('td_v5_att_sent', JSON.stringify(sent));
    } else {
      const live = liveSlots.find(x => x.id === a.slotId);
      if (live) { live.attendanceDone = true; setState(K_LIVE_SLOTS, JSON.stringify(liveSlots)); }
    }
    const sl = liveSlots.find(x => x.id === a.slotId) || a.slot;
    if (kind !== 'approval' && sl) {
      const stats = safeParse(getState(K_STATS), {}), list = a.students || [];
      stats[wk + '|' + a.slotId] = { sec: secKey(sl), total: list.length, present: list.filter(x => x.status !== 'absent').length, stars: list.reduce((n, x) => n + (x.star || 0), 0) };
      setState(K_STATS, JSON.stringify(stats));
    }
    try {
      const motiv = safeParse(getState('td_v5_motiv'), {});
      motiv[wk + '|' + a.slotId] = (a.students || []).map(x => [x.name, x.star]);
      setState('td_v5_motiv', JSON.stringify(motiv));
    } catch (e) {}
    try {
      if (sl && (a.students || []).length) {
        const log = attLog();
        log[wk + '|' + a.slotId] = { w: wk, d: a.date || slotHijriDate(sl.dayName), day: sl.dayName, per: sl.periodOrder, subj: sl.subjectName, cls: secKey(sl), wait: kind === 'approval', s: a.students.map(x => [x.name, x.status]) };
        setState(K_ATTLOG, JSON.stringify(log));
      }
    } catch (e) {}
    lastSig = '';
    setAtt(null); renderAttPanel(); renderDashboard(); renderNow();
    showToast(kind === 'approval' ? 'أُرسل للقائد: لن يُسجَّل حضور الطلاب حتى يوافق' : 'تأكد حفظ الحضور في مدرستي', 'success');
  }
  function findOkToast() {
    const sel = '[role="alert"],[class*="toast"],[class*="Toast"],[class*="snack"],[class*="notif"],[class*="alert"],[class*="swal"],#custom-toast-container';
    return Array.from(document.querySelectorAll(sel)).some(el => {
      if (inApp(el) || !isVisible(el)) return false;
      const n = nrm(txt(el));
      return n.length < 200 && !/لميتم|تعذر|فشل/.test(n) && /تمالحفظ|تمحفظ|بنجاح|تمرصد|تمالرصد|تمالارسال|تمارسال/.test(n);
    });
  }
  function unconfirmed() {
    setAtt(null); renderAttPanel();
    showToast('ضغطتُ الحفظ ولم تظهر رسالة تأكيد من مدرستي. تحقّق من كشف الحضور بنفسك.', 'error');
  }
  // عينة من صف طالب بلا أسماء، تُرفق مع «تشخيص»
  function saveAttDiag(r, note) {
    if (!r || !r.row) return;
    const html = r.row.outerHTML.split(r.name).join('طالب').replace(/\d{6,}/g, '#').replace(/(title|alt|src|aria-label|value)="[^"]*"/g, '$1=""').slice(0, 2500);
    setState('td_v5_att_diag', JSON.stringify({ note, html }));
  }
  async function attendanceTick() {
    const a = getAtt();
    if (!a || a.phase === 'na' || attBusy || getState(K_PREP_BUSY) === '1') return;
    if (a.phase !== 'edit' && a.phase !== 'apply' && Date.now() - a.started > 90000) {
      const sl = liveSlots.find(s => s.id === a.slotId) || a.slot;
      if (sl) return attUnavailable(a, sl);
      setAtt(null); renderAttPanel();
      return;
    }
    attBusy = true;
    try {
      const slot = liveSlots.find(s => s.id === a.slotId) || a.slot;
      const say = (m) => { if (a.msg !== m) { a.msg = m; setAtt(a); renderAttPanel(); } };
      if (a.phase === 'open' && slot) {
        const btn = findAttBtnForSlot(slot);
        if (btn) { say('فتح كشف الحضور والتحفيز…'); hardClick(btn); a.phase = 'scrape'; a.started = Date.now(); setAtt(a); }
        else if (scrapeStudentRows().length) { a.phase = 'scrape'; setAtt(a); }
        else if (isSessionManagePage()) {
          // صفحة إدارة الحصص: ابحث عن تبويب/بطاقة الحصة الصحيحة
          say('فتح حصة ' + (slot.periodNum || '') + '…');
          if (!a.since) { a.since = Date.now(); setAtt(a); }
          if (Date.now() - a.since > Math.max(7000, lessonTabs().length * 1800 + 3000)) { attUnavailable(a, slot); return; }
          if (!a.tabT || Date.now() - a.tabT > 1800) {
            const tabs = lessonTabs(); const i = a.tabIdx || 0;
            if (tabs.length > 1 && i < tabs.length) { hardClick(tabs[i]); a.tabIdx = i + 1; }
            a.tabT = Date.now(); setAtt(a);
          }
        } else if (gridScan(true)) {
          const real = syncRealWeekDateFromMadrasati(true);
          if (real && a.weekStart && real.rawStart !== a.weekStart && (a.weekTries || 0) < 24) {
            a.weekTries = (a.weekTries || 0) + 1; a.started = Date.now();
            say('الانتقال إلى أسبوع الحصة في مدرستي…');
            const r = await stepWeek(real.rawStart > a.weekStart ? 'prev' : 'next');
            if (!r.ok) { a.weekTries = 99; setAtt(a); }
            await sleep(1200);
            return;
          }
          if (!a.clicked || (Date.now() - (a.t || 0) > 3500 && (a.clickN || 0) < 3)) {
            const cell = findLiveCellForSlot(slot);
            if (cell) { say('فتح الحصة من الجدول…'); clickSlotCell(cell, a.clickN || 0); a.clickN = (a.clickN || 0) + 1; a.clicked = true; a.t = Date.now(); setAtt(a); }
            else say('لم أجد هذه الحصة في الجدول المعروض حالياً');
          } else if (!a.dailyClicked && Date.now() - (a.t || 0) > 3500) {
            const dailyBtn = findBtn(['الجدول اليومي'], { exact: true });
            if (dailyBtn) hardClick(dailyBtn);
            a.dailyClicked = true; a.t = Date.now(); setAtt(a);
          } else if (!a.tabClicked && Date.now() - (a.t || 0) > 1500) {
            const tab = findDayTab(slot.dayName);
            if (tab) { hardClick(tab); a.tabClicked = true; a.t = Date.now(); setAtt(a); }
          }
        } else { say('بانتظار تحميل صفحة مدرستي…'); }
      } else if (a.phase === 'scrape') {
        const rows = scrapeStudentRows();
        if (rows.length) {
          const info = attPageInfo();
          a.students = rows.map(r => ({ name: r.name, status: r.status || 'present', star: r.stars ? r.stars.filled : 0 }));
          a.kinds = ATT_STATUS.map(s => s[0]).filter(k => rows.some(r => r.ctrls[k]));
          a.mode = info.mode; a.note = info.note;
          a.phase = 'edit'; setAtt(a); renderAttPanel();
        }
      } else if (a.phase === 'apply') {
        const rows = scrapeStudentRows();
        if (a.submitted) {
          if (findOkToast()) { finalizeAttendance(a, a.submitted); return; }
          if (Date.now() - (a.submittedAt || 0) < 9000) return;
          unconfirmed();
          return;
        }
        for (const st of a.students) {
          const r = rows.find(x => nrm(x.name) === nrm(st.name));
          if (!r) continue;
          if (r.ctrls[st.status] && r.sure[st.status] !== true) { /* نضغط ما لم يثبت أنه محدد */ hardClick(r.ctrls[st.status]); await sleep(110); }
          if (r.stars && st.star !== r.stars.filled) {
            const n = st.star > 0 ? st.star : r.stars.filled;
            if (n > 0) { hardClick(r.stars.els[n - 1]); await sleep(110); }
          }
        }
        await sleep(600);
        // تحقق قبل الحفظ: كل طالب موجود وحالته محددة فعلاً
        const after = scrapeStudentRows();
        const bad = a.students.filter(st => { const r = after.find(x => nrm(x.name) === nrm(st.name)); return !r || !r.ctrls[st.status] || r.sure[st.status] === false; });
        if (bad.length) {
          saveAttDiag(after[0], 'verify ' + bad.length + '/' + a.students.length);
          setAtt(null); renderAttPanel();
          showToast('لم يتم الحفظ: تعذّر تحديد حالة ' + bad.length + ' طالب. حضّرهم يدوياً الآن، ثم اضغط «الدعم الفني» أعلى الأداة وأرسل التشخيص.', 'error');
          return;
        }
        saveAttDiag(after[0], 'before-save');
        const cfg = getCfg();
        const saveBtn = findBtn(['حفظ', 'حفظ الحضور', 'حفظ الرصد', 'حفظ التحضير'], { exact: true });
        const apprBtn = findBtn(['إرسال للموافقة', 'ارسال للموافقة'], { exact: true });
        const btn = saveBtn || apprBtn;
        if (!btn) {
          // صفحة الطلاب مفتوحة ولا يوجد حفظ ولا إرسال: رُصد من قبل (منك أو من مسؤول المنصة)
          markAttSent({ id: a.slotId }, a.date);
          const live = liveSlots.find(x => x.id === a.slotId); if (live) { live.attendanceDone = true; setState(K_LIVE_SLOTS, JSON.stringify(liveSlots)); }
          setAtt(null); renderAttPanel(); lastSig = ''; renderDashboard();
          showToast('تم رصد الحضور لهذه الحصة من قبل. ما عدّلته الآن لم يُحفظ.', 'success');
          return;
        }
        a.submitted = saveBtn ? 'save' : 'approval'; a.submittedAt = Date.now(); setAtt(a);
        hardClick(btn);
        await sleep(900);
        const dlg = await waitUntilFree(() => findLateDialog(), 3500);
        if (dlg) {
          const ok = await handleLateReason(dlg, cfg, { noGuard: true, doneFn: () => !findLateDialog() });
          if (!ok) {
            a.submitted = null; a.phase = 'edit'; setAtt(a); renderAttPanel();
            showToast('لم يُرسل الرصد', 'warn');
            return;
          }
          a.submitted = 'approval'; setAtt(a);
        }
        let ok = null, er = null;
        for (let i = 0; i < 20 && !ok && !er; i++) { await sleep(400); ok = findOkToast(); er = findErrorToast(); }
        if (er && /لا\s*(يوجد|توجد)\s*تعديلات/.test(er.text)) { markAttSent(a.slot, a.date); setAtt(null); const pn = document.getElementById('td-att-panel'); if (pn) pn.remove(); showToast('✅ الحصة مرصودة مسبقًا', 'success'); lastSig = ''; renderDashboard(); return; }
        if (er && !ok) { a.submitted = null; a.phase = 'edit'; setAtt(a); renderAttPanel(); showToast('رسالة مدرستي: ' + er.text, 'error'); return; }
        if (ok || dlg) finalizeAttendance(a, dlg ? 'approval' : a.submitted); else unconfirmed(); // إغلاق نافذة السبب بعد الإرسال يعني أنه وصل للقائد
      }
    } catch (e) { try { console.error('[TD5][att]', e); } catch (x) {} }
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
      pane.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:rgba(15,23,42,.55);display:flex;align-items:center;justify-content:center;padding:10px;font-family:Tajawal,Segoe UI,sans-serif;direction:rtl;';
      mountOverlay(pane);
      pane.addEventListener('click', (e) => {
        const el = e.target.closest('[data-att]'); if (!el) return;
        const cur = getAtt(); if (!cur) return;
        const act = el.getAttribute('data-att'), i = Number(el.getAttribute('data-i'));
        if (act === 'close') { setAtt(null); renderAttPanel(); return; }
        if (act === 'set') { cur.students[i].status = el.getAttribute('data-st'); }
        else if (act === 'star') { const n = Number(el.getAttribute('data-n')); cur.students[i].star = cur.students[i].star === n ? 0 : n; }
        else if (act === 'toggle') { cur.students[i].status = cur.students[i].status === 'absent' ? 'present' : 'absent'; }
        else if (act === 'all-present') { cur.students.forEach(s => { s.status = 'present'; }); }
        else if (act === 'all-stars') { cur.students.forEach(s => { s.star = 1; }); }
        else if (act === 'send') { cur.phase = 'apply'; cur.started = Date.now(); setAtt(cur); renderAttPanel(); return; }
        setAtt(cur); renderAttPanel();
      });
    }
    const slot = liveSlots.find(s => s.id === a.slotId) || a.slot || {};
    const title = 'تحضير الطلاب — ' + (slot.subjectName || '') + ' · ' + (slot.gradeName || '') + ' ' + (slot.sectionCode || '');
    const kinds = (a.kinds && a.kinds.length) ? a.kinds : ['present', 'absent'];
    const counts = { present: 0, absent: 0 };
    (a.students || []).forEach(s => { if (counts[s.status] !== undefined) counts[s.status]++; });
    const approval = a.mode === 'approval';
    let body;
    if (a.phase !== 'edit') {
      body = '<div style="padding:26px;text-align:center;font-size:13px;color:' + p.muted + ';">' +
        (a.phase === 'apply' ? 'جاري تطبيق الحضور في مدرستي…' : (a.msg || 'جاري فتح كشف الطلاب من مدرستي…')) + '</div>';
    } else {
      body =
        (approval ? '<div style="background:#fffbeb;border:1px solid #f59e0b;color:#92400e;border-radius:9px;padding:8px 10px;font-size:12px;margin-bottom:8px;">' + escHtml(a.note || 'انتهت مهلة رصد هذه الحصة.') + ' سيُطلب منك سبب الرصد المتأخر عند الإرسال.</div>' : '') +
        '<div style="display:flex;gap:6px;margin-bottom:8px;flex-wrap:wrap;align-items:center;">' +
        '<button type="button" data-att="all-present" style="border:1px solid ' + p.border + ';background:' + p.surface + ';color:' + p.text + ';border-radius:8px;padding:6px 10px;font-size:12px;font-weight:700;cursor:pointer;">الكل حاضر</button>' +
        '<span style="font-size:12px;font-weight:700;color:' + p.ok + ';">' + counts.present + ' حاضر</span>' +
        '<span style="font-size:12px;font-weight:700;color:' + p.red + ';">' + counts.absent + ' غائب</span></div>' +
        '<div style="display:grid;gap:6px;">' + a.students.map((s, i) =>
          '<div style="border:1px solid ' + p.borderSoft + ';border-radius:10px;padding:7px 9px;display:flex;align-items:center;gap:6px;flex-wrap:wrap;background:' + p.surface + ';">' +
          '<button type="button" data-att="toggle" data-i="' + i + '" style="flex:1 1 170px;text-align:right;border:none;background:transparent;font-family:inherit;font-size:13px;font-weight:700;cursor:pointer;padding:6px 0;color:' + (s.status === 'absent' ? p.red : p.text) + ';">' + escHtml(s.name) + '</button>' +
          kinds.map(k => { const st = ATT_STATUS.find(x => x[0] === k); const on = s.status === k; const col = k === 'absent' ? p.red : p.ok;
            return '<button type="button" data-att="set" data-i="' + i + '" data-st="' + k + '" style="border:1px solid ' + (on ? col : p.border) + ';background:' + (on ? col : p.surface) + ';color:' + (on ? '#fff' : p.text) + ';border-radius:7px;padding:4px 12px;font-size:12px;font-weight:700;cursor:pointer;">' + st[1] + '</button>'; }).join('') +
          '<span style="display:inline-flex;gap:1px;" title="تحفيز الطالب">' + [1, 2, 3].map(n => '<button type="button" data-att="star" data-i="' + i + '" data-n="' + n + '" style="border:none;background:transparent;font-size:20px;line-height:1;cursor:pointer;color:' + (s.star >= n ? '#f59e0b' : '#cbd5e1') + ';padding:0 1px;">★</button>').join('') + '</span>' +
          '</div>').join('') + '</div>';
    }
    pane.innerHTML =
      '<div style="background:' + p.bg + ';color:' + p.text + ';border-radius:14px;max-width:760px;width:100%;max-height:94dvh;display:flex;flex-direction:column;box-shadow:0 20px 50px rgba(0,0,0,.35);">' +
        '<div style="padding:12px 14px;border-bottom:1px solid ' + p.borderSoft + ';font-weight:800;font-size:14px;color:' + p.brandDark + ';">' + escHtml(title) + '</div>' +
        '<div style="padding:12px 14px;overflow:auto;flex:1;">' + body + '</div>' +
        '<div style="padding:10px 14px;border-top:1px solid ' + p.borderSoft + ';display:flex;gap:8px;">' +
          (a.phase === 'edit' ? '<button type="button" data-att="send" style="flex:1;background:' + p.brand + ';color:#fff;border:none;border-radius:9px;padding:10px;font-weight:800;font-size:13px;cursor:pointer;">' + (approval ? 'اعتماد وإرسال للموافقة' : 'اعتماد وحفظ في مدرستي') + '</button>' : '') +
          '<button type="button" data-att="close" style="border:1px solid ' + p.border + ';background:' + p.surface + ';color:' + p.text + ';border-radius:9px;padding:10px 16px;font-weight:700;font-size:13px;cursor:pointer;">إغلاق</button>' +
        '</div>' +
      '</div>';
  }

  // ---------- واجهة الأداة المطورة v5.0 (4 تبويبات نظيفة) ----------
  const slotLine = (slot, date) => slot.subjectName + ' · ' + slot.gradeName + (slot.sectionCode && slot.sectionCode !== '—' ? ' / فصل ' + slot.sectionCode : '') + ' · ' + slot.dayName + ' ' + (date || slot.hdate || slotHijriDate(slot.dayName)) + 'هـ · ' + slot.periodNum;
  // شريط واحد لكل المهام: يظهر أثناء العمل فقط، ويُحدَّث في مكانه
  function miniPct(v) {
    const m = document.getElementById('td-mini-pct'); if (!m) return;
    m.style.display = v === null ? 'none' : 'inline-block'; if (v !== null) m.textContent = Math.round(v) + '%';
  }
  function renderRunBanner() {
    const el = document.getElementById('td-run-banner');
    if (!el) return;
    if (!directBusy && getState(K_PREP_BUSY) !== '1') { miniPct(null); el.style.display = 'none'; delete el.dataset.pct; if (el.firstChild) el.innerHTML = ''; return; }
    let v;
    if (directBusy) v = job;
    else {
      const run = getRun() || {}, slot = liveSlots.find(x => x.id === run.slotId), qLeft = getQueue().length;
      // النسبة من الحصص المنتهية ومن خطوة الحصة الجارية، ولا ترجع إلى الوراء
      const batch = getBatch(), total = Math.max(batch ? batch.total : 0, qLeft + 1), at = total - qLeft - 1;
      let pct = Math.round((at + Math.min(Math.max(activeStep, 1), 5) / 5.5) * 100 / total);
      const prev = batch ? safeParse(getState('td_v5_pct'), null) : null;
      if (prev && prev.total === total && prev.at === at) pct = Math.max(pct, prev.pct);
      setState('td_v5_pct', JSON.stringify({ total, at, pct }));
      v = { title: getState('td_v5_kind') || 'تحضير الدرس', pct, stop: true,
        line: (slot ? slotLine(slot, run.date) : 'حصة') + (run.ctx && run.ctx.lesson ? ' · الدرس: ' + run.ctx.lesson : ''),
        note: (total > 1 ? 'الحصة ' + (at + 1) + ' من ' + total + ' · ' : '') + 'الخطوة ' + (activeStep || 1) + ' من 5 · ' + (runMsg || STEP_LABELS[activeStep] || 'جاري التنفيذ') };
    }
    miniPct(v.pct); paintBanner(el, v);
  }
  function paintBanner(el, v) {
    const p = palette();
    if (!document.getElementById('td-pct-css')) {
      const st = document.createElement('style'); st.id = 'td-pct-css';
      st.textContent = '@keyframes tdFlow{to{background-position:-48px 0}}@keyframes tdRipple{0%{transform:scale(1);opacity:.8}100%{transform:scale(1.75);opacity:0}}@keyframes tdBeat{0%,100%{box-shadow:0 0 8px 2px rgba(14,165,233,.5);transform:scale(1)}50%{box-shadow:0 0 18px 6px rgba(45,212,191,.85);transform:scale(1.09)}}@media(prefers-reduced-motion:reduce){#td-run-banner *{animation:none!important}}';
      document.head.appendChild(st);
    }
    if (!el.querySelector('[data-bar]')) {
      const ring = (d) => '<span style="position:absolute;inset:0;border-radius:50%;border:2px solid #0ea5e9;animation:tdRipple 1.4s ease-out ' + d + 's infinite;"></span>';
      el.innerHTML =
        '<div style="display:flex;align-items:center;gap:8px;">' +
          '<b data-title style="background:linear-gradient(135deg,#0284c7,#0d9488);color:#fff;border-radius:99px;padding:2px 12px;font-size:12.5px;white-space:nowrap;"></b>' +
          '<span data-line style="flex:1;min-width:0;font-size:12px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;"></span>' +
          '<button data-action="stop-run" type="button" style="border:none;border-radius:7px;padding:3px 12px;font-weight:700;font-size:12px;cursor:pointer;color:#fff;">إيقاف</button>' +
        '</div>' +
        '<div style="padding:0 22px;"><div role="progressbar" aria-valuemin="0" aria-valuemax="100" style="position:relative;height:46px;">' +
          '<div data-track style="position:absolute;top:18px;left:0;right:0;height:10px;border-radius:99px;"></div>' +
          '<div data-bar style="position:absolute;top:18px;inset-inline-start:0;width:0;height:10px;border-radius:99px;background:repeating-linear-gradient(115deg,#0284c7 0 12px,#38bdf8 12px 24px);background-size:48px 100%;animation:tdFlow .5s linear infinite;box-shadow:0 0 10px #38bdf8;transition:width .5s ease;"></div>' +
          '<div data-knob style="position:absolute;top:3px;inset-inline-start:0;margin-inline-start:-20px;width:40px;height:40px;transition:inset-inline-start .5s ease;">' + ring(0) + ring(0.7) +
            '<div style="position:relative;width:40px;height:40px;box-sizing:border-box;border-radius:50%;background:#fff;border:3px solid #0284c7;display:flex;align-items:center;justify-content:center;animation:tdBeat .9s ease-in-out infinite;"><b data-pct dir="ltr" style="font-size:12px;font-weight:900;color:#0369a1;"></b></div>' +
          '</div>' +
        '</div></div>' +
        '<div data-note style="font-size:11.5px;text-align:center;"></div>';
    }
    const q = (k) => el.querySelector('[data-' + k + ']');
    el.style.display = 'block'; el.style.padding = '7px 12px';
    el.style.background = p.surfaceSoft; el.style.border = '1px solid ' + p.brand;
    q('title').textContent = v.title; q('line').textContent = v.line || ''; q('line').style.color = p.text;
    q('note').textContent = v.note || ''; q('note').style.color = p.muted;
    q('track').style.background = p.borderSoft;
    const stop = el.querySelector('[data-action="stop-run"]'); stop.style.display = v.stop ? '' : 'none'; stop.style.background = p.red;
    const pct = Math.max(0, Math.min(100, v.pct || 0));
    el.dataset.pct = pct; el.querySelector('[role="progressbar"]').setAttribute('aria-valuenow', pct);
    q('bar').style.width = pct + '%'; q('knob').style.insetInlineStart = pct + '%'; q('pct').textContent = pct + '%';
  }

  const dayIdx = (s) => Math.max(0, WEEK_DAYS.findIndex(d => d.key === s.dayName));
  function isHolidaySlot(s) { try { return resolveCurriculumMatch(s, getWeekDatesMap(currentWeekOffset)[s.dayName], getCfg()).reason === 'holiday'; } catch (e) { return false; } }
  const SUPPORT_EMAIL = 'edu.service.2034@gmail.com';
  function supportCard() {
    const p = palette(), b = 'border:1px solid ' + p.brand + ';border-radius:8px;padding:8px 16px;font-size:12.5px;font-weight:800;cursor:pointer;';
    return '<div style="border:1px solid ' + p.borderSoft + ';border-radius:12px;padding:12px;margin-top:14px;color:' + p.text + ';">' +
      '<div style="font-weight:800;font-size:13.5px;margin-bottom:4px;">الدعم الفني</div>' +
      '<div style="font-size:12px;line-height:1.9;color:' + p.muted + ';">إذا ظهر لك خطأ أثناء التحضير فاضغط «إرسال التشخيص» وأنت في الصفحة التي ظهر فيها. التشخيص وصف تقني للصفحة: رقم الإصدار، وحالة الحصص في الجدول، وأجزاء من شكل الصفحة، ليعرف فريق الدعم سبب الخطأ. يُنسخ تلقائيًا، ثم تلصقه في الرسالة وتكتب ما حدث. راجعه قبل الإرسال.</div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;"><button type="button" data-action="diag" data-via="gmail" style="' + b + 'background:' + p.brand + ';color:#fff;">إرسال التشخيص عبر Gmail</button>' +
      '<button type="button" data-action="diag" data-via="mail" style="' + b + 'background:' + p.surface + ';color:' + p.brandDark + ';">برنامج بريد آخر</button></div>' +
      '<div style="font-size:11.5px;margin-top:6px;color:' + p.muted + ';" dir="ltr">' + SUPPORT_EMAIL + '</div></div>';
  }
  function openSupport() {
    const old = document.getElementById('td-support'); if (old) old.remove();
    const p = palette(), d = document.createElement('div');
    d.id = 'td-support'; d.dir = 'rtl';
    d.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:rgba(15,23,42,.55);display:flex;align-items:center;justify-content:center;padding:14px;font-family:Tajawal,Segoe UI,sans-serif;';
    d.innerHTML = '<div style="background:' + p.surface + ';border-radius:14px;max-width:520px;width:100%;padding:4px 16px 16px;max-height:92dvh;overflow:auto;">' + supportCard() +
      '<button type="button" data-x style="margin-top:10px;border:1px solid ' + p.border + ';background:' + p.surface + ';color:' + p.text + ';border-radius:8px;padding:8px 18px;font-weight:700;font-size:12.5px;cursor:pointer;">إغلاق</button></div>';
    d.addEventListener('click', (e) => {
      if (e.target === d || e.target.closest('[data-x]')) return d.remove();
      const b = e.target.closest('[data-via]'); if (b) copyDiagnostics(b.dataset.via);
    });
    mountOverlay(d);
  }
  function copyDiagnostics(via) {
    const g = gridScan(true);
    const rng = syncRealWeekDateFromMadrasati(true);
    const info = {
      version: '18.1', source: scanSource, url: location.pathname,
      range: rng ? rng.label : null, arrows: !!findWeekArrows(), schoolPage: isSchoolSelectionPage(),
      att: safeParse(getState('td_v5_att_diag'), null),
      slots: (g || []).map(x => ({ day: x.slot.dayName, p: x.slot.periodOrder, subj: x.slot.subjectName, grade: x.slot.gradeName, sec: x.slot.sectionCode, status: x.slot.status, att: x.slot.attendanceDone })),
      iconVotes: (g || []).slice(0, 3).map(x => iconVotes(x.box)),
      sampleHtml: g && g[0] ? String(g[0].box.outerHTML || '').slice(0, 1800) : ''
    };
    // نحذف المعرّفات والأرقام الطويلة قبل الإرسال
    const text = JSON.stringify(info, null, 1).replace(/[A-Fa-f0-9]{24,}/g, '#').replace(/[A-Za-z0-9+\/]{40,}={0,2}/g, '#').replace(/\d{7,}/g, '#');
    const done = () => showToast('نُسخ التشخيص — الصقه في الرسالة ثم أرسلها');
    const subject = encodeURIComponent('دعم التحضير الذكي 18.1'), mail = encodeURIComponent('اكتب هنا ما حدث:\n\n\nثم الصق التشخيص أسفل هذا السطر:\n');
    const open = () => window.open(via === 'mail' ? 'mailto:' + SUPPORT_EMAIL + '?subject=' + subject + '&body=' + mail : 'https://mail.google.com/mail/?view=cm&fs=1&to=' + SUPPORT_EMAIL + '&su=' + subject + '&body=' + mail, '_blank');
    const manual = () => { const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); done(); } catch (x) {} ta.remove(); };
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, manual); else manual();
    if (via) open();
  }
  function renderScheduleTab(bodyEl) {
    const p = palette();
    const dates = getWeekDatesMap(currentWeekOffset);
    const real = syncRealWeekDateFromMadrasati();
    const rangeLabel = real ? real.label : (dates['الأحد'] + '  ←  ' + dates['الخميس']);
    applyBlocked();
    const selected = new Set(getSelectedIds());
    const selWeek = normHijri(dates['الأحد']);
    const sentMap = safeParse(getState('td_v5_att_sent'), {});
    const wkNow = currentWeekKey();
    const templates = getTemplates().filter(t => t.lessonHint && !/اختر/.test(t.lessonHint));
    const pmFar = safeParse(getState(K_PREPMAP), {});
    liveSlots.forEach(s => { const k = wkNow + '|' + s.id; if (pmFar[k] && isTooFar(s)) { delete pmFar[k]; s.lessonPrepared = false; s.status = 'pending'; } });
    setState(K_PREPMAP, JSON.stringify(pmFar));
    const oth = otherSchools(dates), mineView = liveSlots.filter(x => inView(x, oth.curSid));
    const everySlot = mineView.concat(...oth.list.map(x => x.data ? x.data.slots.filter(v => inView(v, x.sid)) : []));
    const total = everySlot.length;
    const prepared = everySlot.filter(s => s.lessonPrepared).length;
    const pct = total ? Math.round((prepared / total) * 100) : 0;
    const cfg = getCfg();
    const ST = {
      prepared: { t: 'محضّرة', c: p.ok },
      missed: { t: 'غير قابلة للتحضير', c: '#c2410c' },
      pending: { t: 'قابلة للتحضير', c: p.brandDark },
      active: { t: 'نشطة الآن', c: '#7e22ce' }
    };
    const smallBtn = 'border:1px solid ' + p.border + ';background:' + p.surface + ';color:' + p.text + ';border-radius:7px;padding:6px 10px;font-size:11.5px;font-weight:700;cursor:pointer;';
    const openSlots = liveSlots.filter(s => !s.lessonPrepared && s.status !== 'missed');
    const hwSelect = '<label style="display:flex;gap:6px;align-items:center;font-size:12px;font-weight:800;color:#4f46e5;border:1.5px solid #4f46e5;border-radius:99px;padding:1px 6px 1px 10px;">مهلة حل الواجب<select id="td-hwdays" style="border:0;background:transparent;color:#4f46e5;font-family:inherit;font-weight:800;font-size:12px;cursor:pointer;width:auto;height:auto;margin:0;padding:1px 2px;">' +
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => '<option value="' + n + '"' + (hwDays() === n ? ' selected' : '') + '>' + n + (n === 1 ? ' يوم' : n === 2 ? ' يومان' : ' أيام') + '</option>').join('') + '</select></label>';
    const addBar = openSlots.length ? '<div class="td-adds" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:4px 0 0;"><span style="font-size:12px;font-weight:800;color:' + p.text + ';">يُرفق مع كل الحصص:</span>' + ADD_KINDS.map(k => {
      const n = openSlots.filter(s => addsFor(s.id, cfg).includes(k[0])).length, all = n === openSlots.length;
      return '<button type="button" data-action="addon-all" data-k="' + k[0] + '" style="display:flex;gap:6px;align-items:center;border:1.5px ' + (n && !all ? 'dashed' : 'solid') + ' ' + k[2] + ';background:' + (all ? k[2] : 'transparent') + ';color:' + (all ? '#fff' : k[2]) + ';border-radius:99px;padding:2px 10px;font-size:11.5px;font-weight:800;cursor:pointer;font-family:inherit;"><span style="display:inline-block;width:14px;height:14px;line-height:13px;border:1.5px solid currentColor;border-radius:4px;text-align:center;font-size:11px;">' + (all ? '✓' : n ? '−' : '') + '</span>' + k[1] + (n && !all ? ' (' + n + ')' : '') + '</button>';
    }).join('') + hwSelect + '</div>' : '<div class="td-adds" style="display:flex;margin:4px 0 0;">' + hwSelect + '</div>';
    const other = otherSchools(dates), miss = safeParse(getState(K_MISS), {});
    const dayTabs = [];
    weekCss();
    let colsHtml = WEEK_DAYS.map(d => {
      const daySlots = liveSlots.filter(s => s.dayName === d.key && inView(s, other.curSid)).sort((a, b) => a.periodOrder - b.periodOrder);
      const extra = [].concat(...other.list.map(sc => sc.data ? sc.data.slots.filter(s => s.dayName === d.key && inView(s, sc.sid)).map(s => ({ order: s.periodOrder, html: otherCard(s, sc, p) })) : []));
      const mineCards = daySlots.map(s => {
        const isSel = selected.has(selKey(selWeek, other.curSid, s.id));
        const cm = resolveCurriculumMatch(s, dates[d.key], cfg);
        const isHol = cm.reason === 'holiday';
        const noPrep = isHol || s.status === 'missed';
        const stKey = s.status || (s.lessonPrepared ? 'prepared' : 'pending');
        const st = ST[stKey] || ST.pending;
        const border = isHol ? p.warn : isSel ? p.brand : (stKey === 'prepared' ? p.ok : stKey === 'missed' ? p.red : p.borderSoft);
        const color = other.list.length ? schoolColor(other.curSid) : p.brand, done = s.lessonPrepared, lost = false; // الحفظ يعني استيفاء شرط المنصة

        const mini = 'border-radius:6px;padding:3px 2px;font-size:11px;font-weight:700;cursor:pointer;font-family:inherit;';
        const act = (a, label, c, solid) => '<button data-action="' + a + '" data-slot-id="' + escHtml(s.id) + '" type="button" style="' + mini + 'flex:1;border:1px solid ' + c + ';background:' + (solid ? c : 'transparent') + ';color:' + (solid ? '#fff' : c) + ';">' + label + '</button>';
        const lesson = isHol ? cm.label : (cm.rule ? cm.rule.lessonName : '');
        return cardState(cardShell(p, border, color, isHol ? 0.8 : 1), done ? 'done' : noPrep ? 'no' : 'open') +
          cardHead(p, '<label style="display:flex;align-items:center;gap:3px;cursor:pointer;color:' + p.muted + ';"><input type="checkbox" style="margin:0;width:13px;height:13px;" data-select-slot="' + escHtml(selKey(selWeek, other.curSid, s.id)) + '" ' + (isSel ? 'checked' : '') + ' />' + escHtml(periodNo(s)) + '</label>', s, isHol ? 'إجازة' : done ? 'محضّرة' : s.status === 'missed' ? 'غير قابلة للتحضير' : stKey === 'active' ? 'نشطة الآن' : 'قابلة للتحضير', isHol ? p.warn : st.c) +
          cardSub(p, s, color, other.list.length ? getState(K_SCHOOL) : '') +
          (lesson ? '<div title="' + escHtml(lesson) + '" style="font-size:11px;color:' + (isHol ? p.warn : p.brandDark) + ';white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + escHtml(lesson) + '</div>' : '') +
          (lost ? '<button type="button" data-action="miss-ok" data-slot-id="' + escHtml(s.id) + '" title="اضغط لإخفاء التنبيه بعد التأكد" style="' + mini + 'border:0;background:#fef2f2;color:#b91c1c;">⚠ لم يُرفق: ' + escHtml(lost.join('، ')) + ' ✕</button>' : '') +
          (sentMap[wkNow + '|' + s.id] && !s.attendanceDone ? '<div style="font-size:10.5px;color:' + p.ok + ';">أُرسل لقائد المدرسة</div>' : '') +
          (done || noPrep ? '' : '<div style="display:flex;gap:2px;">' + ADD_KINDS.map(k => { const on = addsFor(s.id, cfg).includes(k[0]); return '<button type="button" data-action="addon" data-slot-id="' + escHtml(s.id) + '" data-k="' + k[0] + '" aria-pressed="' + on + '" style="' + mini + 'flex:1;min-width:0;border:1px solid ' + k[2] + ';background:' + (on ? k[2] : 'transparent') + ';color:' + (on ? '#fff' : k[2]) + ';">' + k[1] + '</button>'; }).join('') + '</div>') +
          '<div style="display:flex;gap:4px;align-items:stretch;flex-wrap:wrap;">' +
            (done ? act('edit-lesson', 'تعديل', p.brandDark) + act('delete-lesson', 'حذف', '#d92d20') : noPrep ? '' : act('quick-slot', '⚡ تحضير سريع', '#b45309') + act('prepare-slot', 'تحضير', p.brand, true)) +
            '<button data-action="attendance" data-slot-id="' + escHtml(s.id) + '" type="button" style="' + attLook(s) + '">' + attLabel(s) + '</button>' +
            (!done && !noPrep && templates.length ? '<details style="position:relative;"><summary title="تكرار درس محفوظ" style="' + mini + 'border:1px solid ' + p.border + ';padding:3px 7px;">⋯</summary><select data-apply-tpl="' + escHtml(s.id) + '" style="position:absolute;inset-inline-end:0;z-index:5;width:170px;font-size:11px;border:1px solid ' + p.border + ';border-radius:7px;background:' + p.surface + ';color:' + p.text + ';padding:4px;"><option value="">تكرار درس محفوظ…</option>' + templates.map(t => '<option value="' + escHtml(t.id) + '">' + escHtml(t.name) + '</option>').join('') + '</select></details>' : '') +
          '</div></div>';
      });
      const merged = mineCards.map((html, i) => ({ order: daySlots[i].periodOrder, html })).concat(extra).sort((a, b) => a.order - b.order);
      const cards = merged.length ? merged.map(x => x.html).join('') : '<div style="font-size:11.5px;color:' + p.muted + ';text-align:center;padding:12px 4px;">' + (total ? 'لا توجد حصص' : 'جاري قراءة الجدول من مدرستي…') + '</div>';

      const isToday = normHijri(dates[d.key] || '') === normHijri(formatHijriDate(new Date()));
      dayTabs.push({ k: d.key, n: merged.length, today: isToday });
      return '<div data-col="' + d.key + '" style="background:' + p.bg + ';border:' + (isToday ? '2px solid ' + p.brand : '1px solid ' + p.borderSoft) + ';border-radius:9px;padding:4px;display:flex;flex-direction:column;gap:4px;min-width:0;">' +
        '<div style="font-weight:700;font-size:11.5px;color:' + p.brandDark + ';text-align:center;white-space:nowrap;overflow:hidden;border-bottom:1px solid ' + p.borderSoft + ';padding-bottom:2px;">' +
          (isToday ? '<span style="background:' + p.brand + ';color:#fff;border-radius:99px;padding:1px 8px;font-size:10px;margin-inline-end:6px;">اليوم</span>' : '') + d.key + ' <span style="font-weight:400;color:' + p.muted + ';font-size:11px;">' + dates[d.key] + '</span>' +
        '</div>' + cards + '</div>';
    }).join('');
    const saved = ssGet('td_day');
    const onDay = dayTabs.some(t => t.k === saved) ? saved : (dayTabs.find(t => t.today) || dayTabs.find(t => t.n) || dayTabs[0]).k;
    colsHtml = colsHtml.replace('data-col="' + onDay + '"', 'class="td-on" data-col="' + onDay + '"');
    const tabsHtml = '<div class="td-days">' + dayTabs.map(t => '<button type="button" data-day-tab="' + t.k + '" style="border:1px solid ' + p.brand + ';background:' + (t.k === onDay ? p.brand : p.surface) + ';color:' + (t.k === onDay ? '#fff' : p.brandDark) + ';border-radius:8px;padding:6px 2px;font-family:inherit;font-size:12px;font-weight:800;">' + t.k + '<br><small>' + t.n + '</small></button>').join('') + '</div>';
    const showMine = !liveSlots.length || viewFilter() === 'all' || mineView.length > 0;

    bodyEl.innerHTML =
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;padding-bottom:5px;border-bottom:1px solid ' + p.borderSoft + ';">' +
        '<div class="td-top">' +
        '<div class="td-top-s">' + noteStages(oth) + '</div>' +
        '<div class="td-week-nav">' +
          '<button data-action="nav-prev" type="button" title="الأسبوع السابق" aria-label="الأسبوع السابق" class="td-arrow" style="background:' + p.brand + ';">→</button>' +
          '<div style="text-align:center;"><div style="font-weight:800;font-size:18px;color:' + p.text + ';white-space:nowrap;">' + escHtml(rangeLabel) + '</div>' +
          (weekSide() ? '<button type="button" data-action="this-week" style="background:#c2410c;color:#fff;border:0;border-radius:99px;padding:3px 14px;font-family:inherit;font-size:11.5px;font-weight:800;cursor:pointer;white-space:nowrap;">↩ العودة إلى هذا الأسبوع</button>' : '<span style="background:' + p.surfaceSoft + ';color:' + p.brandDark + ';border-radius:99px;padding:1px 14px;font-size:11.5px;font-weight:800;white-space:nowrap;">هذا الأسبوع</span>') + '</div>' +
          '<button data-action="nav-next" type="button" title="الأسبوع التالي" aria-label="الأسبوع التالي" class="td-arrow" style="background:' + p.brand + ';">←</button>' +
        '</div>' +
        '<div class="td-count" style="font-size:12px;color:' + p.muted + ';text-align:center;">المنجز: <strong style="color:' + p.text + ';">' + prepared + ' / ' + total + '</strong><div style="font-size:11px;"><span style="color:' + p.ok + ';">محضّرة ' + prepared + '</span> · <span style="color:' + p.brandDark + ';">قابلة للتحضير ' + everySlot.filter(x => !x.lessonPrepared && x.status !== 'missed' && !isOut(x)).length + '</span> · <span style="color:#c2410c;">غير قابلة ' + everySlot.filter(x => !x.lessonPrepared && (x.status === 'missed' || isOut(x))).length + '</span></div></div></div>' +
        '<div class="td-tools" style="display:flex;gap:6px;flex-wrap:wrap;justify-content:center;width:100%;">' +
        '<button data-action="auto-toggle" type="button" role="switch" aria-checked="' + autoOn() + '" style="' + smallBtn + 'display:flex;align-items:center;gap:6px;">' +
          '<span>التحضير التلقائي</span><span dir="ltr" style="width:34px;height:18px;border-radius:99px;position:relative;background:' + (autoOn() ? p.ok : '#cbd5e1') + ';"><span style="position:absolute;top:2px;left:' + (autoOn() ? '18px' : '2px') + ';width:14px;height:14px;border-radius:50%;background:#fff;"></span></span></button>' +
        (!autoOn() || Object.values(getDists()).some(d => d.approved) ? '' : '<select id="td-per" title="عدد الحصص لكل درس" style="' + smallBtn + 'font-family:inherit;width:auto;height:auto;margin:0;">' +
          [1, 2, 3, 4].map(n => '<option value="' + n + '"' + (perLesson() === n ? ' selected' : '') + '>' + ['حصة', 'حصتان', '3 حصص', '4 حصص'][n - 1] + ' لكل درس</option>').join('') + '</select>') +
        '<button data-action="ics" type="button" style="' + smallBtn + '">' + (getState('td_v5_ics_sig') && getState('td_v5_ics_sig') !== slotsSig() ? 'تنبيهات الحصص ●' : 'تنبيهات الحصص') + '</button>' +
        '<button data-action="quick-all" type="button" title="يحضّر كل الحصص القابلة للتحضير المعروضة، بإثراء واحد لكل درس" style="background:#b45309;color:#fff;border:0;border-radius:7px;padding:6px 16px;font-family:inherit;font-size:11.5px;font-weight:800;cursor:pointer;">⚡ تحضير سريع</button>' +
        '<button data-action="prepare-all" type="button" style="background:' + p.ok + ';color:#fff;border:none;border-radius:7px;padding:6px 12px;font-size:11.5px;font-weight:700;cursor:pointer;">تحضير الحصص القابلة للتحضير (' + (windowList ? windowList.filter(t => inView(t.slot, t.sid)).length : viewTargets(oth).reduce((n, t) => n + t.ids.length, 0)) + ')</button>' +
          (() => {
            const items = selectedItems(), prep = items.filter(t => preparable(t.slot)).length, del = items.filter(t => t.slot.lessonPrepared).length, no = items.length - prep - del;
            const b = (a, label, bg, fg) => '<button data-action="' + a + '" type="button" style="background:' + bg + ';color:' + (fg || '#fff') + ';border:1px solid ' + (fg || bg) + ';border-radius:7px;padding:6px 12px;font-family:inherit;font-size:11.5px;font-weight:700;cursor:pointer;">' + label + '</button>';
            return (prep ? b('batch-run', 'تحضير المحدد (' + prep + ')', p.brand) : '') + (del ? b('batch-del', 'حذف تحضير المحدد (' + del + ')', '#d92d20') : '') +
              (no ? '<span style="align-self:center;font-size:11px;font-weight:700;color:#c2410c;">' + no + ' غير قابلة للتحضير</span>' : '') +
              b('select-all', items.length ? 'إلغاء التحديد' : 'تحديد الكل', p.surface, p.brandDark);
          })() +
          '<button data-action="sync-schedule" type="button" style="border:1px solid ' + p.brand + ';background:' + p.surfaceSoft + ';color:' + p.brandDark + ';border-radius:7px;padding:6px 10px;font-size:11.5px;font-weight:700;cursor:pointer;">تحديث الجدول</button>' +
          '<button data-action="att-reports" type="button" style="' + smallBtn + '">📊 التقارير</button>' +
        '</div>' +
      '</div>' +
      (() => {
        const pct = everySlot.length ? Math.round(everySlot.filter(x => x.lessonPrepared).length * 100 / everySlot.length) : 0;
        return '<div role="progressbar" aria-label="نسبة الحصص المحضّرة" aria-valuenow="' + pct + '" aria-valuemin="0" aria-valuemax="100" style="display:flex;align-items:center;gap:6px;margin-top:5px;"><div style="flex:1;height:6px;border-radius:99px;background:' + p.borderSoft + ';overflow:hidden;"><div style="height:100%;background:' + p.ok + ';width:' + pct + '%;"></div></div><b style="font-size:12px;color:' + p.ok + ';">' + pct + '%</b></div>';
      })() +
      (windowList && windowList.length ? (() => { const w = windowList.filter(t => inView(t.slot, t.sid)), nx = w.filter(t => w.length && normHijri(t.week) !== normHijri(windowList[0].week)).length; return w.length ? '<div style="font-size:11.5px;font-weight:700;margin-top:4px;color:' + p.brandDark + ';">خلال 7 أيام: ' + w.length + ' حصة قابلة للتحضير' + (nx ? '، منها ' + nx + ' في الأسبوع القادم' : '') + '</div>' : ''; })() : '') +
      (autoOn() ? '<div style="font-size:11.5px;font-weight:700;color:' + p.brandDark + ';">التحضير التلقائي مفعّل<span id="td-auto-note">' + (autoNote ? ' · ' + autoNote : '') + '</span></div>' : '') +
      allSummary(other, liveSlots, p) +
      (showMine ? addBar : '') + tabsHtml +
      '<div class="td-week">' + colsHtml + '</div>';
   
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
        '<div style="font-weight:700;font-size:14px;color:' + p.text + ';">الدروس المحفوظة لإعادة استخدامها (' + list.length + ')</div>' +
        '<div style="display:flex;gap:6px;">' +
          '<button data-action="export-tpl" type="button" style="border:1px solid ' + p.brand + ';background:' + p.surfaceSoft + ';color:' + p.brandDark + ';border-radius:7px;padding:6px 12px;font-size:12px;font-weight:700;cursor:pointer;">تصدير JSON</button>' +
          '<label style="border:1px solid ' + p.border + ';background:' + p.surface + ';color:' + p.text + ';border-radius:7px;padding:6px 12px;font-size:12px;font-weight:700;cursor:pointer;">استيراد JSON<input id="td-import-tpl" type="file" accept="application/json" style="display:none;" /></label>' +
        '</div>' +
      '</div>' +
      '<div style="display:flex;flex-direction:column;gap:8px;">' + (rows || '<div style="font-size:12.5px;color:' + p.muted + ';padding:24px;text-align:center;">لا توجد دروس محفوظة بعد.</div>') + '</div>';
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
        '<div><label style="display:block;font-size:12px;font-weight:700;color:' + p.text + ';margin-bottom:4px;">ويُرفق معه أيضًا (أول جاهز)</label><div style="display:flex;gap:10px;flex-wrap:wrap;font-size:12.5px;color:' + p.text + ';">' +
          ['enrichment', 'homework', 'activity', 'test'].map(k => '<label style="display:flex;gap:4px;align-items:center;"><input type="checkbox" data-addon="' + k + '"' + ((c.extraAddons || []).includes(k) ? ' checked' : '') + '>' + ADDON_LABEL[k] + '</label>').join('') +
        '</div></div>' +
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
        '<div><label style="display:block;font-size:12px;font-weight:700;color:' + p.text + ';margin-bottom:4px;">ألوان المدرسة</label>' +
          '<select id="td-cfg-gender" style="' + inpCss + '">' +
            [['', 'تلقائي'], ['boys', 'مدارس البنين'], ['girls', 'مدارس البنات']].map(o => '<option value="' + o[0] + '"' + ((getState(K_GENDER) || '') === o[0] ? ' selected' : '') + '>' + o[1] + '</option>').join('') +
          '</select></div>' +
        '<div><label style="display:block;font-size:12px;font-weight:700;color:' + p.text + ';margin-bottom:4px;">عدد الأهداف المحددة تلقائياً</label>' +
          '<select id="td-cfg-objn" style="' + inpCss + '">' +
            [[0, 'جميع الأهداف'], [1, 'هدف واحد'], [2, 'هدفان'], [3, '3 أهداف'], [5, '5 أهداف']].map(o => '<option value="' + o[0] + '" ' + (Number(c.objectivesCount || 0) === o[0] ? 'selected' : '') + '>' + o[1] + '</option>').join('') +
          '</select></div>' +
        '<div><label style="display:block;font-size:12px;font-weight:700;color:' + p.text + ';margin-bottom:4px;">سبب التأخر عند طلب مدرستي له</label>' +
          '<select id="td-cfg-late" style="' + inpCss + '">' +
            '<option value="ask" ' + (c.lateReasonDefault === 'ask' ? 'selected' : '') + '>اسألني في كل مرة</option>' +
            Object.keys(LATE_REASONS).map(k => '<option value="' + k + '" ' + (c.lateReasonDefault === k ? 'selected' : '') + '>' + LATE_REASONS[k] + '</option>').join('') +
          '</select></div>' +
        '<div><label style="display:block;font-size:12px;font-weight:700;color:' + p.text + ';margin-bottom:4px;">موضع الزر المصغر</label>' +
          '<select id="td-cfg-pos" style="' + inpCss + '">' +
            [['br', 'أسفل اليمين'], ['bl', 'أسفل اليسار'], ['bc', 'أسفل الوسط'], ['tr', 'أعلى اليمين'], ['tl', 'أعلى اليسار'], ['tc', 'أعلى الوسط'], ['mr', 'وسط اليمين'], ['ml', 'وسط اليسار'], ['mc', 'منتصف الشاشة']].map(o => '<option value="' + o[0] + '"' + (({ right: 'br', left: 'bl' }[c.miniPosition] || c.miniPosition) === o[0] ? ' selected' : '') + '>' + o[1] + '</option>').join('') +
          '</select>' +
          '<label style="display:block;font-size:12px;font-weight:700;margin:8px 0 4px;">حجم زر الأداة</label><select id="td-cfg-size" style="' + inpCss + '">' +
            [['s', 'صغير'], ['m', 'متوسط'], ['l', 'كبير']].map(o => '<option value="' + o[0] + '"' + ((c.miniSize || 'm') === o[0] ? ' selected' : '') + '>' + o[1] + '</option>').join('') +
          '</select></div>' +
      '</div>' +
      '<div style="display:flex;gap:18px;flex-wrap:wrap;margin:14px 0;font-size:12.5px;color:' + p.text + ';">' +
        '<label style="display:flex;align-items:center;gap:6px;cursor:pointer;"><input id="td-cfg-preview" type="checkbox" ' + (c.previewBeforeSave ? 'checked' : '') + ' /> اسألني عن الاعتماد النهائي قبل حفظ كل تحضير (الافتراضي: حفظ تلقائي مباشر)</label>' +
        '<label style="display:flex;align-items:center;gap:6px;cursor:pointer;"><input id="td-cfg-autosave" type="checkbox" ' + (c.autoSaveTemplate ? 'checked' : '') + ' /> حفظ آخر الدروس المحضّرة لإعادة استخدامها (10 كحد أقصى)</label>' +
        '<label style="display:flex;align-items:center;gap:6px;cursor:pointer;"><input id="td-cfg-autoopen" type="checkbox" ' + (c.autoOpenSchedule !== false ? 'checked' : '') + ' /> فتح الجدول الأسبوعي في مدرستي تلقائياً</label>' +
      '</div>' +
      '<div style="display:flex;gap:8px;">' +
        '<button data-action="save-cfg" type="button" style="background:' + p.brand + ';color:#fff;border:none;border-radius:8px;padding:8px 18px;font-weight:700;font-size:13px;cursor:pointer;">حفظ الإعدادات</button>' +
        '<button data-action="reset-progress" type="button" style="border:1px solid ' + p.border + ';background:' + p.surface + ';color:' + p.text + ';border-radius:8px;padding:8px 14px;font-weight:700;font-size:12.5px;cursor:pointer;">مسح سجل الدروس المتسلسلة</button>' +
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
    setTimeout(renderNow, 0);
    const body = document.getElementById('td-body-pane');
    if (!body) return;
    const p = palette();
    document.querySelectorAll('[data-tab]').forEach(btn => {
      const t = btn.getAttribute('data-tab'), act = t === activeTab || (t === 'hub' && ['dist', 'port', 'perf', 'exam', 'remedial', 'nafs'].includes(activeTab));
      btn.style.background = act ? p.brand : 'transparent';
      btn.style.color = act ? '#fff' : p.muted;
    });
    if (activeTab === 'schedule') { renderScheduleTab(body); if (!safeParse(getState(K_SCHOOLS), []).length || /^\/Dashboards\/Schools\/?$/i.test(location.pathname)) body.insertAdjacentHTML('afterbegin', schoolBar()); }
    else if (activeTab === 'hub') { renderHub(body); body.insertAdjacentHTML('afterbegin', schoolBar()); }
    else if (activeTab === 'exam') renderExam(body);
    else if (activeTab === 'perf') renderPerf(body);
    else if (activeTab === 'remedial' || activeTab === 'nafs') renderSkills(body, activeTab);
    else if (activeTab === 'dist') renderDistTab(body);
    else if (activeTab === 'port') renderPortTab(body);
    else if (activeTab === 'templates') renderTemplatesTab(body);
    else if (activeTab === 'log') renderLogTab(body);
    else {
      renderSettingsTab(body);

      if (!body.querySelector('[data-tab]')) body.insertAdjacentHTML('afterbegin', '<div style="display:flex;gap:8px;margin-bottom:10px;"><button data-tab="templates" type="button" style="' + ui().btn + '">الدروس المحفوظة</button><button data-tab="log" type="button" style="' + ui().btn + '">السجل</button></div>');
    }
    renderRunBanner();
  }

  function applyUiMode(mode) {
    const app = document.getElementById('td-app');
    const mini = document.getElementById('td-mini-card');
    const full = document.getElementById('td-full-wrap');
    if (!app || !mini || !full) return;
    ssSet(K_UI_MODE, mode === 'minimized' ? 'minimized' : 'full');
    const cf = getCfg(), at = { right: 'br', left: 'bl' }[cf.miniPosition] || cf.miniPosition || 'br';
    const vert = at[0] === 't' ? 'top:14px;' : at[0] === 'm' ? 'top:50%;' : 'bottom:14px;';
    const horiz = at[1] === 'l' ? 'left:14px;' : at[1] === 'c' ? 'left:50%;' : 'right:14px;';
    const shift = 'transform:translate(' + (at[1] === 'c' ? '-50%' : '0') + ',' + (at[0] === 'm' ? '-50%' : '0') + ');';
    const size = { s: .8, l: 1.3 }[cf.miniSize] || 1;
    const fab = document.getElementById('td-fab-min');
    if (fab) fab.style.display = mode === 'minimized' ? 'none' : 'block';
    app.classList.toggle('td-full', mode !== 'minimized');
    if (mode === 'minimized') {
      full.style.display = 'none';
      mini.style.display = 'flex';
      app.style.cssText = 'position:fixed;' + vert + horiz + shift + 'zoom:' + size + ';z-index:2147483647;border-radius:12px;background:#0369a1;color:#fff;box-shadow:0 10px 26px rgba(3,105,161,0.35);font-family:Tajawal,Segoe UI,sans-serif;direction:rtl;overflow:hidden;';
    } else {
      mini.style.display = 'none';
      full.style.display = 'flex';
      const p = palette();
      app.style.cssText = 'position:fixed;inset:1.5dvh 1.5vw;z-index:2147483000;border-radius:14px;background:' + p.surface + ';border:1px solid ' + p.border + ';box-shadow:0 18px 46px rgba(15,23,42,0.25);font-family:Tajawal,Segoe UI,sans-serif;direction:rtl;display:flex;flex-direction:column;overflow:hidden;';
    }
      remountOverlays();
  }

  // صفحة الدخول أو الصفحات العامة: فيها رابط «تسجيل الدخول» ولا اسم لمعلم
  const loggedOut = () => /^\/Auth\//i.test(location.pathname) ||
    (!headerTeacher() && Array.from(document.querySelectorAll('a[href*="/Auth/Sign" i]')).some(a => !/signout/i.test(a.getAttribute('href')) && !a.closest('#td-app')));
  function buildUI() {
    if (!document.body) return;
    if (loggedOut()) { ssSet('td_v5_welcomed', ''); ['td-app', 'td-fab-min', 'td-now', 'td-remind'].forEach(id => { const e = document.getElementById(id); if (e) e.remove(); }); return; }
    if (document.getElementById('td-app')) return;
    const p = palette();
    const startFull = (ssGet(K_UI_MODE) || 'minimized') === 'full';
    const app = document.createElement('div');
    app.id = 'td-app';
    app.innerHTML =
      '<div id="td-mini-card" data-action="expand-app" style="display:none;align-items:center;gap:8px;padding:6px 8px 6px 10px;cursor:pointer;">' +
        '<div style="display:flex;flex-direction:column;line-height:1.25;">' +
          '<span style="font-family:TdSh,Tajawal,serif;font-weight:700;font-size:19px;line-height:1.5;white-space:nowrap;">التحضير الذكي</span>' +
        '</div>' +
        '<b id="td-mini-pct" dir="ltr" style="display:none;background:#fff;color:#0369a1;border-radius:99px;padding:2px 8px;font-size:12px;"></b>' +
        '<span id="td-mini-chip" style="display:none;color:#fff;border-radius:99px;padding:3px 9px;font-weight:800;font-size:11px;white-space:nowrap;"></span>' +
        '<button data-action="expand-app" type="button" title="فتح الأداة" style="background:#fff;color:#0369a1;border:none;border-radius:50%;width:26px;height:26px;font-weight:800;font-size:17px;line-height:1;cursor:pointer;">+</button>' +
      '</div>' +
      '<div id="td-full-wrap" style="display:flex;flex-direction:column;width:100%;height:100%;background:' + p.surface + ';color:' + p.text + ';">' +
        '<div class="td-hdr" style="display:grid;align-items:center;gap:10px;padding:10px 16px;border-bottom:1px solid ' + p.borderSoft + ';background:' + p.surface + ';">' +
          '<div class="td-ttl" style="display:flex;align-items:center;gap:8px;padding:3px 16px 3px 8px;border-radius:14px;background:linear-gradient(135deg,#0369a1,#0284c7);color:#fff;box-shadow:0 4px 12px rgba(3,105,161,.3);white-space:nowrap;">' +
            '<svg width="30" height="30" viewBox="0 0 32 32" aria-hidden="true"><rect x="1" y="1" width="30" height="30" rx="9" fill="#fff" fill-opacity=".18"/><path d="M8 17l5.5 5.5L24 10.5" fill="none" stroke="#fff" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
            '<span style="font-family:TdSh,Tajawal,serif;font-weight:700;font-size:23px;line-height:1.6;">التحضير الذكي</span><small style="font-size:10px;opacity:.8;align-self:flex-end;margin-bottom:5px;">18.1</small></div>' +
          '<div class="td-tabs" style="display:flex;gap:4px;background:' + p.bg + ';padding:3px;border-radius:9px;border:1px solid ' + p.borderSoft + ';">' +
            '<button data-tab="schedule" type="button" style="border:none;border-radius:7px;padding:5px 12px;font-size:12px;font-weight:700;cursor:pointer;">التحضير الذكي</button>' +
            '<button data-tab="hub" type="button" style="border:none;border-radius:7px;padding:5px 12px;font-size:12px;font-weight:700;cursor:pointer;">' + hubName() + '</button>' +
            '<button data-tab="settings" type="button" style="border:none;border-radius:7px;padding:5px 12px;font-size:12px;font-weight:700;cursor:pointer;">الإعدادات</button>' +
          '</div>' +
          '<div class="td-end">' +
          '<div id="td-hello" style="display:none;align-items:center;justify-content:center;height:34px;padding:0 18px;border-radius:99px;background:linear-gradient(135deg,#0ea5e9,#0369a1);color:#fff;box-shadow:0 5px 14px rgba(3,105,161,.35);font-weight:800;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;"></div>' +
          '<div class="td-acts">' +
          '<button data-action="board" class="td-hb" type="button" title="السبورة الذكية" style="border:1.5px solid ' + p.brand + ';background:' + p.surfaceSoft + ';color:' + p.brandDark + ';border-radius:99px;padding:0 14px;height:32px;font-weight:800;font-size:12px;cursor:pointer;font-family:inherit;">✏️ السبورة</button>' +
          '<button data-action="support" type="button" style="border:1.5px solid #f59e0b;background:#fffbeb;color:#92400e;border-radius:99px;padding:0 14px;height:32px;font-weight:800;font-size:12px;cursor:pointer;font-family:inherit;">🛟 الدعم الفني</button>' +
          '<button data-action="minimize-app" type="button" style="border:1px solid ' + p.border + ';background:' + p.surface + ';color:' + p.text + ';border-radius:8px;padding:0 12px;height:32px;font-weight:700;font-size:12px;cursor:pointer;" title="تصغير الأداة">— تصغير</button>' +
          '</div></div>' +
        '</div>' +
        '<div id="td-now" style="display:none;"></div>' +
        '<div id="td-run-banner" style="display:none;margin:10px 14px 0;border-radius:10px;padding:10px 12px;"></div>' +
        '<div id="td-body-pane" style="flex:1;overflow-y:auto;padding:14px;"></div>' +
      '</div>';
    if (!document.getElementById('td-style')) {
      const st = document.createElement('style');
      st.id = 'td-style';
      st.textContent = '#td-app .td-acts button,#td-school-chip{white-space:nowrap!important;flex:none}#td-app .td-end{min-width:0}#td-app #td-hello{flex:none;padding:0 12px!important;font-size:13px!important}#td-school-chip{flex:0 1 auto!important;min-width:0}#td-app .td-hdr{display:flex!important;flex-wrap:wrap}#td-app .td-ttl{flex:none}#td-app .td-tabs{margin-inline:auto!important}#td-app .td-end{display:flex;align-items:center;gap:8px}#td-app .td-acts{display:flex;gap:8px}@media(max-width:760px){#td-app .td-ttl svg,#td-app .td-ttl small{display:none}#td-app .td-ttl{padding:0 10px!important}#td-app .td-ttl span{font-size:13px!important}#td-app .td-tabs button{padding:5px 6px!important;font-size:11px!important;white-space:nowrap}#td-app .td-end{gap:4px;flex:1 0 100%;justify-content:center}#td-app .td-acts{gap:4px}#td-app .td-acts button,#td-school-chip{padding:0 8px!important;font-size:11px!important}}@font-face{font-family:TdSh;font-weight:700;src:url(data:font/woff2;base64,d09GMgABAAAAABSkAA8AAAAAJwQAABRLAAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAGigbg3Qcg0wGYAB0EQgKugCzPgE2AiQDgRwLUAAEIAWFMgcgDAcbcCKjopTTopL85YFNhrqC9oeRUBJpbZt+QWY0tu4Dym2/gXlD+zyhN8ilHT9Ol2s/Z3YE8GPv7unXNPO0hbohphFPLJGIWoKH5o0UVULG3wBtswOO40hBEHASJZgIHGAU0SJtBQJGz2HUQp1LXVW5vft0H+V+++j23rn3atM3h0hJOgBwH5UdkAZUAHRpVvcxC4jzD+eyeqRI6nlUHq+T6WTaPhLcJQO1rgAVg/z/1v5XZ95+WUw0JDx5qFDS3p3/mNn75vmXfT993/dFMRlMkloTTWRxa+IhET2ROFQoidOJRFqFSiXEyCGROce0IqvLBENHTkVEPAEpP2c7AsCQsiOQCgyxITxpC4ngZmJSqBsB9ElkQV+4FmwAKOsXop0ABQjgUaTq1Ss9NgyQ1wbBgeERMCUxqdVtzFZXQw4qahEAa+dPWCqhgpQgKgmgQTyOqXRXCwtviLaIVNCLYnujgGS/vxmISsh6//87RAebBDGdMlaDglAlLYiRKQSyeAxpQHtZFtBnsNWSlHbFp2hZQzNYLiIgkAamkkCJOh8yCio6JpYEPGJopDZa+zEPMIVjCynnVgNXpnsBVdVQyIAfaXYglyVI8q6xSWRIwHDq2LQASYdK4vM+ZIPrR3eiQh8+VCEABGedFgEgLwGJDTYVhIV8oGAG8YBSNOODoEsX2qOA9AxV/8oJAnl3eAcwrLc0XaPtbyrZgAvwTGWilokgUGsQcCiB0I4WS8ukQZ+jZv0MMy2h4KqhQXkUNPSUzy42W54BbUUxCAnFPBbQIETdF9wUeelHBioUBQ5XsUIbjWskIQqgoBBfWgGitBuc+Hh1PGVeifDcYYc+Zmpk4v131xJg/hlnYAH5VZMNyM/PC4TDt5bDypUsqequnNzvFKAOElRH/97vDsBgV1cNALYBiI8zAWApIzRCjnAMC5xXA9XfzAgqDDRBlUEpUDqkhLSQqTraAgCmCpdxL+3z7/z17l/vAYDOfg2gKNknKHcgCCqjLYiBceWMHhGrfcVOkfcIYO6+41Yy8Fh0AqQKianclUpEY27rS53lI8npCqVCohAoDFVl+VJGDsPNSNS4SYx6MsNa+7Uk8CgSs8RryDUoU7LSLAqreYqYmgBV94RFFFUqqjCuji1L7H5QViA5Kbj44R27ulO1dNC3wfykklDfbh28220PqJoD18OeynnrnLDN769/5mjw6PzCby8UZzJqB5cv7+PxTLcfwlyrhC3iN3p/Zhip0sk9b5W5Dgf5tNr5H99rHBByqtq/lPMFugsZUCexDD28Pjqbz0t/45h+yVPXKPz659Yaztu//qjH0k+1G7N7dwWUERd2wIPFKT6IzKkD9GRASw6O5JPii12TeWGbhEWv1CI5MQjvXZlJMjgMiMSj3CMvSRpmZAaIGJiY46UkRLOXkcHvZQDbMiNNYsQltcLqSyualrYmE2OuGpQywNyKgKqdlwwD5PCAWFi5w9LBn09butsOvfCsZpkTg47/VoTxFxg72hkQTwjwoTCF8BCJuPMiPUnlwyxZ7Q5EhHUIaQKsAmQd13naUjZURubPnDbCHU1h5a1iaQVcuOnLF5nHFbitj63nBfe1gcOZ6TQiWLl8gxhrLUXJQAAjZwSErudHQHE1oMAGiNfR12SS+Ahohzr3YelunAy3n56PhE+5j9nhIFLhtPSsp+0QonZiV6AN0fdy6+geUB55YYb8TNdVYP7iXPIcIhcheArUeopawIWI9tQLkwP7jBX4olihpyc5GLU7npuTfkJgk1T8EZG2cAjx0jHjVQf6LS0mncazYKHacy1HhI09RZUhESfrhiI60AbiYBoGRRKsSHrHX+aodgoqdxBp5ofT2lxPgOZ/PvlGT68rgztbBJv4+3DTbw/hIPCJT0taZlrdzKIPTdzaLcNoar+84L0b0Bxi+4PcpTo9vuyF/sinb7FqamsEso57ImBTYdOOYR9Mr4OYGIuVP8TkROcuotXXkymm95kjeB9LoqGscWvDctn0qiydPWo6Cb8Ivgfa6uKhOCE/3MYX2LrKB/UxP0kdWyfwVBDJh/knEUEaHkpnt03WZ2+I3OAb2/3wcRF9sPM3N3TIP2EtKtKh3BJp6IuOs7xAINH09JRQyNh6iGOPiKwLLOZwJNxTMCd/cUN74sfPT5BuLSp1u51TrgZN6rEY7jGFj9cl++IGtK77BAzjbgQ0yOmBINWFoamb5lh+LcvgyVt5fmUH1J6izOi7n1WArSAlKWMNDBnT+wvL0RzeUGA8DYTDHxgM/DBF5hd2tp5pMJMZj9TmTQazIsKdVFLTAafNJOE+6MVyvMekB1Rlgq38fd53tOenRKNdSb+dZPfLubTeowdr+3IzuDCv9Aj2HHdLgSwvHODJbaTSCsxZ3qeWR+CqX5NxKylDwOqbi/3aBl5OfE3lm345+B/Mo9VJi/qlvSIXnvwfHmY4KmSxO7izwgfcK7Gj9OTUEXO0/eEtRggIb/LKdAkZA1uHWBtjagVx1KOkZfQ7cobMpQncwZKeiqePEN8jd45UpuZn8IyAUS9NFYYzK3U5/FfRryZX+NKkxvjofiozO6sixTJxe/PM+I4jpt8+wuJYf/W9/2tmeZKJM5BYRKa5fmmc233u5KvH39/8SFOh9OVsAQpQLnLLeis1Je5DIqJfHh7v6Ko0MhMuLmdRm/FPduksgQINoV1oFySuNB+KHpgusFW1TD7CL2ObgL6Pe8zJF5x7K3Wqd0to+YmitSLHSzdd8nWFHXIM9CvF09MX2RuGhPsXo+h/J76kHbKlMbR6rY0bwymTNgt8dkphY/Lg1Ks4Trp1AocVL/xK2wFh21D/v1ADg2GDMh7C5WfYVmLxyPlr1JMgbh+Ne6sKC4d1yq+A8Y1rGTj9EZ6mZDBT1eIyJI6Mud9B3J/d82VsK+xVG7FYNgGaTm62hE70xqoO3TTy/zSa1FfUNNaAFCrhODS8wzid+udt/k911zo904EgUvE27/SjH9YGxxQIy2LWaQdRtC5TX73LA1R85qZgsjEfQZimQv80n9Pfe2dF6+Pnxqa0XLvPe42pTVmMjcS079MRF306/x2dmBrW9//xXv5Q8vjY+il+ANUhLq4G2Wm8WHgqpXA9xfrujrEfTk3WfnHgqQd7WrJszGEqUjImuoudIrmIevai+1WCEDO5Zjm9m72CXpu+AXaynkaDgwLrMUyIspIT5H6/VPbd6MzRzgfRhfeub35SQAXPACHqxpLbvP2R3djX2nlbeLHBjY+15XMPCHsWPlwzO0saZi8a509bnrMue0nKdYcfw1pHsb6DpuOaLw4+Nben9XSaFsti0JtxLKqPZoPiKzNWpRi5q6sUL4iJgBJJBn52xzFH+2O/QN0P8I/FrFExOFogeHEtA6//RKTc9yPngUvdk8ComGUFNpnXNts1ZYWPaycUol9gPSMO1v0sUkw+y3EJMP35qcXjubtVtkQrh4jBCkCNZfNJyMcvSOmQDWRGlV+3sVOFB2Ji0csIuuMyjB4XwXShM9AUKdK9grIKrVCKPsbrgDJDKdhKdNzA4vpxT+NGAptMa1umbfiodgwh+BcQKpofsasl6mjeRsfo2rJu3A37uHqn9I/OJaqvLdSznGbMwXa0FwMoP9JbeAMd7bbfND35XTABJHhjGmOKQZwPrz3+murpiC8QLRiQzVnjiHE+bj3LgqFsX648d7fsA/wniTixTul8Ew9usyDVOHyiTuW8iYOPm9VpgPPgWgasnxchrsXV7n2chmdtg7ui1wqHGlZ6LHiWXxwW24nEX6amZk1SY82BlGC4jLQ075iIxLcl+xIwuBeZlAbe68JZ8UZlwC1JQkSvwzom4+H2i2MCeAvjJoJfaWzkalIxctq/pYhONTNYH+VA0EVL4jCh3fa9pi7PgHvMI8P4yQkISk0c5jrjTYUoAA1xKJbk8fmdyiWZbhZvNcmw+ErWPZ5Jcypvh6Q6LiB9XE+qgX1UZrrbUlXsN6jfEKO5pz+Zp4Ocqi7uhco+xbAianBqITgLBzYzMpc/srS1lpQ4ooncwopAXaGdRBeXK0JSm/iI/2jmPSCPmrZ/EX4iUhGO/Qk5hFdNV/Ic7G7nWoVNOiwezShJhuCzEGjLtF9VXAtaLaVl9h4q/t08xzs4zCtSH98oFU9Veu0q0cewDpj+uH4kePPwimcCL2Rcps92CksT6nnY9P+YZGbpPs/n8ygXoXmN+Ozdd+iNx/a+1B45Vx/KvepeV+gBiTMEfH6gYF11aKBjJrXJfZYzrRb9kLrc6c3q2APBgqLU6kQT9ndZafvYCDY/o2LLMzdPv9bW5aryyTrWH4sJZ5cXXTbuG0kLtKE+ls8aew2PSyIW3F2/7E/kX4RI8y/gF5RSkhGzlViM+pvbSndhmEoDnxzrfZ2e+AyI1g0fQFzRc2YoK4o9We1NNq/EGj8sW7UvrSM55L4bynFAFiwtFRH+DOtMRtqrZUxZCP0JihI7f1y3G99rBA65TziB2IQI1Ylhqgx8Mtl8v2mfQVlkbyypUgkfG+6uUFXaqdVZIRy7xranIqkbn6bOqNgxd+/So84ua0l5YjQ5VHw3nGOHLFhhaj7fl0ZjXIKZep2w9scx57Y29MeKJ4x9hjuBmV11aKx+JHj78MQz5S+orjBf7eIG2OUybNICnkyznm86aBSHq1YgLGe+laVHFKVdWr2owapwhlMzY0Ve/ygWV3qlHeuOxzRkVxRdNu4fSQu0oz6WP2HsNcwuYPhFc6M2Mrgheb+6uZ92mo7CbRu5gQvLFHmSVSkdDbVM+CsYbIUFP0zgl5fcQJ/ADzPGbijJAtGU9k7eC9onRDuSRJKavACy7blMrUsp5+5Nm0m7zz2556tCbZ1X5xEmGEcKr8Y2EOqoOmZMnI7iJ+i4EpVqZGBFc1YmzRFjxz10MCNoyrwJNOE/BUYurnW3Ihp/jUI3Jhv8PiNkidBvf9iQbb4/90Fd+YF6SfyIcEVCOTp+LQTdI9nZE5+OzjveZn+teGBam50aLWhifyN4l32Ip0ypmlkUJ0nS4s/h5/B3cdMJ+BbOmCvHp0GYppzXkxHqXkHT4YJrouBeab9TYnU4P04nSkWYK7OFDfeUg+XChCsFJfQyiCWaN955dedkVRmXkbnpqeR5fPnrtAajmJnicgdGUV6BgTtzQdWlJFOKU6qXm7RP93/Y93bLNV+PHAKVIBjvlTRxXbpxAbHq58hMqNPDhqsYozxmj2puvMkz0bhlU7kzDXmU+J3mjnvoEnRxAl/cu6Ge179qPmNo0lBJ5dLJApOy1li3XBBFGnLXbymHk19SICy7zswyIgrHYWAd2t9EvLyIXWSLWCKTDdKAuO5q3JJsGbaaUdxxodu5bhSxRURLk/ulHjaIWwGYlh/prt1u1RUZP4lMrTxe4dpV70MuWLZn1WBhAoyVl6evdnfs61m34asicCdJH5sWt1/0bNKLtDJmV8pLCQdTM9JqFzjp91zHbSw4vi9Vw3xNiBUQmR8A/otTRRI9b2wkJFnFfOIeGctIoVV/VLhBfvEF6UDCgNU32WpHzpj3ZDfgYA6ETy1PG9Gtnu6cOPJBfZLBXG2g8Zj/4Opi3ie9DV3PVOtd1nQYjdtA/obJFjJZ3bfKOF08O3BnnVVi4mncDYUFvQke4fSy/n4tX1C1yqBV22Oe+ZzTCk/kOch3Ym9QpnhZ8uCLDBaZg3FBj6CPcc+DBuIx84oqDU8HjDMktFUc+zL3RF+FD0FYVoOaGVAjkVW6Mn78fulD6YfxT+bL02sXEuKXeY53MJgte1O1hFPke4SzQJaiTJ475dLRVYzqGDNzmL6BGCRN6UiVr/ioq1XHJPuZUWIsLosA1km2GVwKH3JoeGiaVcxvEc4Tf9yySOJHSr4mYLHdhFnWr6kEyTKW292kURbC39hF21akaQO8qSUNsm/97xmKTb6g3DhY7LzmV3hRbUAtQAOp1TnJRCthsQl/u0y4Kay153r08QcS4WXwiMCactqqAermN7rIgTm5YkS+xFHkEfPtyj6xgeAhNIv2v9YnzXANMv36/0YVnkMXX+gsmYlW5F51by+owmA/jI3LiWTtr+7t7XiWP2S/wDgv3CQtE5NZ09xh1lxIZgoUKbLGqybN/VNtWyz5Ih1fUvLJa9RwpD6Nz/oYPQCE0SVYyUx/HPENGzxKGtZHCnt2vbSeVrX/mU/Hg/ODFQV3vIf0IQzchAVFOnmLaNKx9Z3zX8gmYrYmrBQFxDRekFiOXoopD9hShaWPs33XJr3sOAvkwDDG4vp9pxyNvA/4dgvubtZ4QGIU3zOwDAToEMRLAA2bwY9XKP28R6rX/slv13mGVle12FEogHzDZy8kmXUxeb/BmC4A33/PaQDgR1ne9Nefxwsimr6qCmLJvpMKLJwzILNKVZe7UjuVhf8B4ZO2SNSWVAA+NsDQ+UK08z7sFCxEokvvoqLllMfyy+y1v3xMbkMa1Zi7edN9qlTZOlOkDfb0ZD0HWd3WwvW+6ZhVWjpdgsVWBfKXFf8Kait/iB+Deky64JTyf2E88v9/AfjynqE2s5b/RP2GoFCWnpcZyhAAVWGunY5KmKuJcg8QrgNkKxRBGGiFBoe7rTCc4WArUEr4thXWosi8XEhSVABGXboN6tGiSbMogSQhyUdbKbspqZZORSFtrbSOqJ+dk3Zt1a5LgyDYmfZjR3VbIkdGo/ULOSRajITc3O7R1IXJjkT/UUTtmgn4RETEQPSdiTAoLObYiSbPJajDpKSAiF/ICiO6WY+gIRGuqUgEKxqWIoxRETlCIwLV8i2WOBb+K9oo+i2r9YgwI9F+LkKQ6BQMDfY6Bo8oQDx7JAW2W3fdc+ecTic0DUsdQBrADNKKcj1d4UDY0Yh+BhvRDk4z4auXQ+DCJ5A+QQZnjt3UkVP1lmkoKCQjvnQSwlDD+vsJCCv9MiysfJ6nAAAAAA==) format("woff2");}#td-full-wrap .td-hdr{grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);grid-template-areas:"ttl tabs end";}#td-full-wrap .td-ttl{grid-area:ttl;justify-self:start;}#td-full-wrap .td-tabs{grid-area:tabs;}#td-full-wrap .td-end{grid-area:end;display:flex;align-items:center;gap:14px;min-width:0;}#td-full-wrap .td-acts{display:flex;align-items:center;gap:10px;margin-inline-start:auto;}@media (max-width:1180px){#td-full-wrap .td-hdr{grid-template-columns:auto minmax(0,1fr);grid-template-areas:"ttl end" "tabs tabs";}#td-full-wrap .td-tabs{justify-self:center;}#td-full-wrap .td-end{justify-content:flex-end;flex-wrap:wrap;gap:8px;}}#td-now{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);gap:10px;align-items:center;}#td-now .td-now-c{text-align:center;display:flex;gap:12px;align-items:center;justify-content:center;flex-wrap:wrap;}#td-now .td-now-a{display:flex;gap:5px;flex-wrap:wrap;justify-content:flex-end;}@media (max-width:820px){#td-now{grid-template-columns:minmax(0,1fr) auto;}#td-now .td-now-a{grid-column:1/-1;justify-content:center;}}@keyframes td-pulse{0%,100%{transform:scale(1);box-shadow:0 0 0 0 var(--pc)}50%{transform:scale(1.05);box-shadow:0 0 0 5px transparent}}#td-app .td-pulse{animation:td-pulse 1.6s ease-in-out infinite}@media (prefers-reduced-motion:reduce){#td-app .td-pulse{animation:none}}#td-app .td-card{transition:transform .15s,box-shadow .15s}#td-app .td-card:hover{transform:translateY(-2px);box-shadow:0 6px 16px rgba(15,23,42,.12)}@media (prefers-reduced-motion:reduce){#td-app .td-card{transition:none}}@media (max-width:720px){#td-app.td-full{inset:calc(env(safe-area-inset-top,0px) + 8dvh) 6px 6px 6px !important;}#td-full-wrap .td-tabs{justify-self:stretch;overflow-x:auto;justify-content:space-between;}#td-full-wrap .td-acts{gap:6px;}#td-full-wrap #td-hello{order:2;flex:1 1 100%;}#td-full-wrap .td-hdr{grid-template-columns:minmax(0,1fr);grid-template-areas:"ttl" "end" "tabs";}#td-full-wrap .td-ttl{flex-wrap:wrap;justify-self:stretch;}#td-full-wrap .td-end{justify-content:flex-start;}#td-full-wrap .td-tabs button{flex:1;white-space:nowrap;}}#td-fab-min{position:fixed;top:calc(env(safe-area-inset-top,0px) + 6px);left:8px;z-index:2147483647;width:38px;height:38px;border-radius:50%;border:none;background:#0369a1;color:#fff;font-size:20px;font-weight:800;line-height:1;box-shadow:0 6px 16px rgba(3,105,161,.4);cursor:pointer;display:none;}';
      app.appendChild(st);
    }
    { const oldFab = document.getElementById('td-fab-min'); if (oldFab) oldFab.remove(); }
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
        pinWeek();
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
            showToast('تم استيراد ' + parsed.length + ' درس محفوظ');
            renderDashboard();
          } else showToast('ملف الدروس المحفوظة غير صالح', 'error');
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
      applyBlocked();
      const act = el.getAttribute('data-action');
      if (directBusy) {
        if (act === 'stop-run') { directStop = true; return paintJob({ stop: false, note: 'سيتوقف بعد هذه الحصة' }); }
        if (['quick-all', 'quick-slot', 'prepare-slot', 'prepare-all', 'batch-run', 'batch-del', 'select-all', 'edit-lesson', 'delete-lesson', 'other', 'attendance', 'nav-prev', 'nav-next', 'sync-schedule', 'auto-toggle', 'autoatt-toggle', 'this-week'].includes(act)) return showToast('انتظر حتى تنتهي المهمة الجارية', 'info');
      }
      if (['quick-all', 'prepare-slot', 'prepare-all', 'batch-run', 'edit-lesson', 'delete-lesson'].includes(act)) pinWeek(); // نبقى على هذا الأسبوع
      if (act === 'expand-app' && directBusy) { ssSet(K_MANUAL_LOCK, 'full'); applyUiMode('full'); renderRunBanner(); }
      else if (act === 'expand-app') {
        lastSync = 0;
        setState('td_v5_filter', 'all'); ssSet(K_MANUAL_LOCK, 'full'); applyUiMode('full');
        const list = schoolList();
        if (list.length && /^\/Dashboards\/Schools\/?$/i.test(location.pathname)) goSchool(sidOf((list.find(x => x.n === getState(K_SCHOOL)) || list[0]).u), null, null);
        else requestImport();
      }
      else if (act === 'minimize-app') { ssSet(K_MANUAL_LOCK, 'minimized'); applyUiMode('minimized'); }
      else if (act === 'nav-prev') { clickWeekArrow('prev').then(ok => { if (ok) { pinWeek(); seenWeek = getPin(); aligned = true; } }); }
      else if (act === 'nav-next') { clickWeekArrow('next').then(ok => { if (ok) { pinWeek(); seenWeek = getPin(); aligned = true; } }); }
      else if (act === 'addon' || act === 'addon-all') {
        const cfg = getCfg(), map = slotAddMap(), k = el.getAttribute('data-k');
        const ids = act === 'addon' ? [el.getAttribute('data-slot-id')] : liveSlots.filter(s => !s.lessonPrepared && s.status !== 'missed').map(s => s.id);
        const add = !ids.every(id => (map[id] || defaultAdds(cfg)).includes(k));
        ids.forEach(id => { const set = new Set(map[id] || defaultAdds(cfg)); add ? set.add(k) : set.delete(k); map[id] = ADD_KINDS.map(x => x[0]).filter(x => set.has(x)); });
        setState(K_SLOTADD, JSON.stringify(map)); lastSig = ''; renderDashboard();
      }
      else if (act === 'attendance') { attRoster(el.getAttribute('data-sid') || sidNow(), el.getAttribute('data-slot-id')); }
      else if (act === 'miss-ok') { const m = safeParse(getState(K_MISS), {}); delete m[currentWeekKey() + '|' + el.getAttribute('data-slot-id')]; setState(K_MISS, JSON.stringify(m)); renderDashboard(); }
      else if (act === 'other') { otherAction(el.getAttribute('data-sid'), el.getAttribute('data-slot-id'), el.getAttribute('data-act')); }
      else if (act === 'quick-slot') { const id = el.getAttribute('data-slot-id'), slot = liveSlots.find(v => v.id === id); if (slot && canDirect() && !isOut(slot) && !isHolidaySlot(slot)) quickDirect([{ sid: sidNow(), slot }]); else { pinWeek(); quickAdds([id]); prepareOne(id); } }
      else if (act === 'quick-all') { prepareEverywhere(true); }
      else if (act === 'slot-pop') { slotPopup(); }
      else if (act === 'att-done') { markAttSent({ id: el.getAttribute('data-slot-id') }); renderNow(); }
      else if (act === 'board') { openBoard(); }
      else if (act === 'now-demo') { toggleDemo(); }
      else if (act === 'edit-lesson') { lessonAction(el.getAttribute('data-slot-id'), 'edit'); }
      else if (act === 'delete-lesson') { lessonAction(el.getAttribute('data-slot-id'), 'delete'); }
      else if (act === 'ics') { showAlertsPanel(); }
      else if (act === 'auto-toggle') { toggleAuto(); }
      else if (act === 'autoatt-toggle') { toggleAutoAtt(); }
      else if (act === 'this-week') { goThisWeek(); }
      else if (act === 'stop-run') { abortRun('تم إيقاف الأتمتة', 'warn', true); }
      else if (act === 'sync-schedule' && canDirect()) { if (getState(K_PREP_BUSY) === '1' && !getRun()) abortRun(null); syncNow(true).then(ok => showToast(ok ? 'تم تحديث الجدول' : Date.now() - sessionLost < 20000 ? SESSION_MSG : 'تعذّر تحديث الجدول، حدّث الصفحة', ok ? 'success' : 'warn')); }
      else if (act === 'sync-schedule') { if (getState(K_PREP_BUSY) === '1' && !getRun()) abortRun(null); lastSig = ''; const l = scrapeSchedule(); showToast(l.length ? 'تم استيراد ' + l.length + ' حصة' : 'لم أجد الجدول — جاري فتحه…', l.length ? 'success' : 'warn'); if (!l.length) { requestImport(); if (!openScheduleNow()) tryOpenSchedule(true); } renderDashboard(); }
      else if (act === 'prepare-slot') { prepareOne(el.getAttribute('data-slot-id')); }
      else if (act === 'select-unprepared') { const o = otherSchools(getWeekDatesMap(currentWeekOffset)); saveSelectedIds(liveSlots.filter(s => s.status === 'pending' && !isHolidaySlot(s)).map(s => selKey(o.week, o.curSid, s.id))); renderDashboard(); }
      else if (act === 'prepare-all') { prepareEverywhere(false); }
      else if (act === 'student-reports') { studentReports(); }
      else if (act === 'att-reports') { attReports(); }
      else if (act === 'diag') { copyDiagnostics(el.dataset.via); }
      else if (act === 'support') { openSupport(); }
      else if (act === 'batch-del') { deleteSelected(); }
      else if (act === 'select-all') { saveSelectedIds(selectedItems().length ? [] : allKeys()); renderDashboard(); }
      else if (act === 'batch-run') { prepareSelected(); }
      else if (act === 'dup-tpl') {
        const id = el.getAttribute('data-tpl-id');
        const list = getTemplates();
        const found = list.find(x => x.id === id);
        if (found) {
          list.unshift(Object.assign({}, found, { id: 'tpl-' + Date.now(), name: found.name + ' (نسخة)', updatedAt: new Date().toISOString().slice(0, 10) }));
          saveTemplates(list);
          showToast('تم نسخ الدرس المحفوظ');
          renderDashboard();
        }
      }
      else if (act === 'del-tpl') {
        const id = el.getAttribute('data-tpl-id');
        saveTemplates(getTemplates().filter(x => x.id !== id));
        showToast('تم حذف الدرس المحفوظ');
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
          miniSize: document.getElementById('td-cfg-size').value,
          previewBeforeSave: document.getElementById('td-cfg-preview').checked,
          autoSaveTemplate: document.getElementById('td-cfg-autosave').checked,
          objectivesCount: Number(document.getElementById('td-cfg-objn').value) || 0,
          lateReasonDefault: document.getElementById('td-cfg-late').value,
          extraAddons: Array.from(document.querySelectorAll('#td-app input[data-addon]:checked')).map(x => x.dataset.addon),
          autoOpenSchedule: document.getElementById('td-cfg-autoopen').checked
        });
        saveCfg(next);
        showToast('تم حفظ الإعدادات');
        const old = document.getElementById('td-app');
        if (old) old.remove();
        const oldFab = document.getElementById('td-fab-min'); if (oldFab) oldFab.remove();
        buildUI();
      }
      else if (act === 'reset-progress') { setState(K_HIST, null); showToast('مُسح سجل الدروس المتسلسلة'); }
      else if (act === 'clear-log') { setState(K_LOG, '[]'); renderDashboard(); }
    });
  }

  // استجابة لأوامر نافذة إضافة كروم (Popup)
  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((msg) => {
      if (!msg || !msg.type) return;
      if (msg.type === 'TD_OPEN_PANEL') { ssSet(K_MANUAL_LOCK, 'full'); applyUiMode('full'); if (msg.tab) { activeTab = msg.tab; setState(K_TAB, activeTab); renderDashboard(); } }
      if (msg.type === 'TD_SYNC') { scrapeSchedule(); renderDashboard(); }
    });
  }

  buildUI();
  try {
    let mt = null;
    new MutationObserver(() => {
      if (mt) return;
      mt = setTimeout(() => { mt = null; try { if (!getAct()) autoSyncTick(true); } catch (e) {} }, 700);
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  } catch (e) {}
  let ticks = 0;
  setInterval(() => {
    try {
      buildUI();
      if (loggedOut()) return;
      const busy = getState(K_PREP_BUSY) === '1';
      renderRunBanner();
      if (!getAct()) autoSyncTick();
      actionTick();
      if (getAct()) return;
      if (++ticks % 3 === 0) attendanceTick();
      handleLessonPrepFlow();
    } catch (e) {}
  }, 250);
  dropSnap();
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
