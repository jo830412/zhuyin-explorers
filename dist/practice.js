import { cardBySymbol, reviewPriority } from "./learning.js";
import { pictureItems, contrastPairs } from "./practice-content.js";

export const practiceModes = {
  listen: { title: "聽聲音找卡", description: "點喇叭聽一個音，找出對的注音。" },
  picture: { title: "看圖找注音", description: "看圖說說看，找出字開頭的注音。大人陪著念題目。" },
  contrast: { title: "雙音比一比", description: "兩個很像的音，聽聽看是哪一個。" },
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

function withDistractors(target, learned, random) {
  const others = shuffleWith(learned.filter(symbol => symbol !== target), random).slice(0, 2);
  return shuffleWith([target, ...others], random);
}

function listenQuestion(progress, { day, previousTarget, random }) {
  const learned = learnedSymbols(progress);
  if (learned.length < 2) return null;
  const candidates = shuffleWith(avoid(learned, previousTarget), random);
  candidates.sort((a, b) => reviewPriority(progress.entries[b], day) - reviewPriority(progress.entries[a], day));
  const target = candidates[0];
  const card = cardBySymbol[target];
  return {
    kind: "listen", target, choices: withDistractors(target, learned, random),
    prompt: { label: "先聽一聽，再點你聽到的注音。", audio: card.audio, cue: card.word },
  };
}

function pictureQuestion(progress, { previousTarget, random }) {
  const learned = learnedSymbols(progress);
  if (learned.length < 2) return null;
  const items = pictureItems.filter(item => learned.includes(item.symbol));
  if (!items.length) return null;
  const target = pick(avoid([...new Set(items.map(item => item.symbol))], previousTarget), random);
  const item = pick(items.filter(candidate => candidate.symbol === target), random);
  return {
    kind: "picture", target, choices: withDistractors(target, learned, random),
    prompt: {
      label: item.word + "的" + item.focus,
      image: item.image, imageAlt: item.alt,
      ask: "「" + item.focus + "」" + item.position + "的音是哪一個？",
      cue: "聽聽看「" + item.focus + "」" + item.position + "的聲音",
      word: item.word, focus: item.focus,
    },
  };
}

function samePair(a, b) {
  return Array.isArray(b) && a.length === b.length && a.every(symbol => b.includes(symbol));
}

function contrastQuestion(progress, { previousTarget, retry, random }) {
  const learned = learnedSymbols(progress);
  const ready = contrastPairs.filter(pair => pair.every(symbol => learned.includes(symbol)));
  if (!ready.length) return null;
  const again = ready.find(pair => samePair(pair, retry));
  const pairs = again ? [again] : ready;
  const target = pick(avoid(pairs.flat(), previousTarget), random);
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

const builders = { listen: listenQuestion, picture: pictureQuestion, contrast: contrastQuestion };

/**
 * 出一題。回傳 { kind, target, choices, prompt }，素材或已學符號不足時回傳 null。
 * options: { kind, day, previousTarget?, retry?, random? }
 * retry 是上一題答錯過的雙音組，下一回合優先再出。
 */
export function makeQuestion(progress, options = {}) {
  const build = builders[options.kind];
  if (!build) return null;
  return build(progress, { ...options, random: options.random ?? Math.random });
}

/** 說明某個玩法現在能不能玩；不能玩時列出還要學哪些音。 */
export function practiceAvailability(progress, kind) {
  const learned = learnedSymbols(progress);
  if (makeQuestion(progress, { kind, random: () => 0 })) return { ready: true, needs: [] };
  if (kind === "contrast") {
    const missing = contrastPairs.map(pair => ({ pair, needs: pair.filter(symbol => !learned.includes(symbol)) }));
    const closest = missing.reduce((best, item) => item.needs.length < best.needs.length ? item : best);
    return { ready: false, needs: closest.needs, pair: closest.pair };
  }
  if (kind === "picture") {
    const needs = pictureItems.map(item => item.symbol).filter(symbol => !learned.includes(symbol)).slice(0, 1);
    return { ready: false, needs };
  }
  return { ready: false, needs: [] };
}

export function startQuestion(question) {
  return { question, misses: [], outcome: null };
}

/** 選一個答案。只有尚未完成、題目裡有、還沒選錯過的選項會改變狀態。 */
export function answerQuestion(state, choice) {
  if (!state || state.outcome !== null) return state;
  const { question, misses } = state;
  if (!question.choices.includes(choice) || misses.includes(choice)) return state;
  if (choice === question.target) return { ...state, outcome: misses.length ? "hint" : "first" };
  return { ...state, misses: [...misses, choice] };
}

/** 結束一題：shown 顯示答案，skipped 跳過（不算答錯）。 */
export function finishQuestion(state, outcome) {
  if (!state || state.outcome !== null || !finishable.includes(outcome)) return state;
  return { ...state, outcome };
}
