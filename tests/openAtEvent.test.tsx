import { render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { OpenAtEvent } from "@/components/OpenAtEvent";

describe("OpenAtEvent", () => {
  afterEach(() => {
    document.body.innerHTML = "";
    window.history.replaceState(null, "", "/agenda");
  });
  const page = () => {
    const card = document.createElement("li");
    card.id = "evento-plenary";
    card.scrollIntoView = vi.fn();
    document.body.append(card);
    return card;
  };

  it("scrolls to the event on load", () => {
    const card = page();
    render(<OpenAtEvent id="plenary" />);
    expect(card.scrollIntoView).toHaveBeenCalledWith({ block: "start" });
  });

  it("leaves the page alone when the link points at another event", () => {
    window.history.replaceState(null, "", "/agenda#evento-other");
    const card = page();
    render(<OpenAtEvent id="plenary" />);
    expect(card.scrollIntoView).not.toHaveBeenCalled();
  });
});
