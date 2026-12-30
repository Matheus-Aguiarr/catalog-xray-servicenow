import assert from "node:assert/strict";
import test from "node:test";
import {
  desiredCustomRegistrations,
  isCustomOriginPattern,
  isDefaultServiceNowHost,
  originPatternForUrl,
  reconcileCustomDomains,
} from "../src/custom-domains.js";

test("recognizes default and custom ServiceNow origins", () => {
  assert.equal(isDefaultServiceNowHost("dev123.service-now.com"), true);
  assert.equal(isDefaultServiceNowHost("support.example.com"), false);
  assert.equal(
    originPatternForUrl("https://support.example.com/sc_cat_item.do?sys_id=abc"),
    "https://support.example.com/*",
  );
  assert.equal(originPatternForUrl("http://support.example.com/"), null);
  assert.equal(isCustomOriginPattern("https://support.example.com/*"), true);
  assert.equal(isCustomOriginPattern("https://*.service-now.com/*"), false);
  assert.equal(isCustomOriginPattern("https://*/*"), false);
});

test("builds one persistent registration per approved custom origin", () => {
  const registrations = desiredCustomRegistrations([
    "https://*.service-now.com/*",
    "https://support.example.com/*",
    "https://support.example.com/*",
  ]);

  assert.equal(registrations.length, 1);
  assert.deepEqual(registrations[0].matches, ["https://support.example.com/*"]);
  assert.deepEqual(registrations[0].js, ["content.js"]);
  assert.deepEqual(registrations[0].css, ["panel.css"]);
  assert.equal(registrations[0].persistAcrossSessions, true);
});

test("reconciles stale and missing dynamic registrations", async () => {
  const calls = [];
  const desired = desiredCustomRegistrations(["https://support.example.com/*"]);
  const permissions = {
    async getAll() {
      return { origins: ["https://*.service-now.com/*", "https://support.example.com/*"] };
    },
  };
  const scripting = {
    async getRegisteredContentScripts() {
      return [{ id: "catalog-xray-custom-stale" }, { id: "other-extension-script" }];
    },
    async unregisterContentScripts({ ids }) {
      calls.push(["unregister", ids]);
    },
    async registerContentScripts(scripts) {
      calls.push(["register", scripts]);
    },
  };

  const result = await reconcileCustomDomains({ permissions, scripting });

  assert.deepEqual(result, desired);
  assert.deepEqual(calls, [
    ["unregister", ["catalog-xray-custom-stale"]],
    ["register", desired],
  ]);
});
