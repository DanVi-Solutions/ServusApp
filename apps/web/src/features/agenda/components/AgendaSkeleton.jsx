import {
  Skeleton,
  SkeletonRegion,
  SkeletonRow,
  SkeletonStack,
  TONE,
  repeat,
} from "@/components/ui/Skeleton";
import styles from "./AgendaView.module.css";

export function AgendaSkeleton() {
  return (
    <SkeletonRegion label="Carregando a agenda" gap="1.25rem">
      <div className={styles.toolbar} aria-hidden="true">
        <SkeletonRow gap="10px">
          <Skeleton width="min(100%, 420px)" height={42} radius={10} />
          <Skeleton width={150} height={42} radius={10} />
          <Skeleton width={170} height={42} radius={10} />
        </SkeletonRow>
      </div>
      <SkeletonRow spread>
        <Skeleton width={180} height={18} />
        <Skeleton width={72} height={34} radius={10} />
      </SkeletonRow>
      {repeat(3).map((index) => (
        <article key={index} className={styles.agendaCard} aria-hidden="true">
          <div className={styles.cardHeader}>
            <div className={styles.dateTile}>
              <SkeletonStack gap="6px" className={styles.skeletonDate}>
                <Skeleton
                  tone={TONE.INVERSE}
                  width={28}
                  height={22}
                  radius={6}
                />
                <Skeleton tone={TONE.INVERSE} width={24} height={8} />
              </SkeletonStack>
            </div>
            <SkeletonStack gap="9px">
              <Skeleton width={190} height={18} />
              <Skeleton width={120} height={11} />
            </SkeletonStack>
          </div>
          <SkeletonRow gap="8px">
            <Skeleton width={70} height={24} radius={999} />
            <Skeleton width={84} height={24} radius={999} />
          </SkeletonRow>
        </article>
      ))}
    </SkeletonRegion>
  );
}
