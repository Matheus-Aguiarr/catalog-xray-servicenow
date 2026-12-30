import assert from "node:assert/strict";
import test from "node:test";
import { detectContext } from "../src/context.js";

const itemId = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
const ritmId = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";

test("detects a classic Catalog Item form", () => {
  assert.deepEqual(
    detectContext(`https://example.service-now.com/sc_cat_item.do?sys_id=${itemId}`),
    { kind: "item", sysId: itemId },
  );
});

test("detects Try It and portal Catalog Items", () => {
  assert.deepEqual(
    detectContext(`https://example.service-now.com/servicecatalog_cat_item.do?sysparm_id=${itemId}`),
    { kind: "item", sysId: itemId },
  );
  assert.deepEqual(
    detectContext(`https://example.service-now.com/sp?id=sc_cat_item&sys_id=${itemId}`),
    { kind: "item", sysId: itemId },
  );
});

test("detects a RITM and ignores unrelated or invalid pages", () => {
  assert.deepEqual(
    detectContext(`https://example.service-now.com/sc_req_item.do?sys_id=${ritmId}`),
    { kind: "ritm", sysId: ritmId },
  );
  assert.equal(detectContext("https://example.service-now.com/home.do"), null);
  assert.equal(
    detectContext("https://example.service-now.com/sc_cat_item.do?sys_id=not-a-sys-id"),
    null,
  );
});
