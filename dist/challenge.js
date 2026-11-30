import { cards, cardBySymbol } from "./learning.js";

// 闖關挑戰：定期把學過的音抽查一遍，找出很久沒考、可能已經忘記的音。
// 結果用 recordRecall 記成口頭認讀（家長評分、先不給提示），會影響熟練度與下次週末複習。

export const challengeLimit = 12;
const batchesPerChallenge = 2;
const order = Object.fromEntries(cards.map((card, index) => [card.symbol, index]));

function learnedSymbols(progress) {
  return Object.keys(progress.entries).filter(symbol => cardBySymbol[symbol]);
}

function lastChecked(entry) {
  return entry?.recall?.at(-1)?.day ?? "";
}

/** 上次闖關後，又學完幾批新音。 */
export function batchesSinceChallenge(progress) {
  const last = progress.challenges?.at(-1)?.date ?? "";
  return progress.sessions.filter(session => session.learned?.length && session.date > last).length;
}

/** 學了至少 6 個音，而且上次闖關後又學完兩批新音時，建議闖關。 */
export function challengeDue(progress) {
  return learnedSymbols(progress).length >= 6 && batchesSinceChallenge(progress) >= batchesPerChallenge;
}

/** 這一關要考的音：學過的音裡，最久沒有口頭抽查的優先，最多 12 個，順序打亂。 */
export function makeChallenge(progress, { limit = challengeLimit, random = Math.random } = {}) {
  const picked = learnedSymbols(progress)
    .sort((a, b) => lastChecked(progress.entries[a]).localeCompare(lastChecked(progress.entries[b])) || order[a] - order[b])
    .slice(0, limit);
  for (let i = picked.length - 1; i > 0; i--) {
    const other = Math.floor(random() * (i + 1));
    [picked[i], picked[other]] = [picked[other], picked[i]];
  }
  return picked;
}

/** 整理一關的結果給家長看。 */
export function challengeSummary(challenge) {
  const by = outcome => challenge.results.filter(result => result.outcome === outcome).map(result => result.symbol);
  return {
    total: challenge.results.length,
    independent: by("independent"),
    hint: by("hint"),
    model: by("model"),
  };
}
