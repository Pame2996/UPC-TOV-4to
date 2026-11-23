import {Page,Locator,expect} from "playwright/test";
import BasePage from './basePage';

function escapeRegExp(texto: string): string {
    return texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Encabezado de Tu ruta: lo que va después del nombre ("<nombre>, <titulo>") y el subtítulo de abajo.
// Cambia según el avance del usuario, por eso cada estado define el suyo (el nombre nunca se valida).
export interface EncabezadoTuRuta {
    titulo: string;
    subtitulo: string;
}

export const ENCABEZADO_TU_RUTA_INICIAL: EncabezadoTuRuta = {
    titulo: 'tu ruta está lista',
    subtitulo: 'Empieza por conocerte y descubrir quién quieres ser',
};

// Callback opcional para tomar la evidencia con la respuesta ya elegida, antes de continuar
export type Captura = () => Promise<unknown>;

export class RegistroMasTov extends BasePage{
    readonly page:Page;
    private readonly firstCareerInput: Locator;
    private readonly secondCareerInput: Locator;
    private readonly continuarButtons: Locator;
    private readonly noLoTengoDecididoButton: Locator;
    private readonly comenzarRutaButton: Locator;
    // Título del card Inscríbete (sin anclas ^$: el DOM puede traer espacios o saltos; solo elementos visibles)
    private readonly inscribeteTitulo: Locator;
    private readonly comenzarAventuraButton: Locator;
    private readonly excelenteButton: Locator;
    private readonly preguntaAbiertaInput: Locator;
    private readonly continuarPreguntaAbiertaButton: Locator;

    constructor(page:Page){
        super(page)
        this.page = page;
        this.firstCareerInput = page.locator('#firstCareer');
        this.secondCareerInput = page.locator('#secondCareer');
        this.continuarButtons = page.getByRole('button', { name: 'Continuar', exact: true });
        this.noLoTengoDecididoButton = page.getByRole('button', { name: 'No lo tengo decidido' });
        // Botón de la card "Conócete" en tu-ruta. El sitio lo cambió de "¡Comenzar!" a "Comenzar";
        // se aceptan ambos mientras los ambientes terminan de actualizarse (la card Explora dice "Ingresar").
        this.comenzarRutaButton = page.getByRole('button', { name: /^¡?Comenzar!?$/ });
        this.inscribeteTitulo = page.getByText(/Inscr[ií]bete/i).filter({ visible: true });
        this.comenzarAventuraButton = page.getByRole('button', { name: '¡Comenzar la aventura!' });
        this.excelenteButton = page.getByRole('button', { name: '¡Excelente!' });
        this.preguntaAbiertaInput = page.getByRole('textbox');
        this.continuarPreguntaAbiertaButton = page.getByRole('button', { name: /Vamos|Sigamos/i });
    }

    private tarjetaPorTitulo(titulo: string): Locator {
        return this.page.locator('article').filter({
            has: this.page.locator('p', { hasText: new RegExp(`^${escapeRegExp(titulo)}$`) })
        });
    }

    private async seleccionarTarjeta(titulo: string){
        await this.clickElement(this.tarjetaPorTitulo(titulo));
        // Deja que la selección se refleje en el DOM antes de continuar (igual que en el TOV ya automatizado)
        await this.page.waitForTimeout(500);
    }

    private async seleccionarCarrera(input: Locator, carrera: string){
        await this.clickElement(input);
        // Una coincidencia exacta oculta la lista de opciones; se escribe un prefijo para forzar que aparezca
        const prefijo = carrera.length > 4 ? carrera.slice(0, carrera.length - 2) : carrera;
        await input.pressSequentially(prefijo, { delay: 20 });
        const opcion = this.page.getByRole('listitem').filter({ hasText: carrera }).first();
        await this.waitForElementVisible(opcion);
        await this.clickElement(opcion);
    }

    async seleccionarCarreras(primera: string, segunda: string, capturar?: Captura){
        await this.seleccionarCarrera(this.firstCareerInput, primera);
        await this.seleccionarCarrera(this.secondCareerInput, segunda);
        await capturar?.();
        await this.clickContinuar();
    }

    async clickContinuar(){
        const urlAntes = this.page.url();
        await this.continuarButtons.first().click();
        try {
            await this.page.waitForURL((url) => url.toString() !== urlAntes, { timeout: 5000 });
        } catch {
            // Algunas pantallas muestran un modal de progreso ("¡Sigue así!") con un Continuar adicional
            const modalContinuar = this.continuarButtons.last();
            await this.waitForElementVisible(modalContinuar);
            await this.clickElement(modalContinuar);
        }
    }

    async seleccionarDondeEstudiar(opcion: string, capturar?: Captura){
        await this.seleccionarTarjeta(opcion);
        await capturar?.();
        await this.clickContinuar();
    }

    async seleccionarModalidad(opcion: string, capturar?: Captura){
        await this.seleccionarTarjeta(opcion);
        await capturar?.();
        await this.clickContinuar();
    }

    // A veces el sitio muestra un aviso transitorio ("Volvemos en un momento") en esta pantalla,
    // no es un bug: se confirma con el botón "Entendido" para poder continuar.
    private async manejarAvisoVolvemosEnUnMomento(){
        const aviso = this.page.getByText(/Volvemos en un momento/i);
        const apareceAviso = await aviso.isVisible().catch(() => false);
        if (!apareceAviso) return;

        const entendidoButton = this.page.getByRole('button', { name: 'Entendido', exact: true });
        await this.waitForElementVisible(entendidoButton);
        await this.clickElement(entendidoButton);
        await aviso.waitFor({ state: 'hidden', timeout: 10000 }).catch(() => {});
    }

    async omitirUniversidad(){
        await this.manejarAvisoVolvemosEnUnMomento();
        const urlAntes = this.page.url();
        await this.clickElement(this.noLoTengoDecididoButton);
        try {
            await this.page.waitForURL((url) => url.toString() !== urlAntes, { timeout: 15000 });
        } catch {
            // El aviso pudo aparecer justo al confirmar; se maneja y se reintenta una vez
            await this.manejarAvisoVolvemosEnUnMomento();
            await this.clickElement(this.noLoTengoDecididoButton);
            await this.page.waitForURL((url) => url.toString() !== urlAntes, { timeout: 15000 });
        }
    }

    // Valida la pantalla "Tu ruta" tal como la ve por primera vez un usuario que aún no inicia el TOV
    // (diseño Figma: Conócete "Empezar"/"Comenzar", Explora bloqueada, Inscríbete solo para 5to y egresado).
    // No se valida el header "Decide" ni el footer. El nombre del usuario no se valida: el sitio lo normaliza.
    // Reúne todo lo que falte y falla una sola vez con la lista completa.
    async validarTuRutaInicial(conInscribete: boolean, encabezado: EncabezadoTuRuta = ENCABEZADO_TU_RUTA_INICIAL){
        const page = this.page;
        const esperados: { nombre: string; locator: Locator }[] = [
            { nombre: `Título "<nombre>, ${encabezado.titulo}"`, locator: page.getByText(new RegExp(`,\\s*${escapeRegExp(encabezado.titulo)}`, 'i')) },
            { nombre: `Subtítulo "${encabezado.subtitulo}"`, locator: page.getByText(encabezado.subtitulo, { exact: true }) },
            { nombre: 'Card Conócete: etiqueta "Empezar"', locator: page.getByText(/^empezar$/i) },
            { nombre: 'Card Conócete: título', locator: page.getByText(/^Conócete$/i) },
            { nombre: 'Card Conócete: texto "Para iniciar, realiza el test vocacional..."', locator: page.getByText('Para iniciar, realiza el test vocacional y conoce tus carreras compatibles.') },
            { nombre: 'Card Conócete: botón "Comenzar"', locator: this.comenzarRutaButton },
            { nombre: 'Card Explora: título', locator: page.getByText(/^Explora$/i) },
            { nombre: 'Card Explora: texto "Conoce tu carrera, sus oportunidades..."', locator: page.getByText('Conoce tu carrera, sus oportunidades y todo lo que la UPC tiene para ti') },
            { nombre: 'Card Explora: botón "Ingresar"', locator: page.getByRole('button', { name: 'Ingresar', exact: true }) },
        ];
        if (conInscribete) {
            esperados.push(
                { nombre: 'Card Inscríbete: título', locator: this.inscribeteTitulo },
                { nombre: 'Card Inscríbete: texto "¡Da el siguiente paso hacia tu vida universitaria!"', locator: page.getByText('¡Da el siguiente paso hacia tu vida universitaria!') },
                { nombre: 'Card Inscríbete: enlace "Conversar con asesor"', locator: page.getByText('Conversar con asesor') },
            );
        }

        const fallas: string[] = [];
        const registro: string[] = [];
        for (const { nombre, locator } of esperados) {
            try {
                await locator.first().waitFor({ state: 'visible', timeout: 8000 });
                registro.push(`  ✔ ${nombre}`);
            } catch {
                fallas.push(`No se muestra: ${nombre}`);
                registro.push(`  ✘ ${nombre}`);
            }
        }
        if (!conInscribete) {
            // Assert: en 4to el card Inscríbete NO debe existir (solo se muestra a 5to y egresado)
            try {
                // Se buscan el título, el texto y el enlace del card: si cualquiera aparece, el card está presente
                await expect(this.inscribeteTitulo).toHaveCount(0, { timeout: 3000 });
                await expect(page.getByText('¡Da el siguiente paso hacia tu vida universitaria!')).toHaveCount(0);
                await expect(page.getByText('Conversar con asesor')).toHaveCount(0);
                registro.push('  ✔ Card Inscríbete NO se muestra (4to)');
            } catch {
                fallas.push('Se muestra el card Inscríbete y no debería (solo para 5to y egresado)');
                registro.push('  ✘ Card Inscríbete NO se muestra (4to)');
            }
        }
        // Detalle de cada assert en la terminal (también cuando alguno falla)
        console.log(`\nAsserts de Tu ruta:\n${registro.join('\n')}`);
        if (fallas.length > 0) {
            throw new Error(`La pantalla Tu ruta no coincide con el diseño:\n - ${fallas.join('\n - ')}`);
        }
    }

    // grado: "4to" | "5to" | "egresado". Si se indica, antes de comenzar se valida la pantalla Tu ruta
    // Devuelve true si en esta llamada se validó la pantalla (false si Tu ruta no estaba en pantalla)
    async confirmarTuRuta(grado?: string, capturar?: Captura): Promise<boolean> {
        // Esta pantalla solo aplica a 4to/5to; para egresado el sitio la salta
        if (!this.page.url().includes('/tu-ruta')) return false;
        await this.waitForElementVisible(this.comenzarRutaButton);
        if (grado) await this.validarTuRutaInicial(grado !== '4to');
        await capturar?.(); // evidencia de Tu ruta ya validada, antes de pulsar Comenzar
        await this.clickElement(this.comenzarRutaButton);
        // Espera a salir de /tu-ruta: si no, la URL vieja hace que un segundo confirmarTuRuta
        // (en "inicia la aventura") crea que Tu ruta sigue pendiente y espere un botón que ya no existe
        await this.page.waitForURL((url) => !url.toString().includes('/tu-ruta'), { timeout: 15000 }).catch(() => {});
        return !!grado;
    }

    async seleccionarValoras(opcion: string, capturar?: Captura): Promise<boolean> {
        // Esta pantalla solo aplica a 5to/egresado; para 4to el sitio la salta
        if (!this.page.url().includes('que-valoras-de-la-universidad')) return false;
        await this.seleccionarTarjeta(opcion);
        await capturar?.();
        await this.clickContinuar();
        return true;
    }

    async seleccionarFinanciamiento(opcion: string, capturar?: Captura): Promise<boolean> {
        // Esta pantalla solo aplica a 5to/egresado; para 4to el sitio la salta
        if (!this.page.url().includes('como-financiaras-tus-estudios')) return false;
        await this.seleccionarTarjeta(opcion);
        await capturar?.();
        await this.clickContinuar();
        return true;
    }

    // Avanza por las pantallas intermedias que el sitio muestre (valoras / financiamiento) hasta llegar a /tu-ruta.
    // El orden y la presencia de esas pantallas varía según la opción elegida, por eso se resuelve por URL.
    async llegarATuRuta(valora: string, financiamiento: string, capturar?: Captura): Promise<{valora: boolean; financiamiento: boolean}> {
        const aplico = {valora: false, financiamiento: false};
        const limite = Date.now() + 60000;
        while (Date.now() < limite && !this.page.url().includes('/tu-ruta')) {
            if (await this.seleccionarValoras(valora, capturar)) aplico.valora = true;
            else if (await this.seleccionarFinanciamiento(financiamiento, capturar)) aplico.financiamiento = true;
            else await this.page.waitForTimeout(300);
        }
        if (!this.page.url().includes('/tu-ruta')) {
            throw new Error(`No se llegó a Tu ruta; URL actual: ${this.page.url()}`);
        }
        return aplico;
    }

    // En Tu ruta (egresado sin TOV) solo debe verse la card de Explora, debajo la card de Inscríbete
    // y el banner UPC Tour; la card de Conócete (con su botón "Comenzar") no debe mostrarse.
    // Nunca se valida el nombre, el header "Decide" ni el footer.
    async validarSinCardConocete(){
        const page = this.page;
        const esperados: { nombre: string; locator: Locator }[] = [
            { nombre: 'Título "<nombre>, ¿cuál será tu siguiente paso?"', locator: page.getByText(/,\s*¿cuál será tu siguiente paso\?/i) },
            { nombre: 'Subtítulo "Elige el nivel que más te interese..."', locator: page.getByText('Elige el nivel que más te interese y sigue descubriendo nuevas posibilidades para tu futuro', { exact: true }) },
            { nombre: 'Card Explora: título', locator: page.getByText(/^Explora$/i) },
            { nombre: 'Card Explora: texto "Conoce tu carrera, sus oportunidades..."', locator: page.getByText('Conoce tu carrera, sus oportunidades y todo lo que la UPC tiene para ti') },
            { nombre: 'Card Explora: botón "Ingresar"', locator: page.getByRole('button', { name: 'Ingresar', exact: true }) },
            { nombre: 'Card Inscríbete: título', locator: this.inscribeteTitulo },
            { nombre: 'Card Inscríbete: texto "¡Da el siguiente paso hacia tu vida universitaria!"', locator: page.getByText('¡Da el siguiente paso hacia tu vida universitaria!') },
            { nombre: 'Card Inscríbete: enlace "Conversar con asesor"', locator: page.getByText('Conversar con asesor') },
        ];
        const fallas: string[] = [];
        const registro: string[] = [];
        for (const { nombre, locator } of esperados) {
            try {
                await locator.first().waitFor({ state: 'visible', timeout: 8000 });
                registro.push(`  ✔ ${nombre}`);
            } catch {
                fallas.push(`No se muestra: ${nombre}`);
                registro.push(`  ✘ ${nombre}`);
            }
        }
        // Banner UPC Tour: es una imagen (el texto va dentro de ella), se valida por posición:
        // un elemento visual grande a la derecha de la card Inscríbete y debajo de la card Explora
        const bannerOk = await this.hayBannerUpcTour();
        if (bannerOk) {
            registro.push('  ✔ Banner UPC Tour visible (imagen a la derecha de la card Inscríbete)');
        } else {
            fallas.push('No se muestra: Banner UPC Tour (imagen a la derecha de la card Inscríbete)');
            registro.push('  ✘ Banner UPC Tour visible (imagen a la derecha de la card Inscríbete)');
            const html = await this.page.content();
            const i = html.search(/Da el siguiente paso hacia tu vida universitaria/i);
            console.log('HTML cerca de Inscríbete (para ajustar el banner):\n' + html.slice(Math.max(0, i - 1500), i + 2500));
        }
        // La card de Conócete NO debe existir (egresado sin TOV)
        const noDebenExistir: { nombre: string; locator: Locator }[] = [
            { nombre: 'Card Conócete: título', locator: page.getByText(/^Conócete$/i) },
            { nombre: 'Card Conócete: etiqueta "Empezar"', locator: page.getByText(/^empezar$/i) },
            { nombre: 'Card Conócete: texto "Para iniciar, realiza el test vocacional..."', locator: page.getByText(/Para iniciar, realiza el test vocacional/i) },
            { nombre: 'Card Conócete: botón "Comenzar"', locator: this.comenzarRutaButton },
        ];
        for (const { nombre, locator } of noDebenExistir) {
            if (await locator.count() === 0) {
                registro.push(`  ✔ NO se muestra ${nombre}`);
            } else {
                fallas.push(`Se muestra y no debería (egresado sin TOV): ${nombre}`);
                registro.push(`  ✘ NO se muestra ${nombre}`);
            }
        }
        console.log(`\nAsserts de Tu ruta (egresado sin TOV):\n${registro.join('\n')}`);
        if (fallas.length > 0) {
            throw new Error(`La pantalla Tu ruta no coincide con el diseño:\n - ${fallas.join('\n - ')}`);
        }
        console.log('✔ Assert OK: pantalla Tu ruta (egresado sin TOV) validada contra el diseño');
    }

    private async hayBannerUpcTour(): Promise<boolean> {
        const texto = this.page.getByText('¡Da el siguiente paso hacia tu vida universitaria!').first();
        const cajaTexto = await texto.boundingBox();
        if (!cajaTexto) return false;
        const candidatos = await this.page.locator('img, picture, video, canvas, svg, a, div').all();
        for (const c of candidatos) {
            if (!(await c.isVisible().catch(() => false))) continue;
            const box = await c.boundingBox();
            if (!box) continue;
            const grande = box.width >= 250 && box.height >= 80 && box.width <= 900 && box.height <= 400;
            const aLaDerecha = box.x >= cajaTexto.x + cajaTexto.width - 5;
            const alturaInscribete = box.y <= cajaTexto.y + cajaTexto.height && box.y + box.height >= cajaTexto.y;
            if (grande && aLaDerecha && alturaInscribete) return true;
        }
        return false;
    }

    async iniciarAventura(grado?: string, capturar?: Captura): Promise<boolean> {
        // La pantalla "tu-ruta" no siempre aparece en el mismo punto (antes o después de
        // valoras/financiaras según el grado); se confirma aquí también por si sigue pendiente
        const validada = await this.confirmarTuRuta(grado, capturar);
        await this.waitForElementVisible(this.comenzarAventuraButton);
        await this.clickElement(this.comenzarAventuraButton);
        return validada;
    }

    // Sondeo desde Node en vez de page.waitForFunction: el sitio bloquea eval en la página vía CSP
    private async esperarCampoVacio(timeoutMs = 15000){
        const limite = Date.now() + timeoutMs;
        while (Date.now() < limite) {
            const valor = await this.preguntaAbiertaInput.inputValue().catch(() => null);
            if (valor === '') return;
            await this.page.waitForTimeout(150);
        }
    }

    async responderPreguntasAbiertas(respuestas: string[], capturar?: Captura){
        for (const respuesta of respuestas) {
            // Confirma que el campo de la pregunta nueva está realmente listo (vacío) antes de
            // escribir; si la transición de pantalla no terminó, se pisaría la respuesta anterior
            await this.esperarCampoVacio();
            const urlAntes = this.page.url();
            await this.fillFormField(this.preguntaAbiertaInput, respuesta);
            // Confirma que el contador de caracteres refleja el texto antes de continuar
            // (si se hace demasiado rápido, el clic puede caer con el campo aún vacío)
            await this.page.getByText(`${respuesta.length}/360`).waitFor({ state: 'visible', timeout: 5000 });
            await this.waitForElementVisible(this.continuarPreguntaAbiertaButton);
            await capturar?.();
            await this.clickElement(this.continuarPreguntaAbiertaButton);
            // Confirma que la pregunta avanzó antes de seguir con la siguiente
            await this.page.waitForURL((url) => url.toString() !== urlAntes, { timeout: 15000 });
        }
    }

    async finalizarAutoconocimiento(){
        await this.waitForElementVisible(this.excelenteButton);
        const urlAntes = this.page.url();
        await this.clickElement(this.excelenteButton);
        // Espera a que navegue a /conocete/test-vocacional/{quinto|cuarto} antes de continuar;
        // si no se confirma, esQuinto() puede leer la URL vieja y saltarse el BigFive
        await this.page.waitForURL((url) => url.toString() !== urlAntes, { timeout: 15000 });
    }

    esQuinto(): boolean {
        return this.page.url().includes('/quinto');
    }
}
