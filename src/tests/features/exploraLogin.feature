Feature: Flujo del card Explora desde Tu ruta (inicio de sesión)

# Usuario existente que llega a Tu ruta con Explora en estado "Nuevo".
# Define TEST_DNI y TEST_TIPO_DOC con el usuario a usar (mandan sobre el Examples).
# Parametrizable: TEST_EXPLORA_SABE = si | dudando   y   TEST_EXPLORA_EMOCION = 1 | 2 | 3

# 4to, 5to y egresado que hizo el TOV (Conócete Completado)
@exploralogin
Scenario Outline: Login y flujo Explora desde Tu ruta - <seccion>
Given el usuario se encuentra en la página de inicio
When ingresa a la opcion Ya tengo cuenta
And ingresa el DNI "<dni>" de la seccion "<seccion>" con tipo de documento "<tipoDocumento>"
And ingresa el número de celular
And da clic en Continuar
And el usuario inicia sesión y llega a Tu ruta
Then en Tu ruta Conócete está Completado y Explora está Nuevo
And el usuario ingresa a Explora y da clic en ¡Vamos!
And el usuario termina la conversación con el asistente vocacional
And el usuario responde "<sabeCarrera>" a si ya sabe qué carrera quiere estudiar y elige la carrera "<carrera>"
And el usuario califica la experiencia de Explora con 4 estrellas
And el usuario responde el medidor de emociones con la opción "<emocion>"
Then en Tu ruta Conócete y Explora se muestran como Completado

  @4to
  Examples:
    | seccion | dni        | tipoDocumento | sabeCarrera | carrera        | emocion |
    | 4to | 0209112617 | Pasaporte | si | Administración | 1 |

  @5to
  Examples:
    | seccion | dni        | tipoDocumento | sabeCarrera | carrera        | emocion |
    | 5to | 0209112618 | Pasaporte | si | Administración | 1 |

  @egresado
  Examples:
    | seccion | dni        | tipoDocumento | sabeCarrera | carrera        | emocion |
    | egresado | 0204112633 | Pasaporte | si | Administración | 1 |

# Egresado que no hizo el TOV: solo la card Explora
@exploralogin
Scenario Outline: Login sin TOV y flujo Explora desde Tu ruta - <seccion>
Given el usuario se encuentra en la página de inicio
When ingresa a la opcion Ya tengo cuenta
And ingresa el DNI "<dni>" de la seccion "<seccion>" con tipo de documento "<tipoDocumento>"
And ingresa el número de celular
And da clic en Continuar
And el usuario inicia sesión y llega a Tu ruta
Then en Tu ruta solo se muestra Explora como Nuevo
And el usuario ingresa a Explora y da clic en ¡Vamos!
And el usuario termina la conversación con el asistente vocacional
And el usuario responde "<sabeCarrera>" a si ya sabe qué carrera quiere estudiar y elige la carrera "<carrera>"
And el usuario califica la experiencia de Explora con 4 estrellas
And el usuario responde el medidor de emociones con la opción "<emocion>"
Then en Tu ruta Explora se muestra como Completado

  @egresadosintov
  Examples:
    | seccion | dni        | tipoDocumento | sabeCarrera | carrera        | emocion |
    | egresado | 04112628 | DNI | si | Administración | 1 |

