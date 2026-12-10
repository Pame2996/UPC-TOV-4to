import {When, Then} from '@cucumber/cucumber';
import {pageFixture} from '../../hooks/pageFixture';
import {RegistroMasTov} from '../pages/registroMasTovPage';
import {appendTestData} from '../utils/dataGenerator';
import {CustomWorld} from '../../hooks/world';

When('el usuario llega a Tu ruta seleccionando lo que valora {string} y el financiamiento {string}', async function (this: CustomWorld, valora: string, financiamiento: string) {
    const aplico = await new RegistroMasTov(pageFixture.page).llegarATuRuta(valora, financiamiento, this.capturarPantalla);
    appendTestData(`Llegó a Tu ruta (valora: ${aplico.valora ? valora : 'no aplicó'}, financiamiento: ${aplico.financiamiento ? financiamiento : 'no aplicó'})`);
});

Then('en Tu ruta no se muestra la card de Conócete', async function (this: CustomWorld) {
    await new RegistroMasTov(pageFixture.page).validarSinCardConocete();
    await this.capturarPantalla(); // evidencia de Tu ruta ya validada
});
