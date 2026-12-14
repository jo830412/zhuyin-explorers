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

/** 四個聲調的名稱、走向箭頭和給孩子聽的描述。第二階段的聲調圖解也用這份。 */
export const toneGuides = {
  1: { name: "一聲", arrow: "→", description: "平平的" },
  2: { name: "二聲", arrow: "↗", description: "往上" },
  3: { name: "三聲", arrow: "↘↗", description: "先低再上來" },
  4: { name: "四聲", arrow: "↘", description: "往下" },
};

/**
 * 第一次答錯時念的短提示，請孩子再選一次。step 是拼注音目前在第幾格（從 0 開始）。
 * 例如「聽聽看，斑馬的斑。再選一次。」「再聽聽，選第 2 個音。」
 */
export function practiceRetrySpeech(question, step = 0) {
  const prompt = question.prompt ?? {};
  switch (question.kind) {
    case "blend": return `再聽聽，選第 ${step + 1} 個音。`;
    case "tone": return prompt.speech ? `留意聲音怎麼走。再聽一次：${speakable(prompt.speech)}。` : "留意聲音怎麼走。再聽一次。";
    case "contrast": return "再聽一次，想想嘴巴怎麼動。";
    case "picture": return `再想一想。${pictureQuestionSpeech(prompt)}`;
    case "listen":
    case "bubble": return prompt.cue ? `聽聽看，${speakable(prompt.cue)}。再選一次。` : "再聽一次，再選一次。";
    default: return "再試一次。";
  }
}

/**
 * 按「看看答案」之後的示範：單一注音回傳 { symbol }，交給教育部錄音播放；
 * 拼注音和聲調回傳 { text }，用華語朗讀（已去掉注音符號）。
 */
export function practiceAnswerFeedback(question) {
  const prompt = question.prompt ?? {};
  if (question.kind === "blend") {
    return { text: speakable(`${prompt.word}的${prompt.focus}。${sayItSpeech.shown}`) };
  }
  if (question.kind === "tone") {
    const guide = toneGuides[question.answer];
    return { text: speakable(`${prompt.speech}，是${guide.name}，聲音${guide.description}。我們一起念一次。`) };
  }
  return { symbol: question.target };
}

export const sayItSpeech = {
  first: "答對了！換你大聲念一次。",
  hint: "找到了！換你大聲念一次。",
  shown: "答案在這裡，我們一起念一次。",
};

// 只有假日闖關的旁白使用這些語氣。注音示範一律用原本的錄音。
export const foxDelivery = {
  guide: { rate: 0.88, pitch: 1.04 },
  hint: { rate: 0.84, pitch: 1.02 },
  cheer: { rate: 0.92, pitch: 1.10 },
  rest: { rate: 0.85, pitch: 1.03 },
};

export const foxIntros = {
  bubble: "噓，泡泡裡藏了一個聲音！聽一聽，再戳對的泡泡。",
  picture: "小狐狸找到一張圖！",
  trace: "換手指上場囉！跟著淺色的注音，慢慢描一遍。",
  hunt: "尋寶時間！找一樣東西，名字開頭是這個音。找不到，說一個詞也可以。",
  count: "來數數看！",
  add: "草莓送來囉！",
  sub: "小狐狸肚子餓啦！",
  shop: "叮咚，小商店開門囉！",
};

export function foxFeedback(words, { outcome, questionIndex = 0, done = false, endOfStage = false } = {}) {
  const praise = ["好耶！", "就是這樣！", "做得好！"];
  const prefix = outcome === "hint" ? "再試一次就做到啦！" : outcome === "shown" ? "" : praise[questionIndex % praise.length];
  const next = endOfStage && !done ? "這一關完成了！按三角形去下一關。" :
    done ? "按三角形，看看小狐狸在等你做什麼。" :
    questionIndex === 0 ? "按三角形玩下一題。" : "";
  return prefix + words + next;
}
