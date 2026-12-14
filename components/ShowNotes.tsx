import type { ReactNode } from "react";
import type { ShowNode } from "@/lib/showNotes";

const CLASSES: Partial<Record<string, string>> = {
  p: "my-3",
  ul: "my-3 list-disc pl-6",
  ol: "my-3 list-decimal pl-6",
  li: "my-1",
};

/** An episode's show notes, from the cleaned tree (lib/showNotes.ts): React elements only, never an HTML string. */
export function ShowNotes({ nodes }: { nodes: ShowNode[] }) {
  return <>{nodes.map(render)}</>;
}

function render(node: ShowNode, index: number): ReactNode {
  if (node.type === "text") return node.text;
  const children = node.children.map(render);
  switch (node.tag) {
    case "br":
      return <br key={index} />;
    case "a":
      return (
        <a key={index} href={node.href!} target="_blank" rel="noopener noreferrer" className="text-link underline underline-offset-2">
          {children}
          <span className="sr-only"> (abre num novo separador)</span>
        </a>
      );
    case "strong":
      return <strong key={index}>{children}</strong>;
    case "em":
      return <em key={index}>{children}</em>;
    default: {
      const Tag = node.tag;
      return (
        <Tag key={index} className={CLASSES[node.tag]}>
          {children}
        </Tag>
      );
    }
  }
}
