# Catalog X-Ray for ServiceNow

[English](README.md) | [Português](README.pt-BR.md)

See which Catalog UI Policies and Client Scripts affect each variable of a ServiceNow Catalog Item, without hunting through tables.

Catalog X-Ray is a Chrome extension for ServiceNow developers and administrators. Open a Catalog Item and it shows, directly in the Variables related list, how many active UI Policies and Client Scripts are linked to each variable. Click a badge or use the floating panel to inspect the logic behind that field.

## Why

Understanding why a catalog variable appears, disappears, becomes mandatory, or changes behavior usually means jumping between the Catalog Item, UI Policies, UI Policy Actions, and Client Scripts.

Catalog X-Ray puts that map where the work happens: beside the variable itself.

## Features

- **Badges in the Variables related list** showing `UI Policy ×N` and `Client Script ×N` beside each affected variable.
- Badges also appear beside variable labels in the catalog form/Try It view when the labels can be identified.
- **Clickable summary cards**:
  - **Active UI Policies** shows the general UI Policy list for the item.
  - **Affected variables** lists the variables and their logic counts; selecting one shows its UI Policies and Client Scripts.
  - **Client Scripts** shows the general Client Script list for the item.
- Readable UI Policy conditions using the variable technical name, operator, and value instead of only the raw encoded query.
- One-click copy button for the original encoded query.
- Direct links to open each UI Policy or Client Script record.
- Client Scripts are resolved by both `cat_variable` (`IO:<sys_id>`) and `variable_name`, so onChange scripts stay linked to the right variable.
- Floating panel that can be dragged anywhere on screen.
- Minimize, expand, and close controls.
- Configurable keyboard shortcut to open/close the panel. The default is **Alt + X**.
- The extension icon and **Alt + Shift + X** also toggle the panel.
- Panel position and shortcut preference are saved locally in Chrome.

## Install locally

Catalog X-Ray is not on the Chrome Web Store yet. To test the current version:

1. Clone this repository:

   ```bash
   git clone https://github.com/Matheus-Aguiarr/catalog-xray-servicenow.git
   ```

2. Open `chrome://extensions` in Chrome.
3. Enable **Developer mode**.
4. Click **Load unpacked**.
5. Select the cloned repository folder, the one containing `manifest.json`.
6. Open a Catalog Item in a ServiceNow instance.
7. Look at the **Variables** related list or use the Catalog X-Ray panel in the corner of the screen.

To update after pulling a new version, click the reload button for Catalog X-Ray in `chrome://extensions` and refresh the ServiceNow page.

Use a personal developer instance while testing new versions.

## How to use

### From the related list

In the Catalog Item **Variables** related list, affected variables display badges such as:

```text
Idade  UI Policy ×1  Client Script ×1
```

Clicking a badge opens the panel on that variable and highlights the corresponding UI Policy or Client Script.

### From the panel

The three cards at the top of the panel are navigation:

- **Active UI Policies**: every UI Policy linked directly to the Catalog Item.
- **Affected variables**: choose a variable to see only the logic linked to it.
- **Client Scripts**: every Catalog Client Script linked directly to the item.

Drag the panel by its top bar. Use the gear button to change the open/close shortcut or restore the default panel position.

## Privacy

No catalog data leaves the ServiceNow instance.

- The extension runs only on `https://*.service-now.com/*` pages.
- It uses your existing logged-in ServiceNow session.
- It queries that same instance through the Table API.
- There is no external server, account, analytics, or tracking.
- Chrome local storage is used only for the panel position and keyboard shortcut preference.

## How it works

The content script detects a Catalog Item or RITM from the page URL, reads the item `sys_id`, and queries the instance Table API:

| Table | Purpose |
| --- | --- |
| `sc_cat_item` | Catalog Item name and identity |
| `item_option_new` | Variables belonging to the item |
| `catalog_ui_policy` | UI Policies linked to the item, including `catalog_conditions` |
| `catalog_ui_policy_action` | What each policy does to each variable |
| `catalog_script_client` | Client Scripts linked to the item and their variables |

The extension then builds a variable-by-variable impact map and injects the badges into the related list and catalog form.

## Current limitations

- UI Policies and Client Scripts linked through a **Variable Set** are not included yet.
- Only logic linked directly to the Catalog Item is mapped.
- Client Script badges are shown for scripts linked to a specific variable, typically `onChange` scripts. Item-wide scripts such as `onLoad` and `onSubmit` still appear in the general Client Scripts view.
- Badge counts include active logic. Inactive records can still be inspected in the panel lists.

## Roadmap

- [x] Floating panel with UI Policy details
- [x] Badges beside variables in the related list
- [x] Clickable UI Policy, variable, and Client Script views
- [x] Readable conditions with encoded-query copy
- [x] Draggable panel with configurable shortcut
- [ ] Variable Set UI Policies and Client Scripts
- [ ] Show which UI Policies are firing with the current form values
- [ ] Richer RITM view
- [ ] Screenshots and demo GIF
- [ ] Chrome Web Store release

## Status

Current version: **0.4.2**

Catalog X-Ray is an independent personal project and is not affiliated with ServiceNow.
