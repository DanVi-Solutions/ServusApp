"use client";

import { useCallback, useEffect, useRef } from "react";
import { QrScannerSheet } from "@/components/qr/QrScannerSheet";
import { checkInToSchedule } from "@/features/schedules/services/schedulesService";
import { isServusCheckInQr } from "@/lib/deviceCamera";

export function CheckInScannerModal({ attendance, onClose, onSuccess }) {
  const attendanceRef = useRef(attendance);

  useEffect(() => {
    if (attendance) attendanceRef.current = attendance;
  }, [attendance]);

  const handleDetected = useCallback(
    async (rawCode) => {
      const target = attendanceRef.current;
      const res = await checkInToSchedule(target.assignmentId, rawCode);
      if (!res.ok) {
        return {
          error:
            res.error ||
            "Não foi possível validar o check-in com este QR Code.",
        };
      }
      onSuccess?.(target);
      return null;
    },
    [onSuccess],
  );

  return (
    <QrScannerSheet
      open={Boolean(attendance)}
      title="Fazer check-in"
      subtitle={attendance ? `${attendance.title} · ${attendance.time}` : ""}
      introTitle="Prepare a câmera"
      introText="Aponte o celular para o QR Code da igreja."
      scanHint="Aponte para o QR Code da igreja."
      busyLabel="Validando QR Code..."
      desktopMessage="O check-in é feito lendo o QR Code da igreja com a câmera do celular."
      acceptsCode={isServusCheckInQr}
      invalidCodeMessage="Esse não é o QR Code do check-in. Procure o cartaz do Servus na igreja."
      successFeedback={
        attendance && {
          variant: "qr",
          label: "Check-in feito",
          caption: `${attendance.title} · ${attendance.time}`,
        }
      }
      onDetected={handleDetected}
      onClose={onClose}
    />
  );
}
