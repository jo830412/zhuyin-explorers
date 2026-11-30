import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createProgress, markLearned, recordRecall, recordGame, recordPractice, practiceSummary,
  starsOn, dailyGoal, skillLevel, parseProgress, exportProgress, recommendNewCount, stickerDays,
} from "../dist/learning.js";
import { focusWeight, practiceFocus, makeQuestion } from "../dist/practice.js";

const day = "2026-12-02";

function weekAfterLesson() {
  const p = createProgress();
  for (const symbol of ["ㄋ", "ㄌ", "ㄍ", "ㄎ"]) markLearned(p, symbol, "2026-11-30");
  p.lastSession = { date: "2026-11-30", reviews: [], learned: ["ㄋ", "ㄌ", "ㄍ", "ㄎ"] };
  for (const symbol of ["ㄈ", "ㄊ"]) {
    recordRecall(p, symbol, "independent", "2026-11-23");
    recordRecall(p, symbol, "independent", "2026-11-30");
  }
  return p;
}

test("each game kind is recorded on its own and never counts as reading aloud", () => {
  const p = weekAfterLesson();
  recordPractice(p, { kind: "picture", target: "ㄋ", outcome: "first", day });
  recordPractice(p, { kind: "picture", target: "ㄋ", outcome: "hint", day });
  recordPractice(p, { kind: "contrast", target: "ㄋ", outcome: "shown", day });
  assert.deepEqual(p.entries["ㄋ"].practice.picture, { count: 2, first: 1, hint: 1, shown: 0, lastDay: day, lastOutcome: "hint" });
  assert.equal(p.entries["ㄋ"].practice.contrast.shown, 1);
  assert.equal(skillLevel(p.entries["ㄋ"]), "已練習");
  assert.equal(skillLevel(p.entries["ㄈ"]), "已熟練");
});

test("skipped questions and unlearned symbols leave no record", () => {
  const p = weekAfterLesson();
  assert.equal(recordPractice(p, { kind: "listen", target: "ㄋ", outcome: "skipped", day }), false);
  assert.equal(recordPractice(p, { kind: "listen", target: "ㄅ", outcome: "first", day }), false);
  assert.equal(p.entries["ㄋ"].practice, undefined);
  assert.equal(p.entries["ㄅ"], undefined);
  assert.equal(starsOn(p, day), 0);
});

test("finding the answer earns a star, being shown it does not", () => {
  const p = weekAfterLesson();
  assert.equal(recordPractice(p, { kind: "listen", target: "ㄋ", outcome: "first", day }), true);
  assert.equal(recordPractice(p, { kind: "listen", target: "ㄌ", outcome: "hint", day }), true);
  assert.equal(recordPractice(p, { kind: "listen", target: "ㄍ", outcome: "shown", day }), false);
  assert.equal(starsOn(p, day), 2);
  assert.equal(starsOn(p, "2026-12-03"), 0);
  assert.equal(dailyGoal, 3);
  assert.deepEqual(parseProgress(exportProgress(p)).stars, { [day]: 2 }, "星星跟著匯出匯入");
});

test("old listen totals are kept and shown next to the new counts", () => {
  const p = weekAfterLesson();
  recordGame(p, "ㄈ", "first", "2026-11-25");
  recordGame(p, "ㄈ", "hint", "2026-11-26");
  recordPractice(p, { kind: "listen", target: "ㄈ", outcome: "first", day });
  const summary = practiceSummary(p.entries["ㄈ"]);
  assert.equal(summary.legacy, 2);
  assert.equal(summary.total, 3);
  assert.equal(summary.kinds.listen.count, 1);
  assert.equal(p.entries["ㄈ"].game.count, 2, "舊欄位不被改寫");
  assert.equal(practiceSummary(undefined).total, 0);
});

test("this week's new sounds and recent misses come up more often", () => {
  const p = weekAfterLesson();
  assert.ok(focusWeight(p, "ㄋ", day) > focusWeight(p, "ㄈ", day), "新學的比已熟練的多");
  recordPractice(p, { kind: "listen", target: "ㄊ", outcome: "shown", day: "2026-12-01" });
  assert.ok(focusWeight(p, "ㄊ", day) > focusWeight(p, "ㄈ", day), "答錯過的舊音會回來");
  recordRecall(p, "ㄈ", "model", "2026-12-01");
  assert.ok(focusWeight(p, "ㄈ", day) >= 3, "週末需要示範的音也會多練");

  const fresh = weekAfterLesson();
  const counts = {};
  for (let i = 0; i < 200; i++) {
    const q = makeQuestion(fresh, { kind: "listen", day, random: () => (i + 0.5) / 200 });
    counts[q.target] = (counts[q.target] ?? 0) + 1;
  }
  const newOnes = ["ㄋ", "ㄌ", "ㄍ", "ㄎ"].reduce((sum, s) => sum + (counts[s] ?? 0), 0);
  assert.ok(newOnes > 150, "新學的四個音佔大多數：" + JSON.stringify(counts));
  assert.ok((counts["ㄈ"] ?? 0) > 0, "已熟練的音偶爾還會出現");
});

test("a sound already answered right today steps back", () => {
  const p = weekAfterLesson();
  const before = focusWeight(p, "ㄋ", day);
  recordPractice(p, { kind: "listen", target: "ㄋ", outcome: "first", day });
  assert.ok(focusWeight(p, "ㄋ", day) < before);
});

test("the parent page lists what the games will focus on", () => {
  const p = weekAfterLesson();
  assert.deepEqual(practiceFocus(p, day), ["ㄋ", "ㄌ", "ㄍ", "ㄎ"]);
  const quiet = createProgress();
  for (const symbol of ["ㄈ", "ㄊ"]) {
    recordRecall(quiet, symbol, "independent", "2026-11-23");
    recordRecall(quiet, symbol, "independent", "2026-11-30");
    recordPractice(quiet, { kind: "listen", target: symbol, outcome: "first", day: "2026-12-01" });
  }
  assert.deepEqual(practiceFocus(quiet, day), []);
});

test("the day after learning new sounds suggests review only", () => {
  const p = weekAfterLesson(); // 2026-11-30 學了 ㄋㄌㄍㄎ
  const allRight = [{ symbol: "ㄋ", outcome: "independent" }];
  assert.equal(recommendNewCount(p, allRight, "2026-11-30"), 0, "同一天再練一次");
  assert.equal(recommendNewCount(p, allRight, "2026-12-01"), 0, "隔天");
  assert.equal(recommendNewCount(p, allRight, "2026-12-06"), 4, "下個週末照常");
  const struggled = [{ symbol: "ㄋ", outcome: "hint" }, { symbol: "ㄌ", outcome: "model" }];
  assert.equal(recommendNewCount(p, struggled, "2026-12-06"), 2);
  const first = createProgress();
  assert.equal(recommendNewCount(first, [], "2026-11-30"), 4, "第一次練習照原本規則");
  first.lastSession = { date: "2026-11-29", reviews: [], learned: [] };
  assert.equal(recommendNewCount(first, [], "2026-11-30"), 4, "前一天只複習不算學過新音");
});

test("stickers collect across weekends instead of a weekday calendar", () => {
  const p = weekAfterLesson();
  for (const [date, n] of [["2026-11-30", 3], ["2026-12-06", 2], ["2026-12-07", 4]]) {
    for (let i = 0; i < n; i++) recordPractice(p, { kind: "listen", target: "ㄋ", outcome: "first", day: date });
  }
  assert.deepEqual(stickerDays(p), ["2026-11-30", "2026-12-07"]);
  assert.deepEqual(stickerDays(createProgress()), []);
});
