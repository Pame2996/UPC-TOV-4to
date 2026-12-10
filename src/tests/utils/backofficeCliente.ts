import fs from "fs";
import type { BrowserContext, Page } from "@playwright/test";
import path from "path";
import { pageFixture } from "../../hooks/pageFixture";
import { getEnvName } from "./config";
import { Backoffice, FilaReporte, SIN_ACTIVIDAD } from "../pages/backofficePage";

// Consulta al backoffice (ambos reportes) en un contexto aparte, con la sesión guardada,
// sin tocar la pantalla del flujo que se está ejecutando.

export type Estado = {
    existe: boolean;               // el documento aparece en el reporte
    consolidadoTov?: string;       // Descarga TOV  -> STATUS CONSOLIDADO
    web?: string;                  // Descarga TOV  -> STATUS DECIDE WEB
    consolidado?: string;          // Reporte Consolidado -> STATUS CONSOLIDADO
    conocete?: string;             // MODULO CONOCETE
    explora?: string;              // MODULO EXPLORA
    archivos: string[];
    captura?: Buffer;
};

const GRADOS: Record<string, RegExp> = {
    "4to": /4to de secundaria|Grado 10/i,
    "5to": /5to de secundaria|Grado 11/i,
    egresado: /termin[eé] el colegio|egresad/i,
};

export function gradoRegex(grado: string): RegExp {
    const clave = Object.keys(GRADOS).find((k) => grado.toLowerCase().includes(k === "egresado" ? "termin" : k) || grado.toLowerCase() === k);
    return clave ? GRADOS[clave] : new RegExp(grado.replace(/[.*+?^${}()[\]\\]/g, "\\$&"), "i");
}

function fechaDe(texto: string | undefined, porDefecto: Date): Date {
    const m = (texto ?? "").match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    return m ? new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1])) : porDefecto;
}

export function archivoSesion(): string {
    return path.resolve("auth", `backoffice.${getEnvName("cert")}.json`);
}

export async function consultarEstado(opts: { documento: string; grado: string; etiqueta: string }): Promise<Estado> {
    const sesion = archivoSesion();
    if (!fs.existsSync(sesion)) {
        throw new Error(`No hay sesión del backoffice guardada (${sesion}). Ejecuta: npx ts-node scripts/guardarSesionBackoffice.ts`);
    }
    const browser = pageFixture.page.context().browser();
    if (!browser) throw new Error("No se pudo obtener el navegador de la ejecución");

    const rango = Backoffice.rangoPorDefecto();
    const desde = fechaDe(process.env.BACKOFFICE_FECHA_INI, rango.desde);
    const hasta = fechaDe(process.env.BACKOFFICE_FECHA_FIN, rango.hasta);
    const colegio = process.env.BACKOFFICE_COLEGIO || "0340414";
    const nombre = `${opts.documento}_${opts.etiqueta.replace(/[^\w]+/g, "-").slice(0, 40)}`;

    const context = await browser.newContext({ storageState: sesion, acceptDownloads: true, viewport: { width: 1280, height: 900 } });
    const page = await context.newPage();
    page.setDefaultTimeout(30000);
    try {
        const bo = new Backoffice(page, path.resolve("test-result", "backoffice"));
        // "Sin actividad" en un reporte no es un error: el usuario simplemente aún no aparece en él
        const intentar = async (f: () => Promise<string>): Promise<string | undefined> => {
            try { return await f(); } catch (e: any) {
                if (String(e?.message ?? e).includes(SIN_ACTIVIDAD)) return undefined;
                throw e;
            }
        };
        const archivoTov = await intentar(() => bo.descargarTov(colegio, gradoRegex(opts.grado), desde, hasta, `${nombre}_tov`));
        const tov = archivoTov ? Backoffice.leerFila(archivoTov, opts.documento).fila : undefined;
        const archivoCons = await intentar(() => bo.descargarConsolidado(desde, hasta, `${nombre}_consolidado`));
        const cons = archivoCons ? Backoffice.leerFila(archivoCons, opts.documento).fila : undefined;
        const g = (f: FilaReporte | undefined, c: string) => f?.[c];
        return {
            existe: !!(tov || cons),
            consolidadoTov: g(tov, "STATUS CONSOLIDADO"),
            web: g(tov, "STATUS DECIDE WEB"),
            consolidado: g(cons, "STATUS CONSOLIDADO"),
            conocete: g(cons, "MODULO CONOCETE"),
            explora: g(cons, "MODULO EXPLORA"),
            archivos: [archivoTov, archivoCons].filter((a): a is string => !!a),
            captura: await bo.capturar().catch(() => undefined),
        };
    } finally {
        await context.close();
    }
}


// Consulta rápida de "Descarga TOV" (pantalla donde está el usuario) para checkpoints por pregunta:
// mantiene abierta una ventana del backoffice durante el escenario y solo repite "Consultar" + descarga.
export class ConsultaRapida {
    private context?: BrowserContext;
    private page?: Page;
    private page2?: Page;
    private bo?: Backoffice;
    private bo2?: Backoffice;
    private preparada = false;
    private preparada2 = false;

    async consultar(documento: string, grado: string, etiqueta: string): Promise<{ existe: boolean; web?: string; consolidadoTov?: string; consolidado?: string; conocete?: string; explora?: string }> {
        const sesion = archivoSesion();
        if (!fs.existsSync(sesion)) throw new Error(`No hay sesión del backoffice guardada (${sesion})`);
        if (!this.context) {
            const browser = pageFixture.page.context().browser();
            if (!browser) throw new Error("No se pudo obtener el navegador de la ejecución");
            this.context = await browser.newContext({ storageState: sesion, acceptDownloads: true, viewport: { width: 1280, height: 900 } });
            this.page = await this.context.newPage();
            this.page.setDefaultTimeout(30000);
            this.bo = new Backoffice(this.page, path.resolve("test-result", "backoffice", "preguntas"));
            this.page2 = await this.context.newPage();
            this.page2.setDefaultTimeout(30000);
            this.bo2 = new Backoffice(this.page2, path.resolve("test-result", "backoffice", "preguntas"));
        }
        const nombre = `${documento}_${etiqueta.replace(/[^\w]+/g, "-").slice(0, 40)}`;
        const rango = Backoffice.rangoPorDefecto();
        const desde = fechaDe(process.env.BACKOFFICE_FECHA_INI, rango.desde);
        const hasta = fechaDe(process.env.BACKOFFICE_FECHA_FIN, rango.hasta);
        const borrar = (a?: string) => { if (a && (process.env.BACKOFFICE_GUARDAR_EXCEL || "").toLowerCase() !== "si") { try { fs.unlinkSync(a); } catch { /* se deja el archivo */ } } };
        const intentar = async (f: () => Promise<string>): Promise<string | undefined> => {
            try { return await f(); } catch (e: any) {
                if (String(e?.message ?? e).includes(SIN_ACTIVIDAD)) return undefined;
                await this.cerrar(); // se reabre limpio en la siguiente consulta
                throw e;
            }
        };

        // Descarga TOV (pantalla donde está el usuario)
        const archivoTov = await intentar(async () => {
            if (!this.preparada) {
                const a = await this.bo!.descargarTov(process.env.BACKOFFICE_COLEGIO || "0340414", gradoRegex(grado), desde, hasta, `${nombre}_tov`);
                this.preparada = true;
                return a;
            }
            return this.bo!.repetirTov(`${nombre}_tov`);
        });
        // Reporte Consolidado (módulos Conócete y Explora)
        const archivoCons = await intentar(async () => {
            if (!this.preparada2) {
                const a = await this.bo2!.descargarConsolidado(desde, hasta, `${nombre}_consolidado`);
                this.preparada2 = true;
                return a;
            }
            return this.bo2!.repetirConsolidado(`${nombre}_consolidado`);
        });
        const tov = archivoTov ? Backoffice.leerFila(archivoTov, documento).fila : undefined;
        const cons = archivoCons ? Backoffice.leerFila(archivoCons, documento).fila : undefined;
        borrar(archivoTov); borrar(archivoCons);
        return {
            existe: !!(tov || cons),
            web: tov?.["STATUS DECIDE WEB"], consolidadoTov: tov?.["STATUS CONSOLIDADO"],
            consolidado: cons?.["STATUS CONSOLIDADO"], conocete: cons?.["MODULO CONOCETE"], explora: cons?.["MODULO EXPLORA"],
        };
    }

    async cerrar() {
        try { await this.context?.close(); } catch { /* ya cerrado */ }
        this.context = undefined; this.page = undefined; this.page2 = undefined; this.bo = undefined; this.bo2 = undefined;
        this.preparada = false; this.preparada2 = false;
    }
}
