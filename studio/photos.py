"""Read camera settings and render color-managed images locally. Originals are read-only."""
import hashlib
import json
import math
import os
from pathlib import Path
import subprocess
import sys
from PIL import Image, ImageOps

inbox = Path(os.environ.get("INK_INBOX", Path.home() / "Documents/Photography/墨光")).resolve()
inbox.mkdir(exist_ok=True, parents=True)


def source(name):
    path = (inbox / name).resolve()
    if not path.is_relative_to(inbox) or path.suffix.lower() not in (".jpg", ".jpeg", ".png", ".webp", ".tif", ".tiff"):
        raise ValueError("Choose a JPEG, PNG, TIFF or WebP from the inbox.")
    return path


def scan():
    for path in sorted(inbox.rglob("*")):
        name = str(path.relative_to(inbox))
        if not path.is_file() or path.is_symlink() or any(x.startswith('.') for x in Path(name).parts):
            continue
        try:
            with Image.open(source(name)) as im:
                exif = im.getexif()
                date = exif.get_ifd(34665).get(36867) or exif.get(36867) or exif.get(306, "")
                stamp = path.stat()
                key = hashlib.sha256(f"{name}-{stamp.st_size}-{stamp.st_mtime_ns}".encode()).hexdigest()[:24]
                yield dict(name=name, key=key, date=str(date)[:10].replace(":", "-"))
        except (ValueError, OSError, SyntaxError):
            continue


def capture_settings(exif, details):
    """Only these five fields are public. Some lenses report zero for unknown settings."""
    def number(tag):
        value = details.get(tag, exif.get(tag))
        if isinstance(value, (tuple, list)):
            value = next(iter(value), None)
        try:
            value = float(value)
        except (TypeError, ValueError, OverflowError, ZeroDivisionError):
            return None
        return value if math.isfinite(value) and value > 0 else None

    capture = {}
    model = exif.get(272)
    if isinstance(model, str) and model.strip(" \x00"):
        capture["camera"] = model.strip(" \x00")
    if aperture := number(33437):
        capture["aperture"] = round(aperture, 2)
    if seconds := number(33434):
        reciprocal = round(1 / seconds)
        if reciprocal > 1 and math.isclose(seconds * reciprocal, 1, rel_tol=0.001):
            capture["shutter"] = f"1/{reciprocal}"
        else:
            capture["shutter"] = f"{seconds:.6f}".rstrip("0").rstrip(".")
    if focal := number(37386):
        capture["focalLength"] = round(focal, 2)
    iso = number(34855)
    if not iso or iso == 65535:
        iso = number(34867) or number(34866)
    if iso:
        capture["iso"] = int(iso)
    return capture


def export(name, category, dest):
    with Image.open(source(name)) as im:
        if im.mode not in ("RGB", "RGBA", "L", "P"):
            raise ValueError("Export the original in RGB first.")
        if max(im.size) < 2400:
            raise ValueError(f"{name} needs at least 2400 pixels on its long edge.")
        icc = im.info.get("icc_profile")
        exif = im.getexif()
        capture = capture_settings(exif, exif.get_ifd(34665))
        image = ImageOps.exif_transpose(im).convert("RGB")
    quality = (90, 92, 94) if category == "星空" else (79, 85, 90) if category in ("日常", "靜物") else (81, 88, 92)
    for folder, edge, q in zip(("thumb", "medium", "large"), (720, 1440, 2400), quality):
        ratio = edge / max(image.size)
        scaled = image.resize(tuple(round(v * ratio) for v in image.size), Image.Resampling.LANCZOS)
        scaled.info.clear()
        buf = dest / "pixels.png"
        scaled.save(buf, "PNG", icc_profile=icc, compress_level=1)
        subprocess.run(["cwebp", "-quiet", "-sharp_yuv", "-metadata", "icc", "-m", "5", "-q", str(q),
                        str(buf), "-o", str(dest / folder)], check=True)
        buf.unlink()
    digest = hashlib.sha256((dest / "large").read_bytes()).hexdigest()
    return dict(width=scaled.width, height=scaled.height, digest=digest, capture=capture)


if __name__ == "__main__":
    if sys.argv[1] == "scan":
        print(json.dumps(list(scan())))
    elif sys.argv[1] == "preview":
        with Image.open(source(sys.argv[2])) as im:
            im.draft("RGB", (840, 840))
            im.thumbnail((840, 840))
            ImageOps.exif_transpose(im).convert("RGB").save(sys.stdout.buffer, "JPEG", quality=84,
                                                            icc_profile=im.info.get("icc_profile"))
    elif sys.argv[1] == "export":
        print(json.dumps(export(sys.argv[2], sys.argv[3], Path(sys.argv[4]))))
