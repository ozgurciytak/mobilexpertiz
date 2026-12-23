import { Request, Response } from 'express';
import { prisma } from '../lib/prisma';

const escapeHtml = (value: unknown): string =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const parseRequestId = (raw: string): number | null => {
  if (!/^\d+$/.test(raw)) return null;
  const id = Number(raw);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
};

const loadReport = async (requestId: number) => {
  return prisma.report.findUnique({
    where: { requestId },
    include: {
      expert: { select: { name: true, companyName: true } },
      request: {
        select: {
          title: true,
          plate: true,
          chassisNumber: true,
          vehicleInfo: true,
          status: true,
          isRedirected: true,
          redirectedTo: true,
          createdAt: true
        }
      }
    }
  });
};

// Müşteriye ait kişisel veriler (ad, telefon, e-posta, TC) QR doğrulama yanıtında yer almaz
const toPublicReport = (report: NonNullable<Awaited<ReturnType<typeof loadReport>>>) => ({
  valid: true,
  reportId: report.id,
  requestId: report.requestId,
  createdAt: report.createdAt,
  content: report.content,
  vehicleParts: report.vehicleParts,
  expert: {
    name: report.expert?.name || '',
    companyName: report.expert?.companyName || ''
  },
  request: {
    title: report.request.title,
    plate: report.request.plate,
    chassisNumber: report.request.chassisNumber,
    vehicleInfo: report.request.vehicleInfo,
    createdAt: report.request.createdAt,
    status: report.request.status,
    isRedirected: report.request.isRedirected,
    redirectedTo: report.request.redirectedTo
  }
});

export const verifyReportJson = async (req: Request, res: Response): Promise<void> => {
  try {
    const requestId = parseRequestId(String(req.params.requestId || ''));
    if (!requestId) {
      res.status(400).json({ valid: false, error: 'Geçersiz rapor numarası.' });
      return;
    }

    const report = await loadReport(requestId);
    if (!report) {
      res.status(404).json({ valid: false, error: 'Rapor bulunamadı.' });
      return;
    }

    res.status(200).json(toPublicReport(report));
  } catch (error) {
    console.error('verifyReportJson error', error);
    res.status(500).json({ valid: false, error: 'Doğrulama sırasında bir hata oluştu.' });
  }
};

export const verifyReportPage = async (req: Request, res: Response): Promise<void> => {
  const requestId = parseRequestId(String(req.params.requestId || ''));

  const renderPage = (title: string, body: string) => `<!DOCTYPE html>
<html lang="tr">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<meta name="robots" content="noindex, nofollow" />
<title>${escapeHtml(title)}</title>
<style>
  body { margin:0; font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif; background:#f1f5f9; color:#0f172a; }
  .wrap { max-width:560px; margin:32px auto; padding:0 16px; }
  .card { background:#fff; border-radius:16px; padding:24px; box-shadow:0 4px 24px rgba(2,6,23,.08); }
  .brand { color:#0284c7; font-weight:800; font-size:20px; margin-bottom:16px; }
  .badge { display:inline-block; padding:6px 12px; border-radius:999px; font-size:13px; font-weight:700; margin-bottom:16px; }
  .ok { background:#dcfce7; color:#166534; }
  .err { background:#fee2e2; color:#991b1b; }
  h1 { font-size:20px; margin:0 0 16px; }
  .row { display:flex; justify-content:space-between; gap:12px; padding:10px 0; border-bottom:1px solid #e2e8f0; font-size:14px; }
  .row span:first-child { color:#64748b; }
  .row span:last-child { font-weight:600; text-align:right; }
  .content { margin-top:16px; padding:14px; background:#f8fafc; border-radius:10px; font-size:14px; line-height:1.6; white-space:pre-wrap; word-break:break-word; }
  .foot { margin-top:16px; font-size:12px; color:#94a3b8; text-align:center; }
</style>
</head>
<body>
  <div class="wrap">
    <div class="card">
      <div class="brand">Mobil Ekspertiz</div>
      ${body}
    </div>
    <div class="foot">Bu sayfa Mobil Ekspertiz rapor doğrulama sistemi tarafından oluşturulmuştur.</div>
  </div>
</body>
</html>`;

  try {
    if (!requestId) {
      res.status(400).type('html').send(renderPage(
        'Geçersiz Rapor',
        `<div class="badge err">GEÇERSİZ BAĞLANTI</div><h1>Rapor numarası geçersiz</h1><p>QR kod okutulan bağlantı geçerli bir rapor numarası içermiyor.</p>`
      ));
      return;
    }

    const report = await loadReport(requestId);
    if (!report) {
      res.status(404).type('html').send(renderPage(
        'Rapor Bulunamadı',
        `<div class="badge err">BULUNAMADI</div><h1>Rapor bulunamadı</h1><p>Bu numaraya ait bir ekspertiz raporu sistemde kayıtlı değildir.</p>`
      ));
      return;
    }

    const data = toPublicReport(report);
    const rows: Array<[string, string]> = [
      ['Rapor No', `#${data.reportId}`],
      ['Talep', data.request.title],
      ['Araç', data.request.vehicleInfo || '-'],
      ['Plaka', data.request.plate || '-'],
      ['Şasi No', data.request.chassisNumber || '-'],
      ['Eksper', data.expert.companyName || data.expert.name || '-'],
      ['Rapor Tarihi', new Date(data.createdAt).toLocaleString('tr-TR')]
    ];
    if (data.request.isRedirected && data.request.redirectedTo) {
      rows.push(['Yönlendirme', data.request.redirectedTo]);
    }

    const rowsHtml = rows
      .map(([label, value]) => `<div class="row"><span>${escapeHtml(label)}</span><span>${escapeHtml(value)}</span></div>`)
      .join('');

    res.status(200).type('html').send(renderPage(
      `Rapor Doğrulandı #${data.reportId}`,
      `<div class="badge ok">DOĞRULANDI</div>
       <h1>Bu rapor Mobil Ekspertiz sisteminde doğrulanmıştır</h1>
       ${rowsHtml}
       <div class="content">${escapeHtml(data.content)}</div>`
    ));
  } catch (error) {
    console.error('verifyReportPage error', error);
    res.status(500).type('html').send(renderPage(
      'Doğrulama Hatası',
      `<div class="badge err">HATA</div><h1>Doğrulama sırasında bir hata oluştu</h1><p>Lütfen daha sonra tekrar deneyiniz.</p>`
    ));
  }
};
