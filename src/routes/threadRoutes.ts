import { Router, Request, Response } from "express";
import { PrismaClient } from "@prisma/client";
import { requireAuth } from "../middleware/authMiddleware";
import multer from "multer";
import path from "path";
import fs from "fs";
import { io } from "../index";

const prisma = new PrismaClient();
const router = Router();

type JwtUser = { id: string; username?: string };
type AuthedReq<TBody = any, TParams = any, TQuery = any> =
  Request<TParams, any, TBody, TQuery> & { user?: JwtUser };

const uploadDir = path.join(process.cwd(), "uploads");
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `${Date.now()}-${Math.random().toString(16).slice(2)}${ext}`);
  },
});
const upload = multer({ storage });

function abs(req: Request, maybePath?: string | null) {
  if (!maybePath) return null;
  if (/^https?:\/\//i.test(maybePath)) return maybePath;
  const base = process.env.BASE_URL || `${req.protocol}://${req.get("host")}`;
  return `${base}${maybePath}`;
}

async function shapeThread(row: any, currentUserId: string, req: Request) {
  const [likes, reply] = await Promise.all([
    prisma.like.count({ where: { thread_id: row.id } }),
    prisma.reply.count({ where: { thread_id: row.id } }),
  ]);

  const liked = await prisma.like.findFirst({
    where: { thread_id: row.id, user_id: currentUserId },
    select: { id: true },
  });

  return {
    id: row.id,
    content: row.content,
    image: abs(req, row.image),
    created_at: row.created_at ?? row.createdAt,
    user: {
      id: row.user.id,
      username: row.user.username,
      full_name: row.user.full_name,
      photo_profile: abs(req, row.user.photo_profile),
    },
    likes,
    reply,
    isLiked: !!liked,
  };
}

router.get("/", requireAuth, async (req: AuthedReq, res: Response) => {
  try {
    const rows = await prisma.thread.findMany({
      orderBy: { created_at: "desc" },
      include: {
        user: { select: { id: true, username: true, full_name: true, photo_profile: true } },
      },
    });
    const threads = await Promise.all(rows.map((t) => shapeThread(t, req.user!.id, req)));
    return res.json({ code: 200, status: "success", data: { threads } });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ code: 500, status: "error", message: "Internal server error" });
  }
});

router.post(
  "/",
  requireAuth,
  upload.single("image"),
  async (req: AuthedReq<{ content: string }>, res: Response) => {
    try {
      const userId = req.user!.id;
      const { content } = req.body;
      const localPath = req.file ? `/uploads/${req.file.filename}` : null;
      const publicImage = abs(req, localPath);

      const created = await prisma.thread.create({
        data: { content, created_by: userId, image: publicImage },
        include: {
          user: { select: { id: true, username: true, full_name: true, photo_profile: true } },
        },
      });

      const thread = await shapeThread(created, userId, req);
      io.emit("thread:created", thread);
      return res.status(201).json({ code: 201, status: "success", message: "Thread created", data: { thread } });
    } catch (e) {
      console.error(e);
      return res.status(500).json({ code: 500, status: "error", message: "Internal server error" });
    }
  }
);

router.get("/:id", requireAuth, async (req: AuthedReq<unknown, { id: string }>, res: Response) => {
  try {
    const row = await prisma.thread.findUnique({
      where: { id: req.params.id },
      include: {
        user: { select: { id: true, username: true, full_name: true, photo_profile: true } },
      },
    });
    if (!row) return res.status(404).json({ code: 404, status: "error", message: "Thread not found" });

    const thread = await shapeThread(row, req.user!.id, req);
    return res.json({ code: 200, status: "success", data: { thread } });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ code: 500, status: "error", message: "Internal server error" });
  }
});

router.post("/:id/like", requireAuth, async (req: AuthedReq<unknown, { id: string }>, res: Response) => {
  try {
    const threadId = req.params.id;
    const userId = req.user!.id;

    const existing = await prisma.like.findFirst({ where: { thread_id: threadId, user_id: userId } });
    if (existing) {
      await prisma.like.delete({ where: { id: existing.id } });
      io.to(`thread:${threadId}`).emit("thread:liked", { threadId, by: userId, action: "unlike" });
      return res.json({ code: 200, status: "success", message: "Unliked" });
    } else {
      await prisma.like.create({
        data: { thread_id: threadId, user_id: userId, created_by: userId },
      });
      io.to(`thread:${threadId}`).emit("thread:liked", { threadId, by: userId, action: "like" });
      return res.json({ code: 200, status: "success", message: "Liked" });
    }
  } catch (e) {
    console.error(e);
    return res.status(500).json({ code: 500, status: "error", message: "Internal server error" });
  }
});

router.get("/:id/comments", requireAuth, async (req: AuthedReq<unknown, { id: string }>, res: Response) => {
  try {
    const rows = await prisma.reply.findMany({
      where: { thread_id: req.params.id },
      orderBy: { created_at: "asc" },
      include: {
        user: { select: { id: true, username: true, full_name: true, photo_profile: true } },
      },
    });

    const comments = rows.map((r) => ({
      id: r.id,
      content: r.content,
      image: abs(req, (r as any).image ?? null),
      created_at: r.created_at,
      user: {
        id: (r as any).user.id,
        username: (r as any).user.username,
        full_name: (r as any).user.full_name,
        photo_profile: abs(req, (r as any).user.photo_profile),
      },
      likes: 0,
      isLiked: false,
    }));

    return res.json({ code: 200, status: "success", data: { comments } });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ code: 500, status: "error", message: "Internal server error" });
  }
});

router.post(
  "/:id/comments",
  requireAuth,
  upload.single("image"),
  async (req: AuthedReq<{ content: string }, { id: string }>, res: Response) => {
    try {
      const userId = req.user!.id;
      const threadId = req.params.id;
      const { content } = req.body;
      const localPath = req.file ? `/uploads/${req.file.filename}` : null;
      const publicReplyImg = abs(req, localPath);

      await prisma.reply.create({
        data: {
          content,
          thread_id: threadId,
          user_id: userId,
          created_by: userId,
          ...(publicReplyImg ? { image: publicReplyImg } : {}),
        } as any,
      });

      io.to(`thread:${threadId}`).emit("comment:created", { threadId });
      return res.status(201).json({ code: 201, status: "success", message: "Reply created" });
    } catch (e) {
      console.error(e);
      return res.status(500).json({ code: 500, status: "error", message: "Internal server error" });
    }
  }
);

export default router;