import { cardBySymbol, skillLevel, newCards } from "./learning.js";
import { pictureItems, contrastPairs, blendItems, toneGroups, huntIdeas } from "./practice-content.js";

// 選玩法頁照這個順序排。
export const practiceModes = {
  listen: { title: "聽聲音找卡", description: "點喇叭聽一個音，找出對的注音。" },
  bubble: { title: "戳泡泡", description: "聽一個音，戳破寫著那個注音的泡泡。" },
  picture: { title: "看圖找注音", description: "看圖說說看，找出字開頭的注音。大人陪著念題目。" },
  memory: { title: "翻牌配對", description: "翻開兩張牌，把注音和圖配成一對。" },
  contrast: { title: "雙音比一比", description: "兩個很像的音，聽聽看是哪一個。" },
  hunt: { title: "家裡尋寶", description: "聽一個音，在家裡找一樣名字開頭是這個音的東西。" },
  trace: { title: "描注音", description: "用手指照著淺色的字描一遍。" },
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

function freshTargets(targets, previousTarget, excludeTargets = [], preferredTarget) {
  if (targets.includes(preferredTarget)) return [preferredTarget];
  const fresh = targets.filter(target => !excludeTargets.includes(target));
  return avoid(fresh.length ? fresh : targets, previousTarget);
}

function listenQuestion(progress, { day, previousTarget, excludeTargets, preferredTarget, random }) {
  const learned = learnedSymbols(progress);
  if (learned.length < 2) return null;
  const target = weightedPick(freshTargets(learned, previousTarget, excludeTargets, preferredTarget), symbol => focusWeight(progress, symbol, day), random);
  const card = cardBySymbol[target];
  return {
    kind: "listen", target, choices: withDistractors(target, learned, random),
    prompt: { label: "先聽一聽，再點你聽到的注音。", audio: card.audio, cue: card.word },
  };
}

// 戳泡泡：和聽音找卡一樣是聽音辨認，但有 4 顆泡泡可以戳。
function bubbleQuestion(progress, options) {
  const question = listenQuestion(progress, options);
  if (!question) return null;
  const learned = learnedSymbols(progress);
  const others = shuffleWith(learned.filter(symbol => symbol !== question.target), options.random).slice(0, 3);
  return {
    ...question, kind: "bubble", choices: shuffleWith([question.target, ...others], options.random),
    prompt: { ...question.prompt, label: "聽一聽，戳破對的泡泡！" },
  };
}

// 家裡尋寶：不用選答案，孩子把東西拿來，大人確認後按「找到了」。
function huntQuestion(progress, { day, previousTarget, random }) {
  const targets = learnedSymbols(progress).filter(symbol => huntIdeas[symbol]);
  if (!targets.length) return null;
  const target = weightedPick(avoid(targets, previousTarget), symbol => focusWeight(progress, symbol, day), random);
  return { kind: "hunt", target, choices: [], prompt: { ideas: huntIdeas[target] } };
}

// 描注音：用手指照著描，描得夠完整就算完成。
function traceQuestion(progress, { day, previousTarget, random }) {
  const learned = learnedSymbols(progress);
  if (!learned.length) return null;
  const target = weightedPick(avoid(learned, previousTarget), symbol => focusWeight(progress, symbol, day), random);
  return { kind: "trace", target, choices: [], prompt: {} };
}

export const memoryPairs = 4;

/**
 * 翻牌配對的牌：學過、有圖的音挑最多 4 個，每個音一張注音牌、一張圖牌，洗好排開。
 * 至少要 2 對才玩。
 */
function memoryQuestion(progress, { day, random }) {
  const learned = learnedSymbols(progress);
  const pool = [...new Set(pictureItems.filter(item => learned.includes(item.symbol)).map(item => item.symbol))];
  if (pool.length < 2) return null;
  const chosen = [];
  while (chosen.length < Math.min(memoryPairs, pool.length)) {
    const rest = pool.filter(symbol => !chosen.includes(symbol));
    chosen.push(weightedPick(rest, symbol => focusWeight(progress, symbol, day), random));
  }
  const cards = chosen.flatMap(symbol => {
    const item = pick(pictureItems.filter(candidate => candidate.symbol === symbol), random);
    return [
      { symbol, face: "symbol" },
      { symbol, face: "picture", word: item.word, focus: item.focus, image: item.image, alt: item.alt },
    ];
  });
  return { kind: "memory", target: chosen[0], choices: [], cards: shuffleWith(cards, random) };
}

function pictureQuestion(progress, { day, previousTarget, excludeTargets, preferredTarget, random }) {
  const learned = learnedSymbols(progress);
  if (learned.length < 2) return null;
  const items = pictureItems.filter(item => learned.includes(item.symbol));
  if (!items.length) return null;
  const targets = freshTargets([...new Set(items.map(item => item.symbol))], previousTarget, excludeTargets, preferredTarget);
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
  listen: listenQuestion, bubble: bubbleQuestion, picture: pictureQuestion, memory: memoryQuestion,
  contrast: contrastQuestion, hunt: huntQuestion, trace: traceQuestion,
  blend: blendQuestion, tone: toneQuestion,
};

/**
 * 出一題。回傳 { kind, target, choices, prompt }，素材或已學符號不足時回傳 null。
 * options: { kind, day, previousTarget?, previousReading?, excludeTargets?, retry?, random? }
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

/** 不用選答案的題目（尋寶、描注音）完成了：自己做到算 first，看過提示算 hint。 */
export function solveQuestion(state, helped = false) {
  if (!state || state.outcome !== null || state.question.choices.length) return state;
  return { ...state, outcome: helped ? "hint" : "first" };
}

/** 結束一題：shown 顯示答案，skipped 跳過（不算答錯）。 */
export function finishQuestion(state, outcome) {
  if (!state || state.outcome !== null || !finishable.includes(outcome)) return state;
  return { ...state, outcome };
}

// 獨立加玩：同一對已學的音，兩邊都出過一次，再回頭複習第一個音。
export function soundHomePairs(progress) {
  const learned = learnedSymbols(progress);
  return contrastPairs.filter(pair => pair.every(symbol => learned.includes(symbol)
    && pictureItems.some(item => item.symbol === symbol)));
}

export function makeSoundHomeRound(progress, { day, random = Math.random } = {}) {
  const pairs = soundHomePairs(progress);
  if (!pairs.length) return null;
  const weight = pair => pair.reduce((sum, symbol) => sum + focusWeight(progress, symbol, day), 0);
  const pair = pairs.reduce((best, candidate) => weight(candidate) > weight(best) ? candidate : best);
  const houses = shuffleWith(pair, random);
  const [first, second] = shuffleWith(pair, random);
  const items = [first, second, first].map(symbol =>
    pick(pictureItems.filter(item => item.symbol === symbol), random));
  return { houses, items };
}

export const startSoundHomeQuestion = item => ({ item, missed: null, outcome: null });

export function answerSoundHome(state, houses, symbol) {
  if (state.outcome || !houses.includes(symbol)) return state;
  if (symbol === state.item.symbol) return { ...state, outcome: state.missed ? "helped" : "found" };
  return state.missed === symbol ? state : { ...state, missed: symbol };
}
