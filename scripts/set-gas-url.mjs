#!/usr/bin/env node
/**
 * Mengganti DEFAULT_WEB_APP_URL di frontend-src/shared/runtime.js dan membangun ulang seluruh 27 file HTML.
 * Pemakaian: node scripts/set-gas-url.mjs "https://script.google.com/macros/s/AKfycb.../exec"
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const newUrl = (process.argv[2] || "").trim();

if (!/^https:\/\/script\.google\.com\/(macros\/s|a\/macros\/[^/]+\/s)\/[A-Za-z0-9_-]+\/(exec|dev)$/i.test(newUrl)) {
  console.error("Error: Berikan URL Web App Apps Script yang valid (berakhiran /exec).");
  console.error('Contoh: node scripts/set-gas-url.mjs "https://script.google.com/macros/s/AKfycb.../exec"');
  process.exit(1);
}

const runtimePath = path.join(ROOT, "frontend-src", "shared", "runtime.js");
const src = fs.readFileSync(runtimePath, "utf8");
const updated = src.replace(/DEFAULT_WEB_APP_URL:\s*"[^"]*"/, `DEFAULT_WEB_APP_URL: "${newUrl}"`);
if (src === updated) {
  console.warn("Peringatan: DEFAULT_WEB_APP_URL sudah sama atau tidak ditemukan.");
}
fs.writeFileSync(runtimePath, updated, "utf8");
console.log("DEFAULT_WEB_APP_URL diperbarui ->", newUrl);

execFileSync(process.execPath, [path.join(__dirname, "build-frontend.mjs")], { stdio: "inherit" });
