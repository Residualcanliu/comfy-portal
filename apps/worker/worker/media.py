"""图片压缩：JPEG q85，长边 ≤1536px。"""

from io import BytesIO

from PIL import Image


def compress(
    data: bytes, max_edge: int = 1536, quality: int = 85
) -> tuple[bytes, int, int]:
    img = Image.open(BytesIO(data)).convert("RGB")
    w, h = img.size
    scale = min(1.0, max_edge / max(w, h))
    if scale < 1.0:
        img = img.resize((int(w * scale), int(h * scale)), Image.LANCZOS)
    buf = BytesIO()
    img.save(buf, format="JPEG", quality=quality)
    return buf.getvalue(), img.size[0], img.size[1]
