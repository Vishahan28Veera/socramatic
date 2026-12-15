import assert from "node:assert/strict";
import { test } from "node:test";
import { isEmail } from "./email.ts";

test("accepts email addresses in any case, including gmail", () => {
  for (const e of ["ben@gmail.com", "Ana.Student@KCT.AC.IN", "  ben@kct.ac.in ", "x+tag@Mail.Example.org"]) assert.equal(isEmail(e), true, e);
});

test("rejects addresses that are not one local part, one @ and a dotted domain", () => {
  for (const e of ["a", "a@", "@b.com", "a@b", "a b@c.com", "a@@b.com", "a@.b", "a@b.", ""]) assert.equal(isEmail(e), false, e);
});
