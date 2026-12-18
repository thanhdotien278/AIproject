# Contributing to Conference Registration System

Thank you for your interest in contributing! Please take a moment to review this guide and our [Code of Conduct](CODE_OF_CONDUCT.md).

## Prerequisites

- **Node.js** >= 18 (Node 22 recommended; tested on Node 22 & 24)
- **MongoDB** (local instance or MongoDB Atlas URI)
- **npm**

## Local Setup

1. Fork and clone the repository:
   ```bash
   git clone https://github.com/<your-username>/AIproject.git
   cd AIproject
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Configure environment variables:
   ```bash
   cp .env.example .env
   ```
   Update `MONGODB_URI`, `SESSION_SECRET`, and optional SMTP settings in `.env`.
4. Build assets and seed sample data (optional):
   ```bash
   npm run build:css
   npm run dashboard:build
   npm run seed
   ```
5. Start development servers:
   ```bash
   npm run dev:all
   ```

## Development Workflow

1. Create a descriptive branch from `main`:
   ```bash
   git checkout -b feat/your-feature-name
   ```
2. Make focused, minimal changes and add or update Jest tests in `__tests__/`.
3. Verify locally before opening a Pull Request:
   ```bash
   node --check backend/server.js
   npx jest --verbose
   npm run build:css
   npm run dashboard:build
   ```
4. Open a Pull Request against `main` using the PR template and link any related issue.

## Coding Standards

- Follow existing Express MVC patterns (`backend/routes/`, `backend/controllers/`, `backend/models/`, `backend/services/`).
- Never commit `.env` files, real credentials, or un-anonymized personal data.
- Validate user inputs and file uploads server-side.
- Keep documentation (`README.md`, `docs/`) in sync with behavioral changes.
