import type { Metadata } from "next";
import ComparisonFlow from "./comparison-flow";

export const metadata: Metadata = { title: "Compare requirements" };

export default function ComparisonPage() {
  return <ComparisonFlow />;
}
