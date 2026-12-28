import React from 'react';
import MDXComponents from '@theme-original/MDXComponents';
import CodeBlock from '@theme/CodeBlock';
import Tabs from '@theme/Tabs';
import TabItem from '@theme/TabItem';

// Every file under samples/src is compiled and tested; pages show those exact files.
const samples = require.context('!!raw-loader!@site/samples/src', true, /\.ts$/);

function Sample({ file }) {
  const source = samples(`./${file}`).default;
  return (
    <CodeBlock language="ts" title={`src/${file}`} showLineNumbers>
      {source.trimEnd()}
    </CodeBlock>
  );
}

export default { ...MDXComponents, Sample, Tabs, TabItem };
