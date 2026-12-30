// Catalog X-Ray
// Detecta um Catalog Item (ou RITM) na página, busca as Catalog UI Policies
// e Client Scripts dele na Table API usando a sessão logada, e mostra um
// painel com a contagem e o resumo de cada policy.
// Nenhum dado sai da instância: é o navegador falando com o próprio ServiceNow.

import { createBadgeInjector } from "./badges.js";
import { detectContext } from "./context.js";
import { createPanelController } from "./panel.js";
import { renderCatalogView } from "./panel-views.js";
import { createServiceNowClient, loadCatalogData } from "./servicenow-api.js";
import { createSettingsStore } from "./settings.js";

if (!window.__catalogXrayLoaded) {
  window.__catalogXrayLoaded = true;

  const settingsStore = createSettingsStore(chrome.storage.local);
  const panel = createPanelController({ settingsStore });
  const badges = createBadgeInjector({
    onBadgeClick({ variableId, policyIds, scriptIds }) {
      panel.selectVariable(variableId);
      panel.focusItems(policyIds, scriptIds);
    },
  });

  panel.init();

  async function main() {
    const context = detectContext(window.location.href);
    if (!context) return;

    panel.renderLoading();
    try {
      const data = await loadCatalogData(context, createServiceNowClient());
      const view = renderCatalogView(data);
      const panelElement = panel.render(view.title, view.bodyHtml, view.queriesByPolicyId);
      panel.setViewController(view.bind(panelElement));
      badges.watch(view.impactByVariableId);
    } catch (error) {
      console.error("[Catalog X-Ray]", error);
      panel.renderError(error);
    }
  }

  main();
}
