/**
 * Narrow a strategy options object to the option type of a Passport library.
 *
 * This is the single place where the library typings are bypassed: published `@types` of Passport
 * strategy packages do not always model what the runtime accepts, so a custom strategy can use
 * this helper instead of an `any` cast.
 */
export function asStrategyOptions<TOptions>(options: object): TOptions {
  return options as unknown as TOptions;
}
