// Offline mock outputs for DECISION and AGENT nodes. Used only when SERV_API_KEY is
// absent (or a live call fails). Every string is prefixed with [MOCK] so nobody
// mistakes it for SERV output. Decisions are derived from the SCRIPT features so the
// offline demo still behaves sensibly.
import { SCAM_LABELS, TIER_LABELS, labelFor } from './lexicon.js';

export const MOCK = '[MOCK]';

export function mockScamType(features) {
  const top = features.prior[0];
  const second = features.prior[1];
  if (!top || (features.score.score < 20 && top.weight < 15)) {
    return { scam_type: 'LEGIT_NOT_SCAM', confidence: features.score.score === 0 ? 0.9 : 0.6, runner_up: top?.type ?? 'LEGIT_NOT_SCAM' };
  }
  const margin = top.weight - (second?.weight ?? 0);
  return { scam_type: top.type, confidence: +Math.min(0.97, 0.55 + margin / 80).toFixed(2), runner_up: second?.type ?? 'LEGIT_NOT_SCAM' };
}

export function mockRiskTier(features, scamType) {
  let tier = features.score.tierHint;
  if (scamType.scam_type !== 'LEGIT_NOT_SCAM' && (features.prior[0]?.weight ?? 0) >= 30 && tier === 'HATI_HATI') tier = 'BAHAYA';
  return { risk_tier: tier, confidence: 0.8 };
}

const WHY_BM = {
  PARCEL_COURIER: 'Pos Malaysia tak akan minta bayar caj kecil melalui pautan pelik atau suruh pasang fail .apk.',
  POLICE_MACAU_CALL: 'Polis sebenar tak akan suruh pindah duit ke "akaun selamat" atau suruh rahsiakan daripada keluarga.',
  BANK_TAC_PHISHING: 'Bank tak akan sekali-kali minta TAC, OTP atau PIN anda. Siapa minta kod itu = penipu.',
  LHDN_GOVERNMENT: 'LHDN tak hantar pautan untuk minta nombor kad atau kod pengesahan. Semak sendiri di laman rasmi.',
  JOB_TASK_SCAM: 'Kerja "like video" gaji ratusan sehari tu umpan. Lama-lama mereka suruh anda "top-up" duit sendiri.',
  INVESTMENT_CRYPTO: 'Tiada pelaburan sah yang jamin untung tetap setiap minggu. Duit masuk, tak boleh keluar.',
  LOVE_SCAM: 'Kekasih online yang belum pernah jumpa tapi minta bayar "caj kastam" — itu scam cinta klasik.',
  PRIZE_LUCKY_DRAW: 'Kalau betul menang, anda tak perlu bayar "yuran proses" dahulu.',
  LEGIT_NOT_SCAM: 'Mesej ini tak minta duit, kod rahsia atau klik pautan pelik.',
};
const WHY_EN = {
  PARCEL_COURIER: 'Pos Malaysia will not ask you to pay a small fee through a strange link or install an .apk file.',
  POLICE_MACAU_CALL: 'Real police never ask you to move money into a "safe account" or keep it secret from family.',
  BANK_TAC_PHISHING: 'Your bank will never ask for your TAC, OTP or PIN. Whoever asks for it is a scammer.',
  LHDN_GOVERNMENT: 'LHDN does not send links asking for card numbers or verification codes. Check the official site yourself.',
  JOB_TASK_SCAM: '"Like videos for RM800 a day" is bait. Soon they ask you to top up your own money.',
  INVESTMENT_CRYPTO: 'No real investment guarantees a fixed profit every week. Money goes in and never comes out.',
  LOVE_SCAM: 'An online sweetheart you have never met asking for a "customs fee" is a classic love scam.',
  PRIZE_LUCKY_DRAW: 'If you really won, you would not need to pay a "processing fee" first.',
  LEGIT_NOT_SCAM: 'This message does not ask for money, secret codes or clicks on strange links.',
};

export function mockExplain(features, scamType, tier) {
  const t = scamType.scam_type;
  const lbl = labelFor(t, tier.risk_tier);
  const tl = TIER_LABELS[tier.risk_tier];
  const legit = t === 'LEGIT_NOT_SCAM' && tier.risk_tier === 'SELAMAT';
  const unclear = t === 'LEGIT_NOT_SCAM' && !legit; // red flags, but no scam type fits
  return {
    headline_bm: `${MOCK} ${tl.bm}! ${legit ? 'Nampak macam mesej biasa.' : `Jenis: ${lbl.bm}.`}`,
    headline_en: `${MOCK} ${tl.en}! ${legit ? 'Looks like a normal message.' : `Type: ${lbl.en}.`}`,
    explanation_bm: `${MOCK} ${unclear ? 'Mesej ini ada tanda bahaya. Jangan klik, bayar atau balas sebelum semak sendiri.' : WHY_BM[t]}`,
    explanation_en: `${MOCK} ${unclear ? 'This message has red flags. Do not click, pay or reply until you check it yourself.' : WHY_EN[t]}`,
    what_to_do_bm: legit ? ['Tiada tindakan perlu. Tetap berhati-hati.'] : ['Jangan klik pautan atau balas.', 'Jangan beri TAC/OTP/PIN.', 'Sudah bayar? Telefon 997 SEKARANG.'],
    what_to_do_en: legit ? ['No action needed. Stay alert.'] : ["Don't click the link or reply.", 'Never give your TAC/OTP/PIN.', 'Already paid? Call 997 NOW.'],
  };
}

export function mockRoute(signals) {
  if (signals.moneyTransferred) return { route: 'CALL_997_NOW', confidence: 0.95 };
  if (signals.sharedCredentials || signals.installedApp) return { route: 'CALL_BANK_NOW', confidence: 0.85 };
  if (signals.engaged || signals.isScam) return { route: 'REPORT_AND_BLOCK', confidence: 0.8 };
  return { route: 'BLOCK_AND_IGNORE', confidence: 0.7 };
}

export function mockReportSummary(pack) {
  const lbl = pack.scamLabel || SCAM_LABELS[pack.scamType];
  const money = pack.situation.moneyTransferred && pack.situation.amountRM ? `RM${pack.situation.amountRM}` : null;
  return {
    summary_bm: `${MOCK} Saya menerima mesej yang disyaki ${lbl.bm}. ${pack.identifiers.length ? `Butiran yang digunakan oleh penipu: ${pack.identifiers.map((i) => i.value).join(', ')}.` : ''} ${money ? `Saya telah memindahkan ${money}.` : 'Tiada wang dipindahkan.'}`.trim(),
    summary_en: `${MOCK} I received a message suspected to be a ${lbl.en.toLowerCase()}. ${pack.identifiers.length ? `Details used by the scammer: ${pack.identifiers.map((i) => i.value).join(', ')}.` : ''} ${money ? `I transferred ${money}.` : 'No money was transferred.'}`.trim(),
    key_facts: pack.identifiers.slice(0, 6).map((i) => `${i.kind}: ${i.value}`),
  };
}

export function mockBanterGate(scamType) {
  const no = ['POLICE_MACAU_CALL', 'LOVE_SCAM', 'LEGIT_NOT_SCAM'];
  return no.includes(scamType)
    ? { banter: 'DO_NOT_REPLY', confidence: 0.85 }
    : { banter: 'OK_TO_REPLY', confidence: 0.75 };
}

const BALAS = {
  PARCEL_COURIER: 'Assalamualaikum anak. Pakcik tak order apa-apa, tapi kalau ada parcel durian Musang King, hantar terus ke rumah. Alamat pakcik? Belakang masjid, rumah yang ada ayam serama tiga ekor. Tak jumpa, tanya mana-mana kucing kat situ. 🐓',
  BANK_TAC_PHISHING: 'Kod TAC? Pakcik dah tulis kat kertas, tapi cucu buat kapal terbang kertas, terbang masuk longkang. Nanti pakcik pancing balik, tunggu ya. Jangan letak telefon. 🎣',
  LHDN_GOVERNMENT: 'Alhamdulillah, bayaran balik cukai! Tapi pakcik kena tanya isteri dulu, dia Menteri Kewangan rumah ni. Dia tengah tengok drama pukul 7. Lepas habis episod 238 pakcik balas. 📺',
  JOB_TASK_SCAM: 'Kerja like video? Pakcik pakar! Semalam pakcik like 300 video resepi rendang. Gaji pakcik boleh bayar pakai rendang tak? Ke kena kuih bahulu? 🍪',
  INVESTMENT_CRYPTO: 'Untung 30% seminggu? Wah. Pakcik ada modal: 2 ekor kambing dan 1 basikal tua. Boleh deposit kambing? Dia pandai, makan rumput sendiri. 🐐',
  PRIZE_LUCKY_DRAW: 'Menang?! Tahniah untuk pakcik! Hadiah tu hantar terus, yuran proses pakcik bayar bila hadiah sampai — pakai duit syiling 10 sen, ada sebalang penuh. 🫙',
};
export function mockKongsi(facts, allowBalas) {
  const lbl = facts.label || SCAM_LABELS[facts.scamType];
  const flags = facts.flagsGeneric.slice(0, 3);
  return {
    card_bm: `${MOCK} ⚠️ AWAS ${lbl.bm.toUpperCase()}! Ada mesej tular ${flags.length ? `(${flags.map((f) => f.bm).join('; ')})` : ''}. Jangan klik pautan, jangan beri TAC/OTP, jangan pindah duit. Tak pasti? Tanya anak-anak dulu.`,
    card_en: `${MOCK} ⚠️ BEWARE: ${lbl.en.toUpperCase()}! A message is going around ${flags.length ? `(${flags.map((f) => f.en).join('; ')})` : ''}. Don't click links, never share TAC/OTP, never transfer money. Unsure? Ask the family first.`,
    card_zh: `${MOCK} ⚠️ 小心${lbl.zh}！有可疑讯息在流传${flags.length ? `（${flags.map((f) => f.zh).join('；')}）` : ''}。不要点击链接，不要提供验证码，不要转账。不确定就先问家人。`,
    balas_pakcik: allowBalas ? `${MOCK} ${BALAS[facts.scamType] || BALAS.PRIZE_LUCKY_DRAW}` : '',
  };
}
