# Stamilevo: Finance
*Your money, in balance.*
A private, local-first mobile web app for expenses, income, accounts, recurring bills and pay-cycle budgeting.

## Run
No account or build tooling required. Use a static HTTP server; do not open index.html directly, because the app uses ES modules.
```sh
python3 -m http.server 4173
```
Open the local server in a browser. The app is also available at https://salimek.github.io/Stamilevo-Finance/. If installed as a home-screen app from an HTTPS origin, the application shell can work offline. Records are stored in the browser/device, not the repository. Export and verify regular backups. A new device or cleared browser data needs a restore.

## Legal documents
The dedicated License & Legal screen provides the full terms, an offline PDF reader and a local acknowledgement receipt. The canonical documents are in legal/ and the generated package is assets/Stamilevo-Finance-Legal-Package.pdf. To regenerate it, run python scripts/build-legal.py with reportlab, pymupdf and Pillow installed. Existing version 1.0 acknowledgements remain valid. JSON backups now include the selected dataset and privacy/reminder preferences; local licence receipt copies are exported as reference, never imported as a new acceptance. Earlier record-only version 1 backups still restore. Damaged preferences can be recovered separately without changing either ledger.

## Scope
The app records actual transactions entered by the user; no bank access or automatic bank confirmation is claimed. Automatic recurring charges appear as scheduled and require verification. Transferred principal is excluded from spending and income. Historical USD/LBP exchange values are fixed per posting. Demo mode is isolated from real data. No real personal financial data is in the source.

The internal storage keys, backup format identifier, reminder event UIDs and service-worker cache family deliberately retain compatibility with earlier releases. App name changes do not change existing ledger records, license acknowledgements or backup validity. Home-screen shortcuts for the former repository URL should be replaced after confirming the new URL works.

Tests: `npm test` (Node.js 20+). Third-party typography is bundled under respective SIL Open Font Licenses in fonts/. All other application code and original design are proprietary, copyright Salim El Khoury.

### Reconcile an already recorded bill payment
When a recorded expense exactly matches a nearby scheduled bill, Finance offers to link it during entry. When marking a bill paid or verifying an automatic charge, choose **Use existing expense** if the debit was already entered. A likely match is suggested, never automatically assumed. A confirmed link preserves the actual transaction and clears the reservation without posting another debit. Unlinking restores the reservation and keeps the debit; deleting the linked expense restores the reservation and removes the debit. Unverified bills remain conservatively reserved.

The Home eye temporarily hides or reveals financial amounts across viewing screens. It does not change your Standard/Private launch preference, encrypt your data, or alter any financial record. Existing prefilled transaction amounts are revealed only by an explicit edit action while Private.

Quick entry: tap the category card for its transactions and budget details, or its flat + to record an expense with the category preselected. The central Add opens the six configurable favourites and every other active category; the category region scrolls while income and transfer remain available at the bottom. Favourites are stored with the selected dataset and JSON backup.

Reimbursements: mark Reimbursable while recording an expense and enter the expected USD-equivalent amount. More → Reimbursements lists outstanding and settled claims. Record actual receipts against the original expense, selecting the actual receiving account, amount, currency, payer and date. This preserves the original payment and credits the receiving account only once; receipts are not earned income. Adjust the expected amount on the original expense if the final payment differs. Both expected amounts and linked credits are included in backups/CSV.

Split transactions: save one account movement with category/subcategory allocations that exactly equal the transaction amount. The category totals and reports use the individual allocations; account history retains one entry. Linked refunds and reimbursements of split expenses can be allocated to the original categories. Settings → Transaction entry lets you choose a default account. Payees are searchable, with recent category-specific shortcuts; Save & add another creates a fresh entry, and Use as new transaction copies saved details without copying linked payments or reimbursement status.

Financial insights (More): Quick Summary shows actual day, week, calendar month, payday cycle, year and all-time totals together, with exact-date drill-down. Financial Trends compares up to 12 periods, including historical flexible-budget limits only when they were explicitly recorded. Lookback supports custom dates, category/subcategory, payee, account, tag and user-defined spending classifications. Actual refunds and reimbursements reduce spending once; transfers are not income or expense. Historical totals use saved transaction rates.

Cash-flow forecast is a separate scenario, never a bank payment or posted transaction. It starts from recorded account balances, includes unpaid scheduled bills and installments, and can estimate expected income and flexible spending. Choose a receiving account only when known, and use an explicit scenario exchange rate. Future assumptions are marked separately from actuals. Unknown amounts are not represented as zero. All four views honour the application's Private display mode.

Saving a flexible budget explicitly also preserves its current payday-cycle limits for historical comparison; missing historical budgets are not reconstructed. Reset Demo only if you want the updated fictional full-year example (existing personal and demo records are not overwritten by the update).

More → **Payee Manager** and **Category Manager** are the dedicated lists for creating and editing payees, categories and subcategories. Their lifetime totals use posted ledger entries, including linked returns, rather than forecast amounts. Removed payees may remain in historical reports; removing a suggestion never deletes a transaction.

Dashboards include four matching breakdowns by expense category, expense subcategory, payee, and income category. Each donut and its exact-value list uses the selected period and recorded exchange rates; zero-value groups are omitted. Spending charts use gross posted expenses, with refunds and reimbursements shown separately in the overview. Existing demo datasets are preserved when updating; Settings → Demo data → Reset demo data loads the latest expanded fictional dataset.

Settings → Currency Manager lists USD (reporting base), LBP and EUR and lets you add supported ISO currencies. Enter each rate as currency units per USD. Missing rates are never invented; no account is created automatically. Historical transactions retain their actual saved rates (including explicit separate rates when crossing two non-USD currencies). Existing USD and whole-pound LBP records and backups are compatible; currency precision follows the supported ISO unit definitions. Cash tender/change continues to support its original USD-to-LBP workflow.

### Build 34 — Financial insights by need
More groups financial tools under Where do I stand?, Where is my money going?, and What’s coming?. Financial health covers book-value net worth, native account history and savings performance. Trends ranks spending changes and compares the corresponding prior-year period. Forecast includes recurring commitments across 30 days and 12 months, overdue items and installment balances. Detailed Reports chart the selected filtered breakdown, with signed credit rows handled separately. Budget remains the dedicated place to manage the plan.

### Build 35 — Mobile layout correction
The optional transaction Tags search field and Add button now fit within their card at all tested phone widths, with no collapsed input or overflowing action. No ledger or data changes.

### Build 36 — Native date controls
- Constrain native date inputs in all forms; retain native date pickers and align account/date fields.

### Build 37 — Home label readability
Approved typography option 6: larger bold navy account names with up to two lines, larger spending-category and bill names, responsive sizing on smaller phones. Existing cards, colours and financial logic unchanged.

### Build 38 — Currency confirmation
Before saving a new or amount/currency-edited expense, income or refund worth at least USD 10,000 (using its actual exchange rate), confirm the selected currency. Cancel preserves the unsaved entry; confirming retains the selected currency and proceeds through existing validation. Ordinary LBP entries are unaffected. Transfers and balance adjustments retain their existing workflow.

### Build 39 — Master and category account defaults
Settings retains the master account default. Spending and income Category Manager editors can inherit it or override it with an active account. New transactions and new recurring-bill drafts use the applicable default; explicit account choices take precedence. Existing recorded transactions and recurring schedules are never rewritten. Unavailable accounts fall back to the master or first active account.

### Build 40 — Roomier account circles
Larger homepage account circles (about 12% on tall phones), bold names with comfortable wrapping, long native currency balances wrap in the circles, and compact spacing maintains the existing iOS header inset. Includes Build 38 currency confirmation and Build 39 account default controls.

### Build 41 — Account detail and ledger design
A shallower balance card, clearer icon-led Add transaction and Transfer actions, compact edit/adjust/verify buttons, category-colored ledger icons, category-first rows with payees and subcategories, and aligned native amounts and running balances. Ledger dating, transactions, verification and all actions remain unchanged.

### Build 42 — Integrated account card
The account name and type, current balance, opening balance, and lower-right verification status are in one deeper-tinted card. Red indicates unverified or stale; green indicates verified, with the last date and balance retained. Transfer uses a warm gold accent.

### Build 43 — Approved account colours
Azure blue and light Apricot Transfer are the selected design. All account circles, account list cards, detail cards and editor swatches use the same saved account colour, including legacy blue IDs. Category colours remain unchanged.

### Build 44 — Consistent action and amount colours
Transfer uses the approved Apricot fill, shared icon and border in account detail and Quick Add, with matching selected transaction-type state. Full transaction-adding actions share the navy treatment and plus icon. Classic red is used for expense and negative amounts, separately from error and warning labels.

### Build 45 — Light yellow Transfer and stronger ledger totals
Buttercream replaces Apricot for all Transfer action controls. IN and OUT labels share the weight of their adjacent amounts while retaining their distinct colours.

### Build 46 — Mobile account forms
The new transaction, account editor and balance adjustment screens consolidate rows and preserve readable controls, with optional expanded forms allowed to scroll. Transfer keeps Buttercream with the same navy text and arrow colour as the other actions.

### Build 47 — Balanced account screen spacing
Account screens reserve clear top status-bar space and distribute controls through the available viewport. Verification keeps transaction checks in a scrollable area; expanded forms remain scrollable.


### Build 48 — Shared mobile layout contract
For Stamilevo apps, design on Salim’s iPhone Pro Max (430 × 932 CSS px) with both iOS standalone viewport models: full-screen with exposed safe-area insets and system-inset content with zero reported insets. Every full-page content root uses the same top anchor, the safe-area inset plus 26px (5px minimum inset). Do not impose an additional notch-height floor or stack top paddings. Keep the same theme background from status region through the bottom safe area, readable controls, and balanced natural spacing; ordinary forms fit on the reference screen, and expanded forms and long lists scroll without clipping. Verify the actual header position, first and last controls, natural bottom fill, and horizontal bounds on both viewport models before publishing; avoid reducing all fonts or scaling the entire page. The verification transaction list uses the available remaining space and scrolls independently.

Optional browser regression: run the local server and `python scripts/mobile-layout-check.py` with Python Playwright and Chromium installed. It checks 24 routes and the verification screen in three safe-area scenarios and uses isolated demo records.

### Build 49 — unified transaction entry
Expense, income and refund share the same transaction header, three type tabs, and stable amount/category/payee/subcategory/account/date anchors. Transfers retain their dedicated entry action. Notes, tags, receipt attachments and the full subcategory chooser use small dialogs; all selected/filled controls use the soft gold highlight without redundant checkmarks. The selected subcategory leads the quick chips. Expense splits, currency change, tip and reimbursement amounts are directly accessible. All existing allocations, ledger posting, receipt limits, linked refunds, recurring settings and editing actions remain intact. Expanded and historical forms may scroll deliberately rather than clip data.

### Build 50 — statement date readability
The recorded-balance card shows the full statement date on its own line in day–month–year format, without changing the selected date or verification logic.

### Build 51 — simple personal balance review
The verification screen lists transactions through the selected date with direct edit/delete and Add transaction. No individual checks or flags are required. Returning from entry preserves the selected statement date and comparison amount in memory; the recorded balance is recalculated. Matching the actual balance is required to verify, and verification never changes financial entries. Legacy check metadata remains compatible with existing backups.

### Build 52 — income and refund context
Income shows actual received in the selected pay cycle through the chosen date, the remaining expected income (if configured), and the last recorded receipt from the selected payer. Refund entry offers an optional searchable original-expense link and displays original, previous linked returns and remaining refundable amounts in USD equivalents. Selection preserves the current receipt amount, account, notes and tags; linked split returns use the original category allocations. Standalone refunds remain supported, and the existing ledger cap prevents over-refunds.

### Build 53 — consistent light yellow selection
All yellow action/selection fills share a lighter palette. Split payment, LBP change and reimbursement retain native accessible controls without visual checkbox glyphs; active rows and positive tip amounts use the same gold highlight. No posting rules or stored values change.

### Build 54 — restore gold and avoid iPhone input magnification
Restored Build 52 gold selection colours and buttercream Transfer. Native transaction inputs, including tip, expected reimbursement, date and account/category selections, use at least 16 CSS pixels to avoid Safari focus magnification without disabling user zoom.

### Build 55 — simpler reimbursement and recurring setup
The optional reimbursement amount can always be entered or cleared directly. Tapping Reimbursable fills the full entered expense in USD using its actual exchange rate; blank or zero means no expected reimbursement. The Recurring picker opens before completing the expense, and Save still validates every required transaction field. An installment first payment can be entered in the picker if no transaction amount is available.

### Build 56 — clear Recurring availability
Recurring is visibly greyed out until a positive valid amount, account, category and payee are present. Keypad changes update its enabled state immediately; selecting a category or payee redraws its state. Once active, the existing recurring setup behaves normally. Reimbursement autofill from Build 55 remains unchanged.

### Build 57 — unified transfer yellow
Transfer actions and selected yellow controls now share the exact same gold fill and border token.

### Build 58 — Recurring prerequisites
Only a positive valid transaction amount and expense category are required to open Recurring. Payee, subcategory and account selection do not gate the picker; normal transaction save validation remains in place.

### Build 59 — reimbursement toggle and consistent amount spacing
Tap Reimbursable to fill the full expense, tap again to clear the optional amount and restore the neutral row. Manual editing remains available and the placeholder is removed. Tip and reimbursement amount fields have matching vertical insets.

### Build 60 — recurring payment popup
The custom interval appears immediately after Frequency in both recurrence editors. The quick-entry popup places Recurrence type after Bill name beside the first due date, fits within the safe area, and keeps actions accessible with internal scrolling for unusually long installment forms. All editable controls remain at least 16px.

### Build 61 — clear transaction requirements
Both transaction save actions use the disabled grey state until amount and category are valid. Payee and subcategory are optional and a payee can be cleared. Account and date always default to valid selections and cannot be cleared; they remain editable. Recurring setup fields belong to the same draft, preventing the erroneous discard warning on save.

### Build 62 — tip input guard and visible validation
Tip included is greyed out until a positive expense amount exists; the Optional placeholder is removed. Excessive tip input is refused with an immediate message while the last valid tip is retained. If the expense is later reduced, the existing tip remains visible for correction, and Save gives a visible warning. Main transaction validation targets its own alert instead of the hidden Tags dialog.

### Build 63 — matching optional amount availability
Both Tip included and Reimbursable are greyed out and their inputs unavailable until the expense amount is positive. Reimbursement autofill and manual editing become available together; clearing the expense disables both controls again. Existing draft values are retained for review.

### Build 64 — stable transaction form and detail popups
The currency key opens a currency and exchange-rate dialog instead of cycling currencies and expanding the form. Split categories, split payments, LBP change and optional transfer fees use bounded dialogs with Done and Remove actions. Existing settings remain in the transaction draft, selected options are highlighted, and required missing popup fields reopen visibly on Save.

### Build 65 — staged split options
Split category, split payment, LBP change and transfer fee controls require a positive main amount. Opening a popup does not commit it: closing a new empty setup restores the original transaction, X cancels edits, and Done accepts only valid amounts and selections. Existing completed options remain highlighted and are removable explicitly.

### Build 66 — stable main category and account while editing splits
The transaction's original category and Account label remain in place behind an unconfirmed split dialog. The normal Recurring action and other controls remain unchanged until a valid split is accepted. Empty or cancelled dialogs leave the initial layout and values alone.

### Build 67 — precise duplicate warnings
Duplicate warnings now require the same date, amount, currency, transaction type, payment account(s), category/subcategory or split allocations, and payee. Different categories or dates no longer trigger a warning; intentional identical transactions can still be saved.

### Build 68 — remaining amount for category splits
Every allocation after the first has the same Use remaining amount shortcut as split payments. It fills the total transaction amount minus all other allocations, supports any number of rows, and never commits the split before confirmation.

### Build 69 — one remaining-amount action
Show Use remaining amount only in the final allocation or payment row. Adding/removing a row moves the single shortcut automatically. Both split editors unlock rows sequentially only after a valid positive prior allocation leaves money remaining.

### Build 70 — consistent split summaries
Confirmed category splits show Split categories and confirmed account splits show Split accounts, with no changing main label. Every payment account can be edited inside the split popup, including payment 1; cancelling preserves the original details. LBP cash change remains a separate, mutually exclusive payment method.

### Build 71 — Change received in any other currency
Change received replaces the LBP-only label. When the expense is entered in its paying account's currency, it offers any other-currency receiving account, prefills the pair rate when available, and records the actual source debit and receiving credit without inflating expenses or income. Existing USD/LBP entries and rates remain unchanged.

### Build 72 — rapid calculator taps
Calculator controls use touch-action: manipulation so quick repeated taps insert digits without triggering double-tap zoom. Normal page pinch-to-zoom remains enabled.

### Build 73 — transaction amount dashboard
Expenses, income and refunds use a large DM Sans amount, a matching currency symbol and smaller decimal digits. The existing editable calculator retains exact input and arithmetic. Expenses with a configured category budget show the amount already spent, the limit and a progress ring; no budget is invented for uncapped categories, split categories or private mode.

### Build 74 — unified amount typography and mobile edit layout

- Transfer uses the same calculator amount rendering as transactions, including equal currency symbol size and smaller decimal digits. Recorded balances, net worth and Home available-to-spend use the same DM Sans monetary typography.
- Existing transaction actions fit into two rows, with the favourite star in the title bar; the background continues below the viewport during longer forms.

### Build 75 — balanced edit layouts

- Share available vertical space around edit transaction controls, distribute account fields through the card, and evenly space the adjustment editor. The continuous document gradient retains the blue status area and pale bottom on long screens.

### Build 76 — distinct category allocations and shared inline keypad
- Every selected split category disappears from the other allocation selectors, including three or more rows. A removed or changed category becomes available again; duplicate submissions are rejected without changing existing ledger records.
- Tip and Reimbursable amounts use the existing calculator on the same screen. Done returns the keypad to the transaction amount without saving, and the iOS numeric keyboard no longer covers the app keypad.

### Build 77 — Classic Champagne Polished

Option 45 applies the selected warm, sculpted Champagne Pearl surfaces and metallic selection/action finish across Home, entry, popups, accounts, Settings, management and reporting. Category tiles are separated. Charts retain their actual data and semantic series colours, with sculpted tracks, reflective segmented bars and raised chart surfaces. The previous blue Build 76 is preserved separately. No ledger rules or stored records change.

### Build 78 — Complete theme package and calendar finish

Includes the required Champagne stylesheet in the website package and verifies every offline-cache asset exists in the release. The calendar gains recessed month grid surfaces and sculpted navigation.

### Build 79 — Warm inactive states
Disabled fields and buttons use muted champagne taupe throughout the app. Unselected subcategory chips are transparent; selected chips retain the original Champagne 45 gold.

### Build 80 — Refined champagne details
Restores the unselected subcategory chip shape in a warm, non-white finish; coordinates the metallic Settings cog with Champagne 45 while preserving its geometry.

### Build 81 — 1.0.80
Approved Crimson Jewel emblem, matching Settings-gold Finance lettering, larger aligned emblem, and bare metallic Settings cog. All PWA icon sizes updated. No record or storage changes.

### Build 82 — 1.0.81
Approved Polished Gold emblem, Finance wordmark in identical metallic gold, updated Apple touch and manifest icons with versioned URLs. Existing app identity and stored records remain intact.

### Build 83 — 1.0.82
Four-pixel masthead clearance below the status area with no dashboard displacement; direct Home navigation on both the spending category list and detail screens.

### Build 84 — 1.0.83
Applies approved Option 26 on every account ledger: the Available to spend card finish with the account-specific name and raised icon color. Homepage circles, financial data, balances and controls are unchanged.

### Build 85 — 1.0.84
Consistent top-left More navigation across all fourteen menu sections; Income returns to its actual Home or More entry point, and nested detail views retain their contextual parent navigation.

### Build 86 — 1.0.85
Approved Deep Recess calendar with Metallic Sunlit Amber heatmap (option 42). Four fixed USD-equivalent daily posted net-spending levels, with no heat on nonpositive spending or in privacy mode. The selected date and bill status remain distinct. No data migration.

### Build 87 — 1.0.86
Calendar today marker: a small TODAY label and bronze outline stay on the current app date, independent of selected day, heat intensity and privacy mode. No data changes.

### Build 88 — 1.0.87
Approved option 45: lighter Pearl Beige month-grid background, preserving the original Deep Recess shadow, Metallic Sunlit Amber heatmap, Today outline, and all other calendar styling and behavior.

### Build 89 — 1.0.88
Approved option 74, Gold Plus Only: centered gold circle and centered plus across the bottom navigation, no visible Add caption, full touch target and accessible Add transaction label. Quick Add behavior, existing labels, calendar and financial data unchanged.

### Build 90 — 1.0.89
Approved header spacing: Finance lettering balanced between brand name and tagline; eye moved left and Settings uses an independent 44 px touch target. Homepage contents retain exact position.

### Build 91 — 1.0.90
Force the approved balanced wordmark to refresh via a new versioned asset path, including offline caching. Eye moves 3px closer to Settings while each has an independent touch area.

### Build 92 — 1.0.91
Monthly spending plan with independent flexible spending ceiling, known-bill reserve, expected income and savings target. Home shows budget remaining separately from available money; over-budget entries advise before saving. Option 78 matches the Add income button to the gold Transfer button. No data migration.

### Build 93 — 1.0.92
Compact Settings index with twelve expandable rows grouped into Money & setup, Preferences, Data & storage, and Application. All existing forms and confirmation safeguards retained; mobile backup deep link opens its section. Demo reset button matches Check for updates. No data migration.

### Build 94 — 1.0.93
Renames More to Insights with a matching line-chart icon, four financial groups and contextual return labels. Category and Payee Managers now have direct Settings links, and payday is edited in Settings while monthly targets remain in Budget. Settings shares the Insights menu cards, icons and chevrons. Primary navigation uses the same pinned size, safe area, and centered gold plus across routes; Insights has no parent arrow. No data migration.

### Build 95 — 1.0.94
Settings is a standalone destination: no redundant back arrow at its root, and no highlighted primary tab in Settings, Category Manager, Payee Manager or License & Legal. Contextual Settings back buttons remain in its subpages. No data migration.

### Build 96 — 1.0.95
Restore the exact pre-Insights navigation geometry and original in-flow Home and account-list bars. Home calendar and legend remain fully unobstructed; Insights matches Activity and Budget without changing them. Preserve all newer Settings and Insights functionality. Verify safe top clearance and unblurred headings on every route and account/transaction form. No data migration.

### Build 97 — 1.0.96
Keep the approved Home and account-list layout unchanged. On mobile scrolling screens, use the same bar width, height, icons, and measured Home bottom gap; opaque champagne safe-area cover prevents scrolling content below the bar. Verify the entire Home calendar remains visible, every other tab matches the reference geometry, and navigation is accessible. No data migration.

### Build 98 — 1.0.97
- Added the Budget overview heading above the existing payday-cycle summary. No calculation or data changes.

### Build 99 — 1.0.98
- Monthly spending plan shows automatic bills and category-limit totals, offers explicit automatic/manual controls, and previews the real unallocated amount before saving. Fixed cycle-specific category-limit edits.

### Build 100 — 1.0.99
- Fixed and variable recurring bills share one schedule. Variable estimates appear on the calendar and never auto-post; optional last-three-payment averages support future estimates.
- Budget uses actual received income, confirmed bills (paid actuals + unpaid fixed), unpaid variable estimates and desired savings to show the spending allowance and remainder. Existing reserves and caps remain protected.
- Insights is reporting only. Recurring bills live under Budget; income/reimbursements under Activity; favourites in Add; tags in Settings.

### Build 101 — 1.0.100
- Confirm or override the next estimated variable bill after an actual payment. The confirmation is saved atomically with the payment, applied only to the next due date, and never changes smart estimation for later bills.
- Monthly spending estimates show the remaining allocation above category bars and recalculate the total and row balances while editing.
- Category estimates are envelopes rather than a second global cap; unallocated money covers category overages and unestimated expenses. Warn before saving over-budget transactions and flag only uncovered reserve shortages in the concise plan.
- Carryover is shown in the main plan and rolls actual unused funds forward, with a separate transfer to savings. Forecast income moves to Insights. Legacy caps, manual aggregate bill reserves and buffers are no longer applied; old data remains intact.
- Final allowance uses two cards and three progress bars; one scope control replaces advanced settings.

### Build 102 — 1.0.101

- Budget overview now follows the agreed income, bills, savings, allowance and total expenditure order beneath the Home-style available-to-spend card. The gold Edit plan button reveals the cycle settings rather than duplicating the overview.
- Actual incoming savings transfers, direct savings-funded payments, income and reimbursements use the same net-savings logic in Budget and Insights. Withdrawals can make net savings negative without creating income. Carryover moved to savings is separate.
- Paid bills and fully covered obligations, savings progress, overspending and unallocated reserve usage have independent status colors. Expand Unallocated to distinguish over-budget categories from expenses without a budget. The allowance and reserve are not additional spending caps.
- Previous payday cycles are accessible without changing today's records. Older category limits and recurring-bill workflows are retained.

### Build 103 — 1.0.102

- When available spending is depleted or an obligation needs attention, the Budget headline shows allowance overspending, unpaid bills and the actual additional cash needed to pay them. If remaining bills are funded, the headline says so instead of treating the entire outstanding amount as a cash shortage. Ordinary healthy cycles retain the clean headline.

- Bill funding is limited to remaining funds in this cycle and actual eligible cash, not unrelated opening balances. The partially covered amount is displayed explicitly.
