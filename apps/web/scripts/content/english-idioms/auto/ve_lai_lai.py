"""Đưa tranh ĐÃ GẮN vào bài trở lại hàng vẽ lại của ve_lai.py (13/12/2026: 72 tranh một người bị vẽ thành hai).

  python3 ve_lai_lai.py <thư mục ve-lai-het> <đang-dùng.json> "<lý do>"    # {mã: địa chỉ tranh đang dùng}, do tim-tranh.ts ghi

Chạy khi đã giữ khoá /tmp/idiom-ve-lai.lock. Tranh cũ đổi tên <mã>.truoc-ve-lai.webp, danh sách và trạng thái có bản sao .truoc-ve-lai.
"""
import json
import os
import shutil
import sys


def reset(wanted, state, urls, why, folder):
    """Chỉ đụng tranh có trong `urls` và đang ở trạng thái đã gắn. `old` đổi thành tranh bài đang dùng để thay-tranh.ts thay đúng chỗ."""
    done = []
    for w in wanted:
        k = w["id"]
        if k not in urls or not (state.get(k) or {}).get("attached"):
            continue
        path = os.path.join(folder, k + ".webp")
        if os.path.exists(path):
            os.replace(path, os.path.join(folder, k + ".truoc-ve-lai.webp"))
        w["old"] = urls[k]
        state[k] = {"why": [why]}
        done.append(k)
    return done


def main(folder, urls_file, why):
    names = ("danh-sach.json", "state.json")
    loaded = []
    for name in names:
        path = os.path.join(folder, name)
        if not os.path.exists(path + ".truoc-ve-lai"):
            shutil.copy2(path, path + ".truoc-ve-lai")
        with open(path, encoding="utf-8") as f:
            loaded.append(json.load(f))
    wanted, state = loaded
    with open(urls_file, encoding="utf-8") as f:
        done = reset(wanted, state, json.load(f), why, folder)
    for name, data in zip(names, (wanted, state)):
        path = os.path.join(folder, name)
        with open(path + ".moi", "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, indent=1)
        os.replace(path + ".moi", path)
    print("đặt vẽ lại", len(done), "tranh", flush=True)


if __name__ == "__main__":
    main(*sys.argv[1:4])
