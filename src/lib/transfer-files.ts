// Browser-only file work for export and import. Libraries load on demand.
import { rowsFromPositions, type Cell } from "./transfer";

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export async function tableToExcel(table: Cell[][]): Promise<Blob> {
  const { default: writeExcelFile } = await import("write-excel-file/universal-single-thread");
  const data = table.map((row, r) =>
    row.map((value) =>
      r === 0
        ? { value: String(value), fontWeight: "bold" as const }
        : typeof value === "number"
          ? { value, type: Number }
          : { value, type: String },
    ),
  );
  return writeExcelFile(data).toBlob();
}

export async function tableToPdf(table: Cell[][], title: string): Promise<Blob> {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  doc.setFontSize(14);
  doc.text(title, 40, 36);
  const [head, ...body] = table;
  autoTable(doc, {
    head: [(head ?? []).map(String)],
    body: body.map((row) => row.map(String)),
    startY: 50,
    margin: { left: 40, right: 40 },
    styles: { fontSize: 9, cellPadding: 5, valign: "top" },
    headStyles: { fillColor: [27, 36, 52], textColor: 255 },
  });
  return doc.output("blob");
}

async function excelToTable(file: File): Promise<Cell[][]> {
  const { readSheet } = await import("read-excel-file/universal-single-thread");
  const rows = await readSheet(file);
  return rows.map((row) =>
    row.map((c) => (typeof c === "number" ? c : c === null || c === undefined ? "" : String(c))),
  );
}

async function pdfToTable(file: File): Promise<Cell[][]> {
  const [pdfjs, { default: workerUrl }] = await Promise.all([
    import("pdfjs-dist"),
    import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  const rows: string[][] = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n);
    const content = await page.getTextContent();
    const items = content.items.flatMap((item) =>
      "str" in item
        ? [{ text: item.str, x: Number(item.transform[4]), y: Number(item.transform[5]) }]
        : [],
    );
    rows.push(...rowsFromPositions(items));
  }
  return rows;
}

export async function fileToTable(file: File): Promise<Cell[][]> {
  const name = file.name.toLowerCase();
  if (name.endsWith(".pdf")) return pdfToTable(file);
  if (name.endsWith(".xlsx")) return excelToTable(file);
  throw new Error("Choose an Excel file (.xlsx) or a PDF.");
}
