"use client";

import { Fragment, memo, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  audienceUrl,
  openAudienceWindow,
  presenterUrl,
  requestProjectorPermission,
  startPresenterOnProjector,
  useProjectorStatus,
  type ProjectorStatus,
} from "@/lib/limioLiveWindow";
import { isTopicSource, resolveSourceKind } from "@/lib/limioLiveOutline";
import { TopicSourceNotice } from "../TopicSourceNotice";
import {
  DndContext,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  verticalListSortingStrategy,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  FileText,
  ListChecks,
  BarChart3,
  StickyNote,
  Plus,
  Trash2,
  Clock,
  Presentation,
  FileUp,
  LayoutGrid,
  X,
  SlidersHorizontal,
  Eye,
  EyeOff,
  Brush,
  PenTool,
  ClipboardX,
  ZoomIn,
  ZoomOut,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Save,
  Check,
  MonitorPlay,
  Play,
  History,
  Share2,
  ChevronDown,
  Users,
} from "lucide-react";
import { apiUrl } from "@/lib/apiUrl";
import { toast } from "@/lib/toast";
import { formatDateTime } from "@/lib/datetime";
import { RESOURCE_TYPE_LABELS, type ResourceType } from "../ResourceContent";
import BoardNotesView from "../BoardNotesView";
import { contentKind } from "../slideKind";
import ImportFromCourseDialog from "./ImportFromCourseDialog";
import { insertGapLabel } from "@/lib/limioLiveInsert";
import SlideTypePicker, { CollabBoardIcon, WordCloudIcon, type SlideChoice } from "./SlideTypePicker";
import PanelToggle from "@/components/ui/PanelToggle";
import { slideBgFor } from "../slideThemes";
import ThemePicker from "./ThemePicker";
import BrandDialog, { type BrandPatch } from "./BrandDialog";
import ShareDialog from "./ShareDialog";
import DeckCollaboratorsDialog from "./DeckCollaboratorsDialog";
import { LiveBrandProvider } from "../liveBrandContext";
import { LiveLangProvider } from "../liveLangContext";
import { LiveMotifProvider } from "../liveMotifContext";
import { deckAutoMotif, isMotifId } from "@/lib/limioLiveMotifs";
import { autoImageFrame } from "@/lib/limioLiveImageStyle";
import { brandFrameBackground, deckEffectiveBrand } from "@/lib/limioLiveBrand";
import type { DeckOrgBrand } from "@/lib/limioLiveBrandServer";
import { isLayoutSlide } from "../SlideLayouts";
import { adjacentSlide, emptyLayoutConfig } from "@/lib/limioLiveSlides";
import LayoutEditor, { LayoutPicker } from "./LayoutEditor";
import { columnHeaderColor } from "../../classroom/boardNoteStyle";
import { ResourceTypePicker, ResourceAuthorForm } from "../ResourceEditor";
import WordCloudView, { WordCloudViewPicker } from "@/components/WordCloudView";
import { normalizeWordCloudView, WORD_CLOUD_SAMPLE, WORD_CLOUD_VIEW_HINT } from "@/lib/wordCloudView";
import { planLimitMessage } from "@/lib/planLimit";
import { toastPlanLimit } from "@/lib/planLimitToast";

type SlideType = "content" | "quiz" | "poll" | "word_cloud" | "collaborate_board" | "whiteboard";

interface Slide {
  id: string;
  type: SlideType;
  config: Record<string, any>;
  timerSeconds: number | null;
  orderIndex: number;
}

interface Deck {
  id: string;
  title: string;
  theme?: string;
  /** Thương hiệu (logo + màu) của bài giảng; chuẩn hoá bởi LiveBrandProvider / sanitizeBrand. */
  brand?: unknown;
  /** true = bài này không dùng thương hiệu nào (kể cả của trường). */
  brandOff?: boolean;
  /** Mẫu thương hiệu của trường giảng viên chọn cho bài; null = mẫu mặc định của trường. */
  brandTemplate?: string | null;
  /** Hoa văn trang trí của cả bài: null = tự động, "none" = không dùng, hoặc mã hoa văn (limioLiveMotifs). */
  motif?: string | null;
  /** Ngôn ngữ nội dung slide (docs/tieu-chi/ngon-ngu-slide.md); null = chưa xác định. */
  language?: string | null;
  /** Khung hình của các ô hình (docs/tieu-chi/chu-va-hinh-kieu-khung.md); null = tự động theo hoa văn. */
  imageFrame?: string | null;
  /** Bộ thương hiệu của trường mà chủ bài thuộc về (null nếu không thuộc trường nào). */
  org?: DeckOrgBrand | null;
  /** Nguồn của bài AI soạn (document | topic | topic_web); null với bài soạn tay. */
  sourceKind?: string | null;
  /** Các trang đã đọc khi soạn bài từ mô tả chủ đề có nguồn internet. */
  sourceRefs?: unknown;
  /** Mã link xem chỉ đọc /bai-giang/<mã>; null = không chia sẻ. */
  shareCode?: string | null;
  /** Vai của người đang mở: chủ bài, hoặc đồng giảng viên (không xoá, không chia sẻ link, không thêm người). */
  role?: "owner" | "collaborator";
  slides: Slide[];
}

const INTERACTIVE_META: Record<
  Exclude<SlideType, "content">,
  { label: string; icon: typeof FileText | typeof WordCloudIcon | typeof CollabBoardIcon | typeof Brush; badge: string }
> = {
  quiz: { label: "Trắc nghiệm", icon: ListChecks, badge: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300" },
  poll: { label: "Vote", icon: BarChart3, badge: "bg-pink-100 text-pink-700 dark:bg-pink-900/30 dark:text-pink-300" },
  word_cloud: { label: "Word Cloud", icon: WordCloudIcon, badge: "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300" },
  whiteboard: { label: "Whiteboard", icon: PenTool, badge: "bg-teal-100 text-teal-700 dark:bg-teal-900/30 dark:text-teal-300" },
  collaborate_board: {
    label: "Dán Note",
    icon: CollabBoardIcon,
    badge: "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300",
  },
};

// Nhãn/icon/màu hiển thị của 1 slide — slide "content" được hiển thị theo loại tài nguyên cụ thể.
function slideMeta(slide: { type: SlideType; config: Record<string, any> }): {
  label: string;
  icon: typeof FileText | typeof WordCloudIcon | typeof CollabBoardIcon | typeof Brush;
  badge: string;
} {
  if (slide.type === "content") {
    const k = contentKind(slide.config);
    return { ...k, badge: "bg-brand-100 text-brand-700 dark:bg-brand-900/30 dark:text-brand-300" };
  }
  if (slide.type === "collaborate_board" && slide.config?.mode === "drawing") {
    return { label: "Draw-it (vẽ)", icon: Brush, badge: INTERACTIVE_META.collaborate_board.badge };
  }
  return INTERACTIVE_META[slide.type];
}

const MAX_PDF_MB = 10;
const MAX_PDF_PAGES = 30;

function slideSummary(slide: Slide): string {
  const c = slide.config ?? {};
  switch (slide.type) {
    case "content":
      if (c.title) return c.title;
      if (c.quote) return c.quote;
      if (c.resource) return `(${RESOURCE_TYPE_LABELS[c.resource.type as ResourceType]})`;
      if (c.resourceKind) return `(${RESOURCE_TYPE_LABELS[c.resourceKind as ResourceType]})`;
      if (c.imageUrl) return "(Trang nhập từ PDF)";
      return "(chưa có tiêu đề)";
    case "quiz":
    case "poll":
      return c.question || "(chưa có câu hỏi)";
    case "word_cloud":
    case "collaborate_board":
      return c.prompt || "(chưa có prompt)";
    case "whiteboard":
      return c.title || "(Whiteboard)";
    default:
      return "";
  }
}

function defaultConfigFor(type: SlideType): Record<string, any> {
  switch (type) {
    case "content":
      // Slide văn bản mới bắt đầu ở bố cục "Chữ và hình" để vào ngay trình sửa mới (xem trước, B/I, Nhờ AI);
      // bố cục cũ (classic) chỉ còn cho slide đã có từ trước.
      return emptyLayoutConfig("image");
    case "quiz":
      return { question: "", options: [{ text: "", correct: true }, { text: "" }] };
    case "poll":
      return { question: "", options: [{ text: "" }, { text: "" }] };
    case "word_cloud":
      return { prompt: "" };
    case "collaborate_board":
      return { prompt: "", mode: "free", allowViewOthers: true, blockPaste: false };
    case "whiteboard":
      return { title: "" };
  }
}

export default function LiveDeckEditor({ deckId, initialDeck }: { deckId: string; initialDeck?: Deck }) {
  const router = useRouter();
  // initialDeck do server component nạp sẵn → có nội dung ngay ở lần vẽ đầu,
  // không còn chờ JS tải xong rồi mới gọi API (thác nước "Đang tải...").
  const [deck, setDeck] = useState<Deck | null>(initialDeck ?? null);
  const [titleDraft, setTitleDraft] = useState("");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [slidesOpen, setSlidesOpen] = useState(false);
  // Desktop: cột cài đặt gấp/mở được để nhường chỗ cho slide (nhớ lựa chọn).
  const [railCollapsed, setRailCollapsed] = useState(false);
  useEffect(() => {
    try {
      setRailCollapsed(localStorage.getItem("limio-live.settings-rail-collapsed") === "1");
    } catch {
      /* localStorage bị chặn — dùng mặc định */
    }
  }, []);
  const [editorZoom, setEditorZoom] = useState(1);
  useEffect(() => {
    try {
      const v = parseFloat(localStorage.getItem("limio-live.editor-zoom") ?? "");
      if (v >= 0.5 && v <= 2) setEditorZoom(v);
    } catch {
      /* mặc định 100% */
    }
  }, []);
  const setZoomLevel = (z: number) => {
    const next = Math.min(2, Math.max(0.5, Math.round(z * 10) / 10));
    setEditorZoom(next);
    try {
      localStorage.setItem("limio-live.editor-zoom", String(next));
    } catch {
      /* không lưu được thì thôi */
    }
  };
  const [slidesCollapsed, setSlidesCollapsed] = useState(false);
  useEffect(() => {
    try {
      setSlidesCollapsed(localStorage.getItem("limio-live.slides-rail-collapsed") === "1");
    } catch {
      /* mặc định */
    }
  }, []);
  const toggleSlidesRail = (collapsed: boolean) => {
    setSlidesCollapsed(collapsed);
    try {
      localStorage.setItem("limio-live.slides-rail-collapsed", collapsed ? "1" : "0");
    } catch {
      /* không lưu được thì thôi */
    }
  };
  const toggleRail = (collapsed: boolean) => {
    setRailCollapsed(collapsed);
    try {
      localStorage.setItem("limio-live.settings-rail-collapsed", collapsed ? "1" : "0");
    } catch {
      /* không lưu được thì thôi */
    }
  };
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);
  // Trạng thái lưu hiển thị cho GV đỡ lo: "Đang lưu…" (còn yêu cầu đang bay), "Chưa lưu" (đã gõ
  // mà chưa rời ô/chưa gửi), "Đã lưu". Nút Lưu / Ctrl+S ép ghi ngay (blur ô đang gõ → onBlur commit).
  const pendingRef = useRef(0);
  const lastInputRef = useRef(0);
  const [pending, setPending] = useState(0);
  const [dirty, setDirty] = useState(false);
  const trackSave = async <T,>(fn: () => Promise<T>): Promise<T> => {
    pendingRef.current += 1;
    setPending(pendingRef.current);
    try {
      return await fn();
    } finally {
      pendingRef.current -= 1;
      setPending(pendingRef.current);
    }
  };
  const flushSaves = async () => {
    (document.activeElement as HTMLElement | null)?.blur?.();
    await new Promise((r) => setTimeout(r, 60));
    while (pendingRef.current > 0) await new Promise((r) => setTimeout(r, 50));
  };
  const handleManualSave = async () => {
    await flushSaves();
    setDirty(false);
    setLastSavedAt(new Date());
    toast.success("Đã lưu bài giảng");
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        handleManualSave();
      }
    };
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (dirty || pendingRef.current > 0) e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("beforeunload", onBeforeUnload);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dirty]);
  const [selectedSlideId, setSelectedSlideId] = useState<string | null>(initialDeck?.slides[0]?.id ?? null);
  // Cửa sổ sửa slide (bố cục mới). Giữ ở đây để ‹ › sang slide khác mà cửa sổ không đóng mở lại.
  const [editOpen, setEditOpen] = useState(false);
  const [pickingType, setPickingType] = useState(false);
  // Vị trí chèn khi mở hộp chọn loại slide từ nút [+] giữa các slide; null = thêm vào cuối.
  const [insertAt, setInsertAt] = useState<number | null>(null);
  const [importingCourse, setImportingCourse] = useState(false);
  const [pdfProgress, setPdfProgress] = useState<{ current: number; total: number } | null>(null);
  const pdfInputRef = useRef<HTMLInputElement>(null);

  // 3 cột rail-preview-rail cần rộng hơn max-w-6xl mặc định của instructor
  // layout — cùng cơ chế full-bleed với PresentDeck (xem globals.css).
  useEffect(() => {
    document.body.classList.add("limio-live-immersive");
    return () => document.body.classList.remove("limio-live-immersive");
  }, []);

  // Bộ đếm làm mới trình soạn sau khi khôi phục phiên bản (các ô nhập giữ state cục bộ nên phải dựng lại).
  const [restoreRev, setRestoreRev] = useState(0);

  const load = async () => {
    const res = await fetch(apiUrl(`/api/instructor/limio-live/decks/${deckId}`));
    if (!res.ok) { toast.error("Không tải được bài giảng"); return; }
    const data: Deck = await res.json();
    setDeck(data);
    setTitleDraft(data.title);
    setSelectedSlideId((prev) => prev ?? data.slides[0]?.id ?? null);
  };

  useEffect(() => {
    if (initialDeck) {
      setTitleDraft(initialDeck.title);
      return;
    }
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deckId]);

  const handleSaveTitle = async () => {
    if (!deck || !titleDraft.trim() || titleDraft === deck.title) return;
    const res = await trackSave(() =>
      fetch(apiUrl(`/api/instructor/limio-live/decks/${deckId}`), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: titleDraft.trim() }),
      })
    );
    if (!res.ok) { toast.error("Lưu tên thất bại"); return; }
    setDeck((prev) => (prev ? { ...prev, title: titleDraft.trim() } : prev));
    setLastSavedAt(new Date());
  };

  const [brandOpen, setBrandOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [collabOpen, setCollabOpen] = useState(false);
  // Các lần lưu thương hiệu chạy LẦN LƯỢT: hai lần sửa sát nhau mà đến máy chủ đảo thứ tự thì lần cũ sẽ ghi đè lần mới.
  const brandQueue = useRef<Promise<unknown>>(Promise.resolve());
  // Thương hiệu: cập nhật ngay trên màn hình rồi lưu; lỗi thì hoàn lại như đổi giao diện.
  const handleSetBrand = (patch: BrandPatch) => {
    if (!deck) return;
    const prev = { brand: deck.brand ?? null, brandOff: deck.brandOff ?? false, brandTemplate: deck.brandTemplate ?? null };
    setDeck((d) => (d ? { ...d, ...patch } : d));
    brandQueue.current = brandQueue.current.then(async () => {
      const res = await trackSave(() =>
        fetch(apiUrl(`/api/instructor/limio-live/decks/${deckId}`), {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(patch),
        })
      ).catch(() => null);
      if (!res || !res.ok) {
        toast.error("Lưu thương hiệu thất bại");
        setDeck((d) => (d ? { ...d, ...prev } : d));
        return;
      }
      setLastSavedAt(new Date());
    });
  };

  const handleSetTheme = async (theme: string) => {
    if (!deck || deck.theme === theme) return;
    const prev = deck.theme;
    setDeck({ ...deck, theme });
    const res = await trackSave(() =>
      fetch(apiUrl(`/api/instructor/limio-live/decks/${deckId}`), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ theme }),
      })
    );
    if (!res.ok) {
      toast.error("Lưu giao diện thất bại");
      setDeck((d) => (d ? { ...d, theme: prev } : d));
      return;
    }
    setLastSavedAt(new Date());
  };

  // Khung hình của cả bài (menu Giao diện): null = tự động theo hoa văn (docs/tieu-chi/chu-va-hinh-kieu-khung.md, K10).
  const handleSetImageFrame = async (imageFrame: string | null) => {
    if (!deck || (deck.imageFrame ?? null) === imageFrame) return;
    const prev = deck.imageFrame ?? null;
    setDeck({ ...deck, imageFrame });
    const res = await trackSave(() =>
      fetch(apiUrl(`/api/instructor/limio-live/decks/${deckId}`), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageFrame }),
      })
    );
    if (!res.ok) {
      toast.error("Lưu khung hình thất bại");
      setDeck((d) => (d ? { ...d, imageFrame: prev } : d));
      return;
    }
    setLastSavedAt(new Date());
  };

  const handleSetMotif = async (motif: string | null) => {
    if (!deck || (deck.motif ?? null) === motif) return;
    const prev = deck.motif ?? null;
    setDeck({ ...deck, motif });
    const res = await trackSave(() =>
      fetch(apiUrl(`/api/instructor/limio-live/decks/${deckId}`), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ motif }),
      })
    );
    if (!res.ok) {
      toast.error("Lưu hoa văn thất bại");
      setDeck((d) => (d ? { ...d, motif: prev } : d));
      return;
    }
    setLastSavedAt(new Date());
  };

  // Ngôn ngữ của slide: null = nhận lại theo nội dung (máy chủ trả ngôn ngữ vừa nhận được).
  const handleSetLanguage = async (language: string | null) => {
    if (!deck || (deck.language ?? null) === language) return;
    const prev = deck.language ?? null;
    setDeck({ ...deck, language });
    const res = await trackSave(() =>
      fetch(apiUrl(`/api/instructor/limio-live/decks/${deckId}`), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ language }),
      })
    );
    if (!res.ok) {
      toast.error("Lưu ngôn ngữ của slide thất bại");
      setDeck((d) => (d ? { ...d, language: prev } : d));
      return;
    }
    const saved = (await res.json().catch(() => null)) as { language?: string | null } | null;
    if (saved && "language" in saved) setDeck((d) => (d ? { ...d, language: saved.language ?? null } : d));
    setLastSavedAt(new Date());
  };

  // 3 nút giống thanh Slide Show của PowerPoint:
  //  - Từ đầu / Từ slide hiện tại: vào fullscreen NGAY trong cú click rồi điều
  //    hướng SPA (fullscreen sống sót qua điều hướng client) — không ghi chú.
  //  - Presenter view: mở cửa sổ màn chiếu (popup, gọi đồng bộ trong click) rồi
  //    vào trang presenter — có ghi chú, không fullscreen.
  const startSlideshow = async (from: "start" | "current") => {
    try {
      await document.documentElement.requestFullscreen();
    } catch {
      /* bị chặn — trang trình chiếu sẽ gợi ý bấm để fullscreen */
    }
    await flushSaves();
    const fromParam = from === "current" && selectedSlideId ? selectedSlideId : "start";
    router.push(`/instructor/limio-live/${deckId}/present?mode=slideshow&from=${fromParam}`);
  };

  // Có màn hình mở rộng + đã cho quyền "Quản lý cửa sổ" (Chrome/Edge): làm như PowerPoint —
  // tab này lên fullscreen ở máy chiếu thành màn chiếu, presenter view mở cửa sổ mới ở
  // màn hình laptop. Còn lại (Safari/Firefox, mirror, chưa cho quyền) giữ cách cũ. Chưa cho quyền thì menu
  // Trình chiếu có dòng "Cho phép" xin quyền riêng (xem PlayMenu).
  const projector = useProjectorStatus();
  const handleAllowProjector = async () => {
    const next = await requestProjectorPermission();
    if (next === "ready") toast.success("Đã cho phép. Từ giờ Presenter view tự đưa màn chiếu sang màn hình thứ hai.");
  };
  const handleStartPresenterView = async () => {
    const presenterWin = startPresenterOnProjector();
    if (presenterWin === "blocked") return;
    if (presenterWin) {
      await flushSaves();
      presenterWin.location.replace(presenterUrl(deckId, "start"));
      router.push(audienceUrl(deckId));
      return;
    }
    openAudienceWindow(deckId);
    await flushSaves();
    router.push(`/instructor/limio-live/${deckId}/present?from=start`);
  };

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  const handleDragEnd = async (e: DragEndEvent) => {
    if (!deck) return;
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    const oldIdx = deck.slides.findIndex((s) => s.id === active.id);
    const newIdx = deck.slides.findIndex((s) => s.id === over.id);
    if (oldIdx < 0 || newIdx < 0) return;
    const nextSlides = arrayMove(deck.slides, oldIdx, newIdx);
    setDeck({ ...deck, slides: nextSlides });
    const res = await fetch(apiUrl(`/api/instructor/limio-live/decks/${deckId}/slides/reorder`), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderedSlideIds: nextSlides.map((s) => s.id) }),
    });
    if (!res.ok) {
      toast.error("Sắp xếp thất bại — đã rollback");
      load();
    } else {
      setLastSavedAt(new Date());
    }
  };

  const handleAddSlide = async (choice: SlideChoice) => {
    setPickingType(false);
    const at = insertAt;
    setInsertAt(null);
    const type: SlideType = choice.type;
    // Slide nội dung theo tài nguyên: nhớ loại đã chọn ở `resourceKind` (chưa có payload hợp lệ nên
    // chưa thể ghi vào `resource` — server validate payload đầy đủ); editor mở đúng form nhập.
    const config =
      choice.type === "content" && choice.resourceKind
        ? { title: "", subtitle: "", bullets: [], resourceKind: choice.resourceKind }
        : choice.type === "collaborate_board" && choice.mode === "drawing"
          ? { ...defaultConfigFor(type), mode: "drawing" }
          : defaultConfigFor(type);
    const res = await fetch(apiUrl(`/api/instructor/limio-live/decks/${deckId}/slides`), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type, config, ...(at !== null ? { insertAt: at } : {}) }),
    });
    if (!res.ok) { toast.error("Thêm slide thất bại"); return; }
    const slide: Slide = await res.json();
    setDeck((prev) => {
      if (!prev) return prev;
      const pos = at !== null && at < prev.slides.length ? at : prev.slides.length;
      return { ...prev, slides: [...prev.slides.slice(0, pos), slide, ...prev.slides.slice(pos)] };
    });
    setSelectedSlideId(slide.id);
    setLastSavedAt(new Date());
  };

  // PDF được rasterize thành ảnh ngay trên client (pdfjs-dist) — cùng cơ chế
  // với Whiteboard.tsx — rồi mỗi trang upload thành 1 slide content full-bleed.
  const handlePdfFileSelected = async (file: File) => {
    setPickingType(false);
    if (file.type !== "application/pdf") {
      toast.error("Chỉ nhận file PDF");
      return;
    }
    if (file.size > MAX_PDF_MB * 1024 * 1024) {
      toast.error(`File quá lớn — tối đa ${MAX_PDF_MB}MB`);
      return;
    }

    setPdfProgress({ current: 0, total: 0 });
    try {
      const pdfjs = await import("pdfjs-dist");
      pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
      const buf = await file.arrayBuffer();
      const doc = await pdfjs.getDocument({ data: buf }).promise;

      if (doc.numPages > MAX_PDF_PAGES) {
        toast.error(`PDF có ${doc.numPages} trang — tối đa ${MAX_PDF_PAGES} trang`);
        setPdfProgress(null);
        return;
      }

      const imageUrls: string[] = [];
      for (let i = 1; i <= doc.numPages; i++) {
        setPdfProgress({ current: i, total: doc.numPages });
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const pdfPage: any = await doc.getPage(i);
        const viewport = pdfPage.getViewport({ scale: 2 });
        const canvas = document.createElement("canvas");
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        const ctx = canvas.getContext("2d")!;
        await pdfPage.render({ canvasContext: ctx, viewport }).promise;
        const blob = await new Promise<Blob>((resolve, reject) => {
          canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob_failed"))), "image/png");
        });

        const form = new FormData();
        form.append("file", blob, `page-${i}.png`);
        const uploadRes = await fetch(apiUrl("/api/instructor/limio-live/slide-images"), {
          method: "POST",
          body: form,
        });
        if (!uploadRes.ok) {
          const limitMsg = planLimitMessage(await uploadRes.json().catch(() => null));
          if (limitMsg) {
            toastPlanLimit(limitMsg);
            return;
          }
          throw new Error("upload_failed");
        }
        const uploaded = await uploadRes.json();
        imageUrls.push(uploaded.url);
      }

      const res = await fetch(apiUrl(`/api/instructor/limio-live/decks/${deckId}/slides/import-pdf`), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageUrls }),
      });
      if (!res.ok) { toast.error("Tạo slide từ PDF thất bại"); return; }
      const { slides } = (await res.json()) as { slides: Slide[] };
      setDeck((prev) => (prev ? { ...prev, slides: [...prev.slides, ...slides] } : prev));
      setSelectedSlideId(slides[0]?.id ?? null);
      setLastSavedAt(new Date());
      toast.success(`Đã nhập ${slides.length} slide từ PDF`);
    } catch {
      toast.error("Lỗi xử lý PDF — thử lại hoặc tách thành ảnh riêng");
    } finally {
      setPdfProgress(null);
    }
  };

  const handleDeleteSlide = async (slideId: string) => {
    if (!confirm("Xoá slide này?")) return;
    const res = await fetch(apiUrl(`/api/instructor/limio-live/decks/${deckId}/slides/${slideId}`), {
      method: "DELETE",
    });
    if (!res.ok) { toast.error("Xoá thất bại"); return; }
    setDeck((prev) => {
      if (!prev) return prev;
      const nextSlides = prev.slides.filter((s) => s.id !== slideId);
      if (selectedSlideId === slideId) {
        setSelectedSlideId(nextSlides[0]?.id ?? null);
      }
      return { ...prev, slides: nextSlides };
    });
    setLastSavedAt(new Date());
  };

  // Tách một slide quá dài thành hai: cập nhật slide hiện tại, thêm slide mới rồi đặt ngay sau nó.
  /**
   * Thay slide bằng `first` và chèn `second` ngay sau. `aiAction`: slide đầu là đề xuất AI giảng viên đã chấp nhận
   * (vẽ lại biểu đồ từ hình): ghi như chấp nhận đề xuất AI và giữ chọn slide đầu thay vì slide mới.
   */
  const handleSplitSlide = async (slideId: string, first: Record<string, any>, second: Record<string, any>, opts: { aiAction?: string } = {}) => {
    if (!deck) return;
    await flushSaves();
    // Hiện ngay slide đầu đã đổi (vd biểu đồ thay hình), không để cửa sổ sửa còn nội dung cũ trong lúc chờ máy chủ.
    setDeck((prev) => (prev ? { ...prev, slides: prev.slides.map((s) => (s.id === slideId ? { ...s, config: first } : s)) } : prev));
    const patchRes = await fetch(apiUrl(`/api/instructor/limio-live/decks/${deckId}/slides/${slideId}`), {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ config: first, ...(opts.aiAction ? { source: "ai", aiAction: opts.aiAction } : {}) }),
    });
    const addRes = patchRes.ok
      ? await fetch(apiUrl(`/api/instructor/limio-live/decks/${deckId}/slides`), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ type: "content", config: second }),
        })
      : null;
    if (!patchRes.ok || !addRes?.ok) {
      toast.error("Tách slide thất bại");
      load();
      return;
    }
    const created: Slide = await addRes.json();
    const ids = deck.slides.map((s) => s.id);
    ids.splice(ids.indexOf(slideId) + 1, 0, created.id);
    const orderRes = await fetch(apiUrl(`/api/instructor/limio-live/decks/${deckId}/slides/reorder`), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderedSlideIds: ids }),
    });
    if (!orderRes.ok) toast.error("Đã tách nhưng chưa đặt đúng thứ tự — hãy kéo slide mới lên sau slide gốc");
    await load();
    setSelectedSlideId(opts.aiAction ? slideId : created.id);
  };

  const handleSaveSlide = async (
    slideId: string,
    patch: { config?: Record<string, any>; timerSeconds?: number | null; type?: SlideType; source?: "ai" | "manual"; aiAction?: string },
  ) => {
    // Lạc quan: cập nhật giao diện ngay (thanh thumb, preview), server xác nhận
    // sau; lỗi thì nạp lại từ server để không lệch dữ liệu.
    const { source: _source, aiAction: _aiAction, ...local } = patch;
    setDeck((prev) =>
      prev ? { ...prev, slides: prev.slides.map((s) => (s.id === slideId ? { ...s, ...local } : s)) } : prev
    );
    const startedAt = Date.now();
    await trackSave(async () => {
      const res = await fetch(apiUrl(`/api/instructor/limio-live/decks/${deckId}/slides/${slideId}`), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (!res.ok) { toast.error("Lưu thất bại"); load(); return; }
      const saved: Slide = await res.json();
      setDeck((prev) => (prev ? { ...prev, slides: prev.slides.map((s) => (s.id === saved.id ? saved : s)) } : prev));
      setLastSavedAt(new Date());
      if (lastInputRef.current <= startedAt) setDirty(false);
    });
  };

  if (!deck) return <p className="text-sm text-muted">Đang tải...</p>;

  const selectedSlide = deck.slides.find((s) => s.id === selectedSlideId) ?? null;
  // Thương hiệu thực sự áp cho bài: riêng của bài, của trường (theo mẫu đã chọn) hoặc không có.
  const effBrand = deckEffectiveBrand(deck);
  // ‹ › trong cửa sổ sửa: sang slide kế bên; nếu slide đó dùng trình sửa riêng (quiz, bảng...) thì đóng cửa sổ.
  const goAdjacent = (delta: -1 | 1) => {
    if (!selectedSlideId) return;
    const t = adjacentSlide(deck.slides, selectedSlideId, delta);
    if (!t) return;
    setSelectedSlideId(t.id);
    if (!t.layoutSlide) setEditOpen(false);
  };
  // Slide đang chọn không còn dùng trình sửa bố cục (đổi sang quiz, bị xoá...) thì đóng cửa sổ, kẻo mở lại ở slide sau.
  useEffect(() => {
    if (editOpen && !(selectedSlide && selectedSlide.type === "content" && isLayoutSlide(selectedSlide.config))) setEditOpen(false);
  }, [editOpen, selectedSlide]);
  const slideIndex = selectedSlideId ? deck.slides.findIndex((s) => s.id === selectedSlideId) : -1;
  const stageLayout = !!selectedSlide && selectedSlide.type === "content" && isLayoutSlide(selectedSlide.config);
  const slideNav = {
    index: Math.max(0, slideIndex),
    total: deck.slides.length,
    onPrev: selectedSlideId && adjacentSlide(deck.slides, selectedSlideId, -1) ? () => goAdjacent(-1) : null,
    onNext: selectedSlideId && adjacentSlide(deck.slides, selectedSlideId, 1) ? () => goAdjacent(1) : null,
  };

  return (
    <LiveBrandProvider brand={effBrand}>
    <LiveLangProvider lang={deck.language}>
    <LiveMotifProvider deckId={deckId} motif={deck.motif} imageFrame={deck.imageFrame} slides={deck.slides}>
    <div
      className="flex h-[calc(100vh-4rem)] flex-col overflow-hidden"
      onInput={() => {
        lastInputRef.current = Date.now();
        setDirty(true);
      }}
    >
      {/* Header: quay về, tên bài (chiếm phần còn lại), trạng thái lưu; nút phụ không viền cùng cao; Trình chiếu kèm menu. */}
      <div className="flex h-16 flex-shrink-0 items-center gap-1.5 border-b border-token bg-[rgb(var(--surface))] px-2 sm:gap-2 sm:px-4">
        <Link
          href="/instructor/limio-live"
          title="Về danh sách Limio-Live"
          aria-label="Về danh sách Limio-Live"
          className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-muted transition hover:bg-[rgb(var(--surface-muted))] hover:text-[rgb(var(--text))]"
        >
          <ChevronLeft size={20} />
        </Link>
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          <input
            value={titleDraft}
            onChange={(e) => setTitleDraft(e.target.value)}
            onBlur={handleSaveTitle}
            onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
            aria-label="Tên bài giảng"
            title={titleDraft}
            className="w-full min-w-0 max-w-[560px] truncate rounded-lg border border-transparent bg-transparent px-2 py-1.5 text-base font-bold transition hover:border-token focus:border-brand-600 focus:bg-[rgb(var(--surface))] focus:outline-none"
          />
          <button
            onClick={handleManualSave}
            disabled={pending > 0}
            title="Lưu ngay (Ctrl/Cmd + S); mọi thay đổi cũng tự lưu khi bạn rời ô nhập"
            className={`flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-1.5 py-1 text-xs transition ${
              dirty && pending === 0
                ? "font-semibold text-amber-800 hover:bg-amber-50 dark:text-amber-300 dark:hover:bg-amber-900/20"
                : "text-faint hover:bg-[rgb(var(--surface-muted))] hover:text-muted"
            }`}
          >
            {pending > 0 ? (
              <>
                <Loader2 size={13} className="animate-spin" /> <span className="hidden sm:inline">Đang lưu…</span>
              </>
            ) : dirty ? (
              <>
                <Save size={13} /> <span className="hidden sm:inline">Chưa lưu · Lưu ngay</span>
              </>
            ) : (
              <>
                <Check size={13} />
                <span className="hidden sm:inline">
                  {lastSavedAt ? `Đã lưu ${lastSavedAt.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}` : "Đã lưu"}
                </span>
              </>
            )}
          </button>
        </div>
        <Link
          href={`/instructor/limio-live/${deckId}/history`}
          title="Lịch sử tương tác: kết quả vote, word cloud, Padlet và whiteboard của các lượt đã trình chiếu"
          aria-label="Lịch sử tương tác"
          className="hidden h-9 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-sm font-semibold text-muted transition hover:bg-[rgb(var(--surface-muted))] hover:text-[rgb(var(--text))] sm:flex"
        >
          <History size={17} /> <span className="hidden xl:inline">Lịch sử</span>
        </Link>
        <button
          type="button"
          onClick={() => setCollabOpen(true)}
          title={deck.role === "collaborator" ? "Bạn là đồng giảng viên của bài giảng này" : "Thêm đồng giảng viên cùng soạn và chiếu bài giảng này"}
          aria-label="Đồng giảng viên"
          className="hidden h-9 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-sm font-semibold text-muted transition hover:bg-[rgb(var(--surface-muted))] hover:text-[rgb(var(--text))] sm:flex"
        >
          <Users size={17} />
          <span className="hidden xl:inline">Đồng giảng viên</span>
        </button>
        {deck.role !== "collaborator" && (
        <button
          type="button"
          onClick={() => setShareOpen(true)}
          title="Link xem chỉ đọc cho người khác, kèm tải PDF"
          aria-label={deck.shareCode ? "Đang chia sẻ" : "Chia sẻ"}
          className="hidden h-9 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-sm font-semibold text-muted transition hover:bg-[rgb(var(--surface-muted))] hover:text-[rgb(var(--text))] sm:flex"
        >
          <Share2 size={17} className={deck.shareCode ? "text-brand-600" : undefined} />
          <span className="hidden xl:inline">{deck.shareCode ? "Đang chia sẻ" : "Chia sẻ"}</span>
        </button>
        )}
        <ThemePicker
          value={deck.theme ?? "white"}
          onChange={handleSetTheme}
          motif={{ value: deck.motif ?? null, auto: deckAutoMotif(deckId), onChange: handleSetMotif }}
          language={{ value: deck.language ?? null, onChange: handleSetLanguage }}
          imageFrame={{
            value: deck.imageFrame ?? null,
            auto: autoImageFrame(isMotifId(deck.motif) ? deck.motif : deckAutoMotif(deckId)),
            onChange: handleSetImageFrame,
          }}
          brand={{
            color: effBrand?.colors?.primary ?? null,
            logoUrl: effBrand?.logoUrl ?? null,
            title: deck.brandOff
              ? "Không dùng logo và màu thương hiệu"
              : deck.brand
                ? "Thương hiệu riêng của bài giảng"
                : deck.org
                  ? deck.org.name
                  : "Chưa đặt logo và màu thương hiệu",
            detail: deck.brandOff
              ? "Slide hiện đúng theo kiểu slide đã chọn."
              : deck.brand
                ? "Logo và màu chỉ áp cho bài giảng này."
                : deck.org
                  ? "Đang dùng logo và màu của trường."
                  : "Thêm logo và màu nhấn cho slide.",
            onEdit: () => setBrandOpen(true),
          }}
        />
        <span className="mx-1 hidden h-6 w-px shrink-0 bg-[rgb(var(--border))] sm:block" aria-hidden />
        <PlayMenu
          onStart={() => startSlideshow("start")}
          onCurrent={selectedSlideId ? () => startSlideshow("current") : null}
          onPresenter={handleStartPresenterView}
          projector={projector}
          onAllowProjector={handleAllowProjector}
        />
      </div>
      {isTopicSource(resolveSourceKind(deck.sourceKind)) && (
        <div className="flex-shrink-0 border-b border-token bg-[rgb(var(--surface))] px-3 py-1.5 sm:px-6">
          <TopicSourceNotice
            compact
            sourceKind={resolveSourceKind(deck.sourceKind)}
            webRefs={Array.isArray(deck.sourceRefs) ? deck.sourceRefs : deck.sourceRefs == null ? null : []}
          />
        </div>
      )}

      <div className="relative flex min-h-0 flex-1">
        {/* Left rail — slide list */}
        {slidesOpen && (
          <div className="fixed inset-0 z-30 animate-overlay-in bg-black/30 lg:hidden" onClick={() => setSlidesOpen(false)} aria-hidden />
        )}
        <button
          onClick={() => setSlidesOpen(true)}
          className="fixed bottom-4 left-20 z-20 flex items-center gap-1.5 rounded-full bg-[rgb(var(--surface))] px-4 py-2.5 text-sm font-semibold shadow-lg ring-1 ring-black/10 lg:hidden"
        >
          Slide ({deck.slides.length})
        </button>
        <div
          className={`fixed bottom-0 left-0 top-16 z-40 w-56 max-w-[85vw] flex-shrink-0 overflow-y-auto border-r border-token bg-[rgb(var(--surface-muted))] p-3 shadow-2xl transition-transform duration-200 lg:static lg:z-auto lg:max-w-none lg:translate-x-0 lg:shadow-none ${
            slidesOpen ? "translate-x-0" : "-translate-x-full"
          } lg:transition-[width,padding] lg:duration-300 lg:ease-[cubic-bezier(0.2,0.8,0.2,1)] lg:overflow-x-hidden ${slidesCollapsed ? "lg:w-[60px] lg:px-2" : "lg:w-56"}`}
        >
          <input
            ref={pdfInputRef}
            type="file"
            accept="application/pdf"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) handlePdfFileSelected(file);
            }}
          />

          {slidesCollapsed && (
            <PanelToggle
              side="left"
              collapsed
              onClick={() => toggleSlidesRail(false)}
              label="Mở rộng danh sách slide"
              className="mx-auto mb-2 hidden lg:flex"
            />
          )}
          {pdfProgress ? (
            <div className="mb-3.5 rounded-xl border border-token bg-[rgb(var(--surface))] p-3 text-center text-xs text-muted">
              Đang xử lý PDF...{" "}
              {pdfProgress.total > 0 && `trang ${pdfProgress.current}/${pdfProgress.total}`}
            </div>
          ) : (
            <div className="mb-3 flex items-center gap-1.5">
              <button
                onClick={() => {
                  if (slidesCollapsed) toggleSlidesRail(false);
                  setInsertAt(null);
                  setPickingType(true);
                }}
                title="Thêm slide"
                className="btn-secondary flex flex-1 items-center justify-center gap-1.5"
              >
                <Plus size={15} />
                <span className={slidesCollapsed ? "lg:hidden" : ""}>Thêm slide</span>
              </button>
              <PanelToggle
                side="left"
                collapsed={false}
                onClick={() => toggleSlidesRail(true)}
                label="Thu gọn danh sách slide"
                className={`hidden lg:flex ${slidesCollapsed ? "lg:hidden" : ""}`}
              />
            </div>
          )}

          {deck.slides.length === 0 ? (
            <p className="px-1 text-xs text-muted">Chưa có slide nào.</p>
          ) : (
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
              <SortableContext items={deck.slides.map((s) => s.id)} strategy={verticalListSortingStrategy}>
                {deck.slides.map((slide, idx) => (
                  <Fragment key={slide.id}>
                  <InsertGap
                    label={insertGapLabel(idx, deck.slides.length)}
                    onInsert={() => {
                      setInsertAt(idx);
                      setPickingType(true);
                    }}
                  />
                  <SlideThumb
                    slide={slide}
                    index={idx}
                    isActive={slide.id === selectedSlideId}
                    collapsed={slidesCollapsed}
                    onSelect={() => {
                      setSelectedSlideId(slide.id);
                      setSlidesOpen(false);
                    }}
                    onToggleHidden={() =>
                      handleSaveSlide(slide.id, { config: { ...slide.config, hidden: !slide.config?.hidden } })
                    }
                    onDelete={() => handleDeleteSlide(slide.id)}
                  />
                  </Fragment>
                ))}
                <InsertGap
                  label={insertGapLabel(deck.slides.length, deck.slides.length)}
                  onInsert={() => {
                    setInsertAt(null);
                    setPickingType(true);
                  }}
                />
              </SortableContext>
            </DndContext>
          )}
        </div>

        {pickingType && (
          <SlideTypePicker
            onPick={handleAddSlide}
            onImportPdf={() => {
              setPickingType(false);
              pdfInputRef.current?.click();
            }}
            onImportCourse={() => {
              setPickingType(false);
              setImportingCourse(true);
            }}
            onClose={() => {
              setPickingType(false);
              setInsertAt(null);
            }}
            pdfLimit={`Tối đa ${MAX_PDF_PAGES} trang, ${MAX_PDF_MB}MB`}
            pdfNote={`Mỗi trang PDF → 1 slide riêng, nối vào cuối bài giảng. Tối đa ${MAX_PDF_PAGES} trang, ${MAX_PDF_MB}MB.`}
          />
        )}

        {importingCourse && (
          <ImportFromCourseDialog
            deckId={deckId}
            onClose={() => setImportingCourse(false)}
            onImported={(newSlides) => {
              const added = newSlides as Slide[];
              setImportingCourse(false);
              setDeck((prev) => (prev ? { ...prev, slides: [...prev.slides, ...added] } : prev));
              setSelectedSlideId(added[0]?.id ?? null);
              setLastSavedAt(new Date());
            }}
          />
        )}

        {/* Center — live WYSIWYG preview */}
        <div className="relative flex min-w-0 flex-1 flex-col">
          <div className={stageLayout ? "flex min-h-0 flex-1 flex-col p-3 pb-20 lg:p-4 lg:pb-16" : "flex flex-1 overflow-y-auto p-8 pb-20"}>
            {selectedSlide ? (
              // Slide bố cục: khung xem trước chiếm trọn vùng giữa (không thẻ bọc, không đệm), thu phóng do chính khung xử lý.
              <div
                key={`${selectedSlide.id}:${restoreRev}`}
                className={
                  stageLayout
                    ? "relative flex min-h-0 w-full flex-1 flex-col"
                    : `relative m-auto box-border flex min-h-[518px] w-full max-w-[920px] flex-col rounded-[20px] p-12 text-[#20241F] shadow-[0_12px_32px_rgba(32,36,31,0.10)] ${
                        selectedSlide.timerSeconds != null ? "pb-28" : ""
                      }`
                }
                style={stageLayout ? undefined : { background: brandFrameBackground(effBrand, false) ?? slideBgFor(deck.theme, false), zoom: editorZoom }}
              >
                <SlideCenterEditor
                  slide={selectedSlide}
                  themeId={deck.theme}
                  deckId={deckId}
                  sourceKind={deck.sourceKind ?? null}
                  onApplyProposal={(p, action) =>
                    handleSaveSlide(selectedSlide.id, { config: p.config, type: p.type, source: "ai", aiAction: action })
                  }
                  onSplit={(a, b, opts) => handleSplitSlide(selectedSlide.id, a, b, opts)}
                  onSave={(patch) => handleSaveSlide(selectedSlide.id, patch)}
                  editOpen={editOpen}
                  onEditOpenChange={setEditOpen}
                  nav={slideNav}
                  zoom={editorZoom}
                />
                {selectedSlide.timerSeconds != null && (
                  <TimerSticker seconds={selectedSlide.timerSeconds} />
                )}
              </div>
            ) : (
              <p className="m-auto text-sm text-muted">Chưa có slide nào — bấm "+ Thêm slide" bên trái.</p>
            )}
          </div>
          {selectedSlide && (
            <div className="absolute bottom-20 left-1/2 flex -translate-x-1/2 items-center gap-0.5 rounded-full border border-token bg-[rgb(var(--surface))] p-1 shadow-lg lg:bottom-4">
              {/* Xem nhanh slide trước / sau mà không phải quay sang dải slide bên trái. */}
              <button
                onClick={() => slideNav.onPrev?.()}
                disabled={!slideNav.onPrev}
                className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-[rgb(var(--surface-muted))] disabled:opacity-30"
                aria-label="Slide trước"
                title="Slide trước"
              >
                <ChevronLeft size={18} />
              </button>
              <span className="min-w-[3.5rem] text-center text-xs font-semibold tabular-nums" aria-live="polite">
                {slideNav.index + 1} / {slideNav.total}
              </span>
              <button
                onClick={() => slideNav.onNext?.()}
                disabled={!slideNav.onNext}
                className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-[rgb(var(--surface-muted))] disabled:opacity-30"
                aria-label="Slide sau"
                title="Slide sau"
              >
                <ChevronRight size={18} />
              </button>
              <span className="mx-1 h-5 w-px bg-[rgb(var(--border))]" aria-hidden />
              <button
                onClick={() => setZoomLevel(editorZoom - 0.1)}
                disabled={editorZoom <= 0.5}
                className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-[rgb(var(--surface-muted))] disabled:opacity-30"
                aria-label="Thu nhỏ"
                title="Thu nhỏ"
              >
                <ZoomOut size={16} />
              </button>
              <button
                onClick={() => setZoomLevel(1)}
                className="min-w-[3rem] rounded-full px-1 text-center text-xs font-semibold tabular-nums hover:bg-[rgb(var(--surface-muted))]"
                title="Về 100%"
              >
                {Math.round(editorZoom * 100)}%
              </button>
              <button
                onClick={() => setZoomLevel(editorZoom + 0.1)}
                disabled={editorZoom >= 2}
                className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-[rgb(var(--surface-muted))] disabled:opacity-30"
                aria-label="Phóng to"
                title="Phóng to"
              >
                <ZoomIn size={16} />
              </button>
            </div>
          )}
        </div>

        {/* Right rail — type legend + settings */}
        {selectedSlide && railCollapsed && (
          <PanelToggle
            side="right"
            collapsed
            onClick={() => toggleRail(false)}
            label="Mở cột cài đặt"
            className="absolute right-5 top-5 z-10 hidden lg:flex"
          />
        )}
        {selectedSlide && (
          <>
          {/* Dưới lg cột phải thành ngăn kéo: mặc định gấp, bấm nút nổi để kéo ra. */}
          {settingsOpen && (
            <div className="fixed inset-0 z-30 animate-overlay-in bg-black/30 lg:hidden" onClick={() => setSettingsOpen(false)} aria-hidden />
          )}
          <button
            onClick={() => {
              setSettingsOpen(true);
              toggleRail(false);
            }}
            className="fixed bottom-4 right-4 z-20 flex items-center gap-1.5 rounded-full bg-[rgb(var(--surface))] px-4 py-2.5 text-sm font-semibold shadow-lg ring-1 ring-black/10 lg:hidden"
          >
            <SlidersHorizontal size={15} /> Cài đặt
          </button>
          <div
            className={`fixed bottom-0 right-0 top-16 z-40 w-[300px] max-w-[88vw] flex-shrink-0 overflow-y-auto border-l border-token bg-[rgb(var(--surface))] p-5 shadow-2xl transition-transform duration-200 lg:static lg:z-auto lg:max-w-none lg:translate-x-0 lg:shadow-none ${
              settingsOpen ? "translate-x-0" : "translate-x-full"
            } lg:overflow-x-hidden lg:transition-[width,padding,opacity,visibility] lg:duration-300 lg:ease-[cubic-bezier(0.2,0.8,0.2,1)] ${
              railCollapsed ? "lg:pointer-events-none lg:invisible lg:w-0 lg:border-l-0 lg:p-0 lg:opacity-0" : "lg:w-[300px]"
            }`}
          >
            <div className="lg:w-[260px]">
            <div className="mb-4 flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wide text-faint">Cài đặt slide</span>
              <PanelToggle
                side="right"
                collapsed={false}
                onClick={() => {
                  setSettingsOpen(false);
                  toggleRail(true);
                }}
                label="Gấp gọn cột cài đặt"
              />
            </div>
            {(() => {
              const meta = slideMeta(selectedSlide);
              const Icon = meta.icon;
              const idx = deck.slides.findIndex((sl) => sl.id === selectedSlide.id);
              return (
                <div className="mb-5 flex items-center gap-3">
                  <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${meta.badge}`}>
                    <Icon size={20} />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-faint">Slide {idx + 1}</p>
                    <p className="truncate text-[15px] font-bold leading-tight">{meta.label}</p>
                  </div>
                </div>
              );
            })()}
            <SettingsPanel
              key={`${selectedSlide.id}:${restoreRev}`}
              slide={selectedSlide}
              onSave={(patch) => handleSaveSlide(selectedSlide.id, patch)}
            />
            <SlideVersions
              key={`v:${selectedSlide.id}`}
              deckId={deckId}
              slide={selectedSlide}
              onRestored={async () => {
                await load();
                setRestoreRev((n) => n + 1);
              }}
            />

            <button
              onClick={() => handleDeleteSlide(selectedSlide.id)}
              className="mt-6 flex w-full items-center justify-center gap-1.5 rounded-xl border border-red-200 px-3 py-2 text-xs font-semibold text-red-600 transition hover:bg-red-50 dark:border-red-900/40 dark:hover:bg-red-900/20"
            >
              <Trash2 size={13} /> Xoá slide này
            </button>
            </div>
          </div>
          </>
        )}
      </div>
      {brandOpen && (
        <BrandDialog
          brand={deck.brand}
          brandOff={deck.brandOff ?? false}
          brandTemplate={deck.brandTemplate ?? null}
          org={deck.org ?? null}
          themeId={deck.theme ?? "white"}
          onChange={handleSetBrand}
          onClose={() => setBrandOpen(false)}
        />
      )}
      {collabOpen && <DeckCollaboratorsDialog deckId={deckId} onClose={() => setCollabOpen(false)} onLeft={() => router.push("/instructor/limio-live")} />}
      {shareOpen && (
        <ShareDialog
          deckId={deckId}
          shareCode={deck.shareCode ?? null}
          onChange={(shareCode) => setDeck((d) => (d ? { ...d, shareCode } : d))}
          onClose={() => setShareOpen(false)}
        />
      )}
    </div>
    </LiveMotifProvider>
    </LiveLangProvider>
    </LiveBrandProvider>
  );
}

// ── Left rail thumb ──────────────────────────────────────────────────────

/**
 * Khe giữa hai slide trong danh sách: rê chuột (hoặc Tab tới) thì hiện đường kẻ và nút [+] như PowerPoint, bấm để chèn slide mới
 * vào đúng chỗ này. Vùng nhạy chuột nằm trong khoảng cách 6 px giữa hai hình thu nhỏ; màn cảm ứng luôn hiện nút (mờ).
 */
function InsertGap({ label, onInsert }: { label: string; onInsert: () => void }) {
  return (
    <div className="relative h-0">
      <div className="group/gap absolute inset-x-0 -top-[9px] z-10 flex h-3 items-center">
        <span aria-hidden className="h-0.5 w-full rounded-full bg-brand-500 opacity-0 transition-opacity group-focus-within/gap:opacity-100 group-hover/gap:opacity-100" />
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onInsert();
          }}
          aria-label={label}
          title={label}
          className="absolute left-1/2 top-1/2 flex h-5 w-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-brand-600 text-white opacity-0 shadow ring-2 ring-[rgb(var(--surface))] transition-opacity focus-visible:opacity-100 group-hover/gap:opacity-100 [@media(hover:none)]:opacity-60"
        >
          <Plus size={13} strokeWidth={3} aria-hidden />
        </button>
      </div>
    </div>
  );
}

const SlideThumb = memo(function SlideThumb({
  slide,
  index,
  isActive,
  collapsed,
  onSelect,
  onToggleHidden,
  onDelete,
}: {
  slide: Slide;
  index: number;
  isActive: boolean;
  collapsed: boolean;
  onSelect: () => void;
  onToggleHidden: () => void;
  onDelete: () => void;
}) {
  const hidden = !!slide.config?.hidden;
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: slide.id });
  const meta = slideMeta(slide);
  const Icon = meta.icon;

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.5 : hidden ? 0.55 : 1 }}
      onClick={onSelect}
      title={`${index + 1}. ${meta.label} — ${slideSummary(slide)}`}
      className={`group mb-1.5 flex cursor-pointer items-center gap-2 rounded-xl border bg-[rgb(var(--surface))] p-1.5 transition ${
        collapsed ? "lg:flex-col lg:justify-center lg:gap-0.5 lg:p-1" : ""
      } ${
        isActive
          ? "border-brand-600 shadow-[0_0_0_3px_rgb(163,230,53,0.3)]"
          : "border-token hover:border-brand-300"
      }`}
    >
      <button
        {...attributes}
        {...listeners}
        onClick={(e) => e.stopPropagation()}
        className={`cursor-grab text-xs text-faint active:cursor-grabbing ${collapsed ? "lg:hidden" : ""}`}
        aria-label="Kéo để sắp xếp"
        type="button"
      >
        ⠿
      </button>
      <span className={`relative flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${meta.badge}`}>
        <Icon size={16} />
        {slide.timerSeconds != null && (
          <span className="absolute -right-1 -top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[rgb(var(--surface))] text-faint ring-1 ring-black/10">
            <Clock size={9} />
          </span>
        )}
      </span>
      <div className={`min-w-0 flex-1 ${collapsed ? "lg:hidden" : ""}`}>
        <p className="truncate text-[12.5px] font-medium leading-tight text-[rgb(var(--text))]">{slideSummary(slide)}</p>
        <p className="mt-0.5 text-[10px] font-semibold text-faint">
          {index + 1} · {meta.label}
          {slide.timerSeconds != null && ` · ${Math.round(slide.timerSeconds / 60)}p`}
          {hidden && " · Đã ẩn"}
        </p>
      </div>
      <div className={`flex shrink-0 flex-col gap-0.5 ${collapsed ? "lg:hidden" : ""}`}>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleHidden();
          }}
          className={`rounded p-1 transition hover:bg-[rgb(var(--surface-muted))] ${hidden ? "text-brand-700" : "text-faint opacity-0 focus:opacity-100 group-hover:opacity-100"}`}
          aria-label={hidden ? "Hiện slide khi trình chiếu" : "Ẩn slide khi trình chiếu"}
          title={hidden ? "Đang ẩn — bấm để hiện lại khi trình chiếu" : "Ẩn khỏi lúc trình chiếu"}
        >
          {hidden ? <EyeOff size={13} /> : <Eye size={13} />}
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDelete();
          }}
          className="rounded p-1 text-faint opacity-0 transition hover:bg-red-50 hover:text-red-600 focus:opacity-100 group-hover:opacity-100"
          aria-label="Xoá slide"
          title="Xoá slide"
        >
          <Trash2 size={13} />
        </button>
      </div>
      {collapsed && (
        <span className="hidden text-[10px] font-bold text-faint lg:block" aria-hidden>
          {index + 1}
        </span>
      )}
    </div>
  );
});

/**
 * Nút Trình chiếu kiểu Google Slides: bấm chính là trình chiếu từ đầu; mũi tên mở menu ba cách trình chiếu,
 * mỗi cách một dòng giải thích. Thay khối ba nút cũ vốn cao hơn và chiếm nửa thanh công cụ.
 */
function PlayMenu({
  onStart,
  onCurrent,
  onPresenter,
  projector,
  onAllowProjector,
}: {
  onStart: () => void;
  /** null = chưa chọn slide nào. */
  onCurrent: (() => void) | null;
  onPresenter: () => void;
  projector: ProjectorStatus;
  /** Nút "Cho phép": xin quyền "Quản lý cửa sổ" riêng, trước khi trình chiếu. */
  onAllowProjector: () => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  const items: Array<{ key: string; icon: React.ReactNode; label: string; hint: string; run: (() => void) | null }> = [
    { key: "start", icon: <Play size={15} className="fill-current" />, label: "Từ đầu", hint: "Toàn màn hình, bắt đầu từ slide 1, không hiện Note.", run: onStart },
    { key: "current", icon: <Presentation size={15} />, label: "Từ slide này", hint: "Toàn màn hình, bắt đầu từ slide đang chọn, không hiện Note.", run: onCurrent },
    {
      key: "presenter",
      icon: <MonitorPlay size={15} />,
      label: "Presenter view",
      hint: projector === "ready"
        ? "Màn chiếu tự lên màn hình thứ hai; Note mở ở cửa sổ mới trên màn hình này."
        : "Màn chiếu ở cửa sổ riêng; bạn xem Note ở cửa sổ này.",
      run: onPresenter,
    },
  ];
  return (
    <div ref={ref} className="relative flex shrink-0">
      <button
        type="button"
        onClick={onStart}
        title="Trình chiếu từ slide 1, toàn màn hình"
        className="flex h-9 items-center gap-2 rounded-l-lg bg-brand-600 pl-3 pr-3 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-700 sm:pr-3.5"
      >
        <Play size={15} className="fill-current" /> <span className="hidden sm:inline">Trình chiếu</span>
      </button>
      <button
        type="button"
        aria-label="Cách trình chiếu khác"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="grid h-9 w-8 place-items-center rounded-r-lg border-l border-white/30 bg-brand-600 text-white shadow-sm transition hover:bg-brand-700"
      >
        <ChevronDown size={15} className={`transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div role="menu" aria-label="Trình chiếu" className="absolute right-0 top-full z-50 mt-2 w-[min(300px,92vw)] rounded-2xl border border-token bg-[rgb(var(--surface))] p-1.5 shadow-2xl">
          {items.map((it) => (
            <button
              key={it.key}
              type="button"
              role="menuitem"
              disabled={!it.run}
              onClick={() => {
                setOpen(false);
                it.run?.();
              }}
              className="grid w-full grid-cols-[20px_1fr] gap-x-2.5 rounded-xl px-2.5 py-2 text-left transition hover:bg-[rgb(var(--surface-muted))] disabled:opacity-40"
            >
              <span className="mt-0.5 text-brand-700 dark:text-brand-300">{it.icon}</span>
              <b className="text-sm font-semibold">{it.label}</b>
              <small className="col-start-2 text-xs leading-snug text-muted">{it.hint}</small>
            </button>
          ))}
          {/* Xin quyền riêng, không chen lúc mở cửa sổ: cửa sổ màn chiếu bật lên sẽ che mất hộp hỏi quyền của
              trình duyệt. Menu giữ mở để giảng viên thấy mô tả Presenter view đổi ngay sau khi cho phép. */}
          {projector === "prompt" && (
            <div className="mx-1 mb-1 mt-0.5 rounded-xl bg-[rgb(var(--surface-muted))] px-3 py-2.5 text-xs leading-snug">
              <p>Máy đang nối màn hình thứ hai. Cho phép Limio quản lý cửa sổ để Presenter view tự đưa màn chiếu sang màn hình đó, toàn màn hình.</p>
              <button type="button" onClick={onAllowProjector} className="btn-primary mt-2 px-3 py-1 text-xs">
                Cho phép
              </button>
            </div>
          )}
          {projector === "denied" && (
            <p className="mx-1 mb-1 mt-0.5 rounded-xl bg-[rgb(var(--surface-muted))] px-3 py-2.5 text-xs leading-snug">
              Trình duyệt đang chặn quyền "Quản lý cửa sổ" nên màn chiếu chưa tự sang màn hình thứ hai. Bấm biểu tượng bên trái
              thanh địa chỉ, mở cài đặt trang web, chọn Cho phép ở mục "Quản lý cửa sổ" rồi tải lại trang. Limio cài như ứng dụng
              thì mở cài đặt ứng dụng, chọn "More settings and permissions".
            </p>
          )}
        </div>
      )}
    </div>
  );
}

// ── Center WYSIWYG editor per type ──────────────────────────────────────

function SlideCenterEditor({
  slide,
  themeId,
  deckId,
  onApplyProposal,
  onSplit,
  onSave,
  editOpen,
  onEditOpenChange,
  nav,
  zoom,
  sourceKind,
}: {
  /** Nguồn của bài AI soạn (document | topic | topic_web). */
  sourceKind: string | null;
  zoom: number;
  editOpen: boolean;
  onEditOpenChange: (open: boolean) => void;
  nav: { index: number; total: number; onPrev: (() => void) | null; onNext: (() => void) | null };
  themeId?: string | null;
  deckId: string;
  onApplyProposal: (p: { type: "content" | "quiz"; config: Record<string, any> }, action: string) => void;
  onSplit: (a: Record<string, any>, b: Record<string, any>, opts?: { aiAction?: string }) => void;
  slide: Slide;
  onSave: (patch: { config: Record<string, any> }) => void;
}) {
  const config = slide.config ?? {};

  if (slide.type === "content" && isLayoutSlide(config))
    return (
      <LayoutEditor
        config={config}
        themeId={themeId}
        onSave={onSave}
        deckId={deckId}
        slideId={slide.id}
        onApplyProposal={onApplyProposal}
        onSplit={onSplit}
        open={editOpen}
        onOpenChange={onEditOpenChange}
        nav={nav}
        zoom={zoom}
        sourceKind={sourceKind}
      />
    );
  if (slide.type === "content") return <ContentEditor config={config} onSave={onSave} />;
  if (slide.type === "quiz" || slide.type === "poll")
    return <QuestionEditor type={slide.type} config={config} onSave={onSave} />;
  if (slide.type === "word_cloud") return <WordCloudEditor config={config} onSave={onSave} />;
  if (slide.type === "whiteboard") return <WhiteboardSlideEditor config={config} onSave={onSave} />;
  return <BoardEditor config={config} onSave={onSave} />;
}

// Ô nhập tự giãn theo nội dung (không cuộn trong ô, không chồng lên phần bên
// dưới): đo scrollHeight mỗi lần đổi giá trị.
function AutoTextarea({ value, className, ...rest }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);
  return <textarea ref={ref} value={value} rows={1} className={`${className ?? ""} overflow-hidden`} {...rest} />;
}

const bareInputClass =
  "w-full resize-none border-none bg-transparent p-0 outline-none focus:ring-0 placeholder:text-[#9AA090]";

function ContentEditor({
  config,
  onSave,
}: {
  config: Record<string, any>;
  onSave: (patch: { config: Record<string, any> }) => void;
}) {
  const [title, setTitle] = useState(config.title ?? "");
  const [subtitle, setSubtitle] = useState(config.subtitle ?? "");
  const [bullets, setBullets] = useState<string[]>(config.bullets?.length ? config.bullets : [""]);
  const [imageUrl, setImageUrl] = useState(config.imageUrl ?? "");

  // Slide "Nội dung" có thể chèn 1 tài nguyên kiểu ContentItem của Lesson
  // (video/pdf/markdown/...) thay vì layout tiêu đề+ý+ảnh thường — xem
  // ResourceContent.tsx/ResourceEditor.tsx. Cùng payload shape với
  // contentSchemas.ts (packages/core-lms) để dùng chung validate.
  const [resource, setResource] = useState<{ type: ResourceType; payload: Record<string, any> } | null>(
    config.resource ?? (config.resourceKind ? { type: config.resourceKind as ResourceType, payload: {} } : null)
  );

  // Slide nhập từ PDF (mỗi trang → 1 slide, chỉ có ảnh, không tiêu đề/ý) —
  // hiện full-bleed thay vì layout 2 cột trống một nửa. GV vẫn có thể bấm để
  // quay lại layout thường nếu muốn thêm chú thích.
  const isImportedPage = !config.title && !config.subtitle && !config.bullets?.length && !!config.imageUrl;
  const [showTextFields, setShowTextFields] = useState(!isImportedPage);

  const commit = (patch: Partial<{ title: string; subtitle: string; bullets: string[]; imageUrl: string }>) => {
    const next = {
      title: patch.title ?? title,
      subtitle: patch.subtitle ?? subtitle,
      bullets: (patch.bullets ?? bullets).map((b) => b.trim()).filter(Boolean),
      ...((patch.imageUrl ?? imageUrl).trim() ? { imageUrl: (patch.imageUrl ?? imageUrl).trim() } : {}),
      ...(config.presenterNote ? { presenterNote: config.presenterNote } : {}),
    };
    onSave({ config: next });
  };

  const commitResource = (next: { type: ResourceType; payload: Record<string, any> } | null) => {
    setResource(next);
    onSave({ config: { title, subtitle, bullets, ...(imageUrl.trim() ? { imageUrl: imageUrl.trim() } : {}), resource: next ?? undefined, ...(next ? { resourceKind: next.type } : {}), ...(config.presenterNote ? { presenterNote: config.presenterNote } : {}) } });
  };

  if (resource) {
    return (
      <div className="flex h-full flex-col">
        <div className="mb-4 flex items-center justify-between">
          <span className="rounded-full bg-brand-100 px-2.5 py-1 text-xs font-bold text-brand-700 dark:bg-brand-900/30 dark:text-brand-300">
            {RESOURCE_TYPE_LABELS[resource.type]}
          </span>
        </div>
        <div className="flex-grow overflow-y-auto">
          <ResourceAuthorForm
            type={resource.type}
            payload={resource.payload}
            onChange={(payload) => commitResource({ type: resource.type, payload })}
          />
        </div>
      </div>
    );
  }

  if (!showTextFields && imageUrl) {
    return (
      <div className="relative flex flex-grow items-center justify-center rounded-2xl bg-[#F1EFE6]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={imageUrl} alt="" className="max-h-full max-w-full rounded-xl object-contain" />
        <button
          onClick={() => setShowTextFields(true)}
          className="absolute bottom-3 right-3 rounded-full bg-white/90 px-3 py-1.5 text-xs font-medium text-[#3A3F38] shadow hover:bg-white"
        >
          + Thêm tiêu đề / ghi chú
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-grow flex-col gap-4">
    <LayoutPicker config={config} onSave={onSave} draft={{ title, subtitle, bullets: bullets.filter((b) => b.trim()), ...(imageUrl.trim() ? { imageUrl: imageUrl.trim() } : {}) }} />
    <div className="flex flex-grow gap-7">
      <div className="flex flex-[1.1] flex-col justify-center gap-3">
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={() => commit({})}
          placeholder="Tiêu đề slide"
          className={`${bareInputClass} text-[30px] font-extrabold leading-tight`}
        />
        <input
          value={subtitle}
          onChange={(e) => setSubtitle(e.target.value)}
          onBlur={() => commit({})}
          placeholder="Phụ đề (tuỳ chọn)"
          className={`${bareInputClass} text-sm text-[#6B7268]`}
        />
        <div className="mt-1.5 space-y-1.5">
          {bullets.map((b, idx) => (
            <div key={idx} className="flex items-start gap-2">
              <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-[#3A3F38]" />
              <input
                value={b}
                onChange={(e) => {
                  const next = [...bullets];
                  next[idx] = e.target.value;
                  setBullets(next);
                }}
                onBlur={() => commit({})}
                placeholder={`Ý ${idx + 1}`}
                className={`${bareInputClass} text-[13.5px] leading-relaxed text-[#3A3F38]`}
              />
              {bullets.length > 1 && (
                <button
                  onClick={() => {
                    const next = bullets.filter((_, i) => i !== idx);
                    setBullets(next);
                    commit({ bullets: next });
                  }}
                  className="text-xs text-faint hover:text-red-600"
                >
                  ✕
                </button>
              )}
            </div>
          ))}
        </div>
        {bullets.length < 3 && (
          <button
            onClick={() => setBullets([...bullets, ""])}
            className="w-fit text-xs font-medium text-brand-700 hover:underline"
          >
            + Thêm ý
          </button>
        )}
      </div>
      <div className="flex flex-1 flex-col items-center justify-center gap-2 rounded-2xl bg-[#F1EFE6] p-4">
        {imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={imageUrl} alt="" className="max-h-full max-w-full rounded-lg object-contain" />
        ) : (
          <span className="text-xs text-[#9AA090]">Ảnh/sơ đồ minh hoạ</span>
        )}
        <input
          value={imageUrl}
          onChange={(e) => setImageUrl(e.target.value)}
          onBlur={() => commit({})}
          placeholder="Dán URL ảnh..."
          className="w-full rounded-md border border-[#D8D4C4] bg-white/70 px-2 py-1 text-[11px] outline-none focus:ring-1 focus:ring-brand-400"
        />
      </div>
    </div>
    </div>
  );
}

function QuestionEditor({
  type,
  config,
  onSave,
}: {
  type: "quiz" | "poll";
  config: Record<string, any>;
  onSave: (patch: { config: Record<string, any> }) => void;
}) {
  const [question, setQuestion] = useState(config.question ?? "");
  const [options, setOptions] = useState<Array<{ text: string; correct?: boolean }>>(
    config.options?.length ? config.options : [{ text: "" }, { text: "" }]
  );
  const letters = ["A", "B", "C", "D", "E", "F"];

  const commit = (patch: { question?: string; options?: Array<{ text: string; correct?: boolean }> }) => {
    const q = patch.question ?? question;
    const opts = patch.options ?? options;
    onSave({
      config: {
        ...(config.presenterNote ? { presenterNote: config.presenterNote } : {}),
        question: q.trim(),
        options:
          type === "quiz"
            ? opts.map((o) => ({ text: o.text.trim(), correct: !!o.correct }))
            : opts.map((o) => ({ text: o.text.trim() })),
      },
    });
  };

  const filledCount = options.filter((o) => o.text.trim()).length;
  const correctCount = options.filter((o) => o.correct).length;

  return (
    <div className="flex h-full flex-col">
      <AutoTextarea
        value={question}
        onChange={(e) => setQuestion(e.target.value)}
        onBlur={() => commit({})}
        placeholder="Nhập câu hỏi..."
        className={`${bareInputClass} mb-5 shrink-0 text-[20px] font-bold leading-snug`}
      />
      <div className="flex flex-col gap-2">
        {options.map((opt, idx) => (
          <div key={idx} className="flex items-center gap-3 rounded-xl border-[1.5px] border-[#E3E0D3] px-3 py-2.5">
            {type === "quiz" ? (
              <button
                onClick={() => {
                  const next = options.map((o, i) => ({ ...o, correct: i === idx }));
                  setOptions(next);
                  commit({ options: next });
                }}
                title="Đánh dấu đáp án đúng"
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold transition ${
                  opt.correct ? "bg-green-500 text-white" : "bg-[#F1EFE6] text-[#6B7268] hover:bg-green-100"
                }`}
              >
                {letters[idx]}
              </button>
            ) : (
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#F1EFE6] text-xs font-bold text-[#6B7268]">
                {letters[idx]}
              </span>
            )}
            <input
              value={opt.text}
              onChange={(e) => {
                const next = [...options];
                next[idx] = { ...next[idx], text: e.target.value };
                setOptions(next);
              }}
              onBlur={() => commit({})}
              placeholder={`Lựa chọn ${letters[idx]}`}
              className={`${bareInputClass} flex-grow text-[15px] font-semibold`}
            />
            {options.length > 2 && (
              <button
                onClick={() => {
                  const next = options.filter((_, i) => i !== idx);
                  setOptions(next);
                  commit({ options: next });
                }}
                className="shrink-0 text-xs text-faint hover:text-red-600"
              >
                ✕
              </button>
            )}
          </div>
        ))}
      </div>
      {options.length < 6 && (
        <button
          onClick={() => setOptions([...options, { text: "" }])}
          className="mt-2.5 w-fit text-xs font-medium text-brand-700 hover:underline"
        >
          + Thêm lựa chọn
        </button>
      )}
      {(filledCount < 2 || (type === "quiz" && correctCount !== 1)) && (
        <p className="mt-3 text-xs text-amber-700">
          {filledCount < 2
            ? "⚠ Cần ít nhất 2 lựa chọn có nội dung."
            : "⚠ Bấm vào chữ cái để chọn đúng 1 đáp án đúng."}
        </p>
      )}
    </div>
  );
}

function WordCloudEditor({
  config,
  onSave,
}: {
  config: Record<string, any>;
  onSave: (patch: { config: Record<string, any> }) => void;
}) {
  const [prompt, setPrompt] = useState(config.prompt ?? "");
  const view = normalizeWordCloudView(config.viewStyle);

  return (
    <div className="flex h-full flex-col">
      <AutoTextarea
        value={prompt}
        onChange={(e) => setPrompt(e.target.value)}
        onBlur={() => onSave({ config: { ...config, prompt: prompt.trim() } })}
        placeholder="Nhập câu hỏi / prompt cho Word Cloud..."
        className={`${bareInputClass} mb-5 text-[22px] font-bold leading-snug`}
      />
      <div className="mb-3">
        <div className="mb-1.5 text-xs font-semibold text-[#6B7260]">Cách hiện trên màn chiếu</div>
        <WordCloudViewPicker value={view} onChange={(v) => onSave({ config: { ...config, prompt: prompt.trim(), viewStyle: v } })} compact />
        <p className="mt-1.5 text-xs text-[#9AA090]">{WORD_CLOUD_VIEW_HINT[view]}</p>
      </div>
      <div className="flex flex-grow items-center justify-center rounded-2xl bg-[#F7F6F1] p-8 text-sm text-[#9AA090]">
        <WordCloudView view={view} frequency={WORD_CLOUD_SAMPLE} emptyText="" />
      </div>
      <p className="mt-2 text-xs text-[#9AA090]">Từ mẫu để xem trước — cụm từ học viên gửi sẽ hiện ở đây khi trình chiếu.</p>
    </div>
  );
}

function WhiteboardSlideEditor({
  config,
  onSave,
}: {
  config: Record<string, any>;
  onSave: (patch: { config: Record<string, any> }) => void;
}) {
  const [title, setTitle] = useState(config.title ?? "");

  return (
    <div className="flex h-full flex-col">
      <AutoTextarea
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onBlur={() => onSave({ config: { ...config, title: title.trim() } })}
        placeholder="Đề bài / yêu cầu vẽ (tuỳ chọn)..."
        className={`${bareInputClass} mb-5 text-[22px] font-bold leading-snug`}
      />
      <div className="flex flex-grow flex-col items-center justify-center gap-2 rounded-2xl bg-[#F7F6F1] p-8 text-center text-sm text-[#9AA090]">
        <PenTool size={28} />
        Khi trình chiếu, cả lớp cùng vẽ lên một khung trắng. Tên người vẽ hiện cạnh nét vẽ.
      </div>
    </div>
  );
}

const SAMPLE_STICKY = [
  { bg: "#FEF3C7", text: "Ví dụ ghi chú 1" },
  { bg: "#DBEAFE", text: "Ví dụ ghi chú 2" },
  { bg: "#FCE7F3", text: "Ví dụ ghi chú 3" },
];

function BoardEditor({
  config,
  onSave,
}: {
  config: Record<string, any>;
  onSave: (patch: { config: Record<string, any> }) => void;
}) {
  const [prompt, setPrompt] = useState(config.prompt ?? "");
  const grouped = config.mode === "grouped";
  const cols: string[] = (config.columns ?? []).filter((c: string) => c.trim());

  return (
    <div className="flex h-full flex-col">
      {config.title && <p className="mb-1 text-xs font-bold uppercase tracking-wider text-faint">{config.title}</p>}
      <AutoTextarea
        value={prompt}
        onChange={(e) => setPrompt(e.target.value)}
        onBlur={() => onSave({ config: { ...config, prompt: prompt.trim() } })}
        placeholder="Nhập câu hỏi / hướng dẫn cho bảng cộng tác..."
        className={`${bareInputClass} mb-4 text-[20px] font-bold leading-snug`}
      />
      <div className="min-h-0 flex-1">
        <BoardNotesView
          scale="editor"
          columns={grouped ? cols : []}
          notes={
            grouped
              ? cols.flatMap((c, i) => [
                  { id: `sample-${i}-a`, authorName: "Học viên", content: SAMPLE_STICKY[i % 3]!.text, color: SAMPLE_STICKY[i % 3]!.bg, column: c },
                ])
              : SAMPLE_STICKY.map((s, i) => ({ id: `sample-${i}`, authorName: "Học viên", content: s.text, color: s.bg }))
          }
          emptyText="Học viên đăng ghi chú vào đây"
        />
      </div>
    </div>
  );
}

// ── Right rail settings ──────────────────────────────────────────────────

// Xem trước đồng hồ trên slide (giống sticker lúc trình chiếu, trạng thái "Sẵn sàng").
function TimerSticker({ seconds }: { seconds: number }) {
  const mm = String(Math.floor(seconds / 60)).padStart(2, "0");
  const ss = String(seconds % 60).padStart(2, "0");
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-4 flex justify-center">
      <div className="inline-flex items-center gap-3 rounded-2xl border-2 border-[#E3E0D3] bg-white/90 px-5 py-2 text-[#3A3F38] shadow-lg backdrop-blur">
        <Clock size={22} />
        <span className="text-sm font-bold uppercase tracking-wide">Timer</span>
        <span className="font-mono text-4xl font-bold leading-none">
          {mm}:{ss}
        </span>
      </div>
    </div>
  );
}

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <span className="flex shrink-0 items-center gap-2">
      <span className={`w-6 text-right text-[11px] font-bold uppercase tracking-wide ${checked ? "text-brand-700 dark:text-brand-300" : "text-faint"}`}>
        {checked ? "Bật" : "Tắt"}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
          checked ? "bg-brand-500" : "bg-black/15 dark:bg-white/20"
        }`}
      >
        <span
          className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${checked ? "left-[22px]" : "left-0.5"}`}
        />
      </button>
    </span>
  );
}

// Thẻ cài đặt thống nhất: ô icon + tiêu đề (+ công tắc bên phải) + nội dung mở rộng.
const VERSION_LABEL: Record<string, string> = {
  generated: "Bản AI sinh ban đầu",
  before_edit: "Trước khi sửa tay",
  before_ai: "Trước khi dùng đề xuất của AI",
  before_sync: "Trước khi cập nhật theo dàn ý",
  before_restore: "Trước khi khôi phục",
};

interface SlideVersionRow {
  id: string;
  source: string;
  type: string;
  config: Record<string, any>;
  createdAt: string;
}

/** Hoàn tác: danh sách phiên bản cũ của slide và nút khôi phục (H11). */
function SlideVersions({ deckId, slide, onRestored }: { deckId: string; slide: Slide; onRestored: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<SlideVersionRow[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const base = apiUrl(`/api/instructor/limio-live/decks/${deckId}/slides/${slide.id}/versions`);

  const fetchRows = async () => {
    const res = await fetch(base);
    if (!res.ok) return toast.error("Không tải được các phiên bản");
    setRows(((await res.json()) as { versions: SlideVersionRow[] }).versions);
  };
  useEffect(() => {
    if (open) void fetchRows();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, slide.id]);

  const summary = (r: SlideVersionRow) => String(r.config.title ?? r.config.question ?? r.config.prompt ?? r.config.quote ?? "").slice(0, 60) || "(không có tiêu đề)";

  const restore = async (r: SlideVersionRow) => {
    if (!window.confirm(`Khôi phục slide về phiên bản "${VERSION_LABEL[r.source] ?? r.source}"?\n\nNội dung hiện tại được lưu lại thành một phiên bản nên bạn vẫn quay lại được.`)) return;
    setBusy(r.id);
    try {
      const res = await fetch(`${base}/${r.id}/restore`, { method: "POST" });
      if (!res.ok) return toast.error("Khôi phục thất bại");
      await onRestored();
      await fetchRows();
      toast.success("Đã khôi phục slide");
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="mt-3 rounded-2xl border border-token bg-[rgb(var(--surface))] p-3.5">
      <button type="button" className="flex w-full items-center justify-between text-left" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        <span className="flex items-center gap-2.5 text-[13px] font-semibold">
          <History size={15} className="text-muted" /> Phiên bản
        </span>
        <span className="text-[11px] text-faint">{open ? "Ẩn" : "Xem và hoàn tác"}</span>
      </button>
      {open && (
        <div className="mt-3 space-y-2">
          {rows === null ? (
            <p className="text-xs text-faint">Đang tải...</p>
          ) : rows.length === 0 ? (
            <p className="text-xs text-faint">Slide này chưa có phiên bản cũ. Phiên bản được lưu mỗi khi slide sắp bị sửa hoặc thay.</p>
          ) : (
            rows.map((r) => (
              <div key={r.id} className="rounded-xl border border-token p-2.5">
                <p className="text-[12px] font-semibold">{VERSION_LABEL[r.source] ?? r.source}</p>
                <p className="text-[11px] text-faint">{formatDateTime(r.createdAt)}</p>
                <p className="mt-1 truncate text-[12px] text-muted" title={summary(r)}>
                  {summary(r)}
                </p>
                <button type="button" className="mt-2 text-[12px] font-semibold text-brand-700 hover:underline disabled:opacity-50" disabled={busy !== null} onClick={() => restore(r)}>
                  {busy === r.id ? "Đang khôi phục..." : "Khôi phục phiên bản này"}
                </button>
              </div>
            ))
          )}
        </div>
      )}
    </section>
  );
}

function SettingCard({
  icon,
  title,
  hint,
  toggle,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  hint?: string;
  toggle?: { checked: boolean; onChange: (v: boolean) => void };
  children?: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-token bg-[rgb(var(--surface))] p-3.5 shadow-[0_1px_2px_rgba(32,36,31,0.04)]">
      <div className="flex items-center gap-2.5">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[rgb(var(--surface-muted))] text-muted">
          {icon}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-semibold leading-tight">{title}</p>
          {hint && <p className="mt-0.5 text-[11px] leading-snug text-faint">{hint}</p>}
        </div>
        {toggle && <Toggle checked={toggle.checked} onChange={toggle.onChange} label={title} />}
      </div>
      {children && <div className="mt-3">{children}</div>}
    </section>
  );
}

function SettingsPanel({
  slide,
  onSave,
}: {
  slide: Slide;
  onSave: (patch: { config?: Record<string, any>; timerSeconds?: number | null }) => void;
}) {
  const config = slide.config ?? {};
  const [timerEnabled, setTimerEnabled] = useState(slide.timerSeconds != null);
  const [timerMinutes, setTimerMinutes] = useState(
    slide.timerSeconds ? Math.max(1, Math.round(slide.timerSeconds / 60)) : 5
  );

  const [boardMode, setBoardMode] = useState<"free" | "grouped" | "drawing">(config.mode ?? "free");
  const [columnList, setColumnList] = useState<string[]>(
    (config.columns ?? []).length > 0 ? [...config.columns] : ["Nhóm 1", "Nhóm 2"]
  );
  const [boardTitle, setBoardTitle] = useState(config.title ?? "");
  const [allowViewOthers, setAllowViewOthers] = useState(config.allowViewOthers ?? true);
  const [blockPaste, setBlockPaste] = useState(config.blockPaste ?? false);
  const [presenterNote, setPresenterNote] = useState(config.presenterNote ?? "");

  const commitTimer = (enabled: boolean, minutes: number) => {
    onSave({ timerSeconds: enabled ? Math.max(1, minutes) * 60 : null });
  };

  const commitPresenterNote = () => {
    onSave({ config: { ...config, presenterNote: presenterNote.trim() || undefined } });
  };

  const commitBoard = (patch: Partial<{ mode: "free" | "grouped" | "drawing"; columns: string[]; title: string; allowViewOthers: boolean; blockPaste: boolean }>) => {
    const mode = patch.mode ?? boardMode;
    const cols = [...new Set((patch.columns ?? columnList).map((c: string) => c.trim()).filter(Boolean))];
    const title = (patch.title ?? boardTitle).trim();
    onSave({
      config: {
        ...config,
        title: title || undefined,
        mode,
        ...(mode === "grouped" ? { columns: cols } : {}),
        allowViewOthers: patch.allowViewOthers ?? allowViewOthers,
        blockPaste: patch.blockPaste ?? blockPaste,
      },
    });
  };

  return (
    <div className="space-y-3">
      <SettingCard
        icon={<Clock size={15} />}
        title="Timer"
        hint={timerEnabled ? undefined : "Đồng hồ đếm ngược hiện trên slide"}
        toggle={{
          checked: timerEnabled,
          onChange: (v) => {
            setTimerEnabled(v);
            commitTimer(v, timerMinutes);
          },
        }}
      >
        {timerEnabled && (
          <div className="space-y-2">
            <div className="flex flex-wrap gap-1.5">
              {[1, 3, 5, 10, 15].map((m) => (
                <button
                  key={m}
                  onClick={() => {
                    setTimerMinutes(m);
                    commitTimer(true, m);
                  }}
                  className={`rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                    timerMinutes === m
                      ? "bg-brand-500 text-white"
                      : "bg-[rgb(var(--surface-muted))] text-muted hover:text-[rgb(var(--text))]"
                  }`}
                >
                  {m}p
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={1}
                value={timerMinutes}
                onChange={(e) => {
                  const v = Math.max(1, parseInt(e.target.value) || 1);
                  setTimerMinutes(v);
                  commitTimer(true, v);
                }}
                className="input w-20"
              />
              <span className="text-xs text-muted">phút · GV tự bấm Bắt đầu</span>
            </div>
          </div>
        )}
      </SettingCard>

      {slide.type === "collaborate_board" && (
        <>
          <SettingCard icon={<StickyNote size={15} />} title="Tiêu đề bảng">
            <input
              value={boardTitle}
              onChange={(e) => setBoardTitle(e.target.value)}
              onBlur={() => commitBoard({})}
              placeholder="Vd. Bảng ý tưởng nhóm"
              maxLength={120}
              className="input w-full text-sm"
            />
          </SettingCard>

          {boardMode !== "drawing" && (
          <SettingCard
            icon={<LayoutGrid size={15} />}
            title="Đăng theo nhóm (grid)"
            hint="Mỗi nhóm hiện thành 1 cột riêng"
            toggle={{
              checked: boardMode === "grouped",
              onChange: (v) => {
                const m = v ? "grouped" : "free";
                setBoardMode(m);
                commitBoard({ mode: m });
              },
            }}
          >
            {boardMode === "grouped" && (
              <div className="space-y-2">
                {columnList.map((label, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <span
                      className="h-6 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: columnHeaderColor(idx) }}
                      aria-hidden
                    />
                    <input
                      value={label}
                      onChange={(e) => {
                        const next = [...columnList];
                        next[idx] = e.target.value;
                        setColumnList(next);
                      }}
                      onBlur={() => commitBoard({})}
                      placeholder={`Nhóm ${idx + 1}`}
                      maxLength={30}
                      className="input flex-1 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const next = columnList.filter((_, i) => i !== idx);
                        setColumnList(next);
                        commitBoard({ columns: next });
                      }}
                      className="rounded-lg p-1.5 text-faint hover:bg-black/5"
                      aria-label="Xoá nhóm"
                    >
                      <X size={14} />
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  disabled={columnList.length >= 12}
                  onClick={() => {
                    const next = [...columnList, `Nhóm ${columnList.length + 1}`];
                    setColumnList(next);
                    commitBoard({ columns: next });
                  }}
                  className="flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline disabled:opacity-40"
                >
                  <Plus size={12} /> Thêm nhóm
                </button>
              </div>
            )}
          </SettingCard>
          )}

          <SettingCard
            icon={<Eye size={15} />}
            title={boardMode === "drawing" ? "Xem hình của nhau" : "Xem ghi chú của nhau"}
            hint="Học viên thấy ghi chú của bạn học"
            toggle={{
              checked: allowViewOthers,
              onChange: (v) => {
                setAllowViewOthers(v);
                commitBoard({ allowViewOthers: v });
              },
            }}
          />
          {boardMode !== "drawing" && (
            <SettingCard
              icon={<ClipboardX size={15} />}
              title="Chặn dán (chống copy)"
              hint="Học viên không dán được vào ô ghi chú"
              toggle={{
                checked: blockPaste,
                onChange: (v) => {
                  setBlockPaste(v);
                  commitBoard({ blockPaste: v });
                },
              }}
            />
          )}
        </>
      )}

      <SettingCard
        icon={<StickyNote size={15} />}
        title="Note"
        hint="Chỉ hiện cho diễn giả ở chế độ presenter-view"
      >
        <textarea
          value={presenterNote}
          onChange={(e) => setPresenterNote(e.target.value)}
          onBlur={commitPresenterNote}
          placeholder="Nhắc bản thân điều cần nói..."
          rows={4}
          className="input w-full text-xs"
        />
      </SettingCard>

      {(slide.type === "quiz" || slide.type === "poll") && (
        <p className="px-1 text-[11px] leading-relaxed text-faint">
          Bình chọn luôn ẩn danh — học viên không cần đăng nhập để tham gia.
        </p>
      )}
      {slide.type === "content" && (
        <p className="px-1 text-[11px] leading-relaxed text-faint">
          Slide này chỉ để trình bày — không cần học viên phản hồi.
        </p>
      )}
    </div>
  );
}
