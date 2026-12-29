# Conference Registration System

[![CI](https://github.com/thanhdotien278/AIproject/actions/workflows/ci.yml/badge.svg)](https://github.com/thanhdotien278/AIproject/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

A mobile-friendly conference registration, dynamic QR check-in, admin management, and real-time analytics platform built with **Node.js**, **Express**, **MongoDB**, **Tailwind CSS**, **EJS**, **Socket.IO**, and **React**.

## Features

- **Public Event Portal & Configurable Registration (`/` & `/register`)**: Mobile-responsive registration forms with per-conference field toggles, server-side validation, and atomic participant ID generation.
- **Dynamic QR Check-In (`/qrcode` & `/api/attendance-qr`)**: Rotating TOTP-based QR codes with configurable availability windows and optional Wi-Fi/IP subnet filtering.
- **Admin Management Dashboard (`/admin/*`)**: Manage conferences, locations, speakers (with avatar uploads), document attachments (validated by magic bytes), users, and participants.
- **Real-Time Analytics (`/dashboard`)**: Live React + Recharts analytics dashboard updated in real time via Socket.IO.
- **Notifications & Exports**: Automated confirmation emails with optional attachments (Nodemailer), PDF invitations (`jspdf`), and Excel participant exports (`write-excel-file`).

## Prerequisites

- **Node.js** >= 18 (Node 22 recommended)
- **MongoDB** (local instance or MongoDB Atlas)
- **npm**

## Quick Start

1. **Clone and install dependencies:**
   ```bash
   git clone https://github.com/thanhdotien278/AIproject.git
   cd AIproject
   npm install
   ```

2. **Configure environment variables:**
   ```bash
   cp .env.example .env
   ```
   Edit `.env` with your MongoDB URI, session secret, and optional SMTP credentials.

3. **Build frontend assets:**
   ```bash
   npm run build:css
   npm run dashboard:build
   ```

4. **Seed initial admin user (optional):**
   ```bash
   npm run seed
   ```

5. **Run the application:**
   ```bash
   # Development (hot-reload server + Tailwind CSS watcher)
   npm run dev:all

   # Production
   npm start
   ```

- Public portal: `http://localhost:3100`
- Registration page: `http://localhost:3100/register`
- Dynamic QR display: `http://localhost:3100/qrcode`
- Real-time analytics dashboard: `http://localhost:3100/dashboard`
- Admin login: `http://localhost:3100/admin/login`

### Docker self-hosting

Docker Compose builds the CSS and React dashboard, starts the Express app and MongoDB, and stores database data and uploads in named volumes. Docker Compose 2.24.0 or newer is required for the optional .env file.

1. Copy `.env.example` to `.env` and set a unique `SESSION_SECRET` (and any optional email settings). In PowerShell, run `Copy-Item .env.example .env`.
2. Start the app and database:
   ```bash
   docker compose up --build
   ```
3. Open `http://localhost:3100`, `/register`, `/dashboard/`, or `/admin/login`.
4. Press `Ctrl+C` to stop the foreground services. Run `docker compose down` to remove the containers; the `mongodb_data` volume keeps database data for the next start.

The `app_uploads` and `public_uploads` volumes preserve conference documents and public uploads across container recreation. Running `docker compose down -v` removes these volumes as well as the database volume.

The app connects to the Compose `mongo` service automatically, so the local `MONGODB_URI` value in `.env` does not need to change. To create the first admin account, set `ADMIN_USERNAME` and `ADMIN_PASSWORD` in `.env`, then run `docker compose exec app npm run seed` while the services are running. Avoid `docker compose down -v` when you want to keep database data or uploads.

## Environment Variables

| Variable | Description | Default / Example |
| --- | --- | --- |
| `PORT` | HTTP server port | `3100` |
| `NODE_ENV` | Runtime environment (`development` / `production`) | `development` |
| `BASE_URL` | Public base URL used in QR check-in links | `http://localhost:3100` |
| `MONGODB_URI` | MongoDB connection string | `mongodb://localhost:27017/conference-registration` |
| `SESSION_SECRET` | Express session signing secret | `replace-with-a-strong-random-secret` |
| `ADMIN_USERNAME` | Initial admin username for `npm run seed` | `admin` |
| `ADMIN_PASSWORD` | Initial admin password for `npm run seed` | `change-me-before-production` |
| `EMAIL_SERVICE` | Nodemailer transport service | `gmail` |
| `EMAIL_USER` | SMTP sender email address | `your-email@example.com` |
| `EMAIL_PASS` | SMTP password or app password | `your-app-password` |
| `SUPPORT_EMAIL` | Optional support contact displayed on error pages | `support@example.com` |

## Available Scripts

| Command | Purpose |
| --- | --- |
| `npm start` | Start Express + Socket.IO server (`backend/server.js`) |
| `npm run dev:all` | Run Tailwind CSS watcher and Nodemon server concurrently |
| `npm run build:css` | Compile Tailwind CSS bundle (`frontend/public/css/styles.css`) |
| `npm run dashboard:build` | Build React analytics dashboard (`frontend/public/dashboard/`) |
| `npx jest --verbose` | Run all Jest unit and integration test suites |
| `npm run seed` | Create the initial admin user (`backend/config/seedAdmin.js`) |
| `npm run seed:locations` | Seed initial venue locations (`backend/seedLocations.js`) |
| `npm run seed:import` | Import sample dataset from `backend/seed-data/` |
| `npm run seed:export` | Export database collections to `backend/seed-data/` |

## Documentation

- [Documentation Index](docs/index.md)
- [Architecture Overview](docs/architecture.md)
- [API Routes](docs/api-routes.md)
- [Data Models](docs/data-models.md)
- [Deployment Guide (DigitalOcean / Nginx / PM2)](DEPLOYMENT_GUIDE.md)

## Community & Governance

- [Contributing Guide](CONTRIBUTING.md)
- [Code of Conduct](CODE_OF_CONDUCT.md)
- [Security Policy](SECURITY.md)
- [Roadmap](ROADMAP.md)
- [Changelog](CHANGELOG.md)
- [GitHub Discussions](https://github.com/thanhdotien278/AIproject/discussions)

## License

This project is licensed under the [MIT License](LICENSE).
