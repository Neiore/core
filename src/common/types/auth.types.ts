/**
 * Core authentication and authorization types
 */

/** Minimal request shape used by the library (compatible with Express and Fastify). */
export interface AuthRequest {
  user?: unknown;
  params?: Record<string, unknown>;
  body?: unknown;
  query?: Record<string, unknown>;
  headers?: Record<string, unknown>;
  // `any` is deliberate: TypeScript only lets framework request types (Express `Request`, ...)
  // satisfy an index signature when its value type is `any`. With `unknown`, passing `req` to
  // the library no longer compiles.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
}

/** Any class (concrete or abstract), without using `any` or the banned `Function` type. */
export type ClassType = abstract new (...args: never[]) => object;

/**
 * JWT payload interface
 */
/**
 * Optional storage contract (implemented by your application) for refresh-token rotation and revocation. Implement `consume`
 * atomically (a single compare-and-set / delete-and-return operation in your storage) so a token
 * can be used for refresh only once across all application instances.
 */
export interface RefreshTokenStore {
  /** Persist a newly issued token. `familyId` groups all tokens rotated from one login. */
  store(
    tokenId: string,
    subject: string,
    expiresAtSeconds: number,
    familyId?: string,
  ): void | Promise<void>;
  /** Atomically mark the token as used. Return `false` if it was already used, revoked or unknown. */
  consume(tokenId: string, subject: string): boolean | Promise<boolean>;
  revoke(tokenId: string, subject: string): void | Promise<void>;
  /**
   * Optional but recommended: revoke every token of a family. Called when a token that was already
   * used is presented again (refresh-token reuse), which indicates theft.
   */
  revokeFamily?(familyId: string, subject: string): void | Promise<void>;
}

export interface JwtPayload {
  sub: string;
  iat?: number;
  exp?: number;
  iss?: string;
  aud?: string | string[];
  [key: string]: unknown;
}

/**
 * Base authenticated user interface.
 * Applications can extend this interface to add custom fields.
 */
export interface AuthenticatedUser {
  id: string;
  roles?: string[];
  permissions?: string[];
  [key: string]: unknown;
}

/**
 * Authentication strategy enum
 */
export enum NeioreAuthStrategy {
  JWT = 'jwt',
  CUSTOM = 'custom',
}

/**
 * Authorization mode enum
 */
export enum AuthorizationMode {
  /** Roles, permissions, CASL abilities and policies are all available. */
  CASL = 'casl',
  /** CASL is not used; only roles, permissions and policies are evaluated. */
  CUSTOM = 'custom',
}

/**
 * What the authorization guard does with a route that carries no authorization metadata.
 * - `deny` (default): fail closed; the route must declare rules or use @AllowAuthenticated().
 * - `allow-authenticated`: any authenticated user may pass.
 */
export type DefaultBehavior = 'deny' | 'allow-authenticated';

/**
 * Authentication context
 */
export interface AuthenticationContext {
  user: AuthenticatedUser;
  strategy: string;
  token?: string;
  profile?: unknown;
}

/**
 * Authorization context passed to policies and ability factories.
 */
export interface AuthorizationContext<TUser = AuthenticatedUser, TResource = unknown> {
  user: TUser;
  request: AuthRequest;
  resource?: TResource;
  action?: string;
  subject?: unknown;
  ability?: unknown;
}

/**
 * Condition on a resource. Values may reference the user with `$user.<path>`.
 */
export interface AuthorizationCondition {
  [key: string]: string | number | boolean | null | undefined;
}

/**
 * A single authorization rule. All criteria set on the rule must pass (AND).
 * A rule with no criteria never passes (fail closed).
 */
export interface AuthorizationRule {
  action?: string;
  subject?: string | ClassType;
  role?: string;
  permission?: string;
  condition?: AuthorizationCondition;
}

/**
 * Options of the @Authorize() decorator: a single rule, or `anyOf` / `allOf` groups.
 */
export interface AuthorizationOptions extends AuthorizationRule {
  anyOf?: AuthorizationRule[];
  allOf?: AuthorizationRule[];
}
