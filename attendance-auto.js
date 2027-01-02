(function () {
  'use strict';

  const API_BASE = "https://rollcall.althagafi993.workers.dev";
  const SAVE_BTN_SELECTOR = 'button[type="submit"][name="SendAttend"]';
  const ATTEND_BTN_SELECTOR = 'a.btn-attend-date.analytic-attendance-btn';

  let activeLessons = [];
  let watcherStarted = false;
  const executedIds = new Set();

  function getSettings() {
    return {
      acceptedTerms: GM_getValue("rollcall_accepted_terms", false),
      periodDuration: Number(GM_getValue("rollcall_period_duration", 45)),
      enabled: GM_getValue("rollcall_enabled", true),
      tgEnabled: GM_getValue("rollcall_tg_enabled", false),
      tgChatId: String(GM_getValue("rollcall_tg_chat_id", "")).trim()
    };
  }

  function parseStartTime24(timeText) {
    if (!timeText) return null;
    const match = timeText.match(/(\d{1,2}):(\d{2})\s*([صم])/);
    if (!match) return null;

    let hour = parseInt(match[1], 10);
    const minute = match[2];
    const period = match[3];

    if (period === 'م' && hour < 12) hour += 12;
    if (period === 'ص' && hour === 12) hour = 0;

    return String(hour).padStart(2, '0') + ':' + minute;
  }

  function getNowHHMM() {
    return new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Riyadh",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    }).format(new Date());
  }

  function computeRunAt(startTimeStr, duration) {
    const [h, m] = startTimeStr.split(":").map(Number);
    const end = h * 60 + m + duration;
    const runAt = end - 5;
    const editDeadline = end + 15;
    const fmt = (t) =>
      String(Math.floor((t % 1440) / 60)).padStart(2, "0") + ":" + String(t % 60).padStart(2, "0");
    return { runAt: fmt(runAt), editDeadline: fmt(editDeadline) };
  }

  function extractLessonsFromPage(duration) {
    const attendButtons = document.querySelectorAll(ATTEND_BTN_SELECTOR);
    const lessons = [];

    attendButtons.forEach((btn, idx) => {
      const onclickVal = btn.getAttribute('onclick') || '';
      const idMatch = onclickVal.match(/IdSchedule=(\d+)/);
      const lectureMatch = onclickVal.match(/lectureId=(\d+)/);

      const lessonId = idMatch ? idMatch[1] : 'L' + (idx + 1);
      const lectureNum = lectureMatch ? lectureMatch[1] : (idx + 1);

      const container = btn.closest('.row') || btn.parentElement?.parentElement?.parentElement;
      const timeEl = container?.querySelector('div.fs-sm.text-body.mb-2');
      const startTime = parseStartTime24(timeEl?.textContent || '');

      const titleEl = container?.querySelector('h6, h5, .fw-bold');
      const subject = titleEl ? titleEl.textContent.trim() : 'مادة الحصة ' + lectureNum;

      if (startTime) {
        const win = computeRunAt(startTime, duration);
        lessons.push({
          id: lessonId,
          name: 'الحصة ' + lectureNum,
          subject,
          startTime,
          runAt: win.runAt,
          editDeadline: win.editDeadline,
          status: "pending",
          element: btn
        });
      }
    });

    return lessons;
  }

  function reportStatusToCloud(payload) {
    const s = getSettings();
    const enrichedPayload = {
      ...payload,
      notifyEnabled: Boolean(s.tgEnabled && s.tgChatId),
      telegramChatId: s.tgEnabled ? s.tgChatId : ""
    };

    GM_xmlhttpRequest({
      method: "POST",
      url: API_BASE + "/report-status",
      headers: { "Content-Type": "application/json" },
      data: JSON.stringify(enrichedPayload),
      onload: (res) => console.log("[التحضير الآلي للطلاب] تم إرسال التقرير:", res.responseText),
      onerror: (err) => console.error("[التحضير الآلي للطلاب] فشل إرسال التقرير:", err)
    });
  }

  function syncScheduleToCloud(lessons, duration) {
    if (!lessons.length) return;
    const s = getSettings();
    const payloadLessons = lessons.map(({ element, ...rest }) => rest);

    GM_xmlhttpRequest({
      method: "POST",
      url: API_BASE + "/sync-schedule",
      headers: { "Content-Type": "application/json" },
      data: JSON.stringify({
        periodDuration: duration,
        notifyEnabled: Boolean(s.tgEnabled && s.tgChatId),
        telegramChatId: s.tgEnabled ? s.tgChatId : "",
        lessons: payloadLessons
      }),
      onload: (res) => console.log("[التحضير الآلي للطلاب] تمت مزامنة الجدول:", res.responseText),
      onerror: (err) => console.error("[التحضير الآلي للطلاب] فشل المزامنة:", err)
    });
  }

  function waitForSaveAndClick(lesson, attempts = 0) {
    const saveBtn = document.querySelector(SAVE_BTN_SELECTOR);
    if (saveBtn) {
      saveBtn.click();
      reportStatusToCloud({
        lessonId: lesson.id,
        period: lesson.name,
        subject: lesson.subject,
        status: "success",
        message: "تم فتح نافذة التحضير والضغط على زر حفظ تلقائياً.",
        editDeadline: lesson.editDeadline
      });
      return;
    }

    if (attempts < 20) {
      setTimeout(() => waitForSaveAndClick(lesson, attempts + 1), 500);
    } else {
      reportStatusToCloud({
        lessonId: lesson.id,
        period: lesson.name,
        subject: lesson.subject,
        status: "unverified_save",
        message: "تم فتح نافذة الحضور لكن لم يُعثر على زر الحفظ خلال المهلة.",
        editDeadline: lesson.editDeadline
      });
    }
  }

  function startAttendanceWatcher() {
    if (watcherStarted) return;
    watcherStarted = true;
    setInterval(() => {
      const settings = getSettings();
      if (!settings.acceptedTerms || !settings.enabled || !activeLessons.length) return;
      const nowTime = getNowHHMM();

      activeLessons.forEach((lesson) => {
        if (executedIds.has(lesson.id)) return;
        if (nowTime === lesson.runAt && lesson.element) {
          executedIds.add(lesson.id);
          lesson.element.click();
          waitForSaveAndClick(lesson);
        }
      });
    }, 30000);
  }

  function renderFloatingBadge() {
    const old = document.getElementById("rollcall-floating-badge");
    if (old) old.remove();

    const s = getSettings();
    const badge = document.createElement("button");
    badge.id = "rollcall-floating-badge";
    badge.type = "button";
    const statusText = !s.acceptedTerms
      ? "بانتظار الموافقة والتعهد"
      : !s.enabled
        ? "مُتوقف مؤقتاً"
        : activeLessons.length > 0
          ? "مُفعّل (" + activeLessons.length + " حصص | " + s.periodDuration + " د)"
          : "مُفعّل (" + s.periodDuration + " د - بانتظار الجدول)";

    badge.textContent = "التحضير الآلي: " + statusText;
    Object.assign(badge.style, {
      position: "fixed",
      bottom: "18px",
      left: "18px",
      zIndex: "99999",
      background: !s.acceptedTerms ? "#b45309" : (!s.enabled ? "#475569" : "#0f766e"),
      color: "#fff",
      border: "none",
      borderRadius: "999px",
      padding: "10px 16px",
      fontSize: "13px",
      fontFamily: "Tajawal, Arial, sans-serif",
      fontWeight: "bold",
      boxShadow: "0 4px 14px rgba(0,0,0,0.25)",
      cursor: "pointer",
      direction: "rtl"
    });
    badge.onclick = () => showSetupModal(false);
    document.body.appendChild(badge);
  }

  function showSetupModal(isFirstRun) {
    const existing = document.getElementById("rollcall-modal-overlay");
    if (existing) existing.remove();

    const s = getSettings();
    const overlay = document.createElement("div");
    overlay.id = "rollcall-modal-overlay";
    Object.assign(overlay.style, {
      position: "fixed",
      inset: "0",
      background: "rgba(15, 23, 42, 0.65)",
      zIndex: "100000",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      direction: "rtl",
      fontFamily: "Tajawal, Arial, sans-serif"
    });

    const box = document.createElement("div");
    Object.assign(box.style, {
      background: "#ffffff",
      color: "#0f172a",
      width: "min(92vw, 440px)",
      borderRadius: "16px",
      padding: "22px",
      boxShadow: "0 20px 45px rgba(0,0,0,0.3)",
      lineHeight: "1.7"
    });

    box.innerHTML = `
      <h3 style="margin:0 0 8px;color:#0f766e;font-size:18px;">التحضير الآلي للطلاب</h3>
      <p style="margin:0 0 14px;font-size:13px;color:#475569;">
        ${isFirstRun ? "مرحباً بك! لإتمام التفعيل لأول مرة، يرجى قراءة التعهد وتحديد زمن الحصة المعتمد في مدرستك." : "إعدادات أداة التحضير الآلي للطلاب:"}
      </p>

      <label style="display:block;font-size:13px;font-weight:bold;margin-bottom:6px;">
        زمن الحصة (بالدقائق):
      </label>
      <input id="rc-duration-input" type="number" min="15" max="90" value="${s.periodDuration}"
        style="width:100%;padding:8px 12px;border:1px solid #cbd5e1;border-radius:8px;font-size:14px;margin-bottom:14px;box-sizing:border-box;" />

      <label style="display:flex;align-items:center;gap:8px;font-size:13px;margin-bottom:12px;cursor:pointer;">
        <input id="rc-enabled-check" type="checkbox" ${s.enabled ? "checked" : ""} />
        <span>تفعيل الرصد التلقائي في آخر 5 دقائق من الحصة</span>
      </label>

      <div style="background:#f0fdfa;border:1px solid #99f6e4;border-radius:10px;padding:10px 12px;margin-bottom:12px;">
        <label style="display:flex;align-items:center;gap:8px;font-size:13px;font-weight:bold;color:#0f766e;cursor:pointer;">
          <input id="rc-tg-enabled-check" type="checkbox" ${s.tgEnabled ? "checked" : ""} />
          <span>تفعيل إشعارات تليجرام الفورية (اختياري)</span>
        </label>
        <div id="rc-tg-fields" style="display:${s.tgEnabled ? "block" : "none"};margin-top:10px;border-top:1px dashed #5eead4;padding-top:10px;">
          <div style="font-size:12px;color:#0f172a;margin-bottom:10px;line-height:1.8;">
            <strong style="color:#0f766e;display:block;margin-bottom:4px;">خطوات تفعيل الإشعارات (لمرة واحدة فقط):</strong>
            <ol style="margin:0;padding-right:18px;font-size:12px;color:#334155;">
              <li style="margin-bottom:4px;">
                افتح بوت الإشعارات
                <a href="https://t.me/RollCall993bot" target="_blank" rel="noopener noreferrer"
                  style="color:#0f766e;font-weight:bold;text-decoration:underline;direction:ltr;display:inline-block;">
                  @RollCall993bot
                </a>
                في تليجرام واضغط على زر <b>بدء (Start)</b>.
              </li>
              <li style="margin-bottom:4px;">
                افتح البوت
                <a href="https://t.me/userinfobot" target="_blank" rel="noopener noreferrer"
                  style="color:#0f766e;font-weight:bold;text-decoration:underline;direction:ltr;display:inline-block;">
                  @userinfobot
                </a>
                وأرسل له أي رسالة، ثم انسخ الرقم الذي يظهر بجانب <b>Id</b>.
              </li>
              <li>الصق الرقم في الحقل التالي ثم اضغط «حفظ واعتماد الإعدادات».</li>
            </ol>
          </div>
          <label style="display:block;font-size:12px;font-weight:bold;color:#334155;margin-bottom:4px;">
            معرّف تليجرام الخاص بك (Chat ID):
          </label>
          <input id="rc-tg-chat-id" type="text" placeholder="مثال: 123456789" value="${s.tgChatId}"
            style="width:100%;padding:7px 10px;border:1px solid #cbd5e1;border-radius:8px;font-size:13px;box-sizing:border-box;direction:ltr;text-align:left;" />
        </div>
      </div>

      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:10px 12px;font-size:12px;color:#334155;margin-bottom:14px;">
        <label style="display:flex;align-items:flex-start;gap:8px;cursor:pointer;">
          <input id="rc-terms-check" type="checkbox" ${s.acceptedTerms ? "checked" : ""} style="margin-top:4px;" />
          <span>أتعهد وأوافق على أن هذه الأداة مساعدة لتسهيل التحضير فقط، وتبقى مسؤولية مراجعة وتعديل غياب الطلاب مسؤوليتي الشخصية الكاملة.</span>
        </label>
      </div>

      <div style="display:flex;gap:8px;justify-content:flex-end;">
        ${!isFirstRun ? '<button id="rc-close-btn" type="button" style="padding:8px 14px;border:1px solid #cbd5e1;background:#fff;border-radius:8px;cursor:pointer;">إغلاق</button>' : ''}
        <button id="rc-save-btn" type="button" style="padding:8px 16px;border:none;background:#0f766e;color:#fff;border-radius:8px;font-weight:bold;cursor:pointer;">
          حفظ واعتماد الإعدادات
        </button>
      </div>
    `;

    overlay.appendChild(box);
    document.body.appendChild(overlay);

    const tgCheck = box.querySelector("#rc-tg-enabled-check");
    const tgFields = box.querySelector("#rc-tg-fields");
    tgCheck.onchange = () => {
      tgFields.style.display = tgCheck.checked ? "block" : "none";
    };

    const closeBtn = box.querySelector("#rc-close-btn");
    if (closeBtn) closeBtn.onclick = () => overlay.remove();

    box.querySelector("#rc-save-btn").onclick = () => {
      const dur = parseInt(box.querySelector("#rc-duration-input").value, 10);
      const accepted = box.querySelector("#rc-terms-check").checked;
      const enabled = box.querySelector("#rc-enabled-check").checked;
      const tgEnabled = box.querySelector("#rc-tg-enabled-check").checked;
      const tgChatId = box.querySelector("#rc-tg-chat-id").value.trim();

      if (!accepted) {
        alert("يرجى الموافقة على التعهد أولاً لتفعيل الأداة.");
        return;
      }
      if (isNaN(dur) || dur < 15 || dur > 90) {
        alert("يرجى إدخال زمن حصة صحيح بين 15 و 90 دقيقة.");
        return;
      }
      if (tgEnabled && !/^-?\d+$/.test(tgChatId)) {
        alert("يرجى إدخال معرّف تليجرام صحيح (أرقام فقط)، أو إلغاء تفعيل خيار الإشعارات.");
        return;
      }

      GM_setValue("rollcall_accepted_terms", true);
      GM_setValue("rollcall_period_duration", dur);
      GM_setValue("rollcall_enabled", enabled);
      GM_setValue("rollcall_tg_enabled", tgEnabled);
      GM_setValue("rollcall_tg_chat_id", tgEnabled ? tgChatId : "");

      overlay.remove();
      initializeRollCall();
    };
  }

  function initializeRollCall() {
    const s = getSettings();
    activeLessons = extractLessonsFromPage(s.periodDuration);
    renderFloatingBadge();

    if (!s.acceptedTerms) {
      showSetupModal(true);
      return;
    }

    if (s.enabled && activeLessons.length > 0) {
      syncScheduleToCloud(activeLessons, s.periodDuration);
      startAttendanceWatcher();
    }
  }

  if (window.self !== window.top) return;
  function startSafe() {
    if (!document.body) {
      setTimeout(startSafe, 500);
      return;
    }
    initializeRollCall();
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => setTimeout(startSafe, 1000));
  } else {
    setTimeout(startSafe, 1000);
  }
})();
