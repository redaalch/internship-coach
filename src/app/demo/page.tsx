import type { Metadata } from "next";
import GuidedDemo from "../../features/demo/guided-demo";

export const metadata: Metadata = { title: "Demo with sample data" };

export default function DemoPage() {
  return <GuidedDemo />;
}
