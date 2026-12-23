export function PublicPrint({ table }: { table: string[][] }) {
  return (
    <section className="publicPrint">
      <h1>CityScope · 周邊比較</h1>
      <p>排除個人價格及限制後重新計分。分數範圍 0～100。</p>
      <table>
        <tbody>
          {table[0].map((title, k) => (
            <tr key={title}>
              <th>{title}</th>
              {table.slice(1).map((row, j) => (
                <td key={j}>{row[k]}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

export function savePng(table: string[][]) {
  const canvas = document.createElement("canvas");
  canvas.width = 1800;
  canvas.height = 180 + table[0].length * 80;
  const g = canvas.getContext("2d")!;
  g.fillStyle = "#fff";
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.fillStyle = "#133e69";
  g.font = "bold 44px sans-serif";
  g.fillText("CityScope  /  周邊比較", 48, 72);
  g.font = "24px sans-serif";
  g.fillText("排除個人價格及限制後重新計分。分數範圍 0～100。", 48, 116);
  table[0].forEach((title, k) => {
    const y = 144 + k * 80;
    g.fillStyle = k % 2 ? "#fff" : "#edf5ff";
    g.fillRect(32, y, 1736, 80);
    g.fillStyle = "#133e69";
    g.font = "bold 26px sans-serif";
    g.fillText(title, 48, y + 49, 280);
    const width = 1400 / (table.length - 1);
    g.font = "26px sans-serif";
    table
      .slice(1)
      .forEach((row, j) =>
        g.fillText(row[k], 350 + j * width, y + 49, width - 15),
      );
  });
  const link = document.createElement("a");
  link.download = "CityScope.png";
  link.href = canvas.toDataURL("image/png");
  link.click();
}
