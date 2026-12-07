# Controle ETA e Abastecimento de Água no Pipa (CPRT)

Sistema web *mobile-first* para digitalização, controle operacional, rastreabilidade e geração de relatórios da **Estação de Tratamento de Água (ETA)** e do **Abastecimento de Caminhões Pipa**.

---

## Funcionalidades Principais

### 1. Check-list Diário — Estação de Tratamento de Água (ETA)
- **17 itens de verificação** divididos em duas seções:
  1. **Inspeção Geral e Segurança** (6 itens)
  2. **Verificação Operacional e Ambiental** (11 itens)
- Preenchimento automático do **Operador Responsável** (usuário logado) e **Data/Hora** (`timestamp`).
- **Observação condicional obrigatória:** o campo de detalhes só é exibido e exigido quando a resposta indica não conformidade (incluindo os subcampos `1.1 Qual equipamento?` e `1.2 Qual defeito?` no item 1).

### 2. Tratamento de Água — ETA (POP Sequencial + Hidrômetro)
- Exibição permanente dos **alertas obrigatórios de EPI e emergência**.
- **POP Interativo Sequencial (11 etapas):** cada etapa desbloqueia a seguinte em ordem rigorosa.
- **Execução em 2 fases (`EM_ANDAMENTO` → `CONCLUIDO`):**
  - **Etapa 05 (Início):** captura da foto do hidrômetro, leitura automática por IA com Visão (**Google Gemini Flash** com detecção automática de fotos invertidas/rotacionadas), conferência obrigatória e edição manual em número inteiro (`m³`).
  - **Etapa 11 (Encerramento):** captura da foto da medição final do hidrômetro, conferência obrigatória e cálculo automático do **consumo em `m³`** (`Medição Final - Medição Inicial`).

### 3. Abastecimento de Pipa (POP Sequencial + Placa + Assinatura Digital)
- Exibição permanente dos **alertas obrigatórios de EPI e emergência**.
- **POP Interativo Sequencial (14 etapas)** com registro de timestamp por etapa.
- **Placa do Caminhão:** captura da foto frontal do caminhão com extração automática via **OCR (IA com Visão)** para placas padrão antigo (`AAA1234`) e Mercosul (`AAA1D23`), com conferência obrigatória e edição manual.
- **Volumes em Litros (`l`):** digitação de *Volume Estimado (l)* e *Volume do Tanque (l)* com formatação automática de milhar (`20.000`).
- **Motorista e Assinatura:** busca automática (*autocomplete*) de colaboradores ativos e campo de **assinatura digital na tela (*touch* / mouse)** vinculado à etapa 13 do POP.

### 4. Colaboradores e Importação em Lote (`.XLS` / `.XLSX`)
- Cadastro manual, busca por matrícula/nome/função e ativação/inativação.
- Importação de planilhas `.XLS` e `.XLSX` utilizando `Chapa` (Matrícula) como chave única (*upsert*), preservando zeros à esquerda, ignorando `Demitido` na importação inicial e inativando automaticamente colaboradores demitidos em reimportações sem perder o histórico.

### 5. Usuários, Perfis e Permissões Granulares (RBAC)
- Autenticação via `Usuário` + `Senha` (hash `scrypt` + JWT).
- **4 perfis padrão** com permissões granulares ajustáveis individualmente pelo **Master**:
  - **Master** (acesso total + gestão de usuários e permissões)
  - **Gestor / Editor**
  - **Operador**
  - **Relatórios / Leitura**
- Permissões configuráveis: executar controles, visualizar histórico, editar registros, **excluir registros históricos**, exportar relatórios, gerenciar colaboradores e gerenciar usuários.

### 6. Armazenamento em Banco, Histórico e Relatórios (Excel e PDF)
- **100% das imagens** (fotos de hidrômetros, fotos frontais dos caminhões e assinaturas dos motoristas) armazenadas diretamente no **PostgreSQL (`BYTEA`)**, garantindo portabilidade total em backups e migrações.
- **Relatórios individuais por registro** nos formatos **Excel (`.xlsx`)** e **PDF (`.pdf`)** para os 3 módulos, com cabeçalho estilizado, auto-ajuste de colunas/linhas no Excel, unidade de medida (`m³` / `l`) e assinatura do motorista embutida no PDF.
- Filtro por período (**Data Inicial** e **Data Final**) com seletor de calendário e tema **Claro / Escuro**.

---

## Stack Tecnológica

- **Monorepo:** npm workspaces (`packages/shared`, `apps/api`, `apps/web`)
- **Frontend:** Vite, React 19, TypeScript, Tailwind CSS v4, React Router, Lucide Icons
- **Backend:** Node.js, Fastify, Drizzle ORM, PostgreSQL, ExcelJS, PDFKit, SheetJS (`xlsx`)
- **Validação & Contratos:** Zod compartilhado (`@controle-eta/shared`)
- **OCR / Visão:** Google Gemini Vision API (`gemini-3.5-flash`) com fallback manual
- **Testes:** Vitest + Testing Library (TDD)

---

## Estrutura do Projeto

```text
controle-eta/
├── packages/
│   └── shared/        # Schemas Zod, constantes dos POPs, checklist e matriz RBAC
├── apps/
│   ├── api/           # API Fastify, Drizzle ORM, OCR, importação .XLS e relatórios Excel/PDF
│   └── web/           # Aplicação React + Tailwind (mobile-first, tema claro/escuro)
├── .env.example       # Modelo de variáveis de ambiente
└── package.json       # Scripts raiz do monorepo
```

---

## Como Executar Localmente

### Pré-requisitos
- **Node.js** 20+ (testado com v24)
- **PostgreSQL** rodando localmente (padrão: `postgres://postgres:postgres@localhost:5432/`)

### 1. Instalar dependências e configurar ambiente
```powershell
npm install
copy .env.example .env
```
Edite o `.env` se necessário (informe `GEMINI_API_KEY` caso deseje habilitar a leitura automática por IA).

### 2. Criar banco, aplicar schema e criar usuário Master inicial
```powershell
npm --workspace=@controle-eta/shared run build
npm run db:setup
```
Usuário inicial criado pelo seed:
- **Usuário:** `admin`
- **Senha:** `admin123`

### 3. Iniciar API e Frontend (em terminais separados)
```powershell
npm run dev:api
```
```powershell
npm run dev:web
```
Acesse `http://localhost:5173`.

### 4. Testes e Build de Produção
```powershell
npm test
npm run build
```
