import type { Metadata } from "next";
import SavedDetail from "../saved-detail";

export const metadata: Metadata = { title: "Saved internship" };

export default async function SavedInternshipPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <SavedDetail key={id} id={id} />;
}
