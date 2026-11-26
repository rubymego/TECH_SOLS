// Lógica de la página: voz/foto -> modelos -> solución -> solicitud -> seguimiento
const $ = (id) => document.getElementById(id);
let solicitudes = [];      // copia local para buscar, filtrar y graficar
let solucionActual = null; // última solución sugerida
let diagVoz = null;        // último resultado de POST /predecir
let diagFoto = null;       // último resultado de POST /predecir-imagen
let eleccion = null;       // "voz" o "foto" cuando no coinciden y el técnico elige
let equipoAuto = "";       // último valor que la foto puso en "Equipo"
let fallaAuto = "";        // último texto que la foto puso en "Falla"
let tecnicoAuto = "";      // último técnico que la foto puso en "Técnico asignado"

// Clases del modelo de falla por foto
const CLASES_FOTO = {
  pantalla_rota:  { nombre: "Pantalla rota",    icono: "bi-hammer" },
  teclado_danado: { nombre: "Teclado dañado",   icono: "bi-keyboard" },
  equipo_mojado:  { nombre: "Equipo mojado",    icono: "bi-droplet-fill" },
  equipo_normal:  { nombre: "Sin daño visible", icono: "bi-check-circle-fill" },
};
// Clases del modelo de tipo de equipo
const CLASES_EQUIPO = {
  laptop:    { nombre: "Laptop",    icono: "bi-laptop" },
  impresora: { nombre: "Impresora", icono: "bi-printer" },
  monitor:   { nombre: "Monitor",   icono: "bi-display" },
};
const UMBRAL_EQUIPO = 50; // con menos confianza no se llena "Equipo"
const MAX_FOTO_MB = 5;

// Colores e iconos de cada categoría
const CATEGORIAS = {
  pantalla:  { nombre: "Pantalla",  icono: "bi-display",      color: "#1E6FD9" },
  bateria:   { nombre: "Batería",   icono: "bi-battery-half", color: "#EAB308" },
  software:  { nombre: "Software",  icono: "bi-windows",      color: "#7C5CFF" },
  red:       { nombre: "Red",       icono: "bi-wifi",         color: "#1FBFB0" },
  impresora: { nombre: "Impresora", icono: "bi-printer",      color: "#EC4899" },
  teclado:   { nombre: "Teclado",   icono: "bi-keyboard",     color: "#F97316" },
};

// Clase CSS e icono de cada estado
const ESTADO_INFO = {
  "Pendiente":     { clase: "pendiente",  icono: "bi-hourglass-split" },
  "En reparación": { clase: "reparacion", icono: "bi-wrench-adjustable" },
  "Listo":         { clase: "listo",      icono: "bi-check2-circle" },
  "Entregado":     { clase: "entregado",  icono: "bi-box-seam" },
};

// Título y subtítulo de cada sección en la barra superior
const TITULOS = {
  diagnostico: ["Diagnóstico", "Asistente de diagnóstico por voz y foto"],
  solicitudes: ["Solicitudes", "Historial de solicitudes de servicio"],
  resumen: ["Resumen", "Indicadores y gráficos del servicio"],
};

// Fecha de hoy en el encabezado
$("fechaHoy").textContent = new Date().toLocaleDateString("es-PE", {
  weekday: "long", day: "numeric", month: "long", year: "numeric",
});

// --- Utilidades ---
function escapar(t) {
  const d = document.createElement("div");
  d.textContent = t ?? "";
  return d.innerHTML;
}
function etiquetaCategoria(c) {
  const info = CATEGORIAS[c] || { nombre: c, icono: "bi-tag" };
  return `<span class="etiqueta cat-${escapar(c)}"><i class="bi ${info.icono}"></i>${escapar(info.nombre)}</span>`;
}
function textoCosto(c) {
  return c ? `S/ ${c[0]} - S/ ${c[1]}` : "";
}
function etiquetaFoto(clase) {
  const info = CLASES_FOTO[clase] || { nombre: clase || "Foto", icono: "bi-image" };
  return `<span class="etiqueta clase-foto foto-${escapar(clase)}"><i class="bi ${info.icono}"></i>${escapar(info.nombre)}</span>`;
}
function etiquetaEquipo(tipo) {
  const info = CLASES_EQUIPO[tipo] || { nombre: tipo || "Equipo", icono: "bi-cpu" };
  return `<span class="etiqueta clase-equipo"><i class="bi ${info.icono}"></i>${escapar(info.nombre)}</span>`;
}
function etiquetaPrioridad(p) {
  return `<span class="etiqueta ${escapar(p)}">${escapar(p)}</span>`;
}
function resaltar(id) {
  $(id).classList.remove("resaltado");
  void $(id).offsetWidth;
  $(id).classList.add("resaltado");
}
// Punto medio de un rango "S/ 180 - S/ 450" -> 315
function valorCosto(texto) {
  const n = (String(texto || "").match(/\d+(?:\.\d+)?/g) || []).map(Number);
  if (!n.length) return 0;
  return n.length > 1 ? (n[0] + n[1]) / 2 : n[0];
}
function soles(n) {
  return "S/ " + Math.round(n).toLocaleString("es-PE");
}

// --- Modo oscuro (se recuerda en el navegador) ---
function pintarIconoTema() {
  const oscuro = document.documentElement.dataset.tema === "oscuro";
  $("btnTema").innerHTML = oscuro ? '<i class="bi bi-sun-fill"></i>' : '<i class="bi bi-moon-stars-fill"></i>';
}
$("btnTema").addEventListener("click", () => {
  const oscuro = document.documentElement.dataset.tema !== "oscuro";
  if (oscuro) document.documentElement.dataset.tema = "oscuro";
  else delete document.documentElement.dataset.tema;
  localStorage.setItem("tema", oscuro ? "oscuro" : "claro");
  pintarIconoTema();
  reiniciarGraficos(); // los gráficos toman los colores del tema
});
pintarIconoTema();

// --- Menú lateral: cambiar de vista ---
function mostrarVista(nombre) {
  document.querySelectorAll(".vista").forEach((v) => v.classList.toggle("activa", v.id === "vista-" + nombre));
  document.querySelectorAll(".menu-item").forEach((b) => b.classList.toggle("activo", b.dataset.vista === nombre));
  $("tituloSeccion").textContent = TITULOS[nombre][0];
  $("subtituloSeccion").textContent = TITULOS[nombre][1];
  if (nombre === "resumen") actualizarGraficos();
  window.scrollTo({ top: 0, behavior: "smooth" });
}
document.querySelectorAll(".menu-item").forEach((b) =>
  b.addEventListener("click", () => mostrarVista(b.dataset.vista))
);

// Buscador de la barra superior: lleva a Solicitudes y filtra la tabla
$("buscarGlobal").addEventListener("input", () => {
  $("buscar").value = $("buscarGlobal").value;
  if (!$("vista-solicitudes").classList.contains("activa")) mostrarVista("solicitudes");
  pintarTabla();
});

// --- Reconocimiento de voz (Web Speech API, español de Perú) ---
const Reconocimiento = window.SpeechRecognition || window.webkitSpeechRecognition;
let reconocedor = null;
let grabando = false;

function modoGrabando(activo) {
  grabando = activo;
  $("btnMic").classList.toggle("grabando", activo);
  $("ondasIzq").classList.toggle("activa", activo); // barras animadas
  $("ondasDer").classList.toggle("activa", activo);
}

if (Reconocimiento) {
  reconocedor = new Reconocimiento();
  reconocedor.lang = "es-PE";
  reconocedor.interimResults = true;

  reconocedor.onresult = (e) => {
    // Juntar todo lo que se ha dicho hasta ahora
    $("texto").value = Array.from(e.results).map((r) => r[0].transcript).join(" ");
  };
  reconocedor.onend = () => {
    modoGrabando(false);
    $("estadoMic").textContent = "Listo. Revisa el texto y presiona Diagnosticar";
    if ($("texto").value.trim()) diagnosticar(); // diagnostica al terminar de hablar
  };
  reconocedor.onerror = (e) => {
    $("estadoMic").textContent = "Error del micrófono: " + e.error;
  };
} else {
  $("estadoMic").textContent = "Tu navegador no soporta voz (usa Chrome o Edge). Puedes escribir.";
}

$("btnMic").addEventListener("click", () => {
  if (!reconocedor) return;
  if (grabando) {
    reconocedor.stop();
  } else {
    $("texto").value = "";
    reconocedor.start();
    modoGrabando(true);
    $("estadoMic").textContent = "Escuchando... habla ahora";
  }
});

// --- Integración del modelo: llamar a POST /predecir ---
async function diagnosticar() {
  const texto = $("texto").value.trim();
  if (!texto) return alert("Primero cuenta o escribe la falla");

  const resp = await fetch("/predecir", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ texto }),
  });
  const r = await resp.json();
  if (!resp.ok) return alert(r.error);

  diagVoz = { ...r, texto };
  eleccion = null;
  pintarVoz();
  aplicarDiagnostico();
}
$("btnDiagnosticar").addEventListener("click", diagnosticar);

// Tarjetas de categoría y prioridad de la voz, con su confianza
function pintarVoz() {
  const r = diagVoz;
  $("resCategoria").outerHTML = etiquetaCategoria(r.categoria).replace("<span ", '<span id="resCategoria" ');
  $("resPrioridad").textContent = r.prioridad;
  $("resPrioridad").className = "etiqueta " + r.prioridad;
  $("confCategoria").textContent = `Confianza: ${r.confianza_categoria}%`;
  $("confPrioridad").textContent = `Confianza: ${r.confianza_prioridad}%`;
  $("barCategoria").style.width = "0";
  $("barPrioridad").style.width = "0";
  requestAnimationFrame(() => {
    $("barCategoria").style.width = r.confianza_categoria + "%";
    $("barPrioridad").style.width = r.confianza_prioridad + "%";
  });
}

// --- Diagnóstico por foto: POST /predecir-imagen (equipo + falla) ---
let turnoFoto = 0; // evita mezclar respuestas si se cambia de foto rápido

$("btnFoto").addEventListener("click", () => $("inputFoto").click());
$("inputFoto").addEventListener("change", () => {
  const archivo = $("inputFoto").files[0];
  $("inputFoto").value = ""; // permite volver a elegir la misma foto
  if (archivo) analizarFoto(archivo);
});
$("btnQuitarFoto").addEventListener("click", () => {
  turnoFoto++;
  diagFoto = null;
  eleccion = null;
  $("fotoPrevia").classList.add("oculto");
  llenarEquipo();
  llenarTecnico();
  if ($("falla").value === fallaAuto) $("falla").value = "";
  fallaAuto = "";
  aplicarDiagnostico();
});

// Las fotos del celular suelen pesar más de 5 MB: se reducen antes de enviarlas
async function reducirFoto(archivo) {
  if (archivo.size <= MAX_FOTO_MB * 1024 * 1024) return archivo;
  const img = await createImageBitmap(archivo);
  const escala = Math.min(1, 1600 / Math.max(img.width, img.height));
  const lienzo = document.createElement("canvas");
  lienzo.width = Math.round(img.width * escala);
  lienzo.height = Math.round(img.height * escala);
  lienzo.getContext("2d").drawImage(img, 0, 0, lienzo.width, lienzo.height);
  const blob = await new Promise((ok) => lienzo.toBlob(ok, "image/jpeg", 0.85));
  return new File([blob], archivo.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
}

// Valida, reduce y envía una foto; devuelve { ok, datos }
async function enviarFoto(url, original) {
  const ext = original.name.split(".").pop().toLowerCase();
  if (!["jpg", "jpeg", "png"].includes(ext)) return { ok: false, datos: { error: "Formato no permitido. Usa una foto JPG, JPEG o PNG" } };
  try {
    const archivo = await reducirFoto(original);
    if (archivo.size > MAX_FOTO_MB * 1024 * 1024) throw new Error(`La foto supera el máximo de ${MAX_FOTO_MB} MB`);
    const form = new FormData();
    form.append("foto", archivo);
    const resp = await fetch(url, { method: "POST", body: form });
    const datos = await resp.json().catch(() => ({ error: "Respuesta no válida del servidor" }));
    return { ok: resp.ok, datos };
  } catch (err) {
    return { ok: false, datos: { error: err.message || "No se pudo conectar con el servidor" } };
  }
}

function estadoFoto(texto, clase = "") {
  $("estadoFoto").textContent = texto;
  $("estadoFoto").className = clase;
}

async function analizarFoto(original) {
  const turno = ++turnoFoto;
  $("imgPrevia").src = URL.createObjectURL(original);
  $("nombreFoto").textContent = original.name;
  $("fotoPrevia").classList.remove("oculto");
  estadoFoto("Analizando foto...", "analizando");

  const { ok, datos: r } = await enviarFoto("/predecir-imagen", original);
  if (turno !== turnoFoto) return; // llegó una foto más nueva

  if (!ok) {
    diagFoto = null;
    estadoFoto(r.error || "No se pudo analizar la foto", "error");
    llenarEquipo();
    llenarTecnico();
    aplicarDiagnostico();
    return;
  }
  diagFoto = r;
  eleccion = null;
  const partes = [];
  if (r.equipo_identificado) partes.push(`${r.nombre_equipo} ${r.confianza_equipo}%`);
  if (r.falla) partes.push(`${r.nombre_falla} ${r.confianza_falla}%`);
  estadoFoto(partes.join(" · ") || "Foto analizada", "listo");
  llenarEquipo();
  llenarTecnico();
  pintarFoto();
  aplicarDiagnostico();
}

// Campo "Equipo": solo se llena si la confianza es suficiente y el técnico no escribió otro
function llenarEquipo() {
  const aviso = $("avisoEquipo");
  const actual = $("equipo").value.trim();
  const esAuto = actual === equipoAuto;
  aviso.classList.add("oculto");
  aviso.className = "aviso-campo oculto";

  if (!diagFoto || !diagFoto.tipo_equipo) {
    // Sin foto (o sin modelo de equipo): quitar lo que puso la foto
    if (esAuto) $("equipo").value = "";
    equipoAuto = "";
    return;
  }
  if (!diagFoto.equipo_identificado) {
    if (esAuto) $("equipo").value = "";
    equipoAuto = "";
    aviso.textContent = "No se pudo identificar el equipo, escríbelo";
    aviso.className = "aviso-campo alerta";
    return;
  }
  if (!actual || esAuto) {
    $("equipo").value = diagFoto.nombre_equipo;
    equipoAuto = diagFoto.nombre_equipo;
    resaltar("equipo");
    aviso.textContent = `Detectado por foto (${diagFoto.confianza_equipo}%). Puedes corregirlo.`;
  } else {
    aviso.textContent = `La foto detectó: ${diagFoto.nombre_equipo} (${diagFoto.confianza_equipo}%)`;
  }
  aviso.className = "aviso-campo";
}

// Campo "Técnico asignado": se elige según la falla o el equipo detectado.
// Solo se cambia si está vacío o si lo puso la foto; si el técnico eligió otro, se respeta.
function llenarTecnico() {
  const sel = $("tecnico");
  const aviso = $("avisoTecnico");
  const d = diagFoto;
  // Primero la falla (ej. pantalla rota); si no hay regla, el tipo de equipo (ej. impresora)
  let sugerido = "";
  if (d) sugerido = TECNICO_POR_DETECCION[d.falla] || (d.equipo_identificado ? TECNICO_POR_DETECCION[d.tipo_equipo] : "") || "";
  const libre = !sel.value || sel.value === tecnicoAuto;
  aviso.className = "aviso-campo oculto";

  if (!sugerido) {
    if (tecnicoAuto && sel.value === tecnicoAuto) sel.value = ""; // quitar lo que puso la foto
    tecnicoAuto = "";
    return;
  }
  if (libre) {
    sel.value = sugerido;
    tecnicoAuto = sugerido;
    resaltar("tecnico");
    aviso.textContent = "Asignado automáticamente según la foto. Puedes cambiarlo.";
  } else {
    aviso.textContent = `Sugerido según la foto: ${sugerido}`;
  }
  aviso.className = "aviso-campo";
}

// Una línea del resultado: "Equipo: Laptop (87%)" + barra
function lineaDeteccion(idTexto, idBarra, titulo, etiqueta, conf, valido, sinModelo, vivo = false) {
  const barra = $(idBarra);
  barra.parentElement.classList.toggle("oculto", conf == null);
  barra.parentElement.classList.toggle("baja-conf", conf != null && !valido);
  if (conf == null) {
    $(idTexto).innerHTML = `<b>${titulo}:</b> <span class="sin-dato">${sinModelo}</span>`;
    return;
  }
  $(idTexto).innerHTML = `<b>${titulo}:</b> ${valido ? etiqueta : '<span class="sin-dato">No identificado</span>'} <em>(${conf}%)</em>`;
  if (vivo) { barra.style.width = conf + "%"; return; } // en vivo la barra se mueve sin volver a 0
  barra.style.width = "0";
  requestAnimationFrame(() => { barra.style.width = conf + "%"; });
}

// Tarjeta del resultado de la foto (r = resultado; vivo = cuadro de la cámara)
function pintarFoto(r = diagFoto, vivo = false) {
  $("resFotoImg").src = r.url_foto;
  $("chipVivo").classList.toggle("oculto", !vivo);
  lineaDeteccion("resEquipo", "barEquipo", "Equipo", etiquetaEquipo(r.tipo_equipo),
    r.confianza_equipo, r.equipo_identificado, "modelo no disponible", vivo);
  lineaDeteccion("resFalla", "barFalla", "Falla", etiquetaFoto(r.falla),
    r.confianza_falla, true, "modelo no disponible", vivo);
  $("avisosFoto").innerHTML = (r.avisos || []).map((a) =>
    `<small class="aviso-foto"><i class="bi bi-info-circle-fill"></i> ${escapar(a)}</small>`).join("");
}

// --- Cámara en vivo (getUserMedia): analiza un cuadro cada 1.5 segundos ---
const INTERVALO_CAMARA = 1500;
let flujoCamara = null;      // video de la cámara abierta
let relojCamara = null;      // temporizador que toma los cuadros
let enviandoCuadro = false;  // no se envía otro cuadro hasta que responda el anterior
let turnoCamara = 0;         // descarta respuestas que llegan después de cerrar
let urlCuadro = "";          // miniatura del último cuadro analizado

// Mensaje sencillo según el tipo de error de la cámara
function mensajeErrorCamara(err) {
  switch (err && err.name) {
    case "NotAllowedError":
    case "SecurityError":
      return "No diste permiso para usar la cámara. Actívalo desde el candado de la barra de direcciones o usa «Subir o tomar foto del equipo».";
    case "NotFoundError":
    case "OverconstrainedError":
      return "No se encontró ninguna cámara en este equipo. Usa «Subir o tomar foto del equipo».";
    case "NotReadableError":
      return "La cámara está siendo usada por otra aplicación. Ciérrala e inténtalo otra vez.";
    default:
      return "No se pudo abrir la cámara. Usa «Subir o tomar foto del equipo».";
  }
}

function errorCamara(texto) {
  $("errorCamara").textContent = texto;
  $("errorCamara").classList.toggle("oculto", !texto);
}

function estadoCamara(texto, clase = "") {
  $("estadoCamara").textContent = texto;
  $("estadoCamara").className = "camara-estado " + clase;
}

// Pide la cámara trasera del celular si existe (en la PC usa la que haya).
// Si falla por algo que no es el permiso (p. ej. la cámara aún se está liberando), reintenta una vez.
async function pedirCamara() {
  try {
    return await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: false,
    });
  } catch (err) {
    if (err.name === "NotAllowedError" || err.name === "SecurityError") throw err;
    await new Promise((ok) => setTimeout(ok, 700));
    return navigator.mediaDevices.getUserMedia({ video: true, audio: false });
  }
}

async function abrirCamara() {
  errorCamara("");
  if (flujoCamara) return;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    return errorCamara("Este navegador no permite usar la cámara aquí. Abre la página en http://localhost:5000 con Chrome o Edge, o usa «Subir o tomar foto del equipo».");
  }
  const turno = ++turnoCamara;
  $("btnCamara").disabled = true;
  $("btnCapturar").disabled = true;
  $("camaraCaja").classList.remove("oculto");
  estadoCamara("Encendiendo la cámara...");
  try {
    const flujo = await pedirCamara();
    if (turno !== turnoCamara) return flujo.getTracks().forEach((t) => t.stop()); // se cerró mientras pedía permiso
    flujoCamara = flujo;
    $("videoCamara").srcObject = flujo;
    await $("videoCamara").play().catch(() => {});
    $("btnCapturar").disabled = false;
    estadoCamara("Apunta la cámara al equipo. Se analiza cada 1.5 segundos.");
    relojCamara = setInterval(analizarCuadro, INTERVALO_CAMARA);
    analizarCuadro();
  } catch (err) {
    if (turno !== turnoCamara) return;
    cerrarCamara();
    errorCamara(mensajeErrorCamara(err));
  }
}

// Detiene el video y libera la cámara. restaurar=true vuelve a mostrar el diagnóstico que había
function cerrarCamara(restaurar = true) {
  const estabaAbierta = !$("camaraCaja").classList.contains("oculto");
  turnoCamara++;
  clearInterval(relojCamara);
  relojCamara = null;
  if (flujoCamara) flujoCamara.getTracks().forEach((t) => t.stop());
  flujoCamara = null;
  $("videoCamara").srcObject = null;
  $("camaraCaja").classList.add("oculto");
  $("btnCamara").disabled = false;
  $("chipVivo").classList.add("oculto");
  if (estabaAbierta && restaurar) {
    aplicarDiagnostico();
    if (diagFoto) pintarFoto();
  }
}

// Copia el cuadro actual del video a un canvas (ancho máximo en píxeles)
function cuadroActual(anchoMax) {
  const video = $("videoCamara");
  if (!video.videoWidth) return null; // el video aún no tiene imagen
  const escala = Math.min(1, anchoMax / video.videoWidth);
  const lienzo = document.createElement("canvas");
  lienzo.width = Math.round(video.videoWidth * escala);
  lienzo.height = Math.round(video.videoHeight * escala);
  lienzo.getContext("2d").drawImage(video, 0, 0, lienzo.width, lienzo.height);
  return lienzo;
}
const lienzoABlob = (lienzo, calidad) => new Promise((ok) => lienzo.toBlob(ok, "image/jpeg", calidad));

// Envía un cuadro a /predecir-imagen (vivo=1: el servidor no lo guarda) y actualiza el resultado
async function analizarCuadro() {
  if (!flujoCamara || enviandoCuadro) return;
  const lienzo = cuadroActual(640);
  if (!lienzo) return;
  enviandoCuadro = true;
  const turno = turnoCamara;
  try {
    const blob = await lienzoABlob(lienzo, 0.8);
    const form = new FormData();
    form.append("foto", blob, "cuadro.jpg");
    form.append("vivo", "1");
    const resp = await fetch("/predecir-imagen", { method: "POST", body: form });
    const r = await resp.json().catch(() => ({ error: "Respuesta no válida del servidor" }));
    if (turno !== turnoCamara) return; // la cámara se cerró mientras tanto
    if (!resp.ok) return estadoCamara(r.error || "No se pudo analizar la imagen", "error");

    if (urlCuadro) URL.revokeObjectURL(urlCuadro);
    urlCuadro = URL.createObjectURL(blob);
    // Mostrar en el panel "Resultado del diagnóstico" sin tocar el formulario
    $("sinResultado").classList.add("oculto");
    $("resultado").classList.remove("oculto");
    $("resultadoFoto").classList.remove("oculto");
    $("resultadoVoz").classList.toggle("oculto", !diagVoz);           // sin voz no se muestran cajas vacías
    $("cajaSolucion").classList.toggle("oculto", !solucionActual);    // la solución aparece al capturar
    pintarFoto({ ...r, url_foto: urlCuadro }, true);
    actualizarUrgencia(r.falla || null);
    const partes = [r.equipo_identificado ? `${r.nombre_equipo} ${r.confianza_equipo}%` : "Equipo no identificado"];
    if (r.falla) partes.push(`${r.nombre_falla} ${r.confianza_falla}%`);
    estadoCamara(`En vivo: ${partes.join(" · ")}`);
  } catch (err) {
    if (turno === turnoCamara) estadoCamara("No se pudo conectar con el servidor", "error");
  } finally {
    enviandoCuadro = false;
  }
}

// Congela el cuadro actual y lo usa como foto del diagnóstico (igual que subir un archivo)
async function capturarFoto() {
  const lienzo = cuadroActual(1600);
  if (!lienzo) return;
  $("videoCamara").pause(); // congela la imagen
  const blob = await lienzoABlob(lienzo, 0.9);
  const f = new Date();
  const dos = (n) => String(n).padStart(2, "0");
  const nombre = `camara_${f.getFullYear()}${dos(f.getMonth() + 1)}${dos(f.getDate())}_${dos(f.getHours())}${dos(f.getMinutes())}${dos(f.getSeconds())}.jpg`;
  cerrarCamara(false);
  analizarFoto(new File([blob], nombre, { type: "image/jpeg" })); // miniatura, Equipo, solución, tiempo y costo
}

$("btnCamara").addEventListener("click", abrirCamara);
$("btnCapturar").addEventListener("click", capturarFoto);
$("btnCerrarCamara").addEventListener("click", () => cerrarCamara());
$("inputFoto").addEventListener("change", () => cerrarCamara(false)); // si sube un archivo, se apaga la cámara
window.addEventListener("pagehide", () => cerrarCamara(false));      // liberar la cámara al salir

// --- Combinar voz y foto ---
const ORDEN_PRIORIDAD = { baja: 1, media: 2, alta: 3 };

// Dos fuentes independientes que coinciden: 1 - (1-a)(1-b)
function confianzaCombinada(a, b) {
  const c = Math.round((1 - (1 - a / 100) * (1 - b / 100)) * 1000) / 10;
  return Math.min(c, 99.9); // nunca se muestra 100%: siempre hay margen de error
}

// Aplica el diagnóstico y luego revisa si hay que atender primero
function aplicarDiagnostico() {
  aplicarDiagnosticoBase();
  actualizarUrgencia();
}

// Aviso rojo "Atender primero": prioridad alta o falla urgente (ej. equipo mojado).
// fallaVivo: falla del cuadro de la cámara en vivo (si no se pasa, se usa la foto analizada)
function actualizarUrgencia(fallaVivo) {
  const falla = fallaVivo !== undefined ? fallaVivo : (diagFoto && diagFoto.falla);
  const motivos = [];
  if ($("prioridad").value === "alta") motivos.push("Prioridad alta");
  if (FALLAS_URGENTES.includes(falla)) motivos.push(`Falla detectada: ${CLASES_FOTO[falla]?.nombre || falla}`);
  $("avisoUrgente").classList.toggle("oculto", !motivos.length);
  $("motivoUrgente").textContent = motivos.join(" · ");
}

// Una solicitud guardada es urgente si tiene prioridad alta o una falla urgente
function esUrgente(s) {
  return s.prioridad === "alta" || FALLAS_URGENTES.includes(s.falla_foto);
}
const ETIQUETA_URGENTE = '<span class="etiqueta urgente"><i class="bi bi-exclamation-octagon-fill"></i> Urgente</span>';

function aplicarDiagnosticoBase() {
  const foto = diagFoto && diagFoto.falla ? diagFoto : null; // foto con falla detectada
  const hay = diagVoz || diagFoto;
  $("sinResultado").classList.toggle("oculto", !!hay);
  $("resultado").classList.toggle("oculto", !hay);
  $("resultadoVoz").classList.toggle("oculto", !diagVoz);
  $("resultadoFoto").classList.toggle("oculto", !diagFoto);
  $("combinacion").classList.add("oculto");
  if (!hay) return;

  // Solo voz: igual que antes
  if (!foto && diagVoz) return llenarSolicitud(diagVoz.categoria, diagVoz.prioridad, diagVoz.texto);
  // Foto sin falla (falta el modelo de falla) y sin voz: nada que llenar
  if (!foto) {
    solucionActual = null;
    $("cajaSolucion").classList.add("oculto");
    return;
  }
  // Solo foto
  if (!diagVoz) return llenarSolicitud(foto.categoria, foto.prioridad, foto.texto_clave);

  // Voz y foto: el texto de ambos ayuda a elegir la solución y las alertas
  const textoAmbos = `${diagVoz.texto} ${foto.texto_clave}`;
  const caja = $("combinacion");
  caja.classList.remove("oculto");

  if (diagVoz.categoria === foto.categoria) {
    const conf = confianzaCombinada(diagVoz.confianza_categoria, foto.confianza_falla);
    const prioridad = ORDEN_PRIORIDAD[foto.prioridad] > ORDEN_PRIORIDAD[diagVoz.prioridad]
      ? foto.prioridad : diagVoz.prioridad; // la más urgente
    caja.className = "combinacion coincide";
    caja.innerHTML = `
      <div class="comb-cab">
        <i class="bi bi-check2-all"></i>
        <div><strong>La voz y la foto coinciden</strong><span>Ambas indican ${etiquetaCategoria(diagVoz.categoria)}</span></div>
        <b>${conf}%</b>
      </div>
      <div class="barra"><span style="width:${conf}%"></span></div>
      <small class="confianza">Confianza combinada · Voz ${diagVoz.confianza_categoria}% · Foto ${foto.confianza_falla}%</small>`;
    return llenarSolicitud(diagVoz.categoria, prioridad, textoAmbos);
  }

  // No coinciden: mostrar ambos y que el técnico elija
  const opcion = (fuente, icono, titulo, cat, pri, conf) => `
    <button type="button" class="comb-opcion ${eleccion === fuente ? "elegida" : ""}" data-fuente="${fuente}">
      <small><i class="bi ${icono}"></i> ${titulo}</small>
      <span class="comb-etiquetas">${etiquetaCategoria(cat)}${etiquetaPrioridad(pri)}</span>
      <small class="confianza">Confianza: ${conf}%</small>
      <span class="comb-usar">${eleccion === fuente ? '<i class="bi bi-check-circle-fill"></i> Elegido' : "Usar este"}</span>
    </button>`;
  caja.className = "combinacion distinta";
  caja.innerHTML = `
    <div class="comb-cab">
      <i class="bi bi-signpost-split-fill"></i>
      <div><strong>La voz y la foto no coinciden</strong><span>Revisa el equipo y elige el diagnóstico correcto</span></div>
    </div>
    <div class="comb-opciones">
      ${opcion("voz", "bi-mic-fill", "Según la voz", diagVoz.categoria, diagVoz.prioridad, diagVoz.confianza_categoria)}
      ${opcion("foto", "bi-camera-fill", `Según la foto (${escapar(foto.nombre_falla)})`, foto.categoria, foto.prioridad, foto.confianza_falla)}
    </div>`;

  if (!eleccion) {
    // Hasta que elija, la categoría y prioridad quedan vacías (el formulario las exige)
    $("categoria").value = "";
    $("prioridad").value = "";
    $("costo").value = "";
    solucionActual = null;
    $("cajaSolucion").classList.add("oculto");
    return;
  }
  const d = eleccion === "voz" ? diagVoz : foto;
  llenarSolicitud(d.categoria, d.prioridad, textoAmbos);
}

$("combinacion").addEventListener("click", (e) => {
  const b = e.target.closest(".comb-opcion");
  if (!b) return;
  eleccion = b.dataset.fuente;
  aplicarDiagnostico();
});

// Llenar la solicitud automáticamente
function llenarSolicitud(categoria, prioridad, textoSolucion) {
  mostrarSolucion(categoria, textoSolucion);
  if (diagVoz) {
    $("falla").value = diagVoz.texto;
  } else {
    // Texto automático de la foto (se reemplaza si cambia la foto, no si el técnico lo editó)
    const actual = $("falla").value.trim();
    const nuevo = `Diagnóstico por foto: ${diagFoto.nombre_falla}`;
    if (!actual || actual === fallaAuto) {
      $("falla").value = nuevo;
      fallaAuto = nuevo;
    }
  }
  $("categoria").value = categoria;
  $("prioridad").value = prioridad;
  $("solucion").value = "";
  $("costo").value = solucionActual ? textoCosto(solucionActual.costo) : "";
}

$("prioridad").addEventListener("change", () => actualizarUrgencia());

// --- Solución sugerida (diccionario en soluciones.js) ---
function mostrarSolucion(categoria, texto) {
  solucionActual = sugerirSolucion(categoria, texto);
  $("cajaSolucion").classList.toggle("oculto", !solucionActual);
  if (!solucionActual) return;

  const s = solucionActual;
  $("alertasRiesgo").innerHTML = s.riesgos.map((m) =>
    `<div class="alerta-riesgo"><i class="bi bi-exclamation-triangle-fill"></i><span>${escapar(m)}</span></div>`
  ).join("");
  $("solDiagnostico").textContent = s.diagnostico;
  $("solPasos").innerHTML = s.pasos.map((p) => `<li>${escapar(p)}</li>`).join("");
  $("solTiempo").textContent = s.tiempo;
  $("solRepuesto").innerHTML = s.repuesto
    ? '<i class="bi bi-box-seam"></i> <b class="repuesto-si">Necesita repuesto</b>'
    : '<i class="bi bi-check2-circle"></i> <b class="repuesto-no">Sin repuesto</b>';
  $("solCosto").textContent = textoCosto(s.costo);

  // Reiniciar la animación de la tarjeta
  $("cajaSolucion").style.animation = "none";
  void $("cajaSolucion").offsetWidth;
  $("cajaSolucion").style.animation = "";
}

// Copiar la solución (y su costo) a la solicitud
$("btnUsarSolucion").addEventListener("click", () => {
  if (!solucionActual) return;
  const s = solucionActual;
  const riesgo = s.riesgos.length ? "⚠ RIESGO. " : "";
  $("solucion").value = `${riesgo}${s.diagnostico} Tiempo: ${s.tiempo}. ${s.repuesto ? "Necesita repuesto." : "Sin repuesto."}`;
  $("costo").value = textoCosto(s.costo);
  ["solucion", "costo"].forEach(resaltar);
  $("solucion").scrollIntoView({ behavior: "smooth", block: "center" });
});

// --- Historial por cliente ---
function pintarHistorial() {
  const nombre = normalizar($("cliente").value.trim());
  const caja = $("historialCliente");
  if (nombre.length < 3) return caja.classList.add("oculto");

  const previas = solicitudes.filter((s) => normalizar(s.cliente).includes(nombre)).reverse();
  caja.classList.remove("oculto");
  if (!previas.length) {
    caja.innerHTML = `<div class="historial-cab nuevo"><i class="bi bi-person-plus-fill"></i><span><b>Cliente nuevo.</b> No tiene solicitudes anteriores.</span></div>`;
    return;
  }
  const nombres = [...new Set(previas.map((s) => s.cliente))];
  const titulo = nombres.length === 1
    ? `<b>${escapar(nombres[0])}</b> trajo equipos <b>${previas.length} ${previas.length === 1 ? "vez" : "veces"}</b>`
    : `<b>${previas.length} solicitudes</b> de clientes que coinciden`;
  const telefono = previas.find((s) => s.telefono)?.telefono;
  caja.innerHTML = `
    <div class="historial-cab">
      <i class="bi bi-clock-history"></i><span>${titulo}</span>
      ${telefono && !$("telefono").value ? `<button type="button" class="historial-tel" data-tel="${escapar(telefono)}"><i class="bi bi-telephone-fill"></i> Usar ${escapar(telefono)}</button>` : ""}
    </div>
    <ul class="historial-lista">
      ${previas.slice(0, 4).map((s) => `
        <li>
          <span class="h-fecha">${escapar(s.fecha.split(" ")[0])}</span>
          <span class="h-equipo">${escapar(s.equipo)}${nombres.length > 1 ? ` · <small>${escapar(s.cliente)}</small>` : ""}</span>
          ${etiquetaCategoria(s.categoria)}
          <span class="estado-chip ${ESTADO_INFO[s.estado]?.clase || ""}">${escapar(s.estado)}</span>
        </li>`).join("")}
    </ul>
    ${previas.length > 4 ? `<p class="historial-mas">y ${previas.length - 4} más...</p>` : ""}`;
}
$("cliente").addEventListener("input", pintarHistorial);
$("historialCliente").addEventListener("click", (e) => {
  const b = e.target.closest(".historial-tel");
  if (!b) return;
  $("telefono").value = b.dataset.tel;
  b.remove();
});

// --- Guardar solicitud ---
$("formSolicitud").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = diagFoto;
  const datos = {
    cliente: $("cliente").value,
    telefono: $("telefono").value,
    equipo: $("equipo").value,
    tecnico: $("tecnico").value,
    falla: $("falla").value,
    categoria: $("categoria").value,
    prioridad: $("prioridad").value,
    costo: $("costo").value,
    solucion: $("solucion").value,
    // Datos de la solución sugerida (para la proforma)
    diagnostico: solucionActual ? solucionActual.diagnostico : "",
    pasos: solucionActual ? solucionActual.pasos : [],
    tiempo: solucionActual ? solucionActual.tiempo : "",
    // Diagnóstico por foto (vacío si no se usó)
    foto: f ? f.foto : "",
    falla_foto: f && f.falla ? f.falla : "",
    confianza_falla: f && f.falla ? f.confianza_falla : null,
    tipo_equipo: f && f.equipo_identificado ? f.tipo_equipo : "",
    confianza_equipo: f && f.equipo_identificado ? f.confianza_equipo : null,
  };
  const resp = await fetch("/solicitudes", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(datos),
  });
  const r = await resp.json();
  $("mensaje").className = resp.ok ? "mensaje" : "mensaje error";
  $("mensaje").textContent = resp.ok ? `✔ Solicitud ${r.codigo} guardada como Pendiente` : r.error;
  if (resp.ok) {
    $("formSolicitud").reset();
    $("texto").value = "";
    $("resultado").classList.add("oculto");
    $("sinResultado").classList.remove("oculto");
    $("historialCliente").classList.add("oculto");
    solucionActual = null;
    diagVoz = diagFoto = eleccion = null;
    equipoAuto = fallaAuto = tecnicoAuto = "";
    turnoFoto++;
    $("fotoPrevia").classList.add("oculto");
    $("avisoEquipo").className = "aviso-campo oculto";
    $("avisoTecnico").className = "aviso-campo oculto";
    cerrarCamara(); // por si quedó abierta
    aplicarDiagnostico();
    cargarSolicitudes(); // actualiza tabla, números y gráficos
  }
});

// --- Tabla con buscador y filtros ---
function filtradas() {
  const q = $("buscar").value.trim().toLowerCase();
  const p = $("filtroPrioridad").value;
  const est = $("filtroEstado").value;
  return solicitudes
    .filter((s) => !p || s.prioridad === p)
    .filter((s) => !est || s.estado === est)
    .filter((s) => !q || `${s.codigo} ${s.cliente} ${s.equipo} ${s.falla}`.toLowerCase().includes(q))
    .slice().reverse(); // más recientes primero
}

// Número de WhatsApp: solo dígitos, con código de Perú si tiene 9
function numeroWhatsApp(tel) {
  const d = String(tel || "").replace(/\D/g, "");
  return d.length === 9 ? "51" + d : d;
}

function urlSeguimiento(s) {
  return `${URL_BASE}/seguimiento/${encodeURIComponent(s.codigo)}`;
}

// Mensaje prellenado según el estado: equipo, estado, costo y enlace de seguimiento
function mensajeWhatsApp(s) {
  const frases = {
    "Pendiente": "fue registrado y está en cola para revisión",
    "En reparación": "está en reparación",
    "Listo": "ya está listo para recoger",
    "Entregado": "fue entregado. ¡Gracias por su confianza!",
  };
  // Diagnóstico: el de la solución sugerida; si no hay, la falla detectada por foto o la reportada
  const diagnostico = s.diagnostico || CLASES_FOTO[s.falla_foto]?.nombre || s.falla || "En revisión";
  const lineas = [
    `Hola ${s.cliente}, le saluda Grupo Vasco.`,
    `Su equipo ${frases[s.estado] || "cambió de estado"}.`,
    `Equipo: ${s.equipo}`,
    `Diagnóstico: ${diagnostico}`,
    `Código de seguimiento: ${s.codigo}`,
    `Costo aproximado: ${s.costo || "por confirmar"}`,
    `Estado: ${s.estado}`,
    `Siga su equipo aquí: ${urlSeguimiento(s)}`,
  ];
  return lineas.join("\n");
}

function enlaceWhatsApp(s, conTexto = false) {
  const num = numeroWhatsApp(s.telefono);
  const texto = conTexto ? '<span>Enviar por WhatsApp</span>' : "";
  if (!num) {
    return `<span class="accion wa deshabilitado ${conTexto ? "con-texto" : ""}" title="Sin teléfono registrado"><i class="bi bi-whatsapp"></i>${texto}</span>`;
  }
  const url = `https://wa.me/${num}?text=${encodeURIComponent(mensajeWhatsApp(s))}`;
  return `<a class="accion wa ${conTexto ? "con-texto" : ""}" href="${url}" target="_blank" rel="noopener" title="Enviar por WhatsApp"><i class="bi bi-whatsapp"></i>${texto}</a>`;
}

function selectEstado(s) {
  const clase = ESTADO_INFO[s.estado]?.clase || "";
  return `<select class="estado-select ${clase}" data-id="${s.id}">
    ${ESTADOS.map((e) => `<option value="${escapar(e)}" ${e === s.estado ? "selected" : ""}>${escapar(e)}</option>`).join("")}
  </select>`;
}

// Fecha y hora del último cambio de estado
function fechaEstado(s) {
  const h = (s.historial || []).filter((x) => x.estado === s.estado).pop();
  return h && h.fecha ? h.fecha : "";
}

function botonesAcciones(s) {
  return `<div class="acciones-celda">
    <button class="accion ver btn-detalle" data-id="${s.id}" title="Ver detalle, QR y fotos"><i class="bi bi-eye-fill"></i></button>
    <a class="accion pdf" href="/solicitudes/${s.id}/orden.pdf" target="_blank" rel="noopener" title="Imprimir orden"><i class="bi bi-printer-fill"></i></a>
    <a class="accion proforma" href="/solicitudes/${s.id}/proforma.pdf" target="_blank" rel="noopener" title="Proforma en PDF"><i class="bi bi-file-earmark-text-fill"></i></a>
    ${enlaceWhatsApp(s)}
    <button class="accion eliminar btn-eliminar" data-id="${s.id}" title="Eliminar"><i class="bi bi-trash3"></i></button>
  </div>`;
}

// Dirección de la foto de la solicitud: primero la copia en static/fotos_solicitudes
function urlFotoSolicitud(s) {
  if (s.foto_solicitud) return "/" + s.foto_solicitud.split("/").map(encodeURIComponent).join("/");
  return s.foto ? `/uploads/${encodeURIComponent(s.foto)}` : "";
}

// Miniatura de la foto + equipo y falla detectados (solo si la solicitud tiene foto)
function miniaturaFoto(s) {
  const url = urlFotoSolicitud(s);
  if (!url) return "";
  const det = [];
  if (s.tipo_equipo) det.push(`${etiquetaEquipo(s.tipo_equipo)}<small>${s.confianza_equipo ?? "—"}%</small>`);
  if (s.falla_foto) det.push(`${etiquetaFoto(s.falla_foto)}<small>${s.confianza_falla ?? "—"}%</small>`);
  return `<div class="foto-mini">
    <a href="${url}" target="_blank" rel="noopener" title="Ver foto"><img src="${url}" alt="Foto del equipo" loading="lazy"></a>
    <span>${det.map((d) => `<span class="foto-mini-det">${d}</span>`).join("") || '<small>Foto del equipo</small>'}</span>
  </div>`;
}

function pintarTabla() {
  const lista = filtradas();
  if (!lista.length) {
    const texto = solicitudes.length ? "No hay solicitudes que coincidan" : "Aún no hay solicitudes registradas";
    $("tablaSolicitudes").innerHTML = `<tr><td colspan="7" class="vacio"><i class="bi bi-inbox"></i> ${texto}</td></tr>`;
    return;
  }
  $("tablaSolicitudes").innerHTML = lista.map((s) => `
    <tr>
      <td class="orden-celda"><button class="codigo-btn btn-detalle" data-id="${s.id}" title="Ver detalle">${escapar(s.codigo)}</button>${esUrgente(s) ? ETIQUETA_URGENTE : ""}<small>${escapar(s.fecha)}</small></td>
      <td class="cliente">${escapar(s.cliente)}
        <small class="equipo"><i class="bi bi-laptop"></i> ${escapar(s.equipo)}</small>
        ${s.telefono ? `<small class="tel"><i class="bi bi-telephone"></i> ${escapar(s.telefono)}</small>` : ""}</td>
      <td class="falla-celda">${miniaturaFoto(s)}${escapar(s.falla)}
        ${s.solucion ? `<small class="sol-mini" title="${escapar(s.solucion)}"><i class="bi bi-lightbulb-fill"></i><span>${escapar(s.solucion)}</span></small>` : ""}</td>
      <td class="catpri-celda">${etiquetaCategoria(s.categoria)}<span class="etiqueta ${escapar(s.prioridad)}">${escapar(s.prioridad)}</span></td>
      <td>${selectEstado(s)}${fechaEstado(s) ? `<small class="estado-fecha"><i class="bi bi-clock"></i> ${escapar(fechaEstado(s))}</small>` : ""}</td>
      <td class="tecnico-celda">${s.tecnico && s.tecnico !== "Sin asignar"
        ? `<span class="tecnico" title="${escapar(s.tecnico)}"><b>${escapar(s.tecnico.split(" ").map((p) => p[0]).join(""))}</b>${escapar(s.tecnico)}</span>`
        : '<span class="sol-vacia">Sin asignar</span>'}
        <span class="costo-celda">${s.costo ? `<i class="bi bi-cash-coin"></i> ${escapar(s.costo)}` : '<span class="sol-vacia">Sin costo</span>'}</span></td>
      <td class="col-acciones">${botonesAcciones(s)}</td>
    </tr>`).join("");
}
$("buscar").addEventListener("input", () => {
  $("buscarGlobal").value = $("buscar").value;
  pintarTabla();
});
$("filtroPrioridad").addEventListener("change", pintarTabla);
$("filtroEstado").addEventListener("change", pintarTabla);

// Reemplaza una solicitud en la copia local y refresca todo lo que la muestra
function actualizarLocal(actualizada) {
  solicitudes = solicitudes.map((s) => (s.id === actualizada.id ? actualizada : s));
  pintarTabla();
  actualizarResumen();
  actualizarGraficos();
  if ($("modalDetalle").open && detalleId === actualizada.id) pintarDetalle();
}

// --- Cambiar estado (tabla o detalle): guarda la fecha y hora en el historial ---
async function cambiarEstado(id, estado) {
  const resp = await fetch(`/solicitudes/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ estado }),
  });
  if (!resp.ok) {
    alert("No se pudo cambiar el estado");
    return pintarTabla();
  }
  actualizarLocal(await resp.json());
}
$("tablaSolicitudes").addEventListener("change", (e) => {
  const sel = e.target.closest(".estado-select");
  if (sel) cambiarEstado(Number(sel.dataset.id), sel.value);
});

// --- Eliminar solicitud y abrir detalle ---
$("tablaSolicitudes").addEventListener("click", async (e) => {
  const ver = e.target.closest(".btn-detalle");
  if (ver) return abrirDetalle(Number(ver.dataset.id));
  const btn = e.target.closest(".btn-eliminar");
  if (!btn) return;
  const s = solicitudes.find((x) => x.id === Number(btn.dataset.id));
  if (!confirm(`¿Eliminar la solicitud ${s ? s.codigo : "#" + btn.dataset.id}?`)) return;
  const resp = await fetch(`/solicitudes/${btn.dataset.id}`, { method: "DELETE" });
  if (resp.ok) cargarSolicitudes();
  else alert("No se pudo eliminar la solicitud");
});

// --- Detalle de la solicitud: línea de tiempo, QR, fotos antes/después ---
let detalleId = null;
let tipoFotoDetalle = null;

function lineaTiempo(s) {
  const fechas = {};
  (s.historial || []).forEach((h) => { fechas[h.estado] = h.fecha; });
  const actual = Math.max(0, ESTADOS.indexOf(s.estado));
  return `<ol class="linea-tiempo">${ESTADOS.map((e, i) => {
    const hecho = i <= actual;
    const fecha = fechas[e] || (hecho ? "Fecha no registrada" : "Por realizar");
    return `<li class="${hecho ? "hecho" : ""} ${i === actual ? "actual" : ""}">
      <span class="lt-punto"><i class="bi ${hecho ? "bi-check-lg" : (ESTADO_INFO[e]?.icono || "bi-circle")}"></i></span>
      <div><strong>${escapar(e)}</strong><small>${escapar(fecha)}</small></div>
    </li>`;
  }).join("")}</ol>`;
}

function cajaFoto(s, tipo) {
  // "Antes" usa la foto guardada de la solicitud; "Después" sigue en uploads
  const url = tipo === "antes" ? urlFotoSolicitud(s) : (s.foto_despues ? `/uploads/${encodeURIComponent(s.foto_despues)}` : "");
  const titulo = tipo === "antes" ? "Antes" : "Después";
  const vacio = tipo === "antes" ? "Sin foto del ingreso" : "Sube la foto al terminar la reparación";
  return `<figure class="foto-ad">
    <figcaption><span class="etiqueta ${tipo === "antes" ? "foto-antes" : "foto-despues"}">${titulo}</span></figcaption>
    ${url
      ? `<a href="${url}" target="_blank" rel="noopener"><img src="${url}" alt="Foto ${titulo.toLowerCase()}"></a>`
      : `<div class="foto-ad-vacia"><i class="bi bi-image"></i><small>${vacio}</small></div>`}
    <button type="button" class="btn-foto-ad" data-tipo="${tipo}"><i class="bi bi-camera-fill"></i> ${url ? "Cambiar foto" : `Subir foto ${titulo.toLowerCase()}`}</button>
  </figure>`;
}

function pintarDetalle() {
  const s = solicitudes.find((x) => x.id === detalleId);
  if (!s) return $("modalDetalle").close();
  const info = ESTADO_INFO[s.estado] || {};
  const dato = (icono, titulo, valor) => valor
    ? `<div class="det-dato"><i class="bi ${icono}"></i><span><small>${titulo}</small><strong>${valor}</strong></span></div>` : "";
  const deteccion = [
    s.tipo_equipo ? `${etiquetaEquipo(s.tipo_equipo)} <small>${s.confianza_equipo ?? "—"}%</small>` : "",
    s.falla_foto ? `${etiquetaFoto(s.falla_foto)} <small>${s.confianza_falla ?? "—"}%</small>` : "",
  ].filter(Boolean).join(" ");

  $("detalleContenido").innerHTML = `
    <div class="det-cab">
      <div>
        <small>Orden de servicio</small>
        <h2>${escapar(s.codigo)}</h2>
        <span>${escapar(s.fecha)} · ${escapar(s.cliente)}</span>
      </div>
      <span class="det-chips">${esUrgente(s) ? ETIQUETA_URGENTE : ""}<span class="estado-chip ${info.clase || ""}">${escapar(s.estado)}</span></span>
      <button type="button" class="modal-cerrar" title="Cerrar" aria-label="Cerrar"><i class="bi bi-x-lg"></i></button>
    </div>

    <div class="det-grid">
      <div class="det-col">
        <section class="det-bloque">
          <h4><i class="bi bi-person-vcard-fill"></i> Datos de la solicitud</h4>
          <div class="det-datos">
            ${dato("bi-person-fill", "Cliente", escapar(s.cliente))}
            ${dato("bi-telephone-fill", "Teléfono", escapar(s.telefono))}
            ${dato("bi-laptop", "Equipo", escapar(s.equipo))}
            ${dato("bi-person-gear", "Técnico", escapar(s.tecnico))}
            ${dato("bi-chat-left-text-fill", "Falla reportada", escapar(s.falla))}
            ${dato("bi-tags-fill", "Categoría / prioridad", `${etiquetaCategoria(s.categoria)} ${etiquetaPrioridad(s.prioridad)}`)}
            ${dato("bi-camera-fill", "Detectado por foto", deteccion)}
            ${dato("bi-cash-coin", "Costo aproximado", escapar(s.costo))}
          </div>
        </section>
        <section class="det-bloque">
          <div class="det-bloque-cab">
            <h4><i class="bi bi-signpost-2-fill"></i> Línea de tiempo</h4>
            ${selectEstado(s)}
          </div>
          ${lineaTiempo(s)}
        </section>
      </div>

      <div class="det-col">
        <section class="det-bloque">
          <h4><i class="bi bi-images"></i> Foto antes y después</h4>
          <div class="antes-despues">${cajaFoto(s, "antes")}${cajaFoto(s, "despues")}</div>
          <p id="msjFotoDetalle" class="mensaje"></p>
        </section>
        <section class="det-bloque det-qr">
          <img src="/solicitudes/${s.id}/qr.png" alt="QR de seguimiento" onerror="this.replaceWith(Object.assign(document.createElement('small'), {className: 'sin-dato', textContent: 'No se pudo generar el QR (instala qrcode).'}))">
          <div>
            <strong>Seguimiento para el cliente</strong>
            <small>Al escanear el QR, el cliente ve el estado, el equipo y la fecha (sin datos personales).</small>
            <a href="${urlSeguimiento(s)}" target="_blank" rel="noopener"><i class="bi bi-box-arrow-up-right"></i> ${escapar(urlSeguimiento(s))}</a>
          </div>
        </section>
      </div>
    </div>

    <div class="det-acciones">
      <a class="btn btn-marino" href="/solicitudes/${s.id}/orden.pdf" target="_blank" rel="noopener"><i class="bi bi-printer-fill"></i> Orden de servicio</a>
      <a class="btn btn-turquesa" href="/solicitudes/${s.id}/proforma.pdf" target="_blank" rel="noopener"><i class="bi bi-file-earmark-text-fill"></i> Proforma (${DIAS_GARANTIA} días de garantía)</a>
      ${enlaceWhatsApp(s, true)}
    </div>`;
}

function abrirDetalle(id) {
  detalleId = id;
  pintarDetalle();
  if (!$("modalDetalle").open) $("modalDetalle").showModal();
}

$("modalDetalle").addEventListener("click", (e) => {
  // Cerrar con la X o haciendo clic fuera de la ventana
  if (e.target === $("modalDetalle") || e.target.closest(".modal-cerrar")) return $("modalDetalle").close();
  const b = e.target.closest(".btn-foto-ad");
  if (b) {
    tipoFotoDetalle = b.dataset.tipo;
    $("inputFotoDetalle").click();
  }
});
$("modalDetalle").addEventListener("change", (e) => {
  const sel = e.target.closest(".estado-select");
  if (sel) cambiarEstado(Number(sel.dataset.id), sel.value);
});
$("inputFotoDetalle").addEventListener("change", async () => {
  const archivo = $("inputFotoDetalle").files[0];
  $("inputFotoDetalle").value = "";
  if (!archivo || !detalleId) return;
  const msj = $("msjFotoDetalle");
  msj.className = "mensaje";
  msj.textContent = "Subiendo foto...";
  const { ok, datos } = await enviarFoto(`/solicitudes/${detalleId}/foto/${tipoFotoDetalle}`, archivo);
  if (!ok) {
    msj.className = "mensaje error";
    msj.textContent = datos.error || "No se pudo subir la foto";
    return;
  }
  actualizarLocal(datos);
});

// --- Exportar a Excel (.xlsx generado en el servidor con los filtros actuales) ---
$("btnExportar").addEventListener("click", () => {
  const params = new URLSearchParams({
    q: $("buscar").value.trim(),
    prioridad: $("filtroPrioridad").value,
    estado: $("filtroEstado").value,
  });
  window.location.href = "/exportar.xlsx?" + params;
});

// --- Resumen: números ---
function delMesActual(lista) {
  const hoy = new Date();
  const mes = `/${String(hoy.getMonth() + 1).padStart(2, "0")}/${hoy.getFullYear()}`;
  return lista.filter((s) => (s.fecha || "").includes(mes));
}

function actualizarResumen() {
  const contar = (p) => solicitudes.filter((s) => s.prioridad === p).length;
  $("statTotal").textContent = solicitudes.length;
  $("statAlta").textContent = contar("alta");
  $("statMedia").textContent = contar("media");
  $("statBaja").textContent = contar("baja");
  $("badgeSolicitudes").textContent = solicitudes.length;

  // Mini texto: cuántas son de este mes (fecha guardada como dd/mm/aaaa)
  const delMes = delMesActual(solicitudes);
  const texto = (n) => `${n} ${n === 1 ? "solicitud" : "solicitudes"} este mes`;
  $("mesTotal").textContent = texto(delMes.length);
  $("mesAlta").textContent = texto(delMes.filter((s) => s.prioridad === "alta").length);
  $("mesMedia").textContent = texto(delMes.filter((s) => s.prioridad === "media").length);
  $("mesBaja").textContent = texto(delMes.filter((s) => s.prioridad === "baja").length);

  // Diagnósticos hechos por foto (con equipo o falla detectados)
  const conFoto = solicitudes.filter((s) => s.falla_foto || s.tipo_equipo);
  $("statFotos").textContent = conFoto.length;
  const pct = solicitudes.length ? Math.round((conFoto.length / solicitudes.length) * 100) : 0;
  $("pctFotos").textContent = `${pct}% de las solicitudes`;
  $("fotosPorClase").innerHTML = Object.keys(CLASES_FOTO).map((c) =>
    `<div class="foto-clase">${etiquetaFoto(c)}<strong>${conFoto.filter((s) => s.falla_foto === c).length}</strong></div>`
  ).join("");

  // Avance por estado
  $("estadosResumen").innerHTML = ESTADOS.map((e) => {
    const n = solicitudes.filter((s) => s.estado === e).length;
    const info = ESTADO_INFO[e] || {};
    return `<div class="estado-card ${info.clase}">
      <i class="bi ${info.icono}"></i>
      <div><strong id="estado-${info.clase}">${n}</strong><small>${escapar(e)}</small></div>
    </div>`;
  }).join("");
}

// --- Resumen: gráficos ---
const graficos = {};
const COLORES = ["#1E6FD9", "#1FBFB0", "#7C5CFF", "#EC4899", "#F59E0B", "#16A34A", "#F97316", "#64748B"];

function datosGraficos() {
  const claves = Object.keys(CATEGORIAS);
  const porCat = claves.map((c) => solicitudes.filter((s) => s.categoria === c).length);
  const porPri = ["alta", "media", "baja"].map((p) => solicitudes.filter((s) => s.prioridad === p).length);

  // Últimos 14 días
  const dias = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    dias.push(`${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`);
  }
  const porDia = dias.map((d) => solicitudes.filter((s) => (s.fecha || "").startsWith(d)).length);

  // Fallas más frecuentes: diagnóstico probable de cada solicitud
  const conteo = {};
  solicitudes.forEach((s) => {
    const sol = sugerirSolucion(s.categoria, s.falla);
    const clave = sol ? sol.diagnostico.replace(/[.:].*$/, "") : s.categoria;
    conteo[clave] = (conteo[clave] || 0) + 1;
  });
  const top = Object.entries(conteo).sort((a, b) => b[1] - a[1]).slice(0, 6);

  // Solicitudes por técnico
  const tecnicos = [...TECNICOS, "Sin asignar"];
  const porTecnico = tecnicos.map((t) => solicitudes.filter((s) => (s.tecnico || "Sin asignar") === t).length);

  // Diagnósticos por foto: falla detectada
  const fallas = Object.keys(CLASES_FOTO);
  const porFalla = fallas.map((c) => solicitudes.filter((s) => s.falla_foto === c).length);

  // Costo estimado acumulado del mes, día por día
  const hoy = new Date();
  const delMes = delMesActual(solicitudes);
  const diasMes = [];
  const acumulado = [];
  let suma = 0;
  for (let dia = 1; dia <= hoy.getDate(); dia++) {
    const pref = `${String(dia).padStart(2, "0")}/`;
    suma += delMes.filter((s) => s.fecha.startsWith(pref)).reduce((t, s) => t + valorCosto(s.costo), 0);
    diasMes.push(String(dia));
    acumulado.push(Math.round(suma));
  }

  return {
    claves, porCat, porPri, dias: dias.map((d) => d.slice(0, 5)), porDia, top,
    tecnicos, porTecnico, fallas, porFalla, diasMes, acumulado, totalMes: suma,
  };
}

function reiniciarGraficos() {
  Object.values(graficos).forEach((g) => g.destroy());
  Object.keys(graficos).forEach((k) => delete graficos[k]);
  actualizarGraficos();
}

function actualizarGraficos() {
  if (!window.Chart) return; // sin internet no hay Chart.js
  const oscuro = document.documentElement.dataset.tema === "oscuro";
  const colorTexto = oscuro ? "#AEB8D6" : "#6B7699";
  const colorGrilla = oscuro ? "rgba(255,255,255,.08)" : "#EEF1F6";
  const borde = oscuro ? "#1A2140" : "#fff";
  Chart.defaults.font.family = "Poppins, sans-serif";
  Chart.defaults.color = colorTexto;

  const d = datosGraficos();
  $("totalCostoMes").textContent = soles(d.totalMes);
  const ejes = {
    y: { beginAtZero: true, ticks: { precision: 0 }, grid: { color: colorGrilla } },
    x: { grid: { display: false } },
  };
  const leyenda = { position: "bottom", labels: { usePointStyle: true, padding: 14 } };

  if (!graficos.cat) {
    graficos.cat = new Chart($("graficoCategorias"), {
      type: "doughnut",
      data: { labels: d.claves.map((c) => CATEGORIAS[c].nombre), datasets: [{ data: d.porCat, backgroundColor: d.claves.map((c) => CATEGORIAS[c].color), borderWidth: 3, borderColor: borde, hoverOffset: 8 }] },
      options: { maintainAspectRatio: false, cutout: "62%", plugins: { legend: leyenda } },
    });
    graficos.pri = new Chart($("graficoPrioridades"), {
      type: "doughnut",
      data: { labels: ["Alta", "Media", "Baja"], datasets: [{ data: d.porPri, backgroundColor: ["#E24B4A", "#F59E0B", "#16A34A"], borderWidth: 3, borderColor: borde, hoverOffset: 8 }] },
      options: { maintainAspectRatio: false, cutout: "65%", plugins: { legend: { position: "bottom", labels: { usePointStyle: true, padding: 16 } } } },
    });
    graficos.dias = new Chart($("graficoDias"), {
      type: "line",
      data: { labels: d.dias, datasets: [{ label: "Solicitudes", data: d.porDia, borderColor: "#1E6FD9", backgroundColor: "rgba(31,191,176,.18)", fill: true, tension: .35, pointBackgroundColor: "#1FBFB0", pointRadius: 4 }] },
      options: { maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: ejes },
    });
    graficos.top = new Chart($("graficoFrecuentes"), {
      type: "bar",
      data: { labels: d.top.map((t) => t[0]), datasets: [{ label: "Veces", data: d.top.map((t) => t[1]), backgroundColor: COLORES.slice(0, 6), borderRadius: 6, maxBarThickness: 26 }] },
      options: {
        indexAxis: "y", maintainAspectRatio: false, plugins: { legend: { display: false } },
        scales: { x: { beginAtZero: true, ticks: { precision: 0 }, grid: { color: colorGrilla } }, y: { grid: { display: false }, ticks: { callback(v) { const l = this.getLabelForValue(v); return l.length > 28 ? l.slice(0, 27) + "…" : l; } } } },
      },
    });
    graficos.tec = new Chart($("graficoTecnicos"), {
      type: "bar",
      data: { labels: d.tecnicos, datasets: [{ label: "Solicitudes", data: d.porTecnico, backgroundColor: d.tecnicos.map((_, i) => i === d.tecnicos.length - 1 ? "#94A0C6" : COLORES[i]), borderRadius: 8, maxBarThickness: 46 }] },
      options: { maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: ejes },
    });
    graficos.fotos = new Chart($("graficoFotos"), {
      type: "bar",
      data: { labels: d.fallas.map((c) => CLASES_FOTO[c].nombre), datasets: [{ label: "Diagnósticos", data: d.porFalla, backgroundColor: ["#E24B4A", "#F97316", "#1E6FD9", "#16A34A"], borderRadius: 8, maxBarThickness: 46 }] },
      options: { maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: ejes },
    });
    graficos.costo = new Chart($("graficoCosto"), {
      type: "line",
      data: { labels: d.diasMes, datasets: [{ label: "Acumulado (S/)", data: d.acumulado, borderColor: "#16A34A", backgroundColor: "rgba(22,163,74,.15)", fill: true, tension: .3, pointBackgroundColor: "#16A34A", pointRadius: 3, stepped: false }] },
      options: {
        maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => soles(c.parsed.y) } } },
        scales: { y: { beginAtZero: true, grid: { color: colorGrilla }, ticks: { callback: (v) => soles(v) } }, x: { grid: { display: false }, title: { display: true, text: "Día del mes" } } },
      },
    });
  } else {
    graficos.cat.data.datasets[0].data = d.porCat;
    graficos.pri.data.datasets[0].data = d.porPri;
    graficos.dias.data.labels = d.dias;
    graficos.dias.data.datasets[0].data = d.porDia;
    graficos.top.data.labels = d.top.map((t) => t[0]);
    graficos.top.data.datasets[0].data = d.top.map((t) => t[1]);
    graficos.tec.data.datasets[0].data = d.porTecnico;
    graficos.fotos.data.datasets[0].data = d.porFalla;
    graficos.costo.data.labels = d.diasMes;
    graficos.costo.data.datasets[0].data = d.acumulado;
    Object.values(graficos).forEach((g) => g.update());
  }
}

// --- Sobre el modelo (GET /info-modelo) ---
function itemModelo(icono, titulo, valor, clase = "") {
  return `<div class="modelo-item ${clase}"><i class="bi ${icono}"></i><div><small>${titulo}</small><strong>${valor}</strong></div></div>`;
}

async function cargarInfoModelo() {
  try {
    const resp = await fetch("/info-modelo");
    const m = await resp.json();
    if (!resp.ok) throw new Error(m.error);
    const item = itemModelo;
    $("infoModelo").innerHTML =
      item("bi-file-earmark-binary-fill", "Archivos exportados (.joblib)", m.archivos.map(escapar).join("<br>")) +
      item("bi-diagram-3-fill", "Algoritmo", escapar(m.algoritmo)) +
      item("bi-database-fill", "Ejemplos de entrenamiento", `${m.ejemplos} fallas <small>(${m.ejemplos_entrenamiento} entrenamiento · ${m.ejemplos_prueba} prueba)</small>`) +
      item("bi-bullseye", "Accuracy", `Categoría ${m.accuracy_categoria}% · Prioridad ${m.accuracy_prioridad}%`) +
      item("bi-tags-fill", "Categorías que reconoce", m.categorias.map((c) => etiquetaCategoria(c)).join(" "), "ancho-item") +
      item("bi-calendar-check-fill", "Fecha de entrenamiento", escapar(m.fecha_entrenamiento));
  } catch (err) {
    $("infoModelo").innerHTML = `<p class="cargando">No se pudo cargar la información: ${escapar(err.message)}</p>`;
  }
}

// --- Modelos por foto (GET /info-modelo-imagen y /info-modelo-equipo) ---
async function cargarInfoFoto(url, idCaja, etiqueta) {
  try {
    const resp = await fetch(url);
    const m = await resp.json();
    if (!resp.ok) throw new Error(m.error);
    const item = itemModelo;
    const porClase = m.clases.map((c) => `${etiqueta(c)} <small>${m.fotos_por_clase[c]} fotos</small>`).join(" ");
    $(idCaja).innerHTML =
      item("bi-file-earmark-binary-fill", "Archivo exportado (.joblib)", escapar(m.archivo)) +
      item("bi-diagram-3-fill", "Algoritmo", escapar(m.algoritmo)) +
      item("bi-images", "Fotos de entrenamiento", `${m.fotos_total} fotos <small>(${m.fotos_entrenamiento} entrenamiento · ${m.fotos_prueba} prueba)</small>`) +
      item("bi-bullseye", "Accuracy", `${m.accuracy}%`) +
      item("bi-tags-fill", "Clases que reconoce", porClase, "ancho-item") +
      item("bi-calendar-check-fill", "Fecha de entrenamiento",
        `${escapar(m.fecha_entrenamiento)}${m.cargado ? "" : ' <small>(reinicia app.py para cargarlo)</small>'}`);
  } catch (err) {
    $(idCaja).innerHTML = `<p class="cargando">No se pudo cargar la información: ${escapar(err.message)}</p>`;
  }
}

async function cargarSolicitudes() {
  solicitudes = await (await fetch("/solicitudes")).json();
  actualizarResumen();
  pintarTabla();
  actualizarGraficos();
  if ($("modalDetalle").open) pintarDetalle();
}
cargarSolicitudes();
cargarInfoModelo();
cargarInfoFoto("/info-modelo-imagen", "infoModeloImagen", etiquetaFoto);
cargarInfoFoto("/info-modelo-equipo", "infoModeloEquipo", etiquetaEquipo);
