const MANIFESTS = new Set([
  "frontend/package.json",
  "backend/requirements.txt",
  "backend/requirements-dev.txt",
]);
const LOCKFILE = "frontend/bun.lock";
const VERSION = /(?<![\w.])(\d+)(?:\.\d+){1,2}(?![\w.+-])/;

// Maps each changed line, with its version masked, to the major it uses.
function readMajors(lines) {
  return new Map(lines.map((line) => {
    const text = line.slice(1).trim();
    return [text.replace(VERSION, "X"), text.match(VERSION)?.[1]];
  }));
}

function checkManifest({ filename, patch }) {
  const lines = patch.split("\n");
  const before = readMajors(lines.filter((line) => line.startsWith("-")));
  const after = readMajors(lines.filter((line) => line.startsWith("+")));
  return [...new Set([...before.keys(), ...after.keys()])].flatMap((dependency) => {
    const from = before.get(dependency);
    const to = after.get(dependency);
    if (!from || !to) return [`${filename}: not a plain version bump: ${dependency}`];
    return from === to ? [] : [`${filename}: major update ${from} -> ${to}: ${dependency}`];
  });
}

// Returns the reasons a Dependabot PR needs a human. Empty means safe to merge.
export function findBlockers(files) {
  const manifests = files.filter(({ filename }) => MANIFESTS.has(filename));
  if (!manifests.length) return ["no dependency manifest changed"];
  return files.flatMap((file) => {
    if (file.status !== "modified") return [`${file.filename}: ${file.status}`];
    if (file.filename === LOCKFILE) return [];
    if (!MANIFESTS.has(file.filename)) return [`${file.filename}: needs manual review`];
    return file.patch ? checkManifest(file) : [`${file.filename}: diff unavailable`];
  });
}

if (import.meta.main) {
  const blockers = findBlockers(await Bun.stdin.json());
  for (const blocker of blockers) console.log(blocker);
  process.exitCode = blockers.length ? 1 : 0;
}
