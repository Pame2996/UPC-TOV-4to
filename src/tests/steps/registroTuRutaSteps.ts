import {Then} from '@cucumber/cucumber';
import {pageFixture} from '../../hooks/pageFixture';
import {CustomWorld} from '../../hooks/world';
import {RegistroMasTov} from '../pages/registroMasTovPage';

// Deja al usuario en Tu ruta (Conócete "Por iniciar") sin pulsar Comenzar
Then('el usuario llega a Tu ruta listo para iniciar Conócete', async function (this: CustomWorld) {
    const page = pageFixture.page;
    await page.waitForURL(/tu-ruta/, { timeout: 30000 });
    await page.getByRole('button', { name: /^¡?Comenzar!?$/ }).first().waitFor({ state: 'visible', timeout: 60000 });
    await new RegistroMasTov(page).validarTuRutaInicial(this.grado !== '4to');
    await this.capturarPantalla?.();
    console.log(`✔ Usuario listo en Tu ruta para iniciar Conócete (${this.grado})`);
});
