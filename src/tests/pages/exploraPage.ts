import {Page, Locator} from "playwright/test";
import BasePage from './basePage';

export type Captura = () => Promise<unknown>;

interface Verificacion { nombre: string; locator: Locator }

export type SabeCarrera = 'Sí' | 'Sigo dudando';
export type OpcionEmocion = 1 | 2 | 3;

const SUBTITULO_TU_RUTA = 'Elige el nivel que más te interese y sigue descubriendo nuevas posibilidades para tu futuro';
const SUBTITULO_FINAL = 'Ya exploraste todos los niveles, ahora puedes volver a ingresar cuantas veces quieras';

// Opciones del medidor de emociones y la pantalla que se muestra al elegir cada una
const MEDIDOR: Record<OpcionEmocion, { opcion: RegExp; titulo: RegExp; nombreTitulo: string; boton: RegExp }> = {
    1: { opcion: /Me emociona, ¡Quiero estudiar en la UPC!/i, titulo: /Nos emociona, ¡emocionarte!/i, nombreTitulo: 'Nos emociona, ¡emocionarte!', boton: /^¡?Excelente!?$/i },
    2: { opcion: /Me emociona, pero estoy entre otras universidades/i, titulo: /Queremos seguir emocion[aá]ndote cada vez m[aá]s/i, nombreTitulo: 'Queremos seguir emocionándote cada vez más', boton: /^Quiero saber más$/i },
    3: { opcion: /No es lo que estoy buscando, me identifico más con otras universidades/i, titulo: /Nos emociona seguir acompa[ñn][aá]ndote/i, nombreTitulo: 'Nos emociona seguir acompañándote', boton: /^Quiero saber más$/i },
};

// Flujo del card Explora: Tu ruta (Explora Nuevo) -> inicio -> chatbot -> "¿Ya sabes qué carrera?" -> CSAT -> medidor de emociones -> Tu ruta completada.
// Nunca se valida el nombre del usuario, el header "Decide" ni el footer.
export class Explora extends BasePage {
    readonly page: Page;
    private readonly ingresarButton: Locator;
    private readonly continuarButton: Locator;
    private readonly enviarButton: Locator;

    constructor(page: Page) {
        super(page);
        this.page = page;
        this.ingresarButton = page.getByRole('button', { name: 'Ingresar', exact: true });
        this.continuarButton = page.getByRole('button', { name: /^¡?Continuar!?$/ });
        this.enviarButton = page.getByRole('button', { name: 'Enviar', exact: true });
    }

    private async verificar(pantalla: string, esperados: Verificacion[], noDebenExistir: Verificacion[] = [], capturar?: Captura) {
        const registro: string[] = [];
        const fallas: string[] = [];
        for (const { nombre, locator } of esperados) {
            try {
                await locator.first().waitFor({ state: 'visible', timeout: 15000 });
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
        if (fallas.length > 0) {
            await capturar?.(); // evidencia de la pantalla que falló
            throw new Error(`La pantalla ${pantalla} no coincide con el diseño:\n - ${fallas.join('\n - ')}`);
        }
        console.log(`✔ Assert OK: ${pantalla}`);
    }

    // ¿Hay un chip con ese texto en la card izquierda (Conócete) o derecha (Explora)?
    private async chipEnLado(texto: RegExp, lado: 'izquierda' | 'derecha'): Promise<boolean> {
        const centro = (this.page.viewportSize()?.width ?? 1280) / 2;
        for (const chip of await this.page.getByText(texto).all()) {
            const b = await chip.boundingBox().catch(() => null);
            if (!b) continue;
            const centroChip = b.x + b.width / 2;
            if (lado === 'izquierda' ? centroChip < centro : centroChip > centro) return true;
        }
        return false;
    }

    // 1) Tu ruta con Explora en estado "Nuevo". Con Conócete: Completado + Descargar resultados; sin TOV: no hay card Conócete
    async validarTuRutaExploraNuevo(conConocete: boolean, capturar?: Captura) {
        const p = this.page;
        await p.waitForURL(/tu-ruta/, { timeout: 30000 });
        const esperados: Verificacion[] = [
            { nombre: 'Título "<nombre>, ¿cuál será tu siguiente paso?"', locator: p.getByText(/,\s*¿cuál será tu siguiente paso\?/i) },
            { nombre: `Subtítulo "${SUBTITULO_TU_RUTA}"`, locator: p.getByText(SUBTITULO_TU_RUTA, { exact: true }) },
            { nombre: 'Card Explora: título', locator: p.getByText(/^Explora$/i) },
            { nombre: 'Card Explora: chip "Nuevo"', locator: p.getByText(/^Nuevo$/i) },
            { nombre: 'Card Explora: texto "Conoce tu carrera, sus oportunidades y todo lo que la UPC tiene para ti"', locator: p.getByText('Conoce tu carrera, sus oportunidades y todo lo que la UPC tiene para ti') },
            { nombre: 'Card Explora: botón "Ingresar"', locator: this.ingresarButton },
        ];
        const noDebenExistir: Verificacion[] = [];
        if (conConocete) {
            esperados.push(
                { nombre: 'Card Conócete: título', locator: p.getByText(/^Conócete$/i) },
                { nombre: 'Card Conócete: chip "Completado"', locator: p.getByText(/^Completado$/i) },
                { nombre: 'Card Conócete: botón "Descargar resultados"', locator: p.getByRole('button', { name: /Descargar resultados/i }) },
            );
        } else {
            noDebenExistir.push({ nombre: 'Card Conócete', locator: p.getByText(/^Conócete$/i) });
        }
        let error: unknown;
        try { await this.verificar('Tu ruta con Explora "Nuevo"', esperados, noDebenExistir); } catch (e) { error = e; }
        if (!error && conConocete) {
            const completado = await this.chipEnLado(/^Completado$/i, 'izquierda');
            const nuevo = await this.chipEnLado(/^Nuevo$/i, 'derecha');
            console.log(`  ${completado ? '✔' : '✘'} Chip "Completado" en la card Conócete (izquierda)`);
            console.log(`  ${nuevo ? '✔' : '✘'} Chip "Nuevo" en la card Explora (derecha)`);
            if (!completado || !nuevo) error = new Error('Los chips no están en la card esperada (Completado en Conócete, Nuevo en Explora)');
        }
        await capturar?.();
        if (error) throw error;
    }

    // 2) Ingresar a Explora: pantalla de inicio y ¡Vamos!
    async ingresarYComenzar(capturar?: Captura) {
        await this.ingresarButton.first().click();
        await this.verificar('inicio de Explora', [
            { nombre: 'Título "Nivel: Explora las carreras"', locator: this.page.getByText(/Nivel:\s*Explora las carreras/i) },
            { nombre: 'Subtítulo "Conoce más sobre tu carrera de interés"', locator: this.page.getByText(/Conoce (más sobre tu carrera de interés|un vistazo de tu futuro)/i) },
            { nombre: 'Botón "Aceptar y continuar"', locator: this.page.getByRole('button', { name: /^¡?(Vamos|Aceptar y continuar)!?$/i }) },
        ], [], capturar);
        await capturar?.();
        await this.page.getByRole('button', { name: /^¡?(Vamos|Aceptar y continuar)!?$/i }).first().click();
    }

    // 3) Chatbot: se valida el título y se termina la conversación
    async terminarConversacion(capturar?: Captura) {
        await this.verificar('chatbot "Asistente vocacional UPC"', [
            { nombre: 'Título "Asistente vocacional UPC"', locator: this.page.getByText('Asistente vocacional UPC', { exact: true }) },
            { nombre: 'Botón "Terminar conversación"', locator: this.page.getByRole('button', { name: /Terminar conversación/i }) },
        ], [], capturar);
        await capturar?.();
        await this.page.getByRole('button', { name: /Terminar conversación/i }).first().click();
    }

    private async marcarOpcion(texto: string) {
        const radio = this.page.getByRole('radio', { name: texto, exact: true });
        try {
            await radio.first().check({ timeout: 3000, force: true });
            if (await radio.first().isChecked()) return;
        } catch { /* radio personalizado: se hace clic en el texto */ }
        await this.page.getByText(texto, { exact: true }).filter({ visible: true }).first().click();
    }

    private async elegirCarrera(carrera: string) {
        const entrada = this.page.getByRole('combobox').first();
        const campo = (await entrada.isVisible().catch(() => false)) ? entrada : this.page.locator('input:not([type=hidden])').filter({ visible: true }).first();
        await campo.click();
        await campo.fill('');
        await campo.pressSequentially(carrera, { delay: 60 });
        const opcion = this.page.getByRole('option', { name: carrera, exact: true });
        if (await opcion.first().isVisible().catch(() => false)) { await opcion.first().click(); return; }
        const texto = this.page.getByText(carrera, { exact: true }).filter({ visible: true });
        if (await texto.count() > 0) { await texto.last().click(); return; }
        await campo.press('ArrowDown');
        await campo.press('Enter');
    }

    // 4) "¿Ya sabes qué carrera quieres estudiar?": Sí (elige carrera + Ganaste seguridad) o Sigo dudando (aventura continúa)
    async responderYaSabesCarrera(sabe: SabeCarrera, carrera: string, capturar?: Captura) {
        await this.verificar('modal "¿Ya sabes qué carrera quieres estudiar?"', [
            { nombre: 'Título "¿Ya sabes qué carrera quieres estudiar?"', locator: this.page.getByText(/¿Ya sabes qué carrera quieres estudiar\?/i) },
            { nombre: 'Opción "Sí"', locator: this.page.getByText('Sí', { exact: true }) },
            { nombre: 'Opción "Sigo dudando"', locator: this.page.getByText('Sigo dudando', { exact: true }) },
            { nombre: 'Botón "¡Continuar!"', locator: this.continuarButton },
        ], [], capturar);
        await this.marcarOpcion(sabe);
        await capturar?.(); // captura con la opción ya marcada
        await this.continuarButton.first().click();

        if (sabe === 'Sí') {
            await this.verificar('modal "¿Qué carrera elegiste?"', [
                { nombre: 'Título "¿Qué carrera elegiste?"', locator: this.page.getByText(/¿Qué carrera elegiste\?/i) },
            ], [], capturar);
            await this.elegirCarrera(carrera);
            await capturar?.(); // captura con la carrera ya elegida
            await this.enviarButton.first().click();
            await this.verificar('Ganaste seguridad', [
                { nombre: 'Título "¡Ganaste seguridad!"', locator: this.page.getByText(/¡Ganaste seguridad!/i) },
                { nombre: 'Botón "¡Continuar!"', locator: this.continuarButton },
            ], [], capturar);
            await capturar?.();
            await this.continuarButton.first().click();
        } else {
            await this.verificar('aventura continúa', [
                { nombre: 'Título "¡Queremos que tu aventura continúe!"', locator: this.page.getByText(/¡Queremos que tu aventura continúe!/i) },
                { nombre: 'Botón "¡Entendido!"', locator: this.page.getByRole('button', { name: /^¡?Entendido!?$/ }) },
            ], [], capturar);
            await capturar?.();
            await this.page.getByRole('button', { name: /^¡?Entendido!?$/ }).first().click();
        }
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

    // 5) CSAT de Explora
    async calificarExperiencia(estrellas: number, capturar?: Captura) {
        await this.verificar('encuesta de satisfacción (CSAT) de Explora', [
            { nombre: 'Título "¿Cuánto te sirvió esta experiencia?"', locator: this.page.getByText(/¿Cuánto te sirvió esta experiencia\?/i) },
            { nombre: 'Texto "Tu opinión es valiosa para nosotros."', locator: this.page.getByText(/Tu opinión es valiosa para nosotros/i) },
            { nombre: 'Botón "Enviar"', locator: this.enviarButton },
        ], [], capturar);
        await (await this.estrella(estrellas)).click();
        await capturar?.(); // captura con las estrellas marcadas
        await this.enviarButton.first().click();
    }

    // ¿El texto aparece en lo que se ve en la página? Compara sin tildes, sin mayúsculas y con espacios colapsados
    private async textoEnPagina(texto: string, timeoutMs = 15000): Promise<boolean> {
        const normalizar = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
        const buscado = normalizar(texto);
        const sinEspacios = buscado.replace(/ /g, '');
        const limite = Date.now() + timeoutMs;
        while (Date.now() < limite) {
            const cuerpo = normalizar(await this.page.locator('body').innerText().catch(() => ''));
            if (cuerpo.includes(buscado) || cuerpo.replace(/ /g, '').includes(sinEspacios)) return true;
            await this.page.waitForTimeout(500);
        }
        return false;
    }

    // 6) Medidor de emociones: opción 1, 2 o 3 y la pantalla de cierre correspondiente
    async responderMedidor(opcion: OpcionEmocion, capturar?: Captura) {
        const m = MEDIDOR[opcion];
        await this.verificar('medidor de emociones', [
            { nombre: 'Título "Después de conocer la UPC, ¿la ves como parte de tu futuro?"', locator: this.page.getByText(/Después de conocer la UPC, ¿la ves como parte de tu futuro\?/i) },
            { nombre: 'Subtítulo "Marca la opción con la cual te identificas"', locator: this.page.getByText(/Marca la opción con la cual te identificas/i) },
            { nombre: 'Opción 1 "Me emociona, ¡Quiero estudiar en la UPC!"', locator: this.page.getByText(MEDIDOR[1].opcion) },
            { nombre: 'Opción 2 "Me emociona, pero estoy entre otras universidades"', locator: this.page.getByText(MEDIDOR[2].opcion) },
            { nombre: 'Opción 3 "No es lo que estoy buscando, me identifico más con otras universidades"', locator: this.page.getByText(MEDIDOR[3].opcion) },
        ], [], capturar);
        await this.page.getByText(m.opcion).filter({ visible: true }).first().click();
        await capturar?.(); // captura con la opción ya marcada
        await (globalThis as any).__backofficeCheckpoint?.('Medidor: pantalla de la pregunta (opción marcada)', 'MEDIDOR_*', 'IN_PROGRESS');
        await this.page.getByRole('button', { name: /^¡?Continuar!?$/ }).first().click();
        // El título se busca en el texto renderizado de la página (sin tildes ni mayúsculas ni saltos de línea),
        // porque puede venir partido en varios elementos y getByText no lo une
        const tituloOk = await this.textoEnPagina(m.nombreTitulo);
        console.log(`\nAsserts de cierre del medidor (opción ${opcion}):\n  ${tituloOk ? '✔' : '✘'} Título "${m.nombreTitulo}"`);
        if (!tituloOk) {
            await capturar?.();
            throw new Error(`La pantalla cierre del medidor (opción ${opcion}) no coincide con el diseño:\n - No se muestra: Título "${m.nombreTitulo}"`);
        }
        await this.verificar(`cierre del medidor (opción ${opcion}) - botón`, [
            { nombre: 'Botón de cierre', locator: this.page.getByRole('button', { name: m.boton }) },
        ], [], capturar);
        await capturar?.();
        await (globalThis as any).__backofficeCheckpoint?.(`Medidor: pantalla de cierre "${m.nombreTitulo}"`, 'MEDIDOR_*', 'IN_PROGRESS');
        await this.page.getByRole('button', { name: m.boton }).first().click();
    }

    // 7) Tu ruta completada: ambos cards (o solo Explora, sin TOV) en "Completado"
    async validarTuRutaCompletada(conConocete: boolean, capturar?: Captura) {
        const p = this.page;
        await p.waitForURL(/tu-ruta/, { timeout: 30000 });
        const esperados: Verificacion[] = [
            { nombre: 'Título "<nombre>, felicidades ¡completaste tu ruta!"', locator: p.getByText(/felicidades\s*¡completaste tu ruta!/i) },
            { nombre: `Subtítulo "${SUBTITULO_FINAL}"`, locator: p.getByText(SUBTITULO_FINAL, { exact: true }) },
            { nombre: 'Card Explora: título', locator: p.getByText(/^Explora$/i) },
            { nombre: 'Card Explora: chip "Completado"', locator: p.getByText(/^Completado$/i) },
        ];
        const noDebenExistir: Verificacion[] = [{ nombre: 'chip "Nuevo"', locator: p.getByText(/^Nuevo$/i) }];
        if (conConocete) esperados.push({ nombre: 'Card Conócete: título', locator: p.getByText(/^Conócete$/i) });
        else noDebenExistir.push({ nombre: 'Card Conócete', locator: p.getByText(/^Conócete$/i) });
        let error: unknown;
        try { await this.verificar('Tu ruta completada (Explora)', esperados, noDebenExistir); } catch (e) { error = e; }
        if (!error) {
            const esperadosChips = conConocete ? 2 : 1;
            const cantidad = await p.getByText(/^Completado$/i).count();
            console.log(`  ${cantidad >= esperadosChips ? '✔' : '✘'} Chips "Completado": ${cantidad} (esperados ${esperadosChips})`);
            if (cantidad < esperadosChips) error = new Error(`Se esperaban ${esperadosChips} chips "Completado" y hay ${cantidad}`);
            else if (conConocete) {
                const izq = await this.chipEnLado(/^Completado$/i, 'izquierda');
                const der = await this.chipEnLado(/^Completado$/i, 'derecha');
                console.log(`  ${izq ? '✔' : '✘'} Conócete (izquierda) en Completado`);
                console.log(`  ${der ? '✔' : '✘'} Explora (derecha) en Completado`);
                if (!izq || !der) error = new Error('Conócete y Explora deben mostrarse como Completado');
            }
        }
        await capturar?.();
        if (error) throw error;
    }
}
