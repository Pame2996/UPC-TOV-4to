Feature: Flujo del card Explora desde el registro

# Parametrizable por variable de entorno (mandan sobre el Examples):
#   TEST_EXPLORA_SABE = si | dudando      -> "¿Ya sabes qué carrera quieres estudiar?"
#   TEST_EXPLORA_EMOCION = 1 | 2 | 3      -> medidor de emociones

# 4to, 5to y egresado que hace TOV: registro, TOV completo y luego Explora
@exploraregistro
Scenario Outline: Registro, TOV completo y flujo Explora - <grado>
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
And el usuario selecciona lo que más valora de la universidad "Empleabilidad garantizada"
And el usuario selecciona cómo financiará sus estudios "Padre, madre o ambos"
And el usuario inicia la aventura de autoconocimiento
And el usuario responde las preguntas de autoconocimiento
And el usuario finaliza la sección de autoconocimiento
And inicia el test de personalidad
And responde el test de Riasec
And responde el test de Vocare
And visualiza y valida los resultados de carreras
And el usuario continúa con "Quiero saber más" de las carreras compatibles
And el usuario responde la asesoría vocacional según su grado
And el usuario descarga sus resultados con el celular "960758095"
And el usuario continúa en la pantalla de éxito del autoconocimiento
And el usuario califica la experiencia con 4 estrellas
Then en Tu ruta Conócete está Completado y Explora está Nuevo
And el usuario ingresa a Explora y da clic en ¡Vamos!
And el usuario termina la conversación con el asistente vocacional
And el usuario responde "<sabeCarrera>" a si ya sabe qué carrera quiere estudiar y elige la carrera "<carrera>"
And el usuario califica la experiencia de Explora con 4 estrellas
And el usuario responde el medidor de emociones con la opción "<emocion>"
Then en Tu ruta Conócete y Explora se muestran como Completado

  @4to
  Examples:
    | colegio | grado                        | dondeEstasTuOpcion | tipoDocumento | sabeCarrera | carrera        | emocion |
    | 0340414 | Grado 10 o 4to de secundaria | 1 | DNI | si | Administración | 1 |

  @5to
  Examples:
    | colegio | grado                        | dondeEstasTuOpcion | tipoDocumento | sabeCarrera | carrera        | emocion |
    | 0340414 | Grado 11 o 5to de secundaria | 1 | DNI | si | Administración | 1 |

  @egresado
  Examples:
    | colegio | grado                        | dondeEstasTuOpcion | tipoDocumento | sabeCarrera | carrera        | emocion |
    | 0340414 | Ya terminé el colegio | 1 | DNI | si | Administración | 1 |

# Egresado que NO hace TOV (opciones 2, 3, 4 y 5 de "Dónde estás tú", todas se comportan igual): no hay card Conócete, solo Explora
# Tags: @egresadosintov (las 4 opciones) o @sintov2 / @sintov3 / @sintov4 / @sintov5 (una sola)
@exploraregistro
Scenario Outline: Registro sin TOV y flujo Explora - egresado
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
And el usuario llega a Tu ruta seleccionando lo que valora "Empleabilidad garantizada" y el financiamiento "Padre, madre o ambos"
Then en Tu ruta no se muestra la card de Conócete
And en Tu ruta solo se muestra Explora como Nuevo
And el usuario ingresa a Explora y da clic en ¡Vamos!
And el usuario termina la conversación con el asistente vocacional
And el usuario responde "<sabeCarrera>" a si ya sabe qué carrera quiere estudiar y elige la carrera "<carrera>"
And el usuario califica la experiencia de Explora con 4 estrellas
And el usuario responde el medidor de emociones con la opción "<emocion>"
Then en Tu ruta Explora se muestra como Completado

  @egresadosintov @sintov2
  Examples:
    | colegio | grado                        | dondeEstasTuOpcion | tipoDocumento | sabeCarrera | carrera        | emocion |
    | 0340414 | Ya terminé el colegio | 2 | DNI | si | Administración | 1 |

  @egresadosintov @sintov3
  Examples:
    | colegio | grado                        | dondeEstasTuOpcion | tipoDocumento | sabeCarrera | carrera        | emocion |
    | 0340414 | Ya terminé el colegio | 3 | DNI | si | Administración | 1 |

  @egresadosintov @sintov4
  Examples:
    | colegio | grado                        | dondeEstasTuOpcion | tipoDocumento | sabeCarrera | carrera        | emocion |
    | 0340414 | Ya terminé el colegio | 4 | DNI | si | Administración | 1 |

  @egresadosintov @sintov5
  Examples:
    | colegio | grado                        | dondeEstasTuOpcion | tipoDocumento | sabeCarrera | carrera        | emocion |
    | 0340414 | Ya terminé el colegio | 5 | DNI | si | Administración | 1 |
