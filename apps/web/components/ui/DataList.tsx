import { useId, type ReactNode } from "react";

export interface DataListColumn<T> {
  key: string;
  label: string;
  align?: "left" | "right";
  isRowHeader?: boolean;
  render: (row: T) => ReactNode;
}

export interface DataListProps<T> {
  caption: string;
  captionHidden?: boolean;
  columns: DataListColumn<T>[];
  rows: T[];
  getRowKey: (row: T) => string;
  emptyState?: ReactNode;
  className?: string;
}

export function DataList<T>({
  caption,
  captionHidden = false,
  columns,
  rows,
  getRowKey,
  emptyState,
  className = "",
}: DataListProps<T>) {
  const captionId = useId();

  if (rows.length === 0 && emptyState) {
    return <div className={className}>{emptyState}</div>;
  }

  return (
    <div
      className={["ui-datalist-wrapper", className].filter(Boolean).join(" ")}
      tabIndex={0}
      role="region"
      aria-labelledby={captionId}
    >
      <table className="ui-datalist-table">
        <caption
          id={captionId}
          className={
            captionHidden
              ? "sr-only"
              : "px-4 py-3 text-left text-base leading-6 font-semibold text-navy border-b border-border"
          }
        >
          {caption}
        </caption>
        <thead>
          <tr>
            {columns.map((col) => (
              <th
                key={col.key}
                scope="col"
                data-align={col.align ?? "left"}
              >
                {col.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={getRowKey(row)}>
              {columns.map((col) =>
                col.isRowHeader ? (
                  <th
                    key={col.key}
                    scope="row"
                    data-align={col.align ?? "left"}
                  >
                    {col.render(row)}
                  </th>
                ) : (
                  <td
                    key={col.key}
                    data-label={col.label}
                    data-align={col.align ?? "left"}
                  >
                    {col.render(row)}
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
