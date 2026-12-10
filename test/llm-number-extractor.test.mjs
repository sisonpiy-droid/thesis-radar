import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyFigures, toModelUnits } from '../src/lib/radar/llmNumberExtractor.ts';
import { getModelVariableSchemaForArchetype } from '../src/lib/radar/evidenceModelCompiler.ts';

const schema = getModelVariableSchemaForArchetype('d2c_consumer', 'INR_CR');
const src = { id: 's1', title: 'Pet report', publisher: 'X', url: 'u', publishedDate: '2025-03-01', epistemicClass: 'secondary_published', reliabilityScore: 70,
  excerpt: 'The Indian pet food market was valued at INR 2.5 lakh crore in 2024 and is growing at a CAGR of 15.2% through 2030.' };
const fig = (o) => ({ sourceId: 's1', currency: 'INR', scale: 'none', ...o });

test('keeps verbatim, digit-matching figures and converts units in code', () => {
  const out = verifyFigures([
    fig({ variableName: 'base_market_retail_value', value: 2.5, scale: 'lakh_crore', quote: 'valued at INR 2.5 lakh crore in 2024' }),
    fig({ variableName: 'market_cagr_pct', value: 15.2, currency: 'N/A', quote: 'growing at a CAGR of 15.2% through 2030' }),
  ], [src], schema, 'India');
  assert.equal(out.find((o) => o.variableName === 'base_market_retail_value').numericValue, 250000);
  assert.equal(out.find((o) => o.variableName === 'market_cagr_pct').numericValue, 15.2);
});

test('drops invented quotes, mismatched digits, unknown sources and fund variables', () => {
  const out = verifyFigures([
    fig({ variableName: 'market_cagr_pct', value: 15.2, quote: 'a quote that never appears in the source text' }),
    fig({ variableName: 'market_cagr_pct', value: 99, quote: 'growing at a CAGR of 15.2% through 2030' }),
    fig({ variableName: 'market_cagr_pct', value: 15.2, sourceId: 'nope', quote: 'growing at a CAGR of 15.2% through 2030' }),
    fig({ variableName: 'check_size', value: 15.2, quote: 'growing at a CAGR of 15.2% through 2030' }),
  ], [src], schema, 'India');
  assert.equal(out.length, 0);
});

test('unit conversion refuses nonsense pairs', () => {
  const spec = schema.find((s) => s.variableName === 'base_market_retail_value');
  assert.equal(toModelUnits(3, 'billion', 'INR', spec), 300);
  assert.equal(toModelUnits(3, 'lakh', 'INR', spec), 0.03);
});
