import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { cards } from "../dist/learning.js";
import { pictureItems } from "../dist/practice-content.js";
import { pickChineseVoice, speakable, hasBopomofo, pictureQuestionSpeech, sayItSpeech } from "../dist/speech.js";

const voice = (name, lang) => ({ name, lang });

test("prefers a Taiwan Mandarin voice and never picks Cantonese", () => {
  const voices = [voice("Samantha", "en-US"), voice("Sin-ji", "zh-HK"), voice("Tingting", "zh-CN"), voice("Meijia", "zh-TW")];
  assert.equal(pickChineseVoice(voices).name, "Meijia");
  assert.equal(pickChineseVoice(voices.slice(0, 3)).name, "Tingting");
  assert.equal(pickChineseVoice([voice("Sin-ji", "zh-HK"), voice("Samantha", "en-US")]), null);
  assert.equal(pickChineseVoice([]), null);
  assert.equal(pickChineseVoice([voice("Meijia", "zh_TW")]).name, "Meijia", "Android 式的底線語系也認得");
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
  assert.deepEqual(Object.keys(sayItSpeech).sort(), ["first", "hint", "shown"]);
});

test("the speech module ships with the offline cache", () => {
  const sw = readFileSync(new URL("../dist/sw.js", import.meta.url), "utf8");
  assert.ok(sw.includes('"speech.js"'));
});
