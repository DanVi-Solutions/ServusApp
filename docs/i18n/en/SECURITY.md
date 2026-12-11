# Security Policy

[🇧🇷 Português](../../../SECURITY.md) · 🇺🇸 **English**

Servus stores church and volunteer data. We take security seriously and appreciate everyone who helps us find and fix issues responsibly.

## Supported Versions

We fix security vulnerabilities exclusively on the current version of the `main` branch. Older versions and forks do not receive patches.

## Reporting a Vulnerability

> [!CAUTION]
> **Do not report vulnerabilities in public issues, Pull Requests, or discussions.** Disclosing a flaw before a fix is released can expose real church and volunteer data.

Report privately through one of these channels:

1. **GitHub (recommended):** under the repository's **Security** tab, click **Report a vulnerability**.
2. **Email:** **servus.suporte@gmail.com**, with the subject `[SECURITY]`.

Whenever possible, include:

- a description of the flaw and the affected component (API, web app, or infrastructure);
- steps to reproduce or a proof of concept;
- potential impact (e.g., cross-ministry data access or privilege escalation);
- a suggested fix, if you have one.

## What Happens Next

| Stage                                    | Expected timeline                                          |
| :--------------------------------------- | :--------------------------------------------------------- |
| Receipt confirmation                     | within 3 business days                                     |
| Initial assessment and severity feedback | within 10 business days                                    |
| Fix                                      | depending on severity, with progress updates along the way |

After the fix is published, we may disclose the case and credit the reporter if desired. Please do not publicly disclose the vulnerability before then.

## Scope

Reports are especially relevant regarding:

- **Access:** issuance, validation, and recovery of credential codes, sessions, and tokens;
- **Permissions:** unauthorized access across roles or across ministries;
- **Personal data exposure:** volunteer information visible to unauthorized users.

Out of scope: denial-of-service (DoS) attacks, spam, social engineering, tests affecting data or availability of real production instances, and flaws requiring physical access to the victim's device.

## Good-Faith Research

We will not take legal action against researchers who report vulnerabilities in good faith under this policy—without accessing, modifying, or deleting third-party data beyond what is necessary to demonstrate the issue, and without degrading service availability.

## For Self-Hosters

If you run your own Servus instance:

- Generate random, strong, distinct secrets (at least 32 characters) for `JWT_SECRET` and `CREDENTIAL_NUMBER_SECRET`.
- Always use HTTPS. It is required for installing the PWA, delivering Web Push notifications, and enabling camera access for QR Code scanning.
- Restrict `CORS_ORIGIN` to your frontend domains.
- Set `TRUST_PROXY` when the API runs behind a reverse proxy so rate limiting identifies the real client IP.
- Keep API documentation (`DOCS_ENABLED`) disabled in production (already the default).
