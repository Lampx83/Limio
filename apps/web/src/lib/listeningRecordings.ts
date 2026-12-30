import { practiceAnswerKeyFromAudioKey } from "@/lib/storage-keys";
import { storageFor } from "@/lib/storage";

/** Xoá bản ghi shadowing khỏi kho. Hỏng thì chỉ ghi log: bài làm trong cơ sở dữ liệu đã đổi xong. */
export async function deleteListeningRecordings(audioKeys: string[]): Promise<void> {
  for (const audioKey of audioKeys) {
    const key = practiceAnswerKeyFromAudioKey(audioKey);
    if (!key) continue;
    try {
      await storageFor(key).delete(key.key);
    } catch (e) {
      console.error("[listening] không xoá được bản ghi", audioKey, e);
    }
  }
}
