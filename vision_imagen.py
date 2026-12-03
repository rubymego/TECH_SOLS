# Funciones de visión artificial compartidas por los scripts de entrenamiento y app.py.
# Así el entrenamiento y la API extraen EXACTAMENTE las mismas características.
import json
from datetime import datetime
from pathlib import Path

import cv2
import numpy as np

TAMANO = 128                       # todas las fotos se llevan a 128x128
BINS_HSV = (8, 4, 4)               # tono, saturación, brillo
CUADRICULA = 4                     # bordes medidos en una cuadrícula de 4x4
EXTENSIONES = {".jpg", ".jpeg", ".png"}
MINIMO = 10                        # con menos fotos no se entrena esa clase
RECOMENDADO = 50                   # por debajo de esto se muestra advertencia


def leer_imagen_bytes(datos):
    # Decodifica una foto desde bytes (None si no es una imagen válida)
    arreglo = np.frombuffer(datos, dtype=np.uint8)
    return cv2.imdecode(arreglo, cv2.IMREAD_COLOR) if arreglo.size else None


def leer_imagen_archivo(ruta):
    # cv2.imread falla con tildes en la ruta en Windows; se lee como bytes
    return leer_imagen_bytes(np.fromfile(str(ruta), dtype=np.uint8).tobytes())


def extraer_caracteristicas(img):
    # Vector de números que describe la foto: color (HSV) + bordes (Canny)
    img = cv2.resize(img, (TAMANO, TAMANO), interpolation=cv2.INTER_AREA)

    # 1) Histograma de color HSV normalizado (128 valores)
    hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV)
    hist = cv2.calcHist([hsv], [0, 1, 2], None, BINS_HSV, [0, 180, 0, 256, 0, 256])
    hist = cv2.normalize(hist, hist).flatten()

    # 2) Bordes con Canny: grietas, teclas y contornos generan bordes
    gris = cv2.GaussianBlur(cv2.cvtColor(img, cv2.COLOR_BGR2GRAY), (3, 3), 0)
    bordes = cv2.Canny(gris, 50, 150) > 0
    densidad_total = [bordes.mean()]
    paso = TAMANO // CUADRICULA
    densidad_zonas = [bordes[f:f + paso, c:c + paso].mean()
                      for f in range(0, TAMANO, paso) for c in range(0, TAMANO, paso)]

    # 3) Brillo y saturación generales (el agua suele dar reflejos y manchas)
    v = hsv[:, :, 2] / 255.0
    s = hsv[:, :, 1] / 255.0
    brillo = [v.mean(), v.std(), s.mean(), s.std()]

    return np.concatenate([hist, densidad_total, densidad_zonas, brillo]).astype(np.float32)


def entrenar_modelo_imagenes(titulo, carpeta, clases, archivo_modelo, archivo_info):
    # Entrena un RandomForest con las fotos de carpeta/<clase>/ y lo exporta con joblib.
    # Lo usan entrenar_imagenes.py (fallas) y entrenar_equipo.py (tipo de equipo).
    import joblib
    import pandas as pd
    from sklearn.ensemble import RandomForestClassifier
    from sklearn.metrics import accuracy_score, confusion_matrix
    from sklearn.model_selection import train_test_split

    carpeta, archivo_modelo, archivo_info = Path(carpeta), Path(archivo_modelo), Path(archivo_info)

    # Crear las carpetas vacías la primera vez para que el usuario agregue fotos
    for clase in clases:
        (carpeta / clase).mkdir(parents=True, exist_ok=True)

    # 1. Leer las fotos con OpenCV y extraer características
    print("=" * 64)
    print(f" {titulo}")
    print("=" * 64)
    X, y, conteo, ilegibles = [], [], {}, []
    for clase in clases:
        archivos = sorted(p for p in (carpeta / clase).iterdir() if p.suffix.lower() in EXTENSIONES)
        validas = 0
        for ruta in archivos:
            img = leer_imagen_archivo(ruta)
            if img is None:
                ilegibles.append(str(ruta))
                continue
            X.append(extraer_caracteristicas(img))
            y.append(clase)
            validas += 1
        conteo[clase] = validas
        print(f"  {clase:<16} {validas:>4} fotos")

    if ilegibles:
        print(f"\n[!] Se ignoraron {len(ilegibles)} archivos que no se pudieron leer:")
        for r in ilegibles[:10]:
            print("    -", r)

    # 2. Revisar que haya fotos suficientes
    for c in clases:
        if conteo[c] < MINIMO:
            print(f"\n[X] ADVERTENCIA: '{c}' tiene {conteo[c]} fotos. Mínimo {MINIMO}; "
                  f"esta clase NO se usará. Agrega fotos en {carpeta.name}/{c}/")
        elif conteo[c] < RECOMENDADO:
            print(f"\n[!] ADVERTENCIA: '{c}' tiene solo {conteo[c]} fotos. "
                  f"Se recomiendan {RECOMENDADO} o más para un resultado confiable.")

    clases_usadas = [c for c in clases if conteo[c] >= MINIMO]
    if len(clases_usadas) < 2:
        print(f"\nNo hay suficientes fotos para entrenar (se necesitan al menos 2 clases con "
              f"{MINIMO} fotos o más en {carpeta.name}/). Agrega fotos y vuelve a ejecutar.")
        return False

    X, y = np.array(X), np.array(y)
    mascara = np.isin(y, clases_usadas)
    X, y = X[mascara], y[mascara]

    cantidades = [conteo[c] for c in clases_usadas]
    if max(cantidades) > 3 * min(cantidades):
        print("\n[!] ADVERTENCIA: las clases están desbalanceadas (una tiene más del triple "
              "de fotos que otra). Intenta igualar las cantidades.")

    # 3. Separar 80% entrenamiento / 20% prueba (misma proporción por clase)
    X_ent, X_pru, y_ent, y_pru = train_test_split(X, y, test_size=0.2, random_state=42, stratify=y)

    # 4. Entrenar el RandomForest (class_weight compensa clases con menos fotos)
    modelo = RandomForestClassifier(n_estimators=300, class_weight="balanced",
                                    random_state=42, n_jobs=-1)
    modelo.fit(X_ent, y_ent)

    # 5. Evaluar con las fotos de prueba
    pred = modelo.predict(X_pru)
    accuracy = round(accuracy_score(y_pru, pred) * 100, 2)
    matriz = confusion_matrix(y_pru, pred, labels=clases_usadas)
    tabla = pd.DataFrame(matriz, index=[f"real: {c}" for c in clases_usadas],
                         columns=[f"pred: {c}" for c in clases_usadas])

    print("\n" + "-" * 64)
    print(f" Fotos de entrenamiento: {len(y_ent)}   Fotos de prueba: {len(y_pru)}")
    print(f" Accuracy: {accuracy}%")
    print("-" * 64)
    print(" Matriz de confusión (filas = clase real, columnas = predicción):\n")
    print(tabla.to_string())
    print()

    # 6. Exportar el modelo y sus datos
    archivo_modelo.parent.mkdir(exist_ok=True)
    joblib.dump(modelo, archivo_modelo)
    info = {
        "archivo": archivo_modelo.name,
        "algoritmo": f"Random Forest (scikit-learn) + histograma HSV y bordes Canny ({TAMANO}x{TAMANO} px)",
        "clases": clases_usadas,
        "fotos_por_clase": conteo,
        "fotos_total": int(len(y)),
        "fotos_entrenamiento": int(len(y_ent)),
        "fotos_prueba": int(len(y_pru)),
        "accuracy": accuracy,
        "matriz_confusion": matriz.tolist(),
        "fecha_entrenamiento": datetime.now().strftime("%d/%m/%Y %H:%M"),
        "version_opencv": cv2.__version__,
    }
    with open(archivo_info, "w", encoding="utf-8") as f:
        json.dump(info, f, ensure_ascii=False, indent=2)

    print(f"Modelo guardado en {archivo_modelo}")
    print(f"Datos guardados en {archivo_info}")
    return True
