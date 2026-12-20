import type { Metadata } from "next";
import PrepareFlow from "./prepare-flow";

export const metadata: Metadata = { title: "Prepare my CV for this internship" };

export default function PreparePage() {
  return <PrepareFlow />;
}
