import type { OwnSentenceView } from "@feedbackme/core-feedback";

/** Phần của «câu của tôi» gửi cho trình duyệt: đường lấy hình (chỉ chủ nhân gọi được) thay cho khoá kho. */
export type OwnSentenceData = Omit<OwnSentenceView, "pictureKey"> & { pictureUrl: string | null };

export function publicOwnSentence(courseId: string, itemId: string, view: OwnSentenceView): OwnSentenceData {
  const { sentence, corrected, note, usesTerm, changed, picture, pictureKey } = view;
  // `v` đổi theo tệp: đặt câu khác thì trình duyệt không dùng lại hình cũ trong bộ đệm.
  const version = pictureKey?.replace(/\.[a-z0-9]+$/i, "").split("-").pop();
  const pictureUrl = pictureKey ? `/api/courses/${courseId}/flashcards/sentence/${encodeURIComponent(itemId)}/picture?v=${version}` : null;
  return { sentence, corrected, note, usesTerm, changed, picture, pictureUrl };
}
