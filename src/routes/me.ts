import { Router } from "express";
import { PrismaClient } from "@prisma/client";
const r = Router();
const prisma = new PrismaClient();

r.get("/user/me/stats", async (req: any, res) => {
  const me = req.userId || req.user?.id;
  if (!me) return res.status(401).json({ message: "Unauthorized" });
  const followers = await prisma.follow.count({ where: { followingId: me } });
  const following = await prisma.follow.count({ where: { followerId: me } });
  res.json({ data: { followers, following} });
});

export default r;