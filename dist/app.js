
import {
  cards, cardBySymbol, createProgress, today, firstCards, makeReview, newCards,
  markLearned, recordRecall, skillLevel, recordGame, exportProgress, parseProgress,
} from "./learning.js";
import {
  practiceModes, makeQuestion, practiceAvailability, startQuestion, answerQuestion, finishQuestion,
} from "./practice.js";

const app = document.querySelector("#app");
const notice = document.querySelector("#notice");
const storageKey = "zhuyin-weekend-progress-v1";
const ratings = { independent: "自己答對", hint: "提示後答對", model: "需要示範" };
let progress = createProgress();
let storageError = false;
try {
  const saved = JSON.parse(localStorage.getItem(storageKey));
  if (saved?.entries && Array.isArray(saved.sessions)) progress = saved;
} catch {
  storageError = true;
}

let screen = "home";
// 一題練習的畫面狀態：{ kind, state, cueVisible, audioError, retry }
let practice = null;
let filter = "all";
let progressCard = null;
let summary = null;
let exportFallback = false;
let sound;
let noticeTimer;

function inform(message, persistent = false) {
  clearTimeout(noticeTimer);
  notice.textContent = message;
  notice.hidden = false;
  if (!persistent) noticeTimer = setTimeout(() => { notice.hidden = true; }, 4500);
}

function save() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(progress));
  } catch {
    storageError = true;
    inform("這個瀏覽器目前無法儲存。這次的練習暫時只保留在畫面上。", true);
  }
}

function open(screenName) {
  screen = screenName;
  if (sound) sound.pause();
  render();
  window.scrollTo({ top: 0, behavior: "instant" });
  app.querySelector("h1")?.focus({ preventScroll: true });
}

function focusButton(action, value) {
  const buttons = app.querySelectorAll("[data-action='" + action + "']");
  const target = [...buttons].find(button => value === undefined || button.dataset.value === value);
  target?.focus({ preventScroll: true });
}

function escapeHtml(text) {
  return text.replace(/[&<>"]/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[char]);
}

async function exportRecords() {
  try {
    await navigator.clipboard.writeText(exportProgress(progress));
    exportFallback = false;
    inform("已複製學習紀錄。到新的網址打開「家長進度」貼上就可以匯入。");
  } catch {
    exportFallback = true;
    render();
    const text = app.querySelector("#export-text");
    text?.focus();
    text?.select();
  }
}

function importRecords() {
  const text = app.querySelector("#import-text")?.value ?? "";
  if (!text.trim()) {
    inform("請先貼上要匯入的紀錄。");
    return;
  }
  let imported;
  try {
    imported = parseProgress(text);
  } catch (error) {
    inform(error.message);
    return;
  }
  const touched = Object.keys(imported.entries).length;
  if (!window.confirm(`要匯入 ${touched} 個注音、${imported.sessions.length} 次週末練習的紀錄嗎？這台裝置目前的紀錄會被取代。`)) return;
  progress = imported;
  save();
  practice = null;
  progressCard = null;
  exportFallback = false;
  render();
  inform("匯入完成。");
}

function icon(name) {
  return `<span class="icon icon-${name}" aria-hidden="true"></span>`;
}

function button(action, label, kind = "outline", value = "", disabled = false) {
  return `<button type="button" class="button button-${kind}" data-action="${action}" data-value="${value}" ${disabled ? "disabled" : ""}>${label}</button>`;
}

function listenButton(symbol, label = "聽發音") {
  return button("listen", icon("sound") + label, "soft", symbol);
}

function cardHint(card) {
  return `<div class="cue">
    <p class="cue-word">${card.word}</p><p class="reading">${card.reading}</p>
    ${card.tip ? `<p class="panel-copy">${card.tip}</p>` : ""}
  </div>`;
}

function homeView() {
  const upcoming = progress.draft?.learnQueue?.length
    ? progress.draft.learnQueue
    : newCards(progress, 4);
  const recent = progress.lastSession?.learned?.length ? progress.lastSession.learned : ["ㄈ", "ㄊ"];
  const preview = [...new Set([...upcoming, ...recent])];
  const chips = preview.map(symbol => `<button class="symbol-chip ${upcoming.includes(symbol) ? "" : "old"}" type="button"
    data-action="listen" data-value="${symbol}" aria-label="聽 ${symbol} 的發音">${symbol}</button>`).join("");
  return `<div class="home">
    <section class="hero" aria-labelledby="home-title">
      <div class="hero-content">
        <p class="hero-meta">親子共學 · 約 5～10 分鐘</p>
        <h1 id="home-title" tabindex="-1"><span>週末來玩</span><span>注音吧！</span></h1>
        <p class="hero-description">先玩幾張舊字卡，再認識新朋友。</p>
        ${button("weekend", icon("play") + (progress.draft ? "繼續週末練習" : "開始週末練習"), "primary button-large")}
      </div>
      <div class="hero-art" aria-hidden="true"><img src="./assets/fox.webp" alt="" width="1152" height="633" fetchpriority="high"></div>
    </section>
    <div class="home-tiles">
      <button class="home-tile" type="button" data-action="play">
        <span class="tile-icon" aria-hidden="true">${icon("sound")}</span>
        <span class="tile-copy"><strong>玩一題</strong><span>聽一聽，找出對的注音。</span></span>
      </button>
      <button class="home-tile sun" type="button" data-action="choose">
        <span class="tile-icon" aria-hidden="true">${icon("grid")}</span>
        <span class="tile-copy"><strong>選玩法</strong><span>聽音、看圖或比一比。</span></span>
      </button>
      <button class="home-tile mint" type="button" data-action="progress">
        <span class="tile-icon" aria-hidden="true">${icon("book")}</span>
        <span class="tile-copy"><strong>家長進度</strong><span>看看哪些會自己念，哪些要再練。</span></span>
      </button>
    </div>
    <section class="symbol-strip" aria-labelledby="symbol-strip-title">
      <div><h2 id="symbol-strip-title">這週的注音</h2><p>點字卡聽發音</p></div>
      <div class="symbols">${chips}</div>
    </section>
  </div>`;
}

function activityHeader(title, stage, backLabel = "回首頁") {
  return `<div class="activity-head">
    <div>${stage ? `<p class="stage">${stage}</p>` : ""}<h1 tabindex="-1">${title}</h1></div>
    ${button("home", backLabel)}
  </div>`;
}

function stepBar(current, total) {
  return `<progress class="steps" max="${total}" value="${current}" aria-label="本階段第 ${current} 張，共 ${total} 張"></progress>`;
}

function reviewView() {
  const draft = progress.draft;
  const current = draft.reviews.length;
  const card = cardBySymbol[draft.reviewQueue[current]];
  return `<section class="activity">
    ${activityHeader("你還記得嗎？", "週末練習 · 複習 " + (current + 1) + " / " + draft.reviewQueue.length, "稍後繼續")}
    ${stepBar(current + 1, draft.reviewQueue.length)}
    <div class="panel exercise-panel">
      <p class="question-text">這是哪一個注音？</p>
      <div class="big-symbol">${card.symbol}</div>
      ${draft.hintVisible ? cardHint(card) + listenButton(card.symbol, "聽示範") : button("hint", "給一點提示", "soft")}
    </div>
    <section class="panel" aria-label="家長記錄">
      <h2>家長記錄</h2>
      <div class="grades">${
        button("grade", ratings.independent, "mint", "independent", draft.hintVisible)
        + button("grade", ratings.hint, "soft", "hint")
        + button("grade", ratings.model, "outline", "model")
      }</div>
    </section>
  </section>`;
}

function readyView() {
  const draft = progress.draft;
  const available = newCards(progress, 4).length;
  const independent = draft.reviews.filter(result => result.outcome === "independent").length;
  const recommended = Math.min(available, draft.reviews.length - independent >= 2 ? 2 : 4);
  const count = draft.count ?? recommended;
  const buttons = [1, 2, 3, 4].filter(n => n <= available).map(n =>
    `<button type="button" class="button button-outline choice" data-action="count" data-value="${n}" aria-pressed="${n === count}">${n} 個</button>`
  ).join("");
  return `<section class="activity">
    ${activityHeader("舊字卡複習完了", "週末練習", "稍後繼續")}
    <div class="panel">
      <p class="question-text">自己念出了 ${independent} / ${draft.reviews.length} 個注音</p>
      ${available ? `<h2>今天想認識幾個新注音？</h2>
        <p class="panel-copy">建議 ${recommended} 個。也可以先休息，下次再學新音。</p>
        <div class="choices" aria-label="今天學幾個新注音">${buttons}</div>
        <div class="actions">${button("learn", "開始學新注音", "primary")}${button("finish", "今天只複習")}</div>`
       : button("finish", "完成今日練習", "primary")}
    </div>
  </section>`;
}

function learnView() {
  const draft = progress.draft;
  const current = draft.learned.length;
  const card = cardBySymbol[draft.learnQueue[current]];
  return `<section class="activity">
    ${activityHeader("認識新注音", "週末練習 · 新字卡 " + (current + 1) + " / " + draft.learnQueue.length, "稍後繼續")}
    ${stepBar(current + 1, draft.learnQueue.length)}
    <div class="panel exercise-panel">
      <div class="big-symbol">${card.symbol}</div>
      ${cardHint(card)}
      ${listenButton(card.symbol)}
    </div>
    <div class="actions">${button("learned", "這張練完了", "primary button-large")}${button("finish", "今天先到這裡")}</div>
  </section>`;
}

function summaryView() {
  const rows = Object.entries(ratings).map(([value, label]) => {
    const symbols = summary.reviews.filter(item => item.outcome === value).map(item => item.symbol);
    return `<div class="summary-line"><span>${label}</span><strong>${symbols.join("　") || "—"}</strong></div>`;
  });
  return `<section class="activity">
    ${activityHeader("今天練完了！", "週末練習")}
    <div class="panel">
      <p class="question-text">謝謝你開口練習，下次再一起玩。</p>
      <div class="summary-lines">
        ${rows.join("")}
        <div class="summary-line"><span>新練過的音</span><strong>${summary.learned.join("　") || "—"}</strong></div>
      </div>
      <div class="actions">${button("progress", "查看家長進度", "primary")}</div>
    </div>
  </section>`;
}

function lockedReason(kind, availability) {
  const needs = availability.needs.join("、");
  if (kind === "contrast" && availability.pair) {
    return `週末學會 ${needs} 以後，就能比一比 ${availability.pair.join("／")}。`;
  }
  if (kind === "picture" && needs) return `週末學會 ${needs} 以後就能玩。`;
  return "週末再多學幾個注音就能玩。";
}

function chooseView() {
  const tiles = Object.entries(practiceModes).map(([kind, mode]) => {
    const availability = practiceAvailability(progress, kind);
    if (availability.ready) {
      return `<button class="mode-tile" type="button" data-action="mode" data-value="${kind}">
        <strong>${mode.title}</strong><span>${mode.description}</span></button>`;
    }
    return `<div class="mode-tile locked">
      <strong>${mode.title}</strong><span>${mode.description}</span>
      <span class="locked-note">${lockedReason(kind, availability)}</span></div>`;
  }).join("");
  return `<section class="activity">
    ${activityHeader("選一個玩法", "玩一題")}
    <div class="mode-list">${tiles}</div>
    <p class="panel-copy">每次玩一題就可以離開。只有「聽聲音找卡」會記在家長進度的遊戲次數，週末口頭認讀另外記錄。</p>
  </section>`;
}

function questionPrompt(question) {
  const { prompt } = question;
  if (question.kind === "picture") {
    return `<figure class="picture-card">
        <img src="./${prompt.image}" alt="${prompt.imageAlt}" width="240" height="240">
      </figure>
      <p class="parent-line">請家長念：<strong>${prompt.word}的「${prompt.focus}」</strong></p>
      <p class="question-text">${prompt.ask}</p>`;
  }
  return `<p class="question-text">${prompt.label}</p>
    ${button("listen-question", icon("sound") + (question.kind === "contrast" ? "聽聲音" : "播放題目"), "game-speaker")}`;
}

function questionCue(question) {
  const { prompt } = question;
  if (question.kind === "picture") {
    return `<div class="cue">${button("listen", icon("sound") + prompt.cue, "soft", question.target)}</div>`;
  }
  return `<div class="cue"><p class="${question.kind === "listen" ? "cue-word" : "panel-copy"}">${prompt.cue}</p></div>`;
}

function questionResult(question) {
  const card = cardBySymbol[question.target];
  const word = question.kind === "picture" ? `${question.prompt.word}的${question.prompt.focus}` : card.word;
  const compare = question.kind === "contrast"
    ? `<div class="actions compare" aria-label="比一比兩個音">${question.prompt.pair.map(symbol => listenButton(symbol, "聽 " + symbol)).join("")}</div>`
    : "";
  return `<div class="cue"><p class="cue-word">${word}</p><p class="reading">${card.reading}</p></div>${compare}`;
}

function questionView() {
  const { kind, state, cueVisible, audioError } = practice;
  const question = state.question;
  const done = state.outcome !== null;
  const caption = done
    ? (state.outcome === "shown" ? "答案是 " + question.target : "找到了！就是 " + question.target)
    : state.misses.length ? (kind === "picture" ? "再想一想，或一起找找看。" : "再聽一次，或一起找找看。") : "";
  const options = question.choices.map(symbol => {
    const missed = state.misses.includes(symbol);
    return `<button type="button" class="button game-option ${done && symbol === question.target ? "correct" : ""} ${missed ? "missed" : ""}"
      data-action="guess" data-value="${symbol}" ${done || missed ? "disabled" : ""}>${symbol}</button>`;
  }).join("");
  const helpers = !done && state.misses.length
    ? `${cueVisible ? questionCue(question) : ""}
      <div class="actions">${cueVisible ? "" : button("cue", "一起找找看", "soft")}${button("show-answer", "看看答案")}</div>`
    : "";
  return `<section class="activity">
    ${activityHeader(practiceModes[kind].title, "玩一題")}
    <div class="panel exercise-panel">
      ${questionPrompt(question)}
      ${audioError ? `<div class="audio-error" role="alert">
        <p>聲音沒有播出來，可以請大人念一次。</p>
        <div class="actions">${button("retry-audio", "再試一次", "soft")}${button("swap-question", "換一題")}</div>
      </div>` : ""}
      <div class="game-options" style="--option-count: ${question.choices.length}">${options}</div>
      <p class="game-message" role="status">${caption}</p>
      ${helpers}
      ${done ? questionResult(question) + `<div class="actions">${button("next-question", "再玩一題", "primary")}${button("choose", "換玩法")}${button("home", "完成")}</div>`
        : `<div class="actions skip-row">${button("skip", "跳過這題", "outline")}</div>`}
    </div>
  </section>`;
}

function progressView() {
  const levels = cards.map(card => skillLevel(progress.entries[card.symbol]));
  const practiced = levels.filter(level => level !== "未練習").length;
  const independent = levels.filter(level => level === "能自己念" || level === "已熟練").length;
  const strong = levels.filter(level => level === "已熟練").length;
  const visible = cards.filter((card, i) => {
    if (filter === "practiced") return levels[i] !== "未練習";
    if (filter === "review") return ["已練習", "提示後答對", "需要示範"].includes(levels[i]);
    return true;
  });
  const items = visible.map(card => {
    const level = skillLevel(progress.entries[card.symbol]);
    return `<button class="progress-card ${level === "未練習" ? "" : "practiced"}" type="button" data-action="progress-card" data-value="${card.symbol}" aria-expanded="${progressCard === card.symbol}">
      <b>${card.symbol}</b><small>${level}</small></button>`;
  }).join("");
  const history = progress.sessions.slice(-5).reverse().map(session => {
    const independentCount = session.reviews.filter(result => result.outcome === "independent").length;
    return `<li>${session.date} · 自己答對 ${independentCount} / ${session.reviews.length} · 新練 ${session.learned.join("、") || "無"}</li>`;
  }).join("");
  const detail = cardBySymbol[progressCard];
  return `<section class="progress-page">
    <div class="section-title">
      <div class="activity-head"><h1 tabindex="-1">家長進度</h1>${button("home", "回首頁")}</div>
      <p class="panel-copy">週末口頭認讀會計入熟練度。要在不同天自己答對，才會標記為「已熟練」。</p>
    </div>
    <div class="stat-grid" aria-label="練習統計">
      <div class="stat"><strong>${practiced} / 37</strong><span>已接觸</span></div>
      <div class="stat"><strong>${independent}</strong><span>能自己念</span></div>
      <div class="stat"><strong>${strong}</strong><span>已熟練</span></div>
    </div>
    <section class="panel">
      <h2>37 個注音</h2>
      <div class="choices" aria-label="篩選注音">${
        Object.entries({ all: "全部", practiced: "已練過", review: "待複習" }).map(([key, label]) =>
          `<button type="button" class="button button-outline filter" data-action="filter" data-value="${key}" aria-pressed="${filter === key}">${label}</button>`
        ).join("")
      }</div>
      ${items ? `<div class="progress-list">${items}</div>` : '<p class="panel-copy">目前沒有待複習的字卡。</p>'}
      ${detail ? `<div class="panel" id="progress-detail">
        <h3 tabindex="-1">${detail.symbol} 的字卡</h3>
        <p>${detail.word}　<span class="reading">${detail.reading}</span></p>
        ${detail.tip ? `<p class="panel-copy">${detail.tip}</p>` : ""}
        <div class="actions">${listenButton(detail.symbol)}</div>
      </div>` : ""}
    </section>
    <section class="panel">
      <h2>近期週末練習</h2>
      ${history ? `<ul class="history-list">${history}</ul>` : '<p class="panel-copy">完成第一次週末練習後，這裡就會顯示紀錄。</p>'}
      <p class="panel-copy">${storageError ? "這個瀏覽器目前無法儲存練習進度。" : "練習進度留在這台裝置的瀏覽器內。"}</p>
    </section>
    <section class="panel" aria-labelledby="transfer-title">
      <h2 id="transfer-title">搬移學習紀錄</h2>
      <p class="panel-copy">換網址或換裝置時用。先在原本的地方按「複製學習紀錄」，再到新的地方貼上並按「匯入」。紀錄不會上傳到網路。</p>
      <div class="actions">${button("export", "複製學習紀錄", "soft")}</div>
      ${exportFallback ? `<label class="transfer-label" for="export-text">無法自動複製，請長按下面的文字全選後複製：</label>
        <textarea id="export-text" class="transfer-text" readonly rows="4">${escapeHtml(exportProgress(progress))}</textarea>` : ""}
      <label class="transfer-label" for="import-text">貼上要匯入的紀錄</label>
      <textarea id="import-text" class="transfer-text" rows="4" placeholder="在這裡長按，選「貼上」"></textarea>
      <div class="actions">${button("import", "匯入", "outline")}</div>
    </section>
    <p class="sound-credit">錄音：2017 © 教育部，<a href="https://language.moe.gov.tw/001/Upload/files/SITE_CONTENT/M0001/deploy/index.html" target="_blank" rel="noopener">國語注音符號手冊-開放部件</a>。採 <a href="https://creativecommons.org/licenses/by/4.0/deed.zh_TW" target="_blank" rel="noopener">創用 CC 姓名標示 4.0 國際版</a>授權，音檔原樣使用。看圖找注音的圖片為本站原創繪製。</p>
  </section>`;
}

function render() {
  app.innerHTML = ({
    home: homeView, review: reviewView, ready: readyView, learn: learnView,
    summary: summaryView, play: questionView, choose: chooseView, progress: progressView,
  })[screen]();
}

function startWeekend() {
  if (!progress.draft) {
    progress.draft = { phase: "review", reviewQueue: makeReview(progress, today()), reviews: [], learnQueue: [], learned: [] };
    if (!progress.draft.reviewQueue.length) progress.draft.phase = "ready";
    save();
  }
  open(progress.draft.phase);
}

function grade(outcome) {
  const draft = progress.draft;
  if (draft.hintVisible && outcome === "independent") outcome = "hint";
  const symbol = draft.reviewQueue[draft.reviews.length];
  draft.reviews.push({ symbol, outcome });
  recordRecall(progress, symbol, outcome, today());
  if (draft.reviews.length >= draft.reviewQueue.length) draft.phase = "ready";
  draft.hintVisible = false;
  save();
  open(draft.phase);
}

function beginLearning() {
  const draft = progress.draft;
  const needHelp = draft.reviews.filter(result => result.outcome !== "independent").length;
  draft.learnQueue = newCards(progress, draft.count ?? (needHelp >= 2 ? 2 : 4));
  if (!draft.learnQueue.length) return finish();
  draft.phase = "learn";
  save();
  open("learn");
}

function learned() {
  const draft = progress.draft;
  const symbol = draft.learnQueue[draft.learned.length];
  draft.learned.push(symbol);
  markLearned(progress, symbol, today());
  if (draft.learned.length === draft.learnQueue.length) return finish();
  save();
  open("learn");
}

function finish() {
  const { reviews, learned } = progress.draft;
  summary = { date: today(), reviews, learned };
  progress.sessions.push(summary);
  if (learned.length || !progress.lastSession) progress.lastSession = summary;
  progress.draft = null;
  save();
  open("summary");
}

function startPractice(kind, followUp) {
  const previous = followUp && practice?.kind === kind ? practice : null;
  const question = makeQuestion(progress, {
    kind, day: today(), previousTarget: previous?.state.question.target, retry: previous?.retry,
  });
  if (!question) {
    open("choose");
    return;
  }
  practice = { kind, state: startQuestion(question), cueVisible: false, audioError: false, retry: null };
  open("play");
}

// 只在題目剛完成時呼叫一次。本階段只有聽音沿用既有遊戲紀錄，看圖與雙音只顯示當題回饋。
function completePractice() {
  const { kind, state } = practice;
  if (kind === "listen") {
    recordGame(progress, state.question.target, state.outcome, today());
    save();
  }
  // 雙音答錯過的那一對，下一題優先再出。
  practice.retry = kind === "contrast" && state.outcome !== "first" ? state.question.prompt.pair : null;
  render();
  focusButton("next-question");
}

function guess(symbol) {
  const before = practice.state;
  const after = answerQuestion(before, symbol);
  if (after === before) return;
  practice.state = after;
  if (after.outcome !== null) {
    completePractice();
    return;
  }
  render();
  focusButton(practice.kind === "picture" ? "cue" : "listen-question");
}

function showAnswer() {
  const after = finishQuestion(practice.state, "shown");
  if (after === practice.state) return;
  practice.state = after;
  completePractice();
}

function skipQuestion() {
  const after = finishQuestion(practice.state, "skipped");
  if (after === practice.state) return;
  practice = null;
  inform("沒關係，換一個玩法或下次再玩。");
  open("choose");
}

function playClip(file, onError) {
  if (sound) sound.pause();
  let failed = false;
  const fail = () => {
    if (failed) return;
    failed = true;
    onError();
  };
  sound = new Audio("./assets/audio/" + file);
  sound.addEventListener("error", fail, { once: true });
  sound.play().catch(error => {
    if (error.name !== "AbortError") fail();
  });
}

function listen(symbol) {
  const card = cardBySymbol[symbol];
  if (!card) return;
  if (screen === "play" && practice) {
    playClip(card.audio, showAudioError);
    return;
  }
  playClip(card.audio, () => inform("發音暫時無法播放，可以請大人念一次。"));
}

function listenQuestion() {
  const audio = practice?.state.question.prompt.audio;
  if (!audio) return;
  if (practice.audioError) {
    practice.audioError = false;
    render();
  }
  playClip(audio, showAudioError);
}

function showAudioError() {
  if (screen !== "play" || !practice || practice.audioError) return;
  practice.audioError = true;
  render();
  focusButton("retry-audio");
}

function retryAudio() {
  practice.audioError = false;
  const { question } = practice.state;
  render();
  if (question.prompt.audio) listenQuestion();
  else listen(question.target);
}

const actions = {
  home: () => open("home"),
  progress: () => open("progress"),
  weekend: startWeekend,
  play: () => startPractice("listen", false),
  choose: () => open("choose"),
  mode: kind => startPractice(kind, false),
  "next-question": () => startPractice(practice.kind, true),
  "swap-question": () => startPractice(practice.kind, true),
  "retry-audio": retryAudio,
  skip: skipQuestion,
  cue: () => {
    practice.cueVisible = true;
    render();
    focusButton(practice.kind === "picture" ? "listen" : "show-answer");
  },
  listen,
  "listen-question": listenQuestion,
  hint: () => {
    progress.draft.hintVisible = true;
    save();
    render();
    focusButton("listen");
  },
  grade,
  count: n => {
    progress.draft.count = Number(n);
    save();
    render();
    focusButton("count", n);
  },
  learn: beginLearning,
  learned,
  finish,
  guess,
  "show-answer": showAnswer,
  export: exportRecords,
  import: importRecords,
  filter: value => {
    filter = value;
    progressCard = null;
    render();
    focusButton("filter", value);
  },
  "progress-card": symbol => {
    progressCard = progressCard === symbol ? null : symbol;
    render();
    if (progressCard) {
      const detail = document.querySelector("#progress-detail h3");
      detail?.scrollIntoView({ block: "nearest" });
      detail?.focus({ preventScroll: true });
    } else {
      focusButton("progress-card", symbol);
    }
  },
};

document.addEventListener("click", event => {
  const target = event.target.closest("button[data-action]");
  if (target && !target.disabled) actions[target.dataset.action]?.(target.dataset.value);
});

render();
if (storageError) inform("暫時無法讀取這台裝置上的學習紀錄。");
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").catch(error => console.warn("離線功能暫時無法啟用。", error));
}

