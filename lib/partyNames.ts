/*
 * The names of bodies and companies as BASE publishes them are often all in capitals and without accents
 * ("AUTORIDADE TRIBUTARIA ADUANEIRA"). For reading, such a name is shown in PT-PT title case, with the accents back on
 * common words and a few names written out in full. A name already in mixed case is left as published. The raw name is
 * never changed in the data: the entity page shows it in small print when it differs.
 */

/**
 * A private individual's Portuguese NIF: 9 digits, a valid check digit (weights 9 to 2, mod 11) and a prefix for a
 * person (1, 2 or 3, or 45 for a non-resident). A foreign tax ID that only shares the prefix fails the check digit
 * about 10 times in 11; the rest lose their link, which errs on the side of privacy.
 */
export function isPersonNif(nif: string): boolean {
  if (!/^\d{9}$/.test(nif) || !/^(1|2|3|45)/.test(nif)) return false;
  const sum = [...nif.slice(0, 8)].reduce((total, digit, index) => total + Number(digit) * (9 - index), 0);
  const rest = sum % 11;
  return (rest < 2 ? 0 : 11 - rest) === Number(nif[8]);
}

/** Small words kept in lowercase, except as the first word. */
const SMALL = new Set(["de", "da", "do", "dos", "das", "e", "em", "a", "o", "à", "ao", "aos", "para", "com"]);

/** Acronyms and legal suffixes kept as published. An explicit list: a rule on length would turn IPO into "Ipo". */
const UPPER = new Set([
  "SA",
  "EPE",
  "IP",
  "EM",
  "EIM",
  "CRL",
  "ACE",
  "SGPS",
  "IPSS",
  "CIPRL",
  "II",
  "III",
  "IV",
  "CP",
  "ULS",
  "IPO",
  "IBM",
  "EMEL",
  "INEM",
  "TAP",
  "ANA",
  "CTT",
  "EDP",
  "REN",
  "IST",
  "ISCTE",
  "SMAS",
  "ACES",
  "RTP",
  "CGD",
  "BCP",
  "AT",
  "IAPMEI",
  "IEFP",
  "IHRU",
  "LNEC",
  "INE",
  "SPMS",
  "ESPAP",
  "ARS",
  "EPAL",
  "ADSE",
  "GNR",
  "PSP",
  "IMT",
  "ICNF",
  "APA",
  "AICEP",
  "FCT",
  "NOS",
  "MEO",
  "PT",
  "SAP",
  "HP",
  "EU",
  "UE",
  "TI",
  "IT",
]);

/** Common words in bodies' names that carry an accent BASE leaves out. Only words that really have one. */
const ACCENTED: Record<string, string> = {
  municipio: "município",
  municipios: "municípios",
  ministerio: "ministério",
  saude: "saúde",
  tributaria: "tributária",
  servicos: "serviços",
  servico: "serviço",
  publica: "pública",
  publicas: "públicas",
  publico: "público",
  publicos: "públicos",
  educacao: "educação",
  administracao: "administração",
  tecnico: "técnico",
  tecnicos: "técnicos",
  tecnica: "técnica",
  gestao: "gestão",
  regiao: "região",
  autonoma: "autónoma",
  informacao: "informação",
  formacao: "formação",
  associacao: "associação",
  fundacao: "fundação",
  uniao: "união",
  economica: "económica",
  economico: "económico",
  ciencia: "ciência",
  ciencias: "ciências",
  seguranca: "segurança",
  justica: "justiça",
  policia: "polícia",
  protecao: "proteção",
  inovacao: "inovação",
  investigacao: "investigação",
  habitacao: "habitação",
  agua: "água",
  aguas: "águas",
  misericordia: "misericórdia",
  laboratorio: "laboratório",
  comunicacoes: "comunicações",
  maritimo: "marítimo",
  maritima: "marítima",
  patrimonio: "património",
  veterinaria: "veterinária",
  alimentacao: "alimentação",
  basica: "básica",
  basico: "básico",
  secundaria: "secundária",
  politecnico: "politécnico",
  medico: "médico",
  medica: "médica",
  clinico: "clínico",
  clinica: "clínica",
  farmaceutica: "farmacêutica",
  informatica: "informática",
  construcoes: "construções",
  construcao: "construção",
  eletronica: "eletrónica",
  energetica: "energética",
  logistica: "logística",
  refeicoes: "refeições",
  solucoes: "soluções",
  agencia: "agência",
  instituicao: "instituição",
  coordenacao: "coordenação",
  direcao: "direção",
  reabilitacao: "reabilitação",
  conservacao: "conservação",
  manutencao: "manutenção",
  distribuicao: "distribuição",
  producao: "produção",
  promocao: "promoção",
  operacoes: "operações",
  transicao: "transição",
  camaras: "câmaras",
};

/** Whole names the rules can't get right (a word BASE dropped, say), by the name in capitals. */
const WRITTEN_OUT: Record<string, string> = {
  "AUTORIDADE TRIBUTARIA ADUANEIRA": "Autoridade Tributária e Aduaneira",
  "AUTORIDADE TRIBUTARIA E ADUANEIRA": "Autoridade Tributária e Aduaneira",
};

const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

function word(raw: string, first: boolean, person: boolean, next: string | undefined): string {
  // Dotted abbreviations (S.A., E.P.E.) and the listed acronyms stay as published; not in a person's name (Ana, not ANA).
  if (/^([A-Z]\.)+[A-Z]?\.?$/.test(raw) || (!person && UPPER.has(raw))) return raw;
  if (raw === "LDA" || raw === "LDA.") return raw === "LDA" ? "Lda" : "Lda.";
  const lower = raw.toLowerCase();
  if (!first && SMALL.has(lower)) return lower;
  // "Câmara" only before "Municipal": as a surname it may be either.
  const accented = person ? lower : lower === "camara" && next === "MUNICIPAL" ? "câmara" : (ACCENTED[lower] ?? lower);
  return capital(accented);
}

/** How a name from BASE is shown. `person`: a private individual, whose name gets no accents (surnames vary). */
/**
 * Light cleanup for every name, whatever its case: a 9-digit number in brackets is dropped ("S.A(501774360)": a NIF
 * typed into the name, perhaps one of a person, never shown), a comma gets one space after it, spaces collapse.
 */
export function tidyName(raw: string): string {
  return raw
    .replace(/\s*\(\s*\d{9}\s*\)/g, "")
    .replace(/\s+,/g, ",")
    .replace(/,(?=\p{L})/gu, ", ")
    .replace(/\s+/g, " ")
    .trim();
}

export function displayName(raw: string, { person = false }: { person?: boolean } = {}): string {
  const name = tidyName(raw);
  if (!name || /\p{Ll}/u.test(name)) return name;
  const written = WRITTEN_OUT[name];
  if (written) return written;
  const words = name.split(" ");
  return words
    .map((token, index) => {
      // Keep punctuation around a word ("(IPO)", "SAUDE,") and title-case each part of a hyphenated one.
      const match = /^([^\p{L}\d]*)(.*?)([^\p{L}\d.]*)$/u.exec(token)!;
      const [, before, core, after] = match;
      const next = words[index + 1]?.replace(/[^\p{L}]/gu, "");
      const shown = (core ?? "")
        .split("-")
        .map((part, partIndex) => (part ? word(part, index === 0 && partIndex === 0 ? true : partIndex > 0, person, next) : part))
        .join("-");
      return `${before}${shown}${after}`;
    })
    .join(" ");
}
