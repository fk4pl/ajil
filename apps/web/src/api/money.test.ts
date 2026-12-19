import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseLiraToKurus } from './money.ts';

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
