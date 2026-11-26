// Diccionario de soluciones por categoría del modelo.
// Cada categoría tiene una solución base y reglas por palabras clave
// (sin tildes, en minúscula) que afinan el diagnóstico.
const SOLUCIONES = {
  pantalla: {
    base: {
      diagnostico: "Falla en el panel de pantalla o en su cable de video.",
      pasos: [
        "Conectar un monitor externo para saber si el problema es la pantalla o la tarjeta de video.",
        "Revisar y reconectar el cable flex de la pantalla.",
        "Actualizar o reinstalar el driver de video.",
        "Si el monitor externo se ve bien, cambiar el panel de pantalla.",
      ],
      tiempo: "1 a 2 días", repuesto: true, costo: [180, 450],
    },
    reglas: [
      {
        palabras: ["cafe", "liquido", "derram", "mojad", "se mojo", "agua", "gaseosa"],
        diagnostico: "Daño por líquido derramado que afecta la pantalla o la placa.",
        pasos: [
          "Apagar el equipo, desconectar el cargador y retirar la batería si es posible.",
          "Abrir el equipo y secar los restos de líquido.",
          "Limpiar la placa y los conectores con alcohol isopropílico.",
          "Revisar la pantalla y el cable flex por corrosión.",
          "Cambiar las piezas dañadas si siguen fallando.",
        ],
        tiempo: "2 a 4 días", repuesto: true, costo: [150, 400],
      },
      {
        palabras: ["rota", "rajad", "rajo", "rompi", "trizad", "cayo", "golpe", "tinta", "quebr"],
        diagnostico: "Panel de pantalla roto por golpe o caída.",
        pasos: [
          "Confirmar el daño con un monitor externo (si se ve bien, la placa está sana).",
          "Respaldar la información del cliente.",
          "Cotizar el panel compatible con el modelo exacto.",
          "Cambiar el panel y probar brillo, colores y bisagras.",
        ],
        tiempo: "1 a 3 días (según stock)", repuesto: true, costo: [250, 600],
      },
      {
        palabras: ["raya", "linea", "colores", "cuadradito", "mancha"],
        diagnostico: "Líneas o manchas por falla del cable flex o del panel.",
        pasos: [
          "Probar con monitor externo para descartar la tarjeta de video.",
          "Revisar el cable flex y la bisagra (mover la tapa y ver si cambia la imagen).",
          "Reconectar o cambiar el cable flex.",
          "Si persiste, cambiar el panel.",
        ],
        tiempo: "1 a 2 días", repuesto: true, costo: [120, 450],
      },
      {
        palabras: ["sin senal", "no hay imagen", "negra", "no se ve nada", "en blanco"],
        diagnostico: "No llega señal de video: cable, conector o memoria RAM.",
        pasos: [
          "Revisar el cable de video (HDMI/VGA) y probar con otro.",
          "Limpiar y reacomodar la memoria RAM.",
          "Probar con otro monitor o una salida de video distinta.",
          "Revisar la tarjeta de video si el problema sigue.",
        ],
        tiempo: "2 a 4 horas", repuesto: false, costo: [50, 120],
      },
      {
        palabras: ["parpadea", "tiembla", "oscura", "brillo", "amarill"],
        diagnostico: "Falla en la retroiluminación o en la configuración de video.",
        pasos: [
          "Actualizar el driver de video y revisar la frecuencia de refresco.",
          "Ajustar brillo y perfil de color desde el sistema.",
          "Revisar el cable flex y la bisagra.",
          "Si sigue oscura, cambiar la retroiluminación o el panel.",
        ],
        tiempo: "3 horas a 1 día", repuesto: false, costo: [60, 200],
      },
    ],
  },

  bateria: {
    base: {
      diagnostico: "Batería desgastada o falla en el sistema de carga.",
      pasos: [
        "Probar con otro cargador original compatible.",
        "Revisar el puerto de carga (suciedad, pines flojos).",
        "Calibrar la batería: cargar al 100%, descargar por completo y volver a cargar.",
        "Revisar el estado de salud de la batería con software de diagnóstico.",
        "Cambiar la batería si su capacidad está por debajo del 60%.",
      ],
      tiempo: "2 horas a 1 día", repuesto: true, costo: [120, 280],
    },
    reglas: [
      {
        palabras: ["hinchad", "inflad", "levantando", "abombad"],
        diagnostico: "Batería hinchada: debe retirarse de inmediato.",
        pasos: [
          "Apagar el equipo y desconectar el cargador.",
          "No presionar ni perforar la batería.",
          "Retirar la batería con cuidado y guardarla en un lugar seguro.",
          "Instalar una batería nueva original o compatible.",
          "Revisar que la carcasa y el touchpad no hayan quedado dañados.",
        ],
        tiempo: "1 día", repuesto: true, costo: [150, 300],
      },
      {
        palabras: ["cafe", "liquido", "derram", "mojad", "se mojo", "gaseosa"],
        diagnostico: "Líquido en el circuito de carga: posible cortocircuito.",
        pasos: [
          "No conectar el cargador ni intentar encender el equipo.",
          "Retirar la batería y secar el interior.",
          "Limpiar la placa con alcohol isopropílico.",
          "Probar el circuito de carga y cambiar la batería si quedó dañada.",
        ],
        tiempo: "2 a 4 días", repuesto: true, costo: [150, 350],
      },
      {
        palabras: ["cargador", "cable", "no carga", "no se esta cargando", "conector", "mover el cable"],
        diagnostico: "Cargador dañado o puerto de carga flojo.",
        pasos: [
          "Probar con otro cargador del mismo voltaje.",
          "Revisar el cable del cargador por cortes o dobleces.",
          "Revisar y limpiar el puerto de carga; soldar si está flojo.",
          "Si el puerto está bien, revisar el circuito de carga de la placa.",
        ],
        tiempo: "2 horas a 1 día", repuesto: true, costo: [60, 150],
      },
      {
        palabras: ["no prende", "no enciende", "no quiere prender"],
        diagnostico: "El equipo no recibe energía: cargador, batería o placa.",
        pasos: [
          "Probar con otro cargador y ver si se enciende la luz de carga.",
          "Desconectar la batería y encender solo con el cargador.",
          "Mantener presionado el botón de encendido 30 segundos para descargar la placa.",
          "Medir voltajes en la placa si nada de lo anterior funciona.",
        ],
        tiempo: "1 a 2 días", repuesto: false, costo: [80, 250],
      },
      {
        palabras: ["dura", "rapido", "descarga", "media hora", "poquito"],
        diagnostico: "Batería con poca capacidad por desgaste.",
        pasos: [
          "Revisar el reporte de salud de la batería.",
          "Cerrar programas que consumen mucho en segundo plano.",
          "Calibrar la batería con un ciclo completo de carga y descarga.",
          "Cambiar la batería si la capacidad es baja.",
        ],
        tiempo: "1 a 3 horas", repuesto: true, costo: [120, 250],
      },
    ],
  },

  software: {
    base: {
      diagnostico: "Problema del sistema operativo o de algún programa.",
      pasos: [
        "Reiniciar y ver si el error se repite.",
        "Instalar las actualizaciones pendientes de Windows.",
        "Pasar un antivirus completo.",
        "Reinstalar el programa que falla.",
      ],
      tiempo: "1 a 3 horas", repuesto: false, costo: [40, 80],
    },
    reglas: [
      {
        palabras: ["virus", "anuncio", "ventanas raras", "encriptad", "pagar"],
        diagnostico: "Infección por virus o programas maliciosos.",
        pasos: [
          "Desconectar el equipo de internet.",
          "Respaldar los archivos importantes.",
          "Escanear con antivirus en modo seguro y eliminar amenazas.",
          "Limpiar extensiones del navegador y programas desconocidos.",
          "Si los archivos están encriptados, no pagar y evaluar formateo.",
        ],
        tiempo: "2 a 4 horas", repuesto: false, costo: [50, 100],
      },
      {
        palabras: ["lenta", "lento", "cuelga", "traba", "congela"],
        diagnostico: "Sistema lento por falta de recursos o disco con fallas.",
        pasos: [
          "Revisar el uso de CPU, RAM y disco en el Administrador de tareas.",
          "Quitar programas que inician con Windows.",
          "Revisar la salud del disco duro.",
          "Recomendar cambio a disco SSD o más memoria RAM.",
        ],
        tiempo: "2 horas a 1 día", repuesto: false, costo: [50, 150],
      },
      {
        palabras: ["pantalla azul", "no arranca", "logo", "reinicia"],
        diagnostico: "Windows dañado o error de arranque.",
        pasos: [
          "Entrar en modo seguro o usar la reparación de inicio.",
          "Revisar el disco y la memoria RAM con diagnóstico.",
          "Desinstalar la última actualización o driver instalado.",
          "Respaldar archivos y reinstalar Windows si no arranca.",
        ],
        tiempo: "3 horas a 1 día", repuesto: false, costo: [60, 120],
      },
      {
        palabras: ["borraron", "recuperar", "perdi"],
        diagnostico: "Archivos borrados que se pueden recuperar.",
        pasos: [
          "Dejar de usar el equipo para no sobrescribir datos.",
          "Revisar la papelera y las versiones anteriores.",
          "Usar software de recuperación de datos.",
          "Configurar respaldo automático en la nube.",
        ],
        tiempo: "2 a 6 horas", repuesto: false, costo: [80, 200],
      },
      {
        palabras: ["contrasena", "clave", "olvide"],
        diagnostico: "Acceso bloqueado por contraseña olvidada.",
        pasos: [
          "Verificar si es cuenta local o cuenta Microsoft.",
          "Restablecer la contraseña desde la cuenta Microsoft.",
          "Si es cuenta local, restablecer con herramienta de recuperación.",
        ],
        tiempo: "1 hora", repuesto: false, costo: [30, 60],
      },
    ],
  },

  red: {
    base: {
      diagnostico: "Falla de conexión a internet o en la red local.",
      pasos: [
        "Reiniciar el módem/router y el equipo.",
        "Probar si otros dispositivos tienen internet.",
        "Olvidar la red wifi y volver a conectarse.",
        "Actualizar el driver de la tarjeta de red.",
      ],
      tiempo: "1 a 2 horas", repuesto: false, costo: [40, 80],
    },
    reglas: [
      {
        palabras: ["luz roja", "se cayo", "todo el local", "ninguna computadora", "oficina"],
        diagnostico: "Corte del servicio o falla en el módem/router.",
        pasos: [
          "Revisar las luces del módem y el cable del proveedor.",
          "Reiniciar el módem 30 segundos desenchufado.",
          "Llamar al proveedor de internet para verificar cortes.",
          "Cambiar el router si sigue sin funcionar.",
        ],
        tiempo: "1 a 3 horas", repuesto: false, costo: [50, 150],
      },
      {
        palabras: ["no detecta", "no aparece", "tarjeta de red"],
        diagnostico: "La tarjeta de red wifi está desactivada o dañada.",
        pasos: [
          "Revisar que el wifi no esté apagado (tecla o modo avión).",
          "Reinstalar el driver de la tarjeta de red.",
          "Probar con un adaptador wifi USB.",
          "Cambiar la tarjeta de red si no responde.",
        ],
        tiempo: "1 a 3 horas", repuesto: true, costo: [60, 120],
      },
      {
        palabras: ["lento", "se corta", "desconecta", "inestable", "no llega", "segundo piso"],
        diagnostico: "Señal wifi débil o inestable.",
        pasos: [
          "Medir la señal en las zonas de la casa o local.",
          "Cambiar el canal del wifi para evitar interferencias.",
          "Ubicar el router en un lugar central y alto.",
          "Instalar un repetidor o sistema mesh.",
        ],
        tiempo: "1 a 2 horas", repuesto: false, costo: [50, 180],
      },
      {
        palabras: ["dns", "sin internet", "ninguna pagina"],
        diagnostico: "Conectado al wifi pero sin salida a internet (DNS o IP).",
        pasos: [
          "Ejecutar el solucionador de problemas de red.",
          "Renovar la IP y limpiar la caché DNS (ipconfig).",
          "Configurar DNS públicos (8.8.8.8 y 1.1.1.1).",
          "Reiniciar el router.",
        ],
        tiempo: "1 hora", repuesto: false, costo: [30, 60],
      },
    ],
  },

  impresora: {
    base: {
      diagnostico: "Falla de impresión por driver, tinta o mecanismo.",
      pasos: [
        "Revisar que la impresora esté encendida y conectada.",
        "Reinstalar el driver de la impresora.",
        "Limpiar la cola de impresión.",
        "Imprimir una hoja de prueba desde la impresora.",
      ],
      tiempo: "1 a 3 horas", repuesto: false, costo: [40, 80],
    },
    reglas: [
      {
        palabras: ["atasca", "atraca", "papel", "jala", "agarra", "arrugad"],
        diagnostico: "Atasco de papel o rodillos de arrastre gastados.",
        pasos: [
          "Retirar con cuidado el papel atascado.",
          "Limpiar los rodillos de arrastre con un paño húmedo.",
          "Usar papel seco y sin dobleces.",
          "Cambiar los rodillos si están lisos o gastados.",
        ],
        tiempo: "2 horas a 1 día", repuesto: true, costo: [50, 150],
      },
      {
        palabras: ["raya", "mancha", "desteñid", "clarito", "blanco", "tinta", "cabezal"],
        diagnostico: "Cabezales obstruidos o falta de tinta.",
        pasos: [
          "Revisar los niveles de tinta y recargar.",
          "Ejecutar la limpieza de cabezales desde el software.",
          "Imprimir el patrón de inyectores para verificar.",
          "Hacer limpieza profunda o cambiar el cabezal si sigue fallando.",
        ],
        tiempo: "2 a 4 horas", repuesto: false, costo: [40, 120],
      },
      {
        palabras: ["no reconoce", "driver", "cola", "wifi", "no imprime"],
        diagnostico: "La computadora no se comunica con la impresora.",
        pasos: [
          "Revisar el cable USB o la conexión wifi de la impresora.",
          "Borrar la cola de impresión y reiniciar el servicio de cola.",
          "Desinstalar y volver a instalar el driver oficial.",
          "Configurar la impresora como predeterminada.",
        ],
        tiempo: "1 a 2 horas", repuesto: false, costo: [30, 70],
      },
      {
        palabras: ["parpadea", "luz naranja", "almohadilla", "error"],
        diagnostico: "La impresora está bloqueada por un error interno.",
        pasos: [
          "Revisar el código de error en el panel o en el software.",
          "Apagar y desenchufar la impresora 5 minutos.",
          "Si son almohadillas llenas, limpiarlas y reiniciar el contador.",
          "Revisar sensores y cartuchos.",
        ],
        tiempo: "3 horas a 1 día", repuesto: false, costo: [60, 150],
      },
    ],
  },

  // Detectada por foto (clase teclado_danado)
  teclado: {
    base: {
      diagnostico: "Teclado dañado: teclas rotas, sueltas o que no responden.",
      pasos: [
        "Probar todas las teclas con un teclado en pantalla o un programa de prueba.",
        "Conectar un teclado USB para confirmar que la placa funciona.",
        "Limpiar debajo de las teclas y revisar el cable flex del teclado.",
        "Cambiar el teclado si las teclas siguen sin responder.",
      ],
      tiempo: "1 a 2 días", repuesto: true, costo: [80, 200],
    },
    reglas: [
      {
        palabras: ["cafe", "liquido", "derram", "mojad", "se mojo", "gaseosa", "agua"],
        diagnostico: "Líquido derramado sobre el teclado.",
        pasos: [
          "Apagar el equipo y no volver a encenderlo hasta revisarlo.",
          "Retirar el teclado y secar la placa que está debajo.",
          "Limpiar con alcohol isopropílico los restos de líquido.",
          "Cambiar el teclado si quedó pegajoso o con teclas sin respuesta.",
        ],
        tiempo: "1 a 3 días", repuesto: true, costo: [100, 250],
      },
      {
        palabras: ["tecla", "suelta", "salto", "rota", "falta"],
        diagnostico: "Teclas sueltas o rotas.",
        pasos: [
          "Revisar si el mecanismo (tijera) de la tecla está completo.",
          "Recolocar la tecla o cambiar solo la pieza si hay repuesto.",
          "Si son varias teclas, cambiar el teclado completo.",
        ],
        tiempo: "2 horas a 1 día", repuesto: true, costo: [40, 180],
      },
    ],
  },
};

// Palabras que indican riesgo para el cliente o el técnico
const RIESGOS = [
  { palabras: ["hinchad", "inflad", "abombad", "levantando"], mensaje: "Batería hinchada: riesgo de incendio. No cargar ni usar el equipo." },
  { palabras: ["liquido", "derram", "mojad", "se mojo", "cayo agua", "echo agua", "cafe", "gaseosa"], mensaje: "Líquido derramado: apagar y desconectar de inmediato, no encender hasta revisarlo." },
  { palabras: ["quemado", "humo", "chispa", "olor"], mensaje: "Olor a quemado o chispas: desconectar de la corriente. Riesgo eléctrico." },
  { palabras: ["quema la mano", "calienta demasiado", "calienta bien feo"], mensaje: "Sobrecalentamiento grave: no usar el equipo sobre la cama ni cargarlo sin supervisión." },
];

// Quita tildes y pasa a minúsculas
function normalizar(t) {
  return t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
}

// Arma la solución sugerida según la categoría y lo que dijo el cliente
function sugerirSolucion(categoria, texto) {
  const t = normalizar(texto);
  const cat = SOLUCIONES[categoria];
  if (!cat) return null;
  const regla = cat.reglas.find((r) => r.palabras.some((p) => t.includes(p)));
  const sol = { ...(regla || cat.base) };
  sol.riesgos = RIESGOS.filter((r) => r.palabras.some((p) => t.includes(p))).map((r) => r.mensaje);
  return sol;
}
