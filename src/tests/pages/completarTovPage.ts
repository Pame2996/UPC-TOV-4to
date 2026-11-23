import {Page, Locator} from "playwright/test";
import BasePage from './basePage';

// Callback opcional para tomar la evidencia con el valor ya elegido/ingresado, antes de continuar
export type Captura = () => Promise<unknown>;

interface Verificacion { nombre: string; locator: Locator }

const SUBTITULO_TU_RUTA = 'Elige el nivel que más te interese y sigue descubriendo nuevas posibilidades para tu futuro';

// Pasos finales del TOV: asesoría, descarga de resultados, CSAT y Tu ruta con Conócete "Completado".
// Nunca se valida el nombre del usuario, el header "Decide" ni el footer.
export class CompletarTov extends BasePage {
    readonly page: Page;
    private readonly quieroSaberMasButton: Locator;
    private readonly asesoriaTitulo: Locator;
    private readonly asesoriaSi: Locator;
    private readonly continuarModalButton: Locator;
    private readonly descargarResultadosButton: Locator;
    private readonly aceptarContinuarButton: Locator;
    private readonly yaEnviamosTitulo: Locator;
    private readonly continuarSimpleButton: Locator;
    private readonly ganasteTitulo: Locator;
    private readonly cstaTitulo: Locator;
    private readonly enviarButton: Locator;

    constructor(page: Page) {
        super(page);
        this.page = page;
        this.quieroSaberMasButton = page.getByRole('button', { name: 'Quiero saber más', exact: true });
        this.asesoriaTitulo = page.getByText(/te gustar[ií]a recibir una asesor[ií]a vocacional gratuita/i);
        this.asesoriaSi = page.locator('label').filter({ hasText: '¡Sí! Quiero recibir asesoría' }).first();
        this.continuarModalButton = page.getByRole('button', { name: '¡Continuar!', exact: true });
        this.descargarResultadosButton = page.getByRole('button', { name: /Descargar resultados/i });
        this.aceptarContinuarButton = page.getByRole('button', { name: /Aceptar y continuar/i });
        this.yaEnviamosTitulo = page.getByText(/¡Ya enviamos tus resultados!/i);
        this.continuarSimpleButton = page.getByRole('button', { name: 'Continuar', exact: true });
        this.ganasteTitulo = page.getByText(/¡Ganaste claridad!/i);
        this.cstaTitulo = page.getByText(/¿Cuánto te sirvió esta experiencia\?/i);
        this.enviarButton = page.getByRole('button', { name: 'Enviar', exact: true });
    }

    // Lista cada assert en la terminal (✔/✘) y falla una sola vez con todo lo que faltó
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
            if (await locator.count() === 0) {
                registro.push(`  ✔ NO se muestra ${nombre}`);
            } else {
                fallas.push(`Se muestra y no debería: ${nombre}`);
                registro.push(`  ✘ NO se muestra ${nombre}`);
            }
        }
        console.log(`\nAsserts de ${pantalla}:\n${registro.join('\n')}`);
        if (fallas.length > 0) {
            throw new Error(`La pantalla ${pantalla} no coincide con el diseño:\n - ${fallas.join('\n - ')}`);
        }
        console.log(`✔ Assert OK: ${pantalla}`);
    }

    // Marca un checkbox personalizado a partir de su texto (no es un <label>): primero por rol checkbox
    // y, si no existe, con clic en el recuadro que está a la izquierda del texto (sin activar el enlace del texto)
    private async marcar(textoRegex: RegExp) {
        const checkbox = this.page.getByRole('checkbox', { name: textoRegex });
        if (await checkbox.count() > 0) {
            await checkbox.first().check({ force: true });
            return;
        }
        const texto = this.page.getByText(textoRegex).first();
        await texto.waitFor({ state: 'visible', timeout: 8000 });
        const box = await texto.boundingBox();
        if (!box) throw new Error(`No se pudo ubicar el checkbox: ${textoRegex}`);
        await this.page.mouse.click(box.x - 16, box.y + Math.min(box.height / 2, 12));
    }

    // ---- Menú hamburguesa ----
    private async botonMenu(): Promise<Locator | null> {
        const candidatos = await this.page.locator('button, a, [role="button"], img, svg').all();
        let mejor: { loc: Locator; x: number } | null = null;
        for (const c of candidatos) {
            if (!(await c.isVisible().catch(() => false))) continue;
            const b = await c.boundingBox();
            if (!b || b.y > 110 || b.width < 15 || b.width > 70 || b.height < 15 || b.height > 70) continue;
            if (!mejor || b.x > mejor.x) mejor = { loc: c, x: b.x };
        }
        return mejor ? mejor.loc : null;
    }

    // conResultados=false: antes de "¡Ganaste claridad!" solo sale Cerrar sesión.
    // conResultados=true: desde "¡Ganaste claridad!" se muestran Resultados test y Cerrar sesión.
    async validarMenu(pantalla: string, conResultados: boolean, capturar?: Captura) {
        const boton = await this.botonMenu();
        if (!boton) throw new Error(`No se encontró el menú hamburguesa en ${pantalla}`);
        await boton.click();
        const cerrarSesion = this.page.getByText(/^Cerrar sesión$/i);
        const resultadosTest = this.page.getByText(/^Resultados test$/i);
        await this.verificar(`menú hamburguesa (${pantalla})`,
            [{ nombre: 'Opción "Cerrar sesión"', locator: cerrarSesion }, ...(conResultados ? [{ nombre: 'Opción "Resultados test"', locator: resultadosTest }] : [])],
            conResultados ? [] : [{ nombre: 'Opción "Resultados test"', locator: resultadosTest }]);
        await capturar?.(); // evidencia con el menú desplegado
        // Cierra el menú (X) sin pulsar ninguna opción
        await this.page.keyboard.press('Escape');
        if (await cerrarSesion.first().isVisible().catch(() => false)) {
            const cerrar = await this.botonMenu();
            if (cerrar) await cerrar.click();
        }
        await cerrarSesion.first().waitFor({ state: 'hidden', timeout: 5000 }).catch(() => {});
    }

    // ---- Flujo ----
    async clickQuieroSaberMas() {
        await this.waitForElementVisible(this.quieroSaberMasButton);
        // A veces la reacción de la última carrera no queda registrada y el sitio avisa
        // "Para poder continuar es necesario que evalúes cuánto te emociona la carrera": se cierra el aviso,
        // se evalúa esa carrera y se vuelve a intentar
        for (let intento = 1; intento <= 3; intento++) {
            await this.clickElement(this.quieroSaberMasButton);
            const aviso = this.page.getByText(/es necesario que evalúes cuánto te emociona la carrera/i);
            const apareceAviso = await aviso.first().waitFor({ state: 'visible', timeout: 3000 }).then(() => true).catch(() => false);
            if (!apareceAviso) return;
            console.log(`  ⚠ El sitio pidió evaluar la carrera antes de continuar (intento ${intento}): se evalúa y se reintenta`);
            await this.page.getByRole('button', { name: 'Entendido', exact: true }).first().click();
            await this.page.waitForTimeout(500);
            // El carrusel tiene una tarjeta por carrera: se evalúa la que está dentro del viewport (la que se ve)
            const ancho = this.page.viewportSize()?.width ?? 1280;
            let evaluada = false;
            for (const img of await this.page.locator('img[alt="dislike"]').all()) {
                const b = await img.boundingBox().catch(() => null);
                if (b && b.width > 0 && b.x >= 0 && b.x + b.width <= ancho) {
                    await img.click({ force: true });
                    evaluada = true;
                    break;
                }
            }
            if (!evaluada) throw new Error('No se encontró el botón de evaluación (dislike) de la carrera visible');
            await this.page.waitForTimeout(1000);
        }
    }

    // 4to y 5to: modal de asesoría (Sí + términos). Egresado: no sale, pasa directo a descargar resultados.
    async responderAsesoria(grado: string | undefined, capturar?: Captura) {
        if (grado === 'egresado') {
            await this.verificar('asesoría (egresado)', [],
                [{ nombre: 'modal "¿Te gustaría recibir una asesoría vocacional gratuita?"', locator: this.asesoriaTitulo }]);
            return;
        }
        await this.verificar('modal de asesoría vocacional', [
            { nombre: 'Título "¿Te gustaría recibir una asesoría vocacional gratuita?"', locator: this.asesoriaTitulo },
            { nombre: 'Opción "¡Sí! Quiero recibir asesoría"', locator: this.asesoriaSi },
            { nombre: 'Opción "No, gracias"', locator: this.page.locator('label').filter({ hasText: 'No, gracias' }) },
            { nombre: 'Botón "¡Continuar!"', locator: this.continuarModalButton },
        ]);
        await this.clickElement(this.asesoriaSi);
        await this.marcar(/Acepto los/i);
        await capturar?.();
        await this.clickElement(this.continuarModalButton);
    }

    async descargarResultados(telefono: string, capturar?: Captura, capturarMenu?: Captura) {
        await this.verificar('descarga de resultados', [
            { nombre: 'Título "¡Descarga y comparte tus resultados!"', locator: this.page.getByText(/¡Descarga y comparte tus resultados!/i) },
            { nombre: 'Botón "Descargar resultados"', locator: this.descargarResultadosButton },
        ]);
        await this.validarMenu('descarga de resultados', false, capturarMenu);
        await this.clickElement(this.descargarResultadosButton.first());
        await this.verificar('modal "Recibe tus resultados por WhatsApp"', [
            { nombre: 'Título "Recibe tus resultados por WhatsApp"', locator: this.page.getByText(/Recibe tus resultados por WhatsApp/i) },
            { nombre: 'Campo "Tu cel*"', locator: this.page.getByText(/^Tu cel\*?$/i) },
            { nombre: 'Botón "Aceptar y continuar"', locator: this.aceptarContinuarButton },
        ]);
        const campo = this.page.getByLabel(/Tu cel/i).or(this.page.getByRole('textbox')).first();
        await this.fillFormField(campo, telefono);
        // Solo la autorización obligatoria; la opcional (finalidades adicionales) queda sin marcar
        await this.marcar(/Autorizo el tratamiento de mis datos personales para finalidades/i);
        await capturar?.();
        await this.clickElement(this.aceptarContinuarButton);
        await this.verificar('modal de resultados enviados', [
            { nombre: 'Título "¡Ya enviamos tus resultados!"', locator: this.yaEnviamosTitulo },
            { nombre: 'Botón "Continuar"', locator: this.continuarSimpleButton },
        ]);
        await this.clickElement(this.continuarSimpleButton);
    }

    async continuarGanasteClaridad(capturarMenu?: Captura) {
        await this.verificar('¡Ganaste claridad!', [
            { nombre: 'Título "¡Ganaste claridad!"', locator: this.ganasteTitulo },
            { nombre: 'Texto "Descubrir las carreras que van contigo..."', locator: this.page.getByText(/Descubrir las carreras que van contigo es el comienzo del camino/i) },
            { nombre: 'Botón "¡Continuar!"', locator: this.continuarModalButton },
        ]);
        await this.validarMenu('¡Ganaste claridad!', true, capturarMenu);
        await this.clickElement(this.continuarModalButton);
    }

    // Estrellas del CSAT: se ubican por posición (5 elementos pequeños en una fila bajo "Tu opinión es valiosa...")
    private async estrella(numero: number): Promise<Locator> {
        const texto = this.page.getByText(/Tu opinión es valiosa para nosotros/i).first();
        const t = await texto.boundingBox();
        if (!t) throw new Error('No se muestra el texto "Tu opinión es valiosa para nosotros."');
        const candidatos = await this.page.locator('img, svg, button, label, [role="radio"], input, span, div').all();
        const encontrados: { loc: Locator; x: number; y: number }[] = [];
        for (const c of candidatos) {
            if (!(await c.isVisible().catch(() => false))) continue;
            const b = await c.boundingBox();
            if (!b) continue;
            const cuadrado = b.width >= 20 && b.width <= 70 && b.height >= 20 && b.height <= 70 && Math.abs(b.width - b.height) <= 8;
            const debajo = b.y >= t.y + t.height - 5 && b.y <= t.y + t.height + 200;
            if (!cuadrado || !debajo) continue;
            if (encontrados.some(e => Math.abs(e.x - b.x) < 6 && Math.abs(e.y - b.y) < 6)) continue;
            encontrados.push({ loc: c, x: b.x, y: b.y });
        }
        // Se queda con la fila que más elementos tiene (las 5 estrellas)
        const filas = new Map<number, typeof encontrados>();
        for (const e of encontrados) {
            const clave = Math.round(e.y / 12);
            filas.set(clave, [...(filas.get(clave) ?? []), e]);
        }
        const fila = [...filas.values()].sort((a, b) => b.length - a.length)[0] ?? [];
        fila.sort((a, b) => a.x - b.x);
        if (fila.length < 5) throw new Error(`No se encontraron las 5 estrellas del CSAT (se encontraron ${fila.length})`);
        return fila[numero - 1].loc;
    }

    async calificarExperiencia(estrellas: number, capturar?: Captura) {
        await this.verificar('encuesta de satisfacción (CSAT)', [
            { nombre: 'Título "¿Cuánto te sirvió esta experiencia?"', locator: this.cstaTitulo },
            { nombre: 'Texto "Tu opinión es valiosa para nosotros."', locator: this.page.getByText(/Tu opinión es valiosa para nosotros/i) },
            { nombre: 'Botón "Enviar"', locator: this.enviarButton },
        ]);
        await this.clickElement(await this.estrella(estrellas));
        await capturar?.();
        await this.clickElement(this.enviarButton);
    }

    // Banner UPC Tour (imagen): a la derecha de la card Inscríbete (5to/egresado) o centrado bajo las cards (4to)
    private async hayBanner(conInscribete: boolean): Promise<boolean> {
        const candidatos = await this.page.locator('img, picture, video, canvas, svg, a, div').all();
        const viewport = this.page.viewportSize();
        if (conInscribete) {
            const cajaTexto = await this.page.getByText('¡Da el siguiente paso hacia tu vida universitaria!').first().boundingBox();
            if (!cajaTexto) return false;
            for (const c of candidatos) {
                if (!(await c.isVisible().catch(() => false))) continue;
                const b = await c.boundingBox();
                if (!b) continue;
                const grande = b.width >= 250 && b.height >= 80 && b.width <= 900 && b.height <= 400;
                const aLaDerecha = b.x >= cajaTexto.x + cajaTexto.width - 5;
                const mismaAltura = b.y <= cajaTexto.y + cajaTexto.height && b.y + b.height >= cajaTexto.y;
                if (grande && aLaDerecha && mismaAltura) return true;
            }
            return false;
        }
        const ingresar = await this.page.getByRole('button', { name: 'Ingresar', exact: true }).first().boundingBox();
        if (!ingresar) return false;
        const centroPantalla = (viewport?.width ?? 1280) / 2;
        for (const c of candidatos) {
            if (!(await c.isVisible().catch(() => false))) continue;
            const b = await c.boundingBox();
            if (!b) continue;
            const grande = b.width >= 300 && b.height >= 80 && b.width <= 900 && b.height <= 300;
            const debajo = b.y >= ingresar.y + ingresar.height;
            const centrado = Math.abs(b.x + b.width / 2 - centroPantalla) < 150;
            if (grande && debajo && centrado) return true;
        }
        return false;
    }

    // Tu ruta con Conócete "Completado" (primera imagen del diseño para 5to/egresado, segunda para 4to)
    async validarTuRutaCompletada(grado: string | undefined, capturar?: Captura) {
        const conInscribete = grado !== '4to';
        await this.page.waitForURL(/tu-ruta/, { timeout: 15000 });
        const p = this.page;
        const inscribeteTitulo = p.getByText(/Inscr[ií]bete/i).filter({ visible: true });
        const textoInscribete = p.getByText('¡Da el siguiente paso hacia tu vida universitaria!');
        const enlaceInscribete = p.getByText('Conversar con asesor');
        const esperados: Verificacion[] = [
            { nombre: 'Título "<nombre>, ¿cuál será tu siguiente paso?"', locator: p.getByText(/,\s*¿cuál será tu siguiente paso\?/i) },
            { nombre: `Subtítulo "${SUBTITULO_TU_RUTA}"`, locator: p.getByText(SUBTITULO_TU_RUTA, { exact: true }) },
            { nombre: 'Card Conócete: estado "Completado"', locator: p.getByText(/^Completado$/i) },
            { nombre: 'Card Conócete: título', locator: p.getByText(/^Conócete$/i) },
            { nombre: 'Card Conócete: texto "Lleva los resultados de tu Test de Orientación Vocacional siempre contigo"', locator: p.getByText('Lleva los resultados de tu Test de Orientación Vocacional siempre contigo') },
            { nombre: 'Card Conócete: botón "Descargar resultados"', locator: this.descargarResultadosButton },
            { nombre: 'Card Explora: título', locator: p.getByText(/^Explora$/i) },
            { nombre: 'Card Explora: texto "Conoce tu carrera, sus oportunidades..."', locator: p.getByText('Conoce tu carrera, sus oportunidades y todo lo que la UPC tiene para ti') },
            { nombre: 'Card Explora: botón "Ingresar"', locator: p.getByRole('button', { name: 'Ingresar', exact: true }) },
        ];
        const noDebenExistir: Verificacion[] = [];
        if (conInscribete) {
            esperados.push(
                { nombre: 'Card Inscríbete: título', locator: inscribeteTitulo },
                { nombre: 'Card Inscríbete: texto "¡Da el siguiente paso hacia tu vida universitaria!"', locator: textoInscribete },
                { nombre: 'Card Inscríbete: enlace "Conversar con asesor"', locator: enlaceInscribete },
            );
        } else {
            noDebenExistir.push(
                { nombre: 'Card Inscríbete: título (4to)', locator: inscribeteTitulo },
                { nombre: 'Card Inscríbete: texto (4to)', locator: textoInscribete },
                { nombre: 'Card Inscríbete: enlace "Conversar con asesor" (4to)', locator: enlaceInscribete },
            );
        }
        let errorAsserts: unknown;
        try {
            await this.verificar(`Tu ruta con Conócete Completado (${grado ?? 'sin grado'})`, esperados, noDebenExistir);
        } catch (e) {
            errorAsserts = e;
        }
        const banner = await this.hayBanner(conInscribete);
        console.log(banner ? '  ✔ Banner UPC Tour visible' : '  ✘ Banner UPC Tour visible');
        await capturar?.(); // evidencia de Tu ruta con Conócete Completado
        if (errorAsserts) throw errorAsserts;
        if (!banner) throw new Error('No se muestra: Banner UPC Tour en Tu ruta (Completado)');
    }
}
