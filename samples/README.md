# Samples

`samples.json` — 9 Malaysian-style scam messages + 2 legit ones. **All data is fake**: phone numbers, bank accounts, IC numbers and lookalike domains are invented for testing. Never visit the domains.

| id | type | language |
|---|---|---|
| parcel-poslaju | Parcel/courier + .apk | BM |
| macau-police | Police / Macau call impersonation | BM |
| bank-tac | Maybank2u TAC phishing (rn→m homoglyph) | EN |
| lhdn-refund | LHDN tax-refund phishing | BM |
| job-like-video | "Like video" task scam via wa.me | BM |
| crypto-usdt | USDT "guaranteed 30% weekly" | EN |
| love-oilrig | Oil-rig love scam, customs fee | EN |
| prize-zh | Shopee 12.12 lucky draw | 中文 |
| tng-mixed | Touch 'n Go eKYC phishing | BM/EN rojak |
| legit-tng-official | Real-style TNG reload receipt | EN |
| legit-family | Family kenduri reminder | BM |

Run them all: `node src/cli.js --samples`
