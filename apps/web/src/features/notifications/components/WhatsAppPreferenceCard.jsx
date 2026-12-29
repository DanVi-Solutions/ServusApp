"use client";

import { useId, useState } from "react";
import { MessageCircleIcon } from "@/components/ui/icons";
import { useToast } from "@/components/ui/ToastProvider";
import { updateProfileRequest } from "@/features/profile/services/profileService";
import styles from "./WhatsAppPreferenceCard.module.css";

export function WhatsAppPreferenceCard({ currentUser, onUpdated }) {
  const toast = useToast();
  const headingId = useId();
  const switchId = useId();
  const [isSaving, setIsSaving] = useState(false);

  const enabled =
    typeof currentUser?.whatsappNotificationsEnabled === "boolean"
      ? currentUser.whatsappNotificationsEnabled
      : true;

  const handleToggle = async (event) => {
    if (isSaving) return;
    const nextValue = event.currentTarget.checked;
    setIsSaving(true);
    const result = await updateProfileRequest({
      whatsappNotificationsEnabled: nextValue,
    });
    setIsSaving(false);

    if (!result.ok || !result.data) {
      toast.error(
        result.error ||
          "Não foi possível atualizar sua preferência de WhatsApp.",
      );
      return;
    }

    onUpdated?.(result.data);
    toast.success(
      nextValue
        ? "Avisos pelo WhatsApp ativados para a sua conta."
        : "Avisos pelo WhatsApp silenciados para a sua conta.",
    );
  };

  return (
    <section className={styles.card} aria-labelledby={headingId}>
      <div className={styles.header}>
        <div>
          <h2 id={headingId} className={styles.title}>
            Avisos pelo WhatsApp
          </h2>
          <p className={styles.subtitle}>
            Receba escalas, lembretes, alterações e pedidos de troca no seu
            WhatsApp, quando habilitado pela igreja e pelo seu ministério.
          </p>
        </div>
      </div>

      <div className={styles.optionRow}>
        <span className={styles.optionIcon} aria-hidden="true">
          <MessageCircleIcon />
        </span>
        <span className={styles.optionText}>
          <label htmlFor={switchId} className={styles.optionTitle}>
            Receber mensagens no WhatsApp
          </label>
        </span>
        <input
          id={switchId}
          type="checkbox"
          role="switch"
          checked={enabled}
          disabled={isSaving}
          className={styles.switchInput}
          onChange={handleToggle}
        />
      </div>
    </section>
  );
}
