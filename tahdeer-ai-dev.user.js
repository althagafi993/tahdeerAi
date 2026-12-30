// ==UserScript==
// @name         التحضير الذكي (تجريبي)
// @namespace    https://tahdeer-ai.com/dev
// @version      17.9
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
  if (location.hostname === 'tahdeer-ai.com' && /^\/(install(\.html)?)?$/.test(location.pathname)) { document.documentElement.setAttribute('data-td-installed', '17.9'); return; }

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
  const MUSHAF = 'https://cdn.quran.ws/svg/pages/v2.0.1/hafs-kfqc-1441/';
  const TAFSIR_CDN = 'https://cdn.jsdelivr.net/gh/spa5k/tafsir_api@v1.4.1/tafsir/';
  const TAFASIR = [['muyassar', 'الميسر', 'ar-tafsir-muyassar'], ['mokhtasar', 'المختصر', ''], ['katheer', 'ابن كثير', 'ar-tafsir-ibn-kathir'], ['tabari', 'الطبري', 'ar-tafsir-al-tabari'], ['qurtubi', 'القرطبي', 'ar-tafseer-al-qurtubi']];
  const pageSvg = {}, tafsirCache = {};
  // لا يُدرج من الملف البعيد إلا عناصر الرسم وخصائصه: لا سكربت ولا أحداث ولا روابط
  const cleanSvg = (text) => {
    const src = new DOMParser().parseFromString(text, 'image/svg+xml').documentElement;
    if (!src || src.localName !== 'svg') throw new Error('svg');
    const NS = 'http://www.w3.org/2000/svg', ATTR = ['viewBox', 'transform', 'd', 'fill', 'fill-rule', 'fill-opacity', 'class', 'surah', 'ayah'];
    const copy = (n) => {
      if (!/^(svg|g|path)$/.test(n.localName)) return null;
      const e = document.createElementNS(NS, n.localName);
      ATTR.forEach(a => { if (n.hasAttribute(a)) e.setAttribute(a, n.getAttribute(a)); });
      for (const c of n.children) { const k = copy(c); if (k) e.appendChild(k); }
      return e;
    };
    return copy(src);
  };
  const mushafPage = async (pg) => {
    if (!pageSvg[pg]) { const r = await fetch(MUSHAF + q3(pg) + '.svg'); if (!r.ok) throw new Error('page'); pageSvg[pg] = cleanSvg(await r.text()); }
    return pageSvg[pg].cloneNode(true);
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
    const qSide = (k, mark, title) => '<button type="button" data-q="' + k + '" title="' + title + '" aria-label="' + title + '" style="flex:none;align-self:center;width:40px;height:90px;border:1px solid #9bbfa8;background:#fff;color:#14532d;border-radius:12px;font-size:28px;font-weight:800;cursor:pointer;">' + mark + '</button>';
    box.innerHTML = '<div style="display:flex;gap:5px;flex-wrap:wrap;padding:6px 8px;border-bottom:1px solid #cfdccf;align-items:center;justify-content:center;background:#fff;"><select data-sura style="' + bt + 'max-width:170px;"><option>السور…</option></select>' + btn('prev', '→ السابقة') + '<input data-page type="number" min="1" max="604" aria-label="رقم الصفحة" style="' + bt + 'width:64px;">' + btn('next', 'التالية ←') +
      '<select data-rec style="' + bt + '">' + RECITERS.map(r => '<option value="' + r[0] + '"' + (r[0] === qp.reciter ? ' selected' : '') + '>' + r[1] + '</option>').join('') + '</select>' + btn('play', '▶ تلاوة الصفحة') + btn('stop', '■') +
      '<select data-times style="' + bt + '">' + [1, 2, 3, 5, 10].map(n => '<option value="' + n + '">' + (n === 1 ? 'بلا تكرار' : 'كرر كل آية ' + n) + '</option>').join('') + '</select>' + btn('turn', 'قلب تلقائي: مفعّل') + btn('zoom', '🔍 تكبير الخط') + btn('tafsir', '📚 التفسير') + '</div>' +
      '<div data-now style="text-align:center;font-size:12.5px;font-weight:800;color:#14532d;min-height:20px;"></div>' +
      '<div data-main style="position:relative;flex:1;min-height:0;display:flex;flex-wrap:wrap;gap:8px;padding:0 8px 6px;">' +
        '<div style="flex:3 1 320px;min-width:0;min-height:0;height:100%;display:flex;align-items:stretch;gap:6px;">' + qSide('prev', '›', 'الصفحة السابقة') +
          '<div data-view style="flex:1;min-width:0;overflow:auto;display:flex;justify-content:center;align-items:flex-start;perspective:1800px;"><div data-leaf style="position:relative;height:100%;aspect-ratio:345/590;max-width:100%;box-sizing:border-box;display:flex;flex-direction:column;background:#14532d;border-radius:10px;padding:9px;box-shadow:0 10px 30px rgba(20,65,44,.35);">' +
            '<div style="flex:1;min-height:0;display:flex;flex-direction:column;background:#fffdf4;border:2px solid #d9b75a;outline:4px double #2f7d55;outline-offset:-10px;border-radius:5px;padding:12px;">' +
              '<div style="display:flex;justify-content:space-between;gap:8px;font:700 12px Tahoma;color:#14532d;border-bottom:1px solid #d9b75a;padding:0 4px 3px;"><span data-head-sura></span><span data-head-page></span></div>' +
              '<div data-paper style="flex:1;min-height:0;display:flex;align-items:center;justify-content:center;font:700 13px Tahoma;color:#64748b;">جاري فتح المصحف…</div></div></div></div>' + qSide('next', '‹', 'الصفحة التالية') + '</div>' +
        '<div data-panel hidden style="flex:2 1 260px;min-width:0;min-height:0;max-height:100%;display:flex;flex-direction:column;background:#fff;border:1px solid #9bbfa8;border-radius:10px;overflow:hidden;">' +
          '<div style="display:flex;gap:4px;flex-wrap:wrap;padding:6px;border-bottom:1px solid #cfdccf;">' + TAFASIR.map(t => '<button type="button" data-t="' + t[0] + '" aria-pressed="false" style="' + bt + '">' + t[1] + '</button>').join('') + '</div>' +
          '<div style="display:flex;gap:5px;padding:5px 8px;align-items:center;"><b data-ayah-name style="color:#14532d;font-size:13px;margin-inline-end:auto;">اضغط على آية في المصحف</b>' + btn('from', '▶ تلاوة من هنا') + btn('a-', 'أ−') + btn('a+', 'أ+') + btn('tafsir', '✕') + '</div>' +
          '<div data-tbody style="flex:1;overflow:auto;padding:0 12px 12px;line-height:2.1;color:#111;"></div></div></div>' +
      '<div style="font-size:10px;color:#64748b;text-align:center;padding:2px;">صفحات مصحف المدينة 1441هـ: <a href="https://github.com/quran-ws/quran-svg" target="_blank" rel="noopener">quran.ws</a> من ملفات <a href="https://qurancomplex.gov.sa/" target="_blank" rel="noopener">مجمع الملك فهد</a> · التفاسير: tafsir_api و QuranEnc.com · التلاوة: everyayah.com</div>';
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
        p.setAttribute('fill', playing ? '#f2b705' : '#2e9e5b'); p.setAttribute('fill-opacity', playing ? '0.34' : chosen ? '0.2' : '0');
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
    const go = async (pg) => {
      pg = Math.max(1, Math.min(604, pg | 0 || 1));
      const from = cur; cur = pg; $('[data-page]').value = pg; setState(K_QURAN, String(pg));
      try {
        const svg = await mushafPage(pg); if (cur !== pg) return;
        svg.setAttribute('width', '100%'); svg.setAttribute('height', '100%'); svg.style.cssText = 'display:block;width:100%!important;height:100%!important;';
        // تقليب كالمصحف المطبوع: الكعب يمين الصفحة
        if (from && from !== pg && leaf.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
          const next = pg > from, ghost = leaf.cloneNode(true);
          if (next) {
            const r = leaf.getBoundingClientRect(), o = box.getBoundingClientRect();
            ghost.removeAttribute('data-leaf'); ghost.style.cssText += ';position:absolute;pointer-events:none;z-index:3;left:' + (r.left - o.left) + 'px;top:' + (r.top - o.top) + 'px;width:' + r.width + 'px;height:' + r.height + 'px;transform-origin:right center;backface-visibility:hidden;';
            box.style.position = 'relative'; box.style.perspective = '1800px'; box.appendChild(ghost);
            ghost.animate([{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(105deg)' }], { duration: 650, easing: 'ease-in' }).onfinish = () => ghost.remove();
            setTimeout(() => ghost.remove(), 900);
          } else leaf.animate([{ transform: 'rotateY(105deg)', transformOrigin: 'right center' }, { transform: 'rotateY(0deg)', transformOrigin: 'right center' }], { duration: 650, easing: 'ease-out' });
        }
        paper.textContent = ''; paper.appendChild(svg);
        const first = svg.querySelector('.ayahPolygon');
        $('[data-head-sura]').textContent = first ? suraName(Number(first.getAttribute('surah'))) : '';
        $('[data-head-page]').textContent = 'صفحة ' + pg;
        mark();
      } catch (e) {
        // المصدر البديل: صورة صفحة المصحف (بلا تظليل للآيات)
        try {
          const r = await fetch(QURAN_IMG + pg + '.jpg'); if (!r.ok) throw new Error('img');
          const u = await dataUrl(await r.blob()); if (cur !== pg) return;
          const img = document.createElement('img'); img.src = u; img.alt = 'صفحة ' + pg; img.style.cssText = 'width:100%;height:100%;object-fit:contain;';
          paper.textContent = ''; paper.appendChild(img); $('[data-head-sura]').textContent = ''; $('[data-head-page]').textContent = 'صفحة ' + pg;
          showToast('تعذر المصحف التفاعلي، فعُرضت صورة الصفحة دون تظليل');
        } catch (x) { if (cur === pg) paper.textContent = 'تعذر تحميل صفحة المصحف، تحقق من الإنترنت'; }
      }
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
      else if (k === 'zoom') { zoom = !zoom; b.textContent = zoom ? '🔍 الصفحة كاملة' : '🔍 تكبير الخط'; leaf.style.height = zoom ? 'auto' : '100%'; leaf.style.width = zoom ? '100%' : ''; leaf.style.flex = zoom ? 'none' : ''; }
      else if (k === 'tafsir') { const p = $('[data-panel]'); if (p.hidden) { openPanel(); showTafsir(); } else { p.hidden = true; p.style.display = 'none'; } }
      else if (k === 'a-' || k === 'a+') { size = Math.max(13, Math.min(34, size + (k === 'a+' ? 2 : -2))); $('[data-tbody]').style.fontSize = size + 'px'; }
    });
    $('[data-panel]').style.display = 'none';
    $('[data-page]').addEventListener('change', (e) => { qpStop(); go(Number(e.target.value)); });
    $('[data-sura]').addEventListener('change', (e) => { const pg = Number(e.target.value); if (pg) { qpStop(); go(pg); } });
    $('[data-rec]').addEventListener('change', (e) => { qp.reciter = e.target.value; setState(K_QURAN + '_r', qp.reciter); if (qp.on) qpPlayItem(); });
    $('[data-times]').addEventListener('change', (e) => { qp.times = Number(e.target.value); qp.done = 0; });
    quranMeta().then(list => { names = list; $('[data-sura]').innerHTML = '<option value="">السور…</option>' + list.map(x => '<option value="' + x.page + '">' + x.n + '. ' + escHtml(x.name) + '</option>').join(''); const f = paper.querySelector('.ayahPolygon'); if (f) $('[data-head-sura]').textContent = suraName(Number(f.getAttribute('surah'))); }).catch(() => {});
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
        '<b style="color:' + p.brandDark + ';white-space:nowrap;margin-inline-end:auto;"><svg xmlns="http://www.w3.org/2000/svg" viewBox="86 16 228 228" width="46" height="46" role="img" aria-label="TH993" style="width:46px!important;height:46px!important;min-width:46px;flex:none;overflow:visible;vertical-align:middle"><circle cx="200" cy="130" r="108" fill="#ffffff" stroke="#0e7c6b" stroke-width="7"/><circle cx="200" cy="130" r="99" fill="none" stroke="#c9a227" stroke-width="2.5"/><g fill="#0b4f5e" transform="translate(95.7295,138) scale(0.0576,-0.0576)"><path transform="translate(0,0)" d="M799 775Q722 775 679.0 817.5Q636 860 636 930Q636 997 692.5 1075.5Q749 1154 848.0 1224.0Q947 1294 1074 1337Q1122 1353 1186.0 1363.5Q1250 1374 1317.5 1379.0Q1385 1384 1440 1384Q1515 1384 1592.5 1374.5Q1670 1365 1716 1355Q1772 1345 1835.0 1340.0Q1898 1335 1927 1335Q2001 1335 2073.0 1360.0Q2145 1385 2202.0 1425.0Q2259 1465 2287 1509Q2294 1521 2298.5 1523.5Q2303 1526 2306 1526Q2317 1526 2317 1516Q2317 1502 2284 1460Q2234 1401 2148.5 1354.5Q2063 1308 1957.0 1281.0Q1851 1254 1739 1254Q1690 1254 1628.0 1261.5Q1566 1269 1471 1289Q1389 1305 1320.0 1312.0Q1251 1319 1204 1319Q1114 1319 1019.5 1282.0Q925 1245 844.5 1185.5Q764 1126 714.0 1057.0Q664 988 664 923Q664 876 695.0 841.5Q726 807 789 807Q846 807 915.0 852.5Q984 898 1049.0 965.5Q1114 1033 1160.0 1102.5Q1206 1172 1218 1221Q1222 1239 1224.5 1242.5Q1227 1246 1230 1246Q1241 1246 1241 1221Q1241 1138 1199.5 1058.5Q1158 979 1091.5 915.0Q1025 851 948.0 813.0Q871 775 799 775ZM259 -2Q191 -2 132.0 18.0Q73 38 36.5 75.5Q0 113 0 165Q0 210 31.5 229.5Q63 249 94 249Q110 249 127.0 238.0Q144 227 144 203Q144 184 127.5 168.5Q111 153 88 153Q75 153 62.5 155.0Q50 157 40 163V157Q40 90 105.5 58.0Q171 26 267 26Q418 26 581.5 136.5Q745 247 888 472Q932 540 988.0 612.0Q1044 684 1111 763Q1226 895 1328.5 990.0Q1431 1085 1503.0 1136.0Q1575 1187 1595 1187Q1609 1187 1609 1178Q1609 1167 1589 1155Q1536 1120 1498.5 1090.0Q1461 1060 1425.0 1017.5Q1389 975 1342.0 906.5Q1295 838 1223 726Q1049 457 883.0 297.0Q717 137 560.5 67.5Q404 -2 259 -2Z"/><path transform="translate(1127,0)" d="M190 -2Q111 -2 55.5 37.5Q0 77 0 132Q0 178 31.0 196.5Q62 215 93 215Q110 215 126.5 205.0Q143 195 143 170Q143 151 126.0 136.0Q109 121 86 121Q73 121 61.0 122.5Q49 124 39 130V124Q39 81 82.0 52.5Q125 24 198 24Q240 24 279.0 36.0Q318 48 359 68Q411 93 472.0 142.5Q533 192 617.0 283.5Q701 375 819 523Q758 505 712 490Q603 452 498.0 392.5Q393 333 338 250Q334 241 327 241Q320 241 322 249Q323 252 323.5 255.5Q324 259 329 269Q345 303 385.5 337.5Q426 372 475.0 403.0Q524 434 563 454Q608 477 676.0 502.0Q744 527 844 555Q967 722 1073.0 843.5Q1179 965 1241 1029Q1141 967 1073.5 943.5Q1006 920 957 920Q906 920 872.5 945.0Q839 970 839 1019Q839 1069 867.0 1118.0Q895 1167 977 1231Q1015 1262 1025.5 1275.0Q1036 1288 1036 1298Q1036 1328 1004.5 1347.0Q973 1366 905 1366Q831 1366 756.5 1338.5Q682 1311 623 1257Q608 1243 598 1243Q587 1243 587 1253Q587 1258 592.5 1264.0Q598 1270 605 1278Q661 1328 741.0 1357.5Q821 1387 905 1387Q988 1387 1034.0 1356.5Q1080 1326 1080 1273Q1080 1217 1048.5 1163.5Q1017 1110 926 1051Q894 1031 885.0 1020.5Q876 1010 876 996Q876 982 896.5 964.5Q917 947 970 947Q1033 947 1128.5 994.0Q1224 1041 1319 1124Q1411 1206 1472.0 1257.0Q1533 1308 1575.5 1338.5Q1618 1369 1654 1387Q1668 1393 1677.0 1397.0Q1686 1401 1690 1401Q1704 1401 1704 1394Q1704 1392 1683 1379Q1675 1375 1660.0 1365.5Q1645 1356 1610 1330Q1510 1248 1393.0 1099.0Q1276 950 1127 741Q1099 704 1071.0 669.5Q1043 635 1017 602Q1097 623 1193.0 646.5Q1289 670 1404 698Q1416 713 1429.0 728.0Q1442 743 1455 759Q1566 890 1693.5 1007.5Q1821 1125 1944.0 1215.5Q2067 1306 2169.5 1358.0Q2272 1410 2333 1410Q2377 1410 2400.0 1389.5Q2423 1369 2423 1339Q2423 1289 2362.0 1211.0Q2301 1133 2186.5 1044.0Q2072 955 1912.5 869.0Q1753 783 1555 718Q1450 590 1365.0 469.5Q1280 349 1229.5 255.5Q1179 162 1179 115Q1179 66 1198.0 44.5Q1217 23 1263 23Q1337 23 1417.5 80.0Q1498 137 1568.0 240.0Q1638 343 1679 480Q1687 510 1703 510Q1711 510 1714 481Q1718 438 1695.0 376.0Q1672 314 1627.0 248.5Q1582 183 1522.5 126.0Q1463 69 1394.5 33.5Q1326 -2 1255 -2Q1192 -2 1159.0 39.5Q1126 81 1126 127Q1126 222 1179.5 351.5Q1233 481 1379 667Q1288 642 1187.5 617.5Q1087 593 989 568Q834 381 707.0 259.0Q580 137 461 70Q394 31 322.5 14.5Q251 -2 190 -2ZM1585 753Q1754 817 1900.0 903.0Q2046 989 2155.5 1078.0Q2265 1167 2326.5 1241.0Q2388 1315 2388 1355Q2388 1389 2340 1389Q2282 1389 2195.5 1335.5Q2109 1282 2005.5 1191.5Q1902 1101 1794.0 987.0Q1686 873 1585 753Z"/></g><g fill="#a9851c" transform="translate(150.3232,200) scale(0.0254,-0.0254)"><path transform="translate(0,0)" d="M422 -2Q336 -2 272.5 26.0Q209 54 175.0 97.5Q141 141 141 185Q143 222 165.5 246.0Q188 270 225 270Q258 270 273.5 250.0Q289 230 288 211Q288 199 284.0 191.0Q280 183 272 171Q261 155 261 131Q260 107 284.5 82.0Q309 57 347.5 40.5Q386 24 427 24Q565 24 696.5 123.5Q828 223 941.0 404.0Q1054 585 1136 830Q1015 691 910.5 630.0Q806 569 714 569Q591 569 511.5 645.5Q432 722 448 856Q459 964 509.5 1063.5Q560 1163 638.5 1240.5Q717 1318 813.0 1363.0Q909 1408 1012 1408Q1178 1408 1255.5 1306.0Q1333 1204 1316 1025Q1304 895 1252.5 752.5Q1201 610 1116.5 475.5Q1032 341 919.5 231.5Q807 122 673 56Q609 25 545.5 11.5Q482 -2 422 -2ZM712 593Q794 593 880.5 647.0Q967 701 1041.0 788.5Q1115 876 1161.5 977.5Q1208 1079 1210 1173Q1214 1292 1169.5 1335.0Q1125 1378 1032 1378Q967 1378 899.0 1336.0Q831 1294 768.5 1225.0Q706 1156 656.0 1073.0Q606 990 576.0 906.5Q546 823 544 754Q543 685 584.0 639.0Q625 593 712 593Z"/><path transform="translate(1209,0)" d="M422 -2Q336 -2 272.5 26.0Q209 54 175.0 97.5Q141 141 141 185Q143 222 165.5 246.0Q188 270 225 270Q258 270 273.5 250.0Q289 230 288 211Q288 199 284.0 191.0Q280 183 272 171Q261 155 261 131Q260 107 284.5 82.0Q309 57 347.5 40.5Q386 24 427 24Q565 24 696.5 123.5Q828 223 941.0 404.0Q1054 585 1136 830Q1015 691 910.5 630.0Q806 569 714 569Q591 569 511.5 645.5Q432 722 448 856Q459 964 509.5 1063.5Q560 1163 638.5 1240.5Q717 1318 813.0 1363.0Q909 1408 1012 1408Q1178 1408 1255.5 1306.0Q1333 1204 1316 1025Q1304 895 1252.5 752.5Q1201 610 1116.5 475.5Q1032 341 919.5 231.5Q807 122 673 56Q609 25 545.5 11.5Q482 -2 422 -2ZM712 593Q794 593 880.5 647.0Q967 701 1041.0 788.5Q1115 876 1161.5 977.5Q1208 1079 1210 1173Q1214 1292 1169.5 1335.0Q1125 1378 1032 1378Q967 1378 899.0 1336.0Q831 1294 768.5 1225.0Q706 1156 656.0 1073.0Q606 990 576.0 906.5Q546 823 544 754Q543 685 584.0 639.0Q625 593 712 593Z"/><path transform="translate(2418,0)" d="M283 -238Q188 -238 105.0 -208.0Q22 -178 -29.0 -134.0Q-80 -90 -80 -49Q-80 -20 -62.5 -1.0Q-45 18 -17 18Q10 18 27.0 -1.0Q44 -20 44 -57Q44 -83 39 -110Q69 -159 141.0 -187.0Q213 -215 278 -215Q412 -215 539.0 -154.0Q666 -93 767.5 11.0Q869 115 929.0 245.5Q989 376 989 515Q989 562 962.0 586.5Q935 611 891 611Q805 611 715.5 565.0Q626 519 581 453Q574 443 571.5 434.5Q569 426 565 415Q558 394 539 394Q523 394 523 415Q523 427 532.0 443.5Q541 460 551 471Q585 507 619.5 534.5Q654 562 705.0 591.5Q756 621 837 662Q982 736 1066.0 828.0Q1150 920 1185.5 1017.5Q1221 1115 1221 1203Q1221 1307 1177.5 1345.0Q1134 1383 1057 1383Q988 1383 913.0 1342.5Q838 1302 767.0 1235.5Q696 1169 638.5 1090.5Q581 1012 547.0 935.0Q513 858 513 797Q513 760 528.5 735.0Q544 710 586 710Q640 710 704.0 752.0Q768 794 826.5 861.5Q885 929 925.5 1006.0Q966 1083 973 1153Q977 1172 985 1172Q995 1172 995 1149Q995 1067 951.5 984.5Q908 902 841.5 833.5Q775 765 704.0 724.0Q633 683 577 683Q515 683 473.0 721.5Q431 760 431 836Q431 905 468.5 983.5Q506 1062 570.0 1137.5Q634 1213 715.5 1274.5Q797 1336 885.5 1373.0Q974 1410 1060 1410Q1202 1410 1278.0 1348.0Q1354 1286 1354 1159Q1354 1087 1298.5 992.0Q1243 897 1133.0 804.0Q1023 711 857 643Q976 666 1057.0 611.0Q1138 556 1138 435Q1138 360 1093.5 270.0Q1049 180 969.0 90.5Q889 1 781.5 -73.5Q674 -148 547.0 -193.0Q420 -238 283 -238Z"/></g></svg>' + (x ? ' — ' + escHtml(x.subjectName + ' · ' + x.gradeName + ' ' + x.sectionCode) : '') + '</b>' +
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
      version: '17.9', source: scanSource, url: location.pathname,
      range: rng ? rng.label : null, arrows: !!findWeekArrows(), schoolPage: isSchoolSelectionPage(),
      att: safeParse(getState('td_v5_att_diag'), null),
      slots: (g || []).map(x => ({ day: x.slot.dayName, p: x.slot.periodOrder, subj: x.slot.subjectName, grade: x.slot.gradeName, sec: x.slot.sectionCode, status: x.slot.status, att: x.slot.attendanceDone })),
      iconVotes: (g || []).slice(0, 3).map(x => iconVotes(x.box)),
      sampleHtml: g && g[0] ? String(g[0].box.outerHTML || '').slice(0, 1800) : ''
    };
    // نحذف المعرّفات والأرقام الطويلة قبل الإرسال
    const text = JSON.stringify(info, null, 1).replace(/[A-Fa-f0-9]{24,}/g, '#').replace(/[A-Za-z0-9+\/]{40,}={0,2}/g, '#').replace(/\d{7,}/g, '#');
    const done = () => showToast('نُسخ التشخيص — الصقه في الرسالة ثم أرسلها');
    const subject = encodeURIComponent('دعم التحضير الذكي 17.9'), mail = encodeURIComponent('اكتب هنا ما حدث:\n\n\nثم الصق التشخيص أسفل هذا السطر:\n');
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
            '<span style="font-family:TdSh,Tajawal,serif;font-weight:700;font-size:23px;line-height:1.6;">التحضير الذكي</span><small style="font-size:10px;opacity:.8;align-self:flex-end;margin-bottom:5px;">17.9</small></div>' +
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
