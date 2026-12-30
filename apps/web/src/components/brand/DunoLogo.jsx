const DUNO_PURPLE = "#8a4dff";

const LETTERS = [
  "M0 0H472A472 472 0 0 1 472 944H0ZM282 282V662H472A190 190 0 0 0 472 282Z",
  "M1019 0H1300V472A190.5 190.5 0 0 0 1681 472V0H1963V472A472 472 0 0 1 1019 472Z",
  "M2037 944V472A472 472 0 0 1 2981 472V944H2700V472A190.5 190.5 0 0 0 2319 472V944Z",
];

const LETTER_O =
  "M3528 0A472 472 0 0 1 3528 944A472 472 0 0 1 3528 0ZM3528 282A190 190 0 0 0 3528 662A190 190 0 0 0 3528 282Z";

export function DunoLogo({ className }) {
  return (
    <svg
      className={className}
      viewBox="0 0 4000 944"
      role="img"
      aria-label="Duno"
    >
      <g fill="currentColor" fillRule="evenodd">
        {LETTERS.map((path) => (
          <path key={path} d={path} />
        ))}
      </g>
      <path fill={DUNO_PURPLE} fillRule="evenodd" d={LETTER_O} />
    </svg>
  );
}
