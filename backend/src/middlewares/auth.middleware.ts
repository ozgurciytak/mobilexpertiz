import { Request, Response, NextFunction } from 'express';
import { verifyToken, TokenPayload } from '../utils/jwt';
import { prisma } from '../lib/prisma';

// Extending express request to include user
declare global {
  namespace Express {
    interface Request {
      user?: TokenPayload;
    }
  }
}

export const authenticate = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    let token = '';
    let fromQuery = false;
    const authHeader = req.headers.authorization;

    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.split(' ')[1];
    } else if (req.query.token) {
      token = req.query.token as string;
      fromQuery = true;
    }

    if (!token) {
      res.status(401).json({ error: 'Auth token missing or invalid' });
      return;
    }

    // Query ile gelen token yalnızca kısa ömürlü dosya token'ı olabilir ve sadece GET isteklerinde geçerlidir
    if (fromQuery && req.method !== 'GET') {
      res.status(401).json({ error: 'Invalid or expired token' });
      return;
    }

    const decoded = verifyToken(token);
    if (fromQuery && decoded.scope !== 'file') {
      res.status(401).json({ error: 'Invalid or expired token' });
      return;
    }

    // Kullanıcıyı veritabanından doğrula (engellenen kullanıcıların eski token ile erişimini kes)
    const dbUser = await prisma.user.findUnique({
      where: { id: decoded.userId },
      select: { id: true, role: true, isBlocked: true, blockedReason: true }
    });

    if (!dbUser) {
      res.status(401).json({ error: 'Invalid or expired token' });
      return;
    }

    if (dbUser.isBlocked) {
      res.status(403).json({
        error: 'Hesabınız askıya alınmıştır. Lütfen destek ile iletişime geçin.',
        blockedReason: dbUser.blockedReason
      });
      return;
    }

    req.user = { userId: dbUser.id, role: dbUser.role };
    next();
  } catch (error) {
    res.status(401).json({ error: 'Invalid or expired token' });
  }
};

export const authorizeRole = (roles: string[]) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Not authenticated' });
      return;
    }

    if (!roles.includes(req.user.role)) {
      res.status(403).json({ error: 'Access denied. Insufficient permissions.' });
      return;
    }

    next();
  };
};
