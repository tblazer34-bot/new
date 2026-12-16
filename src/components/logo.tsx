import logo from "@/assets/saffar-group-logo.jpeg.asset.json";

export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 font-display text-lg font-bold ${className}`}>
      <img
        src={logo.url}
        alt="Saffar Group"
        width={36}
        height={36}
        className="h-9 w-9 shrink-0 rounded-full"
      />
      Stockroom
    </span>
  );
}
