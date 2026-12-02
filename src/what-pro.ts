import type { App } from 'obsidian';
import type { SponsorsManager } from './license/index';
import {
	showWhatProAdds,
	type WhatProDemoFeature,
	type WhatProModal,
} from './license/github-obsidian';
import { buildSubscriptionAuditReport, type SubscriptionSourceNote } from './engine';
import { PRO_UI, SPONSORS } from './pro';
import { PRO_FEATURES } from './pro-features';

const SAMPLE_NOTES: SubscriptionSourceNote[] = [
	{
		path: 'Subscriptions/Figma.md',
		title: 'Figma Team',
		folder: 'Subscriptions',
		tags: ['subscription'],
		properties: {
			type: 'subscription',
			category: 'Design',
			cost: 15,
			billing_cycle: 'monthly',
			seats: 6,
			per_seat: true,
			next_renewal: '2026-12-18',
			auto_renew: true,
		},
	},
	{
		path: 'Subscriptions/Sketch.md',
		title: 'Sketch Cloud',
		folder: 'Subscriptions',
		tags: ['subscription'],
		properties: {
			type: 'subscription',
			category: 'Design',
			cost: 120,
			billing_cycle: 'annual',
			utilization: 20,
			next_renewal: '2026-12-20',
			auto_renew: true,
		},
	},
];

function demoText(el: HTMLElement, label: string, body: string): void {
	el.createEl('p', { text: label, cls: 'setting-item-description' });
	el.createEl('pre', { text: body });
}

const DEMOS: Record<string, WhatProDemoFeature['demo']> = {
	'unlimited-subscriptions': (el) => {
		demoText(
			el,
			'Audit up to 250 recurring SaaS and personal subscriptions across every billing cycle.',
			'Free cap: 10 subscriptions | Pro cap: 250 subscriptions',
		);
	},
	'savings-overlap-audit': (el) => {
		const report = buildSubscriptionAuditReport({
			notes: SAMPLE_NOTES,
			referenceDate: '2026-12-02',
			isPro: true,
		});
		const lines = report.savingsCandidates.map(
			(c) => `[${c.reason}] ${c.title}: est. save $${c.estimatedAnnualSavings}/yr`,
		);
		demoText(el, 'Automated overlap and underused-seat detection.', lines.join('\n'));
	},
	'savings-csv-export': (el) => {
		const report = buildSubscriptionAuditReport({
			notes: SAMPLE_NOTES,
			referenceDate: '2026-12-02',
			isPro: true,
		});
		demoText(
			el,
			'Executive savings-audit Markdown and RFC-4180 CSV written into your vault.',
			report.auditMarkdown.slice(0, 420),
		);
	},
};

export function whatProFeatures(): WhatProDemoFeature[] {
	return PRO_FEATURES.map((f) => ({
		...f,
		demo: DEMOS[f.id] ?? ((el: HTMLElement) => void el.createEl('p', { text: f.line })),
	}));
}

export function openWhatPro(
	app: App,
	pro: SponsorsManager | null,
	pluginId: string,
	pluginName: string,
): WhatProModal {
	return showWhatProAdds(
		app,
		pro,
		{
			pluginId,
			pluginName,
			features: whatProFeatures(),
			priceText: PRO_UI.priceText,
		},
		SPONSORS,
	);
}
