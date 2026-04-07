import { describe, it, expect } from 'vitest';
import { isValidApiKey, estimateCost, estimateVehiclePipelineCost, formatCostEstimate, TIERS } from '../provider';

describe('PixelLab API Key Validation', () => {
	it('accepts valid UUID keys', () => {
		expect(isValidApiKey('12345678-abcd-1234-abcd-123456789abc')).toBe(true);
		expect(isValidApiKey('ABCDEF01-2345-6789-ABCD-EF0123456789')).toBe(true);
	});

	it('rejects non-UUID strings', () => {
		expect(isValidApiKey('sk-ant-api03-abc123')).toBe(false);
		expect(isValidApiKey('sk-proj-abc123456789012345678901234567890')).toBe(false);
		expect(isValidApiKey('r8_abc123')).toBe(false);
		expect(isValidApiKey('key-abc123')).toBe(false);
		expect(isValidApiKey('AIza' + 'a'.repeat(35))).toBe(false);
		expect(isValidApiKey('random-key-123')).toBe(false);
		expect(isValidApiKey('')).toBe(false);
	});

	it('trims whitespace', () => {
		expect(isValidApiKey('  12345678-abcd-1234-abcd-123456789abc  ')).toBe(true);
	});
});

describe('Cost Estimation', () => {
	it('estimates pixflux 64x64 cost', () => {
		const est = estimateCost('pixflux', 64, 64, 1, false);
		expect(est.perImage).toBeCloseTo(0.00793, 4);
		expect(est.total).toBeCloseTo(0.00793, 4);
		expect(est.fitsInFreeTier).toBe(true);
	});

	it('estimates pixflux 64x64 with transparency', () => {
		const est = estimateCost('pixflux', 64, 64, 1, true);
		expect(est.perImage).toBeCloseTo(0.0084, 4);
	});

	it('estimates bitforge 128x128 cost', () => {
		const est = estimateCost('bitforge', 128, 128, 1, false);
		expect(est.perImage).toBeCloseTo(0.00797, 4);
	});

	it('estimates rotate 64x64 cost', () => {
		const est = estimateCost('rotate', 64, 64, 7, false);
		expect(est.perImage).toBeCloseTo(0.01057, 4);
		expect(est.total).toBeCloseTo(0.01057 * 7, 3);
	});

	it('interpolates between breakpoints', () => {
		// 96x96 is between 64x64 (4096) and 128x128 (16384)
		const est = estimateCost('pixflux', 96, 96, 1, false);
		expect(est.perImage).toBeGreaterThanOrEqual(0.00793);
		expect(est.perImage).toBeLessThanOrEqual(0.00793); // same price for 64 and 128
	});

	it('clamps to smallest breakpoint for tiny sizes', () => {
		const est = estimateCost('pixflux', 16, 16, 1, false);
		expect(est.perImage).toBeCloseTo(0.00793, 4); // clamped to 64x64 price
	});

	it('clamps to largest breakpoint for oversized', () => {
		const est = estimateCost('pixflux', 500, 500, 1, false);
		expect(est.perImage).toBeCloseTo(0.0132, 4); // clamped to 400x400 price
	});

	it('marks batches over 40 as outside free tier', () => {
		expect(estimateCost('pixflux', 64, 64, 40).fitsInFreeTier).toBe(true);
		expect(estimateCost('pixflux', 64, 64, 41).fitsInFreeTier).toBe(false);
	});

	it('recommends appropriate tier for volume', () => {
		const small = estimateCost('pixflux', 64, 64, 10);
		expect(small.recommendedTier.name).toBe('Free Trial');

		const medium = estimateCost('pixflux', 64, 64, 1000);
		expect(medium.recommendedTier.name).toBe('Pixel Apprentice');

		const large = estimateCost('pixflux', 64, 64, 3000);
		expect(large.recommendedTier.name).toBe('Pixel Artisan');
	});

	it('recommends tier based on image size', () => {
		// 400x400 requires Artisan tier even with few images
		const est = estimateCost('pixflux', 400, 400, 5);
		expect(est.recommendedTier.name).toBe('Pixel Artisan');
	});
});

describe('Vehicle Pipeline Cost Estimation', () => {
	it('estimates 32x32 vehicle with reference', () => {
		const result = estimateVehiclePipelineCost(32, true, 1);
		expect(result.totalCalls).toBe(8);
		expect(result.generate.model).toBe('bitforge');
		expect(result.rotate.count).toBe(7);
		expect(result.totalPerVehicle).toBeGreaterThan(0);
		expect(result.grandTotal).toBe(result.totalPerVehicle);
	});

	it('estimates 64x64 vehicle without reference', () => {
		const result = estimateVehiclePipelineCost(64, false, 1);
		expect(result.generate.model).toBe('pixflux');
		expect(result.totalCalls).toBe(8);
	});

	it('scales cost with vehicle count', () => {
		const one = estimateVehiclePipelineCost(64, false, 1);
		const five = estimateVehiclePipelineCost(64, false, 5);
		expect(five.totalCalls).toBe(40);
		expect(five.grandTotal).toBeCloseTo(one.totalPerVehicle * 5, 6);
	});
});

describe('Format Cost Estimate', () => {
	it('formats a cost estimate string', () => {
		const est = estimateCost('pixflux', 64, 64, 10, true);
		const formatted = formatCostEstimate(est);
		expect(formatted).toContain('10x');
		expect(formatted).toContain('64x64');
		expect(formatted).toContain('$');
		expect(formatted).toContain('Free tier');
	});
});

describe('Tier Data', () => {
	it('has tiers in ascending price order', () => {
		for (let i = 1; i < TIERS.length; i++) {
			expect(TIERS[i].monthlyPrice).toBeGreaterThan(TIERS[i - 1].monthlyPrice);
		}
	});

	it('has tiers in ascending image limit order', () => {
		for (let i = 1; i < TIERS.length; i++) {
			expect(TIERS[i].imagesPerMonth).toBeGreaterThan(TIERS[i - 1].imagesPerMonth);
		}
	});

	it('free tier includes daily slow generations', () => {
		expect(TIERS[0].dailySlowGenerations).toBe(5);
	});
});
