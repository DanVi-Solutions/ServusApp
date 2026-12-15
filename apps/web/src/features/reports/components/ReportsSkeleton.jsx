import {
  Skeleton,
  SkeletonRegion,
  SkeletonRow,
  SkeletonStack,
  TONE,
  repeat,
} from "@/components/ui/Skeleton";
import styles from "./ReportsView.module.css";

const BAR_HEIGHTS = ["38%", "72%", "55%", "64%", "48%", "82%"];

function KpiSkeleton({ isDark }) {
  const tone = isDark ? TONE.INVERSE : undefined;
  return (
    <article
      className={`${styles.kpiCard} ${isDark ? styles.kpiCardDark : ""}`}
      aria-hidden="true"
    >
      <SkeletonStack gap="14px">
        <SkeletonRow spread>
          <Skeleton tone={tone} width={130} height={12} />
          <Skeleton tone={tone} width={30} height={30} radius={9} />
        </SkeletonRow>
        <Skeleton tone={tone} width={76} height={32} radius={8} />
        <Skeleton tone={tone} width="84%" height={10} />
      </SkeletonStack>
    </article>
  );
}

export function ReportsSkeleton() {
  return (
    <SkeletonRegion label="Carregando indicadores de liderança" gap="1.15rem">
      <section className={styles.kpiGrid}>
        <KpiSkeleton isDark />
        <KpiSkeleton />
        <KpiSkeleton />
        <KpiSkeleton />
      </section>

      <section className={styles.panelCard} aria-hidden="true">
        <SkeletonStack gap="14px">
          <Skeleton width={180} height={16} />
          <div className={styles.alertsGrid}>
            {repeat(3).map((idx) => (
              <Skeleton key={idx} height={74} radius={12} />
            ))}
          </div>
        </SkeletonStack>
      </section>

      <div className={styles.analyticsGrid} aria-hidden="true">
        <section className={styles.panelCard}>
          <SkeletonStack gap="20px">
            <SkeletonRow spread>
              <Skeleton width={160} height={16} />
              <Skeleton width={180} height={28} radius={8} />
            </SkeletonRow>
            <SkeletonRow gap="10%" className={styles.skeletonBars}>
              {BAR_HEIGHTS.map((height, idx) => (
                <Skeleton key={idx} width={34} height={height} radius={8} />
              ))}
            </SkeletonRow>
          </SkeletonStack>
        </section>

        <section className={styles.panelCard}>
          <ReportsListSkeleton />
        </section>
      </div>

      <section className={styles.panelCard} aria-hidden="true">
        <SkeletonStack gap="12px">
          <Skeleton width={210} height={16} />
          {repeat(4).map((idx) => (
            <Skeleton key={idx} height={42} radius={10} />
          ))}
        </SkeletonStack>
      </section>
    </SkeletonRegion>
  );
}

export function ReportsListSkeleton() {
  return (
    <SkeletonStack gap="16px">
      <Skeleton width={180} height={16} />
      {repeat(4).map((index) => (
        <SkeletonStack key={index} gap="8px">
          <SkeletonRow spread>
            <Skeleton width={130} height={12} />
            <Skeleton width={64} height={10} />
          </SkeletonRow>
          <Skeleton height={7} radius={999} />
        </SkeletonStack>
      ))}
    </SkeletonStack>
  );
}
