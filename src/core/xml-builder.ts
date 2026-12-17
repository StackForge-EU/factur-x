import { UnitCode, DocumentTypeCode } from "../types/input";
import type {
  BillingPeriodInput,
  DocumentReferenceInput,
  FacturXInvoiceInput,
  IdentifierWithSchemeInput,
  TradePartyInput,
  AddressInput,
  ContactInput,
  InvoiceLineInput,
  AllowanceChargeInput,
  VatBreakdownInput,
  InvoiceTotalsInput,
} from "../types/input";

import { Profile, Flavor, PROFILE_URNS, XRECHNUNG_PROFILE_URN } from "../flavors/constants";

import { resolveTypeCode } from "../flavors/registry";
import { deriveLineNet, roundHalfUp, roundPrice } from "./rounding";

// ---------------------------------------------------------------------------
// Profile level comparison
// ---------------------------------------------------------------------------

const PROFILE_LEVEL: Record<Profile, number> = {
  MINIMUM: 0,
  BASIC_WL: 1,
  BASIC: 2,
  EN16931: 3,
  EXTENDED: 4,
};

function atLeast(current: Profile, minimum: Profile): boolean {
  return PROFILE_LEVEL[current] >= PROFILE_LEVEL[minimum];
}

// ---------------------------------------------------------------------------
// Primitives
// ---------------------------------------------------------------------------

/**
 * Escapes the five XML-reserved characters (`&`, `<`, `>`, `"`, `'`) and
 * strips control characters that are illegal in XML 1.0 (U+0000–U+0008,
 * U+000B–U+000C, U+000E–U+001F) so that arbitrary text can be safely
 * embedded in an XML document.
 */
export function escapeXml(value: string): string {
  return (
    value
      // eslint-disable-next-line no-control-regex
      .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;")
  );
}

function formatDate(isoDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
    throw new Error(`Invalid date format "${isoDate}": expected YYYY-MM-DD (e.g. "2025-03-15").`);
  }
  return isoDate.replace(/-/g, "");
}

function fmtAmt(n: number): string {
  if (!Number.isFinite(n)) {
    throw new Error(`Invalid amount value: ${n}. Expected a finite number.`);
  }
  return roundHalfUp(n).toFixed(2);
}

/**
 * Formats a price-level amount (BT-146..BT-149 family): always at least two
 * decimals, keeping up to four when the value carries more precision —
 * EN 16931 does not cap unit-price amounts at two decimals, and sub-cent
 * prices and discounts (e.g. 10 % off a 0.25 price) are common in practice.
 * Precision beyond four decimals is rounded half away from zero with
 * {@link roundPrice}: `0.12345` becomes `0.1235` and `0.12355` becomes `0.1236`.
 */
function fmtPrice(n: number): string {
  if (!Number.isFinite(n)) {
    throw new Error(`Invalid amount value: ${n}. Expected a finite number.`);
  }
  return roundPrice(n)
    .toFixed(4)
    .replace(/(\.\d{2}\d*?)0+$/, "$1");
}

function tag(name: string, content: string, attrs?: Record<string, string>): string {
  const a = attrs
    ? Object.entries(attrs)
        .map(([k, v]) => ` ${k}="${escapeXml(v)}"`)
        .join("")
    : "";
  return `<${name}${a}>${content}</${name}>`;
}

function dateEl(wrapper: string, isoDate: string): string {
  // `ram:FormattedIssueDateTime` is typed as `qdt:FormattedDateTimeType` in the
  // CII XSD, so its child must be `qdt:DateTimeString` — every other date wrapper
  // (IssueDateTime, OccurrenceDateTime, DueDateDateTime, …) uses the unqualified
  // `udt:DateTimeString`.
  const child =
    wrapper === "ram:FormattedIssueDateTime" ? "qdt:DateTimeString" : "udt:DateTimeString";
  return tag(wrapper, tag(child, formatDate(isoDate), { format: "102" }));
}

/** Base64-encodes bytes without relying on Node's `Buffer`. */
function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000)
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

/**
 * Children of an additional supporting document (BG-24). CEN rules
 * CII-DT-015, -021 and -022 allow URIID, Name and AttachmentBinaryObject only
 * on an AdditionalReferencedDocument with TypeCode 916. ReferencedDocumentType
 * sequence: IssuerAssignedID, URIID, LineID, TypeCode, Name,
 * AttachmentBinaryObject, ReferenceTypeCode, FormattedIssueDateTime.
 */
function supportingDoc(ref: DocumentReferenceInput, profile: Profile): string {
  let x = tag("ram:IssuerAssignedID", escapeXml(ref.id));
  if (ref.uri) x += tag("ram:URIID", escapeXml(ref.uri));
  x += tag("ram:TypeCode", "916");
  if (ref.name) x += tag("ram:Name", escapeXml(ref.name));
  if (ref.attachment) {
    const { content, mimeCode, filename } = ref.attachment;
    // Both attributes are required (CII-DT-105, CII-DT-106); validateInput
    // reports a missing one, and a missing one is left out rather than empty.
    const attrs: Record<string, string> = {};
    if (mimeCode) attrs.mimeCode = mimeCode;
    if (filename) attrs.filename = filename;
    // Base64 has no XML-reserved characters, so it needs no escaping.
    x += tag("ram:AttachmentBinaryObject", toBase64(content), attrs);
  }
  // Like the order date: EN 16931 has no supporting document date, and the
  // EN16931 schematron marks it as not used, so it is written at EXTENDED only.
  if (ref.issueDate && atLeast(profile, Profile.EXTENDED))
    x += dateEl("ram:FormattedIssueDateTime", ref.issueDate);
  return x;
}

/** Whether an invoicing period (BG-14) or invoice line period (BG-26) has a date. */
export function hasPeriodDate(
  period: BillingPeriodInput | undefined,
): period is BillingPeriodInput {
  return Boolean(period?.startDate || period?.endDate);
}

/**
 * Whether the invoice states its date of supply without a delivery date
 * (BT-72): with an invoicing period (BG-14), or with an invoice line period
 * (BG-26) on every line. These are the options the Factur-X 1.08 rule
 * BR-FX-EN-04 named next to BT-72.
 */
export function statesSupplyPeriod(input: FacturXInvoiceInput): boolean {
  const lines = input.lines ?? [];
  return (
    hasPeriodDate(input.billingPeriod) ||
    (lines.length > 0 && lines.every((line) => hasPeriodDate(line.billingPeriod)))
  );
}

/**
 * `ram:BillingSpecifiedPeriod` for an invoicing period (BG-14) or an invoice
 * line period (BG-26). A period with neither date is left out, since BR-CO-19
 * and BR-CO-20 require at least one.
 */
function periodEl(period: BillingPeriodInput | undefined): string {
  if (!hasPeriodDate(period)) return "";
  let bp = "";
  if (period.startDate) bp += dateEl("ram:StartDateTime", period.startDate);
  if (period.endDate) bp += dateEl("ram:EndDateTime", period.endDate);
  return tag("ram:BillingSpecifiedPeriod", bp);
}

// ---------------------------------------------------------------------------
// Trade party sub-elements
// ---------------------------------------------------------------------------

function buildAddress(addr: AddressInput): string {
  let x = "";
  if (addr.postalCode) x += tag("ram:PostcodeCode", escapeXml(addr.postalCode));
  x += tag("ram:LineOne", escapeXml(addr.line1));
  if (addr.line2) x += tag("ram:LineTwo", escapeXml(addr.line2));
  if (addr.line3) x += tag("ram:LineThree", escapeXml(addr.line3));
  x += tag("ram:CityName", escapeXml(addr.city));
  x += tag("ram:CountryID", escapeXml(addr.country));
  if (addr.subdivision) x += tag("ram:CountrySubDivisionName", escapeXml(addr.subdivision));
  return tag("ram:PostalTradeAddress", x);
}

function buildContact(c: ContactInput): string {
  let x = "";
  if (c.name) x += tag("ram:PersonName", escapeXml(c.name));
  if (c.department) x += tag("ram:DepartmentName", escapeXml(c.department));
  if (c.phone)
    x += tag("ram:TelephoneUniversalCommunication", tag("ram:CompleteNumber", escapeXml(c.phone)));
  if (c.email) x += tag("ram:EmailURIUniversalCommunication", tag("ram:URIID", escapeXml(c.email)));
  return tag("ram:DefinedTradeContact", x);
}

/**
 * `ram:GlobalID` with its `schemeID`, or nothing when the identifier has no
 * value left after escaping (which strips control characters) — an empty
 * `ram:GlobalID` is invalid, so it counts as absent.
 */
function globalIdEl(id: IdentifierWithSchemeInput | undefined): string {
  if (!id?.value) return "";
  const value = escapeXml(id.value);
  return value ? tag("ram:GlobalID", value, { schemeID: id.schemeID }) : "";
}

function buildParty(p: TradePartyInput, profile: Profile): string {
  let x = "";
  // MINIMUM parties carry only name, legal registration ID, country and tax
  // registration; its XSD rejects every other party element.
  const beyondMinimum = atLeast(profile, Profile.BASIC_WL);

  if (p.id && beyondMinimum) {
    const ids = Array.isArray(p.id) ? p.id : [p.id];
    for (const id of ids) x += tag("ram:ID", escapeXml(id));
  }
  if (beyondMinimum) x += globalIdEl(p.globalId);

  x += tag("ram:Name", escapeXml(p.name));

  if (p.description && atLeast(profile, Profile.EN16931))
    x += tag("ram:Description", escapeXml(p.description));

  if (p.legalOrganization) {
    let lo = "";
    if (p.legalOrganization.id) {
      lo += tag(
        "ram:ID",
        escapeXml(p.legalOrganization.id),
        p.legalOrganization.schemeID ? { schemeID: p.legalOrganization.schemeID } : undefined,
      );
    }
    if (p.legalOrganization.tradingName && beyondMinimum)
      lo += tag("ram:TradingBusinessName", escapeXml(p.legalOrganization.tradingName));
    x += tag("ram:SpecifiedLegalOrganization", lo);
  }

  if (p.contact && atLeast(profile, Profile.EN16931)) x += buildContact(p.contact);
  if (p.address && beyondMinimum) x += buildAddress(p.address);

  if (p.electronicAddress && beyondMinimum)
    x += tag(
      "ram:URIUniversalCommunication",
      tag("ram:URIID", escapeXml(p.electronicAddress.value), {
        schemeID: p.electronicAddress.schemeID,
      }),
    );

  if (p.taxRegistrations) {
    for (const tr of p.taxRegistrations) {
      x += tag(
        "ram:SpecifiedTaxRegistration",
        tag("ram:ID", escapeXml(tr.id), { schemeID: tr.schemeId ?? "VA" }),
      );
    }
  }

  return x;
}

// ---------------------------------------------------------------------------
// Line items (BASIC+)
// ---------------------------------------------------------------------------

function buildLineItem(line: InvoiceLineInput, profile: Profile): string {
  let doc = tag("ram:LineID", escapeXml(line.id));
  if (line.note) doc += tag("ram:IncludedNote", tag("ram:Content", escapeXml(line.note)));

  let prod = globalIdEl(line.standardIdentifier);
  if (line.sellerAssignedId) prod += tag("ram:SellerAssignedID", escapeXml(line.sellerAssignedId));
  if (line.buyerAssignedId) prod += tag("ram:BuyerAssignedID", escapeXml(line.buyerAssignedId));
  prod += tag("ram:Name", escapeXml(line.name));
  if (line.description) prod += tag("ram:Description", escapeXml(line.description));
  if (line.originCountry && atLeast(profile, Profile.EN16931))
    prod += tag("ram:OriginTradeCountry", tag("ram:ID", escapeXml(line.originCountry)));
  // Product manufacturer (BG-X-94, EXTENDED). In TradeProductType the
  // ManufacturerTradeParty element follows OriginTradeCountry.
  if (line.manufacturer && atLeast(profile, Profile.EXTENDED))
    prod += tag("ram:ManufacturerTradeParty", buildParty(line.manufacturer, profile));

  // Line-level buyer order reference. EN 16931 only knows the order line
  // (BT-132, LineID); the order number itself (IssuerAssignedID) is
  // EXTENDED-only: BASIC's XSD lacks the element and the EN 16931 schematron
  // reports it as not used. The order date is EXTENDED-only for the same
  // reason. ReferencedDocumentType orders IssuerAssignedID, LineID, then
  // FormattedIssueDateTime.
  let orderRef = "";
  if (line.buyerOrderId && atLeast(profile, Profile.EXTENDED))
    orderRef += tag("ram:IssuerAssignedID", escapeXml(line.buyerOrderId));
  if (line.buyerOrderLineId && atLeast(profile, Profile.EN16931))
    orderRef += tag("ram:LineID", escapeXml(line.buyerOrderLineId));
  if (line.buyerOrderIssueDate && atLeast(profile, Profile.EXTENDED))
    orderRef += dateEl("ram:FormattedIssueDateTime", line.buyerOrderIssueDate);
  let agree = orderRef ? tag("ram:BuyerOrderReferencedDocument", orderRef) : "";
  // BT-149/BT-150: BasisQuantity must follow ChargeAmount in TradePriceType.
  // BT-150 defaults to the line's unit (EN 16931 requires it to equal BT-130).
  const unitCode = line.unitCode ?? UnitCode.UNIT;
  const basisQuantity =
    line.basisQuantity !== undefined
      ? tag("ram:BasisQuantity", line.basisQuantity.toString(), {
          unitCode: line.basisQuantityUnitCode ?? unitCode,
        })
      : "";
  // BT-147: the price discount sits after ChargeAmount and BasisQuantity in
  // TradePriceType. EN 16931 allows only an allowance here (indicator false)
  // with a bare ActualAmount — no CategoryTradeTax, which lives on the line's
  // ApplicableTradeTax instead.
  if (line.priceDiscount !== undefined && line.grossUnitPrice === undefined) {
    throw new Error(
      `buildXml: line "${line.id}" sets "priceDiscount" (BT-147) without "grossUnitPrice" (BT-148).`,
    );
  }
  if (line.grossUnitPrice !== undefined) {
    const discount =
      line.priceDiscount !== undefined
        ? tag(
            "ram:AppliedTradeAllowanceCharge",
            tag("ram:ChargeIndicator", tag("udt:Indicator", "false")) +
              tag("ram:ActualAmount", fmtPrice(line.priceDiscount)),
          )
        : "";
    agree += tag(
      "ram:GrossPriceProductTradePrice",
      tag("ram:ChargeAmount", fmtPrice(line.grossUnitPrice)) + basisQuantity + discount,
    );
  }
  agree += tag(
    "ram:NetPriceProductTradePrice",
    tag("ram:ChargeAmount", fmtPrice(line.unitPrice)) + basisQuantity,
  );

  const delivery = tag("ram:BilledQuantity", line.quantity.toString(), {
    unitCode,
  });

  let settle = "";
  if (line.vatCategoryCode || line.vatRatePercent !== undefined) {
    let tx = tag("ram:TypeCode", "VAT");
    if (line.vatCategoryCode) tx += tag("ram:CategoryCode", escapeXml(line.vatCategoryCode));
    if (line.vatRatePercent !== undefined)
      tx += tag("ram:RateApplicablePercent", line.vatRatePercent.toString());
    settle += tag("ram:ApplicableTradeTax", tx);
  }
  // Invoice line period (BG-26). Lines are only written from BASIC, and the
  // BASIC, EN16931 and EXTENDED XSDs all allow it; LineTradeSettlementType
  // places BillingSpecifiedPeriod right after ApplicableTradeTax.
  settle += periodEl(line.billingPeriod);
  const lineTotal = line.lineTotal ?? deriveLineNet(line);
  settle += tag(
    "ram:SpecifiedTradeSettlementLineMonetarySummation",
    tag("ram:LineTotalAmount", fmtAmt(lineTotal)),
  );

  return tag(
    "ram:IncludedSupplyChainTradeLineItem",
    tag("ram:AssociatedDocumentLineDocument", doc) +
      tag("ram:SpecifiedTradeProduct", prod) +
      tag("ram:SpecifiedLineTradeAgreement", agree) +
      tag("ram:SpecifiedLineTradeDelivery", delivery) +
      tag("ram:SpecifiedLineTradeSettlement", settle),
  );
}

// ---------------------------------------------------------------------------
// Document-level allowances / charges (BASIC_WL+)
// ---------------------------------------------------------------------------

function buildAllowanceCharge(ac: AllowanceChargeInput, profile: Profile): string {
  // BT-1001 / BT-92 / BT-99: ChargeIndicator's inner Indicator element lives in
  // the UnqualifiedDataType (udt) namespace, not the ram namespace. The XSD
  // rejects `<ram:Indicator>`, and the schematron's BR-S-08 / BR-CO-11 / BR-CO-14
  // queries match on `udt:Indicator` literally — so emitting the wrong namespace
  // silently zeroes out every allowance/charge sum in downstream rules.
  let x = tag("ram:ChargeIndicator", tag("udt:Indicator", ac.isCharge ? "true" : "false"));
  if (ac.percent !== undefined) x += tag("ram:CalculationPercent", ac.percent.toString());
  if (ac.baseAmount !== undefined) x += tag("ram:BasisAmount", fmtAmt(ac.baseAmount));
  x += tag("ram:ActualAmount", fmtAmt(ac.amount));
  if (ac.reasonCode) x += tag("ram:ReasonCode", escapeXml(ac.reasonCode));
  if (ac.reason) x += tag("ram:Reason", escapeXml(ac.reason));
  if (ac.vatCategoryCode || ac.vatRatePercent !== undefined) {
    // CII TradeTaxType sequence: TypeCode, ExemptionReason, …, CategoryCode,
    // ExemptionReasonCode, …, RateApplicablePercent. The exemption fields are
    // EXTENDED-only (BT-173..176).
    const extended = atLeast(profile, Profile.EXTENDED);
    let tx = tag("ram:TypeCode", "VAT");
    if (extended && ac.exemptionReason)
      tx += tag("ram:ExemptionReason", escapeXml(ac.exemptionReason));
    if (ac.vatCategoryCode) tx += tag("ram:CategoryCode", escapeXml(ac.vatCategoryCode));
    if (extended && ac.exemptionReasonCode)
      tx += tag("ram:ExemptionReasonCode", escapeXml(ac.exemptionReasonCode));
    if (ac.vatRatePercent !== undefined)
      tx += tag("ram:RateApplicablePercent", ac.vatRatePercent.toString());
    x += tag("ram:CategoryTradeTax", tx);
  }
  return tag("ram:SpecifiedTradeAllowanceCharge", x);
}

// ---------------------------------------------------------------------------
// VAT breakdown (BASIC_WL+)
// ---------------------------------------------------------------------------

function buildVatBreakdown(vb: VatBreakdownInput): string {
  let x = tag("ram:CalculatedAmount", fmtAmt(vb.taxAmount));
  x += tag("ram:TypeCode", "VAT");
  if (vb.exemptionReason) x += tag("ram:ExemptionReason", escapeXml(vb.exemptionReason));
  x += tag("ram:BasisAmount", fmtAmt(vb.taxableAmount));
  x += tag("ram:CategoryCode", escapeXml(vb.categoryCode));
  if (vb.exemptionReasonCode)
    x += tag("ram:ExemptionReasonCode", escapeXml(vb.exemptionReasonCode));
  x += tag("ram:RateApplicablePercent", vb.ratePercent.toString());
  return tag("ram:ApplicableTradeTax", x);
}

// ---------------------------------------------------------------------------
// Monetary summation
// ---------------------------------------------------------------------------

function buildMonetarySummation(t: InvoiceTotalsInput, profile: Profile): string {
  let x = "";

  if (atLeast(profile, Profile.BASIC_WL)) {
    x += tag("ram:LineTotalAmount", fmtAmt(t.lineTotal));
    if (t.chargeTotal !== undefined) x += tag("ram:ChargeTotalAmount", fmtAmt(t.chargeTotal));
    if (t.allowanceTotal !== undefined)
      x += tag("ram:AllowanceTotalAmount", fmtAmt(t.allowanceTotal));
  }

  x += tag("ram:TaxBasisTotalAmount", fmtAmt(t.taxBasisTotal));
  x += tag("ram:TaxTotalAmount", fmtAmt(t.taxTotal), {
    currencyID: t.currency,
  });
  // BT-111: a second TaxTotalAmount, told apart by currencyID. Paired with
  // BT-6, which MINIMUM does not define.
  if (atLeast(profile, Profile.BASIC_WL) && t.taxCurrency && t.taxTotalInTaxCurrency !== undefined)
    x += tag("ram:TaxTotalAmount", fmtAmt(t.taxTotalInTaxCurrency), {
      currencyID: t.taxCurrency,
    });
  // BT-114 sits between TaxTotalAmount and GrandTotalAmount in the XSD
  // sequence. Only the EN 16931 and EXTENDED schemas define the element.
  if (atLeast(profile, Profile.EN16931) && t.roundingAmount !== undefined)
    x += tag("ram:RoundingAmount", fmtAmt(t.roundingAmount));
  x += tag("ram:GrandTotalAmount", fmtAmt(t.grandTotal));

  if (atLeast(profile, Profile.BASIC_WL) && t.prepaidAmount !== undefined)
    x += tag("ram:TotalPrepaidAmount", fmtAmt(t.prepaidAmount));

  x += tag("ram:DuePayableAmount", fmtAmt(t.duePayableAmount));

  return tag("ram:SpecifiedTradeSettlementHeaderMonetarySummation", x);
}

// ---------------------------------------------------------------------------
// Exported builder
// ---------------------------------------------------------------------------

/**
 * Builds a UN/CEFACT CrossIndustryInvoice XML string from structured input.
 *
 * The output conforms to the Factur-X 1.09 / ZUGFeRD 2.5 CII schema at the
 * requested {@link Profile} level. Elements that do not belong to the chosen
 * profile are silently omitted.
 *
 * @param input   - Structured invoice data (see {@link FacturXInvoiceInput}).
 * @param profile - Target Factur-X profile (`MINIMUM` … `EXTENDED`).
 * @param flavor  - Optional flavor; defaults to {@link Flavor.FACTUR_X}. Affects the
 *                  fallback document type code when `input.document.typeCode`
 *                  is not set.
 * @returns A complete XML document string (UTF-8 declaration, no BOM).
 */
export function buildXml(input: FacturXInvoiceInput, profile: Profile, flavor?: Flavor): string {
  if (!input) {
    throw new Error('buildXml: "input" is required.');
  }
  if (!profile) {
    throw new Error('buildXml: "profile" is required (e.g. Profile.EN16931).');
  }
  if (!input.document) {
    throw new Error('buildXml: "input.document" is required (id, issueDate, etc.).');
  }
  if (!input.seller) {
    throw new Error('buildXml: "input.seller" is required (seller name and details).');
  }
  if (!input.buyer) {
    throw new Error('buildXml: "input.buyer" is required (buyer name and details).');
  }
  if (!input.totals) {
    throw new Error('buildXml: "input.totals" is required (monetary totals).');
  }

  const { document: doc, seller, buyer, totals, payment } = input;
  const fl = flavor ?? Flavor.FACTUR_X;
  const typeCode = resolveTypeCode(input, fl);

  // ── ExchangedDocumentContext ──────────────────────────────────────────
  let ctx = "";
  if (doc.businessProcessId)
    ctx += tag(
      "ram:BusinessProcessSpecifiedDocumentContextParameter",
      tag("ram:ID", escapeXml(doc.businessProcessId)),
    );
  // BR-DE-21: when emitting XRechnung the profile URN is the XRechnung CIUS,
  // not the underlying EN 16931 URN. For all other flavors keep the
  // profile-specific URN from the codedb.
  const profileUrn = fl === Flavor.XRECHNUNG ? XRECHNUNG_PROFILE_URN : PROFILE_URNS[profile];
  ctx += tag("ram:GuidelineSpecifiedDocumentContextParameter", tag("ram:ID", profileUrn));

  // ── ExchangedDocument ────────────────────────────────────────────────
  let edoc = tag("ram:ID", escapeXml(doc.id));
  if (doc.name && atLeast(profile, Profile.EXTENDED)) edoc += tag("ram:Name", escapeXml(doc.name));
  edoc += tag("ram:TypeCode", typeCode);
  edoc += dateEl("ram:IssueDateTime", doc.issueDate);
  if (doc.language && atLeast(profile, Profile.EXTENDED))
    edoc += tag("ram:LanguageID", escapeXml(doc.language));
  if (doc.notes && atLeast(profile, Profile.BASIC_WL)) {
    for (const note of doc.notes) {
      let n = tag("ram:Content", escapeXml(note.content));
      if (note.subjectCode) n += tag("ram:SubjectCode", escapeXml(note.subjectCode));
      edoc += tag("ram:IncludedNote", n);
    }
  }

  // ── SupplyChainTradeTransaction ──────────────────────────────────────
  let tx = "";

  // Line items before header (BASIC+)
  if (atLeast(profile, Profile.BASIC) && input.lines) {
    for (const line of input.lines) tx += buildLineItem(line, profile);
  }

  // ── ApplicableHeaderTradeAgreement ───────────────────────────────────
  let agree = "";
  if (doc.buyerReference) agree += tag("ram:BuyerReference", escapeXml(doc.buyerReference));
  agree += tag("ram:SellerTradeParty", buildParty(seller, profile));
  agree += tag("ram:BuyerTradeParty", buildParty(buyer, profile));

  if (input.sellerTaxRepresentative && atLeast(profile, Profile.BASIC_WL))
    agree += tag(
      "ram:SellerTaxRepresentativeTradeParty",
      buildParty(input.sellerTaxRepresentative, profile),
    );

  // Header references (BT-12..BT-14, BG-24, BT-11). The XSD sequence in
  // HeaderTradeAgreementType is SellerOrder → BuyerOrder → Contract →
  // AdditionalReferencedDocument → SpecifiedProcuringProject, so references
  // are emitted in that order regardless of their position in the input (#23).
  // Input order is only kept among references of the same type.
  if (input.references && atLeast(profile, Profile.BASIC_WL)) {
    const refsOfType = (type: DocumentReferenceInput["type"]) =>
      input.references!.filter((ref) => (ref.type ?? "order") === type);
    // The order, contract and seller-order dates exist only in EXTENDED: EN 16931
    // has no date for BT-12, BT-13 or BT-14, so CEN rule CII-DT-027 rejects a
    // FormattedIssueDateTime there (fatal in KoSIT, so in XRechnung too) and the
    // Factur-X BASIC WL to EN16931 schematrons mark it as not used.
    const refDoc = (ref: DocumentReferenceInput) =>
      tag("ram:IssuerAssignedID", escapeXml(ref.id)) +
      (ref.issueDate && atLeast(profile, Profile.EXTENDED)
        ? dateEl("ram:FormattedIssueDateTime", ref.issueDate)
        : "");

    if (atLeast(profile, Profile.EN16931))
      for (const ref of refsOfType("seller-order"))
        agree += tag("ram:SellerOrderReferencedDocument", refDoc(ref));
    for (const ref of refsOfType("order"))
      agree += tag("ram:BuyerOrderReferencedDocument", refDoc(ref));
    for (const ref of refsOfType("contract"))
      agree += tag("ram:ContractReferencedDocument", refDoc(ref));
    // Additional supporting documents (BG-24) exist from EN16931; the BASIC WL
    // and BASIC schemas have no AdditionalReferencedDocument in the header.
    if (atLeast(profile, Profile.EN16931))
      for (const ref of refsOfType("supporting"))
        agree += tag("ram:AdditionalReferencedDocument", supportingDoc(ref, profile));
    if (atLeast(profile, Profile.EN16931))
      for (const ref of refsOfType("project"))
        agree += tag(
          "ram:SpecifiedProcuringProject",
          tag("ram:ID", escapeXml(ref.id)) + tag("ram:Name", escapeXml(ref.name ?? "Project")),
        );
  }

  tx += tag("ram:ApplicableHeaderTradeAgreement", agree);

  // ── ApplicableHeaderTradeDelivery ────────────────────────────────────
  let del = "";
  let hasActualDelivery = false;
  if (input.delivery && atLeast(profile, Profile.BASIC_WL)) {
    const globalId = globalIdEl(input.delivery.globalId);
    if (input.delivery.id || globalId || input.delivery.partyName || input.delivery.location) {
      let sp = "";
      // TradePartyType sequence: ID, GlobalID, Name, …, PostalTradeAddress.
      if (input.delivery.id) sp += tag("ram:ID", escapeXml(input.delivery.id));
      sp += globalId;
      if (input.delivery.partyName) sp += tag("ram:Name", escapeXml(input.delivery.partyName));
      if (input.delivery.location) sp += buildAddress(input.delivery.location);
      del += tag("ram:ShipToTradeParty", sp);
    }
    if (input.delivery.date) {
      del += tag(
        "ram:ActualDeliverySupplyChainEvent",
        dateEl("ram:OccurrenceDateTime", input.delivery.date),
      );
      hasActualDelivery = true;
    }
    if (input.delivery.despatchAdviceReference)
      del += tag(
        "ram:DespatchAdviceReferencedDocument",
        tag("ram:IssuerAssignedID", escapeXml(input.delivery.despatchAdviceReference)),
      );
  }

  if (input.references && atLeast(profile, Profile.BASIC_WL)) {
    for (const ref of input.references) {
      if (ref.type === "despatch") {
        let inner = tag("ram:IssuerAssignedID", escapeXml(ref.id));
        // Like the order date: EN 16931 has no despatch advice date (BT-16 is
        // an identifier only), so it is written at EXTENDED alone.
        if (ref.issueDate && atLeast(profile, Profile.EXTENDED))
          inner += dateEl("ram:FormattedIssueDateTime", ref.issueDate);
        del += tag("ram:DespatchAdviceReferencedDocument", inner);
      }
    }
  }

  // Without a delivery date (BT-72), an invoicing period (BG-14) or a line
  // period (BG-26) on every line, the invoice states no date of supply at all,
  // so the issue date is assumed. A period already states it, and an invented
  // BT-72 next to it would be read as the date of supply. The delivery element
  // may then be empty: PEPPOL-EN16931-R008 and the German spec-only rule
  // BR-FX-DE-04 (Factur-X 1.09; the 1.08 schematron rule BR-FX-EN-04 failed
  // it) only warn, and a deliver-to address (BG-15) fills it.
  if (
    atLeast(profile, Profile.BASIC) &&
    !hasActualDelivery &&
    !statesSupplyPeriod(input) &&
    typeCode !== DocumentTypeCode.PREPAYMENT_INVOICE
  ) {
    del += tag(
      "ram:ActualDeliverySupplyChainEvent",
      dateEl("ram:OccurrenceDateTime", doc.issueDate),
    );
  }

  tx += tag("ram:ApplicableHeaderTradeDelivery", del);

  // ── ApplicableHeaderTradeSettlement ──────────────────────────────────
  let sett = "";

  if (payment?.creditorReference && atLeast(profile, Profile.BASIC_WL))
    sett += tag("ram:CreditorReferenceID", escapeXml(payment.creditorReference));
  if (payment?.paymentReference && atLeast(profile, Profile.BASIC_WL))
    sett += tag("ram:PaymentReference", escapeXml(payment.paymentReference));

  if (totals.taxCurrency && atLeast(profile, Profile.BASIC_WL))
    sett += tag("ram:TaxCurrencyCode", escapeXml(totals.taxCurrency));
  sett += tag("ram:InvoiceCurrencyCode", escapeXml(totals.currency));

  if (input.payee && atLeast(profile, Profile.BASIC_WL))
    sett += tag("ram:PayeeTradeParty", buildParty(input.payee, profile));

  // Payment means
  if (payment?.meansCode && atLeast(profile, Profile.BASIC_WL)) {
    let pm = tag("ram:TypeCode", escapeXml(payment.meansCode));

    // CII TradeSettlementPaymentMeansType sequence: debtor account, payee
    // account, debtor institution, payee institution — emit in that order.
    if (payment.debtorIban) {
      let dacct = tag("ram:IBANID", escapeXml(payment.debtorIban));
      // BT-216 (debtor account name), EXTENDED only. The element requires the
      // IBAN to be present, so it is only emitted alongside debtorIban.
      if (payment.debtorAccountName && atLeast(profile, Profile.EXTENDED))
        dacct += tag("ram:AccountName", escapeXml(payment.debtorAccountName));
      pm += tag("ram:PayerPartyDebtorFinancialAccount", dacct);
    }

    if (payment.iban || payment.accountId || payment.accountName) {
      let acct = "";
      if (payment.iban) acct += tag("ram:IBANID", escapeXml(payment.iban));
      if (payment.accountId) acct += tag("ram:ProprietaryID", escapeXml(payment.accountId));
      if (payment.accountName && atLeast(profile, Profile.EN16931))
        acct += tag("ram:AccountName", escapeXml(payment.accountName));
      pm += tag("ram:PayeePartyCreditorFinancialAccount", acct);
    }

    // BT-215 (debtor PSP BIC), EXTENDED only.
    if (payment.debtorBic && atLeast(profile, Profile.EXTENDED))
      pm += tag(
        "ram:PayerSpecifiedDebtorFinancialInstitution",
        tag("ram:BICID", escapeXml(payment.debtorBic)),
      );

    if (payment.bic && atLeast(profile, Profile.EN16931))
      pm += tag(
        "ram:PayeeSpecifiedCreditorFinancialInstitution",
        tag("ram:BICID", escapeXml(payment.bic)),
      );

    sett += tag("ram:SpecifiedTradeSettlementPaymentMeans", pm);
  }

  // VAT breakdown
  if (input.vatBreakdown && atLeast(profile, Profile.BASIC_WL))
    for (const vb of input.vatBreakdown) sett += buildVatBreakdown(vb);

  // Invoicing period (BG-14)
  if (atLeast(profile, Profile.BASIC_WL)) sett += periodEl(input.billingPeriod);

  // Allowances / charges
  if (input.allowancesCharges && atLeast(profile, Profile.BASIC_WL))
    for (const ac of input.allowancesCharges) sett += buildAllowanceCharge(ac, profile);

  // Payment terms (due date, mandate, description)
  const dueDate = payment?.dueDate ?? doc.dueDate;
  if (
    atLeast(profile, Profile.BASIC_WL) &&
    (payment?.termsDescription || dueDate || payment?.mandateId)
  ) {
    let pt = "";
    if (payment?.termsDescription)
      pt += tag("ram:Description", escapeXml(payment.termsDescription));
    if (dueDate) pt += dateEl("ram:DueDateDateTime", dueDate);
    if (payment?.mandateId) pt += tag("ram:DirectDebitMandateID", escapeXml(payment.mandateId));
    sett += tag("ram:SpecifiedTradePaymentTerms", pt);
  }

  // Monetary summation
  sett += buildMonetarySummation(totals, profile);

  // Charges collected on behalf of a third party (BG-34, EXTENDED). In the CII
  // sequence SpecifiedFinancialAdjustment sits after the monetary summation and
  // before InvoiceReferencedDocument (preceding invoice references).
  if (input.financialAdjustments && atLeast(profile, Profile.EXTENDED)) {
    for (const fa of input.financialAdjustments) {
      sett += tag(
        "ram:SpecifiedFinancialAdjustment",
        tag("ram:Reason", escapeXml(fa.reason)) + tag("ram:ActualAmount", fmtAmt(fa.amount)),
      );
    }
  }

  // Preceding invoice references
  if (input.references && atLeast(profile, Profile.BASIC_WL)) {
    for (const ref of input.references) {
      if (ref.type === "preceding") {
        let inner = tag("ram:IssuerAssignedID", escapeXml(ref.id));
        if (ref.issueDate) inner += dateEl("ram:FormattedIssueDateTime", ref.issueDate);
        sett += tag("ram:InvoiceReferencedDocument", inner);
      }
    }
  }

  tx += tag("ram:ApplicableHeaderTradeSettlement", sett);

  // ── Root assembly ────────────────────────────────────────────────────
  return (
    '<?xml version="1.0" encoding="UTF-8"?>' +
    "<rsm:CrossIndustryInvoice" +
    ' xmlns:rsm="urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100"' +
    ' xmlns:ram="urn:un:unece:uncefact:data:standard:ReusableAggregateBusinessInformationEntity:100"' +
    ' xmlns:udt="urn:un:unece:uncefact:data:standard:UnqualifiedDataType:100"' +
    ' xmlns:qdt="urn:un:unece:uncefact:data:standard:QualifiedDataType:100"' +
    ">" +
    tag("rsm:ExchangedDocumentContext", ctx) +
    tag("rsm:ExchangedDocument", edoc) +
    tag("rsm:SupplyChainTradeTransaction", tx) +
    "</rsm:CrossIndustryInvoice>"
  );
}
