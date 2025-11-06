import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";

export interface AuthUser {
  id: string;
  username?: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export const requireAuth = (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  const auth = req.headers.authorization || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : null;

  if (!token) {
    return res
      .status(401)
      .json({ code: 401, status: "error", message: "Unauthorized" });
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET as string) as any;
    const id = payload.userId || payload.id;

    if (!id) {
      return res
        .status(401)
        .json({ code: 401, status: "error", message: "Invalid token payload" });
    }

    req.user = { id, username: payload.username };
    next();
  } catch {
    return res
      .status(401)
      .json({ code: 401, status: "error", message: "Invalid token" });
  }
};

export default requireAuth;