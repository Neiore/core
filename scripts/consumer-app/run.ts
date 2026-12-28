import { createRequire } from 'node:module';
import { runScenario } from './app';

const require_ = createRequire(__filename);

async function main() {
  const results: string[] = [];

  // Public API: every documented import exists, internals are not exposed, deep imports are refused.
  const main_ = require_('@neiore/core');
  // The public runtime API is exactly this list: a new or removed export must be a deliberate change.
  const expectedExports = [
    'AllowAuthenticated',
    'AuthenticationFailedException',
    'AuthenticationRequiredException',
    'AuthorizationDeniedException',
    'AuthorizationGuard',
    'AuthorizationMode',
    'AuthorizationService',
    'Authorize',
    'CheckAbility',
    'CurrentUser',
    'InsufficientPermissionsException',
    'InvalidTokenException',
    'NEIORE_MODULE_CONFIG',
    'NeioreAuthGuard',
    'NeioreAuthService',
    'NeioreAuthStrategy',
    'NeioreModule',
    'NeiorePassportStrategy',
    'Permissions',
    'Policy',
    'Public',
    'Resource',
    'Roles',
    'UseStrategy',
    'generateSecret',
    'validateConfig',
  ];
  const actualExports = Object.keys(main_).sort();
  if (JSON.stringify(actualExports) !== JSON.stringify([...expectedExports].sort()))
    throw new Error(`public runtime exports differ: ${actualExports.join(', ')}`);
  for (const internal of [
    'StrategyRegistrar',
    'JwtStrategy',
    'GlobalAuthGuard',
    'GlobalAuthorizationGuard',
    'AuthenticationModule',
  ]) {
    if (typeof main_[internal] !== 'undefined')
      throw new Error(`internal leaked into the public API: ${internal}`);
  }
  const ext = require_('@neiore/core/extension');
  const extNames = Object.keys(ext).sort().join(',');
  if (
    extNames !==
    ['NeiorePassportStrategy', 'asStrategyOptions', 'claimList', 'finalizeIdentity'].join(',')
  )
    throw new Error(`extension exports differ: ${extNames}`);
  for (const name of [
    'NeiorePassportStrategy',
    'finalizeIdentity',
    'asStrategyOptions',
    'claimList',
  ]) {
    if (typeof ext[name] !== 'function') throw new Error(`missing /extension export: ${name}`);
  }
  let deepImportRefused = false;
  try {
    require_('@neiore/core/dist/config/configuration');
  } catch (e) {
    deepImportRefused = (e as { code?: string }).code === 'ERR_PACKAGE_PATH_NOT_EXPORTED';
  }
  if (!deepImportRefused)
    throw new Error('deep imports into dist/ must be refused by the exports map');
  const pkg = require_('@neiore/core/package.json');
  results.push(`public API verified (@neiore/core ${pkg.version})`);

  results.push(...(await runScenario('forRoot')));
  results.push(...(await runScenario('forRootAsync')));
  console.log(
    JSON.stringify({ ok: true, node: process.version, checks: results.length, results }, null, 2),
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
