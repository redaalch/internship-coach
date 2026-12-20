import type { Metadata } from "next";
import SavedMatrix from "../saved-matrix";

export const metadata: Metadata = { title: "Compare saved roles" };

export default async function CompareSavedPage({ searchParams }: { searchParams: Promise<{ left?: string | string[]; right?: string | string[] }> }) {
  const { left, right } = await searchParams;
  const first = typeof left === "string" ? left : "";
  const second = typeof right === "string" ? right : "";
  return <SavedMatrix key={first + ":" + second} left={first} right={second} />;
}
