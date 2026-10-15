# -*- coding: utf-8 -*-
import os
from pathlib import Path
from PIL import Image, ImageDraw

def render_logo(size=512):
    # Crear imagen RGBA a resolución 2x para supersampling limpio
    ss = 2
    img_size = size * ss
    img = Image.new("RGBA", (img_size, img_size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    # 1. Gradiente de fondo #0052FF -> #38BDF8
    c1 = (0, 82, 255)     # #0052FF
    c2 = (56, 189, 248)   # #38BDF8

    # Crear máscara de rectángulo redondeado (rx=10/36 * img_size)
    corner_radius = int((10.0 / 36.0) * img_size)
    bg_mask = Image.new("L", (img_size, img_size), 0)
    mask_draw = ImageDraw.Draw(bg_mask)
    mask_draw.rounded_rectangle([0, 0, img_size - 1, img_size - 1], radius=corner_radius, fill=255)

    # Dibujar gradiente diagonal
    grad_img = Image.new("RGBA", (img_size, img_size), (0, 0, 0, 0))
    grad_draw = ImageDraw.Draw(grad_img)
    for i in range(img_size):
        for j in range(img_size):
            t = (i + j) / (2.0 * img_size)
            r = int(c1[0] + (c2[0] - c1[0]) * t)
            g = int(c1[1] + (c2[1] - c1[1]) * t)
            b = int(c1[2] + (c2[2] - c1[2]) * t)
            grad_draw.point((i, j), fill=(r, g, b, 255))

    img.paste(grad_img, (0, 0), bg_mask)
    draw = ImageDraw.Draw(img)

    scale = img_size / 36.0
    bar_radius = int(1.5 * scale)

    # 2. Barras ascendentes
    # Barra 1: x=7, y=21, w=4.5, h=7 (opacidad 0.85)
    b1_box = [int(7 * scale), int(21 * scale), int((7 + 4.5) * scale), int(28 * scale)]
    draw.rounded_rectangle(b1_box, radius=bar_radius, fill=(255, 255, 255, int(255 * 0.85)))

    # Barra 2: x=13.5, y=16, w=4.5, h=12 (opacidad 0.95)
    b2_box = [int(13.5 * scale), int(16 * scale), int((13.5 + 4.5) * scale), int(28 * scale)]
    draw.rounded_rectangle(b2_box, radius=bar_radius, fill=(255, 255, 255, int(255 * 0.95)))

    # Barra 3: x=20, y=11, w=4.5, h=17 (opacidad 1.0)
    b3_box = [int(20 * scale), int(11 * scale), int((20 + 4.5) * scale), int(28 * scale)]
    draw.rounded_rectangle(b3_box, radius=bar_radius, fill=(255, 255, 255, 255))

    # 3. Flecha geométrica ascendente: d="M8 17.5L16 11.5L25.5 6M25.5 6H20.5M25.5 6V11"
    line_w = max(2, int(2.2 * scale))
    # Trayectoria de la flecha
    p1 = (8 * scale, 17.5 * scale)
    p2 = (16 * scale, 11.5 * scale)
    p3 = (25.5 * scale, 6.0 * scale)
    draw.line([p1, p2, p3], fill=(255, 255, 255, 255), width=line_w, joint="curve")

    # Puntas de la flecha
    draw.line([p3, (20.5 * scale, 6.0 * scale)], fill=(255, 255, 255, 255), width=line_w)
    draw.line([p3, (25.5 * scale, 11.0 * scale)], fill=(255, 255, 255, 255), width=line_w)

    # Redimensionar con filtro antialiasing Lanczos
    res = img.resize((size, size), Image.Resampling.LANCZOS)
    return res

def main():
    pub_dir = Path(r"c:\Users\gonro\Desktop\AlphaCEDEAR-Terminal\frontend\public")
    pub_dir.mkdir(parents=True, exist_ok=True)

    # Guardar SVG
    svg_content = '''<svg width="512" height="512" viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="appLogoGradient" x1="0" y1="0" x2="36" y2="36" gradientUnits="userSpaceOnUse">
      <stop stop-color="#0052FF" />
      <stop offset="1" stop-color="#38BDF8" />
    </linearGradient>
  </defs>
  <rect width="36" height="36" rx="10" fill="url(#appLogoGradient)" />
  <rect x="7" y="21" width="4.5" height="7" rx="1.5" fill="#FFFFFF" fill-opacity="0.85" />
  <rect x="13.5" y="16" width="4.5" height="12" rx="1.5" fill="#FFFFFF" fill-opacity="0.95" />
  <rect x="20" y="11" width="4.5" height="17" rx="1.5" fill="#FFFFFF" />
  <path d="M8 17.5L16 11.5L25.5 6M25.5 6H20.5M25.5 6V11" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
</svg>'''
    with open(pub_dir / "favicon.svg", "w", encoding="utf-8") as f:
        f.write(svg_content)
    print("favicon.svg guardado")

    # Generar tamaños PNG
    sizes = {
        "pwa-512x512.png": 512,
        "icon-512.png": 512,
        "pwa-192x192.png": 192,
        "icon-192.png": 192,
        "apple-touch-icon.png": 180,
    }

    img_512 = render_logo(512)
    img_512.save(pub_dir / "pwa-512x512.png", format="PNG")
    img_512.save(pub_dir / "icon-512.png", format="PNG")

    img_192 = render_logo(192)
    img_192.save(pub_dir / "pwa-192x192.png", format="PNG")
    img_192.save(pub_dir / "icon-192.png", format="PNG")

    img_180 = render_logo(180)
    img_180.save(pub_dir / "apple-touch-icon.png", format="PNG")

    # Favicon ICO con múltiples resoluciones (16, 32, 48)
    ico_imgs = [render_logo(s) for s in [16, 32, 48]]
    ico_imgs[0].save(
        pub_dir / "favicon.ico",
        format="ICO",
        sizes=[(16, 16), (32, 32), (48, 48)],
        append_images=ico_imgs[1:]
    )
    print("Todos los iconos PWA generados con éxito.")

if __name__ == "__main__":
    main()
