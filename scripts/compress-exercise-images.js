 
// Re-encodes the mirrored exercise art as palette PNGs. The originals are 24-bit and average ~215KB
// for the large variant; palette encoding cuts that by roughly two thirds with no visible loss on
// flat-shaded line art, which is what these are. Idempotent: a file that would not get smaller is
// left alone, so re-running is a no-op.
const sharp = require("sharp");
const fs = require("fs");
const path = require("path");

const dir = path.resolve(__dirname, "../assets/exerciseImages");
const CONCURRENCY = 8;

async function main() {
  if (!fs.existsSync(dir)) {
    console.error(`Missing ${dir}. Run scripts/download-exercise-images.ts first.`);
    process.exitCode = 1;
    return;
  }
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".png"));
  let before = 0;
  let after = 0;
  let failed = 0;
  let cursor = 0;

  async function worker() {
    while (cursor < files.length) {
      const index = cursor;
      cursor += 1;
      const file = path.join(dir, files[index]);
      try {
        const original = fs.statSync(file).size;
        const buf = await sharp(file).png({ palette: true, quality: 80, effort: 7 }).toBuffer();
        before += original;
        if (buf.length < original) {
          fs.writeFileSync(file, buf);
          after += buf.length;
        } else {
          after += original;
        }
      } catch (e) {
        failed += 1;
        console.warn(`  ! ${files[index]}: ${e.message}`);
      }
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
  const mb = (n) => (n / 1048576).toFixed(1);
  console.log(`✓ ${files.length} images: ${mb(before)}MB -> ${mb(after)}MB (${failed} failed)`);
}

main();
