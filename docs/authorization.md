# Authorization

Authentication answers _who is this_; authorization answers _may they do this_. Neiore evaluates authorization in a guard that runs after
authentication, and it **fails closed**: whatever cannot be evaluated is denied.

## Enabling it

```ts
NeioreModule.forRoot({
  authentication: { globalGuard: true, jwt: {/* ... */} },
  authorization: {
    enabled: true,
    globalGuard: true, // evaluate every route
    abilityFactory: AppAbilities, // only needed for @CheckAbility / @Authorize({ action, subject })
  },
});
```

With `globalGuard: true` every route must say what it requires. A route with **no** rule answers `403 Access denied`, unless you opt
out explicitly:

| Decorator                                       | Effect                                                                    |
| ----------------------------------------------- | ------------------------------------------------------------------------- |
| `@Public()`                                     | No authentication and no authorization (health checks, token issuing)     |
| `@AllowAuthenticated()`                         | Any authenticated user may call it; no further rule                       |
| `@Roles('admin', 'editor')`                     | The user needs **at least one** of the roles                              |
| `@Permissions('reports.read', 'reports.write')` | The user needs **all** of the permissions                                 |
| `@CheckAbility({ action, subject })`            | A CASL ability check                                                      |
| `@Policy(PolicyClass)`                          | A custom policy (`evaluate(context)` returns `true`/`false`)              |
| `@Authorize({ ... })`                           | One rule, `anyOf` or `allOf` of rules (role, permission, CASL, condition) |
| `@Resource({ ... })`                            | Tells the guard which entity the rule applies to                          |

`authorization.defaultBehavior: 'allow-authenticated'` changes the default for rule-less routes from deny to "authenticated users may
pass". Prefer the explicit `@AllowAuthenticated()` on the routes that need it.

Roles and permissions are read from `request.user.roles` and `request.user.permissions`. Put them there with a
[UserResolver](./user-resolver.md), from your own data.

## Why a route is denied

`403 Access denied` on a new route usually means the route declares **no** authorization rule: authentication succeeded, but nothing authorized the call. The same message is used when a `@Resource` is rejected (no loader, invalid `source`, or a result that is not an object); the server log says which.

| Declaration on the route                                             | Result for an authenticated user                         |
| -------------------------------------------------------------------- | -------------------------------------------------------- |
| `@Roles`, `@Permissions`, `@Authorize`, `@CheckAbility` or `@Policy` | Those rules are evaluated (all declared kinds must pass) |
| `@AllowAuthenticated()` and no rule                                  | Allowed                                                  |
| Nothing, `defaultBehavior: 'deny'` (default)                         | `403 Access denied`                                      |
| Nothing, `defaultBehavior: 'allow-authenticated'`                    | Allowed                                                  |
| `@Public()`                                                          | No authentication or authorization at all                |

**Controller level and method level.** Each kind of decorator is looked up on the method first, then on the controller, and **the first one
found is used; they are not merged**. A method-level `@Roles('a')` replaces a controller-level `@Roles('b')`. Decorators of different
kinds (`@Roles` on the controller, `@Permissions` on the method) are all evaluated, combined with AND. `@AllowAuthenticated()` on a controller
applies to its routes that declare no rule.

**Authentication versus authorization.** `401` = who are you (missing/invalid credential, rejected by the resolver). `403` = you are known but
nothing allows this route. If you see `403 Access denied` on a new route, add the intended decorator; do not turn on `allow-authenticated`
globally to silence it.

## Examples

```ts
// file: reports.controller.ts
import { Controller, Delete, Get, Param } from '@nestjs/common';
import {
  AllowAuthenticated,
  Authorize,
  CheckAbility,
  Permissions,
  Public,
  Roles,
} from '@neiore/core';

@Controller('reports')
export class ReportsController {
  @Public()
  @Get('status')
  status() {
    return { ok: true };
  }

  @AllowAuthenticated()
  @Get('mine')
  mine() {
    return [];
  }

  @Roles('admin', 'auditor')
  @Get('all')
  all() {
    return [];
  }

  @Permissions('reports.read', 'reports.export')
  @Get('export')
  exportAll() {
    return 'csv';
  }

  @CheckAbility({ action: 'delete', subject: 'Report' })
  @Delete(':id')
  remove(@Param('id') id: string) {
    return { removed: id };
  }

  @Authorize({ anyOf: [{ role: 'admin' }, { permission: 'reports.manage' }] })
  @Get('manage')
  manage() {
    return 'managed';
  }
}
```

## CASL abilities

```ts
// file: app.abilities.ts
import { AbilityBuilder, createMongoAbility } from '@casl/ability';
import { Injectable } from '@nestjs/common';
import { AbilityContext, AbilityFactory } from '@neiore/core';

@Injectable()
export class AppAbilities implements AbilityFactory {
  createForUser(user: { id: string; roles?: string[] }, _context?: AbilityContext) {
    const { can, build } = new AbilityBuilder(createMongoAbility);
    can('read', 'Report');
    if (user.roles?.includes('admin')) can('delete', 'Report');
    can('update', 'Report', { ownerId: user.id }); // conditional rule
    return build();
  }
}
```

Register it with `authorization.abilityFactory: AppAbilities` and as a provider of your module if it injects services. Abilities are cached
per request and user.

## Rules about a specific entity (`@Resource`)

Rules such as "only the owner may update" need the entity. `@Resource` says where it comes from.

```ts
// file: documents.controller.ts
import { Controller, Injectable, Param, Put } from '@nestjs/common';
import { Authorize, Resource, ResourceLoadContext, ResourceLoader } from '@neiore/core';

interface Doc {
  id: string;
  ownerId: string;
}

@Injectable()
export class DocLoader implements ResourceLoader {
  // `load.user` is the authenticated user. Scope your query with it when documents are visible only to some users.
  async load(id: unknown, _ctx: unknown, load?: ResourceLoadContext): Promise<Doc | null> {
    const user = load?.user as { id?: string } | undefined;
    const row = await findDoc(String(id), user?.id);
    return row ?? null; // null: the request answers 404
  }
}
declare function findDoc(id: string, userId?: string): Promise<Doc | undefined>;

@Controller('documents')
export class DocumentsController {
  @Authorize({ condition: { ownerId: '$user.id' } }) // the loaded entity's ownerId must equal the user's id
  @Resource({ source: 'params', property: 'id', loader: DocLoader })
  @Put(':id')
  update(@Param('id') id: string) {
    return { updated: id };
  }
}
```

Register `DocLoader` as a provider in your module. A `resolver` (`@Resource({ resolver })`) is the alternative when the entity
cannot be found from one request value. Loaders and resolvers follow the **same contract**: returning `null`/`undefined` for a required
resource answers `404 Resource not found`, and throwing an `HttpException` keeps its status.

### Optional resources

A route whose resource may legitimately not exist can say so: `@Resource({ resolver: R, optional: true })` (or with `source`/`loader`). When
nothing is found the rules run without a resource: a role or permission rule can still allow, a `condition` on the resource denies. A missing
resource never bypasses a rule.

### Why a loader is needed

Without a loader the "resource" would be whatever the client sent, and a client can send anything. Therefore:

- `@Resource({ source, property })` **without** a loader is **denied (403)** unless you set `allowUntrustedInput: true`. Use that only
  when the rule validates the input itself and never uses it as proof of ownership.
- An invalid `source` (anything but `params`, `body`, `query`) and a loader/resolver that returns something that is not an object (a string,
  a number, an array) are denied as well.

## Fail-closed summary

Each of these ends in a denial, never in a `2xx`, and the handler does not run:

| Situation                                                                    | Response                                                                                                                                 |
| ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Route without any rule (global guard)                                        | 403                                                                                                                                      |
| Not authenticated                                                            | 401                                                                                                                                      |
| Missing role / permission / failed condition                                 | 403                                                                                                                                      |
| No `abilityFactory` configured (CASL rules)                                  | 403                                                                                                                                      |
| Ability factory returns something that is not a CASL ability (for example nothing) | 500                                                                                                                                |
| Ability factory, policy, loader or resolver **throws** an `HttpException`    | that status and body; the handler does not run                                                                                           |
| Ability factory, policy, loader or resolver **throws** any other error       | generic `500`; the cause is logged (redacted) and never sent. Never a `403`, never a pass                                                |
| Policy returns anything other than `true` (`'yes'`, `1`, `undefined`)        | 403                                                                                                                                      |
| Loader or resolver returns a non-object                                      | 403                                                                                                                                      |
| Loader finds nothing (required resource)                                     | 404                                                                                                                                      |
| Resolver finds nothing (required resource)                                   | 404, as for loaders. With `optional: true` the rules decide without a resource. See [errors-and-responses.md](./errors-and-responses.md) |
| Empty `@Authorize({})`, `anyOf: []`, `allOf: []` and incomplete CASL rules   | 403                                                                                                                                      |

Error bodies are generic; they never carry stack traces, hostnames or the text of an internal error.

## `@Authorize()` reference

`@Authorize(options)` is available on controllers and routes. `options` is an `AuthorizationOptions`:

```ts
interface AuthorizationRule {
  action?: string;
  subject?: string | Class; // CASL check (both required together)
  role?: string;
  permission?: string; // exact match in user.roles / user.permissions
  condition?: Record<string, string | number | boolean | null | undefined>;
}
interface AuthorizationOptions extends AuthorizationRule {
  anyOf?: AuthorizationRule[];
  allOf?: AuthorizationRule[];
}
```

- All criteria inside **one rule** must pass (AND). A rule with no criteria denies.
- The options' own criteria, `anyOf` and `allOf` are combined with AND. `anyOf` passes when at least one rule passes (an empty list denies);
  `allOf` passes when every rule passes (an empty list denies). `@Authorize({})` denies.
- `condition` compares properties of the loaded resource (`@Resource`) with literal values or with `'$user.<path>'`, which reads the
  authenticated user (`'$user.id'`, `'$user.profile.team'`). Paths may be dotted. Equality treats numbers and strings alike (`1` equals `'1'`), never
  `null`/`undefined`. A `condition` needs an entity; without a resource it denies. No other operators exist.
- A CASL rule (`action` + `subject`) needs `abilityFactory`; a rule with only one of them denies.
- Failure: `403 Authorization denied`.

## `AuthorizationService` methods

| Method                                       | Behaviour                                                                                                                                                                                                        |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `createAbility(user, context?)`              | Returns the CASL ability: from your `abilityFactory` when `mode` is `casl` and a factory exists, otherwise an ability that denies everything. Cached per request and user object when `context.request` is given |
| `can(user, action, subject, context?)`       | `Promise<boolean>` using that ability. `subject` is a type name, a class or an entity                                                                                                                            |
| `assertCan(user, action, subject, context?)` | `Promise<void>`; throws `InsufficientPermissionsException` (`403 Insufficient permissions`) when `can` is false                                                                                                  |

`AuthorizationContext` carries the user, the loaded resource and the request; `AbilityContext` is `{ request? }`.

## Using `AuthorizationGuard` directly

`AuthorizationGuard` is exported and documented for per-route use together with the authentication guard:
`@UseGuards(NeioreAuthGuard, AuthorizationGuard)`. It is useful when `authorization.globalGuard` is `false` but `authorization.enabled` is `true`.
It reads the same decorators and applies the same fail-closed rules. It must run after `NeioreAuthGuard` (it reads `request.user`). If
`authorization.enabled` is `false` it allows everything. `GlobalAuthorizationGuard` is internal; use `globalGuard: true` instead.

## Programmatic use

`AuthorizationService` can be injected for decisions outside the guard, such as filtering a list or a service-layer check: `can(user, action, subject, context?)` returns a boolean, `assertCan(...)` throws `403`, `createAbility(user)` builds the CASL ability. The same fail-closed rules apply (no ability factory means every check is denied).
