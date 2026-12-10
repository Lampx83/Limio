import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { isAdmin } from "@feedbackme/core-lms";
import { prisma } from "@feedbackme/db";
import { auth } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Góp ý của người rà soát trên từng ảnh, phim, kịch bản của một khoá (thầy Lâm 10/12/2026). Trang tĩnh
 * /read/english-idioms-xem gọi vào đây. Mỗi góp ý là một dòng `SiteSetting` khoá `content-note:<khoá>:<uuid>`;
 * không xoá, xử lý xong thì đánh dấu. Chỉ quản trị.
 */
const COURSE = /^[a-z0-9-]{1,64}$/;
const ID = /^[0-9a-f-]{36}$/;
const keyOf = (course: string, id: string) => `content-note:${course}:${id}`;

type Note = {
  item: string;
  label: string;
  src: string;
  text: string;
  author: string;
  createdAt: string;
  done: boolean;
  doneBy?: string;
  doneAt?: string;
};

async function admin() {
  const session = await auth();
  if (!session?.user?.id || !(await isAdmin(session.user.id))) return null;
  return session.user.name || session.user.email || session.user.id;
}

const forbidden = () => NextResponse.json({ error: "forbidden" }, { status: 403 });
const bad = () => NextResponse.json({ error: "bad_request" }, { status: 400 });
const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export async function GET(req: Request) {
  if (!(await admin())) return forbidden();
  const course = new URL(req.url).searchParams.get("course") ?? "";
  if (!COURSE.test(course)) return bad();
  const prefix = keyOf(course, "");
  const rows = await prisma.siteSetting.findMany({ where: { key: { startsWith: prefix } } });
  const notes = rows
    .flatMap((r) => {
      try {
        return [{ id: r.key.slice(prefix.length), ...(JSON.parse(r.value) as Note) }];
      } catch {
        return [];
      }
    })
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  return NextResponse.json({ notes }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: Request) {
  const author = await admin();
  if (!author) return forbidden();
  const body = await req.json().catch(() => null);
  const course = str(body?.course, 64);
  const item = str(body?.item, 200);
  const text = typeof body?.text === "string" ? body.text.trim() : "";
  if (!COURSE.test(course) || !item || !text || text.length > 2000) return bad();
  const note: Note = {
    item,
    label: str(body.label, 200),
    src: str(body.src, 500),
    text,
    author,
    createdAt: new Date().toISOString(),
    done: false,
  };
  const id = randomUUID();
  await prisma.siteSetting.create({ data: { key: keyOf(course, id), value: JSON.stringify(note) } });
  return NextResponse.json({ note: { id, ...note } });
}

export async function PATCH(req: Request) {
  const author = await admin();
  if (!author) return forbidden();
  const body = await req.json().catch(() => null);
  const course = str(body?.course, 64);
  const id = str(body?.id, 36);
  if (!COURSE.test(course) || !ID.test(id) || typeof body?.done !== "boolean") return bad();
  const key = keyOf(course, id);
  const row = await prisma.siteSetting.findUnique({ where: { key } });
  if (!row) return NextResponse.json({ error: "not_found" }, { status: 404 });
  const note: Note = {
    ...(JSON.parse(row.value) as Note),
    done: body.done,
    doneBy: body.done ? author : undefined,
    doneAt: body.done ? new Date().toISOString() : undefined,
  };
  await prisma.siteSetting.update({ where: { key }, data: { value: JSON.stringify(note) } });
  return NextResponse.json({ note: { id, ...note } });
}
