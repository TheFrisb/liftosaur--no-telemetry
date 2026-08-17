import fs from "fs";
import path from "path";
import { Exercise_allExpanded } from "../src/models/exercise";
import { ExerciseImageUtils_url } from "../src/models/exerciseImage";

// Run this ONCE, online, on the build machine. It mirrors every built-in exercise image into
// assets/exerciseImages/ so the release APK ships them and a never-online install still renders
// them. scripts/generate-bundled-exercise-images.ts then turns the directory into a require() map.
const HOST = "https://www.liftosaur.com";
const outputDir = path.resolve(__dirname, "../assets/exerciseImages");
const CONCURRENCY = 8;

function localNameFor(remotePath: string): string {
  return remotePath.replace(/^\/externalimages\/exercises\//, "").replace(/\//g, "__");
}

async function download(remotePath: string): Promise<"ok" | "skipped" | "failed"> {
  const target = path.join(outputDir, localNameFor(remotePath));
  if (fs.existsSync(target) && fs.statSync(target).size > 0) {
    return "skipped";
  }
  try {
    const response = await fetch(`${HOST}${remotePath}`);
    if (!response.ok) {
      console.warn(`  ! ${response.status} ${remotePath}`);
      return "failed";
    }
    fs.writeFileSync(target, Buffer.from(await response.arrayBuffer()));
    return "ok";
  } catch (e) {
    console.warn(`  ! ${remotePath}: ${e instanceof Error ? e.message : String(e)}`);
    return "failed";
  }
}

async function main(): Promise<void> {
  fs.mkdirSync(outputDir, { recursive: true });
  const paths = new Set<string>();
  for (const exercise of Exercise_allExpanded({})) {
    for (const size of ["small", "large"] as const) {
      const url = ExerciseImageUtils_url({ id: exercise.id, equipment: exercise.equipment }, size);
      if (url != null && url.startsWith("/externalimages/")) {
        paths.add(url);
      }
    }
  }
  const all = Array.from(paths).sort();
  console.log(`Downloading ${all.length} exercise images into assets/exerciseImages/`);

  const counts = { ok: 0, skipped: 0, failed: 0 };
  let cursor = 0;
  async function worker(): Promise<void> {
    while (cursor < all.length) {
      const index = cursor;
      cursor += 1;
      counts[await download(all[index])] += 1;
      const done = counts.ok + counts.skipped + counts.failed;
      if (done % 50 === 0) {
        console.log(`  ${done}/${all.length}`);
      }
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));

  console.log(`✓ ${counts.ok} downloaded, ${counts.skipped} already present, ${counts.failed} failed`);
  if (counts.failed > 0) {
    process.exitCode = 1;
  }
}

main();
