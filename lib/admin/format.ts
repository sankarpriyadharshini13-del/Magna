const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const d = (v: string | Date) => (v instanceof Date ? v : new Date(v));

export const fmtDate = (v: string | Date) => `${d(v).getDate()} ${MONTHS[d(v).getMonth()]}`;

export const fmtDateYear = (v: string | Date) => `${fmtDate(v)} ${d(v).getFullYear()}`;

export const fmtMonthYear = (v: string | Date) => `${MONTHS[d(v).getMonth()]} ${d(v).getFullYear()}`;

export const fmtDay = (v: string | Date) => `${DAYS[d(v).getDay()]} ${fmtDate(v)}`;

export function fmtTime(v: string | Date) {
  const x = d(v);
  const h = x.getHours();
  const m = String(x.getMinutes()).padStart(2, "0");
  return `${h % 12 === 0 ? 12 : h % 12}:${m} ${h < 12 ? "AM" : "PM"}`;
}

export const fmtDateTime = (v: string | Date) => `${fmtDate(v)}, ${fmtTime(v)}`;

/** CSV-safe date: 2026-11-29. Always carries the year, so exports sort and never repeat across years. */
export const fmtCsvDate = (v: string | Date) => {
  const x = d(v);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
};

/** CSV-safe date and 24-hour time: 2026-11-29 15:05. Sortable as plain text in a spreadsheet. */
export const fmtCsvDateTime = (v: string | Date) => `${fmtCsvDate(v)} ${String(d(v).getHours()).padStart(2, "0")}:${String(d(v).getMinutes()).padStart(2, "0")}`;

export const startOfDay = (v: Date) => new Date(v.getFullYear(), v.getMonth(), v.getDate());

export function addWorkingDays(from: Date, n: number) {
  const x = startOfDay(from);
  let left = n;
  while (left > 0) {
    x.setDate(x.getDate() + 1);
    const wd = x.getDay();
    if (wd !== 0 && wd !== 6) left -= 1;
  }
  return x;
}

/** "+91 98••• ••455" — keeps the first two and last three digits of the 10-digit number. */
export function maskPhone(phone: string, withCountry = true) {
  const digits = phone.replace(/\D/g, "").slice(-10);
  if (digits.length < 10) return phone;
  const body = `${digits.slice(0, 2)}••• ••${digits.slice(-3)}`;
  return withCountry ? `+91 ${body}` : body;
}

export function maskEmail(email: string) {
  const [local, domain] = email.split("@");
  if (!domain) return email;
  return `${local.slice(0, Math.min(5, local.length))}••@${domain}`;
}

/** Display id such as MEB-1042 built from the invoice-number format in Settings (e.g. "MEB-0000"). */
export function orderLabel(num: number, format: string) {
  const m = /^(.*?)(0+)$/.exec(format.trim());
  const prefix = m ? m[1] : "MEB-";
  const width = m ? m[2].length : 4;
  return `${prefix}${String(num).padStart(width, "0")}`;
}

export const isTestPayment = (id: string) => id.startsWith("dummy_");

export const maskPaymentId = (id: string) =>
  !id ? "—" : isTestPayment(id) ? "Test payment" : `pay_${id.slice(4, 8)}•••${id.slice(-2)}`;

export const groupBarcode = (code: string) => code.replace(/(\d{4})(?=\d)/g, "$1 ").trim();

export function initials(name: string) {
  return name.trim().charAt(0).toUpperCase() || "?";
}

export type CsvValue = string | number | null | undefined;

/** True for values a spreadsheet would run as a formula (=, +, -, @, tab, CR). */
const isFormulaLike = (value: string) =>
  /^[=@\t\r]/.test(value) || (/^[+-]/.test(value) && !/^[+-]?[\d\s().+-]*$/.test(value));

/** One CSV field: blank for null/undefined, quoted when it contains a comma, quote or line break. */
export function csvCell(value: CsvValue) {
  let s = value == null ? "" : String(value);
  // Collapse embedded newlines (and trailing line-continuation backslashes) so Excel renders one clean row per record.
  s = s.replace(/\\?\r?\n+/g, " ").replace(/\s{2,}/g, " ").trim();
  // CSV injection: a name or review that starts with "=" would run as a formula in Excel / Sheets.
  // Plain numbers and phone numbers (+91 98765 43210) are left alone so they stay numbers.
  if (isFormulaLike(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Builds the CSV text (CRLF line endings, no BOM) from a header row followed by data rows. */
export const toCsv = (rows: CsvValue[][]) => rows.map((row) => row.map(csvCell).join(",")).join("\r\n");

/**
 * Downloads rows as a UTF-8 CSV file. The date is added to the name (orders → orders-2026-11-29.csv)
 * so exporting twice on the same day never silently overwrites the earlier file.
 */
export function downloadCsv(filename: string, rows: CsvValue[][]) {
  const csv = "\uFEFF" + toCsv(rows);
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${filename.replace(/\.csv$/i, "")}-${fmtCsvDate(new Date())}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const uid = (prefix: string) => `${prefix}_${Math.random().toString(36).slice(2, 10)}`;

export async function sha256(text: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}
