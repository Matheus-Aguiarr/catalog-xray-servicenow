import { buildCatalogMap } from "./catalog-data.js";
import { parseCondition } from "./condition-parser.js";

export function escapeHtml(value) {
  return String(value ?? "").replace(
    /[&<>"']/g,
    (character) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[character],
  );
}

export function conditionHtml(policy, variableById) {
  const raw = policy.catalog_conditions || "";
  if (!raw) {
    return '<div class="cx-cond"><span class="cx-cond-label">when</span><span class="cx-muted">no condition</span></div>';
  }

  const clauses = parseCondition(raw, variableById)
    .map((clause, index) => {
      const joiner = index ? `<span class="cx-joiner">${clause.joiner}</span>` : "";
      const value = clause.value
        ? `<span class="cx-cond-value">${escapeHtml(clause.value)}</span>`
        : "";
      const label =
        clause.label && clause.label !== clause.field
          ? `<span class="cx-cond-question">${escapeHtml(clause.label)}</span>`
          : "";
      return `${joiner}<span class="cx-clause" title="${escapeHtml(clause.label || clause.field)}">
          <span class="cx-cond-field">${escapeHtml(clause.field)}</span>
          ${label}
          <span class="cx-cond-operator">${escapeHtml(clause.operator)}</span>
          ${value}
        </span>`;
    })
    .join("");

  return `<div class="cx-cond">
      <span class="cx-cond-label">when</span>
      <span class="cx-clauses">${clauses}</span>
      <button class="cx-copy-query" type="button" data-policy-id="${escapeHtml(policy.sys_id)}" title="Copy encoded query" aria-label="Copy encoded query">⧉</button>
    </div>`;
}

export function actionSummary(action) {
  const parts = [];
  if (action.visible === "true") parts.push("mostra");
  if (action.visible === "false") parts.push("esconde");
  if (action.mandatory === "true") parts.push("obrigatorio");
  if (action.disabled === "true") parts.push("somente leitura");
  if (action.cleared === "true") parts.push("limpa valor");
  if (action.value_action === "setValue") parts.push(`define "${action.value}"`);
  if (action.value_action === "clearValue") parts.push("limpa valor");
  return parts.join(" + ") || "sem acao";
}

export function renderCatalogView(data) {
  const { policies, affectedCount, varById, impactByVariableId } = buildCatalogMap(data);
  const activePolicies = policies.filter((policy) => policy.active === "true");
  const itemName = data.item?.name || data.item?.short_description || "Catalog Item";

  const policyCard = (policy) => {
    const actions = policy.actions.length
      ? policy.actions
          .map(
            (action) =>
              `<li><strong>${escapeHtml(action.variableLabel)}</strong> <span class="cx-varname">${escapeHtml(action.variableName || "")}</span> → ${escapeHtml(actionSummary(action))}</li>`,
          )
          .join("")
      : '<li class="cx-muted">nenhuma ação em variável (pode ser só script)</li>';

    return `<div class="cx-policy ${policy.active === "true" ? "" : "cx-inactive"}" data-policy-card="${escapeHtml(policy.sys_id)}">
        <div class="cx-policy-head">
          <span class="cx-badge">UI Policy</span>
          <strong>${escapeHtml(policy.short_description || "(sem descrição)")}</strong>
          ${policy.active === "true" ? "" : '<span class="cx-tag-off">inativa</span>'}
        </div>
        ${conditionHtml(policy, varById)}
        <ul class="cx-actions">${actions}</ul>
        <a class="cx-open" href="/catalog_ui_policy.do?sys_id=${escapeHtml(policy.sys_id)}" target="_blank" rel="noopener noreferrer">abrir policy ↗</a>
      </div>`;
  };

  const scriptCard = (script) => `<div class="cx-script ${script.active === "true" ? "" : "cx-inactive"}" data-script-card="${escapeHtml(script.sys_id)}">
      <span class="cx-badge cx-badge-script">Client Script</span>
      <strong>${escapeHtml(script.name || "(sem nome)")}</strong>
      ${script.active === "true" ? "" : '<span class="cx-tag-off">inativo</span>'}
      <div class="cx-script-meta">${escapeHtml(script.type || "")}${script.resolved_variable_name ? ` · <code>${escapeHtml(script.resolved_variable_name)}</code>` : ""}</div>
      <a class="cx-open" href="/catalog_script_client.do?sys_id=${escapeHtml(script.sys_id)}" target="_blank" rel="noopener noreferrer">abrir script ↗</a>
    </div>`;

  const policyRows = policies.length
    ? policies.map(policyCard).join("")
    : '<p class="cx-muted">Nenhuma Catalog UI Policy neste item.</p>';

  const scriptRows = data.clientScripts.length
    ? data.clientScripts.map(scriptCard).join("")
    : '<p class="cx-muted">Nenhum Client Script neste item.</p>';

  const variableRows = data.variables.length
    ? data.variables
        .map((variable) => {
          const impact = impactByVariableId.get(variable.sys_id);
          const policyCount = impact?.policies.size || 0;
          const scriptCount = impact?.clientScripts.length || 0;
          return `<button class="cx-variable-row" type="button" data-variable-row="${escapeHtml(variable.sys_id)}">
            <span class="cx-variable-main">
              <strong>${escapeHtml(variable.question_text || variable.name)}</strong>
              <code>${escapeHtml(variable.name)}</code>
            </span>
            <span class="cx-variable-counts">
              ${policyCount ? `<span class="cx-count-policy">UI Policy ×${policyCount}</span>` : ""}
              ${scriptCount ? `<span class="cx-count-script">Client Script ×${scriptCount}</span>` : ""}
              ${!policyCount && !scriptCount ? '<span class="cx-count-none">sem lógica</span>' : ""}
            </span>
          </button>`;
        })
        .join("")
    : '<p class="cx-muted">Nenhuma variável neste item.</p>';

  const variableDetails = data.variables
    .map((variable) => {
      const variablePolicies = policies.filter((policy) =>
        policy.actions.some((action) => action.variableId === variable.sys_id),
      );
      const variableScripts = data.clientScripts.filter(
        (script) =>
          script.resolved_variable_id === variable.sys_id ||
          script.resolved_variable_name === variable.name,
      );

      return `<div class="cx-variable-detail cx-view-hidden" data-variable-detail="${escapeHtml(variable.sys_id)}">
        <button class="cx-back" type="button">← Variáveis</button>
        <div class="cx-variable-title">
          <strong>${escapeHtml(variable.question_text || variable.name)}</strong>
          <code>${escapeHtml(variable.name)}</code>
        </div>
        <div class="cx-section-title">UI Policies</div>
        ${variablePolicies.length ? variablePolicies.map(policyCard).join("") : '<p class="cx-muted">Nenhuma UI Policy age nesta variável.</p>'}
        <div class="cx-section-title">Client Scripts</div>
        ${variableScripts.length ? variableScripts.map(scriptCard).join("") : '<p class="cx-muted">Nenhum Client Script ligado a esta variável.</p>'}
      </div>`;
    })
    .join("");

  const warnings = (data.warnings || [])
    .map((warning) => `<p class="cx-muted">${escapeHtml(warning)}</p>`)
    .join("");

  const bodyHtml = `<div class="cx-body">${warnings}
      <div class="cx-stats" role="tablist" aria-label="Visões do Catalog X-Ray" data-active-index="0">
        <span class="cx-stats-indicator" aria-hidden="true"></span>
        <button type="button" role="tab" data-panel-view="policies"><strong>${activePolicies.length}</strong><span>UI Policies ativas</span></button>
        <button type="button" role="tab" data-panel-view="variables"><strong>${affectedCount}</strong><span>variáveis afetadas</span></button>
        <button type="button" role="tab" data-panel-view="scripts"><strong>${data.clientScripts.length}</strong><span>Client Scripts</span></button>
      </div>
      <section data-view-section="policies">${policyRows}</section>
      <section data-view-section="variables" class="cx-view-hidden">
        <div class="cx-variable-list">${variableRows}</div>
        ${variableDetails}
      </section>
      <section data-view-section="scripts" class="cx-view-hidden">${scriptRows}</section>
    </div>`;

  function bind(panel) {
    const viewOrder = ["policies", "variables", "scripts"];
    let currentView = null;

    const animateIn = (element) => {
      if (!element) return;
      element.classList.remove("cx-view-enter");
      void element.offsetWidth;
      element.classList.add("cx-view-enter");
    };

    const showView = (view, { animate = true } = {}) => {
      const changed = currentView !== view;
      currentView = view;
      const stats = panel.querySelector(".cx-stats");
      if (stats) stats.dataset.activeIndex = String(viewOrder.indexOf(view));

      panel.querySelectorAll("[data-panel-view]").forEach((button) => {
        const selected = button.dataset.panelView === view;
        button.classList.toggle("cx-stat-active", selected);
        button.setAttribute("aria-selected", String(selected));
      });
      panel.querySelectorAll("[data-view-section]").forEach((section) => {
        const selected = section.dataset.viewSection === view;
        section.classList.toggle("cx-view-hidden", !selected);
        if (selected && changed && animate) animateIn(section);
      });
      panel.querySelector(".cx-body")?.scrollTo({ top: 0 });
    };

    const showVariableList = ({ animate = true } = {}) => {
      const list = panel.querySelector(".cx-variable-list");
      list?.classList.remove("cx-view-hidden");
      panel
        .querySelectorAll("[data-variable-detail]")
        .forEach((detail) => detail.classList.add("cx-view-hidden"));
      if (animate) animateIn(list);
    };

    const selectVariable = (variableId) => {
      showView("variables");
      panel.querySelector(".cx-variable-list")?.classList.add("cx-view-hidden");
      panel.querySelectorAll("[data-variable-detail]").forEach((detail) => {
        const selected = detail.dataset.variableDetail === variableId;
        detail.classList.toggle("cx-view-hidden", !selected);
        if (selected) animateIn(detail);
      });
      panel.querySelector(".cx-body")?.scrollTo({ top: 0 });
    };

    panel.querySelectorAll("[data-panel-view]").forEach((button) => {
      button.addEventListener("click", () => {
        if (button.dataset.panelView === "variables") {
          showVariableList({ animate: false });
        }
        showView(button.dataset.panelView);
      });
    });
    panel.querySelectorAll("[data-variable-row]").forEach((button) => {
      button.addEventListener("click", () => selectVariable(button.dataset.variableRow));
    });
    panel.querySelectorAll(".cx-back").forEach((button) => {
      button.addEventListener("click", () => showVariableList());
    });

    showView("policies", { animate: false });
    return { showView, selectVariable };
  }

  return {
    title: itemName,
    bodyHtml,
    queriesByPolicyId: new Map(
      policies.map((policy) => [policy.sys_id, policy.catalog_conditions || ""]),
    ),
    impactByVariableId,
    bind,
  };
}
