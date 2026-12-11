import Image from "next/image";
import { Film, ListChecks, MessagesSquare, Mic, ScanLine, type LucideIcon } from "lucide-react";

/**
 * Rosie toàn thân (nền trong suốt) ở lời mời cuối trang /english-idioms: hai tay ôm sách, người quay sang phía chữ, mắt nhìn khán giả,
 * chú chó Biscuit ngồi dưới chân; quanh em là các ô công nghệ bay như ảnh toàn ký (thầy 08/12/2026: «bay xung quanh là các công nghệ
 * kiểu như mô phỏng»; «có con pet, con chó ấy cũng xuất hiện»). Thầy 09/12/2026: «việc cầm điện thoại không được tự nhiên lắm, tôi có thể
 * bỏ điện thoại đi, người nên quay sang phía ngược lại (phía có chữ), mắt nhìn thẳng vào camera» → bản vẽ lại không điện thoại, màn hình
 * phim trên tay đã bỏ, ô quiz chuyển sang trái cho khỏi che chú chó.
 * Ô công nghệ vẽ bằng mã chứ không vẽ vào ảnh: nền ảnh sạch, chữ đúng chính tả, có chuyển động thật.
 * Chuyển động chỉ chạy khi người xem không tắt hiệu ứng (MOTION_CSS: id-orbit, id-holo).
 */
type Chip = { Icon: LucideIcon; label: string; pos: string; delay: string };
export type RosieTechLabels = { film: string; scan: string; speak: string; rosie: string; quiz: string };

export default function IdiomsRosieTech({ alt, labels }: { alt: string; labels: RosieTechLabels }) {
  // Ô trái neo mép phải ở 30% bề ngang (nằm hẳn bên trái Rosie), ô phải neo mép trái ở 70% (bên phải người và cuốn sách);
  // chỗ trống quanh phim điện thoại (trái, 27–37% chiều cao) và chú chó (trái dưới, từ 60%) được chừa ra.
  const chips: Chip[] = [
    { Icon: Film, label: labels.film, pos: "sm:right-[70%] sm:top-[8%]", delay: "0s" },
    { Icon: Mic, label: labels.speak, pos: "sm:right-[70%] sm:top-[46%]", delay: "-3.2s" },
    { Icon: ScanLine, label: labels.scan, pos: "sm:left-[70%] sm:top-[20%]", delay: "-1.6s" },
    { Icon: MessagesSquare, label: labels.rosie, pos: "sm:left-[70%] sm:top-[44%]", delay: "-4.8s" },
    { Icon: ListChecks, label: labels.quiz, pos: "sm:right-[70%] sm:top-[68%]", delay: "-6.4s" },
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

      {/* Quầng sáng viền quanh Rosie và Biscuit, bám theo đúng đường cắt (thầy 11/12/2026: «tạo outer glow xung quanh Rosie») */}
      <div className="absolute inset-x-0 bottom-[2%] mx-auto aspect-[640/1185] h-[96%] [filter:drop-shadow(0_0_3px_rgba(255,246,214,.9))_drop-shadow(0_0_10px_rgba(190,255,236,.75))_drop-shadow(0_0_26px_rgba(111,227,207,.55))]">
        <Image src="/brand/idioms/rosie-tech-v2.webp" alt={alt} fill sizes="(min-width: 1024px) 13rem, 11rem" className="object-contain" />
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
