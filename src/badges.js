export function createBadgeInjector({
  documentImpl = globalThis.document,
  windowImpl = globalThis.window,
  onBadgeClick,
}) {
  function cssEscape(value) {
    return windowImpl.CSS?.escape
      ? windowImpl.CSS.escape(value)
      : String(value).replace(/["\\]/g, "\\$&");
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
      const found = documentImpl.querySelector(selector);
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
      const control = documentImpl.querySelector(selector);
      if (!control || control.closest("#catalog-xray-panel")) continue;
      const container = control.closest(
        ".form-group, .form-field, tr, .catalog-variable, [class*='field']",
      );
      const label = container?.querySelector("label");
      if (label) return label;
      if (control.id) {
        const linked = documentImpl.querySelector(
          `label[for="${cssEscape(control.id)}"]`,
        );
        if (linked) return linked;
      }
    }

    const question = (variable.question_text || "").trim().toLowerCase();
    if (question) {
      return (
        [...documentImpl.querySelectorAll("label")].find(
          (label) =>
            !label.closest("#catalog-xray-panel") &&
            label.textContent
              .replace(/\s+/g, " ")
              .trim()
              .toLowerCase()
              .replace(/\*$/, "")
              .trim() === question,
        ) || null
      );
    }

    return null;
  }

  function findRelatedListQuestionCell(variable) {
    const anchors = [...documentImpl.querySelectorAll('a[href*="item_option_new"]')];
    const anchor = anchors.find((candidate) => {
      const href = decodeURIComponent(candidate.getAttribute("href") || "");
      return href.includes(variable.sys_id) && !candidate.closest("#catalog-xray-panel");
    });
    const row =
      anchor?.closest("tr") ||
      documentImpl.querySelector(
        `tr[data-sys-id="${variable.sys_id}"], tr[sys_id="${variable.sys_id}"]`,
      );
    if (!row) return null;

    const cells = [...row.querySelectorAll("td")];
    const question = (variable.question_text || "").trim().toLowerCase();
    const name = (variable.name || "").trim().toLowerCase();
    return (
      cells.find((cell) => {
        const text = cell.textContent.replace(/\s+/g, " ").trim().toLowerCase();
        return text === question || text === name;
      }) ||
      cells[2] ||
      anchor?.closest("td") ||
      null
    );
  }

  function createVariableBadges(impact, surface) {
    const wrap = documentImpl.createElement("span");
    wrap.className = "cx-variable-badges";
    wrap.dataset.variableId = impact.variable.sys_id;
    wrap.dataset.surface = surface;

    const makeBadge = (kind, count, title) => {
      if (!count) return;
      const badge = documentImpl.createElement("button");
      badge.type = "button";
      badge.className = `cx-variable-badge cx-variable-badge-${kind}`;
      const label = kind === "policy" ? "UI Policy" : "Client Script";
      badge.setAttribute("aria-label", `${label}: ${count}`);
      badge.innerHTML = `${
        kind === "policy"
          ? '<svg class="cx-variable-badge-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg>'
          : '<svg class="cx-variable-badge-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="m8 7-5 5 5 5M16 7l5 5-5 5"/></svg>'
      }<span>${label}</span><span class="cx-variable-badge-count">${count}</span>`;
      badge.title = title;
      badge.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        onBadgeClick({
          variableId: impact.variable.sys_id,
          kind,
          policyIds: kind === "policy" ? [...impact.policies.keys()] : [],
          scriptIds:
            kind === "script"
              ? impact.clientScripts.map((script) => script.sys_id)
              : [],
        });
      });
      wrap.appendChild(badge);
    };

    makeBadge(
      "policy",
      impact.policies.size,
      [...impact.policies.values()]
        .map((policy) => policy.short_description || "UI Policy")
        .join("\n"),
    );
    makeBadge(
      "script",
      impact.clientScripts.length,
      impact.clientScripts
        .map((script) => `${script.name} (${script.type})`)
        .join("\n"),
    );

    return wrap;
  }

  function inject(impactByVariableId) {
    let missing = 0;

    for (const impact of impactByVariableId.values()) {
      if (!impact.policies.size && !impact.clientScripts.length) continue;

      const targets = [
        {
          surface: "related-list",
          element: findRelatedListQuestionCell(impact.variable),
        },
        { surface: "form", element: findVariableLabel(impact.variable) },
      ].filter((target) => target.element);

      if (!targets.length) {
        missing += 1;
        continue;
      }

      for (const target of targets) {
        const existing = target.element.querySelector(
          `.cx-variable-badges[data-variable-id="${impact.variable.sys_id}"][data-surface="${target.surface}"]`,
        );
        if (!existing) {
          target.element.appendChild(createVariableBadges(impact, target.surface));
        }
      }
    }

    return missing;
  }

  function watch(impactByVariableId) {
    if (!inject(impactByVariableId)) return;

    let timer = null;
    const observer = new windowImpl.MutationObserver(() => {
      windowImpl.clearTimeout(timer);
      timer = windowImpl.setTimeout(() => {
        if (!inject(impactByVariableId)) observer.disconnect();
      }, 250);
    });

    observer.observe(documentImpl.body, { childList: true, subtree: true });
    windowImpl.setTimeout(() => observer.disconnect(), 15000);
  }

  return { inject, watch };
}
