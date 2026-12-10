import {When} from '@cucumber/cucumber';
import {pageFixture} from '../../hooks/pageFixture';
import {CustomWorld} from '../../hooks/world';
import {RealizaTOVBigFive} from '../pages/realizarTOVBigFivePage';

// Tras el login el usuario puede quedar en: la pantalla de inicio del test, en Tu ruta (card En progreso)
// o directamente en una pregunta. Este step lo lleva hasta la primera pregunta de personalidad y,
// en 5to, la responde completa (4to no tiene el test de personalidad).
When('el usuario retoma el test de personalidad donde se quedó', async function (this: CustomWorld) {
    const page = pageFixture.page;
    const bigFive = new RealizaTOVBigFive(page);
    const botonTest = page.getByRole('button', { name: '¡Comenzar el test!' });
    const botonCard = page.getByRole('button', { name: /^¡?Comenzar!?$/ });
    const limite = Date.now() + 45000;
    while (Date.now() < limite) {
        const url = page.url();
        if (url.includes('/preguntas')) break;
        if (await botonTest.first().isVisible().catch(() => false)) { await botonTest.first().click(); await page.waitForTimeout(1500); continue; }
        if (url.includes('/tu-ruta') && await botonCard.first().isVisible().catch(() => false)) { await botonCard.first().click(); await page.waitForTimeout(1500); continue; }
        await page.waitForTimeout(500);
    }
    console.log(`  → Retomando el test desde: ${new URL(page.url()).pathname}${new URL(page.url()).search}`);
    if (this.esQuinto && page.url().includes('/preguntas')) {
        await (bigFive as any).responderPersonalidad(this.capturarPregunta);
    }
});
