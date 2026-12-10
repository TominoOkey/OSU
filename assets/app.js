const SUBJECTS = [
  {
    id: "ana",
    label: "Anatomie",
    icon: "🦴",
    tint: "#8270c9",
    description: "Základní anatomie, soustavy těla a odborné názvosloví.",
  },
  {
    id: "ppo",
    label: "První pomoc",
    icon: "🩹",
    tint: "#d17a68",
    description: "Postupy první pomoci od resuscitace po úrazy.",
  },
  {
    id: "sml",
    label: "Management a legislativa",
    icon: "🏅",
    tint: "#b28b4d",
    description: "Sportovní management, právo, finance a organizace.",
  },
  {
    id: "htk",
    label: "Historie tělesné kultury",
    icon: "🏛️",
    tint: "#5c8caa",
    description: "Vývoj tělesné kultury, sportu a olympijského hnutí.",
  },
  {
    id: "hry",
    label: "Volejbal a basketbal",
    icon: "🏐",
    tint: "#bd6e9a",
    description: "Pravidla her a signály rozhodčích.",
  },
  {
    id: "str",
    label: "Sportovní trénink",
    icon: "🏋️",
    tint: "#d17a68",
    description: "Základy sportovního tréninku, přípravy a periodizace.",
  },
];
const LETTERS = ["A", "B", "C", "D", "E", "F"];
const $ = (selector) => document.querySelector(selector);
const params = new URLSearchParams(location.search);
const subjectId = params.get("subject")?.toLowerCase();
const storeKey = (id, version = 2) => `studovna-progress-v${version}-${id}`;
let subjectData,
  progress,
  quizQuestions = [],
  quizIndex = 0,
  quizState = null;
let cardQuestions = [],
  cardIndex = 0,
  cardRevealed = false,
  cardOrder = [];
let exam = null,
  examTimerId = null,
  examRemaining = 0,
  listLimit = 60;
const $topicFilter = $("#contentFilter");

function safeGet(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function safeSet(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {}
}
function escapeHtml(value = "") {
  return String(value).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
}
function blankProgress() {
  return {
    meta: { attempts: 0, correct: 0, streak: 0, bestStreak: 0 },
    questions: {},
  };
}
function getQuestionProgress(id) {
  return (progress.questions[id] ||= {
    attempts: 0,
    correct: 0,
    incorrect: 0,
    mastered: false,
    starred: false,
    lastOutcome: null,
  });
}
function saveProgress() {
  safeSet(storeKey(subjectId), JSON.stringify(progress));
  updateStats();
}
function normalizeText(text) {
  return String(text || "")
    .trim()
    .toLocaleLowerCase("cs")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ");
}
function isOpen(q) {
  return q.type === "open" || !q.options?.length;
}
function isMulti(q) {
  return !isOpen(q) && (q.type === "multi" || (q.correct || []).length > 1);
}
function hasChoices(q) {
  return (
    Array.isArray(q.options) &&
    q.options.length > 1 &&
    Array.isArray(q.correct) &&
    q.correct.length > 0
  );
}
function answerText(q) {
  return (
    q.answer ||
    (Array.isArray(q.correct)
      ? q.correct
          .map((i) => q.options?.[i])
          .filter(Boolean)
          .join("\n")
      : "")
  );
}
function topicName(key) {
  return subjectData.topics?.[key] || key || "Bez tématu";
}
function shuffle(items) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
function getSelectedTopics() {
  return [...document.querySelectorAll("[data-topic]:checked")].map(
    (el) => el.value,
  );
}
function setTopicSummary() {
  const selected = getSelectedTopics(),
    total = Object.keys(subjectData.topics || {}).length;
  $("#topicSummary").textContent =
    selected.length === 0 || selected.length === total
      ? "Všechny okruhy"
      : selected.length === 1
        ? topicName(selected[0])
        : `Vybráno ${selected.length} okruhů`;
}
function makeTopicPicker() {
  const counts = {};
  subjectData.questions.forEach(
    (q) => (counts[q.topic] = (counts[q.topic] || 0) + 1),
  );
  $("#topicOptions").innerHTML = Object.entries(subjectData.topics || {})
    .map(
      ([key, label]) =>
        `<label class="topic-option"><input type="checkbox" data-topic value="${escapeHtml(key)}"><span>${escapeHtml(label)}</span><small>${counts[key] || 0}</small></label>`,
    )
    .join("");
  document.querySelectorAll("[data-topic]").forEach((input) =>
    input.addEventListener("change", () => {
      setTopicSummary();
      refreshAll();
    }),
  );
}
function filterQuestions({
  topics = getSelectedTopics(),
  type = $topicFilter.value,
} = {}) {
  let questions = subjectData.questions.filter((q) => {
    if (topics.length && !topics.includes(q.topic)) return false;
    const p = progress.questions[q.id] || {};
    if (type === "unseen" && p.attempts) return false;
    if (type === "wrong" && p.lastOutcome !== false) return false;
    if (type === "starred" && !p.starred) return false;
    if (type === "multi" && !isMulti(q)) return false;
    if (type === "open" && !isOpen(q)) return false;
    if (type === "notes" && !q.note) return false;
    return true;
  });
  if ($("#questionOrder")?.value === "random") questions = shuffle(questions);
  else questions = [...questions].sort((a, b) => a.id - b.id);
  return questions;
}
function updateStats() {
  if (!subjectData || !progress) return;
  const meta = progress.meta,
    records = Object.values(progress.questions);
  const mastered = records.filter((p) => p.mastered).length;
  const missed = records.filter((p) => p.incorrect > 0).length;
  const starred = records.filter((p) => p.starred).length;
  $("#masteredStat").textContent = mastered;
  $("#masteredFoot").textContent = `z ${subjectData.questions.length} otázek`;
  $("#accuracyStat").textContent =
    `${meta.attempts ? Math.round((meta.correct / meta.attempts) * 100) : 0} %`;
  $("#attemptsFoot").textContent = `${meta.attempts} pokusů celkem`;
  $("#streakStat").textContent = meta.streak;
  $("#bestStreakFoot").textContent = `nejlepší ${meta.bestStreak}`;
  $("#wrongStat").textContent = missed;
  $("#bookmarkStat").textContent = starred;
  $("#progressBar").style.width =
    `${(mastered / subjectData.questions.length) * 100}%`;
}
function loadProgress() {
  try {
    const current = JSON.parse(safeGet(storeKey(subjectId)) || "null");
    if (current?.meta && current?.questions) return current;
    // Migrate the first Studovna version's per-question attempt records.
    const old = JSON.parse(
      safeGet(`studovna-progress-v1-${subjectId}`) || "null",
    );
    if (old && typeof old === "object") {
      const migrated = blankProgress();
      for (const [id, p] of Object.entries(old))
        if (/^\d+$/.test(id) && p && typeof p === "object")
          migrated.questions[id] = {
            attempts: p.attempts || 0,
            correct: p.correct || 0,
            incorrect: p.incorrect || 0,
            mastered: !!p.mastered,
            starred: !!p.starred,
            lastOutcome: p.attempts
              ? p.incorrect > p.correct
                ? false
                : true
              : null,
          };
      return migrated;
    }
  } catch {}
  return blankProgress();
}
function recordAnswer(q, correct) {
  const p = getQuestionProgress(q.id),
    meta = progress.meta;
  p.attempts++;
  meta.attempts++;
  if (correct) {
    p.correct++;
    p.mastered = true;
    p.lastOutcome = true;
    meta.correct++;
    meta.streak++;
    meta.bestStreak = Math.max(meta.bestStreak, meta.streak);
  } else {
    p.incorrect++;
    p.mastered = false;
    p.lastOutcome = false;
    meta.streak = 0;
  }
  saveProgress();
}
function toggleStar(q) {
  const p = getQuestionProgress(q.id);
  p.starred = !p.starred;
  saveProgress();
}
function setupStudy() {
  $("#homeLink").hidden = false;
  $("#studyView").hidden = false;
  $("#courseIcon").textContent = subjectData.icon;
  $("#courseTitle").textContent = subjectData.title;
  $("#courseEyebrow").textContent = "Studijní materiál";
  $("#courseDescription").textContent =
    `${subjectData.questions.length} otázek · ${Object.keys(subjectData.topics || {}).length} tematických okruhů`;
  $("#listTopicFilter").innerHTML =
    `<option value="">Všechny okruhy</option>${Object.entries(
      subjectData.topics || {},
    )
      .map(
        ([key, label]) =>
          `<option value="${escapeHtml(key)}">${escapeHtml(label)}</option>`,
      )
      .join("")}`;
  progress = loadProgress();
  makeTopicPicker();
  updateStats();
  refreshAll();
  renderQuiz();
  renderCards();
  renderList();
}
function refreshAll() {
  const wasQuiz = !$("#quizPanel").hidden;
  quizQuestions = filterQuestions();
  quizIndex = 0;
  quizState = null;
  cardQuestions = filterQuestions();
  cardIndex = 0;
  cardRevealed = false;
  cardOrder = [];
  if (wasQuiz) renderQuiz();
  if (!$("#cardsPanel").hidden) renderCards();
  if (!$("#listPanel").hidden) renderList();
}
function setMode(mode) {
  document
    .querySelectorAll(".mode-tab")
    .forEach((tab) =>
      tab.classList.toggle("is-active", tab.dataset.mode === mode),
    );
  ["quiz", "cards", "exam", "list"].forEach((name) => {
    $(`#${name}Panel`).hidden = name !== mode;
  });
  if (mode === "quiz") renderQuiz();
  if (mode === "cards") renderCards();
  if (mode === "list") renderList();
}
function optionOrder(q) {
  const order = q.options.map((_, i) => i);
  return $("#shuffleOptions").checked ? shuffle(order) : order;
}
function bookmarkButton(q, placement = "") {
  const p = progress.questions[q.id] || {};
  return `<button class="star-button ${p.starred ? "is-starred" : ""} ${placement}" type="button" data-star="${q.id}" aria-label="${p.starred ? "Odebrat ze záložek" : "Přidat do záložek"}" title="Záložka">${p.starred ? "★" : "☆"}</button>`;
}
function wireStars(root = document) {
  root.querySelectorAll("[data-star]").forEach((button) =>
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      const q = subjectData.questions.find(
        (item) => String(item.id) === button.dataset.star,
      );
      if (q) toggleStar(q);
      if ($topicFilter.value === "starred") refreshAll();
      else if (!$("#quizPanel").hidden) renderQuiz();
      else if (!$("#cardsPanel").hidden) renderCards();
      if (!$("#listPanel").hidden) renderList();
    }),
  );
}
function quizStartQuestion() {
  quizState = quizQuestions[quizIndex]
    ? {
        q: quizQuestions[quizIndex],
        order: optionOrder(quizQuestions[quizIndex]),
        selected: [],
        checked: false,
        input: "",
      }
    : null;
}
function renderQuiz() {
  if (!quizQuestions.length) {
    $("#quizCard").innerHTML =
      `<div class="empty-state"><strong>Žádné otázky tomuto filtru neodpovídají.</strong><span>Uprav okruhy nebo typ úlohy v liště výše.</span><button class="button button-secondary" id="clearFilters">Vymazat filtry</button></div>`;
    $("#clearFilters").onclick = () => {
      document
        .querySelectorAll("[data-topic]")
        .forEach((x) => (x.checked = false));
      $topicFilter.value = "all";
      refreshAll();
    };
    return;
  }
  if (!quizState) quizStartQuestion();
  const { q, order, selected, checked } = quizState,
    correct = new Set(q.correct || []),
    p = progress.questions[q.id] || {};
  $("#quizPosition").textContent =
    `Otázka ${quizIndex + 1} / ${quizQuestions.length} · #${q.id}`;
  const badges = `<span class="topic-chip">${escapeHtml(topicName(q.topic))}</span>${isMulti(q) ? `<span class="type-chip">Více správných · ${correct.size}</span>` : ""}${isOpen(q) ? '<span class="type-chip">Otevřená</span>' : ""}${p.attempts ? `<span class="type-chip">${p.attempts}× procvičeno</span>` : ""}${p.lastOutcome === false ? '<span class="type-chip type-wrong">K zopakování</span>' : p.mastered ? '<span class="type-chip type-right">Zvládnuto</span>' : ""}`;
  let body;
  if (isOpen(q)) {
    body = `<div class="open-answer-box"><input id="openAnswer" type="text" autocomplete="off" placeholder="Napiš odpověď…" value="${escapeHtml(quizState.input)}" ${checked ? "disabled" : ""}><button class="button button-primary" id="checkOpen" ${checked ? "disabled" : ""}>Zkontrolovat</button>${!checked ? '<button class="text-button" id="revealOpen">Nevím — ukázat odpověď</button>' : ""}</div>`;
  } else {
    body = `<div class="answer-options">${order
      .map((idx, display) => {
        const chosen = selected.includes(idx),
          isTrue = correct.has(idx);
        let cls = chosen && !checked ? "is-selected" : "";
        if (checked && isTrue) cls = "is-correct";
        else if (checked && chosen) cls = "is-wrong";
        return `<button class="answer-option ${cls}" data-answer="${idx}" ${checked ? "disabled" : ""}><span class="option-key">${LETTERS[display]}</span><span>${escapeHtml(q.options[idx])}</span></button>`;
      })
      .join(
        "",
      )}</div>${isMulti(q) && !checked ? `<button class="button button-primary confirm-multi" id="checkMulti" ${selected.length ? "" : "disabled"}>Potvrdit výběr (${selected.length})</button>` : ""}`;
  }
  const correctText = isOpen(q)
    ? answerText(q)
    : [...correct]
        .map((i) => `${LETTERS[order.indexOf(i)]}. ${q.options[i]}`)
        .join(" · ");
  const feedback = checked
    ? `<div class="quiz-result ${quizState.correct ? "good" : "bad"}"><strong>${quizState.correct ? "✓ Správně" : "✕ K procvičení"}</strong>${quizState.correct ? "" : `<p>Správná odpověď: ${escapeHtml(correctText)}</p>`}${q.note ? `<p>${escapeHtml(q.note)}</p>` : ""}</div>`
    : "";
  const prev = quizIndex
    ? `<button class="button button-secondary" id="quizPrev">← Předchozí</button>`
    : "";
  $("#quizCard").innerHTML =
    `<div class="question-card-inner"><div class="question-progress"><div class="badge-row"><span class="question-id">#${q.id}</span>${badges}</div>${bookmarkButton(q)}</div><h2>${escapeHtml(q.q)}</h2>${body}${feedback}<div class="question-actions"><div class="action-left">${prev}<button class="button button-secondary" id="quizJump">Skočit na #</button></div><div class="action-right">${!checked ? `<button class="text-button" id="quizSkip">Přeskočit</button>` : ""}<button class="button button-primary" id="quizNext" ${checked ? "" : "disabled"}>${checked ? "Další otázka →" : "Nejprve odpověz"}</button></div></div></div>`;
  wireStars($("#quizCard"));
  $("#quizCard")
    .querySelectorAll("[data-answer]")
    .forEach((button) =>
      button.addEventListener("click", () => {
        const value = Number(button.dataset.answer);
        if (isMulti(q)) {
          quizState.selected = selected.includes(value)
            ? selected.filter((x) => x !== value)
            : [...selected, value];
          renderQuiz();
        } else {
          quizState.selected = [value];
          quizCheck();
        }
      }),
    );
  $("#checkMulti")?.addEventListener("click", quizCheck);
  $("#openAnswer")?.addEventListener(
    "input",
    (event) => (quizState.input = event.target.value),
  );
  $("#openAnswer")?.addEventListener("keydown", (event) => {
    if (event.key === "Enter") quizCheck();
  });
  $("#checkOpen")?.addEventListener("click", quizCheck);
  $("#revealOpen")?.addEventListener("click", () => {
    quizState.input = "";
    quizState.correct = false;
    quizState.checked = true;
    recordAnswer(q, false);
    renderQuiz();
  });
  $("#quizNext").addEventListener("click", () => {
    if (quizState.checked) {
      quizIndex = (quizIndex + 1) % quizQuestions.length;
      quizState = null;
      renderQuiz();
    }
  });
  $("#quizSkip")?.addEventListener("click", () => {
    quizIndex = (quizIndex + 1) % quizQuestions.length;
    quizState = null;
    renderQuiz();
  });
  $("#quizPrev")?.addEventListener("click", () => {
    quizIndex--;
    quizState = null;
    renderQuiz();
  });
  $("#quizJump").addEventListener("click", () => {
    const raw = prompt(
      `Zadej číslo otázky v materiálu nebo pořadí ve filtru (1–${quizQuestions.length}):`,
    );
    if (!raw) return;
    const num = Number.parseInt(raw, 10),
      found = quizQuestions.findIndex((item) => item.id === num);
    if (found >= 0) quizIndex = found;
    else if (num >= 1 && num <= quizQuestions.length) quizIndex = num - 1;
    else return alert("Otázka není v aktuálním výběru.");
    quizState = null;
    renderQuiz();
  });
}
function quizCheck() {
  if (!quizState || quizState.checked) return;
  const q = quizState.q;
  let correct;
  if (isOpen(q))
    correct = normalizeText(quizState.input) === normalizeText(answerText(q));
  else {
    const selected = [...quizState.selected].sort(),
      expected = [...(q.correct || [])].sort();
    correct =
      selected.length === expected.length &&
      selected.every((x, i) => x === expected[i]);
  }
  quizState.correct = correct;
  quizState.checked = true;
  recordAnswer(q, correct);
  renderQuiz();
}
function buildCardPool() {
  cardQuestions = filterQuestions();
  cardIndex = Math.min(cardIndex, Math.max(cardQuestions.length - 1, 0));
  cardRevealed = false;
  cardOrder =
    cardQuestions[cardIndex] && !isOpen(cardQuestions[cardIndex])
      ? optionOrder(cardQuestions[cardIndex])
      : [];
  renderCards();
}
function renderCards() {
  if (!cardQuestions.length) {
    $("#flashcard").innerHTML =
      '<div class="empty-state"><strong>Žádné kartičky pro tento výběr.</strong></div>';
    $("#cardRate").hidden = true;
    return;
  }
  const q = cardQuestions[cardIndex],
    p = progress.questions[q.id] || {};
  if (!cardOrder.length && !isOpen(q)) cardOrder = optionOrder(q);
  $("#cardCounter").textContent =
    `Karta ${cardIndex + 1} / ${cardQuestions.length} · #${q.id}`;
  const frontOptions =
    !isOpen(q) && $("#showCardOptions").checked
      ? `<div class="flashcard-options">${cardOrder.map((idx, i) => `<div><span class="option-key">${LETTERS[i]}</span>${escapeHtml(q.options[idx])}</div>`).join("")}</div>`
      : "";
  const back = isOpen(q)
    ? `<div class="flashcard-answer">${escapeHtml(answerText(q) || "Odpověď není uvedena.")}</div>`
    : $("#showCardOptions").checked
      ? `<p class="flashcard-answer">Správná odpověď: ${q.correct.map((idx) => `${LETTERS[cardOrder.indexOf(idx)]}. ${escapeHtml(q.options[idx])}`).join(" · ")}</p>`
      : `<div class="flashcard-options answer-reveal">${cardOrder.map((idx, i) => `<div class="${q.correct.includes(idx) ? "correct-option" : ""}"><span class="option-key">${LETTERS[i]}</span>${escapeHtml(q.options[idx])}${q.correct.includes(idx) ? " ✓" : ""}</div>`).join("")}</div>`;
  const note = q.note ? `<p class="card-note">${escapeHtml(q.note)}</p>` : "";
  $("#flashcard").innerHTML =
    `<article class="flashcard ${cardRevealed ? "is-flipped" : ""}" id="flashcardFace" tabindex="0" role="button" aria-expanded="${cardRevealed}"><div class="flashcard-top"><span class="topic-chip">${escapeHtml(topicName(q.topic))}</span>${bookmarkButton(q)}</div><span class="flashcard-hint">${cardRevealed ? "Odpověď" : $("#showCardOptions").checked ? "Zkus odpovědět" : "Odpověz si v duchu"}</span><h2>${escapeHtml(q.q)}</h2>${frontOptions}${cardRevealed ? back + note : ""}<span class="flip-hint">${cardRevealed ? "Klikni pro návrat k otázce" : "Klikni nebo stiskni mezerník pro otočení"}</span></article>`;
  $("#cardRate").hidden = !cardRevealed;
  wireStars($("#flashcard"));
  const flip = () => {
    cardRevealed = !cardRevealed;
    renderCards();
  };
  $("#flashcardFace").addEventListener("click", (event) => {
    if (!event.target.closest("[data-star]")) flip();
  });
  $("#flashcardFace").addEventListener("keydown", (event) => {
    if (["Enter", " "].includes(event.key)) {
      event.preventDefault();
      flip();
    }
  });
}
function moveCard(delta) {
  if (!cardQuestions.length) return;
  cardIndex = (cardIndex + delta + cardQuestions.length) % cardQuestions.length;
  cardRevealed = false;
  cardOrder = [];
  renderCards();
}
function rateCard(rating) {
  const q = cardQuestions[cardIndex];
  if (!q) return;
  if (rating === "again") recordAnswer(q, false);
  else if (rating === "good") recordAnswer(q, true);
  else {
    const p = getQuestionProgress(q.id);
    p.attempts++;
    progress.meta.attempts++;
    progress.meta.streak = 0;
    saveProgress();
  }
  moveCard(1);
}
function renderList() {
  if (!subjectData) return;
  const query = normalizeText($("#searchInput").value),
    localTopic = $("#listTopicFilter").value,
    onlyStarred = $("#onlyStarred").checked;
  let rows = filterQuestions().filter(
    (q) =>
      (!localTopic || q.topic === localTopic) &&
      (!onlyStarred || progress.questions[q.id]?.starred) &&
      (!query ||
        normalizeText(
          `${q.q} ${answerText(q)} ${(q.options || []).join(" ")}`,
        ).includes(query)),
  );
  const total = rows.length;
  rows = rows.slice(0, listLimit);
  $("#listSummary").textContent =
    `${total} ${total === 1 ? "otázka" : total < 5 ? "otázky" : "otázek"}`;
  $("#questionList").classList.toggle(
    "answers-hidden",
    $("#hideAnswers").checked,
  );
  $("#questionList").innerHTML =
    rows
      .map((q) => {
        const p = progress.questions[q.id] || {},
          answer = isOpen(q)
            ? answerText(q)
            : (q.correct || [])
                .map((i) => q.options?.[i])
                .filter(Boolean)
                .join(" · ");
        const options = !isOpen(q)
          ? `<div class="list-options">${q.options.map((option, i) => `<div class="list-option ${(q.correct || []).includes(i) ? "correct-option" : ""}"><b>${LETTERS[i]}.</b> ${escapeHtml(option)}${(q.correct || []).includes(i) ? '<span class="correct-mark">✓</span>' : ""}</div>`).join("")}</div>`
          : `<p><strong>Odpověď:</strong> ${escapeHtml(answer)}</p>`;
        return `<article class="list-item"><div class="list-item-head"><div><div class="list-item-meta"><span class="question-id">#${q.id}</span><span class="topic-chip">${escapeHtml(topicName(q.topic))}</span>${p.attempts ? `<span class="type-chip">${p.attempts}× · ${p.incorrect} chyb</span>` : ""}</div><h3>${escapeHtml(q.q)}</h3></div>${bookmarkButton(q)}</div><div class="list-answer">${options}${q.note ? `<p class="card-note">${escapeHtml(q.note)}</p>` : ""}</div></article>`;
      })
      .join("") ||
    '<div class="empty-state"><strong>Nenašli jsme žádné otázky.</strong><span>Zkus změnit filtr nebo hledaný výraz.</span></div>';
  $("#showMore").hidden = total <= listLimit;
  wireStars($("#questionList"));
}
function startExam() {
  let questions = filterQuestions({ type: "all" });
  const source = $("#examSource").value;
  if (source === "weak")
    questions.sort(
      (a, b) =>
        (progress.questions[b.id]?.incorrect || 0) -
          (progress.questions[a.id]?.incorrect || 0) ||
        (progress.questions[a.id]?.attempts || 0) -
          (progress.questions[b.id]?.attempts || 0),
    );
  else if (source === "sequential") questions.sort((a, b) => a.id - b.id);
  else questions = shuffle(questions);
  const count =
    $("#examCount").value === "all"
      ? questions.length
      : Math.min(Number($("#examCount").value), questions.length);
  questions = questions.slice(0, count);
  if (!questions.length) return;
  exam = { questions, answers: {}, index: 0, submitted: false };
  $("#examSetup").hidden = true;
  $("#examResults").hidden = true;
  $("#examRunning").hidden = false;
  const minutes = Number($("#examTimer").value);
  examRemaining = minutes * 60;
  if (examTimerId) clearInterval(examTimerId);
  if (minutes) {
    updateExamClock();
    examTimerId = setInterval(() => {
      examRemaining--;
      updateExamClock();
      if (examRemaining <= 0) submitExam();
    }, 1000);
  } else $("#examClock").textContent = "Bez časového limitu";
  renderExamQuestion();
}
function updateExamClock() {
  $("#examClock").textContent =
    `${Math.floor(examRemaining / 60)}:${String(examRemaining % 60).padStart(2, "0")}`;
}
function examCorrect(q, answer) {
  if (isOpen(q))
    return normalizeText(answer || "") === normalizeText(answerText(q));
  const selected = [...(answer || [])].sort(),
    correct = [...(q.correct || [])].sort();
  return (
    selected.length === correct.length &&
    selected.every((x, i) => x === correct[i])
  );
}
function renderExamQuestion() {
  if (!exam) return;
  const q = exam.questions[exam.index],
    answer = exam.answers[q.id];
  $("#examProgressLabel").textContent =
    `Otázka ${exam.index + 1} / ${exam.questions.length} · #${q.id}`;
  const order = (q._examOrder ||= !isOpen(q) ? optionOrder(q) : []);
  const body = isOpen(q)
    ? `<input class="exam-open" id="examOpen" placeholder="Napiš odpověď…" value="${escapeHtml(answer || "")}">`
    : `<div class="answer-options">${order.map((idx, i) => `<button class="answer-option ${(answer || []).includes(idx) ? "is-selected" : ""}" data-exam-answer="${idx}"><span class="option-key">${LETTERS[i]}</span><span>${escapeHtml(q.options[idx])}</span></button>`).join("")}</div>`;
  $("#examQuestion").innerHTML =
    `<div class="exam-question-card"><div class="question-progress"><span class="topic-chip">${escapeHtml(topicName(q.topic))}</span><span>${isMulti(q) ? "Více správných odpovědí" : isOpen(q) ? "Otevřená odpověď" : "Vyber odpověď"}</span></div><h2>${escapeHtml(q.q)}</h2>${body}</div>`;
  $("#examQuestion")
    .querySelectorAll("[data-exam-answer]")
    .forEach((button) =>
      button.addEventListener("click", () => {
        const idx = Number(button.dataset.examAnswer),
          selected = answer || [];
        exam.answers[q.id] = isMulti(q)
          ? selected.includes(idx)
            ? selected.filter((x) => x !== idx)
            : [...selected, idx]
          : [idx];
        renderExamQuestion();
        renderExamNav();
      }),
    );
  $("#examOpen")?.addEventListener("input", (event) => {
    exam.answers[q.id] = event.target.value;
    renderExamNav();
  });
  $("#examPrev").disabled = exam.index === 0;
  $("#examNext").disabled = exam.index === exam.questions.length - 1;
  renderExamNav();
}
function renderExamNav() {
  $("#examNav").innerHTML = exam.questions
    .map(
      (q, i) =>
        `<button class="exam-nav-button ${i === exam.index ? "current" : ""} ${exam.answers[q.id] !== undefined && exam.answers[q.id] !== "" && exam.answers[q.id]?.length !== 0 ? "answered" : ""}" type="button" data-exam-index="${i}" aria-label="Otázka ${i + 1}">${i + 1}</button>`,
    )
    .join("");
  $("#examNav")
    .querySelectorAll("[data-exam-index]")
    .forEach((button) =>
      button.addEventListener("click", () => {
        exam.index = Number(button.dataset.examIndex);
        renderExamQuestion();
      }),
    );
}
function submitExam() {
  if (!exam || exam.submitted) return;
  exam.submitted = true;
  if (examTimerId) clearInterval(examTimerId);
  const results = exam.questions.map((q) => {
    const answer = exam.answers[q.id],
      correct = examCorrect(q, answer);
    recordAnswer(q, correct);
    return { q, answer, correct };
  });
  const correctCount = results.filter((x) => x.correct).length,
    percentage = Math.round((correctCount / results.length) * 100);
  const misses = results.filter((x) => !x.correct);
  $("#examRunning").hidden = true;
  $("#examResults").hidden = false;
  $("#examResults").innerHTML =
    `<div class="exam-result-summary"><span class="eyebrow">Výsledek testu</span><strong>${correctCount} / ${results.length}</strong><h2>${percentage} % úspěšnost</h2><p>${misses.length ? `${misses.length} otázek k procvičení. Chyby jsme přidali do tvé historie.` : "Skvěle, bez chyby!"}</p><div class="exam-result-actions"><button class="button button-primary" id="retryMisses" ${misses.length ? "" : "disabled"}>Procvičit chyby</button><button class="button button-secondary" id="newExam">Nový test</button></div></div><div class="exam-review"><h3>Rozbor odpovědí</h3>${results.map(({ q, answer, correct }) => `<article class="review-item ${correct ? "review-correct" : "review-wrong"}"><span>${correct ? "✓" : "×"}</span><div><strong>#${q.id} · ${escapeHtml(q.q)}</strong><p>${correct ? "Správná odpověď" : `Správně: ${escapeHtml(isOpen(q) ? answerText(q) : (q.correct || []).map((i) => q.options[i]).join(" · "))}`}</p></div></article>`).join("")}</div>`;
  $("#retryMisses").addEventListener("click", () => {
    $topicFilter.value = "wrong";
    refreshAll();
    setMode("quiz");
  });
  $("#newExam").addEventListener("click", () => {
    exam = null;
    $("#examResults").hidden = true;
    $("#examSetup").hidden = false;
  });
}
function renderProgressDialog() {
  const topics = Object.entries(subjectData.topics || {})
    .map(([key, label]) => {
      const qs = subjectData.questions.filter((q) => q.topic === key),
        attempts = qs.reduce(
          (sum, q) => sum + (progress.questions[q.id]?.attempts || 0),
          0,
        ),
        correct = qs.reduce(
          (sum, q) => sum + (progress.questions[q.id]?.correct || 0),
          0,
        );
      return `<div class="topic-stat-row"><span>${escapeHtml(label)}</span><div class="topic-stat-track"><span style="width:${attempts ? Math.round((correct / attempts) * 100) : 0}%"></span></div><small>${attempts ? Math.round((correct / attempts) * 100) : "—"}% · ${attempts} pokusů</small></div>`;
    })
    .join("");
  const weak = subjectData.questions
    .map((q) => ({ q, p: progress.questions[q.id] || {} }))
    .filter(({ p }) => p.incorrect)
    .sort(
      (a, b) => b.p.incorrect - a.p.incorrect || b.p.attempts - a.p.attempts,
    )
    .slice(0, 8);
  $("#topicBreakdown").innerHTML =
    `<h3>Úspěšnost podle okruhů</h3>${topics}<h3 class="weak-heading">Nejčastější chyby</h3>${weak.length ? weak.map(({ q, p }) => `<div class="weak-row"><span class="weak-count">${p.incorrect}×</span><div><strong>#${q.id} · ${escapeHtml(q.q)}</strong><small>${p.attempts} pokusů · úspěšnost ${Math.round((p.correct / p.attempts) * 100)} %</small></div><button class="star-button ${p.starred ? "is-starred" : ""}" data-weak-star="${q.id}" type="button">${p.starred ? "★" : "☆"}</button></div>`).join("") : '<p class="subtle">Zatím nemáš zaznamenané chyby. Až se objeví, ukážeme je tady.</p>'}`;
  $("#topicBreakdown")
    .querySelectorAll("[data-weak-star]")
    .forEach((button) =>
      button.addEventListener("click", () => {
        const q = subjectData.questions.find(
          (x) => x.id === Number(button.dataset.weakStar),
        );
        toggleStar(q);
        renderProgressDialog();
        if ($topicFilter.value === "starred") refreshAll();
      }),
    );
}
function exportProgress() {
  const blob = new Blob(
    [
      JSON.stringify(
        {
          schema: "studovna-progress",
          version: 2,
          subject: subjectId,
          exportedAt: new Date().toISOString(),
          progress,
        },
        null,
        2,
      ),
    ],
    { type: "application/json" },
  );
  const url = URL.createObjectURL(blob),
    link = document.createElement("a");
  link.href = url;
  link.download = `studovna-${subjectId}-postup.json`;
  link.click();
  URL.revokeObjectURL(url);
}
async function importProgress(file) {
  try {
    const parsed = JSON.parse(await file.text());
    if (
      parsed.schema !== "studovna-progress" ||
      parsed.subject !== subjectId ||
      !parsed.progress?.meta ||
      !parsed.progress?.questions
    )
      throw new Error("Soubor neobsahuje postup pro tento předmět.");
    if (!confirm("Importovat a sloučit tento postup s aktuálním?")) return;
    progress.meta.attempts += parsed.progress.meta.attempts || 0;
    progress.meta.correct += parsed.progress.meta.correct || 0;
    progress.meta.bestStreak = Math.max(
      progress.meta.bestStreak,
      parsed.progress.meta.bestStreak || 0,
    );
    for (const [id, incoming] of Object.entries(parsed.progress.questions)) {
      const target = getQuestionProgress(id);
      target.attempts += incoming.attempts || 0;
      target.correct += incoming.correct || 0;
      target.incorrect += incoming.incorrect || 0;
      target.starred ||= !!incoming.starred;
      target.mastered = target.mastered || !!incoming.mastered;
      if (incoming.lastOutcome !== null && incoming.lastOutcome !== undefined)
        target.lastOutcome = incoming.lastOutcome;
    }
    saveProgress();
    refreshAll();
    renderProgressDialog();
    alert("Postup byl importován.");
  } catch (error) {
    alert(`Import se nepodařil: ${error.message}`);
  }
}
function renderHome(loaded) {
  $("#homeView").hidden = false;
  $("#subjectCount").textContent = `${loaded.length} předmětů`;
  $("#subjectGrid").innerHTML = loaded
    .map((s) => {
      let mastered = 0;
      try {
        const saved = JSON.parse(safeGet(storeKey(s.id)) || "null");
        mastered = Object.values(saved?.questions || {}).filter(
          (p) => p.mastered,
        ).length;
      } catch {}
      const percent = Math.round((mastered / s.count) * 100);
      return `<a class="subject-card" href="index.html?subject=${s.id}" style="--card-accent:${s.tint}"><div class="subject-card-top"><span class="subject-icon">${s.icon}</span><span class="subject-arrow">↗</span></div><h3>${escapeHtml(s.label)}</h3><p>${escapeHtml(s.description)}</p><div class="subject-meta"><span>${s.count} otázek</span><span class="meta-dot"></span><span>${s.topics} okruhů</span></div>${mastered ? `<div class="mini-progress"><span style="width:${percent}%"></span></div>` : ""}</a>`;
    })
    .join("");
}
function setupEvents() {
  document
    .querySelectorAll(".mode-tab")
    .forEach((button) =>
      button.addEventListener("click", () => setMode(button.dataset.mode)),
    );
  $("#themeToggle").addEventListener("click", () => {
    const dark = document.documentElement.dataset.theme !== "dark";
    if (dark) document.documentElement.dataset.theme = "dark";
    else delete document.documentElement.dataset.theme;
    safeSet("studovna-theme-v1", dark ? "dark" : "light");
  });
  $("#topicPicker").addEventListener("toggle", () => setTopicSummary());
  $topicFilter.addEventListener("change", refreshAll);
  $("#questionOrder").addEventListener("change", refreshAll);
  $("#shuffleOptions").addEventListener("change", () => {
    if (!$("#quizPanel").hidden) {
      quizState = null;
      renderQuiz();
    }
    if (!$("#cardsPanel").hidden) {
      cardOrder = [];
      renderCards();
    }
  });
  $("#quizRestart").addEventListener("click", () => {
    refreshAll();
  });
  $("#showCardOptions").addEventListener("change", renderCards);
  $("#cardsPrevious").addEventListener("click", () => moveCard(-1));
  $("#cardsNext").addEventListener("click", () => moveCard(1));
  $("#rateAgain").addEventListener("click", () => rateCard("again"));
  $("#rateHard").addEventListener("click", () => rateCard("hard"));
  $("#rateGood").addEventListener("click", () => rateCard("good"));
  $("#searchInput").addEventListener("input", () => {
    listLimit = 60;
    renderList();
  });
  $("#listTopicFilter").addEventListener("change", renderList);
  $("#hideAnswers").addEventListener("change", renderList);
  $("#onlyStarred").addEventListener("change", renderList);
  $("#showMore").addEventListener("click", () => {
    listLimit += 60;
    renderList();
  });
  $("#printQuestions").addEventListener("click", downloadQuestionSheet);
  $("#openProgress").addEventListener("click", () => {
    renderProgressDialog();
    $("#progressDialog").showModal();
  });
  $("#closeProgress").addEventListener("click", () =>
    $("#progressDialog").close(),
  );
  $("#exportProgress").addEventListener("click", exportProgress);
  $("#importProgress").addEventListener("change", (event) => {
    if (event.target.files?.[0]) importProgress(event.target.files[0]);
    event.target.value = "";
  });
  $("#resetProgress").addEventListener("click", () => {
    if (
      !confirm(
        "Opravdu chceš vynulovat postup, úspěšnost, sérii i záložky pro tento předmět?",
      )
    )
      return;
    progress = blankProgress();
    saveProgress();
    refreshAll();
    renderProgressDialog();
  });
  $("#startExam").addEventListener("click", startExam);
  $("#examPrev").addEventListener("click", () => {
    if (exam.index > 0) {
      exam.index--;
      renderExamQuestion();
    }
  });
  $("#examNext").addEventListener("click", () => {
    if (exam.index < exam.questions.length - 1) {
      exam.index++;
      renderExamQuestion();
    }
  });
  $("#submitExam").addEventListener("click", () => {
    const unanswered = exam.questions.filter(
      (q) =>
        exam.answers[q.id] === undefined ||
        exam.answers[q.id] === "" ||
        exam.answers[q.id]?.length === 0,
    ).length;
    if (
      unanswered &&
      !confirm(`Zbývá ${unanswered} nezodpovězených otázek. Odevzdat test?`)
    )
      return;
    submitExam();
  });
  $("#cancelExam").addEventListener("click", () => {
    if (!confirm("Opravdu zrušit rozdělaný test?")) return;
    if (examTimerId) clearInterval(examTimerId);
    exam = null;
    $("#examRunning").hidden = true;
    $("#examSetup").hidden = false;
  });
  document.addEventListener("keydown", (event) => {
    if (
      event.target.matches("input,textarea,select") ||
      $("#progressDialog").open
    )
      return;
    if (event.code === "Space" && !$("#cardsPanel").hidden) {
      event.preventDefault();
      cardRevealed = !cardRevealed;
      renderCards();
    }
    if (
      !$("#cardsPanel").hidden &&
      ["ArrowLeft", "ArrowRight"].includes(event.key)
    ) {
      event.preventDefault();
      moveCard(event.key === "ArrowLeft" ? -1 : 1);
    }
    if (!$("#quizPanel").hidden && quizState && event.key === "ArrowLeft") {
      event.preventDefault();
      if (quizIndex > 0) {
        quizIndex--;
        quizState = null;
        renderQuiz();
      }
      return;
    }
    if (!$("#quizPanel").hidden && quizState && event.key === "ArrowRight") {
      event.preventDefault();
      quizIndex = (quizIndex + 1) % quizQuestions.length;
      quizState = null;
      renderQuiz();
      return;
    }
    if (!$("#quizPanel").hidden && quizState && event.key === "Enter") {
      event.preventDefault();
      if (quizState.checked) {
        quizIndex = (quizIndex + 1) % quizQuestions.length;
        quizState = null;
        renderQuiz();
      } else if (isOpen(quizState.q)) quizCheck();
      return;
    }
    if (!$("#quizPanel").hidden && quizState && !quizState.checked) {
      const idx = Number(event.key) - 1;
      if (idx >= 0 && idx < quizState.q.options?.length)
        $("#quizCard").querySelector(`[data-answer="${idx}"]`)?.click();
      if (event.key.toLowerCase() === "b") toggleStar(quizState.q);
    }
  });
}

function downloadQuestionSheet() {
  const rows = filterQuestions()
    .map((q) => {
      const options = !isOpen(q)
        ? `<ol type="A">${q.options.map((option, i) => `<li>${escapeHtml(option)}${(q.correct || []).includes(i) ? " <strong>(správně)</strong>" : ""}</li>`).join("")}</ol>`
        : `<p><strong>Odpověď:</strong> ${escapeHtml(answerText(q))}</p>`;
      return `<article><small>#${q.id} · ${escapeHtml(topicName(q.topic))}</small><h2>${escapeHtml(q.q)}</h2>${options}</article>`;
    })
    .join("");
  const page = `<!doctype html><html lang="cs"><meta charset="utf-8"><title>${escapeHtml(subjectData.title)} — přehled</title><style>body{font:15px/1.5 Arial,sans-serif;max-width:850px;margin:40px auto;color:#222}h1{font-size:28px}article{break-inside:avoid;border-bottom:1px solid #ddd;padding:12px 0}article h2{font-size:17px;margin:5px 0}small{color:#6558c8}ol{padding-left:30px}li{padding:2px 0}strong{color:#6558c8}@media print{body{margin:12mm}}</style><h1>${escapeHtml(subjectData.title)} — otázky a odpovědi</h1>${rows}</html>`;
  const url = URL.createObjectURL(
    new Blob([page], { type: "text/html;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = `studovna-${subjectId}-prehled.html`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

setupEvents();
if (safeGet("studovna-theme-v1") === "dark")
  document.documentElement.dataset.theme = "dark";
if (subjectId && SUBJECTS.some((s) => s.id === subjectId)) {
  fetch(`data/${subjectId}.json`)
    .then((response) => {
      if (!response.ok) throw new Error("data");
      return response.json();
    })
    .then((data) => {
      subjectData = { ...data, ...SUBJECTS.find((s) => s.id === subjectId) };
      document.title = `${subjectData.title} — Studovna`;
      setupStudy();
    })
    .catch(() => {
      $("#loadError").hidden = false;
    });
} else {
  Promise.all(
    SUBJECTS.map(async (subject) => {
      const data = await fetch(`data/${subject.id}.json`).then((response) => {
        if (!response.ok) throw new Error("data");
        return response.json();
      });
      return {
        ...subject,
        count: data.questions.length,
        topics: Object.keys(data.topics || {}).length,
      };
    }),
  )
    .then(renderHome)
    .catch(() => {
      $("#homeView").hidden = true;
      $("#loadError").hidden = false;
    });
}
