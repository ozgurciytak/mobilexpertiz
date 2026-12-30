import PDFDocument from 'pdfkit';
import path from 'path';
import fs from 'fs';
import http from 'http';
import https from 'https';
import QRCode from 'qrcode';

// Uzak görselleri zaman aşımı ile indirir (PDF üretiminin kilitlenmesini önler)
const fetchRemoteBuffer = (url: string, timeoutMs = 8000): Promise<Buffer> =>
  new Promise((resolve, reject) => {
    const client = url.startsWith('https://') ? https : http;
    const req = client.get(url, (res) => {
      if (res.statusCode !== 200) {
        res.resume();
        reject(new Error(`Image fetch failed: ${res.statusCode}`));
        return;
      }
      const chunks: Buffer[] = [];
      res.on('data', (chunk: Buffer) => chunks.push(chunk));
      res.on('end', () => resolve(Buffer.concat(chunks)));
      res.on('error', reject);
    });
    req.setTimeout(timeoutMs, () => {
      req.destroy(new Error('Image fetch timeout'));
    });
    req.on('error', reject);
  });

const getAssetPath = (subPath: string) => {
  const p1 = path.resolve(__dirname, '../assets', subPath);
  if (fs.existsSync(p1)) return p1;
  const p2 = path.resolve(__dirname, '../../src/assets', subPath);
  if (fs.existsSync(p2)) return p2;
  const p3 = path.resolve(process.cwd(), 'src/assets', subPath);
  if (fs.existsSync(p3)) return p3;
  return p1;
};

const createDoc = () => {
  const doc = new PDFDocument({ margin: 50 });
  
  const regularFont = getAssetPath('fonts/Roboto-Regular.ttf');
  const boldFont = getAssetPath('fonts/Roboto-Bold.ttf');
  
  doc.registerFont('Roboto', regularFont);
  doc.registerFont('Roboto-Bold', boldFont);
  doc.font('Roboto');
  
  return doc;
};

export const createPDFBuffer = (title: string, content: string): Promise<Buffer> => {
  return new Promise((resolve, reject) => {
    const doc = createDoc();
    const chunks: Buffer[] = [];

    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', (err) => {
        console.error('PDF Doc Error:', err);
        reject(err);
    });

    // Add content to PDF
    doc.fontSize(25).text(title, { align: 'center' });
    doc.moveDown();
    doc.fontSize(12).text(content, { align: 'left' });
    
    doc.end();
  });
};

export const createReportPDFBuffer = (reportData: any): Promise<Buffer> => {
    return new Promise(async (resolve, reject) => {
      const doc = createDoc();
      const chunks: Buffer[] = [];
  
      doc.on('data', (chunk) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', (err) => reject(err));
  
      // Generate QR Code Buffer
      let qrCodeBuffer: Buffer | null = null;
      try {
          const baseVerifyUrl = process.env.PUBLIC_URL || 'https://mobilexpertiz.vercel.app';
          const verifyUrl = `${baseVerifyUrl}/verify-report/${reportData.requestId}`;
          qrCodeBuffer = await QRCode.toBuffer(verifyUrl, {
              margin: 1,
              width: 80,
              color: { dark: '#1e293b', light: '#ffffff' }
          });
      } catch (err) {
          console.error('QR Code generation error:', err);
      }

      const request = reportData.request || {};
      const user = request.user || {};
      const expert = reportData.expert || {};
      const firmName = expert.companyName || expert.name || 'Ekspertiz Firması';
      const isDetailedReport = request.requestType === 'DETAILED';
      const reportTitle = isDetailedReport ? 'Detaylı Ekspertiz Raporu' : 'Ön Ekspertiz Raporu';

      // 1. Antet: firma ünvanı (sol) ve QR doğrulama (sağ)
      doc.fillColor('#1e293b').fontSize(18).font('Roboto-Bold').text(firmName, 50, 42, { align: 'left', width: 400 });
      const firmContact = [expert.city, expert.phone].filter(Boolean).join(' • ');
      doc.fontSize(9).font('Roboto').fillColor('#64748b').text(firmContact || 'Yetkili Ekspertiz Firması', 50, 66, { align: 'left', width: 400 });
      
      if (qrCodeBuffer) {
        doc.image(qrCodeBuffer, 480, 25, { width: 60 });
        doc.fontSize(7).fillColor('#1e293b').text('RAPORU DOĞRULA', 480, 88, { width: 60, align: 'center' });
      }

      doc.strokeColor('#cbd5e1').lineWidth(1).moveTo(50, 105).lineTo(560, 105).stroke();
      doc.moveDown(3);

      doc.fillColor('black').fontSize(16).font('Roboto-Bold').text(reportTitle, 50, 125, { align: 'left' });
      doc.moveDown(0.5);
      
      doc.fontSize(11).font('Roboto-Bold').text('Araç ve Müşteri Bilgileri:', 50, doc.y, { align: 'left', underline: true });
      doc.moveDown(0.3);
      
      // Plaka & Sase
      doc.fontSize(10).font('Roboto-Bold').text('Plaka:', 50, doc.y, { continued: true });
      doc.font('Roboto').text(` ${request.plate || 'Belirtilmedi'}`);
      
      doc.fontSize(10).font('Roboto-Bold').text('Şase No:', 50, doc.y, { continued: true });
      doc.font('Roboto').text(` ${request.chassisNumber || 'Belirtilmedi'}`);
      
      doc.fontSize(10).font('Roboto-Bold').text('Müşteri:', 50, doc.y, { continued: true });
      doc.font('Roboto').text(` ${user.name || 'Belirtilmedi'} (${user.phone || ''})`);

      if (request.vehicleInfo) {
        doc.fontSize(10).font('Roboto-Bold').text('Araç Bilgisi:', 50, doc.y, { continued: true });
        doc.font('Roboto').text(` ${request.vehicleInfo}`);
      }
      if (request.vehicleUrl) {
        doc.fontSize(10).font('Roboto-Bold').fillColor('#1e293b').text('İlan Linki:', 50, doc.y, { continued: true });
        doc.font('Roboto').fillColor('#0284c7').text(` ${request.vehicleUrl}`, { link: request.vehicleUrl, underline: true });
        doc.fillColor('#1e293b');
      }

      doc.moveDown(0.5);
      doc.fontSize(11).font('Roboto-Bold').text('Ekspertiz Sorumlusu:', 50, doc.y, { align: 'left', underline: true });
      doc.moveDown(0.3);
      doc.fontSize(10).font('Roboto-Bold').text('Firma:', 50, doc.y, { continued: true });
      doc.font('Roboto').text(` ${firmName}`);
      doc.fontSize(10).font('Roboto-Bold').text('Firma Yetkilisi:', 50, doc.y, { continued: true });
      doc.font('Roboto').text(` ${reportData.authorizedName || expert.name || 'Bilinmiyor'}`);
      doc.fontSize(10).font('Roboto-Bold').text('Uzman Tel:', 50, doc.y, { continued: true });
      doc.font('Roboto').text(` ${expert.phone || 'Bilinmiyor'}`);
      doc.fontSize(10).font('Roboto-Bold').text('Rapor Tarihi:', 50, doc.y, { continued: true });
      doc.font('Roboto').text(` ${reportData.createdAt ? new Date(reportData.createdAt).toLocaleDateString('tr-TR') : '-'}`);
      
      doc.moveDown();
      doc.strokeColor('#e2e8f0').lineWidth(1).moveTo(50, doc.y).lineTo(560, doc.y).stroke();
      doc.moveDown();

      // EVALUATION SECTION
      doc.fontSize(14).font('Roboto-Bold').text('EKSPERTİZ DEĞERLENDİRMESİ', 50, doc.y, { align: 'left' });
      doc.moveDown(0.5);
      doc.fontSize(11).font('Roboto').fillColor('#1e293b').text(reportData.content || 'Uzman görüşü girilmedi.', { align: 'left' });
      doc.moveDown();

      doc.strokeColor('#e2e8f0').lineWidth(0.5).moveTo(50, doc.y).lineTo(560, doc.y).stroke();
      doc.moveDown();

      if (reportData.vehicleParts) {
          doc.fontSize(13).font('Roboto-Bold').fillColor('black').text(
              isDetailedReport ? 'Rapor Sonucu:' : 'Görünen Yerler (Kaporta) Durumu:',
              50, doc.y, { align: 'left' }
          );
          doc.moveDown(1);
          
          try {
              const partsRaw = typeof reportData.vehicleParts === 'string' 
                ? JSON.parse(reportData.vehicleParts) 
                : reportData.vehicleParts;
              
              const partEntries = Object.entries(partsRaw).filter(([_, data]) => {
                  const val = data as any;
                  const status = typeof val === 'object' ? val.status : data;
                  return status !== null && status !== undefined;
              });

              if (partEntries.length > 0) {
                  const colCount = 3;
                  const colWidth = 175;
                  const imgWidth = 160;
                  const imgHeight = 110;
                  const startX = 50;

                  for (let i = 0; i < partEntries.length; i += colCount) {
                      const rowItems = partEntries.slice(i, i + colCount);
                      
                      if (doc.y > 600) {
                          doc.addPage();
                      }
                      
                      const currentRowY = doc.y;
                      const hasRowImage = rowItems.some(([_, d]) => {
                          const v = d as any;
                          return typeof v === 'object' && v !== null && Boolean(v.imageUrl);
                      });
                      const hasRowNotes = rowItems.some(([_, d]) => {
                          const v = d as any;
                          return typeof v === 'object' && v !== null && Boolean(v.notes);
                      });

                      rowItems.forEach((item, idx) => {
                          const [part, data] = item;
                          const x = startX + (idx * colWidth);
                          const val = data as any;
                          const status = typeof val === 'object' ? val.status : data;
                          
                          doc.fontSize(9).font('Roboto-Bold').fillColor('#1e293b').text(`${part}:`, x, currentRowY, { width: colWidth - 10, align: 'left' });
                          const statusText = String(status || '');
                          const statusColor = statusText.includes('Değişen') ? '#ef4444' : (statusText.includes('Orijinal') ? '#22c55e' : '#f59e0b');
                          doc.fillColor(statusColor).font('Roboto').text(`${status}`, x, currentRowY + 11, { width: colWidth - 10, align: 'left' });
                          
                          if (typeof val === 'object' && val.notes) {
                              doc.fontSize(8).fillColor('#64748b').font('Roboto').text(`${val.notes}`, x, currentRowY + 23, { width: colWidth - 10, height: 20, align: 'left' });
                          }
                      });

                      for (let idx = 0; idx < rowItems.length; idx++) {
                          const item = rowItems[idx];
                          const [_, data] = item;
                          const x = startX + (idx * colWidth);
                          const val = data as any;
                          const imageUrl = typeof val === 'object' ? val.imageUrl : null;
                          
                          if (imageUrl) {
                              try {
                                  let imgData: Buffer | string;
                                  if (imageUrl.startsWith('http://') || imageUrl.startsWith('https://')) {
                                      imgData = await fetchRemoteBuffer(imageUrl);
                                  } else {
                                      imgData = path.resolve(__dirname, '../../', imageUrl.replace(/^\//, ''));
                                      if (!fs.existsSync(imgData)) throw new Error('Local image not found');
                                  }
                                  doc.image(imgData, x, currentRowY + 45, { width: imgWidth, height: imgHeight });
                              } catch (e) {
                                  doc.rect(x, currentRowY + 45, imgWidth, imgHeight).strokeColor('#cbd5e1').stroke();
                              }
                          }
                      }

                      doc.y = currentRowY + (hasRowImage ? 45 + imgHeight + 25 : (hasRowNotes ? 52 : 32));
                  }
              }
          } catch (e) {
              console.error('Grid generation error:', e);
          }
      }

      // GENERAL ATTACHMENTS / DOCUMENT URLS
      if (reportData.documentUrls) {
          const links = String(reportData.documentUrls)
              .split(',')
              .map((s: string) => s.trim())
              .filter(Boolean);

          if (links.length > 0) {
              if (doc.y > 680) doc.addPage();
              doc.moveDown(1);
              doc.fontSize(13).font('Roboto-Bold').fillColor('black').text('Rapor Fotoğrafları ve Ek Belgeler:', 50, doc.y, { align: 'left' });
              doc.moveDown(0.5);

              for (const link of links) {
                  const isImage = /\.(jpe?g|png|webp)(\?.*)?$/i.test(link) || link.includes('res.cloudinary.com');
                  if (isImage) {
                      try {
                          let imgData: Buffer | string;
                          if (link.startsWith('http://') || link.startsWith('https://')) {
                              imgData = await fetchRemoteBuffer(link);
                          } else {
                              imgData = path.resolve(__dirname, '../../', link.replace(/^\//, ''));
                              if (!fs.existsSync(imgData)) throw new Error('Local image not found');
                          }
                          if (doc.y > 540) doc.addPage();
                          doc.image(imgData, 50, doc.y, { fit: [240, 160] });
                          doc.y += 170;
                      } catch {
                          doc.fontSize(9).fillColor('#0284c7').font('Roboto').text(link, 50, doc.y, { link });
                          doc.moveDown(0.4);
                      }
                  } else {
                      doc.fontSize(9).fillColor('#0284c7').font('Roboto').text(link, 50, doc.y, { link });
                      doc.moveDown(0.4);
                  }
              }
          }
      }

      // Rapor sonu: firma yetkilisinin adı sağ altta
      if (doc.y > 620) doc.addPage();
      doc.moveDown(2);
      const signAuthorized = reportData.authorizedName || expert.name || 'Firma Yetkilisi';
      doc.fontSize(11).font('Roboto').fillColor('#1e293b').text('Saygılarımızla,', 50, doc.y, { width: 510, align: 'right' });
      doc.fontSize(13).font('Roboto-Bold').fillColor('#0f172a').text(signAuthorized, 50, doc.y + 2, { width: 510, align: 'right' });
      doc.fontSize(10).font('Roboto').fillColor('#475569').text(firmName, 50, doc.y + 2, { width: 510, align: 'right' });
      doc.fontSize(8).fillColor('#94a3b8').text(`${reportTitle} • ${firmName} sorumluluğunda düzenlenmiştir.`, 50, doc.y + 4, { width: 510, align: 'right' });

      doc.moveDown(2);
      doc.fontSize(9).fillColor('#94a3b8').font('Roboto').text(`Bu rapor ${firmName} tarafından dijital ortamda mühürlenerek üretilmiştir.`, 50, doc.y, { align: 'left' });
  
      doc.end();
    });
};

const formatDate = (value: unknown): string => {
    if (!value) return '-';
    const date = new Date(value as any);
    return isNaN(date.getTime()) ? '-' : date.toLocaleString('tr-TR');
};

const addField = (doc: PDFKit.PDFDocument, label: string, value: unknown): void => {
    doc.fontSize(11).font('Roboto-Bold').fillColor('#1e293b').text(`${label}: `, { continued: true });
    doc.font('Roboto').fillColor('#0f172a').text(String(value ?? '-').trim() || '-');
};

export const createUserProfilePDFBuffer = (userData: any): Promise<Buffer> => {
    return new Promise((resolve, reject) => {
        const doc = createDoc();
        const chunks: Buffer[] = [];

        doc.on('data', (chunk) => chunks.push(chunk));
        doc.on('end', () => resolve(Buffer.concat(chunks)));
        doc.on('error', (err) => reject(err));

        doc.fontSize(20).font('Roboto-Bold').fillColor('#1e293b').text('Kullanıcı Bilgi Formu', { align: 'center' });
        doc.moveDown(0.5);
        doc.fontSize(10).font('Roboto').fillColor('#64748b').text('Mobil Expertiz - Sistem Kaydı', { align: 'center' });
        doc.moveDown(1.5);
        doc.strokeColor('#cbd5e1').lineWidth(1).moveTo(50, doc.y).lineTo(560, doc.y).stroke();
        doc.moveDown(1);

        addField(doc, 'Ad Soyad', userData.name);
        addField(doc, 'E-posta', userData.email);
        addField(doc, 'Telefon', userData.phone);
        addField(doc, 'Şehir', userData.city);
        addField(doc, 'Rol', userData.role);
        if (userData.tcNo) addField(doc, 'TC Kimlik No', userData.tcNo);
        if (userData.taxOffice) addField(doc, 'Vergi Dairesi', userData.taxOffice);
        if (userData.taxNumber) addField(doc, 'Vergi Numarası', userData.taxNumber);
        if (userData.companyName) addField(doc, 'Firma Ünvanı', userData.companyName);
        if (userData.role === 'EXPERT') {
            addField(doc, 'Onay Durumu', userData.isApproved ? 'Onaylı' : 'Onay Bekliyor');
            addField(doc, 'Abonelik', userData.subscriptionActive ? 'Aktif' : 'Pasif');
            addField(doc, 'Abonelik Bitiş', formatDate(userData.subscriptionEndDate));
        }
        addField(doc, 'Kayıt Tarihi', formatDate(userData.createdAt));
        addField(doc, 'Beyan Kabul Tarihi', userData.declarationAcceptedAt ? formatDate(userData.declarationAcceptedAt) : '-');
        addField(doc, 'Beyan Sürümü', userData.declarationVersion || '-');

        doc.end();
    });
};

export const createRequestDetailPDFBuffer = (requestData: any): Promise<Buffer> => {
    return new Promise((resolve, reject) => {
        const doc = createDoc();
        const chunks: Buffer[] = [];

        doc.on('data', (chunk) => chunks.push(chunk));
        doc.on('end', () => resolve(Buffer.concat(chunks)));
        doc.on('error', (err) => reject(err));

        const user = requestData.user || {};
        const expert = requestData.selectedExpert || {};

        doc.fontSize(20).font('Roboto-Bold').fillColor('#1e293b').text('Ekspertiz Talebi Detayları', { align: 'center' });
        doc.moveDown(0.5);
        doc.fontSize(10).font('Roboto').fillColor('#64748b').text(`Talep No: #${requestData.id ?? '-'}`, { align: 'center' });
        doc.moveDown(1.5);
        doc.strokeColor('#cbd5e1').lineWidth(1).moveTo(50, doc.y).lineTo(560, doc.y).stroke();
        doc.moveDown(1);

        doc.fontSize(13).font('Roboto-Bold').fillColor('#0284c7').text('Talep Bilgileri');
        doc.moveDown(0.4);
        addField(doc, 'Başlık', requestData.title);
        addField(doc, 'Açıklama', requestData.description);
        addField(doc, 'Konum', requestData.location);
        addField(doc, 'Araç Bilgisi', requestData.vehicleInfo);
        addField(doc, 'Plaka', requestData.plate);
        addField(doc, 'Şasi No', requestData.chassisNumber);
        addField(doc, 'Durum', requestData.status);
        addField(doc, 'Oluşturulma', formatDate(requestData.createdAt));
        if (requestData.isRedirected) {
            addField(doc, 'Yönlendirildiği Yer', requestData.redirectedTo);
            addField(doc, 'Yönlendirme Nedeni', requestData.redirectReason);
        }

        doc.moveDown(1);
        doc.fontSize(13).font('Roboto-Bold').fillColor('#0284c7').text('Müşteri Bilgileri');
        doc.moveDown(0.4);
        addField(doc, 'Ad Soyad', user.name);
        addField(doc, 'Telefon', user.phone);
        addField(doc, 'E-posta', user.email);

        if (expert && (expert.name || expert.companyName)) {
            doc.moveDown(1);
            doc.fontSize(13).font('Roboto-Bold').fillColor('#0284c7').text('Atanan Uzman');
            doc.moveDown(0.4);
            addField(doc, 'Ad Soyad', expert.name);
            addField(doc, 'Firma', expert.companyName);
            addField(doc, 'Telefon', expert.phone);
        }

        doc.moveDown(2);
        doc.fontSize(9).font('Roboto').fillColor('#94a3b8').text(`Bu belge ${formatDate(new Date())} tarihinde Mobil Expertiz tarafından oluşturulmuştur.`);

        doc.end();
    });
};
