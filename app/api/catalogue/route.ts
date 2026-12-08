import { Buffer } from "node:buffer";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { getPageVisibility } from "@/lib/server/pageVisibility";
import { getPublicProducts } from "@/lib/server/publicProducts";
import { HttpError, handle } from "@/lib/server/http";
import { productPages } from "@/lib/channels";
import { groupProductsForBrochure } from "@/lib/productCategories";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const GREEN = rgb(0.11, 0.24, 0.16);
const MUTED = rgb(0.35, 0.38, 0.34);
const PALE = rgb(0.985, 0.975, 0.955);
const CARD_BORDER = rgb(0.88, 0.87, 0.83);
const PRODUCTS_PER_PAGE = 6;
const CARD_X = 39;
const CARD_WIDTH = 161;
const CARD_HEIGHT = 156;
const CARD_GAP_X = 17;
const CARD_GAP_Y = 14;
const GRID_TOP = 635;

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

async function drawProductCard(
  pdf: PDFDocument,
  page: PDFPage,
  product: Awaited<ReturnType<typeof getPublicProducts>>[number],
  number: number,
  x: number,
  top: number,
  requestUrl: string,
  bold: PDFFont,
) {
  page.drawRectangle({
    x,
    y: top - CARD_HEIGHT,
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
    color: rgb(1, 1, 1),
    borderColor: CARD_BORDER,
    borderWidth: 0.8,
  });

  const badgeX = x + 16;
  const badgeY = top - 17;
  page.drawCircle({ x: badgeX, y: badgeY, size: 8, color: GREEN });
  const numberText = String(number);
  const numberSize = 6.5;
  page.drawText(numberText, {
    x: badgeX - bold.widthOfTextAtSize(numberText, numberSize) / 2,
    y: badgeY - numberSize * 0.35,
    font: bold,
    size: numberSize,
    color: rgb(1, 1, 1),
  });

  let nameSize = 8;
  let nameLines = wrapText(product.name.toLocaleUpperCase(), bold, nameSize, CARD_WIDTH - 36);
  while (nameLines.length > 3 && nameSize > 5.5) {
    nameSize -= 0.5;
    nameLines = wrapText(product.name.toLocaleUpperCase(), bold, nameSize, CARD_WIDTH - 36);
  }
  drawLines(page, nameLines, x + 29, top - 7, bold, nameSize, GREEN, 9);

  const image = product.image ? await embedProductImage(pdf, product.image, requestUrl, product.name) : null;
  const imageX = x + 11;
  const imageY = top - CARD_HEIGHT + 9;
  const imageWidth = CARD_WIDTH - 22;
  const imageHeight = CARD_HEIGHT - 43;
  page.drawRectangle({ x: imageX, y: imageY, width: imageWidth, height: imageHeight, color: PALE });
  if (image) {
    const scale = Math.min(imageWidth / image.width, imageHeight / image.height);
    const width = image.width * scale;
    const height = image.height * scale;
    page.drawImage(image, {
      x: imageX + (imageWidth - width) / 2,
      y: imageY + (imageHeight - height) / 2,
      width,
      height,
    });
  }
}

async function drawProductPage(
  pdf: PDFDocument,
  page: PDFPage,
  category: string,
  products: Awaited<ReturnType<typeof getPublicProducts>>,
  startNumber: number,
  requestUrl: string,
  bold: PDFFont,
) {
  page.drawRectangle({ x: 27, y: 145, width: PAGE_WIDTH - 54, height: 525, color: PALE });

  const categorySize = 8;
  const categoryLines = wrapText(category.toLocaleUpperCase(), bold, categorySize, PAGE_WIDTH - 86);
  categoryLines.forEach((line, index) => {
    const x = (PAGE_WIDTH - bold.widthOfTextAtSize(line, categorySize)) / 2;
    page.drawText(line, {
      x,
      y: 666 - categorySize - index * 10,
      font: bold,
      size: categorySize,
      color: MUTED,
    });
  });

  for (let index = 0; index < products.length; index += 1) {
    const row = Math.floor(index / 3);
    const rowStart = row * 3;
    const rowCount = Math.min(3, products.length - rowStart);
    const column = index % 3 + (3 - rowCount) / 2;
    await drawProductCard(
      pdf,
      page,
      products[index],
      startNumber + index,
      CARD_X + column * (CARD_WIDTH + CARD_GAP_X),
      GRID_TOP - row * (CARD_HEIGHT + CARD_GAP_Y),
      requestUrl,
      bold,
    );
  }
}

function drawDistributorHeader(page: PDFPage, bold: PDFFont) {
  page.drawText("MAGNA ECO BITES", { x: CARD_X, y: PAGE_HEIGHT - 38, font: bold, size: 10, color: GREEN });
  page.drawText("DISTRIBUTOR CATALOGUE", { x: CARD_X, y: PAGE_HEIGHT - 54, font: bold, size: 8, color: MUTED });
  page.drawLine({
    start: { x: CARD_X, y: PAGE_HEIGHT - 64 },
    end: { x: PAGE_WIDTH - CARD_X, y: PAGE_HEIGHT - 64 },
    thickness: 0.8,
    color: CARD_BORDER,
  });
}

function drawDistributorContactPage(pdf: PDFDocument, bold: PDFFont, regular: PDFFont) {
  const page = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  page.drawRectangle({ x: 0, y: 0, width: PAGE_WIDTH, height: PAGE_HEIGHT, color: PALE });
  page.drawText("MAGNA ECO BITES", { x: 52, y: PAGE_HEIGHT - 105, font: bold, size: 18, color: GREEN });
  page.drawText("Wholesale & Distribution", { x: 52, y: PAGE_HEIGHT - 142, font: bold, size: 14, color: GREEN });
  drawLines(
    page,
    [
      "For the current product range, pack sizes, and wholesale pricing,",
      "visit the distributor page and send an enquiry to our team.",
    ],
    52,
    PAGE_HEIGHT - 182,
    regular,
    11,
    MUTED,
    17,
  );
  page.drawText("magnaecobites.com/distributors", {
    x: 52,
    y: PAGE_HEIGHT - 245,
    font: bold,
    size: 12,
    color: GREEN,
  });
}

export const GET = handle(async (request) => {
  const [products, visibility] = await Promise.all([getPublicProducts(), getPageVisibility()]);
  const url = new URL(request.url);
  const channel = url.searchParams.get("channel") === "distributors" ? "distributors" : "export";
  if (visibility[channel] === false) throw new HttpError(404, "This catalogue is currently unavailable.");
  const catalogueProducts = products.filter((product) => productPages(product).includes(channel));
  if (!catalogueProducts.length) throw new HttpError(404, "There are no visible products in this catalogue yet.");

  const template = await PDFDocument.load(await readFile(join(process.cwd(), "data", "catalogue-template.pdf")));
  const pdf = await PDFDocument.create();
  const catalogueName = channel === "export" ? "Export" : "Distributor";
  pdf.setTitle(`Magna Eco Bites ${catalogueName} Catalogue`);
  pdf.setAuthor("Magna Eco Bites");
  pdf.setSubject(`Magna Eco Bites brochure and current ${channel} products`);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const [cover] = await pdf.copyPages(template, [0]);
  pdf.addPage(cover);
  const groups = groupProductsForBrochure(catalogueProducts);
  let productNumber = 1;
  for (const group of groups) {
    for (let start = 0; start < group.products.length; start += PRODUCTS_PER_PAGE) {
      let page: PDFPage;
      if (channel === "export") {
        [page] = await pdf.copyPages(template, [1]);
      } else {
        page = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
        drawDistributorHeader(page, bold);
      }
      await drawProductPage(
        pdf,
        page,
        group.category,
        group.products.slice(start, start + PRODUCTS_PER_PAGE),
        productNumber,
        request.url,
        bold,
      );
      if (channel === "export") pdf.addPage(page);
      productNumber += Math.min(PRODUCTS_PER_PAGE, group.products.length - start);
    }
  }

  if (channel === "export") {
    const closingPages = await pdf.copyPages(template, [2, 3]);
    closingPages.forEach((page) => pdf.addPage(page));
  } else {
    drawDistributorContactPage(pdf, bold, regular);
  }

  const bytes = await pdf.save();
  const download = url.searchParams.get("download") === "1";
  return new Response(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="magna-eco-bites-${channel}-catalogue.pdf"`,
      "Cache-Control": "no-store",
    },
  });
});
