import { access, appendFile, copyFile, readFile } from "node:fs/promises";

const examplePath = new URL("../.env.example", import.meta.url);
const environmentPath = new URL("../.env", import.meta.url);

try {
  await access(environmentPath);
} catch {
  await copyFile(examplePath, environmentPath);
  console.log("Created .env from .env.example");
  process.exit(0);
}

const [example, environment] = await Promise.all([
  readFile(examplePath, "utf8"),
  readFile(environmentPath, "utf8"),
]);
const existingKeys = new Set(
  environment
    .split(/\r?\n/u)
    .map((line) => line.match(/^([A-Z][A-Z0-9_]*)=/u)?.[1])
    .filter(Boolean),
);
const missingLines = example.split(/\r?\n/u).filter((line) => {
  const key = line.match(/^([A-Z][A-Z0-9_]*)=/u)?.[1];
  return key && !existingKeys.has(key);
});

if (missingLines.length === 0) {
  console.log(".env already contains every key from .env.example");
} else {
  await appendFile(
    environmentPath,
    `\n# Added automatically from .env.example\n${missingLines.join("\n")}\n`,
    "utf8",
  );
  console.log(`Added ${missingLines.length} missing environment keys to .env`);
}
