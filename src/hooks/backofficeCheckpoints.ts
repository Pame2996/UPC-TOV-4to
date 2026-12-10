import { Before, AfterStep, After, Status } from "@cucumber/cucumber";
import fs from "fs";
import path from "path";
import { getEnvName, getTestDocument } from "../tests/utils/config";
import { Backoffice } from "../tests/pages/backofficePage";
import { consultarEstado, ConsultaRapida } from "../tests/utils/backofficeCliente";
import { CustomWorld } from "./world";
import { RegistroMasTov } from "../tests/pages/registroMasTovPage";
import { RealizaTOVRiasec } from "../tests/pages/realizarTOVRiasecPage";
import { RealizaTOVVocare } from "../tests/pages/realizarTOVVocarePage";
import { RealizaTOVBigFive } from "../tests/pages/realizarTOVBigFivePage";

// Cada vez que el usuario avanza en el flujo, descarga los DOS reportes del backoffice (Descarga TOV y
// Reporte Consolidado), busca al usuario y registra su estado. Al final deja una tabla con todo el recorrido.
//
// Se activa con:  set BACKOFFICE_AUTO=si   (sin esa variable no hace nada, así los demás perfiles no se alteran)
// Requiere la sesión guardada:  npx ts-node scripts/guardarSesionBackoffice.ts
//
// Variables opcionales:
//   BACKOFFICE_ESTRICTO=si          falla el escenario (al final) si alguna pantalla no coincide con la esperada
//                                   (por defecto solo se avisa: la tabla de estados esperados es una referencia)
//   BACKOFFICE_ESPERA_INICIAL_SEG   espera antes de cada descarga para que el sistema guarde el estado (por defecto 5)
//   BACKOFFICE_DETALLE=no           desactiva la consulta por cada pregunta (por defecto SÍ: cada una de las 3 preguntas de
//                                   autoconocimiento y cada pregunta de BigFive, Riasec y Vocare)
//   BACKOFFICE_GUARDAR_EXCEL=si     conserva el Excel de cada pregunta (por defecto se borra tras leerlo)
//   BACKOFFICE_COLEGIO, BACKOFFICE_FECHA_INI, BACKOFFICE_FECHA_FIN (dd/mm/aaaa)

const ACTIVO = (process.env.BACKOFFICE_AUTO || "").toLowerCase() === "si";
const ESTRICTO = (process.env.BACKOFFICE_ESTRICTO || "").toLowerCase() === "si";

type Punto = { paso: RegExp; etiqueta: string; web?: string; conocete?: string; explora?: string; consolidado?: string; grados?: string[] };

// Puntos de control: se evalúan DESPUÉS de cada paso que coincide. "web" es la pantalla en la que debería quedar
// el usuario según Status_web.xlsx (admite "|" para alternativas y "*" como comodín).
const PUNTOS: Punto[] = [
    { paso: /selecciona sus carreras de interés/i, etiqueta: "Carreras elegidas", web: "REGISTRO - TUS PLANES - DONDE ESTUDIAR" },
    { paso: /selecciona dónde quiere estudiar/i, etiqueta: "Dónde estudiar elegido", web: "REGISTRO - TUS PLANES - MODALIDAD" },
    { paso: /selecciona la modalidad de estudio/i, etiqueta: "Modalidad elegida", web: "REGISTRO - TUS PLANES - UNIVERSIDAD" },
    { paso: /omite la selección de universidad/i, etiqueta: "Universidad omitida", web: "REGISTRO - TUS PLANES - QUE VALORAS|REGISTRO - TUS PLANES - TU RUTA|EXPLORA_HOME" },
    { paso: /selecciona lo que más valora/i, etiqueta: "Qué valora elegido", web: "REGISTRO - TUS PLANES - FINANCIAMIENTO", grados: ["5to", "egresado"] },
    { paso: /selecciona cómo financiará/i, etiqueta: "Financiamiento elegido", web: "REGISTRO - TUS PLANES - TU RUTA", grados: ["5to", "egresado"] },
    { paso: /llega a Tu ruta seleccionando/i, etiqueta: "Tu ruta alcanzada (qué valora y financiamiento)", web: "REGISTRO - TUS PLANES - TU RUTA" },
    { paso: /confirma su ruta/i, etiqueta: "Ruta confirmada", web: "CONOCETE - HOME|CONOCETE - EXPLORA TU PASADO", conocete: "IN_PROGRESS" },
    { paso: /inicia la aventura de autoconocimiento/i, etiqueta: "Aventura iniciada", web: "CONOCETE - EXPLORA TU *", conocete: "IN_PROGRESS" },
    { paso: /responde las preguntas de autoconocimiento/i, etiqueta: "Preguntas de autoconocimiento respondidas", web: "CONOCETE - EXPLORA TU *|TEST_VOCACIONAL_HOME_*", conocete: "IN_PROGRESS" },
    { paso: /finaliza la sección de autoconocimiento/i, etiqueta: "Autoconocimiento finalizado", web: "TEST_VOCACIONAL_HOME_*" },
    { paso: /inicia el test de personalidad/i, etiqueta: "Test iniciado", web: "TEST_VOCACIONAL_*", consolidado: "Pendiente" },
    { paso: /responde el test de Riasec/i, etiqueta: "Riasec terminado", web: "TEST_VOCACIONAL_*", consolidado: "Pendiente" },
    { paso: /responde el test de Vocare/i, etiqueta: "Vocare terminado", web: "TEST_VOCACIONAL_*|GANASTE_CLARIDAD" },
    { paso: /visualiza y valida los resultados de carreras/i, etiqueta: "Resultados de carreras" },
    { paso: /continúa con "Quiero saber más"/i, etiqueta: "Quiero saber más" },
    { paso: /responde la asesoría vocacional/i, etiqueta: "Asesoría vocacional respondida" },
    { paso: /descarga sus resultados/i, etiqueta: "Resultados descargados" },
    { paso: /pantalla de éxito del autoconocimiento/i, etiqueta: "Pantalla de éxito de Conócete" },
    { paso: /califica la experiencia con/i, etiqueta: "CSAT calificado" },
    { paso: /ingresa a Explora/i, etiqueta: "Ingresó a Explora", explora: "IN_PROGRESS" },
    { paso: /termina la conversación con el asistente/i, etiqueta: "Conversación de Explora terminada", explora: "IN_PROGRESS" },
    { paso: /responde "[^"]*" a si ya sabe qué carrera/i, etiqueta: "Carrera de Explora elegida", explora: "IN_PROGRESS" },
    { paso: /califica la experiencia de Explora/i, etiqueta: "CSAT de Explora calificado", explora: "IN_PROGRESS" },
    { paso: /responde el medidor de emociones/i, etiqueta: "Medidor de emociones respondido (clic en Excelente)", web: "REGISTRO - TUS PLANES - TU RUTA", explora: "COMPLETED" },
];

type Registro = {
    n: number; etiqueta: string; hora: string;
    consolidado: string; consolidadoTov: string; web: string; conocete: string; explora: string;
    avisos: string[];
};

let registros: Registro[] = [];
let tras_datos_personales = false;
let erroresSeguidos = 0;
let sinTov = false; // egresado que no hace TOV: no existe el módulo Conócete
let desactivado = false;
let mundo: any;
let rapida: ConsultaRapida | undefined;
let contextoTest: { test: string; bloque: number; n: number } | undefined;
const DETALLE = (process.env.BACKOFFICE_DETALLE || "").toLowerCase() !== "no";

const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function resumenHtml(doc: string, filas: Registro[]): string {
    const cuerpo = filas.map((r) => `<tr class="${r.avisos.length ? "aviso" : ""}"><td>${r.n}</td><td>${esc(r.hora)}</td><td>${esc(r.etiqueta)}</td><td>${esc(r.web)}</td><td>${esc(r.consolidado)}</td><td>${esc(r.conocete)}</td><td>${esc(r.explora)}</td><td>${esc(r.avisos.join(" · "))}</td></tr>`).join("\n");
    return `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Backoffice - ${esc(doc)}</title>
<style>body{font-family:Segoe UI,Arial,sans-serif;margin:24px;color:#222}h1{font-size:20px}table{border-collapse:collapse;width:100%;font-size:13px}
th{background:#c00;color:#fff;text-align:left;padding:6px 8px}td{padding:6px 8px;border-bottom:1px solid #ddd}tr.aviso td{background:#fff4e5}
td:nth-child(4){font-family:Consolas,monospace}</style></head><body>
<h1>Estados del backoffice durante el flujo - ${esc(getEnvName("cert"))} - ${esc(doc)}</h1>
<table><thead><tr><th>#</th><th>Hora</th><th>Etapa</th><th>Status Decide web</th><th>Status consolidado</th><th>Módulo Conócete</th><th>Módulo Explora</th><th>Avisos</th></tr></thead><tbody>
${cuerpo}
</tbody></table></body></html>`;
}

const v = (t?: string) => (t === undefined || t === "" ? "-" : t);


// Checkpoint completo: descarga Descarga TOV y Reporte Consolidado en una ventana nueva
async function registrarCompleto(world: any, punto: Punto) {
    const grado = world.grado as string | undefined;
        if (punto.grados && grado && !punto.grados.includes(grado)) return; // pantalla que ese grado no tiene
        if (!grado) { console.log(`  ⚠ Backoffice: no se conoce el grado del usuario; se omite "${punto.etiqueta}"`); return; }

        const espera = Number(process.env.BACKOFFICE_ESPERA_INICIAL_SEG || 5) * 1000;
        await new Promise((r) => setTimeout(r, espera));

        const n = registros.length + 1;
        try {
                let e: Awaited<ReturnType<typeof consultarEstado>>;
            try { e = await consultarEstado({ documento: getTestDocument(), grado, etiqueta: `${n}_${punto.etiqueta}` }); }
            catch (primero: any) {
                console.log(`  ↻ Backoffice [${n}] ${punto.etiqueta}: reintentando tras error (${String(primero?.message ?? primero).split("\n")[0].slice(0, 120)})`);
                e = await consultarEstado({ documento: getTestDocument(), grado, etiqueta: `${n}_${punto.etiqueta}` });
            }
            erroresSeguidos = 0;
            const avisos: string[] = [];
            if (!e.existe) avisos.push("el usuario aún no aparece en los reportes");
            const revisar = (campo: string, actual: string | undefined, esperado?: string) => {
                if (esperado && !Backoffice.coincide(actual ?? "", esperado)) avisos.push(`${campo}: esperado "${esperado}", reporte "${v(actual)}"`);
            };
            if (e.existe) {
                revisar("Status Decide web", e.web, punto.web);
                revisar("Módulo Conócete", e.conocete, punto.conocete);
                revisar("Módulo Explora", e.explora, punto.explora);
                revisar("Status consolidado", e.consolidado, punto.consolidado);
            }
            registros.push({
                n, etiqueta: punto.etiqueta, hora: new Date().toLocaleTimeString("es-PE"),
                consolidado: v(e.consolidado), consolidadoTov: v(e.consolidadoTov), web: v(e.web),
                conocete: v(e.conocete), explora: v(e.explora), avisos,
            });
            console.log(
                `  ▣ Backoffice [${n}] ${punto.etiqueta}: web=${v(e.web)} | consolidado=${v(e.consolidado)} | conócete=${v(e.conocete)} | explora=${v(e.explora)}` +
                (avisos.length ? `\n      ⚠ ${avisos.join("\n      ⚠ ")}` : "  ✔")
            );
            if ((e as any).captura) await world.attach((e as any).captura, "image/png");
        } catch (err: any) {
            erroresSeguidos++;
            const msg = String(err?.message ?? err).split("\n")[0];
            registros.push({ n, etiqueta: punto.etiqueta, hora: new Date().toLocaleTimeString("es-PE"), consolidado: "ERROR", consolidadoTov: "-", web: "-", conocete: "-", explora: "-", avisos: [msg] });
            console.log(`  ✘ Backoffice [${n}] ${punto.etiqueta}: ${msg}`);
            if (erroresSeguidos >= 2) { desactivado = true; console.log("  ⚠ Backoffice: 2 errores seguidos; se dejan de consultar los siguientes puntos de este escenario."); }
        }
}

if (ACTIVO) {
    Before(function ({ pickle }) {
        sinTov = /sin TOV/i.test(pickle?.name ?? "") || (pickle?.tags ?? []).some((t) => /@(egresadosintov|sintov\d?)$/i.test(t.name));
        mundo = this;
        rapida = new ConsultaRapida();
        contextoTest = undefined;
        registros = [];
        tras_datos_personales = false;
        erroresSeguidos = 0;
        desactivado = false;
    });

    AfterStep(async function ({ pickleStep, result }) {
        if (desactivado || result?.status !== Status.PASSED) return;
        const texto = pickleStep?.text ?? "";

        let punto: Punto | undefined;
        if (/ingresa sus datos personales/i.test(texto)) tras_datos_personales = true;
        else if (tras_datos_personales && /^el usuario da clic en Continuar$/i.test(texto)) {
            tras_datos_personales = false;
            punto = { paso: /./, etiqueta: "Usuario creado: selección de carrera", web: "REGISTRO - TUS PLANES - CARRERA" };
        } else punto = PUNTOS.find((p) => p.paso.test(texto));
        if (!punto) return;

        await registrarCompleto(this, punto);
    });

    // Punto de control llamado desde el código de las páginas (pantallas intermedias dentro de un mismo paso, p. ej. el medidor de emociones)
    (globalThis as any).__backofficeCheckpoint = async (etiqueta: string, web?: string, explora?: string) => {
        if (!mundo || desactivado) return;
        await registrarCompleto(mundo, { paso: /./, etiqueta, web, conocete: sinTov ? undefined : "COMPLETED", explora });
    };

    After(async function () {
        if (registros.length === 0) return;
        const doc = (() => { try { return getTestDocument(); } catch { return "sin-documento"; } })();
        const linea = (r: Registro) =>
            `${String(r.n).padStart(2)} | ${r.hora} | ${r.etiqueta} | web=${r.web} | consolidado=${r.consolidado} | tov=${r.consolidadoTov} | conócete=${r.conocete} | explora=${r.explora}` +
            (r.avisos.length ? `\n     ⚠ ${r.avisos.join("\n     ⚠ ")}` : "");
        const tabla = `Estados del backoffice durante el flujo - ${getEnvName("cert")} - ${doc}\n\n${registros.map(linea).join("\n")}\n`;

        const carpeta = path.resolve("test-result", "backoffice");
        fs.mkdirSync(carpeta, { recursive: true });
        const base = path.join(carpeta, `${getEnvName("cert")}_${doc}_checkpoints`);
        fs.writeFileSync(`${base}.txt`, tabla, "utf-8");
        fs.writeFileSync(`${base}.json`, JSON.stringify(registros, null, 2), "utf-8");
        fs.writeFileSync(`${base}.html`, resumenHtml(doc, registros), "utf-8");
        await this.attach(tabla, "text/plain");
        console.log(`\n${tabla}Guardado en ${base}.txt`);

        const conAvisos = registros.filter((r) => r.avisos.length > 0);
        if (ESTRICTO && conAvisos.length > 0) {
            throw new Error(`El backoffice no coincidió en ${conAvisos.length} punto(s):\n${conAvisos.map((r) => ` - [${r.n}] ${r.etiqueta}: ${r.avisos.join("; ")}`).join("\n")}`);
        }
    });
}

// ---------- Consulta por cada pregunta de Conócete (autoconocimiento y test) ----------
if (ACTIVO && DETALLE) {
    // Checkpoint rápido (solo Descarga TOV, ventana reutilizada) para una pregunta del test
    const checkpointPregunta = async (etiqueta: string, esperadoWeb?: string) => {
        const world = mundo;
        if (!world || desactivado || !rapida) return;
        const grado = world.grado as string | undefined;
        if (!grado) return;
        const n = registros.length + 1;
        try {
            // Si la ventana del backoffice falla (corte de red, página caída), se reabre limpia y se reintenta una vez
            let e: Awaited<ReturnType<ConsultaRapida["consultar"]>>;
            try { e = await rapida.consultar(getTestDocument(), grado, `${n}_${etiqueta}`); }
            catch (primero: any) {
                console.log(`  ↻ Backoffice [${n}] ${etiqueta}: reintentando tras error (${String(primero?.message ?? primero).split("\n")[0].slice(0, 120)})`);
                e = await rapida.consultar(getTestDocument(), grado, `${n}_${etiqueta}`);
            }
            erroresSeguidos = 0;
            const avisos: string[] = [];
            if (!e.existe) avisos.push("el usuario aún no aparece en el reporte");
            else {
                if (esperadoWeb && !Backoffice.coincide(e.web ?? "", esperadoWeb)) avisos.push(`Status Decide web: esperado "${esperadoWeb}", reporte "${v(e.web)}"`);
                if (e.conocete !== undefined && !Backoffice.coincide(e.conocete, "IN_PROGRESS")) avisos.push(`Módulo Conócete: esperado "IN_PROGRESS", reporte "${v(e.conocete)}"`);
                if (e.explora !== undefined && !Backoffice.coincide(e.explora, "NEW")) avisos.push(`Módulo Explora: esperado "NEW", reporte "${v(e.explora)}"`);
            }
            registros.push({ n, etiqueta, hora: new Date().toLocaleTimeString("es-PE"), consolidado: v(e.consolidado), consolidadoTov: v(e.consolidadoTov), web: v(e.web), conocete: v(e.conocete), explora: v(e.explora), avisos });
            console.log(`  ▣ Backoffice [${n}] ${etiqueta}: web=${v(e.web)} | consolidado=${v(e.consolidado)} | tov=${v(e.consolidadoTov)} | conócete=${v(e.conocete)} | explora=${v(e.explora)}${avisos.length ? `\n      ⚠ ${avisos.join("\n      ⚠ ")}` : "  ✔"}`);
        } catch (err: any) {
            erroresSeguidos++;
            const msg = String(err?.message ?? err).split("\n")[0];
            registros.push({ n, etiqueta, hora: new Date().toLocaleTimeString("es-PE"), consolidado: "ERROR", consolidadoTov: "-", web: "-", conocete: "-", explora: "-", avisos: [msg] });
            console.log(`  ✘ Backoffice [${n}] ${etiqueta}: ${msg}`);
            if (erroresSeguidos >= 2) { desactivado = true; console.log("  ⚠ Backoffice: 2 errores seguidos; se dejan de consultar los siguientes puntos de este escenario."); }
        }
    };

    const parchear = (proto: any, metodo: string, envolver: (orig: (...a: any[]) => Promise<any>) => (...a: any[]) => Promise<any>) => {
        const orig = proto[metodo];
        if (typeof orig !== "function" || orig.__backoffice) return;
        const nuevo: any = envolver(orig);
        nuevo.__backoffice = true;
        proto[metodo] = nuevo;
    };

    // Las 3 preguntas de autoconocimiento: se responden de a una y después de cada una se consulta (ambos reportes)
    parchear(RegistroMasTov.prototype, "responderPreguntasAbiertas", (orig) =>
        async function (this: any, respuestas: string[], ...resto: any[]) {
            for (let i = 0; i < respuestas.length; i++) {
                await orig.call(this, [respuestas[i]], ...resto);
                if (!mundo || desactivado || !mundo.grado) continue;
                const web = respuestas.length === 3 ? ["CONOCETE - EXPLORA TU PRESENTE", "CONOCETE - EXPLORA TU FUTURO", "TEST_VOCACIONAL_HOME_*"][i] : undefined;
                await registrarCompleto(mundo, { paso: /./, etiqueta: `Pregunta ${i + 1} de autoconocimiento respondida`, web, conocete: "IN_PROGRESS" });
            }
        }
    );

    // Test: cada test marca su bloque (BigFive = 1, Riasec = 2, Vocare = 3) y cada pregunta cuenta una consulta
    const marcarTest = (proto: any, metodo: string, test: string, bloque: number) =>
        parchear(proto, metodo, (orig) =>
            async function (this: any, ...args: any[]) {
                contextoTest = { test, bloque, n: 0 };
                try { return await orig.apply(this, args); } finally { contextoTest = undefined; }
            }
        );
    marcarTest(RealizaTOVBigFive.prototype, "responderPersonalidad", "BigFive", 1);
    marcarTest(RealizaTOVRiasec.prototype, "responderIntereses", "Riasec", 2);
    marcarTest(RealizaTOVVocare.prototype, "responderHabilidades", "Vocare", 3);

    // Cada pregunta del test llama a world.capturarPregunta: se engancha ahí (aunque EVIDENCIA_PREGUNTAS=no)
    const descriptor = Object.getOwnPropertyDescriptor(CustomWorld.prototype, "capturarPregunta");
    if (descriptor?.get) {
        Object.defineProperty(CustomWorld.prototype, "capturarPregunta", {
            configurable: true,
            get(this: any) {
                const original = descriptor.get!.call(this) as (() => Promise<void>) | undefined;
                return async () => {
                    await original?.();
                    const ctx = contextoTest;
                    if (!ctx) return;
                    ctx.n++;
                    const quinto = this.esQuinto ? "5TO" : "4TO";
                    // El reporte muestra la pantalla donde está el usuario: después de responder la pregunta n ya está en la n+1
                    // (o en el primer número del bloque siguiente / pantalla final). Se acepta también la n por el retraso al guardar.
                    const TOTAL: Record<number, number> = { 1: 25, 2: 45, 3: 43 };
                    const actual = `TEST_VOCACIONAL_${quinto}_BLOCK_${ctx.bloque}_NUMBER_${ctx.n}`;
                    let siguiente: string;
                    if (ctx.n < TOTAL[ctx.bloque]) siguiente = `TEST_VOCACIONAL_${quinto}_BLOCK_${ctx.bloque}_NUMBER_${ctx.n + 1}`;
                    else if (ctx.bloque < 3) siguiente = `TEST_VOCACIONAL_${quinto}_BLOCK_${ctx.bloque + 1}_NUMBER_1`;
                    else siguiente = "TEST_VOCACIONAL_SUPERPODERES|TEST_VOCACIONAL_TAMBOR";
                    await checkpointPregunta(`${ctx.test} pregunta ${ctx.n}`, `${siguiente}|${actual}`);
                };
            },
        });
    }

    After(async function () {
        await rapida?.cerrar();
        rapida = undefined;
    });
}
