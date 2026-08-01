# HERMES — o cérebro comercial

> O Hermes decide **quem abordar, por qual canal, com qual argumento e por
> quanto**. Ele não envia nada. Este documento é a regra do jogo dele.
>
> Escrito para quem for alterar o motor — humano ou agente. Se uma mudança
> contraria algo aqui, ou a mudança está errada, ou este documento precisa ser
> atualizado junto. Não deixe os dois discordando.

---

## 1. A linha que não se cruza

**Nenhuma mensagem sai sem aprovação humana.** O pipeline termina em
`ApprovalRequest` com status `PENDING`. A abordagem leva o nome e o número do
operador; a decisão de enviar é dele.

Um agente que "só dessa vez" dispara uma mensagem quebrou o produto, não ajudou.

---

## 2. O que é decisão de REGRA e o que é decisão de MODELO

| Decidido por regra auditável | Decidido pelo modelo |
|---|---|
| Prioridade e score | — |
| Canal (WhatsApp / Instagram / e-mail / telefone) | — |
| Serviço recomendado | — |
| Faixa de preço | — |
| Argumento principal | — |
| Risco e necessidade de revisão | — |
| — | **Redação do texto** |

O modelo **só escreve**. Ele nunca decide preço, nunca escolhe canal, nunca
afirma um dado. Se o texto dele falhar em qualquer guarda, o template
determinístico entra no lugar e a operação continua.

**Motivo:** LLM produz *afirmação*, não *evidência*. Uma decisão comercial
precisa ser explicável depois — "por que abordei essa empresa por WhatsApp
oferecendo agendamento a R$ 6.500?" tem que ter resposta em regra, não em
"o modelo achou".

---

## 3. Escolha de canal

Ordem fixa: **WhatsApp → Instagram → e-mail → telefone**.

WhatsApp vem primeiro porque é direto e a resposta é imediata. E-mail é o
último recurso: em PME do interior, e-mail cadastrado na Receita muitas vezes é
do contador.

**Celular antigo conta como WhatsApp.** A Receita guarda telefone anterior a
2016, com 8 dígitos ("(83) 9356-2061"). A regra de migração da ANATEL
acrescenta o nono dígito. O resultado sai como `confirmed: false` — é inferência
oficial, não confirmação, e o operador revisa antes de enviar.

> Medido: 165 de 210 leads estavam nesse formato. Sem essa regra, quase toda a
> base caía para e-mail.

---

## 4. Ausência de site: a distinção que sustenta a venda

| Estado | Significado | Peso no score |
|---|---|---|
| `NOT_FOUND_AFTER_SEARCH` | Buscamos e **confirmamos** que não há site | 30 |
| `UNKNOWN` | Ninguém verificou | 12 |
| `FOUND` | Tem site — o argumento muda para redesign |
| `INACCESSIBLE` | Site existe e está fora do ar ou exige JS |

**Nunca trate `UNKNOWN` como ausência.** Abordar dizendo "vi que vocês não têm
site" para quem tem queima o lead na primeira frase — e é irreversível.

Isso já quebrou duas vezes: uma no scoring (colapsava os dois estados) e outra
no orçamento (recusa por falta de crédito virava "verificado"). Ambas produziam
números maiores e mais bonitos, e ambas eram mentira.

**Diretório e plataforma de terceiro não são site.** JusBrasil, iMedicina,
odontologia.net.br, Booking, Instagram, Linktree. Quem depende de plataforma
alheia é o **melhor** lead, não o pior — a plataforma cobra comissão e um site
próprio se paga.

---

## 5. Preço

Quatro camadas, nesta ordem:

1. **Piso** — `custo/hora × horas × margem`. O sistema **nunca** propõe abaixo
   disso. Resolve "barato demais".
2. **Âncora** — o `targetPrice` do catálogo.
3. **Modulação** — CNAE (capacidade de pagar), porte (avaliações), já tem site,
   gravidade dos problemas do site atual.
4. **Honestidade sobre incerteza** — sinal fraco alarga a faixa e marca
   "a confirmar em diagnóstico", em vez de fingir precisão.

**Serviço que exige revisão manual não recebe preço automático.** Chutar valor
em sistema sob medida é pior que não sugerir.

**Serviço que o operador não vende some da recomendação.** O Hermes não pode
empurrar o que ninguém entrega.

---

## 6. O que o texto NUNCA pode conter

Guardas implementadas em `parseSafeDraft` / `assertGroundedDraft`. Falhou uma,
descarta o texto do modelo e usa o template:

- Link de qualquer tipo no primeiro contato
- Preço, desconto ou parcelamento
- Percentual ou número de clientes/pacientes/avaliações
- "resultado garantido", "comprovadamente", "cases de sucesso"
- Contato (telefone, e-mail, URL) que não esteja no contexto
- A palavra `unknown`
- **O nome "Hermes"** — é o motor, não uma pessoa
- **Auto-apresentação** ("meu nome é...", "me chamo...") — quem assina é o operador
- **"nosso time" / "nossa equipe" / "nossa agência"** — é uma pessoa só

> O caso real: o modelo escreveu *"Meu nome é Hermes... Atenciosamente, Hermes"*.
> O lead receberia mensagem assinada por alguém que não existe, com o nome da
> ferramenta interna vazando para fora.

---

## 7. Hierarquia de confiança das evidências

```
Telefone extraído do site da própria empresa    → HIGH
Telefone da Receita                             → MEDIUM  (oficial, pode ser do contador)
Telefone do Geoapify (OpenStreetMap)            → MEDIUM
Telefone vindo de snippet do Google             → LOW → revisão
Qualquer coisa afirmada por LLM                 → LOW → revisão, nunca aceito
```

---

## 8. Redator local

Roda no Ollama (`qwen2.5:7b-instruct`), custo zero por mensagem, nenhum dado de
lead saindo da máquina. ~88 s por lead.

O provider fica gravado **na organização**, não no `.env` — trocar a variável
não altera conta que já existe. Ajuste em Configurações ou via
`POST /api/v1/settings/hermes`.

Se o Ollama cair, o template determinístico assume. O CRM funciona inteiro com
o Ollama desligado.

---

## 9. Ao alterar o Hermes, verifique

- [ ] A decisão continua explicável sem citar "o modelo achou"?
- [ ] `UNKNOWN` continua distinto de `NOT_FOUND_AFTER_SEARCH` em todo caminho?
- [ ] Alguma recusa nova pode ser confundida com uma antiga? (foi assim que o
      orçamento virou ausência confirmada)
- [ ] O texto continua sem assinatura, sem equipe e sem o nome do sistema?
- [ ] O preço continua respeitando o piso do operador?
- [ ] Nada passou a enviar sozinho?
