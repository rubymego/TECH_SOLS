# TECH_SOLS

Asistente de diagnóstico para servicio técnico de equipos de cómputo, desarrollado durante las prácticas en Technology Solutions, Grupo Vasco (Huánuco). Permite describir una falla por voz o texto, analizar una foto del equipo y registrar la solicitud de servicio con su seguimiento.

## Qué hace el sistema

**Diagnóstico**

- Diagnóstico por voz y texto: el cliente describe la falla y un modelo de Machine Learning predice la categoría (pantalla, batería, software, red o impresora) y la prioridad (alta, media o baja). El dictado por voz usa el reconocimiento de voz del navegador.
- Solución sugerida: según la categoría y algunas palabras clave, muestra un diagnóstico, pasos de reparación, tiempo estimado y costo aproximado (`static/js/soluciones.js`).
- Diagnóstico por foto: reconoce el tipo de equipo (laptop, impresora o monitor) y la falla visible (pantalla rota, teclado dañado, equipo mojado o equipo sin daño visible), con su porcentaje de confianza. Los campos Equipo y Falla se llenan solos y se pueden corregir a mano.
- Cámara en vivo: usa la cámara del dispositivo y analiza un cuadro cada 1,5 segundos. Con "Capturar foto" se usa ese cuadro como foto del diagnóstico.
- Técnico asignado automáticamente según lo detectado en la foto. La tabla está en `TECNICO_POR_DETECCION`, dentro de `app.py`, y el técnico se puede cambiar en el formulario.
- Aviso "Atender primero" cuando la prioridad es alta o la foto detecta un equipo mojado.

**Solicitudes**

- Registro de solicitudes con código correlativo (OS-0001, OS-0002...), datos del cliente, equipo, falla, técnico, costo y foto. Se guardan en `solicitudes.json`, y la foto se copia en `static/fotos_solicitudes/`.
- Lista de solicitudes con buscador, filtros por prioridad y estado, y etiqueta "Urgente".
- Detalle de cada solicitud: cambio de estado (Pendiente, En reparación, Listo, Entregado) con historial de fechas, fotos de antes y después, y opción de eliminar.
- Página pública de seguimiento (`/seguimiento/<código>`) con el estado, una línea de tiempo y la foto del equipo. No muestra datos del cliente.
- Código QR de cada orden que lleva a su página de seguimiento.
- Botón "Enviar por WhatsApp" que abre un mensaje para el cliente con equipo, diagnóstico, código de seguimiento, costo aproximado y enlace de seguimiento.

**Reportes**

- Exportación de las solicitudes a Excel (.xlsx), respetando los filtros aplicados.
- PDF de la orden de servicio y PDF de la proforma, con 30 días de garantía.
- Sección Resumen con gráficos: por categoría, por prioridad, por día, fallas frecuentes, por técnico, por falla detectada en foto y por costo.
- Información de los modelos entrenados (algoritmo, cantidad de ejemplos y accuracy).
- Modo claro y modo oscuro, con un diseño adaptado a pantallas pequeñas.

## Tecnologías usadas

- **Backend:** Python con Flask.
- **Machine Learning:** scikit-learn.
  - Texto: TF-IDF de caracteres con Regresión Logística.
  - Imágenes: RandomForest.
- **Procesamiento de imágenes:** OpenCV y NumPy, con histograma de color HSV y bordes Canny.
- **Datos y modelos:** pandas y joblib.
- **Exportación:** openpyxl para Excel y reportlab para PDF.
- **Imágenes:** qrcode y Pillow para los códigos QR.
- **Frontend:** HTML (plantillas Jinja2), CSS y JavaScript, con Chart.js para los gráficos y Bootstrap Icons para los íconos.

## Estructura del proyecto

```
TECH_SOLS/
├── app.py                  Servidor Flask: rutas, predicciones, solicitudes, Excel y PDF
├── entrenar_modelo.py      Entrena los modelos de categoría y prioridad a partir de dataset.csv
├── entrenar_imagenes.py    Entrena el modelo de fallas por foto (carpeta imagenes/)
├── entrenar_equipo.py      Entrena el modelo de tipo de equipo (carpeta imagenes_equipo/)
├── vision_imagen.py        Lectura de fotos, extracción de características y entrenamiento de imágenes
├── dataset.csv             150 descripciones de fallas con su categoría y prioridad
├── requirements.txt        Librerías necesarias
├── solicitudes.json        Solicitudes registradas
├── imagenes/               Fotos de entrenamiento por falla (pantalla_rota, teclado_danado, equipo_mojado, equipo_normal)
├── imagenes_equipo/        Fotos de entrenamiento por tipo de equipo (laptop, impresora, monitor)
├── modelo/                 Modelos exportados (.joblib) e información de cada modelo (.json)
├── uploads/                Fotos subidas desde la página
├── templates/
│   ├── index.html          Página principal: diagnóstico, solicitudes y resumen
│   └── seguimiento.html    Página pública de seguimiento de una orden
└── static/
    ├── css/estilos.css     Estilos, modo oscuro y diseño para celular
    ├── js/app.js           Lógica de la página: voz, foto, cámara, solicitudes y gráficos
    ├── js/soluciones.js    Soluciones sugeridas por categoría
    ├── img/logo.png        Logo de Grupo Vasco
    └── fotos_solicitudes/  Copia de la foto de cada solicitud
```

## Cómo ejecutarlo

1. Tener Python 3 instalado y abrir una terminal en la carpeta del proyecto.

2. (Opcional) Crear y activar un entorno virtual:

   ```
   python -m venv venv
   venv\Scripts\activate
   ```

3. Instalar las librerías:

   ```
   pip install -r requirements.txt
   ```

4. Entrenar los modelos, solo si la carpeta `modelo/` no tiene los archivos `.joblib` o si se cambiaron los datos de entrenamiento:

   ```
   python entrenar_modelo.py
   python entrenar_imagenes.py
   python entrenar_equipo.py
   ```

5. Iniciar la aplicación:

   ```
   python app.py
   ```

6. Abrir en el navegador: http://localhost:5000

   La cámara en vivo y el dictado por voz necesitan permiso del navegador, y funcionan en `localhost`.

   Para que el código QR y el enlace de WhatsApp apunten a una dirección pública, se puede definir la variable de entorno `URL_PUBLICA`, por ejemplo `https://mi-taller.com`.

## Autora

Ruby Mego, estudiante de Ingeniería de Software con Inteligencia Artificial en SENATI.
