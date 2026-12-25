import { Fragment, type ReactNode } from "react";

/**
 * Fill `{name}` holes with React nodes. A translated sentence keeps its inline
 * code and links while each language keeps its own word order.
 */
export function rich(template: string, nodes: Record<string, ReactNode>): ReactNode {
  return template.split(/\{(\w+)\}/g).map((part, i) => (
    <Fragment key={i}>{i % 2 ? (nodes[part] ?? `{${part}}`) : part}</Fragment>
  ));
}
