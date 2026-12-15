import type { GovernmentMemberKind } from "./types";

/**
 * What the posts in a Government are, in plain words, for readers who know nothing about politics. The same for every
 * Government, so it lives here (from the owner's design, "Governo explicado"); what each ministry and person does in
 * this one comes from the API. Source: the Constitution of the Portuguese Republic.
 */

/** «Como nasce um governo · em 4 passos». */
export const HOW_A_GOVERNMENT_IS_BORN = [
  {
    title: "Votamos",
    text: "Nas eleições legislativas escolhemos os 230 deputados. Não votamos diretamente no Primeiro-Ministro.",
  },
  {
    title: "O Presidente escolhe",
    text: "O Presidente da República ouve os partidos e, tendo em conta os resultados, nomeia o Primeiro-Ministro.",
  },
  {
    title: "Forma-se a equipa",
    text: "O Primeiro-Ministro propõe os ministros e secretários de Estado. O Presidente nomeia-os.",
  },
  {
    title: "O Parlamento deixa passar",
    text: "O Governo apresenta o seu Programa. Se a maioria dos deputados não o rejeitar, começa a governar.",
  },
];

/** The address of a post explained; only the Prime Minister's is written so far. */
export const ROLE_PATHS: Partial<Record<GovernmentMemberKind, string>> = {
  prime_minister: "/governo/cargos/primeiro-ministro",
};

/** «Quem é quem · três degraus». */
export const TIERS: { kind: GovernmentMemberKind; title: string; unit: [string, string]; text: string; likeA: string }[] = [
  {
    kind: "prime_minister",
    title: "Primeiro-Ministro",
    unit: ["pessoa", "pessoas"],
    text: "Chefia a equipa. Define as prioridades, coordena os ministros e responde pelo Governo perante o Parlamento e o Presidente.",
    likeA: "O treinador: não joga em todas as posições, mas escolhe quem joga e a estratégia.",
  },
  {
    kind: "minister",
    title: "Ministros",
    unit: ["ministro", "ministros"],
    text: "Cada um manda numa área: finanças, saúde, defesa… Juntos formam o Conselho de Ministros, que aprova decretos e a proposta de Orçamento do Estado.",
    likeA: "Os diretores de cada departamento de uma grande organização.",
  },
  {
    kind: "secretary_of_state",
    title: "Secretários de Estado",
    unit: ["secretário", "secretários"],
    text: "Ajudam um ministro com uma parte concreta da área. Por exemplo, dentro da Cultura, Juventude e Desporto há um secretário de Estado só para o Desporto.",
    likeA: "Os chefes de equipa dentro de cada departamento.",
  },
];

/** «Perguntas rápidas» on a member's page: the same for every post of a kind. */
export function quickQuestions(kind: GovernmentMemberKind, gender: "M" | "F" | null): { question: string; answer: string }[] {
  const f = gender === "F";
  if (kind === "prime_minister")
    return [
      {
        question: `${f ? "Foi eleita" : "Foi eleito"} para este cargo?`,
        answer:
          "Não diretamente. Votamos em deputados. Depois, o Presidente da República ouve os partidos e nomeia o Primeiro-Ministro tendo em conta os resultados.",
      },
      {
        question: `Quem ${f ? "a" : "o"} pode afastar?`,
        answer: "O Parlamento, se aprovar uma moção de censura por maioria absoluta: o Governo é demitido.",
      },
    ];
  return [
    {
      question: `${f ? "Foi eleita" : "Foi eleito"} para este cargo?`,
      answer: `Não. Os ${kind === "minister" ? "ministros" : "secretários de Estado"} não são eleitos: são nomeados pelo Presidente da República, por proposta do Primeiro-Ministro.`,
    },
    {
      question: `Quem ${f ? "a" : "o"} pode afastar?`,
      answer: `O Primeiro-Ministro pode propor ao Presidente que ${f ? "a" : "o"} exonere. E se o Governo cair, sai com ele.`,
    },
    ...(kind === "minister"
      ? [{ question: "O que é um secretário de Estado?", answer: "Um membro do Governo que ajuda o ministro numa parte da área." }]
      : []),
  ];
}

/** «O que faz o Primeiro-Ministro?», the post explained (the owner's design, word for word). */
export const PRIME_MINISTER = {
  lead: "Chefia o Governo. Escolhe a equipa de ministros, decide as prioridades do país e responde por tudo isso perante o Parlamento.",
  steps: [
    {
      title: "Escolhe a equipa",
      text: "Propõe ao Presidente da República quem são os ministros e secretários de Estado, e pode propor que saiam.",
    },
    {
      title: "Dirige o Governo",
      text: "Coordena os ministros e preside ao Conselho de Ministros, onde se aprovam decretos e a proposta de Orçamento.",
    },
    {
      title: "Presta contas",
      text: "Vai ao Parlamento responder a perguntas dos deputados e informa o Presidente sobre o que o Governo faz.",
    },
  ],
  myth: "“Votei no Primeiro-Ministro.”",
  truth:
    "Votamos em deputados. Depois, o Presidente da República ouve os partidos e nomeia o Primeiro-Ministro tendo em conta os resultados. Normalmente é o líder do partido mais votado, mas não tem de ser.",
  can: [
    "Propor a nomeação ou a saída de qualquer membro do Governo.",
    "Levar ao Conselho de Ministros decretos e propostas de lei.",
    "Pedir ao Parlamento um voto de confiança.",
    "Apresentar a sua demissão ao Presidente.",
  ],
  cannot: [
    "Promulgar leis. Isso é com o Presidente da República, que também pode vetar.",
    "Dissolver o Parlamento ou marcar eleições. Só o Presidente pode.",
    "Aprovar sozinho o Orçamento do Estado. O Governo propõe, o Parlamento vota.",
    "Continuar no cargo se o Parlamento aprovar uma moção de censura por maioria absoluta.",
  ],
  compare: {
    posts: ["Primeiro-Ministro", "Presidente da República", "Presidente da Assembleia"],
    rows: [
      {
        label: "Como chega lá",
        cells: ["Nomeado pelo Presidente, depois das eleições legislativas", "Eleito diretamente por nós", "Eleito pelos deputados"],
      },
      {
        label: "O que faz",
        cells: [
          "Governa: decide e põe em prática",
          "Vigia as regras: promulga ou veta leis, pode dissolver o Parlamento",
          "Dirige os trabalhos e debates do Parlamento",
        ],
      },
      {
        label: "Quanto tempo",
        cells: [
          "Enquanto tiver apoio do Parlamento, até ao fim da legislatura (4 anos)",
          "5 anos, no máximo dois mandatos seguidos",
          "A legislatura (4 anos)",
        ],
      },
    ],
  },
  source: "Constituição da República Portuguesa, artigos 133.º, 187.º, 195.º e 201.º",
};

/** «Porquê "de Estado"?» for a title the note explains; the API only writes notes for «de Estado» so far. */
export function titleNoteHeading(title: string): string {
  return /\bde Estado\b/.test(title) && /^Ministr[oa]/.test(title) ? "Porquê «de Estado»?" : "Sobre o título";
}

/** The label for text an AI model wrote from a source (the API's `aiGenerated`). */
export const AI_FROM_LAW = "Texto gerado por IA a partir da lei orgânica do Governo.";
/**
 * The note under lists of what members do. Ministers' lines come from the organic law; secretaries of state's from
 * their delegation order (despacho), so the note names those too when a secretary's line shows.
 */
export function aiSummariesNote(withSecretaries: boolean): string {
  return `texto gerado por IA a partir da lei orgânica do Governo${withSecretaries ? " e dos despachos de delegação de competências" : ""}.`;
}
export const AI_FROM_NEWS = "Resumos gerados por IA a partir de portugal.gov.pt.";
/** The fixed explanations on this site (how a government is born, the posts, the Prime Minister's page). */
export const AI_FROM_CONSTITUTION = "Texto gerado por IA a partir da Constituição da República Portuguesa.";
