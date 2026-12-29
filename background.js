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
