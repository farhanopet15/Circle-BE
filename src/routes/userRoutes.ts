import { Router, Response } from "express";
import { PrismaClient } from "@prisma/client";
import { requireAuth } from "../middleware/authMiddleware";
import multer from "multer";
import path from "path";
import fs from "fs";

const prisma = new PrismaClient();
const router = Router();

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

// ===== helper: absolute URL =====
function abs(req: any, maybePath?: string | null) {
  if (!maybePath) return null;
  if (/^https?:\/\//i.test(maybePath)) return maybePath;
  const base = process.env.BASE_URL || `${req.protocol}://${req.get("host")}`;
  return `${base}${maybePath}`;
}

// ====== ME ======
/** GET /api/user/me */
router.get("/me", requireAuth, async (req: any, res: Response) => {
  try {
    const meId = req.user!.id as string;
    const user = await prisma.user.findUnique({
      where: { id: meId },
      select: {
        id: true,
        username: true,
        full_name: true,
        bio: true,
        photo_profile: true,
        cover_image: true,
      },
    });
    if (!user) {
      return res
        .status(404)
        .json({ code: 404, status: "error", message: "User not found" });
    }

    return res.json({
      code: 200,
      status: "success",
      data: {
        user: {
          ...user,
          photo_profile: abs(req, user.photo_profile),
          cover_image: abs(req, user.cover_image),
    } }});
  } catch (e) {
    console.error(e);
    return res
      .status(500)
      .json({ code: 500, status: "error", message: "Internal server error" });
  }
});

/** GET /api/user/me/stats -> { followers, following } */
router.get("/me/stats", requireAuth, async (req: any, res) => {
  try {
    const meId = req.user!.id as string;
    const [followers, following] = await Promise.all([
      prisma.follow.count({ where: { followingId: meId } }),
      prisma.follow.count({ where: { followerId: meId } }),
    ]);
    return res.json({
      code: 200,
      status: "success",
      data: { followers, following },
    });
  } catch (e) {
    console.error(e);
    return res
      .status(500)
      .json({ code: 500, status: "error", message: "Internal server error" });
  }
});

// ====== PROFILE (text fields) ======
/** PUT /api/user/profile { full_name?, username?, bio? } */
router.put("/profile", requireAuth, async (req: any, res: Response) => {
  try {
    const meId = req.user!.id as string;
    const { full_name, username, bio } = req.body;

    const updated = await prisma.user.update({
      where: { id: meId },
      data: { full_name, username, bio },
      select: {
        id: true,
        username: true,
        full_name: true,
        bio: true,
        photo_profile: true,
        cover_image: true,
      },
    });

    return res.json({
      code: 200,
      status: "success",
      data: {
        user: {
          ...updated,
          photo_profile: abs(req, updated.photo_profile),
          cover_image: abs(req, updated.cover_image),
        },
      },
    });
  } catch (e: any) {
    console.error(e);
    // handle unique constraint (username/email) error message jika perlu
    return res
      .status(500)
      .json({ code: 500, status: "error", message: "Internal server error" });
  }
});

// ====== AVATAR ======
/** PUT /api/user/avatar (multipart: photo) */
router.put(
  "/avatar",
  requireAuth,
  upload.single("photo"),
  async (req: any, res: Response) => {
    try {
      if (!req.file)
        return res
          .status(400)
          .json({ code: 400, status: "error", message: "No file uploaded" });

      const publicUrl = abs(req, `/uploads/${req.file.filename}`);

      const updated = await prisma.user.update({
        where: { id: req.user!.id },
        data: { photo_profile: publicUrl },
        select: {
          id: true,
          username: true,
          full_name: true,
          bio: true,
          photo_profile: true,
          cover_image: true,
        },
      });

      return res.json({
        code: 200,
        status: "success",
        message: "Avatar updated",
        data: { user: updated },
      });
    } catch (e) {
      console.error(e);
      return res
        .status(500)
        .json({ code: 500, status: "error", message: "Internal server error" });
    }
  }
);

// ====== COVER ======
/** PUT /api/user/cover (multipart: photo) */
router.put(
  "/cover",
  requireAuth,
  upload.single("photo"),
  async (req: any, res: Response) => {
    try {
      if (!req.file)
        return res
          .status(400)
          .json({ code: 400, status: "error", message: "No file uploaded" });

      const publicUrl = abs(req, `/uploads/${req.file.filename}`);

      const updated = await prisma.user.update({
        where: { id: req.user!.id },
        data: { cover_image: publicUrl },
        select: {
          id: true,
          username: true,
          full_name: true,
          bio: true,
          photo_profile: true,
          cover_image: true,
        },
      });

      return res.json({
        code: 200,
        status: "success",
        message: "Cover updated",
        data: { user: updated },
      });
    } catch (e) {
      console.error(e);
      return res
        .status(500)
        .json({ code: 500, status: "error", message: "Internal server error" });
    }
  }
);

// ====== SEARCH ======
/** GET /api/user/search?query=... */
router.get("/search", requireAuth, async (req: any, res: Response) => {
  try {
    const meId = req.user!.id as string;
    const query = (req.query.query as string) || "";
    if (!query.trim())
      return res.json({ code: 200, status: "success", data: [] });

    const users = await prisma.user.findMany({
      where: {
        OR: [
          { username: { contains: query, mode: "insensitive" } },
          { full_name: { contains: query, mode: "insensitive" } },
        ],
      },
      take: 30,
    });

    const followingSet = new Set(
      (
        await prisma.follow.findMany({
          where: { followerId: meId },
          select: { followingId: true },
        })
      ).map((f) => f.followingId)
    );

    const data = users.map((u) => ({
      id: u.id,
      username: u.username,
      full_name: u.full_name,
      photo_profile: abs(req, u.photo_profile),
      cover_image: abs(req, u.cover_image),
      isFollowedByMe: u.id === meId ? false : followingSet.has(u.id),
    }));

    return res.json({ code: 200, status: "success", data });
  } catch (e) {
    console.error(e);
    return res
      .status(500)
      .json({ code: 500, status: "error", message: "Internal server error" });
  }
});

// ====== SUGGESTED ======
/** GET /api/user/suggested */
router.get("/suggested", requireAuth, async (req: any, res: Response) => {
  try {
    const meId = req.user!.id as string;

    const users = await prisma.user.findMany({
      where: { id: { not: meId } },
      orderBy: { created_at: "desc" },
      take: 6,
    });

    const followingSet = new Set(
      (
        await prisma.follow.findMany({
          where: { followerId: meId },
          select: { followingId: true },
        })
      ).map((f) => f.followingId)
    );

    const data = users.map((u) => ({
      id: u.id,
      username: u.username,
      full_name: u.full_name,
      photo_profile: abs(req, u.photo_profile),
      cover_image: abs(req, u.cover_image),
      isFollowedByMe: followingSet.has(u.id),
    }));

    return res.json({ code: 200, status: "success", data });
  } catch (e) {
    console.error(e);
    return res
      .status(500)
      .json({ code: 500, status: "error", message: "Internal server error" });
  }
});

export default router;