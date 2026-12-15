#!/usr/bin/env python3
"""Regenera productos.json (el respaldo) a partir del Google Sheet de config.js.

Así, si algún día Google falla, el catálogo muestra los productos del
cliente y no los de ejemplo. Solo usa la librería estándar de Python.

    python actualizar_respaldo.py
    python actualizar_respaldo.py --csv "https://docs.google.com/...output=csv"
"""
from __future__ import annotations

import argparse
import csv
import io
import json
import sys
import unicodedata
import urllib.request
from pathlib import Path

from generar_qr import leer_config

CARPETA = Path(__file__).resolve().parent
NO_DISPONIBLE = {"no", "n", "false", "falso", "0", "agotado", "sin stock", "x"}


def normalizar(texto: str) -> str:
    texto = unicodedata.normalize("NFD", texto or "")
    return "".join(c for c in texto if unicodedata.category(c) != "Mn").strip().lower()


def precio(valor: str):
    limpio = "".join(c for c in valor if c.isdigit() or c == ".")
    try:
        n = float(limpio)
        return int(n) if n.is_integer() else n
    except ValueError:
        return None


def main() -> None:
    for flujo in (sys.stdout, sys.stderr):  # consolas de Windows sin UTF-8
        if hasattr(flujo, "reconfigure"):
            flujo.reconfigure(errors="replace")
    cfg = leer_config(CARPETA / "config.js")
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    p.add_argument("--csv", default=cfg.get("csvUrl", ""))
    a = p.parse_args()
    if not a.csv:
        sys.exit("csvUrl está vacío en config.js (o pasa --csv URL)")

    try:
        with urllib.request.urlopen(a.csv, timeout=20) as r:
            texto = r.read().decode("utf-8-sig")
    except (OSError, ValueError) as e:  # URLError/HTTPError/timeout heredan de OSError
        sys.exit(f"No pude descargar el CSV: {e}\nRevisa csvUrl en config.js; no toqué productos.json")
    if texto.lstrip().startswith("<"):
        sys.exit("La URL devolvió una página web, no un CSV. ¿Publicaste el Sheet como CSV?")

    filas = csv.DictReader(io.StringIO(texto))
    filas.fieldnames = [normalizar(h).replace(" ", "_") for h in (filas.fieldnames or [])]
    if "nombre" not in filas.fieldnames:
        sys.exit(f"El CSV no tiene columna 'nombre'. Columnas encontradas: {filas.fieldnames}")

    productos = []
    for f in filas:
        nombre = (f.get("nombre") or "").strip()
        if not nombre:
            continue
        productos.append({
            "nombre": nombre,
            "precio": precio(f.get("precio") or ""),
            "tallas": (f.get("tallas") or "").strip(),
            "categoria": (f.get("categoria") or "").strip(),
            "foto_url": (f.get("foto_url") or "").strip(),
            "disponible": normalizar(f.get("disponible") or "") not in NO_DISPONIBLE,
        })
    if not productos:
        sys.exit("No encontré productos en el CSV; no toqué productos.json")

    destino = CARPETA / "productos.json"
    destino.write_text(json.dumps(productos, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"✅ productos.json actualizado con {len(productos)} productos")


if __name__ == "__main__":
    main()
