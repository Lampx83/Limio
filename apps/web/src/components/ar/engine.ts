import { targetCorners, type Quad } from "@/lib/ar/geometry";

/** Chỗ tranh đang nằm trên khung camera. */
export interface ArPose {
  quad: Quad;
  inputWidth: number;
  inputHeight: number;
  markerWidth: number;
  markerHeight: number;
  /** Ma trận 4×4 (xếp theo cột) của tranh và của ống kính, để vẽ mô hình 3D đứng trên tranh. */
  world: number[];
  projection: number[];
}

export interface EngineInput {
  video: HTMLVideoElement;
  /** Tệp nhận diện tranh của một bài (`.mind`). */
  mind: string;
  /** `null` = vừa mất dấu tranh đó. */
  onPose: (target: number, pose: ArPose | null) => void;
  /** Khung camera đổi cỡ (xoay máy): phải mở lại. */
  onResize?: () => void;
}
export type StartEngine = (input: EngineInput) => Promise<{ stop: () => void }>;

interface MindController {
  addImageTargets(url: string): Promise<{ dimensions: [number, number][] }>;
  getProjectionMatrix(): number[];
  dummyRun(input: HTMLVideoElement): void;
  processVideo(input: HTMLVideoElement): void;
  stopProcessVideo(): void;
  dispose(): void;
}
type MindModule = {
  Controller: new (options: {
    inputWidth: number;
    inputHeight: number;
    maxTrack: number;
    onUpdate: (data: { type: string; targetIndex: number; worldMatrix: number[] | null }) => void;
  }) => MindController;
};

/** Thư viện mind-ar 1.2.5 (MIT) để nguyên ở public/vendor, chỉ tải khi người dùng mở camera. */
const LIBRARY = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/vendor/mind-ar-1.2.5/mindar-image.prod.js`;

export const startMindArEngine: StartEngine = async ({ video, mind, onPose, onResize }) => {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error("camera_unsupported");
  const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: "environment" } });
  let controller: MindController | null = null;
  const resized = () => onResize?.();
  const stop = () => {
    video.removeEventListener("resize", resized);
    controller?.stopProcessVideo();
    controller?.dispose();
    controller = null;
    stream.getTracks().forEach((t) => t.stop());
    video.srcObject = null;
  };
  try {
    video.muted = true;
    video.srcObject = stream;
    await video.play();
    if (!video.videoWidth) await new Promise((ready) => video.addEventListener("loadedmetadata", ready, { once: true }));
    // Bộ nhận diện đọc cỡ khung từ thuộc tính width/height của thẻ video.
    const inputWidth = (video.width = video.videoWidth);
    const inputHeight = (video.height = video.videoHeight);
    const url = new URL(LIBRARY, window.location.origin).href;
    const { Controller } = (await import(/* webpackIgnore: true */ url)) as MindModule;
    let sizes: [number, number][] = [];
    const running = new Controller({
      inputWidth,
      inputHeight,
      maxTrack: 1,
      onUpdate: (data) => {
        if (data.type !== "updateMatrix") return;
        const size = sizes[data.targetIndex];
        if (!data.worldMatrix || !size) return onPose(data.targetIndex, null);
        const [markerWidth, markerHeight] = size;
        const projection = running.getProjectionMatrix();
        const quad = targetCorners(data.worldMatrix, projection, markerWidth, markerHeight, inputWidth, inputHeight);
        onPose(data.targetIndex, { quad, inputWidth, inputHeight, markerWidth, markerHeight, world: data.worldMatrix, projection });
      },
    });
    controller = running;
    sizes = (await running.addImageTargets(mind)).dimensions;
    running.dummyRun(video);
    running.processVideo(video);
    video.addEventListener("resize", resized);
    return { stop };
  } catch (e) {
    stop();
    throw e;
  }
};
