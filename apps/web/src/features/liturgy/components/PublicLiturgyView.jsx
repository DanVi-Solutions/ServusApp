"use client";

import Link from "next/link";
import styles from "./PublicLiturgyView.module.css";

export function PublicLiturgyView() {
  return (
    <div className={styles.shell}>
      <div className={styles.container}>
        <header className={styles.topBar}>
          <div className={styles.brandGroup}>
            <h1 className={styles.title}>Liturgia ao Vivo</h1>
            <p className={styles.subtitle}>Acesso restrito a espectadores autorizados</p>
          </div>
          <Link href="/" className={styles.backLink}>
            Entrar no Servus
          </Link>
        </header>

        <div className={styles.emptyCard}>
          <p style={{ margin: "0 0 16px" }}>
            O modo espectador da liturgia está disponível apenas para pessoas
            autorizadas pelos desenvolvedores ou pela liderança geral.
          </p>
          <Link href="/" className={styles.backLink}>
            Fazer login para acessar
          </Link>
        </div>
      </div>
    </div>
  );
}
