// 動手玩的小遊戲邏輯：翻牌配對、描注音的判斷、數學小商店。畫面在 app.js，這裡只放可以測試的狀態變化。

// ---- 翻牌配對 ----

/** cards 由 practice.js 的翻牌題目提供：[{ symbol, face: "symbol" | "picture", ... }]。 */
export function startMemory(cards) {
  return { cards, open: [], matched: [], seen: [], misses: {}, last: null };
}

const partnerOf = (cards, index) =>
  cards.findIndex((card, i) => i !== index && card.symbol === cards[index].symbol);

/**
 * 翻一張牌。翻開第二張時判斷是不是一對；不是一對時兩張先留著給孩子看，
 * 下一次點牌（或畫面自己蓋回去，見 closeMemory）才蓋回去。
 * 只有「另一半已經看過，卻還是翻錯」才記一次失誤，一開始亂翻探路不算。
 */
export function flipMemory(state, index) {
  const { cards } = state;
  if (!Number.isInteger(index) || index < 0 || index >= cards.length) return state;
  if (state.matched.includes(index) || state.open.includes(index)) return state;
  const open = state.open.length === 2 ? [index] : [...state.open, index];
  if (open.length < 2) return { ...state, open, last: null };
  const [first, second] = open;
  const seen = [...new Set([...state.seen, first])];
  if (cards[first].symbol === cards[second].symbol) {
    return { ...state, open: [], matched: [...state.matched, first, second], seen: [...new Set([...seen, second])], last: "match" };
  }
  // 第一張牌的另一半之前就翻過了，第二張卻沒有去找它：算這一對翻錯一次。
  const misses = { ...state.misses };
  if (state.seen.includes(partnerOf(cards, first))) misses[cards[first].symbol] = (misses[cards[first].symbol] ?? 0) + 1;
  return { ...state, open, seen: [...new Set([...seen, second])], misses, last: "miss" };
}

/** 把翻錯的兩張蓋回去。 */
export function closeMemory(state) {
  return state.open.length === 2 ? { ...state, open: [], last: null } : state;
}

export const memoryDone = state => state.matched.length === state.cards.length;

/** 每一對的結果：翻錯過算 hint，否則 first。 */
export function memoryResults(state) {
  const symbols = [...new Set(state.cards.map(card => card.symbol))];
  return symbols.map(symbol => ({ symbol, outcome: state.misses[symbol] ? "hint" : "first" }));
}

// ---- 描注音 ----

/**
 * 判斷描得好不好。遮罩陣列都一樣長，每格是 0 或 1：
 * guide 是字本身，allowed 是字加寬一圈，ink 是實際筆跡。
 * coverageInk 可以比實際筆跡略寬，讓沿著粗底字中央描也算覆蓋。
 * coverage：字被描到的比例；outside：畫到字外面的比例。
 */
export function traceScore({ guide, allowed, ink, coverageInk = ink }, { cover = 0.6, spill = 0.3 } = {}) {
  let guideCount = 0;
  let covered = 0;
  let inkCount = 0;
  let outsideCount = 0;
  for (let i = 0; i < guide.length; i += 1) {
    if (guide[i]) {
      guideCount += 1;
      if (coverageInk[i]) covered += 1;
    }
    if (ink[i]) {
      inkCount += 1;
      if (!allowed[i]) outsideCount += 1;
    }
  }
  const coverage = guideCount ? covered / guideCount : 0;
  const outside = inkCount ? outsideCount / inkCount : 0;
  return { coverage, outside, passed: coverage >= cover && outside <= spill };
}

// ---- 數學小商店 ----

export const shopItems = [
  { name: "香蕉", icon: "🍌", price: 2 },
  { name: "蘋果", icon: "🍎", price: 3 },
  { name: "鉛筆", icon: "✏️", price: 4 },
  { name: "餅乾", icon: "🍪", price: 5 },
  { name: "果汁", icon: "🧃", price: 6 },
  { name: "氣球", icon: "🎈", price: 7 },
  { name: "冰淇淋", icon: "🍦", price: 8 },
  { name: "布丁", icon: "🍮", price: 9 },
  { name: "小熊", icon: "🧸", price: 10 },
];

export const shopCoins = [1, 5];
export const shopRoundSize = 3;
const shopLimit = 10;

/** 一回合 3 樣東西，價錢不重複；至少一樣要用到 5 元（6 元以上）。 */
export function makeShopRound(random = Math.random) {
  const pool = [...shopItems];
  const take = list => list.splice(Math.min(list.length - 1, Math.floor(random() * list.length)), 1)[0];
  const big = take(pool.filter(item => item.price >= 6));
  pool.splice(pool.indexOf(big), 1);
  const items = [big, take(pool), take(pool)];
  for (let i = items.length - 1; i > 0; i -= 1) {
    const other = Math.floor(random() * (i + 1));
    [items[i], items[other]] = [items[other], items[i]];
  }
  return items;
}

export function startShop(item) {
  return { item, tray: [], misses: 0, helped: false, outcome: null, feedback: null };
}

export const trayTotal = state => state.tray.reduce((sum, coin) => sum + coin, 0);

/** 放一枚硬幣到盤子上；盤子最多放到 10 元。 */
export function addCoin(state, value) {
  if (state.outcome !== null || !shopCoins.includes(value) || trayTotal(state) + value > shopLimit) return state;
  return { ...state, tray: [...state.tray, value], feedback: null };
}

/** 把盤子上的一枚硬幣拿回來。 */
export function removeCoin(state, index) {
  if (state.outcome !== null || !Number.isInteger(index) || index < 0 || index >= state.tray.length) return state;
  return { ...state, tray: state.tray.filter((_, i) => i !== index), feedback: null };
}

export function useShopHint(state) {
  return state.outcome !== null || state.helped ? state : { ...state, helped: true };
}

/** 用最少的硬幣湊出價錢：先放 5 元，再放 1 元。 */
export function exactCoins(price) {
  return [...Array(Math.floor(price / 5)).fill(5), ...Array(price % 5).fill(1)];
}

/**
 * 付錢。剛好就買到（一次對算 first，數過或付錯過算 hint）；
 * 太多或不夠先告訴他，付錯第二次就由店員示範正確的錢。
 */
export function payShop(state) {
  if (state.outcome !== null || !state.tray.length) return state;
  const total = trayTotal(state);
  if (total === state.item.price) {
    return { ...state, outcome: state.misses || state.helped ? "hint" : "first", feedback: null };
  }
  const misses = state.misses + 1;
  const feedback = total > state.item.price ? "much" : "little";
  if (misses >= 2) return { ...state, misses, feedback, outcome: "shown", tray: exactCoins(state.item.price) };
  return { ...state, misses, feedback };
}

export function shopSpeech(item) {
  return `${item.name}要 ${item.price} 元，請拿出 ${item.price} 元。`;
}
