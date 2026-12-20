import type { Metadata } from "next";
import PostingFlow from "./posting-flow";

export const metadata: Metadata = { title: "Compare an internship" };

export default function PostingPage() {
  return <PostingFlow />;
}
