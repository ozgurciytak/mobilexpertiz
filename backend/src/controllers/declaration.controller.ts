import { Request, Response } from 'express';
import { prisma } from '../lib/prisma';
import { DECLARATION_KEYS, bumpVersion, getDeclarations } from '../utils/declarations';

export const getPublicDeclarations = async (_req: Request, res: Response): Promise<void> => {
    try {
        const declarations = await getDeclarations();
        res.status(200).json(declarations);
    } catch (error) {
        console.error('getPublicDeclarations error', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

export const updateDeclarations = async (req: Request, res: Response): Promise<void> => {
    try {
        const { buyerTitle, buyerText, expertTitle, expertText } = req.body || {};
        const fields: Record<string, string> = {
            [DECLARATION_KEYS.buyerTitle]: String(buyerTitle ?? '').trim(),
            [DECLARATION_KEYS.buyerText]: String(buyerText ?? '').trim(),
            [DECLARATION_KEYS.expertTitle]: String(expertTitle ?? '').trim(),
            [DECLARATION_KEYS.expertText]: String(expertText ?? '').trim()
        };

        if (Object.values(fields).some((value) => !value)) {
            res.status(400).json({ error: 'Beyan formu başlık ve metinleri boş olamaz.' });
            return;
        }

        const current = await getDeclarations();
        const changed =
            fields[DECLARATION_KEYS.buyerTitle] !== current.buyerTitle ||
            fields[DECLARATION_KEYS.buyerText] !== current.buyerText ||
            fields[DECLARATION_KEYS.expertTitle] !== current.expertTitle ||
            fields[DECLARATION_KEYS.expertText] !== current.expertText;

        if (!changed) {
            res.status(200).json({ ...current, changed: false });
            return;
        }

        const version = bumpVersion(current.version);
        const entries: Record<string, string> = { ...fields, [DECLARATION_KEYS.version]: version };

        await prisma.$transaction(
            Object.entries(entries).map(([key, value]) =>
                prisma.systemSetting.upsert({
                    where: { key },
                    update: { value },
                    create: { key, value }
                })
            )
        );

        const updated = await getDeclarations();
        res.status(200).json({ ...updated, changed: true });
    } catch (error) {
        console.error('updateDeclarations error', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};
