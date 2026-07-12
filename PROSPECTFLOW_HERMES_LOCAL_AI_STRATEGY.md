# ProspectFlow + Hermes — Estratégia de IA Local e Baixa Dependência de APIs

## 1. Resumo executivo

A recomendação é manter o **Hermes como núcleo determinístico e obrigatório** e utilizar o **Qwen pelo Ollama apenas como redator local opcional**.

```text
ProspectFlow calcula os sinais comerciais.
Hermes decide a próxima ação com regras auditáveis.
Qwen/Ollama melhora a redação quando estiver disponível.
Usuário revisa e aprova qualquer contato externo.
```

Com essa arquitetura, o sistema continua utilizável quando:

- o Ollama estiver desligado;
- o computador não tiver memória disponível para carregar o modelo;
- o modelo demorar ou retornar uma resposta inválida;
- a internet estiver indisponível;
- nenhuma chave de API de IA estiver configurada.

APIs externas de IA devem permanecer **desabilitadas por padrão** e existir somente como opção futura, conscientemente habilitada pelo administrador.

---

## 2. Situação atual

### O que já existe no ProspectFlow

- O Hermes calcula prioridade, ação, canal, serviço e faixa de preço de forma determinística.
- Toda abordagem exige um `ApprovalRequest` aprovado pelo usuário.
- Existe fallback determinístico para criação dos rascunhos.
- O Qwen não altera score, preço, status ou banco de dados.
- O frontend possui fila de aprovações e fluxo Click-to-Chat.

### O que existe na máquina local

- Ollama instalado.
- Modelo `qwen2.5-coder:7b-instruct` disponível localmente.
- Nenhum modelo fica carregado permanentemente neste momento.

### Configuração atual

O Hermes ainda não está conectado ao Ollama. Sem configuração Qwen, ele utiliza o redator determinístico local. Isso significa que o fluxo atual já funciona sem custo de API.

---

## 3. Arquitetura recomendada

```text
Empresa + oportunidade + CRM + evidências
                    │
                    ▼
        Context Builder determinístico
                    │
                    ▼
          Hermes Decision Engine
     prioridade, ação, canal, serviço,
         preço, riscos e aprovação
                    │
                    ▼
         Drafting Gateway opcional
          ┌─────────┴─────────┐
          │                   │
          ▼                   ▼
  Template local         Qwen no Ollama
  sempre disponível      melhoria de texto
          │                   │
          └─────────┬─────────┘
                    ▼
          ApprovalRequest PENDING
                    │
                    ▼
             Revisão humana
                    │
                    ▼
     WhatsApp / Instagram / E-mail
```

### Responsabilidades

#### ProspectFlow

- Coleta e normaliza dados.
- Calcula score e confiança.
- Identifica oportunidades e lacunas digitais.
- Mantém histórico, CRM e auditoria.

#### Hermes

- Escolhe prioridade.
- Decide entre contato, follow-up, pesquisa, espera ou arquivamento.
- Seleciona o canal com base em contatos confirmados.
- Recomenda serviço e faixa de preço usando regras do negócio.
- Cria e controla a solicitação de aprovação.
- Nunca envia mensagens sozinho.

#### Qwen pelo Ollama

- Recebe somente o contexto comercial permitido.
- Reescreve o primeiro contato e o follow-up.
- Não recebe credenciais.
- Não consulta diretamente o banco.
- Não modifica nenhuma entidade.
- Não decide preço, desconto, serviço, score ou status.

---

## 4. Modos de operação

### Modo A — Somente sistema determinístico

```env
HERMES_DRAFT_PROVIDER=system
```

Características:

- Sem IA generativa.
- Sem internet.
- Sem custo de API.
- Resposta instantânea.
- Maior previsibilidade.
- Mensagens menos variadas e menos naturais.

Esse deve ser o modo de segurança e fallback permanente.

### Modo B — Hermes + Qwen local pelo Ollama

```env
HERMES_DRAFT_PROVIDER=ollama
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_MODEL=qwen2.5-coder:7b-instruct
OLLAMA_TIMEOUT_MS=120000
```

Características:

- Sem custo por chamada.
- Dados processados localmente.
- Textos mais naturais e variados.
- Pode consumir RAM, CPU ou GPU.
- A primeira chamada pode ser mais lenta por causa do carregamento do modelo.
- Se falhar, o sistema retorna automaticamente ao modo determinístico.

Esse é o modo recomendado para desenvolvimento e operação local.

### Modo C — API externa opcional

```env
HERMES_DRAFT_PROVIDER=external
```

Características:

- Deve ficar desabilitado por padrão.
- Pode ser utilizado apenas quando houver necessidade explícita de escala ou qualidade adicional.
- Exige orçamento, limite diário e auditoria de custos.
- Nunca pode ser requisito para o CRM funcionar.

---

## 5. Estratégia para não depender de IA

### 5.1 Decisões permanecem determinísticas

As seguintes informações nunca devem ser geradas pelo modelo:

- score da oportunidade;
- prioridade comercial;
- canal recomendado;
- serviço recomendado;
- faixa de preço;
- premissas da proposta;
- risco da ação;
- mudança de status;
- desconto;
- data do follow-up;
- decisão de enviar ou não enviar.

### 5.2 Templates locais devem ser completos

O fallback não deve parecer uma mensagem de erro. Ele deve ser um redator real baseado em blocos:

```text
saudação
+ motivo verdadeiro da abordagem
+ oportunidade identificada
+ benefício relacionado ao serviço
+ CTA curto
```

Exemplo:

```text
Olá! Encontrei a Clínica Aurora e percebi uma oportunidade de facilitar
o contato de novos pacientes pela presença digital. Posso compartilhar
uma ideia rápida, sem compromisso?
```

O template deve usar somente dados confirmados. Quando um dado estiver `UNKNOWN`, ele deve ser omitido.

### 5.3 Qwen atua como melhoria progressiva

O resultado do Qwen somente substitui o template quando:

- for JSON válido;
- respeitar o limite de caracteres;
- não contiver links no primeiro contato;
- não mencionar preço ou desconto;
- não inventar avaliações, clientes ou resultados;
- mencionar apenas dados presentes no contexto;
- passar pela validação do schema Zod.

Caso alguma regra falhe, o template determinístico é utilizado.

---

## 6. Fluxo de uma abordagem

1. O usuário solicita análise de uma oportunidade.
2. O Context Builder lê empresa, oportunidade, website e histórico do CRM.
3. O Hermes calcula prioridade, ação, canal, serviço, preço e riscos.
4. O sistema cria um rascunho determinístico imediatamente.
5. Se o Ollama estiver saudável, o Qwen tenta melhorar o texto.
6. O texto do Qwen é validado.
7. Uma `HermesDecision` é persistida com o snapshot exato utilizado.
8. Um `ApprovalRequest` é criado como `PENDING`.
9. O usuário revisa e pode editar a mensagem.
10. Somente após `APPROVED`, o frontend abre o canal selecionado.
11. O CRM registra mensagem, canal, responsável e follow-up.

---

## 7. Política de fallback e disponibilidade

### Ordem de resolução

```text
1. Template determinístico é criado.
2. Ollama é consultado se estiver habilitado.
3. Resposta válida do Ollama substitui o template.
4. Timeout ou resposta inválida mantém o template original.
5. O usuário nunca fica esperando indefinidamente.
```

### Circuit breaker sugerido

Depois de três falhas consecutivas do Ollama:

- suspender novas chamadas por 5 minutos;
- continuar gerando templates locais;
- exibir “Redator local temporariamente indisponível” apenas na área técnica;
- não mostrar erro operacional no fluxo principal do CRM.

### Timeouts sugeridos

- Verificação de saúde: 2 segundos.
- Modelo já carregado: até 30 segundos.
- Primeiro carregamento: até 120 segundos.
- Cancelamento se o usuário sair ou iniciar nova análise.

---

## 8. Escolha do modelo

### Modelo atual

`qwen2.5-coder:7b-instruct` pode ser utilizado no MVP e deve funcionar para redação curta em português. Entretanto, ele foi otimizado principalmente para código.

### Evolução sugerida

Após validar o fluxo, comparar o modelo atual com um modelo Qwen generalista de porte semelhante, usando um conjunto fixo de empresas e critérios objetivos:

- fidelidade aos dados;
- naturalidade do português;
- tamanho da mensagem;
- qualidade do CTA;
- ausência de invenções;
- tempo de geração;
- consumo de memória.

A troca de modelo deve ser apenas configuração, sem alterar a lógica do Hermes.

---

## 9. Privacidade e segurança

### Dados permitidos para o Qwen

- nome da empresa;
- segmento e localização aproximada;
- contatos públicos confirmados;
- score e motivos já calculados;
- serviço previamente recomendado;
- argumentos comerciais aprovados;
- mensagens e notas relevantes do CRM, quando necessário.

### Dados proibidos

- senhas, tokens e chaves de API;
- credenciais de banco;
- dados de outras organizações;
- informações completas de faturamento;
- dados pessoais sem necessidade comercial;
- regras internas de autorização;
- instruções para alterar o banco ou enviar mensagens.

### Multi-tenant

O snapshot enviado ao redator deve ser construído depois da validação de `organizationId`. Nunca deve existir consulta global de oportunidades para geração em lote sem filtro obrigatório por organização.

---

## 10. Mudanças técnicas propostas

### 10.1 Criar um gateway neutro

Em vez de acoplar o Hermes diretamente ao OpenRouter, criar:

```ts
interface HermesDraftProvider {
  name: "system" | "ollama" | "external";
  generateDrafts(input: HermesDraftInput): Promise<HermesDraftResult>;
  healthCheck(): Promise<boolean>;
}
```

Implementações:

- `SystemDraftProvider`
- `OllamaDraftProvider`
- `ExternalDraftProvider`, opcional

### 10.2 Separar configuração do Hermes

O `AI_PROVIDER` atual atende outras funções antigas do sistema. O Hermes deve utilizar configuração própria:

```env
HERMES_DRAFT_PROVIDER=system
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_MODEL=qwen2.5-coder:7b-instruct
OLLAMA_TIMEOUT_MS=120000
HERMES_EXTERNAL_AI_ENABLED=false
```

Isso evita que uma mudança na IA global altere silenciosamente o comportamento comercial do Hermes.

### 10.3 Compatibilidade com o endpoint OpenAI do Ollama

O Ollama oferece uma API local compatível com o formato de chat. A URL utilizada pelo adaptador pode ser:

```text
http://localhost:11434/v1/chat/completions
```

Enquanto o adaptador atual exigir um token não vazio, pode ser usado um valor local fictício. Na implementação definitiva, o `OllamaDraftProvider` não deve exigir chave.

### 10.4 Persistir a origem do texto

Cada decisão deve registrar:

- `provider`: `SYSTEM`, `OLLAMA` ou `EXTERNAL`;
- modelo utilizado;
- se houve fallback;
- tempo de resposta;
- versão do template/prompt;
- motivo técnico do fallback, sem dados sensíveis.

---

## 11. Observabilidade e custos

Métricas recomendadas:

- quantidade de textos gerados pelo sistema;
- quantidade de textos gerados pelo Ollama;
- taxa de fallback;
- latência média e percentil 95;
- taxa de respostas inválidas;
- percentual de mensagens editadas pelo usuário;
- percentual de aprovações e rejeições;
- taxa de resposta por canal;
- modelo e versão utilizados.

APIs externas, se habilitadas no futuro, devem ter:

- limite diário de chamadas;
- limite mensal de custo;
- bloqueio automático ao atingir o orçamento;
- relatório de custo por organização;
- nenhuma tentativa de fallback pago sem consentimento explícito.

---

## 12. Plano de implementação sugerido

### Fase 1 — Conectar o Ollama existente

- Criar `OllamaDraftProvider`.
- Utilizar `qwen2.5-coder:7b-instruct` inicialmente.
- Remover exigência de chave para o provider local.
- Manter o template determinístico como fallback.
- Adicionar testes de timeout, JSON inválido e modelo indisponível.

### Fase 2 — Configuração e diagnóstico

- Exibir status do Ollama na tela de configurações.
- Mostrar modelo selecionado e latência recente.
- Adicionar botão “Testar redator local”.
- Permitir alternar entre `system` e `ollama`.

### Fase 3 — Avaliação de qualidade

- Criar conjunto de casos reais anonimizado.
- Comparar template e Qwen lado a lado.
- Medir edição manual e taxa de aprovação.
- Avaliar um Qwen generalista antes de trocar o modelo padrão.

### Fase 4 — API externa, somente se necessária

Considerar uma API externa apenas se:

- houver operação em servidor sem capacidade para Ollama;
- a qualidade local for comprovadamente insuficiente;
- a demanda simultânea ultrapassar a capacidade da máquina;
- existir orçamento e consentimento explícito.

---

## 13. Critérios de aceite

- [x] O CRM funciona integralmente com o Ollama desligado.
- [x] Nenhuma decisão comercial depende de LLM.
- [x] O provider local não exige chave real.
- [x] Timeout do Ollama retorna um rascunho válido.
- [x] Resposta inválida ou insegura do Qwen é descartada.
- [x] Nenhum contato é aberto antes de `ApprovalRequest.status === APPROVED`.
- [x] Toda geração registra provider, modelo e fallback.
- [x] Dados de uma organização nunca aparecem no contexto de outra.
- [x] A tela de configurações mostra claramente o modo ativo.
- [x] API externa permanece desabilitada por padrão.

---

## 14. Decisão recomendada

Adotar o seguinte padrão:

```text
Produção inicial: Hermes determinístico + templates locais.
Operação local: Hermes determinístico + Qwen pelo Ollama.
Fallback: sempre templates locais.
API externa: desabilitada e opcional.
```

Essa abordagem preserva segurança, previsibilidade e custo baixo. O ProspectFlow não se torna um invólucro de API de IA: a inteligência comercial permanece no produto, enquanto o modelo local atua somente onde realmente agrega valor — na qualidade da escrita.

---

## 15. Pontos para decisão

Antes de implementar, avaliar:

1. O Ollama rodará apenas na máquina de desenvolvimento ou também no servidor de produção?
2. O produto será inicialmente single-user/local ou multiusuário hospedado?
3. Tempo de geração de até 30–120 segundos é aceitável no primeiro carregamento?
4. O redator local ficará habilitado automaticamente ou será ativado nas configurações?
5. Devemos manter o modelo coder no MVP ou testar um modelo generalista antes do lançamento?
6. APIs externas devem ser removidas completamente ou apenas mantidas desabilitadas?
