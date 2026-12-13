/*
 * Classifieur d'intentions léger, entraîné dans le navigateur au premier appel
 * sur quelques centaines d'exemples FR / EN (quelques millisecondes).
 * Il complète les règles du moteur : il reconnaît les formulations qu'aucune règle ne couvre.
 *
 * Représentation : TF-IDF sur les mots, les paires de mots et les trigrammes de lettres
 * (ces derniers tolèrent fautes et variantes : « dispos », « disponnible »).
 * Décision : plus proches voisins (similarité cosinus), moyenne des deux meilleurs exemples par intention.
 */

const EXAMPLES: Record<string, string[]> = {
  greeting: [
    "wesh", "salam", "hola", "bjr",
    "bonjour", "salut à toi", "coucou", "bonsoir", "hello there", "hi there", "hey", "good evening", "yo",
    "salut l'assistant", "bonjour comment allez vous", "hello how are you", "ça va ?", "how is it going"
  ],
  thanks: [
    "merci beaucoup", "merci pour l'info", "super merci", "c'est noté merci", "thanks a lot", "thank you so much",
    "cool thanks", "parfait merci bien", "nickel", "great, thanks", "très clair merci", "that helps"
  ],
  bye: [
    "au revoir", "à plus tard", "bonne journée", "bonne soirée", "ciao", "goodbye", "see you later",
    "bye bye", "have a nice day", "je dois y aller", "i have to go", "à bientôt"
  ],
  bot: [
    "tu es une intelligence artificielle ?", "c'est un robot qui répond ?", "je parle à un humain ?", "es tu chatgpt",
    "comment tu marches", "qui t'a programmé", "tu utilises quel modèle", "am i talking to a real person",
    "are you chatgpt", "who built you", "what model are you", "how were you made", "tu es vraiment hors ligne ?",
    "est ce que mes questions sont enregistrées", "do you store my questions", "tu es intelligent ?"
  ],
  help: [
    "que peux tu me dire", "qu'est ce que je peux te demander", "aide moi à utiliser ce chat", "par quoi commencer",
    "donne moi des idées de questions", "what should i ask", "what can i ask you", "give me some ideas",
    "how do i use this", "je ne sais pas quoi demander", "i don't know what to ask", "tu sais répondre à quoi"
  ],
  about: [
    "qui est ce développeur", "présente moi ibrahim", "parle moi de lui", "c'est qui ce gars", "il fait quoi dans la vie",
    "décris son profil", "résume son profil", "who is this developer", "tell me about him", "introduce ibrahim",
    "what does he do for a living", "describe his profile", "give me a summary of his profile", "qui se cache derrière ce site"
  ],
  pitch: [
    "pourquoi devrais je le choisir", "qu'est ce qui le rend unique", "ses points forts", "pourquoi lui plutôt qu'un autre",
    "convaincs moi", "qu'apporte t il de plus", "why should i pick him", "what makes him stand out", "convince me",
    "what are his strengths", "what is his added value", "pourquoi l'engager", "en quoi est il meilleur"
  ],
  availability: [
    "est il libre en ce moment", "il cherche du travail ?", "il est ouvert aux propositions", "peut il démarrer bientôt",
    "il accepte des missions", "is he looking for a job", "is he open to offers", "can he start soon",
    "is he free right now", "would he take a contract", "il est en poste ?", "il prend des freelances",
    "quel type de contrat il cherche", "what kind of contract is he looking for", "is he available for hire"
  ],
  location: [
    "il bosse à distance ?", "travaille t il en remote", "is he based in africa", "peut il venir sur site",
    "il vit où", "dans quel pays il est", "il est de quelle ville", "il peut travailler à distance ?", "il accepte de déménager",
    "where is he from", "which country is he in", "can he work remotely", "would he relocate", "what's his timezone",
    "il est en afrique ?", "quelle est son heure locale"
  ],
  contact: [
    "je voudrais l'appeler", "je veux l’appeler", "j'aimerais discuter avec lui", "i would like to call him", "comment lui envoyer un email",
    "comment je peux lui parler", "je veux lui écrire", "donne moi son mail", "comment le joindre rapidement",
    "son numéro de téléphone", "comment prendre rendez vous", "how can i talk to him", "how do i reach him",
    "give me his email", "i want to message him", "his phone number please", "can we schedule a call",
    "je veux le contacter", "où lui envoyer un message"
  ],
  cv: [
    "je peux avoir son cv", "envoie moi son curriculum", "télécharger le cv", "son cv en pdf", "can i get his resume",
    "download the cv", "send me his resume", "where is his resume", "le cv en anglais", "his resume in english"
  ],
  pricing: [
    "ça coûte combien", "combien ça me coûterait", "what would it cost me", "c’est quoi ses tarifs",
    "c'est cher ?", "combien il prend", "quel budget prévoir", "il facture combien", "ses tarifs journaliers",
    "how much does he charge", "what's his rate", "what budget do i need", "is he expensive", "quelles sont ses prétentions salariales",
    "how much would an app cost", "combien pour une application", "salary expectations"
  ],
  experience: [
    "what's his background", "his professional background", "son parcours professionnel", "ses anciens employeurs", "previous employers",
    "il a travaillé où", "ses expériences professionnelles", "son historique pro", "il a de l'expérience ?",
    "depuis combien de temps il code", "where has he worked", "his work history", "how many years of experience",
    "what jobs has he had", "il a fait des stages ?", "dans quelles boîtes il a bossé", "is he experienced"
  ],
  education: [
    "il a étudié où", "il a étudié quoi", "where did he study", "son cursus universitaire",
    "il a fait quelles études", "il est diplômé ?", "quelle école", "son niveau d'études", "il a une licence ?",
    "what did he study", "does he have a degree", "which university", "where did he go to school", "his academic background",
    "il a des certifications", "any certifications"
  ],
  languages: [
    "il parle quelles langues", "son niveau en anglais", "il est bilingue ?", "il comprend l'anglais",
    "which languages does he speak", "how good is his english", "can he work in english", "does he speak french",
    "on peut échanger en anglais ?"
  ],
  achievement: [
    "il a gagné quelque chose ?", "ses récompenses", "il a remporté un concours", "ses distinctions",
    "has he won anything", "any awards", "did he win a competition", "his achievements", "sa plus grande fierté",
    "le hackathon c'était quoi"
  ],
  results: [
    "il a des résultats concrets ?", "des chiffres à montrer", "quel impact ont eu ses projets", "des preuves de résultats",
    "show me numbers", "what impact did he have", "any measurable results", "his key metrics", "ça a donné quoi",
    "what did his work achieve"
  ],
  services: [
    "what kind of work can you do for my company", "what can he do for my business", "il peut travailler pour mon entreprise", "je cherche quelqu’un pour créer mon site",
    "il peut m'aider pour mon projet ?", "il fait des sites internet", "il développe des applications", "j'ai besoin d'un développeur",
    "vous faites quoi comme prestations", "can he help with my project", "does he build websites", "i need a developer",
    "what services do you offer", "can he build an app for me", "il peut automatiser mon entreprise", "can he automate my business",
    "il gère des campagnes de pub ?"
  ],
  process: [
    "comment se passe une collaboration", "quelles sont les étapes", "comment vous travaillez", "il livre comment",
    "how does a project go", "what are the steps", "how do you work with clients", "what's your workflow",
    "comment se déroule un projet avec lui", "how long does a project take"
  ],
  projects: [
    "montre moi ce qu'il a fait", "ses réalisations", "qu'a t il construit", "des exemples de travaux", "son portfolio",
    "show me his work", "what has he built", "examples of his work", "his best work", "ses projets phares",
    "le projet dont il est le plus fier", "his favorite project", "what is he working on"
  ],
  skills: [
    "ses compétences techniques", "quelles compétences", "technical skills", "his technical abilities", "il connaît quels frameworks",
    "il maîtrise quoi", "il code en quoi", "quelles technos il utilise", "sa stack technique", "ses langages de programmation",
    "what technologies does he use", "what is his tech stack", "which languages does he code in", "what tools does he know",
    "il est fort en quoi", "what is he good at", "frontend ou backend ?"
  ],
  articles: [
    "il écrit des articles ?", "il publie sur linkedin", "son blog", "ses publications", "does he write articles",
    "does he have a blog", "his linkedin posts", "what does he write about", "des choses à lire"
  ],
  joke: [
    "raconte moi une blague", "fais moi rire", "dis un truc drôle", "tell me a joke", "make me laugh", "say something funny",
    "une blague de développeur", "a programming joke"
  ],
  recall: [
    "tu te rappelles de moi", "tu connais mon prénom", "remember my name", "tu as retenu mon nom",
    "tu te souviens de moi", "c'est quoi mon nom", "qui suis je", "tu sais qui je suis", "que retiens tu de moi",
    "do you remember me", "what's my name", "who am i", "what do you know about me", "tu as retenu quoi"
  ]
};

const STOP = new Set(
  (
    "le la les l un une des de du d et a au aux en ce c s t il elle on je j tu vous me m te est es sont ses son sa mon ma mes " +
    "que qu quoi quel quelle quels quelles qui est ce ca cela pour par avec sur dans y lui moi toi peut peux fait faire " +
    "the a an of to is are do does did i you he his her him my your it its s what which who how why when for on in at " +
    "can could would will be been have has had me any some this that with from about please"
  ).split(" ")
);

/**
 * Concepts : des mots différents, en français ou en anglais, pour une même idée.
 * « emploi », « job », « poste » ou « mission » activent tous le concept « job ».
 * « mot* » couvre tous les mots qui commencent ainsi.
 */
const CONCEPTS: Record<string, string> = {
  hello: "bonjour salut hello hi hey coucou bonsoir wesh salam yo hola bjr slt",
  thanks: "merci* thanks thank thx parfait super genial great cool top nickel",
  bye: "revoir bye goodbye prochaine later ciao journee soiree bientot",
  job: "job jobs emploi poste travail boulot taf cdi cdd contrat* contract* mission* freelance* hire hiring embauch* recrut* opportunit* position equipe team",
  avail: "dispo* disponib* available availability libre free commencer start* demarr* rejoindre join soon bientot immediat* hunting",
  place: "pays country ville city habite* live lives living vit vis based remote distance relocat* demenag* afrique africa burkina* ouaga* timezone fuseau coin site",
  contact: "contact* joindre reach mail email e-mail ecrire message* appel* call telephone phone numero whatsapp touch discuter talk rdv rendez",
  money: "prix tarif* cout* coute* cost* price* pricing budget fees fee rate rates salaire salary cher expensive factur* charge paye pay remuneration devis quote",
  edu: "etud* study studied studies diplom* degree ecole school universit* licence bachelor master cursus ingenieur certific* formation academic",
  exp: "experience* parcours carriere career background employeur* employer* entreprise* compan* boite* stage* intern* job vrai",
  lang: "langue* language* anglais english francais french bilingue bilingual fluent couramment parle speak* speaks",
  award: "award* recompens* gagn* won win* concours competition* trophee* hackathon distinction* laureat* prix prize*",
  result: "resultat* result* chiffre* metric* impact preuve* proof* kpi roi performance* numbers avancer",
  build: "creer cree create construire build developp* develop* appli* app apps site* website* boutique shop automatis* automat* besoin need aider help",
  process: "process* etape* step* methode method* workflow deroul* collabor* ensemble together working demarre",
  work: "projet* project* realis* portfolio travaux work built construit exemple* example*",
  skill: "competence* skill* techno* stack langage* framework* outil* tool* maitris* master code coder programm* bon good",
  write: "article* blog* post* publi* ecrit* write* writes lire read linkedin",
  fun: "blague* joke* jokes drole funny rire laugh sourire smile humour amuse* ennuie bored",
  bot: "bot robot ia ai humain human machine chatgpt gpt modele model programme algorithm* intelligence real vrai person personne answering",
  help: "aide help demander ask question* idee* idea*",
  who: "qui who presente* introduc* profil* profile ibrahim dayende decri* describe exactly",
  strength: "pourquoi why distingu* differen* unique fort* strength* atout* meilleur better valeur value choisir choose pick convain* convinc*",
  self: "appelle appel nom prenom name souviens souvenir rappel* remember retenu retiens am"
};

const conceptIndex = (() => {
  const exact = new Map<string, string[]>();
  const prefixes: [string, string][] = [];
  for (const [concept, list] of Object.entries(CONCEPTS)) {
    for (const word of list.split(" ")) {
      if (word.endsWith("*")) prefixes.push([word.slice(0, -1), concept]);
      else exact.set(word, [...(exact.get(word) ?? []), concept]);
    }
  }
  return (word: string) => {
    const found = new Set(exact.get(word) ?? []);
    for (const [prefix, concept] of prefixes) if (word.startsWith(prefix)) found.add(concept);
    return found;
  };
})();

/** Racine approximative : « projets » / « projet », « studied » / « study ». */
const stem = (word: string) => {
  if (word.length <= 4) return word;
  for (const suffix of ["ements", "ement", "ations", "ation", "ings", "ing", "ies", "ed", "es", "er", "s", "e"]) {
    if (word.endsWith(suffix) && word.length - suffix.length >= 4) return word.slice(0, -suffix.length);
  }
  return word;
};

const normalize = (text: string) =>
  text.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

/** Caractéristiques d'un texte : mots, paires de mots et trigrammes de lettres. */
function features(text: string) {
  const words = normalize(text).split(" ").filter(Boolean);
  const out = new Map<string, number>();
  const add = (key: string, weight: number) => out.set(key, (out.get(key) ?? 0) + weight);
  for (const word of words) for (const concept of conceptIndex(word)) add(`k:${concept}`, 1.4);
  const content = words.filter((word) => !STOP.has(word));
  for (const word of content) {
    add(`w:${stem(word)}`, 1);
    const padded = `#${word}#`;
    for (let i = 0; i + 3 <= padded.length; i++) add(`c:${padded.slice(i, i + 3)}`, 0.35);
  }
  for (let i = 0; i + 1 < content.length; i++) add(`b:${content[i]} ${content[i + 1]}`, 0.8);
  return out;
}

type Vector = Map<string, number>;
type Model = { idf: Map<string, number>; examples: { intent: string; vector: Vector }[] };

let model: Model | null = null;

function weigh(raw: Map<string, number>, idf: Map<string, number>): Vector {
  const vector: Vector = new Map();
  let norm = 0;
  for (const [key, count] of raw) {
    const value = (1 + Math.log(count)) * (idf.get(key) ?? 0);
    if (value <= 0) continue;
    vector.set(key, value);
    norm += value * value;
  }
  norm = Math.sqrt(norm) || 1;
  for (const [key, value] of vector) vector.set(key, value / norm);
  return vector;
}

function train(): Model {
  const raw = Object.entries(EXAMPLES).flatMap(([intent, texts]) => texts.map((text) => ({ intent, features: features(text) })));
  const df = new Map<string, number>();
  for (const example of raw) for (const key of example.features.keys()) df.set(key, (df.get(key) ?? 0) + 1);
  const idf = new Map([...df].map(([key, count]) => [key, Math.log((raw.length + 1) / (count + 0.5))]));
  return { idf, examples: raw.map((example) => ({ intent: example.intent, vector: weigh(example.features, idf) })) };
}

const cosine = (a: Vector, b: Vector) => {
  let sum = 0;
  const [small, large] = a.size < b.size ? [a, b] : [b, a];
  for (const [key, value] of small) sum += value * (large.get(key) ?? 0);
  return sum;
};

export type Guess = { intent: string; score: number };

/** Intentions les plus probables, de la meilleure à la moins bonne (score entre 0 et 1). */
export function classify(text: string): Guess[] {
  model ??= train();
  const vector = weigh(features(text), model.idf);
  if (!vector.size) return [];
  const best = new Map<string, number[]>();
  for (const example of model.examples) {
    const score = cosine(vector, example.vector);
    if (score <= 0) continue;
    const list = best.get(example.intent) ?? [];
    list.push(score);
    best.set(example.intent, list);
  }
  return [...best]
    .map(([intent, scores]) => {
      const [first = 0, second = 0] = scores.sort((a, b) => b - a);
      return { intent, score: first * 0.75 + second * 0.25 };
    })
    .sort((a, b) => b.score - a.score);
}
