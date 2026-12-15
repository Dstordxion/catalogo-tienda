/* =====================================================================
   CONFIGURACIÓN DE LA TIENDA
   Para un cliente nuevo, edita SOLO este archivo.
   Reglas: deja las comillas "dobles" y la coma al final de cada línea.
   ===================================================================== */
window.CONFIG = {
  // Nombre que aparece en el encabezado, la pestaña del navegador y el QR
  nombreTienda: "Boutique Lupita",

  // Frase corta debajo del nombre (puede ir vacía: "")
  eslogan: "Moda para toda la familia",

  // Logo: URL de una imagen (cuadrada de preferencia) o ruta dentro del
  // repositorio, p. ej. "img/logo.png". Vacío "" = círculo con las iniciales.
  logo: "",

  // Color principal en formato hexadecimal (#RRGGBB)
  colorPrincipal: "#C2185B",

  // WhatsApp con código de país, sin + ni espacios. México: 52 + 10 dígitos
  whatsapp: "522460000000",

  // Dirección tal como se buscaría en Google Maps
  direccion: "Av. Juárez 25, Centro, 90000 Tlaxcala de Xicohténcatl, Tlax.",

  // Horario libre
  horario: "Lun a Sáb 10:00 – 20:00 · Dom 11:00 – 16:00",

  // URL del Google Sheet publicado como CSV (Archivo › Compartir › Publicar
  // en la web › CSV). Vacío "" = usar solo productos.json
  csvUrl: "",

  // Dirección pública del catálogo (GitHub Pages). La usan generar_qr.py y
  // actualizar_compartir.py
  urlSitio: "https://dstordxion.github.io/catalogo-tienda/",

  // Imagen al compartir el enlace por WhatsApp/Facebook (1200×630).
  // Vacío "" = actualizar_compartir.py genera una con el nombre y el color.
  imagenCompartir: "",
};
