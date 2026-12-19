import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { formatMoney, kurusToLiraText, parseLiraToKurus } from './money.ts';

describe('parseLiraToKurus', () => {
  it('reads "10.000" as ten thousand lira (dot groups thousands)', () => {
    assert.equal(parseLiraToKurus('10.000'), 1_000_000);
  });

  it('reads "10.000,50" with a thousands dot and a decimal comma', () => {
    assert.equal(parseLiraToKurus('10.000,50'), 1_000_050);
  });

  it('reads "10000" without separators', () => {
    assert.equal(parseLiraToKurus('10000'), 1_000_000);
  });

  it('reads "10000,50" with a decimal comma', () => {
    assert.equal(parseLiraToKurus('10000,50'), 1_000_050);
  });

  it('reads several thousands groups such as "1.250.000,5"', () => {
    assert.equal(parseLiraToKurus('1.250.000,5'), 125_000_050);
  });

  it('still reads a dot followed by one or two digits as the decimal point', () => {
    assert.equal(parseLiraToKurus('125.50'), 12_550);
    assert.equal(parseLiraToKurus('125.5'), 12_550);
  });

  it('ignores surrounding spaces', () => {
    assert.equal(parseLiraToKurus('  9.430,00 '), 943_000);
  });

  it('rejects zero and negative amounts', () => {
    assert.equal(parseLiraToKurus('0'), null);
    assert.equal(parseLiraToKurus('0,00'), null);
    assert.equal(parseLiraToKurus('-10'), null);
  });

  it('rejects more than two decimals', () => {
    assert.equal(parseLiraToKurus('10,505'), null);
    assert.equal(parseLiraToKurus('10000.505'), null);
  });

  it('rejects badly grouped thousands', () => {
    assert.equal(parseLiraToKurus('10.00'), 1_000); // a dot before two digits is decimal
    assert.equal(parseLiraToKurus('1.0000'), null);
    assert.equal(parseLiraToKurus('10000.000'), null);
    assert.equal(parseLiraToKurus('1.000.00,50'), null);
  });

  it('rejects the English format and other text', () => {
    assert.equal(parseLiraToKurus('10,000.50'), null);
    assert.equal(parseLiraToKurus(''), null);
    assert.equal(parseLiraToKurus('abc'), null);
    assert.equal(parseLiraToKurus('₺10.000'), null);
  });

  it('rejects amounts above 999.999.999 lira', () => {
    assert.equal(parseLiraToKurus('999.999.999,99'), 99_999_999_999);
    assert.equal(parseLiraToKurus('1.000.000.000'), null);
  });
});

describe('formatMoney', () => {
  it('shows integer kuruş as Turkish lira with thousands dots and a decimal comma', () => {
    assert.equal(formatMoney(1_000_050), '₺10.000,50');
  });

  it('keeps the minus sign of a credit balance (advance)', () => {
    assert.equal(formatMoney(-12_550), '-₺125,50');
  });
});

describe('kurusToLiraText', () => {
  it('turns kuruş into an editable amount that parseLiraToKurus reads back', () => {
    assert.equal(kurusToLiraText(12_505), '125,05');
    assert.equal(parseLiraToKurus(kurusToLiraText(12_505)), 12_505);
  });

  it('writes whole lira with two zero decimals', () => {
    assert.equal(kurusToLiraText(100_000), '1000,00');
  });
});
