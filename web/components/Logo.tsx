import Link from "next/link";

export function LogoMark({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 30 30" aria-hidden="true">
      <path d="M15 2 27 9v12l-12 7-12-7V9z" fill="var(--green)" />
      <path d="M12 12a3.2 3.2 0 1 1 4.4 3c-.8.3-1.4 1-1.4 1.8V18" fill="none" stroke="var(--on-green)" strokeWidth="2" strokeLinecap="round" />
      <circle cx="15" cy="21.2" r="1.2" fill="var(--on-green)" />
    </svg>
  );
}

export function Logo({ size = 30, fontSize = 22 }: { size?: number; fontSize?: number }) {
  return (
    <Link href="/" style={{ display: "inline-flex", alignItems: "center", gap: 10, fontWeight: 700, fontSize, minHeight: 44 }}>
      <LogoMark size={size} />
      Socramatic
    </Link>
  );
}
