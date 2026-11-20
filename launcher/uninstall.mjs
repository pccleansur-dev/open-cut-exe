// Desinstalador de OpenCut para Windows.
// Quita los accesos directos y la app. Tus proyectos (carpeta "profile") se CONSERVAN,
// salvo que se indique --borrar-datos.
import { spawnSync } from "node:child_process";
import { rmSync } from "node:fs";
import { join } from "node:path";
import { installPaths, isHealthy } from "./common.mjs";

const deleteData = process.argv.includes("--borrar-datos");

if (await isHealthy()) {
	console.error("OpenCut está abierto. Ciérralo y vuelve a ejecutar el desinstalador.");
	process.exit(1);
}

function folder(name) {
	const result = spawnSync(
		"powershell.exe",
		["-NoProfile", "-Command", `[Environment]::GetFolderPath('${name}')`],
		{ encoding: "utf8", windowsHide: true },
	);
	return result.stdout.trim();
}

const paths = installPaths();
const testDir = process.env.OPENCUT_SHORTCUTS_DIR;
const links = testDir
	? [join(testDir, "OpenCut-escritorio.lnk"), join(testDir, "OpenCut-inicio.lnk")]
	: [join(folder("Desktop"), "OpenCut.lnk"), join(folder("Programs"), "OpenCut.lnk")];
for (const link of links) rmSync(link, { force: true });

rmSync(paths.versions, { recursive: true, force: true });
rmSync(paths.logs, { recursive: true, force: true });
rmSync(paths.current, { force: true });
rmSync(paths.updateState, { force: true });
if (deleteData) rmSync(paths.profile, { recursive: true, force: true });
// La carpeta del lanzador incluye este mismo script: se borra al final.
rmSync(paths.launcher, { recursive: true, force: true });

console.log("OpenCut se desinstaló.");
console.log(
	deleteData
		? "También se borraron tus proyectos."
		: `Tus proyectos se conservaron en ${paths.profile}. Para borrarlos, bórrala a mano o usa --borrar-datos.`,
);
