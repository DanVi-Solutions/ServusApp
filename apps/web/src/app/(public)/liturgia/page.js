import { Suspense } from "react";
import { PublicLiturgyView } from "@/features/liturgy/components/PublicLiturgyView";

export const instant = false;

export const metadata = {
  title: "Liturgia ao Vivo",
  description: "Acompanhe os blocos do culto e o timer em tempo real.",
};

export default function PublicLiturgyPage() {
  return (
    <Suspense fallback={<div style={{ minHeight: "100dvh", padding: 24 }}>Carregando liturgia...</div>}>
      <PublicLiturgyView />
    </Suspense>
  );
}
