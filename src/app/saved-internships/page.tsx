import type { Metadata } from "next";
import SavedList from "./saved-list";

export const metadata: Metadata = { title: "Saved internships" };

export default function SavedInternshipsPage() {
  return <SavedList />;
}
