import { describe, expect, it, vi } from 'vitest';
import { App, type PluginManifest } from 'obsidian';
import BasesSubscriptionAuditPlugin from '../src/main';
import { DEFAULT_SETTINGS, normalizeSettings } from '../src/settings';
import { MONTHLY_SPONSOR_URL, ONE_TIME_SPONSOR_URL, PRO_UI } from '../src/pro';
import { renderSubscriptionAuditReport } from '../src/modal';
import { buildSubscriptionAuditReport } from '../src/engine';

const MANIFEST: PluginManifest = {
	id: 'bases-subscription-audit',
	name: 'Bases Subscription Audit',
	version: '1.0.0',
	minAppVersion: '1.13.4',
	description: 'Recurring SaaS and personal subscription tracker over Bases files',
	author: 'Michael Lip',
	isDesktopOnly: false,
};

describe('bases-subscription-audit plugin lifecycle and settings', () => {
	it('normalizes settings within valid bounds', () => {
		const norm = normalizeSettings({
			scopeFolder: ' Subscriptions ',
			scopeTag: '#saas',
			alertWindowDays: 400,
			currencySymbol: '€',
		});
		expect(norm.scopeFolder).toBe('Subscriptions');
		expect(norm.scopeTag).toBe('saas');
		expect(norm.alertWindowDays).toBe(180);
		expect(norm.currencySymbol).toBe('€');
		expect(norm.exportFolder).toBe(DEFAULT_SETTINGS.exportFolder);
	});

	it('exposes the live native GitHub Sponsors tier URLs and pricing copy', () => {
		expect(ONE_TIME_SPONSOR_URL).toBe(
			'https://github.com/sponsors/theluckystrike/sponsorships?tier_id=690565',
		);
		expect(MONTHLY_SPONSOR_URL).toBe(
			'https://github.com/sponsors/theluckystrike/sponsorships?tier_id=690564',
		);
		expect(PRO_UI.priceText).toContain('$29 once (Tier 2, next $49, final $79) or $9 a month');
	});

	it('loads and unloads cleanly with commands and code block processor registered', async () => {
		const app = new App();
		const plugin = new BasesSubscriptionAuditPlugin(app, MANIFEST);
		const cmdSpy = vi.spyOn(plugin, 'addCommand');
		const cbSpy = vi.spyOn(plugin, 'registerMarkdownCodeBlockProcessor');
		await plugin.onload();
		expect(cmdSpy).toHaveBeenCalled();
		expect(cbSpy).toHaveBeenCalledWith('bases-subscription-audit', expect.any(Function));
		plugin.onunload();
		expect(plugin.pro).toBeNull();
	});

	it('renders KPI cards, subscription rows, and category breakdown into the DOM', () => {
		const report = buildSubscriptionAuditReport({
			notes: [
				{
					path: 'Subscriptions/Figma.md',
					title: 'Figma Team',
					properties: { type: 'subscription', category: 'Design', cost: 45, billing_cycle: 'monthly', next_renewal: '2026-12-15' },
				},
			],
			referenceDate: '2026-12-02',
		});
		const host = document.createElement('div');
		renderSubscriptionAuditReport(host, report);
		expect(host.querySelectorAll('.bsa-kpi-card').length).toBe(4);
		expect(host.querySelectorAll('.bsa-sub-row').length).toBe(1);
		expect(host.querySelectorAll('.bsa-cat-row').length).toBe(1);
	});

	it('renders empty state cleanly when no subscriptions match', () => {
		const report = buildSubscriptionAuditReport({ notes: [], referenceDate: '2026-12-02' });
		const host = document.createElement('div');
		renderSubscriptionAuditReport(host, report);
		expect(host.querySelector('.bsa-empty')).not.toBeNull();
	});
});
