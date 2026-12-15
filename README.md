# Catálogo digital para tiendas de ropa

Plantilla de catálogo web para tiendas locales: los clientes ven los productos
desde el celular, eligen su talla y piden por WhatsApp con un mensaje ya escrito.

- HTML, CSS y JS puro, sin frameworks y sin compilar nada: funciona en **GitHub Pages**.
- La tienda edita sus productos en un **Google Sheet**; el sitio se actualiza solo.
- Si Google falla, se usa **`productos.json`** como respaldo.
- Para cambiar de cliente se edita **solo `config.js`**.

```
├── config.js                ★ Lo único que se edita por cliente
├── productos.json           Respaldo si el Google Sheet no responde
├── plantilla_productos.csv  Para importar en Google Sheets
├── index.html  css/  js/    El sitio (no se toca)
├── img/demo/                Fotos de ejemplo
├── generar_qr.py            QR para imprimir con el nombre de la tienda
└── actualizar_respaldo.py   Copia el Sheet del cliente a productos.json
```

---

## Alta de un cliente nuevo (menos de 15 minutos)

Ten a la mano: nombre de la tienda, WhatsApp, dirección, horario, color
(hexadecimal; puedes sacarlo del logo con https://imagecolorpicker.com) y logo (opcional).

### 1. Copia la plantilla (2 min)
1. En GitHub, abre este repositorio y pulsa **Use this template › Create a new repository**
   (o haz *fork*). En el nombre usa algo corto, p. ej. `boutique-lupita`.
2. Debe ser **público** para que GitHub Pages sea gratis.

### 2. Crea el Google Sheet de productos (4 min)
1. Entra a https://sheets.new.
2. **Archivo › Importar › Subir** y elige `plantilla_productos.csv` ›
   *Reemplazar hoja de cálculo*. Ya quedan las columnas correctas.
3. Reemplaza los productos de ejemplo por los del cliente (o deja algunos para probar).

| Columna      | Qué poner                                   | Ejemplo                    |
|--------------|---------------------------------------------|----------------------------|
| `nombre`     | Nombre del producto (obligatorio)           | Vestido floral             |
| `precio`     | Número; se aceptan `$` y comas              | 549 · $1,299.00            |
| `tallas`     | Separadas por coma, `/` o `;`. Vacío = Unitalla | CH, M, G · 26/28/30    |
| `categoria`  | Texto libre; crea los botones de filtro     | Vestidos                   |
| `foto_url`   | Enlace a la foto (ver abajo)                | https://…/foto.jpg         |
| `disponible` | `si` o `no`. Vacío cuenta como disponible   | no → se ve como *Agotado*  |

**Fotos:** sirve cualquier enlace directo a imagen. Con **Google Drive**, sube
la foto, pulsa *Compartir › Cualquier persona con el enlace* y pega el enlace tal cual:
el catálogo lo convierte solo. Usa fotos verticales (4:5) para que se vean mejor.

### 3. Publica el Sheet como CSV (1 min)
1. **Archivo › Compartir › Publicar en la web**.
2. Elige la hoja de productos y el formato **Valores separados por comas (.csv)** › **Publicar**.
3. Copia la URL (termina en `output=csv`).

### 4. Edita `config.js` (3 min)
En GitHub abre `config.js` › ícono de lápiz ✏️ y llena:

```js
nombreTienda: "Boutique Lupita",
eslogan: "Moda para toda la familia",
logo: "",                       // URL de imagen o vacío para usar iniciales
colorPrincipal: "#C2185B",
whatsapp: "525512345678",       // 52 + 10 dígitos, sin + ni espacios
direccion: "Av. Juárez 123, Centro, Oaxaca, Oax.",
horario: "Lun a Sáb 10:00 – 20:00",
csvUrl: "https://docs.google.com/spreadsheets/d/e/…/pub?output=csv",
urlSitio: "https://TU-USUARIO.github.io/boutique-lupita/",
```

Respeta las comillas `"` y la coma al final de cada línea. Pulsa **Commit changes**.

> Logo: puedes pegar una URL o subir el archivo a la carpeta `img/`
> (*Add file › Upload files*) y poner `logo: "img/logo.png"`.

### 5. Activa GitHub Pages (2 min)
1. **Settings › Pages**.
2. *Source*: **Deploy from a branch** · Branch: **main** · carpeta **/ (root)** › **Save**.
3. Espera 1–2 minutos: la dirección aparece arriba en esa misma página.
   Debe coincidir con `urlSitio`.

### 6. Genera el QR para imprimir (1 min)
En tu computadora, dentro de la carpeta del repositorio:

```bash
pip install -r requirements.txt
```

```bash
python generar_qr.py
```

Se crea `qr-boutique-lupita.png` (10 cm de ancho a 300 DPI) con el nombre
de la tienda debajo. Opciones: `--cm 15` para otro tamaño, `--leyenda ""` para
quitar la frase de abajo y `--url` para otra dirección.

### 7. Revisión final (2 min)
- [ ] Abre el sitio **en tu celular**: se ven logo, color y productos.
- [ ] Filtra por una categoría y busca un producto.
- [ ] Elige una talla › **Pedir por WhatsApp** › abre el chat correcto con el mensaje.
- [ ] Un producto con `disponible = no` se ve gris con la etiqueta *Agotado*.
- [ ] Escanea el QR impreso o en pantalla.
- [ ] *(Recomendado)* Ejecuta `python actualizar_respaldo.py` y sube el
      `productos.json` nuevo, para que el respaldo tenga los productos del cliente
      y no los de ejemplo.

---

## Uso diario (para la tienda)
- **Agregar, cambiar o quitar productos:** edita el Google Sheet. Se refleja en
  el sitio en ~5 minutos (Google tarda en refrescar lo publicado).
- **Marcar agotado:** escribe `no` en `disponible`.
- **Orden:** se respeta el del Sheet; los agotados se muestran al final.

## Probar en tu computadora
Por seguridad, el navegador no lee archivos con doble clic (`file://`).
Levanta un servidor local:

```bash
python -m http.server 8000
```

y abre http://localhost:8000.

## Problemas comunes

| Síntoma | Solución |
|---|---|
| Salen los productos de ejemplo | `csvUrl` vacío o el Sheet no está publicado como **CSV**. En la consola del navegador (F12) aparece el motivo; `document.body.dataset.fuente` dice `csv` o `json`. |
| Página sin color/nombre ("Mi tienda") | Error de sintaxis en `config.js`: falta una coma o unas comillas. |
| Una foto sale como gancho gris | El enlace no es público o no es una imagen. En Drive: *Cualquier persona con el enlace*. |
| WhatsApp abre otro número | `whatsapp` debe ser `52` + 10 dígitos, sin `+`. |
| Cambié el Sheet y no se ve | Espera ~5 min y recarga. |
| Cambié el código y no se ve en Pages | Espera 1–2 min; revisa **Actions** en GitHub. |
