import Link from "next/link";

export default function Wordmark({ size = "text-xl" }: { size?: string }) {
  return (
    <Link href="/" aria-label="Code Fixer, home" className={`display ${size} text-hazard`}>
      <span className="skew">CodeFixer</span>
    </Link>
  );
}
