import { experienceMethods, restoreExperience, type ActivityInput, type ExperienceMethod, type ExperienceEntry } from "./cv/experience.ts";
import type { PostingSource, PostingReview } from "./postings/posting.ts";

export type CvDetails = { name?: string; contact?: string; education?: string };
export const decisionActions = ["Prepare application", "Ask the employer", "Set aside", "Decide later"] as const;
export type RoleDecision = { action: typeof decisionActions[number]; reason: string; question: string };

export const postingKey = "internship-coach.posting.v1";
export const preparationPostingKey = "internship-coach.preparation-posting.v1";
export const preparationExperienceKey = "internship-coach.preparation-experience.v1";
export const preparationInputKey = "internship-coach.preparation-inputs.v1";
const memory = new Map<string, unknown>();

function readSlot(key: string) {
  if (memory.has(key)) return memory.get(key);
  return JSON.parse(window.sessionStorage.getItem(key) ?? "null");
}

// When storage fills up, later routes in this tab must see the newest edits.
export function writeSession(key: string, value: ExperienceSession | PostingSession | PreparationInputs) {
  try {
    window.sessionStorage.setItem(key, JSON.stringify(value));
    memory.delete(key);
    return true;
  } catch {
    memory.set(key, value);
    return false;
  }
}

export type PostingMethod = "link" | "paste";
export type PostingDraft = { source: PostingSource; review: PostingReview; confirmed?: PostingReview; decision?: RoleDecision; suggestions?: "gemini" | "unavailable" };
export type PostingSession = { method: PostingMethod; url: string; text: string; useAI?: boolean; draft?: PostingDraft };
export type PreparationInputs = {
  postingMethod: PostingMethod;
  experienceMethod: ExperienceMethod | "confirmed";
  url: string;
  postingText: string;
  activity: string;
  cvText: string;
};

export const emptyPosting: PostingSession = { method: "link", url: "", text: "" };

export type ExperienceSession = {
  method: ExperienceMethod;
  inputs: Record<"manual" | "paste", string>;
  entries: ExperienceEntry[];
  confirmed: ExperienceEntry[];
  hasChanges: boolean;
  aiStructure: boolean;
  cvDetails?: CvDetails;
  activity?: ActivityInput;
};

export const experienceKey = "internship-coach.experience.v1";
export const emptyExperience: ExperienceSession = {
  method: "manual", inputs: { manual: "", paste: "" }, entries: [], confirmed: [], hasChanges: false, aiStructure: false,
};

export function readPostingSession(key = postingKey): PostingSession {
  try {
    const value = readSlot(key);
    if (value && (value.method === "link" || value.method === "paste")
      && typeof value.url === "string" && typeof value.text === "string") return value;
  } catch {
    // A blocked or unreadable storage slot leaves the flow available in memory.
  }
  return emptyPosting;
}

export function readExperienceSession(key = experienceKey): ExperienceSession {
  try {
    const stored = readSlot(key);
    if (stored && experienceMethods.includes(stored.method)
      && typeof stored.inputs?.manual === "string" && typeof stored.inputs?.paste === "string"
      && Array.isArray(stored.entries) && Array.isArray(stored.confirmed)) {
      const entries: ExperienceEntry[] = stored.entries.map(restoreExperience);
      const confirmed: ExperienceEntry[] = stored.confirmed.map(restoreExperience);
      return {
        ...stored,
        entries: entries.filter(entry => entry.sections.length),
        confirmed: confirmed.filter(entry => entry.sections.length),
        aiStructure: stored.aiStructure === true,
      };
    }
  } catch {
    // A blocked or unreadable session slot still allows editing on the page.
  }
  return emptyExperience;
}

export function readPreparationInputs(): PreparationInputs | undefined {
  try {
    const input = readSlot(preparationInputKey);
    if ((input?.postingMethod === "link" || input?.postingMethod === "paste")
      && (input.experienceMethod === "confirmed" || experienceMethods.includes(input.experienceMethod))
      && ["url", "postingText", "activity", "cvText"].every(key => typeof input[key] === "string")) return input;
  } catch {
    // This tab can still prepare a CV if it cannot restore its inputs.
  }
}
