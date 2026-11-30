// localStorage 的讀寫：匯入時注音和數學兩筆要嘛都寫進去，要嘛都不動；打開 App 時分辨「沒有紀錄」與「紀錄壞掉」。

/**
 * 依序寫入多筆 [key, 字串]。中途失敗就把已經寫入的恢復成原本的字串（原本沒有就刪掉）。
 * 回傳 { ok, failed: 失敗的 key, unrestored: 恢復也失敗的 key }。
 */
export function writeAll(storage, writes) {
  const originals = [];
  for (const [key, value] of writes) {
    let original;
    try {
      original = storage.getItem(key);
      storage.setItem(key, value);
    } catch {
      const unrestored = [];
      for (const [doneKey, before] of originals.reverse()) {
        try {
          if (before === null) storage.removeItem(doneKey);
          else storage.setItem(doneKey, before);
        } catch {
          unrestored.push(doneKey);
        }
      }
      return { ok: false, failed: key, unrestored };
    }
    originals.push([key, original]);
  }
  return { ok: true, failed: null, unrestored: [] };
}

/**
 * 讀一筆存檔並檢查格式。
 * 回傳 { data, raw, error }：沒有存檔時 data 與 error 都是 null；壞掉時 data 是 null，raw 留著原始字串給家長複製。
 */
export function readSaved(storage, key, validate) {
  let raw;
  try {
    raw = storage.getItem(key);
  } catch {
    return { data: null, raw: null, error: "暫時無法讀取這台裝置上的紀錄。" };
  }
  if (raw === null) return { data: null, raw: null, error: null };
  try {
    return { data: validate(JSON.parse(raw)), raw, error: null };
  } catch (error) {
    const message = error instanceof SyntaxError ? "看不懂存下來的紀錄。" : error.message;
    return { data: null, raw, error: message };
  }
}
