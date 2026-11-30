// iPad 內建語音朗讀的規則。注音符號本身一律播教育部錄音，這裡只念詞語和給孩子的指示。

const bopomofo = /[ㄅ-ㄯˊˇˋ˙]/u;

/** 挑中文語音：台灣華語優先，其次中國華語；不用粵語。找不到回傳 null。 */
export function pickChineseVoice(voices = []) {
  const mandarin = voices.filter(voice => /^zh/i.test(voice.lang) && !/HK|yue|MO/i.test(voice.lang));
  return mandarin.find(voice => /TW|Hant/i.test(voice.lang))
    ?? mandarin.find(voice => /CN|Hans/i.test(voice.lang))
    ?? mandarin[0]
    ?? null;
}

/** 朗讀前去掉注音符號與聲調，避免合成語音亂念。 */
export function speakable(text) {
  return String(text ?? "").replace(new RegExp(bopomofo.source, "gu"), "").replace(/\s+/g, " ").trim();
}

export function hasBopomofo(text) {
  return bopomofo.test(String(text ?? ""));
}

/** 看圖題念給孩子聽的題目，例如「斑馬的斑。斑，開頭的音是哪一個？」 */
export function pictureQuestionSpeech(prompt) {
  return `${prompt.word}的${prompt.focus}。${prompt.focus}，開頭的音是哪一個？`;
}

export const sayItSpeech = {
  first: "答對了！換你大聲念一次。",
  hint: "找到了！換你大聲念一次。",
  shown: "答案在這裡，我們一起念一次。",
};
