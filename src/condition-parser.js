const OPERATORS = [
  ["ISNOTEMPTY", "is not empty"],
  ["ISEMPTY", "is empty"],
  ["STARTSWITH", "starts with"],
  ["ENDSWITH", "ends with"],
  ["NOTLIKE", "does not contain"],
  ["LIKE", "contains"],
  ["NOTIN", "is not one of"],
  ["IN", "is one of"],
  ["BETWEEN", "between"],
  ["!=", "!="],
  [">=", ">="],
  ["<=", "<="],
  ["=", "="],
  [">", ">"],
  ["<", "<"],
];

export function parseCondition(raw, variableById) {
  if (!raw) return [];

  return raw
    .split("^")
    .filter((part) => part && part !== "EQ" && !part.startsWith("ORDERBY"))
    .map((part) => {
      let joiner = "AND";
      let clause = part;

      if (clause.startsWith("OR")) {
        joiner = "OR";
        clause = clause.slice(2);
      } else if (clause.startsWith("NQ")) {
        joiner = "OR";
        clause = clause.slice(2);
      }

      const ioMatch = clause.match(/^IO:([0-9a-f]{32})(.*)$/i);
      const variable = ioMatch ? variableById.get(ioMatch[1]) : null;
      const rest = ioMatch ? ioMatch[2] : clause;
      const operator = OPERATORS.find(([token]) => rest.startsWith(token));

      if (!operator) {
        return { joiner, field: variable?.name || clause, operator: "", value: "" };
      }

      const [token, label] = operator;
      let value = rest.slice(token.length);
      if (token === "BETWEEN") value = value.replace("@", " and ");
      if (token === "IN" || token === "NOTIN") value = value.split(",").join(", ");

      return {
        joiner,
        field:
          variable?.name ||
          (ioMatch
            ? `IO:${ioMatch[1].slice(0, 8)}...`
            : clause.slice(0, clause.length - rest.length)),
        label: variable?.question_text || "",
        operator: label,
        value,
      };
    });
}
