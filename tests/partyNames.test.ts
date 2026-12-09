import { describe, expect, it } from "vitest";
import { tidyName, displayName, isPersonNif } from "@/lib/partyNames";

describe("a private individual's NIF (never linked, never sent to the page)", () => {
  it("a Portuguese NIF for a person: 9 digits, a valid check digit and a 1, 2, 3 or 45 prefix", () => {
    expect(isPersonNif("123456789")).toBe(true);
    expect(isPersonNif("200000012")).toBe(true);
    expect(isPersonNif("300000006")).toBe(true);
    expect(isPersonNif("450000001")).toBe(true);
  });

  it("a foreign tax ID that only shares the prefix keeps its link", () => {
    // Same prefixes, but the Portuguese check digit doesn't match.
    expect(isPersonNif("123456788")).toBe(false);
    expect(isPersonNif("200000017")).toBe(false);
    expect(isPersonNif("1234567890")).toBe(false);
    expect(isPersonNif("DE123456789")).toBe(false);
  });

  it("a company or a public body is not a person", () => {
    expect(isPersonNif("512345678")).toBe(false);
    expect(isPersonNif("600000001")).toBe(false);
    expect(isPersonNif("")).toBe(false);
  });
});

describe("names as BASE publishes them, shown for reading", () => {
  it("a name in capitals: PT-PT title case, small words in lowercase, accents back on common words", () => {
    expect(displayName("MUNICIPIO DE VALE FORMOSO")).toBe("Município de Vale Formoso");
    expect(displayName("SERVICOS PARTILHADOS DO MINISTERIO DA SAUDE, E.P.E.")).toBe("Serviços Partilhados do Ministério da Saúde, E.P.E.");
    expect(displayName("CAMARA MUNICIPAL DE SERRA ALTA")).toBe("Câmara Municipal de Serra Alta");
  });

  it("legal suffixes and known acronyms stay as they are", () => {
    expect(displayName("CLARANET PORTUGAL, S.A.")).toBe("Claranet Portugal, S.A.");
    expect(displayName("CONSTRUCOES PEDRA LISA SA")).toBe("Construções Pedra Lisa SA");
    expect(displayName("INFORMATICA CAIS NOVO LDA")).toBe("Informática Cais Novo Lda");
    expect(displayName("HOSPITAL DE SERRA ALTA EPE")).toBe("Hospital de Serra Alta EPE");
    expect(displayName("IPO DE VALE FORMOSO")).toBe("IPO de Vale Formoso");
    expect(displayName("IBM PORTUGAL")).toBe("IBM Portugal");
    expect(displayName("EMEL - EMPRESA MUNICIPAL")).toBe("EMEL - Empresa Municipal");
    expect(displayName("INEM")).toBe("INEM");
    expect(displayName("TAP AIR PORTUGAL")).toBe("TAP Air Portugal");
    expect(displayName("ANA AEROPORTOS DE PORTUGAL")).toBe("ANA Aeroportos de Portugal");
    expect(displayName("ULS DE SERRA ALTA")).toBe("ULS de Serra Alta");
    expect(displayName("CLARANET II SOLUTIONS, S.A.")).toBe("Claranet II Solutions, S.A.");
  });

  it("a few names written out in full where the rules can't get there", () => {
    expect(displayName("AUTORIDADE TRIBUTARIA ADUANEIRA")).toBe("Autoridade Tributária e Aduaneira");
  });

  it("a name already in mixed case is left as it is", () => {
    expect(displayName("Sociedade Petrogal SA")).toBe("Sociedade Petrogal SA");
    expect(displayName("Novartis")).toBe("Novartis");
  });

  it("a person's name gets title case but no accents: Camara and Câmara are both surnames", () => {
    expect(displayName("RUI CAMARA SAUDE", { person: true })).toBe("Rui Camara Saude");
    // Nor acronyms: Ana, not ANA.
    expect(displayName("ANA TAP", { person: true })).toBe("Ana Tap");
  });

  it("every name, mixed case too, loses a NIF typed into it and gets tidy spacing around commas", () => {
    expect(displayName("Novabase Digital, S.A(501774360)")).toBe("Novabase Digital, S.A");
    expect(displayName("ESRI PT - Sistemas Informação Geográfica,SA")).toBe("ESRI PT - Sistemas Informação Geográfica, SA");
    expect(displayName("Empresa  Exemplo ,Lda ( 123456789 )")).toBe("Empresa Exemplo, Lda");
    // All caps: tidied, then made readable.
    expect(displayName("EMPRESA EXEMPLO,LDA (123456789)")).toBe("Empresa Exemplo, Lda");
    // Numbers that aren't a NIF stay.
    expect(displayName("Lote 2 (2024)")).toBe("Lote 2 (2024)");
    expect(tidyName("A(501774360)")).toBe("A");
  });

  it("hyphens and the first word", () => {
    expect(displayName("DE SOUSA - TECNICOS ASSOCIADOS")).toBe("De Sousa - Técnicos Associados");
    expect(displayName("AGUAS DO NORTE-SUL")).toBe("Águas do Norte-Sul");
  });
});
