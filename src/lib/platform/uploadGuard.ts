// Project Ascension — Shared Upload, Filename, Spreadsheet & URL Safety Guards
// Pure utility helpers (safe for server routes; dynamic jszip import only on OOXML archives).

export const DEFAULT_MAX_UPLOAD_BYTES = 12 * 1024 * 1024; // 12 MB
export const DEFAULT_MAX_UNCOMPRESSED_ZIP_BYTES = 25 * 1024 * 1024; // 25 MB
export const DEFAULT_MAX_RAW_TEXT_CHARS = 500_000;
const MAX_ZIP_ENTRIES = 500;

const DEFAULT_ALLOWED_EXTENSIONS = ['.pdf', '.docx', '.xlsx', '.csv', '.txt', '.md', '.json'];

/**
 * Strict HTTP/HTTPS URL validator that rejects javascript:, data:, vbscript:, file:, and malformed URLs.
 */
export function isSafeHttpUrl(raw?: string | null): boolean {
  if (!raw || typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return false;
  // Reject control characters / whitespace injection
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Sanitizes a user-supplied filename for safe Content-Disposition headers.
 * Strips everything outside [a-zA-Z0-9_-], caps at 60 characters, and blocks CRLF/header injection.
 */
export function sanitizeExportFilename(raw: string, fallback = 'export'): string {
  const cleanFallback =
    String(fallback || 'export')
      .replace(/\s+/g, '-')
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .replace(/-+/g, '-')
      .replace(/^[-_]+|[-_]+$/g, '')
      .slice(0, 60) || 'export';

  if (!raw || typeof raw !== 'string') return cleanFallback;
  const cleaned = raw
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^[-_]+|[-_]+$/g, '')
    .slice(0, 60);

  return cleaned || cleanFallback;
}

/**
 * Neutralizes spreadsheet/CSV formula injection (DDE / Excel formulas)
 * by prefixing values beginning with =, +, -, @, \t, or \r with a leading single quote.
 */
export function sanitizeSpreadsheetCell(val: string): string {
  const str = typeof val === 'string' ? val : String(val ?? '');
  if (!str) return '';
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

function extractSafeBaseName(rawName: string): string {
  const normalized = String(rawName || 'upload')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/\\/g, '/');
  const leaf = normalized.split('/').pop() || 'upload';
  return leaf.trim().slice(0, 180) || 'upload';
}

function extractLowerExtension(name: string): string {
  const idx = name.lastIndexOf('.');
  if (idx <= 0 || idx === name.length - 1) return '';
  return name.slice(idx).toLowerCase();
}

function normalizeExtension(ext: string): string {
  const trimmed = ext.trim().toLowerCase();
  if (!trimmed) return '';
  return trimmed.startsWith('.') ? trimmed : `.${trimmed}`;
}

function hasPdfMagicBytes(buf: Buffer): boolean {
  return buf.byteLength >= 5 && buf.subarray(0, 5).toString('ascii') === '%PDF-';
}

function hasZipMagicBytes(buf: Buffer): boolean {
  return (
    buf.byteLength >= 4 &&
    buf[0] === 0x50 &&
    buf[1] === 0x4b &&
    buf[2] === 0x03 &&
    buf[3] === 0x04
  );
}

function looksLikeExecutableOrBinary(buf: Buffer): boolean {
  if (buf.byteLength >= 2 && buf[0] === 0x4d && buf[1] === 0x5a) return true; // MZ (Windows PE)
  if (
    buf.byteLength >= 4 &&
    buf[0] === 0x7f &&
    buf[1] === 0x45 &&
    buf[2] === 0x4c &&
    buf[3] === 0x46
  ) {
    return true; // ELF
  }
  const sampleLen = Math.min(buf.byteLength, 1024);
  for (let i = 0; i < sampleLen; i += 1) {
    if (buf[i] === 0x00) return true;
  }
  return false;
}

/**
 * Validates multipart uploaded files before parsing:
 *  - Non-empty check (size > 0)
 *  - Max byte limit (default 12 MB, HTTP 413)
 *  - Strict extension allowlist (rejects .xls, .exe, .html, .svg, etc. with HTTP 415)
 *  - Magic-byte verification (%PDF- for .pdf, PK\x03\x04 for .xlsx/.docx)
 *  - ZIP bomb defense via jszip Central Directory uncompressed total size check (<= 25 MB, HTTP 413)
 */
export async function validateUploadedFile(
  file: { name: string; type?: string; size: number; buffer: Buffer },
  opts?: {
    allowedExtensions?: string[];
    maxBytes?: number;
    maxUncompressedZipBytes?: number;
  }
): Promise<{ ok: true; ext: string; safeName: string } | { ok: false; status: number; error: string }> {
  const maxBytes = opts?.maxBytes ?? DEFAULT_MAX_UPLOAD_BYTES;
  const maxUncompressedZipBytes =
    opts?.maxUncompressedZipBytes ?? DEFAULT_MAX_UNCOMPRESSED_ZIP_BYTES;
  const allowedList = (opts?.allowedExtensions ?? DEFAULT_ALLOWED_EXTENSIONS)
    .map(normalizeExtension)
    .filter(Boolean);
  const allowedSet = new Set(allowedList);

  const safeName = extractSafeBaseName(file.name);
  const ext = extractLowerExtension(safeName);

  const actualSize = file.buffer?.byteLength ?? 0;
  if (file.size <= 0 || actualSize <= 0) {
    return { ok: false, status: 400, error: 'Uploaded file is empty (0 bytes).' };
  }

  if (file.size > maxBytes || actualSize > maxBytes) {
    const mb = Math.max(1, Math.round(maxBytes / (1024 * 1024)));
    return {
      ok: false,
      status: 413,
      error: `Uploaded file exceeds maximum allowed size of ${mb} MB.`,
    };
  }

  if (!ext || !allowedSet.has(ext)) {
    return {
      ok: false,
      status: 415,
      error: `Unsupported file type "${ext || 'unknown'}". Allowed extensions: ${allowedList.join(', ')}.`,
    };
  }

  if (ext === '.pdf') {
    if (!hasPdfMagicBytes(file.buffer)) {
      return {
        ok: false,
        status: 415,
        error: 'Invalid PDF file signature (missing %PDF- magic header).',
      };
    }
  } else if (ext === '.xlsx' || ext === '.docx') {
    if (!hasZipMagicBytes(file.buffer)) {
      return {
        ok: false,
        status: 415,
        error: `Invalid ${ext.toUpperCase()} archive signature (expected OOXML ZIP header PK\\x03\\x04).`,
      };
    }

    try {
      const { default: JSZip } = await import('jszip');
      const zip = await JSZip.loadAsync(file.buffer);
      const entries = Object.values(zip.files);
      if (entries.length === 0) {
        return {
          ok: false,
          status: 415,
          error: `Empty ${ext.toUpperCase()} archive.`,
        };
      }
      if (entries.length > MAX_ZIP_ENTRIES) {
        return {
          ok: false,
          status: 413,
          error: `Archive contains too many entries (${entries.length} > ${MAX_ZIP_ENTRIES}).`,
        };
      }

      let totalUncompressed = 0;
      for (const entry of entries) {
        // Reject Zip Slip path traversal entries
        if (entry.name.includes('..') || entry.name.startsWith('/') || entry.name.startsWith('\\')) {
          return {
            ok: false,
            status: 415,
            error: 'Archive contains unsafe entry path.',
          };
        }
        const rawData = (entry as unknown as { _data?: { uncompressedSize?: number } })._data;
        let entrySize =
          typeof rawData?.uncompressedSize === 'number' && Number.isFinite(rawData.uncompressedSize)
            ? rawData.uncompressedSize
            : -1;
        if (entrySize < 0 && !entry.dir) {
          const bytes = await entry.async('uint8array');
          entrySize = bytes.byteLength;
        }
        if (entrySize > maxUncompressedZipBytes) {
          const mb = Math.max(1, Math.round(maxUncompressedZipBytes / (1024 * 1024)));
          return {
            ok: false,
            status: 413,
            error: `Archive entry exceeds maximum uncompressed size limit (${mb} MB).`,
          };
        }
        totalUncompressed += Math.max(0, entrySize);
        if (totalUncompressed > maxUncompressedZipBytes) {
          const mb = Math.max(1, Math.round(maxUncompressedZipBytes / (1024 * 1024)));
          return {
            ok: false,
            status: 413,
            error: `Uncompressed archive total size exceeds ${mb} MB safety limit (potential zip bomb).`,
          };
        }
      }
    } catch {
      return {
        ok: false,
        status: 415,
        error: `Corrupt or unreadable ${ext.toUpperCase()} ZIP archive.`,
      };
    }
  } else if (ext === '.txt' || ext === '.md' || ext === '.csv' || ext === '.json') {
    if (looksLikeExecutableOrBinary(file.buffer)) {
      return {
        ok: false,
        status: 415,
        error: `File "${safeName}" appears to contain binary or executable content instead of text.`,
      };
    }
  }

  return { ok: true, ext, safeName };
}

/**
 * Validates raw text uploads (e.g. pasted pitch deck, MIS, or mandate text).
 * Default cap: 500,000 characters (returns HTTP 413 when exceeded, HTTP 400 when empty).
 */
export function validateRawTextUpload(
  rawText: string,
  maxChars = DEFAULT_MAX_RAW_TEXT_CHARS
): { ok: true; text: string } | { ok: false; status: number; error: string } {
  if (typeof rawText !== 'string') {
    return { ok: false, status: 400, error: 'rawText must be a string.' };
  }
  if (rawText.length > maxChars) {
    return {
      ok: false,
      status: 413,
      error: `Text payload exceeds maximum allowed length of ${maxChars.toLocaleString()} characters.`,
    };
  }
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { ok: false, status: 400, error: 'Text payload cannot be empty.' };
  }
  return { ok: true, text: trimmed };
}
