# Entrena el modelo de TIPO DE EQUIPO (laptop, impresora, monitor) y lo EXPORTA con joblib.
# Estructura esperada:
#   imagenes_equipo/laptop/   imagenes_equipo/impresora/
#   imagenes_equipo/monitor/
# Uso: python entrenar_equipo.py
import sys

from vision_imagen import entrenar_modelo_imagenes

CLASES = ["laptop", "impresora", "monitor"]

ok = entrenar_modelo_imagenes(
    titulo="Entrenamiento del modelo de tipo de equipo",
    carpeta="imagenes_equipo",
    clases=CLASES,
    archivo_modelo="modelo/modelo_equipo.joblib",
    archivo_info="modelo/info_modelo_equipo.json",
)
sys.exit(0 if ok else 1)
