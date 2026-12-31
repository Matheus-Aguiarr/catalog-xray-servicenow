# Catalog X-Ray para ServiceNow

[English](README.md) | [Português](README.pt-BR.md)

Veja quais Catalog UI Policies e Client Scripts afetam cada variável de um Catalog Item do ServiceNow, sem precisar caçar registros em várias tabelas.

O Catalog X-Ray é uma extensão do Chrome para desenvolvedores e administradores ServiceNow. Ao abrir um Catalog Item, ele mostra diretamente na related list de variáveis quantas UI Policies e Client Scripts ativos estão ligados a cada variável. Clique em um badge ou use o painel flutuante para inspecionar a lógica daquele campo.

![Demonstração do Catalog X-Ray: badges na related list de variáveis abrindo a lógica de UI Policy e Client Script de uma variável](docs/demo.gif)

## Por quê

Entender por que uma variável do catálogo aparece, some, fica obrigatória ou muda de comportamento normalmente exige pular entre o Catalog Item, UI Policies, UI Policy Actions e Client Scripts.

O Catalog X-Ray coloca esse mapa onde o trabalho acontece: do lado da própria variável.

## Funcionalidades

- **Badges na related list de Variables** mostrando `UI Policy ×N` e `Client Script ×N` ao lado de cada variável afetada.
- Os badges também aparecem ao lado dos labels no formulário do catálogo/Try It quando os labels podem ser identificados.
- **Cards de resumo clicáveis**:
  - **UI Policies ativas** mostra a lista geral de UI Policies do item.
  - **Variáveis afetadas** lista as variáveis e suas contagens de lógica; ao selecionar uma, mostra suas UI Policies e Client Scripts.
  - **Client Scripts** mostra a lista geral de Client Scripts do item.
- Condições das UI Policies em formato legível, com nome técnico da variável, operador e valor, em vez de mostrar só a encoded query crua.
- Botão para copiar a encoded query original com um clique.
- Links diretos para abrir cada registro de UI Policy ou Client Script.
- Client Scripts resolvidos por `cat_variable` (`IO:<sys_id>`) e por `variable_name`, para scripts onChange continuarem ligados à variável correta.
- Painel flutuante que pode ser arrastado para qualquer lugar da tela.
- Controles para minimizar, expandir e fechar.
- Atalho de teclado configurável para abrir/fechar o painel. O padrão é **Alt + X**.
- O popup da extensão permite alternar o painel e ativar o Catalog X-Ray em um domínio ServiceNow customizado.
- **Alt + Shift + X** também alterna o painel.
- Domínios ServiceNow customizados podem ser ativados uma origem por vez pelo popup da extensão.
- A posição do painel e a preferência de atalho ficam salvas localmente no Chrome.
- Tema claro/escuro em vidro que acompanha a instância ServiceNow, com opção Auto / Claro / Escuro nas configurações.

![Catalog X-Ray alternando entre os temas escuro e claro](docs/theme.gif)

![Painel do Catalog X-Ray sendo arrastado e restaurado para a posição padrão](docs/drag.gif)

## Instalação local

O Catalog X-Ray ainda não está na Chrome Web Store. Para testar a versão atual:

1. Clone este repositório:

   ```bash
   git clone https://github.com/Matheus-Aguiarr/catalog-xray-servicenow.git
   cd catalog-xray-servicenow
   ```

2. Instale as dependências e gere a extensão:

   ```bash
   npm ci
   npm run build
   ```

3. Abra `chrome://extensions` no Chrome.
4. Ative o **Modo do desenvolvedor**.
5. Clique em **Carregar sem compactação**.
6. Selecione a pasta `dist/` gerada.
7. Abra um Catalog Item em uma instância ServiceNow.
8. Veja a related list **Variables** ou use o painel do Catalog X-Ray no canto da tela.

Para atualizar depois de baixar uma nova versão, rode `npm run build` novamente, clique no botão de recarregar do Catalog X-Ray em `chrome://extensions` e atualize a página do ServiceNow.

Use uma instância pessoal de desenvolvimento ao testar novas versões.

### Domínios ServiceNow customizados

Instâncias em `*.service-now.com` funcionam automaticamente. Se a sua instância usa um domínio customizado, abra essa instância, clique no ícone do Catalog X-Ray e escolha **Ativar nesta instância**. O Chrome pede acesso apenas àquela origem HTTPS exata; o Catalog X-Ray não pede acesso a todos os sites. Depois, você pode desativar esse domínio pelo mesmo popup.

## Como usar

### Pela related list

Na related list **Variables** do Catalog Item, variáveis afetadas exibem badges como:

```text
Idade  UI Policy ×1  Client Script ×1
```

Clicar em um badge abre o painel naquela variável e destaca a UI Policy ou o Client Script correspondente.

### Pelo painel

Os três cards no topo do painel são a navegação:

- **UI Policies ativas**: todas as UI Policies ligadas diretamente ao Catalog Item.
- **Variáveis afetadas**: escolha uma variável para ver só a lógica ligada a ela.
- **Client Scripts**: todos os Catalog Client Scripts ligados diretamente ao item.

Arraste o painel pela barra superior. Use o botão de engrenagem para alterar o atalho de abrir/fechar ou restaurar a posição padrão do painel.

## Privacidade

Nenhum dado do catálogo sai da instância ServiceNow.

- `https://*.service-now.com/*` é ativado automaticamente.
- Um domínio ServiceNow customizado só roda depois que você aprova aquela origem HTTPS exata no popup da extensão.
- A extensão não pede `<all_urls>`.
- Ela usa sua sessão ServiceNow já logada.
- Ela consulta essa mesma instância pela Table API.
- Não há servidor externo, conta, analytics ou rastreamento.
- O armazenamento local do Chrome é usado apenas para a posição do painel e a preferência de atalho.

## Como funciona

O content script detecta um Catalog Item ou RITM pela URL da página, lê o `sys_id` do item e consulta a Table API da instância:

| Tabela | Finalidade |
| --- | --- |
| `sc_cat_item` | Nome e identidade do Catalog Item |
| `item_option_new` | Variáveis pertencentes ao item |
| `catalog_ui_policy` | UI Policies ligadas ao item, incluindo `catalog_conditions` |
| `catalog_ui_policy_action` | O que cada policy faz em cada variável |
| `catalog_script_client` | Client Scripts ligados ao item e às suas variáveis |

Depois, a extensão monta um mapa de impacto variável por variável e injeta os badges na related list e no formulário do catálogo.

## Desenvolvimento

O código-fonte é separado por responsabilidade em `src/`: detecção de contexto da página, acesso à API do ServiceNow, mapa de dados do catálogo, parser de condições, painel/configurações, badges, popup e registro de domínios customizados. Os estilos ficam em `styles/`, e a extensão carregável pelo Chrome é gerada em `dist/`.

```bash
npm run build
npm test
npm run check
```

## Status

Versão atual: **0.6.0**

O Catalog X-Ray é um projeto pessoal independente e não é afiliado à ServiceNow.
