import Image from "next/image";
import { Film, ListChecks, MessagesSquare, Mic, ScanLine, type LucideIcon } from "lucide-react";

/**
 * Rosie toàn thân (nền trong suốt) ở lời mời cuối trang /english-idioms: một tay cầm điện thoại, một tay ôm sách, chú chó Biscuit
 * ngồi dưới chân; quanh em là các ô công nghệ bay như ảnh toàn ký (thầy 08/12/2026: «Tay cầm cuốn sách và tay cầm mobile …, bay
 * xung quanh là các công nghệ kiểu như mô phỏng»; «có con pet, con chó ấy cũng xuất hiện»; «màn hình điện thoại có gì đó»).
 * Ô công nghệ và màn hình điện thoại vẽ bằng mã chứ không vẽ vào ảnh: nền ảnh sạch, chữ đúng chính tả, có chuyển động thật.
 * Màn hình là một lớp SVG cùng hệ toạ độ với ảnh (549×973), ép vào đúng bốn góc màn hình đo trên ảnh (biến đổi affine).
 * Chuyển động chỉ chạy khi người xem không tắt hiệu ứng (MOTION_CSS: id-orbit, id-holo, id-wave, id-screen).
 */
type Chip = { Icon: LucideIcon; label: string; pos: string; delay: string };
export type RosieTechLabels = { film: string; scan: string; speak: string; rosie: string; quiz: string };

/** Ảnh 549×973; màn hình: góc trên trái (99,249), trên phải (153,250), dưới trái (133,348). Nội dung dựng trong khung 120×220. */
const SCREEN = `matrix(${54 / 120} ${1 / 120} ${34 / 220} ${99 / 220} 99 249)`;
const CLIPS = [
  "/brand/idioms/taste-piece-of-cake.webp",
  "/brand/idioms/taste-break-the-ice.webp",
  "/brand/idioms/taste-couch-potato.webp",
  "/brand/idioms/taste-sleep-on-it.webp",
];

function PhoneScreen() {
  return (
    <svg className="absolute inset-0 h-full w-full" viewBox="0 0 549 973" aria-hidden>
      <defs>
        <clipPath id="rtScreen"><rect width="120" height="220" rx="9" /></clipPath>
        <linearGradient id="rtFade" x1="0" y1="0" x2="0" y2="1">
          <stop offset=".55" stopColor="#0b2f2c" stopOpacity="0" />
          <stop offset="1" stopColor="#0b2f2c" />
        </linearGradient>
      </defs>
      <g transform={SCREEN}>
        <g clipPath="url(#rtScreen)">
          <rect width="120" height="220" fill="#0b2f2c" />
          {CLIPS.map((pic, i) => (
            <g key={pic} className="id-screen" style={{ animationDelay: `${i * 3}s`, opacity: i ? 0 : 1 }}>
              <image href={pic} x="-70" y="0" width="260" height="150" preserveAspectRatio="xMidYMid slice" />
              <rect y="80" width="120" height="72" fill="url(#rtFade)" />
            </g>
          ))}
          {/* nút phát giữa khung phim; không viết tên thành ngữ: màn hình chỉ rộng ~25 px trên trang, chữ thành vệt nhoè */}
          <circle cx="60" cy="72" r="15" fill="#0b2f2c" fillOpacity=".55" stroke="#fff" strokeOpacity=".85" />
          <path d="M55 63 L69 72 L55 81 Z" fill="#fff" />
          {/* sóng âm: đang đọc thành ngữ */}
          <g transform="translate(33 164)">
            {[0.5, 0.9, 0.6, 1, 0.7, 0.45, 0.8, 0.55].map((h, i) => (
              <rect key={i} className="id-wave" x={i * 7} y={20 - h * 20} width="4" height={h * 20} rx="2" fill="#8ff0dc" style={{ animationDelay: `${-i * 0.15}s` }} />
            ))}
          </g>
          {/* thanh tiến độ phim */}
          <rect x="12" y="200" width="96" height="3" rx="1.5" fill="#fff" fillOpacity=".25" />
          <rect className="id-progress" x="12" y="200" width="96" height="3" rx="1.5" fill="#dcb461" />
        </g>
      </g>
    </svg>
  );
}

export default function IdiomsRosieTech({ alt, labels }: { alt: string; labels: RosieTechLabels }) {
  // Ô trái neo mép phải ở 30% bề ngang (nằm hẳn bên trái Rosie), ô phải neo mép trái ở 70% (bên phải người và cuốn sách);
  // chỗ trống quanh phim điện thoại (trái, 27–37% chiều cao) và chú chó (trái dưới, từ 60%) được chừa ra.
  const chips: Chip[] = [
    { Icon: Film, label: labels.film, pos: "sm:right-[70%] sm:top-[8%]", delay: "0s" },
    { Icon: Mic, label: labels.speak, pos: "sm:right-[70%] sm:top-[46%]", delay: "-3.2s" },
    { Icon: ScanLine, label: labels.scan, pos: "sm:left-[70%] sm:top-[20%]", delay: "-1.6s" },
    { Icon: MessagesSquare, label: labels.rosie, pos: "sm:left-[70%] sm:top-[44%]", delay: "-4.8s" },
    { Icon: ListChecks, label: labels.quiz, pos: "sm:left-[64%] sm:bottom-[18%]", delay: "-6.4s" },
  ];
  return (
    <div className="relative">
      <div className="relative aspect-[4/5] w-full">
      {/* nền toàn ký: quầng sáng, hai quỹ đạo nghiêng quay chậm, bệ sáng dưới chân */}
      <div className="id-glow absolute inset-x-[8%] top-[12%] bottom-[18%] rounded-full bg-[#6fe3cf]/15 blur-3xl" aria-hidden />
      <svg className="absolute inset-0 h-full w-full" viewBox="0 0 400 500" fill="none" aria-hidden>
        <g className="id-orbit" style={{ transformOrigin: "200px 250px" }}>
          <ellipse cx="200" cy="250" rx="185" ry="70" transform="rotate(-18 200 250)" stroke="#8ff0dc" strokeOpacity=".35" strokeDasharray="2 9" strokeLinecap="round" />
        </g>
        <g className="id-orbit id-orbit-rev" style={{ transformOrigin: "200px 250px" }}>
          <ellipse cx="200" cy="250" rx="165" ry="58" transform="rotate(22 200 250)" stroke="#f1d584" strokeOpacity=".3" strokeDasharray="1 7" strokeLinecap="round" />
        </g>
        <ellipse cx="200" cy="482" rx="140" ry="14" fill="url(#rtPad)" />
        <ellipse className="id-holo" cx="200" cy="482" rx="112" ry="10" stroke="#8ff0dc" strokeOpacity=".7" />
        <defs>
          <radialGradient id="rtPad" cx=".5" cy=".5" r=".5">
            <stop offset="0" stopColor="#8ff0dc" stopOpacity=".55" />
            <stop offset="1" stopColor="#8ff0dc" stopOpacity="0" />
          </radialGradient>
        </defs>
      </svg>

      <div className="absolute inset-x-0 bottom-[2%] mx-auto aspect-[549/973] h-[96%] drop-shadow-[0_18px_24px_rgba(0,0,0,.35)]">
        <Image src="/brand/idioms/rosie-tech.webp" alt={alt} fill sizes="(min-width: 1024px) 13rem, 11rem" className="object-contain" />
        <PhoneScreen />
      </div>
      </div>

      {/* Điện thoại: các ô xếp thành hàng dưới ảnh (màn hẹp không đủ chỗ bay quanh mà không che Rosie). Từ sm: phủ đúng khung ảnh, ô bay hai bên. */}
      <ul className="id-chips mt-5 flex flex-wrap justify-center gap-2 sm:pointer-events-none sm:absolute sm:inset-0 sm:mt-0 sm:block">
        {chips.map(({ Icon, label, pos, delay }) => (
          <li key={label} className={`id-float flex w-max items-center gap-2 rounded-xl bg-[#0a3a36]/70 px-2.5 py-1.5 text-[0.78rem] font-medium text-[#d9fbf3] ring-1 ring-[#8ff0dc]/45 shadow-[0_0_18px_-4px_rgba(143,240,220,.55)] backdrop-blur-sm sm:absolute ${pos}`} style={{ animationDelay: delay }}>
            <Icon className="h-4 w-4 text-[#8ff0dc]" aria-hidden />
            <span>{label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
