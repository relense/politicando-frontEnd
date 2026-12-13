import { describe, expect, it } from "vitest";
import { adminErrorMessage } from "@/lib/api/admin";
import { ApiError } from "@/lib/api/client";

describe("adminErrorMessage", () => {
  it("says a post's text is past the API's limit (413 payload_too_large)", () => {
    expect(adminErrorMessage(new ApiError("Payload too large", 413, "payload_too_large"))).toBe(
      "É demasiado grande para enviar (um artigo pode ter até 100 000 caracteres). Encurta-o e tenta outra vez.",
    );
  });

  it("says an email is locked for 15 minutes after too many wrong passwords (429 too_many_attempts)", () => {
    expect(adminErrorMessage(new ApiError("Too many attempts", 429, "too_many_attempts"))).toBe(
      "Demasiadas tentativas erradas. Esta conta fica bloqueada 15 minutos.",
    );
  });
});
