import OpenAI from "openai";
import type { AiCallContext } from "@/lib/aiCallLog";
import { loggedFetch } from "@/lib/openaiClient";
import {
  listNeuVoices,
  neuTextToSpeech,
  openAiTextToSpeech,
  openAiTranscriber,
  pickNeuVoice,
  speechServiceTranscriber,
  withSpeechFallback,
  type NeuVoice,
  type TextToSpeechFn,
  type Transcriber,
} from "@feedbackme/core-feedback";
import { getIntegrationSecret, IntegrationError } from "@feedbackme/core-lms";

async function optionalSecret(key: string): Promise<string | null> {
  return getIntegrationSecret(key).catch((e) => {
    if (e instanceof IntegrationError && e.code === "key_not_found") return null;
    throw e;
  });
}

// Danh sách giọng ít đổi; nhớ 10 phút để mỗi lượt vấn đáp không phải gọi thêm một request.
let voicesCache: { key: string; at: number; voices: NeuVoice[] } | null = null;
const VOICES_TTL_MS = 10 * 60_000;

async function cachedNeuVoices(baseUrl: string, apiKey: string): Promise<NeuVoice[]> {
  const key = `${baseUrl}|${apiKey}`;
  if (voicesCache && voicesCache.key === key && Date.now() - voicesCache.at < VOICES_TTL_MS) return voicesCache.voices;
  const voices = await listNeuVoices({ baseUrl, apiKey });
  voicesCache = { key, at: Date.now(), voices };
  return voices;
}

/**
 * Chọn bộ đọc thành tiếng cho luồng vấn đáp. Có `neutts.base_url` thì dùng NEU TTS qua Kong; không có thì rơi
 * về OpenAI TTS (cùng key OpenAI của phần chat). STT vẫn là Whisper — NEU TTS không có endpoint nhận dạng.
 *
 * NEU đọc được vi/en/zh nhưng GIỌNG quyết định ngôn ngữ: `neutts.voice` (mặc định giọng Việt) chỉ hợp đề tiếng
 * Việt. Đề ngôn ngữ khác thì dùng giọng admin chọn (`neutts.voice_zh`/`neutts.voice_en`); chưa chọn thì lấy giọng
 * NEU cùng ngôn ngữ đầu tiên trong danh sách; không có giọng nào thì dùng OpenAI TTS thay vì đọc sai giọng.
 */
export async function resolveTextToSpeech(openai: OpenAI, language: string, ctx: AiCallContext): Promise<TextToSpeechFn> {
  const fetchImpl = loggedFetch(ctx);
  const baseUrl = await optionalSecret("neutts.base_url");
  if (!baseUrl) return openAiTextToSpeech(openai);

  const apiKey = await getIntegrationSecret("neutts.api_key");
  const configured = (await optionalSecret("neutts.voice")) ?? undefined;
  if (language === "vi") return neuTextToSpeech({ baseUrl, apiKey, voice: configured, fetchImpl });

  // Giọng admin đã chọn cho ngôn ngữ này (neutts.voice_zh / neutts.voice_en) thắng; chưa chọn thì lấy theo danh sách.
  const chosen = await optionalSecret(`neutts.voice_${language}`);
  if (chosen) return neuTextToSpeech({ baseUrl, apiKey, voice: chosen, fetchImpl });

  try {
    const voice = pickNeuVoice(await cachedNeuVoices(baseUrl, apiKey), language, configured);
    if (voice) return neuTextToSpeech({ baseUrl, apiKey, voice, fetchImpl });
  } catch (e) {
    console.warn("[oral-exam] không lấy được danh sách giọng NEU, dùng OpenAI TTS:", (e as Error).message);
  }
  return openAiTextToSpeech(openai);
}

/**
 * Máy chuyển chữ tự host tương thích OpenAI (vspeech trên mạng nội bộ, `SELF_HOSTED_STT_URL`, vd http://10.2.13.54:8000).
 * Thêm ngày 08/12/2026: ví OpenAI hết tiền («429 You have no credits remaining») nên mọi đường nói bằng mic, kể cả phòng nói với
 * Rosie, báo lỗi. Chỉ đặt biến này trên máy chủ với tới được mạng nội bộ đó (limio.vn); máy khác bỏ trống thì như cũ.
 */
function selfHostedTranscriber(ctx: AiCallContext): Transcriber | undefined {
  const base = process.env.SELF_HOSTED_STT_URL?.trim();
  if (!base) return undefined;
  const client = new OpenAI({ baseURL: `${base.replace(/\/+$/, "")}/v1`, apiKey: "self-hosted", timeout: 45_000, maxRetries: 0, fetch: loggedFetch(ctx) });
  return openAiTranscriber(client, process.env.SELF_HOSTED_STT_MODEL?.trim() || "whisper-large-v3");
}

/**
 * Bộ chuyển chữ cho MỌI đường học viên nói bằng mic (câu mở, hội thoại, đóng vai, xem thử, bài nói nộp giảng viên).
 * Thứ tự: dịch vụ phân tích tiếng nói nội bộ (`speech_analysis.base_url` + `.api_key`, có VAD đo chỗ ngừng) → máy chuyển chữ tự host
 * (`SELF_HOSTED_STT_URL`) → Whisper qua OpenAI. Tầng nào bận, quá giờ, lỗi mạng hay phản hồi lỗi thì tự rơi xuống tầng sau.
 * Không cấu hình tầng nội bộ nào thì trả `undefined` để nơi gọi dùng đường Whisper cũ nguyên vẹn.
 *
 * Khách hàng OpenAI chỉ được tạo khi thật sự phải rơi về Whisper: dịch vụ chạy được thì thiếu cấu hình OpenAI không lộ ra.
 */
export async function resolveTranscriber(getOpenai: (fallback: boolean) => Promise<OpenAI>, ctx: AiCallContext): Promise<Transcriber | undefined> {
  const openaiWhisper: Transcriber = async (audio, opts) => openAiTranscriber(await getOpenai(true))(audio, opts);
  // Có dịch vụ phân tích tiếng nói mà vẫn tới máy tự host thì đó là tầng dự phòng.
  const service = await optionalSecret("speech_analysis.base_url");
  const selfHosted = selfHostedTranscriber({ ...ctx, fallback: Boolean(service) });
  const afterService = selfHosted
    ? withSpeechFallback(selfHosted, openaiWhisper, (reason) => console.warn(`[speech] máy chuyển chữ tự host không dùng được (${reason}): dùng Whisper qua OpenAI`))
    : openaiWhisper;

  const next = selfHosted ? "dùng máy chuyển chữ tự host" : "dùng Whisper qua OpenAI";

  const baseUrl = service;
  if (!baseUrl) return selfHosted ? afterService : undefined;
  const apiKey = await optionalSecret("speech_analysis.api_key");
  if (!apiKey) {
    console.warn(`[speech] đã có speech_analysis.base_url nhưng thiếu speech_analysis.api_key: ${next}`);
    return selfHosted ? afterService : undefined;
  }
  return withSpeechFallback(
    speechServiceTranscriber({ baseUrl, apiKey, fetchImpl: loggedFetch(ctx) }),
    afterService,
    // Chỉ ghi MÃ lý do (busy, timeout, network, http_5xx, bad_response), không ghi chữ hay âm thanh.
    (reason) => console.warn(`[speech] dịch vụ phân tích tiếng nói không dùng được (${reason}): ${next}`),
  );
}
