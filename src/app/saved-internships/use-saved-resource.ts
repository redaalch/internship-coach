"use client";

import { useEffect, useState } from "react";
import { savedRequest, SavedRequestError } from "../../lib/saved/saved-internship-client.ts";

type Resource<T> = { kind: "loading" } | { kind: "sign-in" } | { kind: "ready"; value: T }
  | { kind: "error"; message: string; status: number };

export function useSavedResource<T>(path: string) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<Resource<T>>({ kind: "loading" });

  useEffect(() => {
    const request = new AbortController();
    savedRequest<T>(path, { signal: request.signal }).then(value => {
      if (!request.signal.aborted) setState({ kind: "ready", value });
    }, (error: SavedRequestError) => {
      if (request.signal.aborted) return;
      setState(error.status === 401 ? { kind: "sign-in" } : { kind: "error", message: error.message, status: error.status });
    });
    return () => request.abort();
  }, [path, attempt]);

  useEffect(() => {
    function restore(event: PageTransitionEvent) {
      if (event.persisted) {
        setState({ kind: "loading" });
        setAttempt(value => value + 1);
      }
    }
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
  }, []);

  function reload() {
    setState({ kind: "loading" });
    setAttempt(value => value + 1);
  }
  function replace(value: T) {
    setState({ kind: "ready", value });
  }
  return { state, reload, replace };
}
