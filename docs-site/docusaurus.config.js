// @ts-check
const { themes } = require('prism-react-renderer');

/** Change `url` and `baseUrl` to where you host the site. */
/** @type {import('@docusaurus/types').Config} */
module.exports = {
  title: 'Neiore',
  tagline: 'Database-agnostic authentication and authorization for NestJS, built on Passport and CASL',
  favicon: 'img/icon.png',
  url: process.env.DOCS_URL || 'http://localhost:3000',
  baseUrl: process.env.DOCS_BASE_URL || '/',
  onBrokenLinks: 'throw',
  onBrokenAnchors: 'throw',
  markdown: { mermaid: true, hooks: { onBrokenMarkdownLinks: 'throw' } },
  themes: [
    '@docusaurus/theme-mermaid',
    [
      '@easyops-cn/docusaurus-search-local',
      { hashed: true, docsRouteBasePath: 'docs', indexBlog: false },
    ],
  ],
  presets: [
    [
      'classic',
      /** @type {import('@docusaurus/preset-classic').Options} */
      ({
        docs: { sidebarPath: './sidebars.js', breadcrumbs: true },
        blog: false,
        theme: { customCss: './src/css/custom.css' },
      }),
    ],
  ],
  themeConfig: {
    colorMode: { respectPrefersColorScheme: true },
    docs: { sidebar: { hideable: true, autoCollapseCategories: false } },
    navbar: {
      title: 'Neiore',
      logo: { alt: 'Neiore logo', src: 'img/icon.png', srcDark: 'img/icon-dark.png' },
      items: [
        { to: '/docs/getting-started/quick-start', label: 'Quick start', position: 'left' },
        { to: '/docs/authentication/overview', label: 'Authentication', position: 'left' },
        { to: '/docs/authorization/overview', label: 'Authorization', position: 'left' },
        { to: '/docs/reference/configuration', label: 'Reference', position: 'left' },
        { href: 'https://github.com/neiore/core', label: 'GitHub', position: 'right' },
      ],
    },
    footer: {
      style: 'dark',
      links: [
        {
          title: 'Learn',
          items: [
            { label: 'Introduction', to: '/docs/intro' },
            { label: 'Quick start', to: '/docs/getting-started/quick-start' },
            { label: 'How it works', to: '/docs/concepts/how-it-works' },
          ],
        },
        {
          title: 'Operate',
          items: [
            { label: 'Security model', to: '/docs/advanced/security-model' },
            { label: 'Production checklist', to: '/docs/advanced/production-checklist' },
            { label: 'Troubleshooting', to: '/docs/help/troubleshooting' },
          ],
        },
        {
          title: 'Project',
          items: [
            { label: 'Source', href: 'https://github.com/neiore/core' },
            { label: 'Issues', href: 'https://github.com/neiore/core/issues' },
          ],
        },
      ],
      copyright: 'Neiore is released under the MIT license.',
    },
    prism: {
      theme: themes.github,
      darkTheme: themes.vsDark,
      additionalLanguages: ['bash', 'json'],
    },
  },
};
