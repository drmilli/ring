// Compresses the ring GLBs in public/models in place with gltfpack (meshopt).
// Positions and UVs stay as floats (the viewer measures engraving areas from them),
// and UVs keep 16-bit precision: brushed metal takes its streak direction from UV
// differences between neighbouring vertices, and coarser UVs show up as noise.
// Unused attributes (UVs on untextured engraving areas), node names, materials and the Ring node's extras (capabilities) are kept.
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = join(import.meta.dirname, "..", "public", "models");
const tmp = mkdtempSync(join(tmpdir(), "glb-"));
const files = process.argv.slice(2).length ? process.argv.slice(2) : readdirSync(dir).filter(f => f.endsWith(".glb"));

for (const name of files) {
  const src = join(dir, name);
  const out = join(tmp, name);
  const before = statSync(src).size;
  execFileSync("npx", ["gltfpack", "-i", src, "-o", out, "-cc", "-kn", "-km", "-ke", "-kv", "-vpf", "-vtf", "-vt", "16", "-vn", "12"], { stdio: "inherit" });
  copyFileSync(out, src); // a rename fails across disks
  console.log(`${name}: ${(before / 1e6).toFixed(2)} MB -> ${(statSync(src).size / 1e6).toFixed(2)} MB`);
}
rmSync(tmp, { recursive: true, force: true });
