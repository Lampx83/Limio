import { beforeEach, describe, expect, it, vi } from "vitest";

const getImageThumb = vi.hoisted(() => vi.fn());
const resolveKey = vi.hoisted(() => vi.fn());
vi.mock("@/lib/imageVariants", () => ({ THUMB_WIDTHS: [480, 960], getImageThumb }));
vi.mock("@/lib/storage-serve", () => ({ isSafeFilename: () => true, resolveKey }));

import { GET } from "./route";

const get = (q: string, file = "c1-ab12.png") => GET(new Request(`http://x/api/course-covers/${file}${q}`), { params: Promise.resolve({ file }) });

describe("GET /api/course-covers/[file]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resolveKey.mockResolvedValue({ get: async () => Buffer.from("goc") });
  });

  it("?w=480 trả bản WebP thu nhỏ", async () => {
    getImageThumb.mockResolvedValue(Buffer.from("nho"));
    const r = await get("?w=480");
    expect(r.headers.get("content-type")).toBe("image/webp");
    expect(await r.text()).toBe("nho");
    expect(resolveKey).not.toHaveBeenCalled();
  });

  it("không thu nhỏ được thì trả ảnh gốc", async () => {
    getImageThumb.mockResolvedValue(null);
    const r = await get("?w=960");
    expect(r.headers.get("content-type")).toBe("image/png");
    expect(await r.text()).toBe("goc");
  });

  it("không có w, hoặc cỡ lạ, thì trả ảnh gốc mà không xử lý ảnh", async () => {
    for (const q of ["", "?w=481", "?w=abc"]) expect(await (await get(q)).text()).toBe("goc");
    expect(getImageThumb).not.toHaveBeenCalled();
  });
});
