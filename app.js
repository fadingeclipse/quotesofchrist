let allQuotes = [];
let chronologicalQuotes = [];
let currentQuote = null;
let currentIndex = -1;
let lessonDateMap = new Map();
let selectedDateStr = null;
let calendarViewDate = null;

document.addEventListener("DOMContentLoaded", async () => {
  document.getElementById("year-now").textContent = new Date().getFullYear();

  try {
    const res = await fetch("quotes.json");
    allQuotes = await res.json();
    // Keep chronological copy for Prev/Next navigation; archive newest first
    chronologicalQuotes = [...allQuotes].sort((a, b) => a.start.localeCompare(b.start));
    allQuotes.sort((a, b) => b.start.localeCompare(a.start));

    populateTopicFilter();
    const params = new URLSearchParams(window.location.search);
    const paramWeek = params.get("week");
    const paramDay = params.get("day");
    const linkedQuote = paramWeek
      ? chronologicalQuotes.find((q) => q.id === paramWeek)
      : null;

    buildLessonDateMap(chronologicalQuotes);
    currentQuote = linkedQuote || pickCurrentWeekQuote(allQuotes);
    currentIndex = chronologicalQuotes.findIndex((q) => q.id === currentQuote?.id);

    const paramDate = params.get("date");
    const initialDate =
      (paramDate && lessonDateMap.has(paramDate) ? paramDate : null) ||
      getLocalDateStr();

    calendarViewDate = parseDateParts(initialDate);
    renderFeatured(currentQuote, paramDay ? parseInt(paramDay, 10) : null, paramDate ? initialDate : null);
    updateWeekNavButtons();
    renderArchive(allQuotes);
    bindCalendarControls();
    renderMonthlyCalendar();
  } catch (err) {
    document.getElementById("feat-quote").textContent =
      "Unable to load quotes. Make sure quotes.json is in the same folder.";
    console.error(err);
  }

  document.getElementById("search-input").addEventListener("input", filterArchive);
  document.getElementById("topic-filter").addEventListener("change", filterArchive);
  document.getElementById("prev-week-btn").addEventListener("click", () => stepWeek(-1));
  document.getElementById("next-week-btn").addEventListener("click", () => stepWeek(1));
  document.getElementById("today-btn").addEventListener("click", goToToday);
  document.getElementById("copy-btn").addEventListener("click", copyCurrentQuote);
  document.getElementById("copy-ig-btn").addEventListener("click", copyInstagramCaption);
  document.getElementById("download-btn").addEventListener("click", downloadQuoteCard);
  document.getElementById("download-story-btn").addEventListener("click", downloadStoryCard);
});

function getLocalDateStr() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function pickCurrentWeekQuote(quotes) {
  const today = getLocalDateStr();
  const asc = [...quotes].sort((a, b) => a.start.localeCompare(b.start));
  const match = asc.find((q) => today >= q.start && today <= q.end);
  if (match) return match;
  // Fallback: latest quote whose start date is <= today, or the earliest upcoming entry
  const past = [...asc].reverse().find((q) => q.start <= today);
  return past || asc[0];
}

function renderFeatured(q, preferredDayNumber = null, preferredDateStr = null) {
  if (!q) return;
  currentQuote = q;
  document.getElementById("feat-badge").textContent = `${q.year} · ${q.curriculum}`;
  document.getElementById("feat-dates").textContent = q.weekLabel;
  document.getElementById("feat-block").textContent = `Come, Follow Me / Seminary: ${q.scriptureBlock}`;
  document.getElementById("feat-quote").textContent = `“${q.quote}”`;
  document.getElementById("feat-ref").textContent = `— ${q.reference}`;
  document.getElementById("feat-reflection").textContent = q.reflection;

  const topicRow = document.getElementById("feat-topics");
  topicRow.innerHTML = "";
  (q.topics || []).forEach((t) => {
    const pill = document.createElement("span");
    pill.className = "topic-pill";
    pill.textContent = t;
    topicRow.appendChild(pill);
  });

  document.getElementById("copy-status").textContent = "";
  renderDailyLessons(q, preferredDayNumber, preferredDateStr);
}

function renderDailyLessons(q, preferredDayNumber = null, preferredDateStr = null) {
  const section = document.getElementById("daily-seminary");
  const tabsEl = document.getElementById("day-tabs");
  const lessons = q.dailyLessons || [];

  if (!lessons.length) {
    section.classList.add("hidden");
    return;
  }

  section.classList.remove("hidden");
  tabsEl.innerHTML = "";

  // Deep-link day takes priority; otherwise auto-select today's lesson or default to Day 1
  const todayStr = getLocalDateStr();
  let activeIndex = -1;
  if (preferredDayNumber && preferredDayNumber >= 1) {
    activeIndex = lessons.findIndex((l) => l.dayNumber === preferredDayNumber);
  }
  if (activeIndex === -1 && preferredDateStr) {
    activeIndex = lessons.findIndex((l) => l.date === preferredDateStr);
  }
  if (activeIndex === -1) {
    activeIndex = lessons.findIndex((l) => l.date === todayStr);
  }
  if (activeIndex === -1) activeIndex = 0;

  lessons.forEach((lesson, idx) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "day-tab" + (idx === activeIndex ? " active" : "");
    btn.setAttribute("role", "tab");
    btn.setAttribute("aria-selected", idx === activeIndex ? "true" : "false");
    btn.textContent = lesson.day || `Day ${idx + 1}`;
    btn.addEventListener("click", () => {
      tabsEl.querySelectorAll(".day-tab").forEach((b) => {
        b.classList.remove("active");
        b.setAttribute("aria-selected", "false");
      });
      btn.classList.add("active");
      btn.setAttribute("aria-selected", "true");
      showLessonDetail(lesson);
    });
    tabsEl.appendChild(btn);
  });

  showLessonDetail(lessons[activeIndex]);
}

function showLessonDetail(lesson) {
  document.getElementById("lesson-number").textContent = lesson.lessonNumber || "";
  document.getElementById("lesson-date").textContent = lesson.date || "";
  document.getElementById("lesson-title").textContent = lesson.title || "";
  document.getElementById("lesson-scripture").textContent = lesson.scripture || "";

  const noteEl = document.getElementById("lesson-school-note");
  if (noteEl) {
    if (lesson.schoolNote) {
      noteEl.textContent = lesson.schoolNote;
      noteEl.classList.remove("hidden");
    } else {
      noteEl.textContent = "";
      noteEl.classList.add("hidden");
    }
  }
  document.getElementById("lesson-summary").textContent = lesson.summary || "";

  const list = document.getElementById("lesson-points");
  list.innerHTML = "";
  (lesson.keyPoints || []).forEach((pt) => {
    const li = document.createElement("li");
    li.textContent = pt;
    list.appendChild(li);
  });

  const link = document.getElementById("lesson-slides-link");
  if (lesson.slidesUrl) {
    link.href = lesson.slidesUrl;
    link.classList.remove("hidden");
  } else {
    link.classList.add("hidden");
  }
  if (lesson.date) {
    selectedDateStr = lesson.date;
    renderMonthlyCalendar();
  }
}

function populateTopicFilter() {
  const select = document.getElementById("topic-filter");
  const topics = new Set();
  allQuotes.forEach((q) => (q.topics || []).forEach((t) => topics.add(t)));
  [...topics].sort().forEach((t) => {
    const opt = document.createElement("option");
    opt.value = t;
    opt.textContent = t;
    select.appendChild(opt);
  });
}

function filterArchive() {
  const query = document.getElementById("search-input").value.trim().toLowerCase();
  const topic = document.getElementById("topic-filter").value;

  const filtered = allQuotes.filter((q) => {
    const matchesTopic = !topic || (q.topics || []).includes(topic);
    const haystack = `${q.quote} ${q.reference} ${q.scriptureBlock} ${q.weekLabel} ${(q.topics || []).join(" ")}`.toLowerCase();
    const matchesQuery = !query || haystack.includes(query);
    return matchesTopic && matchesQuery;
  });

  renderArchive(filtered);
}

function renderArchive(quotes) {
  const grid = document.getElementById("archive-grid");
  const noRes = document.getElementById("no-results");
  grid.innerHTML = "";

  if (!quotes.length) {
    noRes.classList.remove("hidden");
    return;
  }
  noRes.classList.add("hidden");

  quotes.forEach((q) => {
    const card = document.createElement("article");
    card.className = "archive-card";
    card.innerHTML = `
      <div class="card-date">${q.weekLabel}</div>
      <div class="card-block">${q.scriptureBlock}</div>
      <p class="card-quote">“${q.quote}”</p>
      <div class="card-ref">— ${q.reference}</div>
    `;
    card.addEventListener("click", () => {
      currentIndex = chronologicalQuotes.findIndex((item) => item.id === q.id);
      renderFeatured(q);
      updateWeekNavButtons();
      document.getElementById("featured").scrollIntoView({ behavior: "smooth" });
    });
    grid.appendChild(card);
  });
}

async function copyCurrentQuote() {
  if (!currentQuote) return;
  const text = `“${currentQuote.quote}” — ${currentQuote.reference} (${currentQuote.scriptureBlock})\nquotesofchrist.com`;
  try {
    await navigator.clipboard.writeText(text);
    document.getElementById("copy-status").textContent = "Quote copied to clipboard.";
  } catch {
    document.getElementById("copy-status").textContent = "Copy failed—please select and copy manually.";
  }
}

function downloadQuoteCard() {
  if (!currentQuote) return;
  const canvas = document.getElementById("card-canvas");
  const ctx = canvas.getContext("2d");
  const W = canvas.width;
  const H = canvas.height;

  ctx.fillStyle = "#f8f6f2";
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = "#2c4a6b";
  ctx.lineWidth = 4;
  ctx.strokeRect(56, 56, W - 112, H - 112);

  ctx.fillStyle = "#2c4a6b";
  ctx.font = "600 28px Inter, Arial, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(currentQuote.scriptureBlock.toUpperCase(), W / 2, 160);

  ctx.fillStyle = "#1f2428";
  ctx.font = "italic 500 48px Lora, Georgia, serif";
  const lines = wrapText(ctx, `“${currentQuote.quote}”`, W - 220);
  const lineHeight = 68;
  const totalHeight = lines.length * lineHeight;
  let startY = H / 2 - totalHeight / 2 + 20;

  lines.forEach((line, i) => {
    ctx.fillText(line, W / 2, startY + i * lineHeight);
  });

  ctx.fillStyle = "#2c4a6b";
  ctx.font = "600 34px Inter, Arial, sans-serif";
  ctx.fillText(`— ${currentQuote.reference}`, W / 2, startY + totalHeight + 50);

  ctx.fillStyle = "#5f6672";
  ctx.font = "500 26px Inter, Arial, sans-serif";
  ctx.fillText("quotesofchrist.com", W / 2, H - 110);

  const link = document.createElement("a");
  link.download = `quotes-of-christ-${currentQuote.id}.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
}

function wrapText(ctx, text, maxWidth) {
  const words = text.split(" ");
  const lines = [];
  let line = "";
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function stepWeek(delta) {
  if (!chronologicalQuotes.length) return;
  if (currentIndex < 0) {
    const fallback = pickCurrentWeekQuote(chronologicalQuotes);
    currentIndex = Math.max(0, chronologicalQuotes.findIndex((q) => q.id === fallback?.id));
  }
  const nextIdx = currentIndex + delta;
  if (nextIdx < 0 || nextIdx >= chronologicalQuotes.length) return;
  currentIndex = nextIdx;
  renderFeatured(chronologicalQuotes[currentIndex]);
  updateWeekNavButtons();
}

function goToToday() {
  if (!chronologicalQuotes.length) return;
  const todayQuote = pickCurrentWeekQuote(chronologicalQuotes);
  currentIndex = chronologicalQuotes.findIndex((q) => q.id === todayQuote?.id);
  renderFeatured(todayQuote);
  updateWeekNavButtons();
  const todayStr = getLocalDateStr();
  const entry = lessonDateMap.get(todayStr);
  if (entry) {
    goToDate(todayStr, false);
  } else {
    calendarViewDate = parseDateParts(todayStr);
    renderMonthlyCalendar();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
}

function updateWeekNavButtons() {
  const prevBtn = document.getElementById("prev-week-btn");
  const nextBtn = document.getElementById("next-week-btn");
  if (!prevBtn || !nextBtn) return;
  prevBtn.disabled = chronologicalQuotes.length <= 1 || currentIndex <= 0;
  nextBtn.disabled =
    chronologicalQuotes.length <= 1 ||
    currentIndex < 0 ||
    currentIndex >= chronologicalQuotes.length - 1;
}

async function copyInstagramCaption() {
  if (!currentQuote) return;
  const tagLine = (currentQuote.topics || [])
    .map((t) => "#" + t.replace(/[^a-zA-Z0-9]/g, ""))
    .join(" ");
  const deepLink = `https://quotesofchrist.com/?week=${encodeURIComponent(currentQuote.id)}`;
  const caption = [
    `“${currentQuote.quote}”`,
    `— ${currentQuote.reference} (${currentQuote.scriptureBlock})`,
    "",
    currentQuote.reflection || "",
    "",
    `Full week & daily Seminary schedule: ${deepLink}`,
    `Follow @bro_harbnger for weekly quotes & study prompts.`,
    "",
    `#QuotesOfChrist #ComeFollowMe #Seminary #NewTestament ${tagLine}`.trim(),
  ].join("\n");

  try {
    await navigator.clipboard.writeText(caption);
    document.getElementById("copy-status").textContent = "Instagram caption copied to clipboard.";
  } catch {
    document.getElementById("copy-status").textContent = "Copy failed—please copy manually.";
  }
}

function downloadStoryCard() {
  if (!currentQuote) return;
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1920;
  const ctx = canvas.getContext("2d");
  const W = canvas.width;
  const H = canvas.height;

  ctx.fillStyle = "#f8f6f2";
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = "#2c4a6b";
  ctx.lineWidth = 6;
  ctx.strokeRect(64, 96, W - 128, H - 192);

  ctx.fillStyle = "#2c4a6b";
  ctx.font = "600 30px Inter, Arial, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(currentQuote.weekLabel.toUpperCase(), W / 2, 240);

  ctx.font = "600 36px Inter, Arial, sans-serif";
  ctx.fillText(currentQuote.scriptureBlock.toUpperCase(), W / 2, 310);

  ctx.fillStyle = "#1f2428";
  ctx.font = "italic 500 58px Lora, Georgia, serif";
  const lines = wrapText(ctx, `“${currentQuote.quote}”`, W - 200);
  const lineHeight = 82;
  const totalHeight = lines.length * lineHeight;
  let startY = H / 2 - totalHeight / 2 - 40;

  lines.forEach((line, i) => {
    ctx.fillText(line, W / 2, startY + i * lineHeight);
  });

  ctx.fillStyle = "#2c4a6b";
  ctx.font = "600 40px Inter, Arial, sans-serif";
  ctx.fillText(`— ${currentQuote.reference}`, W / 2, startY + totalHeight + 70);

  ctx.fillStyle = "#5f6672";
  ctx.font = "500 30px Inter, Arial, sans-serif";
  ctx.fillText("quotesofchrist.com  ·  @bro_harbnger", W / 2, H - 180);

  const link = document.createElement("a");
  link.download = `quotes-of-christ-story-${currentQuote.id}.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
}

function parseDateParts(dateStr) {
  const [y, m, d] = (dateStr || getLocalDateStr()).split("-").map(Number);
  return { year: y || 2027, month: (m || 1) - 1, day: d || 1 };
}

function formatDateStr(year, monthIdx, day) {
  return `${year}-${String(monthIdx + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function buildLessonDateMap(quotes) {
  lessonDateMap = new Map();
  quotes.forEach((week, weekIdx) => {
    (week.dailyLessons || []).forEach((lesson, lessonIdx) => {
      if (lesson.date) {
        lessonDateMap.set(lesson.date, { weekIdx, lessonIdx, lesson });
      }
    });
  });
}

function bindCalendarControls() {
  const prevBtn = document.getElementById("cal-prev-month");
  const nextBtn = document.getElementById("cal-next-month");
  if (prevBtn) {
    prevBtn.addEventListener("click", () => {
      calendarViewDate.month -= 1;
      if (calendarViewDate.month < 0) {
        calendarViewDate.month = 11;
        calendarViewDate.year -= 1;
      }
      renderMonthlyCalendar();
    });
  }
  if (nextBtn) {
    nextBtn.addEventListener("click", () => {
      calendarViewDate.month += 1;
      if (calendarViewDate.month > 11) {
        calendarViewDate.month = 0;
        calendarViewDate.year += 1;
      }
      renderMonthlyCalendar();
    });
  }
}

function renderMonthlyCalendar() {
  const grid = document.getElementById("cal-grid");
  const label = document.getElementById("cal-month-label");
  if (!grid || !label || !calendarViewDate) return;

  const { year, month } = calendarViewDate;
  const firstOfMonth = new Date(year, month, 1);
  const startDow = firstOfMonth.getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const todayStr = getLocalDateStr();

  label.textContent = firstOfMonth.toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });

  grid.innerHTML = "";
  for (let i = 0; i < startDow; i++) {
    const pad = document.createElement("button");
    pad.type = "button";
    pad.className = "cal-day is-outside";
    pad.disabled = true;
    pad.setAttribute("aria-hidden", "true");
    grid.appendChild(pad);
  }

  for (let day = 1; day <= daysInMonth; day++) {
    const dateStr = formatDateStr(year, month, day);
    const entry = lessonDateMap.get(dateStr);
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = String(day);
    btn.className = "cal-day";
    if (entry) btn.classList.add("has-lesson");
    if (entry?.lesson?.schoolNote) btn.classList.add("has-note");
    if (dateStr === todayStr) btn.classList.add("is-today");
    if (dateStr === selectedDateStr) btn.classList.add("is-selected");

    btn.title = entry?.lesson?.schoolNote
      ? `${dateStr}: ${entry.lesson.title} (${entry.lesson.schoolNote})`
      : entry?.lesson?.title
      ? `${dateStr}: ${entry.lesson.title}`
      : dateStr;

    btn.addEventListener("click", () => goToDate(dateStr, true));
    grid.appendChild(btn);
  }
}

function goToDate(dateStr, scrollToSection = true) {
  selectedDateStr = dateStr;
  const parts = parseDateParts(dateStr);
  calendarViewDate = { year: parts.year, month: parts.month, day: parts.day };

  const entry = lessonDateMap.get(dateStr);
  if (entry) {
    currentIndex = entry.weekIdx;
    currentQuote = chronologicalQuotes[currentIndex];
    renderFeatured(currentQuote, entry.lesson.dayNumber || null, dateStr);
    updateWeekNavButtons();
  } else {
    const fallbackWeekIdx = chronologicalQuotes.findIndex(
      (w) => dateStr >= w.start && dateStr <= w.end
    );
    if (fallbackWeekIdx !== -1) {
      currentIndex = fallbackWeekIdx;
      currentQuote = chronologicalQuotes[currentIndex];
      renderFeatured(currentQuote, null, dateStr);
      updateWeekNavButtons();
    }
  }

  renderMonthlyCalendar();
  if (scrollToSection) {
    const target = document.getElementById(entry ? "daily-seminary" : "featured");
    if (target) target.scrollIntoView({ behavior: "smooth" });
  }
}
