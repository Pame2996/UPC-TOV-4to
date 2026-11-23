import {When, Then} from '@cucumber/cucumber';
import {pageFixture} from '../../hooks/pageFixture';
import {CustomWorld} from '../../hooks/world';
import {CompletarTov} from '../pages/completarTovPage';

let completarTov: CompletarTov;

When('el usuario continúa con "Quiero saber más" de las carreras compatibles', async function () {
    completarTov = new CompletarTov(pageFixture.page);
    await completarTov.clickQuieroSaberMas();
});

When('el usuario responde la asesoría vocacional según su grado', async function (this: CustomWorld) {
    await completarTov.responderAsesoria(this.grado, this.capturarPantalla);
});

When('el usuario descarga sus resultados con el celular {string}', async function (this: CustomWorld, telefono: string) {
    await completarTov.descargarResultados(telefono, this.capturarPantalla, this.capturarPantalla);
});

When('el usuario continúa en la pantalla de éxito del autoconocimiento', async function (this: CustomWorld) {
    await completarTov.continuarGanasteClaridad(this.capturarPantalla);
});

When('el usuario califica la experiencia con {int} estrellas', async function (this: CustomWorld, estrellas: number) {
    await completarTov.calificarExperiencia(estrellas, this.capturarPantalla);
});

Then('en Tu ruta la card de Conócete se muestra como Completado', async function (this: CustomWorld) {
    await completarTov.validarTuRutaCompletada(this.grado, this.capturarPantalla);
});
