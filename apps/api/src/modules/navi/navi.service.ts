import { prisma } from "../../config/database";
import type { RequestActor } from "../../types/auth";
import { classifyNaviQuestion } from "./navi.classifier";
import {
  intentsForRole,
  routeForRole,
  type NaviIntentDefinition,
  type NaviRole,
} from "./navi.intents";
import type { NaviResolveInput } from "./navi.schema";

export type NaviOutcome = "NAVIGATE" | "CLARIFY" | "ROLE_BLOCKED" | "FALLBACK";

export interface NaviSuggestion {
  intentCode: string;
  label: string;
  route: string;
}

function roleOf(actor: RequestActor): NaviRole {
  return actor.role as NaviRole;
}

function suggestion(intent: NaviIntentDefinition, role: NaviRole): NaviSuggestion | null {
  const route = routeForRole(intent, role);
  return route ? { intentCode: intent.code, label: intent.label, route } : null;
}

function defaultSuggestions(role: NaviRole) {
  return intentsForRole(role)
    .slice(0, 4)
    .map((intent) => suggestion(intent, role))
    .filter((value): value is NaviSuggestion => Boolean(value));
}

function candidateSuggestions(role: NaviRole, intents: NaviIntentDefinition[]) {
  return intents
    .map((intent) => suggestion(intent, role))
    .filter((value): value is NaviSuggestion => Boolean(value))
    .slice(0, 4);
}

async function writeNaviAudit(
  actor: RequestActor,
  input: NaviResolveInput,
  result: {
    outcome: NaviOutcome;
    intentCode: string | null;
    confidence: number;
    route: string | null;
    knownTokenRatio: number;
  },
) {
  await prisma.auditEvent.create({
    data: {
      actorId: actor.id,
      action: "NAVI_INTENT_RESOLVED",
      entityType: "NaviInteraction",
      entityId: actor.id,
      metadata: {
        role: actor.role,
        outcome: result.outcome,
        intentCode: result.intentCode,
        confidence: result.confidence,
        knownTokenRatio: result.knownTokenRatio,
        route: result.route,
        currentRoute: input.currentRoute ?? null,
        questionLength: input.question.length,
        rawQuestionStored: false,
      },
    },
  });
}

export async function resolveNaviQuestion(actor: RequestActor, input: NaviResolveInput) {
  const role = roleOf(actor);
  const ranked = classifyNaviQuestion(input.question);
  const top = ranked[0];
  const topAllowed = ranked.filter((candidate) => candidate.intent.allowedRoles.includes(role));
  const bestAllowed = topAllowed[0];
  const secondAllowed = topAllowed[1];

  let outcome: NaviOutcome = "FALLBACK";
  let intentCode: string | null = null;
  let label: string | null = null;
  let route: string | null = null;
  let confidence = top?.confidence ?? 0;
  let knownTokenRatio = top?.knownTokenRatio ?? 0;
  let message = "我暂时无法确定你要打开哪个功能，可以从下面的常用入口中选择。";
  let suggestions = defaultSuggestions(role);

  if (
    top &&
    top.knownTokenRatio >= 0.2 &&
    top.confidence >= 0.18 &&
    !top.intent.allowedRoles.includes(role)
  ) {
    outcome = "ROLE_BLOCKED";
    intentCode = top.intent.code;
    label = top.intent.label;
    message = `当前账号角色无权进入“${top.intent.label}”。Navi 不会绕过 DormFix 的角色权限。`;
  } else if (bestAllowed && bestAllowed.knownTokenRatio >= 0.18 && bestAllowed.confidence >= 0.22) {
    const closeSecond =
      secondAllowed &&
      secondAllowed.confidence >= 0.1 &&
      bestAllowed.confidence - secondAllowed.confidence < 0.055;

    if (closeSecond) {
      outcome = "CLARIFY";
      confidence = bestAllowed.confidence;
      knownTokenRatio = bestAllowed.knownTokenRatio;
      message = "我识别到多个可能的功能，请选择你真正想进入的页面。";
      suggestions = candidateSuggestions(
        role,
        topAllowed.slice(0, 4).map((candidate) => candidate.intent),
      );
    } else {
      const resolvedRoute = routeForRole(bestAllowed.intent, role);
      if (resolvedRoute) {
        outcome = "NAVIGATE";
        intentCode = bestAllowed.intent.code;
        label = bestAllowed.intent.label;
        route = resolvedRoute;
        confidence = bestAllowed.confidence;
        knownTokenRatio = bestAllowed.knownTokenRatio;
        message = `我建议打开“${bestAllowed.intent.label}”。请由用户确认后再跳转。`;
        suggestions = [];
      }
    }
  }

  const result = {
    outcome,
    intent: intentCode
      ? {
          code: intentCode,
          label,
          confidence,
        }
      : null,
    target: route
      ? {
          route,
          label,
        }
      : null,
    suggestions,
    requiresUserConfirmation: outcome === "NAVIGATE",
    model: {
      name: "DormFix Local Navi Intent Classifier",
      version: "LOCAL_NB_V1",
      knownTokenRatio,
    },
    safety: {
      routeWhitelistApplied: true,
      businessWriteToolsAvailable: false,
      rawQuestionStored: false,
    },
    message,
  };

  await writeNaviAudit(actor, input, {
    outcome,
    intentCode,
    confidence,
    route,
    knownTokenRatio,
  });

  return result;
}

export function listNaviCapabilities(actor: RequestActor) {
  const role = roleOf(actor);
  return {
    role,
    model: "LOCAL_NB_V1",
    capabilities: intentsForRole(role)
      .map((intent) => suggestion(intent, role))
      .filter((value): value is NaviSuggestion => Boolean(value)),
    restrictions: [
      "Navi can classify navigation intent and recommend a whitelisted page.",
      "Navi cannot create or modify maintenance requests.",
      "Navi cannot assign workers or alter priorities.",
      "Navi cannot update repair status or complete administrator verification.",
      "Navigation requires an explicit user action in the frontend.",
    ],
  };
}
