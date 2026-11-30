// iPad 內建語音朗讀的規則。注音符號本身一律播教育部錄音，這裡只念詞語和給孩子的指示。

const bopomofo = /[ㄅ-ㄯˊˇˋ˙]/u;

/** 聲音品質：2 高品質、1 增強、0 一般。iPad 的 voiceURI 會帶 premium／enhanced／compact。 */
export function voiceQuality(voice) {
  const id = `${voice?.voiceURI ?? ""} ${voice?.name ?? ""}`;
  if (/premium|高品質|優質/i.test(id)) return 2;
  if (/enhanced|增強|加強|natural|neural/i.test(id)) return 1;
  return 0;
}

const regionRank = voice => /TW|Hant/i.test(voice.lang) ? 0 : /CN|Hans/i.test(voice.lang) ? 1 : 2;

/** 可用的華語聲音：台灣優先，其次中國華語；同地區裡品質好的排前面。不用粵語。 */
export function mandarinVoices(voices = []) {
  return voices
    .filter(voice => /^zh/i.test(voice.lang) && !/HK|yue|MO/i.test(voice.lang))
    .map((voice, order) => ({ voice, order }))
    .sort((a, b) => regionRank(a.voice) - regionRank(b.voice)
      || voiceQuality(b.voice) - voiceQuality(a.voice) || a.order - b.order)
    .map(item => item.voice);
}

/** 挑中文語音：家長選過的優先，否則挑最好的台灣華語聲音。找不到回傳 null。 */
export function pickChineseVoice(voices = [], preferredURI = null) {
  const list = mandarinVoices(voices);
  return (preferredURI && list.find(voice => voice.voiceURI === preferredURI)) || list[0] || null;
}

const qualityNames = ["", "增強", "高品質"];

/** 家長頁顯示的聲音名稱，例如「美佳（增強）」。 */
export function voiceLabel(voice) {
  const quality = qualityNames[voiceQuality(voice)];
  const name = voice.name ?? "未命名";
  return quality && !name.includes(quality) ? `${name}（${quality}）` : name;
}

/** 朗讀前去掉注音符號與聲調，避免合成語音亂念。 */
export function speakable(text) {
  return String(text ?? "").replace(new RegExp(bopomofo.source, "gu"), "").replace(/\s+/g, " ").trim();
}

export function hasBopomofo(text) {
  return bopomofo.test(String(text ?? ""));
}

/** 看圖題念給孩子聽的題目，例如「斑馬的斑。斑，開頭的音是哪一個？」位置跟著題庫，和畫面上的題目一致。 */
export function pictureQuestionSpeech(prompt) {
  return `${prompt.word}的${prompt.focus}。${prompt.focus}，${prompt.position ?? "開頭"}的音是哪一個？`;
}

export const sayItSpeech = {
  first: "答對了！換你大聲念一次。",
  hint: "找到了！換你大聲念一次。",
  shown: "答案在這裡，我們一起念一次。",
};
