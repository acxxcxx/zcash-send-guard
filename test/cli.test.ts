import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";

// The CLI as npm installs it: the compiled CommonJS file named in package.json "bin".
const root = fileURLToPath(new URL("..", import.meta.url));
const pkg = JSON.parse(readFileSync(root + "package.json", "utf8"));
const bin = root + pkg.bin["zcash-send-guard"];
const T1 = "t1V9mnyk5Z5cTNMCkLbaDwSskgJZucTLdgW";

test("cli: package.json bin is a compiled .js file with a node shebang", () => {
  assert.match(pkg.bin["zcash-send-guard"], /\.js$/);
  assert.match(readFileSync(bin, "utf8"), /^#!\/usr\/bin\/env node/);
});

test("cli: --json prints the verdict for the given funds", () => {
  const out = execFileSync(process.execPath, [bin, T1, "--funds", "transparent", "--height", "3700000", "--json"], { encoding: "utf8" });
  assert.equal(JSON.parse(out).verdict, "pay_public");
});

test("cli: without --funds it prints one verdict per funding pool", () => {
  const out = execFileSync(process.execPath, [bin, T1, "--height", "3700000", "--json"], { encoding: "utf8" });
  assert.deepEqual(Object.keys(JSON.parse(out)).sort(), ["ironwood", "sapling", "transparent"]);
});

test("cli: no address exits with status 2 and usage", () => {
  assert.throws(() => execFileSync(process.execPath, [bin], { encoding: "utf8", stdio: "pipe" }), (e: { status: number }) => e.status === 2);
});

test("cli: --funds coinbase applies the block-reward rules", () => {
  const out = execFileSync(process.execPath, [bin, T1, "--funds", "coinbase", "--height", "3700000", "--json"], { encoding: "utf8" });
  const v = JSON.parse(out);
  assert.equal(v.verdict, "pay_public");
  assert.match(v.message, /shield/i);
});

test("cli: the usage line lists every funding option", () => {
  try { execFileSync(process.execPath, [bin], { encoding: "utf8", stdio: "pipe" }); } catch (e) {
    assert.match(String((e as { stderr: string }).stderr), /transparent\|sapling\|ironwood\|coinbase/);
    return;
  }
  assert.fail("expected a non-zero exit");
});
