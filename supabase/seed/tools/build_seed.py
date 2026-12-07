"""Builds demo seed assets for Marawadekar Mall.

Outputs:
  supabase/seed/02_catalogue.sql      categories, sub-categories, products, variants, images, synonyms
  supabase/seed/images/**.webp        placeholder product/category tiles + banners (original artwork)

Image URLs are written as storage paths ("seed/products/<slug>.webp"); `seed-remote.mjs`
uploads the files to the `public-media` bucket and rewrites the paths to public URLs.

Run:  python -I supabase/seed/tools/build_seed.py
Needs Pillow. Uses Windows fonts (Segoe UI / Segoe UI Emoji); falls back to Pillow's default font.
"""

from __future__ import annotations

import os
import re
import sys
import textwrap
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from catalogue_data import CATEGORIES, SEARCH_SYNONYMS  # noqa: E402

SEED_DIR = HERE.parent
IMG_DIR = SEED_DIR / "images"
REPO = SEED_DIR.parent.parent
LOGO = REPO / "assets" / "logo_candidates" / "logo.png"

BRAND_RED = (208, 1, 3)
BRAND_RED_DARK = (150, 0, 2)
INK = (17, 24, 39)

FONT_DIR = Path(os.environ.get("WINDIR", "C:/Windows")) / "Fonts"


def font(name: str, size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    try:
        return ImageFont.truetype(str(FONT_DIR / name), size)
    except OSError:
        return ImageFont.load_default(size)


EMOJI = lambda size: font("seguiemj.ttf", size)  # noqa: E731
BOLD = lambda size: font("segoeuib.ttf", size)  # noqa: E731
SEMI = lambda size: font("seguisb.ttf", size)  # noqa: E731
REG = lambda size: font("segoeui.ttf", size)  # noqa: E731


def slugify(text: str) -> str:
    text = text.lower().replace("&", "and").replace("–", "-")
    text = re.sub(r"[^a-z0-9]+", "-", text)
    return text.strip("-")


def sql(value) -> str:
    if value is None:
        return "null"
    if isinstance(value, bool):
        return "true" if value else "false"
    if isinstance(value, (int, float)):
        return str(value)
    if isinstance(value, (list, tuple)):
        return "array[" + ", ".join(sql(v) for v in value) + "]::text[]" if value else "'{}'::text[]"
    return "'" + str(value).replace("'", "''") + "'"


def hex_to_rgb(h: str) -> tuple[int, int, int]:
    h = h.lstrip("#")
    return tuple(int(h[i : i + 2], 16) for i in (0, 2, 4))  # type: ignore[return-value]


def darker(rgb, f=0.82):
    return tuple(max(0, int(c * f)) for c in rgb)


def draw_emoji_centered(img: Image.Image, emoji: str, center: tuple[int, int], size: int) -> None:
    layer = Image.new("RGBA", (size * 2, size * 2), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    f = EMOJI(size)
    bbox = d.textbbox((0, 0), emoji, font=f, embedded_color=True)
    w, h = bbox[2] - bbox[0], bbox[3] - bbox[1]
    d.text(((size * 2 - w) / 2 - bbox[0], (size * 2 - h) / 2 - bbox[1]), emoji, font=f, embedded_color=True)
    img.alpha_composite(layer, (center[0] - size, center[1] - size))


def product_tile(path: Path, name: str, emoji: str, bg_hex: str) -> None:
    W = 400
    bg = hex_to_rgb(bg_hex)
    img = Image.new("RGBA", (W, W), bg + (255,))
    d = ImageDraw.Draw(img)
    d.ellipse((70, 34, 330, 294), fill=(255, 255, 255, 200))
    draw_emoji_centered(img, emoji, (200, 164), 120)
    f = SEMI(28)
    lines = textwrap.wrap(name, width=22)[:2]
    y = 310 if len(lines) == 2 else 326
    for line in lines:
        tw = d.textlength(line, font=f)
        d.text(((W - tw) / 2, y), line, font=f, fill=darker(bg, 0.35))
        y += 36
    path.parent.mkdir(parents=True, exist_ok=True)
    img.convert("RGB").save(path, "WEBP", quality=78, method=6)


def category_tile(path: Path, emoji: str, bg_hex: str) -> None:
    W = 256
    bg = hex_to_rgb(bg_hex)
    img = Image.new("RGBA", (W, W), bg + (255,))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle((18, 18, W - 18, W - 18), radius=40, fill=(255, 255, 255, 150))
    draw_emoji_centered(img, emoji, (W // 2, W // 2), 92)
    path.parent.mkdir(parents=True, exist_ok=True)
    img.convert("RGB").save(path, "WEBP", quality=80, method=6)


def wrap_px(d: ImageDraw.ImageDraw, text: str, f, max_w: int) -> list[str]:
    """Word-wrap by rendered pixel width."""
    lines: list[str] = []
    cur = ""
    for word in text.split():
        trial = f"{cur} {word}".strip()
        if d.textlength(trial, font=f) <= max_w or not cur:
            cur = trial
        else:
            lines.append(cur)
            cur = word
    if cur:
        lines.append(cur)
    return lines


def banner(path: Path, title: str, subtitle: str, cta: str, emojis: list[str],
           size=(1200, 480), colors=(BRAND_RED, BRAND_RED_DARK)) -> None:
    W, H = size
    img = Image.new("RGBA", (W, H), colors[0] + (255,))
    d = ImageDraw.Draw(img)
    # diagonal two-tone background
    for x in range(W):
        t = x / W
        c = tuple(int(colors[0][i] * (1 - t) + colors[1][i] * t) for i in range(3))
        d.line([(x, 0), (x, H)], fill=c + (255,))
    # soft circles (drawn on an overlay so alpha blends instead of replacing pixels)
    overlay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    od = ImageDraw.Draw(overlay)
    od.ellipse((W - 520, -160, W + 120, 480), fill=(255, 255, 255, 28))
    od.ellipse((W - 380, H - 220, W + 40, H + 200), fill=(255, 255, 255, 22))
    img.alpha_composite(overlay)
    d = ImageDraw.Draw(img)

    pad = 64 if H > 300 else 48
    tx = pad
    if LOGO.exists() and H > 300:
        logo = Image.open(LOGO).convert("RGBA").resize((96, 96))
        mask = Image.new("L", (96, 96), 0)
        ImageDraw.Draw(mask).rounded_rectangle((0, 0, 95, 95), radius=22, fill=255)
        img.paste(logo, (pad, pad - 8), mask)
        ty = pad + 112
    else:
        ty = pad if H > 300 else (H - 150) // 2 + 10

    tf = BOLD(64 if H > 300 else 52)
    for line in wrap_px(d, title, tf, int(W * 0.6))[:2]:
        d.text((tx, ty), line, font=tf, fill="white")
        ty += 74 if H > 300 else 60
    d.text((tx, ty + 4), subtitle, font=REG(30 if H > 300 else 26), fill=(255, 235, 235))
    ty += 58 if H > 300 else 46
    if cta and H > 300:
        cf = BOLD(28)
        cw = d.textlength(cta, font=cf)
        d.rounded_rectangle((tx, ty + 10, tx + cw + 56, ty + 66), radius=28, fill="white")
        d.text((tx + 28, ty + 18), cta, font=cf, fill=BRAND_RED)

    # emoji cluster on the right
    positions = [(W - 260, H // 2 - 30), (W - 120, H // 2 - 110), (W - 110, H // 2 + 90), (W - 400, H // 2 + 110)]
    sizes = [140, 90, 90, 70] if H > 300 else [90, 60, 60, 50]
    if H <= 300:
        positions = [(W - 180, H // 2), (W - 70, H // 2 - 50), (W - 300, H // 2 + 40), (W - 60, H // 2 + 60)]
    for e, p, s in zip(emojis, positions, sizes):
        draw_emoji_centered(img, e, p, s)
    path.parent.mkdir(parents=True, exist_ok=True)
    img.convert("RGB").save(path, "WEBP", quality=82, method=6)


def build() -> None:
    out: list[str] = [
        "-- GENERATED by supabase/seed/tools/build_seed.py — do not edit by hand.",
        "-- Demo catalogue: generic product names, placeholder images.",
        "",
    ]
    product_slugs: set[str] = set()

    for ci, cat in enumerate(CATEGORIES):
        cslug = cat["slug"]
        category_tile(IMG_DIR / "categories" / f"{cslug}.webp", cat["icon"], cat["color"])
        out.append(
            "insert into public.categories (name_en, name_mr, slug, image_url, icon, color, sort_order) values "
            f"({sql(cat['en'])}, {sql(cat['mr'])}, {sql(cslug)}, {sql(f'seed/categories/{cslug}.webp')}, "
            f"{sql(cat['icon'])}, {sql(cat['color'])}, {ci + 1});"
        )
        for si, (sslug, sen, smr, sicon) in enumerate(cat["subs"]):
            full = f"{cslug}--{sslug}"
            category_tile(IMG_DIR / "categories" / f"{full}.webp", sicon, cat["color"])
            out.append(
                "insert into public.categories (parent_id, name_en, name_mr, slug, image_url, icon, color, sort_order) "
                f"select id, {sql(sen)}, {sql(smr)}, {sql(full)}, {sql(f'seed/categories/{full}.webp')}, "
                f"{sql(sicon)}, {sql(cat['color'])}, {si + 1} from public.categories where slug = {sql(cslug)};"
            )
        out.append("")

        for pi, (sub_i, name, name_mr, veg, keywords, variants, featured, emoji) in enumerate(cat["products"]):
            pslug = slugify(name)
            if pslug in product_slugs:
                pslug = f"{pslug}-{slugify(variants[0][0])}"
            assert pslug not in product_slugs, pslug
            product_slugs.add(pslug)
            sub_slug = f"{cslug}--{cat['subs'][sub_i][0]}"
            product_tile(IMG_DIR / "products" / f"{pslug}.webp", name, emoji, cat["color"])
            desc = f"{name} from Marawadekar Mall, Pandharpur. Quality checked and delivered fresh to your door."
            tags = [cat["subs"][sub_i][1].lower(), cat["en"].lower()]
            out.append(
                "insert into public.products (category_id, subcategory_id, name_en, name_mr, slug, description, "
                "tags, search_keywords, is_veg, is_featured, max_qty_per_order) "
                f"select c.id, s.id, {sql(name)}, {sql(name_mr or None)}, {sql(pslug)}, {sql(desc)}, "
                f"{sql(tags)}, {sql(keywords)}, {sql(veg)}, {sql(featured)}, 10 "
                f"from public.categories c, public.categories s where c.slug = {sql(cslug)} and s.slug = {sql(sub_slug)};"
            )
            out.append(
                "insert into public.product_images (product_id, url, sort_order) "
                f"select id, {sql(f'seed/products/{pslug}.webp')}, 0 from public.products where slug = {sql(pslug)};"
            )
            for vi, (label, mrp, price, stock) in enumerate(variants):
                sku = f"MM-{ci + 1:02d}{pi + 1:02d}{vi + 1}"
                out.append(
                    "insert into public.product_variants (product_id, label, sku, mrp_paise, price_paise, "
                    "stock_qty, low_stock_threshold, sort_order) "
                    f"select id, {sql(label)}, {sql(sku)}, {mrp * 100}, {price * 100}, {stock}, 5, {vi} "
                    f"from public.products where slug = {sql(pslug)};"
                )
        out.append("")

    out.append("-- Search synonyms (English / Marathi / Hindi spellings)")
    for term, syns in SEARCH_SYNONYMS.items():
        uniq = list(dict.fromkeys(syns))
        out.append(f"insert into public.search_synonyms (term, synonyms) values ({sql(term)}, {sql(uniq)});")

    (SEED_DIR / "02_catalogue.sql").write_text("\n".join(out) + "\n", encoding="utf-8")

    # Banners + offer strip (original artwork in brand colours)
    banner(IMG_DIR / "banners" / "fresh-daily.webp", "Fresh fruits & vegetables, every morning",
           "Handpicked at Marawadekar Mall, Pandharpur", "Shop fresh  →", ["🥦", "🍅", "🍌", "🥕"])
    banner(IMG_DIR / "banners" / "pooja-essentials.webp", "Pooja & festive essentials",
           "Agarbatti, kapur, diyas, prasad and more", "Shop pooja  →", ["🪔", "🌼", "🕯️", "🙏"],
           colors=((232, 93, 4), (190, 18, 60)))
    banner(IMG_DIR / "banners" / "welcome50.webp", "₹50 off your first order",
           "Use code WELCOME50 on orders above ₹299", "Order now  →", ["🛒", "🎉", "🛍️", "✨"],
           colors=((176, 0, 32), (88, 28, 135)))
    banner(IMG_DIR / "banners" / "mall10-strip.webp", "10% off up to ₹100 — code MALL10",
           "On orders above ₹499", "", ["🏷️", "💸", "🛒", "✨"], size=(1200, 260),
           colors=((15, 118, 110), (21, 94, 117)))

    # Brand assets for the apps
    if LOGO.exists():
        (IMG_DIR / "brand").mkdir(parents=True, exist_ok=True)
        Image.open(LOGO).convert("RGB").save(IMG_DIR / "brand" / "logo.webp", "WEBP", quality=90)

    print(f"Wrote {SEED_DIR / '02_catalogue.sql'} and images to {IMG_DIR}")
    print(f"{len(CATEGORIES)} categories, {len(product_slugs)} products")


if __name__ == "__main__":
    build()
