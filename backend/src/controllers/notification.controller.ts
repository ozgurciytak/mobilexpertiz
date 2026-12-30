import { Request, Response } from 'express';
import { prisma } from '../lib/prisma';

export const getMyNotifications = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const notifications = await prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 100
    });
    res.status(200).json(notifications);
  } catch (error) {
    console.error('getMyNotifications error', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const markAllNotificationsRead = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    await prisma.notification.updateMany({
      where: { userId, read: false },
      data: { read: true }
    });
    res.status(200).json({ message: 'Bildirimler okundu olarak işaretlendi.' });
  } catch (error) {
    console.error('markAllNotificationsRead error', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};
