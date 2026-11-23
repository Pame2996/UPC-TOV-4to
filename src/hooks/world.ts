import { World, IWorldOptions, setWorldConstructor } from "@cucumber/cucumber";
import { Evidencias } from "../helper/evidencias";
import { pageFixture } from "./pageFixture";

// Estado compartido entre steps de un mismo escenario (en vez de variables globales por archivo).
export class CustomWorld extends World {
    // true si el usuario está en 5to (hace BigFive); lo definen los steps de login / registro
    esQuinto?: boolean;
    // grado del usuario: "4to" | "5to" | "egresado" (lo fija el step de selección de grado)
    grado?: string;
    // capturas de evidencia del escenario, nombradas con el documento usado
    readonly evidencias = new Evidencias();

    // Captura de pantalla completa de la pantalla actual. Los steps se la pasan a las páginas como callback
    // para tomar la evidencia justo después de elegir la respuesta y antes de continuar (las páginas no conocen evidencias).
    readonly capturarPantalla = async (): Promise<void> => {
        await this.evidencias.capturar(pageFixture.page);
    };

    // Callback para las preguntas del TOV (113 pantallas): se puede desactivar con EVIDENCIA_PREGUNTAS=no
    get capturarPregunta(): (() => Promise<void>) | undefined {
        return (process.env.EVIDENCIA_PREGUNTAS || "").toLowerCase() === "no" ? undefined : this.capturarPantalla;
    }

    constructor(options: IWorldOptions) {
        super(options);
    }
}

setWorldConstructor(CustomWorld);
