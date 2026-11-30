import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { cards } from "../dist/learning.js";
import { pictureItems } from "../dist/practice-content.js";
import {
  pickChineseVoice, speakable, hasBopomofo, pictureQuestionSpeech, sayItSpeech, voiceQuality, mandarinVoices, voiceLabel,
} from "../dist/speech.js";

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

test("the speech module ships with the offline cache", () => {
  const sw = readFileSync(new URL("../dist/sw.js", import.meta.url), "utf8");
  assert.ok(sw.includes('"speech.js"'));
});
