import { DevicesView } from "@/features/devices/components/DevicesView";

export const instant = false;

export const metadata = {
  title: "Meus dispositivos",
};

export default function DevicesPage() {
  return <DevicesView />;
}
