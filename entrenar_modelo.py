# Train the diagnostic model and EXPORT it with joblib.
# Uso: python entrenar_modelo.py
import json
import os
from datetime import datetime

import joblib
import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score
from sklearn.model_selection import train_test_split

CARPETA_MODELO = "modelo"

# 1. Cargar el dataset propio (fallas contadas por clientes de Huánuco)
datos = pd.read_csv("dataset.csv")
print(f"Ejemplos en el dataset: {len(datos)}")

# 2. Separar entrenamiento (80%) y prueba (20%)
X_train, X_test, yc_train, yc_test, yp_train, yp_test = train_test_split(
    datos["texto"], datos["categoria"], datos["prioridad"],
    test_size=0.2, random_state=42, stratify=datos["categoria"],
)

# 3. Vectorizador TF-IDF por trozos de letras: tolera errores de dictado
vectorizador = TfidfVectorizer(
    analyzer="char_wb", ngram_range=(3, 5), strip_accents="unicode", sublinear_tf=True
)
Xv_train = vectorizador.fit_transform(X_train)
Xv_test = vectorizador.transform(X_test)

# 4. Un clasificador para la categoría y otro para la prioridad
modelo_categoria = LogisticRegression(max_iter=1000, C=10)
modelo_prioridad = LogisticRegression(max_iter=1000, C=10)
modelo_categoria.fit(Xv_train, yc_train)
modelo_prioridad.fit(Xv_train, yp_train)

# 5. Mostrar el accuracy con los datos de prueba
acc_cat = accuracy_score(yc_test, modelo_categoria.predict(Xv_test))
acc_pri = accuracy_score(yp_test, modelo_prioridad.predict(Xv_test))
print(f"Accuracy categoría: {acc_cat:.2%}")
print(f"Accuracy prioridad: {acc_pri:.2%}")

# 6. Reentrenar con todos los datos para el modelo final
X_todo = vectorizador.fit_transform(datos["texto"])
modelo_categoria.fit(X_todo, datos["categoria"])
modelo_prioridad.fit(X_todo, datos["prioridad"])

# 7. EXPORTAR modelo y vectorizador con joblib
os.makedirs(CARPETA_MODELO, exist_ok=True)
joblib.dump(vectorizador, f"{CARPETA_MODELO}/vectorizador.joblib")
joblib.dump(modelo_categoria, f"{CARPETA_MODELO}/modelo_categoria.joblib")
joblib.dump(modelo_prioridad, f"{CARPETA_MODELO}/modelo_prioridad.joblib")
print(f"Modelo exportado en la carpeta '{CARPETA_MODELO}/'")

# 8. Guardar la información del modelo para mostrarla en la página (GET /info-modelo)
info = {
    "archivos": ["vectorizador.joblib", "modelo_categoria.joblib", "modelo_prioridad.joblib"],
    "algoritmo": "Regresión Logística (scikit-learn) + TF-IDF de caracteres (3 a 5 letras)",
    "ejemplos": len(datos),
    "ejemplos_entrenamiento": len(X_train),
    "ejemplos_prueba": len(X_test),
    "accuracy_categoria": round(acc_cat * 100, 2),
    "accuracy_prioridad": round(acc_pri * 100, 2),
    "categorias": sorted(modelo_categoria.classes_.tolist()),
    "prioridades": sorted(modelo_prioridad.classes_.tolist()),
    "fecha_entrenamiento": datetime.now().strftime("%d/%m/%Y %H:%M"),
}
with open(f"{CARPETA_MODELO}/info_modelo.json", "w", encoding="utf-8") as f:
    json.dump(info, f, ensure_ascii=False, indent=2)
print(f"Información guardada en '{CARPETA_MODELO}/info_modelo.json'")
