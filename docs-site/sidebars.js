// @ts-check
const category = (label, items, collapsed = false) => ({
  type: 'category',
  label,
  collapsed,
  items,
  link: { type: 'generated-index', title: label },
});

/** @type {import('@docusaurus/plugin-content-docs').SidebarsConfig} */
module.exports = {
  docs: [
    'intro',
    category('Getting started', [
      'getting-started/installation',
      'getting-started/quick-start',
      'getting-started/project-setup',
    ]),
    category('Core concepts', ['concepts/how-it-works', 'concepts/configuration-lifecycle', 'concepts/what-neiore-does-not-provide']),
    category('Authentication', [
      'authentication/overview',
      'authentication/jwt',
      'authentication/asymmetric-keys-and-jwks',
      'authentication/refresh-tokens',
      'authentication/user-resolver',
      'authentication/custom-strategies',
    ]),
    category('Authorization', [
      'authorization/overview',
      'authorization/roles-and-permissions',
      'authorization/casl-abilities',
      'authorization/declarative-rules',
      'authorization/resources',
      'authorization/policies',
      'authorization/programmatic-checks',
    ]),
    category('Advanced', [
      'advanced/async-configuration',
      'advanced/dependency-injection',
      'advanced/extension-api',
      'advanced/modules-and-isolation',
      'advanced/error-handling',
      'advanced/typescript',
      'advanced/testing',
      'advanced/security-model',
      'advanced/production-checklist',
    ]),
    category('Reference', [
      'reference/configuration',
      'reference/decorators',
      'reference/services-and-guards',
      'reference/types',
      'reference/http-responses',
    ]),
    category('Help', [
      'help/troubleshooting',
      'help/faq',
      'help/compatibility',
      'help/migration',
      'help/changelog',
    ]),
  ],
};
