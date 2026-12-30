import { describe, expect, it, vi } from "vitest";
import { isSessionLocked } from "./sessionLock";

describe("isSessionLocked", () => {
  it("phiên đang mở bị huỷ trong vòng một phút sau khi khoá, và không hỏi DB ở mỗi lượt", async () => {
    let locked = false;
    const check = vi.fn(async () => locked);
    expect(await isSessionLocked("u1", check, 0)).toBe(false);
    locked = true;
    expect(await isSessionLocked("u1", check, 59_000)).toBe(false);
    expect(check).toHaveBeenCalledTimes(1);
    expect(await isSessionLocked("u1", check, 60_000)).toBe(true);
    locked = false;
    expect(await isSessionLocked("u1", check, 120_001)).toBe(false);
  });

  it("DB lỗi thì không đá người đang học ra, cũng không mở lại tài khoản đang khoá", async () => {
    const down = async () => {
      throw new Error("db down");
    };
    expect(await isSessionLocked("u2", down, 0)).toBe(false);
    expect(await isSessionLocked("u3", async () => true, 0)).toBe(true);
    expect(await isSessionLocked("u3", down, 61_000)).toBe(true);
  });
});
