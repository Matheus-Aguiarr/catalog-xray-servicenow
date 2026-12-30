// Catalog X-Ray - background service worker (sessao 1)
// Unica funcao: ler o token da sessao (g_ck) no contexto principal da pagina,
// porque o content script roda isolado e nao enxerga variaveis da pagina.
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type !== "GET_TOKEN" || !sender.tab) return;
  chrome.scripting
    .executeScript({
      target: { tabId: sender.tab.id, frameIds: [sender.frameId] },
      world: "MAIN",
      func: () => window.g_ck || null,
    })
    .then((results) => sendResponse({ token: results?.[0]?.result || null }))
    .catch(() => sendResponse({ token: null }));
  return true; // resposta assincrona
});

async function toggleCatalogXray(tab) {
  if (!tab?.id) return;
  try {
    await chrome.tabs.sendMessage(tab.id, { type: "TOGGLE_CATALOG_XRAY" });
  } catch (e) {
    // A pagina atual nao tem um Catalog Item/RITM detectado.
  }
}

chrome.action.onClicked.addListener(toggleCatalogXray);
chrome.commands.onCommand.addListener(async (command) => {
  if (command !== "toggle-catalog-xray") return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  toggleCatalogXray(tab);
});
