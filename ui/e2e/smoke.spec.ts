import { expect, test, type Page } from '@playwright/test';

async function installMockBackendRoutes(page: Page): Promise<void> {
  await page.route(
    /\/(beetle|tumblebug|honeybee|spider|api)(\/|$)/,
    async (route) => {
      const url = new URL(route.request().url());
      const path = url.pathname;

      if (path.includes('/beetle/artifacts')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ artifacts: [], total: 0 }),
        });
        return;
      }

      if (path.includes('/beetle/summary/source')) {
        const format = url.searchParams.get('format');
        if (format === 'json') {
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              data: { summaryMetadata: { version: '1.0' }, overview: { totalNodes: 5 } },
            }),
          });
          return;
        }
        await route.fulfill({
          status: 200,
          contentType: 'text/html',
          body: '<html><body>Summary</body></html>',
        });
        return;
      }

      if (path.includes('/beetle/validation/ns/')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            success: true,
            data: { valid: true, issues: [] },
          }),
        });
        return;
      }

      if (path.includes('/beetle/naming/preview')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            success: true,
            data: {
              targetInfra: { name: 'prod-mig-infra', nodeGroups: [{ name: 'prod-ng-web' }] },
              targetVNet: { name: 'prod-vnet-01', subnetInfoList: [{ name: 'prod-subnet-01' }] },
              targetSshKey: { name: 'prod-key-01' },
              targetSecurityGroupList: [{ name: 'prod-sg-01' }],
            },
          }),
        });
        return;
      }

      if (path.includes('/beetle/naming/validation')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            success: true,
            data: 'All resource names and references are valid',
          }),
        });
        return;
      }

      if (path.includes('/beetle/testing/runs')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ runs: [], total: 0 }),
        });
        return;
      }

      if (path.includes('/beetle/testing/issues')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ issues: [], total: 0 }),
        });
        return;
      }

      if (path.includes('/beetle/recommendation/middleware/objectStorage/support')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            supported: true,
            csp: 'aws',
            supportedRegions: ['ap-northeast-2'],
          }),
        });
        return;
      }

      if (path.includes('/tumblebug/provider')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ output: ['aws', 'gcp', 'azure'] }),
        });
        return;
      }

      if (path.includes('/tumblebug/region')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            region: [
              {
                ProviderName: 'aws',
                RegionName: 'ap-northeast-2',
                KeyValueInfoList: [],
              },
            ],
          }),
        });
        return;
      }

      if (path.endsWith('/tumblebug/ns')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ ns: [{ id: 'mig01', name: 'mig01' }] }),
        });
        return;
      }

      if (path.includes('/tumblebug/ns/') && path.includes('/infra')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ infra: [] }),
        });
        return;
      }

      if (path.includes('/tumblebug/ns/') && path.includes('/objectStorage')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ objectStorage: [] }),
        });
        return;
      }

      if (path.includes('/honeybee/source_group')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ source_group: [], connection_info_status_count: {} }),
        });
        return;
      }

      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'ok', data: [] }),
      });
    }
  );
}

test.describe('Beetle UX Lab smoke navigation (mocked APIs)', () => {
  test('renders default view and steps through all 4 infrastructure workflow sub-tabs', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await installMockBackendRoutes(page);
    await page.goto('/');

    await expect(page.getByText('Beetle UX Lab')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Infrastructure Migration Workflow' })).toBeVisible();

    for (const stepLabel of [
      '1. Source Analysis',
      '2. Migration Planning',
      '3. Target Cloud Optimizer',
      '4. Migration Execution',
    ]) {
      const escaped = stepLabel.replace('.', '\\.');
      const btn = page.getByRole('button', { name: new RegExp(`^${escaped}`) });
      await expect(btn).toBeVisible();
      await btn.click();
    }

    expect(pageErrors).toEqual([]);
  });

  test('navigates across all primary dashboard and migration tabs without page errors', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await installMockBackendRoutes(page);
    await page.goto('/');

    const navLabels = [
      'Overview',
      'Credential',
      'VarifyX & Issues',
      'Object Storage',
      'Data',
      'Infrastructure',
    ];

    for (const label of navLabels) {
      const navButton = page.locator('nav button').filter({ hasText: label }).first();
      await expect(navButton).toBeVisible();
      await navButton.click();
    }

    await expect(page.getByRole('heading', { name: 'Infrastructure Migration Workflow' })).toBeVisible();
    expect(pageErrors).toEqual([]);
  });

  test('toggles light and dark theme mode on document root', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await installMockBackendRoutes(page);
    await page.goto('/');

    const toggleButton = page.getByRole('button', { name: 'Toggle Theme Mode' });
    await expect(toggleButton).toBeVisible();

    const html = page.locator('html');
    await expect(html).toHaveClass(/light/);

    await toggleButton.click();
    await expect(html).toHaveClass(/dark/);

    await toggleButton.click();
    await expect(html).toHaveClass(/light/);

    expect(pageErrors).toEqual([]);
  });

  test('loads saved target cloud model and interacts with Step 2 topology, tabs, and dry-run validation', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await installMockBackendRoutes(page);
    await page.goto('/');

    await page.getByRole('button', { name: /^3\. Target Cloud Optimizer/ }).click();
    await expect(page.getByRole('heading', { name: 'Target Cloud Optimizer' })).toBeVisible();

    await page.getByRole('button', { name: 'Load Saved Target Cloud Model', exact: true }).click();
    const targetSelect = page.getByRole('combobox').first();
    await expect(targetSelect).toBeVisible();
    await targetSelect.selectOption('sample-cloud-migration-testbed-1');

    const loadButton = page.getByRole('button', { name: 'Load Model', exact: true });
    await expect(loadButton).toBeEnabled();
    await loadButton.click();

    await expect(page.getByText('Recommended Target Cloud Candidates')).toBeVisible();
    await expect(page.getByText('Topology Visualization')).toBeVisible();

    await page.getByRole('button', { name: 'Interactive Graph', exact: true }).click();
    await page.getByRole('button', { name: 'Structured', exact: true }).click();

    await page.getByRole('button', { name: 'Compute (Nodes)', exact: true }).click();
    await page.getByRole('button', { name: 'Security Groups & Rules', exact: true }).click();
    await page.getByRole('button', { name: 'SSH Auth Key', exact: true }).click();
    await page.getByRole('button', { name: 'Network (VNet & Subnets)', exact: true }).click();

    await page.getByRole('button', { name: 'JSON View', exact: true }).click();
    await expect(page.locator('pre').filter({ hasText: 'targetInfra' }).first()).toBeVisible();

    await page.getByRole('button', { name: 'Pre-Flight Validation (Dry-Run)', exact: true }).click();
    await expect(page.getByText('All 12 Pre-Flight Consistency Checks Passed!')).toBeVisible();
    await page.getByRole('button', { name: 'Close', exact: true }).click();

    expect(pageErrors).toEqual([]);
  });

  test('opens Migration Execution launch modal, previews NameSeed, validates infra, and toggles split view', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await installMockBackendRoutes(page);
    await page.goto('/');

    await page.getByRole('button', { name: /^4\. Migration Execution/ }).click();
    await expect(page.getByRole('heading', { name: 'Target Cloud Migration' })).toBeVisible();

    await page.getByRole('button', { name: 'Launch New Infrastructure Migration', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Launch New Infrastructure Migration' })).toBeVisible();

    await page.getByRole('combobox').first().selectOption('sample-cloud-migration-testbed-1');

    const seedInput = page.getByPlaceholder('e.g. prod');
    await seedInput.fill('prod');
    await page.getByRole('button', { name: 'Preview NameSeed', exact: true }).click();
    await expect(page.getByText('Late-Bound Resource Name Preview')).toBeVisible();

    await page.getByRole('button', { name: 'Validate Infrastructure', exact: true }).click();
    await expect(page.getByText('Validation Passed (Infrastructure Model Valid)')).toBeVisible();

    await page.getByRole('button', { name: 'Cancel', exact: true }).click();

    await page.getByRole('button', { name: '16:9 Split View', exact: true }).click();
    await page.getByRole('button', { name: 'Standard View', exact: true }).click();

    expect(pageErrors).toEqual([]);
  });

  test('navigates Overview infra and object storage views, switches sub-tabs, and inspects sample details', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await installMockBackendRoutes(page);
    await page.goto('/');

    await page.locator('nav button').filter({ hasText: 'Overview' }).first().click();
    await expect(page.getByRole('heading', { name: 'Cloud Infra Overview' })).toBeVisible();
    await expect(page.locator('#overview-namespace-select')).toBeVisible();

    await page.getByRole('button', { name: 'Table', exact: true }).click();
    await page.getByRole('button', { name: 'Cards', exact: true }).click();

    await page.getByRole('button', { name: /Load Detail|Loaded/ }).first().click();

    for (const tabRegex of [
      /^1\. VNet & Subnets/,
      /^2\. Security Groups/,
      /^3\. SSH Key/,
      /^4\. Nodes/,
      /^5\. Managed NLB/,
      /^6\. Data Disks/,
    ]) {
      await page.getByRole('button', { name: tabRegex }).click();
    }

    await page.getByRole('button', { name: /^Object Storages/ }).click();
    await page.getByRole('button', { name: 'Table', exact: true }).click();
    await page.getByRole('button', { name: 'Cards', exact: true }).click();
    await expect(page.getByText('Object Storage Identifiers & Spec Details')).toBeVisible();

    expect(pageErrors).toEqual([]);
  });

  test('navigates Object Storage workflow steps, modals, and sample model loaders', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await installMockBackendRoutes(page);
    await page.goto('/');

    await page.locator('nav button').filter({ hasText: 'Object Storage' }).first().click();
    await expect(page.getByRole('heading', { name: 'Object Storage Migration Workflow' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Source Object Storage Analysis' })).toBeVisible();

    await page.getByRole('button', { name: /New Credential Profile/ }).click();
    await expect(page.getByRole('heading', { name: 'Register New CSP Credential Profile' })).toBeVisible();
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();

    await page.getByRole('button', { name: /^2\. Refinement/ }).click();
    await expect(page.getByRole('heading', { name: 'Source Object Storage Refinement' })).toBeVisible();
    await page.getByRole('button', { name: 'Load Model', exact: true }).click();
    await expect(page.getByText(/Bucket Details \(/)).toBeVisible();

    await page.getByRole('button', { name: /CORS Rule Guide/ }).click();
    await expect(page.getByRole('heading', { name: 'CORS Specification & Configuration Rules Guide' })).toBeVisible();
    await page.getByRole('button', { name: 'Close Guide', exact: true }).click();

    await page.getByRole('button', { name: /^3\. Target Object Storage Optimization/ }).click();
    await expect(page.getByRole('heading', { name: 'Target Cloud Optimization' })).toBeVisible();
    await page.getByRole('button', { name: 'Load Saved Target Object Storage Model', exact: true }).click();
    await page.getByRole('button', { name: 'Load Model', exact: true }).click();
    await expect(page.getByText('Target Object Storage Specification Ready')).toBeVisible();

    await page.getByRole('button', { name: /^4\. Migration Execution/ }).click();
    await expect(page.getByRole('heading', { name: 'Target Cloud Migration' })).toBeVisible();
    await page.getByRole('button', { name: /Launch New Migration/ }).click();
    await expect(page.getByRole('heading', { name: 'Launch New Object Storage Migration' })).toBeVisible();
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();

    expect(pageErrors).toEqual([]);
  });

  test('loads sample source model in Migration Planning, filters clusters, edits spec, and opens summary modal', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await installMockBackendRoutes(page);
    await page.goto('/');

    await page.getByRole('button', { name: /^2\. Migration Planning/ }).click();
    await expect(page.getByRole('heading', { name: 'Migration Planning' })).toBeVisible();

    await page.getByRole('combobox').first().selectOption('sample-source-15node-dc-1');
    await page.getByRole('button', { name: 'Load Model', exact: true }).click();

    await expect(page.getByText('1. Network Configuration')).toBeVisible();
    await expect(page.getByText(/2\. Node List/)).toBeVisible();
    await expect(page.getByText(/3\. Server Details/)).toBeVisible();
    await expect(page.getByText('4. Network Load Balancer (NLB) Configuration')).toBeVisible();

    await page.getByRole('button', { name: /^AI Inference/ }).click();
    await page.getByRole('button', { name: /^All Nodes/ }).click();

    await page.getByRole('button', { name: /Edit Server Spec/ }).click();
    await expect(page.getByRole('button', { name: /Done Editing Spec/ })).toBeVisible();
    await page.getByRole('button', { name: /Done Editing Spec/ }).click();

    await page.getByRole('button', { name: 'JSON View', exact: true }).click();
    await expect(page.locator('pre').filter({ hasText: 'machineId' }).first()).toBeVisible();
    await page.getByRole('button', { name: 'JSON View', exact: true }).click();

    await page.getByRole('button', { name: /Source Summary/ }).click();
    await expect(page.getByRole('heading', { name: /Source Infrastructure Summary/ })).toBeVisible();

    expect(pageErrors).toEqual([]);
  });

  test('loads sample infra in Source Analysis, toggles preview, switches groups, and opens create modal', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await installMockBackendRoutes(page);
    await page.goto('/');

    await expect(page.getByRole('heading', { name: 'Source Infra Analysis' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Source Infrastructure Groups' })).toBeVisible();

    await page.getByRole('button', { name: /Load Sample Infra/ }).click();
    await expect(page.getByText('[Sample] migration-testbed', { exact: true })).toBeVisible();
    await expect(page.getByText('[Sample] ai-stack-testbed', { exact: true })).toBeVisible();
    await expect(page.getByText('5 Nodes', { exact: true })).toBeVisible();
    await expect(page.getByText('1 NLB Detected')).toBeVisible();

    await page.getByRole('button', { name: 'Raw JSON', exact: true }).click();
    await expect(page.locator('pre').filter({ hasText: 'machineId' }).first()).toBeVisible();
    await page.getByRole('button', { name: 'Summary View', exact: true }).click();

    await page.getByText('[Sample] ai-stack-testbed', { exact: true }).click();
    await expect(page.getByText('9 Nodes', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: /New Source Group/ }).click();
    await expect(page.getByRole('heading', { name: 'New Source Group' })).toBeVisible();
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();

    expect(pageErrors).toEqual([]);
  });
});
