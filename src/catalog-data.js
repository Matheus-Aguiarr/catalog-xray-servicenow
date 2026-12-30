export function refId(value) {
  return value && typeof value === "object" ? value.value : value;
}

function stripIoPrefix(value) {
  return String(value || "").replace(/^IO:/, "");
}

export function resolveClientScripts(clientScripts, variables) {
  const variableById = new Map(variables.map((variable) => [variable.sys_id, variable]));

  for (const script of clientScripts) {
    // cat_variable pode vir como "IO:<sys_id>"; variable_name também pode
    // guardar esse formato em vez do nome técnico, dependendo da criação.
    const catVariableId = stripIoPrefix(refId(script.cat_variable));
    const variableNameId = stripIoPrefix(script.variable_name);
    const variableId = variableById.has(catVariableId)
      ? catVariableId
      : variableById.has(variableNameId)
        ? variableNameId
        : "";

    script.resolved_variable_id = variableId;
    script.resolved_variable_name =
      variableById.get(variableId)?.name ||
      (variableById.has(variableNameId) ? "" : script.variable_name || "");
  }

  return clientScripts;
}

export function buildCatalogMap(data) {
  const varById = new Map(data.variables.map((variable) => [variable.sys_id, variable]));
  const varByName = new Map(data.variables.map((variable) => [variable.name, variable]));
  const policyById = new Map(
    data.policies.map((policy) => [policy.sys_id, { ...policy, actions: [] }]),
  );
  const affected = new Set();
  const impactByVariableId = new Map(
    data.variables.map((variable) => [
      variable.sys_id,
      { variable, policies: new Map(), clientScripts: [] },
    ]),
  );

  for (const action of data.actions) {
    const policy = policyById.get(refId(action.ui_policy));
    if (!policy) continue;

    // catalog_variable vem como "IO:<sys_id da variável>".
    const raw = refId(action.catalog_variable) || "";
    const variableId = stripIoPrefix(raw);
    const variable = varById.get(variableId);
    const label = variable
      ? variable.question_text || variable.name
      : action.variable_name || raw || "(variavel)";

    if (variable) {
      affected.add(variable.sys_id);
      if (policy.active === "true") {
        impactByVariableId.get(variable.sys_id)?.policies.set(policy.sys_id, policy);
      }
    }

    policy.actions.push({
      ...action,
      variableId: variable?.sys_id || "",
      variableLabel: label,
      variableName: variable?.name || action.variable_name,
    });
  }

  for (const script of data.clientScripts) {
    if (String(script.active) !== "true") continue;
    const variable =
      varById.get(script.resolved_variable_id) ||
      varByName.get(script.resolved_variable_name || script.variable_name);
    if (variable) impactByVariableId.get(variable.sys_id)?.clientScripts.push(script);
  }

  return {
    policies: [...policyById.values()],
    affectedCount: affected.size,
    varById,
    impactByVariableId,
  };
}
