
import {
  cards, cardBySymbol, createProgress, today, firstCards, makeReview, newCards,
  markLearned, recordRecall, skillLevel, recordGame, makeGame,
} from "./learning.js";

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
let game = null;
let gameMisses = [];
let gameResult = null;
let filter = "all";
let progressCard = null;
let summary = null;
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

function playView() {
  const target = cardBySymbol[game.symbol];
  const solved = Boolean(gameResult);
  const caption = solved ? (gameResult === "shown" ? "答案是 " + target.symbol : "找到了！就是 " + target.symbol)
    : gameMisses.length ? "再聽一次，或看看下面的提示。" : "";
  const options = game.options.map(symbol => {
    const missed = gameMisses.includes(symbol);
    return `<button type="button" class="button game-option ${solved && symbol === game.symbol ? "correct" : ""} ${missed ? "missed" : ""}"
      data-action="guess" data-value="${symbol}" ${solved || missed ? "disabled" : ""}>${symbol}</button>`;
  }).join("");
  return `<section class="activity">
    ${activityHeader("聽音找注音", "玩一題")}
    <div class="panel exercise-panel">
      <p class="question-text">先聽一聽，再點你聽到的注音。</p>
      ${button("listen-game", icon("sound") + "播放題目", "game-speaker")}
      <div class="game-options" style="--option-count: ${game.options.length}">${options}</div>
      <p class="game-message" role="status">${caption}</p>
      ${!solved && gameMisses.length ? `<p class="cue-word">${target.word}</p>${button("show-answer", "看看答案")}` : ""}
      ${solved ? `<div class="actions">${button("next-game", "再玩一題", "primary")}${button("home", "完成")}</div>` : ""}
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
    <p class="sound-credit">錄音：2017 © 教育部，<a href="https://language.moe.gov.tw/001/Upload/files/SITE_CONTENT/M0001/deploy/index.html" target="_blank" rel="noopener">國語注音符號手冊-開放部件</a>。採 <a href="https://creativecommons.org/licenses/by/4.0/deed.zh_TW" target="_blank" rel="noopener">創用 CC 姓名標示 4.0 國際版</a>授權，音檔原樣使用。</p>
  </section>`;
}

function render() {
  app.innerHTML = ({
    home: homeView, review: reviewView, ready: readyView, learn: learnView,
    summary: summaryView, play: playView, progress: progressView,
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

function startGame(followUp) {
  game = makeGame(progress, today(), followUp ? game?.symbol : undefined);
  gameMisses = [];
  gameResult = null;
  open("play");
}

function guess(symbol) {
  if (symbol === game.symbol) {
    finishGame(gameMisses.length ? "hint" : "first");
    return;
  }
  gameMisses.push(symbol);
  render();
  focusButton("listen-game");
}

function finishGame(result) {
  gameResult = result;
  recordGame(progress, game.symbol, result, today());
  save();
  render();
  focusButton("next-game");
}

function listen(symbol) {
  const card = cardBySymbol[symbol];
  if (!card) return;
  if (sound) sound.pause();
  sound = new Audio("./assets/audio/" + card.audio);
  sound.play().catch(error => {
    if (error.name !== "AbortError") inform("發音暫時無法播放，可以請大人念一次。");
  });
}

const actions = {
  home: () => open("home"),
  progress: () => open("progress"),
  weekend: startWeekend,
  play: () => startGame(false),
  "next-game": () => startGame(true),
  listen,
  "listen-game": () => listen(game.symbol),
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
  "show-answer": () => finishGame("shown"),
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

