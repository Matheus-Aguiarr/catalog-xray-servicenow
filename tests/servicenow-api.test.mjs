import assert from "node:assert/strict";
import test from "node:test";
import {
  ServiceNowApiError,
  createServiceNowClient,
  loadCatalogData,
} from "../src/servicenow-api.js";

const itemId = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
const ageId = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";

function jsonResponse(result, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    async json() {
      return { result };
    },
  };
}

test("uses the page token and paginates Table API results", async () => {
  const calls = [];
  const pages = [[{ sys_id: "1" }, { sys_id: "2" }], [{ sys_id: "3" }]];
  const client = createServiceNowClient({
    documentImpl: { querySelector: () => ({ value: "token-123" }) },
    runtime: null,
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      return jsonResponse(pages[calls.length - 1]);
    },
  });

  const records = await client.getAll("item_option_new", "active=true", "sys_id", {
    pageSize: 2,
  });

  assert.deepEqual(records.map((record) => record.sys_id), ["1", "2", "3"]);
  assert.match(calls[0].url, /sysparm_offset=0/);
  assert.match(calls[1].url, /sysparm_offset=2/);
  assert.equal(calls[0].options.headers["X-UserToken"], "token-123");
  assert.equal(calls[0].options.credentials, "include");
});

test("turns an HTTP failure into a typed error", async () => {
  const client = createServiceNowClient({
    documentImpl: { querySelector: () => null },
    runtime: null,
    fetchImpl: async () => jsonResponse([], 403),
  });

  await assert.rejects(
    () => client.get("catalog_ui_policy", "", "sys_id"),
    (error) =>
      error instanceof ServiceNowApiError &&
      error.table === "catalog_ui_policy" &&
      error.status === 403,
  );
});

test("loads catalog data and surfaces a client-script failure as a warning", async () => {
  const calls = [];
  const client = {
    async get(table) {
      calls.push(table);
      return [{ sys_id: itemId, name: "teste" }];
    },
    async getAll(table) {
      calls.push(table);
      if (table === "item_option_new") {
        return [{ sys_id: ageId, name: "idade", question_text: "Idade" }];
      }
      if (table === "catalog_ui_policy") {
        return [{ sys_id: "policy-1", active: "true" }];
      }
      if (table === "catalog_ui_policy_action") {
        return [{ sys_id: "action-1", ui_policy: "policy-1", catalog_variable: `IO:${ageId}` }];
      }
      throw new ServiceNowApiError(table, 403);
    },
  };

  const data = await loadCatalogData({ kind: "item", sysId: itemId }, client);

  assert.equal(data.item.name, "teste");
  assert.equal(data.variables[0].name, "idade");
  assert.equal(data.actions.length, 1);
  assert.deepEqual(data.clientScripts, []);
  assert.match(data.warnings[0], /Client Scripts/);
  assert.ok(calls.includes("catalog_script_client"));
});
