// Shared vocabularies for the SCRIPT nodes. Pure data — no model involved.

export const SCAM_TYPES = [
  'PARCEL_COURIER',
  'POLICE_MACAU_CALL',
  'BANK_TAC_PHISHING',
  'LHDN_GOVERNMENT',
  'JOB_TASK_SCAM',
  'INVESTMENT_CRYPTO',
  'LOVE_SCAM',
  'PRIZE_LUCKY_DRAW',
  'LEGIT_NOT_SCAM',
];

export const SCAM_LABELS = {
  PARCEL_COURIER: { en: 'Parcel / courier scam', bm: 'Scam parcel / kurier', zh: '包裹快递诈骗', emoji: '📦' },
  POLICE_MACAU_CALL: { en: 'Police / "Macau scam" impersonation', bm: 'Samar polis / Macau scam', zh: '冒充警察（澳门骗局）', emoji: '👮' },
  BANK_TAC_PHISHING: { en: 'Bank / TAC phishing', bm: 'Phishing bank / TAC', zh: '银行／验证码钓鱼', emoji: '🏦' },
  LHDN_GOVERNMENT: { en: 'LHDN / government impersonation', bm: 'Samar LHDN / kerajaan', zh: '冒充税务局／政府', emoji: '🏛️' },
  JOB_TASK_SCAM: { en: 'Job / task scam', bm: 'Scam kerja / task', zh: '兼职任务诈骗', emoji: '💼' },
  INVESTMENT_CRYPTO: { en: 'Investment / crypto scam', bm: 'Scam pelaburan / kripto', zh: '投资／加密货币诈骗', emoji: '📈' },
  LOVE_SCAM: { en: 'Love scam', bm: 'Love scam / scam cinta', zh: '爱情诈骗', emoji: '💔' },
  PRIZE_LUCKY_DRAW: { en: 'Prize / lucky draw scam', bm: 'Scam hadiah / cabutan bertuah', zh: '中奖／抽奖诈骗', emoji: '🎁' },
  LEGIT_NOT_SCAM: { en: 'Looks legit', bm: 'Nampak sah', zh: '看起来正常', emoji: '✅' },
};
// Shown instead of "Looks legit" when no scam type fits but the risk tier is not SELAMAT.
export const SUSPICIOUS_LABEL = { en: 'Suspicious message', bm: 'Mesej mencurigakan', zh: '可疑讯息', emoji: '⚠️' };
export const labelFor = (scamType, tier) => (scamType === 'LEGIT_NOT_SCAM' && tier && tier !== 'SELAMAT' ? SUSPICIOUS_LABEL : SCAM_LABELS[scamType] || SUSPICIOUS_LABEL);

export const RISK_TIERS = ['SELAMAT', 'HATI_HATI', 'BAHAYA'];
export const TIER_LABELS = {
  SELAMAT: { bm: 'Selamat', en: 'Safe', zh: '安全', color: '#1f9d55' },
  HATI_HATI: { bm: 'Hati-hati', en: 'Be careful', zh: '小心', color: '#f2a900' },
  BAHAYA: { bm: 'Bahaya', en: 'Danger', zh: '危险', color: '#cc0001' },
};

// term, language, category, weight, scam-type hints
// categories: urgency | threat | credential | money | lure | secrecy | romance
const L = (term, lang, cat, w, tags = []) => ({ term, lang, cat, w, tags });

export const LEXICON = [
  // --- Bahasa Melayu ---
  L('segera', 'bm', 'urgency', 6), L('dengan segera', 'bm', 'urgency', 4),
  L('hari ini', 'bm', 'urgency', 3), L('dalam masa 24 jam', 'bm', 'urgency', 8), L('24 jam', 'bm', 'urgency', 5),
  L('akhir', 'bm', 'urgency', 2), L('notis terakhir', 'bm', 'urgency', 8), L('peringatan terakhir', 'bm', 'urgency', 8),
  L('disekat', 'bm', 'threat', 8, ['BANK_TAC_PHISHING']), L('dibekukan', 'bm', 'threat', 8, ['BANK_TAC_PHISHING', 'POLICE_MACAU_CALL']),
  L('digantung', 'bm', 'threat', 6, ['BANK_TAC_PHISHING']),
  L('waran tangkap', 'bm', 'threat', 12, ['POLICE_MACAU_CALL']), L('waran', 'bm', 'threat', 6, ['POLICE_MACAU_CALL']),
  L('mahkamah', 'bm', 'threat', 6, ['POLICE_MACAU_CALL', 'LHDN_GOVERNMENT']), L('saman', 'bm', 'threat', 6, ['POLICE_MACAU_CALL', 'LHDN_GOVERNMENT']),
  L('pengubahan wang haram', 'bm', 'threat', 12, ['POLICE_MACAU_CALL']), L('polis', 'bm', 'threat', 4, ['POLICE_MACAU_CALL']),
  L('pegawai', 'bm', 'threat', 2, ['POLICE_MACAU_CALL', 'LHDN_GOVERNMENT']), L('bukit aman', 'bm', 'threat', 6, ['POLICE_MACAU_CALL']),
  L('cukai', 'bm', 'money', 4, ['LHDN_GOVERNMENT']), L('tertunggak', 'bm', 'threat', 6, ['LHDN_GOVERNMENT']),
  L('bayaran balik cukai', 'bm', 'lure', 8, ['LHDN_GOVERNMENT']), L('lhdn', 'bm', 'lure', 4, ['LHDN_GOVERNMENT']),
  L('bantuan', 'bm', 'lure', 3, ['LHDN_GOVERNMENT']), L('sumbangan tunai', 'bm', 'lure', 5, ['LHDN_GOVERNMENT']),
  L('kod tac', 'bm', 'credential', 15, ['BANK_TAC_PHISHING']), L('kod pengesahan', 'bm', 'credential', 12, ['BANK_TAC_PHISHING']),
  L('kata laluan', 'bm', 'credential', 12, ['BANK_TAC_PHISHING']),
  L('jangan beritahu', 'bm', 'secrecy', 10, ['POLICE_MACAU_CALL']), L('rahsia', 'bm', 'secrecy', 6, ['POLICE_MACAU_CALL']),
  L('bungkusan', 'bm', 'lure', 6, ['PARCEL_COURIER']), L('parcel', 'bm', 'lure', 6, ['PARCEL_COURIER']), L('alamat tidak lengkap', 'bm', 'lure', 10, ['PARCEL_COURIER']),
  L('kastam', 'bm', 'threat', 6, ['PARCEL_COURIER', 'POLICE_MACAU_CALL']), L('caj penghantaran', 'bm', 'money', 8, ['PARCEL_COURIER']),
  L('tahniah', 'bm', 'lure', 6, ['PRIZE_LUCKY_DRAW']), L('menang', 'bm', 'lure', 6, ['PRIZE_LUCKY_DRAW']), L('hadiah', 'bm', 'lure', 5, ['PRIZE_LUCKY_DRAW']),
  L('cabutan bertuah', 'bm', 'lure', 10, ['PRIZE_LUCKY_DRAW']), L('tuntut', 'bm', 'lure', 4, ['PRIZE_LUCKY_DRAW']),
  L('kerja sambilan', 'bm', 'lure', 8, ['JOB_TASK_SCAM']), L('gaji harian', 'bm', 'lure', 8, ['JOB_TASK_SCAM']), L('komisen', 'bm', 'lure', 6, ['JOB_TASK_SCAM', 'INVESTMENT_CRYPTO']),
  L('kerja dari rumah', 'bm', 'lure', 6, ['JOB_TASK_SCAM']), L('like video', 'bm', 'lure', 10, ['JOB_TASK_SCAM']), L('tugasan', 'bm', 'lure', 5, ['JOB_TASK_SCAM']),
  L('pelaburan', 'bm', 'lure', 6, ['INVESTMENT_CRYPTO']), L('pulangan', 'bm', 'lure', 6, ['INVESTMENT_CRYPTO']), L('dijamin', 'bm', 'lure', 8, ['INVESTMENT_CRYPTO']),
  L('untung', 'bm', 'lure', 4, ['INVESTMENT_CRYPTO']), L('modal', 'bm', 'lure', 3, ['INVESTMENT_CRYPTO']),
  L('sayang', 'bm', 'romance', 4, ['LOVE_SCAM']), L('rindu', 'bm', 'romance', 4, ['LOVE_SCAM']), L('kahwin', 'bm', 'romance', 4, ['LOVE_SCAM']),
  L('pindahkan', 'bm', 'money', 6), L('bayar dahulu', 'bm', 'money', 8), L('yuran', 'bm', 'money', 5), L('deposit', 'bm', 'money', 4),
  L('klik pautan', 'bm', 'urgency', 6), L('muat turun', 'bm', 'urgency', 4),
  // --- English ---
  L('urgent', 'en', 'urgency', 6), L('immediately', 'en', 'urgency', 6), L('within 24 hours', 'en', 'urgency', 8), L('final notice', 'en', 'urgency', 8),
  L('act now', 'en', 'urgency', 6), L('last chance', 'en', 'urgency', 6), L('expire', 'en', 'urgency', 4),
  L('suspended', 'en', 'threat', 8, ['BANK_TAC_PHISHING']), L('blocked', 'en', 'threat', 6, ['BANK_TAC_PHISHING']), L('frozen', 'en', 'threat', 8, ['BANK_TAC_PHISHING', 'POLICE_MACAU_CALL']),
  L('arrest warrant', 'en', 'threat', 12, ['POLICE_MACAU_CALL']), L('money laundering', 'en', 'threat', 12, ['POLICE_MACAU_CALL']), L('police', 'en', 'threat', 4, ['POLICE_MACAU_CALL']),
  L('court', 'en', 'threat', 5, ['POLICE_MACAU_CALL']), L('customs', 'en', 'threat', 5, ['PARCEL_COURIER']),
  L('tac', 'en', 'credential', 10, ['BANK_TAC_PHISHING']), L('otp', 'en', 'credential', 12, ['BANK_TAC_PHISHING']), L('password', 'en', 'credential', 10, ['BANK_TAC_PHISHING']),
  L('pin number', 'en', 'credential', 10, ['BANK_TAC_PHISHING']), L('verify your account', 'en', 'credential', 10, ['BANK_TAC_PHISHING']), L('secure code', 'en', 'credential', 10, ['BANK_TAC_PHISHING']),
  L('do not tell', 'en', 'secrecy', 10, ['POLICE_MACAU_CALL']), L("don't tell", 'en', 'secrecy', 10), L('jangan bagitahu', 'bm', 'secrecy', 10), L('keep this confidential', 'en', 'secrecy', 8),
  L('parcel', 'en', 'lure', 6, ['PARCEL_COURIER']), L('delivery failed', 'en', 'lure', 10, ['PARCEL_COURIER']), L('incomplete address', 'en', 'lure', 10, ['PARCEL_COURIER']),
  L('redelivery', 'en', 'lure', 8, ['PARCEL_COURIER']), L('shipping fee', 'en', 'money', 8, ['PARCEL_COURIER']),
  L('congratulations', 'en', 'lure', 6, ['PRIZE_LUCKY_DRAW']), L('you have won', 'en', 'lure', 10, ['PRIZE_LUCKY_DRAW']), L('lucky draw', 'en', 'lure', 10, ['PRIZE_LUCKY_DRAW']),
  L('claim your', 'en', 'lure', 6, ['PRIZE_LUCKY_DRAW']), L('processing fee', 'en', 'money', 8, ['PRIZE_LUCKY_DRAW', 'JOB_TASK_SCAM']),
  L('part time', 'en', 'lure', 6, ['JOB_TASK_SCAM']), L('part-time', 'en', 'lure', 6, ['JOB_TASK_SCAM']), L('daily salary', 'en', 'lure', 8, ['JOB_TASK_SCAM']),
  L('commission', 'en', 'lure', 6, ['JOB_TASK_SCAM', 'INVESTMENT_CRYPTO']), L('simple task', 'en', 'lure', 8, ['JOB_TASK_SCAM']), L('work from home', 'en', 'lure', 6, ['JOB_TASK_SCAM']),
  L('investment', 'en', 'lure', 5, ['INVESTMENT_CRYPTO']), L('guaranteed', 'en', 'lure', 8, ['INVESTMENT_CRYPTO']), L('profit', 'en', 'lure', 4, ['INVESTMENT_CRYPTO']),
  L('crypto', 'en', 'lure', 6, ['INVESTMENT_CRYPTO']), L('usdt', 'en', 'lure', 8, ['INVESTMENT_CRYPTO']), L('bitcoin', 'en', 'lure', 6, ['INVESTMENT_CRYPTO']), L('returns', 'en', 'lure', 4, ['INVESTMENT_CRYPTO']),
  L('my dear', 'en', 'romance', 5, ['LOVE_SCAM']), L('honey', 'en', 'romance', 4, ['LOVE_SCAM']), L('my love', 'en', 'romance', 5, ['LOVE_SCAM']),
  L('oil rig', 'en', 'romance', 8, ['LOVE_SCAM']), L('stuck at the airport', 'en', 'romance', 10, ['LOVE_SCAM']), L('gift box', 'en', 'romance', 6, ['LOVE_SCAM', 'PARCEL_COURIER']),
  L('transfer', 'en', 'money', 4), L('pay first', 'en', 'money', 8), L('clearance fee', 'en', 'money', 10, ['LOVE_SCAM', 'PARCEL_COURIER']), L('i miss you', 'en', 'romance', 4, ['LOVE_SCAM']), L('pay you back', 'en', 'romance', 6, ['LOVE_SCAM']), L('deposit', 'en', 'money', 4), L('click the link', 'en', 'urgency', 6), L('click here', 'en', 'urgency', 6),
  // --- 中文 ---
  L('紧急', 'zh', 'urgency', 6), L('立即', 'zh', 'urgency', 6), L('马上', 'zh', 'urgency', 4), L('24小时', 'zh', 'urgency', 6),
  L('冻结', 'zh', 'threat', 8, ['BANK_TAC_PHISHING', 'POLICE_MACAU_CALL']), L('逮捕令', 'zh', 'threat', 12, ['POLICE_MACAU_CALL']), L('警察', 'zh', 'threat', 4, ['POLICE_MACAU_CALL']),
  L('洗钱', 'zh', 'threat', 12, ['POLICE_MACAU_CALL']), L('法院', 'zh', 'threat', 5, ['POLICE_MACAU_CALL']), L('海关', 'zh', 'threat', 5, ['PARCEL_COURIER']),
  L('验证码', 'zh', 'credential', 12, ['BANK_TAC_PHISHING']), L('密码', 'zh', 'credential', 10, ['BANK_TAC_PHISHING']),
  L('不要告诉', 'zh', 'secrecy', 10, ['POLICE_MACAU_CALL']), L('请勿告诉', 'zh', 'secrecy', 10), L('手续费', 'zh', 'money', 8, ['PRIZE_LUCKY_DRAW']), L('领取', 'zh', 'lure', 4, ['PRIZE_LUCKY_DRAW']), L('保密', 'zh', 'secrecy', 6),
  L('包裹', 'zh', 'lure', 6, ['PARCEL_COURIER']), L('快递', 'zh', 'lure', 6, ['PARCEL_COURIER']),
  L('恭喜', 'zh', 'lure', 6, ['PRIZE_LUCKY_DRAW']), L('中奖', 'zh', 'lure', 10, ['PRIZE_LUCKY_DRAW']), L('抽奖', 'zh', 'lure', 8, ['PRIZE_LUCKY_DRAW']),
  L('兼职', 'zh', 'lure', 8, ['JOB_TASK_SCAM']), L('佣金', 'zh', 'lure', 6, ['JOB_TASK_SCAM', 'INVESTMENT_CRYPTO']), L('日薪', 'zh', 'lure', 8, ['JOB_TASK_SCAM']),
  L('投资', 'zh', 'lure', 6, ['INVESTMENT_CRYPTO']), L('保证回报', 'zh', 'lure', 10, ['INVESTMENT_CRYPTO']), L('稳赚', 'zh', 'lure', 10, ['INVESTMENT_CRYPTO']), L('高回报', 'zh', 'lure', 8, ['INVESTMENT_CRYPTO']),
  L('亲爱的', 'zh', 'romance', 5, ['LOVE_SCAM']), L('转账', 'zh', 'money', 6), L('汇款', 'zh', 'money', 6), L('点击链接', 'zh', 'urgency', 6),
];

// Official domains vs. tokens scammers squat on. A host containing a token but NOT
// ending in an official domain is a lookalike.
export const BRANDS = [
  { brand: 'Pos Malaysia / Poslaju', official: ['pos.com.my', 'poslaju.com.my'], tokens: ['poslaju', 'posmalaysia', 'poslajumy', 'posmy'], type: 'PARCEL_COURIER' },
  { brand: 'J&T Express', official: ['jtexpress.my'], tokens: ['jtexpress', 'jnt-express', 'jntexpress'], type: 'PARCEL_COURIER' },
  { brand: 'Maybank', official: ['maybank2u.com.my', 'maybank.com.my', 'maybank.com', 'maybank2u.com.sg', 'maybank2e.net'], tokens: ['maybank', 'maybnk', 'mybank2u', 'm2u'], type: 'BANK_TAC_PHISHING' },
  { brand: 'CIMB', official: ['cimbclicks.com.my', 'cimb.com.my', 'cimb.com', 'cimbclicks.com.sg', 'cimb.com.sg'], tokens: ['cimb', 'cimbclick'], type: 'BANK_TAC_PHISHING' },
  { brand: 'Public Bank', official: ['pbebank.com', 'publicbank.com.my'], tokens: ['pbebank', 'publicbank'], type: 'BANK_TAC_PHISHING' },
  { brand: 'RHB', official: ['rhbgroup.com', 'rhbnow.com.my', 'rhb.com.my'], tokens: ['rhbnow', 'rhbbank', 'rhbonline'], type: 'BANK_TAC_PHISHING' },
  { brand: 'Bank Islam', official: ['bankislam.com'], tokens: ['bankislam'], type: 'BANK_TAC_PHISHING' },
  { brand: "Touch 'n Go eWallet", official: ['tngdigital.com.my', 'touchngo.com.my'], tokens: ['tngdigital', 'touchngo', 'tngewallet'], type: 'BANK_TAC_PHISHING' },
  { brand: 'LHDN / HASiL', official: ['hasil.gov.my'], tokens: ['lhdn', 'ezhasil', 'myhasil', 'hasilgov', 'mytax'], type: 'LHDN_GOVERNMENT' },
  { brand: 'KWSP / EPF', official: ['kwsp.gov.my'], tokens: ['kwsp', 'i-akaun', 'iakaun'], type: 'LHDN_GOVERNMENT' },
  { brand: 'JPJ', official: ['jpj.gov.my'], tokens: ['jpj', 'mysikap'], type: 'LHDN_GOVERNMENT' },
  { brand: 'PDRM', official: ['rmp.gov.my'], tokens: ['pdrm', 'polisdiraja'], type: 'POLICE_MACAU_CALL' },
  { brand: 'Shopee', official: ['shopee.com.my', 'shopee.com', 'shp.ee'], tokens: ['shopee', 'shoppe'], type: 'PRIZE_LUCKY_DRAW' },
];

export const SHORTENERS = ['bit.ly', 'tinyurl.com', 's.id', 'cutt.ly', 'shorturl.at', 'rb.gy', 'is.gd', 't.ly', 'tiny.cc', 'ow.ly', 'shorturl.asia'];
export const RISKY_TLDS = ['top', 'xyz', 'cc', 'vip', 'icu', 'shop', 'online', 'site', 'live', 'click', 'buzz', 'cfd', 'sbs', 'monster', 'rest', 'lol', 'work', 'support'];

export const FOREIGN_CC = {
  '1': 'USA/Canada', '44': 'UK', '62': 'Indonesia', '63': 'Philippines', '65': 'Singapore', '66': 'Thailand',
  '84': 'Vietnam', '86': 'China', '852': 'Hong Kong', '853': 'Macau', '855': 'Cambodia', '856': 'Laos', '95': 'Myanmar',
  '234': 'Nigeria', '233': 'Ghana', '92': 'Pakistan', '91': 'India', '880': 'Bangladesh', '971': 'UAE',
};

export const BANK_WORDS = ['akaun', 'acc', 'a/c', 'account', 'no. akaun', 'maybank', 'cimb', 'public bank', 'pbb', 'rhb', 'hong leong', 'ambank', 'bank islam', 'bsn', 'affin', 'uob', 'ocbc', 'alliance', 'agrobank', 'bank rakyat', 'gx bank', 'aeon bank', 'boost bank', '账号', '户口', '银行'];
