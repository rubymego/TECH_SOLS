# Entrena el modelo de FALLA O DAÑO visible en la foto y lo EXPORTA con joblib.
# Estructura esperada:
#   imagenes/pantalla_rota/   imagenes/teclado_danado/
#   imagenes/equipo_mojado/   imagenes/equipo_normal/
# Uso: python entrenar_imagenes.py
import sys

from vision_imagen import entrenar_modelo_imagenes

CLASES = ["pantalla_rota", "teclado_danado", "equipo_mojado", "equipo_normal"]

ok = entrenar_modelo_imagenes(
    titulo="Entrenamiento del modelo de fallas por foto",
    carpeta="imagenes",
    clases=CLASES,
    archivo_modelo="modelo/modelo_imagen.joblib",
    archivo_info="modelo/info_modelo_imagen.json",
)
sys.exit(0 if ok else 1)
