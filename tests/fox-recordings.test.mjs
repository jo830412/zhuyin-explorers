import { test } from "node:test";
import assert from "node:assert/strict";
import { foxRecording } from "../dist/fox-recordings.js";
import { pictureItems } from "../dist/practice-content.js";
import { mathLevels, levelFacts, mathQuestionSpeech, mathAnswerSpeech } from "../dist/math.js";
import { shopItems, shopSpeech } from "../dist/fun.js";
import { foxIntros, pictureQuestionSpeech, speakable } from "../dist/speech.js";
const mp3 = words => {
  const audio = foxRecording(speakable(words));
  assert.match(audio ?? "", /^data:audio\/mpeg;base64,/, words);
  assert.ok(Buffer.from(audio.split(",")[1], "base64").length > 1500, words);
};
test("fox sound check, guidance and playable picture prompts have MP3 recordings", () => {
  mp3("嗨，我是小狐狸。聽得到我嗎？聽到就按三角形。");
  mp3(foxIntros.bubble);
  for (const item of pictureItems) {
    const question = pictureQuestionSpeech(item);
    mp3(question);
    mp3("聽圖卡，再送它回對的小屋。兩間小屋都能按喇叭聽聲音。" + question);
  }
  for (const item of shopItems) mp3(shopSpeech(item));
  assert.equal(foxRecording("a future sentence"), null);
});
test("math narration covers each normal level and the strawberry addition/subtraction variants", () => {
  for (const [i] of mathLevels.entries()) {
    for (const fact of levelFacts(i)) {
      mp3(mathQuestionSpeech(fact));
      mp3(mathAnswerSpeech(fact));
      if (!fact.bare && (fact.type === "add" || fact.type === "sub" && fact.a >= 3)) {
        mp3(mathQuestionSpeech({ ...fact, story: true }));
        mp3(mathAnswerSpeech({ ...fact, story: true }));
      }
    }
  }
});
