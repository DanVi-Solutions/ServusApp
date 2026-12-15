import styles from "./QuickActions.module.css";

export function QuickActions({ className = "", children, ...props }) {
  return (
    <div {...props} className={`${styles.quickActions} ${className}`}>
      {children}
    </div>
  );
}
