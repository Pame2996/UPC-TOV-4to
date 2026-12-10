import { BeforeAll, Before, After, AfterAll, Status, ITestCaseHookParameter, setDefaultTimeout } from "@cucumber/cucumber";
import { chromium, webkit , Browser, BrowserContext, Page } from "@playwright/test";
import { pageFixture } from './pageFixture';
import fs from "fs";
// Import con efecto: registra el World personalizado (con solo el import de tipos, TypeScript lo elimina)
import "./world";
import type { CustomWorld } from "./world";
import { pantallaDesdeUrl, flujoDesdeUri } from "../helper/evidencias";

let browser: Browser;
let context: BrowserContext;
let page: Page;

//setDefaultTimeout(90000);
// Con el backoffice por pregunta (BACKOFFICE_AUTO=si) los pasos del test duran mucho más (cada pregunta descarga los reportes): 20 min por paso
setDefaultTimeout((process.env.BACKOFFICE_AUTO || "").toLowerCase() === "si" && (process.env.BACKOFFICE_DETALLE || "").toLowerCase() !== "no" ? 1200000 : Number(process.env.STEP_TIMEOUT_MS || 600000));

BeforeAll(async function () {
  // En CI (GitHub Actions setea CI=true automáticamente) no hay pantalla disponible,
  // así que corre headless ahí; localmente se sigue viendo el navegador como siempre.
  browser = await chromium.launch({ headless: !!process.env.CI });
  //browser = await webkit.launch({headless:false});
});

Before(async function (this: CustomWorld, { pickle }: ITestCaseHookParameter) {
  // El flujo sale del feature que se está ejecutando (login, registro, registromastov...)
  this.evidencias.fijar("flujo", flujoDesdeUri(pickle.uri));
  context = await browser.newContext({
    //viewport: { width: 1600, height: 900 },
    viewport:{width: 1280, height: 800},
    deviceScaleFactor: 1
  });

  page = await context.newPage();
  page.setDefaultTimeout(60000);
  page.setDefaultNavigationTimeout(80000);
  pageFixture.page = page; // ya sin ts-ignore, porque page está tipado

  const mundo = this as any; // (this.context no está tipado en el World; se conserva el comportamiento original)
  if (mundo.context) {
        await mundo.context.clearCookies();
        await mundo.context.clearPermissions();
  }
});

After(async function (this: CustomWorld, { result }: ITestCaseHookParameter) {
  if (result?.status === Status.FAILED) {
    try {
      const image = await this.evidencias.capturar(pageFixture.page, `ERROR_${pantallaDesdeUrl(pageFixture.page.url())}`);
      await this.attach(image, "image/png");
    } catch (error) {
      console.error("No se pudo capturar la evidencia del error:", error);
    }
  }
  this.evidencias.cerrar();
  //await page.close();
  //await context.close();
  //await page.pause();
});

// Ya no se toma una captura por cada paso: cada step captura (this.capturarPantalla) solo cuando el valor
// ya está seleccionado o ingresado, antes de continuar. En caso de error, el hook After guarda la captura ERROR_*.

AfterAll(async function () {
  //await browser.close();
});