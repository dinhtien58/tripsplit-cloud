import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve, join } from "node:path";
const root = resolve(import.meta.dirname, ".."),
  data = mkdtempSync(join(tmpdir(), "tripsplit-browser-"));
mkdirSync(join(root,'.tools'),{recursive:true});
writeFileSync(join(root,'.tools/browser-data.json'),JSON.stringify({data}));
const server = spawn(
  process.env.DOTNET_EXE || "dotnet",
  [
    process.env.TRIPSPLIT_WEB_DLL || resolve(root, "src/TripSplit.Web/bin/Debug/net10.0/TripSplit.Web.dll"),
    "--urls",
    "http://127.0.0.1:5199",
  ],
  {
    cwd: resolve(root, "src/TripSplit.Web"),
    env: {
      ...process.env,
      DataDirectory: data,
      ASPNETCORE_ENVIRONMENT: "Development",
      Ai__ApiKey: "",
      GoogleMaps__EnablePaidApi: "false",
      GoogleMaps__ServerApiKey: "",
      GoogleMaps__BrowserApiKey: "",
      Mqtt__Enabled: "false",
      Logging__LogLevel__Default: "Warning",
    },
    stdio: "inherit",
  },
);
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => server.kill());
server.on("exit", (code) => {
  if (data.startsWith(resolve(tmpdir())) && data.includes("tripsplit-browser-"))
    rmSync(data, { recursive: true, force: true });
  process.exit(code || 0);
});
