<p align="center">
  <a href="./README.md">Português (Brasil)</a> •
  <strong>English</strong>
</p>

# Projeto Clubs

![Started](https://img.shields.io/badge/Started-2023-blue)
![Status](https://img.shields.io/badge/Status-in%20development-teal)
![GitHub Release](https://img.shields.io/github/v/release/pedroanuda/projeto-clubs?label=Latest%20Release)

An application to help **pet grooming** business owners organize their daily work, storing data locally on the device.

One of the future plans for the project is to provide reports and indicators to help with business decisions.

## What's already built

- **Pets**: registration with photo, breed, gender, date of birth, package price, and notes, plus search and archiving.
- **Owners**: client records with multiple phone numbers, email, addresses, notes, and linked pets.
- **Services & Packages**: catalog of individual services (with icon and price) and package models (combining services with quantity, weekly/monthly frequency, and savings estimate), plus archiving.
- **Settings**: light/dark theme toggle.

## Technologies

- [Tauri 2](https://tauri.app/) (Rust) to run as a desktop app
- [React](https://react.dev/) + TypeScript + [Vite](https://vite.dev/)
- [SQLite](https://www.sqlite.org/) (`sqlx`) for local storage

## Getting started

### Prerequisites

- [Node.js](https://nodejs.org/)
- [Rust](https://www.rust-lang.org/) and the [Tauri prerequisites](https://tauri.app/start/prerequisites/)

### Running in development

```bash
# Install dependencies
pnpm install

# Start the app
pnpm tauri dev
```

_(Also works with `npm install` and `npm run tauri dev`.)_

### Building the executable

```bash
pnpm tauri build
```
