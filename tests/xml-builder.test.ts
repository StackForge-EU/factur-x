import { describe, it, expect } from "vitest";
import { buildXml, escapeXml } from "../src/core/xml-builder";
import { Profile, Flavor } from "../src/flavors/constants";
import {
  DocumentTypeCode,
  UnitCode,
  VatCategoryCode,
  type BillingPeriodInput,
  type FacturXInvoiceInput,
} from "../src/types/input";
import {
  createMinimumInput,
  createBasicWlInput,
  createBasicInput,
  createEn16931Input,
  createExtendedInput,
  createXRechnungInput,
} from "./helpers";

describe("escapeXml", () => {
  it("escapes ampersand", () => {
    expect(escapeXml("A & B")).toBe("A &amp; B");
  });

  it("escapes less than", () => {
    expect(escapeXml("a < b")).toBe("a &lt; b");
  });

  it("escapes greater than", () => {
    expect(escapeXml("a > b")).toBe("a &gt; b");
  });

  it("escapes double quote", () => {
    expect(escapeXml('say "hello"')).toBe("say &quot;hello&quot;");
  });

  it("escapes single quote", () => {
    expect(escapeXml("it's")).toBe("it&apos;s");
  });
});

describe("MINIMUM profile", () => {
  const input = createMinimumInput();
  const xml = buildXml(input, Profile.MINIMUM);

  it("returns valid XML starting with xml declaration", () => {
    expect(xml.startsWith("<?xml")).toBe(true);
    expect(xml).toContain('encoding="UTF-8"');
  });

  it("contains CrossIndustryInvoice root", () => {
    expect(xml).toContain("<rsm:CrossIndustryInvoice");
    expect(xml).toContain("</rsm:CrossIndustryInvoice>");
  });

  it("contains correct profile URN for minimum", () => {
    expect(xml).toContain("urn:factur-x.eu:1p0:minimum");
  });

  it("contains document ID, issue date, type code", () => {
    expect(xml).toContain("INV-TEST-001");
    expect(xml).toContain("20250601");
    expect(xml).toContain("<ram:TypeCode>380</ram:TypeCode>");
  });

  it("contains seller and buyer names", () => {
    expect(xml).toContain("StackForge UG (haftungsbeschränkt)");
    expect(xml).toContain("Kite-Engineer by Stefan Merthan");
  });

  it("contains monetary totals", () => {
    expect(xml).toContain("TaxBasisTotalAmount");
    expect(xml).toContain("GrandTotalAmount");
    expect(xml).toContain("DuePayableAmount");
    expect(xml).toContain("100.00");
  });

  it("does not contain line items", () => {
    expect(xml).not.toContain("IncludedSupplyChainTradeLineItem");
  });
});

describe("BASIC_WL profile", () => {
  const input = createBasicWlInput({
    document: {
      id: "INV-BWL-001",
      issueDate: "2025-06-15",
      typeCode: DocumentTypeCode.COMMERCIAL_INVOICE,
      notes: [
        { content: "Payment within 30 days" },
        { content: "Regulatory note", subjectCode: "REG" },
      ],
    },
  });
  const xml = buildXml(input, Profile.BASIC_WL);

  it("contains basicwl profile URN", () => {
    expect(xml).toContain("urn:factur-x.eu:1p0:basicwl");
  });

  it("contains VAT breakdown", () => {
    expect(xml).toContain("ApplicableTradeTax");
    expect(xml).toContain("CategoryCode");
    expect(xml).toContain("S");
  });

  it("contains payment means", () => {
    expect(xml).toContain("SpecifiedTradeSettlementPaymentMeans");
    expect(xml).toContain("<ram:TypeCode>58</ram:TypeCode>");
    expect(xml).toContain("DE89370400440532013000");
  });

  it("contains notes when provided", () => {
    expect(xml).toContain("Payment within 30 days");
    expect(xml).toContain("Regulatory note");
  });

  it("does not contain line items", () => {
    expect(xml).not.toContain("IncludedSupplyChainTradeLineItem");
  });
});

describe("EN16931 profile", () => {
  const input = createEn16931Input();
  const xml = buildXml(input, Profile.EN16931);

  it("contains en16931 profile URN", () => {
    expect(xml).toContain("<ram:ID>urn:cen.eu:en16931:2017</ram:ID>");
  });

  it("contains line items with IDs, names, quantities, prices", () => {
    expect(xml).toContain("IncludedSupplyChainTradeLineItem");
    expect(xml).toContain("<ram:LineID>1</ram:LineID>");
    expect(xml).toContain("<ram:LineID>2</ram:LineID>");
    expect(xml).toContain("Consulting Services");
    expect(xml).toContain("Software License");
    expect(xml).toContain("<ram:BilledQuantity");
    expect(xml).toContain("150.00");
    expect(xml).toContain("500.00");
  });

  it("contains VAT category codes on lines", () => {
    expect(xml).toContain("<ram:CategoryCode>S</ram:CategoryCode>");
  });

  it("contains buyer and seller addresses", () => {
    expect(xml).toContain("Bergstraße 4");
    expect(xml).toContain("Hauptstraße 6");
  });

  it("contains contact information", () => {
    expect(xml).toContain("Tobias Sittenauer");
    expect(xml).toContain("+49 8702 123456");
    expect(xml).toContain("info@stack-forge.eu");
  });

  it("contains delivery date", () => {
    expect(xml).toContain("ActualDeliverySupplyChainEvent");
    expect(xml).toContain("20250620");
  });

  it("contains payment BIC", () => {
    expect(xml).toContain("BICID");
    expect(xml).toContain("COBADEFFXXX");
  });
});

describe("Flavor differences", () => {
  it("uses default type code 380 for factur-x", () => {
    const input = createMinimumInput({
      document: {
        id: "INV-001",
        issueDate: "2025-01-01",
      },
    });
    const xml = buildXml(input, Profile.MINIMUM, Flavor.FACTUR_X);
    expect(xml).toContain("<ram:TypeCode>380</ram:TypeCode>");
  });

  it("uses default type code 380 for zugferd", () => {
    const input = createMinimumInput({
      document: {
        id: "INV-001",
        issueDate: "2025-01-01",
      },
    });
    const xml = buildXml(input, Profile.MINIMUM, Flavor.ZUGFERD);
    expect(xml).toContain("<ram:TypeCode>380</ram:TypeCode>");
  });

  it("uses custom typeCode from input overriding flavor default", () => {
    const input = createMinimumInput({
      document: {
        id: "CN-001",
        issueDate: "2025-01-01",
        typeCode: DocumentTypeCode.CREDIT_NOTE,
      },
    });
    const xml = buildXml(input, Profile.MINIMUM, Flavor.FACTUR_X);
    expect(xml).toContain("<ram:TypeCode>381</ram:TypeCode>");
  });
});

describe("BASIC profile", () => {
  const input = createBasicInput();
  const xml = buildXml(input, Profile.BASIC);

  it("contains basic profile URN", () => {
    expect(xml).toContain("urn:factur-x.eu:1p0:basic");
  });

  it("contains line items", () => {
    expect(xml).toContain("IncludedSupplyChainTradeLineItem");
    expect(xml).toContain("<ram:LineID>1</ram:LineID>");
    expect(xml).toContain("Widget A");
  });

  it("contains VAT breakdown", () => {
    expect(xml).toContain("ApplicableTradeTax");
    expect(xml).toContain("<ram:CategoryCode>S</ram:CategoryCode>");
  });

  it("contains monetary summation", () => {
    expect(xml).toContain("LineTotalAmount");
    expect(xml).toContain("TaxBasisTotalAmount");
    expect(xml).toContain("GrandTotalAmount");
  });

  it("does not contain EN16931+ elements like seller description", () => {
    const inp = createBasicInput({
      seller: {
        ...createBasicInput().seller,
        description: "This should be ignored",
        contact: { name: "Hidden Contact", email: "hidden@test.de" },
      },
    });
    const x = buildXml(inp, Profile.BASIC);
    expect(x).not.toContain("This should be ignored");
    expect(x).not.toContain("Hidden Contact");
  });

  it("falls back to the issue date without delivery date and billing period", () => {
    const inp = createBasicInput();
    delete inp.delivery;
    delete inp.billingPeriod;
    const x = buildXml(inp, Profile.BASIC);
    expect(x).not.toContain("<ram:ApplicableHeaderTradeDelivery/>");
    expect(x).not.toContain(
      "<ram:ApplicableHeaderTradeDelivery></ram:ApplicableHeaderTradeDelivery>",
    );
    expect(x).toMatch(/<ram:ApplicableHeaderTradeDelivery>\s*<ram:ActualDeliverySupplyChainEvent>/);
  });

  it("does not invent a delivery date when billingPeriod is set", () => {
    const inp = createBasicInput();
    delete inp.delivery;
    inp.billingPeriod = { startDate: "2026-05-01", endDate: "2026-05-31" };
    const x = buildXml(inp, Profile.BASIC);
    expect(x).not.toContain("<ram:ActualDeliverySupplyChainEvent>");
    expect(x).toContain("<ram:BillingSpecifiedPeriod>");
  });

  it("falls back to the issue date when billingPeriod has no dates", () => {
    const inp = createBasicInput();
    delete inp.delivery;
    inp.billingPeriod = {};
    const x = buildXml(inp, Profile.BASIC);
    expect(x).toContain("<ram:ActualDeliverySupplyChainEvent>");
    // BR-CO-19 rejects an empty period, so it is left out.
    expect(x).not.toContain("<ram:BillingSpecifiedPeriod>");
  });

  it("fills the delivery element with the deliver-to address when billingPeriod is set", () => {
    const inp = createBasicInput();
    inp.delivery = {
      location: { line1: "Hauptstraße 6", city: "Weihmichl", postalCode: "84107", country: "DE" },
    };
    inp.billingPeriod = { startDate: "2026-05-01", endDate: "2026-05-31" };
    const x = buildXml(inp, Profile.BASIC);
    expect(x).not.toContain("<ram:ActualDeliverySupplyChainEvent>");
    expect(x).toMatch(
      /<ram:ApplicableHeaderTradeDelivery>\s*<ram:ShipToTradeParty>[\s\S]*?<ram:CountryID>DE</,
    );
  });

  it("emits URIID with @schemeID for electronicAddress (BR-62)", () => {
    const inp = createBasicInput();
    inp.seller!.electronicAddress = { value: "info@stack-forge.eu", schemeID: "EM" };
    const x = buildXml(inp, Profile.BASIC);
    expect(x).toMatch(
      /<ram:URIUniversalCommunication><ram:URIID schemeID="EM">info@stack-forge\.eu<\/ram:URIID><\/ram:URIUniversalCommunication>/,
    );
  });
});

describe("EXTENDED profile", () => {
  const input = createExtendedInput();
  const xml = buildXml(input, Profile.EXTENDED);

  it("contains extended profile URN", () => {
    expect(xml).toContain("urn:factur-x.eu:1p0:extended");
  });

  it("contains document name (EXTENDED-only)", () => {
    expect(xml).toContain("<ram:Name>Extended Test Invoice</ram:Name>");
  });

  it("contains document language (EXTENDED-only)", () => {
    expect(xml).toContain("<ram:LanguageID>de</ram:LanguageID>");
  });

  it("contains seller description (EN16931+)", () => {
    expect(xml).toContain("Open-source software for e-invoicing");
  });

  it("contains seller legal organization", () => {
    expect(xml).toContain("SpecifiedLegalOrganization");
    expect(xml).toContain('<ram:ID schemeID="0002">HRB 12345</ram:ID>');
    expect(xml).toContain("StackForge");
  });

  it("contains delivery party and location", () => {
    expect(xml).toContain("ShipToTradeParty");
    expect(xml).toContain("Delivery Site Berlin");
    expect(xml).toContain("Lieferstraße 42");
  });

  it("contains gross unit price", () => {
    expect(xml).toContain("GrossPriceProductTradePrice");
    expect(xml).toContain("900.00");
  });

  it("contains line origin country", () => {
    expect(xml).toContain("OriginTradeCountry");
  });

  it("contains line description", () => {
    expect(xml).toContain("Full-day consulting engagement");
  });

  it("contains line items with correct quantities", () => {
    expect(xml).toContain("IncludedSupplyChainTradeLineItem");
    expect(xml).toContain("Premium Service");
    expect(xml).toContain("Software Module");
  });
});

describe("Item price base quantity (BT-149/BT-150)", () => {
  it("emits BasisQuantity with explicit unit code", () => {
    const input = createEn16931Input();
    input.lines[0] = {
      ...input.lines[0],
      basisQuantity: 10,
      basisQuantityUnitCode: "MTK",
    };
    const xml = buildXml(input, Profile.EN16931);
    expect(xml).toContain(
      '<ram:ChargeAmount>150.00</ram:ChargeAmount><ram:BasisQuantity unitCode="MTK">10</ram:BasisQuantity>',
    );
  });

  it("defaults the unit code to the line's unitCode", () => {
    const input = createEn16931Input();
    input.lines[0] = { ...input.lines[0], basisQuantity: 1000 };
    const xml = buildXml(input, Profile.EN16931);
    expect(xml).toContain('<ram:BasisQuantity unitCode="HUR">1000</ram:BasisQuantity>');
  });

  it("emits BasisQuantity in both gross and net price when grossUnitPrice is set", () => {
    const input = createEn16931Input();
    input.lines[0] = { ...input.lines[0], grossUnitPrice: 160, basisQuantity: 10 };
    const xml = buildXml(input, Profile.EN16931);
    const matches = xml.match(/<ram:BasisQuantity unitCode="HUR">10<\/ram:BasisQuantity>/g);
    expect(matches).toHaveLength(2);
  });

  it("omits BasisQuantity when not provided (output unchanged)", () => {
    const xml = buildXml(createEn16931Input(), Profile.EN16931);
    expect(xml).not.toContain("BasisQuantity");
  });
});

describe("Item price discount (BT-147)", () => {
  it("emits AppliedTradeAllowanceCharge inside the gross price element", () => {
    const input = createEn16931Input();
    input.lines[0] = { ...input.lines[0], grossUnitPrice: 160, priceDiscount: 10 };
    const xml = buildXml(input, Profile.EN16931);
    expect(xml).toContain(
      "<ram:GrossPriceProductTradePrice><ram:ChargeAmount>160.00</ram:ChargeAmount>" +
        "<ram:AppliedTradeAllowanceCharge>" +
        "<ram:ChargeIndicator><udt:Indicator>false</udt:Indicator></ram:ChargeIndicator>" +
        "<ram:ActualAmount>10.00</ram:ActualAmount>" +
        "</ram:AppliedTradeAllowanceCharge></ram:GrossPriceProductTradePrice>",
    );
  });

  it("places the discount after BasisQuantity when both are set (XSD element order)", () => {
    const input = createEn16931Input();
    input.lines[0] = {
      ...input.lines[0],
      grossUnitPrice: 160,
      basisQuantity: 10,
      priceDiscount: 10,
    };
    const xml = buildXml(input, Profile.EN16931);
    expect(xml).toContain(
      '<ram:BasisQuantity unitCode="HUR">10</ram:BasisQuantity><ram:AppliedTradeAllowanceCharge>',
    );
  });

  it("keeps sub-cent discount precision (up to four decimals)", () => {
    const input = createEn16931Input();
    input.lines[0] = { ...input.lines[0], grossUnitPrice: 0.25, priceDiscount: 0.025 };
    const xml = buildXml(input, Profile.EN16931);
    expect(xml).toContain("<ram:ActualAmount>0.025</ram:ActualAmount>");
  });

  it("throws when priceDiscount is set without grossUnitPrice", () => {
    const input = createEn16931Input();
    input.lines[0] = { ...input.lines[0], priceDiscount: 10 };
    expect(() => buildXml(input, Profile.EN16931)).toThrow(/BT-148/);
  });

  it("omits AppliedTradeAllowanceCharge when not provided (output unchanged)", () => {
    const input = createEn16931Input();
    input.lines[0] = { ...input.lines[0], grossUnitPrice: 160 };
    const xml = buildXml(input, Profile.EN16931);
    expect(xml).not.toContain("AppliedTradeAllowanceCharge");
  });
});

describe("Item price precision (BT-146/BT-148)", () => {
  it("writes a sub-cent net price at four decimals while the line total keeps two", () => {
    const input = createEn16931Input();
    input.lines[0] = { ...input.lines[0], quantity: 1000, unitPrice: 0.1234 };
    const xml = buildXml(input, Profile.EN16931);
    expect(xml).toContain(
      "<ram:NetPriceProductTradePrice><ram:ChargeAmount>0.1234</ram:ChargeAmount></ram:NetPriceProductTradePrice>",
    );
    expect(xml).toContain(
      "<ram:SpecifiedTradeSettlementLineMonetarySummation><ram:LineTotalAmount>123.40</ram:LineTotalAmount>",
    );
  });

  it("writes a sub-cent gross price and its discount at four decimals", () => {
    const input = createEn16931Input();
    input.lines[0] = {
      ...input.lines[0],
      unitPrice: 0.25,
      grossUnitPrice: 0.2575,
      priceDiscount: 0.0075,
    };
    const xml = buildXml(input, Profile.EN16931);
    expect(xml).toContain(
      "<ram:GrossPriceProductTradePrice><ram:ChargeAmount>0.2575</ram:ChargeAmount>" +
        "<ram:AppliedTradeAllowanceCharge>" +
        "<ram:ChargeIndicator><udt:Indicator>false</udt:Indicator></ram:ChargeIndicator>" +
        "<ram:ActualAmount>0.0075</ram:ActualAmount>",
    );
    expect(xml).toContain(
      "<ram:NetPriceProductTradePrice><ram:ChargeAmount>0.25</ram:ChargeAmount></ram:NetPriceProductTradePrice>",
    );
  });

  it("rounds a price beyond four decimals", () => {
    const input = createEn16931Input();
    input.lines[0] = { ...input.lines[0], unitPrice: 0.12345 };
    const xml = buildXml(input, Profile.EN16931);
    expect(xml).toContain("<ram:ChargeAmount>0.1235</ram:ChargeAmount>");
  });

  it("rounds a fifth decimal of 5 up, half away from zero", () => {
    const input = createEn16931Input();
    input.lines[0] = { ...input.lines[0], unitPrice: 0.12355 };
    const xml = buildXml(input, Profile.EN16931);
    expect(xml).toContain("<ram:ChargeAmount>0.1236</ram:ChargeAmount>");
  });

  it("keeps whole prices at two decimals (output unchanged)", () => {
    const xml = buildXml(createEn16931Input(), Profile.EN16931);
    expect(xml).toContain("<ram:ChargeAmount>150.00</ram:ChargeAmount>");
  });
});

describe("Total VAT amount in tax currency (BT-111)", () => {
  it("emits a second TaxTotalAmount in the tax currency right after the first", () => {
    const input = createEn16931Input();
    input.totals = {
      ...input.totals,
      currency: "USD",
      taxCurrency: "EUR",
      taxTotalInTaxCurrency: 326.84,
    };
    const xml = buildXml(input, Profile.EN16931);
    expect(xml).toContain("<ram:TaxCurrencyCode>EUR</ram:TaxCurrencyCode>");
    expect(xml).toContain(
      '<ram:TaxTotalAmount currencyID="USD">380.00</ram:TaxTotalAmount>' +
        '<ram:TaxTotalAmount currencyID="EUR">326.84</ram:TaxTotalAmount>',
    );
  });

  it("drops taxTotalInTaxCurrency without taxCurrency", () => {
    const input = createEn16931Input();
    input.totals = { ...input.totals, taxTotalInTaxCurrency: 326.84 };
    expect(buildXml(input, Profile.EN16931)).toBe(buildXml(createEn16931Input(), Profile.EN16931));
  });

  it("drops BT-6 and BT-111 for MINIMUM, whose XSD has no TaxCurrencyCode", () => {
    const input = createMinimumInput();
    input.totals = {
      ...input.totals,
      currency: "USD",
      taxCurrency: "EUR",
      taxTotalInTaxCurrency: 326.84,
    };
    const baseline = createMinimumInput();
    baseline.totals = { ...baseline.totals, currency: "USD" };
    expect(buildXml(input, Profile.MINIMUM)).toBe(buildXml(baseline, Profile.MINIMUM));
  });
});

describe("Rounding amount (BT-114)", () => {
  it("emits RoundingAmount between TaxTotalAmount and GrandTotalAmount (XSD element order)", () => {
    const input = createEn16931Input();
    input.totals = {
      ...input.totals,
      taxBasisTotal: 25.17,
      taxTotal: 4.78,
      grandTotal: 29.95,
      roundingAmount: 0.02,
      duePayableAmount: 29.97,
    };
    const xml = buildXml(input, Profile.EN16931);
    expect(xml).toContain(
      '<ram:TaxTotalAmount currencyID="EUR">4.78</ram:TaxTotalAmount>' +
        "<ram:RoundingAmount>0.02</ram:RoundingAmount>" +
        "<ram:GrandTotalAmount>29.95</ram:GrandTotalAmount>",
    );
  });

  it("drops the rounding amount for BASIC (element not defined in that XSD)", () => {
    const input = createBasicInput();
    input.totals = { ...input.totals, roundingAmount: 0.02 };
    const xml = buildXml(input, Profile.BASIC);
    expect(xml).not.toContain("RoundingAmount");
  });

  it("omits RoundingAmount when not provided (output unchanged)", () => {
    const xml = buildXml(createEn16931Input(), Profile.EN16931);
    expect(xml).not.toContain("RoundingAmount");
  });
});

describe("Deliver-to location identifier (BT-71)", () => {
  const location = {
    line1: "Marktplatz 1",
    city: "Musterstadt",
    postalCode: "12345",
    country: "DE",
  };

  it("emits ID and GlobalID before Name in ShipToTradeParty (XSD element order)", () => {
    // Both together are XSD-valid (CII-SR-449 only warns); set here to pin the order.
    const input = createEn16931Input({
      delivery: {
        date: "2025-06-18",
        id: "STORE-17",
        globalId: { value: "4000001000005", schemeID: "0088" },
        partyName: "Store Musterstadt",
        location,
      },
    });
    const xml = buildXml(input, Profile.EN16931);
    expect(xml).toContain(
      "<ram:ShipToTradeParty>" +
        "<ram:ID>STORE-17</ram:ID>" +
        '<ram:GlobalID schemeID="0088">4000001000005</ram:GlobalID>' +
        "<ram:Name>Store Musterstadt</ram:Name>" +
        "<ram:PostalTradeAddress>",
    );
  });

  it("emits ShipToTradeParty when it carries only a GlobalID", () => {
    const input = createEn16931Input({
      delivery: {
        date: "2025-06-18",
        globalId: { value: "4000001000005", schemeID: "0088" },
      },
    });
    const xml = buildXml(input, Profile.EN16931);
    expect(xml).toContain(
      '<ram:ShipToTradeParty><ram:GlobalID schemeID="0088">4000001000005</ram:GlobalID></ram:ShipToTradeParty>',
    );
  });

  it("emits ShipToTradeParty when it carries only an ID (no schemeID)", () => {
    const input = createBasicWlInput({
      delivery: { date: "2025-06-18", id: "STORE-17" },
    });
    const xml = buildXml(input, Profile.BASIC_WL);
    expect(xml).toContain("<ram:ShipToTradeParty><ram:ID>STORE-17</ram:ID></ram:ShipToTradeParty>");
  });

  it("treats a GlobalID without a value as absent", () => {
    const input = createEn16931Input({
      delivery: { date: "2025-06-18", globalId: { value: "", schemeID: "0088" } },
    });
    const xml = buildXml(input, Profile.EN16931);
    expect(xml).not.toContain("ShipToTradeParty");
  });

  it("treats a party GlobalID and a line standardIdentifier without a value as absent", () => {
    const base = createEn16931Input();
    const input = createEn16931Input({
      seller: { ...base.seller, globalId: { value: "", schemeID: "0088" } },
      // Control characters are stripped on escaping, which leaves no value.
      lines: base.lines?.map((line) => ({
        ...line,
        standardIdentifier: { value: "\x00", schemeID: "0088" },
      })),
    });
    expect(buildXml(input, Profile.EN16931)).not.toContain("ram:GlobalID");
  });

  it("escapes the identifiers", () => {
    const input = createEn16931Input({
      delivery: {
        date: "2025-06-18",
        id: "A&B",
        globalId: { value: "<1>", schemeID: "0088" },
      },
    });
    const xml = buildXml(input, Profile.EN16931);
    expect(xml).toContain("<ram:ID>A&amp;B</ram:ID>");
    expect(xml).toContain('<ram:GlobalID schemeID="0088">&lt;1&gt;</ram:GlobalID>');
  });

  it("drops the delivery block, identifiers included, for MINIMUM", () => {
    const input = createMinimumInput({
      delivery: { globalId: { value: "4000001000005", schemeID: "0088" } },
    });
    const xml = buildXml(input, Profile.MINIMUM);
    expect(xml).not.toContain("ShipToTradeParty");
  });

  it("omits ShipToTradeParty when no deliver-to field is provided (output unchanged)", () => {
    const xml = buildXml(createEn16931Input(), Profile.EN16931);
    expect(xml).not.toContain("ShipToTradeParty");
  });
});

describe("Edge cases", () => {
  it("escapes XML special characters in seller name", () => {
    const input = createMinimumInput({
      seller: {
        name: "Smith & Sons <test>",
      },
    });
    const xml = buildXml(input, Profile.MINIMUM);
    expect(xml).toContain("Smith &amp; Sons");
    expect(xml).toContain("&lt;test&gt;");
  });

  it("handles multiple line items", () => {
    const input = createEn16931Input({
      lines: [
        {
          id: "1",
          name: "Item A",
          quantity: 2,
          unitPrice: 50,
          vatCategoryCode: VatCategoryCode.STANDARD_RATE,
          vatRatePercent: 19,
        },
        {
          id: "2",
          name: "Item B",
          quantity: 3,
          unitPrice: 100,
          vatCategoryCode: VatCategoryCode.STANDARD_RATE,
          vatRatePercent: 19,
        },
        {
          id: "3",
          name: "Item C",
          quantity: 1,
          unitPrice: 200,
          vatCategoryCode: VatCategoryCode.STANDARD_RATE,
          vatRatePercent: 19,
        },
      ],
      totals: {
        lineTotal: 600,
        taxBasisTotal: 600,
        taxTotal: 114,
        grandTotal: 714,
        duePayableAmount: 714,
        currency: "EUR",
      },
    });
    const xml = buildXml(input, Profile.EN16931);
    expect(xml).toContain("<ram:LineID>1</ram:LineID>");
    expect(xml).toContain("<ram:LineID>2</ram:LineID>");
    expect(xml).toContain("<ram:LineID>3</ram:LineID>");
    expect(xml).toContain("Item A");
    expect(xml).toContain("Item B");
    expect(xml).toContain("Item C");
  });

  it("includes allowances and charges at document level", () => {
    const input = createBasicWlInput({
      allowancesCharges: [
        { isCharge: false, amount: 50, reason: "Early payment discount" },
        { isCharge: true, amount: 10, reason: "Shipping fee" },
      ],
      totals: {
        lineTotal: 1000,
        allowanceTotal: 50,
        chargeTotal: 10,
        taxBasisTotal: 960,
        taxTotal: 182.4,
        grandTotal: 1142.4,
        duePayableAmount: 1142.4,
        currency: "EUR",
      },
    });
    const xml = buildXml(input, Profile.BASIC_WL);
    expect(xml).toContain("SpecifiedTradeAllowanceCharge");
    expect(xml).toContain("Early payment discount");
    expect(xml).toContain("Shipping fee");
    // BR-S-08 / BR-CO-11: ChargeIndicator's inner Indicator must be in the udt
    // namespace, not ram. With the wrong namespace XSD rejects the file and
    // every schematron query on allowances/charges silently returns nothing.
    expect(xml).toContain(
      "<ram:ChargeIndicator><udt:Indicator>false</udt:Indicator></ram:ChargeIndicator>",
    );
    expect(xml).toContain(
      "<ram:ChargeIndicator><udt:Indicator>true</udt:Indicator></ram:ChargeIndicator>",
    );
    expect(xml).not.toMatch(/<ram:ChargeIndicator>\s*<ram:Indicator>/);
  });

  it("includes document references for order and preceding invoice", () => {
    const input = createBasicWlInput({
      references: [
        { id: "PO-2025-500", type: "order" },
        { id: "INV-PREV-001", type: "preceding", issueDate: "2025-05-01" },
      ],
    });
    const xml = buildXml(input, Profile.BASIC_WL);
    expect(xml).toContain("BuyerOrderReferencedDocument");
    expect(xml).toContain("PO-2025-500");
    expect(xml).toContain("InvoiceReferencedDocument");
    expect(xml).toContain("INV-PREV-001");
    // ram:FormattedIssueDateTime is qdt:FormattedDateTimeType per the CII XSD, so
    // its date child must be qdt:DateTimeString — not the unqualified udt: prefix.
    expect(xml).toContain(
      '<ram:FormattedIssueDateTime><qdt:DateTimeString format="102">20250501</qdt:DateTimeString></ram:FormattedIssueDateTime>',
    );
    expect(xml).not.toContain("<ram:FormattedIssueDateTime><udt:DateTimeString");
  });

  it("includes billing period", () => {
    const input = createBasicWlInput({
      billingPeriod: {
        startDate: "2025-06-01",
        endDate: "2025-06-30",
      },
    });
    const xml = buildXml(input, Profile.BASIC_WL);
    expect(xml).toContain("BillingSpecifiedPeriod");
    expect(xml).toContain("StartDateTime");
    expect(xml).toContain("EndDateTime");
    expect(xml).toContain("20250601");
    expect(xml).toContain("20250630");
  });
});

describe("Reference types", () => {
  it("handles despatch reference type", () => {
    const input = createBasicWlInput({
      references: [{ id: "DA-2025-001", type: "despatch" }],
    });
    const xml = buildXml(input, Profile.BASIC_WL);
    expect(xml).toContain("DespatchAdviceReferencedDocument");
    expect(xml).toContain("DA-2025-001");
  });

  it("handles despatch reference with issueDate at EXTENDED", () => {
    const input = createExtendedInput({
      references: [{ id: "DA-2025-002", type: "despatch", issueDate: "2025-05-20" }],
    });
    const xml = buildXml(input, Profile.EXTENDED);
    expect(xml).toContain(
      '<ram:DespatchAdviceReferencedDocument><ram:IssuerAssignedID>DA-2025-002</ram:IssuerAssignedID><ram:FormattedIssueDateTime><qdt:DateTimeString format="102">20250520</qdt:DateTimeString></ram:FormattedIssueDateTime></ram:DespatchAdviceReferencedDocument>',
    );
  });

  it("handles contract reference type", () => {
    const input = createBasicWlInput({
      references: [{ id: "CT-2025-010", type: "contract" }],
    });
    const xml = buildXml(input, Profile.BASIC_WL);
    expect(xml).toContain("ContractReferencedDocument");
    expect(xml).toContain("CT-2025-010");
  });

  it("handles seller-order reference type at EN16931", () => {
    const input = createEn16931Input({
      references: [{ id: "SO-2025-005", type: "seller-order" }],
    });
    const xml = buildXml(input, Profile.EN16931);
    expect(xml).toContain("SellerOrderReferencedDocument");
    expect(xml).toContain("SO-2025-005");
  });

  it("omits seller-order reference below EN16931", () => {
    const input = createBasicWlInput({
      references: [{ id: "SO-2025-005", type: "seller-order" }],
    });
    const xml = buildXml(input, Profile.BASIC_WL);
    expect(xml).not.toContain("SellerOrderReferencedDocument");
  });

  it("handles project reference type at EN16931", () => {
    const input = createEn16931Input({
      references: [{ id: "PRJ-42", type: "project" }],
    });
    const xml = buildXml(input, Profile.EN16931);
    expect(xml).toContain(
      "<ram:SpecifiedProcuringProject><ram:ID>PRJ-42</ram:ID><ram:Name>Project</ram:Name></ram:SpecifiedProcuringProject>",
    );
  });

  it("uses the given project name", () => {
    const input = createEn16931Input({
      references: [{ id: "PRJ-42", type: "project", name: "Rooftop PV" }],
    });
    expect(buildXml(input, Profile.EN16931)).toContain("<ram:Name>Rooftop PV</ram:Name>");
  });

  it("defaults reference type to order", () => {
    const input = createBasicWlInput({
      references: [{ id: "REF-NO-TYPE" }],
    });
    const xml = buildXml(input, Profile.BASIC_WL);
    expect(xml).toContain("BuyerOrderReferencedDocument");
    expect(xml).toContain("REF-NO-TYPE");
  });

  it("handles multiple reference types together", () => {
    const input = createEn16931Input({
      references: [
        { id: "PO-001", type: "order" },
        { id: "CT-002", type: "contract" },
        { id: "DA-003", type: "despatch" },
        { id: "INV-004", type: "preceding" },
      ],
    });
    const xml = buildXml(input, Profile.EN16931);
    expect(xml).toContain("BuyerOrderReferencedDocument");
    expect(xml).toContain("ContractReferencedDocument");
    expect(xml).toContain("DespatchAdviceReferencedDocument");
    expect(xml).toContain("InvoiceReferencedDocument");
  });

  it("emits header references in XSD sequence regardless of input order (#23)", () => {
    const input = createEn16931Input({
      references: [
        { id: "PRJ-42", type: "project" },
        { id: "CT-002", type: "contract" },
        { id: "PO-001", type: "order" },
        { id: "SO-003", type: "seller-order" },
      ],
    });
    const xml = buildXml(input, Profile.EN16931);
    const positions = [
      "SellerOrderReferencedDocument",
      "BuyerOrderReferencedDocument",
      "ContractReferencedDocument",
      "SpecifiedProcuringProject",
    ].map((el) => xml.indexOf(`<ram:${el}>`));
    expect(positions.every((p) => p >= 0)).toBe(true);
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
  });
});

describe("Untested XML elements", () => {
  it("includes sellerTaxRepresentative at BASIC_WL+", () => {
    const input = createBasicWlInput({
      sellerTaxRepresentative: {
        name: "Tax Rep GmbH",
        address: {
          line1: "Steuerweg 1",
          city: "Berlin",
          postalCode: "10115",
          country: "DE",
        },
        taxRegistrations: [{ id: "DE999888777", schemeId: "VA" }],
      },
    });
    const xml = buildXml(input, Profile.BASIC_WL);
    expect(xml).toContain("SellerTaxRepresentativeTradeParty");
    expect(xml).toContain("Tax Rep GmbH");
    expect(xml).toContain("DE999888777");
  });

  it("includes payee party at BASIC_WL+", () => {
    const input = createBasicWlInput({
      payee: {
        name: "Payee Corp",
      },
    });
    const xml = buildXml(input, Profile.BASIC_WL);
    expect(xml).toContain("PayeeTradeParty");
    expect(xml).toContain("Payee Corp");
  });

  it("includes creditorReference in settlement", () => {
    const input = createBasicWlInput({
      payment: {
        ...createBasicWlInput().payment!,
        creditorReference: "CRED-REF-001",
      },
    });
    const xml = buildXml(input, Profile.BASIC_WL);
    expect(xml).toContain("CreditorReferenceID");
    expect(xml).toContain("CRED-REF-001");
  });

  it("includes payment mandate ID (direct debit)", () => {
    const input = createBasicWlInput({
      payment: {
        ...createBasicWlInput().payment!,
        mandateId: "MANDATE-001",
      },
    });
    const xml = buildXml(input, Profile.BASIC_WL);
    expect(xml).toContain("DirectDebitMandateID");
    expect(xml).toContain("MANDATE-001");
  });

  it("includes debtor IBAN", () => {
    const input = createBasicWlInput({
      payment: {
        ...createBasicWlInput().payment!,
        debtorIban: "DE44500105175407324931",
      },
    });
    const xml = buildXml(input, Profile.BASIC_WL);
    expect(xml).toContain("PayerPartyDebtorFinancialAccount");
    expect(xml).toContain("DE44500105175407324931");
  });

  it("includes payment account name at EN16931+", () => {
    const input = createEn16931Input({
      payment: {
        ...createEn16931Input().payment!,
        accountName: "My Business Account",
      },
    });
    const xml = buildXml(input, Profile.EN16931);
    expect(xml).toContain("AccountName");
    expect(xml).toContain("My Business Account");
  });

  it("includes payment terms description", () => {
    const input = createBasicWlInput({
      payment: {
        ...createBasicWlInput().payment!,
        termsDescription: "Net 30 days",
      },
    });
    const xml = buildXml(input, Profile.BASIC_WL);
    expect(xml).toContain("SpecifiedTradePaymentTerms");
    expect(xml).toContain("Net 30 days");
  });

  it("includes tax currency code", () => {
    const input = createBasicWlInput({
      totals: {
        ...createBasicWlInput().totals,
        taxCurrency: "USD",
      },
    });
    const xml = buildXml(input, Profile.BASIC_WL);
    expect(xml).toContain("TaxCurrencyCode");
    expect(xml).toContain("USD");
  });

  it("includes prepaid amount", () => {
    const input = createBasicWlInput({
      totals: {
        ...createBasicWlInput().totals,
        prepaidAmount: 200,
        duePayableAmount: 990,
      },
    });
    const xml = buildXml(input, Profile.BASIC_WL);
    expect(xml).toContain("TotalPrepaidAmount");
    expect(xml).toContain("200.00");
  });

  it("includes VAT exemption reason and code", () => {
    const input = createBasicWlInput({
      vatBreakdown: [
        {
          categoryCode: "E",
          ratePercent: 0,
          taxableAmount: 1000,
          taxAmount: 0,
          exemptionReason: "Exempt per directive 2006/112/EC",
          exemptionReasonCode: "VATEX-EU-132",
        },
      ],
    });
    const xml = buildXml(input, Profile.BASIC_WL);
    expect(xml).toContain("ExemptionReason");
    expect(xml).toContain("Exempt per directive 2006/112/EC");
    expect(xml).toContain("ExemptionReasonCode");
    expect(xml).toContain("VATEX-EU-132");
  });

  it("includes address line2, line3, subdivision", () => {
    const input = createBasicWlInput({
      seller: {
        ...createBasicWlInput().seller,
        address: {
          line1: "Main Building",
          line2: "Floor 5",
          line3: "Room 501",
          city: "Berlin",
          postalCode: "10115",
          country: "DE",
          subdivision: "Berlin",
        },
      },
    });
    const xml = buildXml(input, Profile.BASIC_WL);
    expect(xml).toContain("LineTwo");
    expect(xml).toContain("Floor 5");
    expect(xml).toContain("LineThree");
    expect(xml).toContain("Room 501");
    expect(xml).toContain("CountrySubDivisionName");
    expect(xml).toContain("Berlin");
  });

  it("includes line note", () => {
    const input = createEn16931Input({
      lines: [
        {
          ...createEn16931Input().lines![0],
          note: "Special handling required",
        },
      ],
    });
    const xml = buildXml(input, Profile.EN16931);
    expect(xml).toContain("IncludedNote");
    expect(xml).toContain("Special handling required");
  });

  it("includes line sellerAssignedId and buyerAssignedId", () => {
    const input = createEn16931Input({
      lines: [
        {
          ...createEn16931Input().lines![0],
          sellerAssignedId: "SEL-001",
          buyerAssignedId: "BUY-001",
        },
      ],
    });
    const xml = buildXml(input, Profile.EN16931);
    expect(xml).toContain("SellerAssignedID");
    expect(xml).toContain("SEL-001");
    expect(xml).toContain("BuyerAssignedID");
    expect(xml).toContain("BUY-001");
  });

  it("includes line buyerOrderLineId at EN16931", () => {
    const input = createEn16931Input({
      lines: [
        {
          ...createEn16931Input().lines![0],
          buyerOrderLineId: "LINE-REF-1",
        },
      ],
    });
    const xml = buildXml(input, Profile.EN16931);
    expect(xml).toContain("BuyerOrderReferencedDocument");
    expect(xml).toContain("LINE-REF-1");
  });

  it("writes the line buyerOrderId before LineID at EXTENDED", () => {
    const input = createEn16931Input({
      lines: [
        { ...createEn16931Input().lines![0], buyerOrderId: "PO-4711", buyerOrderLineId: "10" },
      ],
    });
    const xml = buildXml(input, Profile.EXTENDED);
    expect(xml).toContain(
      "<ram:BuyerOrderReferencedDocument><ram:IssuerAssignedID>PO-4711</ram:IssuerAssignedID><ram:LineID>10</ram:LineID></ram:BuyerOrderReferencedDocument>",
    );
  });

  it("drops the line buyerOrderId below EXTENDED", () => {
    const line = createEn16931Input().lines![0];
    const withLineId = buildXml(
      createEn16931Input({ lines: [{ ...line, buyerOrderId: "PO-4711", buyerOrderLineId: "10" }] }),
      Profile.EN16931,
    );
    expect(withLineId).not.toContain("PO-4711");
    expect(withLineId).toContain(
      "<ram:BuyerOrderReferencedDocument><ram:LineID>10</ram:LineID></ram:BuyerOrderReferencedDocument>",
    );

    const orderIdOnly = buildXml(
      createEn16931Input({ lines: [{ ...line, buyerOrderId: "PO-4711" }] }),
      Profile.EN16931,
    );
    expect(orderIdOnly).not.toContain("BuyerOrderReferencedDocument");
  });

  it("writes the line buyer order date after LineID at EXTENDED", () => {
    const input = createEn16931Input({
      lines: [
        {
          ...createEn16931Input().lines![0],
          buyerOrderId: "PO-4711",
          buyerOrderLineId: "10",
          buyerOrderIssueDate: "2025-03-14",
        },
      ],
    });
    const xml = buildXml(input, Profile.EXTENDED);
    expect(xml).toContain(
      '<ram:BuyerOrderReferencedDocument><ram:IssuerAssignedID>PO-4711</ram:IssuerAssignedID><ram:LineID>10</ram:LineID><ram:FormattedIssueDateTime><qdt:DateTimeString format="102">20250314</qdt:DateTimeString></ram:FormattedIssueDateTime></ram:BuyerOrderReferencedDocument>',
    );
  });

  it("drops the line buyer order date below EXTENDED", () => {
    const line = createEn16931Input().lines![0];
    const xml = buildXml(
      createEn16931Input({
        lines: [{ ...line, buyerOrderLineId: "10", buyerOrderIssueDate: "2025-03-14" }],
      }),
      Profile.EN16931,
    );
    expect(xml).toContain(
      "<ram:BuyerOrderReferencedDocument><ram:LineID>10</ram:LineID></ram:BuyerOrderReferencedDocument>",
    );
    expect(xml).not.toContain("20250314");
  });

  it("includes note subjectCode", () => {
    const input = createBasicWlInput({
      document: {
        ...createBasicWlInput().document,
        notes: [{ content: "Tax note", subjectCode: "AAK" }],
      },
    });
    const xml = buildXml(input, Profile.BASIC_WL);
    expect(xml).toContain("<ram:SubjectCode>AAK</ram:SubjectCode>");
  });

  it("includes electronic address (URIUniversalCommunication)", () => {
    const input = createEn16931Input();
    const xml = buildXml(input, Profile.EN16931);
    expect(xml).toContain("URIUniversalCommunication");
    expect(xml).toContain("info@stack-forge.eu");
  });

  it("includes global ID on seller", () => {
    const input = createBasicWlInput({
      seller: {
        ...createBasicWlInput().seller,
        globalId: {
          value: "4000001000005",
          schemeID: "0088",
        },
      },
    });
    const xml = buildXml(input, Profile.BASIC_WL);
    expect(xml).toContain('<ram:GlobalID schemeID="0088">4000001000005</ram:GlobalID>');
  });

  it("includes legal organization ID scheme on seller", () => {
    const input = createBasicWlInput({
      seller: {
        ...createBasicWlInput().seller,
        legalOrganization: {
          id: "HRB 12345",
          schemeID: "0002",
          tradingName: "StackForge",
        },
      },
    });
    const xml = buildXml(input, Profile.BASIC_WL);
    expect(xml).toContain(
      '<ram:SpecifiedLegalOrganization><ram:ID schemeID="0002">HRB 12345</ram:ID><ram:TradingBusinessName>StackForge</ram:TradingBusinessName></ram:SpecifiedLegalOrganization>',
    );
  });

  it("includes line item standard identifier with schemeID", () => {
    const input = createBasicInput();
    input.lines[0].standardIdentifier = { value: "4012345678901", schemeID: "0160" };
    const xml = buildXml(input, Profile.BASIC);
    expect(xml).toContain('<ram:GlobalID schemeID="0160">4012345678901</ram:GlobalID>');
  });

  it("includes multiple seller IDs", () => {
    const input = createBasicWlInput({
      seller: {
        ...createBasicWlInput().seller,
        id: ["ID-A", "ID-B"],
      },
    });
    const xml = buildXml(input, Profile.BASIC_WL);
    expect(xml).toContain("<ram:ID>ID-A</ram:ID>");
    expect(xml).toContain("<ram:ID>ID-B</ram:ID>");
  });

  it("includes despatchAdviceReference via delivery input", () => {
    const input = createBasicWlInput({
      delivery: {
        date: "2025-06-15",
        despatchAdviceReference: "DESP-001",
      },
    });
    const xml = buildXml(input, Profile.BASIC_WL);
    expect(xml).toContain("DespatchAdviceReferencedDocument");
    expect(xml).toContain("DESP-001");
  });

  it("includes allowance/charge with percent, base amount, reason code, and VAT", () => {
    const input = createBasicWlInput({
      allowancesCharges: [
        {
          isCharge: false,
          amount: 50,
          percent: 5,
          baseAmount: 1000,
          reason: "Volume discount",
          reasonCode: "95",
          vatCategoryCode: VatCategoryCode.STANDARD_RATE,
          vatRatePercent: 19,
        },
      ],
    });
    const xml = buildXml(input, Profile.BASIC_WL);
    expect(xml).toContain("CalculationPercent");
    expect(xml).toContain("BasisAmount");
    expect(xml).toContain("ReasonCode");
    expect(xml).toContain("95");
    expect(xml).toContain("CategoryTradeTax");
  });

  it("uses custom unitCode on line items", () => {
    const input = createEn16931Input({
      lines: [
        {
          id: "1",
          name: "Consulting",
          quantity: 8,
          unitCode: UnitCode.HOUR,
          unitPrice: 120,
          vatCategoryCode: VatCategoryCode.STANDARD_RATE,
          vatRatePercent: 19,
        },
      ],
    });
    const xml = buildXml(input, Profile.EN16931);
    expect(xml).toContain(`unitCode="${UnitCode.HOUR}"`);
  });

  it("computes lineTotal from quantity * unitPrice when lineTotal not set", () => {
    const input = createEn16931Input({
      lines: [
        {
          id: "1",
          name: "Auto calc",
          quantity: 3,
          unitPrice: 100,
          vatCategoryCode: VatCategoryCode.STANDARD_RATE,
          vatRatePercent: 19,
        },
      ],
    });
    const xml = buildXml(input, Profile.EN16931);
    expect(xml).toContain("<ram:LineTotalAmount>300.00</ram:LineTotalAmount>");
  });

  it("divides the derived lineTotal by basisQuantity (BT-149)", () => {
    const input = createEn16931Input();
    input.lines[0] = {
      id: "1",
      name: "Screws, price per 100",
      quantity: 250,
      unitPrice: 12.5,
      basisQuantity: 100,
      vatCategoryCode: VatCategoryCode.STANDARD_RATE,
      vatRatePercent: 19,
    };
    const xml = buildXml(input, Profile.EN16931);
    expect(xml).toContain("<ram:LineTotalAmount>31.25</ram:LineTotalAmount>");
  });

  it("uses explicit lineTotal when provided", () => {
    const input = createEn16931Input({
      lines: [
        {
          id: "1",
          name: "Explicit total",
          quantity: 3,
          unitPrice: 100,
          lineTotal: 280,
          vatCategoryCode: VatCategoryCode.STANDARD_RATE,
          vatRatePercent: 19,
        },
      ],
    });
    const xml = buildXml(input, Profile.EN16931);
    expect(xml).toContain("<ram:LineTotalAmount>280.00</ram:LineTotalAmount>");
  });

  it("includes businessProcessId when provided", () => {
    const input = createMinimumInput({
      document: {
        ...createMinimumInput().document,
        businessProcessId: "urn:custom:business:1.0",
      },
    });
    const xml = buildXml(input, Profile.MINIMUM);
    expect(xml).toContain("BusinessProcessSpecifiedDocumentContextParameter");
    expect(xml).toContain("urn:custom:business:1.0");
  });
});

describe("Input guards", () => {
  it("throws when input is null/undefined", () => {
    expect(() => buildXml(null as any, Profile.MINIMUM)).toThrow('buildXml: "input" is required.');
    expect(() => buildXml(undefined as any, Profile.MINIMUM)).toThrow(
      'buildXml: "input" is required.',
    );
  });

  it("throws when profile is missing", () => {
    expect(() => buildXml(createMinimumInput(), null as any)).toThrow(
      'buildXml: "profile" is required',
    );
  });

  it("throws when document is missing", () => {
    const input = { ...createMinimumInput(), document: undefined as any };
    expect(() => buildXml(input, Profile.MINIMUM)).toThrow(
      'buildXml: "input.document" is required',
    );
  });

  it("throws when seller is missing", () => {
    const input = { ...createMinimumInput(), seller: undefined as any };
    expect(() => buildXml(input, Profile.MINIMUM)).toThrow('buildXml: "input.seller" is required');
  });

  it("throws when buyer is missing", () => {
    const input = { ...createMinimumInput(), buyer: undefined as any };
    expect(() => buildXml(input, Profile.MINIMUM)).toThrow('buildXml: "input.buyer" is required');
  });

  it("throws when totals is missing", () => {
    const input = { ...createMinimumInput(), totals: undefined as any };
    expect(() => buildXml(input, Profile.MINIMUM)).toThrow('buildXml: "input.totals" is required');
  });
});

describe("fmtAmt guard", () => {
  it("throws on NaN amount in totals", () => {
    const input = createMinimumInput({
      totals: {
        ...createMinimumInput().totals,
        taxBasisTotal: NaN,
      },
    });
    expect(() => buildXml(input, Profile.MINIMUM)).toThrow("Invalid amount value: NaN");
  });

  it("throws on Infinity amount in totals", () => {
    const input = createMinimumInput({
      totals: {
        ...createMinimumInput().totals,
        grandTotal: Infinity,
      },
    });
    expect(() => buildXml(input, Profile.MINIMUM)).toThrow("Invalid amount value: Infinity");
  });

  it("throws on negative Infinity", () => {
    const input = createMinimumInput({
      totals: {
        ...createMinimumInput().totals,
        duePayableAmount: -Infinity,
      },
    });
    expect(() => buildXml(input, Profile.MINIMUM)).toThrow("Invalid amount value");
  });
});

describe("Date format validation", () => {
  it("throws on invalid date format in issueDate", () => {
    const input = createMinimumInput({
      document: {
        ...createMinimumInput().document,
        issueDate: "01/06/2025",
      },
    });
    expect(() => buildXml(input, Profile.MINIMUM)).toThrow(
      'Invalid date format "01/06/2025": expected YYYY-MM-DD',
    );
  });

  it("throws on incomplete date", () => {
    const input = createMinimumInput({
      document: {
        ...createMinimumInput().document,
        issueDate: "2025-06",
      },
    });
    expect(() => buildXml(input, Profile.MINIMUM)).toThrow("Invalid date format");
  });

  it("throws on date with time component", () => {
    const input = createMinimumInput({
      document: {
        ...createMinimumInput().document,
        issueDate: "2025-06-01T12:00:00",
      },
    });
    expect(() => buildXml(input, Profile.MINIMUM)).toThrow("Invalid date format");
  });

  it("accepts valid YYYY-MM-DD date", () => {
    const input = createMinimumInput({
      document: {
        ...createMinimumInput().document,
        issueDate: "2025-12-31",
      },
    });
    expect(() => buildXml(input, Profile.MINIMUM)).not.toThrow();
  });
});

describe("escapeXml control characters", () => {
  it("strips null byte", () => {
    expect(escapeXml("hello\x00world")).toBe("helloworld");
  });

  it("strips bell character", () => {
    expect(escapeXml("alert\x07!")).toBe("alert!");
  });

  it("strips vertical tab and form feed", () => {
    expect(escapeXml("a\x0Bb\x0Cc")).toBe("abc");
  });

  it("preserves tab, newline, and carriage return", () => {
    expect(escapeXml("a\tb\nc\rd")).toBe("a\tb\nc\rd");
  });

  it("strips and escapes in same pass", () => {
    expect(escapeXml("\x01A & B\x02")).toBe("A &amp; B");
  });
});

describe("SpecifiedTradeSettlementPaymentMeans child ordering", () => {
  // The EN16931 / CII XSD requires this child order inside
  // TradeSettlementPaymentMeansType:
  //   TypeCode, Information?, ApplicableTradeSettlementFinancialCard?,
  //   PayerPartyDebtorFinancialAccount?, PayeePartyCreditorFinancialAccount?,
  //   PayeeSpecifiedCreditorFinancialInstitution?
  // Emitting them in any other order makes the document fail XSD validation.

  it("emits debtor account before payee account and creditor financial institution (SEPA DD)", () => {
    const input = createEn16931Input({
      payment: {
        meansCode: "59",
        iban: "DE89370400440532013000",
        bic: "COBADEFFXXX",
        accountName: "StackForge UG",
        debtorIban: "DE12500105170648489890",
        paymentReference: "MANDATE-001",
        dueDate: "2025-07-20",
      },
    });
    const xml = buildXml(input, Profile.EN16931);

    const debtorIdx = xml.indexOf("<ram:PayerPartyDebtorFinancialAccount>");
    const payeeIdx = xml.indexOf("<ram:PayeePartyCreditorFinancialAccount>");
    const institutionIdx = xml.indexOf("<ram:PayeeSpecifiedCreditorFinancialInstitution>");

    expect(debtorIdx).toBeGreaterThan(-1);
    expect(payeeIdx).toBeGreaterThan(-1);
    expect(institutionIdx).toBeGreaterThan(-1);

    expect(debtorIdx).toBeLessThan(payeeIdx);
    expect(payeeIdx).toBeLessThan(institutionIdx);

    expect(xml).toContain(
      "<ram:PayerPartyDebtorFinancialAccount><ram:IBANID>DE12500105170648489890</ram:IBANID></ram:PayerPartyDebtorFinancialAccount>",
    );
  });

  it("places TypeCode before any financial account elements", () => {
    const input = createEn16931Input({
      payment: {
        meansCode: "59",
        iban: "DE89370400440532013000",
        debtorIban: "DE12500105170648489890",
        dueDate: "2025-07-20",
      },
    });
    const xml = buildXml(input, Profile.EN16931);

    const typeCodeIdx = xml.indexOf(
      "<ram:SpecifiedTradeSettlementPaymentMeans><ram:TypeCode>59</ram:TypeCode>",
    );
    expect(typeCodeIdx).toBeGreaterThan(-1);
    const debtorIdx = xml.indexOf("<ram:PayerPartyDebtorFinancialAccount>");
    expect(debtorIdx).toBeGreaterThan(typeCodeIdx);
  });
});

describe("Header reference dates per profile", () => {
  // EN 16931 has no date for the order (BT-13), contract (BT-12), seller order
  // (BT-14) or despatch advice (BT-16) references: CEN rule CII-DT-027 rejects
  // a FormattedIssueDateTime on them, and the Factur-X schematrons below
  // EXTENDED mark it as not used. The preceding invoice date (BT-26) is part
  // of EN 16931 and stays.
  const dated = [
    { id: "PO-4711", type: "order", issueDate: "2025-03-14" },
    { id: "CT-2025-010", type: "contract", issueDate: "2025-01-15" },
    { id: "SO-0815", type: "seller-order", issueDate: "2025-02-01" },
    { id: "DA-2025-002", type: "despatch", issueDate: "2025-05-20" },
    { id: "INV-PREV-001", type: "preceding", issueDate: "2025-05-01" },
  ] as const;
  const dateOf = (iso: string) =>
    `<ram:FormattedIssueDateTime><qdt:DateTimeString format="102">${iso.replaceAll("-", "")}</qdt:DateTimeString></ram:FormattedIssueDateTime>`;

  it.each([
    ["BASIC_WL", Profile.BASIC_WL, createBasicWlInput],
    ["BASIC", Profile.BASIC, createBasicInput],
    ["EN16931", Profile.EN16931, createEn16931Input],
  ] as const)("%s writes only the preceding invoice date", (_name, profile, create) => {
    const xml = buildXml(create({ references: [...dated] }), profile);
    expect(xml).toContain("<ram:IssuerAssignedID>PO-4711</ram:IssuerAssignedID>");
    expect(xml).toContain("<ram:IssuerAssignedID>CT-2025-010</ram:IssuerAssignedID>");
    expect(xml).toContain("<ram:IssuerAssignedID>DA-2025-002</ram:IssuerAssignedID>");
    expect(xml.match(/<ram:FormattedIssueDateTime>/g)).toHaveLength(1);
    expect(xml).toContain(dateOf("2025-05-01"));
  });

  it("XRechnung writes only the preceding invoice date", () => {
    const xml = buildXml(
      createXRechnungInput({ references: [...dated] }),
      Profile.EN16931,
      Flavor.XRECHNUNG,
    );
    expect(xml.match(/<ram:FormattedIssueDateTime>/g)).toHaveLength(1);
    expect(xml).toContain(dateOf("2025-05-01"));
  });

  it("EXTENDED writes every reference date", () => {
    const xml = buildXml(createExtendedInput({ references: [...dated] }), Profile.EXTENDED);
    for (const ref of dated)
      expect(xml).toContain(
        `<ram:IssuerAssignedID>${ref.id}</ram:IssuerAssignedID>${dateOf(ref.issueDate)}`,
      );
  });
});

describe("Additional supporting documents (BG-24)", () => {
  // "item;qty\nA-1;2\n" as bytes and as base64.
  const csvBytes = new TextEncoder().encode("item;qty\nA-1;2\n");
  const csvBase64 = "aXRlbTtxdHkKQS0xOzIK";
  const timesheet = {
    id: "TS-2025-03",
    type: "supporting",
    name: "Timesheet March",
    attachment: { content: csvBytes, mimeCode: "text/csv", filename: "timesheet.csv" },
  } as const;

  it("writes a reference only", () => {
    const xml = buildXml(
      createEn16931Input({ references: [{ id: "DOC-1", type: "supporting" }] }),
      Profile.EN16931,
    );
    expect(xml).toContain(
      "<ram:AdditionalReferencedDocument><ram:IssuerAssignedID>DOC-1</ram:IssuerAssignedID><ram:TypeCode>916</ram:TypeCode></ram:AdditionalReferencedDocument>",
    );
  });

  it("writes the description and the external location", () => {
    const xml = buildXml(
      createEn16931Input({
        references: [
          {
            id: "DOC-2",
            type: "supporting",
            name: "Delivery photos",
            uri: "https://example.com/docs/doc-2?a=1&b=2",
          },
        ],
      }),
      Profile.EN16931,
    );
    expect(xml).toContain(
      "<ram:AdditionalReferencedDocument><ram:IssuerAssignedID>DOC-2</ram:IssuerAssignedID><ram:URIID>https://example.com/docs/doc-2?a=1&amp;b=2</ram:URIID><ram:TypeCode>916</ram:TypeCode><ram:Name>Delivery photos</ram:Name></ram:AdditionalReferencedDocument>",
    );
  });

  it("embeds an attachment from bytes as base64", () => {
    const xml = buildXml(createEn16931Input({ references: [timesheet] }), Profile.EN16931);
    expect(xml).toContain(
      `<ram:AdditionalReferencedDocument><ram:IssuerAssignedID>TS-2025-03</ram:IssuerAssignedID><ram:TypeCode>916</ram:TypeCode><ram:Name>Timesheet March</ram:Name><ram:AttachmentBinaryObject mimeCode="text/csv" filename="timesheet.csv">${csvBase64}</ram:AttachmentBinaryObject></ram:AdditionalReferencedDocument>`,
    );
  });

  it("encodes an attachment larger than one encoding chunk", () => {
    const content = Uint8Array.from({ length: 100_000 }, (_, i) => (i * 31) % 256);
    const xml = buildXml(
      createEn16931Input({
        references: [
          {
            id: "TS-2025-03",
            type: "supporting",
            attachment: { content, mimeCode: "application/pdf", filename: "timesheet.pdf" },
          },
        ],
      }),
      Profile.EN16931,
    );
    expect(xml).toContain(
      `>${Buffer.from(content).toString("base64")}</ram:AttachmentBinaryObject>`,
    );
  });

  it("writes several documents in input order", () => {
    const xml = buildXml(
      createEn16931Input({
        references: [
          { id: "DOC-A", type: "supporting" },
          { id: "PO-001", type: "order" },
          { id: "DOC-B", type: "supporting", uri: "https://example.com/b" },
          timesheet,
        ],
      }),
      Profile.EN16931,
    );
    const ids = [
      ...xml.matchAll(/<ram:AdditionalReferencedDocument><ram:IssuerAssignedID>([^<]+)</g),
    ].map((m) => m[1]);
    expect(ids).toEqual(["DOC-A", "DOC-B", "TS-2025-03"]);
  });

  it("writes supporting documents in XSD sequence between contract and project (#23)", () => {
    const xml = buildXml(
      createEn16931Input({
        references: [
          { id: "PRJ-42", type: "project" },
          { id: "DOC-1", type: "supporting" },
          { id: "CT-002", type: "contract" },
          { id: "PO-001", type: "order" },
          { id: "SO-003", type: "seller-order" },
        ],
      }),
      Profile.EN16931,
    );
    const positions = [
      "SellerOrderReferencedDocument",
      "BuyerOrderReferencedDocument",
      "ContractReferencedDocument",
      "AdditionalReferencedDocument",
      "SpecifiedProcuringProject",
    ].map((el) => xml.indexOf(`<ram:${el}>`));
    expect(positions.every((p) => p >= 0)).toBe(true);
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
  });

  it.each([
    ["BASIC_WL", Profile.BASIC_WL, createBasicWlInput],
    ["BASIC", Profile.BASIC, createBasicInput],
  ] as const)("drops supporting documents at %s", (_name, profile, create) => {
    const xml = buildXml(
      create({ references: [timesheet, { id: "PO-001", type: "order" }] }),
      profile,
    );
    expect(xml).not.toContain("AdditionalReferencedDocument");
    expect(xml).not.toContain("TS-2025-03");
    expect(xml).toContain("<ram:IssuerAssignedID>PO-001</ram:IssuerAssignedID>");
  });

  it("writes supporting documents in XRechnung", () => {
    const xml = buildXml(
      createXRechnungInput({ references: [timesheet] }),
      Profile.EN16931,
      Flavor.XRECHNUNG,
    );
    expect(xml).toContain(
      `<ram:AdditionalReferencedDocument><ram:IssuerAssignedID>TS-2025-03</ram:IssuerAssignedID><ram:TypeCode>916</ram:TypeCode><ram:Name>Timesheet March</ram:Name><ram:AttachmentBinaryObject mimeCode="text/csv" filename="timesheet.csv">${csvBase64}</ram:AttachmentBinaryObject></ram:AdditionalReferencedDocument>`,
    );
  });

  it("writes the document date at EXTENDED only, after the attachment", () => {
    const dated = { ...timesheet, issueDate: "2025-03-31" };
    const date =
      '<ram:FormattedIssueDateTime><qdt:DateTimeString format="102">20250331</qdt:DateTimeString></ram:FormattedIssueDateTime>';
    const ext = buildXml(createExtendedInput({ references: [dated] }), Profile.EXTENDED);
    expect(ext).toContain(
      `</ram:AttachmentBinaryObject>${date}</ram:AdditionalReferencedDocument>`,
    );
    const en = buildXml(createEn16931Input({ references: [dated] }), Profile.EN16931);
    expect(en).not.toContain("FormattedIssueDateTime");
  });
});

describe("Invoice line period (BG-26)", () => {
  // BT-134 / BT-135 sit in the line's SpecifiedLineTradeSettlement, right after
  // ApplicableTradeTax (LineTradeSettlementType in the BASIC, EN16931 and
  // EXTENDED XSDs). Lines are written from BASIC, so MINIMUM and BASIC WL have
  // nowhere to put it.
  const period = { startDate: "2025-01-01", endDate: "2025-01-31" };
  const startEl =
    '<ram:StartDateTime><udt:DateTimeString format="102">20250101</udt:DateTimeString></ram:StartDateTime>';
  const endEl =
    '<ram:EndDateTime><udt:DateTimeString format="102">20250131</udt:DateTimeString></ram:EndDateTime>';
  const vatEl =
    "<ram:ApplicableTradeTax><ram:TypeCode>VAT</ram:TypeCode><ram:CategoryCode>S</ram:CategoryCode><ram:RateApplicablePercent>19</ram:RateApplicablePercent></ram:ApplicableTradeTax>";
  const withPeriod = (
    input: FacturXInvoiceInput,
    billingPeriod: BillingPeriodInput,
  ): FacturXInvoiceInput => ({
    ...input,
    lines: input.lines!.map((line, i) => (i === 0 ? { ...line, billingPeriod } : line)),
  });

  it.each([
    ["BASIC", Profile.BASIC, createBasicInput],
    ["EN16931", Profile.EN16931, createEn16931Input],
    ["EXTENDED", Profile.EXTENDED, createExtendedInput],
  ] as const)("%s writes it after ApplicableTradeTax", (_name, profile, create) => {
    const xml = buildXml(withPeriod(create(), period), profile);
    expect(xml).toContain(
      `<ram:SpecifiedLineTradeSettlement>${vatEl}<ram:BillingSpecifiedPeriod>${startEl}${endEl}</ram:BillingSpecifiedPeriod><ram:SpecifiedTradeSettlementLineMonetarySummation>`,
    );
    expect(xml.match(/<ram:BillingSpecifiedPeriod>/g)).toHaveLength(1);
  });

  it("writes a start date only", () => {
    const xml = buildXml(
      withPeriod(createEn16931Input(), { startDate: "2025-01-01" }),
      Profile.EN16931,
    );
    expect(xml).toContain(`<ram:BillingSpecifiedPeriod>${startEl}</ram:BillingSpecifiedPeriod>`);
  });

  it("writes an end date only", () => {
    const xml = buildXml(
      withPeriod(createEn16931Input(), { endDate: "2025-01-31" }),
      Profile.EN16931,
    );
    expect(xml).toContain(`<ram:BillingSpecifiedPeriod>${endEl}</ram:BillingSpecifiedPeriod>`);
  });

  it("leaves out a period with neither date (BR-CO-20)", () => {
    const xml = buildXml(withPeriod(createEn16931Input(), {}), Profile.EN16931);
    expect(xml).not.toContain("<ram:BillingSpecifiedPeriod>");
  });

  it("sits next to the invoice period without replacing it", () => {
    const xml = buildXml(
      withPeriod(
        createEn16931Input({ billingPeriod: { startDate: "2025-01-01", endDate: "2025-03-31" } }),
        period,
      ),
      Profile.EN16931,
    );
    expect(xml.match(/<ram:BillingSpecifiedPeriod>/g)).toHaveLength(2);
    expect(xml).toContain(
      `<ram:BillingSpecifiedPeriod>${startEl}<ram:EndDateTime><udt:DateTimeString format="102">20250331</udt:DateTimeString></ram:EndDateTime></ram:BillingSpecifiedPeriod>`,
    );
  });

  // A period on every line states the date of supply (BR-FX-EN-04), so the
  // issue date is not invented as the delivery date next to it.
  it("does not invent a delivery date when every line has a period", () => {
    const base = createEn16931Input({ delivery: undefined, billingPeriod: undefined });
    const input = {
      ...base,
      lines: base.lines!.map((line) => ({ ...line, billingPeriod: period })),
    };
    const xml = buildXml(input, Profile.EN16931);
    expect(xml).not.toContain("<ram:ActualDeliverySupplyChainEvent>");
  });

  it("keeps the issue date fallback when a line has no period", () => {
    const input = withPeriod(
      createEn16931Input({ delivery: undefined, billingPeriod: undefined }),
      period,
    );
    expect(input.lines!.length).toBeGreaterThan(1);
    const xml = buildXml(input, Profile.EN16931);
    expect(xml).toContain("<ram:ActualDeliverySupplyChainEvent>");
  });
});
