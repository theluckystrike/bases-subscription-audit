export type BillingCycle = 'weekly' | 'monthly' | 'quarterly' | 'semiannual' | 'annual' | 'biennial';
export type SubscriptionStatus = 'active' | 'underused' | 'paused' | 'canceled';
export type RenewalStatus = 'overdue' | 'due-soon' | 'upcoming' | 'paused' | 'canceled' | 'unscheduled';

export interface SubscriptionSourceNote {
	path: string;
	title: string;
	folder?: string;
	tags?: string[];
	properties?: Record<string, unknown>;
	body?: string;
}

export interface BaseSubscriptionConfig {
	viewName: string;
	folderFilter: string;
	tagFilter: string;
	categoryFilter: string;
	statusFilter: string;
	columns: string[];
}

export interface NormalizedCost {
	billingCycle: BillingCycle;
	rawAmount: number;
	seats: number;
	perSeat: boolean;
	exchangeRate: number;
	cycleCost: number;
	monthlyCost: number;
	annualCost: number;
}

export interface RenewalEvaluation {
	nextRenewal: string;
	daysUntilRenewal: number | null;
	renewalStatus: RenewalStatus;
}

export interface AuditedSubscription {
	id: string;
	title: string;
	path: string;
	vendor: string;
	category: string;
	owner: string;
	status: SubscriptionStatus;
	billingCycle: BillingCycle;
	rawAmount: number;
	seats: number;
	perSeat: boolean;
	exchangeRate: number;
	monthlyCost: number;
	annualCost: number;
	autoRenew: boolean;
	nextRenewal: string;
	daysUntilRenewal: number | null;
	renewalStatus: RenewalStatus;
	utilizationPercent: number | null;
}

export interface CategorySpendRollup {
	category: string;
	subscriptionCount: number;
	monthlyCost: number;
	annualCost: number;
	sharePercent: number;
}

export interface SavingsCandidate {
	subscriptionId: string;
	title: string;
	category: string;
	reason: 'underused' | 'category-overlap' | 'auto-renew-review';
	detail: string;
	annualCost: number;
	estimatedAnnualSavings: number;
}

export interface SubscriptionAuditInput {
	notes: SubscriptionSourceNote[];
	baseYaml?: string;
	scopeFolder?: string;
	scopeTag?: string;
	categoryFilter?: string;
	referenceDate?: string;
	alertWindowDays?: number;
	currencySymbol?: string;
	isPro?: boolean;
}

export interface SubscriptionAuditReport {
	viewName: string;
	referenceDate: string;
	alertWindowDays: number;
	currencySymbol: string;
	isPro: boolean;
	truncated: boolean;
	truncatedReason: string;
	totalSubscriptionsScanned: number;
	subscriptionCount: number;
	activeCount: number;
	pausedOrCanceledCount: number;
	totalMonthlyCost: number;
	totalAnnualCost: number;
	dueSoonCount: number;
	overdueCount: number;
	potentialAnnualSavings: number;
	availableCategories: string[];
	subscriptions: AuditedSubscription[];
	alerts: AuditedSubscription[];
	categories: CategorySpendRollup[];
	savingsCandidates: SavingsCandidate[];
	summaryMarkdown: string;
	auditMarkdown: string;
	savingsCsv: string;
}

export const FREE_SUBSCRIPTION_CAP = 10;
export const PRO_SUBSCRIPTION_CAP = 250;

const CYCLE_MULTIPLIER: Record<BillingCycle, number> = {
	weekly: 52,
	monthly: 12,
	quarterly: 4,
	semiannual: 2,
	annual: 1,
	biennial: 0.5,
};

function round2(n: number): number {
	return Math.round(n * 100) / 100;
}

function asNumber(value: unknown, fallback = 0): number {
	if (typeof value === 'number' && Number.isFinite(value)) return value;
	if (typeof value === 'string') {
		const cleaned = value.replace(/[^0-9.-]/g, '');
		const parsed = Number(cleaned);
		if (Number.isFinite(parsed) && cleaned.length > 0) return parsed;
	}
	return fallback;
}

function asString(value: unknown, fallback = ''): string {
	if (typeof value === 'string') return value.trim();
	if (typeof value === 'number' || typeof value === 'boolean') return String(value);
	return fallback;
}

function normalizeTag(tag: string): string {
	return tag.trim().replace(/^#/, '').toLowerCase();
}

function normalizeCycle(raw: unknown): BillingCycle {
	const v = asString(raw, 'monthly').toLowerCase().replace(/[\s_-]+/g, '');
	if (v === 'weekly' || v === 'week' || v === 'wk') return 'weekly';
	if (v === 'quarterly' || v === 'quarter' || v === 'qtr') return 'quarterly';
	if (v === 'semiannual' || v === 'biannual' || v === 'halfyearly' || v === '6months') {
		return 'semiannual';
	}
	if (v === 'annual' || v === 'yearly' || v === 'year' || v === 'yr') return 'annual';
	if (v === 'biennial' || v === '2years' || v === 'twoyear') return 'biennial';
	return 'monthly';
}

function normalizeStatus(raw: unknown): SubscriptionStatus {
	const v = asString(raw, 'active').toLowerCase();
	if (v === 'canceled' || v === 'cancelled' || v === 'terminated') return 'canceled';
	if (v === 'paused' || v === 'frozen' || v === 'inactive') return 'paused';
	if (v === 'underused' || v === 'unused' || v === 'review') return 'underused';
	return 'active';
}

function csvCell(value: string | number | boolean): string {
	const s = String(value);
	if (/[",\r\n]/.test(s)) {
		return `"${s.replace(/"/g, '""')}"`;
	}
	return s;
}

function formatMoney(amount: number, symbol: string): string {
	const sign = amount < 0 ? '-' : '';
	return `${sign}${symbol}${Math.abs(amount).toLocaleString('en-US', {
		minimumFractionDigits: 2,
		maximumFractionDigits: 2,
	})}`;
}

export function parseBaseSubscriptionConfig(baseYaml?: string): BaseSubscriptionConfig {
	const config: BaseSubscriptionConfig = {
		viewName: 'Subscription Spend Audit',
		folderFilter: '',
		tagFilter: '',
		categoryFilter: '',
		statusFilter: '',
		columns: ['title', 'category', 'cycle', 'monthlyCost', 'annualCost', 'nextRenewal'],
	};
	if (!baseYaml || !baseYaml.trim()) return config;

	const lines = baseYaml.split(/\r?\n/);
	const parsedColumns: string[] = [];
	let inColumns = false;

	for (const rawLine of lines) {
		const line = rawLine.trim();
		if (!line || line.startsWith('#')) continue;

		const nameMatch = /^name:\s*["']?([^"']+)["']?$/i.exec(line);
		if (nameMatch?.[1]) {
			config.viewName = nameMatch[1].trim();
			inColumns = false;
			continue;
		}

		const folderMatch = /file\.inFolder\(\s*["']([^"']+)["']\s*\)/i.exec(line);
		if (folderMatch?.[1]) {
			config.folderFilter = folderMatch[1].trim();
			continue;
		}

		const tagMatch = /file\.hasTag\(\s*["']#?([^"']+)["']\s*\)/i.exec(line);
		if (tagMatch?.[1]) {
			config.tagFilter = normalizeTag(tagMatch[1]);
			continue;
		}

		const catMatch = /category\s*==\s*["']([^"']+)["']/i.exec(line);
		if (catMatch?.[1]) {
			config.categoryFilter = catMatch[1].trim();
			continue;
		}

		const statusMatch = /status\s*==\s*["']([^"']+)["']/i.exec(line);
		if (statusMatch?.[1]) {
			config.statusFilter = statusMatch[1].trim().toLowerCase();
			continue;
		}

		if (/^(?:order|columns):$/i.test(line)) {
			inColumns = true;
			continue;
		}

		if (inColumns) {
			const colMatch = /^-\s*([A-Za-z0-9_.-]+)$/.exec(line);
			if (colMatch?.[1]) {
				parsedColumns.push(colMatch[1].trim());
			} else if (!line.startsWith('-')) {
				inColumns = false;
			}
		}
	}

	if (parsedColumns.length > 0) {
		config.columns = parsedColumns;
	}
	return config;
}

export function normalizeAnnualizedCost(
	amountRaw: number,
	cycleRaw: unknown,
	seatsRaw = 1,
	perSeat = false,
	exchangeRateRaw = 1,
): NormalizedCost {
	const billingCycle = normalizeCycle(cycleRaw);
	const rawAmount = Math.max(0, round2(amountRaw));
	const seats = Math.max(1, Math.round(seatsRaw));
	const exchangeRate = exchangeRateRaw > 0 && Number.isFinite(exchangeRateRaw) ? exchangeRateRaw : 1;
	const cycleCost = round2(rawAmount * (perSeat ? seats : 1) * exchangeRate);
	const annualCost = round2(cycleCost * CYCLE_MULTIPLIER[billingCycle]);
	const monthlyCost = round2(annualCost / 12);
	return {
		billingCycle,
		rawAmount,
		seats,
		perSeat,
		exchangeRate,
		cycleCost,
		monthlyCost,
		annualCost,
	};
}

export function computeRenewalStatus(
	nextRenewalRaw: string,
	referenceDateIso: string,
	alertWindowDays: number,
	status: SubscriptionStatus,
): RenewalEvaluation {
	const nextRenewal = nextRenewalRaw.trim();
	if (status === 'paused') {
		return { nextRenewal, daysUntilRenewal: null, renewalStatus: 'paused' };
	}
	if (status === 'canceled') {
		return { nextRenewal, daysUntilRenewal: null, renewalStatus: 'canceled' };
	}
	if (!/^\d{4}-\d{2}-\d{2}$/.test(nextRenewal) || !/^\d{4}-\d{2}-\d{2}$/.test(referenceDateIso)) {
		return { nextRenewal, daysUntilRenewal: null, renewalStatus: 'unscheduled' };
	}

	const refMs = Date.parse(`${referenceDateIso}T00:00:00Z`);
	const renMs = Date.parse(`${nextRenewal}T00:00:00Z`);
	const days = Math.round((renMs - refMs) / (24 * 60 * 60 * 1000));
	const renewalStatus: RenewalStatus =
		days < 0 ? 'overdue' : days <= alertWindowDays ? 'due-soon' : 'upcoming';

	return {
		nextRenewal,
		daysUntilRenewal: days,
		renewalStatus,
	};
}

function isSubscriptionNote(note: SubscriptionSourceNote): boolean {
	const props = note.properties ?? {};
	const type = asString(props.type).toLowerCase();
	if (type === 'subscription' || type === 'saas' || type === 'recurring') return true;
	const tags = (note.tags ?? []).map(normalizeTag);
	if (tags.includes('subscription') || tags.includes('saas')) return true;
	return (
		(props.cost !== undefined || props.amount !== undefined || props.price !== undefined) &&
		(props.billing_cycle !== undefined ||
			props.billingCycle !== undefined ||
			props.cycle !== undefined ||
			props.next_renewal !== undefined ||
			props.nextRenewal !== undefined)
	);
}

function noteMatchesScope(
	note: SubscriptionSourceNote,
	folderFilter: string,
	tagFilter: string,
): boolean {
	if (folderFilter) {
		const normFolder = folderFilter.replace(/^\/+|\/+$/g, '').toLowerCase();
		const noteFolder = (note.folder ?? '').replace(/^\/+|\/+$/g, '').toLowerCase();
		const pathLower = note.path.toLowerCase();
		if (
			noteFolder !== normFolder &&
			!noteFolder.startsWith(`${normFolder}/`) &&
			!pathLower.startsWith(`${normFolder}/`)
		) {
			return false;
		}
	}
	if (tagFilter) {
		const wanted = normalizeTag(tagFilter);
		const tags = (note.tags ?? []).map(normalizeTag);
		if (!tags.includes(wanted)) return false;
	}
	return true;
}

export function detectSavingsOpportunities(subscriptions: AuditedSubscription[]): SavingsCandidate[] {
	const active = subscriptions.filter((s) => s.status === 'active' || s.status === 'underused');
	const candidates: SavingsCandidate[] = [];
	const seen = new Set<string>();

	// 1. Underused or low-utilization (< 40%)
	for (const sub of active) {
		const lowUtil = sub.utilizationPercent !== null && sub.utilizationPercent < 40;
		if (sub.status === 'underused' || lowUtil) {
			seen.add(sub.id);
			candidates.push({
				subscriptionId: sub.id,
				title: sub.title,
				category: sub.category,
				reason: 'underused',
				detail:
					sub.utilizationPercent !== null
						? `Low utilization (${sub.utilizationPercent}%). Consider canceling or downgrading seats.`
						: 'Marked underused. Review before next billing cycle.',
				annualCost: sub.annualCost,
				estimatedAnnualSavings: sub.annualCost,
			});
		}
	}

	// 2. Category overlap (multiple active tools in same category)
	const byCat = new Map<string, AuditedSubscription[]>();
	for (const sub of active) {
		const list = byCat.get(sub.category) ?? [];
		list.push(sub);
		byCat.set(sub.category, list);
	}
	for (const [category, list] of byCat.entries()) {
		if (list.length < 2) continue;
		const sorted = [...list].sort((a, b) => a.annualCost - b.annualCost);
		// Flag cheaper overlapping tools for consolidation review
		for (const sub of sorted.slice(0, sorted.length - 1)) {
			if (seen.has(sub.id)) continue;
			seen.add(sub.id);
			candidates.push({
				subscriptionId: sub.id,
				title: sub.title,
				category,
				reason: 'category-overlap',
				detail: `Overlaps with ${list.length - 1} other tool(s) in ${category}. Consolidate to cut duplicate spend.`,
				annualCost: sub.annualCost,
				estimatedAnnualSavings: round2(sub.annualCost * 0.75),
			});
		}
	}

	// 3. Auto-renewing due-soon high-cost items (>= $300/yr)
	for (const sub of active) {
		if (seen.has(sub.id)) continue;
		if (sub.autoRenew && sub.renewalStatus === 'due-soon' && sub.annualCost >= 300) {
			seen.add(sub.id);
			candidates.push({
				subscriptionId: sub.id,
				title: sub.title,
				category: sub.category,
				reason: 'auto-renew-review',
				detail: `Auto-renews in ${sub.daysUntilRenewal ?? 0} days. Negotiate renewal or switch tier.`,
				annualCost: sub.annualCost,
				estimatedAnnualSavings: round2(sub.annualCost * 0.15),
			});
		}
	}

	return candidates.sort((a, b) => b.estimatedAnnualSavings - a.estimatedAnnualSavings);
}

function buildSummaryMarkdown(
	viewName: string,
	subs: AuditedSubscription[],
	totalMonthly: number,
	totalAnnual: number,
	dueSoonCount: number,
	currency: string,
): string {
	const lines: string[] = [
		`# ${viewName}`,
		'',
		`Subscriptions: ${subs.length} | Monthly run rate: ${formatMoney(totalMonthly, currency)} | Annualized: ${formatMoney(totalAnnual, currency)} | Renewals due soon: ${dueSoonCount}`,
		'',
		'| Service | Category | Cycle | Monthly | Annual | Next Renewal | Status |',
		'| --- | --- | --- | --- | --- | --- | --- |',
	];
	for (const s of subs) {
		lines.push(
			`| ${s.title} | ${s.category} | ${s.billingCycle} | ${formatMoney(s.monthlyCost, currency)} | ${formatMoney(s.annualCost, currency)} | ${s.nextRenewal || 'Unscheduled'} | ${s.renewalStatus} |`,
		);
	}
	return lines.join('\n');
}

function buildAuditMarkdown(
	viewName: string,
	referenceDate: string,
	subs: AuditedSubscription[],
	categories: CategorySpendRollup[],
	savings: SavingsCandidate[],
	totalMonthly: number,
	totalAnnual: number,
	potentialSavings: number,
	currency: string,
): string {
	const lines: string[] = [
		`# ${viewName} Savings Audit (${referenceDate})`,
		'',
		'## Spend Summary',
		'',
		`- Active subscriptions audited: ${subs.filter((s) => s.status === 'active' || s.status === 'underused').length}`,
		`- Monthly run rate: ${formatMoney(totalMonthly, currency)}`,
		`- Annualized spend: ${formatMoney(totalAnnual, currency)}`,
		`- Estimated annual savings opportunities: ${formatMoney(potentialSavings, currency)}`,
		'',
		'## Category Spend Breakdown',
		'',
		'| Category | Tools | Monthly | Annual | Share |',
		'| --- | --- | --- | --- | --- |',
	];
	for (const c of categories) {
		lines.push(
			`| ${c.category} | ${c.subscriptionCount} | ${formatMoney(c.monthlyCost, currency)} | ${formatMoney(c.annualCost, currency)} | ${c.sharePercent}% |`,
		);
	}
	lines.push(
		'',
		'## Savings Opportunities',
		'',
		'| Service | Category | Reason | Annual Cost | Est. Savings | Action |',
		'| --- | --- | --- | --- | --- | --- |',
	);
	for (const cand of savings) {
		lines.push(
			`| ${cand.title} | ${cand.category} | ${cand.reason} | ${formatMoney(cand.annualCost, currency)} | ${formatMoney(cand.estimatedAnnualSavings, currency)} | ${cand.detail} |`,
		);
	}
	return lines.join('\n');
}

function buildSavingsCsv(
	subs: AuditedSubscription[],
	savings: SavingsCandidate[],
): string {
	const savingsById = new Map(savings.map((c) => [c.subscriptionId, c]));
	const header = [
		'Service',
		'Vendor',
		'Category',
		'Owner',
		'Status',
		'BillingCycle',
		'Seats',
		'MonthlyCost',
		'AnnualCost',
		'AutoRenew',
		'NextRenewal',
		'DaysUntilRenewal',
		'RenewalStatus',
		'SavingsFlag',
		'EstimatedAnnualSavings',
	].join(',');
	const rows = subs.map((s) => {
		const cand = savingsById.get(s.id);
		return [
			s.title,
			s.vendor,
			s.category,
			s.owner,
			s.status,
			s.billingCycle,
			s.seats,
			s.monthlyCost,
			s.annualCost,
			s.autoRenew,
			s.nextRenewal,
			s.daysUntilRenewal ?? '',
			s.renewalStatus,
			cand?.reason ?? '',
			cand?.estimatedAnnualSavings ?? 0,
		]
			.map(csvCell)
			.join(',');
	});
	return [header, ...rows].join('\r\n');
}

export function buildSubscriptionAuditReport(input: SubscriptionAuditInput): SubscriptionAuditReport {
	const config = parseBaseSubscriptionConfig(input.baseYaml);
	const folderFilter = (input.scopeFolder ?? '').trim() || config.folderFilter;
	const tagFilter = normalizeTag(input.scopeTag ?? '') || config.tagFilter;
	const categoryFilter = (input.categoryFilter ?? '').trim() || config.categoryFilter;
	const statusFilter = config.statusFilter;
	const referenceDate =
		input.referenceDate && /^\d{4}-\d{2}-\d{2}$/.test(input.referenceDate)
			? input.referenceDate
			: new Date().toISOString().slice(0, 10);
	const alertWindowDays = Math.max(1, Math.min(180, Math.round(input.alertWindowDays ?? 30)));
	const currencySymbol = (input.currencySymbol ?? '$').trim() || '$';
	const isPro = Boolean(input.isPro);

	const scopedNotes = input.notes.filter(
		(note) => isSubscriptionNote(note) && noteMatchesScope(note, folderFilter, tagFilter),
	);

	const allSubs: AuditedSubscription[] = scopedNotes.map((note) => {
		const props = note.properties ?? {};
		const status = normalizeStatus(props.status);
		const category = asString(props.category ?? props.group, 'General');
		const vendor = asString(props.vendor ?? props.provider, note.title);
		const owner = asString(props.owner, 'Personal');
		const amount = asNumber(props.cost ?? props.amount ?? props.price, 0);
		const cycle = props.billing_cycle ?? props.billingCycle ?? props.cycle ?? 'monthly';
		const seats = asNumber(props.seats, 1);
		const perSeat = Boolean(props.per_seat ?? props.perSeat ?? false);
		const fx = asNumber(props.exchange_rate ?? props.fx_rate ?? props.fxRate, 1);
		const autoRenew = props.auto_renew !== undefined ? Boolean(props.auto_renew) : true;
		const nextRenewal = asString(props.next_renewal ?? props.nextRenewal ?? props.renewal_date, '');
		const utilRaw = props.utilization ?? props.utilization_percent;
		const utilizationPercent =
			utilRaw !== undefined && utilRaw !== null && utilRaw !== ''
				? Math.max(0, Math.min(100, round2(asNumber(utilRaw, 0))))
				: null;

		const cost = normalizeAnnualizedCost(amount, cycle, seats, perSeat, fx);
		const renewal = computeRenewalStatus(nextRenewal, referenceDate, alertWindowDays, status);

		return {
			id: note.path.toLowerCase(),
			title: note.title,
			path: note.path,
			vendor,
			category,
			owner,
			status,
			billingCycle: cost.billingCycle,
			rawAmount: cost.rawAmount,
			seats: cost.seats,
			perSeat: cost.perSeat,
			exchangeRate: cost.exchangeRate,
			monthlyCost: cost.monthlyCost,
			annualCost: cost.annualCost,
			autoRenew,
			nextRenewal: renewal.nextRenewal,
			daysUntilRenewal: renewal.daysUntilRenewal,
			renewalStatus: renewal.renewalStatus,
			utilizationPercent,
		};
	});

	const availableCategories = [...new Set(allSubs.map((s) => s.category))].sort((a, b) =>
		a.localeCompare(b),
	);

	const filtered = allSubs
		.filter((s) => (!categoryFilter ? true : s.category.toLowerCase() === categoryFilter.toLowerCase()))
		.filter((s) => (!statusFilter ? true : s.status === statusFilter))
		.sort((a, b) => b.annualCost - a.annualCost || a.title.localeCompare(b.title));

	const totalSubscriptionsScanned = filtered.length;
	const cap = isPro ? PRO_SUBSCRIPTION_CAP : FREE_SUBSCRIPTION_CAP;
	const truncated = totalSubscriptionsScanned > cap;
	const truncatedReason = truncated
		? isPro
			? `Showing first ${PRO_SUBSCRIPTION_CAP} of ${totalSubscriptionsScanned} subscriptions.`
			: `Free tier audits up to ${FREE_SUBSCRIPTION_CAP} subscriptions (${totalSubscriptionsScanned} scanned). Upgrade to Pro for up to ${PRO_SUBSCRIPTION_CAP} subscriptions.`
		: '';

	const subscriptions = filtered.slice(0, cap);
	const activeSubs = subscriptions.filter((s) => s.status === 'active' || s.status === 'underused');
	const pausedOrCanceledCount = subscriptions.length - activeSubs.length;

	const totalAnnualCost = round2(activeSubs.reduce((sum, s) => sum + s.annualCost, 0));
	const totalMonthlyCost = round2(totalAnnualCost / 12);

	const alerts = activeSubs
		.filter((s) => s.renewalStatus === 'overdue' || s.renewalStatus === 'due-soon')
		.sort((a, b) => (a.daysUntilRenewal ?? 999) - (b.daysUntilRenewal ?? 999));

	const overdueCount = alerts.filter((s) => s.renewalStatus === 'overdue').length;
	const dueSoonCount = alerts.filter((s) => s.renewalStatus === 'due-soon').length;

	const catMap = new Map<string, AuditedSubscription[]>();
	for (const s of activeSubs) {
		const list = catMap.get(s.category) ?? [];
		list.push(s);
		catMap.set(s.category, list);
	}
	const categories: CategorySpendRollup[] = [...catMap.entries()]
		.map(([category, list]) => {
			const ann = round2(list.reduce((sum, s) => sum + s.annualCost, 0));
			return {
				category,
				subscriptionCount: list.length,
				monthlyCost: round2(ann / 12),
				annualCost: ann,
				sharePercent: totalAnnualCost > 0 ? round2((ann / totalAnnualCost) * 100) : 0,
			};
		})
		.sort((a, b) => b.annualCost - a.annualCost || a.category.localeCompare(b.category));

	const savingsCandidates = isPro ? detectSavingsOpportunities(subscriptions) : [];
	const potentialAnnualSavings = round2(
		savingsCandidates.reduce((sum, c) => sum + c.estimatedAnnualSavings, 0),
	);

	const summaryMarkdown = buildSummaryMarkdown(
		config.viewName,
		subscriptions,
		totalMonthlyCost,
		totalAnnualCost,
		dueSoonCount + overdueCount,
		currencySymbol,
	);
	const auditMarkdown = isPro
		? buildAuditMarkdown(
				config.viewName,
				referenceDate,
				subscriptions,
				categories,
				savingsCandidates,
				totalMonthlyCost,
				totalAnnualCost,
				potentialAnnualSavings,
				currencySymbol,
			)
		: '';
	const savingsCsv = isPro ? buildSavingsCsv(subscriptions, savingsCandidates) : '';

	return {
		viewName: config.viewName,
		referenceDate,
		alertWindowDays,
		currencySymbol,
		isPro,
		truncated,
		truncatedReason,
		totalSubscriptionsScanned,
		subscriptionCount: subscriptions.length,
		activeCount: activeSubs.length,
		pausedOrCanceledCount,
		totalMonthlyCost,
		totalAnnualCost,
		dueSoonCount,
		overdueCount,
		potentialAnnualSavings,
		availableCategories,
		subscriptions,
		alerts,
		categories,
		savingsCandidates,
		summaryMarkdown,
		auditMarkdown,
		savingsCsv,
	};
}
