import {
  Skeleton,
  SkeletonRegion,
  SkeletonRow,
  SkeletonStack,
  TONE,
  repeat,
} from "@/components/ui/Skeleton";
import styles from "./MonthlyScheduleView.module.css";

export function ScheduleSkeleton() {
  return (
    <SkeletonRegion label="Carregando escalas">
      {repeat(3).map((index) => (
        <article key={index} className={styles.eventCard} aria-hidden="true">
          <div className={styles.eventHeader}>
            <div className={styles.eventDateTile}>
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
              <Skeleton width={170} height={18} />
              <Skeleton width={130} height={11} />
            </SkeletonStack>
          </div>
          <Skeleton height={70} radius={16} />
          <SkeletonRow end gap="10px">
            <Skeleton width={110} height={40} radius={999} />
          </SkeletonRow>
        </article>
      ))}
    </SkeletonRegion>
  );
}
