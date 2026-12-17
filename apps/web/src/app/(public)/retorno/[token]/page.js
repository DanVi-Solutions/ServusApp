import { ReturnScreenView } from "@/features/liturgy/components/ReturnScreenView";

export const instant = false;

export const metadata = {
  title: "Tela de retorno",
  description: "Programação do culto em tempo real para o retorno do palco.",
  robots: { index: false, follow: false },
};

export default async function ReturnScreenPage({ params }) {
  const { token } = await params;
  return <ReturnScreenView token={token} />;
}
