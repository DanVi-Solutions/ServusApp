# Frontend

The web application lives in `apps/web` and is built with **Next.js 16 (App Router)**, **React 19**, **CSS Modules**, and PWA support.

## Route Structure

Routes are divided using Next.js App Router route groups:

- **`(public)/`**: Login page, public **Annual Agenda** (`/agenda-anual`), and legal pages (Privacy Policy and Terms of Use).
- **`(private)/`**: Authenticated workspace including monthly schedules, `devices/`, `profile/`, `settings/`, ministries, availability, demands, songs, reports, and notifications.

## Feature Modules

The frontend is structured into **17 feature modules**:

`agenda`, `auth`, `availability`, `demands`, `devices`, `exports`, `legal`, `ministries`, `notifications`, `onboarding`, `participants`, `profile`, `recurring-events`, `reports`, `schedules`, `settings`, and `songs`.

Shared cross-feature building blocks live in:

- **`components/qr/`**: Reusable QR code scanner and renderer components.
- **`components/ui/`**: Core interface primitives (buttons, modals, `FormDrawer.module.css` standardized across schedules, agenda, participants, ministries, recurring events, and demands, `88dvh` bottom sheets on mobile, and multi-schedule icons in `icons.jsx`), alongside `WorkspaceRightDrawerHost.jsx` in `components/layout/`.
- **`reports/`**: Consumes the real `/reports` API directly (replacing legacy `mockReportsData.js`) for leadership metrics and 12-month history.
- **`apiClient.js`**: HTTP client wrapper managing Bearer tokens, automatic refresh rotation, and error handling.
- **`roles.js`**: Client-side role hierarchy and permission helpers.

## QR Code Scanning & Camera Policy

- QR code reading supports **both device login (`SERVUS:LOGIN:`) and attendance check-in (`SERVUS:CI:`)**.
- Uses the native browser **`BarcodeDetector`** API when available, falling back automatically to **`jsqr` (`^1.4.0`)** for broad device compatibility.
- Served with `Permissions-Policy: camera=(self)` so only the Servus origin may request camera access.

## Visual Design System

- **Typography**: `Outfit` for headings and interface copy paired with `Geist Mono` for credential codes, timestamps, and metrics.
- **Theme**: Cool light slate (`#eef2f8` surface / `#111827` primary text) alongside dark-mode workspace styling.
- **Mobile ergonomics**: Modals and action drawers adapt into **`88dvh` bottom sheets** on small screens.
- **Interactive polish**:
  - `ScheduleTeam.jsx` leverages **View Transitions** when updating team roster states.
  - `successCelebration.js` provides subtle visual feedback after key confirmations.
