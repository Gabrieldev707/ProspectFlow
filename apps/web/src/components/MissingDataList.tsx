interface MissingDataListProps {
  items: string[];
  emptyLabel?: string;
}

export function MissingDataList({
  items,
  emptyLabel = "Nenhum dado essencial ausente"
}: MissingDataListProps) {
  if (items.length === 0) return <p className="muted small">{emptyLabel}</p>;

  return (
    <ul className="missing-data-list" aria-label="Dados ausentes">
      {items.map((item) => <li key={item}>{item}</li>)}
    </ul>
  );
}
