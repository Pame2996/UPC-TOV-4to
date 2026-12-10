import { Locator, Page } from "@playwright/test";
import * as XLSX from "xlsx";
import fs from "fs";
import path from "path";
import { getBaseUrl } from "../utils/config";

const RUTA = "/backoffice-prospeccion";

export const SIN_ACTIVIDAD = "SIN_ACTIVIDAD";

export type FilaReporte = Record<string, string>;

const sinAcentos = (t: string) =>
    (t ?? "").toString().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim().toUpperCase();

// Backoffice "Decide tu futuro - UPC": reportes "Descarga TOV" y "Reporte Consolidado".
// Requiere la sesión guardada con scripts/guardarSesionBackoffice.ts (el login es SSO con aprobación en celular).
export class Backoffice {
    constructor(private readonly page: Page, private readonly carpetaDescargas: string) {
        fs.mkdirSync(carpetaDescargas, { recursive: true });
    }

    // Ejecuta una etapa; si falla, guarda captura y HTML de la pantalla y relanza un error corto que dice QUÉ etapa falló
    private async paso<T>(nombre: string, fn: () => Promise<T>): Promise<T> {
        try {
            return await fn();
        } catch (e: any) {
            const base = path.join(this.carpetaDescargas, `ERROR_${nombre.replace(/\W+/g, "-")}`);
            try {
                await this.page.screenshot({ path: `${base}.png` });
                fs.writeFileSync(`${base}.html`, (await this.page.content()).slice(0, 300000), "utf-8");
            } catch { /* sin evidencia */ }
            const detalle = String(e?.message ?? e).split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 3).join(" | ");
            throw new Error(`[${nombre}] ${detalle} (URL: ${this.page.url()}; captura: ${base}.png)`);
        }
    }

    // ---------- Navegación ----------
    private async esperarBackoffice() {
        try {
            await this.page.getByText("Descarga TOV").first().waitFor({ state: "visible", timeout: 30000 });
        } catch {
            throw new Error(
                `No se abrió el backoffice (URL actual: ${this.page.url()}). La sesión guardada probablemente caducó: ` +
                `vuelve a ejecutar  npx ts-node scripts/guardarSesionBackoffice.ts (el login está en /backoffice-prospeccion/iniciar-sesion)`
            );
        }
    }

    async abrirDescargaTov() {
        await this.page.goto(`${getBaseUrl("cert")}${RUTA}/reporte-tov`);
        await this.esperarBackoffice();
        await this.page.getByText(/C[oó]digo modular/i).first().waitFor({ state: "visible", timeout: 20000 });
    }

    async abrirReporteConsolidado() {
        await this.page.getByRole("link", { name: "Reporte Consolidado" }).click();
        await this.page.getByText(/Reporte de alumnos/i).first().waitFor({ state: "visible", timeout: 20000 });
    }

    // ---------- Formulario ----------
    private async seleccionarColegio(codigo: string) {
        const campo = this.page.getByPlaceholder(/c[oó]digo modular/i);
        await campo.click();
        await campo.fill("");
        await campo.pressSequentially(codigo, { delay: 60 });
        const opcion = this.page.getByText(new RegExp(`^\\s*${codigo}\\s*-`)).first();
        await opcion.waitFor({ state: "visible", timeout: 15000 });
        await opcion.click();
    }

    private async seleccionarGrado(grado: RegExp) {
        // "Selecciona Grado" es el placeholder de <input id="grado" readonly>: se abre con clic y las opciones aparecen debajo
        await this.page.locator("#grado").click();
        const opcion = this.page.getByRole("option", { name: grado }).or(this.page.getByText(grado)).last();
        await opcion.waitFor({ state: "visible", timeout: 15000 });
        await opcion.click();
        // Confirma que el grado quedó elegido
        const valor = await this.page.locator("#grado").inputValue();
        if (!valor || !grado.test(valor)) throw new Error(`El grado no quedó seleccionado (valor actual: "${valor}")`);
    }

    // Campos de texto con formato dd/mm/aaaa (#fecha_inicio, #fecha_fin)
    private async escribirFecha(campo: Locator, fecha: Date) {
        const dd = String(fecha.getDate()).padStart(2, "0");
        const mm = String(fecha.getMonth() + 1).padStart(2, "0");
        const yyyy = String(fecha.getFullYear());
        const esperado = `${dd}/${mm}/${yyyy}`;
        await campo.click();
        await campo.fill(esperado);
        if ((await campo.inputValue()) !== esperado) {
            // Si el campo tiene máscara y no tomó el valor, se escribe tecla por tecla
            await campo.fill("");
            await campo.pressSequentially(`${dd}${mm}${yyyy}`, { delay: 50 });
        }
        const valor = await campo.inputValue();
        if (valor !== esperado) throw new Error(`La fecha quedó como "${valor}" y se esperaba "${esperado}"`);
    }

    // Descarga TOV usa #fecha_inicio / #fecha_fin y Reporte Consolidado #fecha_desde / #fecha_hasta:
    // se toman los dos campos de fecha (name="fecha_...") de la pantalla por posición
    private async llenarFechas(desde: Date, hasta: Date) {
        const campos = this.page.locator('input[name^="fecha_"]');
        await campos.nth(1).waitFor({ state: "visible", timeout: 15000 });
        await this.escribirFecha(campos.nth(0), desde);
        await this.escribirFecha(campos.nth(1), hasta);
    }

    private async consultar() {
        await this.page.getByRole("button", { name: /^Consultar$/ }).click();
        const total = this.page.getByText(/Total Alumnos/i).first();
        const vacio = this.page.getByText(/No encontramos actividad/i).first();
        await total.or(vacio).waitFor({ state: "visible", timeout: 60000 });
        if (await vacio.isVisible().catch(() => false)) {
            throw new Error(`${SIN_ACTIVIDAD}: el backoffice no encontró actividad en el rango de fechas consultado`);
        }
    }

    private async descargarExcel(nombre: string): Promise<string> {
        const [descarga] = await Promise.all([
            this.page.waitForEvent("download", { timeout: 60000 }),
            this.page.getByRole("button", { name: /Descargar Excel/i }).click(),
        ]);
        const destino = path.join(this.carpetaDescargas, `${nombre}_${descarga.suggestedFilename()}`);
        await descarga.saveAs(destino);
        return destino;
    }

    // ---------- Reportes ----------
    async descargarTov(colegio: string, grado: RegExp, desde: Date, hasta: Date, nombre: string): Promise<string> {
        await this.paso("abrir-descarga-tov", () => this.abrirDescargaTov());
        await this.paso("codigo-modular", () => this.seleccionarColegio(colegio));
        await this.paso("grado", () => this.seleccionarGrado(grado));
        await this.paso("fechas", () => this.llenarFechas(desde, hasta));
        await this.paso("consultar-tov", () => this.consultar());
        return this.paso("descargar-excel-tov", () => this.descargarExcel(nombre));
    }

    // Con el formulario de Descarga TOV ya lleno (tras descargarTov), repite la consulta: más rápido que volver a llenarlo
    async repetirTov(nombre: string): Promise<string> {
        await this.paso("consultar-tov", () => this.consultar());
        return this.paso("descargar-excel-tov", () => this.descargarExcel(nombre));
    }

    // Con el formulario del Reporte Consolidado ya lleno (tras descargarConsolidado), repite la consulta
    async repetirConsolidado(nombre: string): Promise<string> {
        await this.paso("consultar-consolidado", () => this.consultar());
        return this.paso("descargar-excel-consolidado", () => this.descargarExcel(nombre));
    }

    async descargarConsolidado(desde: Date, hasta: Date, nombre: string): Promise<string> {
        await this.paso("abrir-descarga-tov", () => this.abrirDescargaTov());
        await this.paso("menu-reporte-consolidado", () => this.abrirReporteConsolidado());
        await this.paso("fechas-consolidado", () => this.llenarFechas(desde, hasta));
        await this.paso("consultar-consolidado", () => this.consultar());
        return this.paso("descargar-excel-consolidado", () => this.descargarExcel(nombre));
    }

    async capturar(): Promise<Buffer> {
        return this.page.screenshot({ fullPage: false });
    }

    // Rango de fechas por defecto. El reporte usa fechas en UTC (de noche en Lima "hoy" ya es el día siguiente),
    // por eso se toma la fecha UTC de hoy como fin y 2 días antes como inicio.
    static rangoPorDefecto(): { desde: Date; hasta: Date } {
        const ahora = new Date();
        const hasta = new Date(ahora.getUTCFullYear(), ahora.getUTCMonth(), ahora.getUTCDate());
        const desde = new Date(hasta.getFullYear(), hasta.getMonth(), hasta.getDate() - 2);
        return { desde, hasta };
    }

    // ---------- Lectura del Excel ----------
    // Devuelve la fila del documento con las columnas normalizadas (sin tildes, en mayúsculas), o undefined si no está
    static leerFila(archivo: string, documento: string): { fila?: FilaReporte; total: number } {
        const libro = XLSX.readFile(archivo);
        const hoja = libro.Sheets[libro.SheetNames[0]];
        const filas = XLSX.utils.sheet_to_json<Record<string, unknown>>(hoja, { defval: "", raw: false });
        const normalizadas = filas.map((f) => {
            const n: FilaReporte = {};
            for (const [k, v] of Object.entries(f)) n[sinAcentos(k)] = String(v ?? "").trim();
            // El Reporte Consolidado cambió los encabezados y los estados de los módulos a español:
            //   ESTATUS CONSOLIDADO TOV -> STATUS CONSOLIDADO, ESTATUS NIVEL CONOCETE/EXPLORA -> MODULO CONOCETE/EXPLORA
            //   NUEVO / EN PROGRESO / COMPLETADO -> NEW / IN_PROGRESS / COMPLETED (se aceptan ambos formatos)
            const alias: Record<string, string> = {
                "ESTATUS CONSOLIDADO TOV": "STATUS CONSOLIDADO",
                "ESTATUS NIVEL CONOCETE": "MODULO CONOCETE",
                "ESTATUS NIVEL EXPLORA": "MODULO EXPLORA",
            };
            for (const [nuevo, viejo] of Object.entries(alias)) if (n[nuevo] !== undefined && n[viejo] === undefined) n[viejo] = n[nuevo];
            const estado: Record<string, string> = { "NUEVO": "NEW", "EN PROGRESO": "IN_PROGRESS", "EN_PROGRESO": "IN_PROGRESS", "COMPLETADO": "COMPLETED" };
            for (const c of ["MODULO CONOCETE", "MODULO EXPLORA"]) {
                const t = sinAcentos(n[c] ?? "").trim();
                if (estado[t]) n[c] = estado[t];
            }
            return n;
        });
        const sinCeros = (t: string) => t.replace(/^0+/, "");
        const fila = normalizadas.find((f) => sinCeros(f["DNI"] ?? "") === sinCeros(documento));
        return { fila, total: normalizadas.length };
    }

    // Compara un valor del reporte con lo esperado. Admite alternativas con "|" y comodín "*"
    // (ej. "TEST_VOCACIONAL_5TO_BLOCK_1_NUMBER_*" o "EXPLORA_HOME|EXPLORA_AVENTURA_CONTNUA"). Sin tildes ni mayúsculas.
    static coincide(actual: string, esperado: string): boolean {
        const a = sinAcentos(actual);
        return esperado.split("|").some((alt) => {
            const patron = sinAcentos(alt).replace(/[.+?^${}()[\]\\]/g, "\\$&").replace(/\*/g, ".*");
            return new RegExp(`^${patron}$`).test(a);
        });
    }
}
