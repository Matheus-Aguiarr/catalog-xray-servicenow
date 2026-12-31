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
    return '<div class="cx-flow-step"><span class="cx-flow-label">SE</span><div class="cx-clauses"><span class="cx-clause"><span class="cx-cond-field">sempre</span></span></div></div>';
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

  return `<div class="cx-flow-step">
      <span class="cx-flow-label">SE</span>
      <span class="cx-clauses">${clauses}</span>
      <button class="cx-copy-query" type="button" data-policy-id="${escapeHtml(policy.sys_id)}" title="Copiar encoded query" aria-label="Copiar encoded query">⧉</button>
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

const ICONS = {
  policy:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg>',
  script:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="m8 7-5 5 5 5M16 7l5 5-5 5M13 4l-2 16"/></svg>',
  show:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>',
  hide:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 3l18 18M10.6 6.2A9.8 9.8 0 0 1 12 6c6.5 0 10 6 10 6a17.6 17.6 0 0 1-3.2 3.5M6.6 6.9C3.4 8.8 2 12 2 12s3.5 6 10 6c1.5 0 2.9-.3 4.1-.8"/></svg>',
  lock:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
  clear:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m7 21-4.3-4.3a2 2 0 0 1 0-2.8L12 4.6a2 2 0 0 1 2.8 0l6.1 6.1a2 2 0 0 1 0 2.8L13 21H7Z"/><path d="M7 21h14M9 11l5 5"/></svg>',
  value:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M5 7h14M5 12h14M5 17h8"/></svg>',
};

export function actionEffects(action) {
  const effects = [];
  if (action.visible === "true") effects.push({ icon: "show", label: "Mostrar" });
  if (action.visible === "false") effects.push({ icon: "hide", label: "Esconder" });
  if (action.mandatory === "true") {
    effects.push({ icon: "mandatory", label: "Obrigatório" });
  }
  if (action.disabled === "true") {
    effects.push({ icon: "lock", label: "Somente leitura" });
  }
  if (action.cleared === "true" || action.value_action === "clearValue") {
    effects.push({ icon: "clear", label: "Limpar valor" });
  }
  if (action.value_action === "setValue") {
    effects.push({ icon: "value", label: `Definir “${action.value}”` });
  }
  return effects;
}

function effectHtml(effect) {
  const icon =
    effect.icon === "mandatory"
      ? '<span class="cx-effect-asterisk" aria-hidden="true">*</span>'
      : ICONS[effect.icon];
  return `<span class="cx-effect cx-effect-${effect.icon}">${icon}${escapeHtml(effect.label)}</span>`;
}

function cardHeader(kind, eyebrow, name, active) {
  return `<div class="cx-card-head">
      <span class="cx-type-icon cx-type-icon-${kind}">${ICONS[kind]}</span>
      <span class="cx-card-heading">
        <span class="cx-eyebrow">${eyebrow}</span>
        <strong>${escapeHtml(name)}</strong>
      </span>
      <span class="cx-status ${active ? "" : "cx-status-off"}">${active ? "ATIVA" : "INATIVA"}</span>
    </div>`;
}

export function renderCatalogView(data) {
  const { policies, affectedCount, varById, impactByVariableId } = buildCatalogMap(data);
  const activePolicies = policies.filter((policy) => policy.active === "true");
  const itemName = data.item?.name || data.item?.short_description || "Catalog Item";

  const policyCard = (policy) => {
    const actions = policy.actions.length
      ? policy.actions
          .map((action) => {
            const effects = actionEffects(action);
            return `<div class="cx-action-row">
              <div class="cx-effects">
                ${effects.length ? effects.map(effectHtml).join("") : '<span class="cx-muted">sem ação configurada</span>'}
              </div>
              <div class="cx-action-target">
                em <strong>${escapeHtml(action.variableLabel)}</strong>
                ${action.variableName ? `<code>${escapeHtml(action.variableName)}</code>` : ""}
              </div>
            </div>`;
          })
          .join("")
      : '<p class="cx-muted">Nenhuma ação em variável (pode ser só script).</p>';

    const meta = [
      policy.on_load === "true" ? "onLoad" : "",
      policy.reverse_if_false === "true" ? "reverse if false" : "",
      policy.order ? `ordem ${policy.order}` : "",
    ]
      .filter(Boolean)
      .join(" · ");

    return `<article class="cx-policy ${policy.active === "true" ? "" : "cx-inactive"}" data-policy-card="${escapeHtml(policy.sys_id)}">
        ${cardHeader("policy", "UI Policy", policy.short_description || "(sem descrição)", policy.active === "true")}
        <div class="cx-flow">
          ${conditionHtml(policy, varById)}
          <div class="cx-flow-arrow" aria-hidden="true"><span>↓</span><span>ENTÃO</span></div>
          <div class="cx-flow-step">
            <span class="cx-flow-label">AÇÃO</span>
            <div class="cx-action-list">${actions}</div>
          </div>
        </div>
        <div class="cx-card-foot">
          <span class="cx-card-meta">${escapeHtml(meta)}</span>
          <a class="cx-open" href="/catalog_ui_policy.do?sys_id=${escapeHtml(policy.sys_id)}" target="_blank" rel="noopener noreferrer">Abrir policy ↗</a>
        </div>
      </article>`;
  };

  const scriptCard = (script) => {
    const variable = script.resolved_variable_name || "";
    const triggerLine =
      script.type === "onChange" && variable
        ? `${variable} muda`
        : script.type === "onLoad"
          ? "formulário carrega"
          : script.type === "onSubmit"
            ? "formulário é enviado"
            : script.type === "onCellEdit"
              ? "célula é editada"
              : "gatilho acontece";

    return `<article class="cx-script ${script.active === "true" ? "" : "cx-inactive"}" data-script-card="${escapeHtml(script.sys_id)}">
      ${cardHeader("script", "Client Script", script.name || "(sem nome)", script.active === "true")}
      <div class="cx-codebox">
        <div class="cx-codebar"><span>&lt;/&gt; catalog_script_client</span><span>${escapeHtml(script.type || "")}</span></div>
        <div class="cx-codelines">
          <div><span>1</span><code>${escapeHtml(triggerLine)}</code></div>
          <div><span>2</span><code>→ executa este script</code></div>
        </div>
      </div>
      <div class="cx-trigger-chips">
        <span>gatilho: <code>${escapeHtml(script.type || "—")}</code></span>
        ${variable ? `<span>variável: <code>${escapeHtml(variable)}</code></span>` : ""}
      </div>
      <div class="cx-card-foot">
        <span class="cx-card-meta">sem resumo inventado</span>
        <a class="cx-open" href="/catalog_script_client.do?sys_id=${escapeHtml(script.sys_id)}" target="_blank" rel="noopener noreferrer">Abrir script ↗</a>
      </div>
    </article>`;
  };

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
