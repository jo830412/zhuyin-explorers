import { cardBySymbol, skillLevel, newCards } from "./learning.js";
import { pictureItems, contrastPairs, blendItems, toneGroups } from "./practice-content.js";

export const practiceModes = {
  listen: { title: "聽聲音找卡", description: "點喇叭聽一個音，找出對的注音。" },
  picture: { title: "看圖找注音", description: "看圖說說看，找出字開頭的注音。大人陪著念題目。" },
  contrast: { title: "雙音比一比", description: "兩個很像的音，聽聽看是哪一個。" },
  blend: { title: "拼注音", description: "看圖聽詞，把聽到的音一個一個拼起來。" },
  tone: { title: "聽一聽聲調", description: "聽一個字，找出它是第幾聲。" },
};

const finishable = ["shown", "skipped"];

function learnedSymbols(progress) {
  return Object.keys(progress.entries).filter(symbol => cardBySymbol[symbol]);
}

function shuffleWith(items, random) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const other = Math.floor(random() * (i + 1));
    [result[i], result[other]] = [result[other], result[i]];
  }
  return result;
}

function pick(items, random) {
  return items[Math.min(items.length - 1, Math.floor(random() * items.length))];
}

function avoid(items, previous) {
  const rest = items.filter(item => item !== previous);
  return rest.length ? rest : items;
}

/**
 * 小遊戲出題時，一個音被抽到的相對機會。
 * 這週新學的、遊戲裡最近答錯的、週末需要提示的音多出幾次；已熟練又最近都答對的少出一些。
 * 遊戲結果只影響遊戲出題，口頭狀態仍由家長評分決定。
 */
export function focusWeight(progress, symbol, day) {
  const entry = progress.entries[symbol] ?? {};
  const stats = Object.values(entry.practice ?? {});
  const recentMiss = stats.some(stat => stat.lastOutcome === "hint" || stat.lastOutcome === "shown");
  let weight = 1;
  if (progress.lastSession?.learned?.includes(symbol)) weight += 3;
  if (recentMiss) weight += 3;
  if (["提示後答對", "需要示範"].includes(skillLevel(entry))) weight += 2;
  if (!stats.length && !entry.game) weight += 1;
  if (stats.some(stat => stat.lastDay === day && stat.lastOutcome === "first")) weight /= 2;
  if (skillLevel(entry) === "已熟練" && !recentMiss) weight /= 2;
  return weight;
}

/** 給家長看的「小遊戲會多練」清單：權重明顯高於一般的音。 */
export function practiceFocus(progress, day, limit = 4) {
  return learnedSymbols(progress)
    .map(symbol => ({ symbol, weight: focusWeight(progress, symbol, day) }))
    .filter(item => item.weight >= 3)
    .sort((a, b) => b.weight - a.weight)
    .slice(0, limit)
    .map(item => item.symbol);
}

function weightedPick(items, weightOf, random) {
  const weights = items.map(weightOf);
  let roll = random() * weights.reduce((sum, weight) => sum + weight, 0);
  for (let i = 0; i < items.length; i++) {
    roll -= weights[i];
    if (roll < 0) return items[i];
  }
  return items.at(-1);
}

function withDistractors(target, learned, random) {
  const others = shuffleWith(learned.filter(symbol => symbol !== target), random).slice(0, 2);
  return shuffleWith([target, ...others], random);
}

function listenQuestion(progress, { day, previousTarget, random }) {
  const learned = learnedSymbols(progress);
  if (learned.length < 2) return null;
  const target = weightedPick(avoid(learned, previousTarget), symbol => focusWeight(progress, symbol, day), random);
  const card = cardBySymbol[target];
  return {
    kind: "listen", target, choices: withDistractors(target, learned, random),
    prompt: { label: "先聽一聽，再點你聽到的注音。", audio: card.audio, cue: card.word },
  };
}

function pictureQuestion(progress, { day, previousTarget, random }) {
  const learned = learnedSymbols(progress);
  if (learned.length < 2) return null;
  const items = pictureItems.filter(item => learned.includes(item.symbol));
  if (!items.length) return null;
  const targets = avoid([...new Set(items.map(item => item.symbol))], previousTarget);
  const target = weightedPick(targets, symbol => focusWeight(progress, symbol, day), random);
  const item = pick(items.filter(candidate => candidate.symbol === target), random);
  return {
    kind: "picture", target, choices: withDistractors(target, learned, random),
    prompt: {
      label: item.word + "的" + item.focus,
      image: item.image, imageAlt: item.alt,
      ask: "「" + item.focus + "」" + item.position + "的音是哪一個？",
      cue: "聽聽看「" + item.focus + "」" + item.position + "的聲音",
      word: item.word, focus: item.focus, reading: item.reading, position: item.position,
    },
  };
}

function samePair(a, b) {
  return Array.isArray(b) && a.length === b.length && a.every(symbol => b.includes(symbol));
}

function contrastQuestion(progress, { day, previousTarget, retry, random }) {
  const learned = learnedSymbols(progress);
  const ready = contrastPairs.filter(pair => pair.every(symbol => learned.includes(symbol)));
  if (!ready.length) return null;
  const again = ready.find(pair => samePair(pair, retry));
  const pairs = again ? [again] : ready;
  const target = weightedPick(avoid(pairs.flat(), previousTarget), symbol => focusWeight(progress, symbol, day), random);
  const pair = pairs.find(candidate => candidate.includes(target));
  const card = cardBySymbol[target];
  return {
    kind: "contrast", target, choices: shuffleWith(pair, random),
    prompt: {
      label: "聽一聽，是 " + pair[0] + " 還是 " + pair[1] + "？",
      audio: card.audio, cue: card.tip ?? card.word, pair: [...pair],
    },
  };
}

const toneMarks = ["", "ˊ", "ˇ", "ˋ"];
export const blendsToUnlockTones = 3;

function knownParts(entries, parts) {
  return [...parts].every(symbol => entries[symbol]);
}

function blendQuestion(progress, { day, previousTarget, previousReading, random }) {
  const learned = learnedSymbols(progress);
  const items = blendItems.filter(item => knownParts(progress.entries, item.parts));
  if (!items.length) return null;
  const choices = items.filter(item => previousReading ? item.reading !== previousReading : item.parts[0] !== previousTarget);
  const item = weightedPick(choices.length ? choices : items,
    candidate => focusWeight(progress, candidate.parts[0], day), random);
  const { word, focus, reading, image, alt, parts } = item;
  const steps = parts.map((target, index) => {
    const sameRole = learned.filter(symbol => /[ㄅ-ㄙ]/u.test(symbol) === (index === 0));
    const pool = sameRole.some(symbol => symbol !== target) ? sameRole : learned;
    return { target, choices: withDistractors(target, pool, random) };
  });
  return {
    kind: "blend", target: parts[0], steps,
    prompt: { word, focus, reading, image, imageAlt: alt, speech: `${word}的${focus}。先聽，再把注音拼起來。` },
  };
}

export function independentBlends(progress) {
  return Object.values(progress.entries).reduce((count, entry) => count + (entry.practice?.blend?.first ?? 0), 0);
}

function toneQuestion(progress, { previousReading, random }) {
  if (independentBlends(progress) < blendsToUnlockTones) return null;
  const options = toneGroups.filter(group => knownParts(progress.entries, group.parts)).flatMap(group =>
    group.words.map((word, index) => ({
      target: group.parts[0], answer: String(index + 1), parts: group.parts,
      reading: group.parts + toneMarks[index], word,
    })));
  if (!options.length) return null;
  const alternatives = options.filter(option => option.reading !== previousReading);
  const { target, answer, ...prompt } = pick(alternatives.length ? alternatives : options, random);
  return { kind: "tone", target, answer, choices: ["1", "2", "3", "4"], prompt: { ...prompt, speech: prompt.word } };
}

const builders = {
  listen: listenQuestion, picture: pictureQuestion, contrast: contrastQuestion,
  blend: blendQuestion, tone: toneQuestion,
};

/**
 * 出一題。回傳 { kind, target, choices, prompt }，素材或已學符號不足時回傳 null。
 * options: { kind, day, previousTarget?, previousReading?, retry?, random? }
 * retry 是上一題答錯過的雙音組，下一回合優先再出。
 */
export function makeQuestion(progress, options = {}) {
  const build = builders[options.kind];
  if (!build) return null;
  return build(progress, { ...options, random: options.random ?? Math.random });
}

const weekendModes = ["listen", "picture", "contrast"];
export const weekendGameCount = weekendModes.length;

export function weekendQuestion(progress, index, options) {
  const order = weekendModes.map((_, offset) => weekendModes[(index + offset) % weekendGameCount]);
  if (index === weekendGameCount - 1) order.unshift("blend");
  for (const kind of order) {
    const question = makeQuestion(progress, { ...options, kind });
    if (question) return question;
  }
  return null;
}

/** 說明某個玩法現在能不能玩；不能玩時列出還要學哪些音。 */
export function practiceAvailability(progress, kind) {
  const learned = learnedSymbols(progress);
  if (makeQuestion(progress, { kind, random: () => 0 })) return { ready: true, needs: [] };
  if (kind === "contrast") {
    // 依教學順序，選最快能湊齊的那一組。
    const upcoming = newCards(progress, Infinity);
    const missing = contrastPairs.map(pair => {
      const needs = pair.filter(symbol => !learned.includes(symbol));
      return { pair, needs, wait: Math.max(...needs.map(symbol => upcoming.indexOf(symbol))) };
    });
    const closest = missing.reduce((best, item) => item.wait < best.wait ? item : best);
    return { ready: false, needs: closest.needs, pair: closest.pair };
  }
  if (kind === "picture") {
    const needs = pictureItems.map(item => item.symbol).filter(symbol => !learned.includes(symbol)).slice(0, 1);
    return { ready: false, needs };
  }
  if (kind === "blend" || kind === "tone") {
    const groups = kind === "blend" ? blendItems : toneGroups;
    const upcoming = newCards(progress, Infinity);
    const earliest = groups.map(group => [...group.parts].filter(symbol => !learned.includes(symbol)))
      .sort((a, b) => Math.max(...a.map(symbol => upcoming.indexOf(symbol))) - Math.max(...b.map(symbol => upcoming.indexOf(symbol))));
    return {
      ready: false, needs: earliest[0],
      ...(kind === "tone" ? { blendsLeft: Math.max(0, blendsToUnlockTones - independentBlends(progress)) } : {}),
    };
  }
  return { ready: false, needs: [] };
}

export function startQuestion(question) {
  return { question, misses: [], outcome: null, ...(question.steps ? { step: 0, helped: false } : {}) };
}

/** 選一個答案。只有尚未完成、題目裡有、還沒選錯過的選項會改變狀態。 */
export function answerQuestion(state, choice) {
  if (!state || state.outcome !== null) return state;
  const { question, misses } = state;
  const part = question.steps?.[state.step];
  const choices = part?.choices ?? question.choices;
  const target = part?.target ?? question.answer ?? question.target;
  if (!choices.includes(choice) || misses.includes(choice)) return state;
  if (choice !== target) return { ...state, misses: [...misses, choice] };
  const helped = Boolean(state.helped || misses.length);
  if (part && state.step < question.steps.length - 1) {
    return { ...state, step: state.step + 1, misses: [], helped };
  }
  return { ...state, outcome: helped ? "hint" : "first" };
}

/** 結束一題：shown 顯示答案，skipped 跳過（不算答錯）。 */
export function finishQuestion(state, outcome) {
  if (!state || state.outcome !== null || !finishable.includes(outcome)) return state;
  return { ...state, outcome };
}
