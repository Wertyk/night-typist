// Unlike the night CLI, Ctrl+C here must not request a graceful Omega drain.
process.once("SIGINT", () => process.kill(process.pid, "SIGKILL"));
try {
  if (Number.parseInt(process.versions.node, 10) < 26)
    throw new Error("Install Node.js 26 or newer (nvm install 26).");
  const { judge } = await import("./judge-run.ts");
  process.exitCode = await judge(process.argv.slice(2));
} catch (error) {
  console.error(error instanceof Error ? error.message : "Judge replay failed");
  process.exitCode = 1;
}
