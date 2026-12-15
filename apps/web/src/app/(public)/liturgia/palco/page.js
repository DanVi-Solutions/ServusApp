import { Suspense } from "react";
import { StageLiturgyView } from "@/features/liturgy/components/StageLiturgyView";

export const instant = false;

export const metadata = {
  title: "Tela do Palco · Liturgia",
  description: "Monitor de retorno do palco com bloco atual, timer e relógio.",
};

export default function StageLiturgyPage() {
  return (
    <Suspense
      fallback={
        <div style={{ minHeight: "100dvh", backgroundColor: "#000000" }} />
      }
    >
      <StageLiturgyView />
    </Suspense>
  );
}
