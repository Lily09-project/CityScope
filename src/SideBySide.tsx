import type { ReactNode } from "react";

export const letter = (i: number) => String.fromCharCode(65 + i);
/** One column per candidate, so the same row can be read across. */
export function SideBySide({
  label,
  corner,
  heads,
  rows,
}: {
  label: string;
  corner: string;
  heads: ReactNode[];
  rows: [string, ReactNode[]][];
}) {
  return (
    <div className="sideBySide" role="region" aria-label={label} tabIndex={0}>
      <table>
        <thead>
          <tr>
            <th scope="col">{corner}</th>
            {heads.map((head, i) => (
              <th scope="col" key={i}>
                <b>{letter(i)}</b> {head}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([name, cells]) => (
            <tr key={name}>
              <th scope="row">{name}</th>
              {cells.map((cell, i) => (
                <td key={i}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
