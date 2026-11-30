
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
  const progress = data?.app === exportTag ? data.progress : data;
  const entries = progress?.entries;
  if (!entries || typeof entries !== "object" || Array.isArray(entries) || !Array.isArray(progress.sessions)) {
    throw new Error("這段文字不是注音探險隊的學習紀錄。");
  }
  const unknown = Object.keys(entries).filter(symbol => !cardBySymbol[symbol]);
  if (unknown.length) throw new Error("紀錄裡有看不懂的符號：" + unknown.join("、"));
  return { ...progress, draft: progress.draft ?? null, lastSession: progress.lastSession ?? null };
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
 */
export function recordPractice(progress, { kind, target, outcome, day }) {
  const entry = progress.entries[target];
  if (!entry || !practiceOutcomes.includes(outcome)) return false;
  const stat = (entry.practice ??= {})[kind] ??= { count: 0, first: 0, hint: 0, shown: 0 };
  stat.count += 1;
  stat[outcome] += 1;
  stat.lastDay = day;
  stat.lastOutcome = outcome;
  if (outcome === "shown") return false;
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

export function makeReview(progress, day) {
  const recent = progress.lastSession?.learned?.length
    ? progress.lastSession.learned
    : Object.keys(progress.entries).length <= previous.length
      ? previous
      : [];
  const old = shuffle(Object.keys(progress.entries).filter(symbol => !recent.includes(symbol)));
  old.sort((a, b) => reviewPriority(progress.entries[b], day) - reviewPriority(progress.entries[a], day));
  // 最多 6 張；舊音依 reviewPriority 排序，闖關或抽查時沒念出來的音排最前面。
  const limit = recent.length ? Math.max(2, 6 - recent.length) : 6;
  return shuffle([...recent, ...old.slice(0, limit)]);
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

