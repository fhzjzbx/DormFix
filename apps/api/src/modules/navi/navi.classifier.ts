import { NAVI_INTENTS, type NaviIntentDefinition } from "./navi.intents";

export interface NaviClassificationCandidate {
  intent: NaviIntentDefinition;
  confidence: number;
  knownTokenRatio: number;
  score: number;
}

interface TrainedClass {
  intent: NaviIntentDefinition;
  documentCount: number;
  tokenCounts: Map<string, number>;
  tokenTotal: number;
}

interface Model {
  classes: TrainedClass[];
  vocabulary: Set<string>;
  totalDocuments: number;
}

function normalize(value: string) {
  return value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenize(value: string) {
  const text = normalize(value);
  const tokens: string[] = [];

  for (const match of text.matchAll(/[a-z0-9]+/g)) {
    tokens.push(match[0]);
  }

  for (const match of text.matchAll(/[\u3400-\u9fff]+/g)) {
    const segment = match[0];
    if (segment.length === 1) {
      tokens.push(segment);
    } else {
      for (let index = 0; index < segment.length - 1; index += 1) {
        tokens.push(segment.slice(index, index + 2));
      }
    }
  }

  return tokens;
}

function buildModel(): Model {
  const vocabulary = new Set<string>();
  let totalDocuments = 0;

  const classes = NAVI_INTENTS.map((intent) => {
    const tokenCounts = new Map<string, number>();
    for (const example of intent.examples) {
      totalDocuments += 1;
      for (const token of tokenize(example)) {
        vocabulary.add(token);
        tokenCounts.set(token, (tokenCounts.get(token) ?? 0) + 1);
      }
    }

    return {
      intent,
      documentCount: intent.examples.length,
      tokenCounts,
      tokenTotal: [...tokenCounts.values()].reduce((sum, count) => sum + count, 0),
    };
  });

  return { classes, vocabulary, totalDocuments };
}

const MODEL = buildModel();

function keywordBoost(question: string, intent: NaviIntentDefinition) {
  const normalized = normalize(question);
  let boost = 0;
  for (const keyword of intent.keywords) {
    const needle = normalize(keyword);
    if (needle && normalized.includes(needle)) {
      boost += needle.length >= 4 ? 1.15 : 0.8;
    }
  }
  return Math.min(boost, 3.5);
}

function softmax(values: number[]) {
  const max = Math.max(...values);
  const exp = values.map((value) => Math.exp(value - max));
  const sum = exp.reduce((left, right) => left + right, 0) || 1;
  return exp.map((value) => value / sum);
}

export function classifyNaviQuestion(question: string): NaviClassificationCandidate[] {
  const tokens = tokenize(question);
  const knownTokens = tokens.filter((token) => MODEL.vocabulary.has(token));
  const knownTokenRatio = tokens.length === 0 ? 0 : knownTokens.length / tokens.length;
  const vocabularySize = Math.max(1, MODEL.vocabulary.size);

  const rawScores = MODEL.classes.map((trained) => {
    const prior = Math.log(trained.documentCount / MODEL.totalDocuments);
    let score = prior;

    for (const token of tokens) {
      const count = trained.tokenCounts.get(token) ?? 0;
      score += Math.log((count + 1) / (trained.tokenTotal + vocabularySize));
    }

    score += keywordBoost(question, trained.intent);
    return score;
  });

  const probabilities = softmax(rawScores);
  const candidates = MODEL.classes.map((trained, index) => {
    const probability = probabilities[index] ?? 0;
    const evidenceFactor = Math.min(1, 0.25 + knownTokenRatio * 0.9);
    return {
      intent: trained.intent,
      confidence: Number((probability * evidenceFactor).toFixed(4)),
      knownTokenRatio: Number(knownTokenRatio.toFixed(4)),
      score: Number(rawScores[index]?.toFixed(4) ?? 0),
    };
  });

  return candidates.sort((left, right) => right.confidence - left.confidence);
}
