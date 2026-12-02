# Bases Subscription Audit

Bases Subscription Audit reads your Obsidian Bases `.base` files and recurring service notes to normalize weekly, monthly, quarterly, and annual subscriptions into one local spend dashboard with renewal alerts and savings audits. Everything runs locally on your Markdown files with zero cloud sync and zero telemetry.

<img src="https://raw.githubusercontent.com/theluckystrike/bases-subscription-audit/HEAD/docs/bases-subscription-audit.gif" alt="Bases Subscription Audit showing annualized spend totals, renewal alerts, and Pro savings findings" width="720">

## Features

### Annualized cost normalization across every billing cycle

<img src="https://raw.githubusercontent.com/theluckystrike/bases-subscription-audit/HEAD/docs/subscription-annual-overview.png" alt="Bases Subscription Audit normalizing monthly, quarterly, and annual SaaS costs into one run-rate table" width="720">

Recurring software charges hide in plain sight when half your tools bill monthly per seat and the rest bill annually in different currencies. By the time a $1,200 renewal lands on your card, you forgot why you signed up.

Bases Subscription Audit scans your Markdown subscription notes and converts weekly, monthly, quarterly, semiannual, annual, and biennial cycles into exact monthly and annualized run rates. Set `per_seat: true` alongside a `seats` count to calculate team plans accurately, or add an `exchange_rate` property to convert foreign invoices into your base currency. You can scope any view with an Obsidian Bases `.base` YAML snippet (`file.inFolder`, `file.hasTag`, `category ==`, `status ==`) or use your plugin defaults.

### Renewal alerts and category spend breakdown

<img src="https://raw.githubusercontent.com/theluckystrike/bases-subscription-audit/HEAD/docs/subscription-renewal-alerts.png" alt="Bases Subscription Audit highlighting renewals arriving inside your configured alert window" width="720">

Auto-renewals punish slow reviews. If a contract locks in for another twelve months next Tuesday, spotting it in a monthly bank statement is already too late.

The renewal engine compares every active note's `next_renewal` date against today and flags overdue or due-soon services inside your configured alert window (default 30 days). Paused and canceled subscriptions stay in your vault history while dropping cleanly out of active spend totals. A category rollup breaks down total monthly cost, annualized cost, and share percentage across Design, Infrastructure, Productivity, and Personal tools so you immediately see where your budget concentrates.

### Pro savings-overlap audit and RFC-4180 CSV export

<img src="https://raw.githubusercontent.com/theluckystrike/bases-subscription-audit/HEAD/docs/subscription-pro-savings.png" alt="Bases Subscription Audit Pro detecting overlapping SaaS categories and exporting savings-audit CSV ledgers" width="720">

Personal stacks and growing teams pass ten recurring tools fast. Spotting two competing design suites or a rarely used seat package by eye gets harder every quarter.

NoteMods Pro raises the audit cap from 10 subscriptions to 250 subscriptions. Pro runs an automated savings audit that flags underused tools (marked `status: underused` or below 40% utilization), overlapping services inside the same category, and high-burn auto-renewals arriving soon. One command writes an executive savings-audit Markdown report and an RFC-4180 CSV ledger straight into your vault export folder.

## Install

Install Bases Subscription Audit directly in Obsidian through BRAT or a manual GitHub release download.

1. Open Settings, go to Community plugins, and install BRAT if you don't already have it.
2. Open BRAT settings, select Add Beta plugin, and enter `theluckystrike/bases-subscription-audit`.
3. Enable Bases Subscription Audit under Community plugins and run `Open subscription audit dashboard` from the command palette.

## Usage

Add YAML frontmatter to each SaaS or personal subscription note.

```yaml
---
type: subscription
vendor: Figma
category: Design
owner: Elena
cost: 15
billing_cycle: monthly
seats: 4
per_seat: true
auto_renew: true
next_renewal: 2026-12-18
utilization: 85
---
Core product design seats for web and mobile.
```

Embed a live spend dashboard inside any finance hub note using a `bases-subscription-audit` code block. Paste a `.base` YAML snippet inside the block to restrict the audit by folder, tag, category, or status.

```bases-subscription-audit
views:
  - type: table
    name: Engineering SaaS Audit
    filters:
      and:
        - file.inFolder("Subscriptions")
        - file.hasTag("subscription")
        - status == "active"
```

## Settings

Open Settings and select Bases Subscription Audit to set your defaults. Scope folder and Scope tag narrow which notes the plugin scans when no `.base` snippet is supplied. Renewal alert window sets how many days ahead a renewal turns due-soon (between 1 and 180 days).

Currency symbol controls the prefix rendered across KPI cards and exports (`$`, `€`, `£`, or your local code). Export folder defines where NoteMods Pro saves dated savings-audit Markdown files and RFC-4180 CSV ledgers.

## FAQ

### Does Bases Subscription Audit connect to my bank or credit card

No. Everything reads from local Markdown frontmatter inside your Obsidian vault. Your financial records never leave your machine and the plugin sends zero telemetry.

### How are paused or canceled subscriptions handled

Notes with `status: paused` or `status: canceled` remain visible in your audit list for record keeping, while their costs drop out of your active monthly run rate, annualized spend, and renewal alert counts.

### Can I mix USD and EUR subscriptions in the same audit

Yes. Add `exchange_rate: 1.08` (or your current conversion rate) to any foreign-currency note and the engine converts its monthly and annualized cost into your configured base currency automatically.

## NoteMods Pro

The free MIT core handles annualized cost normalization across six billing cycles, per-seat pricing, FX conversion, renewal alerts, category spend rollups, and clipboard Markdown summaries for up to 10 subscriptions with no account required. NoteMods Pro raises the cap to 250 subscriptions, adds automated overlap and underused-seat savings analysis, and writes savings-audit Markdown and RFC-4180 CSV ledgers into your vault.

NoteMods Pro costs $29 once (Tier 2, next $49, final $79) or $9 a month, and one sponsorship activates Pro across every NoteMods plugin.

- [Sponsor $29 once on GitHub Sponsors](https://github.com/sponsors/theluckystrike/sponsorships?tier_id=690565) for lifetime Tier 2 Pro access.
- [Sponsor $9 a month on GitHub Sponsors](https://github.com/sponsors/theluckystrike/sponsorships?tier_id=690564) for monthly Pro access.

## Payment, account and network

The core features are free. Pro features need a GitHub Sponsors sponsorship of theluckystrike: $9 a month or more, or $29 once. A total payment of $29 meets the payment requirement for Pro without further payment. Sign-in and the checks below still apply. Your notes stay readable and editable with or without Pro.

[One payment turns on Pro in every NoteMods plugin](https://notemods.com/pro/).

GitHub handles the payment. Sponsor at https://notemods.com/pro/go?p=bases-subscription-audit&s=readme. You need no account for the free features. Pro needs the GitHub account that sponsors.

Until you select "Sign in with GitHub" in the settings, Bases Subscription Audit makes no network requests. Sign in uses the GitHub device flow. Bases Subscription Audit sends its public client ID and the scope `read:user` to `https://github.com/login/device/code` and shows you a code. While you enter the code at https://github.com/login/device, it asks `https://github.com/login/oauth/access_token` every few seconds to check the sign-in status. The scope permits profile reads only. GitHub needs this access to show the sponsorship tier. It grants no repository scope and no write access.

After sign in, Bases Subscription Audit sends one query to `https://api.github.com/graphql`. It checks if the signed-in account sponsors theluckystrike. It asks for the tier and the total payment to theluckystrike. The plugin reuses a successful check for 7 days. Failed checks can retry after 6 hours. Select Refresh to request an earlier check. It sends no note content, file names or other vault data, and it has no telemetry.

After a successful check, Pro can work offline for up to 14 days. Sign out or a negative sponsorship answer turns Pro off. The plugin stores the GitHub token through the secret storage API of Obsidian. It does not put the token in its saved settings or its local sponsorship data. The local storage of this device keeps your GitHub login, the tier and the time of the last check. Sign out clears the token. You can also revoke the access in your GitHub settings, under Applications.

## Support

Report bugs or request subscription audit features on the [Bases Subscription Audit GitHub repository](https://github.com/theluckystrike/bases-subscription-audit/issues). You can also browse the [NoteMods documentation](https://notemods.com/docs/bases-subscription-audit/) and starter vault templates at [notemods.com](https://notemods.com/starter-vault/).
