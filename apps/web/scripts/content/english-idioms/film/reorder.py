"""Xếp lại các việc phim mẫu đang chờ theo order.py (POST /jobs/reorder, không huỷ việc nào)."""
import os, subprocess, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE, "..", "media"))
from vidgen import call
keys = subprocess.run([sys.executable, os.path.join(HERE, "order.py")], capture_output=True, text=True, check=True).stdout.split()
print(call("POST", "/jobs/reorder", {"order": [f"idiom-film:v5:{k}:11" for k in keys]}))
