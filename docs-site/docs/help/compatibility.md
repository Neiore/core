---
title: Compatibility
sidebar_position: 3
---

## Declared

These are the ranges in `package.json`. A declared range is not proof that every version in it was tested.

| Component | Declared |
| --- | --- |
| Node.js | `>=22` (`engines`) |
| `@nestjs/common`, `@nestjs/core`, `@nestjs/passport` | `^11.0.0 \|\| ^12.0.0` |
| `passport` | `^0.6.0 \|\| ^0.7.0` |
| `@casl/ability` | `^6.0.0` |
| `reflect-metadata` | `^0.1.13 \|\| ^0.2.0` |
| `rxjs` | `^7.8.0` |
| TypeScript | no range declared; type declarations ship with the package |

NestJS 12 is published as ES modules only. This CommonJS package loads it with `require(esm)`, which needs **Node 22.12** or later.

## Tested

The packed archive (`npm pack`) was installed into new applications with their own dependency trees, compiled with the application's
TypeScript and run with real HTTP requests (43 checks, `scripts/consumer-check.mjs`). Last run: 2026-12-26, Linux, npm 10.9.9 and
pnpm 10.28.0, newest NestJS 11 and 12 releases at that date (11.2 and 12.7).

| Node.js | Package manager | NestJS | TypeScript |
| --- | --- | --- | --- |
| 22.23 | npm, pnpm | 11, 12 | 7 |
| 22.23 | npm | 11 | 5.9, 6 |
| 22.23 | npm | 12 | 6 |
| 26.15 | npm, pnpm | 11, 12 | 7 |

ES-module applications (`"type": "module"`, `moduleResolution: NodeNext`) were checked on Node.js 22.23 and 26.15 with NestJS 11
(TypeScript 5.9) and NestJS 12 (TypeScript 6). The library's own unit and end-to-end suites run against NestJS 11.

NestJS 12 with TypeScript 5.x in a CommonJS application is not supported: use TypeScript 6 or later, or NestJS 11.

## Not verified

Node.js 23, 24 and 25; Windows and macOS; Yarn and Bun as consumers' package managers; the Fastify platform; NestJS 11 releases older than
the ones resolved during testing. Node.js 21 and older is not supported.

## Module formats

CommonJS with two entry points: `@neiore/core` and `@neiore/core/extension`.

The code samples in this site use NestJS 11 and TypeScript 5.9.
