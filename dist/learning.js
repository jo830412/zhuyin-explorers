
const symbols = [..."ㄅㄆㄇㄈㄉㄊㄋㄌㄍㄎㄏㄐㄑㄒㄓㄔㄕㄖㄗㄘㄙㄧㄨㄩㄚㄛㄜㄝㄞㄟㄠㄡㄢㄣㄤㄥㄦ"];
const examples = [
  "爸爸的爸|ㄅㄚˋ", "葡萄的葡|ㄆㄨˊ", "帽子的帽|ㄇㄠˋ", "風箏的風|ㄈㄥ",
  "蛋糕的蛋|ㄉㄢˋ", "兔子的兔|ㄊㄨˋ", "牛奶的牛|ㄋㄧㄡˊ", "恐龍的龍|ㄌㄨㄥˊ",
  "狗狗的狗|ㄍㄡˇ", "蝌蚪的蝌|ㄎㄜ", "河馬的河|ㄏㄜˊ", "雞蛋的雞|ㄐㄧ",
  "氣球的氣|ㄑㄧˋ", "西瓜的西|ㄒㄧ", "蜘蛛的蜘|ㄓ", "吃飯的吃|ㄔ",
  "獅子的獅|ㄕ", "日出的日|ㄖˋ", "走路的走|ㄗㄡˇ", "草地的草|ㄘㄠˇ",
  "鬆餅的鬆|ㄙㄨㄥ", "衣服的衣|ㄧ", "屋子的屋|ㄨ", "小魚的魚|ㄩˊ",
  "牙醫說「啊」|ㄚ", "喔！我知道了|ㄛ", "白鵝的鵝|ㄜˊ", "耶的尾音|ㄧㄝ",
  "愛心的愛|ㄞˋ", "黑色的黑|ㄏㄟ", "外套的套|ㄊㄠˋ", "海鷗的鷗|ㄡ",
  "安全的安|ㄢ", "門口的門|ㄇㄣˊ", "捉迷藏的藏|ㄘㄤˊ", "電燈的燈|ㄉㄥ", "耳朵的耳|ㄦˇ",
];
const tips = {
  ㄅ: "雙唇閉起來再輕輕放開，手放在嘴巴前面幾乎感覺不到風。",
  ㄆ: "像念 ㄅ 一樣雙唇放開，放開時用力送一口氣，手放在嘴巴前面會感覺到風。",
  ㄇ: "雙唇閉起來，讓聲音從鼻子出來，嘴唇會有點麻麻的。",
  ㄉ: "舌尖碰到上排牙齒後面再放開，這個音不用特別吹氣。",
  ㄈ: "上排牙齒輕碰下嘴唇，讓氣從中間跑出去。",
  ㄊ: "用舌尖輕碰上排牙齒後面，放開時送一口氣。",
  ㄋ: "舌尖碰到上排牙齒後面，讓聲音從鼻子出來。",
  ㄌ: "舌尖碰到上排牙齒後面，讓氣從舌頭兩邊出去。",
  ㄍ: "抬起舌頭後面再放開，這個音不用特別吹氣。",
  ㄎ: "像念 ㄍ 一樣抬起舌頭後面，放開時多送一口氣。",
  ㄏ: "舌頭後面抬高，靠近喉嚨但不要碰到，讓氣輕輕擦出去，像對手哈氣。",
  ㄐ: "嘴角往兩邊拉開，舌頭前面貼住上面再放開，這個音不用特別吹氣。",
  ㄑ: "像念 ㄐ 一樣嘴角拉開，放開時多送一口氣，手放在嘴巴前面會感覺到風。",
  ㄒ: "嘴角拉開，舌頭前面靠近上面但不要碰到，讓氣從中間細細地出去。",
  ㄓ: "舌尖往上翹，碰一下上面再放開，不用特別吹氣。",
  ㄔ: "舌尖像念 ㄓ 一樣往上翹，放開時多送一口氣。",
  ㄕ: "舌尖往上翹，留一點空隙讓氣細細地出去。",
  ㄖ: "把舌尖往上翹，讓喉嚨一起出聲。手輕輕放在喉嚨上，會感覺到震動。",
};

export const cards = symbols.map((symbol, index) => {
  const [word, reading] = examples[index].split("|");
  return { symbol, word, reading, tip: tips[symbol], audio: symbol.codePointAt(0).toString(16) + ".wav" };
});
export const cardBySymbol = Object.fromEntries(cards.map(card => [card.symbol, card]));
export const firstCards = ["ㄋ", "ㄌ", "ㄍ", "ㄎ"];
const previous = ["ㄈ", "ㄊ"];
const learningOrder = [...new Set([...firstCards, ...symbols])];
const dateFormatter = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Taipei" });
export const today = () => dateFormatter.format(new Date());
const intervals = [1, 3, 7, 14, 30];

export function shuffle(items) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const other = Math.floor(Math.random() * (i + 1));
    [result[i], result[other]] = [result[other], result[i]];
  }
  return result;
}

export function createProgress() {
  return { entries: { ㄈ: {}, ㄊ: {} }, sessions: [], draft: null, lastSession: null };
}

const exportTag = "zhuyin-explorers-progress";

/** 把學習紀錄打包成一段文字，方便換網址或換裝置時貼過去。 */
export function exportProgress(progress, day = today(), extra = {}) {
  return JSON.stringify({ app: exportTag, version: 1, exported: day, progress, ...extra });
}

/** 讀回匯出的文字（也接受直接貼上的舊版紀錄）。格式不對時丟出可以給家長看的錯誤。 */
export function parseProgress(text) {
  let data;
  try {
    data = JSON.parse(String(text ?? "").trim());
  } catch {
    throw new Error("看不懂這段文字，請確認整段紀錄都有貼上。");
  }
  return validateProgress(data?.app === exportTag ? data.progress : data);
}

const outcomes = ["independent", "hint", "model"];
const gameOutcomes = ["first", "hint", "shown"];
const phases = ["review", "ready", "learn"];
const isObject = value => Boolean(value) && typeof value === "object" && !Array.isArray(value);
const isCount = value => Number.isInteger(value) && value >= 0;

/** 有效的日期字串，例如 2026-11-30。 */
export function isDay(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(value + "T00:00:00Z");
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === value;
}

/**
 * 檢查學習紀錄的格式，回傳可以直接使用的紀錄；有問題時丟出家長看得懂的錯誤。
 * 匯入與每次打開 App 讀檔都用這個函式，避免壞掉的紀錄蓋掉原本的資料或讓畫面當掉。
 * 缺少的新欄位用預設值，不認得的擴充欄位原樣保留。
 */
export function validateProgress(progress) {
  if (!isObject(progress) || !isObject(progress.entries) || !Array.isArray(progress.sessions)) {
    throw new Error("這段文字不是注音探險隊的學習紀錄。");
  }
  const unknown = Object.keys(progress.entries).filter(symbol => !cardBySymbol[symbol]);
  if (unknown.length) throw new Error("紀錄裡有看不懂的符號：" + unknown.join("、"));
  const problem = where => {
    throw new Error(`認讀紀錄格式有問題（${where}），請回原本的地方重新複製完整紀錄。`);
  };
  const entries = progress.entries;
  const learned = symbol => Object.hasOwn(entries, symbol);
  const symbolList = (list, known) => Array.isArray(list)
    && list.every(symbol => typeof symbol === "string" && (known ? learned(symbol) : Boolean(cardBySymbol[symbol])))
    && new Set(list).size === list.length;
  const graded = (list, queue) => Array.isArray(list) && list.length <= queue.length
    && list.every((item, i) => isObject(item) && item.symbol === queue[i] && outcomes.includes(item.outcome));

  for (const [symbol, entry] of Object.entries(entries)) {
    if (!isObject(entry)) problem(`${symbol} 的內容`);
    if (entry.learned !== undefined && !isDay(entry.learned)) problem(`${symbol} 的學習日期`);
    if (entry.recall !== undefined && !(Array.isArray(entry.recall)
      && entry.recall.every(item => isObject(item) && isDay(item.day) && outcomes.includes(item.outcome)))) {
      problem(`${symbol} 的口頭紀錄`);
    }
    const game = entry.game;
    if (game !== undefined && !(isObject(game) && isCount(game.count) && isDay(game.day) && gameOutcomes.includes(game.outcome))) {
      problem(`${symbol} 的舊遊戲紀錄`);
    }
    if (entry.practice !== undefined) {
      if (!isObject(entry.practice)) problem(`${symbol} 的小遊戲紀錄`);
      for (const stat of Object.values(entry.practice)) {
        const fine = isObject(stat) && ["count", "first", "hint", "shown"].every(key => isCount(stat[key]))
          && (stat.lastDay === undefined || isDay(stat.lastDay))
          && (stat.lastOutcome === undefined || gameOutcomes.includes(stat.lastOutcome));
        if (!fine) problem(`${symbol} 的小遊戲紀錄`);
      }
    }
  }

  const session = (item, where) => {
    const fine = isObject(item) && isDay(item.date)
      && Array.isArray(item.reviews) && item.reviews.every(result => isObject(result) && learned(result.symbol) && outcomes.includes(result.outcome))
      && symbolList(item.learned, true)
      && (item.games === undefined || (Array.isArray(item.games) && item.games.every(learned)));
    if (!fine) problem(where);
  };
  progress.sessions.forEach((item, i) => session(item, `第 ${i + 1} 次週末練習`));
  if (progress.lastSession != null) session(progress.lastSession, "上次的週末練習");

  const draft = progress.draft;
  if (draft != null) {
    if (!isObject(draft) || !phases.includes(draft.phase)) problem("練習到一半的進度");
    const { phase, reviewQueue, reviews, learnQueue, learned: done } = draft;
    const fine = symbolList(reviewQueue, true) && graded(reviews, reviewQueue)
      && symbolList(learnQueue, false) && Array.isArray(done) && done.length <= learnQueue.length
      && done.every((symbol, i) => symbol === learnQueue[i] && learned(symbol))
      && (draft.hintVisible === undefined || typeof draft.hintVisible === "boolean")
      && (draft.forHoliday === undefined || typeof draft.forHoliday === "boolean")
      && (draft.count === undefined || (isCount(draft.count) && draft.count <= 4))
      && (phase === "review" ? reviews.length < reviewQueue.length : reviews.length === reviewQueue.length)
      && (phase !== "learn" || done.length < learnQueue.length);
    if (!fine) problem("練習到一半的進度");
  }

  if (progress.challenges !== undefined && !(Array.isArray(progress.challenges) && progress.challenges.every(item =>
    isObject(item) && isDay(item.date) && Array.isArray(item.results)
    && item.results.every(result => isObject(result) && learned(result.symbol) && outcomes.includes(result.outcome))))) {
    problem("闖關紀錄");
  }
  const challenge = progress.challengeDraft;
  if (challenge != null && !(isObject(challenge) && symbolList(challenge.queue, true) && challenge.queue.length
    && graded(challenge.results, challenge.queue) && challenge.results.length < challenge.queue.length
    && (challenge.hintVisible === undefined || typeof challenge.hintVisible === "boolean"))) {
    problem("闖到一半的關卡");
  }
  if (progress.stars !== undefined && !(isObject(progress.stars)
    && Object.entries(progress.stars).every(([day, count]) => isDay(day) && isCount(count)))) {
    problem("星星紀錄");
  }
  return { ...progress, draft: draft ?? null, lastSession: progress.lastSession ?? null };
}

export function markLearned(progress, symbol, day) {
  const entry = progress.entries[symbol] ??= {};
  entry.learned ??= day;
}

export function recordRecall(progress, symbol, outcome, day) {
  const entry = progress.entries[symbol] ??= {};
  const recall = entry.recall ??= [];
  recall.push({ outcome, day });
}

export const dailyGoal = 3;
const practiceOutcomes = ["first", "hint", "shown"];

/**
 * 記一題小遊戲。各題型分開存在 entries[symbol].practice[kind]，不影響口頭認讀的熟練度。
 * 自己找到答案（first、hint）會得到一顆今日星星，回傳是否得到星星。跳過不記。
 * star: false 只記這個音的紀錄、不給星星（翻牌一局有好幾對，整局只給一顆星，見 awardStar）。
 */
export function recordPractice(progress, { kind, target, outcome, day, star = true }) {
  const entry = progress.entries[target];
  if (!entry || !practiceOutcomes.includes(outcome)) return false;
  const stat = (entry.practice ??= {})[kind] ??= { count: 0, first: 0, hint: 0, shown: 0 };
  stat.count += 1;
  stat[outcome] += 1;
  stat.lastDay = day;
  stat.lastOutcome = outcome;
  if (outcome === "shown" || !star) return false;
  return awardStar(progress, day);
}

/** 給一顆今日星星，回傳 true。 */
export function awardStar(progress, day) {
  const stars = progress.stars ??= {};
  stars[day] = (stars[day] ?? 0) + 1;
  for (const old of Object.keys(stars).sort().slice(0, -400)) delete stars[old];
  return true;
}

export function starsOn(progress, day) {
  return progress.stars?.[day] ?? 0;
}

/** 拿到狐狸貼紙（當天集滿星星）的日期，由舊到新。 */
export function stickerDays(progress) {
  return Object.keys(progress.stars ?? {}).filter(day => progress.stars[day] >= dailyGoal).sort();
}

/** 同一個符號的遊戲次數：新的各題型紀錄，加上舊版只存總數的聽音次數。 */
export function practiceSummary(entry) {
  const kinds = Object.fromEntries(Object.entries(entry?.practice ?? {}).map(([kind, stat]) => [kind, { ...stat }]));
  const legacy = entry?.game?.count ?? 0;
  const counted = Object.values(kinds).reduce((sum, stat) => sum + stat.count, 0);
  const solo = Object.values(kinds).reduce((sum, stat) => sum + stat.first, 0);
  return { kinds, legacy, total: counted + legacy, solo };
}

/** 舊版的遊戲紀錄。新版改用 recordPractice，保留這個函式讓舊資料與測試照常運作。 */
export function recordGame(progress, symbol, outcome, day) {
  const entry = progress.entries[symbol] ??= {};
  entry.game = { outcome, day, count: (entry.game?.count ?? 0) + 1 };
}

function streak(recall) {
  const days = new Set();
  for (let i = recall.length - 1; i >= 0 && recall[i].outcome === "independent"; i--) {
    days.add(recall[i].day);
  }
  return days.size;
}

export function skillLevel(entry) {
  if (!entry) return "未練習";
  const recall = entry.recall ?? [];
  const last = recall.at(-1);
  if (!last) return "已練習";
  if (last.outcome === "model") return "需要示範";
  if (last.outcome === "hint") return "提示後答對";
  return streak(recall) >= 2 ? "已熟練" : "能自己念";
}

export function reviewPriority(entry, day) {
  const recall = entry.recall ?? [];
  const last = recall.at(-1);
  if (!last) return 3;
  if (last.outcome !== "independent") return 4;
  const elapsed = (Date.parse(day) - Date.parse(last.day)) / 86400000;
  const interval = intervals[Math.max(0, Math.min(streak(recall) - 1, intervals.length - 1))];
  return elapsed >= interval ? 2 : 1;
}

export function newCards(progress, count) {
  return learningOrder.filter(symbol => !progress.entries[symbol]).slice(0, count);
}

/**
 * 這次建議學幾個新音。昨天或今天稍早才學過新音（同一個假期連續練習）時建議 0 個，先把剛學的念熟；
 * 否則照原本規則：兩個以上舊音需要提示或示範時 2 個，其他 4 個，不超過剩下的數量。
 */
export function recommendNewCount(progress, reviews, day) {
  const available = newCards(progress, 4).length;
  const last = progress.lastSession;
  if (last?.learned?.length && (Date.parse(day) - Date.parse(last.date)) / 86400000 <= 1) return 0;
  const needHelp = reviews.filter(result => result.outcome !== "independent").length;
  return Math.min(available, needHelp >= 2 ? 2 : 4);
}

const reviewLimit = 6;
const symbolOrder = Object.fromEntries(symbols.map((symbol, index) => [symbol, index]));

/** 這個音是哪一天學的：優先用字卡上的學習日，沒有時用那次週末練習的日期；一開始就會的 ㄈ、ㄊ 沒有學習日。 */
function learnedDay(progress, symbol) {
  return progress.entries[symbol]?.learned
    ?? progress.sessions.find(session => session.learned?.includes(symbol))?.date
    ?? null;
}

/** 回傳這週一到今天學過的字卡，依教學順序排列。 */
export function soundsLearnedThisWeek(progress, day) {
  const date = new Date(day);
  const daysSinceMonday = (date.getUTCDay() + 6) % 7;
  date.setUTCDate(date.getUTCDate() - daysSinceMonday);
  const monday = date.toISOString().slice(0, 10);
  return learningOrder.filter(symbol => {
    if (!Object.hasOwn(progress.entries, symbol)) return false;
    const learned = learnedDay(progress, symbol);
    return learned !== null && learned >= monday && learned <= day;
  });
}

/**
 * 週末複習的優先群，數字越小越先選（依家長記錄的口頭認讀，包含闖關）：
 * 0 最新一批的新音，學習日之後還沒有口頭抽查（同一天跟讀、同一天答對都不算）
 * 1 最近一次口頭需要提示或示範
 * 2 學過但學習日之後還沒有口頭紀錄
 * 3 自己念對、已到複習日期
 * 4 自己念對、還沒到期的熟音
 */
export function reviewGroup(progress, symbol, day) {
  const entry = progress.entries[symbol] ?? {};
  const recall = entry.recall ?? [];
  const since = learnedDay(progress, symbol);
  const checked = since ? recall.some(item => item.day > since) : recall.length > 0;
  if (!checked && progress.lastSession?.learned?.includes(symbol)) return 0;
  const last = recall.at(-1);
  if (last && last.outcome !== "independent") return 1;
  if (!checked) return 2;
  return reviewPriority(entry, day) === 2 ? 3 : 4;
}

/**
 * 週末複習最多 6 張已學的音。先依優先群，同一群裡口頭抽查日期較久的先選，
 * 日期相同用固定的符號順序，所以弱音很多時，這輪沒選到的下輪會輪到。選好後再打亂畫面順序。
 */
export function makeReview(progress, day) {
  const learned = Object.keys(progress.entries).filter(symbol => cardBySymbol[symbol]);
  const group = Object.fromEntries(learned.map(symbol => [symbol, reviewGroup(progress, symbol, day)]));
  const lastCheck = symbol => progress.entries[symbol]?.recall?.at(-1)?.day ?? "";
  const picked = learned
    .sort((a, b) => group[a] - group[b] || lastCheck(a).localeCompare(lastCheck(b)) || symbolOrder[a] - symbolOrder[b])
    .slice(0, reviewLimit);
  return shuffle(picked);
}

export function makeGame(progress, day, previousSymbol) {
  const learned = Object.keys(progress.entries);
  const eligible = learned.length >= 2 ? learned : previous;
  const candidates = shuffle(eligible.filter(symbol => symbol !== previousSymbol));
  candidates.sort((a, b) => reviewPriority(progress.entries[b] ?? {}, day) - reviewPriority(progress.entries[a] ?? {}, day));
  const symbol = candidates[0];
  const distractors = shuffle(eligible.filter(other => other !== symbol));
  return { symbol, options: shuffle([symbol, ...distractors.slice(0, 2)]) };
}

