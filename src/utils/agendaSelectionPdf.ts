import { jsPDF } from 'jspdf';
import type { UnifiedUpcomingPaymentItem } from '../components/UpcomingPaymentsView';
import { formatearMonto, formatearTasa } from '../services/bcvApi';

type RGB = [number, number, number];

const PAGE_W = 210; // A4 mm
const PAGE_H = 297;
const MARGIN_X = 14;
const CONTENT_W = PAGE_W - MARGIN_X * 2;
const TOP_Y = 20;
const BOTTOM_Y = 278;

const C_PINK: RGB = [219, 39, 119];
const C_PINK_LIGHT: RGB = [253, 242, 248];
const C_DARK: RGB = [24, 24, 27];
const C_MUTED: RGB = [100, 116, 139];
const C_SUBTLE_BG: RGB = [248, 250, 252];
const C_BORDER: RGB = [226, 232, 240];
const C_GREEN: RGB = [5, 150, 105];
const C_GREEN_BG: RGB = [236, 253, 245];
const C_RED: RGB = [225, 29, 72];
const C_RED_BG: RGB = [255, 241, 242];
const C_WHITE: RGB = [255, 255, 255];

/**
 * Helvetica en jsPDF solo soporta WinAnsi / Latin-1; eliminamos emojis y
 * caracteres fuera del rango imprimible para evitar símbolos corruptos.
 */
function sanitizePdfText(raw: string): string {
  if (!raw) return '';
  return raw
    .replace(/≈/g, '~')
    .replace(/[•·]/g, '-')
    .replace(/—|–/g, '-')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export interface AgendaSelectionPdfParams {
  items: UnifiedUpcomingPaymentItem[];
  activeRate: number;
  saldoRealDisponibleUsd: number;
  todayStr: string;
  locale: 'es-VE' | 'en-US';
}

export function downloadSelectedAgendaPaymentsPdf({
  items,
  activeRate,
  saldoRealDisponibleUsd,
  todayStr,
  locale,
}: AgendaSelectionPdfParams): void {
  if (items.length === 0) return;

  const sortedItems = [...items].sort((a, b) => {
    const cmpDate = a.dueDate.localeCompare(b.dueDate);
    if (cmpDate !== 0) return cmpDate;
    return b.amountUsd - a.amountUsd;
  });

  const totalUsd = sortedItems.reduce((acc, item) => acc + item.amountUsd, 0);
  const totalVes = totalUsd * activeRate;
  const diffBalanceUsd = saldoRealDisponibleUsd - totalUsd;
  const coversSelection = diffBalanceUsd >= 0;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  doc.setProperties({
    title: `Plan de Pagos Seleccionados (${todayStr})`,
    subject: 'Resumen de compromisos seleccionados desde la Agenda de Pagos',
    author: 'Gestión Financiera Personal',
  });

  let y = 14;

  // -------------------------------------------------------------------------
  // 1. Encabezado compacto
  // -------------------------------------------------------------------------
  doc.setFillColor(...C_PINK);
  doc.roundedRect(MARGIN_X, y, CONTENT_W, 24, 3, 3, 'F');

  doc.setTextColor(...C_WHITE);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('Plan de Pagos Seleccionados', MARGIN_X + 5, y + 9.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(
    sanitizePdfText(
      `Agenda de Pagos - Generado el ${todayStr} | Tasa aplicada: ${formatearTasa(activeRate, locale)} Bs/$`
    ),
    MARGIN_X + 5,
    y + 16.5
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(
    `${sortedItems.length} ${sortedItems.length === 1 ? 'pago' : 'pagos'}`,
    MARGIN_X + CONTENT_W - 5,
    y + 13,
    { align: 'right' }
  );

  y += 29;

  // -------------------------------------------------------------------------
  // 2. Tarjetas Resumen (3 columnas)
  // -------------------------------------------------------------------------
  const cardGap = 4;
  const cardW = (CONTENT_W - cardGap * 2) / 3;
  const cardH = 22;

  // Tarjeta 1: Total necesario
  doc.setFillColor(...C_PINK_LIGHT);
  doc.setDrawColor(...C_PINK);
  doc.setLineWidth(0.35);
  doc.roundedRect(MARGIN_X, y, cardW, cardH, 2.5, 2.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...C_PINK);
  doc.text('TOTAL QUE NECESITAS', MARGIN_X + 4, y + 6);

  doc.setFontSize(13);
  doc.setTextColor(...C_DARK);
  doc.text(
    sanitizePdfText(formatearMonto(totalUsd, 'USD', locale)),
    MARGIN_X + 4,
    y + 13
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...C_MUTED);
  doc.text(
    sanitizePdfText(`~ ${formatearMonto(totalVes, 'VES', locale)}`),
    MARGIN_X + 4,
    y + 18.5
  );

  // Tarjeta 2: Saldo Real Disponible
  const card2X = MARGIN_X + cardW + cardGap;
  doc.setFillColor(...C_SUBTLE_BG);
  doc.setDrawColor(...C_BORDER);
  doc.roundedRect(card2X, y, cardW, cardH, 2.5, 2.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...C_MUTED);
  doc.text('SALDO REAL DISPONIBLE', card2X + 4, y + 6);

  doc.setFontSize(13);
  doc.setTextColor(...C_DARK);
  doc.text(
    sanitizePdfText(formatearMonto(saldoRealDisponibleUsd, 'USD', locale)),
    card2X + 4,
    y + 13
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...C_MUTED);
  doc.text(
    sanitizePdfText(
      `~ ${formatearMonto(saldoRealDisponibleUsd * activeRate, 'VES', locale)}`
    ),
    card2X + 4,
    y + 18.5
  );

  // Tarjeta 3: Cobertura
  const card3X = card2X + cardW + cardGap;
  doc.setFillColor(...(coversSelection ? C_GREEN_BG : C_RED_BG));
  doc.setDrawColor(...(coversSelection ? C_GREEN : C_RED));
  doc.roundedRect(card3X, y, cardW, cardH, 2.5, 2.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...(coversSelection ? C_GREEN : C_RED));
  doc.text(
    coversSelection ? 'TE ALCANZA PERFECTO' : 'MONTO FALTANTE',
    card3X + 4,
    y + 6
  );

  doc.setFontSize(12);
  doc.text(
    sanitizePdfText(
      coversSelection
        ? `+${formatearMonto(diffBalanceUsd, 'USD', locale)} libre`
        : `Faltan ${formatearMonto(Math.abs(diffBalanceUsd), 'USD', locale)}`
    ),
    card3X + 4,
    y + 13
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...C_MUTED);
  doc.text(
    sanitizePdfText(
      `~ ${formatearMonto(Math.abs(diffBalanceUsd) * activeRate, 'VES', locale)}`
    ),
    card3X + 4,
    y + 18.5
  );

  y += cardH + 7;

  // -------------------------------------------------------------------------
  // 3. Tabla de Movimientos Seleccionados
  // -------------------------------------------------------------------------
  const colCheckW = 8;
  const colDateW = 24;
  const colUsdW = 26;
  const colVesW = 34;
  const colDescW = CONTENT_W - colCheckW - colDateW - colUsdW - colVesW;

  const colCheckX = MARGIN_X;
  const colDateX = colCheckX + colCheckW;
  const colDescX = colDateX + colDateW;
  const colUsdRightX = colDescX + colDescW + colUsdW - 2;
  const colVesRightX = MARGIN_X + CONTENT_W - 3;

  const drawTableHeader = () => {
    doc.setFillColor(...C_DARK);
    doc.roundedRect(MARGIN_X, y, CONTENT_W, 8.5, 1.5, 1.5, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...C_WHITE);

    doc.text('#', colCheckX + 2.5, y + 5.6);
    doc.text('Fecha', colDateX + 1.5, y + 5.6);
    doc.text('Compromiso / Detalle', colDescX + 2, y + 5.6);
    doc.text('Monto ($)', colUsdRightX, y + 5.6, { align: 'right' });
    doc.text('Equiv. (Bs)', colVesRightX, y + 5.6, { align: 'right' });

    y += 10;
  };

  drawTableHeader();

  sortedItems.forEach((item, index) => {
    const titleSafe = sanitizePdfText(item.title);
    const metaSafe = sanitizePdfText(
      [item.sourceBadgeLabel, item.progressText || item.subtitle]
        .filter(Boolean)
        .join(' - ')
    );

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    const titleLines = doc.splitTextToSize(titleSafe, colDescW - 4) as string[];

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    const metaLines = doc.splitTextToSize(metaSafe, colDescW - 4) as string[];

    const rowHeight = Math.max(
      11.5,
      4 + titleLines.length * 4 + metaLines.length * 3.4 + 2.5
    );

    if (y + rowHeight > BOTTOM_Y) {
      doc.addPage();
      y = TOP_Y;
      drawTableHeader();
    }

    // Fondo alternado
    if (index % 2 === 0) {
      doc.setFillColor(...C_SUBTLE_BG);
      doc.rect(MARGIN_X, y, CONTENT_W, rowHeight, 'F');
    }

    doc.setDrawColor(...C_BORDER);
    doc.setLineWidth(0.2);
    doc.line(MARGIN_X, y + rowHeight, MARGIN_X + CONTENT_W, y + rowHeight);

    // Casilla visual de check + número
    doc.setDrawColor(...C_MUTED);
    doc.setLineWidth(0.3);
    doc.rect(colCheckX + 2.2, y + 3.2, 3.6, 3.6);

    // Fecha
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...C_DARK);
    doc.text(sanitizePdfText(item.dueDate), colDateX + 1.5, y + 5.6);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...(item.daysUntilDue <= 0 ? C_RED : C_MUTED));
    const dueLabel =
      item.daysUntilDue < 0
        ? `Vencido (${Math.abs(item.daysUntilDue)}d)`
        : item.daysUntilDue === 0
          ? 'Hoy'
          : `En ${item.daysUntilDue}d`;
    doc.text(dueLabel, colDateX + 1.5, y + 9.4);

    // Título y detalle
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...C_DARK);
    let textY = y + 5.2;
    for (const line of titleLines) {
      doc.text(line, colDescX + 2, textY);
      textY += 4;
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...C_MUTED);
    for (const line of metaLines) {
      doc.text(line, colDescX + 2, textY);
      textY += 3.4;
    }

    // Montos
    const vesEquiv = item.amountUsd * activeRate;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...C_DARK);
    doc.text(
      sanitizePdfText(formatearMonto(item.amountUsd, 'USD', locale)),
      colUsdRightX,
      y + 5.6,
      { align: 'right' }
    );

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...C_MUTED);
    doc.text(
      sanitizePdfText(formatearMonto(vesEquiv, 'VES', locale)),
      colVesRightX,
      y + 5.6,
      { align: 'right' }
    );

    y += rowHeight;
  });

  // -------------------------------------------------------------------------
  // 4. Fila Final de Total
  // -------------------------------------------------------------------------
  if (y + 14 > BOTTOM_Y) {
    doc.addPage();
    y = TOP_Y;
  }

  y += 2;
  doc.setFillColor(...C_PINK_LIGHT);
  doc.setDrawColor(...C_PINK);
  doc.setLineWidth(0.4);
  doc.roundedRect(MARGIN_X, y, CONTENT_W, 11, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...C_PINK);
  doc.text(
    `TOTAL SELECCIONADO (${sortedItems.length} ${sortedItems.length === 1 ? 'pago' : 'pagos'})`,
    colDescX + 2,
    y + 7
  );

  doc.setTextColor(...C_DARK);
  doc.text(
    sanitizePdfText(formatearMonto(totalUsd, 'USD', locale)),
    colUsdRightX,
    y + 7,
    { align: 'right' }
  );

  doc.setTextColor(...C_PINK);
  doc.text(
    sanitizePdfText(formatearMonto(totalVes, 'VES', locale)),
    colVesRightX,
    y + 7,
    { align: 'right' }
  );

  // Numeración de páginas
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...C_MUTED);
    doc.text(
      `Agenda de Pagos - Documento generado el ${todayStr}`,
      MARGIN_X,
      PAGE_H - 9
    );
    doc.text(
      `Pagina ${p} de ${totalPages}`,
      PAGE_W - MARGIN_X,
      PAGE_H - 9,
      { align: 'right' }
    );
  }

  doc.save(`pagos-seleccionados-${todayStr}.pdf`);
}
