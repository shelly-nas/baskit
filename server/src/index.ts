import { config } from "./config";
import { createApp } from "./app";
import { runMigrations } from "./context/migrations";

async function main(): Promise<void> {
  await runMigrations();
  createApp().listen(config.port, () => {
    console.log(`Baskit server listening on port ${config.port}`);
  });
  // Push notifications are paused: Baskit tells news in the app first (badges
  // on the tabs). notifications/ stays for when push comes back.
}

main().catch((error) => {
  console.error("Baskit server failed to start:", error);
  process.exit(1);
});
