import { Injectable, Type } from '@nestjs/common';
import { NeiorePassportStrategy } from '@neiore/core/extension';
import type { Callbacks } from './api-key.strategy';

/** Your own service, injected into the strategy. */
@Injectable()
export class AccountsService {
  async findByKey(key: string) {
    return key === 'account-demo-key' ? { id: 'acct-1', roles: ['reader'] } : undefined;
  }
}

class Base {
  name = 'account-key';
  authenticate(this: Base & Callbacks) {
    this.fail('not implemented', 401);
  }
}

@Injectable()
export class AccountKeyStrategy extends NeiorePassportStrategy(
  Base as unknown as Type<object>,
  'account-key',
) {
  constructor(private readonly accounts: AccountsService) {
    super();
  }

  authenticate(
    this: AccountKeyStrategy & Callbacks,
    req: { headers: Record<string, string | undefined> },
  ) {
    this.accounts.findByKey(req.headers['x-account-key'] ?? '').then(
      (account) =>
        account
          ? this.success({ ...account, provider: 'account-key' })
          : this.fail('unknown key', 401),
      (error: Error) => this.error(error),
    );
  }
}
