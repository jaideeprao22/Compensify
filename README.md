# Compensify

**India's first open-source, cross-sector compensation checker with an MIT License**

[![MIT License](https://img.shields.io/badge/License-MIT-gold.svg)](LICENSE)
[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.24946907.svg)](https://doi.org/10.5281/zenodo.24946907)

**Live: [compensify.jaideeprao.com](https://compensify.jaideeprao.com/)**

When a bank, insurer, fund house, airline, builder or telecom company misses a deadline set by its regulator, Indian rules say it owes you money. Most people never claim it because the rules are scattered across RBI, IRDAI, SEBI, DGCA, RERA, MSME and TRAI documents. Compensify puts them in one place: pick what happened, enter your dates, and it works out the amount under the exact rule, links the official source, lists how to escalate, and drafts the complaint letter.

- Free, no sign-up, no server: every calculation runs in your browser and nothing you type leaves your device.
- Every rule cites its official source and the date it was last checked.
- English interface.

**First released: 6 December 2026** · Author: Dr. Jaideep Rao M. (ORCID [0009-0003-7421-8280](https://orcid.org/0009-0003-7421-8280))

## New in version 3.2.0

- **37 checks**. New: full refund when a train runs more than 3 hours late and you do not travel; interest when a bank credits a cheque late.
- **Electricity** now covers Delhi and Kerala as well as Telangana, Andhra Pradesh and Maharashtra.

## New in version 3.1.0

- **35 checks** (was 28). New: bank failure (deposit insurance), crop insurance paid late, sugarcane dues paid late, retrenchment, LPG cylinder accidents, Speed Post and registered post, and death or injury on a flight.

## New in version 3.0.0

- **28 checks** (was 22). New: road accidents (no-fault and hit-and-run), railway accidents, accidents at work, late NEFT transfers, how much gratuity you are owed, and college fee refunds.
- **Find what I am owed**: tick what happened to you and see only the checks that apply.
- **Consumer commission stage**: which commission to file in, the filing fee, and a complaint draft.
- **Many invoices at once** for small businesses: paste a list and get the total interest owed.
- **Open rulebook**: `rules.json` lists every rule with its official source, free to reuse under the MIT License.

## New in version 2.0.0

- **22 checks** (was 16). New: fraud or unauthorised transactions, bank locker loss, gratuity, government pension delay, company dividend, airline baggage, and insurance maturity and cashless-discharge rules.
- **Electricity** now covers Telangana, Andhra Pradesh and Maharashtra. **RERA** interest is filled in for 10 states.
- **Escalation planner**: enter the date you complained and get the date you can escalate, a ready second-stage letter to the ombudsman or regulator, and a calendar reminder.
- **Search** and **saved claims** (stored only on your own device).

## What it checks (version 1.1 — 16 checks)

| Sector | Situation | What is owed | Rule |
|---|---|---|---|
| Banking | Failed ATM, UPI, IMPS, card, AEPS, NACH or wallet transaction | ₹100 per day after T+1 or T+5 | RBI circular, 20 Sep 2019 |
| Banking | Property documents not returned after loan closure | ₹5,000 per day after 30 days | RBI circular, 13 Sep 2023 |
| Banking | Credit card not closed on request | ₹500 per day after 7 working days | RBI Card Master Direction, para 8(a) |
| Banking | Credit report error not corrected | ₹100 per day after 30 days | RBI circular, 26 Oct 2023 |
| Banking | Deceased family member's account or locker claim settled late | Bank Rate + 4%, or ₹5,000 per day for lockers, after 15 days | RBI Directions, 26 Sep 2025 |
| Insurance | Claim paid late (health, life, general) | Interest at Bank Rate + 2% from intimation | IRDAI PPHI Regulations 2024 and Master Circulars |
| Investments | Mutual fund redemption or dividend paid late | 15% a year for the delay | SEBI circular, 25 Nov 2022 |
| Investments | IPO money not unblocked by T+2 | Higher of ₹100 a day or 15% a year | SEBI circular, 9 Aug 2023 |
| Air travel | Cancellation, denied boarding, downgrade | Up to ₹20,000, or a share of the fare | DGCA CAR Section 3, Series M, Part IV |
| Housing | Possession delayed by the builder | Interest at your State's RERA rate | RERA Act 2016, Section 18(1) |
| Taxes | Income tax refund paid without full interest | 0.5% per month or part | Income-tax Act 1961 s.244A; 2025 Act s.437 |
| Taxes | GST refund paid after 60 days | 6% a year (9% after an appeal order) | CGST Act 2017, Section 56 |
| Employment | PF claim not settled in 20 days | 12% a year penal interest | EPF Scheme para 72(7) |
| Electricity (Telangana) | Power cut, meter, new connection or name change not done in time | ₹100–₹400 a case, or per day | TGERC Regulation 5 of 2016 |
| Small business | Buyer paid an MSME invoice late | 3 × Bank Rate, compounded monthly | MSMED Act 2006, Sections 15–16 |
| Telecom | Network outage over 24 hours | Rent rebate or validity extension | TRAI QoS Regulations 2024, amended 2026 |

The RBI Bank Rate used by default is 6.25%, in force since the MPC decision of 4 December 2026. Users can change it for their period.

## Run it

Open `index.html` in any browser. There is no build step. To deploy, import the repository into Vercel or turn on GitHub Pages; it is a static site.

## Test the calculations

```
node tests/rules.test.js
```

Every expected value in the tests is worked out by hand from the rule text.

## Add or update a rule

All rules live in `rules.js`. Each rule has its fields, a `compute` function, the official source with a link, and the escalation steps. Please cite the primary source (the regulator's own circular or the Act) in any pull request, and update `RULEBOOK_VERIFIED`.

## Disclaimer

Compensify gives information, not legal advice. Rules change; always read the linked source before you claim.

## License

MIT License © 2026 Dr. Jaideep Rao M. — see [LICENSE](LICENSE).

## Cite

Rao M., Jaideep. *Compensify: India's first open-source, cross-sector compensation checker* (v3.2.0). Zenodo. https://doi.org/10.5281/zenodo.24946908

All versions: https://doi.org/10.5281/zenodo.24946907
