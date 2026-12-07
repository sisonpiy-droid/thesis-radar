import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildAppHref,
  buildBreadcrumbs,
  parseAppRoute,
} from '../src/lib/navigation/routes.ts';

test('N1. Canonical URL route parser maps every App Router path & query cleanly', () => {
  assert.equal(parseAppRoute('/').view, 'home');
  assert.equal(parseAppRoute('/dashboard').view, 'home');
  assert.equal(parseAppRoute('/sauce').view, 'sauce');
  assert.equal(parseAppRoute('/industries').view, 'industries');
  assert.equal(parseAppRoute('/thesis').view, 'library');
  assert.equal(parseAppRoute('/thesis').libraryMode, 'saved');
  assert.equal(parseAppRoute('/thesis/create').view, 'new-thesis');
  assert.equal(parseAppRoute('/thesis/compare').view, 'library');
  assert.equal(parseAppRoute('/thesis/compare').libraryMode, 'compare');
  assert.equal(parseAppRoute('/thesis/research').view, 'research-workspace');
  assert.equal(parseAppRoute('/thesis/tracker').view, 'tracker');
  assert.equal(parseAppRoute('/companies').view, 'company-profiles');
  assert.equal(parseAppRoute('/companies/radar').view, 'radar');
  assert.equal(parseAppRoute('/companies/scout').view, 'scout');
  assert.equal(parseAppRoute('/companies/pipeline').view, 'pipeline');
  assert.equal(parseAppRoute('/fund-dna').view, 'fund-dna');
  assert.equal(parseAppRoute('/fund-dna/rubrics').view, 'rubrics');
  assert.equal(parseAppRoute('/fund-dna/backtest').view, 'backtest');
  assert.equal(parseAppRoute('/evaluation').view, 'evals');
  assert.equal(parseAppRoute('/providers').view, 'providers');
  assert.equal(parseAppRoute('/settings').view, 'settings');

  // Dynamic thesis detail route with tab query
  const readerRoute = parseAppRoute(
    '/thesis/toys-v3-reference',
    new URLSearchParams('tab=financials')
  );
  assert.equal(readerRoute.view, 'reader');
  assert.equal(readerRoute.thesisId, 'toys-v3-reference');
  assert.equal(readerRoute.readerTab, 'financials');

  // Sauce Desk route with industry + section tab query
  const sauceRoute = parseAppRoute(
    '/sauce',
    new URLSearchParams("industry=Kids'+play+and+toys&tab=dash")
  );
  assert.equal(sauceRoute.view, 'sauce');
  assert.equal(sauceRoute.sauceIndustry, "Kids' play and toys");
  assert.equal(sauceRoute.sauceTab, 'dash');
});

test('N2. buildAppHref & buildBreadcrumbs generate clickable hierarchical navigation', () => {
  assert.equal(
    buildAppHref('reader', { thesisId: 'toys-v3-reference', tab: 'assassination' }),
    '/thesis/toys-v3-reference?tab=assassination'
  );
  assert.equal(
    buildAppHref('sauce', { industry: "Kids' play and toys", tab: 'decide' }),
    '/sauce?industry=Kids%27+play+and+toys&tab=decide'
  );
  assert.equal(buildAppHref('library', { libraryMode: 'compare' }), '/thesis/compare');

  const thesisCrumbs = buildBreadcrumbs({
    view: 'reader',
    libraryMode: 'saved',
    activeThesisId: 'toys-v3-reference',
    activeThesisIndustry: "Indian Kids' Toys",
    readerTab: 'financials',
    isSauceActive: true,
  });
  assert.deepEqual(
    thesisCrumbs.map((c) => c.label),
    ['Sauce.vc', 'Thesis Library', "Indian Kids' Toys", 'Financial Lab']
  );
  assert.equal(thesisCrumbs[0].href, '/sauce');
  assert.equal(thesisCrumbs[1].href, '/thesis');
  assert.equal(thesisCrumbs[2].href, '/thesis/toys-v3-reference');
  assert.equal(thesisCrumbs[3].href, undefined);

  const sauceCrumbs = buildBreadcrumbs({
    view: 'sauce',
    libraryMode: 'saved',
    sauceIndustry: "Kids' play and toys",
    sauceTab: 'dash',
    isSauceActive: true,
  });
  assert.deepEqual(
    sauceCrumbs.map((c) => c.label),
    ['Overview', 'Sauce.vc Desk', "Kids' play and toys", 'Charts & Calculators']
  );
});

test('N3. Authentic Sauce.vc SVG brand assets exist in public/brands', () => {
  const lightPath = path.join(process.cwd(), 'public', 'brands', 'sauce-logo-light.svg');
  const darkPath = path.join(process.cwd(), 'public', 'brands', 'sauce-logo-dark.svg');
  assert.equal(fs.existsSync(lightPath), true);
  assert.equal(fs.existsSync(darkPath), true);
  assert.ok(fs.readFileSync(lightPath, 'utf8').includes('<svg'));
  assert.ok(fs.readFileSync(darkPath, 'utf8').includes('#2B0D2C'));
});
