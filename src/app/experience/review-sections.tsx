"use client";

import { useEffect, useId, useRef } from "react";
import { entryLabel, sectionGroups, type CvEntryKind } from "../../lib/cv/cv-entry-groups";
import {
  contributionSection, hasCvText, moveSectionItem, sectionItemDetail, sectionKey, sectionTitles,
  type CvSection, type SectionItem, type SectionKind,
} from "../../lib/cv/cv-sections";
import { attributions, MAX_EXPERIENCE_LENGTH, type Attribution } from "../../lib/cv/experience";
import styles from "./experience.module.css";

const labels: Record<CvEntryKind, { title: string; field: string }> = {
  role: { title: "Role", field: "Role, employer and dates" },
  project: { title: "Project", field: "Project details" },
  study: { title: "Education entry", field: "Program, school and dates" },
  skill: { title: "Skill group", field: "Skills" },
  activity: { title: "Activity", field: "Activity details" },
};

const detailLabels: Record<NonNullable<SectionItem["detail"]>, string> = {
  technologies: "Technologies",
  recognition: "Recognition",
  activityReferences: "Activity references",
  roleContext: "Role context",
};

function detailFor(kind: SectionKind, item: SectionItem) {
  return item.detail ?? (!item.entry ? sectionItemDetail(kind, item.wording) : undefined);
}

function detailsBelowTitle(item: SectionItem, title: string) {
  const [first, ...rest] = item.wording.split("\n");
  if (item.entry === "skill" && first.startsWith(title)) {
    return [first.slice(title.length).replace(/^\s*[:：]\s*/u, ""), ...rest].join("\n").trim();
  }
  return first.replace(/^#{2,6}\s+/u, "") === title ? rest.join("\n") : item.wording;
}

function destinations(sections: CvSection[]) {
  const existing = sections.filter(section => section.kind !== "unsorted");
  const defaults = (Object.keys(sectionTitles) as SectionKind[])
    .filter(kind => kind !== "unsorted" && !existing.some(section => section.kind === kind))
    .map(kind => ({ kind, title: sectionTitles[kind] }));
  return [...existing, ...defaults];
}

export default function ReviewSections({ sections, onChange }: {
  sections: CvSection[];
  onChange?: (next: CvSection[]) => void;
}) {
  const id = useId();
  const pendingFocus = useRef<string>(null);

  useEffect(() => {
    if (!pendingFocus.current) return;
    const target = document.getElementById(pendingFocus.current);
    const disclosure = target?.closest("details");
    if (disclosure) disclosure.open = true;
    target?.focus();
    pendingFocus.current = null;
  }, [sections]);

  const options = onChange ? destinations(sections) : [];
  return (
    <div className={styles.sections}>
      {sections.map((section, sectionIndex) => {
        const key = sectionKey(section);
        const sectionId = id + "-" + key;
        function changeItems(items: SectionItem[]) {
          onChange?.(sections.map((entry, i) => i === sectionIndex ? { ...entry, items } : entry));
        }

        function editItem(item: SectionItem, index: number) {
          const itemId = sectionId + "-" + index;
          const detail = detailFor(section.kind, item);
          const tagged = item.attribution !== undefined && !detail;
          const lines = item.wording.split("\n");
          const contributions = tagged ? lines.filter(hasCvText) : [];
          const multiline = contributions.length > 1;
          const field = item.entry ? labels[item.entry].field : detail ? detailLabels[detail] : tagged ? "Contribution" : "Wording";
          function change(next: SectionItem) {
            changeItems(section.items.map((value, i) => i === index ? next : value));
          }
          return (
            <div className={styles.sectionItem} key={index}>
              <div className={styles.field}>
                <label htmlFor={"wording-" + itemId}>{field}</label>
                <textarea id={"wording-" + itemId} dir="auto" value={item.wording}
                  className={item.entry ? styles.entryWording : styles.reviewWording}
                  rows={Math.max(item.entry ? 2 : multiline ? 5 : 3, Math.min(8, lines.length))}
                  maxLength={MAX_EXPERIENCE_LENGTH}
                  onChange={event => change({ ...item, ...(detail ? { detail } : {}), wording: event.target.value })} />
              </div>
              {tagged && (
                <div className={styles.field}>
                  <label htmlFor={"attribution-" + itemId}>Who did the work?</label>
                  <select id={"attribution-" + itemId} value={item.attribution}
                    onChange={event => change({ ...item, attribution: event.target.value as Attribution })}>
                    {Object.entries(attributions).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </div>
              )}
              {multiline && (
                <button type="button" className={styles.textButton} onClick={() => {
                  pendingFocus.current = "wording-" + sectionId + "-" + (index + 1);
                  changeItems([
                    ...section.items.slice(0, index),
                    ...contributions.map(wording => ({ ...item, wording })),
                    ...section.items.slice(index + 1),
                  ]);
                }}>Split contribution</button>
              )}
              {!tagged && !item.entry && !detail && contributionSection(section.kind) && (
                <button type="button" className={styles.textButton} onClick={() => {
                  pendingFocus.current = "attribution-" + itemId;
                  change({ ...item, attribution: "unclear" });
                }}>Mark as a contribution</button>
              )}
              {section.kind === "unsorted" && (
                <div className={styles.field}>
                  <label htmlFor={"move-" + itemId}>Move to section</label>
                  <select id={"move-" + itemId} value="" onChange={event => {
                    const target = options.find(option => sectionKey(option) === event.target.value);
                    if (!target) return;
                    pendingFocus.current = id + "-" + sectionKey(target);
                    onChange?.(moveSectionItem(sections, sectionIndex, index, target));
                  }}>
                    <option value="">Choose a section</option>
                    {options.map(option => <option key={sectionKey(option)} value={sectionKey(option)}>{option.title}</option>)}
                  </select>
                </div>
              )}
            </div>
          );
        }

        function addContribution(index: number) {
          pendingFocus.current = "wording-" + sectionId + "-" + index;
          changeItems([...section.items.slice(0, index), { wording: "", attribution: "unclear" }, ...section.items.slice(index)]);
        }

        const groups = sectionGroups(section.items);
        return (
          <details className={styles.cvSection} key={key} name={id} open={sectionIndex === 0}>
            <summary className={styles.sectionHeader} id={sectionId}>
              <h3 dir="auto">{section.title}</h3>
            </summary>
            <div className={styles.sectionBody}>
              {onChange && section.kind === "unsorted" && <p className={styles.hint}>Check this wording and move it to a section if it belongs there.</p>}
              {groups.map(({ heading, start, items }) => {
                const firstItem = heading ? start + 1 : start;
                const title = heading && (entryLabel(heading) || labels[heading.entry].title);
                const headingId = sectionId + "-group-" + start;
                const details = heading && title ? detailsBelowTitle(heading, title) : "";
                return (
                  <div key={start} className={heading ? styles.entryGroup : styles.entryItems}
                    role={heading ? "group" : undefined} aria-labelledby={heading ? headingId : undefined}>
                    {heading && <h4 id={headingId} dir="auto">{title}</h4>}
                    {onChange ? (
                      <>
                        {heading && editItem(heading, start)}
                        {items.map((item, index) => editItem(item, firstItem + index))}
                        {contributionSection(section.kind) && (heading || groups.length === 1) && (
                          <button type="button" className={styles.textButton}
                            onClick={() => addContribution(firstItem + items.length)}>Add a contribution</button>
                        )}
                      </>
                    ) : (
                      <>
                        {details && <p className={styles.entryDetails} dir="auto">{details}</p>}
                        {items.length > 0 && <ul className={styles.confirmedList}>
                          {items.map((item, index) => {
                            const detail = detailFor(section.kind, item);
                            const label = detail ? detailLabels[detail] : item.attribution && attributions[item.attribution];
                            return (
                              <li key={index}>
                                {label && <strong>{label}</strong>}
                                <p dir="auto">{item.wording}</p>
                              </li>
                            );
                          })}
                        </ul>}
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </details>
        );
      })}
    </div>
  );
}
