import type { Metadata } from "next";
import CvPreview from "./cv-preview";

export const metadata: Metadata = { title: "Preview your CV" };

export default function CvPage() {
  return <CvPreview />;
}
