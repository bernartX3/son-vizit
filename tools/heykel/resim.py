from pathlib import Path
from PIL import Image
import json
import os
import sys

os.chdir(Path(__file__).parent)
cache = Path("bakis")
cache.mkdir(exist_ok=True)
if "oku" in sys.argv:
    files = list(Path("kavram").glob("*.png"))
    files.extend(Path("../../client/public/modeller").glob("bashekim-*.webp"))
    for path in files:
        (cache / (path.name + ".rgb")).write_bytes(Image.open(path).convert("RGB").tobytes())
else:
    for info in cache.glob("*.rgb.json"):
        data = json.loads(info.read_text())
        raw = info.with_suffix("")
        img = Image.frombytes("RGB", (data["w"], data["h"]), raw.read_bytes())
        img.save(data["path"], quality=data["quality"], method=4)
        info.unlink()
