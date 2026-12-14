import { execFileSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
const files = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" })
  .split("\0")
  .filter(Boolean);
const patterns = [
  /AIza[\w-]{30,}/,
  /gh[pousr]_[A-Za-z0-9]{30,}/,
  /github_pat_[A-Za-z0-9_]{40,}/,
  /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
  /sk-(?:proj-)?[A-Za-z0-9_-]{40,}/,
];
const failed = [];
for (const file of files) {
  if (statSync(file).size > 2_000_000) continue;
  const text = readFileSync(file, "utf8");
  if (patterns.some((p) => p.test(text))) failed.push(file);
}
if (failed.length) {
  console.error("Possible embedded secrets in: " + failed.join(", "));
  process.exit(1);
}
console.log(
  `PASS: targeted secret patterns checked in ${files.length} tracked files. This does not replace provider-side secret protection.`,
);
