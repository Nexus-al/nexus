from PIL import Image, ImageDraw, ImageFont
import os

SIZES = {"apple-icon.png": 180, "icon.png": 512}

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "public")
os.makedirs(OUT, exist_ok=True)

def draw_icon(size):
    img = Image.new("RGB", (size, size), (8, 8, 12))
    d = ImageDraw.Draw(img)

    # фон: вертикальный градиент от почти чёрного к тёмно-изумрудному
    top, bottom = (8, 8, 12), (10, 34, 26)
    for y in range(size):
        t = y / (size - 1)
        r = int(top[0] + (bottom[0] - top[0]) * t)
        g = int(top[1] + (bottom[1] - top[1]) * t)
        b = int(top[2] + (bottom[2] - top[2]) * t)
        d.line([(0, y), (size, y)], fill=(r, g, b))

    # изумрудная полоска с отступами от краёв (не обрежется скруглением)
    pad = int(size * 0.12)
    bar_w = int(size * 0.055)
    d.rounded_rectangle(
        [pad, pad, pad + bar_w, size - pad],
        radius=bar_w // 2,
        fill=(52, 211, 153),
    )

    # буква N почти во всю плитку
    font = None
    for name in ["arialbd.ttf", "arial.ttf", "DejaVuSans-Bold.ttf"]:
        try:
            font = ImageFont.truetype(name, int(size * 0.62))
            break
        except OSError:
            continue
    if font is None:
        font = ImageFont.load_default()

    text = "N"
    bbox = d.textbbox((0, 0), text, font=font)
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    x = (size - tw) / 2 - bbox[0]
    y = (size - th) / 2 - bbox[1]

    # лёгкое свечение за буквой
    glow = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.text((x, y), text, font=font, fill=(52, 211, 153, 110))
    glow = glow.filter(__import__("PIL.ImageFilter", fromlist=["GaussianBlur"]).GaussianBlur(size * 0.05))
    img = Image.alpha_composite(img.convert("RGBA"), glow)
    d = ImageDraw.Draw(img)
    d.text((x, y), text, font=font, fill=(255, 255, 255))

    return img.convert("RGB")

for filename, size in SIZES.items():
    draw_icon(size).save(os.path.join(OUT, filename))
    print("Создан файл:", os.path.join(OUT, filename))
