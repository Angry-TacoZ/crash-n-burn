import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { spawnSync } from "node:child_process";

// Vite 8 records the actual port here, including when the preferred port is busy.
const locks = "node_modules/.vite/lock";
async function reopenGarage() {
  const files = await readdir(locks).catch(() => []);
  for (const file of files.filter((name) => name.endsWith(".json"))) {
    let url;
    try {
      const record = JSON.parse(await readFile(path.join(locks, file), "utf8"));
      if (record.command !== "dev" || path.resolve(record.root) !== process.cwd()) continue;
      url = new URL(record.urls.local[0]);
      if (url.protocol !== "http:" || !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) continue;
      const response = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(1500) });
      if (!response.ok || !(await response.text()).includes('id="race-view"')) continue;
    } catch {
      continue;
    }
    console.log("Opening the running race garage at " + url.href);
    if (process.env.BROWSER !== "none") {
      const opened = spawnSync("rundll32.exe", ["url.dll,FileProtocolHandler", url.href], { windowsHide: true });
      if (opened.error) throw opened.error;
      if (opened.status !== 0) throw new Error("Windows could not open " + url.href);
    }
    return true;
  }
  return false;
}

if (!(await reopenGarage())) {
  const server = spawnSync(process.execPath, [
    "node_modules/vite/bin/vite.js", "--host", "127.0.0.1", "--port", "4317", "--open",
  ], { stdio: "inherit" });
  if (server.error) throw server.error;
  // Simultaneous launches can both check before the first server is listening.
  if (server.status && !(await reopenGarage())) process.exitCode = server.status;
}
