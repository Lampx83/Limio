// Trang giới thiệu bộ quảng cáo English Idioms. Tệp trang nằm ở vidgen.vn/bo/english-idioms/;
// limio.vn chuyển tiếp để người xem vẫn ở tên miền limio.vn. Chỉ chuyển đúng trang này, và chỉ gửi đi đầu Range
// (không gửi cookie đăng nhập Limio). English Idioms không đăng lên HUST nên tên miền khác trả 404.
const SOURCE = "https://vidgen.vn/bo/english-idioms";
const HOSTS = new Set(["limio.vn", "www.limio.vn"]);
const PART = /^[A-Za-z0-9_-][A-Za-z0-9._-]*$/;
const KEEP = ["content-type", "content-range", "accept-ranges", "cache-control", "content-security-policy", "x-content-type-options"];

export const dynamic = "force-dynamic";

export async function GET(req: Request, props: { params: Promise<{ path?: string[] }> }) {
  const params = await props.params;
  const host = (req.headers.get("host") ?? "").split(":")[0]!.toLowerCase();
  const path = params.path ?? [];
  if (!HOSTS.has(host) || !path.every((p) => PART.test(p))) return new Response("Not found", { status: 404 });
  // Địa chỉ ngắn: chuyển tới index.html để các đường dẫn tương đối trong trang đúng.
  if (path.length === 0) {
    return new Response(null, { status: 302, headers: { location: "/bo/english-idioms/index.html" } });
  }

  const range = req.headers.get("range");
  const upstream = await fetch(`${SOURCE}/${path.join("/")}`, {
    headers: { "accept-encoding": "identity", ...(range ? { range } : {}) },
    redirect: "manual",
    cache: "no-store",
  });

  const headers = new Headers();
  for (const name of KEEP) {
    const value = upstream.headers.get(name);
    if (value) headers.set(name, value);
  }
  // fetch tự giải nén; độ dài chỉ đúng khi nguồn không nén.
  const length = upstream.headers.get("content-length");
  if (length && !upstream.headers.get("content-encoding")) headers.set("content-length", length);
  return new Response(upstream.body, { status: upstream.status, headers });
}
