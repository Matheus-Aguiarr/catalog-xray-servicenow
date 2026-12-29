# Catalog X-Ray para ServiceNow

[English](README.md) | [Português](README.pt-BR.md)

Veja quais Catalog UI Policies e Client Scripts afetam cada variável de um Catalog Item do ServiceNow, sem precisar caçar registros em várias tabelas.

O Catalog X-Ray é uma extensão do Chrome para desenvolvedores e administradores ServiceNow. Ao abrir um Catalog Item, ele mostra diretamente na related list de variáveis quantas UI Policies e Client Scripts ativos estão ligados a cada variável. Clique em um badge ou use o painel flutuante para inspecionar a lógica daquele campo.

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
- O ícone da extensão e **Alt + Shift + X** também alternam o painel.
- A posição do painel e a preferência de atalho ficam salvas localmente no Chrome.

## Instalação local

O Catalog X-Ray ainda não está na Chrome Web Store. Para testar a versão atual:

1. Clone este repositório:

   ```bash
   git clone https://github.com/Matheus-Aguiarr/catalog-xray-servicenow.git
   ```

2. Abra `chrome://extensions` no Chrome.
3. Ative o **Modo do desenvolvedor**.
4. Clique em **Carregar sem compactação**.
5. Selecione a pasta clonada do repositório, aquela que contém o `manifest.json`.
6. Abra um Catalog Item em uma instância ServiceNow.
7. Veja a related list **Variables** ou use o painel do Catalog X-Ray no canto da tela.

Para atualizar depois de baixar uma nova versão, clique no botão de recarregar do Catalog X-Ray em `chrome://extensions` e atualize a página do ServiceNow.

Use uma instância pessoal de desenvolvimento ao testar novas versões.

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

- A extensão roda apenas em páginas `https://*.service-now.com/*`.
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

## Limitações atuais

- UI Policies e Client Scripts ligados por **Variable Set** ainda não são incluídos.
- Apenas a lógica ligada diretamente ao Catalog Item é mapeada.
- Badges de Client Script aparecem para scripts ligados a uma variável específica, normalmente scripts `onChange`. Scripts do item inteiro, como `onLoad` e `onSubmit`, continuam aparecendo na visão geral de Client Scripts.
- As contagens dos badges incluem lógica ativa. Registros inativos ainda podem ser inspecionados nas listas do painel.

## Roadmap

- [x] Painel flutuante com detalhes das UI Policies
- [x] Badges ao lado das variáveis na related list
- [x] Visões clicáveis de UI Policies, variáveis e Client Scripts
- [x] Condições legíveis com cópia da encoded query
- [x] Painel arrastável com atalho configurável
- [ ] UI Policies e Client Scripts de Variable Sets
- [ ] Mostrar quais UI Policies estão disparando com os valores atuais do formulário
- [ ] Visão de RITM mais completa
- [ ] Screenshots e GIF de demonstração
- [ ] Publicação na Chrome Web Store

## Status

Versão atual: **0.4.2**

O Catalog X-Ray é um projeto pessoal independente e não é afiliado à ServiceNow.
