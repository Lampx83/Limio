import XmasTree from "./XmasTree";

/** Đồi tuyết và hàng thông ở chân phần mở đầu trang chủ. Nằm sau nội dung, chỉ để trang trí. */
export default function XmasHeroScene() {
  return (
    <div className="pointer-events-none absolute inset-0 -z-10" aria-hidden>
      <div className="absolute inset-x-0 bottom-0 h-72 bg-gradient-to-b from-transparent to-sky-100" />
      <svg className="absolute inset-x-0 bottom-0 h-32 w-full" viewBox="0 0 1440 128" preserveAspectRatio="none">
        <path d="M0 62 Q220 8 470 52 T960 44 T1440 34 V128 H0 Z" fill="#E3EFF9" />
      </svg>
      <XmasTree lights={false} className="absolute bottom-16 left-[19%] hidden h-20 w-auto opacity-70 md:block" />
      <XmasTree lights={false} className="absolute bottom-[4.5rem] right-[30%] hidden h-16 w-auto opacity-70 sm:block" />
      <XmasTree className="absolute bottom-9 left-[3%] h-28 w-auto sm:h-36" />
      <XmasTree className="absolute bottom-11 left-[11%] hidden h-24 w-auto sm:block" />
      <XmasTree className="absolute bottom-9 right-[3%] h-24 w-auto sm:h-40" />
      <XmasTree className="absolute bottom-9 right-[13%] hidden h-24 w-auto sm:block" />
      <svg className="absolute inset-x-0 bottom-0 h-16 w-full" viewBox="0 0 1440 64" preserveAspectRatio="none">
        <path d="M0 26 Q180 2 400 28 T840 30 T1200 20 T1440 24 V64 H0 Z" fill="rgb(var(--bg))" />
      </svg>
    </div>
  );
}
