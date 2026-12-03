import { Award } from "lucide-react";

export default function FeaturedListingBadge() {
  return (
    <span
      className="absolute top-3 left-3 z-20 inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-mono font-bold uppercase tracking-wide shadow-md"
      style={{
        background: "var(--marigold)",
        color: "var(--ink)",
        border: "1px solid var(--ink)",
        borderRadius: 999,
      }}
    >
      <Award size={13} aria-hidden="true" /> Featured
    </span>
  );
}
