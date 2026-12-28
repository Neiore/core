# Neiore documentation

A [Docusaurus](https://docusaurus.io/) 3 site for `@neiore/core` 2.0.0.

## Run it

```bash
npm install
npm start          # development server on http://localhost:3000
npm run build      # static site in build/
npm run serve      # preview the build (search works here, not in `npm start`)
```

Set `DOCS_URL` and `DOCS_BASE_URL` before building for your host, for example
`DOCS_URL=https://docs.example.com DOCS_BASE_URL=/ npm run build`. Nothing here deploys anything.

## Code samples

The larger code blocks are real files under `samples/src`, shown with `<Sample file="..." />`.
They are type-checked and tested against the library:

```bash
cd samples
npm install
npm install --no-save /path/to/neiore-core-2.0.0.tgz   # while the package is unpublished
npm run verify
```

Shorter inline snippets are illustrative and are not compiled. When the library changes, update the sample first.

## Layout

- `docs/` pages, ordered by `sidebars.js`
- `src/pages/index.js` home page
- `src/theme/MDXComponents.js` the `Sample` component
