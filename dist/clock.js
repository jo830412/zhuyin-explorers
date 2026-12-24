// Times use a 12-hour dial, only whole hours and half hours.
export const clockCount = 5;
const hours = Array.from({ length: 12 }, (_, i) => i + 1);
const wrap = hour => ((hour + 11) % 12) + 1;
export const clockText = ({ hour, minute }) => hour + ":" + String(minute).padStart(2, "0");
export const clockKey = ({ hour, minute, mode }) => `clock:${mode}:${hour}:${minute}`;

function readKey(key) {
  const match = /^clock:(dial|digital):([1-9]|1[0-2]):(0|30)$/.exec(key ?? "");
  return match && { mode: match[1], hour: Number(match[2]), minute: Number(match[3]) };
}

function shuffled(values, random) {
  const result = [...values];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export function makeClockQuestion(position, { target, seen = [], random = Math.random } = {}) {
  const mode = position % 2 === 0 ? "dial" : "digital";
  const minute = position < 3 ? 0 : 30;
  const pool = hours.map(hour => ({ mode, hour, minute }));
  const usedHours = new Set(seen.map(readKey).filter(Boolean).map(item => item.hour));
  const unused = pool.filter(item => !usedHours.has(item.hour));
  const available = unused.length ? unused : pool;
  const time = readKey(target) || available[Math.floor(random() * available.length)];
  // The distractors check the hour and the minute separately; early questions use whole hours only.
  const distractors = time.minute === 0
    ? [{ ...time, hour: wrap(time.hour + 1) }, { ...time, hour: wrap(time.hour - 1) }]
    : [{ ...time, minute: 0 }, { ...time, hour: wrap(time.hour + 1) }];
  const options = shuffled([time, ...distractors], random);
  return { time, options, answer: clockKey(time), key: clockKey(time) };
}

export const clockAngles = ({ hour, minute }) => ({ hour: (hour % 12) * 30 + minute / 2, minute: minute * 6 });

export function startClock(question) {
  return { question, misses: [], helped: false, outcome: null };
}
export function answerClock(state, pick) {
  if (state.outcome || state.misses.includes(pick) || !state.question.options.some(option => clockKey(option) === pick)) return state;
  if (pick === state.question.answer) return { ...state, outcome: state.misses.length || state.helped ? "hint" : "first" };
  const misses = [...state.misses, pick];
  return { ...state, misses, outcome: misses.length >= 2 ? "shown" : null };
}

export function dialSvg(time, hint = false) {
  const { hour, minute } = clockAngles(time);
  const ticks = hours.map(n => {
    const angle = n * Math.PI / 6;
    const x = 100 + Math.sin(angle) * 75;
    const y = 100 - Math.cos(angle) * 75;
    return `<text x="${x}" y="${y}" class="${hint && n === time.hour ? "clock-highlight" : ""}" text-anchor="middle" dominant-baseline="central">${n}</text>`;
  }).join("");
  return `<svg class="clock-dial" viewBox="0 0 200 200" role="img" aria-label="${clockText(time)} 的時鐘">
    <circle cx="100" cy="100" r="96" class="clock-rim"/>
    ${ticks}
    <line x1="100" y1="100" x2="100" y2="33" class="clock-minute" transform="rotate(${minute} 100 100)"/>
    <line x1="100" y1="100" x2="100" y2="55" class="clock-hour" transform="rotate(${hour} 100 100)"/>
    <circle cx="100" cy="100" r="5" class="clock-center"/>
  </svg>`;
}
