/**
 * Mở camera sau và đọc mã QR cho tới khi `onText` trả `true`. Dùng BarcodeDetector của trình duyệt, không có thì jsQR
 * (iOS Safari chưa có BarcodeDetector). Trả về hàm dừng, tắt cả camera.
 */
export function startQrCamera(
  video: HTMLVideoElement,
  onText: (value: string) => boolean | Promise<boolean>,
  onFail: (reason: "unsupported" | "denied") => void,
): () => void {
  let stopped = false;
  let stream: MediaStream | null = null;
  let raf = 0;
  const stop = () => {
    stopped = true;
    cancelAnimationFrame(raf);
    stream?.getTracks().forEach((t) => t.stop());
  };

  const start = async () => {
    if (!navigator.mediaDevices?.getUserMedia) return onFail("unsupported");
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
    } catch {
      return onFail("denied");
    }
    if (stopped) return stop();
    video.srcObject = stream;
    await video.play().catch(() => {});

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const Native = (window as any).BarcodeDetector;
    const detector = Native ? new Native({ formats: ["qr_code"] }) : null;
    const jsQR = detector ? null : (await import("jsqr")).default;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true });

    const read = async (): Promise<string | null> => {
      if (detector) return (await detector.detect(video))[0]?.rawValue ?? null;
      if (!jsQR || !ctx) return null;
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      ctx.drawImage(video, 0, 0);
      const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
      return jsQR(img.data, img.width, img.height)?.data ?? null;
    };

    const tick = async () => {
      if (stopped) return;
      if (video.readyState >= 2 && video.videoWidth > 0) {
        try {
          const value = await read();
          if (value && !stopped && (await onText(value))) return stop();
        } catch {
          /* khung hình lỗi — thử khung kế */
        }
      }
      if (!stopped) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  };
  void start();
  return stop;
}
