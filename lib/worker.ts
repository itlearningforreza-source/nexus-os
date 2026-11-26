import { processDueJobs } from "./jobs";

async function main() {
  const once = process.argv.includes("--once");
  if (once) {
    const processed = await processDueJobs();
    console.log(JSON.stringify({ processed }));
    return;
  }
  for (;;) {
    const processed = await processDueJobs();
    await new Promise((resolve) => setTimeout(resolve, processed > 0 ? 250 : 1000));
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
