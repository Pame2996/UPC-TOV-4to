Feature: Usuario existente inicia sesión y completa el TOV hasta Conócete Completado

@logintov
Scenario Outline: Login, retoma el TOV desde la primera pregunta y completa Conócete - <seccion>
Given el usuario se encuentra en la página de inicio
When ingresa a la opcion Ya tengo cuenta
And ingresa el DNI "<dni>" de la seccion "<seccion>" con tipo de documento "<tipoDocumento>"
And ingresa el número de celular
And da clic en Continuar
And el usuario retoma el test de personalidad donde se quedó
And responde el test de Riasec
And responde el test de Vocare
And visualiza y valida los resultados de carreras
And el usuario continúa con "Quiero saber más" de las carreras compatibles
And el usuario responde la asesoría vocacional según su grado
And el usuario descarga sus resultados con el celular "960758095"
And el usuario continúa en la pantalla de éxito del autoconocimiento
And el usuario califica la experiencia con 4 estrellas
Then en Tu ruta la card de Conócete se muestra como Completado

  @4to
  Examples:
    | seccion | dni      | tipoDocumento |
    | 4to     | 09082601 | Pasaporte     |

  @5to
  Examples:
    | seccion | dni        | tipoDocumento |
    | 5to     | 0210082611 | Pasaporte     |
