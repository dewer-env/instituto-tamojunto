# Planilha de doações (fase provisória)

Na fase provisória, as doações caem por Pix direto na conta do instituto no
Santander, sem confirmação automática. O site grava cada doação iniciada numa
planilha Google **do instituto**, para a equipe:

- conferir os Pix no extrato (pelo valor, nome do pagador ou identificador `txid`);
- ter a lista de doadores mensais que autorizaram contato, para enviar o link
  de ativação quando a conta Asaas for aprovada.

## Configuração (uma vez, ~10 minutos)

Feita com a conta Google do instituto, para que os dados fiquem com ele.

1. Crie uma planilha nova no Google Sheets (ex.: "Doações — site").
2. Menu **Extensões → Apps Script**.
3. Apague o conteúdo do editor e cole o código de
   [`planilha-doacoes.gs`](./planilha-doacoes.gs). Salve.
4. **Configurações do projeto** (ícone de engrenagem) → **Propriedades do
   script** → **Adicionar propriedade**:
   - Propriedade: `TOKEN`
   - Valor: um texto aleatório longo (gere com `openssl rand -hex 24`).
5. **Implantar → Nova implantação** → tipo **App da Web**:
   - Executar como: **Eu** (conta do instituto)
   - Quem pode acessar: **Qualquer pessoa**
   - Autorize o acesso quando o Google pedir.
6. Copie a **URL do app da Web** (termina em `/exec`).
7. No servidor do site, configure:
   ```
   PLANILHA_WEBHOOK_URL=<URL do passo 6>
   PLANILHA_TOKEN=<valor do passo 4>
   ```

"Qualquer pessoa" pode chamar a URL, mas só grava quem envia o `TOKEN` correto,
que fica apenas no servidor do site.

## Uso pela equipe

- Cada linha é uma doação **iniciada** no site. Nem toda linha vira Pix pago:
  a pessoa pode desistir depois de ver o QR Code.
- Ao conferir o extrato do Santander, marque a coluna
  **"Pix conferido no extrato?"**.
- Se o extrato mostrar o identificador da transação, ele é o mesmo da coluna
  `txid` (começa com `TJ`). Se não mostrar, confira por valor, data e nome.
- Os doadores **mensais** são os que recebem o link de ativação quando o Asaas
  entrar. Os de doação única autorizaram só o contato sobre a própria doação:
  não use esses contatos para avisos da doação mensal.

### O que pode e o que evitar na planilha

Pode à vontade: ordenar, filtrar, colorir, comentar, marcar a coluna de
conferência e **inserir, mover ou renomear outras colunas**. O script localiza
cada coluna pelo nome do cabeçalho.

Evite:

- **renomear a aba "Doações"**: o script cria uma aba nova com esse nome e
  passa a gravar nela;
- **renomear os cabeçalhos criados pelo site**: o script recria o cabeçalho
  original no fim da linha 1;
- **escrever totais ou anotações abaixo dos dados**: as doações novas entram
  depois da última linha preenchida. Use outra aba (ex.: "Resumo").

Para evitar edições acidentais nos dados vindos do site, proteja as colunas
deles em **Dados → Proteger páginas e intervalos**, com a opção **"Mostrar um
aviso ao editar este intervalo"**. Isso não bloqueia o script.

Se algo for apagado por engano: **Arquivo → Histórico de versões**.

## Atualizar o script sem mudar a URL

Depois de colar um código novo: **Implantar → Gerenciar implantações** →
ícone de lápis na implantação existente → **Versão: Nova versão** →
**Implantar**. A URL continua a mesma. ("Nova implantação" gera uma URL nova,
que teria de ser trocada no servidor.)

## LGPD

- As doações mensal e única coletam nome, e-mail e WhatsApp (opcional), com
  consentimento explícito. O texto aceito muda conforme a frequência e fica
  gravado na linha, na coluna "Consentimento aceito".
- A planilha deve ser compartilhada apenas com quem precisa conferir as doações.
- Pedidos de exclusão: apagar a linha do doador.
