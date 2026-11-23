import {When, Then} from '@cucumber/cucumber';
import {pageFixture} from '../../hooks/pageFixture';
import {CustomWorld} from '../../hooks/world';
import {RegistroMasTov} from '../pages/registroMasTovPage';
import {EnProgreso} from '../pages/enProgresoPage';

let enProgreso: EnProgreso;
let urlPrevia = '';

When('el usuario responde solo la primera pregunta de autoconocimiento', async function (this: CustomWorld) {
    await new RegistroMasTov(pageFixture.page).responderPreguntasAbiertas(['Prueba Pasado'], this.capturarPantalla);
});

When('el usuario da clic en Inicio y Tu ruta muestra Conócete En progreso', async function (this: CustomWorld) {
    enProgreso = new EnProgreso(pageFixture.page);
    urlPrevia = await enProgreso.irAInicio();
    await enProgreso.validarTuRutaEnProgreso(this.grado, this.capturarPantalla);
});

Then('al dar clic en Comenzar vuelve a la pantalla donde se quedó', async function (this: CustomWorld) {
    await enProgreso.continuarDesdeCard(urlPrevia, this.capturarPantalla);
});

// Pantallas que (según el grado) pueden no tener la barra de navegación, p. ej. "Conoce las carreras más compatibles contigo" en 4to.
// Si no hay barra se deja el aviso en consola y se continúa; si la hay, se hace Inicio -> Comenzar.
When('si la pantalla muestra la barra de navegación, el usuario da clic en Inicio y vuelve con Comenzar', async function (this: CustomWorld) {
    enProgreso = new EnProgreso(pageFixture.page);
    if (!(await enProgreso.hayBarraNavegacion())) {
        console.log(`  ⚠ ${this.grado ?? 'sin grado'}: esta pantalla no muestra la barra de navegación (no hay botón Inicio); se omite este punto`);
        return;
    }
    urlPrevia = await enProgreso.irAInicio();
    await enProgreso.validarTuRutaEnProgreso(this.grado, this.capturarPantalla);
    await enProgreso.continuarDesdeCard(urlPrevia, this.capturarPantalla);
});
