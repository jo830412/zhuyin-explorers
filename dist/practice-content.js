// 看圖找注音的圖詞，依教學順序排列。圖片為本專案原創 SVG，授權說明見 assets/practice/license.txt。
// 整詞由裝置的華語語音或家長朗讀。
// reading 是 focus 那個字的注音，答完後顯示。
// position 說明要聽的是哪一個音：聲符用「開頭」，之後補韻符時可改用「最後」等明確位置。
export const pictureItems = [
  { symbol: "ㄈ", word: "風箏", focus: "風", reading: "ㄈㄥ", position: "開頭", image: "assets/practice/kite.svg", alt: "在天上飛的彩色風箏" },
  { symbol: "ㄊ", word: "兔子", focus: "兔", reading: "ㄊㄨˋ", position: "開頭", image: "assets/practice/rabbit.svg", alt: "長耳朵的白色兔子" },
  { symbol: "ㄋ", word: "牛奶", focus: "牛", reading: "ㄋㄧㄡˊ", position: "開頭", image: "assets/practice/milk.svg", alt: "一瓶牛奶和一杯牛奶" },
  { symbol: "ㄌ", word: "恐龍", focus: "龍", reading: "ㄌㄨㄥˊ", position: "開頭", image: "assets/practice/dinosaur.svg", alt: "長脖子的綠色恐龍" },
  { symbol: "ㄍ", word: "狗狗", focus: "狗", reading: "ㄍㄡˇ", position: "開頭", image: "assets/practice/dog.svg", alt: "吐舌頭的小狗" },
  { symbol: "ㄎ", word: "蝌蚪", focus: "蝌", reading: "ㄎㄜ", position: "開頭", image: "assets/practice/tadpole.svg", alt: "在水裡游的蝌蚪" },
  { symbol: "ㄅ", word: "斑馬", focus: "斑", reading: "ㄅㄢ", position: "開頭", image: "assets/practice/zebra.svg", alt: "黑白條紋的斑馬" },
  { symbol: "ㄆ", word: "葡萄", focus: "葡", reading: "ㄆㄨˊ", position: "開頭", image: "assets/practice/grapes.svg", alt: "一串紫色的葡萄" },
  { symbol: "ㄇ", word: "貓咪", focus: "貓", reading: "ㄇㄠ", position: "開頭", image: "assets/practice/cat.svg", alt: "橘色的小貓" },
  { symbol: "ㄉ", word: "大象", focus: "大", reading: "ㄉㄚˋ", position: "開頭", image: "assets/practice/elephant.svg", alt: "長鼻子的灰色大象" },
  { symbol: "ㄏ", word: "河馬", focus: "河", reading: "ㄏㄜˊ", position: "開頭", image: "assets/practice/hippo.svg", alt: "泡在水裡的紫灰色河馬" },
  { symbol: "ㄐ", word: "小雞", focus: "雞", reading: "ㄐㄧ", position: "開頭", image: "assets/practice/chick.svg", alt: "黃色的小雞" },
  { symbol: "ㄑ", word: "氣球", focus: "氣", reading: "ㄑㄧˋ", position: "開頭", image: "assets/practice/balloon.svg", alt: "一紅一藍兩顆氣球" },
  { symbol: "ㄒ", word: "西瓜", focus: "西", reading: "ㄒㄧ", position: "開頭", image: "assets/practice/watermelon.svg", alt: "一片紅色的西瓜" },
  { symbol: "ㄓ", word: "蜘蛛", focus: "蜘", reading: "ㄓ", position: "開頭", image: "assets/practice/spider.svg", alt: "八隻腳的紫色蜘蛛" },
  { symbol: "ㄔ", word: "吃飯", focus: "吃", reading: "ㄔ", position: "開頭", image: "assets/practice/rice.svg", alt: "一碗白飯和一雙筷子" },
  { symbol: "ㄕ", word: "獅子", focus: "獅", reading: "ㄕ", position: "開頭", image: "assets/practice/lion.svg", alt: "有大鬃毛的獅子" },
  { symbol: "ㄖ", word: "日出", focus: "日", reading: "ㄖˋ", position: "開頭", image: "assets/practice/sunrise.svg", alt: "太陽從山後升起" },
];

// 雙音比一比：送氣與不送氣、鼻音與邊音等容易混的音，兩個都學過才出題。
// ㄐㄑ 是送氣與不送氣；ㄈㄏ 在台灣口語常混（例如「飛機」念成「灰機」）。
export const contrastPairs = [["ㄋ", "ㄌ"], ["ㄍ", "ㄎ"], ["ㄅ", "ㄆ"], ["ㄉ", "ㄊ"], ["ㄐ", "ㄑ"], ["ㄈ", "ㄏ"]];

// 拼讀只用已學的符號。完整字音透過華語語音朗讀或由家長念。
const blendWords = [
  { word: "媽媽", focus: "媽", reading: "ㄇㄚ", image: "assets/practice/mom.svg", alt: "媽媽和孩子" },
  ...pictureItems.filter(item => ["ㄊ", "ㄋ", "ㄌ", "ㄍ", "ㄅ", "ㄇ", "ㄉ", "ㄐ", "ㄑ", "ㄒ"].includes(item.symbol)),
];

export const blendItems = blendWords.map(item => ({
  ...item, parts: [...item.reading.replace(/[ˊˇˋ˙]/g, "")],
}));

export const toneGroups = [
  { parts: "ㄇㄚ", words: ["媽媽的媽", "麻糬的麻", "馬兒的馬", "罵人的罵"] },
  { parts: "ㄅㄚ", words: ["八個的八", "拔河的拔", "一把傘的把", "爸爸的爸"] },
  { parts: "ㄐㄧ", words: ["小雞的雞", "著急的急", "幾個的幾", "記得的記"] },
  { parts: "ㄒㄧ", words: ["西瓜的西", "學習的習", "洗手的洗", "遊戲的戲"] },
];

export const practiceAssets = [...new Set([
  ...pictureItems.map(item => item.image), ...blendItems.map(item => item.image), "assets/practice/license.txt",
])];
