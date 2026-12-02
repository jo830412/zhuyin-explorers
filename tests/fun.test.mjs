import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { createProgress, markLearned, recordPractice, starsOn, awardStar } from "../dist/learning.js";
import { makeQuestion, practiceAvailability, startQuestion, solveQuestion, answerQuestion } from "../dist/practice.js";
import { huntIdeas } from "../dist/practice-content.js";
import {
  startMemory, flipMemory, closeMemory, memoryDone, memoryResults, traceScore,
  shopItems, makeShopRound, startShop, addCoin, removeCoin, trayTotal, payShop, useShopHint, exactCoins,
} from "../dist/fun.js";

const day = "2026-12-02";
const dist = new URL("../dist/", import.meta.url);

// 只學過這些音（createProgress 預設的 ㄈ、ㄊ 也拿掉）。
function learned(symbols) {
  const p = createProgress();
  p.entries = {};
  for (const symbol of symbols) markLearned(p, symbol, day);
  return p;
}

// ---- 翻牌配對 ----

const deck = [
  { symbol: "ㄅ", face: "symbol" }, { symbol: "ㄆ", face: "picture" },
  { symbol: "ㄆ", face: "symbol" }, { symbol: "ㄅ", face: "picture" },
];

test("memory deals a symbol card and a picture card for up to four learned sounds", () => {
  assert.equal(makeQuestion(learned(["ㄈ"]), { kind: "memory", day }), null);
  const q = makeQuestion(learned(["ㄈ", "ㄊ", "ㄋ", "ㄌ", "ㄍ", "ㄎ"]), { kind: "memory", day, random: () => 0.3 });
  assert.equal(q.cards.length, 8);
  const symbols = new Set(q.cards.map(card => card.symbol));
  assert.equal(symbols.size, 4);
  for (const symbol of symbols) {
    const pair = q.cards.filter(card => card.symbol === symbol);
    assert.deepEqual(pair.map(card => card.face).sort(), ["picture", "symbol"]);
    assert.ok(pair.find(card => card.face === "picture").image);
  }
  assert.equal(practiceAvailability(learned(["ㄈ", "ㄊ"]), "memory").ready, true);
});

test("two matching cards stay open, two different ones close again", () => {
  let state = startMemory(deck);
  state = flipMemory(state, 0);
  assert.deepEqual(state.open, [0]);
  assert.equal(flipMemory(state, 0), state, "同一張不能翻兩次");
  state = flipMemory(state, 1);
  assert.equal(state.last, "miss");
  assert.deepEqual(state.open, [0, 1]);
  assert.deepEqual(closeMemory(state).open, []);
  state = flipMemory(state, 3); // 直接點下一張也會先把翻錯的蓋回去
  assert.deepEqual(state.open, [3]);
  state = flipMemory(state, 0);
  assert.equal(state.last, "match");
  assert.deepEqual(state.matched, [3, 0]);
  assert.equal(flipMemory(state, 0), state, "配好的牌不能再翻");
  state = flipMemory(flipMemory(state, 1), 2);
  assert.ok(memoryDone(state));
});

test("only a miss after the partner was already seen counts against that pair", () => {
  let state = startMemory(deck);
  state = flipMemory(flipMemory(state, 0), 1); // 第一次探路：不算
  assert.deepEqual(state.misses, {});
  state = flipMemory(flipMemory(state, 3), 2); // ㄅ 圖的另一半（0）看過了，還翻 2：ㄅ 記一次
  assert.deepEqual(state.misses, { ㄅ: 1 });
  state = flipMemory(flipMemory(state, 3), 0);
  state = flipMemory(flipMemory(state, 1), 2);
  assert.deepEqual(memoryResults(state), [{ symbol: "ㄅ", outcome: "hint" }, { symbol: "ㄆ", outcome: "first" }]);
});

test("a whole memory game can record every pair but give only one star", () => {
  const p = learned(["ㄅ", "ㄆ"]);
  assert.equal(recordPractice(p, { kind: "memory", target: "ㄅ", outcome: "first", day, star: false }), false);
  assert.equal(recordPractice(p, { kind: "memory", target: "ㄆ", outcome: "hint", day, star: false }), false);
  assert.equal(starsOn(p, day), 0);
  assert.equal(p.entries["ㄅ"].practice.memory.first, 1);
  assert.equal(awardStar(p, day), true);
  assert.equal(starsOn(p, day), 1);
});

// ---- 戳泡泡、尋寶、描注音 ----

test("bubbles offer four learned sounds and play the target sound", () => {
  const p = learned(["ㄅ", "ㄆ", "ㄇ", "ㄈ", "ㄉ"]);
  const q = makeQuestion(p, { kind: "bubble", day, random: () => 0.4 });
  assert.equal(q.kind, "bubble");
  assert.equal(q.choices.length, 4);
  assert.equal(new Set(q.choices).size, 4);
  assert.ok(q.choices.includes(q.target));
  assert.ok(q.prompt.audio);
  const wrong = q.choices.find(choice => choice !== q.target);
  assert.equal(answerQuestion(answerQuestion(startQuestion(q), wrong), q.target).outcome, "hint");
  const few = makeQuestion(learned(["ㄅ", "ㄆ"]), { kind: "bubble", day, random: () => 0 });
  assert.equal(few.choices.length, 2);
});

test("home hunts only ask for sounds with household ideas, and a hint makes it a hint", () => {
  const p = learned(["ㄛ", "ㄅ"]);
  for (const random of [() => 0, () => 0.99]) {
    assert.equal(makeQuestion(p, { kind: "hunt", day, random }).target, "ㄅ");
  }
  const q = makeQuestion(p, { kind: "hunt", day, random: () => 0 });
  assert.deepEqual(q.prompt.ideas, huntIdeas["ㄅ"]);
  assert.equal(solveQuestion(startQuestion(q)).outcome, "first");
  assert.equal(solveQuestion(startQuestion(q), true).outcome, "hint");
  const solved = solveQuestion(startQuestion(q));
  assert.equal(solveQuestion(solved, true), solved, "完成後不能再改");
});

test("every hunt idea names the reading of its first character, starting with that sound", () => {
  for (const [symbol, ideas] of Object.entries(huntIdeas)) {
    for (const idea of ideas) {
      const reading = idea.match(/（(.+?)）/)?.[1];
      assert.ok(reading, `${symbol}：${idea} 要寫注音`);
      assert.equal(reading[0], symbol, `${idea} 的開頭不是 ${symbol}`);
    }
  }
});

test("choice questions cannot be finished without choosing", () => {
  const q = makeQuestion(learned(["ㄅ", "ㄆ"]), { kind: "listen", day, random: () => 0 });
  const state = startQuestion(q);
  assert.equal(solveQuestion(state), state);
});

test("tracing passes when most of the letter is covered without wandering off", () => {
  // 10 格的小例子：字在 0～4，加寬後允許 0～6。
  const guide = [1, 1, 1, 1, 1, 0, 0, 0, 0, 0];
  const allowed = [1, 1, 1, 1, 1, 1, 1, 0, 0, 0];
  assert.equal(traceScore({ guide, allowed, ink: Array(10).fill(0) }).passed, false);
  const most = traceScore({ guide, allowed, ink: [1, 1, 1, 0, 0, 1, 0, 0, 0, 0] });
  assert.equal(most.coverage, 0.6);
  assert.equal(most.passed, true);
  const scribble = traceScore({ guide, allowed, ink: [1, 1, 1, 1, 1, 0, 0, 1, 1, 1] });
  assert.equal(scribble.coverage, 1);
  assert.equal(scribble.passed, false, "整片亂塗不算");
  assert.equal(traceScore({ guide, allowed, ink: [1, 1, 0, 0, 0, 0, 0, 0, 0, 0] }).passed, false);
});

test("tracing gives coverage tolerance to a centered stroke without excusing ink outside", () => {
  const guide = [1, 1, 1, 1, 1, 0, 0, 0, 0, 0];
  const allowed = [1, 1, 1, 1, 1, 1, 1, 0, 0, 0];
  const ink = [0, 1, 1, 1, 0, 0, 0, 0, 0, 0];
  const coverageInk = [1, 1, 1, 1, 1, 1, 1, 1, 0, 0];
  const centered = traceScore({ guide, allowed, ink, coverageInk }, { cover: 0.82 });
  assert.deepEqual(centered, { coverage: 1, outside: 0, passed: true });

  const spilled = traceScore({
    guide, allowed, coverageInk, ink: [0, 1, 1, 1, 0, 0, 0, 1, 1, 0],
  }, { cover: 0.82 });
  assert.deepEqual(spilled, { coverage: 1, outside: 0.4, passed: false });
});

test("tracing works with any learned sound", () => {
  const q = makeQuestion(learned(["ㄅ"]), { kind: "trace", day, random: () => 0 });
  assert.equal(q.target, "ㄅ");
  assert.deepEqual(q.choices, []);
});

// ---- 數學小商店 ----

test("a shop round has three different prices and at least one needs a five", () => {
  for (const random of [() => 0, () => 0.5, () => 0.999, Math.random]) {
    const items = makeShopRound(random);
    assert.equal(items.length, 3);
    assert.equal(new Set(items.map(item => item.price)).size, 3);
    assert.ok(items.some(item => item.price >= 6));
    for (const item of items) assert.ok(item.price >= 1 && item.price <= 10);
  }
  for (const item of shopItems) assert.equal(exactCoins(item.price).reduce((a, b) => a + b, 0), item.price);
});

test("paying the exact amount buys the item the first time", () => {
  const apple = shopItems.find(item => item.price === 7);
  let state = startShop(apple);
  assert.equal(payShop(state), state, "盤子空的不能付");
  state = addCoin(addCoin(addCoin(state, 5), 1), 1);
  assert.equal(trayTotal(state), 7);
  assert.equal(addCoin(state, 3), state, "只有 1 元和 5 元");
  assert.equal(payShop(state).outcome, "first");
});

test("too much or too little is explained, and the second wrong payment shows the coins", () => {
  const item = shopItems.find(candidate => candidate.price === 6);
  let state = addCoin(addCoin(startShop(item), 5), 5);
  state = payShop(state);
  assert.equal(state.outcome, null);
  assert.equal(state.feedback, "much");
  state = removeCoin(state, 1);
  assert.equal(trayTotal(state), 5);
  assert.equal(state.feedback, null);
  state = payShop(state);
  assert.equal(state.outcome, "shown");
  assert.equal(state.feedback, "little");
  assert.deepEqual(state.tray, [5, 1]);
});

test("counting together or one wrong payment still buys it, as a hint", () => {
  const item = shopItems.find(candidate => candidate.price === 3);
  const helped = useShopHint(startShop(item));
  assert.equal(payShop(addCoin(addCoin(addCoin(helped, 1), 1), 1)).outcome, "hint");
  let state = payShop(addCoin(startShop(item), 1));
  state = payShop(addCoin(addCoin(state, 1), 1));
  assert.equal(state.outcome, "hint");
});

test("the tray never holds more than ten dollars", () => {
  let state = startShop(shopItems[0]);
  state = addCoin(addCoin(state, 5), 5);
  assert.equal(addCoin(state, 1), state);
});

test("the new game module ships with the offline cache", () => {
  const sw = readFileSync(new URL("sw.js", dist), "utf8");
  assert.ok(sw.includes('"fun.js"'));
});
