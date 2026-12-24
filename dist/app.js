
import {
  cards, cardBySymbol, createProgress, today, firstCards, makeReview, newCards,
  markLearned, recordRecall, skillLevel, exportProgress, parseProgress, validateProgress,
  recordPractice, starsOn, dailyGoal, practiceSummary, recommendNewCount, stickerDays, awardStar, soundsLearnedThisWeek,
} from "./learning.js";
import {
  practiceModes, makeQuestion, practiceAvailability, startQuestion, answerQuestion, finishQuestion, practiceFocus,
  weekendQuestion, weekendGameCount as roundSize, solveQuestion,
  soundHomePairs, makeSoundHomeRound, startSoundHomeQuestion, answerSoundHome,
} from "./practice.js";
import {
  startMemory as newMemory, flipMemory, closeMemory, memoryDone, memoryResults, traceScore, startTraceInput, traceInput,
  shopCoins, holidayShopItems, makeShopRound, startShop, trayTotal, addCoin, removeCoin, useShopHint, payShop, shopSpeech, shopCoaching,
} from "./fun.js";
import { challengeDue, makeChallenge, challengeSummary, batchesSinceChallenge } from "./challenge.js";
import {
  pickChineseVoice, mandarinVoices, voiceQuality, voiceLabel, speakable, pictureQuestionSpeech, sayItSpeech,
  practiceRetrySpeech, practiceAnswerFeedback, foxDelivery, foxIntros, foxFeedback,
} from "./speech.js";
import {
  mathStorageKey, mathLevels, mathRoundSize, createMathProgress, validateMath, equationText, mathQuestionSpeech,
  mathAnswerSpeech, frameCells, answerPad, makeMathRound, startMathQuestion, useMathHint, mathHintVisible, answerMath,
  mathCountGuide, countMathCell,
  makeStoryRound, pickStoryFact, pickFact, storyReady, toggleStoryBerry, storyPad, storySlots,
  levelFacts, storyPool, pickRelatedFact, mathCoaching,
  recordMath, levelMastery, finishMathRound, troubleFacts, factLabel, mathFromTransfer, mathRoundsOn, countedKinds,
} from "./math.js";
import { clockText, clockKey, makeClockQuestion, startClock, answerClock, dialSvg } from "./clock.js";
import { writeAll, readSaved } from "./storage.js";
import { foxRecording } from "./fox-recordings.js";
import {
  holidayStorageKey, holidayPass, makeHoliday, readHoliday, currentHolidayIndex, finishHolidayQuestion,
  holidayIsPractice, holidayQuestionPlan, holidayQuestionTarget, holidayScore, retryHoliday, holidayResumeSubject,
  updateHolidayMathDifficulty,
  holidayMathTopicLevels, updateHolidayMathTopics, queueMathPractice, pendingMathPractice, finishMathPractice, mathQuestionExclusions,
} from "./holiday.js";

const app = document.querySelector("#app");
const notice = document.querySelector("#notice");
const storageKey = "zhuyin-weekend-progress-v1";
const ratings = { independent: "自己答對", hint: "提示後答對", model: "需要示範" };
let progress = createProgress();
let storageError = false;
// 打開 App 時讀到壞掉的紀錄：先不覆蓋，顯示復原畫面讓家長複製原始資料、重新匯入，或自己選擇清除。
// { progress: { raw, error } | null, math: { raw, error } | null }
const broken = { progress: null, math: null };
const savedProgress = readSaved(localStorage, storageKey, validateProgress);
if (savedProgress.data) progress = savedProgress.data;
else if (savedProgress.raw !== null) broken.progress = { raw: savedProgress.raw, error: savedProgress.error };
else if (savedProgress.error) storageError = true;

let screen = "home";
const holidayData = readHoliday(localStorage);
let holidaySubject = "zhuyin";
let holidaySoundChecked = false;
let holidaySoundCheck = null;
let holidayDemo = null;
let soundHome = null;
let holidayAudioTimer;
try { holidaySoundChecked = sessionStorage.getItem("zhuyin-holiday-sound-ok") === "yes"; } catch {}
const holidayDemoSeen = new Set();
try {
  for (const kind of ["add", "sub", "shop"]) {
    if (localStorage.getItem("zhuyin-demo-" + kind) === "yes") holidayDemoSeen.add(kind);
  }
} catch {}
const holidayRun = () => holidayData.runs[holidaySubject];
const holidayTitle = { zhuyin: "注音", math: "數學", clock: "時間" };
const holidayKindTitle = kind => practiceModes[kind]?.title ?? { count: "數字練習", story: "草莓故事題", shop: "小商店", clock: "認識時鐘" }[kind];
// 一題練習的畫面狀態：{ kind, state, cueVisible, audioError, retry }
let practice = null;
let filter = "all";
let progressCard = null;
let summary = null;
let exportFallback = false;
let challengeResult = null;
let sound;
let noticeTimer;

// 數學小遊戲的紀錄，和注音分開存。
let math = createMathProgress();
const savedMath = readSaved(localStorage, mathStorageKey, validateMath);
if (savedMath.data) math = savedMath.data;
else if (savedMath.raw !== null) broken.math = { raw: savedMath.raw, error: savedMath.error };
else if (savedMath.error) storageError = true;
const recovering = () => Boolean(broken.progress || broken.math);
// 一回合數學的畫面狀態：{ facts, index, state, results }
let mathPlay = null;
let mathResult = null;
// 翻牌配對：{ state, done, earned, justOpened }；數學小商店：{ items, index, state, results }
let memoryPlay = null;
let memoryTimer;
let shopPlay = null;
let clockPlay = null;

function hideNotice() {
  clearTimeout(noticeTimer);
  noticeTimer = null;
  notice.hidden = true;
}

function inform(message, persistent = false) {
  clearTimeout(noticeTimer);
  notice.textContent = message;
  notice.hidden = false;
  noticeTimer = persistent ? null : setTimeout(hideNotice, 4500);
}

const saveFailed = "這個瀏覽器目前無法儲存。這次的練習暫時只保留在畫面上，可以到「家長進度」按「複製學習紀錄」先備份。";

/** 存一筆紀錄，回傳是否成功。紀錄壞掉、還在復原畫面時不寫入，避免蓋掉原始資料。 */
function store(key, data, part) {
  if (broken[part]) return false;
  const result = writeAll(localStorage, [[key, JSON.stringify(data)]]);
  if (!result.ok) {
    storageError = true;
    inform(saveFailed, true);
  }
  return result.ok;
}

const save = () => store(storageKey, progress, "progress");
const saveMath = () => store(mathStorageKey, math, "math");

const transferText = () => exportProgress(progress, today(), { math });

// 裝置設定（不是學習紀錄）：語音朗讀開關。
const settingsKey = "zhuyin-settings-v1";
const settings = { speech: true, voice: null };
try {
  Object.assign(settings, JSON.parse(localStorage.getItem(settingsKey)) ?? {});
} catch {
  // 讀不到就用預設值。
}

function saveSettings() {
  try {
    localStorage.setItem(settingsKey, JSON.stringify(settings));
  } catch {
    // 存不了也不影響練習。
  }
}

// iPad 內建語音朗讀：只念詞語和指示，注音符號本身仍播教育部錄音。
const speechSupported = "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;
let chineseVoice = null;
let voiceOptions = [];
let speechUnlocked = false;
// 聲音清單在 iPad 上會晚一點才載入，載入後重新挑（家長選過的優先，否則挑增強版）。
function refreshVoice() {
  voiceOptions = mandarinVoices(speechSynthesis.getVoices());
  chineseVoice = pickChineseVoice(voiceOptions, settings.voice);
  if (screen === "progress") render();
}
if (speechSupported) {
  refreshVoice();
  speechSynthesis.addEventListener?.("voiceschanged", refreshVoice);
}
const canSpeak = () => speechSupported && settings.speech;

let speechTimer;

function stopSpeech() {
  clearTimeout(speechTimer);
  if (speechSupported) speechSynthesis.cancel();
}

function speak(text, delay = 0, onError, onEnd, delivery) {
  const words = speakable(text);
  clearTimeout(speechTimer);
  if (!canSpeak() || !words) return false;
  const run = () => {
    speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(words);
    utterance.lang = chineseVoice?.lang ?? "zh-TW";
    if (chineseVoice) utterance.voice = chineseVoice;
    utterance.rate = delivery?.rate ?? 0.85;
    if (delivery) utterance.pitch = delivery.pitch;
    if (onEnd) utterance.onend = onEnd;
    if (onError) utterance.onerror = event => {
      if (!["canceled", "interrupted"].includes(event.error)) onError();
    };
    speechSynthesis.speak(utterance);
  };
  if (delay) speechTimer = setTimeout(run, delay);
  else run();
  return true;
}

// iOS 要在第一次點擊時啟用語音，之後延遲播放才不會被擋。
function unlockSpeech() {
  if (speechUnlocked || !canSpeak()) return;
  speechUnlocked = true;
  const silent = new SpeechSynthesisUtterance(" ");
  silent.volume = 0;
  speechSynthesis.speak(silent);
}

function speakButton(text, label = "聽例詞") {
  if (!canSpeak()) return "";
  return button("speak", icon("sound") + label, "soft button-speak", escapeHtml(text));
}

// The holiday route uses the same premade audio on Windows and iPad.
function speakFox(text, delay = 0, onError, onEnd, delivery) {
  const uri = foxRecording(speakable(text));
  if (!uri) return speak(text, delay, onError, onEnd, delivery);
  if (!settings.speech) return false;
  clearTimeout(speechTimer);
  const play = () => playClip(uri, onError ?? (() => {}), onEnd, true);
  if (delay) speechTimer = setTimeout(play, delay);
  else play();
  return true;
}

function holidaySpeak(words, onEnd, mood = "guide") {
  const fallback = () => {
    inform("這台裝置現在沒有朗讀聲音，請大人幫忙念題，或到家長進度打開華語朗讀。");
    onEnd?.();
  };
  if (!speakFox(words, 0, fallback, onEnd, foxDelivery[mood])) fallback();
}

function holidayFeedback(words, stage, outcome, delay) {
  const next = currentHolidayIndex(holidayRun());
  const line = foxFeedback(words, {
    outcome, questionIndex: stage.questionIndex, done: next === null, endOfStage: next !== stage.index,
  });
  speakFox(line, delay, undefined, undefined, foxDelivery[outcome === "first" ? "cheer" : "guide"]);
}

function open(screenName) {
  if (screenName !== screen && noticeTimer) hideNotice();
  screen = screenName;
  clearTimeout(holidayAudioTimer);
  if (sound) sound.pause();
  stopSpeech();
  render();
  window.scrollTo({ top: 0, behavior: "instant" });
  app.querySelector("h1")?.focus({ preventScroll: true });
}

// 答完或換題後，把要按的下一步聚焦並捲進畫面（iPad 橫放、手機的畫面比較矮，不用自己往下滑）。
// 先找題目區裡的按鈕，避免抓到標題列上同名的「直接看成果」。
function revealButton(action) {
  const target = app.querySelector(`.exercise-panel [data-action="${action}"], .activity > .actions [data-action="${action}"]`)
    ?? app.querySelector(`[data-action="${action}"]`);
  target?.focus({ preventScroll: true });
  target?.scrollIntoView({ block: "nearest" });
}

/** 只捲動、不搶焦點：讓家長要按的按鈕留在畫面內（手機或很矮的螢幕）。 */
function scrollIntoReach(selector) {
  app.querySelector(selector)?.scrollIntoView({ block: "nearest" });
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
    await navigator.clipboard.writeText(transferText());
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

// 匯入：注音和隨附的數學都先驗證完，再問家長；確認後兩筆一起寫入，都成功才換掉畫面上的資料。
function importRecords() {
  const text = app.querySelector("#import-text")?.value ?? "";
  if (!text.trim()) {
    inform("請先貼上要匯入的紀錄。");
    return;
  }
  let imported;
  let importedMath;
  try {
    imported = parseProgress(text);
    importedMath = mathFromTransfer(text);
  } catch (error) {
    inform(error.message, true);
    return;
  }
  const touched = Object.keys(imported.entries).length;
  const mathNote = importedMath ? `，以及數學 ${importedMath.rounds.length} 回合` : "";
  if (!window.confirm(`要匯入 ${touched} 個注音、${imported.sessions.length} 次週末練習${mathNote}的紀錄嗎？這台裝置目前的紀錄會被取代。`)) return;
  const writes = [[storageKey, JSON.stringify(imported)]];
  if (importedMath) writes.push([mathStorageKey, JSON.stringify(importedMath)]);
  const result = writeAll(localStorage, writes);
  if (!result.ok) {
    storageError = true;
    const part = key => key === storageKey ? "注音紀錄" : "數學紀錄";
    inform(result.unrestored.length
      ? `${part(result.failed)}沒有寫入，${result.unrestored.map(part).join("、")}也沒能恢復成原本的。畫面上仍是原本的紀錄，請先按「複製學習紀錄」備份，再重新匯入一次。`
      : "這台裝置的儲存空間不夠或被瀏覽器擋住，這次沒有匯入，原本的紀錄沒有改變。", true);
    return;
  }
  progress = imported;
  broken.progress = null;
  if (importedMath) {
    math = importedMath;
    broken.math = null;
  }
  practice = null;
  progressCard = null;
  exportFallback = false;
  if (recovering()) {
    render();
    inform("注音紀錄已匯入。數學紀錄還需要處理。", true);
    return;
  }
  if (screen === "recovery") screen = "home";
  render();
  inform("匯入完成。");
}

// ---- 紀錄壞掉時的復原畫面 ----

const brokenNames = { progress: "注音學習紀錄", math: "數學小遊戲紀錄" };

function recoveryView() {
  const parts = Object.entries(broken).filter(([, item]) => item);
  const items = parts.map(([part, item]) => `<li><strong>${brokenNames[part]}</strong>：${escapeHtml(item.error)}</li>`).join("");
  const raws = parts.map(([part, item]) => `<label class="transfer-label" for="broken-${part}">${brokenNames[part]}的原始資料</label>
    <textarea id="broken-${part}" class="transfer-text" readonly rows="4">${escapeHtml(item.raw)}</textarea>
    <div class="actions">${button("copy-broken", "複製原始資料", "soft", part)}</div>`).join("");
  return `<section class="progress-page">
    <div class="section-title">
      <div class="activity-head"><h1 tabindex="-1">學習紀錄需要處理</h1></div>
      <p class="panel-copy">這台裝置上存的紀錄讀不出來。為了不弄丟資料，App 先不改動它。</p>
    </div>
    <section class="panel">
      <ul class="history-list">${items}</ul>
      ${raws}
      <p class="panel-copy">建議先複製原始資料，貼到備忘錄保存。</p>
    </section>
    <section class="panel" aria-labelledby="recover-import-title">
      <h2 id="recover-import-title">重新匯入</h2>
      <p class="panel-copy">如果在別的網址或裝置還有完整紀錄，到那邊的「家長進度」按「複製學習紀錄」，再貼到這裡。</p>
      <label class="transfer-label" for="import-text">貼上要匯入的紀錄</label>
      <textarea id="import-text" class="transfer-text" rows="4" placeholder="在這裡長按，選「貼上」"></textarea>
      <div class="actions">${button("import", "匯入", "primary")}</div>
    </section>
    <section class="panel">
      <h2>清除並重新開始</h2>
      <p class="panel-copy">只會清除上面讀不出來的紀錄${parts.length < 2 ? "，另一份紀錄照常保留" : ""}。清除後無法復原。</p>
      <div class="actions">${button("reset-broken", "清除並重新開始", "outline")}</div>
    </section>
  </section>`;
}

async function copyBroken(part) {
  const raw = broken[part]?.raw ?? "";
  try {
    await navigator.clipboard.writeText(raw);
    inform("已複製原始資料。");
  } catch {
    const text = app.querySelector("#broken-" + part);
    text?.focus();
    text?.select();
    inform("無法自動複製，請長按反白的文字後複製。");
  }
}

function resetBroken() {
  const names = Object.keys(broken).filter(part => broken[part]).map(part => brokenNames[part]).join("和");
  if (!window.confirm(`確定要清除讀不出來的${names}，從頭開始嗎？清除後無法復原，建議先複製原始資料。`)) return;
  const writes = [];
  if (broken.progress) writes.push([storageKey, JSON.stringify(createProgress())]);
  if (broken.math) writes.push([mathStorageKey, JSON.stringify(createMathProgress())]);
  if (!writeAll(localStorage, writes).ok) {
    inform("這台裝置目前無法儲存，沒有清除。", true);
    return;
  }
  if (broken.progress) progress = createProgress();
  if (broken.math) math = createMathProgress();
  broken.progress = null;
  broken.math = null;
  open("home");
  inform("已清除，重新開始。");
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
    ${speakButton(card.word)}
    ${card.tip ? `<p class="panel-copy">${card.tip}</p>` : ""}
  </div>`;
}

function shortDate(day) {
  const [, month, date] = day.split("-").map(Number);
  return `${month}/${date}`;
}

function starMeter(count) {
  return Array.from({ length: dailyGoal }, (_, i) =>
    `<span class="star ${i < count ? "on" : ""}" aria-hidden="true">★</span>`).join("");
}

function starStrip() {
  const day = today();
  const count = starsOn(progress, day);
  const message = count >= dailyGoal ? "今天的狐狸貼紙拿到了！"
    : count ? `再找到 ${dailyGoal - count} 個注音，就能拿到今天的貼紙。`
      : `練習最後的小遊戲找到注音就有星星，集滿 ${dailyGoal} 顆換一張貼紙。`;
  const collected = stickerDays(progress);
  const shown = collected.slice(-7);
  const slots = shown.map(date =>
    `<li class="day sticker ${date === day ? "today" : ""}" aria-label="${shortDate(date)} 的貼紙">
      <span class="day-mark" aria-hidden="true">🦊</span><small aria-hidden="true">${shortDate(date)}</small></li>`);
  if (count < dailyGoal) {
    slots.push(`<li class="day today ${count ? "some" : ""}" aria-label="今天的貼紙還差 ${dailyGoal - count} 顆星">
      <span class="day-mark" aria-hidden="true">${count ? "★" : ""}</span><small aria-hidden="true">今天</small></li>`);
  }
  return `<section class="star-strip" aria-labelledby="star-title">
    <div class="star-today">
      <h2 id="star-title">今天的星星 <span class="sr-only">${count} / ${dailyGoal}</span></h2>
      <p class="stars" aria-hidden="true">${starMeter(count)}</p>
      <p class="panel-copy">${message}</p>
    </div>
    <div class="sticker-book">
      <p class="sticker-count">貼紙收集冊：<strong>${collected.length}</strong> 張</p>
      <ol class="week" aria-label="最近的狐狸貼紙">${slots.join("")}</ol>
    </div>
  </section>`;
}

function challengeBanner() {
  const draft = progress.challengeDraft;
  if (!draft && !challengeDue(progress)) return "";
  const level = (progress.challenges?.length ?? 0) + 1;
  const copy = draft
    ? `第 ${level} 關已經念了 ${draft.results.length} / ${draft.queue.length} 個，繼續闖關吧！`
    : `已經學了 ${Object.keys(progress.entries).length} 個注音，來闖第 ${level} 關，看看哪些都還記得！`;
  return `<section class="challenge-banner" aria-labelledby="challenge-banner-title">
    <div><h2 id="challenge-banner-title">闖關挑戰</h2><p>${copy}</p></div>
    ${button("challenge", icon("play") + (draft ? "繼續闖關" : "去闖關"), "primary")}
  </section>`;
}

const voiceSetup = "iPad「設定 → 輔助使用 → 朗讀內容 → 聲音 → 中文（台灣）」";

function speechPanel() {
  const quality = chineseVoice ? voiceQuality(chineseVoice) : 0;
  const status = !speechSupported
    ? "這個瀏覽器不支援語音朗讀，題目和例詞請家長念。"
    : !chineseVoice
      ? `還沒找到中文語音，會用系統預設的聲音。如果念起來不像中文，請到${voiceSetup}下載語音。`
      : quality
        ? `目前使用「${voiceLabel(chineseVoice)}」的聲音。`
        : `目前使用「${voiceLabel(chineseVoice)}」，是一般版的聲音，聽起來比較機械。可以到${voiceSetup}，在聲音旁按下載，選「增強」或「高品質」（免費）。下載完把這個 App 完全關掉再打開，就會自動改用。`;
  const picker = voiceOptions.length > 1 ? `<label class="transfer-label" for="voice-select">選擇聲音</label>
    <select id="voice-select" class="voice-select">
      <option value="" ${settings.voice ? "" : "selected"}>自動（優先用增強版）</option>
      ${voiceOptions.map(voice => `<option value="${escapeHtml(voice.voiceURI ?? "")}" ${settings.voice && settings.voice === voice.voiceURI ? "selected" : ""}>${escapeHtml(voiceLabel(voice))} · ${escapeHtml(voice.lang)}</option>`).join("")}
    </select>` : "";
  return `<section class="panel" aria-labelledby="speech-title">
    <h2 id="speech-title">語音朗讀</h2>
    <p class="panel-copy">用 iPad 內建的聲音念看圖題、數學題、例詞，以及答對後的「換你大聲念一次」。注音符號本身一律播教育部錄音。</p>
    <p>${status}</p>
    ${speechSupported ? `${settings.speech ? picker : ""}<div class="actions">
      <button type="button" class="button button-outline filter" data-action="toggle-speech" data-value="" aria-pressed="${settings.speech}">語音朗讀：${settings.speech ? "開" : "關"}</button>
      ${speakButton("斑馬的斑。斑，開頭的音是哪一個？", "試聽")}
    </div>` : ""}
  </section>`;
}

function challengePanel() {
  const history = (progress.challenges ?? []).slice(-5).reverse().map((challenge, i) => {
    const result = challengeSummary(challenge);
    const again = [...result.hint, ...result.model];
    const level = progress.challenges.length - i;
    return `<li>第 ${level} 關 · ${challenge.date} · 自己念出 ${result.independent.length} / ${result.total}${again.length ? " · 要再練 " + again.join("、") : ""}</li>`;
  }).join("");
  const due = challengeDue(progress);
  const note = progress.challengeDraft ? "有一關還沒念完，可以接著繼續。"
    : due ? "已經又學了兩批新音，建議這次假日闖關一次。"
      : `每學完兩批新音建議闖關一次（目前 ${batchesSinceChallenge(progress)} / 2 批），也可以隨時開始。`;
  return `<section class="panel" aria-labelledby="challenge-title">
    <h2 id="challenge-title">闖關挑戰</h2>
    <p class="panel-copy">把學過的音挑最久沒抽查的念一遍，找出可能忘記的音。結果算進口頭認讀。</p>
    ${history ? `<ul class="history-list">${history}</ul>` : ""}
    <p>${note}</p>
    <div class="actions">${button("challenge", progress.challengeDraft ? "繼續闖關" : "開始闖關挑戰", due || progress.challengeDraft ? "primary" : "outline")}</div>
  </section>`;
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
        <p class="hero-meta">假日闖關 · 兩科合計約 20～30 分鐘</p>
        <h1 id="home-title" tabindex="-1"><span>週末來玩</span><span>注音吧！</span></h1>
        <p class="hero-description">每週先認識新注音，再和學過的音一起闖關。玩完注音，還可以挑戰數學。</p>
        ${holidayHomeActions()}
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
        <span class="tile-copy"><strong>選玩法</strong><span>戳泡泡、翻牌配對、描注音、家裡尋寶……</span></span>
      </button>
      <button class="home-tile coral" type="button" data-action="math">
        <span class="tile-icon math-icon" aria-hidden="true">1+2</span>
        <span class="tile-copy"><strong>數學小遊戲</strong><span>數點點、草莓故事、小商店、認識時鐘。</span></span>
      </button>
      <button class="home-tile mint" type="button" data-action="progress">
        <span class="tile-icon" aria-hidden="true">${icon("book")}</span>
        <span class="tile-copy"><strong>家長進度</strong><span>看看哪些會自己念，哪些要再練。</span></span>
      </button>
    </div>
    ${challengeBanner()}
    ${starStrip()}
    <section class="symbol-strip" aria-labelledby="symbol-strip-title">
      <div><h2 id="symbol-strip-title">這週的注音</h2><p>點字卡聽發音</p></div>
      <div class="symbols">${chips}</div>
    </section>
  </div>`;
}

function activityHeader(title, stage, backLabel = "回首頁", backAction = "home") {
  return `<div class="activity-head">
    <div>${stage ? `<p class="stage">${stage}</p>` : ""}<h1 tabindex="-1">${title}</h1></div>
    ${button(backAction, backLabel)}
  </div>`;
}

function stepBar(current, total, unit = "張") {
  return `<progress class="steps" max="${total}" value="${current}" aria-label="本階段第 ${current} ${unit}，共 ${total} ${unit}"></progress>`;
}

function reviewView() {
  const draft = progress.draft;
  const current = draft.reviews.length;
  const card = cardBySymbol[draft.reviewQueue[current]];
  return `<section class="activity">
    ${activityHeader("你還記得嗎？", "週末練習 · 複習 " + (current + 1) + " / " + draft.reviewQueue.length, "稍後繼續")}
    ${stepBar(current + 1, draft.reviewQueue.length)}
    ${recallPanels(card, draft.hintVisible, "hint", "grade")}
  </section>`;
}

// 口頭抽查：只顯示大符號等孩子自己念，點提示後就不能記「自己答對」。
function recallPanels(card, hintVisible, hintAction, gradeAction) {
  return `<div class="recall-layout"><div class="panel exercise-panel">
      <p class="question-text">這是哪一個注音？</p>
      <div class="big-symbol">${card.symbol}</div>
      ${hintVisible ? cardHint(card) + listenButton(card.symbol, "聽示範") : button(hintAction, "給一點提示", "soft")}
    </div>
    <section class="panel" aria-label="家長記錄">
      <h2>家長記錄</h2>
      <div class="grades">${
        button(gradeAction, ratings.independent, "mint", "independent", hintVisible)
        + button(gradeAction, ratings.hint, "soft", "hint")
        + button(gradeAction, ratings.model, "outline", "model")
      }</div>
    </section></div>`;
}

function challengeMap(done, justPassed = false) {
  const total = Math.max(6, done + 1);
  const nodes = Array.from({ length: total }, (_, i) => {
    const state = (i < done ? "done" : i === done ? "next" : "") + (justPassed && i === done - 1 ? " just" : "");
    const label = `第 ${i + 1} 關${i < done ? "：已闖過" : i === done ? "：下一關" : ""}`;
    return `<li class="stage-node ${state}" aria-label="${label}"><span aria-hidden="true">${i < done ? "🦊" : i + 1}</span></li>`;
  }).join("");
  return `<ol class="challenge-map" aria-label="闖關地圖">${nodes}</ol>`;
}

function challengeIntroView() {
  const done = progress.challenges?.length ?? 0;
  const count = makeChallenge(progress).length;
  return `<section class="activity">
    ${activityHeader("闖關挑戰", `第 ${done + 1} 關`)}
    <div class="panel exercise-panel">
      ${challengeMap(done)}
      <p class="question-text">看到注音就大聲念出來，念完 ${count} 個就過關！</p>
      ${button("challenge-start", icon("play") + "開始闖關", "primary button-large")}
    </div>
    <section class="panel">
      <h2>給家長</h2>
      <p class="panel-copy">這一關會從他學過的音裡，挑最久沒抽查的 ${count} 個，大約 3～4 分鐘。請先讓他自己念，不要先提示；念不出來再按「給一點提示」。結果會算進口頭認讀，沒念出來的音下次週末練習會優先複習。中途可以按「稍後繼續」。</p>
    </section>
  </section>`;
}

function challengeView() {
  const draft = progress.challengeDraft;
  const current = draft.results.length;
  const card = cardBySymbol[draft.queue[current]];
  const level = (progress.challenges?.length ?? 0) + 1;
  return `<section class="activity">
    ${activityHeader("闖關挑戰", `第 ${level} 關 · ${current + 1} / ${draft.queue.length}`, "稍後繼續")}
    ${stepBar(current + 1, draft.queue.length)}
    ${recallPanels(card, draft.hintVisible, "challenge-hint", "challenge-grade")}
  </section>`;
}

function challengeDoneView() {
  const done = progress.challenges.length;
  const result = challengeSummary(challengeResult);
  const again = [...result.hint, ...result.model];
  return `<section class="activity">
    ${activityHeader(`闖過第 ${done} 關！`, "闖關挑戰")}
    <div class="panel exercise-panel compact">
      ${challengeMap(done, true)}
      <p class="question-text">好厲害，你把 ${result.total} 個注音都念過一遍了！</p>
    </div>
    <section class="panel" aria-labelledby="report-title">
      <h2 id="report-title">成績單（給家長）</h2>
      <p>自己念出 <strong>${result.independent.length} / ${result.total}</strong> 個。</p>
      <div class="summary-lines">
        <div class="summary-line"><span>${ratings.independent}</span><strong>${result.independent.join("　") || "—"}</strong></div>
        <div class="summary-line"><span>${ratings.hint}</span><strong>${result.hint.join("　") || "—"}</strong></div>
        <div class="summary-line"><span>${ratings.model}</span><strong>${result.model.join("　") || "—"}</strong></div>
      </div>
      <p class="panel-copy">${again.length
        ? `${again.join("、")} 下次週末練習會優先抽回來複習。如果想重教，可以在家長進度點那個注音聽示範。`
        : "全部都自己念出來了，下次週末練習照常進行就好。"}</p>
      <div class="actions">${button("home", "回首頁", "primary")}${button("progress", "查看家長進度")}</div>
    </section>
  </section>`;
}

function suggestedNewCount(draft) {
  return recommendNewCount(progress, draft.reviews, today()) || (draft.forHoliday ? newCards(progress, 4).length : 0);
}

function readyView() {
  const draft = progress.draft;
  const available = newCards(progress, 4).length;
  const independent = draft.reviews.filter(result => result.outcome === "independent").length;
  const recommended = suggestedNewCount(draft);
  const count = draft.count ?? recommended;
  const buttons = [1, 2, 3, 4].filter(n => n <= available).map(n =>
    `<button type="button" class="button button-outline choice" data-action="count" data-value="${n}" aria-pressed="${n === count}">${n} 個</button>`
  ).join("");
  const advice = draft.forHoliday ? "學完這批字卡，就會接著開始假日闖關。" : recommended
    ? `建議 ${recommended} 個。也可以先休息，下次再學新音。`
    : `${progress.lastSession?.learned.join("、") ?? ""} 才剛學過，建議今天只複習，讓他把這幾個音念熟。想學的話也可以選個數。`;
  const learnFirst = Boolean(recommended || draft.count);
  return `<section class="activity">
    ${activityHeader("舊字卡複習完了", "週末練習", "稍後繼續")}
    <div class="panel">
      <p class="question-text">自己念出了 ${independent} / ${draft.reviews.length} 個注音</p>
      ${available ? `<h2>今天想認識幾個新注音？</h2>
        <p class="panel-copy">${advice}</p>
        <div class="choices" aria-label="今天學幾個新注音">${buttons}</div>
        <div class="actions">${learnFirst
          ? button("learn", "開始學新注音", "primary") + (draft.forHoliday ? "" : button("finish", "今天只複習"))
          : button("finish", "今天只複習", "primary") + button("learn", "還是要學新注音", "outline", "", true)}</div>`
        : button("finish", draft.forHoliday ? "開始闖關" : "完成今日練習", "primary")}
    </div>
  </section>`;
}

function learnView() {
  const draft = progress.draft;
  const current = draft.learned.length;
  const card = cardBySymbol[draft.learnQueue[current]];
  const stage = draft.forHoliday ? "假日闖關 · 先學新字卡" : "週末練習 · 新字卡";
  const last = current + 1 === draft.learnQueue.length;
  return `<section class="activity">
    ${activityHeader("認識新注音", `${stage} ${current + 1} / ${draft.learnQueue.length}`, "稍後繼續")}
    ${stepBar(current + 1, draft.learnQueue.length)}
    <div class="panel exercise-panel">
      <div class="big-symbol">${card.symbol}</div>
      ${cardHint(card)}
      ${listenButton(card.symbol)}
    </div>
    <div class="actions">${button("learned", draft.forHoliday && last ? "學完了，開始闖關" : "這張練完了", "primary button-large")}
      ${draft.forHoliday ? "" : button("finish", "今天先到這裡")}</div>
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
        <div class="summary-line"><span>小遊戲自己找到</span><strong>${summary.games?.join("　") || "—"}</strong></div>
      </div>
      <p class="panel-copy">${starsOn(progress, summary.date) >= dailyGoal
        ? `今天集滿 ${dailyGoal} 顆星，貼紙收集冊多了一張狐狸貼紙 🦊`
        : `今天有 ${starsOn(progress, summary.date)} 顆星。還想玩可以回首頁「玩一題」，集滿 ${dailyGoal} 顆就有貼紙。`}</p>
      <div class="actions">${button("progress", "查看家長進度", "primary")}</div>
    </div>
  </section>`;
}

function lockedReason(kind, availability) {
  const needs = availability.needs.join("、");
  if (kind === "contrast" && availability.pair) {
    return `週末學會 ${needs} 以後，就能比一比 ${availability.pair.join("／")}。`;
  }
  if (kind === "tone" && availability.blendsLeft) {
    return `再一次拼對 ${availability.blendsLeft} 題${needs ? `，並學會 ${needs}` : ""}，就能玩聲調。`;
  }
  if (needs) return `週末學會 ${needs} 以後就能玩。`;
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
    <p class="panel-copy">玩一題就可以結束。每一題都會記在家長進度的「小遊戲」，但不會算進「能自己念」；口頭認讀只看你在週末練習的記錄。</p>
  </section>`;
}

const toneNames = { 1: "一聲", 2: "二聲", 3: "三聲", 4: "四聲" };
const toneChoiceLabels = { 1: "一聲", 2: "二聲 ˊ", 3: "三聲 ˇ", 4: "四聲 ˋ" };

function syllablePrompt(question, state) {
  const { kind, prompt } = question;
  const replay = speakButton(prompt.speech, "再聽一次題目");
  const word = kind === "blend" ? `${prompt.word}的「${prompt.focus}」` : prompt.word;
  const parentLine = `<p class="parent-line">${canSpeak() ? "題目" : "請家長念"}：<strong>${word}</strong></p>`;
  if (kind === "tone") {
    return `<p class="question-text">聽一聽，是第幾聲？</p>${parentLine}${replay}
      <p class="tone-reading" aria-label="這一題的注音">${prompt.parts}</p>`;
  }
  const filled = state.outcome && state.outcome !== "skipped" ? question.steps.length : state.step;
  const slots = question.steps.map(({ target }, index) =>
    `<span class="blend-slot${index === filled ? " active" : ""}">${index < filled ? target : "•"}</span>`).join("");
  const instruction = filled === question.steps.length ? "拼起來念一遍。" : state.step === 0 ? "先點開頭的音。" : "再點下一個音。";
  return `<figure class="picture-card blend-picture">
      <img src="./${prompt.image}" alt="${prompt.imageAlt}" width="240" height="240">
    </figure>
    ${parentLine}${replay}
    <p class="question-text" role="status">${instruction}</p>
    <div class="blend-slots" role="group" aria-label="已拼好 ${filled} 個音，共 ${question.steps.length} 個">${slots}</div>`;
}

function questionPrompt(question, state) {
  const { prompt } = question;
  const holiday = practice?.holiday;
  if (prompt.speech) return syllablePrompt(question, state);
  if (question.kind === "picture") {
    return `<figure class="picture-card">
        <img src="./${prompt.image}" alt="${prompt.imageAlt}" width="240" height="240">
      </figure>
      ${canSpeak()
        ? `<p class="parent-line">題目：<strong>${prompt.word}的「${prompt.focus}」</strong></p>
          ${holiday ? "" : speakButton(pictureQuestionSpeech(prompt), "再聽一次題目")}`
        : `<p class="parent-line">請家長念：<strong>${prompt.word}的「${prompt.focus}」</strong></p>`}
      <p class="question-text">${prompt.ask}</p>`;
  }
  return `<p class="question-text">${prompt.label}</p>
    ${holiday ? "" : button("listen-question", icon("sound") + (question.kind === "contrast" ? "聽聲音" : "播放題目"), "game-speaker")}`;
}

function questionCue(state) {
  const { question } = state;
  const { prompt } = question;
  if (question.kind === "blend") {
    return `<div class="cue">${listenButton(question.steps[state.step].target, `聽第 ${state.step + 1} 個音`)}</div>`;
  }
  if (question.kind === "tone") {
    return `<div class="cue"><p class="panel-copy">一聲平平的，二聲往上，三聲先低再上來，四聲往下。</p>${speakButton(prompt.speech, "聽聽這個字")}</div>`;
  }
  if (question.kind === "picture") {
    return `<div class="cue">${button("listen", icon("sound") + prompt.cue, "soft", question.target)}</div>`;
  }
  if (question.kind === "listen" || question.kind === "bubble") {
    return `<div class="cue"><p class="cue-word">${prompt.cue}</p>${speakButton(prompt.cue, "聽線索")}</div>`;
  }
  return `<div class="cue"><p class="panel-copy">${prompt.cue}</p></div>`;
}

function questionResult(question) {
  if (question.prompt.speech) {
    const { prompt } = question;
    return {
      sayIt: `<div class="say-it">
        <p class="say-it-title">換你大聲念 <span class="say-symbol">${prompt.reading}</span></p>
        ${speakButton(question.kind === "blend" ? prompt.focus : prompt.speech, "聽完整發音")}
      </div>`,
      extras: "",
    };
  }
  const card = cardBySymbol[question.target];
  const picture = question.kind === "picture";
  const word = picture ? `${question.prompt.word}的${question.prompt.focus}` : card.word;
  const reading = picture ? question.prompt.reading : card.reading;
  const compare = question.kind === "contrast"
    ? `<div class="actions compare" aria-label="比一比兩個音">${question.prompt.pair.map(symbol => listenButton(symbol, "聽 " + symbol)).join("")}</div>`
    : "";
  const sayIt = `<div class="say-it">
      <p class="say-it-title">換你大聲念：<span class="say-symbol">${card.symbol}</span></p>
      <p class="panel-copy">念完再聽示範，比比看像不像。</p>
      ${listenButton(card.symbol, "聽示範比比看")}
    </div>`;
  return { sayIt, extras: `<div class="cue"><p class="cue-word">${word}</p><p class="reading">${reading}</p>${speakButton(word)}</div>${compare}` };
}

/** 答完之後要按的下一步：週末練習的小遊戲是「下一題／看今天的成果」，平常是「再玩一題」。 */
function nextPracticeAction() {
  if (practice.holiday) return "holiday-next";
  if (!practice.round) return "next-question";
  return practice.round.index + 1 < roundSize ? "round-next" : "round-end";
}

const praises = ["找到了！", "答對了！", "好厲害！", "你聽得好仔細！"];

function resultCaption(state, earned) {
  const { question } = state;
  const target = question.kind === "tone" ? toneNames[question.answer] : question.steps ? question.prompt.reading : question.target;
  if (state.outcome === "shown") return "答案是 " + target + "，下次再找找看。";
  const firstPraise = { hunt: "找到寶物了！", trace: "描得好漂亮！" }[question.kind] ?? praises[starsOn(progress, today()) % praises.length];
  const praise = state.outcome === "hint" ? (question.kind === "hunt" ? "看了提示也找到了！" : "再想一次就找到了！") : firstPraise;
  if (!earned) return praise + "就是 " + target;
  const count = starsOn(progress, today());
  if (count === dailyGoal) return `${praise}就是 ${target}。集滿 ${dailyGoal} 顆星，拿到今天的狐狸貼紙 🦊`;
  return `${praise}就是 ${target}。得到一顆星 ★`;
}

function questionView() {
  const { kind, state, cueVisible, audioError, earned, round, holiday: stage } = practice;
  const question = state.question;
  const todayStars = starsOn(progress, today());
  const stars = `今天的星星 <span class="mini-stars" aria-label="${todayStars} / ${dailyGoal} 顆">${starMeter(todayStars)}</span>`;
  const done = state.outcome !== null;
  const caption = done
    ? resultCaption(state, earned)
    : state.misses.length ? practiceRetrySpeech(question, state.step ?? 0) : "";
  const part = question.steps?.[state.step];
  const choices = part?.choices ?? question.choices;
  const correct = part?.target ?? question.answer ?? question.target;
  const options = choices.map((symbol, index) => {
    const missed = state.misses.includes(symbol);
    const shape = kind === "tone" ? "tone-option" : kind === "bubble" ? "bubble" : "";
    return `<button type="button" class="button game-option ${shape} ${done && symbol === correct ? "correct" : ""} ${missed ? "missed" : ""}"
      data-action="guess" data-value="${symbol}" style="--i: ${index}" ${done || missed ? "disabled" : ""}>${kind === "tone" ? toneChoiceLabels[symbol] : symbol}</button>`;
  }).join("");
  const helpers = !done && state.misses.length
    ? `${cueVisible ? questionCue(state) : ""}
      <div class="actions">${state.misses.length > 1 && canSpeak() ? button("retry-hint", icon("sound") + "再聽提示", "soft button-speak") : ""}${cueVisible ? "" : button("cue", "一起找找看", "soft")}${button("show-answer", "看看答案")}</div>`
    : "";
  return `<section class="activity">
    ${stage
      ? holidayStageHeader(practiceModes[kind].title, stage, "")
      : round
        ? activityHeader(practiceModes[kind].title, `週末練習 · 小遊戲 ${round.index + 1} / ${roundSize} · ${stars}`, "直接看成果", "round-end")
        : activityHeader(practiceModes[kind].title, `玩一題 · ${stars}`)}
    ${!stage && round ? stepBar(round.index + 1, roundSize, "題") : ""}
    <div class="panel exercise-panel ${done && earned ? "celebrate" : ""}">
      ${stage && !done ? button("holiday-replay", icon("sound") + "再聽一次", "soft button-speak holiday-replay") + holidayAudioStatus() : ""}
      ${kind === "hunt" ? huntBody(question, cueVisible, done, caption, audioError) : kind === "trace" ? traceBody(question, done, caption, audioError) : `
      ${questionPrompt(question, state)}
      ${audioErrorNotice(audioError)}
      <div class="game-options ${kind === "bubble" ? "bubble-sky" : ""}" style="--option-count: ${choices.length}">${options}</div>
      <p class="game-message" role="status">${caption}</p>
      ${helpers}`}
      ${done ? (({ sayIt, extras }) => `${sayIt}<div class="actions next-row">${stage
          ? holidayNextButton()
          : round
            ? (round.index + 1 < roundSize ? button("round-next", "下一題", "primary button-large") : button("round-end", "看今天的成果", "primary button-large"))
            : button("next-question", "再玩一題", "primary button-large") + button("choose", "換玩法") + button("home", "完成")}</div>${extras}`)(questionResult(question))
        : `<div class="actions skip-row">${button("skip", stage ? '⏭️ 跳過這題' : "跳過這題", "outline")}</div>`}
    </div>
  </section>`;
}

// 家裡尋寶：孩子把東西拿來，大人確認名字開頭的音對了就按「找到了」。
// 聽音失敗時顯示共用提示；提示有沒有展開（cueVisible）和是否已找到都不受影響。
function huntBody(question, cueVisible, done, caption, audioError) {
  const symbol = question.target;
  const ideas = question.prompt.ideas;
  const said = ideas.map(idea => idea.replace(/（.*?）/g, "")).join("、");
  return `<div class="big-symbol hunt-symbol">${symbol}</div>
    <p class="question-text">去家裡找一樣東西，名字開頭是「${symbol}」的音，拿來給大人看！${practice.holiday ? "找不到也可以說一個詞。" : ""}</p>
    <div class="actions">${listenButton(symbol, `聽 ${symbol} 的聲音`)}</div>
    ${audioErrorNotice(audioError)}
    ${cueVisible || done ? `<div class="cue"><p class="panel-copy">可以找找看：</p><p class="cue-word hunt-ideas">${ideas.join("、")}</p>
      ${speakButton("可以找找看：" + said, "念給我聽")}</div>` : ""}
    ${done ? `<p class="game-message" role="status">${caption}</p>` : `<p class="parent-line">大人確認：${practice.holiday ? "找到的東西或說出的詞" : "東西名字"}，第一個音是 ${symbol}，就按「找到了」。</p>
    <div class="actions">${!done ? button("hunt-found", practice.holiday ? "🙌 找到了／我說了" : "找到了！", "primary button-large") : ""}${cueVisible ? "" : button("cue", "想不到，給點提示", "soft")}</div>`}`;
}

// 描注音：淺色的字當底，孩子用手指描；描得夠完整就完成。筆順不檢查，請照課本教。
const traceGoal = 0.82;
const traceSpillLimit = 0.3;
const traceInkWidth = 0.075;

// 聲音播放失敗時的提示：請大人念、再試一次或換一題。
function audioErrorNotice(audioError) {
  return audioError ? `<div class="audio-error" role="alert">
        <p>聲音沒有播出來，可以請大人念一次。</p>
        <div class="actions">${button("retry-audio", "再試一次", "soft")}${button("swap-question", "換一題")}</div>
      </div>` : "";
}

// 聽音失敗跳出提示時畫面會重繪：已描好的筆畫、進度條和訊息都留在 practice.trace，不會被清掉或判分。
function traceBody(question, done, caption, audioError) {
  const symbol = question.target;
  return `<p class="question-text">用手指照著淺色的「${symbol}」描一遍。</p>
    <div class="actions">${listenButton(symbol, `聽 ${symbol} 的聲音`)}${done ? "" : button("trace-clear", "擦掉重寫", "soft")}</div>
    ${audioErrorNotice(audioError)}
    <div class="trace-pad ${done ? "done" : ""}"><canvas class="trace-canvas" role="img" aria-label="描寫 ${symbol} 的地方"></canvas></div>
    <progress class="trace-meter" max="100" value="${done ? 100 : practice.trace.meter}" aria-label="描了多少"></progress>
    <p class="game-message trace-message" role="status">${done ? caption : practice.trace.message ?? ""}</p>
    ${practice.holiday && !done ? `<div class="actions">${button("holiday-trace-help", "🤝 大人確認完成", "soft")}</div>` : ""}
    ${done ? "" : `<p class="panel-copy">筆順請照課本或老師教的順序；這裡只看有沒有把整個字描完整。</p>`}`;
}

function glyphBox(ctx, symbol, size) {
  const family = getComputedStyle(document.body).fontFamily;
  ctx.font = `700 100px ${family}`;
  const probe = ctx.measureText(symbol);
  const extent = Math.max(probe.actualBoundingBoxLeft + probe.actualBoundingBoxRight,
    probe.actualBoundingBoxAscent + probe.actualBoundingBoxDescent) || 70;
  const fontSize = 100 * size * 0.66 / extent;
  ctx.font = `700 ${fontSize}px ${family}`;
  const m = ctx.measureText(symbol);
  const width = m.actualBoundingBoxLeft + m.actualBoundingBoxRight;
  const height = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
  return { x: (size - width) / 2 + m.actualBoundingBoxLeft, y: (size - height) / 2 + m.actualBoundingBoxAscent };
}

function drawGlyph(ctx, symbol, size, color, outline) {
  ctx.save();
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  const { x, y } = glyphBox(ctx, symbol, size);
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineJoin = "round";
  ctx.lineWidth = outline;
  ctx.fillText(symbol, x, y);
  if (outline) ctx.strokeText(symbol, x, y);
  ctx.restore();
}

function drawInk(ctx, strokes, size, width, color) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = width;
  for (const stroke of strokes) {
    ctx.beginPath();
    stroke.forEach(([x, y], i) => (i ? ctx.lineTo(x * size, y * size) : ctx.moveTo(x * size, y * size)));
    if (stroke.length === 1) ctx.lineTo(stroke[0][0] * size + 0.1, stroke[0][1] * size);
    ctx.stroke();
  }
  ctx.restore();
}

// 覆蓋率用略寬的筆跡計算，畫到字外的比例仍用畫面上的筆跡。
function traceMasks(symbol, strokes) {
  const size = 96;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const read = () => {
    const data = ctx.getImageData(0, 0, size, size).data;
    const mask = new Uint8Array(size * size);
    for (let i = 0; i < mask.length; i += 1) mask[i] = data[i * 4 + 3] > 40 ? 1 : 0;
    ctx.clearRect(0, 0, size, size);
    return mask;
  };
  drawGlyph(ctx, symbol, size, "#000", size * 0.025);
  const guide = read();
  drawGlyph(ctx, symbol, size, "#000", size * 0.16);
  const allowed = read();
  drawInk(ctx, strokes, size, size * traceInkWidth, "#000");
  const ink = read();
  drawInk(ctx, strokes, size, size * 0.125, "#000");
  return { guide, allowed, ink, coverageInk: read() };
}

function mountTrace() {
  const canvas = app.querySelector(".trace-canvas");
  if (!canvas) return;
  const symbol = practice.state.question.target;
  const trace = practice.trace;
  // 畫布重建時（例如聲音播放失敗跳出提示），舊畫布上沒畫完的半筆丟掉，完成的筆畫保留。
  if (trace.input.active !== null) ({ input: trace.input, strokes: trace.strokes } = traceInput(trace.input, trace.strokes, { type: "cancel", id: trace.input.active }));
  const size = canvas.clientWidth || 300;
  const ratio = window.devicePixelRatio || 1;
  canvas.width = canvas.height = Math.round(size * ratio);
  const ctx = canvas.getContext("2d");
  ctx.scale(ratio, ratio);
  const paint = () => {
    ctx.clearRect(0, 0, size, size);
    drawGlyph(ctx, symbol, size, "#e3dbef", size * 0.025);
    drawInk(ctx, trace.strokes, size, size * traceInkWidth, practice.state.outcome ? "#4f9a6a" : "#6139ac");
  };
  paint();
  if (practice.state.outcome !== null) return;
  const point = event => {
    const box = canvas.getBoundingClientRect();
    return [Math.min(1, Math.max(0, (event.clientX - box.left) / box.width)),
      Math.min(1, Math.max(0, (event.clientY - box.top) / box.height))];
  };
  // 一次只跟一根手指（或一支觸控筆）：其他手指按下、移動、抬起都不理，見 fun.js 的 traceInput。
  const handle = type => event => {
    if (type !== "cancel") event.preventDefault();
    // 已經換題、擦掉重寫或畫布被換掉：這個舊畫布的事件不再算。
    if (practice?.trace !== trace || !canvas.isConnected || practice.state.outcome !== null) return;
    if (type === "down" && event.button > 0) return;
    const result = traceInput(trace.input, trace.strokes, {
      type, id: event.pointerId, pointerType: event.pointerType, isPrimary: event.isPrimary,
      point: type === "cancel" ? null : point(event),
    });
    if (!result.effect) return;
    trace.input = result.input;
    trace.strokes = result.strokes;
    if (result.effect === "start") {
      try { canvas.setPointerCapture?.(event.pointerId); } catch { /* 拿不到捕捉也照樣畫，抬起時一樣判分 */ }
    }
    paint();
    if (result.effect === "score") checkTrace();
  };
  canvas.addEventListener("pointerdown", handle("down"));
  canvas.addEventListener("pointermove", handle("move"));
  canvas.addEventListener("pointerup", handle("up"));
  // 系統取消或失去捕捉：只丟掉正在畫的半筆，不判分。正常抬起後的失去捕捉會被忽略。
  canvas.addEventListener("pointercancel", handle("cancel"));
  canvas.addEventListener("lostpointercapture", handle("cancel"));
}

function checkTrace() {
  const { question } = practice.state;
  const score = traceScore(traceMasks(question.target, practice.trace.strokes), { cover: traceGoal, spill: traceSpillLimit });
  if (score.passed) {
    practice.state = solveQuestion(practice.state);
    completePractice();
    return;
  }
  const tooFarOutside = score.outside > traceSpillLimit;
  practice.trace.message = tooFarOutside
    ? "有些地方描到外面了，按「擦掉重寫」再試一次。"
    : "很好，繼續把整個字描完！";
  // 過關才顯示滿格，畫到外面太多時留出更明顯的差距。
  practice.trace.meter = Math.min(tooFarOutside ? 90 : 99, Math.round(100 * score.coverage / traceGoal));
  const meter = app.querySelector(".trace-meter");
  if (meter) meter.value = practice.trace.meter;
  const message = app.querySelector(".trace-message");
  if (message) message.textContent = practice.trace.message;
}

// ---- 翻牌配對 ----

function memoryMessage(state) {
  if (state.last === "match") {
    const card = state.cards[state.matched.at(-1)];
    const picture = state.cards.find(item => item.symbol === card.symbol && item.face === "picture");
    return `找到一對！${picture.word}的${picture.focus}，就是 ${card.symbol}。`;
  }
  if (state.last === "miss") return "不是一對，記住它們在哪裡，等一下再來找！";
  return "翻開兩張牌，把注音和圖配成一對。";
}

function memoryView() {
  const { state, done, earned, justOpened } = memoryPlay;
  const todayStars = starsOn(progress, today());
  const stars = `今天的星星 <span class="mini-stars" aria-label="${todayStars} / ${dailyGoal} 顆">${starMeter(todayStars)}</span>`;
  const pairs = state.matched.length / 2;
  const total = state.cards.length / 2;
  const cards = state.cards.map((card, i) => {
    const matched = state.matched.includes(i);
    const up = matched || state.open.includes(i);
    const face = card.face === "symbol"
      ? `<span class="memory-symbol">${card.symbol}</span>`
      : `<img src="./${card.image}" alt="" width="120" height="120"><span class="memory-word">${card.word}</span>`;
    const label = up ? (card.face === "symbol" ? `注音 ${card.symbol}` : card.word) : `第 ${i + 1} 張牌，還沒翻開`;
    return `<button type="button" class="memory-card ${up ? "up" : ""} ${matched ? "matched" : ""} ${justOpened === i ? "flip-in" : ""}"
      data-action="memory-flip" data-value="${i}" aria-label="${label}" ${matched || done ? "disabled" : ""}>
      ${up ? face : '<span class="memory-back" aria-hidden="true">?</span>'}</button>`;
  }).join("");
  const doneCopy = !earned ? "全部配對完成！"
    : todayStars === dailyGoal ? `全部配對完成！集滿 ${dailyGoal} 顆星，拿到今天的狐狸貼紙 🦊` : "全部配對完成！得到一顆星 ★";
  return `<section class="activity">
    ${activityHeader("翻牌配對", `配好 ${pairs} / ${total} 對 · ${stars}`)}
    <div class="panel exercise-panel memory-panel ${done ? "celebrate" : ""}">
      <p class="game-message" role="status">${done ? doneCopy : memoryMessage(state)}</p>
      <div class="memory-grid">${cards}</div>
      ${done ? `<div class="actions next-row">${button("memory-again", "再玩一局", "primary button-large")}${button("choose", "換玩法")}${button("home", "完成")}</div>`
        : '<p class="panel-copy">翻到注音會播那個音，翻到圖會念出名字。</p>'}
    </div>
  </section>`;
}

function startMemoryGame() {
  clearTimeout(memoryTimer);
  const question = makeQuestion(progress, { kind: "memory", day: today() });
  if (!question) return open("choose");
  memoryPlay = { state: newMemory(question.cards), done: false, earned: false, justOpened: null };
  open("memory");
  speak("翻開兩張牌，把注音和圖配成一對。", 200);
}

function flipMemoryCard(value) {
  const index = Number(value);
  const before = memoryPlay.state;
  const after = flipMemory(before, index);
  if (after === before) return;
  clearTimeout(memoryTimer);
  memoryPlay.state = after;
  memoryPlay.justOpened = index;
  const card = after.cards[index];
  if (after.last === "match") {
    playChime();
    speak(memoryMessage(after), 350);
  } else if (card.face === "symbol") {
    listen(card.symbol);
  } else {
    speak(card.word);
  }
  if (memoryDone(after)) return finishMemory();
  render();
  focusButton("memory-flip", String(index));
  // 翻錯的兩張留 1.6 秒給他記位置，再自己蓋回去。
  if (after.last === "miss") {
    memoryTimer = setTimeout(() => {
      if (screen !== "memory" || memoryPlay?.state !== after) return;
      memoryPlay.state = closeMemory(after);
      memoryPlay.justOpened = null;
      render();
      focusButton("memory-flip", String(index));
    }, 1600);
  }
}

function finishMemory() {
  const day = today();
  for (const { symbol, outcome } of memoryResults(memoryPlay.state)) {
    recordPractice(progress, { kind: "memory", target: symbol, outcome, day, star: false });
  }
  memoryPlay.earned = awardStar(progress, day);
  memoryPlay.done = true;
  save();
  render();
  revealButton("memory-again");
  speak("全部配對完成！", 1200);
}

// ---- 數學小遊戲 ----

function frameLabel(fact) {
  if (fact.type === "missing") {
    if (fact.op === "add") {
      return fact.blank === "second"
        ? `十格框：${fact.a} 個紅點，虛線圈是還要再加的`
        : `十格框：${fact.b} 個藍點，虛線圈是原本就有的`;
    }
    return fact.blank === "second"
      ? `十格框：剩下 ${fact.result} 個，打叉的是拿走的`
      : `十格框：剩下 ${fact.result} 個，加上拿走的 ${fact.b} 個`;
  }
  if (fact.type === "add") return `十格框：${fact.a} 個紅點和 ${fact.b} 個藍點`;
  if (fact.type === "sub") return `十格框：${fact.a} 個點，其中 ${fact.b} 個被拿走`;
  return `十格框：${fact.a} 個點`;
}

// 十格框：上下兩排、一排 5 格。數一數時在要數的點上標 1、2、3……
function tenFrame(fact, counting, coaching = false) {
  let n = 0;
  const cells = frameCells(fact).map(cell => {
    const counted = counting && countedKinds(fact).includes(cell);
    return `<span class="frame-cell ${cell}${counted ? " counted" : ""}${coaching && counted ? " coach-target" : ""}">${counted ? `<b>${++n}</b>` : ""}</span>`;
  }).join("");
  return `<div class="ten-frame" role="img" aria-label="${frameLabel(fact)}">${cells}</div>`;
}

function guidedTenFrame(fact, { targets, counted, next }) {
  const cells = frameCells(fact).map((cell, index) => {
    if (!targets.includes(index)) return `<span class="frame-cell ${cell}" aria-hidden="true"></span>`;
    const number = counted.indexOf(index) + 1;
    if (number) return `<span class="frame-cell ${cell} counted"><b>${number}</b></span>`;
    const first = index === next;
    return `<button type="button" class="frame-cell ${cell} count-guide-cell${first ? " count-guide-next" : ""}"
      data-action="math-count-cell" data-value="${index}" aria-label="${first ? "從這格繼續數" : "數第 " + (index + 1) + " 格"}"></button>`;
  }).join("");
  const status = next === undefined ? `共 ${counted.length} 個` : counted.length ? `數到 ${counted.length}` : "從亮起的點開始數";
  return `<div class="ten-frame" role="group" aria-label="點一下數一個">${cells}</div>
    <p class="count-guide-status" role="status">${status}</p>`;
}

const mathPraises = ["答對了！", "好厲害！", "算對了！"];

function mathCaption(state) {
  const { fact, outcome } = state;
  if (outcome === "shown") return `答案是 ${fact.answer}。一起數一數：${mathAnswerSpeech(fact)}`;
  if (outcome === "hint") return "數一數就找到了！" + mathAnswerSpeech(fact);
  return mathPraises[(mathPlay?.results.length ?? 0) % mathPraises.length] + mathAnswerSpeech(fact);
}

function mathHomeView() {
  const tiles = mathLevels.map((level, i) => {
    const name = `第 ${i + 1} 關 · ${level.title}`;
    if (i > math.unlocked) {
      return `<div class="mode-tile locked"><strong>${name}</strong><span>${level.goal}</span>
        <span class="locked-note">過了前一關就會打開。</span></div>`;
    }
    const tag = i === math.level ? "現在這關" : i < math.unlocked && levelMastery(math, i).answered ? "已過關 ⭐" : "已打開";
    return `<button class="mode-tile ${i === math.level ? "current" : ""}" type="button" data-action="math-level" data-value="${i}">
      <strong>${name}</strong><span>${level.goal}</span><span class="level-tag">${tag}</span></button>`;
  }).join("");
  const played = mathRoundsOn(math, today());
  return `<section class="activity">
    ${activityHeader("數學小遊戲", "10 以內的加減・認識時鐘")}
    <div class="panel math-start">
      <p class="question-text">第 ${math.level + 1} 關：${mathLevels[math.level].title}</p>
      <p class="panel-copy">一回合 ${mathRoundSize} 題，大約 3 分鐘。${played ? `今天已經玩了 ${played} 回合。` : ""}</p>
      <div class="actions">${button("holiday", icon("play") + holidayEntryLabel("math"), "primary button-large", "math")}${button("math-start", "自由玩數學")}</div>
    </div>
    <div class="extra-tiles">
      <button class="mode-tile clock-tile" type="button" data-action="holiday" data-value="clock">
        <strong>🕒 ${holidayEntryLabel("clock")}</strong><span>看時鐘、認整點和半點。</span>
      </button>
      <button class="mode-tile story-tile" type="button" data-action="math-story">
        <strong>草莓故事題</strong><span>動手放進、吃掉草莓，數數盤子裡有幾顆。</span>
      </button>
      <button class="mode-tile shop-tile" type="button" data-action="shop-start">
        <strong>小商店</strong><span>用 1 元和 5 元買東西，剛好付對錢。</span>
      </button>
    </div>
    <div class="mode-list">${tiles}</div>
    <p class="panel-copy">一回合裡這一關的題目全部一次答對，就會打開下一關；最近 6 題有 5 題一次答對也可以。已經打開的關卡都可以點進去玩。</p>
  </section>`;
}


function clockDemoView() {
  return `<section class="activity">
    ${activityHeader("🕒 認識時鐘", "先看一看，不計分", "⏸️ 先休息")}
    <div class="panel exercise-panel clock-panel">
      <div class="clock-legend"><span><i class="clock-legend-hour"></i> 短針／小時</span><span><i class="clock-legend-minute"></i> 長針／分鐘</span></div>
      <div class="clock-demo-pair">
        ${[{hour: 3, minute: 0}, {hour: 3, minute: 30}].map(time => `<div class="clock-example">
          ${dialSvg(time, true)}<strong class="clock-digital">${clockText(time)}</strong>
          <span>${time.minute === 0 ? "三點整" : "三點半"}</span>
          <span class="clock-small-note">${time.minute === 0 ? "長針指 12" : "長針指 6，短針在 3 和 4 中間"}</span>
        </div>`).join("")}
      </div>
      <div class="actions">${button("clock-begin", icon("play") + "開始玩", "primary button-large")}</div>
    </div>
  </section>`;
}

function clockView() {
  const { state, holiday: stage } = clockPlay;
  const { question, misses, outcome } = state;
  const { time, options } = question;
  const toDial = time.mode === "digital";
  const done = Boolean(outcome);
  const renderTime = (value, dial, hint = false) => dial ? dialSvg(value, hint) : `<strong class="clock-digital">${clockText(value)}</strong>`;
  const optionsHtml = options.map(option => {
    const key = clockKey(option);
    const correct = done && key === question.answer;
    const wrong = misses.includes(key);
    return `<button type="button" class="clock-choice${correct ? " clock-correct" : ""}${wrong ? " clock-missed" : ""}" data-action="clock-answer" data-value="${key}" aria-label="${clockText(option)}" ${done || wrong ? "disabled" : ""}>
      ${renderTime(option, toDial, done && correct)}
      ${correct ? '<span class="clock-mark" aria-hidden="true">✓</span>' : wrong ? '<span class="clock-mark" aria-hidden="true">×</span>' : ""}
    </button>`;
  }).join("");
  const guide = time.minute === 0 ? "長針在 12，短針指著 " + time.hour + "。" : "長針在 6，短針在 " + time.hour + " 和 " + (time.hour % 12 + 1) + " 中間。";
  return `<section class="activity">
    ${holidayStageHeader("🕒 看時鐘", stage, "")}
    <div class="panel exercise-panel clock-panel">
      <div class="clock-steps" aria-hidden="true">${Array.from({length: stage.count}, (_, i) => `<i class="${i < stage.questionIndex || (done && i === stage.questionIndex) ? "done" : i === stage.questionIndex ? "current" : ""}"></i>`).join("")}</div>
      <div class="clock-legend"><span><i class="clock-legend-hour"></i> 短針</span><span><i class="clock-legend-minute"></i> 長針</span></div>
      <div class="clock-question">${renderTime(time, !toDial, misses.length > 0)}</div>
      <p class="clock-direction" aria-hidden="true">👇</p>
      <div class="clock-options" role="group" aria-label="找出一樣的時間">${optionsHtml}</div>
      <p class="game-message" role="status">${done ? (outcome === "shown" ? "看看正確的時間：" : "找到了！") + clockText(time) : misses.length ? "再看一下短針和長針。" : "找出一樣的時間"}</p>
      ${misses.length ? `<p class="panel-copy">${guide}</p>` : ""}
      <div class="actions">${done ? holidayNextButton() : button("clock-demo-back", "👀 再看示範", "soft")}</div>
    </div>
  </section>`;
}

function storyPlate(state, counting, coaching = false) {
  const { fact, moved, outcome } = state;
  const ready = storyReady(state);
  const adding = fact.type === "add";
  let number = 0;
  const berries = Array.from({ length: storySlots(fact) }, (_, index) => {
    const touched = moved.includes(index);
    // 吃掉題：點過的變成空盤；放進題：前 a 格本來就有，後面的空位點了才放進草莓。
    const fixed = adding && index < fact.a;
    const berry = adding ? fixed || touched : !touched;
    const counted = berry && counting;
    const label = fixed ? `原本的第 ${index + 1} 顆草莓` : adding ? (touched ? "放進去的草莓" : "空位") : `第 ${index + 1} 顆草莓`;
    const art = berry ? "🍓" : adding ? "＋" : "✓";
    return `<button class="story-berry ${berry ? "" : "gone"} ${adding && touched ? "added" : ""}${coaching && counted ? " coach-target" : ""}" type="button" data-action="story-berry" data-value="${index}"
        aria-pressed="${touched}" aria-label="${label}" ${outcome || fixed || (ready && !touched) ? "disabled" : ""}>
        <span class="berry-art" aria-hidden="true">${art}</span>${counted ? `<b aria-hidden="true">${++number}</b>` : ""}
      </button>`;
  }).join("");
  const left = fact.b - moved.length;
  const instructions = adding
    ? (ready ? `放進了 ${fact.b} 顆，數數看現在有幾顆。` : `再點 ${left} 個空位，放進草莓。`)
    : (ready ? `吃掉了 ${fact.b} 顆，數數看還剩幾顆。` : `再點 ${left} 顆草莓，把它們吃掉。`);
  const undo = adding ? "點放進去的草莓，可以拿回來。" : "點已吃掉的位置，可以放回那顆草莓。";
  return `<div class="story-board">
      <p class="story-instruction" role="status">${instructions}</p>
      <div class="story-plate" role="group" aria-label="草莓盤子">${berries}</div>
      ${counting && !outcome ? `<p class="sr-only" role="status">一起數，盤子裡有 ${number} 顆草莓。</p>` : ""}
      ${outcome ? "" : `<p class="panel-copy">${undo}</p>`}
    </div>`;
}

function mathQuestionView() {
  const { facts, index, state, holiday: stage } = mathPlay;
  const { fact } = state;
  const done = state.outcome !== null;
  const hint = mathHintVisible(state);
  const coaching = Boolean(stage && hint && !done);
  const countGuide = stage ? mathCountGuide(state) : null;
  const ready = storyReady(state);
  // 要找的那個數用框框標出來；答完換成答案。
  const blank = "";
  const equation = equationText(fact, blank)
    .replace(blank, `<span class="math-blank ${done ? "filled" : ""}">${done ? fact.answer : "?"}</span>`);
  // 1～5、6～10 兩排，對齊十格框；0 放在最後一排。草莓題是 0～4、5～9 兩排。
  const keys = (fact.story ? storyPad(fact) : answerPad(fact.level).sort((a, b) => (a || 11) - (b || 11))).map(n => {
    const missed = state.misses.includes(n);
    const correct = done && n === fact.answer;
    return `<button type="button" class="button math-key ${n === 0 && !fact.story ? "zero" : ""} ${correct ? "correct" : ""} ${missed ? "missed" : ""}"
      data-action="math-answer" data-value="${n}" aria-label="${n}" ${done || missed ? "disabled" : ""}>${n}${stage && fact.type === "count" ? `<span class="holiday-dots" aria-hidden="true">${"●".repeat(n)}</span>` : ""}</button>`;
  }).join("");
  const caption = done ? mathCaption(state) : !stage && state.misses.length ? "我們一起數一數，再選一次。" : "";
  const review = !fact.story && fact.level < math.level ? " · 複習" : "";
  const title = fact.story ? "草莓故事題" : mathLevels[fact.level].title;
  return `<section class="activity">
    ${holidayStageHeader(title, stage, activityHeader(title, `數學 · 第 ${index + 1} / ${facts.length} 題${review}`, "回數學", "math") + stepBar(index + 1, facts.length, "題"))}
    <div class="panel exercise-panel math-panel ${fact.story ? "story-panel" : ""} ${ready ? "split" : ""} ${done && state.outcome !== "shown" ? "celebrate" : ""}">
      <div class="math-side math-question">
      <p class="question-text">${mathQuestionSpeech(fact)}</p>
      ${stage ? button("holiday-replay", icon("sound") + "再聽一次", "soft button-speak holiday-replay") + holidayAudioStatus() : speakButton(mathQuestionSpeech(fact), "再聽一次題目")}
      ${coaching && !countGuide ? `<p class="math-coach" role="status">${mathCoaching(fact)}</p>` : ""}
      ${countGuide ? guidedTenFrame(fact, countGuide) : fact.story ? storyPlate(state, hint || done, coaching)
        : !fact.bare || hint ? tenFrame(fact, hint || done, coaching) : ""}
      ${equation && (!fact.story || done) ? `<p class="math-equation ${fact.bare ? "big" : ""}">${equation}</p>` : ""}
      </div>
      <div class="math-side math-answer">
      ${done ? `<div class="math-result">
        <p class="game-message" role="status">${caption}</p>
        <div class="actions">${stage ? holidayNextButton() : index + 1 < facts.length ? button("math-next", "下一題", "primary button-large") : button("math-finish", "看成績", "primary button-large")}</div>
      </div>` : ""}
      ${ready ? `<div class="math-pad">${keys}</div>` : ""}
      ${ready && !done ? `<p class="game-message" role="status">${caption}</p>` : ""}
      ${hint || done || !ready ? "" : `<div class="actions skip-row">${button("math-hint", fact.bare ? "畫點點幫忙" : "一起數一數", "soft")}</div>`}
      ${stage && !done ? `<div class="actions skip-row">${button("holiday-math-skip", "跳過這題")}</div>` : ""}
      </div>
    </div>
  </section>`;
}

function mathDoneView() {
  const { results, leveledUp, level, story, shop } = mathResult;
  const extra = story || shop;
  const first = results.filter(item => item.outcome === "first").length;
  const stars = results.map(item =>
    `<span class="star ${item.outcome === "first" ? "on" : item.outcome === "hint" ? "half" : ""}" aria-hidden="true">★</span>`).join("");
  const mastery = levelMastery(math, math.level);
  const next = !extra && !leveledUp && math.level === math.unlocked && math.level < mathLevels.length - 1
    ? `<p class="panel-copy">再玩一回合，這一關的題目全部一次答對，就會打開下一關。（最近 6 題有 5 題一次答對也可以，現在是 ${mastery.answered} 題裡對 ${mastery.first} 題。）</p>` : "";
  const copy = leveledUp ? `打開第 ${level + 1} 關「${mathLevels[level].title}」！`
    : first === results.length ? (shop ? "每一樣都一次付對錢！" : "全部一次就答對！")
      : `一次就答對 ${first} 題。${extra ? "" : "答錯的題目下次會再出現。"}`;
  return `<section class="activity">
    ${activityHeader(leveledUp ? "升級了！" : "這回合完成！", story ? "草莓故事題" : shop ? "小商店" : "數學小遊戲")}
    <div class="panel exercise-panel compact ${leveledUp ? "celebrate" : ""}">
      <p class="stars math-stars" aria-label="一次答對 ${first} / ${results.length} 題">${stars}</p>
      <p class="question-text game-message">${copy}</p>
      ${next}
      <div class="actions">${button(story ? "math-story" : shop ? "shop-start" : "math-start", icon("play") + "再玩一回合", "primary")}${button("math", "回數學")}${button("home", "完成")}</div>
    </div>
  </section>`;
}

// ---- 數學小商店 ----

function coinsText(coins) {
  const fives = coins.filter(coin => coin === 5).length;
  const ones = coins.filter(coin => coin === 1).length;
  return [fives ? `5 元 ${fives} 個` : "", ones ? `1 元 ${ones} 個` : ""].filter(Boolean).join("、");
}

function shopCaption(state) {
  const { item, outcome, feedback, tray } = state;
  if (outcome === "shown") return `店員幫你算：${item.price} 元可以給 ${coinsText(tray)}。`;
  if (outcome === "hint") return `買到了！${item.price} 元剛剛好。`;
  if (outcome === "first") return `買到${item.name}了！${coinsText(tray)}，剛好 ${item.price} 元。`;
  if (feedback === "much") return "給太多了，點盤子上的錢拿回來一些。";
  if (feedback === "little") return "還不夠喔，再放一些錢。";
  return "";
}

function shopView() {
  const { items, index, state, holiday: stage } = shopPlay;
  const { item, tray, outcome, helped, misses } = state;
  const done = outcome !== null;
  const total = trayTotal(state);
  const counting = helped || misses > 0 || done;
  const coach = stage && counting && !done ? shopCoaching(state) : null;
  const trayCoins = tray.map((coin, i) =>
    `<button type="button" class="coin coin-${coin}${coach?.index === i ? " coach-coin" : ""}" data-action="shop-remove" data-value="${i}" aria-label="拿回 ${coin} 元" ${done ? "disabled" : ""}>${coin}</button>`).join("");
  const purse = state.coins.map(coin =>
    `<button type="button" class="coin coin-${coin} purse-coin${coach?.coin === coin ? " coach-coin" : ""}" data-action="shop-coin" data-value="${coin}" aria-label="放 ${coin} 元" ${done || total + coin > 10 ? "disabled" : ""}>${coin}<small>元</small></button>`).join("");
  const caption = coach ? "" : shopCaption(state);
  return `<section class="activity">
    ${holidayStageHeader("小商店", stage, activityHeader("小商店", `數學 · 第 ${index + 1} / ${items.length} 樣`, "回數學", "math") + stepBar(index + 1, items.length, "樣"))}
    <div class="panel exercise-panel shop-panel ${done && outcome !== "shown" ? "celebrate" : ""}">
      <div class="shop-item">
        <span class="shop-icon" aria-hidden="true">${item.icon}</span>
        <p class="shop-name">${item.name}</p>
        <p class="price-tag">${item.price} 元</p>
        ${stage ? button("holiday-replay", icon("sound") + "再聽一次", "soft button-speak holiday-replay") + holidayAudioStatus() : speakButton(shopSpeech(item), "再聽一次")}
      </div>
      <div class="shop-counter">
      <div class="shop-tray ${trayCoins ? "" : "empty"}" role="group" aria-label="付錢的盤子">${trayCoins || "把錢放到這裡"}</div>
      ${coach ? `<p class="math-coach" role="status">${coach.text}</p>` : counting ? `<p class="shop-total" role="status">盤子上有 <strong>${total}</strong> 元</p>` : ""}
      ${done ? `<div class="math-result">
        <p class="game-message" role="status">${caption}</p>
        <div class="actions">${stage ? holidayNextButton() : index + 1 < items.length ? button("shop-next", "下一樣", "primary button-large") : button("shop-finish", "看成績", "primary button-large")}</div>
      </div>` : `<div class="purse" aria-label="錢包">${purse}</div>
      ${caption ? `<p class="game-message" role="status">${caption}</p>` : ""}
      <div class="actions">${button("shop-pay", stage ? "🪙 付錢" : "付錢", coach?.pay ? "primary button-large coach-pay" : "primary button-large", "", !tray.length)}${helped ? "" : button("shop-hint", "一起數一數", "soft")}${stage ? button("holiday-math-skip", "跳過這題") : ""}</div>`}
      </div>
    </div>
  </section>`;
}

function startShopRound() {
  const items = makeShopRound();
  shopPlay = { items, index: 0, state: startShop(items[0]), results: [] };
  open("shop-play");
  speak(shopSpeech(items[0]), 250);
}

function updateShop(state, focusAction, value) {
  if (state === shopPlay.state) return;
  shopPlay.state = state;
  render();
  if (focusAction) focusButton(focusAction, value);
}

function payShopNow() {
  const after = payShop(shopPlay.state);
  if (after === shopPlay.state) return;
  shopPlay.state = after;
  const caption = shopCaption(after);
  if (after.outcome === null) {
    render();
    if (shopPlay.holiday) speakFox(caption);
    else speak(caption);
    return;
  }
  shopPlay.results.push({ key: after.item.name, level: 0, outcome: after.outcome });
  if (shopPlay.holiday) settleHoliday(shopPlay.holiday, after.outcome, after.item.name);
  if (after.outcome !== "shown") playChime();
  const delay = after.outcome === "shown" ? 100 : 600;
  if (shopPlay.holiday) speakFox(after.outcome === "shown" ? "一起看看怎麼付錢。" : "買到了！", delay);
  else speak(caption, delay);
  render();
  revealButton(shopPlay.holiday ? "holiday-next" : shopPlay.index + 1 < shopPlay.items.length ? "shop-next" : "shop-finish");
}

function finishShop() {
  const { results } = shopPlay;
  mathResult = { results, shop: true, ...finishMathRound(math, results, today(), { shop: true }) };
  saveMath();
  shopPlay = null;
  open("math-done");
}

function mathPanel() {
  const levels = mathLevels.slice(0, math.unlocked + 1).map((level, i) => {
    const mastery = levelMastery(math, i);
    const trouble = troubleFacts(math, i).map(factLabel);
    const status = !mastery.answered ? (i < math.unlocked ? "跳過了，還沒玩" : "還沒玩")
      : i < math.unlocked ? "已過關" : `最近 ${mastery.answered} 題一次答對 ${mastery.first} 題`;
    return `<li>第 ${i + 1} 關 ${level.title}：${status}${trouble.length ? `；還會錯：<strong>${trouble.join("、")}</strong>` : ""}</li>`;
  }).join("");
  const rounds = math.rounds.slice(-5).reverse().map(round =>
    `<li>${round.date} · ${round.story ? "草莓故事題" : round.shop ? "小商店" : `第 ${round.level + 1} 關`} · 一次答對 ${round.first} / ${round.total}</li>`).join("");
  const picker = mathLevels.map((level, i) =>
    `<button type="button" class="button button-outline filter" data-action="math-set-level" data-value="${i}" aria-pressed="${math.level === i}" aria-label="第 ${i + 1} 關 ${level.title}">${i + 1}</button>`).join("");
  return `<section class="panel" aria-labelledby="math-title">
    <h2 id="math-title">數學小遊戲</h2>
    <p>目前在第 <strong>${math.level + 1}</strong> 關「${mathLevels[math.level].title}」，已打開到第 ${math.unlocked + 1} 關。</p>
    <ul class="history-list">${levels}</ul>
    ${rounds ? `<h3>最近回合</h3><ul class="history-list">${rounds}</ul>` : '<p class="panel-copy">還沒有玩過數學小遊戲。</p>'}
    <p class="panel-copy">「還會錯」的題目會多出現。如果他早就會了，可以直接跳到後面的關卡；覺得太難也可以調回前面。</p>
    <div class="choices" aria-label="調整數學關卡">${picker}</div>
  </section>`;
}

const kindNames = {
  listen: "聽音", bubble: "戳泡泡", picture: "看圖", memory: "翻牌", contrast: "比一比",
  hunt: "尋寶", trace: "描寫", blend: "拼注音", tone: "聲調",
};

function gameLine(entry) {
  const summary = practiceSummary(entry);
  if (!summary.total) return "還沒玩過";
  const parts = Object.entries(summary.kinds).map(([kind, stat]) =>
    `${kindNames[kind] ?? kind} ${stat.count} 題（一次就對 ${stat.first}）`);
  if (summary.legacy) parts.push(`先前的聽音 ${summary.legacy} 次`);
  return parts.join("、");
}

function gamesPanel() {
  const day = today();
  const played = Object.keys(progress.stars ?? {}).sort();
  const last = played.at(-1);
  const focus = practiceFocus(progress, day);
  return `<section class="panel" aria-labelledby="games-title">
    <h2 id="games-title">小遊戲</h2>
    <p>${last ? `最近一次（${shortDate(last)}）自己找到 <strong>${starsOn(progress, last)}</strong> 個注音。` : "還沒有小遊戲紀錄。"}
      已收集 <strong>${stickerDays(progress).length}</strong> 張狐狸貼紙。</p>
    <p>${focus.length ? `小遊戲會多出這幾個音：<strong class="focus-symbols">${focus.join("　")}</strong>` : "目前沒有特別需要多練的音。"}</p>
    <p class="panel-copy">剛學的、遊戲裡最近答錯的，以及口頭需要提示的音會多出現。遊戲選對只代表認得，不會算進「能自己念」。</p>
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
        <p><strong>口頭認讀：</strong>${skillLevel(progress.entries[detail.symbol])}</p>
        <p><strong>小遊戲：</strong>${gameLine(progress.entries[detail.symbol])}</p>
        <div class="actions">${listenButton(detail.symbol)}</div>
      </div>` : ""}
    </section>
    ${holidayHistoryPanel()}
    ${challengePanel()}
    ${speechPanel()}
    ${gamesPanel()}
    ${mathPanel()}
    <section class="panel">
      <h2>近期週末練習</h2>
      ${history ? `<ul class="history-list">${history}</ul>` : '<p class="panel-copy">完成第一次週末練習後，這裡就會顯示紀錄。</p>'}
      <p class="panel-copy">週末複習最多 6 張：剛學的那批會在之後的假日先抽查一次；接著優先複習最近需要提示或示範的音（包含闖關），再補上還沒抽查或到期的音。同樣需要複習時，越久沒抽查的越先出。</p>
      <p class="panel-copy">${storageError ? "這個瀏覽器目前無法儲存練習進度。" : "練習進度留在這台裝置的瀏覽器內。"}</p>
    </section>
    <section class="panel" aria-labelledby="transfer-title">
      <h2 id="transfer-title">搬移學習紀錄</h2>
      <p class="panel-copy">換網址或換裝置時用。先在原本的地方按「複製學習紀錄」，再到新的地方貼上並按「匯入」。紀錄不會上傳到網路。</p>
      <div class="actions">${button("export", "複製學習紀錄", "soft")}</div>
      ${exportFallback ? `<label class="transfer-label" for="export-text">無法自動複製，請長按下面的文字全選後複製：</label>
        <textarea id="export-text" class="transfer-text" readonly rows="4">${escapeHtml(transferText())}</textarea>` : ""}
      <label class="transfer-label" for="import-text">貼上要匯入的紀錄</label>
      <textarea id="import-text" class="transfer-text" rows="4" placeholder="在這裡長按，選「貼上」"></textarea>
      <div class="actions">${button("import", "匯入", "outline")}</div>
    </section>
    <p class="sound-credit">錄音：2017 © 教育部，<a href="https://language.moe.gov.tw/001/Upload/files/SITE_CONTENT/M0001/deploy/index.html" target="_blank" rel="noopener">國語注音符號手冊-開放部件</a>。採 <a href="https://creativecommons.org/licenses/by/4.0/deed.zh_TW" target="_blank" rel="noopener">創用 CC 姓名標示 4.0 國際版</a>授權，音檔原樣使用。看圖找注音的圖片為本站原創繪製。</p>
  </section>`;
}

function render() {
  if (recovering()) screen = "recovery";
  app.innerHTML = ({
    recovery: recoveryView,
    home: homeView, review: reviewView, ready: readyView, learn: learnView,
    summary: summaryView, play: questionView, choose: chooseView, progress: progressView,
    "holiday-sound-check": holidaySoundCheckView, "holiday-demo": holidayDemoView,
    "sound-home": soundHomeView, "sound-home-done": soundHomeDoneView,
    "clock-play": clockView, "clock-demo": clockDemoView,
    "challenge-intro": challengeIntroView, challenge: challengeView, "challenge-done": challengeDoneView,
    math: mathHomeView, "math-play": mathQuestionView, "math-done": mathDoneView,
    memory: memoryView, "shop-play": shopView, "holiday-done": holidayDoneView, "holiday-child-done": holidayChildDoneView,
  })[screen]();
  if (screen === "play" && practice?.kind === "trace") mountTrace();
  for (const control of app.querySelectorAll("button[data-action]")) {
    if (holidayBlocks(control.dataset.action)) control.disabled = true;
  }
}

function holidayHomeActions() {
  const learning = progress.draft?.forHoliday;
  const subject = learning ? "zhuyin" : holidayResumeSubject(holidayData, today());
  const run = holidayData.runs[subject];
  const resume = learning || Boolean(run && !holidayScore(run).passed) || subject === "math";
  const other = subject === "zhuyin" ? "math" : "zhuyin";
  return `<div class="actions holiday-home-actions">
    ${button("holiday", icon("play") + (resume ? "繼續玩" : "開始假日闖關"), "primary button-large", subject)}
      ${learning ? "" : button("weekend", progress.draft ? "繼續週末字卡練習" : "週末字卡練習", "outline button-large")}
  </div>
  <details class="holiday-other-actions">
    <summary>其他玩法</summary>
    <div class="actions">${button("holiday", holidayEntryLabel(other), "soft", other)}</div>
  </details>`;
}

function holidaySoundCheckView() {
  const state = holidaySoundCheck?.status;
  return `<section class="activity">
    ${activityHeader("先聽小狐狸說一句", "", "🏠 回首頁")}
    <div class="panel exercise-panel holiday-child-result">
      <p class="holiday-big-icon" aria-hidden="true">🦊</p>
      <p class="panel-copy" role="status">${state === "playing" ? "正在播放…" : state === "error" ? "沒有播出聲音，請大人檢查音量或朗讀設定。" : "按喇叭試音，有聽到再按三角形。"} </p>
      <div class="actions">${button("holiday-test-sound", icon("sound") + "試聽", "primary button-large")}
        ${button("holiday-sound-next", icon("play") + "聽到了", "soft button-large", "", state !== "ready")}</div>
      ${state === "error" || state === "ready" ? `<details><summary>請大人幫忙</summary>
        ${button("holiday-sound-next", "由大人念題", "outline", "adult")}</details>` : ""}
    </div>
  </section>`;
}

function playHolidayCheck() {
  const check = { status: "playing" };
  holidaySoundCheck = check;
  render();
  const finish = status => {
    if (screen !== "holiday-sound-check" || holidaySoundCheck !== check || check.status !== "playing") return;
    clearTimeout(holidayAudioTimer);
    if (status === "error") stopSpeech();
    check.status = status;
    render();
    focusButton(status === "ready" ? "holiday-sound-next" : "holiday-test-sound");
  };
  clearTimeout(holidayAudioTimer);
  holidayAudioTimer = setTimeout(() => finish("error"), 10000);
  if (!speakFox("嗨，我是小狐狸。聽得到我嗎？聽到就按三角形。", 0,
    () => finish("error"), () => finish("ready"), foxDelivery.guide)) finish("error");
}

const holidayScoredAudioActions = new Set(["guess", "skip", "cue", "show-answer", "math-answer", "story-berry",
  "math-hint", "holiday-math-skip", "shop-coin", "shop-remove", "shop-pay", "shop-hint", "sound-home-pick"]);
function holidayAudioOwner() {
  if (screen === "sound-home" && soundHome && !soundHome.state.outcome) return soundHome;
  if (screen === "play" && practice?.holiday && ["bubble", "picture"].includes(practice.kind) && !practice.state.outcome) return practice;
  if (screen === "math-play" && mathPlay?.holiday && !mathPlay.state.outcome) return mathPlay;
  if (screen === "shop-play" && shopPlay?.holiday && !shopPlay.state.outcome) return shopPlay;
  return null;
}

function holidayBlocks(action) {
  const owner = holidayAudioOwner();
  return owner && owner.holiday.audio !== "ready" && holidayScoredAudioActions.has(action);
}

function holidayAudioStatus() {
  const owner = holidayAudioOwner();
  if (!owner || owner.holiday.audio === "ready") return "";
  if (owner.holiday.audio !== "error") return '<p class="panel-copy" role="status">🔊 先聽題目，再作答。</p>';
  const adult = owner.kind === "bubble" ? `<p>請念這個音：<strong>${owner.state.question.target}</strong></p>`
    : screen === "sound-home" ? `<p>${pictureQuestionSpeech(owner.state.item)}</p>` : "";
  return `<div class="audio-error" role="status">
    <p>這題沒播出聲音，先不計分。請點上方喇叭重聽。</p>
    <details><summary>請大人幫忙</summary>${adult}
      ${button("holiday-adult-read", "大人已念完，可以作答", "soft")}</details>
  </div>`;
}

function gateHolidayAudio(owner, play) {
  const stage = owner.holiday;
  // A child can tap replay repeatedly; only the latest playback can enable this question.
  const ticket = Symbol();
  stage.audioTicket = ticket;
  stage.audio = "playing";
  clearTimeout(holidayAudioTimer);
  render();
  const current = () => holidayAudioOwner() === owner && stage.audioTicket === ticket && stage.audio === "playing";
  const finish = status => {
    if (!current()) return;
    clearTimeout(holidayAudioTimer);
    stage.audio = status;
    if (status === "error") {
      if (sound) sound.pause();
      stopSpeech();
    }
    render();
    if (status === "error") focusButton(screen === "sound-home" ? "sound-home-hear" : "holiday-replay");
  };
  holidayAudioTimer = setTimeout(() => finish("error"), 18000);
  play(() => finish("ready"), () => finish("error"), current);
}

function holidayDemoWords() {
  return {
    add: "看左邊，小狐狸把草莓放進空盤。換你了，點右邊的空位，把草莓放進去。",
    sub: "看左邊，小狐狸吃掉一顆草莓。換你了，點右邊的草莓，把它吃掉。",
    shop: "看左邊，小狐狸把一枚錢放上盤子。換你了，點右邊的錢，幫小狐狸付錢。",
  }[holidayDemo.kind];
}

function holidayDemoView() {
  const { kind, tried } = holidayDemo;
  const fruit = kind === "shop" ? "🪙" : "🍓";
  const before = kind === "sub" ? "🍓" : kind === "shop" ? "👛" : "＋";
  const after = kind === "sub" ? "🍽️" : fruit;
  return `<section class="activity">
    ${activityHeader("先玩一次，不計分", "", "⏸️ 先休息")}
    <div class="panel exercise-panel holiday-child-result">
      <div class="holiday-demo-grid">
        <div><p>🦊 小狐狸先來</p><p class="holiday-demo-symbol">${before} → ${after}</p></div>
        <div><p>👆 換你</p>${tried ? `<p class="holiday-demo-symbol" role="status">${after} ✓</p>` :
          button("holiday-demo-try", kind === "shop" ? "🪙" : before, "primary button-large holiday-demo-touch")}</div>
      </div>
      <div class="actions">${tried ? button("holiday-demo-next", icon("play") + "開始這關", "primary button-large") : ""}
        ${button("holiday-demo-hear", icon("sound") + "再聽一次", "soft")}</div>
    </div>
  </section>`;
}

function holidayEntryLabel(subject) {
  const run = holidayData.runs[subject];
  const title = holidayTitle[subject];
  if (!run) return `開始${title}闖關`;
  if (run.pending.length || pendingMathPractice(run)) return `繼續${title}闖關`;
  return holidayScore(run).passed ? `開始${title}闖關` : `${title}待重練`;
}

function holidayNextButton() {
  const run = holidayRun();
  const stage = (screen === "play" ? practice : screen === "math-play" ? mathPlay : screen === "clock-play" ? clockPlay : shopPlay)?.holiday;
  const index = currentHolidayIndex(run);
  const next = pendingMathPractice(run) ? "換一題試試" : index === null ? "完成這輪" : stage?.practice ? "回闖關" : index === stage?.index ? "下一題" : "下一關";
  return button("holiday-next", icon("play") + next, "primary button-large");
}

function saveHoliday({ withProgress = false, withMath = false } = {}) {
  const writes = [[holidayStorageKey, JSON.stringify(holidayData)]];
  if (withProgress) writes.unshift([storageKey, JSON.stringify(progress)]);
  if (withMath) writes.unshift([mathStorageKey, JSON.stringify(math)]);
  if (!writeAll(localStorage, writes).ok) inform("這次的成績與闖關進度暫時只留在畫面上。", true);
}

function holidayHistoryPanel() {
  return `<section class="panel" aria-labelledby="holiday-scores-title">
    <h2 id="holiday-scores-title">假日闖關成績表</h2>
    <p class="panel-copy">各科最近一次成績留在這台裝置。</p>
    <p>下輪數字練習：第 ${holidayMathLevel() + 1} 級「${mathLevels[holidayMathLevel()].title}」。</p>
    <ul class="history-list">${Object.keys(holidayTitle).map(subject => {
      const latest = holidayData.latest[subject];
      if (!latest) return `<li><strong>${holidayTitle[subject]}</strong> · 還沒有成績</li>`;
      const { display, passed } = holidayScore(latest.run);
      return `<li><strong>${holidayTitle[subject]}</strong> · ${display === null ? "體驗完成，未計分" : display + " 分"} · ${passed ? "已過關" : "待重練"} · ${latest.date}
        ${button("holiday-report", "看各關成績", "outline", subject)}</li>`;
    }).join("")}</ul>
  </section>`;
}

function holidayDoneView() {
  const { run } = holidayData.latest[holidaySubject];
  const { scores, display, passed } = holidayScore(run);
  const outcomes = { first: "一次完成", hint: "提示後完成", shown: "看示範", skipped: "先跳過" };
  return `<section class="activity">
    ${activityHeader("各關成績", `${holidayTitle[holidaySubject]}闖關 · 第 ${run.attempt} 次`, "回家長進度", "progress")}
    <div class="panel exercise-panel compact holiday-report">
      <p class="question-text"><strong>${display === null ? "體驗完成，未計分" : display + " 分／100 分"}</strong></p>
      <p>${holidayPass} 分過關。${passed ? "這輪已完成。" : "只補練沒有自己答對的題型。"}</p>
      <ol class="history-list">${run.stages.map((kind, i) => `<li><strong>第 ${i + 1} 關 · ${holidayKindTitle(kind)}</strong>
        <span>${holidayIsPractice(run, i) ? "動手玩，不計分" : `${Math.round(scores[i] * 10) / 10} 分 · ${run.counts[i] === 1 ? outcomes[run.results[i][0]] : run.counts[i] + " 題"}${!passed && scores[i] < holidayPass ? " · 待重練" : ""}`}</span></li>`).join("")}</ol>
      <p class="panel-copy">一次完成 100 分，提示後完成 50 分，看示範或跳過 0 分。先算每關平均，再平均計分關卡。${run.stages.includes("clock") ? "時鐘這關也必須達到 80 分。" : ""}</p>
    </div>
  </section>`;
}

function holidayChildResult() {
  const run = holidayRun();
  const { passed } = holidayScore(run);
  const nextMath = passed && holidaySubject === "zhuyin";
  const title = passed ? nextMath ? "注音玩完囉，休息一下吧！" : holidaySubject === "clock" ? "時間闖關完成囉！" : "今天的數學完成囉！" : "再試幾題就好！";
  const words = passed ? nextMath ? "擊個掌！我們玩完注音了。想休息就先喝口水。按三角形玩數學。" +
    (soundHomePairs(progress).length ? "想再玩三題注音，就按小屋。" : "")
    : "耶，小狐狸跟你都到終點啦！今天的數學完成了。"
    : "剛才有幾題比較難，沒關係。按三角形，我們一起再試幾題。";
  return { passed, nextMath, title, words };
}

function holidayChildDoneView() {
  const { passed, nextMath, title } = holidayChildResult();
  const mathRetry = !passed && holidaySubject === "math";
  const run = holidayRun();
  const nextTopics = holidayMathTopicLevels(holidayData.mathTopics);
  const clockNeedsRetry = run.stages.includes("clock") && holidayScore(run).scores[run.stages.indexOf("clock")] < holidayPass;
  const easierMath = mathRetry && !clockNeedsRetry && (holidayMathLevel() < run.mathLevel
    || Object.entries(nextTopics).some(([topic, level]) => level < run.mathTopics?.[topic]));
  const retry = easierMath ? button("holiday-math-new", icon("play") + "換簡單一點再玩", "primary button-large")
    : button("holiday-retry", icon("play") + "再試幾題", "primary button-large");
  return `<section class="activity">
    ${activityHeader(title, "", "🏠 回首頁")}
    <div class="panel exercise-panel compact holiday-child-result">
      <p class="holiday-big-icon" aria-hidden="true">${passed ? nextMath ? "🥤" : "🎉" : "💪"}</p>
      <div class="actions">${nextMath ? button("holiday", icon("play") + holidayEntryLabel("math"), "primary button-large", "math")
        : passed ? button("home", "🏠 回首頁", "primary button-large")
        : retry}
        ${button("holiday-replay", icon("sound") + "再聽一次", "soft button-speak holiday-replay")}</div>
      ${mathRetry && !clockNeedsRetry ? `<div class="actions">${easierMath ? button("holiday-retry", "再試幾題")
        : button("holiday-math-new", "再玩一輪")}</div>` : ""}
      ${nextMath && soundHomePairs(progress).length ? `<div class="actions">
        ${button("sound-home-start", "🏠 加玩：送聲音回家（3 題）", "soft")}</div>` : ""}
    </div>
  </section>`;
}

function openHolidayResult() {
  open("holiday-child-done");
  holidaySpeak(holidayChildResult().words, undefined, "rest");
}

function soundHomeView() {
  const { round, index, state } = soundHome;
  const { item, outcome, missed } = state;
  const houses = round.houses.map((symbol, position) => `<div class="sound-home-card sound-home-card-${position}">
    ${button("sound-home-roof", icon("sound") + `聽這間的音<span class="sr-only">：${symbol}</span>`, "soft button-speak", symbol,
      !outcome && soundHome.holiday.audio === "playing")}
    ${button("sound-home-pick", `<span aria-hidden="true">🏠</span><strong>${symbol}</strong>`
      + (outcome && symbol === item.symbol ? '<span class="sr-only">送對了</span>' : ""),
      `outline sound-home-door ${outcome && symbol === item.symbol ? "is-home" : ""}`, symbol, Boolean(outcome))}
  </div>`).join("");
  return `<section class="activity">
    ${activityHeader("送聲音回家", `加玩 · 第 ${index + 1} / ${round.items.length} 題`, "先休息", "sound-home-exit")}
    ${stepBar(index + 1, round.items.length, "題")}
    <div class="panel exercise-panel sound-home-panel">
      <figure><img src="./${item.image}" alt="${item.alt}" width="168" height="168"></figure>
      <div class="actions">
        ${!outcome ? button("sound-home-hear", icon("sound") + "再聽一次題目", "soft button-speak") : ""}
      </div>
      ${holidayAudioStatus()}
      <div class="sound-home-houses">${houses}</div>
      <p class="game-message" role="status">${outcome ? "送到家了！" : missed ? "再聽一次圖卡和兩間小屋的聲音。" : ""}</p>
      <div class="actions">
        ${outcome ? button("sound-home-next", icon("play") + (index + 1 < round.items.length ? "下一題" : "完成"), "primary button-large") : ""}
      </div>
    </div>
  </section>`;
}

function soundHomeDoneView() {
  return `<section class="activity">
    ${activityHeader("聲音都到家囉！", "", "🏠 回首頁")}
    <div class="panel exercise-panel holiday-child-result">
      <p class="holiday-big-icon" aria-hidden="true">🏡</p>
      <div class="actions">
        ${button("holiday", icon("play") + holidayEntryLabel("math"), "primary button-large", "math")}
        ${button("sound-home-exit", "🥤 先休息", "soft")}</div>
    </div>
  </section>`;
}

function openSoundHomeQuestion(round, index) {
  soundHome = { round, index, state: startSoundHomeQuestion(round.items[index]), holiday: {} };
  open("sound-home");
  hearSoundHomeQuestion(index === 0);
}

function startSoundHome() {
  if (screen !== "holiday-child-done" || !holidayChildResult().nextMath) return;
  const round = makeSoundHomeRound(progress, { day: today() });
  if (round) openSoundHomeQuestion(round, 0);
}

function hearSoundHomeQuestion(intro = false) {
  if (screen !== "sound-home" || soundHome.state.outcome) return;
  const clue = pictureQuestionSpeech(soundHome.state.item);
  const words = intro ? "聽圖卡，再送它回對的小屋。兩間小屋都能按喇叭聽聲音。" + clue : clue;
  gateHolidayAudio(soundHome, (ok, bad) => {
    if (!speakFox(words, 0, bad, ok, foxDelivery.guide)) bad();
  });
}

function listenToRoof(symbol) {
  if (screen !== "sound-home" || !soundHome.round.houses.includes(symbol)) return;
  if (!soundHome.state.outcome && soundHome.holiday.audio === "playing") return;
  playClip(cardBySymbol[symbol].audio, () => inform("屋頂的聲音沒播出來，可以再按一次，或請大人幫忙念。"));
}

function sendSoundHome(symbol) {
  if (screen !== "sound-home" || holidayBlocks("sound-home-pick")) return;
  const after = answerSoundHome(soundHome.state, soundHome.round.houses, symbol);
  if (after === soundHome.state) return;
  soundHome.state = after;
  render();
  if (after.outcome) {
    playChime();
    holidaySpeak("叮咚，送到家啦！準備好了就按三角形。", undefined, "cheer");
    revealButton("sound-home-next");
  } else {
    holidaySpeak("差一點！先聽聽兩間小屋，再送一次。", undefined, "hint");
    focusButton("sound-home-hear");
  }
}

function nextSoundHome() {
  if (screen !== "sound-home" || !soundHome.state.outcome) return;
  const { round, index } = soundHome;
  if (index + 1 < round.items.length) return openSoundHomeQuestion(round, index + 1);
  open("sound-home-done");
  holidaySpeak("三張圖卡都送到家囉！想休息一下，也可以按三角形去玩數學。", undefined, "rest");
}

function holidayReplay(announce = false) {
  if (screen === "holiday-child-done") return holidaySpeak(holidayChildResult().words, undefined, "rest");
  if (screen === "math-play" && mathPlay?.holiday) {
    const fact = mathPlay.state.fact;
    const owner = holidayAudioOwner();
    if (owner) return gateHolidayAudio(owner, (ok, bad) => {
      if (!speakFox(mathQuestionSpeech(fact), 0, bad, ok, foxDelivery.guide)) bad();
    });
    return holidaySpeak(mathQuestionSpeech(fact));
  }
  if (screen === "shop-play" && shopPlay?.holiday) {
    const owner = holidayAudioOwner();
    if (owner) return gateHolidayAudio(owner, (ok, bad) => {
      if (!speakFox(shopSpeech(shopPlay.state.item), 0, bad, ok, foxDelivery.guide)) bad();
    });
    return holidaySpeak(shopSpeech(shopPlay.state.item));
  }
  if (screen !== "play" || !practice?.holiday) return;
  if (practice.kind === "bubble") {
    const active = practice;
    return gateHolidayAudio(active, (ok, bad, current) => {
      const clip = () => {
        if (current()) playClip(active.state.question.prompt.audio, bad, ok);
      };
      if (!announce || !speakFox(foxIntros.bubble, 0, clip, clip, foxDelivery.guide)) clip();
    });
  }
  if (practice.kind === "picture") {
    const owner = holidayAudioOwner();
    if (owner) return gateHolidayAudio(owner, (ok, bad) => {
      if (!speakFox(pictureQuestionSpeech(owner.state.question.prompt), 0, bad, ok, foxDelivery.guide)) bad();
    });
    return;
  }
  if (practice.kind === "trace") return holidaySpeak(foxIntros.trace);
  const active = practice;
  holidaySpeak(foxIntros.hunt, () => {
    if (screen === "play" && practice === active && !practice.state.outcome) listen(practice.state.question.target);
  });
}

function holidayMathLevel() {
  return holidayData.mathDifficulty?.level ?? math.level;
}

function makeHolidayMath() {
  const mathTopics = holidayMathTopicLevels(holidayData.mathTopics, holidayData.latest.math?.run);
  return makeHoliday(progress, "math", { mathLevel: holidayMathLevel(), mathTopics, includeClock: true });
}

function startHoliday(subject) {
  if (!Object.hasOwn(holidayTitle, subject)) return;
  holidaySubject = subject;
  if (subject !== "clock" && !holidaySoundChecked) {
    holidaySoundCheck = null;
    open("holiday-sound-check");
    return;
  }
  holidayData.lastSubject = subject;
  let run = holidayRun();
  if (pendingMathPractice(run)) return openHolidayStage();
  if (run && !run.pending.length && !holidayScore(run).passed) {
    saveHoliday();
    return openHolidayResult();
  }
  if (!run?.pending.length) {
    const weekly = subject === "zhuyin" ? soundsLearnedThisWeek(progress, today()) : [];
    if (subject === "zhuyin") {
      const upcoming = newCards(progress, 4);
      const draft = progress.draft;
      if (draft?.forHoliday || (upcoming.length && (!weekly.length || draft?.phase === "learn"))) {
        progress.draft ??= { phase: "learn", reviewQueue: [], reviews: [], learnQueue: upcoming, learned: [] };
        progress.draft.forHoliday = true;
        if (progress.draft.count === 0) delete progress.draft.count;
        save();
        open(progress.draft.phase);
        return;
      }
    }
    run = subject === "math" ? makeHolidayMath() : makeHoliday(progress, subject, { newSounds: weekly });
    if (!run.stages.length) {
      startWeekend();
      inform("先和大人練一張注音字卡，再回首頁闖關。");
      return;
    }
    holidayData.runs[subject] = run;
  }
  saveHoliday();
  openHolidayStage();
}

function settleHoliday(stage, outcome, key, withProgress = false) {
  const previous = holidayRun();
  if (stage.practice) {
    holidayData.runs.math = finishMathPractice(previous, stage.index);
    saveHoliday();
    return;
  }
  const scoredRun = finishHolidayQuestion(previous, stage.index, stage.questionIndex, outcome, key);
  if (scoredRun === previous) return;
  let run = scoredRun;
  if (holidaySubject === "math" && previous.stages[stage.index] !== "clock" && (outcome === "hint" || outcome === "shown")
    && !Object.hasOwn(run.mathPractice ?? {}, stage.index)) {
    const related = makeRelatedHolidayMath(run, stage.index, previous.seen);
    if (related) run = queueMathPractice(run, stage.index, related);
  }
  holidayData.runs[holidaySubject] = run;
  if (!run.pending.length) {
    holidayData.latest[holidaySubject] = { date: today(), run: scoredRun };
    if (holidaySubject === "math") {
      const difficulty = updateHolidayMathDifficulty(holidayData.mathDifficulty, run);
      if (difficulty) holidayData.mathDifficulty = difficulty;
      const topics = updateHolidayMathTopics(holidayData.mathTopics, run);
      if (topics) holidayData.mathTopics = topics;
    }
  }
  saveHoliday({ withProgress });
}

function holidayStoryLimit(run, index) {
  const topic = index === 2 ? "add" : "sub";
  return [5, 7, 10][run.mathTopics?.[topic]] ?? 10;
}

function holidayShopQuiz(run, first, exclude, avoid) {
  const items = holidayShopItems(run.mathTopics?.shop, first).filter(item => item.name !== avoid);
  const unused = items.filter(item => !exclude.includes(item.name));
  const pool = unused.length ? unused : items;
  return pool[Math.floor(Math.random() * pool.length)];
}

function makeRelatedHolidayMath(run, index, seen) {
  const kind = run.stages[index];
  if (kind === "shop") {
    const item = holidayShopQuiz(run, false, seen, shopPlay.state.item.name);
    return item && { key: item.name };
  }
  const source = mathPlay.state.fact;
  const fact = kind === "story" ? pickStoryFact(math, source.type, { limit: holidayStoryLimit(run, index), exclude: [...seen, source.key] })
    : pickRelatedFact(math, source, { exclude: seen });
  return fact && fact.key !== source.key ? { key: fact.key, level: fact.level } : null;
}

function openHolidayMathPractice(run, { index, key, level }) {
  const kind = run.stages[index];
  const stage = { index, questionIndex: 0, count: 1, practice: true };
  const coins = run.mathTopics?.shop === 0 ? [1] : shopCoins;
  if (kind === "shop") {
    const item = holidayShopItems(run.mathTopics?.shop).find(candidate => candidate.name === key);
    if (item) {
      shopPlay = { items: [item], index: 0, state: startShop(item, coins), results: [], holiday: stage };
      open("shop-play");
      holidayReplay(true);
      return;
    }
  } else {
    const story = kind === "story";
    const pool = story ? storyPool(index === 2 ? "add" : "sub", holidayStoryLimit(run, index)) : levelFacts(level);
    const fact = pool.find(candidate => candidate.key === key);
    if (fact) {
      const prepared = story ? { ...fact, story: true } : fact;
      mathPlay = { facts: [prepared], index: 0, state: startMathQuestion(prepared), results: [], story, holiday: stage };
      open("math-play");
      holidayReplay(true);
      return;
    }
  }
  settleHoliday(stage, "skipped", key);
  openHolidayStage();
}

function openHolidayStage(previous = null) {
  const run = holidayRun();
  const extraPractice = pendingMathPractice(run);
  if (extraPractice) return openHolidayMathPractice(run, extraPractice);
  const index = currentHolidayIndex(run);
  if (index === null) {
    practice = mathPlay = shopPlay = null;
    openHolidayResult();
    return;
  }
  const kind = run.stages[index];
  const plan = holidayQuestionPlan(run, index);
  const stage = { index, questionIndex: run.partial.length, count: plan.length };
  const preferredTarget = holidayQuestionTarget(run, index, plan[stage.questionIndex]);
  if (kind === "clock") {
    clockPlay = { state: startClock(makeClockQuestion(plan[stage.questionIndex], {
      target: preferredTarget, seen: run.seen,
    })), holiday: stage };
    // The demonstration is visual and ungraded; it precedes the first clock question on each attempt.
    if (stage.questionIndex === 0 && !previous?.key) open("clock-demo");
    else open("clock-play");
    return;
  }
  if (holidaySubject === "math") {
    const demoKind = kind === "story" ? index === 2 ? "add" : "sub" : kind;
    if (["add", "sub", "shop"].includes(demoKind) && !holidayDemoSeen.has(demoKind)) {
      holidayDemo = { kind: demoKind, tried: false };
      open("holiday-demo");
      holidaySpeak(holidayDemoWords());
      return;
    }
    if (kind === "shop") {
      const item = holidayShopQuiz(run, stage.questionIndex === 0, mathQuestionExclusions(run, index));
      const coins = run.mathTopics?.shop === 0 ? [1] : shopCoins;
      shopPlay = { items: [item], index: 0, state: startShop(item, coins), results: [], holiday: stage };
      open("shop-play");
      holidayReplay(true);
    } else {
      const story = kind === "story";
      const exclude = mathQuestionExclusions(run, index, previous?.key);
      const level = run.mathLevel ?? math.level;
      const review = index === 1 && plan[stage.questionIndex] === 2;
      const fact = story ? pickStoryFact(math, index === 2 ? "add" : "sub", { exclude, limit: holidayStoryLimit(run, index) })
        : pickFact(math, review ? Math.max(0, level - 1) : level, { exclude });
      mathPlay = { facts: [fact], index: 0, state: startMathQuestion(fact), results: [], story, holiday: stage };
      open("math-play");
      holidayReplay(true);
    }
    return;
  }
  const question = makeQuestion(progress, { kind, day: today(), preferredTarget, excludeTargets: run.seen, previousTarget: run.seen.at(-1) || previous?.target });
  if (!question) {
    settleHoliday(stage, "skipped", "");
    openHolidayStage();
    return;
  }
  practice = newPractice(question);
  practice.holiday = stage;
  open("play");
  holidayReplay(kind !== "bubble" || stage.questionIndex === 0);
}

function holidayNext() {
  if (screen === "play" && practice?.holiday && practice.state.outcome) return openHolidayStage(practice.state.question);
  if (screen === "math-play" && mathPlay?.holiday && mathPlay.state.outcome) return openHolidayStage(mathPlay.state.fact);
  if (screen === "shop-play" && shopPlay?.holiday && shopPlay.state.outcome) return openHolidayStage(shopPlay.state.item);
  if (screen === "clock-play" && clockPlay?.state.outcome) return openHolidayStage(clockPlay.state.question);
}

function skipHolidayMath() {
  const stage = screen === "math-play" ? mathPlay : screen === "shop-play" ? shopPlay : null;
  if (!stage?.holiday || stage.state.outcome) return;
  settleHoliday(stage.holiday, "skipped", stage.state.fact?.key ?? stage.state.item.name);
  openHolidayStage(stage.state.fact ?? stage.state.item);
}

function holidayStageLabel(stage) {
  return `${holidayTitle[holidaySubject]}闖關 · 第 ${stage.index + 1} / ${holidayRun().stages.length} 關`
    + (stage.count > 1 ? ` · 第 ${stage.questionIndex + 1} / ${stage.count} 題` : "");
}

function holidayStageHeader(title, stage, fallback) {
  if (!stage) return fallback;
  if (stage.practice) return activityHeader(title, "換一題試試 · 不計分", "⏸️ 先休息");
  return activityHeader(title, holidayStageLabel(stage), "⏸️ 先休息")
    + stepBar(stage.index + 1, holidayRun().stages.length, "關");
}

function startWeekend() {
  if (progress.draft?.forHoliday) return startHoliday("zhuyin");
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

function openChallenge() {
  open(progress.challengeDraft ? "challenge" : "challenge-intro");
}

function startChallenge() {
  if (!progress.challengeDraft) {
    const queue = makeChallenge(progress);
    if (!queue.length) return open("home");
    progress.challengeDraft = { queue, results: [], hintVisible: false };
    save();
  }
  open("challenge");
}

function gradeChallenge(outcome) {
  const draft = progress.challengeDraft;
  if (draft.hintVisible && outcome === "independent") outcome = "hint";
  const symbol = draft.queue[draft.results.length];
  draft.results.push({ symbol, outcome });
  recordRecall(progress, symbol, outcome, today());
  draft.hintVisible = false;
  if (draft.results.length < draft.queue.length) {
    save();
    open("challenge");
    return;
  }
  challengeResult = { date: today(), results: draft.results };
  (progress.challenges ??= []).push(challengeResult);
  progress.challengeDraft = null;
  save();
  open("challenge-done");
}

function beginLearning() {
  const draft = progress.draft;
  const count = draft.count ?? suggestedNewCount(draft);
  if (!count) return;
  draft.learnQueue = newCards(progress, count);
  if (!draft.learnQueue.length) return finish();
  draft.phase = "learn";
  save();
  open("learn");
  scrollIntoReach('[data-action="learned"]');
}

function learned() {
  const draft = progress.draft;
  const symbol = draft.learnQueue[draft.learned.length];
  draft.learned.push(symbol);
  markLearned(progress, symbol, today());
  if (draft.learned.length === draft.learnQueue.length) return finish();
  save();
  open("learn");
  scrollIntoReach('[data-action="learned"]');
}

function finish() {
  const { reviews, learned, forHoliday } = progress.draft;
  summary = { date: today(), reviews, learned, games: [] };
  progress.sessions.push(summary);
  if (learned.length || !progress.lastSession) progress.lastSession = summary;
  progress.draft = null;
  if (forHoliday) {
    holidaySubject = holidayData.lastSubject = "zhuyin";
    const focus = [...new Set([...learned, ...soundsLearnedThisWeek(progress, summary.date)])];
    holidayData.runs.zhuyin = makeHoliday(progress, "zhuyin", { newSounds: focus });
    saveHoliday({ withProgress: true });
    openHolidayStage();
    return;
  }
  save();
  roundQuestion(0);
}

// 週末練習最後的小遊戲：剛學和需要多練的音再找一次、念一次。
function roundQuestion(index, previous = practice?.round ? practice.state.question : null) {
  if (index >= roundSize) return open("summary");
  const question = weekendQuestion(progress, index, { day: today(), previousTarget: previous?.target, previousReading: previous?.prompt.reading });
  if (!question) return open("summary");
  practice = { kind: question.kind, state: startQuestion(question), cueVisible: false, audioError: false, retry: null, earned: false, round: { index } };
  open("play");
  announceQuestion();
}

// 看圖、拼讀與聲調題一出現就念題。
function announceQuestion() {
  const { question } = practice.state;
  if (question.kind === "picture") speak(pictureQuestionSpeech(question.prompt));
  else if (question.prompt.speech) speak(question.prompt.speech);
  else if (question.kind === "bubble") listenQuestion();
  else if (question.kind === "hunt") speak("去家裡找一樣東西，名字開頭是這個音，拿來給大人看！");
  else if (question.kind === "trace") speak("用手指照著淺色的字描一遍。");
}

function endRound() {
  practice = null;
  open("summary");
}

function startPractice(kind, followUp) {
  const previous = followUp && practice?.kind === kind ? practice : null;
  const question = makeQuestion(progress, {
    kind, day: today(), previousTarget: previous?.state.question.target,
    previousReading: previous?.state.question.prompt.reading, retry: previous?.retry,
  });
  if (!question) {
    open("choose");
    return;
  }
  practice = newPractice(question);
  open("play");
  announceQuestion();
}

function newPractice(question) {
  const data = { kind: question.kind, state: startQuestion(question), cueVisible: false, audioError: false, retry: null, earned: false };
  if (question.kind === "trace") data.trace = { strokes: [], input: startTraceInput(), meter: 0, message: null, cleared: 0 };
  return data;
}

let chimeContext;
// 答對時的短提示音，用 Web Audio 合成，不需要額外音檔。
function playChime() {
  try {
    chimeContext ??= new (window.AudioContext || window.webkitAudioContext)();
    const start = chimeContext.currentTime + 0.02;
    [659.25, 880].forEach((frequency, i) => {
      const tone = chimeContext.createOscillator();
      const gain = chimeContext.createGain();
      tone.type = "sine";
      tone.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, start + i * 0.12);
      gain.gain.exponentialRampToValueAtTime(0.18, start + i * 0.12 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + i * 0.12 + 0.35);
      tone.connect(gain).connect(chimeContext.destination);
      tone.start(start + i * 0.12);
      tone.stop(start + i * 0.12 + 0.4);
    });
  } catch {
    // 沒有 Web Audio 時安靜略過。
  }
}

// 只在題目剛完成時呼叫一次。各題型分開記錄，不會算進口頭認讀。
function completePractice() {
  const { kind, state } = practice;
  practice.earned = recordPractice(progress, { kind, target: state.question.target, outcome: state.outcome, day: today() });
  if (practice.round && practice.earned && summary?.games) summary.games.push(state.question.target);
  if (practice.holiday) {
    settleHoliday(practice.holiday, state.outcome, state.question.target, true);
  } else save();
  if (practice.earned) playChime();
  if (state.outcome === "shown") {
    // 看答案：單一注音播教育部錄音，拼注音和聲調念例詞（聲調再說走向）。只播這一則。
    const answer = practiceAnswerFeedback(state.question);
    if (answer.symbol) listen(answer.symbol);
    else {
      if (sound) sound.pause();
      speak(answer.text, 150);
    }
  } else {
    // 他還不識字，用語音請他開口念；等提示音結束再說。
    const words = sayItSpeech[state.outcome];
    const example = kind === "blend" ? `${state.question.prompt.focus}。` : kind === "tone" ? `${state.question.prompt.speech}。` : "";
    const delay = practice.earned ? 650 : 150;
    if (practice.holiday) holidayFeedback(words, practice.holiday, state.outcome, delay);
    else speak(example + words, delay);
  }
  // 雙音答錯過的那一對，下一題優先再出。
  practice.retry = kind === "contrast" && state.outcome !== "first" ? state.question.prompt.pair : null;
  render();
  revealButton(nextPracticeAction());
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
  if (after.step !== before.step) {
    // 換下一格：上一格還沒念完的提示停掉。
    if (sound) sound.pause();
    stopSpeech();
    practice.cueVisible = false;
    practice.audioError = false;
    render();
    focusButton("guess");
    return;
  }
  // 這一格第一次答錯：自動念一句短提示，請他再選一次。之後要再聽就按「再聽提示」。
  if (after.misses.length === 1) speakRetry();
  render();
  // 答錯後出現「一起找找看／看看答案」，畫面矮時先捲到看得到它們。
  app.querySelector('.exercise-panel [data-action="show-answer"]')?.scrollIntoView({ block: "nearest" });
  focusButton(practice.state.question.prompt.audio ? practice.holiday ? "holiday-replay" : "listen-question" : "cue");
}

// 答錯後的短提示（和畫面上的狀態文字同一句）。先停掉正在播的錄音，免得兩個聲音疊在一起。
function speakRetry() {
  const { state } = practice;
  if (sound) sound.pause();
  const nudge = practiceRetrySpeech(state.question, state.step ?? 0);
  if (practice.holiday) holidaySpeak("別急，我們再聽一次，再選一個。", undefined, "hint");
  else speak(nudge);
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
  if (practice.holiday) {
    settleHoliday(practice.holiday, "skipped", after.question.target);
    openHolidayStage(after.question);
    return;
  }
  if (practice.round) {
    roundQuestion(practice.round.index + 1);
    return;
  }
  practice = null;
  open("choose");
  inform("沒關係，換一個玩法或下次再玩。");
}

function playClip(file, onError, onEnd, readyUrl = false) {
  if (sound) sound.pause();
  stopSpeech();
  let failed = false;
  const fail = () => {
    if (failed) return;
    failed = true;
    onError();
  };
  sound = new Audio(readyUrl ? file : "./assets/audio/" + file);
  sound.addEventListener("error", fail, { once: true });
  if (onEnd) sound.addEventListener("ended", () => { if (!failed) onEnd(); }, { once: true });
  sound.play().catch(error => {
    if (error.name !== "AbortError") fail();
  });
}

function listen(symbol) {
  const card = cardBySymbol[symbol];
  if (!card) return;
  if (screen === "play" && practice) {
    playClip(card.audio, audioErrorFor(practice));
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
  playClip(audio, audioErrorFor(practice));
}

// 播放失敗的通知只給發出請求的那一題（同一格）；已經換題或換格就不理它。
function audioErrorFor(owner) {
  const step = owner.state.step;
  return () => {
    if (practice === owner && practice.state.step === step) showAudioError();
  };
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
  else listen(question.steps?.[practice.state.step].target ?? question.target);
}

function startMathRound(story = false) {
  mathPlay = { facts: story ? makeStoryRound(math) : makeMathRound(math), index: 0, state: null, results: [], story };
  mathPlay.state = startMathQuestion(mathPlay.facts[0]);
  open("math-play");
  speak(mathQuestionSpeech(mathPlay.state.fact), 250);
}

function nextMathQuestion() {
  mathPlay.index += 1;
  mathPlay.state = startMathQuestion(mathPlay.facts[mathPlay.index]);
  open("math-play");
  speak(mathQuestionSpeech(mathPlay.state.fact), 250);
}

function answerMathKey(value) {
  const before = mathPlay.state;
  const guide = mathPlay.holiday ? mathCountGuide(before) : null;
  const keepCounting = Boolean(guide?.counted.length && guide.next !== undefined);
  const after = answerMath(before, Number(value), { keepCounting });
  if (after === before) return;
  mathPlay.state = after;
  if (after.outcome === null) {
    render();
    if (mathPlay.holiday) {
      const next = mathCountGuide(after)?.next;
      if (next !== undefined) focusButton("math-count-cell", String(next));
      holidaySpeak("慢慢來。小狐狸陪你一個一個數，再選一次。", undefined, "hint");
    }
    else speak("我們一起數一數，再選一次。");
    return;
  }
  if (mathPlay.holiday) settleHoliday(mathPlay.holiday, after.outcome, after.fact.key);
  else if (!mathPlay.story) {
    recordMath(math, after.fact, after.outcome, today());
    saveMath();
  }
  const caption = mathCaption(after);
  mathPlay.results.push({ key: after.fact.key, level: after.fact.level, outcome: after.outcome });
  if (after.outcome !== "shown") playChime();
  const delay = after.outcome === "shown" ? 100 : 600;
  if (mathPlay.holiday) speakFox(mathAnswerSpeech(after.fact), delay);
  else speak(caption, delay);
  render();
  revealButton(mathPlay.holiday ? "holiday-next" : mathPlay.index + 1 < mathPlay.facts.length ? "math-next" : "math-finish");
}

function tapMathCountCell(index) {
  if (screen !== "math-play" || !mathPlay?.holiday) return;
  const after = countMathCell(mathPlay.state, Number(index));
  if (after === mathPlay.state) return;
  mathPlay.state = after;
  const guide = mathCountGuide(after);
  const words = foxRecording(speakable(`${guide.counted.length} 個。`));
  if (settings.speech && words) playClip(words, () => {}, undefined, true);
  render();
  if (guide.next === undefined) focusButton("math-answer");
  else focusButton("math-count-cell", String(guide.next));
}

function finishMath() {
  const { results, story } = mathPlay;
  mathResult = { results, story, ...finishMathRound(math, results, today(), { story }) };
  saveMath();
  mathPlay = null;
  open("math-done");
  if (mathResult.leveledUp) {
    playChime();
    speak(`升級了！打開第 ${mathResult.level + 1} 關。`, 600);
  }
}

const actions = {
  home: () => open("home"),
  progress: () => open("progress"),
  weekend: startWeekend,
  holiday: startHoliday,
  "holiday-next": holidayNext,
  "clock-begin": () => {
    if (screen !== "clock-demo" || !clockPlay) return;
    open("clock-play");
  },
  "clock-answer": pick => {
    if (screen !== "clock-play" || !clockPlay) return;
    const before = clockPlay.state;
    const after = answerClock(before, pick);
    if (after === before) return;
    clockPlay.state = after;
    if (after.outcome) {
      settleHoliday(clockPlay.holiday, after.outcome, after.question.key);
      if (after.outcome !== "shown") speakFox("做得好！答對了！換你大聲念一次。");
      render();
      revealButton("holiday-next");
    } else {
      speakFox("別急，小狐狸陪你再試一次。");
      render();
    }
  },
  "clock-demo-back": () => {
    if (screen !== "clock-play" || !clockPlay || clockPlay.state.outcome) return;
    clockPlay.state = { ...clockPlay.state, helped: true };
    open("clock-demo");
  },
  "sound-home-start": startSoundHome,
  "sound-home-hear": () => hearSoundHomeQuestion(),
  "sound-home-roof": listenToRoof,
  "sound-home-pick": sendSoundHome,
  "sound-home-next": nextSoundHome,
  "sound-home-exit": () => {
    if (!["sound-home", "sound-home-done"].includes(screen)) return;
    soundHome = null;
    openHolidayResult();
  },
  "holiday-replay": () => holidayReplay(),
  "holiday-test-sound": playHolidayCheck,
  "holiday-sound-next": mode => {
    if (screen !== "holiday-sound-check"
      || (holidaySoundCheck?.status !== "ready" && !(mode === "adult" && holidaySoundCheck?.status === "error"))) return;
    holidaySoundChecked = true;
    try { sessionStorage.setItem("zhuyin-holiday-sound-ok", "yes"); } catch {}
    startHoliday(holidaySubject);
  },
  "holiday-adult-read": () => {
    const owner = holidayAudioOwner();
    if (!owner || owner.holiday.audio !== "error") return;
    owner.holiday.audio = "ready";
    render();
  },
  "holiday-demo-hear": () => {
    if (screen === "holiday-demo") holidaySpeak(holidayDemo.tried ? "做到了！按三角形開始這一關。" : holidayDemoWords());
  },
  "holiday-demo-try": () => {
    if (screen !== "holiday-demo" || holidayDemo.tried) return;
    holidayDemo.tried = true;
    render();
    focusButton("holiday-demo-next");
    holidaySpeak("做到了！按三角形開始這一關。");
  },
  "holiday-demo-next": () => {
    if (screen !== "holiday-demo" || !holidayDemo.tried) return;
    holidayDemoSeen.add(holidayDemo.kind);
    try { localStorage.setItem("zhuyin-demo-" + holidayDemo.kind, "yes"); } catch {}
    openHolidayStage();
  },
  "holiday-trace-help": () => {
    if (!practice?.holiday || practice.kind !== "trace" || practice.state.outcome) return;
    practice.state = solveQuestion(practice.state, true);
    completePractice();
  },
  "holiday-math-skip": skipHolidayMath,
  "holiday-retry": () => {
    holidayData.runs[holidaySubject] = retryHoliday(holidayRun());
    saveHoliday();
    openHolidayStage();
  },
  "holiday-math-new": () => {
    if (screen !== "holiday-child-done" || holidaySubject !== "math" || holidayRun()?.pending.length !== 0) return;
    holidayData.runs.math = makeHolidayMath();
    saveHoliday();
    openHolidayStage();
  },
  "holiday-report": subject => {
    if (!Object.hasOwn(holidayTitle, subject) || !holidayData.latest[subject]) return;
    holidaySubject = subject;
    open("holiday-done");
  },
  play: () => startPractice("listen", false),
  choose: () => open("choose"),
  mode: kind => (kind === "memory" ? startMemoryGame() : startPractice(kind, false)),
  "memory-flip": flipMemoryCard,
  "memory-again": startMemoryGame,
  "hunt-found": () => {
    const after = solveQuestion(practice.state, practice.cueVisible);
    if (after === practice.state) return;
    practice.state = after;
    completePractice();
  },
  "trace-clear": () => {
    practice.trace = { strokes: [], input: startTraceInput(), meter: 0, message: null, cleared: practice.trace.cleared + 1 };
    render();
  },
  "next-question": () => startPractice(practice.kind, true),
  "swap-question": () => {
    if (practice.holiday) {
      if (!practice.state.outcome) openHolidayStage(practice.state.question);
      else {
        practice.audioError = false;
        render();
        revealButton("holiday-next");
      }
    } else if (practice.round) roundQuestion(practice.round.index);
    else startPractice(practice.kind, true);
  },
  "round-next": () => roundQuestion(practice.round.index + 1),
  "round-end": endRound,
  "retry-audio": retryAudio,
  skip: skipQuestion,
  cue: () => {
    practice.cueVisible = true;
    render();
    focusButton(["picture", "blend"].includes(practice.kind) ? "listen" : practice.kind === "hunt" ? "hunt-found" : "show-answer");
    // 提示出現後畫面變高：把「看看答案」（尋寶是「找到了」）捲進畫面。
    scrollIntoReach(`.exercise-panel [data-action="${practice.kind === "hunt" ? "hunt-found" : "show-answer"}"]`);
  },
  listen,
  "listen-question": listenQuestion,
  "retry-hint": speakRetry,
  hint: () => {
    progress.draft.hintVisible = true;
    save();
    render();
    focusButton("listen");
    scrollIntoReach('[data-value="model"]');
  },
  grade,
  speak: text => {
    if (sound) sound.pause();
    speak(text);
  },
  "toggle-speech": () => {
    settings.speech = !settings.speech;
    saveSettings();
    if (!settings.speech) stopSpeech();
    render();
    focusButton("toggle-speech");
  },
  challenge: openChallenge,
  math: () => open("math"),
  "math-start": () => startMathRound(),
  "math-story": () => startMathRound(true),
  "shop-start": startShopRound,
  "shop-coin": value => updateShop(addCoin(shopPlay.state, Number(value)), "shop-coin", value),
  "shop-remove": value => updateShop(removeCoin(shopPlay.state, Number(value))),
  "shop-hint": () => {
    updateShop(useShopHint(shopPlay.state));
    speak(`盤子上有 ${trayTotal(shopPlay.state)} 元。`);
  },
  "shop-pay": payShopNow,
  "shop-say": () => speak(shopSpeech(shopPlay.state.item)),
  "shop-next": () => {
    shopPlay.index += 1;
    shopPlay.state = startShop(shopPlay.items[shopPlay.index]);
    open("shop-play");
    speak(shopSpeech(shopPlay.state.item), 250);
  },
  "shop-finish": finishShop,
  "story-berry": value => {
    const state = toggleStoryBerry(mathPlay.state, Number(value));
    if (state === mathPlay.state) return;
    mathPlay.state = state;
    render();
    focusButton("story-berry", value);
    if (storyReady(state)) scrollIntoReach('[data-action="math-answer"]');
  },
  "math-level": value => {
    math.level = Math.min(Number(value), math.unlocked);
    saveMath();
    startMathRound();
  },
  "math-answer": answerMathKey,
  "math-count-cell": tapMathCountCell,
  "math-hint": () => {
    mathPlay.state = useMathHint(mathPlay.state);
    render();
    speak("我們一起數一數。");
  },
  "math-next": nextMathQuestion,
  "math-finish": finishMath,
  "math-set-level": value => {
    math.level = Number(value);
    math.unlocked = Math.max(math.unlocked, math.level);
    holidayData.mathDifficulty = { level: math.level, recent: [] };
    saveHoliday({ withMath: true });
    render();
    focusButton("math-set-level", value);
  },
  "challenge-start": startChallenge,
  "challenge-grade": gradeChallenge,
  "challenge-hint": () => {
    progress.challengeDraft.hintVisible = true;
    save();
    render();
    focusButton("listen");
    scrollIntoReach('[data-value="model"]');
  },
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
  "copy-broken": copyBroken,
  "reset-broken": resetBroken,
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

document.addEventListener("change", event => {
  if (event.target.id !== "voice-select") return;
  settings.voice = event.target.value || null;
  saveSettings();
  refreshVoice();
  render();
  app.querySelector("#voice-select")?.focus();
  speak("有 3 個，再來 2 個，總共有幾個？");
});

document.addEventListener("click", event => {
  const target = event.target.closest("button[data-action]");
  if (!target || target.disabled || holidayBlocks(target.dataset.action)) return;
  unlockSpeech();
  actions[target.dataset.action]?.(target.dataset.value);
});

render();
if (recovering()) app.querySelector("h1")?.focus();
else if (storageError) inform("暫時無法讀取這台裝置上的學習紀錄。");
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").catch(error => console.warn("離線功能暫時無法啟用。", error));
}

