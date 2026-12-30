import { Request, Response } from 'express';
import bcrypt from 'bcrypt';
import { prisma } from '../lib/prisma';
import { generateToken, generateFileToken } from '../utils/jwt';
import { validateTcKimlikNo } from '../utils/tcKimlik';
import { sendPasswordResetEmail } from '../utils/mailer';
import { getDeclarationVersion } from '../utils/declarations';

const normalizeEmail = (email: string): string => String(email || '').trim().toLowerCase();
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ALLOWED_REGISTER_ROLES = ['USER', 'EXPERT'];

export const register = async (req: Request, res: Response): Promise<void> => {
  try {
    const { password, name, phone, tcNo, city, role, taxOffice, taxNumber, companyName, acceptedDeclaration } = req.body;
    const email = normalizeEmail(req.body.email);
    const requestedRole = role || 'USER';

    // Validation
    if (!email || !password || !name || !phone || !city) {
      res.status(400).json({ error: 'Email, şifre, ad, telefon ve il alanları zorunludur.' });
      return;
    }

    if (acceptedDeclaration !== true) {
      res.status(400).json({ error: 'Kayıt olabilmek için Kabul ve Beyan Formu\'nu okuyup onaylamanız zorunludur.' });
      return;
    }

    if (!EMAIL_REGEX.test(email)) {
      res.status(400).json({ error: 'Lütfen geçerli bir e-posta adresi giriniz.' });
      return;
    }

    if (typeof password !== 'string' || password.length < 6) {
      res.status(400).json({ error: 'Şifre en az 6 karakter olmalıdır.' });
      return;
    }

    // Güvenlik: istemci yalnızca USER veya EXPERT olarak kayıt olabilir (ADMIN vb. reddedilir)
    if (!ALLOWED_REGISTER_ROLES.includes(requestedRole)) {
      res.status(400).json({ error: 'Geçersiz kayıt rolü.' });
      return;
    }

    if (requestedRole === 'EXPERT') {
      if (!taxOffice || !taxNumber || !companyName) {
        res.status(400).json({ error: 'Uzman kayıtlarında Vergi Dairesi, Vergi Numarası ve Firma Ünvanı zorunludur.' });
        return;
      }
    } else {
      if (!tcNo) {
        res.status(400).json({ error: 'TC Kimlik Numarası zorunludur.' });
        return;
      }
      if (!validateTcKimlikNo(tcNo)) {
        res.status(400).json({ error: 'Geçersiz T.C. Kimlik Numarası! Lütfen 11 haneli kimlik numaranızı doğru giriniz.' });
        return;
      }
    }

    // Check if user exists
    const existingUser = await prisma.user.findFirst({
      where: {
        OR: [
          { email },
          ...(tcNo ? [{ tcNo }] : [])
        ]
      }
    });

    if (existingUser) {
      if (existingUser.isBlocked) {
        res.status(403).json({ error: 'Bu kullanıcı sistemden engellenmiştir ve tekrar kayıt olamaz.' });
        return;
      }
      const field = existingUser.email === email ? 'E-posta' : 'TC No';
      res.status(409).json({ error: `${field} zaten kullanımda.` });
      return;
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Create user
    const trialDays = 3;
    const subscriptionEndDate = requestedRole === 'EXPERT' ? new Date(Date.now() + trialDays * 24 * 60 * 60 * 1000) : null;
    const subscriptionActive = requestedRole === 'EXPERT' ? true : false;
    const declarationVersion = await getDeclarationVersion();

    const user = await prisma.user.create({
      data: {
        email,
        password: hashedPassword,
        name: String(name).trim(),
        phone: String(phone).trim(),
        tcNo: requestedRole === 'USER' ? tcNo : null,
        city: String(city).trim(),
        taxOffice: requestedRole === 'EXPERT' ? taxOffice : null,
        taxNumber: requestedRole === 'EXPERT' ? taxNumber : null,
        companyName: requestedRole === 'EXPERT' ? companyName : null,
        role: requestedRole,
        isApproved: requestedRole === 'EXPERT' ? false : true,
        subscriptionActive,
        subscriptionEndDate,
        trialUsed: requestedRole === 'EXPERT' ? true : false,
        declarationAcceptedAt: new Date(),
        declarationVersion
      }
    });

    const token = generateToken({ userId: user.id, role: user.role });

    res.status(201).json({
      message: 'User registered successfully',
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        city: user.city,
        role: user.role,
        isApproved: user.isApproved,
        subscriptionActive: user.subscriptionActive,
        subscriptionEndDate: user.subscriptionEndDate,
        companyName: user.companyName
      }
    });
  } catch (error: any) {
    if (error?.code === 'P2002') {
      res.status(409).json({ error: 'Bu e-posta veya TC Kimlik Numarası zaten kullanımda.' });
      return;
    }
    console.error('Registration error', error);
    res.status(500).json({ error: 'Internal server error during registration' });
  }
};

export const login = async (req: Request, res: Response): Promise<void> => {
  try {
    const { password } = req.body;
    const email = normalizeEmail(req.body.email);

    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required' });
      return;
    }

    // Check user
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
       res.status(401).json({ error: 'Invalid email or password' });
       return;
    }

    if (user.isBlocked) {
       res.status(403).json({ error: 'Hesabınız askıya alınmıştır. Lütfen destek ile iletişime geçin.', blockedReason: user.blockedReason });
       return;
    }

    // Verify password
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
       res.status(401).json({ error: 'Invalid email or password' });
       return;
    }

    // Create token
    const token = generateToken({ userId: user.id, role: user.role });

    res.status(200).json({
      message: 'Login successful',
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        phone: user.phone,
        city: user.city,
        role: user.role,
        isApproved: user.isApproved,
        subscriptionActive: user.subscriptionActive,
        subscriptionEndDate: user.subscriptionEndDate,
        trialUsed: user.trialUsed
      }
    });
  } catch (error) {
    console.error('Login error', error);
    res.status(500).json({ error: 'Internal server error during login' });
  }
};

// Kısa ömürlü dosya indirme token'ı (PDF/export linkleri için)
export const getFileToken = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const token = generateFileToken({ userId: req.user.userId, role: req.user.role });
    res.status(200).json({ token, expiresIn: 300 });
  } catch (error) {
    console.error('getFileToken error', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const forgotPassword = async (req: Request, res: Response): Promise<void> => {
  try {
    const { email } = req.body;
    if (!email) {
      res.status(400).json({ error: 'E-posta adresi zorunludur.' });
      return;
    }

    const cleanEmail = normalizeEmail(email);
    const user = await prisma.user.findUnique({ where: { email: cleanEmail } });
    if (!user || user.isBlocked) {
      // Güvenlik gereği kullanıcının varlığını ifşa etmeden standart mesaj döner
      res.status(200).json({ message: 'Eğer bu e-posta adresi kayıtlıysa, 6 haneli sıfırlama kodu iletildi.' });
      return;
    }

    // 6 haneli doğrulama kodu üret ve veritabanında sakla (serverless ortamda kalıcı)
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    const expiry = new Date(Date.now() + 15 * 60 * 1000); // 15 dakika geçerli

    await prisma.user.update({
      where: { id: user.id },
      data: {
        resetCode: await bcrypt.hash(code, 10),
        resetCodeExpiry: expiry
      }
    });

    const isProduction = process.env.NODE_ENV === 'production';
    let sent = false;
    if (!isProduction || process.env.RESEND_API_KEY) {
      sent = await sendPasswordResetEmail(cleanEmail, code);
    }
    if (!sent) {
      console.warn(`[Şifre Sıfırlama] ${cleanEmail} için kod e-posta ile gönderilemedi. RESEND_API_KEY yapılandırıldı mı?`);
    }

    res.status(200).json({
      message: 'Eğer bu e-posta adresi kayıtlıysa, 6 haneli sıfırlama kodu iletildi.',
      devCode: !isProduction ? code : undefined
    });
  } catch (error) {
    console.error('forgotPassword error', error);
    res.status(500).json({ error: 'Şifre sıfırlama kodu gönderilirken bir hata oluştu.' });
  }
};

export const resetPassword = async (req: Request, res: Response): Promise<void> => {
  try {
    const { email, code, newPassword } = req.body;
    if (!email || !code || !newPassword) {
      res.status(400).json({ error: 'E-posta, doğrulama kodu ve yeni şifre zorunludur.' });
      return;
    }

    if (String(newPassword).length < 6) {
      res.status(400).json({ error: 'Yeni şifre en az 6 karakter olmalıdır.' });
      return;
    }

    const cleanEmail = normalizeEmail(email);
    const user = await prisma.user.findUnique({ where: { email: cleanEmail } });

    if (!user || !user.resetCode || !user.resetCodeExpiry) {
      res.status(400).json({ error: 'Geçersiz veya hatalı doğrulama kodu girdiniz.' });
      return;
    }

    if (new Date() > user.resetCodeExpiry) {
      await prisma.user.update({
        where: { id: user.id },
        data: { resetCode: null, resetCodeExpiry: null }
      });
      res.status(400).json({ error: 'Doğrulama kodunun 15 dakikalık süresi dolmuş. Lütfen yeni kod isteyin.' });
      return;
    }

    const codeMatches = await bcrypt.compare(String(code).trim(), user.resetCode);
    if (!codeMatches) {
      res.status(400).json({ error: 'Geçersiz veya hatalı doğrulama kodu girdiniz.' });
      return;
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);
    await prisma.user.update({
      where: { id: user.id },
      data: {
        password: hashedPassword,
        resetCode: null,
        resetCodeExpiry: null
      }
    });

    res.status(200).json({ message: 'Şifreniz başarıyla sıfırlandı. Yeni şifrenizle giriş yapabilirsiniz.' });
  } catch (error) {
    console.error('resetPassword error', error);
    res.status(500).json({ error: 'Şifre sıfırlanırken bir hata oluştu.' });
  }
};
