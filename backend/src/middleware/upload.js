import multer from "multer";
import path from "path";
import crypto from "crypto";
import { fileURLToPath } from "url";
import { HttpError } from "../lib/utils.js";

export const UPLOAD_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../uploads");

const storage = multer.diskStorage({
  destination: UPLOAD_DIR,
  filename: (req, file, cb) => cb(null, crypto.randomBytes(16).toString("hex") + path.extname(file.originalname).toLowerCase()),
});

// Allow only specific MIME types AND extensions, max 5 MB per file
const make = (mimes, exts) =>
  multer({
    storage,
    limits: { fileSize: 5 * 1024 * 1024, files: 8 },
    fileFilter: (req, file, cb) => {
      const ok = mimes.includes(file.mimetype) && exts.includes(path.extname(file.originalname).toLowerCase());
      cb(ok ? null : new HttpError(400, `Invalid file type. Allowed: ${exts.join(", ")}`), ok);
    },
  });

export const imageUpload = make(["image/jpeg", "image/png", "image/webp"], [".jpg", ".jpeg", ".png", ".webp"]);
export const docUpload = make(["application/pdf", "image/jpeg", "image/png"], [".pdf", ".jpg", ".jpeg", ".png"]);
export const fileUrl = (f) => `/uploads/${f.filename}`;
