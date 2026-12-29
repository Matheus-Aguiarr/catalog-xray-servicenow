// Catalog X-Ray - sessao 1
// Detecta um Catalog Item (ou RITM) na pagina, busca as Catalog UI Policies
// e Client Scripts dele na Table API usando a sessao logada, e mostra um
// painel com a contagem e o resumo de cada policy.
// Nenhum dado sai da instancia: e o navegador falando com o proprio ServiceNow.

(function () {
  "use strict";
  if (window.__catalogXrayLoaded) return;
  window.__catalogXrayLoaded = true;

  const SYS_ID = /^[0-9a-f]{32}$/i;

  // ---------- 1. Descobrir em que pagina estamos ----------
  function detectContext() {
    const url = new URL(window.location.href);
    const params = url.searchParams;
    const haystack = decodeURIComponent(url.pathname + "?" + url.search);

    // Try It / portal: sysparm_id ou sys_id do item
    const tryIt = params.get("sysparm_id");
    if (tryIt && SYS_ID.test(tryIt) && /cat_item|servicecatalog/i.test(haystack)) {
      return { kind: "item", sysId: tryIt };
    }
    if (params.get("id") === "sc_cat_item" && SYS_ID.test(params.get("sys_id") || "")) {
      return { kind: "item", sysId: params.get("sys_id") };
    }
    // Formulario classico / Next Experience: tabela + sys_id na URL
    const sysId = params.get("sys_id");
    if (sysId && SYS_ID.test(sysId)) {
      if (/sc_cat_item/.test(haystack)) return { kind: "item", sysId };
      if (/sc_req_item/.test(haystack)) return { kind: "ritm", sysId };
    }
    return null;
  }

  // ---------- 2. Falar com a Table API ----------
  let cachedToken = null;
  async function getToken() {
    if (cachedToken) return cachedToken;
    const fromDom = document.querySelector('input[name="sysparm_ck"]')?.value;
    if (fromDom) return (cachedToken = fromDom);
    try {
      const res = await chrome.runtime.sendMessage({ type: "GET_TOKEN" });
      if (res?.token) return (cachedToken = res.token);
    } catch (e) { /* segue sem token, a API decide */ }
    return null;
  }

  async function apiGet(table, query, fields, limit = 200) {
    const token = await getToken();
    const qs = new URLSearchParams({
      sysparm_query: query,
      sysparm_fields: fields,
      sysparm_limit: String(limit),
      sysparm_display_value: "false",
    });
    const res = await fetch(`/api/now/table/${table}?${qs}`, {
      credentials: "include",
      headers: {
        Accept: "application/json",
        ...(token ? { "X-UserToken": token } : {}),
      },
    });
    if (!res.ok) throw new Error(`${table}: HTTP ${res.status}`);
    const json = await res.json();
    return json.result || [];
  }

  const refId = (v) => (v && typeof v === "object" ? v.value : v);

  // ---------- 3. Buscar os dados do item ----------
  async function loadData(ctx) {
    let itemId = ctx.sysId;
    if (ctx.kind === "ritm") {
      const [ritm] = await apiGet("sc_req_item", `sys_id=${ctx.sysId}`, "sys_id,number,cat_item");
      if (!ritm) throw new Error("RITM nao encontrado");
      itemId = refId(ritm.cat_item);
    }

    const [item] = await apiGet("sc_cat_item", `sys_id=${itemId}`, "sys_id,name,short_description");
    const variables = await apiGet(
      "item_option_new",
      `cat_item=${itemId}^active=true^ORDERBYorder`,
      "sys_id,name,question_text,type,order,mandatory"
    );
    const policies = await apiGet(
      "catalog_ui_policy",
      `catalog_item=${itemId}^ORDERBYorder`,
      "sys_id,short_description,active,order,on_load,reverse_if_false,catalog_conditions"
    );
    let actions = [];
    if (policies.length) {
      const ids = policies.map((p) => p.sys_id).join(",");
      actions = await apiGet(
        "catalog_ui_policy_action",
        `ui_policyIN${ids}`,
        "sys_id,ui_policy,catalog_variable,variable_name,visible,mandatory,disabled,cleared,value_action,value"
      );
    }
    const clientScripts = await apiGet(
      "catalog_script_client",
      `cat_item=${itemId}^ORDERBYname`,
      "sys_id,name,type,active,variable_name,applies_catalog"
    ).catch(() => []);

    return { item, itemId, variables, policies, actions, clientScripts };
  }

  // ---------- 4. Montar o mapa variavel -> policies ----------
  function buildMap(data) {
    const varById = new Map(data.variables.map((v) => [v.sys_id, v]));
    const policyById = new Map(data.policies.map((p) => [p.sys_id, { ...p, actions: [] }]));
    const affected = new Set();

    for (const a of data.actions) {
      const policy = policyById.get(refId(a.ui_policy));
      if (!policy) continue;
      // catalog_variable vem como "IO:<sys_id da variavel>"
      const raw = refId(a.catalog_variable) || "";
      const varId = raw.replace(/^IO:/, "");
      const variable = varById.get(varId);
      const label = variable
        ? variable.question_text || variable.name
        : a.variable_name || raw || "(variavel)";
      if (variable) affected.add(variable.sys_id);
      policy.actions.push({ ...a, variableLabel: label, variableName: variable?.name || a.variable_name });
    }
    return { policies: [...policyById.values()], affectedCount: affected.size, varById };
  }

  // ---------- 5. Painel visual ----------
  const esc = (s) =>
    String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const OPERATORS = [
    ["ISNOTEMPTY", "is not empty"],
    ["ISEMPTY", "is empty"],
    ["STARTSWITH", "starts with"],
    ["ENDSWITH", "ends with"],
    ["NOTLIKE", "does not contain"],
    ["LIKE", "contains"],
    ["NOTIN", "is not one of"],
    ["IN", "is one of"],
    ["BETWEEN", "between"],
    ["!=", "!="],
    [">=", ">="],
    ["<=", "<="],
    ["=", "="],
    [">", ">"],
    ["<", "<"],
  ];

  function parseCondition(raw, varById) {
    if (!raw) return [];
    return raw
      .split("^")
      .filter((part) => part && part !== "EQ" && !part.startsWith("ORDERBY"))
      .map((part) => {
        let joiner = "AND";
        let clause = part;
        if (clause.startsWith("OR")) {
          joiner = "OR";
          clause = clause.slice(2);
        } else if (clause.startsWith("NQ")) {
          joiner = "OR";
          clause = clause.slice(2);
        }

        const ioMatch = clause.match(/^IO:([0-9a-f]{32})(.*)$/i);
        const variable = ioMatch ? varById.get(ioMatch[1]) : null;
        const rest = ioMatch ? ioMatch[2] : clause;
        const operator = OPERATORS.find(([token]) => rest.startsWith(token));

        if (!operator) {
          return { joiner, field: variable?.name || clause, operator: "", value: "" };
        }
        const [token, label] = operator;
        let value = rest.slice(token.length);
        if (token === "BETWEEN") value = value.replace("@", " and ");
        if (token === "IN" || token === "NOTIN") value = value.split(",").join(", ");
        return {
          joiner,
          field: variable?.name || (ioMatch ? `IO:${ioMatch[1].slice(0, 8)}...` : clause.slice(0, clause.length - rest.length)),
          label: variable?.question_text || "",
          operator: label,
          value,
        };
      });
  }

  function conditionHtml(policy, varById) {
    const raw = policy.catalog_conditions || "";
    if (!raw) {
      return '<div class="cx-cond"><span class="cx-cond-label">when</span><span class="cx-muted">no condition</span></div>';
    }
    const clauses = parseCondition(raw, varById)
      .map((clause, index) => {
        const joiner = index ? `<span class="cx-joiner">${clause.joiner}</span>` : "";
        const value = clause.value
          ? `<span class="cx-cond-value">${esc(clause.value)}</span>`
          : "";
        const label = clause.label && clause.label !== clause.field
          ? `<span class="cx-cond-question">${esc(clause.label)}</span>`
          : "";
        return `${joiner}<span class="cx-clause" title="${esc(clause.label || clause.field)}">
          <span class="cx-cond-field">${esc(clause.field)}</span>
          ${label}
          <span class="cx-cond-operator">${esc(clause.operator)}</span>
          ${value}
        </span>`;
      })
      .join("");
    return `<div class="cx-cond">
      <span class="cx-cond-label">when</span>
      <span class="cx-clauses">${clauses}</span>
      <button class="cx-copy-query" type="button" data-policy-id="${esc(policy.sys_id)}" title="Copy encoded query" aria-label="Copy encoded query">⧉</button>
    </div>`;
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (e) {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      const copied = document.execCommand("copy");
      textarea.remove();
      return copied;
    }
  }

  function actionSummary(a) {
    const parts = [];
    if (a.visible === "true") parts.push("mostra");
    if (a.visible === "false") parts.push("esconde");
    if (a.mandatory === "true") parts.push("obrigatorio");
    if (a.disabled === "true") parts.push("somente leitura");
    if (a.cleared === "true") parts.push("limpa valor");
    if (a.value_action === "setValue") parts.push(`define "${a.value}"`);
    if (a.value_action === "clearValue") parts.push("limpa valor");
    return parts.join(" + ") || "sem acao";
  }

  function renderPanel(html, queriesByPolicyId = new Map()) {
    document.getElementById("catalog-xray-panel")?.remove();
    const panel = document.createElement("div");
    panel.id = "catalog-xray-panel";
    panel.innerHTML = html;
    document.body.appendChild(panel);
    panel.querySelector(".cx-close")?.addEventListener("click", () => panel.remove());
    panel.querySelector(".cx-min")?.addEventListener("click", () =>
      panel.classList.toggle("cx-collapsed")
    );
    panel.querySelectorAll(".cx-copy-query").forEach((button) => {
      button.addEventListener("click", async () => {
        const query = queriesByPolicyId.get(button.dataset.policyId) || "";
        const copied = query && (await copyText(query));
        button.textContent = copied ? "✓" : "!";
        button.title = copied ? "Copied" : "Could not copy";
        setTimeout(() => {
          button.textContent = "⧉";
          button.title = "Copy encoded query";
        }, 1400);
      });
    });
    return panel;
  }

  function header(title) {
    return `<div class="cx-header">
      <span class="cx-logo">X</span>
      <span class="cx-title">Catalog X-Ray</span>
      <span class="cx-subtitle">${esc(title)}</span>
      <button class="cx-min" title="Minimizar">–</button>
      <button class="cx-close" title="Fechar">×</button>
    </div>`;
  }

  function renderLoading() {
    renderPanel(`${header("carregando...")}<div class="cx-body"><p class="cx-muted">Buscando UI Policies deste item...</p></div>`);
  }

  function renderError(err) {
    renderPanel(`${header("erro")}<div class="cx-body">
      <p>Nao consegui buscar os dados: <strong>${esc(err.message)}</strong></p>
      <p class="cx-muted">Confere se voce esta logado na instancia e se seu usuario tem acesso de leitura a catalog_ui_policy. Depois recarrega a pagina.</p>
    </div>`);
  }

  function renderData(data) {
    const { policies, affectedCount, varById } = buildMap(data);
    const activePolicies = policies.filter((p) => p.active === "true");
    const itemName = data.item?.name || data.item?.short_description || "Catalog Item";

    const policyRows = policies.length
      ? policies
          .map((p) => {
            const acts = p.actions.length
              ? p.actions
                  .map(
                    (a) =>
                      `<li><strong>${esc(a.variableLabel)}</strong> <span class="cx-varname">${esc(a.variableName || "")}</span> → ${esc(actionSummary(a))}</li>`
                  )
                  .join("")
              : '<li class="cx-muted">nenhuma acao em variavel (pode ser so script)</li>';
            return `<div class="cx-policy ${p.active === "true" ? "" : "cx-inactive"}">
              <div class="cx-policy-head">
                <span class="cx-badge">UI Policy</span>
                <strong>${esc(p.short_description || "(sem descricao)")}</strong>
                ${p.active === "true" ? "" : '<span class="cx-tag-off">inativa</span>'}
              </div>
              ${conditionHtml(p, varById)}
              <ul class="cx-actions">${acts}</ul>
              <a class="cx-open" href="/catalog_ui_policy.do?sys_id=${p.sys_id}" target="_blank">abrir policy ↗</a>
            </div>`;
          })
          .join("")
      : '<p class="cx-muted">Nenhuma Catalog UI Policy neste item.</p>';

    renderPanel(`${header(itemName)}<div class="cx-body">
      <div class="cx-stats">
        <div><strong>${activePolicies.length}</strong><span>UI Policies ativas</span></div>
        <div><strong>${affectedCount}</strong><span>variaveis afetadas</span></div>
        <div><strong>${data.clientScripts.length}</strong><span>Client Scripts</span></div>
      </div>
      ${policyRows}
      <p class="cx-footer">Sessao 1: prova de conceito. Badges por campo vem na sessao 2.</p>
    </div>`, new Map(policies.map((p) => [p.sys_id, p.catalog_conditions || ""])));
  }

  // ---------- 6. Partida ----------
  async function main() {
    const ctx = detectContext();
    if (!ctx) return; // pagina comum do ServiceNow: nao incomoda
    renderLoading();
    try {
      renderData(await loadData(ctx));
    } catch (err) {
      console.error("[Catalog X-Ray]", err);
      renderError(err);
    }
  }

  main();
})();
