# FLUXO DAS TELAS

> Como o trabalho anda dentro do ProspectFlow — não o que o menu mostra.
> O menu lista 13 itens em ordem alfabética de importância imaginada. O
> trabalho real segue outra ordem, e é ela que está aqui.

---

## 1. O caminho que dá dinheiro

Toda venda percorre esta linha. Tudo o mais é apoio.

```
Oportunidades ──▶ Ficha da empresa ──▶ Contato (WhatsApp) ──▶ CRM
                        │                                      │
                        └──────▶ Proposta ─────────────────────┘
```

**Quatro telas.** Se alguma delas exigir voltar ao menu, o fluxo quebrou.

| Passo | Tela | O que acontece |
|---|---|---|
| 1 | `/app/opportunities` | Escolhe quem abordar hoje |
| 2 | `/app/companies/:id` | Confere contato, endereço, diagnóstico |
| 3 | *(botão de contato)* | Abre o WhatsApp com o texto pronto — **você** envia |
| 4 | `/app/crm` | Registra o que aconteceu |

O passo 3 nunca é automático. Nenhuma tela deste app envia mensagem.

---

## 2. Onde cada tela entra

### Entrada — de onde vêm as empresas

| Tela | Papel | Sai para |
|---|---|---|
| `/app/searches` · `searches/new` | Define alvo (cidade + segmento) | Detalhe da pesquisa |
| `/app/searches/:id` | Resultado de uma varredura | Ficha, Oportunidades |
| `/app/radar` | Compara segmentos antes de escolher | **Ficha da empresa** |

O Radar responde *"qual segmento vale a pena?"*. A Pesquisa responde
*"traga as empresas desse segmento"*. Radar antes, Pesquisa depois — e o
Radar é opcional: a base da Receita já tem 6,6 milhões de estabelecimentos.

### Trabalho — o que você faz todo dia

| Tela | Papel | Sai para |
|---|---|---|
| `/app/opportunities` | **A fila.** Ranqueada por score | Ficha, Hermes |
| `/app/companies` · `companies/:id` | A ficha: contato, evidência, diagnóstico | Proposta, CRM, Oportunidades |
| `/app/crm` | Etapas do funil | Ficha, Oportunidades |
| `/app/approvals` (Hermes) | Abordagem preparada, aguardando **você** | Ficha, WhatsApp |

### Fechamento — quando alguém respondeu

| Tela | Papel | Sai para |
|---|---|---|
| `/app/quote` | Preço a partir de serviço + escopo | **Nova proposta** |
| `/app/proposals/new` | Escolhe empresa e serviço | Editor |
| `/app/proposals/:id` | Editor e envio do documento | Ficha, Propostas |

### Leitura — não se opera aqui

| Tela | Papel |
|---|---|
| `/app/dashboard` | Números do dia; cada card é um filtro clicável |
| `/app/learning` | O que converte — **só depois de 20 abordagens registradas** |
| `/app/settings` | Preferências de prospecção |

---

## 3. Becos sem saída — corrigidos em 01/08/2026

Quatro telas terminavam em si mesmas: mostravam a informação e não deixavam
agir sobre ela. O sintoma é sempre o mesmo — **para continuar, era preciso
decorar um dado, sair pelo menu e procurar de novo**.

| Tela | O que faltava | Agora |
|---|---|---|
| **Radar local** | 10 botões, nenhum levava à empresa encontrada | "Abrir ficha" em cada lead |
| **Hermes** | Decidia canal, serviço e preço sem caminho até a empresa | Nome do card leva à ficha |
| **Orçamento** | Calculava a faixa e parava; o número tinha que ser decorado | "Criar proposta" com o serviço já escolhido |
| **Ficha da empresa** | Sem saída para proposta — o único link do app vivia no drawer do Radar | "Criar proposta" com empresa e serviço preenchidos |

O caso da ficha era o mais grave e o menos visível: o link existia, mas só
aparecia logo depois de uma varredura do Radar. Quem chegava à empresa pelo
CRM, pelas Oportunidades ou pela busca — o caminho normal — não tinha como
propor nada sem recomeçar.

---

## 4. O que ainda não existe

Registrado para não ser reinventado:

- **Mapa com pinos.** A Receita não fornece coordenadas. Sem geocodificação
  paga, não há pino. A cidade e o bairro são o nível real de precisão.
- **Aprendizado com dados.** A tela funciona e está honesta, mas precisa de
  **20 abordagens registradas** para dizer qualquer coisa. Hoje: zero.
- **Fila do Hermes com filtro.** São 14 empresas, quase todas restaurantes
  — segmento que o operador decidiu não priorizar por ticket baixo.

---

## 5. Regra para quem for mexer

**Toda tela que mostra uma empresa precisa levar a ela.**

Foi assim que os quatro becos nasceram: cada um foi construído para responder
uma pergunta ("qual segmento?", "qual canal?", "qual preço?") e a resposta
virou o fim da estrada. A pergunta seguinte é sempre a mesma — *"e agora, o
que eu faço com isso?"* — e a resposta quase sempre é a ficha da empresa.

Antes de dar uma tela por pronta: **abra-a e tente continuar o trabalho sem
usar o menu lateral.** Se não der, ela ainda não está pronta.
