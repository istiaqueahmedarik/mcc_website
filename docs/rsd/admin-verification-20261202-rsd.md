# Account verification and queue email

The admin dashboard currently reloads every queue after a provider decision. New applicants also need separate decisions for their MCC account and judge handles, and admins have no configurable destination for new-request emails.

## Acceptance criteria

- MCC signup requires a Codeforces handle and a VJudge username. The browser and the API validate both. The API checks for handles already verified on another account. An admin reviews the MIST ID card and the two provider profiles together. One approval grants the account and verifies both submitted handles in the same transaction.
- Existing pending signups remain reviewable. Existing members can continue submitting Codeforces or VJudge updates. Old admin queue links lead to the corresponding dashboard tab. Profile update decisions retain the account and its existing verification flags.
- Admins can save one shared recipient under **Email settings** or clear the field to disable notifications. New signups, profile reviews, and standalone provider requests generate emails after their database changes commit. Mail failures can be retried independently of the request. Email includes a dashboard link and the type of review.
- Admin decisions update the affected queue in place. A stale decision cannot approve a different handle or a changed signup. An unsuccessful action retains the row and gives the admin a way to retry or review fresh data.
- Verify against disposable PostgreSQL and synthetic browser accounts. Document the ordered migration and local start commands.

The review uses the provider profile links and the club's existing manual verification process. Pending signup handles stay private until approval. Existing provider flags and memberships require no backfill.
