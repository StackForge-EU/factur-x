# Input Object Specification

> **Purpose:** Define the structured input object for Factur-X invoice generation.  
> **Audience:** Developers integrating this package.  
> **Reference:** EN 16931-1, Factur-X 1.09 technical specifications.

---

## 1. Overview

The package accepts a single typed input object (`FacturXInvoiceInput`) that describes an invoice. The same structure supports all profiles (MINIMUM through EXTENDED); fields not applicable to the chosen profile are silently ignored. Profile-specific validation ensures required fields are present.

All types are exported from the package entry point:

```typescript
import type {
  FacturXInvoiceInput,
  TradePartyInput,
  InvoiceLineInput /* ... */,
} from "@stackforge-eu/factur-x";
```

---

## 2. Root Input Object

```typescript
interface FacturXInvoiceInput {
  document: InvoiceDocumentInput;
  seller: TradePartyInput;
  buyer: TradePartyInput;
  lines?: InvoiceLineInput[];
  allowancesCharges?: AllowanceChargeInput[];
  payment?: PaymentInput;
  delivery?: DeliveryInput;
  totals: InvoiceTotalsInput;
  vatBreakdown?: VatBreakdownInput[];
  references?: DocumentReferenceInput[];
  billingPeriod?: BillingPeriodInput;
  payee?: TradePartyInput;
  sellerTaxRepresentative?: TradePartyInput;
}
```

---

## 3. Key Types

### InvoiceDocumentInput

| Field               | Type               | BT    | MINIMUM | BASIC WL | EN 16931 |
| ------------------- | ------------------ | ----- | :-----: | :------: | :------: |
| `id`                | `string`           | BT-1  |   ✅    |    ✅    |    ✅    |
| `issueDate`         | `string`           | BT-2  |   ✅    |    ✅    |    ✅    |
| `typeCode`          | `DocumentTypeCode` | BT-3  |   ✅    |    ✅    |    ✅    |
| `dueDate`           | `string?`          | BT-9  |         |    ✅    |    ✅    |
| `buyerReference`    | `string?`          | BT-10 |   ✅    |    ✅    |    ✅    |
| `notes`             | `NoteInput[]?`     | BG-1  |         |    ✅    |    ✅    |
| `businessProcessId` | `string?`          | BT-23 |         |          |    ✅    |
| `name`              | `string?`          | —     |         |          |   EXT    |
| `language`          | `string?`          | —     |         |          |   EXT    |

### TradePartyInput

| Field               | Type                         | BT       | MINIMUM | BASIC WL | EN 16931 |
| ------------------- | ---------------------------- | -------- | :-----: | :------: | :------: |
| `name`              | `string`                     | BT-27/44 |   ✅    |    ✅    |    ✅    |
| `id`                | `string \| string[]?`        | BT-29/46 |         |    ✅    |    ✅    |
| `globalId`          | `IdentifierWithSchemeInput?` | BT-29-1  |         |    ✅    |    ✅    |
| `address`           | `AddressInput?`              | BG-5/8   |         |    ✅    |    ✅    |
| `contact`           | `ContactInput?`              | BG-6/9   |         |          |    ✅    |
| `electronicAddress` | `string?`                    | BT-34/49 |         |    ✅    |    ✅    |
| `taxRegistrations`  | `TaxRegistrationInput[]?`    | BT-31/48 |   ✅    |    ✅    |    ✅    |
| `legalOrganization` | `LegalOrganizationInput?`    | BT-30/47 |   ✅    |    ✅    |    ✅    |

### DeliveryInput

| Field                     | Type                         | BT         | BASIC WL | EN 16931 |
| ------------------------- | ---------------------------- | ---------- | :------: | :------: |
| `date`                    | `string?`                    | BT-72      |    ✅    |    ✅    |
| `partyName`               | `string?`                    | BT-70      |    ✅    |    ✅    |
| `id`                      | `string?`                    | BT-71      |    ✅    |    ✅    |
| `globalId`                | `IdentifierWithSchemeInput?` | BT-71/71-1 |    ✅    |    ✅    |
| `location`                | `AddressInput?`              | BG-15      |    ✅    |    ✅    |
| `despatchAdviceReference` | `string?`                    | BT-16      |    ✅    |    ✅    |

`id` and `globalId` name the deliver-to location: `id` is written as
`ram:ShipToTradeParty/ram:ID` without a scheme, `globalId` as
`ram:ShipToTradeParty/ram:GlobalID` with its `schemeID`, e.g. a GLN with
`0088`. EN 16931 has one deliver-to location identifier, so set one of the
two — with both, the CEN rule CII-SR-449 warns. Nothing of the delivery
block is written for MINIMUM.

Without `date`, BASIC and up write the issue date as the delivery date
(BT-72), unless `billingPeriod` (BG-14) or the `billingPeriod` of every line
(BG-26) has a start or end date; prepayment invoices (386) get none. A billing
period alone leaves the delivery block empty, which PEPPOL-EN16931-R008 and, for German-to-German invoices,
BR-FX-DE-04 report as warnings. `location` fills it.

### InvoiceLineInput

| Field                   | Type                         | BT     | BASIC | EN 16931 |
| ----------------------- | ---------------------------- | ------ | :---: | :------: |
| `id`                    | `string`                     | BT-126 |  ✅   |    ✅    |
| `name`                  | `string`                     | BT-153 |  ✅   |    ✅    |
| `quantity`              | `number`                     | BT-129 |  ✅   |    ✅    |
| `unitCode`              | `string?`                    | BT-130 |  ✅   |    ✅    |
| `unitPrice`             | `number`                     | BT-146 |  ✅   |    ✅    |
| `grossUnitPrice`        | `number?`                    | BT-148 |       |    ✅    |
| `priceDiscount`         | `number?`                    | BT-147 |       |    ✅    |
| `basisQuantity`         | `number?`                    | BT-149 |       |    ✅    |
| `basisQuantityUnitCode` | `string?`                    | BT-150 |       |    ✅    |
| `lineTotal`             | `number?`                    | BT-131 |  ✅   |    ✅    |
| `vatCategoryCode`       | `string?`                    | BT-151 |       |    ✅    |
| `vatRatePercent`        | `number?`                    | BT-152 |       |    ✅    |
| `description`           | `string?`                    | BT-154 |       |    ✅    |
| `standardIdentifier`    | `IdentifierWithSchemeInput?` | BT-157 |       |    ✅    |
| `sellerAssignedId`      | `string?`                    | BT-155 |       |    ✅    |
| `buyerAssignedId`       | `string?`                    | BT-156 |       |    ✅    |
| `buyerOrderLineId`      | `string?`                    | BT-132 |       |    ✅    |
| `buyerOrderId`          | `string?`                    | –      |       |          |
| `buyerOrderIssueDate`   | `string?`                    | –      |       |          |
| `billingPeriod`         | `BillingPeriodInput?`        | BG-26  |  ✅   |    ✅    |

`buyerOrderLineId` is the line of the buyer's order (`ram:LineID`).
`buyerOrderId` is the order number for this line (`ram:IssuerAssignedID`,
written before `ram:LineID` in the line's `ram:BuyerOrderReferencedDocument`)
and is written for EXTENDED only. EN 16931 has no line-level order number, so
below EXTENDED, XRechnung included, the field is dropped; use the header order
reference there (BT-13, a `references` entry with `type: "order"`).
`buyerOrderIssueDate` is the date of that order (`YYYY-MM-DD`, written as
`ram:FormattedIssueDateTime` after `ram:LineID`). It is EXTENDED-only as well:
EN 16931 has no order date, so the field is dropped below EXTENDED.
`billingPeriod` is the period the line covers (BT-134 `startDate`, BT-135
`endDate`), written as `ram:BillingSpecifiedPeriod` in the line's
`ram:SpecifiedLineTradeSettlement`, after `ram:ApplicableTradeTax`. It is
written in every profile that has lines (BASIC, EN 16931, EXTENDED and
XRechnung). Set at least one date (BR-CO-20); a period with neither is left
out. With a period on every line, the issue date is not written as the
delivery date, as with an invoice period. An intra-community supply (VAT
category `K`) still needs `delivery.date` or the invoice `billingPeriod`
(BR-IC-11).

### InvoiceTotalsInput

| Field                   | Type      | BT     | MINIMUM | BASIC WL |
| ----------------------- | --------- | ------ | :-----: | :------: |
| `lineTotal`             | `number`  | BT-106 |         |    ✅    |
| `taxBasisTotal`         | `number`  | BT-109 |   ✅    |    ✅    |
| `taxTotal`              | `number`  | BT-110 |         |    ✅    |
| `grandTotal`            | `number`  | BT-112 |   ✅    |    ✅    |
| `duePayableAmount`      | `number`  | BT-115 |   ✅    |    ✅    |
| `currency`              | `string`  | BT-5   |   ✅    |    ✅    |
| `allowanceTotal`        | `number?` | BT-107 |         |    ✅    |
| `chargeTotal`           | `number?` | BT-108 |         |    ✅    |
| `prepaidAmount`         | `number?` | BT-113 |         |    ✅    |
| `roundingAmount`        | `number?` | BT-114 |         |   ✅¹    |
| `taxCurrency`           | `string?` | BT-6   |         |    ✅    |
| `taxTotalInTaxCurrency` | `number?` | BT-111 |         |    ✅    |

¹ Emitted for EN 16931 and EXTENDED only — the BASIC / BASIC WL XSDs do not
define `ram:RoundingAmount`, so the field is dropped for lower profiles.

### VatBreakdownInput

| Field                 | Type      | BT     | BASIC WL+ |
| --------------------- | --------- | ------ | :-------: |
| `categoryCode`        | `string`  | BT-118 |    ✅     |
| `ratePercent`         | `number`  | BT-119 |    ✅     |
| `taxableAmount`       | `number`  | BT-116 |    ✅     |
| `taxAmount`           | `number`  | BT-117 |    ✅     |
| `exemptionReason`     | `string?` | BT-120 |           |
| `exemptionReasonCode` | `string?` | BT-121 |           |

---

## 4. Document References

```typescript
interface DocumentReferenceInput {
  id: string;
  type?:
    | "order"
    | "contract"
    | "despatch"
    | "preceding"
    | "seller-order"
    | "project"
    | "supporting";
  issueDate?: string;
  name?: string;
  // Only with type: "supporting"; a type error on any other reference.
  uri?: string;
  attachment?: AttachedDocumentInput;
}

interface AttachedDocumentInput {
  content: Uint8Array; // raw bytes (a Node Buffer works), base64-encoded into the XML
  mimeCode: string;
  filename: string;
}
```

Reference type mapping:

- `"order"` → `BuyerOrderReferencedDocument` (BT-13)
- `"contract"` → `ContractReferencedDocument` (BT-12)
- `"despatch"` → `DespatchAdviceReferencedDocument` (BT-16)
- `"preceding"` → `InvoiceReferencedDocument` (BT-25)
- `"seller-order"` → `SellerOrderReferencedDocument` (BT-14, EN16931+)
- `"project"` → `SpecifiedProcuringProject` (BT-11, EN16931+)
- `"supporting"` → `AdditionalReferencedDocument` with `TypeCode` 916, an
  additional supporting document (BG-24, EN16931+)

`issueDate` (`YYYY-MM-DD`) is written as `ram:FormattedIssueDateTime`. For a
`"preceding"` invoice it is BT-26 and is written from BASIC WL. For `"order"`,
`"contract"`, `"seller-order"` and `"despatch"` it is written at EXTENDED
only: EN 16931 has no date for those references and its rule CII-DT-027
rejects one. Below EXTENDED, XRechnung included, only the date is left out. A
`"project"` reference has no date.

A `"supporting"` reference is an additional supporting document (BG-24): `id`
is the supporting document reference (BT-122, required by BR-52), `name` the
description (BT-123), `uri` the external document location (BT-124) and
`attachment` the attached document (BT-125), embedded as base64 with its MIME
code (BT-125-1) and filename (BT-125-2). They are written from EN16931 and
dropped below, because the BASIC WL and BASIC schemas have no
`AdditionalReferencedDocument`. `issueDate` is written at EXTENDED only.
EN 16931 and XRechnung allow the MIME codes `application/pdf`, `image/png`,
`image/jpeg`, `text/csv`,
`application/vnd.openxmlformats-officedocument.spreadsheetml.sheet` and
`application/vnd.oasis.opendocument.spreadsheet` (BR-CL-24); EXTENDED also
allows `application/json`, `application/xml` and `text/xml`. With more than
one named or attached supporting document, current validators warn with
CII-SR-475 / CII-SR-476: those CEN rules count across all documents instead of
per document (eInvoicing-EN16931 issue #508). The warnings do not reject the
invoice.

```typescript
references: [
  { id: "DOC-1", type: "supporting", name: "Delivery photos", uri: "https://example.com/doc-1" },
  {
    id: "TS-2025-03",
    type: "supporting",
    name: "Timesheet March",
    attachment: { content: csvBytes, mimeCode: "text/csv", filename: "timesheet.csv" },
  },
],
```

---

## 5. Complete Example (EN 16931 ZUGFeRD)

```typescript
import {
  embedFacturX,
  DocumentTypeCode,
  UnitCode,
  Profile,
  Flavor,
  type FacturXInvoiceInput,
} from "@stackforge-eu/factur-x";

const input: FacturXInvoiceInput = {
  document: {
    id: "INV-2025-001",
    issueDate: "2025-03-01",
    typeCode: DocumentTypeCode.COMMERCIAL_INVOICE,
    buyerReference: "PO-2025-4711",
    notes: [{ content: "Payment within 30 days", subjectCode: "AAK" }],
  },
  seller: {
    name: "StackForge UG (haftungsbeschränkt)",
    address: {
      line1: "Bergstraße 4",
      city: "Weihmichl",
      postalCode: "84107",
      country: "DE",
    },
    taxRegistrations: [{ id: "DE123456789", schemeId: "VA" }],
    contact: { name: "Tobias Sittenauer", phone: "+49 8702 123456", email: "info@stack-forge.eu" },
    electronicAddress: "info@stack-forge.eu",
  },
  buyer: {
    name: "Kite-Engineer by Stefan Merthan",
    address: {
      line1: "Hauptstraße 6",
      city: "Weihmichl",
      postalCode: "84107",
      country: "DE",
    },
    taxRegistrations: [{ id: "DE987654321", schemeId: "VA" }],
  },
  lines: [
    {
      id: "1",
      name: "Consulting Service",
      quantity: 10,
      unitCode: UnitCode.HOUR,
      unitPrice: 150,
      vatCategoryCode: VatCategoryCode.STANDARD_RATE,
      vatRatePercent: 19,
    },
    {
      id: "2",
      name: "Travel Expenses",
      quantity: 1,
      unitCode: UnitCode.UNIT,
      unitPrice: 250,
      vatCategoryCode: VatCategoryCode.STANDARD_RATE,
      vatRatePercent: 19,
    },
  ],
  totals: {
    lineTotal: 1750,
    taxBasisTotal: 1750,
    taxTotal: 332.5,
    grandTotal: 2082.5,
    duePayableAmount: 2082.5,
    currency: "EUR",
  },
  vatBreakdown: [
    {
      categoryCode: VatCategoryCode.STANDARD_RATE,
      ratePercent: 19,
      taxableAmount: 1750,
      taxAmount: 332.5,
    },
  ],
  payment: {
    meansCode: "58",
    iban: "DE89370400440532013000",
    bic: "COBADEFFXXX",
    dueDate: "2025-03-31",
    paymentReference: "INV-2025-001",
  },
  references: [{ id: "PO-2025-4711", type: "order" }],
};

const result = await embedFacturX({
  pdf: existingPdfBytes,
  input,
  profile: Profile.EN16931,
  flavor: Flavor.ZUGFERD,
});
```

---

_See `src/types/input.ts` for the complete TypeScript definitions with JSDoc._
