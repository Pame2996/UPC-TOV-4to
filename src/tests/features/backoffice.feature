Feature: Backoffice - reportes de estado del usuario

# Consulta en el backoffice a un usuario ya creado (documento = TEST_DNI) y valida lo que dicen los reportes.
# Requiere la sesión guardada:  npx ts-node scripts/guardarSesionBackoffice.ts
#
# Descarga TOV:        STATUS CONSOLIDADO = Pendiente | Completado ; STATUS DECIDE WEB = pantalla donde se quedó (tabla Status_web.xlsx)
# Reporte Consolidado: STATUS CONSOLIDADO igual; MODULO CONOCETE y MODULO EXPLORA = New | IN_PROGRESS | COMPLETED
# En los valores esperados se admite "|" para alternativas y "*" como comodín.

@backoffice
Scenario Outline: Los reportes del backoffice reflejan el estado del usuario - <descripcion>
Given el backoffice consulta al usuario del colegio "<colegio>" y grado "<grado>"
Then Descarga TOV muestra Status consolidado "<consolidado>" y Status Decide web "<statusWeb>"
And Reporte Consolidado muestra Status consolidado "<consolidado>", módulo Conócete "<conocete>" y módulo Explora "<explora>"

  @bo5toexplora
  Examples:
    | descripcion                         | colegio | grado                        | consolidado | statusWeb    | conocete  | explora     |
    | 5to terminó el TOV y está en Explora | 0340414 | Grado 11 o 5to de secundaria | Completado  | EXPLORA_HOME | COMPLETED | IN_PROGRESS |

  @bo4totov
  Examples:
    | descripcion                              | colegio | grado                        | consolidado | statusWeb                        | conocete    | explora |
    | 4to a mitad del TOV (bloque 2, pregunta) | 0340414 | Grado 10 o 4to de secundaria | Pendiente   | TEST_VOCACIONAL_4TO_BLOCK_2_*    | IN_PROGRESS | New     |

# Solo descarga y muestra lo que dicen los reportes del usuario (TEST_DNI), sin comparar: "*" acepta cualquier valor
@bomuestra
Scenario Outline: Muestra el estado actual del usuario en el backoffice - <reporte>
Given el backoffice consulta al usuario del colegio "<colegio>" y grado "<grado>"
Then Descarga TOV muestra Status consolidado "*" y Status Decide web "*"
And Reporte Consolidado muestra Status consolidado "*", módulo Conócete "*" y módulo Explora "*"

  @bomuestra4to
  Examples:
    | reporte        | colegio | grado                        |
    | usuario de 4to | 0340414 | Grado 10 o 4to de secundaria |

  @bomuestra5to
  Examples:
    | reporte        | colegio | grado                        |
    | usuario de 5to | 0340414 | Grado 11 o 5to de secundaria |
