import { getPlanLimit } from "@feedbackme/core-lms";
import { snapshotActivityLimit } from "./planLimit";

/** Hạn mức phản hồi của người tạo, chụp vào hoạt động lúc tạo. null khi tầng gói tắt / không áp. */
export async function snapshotActivityResponses(creatorId: string, hardCap: number): Promise<number | null> {
  return snapshotActivityLimit(await getPlanLimit(creatorId, "activity.max_responses"), hardCap);
}

/** Sức chứa phòng Gameshow của người tạo, chụp lúc tạo phòng. null khi tầng gói tắt / không áp. */
export async function snapshotGameshowParticipants(creatorId: string, hardCap: number): Promise<number | null> {
  return snapshotActivityLimit(await getPlanLimit(creatorId, "gameshow.max_participants"), hardCap);
}
