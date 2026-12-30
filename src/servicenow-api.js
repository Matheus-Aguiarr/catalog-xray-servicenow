import { refId, resolveClientScripts } from "./catalog-data.js";
import { SYS_ID_PATTERN } from "./context.js";

export class ServiceNowApiError extends Error {
  constructor(table, status) {
    super(`${table}: HTTP ${status}`);
    this.name = "ServiceNowApiError";
    this.table = table;
    this.status = status;
  }
}

export function createServiceNowClient({
  fetchImpl = globalThis.fetch,
  documentImpl = globalThis.document,
  runtime = globalThis.chrome?.runtime,
} = {}) {
  let cachedToken = null;

  async function getToken() {
    if (cachedToken) return cachedToken;

    const fromDom = documentImpl?.querySelector('input[name="sysparm_ck"]')?.value;
    if (fromDom) return (cachedToken = fromDom);

    try {
      const response = await runtime?.sendMessage({ type: "GET_TOKEN" });
      if (response?.token) return (cachedToken = response.token);
    } catch {
      // Segue sem token; a Table API decide se a sessão basta.
    }

    return null;
  }

  async function get(table, query, fields, { limit = 200, offset = 0 } = {}) {
    const token = await getToken();
    const params = new URLSearchParams({
      sysparm_query: query,
      sysparm_fields: fields,
      sysparm_limit: String(limit),
      sysparm_offset: String(offset),
      sysparm_display_value: "false",
    });

    const response = await fetchImpl(`/api/now/table/${table}?${params}`, {
      credentials: "include",
      headers: {
        Accept: "application/json",
        ...(token ? { "X-UserToken": token } : {}),
      },
    });

    if (!response.ok) throw new ServiceNowApiError(table, response.status);
    const json = await response.json();
    return json.result || [];
  }

  async function getAll(table, query, fields, { pageSize = 200 } = {}) {
    const records = [];
    let offset = 0;

    while (true) {
      const page = await get(table, query, fields, { limit: pageSize, offset });
      records.push(...page);
      if (page.length < pageSize) return records;
      offset += page.length;
    }
  }

  return { get, getAll, getToken };
}

export async function loadCatalogData(context, client) {
  if (!SYS_ID_PATTERN.test(context?.sysId || "")) {
    throw new Error("sys_id inválido");
  }

  let itemId = context.sysId;
  if (context.kind === "ritm") {
    const [ritm] = await client.get(
      "sc_req_item",
      `sys_id=${context.sysId}`,
      "sys_id,number,cat_item",
    );
    if (!ritm) throw new Error("RITM nao encontrado");
    itemId = refId(ritm.cat_item);
    if (!SYS_ID_PATTERN.test(itemId || "")) throw new Error("RITM sem Catalog Item válido");
  }

  const clientScriptsRequest = client
    .getAll(
      "catalog_script_client",
      `cat_item=${itemId}^ORDERBYname`,
      "sys_id,name,type,active,variable_name,cat_variable,applies_to,variable_set",
    )
    .then((records) => ({ records, error: null }))
    .catch((error) => ({ records: [], error }));

  const [[item], variables, policies, clientScriptsResult] = await Promise.all([
    client.get("sc_cat_item", `sys_id=${itemId}`, "sys_id,name,short_description"),
    client.getAll(
      "item_option_new",
      `cat_item=${itemId}^active=true^ORDERBYorder`,
      "sys_id,name,question_text,type,order,mandatory",
    ),
    client.getAll(
      "catalog_ui_policy",
      `catalog_item=${itemId}^ORDERBYorder`,
      "sys_id,short_description,active,order,on_load,reverse_if_false,catalog_conditions",
    ),
    clientScriptsRequest,
  ]);

  let actions = [];
  if (policies.length) {
    const policyIds = policies.map((policy) => policy.sys_id).join(",");
    actions = await client.getAll(
      "catalog_ui_policy_action",
      `ui_policyIN${policyIds}`,
      "sys_id,ui_policy,catalog_variable,variable_name,visible,mandatory,disabled,cleared,value_action,value",
    );
  }

  const clientScripts = resolveClientScripts(clientScriptsResult.records, variables);
  const warnings = clientScriptsResult.error
    ? [`Não foi possível carregar os Client Scripts (${clientScriptsResult.error.message}).`]
    : [];

  return { item, itemId, variables, policies, actions, clientScripts, warnings };
}
