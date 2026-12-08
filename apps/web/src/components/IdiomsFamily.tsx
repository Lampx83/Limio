"use client";

import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { LivePortrait, Reveal } from "@/components/IdiomsMotion";
import { IDIOMS_FAMILY_BOOK1, type IdiomsCopy } from "@/lib/idiomsLanding";

/**
 * Lưới «Meet Rosie's family» và khung chi tiết nhân vật (thầy 08/12/2026: «khi bấm vào thì xem được chi tiết hơn về nhân vật,
 * tiểu sử, tính cách…»). Chân dung thỉnh thoảng tự cử động, rê chuột vào thì diễn liên tục (LivePortrait); bấm thì mở hộp thoại có clip chạy lặp, tiểu sử, tính cách,
 * điều nhân vật thích, một câu thật họ nói trong phim và các phim Book 1 có mặt họ. Phím ← → chuyển người, Esc hoặc bấm nền để đóng.
 */
const ARCH = "rounded-t-[999px] rounded-b-2xl";
/** Số động tác (clip family-<id>.mp4, family-<id>-2.mp4, …) của từng người; thầy 08/12: «mỗi người 2-3 chuyển động». */
const CLIPS: Record<string, number> = { rosie: 3, arthur: 3, claire: 3, ben: 3, oscar: 3, alfie: 3, june: 3, marmalade: 3 };
const clipSrc = (img: string, n: number) => `/brand/idioms/family-${img}${n ? `-${n + 1}` : ""}.mp4`;

/** Clip trong khung chi tiết: diễn lần lượt từng động tác của người đó, hết thì quay lại động tác đầu. */
function DialogClip({ img }: { img: string }) {
  const [n, setN] = useState(0);
  const count = CLIPS[img] ?? 1;
  return (
    <video
      key={`${img}-${n}`}
      src={clipSrc(img, n)}
      poster={`/brand/idioms/family-${img}-live.jpg`}
      autoPlay
      muted
      loop={count === 1}
      onEnded={() => setN((i) => (i + 1) % count)}
      playsInline
      aria-hidden="true"
      className="aspect-[4/5] h-auto w-full object-cover motion-reduce:hidden"
    />
  );
}

export default function IdiomsFamily({ family, ui, serif }: { family: IdiomsCopy["family"]; ui: IdiomsCopy["familyUi"]; serif: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [at, setAt] = useState<number | null>(null);

  const open = (i: number) => {
    setAt(i);
    if (!dialog.current?.open) dialog.current?.showModal();
  };
  const move = (d: number) => setAt((i) => (i === null ? i : (i + d + family.length) % family.length));

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    const onClose = () => setAt(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") move(1);
      if (e.key === "ArrowLeft") move(-1);
    };
    el.addEventListener("close", onClose);
    el.addEventListener("keydown", onKey);
    return () => {
      el.removeEventListener("close", onClose);
      el.removeEventListener("keydown", onKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const p = at === null ? null : family[at];
  const book = p ? IDIOMS_FAMILY_BOOK1[p.img] : undefined;

  return (
    <>
      <Reveal as="ul" step={70} className="mt-12 grid grid-cols-2 gap-x-5 gap-y-10 sm:grid-cols-4">
        {family.map((m, i) => (
          <li key={m.img} className="id-r text-center">
            <button
              type="button"
              onClick={() => open(i)}
              aria-label={`${ui.open} ${m.name}`}
              className="group block w-full rounded-2xl text-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0f5e57]"
            >
              <div className={`${ARCH} id-zoom id-lift mx-auto w-full max-w-[11rem] overflow-hidden bg-[#fbf6ea] shadow-md shadow-[#7a3a22]/15 ring-1 ring-[#b0853a]/50 ring-offset-4 ring-offset-[#f1e4bf]`}>
                <LivePortrait img={m.img} alt={m.name} clips={CLIPS[m.img] ?? 1} />
              </div>
              <p className="mt-4 text-lg font-semibold text-[#0f4a45] underline-offset-4 group-hover:underline" style={{ fontFamily: serif }}>{m.name}</p>
              <p className="text-sm leading-snug text-slate-600">{m.role}</p>
            </button>
          </li>
        ))}
      </Reveal>

      <dialog
        ref={dialog}
        aria-label={p?.name}
        onClick={(e) => e.target === dialog.current && dialog.current?.close()}
        className="m-auto w-[min(56rem,calc(100vw-1.5rem))] max-h-[calc(100dvh-1.5rem)] overflow-y-auto rounded-3xl bg-[#fbf6ea] p-0 text-slate-800 shadow-2xl backdrop:bg-[#0d2f2b]/60 backdrop:backdrop-blur-sm"
      >
        {p && (
          <div className="relative grid gap-6 p-5 sm:p-8 md:grid-cols-[minmax(0,17rem)_1fr] md:gap-10">
            <button type="button" onClick={() => dialog.current?.close()} aria-label={ui.close} className="absolute right-3 top-3 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-white/90 text-slate-700 shadow ring-1 ring-black/5 hover:bg-white">
              <X className="h-5 w-5" aria-hidden />
            </button>

            <div className={`${ARCH} mx-auto w-full max-w-[17rem] self-start overflow-hidden bg-[#f1e4bf] shadow-lg ring-1 ring-[#b0853a]/50`}>
              <DialogClip key={p.img} img={p.img} />
              {/* Máy đặt giảm chuyển động: chỉ ảnh đứng */}
              <img src={`/brand/idioms/family-${p.img}-live.jpg`} alt="" className="hidden aspect-[4/5] h-auto w-full object-cover motion-reduce:block" />
            </div>

            <div className="min-w-0">
              <p className="text-sm font-medium text-[#a8803a]">{p.age}</p>
              <h3 className="mt-1 text-4xl font-semibold text-[#0f4a45]" style={{ fontFamily: serif }}>{p.name}</h3>
              {/* tuổi đã ở dòng trên: bỏ số tuổi đầu vai trò («72, loves old stories» → «loves old stories») */}
              <p className="mt-1 text-slate-600">{p.role.replace(/^\d+(\s*tuổi)?,\s*/, "")}</p>
              <p className="mt-5 text-lg leading-relaxed text-slate-700">{p.about}</p>

              <dl className="mt-6 grid gap-4 sm:grid-cols-2">
                <div>
                  <dt className="text-sm font-semibold text-[#0f5e57]">{ui.traits}</dt>
                  <dd className="mt-2 flex flex-wrap gap-1.5">
                    {p.traits.map((t) => (
                      <span key={t} className="rounded-full bg-[#f1e4bf] px-3 py-1 text-sm text-[#5c4413]">{t}</span>
                    ))}
                  </dd>
                </div>
                <div>
                  <dt className="text-sm font-semibold text-[#0f5e57]">{ui.loves}</dt>
                  <dd className="mt-2 text-slate-700">{p.loves}</dd>
                </div>
              </dl>

              {book?.line && (
                <figure className="mt-6 border-l-4 border-[#dcb461] pl-4">
                  <figcaption className="text-sm font-semibold text-[#0f5e57]">{ui.says}</figcaption>
                  <blockquote className="mt-1 text-xl italic text-slate-800" style={{ fontFamily: serif }}>“{book.line}”</blockquote>
                </figure>
              )}

              {book && (
                <div className="mt-6">
                  <p className="text-sm font-semibold text-[#0f5e57]">
                    {ui.inBook}: {ui.films.replace("{n}", String(book.films.length))}
                  </p>
                  <ul className="mt-2 flex max-h-40 flex-wrap gap-1.5 overflow-y-auto">
                    {book.films.map((f) => (
                      <li key={f} className="rounded-md bg-white px-2.5 py-1 text-sm italic text-slate-700 ring-1 ring-[#e6d6ad]" style={{ fontFamily: serif }}>{f}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="mt-8 flex items-center justify-between gap-3 border-t border-[#e9dcb8] pt-4">
                <button type="button" onClick={() => move(-1)} className="flex items-center gap-1 rounded-full px-3 py-2 text-sm font-medium text-[#0f5e57] hover:bg-[#f1e4bf]">
                  <ChevronLeft className="h-4 w-4" aria-hidden />
                  {ui.prev}: {family[(at! - 1 + family.length) % family.length]!.name}
                </button>
                <button type="button" onClick={() => move(1)} className="flex items-center gap-1 rounded-full px-3 py-2 text-sm font-medium text-[#0f5e57] hover:bg-[#f1e4bf]">
                  {ui.next}: {family[(at! + 1) % family.length]!.name}
                  <ChevronRight className="h-4 w-4" aria-hidden />
                </button>
              </div>
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}
