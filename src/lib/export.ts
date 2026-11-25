import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

/** Prevent spreadsheet formula injection (=, +, -, @, tab, CR) in exported cells */
function sanitizeSpreadsheetCell(raw: unknown): string {
  const str = String(raw ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function exportToCSV(filename: string, rows: Record<string, unknown>[]) {
  if (!rows.length) return;
  const headers = Object.keys(rows[0]);
  const csvLines = [
    headers.join(','),
    ...rows.map((row) =>
      headers
        .map((h) => {
          const safe = sanitizeSpreadsheetCell(row[h]).replace(/"/g, '""');
          return `"${safe}"`;
        })
        .join(',')
    ),
  ];
  const blob = new Blob(['\uFEFF' + csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${filename}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

/** Generates a standards-compliant Excel SpreadsheetML XML workbook with zero vulnerable third-party parsers */
export function exportToExcel(filename: string, sheetName: string, rows: Record<string, unknown>[]) {
  if (!rows.length) return;
  const headers = Object.keys(rows[0]);
  const cleanSheet = escapeXml(sheetName.replace(/[\\/?*[\]:]/g, '').slice(0, 30) || 'Report');

  const headerCells = headers
    .map(
      (h) =>
        `<Cell ss:StyleID="Header"><Data ss:Type="String">${escapeXml(
          h.replace(/([A-Z])/g, ' $1').replace(/^./, (s) => s.toUpperCase())
        )}</Data></Cell>`
    )
    .join('');

  const dataRows = rows
    .map((row) => {
      const cells = headers
        .map((h) => {
          const raw = row[h];
          if (typeof raw === 'number' && Number.isFinite(raw)) {
            return `<Cell><Data ss:Type="Number">${raw}</Data></Cell>`;
          }
          return `<Cell><Data ss:Type="String">${escapeXml(sanitizeSpreadsheetCell(raw))}</Data></Cell>`;
        })
        .join('');
      return `<Row>${cells}</Row>`;
    })
    .join('');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Styles>
  <Style ss:ID="Header">
   <Font ss:Bold="1" ss:Color="#FFFFFF"/>
   <Interior ss:Color="#0369A1" ss:Pattern="Solid"/>
  </Style>
 </Styles>
 <Worksheet ss:Name="${cleanSheet}">
  <Table>
   <Row>${headerCells}</Row>
   ${dataRows}
  </Table>
 </Worksheet>
</Workbook>`;

  const blob = new Blob([xml], { type: 'application/vnd.ms-excel;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${filename}.xls`;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportToPDF(
  filename: string,
  title: string,
  subtitle: string,
  rows: Record<string, unknown>[],
  summaryLines: string[] = []
) {
  const doc = new jsPDF({ orientation: rows.length && Object.keys(rows[0]).length > 6 ? 'landscape' : 'portrait' });
  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text('ClinicOS ERP', 14, 16);
  doc.setFontSize(12);
  doc.text(title, 14, 24);
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text(subtitle, 14, 30);

  if (rows.length > 0) {
    const columns = Object.keys(rows[0]);
    const body = rows.map((r) => columns.map((c) => String(r[c] ?? '')));
    autoTable(doc, {
      startY: 36,
      head: [columns.map((c) => c.replace(/([A-Z])/g, ' $1').replace(/^./, (s) => s.toUpperCase()))],
      body,
      styles: { fontSize: 8, cellPadding: 2.5 },
      headStyles: { fillColor: [3, 105, 161], textColor: 255 },
      alternateRowStyles: { fillColor: [248, 250, 252] },
    });
  }

  if (summaryLines.length > 0) {
    const finalY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 45;
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    summaryLines.forEach((line, idx) => {
      doc.text(line, 14, finalY + 10 + idx * 6);
    });
  }

  doc.save(`${filename}.pdf`);
}

export function downloadJSON(filename: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${filename}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
