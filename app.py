# Uso: python app.py  ->  http://127.0.0.1:5000
import io
import json
import os
import re
import shutil
import uuid
from datetime import datetime

import joblib
from flask import (Flask, abort, jsonify, render_template, request, send_file,
                   send_from_directory, url_for)
from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import cm
from reportlab.lib.utils import ImageReader
from reportlab.platypus import Image, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

app = Flask(__name__)
ARCHIVO_SOLICITUDES = "solicitudes.json"
ARCHIVO_INFO_MODELO = "modelo/info_modelo.json"
LOGO = "static/img/logo.png"

# Dirección pública para el QR y WhatsApp (opcional). Ej.: URL_PUBLICA=https://mi-taller.com
URL_PUBLICA = os.environ.get("URL_PUBLICA", "").rstrip("/")

# Listas fijas del negocio
TECNICOS = ["Carlos Ramírez", "Lucía Torres", "Miguel Huamán", "Andrea Soto"]
ESTADOS = ["Pendiente", "En reparación", "Listo", "Entregado"]
NOMBRES_CATEGORIA = {"pantalla": "Pantalla", "bateria": "Batería", "software": "Software",
                     "red": "Red", "impresora": "Impresora", "teclado": "Teclado"}
DIAS_GARANTIA = 30

# Técnico que se asigna solo según lo que detecta la foto (fácil de editar).
# Primero se busca la falla detectada; si no está aquí, se busca el tipo de equipo.
# Usa nombres de la lista TECNICOS; el técnico se puede cambiar a mano en el formulario.
TECNICO_POR_DETECCION = {
    "pantalla_rota": "Carlos Ramírez",   # técnico 1
    "monitor": "Carlos Ramírez",
    "teclado_danado": "Lucía Torres",    # técnico 2
    "laptop": "Lucía Torres",
    "impresora": "Miguel Huamán",        # técnico 3
}

# Fallas detectadas por foto que hacen urgente la solicitud ("Atender primero").
# La prioridad "alta" también la hace urgente.
FALLAS_URGENTES = ["equipo_mojado"]

# ---------- Fotos ----------
CARPETA_UPLOADS = "uploads"
CARPETA_FOTOS_SOLICITUDES = "static/fotos_solicitudes"  # copia de la foto de cada solicitud
os.makedirs(CARPETA_FOTOS_SOLICITUDES, exist_ok=True)
EXTENSIONES_FOTO = {".jpg", ".jpeg", ".png"}
MAX_FOTO_MB = 5
# Límite de Flask un poco mayor que la foto (el formulario agrega bytes extra)
app.config["MAX_CONTENT_LENGTH"] = MAX_FOTO_MB * 1024 * 1024 + 256 * 1024
os.makedirs(CARPETA_UPLOADS, exist_ok=True)

# Modelo de FALLA: qué significa cada clase para la solicitud
CLASES_FALLA = {
    "pantalla_rota": {
        "nombre": "Pantalla rota", "categoria": "pantalla", "prioridad": "alta",
        "texto_clave": "pantalla rota por golpe",  # activa la regla de soluciones.js
        "solucion": "Panel de pantalla roto por golpe o caída. Respaldar información y cambiar "
                    "el panel compatible. Tiempo: 1 a 3 días. Necesita repuesto.",
    },
    "teclado_danado": {
        "nombre": "Teclado dañado", "categoria": "teclado", "prioridad": "media",
        "texto_clave": "teclas rotas o sueltas",
        "solucion": "Teclas rotas, sueltas o sin respuesta. Revisar el flex del teclado y "
                    "cambiar el teclado si no se recupera. Tiempo: 1 a 2 días. Necesita repuesto.",
    },
    "equipo_mojado": {
        "nombre": "Equipo mojado", "categoria": "bateria", "prioridad": "alta",
        "texto_clave": "equipo mojado con liquido derramado",
        "solucion": "Líquido en el circuito: posible cortocircuito. No encender ni cargar; retirar "
                    "batería, secar y limpiar la placa con alcohol isopropílico. Tiempo: 2 a 4 días.",
    },
    "equipo_normal": {
        "nombre": "Sin daño visible", "categoria": "software", "prioridad": "baja",
        "texto_clave": "",
        "solucion": "No se ve daño físico en la foto. Probable falla de software o configuración: "
                    "describir la falla por voz para afinar el diagnóstico.",
    },
}
# Modelo de TIPO DE EQUIPO
CLASES_EQUIPO = {"laptop": "Laptop", "impresora": "Impresora", "monitor": "Monitor"}
UMBRAL_EQUIPO = 50  # con menos confianza no se llena el campo Equipo

# ---------- Cargar los modelos UNA vez al iniciar ----------
vectorizador = joblib.load("modelo/vectorizador.joblib")
modelo_categoria = joblib.load("modelo/modelo_categoria.joblib")
modelo_prioridad = joblib.load("modelo/modelo_prioridad.joblib")
print("Modelo de texto cargado desde la carpeta modelo/")

MODELOS_FOTO = {
    # clave: (archivo del modelo, archivo de datos, script que lo crea)
    "falla": ("modelo/modelo_imagen.joblib", "modelo/info_modelo_imagen.json", "entrenar_imagenes.py"),
    "equipo": ("modelo/modelo_equipo.joblib", "modelo/info_modelo_equipo.json", "entrenar_equipo.py"),
}
modelos_foto, errores_foto = {}, {}
try:
    from vision_imagen import extraer_caracteristicas, leer_imagen_bytes
    opencv_ok = True
except ImportError:
    opencv_ok = False

for clave, (ruta, _, script) in MODELOS_FOTO.items():
    # Si un modelo falta, el resto del sistema sigue funcionando
    if not opencv_ok:
        errores_foto[clave] = "Falta OpenCV. Instala las dependencias: pip install -r requirements.txt"
    elif not os.path.exists(ruta):
        errores_foto[clave] = f"El modelo de {clave} por foto no existe. Ejecuta primero: python {script}"
    else:
        try:
            modelos_foto[clave] = joblib.load(ruta)
            print(f"Modelo de {clave} por foto cargado:", ", ".join(modelos_foto[clave].classes_))
        except Exception as e:  # archivo dañado o de otra versión
            errores_foto[clave] = f"No se pudo cargar el modelo de {clave} por foto: {e}"
    if clave in errores_foto:
        print("[!]", errores_foto[clave])

# QR opcional: si falta la librería, todo lo demás funciona
try:
    import qrcode
except ImportError:
    qrcode = None
    print("[!] Falta la librería qrcode: pip install -r requirements.txt")


# ---------- Utilidades ----------
def ahora():
    return datetime.now().strftime("%d/%m/%Y %H:%M")


def codigo_de(id_solicitud):
    return f"OS-{id_solicitud:04d}"


def con_valores_por_defecto(s):
    # Las solicitudes antiguas no tienen los campos nuevos
    s.setdefault("solucion", "")
    s.setdefault("telefono", "")
    s.setdefault("costo", "")
    s.setdefault("tecnico", "Sin asignar")
    s.setdefault("estado", "Pendiente")
    s.setdefault("diagnostico", "")
    s.setdefault("pasos", [])
    s.setdefault("tiempo", "")
    if "id" in s:
        s.setdefault("codigo", codigo_de(s["id"]))
    if "historial" not in s:
        h = [{"estado": "Pendiente", "fecha": s.get("fecha", "")}]
        if s["estado"] != "Pendiente":
            h.append({"estado": s["estado"], "fecha": ""})  # fecha desconocida
        s["historial"] = h
    # Fotos y detección (las versiones anteriores usaban clase_imagen/confianza_imagen)
    s.setdefault("foto", "")
    s.setdefault("foto_solicitud", "")  # ruta en static/fotos_solicitudes
    s.setdefault("foto_despues", "")
    s.setdefault("falla_foto", s.pop("clase_imagen", "") or "")
    s.setdefault("confianza_falla", s.pop("confianza_imagen", None))
    s.pop("clase_imagen", None)
    s.pop("confianza_imagen", None)
    s.setdefault("tipo_equipo", "")
    s.setdefault("confianza_equipo", None)
    return s


def leer_solicitudes():
    if not os.path.exists(ARCHIVO_SOLICITUDES):
        return []
    with open(ARCHIVO_SOLICITUDES, encoding="utf-8") as f:
        return [con_valores_por_defecto(s) for s in json.load(f)]


def guardar_solicitudes(lista):
    with open(ARCHIVO_SOLICITUDES, "w", encoding="utf-8") as f:
        json.dump(lista, f, ensure_ascii=False, indent=2)


def buscar_solicitud(lista, id_solicitud):
    return next((s for s in lista if s["id"] == id_solicitud), None)


def predecir_con(modelo, X):
    # Devuelve la clase más probable y su confianza en %
    probs = modelo.predict_proba(X)[0]
    i = probs.argmax()
    return modelo.classes_[i], round(float(probs[i]) * 100, 1)


def a_numero(valor):
    # Confianza enviada por el navegador -> número o None
    try:
        return round(float(valor), 1)
    except (TypeError, ValueError):
        return None


def url_base():
    return URL_PUBLICA or request.host_url.rstrip("/")


def url_seguimiento(codigo):
    return f"{url_base()}{url_for('seguimiento', codigo=codigo)}"


# ---------- Páginas ----------
@app.route("/")
def inicio():
    # Solo se envían al navegador los técnicos que existen en TECNICOS
    tecnico_auto = {k: v for k, v in TECNICO_POR_DETECCION.items() if v in TECNICOS}
    return render_template("index.html", tecnicos=TECNICOS, estados=ESTADOS,
                           url_base=url_base(), dias_garantia=DIAS_GARANTIA,
                           tecnico_auto=tecnico_auto, fallas_urgentes=FALLAS_URGENTES)


@app.route("/seguimiento/<codigo>")
def seguimiento(codigo):
    # Página pública: solo estado, equipo y fechas (sin nombre, teléfono ni costo)
    s = next((x for x in leer_solicitudes() if x["codigo"].lower() == codigo.lower()), None)
    if not s:
        return render_template("seguimiento.html", s=None, codigo=codigo), 404
    fechas = {}
    for h in s["historial"]:
        fechas[h["estado"]] = h["fecha"]  # última vez que pasó por cada estado
    actual = ESTADOS.index(s["estado"]) if s["estado"] in ESTADOS else 0
    pasos = [{"estado": e, "fecha": fechas.get(e, ""), "hecho": i <= actual, "actual": i == actual}
             for i, e in enumerate(ESTADOS)]
    publico = {"codigo": s["codigo"], "equipo": s["equipo"], "estado": s["estado"], "fecha": s["fecha"],
               "foto": url_foto_solicitud(s)}  # foto del equipo (sin datos del cliente)
    return render_template("seguimiento.html", s=publico, pasos=pasos, codigo=codigo)


# ---------- Diagnóstico por voz ----------
@app.route("/predecir", methods=["POST"])
def predecir():
    texto = (request.get_json(silent=True) or {}).get("texto", "").strip()
    if not texto:
        return jsonify({"error": "Falta el texto de la falla"}), 400

    X = vectorizador.transform([texto])
    categoria, conf_cat = predecir_con(modelo_categoria, X)
    prioridad, conf_pri = predecir_con(modelo_prioridad, X)
    return jsonify({
        "categoria": categoria, "confianza_categoria": conf_cat,
        "prioridad": prioridad, "confianza_prioridad": conf_pri,
    })


@app.route("/info-modelo")
def info_modelo():
    # Datos guardados por entrenar_modelo.py
    if not os.path.exists(ARCHIVO_INFO_MODELO):
        return jsonify({"error": "Ejecuta primero: python entrenar_modelo.py"}), 404
    with open(ARCHIVO_INFO_MODELO, encoding="utf-8") as f:
        return jsonify(json.load(f))


# ---------- Diagnóstico por foto ----------
class ErrorFoto(Exception):
    def __init__(self, mensaje, codigo=400):
        super().__init__(mensaje)
        self.mensaje, self.codigo = mensaje, codigo


def foto_valida(nombre):
    # Solo nombres generados por el servidor que existan en uploads/
    return bool(nombre and os.path.basename(nombre) == nombre
                and os.path.splitext(nombre)[1].lower() in EXTENSIONES_FOTO
                and os.path.isfile(os.path.join(CARPETA_UPLOADS, nombre)))


def borrar_foto(nombre):
    if foto_valida(nombre):
        os.remove(os.path.join(CARPETA_UPLOADS, nombre))


# ---------- Foto guardada de la solicitud (static/fotos_solicitudes) ----------
def copiar_foto_solicitud(nombre_upload, codigo):
    # Copia la foto del diagnóstico con un nombre único y devuelve su ruta para solicitudes.json
    ext = os.path.splitext(nombre_upload)[1].lower()
    nombre = f"{codigo}_{uuid.uuid4().hex[:8]}{ext}"
    shutil.copyfile(os.path.join(CARPETA_UPLOADS, nombre_upload),
                    os.path.join(CARPETA_FOTOS_SOLICITUDES, nombre))
    return f"{CARPETA_FOTOS_SOLICITUDES}/{nombre}"


def foto_solicitud_valida(ruta):
    # Solo rutas dentro de static/fotos_solicitudes que existan
    return bool(ruta and os.path.dirname(ruta) == CARPETA_FOTOS_SOLICITUDES
                and os.path.splitext(ruta)[1].lower() in EXTENSIONES_FOTO and os.path.isfile(ruta))


def borrar_foto_solicitud(ruta):
    if foto_solicitud_valida(ruta):
        os.remove(ruta)


def archivo_foto_solicitud(s):
    # Archivo de la foto en disco (las solicitudes antiguas solo la tienen en uploads/)
    if foto_solicitud_valida(s["foto_solicitud"]):
        return s["foto_solicitud"]
    return os.path.join(CARPETA_UPLOADS, s["foto"]) if foto_valida(s["foto"]) else None


def url_foto_solicitud(s):
    # Dirección web de la foto para mostrarla en la página
    if foto_solicitud_valida(s["foto_solicitud"]):
        return "/" + s["foto_solicitud"]
    return f"/uploads/{s['foto']}" if foto_valida(s["foto"]) else ""


def guardar_foto_subida(archivo, guardar=True):
    # Valida tipo, tamaño y que sea una imagen real; la guarda con nombre único
    # (con guardar=False solo valida: lo usan los cuadros de la cámara en vivo)
    if not archivo or not archivo.filename:
        raise ErrorFoto("No se recibió ninguna foto")
    ext = os.path.splitext(archivo.filename)[1].lower()
    if ext not in EXTENSIONES_FOTO:
        raise ErrorFoto("Formato no permitido. Usa una foto JPG, JPEG o PNG")
    datos = archivo.read()
    if len(datos) > MAX_FOTO_MB * 1024 * 1024:
        raise ErrorFoto(f"La foto supera el máximo de {MAX_FOTO_MB} MB", 413)
    img = leer_imagen_bytes(datos) if opencv_ok else None
    if opencv_ok and img is None:
        raise ErrorFoto("No se pudo leer la imagen. Prueba con otra foto")
    if not opencv_ok and not (datos[:3] == b"\xff\xd8\xff" or datos[:8] == b"\x89PNG\r\n\x1a\n"):
        raise ErrorFoto("No se pudo leer la imagen. Prueba con otra foto")
    if not guardar:
        return None, img

    ext = ".jpg" if ext == ".jpeg" else ext
    nombre = f"{datetime.now():%Y%m%d_%H%M%S}_{uuid.uuid4().hex[:8]}{ext}"
    with open(os.path.join(CARPETA_UPLOADS, nombre), "wb") as f:
        f.write(datos)
    return nombre, img


@app.errorhandler(413)
def archivo_muy_grande(_):
    return jsonify({"error": f"La foto supera el máximo de {MAX_FOTO_MB} MB"}), 413


@app.route("/predecir-imagen", methods=["POST"])
def predecir_imagen():
    if not modelos_foto:
        return jsonify({"error": " / ".join(dict.fromkeys(errores_foto.values()))}), 503
    # vivo=1: cuadro de la cámara en vivo -> se clasifica pero NO se guarda en uploads/
    vivo = request.form.get("vivo") == "1"
    try:
        nombre, img = guardar_foto_subida(request.files.get("foto"), guardar=not vivo)
    except ErrorFoto as e:
        return jsonify({"error": e.mensaje}), e.codigo

    X = [extraer_caracteristicas(img)]
    r = {"foto": nombre, "url_foto": f"/uploads/{nombre}" if nombre else None, "avisos": [],
         "tipo_equipo": None, "nombre_equipo": None, "confianza_equipo": None, "equipo_identificado": False,
         "falla": None, "nombre_falla": None, "confianza_falla": None,
         "categoria": None, "prioridad": None, "solucion": None, "texto_clave": ""}

    # 1) Tipo de equipo
    if "equipo" in modelos_foto:
        tipo, conf = predecir_con(modelos_foto["equipo"], X)
        r.update(tipo_equipo=tipo, nombre_equipo=CLASES_EQUIPO.get(tipo, tipo.capitalize()),
                 confianza_equipo=conf, equipo_identificado=conf >= UMBRAL_EQUIPO)
        if conf < UMBRAL_EQUIPO:
            r["avisos"].append("No se pudo identificar el equipo, escríbelo")
    else:
        r["avisos"].append(errores_foto["equipo"])

    # 2) Falla o daño visible
    if "falla" in modelos_foto:
        falla, conf = predecir_con(modelos_foto["falla"], X)
        info = CLASES_FALLA.get(falla, {"nombre": falla, "categoria": "", "prioridad": "",
                                        "texto_clave": "", "solucion": ""})
        r.update(falla=falla, nombre_falla=info["nombre"], confianza_falla=conf,
                 categoria=info["categoria"], prioridad=info["prioridad"],
                 solucion=info["solucion"], texto_clave=info["texto_clave"])
    else:
        r["avisos"].append(errores_foto["falla"])
    return jsonify(r)


def leer_info(clave, nombres):
    _, archivo_info, script = MODELOS_FOTO[clave]
    if not os.path.exists(archivo_info):
        return jsonify({"error": f"Ejecuta primero: python {script}"}), 404
    with open(archivo_info, encoding="utf-8") as f:
        info = json.load(f)
    info["cargado"] = clave in modelos_foto  # si la API lo tiene en memoria
    info["nombres_clases"] = nombres
    return jsonify(info)


@app.route("/info-modelo-imagen")
def info_modelo_imagen():
    return leer_info("falla", {c: v["nombre"] for c, v in CLASES_FALLA.items()})


@app.route("/info-modelo-equipo")
def info_modelo_equipo():
    return leer_info("equipo", CLASES_EQUIPO)


@app.route("/uploads/<path:nombre>")
def ver_foto(nombre):
    # Miniaturas y fotos antes/después
    return send_from_directory(CARPETA_UPLOADS, nombre)


# ---------- Solicitudes ----------
@app.route("/solicitudes", methods=["GET"])
def listar_solicitudes():
    return jsonify(leer_solicitudes())


@app.route("/solicitudes", methods=["POST"])
def crear_solicitud():
    d = request.get_json(silent=True) or {}
    campos = ["cliente", "equipo", "falla", "categoria", "prioridad"]
    if any(not str(d.get(c, "")).strip() for c in campos):
        return jsonify({"error": "Completa todos los campos"}), 400

    lista = leer_solicitudes()
    nueva = {c: str(d[c]).strip() for c in campos}
    # Campos opcionales
    for c in ["solucion", "telefono", "costo", "diagnostico", "tiempo"]:
        nueva[c] = str(d.get(c) or "").strip()
    pasos = d.get("pasos") if isinstance(d.get("pasos"), list) else []
    nueva["pasos"] = [str(p).strip()[:300] for p in pasos[:12] if str(p).strip()]
    tecnico = str(d.get("tecnico", "")).strip()
    nueva["tecnico"] = tecnico if tecnico in TECNICOS else "Sin asignar"

    # Código correlativo y estado inicial con su historial
    nueva["id"] = max((s["id"] for s in lista), default=0) + 1
    nueva["codigo"] = codigo_de(nueva["id"])
    nueva["fecha"] = ahora()
    nueva["estado"] = "Pendiente"  # toda solicitud nueva empieza así
    nueva["historial"] = [{"estado": "Pendiente", "fecha": nueva["fecha"]}]

    # Diagnóstico por foto (opcional)
    con_valores_por_defecto(nueva)
    foto = str(d.get("foto") or "").strip()
    if foto_valida(foto):
        nueva["foto"] = foto
        nueva["foto_solicitud"] = copiar_foto_solicitud(foto, nueva["codigo"])  # static/fotos_solicitudes/...
        falla = str(d.get("falla_foto") or "").strip()
        if falla in CLASES_FALLA:
            nueva["falla_foto"], nueva["confianza_falla"] = falla, a_numero(d.get("confianza_falla"))
        tipo = str(d.get("tipo_equipo") or "").strip()
        if tipo in CLASES_EQUIPO:
            nueva["tipo_equipo"], nueva["confianza_equipo"] = tipo, a_numero(d.get("confianza_equipo"))

    lista.append(nueva)
    guardar_solicitudes(lista)
    return jsonify(nueva), 201


@app.route("/solicitudes/<int:id_solicitud>", methods=["PATCH"])
def actualizar_solicitud(id_solicitud):
    # Cambiar estado o técnico desde la tabla
    d = request.get_json(silent=True) or {}
    lista = leer_solicitudes()
    s = buscar_solicitud(lista, id_solicitud)
    if not s:
        return jsonify({"error": "Solicitud no encontrada"}), 404
    if "estado" in d:
        if d["estado"] not in ESTADOS:
            return jsonify({"error": "Estado no válido"}), 400
        if d["estado"] != s["estado"]:
            s["estado"] = d["estado"]
            s["historial"].append({"estado": d["estado"], "fecha": ahora()})  # línea de tiempo
    if "tecnico" in d:
        s["tecnico"] = d["tecnico"] if d["tecnico"] in TECNICOS else "Sin asignar"
    guardar_solicitudes(lista)
    return jsonify(s)


@app.route("/solicitudes/<int:id_solicitud>/foto/<tipo>", methods=["POST"])
def subir_foto_solicitud(id_solicitud, tipo):
    # Foto "antes" (si no se tomó al diagnosticar) o "despues" de la reparación
    campos = {"antes": "foto", "despues": "foto_despues"}
    if tipo not in campos:
        return jsonify({"error": "Tipo de foto no válido"}), 400
    lista = leer_solicitudes()
    s = buscar_solicitud(lista, id_solicitud)
    if not s:
        return jsonify({"error": "Solicitud no encontrada"}), 404
    try:
        nombre, _ = guardar_foto_subida(request.files.get("foto"))
    except ErrorFoto as e:
        return jsonify({"error": e.mensaje}), e.codigo
    borrar_foto(s[campos[tipo]])  # reemplaza la anterior
    s[campos[tipo]] = nombre
    if tipo == "antes":  # la foto "antes" también es la foto guardada de la solicitud
        borrar_foto_solicitud(s["foto_solicitud"])
        s["foto_solicitud"] = copiar_foto_solicitud(nombre, s["codigo"])
    guardar_solicitudes(lista)
    return jsonify(s)


@app.route("/solicitudes/<int:id_solicitud>", methods=["DELETE"])
def eliminar_solicitud(id_solicitud):
    lista = leer_solicitudes()
    borrada = buscar_solicitud(lista, id_solicitud)
    if not borrada:
        return jsonify({"error": "Solicitud no encontrada"}), 404
    guardar_solicitudes([s for s in lista if s["id"] != id_solicitud])
    # Borrar también sus fotos
    borrar_foto(borrada["foto"])
    borrar_foto(borrada["foto_despues"])
    borrar_foto_solicitud(borrada["foto_solicitud"])
    return jsonify({"ok": True})


# ---------- QR de seguimiento ----------
def imagen_qr(texto):
    # PNG del QR en memoria (None si falta la librería)
    if qrcode is None:
        return None
    qr = qrcode.QRCode(border=2, box_size=8)
    qr.add_data(texto)
    qr.make(fit=True)
    salida = io.BytesIO()
    qr.make_image(fill_color="#12175A", back_color="white").save(salida, format="PNG")
    salida.seek(0)
    return salida


@app.route("/solicitudes/<int:id_solicitud>/qr.png")
def qr_solicitud(id_solicitud):
    s = buscar_solicitud(leer_solicitudes(), id_solicitud)
    if not s:
        return jsonify({"error": "Solicitud no encontrada"}), 404
    png = imagen_qr(url_seguimiento(s["codigo"]))
    if png is None:
        return jsonify({"error": "Falta la librería qrcode: pip install -r requirements.txt"}), 503
    return send_file(png, mimetype="image/png")


# ---------- Exportar a Excel (.xlsx) respetando los filtros ----------
def filtrar(lista, q, prioridad, estado):
    q = q.strip().lower()
    res = [s for s in lista
           if (not prioridad or s["prioridad"] == prioridad)
           and (not estado or s["estado"] == estado)
           and (not q or q in f"{s['codigo']} {s['cliente']} {s['equipo']} {s['falla']}".lower())]
    return list(reversed(res))  # más recientes primero, como la tabla


@app.route("/exportar.xlsx")
def exportar_excel():
    a = request.args
    lista = filtrar(leer_solicitudes(), a.get("q", ""), a.get("prioridad", ""), a.get("estado", ""))

    wb = Workbook()
    ws = wb.active
    ws.title = "Solicitudes"
    columnas = [("Código", 10), ("Fecha", 17), ("Cliente", 22), ("Teléfono", 13), ("Equipo", 20),
                ("Falla", 45), ("Categoría", 12), ("Prioridad", 10), ("Estado", 14),
                ("Técnico", 18), ("Costo estimado", 17), ("Solución sugerida", 50),
                ("Equipo detectado", 17), ("Falla detectada", 17)]
    ws.append([c for c, _ in columnas])
    for i, (_, ancho) in enumerate(columnas, start=1):
        celda = ws.cell(row=1, column=i)
        celda.font = Font(bold=True, color="FFFFFF")
        celda.fill = PatternFill("solid", fgColor="12175A")
        celda.alignment = Alignment(horizontal="center", vertical="center")
        ws.column_dimensions[celda.column_letter].width = ancho
    for s in lista:
        ws.append([s["codigo"], s["fecha"], s["cliente"], s["telefono"], s["equipo"], s["falla"],
                   NOMBRES_CATEGORIA.get(s["categoria"], s["categoria"]), s["prioridad"].capitalize(),
                   s["estado"], s["tecnico"], s["costo"], s["solucion"],
                   CLASES_EQUIPO.get(s["tipo_equipo"], ""),
                   CLASES_FALLA.get(s["falla_foto"], {}).get("nombre", "")])
    for fila in ws.iter_rows(min_row=2):
        for celda in fila:
            celda.alignment = Alignment(vertical="top", wrap_text=True)
    ws.freeze_panes = "A2"
    ws.auto_filter.ref = ws.dimensions

    archivo = io.BytesIO()
    wb.save(archivo)
    archivo.seek(0)
    nombre = f"solicitudes_{datetime.now().strftime('%Y-%m-%d')}.xlsx"
    return send_file(archivo, as_attachment=True, download_name=nombre,
                     mimetype="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")


# ---------- PDF: orden de servicio y proforma ----------
MARINO, TURQUESA, GRIS = colors.HexColor("#12175A"), colors.HexColor("#1FBFB0"), colors.HexColor("#6B7699")
ANCHO_PDF = A4[0] - 4 * cm
ST = {
    "titulo": ParagraphStyle("t", fontName="Helvetica-Bold", fontSize=18, textColor=MARINO, alignment=2, leading=22),
    "numero": ParagraphStyle("n2", fontName="Helvetica-Bold", fontSize=13, textColor=TURQUESA, alignment=2, leading=18),
    "der": ParagraphStyle("d", fontName="Helvetica", fontSize=10, textColor=GRIS, alignment=2, leading=14),
    "seccion": ParagraphStyle("s", fontName="Helvetica-Bold", fontSize=11, textColor=colors.white),
    "etq": ParagraphStyle("e", fontName="Helvetica-Bold", fontSize=9, textColor=MARINO, leading=12),
    "val": ParagraphStyle("v", fontName="Helvetica", fontSize=10, leading=13),
    "nota": ParagraphStyle("n", fontName="Helvetica-Oblique", fontSize=8, textColor=GRIS, leading=11),
    "firma": ParagraphStyle("f", fontName="Helvetica", fontSize=9, alignment=1, textColor=MARINO),
    "pie": ParagraphStyle("p", fontName="Helvetica", fontSize=8, alignment=1, textColor=GRIS),
    "qr": ParagraphStyle("q", fontName="Helvetica", fontSize=7, alignment=1, textColor=GRIS, leading=9),
    "costo": ParagraphStyle("c", fontName="Helvetica-Bold", fontSize=14, textColor=MARINO, leading=18),
}


def limpiar(t):
    # Las fuentes base del PDF no tienen emojis ni símbolos raros
    t = str(t or "—").replace("⚠", "").strip()
    t = t.encode("cp1252", "ignore").decode("cp1252")
    return t.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;") or "—"


def encabezado_pdf(titulo, s, fecha_texto):
    # Logo + título + código + fecha + QR de seguimiento
    logo = Image(LOGO, width=4 * cm, height=4 * cm * 238 / 277)
    derecha = [Paragraph(titulo, ST["titulo"]),
               Paragraph(f"<b>N° {s['codigo']}</b>", ST["numero"]),
               Paragraph(fecha_texto, ST["der"]),
               Paragraph("Grupo Vasco · Expertos en tecnología · Huánuco", ST["der"])]
    png = imagen_qr(url_seguimiento(s["codigo"]))
    qr = [Image(png, width=2.6 * cm, height=2.6 * cm), Paragraph("Siga su equipo", ST["qr"])] if png else ""
    cab = Table([[logo, derecha, qr]], colWidths=[4.6 * cm, ANCHO_PDF - 7.6 * cm, 3 * cm])
    cab.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                             ("LINEBELOW", (0, 0), (-1, 0), 2, TURQUESA),
                             ("BOTTOMPADDING", (0, 0), (-1, -1), 10)]))
    return [cab, Spacer(1, 14)]


def seccion_pdf(titulo, filas):
    # Barra de título + tabla de etiqueta/valor (los valores ya pueden venir como Paragraph)
    barra = Table([[Paragraph(titulo, ST["seccion"])]], colWidths=[ANCHO_PDF])
    barra.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, -1), MARINO),
                               ("LEFTPADDING", (0, 0), (-1, -1), 8)]))
    datos = [[Paragraph(e, ST["etq"]), v if isinstance(v, Paragraph) else Paragraph(limpiar(v), ST["val"])]
             for e, v in filas]
    tabla = Table(datos, colWidths=[4 * cm, ANCHO_PDF - 4 * cm])
    tabla.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "TOP"),
                               ("ROWBACKGROUNDS", (0, 0), (-1, -1), [colors.white, colors.HexColor("#F3F6FC")]),
                               ("LINEBELOW", (0, 0), (-1, -1), 0.4, colors.HexColor("#E4EAF5")),
                               ("TOPPADDING", (0, 0), (-1, -1), 6), ("BOTTOMPADDING", (0, 0), (-1, -1), 6)]))
    return [barra, tabla, Spacer(1, 12)]


def firmas_pdf(s, texto_cliente="Firma del cliente"):
    firmas = Table([["", "", ""],
                    [Paragraph(f"{texto_cliente}<br/>{limpiar(s['cliente'])}", ST["firma"]), "",
                     Paragraph(f"Firma del técnico<br/>{limpiar(s['tecnico'])}", ST["firma"])]],
                   colWidths=[(ANCHO_PDF - 2 * cm) / 2, 2 * cm, (ANCHO_PDF - 2 * cm) / 2])
    firmas.setStyle(TableStyle([("LINEABOVE", (0, 1), (0, 1), 1, MARINO),
                                ("LINEABOVE", (2, 1), (2, 1), 1, MARINO)]))
    return [firmas, Spacer(1, 18), Paragraph("Grupo Vasco · Expertos en tecnología", ST["pie"])]


def filas_deteccion(s):
    # Equipo y falla detectados por foto (solo si existen)
    filas = []
    if s["tipo_equipo"]:
        filas.append(("Equipo detectado", f"{CLASES_EQUIPO.get(s['tipo_equipo'], s['tipo_equipo'])} "
                                          f"({s['confianza_equipo'] or '—'}%)"))
    if s["falla_foto"]:
        filas.append(("Falla detectada", f"{CLASES_FALLA.get(s['falla_foto'], {}).get('nombre', s['falla_foto'])} "
                                         f"({s['confianza_falla'] or '—'}%)"))
    return filas


def foto_pdf(s):
    # Sección con la foto del equipo (vacía si la solicitud no tiene foto)
    archivo = archivo_foto_solicitud(s)
    if not archivo:
        return []
    try:
        ancho, alto = ImageReader(archivo).getSize()
    except Exception:  # foto dañada: el PDF se genera igual, sin foto
        return []
    escala = min(5 * cm / ancho, 3 * cm / alto)  # máximo 5 x 3 cm, sin deformar
    barra = Table([[Paragraph("Foto del equipo", ST["seccion"])]], colWidths=[ANCHO_PDF])
    barra.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, -1), MARINO),
                               ("LEFTPADDING", (0, 0), (-1, -1), 8)]))
    foto = Table([[Image(archivo, width=ancho * escala, height=alto * escala)]], colWidths=[ANCHO_PDF])
    foto.setStyle(TableStyle([("ALIGN", (0, 0), (-1, -1), "CENTER"),
                              ("TOPPADDING", (0, 0), (-1, -1), 6), ("BOTTOMPADDING", (0, 0), (-1, -1), 4)]))
    return [barra, foto, Spacer(1, 6)]


def enviar_pdf(partes, nombre, titulo):
    archivo = io.BytesIO()
    doc = SimpleDocTemplate(archivo, pagesize=A4, leftMargin=2 * cm, rightMargin=2 * cm,
                            topMargin=1.5 * cm, bottomMargin=1.5 * cm, title=titulo)
    doc.build(partes)
    archivo.seek(0)
    return send_file(archivo, mimetype="application/pdf", as_attachment=False, download_name=nombre)


@app.route("/solicitudes/<int:id_solicitud>/orden.pdf")
def orden_pdf(id_solicitud):
    s = buscar_solicitud(leer_solicitudes(), id_solicitud)
    if not s:
        return jsonify({"error": "Solicitud no encontrada"}), 404

    partes = encabezado_pdf("ORDEN DE SERVICIO", s, f"Fecha de ingreso: {limpiar(s['fecha'])}")
    partes += seccion_pdf("Datos del cliente", [("Cliente", s["cliente"]), ("Teléfono", s["telefono"])])
    partes += seccion_pdf("Equipo y falla", [
        ("Equipo", s["equipo"]), ("Falla reportada", s["falla"]), *filas_deteccion(s),
        ("Categoría", NOMBRES_CATEGORIA.get(s["categoria"], s["categoria"])),
        ("Prioridad", s["prioridad"].capitalize()), ("Estado", s["estado"]), ("Técnico asignado", s["tecnico"])])
    partes += seccion_pdf("Diagnóstico", [("Solución sugerida", s["solucion"]), ("Costo estimado", s["costo"])])
    foto = foto_pdf(s)
    partes += foto
    partes.append(Paragraph("El costo es referencial y puede variar después de la revisión técnica. "
                            "Los equipos no recogidos en 60 días pasan a almacén.", ST["nota"]))
    partes.append(Spacer(1, 8 if foto else 60))  # con foto se acorta para que entre en una hoja
    partes += firmas_pdf(s)
    return enviar_pdf(partes, f"orden_{s['codigo']}.pdf", f"Orden de servicio {s['codigo']}")


@app.route("/solicitudes/<int:id_solicitud>/proforma.pdf")
def proforma_pdf(id_solicitud):
    s = buscar_solicitud(leer_solicitudes(), id_solicitud)
    if not s:
        return jsonify({"error": "Solicitud no encontrada"}), 404

    # Tiempo: campo guardado o, en solicitudes antiguas, el texto "Tiempo: ..." de la solución
    tiempo = s["tiempo"]
    if not tiempo:
        m = re.search(r"Tiempo:\s*([^.]+)", s["solucion"])
        tiempo = m.group(1).strip() if m else "Se confirma después de la revisión"
    pasos = "<br/>".join(f"{i}. {limpiar(p)}" for i, p in enumerate(s["pasos"], start=1))

    partes = encabezado_pdf("PROFORMA", s, f"Fecha: {datetime.now():%d/%m/%Y} · Ingreso: {limpiar(s['fecha'])}")
    partes += seccion_pdf("Datos del cliente", [("Cliente", s["cliente"]), ("Teléfono", s["telefono"])])
    partes += seccion_pdf("Datos del equipo", [
        ("Equipo", s["equipo"]), ("Falla reportada", s["falla"]), *filas_deteccion(s),
        ("Categoría", NOMBRES_CATEGORIA.get(s["categoria"], s["categoria"])),
        ("Prioridad", s["prioridad"].capitalize())])
    filas = [("Diagnóstico", s["diagnostico"] or s["falla"])]
    if pasos:
        filas.append(("Trabajos a realizar", Paragraph(pasos, ST["val"])))
    if s["solucion"] or not pasos:
        filas.append(("Solución", s["solucion"] or "Según el diagnóstico técnico"))
    filas += [("Tiempo estimado", tiempo),
              ("Costo aproximado", Paragraph(limpiar(s["costo"] or "Por definir"), ST["costo"])),
              ("Garantía", f"{DIAS_GARANTIA} días sobre el trabajo realizado y los repuestos cambiados, "
                           "desde la entrega del equipo.")]
    partes += seccion_pdf("Diagnóstico y solución", filas)
    partes.append(Paragraph(f"El costo es aproximado y se confirma después de la revisión técnica. "
                            f"La garantía de {DIAS_GARANTIA} días no cubre golpes, humedad ni manipulación "
                            "por terceros después de la entrega.", ST["nota"]))
    partes.append(Spacer(1, 36))
    partes += firmas_pdf(s, "Acepto la proforma")
    return enviar_pdf(partes, f"proforma_{s['codigo']}.pdf", f"Proforma {s['codigo']}")


if __name__ == "__main__":
    app.run(debug=True)
