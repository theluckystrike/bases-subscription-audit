import type { WhatProFeature } from './license/github-obsidian';

export const PRO_FEATURES: WhatProFeature[] = [
	{
		id: 'unlimited-subscriptions',
		line: 'Audit up to 250 recurring SaaS and personal subscriptions instead of the 10-subscription free cap.',
		gate: {
			file: 'src/modal.ts',
			text: 'if (report.truncated && !isPro()) { proNotice(SUBSCRIPTION_SCALE_PRO_LEAD); }',
		},
	},
	{
		id: 'savings-overlap-audit',
		line: 'Detect overlapping tool categories and underused seats with estimated annual savings.',
		gate: {
			file: 'src/modal.ts',
			text: 'if (this.showSavingsPanel && !isPro()) { proNotice(SAVINGS_AUDIT_PRO_LEAD); }',
		},
	},
	{
		id: 'savings-csv-export',
		line: 'Write executive savings-audit Markdown reports and RFC-4180 CSV ledgers straight into your vault.',
		gate: {
			file: 'src/main.ts',
			text: 'if (!isPro()) { proNotice(SAVINGS_CSV_PRO_LEAD); return; }',
		},
	},
];
