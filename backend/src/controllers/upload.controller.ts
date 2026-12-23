import { Request, Response } from 'express';
import multer from 'multer';
import path from 'path';
import { v2 as cloudinary } from 'cloudinary';

// Cloudinary yapılandırması istek anında ortam değişkenlerinden okunur (serverless ortamda import sırası sorunlarını önler)
const isCloudinaryConfigured = (): boolean => Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
    process.env.CLOUDINARY_API_KEY &&
    process.env.CLOUDINARY_API_SECRET
);

const configureCloudinary = (): void => {
    cloudinary.config({
        cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
        api_key: process.env.CLOUDINARY_API_KEY,
        api_secret: process.env.CLOUDINARY_API_SECRET
    });
};

const ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.pdf']);

const storage = multer.memoryStorage();

const fileFilter = (req: Request, file: Express.Multer.File, cb: multer.FileFilterCallback) => {
    const ext = path.extname(file.originalname).toLowerCase();

    // Çift uzantı engelleme (örn: shell.php.jpg)
    const baseName = path.basename(file.originalname, ext);
    if (baseName.includes('.')) {
        return cb(new Error('Güvenlik ihlali: Çoklu dosya uzantılarına izin verilmez!'));
    }

    if (!ALLOWED_EXTENSIONS.has(ext)) {
        return cb(new Error('Yalnızca JPG, PNG, WEBP ve PDF dosyaları yüklenebilir!'));
    }

    if (file.mimetype.startsWith('image/') || file.mimetype === 'application/pdf') {
        cb(null, true);
    } else {
        cb(new Error('Desteklenmeyen dosya türü!'));
    }
};

export const upload = multer({
    storage: storage,
    fileFilter: fileFilter,
    limits: { fileSize: 5 * 1024 * 1024 } // 5MB limit
});

const uploadStreamToCloudinary = (file: Express.Multer.File): Promise<string> => {
    return new Promise((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
            {
                folder: 'mobilexpertiz',
                resource_type: 'auto'
            },
            (error, result) => {
                if (error) {
                    console.error('[Cloudinary Upload Error]', error);
                    return reject(error);
                }
                if (!result?.secure_url) {
                    return reject(new Error('Cloudinary yükleme sonucu boş döndü.'));
                }
                resolve(result.secure_url);
            }
        );
        stream.end(file.buffer);
    });
};

export const uploadImages = async (req: Request, res: Response): Promise<void> => {
    try {
        // Serverless ortamda yerel disk kalıcı olmadığından bulut depolama zorunludur
        if (!isCloudinaryConfigured()) {
            res.status(503).json({ error: 'Dosya depolama servisi (Cloudinary) yapılandırılmamış. Lütfen yönetici ile iletişime geçin.' });
            return;
        }

        if (!req.files || (req.files as Express.Multer.File[]).length === 0) {
            res.status(400).json({ error: 'No files uploaded' });
            return;
        }

        configureCloudinary();

        const files = req.files as Express.Multer.File[];
        const fileUrls: string[] = [];

        for (const file of files) {
            const url = await uploadStreamToCloudinary(file);
            fileUrls.push(url);
        }

        res.status(200).json({
            message: 'Files uploaded successfully',
            urls: fileUrls
        });
    } catch (error: any) {
        console.error('[Upload Error]', error);
        const isClientError = typeof error?.message === 'string' && (
            error.message.includes('Çoklu dosya') ||
            error.message.includes('Yalnızca JPG') ||
            error.message.includes('Desteklenmeyen')
        );
        res.status(isClientError ? 400 : 500).json({
            error: isClientError ? error.message : 'Dosya yükleme başarısız oldu'
        });
    }
};
