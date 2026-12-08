import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import multer from "multer";
import path from "path";
import { fileURLToPath } from "url";
import { ZodError } from "zod";
import { UPLOAD_DIR } from "./middleware/upload.js";
import auth from "./routes/auth.js";
import apartments from "./routes/apartments.js";
import bookings from "./routes/bookings.js";
import payments from "./routes/payments.js";
import wishlist from "./routes/wishlist.js";
import complaints from "./routes/complaints.js";
import notifications from "./routes/notifications.js";
import admin from "./routes/admin.js";

if (!process.env.JWT_SECRET) throw new Error("JWT_SECRET is missing. Copy .env.example to .env and set it.");

const app = express();
app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } })); // allow the frontend origin to show uploaded images
app.use(cors({ origin: (process.env.CLIENT_URL || "http://localhost:5173").split(",") }));
app.use(express.json({ limit: "1mb" }));
app.use("/uploads", express.static(UPLOAD_DIR));
app.use("/seed-images", express.static(path.join(path.dirname(fileURLToPath(import.meta.url)), "../seed-images")));

app.get("/api/health", (req, res) => res.json({ status: "ok" }));
app.use("/api/auth", auth);
app.use("/api/apartments", apartments);
app.use("/api/bookings", bookings);
app.use("/api/payments", payments);
app.use("/api/wishlist", wishlist);
app.use("/api/complaints", complaints);
app.use("/api/notifications", notifications);
app.use("/api/admin", admin);

app.use("/api", (req, res) => res.status(404).json({ message: "Route not found" }));

// Central error handler
app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) return res.status(400).json({ message: err.code === "LIMIT_FILE_SIZE" ? "File too large (max 5 MB)" : `Upload error: ${err.message}` });
  if (err instanceof ZodError) return res.status(400).json({ message: err.issues.map((i) => i.message).join("; ") });
  if (err.code === "P2002") return res.status(409).json({ message: "A record with these details already exists" });
  if (err.type === "entity.parse.failed") return res.status(400).json({ message: "Malformed JSON body" });
  if (err.status) return res.status(err.status).json({ message: err.message });
  console.error(err);
  res.status(500).json({ message: "Something went wrong on the server" });
});

export default app;
