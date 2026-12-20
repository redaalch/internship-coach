"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  applyStructureMove, buildStructureSnapshot, readStructureMoves, type StructureInput, type StructureMove,
} from "../../lib/cv/cv-structure";
import type { CvSection } from "../../lib/cv/cv-sections";
import type { ExperienceEntry } from "../../lib/cv/experience";
import styles from "./experience.module.css";

type Snapshot = ReturnType<typeof buildStructureSnapshot>;
type Checked = { snapshot: Snapshot; sections: CvSection[]; moves: StructureMove[] };

export default function CvStructureReview({ entry, onChecked, onChange }: {
  entry: ExperienceEntry;
  onChecked: () => void;
  onChange: (sections: CvSection[]) => void;
}) {
  const id = useId();
  const checking = useRef<AbortController | null>(null);
  const statusRef = useRef<HTMLParagraphElement>(null);
  const [loading, setLoading] = useState(false);
  const [checked, setChecked] = useState<Checked>();
  const [status, setStatus] = useState("");

  useEffect(() => () => checking.current?.abort(), []);

  const check = useCallback(async (mode: StructureInput["mode"]) => {
    if (checking.current) return;
    const snapshot = buildStructureSnapshot(entry, mode);
    if (!snapshot.input.candidates.length) {
      if (mode === "structure") setStatus("There are no fields ready for a structure check.");
      return;
    }

    const controller = new AbortController();
    checking.current = controller;
    setLoading(true);
    setStatus("Checking CV structure…");
    setChecked(undefined);
    if (!entry.aiStructureChecked) onChecked();
    try {
      const response = await fetch("/api/cv-structure", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({ consent: true, input: snapshot.input }),
      });
      const moves = response.ok ? readStructureMoves(await response.json(), snapshot.input) : undefined;
      if (controller.signal.aborted) return;
      if (moves) setChecked({ snapshot, sections: entry.sections, moves });
      setStatus(moves ? (moves.length ? "Review the suggested moves below." : "Gemini found no clear moves in the fields it checked.")
        : "Gemini is unavailable. Keep reviewing below or try the check again.");
    } catch {
      if (!controller.signal.aborted) setStatus("Gemini is unavailable. Keep reviewing below or try the check again.");
    } finally {
      if (checking.current === controller) {
        checking.current = null;
        setLoading(false);
      }
    }
  }, [entry, onChecked]);

  useEffect(() => {
    if (entry.aiStructureChecked) return;
    const timer = window.setTimeout(() => void check("unsorted"), 0);
    return () => window.clearTimeout(timer);
  }, [check, entry.aiStructureChecked]);

  const current = checked?.sections === entry.sections ? checked : undefined;
  function apply(move: StructureMove) {
    if (!current) return;
    const next = applyStructureMove(entry.sections, current.snapshot, move);
    if (!next) return;
    setChecked({ ...current, sections: next, moves: current.moves.filter(item => item !== move) });
    setStatus("Suggestion applied.");
    onChange(next);
    requestAnimationFrame(() => statusRef.current?.focus());
  }

  return (
    <section className={styles.structureReview} aria-labelledby={id + "-title"}>
      <h2 id={id + "-title"}>AI structure review</h2>
      <button type="button" className={styles.outline} disabled={loading} onClick={() => void check("structure")}>
        Check CV structure
      </button>
      <p ref={statusRef} tabIndex={-1} role="status" className={styles.status}>
        {checked && !current ? "The draft changed. Check again for updated suggestions." : status}
      </p>
      {!!current?.moves.length && (
        <ul className={styles.structureMoves}>
          {current.moves.map((move, index) => {
            const source = current.snapshot.candidates.get(move.item);
            const target = current.snapshot.destinations.get(move.destination);
            if (!source || !target) return null;
            const moveId = id + "-move-" + index;
            return (
              <li key={move.item}>
                <p id={moveId}>Move to <strong dir="auto">{target.label}</strong></p>
                <blockquote dir="auto">{source.item.wording}</blockquote>
                <div className={styles.actions}>
                  <button type="button" className={styles.textButton} aria-describedby={moveId}
                    onClick={() => apply(move)}>Apply suggestion</button>
                  <button type="button" className={styles.textButton} aria-describedby={moveId} onClick={() => {
                    setChecked({ ...current, moves: current.moves.filter(item => item !== move) });
                    setStatus("Suggestion dismissed.");
                    requestAnimationFrame(() => statusRef.current?.focus());
                  }}>Dismiss</button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
