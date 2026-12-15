import { CONSORCIO, VALOR_CONTRATADO } from "./contractTerms";

/*
 * The words of politics in plain Portuguese, one line each, for anyone to learn as they read: the reader rests the
 * pointer on a dotted word (or taps it) and sees what it means. Written from the Constitution and the Assembleia's
 * rules, in simple words, never with an opinion. One place, so a word means the same on every page.
 */
export const GLOSSARY = {
  // The path of a law
  generalidade: "A primeira votação de uma proposta: o Parlamento decide se aceita a ideia geral.",
  especialidade: "A fase em que a proposta é discutida e votada artigo a artigo, quase sempre numa comissão, e pode ser alterada.",
  "votação final global": "A última votação no Parlamento, sobre o texto completo, já com as alterações.",
  plenário: "A reunião de todos os deputados, onde se fazem as votações principais.",
  comissão: "Um grupo de deputados de vários partidos que estuda um tema e trabalha as propostas antes de irem a votos.",
  abstenção: "Votar sem ser a favor nem contra.",
  // The President
  promulgada: "O Presidente da República assinou a lei. Depois é publicada no Diário da República e passa a valer.",
  veto: "O Presidente da República recusou assinar a lei e devolveu-a ao Parlamento, que a pode mudar ou voltar a aprovar.",
  "veto político":
    "O Presidente discorda da lei e devolve-a ao Parlamento. Se os deputados a voltarem a aprovar (em regra, por maioria absoluta), tem de a assinar.",
  "veto por inconstitucionalidade":
    "O Tribunal Constitucional decidiu que a lei vai contra a Constituição, e o Presidente é obrigado a devolvê-la ao Parlamento.",
  "à espera": "Leis aprovadas pelo Parlamento que o Presidente ainda não assinou nem vetou. Tem 20 dias para decidir.",
  "novo decreto":
    "Depois do veto, o Parlamento mudou a lei e voltou a aprová-la. Este texto novo vai outra vez ao Presidente, que decide de novo.",
  confirmação:
    "Depois do veto, o Parlamento aprovou a lei outra vez sem a mudar. Com maioria absoluta (em alguns casos, dois terços), o Presidente tem de a assinar.",
  reapreciação: "Depois do veto do Presidente, o Parlamento volta a discutir a lei: pode mudá-la, confirmá-la ou deixá-la cair.",
  "Tribunal Constitucional":
    "O tribunal que verifica se as leis respeitam a Constituição. O Presidente pode pedir-lhe que verifique uma lei antes de a assinar.",
  // Parliament and Government
  legislatura: "O tempo entre duas eleições para o Parlamento: em regra, quatro anos.",
  "maioria absoluta": "Mais de metade dos lugares. No Parlamento, 116 dos 230 deputados.",
  "grupo parlamentar": "Os deputados eleitos por um partido, que trabalham juntos no Parlamento.",
  "moção de censura": "Uma votação para fazer cair o Governo. Se a maioria absoluta dos deputados a aprovar, o Governo é demitido.",
  "Conselho de Ministros": "O Primeiro-Ministro e os ministros, reunidos. Aprova decretos e a proposta de Orçamento do Estado.",
  "moção de confiança": "O Governo pede ao Parlamento que confirme o seu apoio. Se for rejeitada, o Governo é demitido.",
  // Elections
  mandatos: "Os lugares ganhos numa eleição. No Parlamento, cada mandato é um deputado.",
  círculo: "A zona que elege os seus próprios deputados. Há 22: os 18 distritos, os Açores, a Madeira, a Europa e Fora da Europa.",
  "abstenção eleitoral": "As pessoas inscritas para votar que não foram votar.",
  "votos válidos": "Os votos num partido ou candidato. Não contam os brancos nem os nulos.",
  brancos: "Boletins entregues sem nenhuma escolha.",
  nulos: "Boletins que não contam, por exemplo com mais de uma cruz ou com outras marcas.",
  // Local government
  "câmara municipal": "Quem governa o concelho, com o presidente da câmara à frente.",
  "assembleia municipal": "O «parlamento» do concelho: fiscaliza a câmara e aprova o orçamento municipal.",
  freguesia: "A parte mais pequena do território, dentro de cada concelho, com a sua junta e a sua assembleia.",
  // Public contracts
  "valor contratado": VALOR_CONTRATADO,
  consórcio: CONSORCIO,
  CPV: "O código europeu que diz o que foi comprado: o tipo de bem, obra ou serviço.",
} as const satisfies Record<string, string>;

export type GlossaryKey = keyof typeof GLOSSARY;

/** The glossary word in a phrase the API sends, such as a vote's phase ("Votação na generalidade"): the first that fits. */
const IN_PHRASES: [RegExp, GlossaryKey][] = [
  [/novo decreto/i, "novo decreto"],
  [/confirma[çc][ãa]o/i, "confirmação"],
  [/reaprecia/i, "reapreciação"],
  [/final global/i, "votação final global"],
  [/generalidade/i, "generalidade"],
  [/especialidade/i, "especialidade"],
  [/promulga/i, "promulgada"],
  [/inconstitucionalidade/i, "veto por inconstitucionalidade"],
  [/\bvet[oa]/i, "veto"],
  [/tribunal constitucional/i, "Tribunal Constitucional"],
  [/comiss[ãa]o/i, "comissão"],
  [/plen[áa]rio/i, "plenário"],
];

export const meaningIn = (phrase: string | null | undefined): GlossaryKey | null =>
  phrase ? (IN_PHRASES.find(([pattern]) => pattern.test(phrase))?.[1] ?? null) : null;
