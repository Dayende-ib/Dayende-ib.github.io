/*
 * Assistant hors ligne du portfolio, sans LLM ni serveur.
 * Il comprend la question (intention, entités, fautes de frappe, langue, contexte)
 * puis compose la réponse à partir de la base générée au build : /assistant/<langue>.json.
 * Il raisonne sur les données (filtres combinés, comptes, comparaisons, chronologie),
 * se souvient du visiteur (prénom, profil, besoin) et, quand aucune règle ne s'applique,
 * s'appuie sur un petit classifieur entraîné dans le navigateur (classifier.ts).
 * Le moteur se teste directement avec Node.
 */

import { classify } from "./classifier";

export type Lang = "fr" | "en";

export type KbEntry = { label: string; value: string };

export type KbProject = {
  id: string;
  title: string;
  /** Nom court, sans le sous-titre */
  short: string;
  category: string;
  categoryLabel: string;
  tags: string[];
  description: string;
  impact: string;
  role: string;
  metrics: { value: string; label: string }[];
  challenge: string;
  approach: string;
  result: string;
  path: string;
  image: string;
  liveUrl?: string;
  codeUrl?: string;
  demoPath?: string;
  company?: string;
  featured: boolean;
  caseStudy: boolean;
  award: boolean;
  client: boolean;
  wip: boolean;
};

export type Knowledge = {
  lang: Lang;
  name: string;
  role: string;
  info: { contract: KbEntry; availability: KbEntry; location: KbEntry; languages: KbEntry };
  response: string;
  achievement: { title: string; description: string; project: string };
  proofs: { value: string; label: string }[];
  stack: KbEntry[];
  timeline: { period: string; role: string; org: string; detail: string }[];
  services: { key: string; title: string; description: string }[];
  process: { title: string; description: string; deliverable: string }[];
  articles: { title: string; tag: string; date: string; url: string }[];
  domains: Record<string, string>;
  skills: { id: string; name: string; domain: string; projects: string[] }[];
  projects: KbProject[];
  links: Record<"email" | "whatsapp" | "linkedin" | "github" | "cv" | "recruiter" | "contact" | "results" | "skills", string>;
  answers: Record<string, string | string[]>;
  labels: Record<string, string>;
  suggest: Record<string, string>;
};

export type ReplyLink = { label: string; href: string; kind: "internal" | "external" | "mail" | "cv" };
export type ReplyProject = { id: string; title: string; category: string; path: string; image: string };

export type Reply = {
  lang: Lang;
  intent: string;
  paragraphs: string[];
  bullets?: string[];
  projects?: ReplyProject[];
  links?: ReplyLink[];
  suggestions: string[];
  confetti?: boolean;
  /** Conclusion, affichée après les listes et les cartes */
  after?: string;
  /** Ce que l'assistant a compris (critères, année, intention devinée), affiché en petit au-dessus de la réponse */
  trace?: string[];
};

export type Profile = "recruiter" | "client" | "developer";

/** Ce que le visiteur a dit de lui : gardé dans l'onglet (sessionStorage), jamais envoyé. */
export type Visitor = { name?: string; profile?: Profile; need?: string };

/** Mémoire de la conversation, pour comprendre « et le lien ? » ou « d'autres ? » */
export type Context = {
  lang?: Lang;
  project?: string;
  list?: string[];
  listOffset?: number;
  visitor?: Visitor;
  /** Sujets déjà traités : on ne les repropose pas en suggestion */
  asked?: string[];
  turn?: number;
};

/* ------------------------------------------------------------------ texte */

const DIACRITICS = /[̀-ͯ]/g;

export const normalize = (text: string) =>
  text.toLowerCase().normalize("NFD").replace(DIACRITICS, "").replace(/[^a-z0-9]+/g, " ").trim();

const tokenize = (text: string) => {
  const normalized = normalize(text);
  return normalized ? normalized.split(" ") : [];
};

/** Mêmes découpes que tokenize, casse d'origine conservée (pour citer un terme inconnu). */
const rawTokens = (text: string) =>
  text.normalize("NFD").replace(DIACRITICS, "").split(/[^A-Za-z0-9]+/).filter(Boolean);

/** Distance de Damerau-Levenshtein (transpositions adjacentes), avec arrêt anticipé. */
function distance(a: string, b: string, max: number) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let before: number[] = [];
  let previous = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      let value = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) value = Math.min(value, before[j - 2] + 1);
      current[j] = value;
      rowMin = Math.min(rowMin, value);
    }
    if (rowMin > max) return max + 1;
    before = previous;
    previous = current;
  }
  return previous[b.length];
}

/**
 * Le mot de la question correspond-il au mot attendu ?
 * « dispo* » accepte tout mot qui commence par « dispo » ; les mots de 5 lettres et plus
 * tolèrent une faute (deux à partir de 8), à condition de garder la première lettre.
 */
function sameWord(word: string, pattern: string) {
  if (pattern.endsWith("*")) {
    const stem = pattern.slice(0, -1);
    if (word.startsWith(stem)) return true;
    return stem.length >= 6 && word.length >= stem.length && word[0] === stem[0] && distance(word.slice(0, stem.length), stem, 1) <= 1;
  }
  if (word === pattern) return true;
  if (pattern.length < 5 || word.length < 4 || word[0] !== pattern[0] || /\d/.test(pattern)) return false;
  const max = pattern.length >= 8 ? 2 : 1;
  return distance(word, pattern, max) <= max;
}

type Phrase = { words: string[]; weight: number };

/** « en ligne|0.5 » : expression, poids facultatif. */
const compile = (phrase: string): Phrase => {
  const [text, weight] = phrase.split("|");
  const words = text.split(/\s+/).map((word) => (word.endsWith("*") ? `${normalize(word)}*` : normalize(word)));
  return { words, weight: (weight ? Number(weight) : 1) * (1 + (words.length - 1) * 0.6) };
};

/** Position de l'expression dans la question, ou -1. */
function find(words: string[], phrase: string[], from = 0, known?: Set<string>) {
  outer: for (let i = from; i <= words.length - phrase.length; i++) {
    for (let j = 0; j < phrase.length; j++) {
      const word = words[i + j];
      const pattern = phrase[j];
      // Un mot connu tel quel (« react », « site ») n'est pas pris pour une faute de frappe
      const ok = known?.has(word) ? word === pattern || (pattern.endsWith("*") && word.startsWith(pattern.slice(0, -1))) : sameWord(word, pattern);
      if (!ok) continue outer;
    }
    return i;
  }
  return -1;
}

const STOP = new Set(
  (
    "le la les l un une des de du d et ou en au aux a ce cet cette ces se sa son ses ton ta tes mon ma mes vos votre nos notre " +
    "leur leurs je j tu il elle on nous vous ils elles me m te t lui y que qu qui quoi quel quelle quels quelles est es sont suis " +
    "etre ai as avez avons ont pas ne n plus pour par avec sans sur sous dans chez comme mais donc si tres bien aussi tout tous " +
    "toute toutes fait faire fais peux peut pouvez sais sait c ca cela ceci ici moi toi s y combien comment pourquoi quand " +
    "the a an of and or to in on at for with without by from is are am was were be been do does did have has had i you he she " +
    "it we they him her us them my your his its our their this that these those what which who how why where when can could " +
    "would should will any some all about into than then there here so very also just please tell show give me"
  ).split(" ")
);

/** Mots trop génériques pour la recherche plein texte. */
const GENERIC = new Set(
  "ibrahim dayende ougda projet projets project projects portfolio site travail work fait made realise app application apps applications utilise used question questions".split(" ")
);

/* ------------------------------------------------------------------ langue */

const FR_MARKS = new Set(
  "je tu il est es sont les des une du quel quelle quels quelles comment pourquoi quoi qui ton ta tes vos votre avec pour dans sur avez as fais peux sais connais ce cette ses son sa ou et de la le au aux pas projet projets".split(" ")
);
const EN_MARKS = new Set(
  "you your he his is are the what which how why who do does did can could have has with for in of and this that any tell show about where when projects project please".split(" ")
);

/** Langue de la question, ou null si on ne peut pas trancher (« Flutter ? »). */
export function detectLanguage(text: string): Lang | null {
  let fr = /[éèêàçùâîôûœ]/i.test(text) ? 2 : 0;
  let en = 0;
  for (const word of tokenize(text)) {
    if (FR_MARKS.has(word)) fr += 1;
    if (EN_MARKS.has(word)) en += 1;
  }
  if (Math.abs(fr - en) < 1) return null;
  return fr > en ? "fr" : "en";
}

/* ------------------------------------------------------------------ intentions */

type Intent =
  | "greeting" | "thanks" | "bye" | "bot" | "help" | "about" | "pitch" | "availability" | "location"
  | "contact" | "cv" | "pricing" | "experience" | "education" | "languages" | "achievement" | "results"
  | "services" | "process" | "projects" | "skills" | "articles" | "joke" | "more" | "recall" | "forget";

const INTENTS: [Intent, string[]][] = [
  ["greeting", ["bonjour", "salut", "slt", "bjr", "hello", "hi", "hey", "coucou", "bonsoir", "good morning", "good afternoon", "yo"]],
  ["thanks", ["merci*", "thanks", "thank you", "thx", "parfait", "great|0.7", "awesome", "genial", "top merci"]],
  ["bye", ["au revoir", "bye", "goodbye", "a plus", "a bientot", "see you", "bonne journee", "bonne soiree"]],
  ["bot", [
    "es tu une ia", "tu es une ia", "es tu un bot", "tu es un bot", "es tu un robot", "es tu humain", "are you an ai",
    "are you a bot", "are you a robot", "are you human", "are you real", "are you chatgpt", "es tu chatgpt",
    "comment tu fonctionnes", "comment fonctionnes tu", "comment ca marche", "how does this work", "how do you work|0.4",
    "what are you", "qu es tu", "ce chat", "cet assistant", "ce bot", "this chat", "this assistant", "this bot",
    "comment marche*|0.6", "comment fonctionne*|0.6", "comment ca fonctionne", "es tu ibrahim", "are you ibrahim", "c est un llm", "is this an llm"
  ]],
  ["help", ["aide", "help|0.8", "que puis je demander", "que puis je te demander", "quoi demander", "what can i ask", "what do you know", "que sais tu", "tu sais faire", "sais tu faire", "tu fais quoi", "what can you answer", "exemples de questions", "example questions", "une question|0.7", "a question|0.7", "des questions|0.7", "some questions|0.7"]],
  ["about", [
    "qui es tu|0.6", "tu es qui|0.6", "t es qui|0.6", "tes qui|0.6", "t ki|0.6", "c ki", "qui est il", "qui est ibrahim", "c est qui", "who are you|0.6", "who is he", "who is ibrahim",
    "presente toi", "presente le", "presente ibrahim", "presentation", "introduce yourself", "introduce him",
    "parle moi de toi", "parle moi de lui", "parle moi d ibrahim", "tell me about yourself", "tell me about him",
    "tell me about ibrahim", "a propos", "about you", "about him", "profil", "profile", "ibrahim|0.5", "dayende|0.5"
  ]],
  ["pitch", [
    "pourquoi te recruter", "pourquoi l embaucher", "pourquoi le recruter", "pourquoi t embaucher", "pourquoi toi",
    "pourquoi lui", "pourquoi le choisir", "why hire", "why should i hire", "why should we hire", "why you", "why him",
    "points forts", "point fort", "forces", "strength*", "atout*", "qualites", "valeur ajoutee", "what makes you",
    "what makes him", "ce qui le distingue", "differen*|0.5"
  ]],
  ["availability", [
    "dispo*", "disponib*", "available", "availability", "libre", "quand peux tu commencer", "quand peut il commencer",
    "when can you start", "when can he start", "start date", "date de debut", "commencer|0.5", "preavis", "notice period",
    "notice", "cdi", "cdd", "freelance*", "contrat*", "contract*", "full time", "temps plein", "part time", "temps partiel",
    "embauch*", "hire|0.7", "hiring", "recrut*", "job|0.7", "poste|0.5", "emploi", "opportunit*", "open to work"
  ]],
  ["location", [
    "ou es tu", "ou est il", "ou habites tu", "ou habite", "ou vis tu", "ou vit", "ou se trouve",
    "where are you", "where is he", "where do you live", "where does he live", "based|0.7", "base|0.5", "located",
    "location", "localisation", "habite*", "pays", "country", "ville", "city", "burkina*", "ouaga*", "remote*",
    "teletravail", "a distance", "relocat*", "relocalis*", "demenag*", "on site", "sur site", "fuseau", "timezone",
    "time zone", "heure locale", "quelle heure"
  ]],
  ["contact", [
    "contact*", "joindre", "reach", "email", "e mail", "mail", "adresse mail", "whatsapp", "telephone", "phone",
    "numero", "phone number", "numero de telephone", "number|0.5", "appeler", "call", "ecrire", "write to", "message|0.5", "linkedin", "github", "coordonnees",
    "get in touch", "rdv"
  ]],
  ["cv", ["cv", "resume", "curriculum", "curriculum vitae", "lettre de motivation"]],
  ["pricing", [
    "prix|0.5", "tarif*", "cout*", "coute*", "combien ca coute", "combien coute", "budget", "devis", "quote", "rate|0.7",
    "rates", "price*", "pricing", "cost*", "salaire", "salary", "remuneration", "pretention*", "tjm", "daily rate",
    "how much", "combien pour"
  ]],
  ["experience", [
    "experience*", "parcours", "carriere", "ou travaille*", "bosse*", "en ce moment|0.5", "right now|0.5", "where does he work", "where do you work", "where does he currently work", "career", "background", "travaille chez", "travailles chez", "work at",
    "works at", "worked at", "entreprise*", "company", "companies", "employeur", "employer", "poste actuel",
    "current job", "current role", "current position", "actuellement|0.5", "currently|0.5", "stage", "stages",
    "intern*", "annees d experience", "years of experience", "depuis combien", "how long", "senior", "junior"
  ]],
  ["education", [
    "etude*", "diplom*", "formation*", "education", "degree", "universit*", "ecole", "school", "licence", "bachelor*",
    "master", "cursus", "studied", "studies", "etudie*", "certific*", "autodidact*", "self taught", "memoire", "thesis"
  ]],
  ["languages", [
    "langues", "langue parlee", "langues parlees", "parle* anglais", "parle* francais", "speak*", "spoken", "anglais",
    "english", "francais", "french", "niveau d anglais", "english level", "languages|0.6", "bilingue", "bilingual"
  ]],
  ["achievement", [
    "hackathon", "prix|0.5", "award*", "recompens*", "gagne*", "won", "win", "winner", "distinction*", "laureat",
    "concours", "competition", "trophee", "trophy", "prize"
  ]],
  ["results", [
    "resultat*", "results", "result", "chiffre*", "metric*", "kpi", "impact", "roi", "performance*", "preuve*",
    "proof*", "accomplish*", "numbers", "figures", "statisti*"
  ]],
  ["services", [
    "service*", "offre*", "propose*", "offer*", "prestation*", "que peut il faire", "que peux tu faire",
    "what can you do|0.7", "what can he do", "can you build", "peux tu creer", "peux tu developper", "peux tu faire", "tu peux faire", "tu peux me faire", "peux tu me faire", "pouvez vous", "vous pouvez",
    "can you make", "can he build",
    "aider|0.7", "help me", "help us", "j ai besoin", "besoin d|0.7", "i need", "we need", "need a", "looking for",
    "je cherche", "nous cherchons", "construire|0.7", "build|0.7", "creer|0.7", "create|0.7", "developper|0.5", "develop|0.5"
  ]],
  ["process", [
    "methode", "method*", "process*", "demarche", "comment travailles tu", "comment il travaille", "comment travaille t il",
    "how do you work", "how does he work", "etapes", "steps", "workflow", "deroulement", "collaboration", "collaborer",
    "organisation"
  ]],
  ["projects", [
    "projet*", "project*", "realisation*", "portfolio|0.7", "travaux", "work samples", "exemple*|0.7", "example*|0.7",
    "case stud*", "etude de cas", "etudes de cas", "meilleur*", "best", "top", "phare*", "favori*", "favorite*",
    "featured", "fait quoi", "what has he built", "what have you built", "montre moi|0.5", "show me|0.5"
  ]],
  ["skills", [
    "competence*", "skill*", "stack", "techno*", "technolog*", "outil*", "tool*", "maitris*", "savoir faire",
    "expertise", "langage*", "programming languages", "frameworks"
  ]],
  ["articles", ["articles linkedin", "linkedin articles", "posts linkedin", "linkedin posts", "article*", "blog*", "publication*", "publie*", "publish*", "posts", "post linkedin", "ecrit*|0.7", "writes|0.7", "written", "lire|0.5", "read|0.5"]],
  ["joke", ["blague*", "joke*", "drole", "funny", "humour", "fais moi rire", "make me laugh"]],
  ["recall", [
    "comment je m appelle", "quel est mon nom", "quel est mon prenom", "tu connais mon nom", "tu connais mon prenom",
    "tu te souviens", "te souviens tu", "tu te rappelles", "que sais tu de moi", "qu est ce que tu sais de moi", "qui suis je",
    "what s my name", "what is my name", "do you remember", "what do you know about me", "who am i", "tu sais qui je suis"
  ]],
  ["forget", ["oublie moi", "oublie mon nom", "oublie mon prenom", "oublie tout", "efface ce que tu sais", "forget me", "forget my name", "forget everything"]],
  ["more", [
    "autres", "d autres", "encore", "more", "others", "other projects", "la suite", "suite", "suivant*", "next|0.7",
    "plus de projets", "voir plus", "show more", "see more", "et apres"
  ]]
];

const SMALL_TALK = new Set<Intent>(["greeting", "thanks", "bye"]);

type Aspect = "link" | "stack" | "results" | "role" | "challenge" | "code";

const ASPECTS: [Aspect, string[]][] = [
  ["link", [
    "lien*", "link*", "url", "en ligne", "online", "live", "demo*", "tester", "essayer", "try", "test it", "visiter",
    "visit", "voir le site", "voir en ligne", "acceder", "access", "deploie*", "deployed", "ou le voir", "peut on le voir",
    "can i see", "where can i see"
  ]],
  ["stack", [
    "stack", "techno*", "technolog*", "langage*", "framework*", "outil*", "tools", "built with", "fait avec",
    "developpe avec", "construit avec", "architecture", "backend", "frontend", "base de donnees", "database"
  ]],
  ["results", ["resultat*", "results", "result", "chiffre*", "metric*", "kpi", "impact", "roi", "performance*", "succes", "success", "numbers"]],
  ["role", [
    "role", "contribution", "responsabilit*", "what did you do", "what did he do", "qu as tu fait", "qu a t il fait",
    "a fait quoi", "ton travail", "son travail", "his part", "your part"
  ]],
  ["challenge", [
    "probleme*", "problem*", "challenge*", "defi*", "pourquoi", "why", "contexte", "context", "besoin", "solution*",
    "approche", "approach", "comment ca marche", "how does it work", "fonctionne*", "resout", "solve*", "objectif*", "goal*"
  ]],
  ["code", ["code", "github", "source*", "repo*", "open source", "depot"]]
];

const FOLLOW_UP = ["ce projet", "cette app*", "celui ci", "celui la", "this project", "that project", "this one", "that one", "le projet", "this app", "it"].map(compile);

const SKILL_CHECK = [
  "connais", "connait", "connaissez", "sais utiliser", "sait utiliser", "maitrises", "maitrise", "utilises", "utilise",
  "travailles avec", "travaille avec", "fais du", "fait du", "fais de la", "fait de la", "code en", "codes en",
  "developpes en", "developpe en", "know", "knows", "familiar with", "experience with", "experience in", "work with",
  "works with", "worked with", "use", "uses", "used", "code in", "program in", "develop in", "develop with"
].map(compile);

/* Profil du visiteur : « je suis recruteur », « j'ai un projet », « je suis développeur » */
const PROFILES: [Profile, Phrase[]][] = (
  [
    ["recruiter", [
      "je suis recruteur", "je suis recruteuse", "je suis rh", "je suis dans les rh", "je recrute", "nous recrutons", "on recrute",
      "ressources humaines", "talent acquisition", "chasseur de tetes", "je cherche un developpeur", "nous cherchons un developpeur",
      "on cherche un developpeur", "je cherche un profil", "i m a recruiter", "i am a recruiter", "recruiter here", "i m hiring",
      "i am hiring", "we re hiring", "we are hiring", "hiring manager", "looking for a developer", "looking to hire", "headhunter"
    ]],
    ["client", [
      "j ai un projet", "nous avons un projet", "on a un projet", "mon entreprise", "notre entreprise", "ma startup", "notre startup",
      "ma societe", "notre societe", "ma boutique", "mon commerce", "mon business", "je suis entrepreneur", "je suis entrepreneuse",
      "je suis client", "je veux faire developper", "je voudrais faire developper", "i have a project", "we have a project",
      "my company", "our company", "my startup", "our startup", "my business", "my shop", "i m an entrepreneur", "i run a"
    ]],
    ["developer", [
      "je suis developpeur", "je suis developpeuse", "je suis dev", "je suis etudiant", "je suis etudiante", "je suis curieux",
      "je suis curieuse", "simple curiosite", "par curiosite", "i m a developer", "i am a developer", "i m a dev", "fellow developer",
      "i m a student", "i am a student", "just curious", "just browsing"
    ]]
  ] as [Profile, string[]][]
).map(([profile, phrases]) => [profile, phrases.map(compile)]);

/** Questions de quantité : « combien de projets en IA ? » */
const COUNT = ["combien de", "combien d", "how many", "nombre de", "number of", "count"].map(compile);

/** « Ses projets les plus récents » */
const LATEST = [
  "plus recent*", "derniers projets", "dernier projet", "dernieres realisations", "derniere realisation", "recemment", "latest",
  "most recent", "newest", "recent project*", "recent work", "lately", "these days", "ces derniers temps"
].map(compile);

/** « Compare MindEase et Adfa Market », « quelle différence entre… » */
const COMPARE = ["compar*", "difference*", "differen*", "versus", "vs", "par rapport", "contre", "against", "lequel", "which one"].map(compile);

/** Critères qui filtrent les projets, au-delà des catégories et des technologies */
type Attribute = "live" | "code" | "client" | "award" | "wip";
const ATTRIBUTES: [Attribute, Phrase[]][] = (
  [
    ["live", ["en ligne", "online", "live", "deploye*", "deployed", "accessible*", "en production", "in production", "testable*"]],
    ["code", ["open source", "code public", "public code", "code source", "source code", "sur github", "on github", "public repo*"]],
    ["client", ["pour des clients", "pour un client", "projets clients", "projet client", "client project*", "for clients", "for a client", "commercial*"]],
    ["award", ["prime", "primes", "laureat*", "award*", "recompense*", "gagnant*", "winning"]],
    ["wip", ["en cours", "in progress", "work in progress", "wip", "en developpement", "in development"]]
  ] as [Attribute, string[]][]
).map(([attribute, phrases]) => [attribute, phrases.map(compile)]);

const has = (words: string[], phrases: Phrase[]) => phrases.some((phrase) => find(words, phrase.words) >= 0);

const compiledIntents = INTENTS.map(([intent, phrases]) => [intent, phrases.map(compile)] as const);
const compiledAspects = ASPECTS.map(([aspect, phrases]) => [aspect, phrases.map(compile)] as const);

/** Mots du vocabulaire courant : ils ne servent jamais d'à-peu-près à un nom de projet ou de technologie. */
const VOCABULARY = new Set(
  [...compiledIntents, ...compiledAspects].flatMap(([, phrases]) => phrases.flatMap((phrase) => phrase.words)).filter((word) => !word.endsWith("*"))
);

/* ------------------------------------------------------------------ entités */

type EntityType = "project" | "tech" | "org" | "category";
type Alias = { words: string[]; type: EntityType; key: string; caps?: boolean };
type Entity = { type: EntityType; key: string; start: number; end: number };

type Tech = { key: string; name: string; projects: string[]; stack?: string };
type Org = { key: string; name: string; entry: Knowledge["timeline"][number]; projects: string[] };

type Index = {
  aliases: Alias[];
  techs: Map<string, Tech>;
  orgs: Map<string, Org>;
  projects: Map<string, KbProject>;
  docs: { id: string; terms: Map<string, number> }[];
  idf: Map<string, number>;
  /** Mots connus tels quels : jamais pris pour une faute de frappe */
  known: Set<string>;
};

/** Variantes connues des compétences (ids de src/data/skills.ts). */
const SKILL_ALIASES: Record<string, string[]> = {
  react: ["react js", "reactjs"],
  node: ["node", "nodejs", "express js"],
  typescript: ["ts"],
  sql: ["postgres", "sql", "postgre"],
  nosql: ["mongo", "nosql"],
  payments: ["orange money", "moov money", "paiement mobile", "paiements mobiles", "mobile payment*", "escrow", "sequestre"],
  "cloud-storage": ["aws", "s3", "r2", "cloudflare", "stockage cloud", "cloud storage"],
  xr: ["vr", "xr", "realite virtuelle", "virtual reality"],
  devops: ["devops", "ubuntu", "self hosting"],
  dashboards: ["dashboard", "dataviz", "tableau de bord", "tableaux de bord", "data visualization"],
  frontend: ["javascript", "html5", "css3", "vanilla js", "js", "html", "css"],
  flutter: ["dart"],
  laravel: ["php"],
  api: ["api", "apis", "rest", "websocket*", "temps reel", "real time"],
  multirole: ["multi role", "multi roles", "multirole"],
  "on-device": ["ia embarquee", "on device", "ia locale", "local ai"],
  llm: ["llms", "agents", "agent ia", "agents ia", "ai agent*", "chatgpt", "gpt", "openai", "llm"],
  rag: ["retrieval augmented generation"],
  make: ["make com", "integromat"],
  reco: ["recommandation*", "recommendation*"],
  "meta-ads": ["facebook ads", "instagram ads", "meta", "facebook", "instagram"],
  "media-buying": ["achat media"],
  "social-automation": ["reseaux sociaux", "social media"],
  "lead-gen": ["lead*", "generation de leads", "lead generation"]
};

/** Mots qui ne désignent une technologie que s'ils ressortent du texte (« Make », pas « make »). */
const AMBIGUOUS = new Set(["make", "express", "meta"]);

/** Mots courants proches d'une expression connue (« commerce » / « commencer ») : jamais corrigés. */
const REAL_WORDS = ["commerce", "ecommerce", "native", "marketplace", "boutique", "commande", "comment", "service"];

/** « React Native » n'est pas React : la technologie n'est reconnue que sans ces mots juste après. */
const NOT_BEFORE: Record<string, string[]> = { react: ["native"] };

/** Étiquettes de projet trop générales pour être des technologies. */
const TAG_SKIP = new Set(
  ["IA", "AI", "Data", "Météo", "Email", "Mobile", "Education", "Finance", "GovTech", "Santé", "R&D", "Offline", "Automation", "AI Automation", "Web App", "Social Media", "SaaS B2B", "WhatsApp"].map(normalize)
);

const PROJECT_ALIASES: Record<string, string[]> = {
  "meta-ads-conversations": ["campagnes meta", "campagne meta", "meta campaigns", "meta ads campaigns", "campagnes facebook"],
  mindease: ["mind ease", "soutien emotionnel", "emotional support", "sante mentale", "mental health"],
  propiflow: ["propi flow", "gestion locative", "rental management"],
  "kawari-finance-app": ["kawari"],
  "sud-stratvision": ["stratvision", "strat vision"],
  "adfa-market": ["adfa", "marketplace"],
  "abn-pro-tech": ["abn", "abn pro tech", "abn protech"],
  "clinic-appointment-scheduler": ["clinic", "clinique", "rendez vous medica*", "appointment*", "medical appointment*"],
  "offline-gpt": ["gpt hors ligne", "gpt offline"],
  "make-social-automation": ["automatisation social media", "automatisation reseaux sociaux", "social media automation"],
  "telegram-youtube-summarizer": ["telegram", "bot telegram", "youtube summar*", "resume youtube", "resumes youtube"],
  "bfa-administration-assistant": ["bfa", "assistant administratif", "administration assistant", "rag institutionnel"],
  "sud-develop-website": ["sud develop", "suddevelop"],
  "anam-meteo-eval": ["anam", "meteo", "weather"],
  "cv-studio": ["generateur de cv", "cv builder", "resume builder"],
  "gestion-bibliotheque": ["bibliotheque", "library", "library management"],
  "til-vr-learning": ["til", "e learning", "elearning"],
  "dayende-os": ["dayende os", "serveur auto heberge", "self hosted", "auto heberg*", "homelab", "home server", "son serveur", "mon serveur", "serveur perso*", "serveur personnel", "personal server", "own server", "openclaw", "open claw"]
};

const CATEGORY_ALIASES: Record<string, string[]> = {
  web: ["web", "site", "sites", "website*", "saas", "application web", "app web", "web app*", "plateforme web"],
  mobile: ["mobile*", "android", "ios", "application mobile", "applications mobiles", "app mobile", "apps mobiles", "mobile app*", "smartphone*"],
  ia: ["ia", "ai", "intelligence artificielle", "artificial intelligence", "automatis*", "automation*", "chatbot*", "bot", "bots", "machine learning"],
  ads: ["ads", "pub", "pubs", "publicit*", "marketing", "campagne*", "campaign*", "acquisition", "growth", "advertising"]
};

/** Correspondance entre catégories de projets et services. */
const CATEGORY_SERVICE: Record<string, string> = { web: "web", mobile: "mobile", ia: "ai", ads: "ads" };

const stem = (word: string) => (word.length > 6 ? word.slice(0, 6) : word);

const indexes = new WeakMap<Knowledge, Index>();

function buildIndex(kb: Knowledge): Index {
  const aliases: Alias[] = [];
  const add = (type: EntityType, key: string, text: string) => {
    const words = compile(text).words.filter(Boolean);
    if (!words.length) return;
    // Un mot vide (« ai » de « j'ai ») ne compte que s'il est écrit en majuscules : « AI »
    if (words.length === 1 && STOP.has(words[0])) aliases.push({ words, type, key, caps: true });
    else aliases.push({ words, type, key });
  };

  const projects = new Map(kb.projects.map((project) => [project.id, project]));
  for (const project of kb.projects) {
    add("project", project.id, project.short);
    add("project", project.id, project.id.replace(/-/g, " "));
    for (const alias of PROJECT_ALIASES[project.id] ?? []) add("project", project.id, alias);
  }

  const techs = new Map<string, Tech>();
  const techByAlias = new Map<string, Tech>();
  const register = (tech: Tech, names: string[]) => {
    for (const name of names) {
      const key = normalize(name);
      if (!key || techByAlias.has(key)) continue;
      techByAlias.set(key, tech);
      add("tech", tech.key, name.endsWith("*") ? name : key);
    }
  };
  for (const skill of kb.skills) {
    const tech: Tech = { key: skill.id, name: skill.name, projects: [...skill.projects] };
    techs.set(tech.key, tech);
    register(tech, [skill.name, ...skill.name.split(/\s*[·&]\s*/), skill.id, ...(SKILL_ALIASES[skill.id] ?? [])]);
  }
  const findOrCreate = (name: string) => {
    const key = normalize(name).replace(/ \d+$/, "");
    const existing = techByAlias.get(key);
    if (existing) return existing;
    const tech: Tech = { key: `t:${key}`, name, projects: [] };
    techs.set(tech.key, tech);
    register(tech, [key]);
    return tech;
  };
  for (const project of kb.projects) {
    for (const tag of project.tags) {
      if (TAG_SKIP.has(normalize(tag))) continue;
      const tech = findOrCreate(tag);
      if (!tech.projects.includes(project.id)) tech.projects.push(project.id);
    }
  }
  for (const entry of kb.stack) {
    for (const name of entry.value.split(/\s*,\s*/)) findOrCreate(name).stack ??= entry.label;
  }

  const orgs = new Map<string, Org>();
  for (const entry of kb.timeline) {
    for (const name of entry.org.split(/\s*·\s*/)) {
      const key = normalize(name);
      if (aliases.some((alias) => alias.type === "project" && alias.words.join(" ") === key)) continue;
      const detail = normalize(entry.detail);
      const related = kb.projects
        .filter((project) => project.company === name || detail.includes(normalize(project.short)))
        .map((project) => project.id);
      orgs.set(key, { key, name, entry, projects: related });
      add("org", key, name);
      const initials = name.split(/\s+/).filter((word) => /^[A-Z]/.test(word)).map((word) => word[0]).join("");
      if (initials.length >= 3 && name.split(/\s+/).length >= 3) add("org", key, initials);
      if (/ SARL$/.test(name)) add("org", key, name.replace(/ SARL$/, ""));
    }
  }

  for (const [category, list] of Object.entries(CATEGORY_ALIASES)) for (const alias of list) add("category", category, alias);

  // Recherche plein texte (projets)
  const docs = kb.projects.map((project) => {
    const text = [project.title, project.description, project.impact, project.role, project.challenge, project.approach, project.result, project.tags.join(" "), project.categoryLabel, ...project.metrics.map((metric) => metric.label)].join(" ");
    const terms = new Map<string, number>();
    for (const word of tokenize(text)) {
      if (STOP.has(word) || GENERIC.has(word) || word.length < 3) continue;
      const term = stem(word);
      terms.set(term, (terms.get(term) ?? 0) + 1);
    }
    return { id: project.id, terms };
  });
  const df = new Map<string, number>();
  for (const doc of docs) for (const term of doc.terms.keys()) df.set(term, (df.get(term) ?? 0) + 1);
  const idf = new Map([...df].map(([term, count]) => [term, Math.log((docs.length + 1) / (count + 0.5))]));

  const known = new Set([...VOCABULARY, ...REAL_WORDS, ...aliases.flatMap((alias) => alias.words).filter((word) => !word.endsWith("*"))]);

  return { aliases, techs, orgs, projects, docs, idf, known };
}

const indexOf = (kb: Knowledge) => {
  let index = indexes.get(kb);
  if (!index) indexes.set(kb, (index = buildIndex(kb)));
  return index;
};

const PRIORITY: Record<EntityType, number> = { project: 4, tech: 3, org: 2, category: 1 };

function findEntities(words: string[], raw: string, index: Index): Entity[] {
  const found: Entity[] = [];
  const rawWords = rawTokens(raw);
  for (const alias of index.aliases) {
    for (let i = 0; i <= words.length - alias.words.length; i++) {
      let ok = true;
      for (let j = 0; j < alias.words.length && ok; j++) {
        const word = words[i + j];
        ok = word === alias.words[j] || (!VOCABULARY.has(word) && !STOP.has(word) && sameWord(word, alias.words[j]));
      }
      if (!ok) continue;
      if (alias.caps && !/^[A-Z]{2,}$/.test(rawWords[i] ?? "")) continue;
      const last = alias.words[alias.words.length - 1];
      if (alias.type === "tech" && NOT_BEFORE[last]?.includes(words[i + alias.words.length])) continue;
      // « make », « express » ou « meta » : seulement écrits avec une majuscule en milieu de phrase
      if (alias.words.length === 1 && AMBIGUOUS.has(alias.words[0]) && alias.type === "tech") {
        const original = rawWords[i] ?? "";
        if (!(i > 0 && /^[A-Z]/.test(original))) continue;
      }
      found.push({ type: alias.type, key: alias.key, start: i, end: i + alias.words.length });
    }
  }
  // Les entités longues et prioritaires l'emportent sur celles qu'elles chevauchent
  found.sort((a, b) => b.end - b.start - (a.end - a.start) || PRIORITY[b.type] - PRIORITY[a.type] || a.start - b.start);
  const kept: Entity[] = [];
  for (const entity of found) {
    if (kept.some((other) => entity.start < other.end && other.start < entity.end)) continue;
    if (kept.some((other) => other.type === entity.type && other.key === entity.key)) continue;
    kept.push(entity);
  }
  return kept.sort((a, b) => a.start - b.start);
}

/* ------------------------------------------------------------------ analyse */

type Analysis = {
  words: string[];
  scores: Map<Intent, number>;
  /** Mots de la question retenus par chaque intention */
  usedBy: Map<Intent, Set<number>>;
  covered: Set<number>;
  aspects: Aspect[];
  entities: Entity[];
};

function analyse(question: string, index: Index): Analysis {
  const words = tokenize(question);
  const scores = new Map<Intent, number>();
  const usedBy = new Map<Intent, Set<number>>();
  const covered = new Set<number>();
  for (const [intent, phrases] of compiledIntents) {
    let score = 0;
    const used = new Set<number>();
    // Les expressions longues d'abord : « articles linkedin » avant « article* »
    for (const phrase of [...phrases].sort((a, b) => b.words.length - a.words.length)) {
      for (let at = find(words, phrase.words, 0, index.known); at >= 0; at = find(words, phrase.words, at + 1, index.known)) {
        const span = phrase.words.map((_, k) => at + k);
        if (span.some((i) => used.has(i))) continue;
        score += phrase.weight;
        for (const i of span) used.add(i);
        break;
      }
    }
    if (score) {
      scores.set(intent, score);
      usedBy.set(intent, used);
      for (const i of used) covered.add(i);
    }
  }
  const aspects = compiledAspects.filter(([, phrases]) => phrases.some((phrase) => find(words, phrase.words, 0, index.known) >= 0)).map(([aspect]) => aspect);
  const entities = findEntities(words, question, index);
  for (const entity of entities) for (let i = entity.start; i < entity.end; i++) covered.add(i);
  return { words, scores, usedBy, covered, aspects, entities };
}

/** Projets dont le texte correspond le mieux aux mots restants de la question. */
function search(terms: string[], index: Index): string[] {
  const stems = [...new Set(terms.map(stem))].filter((term) => index.idf.has(term));
  if (!stems.length) return [];
  const scored = index.docs
    .map((doc) => ({
      id: doc.id,
      score: stems.reduce((total, term) => total + (doc.terms.has(term) ? (index.idf.get(term) ?? 0) * (1 + Math.log(doc.terms.get(term)!)) : 0), 0)
    }))
    .filter((doc) => doc.score > 0)
    .sort((a, b) => b.score - a.score);
  if (!scored.length || scored[0].score < 2) return [];
  return scored.filter((doc) => doc.score >= scored[0].score * 0.6).slice(0, 4).map((doc) => doc.id);
}

/** Mots porteurs de sens qui restent une fois l'intention (ou toutes) et les entités retirées. */
const contentWords = (analysis: Analysis, intent?: Intent) => {
  const skip = intent ? new Set([...(analysis.usedBy.get(intent) ?? []), ...analysis.entities.flatMap((entity) => Array.from({ length: entity.end - entity.start }, (_, k) => entity.start + k))]) : analysis.covered;
  return analysis.words.filter((word, i) => !skip.has(i) && !STOP.has(word) && !GENERIC.has(word) && word.length >= 3);
};

/** « Tu connais Kotlin ? » : le terme qui suit l'expression, s'il n'a pas été reconnu. */
function unknownTerm(question: string, analysis: Analysis) {
  const raw = rawTokens(question);
  for (const phrase of SKILL_CHECK) {
    const at = find(analysis.words, phrase.words);
    if (at < 0) continue;
    const term = raw
      .slice(at + phrase.words.length)
      .filter((word) => !STOP.has(word.toLowerCase()))
      .slice(0, 2);
    if (term.length) return term.join(" ");
  }
  return null;
}

/* ------------------------------------------------------------------ réponses */

const PAGE = 4;

/** Petit hachage stable, pour varier les formulations sans hasard (les tests restent reproductibles). */
const hash = (text: string) => {
  let value = 2166136261;
  for (let i = 0; i < text.length; i++) value = Math.imul(value ^ text.charCodeAt(i), 16777619);
  return value >>> 0;
};

class Writer {
  private kb: Knowledge;
  private seed: number;
  /** Prénom du visiteur, s'il l'a donné */
  name?: string;

  constructor(kb: Knowledge, seed = 0, name?: string) {
    this.kb = kb;
    this.seed = seed;
    this.name = name;
  }

  /** « greeting » ou, si l'on connaît le prénom, « greetingName » */
  personal(key: string, vars: Record<string, string | number> = {}) {
    return this.name && `${key}Name` in this.kb.answers ? this.text(`${key}Name`, { ...vars, name: this.name }) : this.text(key, vars);
  }

  /** Un tableau de modèles donne plusieurs formulations : on en choisit une selon la question et le tour. */
  text(key: string, vars: Record<string, string | number> = {}) {
    const template = this.kb.answers[key];
    const value = Array.isArray(template) ? template[hash(`${key}:${this.seed}`) % template.length] : (template ?? key);
    return value.replace(/\{(\w+)\}/g, (_, name: string) => (name in vars ? String(vars[name]) : `{${name}}`));
  }

  list(key: string) {
    const value = this.kb.answers[key];
    return Array.isArray(value) ? value : [];
  }

  suggest(key: string, vars: Record<string, string> = {}) {
    return (this.kb.suggest[key] ?? key).replace(/\{(\w+)\}/g, (_, name: string) => vars[name] ?? "");
  }

  join(items: string[]) {
    if (items.length < 2) return items.join("");
    return `${items.slice(0, -1).join(", ")}${this.text("and")}${items[items.length - 1]}`;
  }

  label(key: string) {
    return this.kb.labels[key] ?? key;
  }
}

const card = (project: KbProject): ReplyProject => ({
  id: project.id,
  title: project.short,
  category: project.categoryLabel,
  path: project.path,
  image: project.image
});

const firstSentence = (text: string) => text.split(/(?<=[.!?])\s+/)[0];

type Draft = Omit<Reply, "lang"> & { context?: Partial<Context> };

function contactLinks(kb: Knowledge, w: Writer, withForm = true): ReplyLink[] {
  const links: ReplyLink[] = [
    { label: w.label("whatsapp"), href: kb.links.whatsapp, kind: "external" },
    { label: w.label("email"), href: `mailto:${kb.links.email}`, kind: "mail" },
    { label: w.label("linkedin"), href: kb.links.linkedin, kind: "external" }
  ];
  if (withForm) links.push({ label: w.label("form"), href: kb.links.contact, kind: "internal" });
  return links;
}

function listProjects(kb: Knowledge, w: Writer, intro: string, ids: string[], intent: string, extra: Partial<Draft> = {}): Draft {
  const shown = ids.slice(0, PAGE);
  const suggestions = [...(extra.suggestions ?? [])];
  if (ids.length > PAGE) suggestions.unshift(w.suggest("more"));
  const first = kb.projects.find((project) => project.id === shown[0]);
  if (first) suggestions.push(w.suggest("projectIntro", { short: first.short }));
  return {
    intent,
    paragraphs: [intro, ...(extra.paragraphs ?? [])],
    bullets: extra.bullets,
    links: extra.links,
    projects: shown.map((id) => card(kb.projects.find((project) => project.id === id)!)),
    suggestions: suggestions.slice(0, 3),
    trace: extra.trace,
    context: { list: ids, listOffset: shown.length }
  };
}

const orderProjects = (kb: Knowledge, ids: Iterable<string>) => {
  const wanted = new Set(ids);
  const ordered = kb.projects.filter((project) => wanted.has(project.id));
  return [...ordered.filter((project) => project.featured || project.caseStudy), ...ordered.filter((project) => !project.featured && !project.caseStudy)].map((project) => project.id);
};

function projectAnswer(kb: Knowledge, w: Writer, project: KbProject, aspects: Aspect[]): Draft {
  const vars = { short: project.short };
  const paragraphs: string[] = [];
  let bullets: string[] | undefined;
  const links: ReplyLink[] = [];
  const liveLinks = () => {
    if (project.liveUrl) links.push({ label: w.label("live"), href: project.liveUrl, kind: "external" });
    if (project.demoPath) links.push({ label: w.label("demo"), href: project.demoPath, kind: "internal" });
  };

  const wanted = aspects.length ? aspects : (["intro"] as const);
  for (const aspect of wanted) {
    switch (aspect) {
      case "intro":
        paragraphs.push(`${project.title}.`, project.description);
        if (project.company) paragraphs.push(w.text("projectCompany", { company: project.company }));
        if (project.award) paragraphs.push(w.text("projectAward"));
        if (project.wip) paragraphs.push(w.text("projectWip"));
        bullets = project.metrics.map((metric) => `${metric.value} · ${metric.label}`);
        liveLinks();
        break;
      case "stack":
        paragraphs.push(w.text("projectStack", { short: project.short, tags: w.join(project.tags) }));
        break;
      case "link":
        liveLinks();
        paragraphs.push(w.text(links.length ? "projectLinkLive" : "projectLinkNone", vars));
        break;
      case "results":
        paragraphs.push(w.text("projectResults", { short: project.short, result: project.result }));
        bullets = project.metrics.map((metric) => `${metric.value} · ${metric.label}`);
        break;
      case "role":
        paragraphs.push(w.text("projectRole", { role: project.role }), project.approach);
        break;
      case "challenge":
        paragraphs.push(w.text("projectChallenge", { challenge: project.challenge }), w.text("projectSolution", { approach: project.approach }));
        break;
      case "code":
        if (project.codeUrl) {
          paragraphs.push(w.text("projectCode", vars));
          links.push({ label: w.label("code"), href: project.codeUrl, kind: "external" });
        } else paragraphs.push(w.text("projectCodePrivate", vars));
        break;
    }
  }
  links.push({ label: w.label("page"), href: project.path, kind: "internal" });

  const next = (["stack", "link", "results", "challenge"] as const).filter((aspect) => !wanted.includes(aspect as never));
  const suggestionKey: Record<(typeof next)[number], string> = { stack: "projectStack", link: "projectLink", results: "projectResults", challenge: "projectChallenge" };
  return {
    intent: `project:${wanted.join("+")}`,
    paragraphs,
    bullets: bullets?.length ? bullets : undefined,
    links: dedupe(links),
    suggestions: next.slice(0, 3).map((aspect) => w.suggest(suggestionKey[aspect], vars)),
    context: { project: project.id }
  };
}

const dedupe = (links: ReplyLink[]) => links.filter((link, i) => links.findIndex((other) => other.href === link.href) === i);

function techAnswer(kb: Knowledge, w: Writer, techs: Tech[]): Draft {
  if (techs.length > 1) {
    const names = w.join(techs.map((tech) => tech.name));
    const shared = techs.reduce<string[]>((ids, tech) => ids.filter((id) => tech.projects.includes(id)), techs[0].projects);
    if (shared.length) return listProjects(kb, w, w.text("techCombo", { techs: names }), orderProjects(kb, shared), "tech:combo");
    const union = orderProjects(kb, techs.flatMap((tech) => tech.projects));
    if (union.length) return listProjects(kb, w, w.text("techComboNone", { techs: names }), union, "tech:combo");
  }
  const tech = techs[0];
  if (tech.projects.length) {
    const others = kb.skills.filter((skill) => skill.id !== tech.key && skill.projects.length >= 3).slice(0, 2);
    return listProjects(
      kb,
      w,
      w.text(tech.projects.length === 1 ? "techOne" : "techMany", { tech: tech.name, count: tech.projects.length }),
      orderProjects(kb, tech.projects),
      "tech",
      { suggestions: others.map((skill) => w.suggest("techProjects", { tech: skill.name })) }
    );
  }
  return {
    intent: "tech:stack",
    paragraphs: [w.text("techStack", { tech: tech.name, label: tech.stack ?? "" })],
    links: [{ label: w.label("skills"), href: kb.links.skills, kind: "internal" }],
    suggestions: [w.suggest("best"), w.suggest("contact")]
  };
}

/** `only` : projets de la catégorie qui répondent aussi au reste de la question (« site e-commerce »). */
function categoryAnswer(kb: Knowledge, w: Writer, category: string, withService: boolean, only: string[] = []): Draft {
  const ids = orderProjects(kb, kb.projects.filter((project) => project.category === category).map((project) => project.id));
  const label = kb.projects.find((project) => project.category === category)?.categoryLabel ?? category;
  const service = kb.services.find((item) => item.key === CATEGORY_SERVICE[category]);
  const intro = only.length ? w.text("searchHit") : w.text("categoryIntro", { count: ids.length, category: label });
  return listProjects(kb, w, intro, only.length ? only : ids, `category:${category}`, {
    paragraphs: withService && service ? [w.text("categoryService", { title: service.title, description: service.description })] : [],
    suggestions: [w.suggest("contact")]
  });
}

function orgAnswer(kb: Knowledge, w: Writer, org: Org): Draft {
  const { entry } = org;
  const intro = w.text("org", { role: entry.role, org: org.name, period: entry.period });
  if (org.projects.length) return listProjects(kb, w, intro, org.projects, "org", { paragraphs: [entry.detail], suggestions: [w.suggest("experience")] });
  return { intent: "org", paragraphs: [intro, entry.detail], suggestions: [w.suggest("experience"), w.suggest("best")] };
}

function intentAnswer(kb: Knowledge, w: Writer, intent: Intent, analysis: Analysis, context: Context): Draft | null {
  const { info } = kb;
  switch (intent) {
    case "greeting":
      return { intent, paragraphs: [w.personal("greeting")], suggestions: [w.suggest("best"), w.suggest("available"), w.suggest("experience")] };
    case "thanks":
      return { intent, paragraphs: [w.personal("thanks")], suggestions: [w.suggest("contact"), w.suggest("cv")] };
    case "bye":
      return { intent, paragraphs: [w.personal("bye", { response: kb.response })], links: contactLinks(kb, w), suggestions: [] };
    case "bot":
      return { intent, paragraphs: [w.text("bot"), w.text("botLimit")], suggestions: [w.suggest("help"), w.suggest("contact")] };
    case "help":
      return { intent, paragraphs: [w.text("help")], bullets: w.list("helpItems"), suggestions: [w.suggest("best"), w.suggest("available")] };
    case "about": {
      const current = kb.timeline[0];
      return {
        intent,
        paragraphs: [w.text("about", { name: kb.name, role: kb.role }), w.text("aboutNow", { role: current.role, org: current.org })],
        links: [{ label: w.label("recruiter"), href: kb.links.recruiter, kind: "internal" }],
        suggestions: [w.suggest("pitch"), w.suggest("experience"), w.suggest("available")]
      };
    }
    case "pitch":
      return {
        intent,
        paragraphs: [w.text("pitch")],
        bullets: kb.proofs.map((proof) => `${proof.value} · ${proof.label}`),
        links: [{ label: w.label("recruiter"), href: kb.links.recruiter, kind: "internal" }],
        suggestions: [w.suggest("best"), w.suggest("available")]
      };
    case "availability":
      return {
        intent,
        paragraphs: [w.text("availability")],
        bullets: [info.availability, info.contract, info.location].map((entry) => `${entry.label} · ${entry.value}`),
        links: [{ label: w.label("cv"), href: kb.links.cv, kind: "cv" }, ...contactLinks(kb, w).slice(0, 2)],
        suggestions: [w.suggest("experience"), w.suggest("pricing")]
      };
    case "location":
      return { intent, paragraphs: [w.text("location", { location: info.location.value })], suggestions: [w.suggest("available"), w.suggest("languages")] };
    case "contact":
      return { intent, paragraphs: [w.text("contact", { response: kb.response })], links: contactLinks(kb, w), suggestions: [w.suggest("cv"), w.suggest("available")] };
    case "cv":
      return {
        intent,
        paragraphs: [w.text("cv")],
        links: [{ label: w.label("cv"), href: kb.links.cv, kind: "cv" }, { label: w.label("recruiter"), href: kb.links.recruiter, kind: "internal" }],
        suggestions: [w.suggest("available"), w.suggest("contact")]
      };
    case "pricing":
      return {
        intent,
        paragraphs: [w.text("pricing", { response: kb.response })],
        links: [{ label: w.label("describe"), href: kb.links.contact, kind: "internal" }, ...contactLinks(kb, w, false).slice(0, 1)],
        suggestions: [w.suggest("services"), w.suggest("process")]
      };
    case "experience": {
      const now = analysis.words.some((word) => ["actuel", "actuellement", "currently", "current", "aujourd", "maintenant", "now"].includes(word));
      if (now) {
        const current = kb.timeline[0];
        const org = indexOf(kb).orgs.get(normalize(current.org));
        if (org) return orgAnswer(kb, w, org);
      }
      return {
        intent,
        paragraphs: [w.text("experience")],
        bullets: kb.timeline.map((entry) => `${entry.period} · ${entry.role}, ${entry.org}. ${entry.detail}`),
        links: [{ label: w.label("cv"), href: kb.links.cv, kind: "cv" }],
        suggestions: [w.suggest("education"), w.suggest("best")]
      };
    }
    case "education": {
      const school = kb.timeline.find((entry) => /institute|universit|[eé]cole|school|college/i.test(entry.org)) ?? kb.timeline[kb.timeline.length - 1];
      return {
        intent,
        paragraphs: [w.text("education", { role: school.role, org: school.org, period: school.period }), school.detail, w.text("selfTaught")],
        suggestions: [w.suggest("experience"), w.suggest("languages")]
      };
    }
    case "languages":
      return { intent, paragraphs: [w.text("languages", { languages: kb.info.languages.value })], suggestions: [w.suggest("location"), w.suggest("cv")] };
    case "achievement": {
      const project = kb.projects.find((item) => item.id === kb.achievement.project);
      return {
        intent,
        paragraphs: [`${kb.achievement.title}.`, kb.achievement.description],
        projects: project ? [card(project)] : undefined,
        suggestions: project ? [w.suggest("projectChallenge", { short: project.short }), w.suggest("results")] : [w.suggest("results")]
      };
    }
    case "results":
      return {
        intent,
        paragraphs: [w.text("results")],
        bullets: kb.proofs.map((proof) => `${proof.value} · ${proof.label}`),
        links: [{ label: w.label("results"), href: kb.links.results, kind: "internal" }],
        suggestions: [w.suggest("best"), w.suggest("hackathon")]
      };
    case "services":
      return {
        intent,
        paragraphs: [w.text("services")],
        bullets: kb.services.map((service) => `${service.title} · ${service.description}`),
        links: [{ label: w.label("describe"), href: kb.links.contact, kind: "internal" }],
        suggestions: [w.suggest("process"), w.suggest("pricing"), w.suggest("best")]
      };
    case "process":
      return {
        intent,
        paragraphs: [w.text("process")],
        bullets: kb.process.map((step, i) => `${i + 1}. ${step.title} · ${step.description} (${step.deliverable})`),
        suggestions: [w.suggest("services"), w.suggest("pricing")]
      };
    case "projects": {
      const terms = contentWords(analysis, "projects");
      const found = search(terms, indexOf(kb));
      if (found.length) return listProjects(kb, w, w.text("projectsSearch", { query: terms.join(" ") }), found, "projects:search");
      const featured = orderProjects(kb, kb.projects.map((project) => project.id));
      return listProjects(kb, w, w.text("projectsOverview", { count: kb.projects.length }), featured, "projects", {
        suggestions: [w.suggest("ai"), w.suggest("mobile")]
      });
    }
    case "skills": {
      const domains = Object.entries(kb.domains);
      return {
        intent,
        paragraphs: [w.text("skills")],
        bullets: domains.map(([key, label]) => `${label} · ${kb.skills.filter((skill) => skill.domain === key).map((skill) => skill.name).join(", ")}`),
        links: [{ label: w.label("skills"), href: kb.links.skills, kind: "internal" }],
        suggestions: [w.suggest("techProjects", { tech: "Flutter" }), w.suggest("techProjects", { tech: "n8n" })]
      };
    }
    case "articles":
      return {
        intent,
        paragraphs: [w.text("articles")],
        links: kb.articles.map((article) => ({ label: article.title, href: article.url, kind: article.url.startsWith("/") ? "internal" : "external" })),
        suggestions: [w.suggest("best"), w.suggest("contact")]
      };
    case "joke":
      return { intent, paragraphs: [w.text("joke")], suggestions: [w.suggest("best"), w.suggest("available")] };
    case "more": {
      if (context.list?.length) {
        const offset = context.listOffset ?? 0;
        if (offset >= context.list.length) return { intent, paragraphs: [w.text("moreEnd")], suggestions: [w.suggest("best"), w.suggest("contact")] };
        const page = context.list.slice(offset, offset + PAGE);
        return {
          intent,
          paragraphs: [w.text("more")],
          projects: page.map((id) => card(kb.projects.find((project) => project.id === id)!)),
          suggestions: offset + PAGE < context.list.length ? [w.suggest("more")] : [w.suggest("contact")],
          context: { list: context.list, listOffset: offset + page.length }
        };
      }
      return intentAnswer(kb, w, "projects", analysis, context);
    }
    case "recall":
    case "forget":
      // traitées par answer(), qui connaît le visiteur
      return null;
  }
}

/* ------------------------------------------------------------------ raisonnement */

type Filters = { categories: string[]; techs: Tech[]; orgs: Org[]; attributes: Attribute[] };

const ATTRIBUTE_TEST: Record<Attribute, (project: KbProject) => boolean> = {
  live: (project) => Boolean(project.liveUrl || project.demoPath),
  code: (project) => Boolean(project.codeUrl),
  client: (project) => project.client,
  award: (project) => project.award,
  wip: (project) => project.wip
};

/** Chaque critère est un test ; les catégories citées s'additionnent (« web ou mobile »), le reste se cumule. */
function criteria(filters: Filters): ((project: KbProject) => boolean)[] {
  const tests: ((project: KbProject) => boolean)[] = [];
  if (filters.categories.length) tests.push((project) => filters.categories.includes(project.category));
  for (const tech of filters.techs) tests.push((project) => tech.projects.includes(project.id));
  for (const org of filters.orgs) tests.push((project) => org.projects.includes(project.id));
  for (const attribute of filters.attributes) tests.push(ATTRIBUTE_TEST[attribute]);
  return tests;
}

function filterLabels(kb: Knowledge, w: Writer, filters: Filters) {
  return [
    ...filters.categories.map((category) => kb.projects.find((project) => project.category === category)?.categoryLabel ?? category),
    ...filters.techs.map((tech) => tech.name),
    ...filters.orgs.map((org) => org.name),
    ...filters.attributes.map((attribute) => w.label(`filter_${attribute}`))
  ];
}

/** « Apps mobiles avec Supabase en ligne » : tous les critères à la fois, sinon les projets qui en réunissent le plus. */
function filterAnswer(kb: Knowledge, w: Writer, filters: Filters, count: boolean): Draft {
  const tests = criteria(filters);
  const labels = filterLabels(kb, w, filters);
  const vars = { filters: labels.join(" · ") };
  const ids = orderProjects(kb, kb.projects.filter((project) => tests.every((test) => test(project))).map((project) => project.id));
  if (ids.length) {
    const key = `${count ? "count" : "filter"}${ids.length === 1 ? "One" : "Many"}`;
    return listProjects(kb, w, w.text(key, { ...vars, count: ids.length }), ids, count ? "count" : "filter", { trace: labels });
  }
  const scored = kb.projects.map((project) => ({ id: project.id, score: tests.filter((test) => test(project)).length }));
  const best = Math.max(0, ...scored.map((item) => item.score));
  const nearest = best ? orderProjects(kb, scored.filter((item) => item.score === best).map((item) => item.id)) : [];
  if (nearest.length) return listProjects(kb, w, w.text(count ? "countNone" : "filterNone", vars), nearest, "filter:none", { trace: labels });
  return { intent: "filter:none", paragraphs: [w.text("filterEmpty", vars)], suggestions: [w.suggest("best"), w.suggest("skills")], trace: labels };
}

/** « Combien de projets ? » : le total et sa répartition par catégorie. */
function countAllAnswer(kb: Knowledge, w: Writer): Draft {
  const byCategory = new Map<string, number>();
  for (const project of kb.projects) byCategory.set(project.categoryLabel, (byCategory.get(project.categoryLabel) ?? 0) + 1);
  const breakdown = w.join([...byCategory].sort((a, b) => b[1] - a[1]).map(([label, count]) => `${count} ${label}`));
  const live = kb.projects.filter(ATTRIBUTE_TEST.live).length;
  return {
    intent: "count",
    paragraphs: [w.text("countAll", { count: kb.projects.length, breakdown }), w.text("countLive", { count: live })],
    suggestions: [w.suggest("count"), w.suggest("live"), w.suggest("best")]
  };
}

function compareAnswer(kb: Knowledge, w: Writer, list: KbProject[]): Draft {
  const bullets = list.map((project) => {
    const status = [
      ATTRIBUTE_TEST.live(project) ? w.label("filter_live") : "",
      project.award ? w.label("filter_award") : "",
      project.company ? w.text("atCompany", { company: project.company }) : project.client ? w.label("filter_client") : ""
    ];
    const metric = project.metrics[0] ? `${project.metrics[0].value} ${project.metrics[0].label}` : "";
    return [project.short, project.categoryLabel, project.tags.slice(0, 4).join(", "), ...status, metric].filter(Boolean).join(" · ");
  });
  const shared = list[0].tags.filter((tag) => list.every((project) => project.tags.includes(tag)));
  const sameCategory = list.every((project) => project.category === list[0].category);
  const paragraphs = [w.text("compare")];
  const verdict = [
    shared.length ? w.text("compareShared", { tags: w.join(shared) }) : w.text("compareNothing"),
    sameCategory ? w.text("compareSameCategory", { category: list[0].categoryLabel }) : w.text("compareCategories")
  ];
  return {
    intent: "project:compare",
    paragraphs,
    bullets: [...bullets],
    projects: list.map(card),
    suggestions: list.slice(0, 2).map((project) => w.suggest("projectResults", { short: project.short })),
    trace: list.map((project) => project.short),
    after: verdict.join(" ")
  };
}

/** Années couvertes par une période du parcours : « 2023 – 2026 », « févr. 2026 – aujourd'hui ». */
function span(period: string): [number, number] | null {
  const years = (period.match(/\b(19|20)\d{2}\b/g) ?? []).map(Number);
  if (/aujourd|today|present|now|actuel/i.test(period)) years.push(new Date().getFullYear());
  return years.length ? [Math.min(...years), Math.max(...years)] : null;
}

const isSchool = (org: string) => /institute|universit|[eé]cole|school|college/i.test(org);

/** Projets liés à des étapes du parcours, par l'entreprise ou par un projet du même nom (« Adfa Market »). */
function orgProjects(kb: Knowledge, entries: Knowledge["timeline"]) {
  const index = indexOf(kb);
  return orderProjects(
    kb,
    entries.flatMap((entry) =>
      entry.org.split(/\s*·\s*/).flatMap((name) => {
        const key = normalize(name);
        const named = index.aliases.filter((alias) => alias.type === "project" && alias.words.join(" ") === key).map((alias) => alias.key);
        return [...(index.orgs.get(key)?.projects ?? []), ...named];
      })
    )
  );
}

/** « Qu'a-t-il fait en 2025 ? » */
function yearAnswer(kb: Knowledge, w: Writer, year: number): Draft {
  const entries = kb.timeline.filter((entry) => {
    const range = span(entry.period);
    return range && range[0] <= year && year <= range[1];
  });
  const trace = [String(year)];
  if (!entries.length) {
    const first = Math.min(...kb.timeline.map((entry) => span(entry.period)?.[0] ?? 9999));
    return { intent: "timeline:none", paragraphs: [w.text(year < first ? "yearBefore" : "yearNone", { year, first })], suggestions: [w.suggest("experience"), w.suggest("latest")], trace };
  }
  const ids = orgProjects(kb, entries);
  const project = kb.projects.find((item) => item.id === kb.achievement.project);
  if (project && kb.achievement.title.includes(String(year)) && !ids.includes(project.id)) ids.unshift(project.id);
  const bullets = entries.map((entry) => `${entry.period} · ${entry.role}, ${entry.org}. ${entry.detail}`);
  if (kb.achievement.title.includes(String(year))) bullets.push(`${year} · ${kb.achievement.title}`);
  if (!ids.length) return { intent: "timeline", paragraphs: [w.text("year", { year })], bullets, suggestions: [w.suggest("experience")], trace };
  return listProjects(kb, w, w.text("year", { year }), ids, "timeline", { bullets, trace, suggestions: [w.suggest("experience")] });
}

/** « Ses projets les plus récents » : ceux des postes encore en cours ou de l'année la plus récente du parcours. */
function latestAnswer(kb: Knowledge, w: Writer): Draft {
  const work = kb.timeline.filter((entry) => !isSchool(entry.org));
  const last = Math.max(...work.map((entry) => span(entry.period)?.[1] ?? 0));
  const entries = work.filter((entry) => span(entry.period)?.[1] === last);
  const ids = orgProjects(kb, entries);
  return listProjects(kb, w, w.text("latest", { year: last }), ids, "latest", {
    bullets: entries.map((entry) => `${entry.period} · ${entry.role}, ${entry.org}`),
    suggestions: [w.suggest("year")]
  });
}

/* ------------------------------------------------------------------ visiteur */

const NAME_STOP = new Set(
  (
    "recruteur recruteuse developpeur developpeuse dev client cliente etudiant etudiante curieux curieuse entrepreneur entrepreneuse " +
    "rh disponible interesse interessee ravi ravie content contente desole desolee la le ici en de du au a an the looking interested " +
    "hiring recruiter developer student curious just not here from new good fine ok okay so very sorry back happy glad also ibrahim " +
    "dayende vraiment tres bien pas un une on going trying working"
  ).split(" ")
);

/** « Je m'appelle Awa », « moi c'est Paul », « I'm Sarah » (avec une majuscule, pour ne pas prendre « I'm looking »). */
function findName(question: string): string | undefined {
  const word = "([\\p{L}][\\p{L}'’-]*)";
  const patterns = [
    new RegExp(`\\bje m['’ ]?appel+e\\s+${word}`, "iu"),
    new RegExp(`\\bmon (?:pr[ée])?nom (?:c['’]est|est)\\s+${word}`, "iu"),
    new RegExp(`\\bmoi c['’]est\\s+${word}`, "iu"),
    new RegExp(`\\bmy name(?: is|['’]s)\\s+${word}`, "iu"),
    new RegExp(`\\bcall me\\s+${word}`, "iu"),
    /\b(?:[Jj]e suis|[Ii]['’]?m|[Ii] am|[Tt]his is)\s+(\p{Lu}[\p{L}'’-]*)/u
  ];
  for (const pattern of patterns) {
    const name = question.match(pattern)?.[1];
    if (!name || name.length < 2 || name.length > 24 || NAME_STOP.has(normalize(name))) continue;
    return name[0].toUpperCase() + name.slice(1).toLowerCase();
  }
  return undefined;
}

function findProfile(words: string[]): { profile: Profile; at: number; length: number } | undefined {
  for (const [profile, phrases] of PROFILES) {
    for (const phrase of phrases) {
      const at = find(words, phrase.words);
      if (at >= 0) return { profile, at, length: phrase.words.length };
    }
  }
  return undefined;
}

/** Mots qui accompagnent une présentation sans poser de question : « bonjour, moi c'est Awa, je recrute ». */
const INTRO_FILLER = new Set(
  "bonjour salut hello hi hey coucou bonsoir appelle appel nom prenom name call moi enchante ravi nice meet alors voila donc ici here and et un une a an profil developpeur developer dev realiser lancer concretiser build launch".split(" ")
);

function welcomeAnswer(kb: Knowledge, w: Writer, profile?: Profile): Draft {
  const { info } = kb;
  switch (profile) {
    case "recruiter":
      return {
        intent: "welcome:recruiter",
        paragraphs: [w.text("welcomeRecruiter")],
        bullets: [info.availability, info.contract, info.location, info.languages].map((entry) => `${entry.label} · ${entry.value}`),
        links: [{ label: w.label("cv"), href: kb.links.cv, kind: "cv" }, { label: w.label("recruiter"), href: kb.links.recruiter, kind: "internal" }],
        suggestions: [w.suggest("pitch"), w.suggest("experience"), w.suggest("best")]
      };
    case "client":
      return {
        intent: "welcome:client",
        paragraphs: [w.text("welcomeClient")],
        bullets: kb.services.map((service) => `${service.title} · ${service.description}`),
        links: [{ label: w.label("describe"), href: kb.links.contact, kind: "internal" }, ...contactLinks(kb, w, false).slice(0, 1)],
        suggestions: [w.suggest("process"), w.suggest("pricing"), w.suggest("live")]
      };
    case "developer":
      return {
        intent: "welcome:developer",
        paragraphs: [w.text("welcomeDeveloper")],
        bullets: Object.entries(kb.domains).map(([key, label]) => `${label} · ${kb.skills.filter((skill) => skill.domain === key).map((skill) => skill.name).join(", ")}`),
        links: [{ label: w.label("github"), href: kb.links.github, kind: "external" }],
        suggestions: [w.suggest("compare"), w.suggest("live"), w.suggest("articles")]
      };
    default:
      return { intent: "welcome", paragraphs: [w.text("welcomeName")], suggestions: [w.suggest("introduceRecruiter"), w.suggest("introduceClient"), w.suggest("best")] };
  }
}

function recallAnswer(kb: Knowledge, w: Writer, visitor: Visitor, asked: string[]): Draft {
  const bullets: string[] = [];
  if (visitor.name) bullets.push(`${w.label("memory_name")} · ${visitor.name}`);
  if (visitor.profile) bullets.push(`${w.label("memory_profile")} · ${w.label(`profile_${visitor.profile}`)}`);
  if (visitor.need) bullets.push(`${w.label("memory_need")} · ${visitor.need}`);
  const topics = [...new Set(asked.map((intent) => kb.labels[`topic_${intent}`]).filter(Boolean))];
  if (topics.length) bullets.push(`${w.label("memory_topics")} · ${topics.join(", ")}`);
  if (!bullets.length) {
    return { intent: "recall:none", paragraphs: [w.text("recallNothing"), w.text("memoryNote")], suggestions: [w.suggest("introduceRecruiter"), w.suggest("introduceClient")] };
  }
  return {
    intent: "recall",
    paragraphs: [w.personal("recall")],
    bullets,
    after: w.text("memoryNote"),
    suggestions: visitor.profile ? [] : [w.suggest("introduceRecruiter"), w.suggest("introduceClient")]
  };
}

/** Accusé de réception de ce que le visiteur vient de dire de lui. */
function acknowledge(w: Writer, news: { name?: string; profile?: Profile }, visitor: Visitor) {
  const parts: string[] = [];
  if (news.name) parts.push(w.text("ackName", { name: news.name }));
  if (news.profile) {
    const key = `ack_${news.profile}${visitor.need ? "Need" : ""}`;
    parts.push(w.text(key, { need: visitor.need ?? "" }));
  }
  return parts.join(" ");
}

/* Suggestions : on ne repropose pas un sujet déjà traité, et l'on complète selon le profil */
const SUGGESTION_TOPIC: Record<string, string> = {
  available: "availability", cv: "cv", best: "projects", contact: "contact", experience: "experience", education: "education",
  languages: "languages", location: "location", pitch: "pitch", pricing: "pricing", services: "services", process: "process",
  results: "results", hackathon: "achievement", skills: "skills", help: "help", about: "about", articles: "articles", memory: "recall",
  count: "count", year: "timeline", latest: "latest", live: "filter", compare: "project:compare", introduceRecruiter: "welcome",
  introduceClient: "welcome", joke: "joke", bot: "bot"
};

/** Réponses qui traitent aussi d'autres sujets : l'accueil recruteur donne déjà la disponibilité et le CV */
const COVERS: Record<string, string[]> = {
  "welcome:recruiter": ["availability", "cv", "languages", "location"],
  "welcome:client": ["services"],
  "welcome:developer": ["skills"]
};

const PROFILE_SUGGESTIONS: Record<Profile | "none", string[]> = {
  none: ["best", "available", "compare", "year", "skills", "contact"],
  recruiter: ["available", "cv", "pitch", "experience", "best", "languages", "contact"],
  client: ["services", "process", "pricing", "live", "best", "contact"],
  developer: ["skills", "compare", "live", "articles", "best", "contact"]
};

function adaptSuggestions(kb: Knowledge, w: Writer, suggestions: string[], asked: Set<string>, profile?: Profile) {
  const keyOf = new Map(Object.entries(kb.suggest).map(([key, text]) => [text, key]));
  const done = (key?: string) => Boolean(key && asked.has(SUGGESTION_TOPIC[key] ?? key));
  const kept = suggestions.filter((text) => !done(keyOf.get(text)));
  for (const key of PROFILE_SUGGESTIONS[profile ?? "none"]) {
    if (kept.length >= 3) break;
    const text = w.suggest(key);
    if (!kept.includes(text) && !done(key)) kept.push(text);
  }
  return kept.slice(0, 3);
}

/* Le classifieur, quand aucune règle ne s'applique */
const CLASSIFIED = new Set<string>(INTENTS.map(([intent]) => intent));
const INTENT_SUGGESTION: Record<string, string> = Object.fromEntries(
  Object.entries(SUGGESTION_TOPIC).filter(([key]) => !["introduceRecruiter", "introduceClient", "year", "live", "compare", "count", "latest"].includes(key)).map(([key, topic]) => [topic, key])
);

function fallback(kb: Knowledge, w: Writer): Draft {
  return {
    intent: "fallback",
    paragraphs: [w.text("fallback")],
    links: [{ label: w.label("form"), href: kb.links.contact, kind: "internal" }],
    suggestions: [w.suggest("best"), w.suggest("available"), w.suggest("help")]
  };
}

/** Comprend la question et rédige la réponse dans la langue de la base fournie. */
export function answer(question: string, kb: Knowledge, context: Context = {}): { reply: Reply; context: Context } {
  const index = indexOf(kb);
  const analysis = analyse(question, index);
  const { words, scores, entities, aspects } = analysis;
  const turn = (context.turn ?? 0) + 1;
  let visitor: Visitor = { ...context.visitor };
  let asked = new Set(context.asked ?? []);

  const of = (type: EntityType) => entities.filter((entity) => entity.type === type).map((entity) => entity.key);
  let projects = of("project");
  const orgs = of("org");
  const categories = of("category");
  // « Supabase » cité seul : on parle de Supabase, pas de la compétence « MongoDB · Supabase » tout entière
  let techs = entities
    .filter((entity) => entity.type === "tech")
    .flatMap((entity) => {
      const tech = index.techs.get(entity.key);
      if (!tech) return [];
      const said = words.slice(entity.start, entity.end).join(" ");
      const part = tech.name.split(/\s*[·&]\s*/).find((piece) => normalize(piece) === said);
      if (!part || part === tech.name) return [tech];
      // Seuls les projets qui portent ce tag, s'il y en a : Supabase sans les projets MongoDB
      const tagged = tech.projects.filter((id) => index.projects.get(id)?.tags.some((tag) => normalize(tag) === said));
      return [{ ...tech, name: part, projects: tagged.length ? tagged : tech.projects }];
    });

  // Ce que le visiteur dit de lui : prénom, profil, besoin
  const name = findName(question);
  const introduced = findProfile(words);
  const news = { name: name && name !== visitor.name ? name : undefined, profile: introduced && introduced.profile !== visitor.profile ? introduced.profile : undefined };
  if (name) visitor.name = name;
  if (introduced) visitor.profile = introduced.profile;
  const needLabels = [...techs.map((tech) => tech.name), ...categories.map((category) => kb.projects.find((project) => project.category === category)?.categoryLabel ?? category)];
  if (introduced && needLabels.length) visitor.need = needLabels.join(" · ");

  const w = new Writer(kb, hash(normalize(question)) + turn, visitor.name);

  const finish = (draft: Draft, greet = false): { reply: Reply; context: Context } => {
    const { context: next, ...reply } = draft;
    if (greet && reply.paragraphs.length) reply.paragraphs[0] = `${w.personal("greetingPrefix")} ${reply.paragraphs[0]}`;
    const ack = acknowledge(w, news, visitor);
    if (ack) reply.paragraphs.unshift(ack);
    for (const part of reply.intent.split("+")) {
      asked.add(part);
      asked.add(part.split(":")[0]);
      for (const topic of COVERS[part] ?? []) asked.add(topic);
    }
    const fixed = reply.intent === "clarify" || reply.intent === "didyoumean";
    const suggestions = fixed ? reply.suggestions.filter(Boolean) : adaptSuggestions(kb, w, reply.suggestions.filter(Boolean), asked, visitor.profile);
    return {
      reply: { ...reply, lang: kb.lang, suggestions },
      // Le projet en cours n'est gardé que si la réponse porte sur lui
      context: {
        lang: kb.lang,
        project: next?.project,
        list: next?.list ?? context.list,
        listOffset: next?.listOffset ?? context.listOffset,
        visitor,
        asked: [...asked].slice(-40),
        turn
      }
    };
  };

  if (!words.length) return finish(intentAnswer(kb, w, "help", analysis, context)!);
  if (words[0] === "sudo") {
    return finish({ intent: "sudo", paragraphs: [w.text("sudo")], links: contactLinks(kb, w), suggestions: [w.suggest("cv")], confetti: true });
  }

  // À égalité, « projets » l'emporte : « projets dans l'éducation » cherche dans les projets
  const ranked = [...scores].filter(([, score]) => score >= 1).sort((a, b) => b[1] - a[1] || Number(b[0] === "projects") - Number(a[0] === "projects"));
  const greet = ranked.some(([intent]) => intent === "greeting");
  // « Une question sur son CV » : l'aide s'efface devant un vrai sujet
  const substantive = ranked.filter(([intent], _, all) => !SMALL_TALK.has(intent) && !(intent === "help" && all.some(([other]) => other !== "help" && !SMALL_TALK.has(other))));
  const top = substantive[0]?.[0];

  // Mémoire : « que sais-tu de moi ? », « oublie-moi »
  if (top === "forget") {
    visitor = {};
    asked = new Set();
    news.name = undefined;
    news.profile = undefined;
    return finish({ intent: "forget", paragraphs: [w.text("forget")], suggestions: [w.suggest("best"), w.suggest("available")] });
  }
  if (top === "recall") return finish(recallAnswer(kb, w, visitor, [...asked]));

  // Une simple présentation (« Bonjour, je suis recruteuse ») : un accueil adapté
  if ((news.name || news.profile) && !entities.length) {
    const covered = new Set<number>();
    if (introduced) for (let i = introduced.at; i < introduced.at + introduced.length; i++) covered.add(i);
    if (name) words.forEach((word, i) => word === normalize(name) && covered.add(i));
    for (const i of analysis.usedBy.get("greeting") ?? []) covered.add(i);
    const rest = words.filter((word, i) => !covered.has(i) && !STOP.has(word) && !INTRO_FILLER.has(word));
    if (!rest.length) return finish(welcomeAnswer(kb, w, news.profile ?? visitor.profile));
  }

  // « WhatsApp » ou « GitHub » dans une demande de contact ne sont pas des questions techniques
  if ((scores.get("contact") ?? 0) >= 1 && !projects.length) techs = techs.filter((tech) => !/whatsapp|github|linkedin|email/i.test(tech.name));

  if (top === "more" && context.list?.length && !projects.length && !techs.length && !categories.length) {
    return finish(intentAnswer(kb, w, "more", analysis, context)!, greet);
  }

  // Comparaison : « compare MindEase et Adfa Market », ou « compare-le avec Propiflow » après un projet
  const comparing = has(words, COMPARE);
  if (comparing && projects.length === 1 && context.project && context.project !== projects[0]) projects = [context.project, projects[0]];
  if (projects.length > 1 && (comparing || !aspects.length)) {
    return finish(compareAnswer(kb, w, projects.slice(0, 3).map((id) => index.projects.get(id)!)), greet);
  }

  // Chronologie : « qu'a-t-il fait en 2024 ? », « ses projets les plus récents »
  const year = words.find((word) => /^(19|20)\d{2}$/.test(word));
  if (year && !projects.length && (!top || ["experience", "projects", "education", "about"].includes(top))) {
    return finish(yearAnswer(kb, w, Number(year)), greet);
  }
  if (!projects.length && has(words, LATEST) && (!top || ["projects", "experience"].includes(top))) return finish(latestAnswer(kb, w), greet);

  // Comptes et filtres combinés : « combien de projets en IA ? », « apps mobiles avec Supabase », « projets en ligne »
  const normalized = words.join(" ");
  const counting = has(words, COUNT) && !/(combien d e?|how many|nombre de|number of) (temps|jours|semaines|mois|ans|annees|heures|time|days|weeks|months|years|hours)\b/.test(normalized);
  const attributes = ATTRIBUTES.filter(([, phrases]) => has(words, phrases)).map(([attribute]) => attribute);
  const filters: Filters = { categories, techs, orgs: orgs.map((key) => index.orgs.get(key)!).filter(Boolean), attributes };
  const filterCount = categories.length + techs.length + orgs.length + attributes.length;
  if (!projects.length) {
    if (counting && top === "skills") {
      const domains = Object.entries(kb.domains);
      return finish({
        intent: "count:skills",
        paragraphs: [w.text("countSkills", { count: kb.skills.length, domains: domains.length })],
        bullets: domains.map(([key, label]) => `${label} · ${kb.skills.filter((skill) => skill.domain === key).length}`),
        links: [{ label: w.label("skills"), href: kb.links.skills, kind: "internal" }],
        suggestions: [w.suggest("techProjects", { tech: "Flutter" }), w.suggest("count")]
      }, greet);
    }
    if (counting && top === "articles") {
      return finish({
        intent: "count:articles",
        paragraphs: [w.text("countArticles", { count: kb.articles.length })],
        links: kb.articles.map((article) => ({ label: article.title, href: article.url, kind: article.url.startsWith("/") ? "internal" : "external" })),
        suggestions: [w.suggest("best")]
      }, greet);
    }
    if (counting && !filterCount && top === "projects") return finish(countAllAnswer(kb, w), greet);
    const combined = (counting && filterCount > 0) || (attributes.length > 0 && (top === "projects" || filterCount > attributes.length)) || (categories.length > 0 && (techs.length > 0 || orgs.length > 0));
    if (combined && (!top || ["projects", "skills", "services", "achievement", "results", "experience"].includes(top))) {
      return finish(filterAnswer(kb, w, filters, counting), greet);
    }
  }

  // Suite de la conversation : « et le lien ? », « quelle stack ? » après un projet
  const followUp = FOLLOW_UP.some((phrase) => find(words, phrase.words) >= 0);
  if (!projects.length && context.project && (aspects.length || followUp) && !techs.length && !categories.length && !orgs.length) {
    const generic = top && !["results", "skills", "projects", "contact"].includes(top) && !aspects.length;
    if (!generic) projects = [context.project];
  }

  // « Et le lien ? » sans projet en tête : on demande lequel, en proposant ceux de la liste
  const pointed = aspects.find((aspect): aspect is "link" | "code" | "role" => aspect === "link" || aspect === "code" || aspect === "role");
  if (!projects.length && pointed && !techs.length && !categories.length && !orgs.length && (!top || top === "projects")) {
    const candidates = (context.list?.length ? context.list : orderProjects(kb, kb.projects.map((project) => project.id))).slice(0, 3);
    const key = { link: "projectLink", code: "projectCode", role: "projectRole" }[pointed];
    return finish({
      intent: "clarify",
      paragraphs: [w.text("clarify")],
      suggestions: candidates.map((id) => w.suggest(key, { short: index.projects.get(id)!.short }))
    });
  }

  if (projects.length) return finish(projectAnswer(kb, w, index.projects.get(projects[0])!, aspects), greet);
  if (orgs.length && top !== "contact") return finish(orgAnswer(kb, w, index.orgs.get(orgs[0])!), greet);
  if (techs.length && (!top || ["projects", "skills", "experience", "services", "results"].includes(top))) {
    return finish(techAnswer(kb, w, techs), greet);
  }
  // « Je veux recruter un dev Flutter » : la disponibilité, puis les projets qui le montrent
  if (techs.length && (top === "availability" || top === "pitch")) {
    const first = intentAnswer(kb, w, top, analysis, context)!;
    const extra = techAnswer(kb, w, techs);
    return finish(
      {
        ...extra,
        intent: `${first.intent}+${extra.intent}`,
        paragraphs: [...first.paragraphs, ...extra.paragraphs],
        bullets: first.bullets,
        links: dedupe([...(first.links ?? []), ...(extra.links ?? [])]),
        suggestions: [...first.suggestions.slice(0, 1), ...extra.suggestions.slice(0, 1)]
      },
      greet
    );
  }
  if (categories.length && (!top || ["projects", "services", "skills"].includes(top))) {
    const only = search(contentWords(analysis), index).filter((id) => index.projects.get(id)?.category === categories[0]);
    return finish(categoryAnswer(kb, w, categories[0], top !== "projects", only), greet);
  }

  if (substantive.length) {
    const first = intentAnswer(kb, w, substantive[0][0], analysis, context)!;
    const second = substantive[1];
    // Deux questions en une : « Est-il disponible et quel est son email ? »
    const firstWords = analysis.usedBy.get(substantive[0][0]) ?? new Set<number>();
    const ownWords = [...(analysis.usedBy.get(second?.[0]) ?? [])].some((i) => !firstWords.has(i));
    if (second && ownWords && second[1] >= Math.max(1, substantive[0][1] * 0.6) && !["more", "recall", "forget"].includes(second[0]) && !first.projects) {
      const extra = intentAnswer(kb, w, second[0], analysis, context);
      if (extra && !extra.projects) {
        return finish(
          {
            ...first,
            intent: `${first.intent}+${extra.intent}`,
            paragraphs: [...first.paragraphs, ...extra.paragraphs],
            bullets: [...(first.bullets ?? []), ...(extra.bullets ?? [])],
            links: dedupe([...(first.links ?? []), ...(extra.links ?? [])]),
            suggestions: first.suggestions.filter((suggestion) => !extra.suggestions.includes(suggestion)).slice(0, 2)
          },
          greet
        );
      }
    }
    return finish(first, greet);
  }

  // « React Native » : la recherche trouverait les projets React, qui ne répondent pas à la question
  const shadowed = Object.entries(NOT_BEFORE).some(([word, next]) => words.some((item, i) => item === word && next.includes(words[i + 1])));
  const found = shadowed ? [] : search(contentWords(analysis), index);
  // « Tu connais Kotlin ? » : une technologie absente du portfolio, plutôt qu'une intention devinée
  const unknown = unknownTerm(question, analysis);
  const unknownAnswer = (): Draft => ({
    intent: "tech:unknown",
    paragraphs: [w.text("techUnknown", { term: unknown ?? "" })],
    links: contactLinks(kb, w, false).slice(0, 2),
    suggestions: [w.suggest("skills"), w.suggest("best")]
  });
  if (unknown && !found.length) return finish(unknownAnswer(), greet);

  // Aucune règle : le classifieur devine l'intention à partir d'exemples
  const guesses = classify(question).filter((guess) => CLASSIFIED.has(guess.intent));
  const [best, runnerUp] = guesses;
  const confident = best && best.score >= 0.42 && best.score - (runnerUp?.score ?? 0) >= 0.06;
  if (confident && (!found.length || best.score >= 0.55)) {
    const intent = best.intent as Intent;
    const trace = [w.label(`topic_${intent}`)];
    if (intent === "recall") return finish({ ...recallAnswer(kb, w, visitor, [...asked]), trace });
    if (intent !== "forget") {
      const draft = intentAnswer(kb, w, intent, analysis, context);
      if (draft) return finish({ ...draft, intent: `${draft.intent}:guess`, trace: SMALL_TALK.has(intent) ? undefined : trace });
    }
  }
  if (found.length) return finish(listProjects(kb, w, w.text("searchHit"), found, "search"), greet);
  // Une intuition, sans certitude : on propose les interprétations possibles
  const options = guesses.filter((guess) => guess.score >= 0.26 && INTENT_SUGGESTION[guess.intent]).slice(0, 3);
  if (options.length) {
    return finish({ intent: "didyoumean", paragraphs: [w.text("didYouMean")], suggestions: options.map((guess) => w.suggest(INTENT_SUGGESTION[guess.intent])) }, greet);
  }
  if (ranked.length) return finish(intentAnswer(kb, w, ranked[0][0], analysis, context)!);
  return finish(fallback(kb, w));
}
