#!/usr/bin/env python3
"""Prepara la vista previa del enlace (WhatsApp, Facebook, etc.) desde config.js.

WhatsApp no ejecuta JavaScript al leer un enlace, así que el título, la
descripción y la imagen deben estar escritos en index.html. Este script:

  1. Si `imagenCompartir` está vacío en config.js, genera img/compartir.png
     (1200×630) con el nombre, eslogan y color de la tienda.
  2. Reescribe en index.html el bloque entre COMPARTIR:INICIO y COMPARTIR:FIN.

Ejecútalo cada vez que cambies nombre, eslogan, color, urlSitio o imagenCompartir:

    python actualizar_compartir.py
"""
from __future__ import annotations

import hashlib
import html
import re
import sys
from pathlib import Path
from urllib.parse import urljoin

from generar_qr import FUENTES_NEGRITA, FUENTES_NORMAL, acomodar_nombre, ancho_texto, fuente, leer_config

try:
    from PIL import Image, ImageDraw, ImageOps
except ImportError:
    sys.exit("Faltan dependencias. Ejecuta:  pip install -r requirements.txt")

CARPETA = Path(__file__).resolve().parent
ANCHO, ALTO = 1200, 630
RUTA_IMAGEN = "img/compartir.png"
INICIO = "<!-- COMPARTIR:INICIO"
FIN = "<!-- COMPARTIR:FIN -->"


def rgb(hex_: str) -> tuple[int, int, int]:
    h = hex_.strip().lstrip("#")
    if len(h) == 3:
        h = "".join(c * 2 for c in h)
    if not re.fullmatch(r"[0-9a-fA-F]{6}", h):
        h = "C2185B"
    return tuple(int(h[i : i + 2], 16) for i in (0, 2, 4))


def texto_sobre(color: tuple[int, int, int]) -> tuple[int, int, int]:
    """Blanco o casi negro, el que contraste más (misma regla que app.js)."""
    def canal(c: int) -> float:
        c /= 255
        return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4
    lum = 0.2126 * canal(color[0]) + 0.7152 * canal(color[1]) + 0.0722 * canal(color[2])
    return (255, 255, 255) if 1.05 / (lum + 0.05) >= (lum + 0.05) / 0.05 else (28, 28, 30)


def iniciales(nombre: str) -> str:
    p = nombre.split()
    return ((p[0][0] if p else "?") + (p[-1][0] if len(p) > 1 else "")).upper()


def ajustar(draw, texto: str, candidatas, tam: int, ancho_max: int):
    while tam > 20:
        f = fuente(candidatas, tam)
        if ancho_texto(draw, texto, f) <= ancho_max:
            return f
        tam -= 4
    return fuente(candidatas, 20)


def generar_imagen(cfg: dict[str, str], destino: Path) -> None:
    fondo = rgb(cfg.get("colorPrincipal", "#C2185B"))
    tinta = texto_sobre(fondo)
    img = Image.new("RGB", (ANCHO, ALTO), fondo)
    d = ImageDraw.Draw(img)
    nombre = cfg.get("nombreTienda", "Mi tienda")
    # Nombre: una línea grande o, si es largo, dos líneas (como en el QR)
    eslogan = cfg.get("eslogan", "")
    f_nombre, lineas = acomodar_nombre(d, nombre, ANCHO - 160, 84)
    if len(lineas) > 1:
        f_nombre, lineas = acomodar_nombre(d, nombre, ANCHO - 160, 64)
    dos_lineas = len(lineas) > 1

    # Círculo con logo (si es un archivo local) o iniciales. Todo va centrado
    # para que sobreviva al recorte cuadrado que hace WhatsApp en algunas vistas.
    diam, cy = (170, 130) if dos_lineas else (200, 150)
    caja = (ANCHO // 2 - diam // 2, cy - diam // 2, ANCHO // 2 + diam // 2, cy + diam // 2)
    d.ellipse(caja, fill="white")
    logo = cfg.get("logo", "")
    ruta_logo = CARPETA / logo if logo and not re.match(r"^https?://", logo) else None
    if ruta_logo and ruta_logo.is_file():
        try:
            foto = ImageOps.fit(Image.open(ruta_logo).convert("RGB"), (diam, diam))
            mascara = Image.new("L", (diam, diam), 0)
            ImageDraw.Draw(mascara).ellipse((0, 0, diam, diam), fill=255)
            img.paste(foto, caja[:2], mascara)
        except OSError:
            ruta_logo = None
    if not (ruta_logo and ruta_logo.is_file()):
        color_ini = fondo if tinta == (255, 255, 255) else (28, 28, 30)
        d.text((ANCHO // 2, cy), iniciales(nombre), font=fuente(FUENTES_NEGRITA, 84), fill=color_ini, anchor="mm")

    alto = f_nombre.size * 1.15 if hasattr(f_nombre, "size") else 70
    y = 300 if dos_lineas else 330
    for linea in lineas:
        d.text((ANCHO // 2, round(y)), linea, font=f_nombre, fill=tinta, anchor="mm")
        y += alto

    if eslogan:
        y_eslogan = round(y - alto / 2 + 44) if dos_lineas else 405
        tam = 32 if dos_lineas else 40
        d.text((ANCHO // 2, y_eslogan), eslogan, font=ajustar(d, eslogan, FUENTES_NORMAL, tam, ANCHO - 200), fill=tinta, anchor="mm")

    # Píldora inferior
    pildora = "Catálogo  ·  Pide por WhatsApp"
    f_p = fuente(FUENTES_NEGRITA, 34)
    w = ancho_texto(d, pildora, f_p) + 80
    y_p = 502 if dos_lineas else 480
    d.rounded_rectangle((ANCHO // 2 - w // 2, y_p, ANCHO // 2 + w // 2, y_p + 72), radius=36, fill=tinta)
    d.text((ANCHO // 2, y_p + 36), pildora, font=f_p, fill=fondo, anchor="mm")

    destino.parent.mkdir(parents=True, exist_ok=True)
    img.save(destino, optimize=True)


def bloque_meta(cfg: dict[str, str], url_imagen: str, tamano_conocido: bool) -> str:
    nombre = cfg.get("nombreTienda", "Mi tienda")
    eslogan = cfg.get("eslogan", "").strip()
    titulo = f"{nombre} · Catálogo"
    base = "Mira nuestro catálogo y pide por WhatsApp."
    desc = f"{eslogan.rstrip('.!')}. {base}" if eslogan else base
    url = cfg.get("urlSitio", "")
    e = lambda t: html.escape(t, quote=True)  # noqa: E731
    lineas = [
        f"{INICIO} (lo genera actualizar_compartir.py: no editar a mano) -->",
        f"<title>{e(titulo)}</title>",
        f'<meta name="description" content="{e(desc)}">',
        '<meta property="og:type" content="website">',
        '<meta property="og:locale" content="es_MX">',
        f'<meta property="og:site_name" content="{e(nombre)}">',
        f'<meta property="og:title" content="{e(titulo)}">',
        f'<meta property="og:description" content="{e(desc)}">',
        f'<meta property="og:url" content="{e(url)}">',
        f'<meta property="og:image" content="{e(url_imagen)}">',
    ]
    if tamano_conocido:
        lineas += [
            '<meta property="og:image:type" content="image/png">',
            f'<meta property="og:image:width" content="{ANCHO}">',
            f'<meta property="og:image:height" content="{ALTO}">',
        ]
    lineas += [
        f'<meta property="og:image:alt" content="{e(nombre)}">',
        '<meta name="twitter:card" content="summary_large_image">',
        f'<link rel="canonical" href="{e(url)}">',
        FIN,
    ]
    return "\n  ".join(lineas)


def main() -> None:
    for flujo in (sys.stdout, sys.stderr):  # consolas de Windows sin UTF-8
        if hasattr(flujo, "reconfigure"):
            flujo.reconfigure(errors="replace")

    cfg = leer_config(CARPETA / "config.js")
    url = cfg.get("urlSitio", "").strip()
    if not re.match(r"^https?://", url):
        sys.exit("Llena urlSitio en config.js con la dirección pública (https://…): "
                 "WhatsApp necesita direcciones completas.")
    if not url.endswith("/"):
        url += "/"
    cfg["urlSitio"] = url

    propia = cfg.get("imagenCompartir", "").strip()
    if propia:
        url_imagen = propia if re.match(r"^https?://", propia) else urljoin(url, propia.lstrip("/"))
        tamano_conocido = False
        print(f"Imagen para compartir: {url_imagen}")
    else:
        destino = CARPETA / RUTA_IMAGEN
        generar_imagen(cfg, destino)
        # ?v=… cambia cuando cambia la imagen, para que WhatsApp no muestre una vieja
        version = hashlib.sha1(destino.read_bytes()).hexdigest()[:8]
        url_imagen = urljoin(url, RUTA_IMAGEN) + f"?v={version}"
        tamano_conocido = True
        print(f"✅ Imagen generada: {RUTA_IMAGEN} ({ANCHO}×{ALTO})")

    index = CARPETA / "index.html"
    texto = index.read_text(encoding="utf-8")
    patron = re.compile(re.escape(INICIO) + r".*?" + re.escape(FIN), re.S)
    if not patron.search(texto):
        sys.exit("No encontré el bloque COMPARTIR:INICIO … COMPARTIR:FIN en index.html")
    index.write_text(patron.sub(lambda _: bloque_meta(cfg, url_imagen, tamano_conocido), texto, count=1), encoding="utf-8")
    print("✅ index.html actualizado (título, descripción e imagen para compartir)")
    if "usuario.github.io" in url:
        print("⚠️  Ojo: urlSitio todavía tiene el valor de ejemplo.", file=sys.stderr)
    print("Sube los cambios (index.html e img/compartir.png) a GitHub.")


if __name__ == "__main__":
    main()
