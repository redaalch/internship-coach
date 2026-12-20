"use client";

import { useEffect, useState } from "react";
import { readExperienceSession, readPostingSession } from "../lib/guest-session";

export function readWork() {
  return { experience: readExperienceSession(), posting: readPostingSession().draft };
}

export function useConfirmedWork() {
  const [work, setWork] = useState<ReturnType<typeof readWork> | null>(null);
  useEffect(() => {
    function reload() { setWork(readWork()); }
    reload();
    window.addEventListener("pageshow", reload);
    window.addEventListener("storage", reload);
    return () => {
      window.removeEventListener("pageshow", reload);
      window.removeEventListener("storage", reload);
    };
  }, []);
  return work;
}
