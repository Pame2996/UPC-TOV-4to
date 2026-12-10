import {When, Then} from '@cucumber/cucumber';
import {pageFixture} from '../../hooks/pageFixture';
import {CustomWorld} from '../../hooks/world';
import {Explora, SabeCarrera, OpcionEmocion} from '../pages/exploraPage';

let explora: Explora;

// Parametrizable: el Examples trae el valor por defecto y las variables de entorno mandan sobre él
//   TEST_EXPLORA_SABE = si | no (o dudando)        TEST_EXPLORA_EMOCION = 1 | 2 | 3
function sabeCarrera(porDefecto: string): SabeCarrera {
    const valor = ((process.env.TEST_EXPLORA_SABE || '').trim() || porDefecto).toLowerCase();
    if (/^s[ií]$/.test(valor)) return 'Sí';
    if (valor === 'no' || valor.startsWith('dud')) return 'Sigo dudando';
    throw new Error(`Valor no válido para "¿Ya sabes qué carrera?": "${valor}". Usa: si | no | dudando`);
}

function opcionEmocion(porDefecto: string): OpcionEmocion {
    const valor = (process.env.TEST_EXPLORA_EMOCION || '').trim() || porDefecto;
    if (valor === '1' || valor === '2' || valor === '3') return Number(valor) as OpcionEmocion;
    throw new Error(`Opción del medidor de emociones no válida: "${valor}". Usa: 1 | 2 | 3`);
}

When('el usuario inicia sesión y llega a Tu ruta', async function () {
    await pageFixture.page.waitForURL(/tu-ruta/, { timeout: 45000 });
});

Then('en Tu ruta Conócete está Completado y Explora está Nuevo', async function (this: CustomWorld) {
    explora = new Explora(pageFixture.page);
    await explora.validarTuRutaExploraNuevo(true, this.capturarPantalla);
});

Then('en Tu ruta solo se muestra Explora como Nuevo', async function (this: CustomWorld) {
    explora = new Explora(pageFixture.page);
    await explora.validarTuRutaExploraNuevo(false, this.capturarPantalla);
});

When('el usuario ingresa a Explora y da clic en ¡Vamos!', async function (this: CustomWorld) {
    explora = new Explora(pageFixture.page);
    await explora.ingresarYComenzar(this.capturarPantalla);
});

When('el usuario termina la conversación con el asistente vocacional', async function (this: CustomWorld) {
    await explora.terminarConversacion(this.capturarPantalla);
});

When('el usuario responde {string} a si ya sabe qué carrera quiere estudiar y elige la carrera {string}', async function (this: CustomWorld, sabe: string, carrera: string) {
    await explora.responderYaSabesCarrera(sabeCarrera(sabe), carrera, this.capturarPantalla);
});

When('el usuario califica la experiencia de Explora con {int} estrellas', async function (this: CustomWorld, estrellas: number) {
    await explora.calificarExperiencia(estrellas, this.capturarPantalla);
});

When('el usuario responde el medidor de emociones con la opción {string}', async function (this: CustomWorld, opcion: string) {
    await explora.responderMedidor(opcionEmocion(opcion), this.capturarPantalla);
});

Then('en Tu ruta Conócete y Explora se muestran como Completado', async function (this: CustomWorld) {
    await explora.validarTuRutaCompletada(true, this.capturarPantalla);
});

Then('en Tu ruta Explora se muestra como Completado', async function (this: CustomWorld) {
    await explora.validarTuRutaCompletada(false, this.capturarPantalla);
});
