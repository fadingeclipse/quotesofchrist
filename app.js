let allQuotes = [];
let currentQuote = null;

document.addEventListener("DOMContentLoaded", async () => {
  document.getElementById("year-now").textContent = new Date().getFullYear();

  try {
    const res = await fetch("quotes.json");
    allQuotes = await res.json();
    // Sort newest first for archive
    allQuotes.sort((a, b) => b.start.localeCompare(a.start));

    populateTopicFilter();
    currentQuote = pickCurrentWeekQuote(allQuotes);
    renderFeatured(currentQuote);
    renderArchive(allQuotes);
  } catch (err) {
    document.getElementById("feat-quote").textContent =
      "Unable to load quotes. Make sure quotes.json is in the same folder.";
    console.error(err);
  }

  document.getElementById("search-input").addEventListener("input", filterArchive);
  document.getElementById("topic-filter").addEventListener("change", filterArchive);
  document.getElementById("copy-btn").addEventListener("click", copyCurrentQuote);
  document.getElementById("download-btn").addEventListener("click", downloadQuoteCard);
});

function pickCurrentWeekQuote(quotes) {
  const today = new Date().toISOString().slice(0, 10);
  const match = quotes.find((q) => today >= q.start && today <= q.end);
  if (match) return match;
  // Fallback: latest quote whose start date is <= today, or the very first entry
  const past = quotes.find((q) => q.start <= today);
  return past || quotes[0];
}

function renderFeatured(q) {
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
      renderFeatured(q);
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

  // Background
  ctx.fillStyle = "#f8f6f2";
  ctx.fillRect(0, 0, W, H);

  // Inner border frame
  ctx.strokeStyle = "#2c4a6b";
  ctx.lineWidth = 4;
  ctx.strokeRect(56, 56, W - 112, H - 112);

  // Header label
  ctx.fillStyle = "#2c4a6b";
  ctx.font = "600 28px Inter, Arial, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(currentQuote.scriptureBlock.toUpperCase(), W / 2, 160);

  // Wrapped Quote
  ctx.fillStyle = "#1f2428";
  ctx.font = "italic 500 48px Lora, Georgia, serif";
  const lines = wrapText(ctx, `“${currentQuote.quote}”`, W - 220);
  const lineHeight = 68;
  const totalHeight = lines.length * lineHeight;
  let startY = H / 2 - totalHeight / 2 + 20;

  lines.forEach((line, i) => {
    ctx.fillText(line, W / 2, startY + i * lineHeight);
  });

  // Reference
  ctx.fillStyle = "#2c4a6b";
  ctx.font = "600 34px Inter, Arial, sans-serif";
  ctx.fillText(`— ${currentQuote.reference}`, W / 2, startY + totalHeight + 50);

  // Footer URL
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
