import { SetMetadata, Type } from '@nestjs/common';
import { ResourceLoader, ResourceResolver } from '../../authorization.types';

export const RESOURCE_KEY = 'resource';

interface ResourceCommon {
  /**
   * A resource is REQUIRED by default: when the loader or resolver finds nothing (or the request
   * does not carry the identifier) the request fails with 404 and the handler never runs.
   *
   * Set `optional: true` for routes that may legitimately run without the resource. The missing
   * resource is then `null` for the rules: a rule that needs the entity (a `condition`, a policy
   * reading `context.resource`) denies, while a rule that does not need it (a role) still applies.
   */
  optional?: boolean;
}

export type ResourceOptions =
  | (ResourceCommon & {
      source: 'params' | 'body' | 'query';
      /** Property to read from the source; the whole source when omitted. */
      property?: string;
      /** Loads the entity from the extracted value. The user is available for scoping the query. */
      loader?: Type<ResourceLoader> | ResourceLoader;
      /**
       * Without a loader the "resource" is just what the client sent, which an attacker controls.
       * Authorization then fails closed unless this is `true`, which you should only set when the
       * rule validates the input itself and never treats it as proof of ownership.
       */
      allowUntrustedInput?: boolean;
    })
  | (ResourceCommon & { resolver: Type<ResourceResolver> | ResourceResolver });

/**
 * @Resource() - describes how to obtain the resource that rules, conditions, abilities and
 * policies are evaluated against.
 *
 * @Resource({ source: 'params', property: 'id', loader: ArticleLoader })
 * @Resource({ resolver: MyResolver })
 * @Resource({ resolver: MyResolver, optional: true })
 */
export const Resource = (options: ResourceOptions) => SetMetadata(RESOURCE_KEY, options);
