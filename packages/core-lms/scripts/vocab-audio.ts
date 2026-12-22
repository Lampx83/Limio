/**
 * Giọng đọc cho từ vựng của khoá ngoại ngữ — dùng cho `import-course.ts`.
 *
 * Mỗi mục của khối `vocab_list` (từ thẻ ghi nhớ `flashcards`) được đọc bằng NEU TTS (cổng Kong, khoá lấy từ
 * Quản trị › Tích hợp hoặc biến môi trường `NEUTTS_*`), mã hoá MP3 rồi ghi vào kho `lesson-media/audio`; đường
 * dẫn gắn vào `audioUrl` của mục. Học viên vì thế có nút nghe ở danh sách từ, thẻ lật và chế độ ôn "Nghe → từ".
 *
 * Giọng quyết định ngôn ngữ đọc: khoá tiếng Anh dùng giọng `en`, tiếng Trung dùng giọng `zh`. Không có giọng của
 * ngôn ngữ đó thì BỎ QUA (không đọc tiếng Anh bằng giọng Việt). Mọi lỗi giọng đều không chặn việc nhập khoá —
 * thiếu audio thì khoá vẫn dùng được, chỉ không có nút nghe.
 */

import { getIntegrationSecret } from "../src/integrations/integrations";
import { encodeMp3Async, parseWav, type Pcm } from "../src/narration/audio";
import { gapFor, openAiSpeech, openAiSpeechPcm, pickBestClip, SENTENCE_INSTRUCTIONS, trimSilence, VOCAB_INSTRUCTIONS, WORD_GAP_SEC, WORD_REPEAT_GAP_SEC } from "./openai-tts";
import { storePublicBuffer } from "./practice-spec";

/** NEU TTS từ chối đoạn dài (413 từ ~3000 ký tự); một từ vựng không bao giờ gần mức đó. */
const MAX_TERM_CHARS = 200;
const TIMEOUT_MS = 20_000;

export interface VocabVoice {
  voice: string;
  language: string;
}

export interface VocabSynth {
  /** Giọng đọc cho ngôn ngữ, hoặc null khi cổng không có giọng nào của ngôn ngữ đó. */
  voiceFor(language: string): string | null;
  /** Một từ → MP3. Ném lỗi khi cổng trả lỗi. */
  synthesize(text: string, voice: string): Promise<Buffer>;
  /** Tên mọi giọng của một ngôn ngữ (để chọn cặp giọng nam–nữ). Bỏ trống = chỉ đọc một giọng. */
  voicesOf?(language: string): string[];
  /** Một từ → PCM thô (để ghép hai giọng thành một tệp). */
  synthesizePcm?(text: string, voice: string): Promise<Pcm>;
}

/** Giọng NEU không dùng cho học liệu (giống `AVOIDED_NEU_VOICES` ở dialogue-audio; nhắc lại đây để tránh vòng import). */
const AVOIDED_VOICES: readonly string[] = ["zf_xiaoni"];
const genderOf = (voice: string): "f" | "m" | null => {
  const m = /^[a-z]{1,3}([fm])_/i.exec(voice);
  return m ? (m[1]!.toLowerCase() as "f" | "m") : null;
};

/** Thứ tự ưu tiên khi chọn cặp giọng (giọng phổ thông chuẩn, chất lượng cao trước; `xiaobei`/`xiaoni` mang âm vùng nên xếp cuối). */
const PREFERRED_FEMALE = ["zf_xiaoxiao", "zf_xiaoyi"];
const PREFERRED_MALE = ["zm_yunxi", "zm_yunjian", "zm_yunyang"];

/** Giọng đọc CÂU VÍ DỤ và audio không gắn với nhân vật: giọng nữ phổ thông chuẩn nhất có mặt (người duyệt chọn `zf_xiaoxiao`). */
export function pickExampleVoice(voices: string[]): string | null {
  const ok = voices.filter((v) => !AVOIDED_VOICES.includes(v));
  return PREFERRED_FEMALE.find((v) => ok.includes(v)) ?? ok.find((v) => genderOf(v) === "f") ?? ok[0] ?? null;
}

/** Cặp giọng nam–nữ theo thứ tự ưu tiên rồi đến thứ tự cổng trả về (bỏ giọng bị tránh); null nếu thiếu một trong hai. */
export function pickMaleFemale(voices: string[]): { male: string; female: string } | null {
  const ok = voices.filter((v) => !AVOIDED_VOICES.includes(v));
  const pick = (g: "f" | "m", preferred: string[]) => preferred.find((v) => ok.includes(v)) ?? ok.find((v) => genderOf(v) === g);
  const male = pick("m", PREFERRED_MALE);
  const female = pick("f", PREFERRED_FEMALE);
  return male && female ? { male, female } : null;
}

/** Khoảng lặng giữa lần đọc của giọng nam và giọng nữ (giây). */
export const PAIR_GAP_SEC = 0.7;

/** Khoảng lặng giữa hai TỪ trong audio tổng hợp của cả bảng từ (giây). */
export const TRACK_GAP_SEC = 1.4;

/** Nối nhiều đoạn PCM (cùng tần số) có chèn khoảng lặng giữa các đoạn. */
export function joinPcm(parts: Pcm[], gapSec: number): Pcm {
  if (parts.length === 0) throw new Error("Không có đoạn nào để ghép");
  const sampleRate = parts[0]!.sampleRate;
  if (parts.some((p) => p.sampleRate !== sampleRate)) throw new Error("Tần số lấy mẫu lệch giữa các đoạn");
  const gap = Math.round(sampleRate * gapSec);
  const total = parts.reduce((n, p) => n + p.samples.length, 0) + gap * (parts.length - 1);
  const samples = new Int16Array(total);
  let pos = 0;
  for (const [i, p] of parts.entries()) {
    if (i > 0) pos += gap;
    samples.set(p.samples, pos);
    pos += p.samples.length;
  }
  return { sampleRate, samples };
}

/** Ghép hai đoạn PCM (cùng tần số) có chèn khoảng lặng, mã hoá MP3. */
export async function joinPairMp3(first: Pcm, second: Pcm, gapSec = PAIR_GAP_SEC): Promise<Buffer> {
  if (first.sampleRate !== second.sampleRate) throw new Error(`Tần số lấy mẫu lệch (${first.sampleRate} ≠ ${second.sampleRate})`);
  return encodeMp3Async(joinPcm([first, second], gapSec));
}

/**
 * Chữ để ĐỌC, khác chữ hiển thị: trong từ điển học tiếng Anh `sb`/`sth` là chữ viết tắt, đọc nguyên văn thì thành
 * "ét-bi" / "ét-ti-ếch". Dấu ngoặc và gạch chéo chỉ là ký hiệu trình bày.
 */
export function speakableTerm(term: string, language: string): string {
  let t = term.trim();
  if (language === "en") {
    t = t
      .replace(/\bsb\b/gi, "somebody")
      .replace(/\bsth\b/gi, "something")
      .replace(/\bsb's\b/gi, "somebody's");
  }
  return t
    .replace(/[()[\]]/g, " ")
    .replace(/\s*\/\s*/g, " or ")
    .replace(/…|\.{3}/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

interface VocabItemLike {
  term?: unknown;
  audioUrl?: unknown;
  [k: string]: unknown;
}

/** Mục chưa có audio và có chữ đọc được (term là chuỗi, không vượt giới hạn). */
export function itemsNeedingAudio(items: VocabItemLike[], language: string, force = false): Array<{ item: VocabItemLike; text: string }> {
  const out: Array<{ item: VocabItemLike; text: string }> = [];
  for (const item of items) {
    if (!force && typeof item.audioUrl === "string" && item.audioUrl) continue;
    if (typeof item.term !== "string") continue;
    const text = speakableTerm(item.term, language);
    if (text && text.length <= MAX_TERM_CHARS) out.push({ item, text });
  }
  return out;
}

/**
 * Một TỪ vựng bằng OpenAI: đọc MỘT lần (dặn đọc chậm, rõ), cắt lặng thừa, rồi nhắc lại đúng đoạn đó sau {@link WORD_REPEAT_GAP_SEC} giây.
 * Khoảng nghỉ chính xác nên phải ghép; đoạn gốc của OpenAI sạch nên ghép không còn giật như NEU.
 */
export async function openAiWordPair(text: string, o: { apiKey: string; voice: string; fetchImpl?: typeof fetch }, cache: Map<string, Pcm>): Promise<Pcm> {
  const hit = cache.get(text);
  if (hit) return hit;
  // Đọc tối đa 3 lần (rồi 3 lần nữa nếu cả ba hỏng) và chọn đoạn tốt nhất: bỏ đoạn đọc lặp, đoạn thêm âm tiết thừa (dài bất thường), đoạn rỗng.
  const syllables = [...text].filter((ch) => /[㐀-鿿]/.test(ch)).length || 1;
  let chosen: Pcm | null = null;
  for (let round = 0; round < 2 && !chosen; round++) {
    const tries: Pcm[] = [];
    for (let k = 0; k < 3; k++) tries.push(await openAiSpeechPcm({ apiKey: o.apiKey, voice: o.voice, input: round === 0 ? `${text}。` : text, instructions: VOCAB_INSTRUCTIONS, fetchImpl: o.fetchImpl }));
    chosen = pickBestClip(tries, syllables);
  }
  if (!chosen) throw new Error(`Không có lần đọc nào hợp lệ cho "${text}" (đọc lặp / thêm âm / rỗng)`);
  const clip = trimSilence(chosen);
  const gap = Math.round(clip.sampleRate * gapFor(WORD_REPEAT_GAP_SEC));
  const samples = new Int16Array(clip.samples.length * 2 + gap);
  samples.set(clip.samples, 0);
  samples.set(clip.samples, clip.samples.length + gap);
  const pair = { sampleRate: clip.sampleRate, samples };
  cache.set(text, pair);
  return pair;
}

export interface VocabAudioResult {
  /** Số mục được gắn audio mới. */
  attached: number;
  /** Số mục không có audio vì lỗi giọng. */
  failed: number;
}

export interface VocabAudioContext {
  synth: VocabSynth;
  language: string;
  /** Ghi MP3 vào kho, trả đường dẫn công khai. */
  store: (mp3: Buffer) => Promise<string>;
  warn?: (msg: string) => void;
  /** Đọc lại cả mục đã có audio (thay audio cũ). */
  force?: boolean;
  /** Dùng OpenAI TTS thay NEU: `voice` đọc cả từ (hai lần/ từ), câu ví dụ và audio tổng hợp. */
  openai?: { apiKey: string; voice: string; fetchImpl?: typeof fetch };
  /** Giọng đọc câu ví dụ (mặc định: nữ phổ thông chuẩn nhất có mặt). */
  exampleVoice?: string;
  /** PCM "nam + nữ" của từng từ (khoá = chữ đọc), dùng lại để ghép audio tổng hợp mà không gọi cổng lần nữa. */
  pairPcm?: Map<string, Pcm>;
}

/**
 * Gắn `audioUrl` cho từng mục của một khối `vocab_list` (sửa trực tiếp mảng `items`). Cùng một từ (cùng giọng)
 * xuất hiện nhiều lần trong khoá chỉ đọc và lưu một lần nhờ `cache`, truyền chung cho mọi khối của lần nhập.
 */
export async function attachVocabAudio(
  items: VocabItemLike[],
  ctx: VocabAudioContext,
  cache: Map<string, string>,
): Promise<VocabAudioResult> {
  const result: VocabAudioResult = { attached: 0, failed: 0 };
  if (ctx.openai) {
    // OpenAI TTS: MỘT giọng, mỗi từ đọc hai lần trong MỘT lượt tạo âm (không cắt ghép), dặn đọc chậm, rõ, trọn âm cuối.
    const o = ctx.openai;
    for (const { item, text } of itemsNeedingAudio(items, ctx.language, ctx.force)) {
      const key = `oa|${o.voice}|${text}`;
      let url = cache.get(key);
      if (!url) {
        try {
          const pair = await openAiWordPair(text, o, (ctx.pairPcm ??= new Map<string, Pcm>()));
          url = await ctx.store(await encodeMp3Async(pair));
          cache.set(key, url);
        } catch (e) {
          result.failed += 1;
          ctx.warn?.(`Không đọc được "${text}": ${(e as Error).message}`);
          continue;
        }
      }
      item.audioUrl = url;
      result.attached += 1;
    }
    return result;
  }
  const voice = ctx.synth.voiceFor(ctx.language);
  if (!voice) return result;
  // Khoá tiếng Trung: mỗi từ đọc HAI lần trong một tệp, giọng nam trước, giọng nữ sau (như băng của giáo trình). Thiếu một trong hai giọng thì đọc một giọng như cũ.
  const pair =
    ctx.language === "zh" && ctx.synth.voicesOf && ctx.synth.synthesizePcm ? pickMaleFemale(ctx.synth.voicesOf(ctx.language)) : null;
  for (const { item, text } of itemsNeedingAudio(items, ctx.language, ctx.force)) {
    const key = pair ? `${pair.male}+${pair.female}|${text}` : `${voice}|${text}`;
    let url = cache.get(key);
    if (!url) {
      try {
        let mp3: Buffer;
        if (pair) {
          const both = joinPcm([await ctx.synth.synthesizePcm!(text, pair.male), await ctx.synth.synthesizePcm!(text, pair.female)], PAIR_GAP_SEC);
          ctx.pairPcm?.set(text, both);
          mp3 = await encodeMp3Async(both);
        } else mp3 = await ctx.synth.synthesize(text, voice);
        url = await ctx.store(mp3);
        cache.set(key, url);
      } catch (e) {
        result.failed += 1;
        ctx.warn?.(`Không đọc được "${text}": ${(e as Error).message}`);
        continue;
      }
    }
    item.audioUrl = url;
    result.attached += 1;
  }
  return result;
}

/** Mục có câu ví dụ (chữ Hán) mà chưa có `exampleAudioUrl` (hoặc `force`). */
export function itemsNeedingExampleAudio(items: VocabItemLike[], force = false): Array<{ item: VocabItemLike; text: string }> {
  const out: Array<{ item: VocabItemLike; text: string }> = [];
  for (const item of items) {
    if (!force && typeof item.exampleAudioUrl === "string" && item.exampleAudioUrl) continue;
    const ex = item.example;
    if (typeof ex !== "string" || !/[㐀-鿿]/.test(ex) || ex.length > MAX_TERM_CHARS * 2) continue;
    out.push({ item, text: ex.replace(/\s+/g, " ").trim() });
  }
  return out;
}

/**
 * Gắn `exampleAudioUrl` cho từng mục có câu ví dụ: MỘT giọng ({@link pickExampleVoice}, mặc định nữ chuẩn), một lần đọc, có khoảng nghỉ ở dấu phẩy/chấm.
 * Chỉ khoá tiếng Trung. Cùng một câu (cùng giọng) chỉ đọc và lưu một lần nhờ `cache`.
 */
export async function attachVocabExamples(
  items: VocabItemLike[],
  ctx: VocabAudioContext,
  cache: Map<string, string>,
): Promise<VocabAudioResult> {
  const result: VocabAudioResult = { attached: 0, failed: 0 };
  if (ctx.language !== "zh") return result;
  if (ctx.openai) {
    const o = ctx.openai;
    for (const { item, text } of itemsNeedingExampleAudio(items, ctx.force)) {
      const key = `oex|${o.voice}|${text}`;
      let url = cache.get(key);
      if (!url) {
        try {
          url = await ctx.store(await openAiSpeech({ apiKey: o.apiKey, voice: o.voice, input: text, instructions: SENTENCE_INSTRUCTIONS, fetchImpl: o.fetchImpl }));
          cache.set(key, url);
        } catch (e) {
          result.failed += 1;
          ctx.warn?.(`Không đọc được câu ví dụ "${text.slice(0, 16)}…": ${(e as Error).message}`);
          continue;
        }
      }
      item.exampleAudioUrl = url;
      result.attached += 1;
    }
    return result;
  }
  const voice = ctx.exampleVoice ?? (ctx.synth.voicesOf ? pickExampleVoice(ctx.synth.voicesOf(ctx.language)) : ctx.synth.voiceFor(ctx.language));
  if (!voice) return result;
  for (const { item, text } of itemsNeedingExampleAudio(items, ctx.force)) {
    const key = `ex|${voice}|${text}`;
    let url = cache.get(key);
    if (!url) {
      try {
        url = await ctx.store(await ctx.synth.synthesize(text, voice)); // một lần, tự nhiên (không cắt ghép vế)
        cache.set(key, url);
      } catch (e) {
        result.failed += 1;
        ctx.warn?.(`Không đọc được câu ví dụ "${text.slice(0, 16)}…": ${(e as Error).message}`);
        continue;
      }
    }
    item.exampleAudioUrl = url;
    result.attached += 1;
  }
  return result;
}

/**
 * Audio TỔNG HỢP của cả bảng từ mới (khối `vocab_list`): mọi từ theo đúng thứ tự thẻ, mỗi từ đọc nam rồi nữ (như audio từng từ), cách nhau {@link TRACK_GAP_SEC}.
 * Gắn vào `payload.audioUrl`. Chỉ làm khi khoá tiếng Trung có cặp giọng nam–nữ; từ chưa có PCM trong `ctx.pairPcm` được đọc lại. Trả true nếu có audio mới.
 */
export async function attachVocabTrack(
  payload: { items?: VocabItemLike[]; audioUrl?: unknown },
  ctx: VocabAudioContext,
): Promise<boolean> {
  if (ctx.language !== "zh") return false;
  if (ctx.openai) {
    if (!ctx.force && typeof payload.audioUrl === "string" && payload.audioUrl) return false;
    const o = ctx.openai;
    const entries = (payload.items ?? []).flatMap((it) => {
      if (typeof it.term !== "string") return [];
      const tx = speakableTerm(it.term, ctx.language);
      return tx && tx.length <= MAX_TERM_CHARS ? [{ item: it, text: tx }] : [];
    });
    if (entries.length === 0) return false;
    try {
      // Mỗi từ = [đọc, nghỉ 1 s, đọc lại]; giữa hai từ nghỉ 2 s. Dùng lại PCM đã đọc ở từng thẻ (không gọi OpenAI lần nữa).
      const cache = (ctx.pairPcm ??= new Map<string, Pcm>());
      const pairs: Pcm[] = [];
      for (const e of entries) pairs.push(await openAiWordPair(e.text, o, cache));
      const gapSec = gapFor(WORD_GAP_SEC);
      // Mốc bắt đầu của từng từ trong audio tổng hợp (để làm sáng thẻ khi đọc tới).
      let at = 0;
      for (const [i, e] of entries.entries()) {
        e.item.trackStartSec = Math.round(at * 10) / 10;
        at += pairs[i]!.samples.length / pairs[i]!.sampleRate + gapSec;
      }
      payload.audioUrl = await ctx.store(await encodeMp3Async(joinPcm(pairs, gapSec)));
      return true;
    } catch (e) {
      ctx.warn?.(`Không ghép được audio tổng hợp: ${(e as Error).message}`);
      return false;
    }
  }
  if (!ctx.synth.voicesOf || !ctx.synth.synthesizePcm) return false;
  const pair = pickMaleFemale(ctx.synth.voicesOf(ctx.language));
  if (!pair) return false;
  if (!ctx.force && typeof payload.audioUrl === "string" && payload.audioUrl) return false;
  const cache = (ctx.pairPcm ??= new Map<string, Pcm>());
  const parts: Pcm[] = [];
  try {
    for (const item of payload.items ?? []) {
      if (typeof item.term !== "string") continue;
      const text = speakableTerm(item.term, ctx.language);
      if (!text || text.length > MAX_TERM_CHARS) continue;
      let both = cache.get(text);
      if (!both) {
        both = joinPcm([await ctx.synth.synthesizePcm(text, pair.male), await ctx.synth.synthesizePcm(text, pair.female)], PAIR_GAP_SEC);
        cache.set(text, both);
      }
      parts.push(both);
    }
    if (parts.length === 0) return false;
    payload.audioUrl = await ctx.store(await encodeMp3Async(joinPcm(parts, TRACK_GAP_SEC)));
    return true;
  } catch (e) {
    ctx.warn?.(`Không ghép được audio tổng hợp: ${(e as Error).message}`);
    return false;
  }
}

/** Cổng NEU thật. Trả null khi chưa cấu hình (không có khoá) — caller bỏ qua việc sinh giọng. */
export async function createNeuVocabSynth(
  fetchImpl: typeof fetch = fetch,
  secret: (key: string) => Promise<string> = getIntegrationSecret,
): Promise<VocabSynth | null> {
  let baseUrl: string;
  let apiKey: string;
  try {
    [baseUrl, apiKey] = await Promise.all([secret("neutts.base_url"), secret("neutts.api_key")]);
  } catch {
    return null;
  }
  baseUrl = baseUrl.replace(/\/+$/, "");

  const res = await fetchImpl(`${baseUrl}/v1/voices`, {
    headers: { "x-api-key": apiKey },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`NEU voices trả ${res.status}`);
  const raw = ((await res.json()) as { voices?: unknown }).voices;
  const voices: VocabVoice[] = Array.isArray(raw)
    ? raw.flatMap((v): VocabVoice[] => {
        if (typeof v === "string") return [{ voice: v, language: "vi" }];
        const o = v as { voice?: unknown; language?: unknown } | null;
        return o && typeof o.voice === "string" ? [{ voice: o.voice, language: typeof o.language === "string" ? o.language : "vi" }] : [];
      })
    : [];

  const fetchWav = async (text: string, voice: string): Promise<Pcm> => {
    // Tuần tự ở caller: máy chủ NEU chỉ nhận 2 yêu cầu đồng thời.
    const r = await fetchImpl(`${baseUrl}/v1/speech`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-api-key": apiKey },
      body: JSON.stringify({ text, voice, normalize: true }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!r.ok) throw new Error(`NEU TTS trả ${r.status}`);
    return parseWav(Buffer.from(await r.arrayBuffer()));
  };

  return {
    voiceFor: (language) => voices.find((v) => v.language === language)?.voice ?? null,
    voicesOf: (language) => voices.filter((v) => v.language === language).map((v) => v.voice),
    synthesizePcm: fetchWav,
    // Trình duyệt phát qua /api/lesson-media/audio không nhận WAV → mã hoá MP3 (thuần Node, không cần ffmpeg).
    synthesize: async (text, voice) => encodeMp3Async(await fetchWav(text, voice)),
  };
}

/** Ghi MP3 vào `public/lesson-media/audio/yyyy/mm/` và trả đường dẫn phát. */
export function lessonAudioStore(actor: string): (mp3: Buffer) => Promise<string> {
  return async (mp3) => {
    const { filename } = await storePublicBuffer("lesson-media/audio", ".mp3", mp3, actor);
    return `/api/lesson-media/audio/${filename}`;
  };
}
