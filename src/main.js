// Catalog X-Ray
// Detecta um Catalog Item (ou RITM) na pagina, busca as Catalog UI Policies
// e Client Scripts dele na Table API usando a sessao logada, e mostra um
// painel com a contagem e o resumo de cada policy.
// Nenhum dado sai da instancia: e o navegador falando com o proprio ServiceNow.

(function () {
  "use strict";
  if (window.__catalogXrayLoaded) return;
  window.__catalogXrayLoaded = true;

  const SYS_ID = /^[0-9a-f]{32}$/i;
  const DEFAULT_SHORTCUT = { altKey: true, ctrlKey: false, metaKey: false, shiftKey: false, key: "x", label: "Alt + X" };
  let shortcut = { ...DEFAULT_SHORTCUT };
  let panelHidden = false;
  let panelCollapsed = false;
  let settingsOpen = false;
  let panelPosition = null;
  let panelViewController = null;

  function shortcutLabel(value) {
    const parts = [];
    if (value.ctrlKey) parts.push("Ctrl");
    if (value.altKey) parts.push("Alt");
    if (value.shiftKey) parts.push("Shift");
    if (value.metaKey) parts.push("Meta");
    parts.push(value.key.length === 1 ? value.key.toUpperCase() : value.key);
    return parts.join(" + ");
  }

  function updateShortcutLabels() {
    document.querySelectorAll(".cx-shortcut-value").forEach((element) => {
      element.textContent = shortcut.label || shortcutLabel(shortcut);
    });
  }

  async function loadShortcut() {
    try {
      const stored = await chrome.storage.local.get("catalogXrayShortcut");
      if (stored.catalogXrayShortcut?.key) shortcut = stored.catalogXrayShortcut;
    } catch (e) { /* usa o padrao */ }
    updateShortcutLabels();
  }

  async function saveShortcut(value) {
    shortcut = { ...value, label: shortcutLabel(value) };
    try { await chrome.storage.local.set({ catalogXrayShortcut: shortcut }); } catch (e) {}
    updateShortcutLabels();
  }

  function togglePanel() {
    const panel = document.getElementById("catalog-xray-panel");
    if (!panel) return false;
    panelHidden = !panelHidden;
    panel.classList.toggle("cx-hidden", panelHidden);
    if (!panelHidden) {
      panelCollapsed = false;
      panel.classList.remove("cx-collapsed");
    }
    return true;
  }

  document.addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();
    if (
      key === shortcut.key &&
      event.altKey === shortcut.altKey &&
      event.ctrlKey === shortcut.ctrlKey &&
      event.metaKey === shortcut.metaKey &&
      event.shiftKey === shortcut.shiftKey &&
      document.getElementById("catalog-xray-panel")
    ) {
      event.preventDefault();
      event.stopPropagation();
      togglePanel();
    }
  }, true);

  chrome.runtime.onMessage.addListener((message) => {
    if (message?.type === "TOGGLE_CATALOG_XRAY") togglePanel();
  });

  function clampPanelPosition(panel, left, top) {
    const rect = panel.getBoundingClientRect();
    const margin = 8;
    return {
      left: Math.min(Math.max(margin, left), Math.max(margin, window.innerWidth - rect.width - margin)),
      top: Math.min(Math.max(margin, top), Math.max(margin, window.innerHeight - rect.height - margin)),
    };
  }

  function applyPanelPosition(panel) {
    if (!panel || !panelPosition) return;
    panelPosition = clampPanelPosition(panel, panelPosition.left, panelPosition.top);
    panel.style.left = `${panelPosition.left}px`;
    panel.style.top = `${panelPosition.top}px`;
    panel.style.right = "auto";
    panel.style.bottom = "auto";
  }

  async function loadPanelPosition() {
    try {
      const stored = await chrome.storage.local.get("catalogXrayPanelPosition");
      const position = stored.catalogXrayPanelPosition;
      if (Number.isFinite(position?.left) && Number.isFinite(position?.top)) panelPosition = position;
    } catch (e) { /* posicao padrao */ }
    applyPanelPosition(document.getElementById("catalog-xray-panel"));
  }

  async function savePanelPosition() {
    try { await chrome.storage.local.set({ catalogXrayPanelPosition: panelPosition }); } catch (e) {}
  }

  function enablePanelDrag(panel) {
    const headerElement = panel.querySelector(".cx-header");
    if (!headerElement) return;
    headerElement.title = "Arraste para mover";
    headerElement.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || event.target.closest("button")) return;
      const rect = panel.getBoundingClientRect();
      const offsetX = event.clientX - rect.left;
      const offsetY = event.clientY - rect.top;
      panel.classList.add("cx-dragging");
      headerElement.setPointerCapture?.(event.pointerId);
      event.preventDefault();

      const move = (moveEvent) => {
        panelPosition = clampPanelPosition(panel, moveEvent.clientX - offsetX, moveEvent.clientY - offsetY);
        applyPanelPosition(panel);
      };
      const finish = () => {
        panel.classList.remove("cx-dragging");
        headerElement.removeEventListener("pointermove", move);
        headerElement.removeEventListener("pointerup", finish);
        headerElement.removeEventListener("pointercancel", finish);
        savePanelPosition();
      };
      headerElement.addEventListener("pointermove", move);
      headerElement.addEventListener("pointerup", finish);
      headerElement.addEventListener("pointercancel", finish);
    });
  }

  window.addEventListener("resize", () => {
    applyPanelPosition(document.getElementById("catalog-xray-panel"));
  });

  loadShortcut();
  loadPanelPosition();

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
      "sys_id,name,type,active,variable_name,cat_variable,applies_to,variable_set"
    ).catch(() => []);

    const variableById = new Map(variables.map((variable) => [variable.sys_id, variable]));
    for (const script of clientScripts) {
      // cat_variable pode vir como "IO:<sys_id>"; variable_name tambem pode
      // guardar esse formato em vez do nome tecnico, dependendo da criacao.
      const catVariableId = String(refId(script.cat_variable) || "").replace(/^IO:/, "");
      const variableNameId = String(script.variable_name || "").replace(/^IO:/, "");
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

    return { item, itemId, variables, policies, actions, clientScripts };
  }

  // ---------- 4. Montar o mapa variavel -> policies ----------
  function buildMap(data) {
    const varById = new Map(data.variables.map((v) => [v.sys_id, v]));
    const varByName = new Map(data.variables.map((v) => [v.name, v]));
    const policyById = new Map(data.policies.map((p) => [p.sys_id, { ...p, actions: [] }]));
    const affected = new Set();
    const impactByVariableId = new Map(
      data.variables.map((v) => [v.sys_id, { variable: v, policies: new Map(), clientScripts: [] }])
    );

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
      if (variable) {
        affected.add(variable.sys_id);
        if (policy.active === "true") {
          impactByVariableId.get(variable.sys_id)?.policies.set(policy.sys_id, policy);
        }
      }
      policy.actions.push({ ...a, variableId: variable?.sys_id || "", variableLabel: label, variableName: variable?.name || a.variable_name });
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
    panel.classList.toggle("cx-hidden", panelHidden);
    panel.classList.toggle("cx-collapsed", panelCollapsed);
    panel.innerHTML = html;
    document.body.appendChild(panel);
    applyPanelPosition(panel);
    enablePanelDrag(panel);
    panel.querySelector(".cx-close")?.addEventListener("click", () => {
      panelHidden = true;
      panel.classList.add("cx-hidden");
    });
    panel.querySelector(".cx-min")?.addEventListener("click", () => {
      panelCollapsed = true;
      panel.classList.add("cx-collapsed");
    });
    panel.querySelector(".cx-expand")?.addEventListener("click", () => {
      panelCollapsed = false;
      panel.classList.remove("cx-collapsed");
    });
    const settings = panel.querySelector(".cx-settings");
    settings?.classList.toggle("cx-settings-open", settingsOpen);
    panel.querySelector(".cx-settings-button")?.addEventListener("click", () => {
      panelCollapsed = false;
      panel.classList.remove("cx-collapsed");
      settingsOpen = !settingsOpen;
      settings?.classList.toggle("cx-settings-open", settingsOpen);
    });
    const captureButton = panel.querySelector(".cx-shortcut-capture");
    captureButton?.addEventListener("click", () => {
      captureButton.textContent = "Pressione a combinação...";
      captureButton.classList.add("cx-capturing");
      const capture = async (event) => {
        if (["Alt", "Control", "Meta", "Shift"].includes(event.key)) return;
        event.preventDefault();
        event.stopPropagation();
        document.removeEventListener("keydown", capture, true);
        if (!event.altKey && !event.ctrlKey && !event.metaKey) {
          captureButton.textContent = "Use Ctrl, Alt ou Meta + tecla";
          captureButton.classList.remove("cx-capturing");
          return;
        }
        await saveShortcut({
          altKey: event.altKey,
          ctrlKey: event.ctrlKey,
          metaKey: event.metaKey,
          shiftKey: event.shiftKey,
          key: event.key.toLowerCase(),
        });
        captureButton.textContent = "Alterar";
        captureButton.classList.remove("cx-capturing");
      };
      document.addEventListener("keydown", capture, true);
    });
    panel.querySelector(".cx-shortcut-reset")?.addEventListener("click", async () => {
      await saveShortcut({ ...DEFAULT_SHORTCUT });
    });
    panel.querySelector(".cx-position-reset")?.addEventListener("click", async () => {
      panelPosition = null;
      panel.style.left = "";
      panel.style.top = "";
      panel.style.right = "";
      panel.style.bottom = "";
      try { await chrome.storage.local.remove("catalogXrayPanelPosition"); } catch (e) {}
    });
    updateShortcutLabels();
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
      <button class="cx-settings-button" title="Configurações" aria-label="Configurações">⚙</button>
      <button class="cx-min" title="Minimizar" aria-label="Minimizar">–</button>
      <button class="cx-expand" title="Expandir" aria-label="Expandir">▢</button>
      <button class="cx-close" title="Fechar" aria-label="Fechar">×</button>
    </div>
    <div class="cx-settings">
      <div>
        <strong>Abrir/fechar Catalog X-Ray</strong>
        <div class="cx-muted">Atalho atual: <kbd class="cx-shortcut-value">Alt + X</kbd></div>
      </div>
      <div class="cx-settings-actions">
        <button class="cx-shortcut-capture" type="button">Alterar</button>
        <button class="cx-shortcut-reset" type="button">Restaurar atalho</button>
        <button class="cx-position-reset" type="button">Restaurar posição</button>
      </div>
      <p class="cx-muted">Arraste pela barra superior para mover. Você também pode clicar no ícone da extensão ou usar Alt + Shift + X.</p>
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

  function cssEscape(value) {
    return window.CSS?.escape ? CSS.escape(value) : String(value).replace(/["\\]/g, "\\$&");
  }

  function findVariableLabel(variable) {
    const selectors = [
      `label[for="ni.IO:${variable.sys_id}"]`,
      `label[for="IO:${variable.sys_id}"]`,
      `label[for="IO:${cssEscape(variable.name)}"]`,
      `#label_${cssEscape(variable.name)}`,
      `label[for="${cssEscape(variable.name)}"]`,
      `[data-variable-name="${cssEscape(variable.name)}"] label`,
    ];
    for (const selector of selectors) {
      const found = document.querySelector(selector);
      if (found && !found.closest("#catalog-xray-panel")) return found;
    }

    const controlSelectors = [
      `[id="ni.IO:${variable.sys_id}"]`,
      `[id="IO:${variable.sys_id}"]`,
      `[id^="sp_formfield_${variable.sys_id}"]`,
      `[name="IO:${variable.sys_id}"]`,
      `[name="${cssEscape(variable.name)}"]`,
      `[data-variable-name="${cssEscape(variable.name)}"]`,
    ];
    for (const selector of controlSelectors) {
      const control = document.querySelector(selector);
      if (!control || control.closest("#catalog-xray-panel")) continue;
      const container = control.closest(".form-group, .form-field, tr, .catalog-variable, [class*='field']");
      const label = container?.querySelector("label");
      if (label) return label;
      if (control.id) {
        const linked = document.querySelector(`label[for="${cssEscape(control.id)}"]`);
        if (linked) return linked;
      }
    }

    const question = (variable.question_text || "").trim().toLowerCase();
    if (question) {
      return [...document.querySelectorAll("label")].find((label) =>
        !label.closest("#catalog-xray-panel") &&
        label.textContent.replace(/\s+/g, " ").trim().toLowerCase().replace(/\*$/, "").trim() === question
      ) || null;
    }
    return null;
  }

  function findRelatedListQuestionCell(variable) {
    const anchors = [...document.querySelectorAll('a[href*="item_option_new"]')];
    const anchor = anchors.find((candidate) => {
      const href = decodeURIComponent(candidate.getAttribute("href") || "");
      return href.includes(variable.sys_id) && !candidate.closest("#catalog-xray-panel");
    });
    const row = anchor?.closest("tr") ||
      document.querySelector(`tr[data-sys-id="${variable.sys_id}"], tr[sys_id="${variable.sys_id}"]`);
    if (!row) return null;

    const cells = [...row.querySelectorAll("td")];
    const question = (variable.question_text || "").trim().toLowerCase();
    const name = (variable.name || "").trim().toLowerCase();
    return cells.find((cell) => {
      const text = cell.textContent.replace(/\s+/g, " ").trim().toLowerCase();
      return text === question || text === name;
    }) || cells[2] || anchor?.closest("td") || null;
  }

  function focusPanelItems(policyIds, scriptIds) {
    const panel = document.getElementById("catalog-xray-panel");
    if (!panel) return;
    panelHidden = false;
    panelCollapsed = false;
    panel.classList.remove("cx-hidden", "cx-collapsed");
    panel.querySelectorAll(".cx-highlight").forEach((item) => item.classList.remove("cx-highlight"));
    const visibleCard = (selector) => [...panel.querySelectorAll(selector)]
      .find((card) => !card.closest(".cx-view-hidden"));
    const targets = [
      ...policyIds.map((id) => visibleCard(`[data-policy-card="${id}"]`)),
      ...scriptIds.map((id) => visibleCard(`[data-script-card="${id}"]`)),
    ].filter(Boolean);
    targets.forEach((target) => target.classList.add("cx-highlight"));
    targets[0]?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function createVariableBadges(impact, surface) {
    const wrap = document.createElement("span");
    wrap.className = "cx-variable-badges";
    wrap.dataset.variableId = impact.variable.sys_id;
    wrap.dataset.surface = surface;

    const makeBadge = (kind, count, title) => {
      if (!count) return;
      const badge = document.createElement("button");
      badge.type = "button";
      badge.className = `cx-variable-badge cx-variable-badge-${kind}`;
      badge.textContent = kind === "policy" ? `UI Policy ×${count}` : `Client Script ×${count}`;
      badge.title = title;
      badge.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        panelViewController?.selectVariable(impact.variable.sys_id);
        focusPanelItems(
          kind === "policy" ? [...impact.policies.keys()] : [],
          kind === "script" ? impact.clientScripts.map((script) => script.sys_id) : []
        );
      });
      wrap.appendChild(badge);
    };

    makeBadge(
      "policy",
      impact.policies.size,
      [...impact.policies.values()].map((policy) => policy.short_description || "UI Policy").join("\n")
    );
    makeBadge(
      "script",
      impact.clientScripts.length,
      impact.clientScripts.map((script) => `${script.name} (${script.type})`).join("\n")
    );
    return wrap;
  }

  function injectVariableBadges(impactByVariableId) {
    let missing = 0;
    for (const impact of impactByVariableId.values()) {
      if (!impact.policies.size && !impact.clientScripts.length) continue;

      const targets = [
        { surface: "related-list", element: findRelatedListQuestionCell(impact.variable) },
        { surface: "form", element: findVariableLabel(impact.variable) },
      ].filter((target) => target.element);

      if (!targets.length) {
        missing += 1;
        continue;
      }

      for (const target of targets) {
        const existing = target.element.querySelector(
          `.cx-variable-badges[data-variable-id="${impact.variable.sys_id}"][data-surface="${target.surface}"]`
        );
        if (!existing) target.element.appendChild(createVariableBadges(impact, target.surface));
      }
    }
    return missing;
  }

  function watchForVariableBadges(impactByVariableId) {
    if (!injectVariableBadges(impactByVariableId)) return;
    let timer = null;
    const observer = new MutationObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (!injectVariableBadges(impactByVariableId)) observer.disconnect();
      }, 250);
    });
    observer.observe(document.body, { childList: true, subtree: true });
    setTimeout(() => observer.disconnect(), 15000);
  }

  function renderData(data) {
    const { policies, affectedCount, varById, impactByVariableId } = buildMap(data);
    const activePolicies = policies.filter((p) => p.active === "true");
    const itemName = data.item?.name || data.item?.short_description || "Catalog Item";

    const policyCard = (p) => {
      const acts = p.actions.length
        ? p.actions
            .map(
              (a) =>
                `<li><strong>${esc(a.variableLabel)}</strong> <span class="cx-varname">${esc(a.variableName || "")}</span> → ${esc(actionSummary(a))}</li>`
            )
            .join("")
        : '<li class="cx-muted">nenhuma ação em variável (pode ser só script)</li>';
      return `<div class="cx-policy ${p.active === "true" ? "" : "cx-inactive"}" data-policy-card="${esc(p.sys_id)}">
        <div class="cx-policy-head">
          <span class="cx-badge">UI Policy</span>
          <strong>${esc(p.short_description || "(sem descrição)")}</strong>
          ${p.active === "true" ? "" : '<span class="cx-tag-off">inativa</span>'}
        </div>
        ${conditionHtml(p, varById)}
        <ul class="cx-actions">${acts}</ul>
        <a class="cx-open" href="/catalog_ui_policy.do?sys_id=${p.sys_id}" target="_blank">abrir policy ↗</a>
      </div>`;
    };

    const scriptCard = (script) => `<div class="cx-script ${script.active === "true" ? "" : "cx-inactive"}" data-script-card="${esc(script.sys_id)}">
      <span class="cx-badge cx-badge-script">Client Script</span>
      <strong>${esc(script.name || "(sem nome)")}</strong>
      ${script.active === "true" ? "" : '<span class="cx-tag-off">inativo</span>'}
      <div class="cx-script-meta">${esc(script.type || "")}${script.resolved_variable_name ? ` · <code>${esc(script.resolved_variable_name)}</code>` : ""}</div>
      <a class="cx-open" href="/catalog_script_client.do?sys_id=${script.sys_id}" target="_blank">abrir script ↗</a>
    </div>`;

    const policyRows = policies.length
      ? policies.map(policyCard).join("")
      : '<p class="cx-muted">Nenhuma Catalog UI Policy neste item.</p>';

    const scriptRows = data.clientScripts.length
      ? data.clientScripts.map(scriptCard).join("")
      : '<p class="cx-muted">Nenhum Client Script neste item.</p>';

    const variableRows = data.variables.length
      ? data.variables.map((variable) => {
          const impact = impactByVariableId.get(variable.sys_id);
          const policyCount = impact?.policies.size || 0;
          const scriptCount = impact?.clientScripts.length || 0;
          return `<button class="cx-variable-row" type="button" data-variable-row="${esc(variable.sys_id)}">
            <span class="cx-variable-main">
              <strong>${esc(variable.question_text || variable.name)}</strong>
              <code>${esc(variable.name)}</code>
            </span>
            <span class="cx-variable-counts">
              ${policyCount ? `<span class="cx-count-policy">UI Policy ×${policyCount}</span>` : ""}
              ${scriptCount ? `<span class="cx-count-script">Client Script ×${scriptCount}</span>` : ""}
              ${!policyCount && !scriptCount ? '<span class="cx-count-none">sem lógica</span>' : ""}
            </span>
          </button>`;
        }).join("")
      : '<p class="cx-muted">Nenhuma variável neste item.</p>';

    const variableDetails = data.variables.map((variable) => {
      const variablePolicies = policies.filter((policy) =>
        policy.actions.some((action) => action.variableId === variable.sys_id)
      );
      const variableScripts = data.clientScripts.filter(
        (script) =>
          script.resolved_variable_id === variable.sys_id ||
          script.resolved_variable_name === variable.name
      );
      return `<div class="cx-variable-detail cx-view-hidden" data-variable-detail="${esc(variable.sys_id)}">
        <button class="cx-back" type="button">← Variáveis</button>
        <div class="cx-variable-title">
          <strong>${esc(variable.question_text || variable.name)}</strong>
          <code>${esc(variable.name)}</code>
        </div>
        <div class="cx-section-title">UI Policies</div>
        ${variablePolicies.length ? variablePolicies.map(policyCard).join("") : '<p class="cx-muted">Nenhuma UI Policy age nesta variável.</p>'}
        <div class="cx-section-title">Client Scripts</div>
        ${variableScripts.length ? variableScripts.map(scriptCard).join("") : '<p class="cx-muted">Nenhum Client Script ligado a esta variável.</p>'}
      </div>`;
    }).join("");

    const panel = renderPanel(`${header(itemName)}<div class="cx-body">
      <div class="cx-stats" role="tablist" aria-label="Visões do Catalog X-Ray">
        <button type="button" data-panel-view="policies"><strong>${activePolicies.length}</strong><span>UI Policies ativas</span></button>
        <button type="button" data-panel-view="variables"><strong>${affectedCount}</strong><span>variáveis afetadas</span></button>
        <button type="button" data-panel-view="scripts"><strong>${data.clientScripts.length}</strong><span>Client Scripts</span></button>
      </div>
      <section data-view-section="policies">${policyRows}</section>
      <section data-view-section="variables" class="cx-view-hidden">
        <div class="cx-variable-list">${variableRows}</div>
        ${variableDetails}
      </section>
      <section data-view-section="scripts" class="cx-view-hidden">${scriptRows}</section>
    </div>`, new Map(policies.map((p) => [p.sys_id, p.catalog_conditions || ""])));

    const showView = (view) => {
      panel.querySelectorAll("[data-panel-view]").forEach((button) => {
        const selected = button.dataset.panelView === view;
        button.classList.toggle("cx-stat-active", selected);
        button.setAttribute("aria-selected", String(selected));
      });
      panel.querySelectorAll("[data-view-section]").forEach((section) => {
        section.classList.toggle("cx-view-hidden", section.dataset.viewSection !== view);
      });
      panel.querySelector(".cx-body")?.scrollTo({ top: 0 });
    };

    const showVariableList = () => {
      panel.querySelector(".cx-variable-list")?.classList.remove("cx-view-hidden");
      panel.querySelectorAll("[data-variable-detail]").forEach((detail) =>
        detail.classList.add("cx-view-hidden")
      );
    };

    const selectVariable = (variableId) => {
      showView("variables");
      panel.querySelector(".cx-variable-list")?.classList.add("cx-view-hidden");
      panel.querySelectorAll("[data-variable-detail]").forEach((detail) => {
        detail.classList.toggle("cx-view-hidden", detail.dataset.variableDetail !== variableId);
      });
      panel.querySelector(".cx-body")?.scrollTo({ top: 0 });
    };

    panelViewController = { showView, selectVariable };
    panel.querySelectorAll("[data-panel-view]").forEach((button) => {
      button.addEventListener("click", () => {
        if (button.dataset.panelView === "variables") showVariableList();
        showView(button.dataset.panelView);
      });
    });
    panel.querySelectorAll("[data-variable-row]").forEach((button) => {
      button.addEventListener("click", () => selectVariable(button.dataset.variableRow));
    });
    panel.querySelectorAll(".cx-back").forEach((button) => {
      button.addEventListener("click", showVariableList);
    });
    showView("policies");
    watchForVariableBadges(impactByVariableId);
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
