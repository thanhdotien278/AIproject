# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.0.0] - 2026-12-18

### Added
- Configurable multi-conference registration portal with mobile-friendly Tailwind CSS UI (`/` and `/register`).
- Dynamic TOTP-based QR check-in page (`/qrcode` and `/api/attendance-qr`) with configurable availability windows and optional Wi-Fi/IP filtering.
- Admin management dashboard (`/admin/*`) for conferences, locations, speakers (with avatar uploads), document attachments (with magic-byte validation), users, and participants.
- Real-time analytics dashboard (`/dashboard`) powered by React, Recharts, Vite, and Socket.IO.
- Automated confirmation emails via Nodemailer, PDF invitation generation (`jspdf`), and Excel participant export (`write-excel-file`).
- Open-source community infrastructure: `LICENSE` (MIT), `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, `ROADMAP.md`, `CITATION.cff`, GitHub issue/PR templates, Dependabot, and GitHub Actions CI.

### Security
- Replaced vulnerable `xlsx` package with `write-excel-file` for participant Excel exports.
- Upgraded `mongoose`, `nodemailer`, `multer`, `sharp`, and `jest`, resolving all `npm audit` vulnerabilities.
- Anonymized sample seed data in `backend/seed-data/`, removed hardcoded credentials from `backend/config/seedAdmin.js` and `.env.example`, and untracked internal planning artifacts.
