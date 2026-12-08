import assert from "node:assert/strict";
import { it } from "node:test";
import { parseCsv } from "@/services/importacao/csvParser";
import { parseOfx } from "@/services/importacao/ofxParser";
import { boundedBody } from "@/lib/boundedBody";

it("importação rejeita valores não finitos e datas impossíveis sem ignorar linhas", () => {
  for (const row of ["2026-02-28;Teste;Infinity", "2026-02-31;Teste;10", "2026-01-01;Teste;1e309", "2026-01-01;Teste;0.001", "2026-01-01;Teste;10;ERRO"]) {
    assert.throws(() => parseCsv("data;descricao;valor;tipo\n" + row));
  }
  assert.throws(() => parseOfx("<STMTTRN><DTPOSTED>20260231<TRNAMT>10<MEMO>Teste</STMTTRN>"));
  assert.throws(() => parseOfx("<STMTTRN><DTPOSTED>20260228<TRNAMT>Infinity<MEMO>Teste</STMTTRN>"));
});

it("CSV preserva aspas, separadores e controle legítimo", () => {
  const rows = parseCsv('data;descricao;valor;tipo\n28/02/2026;"Loja; produto ""A""";12,50;DESPESA');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].descricao, 'Loja; produto "A"');
  assert.equal(rows[0].valor, 12.5);
});

it("OFX recusa várias contas e preserva a identidade da conta única", () => {
  const transaction = "<STMTTRN><DTPOSTED>20260228<TRNAMT>10<FITID>same-id<MEMO>Teste</STMTTRN>";
  assert.throws(() => parseOfx(`<OFX><STMTRS><ACCTID>one${transaction}</STMTRS><STMTRS><ACCTID>two${transaction}</STMTRS></OFX>`), /por conta/);
  const one = parseOfx(`<OFX><STMTRS><ACCTID>one${transaction}</STMTRS></OFX>`);
  const two = parseOfx(`<OFX><STMTRS><ACCTID>two${transaction}</STMTRS></OFX>`);
  assert.notEqual(one[0].origemId, two[0].origemId);
});

it("corpo limitado considera bytes UTF-8 mesmo sem Content-Length", async () => {
  assert.equal(new TextDecoder().decode(await boundedBody(new Request("http://localhost", { method: "POST", body: "é" }), 2)), "é");
  await assert.rejects(boundedBody(new Request("http://localhost", { method: "POST", body: "éé" }), 3), /grande/);
  await assert.rejects(boundedBody(new Request("http://localhost", { method: "POST", body: "x", headers: { "content-length": "1000" } }), 10), /grande/);
});
