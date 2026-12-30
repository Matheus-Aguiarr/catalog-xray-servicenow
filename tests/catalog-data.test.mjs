import assert from "node:assert/strict";
import test from "node:test";
import { buildCatalogMap, resolveClientScripts } from "../src/catalog-data.js";

const nameId = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
const ageId = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
const variables = [
  { sys_id: nameId, name: "nome", question_text: "Nome" },
  { sys_id: ageId, name: "idade", question_text: "Idade" },
];

test("resolves a client script from cat_variable with IO prefix", () => {
  const scripts = [{ name: "maior ou menor de idade", cat_variable: `IO:${ageId}`, variable_name: "idade" }];
  resolveClientScripts(scripts, variables);
  assert.equal(scripts[0].resolved_variable_id, ageId);
  assert.equal(scripts[0].resolved_variable_name, "idade");
});

test("resolves a client script when variable_name carries the IO identifier", () => {
  const scripts = [{ name: "script", cat_variable: "", variable_name: `IO:${nameId}` }];
  resolveClientScripts(scripts, variables);
  assert.equal(scripts[0].resolved_variable_id, nameId);
  assert.equal(scripts[0].resolved_variable_name, "nome");
});

test("builds active impact while keeping inactive records in the policy list", () => {
  const clientScripts = resolveClientScripts(
    [
      { sys_id: "script-1", name: "idade script", active: "true", cat_variable: `IO:${ageId}` },
      { sys_id: "script-2", name: "inactive script", active: "false", cat_variable: `IO:${ageId}` },
    ],
    variables,
  );
  const result = buildCatalogMap({
    variables,
    policies: [
      { sys_id: "policy-1", active: "true", short_description: "Mostrar idade" },
      { sys_id: "policy-2", active: "false", short_description: "Policy inativa" },
    ],
    actions: [
      { sys_id: "action-1", ui_policy: "policy-1", catalog_variable: `IO:${ageId}` },
      { sys_id: "action-2", ui_policy: "policy-2", catalog_variable: `IO:${ageId}` },
      { sys_id: "action-3", ui_policy: "policy-1", catalog_variable: "IO:cccccccccccccccccccccccccccccccc", variable_name: "sumiu" },
    ],
    clientScripts,
  });

  assert.equal(result.policies.length, 2);
  assert.equal(result.affectedCount, 1);
  assert.deepEqual([...result.impactByVariableId.get(ageId).policies.keys()], ["policy-1"]);
  assert.deepEqual(
    result.impactByVariableId.get(ageId).clientScripts.map((script) => script.sys_id),
    ["script-1"],
  );
  assert.equal(result.policies[0].actions[1].variableLabel, "sumiu");
  assert.equal(result.impactByVariableId.get(nameId).policies.size, 0);
});
