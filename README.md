# PetCadernex 🐾

Plataforma PWA que conecta **tutores de cães** a profissionais: **pet sitters** (visita, hospedagem, creche) e **dog walkers** (passeios).

| App | Endereço | Pasta |
|---|---|---|
| Área do Cliente (tutor) | `petcadernex.com.br` (e `www`) | `apps/tutor` |
| Área Profissional (cuidadora) | `pro.petcadernex.com.br` | `apps/pro` |
| Código compartilhado | — | `packages/shared` |
| Banco, segurança e Pix | Supabase | `supabase/` |

## Funcionalidades

**Tutor**
- Cadastro de cães com saúde (vacinas, remédios, alergias), rotina e comportamento
- Busca de cuidadoras **na região** por data e serviço (lista ou mapa)
- Mapa **"Online agora"** com as cuidadoras disponíveis perto dele no momento
- **Chamar a cuidadora** → ela aceita → **pagamento Pix (Woovi)** com QR Code e copia e cola, confirmado sozinho
- **Código de retirada** de 6 dígitos: a cuidadora só inicia o atendimento com ele
- **Acompanhamento ao vivo no mapa** (Ruas, Relevo ou Satélite) com distância, tempo, velocidade, altitude, subida/descida e **gráfico interativo** de altitude e velocidade
- Diário do pet (check-in/out, fotos, checklist, relato), chat e avaliação
- Carrossel de fotos de cães na tela de entrada e no Início (fotos em `apps/*/public/fotos`)

**Cuidadora**
- Botão **Ficar online** (aparece no mapa dos tutores)
- Pedidos em tempo real: aceitar / recusar
- Ficha completa do cão (após aceitar) e endereço do tutor (após o Pix)
- Validação do **código de retirada** e escolha do **modelo de GPS**:
  - **GPS Padrão** — economiza bateria, ponto a cada ~20 s
  - **GPS Profissional** — alta precisão, ponto a cada ~4 s com altitude e velocidade
- Funciona com internet fraca: os pontos ficam guardados no celular e sobem quando a conexão volta
- Fotos, checklist, relato, agenda semanal, dias bloqueados, serviços/preços, chave Pix e painel de ganhos

## Fluxo de um atendimento

```
pendente ──aceitar──▶ aceito ──Pix pago (webhook Woovi)──▶ pago ──código de retirada──▶ em_andamento ──finalizar──▶ concluido ──▶ avaliação
     └─recusar─▶ recusado          └──────────── cancelar ───────────▶ cancelado
```

### Taxas e preços
| Item | Valor | Quem paga |
|---|---|---|
| Taxa do cliente | 10% do serviço | Tutor |
| Taxa do app | R$ 2,00 por pedido | Tutor |
| Taxa do profissional | 5% do serviço | Descontada do profissional |
| Corrida mínima | R$ 35,00 | Nenhum serviço abaixo disso |
| Passeio padrão | R$ 35,00 / 40 min | Sugerido ao profissional |
| Tarifa da Woovi | R$ 1,50 por Pix | Plataforma (sai da comissão) |

Exemplo (passeio de R$ 35,00): tutor paga **R$ 40,50**, profissional recebe **R$ 33,25**, plataforma fica com **R$ 7,25** brutos, ou **R$ 5,75** líquidos depois da tarifa da Woovi (R$ 1,50).
Para mudar, no SQL Editor: `update taxas set taxa_cliente_percent = 10, taxa_app_centavos = 200, taxa_profissional_percent = 5, preco_minimo_centavos = 3500 where id = 1;`

### Repasse direto para o CPF do profissional (subconta Woovi)
1. O tutor paga o Pix → o valor entra na conta Woovi da plataforma (a parte do profissional fica **retida**).
2. O profissional finaliza o serviço → a parte dele é **creditada na subconta Woovi** dele e **sacada na hora** para a chave Pix do **CPF** dele (ou CNPJ, se preferir).
3. A subconta é criada automaticamente quando ele salva a chave Pix no Perfil (função `woovi-subconta`). A Woovi só aceita chaves que existem no Pix — o CPF precisa estar cadastrado como chave Pix em algum banco.
4. Se um saque falhar, o valor continua guardado e aparece o botão **Receber agora** em Ganhos. Créditos com erro ficam “Em análise” para o admin conferir no extrato da subconta (a API de crédito da Woovi não tem proteção contra repetição).

> A funcionalidade **Subconta** precisa estar habilitada na sua conta Woovi.

---

## Passo a passo para colocar no ar

### 1. Supabase (banco de dados)
1. Crie um projeto em <https://supabase.com> (região São Paulo).
2. Abra **SQL Editor**, cole o conteúdo de `supabase/migrations/20261207000000_petcadernex.sql` e clique em **Run**.
3. Em **Authentication → URL Configuration**, adicione em *Redirect URLs*:
   `https://www.petcadernex.com.br`, `https://pro.petcadernex.com.br`, `http://localhost:5173`, `http://localhost:5174`.
   Em **Site URL**, coloque `https://petcadernex.com.br`.
4. (Opcional) Ative o login com Google em **Authentication → Providers**.

### 2. Woovi (Pix)
1. No painel da Woovi: **API/Plugins → Nova API** e copie o **AppID**.
2. Instale o Supabase CLI e publique as funções:
   ```bash
   npx supabase login
   npx supabase link --project-ref SEU_PROJECT_REF
   npx supabase secrets set WOOVI_APP_ID="seu-appid" WOOVI_WEBHOOK_TOKEN="um-texto-secreto"
   npx supabase functions deploy woovi-cobranca
   npx supabase functions deploy woovi-subconta
   npx supabase functions deploy woovi-repasse
   npx supabase functions deploy enviar-push --no-verify-jwt
   npx supabase functions deploy woovi-webhook --no-verify-jwt
   ```
   Para testar sem dinheiro real, use um AppID do ambiente de testes e defina também
   `WOOVI_API_URL=https://api.woovi-sandbox.com`.
3. Na Woovi, cadastre o **Webhook** com a URL
   `https://SEU_PROJECT_REF.supabase.co/functions/v1/woovi-webhook?token=um-texto-secreto`
   para os eventos **OPENPIX:CHARGE_COMPLETED** e **OPENPIX:CHARGE_EXPIRED**.

> Segurança do Pix: o webhook nunca confia só no aviso recebido. Ele consulta a cobrança direto na API da Woovi e só marca como pago se lá estiver `COMPLETED` com o valor certo.

### 3. Rodar no computador
```bash
cp .env.example .env        # preencha VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY
npm install
npm run dev:tutor           # http://localhost:5173
npm run dev:pro             # http://localhost:5174
```
O GPS do navegador só funciona em `localhost` ou em `https`.

### 4. Subir para o GitHub
```bash
git remote add origin https://github.com/SEU-USUARIO/petcadernex.git
git push -u origin main
```

### 5. Publicar (Vercel)
Crie **dois projetos** na Vercel apontando para o mesmo repositório:

| Projeto | Root Directory | Domínio |
|---|---|---|
| petcadernex-tutor | `apps/tutor` | `petcadernex.com.br` e `www.petcadernex.com.br` |
| petcadernex-pro | `apps/pro` | `pro.petcadernex.com.br` |

Framework: **Vite**. Em *Environment Variables*, adicione `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` nos dois.
(Também funciona na Netlify: os arquivos `_redirects` já estão em `public/`.)

### 6. Domínio no Registro.br
Depois de registrar `petcadernex.com.br`, adicione os domínios nos projetos da Vercel (Settings → Domains) e, em **DNS** no Registro.br, crie os registros que a Vercel mostrar. Normalmente:

| Tipo | Nome | Valor |
|---|---|---|
| A | *(vazio, o domínio principal)* | o IP que a Vercel indicar |
| CNAME | `www` | `cname.vercel-dns.com` |
| CNAME | `pro` | `cname.vercel-dns.com` |

O domínio principal e o `www` vão para o projeto **petcadernex-tutor**; o `pro` vai para o **petcadernex-pro**. Confira os valores exatos na Vercel.

### 7. Aprovar cuidadoras
A cuidadora só aparece nas buscas depois de aprovada. Por enquanto, no SQL Editor:
```sql
update cuidadoras set verificada = true
where profile_id = (select id from auth.users where email = 'email@dacuidadora.com');
```
Ela também precisa ter **localização salva**, **pelo menos um serviço** e **horários** cadastrados.

---

## Notificações push
- Os apps pedem permissão no Início (botão **Ativar notificações**). O profissional recebe pedidos novos; o tutor recebe aceite, Pix confirmado, início e fim do serviço. Os dois recebem mensagens do chat.
- Gatilhos no banco (`disparar_push`) chamam a função `enviar-push` via `pg_net`.
- As chaves VAPID e o segredo interno ficam na tabela `config_privada` (inserir direto no banco, **nunca** no GitHub). A chave pública está em `packages/shared/src/push.ts`.
- iPhone: só funciona com o app instalado na tela inicial (iOS 16.4+). O som é o padrão do celular (o site não pode escolher o som da notificação); a vibração imita o "au-au".

## Limites importantes
- **GPS em PWA:** o rastreio só é enviado com o app da cuidadora **aberto e com a tela ligada** (o app pede para manter a tela acesa). No iPhone, ele para se a tela for bloqueada ou se ela trocar de app. Rastreio com a tela bloqueada exige app nativo.
- **Notificações no iPhone** só funcionam com o app instalado na tela inicial (iOS 16.4+).
- **Mapas:** OpenStreetMap, OpenTopoMap e Esri têm limites de uso gratuito. Com muitos usuários, contrate um provedor de mapas (ex.: MapTiler ou Stadia) e troque as URLs em `packages/shared/src/components/Mapa.tsx`.
- A localização das cuidadoras no mapa do tutor é **aproximada (~300 m)** para proteger a casa delas.

## Próximos passos sugeridos
- Painel admin (`admin.petcadernex.com.br`): aprovar cuidadoras, ver disputas e marcar repasses como transferidos
- Repasse automático para a chave Pix da cuidadora pela API de pagamentos da Woovi
- Notificações push (Web Push) para novos pedidos e mensagens
- Site institucional em `www.petcadernex.com.br`

## Estrutura
```
petcadernex/
├── apps/
│   ├── tutor/          # PWA do cliente
│   └── pro/            # PWA da cuidadora (inclui envio de GPS e "online")
├── packages/shared/    # login, mapa, gráfico GPS, chat, diário, estilos azul e branco
└── supabase/
    ├── migrations/     # SQL: tabelas, regras de segurança, funções, armazenamento
    └── functions/      # woovi-cobranca (gera o Pix) e woovi-webhook (confirma o pagamento)
```
