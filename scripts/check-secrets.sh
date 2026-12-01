#!/bin/sh
# Blocks a commit that would save a secret key (security audit 2026-12-02).
# Installed as .git/hooks/pre-commit. Checks only the lines being added.
# A false alarm: commit with --no-verify after checking by hand.

bad_files=$(git diff --cached --name-only --diff-filter=ACMR | grep -E '(^|/)\.env($|\.)|\.(p8|p12|pem|key|jks|mobileprovision)$')
if [ -n "$bad_files" ]; then
  echo "Commit blocked: this file holds secrets and must never be saved in git:"
  echo "$bad_files"
  exit 1
fi

# Supabase secret key, Anthropic key, service-role JWT, Resend, Stripe live, AWS, Google, private keys.
pattern='sb_secret_[A-Za-z0-9_-]{10,}|sk-ant-[A-Za-z0-9_-]{10,}|eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]*c2VydmljZV9yb2xl|re_[A-Za-z0-9]{8,}_[A-Za-z0-9]{16,}|(sk|rk)_live_[A-Za-z0-9]{10,}|AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{35}|-----BEGIN ([A-Z]+ )?PRIVATE KEY-----'
found=$(git diff --cached -U0 --diff-filter=ACMR | grep '^+' | grep -v '^+++' | grep -En "$pattern")
if [ -n "$found" ]; then
  echo "Commit blocked: a secret key seems to be in the lines you are saving:"
  echo "$found" | sed -E 's/(sb_secret_|sk-ant-|re_|sk_live_|rk_live_|AKIA|AIza)[A-Za-z0-9_-]{4}[A-Za-z0-9_-]*/\1****/g' | cut -c1-160
  echo "Remove it (keep keys in .env files or Supabase secrets), then commit again."
  exit 1
fi
exit 0
