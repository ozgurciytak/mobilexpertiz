import https from 'https';

const escapeHtml = (value: string): string =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * Resend API üzerinden şifre sıfırlama kodu e-postası gönderir.
 * RESEND_API_KEY ortam değişkeni yoksa gönderim yapılamaz ve false döner.
 */
export const sendPasswordResetEmail = async (to: string, code: string): Promise<boolean> => {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM || 'Mobil Ekspertiz <onboarding@resend.dev>';

  if (!apiKey) {
    console.warn('[Mail] RESEND_API_KEY tanımlı değil, e-posta gönderilemedi.');
    return false;
  }

  const payload = JSON.stringify({
    from,
    to: [to],
    subject: 'Mobil Ekspertiz - Şifre Sıfırlama Kodu',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; color: #0f172a;">
        <h2 style="color:#0284c7;">Mobil Ekspertiz</h2>
        <p>Şifrenizi sıfırlamak için aşağıdaki 6 haneli kodu uygulamadaki ilgili alana giriniz:</p>
        <p style="font-size: 32px; font-weight: bold; letter-spacing: 6px; background:#f1f5f9; padding: 16px; text-align:center; border-radius: 8px;">${escapeHtml(code)}</p>
        <p>Bu kod <strong>15 dakika</strong> geçerlidir. Bu isteği siz yapmadıysanız bu e-postayı dikkate almayınız.</p>
      </div>
    `
  });

  return new Promise((resolve) => {
    const req = https.request(
      {
        hostname: 'api.resend.com',
        path: '/emails',
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(payload)
        }
      },
      (res) => {
        let responseBody = '';
        res.on('data', (chunk) => {
          responseBody += chunk;
        });
        res.on('end', () => {
          if (res.statusCode && res.statusCode >= 200 && res.statusCode < 300) {
            resolve(true);
          } else {
            console.error('[Mail] Resend gönderim hatası:', res.statusCode, responseBody);
            resolve(false);
          }
        });
      }
    );

    req.on('error', (err) => {
      console.error('[Mail] Resend bağlantı hatası:', err.message);
      resolve(false);
    });

    req.write(payload);
    req.end();
  });
};
