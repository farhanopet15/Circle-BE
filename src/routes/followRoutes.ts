import { Router } from "express";
import { PrismaClient } from "@prisma/client";
import { requireAuth } from "../middleware/authMiddleware";

const prisma = new PrismaClient();
const router = Router();

/**
 * GET /api/follows?tab=followers|following
 * Kembalikan list user sesuai tab.
 */
router.get("/", requireAuth, async (req: any, res) => {
  try {
    const meId = req.user!.id as string;
    const tab = (req.query.tab as string) === "following" ? "following" : "followers";

    // ambil user ids tergantung tab
    let ids: string[] = [];
    if (tab === "followers") {
      const rows = await prisma.follow.findMany({
        where: { followingId: meId },
        select: { followerId: true },
        orderBy: { createdAt: "desc" },
        take: 100,
      });
      ids = rows.map((r) => r.followerId);
    } else {
      const rows = await prisma.follow.findMany({
        where: { followerId: meId },
        select: { followingId: true },
        orderBy: { createdAt: "desc" },
        take: 100,
      });
      ids = rows.map((r) => r.followingId);
    }

    const users = await prisma.user.findMany({
      where: { id: { in: ids } },
      select: {
        id: true, username: true, full_name: true, photo_profile: true, cover_image: true,
      },
    });

    // tandai apakah sudah difollow oleh saya (untuk tombol)
    const followingSet = new Set(
      (await prisma.follow.findMany({
        where: { followerId: meId },
        select: { followingId: true },
      })).map((f) => f.followingId)
    );

    const data = users.map((u) => ({
      id: u.id,
      username: u.username,
      full_name: u.full_name,
      photo_profile: u.photo_profile,
      cover_image: u.cover_image,
      isFollowedByMe: followingSet.has(u.id),
    }));

    return res.json({ code: 200, status: "success", data: { users: data } });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ code: 500, status: "error", message: "Internal server error" });
  }
});

/**
 * POST /api/follows/:userId  -> follow user
 */
router.post("/:userId", requireAuth, async (req: any, res) => {
  try {
    const meId = req.user!.id as string;
    const targetId = req.params.userId as string;
    if (meId === targetId) {
      return res.status(400).json({ code: 400, status: "error", message: "Cannot follow yourself" });
    }

    await prisma.follow.upsert({
      where: { followerId_followingId: { followerId: meId, followingId: targetId } },
      create: { followerId: meId, followingId: targetId },
      update: {},
    });

    return res.json({ code: 200, status: "success", message: "Followed" });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ code: 500, status: "error", message: "Internal server error" });
  }
});

/**
 * DELETE /api/follows/:userId -> unfollow user
 */
router.delete("/:userId", requireAuth, async (req: any, res) => {
  try {
    const meId = req.user!.id as string;
    const targetId = req.params.userId as string;

    await prisma.follow.deleteMany({
      where: { followerId: meId, followingId: targetId },
    });

    return res.json({ code: 200, status: "success", message: "Unfollowed" });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ code: 500, status: "error", message: "Internal server error" });
  }
});

export default router;