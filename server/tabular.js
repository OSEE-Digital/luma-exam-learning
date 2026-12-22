import { inflateRawSync } from "node:zlib";

const decodeXml = (value) =>
  String(value)
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) =>
      String.fromCodePoint(Number.parseInt(hex, 16)),
    )
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)));

export function parseCsv(input) {
  const text = String(input ?? "").replace(/^\uFEFF/, "");
  const sampleLine =
    text
      .split(/\r?\n/)
      .find((line) => line.trim() !== "") || "";
  const countDelimiter = (delimiter) => {
    let count = 0;
    let inQuotes = false;
    for (const ch of sampleLine) {
      if (ch === '"') inQuotes = !inQuotes;
      else if (!inQuotes && ch === delimiter) count += 1;
    }
    return count;
  };
  const delimiter = [",", ";", "\t"].reduce((best, candidate) =>
    countDelimiter(candidate) > countDelimiter(best) ? candidate : best,
  );
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }
    if (ch === '"') {
      quoted = true;
    } else if (ch === delimiter) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else if (ch !== "\r") {
      cell += ch;
    }
  }
  if (cell.length || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

function readZipEntries(buffer) {
  let eocd = -1;
  for (
    let i = buffer.length - 22;
    i >= Math.max(0, buffer.length - 66000);
    i -= 1
  ) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("File XLSX tidak valid.");
  const count = buffer.readUInt16LE(eocd + 10);
  let offset = buffer.readUInt32LE(eocd + 16);
  const entries = new Map();
  for (let i = 0; i < count; i += 1) {
    if (buffer.readUInt32LE(offset) !== 0x02014b50)
      throw new Error("Direktori ZIP tidak valid.");
    const method = buffer.readUInt16LE(offset + 10);
    const compressedSize = buffer.readUInt32LE(offset + 20);
    const nameLength = buffer.readUInt16LE(offset + 28);
    const extraLength = buffer.readUInt16LE(offset + 30);
    const commentLength = buffer.readUInt16LE(offset + 32);
    const localOffset = buffer.readUInt32LE(offset + 42);
    const name = buffer
      .slice(offset + 46, offset + 46 + nameLength)
      .toString("utf8");
    offset += 46 + nameLength + extraLength + commentLength;
    if (!name.endsWith(".xml") && !name.endsWith(".rels")) continue;
    const localNameLength = buffer.readUInt16LE(localOffset + 26);
    const localExtraLength = buffer.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + localNameLength + localExtraLength;
    const raw = buffer.slice(dataStart, dataStart + compressedSize);
    let content;
    if (method === 0) content = raw;
    else if (method === 8) {
      try {
        content = inflateRawSync(raw, { maxOutputLength: 20 * 1024 * 1024 });
      } catch {
        throw Object.assign(new Error("File XLSX terlalu besar atau rusak."), {
          status: 400,
        });
      }
    } else continue;
    entries.set(name, content.toString("utf8"));
  }
  return entries;
}

function parseSharedStrings(xml) {
  if (!xml) return [];
  const strings = [];
  const siMatches = xml.match(/<si[\s>][\s\S]*?<\/si>/g) || [];
  for (const si of siMatches) {
    const texts = [...si.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) =>
      decodeXml(m[1]),
    );
    strings.push(texts.join(""));
  }
  return strings;
}

function columnIndex(ref) {
  const letters = /^[A-Z]+/i.exec(ref)?.[0]?.toUpperCase() || "A";
  let index = 0;
  for (const ch of letters) index = index * 26 + (ch.charCodeAt(0) - 64);
  return index - 1;
}

function parseSheetRows(xml, shared) {
  const rows = [];
  const rowMatches = xml.match(/<row[\s>][\s\S]*?<\/row>/g) || [];
  for (const rowXml of rowMatches) {
    const values = [];
    const cellMatches = rowXml.match(/<c[\s>][\s\S]*?(?:\/>|<\/c>)/g) || [];
    for (const cellXml of cellMatches) {
      const ref = /r="([A-Z]+\d+)"/i.exec(cellXml)?.[1] || "";
      const type = /\st="([^"]+)"/.exec(cellXml)?.[1];
      let value = "";
      if (type === "inlineStr") {
        const texts = [
          ...cellXml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g),
        ].map((m) => decodeXml(m[1]));
        value = texts.join("");
      } else {
        const v = /<v>([\s\S]*?)<\/v>/.exec(cellXml)?.[1];
        if (v !== undefined) {
          if (type === "s") value = shared[Number(v)] ?? "";
          else value = decodeXml(v);
        }
      }
      const col = ref ? columnIndex(ref) : values.length;
      while (values.length < col) values.push("");
      values[col] = value;
    }
    if (values.some((v) => String(v).trim() !== "")) rows.push(values);
  }
  return rows;
}

export function parseXlsx(buffer) {
  const entries = readZipEntries(buffer);
  const shared = parseSharedStrings(entries.get("xl/sharedStrings.xml"));
  const sheetNames = [...entries.keys()]
    .filter((name) => /^xl\/worksheets\/sheet\d+\.xml$/.test(name))
    .sort((a, b) => {
      const na = Number(/sheet(\d+)/.exec(a)?.[1] || 0);
      const nb = Number(/sheet(\d+)/.exec(b)?.[1] || 0);
      return na - nb;
    });
  if (!sheetNames.length) throw new Error("Worksheet XLSX tidak ditemukan.");
  const rows = [];
  let headerSignature = null;
  for (const sheetName of sheetNames) {
    const sheetRows = parseSheetRows(entries.get(sheetName), shared);
    if (!sheetRows.length) continue;
    const signature = sheetRows[0]
      .map((cell) => String(cell ?? "").trim().toLowerCase())
      .join("|");
    if (!rows.length) {
      rows.push(...sheetRows);
      headerSignature = signature;
    } else if (signature === headerSignature) {
      rows.push(...sheetRows.slice(1));
    } else {
      rows.push(...sheetRows);
    }
  }
  return rows;
}

export function rowsToObjects(rows) {
  if (!Array.isArray(rows) || rows.length === 0) return [];
  const header = rows[0].map((cell) =>
    String(cell ?? "")
      .trim()
      .toLowerCase(),
  );
  return rows
    .slice(1)
    .filter((row) => row.some((cell) => String(cell ?? "").trim() !== ""))
    .map((row) =>
      Object.fromEntries(
        header.map((key, index) => [key, String(row[index] ?? "").trim()]),
      ),
    );
}

export function parseTabularFile({ filename = "", content }) {
  const ext = String(filename).toLowerCase().split(".").pop() || "";
  if (ext === "xlsx") return parseXlsx(content);
  if (ext === "csv" || ext === "txt" || ext === "excel" || ext === "")
    return parseCsv(
      Buffer.isBuffer(content) ? content.toString("utf8") : content,
    );
  throw Object.assign(new Error("Format file harus CSV atau XLSX."), {
    status: 400,
  });
}
