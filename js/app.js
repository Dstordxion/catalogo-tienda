/* Catálogo digital — lógica principal (JS puro, sin dependencias).
   No hace falta editar este archivo: todo lo del cliente vive en config.js. */
(function () {
  "use strict";

  if (!window.CONFIG) {
    console.error("[catálogo] config.js no cargó o tiene un error (¿falta una coma o unas comillas?).");
  }

  var CONFIG = Object.assign(
    {
      nombreTienda: "Mi tienda",
      eslogan: "",
      logo: "",
      colorPrincipal: "#C2185B",
      whatsapp: "",
      direccion: "",
      horario: "",
      csvUrl: "",
      urlSitio: "",
    },
    window.CONFIG || {}
  );

  var RESPALDO_JSON = "productos.json";
  var TIEMPO_LIMITE_MS = 8000;
  var TODAS = "Todas";

  var estado = { productos: [], categoria: TODAS, busqueda: "" };
  var $ = function (sel) { return document.querySelector(sel); };

  /* ------------------------------------------------------------------ */
  /* Utilidades                                                          */
  /* ------------------------------------------------------------------ */

  // Minúsculas y sin acentos: "Sudadéra " -> "sudadera"
  function normalizar(texto) {
    return String(texto == null ? "" : texto)
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .trim();
  }

  function numeroWhatsApp() {
    return String(CONFIG.whatsapp || "").replace(/\D/g, "");
  }

  function enlaceWhatsApp(mensaje) {
    return "https://wa.me/" + numeroWhatsApp() + "?text=" + encodeURIComponent(mensaje);
  }

  var formatoPrecio = new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });

  // "$1,299.00" -> 1299 ; "" -> null
  function leerPrecio(valor) {
    if (typeof valor === "number") return isFinite(valor) ? valor : null;
    var limpio = String(valor || "").replace(/[^\d.]/g, "");
    if (!limpio) return null;
    var n = parseFloat(limpio);
    return isFinite(n) ? n : null;
  }

  // Solo "no", "false", "0", "agotado"... marcan un producto como agotado.
  // Celda vacía = disponible (más seguro si el cliente olvida llenarla).
  function leerDisponible(valor) {
    if (typeof valor === "boolean") return valor;
    var v = normalizar(valor);
    return ["no", "n", "false", "falso", "0", "agotado", "sin stock", "x"].indexOf(v) === -1;
  }

  function leerTallas(valor) {
    var lista = Array.isArray(valor) ? valor : String(valor || "").split(/[,;/|]+/);
    lista = lista.map(function (t) { return String(t).trim(); }).filter(Boolean);
    return lista.length ? lista : ["Unitalla"];
  }

  // Convierte enlaces "compartir" de Google Drive en imagen directa
  function leerFoto(url) {
    url = String(url || "").trim();
    if (!url) return "";
    if (/drive\.google\.com/.test(url)) {
      var m = url.match(/\/d\/([\w-]{20,})/) || url.match(/[?&]id=([\w-]{20,})/);
      if (m) return "https://drive.google.com/thumbnail?id=" + m[1] + "&sz=w800";
    }
    return url;
  }

  function normalizarProducto(crudo) {
    var nombre = String(crudo.nombre || "").trim();
    if (!nombre) return null;
    return {
      nombre: nombre,
      precio: leerPrecio(crudo.precio),
      tallas: leerTallas(crudo.tallas),
      categoria: String(crudo.categoria || "").trim() || "Otros",
      foto: leerFoto(crudo.foto_url),
      disponible: leerDisponible(crudo.disponible),
    };
  }

  /* ------------------------------------------------------------------ */
  /* CSV                                                                 */
  /* ------------------------------------------------------------------ */

  // Parser CSV que respeta comillas, comas y saltos de línea dentro de celdas
  function parseCSV(texto) {
    var filas = [], fila = [], campo = "", enComillas = false;
    for (var i = 0; i < texto.length; i++) {
      var c = texto[i];
      if (enComillas) {
        if (c === '"') {
          if (texto[i + 1] === '"') { campo += '"'; i++; }
          else enComillas = false;
        } else campo += c;
      } else if (c === '"' && campo === "") {
        enComillas = true; // solo al inicio de la celda, como en el estándar CSV
      } else if (c === ",") {
        fila.push(campo); campo = "";
      } else if (c === "\n" || c === "\r") {
        if (c === "\r" && texto[i + 1] === "\n") i++;
        fila.push(campo); filas.push(fila); fila = []; campo = "";
      } else campo += c;
    }
    if (campo !== "" || fila.length) { fila.push(campo); filas.push(fila); }
    return filas.filter(function (f) { return f.some(function (x) { return x.trim() !== ""; }); });
  }

  function csvAProductos(texto) {
    texto = texto.replace(/^﻿/, "");
    // Si el Sheet no está publicado, Google responde con una página HTML
    if (/^\s*</.test(texto)) throw new Error("La URL no devolvió un CSV (¿el Sheet está publicado?)");
    var filas = parseCSV(texto);
    if (filas.length < 2) throw new Error("El CSV no tiene productos");
    var encabezados = filas[0].map(function (h) { return normalizar(h).replace(/\s+/g, "_"); });
    if (encabezados.indexOf("nombre") === -1) throw new Error("El CSV no tiene la columna 'nombre'");
    return filas.slice(1).map(function (f) {
      var obj = {};
      encabezados.forEach(function (h, i) { obj[h] = (f[i] || "").trim(); });
      return obj;
    });
  }

  /* ------------------------------------------------------------------ */
  /* Carga de datos: Google Sheet (CSV) -> productos.json                */
  /* ------------------------------------------------------------------ */

  function traer(url) {
    var control = new AbortController();
    var temporizador = setTimeout(function () { control.abort(); }, TIEMPO_LIMITE_MS);
    return fetch(url, { signal: control.signal, cache: "no-store" })
      .then(function (r) {
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r;
      })
      .finally(function () { clearTimeout(temporizador); });
  }

  function limpiarLista(lista) {
    return (lista || []).map(normalizarProducto).filter(Boolean);
  }

  function cargarProductos() {
    var desdeCSV = CONFIG.csvUrl
      ? traer(CONFIG.csvUrl)
          .then(function (r) { return r.text(); })
          .then(function (t) {
            var lista = limpiarLista(csvAProductos(t));
            if (!lista.length) throw new Error("El CSV no tiene productos válidos");
            return { productos: lista, fuente: "csv" };
          })
      : Promise.reject(new Error("csvUrl vacío en config.js"));

    return desdeCSV.catch(function (error) {
      if (CONFIG.csvUrl) console.warn("[catálogo] No se pudo leer el Google Sheet, uso el respaldo:", error.message);
      return traer(RESPALDO_JSON)
        .then(function (r) { return r.json(); })
        .then(function (data) {
          var lista = limpiarLista(Array.isArray(data) ? data : data.productos);
          return { productos: lista, fuente: "json" };
        });
    });
  }

  /* ------------------------------------------------------------------ */
  /* Marca: nombre, color, logo, pie                                     */
  /* ------------------------------------------------------------------ */

  function colorValido(hex) {
    return /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(String(hex).trim()) ? String(hex).trim() : "#C2185B";
  }

  // Texto blanco o casi negro según qué contraste mejor con el color principal
  function colorTextoSobre(hex) {
    hex = hex.replace("#", "");
    if (hex.length === 3) hex = hex.replace(/./g, "$&$&");
    var canal = function (i) {
      var c = parseInt(hex.substr(i, 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    };
    var L = 0.2126 * canal(0) + 0.7152 * canal(2) + 0.0722 * canal(4);
    return (1.05 / (L + 0.05)) >= ((L + 0.05) / 0.05) ? "#ffffff" : "#1c1c1e";
  }

  function iniciales(nombre) {
    var palabras = String(nombre).trim().split(/\s+/).filter(Boolean);
    return ((palabras[0] || "?")[0] + (palabras.length > 1 ? palabras[palabras.length - 1][0] : "")).toUpperCase();
  }

  function aplicarMarca() {
    var color = colorValido(CONFIG.colorPrincipal);
    var raiz = document.documentElement.style;
    raiz.setProperty("--primario", color);
    var textoSobrePrimario = colorTextoSobre(color);
    raiz.setProperty("--primario-texto", textoSobrePrimario);
    // Las iniciales van sobre blanco: si el color es muy claro, se usan en oscuro
    raiz.setProperty("--monograma", textoSobrePrimario === "#ffffff" ? color : "#1c1c1e");
    document.querySelector('meta[name="theme-color"]').setAttribute("content", color);
    document.title = CONFIG.nombreTienda + " · Catálogo";

    $("#nombre-tienda").textContent = CONFIG.nombreTienda;
    $("#eslogan").textContent = CONFIG.eslogan || "";

    var logo = $("#logo");
    var favicon = document.createElement("link");
    favicon.rel = "icon";
    var ponerMonograma = function () {
      logo.innerHTML = "";
      var span = document.createElement("span");
      span.className = "monograma";
      span.textContent = iniciales(CONFIG.nombreTienda);
      logo.appendChild(span);
      var svg =
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="32" fill="' + color +
        '"/><text x="32" y="41" font-family="Arial,sans-serif" font-size="26" font-weight="700" text-anchor="middle" fill="' +
        colorTextoSobre(color) + '">' + iniciales(CONFIG.nombreTienda).replace(/[<&]/g, "") + "</text></svg>";
      favicon.href = "data:image/svg+xml," + encodeURIComponent(svg);
    };
    if (CONFIG.logo) {
      var img = document.createElement("img");
      img.src = CONFIG.logo;
      img.alt = "";
      img.onerror = ponerMonograma;
      logo.appendChild(img);
      favicon.href = CONFIG.logo;
    } else {
      ponerMonograma();
    }
    document.head.appendChild(favicon);

    // Pie de página
    var general = enlaceWhatsApp("Hola, vi su catálogo y tengo una pregunta");
    $("#wa-encabezado").href = general;
    $("#pie-wa").href = general;
    $("#pie-nombre").textContent = CONFIG.nombreTienda;
    $("#pie-nombre-2").textContent = CONFIG.nombreTienda;
    $("#anio").textContent = new Date().getFullYear();

    if (CONFIG.direccion) {
      var dir = $("#pie-direccion");
      dir.textContent = CONFIG.direccion;
      dir.href = "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(CONFIG.direccion);
    } else $("#pie-direccion-li").hidden = true;

    if (CONFIG.horario) $("#pie-horario").textContent = CONFIG.horario;
    else $("#pie-horario-li").hidden = true;
  }

  /* ------------------------------------------------------------------ */
  /* Render                                                              */
  /* ------------------------------------------------------------------ */

  function el(etiqueta, clase, texto) {
    var n = document.createElement(etiqueta);
    if (clase) n.className = clase;
    if (texto != null) n.textContent = texto;
    return n;
  }

  function iconoWA() {
    var ns = "http://www.w3.org/2000/svg";
    var svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    var use = document.createElementNS(ns, "use");
    use.setAttribute("href", "#ico-wa");
    svg.appendChild(use);
    return svg;
  }

  function crearTarjeta(p, indice) {
    var card = el("article", "card" + (p.disponible ? "" : " agotado"));
    card.dataset.categoria = normalizar(p.categoria);
    card.dataset.busqueda = normalizar(p.nombre + " " + p.categoria);

    // Foto
    var foto = el("div", "foto");
    if (p.foto) {
      var img = document.createElement("img");
      img.src = p.foto;
      img.alt = p.nombre;
      // Lazy loading: las 4 primeras (visibles al abrir) cargan de inmediato y
      // las 2 primeras con prioridad; el resto solo al acercarse con el scroll.
      img.loading = indice < 4 ? "eager" : "lazy";
      if (indice < 2) img.fetchPriority = "high";
      img.decoding = "async";
      img.width = 800;  // proporción 4:5 para que el navegador reserve el espacio
      img.height = 1000;
      img.onerror = function () { img.remove(); foto.classList.add("sin-foto"); };
      foto.appendChild(img);
    } else foto.classList.add("sin-foto");
    if (!p.disponible) foto.appendChild(el("span", "etiqueta", "Agotado"));
    card.appendChild(foto);

    // Info
    var info = el("div", "info");
    info.appendChild(el("p", "categoria-txt", p.categoria));
    info.appendChild(el("h2", "nombre", p.nombre));
    if (p.precio != null) info.appendChild(el("p", "precio", formatoPrecio.format(p.precio)));

    // Selector de talla
    var grupo = el("fieldset", "tallas");
    grupo.appendChild(el("legend", null, "Talla"));
    var nombreGrupo = "talla-" + indice;
    p.tallas.forEach(function (t) {
      var label = el("label", "talla");
      var radio = document.createElement("input");
      radio.type = "radio";
      radio.name = nombreGrupo;
      radio.value = t;
      radio.disabled = !p.disponible;
      if (p.tallas.length === 1 && p.disponible) radio.checked = true;
      label.appendChild(radio);
      label.appendChild(el("span", null, t));
      grupo.appendChild(label);
    });
    info.appendChild(grupo);

    var aviso = el("p", "aviso", "Elige tu talla");
    aviso.hidden = true;
    aviso.setAttribute("role", "alert");
    info.appendChild(aviso);

    // Botón de WhatsApp
    var boton;
    if (p.disponible) {
      boton = el("a", "btn-wa");
      boton.target = "_blank";
      boton.rel = "noopener";
      boton.href = "#";
      var actualizar = function () {
        var elegida = grupo.querySelector("input:checked");
        if (elegida) {
          boton.href = enlaceWhatsApp("Hola, me interesa " + p.nombre + " en talla " + elegida.value);
          aviso.hidden = true;
        }
      };
      grupo.addEventListener("change", actualizar);
      boton.addEventListener("click", function (e) {
        if (!grupo.querySelector("input:checked")) {
          e.preventDefault();
          aviso.hidden = false;
          grupo.classList.remove("sacudir");
          void grupo.offsetWidth; // reinicia la animación
          grupo.classList.add("sacudir");
          var primera = grupo.querySelector("input");
          if (primera) primera.focus({ preventScroll: true });
        }
      });
      actualizar();
      boton.appendChild(iconoWA());
      boton.appendChild(document.createTextNode("Pedir por WhatsApp"));
    } else {
      boton = el("button", "btn-wa", "Agotado");
      boton.type = "button";
      boton.disabled = true;
    }
    info.appendChild(boton);
    card.appendChild(info);
    return card;
  }

  function mostrarEsqueleto() {
    var grid = $("#productos");
    grid.innerHTML = "";
    for (var i = 0; i < 4; i++) {
      var c = el("div", "card esqueleto");
      c.setAttribute("aria-hidden", "true");
      c.appendChild(el("div", "foto"));
      var info = el("div", "info");
      info.appendChild(el("div", "linea"));
      info.appendChild(el("div", "linea corta"));
      c.appendChild(info);
      grid.appendChild(c);
    }
    $("#estado").textContent = "Cargando catálogo…";
  }

  function renderCategorias() {
    var vistas = {}, categorias = [TODAS];
    estado.productos.forEach(function (p) {
      var clave = normalizar(p.categoria);
      if (!vistas[clave]) { vistas[clave] = true; categorias.push(p.categoria); }
    });
    var nav = $("#categorias");
    nav.innerHTML = "";
    if (categorias.length <= 2) { nav.hidden = true; return; } // con una sola categoría sobra el filtro
    categorias.forEach(function (cat) {
      var b = el("button", "chip", cat);
      b.type = "button";
      b.dataset.valor = cat === TODAS ? TODAS : normalizar(cat);
      b.setAttribute("aria-pressed", String(b.dataset.valor === estado.categoria));
      nav.appendChild(b);
    });
  }

  function renderProductos() {
    var grid = $("#productos");
    grid.innerHTML = "";
    // Disponibles primero, agotados al final (respetando el orden del Sheet)
    var orden = estado.productos.filter(function (p) { return p.disponible; })
      .concat(estado.productos.filter(function (p) { return !p.disponible; }));
    var fragmento = document.createDocumentFragment();
    orden.forEach(function (p, i) { fragmento.appendChild(crearTarjeta(p, i)); });
    grid.appendChild(fragmento);
  }

  function aplicarFiltros() {
    var palabras = normalizar(estado.busqueda).split(/\s+/).filter(Boolean);
    var visibles = 0;
    document.querySelectorAll("#productos .card").forEach(function (card) {
      var okCat = estado.categoria === TODAS || card.dataset.categoria === estado.categoria;
      var okTexto = palabras.every(function (w) { return card.dataset.busqueda.indexOf(w) !== -1; });
      card.hidden = !(okCat && okTexto);
      if (!card.hidden) visibles++;
    });
    $("#vacio").hidden = visibles > 0;
    $("#estado").textContent = visibles === 1 ? "1 producto" : visibles + " productos";
  }

  /* ------------------------------------------------------------------ */
  /* Eventos e inicio                                                    */
  /* ------------------------------------------------------------------ */

  function conectarEventos() {
    $("#categorias").addEventListener("click", function (e) {
      var chip = e.target.closest(".chip");
      if (!chip) return;
      estado.categoria = chip.dataset.valor;
      this.querySelectorAll(".chip").forEach(function (c) {
        c.setAttribute("aria-pressed", String(c === chip));
      });
      chip.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
      aplicarFiltros();
    });

    $("#buscador").addEventListener("input", function (e) {
      estado.busqueda = e.target.value;
      aplicarFiltros();
    });
  }

  function iniciar() {
    aplicarMarca();
    conectarEventos();
    mostrarEsqueleto();

    cargarProductos()
      .then(function (r) {
        estado.productos = r.productos;
        document.body.dataset.fuente = r.fuente; // útil para depurar: "csv" o "json"
        renderCategorias();
        renderProductos();
        aplicarFiltros();
      })
      .catch(function (error) {
        console.error("[catálogo] No se pudieron cargar productos:", error);
        $("#productos").innerHTML = "";
        $("#estado").textContent = "";
        var vacio = $("#vacio");
        vacio.innerHTML = "";
        vacio.appendChild(el("p", null, "No pudimos cargar el catálogo en este momento."));
        var p = el("p");
        var a = el("a", null, "Escríbenos por WhatsApp");
        a.href = enlaceWhatsApp("Hola, quiero ver su catálogo");
        a.target = "_blank";
        a.rel = "noopener";
        p.appendChild(a);
        vacio.appendChild(p);
        vacio.hidden = false;
      });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar);
  else iniciar();
})();
