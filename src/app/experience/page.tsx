import type { Metadata } from "next";
import ExperienceFlow from "./experience-flow";

export const metadata: Metadata = { title: "Your experience" };

export default function ExperiencePage() {
  return <ExperienceFlow />;
}
