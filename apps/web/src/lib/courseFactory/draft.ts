import type OpenAI from "openai";
import { productionAsk } from "./ai";
import type { CourseOutline, OutlineInput } from "./outline";
import { writeOutline } from "./writer";

/** AI soạn (hoặc soạn lại) dàn bài của cả khoá. */
export const draftOutline = (userId: string, input: OutlineInput, openai: OpenAI): Promise<CourseOutline> => writeOutline(productionAsk(userId, openai), input);
