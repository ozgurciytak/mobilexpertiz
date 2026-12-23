import jwt from 'jsonwebtoken';

export interface TokenPayload {
  userId: number;
  role: string;
  scope?: 'file';
}

const getSecret = (): string => {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET ortam değişkeni tanımlı değil!');
  }
  return secret;
};

const EXPIRES_IN = '7d';
const FILE_TOKEN_EXPIRES_IN = '5m';

export const generateToken = (payload: Omit<TokenPayload, 'scope'>): string => {
  return jwt.sign(payload, getSecret(), { expiresIn: EXPIRES_IN });
};

// PDF/export gibi dosya indirme bağlantıları için kısa ömürlü, sadece query ile kullanılabilen token
export const generateFileToken = (payload: Omit<TokenPayload, 'scope'>): string => {
  return jwt.sign({ ...payload, scope: 'file' }, getSecret(), { expiresIn: FILE_TOKEN_EXPIRES_IN });
};

export const verifyToken = (token: string): TokenPayload => {
  return jwt.verify(token, getSecret()) as TokenPayload;
};
