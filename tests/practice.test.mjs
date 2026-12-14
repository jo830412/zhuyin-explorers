import assert from "node:assert/strict";
import { test } from "node:test";
import { existsSync, readFileSync } from "node:fs";
import { cardBySymbol, createProgress, markLearned, recordGame, recordPractice, skillLevel, newCards } from "../dist/learning.js";
import {
  makeQuestion, practiceAvailability, startQuestion, answerQuestion, finishQuestion, weekendQuestion,
} from "../dist/practice.js";
import { pictureItems, contrastPairs, practiceAssets } from "../dist/practice-content.js";

const day = "2026-11-30";
const dist = new URL("../dist/", import.meta.url);
const randoms = [() => 0, () => 0.5, () => 0.999];

function learn(progress, symbols) {
  for (const symbol of symbols) markLearned(progress, symbol, day);
  return progress;
}

test("contrast questions need both sounds and accept a second try as a hint", () => {
  const p = createProgress();
  assert.equal(makeQuestion(p, { kind: "contrast", day, random: () => 0 }), null);
  for (const symbol of ["ㄋ", "ㄌ"]) markLearned(p, symbol, day);
  const q = makeQuestion(p, { kind: "contrast", day, random: () => 0 });
  assert.deepEqual(new Set(q.choices), new Set(["ㄋ", "ㄌ"]));
  assert.ok(q.choices.includes(q.target));
  const wrong = q.choices.find(symbol => symbol !== q.target);
  const state = answerQuestion(startQuestion(q), wrong);
  assert.equal(state.outcome, null);
  assert.equal(answerQuestion(state, q.target).outcome, "hint");
});

test("a contrast pair with only one learned side is not offered", () => {
  const p = learn(createProgress(), ["ㄋ"]);
  assert.equal(makeQuestion(p, { kind: "contrast", day, random: () => 0 }), null);
  const availability = practiceAvailability(p, "contrast");
  assert.equal(availability.ready, false);
  assert.deepEqual(availability.needs, ["ㄌ"]);
  assert.deepEqual(availability.pair, ["ㄋ", "ㄌ"]);
});

test("with two valid targets the next question avoids the previous target", () => {
  const p = learn(createProgress(), ["ㄋ", "ㄌ"]);
  for (const kind of ["listen", "picture", "contrast"]) {
    for (const random of randoms) {
      const first = makeQuestion(p, { kind, day, random });
      const next = makeQuestion(p, { kind, day, previousTarget: first.target, random });
      assert.notEqual(next.target, first.target, kind);
    }
  }
});

test("with a single valid target the same question may repeat", () => {
  const p = createProgress();
  p.entries = { ㄈ: {}, ㄦ: {} }; // 只有 ㄈ 有圖（ㄦ 還沒有看圖題）
  const first = makeQuestion(p, { kind: "picture", day, random: () => 0 });
  assert.equal(first.target, "ㄈ");
  const next = makeQuestion(p, { kind: "picture", day, previousTarget: "ㄈ", random: () => 0.7 });
  assert.equal(next.target, "ㄈ");
});

test("a missed contrast pair comes back first on the next round", () => {
  const p = learn(createProgress(), ["ㄋ", "ㄌ", "ㄍ", "ㄎ"]);
  for (const random of randoms) {
    const q = makeQuestion(p, { kind: "contrast", day, retry: ["ㄎ", "ㄍ"], previousTarget: "ㄍ", random });
    assert.equal(q.target, "ㄎ");
    assert.deepEqual(new Set(q.choices), new Set(["ㄍ", "ㄎ"]));
  }
});

test("every question uses only learned symbols, without duplicate choices", () => {
  const p = learn(createProgress(), ["ㄋ", "ㄌ", "ㄍ"]);
  const learned = Object.keys(p.entries);
  for (const kind of ["listen", "picture", "contrast"]) {
    for (const random of randoms) {
      const q = makeQuestion(p, { kind, day, random });
      assert.equal(q.kind, kind);
      assert.ok(learned.includes(q.target), kind);
      assert.ok(q.choices.every(symbol => learned.includes(symbol)), kind);
      assert.equal(new Set(q.choices).size, q.choices.length, kind);
      assert.ok(q.choices.length >= 2 && q.choices.length <= 3, kind);
      assert.ok(q.choices.includes(q.target), kind);
      assert.equal(typeof q.prompt.label, "string");
    }
  }
});

test("listen questions keep the existing two-card start", () => {
  const q = makeQuestion(createProgress(), { kind: "listen", day, random: () => 0 });
  assert.deepEqual(new Set(q.choices), new Set(["ㄈ", "ㄊ"]));
  assert.equal(q.prompt.audio, cardBySymbol[q.target].audio);
});

test("picture questions name the word without revealing the answer symbol", () => {
  const p = learn(createProgress(), ["ㄋ", "ㄌ", "ㄍ", "ㄎ"]);
  const seen = new Set();
  for (let i = 0; i < 6; i++) {
    const q = makeQuestion(p, { kind: "picture", day, random: () => i / 6 });
    seen.add(q.target);
    const item = pictureItems.find(entry => entry.symbol === q.target);
    assert.equal(q.prompt.label, item.word + "的" + item.focus);
    assert.equal(q.prompt.image, item.image);
    assert.equal(q.prompt.audio, undefined, "沒有核對過的整詞錄音前，不拿單音錄音當題目");
    for (const text of [q.prompt.label, q.prompt.ask, q.prompt.imageAlt, q.prompt.cue]) {
      assert.ok(text && !text.includes(q.target), text);
    }
  }
  assert.equal(seen.size, 6);
  const dragon = makeQuestion(learn(createProgress(), ["ㄌ"]), { kind: "picture", day, previousTarget: "ㄈ", random: () => 0.99 });
  assert.equal(dragon.target, "ㄌ");
  assert.equal(dragon.prompt.label, "恐龍的龍");
});

test("picture content matches the cards and ships with the offline cache", () => {
  const sw = readFileSync(new URL("sw.js", dist), "utf8");
  assert.deepEqual(pictureItems.map(item => item.symbol), ["ㄈ", "ㄊ", "ㄋ", "ㄌ", "ㄍ", "ㄎ", "ㄅ", "ㄆ", "ㄇ", "ㄉ", "ㄏ", "ㄐ", "ㄑ", "ㄒ", "ㄓ", "ㄔ", "ㄕ", "ㄖ"]);
  for (const item of pictureItems) {
    assert.ok(cardBySymbol[item.symbol]);
    assert.ok(item.word.includes(item.focus));
    assert.ok(item.alt.length > 0);
  }
  for (const pair of contrastPairs) assert.ok(pair.every(symbol => cardBySymbol[symbol]));
  for (const file of [...practiceAssets, "practice.js", "practice-content.js"]) {
    assert.ok(existsSync(new URL(file, dist)), file);
    assert.ok(sw.includes(`"${file}"`), "sw.js 預載 " + file);
  }
});

test("answers only change an unfinished question with a real, untried choice", () => {
  const p = learn(createProgress(), ["ㄋ", "ㄌ"]);
  const q = makeQuestion(p, { kind: "contrast", day, random: () => 0 });
  const wrong = q.choices.find(symbol => symbol !== q.target);
  const start = startQuestion(q);
  assert.deepEqual(start, { question: q, misses: [], outcome: null });
  assert.equal(answerQuestion(start, "ㄅ"), start);
  const missed = answerQuestion(start, wrong);
  assert.deepEqual(missed.misses, [wrong]);
  assert.equal(answerQuestion(missed, wrong), missed);
  const solved = answerQuestion(start, q.target);
  assert.equal(solved.outcome, "first");
  assert.equal(answerQuestion(solved, q.target), solved);
  assert.equal(answerQuestion(solved, wrong), solved);
  assert.equal(finishQuestion(solved, "skipped"), solved);
});

test("finishing a question only accepts shown or skipped", () => {
  const q = makeQuestion(createProgress(), { kind: "picture", day, random: () => 0 });
  const start = startQuestion(q);
  assert.equal(finishQuestion(start, "first"), start);
  assert.equal(finishQuestion(start, "hint"), start);
  assert.equal(finishQuestion(start, "shown").outcome, "shown");
  const skipped = finishQuestion(start, "skipped");
  assert.equal(skipped.outcome, "skipped");
  assert.equal(finishQuestion(skipped, "shown"), skipped);
  assert.equal(answerQuestion(skipped, q.target), skipped);
});

test("choice games never count as reading aloud on their own", () => {
  const p = learn(createProgress(), ["ㄋ", "ㄌ"]);
  for (let i = 0; i < 3; i++) recordGame(p, "ㄋ", "first", day);
  assert.equal(p.entries["ㄋ"].game.count, 3);
  assert.equal(skillLevel(p.entries["ㄋ"]), "已練習");
});

test("availability explains what to learn before a mode opens", () => {
  const fresh = createProgress();
  assert.equal(practiceAvailability(fresh, "listen").ready, true);
  assert.equal(practiceAvailability(fresh, "picture").ready, true);
  assert.deepEqual(practiceAvailability(fresh, "contrast"), { ready: false, needs: ["ㄋ", "ㄌ"], pair: ["ㄋ", "ㄌ"] });
  assert.equal(makeQuestion(fresh, { kind: "unknown", day }), null);
});

test("the next batch ㄅㄆㄇㄉ has tips, pictures with their own reading, and contrast pairs", () => {
  const p = learn(createProgress(), ["ㄋ", "ㄌ", "ㄍ", "ㄎ"]);
  const nextBatch = newCards(p, 4);
  assert.deepEqual(nextBatch, ["ㄅ", "ㄆ", "ㄇ", "ㄉ"]);
  for (const symbol of ["ㄈ", "ㄊ", "ㄋ", "ㄌ", "ㄍ", "ㄎ", ...nextBatch]) {
    assert.ok(cardBySymbol[symbol].tip, symbol + " 有發音提示");
    const item = pictureItems.find(entry => entry.symbol === symbol);
    assert.ok(item, symbol + " 有看圖題");
    assert.ok(item.reading.startsWith(symbol), `${item.focus} 的讀音 ${item.reading} 以 ${symbol} 開頭`);
  }
  learn(p, nextBatch);
  const seen = new Set();
  for (let i = 0; i < 40; i++) {
    const q = makeQuestion(p, { kind: "contrast", day, random: () => (i + 0.5) / 40 });
    seen.add([...q.choices].sort().join(""));
  }
  assert.deepEqual(seen, new Set(["ㄋㄌ", "ㄍㄎ", "ㄅㄆ", "ㄉㄊ"].map(pair => [...pair].sort().join(""))));
  const zebra = makeQuestion(learn(createProgress(), ["ㄅ"]), { kind: "picture", day, previousTarget: "ㄈ", random: () => 0.99 });
  assert.equal(zebra.prompt.label, "斑馬的斑");
  assert.equal(zebra.prompt.reading, "ㄅㄢ", "不是卡片例詞「爸」的讀音");
});

test("contrast suggests the pair that the teaching order completes first", () => {
  const onlyB = learn(createProgress(), ["ㄅ"]);
  assert.equal(makeQuestion(onlyB, { kind: "contrast", day, random: () => 0 }), null);
  assert.deepEqual(practiceAvailability(createProgress(), "contrast").pair, ["ㄋ", "ㄌ"], "雖然 ㄊ 已會，ㄋㄌ 會先學到");
  const p = learn(createProgress(), ["ㄋ", "ㄍ"]);
  assert.deepEqual(practiceAvailability(p, "contrast"), { ready: false, needs: ["ㄌ"], pair: ["ㄋ", "ㄌ"] });
});

test("the batch ㄏㄐㄑㄒ has tips, pictures, readings and the pairs it needs", () => {
  const p = learn(createProgress(), ["ㄋ", "ㄌ", "ㄍ", "ㄎ", "ㄅ", "ㄆ", "ㄇ", "ㄉ"]);
  const batch = newCards(p, 4);
  assert.deepEqual(batch, ["ㄏ", "ㄐ", "ㄑ", "ㄒ"], "照教學順序是這一批");
  const sw = readFileSync(new URL("sw.js", dist), "utf8");
  const license = readFileSync(new URL("assets/practice/license.txt", dist), "utf8");
  for (const symbol of batch) {
    const card = cardBySymbol[symbol];
    assert.ok(card.tip && card.tip.length <= 60, symbol + " 有簡短的發音提示");
    assert.ok(card.reading.startsWith(symbol), `${card.word} 的讀音 ${card.reading} 以 ${symbol} 開頭`);
    const item = pictureItems.find(entry => entry.symbol === symbol);
    assert.ok(item, symbol + " 有看圖題");
    assert.ok(item.word.includes(item.focus) && item.reading.startsWith(symbol), `${item.focus}（${item.reading}）`);
    assert.equal(item.position, "開頭");
    assert.ok(!item.alt.includes(symbol));
    const file = new URL(item.image, dist);
    assert.ok(existsSync(file), item.image);
    assert.match(readFileSync(file, "utf8"), /^<svg[^>]+viewBox="0 0 240 240"/, item.image + " 是 240×240 的 SVG");
    assert.ok(sw.includes(`"${item.image}"`), "sw.js 預載 " + item.image);
    assert.ok(license.includes(item.image.split("/").at(-1)), "授權說明列出 " + item.image);
  }
  learn(p, batch);
  const pairs = new Set();
  for (let i = 0; i < 60; i++) {
    const q = makeQuestion(p, { kind: "contrast", day, random: () => (i + 0.5) / 60 });
    pairs.add([...q.choices].sort().join(""));
  }
  assert.ok(pairs.has(["ㄐ", "ㄑ"].sort().join("")), "送氣與不送氣 ㄐㄑ");
  assert.ok(pairs.has(["ㄈ", "ㄏ"].sort().join("")), "常混的 ㄈㄏ");
  const onlyJ = learn(createProgress(), ["ㄐ"]);
  assert.ok([0, 0.5, 0.99].every(r => {
    const q = makeQuestion(onlyJ, { kind: "contrast", day, random: () => r });
    return !q || !q.choices.includes("ㄐ");
  }), "ㄑ 還沒學時不出 ㄐㄑ");
});

test("the picture question carries its sound position from the content to the speech", () => {
  const p = learn(createProgress(), ["ㄒ"]);
  const q = makeQuestion(p, { kind: "picture", day, previousTarget: "ㄈ", random: () => 0.99 });
  assert.equal(q.target, "ㄒ");
  assert.equal(q.prompt.position, "開頭");
  assert.equal(q.prompt.label, "西瓜的西");
});

test("the next four cards teach a sound and supply a local picture", () => {
  for (const symbol of ["ㄓ", "ㄔ", "ㄕ", "ㄖ"]) {
    const item = pictureItems.find(item => item.symbol === symbol);
    assert.ok(item, symbol);
    assert.ok(cardBySymbol[symbol].tip);
    assert.equal(item.reading[0], symbol);
    assert.ok(existsSync(new URL(item.image, dist)));
  }
});

test("blending needs all the parts, and lets the child put them together in order", () => {
  const p = learn(createProgress(), ["ㄇ"]);
  assert.equal(practiceAvailability(p, "blend").ready, false);
  learn(p, ["ㄚ"]);
  const q = makeQuestion(p, { kind: "blend", day, random: () => 0 });
  assert.equal(q.prompt.word, "媽媽");
  assert.deepEqual(q.steps.map(step => step.target), ["ㄇ", "ㄚ"]);
  for (const step of q.steps) {
    assert.ok(step.choices.includes(step.target));
    assert.ok(step.choices.every(choice => p.entries[choice]));
  }
  const beginning = startQuestion(q);
  const wrong = q.steps[0].choices.find(choice => choice !== "ㄇ");
  const afterWrong = answerQuestion(beginning, wrong);
  const next = answerQuestion(afterWrong, "ㄇ");
  assert.equal(next.step, 1);
  assert.equal(next.outcome, null);
  assert.equal(answerQuestion(next, "ㄚ").outcome, "hint");
  assert.equal(answerQuestion(answerQuestion(beginning, "ㄇ"), "ㄚ").outcome, "first");
});

test("tone practice opens once three blends are solved independently", () => {
  const p = learn(createProgress(), ["ㄇ", "ㄚ"]);
  assert.equal(practiceAvailability(p, "tone").ready, false);
  for (const outcome of ["first", "hint", "first"]) recordPractice(p, { kind: "blend", target: "ㄇ", outcome, day });
  assert.equal(practiceAvailability(p, "tone").ready, false);
  recordPractice(p, { kind: "blend", target: "ㄇ", outcome: "first", day });
  const tones = new Set(randoms.concat([() => 0.25]).map(random => {
    const q = makeQuestion(p, { kind: "tone", day, random });
    assert.equal(q.target, "ㄇ");
    assert.deepEqual(q.choices, ["1", "2", "3", "4"]);
    assert.equal(answerQuestion(startQuestion(q), q.answer).outcome, "first");
    assert.match(q.prompt.reading, /^ㄇㄚ[ˊˇˋ]?$/);
    return q.answer;
  }));
  assert.equal(tones.size, 4);
});

test("a weekend round offers exactly one blend in three games when the child is ready", () => {
  const p = learn(createProgress(), ["ㄇ", "ㄚ"]);
  assert.equal(weekendQuestion(p, 2, { day, random: () => 0 }).kind, "blend");
  assert.equal(weekendQuestion(p, 0, { day, random: () => 0 }).kind, "listen");
  assert.equal(weekendQuestion(p, 1, { day, random: () => 0 }).kind, "picture");
  assert.notEqual(weekendQuestion(createProgress(), 2, { day, random: () => 0 }).kind, "blend");
});


test("sound homes use two already-learned picture sounds with alternating targets", async () => {
  const { makeSoundHomeRound, soundHomePairs } = await import("../dist/practice.js");
  const progress = createProgress();
  progress.entries = {};
  markLearned(progress, "ㄍ", "2026-12-14");
  assert.deepEqual(soundHomePairs(progress), []);
  assert.equal(makeSoundHomeRound(progress), null);
  markLearned(progress, "ㄎ", "2026-12-14");
  assert.deepEqual(soundHomePairs(progress), [["ㄍ", "ㄎ"]]);
  const snapshot = JSON.stringify(progress);
  const round = makeSoundHomeRound(progress, { day: "2026-12-14", random: () => 0 });
  assert.equal(round.items.length, 3);
  assert.equal(round.items[0].symbol, round.items[2].symbol);
  assert.notEqual(round.items[0].symbol, round.items[1].symbol);
  assert.ok(round.items.every(item => round.houses.includes(item.symbol) && item.image));
  assert.equal(JSON.stringify(progress), snapshot);
});

test("sound home guesses are repeatable and a wrong tap cannot advance the question", async () => {
  const { answerSoundHome, startSoundHomeQuestion } = await import("../dist/practice.js");
  const houses = ["ㄍ", "ㄎ"];
  const state = startSoundHomeQuestion({ symbol: "ㄎ" });
  assert.equal(answerSoundHome(state, houses, "ㄆ"), state);
  const wrong = answerSoundHome(state, houses, "ㄍ");
  assert.equal(wrong.outcome, null);
  assert.equal(answerSoundHome(wrong, houses, "ㄍ"), wrong);
  const done = answerSoundHome(wrong, houses, "ㄎ");
  assert.equal(done.outcome, "helped");
  assert.equal(answerSoundHome(done, houses, "ㄎ"), done);
});
