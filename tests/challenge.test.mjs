import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { createProgress, markLearned, recordRecall, skillLevel, makeReview, newCards } from "../dist/learning.js";
import { challengeDue, makeChallenge, challengeSummary, challengeLimit, batchesSinceChallenge } from "../dist/challenge.js";

function teach(progress, date, count = 4) {
  const learned = newCards(progress, count);
  for (const symbol of learned) markLearned(progress, symbol, date);
  const session = { date, reviews: [], learned };
  progress.sessions.push(session);
  progress.lastSession = session;
  return learned;
}

test("a challenge is suggested after every two batches of new sounds", () => {
  const p = createProgress();
  assert.equal(challengeDue(p), false);
  teach(p, "2026-11-30");
  assert.equal(challengeDue(p), false, "一批還不用");
  p.sessions.push({ date: "2026-12-01", reviews: [], learned: [] });
  assert.equal(challengeDue(p), false, "只複習的那天不算一批");
  teach(p, "2026-12-07");
  assert.equal(batchesSinceChallenge(p), 2);
  assert.equal(challengeDue(p), true);
  p.challenges = [{ date: "2026-12-07", results: [] }];
  assert.equal(challengeDue(p), false, "闖過關就重新計算");
  teach(p, "2026-12-14");
  teach(p, "2026-12-21");
  assert.equal(challengeDue(p), true);
});

test("a challenge checks the sounds that have gone longest without a check", () => {
  const p = createProgress();
  teach(p, "2026-11-30");
  teach(p, "2026-12-07");
  for (const symbol of ["ㄈ", "ㄊ", "ㄋ", "ㄌ", "ㄍ", "ㄎ"]) recordRecall(p, symbol, "independent", "2026-12-07");
  recordRecall(p, "ㄈ", "independent", "2026-11-23");
  p.entries["ㄈ"].recall.reverse(); // ㄈ 最後一次抽查是 11/23
  const picked = makeChallenge(p, { limit: 5, random: () => 0 });
  assert.deepEqual(new Set(picked), new Set(["ㄅ", "ㄆ", "ㄇ", "ㄉ", "ㄈ"]), "沒抽查過的新音和最久的 ㄈ");
  assert.equal(new Set(picked).size, picked.length);
});

test("a challenge has at most 12 sounds and only learned ones", () => {
  const p = createProgress();
  for (const date of ["2026-11-30", "2026-12-07", "2026-12-14", "2026-12-21", "2026-12-28"]) teach(p, date);
  const learned = Object.keys(p.entries);
  assert.equal(learned.length, 22);
  const picked = makeChallenge(p);
  assert.equal(picked.length, challengeLimit);
  assert.ok(picked.every(symbol => learned.includes(symbol)));
  assert.deepEqual(makeChallenge(createProgress(), { random: () => 0 }).sort(), ["ㄈ", "ㄊ"].sort());
});

test("challenge results count as oral recall and send forgotten sounds back to the weekend review", () => {
  const p = createProgress();
  teach(p, "2026-11-30");
  for (const symbol of ["ㄈ", "ㄊ", "ㄋ", "ㄌ", "ㄍ", "ㄎ"]) recordRecall(p, symbol, "independent", "2026-12-07");
  teach(p, "2026-12-07");
  const challenge = { date: "2026-12-08", results: [] };
  for (const [symbol, outcome] of [["ㄈ", "independent"], ["ㄋ", "model"], ["ㄎ", "hint"], ["ㄌ", "independent"]]) {
    recordRecall(p, symbol, outcome, challenge.date);
    challenge.results.push({ symbol, outcome });
  }
  assert.deepEqual(challengeSummary(challenge), { total: 4, independent: ["ㄈ", "ㄌ"], hint: ["ㄎ"], model: ["ㄋ"] });
  assert.equal(skillLevel(p.entries["ㄋ"]), "需要示範");
  const review = makeReview(p, "2026-12-14");
  assert.ok(["ㄅ", "ㄆ", "ㄇ", "ㄉ"].every(symbol => review.includes(symbol)), "上次新學的照常抽查");
  assert.ok(review.includes("ㄋ") && review.includes("ㄎ"), "闖關沒念出來的音回到週末複習：" + review.join(""));
  assert.equal(review.length, 6);
});

test("weekend review fills up to six cards when only a few sounds were new", () => {
  const p = createProgress();
  teach(p, "2026-11-30");
  teach(p, "2026-12-07", 2);
  const review = makeReview(p, "2026-12-14");
  assert.equal(review.length, 6, "2 張新學的 + 4 張舊的");
  assert.ok(["ㄅ", "ㄆ"].every(symbol => review.includes(symbol)));
});

test("the challenge module ships with the offline cache", () => {
  const sw = readFileSync(new URL("../dist/sw.js", import.meta.url), "utf8");
  assert.ok(sw.includes('"challenge.js"'));
});

test("the storage module ships with the offline cache", () => {
  const sw = readFileSync(new URL("../dist/sw.js", import.meta.url), "utf8");
  assert.ok(sw.includes('"storage.js"'));
});
