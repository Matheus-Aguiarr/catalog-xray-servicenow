import assert from "node:assert/strict";
import test from "node:test";
import { actionSummary, escapeHtml, renderCatalogView } from "../src/panel-views.js";

const nameId = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
const ageId = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";

test("escapes ServiceNow text before rendering HTML", () => {
  assert.equal(escapeHtml('<script>alert("x")</script>'), "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;");
});

test("summarizes catalog UI policy actions", () => {
  assert.equal(
    actionSummary({ visible: "true", mandatory: "true", value_action: "setValue", value: "18" }),
    'mostra + obrigatorio + define "18"',
  );
  assert.equal(actionSummary({}), "sem acao");
});

test("renders counters, readable condition, warning and safe record links", () => {
  const view = renderCatalogView({
    item: { name: "teste" },
    variables: [
      { sys_id: nameId, name: "nome", question_text: "Nome" },
      { sys_id: ageId, name: "idade", question_text: "Idade" },
    ],
    policies: [
      {
        sys_id: "policy-1",
        active: "true",
        short_description: "Mostrar idade",
        catalog_conditions: `IO:${nameId}ISNOTEMPTY`,
        actions: [],
      },
    ],
    actions: [
      {
        sys_id: "action-1",
        ui_policy: "policy-1",
        catalog_variable: `IO:${ageId}`,
        visible: "true",
      },
    ],
    clientScripts: [
      {
        sys_id: "script-1",
        name: "maior ou menor de idade",
        type: "onChange",
        active: "true",
        resolved_variable_id: ageId,
        resolved_variable_name: "idade",
      },
    ],
    warnings: ["Aviso de teste"],
  });

  assert.equal(view.title, "teste");
  assert.match(view.bodyHtml, /UI Policies ativas/);
  assert.match(view.bodyHtml, /cx-stats-indicator/);
  assert.match(view.bodyHtml, /data-active-index="0"/);
  assert.match(view.bodyHtml, />SE</);
  assert.match(view.bodyHtml, /ENTÃO/);
  assert.match(view.bodyHtml, /Mostrar/);
  assert.match(view.bodyHtml, /catalog_script_client/);
  assert.match(view.bodyHtml, /idade muda/);
  assert.match(view.bodyHtml, /gatilho:/);
  assert.doesNotMatch(view.bodyHtml, /sem resumo inventado/);
  assert.match(view.bodyHtml, /nome/);
  assert.match(view.bodyHtml, /is not empty/);
  assert.match(view.bodyHtml, /Aviso de teste/);
  assert.match(view.bodyHtml, /rel="noopener noreferrer"/);
  assert.equal(view.impactByVariableId.get(ageId).policies.size, 1);
  assert.equal(view.impactByVariableId.get(ageId).clientScripts.length, 1);
});
