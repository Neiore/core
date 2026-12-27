import { Type } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';

/**
 * Resolve a class-or-instance option from the APPLICATION's dependency-injection container.
 *
 *  1. An instance is returned as-is.
 *  2. A class that the application registered as a provider (in any module) is taken from the
 *     container, so it is built by Nest with the providers visible to its own module, follows its
 *     scope and lifecycle hooks, and may inject application services, repositories and
 *     configuration.
 *  3. A class that is not registered as a provider is instantiated through Nest. That only works
 *     when its dependencies are resolvable from Neiore's own scope (typically: it has none). When
 *     that fails the error says how to fix it: register the class as a provider.
 *
 * Request-scoped and transient providers cannot back a component that is created once at start-up;
 * that is reported at start-up instead of silently using a wrong instance.
 *
 * `label` names what is being resolved (for example `authentication strategy "api-key"`) in errors.
 */
export async function resolveInstance<T>(
  moduleRef: ModuleRef,
  ref: Type<T> | T,
  label = 'component',
): Promise<T> {
  if (typeof ref !== 'function') return ref;
  const type = ref as Type<T>;
  try {
    return moduleRef.get(type, { strict: false });
  } catch (error) {
    if (isScopeError(error)) {
      throw withCause(
        `The ${label} ${type.name} is registered with request or transient scope. It is created ` +
          'once at application start-up, so it must use the default (singleton) scope.',
        error,
      );
    }
    // Not registered as a provider: fall through to instantiation.
  }
  try {
    return await moduleRef.create(type);
  } catch (error) {
    throw withCause(
      `Neiore could not create the ${label} ${type.name}: ${(error as Error)?.message ?? error}\n` +
        `Register ${type.name} in the "providers" of one of your modules so that Nest builds it ` +
        'from your application container with its dependencies.',
      error,
    );
  }
}

/** Nest reports a request/transient-scoped provider retrieved at start-up with this exception. */
function isScopeError(error: unknown): boolean {
  const e = error as { name?: string; constructor?: { name?: string }; message?: string };
  return (
    e?.name === 'InvalidClassScopeException' ||
    e?.constructor?.name === 'InvalidClassScopeException' ||
    (/scope/i.test(e?.message ?? '') && /request|transient/i.test(e?.message ?? ''))
  );
}

function withCause(message: string, cause: unknown): Error {
  return Object.assign(new Error(message), { cause });
}
