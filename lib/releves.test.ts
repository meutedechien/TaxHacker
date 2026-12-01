import { describe, expect, it } from "vitest"
import { date, empreintes, lireReleve, nombre } from "./releves"

const jour = (d: Date) => d.toISOString().slice(0, 10)

describe("relevés bancaires", () => {
  it("lit les nombres suisses, européens et anglais", () => {
    expect(nombre("1'234.50")).toBe(1234.5)
    expect(nombre("1.234,50")).toBe(1234.5)
    expect(nombre("-12,5")).toBe(-12.5)
    expect(nombre("1,234.56")).toBe(1234.56)
    expect(nombre("")).toBeNull()
  })
  it("lit les dates", () => {
    expect(jour(date("31.01.2026")!)).toBe("2026-01-31")
    expect(jour(date("2026-01-31 14:02:11")!)).toBe("2026-01-31")
    expect(jour(date("05-02-2026")!)).toBe("2026-02-05")
    expect(date("Total")).toBeNull()
  })
  it("CSV PostFinance : en-tête après des lignes d'infos, crédit/débit séparés", () => {
    const csv = [
      "Date de début:;01.01.2026",
      "Date de fin:;31.01.2026",
      "Compte:;CH12 0900 0000 1234 5678 9",
      "Monnaie:;CHF",
      "",
      "Date;Type de transaction;Avis;Montant au crédit en CHF;Montant au débit en CHF;Valeur;Solde en CHF",
      '12.01.2026;Achat;"ACHAT/SERVICE DU 11.01.2026 CARTE N° XXXX1978 JUMBO VEVEY";;63.05;12.01.2026;1\'200.00',
      "15.01.2026;Crédit;VILLE DE VEVEY SUBVENTION;1500.00;;15.01.2026;2'700.00",
      "Disclaimer:;Ceci n'est pas un relevé officiel",
    ].join("\n")
    const l = lireReleve(Buffer.from(csv))
    expect(l).toHaveLength(2)
    expect(l[0]).toMatchObject({ montant: -6305, devise: "CHF" })
    expect(l[0].libelle).toContain("JUMBO")
    expect(l[1].montant).toBe(150000)
  })
  it("CSV Revolut : frais déduits, transactions non terminées ignorées", () => {
    const csv = [
      "Type,Product,Started Date,Completed Date,Description,Amount,Fee,Currency,State,Balance",
      "CARD_PAYMENT,Current,2026-02-01 10:00:00,2026-02-02 09:00:00,Galaxus,-49.90,0.50,CHF,COMPLETED,100.00",
      "CARD_PAYMENT,Current,2026-02-03 10:00:00,,Migros,-12.00,0.00,CHF,PENDING,88.00",
      "TOPUP,Current,2026-02-04 10:00:00,2026-02-04 10:00:00,Recharge,200.00,0.00,EUR,COMPLETED,288.00",
    ].join("\n")
    const l = lireReleve(Buffer.from(csv))
    expect(l).toHaveLength(2)
    expect(l[0]).toMatchObject({ montant: -5040, libelle: "Galaxus" })
    expect(jour(l[0].date)).toBe("2026-02-02")
    expect(l[1]).toMatchObject({ montant: 20000, devise: "EUR" })
  })
  it("camt.053", () => {
    const xml = `<?xml version="1.0"?><Document xmlns="urn:iso:std:iso:20022:tech:xsd:camt.053.001.04"><BkToCstmrStmt><Stmt>
      <Ntry><Amt Ccy="CHF">63.05</Amt><CdtDbtInd>DBIT</CdtDbtInd><BookgDt><Dt>2026-01-12</Dt></BookgDt>
        <AcctSvcrRef>REF1</AcctSvcrRef><AddtlNtryInf>ACHAT JUMBO VEVEY</AddtlNtryInf></Ntry>
      <Ntry><Amt Ccy="CHF">1500.00</Amt><CdtDbtInd>CRDT</CdtDbtInd><BookgDt><Dt>2026-01-15</Dt></BookgDt>
        <NtryDtls><TxDtls><RltdPties><Dbtr><Nm>Ville de Vevey &amp; Co</Nm></Dbtr></RltdPties><RmtInf><Ustrd>Subvention 2026</Ustrd></RmtInf></TxDtls></NtryDtls></Ntry>
    </Stmt></BkToCstmrStmt></Document>`
    const l = lireReleve(Buffer.from(xml))
    expect(l).toHaveLength(2)
    expect(l[0]).toMatchObject({ montant: -6305, reference: "REF1", libelle: "ACHAT JUMBO VEVEY" })
    expect(l[1].montant).toBe(150000)
    expect(l[1].libelle).toBe("Ville de Vevey & Co · Subvention 2026")
  })
  it("empreintes : stables, et deux lignes identiques restent distinctes", () => {
    const l = lireReleve(Buffer.from("Date;Montant;Texte\n01.01.2026;-5.00;Café\n01.01.2026;-5.00;Café"))
    const [a, b] = empreintes("PostFinance", l)
    expect(a).not.toBe(b)
    expect(empreintes("PostFinance", l)).toEqual([a, b])
    expect(empreintes("Revolut", l)[0]).not.toBe(a)
  })
})
