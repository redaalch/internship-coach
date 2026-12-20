import type { Project } from "../model.ts";
import fixture from "./cv-builder.json" with { type: "json" };

export { fixture };
export type Template = "Classic" | "Studio" | "Column";
export const sections = ["Education", "Projects", "Experience", "Skills"] as const;
export type Section = typeof sections[number];
export type Panel = Section | "Profile";
export type Entry = { title: string; dates: string; text: string };
export type Profile = { name: string; role: string; location: string; email: string; summary: string; languages: string };
export type DocumentData = Record<Section, Entry[]> & { Profile: Profile };
export type Options = { detailed: string; shorter: string };
export type Suggestion = {
  section: Section; index: number; original: string; request: string; options: Options;
};
export type BuilderState = {
  data: DocumentData;
  template: Template;
  panel: Panel;
  selected: Record<Section, number>;
  sample: boolean;
  previous?: { panel: Panel; selected: Record<Section, number>; data: DocumentData; suggestion?: Suggestion; field?: string };
  revisit?: Suggestion;
};

export const empty: Entry = { title: "", text: "", dates: "" };

// The supplied preview starts before the Film Club line has been written.
// Neither a design tool nor a quantity is assumed for that project.
function sampleData(): DocumentData {
  return {
    Profile: {
      name: fixture.name, role: "Communication student", location: fixture.location,
      email: "salma.idrissi@example.com", languages: "Arabic, French and English",
      summary: "I design posters and publications for student groups. I’m looking for a graphic design internship where I can work on campaigns for arts and cultural events.",
    },
    Education: [{
      title: fixture.education, dates: fixture.dates,
      text: fixture.school + " · Expected graduation in June 2027",
    }],
    Projects: [
      { title: fixture.project.title, dates: String(fixture.project.year), text: "" },
      { title: "Campus arts guide", dates: "2026",
        text: "Designed an eight-page guide to student exhibitions. Built a grid in InDesign to keep dates, venues and artist credits easy to find." },
    ],
    Experience: [
      { title: "Layout volunteer · Student magazine", dates: "2025 – 2026",
        text: "Laid out photo essays and interviews for three issues. Worked with editors to fit captions and pull quotes around the photographs." },
      { title: "Exhibition assistant · Spring design show", dates: "2025",
        text: "Created directional signs and gallery labels for a student show. Checked the printed signs in the venue before opening day." },
    ],
    Skills: [
      { ...empty, title: "Design", text: "Typography, page layout, print production, visual identity" },
      { ...empty, title: "Tools", text: "Adobe InDesign, Illustrator" },
    ],
  };
}

export function newCV(sample = true): BuilderState {
  const data = sample ? sampleData() : {
    Profile: { name: "", role: "", email: "", location: "", summary: "", languages: "" },
    Education: [empty], Projects: [empty], Experience: [empty], Skills: [empty],
  };
  return {
    data, template: fixture.exampleTemplate as Template, panel: sample ? "Projects" : "Profile", sample,
    selected: { Education: 0, Projects: 0, Experience: 0, Skills: 0 },
  };
}

export function changePanel(state: BuilderState, data: DocumentData, field?: string, suggestion?: Suggestion): BuilderState {
  const { panel, previous } = state;
  // Group consecutive keystrokes in a field into one undoable change.
  const sameField = field && previous?.panel === panel && previous.field === field;
  return { ...state, data, revisit: undefined, previous: sameField ? previous : { panel, selected: state.selected, data: state.data, field, suggestion } };
}

export function undo(state: BuilderState): BuilderState {
  if (!state.previous) return state;
  const { data, panel, selected, suggestion } = state.previous;
  return { ...state, data, panel, selected, previous: undefined, revisit: suggestion };
}

export function editEntry(state: BuilderState, section: Section, index: number, patch: Partial<Entry>, suggestion?: Suggestion) {
  const items = state.data[section].map((item, i) => i === index ? { ...item, ...patch } : item);
  const field = suggestion ? undefined : index + "-" + Object.keys(patch)[0];
  return changePanel({ ...state, panel: section }, { ...state.data, [section]: items }, field, suggestion);
}

export function transferProject(current: BuilderState | undefined, project: Project, sample: boolean): BuilderState {
  const state = current ?? newCV(sample);
  const first = state.data.Projects[0];
  const entry = { title: project.title, text: project.text, dates: sample ? String(fixture.project.year) : "" };
  const replace = !first || !Object.values(first).some(Boolean)
    || (sample && state.sample && first.title === fixture.project.title && !first.text.trim() && first.dates === entry.dates);
  const Projects = [entry, ...state.data.Projects.slice(replace ? 1 : 0)];
  const data = { ...state.data, Projects };
  const editor: BuilderState = { ...state, panel: "Projects" };
  const result = current ? changePanel(editor, data) : { ...editor, data };
  return { ...result, selected: { ...state.selected, Projects: 0 } };
}

export function isPosterLine(section: Section, entry: Entry) {
  if (section !== "Projects") return false;
  const line = entry.text.trim().replace(/\s+/g, " ");
  return /^(?:I )?(?:made|created|designed|illustrated) posters for movie nights(?: at (?:our|the) film club)?\.?$/i.test(line)
    && (/\bfilm club\b/i.test(line) || /^film club(?: posters)?$/i.test(entry.title.trim()));
}

// This offline demo deliberately recognizes only explicit, positive statements.
// It never concatenates a request or an unrecognized fact into a CV.
export function suggest(section: Section, entry: Entry, request: string): Options | string {
  const original = entry.text.trim();
  if (!original) return "Write a line about your work first.";
  const input = request.trim().replace(/\s+/g, " ");
  if (!input) return "Tell us what you’d like to change.";
  if (isPosterLine(section, entry)) {
    const example = fixture.project;
    if (input === example.studentRequest) {
      return { detailed: example.detailed, shorter: example.shorter };
    }
    const facts = /^I (?:made|created|designed) (one|two|three|four|five|six|seven|eight|nine|ten|[1-9]\d{0,2})(?: posters?)? (?:in|using|with) (Figma|Canva|Illustrator|Photoshop|InDesign)\.?$/i.exec(input);
    if (facts) {
      const count = facts[1].toLowerCase();
      const noun = count === "one" || count === "1" ? "poster" : "posters";
      return {
        detailed: `Designed ${count} ${noun} in ${facts[2]} to promote the film club’s movie nights.`,
        shorter: `Designed ${count} film club ${noun} in ${facts[2]}.`,
      };
    }
    return "How many posters did you make, and which tool did you use? Try “I made [number] in [tool].” You can also edit the line yourself.";
  }
  if (/\b(?:short\w*|concise|trim|brief|tighten|simplif\w*|summari[sz]\w*|clearer)\b/i.test(input)) {
    const shorter = original.split(/(?<=[.!?])\s+|\n/)[0];
    if (shorter !== original) return { detailed: original, shorter };
  }
  return "This demo can shorten a longer description. Add a sentence about your work or edit this line by hand.";
}
