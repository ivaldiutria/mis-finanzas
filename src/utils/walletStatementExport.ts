import { jsPDF } from 'jspdf';
import * as XLSX from 'xlsx';
import { CurrencyCode, Transaction } from '../types/finance';
import { formatearMonto, formatearTasa } from '../services/bcvApi';

type RGB = [number, number, number];

const PAGE_W = 210; // A4 portrait mm
const PAGE_H = 297;
const MARGIN_X = 12;
const CONTENT_W = PAGE_W - MARGIN_X * 2;
const TOP_Y = 18;
const BOTTOM_Y = 280;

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
 * Helvetica en jsPDF solo soporta WinAnsi / Latin-1; normalizamos caracteres
 * especiales o emojis para evitar símbolos corruptos al imprimir o abrir el PDF.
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

function buildSafeFileSlug(name: string): string {
  const cleaned = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned || 'billetera';
}

export interface WalletStatementExportRow {
  id: string;
  date: string;
  formattedDateTime: string;
  reference: string;
  description: string;
  subtitle?: string;
  dcType: 'DEBITO' | 'CREDITO';
  amountNominal: number;
  saldoAfter: number;
  secondaryEquiv: number;
}

export interface WalletStatementExportParams {
  walletName: string;
  walletCurrency: CurrencyCode;
  walletSubtitle: string;
  scopeLabel: string;
  scopeSlug: string;
  isUnfilteredAll: boolean;
  includeEquivColumn: boolean;
  activeRate: number;
  locale: 'es-VE' | 'en-US';
  generatedDateIso: string;
  generatedTimeStr: string;
  saldoActualNominal: number;
  saldoActualEquiv: number;
  saldoProyectadoNominal: number;
  saldoProyectadoEquiv: number;
  initialBalanceNominal: number;
  rows: WalletStatementExportRow[];
  pendingRows?: Transaction[];
}

export function exportWalletStatementPdf(params: WalletStatementExportParams): void {
  const {
    walletName,
    walletCurrency,
    walletSubtitle,
    scopeLabel,
    scopeSlug,
    isUnfilteredAll,
    includeEquivColumn,
    activeRate,
    locale,
    generatedDateIso,
    generatedTimeStr,
    saldoActualNominal,
    saldoActualEquiv,
    saldoProyectadoNominal,
    saldoProyectadoEquiv,
    initialBalanceNominal,
    rows,
    pendingRows = [],
  } = params;

  const isVes = walletCurrency === 'VES';
  const primaryCurr: CurrencyCode = isVes ? 'VES' : 'USD';
  const equivCurr: CurrencyCode = isVes ? 'USD' : 'VES';

  const totalCredits = rows
    .filter((r) => r.dcType === 'CREDITO')
    .reduce((acc, r) => acc + r.amountNominal, 0);
  const totalDebits = rows
    .filter((r) => r.dcType === 'DEBITO')
    .reduce((acc, r) => acc + r.amountNominal, 0);
  const creditsCount = rows.filter((r) => r.dcType === 'CREDITO').length;
  const debitsCount = rows.filter((r) => r.dcType === 'DEBITO').length;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  doc.setProperties({
    title: sanitizePdfText(`Estado de Cuenta - ${walletName} (${generatedDateIso})`),
    subject: sanitizePdfText(`Estado de cuenta de ${walletName} - ${scopeLabel}`),
    author: 'Gestión Financiera Personal',
  });

  let y = 12;

  // 1. Encabezado principal
  doc.setFillColor(...C_DARK);
  doc.roundedRect(MARGIN_X, y, CONTENT_W, 25, 3, 3, 'F');

  // Franja de acento superior
  doc.setFillColor(...C_PINK);
  doc.rect(MARGIN_X, y, 3.2, 25, 'F');

  doc.setTextColor(...C_WHITE);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(sanitizePdfText(`Estado de Cuenta: ${walletName}`), MARGIN_X + 7, y + 8.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(
    sanitizePdfText(
      `${walletSubtitle} | Moneda: ${walletCurrency} | Tasa ref.: ${formatearTasa(activeRate, locale)} Bs/$`
    ),
    MARGIN_X + 7,
    y + 14.5
  );
  doc.text(
    sanitizePdfText(`Alcance: ${scopeLabel} | Emitido: ${generatedDateIso} ${generatedTimeStr}`),
    MARGIN_X + 7,
    y + 20.2
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(
    `${rows.length} ${rows.length === 1 ? 'operacion' : 'operaciones'}`,
    MARGIN_X + CONTENT_W - 5,
    y + 12,
    { align: 'right' }
  );

  y += 29;

  // 2. Tarjetas de Resumen (4 columnas)
  const gap = 3;
  const cardW = (CONTENT_W - gap * 3) / 4;
  const cardH = 20;

  const summaryCards: Array<{
    label: string;
    value: string;
    sub: string;
    bg: RGB;
    border: RGB;
    titleColor: RGB;
  }> = [
    {
      label: 'SALDO ACTUAL',
      value: formatearMonto(saldoActualNominal, primaryCurr, locale),
      sub: `~ ${formatearMonto(saldoActualEquiv, equivCurr, locale)}`,
      bg: C_PINK_LIGHT,
      border: C_PINK,
      titleColor: C_PINK,
    },
    {
      label: 'SALDO PROYECTADO',
      value: formatearMonto(saldoProyectadoNominal, primaryCurr, locale),
      sub: `~ ${formatearMonto(saldoProyectadoEquiv, equivCurr, locale)}`,
      bg: C_SUBTLE_BG,
      border: C_BORDER,
      titleColor: C_MUTED,
    },
    {
      label: `CREDITOS (${creditsCount})`,
      value: `+${formatearMonto(totalCredits, primaryCurr, locale)}`,
      sub: isVes && activeRate > 0 ? `~ ${formatearMonto(totalCredits / activeRate, 'USD', locale)}` : 'Entradas en periodo',
      bg: C_GREEN_BG,
      border: C_GREEN,
      titleColor: C_GREEN,
    },
    {
      label: `DEBITOS (${debitsCount})`,
      value: `-${formatearMonto(totalDebits, primaryCurr, locale)}`,
      sub: isVes && activeRate > 0 ? `~ ${formatearMonto(totalDebits / activeRate, 'USD', locale)}` : 'Salidas en periodo',
      bg: C_RED_BG,
      border: C_RED,
      titleColor: C_RED,
    },
  ];

  summaryCards.forEach((card, idx) => {
    const cx = MARGIN_X + idx * (cardW + gap);
    doc.setFillColor(...card.bg);
    doc.setDrawColor(...card.border);
    doc.setLineWidth(0.3);
    doc.roundedRect(cx, y, cardW, cardH, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(...card.titleColor);
    doc.text(sanitizePdfText(card.label), cx + 3, y + 5.2);

    doc.setFontSize(9.8);
    doc.setTextColor(...C_DARK);
    doc.text(sanitizePdfText(card.value), cx + 3, y + 11.8, {
      maxWidth: cardW - 6,
    });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(...C_MUTED);
    doc.text(sanitizePdfText(card.sub), cx + 3, y + 17, {
      maxWidth: cardW - 6,
    });
  });

  y += cardH + 6;

  // 3. Tabla de Movimientos (Fecha/Hora, Ref, Descripción, Tipo, Monto, Saldo)
  const colDateW = 29;
  const colTypeW = 16;
  const colAmtW = 30;
  const colBalW = 30;
  const colDescW = CONTENT_W - colDateW - colTypeW - colAmtW - colBalW;

  const colDateX = MARGIN_X;
  const colDescX = colDateX + colDateW;
  const colTypeX = colDescX + colDescW;
  const colAmtRightX = colTypeX + colTypeW + colAmtW - 2;
  const colBalRightX = MARGIN_X + CONTENT_W - 2.5;

  const drawTableHeader = () => {
    doc.setFillColor(...C_DARK);
    doc.roundedRect(MARGIN_X, y, CONTENT_W, 8, 1.5, 1.5, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...C_WHITE);

    doc.text('Fecha / Hora / Ref.', colDateX + 2, y + 5.3);
    doc.text('Descripcion', colDescX + 2, y + 5.3);
    doc.text('Tipo', colTypeX + 1.5, y + 5.3);
    doc.text(`Monto (${primaryCurr})`, colAmtRightX, y + 5.3, { align: 'right' });
    doc.text(`Saldo (${primaryCurr})`, colBalRightX, y + 5.3, { align: 'right' });

    y += 9;
  };

  drawTableHeader();

  if (rows.length === 0) {
    doc.setFillColor(...C_SUBTLE_BG);
    doc.rect(MARGIN_X, y, CONTENT_W, 12, 'F');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...C_MUTED);
    doc.text(
      'No se encontraron movimientos registrados para los filtros seleccionados.',
      MARGIN_X + 4,
      y + 7.5
    );
    y += 14;
  } else {
    rows.forEach((row, index) => {
      const descSafe = sanitizePdfText(row.description);
      const subSafe = sanitizePdfText(row.subtitle || '');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      const descLines = doc.splitTextToSize(descSafe, colDescW - 4) as string[];

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      const subLines = subSafe
        ? (doc.splitTextToSize(subSafe, colDescW - 4) as string[])
        : [];

      const textHeight = 4 + descLines.length * 3.6 + subLines.length * 3.1 + 2;
      const minHeight = includeEquivColumn ? 12.5 : 10.5;
      const rowHeight = Math.max(minHeight, textHeight);

      if (y + rowHeight > BOTTOM_Y) {
        doc.addPage();
        y = TOP_Y;
        drawTableHeader();
      }

      if (index % 2 === 0) {
        doc.setFillColor(...C_SUBTLE_BG);
        doc.rect(MARGIN_X, y, CONTENT_W, rowHeight, 'F');
      }

      doc.setDrawColor(...C_BORDER);
      doc.setLineWidth(0.2);
      doc.line(MARGIN_X, y + rowHeight, MARGIN_X + CONTENT_W, y + rowHeight);

      // Fecha + Ref
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(...C_DARK);
      doc.text(sanitizePdfText(row.formattedDateTime), colDateX + 2, y + 4.8);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.6);
      doc.setTextColor(...C_MUTED);
      doc.text(sanitizePdfText(`Ref. ${row.reference}`), colDateX + 2, y + 8.6);

      // Descripción + Subtítulo
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(...C_DARK);
      let descY = y + 4.8;
      for (const line of descLines) {
        doc.text(line, colDescX + 2, descY);
        descY += 3.6;
      }
      if (subLines.length > 0) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7);
        doc.setTextColor(...C_MUTED);
        for (const line of subLines) {
          doc.text(line, colDescX + 2, descY);
          descY += 3.1;
        }
      }

      // Tipo
      const isDebit = row.dcType === 'DEBITO';
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.3);
      doc.setTextColor(...(isDebit ? C_RED : C_GREEN));
      doc.text(isDebit ? 'DEBITO' : 'CREDITO', colTypeX + 1.5, y + 5.2);

      // Monto
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(...(isDebit ? C_RED : C_GREEN));
      const amtLabel = `${isDebit ? '-' : '+'}${formatearMonto(row.amountNominal, primaryCurr, locale)}`;
      doc.text(sanitizePdfText(amtLabel), colAmtRightX, y + 5, { align: 'right' });

      if (includeEquivColumn) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.7);
        doc.setTextColor(...C_MUTED);
        doc.text(
          sanitizePdfText(`~ ${formatearMonto(row.secondaryEquiv, equivCurr, locale)}`),
          colAmtRightX,
          y + 8.8,
          { align: 'right' }
        );
      }

      // Saldo progresivo
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(...C_DARK);
      doc.text(
        sanitizePdfText(formatearMonto(row.saldoAfter, primaryCurr, locale)),
        colBalRightX,
        y + 5,
        { align: 'right' }
      );

      if (includeEquivColumn && activeRate > 0) {
        const balEquiv = isVes ? row.saldoAfter / activeRate : row.saldoAfter * activeRate;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.7);
        doc.setTextColor(...C_MUTED);
        doc.text(
          sanitizePdfText(`~ ${formatearMonto(balEquiv, equivCurr, locale)}`),
          colBalRightX,
          y + 8.8,
          { align: 'right' }
        );
      }

      y += rowHeight;
    });
  }

  // Fila de Saldo Inicial de Apertura (cuando no hay filtros restrictivos)
  if (isUnfilteredAll) {
    if (y + 11 > BOTTOM_Y) {
      doc.addPage();
      y = TOP_Y;
    }
    doc.setFillColor(...C_SUBTLE_BG);
    doc.setDrawColor(...C_BORDER);
    doc.rect(MARGIN_X, y, CONTENT_W, 9.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...C_MUTED);
    doc.text('Apertura', colDateX + 2, y + 6);
    doc.text('Saldo inicial de apertura de cuenta', colDescX + 2, y + 6);
    doc.text('BASE', colTypeX + 1.5, y + 6);

    const openStr = sanitizePdfText(formatearMonto(initialBalanceNominal, primaryCurr, locale));
    doc.text(openStr, colAmtRightX, y + 6, { align: 'right' });
    doc.setTextColor(...C_DARK);
    doc.text(openStr, colBalRightX, y + 6, { align: 'right' });

    y += 11;
  }

  // Pendientes programados (si existen)
  if (pendingRows.length > 0) {
    if (y + 20 > BOTTOM_Y) {
      doc.addPage();
      y = TOP_Y;
    }
    y += 4;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...C_DARK);
    doc.text(
      `Movimientos pendientes programados (${pendingRows.length}) - No afectan saldo actual`,
      MARGIN_X,
      y + 4
    );
    y += 7;

    pendingRows.forEach((pt) => {
      if (y + 7 > BOTTOM_Y) {
        doc.addPage();
        y = TOP_Y;
      }
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(...C_MUTED);
      doc.text(sanitizePdfText(pt.date), MARGIN_X + 2, y + 4.5);
      doc.setTextColor(...C_DARK);
      doc.text(sanitizePdfText(pt.description), MARGIN_X + 24, y + 4.5, {
        maxWidth: CONTENT_W - 60,
      });
      doc.setFont('helvetica', 'bold');
      doc.text(
        sanitizePdfText(
          `${pt.type === 'income' ? '+' : '-'}${formatearMonto(pt.amount, pt.currency, locale)}`
        ),
        MARGIN_X + CONTENT_W - 2,
        y + 4.5,
        { align: 'right' }
      );
      y += 6.5;
    });
  }

  // Pie de páginas
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...C_MUTED);
    doc.text(
      sanitizePdfText(`Estado de Cuenta - ${walletName} | Generado el ${generatedDateIso}`),
      MARGIN_X,
      PAGE_H - 8
    );
    doc.text(`Pagina ${p} de ${totalPages}`, PAGE_W - MARGIN_X, PAGE_H - 8, {
      align: 'right',
    });
  }

  const fileSlug = buildSafeFileSlug(walletName);
  doc.save(`estado_cuenta_${fileSlug}_${scopeSlug}.pdf`);
}

export function exportWalletStatementExcel(params: WalletStatementExportParams): void {
  const {
    walletName,
    walletCurrency,
    walletSubtitle,
    scopeLabel,
    scopeSlug,
    isUnfilteredAll,
    activeRate,
    generatedDateIso,
    generatedTimeStr,
    saldoActualNominal,
    saldoActualEquiv,
    saldoProyectadoNominal,
    saldoProyectadoEquiv,
    initialBalanceNominal,
    rows,
    pendingRows = [],
  } = params;

  const isVes = walletCurrency === 'VES';
  const primaryCurr = isVes ? 'VES' : 'USD';
  const equivCurr = isVes ? 'USD' : 'VES';

  const totalCredits = Number(
    rows
      .filter((r) => r.dcType === 'CREDITO')
      .reduce((acc, r) => acc + r.amountNominal, 0)
      .toFixed(2)
  );
  const totalDebits = Number(
    rows
      .filter((r) => r.dcType === 'DEBITO')
      .reduce((acc, r) => acc + r.amountNominal, 0)
      .toFixed(2)
  );
  const netDelta = Number((totalCredits - totalDebits).toFixed(2));

  const sheetData: Array<Array<string | number>> = [
    ['ESTADO DE CUENTA DE BILLETERA'],
    ['Cuenta / Billetera', walletName, 'Moneda Principal', primaryCurr],
    ['Banco / Tipo', walletSubtitle, 'Tasa de Referencia (Bs/$)', Number(activeRate.toFixed(2))],
    ['Alcance / Filtros', scopeLabel, 'Fecha de Emisión', `${generatedDateIso} ${generatedTimeStr}`],
    [
      `Saldo Actual (${primaryCurr})`,
      Number(saldoActualNominal.toFixed(2)),
      `Equivalente (${equivCurr})`,
      Number(saldoActualEquiv.toFixed(2)),
    ],
    [
      `Saldo Proyectado (${primaryCurr})`,
      Number(saldoProyectadoNominal.toFixed(2)),
      `Equivalente Proyectado (${equivCurr})`,
      Number(saldoProyectadoEquiv.toFixed(2)),
    ],
    [],
    [
      'Fecha y Hora',
      'Fecha Contable',
      'Referencia',
      'Descripción',
      'Detalle / Origen',
      'Tipo',
      `Crédito (${primaryCurr})`,
      `Débito (${primaryCurr})`,
      `Monto Neto (${primaryCurr})`,
      `Equivalente (${equivCurr})`,
      `Saldo Progresivo (${primaryCurr})`,
      `Equiv. Saldo (${equivCurr})`,
    ],
  ];

  for (const row of rows) {
    const isDebit = row.dcType === 'DEBITO';
    const creditVal = isDebit ? 0 : Number(row.amountNominal.toFixed(2));
    const debitVal = isDebit ? Number(row.amountNominal.toFixed(2)) : 0;
    const netVal = isDebit
      ? -Number(row.amountNominal.toFixed(2))
      : Number(row.amountNominal.toFixed(2));
    const balEquiv =
      activeRate > 0
        ? Number((isVes ? row.saldoAfter / activeRate : row.saldoAfter * activeRate).toFixed(2))
        : 0;

    sheetData.push([
      row.formattedDateTime,
      row.date,
      row.reference,
      row.description,
      row.subtitle || '',
      isDebit ? 'DEBITO' : 'CREDITO',
      creditVal,
      debitVal,
      netVal,
      Number(row.secondaryEquiv.toFixed(2)),
      Number(row.saldoAfter.toFixed(2)),
      balEquiv,
    ]);
  }

  if (isUnfilteredAll) {
    const openEquiv =
      activeRate > 0
        ? Number(
            (isVes
              ? initialBalanceNominal / activeRate
              : initialBalanceNominal * activeRate
            ).toFixed(2)
          )
        : 0;
    sheetData.push([
      'Apertura',
      '',
      'APERTURA',
      'Saldo inicial de apertura de cuenta',
      '',
      'BASE',
      Number(initialBalanceNominal.toFixed(2)),
      0,
      Number(initialBalanceNominal.toFixed(2)),
      openEquiv,
      Number(initialBalanceNominal.toFixed(2)),
      openEquiv,
    ]);
  }

  sheetData.push([]);
  sheetData.push([
    'TOTALES DEL REPORTE',
    '',
    `${rows.length} movs.`,
    '',
    '',
    '',
    totalCredits,
    totalDebits,
    netDelta,
    '',
    Number(saldoActualNominal.toFixed(2)),
    Number(saldoActualEquiv.toFixed(2)),
  ]);

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(sheetData);
  ws['!cols'] = [
    { wch: 19 }, // Fecha y Hora
    { wch: 14 }, // Fecha Contable
    { wch: 16 }, // Referencia
    { wch: 42 }, // Descripción
    { wch: 24 }, // Detalle
    { wch: 10 }, // Tipo
    { wch: 16 }, // Crédito
    { wch: 16 }, // Débito
    { wch: 17 }, // Monto Neto
    { wch: 17 }, // Equivalente
    { wch: 19 }, // Saldo Progresivo
    { wch: 17 }, // Equiv. Saldo
  ];
  XLSX.utils.book_append_sheet(wb, ws, 'Estado de Cuenta');

  if (pendingRows.length > 0) {
    const pendingSheet: Array<Array<string | number>> = [
      ['MOVIMIENTOS PENDIENTES PROGRAMADOS (NO AFECTAN SALDO ACTUAL)'],
      ['Cuenta', walletName, 'Fecha Emisión', generatedDateIso],
      [],
      ['Fecha Programada', 'Tipo', 'Descripción', 'Moneda', 'Monto', 'Equiv. USD'],
      ...pendingRows.map((pt) => [
        pt.date,
        pt.type === 'income' ? 'CREDITO' : 'DEBITO',
        pt.description,
        pt.currency,
        Number((pt.amount || 0).toFixed(2)),
        Number((pt.amountUsd || 0).toFixed(2)),
      ]),
    ];
    const wsPending = XLSX.utils.aoa_to_sheet(pendingSheet);
    wsPending['!cols'] = [
      { wch: 16 },
      { wch: 12 },
      { wch: 42 },
      { wch: 10 },
      { wch: 16 },
      { wch: 14 },
    ];
    XLSX.utils.book_append_sheet(wb, wsPending, 'Pendientes');
  }

  const fileSlug = buildSafeFileSlug(walletName);
  XLSX.writeFile(wb, `estado_cuenta_${fileSlug}_${scopeSlug}.xlsx`);
}
