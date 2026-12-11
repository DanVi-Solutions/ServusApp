import { PrivacyPolicyView } from "@/features/legal/components/PrivacyPolicyView";

export const metadata = {
  title: "Política de Privacidade",
  description:
    "Quais dados o Servus guarda, para que são usados, quem pode vê-los e como pedir a correção ou a exclusão.",
};

export default function PrivacyPolicyPage() {
  return <PrivacyPolicyView />;
}
