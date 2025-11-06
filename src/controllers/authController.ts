import { PrismaClient } from '@prisma/client';
import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

const prisma = new PrismaClient();

const JWT_SECRET = process.env.JWT_SECRET as string;
if (!JWT_SECRET) throw new Error('JWT_SECRET is not set');

const signToken = (u: { id: string; username: string }) =>
  jwt.sign({ id: u.id, username: u.username }, JWT_SECRET, { expiresIn: '1h' });

interface AuthRequest extends Request {
  body: {
    username?: string;
    email: string;
    password: string;
    full_name?: string;
  };
}

export const register = async (req: AuthRequest, res: Response): Promise<Response> => {
  const { username, email, password, full_name } = req.body;

  try {
    if (!username || !email || !password || !full_name) {
      return res.status(400).json({ code: 400, status: 'error', message: 'Username, email, password, dan full_name wajib.' });
    }

    const exists = await prisma.user.findFirst({ where: { OR: [{ email }, { username }] } });
    if (exists) {
      return res.status(409).json({ code: 409, status: 'error', message: 'Username atau email sudah terdaftar.' });
    }

    const hashed = await bcrypt.hash(password, 10);

    const newUser = await prisma.user.create({
      data: { username, email, password: hashed, full_name },
      select: { id: true, username: true, email: true, full_name: true, photo_profile: true },
    });

    const token = signToken({ id: newUser.id, username: newUser.username });

    return res.status(201).json({
      code: 201,
      status: 'success',
      message: 'User berhasil dibuat!',
      data: { user: newUser, token },
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ code: 500, status: 'error', message: 'Terjadi kesalahan server.' });
  }
};

export const login = async (req: AuthRequest, res: Response): Promise<Response> => {
  const { email, password } = req.body;

  try {
    if (!email || !password) {
      return res.status(400).json({ code: 400, status: 'error', message: 'Email dan password wajib.' });
    }

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      return res.status(404).json({ code: 404, status: 'error', message: 'User tidak ditemukan.' });
    }

    const ok = await bcrypt.compare(password, user.password);
    if (!ok) {
      return res.status(401).json({ code: 401, status: 'error', message: 'Password salah.' });
    }

    const safeUser = {
      id: user.id,
      username: user.username,
      email: user.email,
      full_name: user.full_name,
      photo_profile: user.photo_profile 
    };

    const token = signToken({ id: user.id, username: user.username });

    return res.status(200).json({
      code: 200,
      status: 'success',
      message: 'Login berhasil!',
      data: { user: safeUser, token },
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ code: 500, status: 'error', message: 'Terjadi kesalahan server.' });
  }
};