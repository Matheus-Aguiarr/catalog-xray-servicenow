export const SYS_ID_PATTERN = /^[0-9a-f]{32}$/i;

export function detectContext(urlValue) {
  const url = new URL(urlValue);
  const params = url.searchParams;
  const haystack = decodeURIComponent(url.pathname + "?" + url.search);

  // Try It / portal: sysparm_id ou sys_id do item.
  const tryItId = params.get("sysparm_id");
  if (tryItId && SYS_ID_PATTERN.test(tryItId) && /cat_item|servicecatalog/i.test(haystack)) {
    return { kind: "item", sysId: tryItId };
  }

  if (params.get("id") === "sc_cat_item" && SYS_ID_PATTERN.test(params.get("sys_id") || "")) {
    return { kind: "item", sysId: params.get("sys_id") };
  }

  // Formulário clássico / Next Experience: tabela + sys_id na URL.
  const sysId = params.get("sys_id");
  if (sysId && SYS_ID_PATTERN.test(sysId)) {
    if (/sc_cat_item/.test(haystack)) return { kind: "item", sysId };
    if (/sc_req_item/.test(haystack)) return { kind: "ritm", sysId };
  }

  return null;
}
