# Egyptian tariff data and provenance

## Included reference

[data/historical-rates-2022.json](../data/historical-rates-2022.json) contains 19 samples from 13 HS chapters read against the Egyptian Customs Authority's published 2022 schedule. Each row includes a direct page reference, a bilingual short label and the customs duty printed in the schedule. Labels are concise descriptions. The official classification includes the surrounding headings, section and chapter notes and interpretative rules.

- The schedule was issued by Presidential Decree 218/2022 and promulgated in Official Gazette 22 bis (A), 7 June 2022. Egyptian Customs Circular 44/2022 reproduces it, including the annex. The PDF has 485 pages. [Egyptian Customs Authority PDF](https://www.customs.gov.eg/Upload/ECAAdminace/d772d67c-ffad-4b8c-b89e-fcdd188d2064.pdf) · [Official Gazette catalog](https://mediadr.sis.gov.eg/xmlui/handle/123456789/4101)
- The rates describe the instrument at issue, with no assertion of validity on a later filing date. A printed exemption has duty type `exempt` and rate zero. Item VAT values remain null. For example, the source distinguishes unroasted non-decaffeinated coffee (0901.11, exempt) from roasted non-decaffeinated coffee (0901.21, 10%) and from unroasted coffee husks and skins (0901.9010, 5%). [Schedule, Gazette page 59](https://www.customs.gov.eg/Upload/ECAAdminace/d772d67c-ffad-4b8c-b89e-fcdd188d2064.pdf#page=60)
- Codes are strings with punctuation removed and leading zeroes preserved. An HS six-digit subheading can have more specific national lines. The public Nafeza lookup accepts four through ten digits or text. The public lookup page does not document a bulk export/API or redistribution terms. [Nafeza tariff lookup](https://www.nafeza.gov.eg/en/tariff)
- WTO's IDB supplies notified national tariff-line data as an analytical cross-check. The Egypt profile displays 2019 applied-tariff metrics and 2025 trade metrics. Apply the dataset's independent vintage fields. [WTO Egypt profile](https://ttd.wto.org/en/profiles/egypt) · [WTO IDB metadata](https://data.wto.org/dataset/wto_idb)

## Reproduce the historical worksheet

From the repository root, run the following commands with curl, Python 3 and Poppler installed. The extractor checks the source SHA-256, page count and 19 sample code/page pairs. Only the optional staging table receives the resulting candidates.

```sh
mkdir -p /tmp/compass-tariff
curl --fail --location --retry 2 --output /tmp/compass-tariff/source.pdf \
  https://www.customs.gov.eg/Upload/ECAAdminace/d772d67c-ffad-4b8c-b89e-fcdd188d2064.pdf
python tools/stage_historical_tariff.py /tmp/compass-tariff/source.pdf /tmp/compass-tariff/review.csv
python scripts/build-preview-db.py /tmp/compass-tariff/preview.db --historical-candidates /tmp/compass-tariff/review.csv
```

On 10 December 2026, Poppler 25.03.0 produced 6,249 candidates across 97 chapter prefixes (including 98), 6,238 distinct candidate codes and 384 pages with matches. The left-column parser found no simple rate token for 615 candidates. The worksheet SHA-256 was `01b7a607faac06dd10cdeee040875a2eb85571030d8e110a53a9c0a48167e401`. All 6,249 records entered the unreviewed table. The standard reserves chapter 77. The parser retains ambiguous codes and handles ordinary left-column percentage and exemption tokens as candidates. Multiline fields, quantity-based duties, headings, cross-references, duplicate codes and unreadable fields need human review. Candidate counts measure extraction coverage rather than the count of tariff lines in force. [WCO HS 2022 nomenclature](https://www.wcoomd.org/en/topics/nomenclature/instrument-and-tools/hs-nomenclature-2022-edition/hs-nomenclature-2022-edition.aspx)

## Path to a current tariff catalog

1. Acquire the official national tariff-line export and versioned changes through an approved channel. Preserve the original data, source identifiers, retrieval date, SHA-256 and publication/reuse terms. Use the public PDF to verify historical rows. PDF extraction requires work on Arabic reading order, multiline rows, specific duties and exceptions. The Ministry of Finance's implementation decision and subsequent customs circulars belong in the changeset. [Finance decision 409/2022](https://mof.gov.eg/ar/legislation/legislation-63b14ff4b7ab010007435b3c) · [Tariff circulars](https://customs.gov.eg/Legislations/Manshorat?categoryId=4)
2. Store effective dates, customs regime, import/export applicability, origin and agreement proof, duty type, percent or quantity unit, exemptions and evidence at rule level. Keep both the actual rule expression and the source citation. Treat a conflicting or unknown rule as a review case. Check coverage chapter by chapter, and compare a stratified review set of full national codes against the authority.
3. Join independently approved VAT, Table Tax, other charges and applicable customs exchange rates. Article 10(7) of Law 67/2016 anchors ordinary import VAT to the customs value plus customs duty and other applicable taxes and duties. The amendments shown in ETA's index include Laws 157/2025 and 149/2026. Certain classifications and regimes change the tax or base. [ETA VAT legal index](https://www.eta.gov.eg/ar/content/qwanyn-aldrybt-ly-alqymt-almdaft) · [VAT Act, Article 10](https://eta.gov.eg/sites/default/files/2024-02/Law-english-no.67-2016.pdf.pdf#page=11) · [Nafeza published customs FX](https://www.nafeza.gov.eg/en)
4. Keep formal payment integration under agreements for the real service. Nafeza has published electronic invoice payment integration terms for relevant commercial roles. The public preview can close a fictional case with a simulated receipt. [Nafeza payment integration terms](https://www.nafeza.gov.eg/en/pages/27)
5. For inspection, integrate authorized agency rules per item, shipment and purpose of import. GOEIC lists inspection and conformity responsibilities, and its pre-shipment certificate guide describes conditions for eligible items. [GOEIC remit](https://www.goeic.gov.eg/en/about-us/agency-activity) · [GOEIC certificate service](https://www.goeic.gov.eg/upload/online/2024/07/documents/files/en/1620.pdf)
6. For ministry aggregates, CAPMAS merchandise trade data can support imports and exports by period, port, partner and commodity. Domestic availability additionally needs domestic production, inventory and distribution sources. Trade flows alone do not measure stock on the domestic market. [Egypt merchandise-trade metadata](https://dsbb.imf.org/sdds/dqaf-base/country/EGY/category/MET00)
