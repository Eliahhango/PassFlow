const MAX_FILE_BYTES = 5 * 1024 * 1024;
const MAX_EXTRACTED_CHARS = 3500;

export async function extractTextFromAttachment(file: File): Promise<{
  text: string;
  previewLabel: string;
}> {
  if (file.size > MAX_FILE_BYTES) {
    throw new Error('File is too large (max 5 MB).');
  }

  const lower = file.name.toLowerCase();

  if (lower.endsWith('.xlsx') || lower.endsWith('.xls') || lower.endsWith('.ods')) {
    const XLSX = await import('xlsx');
    const buf = await file.arrayBuffer();
    const workbook = XLSX.read(buf, { type: 'array' });
    const lines: string[] = [];

    for (const sheetName of workbook.SheetNames.slice(0, 3)) {
      const sheet = workbook.Sheets[sheetName];
      if (!sheet) continue;
      const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' });
      for (const row of rows) {
        if (!Array.isArray(row)) continue;
        const cells = row
          .map((c) => String(c ?? '').trim())
          .filter(Boolean);
        if (cells.length > 0) {
          lines.push(cells.join(', '));
        }
      }
    }

    const text = lines.join('\n').slice(0, MAX_EXTRACTED_CHARS);
    if (!text) {
      throw new Error('No readable text found in that spreadsheet.');
    }
    return {
      text,
      previewLabel: `${file.name} (${lines.length} rows)`,
    };
  }

  if (lower.endsWith('.pdf')) {
    const pdfjs = await import('pdfjs-dist');
    pdfjs.GlobalWorkerOptions.workerSrc = new URL(
      'pdfjs-dist/build/pdf.worker.min.mjs',
      import.meta.url
    ).toString();

    const buf = await file.arrayBuffer();
    const pdf = await pdfjs.getDocument({ data: new Uint8Array(buf) }).promise;
    const pageCount = Math.min(pdf.numPages, 15);
    const lines: string[] = [];

    for (let p = 1; p <= pageCount; p++) {
      const page = await pdf.getPage(p);
      const content = await page.getTextContent();
      let currentLine = '';
      let lastY: number | null = null;

      for (const item of content.items) {
        const textItem = item as { str?: string; transform?: number[] };
        const str = textItem.str ?? '';
        const y = Array.isArray(textItem.transform) ? textItem.transform[5] : null;
        if (lastY !== null && y !== null && Math.abs(y - lastY) > 4) {
          if (currentLine.trim()) lines.push(currentLine.trim());
          currentLine = str;
        } else {
          currentLine = currentLine ? `${currentLine} ${str}` : str;
        }
        if (y !== null) lastY = y;
      }
      if (currentLine.trim()) lines.push(currentLine.trim());
    }

    const text = lines.join('\n').slice(0, MAX_EXTRACTED_CHARS);
    if (!text) {
      throw new Error('No readable text found in that PDF (scanned images are not supported).');
    }
    return {
      text,
      previewLabel: `${file.name} (${pdf.numPages} ${pdf.numPages === 1 ? 'page' : 'pages'})`,
    };
  }

  const rawText = await file.text();
  const text = rawText.trim().slice(0, MAX_EXTRACTED_CHARS);
  if (!text) {
    throw new Error('That file appears to be empty.');
  }
  return {
    text,
    previewLabel: file.name,
  };
}
