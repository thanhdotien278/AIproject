# Security Policy

## Supported Versions

| Version | Supported          |
| ------- | ------------------ |
| `1.x`   | :white_check_mark: |
| `< 1.0` | :x:                |

## Reporting a Vulnerability

Please **do not** report security vulnerabilities through public GitHub issues or Discussions.

Instead, report vulnerabilities privately using **GitHub Security Advisories**:

- https://github.com/thanhdotien278/AIproject/security/advisories/new

Please include:
- Description of the vulnerability and affected component/file
- Steps to reproduce or proof-of-concept
- Potential impact and any suggested remediation

### Response SLA

- **Acknowledgement:** Within **48 hours** of receipt.
- **Triage & Remediation Plan:** Within **7 days**, including severity assessment and target patch timeline.
- Coordinated disclosure will be arranged with the reporter once a fix is released.

## Self-Hosting Security Best Practices

- Never commit `.env` files, database credentials, or SMTP app passwords.
- Always set strong values for `SESSION_SECRET` and `ADMIN_PASSWORD` in production.
- Run behind HTTPS (e.g., Nginx + Certbot) with `NODE_ENV=production`.
- Keep dependencies updated via Dependabot and `npm audit`.
