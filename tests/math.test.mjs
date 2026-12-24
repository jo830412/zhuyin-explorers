import assert from "node:assert/strict";
import { test } from "node:test";
import {
  mathLevels, createMathProgress, normalizeMath, levelFacts, equationText, mathQuestionSpeech, mathAnswerSpeech,
  frameCells, answerPad, pickFact, makeMathRound, startMathQuestion, answerMath, recordMath, levelMastery,
  finishMathRound, troubleFacts, mathRoundSize, useMathHint, mathHintVisible, factLabel, mathFromTransfer,
  countedKinds, makeStoryRound, toggleStoryBerry, storyPad, storySlots, mathCoaching, pickRelatedFact, storyPool,
  mathCountGuide, countMathCell,
} from "../dist/math.js";
import { createProgress, exportProgress, parseProgress } from "../dist/learning.js";

test("guided counting starts on a wrong answer and accepts each dot only once in tap order", () => {
  const fact = levelFacts(1).find(item => item.key === "3+2");
  const start = startMathQuestion(fact);
  assert.equal(mathCountGuide(start), null);
  assert.equal(countMathCell(start, 0), start);
  const missed = answerMath(start, 4);
  assert.deepEqual(mathCountGuide(missed), { targets: [0, 1, 2, 3, 4], counted: [], next: 0 });
  const once = countMathCell(missed, 3);
  assert.equal(countMathCell(once, 3), once);
  assert.equal(countMathCell(once, 8), once);
  const twice = countMathCell(once, 0);
  assert.deepEqual(mathCountGuide(twice), { targets: [0, 1, 2, 3, 4], counted: [3, 0], next: 1 });
  assert.equal(answerMath(twice, 5).outcome, "hint");
});

test("guided subtraction counts only remaining dots and preserves partial counting during another wrong answer", () => {
  const fact = levelFacts(3).find(item => item.key === "5-2");
  const missed = answerMath(startMathQuestion(fact), 5);
  assert.equal(countMathCell(missed, 3), missed);
  const oneDot = countMathCell(missed, 0);
  const wrongAgain = answerMath(oneDot, 2, { keepCounting: true });
  assert.equal(wrongAgain.outcome, null);
  assert.deepEqual(mathCountGuide(wrongAgain), { targets: [0, 1, 2], counted: [0], next: 1 });
  assert.equal(answerMath(oneDot, 2).outcome, "shown");
  const finished = countMathCell(countMathCell(wrongAgain, 1), 2);
  assert.equal(mathCountGuide(finished).next, undefined);
  assert.equal(answerMath(finished, 3).outcome, "hint");
  const zero = levelFacts(3).find(item => item.key === "3-3");
  assert.deepEqual(mathCountGuide(answerMath(startMathQuestion(zero), 1)), { targets: [], counted: [], next: undefined });
});

test("guided math practices the same kind of blank with different numbers", () => {
  const original = levelFacts(6).find(fact => fact.key === "9-?=5");
  const related = pickRelatedFact(createMathProgress(), original, { random: () => 0 });
  assert.match(mathCoaching(original), /拿走/);
  assert.equal(related.op, original.op);
  assert.equal(related.blank, original.blank);
  assert.notEqual(related.key, original.key);
  assert.ok(storyPool("add", 5).every(fact => fact.answer <= 5));
  assert.ok(storyPool("sub", 7).some(fact => fact.a === 7));
  assert.ok(storyPool("sub", 7).every(fact => fact.a <= 7));
});

test("a strawberry round puts some in, eats some, then puts some in again", () => {
  const math = createMathProgress();
  const facts = makeStoryRound(math, () => 0);
  assert.deepEqual(facts.map(fact => fact.type), ["add", "sub", "add"]);
  assert.equal(new Set(facts.map(fact => fact.key)).size, 3);
  for (const fact of facts) {
    assert.ok(fact.story);
    assert.ok(fact.a >= 1 && fact.b >= 1);
    assert.ok(fact.type === "add" ? fact.a + fact.b <= 10 : fact.b <= fact.a && fact.a <= 10);
    assert.match(mathQuestionSpeech(fact), fact.type === "add" ? /放進/ : /吃掉/);
    assert.match(mathAnswerSpeech(fact), new RegExp(`${fact.answer} 顆`));
  }
});

test("strawberry stories use a two-row pad that covers every answer", () => {
  assert.deepEqual(storyPad({ type: "sub" }), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.deepEqual(storyPad({ type: "add" }), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  const math = createMathProgress();
  for (let i = 0; i < 30; i++) {
    for (const fact of makeStoryRound(math)) assert.ok(storyPad(fact).includes(fact.answer));
  }
});

test("children must remove exactly the requested strawberries before answering", () => {
  const fact = { story: true, type: "sub", level: 3, key: "5-2", a: 5, b: 2, answer: 3 };
  const start = startMathQuestion(fact);
  assert.equal(answerMath(start, 3), start);
  let state = toggleStoryBerry(start, 0);
  assert.deepEqual(state.moved, [0]);
  assert.equal(toggleStoryBerry(state, 5), state);
  state = toggleStoryBerry(state, 3);
  assert.equal(toggleStoryBerry(state, 4), state);
  assert.deepEqual(toggleStoryBerry(state, 0).moved, [3]);
  state = answerMath(state, 3);
  assert.equal(state.outcome, "first");
  assert.equal(toggleStoryBerry(state, 0), state);
});

test("adding strawberries fills only the empty places after the ones already there", () => {
  const fact = { story: true, type: "add", level: 1, key: "3+2", a: 3, b: 2, answer: 5 };
  assert.equal(storySlots(fact), 5);
  const start = startMathQuestion(fact);
  assert.equal(toggleStoryBerry(start, 1), start, "原本的草莓不能動");
  assert.equal(toggleStoryBerry(start, 5), start);
  let state = toggleStoryBerry(toggleStoryBerry(start, 3), 4);
  assert.deepEqual(state.moved, [3, 4]);
  assert.deepEqual(toggleStoryBerry(state, 3).moved, [4], "放錯了可以拿回來");
  assert.equal(answerMath(state, 5).outcome, "first");
});

test("story rounds are saved without advancing the normal math levels", () => {
  const math = createMathProgress();
  const played = Array.from({ length: 3 }, () => ({ level: 3, outcome: "first" }));
  const result = finishMathRound(math, played, "2026-12-02", { story: true });
  assert.equal(result.leveledUp, false);
  assert.equal(math.unlocked, 0);
  const restored = mathFromTransfer(exportProgress(createProgress(), "2026-12-02", { math }));
  assert.deepEqual(restored.rounds[0], { date: "2026-12-02", level: 3, first: 3, total: 3, story: true });
});

const sequence = values => {
  let i = 0;
  return () => values[i++ % values.length];
};

test("every level only asks questions within 10", () => {
  mathLevels.forEach((level, index) => {
    const facts = levelFacts(index);
    assert.ok(facts.length >= 9, level.id + " 至少有 9 題");
    for (const fact of facts) {
      assert.ok(fact.answer >= 0 && fact.answer <= 10, fact.key);
      if (fact.type === "add") assert.ok(fact.a + fact.b <= 10, fact.key);
      if (fact.type === "sub") assert.ok(fact.b <= fact.a && fact.a <= 10, fact.key);
      assert.ok(answerPad(index).includes(fact.answer), "答案按鈕要有 " + fact.answer);
      assert.equal(new Set(facts.map(item => item.key)).size, facts.length, "題目不重複");
    }
  });
  assert.ok(levelFacts(1).every(fact => fact.answer <= 5), "5 以內的關卡不超過 5");
  assert.ok(levelFacts(2).every(fact => fact.answer >= 6), "10 以內的關卡要超過 5");
  assert.ok(!answerPad(0).includes(0), "數一數沒有 0");
});

test("the ten-frame shows the story of each question", () => {
  assert.deepEqual(frameCells({ type: "add", a: 3, b: 2 }).slice(0, 6), ["first", "first", "first", "second", "second", "empty"]);
  const take = frameCells({ type: "sub", a: 7, b: 3 });
  assert.equal(take.filter(cell => cell === "first").length, 4, "剩下 4 個");
  assert.equal(take.filter(cell => cell === "gone").length, 3, "拿走 3 個");
  assert.equal(frameCells({ type: "make10", a: 6 }).filter(cell => cell === "empty").length, 4);
});

test("questions and answers are read as full sentences", () => {
  const [add] = levelFacts(1);
  assert.equal(equationText({ type: "add", a: 3, b: 2 }), "3 + 2 = ?");
  assert.equal(equationText({ type: "sub", a: 7, b: 3 }, 4), "7 − 3 = 4");
  assert.equal(mathQuestionSpeech({ type: "sub", a: 7, b: 3 }), "有 7 個，拿走 3 個，還剩幾個？");
  assert.equal(mathQuestionSpeech({ type: "add", a: 3, b: 2, bare: true }), "3 加 2，等於多少？");
  assert.equal(mathAnswerSpeech({ type: "add", a: 3, b: 2, answer: 5 }), "3 加 2，等於 5。");
  assert.match(mathQuestionSpeech(add), /總共有幾個/);
});

test("a wrong answer gives a counting hint first, then shows the answer", () => {
  const fact = { type: "add", a: 3, b: 2, answer: 5, level: 1, key: "3+2" };
  let state = startMathQuestion(fact);
  state = answerMath(state, 4);
  assert.equal(state.outcome, null, "第一次答錯先給提示");
  assert.deepEqual(state.misses, [4]);
  assert.equal(answerMath(state, 4), state, "同一個錯的數字不會再算一次");
  assert.equal(answerMath(state, 5).outcome, "hint");
  assert.equal(answerMath(state, 6).outcome, "shown");
  assert.equal(answerMath(startMathQuestion(fact), 5).outcome, "first");
});

test("missed facts come back more often and just-solved facts rest", () => {
  const math = createMathProgress();
  recordMath(math, { level: 0, key: "count:7" }, "shown", "2026-12-05");
  for (let n = 1; n <= 10; n += 1) if (n !== 7) recordMath(math, { level: 0, key: "count:" + n }, "first", "2026-12-05");
  const picks = Array.from({ length: 200 }, (_, i) => pickFact(math, 0, { random: () => (i + 0.5) / 200 }).key);
  const sevens = picks.filter(key => key === "count:7").length;
  assert.ok(sevens > 200 / 10 * 3, `答錯的 7 要明顯多出現（${sevens} 次）`);
});

test("a round has five different questions and reviews one earlier level", () => {
  const math = createMathProgress();
  math.level = 3;
  math.unlocked = 3;
  const round = makeMathRound(math, { random: sequence([0.1, 0.5, 0.9, 0.3, 0.7, 0.2]) });
  assert.equal(round.length, mathRoundSize);
  assert.equal(new Set(round.map(fact => fact.key)).size, mathRoundSize);
  assert.ok(round[2].level < 3, "第 3 題是前面關卡的複習");
  assert.ok(round.filter(fact => fact.level === 3).length === 4);
  assert.ok(makeMathRound(createMathProgress()).every(fact => fact.level === 0), "第一關沒有複習題");

  recordMath(math, { level: 1, key: "2+2" }, "hint", "2026-12-05");
  const review = makeMathRound(math, { random: sequence([0.5]) });
  assert.equal(review[2].level, 1, "答錯過的關卡優先複習");
});

test("five of the last six right on the first try unlocks the next level", () => {
  const math = createMathProgress();
  const day = "2026-12-05";
  const results = ["first", "first", "hint", "first", "first"].map((outcome, i) => {
    recordMath(math, { level: 0, key: "count:" + (i + 1) }, outcome, day);
    return { outcome };
  });
  assert.equal(finishMathRound(math, results, day).leveledUp, false, "才 5 題還不升級");
  recordMath(math, { level: 0, key: "count:9" }, "first", day);
  assert.deepEqual(levelMastery(math, 0), { answered: 6, first: 5, mastered: true });
  assert.deepEqual(finishMathRound(math, [{ outcome: "first" }], day), { leveledUp: true, level: 1 });
  assert.equal(math.unlocked, 1);
  assert.equal(math.rounds.length, 2);

  math.level = 0; // 家長讓他回去玩簡單的，不會再跳關
  assert.equal(finishMathRound(math, [], day).leveledUp, false);
});

test("trouble facts list what is still missed and drop what was later solved", () => {
  const math = createMathProgress();
  const day = "2026-12-05";
  recordMath(math, { level: 3, key: "7-3" }, "shown", day);
  recordMath(math, { level: 3, key: "7-3" }, "hint", day);
  recordMath(math, { level: 3, key: "5-2" }, "hint", day);
  recordMath(math, { level: 3, key: "9-4" }, "hint", day);
  recordMath(math, { level: 3, key: "9-4" }, "first", day);
  assert.deepEqual(troubleFacts(math, 3), ["7-3", "5-2"]);
});

test("saved math progress is cleaned up when it is broken", () => {
  assert.deepEqual(normalizeMath(null), createMathProgress());
  assert.deepEqual(normalizeMath({ history: "x" }), createMathProgress());
  const fixed = normalizeMath({ level: 9, unlocked: 2, history: [], rounds: [] });
  assert.equal(fixed.unlocked, 2);
  assert.equal(fixed.level, 2, "目前關卡不能超過已解鎖的關卡");
});

test("asking to count the dots first means the answer counts as with a hint", () => {
  const fact = { type: "add", a: 1, b: 1, answer: 2, bare: true, level: 5, key: "1+1" };
  const state = useMathHint(startMathQuestion(fact));
  assert.equal(mathHintVisible(state), true);
  assert.equal(mathHintVisible(startMathQuestion(fact)), false);
  assert.equal(answerMath(state, 2).outcome, "hint");
});

test("math travels with the zhuyin records when moving devices", () => {
  const math = createMathProgress();
  math.unlocked = 2;
  math.level = 2;
  const text = exportProgress(createProgress(), "2026-12-05", { math });
  assert.ok(parseProgress(text).entries, "注音紀錄照樣讀得回來");
  assert.equal(mathFromTransfer(text).unlocked, 2);
  assert.equal(mathFromTransfer(exportProgress(createProgress())), null, "舊版紀錄沒有數學");
  assert.equal(mathFromTransfer("亂打"), null);
  assert.equal(factLabel("7-3"), "7 − 3");
  assert.equal(factLabel("count:6"), "數 6 個");
});

test("a round with every question of the level right the first time opens the next level at once", () => {
  const day = "2026-12-01";
  for (const level of [0, 1, 4]) {
    const math = createMathProgress();
    math.level = math.unlocked = level;
    const round = makeMathRound(math);
    const results = round.map(fact => {
      const outcome = fact.level === level ? "first" : "shown"; // 複習題答錯不影響這一關過關
      recordMath(math, fact, outcome, day);
      return { key: fact.key, level: fact.level, outcome };
    });
    assert.deepEqual(finishMathRound(math, results, day), { leveledUp: true, level: level + 1 }, `第 ${level + 1} 關一回合全對就過關`);
  }
  const math = createMathProgress();
  const round = makeMathRound(math);
  const results = round.map((fact, i) => {
    const outcome = i === 2 ? "hint" : "first";
    recordMath(math, fact, outcome, day);
    return { key: fact.key, level: fact.level, outcome };
  });
  assert.equal(finishMathRound(math, results, day).leveledUp, false, "有一題要提示，還不算全對");
});

test("the fill-in level hides one number of a sum or difference within 10", () => {
  const level = mathLevels.findIndex(item => item.id === "missing");
  assert.equal(level, mathLevels.length - 1, "填空算式接在最後");
  assert.equal(level, mathLevels.findIndex(item => item.id === "equation") + 1);
  const facts = levelFacts(level);
  assert.equal(facts.length, 180);
  const forms = new Set(facts.map(fact => fact.op + ":" + fact.blank));
  assert.deepEqual(forms, new Set(["add:first", "add:second", "sub:first", "sub:second"]));
  for (const fact of facts) {
    assert.ok(fact.bare, "只看算式，答錯或按提示才畫點點");
    assert.ok(fact.a >= 1 && fact.b >= 1 && fact.a <= 10, fact.key);
    assert.ok(fact.result >= 1 && fact.result <= 10, fact.key);
    assert.equal(fact.op === "add" ? fact.a + fact.b : fact.a - fact.b, fact.result, fact.key);
    assert.equal(fact.answer, fact.blank === "first" ? fact.a : fact.b, fact.key);
  }
  const find = key => facts.find(fact => fact.key === key);
  assert.equal(equationText(find("3+?=7")), "3 + ? = 7");
  assert.equal(equationText(find("?+4=7")), "? + 4 = 7");
  assert.equal(equationText(find("9-?=5"), 4), "9 − 4 = 5");
  assert.equal(equationText(find("?-2=5"), 7), "7 − 2 = 5");
  assert.equal(mathQuestionSpeech(find("3+?=7")), "3 加多少，等於 7？");
  assert.equal(mathQuestionSpeech(find("?-2=5")), "多少減 2，等於 5？");
  assert.equal(mathAnswerSpeech(find("?-2=5")), "7 減 2，等於 5。");
  assert.equal(factLabel("?+4=7"), "? + 4 = 7");
  assert.equal(factLabel("9-?=5"), "9 − ? = 5");
  assert.equal(answerMath(startMathQuestion(find("9-?=5")), 4).outcome, "first");
});

test("on every level the counting hint counts exactly the answer", () => {
  mathLevels.forEach((_, level) => {
    for (const fact of levelFacts(level)) {
      const kinds = countedKinds(fact);
      const counted = frameCells(fact).filter(cell => kinds.includes(cell)).length;
      assert.equal(counted, fact.answer, `${fact.key} 數出來是 ${counted}`);
    }
  });
});

test("the equation level now opens the fill-in level", () => {
  const math = createMathProgress();
  const level = mathLevels.findIndex(item => item.id === "equation");
  math.level = math.unlocked = level;
  const round = makeMathRound(math);
  const results = round.map(fact => {
    recordMath(math, fact, "first", "2026-12-01");
    return { key: fact.key, level: fact.level, outcome: "first" };
  });
  assert.deepEqual(finishMathRound(math, results, "2026-12-01"), { leveledUp: true, level: level + 1 });
  const last = createMathProgress();
  last.level = last.unlocked = mathLevels.length - 1;
  assert.equal(finishMathRound(last, results, "2026-12-01").leveledUp, false, "最後一關沒有下一關");
});

test("shop rounds are saved without advancing the normal math levels", () => {
  const math = createMathProgress();
  const result = finishMathRound(math, [{ outcome: "first" }, { outcome: "hint" }, { outcome: "first" }], "2026-12-02", { shop: true });
  assert.equal(result.leveledUp, false);
  assert.equal(math.unlocked, 0);
  const restored = mathFromTransfer(exportProgress(createProgress(), "2026-12-02", { math }));
  assert.equal(restored.rounds[0].shop, true);
  assert.equal(restored.rounds[0].first, 2);
});
