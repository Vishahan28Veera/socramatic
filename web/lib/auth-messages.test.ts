import assert from "node:assert/strict";
import { test } from "node:test";
import { signInErrorMessage } from "./auth-messages.ts";

test("maps the rate-limit error to the plain-words message", () => {
  assert.equal(signInErrorMessage({ status: 429, code: "over_email_send_rate_limit" }), "Too many attempts. Wait a minute and try again.");
  assert.equal(signInErrorMessage({ code: "over_request_rate_limit", message: "x" }), "Too many attempts. Wait a minute and try again.");
});

test("maps a network failure to a connection message", () => {
  assert.equal(signInErrorMessage({ message: "Failed to fetch" }), "Could not reach the sign-in service. Check your connection and try again.");
});

test("maps wrong credentials to a plain message", () => {
  assert.equal(signInErrorMessage({ status: 400, code: "invalid_credentials", message: "Invalid login credentials" }), "Wrong email or password.");
});

test("maps an existing account to a sign-in prompt, for both Supabase codes", () => {
  const msg = "That email already has an account. Sign in instead.";
  assert.equal(signInErrorMessage({ status: 422, code: "user_already_exists" }), msg);
  assert.equal(signInErrorMessage({ status: 422, code: "email_exists" }), msg);
});

test("maps a weak password to the length rule", () => {
  assert.equal(signInErrorMessage({ status: 422, code: "weak_password", message: "Password should be at least 6 characters." }), "Use a password of at least 6 characters.");
});

test("falls back to a generic message for anything else", () => {
  assert.equal(signInErrorMessage({ status: 500, code: "unexpected_failure", message: "Database error saving new user" }), "Could not sign you in. Check your details and try again.");
  assert.equal(signInErrorMessage(undefined), "Could not sign you in. Check your details and try again.");
});
