// Genera la entrada `usuario:sal:hash` para OPENCUT_AUTH_USERS.
// Uso: node scripts/hash-password.mjs <usuario>   (la contraseña se lee de OPENCUT_PASSWORD
// o, si no está, se genera una al azar y se muestra).
import { randomBytes, scryptSync } from "node:crypto";

const username = (process.argv[2] ?? "").trim().toLowerCase();
if (!/^[a-z0-9._@-]{1,64}$/.test(username)) {
	console.error("Uso: node scripts/hash-password.mjs <usuario>  (letras, números, . _ @ -)");
	process.exit(1);
}
const password = process.env.OPENCUT_PASSWORD || randomBytes(12).toString("base64url");
const salt = randomBytes(16);
const hash = scryptSync(password, salt, 64);
if (!process.env.OPENCUT_PASSWORD) console.log(`Contraseña: ${password}`);
console.log(`${username}:${salt.toString("hex")}:${hash.toString("hex")}`);
