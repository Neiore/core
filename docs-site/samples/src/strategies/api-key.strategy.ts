import { AuthenticatedUser, UserResolver } from '@neiore/core';
import { finalizeIdentity } from '@neiore/core/extension';

/** The methods Passport adds to a strategy while it authenticates. */
export interface Callbacks {
  success(user: unknown): void;
  fail(challenge?: unknown, status?: number): void;
  error(error: Error): void;
}

export class ApiKeyStrategy {
  name = 'api-key';

  constructor(
    private readonly keys: Map<string, string>, // key -> service id (store hashes in real systems)
    private readonly resolver?: UserResolver,
  ) {}

  authenticate(
    this: ApiKeyStrategy & Callbacks,
    req: { headers: Record<string, string | undefined> },
  ) {
    const id = this.keys.get(req.headers['x-api-key'] ?? '');
    if (!id) return this.fail('invalid api key', 401);

    // Runs the configured UserResolver and rejects anything that is not a user object.
    finalizeIdentity({ id, provider: 'api-key' } as AuthenticatedUser, this.resolver).then(
      (user) => this.success(user),
      (error: Error) => this.error(error),
    );
  }
}
