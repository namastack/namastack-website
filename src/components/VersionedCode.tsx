import React from 'react';
import CodeBlock from '@theme/CodeBlock';
import {useDocsVersion} from '@docusaurus/plugin-content-docs/client';

export function VersionLabel() {
  return useDocsVersion().label;
}

type Props = {
  language: string;
  template: string;
};

export default function VersionedCode({language, template}: Props) {
  const version = useDocsVersion();
  const code = template
    .replaceAll('{{version}}', version.version)
    .replaceAll('{{versionLabel}}', version.label);
  return <CodeBlock language={language}>{code}</CodeBlock>;
}
