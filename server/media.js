import {
  createReadStream,
  existsSync,
  mkdirSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { newId } from "./auth.js";

const MAX_UPLOAD_BYTES = Number(
  process.env.MEDIA_MAX_BYTES || 150 * 1024 * 1024,
);

const EXT_MIME = {
  ".mp4": "video/mp4",
  ".m4v": "video/mp4",
  ".webm": "video/webm",
  ".mov": "video/quicktime",
  ".ogv": "video/ogg",
  ".mp3": "audio/mpeg",
  ".m4a": "audio/mp4",
  ".wav": "audio/wav",
  ".ogg": "audio/ogg",
  ".oga": "audio/ogg",
  ".opus": "audio/ogg",
};

const SECTIONS = ["listening", "structure", "written", "reading"];

export const mediaDirectory = () =>
  path.resolve(process.env.MEDIA_DIR || path.join("data", "media"));

export function readRawBody(req, limit = MAX_UPLOAD_BYTES) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let failed = false;
    req.on("data", (chunk) => {
      if (failed) return;
      size += chunk.length;
      if (size > limit) {
        failed = true;
        reject(
          Object.assign(new Error("Ukuran file terlalu besar."), {
            status: 413,
            code: "TOO_LARGE",
          }),
        );
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (!failed) resolve(Buffer.concat(chunks));
    });
    req.on("error", (error) => {
      if (!failed) reject(error);
    });
  });
}

export function parseMultipart(buffer, boundary) {
  const delimiter = Buffer.from(`--${boundary}`);
  const fields = {};
  const files = {};
  let start = buffer.indexOf(delimiter);
  if (start < 0) return { fields, files };
  while (start >= 0) {
    let partStart = start + delimiter.length;
    if (buffer.slice(partStart, partStart + 2).toString() === "--") break;
    if (buffer.slice(partStart, partStart + 2).toString() === "\r\n")
      partStart += 2;
    const next = buffer.indexOf(delimiter, partStart);
    if (next < 0) break;
    let partEnd = next;
    if (buffer.slice(partEnd - 2, partEnd).toString() === "\r\n") partEnd -= 2;
    const part = buffer.slice(partStart, partEnd);
    const headerEnd = part.indexOf("\r\n\r\n");
    if (headerEnd < 0) {
      start = next;
      continue;
    }
    const headerText = part.slice(0, headerEnd).toString("utf8");
    const content = part.slice(headerEnd + 4);
    const disposition = /content-disposition:\s*form-data;([^\r\n]*)/i.exec(
      headerText,
    );
    if (!disposition) {
      start = next;
      continue;
    }
    const nameMatch = /name="([^"]*)"/i.exec(disposition[1]);
    const filenameMatch = /filename="([^"]*)"/i.exec(disposition[1]);
    const name = nameMatch?.[1];
    if (!name) {
      start = next;
      continue;
    }
    if (filenameMatch) {
      const mimeMatch = /content-type:\s*([^\r\n;]+)/i.exec(headerText);
      files[name] = {
        filename: filenameMatch[1],
        mime: (mimeMatch?.[1] || "application/octet-stream")
          .trim()
          .toLowerCase(),
        data: content,
      };
    } else {
      fields[name] = content.toString("utf8");
    }
    start = next;
  }
  return { fields, files };
}

export function installMedia({ app, db, now, requireUser, requireRole }) {
  const staff = requireRole("guru", "admin");
  const fail = (status, message, code) =>
    Object.assign(new Error(message), { status, code });
  const guard = (handler) => async (req, res, next) => {
    try {
      await handler(req, res, next);
    } catch (error) {
      if (res.headersSent) return next(error);
      const status = error.status || 500;
      res.status(status).json({
        error:
          status >= 500
            ? "Terjadi kesalahan server. Coba lagi."
            : error.message,
        ...(error.code && status < 500 ? { code: error.code } : {}),
      });
    }
  };
  const activeEnrollment = (userId) =>
    db
      .prepare(
        "SELECT * FROM enrollments WHERE user_id=? AND status='active' ORDER BY created_at DESC LIMIT 1",
      )
      .get(userId);

  app.post(
    "/api/media/upload",
    requireUser,
    staff,
    guard(async (req, res) => {
      const contentType = String(req.headers["content-type"] || "");
      const boundaryMatch = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(contentType);
      if (
        !contentType.toLowerCase().startsWith("multipart/form-data") ||
        !boundaryMatch
      )
        fail(400, "Gunakan multipart/form-data untuk upload.");
      const buffer = await readRawBody(req);
      const boundary = boundaryMatch[1] || boundaryMatch[2];
      const { fields, files } = parseMultipart(buffer, boundary);
      const upload = files.file;
      if (!upload || !upload.data?.length) fail(400, "File wajib dipilih.");
      const title = String(fields.title ?? "").trim();
      if (title.length < 2 || title.length > 120)
        fail(400, "Judul materi harus 2–120 karakter.");
      const section = String(fields.section ?? "");
      if (!SECTIONS.includes(section)) fail(400, "Mapel tidak valid.");
      let curriculum = null;
      if (fields.curriculum !== undefined && fields.curriculum !== "") {
        const parsed = Number(fields.curriculum);
        if (![1, 2, 3, 4].includes(parsed)) fail(400, "Kurikulum harus 1–4.");
        curriculum = parsed;
      }
      const description =
        typeof fields.description === "string"
          ? fields.description.slice(0, 2000)
          : null;
      const originalName = path.basename(upload.filename || "media");
      const ext = path.extname(originalName).toLowerCase();
      const mime = EXT_MIME[ext];
      if (!mime) fail(400, "Format file tidak didukung.");
      const kind = mime.startsWith("video/") ? "video" : "audio";
      const declaredKind = String(fields.kind ?? "");
      if (declaredKind && declaredKind !== kind)
        fail(400, "Jenis file tidak sesuai.");
      const replaceMaterialId = String(fields.materialId ?? "").trim();
      const replacing = replaceMaterialId
        ? db.prepare("SELECT * FROM materials WHERE id=?").get(replaceMaterialId)
        : null;
      if (replaceMaterialId && !replacing)
        fail(404, "Materi yang akan diganti tidak ditemukan.");
      const dir = mediaDirectory();
      mkdirSync(dir, { recursive: true });
      const mediaId = newId();
      const filename = `${mediaId}${ext}`;
      const abs = path.join(dir, filename);
      writeFileSync(abs, upload.data);
      const timestamp = now();
      db.prepare(
        "INSERT INTO media_assets(id,kind,filename,original_name,mime,size,created_by,created_at) VALUES(?,?,?,?,?,?,?,?)",
      ).run(
        mediaId,
        kind,
        filename,
        originalName.slice(0, 200),
        mime,
        upload.data.length,
        req.user.id,
        timestamp,
      );
      const materialId = replacing ? replacing.id : newId();
      const url = `/api/media/${mediaId}/stream`;
      if (replacing) {
        const oldMedia = replacing.media_id
          ? db
              .prepare("SELECT * FROM media_assets WHERE id=?")
              .get(replacing.media_id)
          : null;
        db.prepare(
          "UPDATE materials SET type=?,title=?,section=?,body=?,url=?,curriculum=?,media_id=?,description=? WHERE id=?",
        ).run(
          kind,
          title,
          section,
          description || null,
          url,
          curriculum,
          mediaId,
          description,
          replacing.id,
        );
        if (oldMedia && oldMedia.id !== mediaId) {
          db.prepare("DELETE FROM media_assets WHERE id=?").run(oldMedia.id);
          try {
            const oldAbs = path.join(dir, oldMedia.filename);
            if (existsSync(oldAbs)) unlinkSync(oldAbs);
          } catch {
            // Old file may already be gone.
          }
        }
      } else {
        db.prepare(
          "INSERT INTO materials(id,type,title,section,body,url,created_by,created_at,curriculum,media_id,description,position) VALUES(?,?,?,?,?,?,?,?,?,?,?,0)",
        ).run(
          materialId,
          kind,
          title,
          section,
          description || null,
          url,
          req.user.id,
          timestamp,
          curriculum,
          mediaId,
          description,
        );
      }
      res.status(replacing ? 200 : 201).json({
        media: {
          id: mediaId,
          kind,
          mime,
          size: upload.data.length,
          originalName,
        },
        material: {
          id: materialId,
          type: kind,
          title,
          section,
          body: description || null,
          url,
          completed: false,
          curriculum,
          mediaId,
          description,
        },
      });
    }),
  );

  app.get(
    "/api/media/:id/stream",
    requireUser,
    guard((req, res) => {
      const asset = db
        .prepare("SELECT * FROM media_assets WHERE id=?")
        .get(req.params.id);
      if (!asset)
        return res.status(404).json({ error: "Media tidak ditemukan." });
      const role = req.user.role ?? "murid";
      if (role === "murid") {
        const enrollment = activeEnrollment(req.user.id);
        if (!enrollment)
          return res.status(403).json({
            error: "Kamu belum terdaftar di cycle.",
            code: "NOT_ENROLLED",
          });
        const assigned = db
          .prepare(
            "SELECT 1 FROM assignments a JOIN materials m ON m.id=a.ref_id WHERE m.media_id=? AND a.cycle_id=? AND (a.user_id IS NULL OR a.user_id=?) LIMIT 1",
          )
          .get(asset.id, enrollment.cycle_id, req.user.id);
        if (!assigned)
          return res.status(403).json({
            error: "Media ini belum di-assign untukmu.",
            code: "MEDIA_NOT_ASSIGNED",
          });
      }
      const abs = path.join(mediaDirectory(), asset.filename);
      if (!existsSync(abs))
        return res.status(404).json({ error: "File media tidak ditemukan." });
      const stat = statSync(abs);
      const rangeHeader = req.headers.range;
      const baseHeaders = {
        "Content-Type": asset.mime,
        "Accept-Ranges": "bytes",
        "Cache-Control": "private, no-store",
        "Content-Disposition": "inline",
        "X-Content-Type-Options": "nosniff",
      };
      if (rangeHeader) {
        const match = /bytes=(\d*)-(\d*)/.exec(rangeHeader);
        if (!match || (!match[1] && !match[2]))
          return res.status(416).end();
        let start;
        let end;
        if (!match[1] && match[2]) {
          const suffix = Number(match[2]);
          start = Math.max(0, stat.size - suffix);
          end = stat.size - 1;
        } else {
          start = Number(match[1]);
          end = match[2] ? Number(match[2]) : stat.size - 1;
        }
        if (
          Number.isNaN(start) ||
          Number.isNaN(end) ||
          start > end ||
          start >= stat.size ||
          start < 0
        ) {
          res.setHeader("Content-Range", `bytes */${stat.size}`);
          return res.status(416).end();
        }
        end = Math.min(end, stat.size - 1);
        res.writeHead(206, {
          ...baseHeaders,
          "Content-Range": `bytes ${start}-${end}/${stat.size}`,
          "Content-Length": end - start + 1,
        });
        createReadStream(abs, { start, end }).pipe(res);
        return;
      }
      res.writeHead(200, {
        ...baseHeaders,
        "Content-Length": stat.size,
      });
      createReadStream(abs).pipe(res);
    }),
  );

  app.delete(
    "/api/media/:id",
    requireUser,
    staff,
    guard((req, res) => {
      const asset = db
        .prepare("SELECT * FROM media_assets WHERE id=?")
        .get(req.params.id);
      if (!asset) fail(404, "Media tidak ditemukan.");
      const abs = path.join(mediaDirectory(), asset.filename);
      db.prepare("DELETE FROM materials WHERE media_id=?").run(asset.id);
      db.prepare("DELETE FROM media_assets WHERE id=?").run(asset.id);
      try {
        if (existsSync(abs)) unlinkSync(abs);
      } catch {
        // File may already be gone; database record is the source of truth.
      }
      res.json({ ok: true });
    }),
  );
}
