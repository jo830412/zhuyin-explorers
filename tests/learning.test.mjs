import assert from "node:assert/strict";
import { test } from "node:test";
import { cards, createProgress, makeReview, newCards, markLearned, recordRecall, skillLevel, makeGame, recordGame } from "../dist/learning.js";

test("starts with prior practice first and the requested first four new sounds", () => {
  const progress = createProgress();
  assert.equal(cards.length, 37);
  assert.deepEqual(new Set(makeReview(progress, "2026-11-30")), new Set(["ㄈ", "ㄊ"]));
  assert.deepEqual(newCards(progress, 4), ["ㄋ", "ㄌ", "ㄍ", "ㄎ"]);
});

test("the next weekend includes recently taught cards plus an old one", () => {
  const progress = createProgress();
  for (const symbol of ["ㄋ", "ㄌ", "ㄍ", "ㄎ"]) markLearned(progress, symbol, "2026-11-30");
  const review = makeReview(progress, "2026-12-07");
  assert.ok(["ㄋ", "ㄌ", "ㄍ", "ㄎ"].every(symbol => review.includes(symbol)));
  assert.ok(review.some(symbol => ["ㄈ", "ㄊ"].includes(symbol)));
  assert.deepEqual(newCards(progress, 2), ["ㄅ", "ㄆ"]);
});

test("new cards and choice games do not establish independent reading", () => {
  const progress = createProgress();
  markLearned(progress, "ㄋ", "2026-11-30");
  recordGame(progress, "ㄋ", "first", "2026-11-30");
  assert.equal(skillLevel(progress.entries["ㄋ"]), "已練習");
  recordRecall(progress, "ㄋ", "independent", "2026-11-30");
  recordRecall(progress, "ㄋ", "independent", "2026-11-30");
  assert.equal(skillLevel(progress.entries["ㄋ"]), "能自己念");
  recordRecall(progress, "ㄋ", "independent", "2026-12-07");
  assert.equal(skillLevel(progress.entries["ㄋ"]), "已熟練");
  recordRecall(progress, "ㄋ", "hint", "2026-12-08");
  assert.equal(skillLevel(progress.entries["ㄋ"]), "提示後答對");
});

test("a one-question game always includes the chosen sound exactly once", () => {
  const progress = createProgress();
  const first = makeGame(progress, "2026-11-30");
  const next = makeGame(progress, "2026-11-30", first.symbol);
  assert.equal(first.options.length, 2);
  assert.equal(new Set(first.options).size, first.options.length);
  assert.ok(first.options.includes(first.symbol));
  assert.notEqual(first.symbol, next.symbol);
});
