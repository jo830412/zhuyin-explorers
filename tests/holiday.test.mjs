import assert from "node:assert/strict";
import { test } from "node:test";
import { makeQuestion } from "../dist/practice.js";
import { createProgress, markLearned, soundsLearnedThisWeek } from "../dist/learning.js";
import { createMathProgress, pickStoryFact } from "../dist/math.js";
import { makeHoliday, currentHolidayIndex, holidayResumeSubject, holidayQuestionPlan, holidayQuestionTarget, finishHolidayQuestion, holidayScore, retryHoliday, readHoliday, updateHolidayMathDifficulty, holidayMathTopicLevels, updateHolidayMathTopics, queueMathPractice, pendingMathPractice, finishMathPractice, mathQuestionExclusions } from "../dist/holiday.js";

const restore = saved => readHoliday({ getItem: () => JSON.stringify(saved) });
const mathRun = () => makeHoliday(createProgress(), "math");
const finish = (run, answers) => answers.reduce((result, answer) =>
  finishHolidayQuestion(result, currentHolidayIndex(result), result.partial.length, answer, String(result.partial.length)), run);
const finishWholeStages = (run, answers) => answers.reduce((result, answer) =>
  finish(result, Array(result.counts[currentHolidayIndex(result)]).fill(answer)), run);

test("strawberry addition, subtraction and shop each adapt to their own first-attempt results", () => {
  const topics = { add: 0, sub: 2, shop: 1 };
  const run = makeHoliday(createProgress(), "math", { mathLevel: 1, mathTopics: topics });
  const completed = finishWholeStages(run, ["first", "first", "first", "hint", "first"]);
  const once = updateHolidayMathTopics(undefined, completed);
  assert.deepEqual(once, { add: { level: 0, recent: [3] }, sub: { level: 2, recent: [0] }, shop: { level: 1, recent: [3] } });
  const twice = updateHolidayMathTopics(once, completed);
  assert.deepEqual(twice, { add: { level: 1, recent: [] }, sub: { level: 1, recent: [] }, shop: { level: 2, recent: [] } });
  assert.deepEqual(restore({ mathTopics: twice, runs: { math: completed } }).mathTopics, twice);
  assert.equal(updateHolidayMathTopics(twice, { ...completed, attempt: 2 }), twice);
});

test("older math runs seed topic levels from the last uninterrupted first attempt", () => {
  const latest = finishWholeStages(mathRun(), ["first", "first", "first", "hint", "first"]);
  assert.deepEqual(holidayMathTopicLevels(undefined, latest), { add: 2, sub: 0, shop: 2 });
  assert.deepEqual(holidayMathTopicLevels(undefined, { ...latest, attempt: 2 }), { add: 0, sub: 0, shop: 0 });
  assert.equal(restore({ mathTopics: { add: { level: 0, recent: [] } } }).mathTopics, undefined);
});

test("one related practice per stage survives reload without changing the scored questions", () => {
  const run = finish(mathRun(), ["hint"]);
  const queued = queueMathPractice(run, 0, { key: "count:3", level: 0 });
  const saved = restore({ runs: { math: queued } }).runs.math;
  assert.deepEqual(pendingMathPractice(saved), { index: 0, key: "count:3", level: 0 });
  const resumed = finishMathPractice(saved, 0);
  assert.equal(pendingMathPractice(resumed), undefined);
  const resumedAfterReload = restore({ runs: { math: resumed } }).runs.math;
  assert.deepEqual(mathQuestionExclusions(resumedAfterReload, 0), ["0", "count:3"]);
  assert.equal(queueMathPractice(resumed, 0, { key: "count:7", level: 0 }), resumed);
  assert.deepEqual(holidayScore(resumed), holidayScore(run));
  assert.equal(currentHolidayIndex(resumed), currentHolidayIndex(run));
  const final = queueMathPractice(finishWholeStages(mathRun(), Array(5).fill("first")), 4, { key: "蘋果" });
  assert.equal(holidayResumeSubject({ runs: { math: final }, latest: {} }, "2026-12-27"), "math");
});

function finishMathWithCoreResults(level, answers) {
  const run = makeHoliday(createProgress(), "math", { mathLevel: level });
  const firstStage = finish(run, answers.slice(0, 3));
  const secondStage = finish(firstStage, [...answers.slice(3), "skipped"]);
  return finishWholeStages(secondStage, ["first", "first", "first"]);
}

test("holiday math moves up after two strong first attempts at the same level", () => {
  const strong = finishMathWithCoreResults(2, ["first", "first", "first", "first", "hint"]);
  const developing = finishMathWithCoreResults(2, ["first", "first", "first", "hint", "shown"]);
  const once = updateHolidayMathDifficulty(undefined, strong);
  assert.deepEqual(once, { level: 2, recent: [4] }, "the review question does not affect mastery");
  const mixed = updateHolidayMathDifficulty(once, developing);
  assert.deepEqual(updateHolidayMathDifficulty(mixed, strong), { level: 2, recent: [3, 4] });
  const next = updateHolidayMathDifficulty(once, strong);
  assert.deepEqual(next, { level: 3, recent: [] });
  assert.deepEqual(restore({ mathDifficulty: next, runs: { math: strong } }).mathDifficulty, next);
  assert.equal(restore({ runs: { math: strong } }).runs.math.mathLevel, 2);
});

test("holiday math lowers the next round after two tough first attempts and ignores retry results", () => {
  const hard = finishMathWithCoreResults(3, ["first", "hint", "shown", "first", "skipped"]);
  const once = updateHolidayMathDifficulty(undefined, hard);
  const retried = finishWholeStages(retryHoliday(hard), ["first", "first"]);
  assert.equal(updateHolidayMathDifficulty(once, retried), once);
  assert.deepEqual(updateHolidayMathDifficulty(once, hard), { level: 2, recent: [] });
  assert.equal(updateHolidayMathDifficulty(once, mathRun()), once);
  assert.equal(updateHolidayMathDifficulty(once, finishWholeStages(mathRun(), ["first", "first", "first", "first", "first"])), once);
  assert.equal(updateHolidayMathDifficulty({ level: 0, recent: [2] }, finishMathWithCoreResults(0, Array(5).fill("hint"))).level, 0);
  assert.equal(updateHolidayMathDifficulty({ level: 6, recent: [4] }, finishMathWithCoreResults(6, Array(5).fill("first"))).level, 6);
  assert.equal(restore({ mathDifficulty: { level: 7, recent: [] } }).mathDifficulty, undefined);
});

test("this week's cards use Monday through today, including older session-only records", () => {
  const progress = createProgress();
  markLearned(progress, "ㄋ", "2026-12-20");
  markLearned(progress, "ㄌ", "2026-12-21");
  markLearned(progress, "ㄍ", "2026-12-24");
  markLearned(progress, "ㄎ", "2026-12-25");
  progress.entries.ㄅ = {};
  progress.sessions.push({ date: "2026-12-23", learned: ["ㄅ"] });
  assert.deepEqual(soundsLearnedThisWeek(progress, "2026-12-24"), ["ㄌ", "ㄍ", "ㄅ"]);
  assert.deepEqual(soundsLearnedThisWeek(progress, "2026-12-28"), []);
});

test("holiday listening includes the new cards and keeps a question for an older sound", () => {
  const progress = createProgress();
  const newSounds = ["ㄋ", "ㄌ", "ㄍ", "ㄎ"];
  for (const symbol of newSounds) markLearned(progress, symbol, "2026-12-24");
  let run = makeHoliday(progress, "zhuyin", { newSounds });
  assert.equal(run.counts[0], 5);

  const issued = [];
  for (const position of holidayQuestionPlan(run, 0)) {
    const question = makeQuestion(progress, { kind: "bubble", day: "2026-12-24",
      preferredTarget: holidayQuestionTarget(run, 0, position), excludeTargets: run.seen, random: () => 0.99 });
    issued.push(question.target);
    const outcome = position === 1 ? "hint" : "first";
    run = finishHolidayQuestion(run, 0, position, outcome, question.target);
    run = restore({ runs: { zhuyin: run } }).runs.zhuyin;
  }
  assert.deepEqual(issued.slice(0, 4), newSounds);
  assert.ok(["ㄈ", "ㄊ"].includes(issued[4]));
  const retry = retryHoliday(finishWholeStages(run, ["shown", "first", "first"]));
  assert.equal(holidayQuestionTarget(retry, 0, 1), "ㄌ");
  assert.equal(holidayQuestionTarget(retry, 0, 4), issued[4]);
});

test("holiday routes have 10 Zhuyin and 15 math tasks without editing existing progress", () => {
  const progress = createProgress();
  for (const symbol of ["ㄋ", "ㄌ", "ㄍ", "ㄎ"]) markLearned(progress, symbol, "2026-12-01");
  const snapshot = JSON.stringify(progress);
  assert.deepEqual(makeHoliday(progress).stages, ["bubble", "picture", "trace", "hunt"]);
  assert.deepEqual(makeHoliday(progress).counts, [4, 4, 1, 1]);
  assert.deepEqual(mathRun().stages, ["count", "count", "story", "story", "shop"]);
  assert.deepEqual(mathRun().counts, [3, 3, 3, 3, 3]);
  assert.equal(JSON.stringify(progress), snapshot);
});

test("missing game materials don't make an early learner choose or get stuck", () => {
  const progress = createProgress();
  progress.entries = { ㄈ: {} };
  assert.ok(!makeHoliday(progress).stages.includes("bubble"));
  assert.ok(makeHoliday(progress).stages.includes("trace"));
  assert.deepEqual(makeHoliday({ ...progress, entries: {} }).stages, []);
});

test("80 is inclusive, and a stage is an average of its questions", () => {
  const partial = finish(mathRun(), ["first", "hint", "skipped"]);
  assert.equal(holidayScore(partial).scores[0], 50);
  const done = finishWholeStages(mathRun(), ["first", "first", "first", "first", "skipped"]);
  assert.deepEqual(holidayScore(done), { scores: [100, 100, 100, 100, 0], display: 80, passed: true });
  assert.equal(retryHoliday(done), done);
});

test("retry queues only low scores, with the better attempt retained per stage", () => {
  const low = finishWholeStages(mathRun(), ["first", "hint", "first", "shown", "first"]);
  const retry = retryHoliday(low);
  assert.deepEqual(retry.pending, [1, 3]);
  assert.equal(retry.attempt, 2);
  const worse = finishWholeStages(retry, ["skipped"]);
  assert.deepEqual(worse.results[1], ["hint", "hint", "hint"]);
  assert.equal(finishHolidayQuestion(worse, 1, 0, "first"), worse);
  const done = finishWholeStages(worse, ["first"]);
  assert.deepEqual(holidayScore(done), { scores: [100, 50, 100, 100, 100], display: 90, passed: true });
});

test("resuming mid-stage retains only completed questions and their issued question keys", () => {
  const zhuyin = makeHoliday(createProgress());
  const mathDone = finishWholeStages(mathRun(), ["first", "hint", "first", "shown", "first"]);
  const latest = { run: mathDone, date: "2026-12-14" };
  const math = finish(retryHoliday(mathDone), ["first"]);
  const saved = { runs: { math, zhuyin }, latest: { math: latest } };
  const restored = restore(saved);
  assert.deepEqual(restored, saved);
  assert.equal(currentHolidayIndex(restored.runs.zhuyin), 0);
  assert.equal(currentHolidayIndex(restored.runs.math), 1);
  assert.deepEqual(restored.runs.math.seen, ["0"]);
  assert.equal(finishHolidayQuestion(restored.runs.math, 1, 0, "first"), restored.runs.math);
  assert.deepEqual(finish(restored.runs.math, ["first", "first"]).results[1], ["first", "first", "first"]);
});

test("one-question rounds already underway are restored with their original scoring", () => {
  const previous = { stages: mathRun().stages, results: ["hint", null, null, null, null], pending: [1, 2, 3, 4], attempt: 1 };
  const math = restore({ runs: { math: previous } }).runs.math;
  assert.deepEqual(math.counts, [1, 1, 1, 1, 1]);
  assert.deepEqual(math.results[0], ["hint"]);
  assert.equal(holidayScore(finishWholeStages(math, ["first", "first", "first", "first"])).display, 90);
});

test("invalid subject runs are ignored without blocking other subjects or app startup", () => {
  const math = mathRun();
  const broken = { runs: { zhuyin: { stages: ["trace"], results: [null], pending: [3], attempt: 2 }, math } };
  assert.deepEqual(restore(broken), { runs: { math }, latest: {} });
  assert.deepEqual(restore({ runs: { math: { ...math, partial: ["first"], seen: [] } } }), { runs: {}, latest: {} });
  assert.deepEqual(readHoliday({ getItem: () => { throw new Error("blocked"); } }), { runs: {}, latest: {} });
});

test("story stages can select three distinct facts of the requested type", () => {
  for (const type of ["add", "sub"]) {
    const exclude = [];
    for (let i = 0; i < 3; i += 1) {
      const fact = pickStoryFact(createMathProgress(), type, { exclude, random: () => 0 });
      assert.equal(fact.type, type);
      assert.equal(fact.story, true);
      assert.ok(!exclude.includes(fact.key));
      exclude.push(fact.key);
    }
  }
});


test("listening and picture tasks cover four learned sounds before repeating when materials allow", () => {
  const progress = createProgress();
  for (const symbol of ["ㄋ", "ㄌ", "ㄍ", "ㄎ"]) markLearned(progress, symbol, "2026-12-01");
  for (const kind of ["bubble", "picture"]) {
    const excludeTargets = [];
    for (let i = 0; i < 4; i += 1) {
      const question = makeQuestion(progress, { kind, day: "2026-12-14", excludeTargets, random: () => 0 });
      assert.ok(!excludeTargets.includes(question.target));
      excludeTargets.push(question.target);
    }
    assert.ok(makeQuestion(progress, { kind, day: "2026-12-14", excludeTargets, previousTarget: excludeTargets.at(-1), random: () => 0 }));
  }
});

test("optional tracing and treasure play cannot lower the child's score", () => {
  const progress = createProgress();
  for (const symbol of ["ㄋ", "ㄌ", "ㄍ", "ㄎ"]) markLearned(progress, symbol, "2026-12-01");
  const done = finishWholeStages(makeHoliday(progress), ["first", "first", "skipped", "hint"]);
  assert.deepEqual(holidayScore(done), { scores: [100, 100, null, null], display: 100, passed: true });
  const onlyTrace = { ...createProgress(), entries: { ㄈ: {} } };
  const samplerRun = makeHoliday(onlyTrace);
  const sampler = finishWholeStages(samplerRun, samplerRun.stages.map(() => "skipped"));
  assert.deepEqual(holidayScore(sampler), { scores: samplerRun.stages.map(() => null), display: null, passed: true });
});

test("targeted retries preserve correct answers and the original target keys", () => {
  const progress = createProgress();
  for (const symbol of ["ㄋ", "ㄌ", "ㄍ", "ㄎ"]) markLearned(progress, symbol, "2026-12-01");
  const keys = ["ㄋ", "ㄍ", "ㄎ", "ㄌ"];
  const before = ["first", "skipped", "hint", "skipped"].reduce((r, outcome, i) =>
    finishHolidayQuestion(r, 0, i, outcome, keys[i]), makeHoliday(progress));
  const scored = finishWholeStages(before, ["first", "skipped", "skipped"]);
  const retry = retryHoliday(scored);
  assert.deepEqual(retry.pending, [0]);
  assert.deepEqual(holidayQuestionPlan(retry, 0), [1, 2, 3]);
  assert.deepEqual(retry.keys[0], keys);
  const partial = finishHolidayQuestion(retry, 0, 0, "first", "ㄍ");
  assert.deepEqual(restore({ runs: { zhuyin: partial } }).runs.zhuyin, partial);
  const done = finish(partial, ["skipped", "first"]);
  assert.deepEqual(done.results[0], ["first", "first", "hint", "first"]);
  assert.equal(holidayScore(done).display, 93.8);
});

test("retake can choose the same learned sound instead of a random sound", () => {
  const progress = createProgress();
  for (const symbol of ["ㄋ", "ㄌ", "ㄍ", "ㄎ"]) markLearned(progress, symbol, "2026-12-01");
  for (const kind of ["bubble", "picture"]) {
    const question = makeQuestion(progress, { kind, preferredTarget: "ㄎ", day: "2026-12-14", random: () => 0 });
    assert.equal(question.target, "ㄎ");
  }
});

test("resume follows the last unfinished route or continues from today's Zhuyin to math", () => {
  const date = "2026-12-14";
  const progress = createProgress();
  const zhuyin = makeHoliday(progress);
  const math = mathRun();
  const doneZhuyin = finishWholeStages(zhuyin, Array(zhuyin.stages.length).fill("first"));
  const doneMath = finishWholeStages(math, Array(math.stages.length).fill("first"));
  assert.equal(holidayResumeSubject({ runs: {}, latest: {} }, date), "zhuyin");
  const resumed = restore({ runs: { zhuyin, math }, latest: {}, lastSubject: "math" });
  assert.equal(holidayResumeSubject(resumed, date), "math");
  assert.equal(holidayResumeSubject({ runs: { zhuyin: doneZhuyin }, latest: { zhuyin: { date, run: doneZhuyin } } }, date), "math");
  assert.equal(holidayResumeSubject({ runs: { zhuyin: doneZhuyin, math: doneMath },
    latest: { zhuyin: { date, run: doneZhuyin }, math: { date, run: doneMath } } }, date), "zhuyin");
});
