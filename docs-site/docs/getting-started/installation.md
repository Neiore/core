---
title: Installation
sidebar_position: 1
---

## Requirements

| | Supported |
| --- | --- |
| Node.js | 22 or later. NestJS 12 needs 22.12 or later |
| NestJS | 11 and 12 |
| TypeScript | 5.9, 6 and 7 with NestJS 11; 6 and 7 with NestJS 12 |

See [compatibility](../help/compatibility.md) for the combinations that were tested.

## Install

<Tabs groupId="pm">
<TabItem value="npm" label="npm">

```bash
npm install @neiore/core
```

</TabItem>
<TabItem value="pnpm" label="pnpm">

```bash
pnpm add @neiore/core
```

</TabItem>
</Tabs>

:::note If the registry answers E404
The package is not available from your registry. Install a packed archive instead: `npm install ./neiore-core-2.0.0.tgz`.
:::

## Peer dependencies

These are shared with your application, so there is exactly one copy of each. npm 7+ and pnpm install missing ones automatically.

`@nestjs/common`, `@nestjs/core`, `@nestjs/passport`, `passport`, `@casl/ability`, `reflect-metadata`, `rxjs`

`jsonwebtoken`, `jwks-rsa`, `passport-jwt` and the Passport type packages are installed for you. The HTTP platform (`@nestjs/platform-express`) is the one your application already uses.

:::info Fastify
The samples and tests run on the Express platform. Fastify has not been verified.
:::

## TypeScript settings

Decorators must be enabled, as in any NestJS project:

```json title="tsconfig.json"
{
  "compilerOptions": {
    "experimentalDecorators": true,
    "emitDecoratorMetadata": true
  }
}
```

## Generate a secret

```bash
node -e "console.log(require('@neiore/core').generateSecret())"
```

`generateSecret(bytes)` returns a random URL-safe string. The default and minimum size is 32 bytes. Keep it in a secret manager or environment variable, never in source control.

Next: [quick start](./quick-start.md).
