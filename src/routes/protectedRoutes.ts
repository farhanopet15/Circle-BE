import { Router, Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { requireAuth } from '../middleware/authMiddleware';

type AuthedRequest = Request & { user?: { id: string; username?: string } };

const router = Router();
const prisma = new PrismaClient();

router.get('/profile', requireAuth, async (req: AuthedRequest, res: Response): Promise<Response> => {
  try {
    const uid = req.user?.id;
    if (!uid) return res.status(401).json({ message: 'Unauthorized' });

    const user = await prisma.user.findUnique({
      where: { id: uid },
      select: { id: true, username: true, email: true, full_name: true, photo_profile: true },
    });

    if (!user) return res.status(404).json({ message: 'User tidak ditemukan' });
    return res.json(user);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Terjadi kesalahan server' });
  }
});

export default router;