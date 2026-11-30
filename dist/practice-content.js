// 看圖找注音的第一批圖詞。圖片為本專案原創 SVG，授權說明見 assets/practice/license.txt。
// 目前沒有核對過的整詞錄音，所以 audio 留空，由家長念 label。
// position 說明要聽的是哪一個音：聲符用「開頭」，之後補韻符時可改用「最後」等明確位置。
export const pictureItems = [
  { symbol: "ㄈ", word: "風箏", focus: "風", position: "開頭", image: "assets/practice/kite.svg", alt: "在天上飛的彩色風箏" },
  { symbol: "ㄊ", word: "兔子", focus: "兔", position: "開頭", image: "assets/practice/rabbit.svg", alt: "長耳朵的白色兔子" },
  { symbol: "ㄋ", word: "牛奶", focus: "牛", position: "開頭", image: "assets/practice/milk.svg", alt: "一瓶牛奶和一杯牛奶" },
  { symbol: "ㄌ", word: "恐龍", focus: "龍", position: "開頭", image: "assets/practice/dinosaur.svg", alt: "長脖子的綠色恐龍" },
  { symbol: "ㄍ", word: "狗狗", focus: "狗", position: "開頭", image: "assets/practice/dog.svg", alt: "吐舌頭的小狗" },
  { symbol: "ㄎ", word: "蝌蚪", focus: "蝌", position: "開頭", image: "assets/practice/tadpole.svg", alt: "在水裡游的蝌蚪" },
];

// 雙音比一比：初期只做這兩對，兩個音都學過才出題。
export const contrastPairs = [["ㄋ", "ㄌ"], ["ㄍ", "ㄎ"]];

export const practiceAssets = [...pictureItems.map(item => item.image), "assets/practice/license.txt"];
