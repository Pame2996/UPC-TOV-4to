Feature: Card Conócete En progreso - volver a donde se quedó el usuario

# TC13: el usuario está en Conócete (preguntas abiertas), da clic en Inicio y luego en Comenzar
@tc13
Scenario Outline: El usuario en Conócete da clic en Inicio y vuelve a donde se quedó - <grado>
Given el usuario ingresa a la página principal de UPC
When el usuario da clic en Registrarme
And el usuario selecciona el colegio con código "<colegio>"
And el usuario selecciona el grado "<grado>"
And el usuario da clic en Continuar
And el usuario selecciona la opción "<dondeEstasTuOpcion>" en la pantalla Dónde estás tú
And el usuario da clic en Continuar
And el usuario ingresa sus datos personales con tipo de documento "<tipoDocumento>"
And el usuario da clic en Continuar
And el usuario selecciona sus carreras de interés "Ingeniería de Software" y "Administración"
And el usuario selecciona dónde quiere estudiar "Lima"
And el usuario selecciona la modalidad de estudio "Presencial"
And el usuario omite la selección de universidad
And el usuario confirma su ruta
And el usuario selecciona lo que más valora de la universidad "Empleabilidad garantizada"
And el usuario selecciona cómo financiará sus estudios "Padre, madre o ambos"
And el usuario inicia la aventura de autoconocimiento
And el usuario responde solo la primera pregunta de autoconocimiento
And el usuario da clic en Inicio y Tu ruta muestra Conócete En progreso
Then al dar clic en Comenzar vuelve a la pantalla donde se quedó

  @4to
  Examples:
    | colegio | grado                        | dondeEstasTuOpcion | tipoDocumento |
    | 0340414 | Grado 10 o 4to de secundaria | 1                   | DNI           |

  @5to
  Examples:
    | colegio | grado                        | dondeEstasTuOpcion | tipoDocumento |
    | 0340414 | Grado 11 o 5to de secundaria | 1                   | DNI           |

  @egresado
  Examples:
    | colegio | grado                  | dondeEstasTuOpcion | tipoDocumento |
    | 0340414 | Ya terminé el colegio  | 1                   | DNI           |

# TC10: el usuario está en el TOV (Home de preguntas), da clic en Inicio y luego en Comenzar
@tc10
Scenario Outline: El usuario en el Home del TOV da clic en Inicio y vuelve a donde se quedó - <grado>
Given el usuario ingresa a la página principal de UPC
When el usuario da clic en Registrarme
And el usuario selecciona el colegio con código "<colegio>"
And el usuario selecciona el grado "<grado>"
And el usuario da clic en Continuar
And el usuario selecciona la opción "<dondeEstasTuOpcion>" en la pantalla Dónde estás tú
And el usuario da clic en Continuar
And el usuario ingresa sus datos personales con tipo de documento "<tipoDocumento>"
And el usuario da clic en Continuar
And el usuario selecciona sus carreras de interés "Ingeniería de Software" y "Administración"
And el usuario selecciona dónde quiere estudiar "Lima"
And el usuario selecciona la modalidad de estudio "Presencial"
And el usuario omite la selección de universidad
And el usuario confirma su ruta
And el usuario selecciona lo que más valora de la universidad "Empleabilidad garantizada"
And el usuario selecciona cómo financiará sus estudios "Padre, madre o ambos"
And el usuario inicia la aventura de autoconocimiento
And el usuario responde las preguntas de autoconocimiento
And el usuario finaliza la sección de autoconocimiento
And el usuario da clic en Inicio y Tu ruta muestra Conócete En progreso
Then al dar clic en Comenzar vuelve a la pantalla donde se quedó

  @4to
  Examples:
    | colegio | grado                        | dondeEstasTuOpcion | tipoDocumento |
    | 0340414 | Grado 10 o 4to de secundaria | 1                   | DNI           |

  @5to
  Examples:
    | colegio | grado                        | dondeEstasTuOpcion | tipoDocumento |
    | 0340414 | Grado 11 o 5to de secundaria | 1                   | DNI           |

  @egresado
  Examples:
    | colegio | grado                  | dondeEstasTuOpcion | tipoDocumento |
    | 0340414 | Ya terminé el colegio  | 1                   | DNI           |

# TC09: Inicio -> Comenzar en 4 puntos del TOV tras las preguntas abiertas
# (inicio de resultados, descarga, Ganaste y CSAT); al final Conócete queda Completado
@tc09
Scenario Outline: El usuario da clic en Inicio y Comenzar durante el cierre del TOV - <grado>
Given el usuario ingresa a la página principal de UPC
When el usuario da clic en Registrarme
And el usuario selecciona el colegio con código "<colegio>"
And el usuario selecciona el grado "<grado>"
And el usuario da clic en Continuar
And el usuario selecciona la opción "<dondeEstasTuOpcion>" en la pantalla Dónde estás tú
And el usuario da clic en Continuar
And el usuario ingresa sus datos personales con tipo de documento "<tipoDocumento>"
And el usuario da clic en Continuar
And el usuario selecciona sus carreras de interés "Ingeniería de Software" y "Administración"
And el usuario selecciona dónde quiere estudiar "Lima"
And el usuario selecciona la modalidad de estudio "Presencial"
And el usuario omite la selección de universidad
And el usuario confirma su ruta
And el usuario selecciona lo que más valora de la universidad "Empleabilidad garantizada"
And el usuario selecciona cómo financiará sus estudios "Padre, madre o ambos"
And el usuario inicia la aventura de autoconocimiento
And el usuario responde las preguntas de autoconocimiento
And el usuario finaliza la sección de autoconocimiento
And inicia el test de personalidad
And responde el test de Riasec
And responde el test de Vocare
# Punto 1: inicio de resultados (en 4to esta pantalla no tiene barra de navegación)
And si la pantalla muestra la barra de navegación, el usuario da clic en Inicio y vuelve con Comenzar
And visualiza y valida los resultados de carreras
And el usuario continúa con "Quiero saber más" de las carreras compatibles
And el usuario responde la asesoría vocacional según su grado
# Punto 2: descarga de resultados
And el usuario da clic en Inicio y Tu ruta muestra Conócete En progreso
And al dar clic en Comenzar vuelve a la pantalla donde se quedó
And el usuario descarga sus resultados con el celular "960758095"
# Punto 3: Ganaste claridad
And el usuario da clic en Inicio y Tu ruta muestra Conócete En progreso
And al dar clic en Comenzar vuelve a la pantalla donde se quedó
And el usuario continúa en la pantalla de éxito del autoconocimiento
# Punto 4: CSAT
And el usuario da clic en Inicio y Tu ruta muestra Conócete En progreso
And al dar clic en Comenzar vuelve a la pantalla donde se quedó
And el usuario califica la experiencia con 4 estrellas
Then en Tu ruta la card de Conócete se muestra como Completado

  @4to
  Examples:
    | colegio | grado                        | dondeEstasTuOpcion | tipoDocumento |
    | 0340414 | Grado 10 o 4to de secundaria | 1                   | DNI           |

  @5to
  Examples:
    | colegio | grado                        | dondeEstasTuOpcion | tipoDocumento |
    | 0340414 | Grado 11 o 5to de secundaria | 1                   | DNI           |

  @egresado
  Examples:
    | colegio | grado                  | dondeEstasTuOpcion | tipoDocumento |
    | 0340414 | Ya terminé el colegio  | 1                   | DNI           |
