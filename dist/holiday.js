import { practiceAvailability } from "./practice.js";
import { cardBySymbol } from "./learning.js";
import { mathLevels } from "./math.js";

export const holidayStorageKey = "zhuyin-holiday-scores-v1";
export const holidayPass = 80;
const route = {
  zhuyin: ["bubble", "picture", "trace", "hunt"],
  math: ["count", "count", "story", "story", "shop"],
};
const size = { bubble: 4, picture: 4, trace: 1, hunt: 1, count: 3, story: 3, shop: 3 };
const stageSize = (kind, newCount) => kind === "bubble" ? Math.max(size.bubble, newCount + 1) : size[kind];
const points = { first: 100, hint: 50, shown: 0, skipped: 0 };
const isKey = key => typeof key === "string" && key.length <= 120;
const isMathLevel = level => Number.isInteger(level) && level >= 0 && level < mathLevels.length;
export const holidayIsPractice = (run, index) => run.child === true && ["trace", "hunt"].includes(run.stages[index]);
const hasOutcome = outcome => typeof outcome === "string" && Object.hasOwn(points, outcome);
const average = answers => answers.reduce((sum, answer) => sum + points[answer], 0) / answers.length;
export const emptyHoliday = () => ({ runs: {}, latest: {} });

export function makeHoliday(progress, subject = "zhuyin", { newSounds = [], mathLevel } = {}) {
  const stages = route[subject].filter(kind => subject === "math" || practiceAvailability(progress, kind).ready);
  const focus = stages.includes("bubble") ? newSounds : [];
  return { child: true, keys: stages.map(() => null), stages, counts: stages.map(kind => stageSize(kind, focus.length)),
    ...(focus.length ? { newSounds: [...focus] } : {}), ...(subject === "math" && isMathLevel(mathLevel) ? { mathLevel } : {}),
    results: stages.map(() => null),
    pending: stages.map((_, i) => i), partial: [], seen: [], attempt: 1 };
}

function restoreRun(saved, subject, finished = false) {
  if (!Array.isArray(saved?.stages) || !saved.stages.length || !Array.isArray(saved.results) || !Array.isArray(saved.pending)) return null;
  // A one-question run already underway keeps its original scoring and progress.
  const run = saved.counts === undefined && saved.results.every(value => value === null || hasOutcome(value))
    ? { ...saved, counts: saved.stages.map(() => 1), results: saved.results.map(value => value === null ? null : [value]), partial: [], seen: [] }
    : saved;
  const expected = route[subject].filter(kind => run.stages.includes(kind));
  const focus = run.newSounds;
  const validFocus = focus === undefined || (run.child === true && expected.includes("bubble")
    && Array.isArray(focus) && focus.length > 0 && new Set(focus).size === focus.length
    && focus.every(symbol => typeof symbol === "string" && Object.hasOwn(cardBySymbol, symbol)));
  const valid = run.stages.length === expected.length && expected.every((kind, i) => kind === run.stages[i])
    && (subject !== "math" || expected.length === route.math.length)
    && (run.mathLevel === undefined || (subject === "math" && isMathLevel(run.mathLevel)))
    && Number.isSafeInteger(run.attempt) && run.attempt >= 1
    && validFocus
    && Array.isArray(run.counts) && run.counts.length === expected.length
    && run.counts.every((count, i) => count === stageSize(expected[i], focus?.length ?? 0)
      || (count === 1 && (expected[i] !== "bubble" || !focus)))
    && run.results.length === expected.length && run.results.every((answers, i) =>
      answers === null || (Array.isArray(answers) && answers.length === run.counts[i] && answers.every(hasOutcome)))
    && run.pending.every((i, n, pending) => Number.isInteger(i) && i >= 0 && i < expected.length && (n === 0 || i > pending[n - 1]))
    && run.results.every((answers, i) => answers !== null || run.pending.includes(i))
    && (run.child === undefined || (run.child === true && Array.isArray(run.keys) && run.keys.length === expected.length
      && run.keys.every((keys, i) => run.results[i] === null ? keys === null
        : Array.isArray(keys) && keys.length === run.counts[i] && keys.every(isKey))))
    && Array.isArray(run.partial) && run.partial.every(hasOutcome)
    && Array.isArray(run.seen) && run.seen.length === run.partial.length
    && run.seen.every(isKey)
    && (run.pending.length ? run.partial.length < holidayQuestionPlan(run, run.pending[0]).length : run.partial.length === 0)
    && (!finished || run.pending.length === 0);
  return valid ? run : null;
}

export function readHoliday(storage) {
  const data = emptyHoliday();
  try {
    const saved = JSON.parse(storage.getItem(holidayStorageKey));
    if (Object.hasOwn(route, saved?.lastSubject)) data.lastSubject = saved.lastSubject;
    const difficulty = saved?.mathDifficulty;
    if (isMathLevel(difficulty?.level) && Array.isArray(difficulty.recent) && difficulty.recent.length <= 2
      && difficulty.recent.every(first => Number.isInteger(first) && first >= 0 && first <= 5)) {
      data.mathDifficulty = difficulty;
    }
    for (const subject of Object.keys(route)) {
      const run = restoreRun(saved?.runs?.[subject], subject);
      if (run) data.runs[subject] = run;
      const latest = saved?.latest?.[subject];
      const finished = restoreRun(latest?.run, subject, true);
      if (finished && /^\d{4}-\d{2}-\d{2}$/.test(latest.date)) data.latest[subject] = { date: latest.date, run: finished };
    }
  } catch {
    // 額外的本機成績表損壞時，不阻礙原本的注音和數學練習。
  }
  return data;
}

/** 只以一輪首次完成時的 5 題同級數字練習決定下輪難度。 */
export function updateHolidayMathDifficulty(difficulty, run) {
  const level = run.mathLevel;
  if (!isMathLevel(level) || run.attempt !== 1 || run.pending.length || (difficulty && difficulty.level !== level)) return difficulty;

  const answers = [...run.results[0], ...run.results[1].slice(0, -1)];
  if (answers.length !== 5) return difficulty;
  const first = answers.filter(answer => answer === "first").length;
  const recent = [...(difficulty?.recent ?? []), first].slice(-2);
  if (recent.length === 2) {
    if (level + 1 < mathLevels.length && recent.every(count => count >= 4)) return { level: level + 1, recent: [] };
    if (level > 0 && recent.every(count => count <= 2)) return { level: level - 1, recent: [] };
  }
  return { level, recent };
}

export function currentHolidayIndex(run) {
  return run?.pending[0] ?? null;
}

export function holidayQuestionPlan(run, index) {
  const prior = run.results[index];
  return Array.from({ length: run.counts[index] }, (_, i) => i)
    .filter(i => !run.child || run.attempt === 1 || prior === null || prior[i] !== "first");
}

/** 補練優先重出原題，第一輪的聽音題先帶到這週的每個新音。 */
export function holidayQuestionTarget(run, index, position) {
  return run.keys?.[index]?.[position] ?? (run.stages[index] === "bubble" ? run.newSounds?.[position] : undefined);
}

export function finishHolidayQuestion(run, index, questionIndex, outcome, key = "") {
  if (index === null || index !== currentHolidayIndex(run) || questionIndex !== run.partial.length || !hasOutcome(outcome) || !isKey(key)) return run;
  const partial = [...run.partial, outcome];
  const seen = [...run.seen, key];
  const plan = holidayQuestionPlan(run, index);
  if (partial.length < plan.length) return { ...run, partial, seen };
  const results = [...run.results];
  let keys = run.keys;
  if (run.child) {
    keys = [...keys];
    if (results[index] === null) {
      results[index] = partial;
      keys[index] = seen;
    } else {
      const next = [...results[index]];
      plan.forEach((position, i) => {
        if (points[partial[i]] > points[next[position]]) next[position] = partial[i];
      });
      results[index] = next;
    }
  } else if (results[index] === null || average(partial) >= average(results[index])) {
    results[index] = partial;
  }
  return { ...run, ...(run.child ? { keys } : {}), results, pending: run.pending.slice(1), partial: [], seen: [] };
}

export function holidayScore(run) {
  const scores = run.results.map((answers, i) => answers === null || holidayIsPractice(run, i) ? null : average(answers));
  const graded = run.stages.filter((_, i) => !holidayIsPractice(run, i)).length;
  const score = graded ? scores.reduce((sum, value) => sum + (value ?? 0), 0) / graded : null;
  return { scores, display: score === null ? null : Math.round(score * 10) / 10, passed: !run.pending.length && (score === null || score >= holidayPass) };
}

export function retryHoliday(run) {
  const { scores, passed } = holidayScore(run);
  if (run.pending.length || passed) return run;
  const pending = scores.flatMap((score, i) => score !== null && score < holidayPass ? [i] : []);
  return { ...run, pending, attempt: run.attempt + 1 };
}


export function holidayResumeSubject(data, day) {
  const order = data.lastSubject === "math" ? ["math", "zhuyin"] : ["zhuyin", "math"];
  for (const subject of order) {
    const run = data.runs[subject];
    if (run && (run.pending.length || !holidayScore(run).passed)) return subject;
  }
  if (data.latest.zhuyin?.date === day && data.latest.math?.date !== day) return "math";
  return "zhuyin";
}
