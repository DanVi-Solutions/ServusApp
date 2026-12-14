# Security Policy

Servus stores church and volunteer data. We take security seriously and appreciate everyone who helps identify and fix vulnerabilities responsibly.

---

## Supported Versions

We fix security vulnerabilities exclusively on the current version of the **`main`** branch. Older versions and forks do not receive security patches.

---

## How to Report a Vulnerability

!!! danger "Never open a public issue"
    **Do not report vulnerabilities in public issues, Pull Requests, or discussions.** Disclosing an issue before a fix is available can expose real church and volunteer data.

Send your report privately through one of our official channels:

1. **GitHub Security Advisories (recommended):** on the **Security** tab of `DanVi-Solutions/ServusApp`, click **Report a vulnerability**.
2. **Email:** `servus.suporte@gmail.com` with the subject `[SECURITY]`.

### What to include in your report

- Description of the vulnerability and the affected part of the system (API, web app, or infrastructure);
- Steps to reproduce or a proof of concept;
- Potential impact (e.g., access to another ministry's data or privilege escalation);
- Suggested remediation, if you have one.

---

## Response Timelines

| Stage | Expected Timeline |
| :---- | :---------------- |
| Acknowledgement of receipt | Up to **3 business days** |
| Initial triage and severity feedback | Up to **10 business days** |
| Fix and release | Based on severity, with progress updates |

Once the fix is published, we may disclose the case and credit the reporter, if desired.

---

## Priority Scope

Reports are especially relevant for:

- **Access and authentication:** issuance, validation, expiration, and recovery of credential codes, sessions, JWT/refresh tokens, QR Code login, and primary phone governance;
- **QR Code check-in:** validation, encryption, and rotation of the church's official QR Code;
- **Authorization and permissions:** unauthorized access across roles (`Role`) or ministries (`Department`);
- **Privacy and data exposure:** volunteer data visible to users who should not have access to it.

Out of scope: denial-of-service (DoS) attacks, spam, social engineering, testing against real production instances, and scenarios requiring physical access to the victim's device.

---

## Good-Faith Research

We will not take action against researchers who report vulnerabilities in good faith under this policy — provided they do not access, modify, or delete third-party data beyond the minimum needed to demonstrate the issue, and do not degrade service availability.

---

## Best Practices for Self-Hosters

If you operate your own Servus instance, also review the [Production Operations](../implantacao/operacao-producao.md) guide:

- Use distinct random secrets (`>= 32 characters`) for `JWT_SECRET` and `CREDENTIAL_NUMBER_SECRET`;
- Always serve over **HTTPS** (required for PWA, Web Push, and camera access in QR Code readers);
- Restrict `CORS_ORIGIN` strictly to your frontend domains;
- Configure `TRUST_PROXY` properly behind a reverse proxy so IP-based rate limiting works accurately;
- Keep `DOCS_ENABLED=false` in production.
