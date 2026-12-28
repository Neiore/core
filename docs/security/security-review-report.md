# Neiore security review report

This is an internal engineering review of `@neiore/core` 2.0.0. It is **not an independent audit** and it does not certify the package. It separates what was executed by tools, what was verified by automated tests, and what was assessed by manual reading.

## 1. Scope

In scope: everything under `src/` that ships in the package (JWT verification and issuing, JWKS client, refresh-token rotation, guards, strategy registration, authorization guard, resource resolution, failure handling, configuration validation) and the package metadata and build output.

Out of scope: the host application, the application's user store, the refresh-token store implementation, network and deployment controls, and the Nest/Passport/CASL libraries themselves beyond dependency scanning.

## 2. Method

| Activity                                                   | Kind           | Status                                                                                                                              |
| ---------------------------------------------------------- | -------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Source review against RFC 8725 (JWT best current practice) | Manual         | Done                                                                                                                                |
| Unit and e2e security tests                                | Automated      | Executed (see section 15)                                                                                                           |
| Semgrep with local rules (`.semgrep/neiore-core.yml`)      | Automated SAST | Executed, 0 findings after 2 triaged                                                                                                |
| `npm audit` (production and full tree)                     | Automated SCA  | Executed                                                                                                                            |
| detect-secrets scan                                        | Automated      | Executed                                                                                                                            |
| CycloneDX SBOM (production deps)                           | Automated      | Generated                                                                                                                           |
| CodeQL, gitleaks, dependency-review, OSV scanner           | Automated      | **Not executed** here (workflow written in `.github/workflows/security.yml`; OSV binary could not be run in the review environment) |
| GitHub Actions run of the security workflow                | Automated      | **Not executed**                                                                                                                    |

## 3. Assets and trust boundaries

Assets: signing secrets and keys, issued access/refresh tokens, the resolved identity attached to a request, authorization decisions.

Boundaries: (1) the network edge delivering bearer tokens; (2) the JWKS endpoint, which is an untrusted remote source of key material; (3) the refresh-token store supplied by the application; (4) application callbacks (strategies, `UserResolver`, resource loaders), which Core treats as untrusted-to-fail: any unexpected error never grants access.

## 4. Threat model (summary)

Token forgery or algorithm confusion; token replay (access and refresh); key injection through token headers; JWKS poisoning, outage or slowdown; refresh-token theft and concurrent redemption; authorization bypass through missing resources or thrown errors; secret disclosure through logs or error bodies; supply-chain compromise of dependencies.

## 5. Authentication assessment (JWT, RFC 8725)

- Algorithms are an explicit allow-list per configuration; `none` (any casing), empty and missing `alg` are rejected; the token header algorithm must match the configured key family (symmetric vs asymmetric mismatch rejected).
- `ignoreExpiration` is never enabled; `exp`, `nbf` honoured; `clockTolerance` bounded.
- `iss` / `aud` / `sub` are validated when configured; malformed `sub`/`iss` rejected.
- Header-supplied key material (`jwk`, `jku`, embedded keys) is ignored; `kid` is used only as a lookup key into configured material and injection payloads in `kid` do not reach any interpreter.
- Refresh tokens cannot be used as access tokens (`token_use` checked).
- Secrets: minimum length is enforced at startup and access and refresh secrets must differ.
- Not enforced: the optional `typ` header. Documented as a residual risk (section 14).

## 6. JWKS assessment

Verified by tests: key selection by `kid`, caching, rotation with refetch, rate-limited refetch, fetch timeout, network and HTTP failures, invalid JSON and invalid key sets, rejection of symmetric (`oct`) keys from a remote set, algorithm pinning. Failures fail closed (request rejected, no stale-forever trust beyond configured cache behaviour).

## 7. Refresh-token assessment

Rotation with single-use consumption; reuse detection revokes the token family; concurrent redemption of one token yields at most one success; store failures fail closed; stateless mode is documented as non-revocable. Refresh tokens and secrets are not written to logs (redaction utility). The refresh store's atomicity of `consume` is the application's responsibility and is documented.

## 8. Authorization assessment

The authorization guard fails closed: denial → 403, required resource not found → 404, optional resources explicit, `HttpException` preserved, any other thrown error → generic 500 with server-side redacted logging and no grant. Strategy classes are resolved from the application container; request/transient scope is refused with an actionable error. Unknown strategy names → 401.

## 9. Resource-loading assessment

Resource resolution is application-supplied. Core does not interpret loader results beyond presence. Missing required resources cannot silently grant access. Covered by `test/resource-resolution.e2e-spec.ts` and `test/strategy-di.e2e-spec.ts`.

## 10. Dependency analysis

`npm audit`, production dependencies only: **0 vulnerabilities** (44 packages). Full tree including dev tooling: **1 critical and 14 high**, all in development-only chains (the release tooling and its transitive packages). They are not part of the published package.

## 11. Static analysis

Semgrep (9 local rules: dynamic code execution, child processes, `ignoreExpiration`, `alg: none`/unverified decode, weak hashes, `Math.random`, disabled TLS verification, `console`, non-constant-time secret comparison). Rules were confirmed to fire on a fixture. Two findings on the source were triaged and annotated with justification: `jwt.decode` of a token Core itself signed (used only to revoke) and a startup equality comparison of two configured secrets (not attacker-controlled).

## 12. Secret scanning

detect-secrets: findings limited to test fixtures and documentation placeholders (reviewed manually). No real credential found. The published package contains no `.env`, tests or source maps.

## 13. SBOM

CycloneDX 1.5 JSON for production dependencies (40 components) generated; the CI workflow generates it on each run.

## 14. Residual risks and findings register

| ID  | Finding                                                                      | Severity             | Status                                                                                                                                                                                           |
| --- | ---------------------------------------------------------------------------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| R1  | 1 critical / 14 high advisories in dev-only release-tooling dependency chain | High (dev only)      | **Open.** Not shipped; remediation is to update or replace the release tooling. The stated policy (critical/high block release) is therefore _not met for the dev tree_; owner decision required |
| R2  | `typ` header not enforced                                                    | Low                  | Accepted, documented                                                                                                                                                                             |
| R3  | Refresh-store atomicity depends on the application                           | Medium (integration) | Documented                                                                                                                                                                                       |
| R4  | CodeQL, gitleaks, dependency-review, OSV not run                             | Process              | Open until the owner runs the workflow                                                                                                                                                           |
| R5  | Stateless refresh tokens cannot be revoked                                   | Low                  | Documented                                                                                                                                                                                       |

No exploitable vulnerability in shipped code was found by the activities above. Absence of findings is not proof of absence of defects.

## 15. Tests executed

Latest full run of the Core suites: unit 20 suites / 202 tests passed; e2e 9 suites / 152 tests passed. Security-relevant suites: `jwt-hardening`, `jwt-claims-hardening`, `refresh-hardening`, `refresh-lifecycle`, `secret-hardening`, `security-regression`, `failure.util`, and e2e `jwks-lifecycle`, `jwt-asymmetric`, `fail-closed-authorization`, `resource-resolution`, `strategy-di`.

## 16. Tests and checks not executed

CodeQL, gitleaks, GitHub dependency review, OSV scanning, the GitHub Actions workflow, unit and end-to-end suites against Nest 12 (the packed-package consumer checks do cover Nest 12, see `node-support.md`).

## 17. Severity classification

Critical/High: remotely exploitable flaw in shipped code, or advisory in a shipped dependency. Medium: requires a specific integration mistake. Low: hardening gap. None of the Critical/High class was found in shipped code; R1 is High by advisory rating but dev-only.

## 18. Remediation performed during this review

Fail-closed error handling; required-resource 404 semantics; DI-resolved strategies with scope refusal; redacted logging; justified Semgrep suppressions; added claim-level JWT hardening tests; security workflow and local SAST rules added.

## 19. Recommendations

Resolve R1 before the first release or record an explicit owner risk acceptance; run the security workflow on GitHub and attach results; consider enforcing `typ`; keep the refresh-store contract tests in the application.

## 20. Limitations

Single reviewer (automated assistant) with the tools available in a sandbox; no penetration test, no fuzzing campaign, no independent audit; the findings reflect the code at the time of review.
