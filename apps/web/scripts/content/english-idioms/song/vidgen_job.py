"""Mọi việc dựng bài hát phải đi qua hàng đợi Vidgen, không chạy lặng lẽ trên 232 (thầy 12/12/2026: «Ko được chạy thẳng trên 232 nhé,
đều phải làm qua vidgen»). Cách làm giống bộ dựng thẻ flashcard: gửi một việc vào /jobs của Vidgen, tự nhận nó, ghép hình xong thì báo
xong (hoặc lỗi). Nhờ vậy việc hiện ở trang Hàng đợi của Vidgen, có số giây máy, và Vidgen thấy được máy 232 đang bận gì.

Chưa nói được với Vidgen thì KHÔNG làm tay: ném lỗi, lượt sau thử lại. Phần ghép hình (ffmpeg, Pillow, Whisper) vẫn chạy trong
container trên 232 cho tới khi Vidgen có loại việc dựng bài hát riêng, xem docs/van-hanh/tien-do-hoc-lieu.md.
"""
import time

KIND, WORKER = "idiom-song", "limio-idiom-song"


def in_queue(call, song_id, work, now=time.time, hour=None):
    """Gửi việc, nhận việc, chạy `work()` rồi báo xong; `work` ném lỗi thì báo lỗi rồi ném tiếp. Trả (kết quả của work, mã việc)."""
    at = now()
    key = f"{KIND}:{song_id}:{int(at // 3600) if hour is None else hour}"     # mỗi giờ một khoá: việc hỏng giờ trước không chặn lượt sau
    call("POST", "/jobs", {"jobs": [{"kind": KIND, "label": f"Dựng lại bài hát {song_id}", "group": f"{KIND}-{time.strftime('%Y-%m-%d', time.gmtime(at))}",
                                     "group_label": "Idioms: dựng lại bài hát", "params": {"song": song_id}, "dedupe_key": key,
                                     "media": "video", "est_seconds": 1800, "gpu_plan": "none"}]})
    job = (call("POST", "/jobs/claim", {"worker": WORKER, "kinds": [KIND]}) or {}).get("job")
    if not job:
        raise RuntimeError("Vidgen chưa giao việc dựng bài hát; lượt sau thử lại")
    if (job.get("params") or {}).get("song") != song_id:                      # việc của lượt khác còn sót: trả lại, không làm nhầm bài
        call("POST", f"/jobs/{job['id']}/fail", {"worker": WORKER, "error": f"nhận nhầm việc của {(job.get('params') or {}).get('song')}", "retry": True})
        raise RuntimeError("Vidgen giao nhầm việc dựng bài hát khác; lượt sau thử lại")
    try:
        result = work(job["id"])
    except Exception as e:
        try:
            call("POST", f"/jobs/{job['id']}/fail", {"worker": WORKER, "error": f"{type(e).__name__}: {e}"[:300], "retry": False})
        except Exception:                                                       # báo lỗi không được thì lỗi gốc vẫn là điều cần nói
            pass
        raise
    call("POST", f"/jobs/{job['id']}/done", {"worker": WORKER, "gpu_seconds": int(now() - at), "result": {"song": song_id}})
    return result, job["id"]
