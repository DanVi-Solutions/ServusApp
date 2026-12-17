import { Suspense } from "react";
import { LiturgyView } from "@/features/liturgy/components/LiturgyView";

export const instant = false;

export const metadata = {
  title: "Programação",
};

export default function LiturgyPage() {
  return (
    <Suspense fallback={null}>
      <LiturgyView />
    </Suspense>
  );
}
