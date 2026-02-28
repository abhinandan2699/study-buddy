import { jsPDF } from 'jspdf';

// Clemson branding colors (RGB)
const PURPLE = [82, 45, 128] as const;
const ORANGE = [245, 102, 0] as const;
const TEXT_DARK = [31, 41, 55] as const;
const TEXT_MUTED = [107, 114, 128] as const;
const BORDER = [221, 225, 231] as const;
const CODE_BG = [240, 242, 245] as const;
const PAGE_NUM_COLOR = [156, 163, 175] as const;

// Layout (mm, A4)
const PAGE_W = 210;
const PAGE_H = 297;
const ML = 20; // margin left
const MR = 20;
const MT = 28; // margin top (below header)
const MB = 22; // margin bottom (above page number)
const CW = PAGE_W - ML - MR; // content width

// Typography (pt)
const FONT_H1 = 18;
const FONT_H2 = 15;
const FONT_H3 = 13;
const FONT_BODY = 11;
const FONT_CODE = 9.5;
const FONT_SMALL = 8.5;

// Spacing (mm)
const SP_H1 = 6;
const SP_H2 = 5;
const SP_H3 = 4;
const SP_PARA = 4;
const SP_LIST = 2.5;
const SP_CODE = 5;
const SP_HR = 6;
const SP_BQ = 4;

// Block types
type BlockType = 'h1' | 'h2' | 'h3' | 'paragraph' | 'ul' | 'ol' | 'blockquote' | 'hr' | 'code';

interface PdfBlock {
  type: BlockType;
  text: string;
  listNum?: number;
}

/** Strip markdown inline markers for clean PDF text */
function stripInline(text: string): string {
  return text
    .replace(/\*\*(.*?)\*\*/g, '$1')   // bold
    .replace(/\*(.*?)\*/g, '$1')        // italic
    .replace(/`([^`]+)`/g, '$1')        // inline code
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1') // links → text only
    .trim();
}

/** Parse markdown string into block-level elements */
function parseBlocks(md: string): PdfBlock[] {
  const lines = md.split('\n');
  const blocks: PdfBlock[] = [];
  let inCode = false;
  let codeBuf = '';
  let olCounter = 0;

  for (const line of lines) {
    // Code fence
    if (line.trim().startsWith('```')) {
      if (inCode) {
        blocks.push({ type: 'code', text: codeBuf.trimEnd() });
        codeBuf = '';
      }
      inCode = !inCode;
      continue;
    }
    if (inCode) {
      codeBuf += line + '\n';
      continue;
    }

    const t = line.trim();
    if (!t) {
      olCounter = 0;
      continue;
    }

    if (t.startsWith('### '))       blocks.push({ type: 'h3', text: stripInline(t.slice(4)) });
    else if (t.startsWith('## '))   blocks.push({ type: 'h2', text: stripInline(t.slice(3)) });
    else if (t.startsWith('# '))    blocks.push({ type: 'h1', text: stripInline(t.slice(2)) });
    else if (t === '---' || t === '***' || t === '___') blocks.push({ type: 'hr', text: '' });
    else if (t.startsWith('> '))    blocks.push({ type: 'blockquote', text: stripInline(t.slice(2)) });
    else if (t.startsWith('- ') || t.startsWith('* ')) {
      olCounter = 0;
      blocks.push({ type: 'ul', text: stripInline(t.slice(2)) });
    }
    else if (/^\d+\.\s/.test(t)) {
      olCounter++;
      blocks.push({ type: 'ol', text: stripInline(t.replace(/^\d+\.\s/, '')), listNum: olCounter });
    }
    else blocks.push({ type: 'paragraph', text: stripInline(t) });
  }

  // Close unclosed code fence
  if (inCode && codeBuf) {
    blocks.push({ type: 'code', text: codeBuf.trimEnd() });
  }

  return blocks;
}

function setColor(doc: jsPDF, rgb: readonly [number, number, number]) {
  doc.setTextColor(rgb[0], rgb[1], rgb[2]);
}

function drawHeader(doc: jsPDF) {
  // Purple bar
  doc.setFillColor(PURPLE[0], PURPLE[1], PURPLE[2]);
  doc.rect(0, 0, PAGE_W, 8, 'F');

  // "StudyBuddy" text
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  setColor(doc, PURPLE);
  doc.text('StudyBuddy', ML, 15);

  // Right side label
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  setColor(doc, ORANGE);
  doc.text('Study Guide', PAGE_W - MR, 15, { align: 'right' });

  // Orange accent line
  doc.setDrawColor(ORANGE[0], ORANGE[1], ORANGE[2]);
  doc.setLineWidth(0.5);
  doc.line(ML, 18, PAGE_W - MR, 18);
}

function drawPageNumber(doc: jsPDF, num: number) {
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(FONT_SMALL);
  setColor(doc, PAGE_NUM_COLOR);
  doc.text(`Page ${num}`, PAGE_W / 2, PAGE_H - 10, { align: 'center' });
}

/** Estimate height of wrapped text at a given font size */
function textHeight(doc: jsPDF, text: string, fontSize: number, maxWidth: number, lineHeightFactor = 1.4): number {
  doc.setFontSize(fontSize);
  const lines = doc.splitTextToSize(text, maxWidth);
  const lineH = (fontSize * 0.3528) * lineHeightFactor; // pt → mm * factor
  return lines.length * lineH;
}

function needsNewPage(currentY: number, blockH: number): boolean {
  return currentY + blockH > PAGE_H - MB;
}

export function exportMessageToPdf(markdownText: string): void {
  if (!markdownText.trim()) return;

  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  let y = MT;
  let pageNum = 1;

  drawHeader(doc);

  const blocks = parseBlocks(markdownText);

  for (const block of blocks) {
    switch (block.type) {
      case 'h1': {
        const h = textHeight(doc, block.text, FONT_H1, CW) + SP_H1;
        if (needsNewPage(y, h)) { drawPageNumber(doc, pageNum); doc.addPage(); pageNum++; y = MT; drawHeader(doc); }
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(FONT_H1);
        setColor(doc, PURPLE);
        const lines = doc.splitTextToSize(block.text, CW);
        doc.text(lines, ML, y);
        const textH = lines.length * (FONT_H1 * 0.3528 * 1.4);
        y += textH;
        // Underline
        doc.setDrawColor(PURPLE[0], PURPLE[1], PURPLE[2]);
        doc.setLineWidth(0.4);
        doc.line(ML, y + 1, ML + CW, y + 1);
        y += SP_H1;
        break;
      }
      case 'h2': {
        const h = textHeight(doc, block.text, FONT_H2, CW) + SP_H2;
        if (needsNewPage(y, h)) { drawPageNumber(doc, pageNum); doc.addPage(); pageNum++; y = MT; drawHeader(doc); }
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(FONT_H2);
        setColor(doc, PURPLE);
        const lines = doc.splitTextToSize(block.text, CW);
        doc.text(lines, ML, y);
        y += lines.length * (FONT_H2 * 0.3528 * 1.4) + SP_H2;
        break;
      }
      case 'h3': {
        const h = textHeight(doc, block.text, FONT_H3, CW) + SP_H3;
        if (needsNewPage(y, h)) { drawPageNumber(doc, pageNum); doc.addPage(); pageNum++; y = MT; drawHeader(doc); }
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(FONT_H3);
        setColor(doc, TEXT_DARK);
        const lines = doc.splitTextToSize(block.text, CW);
        doc.text(lines, ML, y);
        y += lines.length * (FONT_H3 * 0.3528 * 1.4) + SP_H3;
        break;
      }
      case 'paragraph': {
        const h = textHeight(doc, block.text, FONT_BODY, CW) + SP_PARA;
        if (needsNewPage(y, h)) { drawPageNumber(doc, pageNum); doc.addPage(); pageNum++; y = MT; drawHeader(doc); }
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(FONT_BODY);
        setColor(doc, TEXT_DARK);
        const lines = doc.splitTextToSize(block.text, CW);
        doc.text(lines, ML, y);
        y += lines.length * (FONT_BODY * 0.3528 * 1.4) + SP_PARA;
        break;
      }
      case 'ul': {
        const itemW = CW - 8;
        const h = textHeight(doc, block.text, FONT_BODY, itemW) + SP_LIST;
        if (needsNewPage(y, h)) { drawPageNumber(doc, pageNum); doc.addPage(); pageNum++; y = MT; drawHeader(doc); }
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(FONT_BODY);
        setColor(doc, TEXT_DARK);
        // Bullet
        doc.setFillColor(PURPLE[0], PURPLE[1], PURPLE[2]);
        doc.circle(ML + 2.5, y - 1.2, 0.8, 'F');
        const lines = doc.splitTextToSize(block.text, itemW);
        doc.text(lines, ML + 8, y);
        y += lines.length * (FONT_BODY * 0.3528 * 1.4) + SP_LIST;
        break;
      }
      case 'ol': {
        const itemW = CW - 10;
        const h = textHeight(doc, block.text, FONT_BODY, itemW) + SP_LIST;
        if (needsNewPage(y, h)) { drawPageNumber(doc, pageNum); doc.addPage(); pageNum++; y = MT; drawHeader(doc); }
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(FONT_BODY);
        setColor(doc, PURPLE);
        doc.text(`${block.listNum}.`, ML, y);
        doc.setFont('helvetica', 'normal');
        setColor(doc, TEXT_DARK);
        const lines = doc.splitTextToSize(block.text, itemW);
        doc.text(lines, ML + 10, y);
        y += lines.length * (FONT_BODY * 0.3528 * 1.4) + SP_LIST;
        break;
      }
      case 'blockquote': {
        const bqW = CW - 10;
        const h = textHeight(doc, block.text, FONT_BODY, bqW) + SP_BQ;
        if (needsNewPage(y, h)) { drawPageNumber(doc, pageNum); doc.addPage(); pageNum++; y = MT; drawHeader(doc); }
        // Orange bar
        doc.setFillColor(ORANGE[0], ORANGE[1], ORANGE[2]);
        const lines = doc.splitTextToSize(block.text, bqW);
        const bqH = lines.length * (FONT_BODY * 0.3528 * 1.4);
        doc.rect(ML, y - 3.5, 1.5, bqH + 2, 'F');
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(FONT_BODY);
        setColor(doc, TEXT_MUTED);
        doc.text(lines, ML + 10, y);
        y += bqH + SP_BQ;
        break;
      }
      case 'hr': {
        if (needsNewPage(y, SP_HR)) { drawPageNumber(doc, pageNum); doc.addPage(); pageNum++; y = MT; drawHeader(doc); }
        doc.setDrawColor(BORDER[0], BORDER[1], BORDER[2]);
        doc.setLineWidth(0.3);
        doc.line(ML, y, ML + CW, y);
        y += SP_HR;
        break;
      }
      case 'code': {
        const codeLines = block.text.split('\n');
        const codeH = codeLines.length * (FONT_CODE * 0.3528 * 1.35) + 6;
        if (needsNewPage(y, codeH + SP_CODE)) { drawPageNumber(doc, pageNum); doc.addPage(); pageNum++; y = MT; drawHeader(doc); }
        // Background rect
        doc.setFillColor(CODE_BG[0], CODE_BG[1], CODE_BG[2]);
        doc.roundedRect(ML, y - 3, CW, codeH, 2, 2, 'F');
        doc.setFont('courier', 'normal');
        doc.setFontSize(FONT_CODE);
        setColor(doc, TEXT_DARK);
        let codeY = y;
        const codeLineH = FONT_CODE * 0.3528 * 1.35;
        for (const cl of codeLines) {
          doc.text(cl, ML + 4, codeY);
          codeY += codeLineH;
        }
        y += codeH + SP_CODE;
        break;
      }
    }
  }

  // Final page number
  drawPageNumber(doc, pageNum);

  // Generate filename
  const now = new Date();
  const ts = now.toISOString().replace(/[-:T]/g, '').slice(0, 15);
  doc.save(`studybuddy-export-${ts}.pdf`);
}
