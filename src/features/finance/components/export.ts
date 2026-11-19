// Browser-only exports; libraries are loaded on demand.
export interface Sheet { name: string; head: string[]; rows: (string | number)[][] }

export async function exportExcel(fileName: string, sheets: Sheet[]) {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  for (const s of sheets) {
    const ws = wb.addWorksheet(s.name.slice(0, 31));
    ws.addRow(s.head).font = { bold: true };
    s.rows.forEach((r) => ws.addRow(r));
    ws.columns.forEach((c) => { c.width = 20; });
  }
  const buf = await wb.xlsx.writeBuffer();
  download(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), `${fileName}.xlsx`);
}

export async function exportPdf(fileName: string, title: string, subtitle: string, sheets: Sheet[]) {
  const { jsPDF } = await import("jspdf");
  const autoTable = (await import("jspdf-autotable")).default;
  const doc = new jsPDF({ orientation: "landscape" });
  doc.setFontSize(16); doc.text(title, 14, 16);
  doc.setFontSize(10); doc.text(subtitle, 14, 23);
  let y = 30;
  for (const s of sheets) {
    doc.setFontSize(12); doc.text(s.name, 14, y);
    autoTable(doc, { startY: y + 3, head: [s.head], body: s.rows.map((r) => r.map(String)), styles: { fontSize: 8 }, headStyles: { fillColor: [40, 34, 28] } });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 12;
    if (y > 180) { doc.addPage(); y = 16; }
  }
  doc.save(`${fileName}.pdf`);
}

function download(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
