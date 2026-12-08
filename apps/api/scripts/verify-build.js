import { readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const PLACEHOLDER_SECRET = "build-verification-placeholder-secret";

process.env.DATABASE_URL ??= "postgresql://build:build@localhost:5432/build";
process.env.JWT_SECRET ??= PLACEHOLDER_SECRET;
process.env.CREDENTIAL_NUMBER_SECRET ??= PLACEHOLDER_SECRET;

const srcDir = fileURLToPath(new URL("../src/", import.meta.url));
const ENTRYPOINTS_WITH_SIDE_EFFECTS = new Set(["server.js"]);

const isLoadableModule = (file) =>
  file.endsWith(".js") &&
  !file.split(path.sep).includes("__tests__") &&
  !ENTRYPOINTS_WITH_SIDE_EFFECTS.has(file);

const modules = (await readdir(srcDir, { recursive: true })).filter(isLoadableModule).sort();

for (const file of modules) {
  try {
    await import(pathToFileURL(path.join(srcDir, file)).href);
  } catch (error) {
    console.error(`Falha ao carregar src/${file}`);
    throw error;
  }
}

console.log(`Build verificado: ${modules.length} módulos da API carregados sem erros.`);
process.exit(0);
