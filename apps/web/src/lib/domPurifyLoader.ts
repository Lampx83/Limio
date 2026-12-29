/** Tải DOMPurify ở trình duyệt. Tệp riêng để SafeHtml thử lại được khi mạng chập chờn (và để test giả được lần tải hỏng). */
export async function loadDomPurify() {
  return (await import("dompurify")).default;
}
