import assert from "node:assert/strict";
import test from "node:test";
import { renderIconPng } from "../scripts/icon.mjs";

test("renders valid PNG extension icons at the requested size", () => {
  for (const size of [16, 32, 48, 128]) {
    const png = renderIconPng(size);
    assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
    assert.equal(png.readUInt32BE(16), size);
    assert.equal(png.readUInt32BE(20), size);
  }
});
