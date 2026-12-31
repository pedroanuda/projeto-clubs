<p align="center">
  <strong>Português (Brasil)</strong> •
  <a href="./README.en.md">English</a>
</p>

# Projeto Clubs

![Início](https://img.shields.io/badge/In%C3%ADcio-2023-blue)
![Situação](https://img.shields.io/badge/Situa%C3%A7%C3%A3o-em%20desenvolvimento-teal)
![GitHub Release](https://img.shields.io/github/v/release/pedroanuda/projeto-clubs?label=%C3%9Altima%20Release)

Aplicação para apoiar donos de **Banho e Tosa** na organização do dia a dia do negócio, salvando os dados localmente no dispositivo.

Um dos planos futuros do projeto é oferecer relatórios e indicadores para ajudar na tomada de decisão do negócio.

## O que já existe

- **Pets**: cadastro com foto, raça, sexo, data de nascimento, valor de pacote e observações, além de busca e arquivamento.
- **Donos**: cadastro de tutores com múltiplos telefones, e-mail, endereços, anotações e vínculo com seus pets.
- **Serviços e Pacotes**: cadastro de serviços avulsos (com ícone e preço) e modelos de pacote (combinando serviços com quantidade, frequência semanal/mensal e cálculo de economia), além de arquivamento.
- **Configurações**: alternância de tema claro/escuro.

## Tecnologias

- [Tauri 2](https://tauri.app/) (Rust) para rodar como aplicativo desktop
- [React](https://react.dev/) + TypeScript + [Vite](https://vite.dev/)
- [SQLite](https://www.sqlite.org/) (`sqlx`) para armazenamento local

## Como iniciar

### Pré-requisitos

- [Node.js](https://nodejs.org/)
- [Rust](https://www.rust-lang.org/) e os requisitos do [Tauri](https://tauri.app/start/prerequisites/)

### Executando em desenvolvimento

```bash
# Instale as dependências
pnpm install

# Inicie o aplicativo
pnpm tauri dev
```

*(Também funciona com `npm install` e `npm run tauri dev`.)*

### Gerando o executável

```bash
pnpm tauri build
```
