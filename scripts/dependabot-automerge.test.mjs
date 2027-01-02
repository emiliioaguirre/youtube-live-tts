import { describe, expect, test } from "bun:test";
import { findBlockers } from "./dependabot-automerge.mjs";

const file = (filename, patch, status = "modified") => ({ filename, patch, status });
const npm = (patch) => file("frontend/package.json", patch);
const pip = (patch) => file("backend/requirements.txt", patch);
const lock = file("frontend/bun.lock", undefined);

describe("Dependabot automerge", () => {
  test("accepts minor and patch updates across npm and pip", () => {
    expect(findBlockers([
      lock,
      npm('@@ -1,2 +1,2 @@\n-    "next": "16.5.1",\n-    "zustand": "^5.1.0"\n+    "next": "16.5.3",\n+    "zustand": "^5.2.0"'),
      pip("@@ -1 +1 @@\n-elevenlabs>=2.82.0,<3.0.0\n+elevenlabs>=2.86.0,<3.0.0"),
    ])).toEqual([]);
  });

  test("blocks a major update mixed with safe ones", () => {
    const blockers = findBlockers([
      npm('-    "clsx": "^2.1.1",\n-    "eslint": "^9.39.5",\n+    "clsx": "^2.1.2",\n+    "eslint": "^10.14.0",'),
    ]);
    expect(blockers).toHaveLength(1);
    expect(blockers[0]).toContain("major update 9 -> 10");
  });

  test("blocks a pip major update that raises the version cap", () => {
    expect(findBlockers([
      pip("-elevenlabs>=2.86.0,<3.0.0\n+elevenlabs>=3.0.0,<4.0.0"),
    ])).not.toEqual([]);
  });

  test("blocks added packages, renamed packages, script edits and prereleases", () => {
    for (const patch of [
      '+    "left-pad": "^1.3.0",',
      '-    "typescript": "^5.9.3"\n+    "typescript": "npm:other@^5.9.4"',
      '-    "build": "next build",\n+    "build": "curl example.com",',
      '-    "next": "16.5.1",\n+    "next": "16.6.0-canary.1",',
    ]) expect(findBlockers([npm(patch)])).not.toEqual([]);
  });

  test("blocks workflow changes, unexpected files and missing evidence", () => {
    const safe = npm('-    "next": "16.5.1",\n+    "next": "16.5.3",');
    expect(findBlockers([safe])).toEqual([]);
    expect(findBlockers([safe, file(".github/workflows/ci.yml", "-a@v1.1\n+a@v1.2")])).not.toEqual([]);
    expect(findBlockers([safe, file("backend/main.py", "+x", "added")])).not.toEqual([]);
    expect(findBlockers([npm(undefined)])).not.toEqual([]);
    expect(findBlockers([lock])).not.toEqual([]);
    expect(findBlockers([])).not.toEqual([]);
  });
});
