import type { Request, Response } from 'express';

export async function getAdminGtmSettings(req: Request, res: Response): Promise<void> {
  res.status(501).json({ error: 'GTM settings endpoint is not wired in this commit.' });
}
export async function saveAdminGtmSettings(req: Request, res: Response): Promise<void> {
  res.status(501).json({ error: 'GTM settings endpoint is not wired in this commit.' });
}
