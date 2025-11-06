import http from "http";
import path from "path";
import express from "express";
import cors from "cors";
import dotenv from "dotenv";

import authRoutes from "../src/routes/authRoutes";
import protectedRoutes from "../src/routes/protectedRoutes";
import threadRoutes from "../src/routes/threadRoutes";
import userRoutes from "../src/routes/userRoutes";
import requireAuth from "../src/middleware/authMiddleware";
import followRoutes from "../src/routes/followRoutes";

import { Server } from "socket.io";

import swaggerUi from "swagger-ui-express";
import { swaggerSpec } from "./swagger";

dotenv.config();

const app = express();

app.use(cors({ origin: process.env.FRONTEND_ORIGIN || "http://localhost:8081" }));
app.use(express.json());

// serve static uploads
app.use("/uploads", express.static(path.join(process.cwd(), "uploads")));

// ===== Swagger UI =====
app.use("/docs", swaggerUi.serve, swaggerUi.setup(swaggerSpec));

// routes
app.use("/api/auth", authRoutes);
app.use("/api/protected", requireAuth, protectedRoutes);
app.use("/api/threads", requireAuth, threadRoutes);
app.use("/api/user", requireAuth, userRoutes);
app.use("/api/follows", requireAuth, followRoutes);

// http + socket.io
const server = http.createServer(app);
export const io = new Server(server, {
  cors: { origin: process.env.FRONTEND_ORIGIN || "http://localhost:8081" },
});

io.on("connection", (socket) => {
  socket.on("join-thread", (threadId: string) => socket.join(`thread:${threadId}`));
  socket.on("leave-thread", (threadId: string) => socket.leave(`thread:${threadId}`));
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`API:  http://localhost:${PORT}`);
  console.log(`WS :  ws://localhost:${PORT}`);
  console.log(`DOCS: http://localhost:${PORT}/docs`);
});