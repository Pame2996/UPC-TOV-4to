import { Given, Then } from "@cucumber/cucumber";
import fs from "fs";
import path from "path";
import { pageFixture } from "../../hooks/pageFixture";
import { getEnvName, getTestDocument } from "../utils/config";
import { Backoffice, FilaReporte, SIN_ACTIVIDAD } from "../pages/backofficePage";

// Validación de los reportes del backoffice para el usuario de la ejecución (TEST_DNI).
// Se pueden usar en cualquier punto de un escenario: abren el backoffice en un contexto aparte
// (con la sesión guardada) y no tocan la pantalla del flujo que se está ejecutando.
//
// Variables opcionales:
//   BACKOFFICE_COLEGIO        código modular (por defecto 0340414)
//   BACKOFFICE_REINTENTOS     veces que se vuelve a descargar si el reporte aún no refleja el estado (por defecto 3)
//   BACKOFFICE_ESPERA_SEG     segundos entre reintentos (por defecto 20)
//   BACKOFFICE_FECHA_INI / BACKOFFICE_FECHA_FIN   dd/mm/aaaa (por defecto: fecha UTC de hoy y 2 días antes; el reporte usa UTC)

const GRADOS: Record<string, RegExp> = {
    "4to": /4to de secundaria|Grado 10/i,
    "5to": /5to de secundaria|Grado 11/i,
    egresado: /termin[eé] el colegio|egresad/i,
};

function fechaDe(texto: string | undefined, porDefecto: Date): Date {
    const m = (texto ?? "").match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    return m ? new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1])) : porDefecto;
}

function gradoRegex(texto: string): RegExp {
    const clave = Object.keys(GRADOS).find((k) => texto.toLowerCase().includes(k === "egresado" ? "termin" : k));
    return clave ? GRADOS[clave] : new RegExp(texto.replace(/[.*+?^${}()[\]\\]/g, "\\$&"), "i");
}

async function conBackoffice<T>(world: any, nombre: string, accion: (bo: Backoffice) => Promise<T>): Promise<T> {
    const env = getEnvName("cert");
    const sesion = path.resolve("auth", `backoffice.${env}.json`);
    if (!fs.existsSync(sesion)) {
        throw new Error(`No hay sesión del backoffice guardada (${sesion}). Ejecuta primero: npx ts-node scripts/guardarSesionBackoffice.ts`);
    }
    const browser = pageFixture.page.context().browser();
    if (!browser) throw new Error("No se pudo obtener el navegador de la ejecución");
    const context = await browser.newContext({ storageState: sesion, acceptDownloads: true, viewport: { width: 1280, height: 900 } });
    const page = await context.newPage();
    page.setDefaultTimeout(30000);
    try {
        const bo = new Backoffice(page, path.resolve("test-result", "backoffice"));
        const resultado = await accion(bo);
        await world.attach(await bo.capturar(), "image/png");
        return resultado;
    } catch (e) {
        try { await world.attach(await page.screenshot(), "image/png"); } catch { /* sin captura */ }
        throw e;
    } finally {
        await context.close();
    }
}

type Esperado = { campo: string; esperado: string };

// Descarga el reporte y compara; si aún no coincide, espera y vuelve a descargar (el reporte puede tardar en reflejar el estado)
async function validar(
    world: any,
    nombre: string,
    descargar: (bo: Backoffice) => Promise<string>,
    esperados: Esperado[]
) {
    const documento = getTestDocument();
    const reintentos = Number(process.env.BACKOFFICE_REINTENTOS || 3);
    const esperaMs = Number(process.env.BACKOFFICE_ESPERA_SEG || 20) * 1000;
    let ultimoDetalle = "";

    for (let intento = 1; intento <= reintentos; intento++) {
        const detalle = await conBackoffice(world, nombre, async (bo) => {
            let archivo: string;
            try {
                archivo = await descargar(bo);
            } catch (e: any) {
                if (String(e?.message ?? e).includes(SIN_ACTIVIDAD)) return "el backoffice no encontró actividad en el rango de fechas (el usuario aún no aparece)";
                throw e;
            }
            const { fila, total } = Backoffice.leerFila(archivo, documento);
            if (!fila) return `El documento ${documento} no aparece en el reporte (${total} fila(s)) · archivo: ${archivo}`;
            console.log(`  ▣ Backoffice ${nombre}: ${esperados.map(({ campo }) => `${campo}="${fila[campo] ?? "(sin columna)"}"`).join(" | ")}`);
            const fallas = esperados
                .filter(({ campo, esperado }) => !Backoffice.coincide(fila[campo] ?? "", esperado))
                .map(({ campo, esperado }) => `${campo}: esperado "${esperado}", reporte "${(fila as FilaReporte)[campo] ?? "(sin columna)"}"`);
            return fallas.length ? `${fallas.join(" | ")} · archivo: ${archivo}` : "";
        });
        if (!detalle) {
            console.log(`  ✔ Backoffice ${nombre}: ${esperados.map((e) => `${e.campo}=${e.esperado}`).join(", ")}`);
            return;
        }
        ultimoDetalle = detalle;
        console.log(`  ⚠ Backoffice ${nombre} (intento ${intento}/${reintentos}): ${detalle}`);
        if (intento < reintentos) await new Promise((r) => setTimeout(r, esperaMs));
    }
    throw new Error(`El reporte "${nombre}" no coincide para ${documento}: ${ultimoDetalle}`);
}

// Solo para escenarios que consultan a un usuario ya creado; dentro de un flujo de registro se toma del grado elegido
Given("el backoffice consulta al usuario del colegio {string} y grado {string}", function (colegio: string, grado: string) {
    (this as any).bo = { colegio, grado };
});

function datosConsulta(world: any) {
    const bo = world.bo ?? {};
    const colegio = bo.colegio || process.env.BACKOFFICE_COLEGIO || "0340414";
    const gradoTexto = bo.grado || world.grado;
    if (!gradoTexto) throw new Error("No se conoce el grado del usuario: usa el paso 'el backoffice consulta al usuario del colegio ... y grado ...'");
    const rango = Backoffice.rangoPorDefecto();
    return {
        colegio,
        grado: gradoRegex(gradoTexto),
        desde: fechaDe(process.env.BACKOFFICE_FECHA_INI, rango.desde),
        hasta: fechaDe(process.env.BACKOFFICE_FECHA_FIN, rango.hasta),
    };
}

Then("Descarga TOV muestra Status consolidado {string} y Status Decide web {string}", async function (consolidado: string, statusWeb: string) {
    const d = datosConsulta(this);
    await validar(this, "Descarga TOV", (bo) => bo.descargarTov(d.colegio, d.grado, d.desde, d.hasta, "descargaTOV"), [
        { campo: "STATUS CONSOLIDADO", esperado: consolidado },
        { campo: "STATUS DECIDE WEB", esperado: statusWeb },
    ]);
});

Then(
    "Reporte Consolidado muestra Status consolidado {string}, módulo Conócete {string} y módulo Explora {string}",
    async function (consolidado: string, conocete: string, explora: string) {
        const d = datosConsulta(this);
        await validar(this, "Reporte Consolidado", (bo) => bo.descargarConsolidado(d.desde, d.hasta, "consolidado"), [
            { campo: "STATUS CONSOLIDADO", esperado: consolidado },
            { campo: "MODULO CONOCETE", esperado: conocete },
            { campo: "MODULO EXPLORA", esperado: explora },
        ]);
    }
);
