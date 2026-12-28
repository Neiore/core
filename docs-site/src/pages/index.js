import React from 'react';
import Link from '@docusaurus/Link';
import Layout from '@theme/Layout';
import CodeBlock from '@theme/CodeBlock';
import Heading from '@theme/Heading';
import useBaseUrl from '@docusaurus/useBaseUrl';
import styles from './index.module.css';

const features = [
  ['JWT verification', 'HS, RS, ES and PS algorithms, pinned to what you configure. Keys from a secret, a PEM or a JWKS endpoint.', '/docs/authentication/jwt'],
  ['Refresh rotation', 'Single-use rotation and reuse detection over a store you implement on your own storage.', '/docs/authentication/refresh-tokens'],
  ['Your own users', 'A UserResolver turns a verified identity into your application user. Neiore never touches your database.', '/docs/authentication/user-resolver'],
  ['Any Passport strategy', 'API keys or any credential you can verify, built by your Nest container.', '/docs/authentication/custom-strategies'],
  ['Fail-closed authorization', 'Roles, permissions, CASL abilities, declarative rules and policies. No rule means no access.', '/docs/authorization/overview'],
  ['Resource-aware', 'Loaders and resolvers bring the entity to the rule, so ownership checks use real data.', '/docs/authorization/resources'],
];

const sample = `@Resource({ source: 'params', property: 'id', loader: ArticleLoader })
@Authorize({ anyOf: [{ role: 'admin' }, { condition: { authorId: '$user.id' } }] })
@Delete(':id')
remove(@Param('id') id: string) {
  return { removed: id };
}`;

export default function Home() {
  return (
    <Layout title="Documentation" description="Database-agnostic authentication and authorization for NestJS, built on Passport and CASL">
      <header className={styles.hero}>
        <img src={useBaseUrl('img/logo-full.png')} alt="Neiore" className={`${styles.logo} ${styles.logoLight}`} />
        <img src={useBaseUrl('img/logo-dark.png')} alt="" aria-hidden="true" className={`${styles.logo} ${styles.logoDark}`} />
        <p className={styles.tagline}>
          Database-agnostic authentication and authorization for NestJS,
          built on Passport and CASL.
        </p>
        <div className={styles.actions}>
          <Link className="button button--primary button--lg" to="/docs/getting-started/quick-start">
            Get started
          </Link>
          <Link className="button button--secondary button--lg" to="/docs/intro">
            What is Neiore?
          </Link>
        </div>
        <div className={styles.install}>
          <CodeBlock language="bash">npm install @neiore/core</CodeBlock>
        </div>
      </header>
      <main className="container">
        <section className={styles.grid}>
          {features.map(([title, text, to]) => (
            <Link key={title} to={to} className={styles.card}>
              <Heading as="h3">{title}</Heading>
              <p>{text}</p>
            </Link>
          ))}
        </section>
        <section className={styles.sample}>
          <Heading as="h2">Say what a route requires</Heading>
          <p>An article can be deleted by an admin or by its author. Everyone else gets 403.</p>
          <CodeBlock language="ts">{sample}</CodeBlock>
        </section>
      </main>
    </Layout>
  );
}
