import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { cards } from "../dist/learning.js";
import { pictureItems } from "../dist/practice-content.js";
import {
  pickChineseVoice, speakable, hasBopomofo, pictureQuestionSpeech, sayItSpeech, voiceQuality, mandarinVoices, voiceLabel,
  practiceRetrySpeech, practiceAnswerFeedback, toneGuides, foxDelivery, foxIntros, foxFeedback,
} from "../dist/speech.js";
import { createProgress, markLearned } from "../dist/learning.js";
import { makeQuestion } from "../dist/practice.js";

const voice = (name, lang) => ({ name, lang });

test("prefers a Taiwan Mandarin voice and never picks Cantonese", () => {
  const voices = [voice("Samantha", "en-US"), voice("Sin-ji", "zh-HK"), voice("Tingting", "zh-CN"), voice("Meijia", "zh-TW")];
  assert.equal(pickChineseVoice(voices).name, "Meijia");
  assert.equal(pickChineseVoice(voices.slice(0, 3)).name, "Tingting");
  assert.equal(pickChineseVoice([voice("Sin-ji", "zh-HK"), voice("Samantha", "en-US")]), null);
  assert.equal(pickChineseVoice([]), null);
  assert.equal(pickChineseVoice([voice("Meijia", "zh_TW")]).name, "Meijia", "Android 式的底線語系也認得");
});

test("enhanced and premium voices win over the compact one", () => {
  const ios = (quality, lang = "zh-TW", name = "Meijia") => ({ name, lang, voiceURI: `com.apple.voice.${quality}.${lang}.${name}` });
  const compact = ios("compact");
  const enhanced = ios("enhanced");
  const premium = ios("premium");
  assert.equal(voiceQuality(compact), 0);
  assert.equal(voiceQuality(enhanced), 1);
  assert.equal(voiceQuality({ name: "美佳（增強）", lang: "zh-TW" }), 1);
  assert.equal(pickChineseVoice([compact, enhanced]), enhanced);
  assert.equal(pickChineseVoice([compact, premium, enhanced]), premium);
  assert.equal(pickChineseVoice([ios("premium", "zh-CN", "Tingting"), compact]), compact, "台灣口音比品質重要");
  assert.equal(pickChineseVoice([compact, enhanced], compact.voiceURI), compact, "家長選過的聲音優先");
  assert.equal(pickChineseVoice([compact], "已經刪掉的聲音"), compact, "選過的聲音不見了就自動挑");
  assert.deepEqual(mandarinVoices([compact, voice("Sin-ji", "zh-HK"), enhanced]), [enhanced, compact]);
  assert.equal(voiceLabel(enhanced), "Meijia（增強）");
  assert.equal(voiceLabel(compact), "Meijia");
});

test("speech never reads bare zhuyin symbols", () => {
  assert.equal(speakable("斑馬的斑 ㄅㄢ"), "斑馬的斑");
  assert.equal(speakable("ㄋㄧㄡˊ"), "");
  assert.equal(hasBopomofo("ㄅ"), true);
  const texts = [
    ...cards.map(card => card.word),
    ...pictureItems.map(pictureQuestionSpeech),
    ...pictureItems.map(item => item.word + "的" + item.focus),
    ...Object.values(sayItSpeech),
  ];
  for (const text of texts) assert.equal(hasBopomofo(text), false, text);
});

test("the picture question names the word and the sound position", () => {
  const zebra = pictureItems.find(item => item.symbol === "ㄅ");
  assert.equal(pictureQuestionSpeech(zebra), "斑馬的斑。斑，開頭的音是哪一個？");
  assert.equal(pictureQuestionSpeech({ word: "花生", focus: "生", position: "最後" }), "花生的生。生，最後的音是哪一個？", "位置跟著題庫走");
  assert.equal(pictureQuestionSpeech({ word: "西瓜", focus: "西" }), "西瓜的西。西，開頭的音是哪一個？", "沒寫位置時是開頭");
  assert.deepEqual(Object.keys(sayItSpeech).sort(), ["first", "hint", "shown"]);
});

test("retry prompts follow the current blend slot", () => {
  const q = { kind: "blend" };
  assert.equal(practiceRetrySpeech(q, 0), "再聽聽，選第 1 個音。");
  assert.equal(practiceRetrySpeech(q, 1), "再聽聽，選第 2 個音。");
});

test("shown answers use recordings for symbols and speech for tones", () => {
  assert.deepEqual(practiceAnswerFeedback({ kind: "bubble", target: "ㄅ" }), { symbol: "ㄅ" });
  const tone = { kind: "tone", target: "ㄅ", answer: "2", prompt: { speech: "拔河的拔" } };
  const feedback = practiceAnswerFeedback(tone);
  assert.match(feedback.text, /拔河的拔.*二聲.*往上/u);
  assert.equal(hasBopomofo(feedback.text), false);
});

test("third and fourth tones are described in the right direction", () => {
  const tone = answer => practiceAnswerFeedback({ kind: "tone", target: "ㄇ", answer, prompt: { speech: "馬" } }).text;
  assert.match(tone("3"), /三聲.*先低再上來/u);
  assert.match(tone("4"), /四聲.*往下/u);
  assert.match(tone("1"), /一聲.*平平的/u);
  for (const key of ["1", "2", "3", "4"]) assert.ok(toneGuides[key].name && toneGuides[key].description && toneGuides[key].arrow);
});

test("retry prompts reuse the question's own word and sound position", () => {
  assert.equal(practiceRetrySpeech({ kind: "listen", prompt: { cue: "斑馬的斑" } }), "聽聽看，斑馬的斑。再選一次。");
  assert.equal(practiceRetrySpeech({ kind: "bubble", prompt: { cue: "葡萄的葡" } }), "聽聽看，葡萄的葡。再選一次。");
  assert.equal(practiceRetrySpeech({ kind: "picture", prompt: { word: "花生", focus: "生", position: "最後" } }),
    "再想一想。花生的生。生，最後的音是哪一個？");
  assert.equal(practiceRetrySpeech({ kind: "contrast" }), "再聽一次，想想嘴巴怎麼動。");
  assert.equal(practiceRetrySpeech({ kind: "tone" }), "留意聲音怎麼走。再聽一次。");
  assert.equal(practiceRetrySpeech({ kind: "tone", prompt: { speech: "拔河的拔" } }), "留意聲音怎麼走。再聽一次：拔河的拔。", "順便把字再念一次");
});

test("real questions of every choice mode get a hint and an answer without zhuyin in the speech", () => {
  const p = createProgress();
  for (const card of cards) markLearned(p, card.symbol, "2026-12-02");
  p.entries[cards[0].symbol].practice = { blend: { first: 3 } }; // 聲調題要先自己拼對三題才開
  for (const kind of ["listen", "bubble", "picture", "contrast", "blend", "tone"]) {
    for (const random of [() => 0, () => 0.5, () => 0.99]) {
      const q = makeQuestion(p, { kind, day: "2026-12-02", random });
      assert.ok(q, kind);
      const steps = q.steps?.length ?? 1;
      for (let step = 0; step < steps; step += 1) {
        const hint = practiceRetrySpeech(q, step);
        assert.ok(hint.length > 4, `${kind} 的提示太短：${hint}`);
        assert.equal(hasBopomofo(hint), false, hint);
      }
      const answer = practiceAnswerFeedback(q);
      if (kind === "blend" || kind === "tone") {
        assert.ok(answer.text && !hasBopomofo(answer.text), JSON.stringify(answer));
      } else {
        assert.deepEqual(answer, { symbol: q.target });
      }
    }
  }
});

test("the speech module ships with the offline cache", () => {
  const sw = readFileSync(new URL("../dist/sw.js", import.meta.url), "utf8");
  assert.ok(sw.includes('"speech.js"'));
});

test("fox narrator speaks short stage intros and calm encouragement without reading bare symbols", () => {
  for (const line of Object.values(foxIntros)) {
    assert.equal(hasBopomofo(line), false);
    assert.ok(line.length <= 45);
  }
  assert.ok(foxDelivery.cheer.pitch > foxDelivery.guide.pitch);
  assert.ok(foxDelivery.hint.rate <= foxDelivery.guide.rate);
  assert.match(foxFeedback("你做到了。", { outcome: "hint" }), /再試一次/);
  assert.doesNotMatch(foxFeedback("答案是三。", { outcome: "shown" }), /好耶/);
  assert.match(foxFeedback("你做到了。", { outcome: "first", endOfStage: true }), /下一關/);
  assert.doesNotMatch(foxFeedback("你做到了。", { outcome: "first", questionIndex: 1 }), /三角形/);
});
