interface DataSourceBadgeProps {
  source: string | null;
}

export function DataSourceBadge({ source }: DataSourceBadgeProps) {
  const normalized = source?.toLowerCase();
  const label = normalized === "google"
    ? "Google Places"
    : normalized === "mock"
      ? "Demonstração"
      : source ?? "Fonte não informada";
  return <span className="badge badge-gray">{label}</span>;
}
