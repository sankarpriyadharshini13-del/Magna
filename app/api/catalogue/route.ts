import { Buffer } from "node:buffer";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { getPageVisibility } from "@/lib/server/pageVisibility";
import { getPublicProducts } from "@/lib/server/publicProducts";
import { HttpError, handle } from "@/lib/server/http";
import { productPages } from "@/lib/channels";
import { groupProductsByCategory } from "@/lib/productCategories";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const MARGIN = 42;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
const GREEN = rgb(0.11, 0.24, 0.16);
const GOLD = rgb(0.84, 0.63, 0.25);
const MUTED = rgb(0.35, 0.38, 0.34);
const PALE = rgb(0.96, 0.95, 0.90);

function printableText(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/…/g, "...")
    .replace(/₹/g, "INR ")
    .replace(/[^\x20-\xFF]/g, "?")
    .replace(/\s+/g, " ")
    .trim();
}

function wrapText(text: string, font: PDFFont, fontSize: number, maxWidth: number) {
  const words = printableText(text).split(" ");
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (line && font.widthOfTextAtSize(candidate, fontSize) > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function drawLines(page: PDFPage, lines: string[], x: number, top: number, font: PDFFont, size: number, color: ReturnType<typeof rgb>, leading = size * 1.4) {
  lines.forEach((line, index) => {
    page.drawText(line, { x, y: top - size - index * leading, font, size, color });
  });
  return lines.length * leading;
}

function drawPageHeader(page: PDFPage, pageNumber: number, regular: PDFFont, bold: PDFFont) {
  page.drawRectangle({ x: 0, y: PAGE_HEIGHT - 93, width: PAGE_WIDTH, height: 93, color: GREEN });
  page.drawText("MAGNA ECO BITES", {
    x: MARGIN,
    y: PAGE_HEIGHT - 49,
    font: bold,
    size: 19,
    color: rgb(1, 1, 1),
  });
  page.drawText("PRODUCT CATALOGUE", {
    x: MARGIN,
    y: PAGE_HEIGHT - 71,
    font: regular,
    size: 9,
    color: rgb(0.91, 0.85, 0.70),
  });
  page.drawText(String(pageNumber).padStart(2, "0"), {
    x: PAGE_WIDTH - MARGIN - 18,
    y: PAGE_HEIGHT - 55,
    font: bold,
    size: 11,
    color: rgb(1, 1, 1),
  });
}

async function embedProductImage(pdf: PDFDocument, url: string, requestUrl: string, productName: string) {
  const response = await fetch(new URL(url, requestUrl), { cache: "no-store" });
  if (!response.ok) throw new HttpError(502, `The catalogue photo for "${productName}" couldn't be loaded.`);
  const contentType = response.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  const length = Number(response.headers.get("content-length") ?? 0);
  if (length > 5_000_000) throw new HttpError(502, `The catalogue photo for "${productName}" is too large to include.`);
  const bytes = await response.arrayBuffer();
  if (bytes.byteLength > 5_000_000) throw new HttpError(502, `The catalogue photo for "${productName}" is too large to include.`);
  try {
    if (contentType === "image/png" || /\.png(?:$|\?)/i.test(url)) return await pdf.embedPng(bytes);
    if (contentType === "image/jpeg" || contentType === "image/jpg" || /\.(jpe?g)(?:$|\?)/i.test(url)) return await pdf.embedJpg(bytes);
  } catch {
    throw new HttpError(502, `The catalogue photo for "${productName}" is not a supported image.`);
  }
  throw new HttpError(502, `The catalogue photo for "${productName}" must be a JPEG or PNG image.`);
}

export const GET = handle(async (request) => {
  const [products, visibility] = await Promise.all([getPublicProducts(), getPageVisibility()]);
  if (visibility.export === false) throw new HttpError(404, "The export catalogue is currently unavailable.");
  const exportProducts = products.filter((product) => productPages(product).includes("export"));
  if (!exportProducts.length) throw new HttpError(404, "There are no visible export products in the catalogue yet.");

  const pdf = await PDFDocument.create();
  pdf.setTitle("Magna Eco Bites Product Catalogue");
  pdf.setAuthor("Magna Eco Bites");
  pdf.setSubject("Current export products and categories");
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const groups = groupProductsByCategory(exportProducts);
  let pageNumber = 0;
  let cursor = 0;
  const newPage = () => {
    const next = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    pageNumber += 1;
    drawPageHeader(next, pageNumber, regular, bold);
    cursor = PAGE_HEIGHT - 119;
    return next;
  };
  let page = newPage();

  for (const group of groups) {
    const categoryLines = wrapText(group.category, bold, 15, CONTENT_WIDTH - 18);
    const categoryHeight = 16 + categoryLines.length * 19;
    if (cursor - categoryHeight < MARGIN) page = newPage();
    page.drawRectangle({ x: MARGIN, y: cursor - categoryHeight + 4, width: CONTENT_WIDTH, height: categoryHeight, color: PALE });
    drawLines(page, categoryLines, MARGIN + 10, cursor - 4, bold, 15, GREEN, 19);
    cursor -= categoryHeight + 12;

    for (const product of group.products) {
      const nameLines = wrapText(product.name, bold, 13, CONTENT_WIDTH - 132);
      const descriptionLines = wrapText(product.description, regular, 9.5, CONTENT_WIDTH - 132);
      const packLine = product.packSizes?.filter(Boolean).join(" · ") || product.packSize || "";
      const metaLines = wrapText([product.tag, packLine].filter(Boolean).join("  |  "), regular, 8.5, CONTENT_WIDTH - 132);
      const textHeight = nameLines.length * 18 + descriptionLines.length * 13.5 + metaLines.length * 12 + 12;
      const cardHeight = Math.max(100, textHeight + 18);
      if (cursor - cardHeight < MARGIN) {
        page = newPage();
        const continuedLines = wrapText(`${group.category} (continued)`, bold, 10, CONTENT_WIDTH);
        drawLines(page, continuedLines, MARGIN, cursor, bold, 10, MUTED, 13);
        cursor -= 24;
      }

      const rowTop = cursor;
      page.drawRectangle({
        x: MARGIN,
        y: rowTop - cardHeight,
        width: CONTENT_WIDTH,
        height: cardHeight,
        color: rgb(1, 1, 1),
        borderColor: rgb(0.88, 0.88, 0.84),
        borderWidth: 0.7,
      });
      page.drawRectangle({ x: MARGIN, y: rowTop - cardHeight, width: 3, height: cardHeight, color: GOLD });
      const image = product.image
        ? await embedProductImage(pdf, product.image, request.url, product.name)
        : null;
      const imageX = MARGIN + 11;
      const imageY = rowTop - cardHeight + (cardHeight - 78) / 2;
      page.drawRectangle({ x: imageX, y: imageY, width: 88, height: 78, color: PALE });
      if (image) {
        const scale = Math.min(88 / image.width, 78 / image.height);
        const width = image.width * scale;
        const height = image.height * scale;
        page.drawImage(image, {
          x: imageX + (88 - width) / 2,
          y: imageY + (78 - height) / 2,
          width,
          height,
        });
      }
      const textX = MARGIN + 111;
      let textTop = rowTop - 12;
      textTop -= drawLines(page, nameLines, textX, textTop, bold, 13, GREEN, 18);
      textTop -= 5;
      textTop -= drawLines(page, descriptionLines, textX, textTop, regular, 9.5, MUTED, 13.5);
      if (metaLines.length) {
        textTop -= 3;
        drawLines(page, metaLines, textX, textTop, regular, 8.5, GREEN, 12);
      }
      cursor -= cardHeight + 10;
    }
    cursor -= 4;
  }

  const bytes = await pdf.save();
  const download = new URL(request.url).searchParams.get("download") === "1";
  return new Response(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="magna-eco-bites-catalogue.pdf"`,
      "Cache-Control": "no-store",
    },
  });
});
