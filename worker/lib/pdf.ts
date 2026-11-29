import { getDocument } from 'pdfjs-serverless';
import { ApiError } from './errors';
import type { Env } from '../types';

export interface PdfTextItem {
  text: string;
  x: number;
  y: number;
  pageNumber: number;
}

export interface PdfPage {
  pageNumber: number;
  text: string;
  textLength: number;
  items: PdfTextItem[];
}

export interface PdfExtraction {
  pages: PdfPage[];
  totalTextLength: number;
  scanned: boolean;
  source: 'text' | 'ocr';
}

interface TextItem {
  str: string;
  transform?: number[];
}

function reconstructLines(items: TextItem[]): string {
  const rows = new Map<number, Array<{ x: number; text: string }>>();
  for (const item of items) {
    if (!item.str || !item.str.trim()) continue;
    const y = Math.round(item.transform?.[5] ?? 0);
    const x = item.transform?.[4] ?? 0;
    const bucket = rows.get(y) || [];
    bucket.push({ x, text: item.str });
    rows.set(y, bucket);
  }
  return Array.from(rows.entries())
    .sort((a, b) => b[0] - a[0])
    .map(([, cells]) => cells.sort((a, b) => a.x - b.x).map((cell) => cell.text).join(' '))
    .join('\n');
}

export async function extractPdfText(bytes: Uint8Array, env: Env, fileName: string): Promise<PdfExtraction> {
  let pages: PdfPage[] = [];

  try {
    const loadingTask = getDocument({ data: bytes, useSystemFonts: true });
    const document = await loadingTask.promise;
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber++) {
      const page = await document.getPage(pageNumber);
      const content = await page.getTextContent();
      const rawItems = content.items as TextItem[];
      const text = reconstructLines(rawItems).trim();
      const items = rawItems
        .filter((item) => item.str && item.str.trim())
        .map((item) => ({
          text: item.str.trim(),
          x: item.transform?.[4] ?? 0,
          y: item.transform?.[5] ?? 0,
          pageNumber
        }));
      pages.push({ pageNumber, text, textLength: text.length, items });
    }
    await loadingTask.destroy();
  } catch (error) {
    throw new ApiError(422, 'PDF_UNREADABLE', 'The PDF could not be read. Ensure it is a valid, unencrypted PDF.', {
      reason: error instanceof Error ? error.message : 'unknown'
    });
  }

  const totalTextLength = pages.reduce((sum, page) => sum + page.textLength, 0);
  const averagePerPage = pages.length ? totalTextLength / pages.length : 0;
  const scanned = averagePerPage < 40;

  if (!scanned) return { pages, totalTextLength, scanned: false, source: 'text' };

  if (!env.OCR_ENDPOINT) {
    throw new ApiError(
      422,
      'OCR_REQUIRED',
      'This PDF appears to be scanned. Configure OCR_ENDPOINT and OCR_API_KEY to process scanned documents, or upload a text-based PDF.'
    );
  }

  let base64 = '';
  for (const byte of bytes) base64 += String.fromCharCode(byte);
  const response = await fetch(env.OCR_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(env.OCR_API_KEY ? { Authorization: `Bearer ${env.OCR_API_KEY}` } : {})
    },
    body: JSON.stringify({ fileName, pdfBase64: btoa(base64) })
  });
  if (!response.ok) {
    throw new ApiError(502, 'OCR_FAILED', 'The OCR service could not process this PDF.');
  }
  const result = (await response.json()) as { text?: string; pages?: Array<{ text?: string }> };
  if (result.pages?.length) {
    pages = result.pages.map((page, index) => ({
      pageNumber: Math.min(index + 1, Math.max(result.pages!.length, 1)),
      text: page.text || '',
      textLength: (page.text || '').length,
      items: []
    }));
  } else if (result.text) {
    pages = [{ pageNumber: 1, text: result.text, textLength: result.text.length, items: [] }];
  } else {
    throw new ApiError(502, 'OCR_FAILED', 'The OCR service returned no text.');
  }

  const ocrLength = pages.reduce((sum, page) => sum + page.textLength, 0);
  if (ocrLength < 20) throw new ApiError(422, 'OCR_FAILED', 'No readable text could be extracted from the scanned PDF.');
  return { pages, totalTextLength: ocrLength, scanned: true, source: 'ocr' };
}
