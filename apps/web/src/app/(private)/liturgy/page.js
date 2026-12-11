import { Suspense } from "react";
import { LiturgyView } from "@/features/liturgy/components/LiturgyView";

export const instant = false;

export const metadata = {
  title: "Liturgia",
};

export default function LiturgyPage() {
  return (
    <Suspense fallback={<div style={{ padding: 24 }}>Carregando liturgia...</div>}>
      <LiturgyView />
    </Suspense>
  );
}
