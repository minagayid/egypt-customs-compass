# بوصلة الجمارك | Egypt Customs Compass

Prototype for Egypt's ITIDA Impact Hackathon, DEC-03 (public fiscal and decision intelligence). Not a government portal and not legal or payment advice. No real declarations, identities, card details, clearance decisions, or payments. The prototype complements, rather than replaces, Egypt Customs Authority (ECA) and Nafeza.

## تجربة العرض | Demo
1. Run `npm start` and open the localhost URL printed by the app. Node 22+ recommended; no paid APIs or external packages.
2. **المستورد:** enter a fictional shipment with separate item value, freight and insurance. Choose a demo tariff profile. Product links are notes, not scraped; images are previews, not uploaded or classified. Unsupported cases go to review without a numeric quote.
3. **الفاحص:** review the fictional queue and record a simulated decision/reason. No authority to release goods. Only eligible reviewed estimates can get a mock payment receipt; no gateway, card data or financial transactions.
4. **صانع القرار:** compare the baseline and an illustrative scenario using synthetic cases. Edit and export the narrative with assumptions and sources. No national coverage or actual revenue is implied.
5. Run `npm test`. See [data acquisition and release gates](docs/data-plan.md) and [tariff schema](data/schema.sql).

## Real-world boundary
The UI roles are demo perspectives, not authentication. In a later authorized pilot: identity and organization boundaries enforced server-side; importer sees own dossiers, officers their authorized queue, and ministry users approved aggregates. Separate data retention, change approval, versioned rate rules, audit, data minimization, independent case checks and signed payment-provider agreement are mandatory gates. Do not place documents or confidential submissions in GitHub. Nothing in this starter is a production/government deployment.

Use the deterministic rules layer for rates and amounts. An optional model can later summarize verified inputs or suggest classification candidates to a reviewer, never select a legal code or rate, invent a source, make a correction automatically, or approve a payment. Start without a model; prototype flow requires no API key.
