import Link from "next/link";

export default function Wordmark({ size = "text-xl" }: { size?: string }) {
  return (
    <Link href="/" aria-label="Sandbox Forge, home" className={`display ${size} text-hazard`}>
      <span className="skew">SandboxForge</span>
    </Link>
  );
}
