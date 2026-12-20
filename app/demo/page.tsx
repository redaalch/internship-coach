import type { Metadata } from "next";
import GuidedDemo from "./guided-demo";

export const metadata: Metadata = { title: "Demo with sample data" };

export default function DemoPage() {
  return <GuidedDemo />;
}
