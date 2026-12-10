# Feature: Cancel Pro subscription from Profile

<!-- evidence: apps/web/src/components/Profile/UserDetails.vue, Dialogs/CancelSubscriptionDialog.vue, payments/checkoutClient.ts -->

Cancel/resume POSTs are intercepted with page.route; the stub applies the provider-side effect by sending the signed webhook Dodo would send. Dodo is never reached.

## Scenario: Pro user cancels from Profile and keeps Pro until period end @critical

- Given a Pro user on /profile?tab=user (row reads "Renews on <date>")
- When they click "Cancel subscription" and confirm in the dialog
- Then the dialog names the end date, the row reads "Pro ends on <date>" with "Keep Pro", and the API still reports plan pro with cancelAtPeriodEnd true

## Scenario: Keep Pro reverses cancellation @high

- Given a Pro user whose cancellation is pending
- When they click "Keep Pro"
- Then the row returns to "Renews on <date>" and the API reports cancelAtPeriodEnd false

## Scenario: provider failure leaves state unchanged @high

- Given a Pro user and a cancel request that fails with 502
- When they confirm cancellation
- Then the dialog stays open, a failure toast shows, the row still reads "Renews on", and the API state is unchanged

## Scenario: free user sees no cancel control @medium

- Given a free user on /profile?tab=user
- Then no Pro status row and no "Cancel subscription" control exist

## Scenario: cancelled state survives reload and a later subscription.expired webhook returns the user to free @high

- Given a Pro user who cancelled
- When the page reloads, the row still reads "Pro ends on <date>"
- When a signed subscription.expired webhook arrives, the API reports plan free and, after reload, the Pro row and cancel control are gone
