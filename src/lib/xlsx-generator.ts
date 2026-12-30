// Gerador XLSX nativo (OpenXML Spreadsheet) client-side sem dependências externas.
// Adaptado de MinhaGuaiaca com sanitização contra Formula Injection (OWASP M-5).

const CRC_TABLE = new Int32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[i] = c;
}

function calcularCrc32(bytes: Uint8Array): number {
  let crc = -1;
  for (let i = 0; i < bytes.length; i++) {
    crc = (crc >>> 8) ^ CRC_TABLE[(crc ^ bytes[i]) & 0xff];
  }
  return (crc ^ -1) >>> 0;
}

interface ZipEntry {
  name: string;
  data: Uint8Array;
}

function empacotarZip(arquivos: ZipEntry[]): Uint8Array {
  const chunks: Uint8Array[] = [];
  const cdHeaders: Uint8Array[] = [];
  let offset = 0;
  const encoder = new TextEncoder();

  for (const arq of arquivos) {
    const nomeBytes = encoder.encode(arq.name);
    const crc = calcularCrc32(arq.data);
    const size = arq.data.length;

    const localHdr = new Uint8Array(30 + nomeBytes.length);
    const vLocal = new DataView(localHdr.buffer);
    vLocal.setUint32(0, 0x04034b50, true);
    vLocal.setUint16(4, 20, true);
    vLocal.setUint16(6, 0x0800, true);
    vLocal.setUint16(8, 0, true);
    vLocal.setUint16(10, 0, true);
    vLocal.setUint16(12, 0, true);
    vLocal.setUint32(14, crc, true);
    vLocal.setUint32(18, size, true);
    vLocal.setUint32(22, size, true);
    vLocal.setUint16(26, nomeBytes.length, true);
    vLocal.setUint16(28, 0, true);
    localHdr.set(nomeBytes, 30);

    chunks.push(localHdr, arq.data);

    const cdHdr = new Uint8Array(46 + nomeBytes.length);
    const vCd = new DataView(cdHdr.buffer);
    vCd.setUint32(0, 0x02014b50, true);
    vCd.setUint16(4, 20, true);
    vCd.setUint16(6, 20, true);
    vCd.setUint16(8, 0x0800, true);
    vCd.setUint16(10, 0, true);
    vCd.setUint16(12, 0, true);
    vCd.setUint16(14, 0, true);
    vCd.setUint32(16, crc, true);
    vCd.setUint32(20, size, true);
    vCd.setUint32(24, size, true);
    vCd.setUint16(28, nomeBytes.length, true);
    vCd.setUint16(30, 0, true);
    vCd.setUint16(32, 0, true);
    vCd.setUint16(34, 0, true);
    vCd.setUint16(36, 0, true);
    vCd.setUint32(38, 0, true);
    vCd.setUint32(42, offset, true);
    cdHdr.set(nomeBytes, 46);

    cdHeaders.push(cdHdr);
    offset += localHdr.length + size;
  }

  const cdOffset = offset;
  let cdSize = 0;
  cdHeaders.forEach((h) => {
    cdSize += h.length;
  });

  const eocd = new Uint8Array(22);
  const vEocd = new DataView(eocd.buffer);
  vEocd.setUint32(0, 0x06054b50, true);
  vEocd.setUint16(4, 0, true);
  vEocd.setUint16(6, 0, true);
  vEocd.setUint16(8, arquivos.length, true);
  vEocd.setUint16(10, arquivos.length, true);
  vEocd.setUint32(12, cdSize, true);
  vEocd.setUint32(16, cdOffset, true);
  vEocd.setUint16(20, 0, true);

  const result = new Uint8Array(offset + cdSize + 22);
  let pos = 0;
  for (const c of chunks) {
    result.set(c, pos);
    pos += c.length;
  }
  for (const h of cdHeaders) {
    result.set(h, pos);
    pos += h.length;
  }
  result.set(eocd, pos);
  return result;
}

export function sanitizarCelula(valor: string): string {
  const s = String(valor ?? '');
  if (/^[\t\r\n]/.test(s) || /^\s*[=+\-@]/.test(s)) {
    return `'${s}`;
  }
  return s;
}

function escapeXml(str: string): string {
  const s = str as unknown as { toWellFormed?: () => string };
  const bemFormada = typeof s.toWellFormed === 'function' ? s.toWellFormed() : str;
  return bemFormada
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function colRef(index: number): string {
  let col = '';
  let n = index;
  while (n >= 0) {
    col = String.fromCharCode((n % 26) + 65) + col;
    n = Math.floor(n / 26) - 1;
  }
  return col;
}

export type CelulaXlsx = string | number | null | undefined;

export interface PlanilhaXlsx {
  nome: string;
  cabecalhos: string[];
  linhas: CelulaXlsx[][];
}

function gerarXmlPlanilha(planilha: PlanilhaXlsx): string {
  const rowsXml: string[] = [];

  // Cabeçalho (row 1, style 1 = negrito)
  const headerCells = planilha.cabecalhos
    .map((h, ci) => {
      const ref = `${colRef(ci)}1`;
      return `<c r="${ref}" t="inlineStr" s="1"><is><t>${escapeXml(sanitizarCelula(h))}</t></is></c>`;
    })
    .join('');
  rowsXml.push(`<row r="1">${headerCells}</row>`);

  planilha.linhas.forEach((linha, ri) => {
    const rNum = ri + 2;
    const cells = linha
      .map((val, ci) => {
        const ref = `${colRef(ci)}${rNum}`;
        if (val === null || val === undefined || val === '') {
          return `<c r="${ref}" t="inlineStr"><is><t></t></is></c>`;
        }
        if (typeof val === 'number' && Number.isFinite(val)) {
          return `<c r="${ref}" s="2"><v>${val}</v></c>`;
        }
        const safe = escapeXml(sanitizarCelula(String(val)));
        return `<c r="${ref}" t="inlineStr"><is><t>${safe}</t></is></c>`;
      })
      .join('');
    rowsXml.push(`<row r="${rNum}">${cells}</row>`);
  });

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>${rowsXml.join('')}</sheetData>
</worksheet>`;
}

export function gerarXlsxBytes(planilhas: PlanilhaXlsx[]): Uint8Array {
  const encoder = new TextEncoder();

  const contentTypesOverrides = planilhas
    .map(
      (_, idx) =>
        `<Override PartName="/xl/worksheets/sheet${idx + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
    )
    .join('');

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  ${contentTypesOverrides}
</Types>`;

  const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const sheetsTags = planilhas
    .map((p, idx) => {
      const nomeLimpo = escapeXml(p.nome.replace(/[\\/*?:\[\]]/g, '').slice(0, 31) || `Planilha${idx + 1}`);
      return `<sheet name="${nomeLimpo}" sheetId="${idx + 1}" r:id="rId${idx + 1}"/>`;
    })
    .join('');

  const workbook = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>${sheetsTags}</sheets>
</workbook>`;

  const wbRelsItems = planilhas
    .map(
      (_, idx) =>
        `<Relationship Id="rId${idx + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${idx + 1}.xml"/>`
    )
    .join('');

  const wbRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${wbRelsItems}
  <Relationship Id="rId${planilhas.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="2">
    <font><sz val="11"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><name val="Calibri"/></font>
  </fonts>
  <fills count="2">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
  </fills>
  <borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="3">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>
    <xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
  </cellXfs>
</styleSheet>`;

  const arquivos: ZipEntry[] = [
    { name: '[Content_Types].xml', data: encoder.encode(contentTypes) },
    { name: '_rels/.rels', data: encoder.encode(rootRels) },
    { name: 'xl/workbook.xml', data: encoder.encode(workbook) },
    { name: 'xl/_rels/workbook.xml.rels', data: encoder.encode(wbRels) },
    { name: 'xl/styles.xml', data: encoder.encode(styles) },
    ...planilhas.map((p, idx) => ({
      name: `xl/worksheets/sheet${idx + 1}.xml`,
      data: encoder.encode(gerarXmlPlanilha(p)),
    })),
  ];

  return empacotarZip(arquivos);
}
