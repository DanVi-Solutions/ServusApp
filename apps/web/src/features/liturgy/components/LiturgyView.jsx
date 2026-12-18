"use client";

import { useSearchParams } from "next/navigation";
import { ProgramHistoryView } from "./ProgramHistoryView";
import { ProgramListView } from "./ProgramListView";
import { ProgramView } from "./ProgramView";

export function LiturgyView() {
  const searchParams = useSearchParams();
  const programId = searchParams.get("programacao");
  if (!programId) return <ProgramListView />;
  if (searchParams.has("historico")) {
    return <ProgramHistoryView key={programId} programId={programId} />;
  }
  return <ProgramView key={programId} programId={programId} />;
}
