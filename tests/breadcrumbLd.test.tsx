import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BreadcrumbLd } from "@/components/BreadcrumbLd";

describe("the breadcrumb for search engines", () => {
  it("is one BreadcrumbList script, numbered from 1 with absolute links", () => {
    const { container } = render(
      <BreadcrumbLd
        items={[
          { name: "Contratos", path: "/contratos" },
          { name: "Obra na escola", path: "/contratos/7" },
        ]}
      />,
    );
    const scripts = container.querySelectorAll('script[type="application/ld+json"]');
    expect(scripts).toHaveLength(1);
    const ld = JSON.parse(scripts[0]!.textContent!);
    expect(ld["@type"]).toBe("BreadcrumbList");
    expect(ld.itemListElement.map((item: { position: number; name: string }) => [item.position, item.name])).toEqual([
      [1, "Contratos"],
      [2, "Obra na escola"],
    ]);
    expect(ld.itemListElement[1].item).toMatch(/^https?:\/\/.+\/contratos\/7$/);
  });

  it("can't be closed early by a name from the data", () => {
    const { container } = render(<BreadcrumbLd items={[{ name: "</script><script>alert(1)</script>", path: "/x" }]} />);
    expect(container.querySelector("script")!.innerHTML).not.toContain("<");
  });
});
