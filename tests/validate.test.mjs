import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createProgress, exportProgress, parseProgress, validateProgress, markLearned, recordRecall, recordPractice,
  recordGame, skillLevel, starsOn,
} from "../dist/learning.js";
import { createMathProgress, recordMath, finishMathRound, mathFromTransfer, validateMath, normalizeMath } from "../dist/math.js";
import { writeAll, readSaved } from "../dist/storage.js";

const json = value => JSON.stringify(value);

/** 一份接近實際使用的紀錄：學過、抽查過、玩過遊戲、闖關到一半、週末練習到一半。 */
function realistic() {
  const p = createProgress();
  for (const symbol of ["ㄋ", "ㄌ", "ㄍ", "ㄎ"]) markLearned(p, symbol, "2026-11-30");
  const session = { date: "2026-11-30", reviews: [{ symbol: "ㄈ", outcome: "independent" }, { symbol: "ㄊ", outcome: "hint" }], learned: ["ㄋ", "ㄌ", "ㄍ", "ㄎ"], games: ["ㄋ"] };
  recordRecall(p, "ㄈ", "independent", "2026-11-30");
  recordRecall(p, "ㄊ", "hint", "2026-11-30");
  p.sessions.push(session);
  p.lastSession = session;
  recordPractice(p, { kind: "listen", target: "ㄋ", outcome: "first", day: "2026-11-30" });
  recordPractice(p, { kind: "picture", target: "ㄌ", outcome: "hint", day: "2026-11-30" });
  recordGame(p, "ㄍ", "shown", "2026-11-29");
  p.challenges = [{ date: "2026-12-01", results: [{ symbol: "ㄈ", outcome: "independent" }] }];
  p.challengeDraft = { queue: ["ㄋ", "ㄌ", "ㄍ"], results: [{ symbol: "ㄋ", outcome: "hint" }], hintVisible: true };
  p.draft = {
    phase: "review", reviewQueue: ["ㄋ", "ㄌ", "ㄈ"], reviews: [{ symbol: "ㄋ", outcome: "model" }],
    learnQueue: [], learned: [], hintVisible: true,
  };
  return p;
}

test("the broken record from the review is refused before it can replace anything", () => {
  assert.throws(() => parseProgress('{"entries":{"ㄈ":{"recall":{}}},"sessions":[]}'), /認讀紀錄格式有問題/);
});

test("records with broken fields are refused with a message a parent can follow", () => {
  const base = () => JSON.parse(json(realistic()));
  const broken = {
    "recall 是 null": p => { p.entries["ㄈ"].recall = null; },
    "符號的內容是 null": p => { p.entries["ㄈ"] = null; },
    "口頭結果亂寫": p => { p.entries["ㄈ"].recall[0].outcome = "great"; },
    "口頭日期無效": p => { p.entries["ㄈ"].recall[0].day = "2026-13-40"; },
    "學習日期無效": p => { p.entries["ㄋ"].learned = "昨天"; },
    "遊戲次數是負的": p => { p.entries["ㄋ"].practice.listen.count = -1; },
    "遊戲結果亂寫": p => { p.entries["ㄋ"].practice.listen.lastOutcome = "win"; },
    "舊遊戲次數不是整數": p => { p.entries["ㄍ"].game.count = 1.5; },
    "練習日期無效": p => { p.sessions[0].date = "11/30"; },
    "練習的新音沒學過": p => { p.sessions[0].learned.push("ㄅ"); },
    "上次練習不是物件": p => { p.lastSession = "x"; },
    "草稿階段亂寫": p => { p.draft.phase = "play"; },
    "草稿索引超過佇列": p => { p.draft.reviews.push({ symbol: "ㄌ", outcome: "independent" }, { symbol: "ㄈ", outcome: "independent" }); },
    "草稿答過的不是佇列裡的字": p => { p.draft.reviews[0].symbol = "ㄌ"; },
    "草稿提示不是布林值": p => { p.draft.hintVisible = "yes"; },
    "學新音階段卻沒有新字卡": p => { Object.assign(p.draft, { phase: "learn", reviews: p.draft.reviewQueue.map(symbol => ({ symbol, outcome: "independent" })) }); },
    "闖關索引超過佇列": p => { p.challengeDraft.results = p.challengeDraft.queue.map(symbol => ({ symbol, outcome: "hint" })); },
    "闖關佇列有沒學過的音": p => { p.challengeDraft.queue.push("ㄅ"); },
    "闖關日期無效": p => { p.challenges[0].date = ""; },
    "星星不是整數": p => { p.stars["2026-11-30"] = "2"; },
    "星星日期無效": p => { p.stars.today = 1; },
  };
  for (const [name, breakIt] of Object.entries(broken)) {
    const p = base();
    breakIt(p);
    assert.throws(() => parseProgress(exportProgress(p, "2026-12-01")), /格式有問題/, name);
    assert.throws(() => validateProgress(p), /格式有問題/, name + "（啟動時讀檔）");
  }
});

test("good records in both the old and the current format still import completely", () => {
  const p = realistic();
  const moved = parseProgress(exportProgress(p, "2026-12-01"));
  assert.deepEqual(moved, p);
  assert.deepEqual(parseProgress(json(p)), p, "舊版直接貼上的格式");
  assert.equal(skillLevel(moved.entries["ㄊ"]), "提示後答對");
  assert.equal(starsOn(moved, "2026-11-30"), 2);
  assert.equal(moved.entries["ㄍ"].game.count, 1);
  assert.equal(moved.draft.hintVisible, true, "提示後的題目接續時仍是提示狀態");
  assert.equal(moved.challengeDraft.hintVisible, true);

  const older = { entries: { ㄈ: {}, ㄊ: {}, ㄋ: { learned: "2026-11-23", recall: [{ outcome: "independent", day: "2026-11-30" }] } },
    sessions: [{ date: "2026-11-23", reviews: [], learned: ["ㄋ"] }],
    draft: { phase: "ready", reviewQueue: [], reviews: [], learnQueue: [], learned: [] } };
  const read = parseProgress(json(older));
  assert.equal(read.lastSession, null, "沒有 lastSession 的舊紀錄");
  assert.equal(read.draft.phase, "ready");

  const extended = { ...realistic(), futureField: { a: 1 } };
  assert.deepEqual(parseProgress(json(extended)).futureField, { a: 1 }, "不認得的擴充欄位保留");
});

test("drafts in the learn phase must point at a card that exists", () => {
  const p = realistic();
  p.draft = { phase: "learn", reviewQueue: ["ㄈ"], reviews: [{ symbol: "ㄈ", outcome: "hint" }], learnQueue: ["ㄅ", "ㄆ"], learned: ["ㄅ"], count: 2 };
  p.entries["ㄅ"] = { learned: "2026-12-01" };
  assert.equal(parseProgress(json(p)).draft.learnQueue.length, 2);
  p.draft.learned = ["ㄅ", "ㄆ"];
  assert.throws(() => parseProgress(json(p)), /格式有問題/, "學完了卻還停在學新音");
  p.draft.learned = ["ㄅ"];
  p.draft.count = 9;
  assert.throws(() => parseProgress(json(p)), /格式有問題/);
});

test("math that comes with the records is checked too, not quietly emptied", () => {
  const math = createMathProgress();
  recordMath(math, { level: 0, key: "count:3" }, "first", "2026-12-01");
  finishMathRound(math, [{ outcome: "first" }], "2026-12-01");
  const good = exportProgress(realistic(), "2026-12-01", { math });
  assert.deepEqual(mathFromTransfer(good), math);
  assert.equal(mathFromTransfer(exportProgress(realistic())), null, "沒有數學就是 null");

  const bad = JSON.parse(good);
  bad.math.history = "x";
  assert.throws(() => mathFromTransfer(json(bad)), /數學紀錄格式有問題/);
  bad.math = { ...math, history: [{ date: "2026-12-01", level: 0, key: "count:3", outcome: "maybe" }] };
  assert.throws(() => mathFromTransfer(json(bad)), /數學紀錄格式有問題/);
  bad.math = { ...math, rounds: [{ date: "2026-12-01", level: 0, first: -1, total: 1 }] };
  assert.throws(() => validateMath(bad.math), /數學紀錄格式有問題/);
  assert.equal(validateMath({ ...math, level: 9, unlocked: 2 }).level, 2, "關卡超過已開的關卡，拉回來就好");
  assert.deepEqual(normalizeMath(null), createMathProgress());
});

/** 模擬 localStorage，可以指定哪個 key 寫入會失敗。 */
function fakeStorage(initial = {}, { failOn = [], failRestore = false } = {}) {
  const data = { ...initial };
  let restoring = false;
  return {
    data,
    getItem: key => (key in data ? data[key] : null),
    setItem(key, value) {
      if (failOn.includes(key) && !restoring) {
        restoring = true;
        throw new Error("QuotaExceededError");
      }
      if (restoring && failRestore) throw new Error("still full");
      data[key] = String(value);
    },
    removeItem(key) {
      if (restoring && failRestore) throw new Error("still full");
      delete data[key];
    },
  };
}

test("an import writes both parts or neither", () => {
  const before = { zhuyin: "old-zhuyin", math: "old-math" };
  const ok = fakeStorage(before);
  assert.deepEqual(writeAll(ok, [["zhuyin", "new-zhuyin"], ["math", "new-math"]]), { ok: true, failed: null, unrestored: [] });
  assert.deepEqual(ok.data, { zhuyin: "new-zhuyin", math: "new-math" });

  const firstFails = fakeStorage(before, { failOn: ["zhuyin"] });
  assert.equal(writeAll(firstFails, [["zhuyin", "new-zhuyin"], ["math", "new-math"]]).failed, "zhuyin");
  assert.deepEqual(firstFails.data, before, "第一筆就失敗，原本的字串不動");

  const secondFails = fakeStorage(before, { failOn: ["math"] });
  const result = writeAll(secondFails, [["zhuyin", "new-zhuyin"], ["math", "new-math"]]);
  assert.equal(result.ok, false);
  assert.equal(result.failed, "math");
  assert.deepEqual(secondFails.data, before, "第二筆失敗時把第一筆恢復");

  const fresh = fakeStorage({}, { failOn: ["math"] });
  writeAll(fresh, [["zhuyin", "new-zhuyin"], ["math", "new-math"]]);
  assert.deepEqual(fresh.data, {}, "原本沒有的 key 恢復成沒有");

  const stuck = fakeStorage(before, { failOn: ["math"], failRestore: true });
  assert.deepEqual(writeAll(stuck, [["zhuyin", "new-zhuyin"], ["math", "new-math"]]).unrestored, ["zhuyin"], "恢復也失敗時要說出是哪一筆");
});

test("startup reading tells empty, good and broken saves apart", () => {
  const storage = fakeStorage({ good: json(createProgress()), broken: '{"entries":{"ㄈ":{"recall":{}}},"sessions":[]}', junk: "{oops" });
  assert.deepEqual(readSaved(storage, "missing", validateProgress), { data: null, raw: null, error: null });
  assert.deepEqual(readSaved(storage, "good", validateProgress).data, createProgress());
  const broken = readSaved(storage, "broken", validateProgress);
  assert.equal(broken.data, null);
  assert.match(broken.error, /格式有問題/);
  assert.equal(broken.raw, storage.data.broken, "原始字串留著給家長複製");
  assert.match(readSaved(storage, "junk", validateProgress).error, /看不懂/);
  const locked = { getItem() { throw new Error("SecurityError"); } };
  assert.match(readSaved(locked, "good", validateProgress).error, /無法讀取/);
});
