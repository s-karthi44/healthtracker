import { describe, it, expect } from "vitest";
import { DatabaseSync } from "node:sqlite";

describe("runtime smoke check", () => {
  it("supports node:sqlite in-memory execution", () => {
    const db = new DatabaseSync(":memory:");
    db.exec("CREATE TABLE check_tbl (id INTEGER PRIMARY KEY, label TEXT);");
    db.prepare("INSERT INTO check_tbl (label) VALUES (?)").run("pulselift");
    const row = db.prepare("SELECT label FROM check_tbl WHERE id = 1").get() as { label: string };
    expect(row.label).toBe("pulselift");
    db.close();
  });
});
