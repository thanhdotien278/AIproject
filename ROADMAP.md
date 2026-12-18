# Roadmap

This roadmap outlines planned improvements for **Conference Registration System** over the next 3–6 months. Priorities may evolve based on community feedback and contributor pull requests.

## Near-Term (1–2 Months)

- **One-Command Docker Self-Hosting** ([#12](https://github.com/thanhdotien278/AIproject/issues/12)) — Multi-stage `Dockerfile` and `docker-compose.yml` bundling Node.js and MongoDB for rapid local evaluation and deployment.
- **Role-Based Admin Authorization** ([#13](https://github.com/thanhdotien278/AIproject/issues/13)) — Enforce `admin` vs `receptionist` permissions across `backend/routes/admin.js` endpoints with unit test coverage.
- **OpenAPI 3.0 Documentation** ([#15](https://github.com/thanhdotien278/AIproject/issues/15)) — Publish `docs/openapi.yaml` covering public registration, QR attendance, stats, and admin APIs.

## Mid-Term (2–4 Months)

- **Shared QR Token Store for Clustered Deployments** ([#14](https://github.com/thanhdotien278/AIproject/issues/14)) — Abstract `backend/services/attendanceQrStore.js` to support MongoDB TTL or Redis storage alongside the default in-memory adapter.
- **End-to-End Check-In Persistence** — Extend the dynamic QR validation flow to record attendance timestamps and check-in history directly for registered participants.

## Long-Term (4–6 Months)

- **Container Image Publishing (GHCR)** — Automated multi-arch container image builds on tagged releases.
- **Multi-Language UI Localization (i18n)** — Pluggable locale bundles beyond Vietnamese and English defaults.

Have an idea or want to pick up a task? Check [CONTRIBUTING.md](CONTRIBUTING.md) or join [GitHub Discussions](https://github.com/thanhdotien278/AIproject/discussions).
