import {Page, Locator} from "playwright/test";
import BasePage from './basePage';

export type Captura = () => Promise<unknown>;

interface Verificacion { nombre: string; locator: Locator }

// Estado "En progreso" del card Conócete en Tu ruta: se llega a él saliendo del TOV / de Conócete con "Inicio".
// Cubre TC03 (clic en el botón del card En progreso), TC05 (estado En progreso), TC10 y TC13 (volver a donde se quedó).
// Nunca se valida el nombre del usuario, el header "Decide" ni el footer.
export class EnProgreso extends BasePage {
    readonly page: Page;
    private readonly comenzarCardButton: Locator;
    private readonly inscribeteTitulo: Locator;

    constructor(page: Page) {
        super(page);
        this.page = page;
        // En el estado En progreso el botón del card dice "Comenzar" (igual que en Por iniciar)
        this.comenzarCardButton = page.getByRole('button', { name: /^¡?Comenzar!?$/ });
        this.inscribeteTitulo = page.getByText(/Inscr[ií]bete/i).filter({ visible: true });
    }

    private async verificar(pantalla: string, esperados: Verificacion[], noDebenExistir: Verificacion[] = []) {
        const registro: string[] = [];
        const fallas: string[] = [];
        for (const { nombre, locator } of esperados) {
            try {
                await locator.first().waitFor({ state: 'visible', timeout: 8000 });
                registro.push(`  ✔ ${nombre}`);
            } catch {
                fallas.push(`No se muestra: ${nombre}`);
                registro.push(`  ✘ ${nombre}`);
            }
        }
        for (const { nombre, locator } of noDebenExistir) {
            if (await locator.count() === 0) registro.push(`  ✔ NO se muestra ${nombre}`);
            else { fallas.push(`Se muestra y no debería: ${nombre}`); registro.push(`  ✘ NO se muestra ${nombre}`); }
        }
        console.log(`\nAsserts de ${pantalla}:\n${registro.join('\n')}`);
        if (fallas.length > 0) throw new Error(`La pantalla ${pantalla} no coincide con el diseño:\n - ${fallas.join('\n - ')}`);
        console.log(`✔ Assert OK: ${pantalla}`);
    }

    // El botón "Inicio" es una pestaña con ícono de casa; no siempre expone el texto como texto simple,
    // por eso se prueba por rol, por texto y, como último recurso, por su posición (arriba a la izquierda)
    private async clickInicio() {
        // La barra de navegación tarda en pintarse justo después de cambiar de pantalla (p. ej. al llegar al Home del TOV):
        // se espera a que aparezca (item "Explora") y se reintenta unos segundos antes de rendirse
        await this.page.getByText(/^Explora$/i).filter({ visible: true }).first().waitFor({ state: 'visible', timeout: 20000 }).catch(() => {});
        const limite = Date.now() + 15000;
        let ultimoError: unknown;
        while (Date.now() < limite) {
            try {
                if (await this.intentarClickInicio()) return;
            } catch (e) { ultimoError = e; }
            await this.page.waitForTimeout(1000);
        }
        const html = await this.page.content();
        const i = html.search(/inicio/i);
        console.log('HTML cerca de "Inicio" (para ajustar el locator):\n' + (i >= 0 ? html.slice(Math.max(0, i - 800), i + 800) : '(no aparece el texto "inicio" en el HTML)'));
        throw new Error('No se encontró el botón "Inicio" en la barra de navegación' + (ultimoError ? `: ${String(ultimoError)}` : ''));
    }

    // ¿La pantalla actual muestra la barra de navegación (Inicio / Conócete / Explora)?
    async hayBarraNavegacion(): Promise<boolean> {
        // La barra real está justo debajo del header (y entre 85 y 200) y el item "Explora" tiene tamaño visible;
        // un "Explora" oculto en el menú no cuenta
        const limite = Date.now() + 6000;
        while (Date.now() < limite) {
            const items = await this.page.getByText(/^Explora$/i).all();
            for (const it of items) {
                const box = await it.boundingBox().catch(() => null);
                if (box && box.width > 20 && box.height > 8 && box.y > 85 && box.y < 200) return true;
            }
            await this.page.waitForTimeout(500);
        }
        return false;
    }

    private async intentarClickInicio(): Promise<boolean> {
        const opciones: Locator[] = [
            this.page.getByRole('link', { name: /inicio/i }),
            this.page.getByRole('button', { name: /inicio/i }),
            this.page.getByText(/inicio/i).filter({ visible: true }),
            this.page.locator('[aria-label*="inicio" i], [title*="inicio" i], img[alt*="inicio" i]'),
        ];
        for (const o of opciones) {
            const visible = await o.first().isVisible().catch(() => false);
            if (visible) { await o.first().click(); return true; }
        }
        // Por posición: elemento de la barra de navegación (x < 130, y entre 85 y 190)
        const candidatos = await this.page.locator('a, button, [role="button"], li, div, span').all();
        for (const c of candidatos) {
            if (!(await c.isVisible().catch(() => false))) continue;
            const b = await c.boundingBox();
            if (!b) continue;
            if (b.x < 130 && b.y >= 85 && b.y <= 190 && b.width >= 40 && b.width <= 100 && b.height >= 40 && b.height <= 110) {
                console.log('  (Inicio ubicado por posición)');
                await c.click();
                return true;
            }
        }
        return false;
    }

    // Da clic en "Inicio" y espera Tu ruta. Devuelve la URL de la que se salió (para validar el regreso)
    async irAInicio(): Promise<string> {
        // Tras la asesoría la SPA tarda en pasar de /carreras a /descargar-resultados: esperar ese cambio
        if (this.page.url().includes('/carreras')) {
            await this.page.waitForURL(u => !u.toString().includes('/carreras'), { timeout: 20000 }).catch(() => {});
        }
        // Espera a que la URL se estabilice (la SPA puede seguir navegando tras el paso anterior)
        let urlPrevia = this.page.url();
        let estables = 0;
        for (let i = 0; i < 30 && estables < 4; i++) {
            await this.page.waitForTimeout(500);
            const actual = this.page.url();
            if (actual === urlPrevia) estables++; else { urlPrevia = actual; estables = 0; }
        }
        await this.clickInicio();
        await this.page.waitForURL(/tu-ruta/, { timeout: 15000 });
        return urlPrevia;
    }

    // Tu ruta con el card Conócete En progreso (indicador al 50%: se valida en la captura, no por DOM).
    // El título y subtítulo de Tu ruta no cambian respecto al estado Por iniciar.
    async validarTuRutaEnProgreso(grado: string | undefined, capturar?: Captura) {
        const p = this.page;
        const conInscribete = grado !== '4to';
        const esperados: Verificacion[] = [
            { nombre: 'Título "<nombre>, tu ruta está lista"', locator: p.getByText(/,\s*tu ruta está lista/i) },
            { nombre: 'Subtítulo "Empieza por conocerte y descubrir quién quieres ser"', locator: p.getByText('Empieza por conocerte y descubrir quién quieres ser', { exact: true }) },
            { nombre: 'Card Conócete: estado "En progreso"', locator: p.getByText(/^En progreso$/i) },
            { nombre: 'Card Conócete: título', locator: p.getByText(/^Conócete$/i) },
            { nombre: 'Card Conócete: texto "Continúa con el test vocacional y conoce tus carreras compatibles."', locator: p.getByText('Continúa con el test vocacional y conoce tus carreras compatibles.') },
            { nombre: 'Card Conócete: botón "Comenzar"', locator: this.comenzarCardButton },
            { nombre: 'Card Explora: título', locator: p.getByText(/^Explora$/i) },
            { nombre: 'Card Explora: botón "Ingresar"', locator: p.getByRole('button', { name: 'Ingresar', exact: true }) },
        ];
        const noDebenExistir: Verificacion[] = [];
        if (conInscribete) {
            esperados.push(
                { nombre: 'Card Inscríbete: título', locator: this.inscribeteTitulo },
                { nombre: 'Card Inscríbete: enlace "Conversar con asesor"', locator: p.getByText('Conversar con asesor') },
            );
        } else {
            noDebenExistir.push({ nombre: 'Card Inscríbete (4to)', locator: p.getByText('¡Da el siguiente paso hacia tu vida universitaria!') });
        }
        let error: unknown;
        try {
            await this.verificar(`Tu ruta con Conócete En progreso (${grado ?? 'sin grado'})`, esperados, noDebenExistir);
        } catch (e) { error = e; }
        await capturar?.(); // evidencia (aquí se revisa a ojo el indicador al 50%)
        if (error) throw error;
    }

    // Clic en el botón del card En progreso: debe volver a la pantalla donde se quedó el usuario
    async continuarDesdeCard(urlPrevia: string, capturar?: Captura) {
        await this.clickElement(this.comenzarCardButton.first());
        const sinParametros = (u: string) => new URL(u).pathname;
        try {
            await this.page.waitForURL((url) => sinParametros(url.toString()) === sinParametros(urlPrevia), { timeout: 15000 });
            console.log(`  ✔ Vuelve a la pantalla donde se quedó: ${sinParametros(urlPrevia)}`);
        } catch {
            throw new Error(`Al continuar desde el card no volvió a la pantalla donde se quedó.\n - Esperada: ${sinParametros(urlPrevia)}\n - Actual: ${sinParametros(this.page.url())}`);
        }
        await capturar?.();
    }
}
