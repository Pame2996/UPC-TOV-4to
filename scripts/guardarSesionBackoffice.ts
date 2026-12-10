import { chromium } from "@playwright/test";
import fs from "fs";
import path from "path";
import { getBaseUrl, getEnvName } from "../src/tests/utils/config";

// Inicio de sesión MANUAL del backoffice (SSO + aprobación en el celular). Se hace una sola vez:
// el navegador se abre visible, tú inicias sesión y apruebas en tu celular; al llegar al backoffice
// se guarda la sesión en auth/backoffice.<ambiente>.json y las pruebas la reutilizan.
// Uso:  set TEST_ENV=cert  &&  npx ts-node scripts/guardarSesionBackoffice.ts
// El archivo de sesión equivale a una llave de acceso: está en .gitignore, no lo compartas.

(async () => {
    const env = getEnvName("cert");
    const base = getBaseUrl("cert");
    const destino = path.resolve("auth", `backoffice.${env}.json`);
    fs.mkdirSync(path.dirname(destino), { recursive: true });

    const browser = await chromium.launch({ headless: false });
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await context.newPage();
    await page.goto(`${base}/backoffice-prospeccion/iniciar-sesion`);
    // Si la pantalla tiene un botón para iniciar sesión, se pulsa para llegar al SSO (si no lo encuentra, lo pulsas tú)
    await page.getByRole("button", { name: /iniciar sesi[oó]n|ingresar|continuar/i }).first().click({ timeout: 8000 }).catch(() => {});
    console.log(`\nInicia sesión en el navegador que se abrió (ambiente ${env}) y aprueba en tu celular.`);
    console.log("Tienes 5 minutos. No cierres el navegador: se cerrará solo al guardar la sesión.\n");

    await page.waitForURL((url) => url.href.startsWith(base) && url.pathname.includes("backoffice-prospeccion") && !url.pathname.includes("iniciar-sesion"), { timeout: 300000 });
    await page.getByText("Descarga TOV").first().waitFor({ state: "visible", timeout: 60000 });

    await context.storageState({ path: destino });
    console.log(`✔ Sesión guardada en ${destino}`);
    await browser.close();
})().catch((e) => {
    console.error("No se pudo guardar la sesión:", e.message);
    process.exit(1);
});
