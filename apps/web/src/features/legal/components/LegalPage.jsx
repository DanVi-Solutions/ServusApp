import Image from "next/image";
import Link from "next/link";
import { ChevronLeftIcon } from "@/components/ui/icons";
import {
  CONTACT_EMAIL,
  LEGAL_DOCUMENTS,
} from "@/features/legal/legalDocuments";
import styles from "./LegalPage.module.css";

export function LegalPage({
  href,
  eyebrow,
  title,
  intro,
  updatedAt,
  children,
}) {
  return (
    <div className={styles.page}>
      <header className={styles.topbar}>
        <div className={styles.topbarInner}>
          <Link
            href="/"
            className={styles.brandLink}
            aria-label="Voltar ao início"
          >
            <Image
              src="/brand/servusLogo-dark.svg"
              alt="Servus"
              width={539}
              height={120}
              className={`${styles.brandLogo} ${styles.brandLogoLight}`}
            />
            <Image
              src="/brand/servusLogo.svg"
              alt="Servus"
              width={539}
              height={120}
              className={`${styles.brandLogo} ${styles.brandLogoDark}`}
            />
          </Link>

          <Link href="/" className={styles.backLink}>
            <ChevronLeftIcon className={styles.backIcon} />
            <span>Voltar ao início</span>
          </Link>
        </div>
      </header>

      <main className={styles.main}>
        <article className={styles.article}>
          <header className={styles.hero}>
            <p className={styles.eyebrow}>{eyebrow}</p>
            <h1 className={styles.title}>{title}</h1>
            <p className={styles.subtitle}>{intro}</p>
            <p className={styles.meta}>Última atualização: {updatedAt}</p>
          </header>

          {children}
        </article>
      </main>

      <footer className={styles.footer}>
        <div className={styles.footerInner}>
          <p>© 2026 Servus</p>
          <nav aria-label="Documentos legais" className={styles.footerNav}>
            {LEGAL_DOCUMENTS.map((document) => (
              <Link
                key={document.href}
                href={document.href}
                aria-current={document.href === href ? "page" : undefined}
                className={styles.footerLink}
              >
                {document.label}
              </Link>
            ))}
          </nav>
        </div>
      </footer>
    </div>
  );
}

export function LegalSection({ title, badge, children }) {
  return (
    <section
      className={badge ? `${styles.card} ${styles.calloutCard}` : styles.card}
    >
      {badge && <span className={styles.calloutBadge}>{badge}</span>}
      <h2 className={styles.sectionTitle}>{title}</h2>
      {children}
    </section>
  );
}

export function LegalParagraph({ children }) {
  return <p className={styles.paragraph}>{children}</p>;
}

export function LegalList({ children }) {
  return <ul className={styles.list}>{children}</ul>;
}

export function ExternalLink({ href, children }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={styles.externalLink}
    >
      {children}
    </a>
  );
}

export function InternalLink({ href, children }) {
  return (
    <Link href={href} className={styles.externalLink}>
      {children}
    </Link>
  );
}

export function ContactEmail() {
  return (
    <a href={`mailto:${CONTACT_EMAIL}`} className={styles.externalLink}>
      {CONTACT_EMAIL}
    </a>
  );
}
