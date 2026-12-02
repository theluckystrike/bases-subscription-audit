import { Modal, type App } from 'obsidian';
import type { SubscriptionAuditReport } from './engine';
import type BasesSubscriptionAuditPlugin from './main';
import {
	isPro,
	proNotice,
	SAVINGS_AUDIT_PRO_LEAD,
	SUBSCRIPTION_SCALE_PRO_LEAD,
} from './pro';

function formatMoney(amount: number, symbol: string): string {
	return `${symbol}${amount.toLocaleString('en-US', {
		minimumFractionDigits: 2,
		maximumFractionDigits: 2,
	})}`;
}

export function renderSubscriptionAuditReport(
	container: HTMLElement,
	report: SubscriptionAuditReport,
): void {
	container.empty();
	const root = container.createDiv({ cls: 'bsa-root' });

	const header = root.createDiv({ cls: 'bsa-header' });
	header.createEl('h3', { text: report.viewName, cls: 'bsa-title' });
	header.createSpan({
		text: `${report.activeCount} active | ${report.dueSoonCount + report.overdueCount} renewal alerts`,
		cls: 'bsa-subtitle',
	});

	if (report.truncated) {
		root.createDiv({ text: report.truncatedReason, cls: 'bsa-banner' });
	}

	const kpiGrid = root.createDiv({ cls: 'bsa-kpi-grid' });
	const kpis = [
		{ label: 'Monthly Run Rate', value: formatMoney(report.totalMonthlyCost, report.currencySymbol) },
		{ label: 'Annualized Spend', value: formatMoney(report.totalAnnualCost, report.currencySymbol) },
		{ label: 'Renewals Due', value: `${report.dueSoonCount} soon / ${report.overdueCount} overdue` },
		{
			label: 'Est. Savings',
			value: report.isPro
				? `${formatMoney(report.potentialAnnualSavings, report.currencySymbol)}/yr`
				: 'Pro audit',
		},
	];
	for (const kpi of kpis) {
		const card = kpiGrid.createDiv({ cls: 'bsa-kpi-card' });
		card.createDiv({ text: kpi.label, cls: 'bsa-kpi-label' });
		card.createDiv({ text: kpi.value, cls: 'bsa-kpi-value' });
	}

	if (report.subscriptions.length === 0) {
		root.createDiv({
			text: 'No subscription notes matched this scope. Add type: subscription with cost and billing_cycle frontmatter.',
			cls: 'bsa-empty',
		});
		return;
	}

	const list = root.createDiv({ cls: 'bsa-sub-list' });
	for (const sub of report.subscriptions) {
		const row = list.createDiv({ cls: 'bsa-sub-row' });
		const top = row.createDiv({ cls: 'bsa-sub-top' });
		top.createEl('strong', { text: sub.title });
		top.createSpan({
			text: `${formatMoney(sub.annualCost, report.currencySymbol)}/yr`,
			cls: 'bsa-annual-cost',
		});
		row.createDiv({
			text: `${sub.category} | ${sub.billingCycle} (${formatMoney(sub.monthlyCost, report.currencySymbol)}/mo) | Renewal: ${sub.nextRenewal || 'Unscheduled'} (${sub.renewalStatus})`,
			cls: 'bsa-sub-meta',
		});
	}

	if (report.categories.length > 0) {
		const catBox = root.createDiv({ cls: 'bsa-cat-section' });
		catBox.createEl('h4', { text: 'Spend by category' });
		for (const cat of report.categories) {
			const cRow = catBox.createDiv({ cls: 'bsa-cat-row' });
			cRow.createSpan({ text: `${cat.category} (${cat.subscriptionCount})` });
			cRow.createSpan({
				text: `${formatMoney(cat.annualCost, report.currencySymbol)}/yr (${cat.sharePercent}%)`,
			});
		}
	}
}

export class BasesSubscriptionAuditModal extends Modal {
	private plugin: BasesSubscriptionAuditPlugin;
	private showSavingsPanel = false;

	constructor(app: App, plugin: BasesSubscriptionAuditPlugin) {
		super(app);
		this.plugin = plugin;
	}

	onOpen(): void {
		this.plugin.openModals.add(this);
		void this.render();
	}

	onClose(): void {
		this.plugin.openModals.delete(this);
		this.contentEl.empty();
	}

	private async render(): Promise<void> {
		const { contentEl } = this;
		contentEl.empty();

		const report = await this.plugin.evaluateCurrentVault();
		if (report.truncated && !isPro()) { proNotice(SUBSCRIPTION_SCALE_PRO_LEAD); }

		const toolbar = contentEl.createDiv({ cls: 'bsa-toolbar' });
		const copyBtn = toolbar.createEl('button', { text: 'Copy Markdown summary' });
		copyBtn.addEventListener('click', () => {
			void this.plugin.copySubscriptionSummary();
		});

		const auditBtn = toolbar.createEl('button', { text: 'Run savings overlap audit (Pro)' });
		auditBtn.addEventListener('click', () => {
			this.showSavingsPanel = true;
			if (this.showSavingsPanel && !isPro()) { proNotice(SAVINGS_AUDIT_PRO_LEAD); }
			else {
				void this.plugin.exportSavingsAuditToVault();
			}
		});

		const exportBtn = toolbar.createEl('button', { text: 'Export savings CSV (Pro)' });
		exportBtn.addEventListener('click', () => {
			void this.plugin.exportSavingsAuditToVault();
		});

		const body = contentEl.createDiv();
		renderSubscriptionAuditReport(body, report);
	}
}
