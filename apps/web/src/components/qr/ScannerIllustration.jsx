"use client";

import { useMemo } from "react";
import { generateQrMatrix } from "@/lib/qrCode";
import styles from "./QrScannerSheet.module.css";

const ILLUSTRATION_QR_TEXT = "SERVUS";

function qrPathOf(matrix) {
  return matrix.modules
    .flatMap((row, y) =>
      row.map((isDark, x) => (isDark ? `M${x} ${y}h1v1h-1z` : "")),
    )
    .join("");
}

export function ScannerIllustration() {
  const matrix = useMemo(() => generateQrMatrix(ILLUSTRATION_QR_TEXT), []);
  const path = useMemo(() => qrPathOf(matrix), [matrix]);

  return (
    <div className={styles.scanStage} aria-hidden="true">
      <svg
        viewBox={`0 0 ${matrix.size} ${matrix.size}`}
        className={styles.scanStageQr}
        shapeRendering="crispEdges"
      >
        <path d={path} fill="currentColor" />
      </svg>
      <span className={`${styles.scanCorner} ${styles.scanCornerTopStart}`} />
      <span className={`${styles.scanCorner} ${styles.scanCornerTopEnd}`} />
      <span
        className={`${styles.scanCorner} ${styles.scanCornerBottomStart}`}
      />
      <span className={`${styles.scanCorner} ${styles.scanCornerBottomEnd}`} />
      <span className={styles.scanLine} />
    </div>
  );
}
