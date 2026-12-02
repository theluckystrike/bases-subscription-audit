import { describe, expect, it } from 'vitest';
import {
	buildSubscriptionAuditReport,
	computeRenewalStatus,
	detectSavingsOpportunities,
	FREE_SUBSCRIPTION_CAP,
	normalizeAnnualizedCost,
	parseBaseSubscriptionConfig,
	type SubscriptionSourceNote,
} from '../src/engine';

describe('parseBaseSubscriptionConfig', () => {
	it('returns defaults when baseYaml is blank', () => {
		const cfg = parseBaseSubscriptionConfig('');
		expect(cfg.viewName).toBe('Subscription Spend Audit');
		expect(cfg.folderFilter).toBe('');
		expect(cfg.columns.length).toBeGreaterThan(3);
	});

	it('parses view name, folder, tag, category, status, and columns', () => {
		const yaml = `
views:
  - type: table
    name: Engineering SaaS Spend
    filters:
      and:
        - file.inFolder("Subscriptions/SaaS")
        - file.hasTag("#subscription")
        - category == "Infrastructure"
        - status == "active"
    order:
      - title
      - annualCost
`;
		const cfg = parseBaseSubscriptionConfig(yaml);
		expect(cfg.viewName).toBe('Engineering SaaS Spend');
		expect(cfg.folderFilter).toBe('Subscriptions/SaaS');
		expect(cfg.tagFilter).toBe('subscription');
		expect(cfg.categoryFilter).toBe('Infrastructure');
		expect(cfg.statusFilter).toBe('active');
		expect(cfg.columns).toEqual(['title', 'annualCost']);
	});
});

describe('normalizeAnnualizedCost', () => {
	it('normalizes weekly, monthly, quarterly, semiannual, annual, and biennial cycles', () => {
		expect(normalizeAnnualizedCost(10, 'weekly').annualCost).toBe(520);
		expect(normalizeAnnualizedCost(20, 'monthly').annualCost).toBe(240);
		expect(normalizeAnnualizedCost(90, 'quarterly').annualCost).toBe(360);
		expect(normalizeAnnualizedCost(150, 'semiannual').annualCost).toBe(300);
		expect(normalizeAnnualizedCost(600, 'annual').annualCost).toBe(600);
		expect(normalizeAnnualizedCost(240, 'biennial').annualCost).toBe(120);
	});

	it('applies per-seat multiplier and exchange rate accurately', () => {
		const res = normalizeAnnualizedCost(15, 'monthly', 5, true, 1.1);
		expect(res.cycleCost).toBe(82.5);
		expect(res.annualCost).toBe(990);
		expect(res.monthlyCost).toBe(82.5);
	});

	it('does not multiply seats when perSeat is false', () => {
		const res = normalizeAnnualizedCost(100, 'monthly', 5, false, 1);
		expect(res.annualCost).toBe(1200);
	});
});

describe('computeRenewalStatus', () => {
	it('classifies overdue, due-soon, and upcoming renewals', () => {
		const overdue = computeRenewalStatus('2026-11-28', '2026-12-02', 30, 'active');
		expect(overdue.renewalStatus).toBe('overdue');
		expect(overdue.daysUntilRenewal).toBe(-4);

		const soon = computeRenewalStatus('2026-12-15', '2026-12-02', 30, 'active');
		expect(soon.renewalStatus).toBe('due-soon');
		expect(soon.daysUntilRenewal).toBe(13);

		const later = computeRenewalStatus('2027-03-01', '2026-12-02', 30, 'active');
		expect(later.renewalStatus).toBe('upcoming');
	});

	it('respects paused, canceled, and unscheduled states', () => {
		expect(computeRenewalStatus('2026-12-10', '2026-12-02', 30, 'paused').renewalStatus).toBe('paused');
		expect(computeRenewalStatus('2026-12-10', '2026-12-02', 30, 'canceled').renewalStatus).toBe('canceled');
		expect(computeRenewalStatus('', '2026-12-02', 30, 'active').renewalStatus).toBe('unscheduled');
	});
});

describe('buildSubscriptionAuditReport', () => {
	const sampleNotes: SubscriptionSourceNote[] = [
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
				seats: 4,
				per_seat: true,
				next_renewal: '2026-12-15',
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
		{
			path: 'Subscriptions/LegacyCRM.md',
			title: 'Legacy CRM',
			folder: 'Subscriptions',
			tags: ['subscription'],
			properties: {
				type: 'subscription',
				category: 'Sales',
				cost: 50,
				billing_cycle: 'monthly',
				status: 'canceled',
			},
		},
		{
			path: 'Notes/Journal.md',
			title: 'Daily Note',
			folder: 'Notes',
			tags: ['daily'],
		},
	];

	it('normalizes active spend and excludes canceled subscriptions from totals', () => {
		const report = buildSubscriptionAuditReport({
			notes: sampleNotes,
			referenceDate: '2026-12-02',
			alertWindowDays: 30,
			isPro: false,
		});
		expect(report.subscriptionCount).toBe(3);
		expect(report.activeCount).toBe(2);
		expect(report.pausedOrCanceledCount).toBe(1);
		expect(report.totalAnnualCost).toBe(840);
		expect(report.totalMonthlyCost).toBe(70);
		expect(report.dueSoonCount).toBe(2);
	});

	it('computes category spend rollups with share percentages', () => {
		const report = buildSubscriptionAuditReport({
			notes: sampleNotes,
			referenceDate: '2026-12-02',
		});
		expect(report.categories).toHaveLength(1);
		expect(report.categories[0]?.category).toBe('Design');
		expect(report.categories[0]?.sharePercent).toBe(100);
	});

	it('filters by scopeFolder and categoryFilter', () => {
		const report = buildSubscriptionAuditReport({
			notes: sampleNotes,
			scopeFolder: 'Subscriptions',
			categoryFilter: 'Sales',
			referenceDate: '2026-12-02',
		});
		expect(report.subscriptionCount).toBe(1);
		expect(report.subscriptions[0]?.title).toBe('Legacy CRM');
	});

	it('enforces Free cap of 10 subscriptions and keeps Pro outputs empty', () => {
		const many: SubscriptionSourceNote[] = Array.from({ length: 13 }, (_, i) => ({
			path: `Subscriptions/S${i + 1}.md`,
			title: `Service ${i + 1}`,
			properties: { type: 'subscription', category: 'Tools', cost: 10 + i, billing_cycle: 'monthly' },
		}));
		const report = buildSubscriptionAuditReport({
			notes: many,
			referenceDate: '2026-12-02',
			isPro: false,
		});
		expect(report.totalSubscriptionsScanned).toBe(13);
		expect(report.subscriptionCount).toBe(FREE_SUBSCRIPTION_CAP);
		expect(report.truncated).toBe(true);
		expect(report.savingsCandidates).toEqual([]);
		expect(report.auditMarkdown).toBe('');
		expect(report.savingsCsv).toBe('');
	});

	it('detects underused tools, category overlaps, and auto-renew reviews for Pro', () => {
		const report = buildSubscriptionAuditReport({
			notes: sampleNotes,
			referenceDate: '2026-12-02',
			alertWindowDays: 30,
			isPro: true,
		});
		expect(report.savingsCandidates.length).toBeGreaterThanOrEqual(2);
		expect(report.potentialAnnualSavings).toBeGreaterThan(0);
		expect(report.auditMarkdown).toContain('Savings Audit (2026-12-02)');
		expect(report.savingsCsv).toContain('Service,Vendor,Category,Owner');
		expect(report.savingsCsv).toContain('underused');
	});

	it('flags category overlap when two healthy tools share a category', () => {
		const overlapNotes: SubscriptionSourceNote[] = [
			{
				path: 'Subs/A.md',
				title: 'Tool A',
				properties: { type: 'subscription', category: 'Analytics', cost: 100, billing_cycle: 'monthly' },
			},
			{
				path: 'Subs/B.md',
				title: 'Tool B',
				properties: { type: 'subscription', category: 'Analytics', cost: 40, billing_cycle: 'monthly' },
			},
		];
		const report = buildSubscriptionAuditReport({
			notes: overlapNotes,
			referenceDate: '2026-12-02',
			isPro: true,
		});
		const cands = detectSavingsOpportunities(report.subscriptions);
		expect(cands.some((c) => c.reason === 'category-overlap' && c.title === 'Tool B')).toBe(true);
	});

	it('escapes quotes and commas in RFC-4180 CSV export', () => {
		const quoted: SubscriptionSourceNote[] = [
			{
				path: 'Subs/Q.md',
				title: 'Cloud "Pro", Team',
				properties: { type: 'subscription', category: 'Infra', cost: 25, billing_cycle: 'monthly' },
			},
		];
		const report = buildSubscriptionAuditReport({
			notes: quoted,
			referenceDate: '2026-12-02',
			isPro: true,
		});
		expect(report.savingsCsv).toContain('"Cloud ""Pro"", Team"');
	});

	it('handles empty vault cleanly', () => {
		const report = buildSubscriptionAuditReport({ notes: [], referenceDate: '2026-12-02' });
		expect(report.subscriptionCount).toBe(0);
		expect(report.totalAnnualCost).toBe(0);
		expect(report.alerts).toEqual([]);
	});
});
