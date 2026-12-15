#!/usr/bin/env python3
"""Genera un QR en PNG, listo para imprimir, con el nombre de la tienda debajo.

Toma el nombre y la URL de config.js, así que normalmente basta con:

    python generar_qr.py

Opciones:
    --url URL          Usa otra URL en lugar de urlSitio de config.js
    --nombre TEXTO     Usa otro nombre en lugar de nombreTienda
    --leyenda TEXTO    Texto pequeño bajo el nombre ("" para quitarlo)
    --cm N             Ancho impreso en centímetros (por defecto 10)
    --salida ARCHIVO   Nombre del PNG (por defecto qr-<tienda>.png)

Requiere: pip install -r requirements.txt   (qrcode y Pillow)
"""
from __future__ import annotations

import argparse
import re
import sys
import unicodedata
from pathlib import Path

try:
    import qrcode
    from qrcode.constants import ERROR_CORRECT_Q
    from PIL import Image, ImageDraw, ImageFont
except ImportError:
    sys.exit("Faltan dependencias. Ejecuta:  pip install -r requirements.txt")

DPI = 300
CARPETA = Path(__file__).resolve().parent

FUENTES_NEGRITA = [
    "DejaVuSans-Bold.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
    "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
    "/Library/Fonts/Arial Bold.ttf",
    "C:/Windows/Fonts/arialbd.ttf",
]
FUENTES_NORMAL = [
    "DejaVuSans.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
    "/System/Library/Fonts/Supplemental/Arial.ttf",
    "/Library/Fonts/Arial.ttf",
    "C:/Windows/Fonts/arial.ttf",
]


def leer_config(ruta: Path) -> dict[str, str]:
    """Lee las claves `clave: "valor",` de config.js (sin ejecutar JavaScript)."""
    if not ruta.exists():
        return {}
    texto = ruta.read_text(encoding="utf-8")
    patron = re.compile(r"""^\s*(\w+)\s*:\s*(["'])(.*?)(?<!\\)\2\s*,?\s*(?://.*)?$""", re.M)
    return {m.group(1): m.group(3).replace('\\"', '"').replace("\\'", "'") for m in patron.finditer(texto)}


def fuente(candidatas: list[str], tamano: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    for nombre in candidatas:
        try:
            return ImageFont.truetype(nombre, tamano)
        except OSError:
            continue
    try:
        return ImageFont.load_default(size=tamano)  # Pillow >= 10.1
    except TypeError:
        return ImageFont.load_default()


def ancho_texto(draw: ImageDraw.ImageDraw, texto: str, f) -> int:
    x0, _, x1, _ = draw.textbbox((0, 0), texto, font=f)
    return x1 - x0


def acomodar_nombre(draw, nombre: str, ancho_max: int, tam_inicial: int):
    """Devuelve (fuente, líneas) para que el nombre quepa en máximo 2 líneas."""
    tam = tam_inicial
    while tam >= 24:
        f = fuente(FUENTES_NEGRITA, tam)
        if ancho_texto(draw, nombre, f) <= ancho_max:
            return f, [nombre]
        palabras = nombre.split()
        if len(palabras) > 1:
            # Mejor corte en 2 líneas (las más parejas posible)
            mejor = min(
                (
                    (" ".join(palabras[:i]), " ".join(palabras[i:]))
                    for i in range(1, len(palabras))
                ),
                key=lambda par: max(ancho_texto(draw, par[0], f), ancho_texto(draw, par[1], f)),
            )
            if max(ancho_texto(draw, linea, f) for linea in mejor) <= ancho_max:
                return f, list(mejor)
        tam -= 4
    return fuente(FUENTES_NEGRITA, 24), [nombre]


def slug(texto: str) -> str:
    texto = unicodedata.normalize("NFD", texto).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", texto.lower()).strip("-") or "tienda"


def generar(url: str, nombre: str, leyenda: str, cm: float, salida: Path) -> Path:
    ancho_total = round(cm / 2.54 * DPI)  # píxeles a 300 DPI
    margen = round(ancho_total * 0.08)

    qr = qrcode.QRCode(error_correction=ERROR_CORRECT_Q, border=0, box_size=1)
    qr.add_data(url)
    qr.make(fit=True)
    # Módulos enteros (bordes nítidos al imprimir) + zona blanca de 4 módulos por lado
    caja = max(1, ancho_total // (qr.modules_count + 8))
    qr.box_size = caja
    img_qr = qr.make_image(fill_color="black", back_color="white").convert("RGB")
    lado_qr = img_qr.width
    margen = max(margen, (ancho_total - lado_qr) // 2)

    lienzo_tmp = ImageDraw.Draw(Image.new("RGB", (1, 1)))
    f_nombre, lineas = acomodar_nombre(lienzo_tmp, nombre, ancho_total - 2 * margen, round(ancho_total * 0.085))
    f_leyenda = fuente(FUENTES_NORMAL, round(ancho_total * 0.04))

    alto_linea = f_nombre.getbbox("ÁgjÑ")[3] if hasattr(f_nombre, "getbbox") else 40
    espacio = round(ancho_total * 0.05)
    alto_texto = len(lineas) * round(alto_linea * 1.15)
    alto_leyenda = round(ancho_total * 0.07) if leyenda else 0
    alto_total = margen + lado_qr + espacio + alto_texto + alto_leyenda + margen

    img = Image.new("RGB", (ancho_total, alto_total), "white")
    img.paste(img_qr, ((ancho_total - lado_qr) // 2, margen))
    draw = ImageDraw.Draw(img)

    y = margen + lado_qr + espacio
    for linea in lineas:
        draw.text((ancho_total // 2, y), linea, font=f_nombre, fill="black", anchor="mt")
        y += round(alto_linea * 1.15)
    if leyenda:
        draw.text((ancho_total // 2, y + round(ancho_total * 0.015)), leyenda, font=f_leyenda, fill="#555555", anchor="mt")

    img.save(salida, dpi=(DPI, DPI), optimize=True)
    return salida


def main() -> None:
    for flujo in (sys.stdout, sys.stderr):  # consolas de Windows sin UTF-8
        if hasattr(flujo, "reconfigure"):
            flujo.reconfigure(errors="replace")
    cfg = leer_config(CARPETA / "config.js")
    p = argparse.ArgumentParser(description="Genera el QR del catálogo para imprimir.")
    p.add_argument("--url", default=cfg.get("urlSitio", ""))
    p.add_argument("--nombre", default=cfg.get("nombreTienda", "Mi tienda"))
    p.add_argument("--leyenda", default="Escanea y mira nuestro catálogo")
    p.add_argument("--cm", type=float, default=10.0)
    p.add_argument("--salida", type=Path)
    a = p.parse_args()

    if not a.url:
        sys.exit("Falta la URL: llena urlSitio en config.js o usa --url")
    if not re.match(r"^https?://", a.url):
        sys.exit(f"La URL debe empezar con http:// o https:// (recibí: {a.url})")
    if "usuario.github.io" in a.url:
        print("⚠️  Ojo: urlSitio todavía tiene el valor de ejemplo (usuario.github.io).", file=sys.stderr)

    salida = a.salida or CARPETA / f"qr-{slug(a.nombre)}.png"
    generar(a.url, a.nombre, a.leyenda, a.cm, salida)
    print(f"✅ QR listo: {salida}")
    print(f"   Apunta a: {a.url}")
    print(f"   Tamaño de impresión: {a.cm:g} cm de ancho a {DPI} DPI")


if __name__ == "__main__":
    main()
