# Security policy

## Supported versions

Security fixes are provided for the **latest released version** of `@neiore/core` (and the latest pre-release line, if one is published).
Older versions are not patched; move to the current release.

## Reporting a vulnerability

**Please do not open a public issue for a security problem.**

Use GitHub private vulnerability reporting for this repository: <https://github.com/bsachref/neiore/security/advisories/new>.

Please include the affected version, a description, reproduction steps or a proof of concept, the impact you expect and any suggested fix.
Do not include real credentials or personal data.

## What to expect

These are the goals of the project, not a contractual service level.

- Acknowledgement of a report within 5 working days.
- An assessment and, for valid reports, a fix plan within 30 days.
- Coordinated disclosure: please allow a reasonable period for a fix before publishing details. Fixed vulnerabilities are announced in the
  CHANGELOG and a GitHub security advisory, crediting the reporter if desired.

## Scope

In scope: the code published as `@neiore/core` (authentication, JWT/JWKS verification, refresh tokens, authorization, the `/extension` entry point).
Out of scope: vulnerabilities in your application, in your `UserResolver`, `RefreshTokenStore`, resource loaders, policies or custom strategies, and
misconfiguration that the documentation warns against.

## Hardening guidance

See [docs/security.md](./docs/security.md) for the security model and the production checklist.

See [docs/security/security-review-report.md](docs/security/security-review-report.md) for the internal security review (not an independent audit).
