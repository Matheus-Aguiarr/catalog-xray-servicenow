import assert from "node:assert/strict";
import test from "node:test";
import { parseCondition } from "../src/condition-parser.js";

const nameId = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
const ageId = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
const variables = new Map([
  [nameId, { sys_id: nameId, name: "nome", question_text: "Nome" }],
  [ageId, { sys_id: ageId, name: "idade", question_text: "Idade" }],
]);

test("parses a readable ISNOTEMPTY condition", () => {
  assert.deepEqual(parseCondition(`IO:${nameId}ISNOTEMPTY^EQ`, variables), [
    {
      joiner: "AND",
      field: "nome",
      label: "Nome",
      operator: "is not empty",
      value: "",
    },
  ]);
});

test("parses AND, OR, IN and BETWEEN clauses", () => {
  const clauses = parseCondition(
    `IO:${ageId}>=18^ORIO:${ageId}IN16,17^IO:${ageId}BETWEEN18@65^ORDERBYidade`,
    variables,
  );

  assert.deepEqual(
    clauses.map(({ joiner, field, operator, value }) => ({ joiner, field, operator, value })),
    [
      { joiner: "AND", field: "idade", operator: ">=", value: "18" },
      { joiner: "OR", field: "idade", operator: "is one of", value: "16, 17" },
      { joiner: "AND", field: "idade", operator: "between", value: "18 and 65" },
    ],
  );
});

test("keeps an unknown variable identifiable without inventing its name", () => {
  const unknownId = "cccccccccccccccccccccccccccccccc";
  assert.equal(parseCondition(`IO:${unknownId}=sim`, variables)[0].field, "IO:cccccccc...");
});

test("returns no clauses for an empty condition", () => {
  assert.deepEqual(parseCondition("", variables), []);
  assert.deepEqual(parseCondition(null, variables), []);
});
