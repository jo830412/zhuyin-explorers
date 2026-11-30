import assert from "node:assert/strict";
import { test } from "node:test";
import { createProgress, markLearned, recordRecall, makeReview, newCards, reviewGroup, cards } from "../dist/learning.js";

function teach(progress, date, count = 4) {
  const learned = newCards(progress, count);
  for (const symbol of learned) markLearned(progress, symbol, date);
  const session = { date, reviews: [], learned };
  progress.sessions.push(session);
  progress.lastSession = session;
  return learned;
}

const sameSet = (actual, expected, message) => assert.deepEqual(new Set(actual), new Set(expected), message);

test("once the newest batch has been checked, weak older sounds get the places", () => {
  // 計畫裡重現的情境：最後一批 ㄋㄌㄍㄎ 都已在學習日之後自己念對，ㄅㄆㄇㄉ 最近都需要示範。
  const p = createProgress();
  const older = { date: "2026-11-16", reviews: [], learned: ["ㄅ", "ㄆ", "ㄇ", "ㄉ"] };
  const newest = { date: "2026-11-23", reviews: [], learned: ["ㄋ", "ㄌ", "ㄍ", "ㄎ"] };
  for (const session of [older, newest]) {
    for (const symbol of session.learned) markLearned(p, symbol, session.date);
    p.sessions.push(session);
  }
  p.lastSession = newest;
  for (const symbol of ["ㄋ", "ㄌ", "ㄍ", "ㄎ"]) {
    recordRecall(p, symbol, "independent", "2026-11-29");
    recordRecall(p, symbol, "independent", "2026-11-30");
  }
  for (const symbol of ["ㄈ", "ㄊ"]) recordRecall(p, symbol, "independent", "2026-11-30");
  for (const symbol of ["ㄅ", "ㄆ", "ㄇ", "ㄉ"]) recordRecall(p, symbol, "model", "2026-11-30");
  const review = makeReview(p, "2026-12-06");
  assert.equal(review.length, 6);
  assert.ok(["ㄅ", "ㄆ", "ㄇ", "ㄉ"].every(symbol => review.includes(symbol)), "四個需要示範的音都入選：" + review.join(""));
  assert.ok(review.every(symbol => p.entries[symbol]), "只選學過的音");
});

test("the newest batch still comes first until it has a check after the learning day", () => {
  const p = createProgress();
  teach(p, "2026-11-23");
  for (const symbol of ["ㄈ", "ㄊ", "ㄋ", "ㄌ", "ㄍ", "ㄎ"]) recordRecall(p, symbol, "model", "2026-11-29");
  const batch = teach(p, "2026-11-30");
  // 同一天跟讀、同一天自己答對都不算學習日之後的抽查。
  recordRecall(p, "ㄅ", "independent", "2026-11-30");
  recordRecall(p, "ㄆ", "model", "2026-11-30");
  const review = makeReview(p, "2026-12-06");
  assert.ok(batch.every(symbol => review.includes(symbol)), "最新四張還沒延後抽查：" + review.join(""));
  assert.equal(reviewGroup(p, "ㄅ", "2026-12-06"), 0);
  recordRecall(p, "ㄅ", "independent", "2026-12-06");
  assert.notEqual(reviewGroup(p, "ㄅ", "2026-12-07"), 0, "隔天以後抽查過就回到一般排序");
});

test("an entry without a learned date uses its session date", () => {
  const p = createProgress();
  p.entries["ㄋ"] = {};
  const session = { date: "2026-11-30", reviews: [], learned: ["ㄋ"] };
  p.sessions.push(session);
  p.lastSession = session;
  recordRecall(p, "ㄋ", "independent", "2026-11-30");
  assert.equal(reviewGroup(p, "ㄋ", "2026-12-06"), 0);
  recordRecall(p, "ㄋ", "independent", "2026-12-06");
  assert.notEqual(reviewGroup(p, "ㄋ", "2026-12-07"), 0);
});

test("choosing review only still picks by how he actually did", () => {
  const p = createProgress();
  teach(p, "2026-11-23");
  for (const symbol of ["ㄈ", "ㄊ", "ㄋ", "ㄌ", "ㄍ", "ㄎ"]) recordRecall(p, symbol, "independent", "2026-11-29");
  // 11/29 只複習（lastSession 仍是 11/23 那批），ㄍ 那次需要提示。
  p.sessions.push({ date: "2026-11-29", reviews: [], learned: [] });
  recordRecall(p, "ㄍ", "hint", "2026-11-29");
  const review = makeReview(p, "2026-12-06");
  assert.ok(review.includes("ㄍ"));
  assert.equal(reviewGroup(p, "ㄋ", "2026-12-06"), 3, "已驗收、已到期");
});

test("the order of groups and ties is fixed: oldest check first, then teaching order", () => {
  const p = createProgress();
  for (const date of ["2026-10-05", "2026-10-12", "2026-10-19", "2026-10-26", "2026-11-02", "2026-11-09", "2026-11-16", "2026-11-23", "2026-11-30"]) teach(p, date);
  assert.equal(Object.keys(p.entries).length, 37);
  // 全部先在學習日之後各抽查一次、自己念對。
  for (const symbol of Object.keys(p.entries)) recordRecall(p, symbol, "independent", "2026-12-01");
  // 九個弱音，抽查日期不同。
  const weak = ["ㄅ", "ㄆ", "ㄇ", "ㄉ", "ㄋ", "ㄌ", "ㄍ", "ㄎ", "ㄏ"];
  weak.forEach((symbol, i) => recordRecall(p, symbol, "model", i < 3 ? "2026-12-03" : "2026-12-02"));
  const first = makeReview(p, "2026-12-05");
  assert.equal(first.length, 6, "最多 6 張");
  assert.equal(new Set(first).size, 6);
  sameSet(first, ["ㄉ", "ㄋ", "ㄌ", "ㄍ", "ㄎ", "ㄏ"], "抽查日期較久的先選");
  // 這輪念完（今天都還要示範），下一輪換成上次沒選到的弱音。
  for (const symbol of first) recordRecall(p, symbol, "model", "2026-12-05");
  const second = makeReview(p, "2026-12-06");
  assert.ok(["ㄅ", "ㄆ", "ㄇ"].every(symbol => second.includes(symbol)), "上一輪沒選到的弱音：" + second.join(""));
  assert.ok(second.every(symbol => p.entries[symbol]), "只選學過的音");
  assert.ok(cards.length === 37);
});

test("sounds without any oral record come before familiar sounds that are not due", () => {
  const p = createProgress();
  teach(p, "2026-11-23");
  for (const symbol of ["ㄈ", "ㄊ", "ㄋ", "ㄌ"]) {
    recordRecall(p, symbol, "independent", "2026-11-29");
    recordRecall(p, symbol, "independent", "2026-11-30");
  }
  teach(p, "2026-11-30", 2); // ㄅㄆ
  recordRecall(p, "ㄅ", "independent", "2026-12-01");
  recordRecall(p, "ㄆ", "independent", "2026-12-01");
  // ㄍㄎ 從沒口頭抽查過；其他都是剛答對、未到期。
  const review = makeReview(p, "2026-12-02");
  assert.ok(review.includes("ㄍ") && review.includes("ㄎ"));
  assert.equal(reviewGroup(p, "ㄍ", "2026-12-02"), 2);
  assert.equal(reviewGroup(p, "ㄈ", "2026-12-02"), 4);
});
