// 10 以內加減的數學小遊戲：題目、關卡與進度。紀錄和注音分開存，互不影響。
// 教法順序：先看十格框數量 → 用點點合起來、拿走 → 湊成 10（拆數）→ 只看算式 → 算式少一個數的填空。

export const mathStorageKey = "zhuyin-math-progress-v1";
export const mathRoundSize = 5;

export const mathLevels = [
  { id: "count", title: "數一數", goal: "看十格框，說出有幾個。", icon: "🍓" },
  { id: "add5", title: "合起來（5 以內）", goal: "兩堆點點合起來，總共有幾個。", icon: "➕" },
  { id: "add10", title: "合起來（10 以內）", goal: "合起來超過 5，看十格框接著數。", icon: "🧺" },
  { id: "sub", title: "拿走", goal: "拿走幾個，還剩幾個。", icon: "➖" },
  { id: "make10", title: "湊成 10", goal: "還差幾個才滿 10。這是以後學進位的基礎。", icon: "🔟" },
  { id: "equation", title: "只看算式", goal: "不看點點，直接算 10 以內的加減。", icon: "🧮" },
  { id: "missing", title: "填空算式", goal: "算式少了一個數，想一想是幾，例如 3 + ? = 7。", icon: "❓" },
];

const storyLevel = mathLevels.findIndex(level => level.id === "sub");
const addStoryLevel = mathLevels.findIndex(level => level.id === "add10");
const storyRoundSize = 3;
// 草莓故事一回合：放進去、吃掉、再放進去，加減都動手做一次。
const storyPlan = ["add", "sub", "add"];
const historyLimit = 300;
const roundLimit = 80;

export function createMathProgress() {
  return { version: 1, level: 0, unlocked: 0, history: [], rounds: [] };
}

const isObject = value => Boolean(value) && typeof value === "object" && !Array.isArray(value);
const isCount = value => Number.isInteger(value) && value >= 0;
const isLevel = value => Number.isInteger(value) && value >= 0 && value < mathLevels.length;
const isDay = value => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(value + "T00:00:00Z");
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === value;
};
const mathOutcomes = ["first", "hint", "shown"];

/**
 * 檢查數學紀錄的格式，回傳可以直接使用的紀錄；有問題時丟出家長看得懂的錯誤。
 * 匯入與打開 App 時都用，壞掉的紀錄不會被悄悄換成空白再蓋掉原本的資料。
 * 只有「目前關卡超過已打開的關卡」這種小問題會直接拉回來。
 */
export function validateMath(data) {
  const fine = isObject(data) && Array.isArray(data.history) && Array.isArray(data.rounds)
    && (data.level === undefined || isCount(data.level)) && (data.unlocked === undefined || isCount(data.unlocked))
    && data.history.every(item => isObject(item) && isDay(item.date) && isLevel(item.level)
      && typeof item.key === "string" && mathOutcomes.includes(item.outcome))
    && data.rounds.every(item => isObject(item) && isDay(item.date) && isLevel(item.level)
      && (item.story === undefined || typeof item.story === "boolean")
      && (item.shop === undefined || typeof item.shop === "boolean")
      && isCount(item.first) && isCount(item.total) && item.first <= item.total);
  if (!fine) throw new Error("數學紀錄格式有問題，請回原本的地方重新複製完整紀錄。");
  const unlocked = Math.min(data.unlocked ?? 0, mathLevels.length - 1);
  return { ...createMathProgress(), ...data, unlocked, level: Math.min(data.level ?? 0, unlocked) };
}

/** 讀回存檔；格式不對就給一份新的（只用在測試與舊流程，App 啟動改用 validateMath）。 */
export function normalizeMath(data) {
  try {
    return validateMath(data);
  } catch {
    return createMathProgress();
  }
}

const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

/** 每一關所有可能的題目。題目 key 例如 "3+2"、"7-3"、"count:6"、"make10:4"。 */
export function levelFacts(level) {
  const id = mathLevels[level]?.id;
  const facts = [];
  if (id === "count") range(1, 10).forEach(n => facts.push({ type: "count", a: n, answer: n }));
  if (id === "add5") range(1, 4).forEach(a => range(1, 5 - a).forEach(b => facts.push({ type: "add", a, b, answer: a + b })));
  if (id === "add10") range(1, 9).forEach(a => range(1, 10 - a).forEach(b => {
    if (a + b >= 6) facts.push({ type: "add", a, b, answer: a + b });
  }));
  if (id === "sub") range(2, 10).forEach(a => range(1, a).forEach(b => facts.push({ type: "sub", a, b, answer: a - b })));
  if (id === "make10") range(1, 9).forEach(a => facts.push({ type: "make10", a, answer: 10 - a }));
  if (id === "equation") {
    range(1, 9).forEach(a => range(1, 10 - a).forEach(b => facts.push({ type: "add", a, b, answer: a + b, bare: true })));
    range(2, 10).forEach(a => range(1, a).forEach(b => facts.push({ type: "sub", a, b, answer: a - b, bare: true })));
  }
  if (id === "missing") {
    // 3 + ? = 7、? + 4 = 7、9 − ? = 5、? − 2 = 5：每個數都在 1～10。
    for (const blank of ["second", "first"]) {
      range(1, 9).forEach(a => range(1, 10 - a).forEach(b =>
        facts.push({ type: "missing", op: "add", blank, a, b, result: a + b, answer: blank === "first" ? a : b, bare: true })));
      range(2, 10).forEach(a => range(1, a - 1).forEach(b =>
        facts.push({ type: "missing", op: "sub", blank, a, b, result: a - b, answer: blank === "first" ? a : b, bare: true })));
    }
  }
  return facts.map(fact => ({ ...fact, level, key: factKey(fact) }));
}

export function factKey(fact) {
  if (fact.type === "missing") {
    const sign = fact.op === "add" ? "+" : "-";
    return `${fact.blank === "first" ? "?" : fact.a}${sign}${fact.blank === "second" ? "?" : fact.b}=${fact.result}`;
  }
  if (fact.type === "add") return `${fact.a}+${fact.b}`;
  if (fact.type === "sub") return `${fact.a}-${fact.b}`;
  return `${fact.type}:${fact.a}`;
}

/** 算式文字，例如「3 + 2 = ?」；數一數、湊成 10 沒有算式。 */
export function equationText(fact, answer = "?") {
  if (fact.type === "missing") {
    const sign = fact.op === "add" ? "+" : "−";
    return `${fact.blank === "first" ? answer : fact.a} ${sign} ${fact.blank === "second" ? answer : fact.b} = ${fact.result}`;
  }
  if (fact.type === "add") return `${fact.a} + ${fact.b} = ${answer}`;
  if (fact.type === "sub") return `${fact.a} − ${fact.b} = ${answer}`;
  if (fact.type === "make10") return `${fact.a} + ${answer} = 10`;
  return "";
}

/** 念給孩子聽的題目。 */
export function mathQuestionSpeech(fact) {
  if (fact.story && fact.type === "add") return `盤子裡有 ${fact.a} 顆草莓，又放進 ${fact.b} 顆，現在有幾顆？`;
  if (fact.story) return `盤子裡有 ${fact.a} 顆草莓，吃掉 ${fact.b} 顆，還剩幾顆？`;
  if (fact.type === "missing") {
    const word = fact.op === "add" ? "加" : "減";
    return fact.blank === "first"
      ? `多少${word} ${fact.b}，等於 ${fact.result}？`
      : `${fact.a} ${word}多少，等於 ${fact.result}？`;
  }
  if (fact.bare) return fact.type === "add" ? `${fact.a} 加 ${fact.b}，等於多少？` : `${fact.a} 減 ${fact.b}，等於多少？`;
  if (fact.type === "count") return "這裡有幾個？";
  if (fact.type === "add") return `有 ${fact.a} 個，再來 ${fact.b} 個，總共有幾個？`;
  if (fact.type === "sub") return `有 ${fact.a} 個，拿走 ${fact.b} 個，還剩幾個？`;
  return `有 ${fact.a} 個，還差幾個，才滿 10 個？`;
}

/** 答完念的完整句子，讓他聽到整個算式。 */
export function mathAnswerSpeech(fact) {
  if (fact.story && fact.type === "add") return `${fact.a} 顆草莓再放進 ${fact.b} 顆，一共 ${fact.answer} 顆。`;
  if (fact.story) return `${fact.a} 顆草莓吃掉 ${fact.b} 顆，還剩 ${fact.answer} 顆。`;
  if (fact.type === "missing") return `${fact.a} ${fact.op === "add" ? "加" : "減"} ${fact.b}，等於 ${fact.result}。`;
  if (fact.type === "count") return `${fact.answer} 個。`;
  if (fact.type === "add") return `${fact.a} 加 ${fact.b}，等於 ${fact.answer}。`;
  if (fact.type === "sub") return `${fact.a} 減 ${fact.b}，等於 ${fact.answer}。`;
  return `${fact.a} 再加 ${fact.answer}，就是 10。`;
}

/**
 * 十格框裡每一格的樣子：first 原本的、second 加進來的、gone 被拿走的、empty 空格、need 填空要找的那幾個。
 * 填空題：3 + ? = 7 是 3 個紅點加 4 個虛線圈；? + 4 = 7 是 3 個虛線圈加 4 個藍點；
 * 9 − ? = 5 是剩下 5 個、拿走 4 個；? − 2 = 5 是剩下 5 個、拿走 2 個，全部數起來就是原本的數。
 */
export function frameCells(fact) {
  const cells = Array(10).fill("empty");
  if (fact.type === "missing") {
    if (fact.op === "add" && fact.blank === "second") {
      cells.fill("first", 0, fact.a);
      cells.fill("need", fact.a, fact.result);
    } else if (fact.op === "add") {
      cells.fill("need", 0, fact.a);
      cells.fill("second", fact.a, fact.result);
    } else {
      cells.fill("first", 0, fact.result);
      cells.fill("gone", fact.result, fact.a);
    }
    return cells;
  }
  if (fact.type === "count" || fact.type === "make10") cells.fill("first", 0, fact.a);
  if (fact.type === "add") {
    cells.fill("first", 0, fact.a);
    cells.fill("second", fact.a, fact.a + fact.b);
  }
  if (fact.type === "sub") {
    cells.fill("first", 0, fact.a - fact.b);
    cells.fill("gone", fact.a - fact.b, fact.a);
  }
  return cells;
}

/** 提示「一起數一數」時要數哪幾種格子，數出來剛好是答案。 */
export function countedKinds(fact) {
  if (fact.type === "make10") return ["empty"];
  if (fact.type === "add") return ["first", "second"];
  if (fact.type === "missing") {
    if (fact.op === "add") return ["need"];
    return fact.blank === "second" ? ["gone"] : ["first", "gone"];
  }
  return ["first"];
}

export function mathCoaching(fact) {
  if (fact.type === "count") return "從第一個點開始，每個點只數一次。";
  if (fact.type === "make10") return `先看已經有的 ${fact.a} 個點，再數還空著的格子。`;
  if (fact.type === "missing") {
    if (fact.op === "add") return "數虛線圈，看看缺了幾個點。";
    return fact.blank === "first" ? "先數留下的點，再接著數拿走的點。" : "數標示拿走的位置，看看拿走了幾個。";
  }
  if (fact.type === "add") return fact.story ? `先數原本的 ${fact.a} 顆，再接著數新放進去的 ${fact.b} 顆。`
    : `先數 ${fact.a} 個紅點，再接著數 ${fact.b} 個藍點。`;
  return fact.story ? "空位是吃掉的，只數盤子裡還看得到的草莓。" : `拿走 ${fact.b} 個之後，只數留下的紅點。`;
}

/** 選答案要用的數字：會出現 0 的關卡才放 0。 */
export function answerPad(level) {
  const id = mathLevels[level]?.id;
  return id === "sub" || id === "equation" ? range(0, 10) : range(1, 10);
}

function lastOutcome(math, key) {
  for (let i = math.history.length - 1; i >= 0; i -= 1) {
    if (math.history[i].key === key) return math.history[i].outcome;
  }
  return null;
}

/** 題目權重：上次答錯的多出現，剛剛一次答對的少出現。 */
export function factWeight(math, fact) {
  const last = lastOutcome(math, fact.key);
  let weight = last === null ? 2 : last === "first" ? 1 : 4;
  const recent = math.history.slice(-12);
  if (recent.some(item => item.key === fact.key && item.outcome === "first")) weight *= 0.25;
  return weight;
}

function weightedPick(items, weights, random) {
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  let roll = random() * total;
  for (let i = 0; i < items.length; i += 1) {
    roll -= weights[i];
    if (roll < 0) return items[i];
  }
  return items.at(-1);
}

export function pickFact(math, level, { exclude = [], random = Math.random } = {}) {
  const facts = levelFacts(level);
  const pool = facts.filter(fact => !exclude.includes(fact.key));
  const options = pool.length ? pool : facts;
  return weightedPick(options, options.map(fact => factWeight(math, fact)), random);
}

export function pickRelatedFact(math, original, { exclude = [], random = Math.random } = {}) {
  const related = levelFacts(original.level).filter(fact => fact.type === original.type && fact.op === original.op
    && fact.blank === original.blank && fact.key !== original.key);
  const fresh = related.filter(fact => !exclude.includes(fact.key));
  const pool = fresh.length ? fresh : related;
  return pool.length ? weightedPick(pool, pool.map(fact => factWeight(math, fact)), random) : null;
}

/** 一回合 5 題：大多是目前的關卡，第 3 題回頭複習一題前面的關卡（答錯過的優先）。 */
export function makeMathRound(math, { level = math.level, random = Math.random } = {}) {
  const plan = Array(mathRoundSize).fill(level);
  if (level > 0) {
    const missedLevels = [...new Set(math.history
      .filter(item => item.level < level && item.outcome !== "first").map(item => item.level))];
    const earlier = missedLevels.length ? missedLevels : range(0, level - 1);
    plan[2] = earlier[Math.floor(random() * earlier.length)];
  }
  const used = [];
  return plan.map(planned => {
    const fact = pickFact(math, planned, { exclude: used, random });
    used.push(fact.key);
    return fact;
  });
}

/** 草莓題的數字鍵只放兩排：吃掉的答案是 0～9，放進去的答案是 1～10，iPad 橫放不用往下滑。 */
export function storyPad(fact) {
  return fact.type === "add" ? range(1, 10) : range(0, 9);
}

// 放進去的題目用 1～10 的加法（兩邊都至少 1 顆），吃掉的題目盤子裡至少 3 顆。
export function storyPool(type, limit = 10) {
  if (type === "sub") return levelFacts(storyLevel).filter(fact => fact.a >= 3 && fact.a <= limit);
  return [...levelFacts(addStoryLevel - 1), ...levelFacts(addStoryLevel)].filter(fact => fact.answer <= limit);
}

export function pickStoryFact(math, type, { exclude = [], limit = 10, random = Math.random } = {}) {
  const all = storyPool(type, limit);
  const fresh = all.filter(fact => !exclude.includes(fact.key));
  const pool = fresh.length ? fresh : all;
  return { ...weightedPick(pool, pool.map(fact => factWeight(math, fact)), random), story: true };
}

export function makeStoryRound(math, random = Math.random) {
  const pools = { add: storyPool("add"), sub: storyPool("sub") };
  return storyPlan.slice(0, storyRoundSize).map(type => {
    const pool = pools[type];
    const fact = weightedPick(pool, pool.map(item => factWeight(math, item)), random);
    pool.splice(pool.indexOf(fact), 1);
    return { ...fact, story: true };
  });
}

export function startMathQuestion(fact) {
  return { fact, misses: [], helped: false, outcome: null, ...(fact.story ? { moved: [] } : {}) };
}

/** 盤子上的格子數：吃掉題是原本的 a 顆，放進題是 a 顆加上 b 個空位。 */
export const storySlots = fact => fact.type === "add" ? fact.a + fact.b : fact.a;

export function storyReady(state) {
  return !state.fact.story || state.moved.length === state.fact.b;
}

/**
 * 點盤子上的一格。吃掉題：點草莓吃掉、再點一次放回來。
 * 放進題：前 a 格是原本的草莓不能動，後面的空位點了放進一顆、再點一次拿走。
 */
export function toggleStoryBerry(state, index) {
  const { fact, moved } = state;
  if (!fact.story || state.outcome !== null || !Number.isInteger(index) || index < 0 || index >= storySlots(fact)) return state;
  if (fact.type === "add" && index < fact.a) return state;
  if (moved.includes(index)) return { ...state, moved: moved.filter(slot => slot !== index) };
  return storyReady(state) ? state : { ...state, moved: [...moved, index] };
}

/** 孩子自己按「數一數」：之後答對算「提示後答對」。 */
export function useMathHint(state) {
  return state.outcome !== null || state.helped || !storyReady(state) ? state : { ...state, helped: true };
}

export const mathHintVisible = state => state.helped || state.misses.length > 0 || state.outcome === "shown";

/** 答錯後，十格框可以讓孩子逐一點數量、加法或減法的格子。 */
export function mathCountGuide(state) {
  const { fact, misses, outcome, countedCells: counted = [] } = state;
  if (outcome !== null || !misses.length || fact.story || !["count", "add", "sub"].includes(fact.type)) return null;
  const kinds = countedKinds(fact);
  const targets = frameCells(fact).flatMap((cell, index) => kinds.includes(cell) ? [index] : []);
  return { targets, counted, next: targets.find(index => !counted.includes(index)) };
}

export function countMathCell(state, index) {
  const guide = mathCountGuide(state);
  if (!guide?.targets.includes(index) || guide.counted.includes(index)) return state;
  return { ...state, countedCells: [...guide.counted, index] };
}

/** 第二次答錯會顯示答案。已開始跟著數時，先讓孩子點完剩下的格子。 */
export function answerMath(state, value, { keepCounting = false } = {}) {
  if (state.outcome !== null || state.misses.includes(value) || !storyReady(state)) return state;
  if (value === state.fact.answer) return { ...state, outcome: state.misses.length || state.helped ? "hint" : "first" };
  const misses = [...state.misses, value];
  return { ...state, misses, outcome: misses.length >= 2 && !keepCounting ? "shown" : null };
}

export function recordMath(math, fact, outcome, day) {
  math.history.push({ date: day, level: fact.level, key: fact.key, outcome });
  if (math.history.length > historyLimit) math.history.splice(0, math.history.length - historyLimit);
}

/** 這一關的最近表現：最近 6 題裡至少 5 題一次就答對，就算過關。 */
export function levelMastery(math, level) {
  const recent = math.history.filter(item => item.level === level).slice(-6);
  const first = recent.filter(item => item.outcome === "first").length;
  return { answered: recent.length, first, mastered: recent.length >= 6 && first >= 5 };
}

/** 這一回合裡目前關卡的題目（不含複習題）是否全部一次答對。 */
export function perfectRound(results, level) {
  const current = results.filter(item => item.level === level);
  return current.length >= mathRoundSize - 1 && current.every(item => item.outcome === "first");
}

/**
 * 回合結束時記錄並判斷升級；回傳 { leveledUp, level }。
 * 這一回合目前關卡的題目全部一次答對就過關；或者跨回合累積，最近 6 題有 5 題一次答對也過關。
 */
export function finishMathRound(math, results, day, { story = false, shop = false } = {}) {
  const level = story ? storyLevel : shop ? addStoryLevel : math.level;
  const first = results.filter(item => item.outcome === "first").length;
  math.rounds.push({ date: day, level, first, total: results.length, ...(story ? { story: true } : {}), ...(shop ? { shop: true } : {}) });
  if (math.rounds.length > roundLimit) math.rounds.splice(0, math.rounds.length - roundLimit);
  // 草莓故事和小商店是動手玩的額外玩法，只記回合，不影響關卡。
  if (story || shop) return { leveledUp: false, level };
  const canLevelUp = level === math.unlocked && level < mathLevels.length - 1;
  if (canLevelUp && (perfectRound(results, level) || levelMastery(math, level).mastered)) {
    math.unlocked = level + 1;
    math.level = level + 1;
    return { leveledUp: true, level: math.level };
  }
  return { leveledUp: false, level };
}

/** 家長頁用：某一關裡最常答錯的題目。 */
export function troubleFacts(math, level, limit = 4) {
  const misses = new Map();
  for (const item of math.history) {
    if (item.level !== level) continue;
    if (item.outcome === "first") misses.delete(item.key);
    else misses.set(item.key, (misses.get(item.key) ?? 0) + 1);
  }
  return [...misses.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([key]) => key);
}

/** 家長頁顯示題目用，例如 "7-3" → "7 − 3"。 */
export function factLabel(key) {
  const [type, n] = key.split(":");
  if (type === "count") return `數 ${n} 個`;
  if (type === "make10") return `${n} 湊 10`;
  return key.replace(/[+=-]/g, sign => ` ${sign === "-" ? "−" : sign} `);
}

/**
 * 從「搬移學習紀錄」的文字裡取出數學紀錄；舊版的紀錄沒有數學就回傳 null。
 * 有數學但格式壞掉時丟出錯誤，不會變成空白紀錄蓋掉原本的資料。
 */
export function mathFromTransfer(text) {
  let data;
  try {
    data = JSON.parse(String(text ?? "").trim());
  } catch {
    return null;
  }
  if (!isObject(data) || data.math === undefined) return null;
  return validateMath(data.math);
}

export function mathRoundsOn(math, day) {
  return math.rounds.filter(round => round.date === day).length;
}
