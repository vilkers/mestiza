import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { webcrypto } from "node:crypto";

const [source, outputDirectory] = process.argv.slice(2);
const password = process.env.MESTIZA_PROPOSTA_SENHA?.trim();
if (!source || !outputDirectory || !password) {
  throw new Error("Informe o JSON de origem, a pasta de saída e MESTIZA_PROPOSTA_SENHA.");
}
const proposal = JSON.parse(await readFile(source, "utf8"));
const sourceDir = dirname(resolve(source));

function inlineAsset(path, mime) {
  return readFile(resolve(sourceDir, path)).then(bytes => `data:${mime};base64,${bytes.toString("base64")}`);
}

for (const study of proposal.studies ?? []) {
  study.gif = await inlineAsset(study.gif, "image/gif");
  if (study.poster) study.poster = await inlineAsset(study.poster, "image/jpeg");
}

const salt = webcrypto.getRandomValues(new Uint8Array(16));
const iv = webcrypto.getRandomValues(new Uint8Array(12));
const encoder = new TextEncoder();
const material = await webcrypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveKey"]);
const key = await webcrypto.subtle.deriveKey(
  { name: "PBKDF2", hash: "SHA-256", salt, iterations: 600000 },
  material,
  { name: "AES-GCM", length: 256 },
  false,
  ["encrypt"]
);
const ciphertext = await webcrypto.subtle.encrypt(
  { name: "AES-GCM", iv }, key, encoder.encode(JSON.stringify(proposal))
);
const toBase64 = value => Buffer.from(value).toString("base64");
await mkdir(outputDirectory, { recursive: true });
await writeFile(resolve(outputDirectory, "proposta.json"), JSON.stringify({
  salt: toBase64(salt), iv: toBase64(iv), data: toBase64(ciphertext)
}));
await copyFile(new URL("./modelo-proposta.html", import.meta.url), resolve(outputDirectory, "index.html"));
