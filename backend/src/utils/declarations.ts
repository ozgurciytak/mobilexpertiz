import { prisma } from '../lib/prisma';

export const DECLARATION_KEYS = {
  buyerTitle: 'declaration_buyer_title',
  buyerText: 'declaration_buyer_text',
  expertTitle: 'declaration_expert_title',
  expertText: 'declaration_expert_text',
  version: 'declaration_version'
} as const;

export const DEFAULT_DECLARATIONS = {
  buyerTitle: 'Araç Sahibi Kabul ve Beyan Formu',
  buyerText: [
    '1. Kayıt sırasında ve uygulama üzerinden paylaştığım araç bilgilerinin, ilan linkinin ve açıklamaların doğru ve eksiksiz olduğunu kabul ederim.',
    '2. Uygulama üzerinden talep ettiğim hizmetin ÖN EKSPERTİZ niteliğinde olduğunu; ön ekspertiz raporunun yalnızca paylaştığım bilgiler ve ilan linki üzerinden hazırlanan ön değerlendirme olduğunu, detaylı inceleme içermediğini bilirim.',
    '3. Detaylı ekspertiz talebinde bulunmam halinde, bunun için ayrıca ödeme yapacağımı ve detaylı ekspertiz raporunun ayrı bir hizmet olduğunu kabul ederim.',
    '4. Ön ekspertiz ücretini, seçtiğim ekspertiz firmasına değil, platform üzerinden belirlenen şekilde ödeyeceğimi; ödemem yönetici onayından sonra talebimin firmaya iletileceğini bilirim.',
    '5. Ekspertiz raporlarının içeriğinden raporu düzenleyen ekspertiz firmasının sorumlu olduğunu; platformun yalnızca aracılık ve aracı hizmet sağladığını kabul ederim.',
    '6. Raporu okuduktan sonra onaylama veya reddetme kararının bana ait olduğunu; onay/red kararımın firmaya ve platform yönetimine iletileceğini bilirim.',
    '7. Girdiğim bilgilerin doğruluğundan ve uygulama üzerinden yaptığım işlemlerden bizzat sorumlu olduğumu kabul ve beyan ederim.'
  ].join('\n\n'),
  expertTitle: 'Ekspertiz Firması Kabul ve Beyan Formu',
  expertText: [
    '1. Platformda sunduğum ön ekspertiz ve detaylı ekspertiz raporlarının tamamının doğruluğundan, içeriğinden ve güncelliğinden bizzat sorumlu olduğumu kabul ve beyan ederim.',
    '2. Raporlarımı yalnızca araç sahibinin paylaştığı ilan linki ve bilgiler ile gerekli incelemelere dayanarak, kendi firma ünvanım altında düzenleyeceğimi; her raporda dijital olarak mühürlenen firma yetkilisinin adının yer alacağını bilirim.',
    '3. Ön ekspertiz raporunun detaylı inceleme yerine geçmediğini; detaylı ekspertiz talebi için alıcının ayrıca platform üzerinden ödeme yapması gerektiğini kabul ederim.',
    '4. Ön ekspertiz için platformun belirlediği hakediş tutarını, raporum sisteme düştükten ve alıcı tarafından incelendikten sonra bakiye olarak takip edeceğimi; platform yönetiminin belirlediği ödeme gününde tarafıma havale edileceğini bilirim.',
    '5. Yaptığım raporlardan doğabilecek her türlü hukuki, cezai ve mali sorumluluğun şahsıma ve firmama ait olduğunu; platformun sorumlu tutulamayacağını kabul ederim.',
    '6. Üyeliğim devam ettiği sürece mesleki faaliyetimin yürürlükteki mevzuata ve etik ilkelere uygun olacağını, onaylı ekspertiz firması olmak için gerekli şartları taşıdığımı taahhüt ederim.',
    '7. Kayıt olarak bu Kabul ve Beyan Formu\'ndaki tüm hükümleri okuyup anladığımı ve kayıtsız şartsız kabul ettiğimi onaylarım.'
  ].join('\n\n'),
  version: 'v1'
};

export interface DeclarationPayload {
  buyerTitle: string;
  buyerText: string;
  expertTitle: string;
  expertText: string;
  version: string;
}

export const getDeclarations = async (): Promise<DeclarationPayload> => {
  const rows = await prisma.systemSetting.findMany({
    where: { key: { in: Object.values(DECLARATION_KEYS) } }
  });
  const map: Record<string, string> = {};
  rows.forEach((row) => { map[row.key] = row.value; });
  return {
    buyerTitle: map[DECLARATION_KEYS.buyerTitle] || DEFAULT_DECLARATIONS.buyerTitle,
    buyerText: map[DECLARATION_KEYS.buyerText] || DEFAULT_DECLARATIONS.buyerText,
    expertTitle: map[DECLARATION_KEYS.expertTitle] || DEFAULT_DECLARATIONS.expertTitle,
    expertText: map[DECLARATION_KEYS.expertText] || DEFAULT_DECLARATIONS.expertText,
    version: map[DECLARATION_KEYS.version] || DEFAULT_DECLARATIONS.version
  };
};

export const getDeclarationVersion = async (): Promise<string> => {
  const row = await prisma.systemSetting.findUnique({ where: { key: DECLARATION_KEYS.version } });
  return row?.value || DEFAULT_DECLARATIONS.version;
};

export const bumpVersion = (current: string): string => {
  const match = /^v(\d+)$/i.exec(String(current || ''));
  return `v${match ? Number(match[1]) + 1 : 1}`;
};
